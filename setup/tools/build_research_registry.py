#!/usr/bin/env python3
"""Build the synthetic research registry (REGISTRY_PERSON) for the pharma research lab.

Run once, offline, by the lab team. Attendees never run this: provisioning loads the gzipped CSV it writes to
data/registry/. Real geography, synthetic people:

- UK people live within CATCHMENT_KM of the two UK trial sites (Cambridge, Manchester). Each gets a real
  residential postcode from ONS NSPL, with its LSOA, local authority, region, NHS integrated care board and
  deprivation decile (English IMD 2025, Welsh WIMD). Their age, sex and ethnic group are drawn from the
  Census 2021 mix of their own LSOA (TS007A age, TS021 ethnic group, from Nomis).
- People outside the UK live in the populated localities within 60 km of the other ten sites, sampled by
  population from the CARTO Overture Maps snapshot in data/reference/overture_locality.csv.gz. They have no
  deprivation decile (IMD is UK-only) and no ethnic group (it isn't collected the same way everywhere).
- Names, dates of birth, contact details and house numbers are synthetic (Faker, locale per country). Home
  points are not stored; postcodes and localities are real places, not real households.

Stages are cached in WORK, so a rerun only redoes what changed:
  ~/data_sources/venv/bin/python setup/tools/build_research_registry.py prep       # NSPL catchment + Nomis
  ~/data_sources/venv/bin/python setup/tools/build_research_registry.py generate   # data/registry/*.csv.gz
  ~/data_sources/venv/bin/python setup/tools/build_research_registry.py validate   # distribution checks

Needs: pandas, numpy, pyarrow, faker, openpyxl (the banking pack's venv at ~/data_sources/venv has them).
Source downloads (not committed) go in REG_SOURCES, default ~/data_sources/ogl; see data/registry/README.md.
"""
import gzip
import io
import os
import sys
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
SOURCES = Path(os.environ.get("REG_SOURCES", Path.home() / "data_sources/ogl"))
WORK = SOURCES / "work" / "registry"   # kept apart from the banking build's cache
OUT = ROOT / "data/registry"
REFERENCE = ROOT / "data/reference/overture_locality.csv.gz"
SEED = 20261201
AS_OF = pd.Timestamp("2026-12-01")
SCREENING_YEAR = 2024               # the trials screened in mid-2024

N_PEOPLE = 200_000                  # big enough that rare study conditions (lung cancer) can fill every site
UK_SHARE = 0.60                     # the registry is UK-led; the rest are near the sites abroad
CATCHMENT_KM = 60
UK_SITES = {"S01": (52.2053, 0.1218), "S02": (53.4808, -2.2426)}   # Cambridge, Manchester city centres
LOCALE = {"SE": "sv_SE", "DE": "de_DE", "FR": "fr_FR", "ES": "es_ES", "US": "en_US", "CA": "en_CA",
          "JP": "ja_JP", "AU": "en_AU", "KR": "ko_KR"}
COUNTRY_NAME = {"GB": "United Kingdom", "SE": "Sweden", "DE": "Germany", "FR": "France", "ES": "Spain",
                "US": "United States", "CA": "Canada", "JP": "Japan", "AU": "Australia", "KR": "South Korea"}

# Census 2021 on Nomis, by LSOA 2021: dataset id and category dimension
CENSUS = {
    "age": ("NM_2020_1", "c2021_age_19"),     # TS007A age by five-year bands
    "eth": ("NM_2041_1", "c2021_eth_20"),     # TS021 ethnic group
    "health": ("NM_2055_1", "c2021_health_6"), # TS037 general health
}
ADULT_AGE = {  # census 5-year band -> (low, high) adult ages it contributes
    "Aged 15 to 19 years": (18, 19), "Aged 20 to 24 years": (20, 24), "Aged 25 to 29 years": (25, 29),
    "Aged 30 to 34 years": (30, 34), "Aged 35 to 39 years": (35, 39), "Aged 40 to 44 years": (40, 44),
    "Aged 45 to 49 years": (45, 49), "Aged 50 to 54 years": (50, 54), "Aged 55 to 59 years": (55, 59),
    "Aged 60 to 64 years": (60, 64), "Aged 65 to 69 years": (65, 69), "Aged 70 to 74 years": (70, 74),
    "Aged 75 to 79 years": (75, 79), "Aged 80 to 84 years": (80, 84), "Aged 85 years and over": (85, 94),
}
ETHNIC_GROUP = {"1001": "ASIAN", "1002": "BLACK", "1003": "MIXED", "1004": "WHITE", "1005": "OTHER"}  # TS021 high-level groups
COLUMNS = ["PERSON_ID", "FIRST_NAME", "LAST_NAME", "SEX", "DATE_OF_BIRTH", "AGE", "EMAIL", "PHONE",
           "ADDRESS_LINE_1", "POSTCODE", "LOCALITY", "COUNTRY", "COUNTRY_NAME", "REGION_NAME", "NEAREST_SITE_ID",
           "LSOA_CODE", "LOCAL_AUTHORITY_CODE", "LOCAL_AUTHORITY_NAME", "ICB_CODE", "ICB_NAME", "IMD_DECILE",
           "ETHNIC_GROUP", "SMOKING_STATUS", "REGISTERED_ON", "CONSENT_CONTACT", "CONSENT_DATA_SHARING", "CONSENT_SAMPLES"]

# Long-term conditions. QOF: the NHS England Quality and Outcomes Framework group whose adult prevalence (register over
# the practice's adult list) sets each sub-ICB's rate; None uses a fixed UK adult rate from the cited source instead.
# AGE: relative prevalence by band 18-29, 30s, 40s, 50s, 60s, 70s, 80+ (approximate shapes; the totals are calibrated).
# MF: male-to-female ratio. HEALTH: exponent on the area's Census bad-health share. SMOKE: relative risk (ex, current).
AGE_BANDS = [18, 30, 40, 50, 60, 70, 80]
CONDITIONS = {
    "Hypertension":                ("HYP",  None,   [0.05, 0.15, 0.4, 0.9, 1.7, 2.6, 3.0], 1.1, 0.5, (1.0, 1.0)),
    "Type 2 diabetes":             ("DM",   None,   [0.1, 0.3, 0.7, 1.2, 1.8, 2.2, 2.0],   1.25, 0.8, (1.0, 1.1)),
    "Chronic kidney disease":      ("CKD",  None,   [0.02, 0.05, 0.15, 0.5, 1.4, 3.0, 5.0], 0.8, 0.6, (1.0, 1.2)),
    "Asthma":                      ("AST",  None,   [1.1, 1.0, 1.0, 1.0, 1.0, 1.0, 0.9],   0.75, 0.4, (1.0, 1.2)),
    "COPD":                        ("COPD", None,   [0.02, 0.05, 0.2, 0.8, 1.8, 2.8, 3.0], 1.0, 1.0, (2.5, 4.0)),
    "Coronary heart disease":      ("CHD",  None,   [0.01, 0.05, 0.2, 0.7, 1.6, 3.0, 4.0], 1.6, 0.8, (1.3, 1.8)),
    "Atrial fibrillation":         ("AF",   None,   [0.01, 0.02, 0.1, 0.4, 1.3, 3.5, 6.0], 1.3, 0.3, (1.0, 1.0)),
    "Heart failure":               ("HF",   None,   [0.01, 0.02, 0.1, 0.4, 1.2, 3.0, 6.0], 1.2, 0.8, (1.0, 1.3)),
    "Depression":                  ("DEP",  None,   [1.2, 1.2, 1.1, 1.0, 0.9, 0.7, 0.6],   0.6, 0.8, (1.0, 1.3)),
    # not in QOF: Kleyn et al. 2023 (CPRD), active adult atopic dermatitis 2.4%, 58% female
    "Atopic dermatitis":           (None,   0.024,  [1.2, 1.0, 0.9, 0.9, 0.9, 1.0, 1.2],   0.72, 0.1, (1.0, 1.0)),
    # not in QOF: Macmillan, about 120,000 people living with lung cancer in the UK (Dec 2025), about 0.22% of adults
    "Lung cancer":                 (None,   0.0022, [0.01, 0.03, 0.1, 0.5, 1.5, 3.0, 3.5], 1.1, 0.8, (5.0, 12.0)),
}
# QOF counts all diabetes; about 90% is type 2
TYPE2_SHARE = 0.9
# condition -> (condition it depends on, multiplier): CKD follows diabetes and hypertension, heart failure follows CHD
LINKS = {"Type 2 diabetes": [("Hypertension", 1.8)], "Chronic kidney disease": [("Type 2 diabetes", 2.5), ("Hypertension", 2.0)],
         "Heart failure": [("Coronary heart disease", 2.5)]}
# ONS, Adult smoking habits in the UK: 2023: 11.9% of adults smoke; ex-smokers about a quarter (approximate)
SMOKING_CURRENT, SMOKING_EX = 0.119, 0.25
SMOKE_AGE_CURRENT = [1.1, 1.25, 1.1, 1.0, 0.85, 0.6, 0.4]
SMOKE_AGE_EX = [0.3, 0.6, 0.9, 1.1, 1.4, 1.6, 1.6]
CONDITION_COLUMNS = ["PERSON_ID", "CONDITION", "DIAGNOSED_YEAR"]


def log(msg):
    print(msg, flush=True)


def km(lat1, lon1, lat2, lon2):
    """Great-circle distance in km (haversine), vectorised."""
    r = np.radians
    a = np.sin(r(lat2 - lat1) / 2) ** 2 + np.cos(r(lat1)) * np.cos(r(lat2)) * np.sin(r(lon2 - lon1) / 2) ** 2
    return 6371.0 * 2 * np.arcsin(np.sqrt(a))


# ---------------------------------------------------------------- prep

def lookup(z, prefix):
    """A code -> name lookup from one of the NSPL Documents CSVs (columns like LAD25CD, LAD25NM)."""
    n = next(x for x in z.namelist() if x.startswith("Documents/" + prefix + " ") and x.endswith(".csv"))
    d = pd.read_csv(z.open(n), dtype=str, encoding="latin-1")
    code = next(c for c in d.columns if c.upper().endswith("CD"))
    name = next(c for c in d.columns if c.upper().endswith("NM"))
    return d.set_index(code)[name].to_dict()


def postcodes():
    """Live residential postcodes within CATCHMENT_KM of a UK site, with LSOA, LA, region, ICB and deprivation."""
    path = WORK / "postcodes_v2.parquet"   # v2 adds the sub-ICB location, which QOF prevalence is matched on
    if path.exists():
        return pd.read_parquet(path)
    z = zipfile.ZipFile(SOURCES / "nspl.zip")
    cols = ["pcds", "doterm", "usrtypind", "lsoa21cd", "lad26cd", "ctry26cd", "rgn26cd", "icb26cd", "sicbl26cd", "lat", "long", "imd25ind"]
    parts = []
    for n in z.namelist():
        if "/multi_csv/" in n and n.endswith(".csv"):
            d = pd.read_csv(z.open(n), usecols=cols, dtype=str)
            d = d[d.doterm.isna() & (d.usrtypind == "0") & d.lat.notna()]
            d["lat"], d["long"] = d.lat.astype(float), d.long.astype(float)
            d = d[d.lat < 90]  # 99.999999 marks postcodes with no grid reference
            near = np.full(len(d), np.inf)
            site = np.full(len(d), "", dtype=object)
            for sid, (la, lo) in UK_SITES.items():
                dist = km(d.lat.to_numpy(), d.long.to_numpy(), la, lo)
                closer = dist < near
                near[closer], site[closer] = dist[closer], sid
            d["NEAREST_SITE_ID"], d["KM_TO_SITE"] = site, near
            parts.append(d[d.KM_TO_SITE <= CATCHMENT_KM])
    pc = pd.concat(parts, ignore_index=True).drop(columns=["doterm", "usrtypind"])
    pc = pc[pc.ctry26cd.isin(["E92000001", "W92000004"])]  # Census by LSOA is England and Wales only
    pc["imd25ind"] = pd.to_numeric(pc.imd25ind, errors="coerce")
    n_areas = {"E92000001": 33755, "W92000004": 1917}  # areas in IMD 2025 (England) and WIMD (Wales)
    pc["IMD_DECILE"] = np.ceil(pc.imd25ind / pc.ctry26cd.map(n_areas) * 10).clip(1, 10).astype("Int64")
    pc = pc[pc.IMD_DECILE.notna()]
    lad = lookup(z, "LAD")
    rgn = lookup(z, "RGN")
    icb = lookup(z, "ICB")
    pc["LOCAL_AUTHORITY_NAME"] = pc.lad26cd.map(lad).fillna(pc.lad26cd)  # 2025 names; a newer code keeps its code
    pc["REGION_NAME"] = np.where(pc.ctry26cd == "W92000004", "Wales", pc.rgn26cd.map(rgn))
    pc["ICB_NAME"] = pc.icb26cd.map(icb)
    pc.to_parquet(path)
    log(f"residential postcodes in the UK catchments: {len(pc):,} in {pc.lsoa21cd.nunique():,} LSOAs")
    return pc


def census(pc):
    """Census 2021 counts per LSOA for the catchment LSOAs, from Nomis (paged, cached)."""
    out = {}
    lsoas = sorted(pc.lsoa21cd.unique())
    for key, (ds, dim) in CENSUS.items():
        path = WORK / f"census_{key}.parquet"
        if path.exists():
            out[key] = pd.read_parquet(path)
            continue
        frames = []
        for i in range(0, len(lsoas), 100):
            offset = 0
            while True:  # Nomis returns at most 25,000 rows per call
                url = (f"https://www.nomisweb.co.uk/api/v01/dataset/{ds}.data.csv?date=latest&geography={','.join(lsoas[i:i + 100])}"
                       f"&measures=20100&select=geography_code,{dim}_code,{dim}_name,obs_value&recordoffset={offset}")
                with urllib.request.urlopen(url, timeout=300) as r:
                    body = r.read()
                if not body.strip():
                    break
                page = pd.read_csv(io.BytesIO(body), dtype={f"{dim.upper()}_CODE": str})
                frames.append(page)
                if len(page) < 25_000:
                    break
                offset += 25_000
        d = pd.concat(frames, ignore_index=True)
        d.columns = ["LSOA", "CODE", "CATEGORY", "N"]
        d["CODE"] = d.CODE.astype(str)
        d.to_parquet(path)
        out[key] = d
        log(f"census {key}: {d.LSOA.nunique():,} LSOAs, {d.CATEGORY.nunique()} categories")
    return out


def qof():
    """QOF 2024-25 adult prevalence per sub-ICB location for each CONDITIONS group, plus England as a whole."""
    path = WORK / "qof_subicb.parquet"
    if path.exists():
        return pd.read_parquet(path)
    z = zipfile.ZipFile(SOURCES / "qof2425.zip")
    p = pd.read_csv(z.open("PREVALENCE_2425.csv"))
    m = pd.read_csv(z.open("MAPPING_NHS_GEOGRAPHIES_2425.csv"), usecols=["PRACTICE_CODE", "SUB_ICB_ONS_CODE"])
    # adult denominator: the practice's 18-and-over list (from the CKD row); groups with their own list keep it
    adult = p[p.GROUP_CODE == "CKD"].set_index("PRACTICE_CODE").PRACTICE_LIST_SIZE
    p = p[p.GROUP_CODE.isin([v[0] for v in CONDITIONS.values() if v[0]])].copy()
    p["DENOM"] = np.where(p.PATIENT_LIST_TYPE == "TOTAL", p.PRACTICE_CODE.map(adult), p.PRACTICE_LIST_SIZE)
    p = p.merge(m, on="PRACTICE_CODE")
    g = p.groupby(["SUB_ICB_ONS_CODE", "GROUP_CODE"])[["REGISTER", "DENOM"]].sum()
    q = (g.REGISTER / g.DENOM).unstack()
    nat = p.groupby("GROUP_CODE")[["REGISTER", "DENOM"]].sum()
    q.loc["ENGLAND"] = nat.REGISTER / nat.DENOM
    q.to_parquet(path)
    log(f"QOF 2024-25 adult prevalence: {len(q) - 1} sub-ICB locations, England " +
        ", ".join(f"{k} {v:.1%}" for k, v in q.loc['ENGLAND'].items()))
    return q


def prep():
    WORK.mkdir(parents=True, exist_ok=True)
    census(postcodes())
    qof()


# ---------------------------------------------------------------- generate

def dists(c):
    """Per-LSOA probabilities: adult 5-year age bands, and the five TS021 high-level ethnic groups."""
    age = c["age"][c["age"].CATEGORY.isin(ADULT_AGE)].copy()
    age["N"] = age.N.astype(float)
    age.loc[age.CATEGORY == "Aged 15 to 19 years", "N"] *= 0.4  # only 18 and 19 are adults
    pa = age.groupby(["LSOA", "CATEGORY"]).N.sum().unstack(fill_value=0)
    eth = c["eth"][c["eth"].CODE.isin(ETHNIC_GROUP)].copy()
    eth["BAND"], eth["N"] = eth.CODE.map(ETHNIC_GROUP), eth.N.astype(float)
    pe = eth.groupby(["LSOA", "BAND"]).N.sum().unstack(fill_value=0)
    return pa.div(pa.sum(axis=1), axis=0), pe.div(pe.sum(axis=1), axis=0)


def draw(rng, probs, cols):
    """One category per row from a row-wise probability matrix."""
    p = probs / probs.sum(axis=1, keepdims=True)
    idx = (p.cumsum(axis=1) < rng.random((len(p), 1))).sum(axis=1).clip(0, len(cols) - 1)
    return np.asarray(cols)[idx]


def uk_people(rng, n, pc, pa, pe, bad):
    """UK people: postcodes weighted by residential postcodes per LSOA (a proxy for population), census mix per LSOA."""
    pc = pc[pc.lsoa21cd.isin(pa.index) & pc.lsoa21cd.isin(pe.index)]
    pick = pc.sample(n=n, replace=True, random_state=int(rng.integers(1e9))).reset_index(drop=True)
    bands = draw(rng, pa.loc[pick.lsoa21cd].to_numpy(), list(pa.columns))
    lo = np.array([ADULT_AGE[b][0] for b in bands]); hi = np.array([ADULT_AGE[b][1] for b in bands])
    age = rng.integers(lo, hi + 1)
    eth = draw(rng, pe.loc[pick.lsoa21cd].to_numpy(), list(pe.columns))
    return pd.DataFrame({
        "AGE": age, "ETHNIC_GROUP": eth, "COUNTRY": "GB", "POSTCODE": pick.pcds, "LOCALITY": pick.LOCAL_AUTHORITY_NAME,
        "REGION_NAME": pick.REGION_NAME, "NEAREST_SITE_ID": pick.NEAREST_SITE_ID, "LSOA_CODE": pick.lsoa21cd,
        "LOCAL_AUTHORITY_CODE": pick.lad26cd, "LOCAL_AUTHORITY_NAME": pick.LOCAL_AUTHORITY_NAME,
        "ICB_CODE": pick.icb26cd, "ICB_NAME": pick.ICB_NAME, "IMD_DECILE": pick.IMD_DECILE.astype("Int64"),
        "SUB_ICB": pick.sicbl26cd, "BAD_HEALTH": pick.lsoa21cd.map(bad).to_numpy(),
    })


def world_people(rng, n, loc):
    """People near the sites outside the UK: localities sampled by population, ages from a flat adult range."""
    loc = loc[(loc.COUNTRY != "GB") & (loc.POPULATION > 0)].copy()
    loc["W"] = loc.POPULATION / loc.groupby("SITE_ID").POPULATION.transform("sum")  # each site equally
    pick = loc.sample(n=n, replace=True, weights="W", random_state=int(rng.integers(1e9))).reset_index(drop=True)
    return pd.DataFrame({
        "AGE": rng.integers(18, 86, n), "ETHNIC_GROUP": None, "COUNTRY": pick.COUNTRY, "POSTCODE": None,
        "LOCALITY": pick.NAME_EN.fillna(pick.NAME), "REGION_NAME": pick.REGION, "NEAREST_SITE_ID": pick.SITE_ID,
        "LSOA_CODE": None, "LOCAL_AUTHORITY_CODE": None, "LOCAL_AUTHORITY_NAME": None, "ICB_CODE": None,
        "ICB_NAME": None, "IMD_DECILE": pd.array([pd.NA] * n, dtype="Int64"), "SUB_ICB": None, "BAD_HEALTH": np.nan,
    })


def bad_health(c):
    """Share of each LSOA's residents in bad or very bad health (Census 2021 TS037)."""
    h = c["health"][c["health"].CODE.isin(["_1", "_2", "_3", "_4", "_5"])].copy()
    h["N"] = h.N.astype(float)
    t = h.groupby("LSOA").N.sum()
    return h[h.CODE.isin(["_4", "_5"])].groupby("LSOA").N.sum().div(t).fillna(0)


def band_index(age):
    return np.searchsorted(AGE_BANDS, np.asarray(age, dtype=int), side="right") - 1


def smoking(rng, p):
    """Smoking status: current smoking falls with age and rises with deprivation; ex-smoking rises with age."""
    b = band_index(p.AGE)
    dep = np.where(p.IMD_DECILE.isna(), 1.0, 1.9 - 0.14 * p.IMD_DECILE.fillna(5).astype(float))  # decile 1 x1.76, decile 10 x0.5
    cur = np.asarray(SMOKE_AGE_CURRENT)[b] * dep
    ex = np.asarray(SMOKE_AGE_EX)[b]
    cur, ex = cur / cur.mean() * SMOKING_CURRENT, ex / ex.mean() * SMOKING_EX
    u = rng.random(len(p))
    return np.where(u < cur, "CURRENT", np.where(u < cur + ex, "EX", "NEVER"))


def conditions(rng, p, q):
    """One row per person per long-term condition. Each condition's risk combines age, sex, the area's health, smoking
    and conditions already drawn (LINKS), then is scaled so each sub-ICB matches its QOF prevalence (outside England,
    England's rate). Risks are drawn in CONDITIONS order, so a condition's links are always drawn before it."""
    n = len(p)
    b = band_index(p.AGE)
    male = (p.SEX == "M").to_numpy()
    bad = p.BAD_HEALTH.to_numpy(dtype=float)
    rel_health = np.where(np.isnan(bad), 1.0, bad / np.nanmean(bad))
    smoke = p.SMOKING_STATUS.to_numpy()
    area = np.where(p.SUB_ICB.isna() | ~p.SUB_ICB.isin(q.index), "ENGLAND", p.SUB_ICB.fillna("ENGLAND"))
    has, rows = {}, []
    for name, (group, fixed, age, mf, health, (rr_ex, rr_cur)) in CONDITIONS.items():
        r = np.asarray(age)[b] * np.where(male, 2 * mf / (1 + mf), 2 / (1 + mf)) * rel_health ** health
        r = r * np.where(smoke == "CURRENT", rr_cur, np.where(smoke == "EX", rr_ex, 1.0))
        for dep, mult in LINKS.get(name, []):
            r = r * np.where(has[dep], mult, 1.0)
        if fixed is not None:
            target = np.full(n, fixed)
        else:
            target = q.loc[area, group].to_numpy() * (TYPE2_SHARE if group == "DM" else 1.0)
        mean = pd.Series(r).groupby(area).transform("mean").to_numpy()
        prob = np.minimum(r / mean * target, 0.95)
        has[name] = rng.random(n) < prob
        idx = np.flatnonzero(has[name])
        # conditions are as recorded at trial screening (mid-2024), so every diagnosis is in 2024 or before
        span = np.minimum(p.AGE.to_numpy()[idx] - 19, 5 if name == "Lung cancer" else 30)   # lung cancer is recent
        year = SCREENING_YEAR - (rng.random(len(idx)) * np.maximum(span, 1)).astype(int)
        rows.append(pd.DataFrame({"PERSON_ID": p.PERSON_ID.to_numpy()[idx], "CONDITION": name, "DIAGNOSED_YEAR": year}))
    return pd.concat(rows, ignore_index=True).sort_values(["PERSON_ID", "CONDITION"]).reset_index(drop=True)


def write_gz(df, name):
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    with open(OUT / name, "wb") as f:
        with gzip.GzipFile(fileobj=f, mode="wb", mtime=0) as g:  # mtime 0: same data, byte-identical file
            g.write(buf.getvalue().encode())


def identities(rng, people):
    """Synthetic names, dates of birth and contact details, with Faker in each country's locale."""
    from faker import Faker
    n = len(people)
    sex = np.where(rng.random(n) < 0.51, "F", "M")
    first, last, addr, phone = [], [], [], []
    fakers = {}
    for i, (cc, s) in enumerate(zip(people.COUNTRY, sex)):
        f = fakers.get(cc)
        if f is None:
            f = fakers[cc] = Faker(LOCALE.get(cc, "en_GB"))
            f.seed_instance(SEED + len(fakers))
        first.append(f.first_name_female() if s == "F" else f.first_name_male())
        last.append(f.last_name())
        addr.append(f.street_address().replace("\n", ", "))
        phone.append(f.phone_number())
    dob = pd.Series(AS_OF - pd.to_timedelta(people.AGE.to_numpy() * 365 + rng.integers(0, 365, n), unit="D"))
    people = people.assign(SEX=sex, FIRST_NAME=first, LAST_NAME=last, ADDRESS_LINE_1=addr, PHONE=phone,
                           DATE_OF_BIRTH=dob.dt.date.to_numpy())
    # emails use the reserved example.org domain, so none can reach a real mailbox
    people["EMAIL"] = [f"{a}.{b}.{i}@example.org".lower().replace(" ", "") for i, (a, b) in enumerate(zip(people.FIRST_NAME, people.LAST_NAME))]
    return people


def generate():
    pc = pd.read_parquet(WORK / "postcodes_v2.parquet")
    c = {k: pd.read_parquet(WORK / f"census_{k}.parquet") for k in CENSUS}
    loc = pd.read_csv(REFERENCE, dtype={"SITE_ID": str, "COUNTRY": str})
    q = pd.read_parquet(WORK / "qof_subicb.parquet")
    rng = np.random.default_rng(SEED)
    pa, pe = dists(c)
    n_uk = round(N_PEOPLE * UK_SHARE)
    p = pd.concat([uk_people(rng, n_uk, pc, pa, pe, bad_health(c)), world_people(rng, N_PEOPLE - n_uk, loc)], ignore_index=True)
    p = p.sample(frac=1, random_state=int(rng.integers(1e9))).reset_index(drop=True)  # mix UK and elsewhere in ID order
    p = identities(rng, p)
    p["PERSON_ID"] = [f"REG{1000000 + i}" for i in range(len(p))]
    p["COUNTRY_NAME"] = p.COUNTRY.map(COUNTRY_NAME)
    p["REGISTERED_ON"] = pd.Series(AS_OF - pd.to_timedelta(rng.integers(30, 365 * 6, len(p)), unit="D")).dt.date.to_numpy()
    # consent: contact is the most common; sharing and samples are narrower, and only given with contact
    p["CONSENT_CONTACT"] = rng.random(len(p)) < 0.86
    p["CONSENT_DATA_SHARING"] = p.CONSENT_CONTACT & (rng.random(len(p)) < 0.74)
    p["CONSENT_SAMPLES"] = p.CONSENT_CONTACT & (rng.random(len(p)) < 0.58)
    p["SMOKING_STATUS"] = smoking(rng, p)
    cond = conditions(rng, p, q)
    OUT.mkdir(parents=True, exist_ok=True)
    write_gz(p[COLUMNS], "registry_person.csv.gz")
    write_gz(cond[CONDITION_COLUMNS], "registry_condition.csv.gz")
    log(f"wrote {len(p):,} people and {len(cond):,} conditions to {OUT}")


# ---------------------------------------------------------------- validate

def validate():
    p = pd.read_csv(OUT / "registry_person.csv.gz", dtype=str)
    c = {k: pd.read_parquet(WORK / f"census_{k}.parquet") for k in CENSUS}
    pa, pe = dists(c)
    ok = True

    def check(name, cond, detail):
        nonlocal ok
        ok &= bool(cond)
        log(f"{'PASS' if cond else 'FAIL'}  {name}: {detail}")

    uk = p[p.COUNTRY == "GB"]
    check("row count", len(p) == N_PEOPLE, f"{len(p):,}")
    check("unique ids", p.PERSON_ID.is_unique, "PERSON_ID")
    check("UK share", abs(len(uk) / len(p) - UK_SHARE) < 0.01, f"{len(uk) / len(p):.3f}")
    check("adults only", p.AGE.astype(int).between(18, 94).all(), f"{p.AGE.astype(int).min()}-{p.AGE.astype(int).max()}")
    check("UK fields complete", uk[["POSTCODE", "LSOA_CODE", "IMD_DECILE", "ETHNIC_GROUP", "ICB_CODE"]].notna().all().all(), "postcode, LSOA, IMD, ethnic group, ICB")
    check("no deprivation outside the UK", p.loc[p.COUNTRY != "GB", "IMD_DECILE"].isna().all(), "IMD is UK-only")
    check("emails on example.org", p.EMAIL.str.endswith("@example.org").all(), "reserved domain")
    # distributions: the sample's mix against the catchment's census mix (total variation distance)
    w = uk.LSOA_CODE.value_counts(normalize=True)
    for key, dist, col, f in [("ethnic group", pe, "ETHNIC_GROUP", None), ("age band", pa, "AGE", lambda a: next(b for b, (lo, hi) in ADULT_AGE.items() if lo <= int(a) <= hi))]:
        expected = dist.loc[w.index].mul(w, axis=0).sum()
        got = (uk[col].map(f) if f else uk[col]).value_counts(normalize=True).reindex(expected.index, fill_value=0)
        tvd = 0.5 * (expected - got).abs().sum()
        check(f"{key} mix vs census", tvd < 0.03, f"TVD {tvd:.4f}")
    dec = uk.IMD_DECILE.astype(int).value_counts().sort_index()
    check("deprivation spread", len(dec) == 10 and dec.min() >= 0.02 * len(uk), " ".join(f"{k}:{v}" for k, v in dec.items()))
    # conditions: area prevalence against QOF, and the gradients and links the data should show
    cond = pd.read_csv(OUT / "registry_condition.csv.gz", dtype={"PERSON_ID": str})
    q = pd.read_parquet(WORK / "qof_subicb.parquet")
    pc = pd.read_parquet(WORK / "postcodes_v2.parquet")[["pcds", "sicbl26cd"]].drop_duplicates("pcds").set_index("pcds").sicbl26cd
    uk = uk.assign(SUB_ICB=uk.POSTCODE.map(pc))
    flag = {c: p.PERSON_ID.isin(set(cond.loc[cond.CONDITION == c, "PERSON_ID"])) for c in CONDITIONS}
    big = uk.SUB_ICB.value_counts()
    big = big[big >= 3000].index
    errs, detail = [], []
    for c, (group, fixed, *_rest) in CONDITIONS.items():
        if group is None:
            continue
        got = flag[c][uk.index].groupby(uk.SUB_ICB).mean().reindex(big)
        want = q.loc[big, group] * (TYPE2_SHARE if group == "DM" else 1.0)
        n = uk.SUB_ICB.value_counts().reindex(big)
        z = ((got - want) / np.sqrt(want * (1 - want) / n)).abs().mean()   # sampling noise sets the scale
        errs.append(z)
        detail.append(f"{group} {z:.2f}")
    check("sub-ICB prevalence vs QOF", max(errs) < 1.5, f"mean |z| per condition over {len(big)} sub-ICBs: " + ", ".join(detail))
    age = p.AGE.astype(int)
    hyp = flag["Hypertension"]
    check("age gradient", hyp[age >= 70].mean() > 5 * hyp[age < 30].mean(), f"hypertension 70+ {hyp[age >= 70].mean():.1%}, under 30 {hyp[age < 30].mean():.1%}")
    copd, d = flag["COPD"][uk.index], uk.IMD_DECILE.astype(int)
    check("deprivation gradient", copd[d <= 2].mean() > 1.5 * copd[d >= 9].mean(), f"COPD deciles 1-2 {copd[d <= 2].mean():.1%}, 9-10 {copd[d >= 9].mean():.1%}")
    ckd, dm = flag["Chronic kidney disease"], flag["Type 2 diabetes"]
    check("CKD follows diabetes", ckd[dm].mean() > 1.8 * ckd.mean(), f"CKD with diabetes {ckd[dm].mean():.1%}, overall {ckd.mean():.1%}")
    lc = flag["Lung cancer"].mean()
    check("lung cancer is rare", 0.0005 < lc < 0.01, f"{lc:.2%}")
    smk = p.SMOKING_STATUS.value_counts(normalize=True)
    check("smoking mix", abs(smk.get("CURRENT", 0) - SMOKING_CURRENT) < 0.01, " ".join(f"{k}:{v:.1%}" for k, v in smk.items()))
    log("ALL CHECKS PASSED" if ok else "SOME CHECKS FAILED")
    return ok


if __name__ == "__main__":
    stage = sys.argv[1] if len(sys.argv) > 1 else ""
    if stage == "prep":
        prep()
    elif stage == "generate":
        generate()
    elif stage == "validate":
        sys.exit(0 if validate() else 1)
    else:
        sys.exit(__doc__)
