#!/usr/bin/env python3
"""Build the pharma master data: the one synthetic company every part of the lab reads.

Run once, offline, by the lab team (attendees never run it). It writes data/master/*.csv.gz, which the research
seed, the clinical trials app and the product costing app all load, so a study, its compound, its sites and its
investigators are the same rows wherever they appear: NOVA-202 in partner data sharing is NOVA-202 in the clinical
trials app, and NVX-202 is the product the finance team costs.

Everything is fictional: compound codes, generic names, programmes, studies, site names, people and plants. Cities
and countries are real places. See docs/SYNTHETIC_DATA.md for the standard this follows.

  ~/data_sources/venv/bin/python setup/tools/build_pharma_master.py generate   # data/master/*.csv.gz
  ~/data_sources/venv/bin/python setup/tools/build_pharma_master.py validate   # keys, fixed rows, deny-list

Needs: pandas, numpy, faker (the shared venv at ~/data_sources/venv has them). No downloads.
"""
import gzip
import io
import os
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/master"
SEED = 20261202
sys.path.insert(0, str(Path(__file__).resolve().parent))
import pharma_names as names  # noqa: E402
AS_OF = pd.Timestamp("2026-12-01")

# ---------------------------------------------------------------- compounds: fictional codes and generic names
# One per asset in the clinical trials app (pharma_names.ASSETS maps the app's product names onto these).
COMPOUNDS = [
    # id,       generic name,     modality,          therapeutic area,  mechanism
    ("NVX-101", "novacitinib",    "Small molecule",  "Immunology",      "Oral JAK1 inhibitor"),
    ("NVX-202", "glifenor",       "Small molecule",  "Metabolism",      "SGLT2 inhibitor"),
    ("NVX-303", "relvamab",       "Biologic",        "Oncology",        "Anti-PD-1 monoclonal antibody"),
    ("NVX-404", "brontaclin",     "Small molecule",  "Respiratory",     "Inhaled long-acting muscarinic antagonist"),
    ("NVX-505", "cardivastat",    "Small molecule",  "Cardiovascular",  "Cardiac myosin activator"),
    ("NVX-606", "memoratide",     "Peptide",         "Neuroscience",    "Anti-tau peptide"),
    ("NVX-707", "artrelimab",     "Biologic",        "Immunology",      "Anti-IL-6 receptor antibody"),
    ("NVX-808", "oculiprant",     "Biologic",        "Ophthalmology",   "Anti-VEGF fusion protein"),
    ("NVX-909", "vacnorel",       "Vaccine",         "Vaccines",        "mRNA vaccine against SARS-CoV-2 variants"),
    ("NVX-919", "lumbrafen",      "Small molecule",  "Neuroscience",    "Peripheral NaV1.8 channel blocker"),
]

# The three studies shared with research partners, exactly as the lab has always had them. In the clinical trials
# app they are its atopic dermatitis, type 2 diabetes and lung cancer studies (pharma_names.STUDY_EXCEPTIONS);
# these rows win over the app's own title, phase and status.
RESEARCH = [
    ("NOVA-101", "Oral JAK inhibitor in moderate to severe atopic dermatitis", "Immunology", "NVX-101", 2, "Completed"),
    ("NOVA-202", "Once-daily SGLT2 inhibitor in type 2 diabetes with CKD", "Metabolism", "NVX-202", 3, "Ongoing"),
    ("NOVA-303", "Anti-PD-1 combination in first-line non-small cell lung cancer", "Oncology", "NVX-303", 2, "Ongoing"),
]
RESEARCH_STUDIES = tuple(r[0] for r in RESEARCH)

# The research-sharing sites, unchanged; every research study runs at all twelve.
RESEARCH_SITES = [
    ("S01", "United Kingdom", "EU", "Cambridge"), ("S02", "United Kingdom", "EU", "Manchester"),
    ("S03", "Sweden", "EU", "Gothenburg"), ("S04", "Germany", "EU", "Munich"),
    ("S05", "France", "EU", "Lyon"), ("S06", "Spain", "EU", "Barcelona"),
    ("S07", "United States", "NA", "Boston"), ("S08", "United States", "NA", "Houston"),
    ("S09", "Canada", "NA", "Toronto"), ("S10", "Japan", "APAC", "Osaka"),
    ("S11", "Australia", "APAC", "Melbourne"), ("S12", "South Korea", "APAC", "Seoul"),
]
REGION = {"Europe": "EU", "North America": "NA", "Asia Pacific": "APAC", "Middle East": "MEA", "Global": "Global"}
LOCALE = {"United Kingdom": "en_GB", "Sweden": "sv_SE", "Germany": "de_DE", "France": "fr_FR", "Spain": "es_ES",
          "United States": "en_US", "Canada": "en_CA", "Japan": "ja_JP", "Australia": "en_AU", "South Korea": "ko_KR"}
SPECIALTY = {"NOVA-101": "Dermatology", "NOVA-202": "Endocrinology", "NOVA-303": "Thoracic oncology"}

# The clinical trials app's original synthetic snapshot: the source for the rest of the portfolio (programmes,
# studies, institutions, investigators, the sponsor's team). Not committed; see data/master/README.md.
SNAP = Path(os.environ.get("CLINICAL_SNAPSHOT", Path.home() / "data_sources/clinical_crm_snapshot"))

# manufacturing plants: fictional names and towns; the country is real, the coordinates are a point in that country.
# Roles match the product costing story (API plants, formulation, biologics).
PLANTS = [
    ("PL01", "Northgate API Plant", "Northgate", "United Kingdom", 53.80, -1.55, "Active pharmaceutical ingredients"),
    ("PL02", "Lakeside Formulation", "Lakeside", "Sweden", 59.33, 18.07, "Oral solids and liquids"),
    ("PL03", "Riverside Biologics", "Riverside", "Ireland", 53.35, -6.26, "Biologics and sterile injectables"),
    ("PL04", "Bayview API", "Bayview", "United States", 39.95, -75.17, "Active pharmaceutical ingredients"),
    ("PL05", "Eastfield API and Formulation", "Eastfield", "India", 18.52, 73.86, "API and formulation"),
]
MARKETS = [("US", "United States", "USD"), ("EU", "Europe", "EUR"), ("JP", "Japan", "JPY"),
           ("EM", "Emerging Markets", "USD")]

# finished products: what the finance team costs. The product costing app's SAP material number is PRODUCT_ID-FIN,
# and a compound's active substance is COMPOUND_ID-API. COSTING_GROUP is the app's material group (MATKL), which
# drives its story (API-sensitive groups, winter-seasonal respiratory and heart failure lines).
PRODUCTS = [
    # product id,      compound,  description,                               dosage form,      group,     unit, seasonal
    ("NVX-101-T10",  "NVX-101", "Novacitinib tablets 10 mg",                "Tablet",         "TABLET",  "EA", False),
    ("NVX-202-C25",  "NVX-202", "Glifenor capsules 25 mg",                  "Capsule",        "CAPSULE", "EA", False),
    ("NVX-808-I40",  "NVX-808", "Oculiprant injection 40 mg/mL",            "Injection",      "INJECT",  "ML", False),
    ("NVX-505-T05",  "NVX-505", "Cardivastat tablets 5 mg",                 "Tablet",         "TABLET",  "EA", True),
    ("NVX-404-N02",  "NVX-404", "Brontaclin nebuliser solution 2 mg/mL",    "Oral solution",  "ORAL",    "ML", True),
    ("NVX-707-B100", "NVX-707", "Artrelimab 100 mg",                        "Biologic",       "BIOLOG",  "EA", False),
    ("NVX-606-P15",  "NVX-606", "Memoratide transdermal patches 15 mg/24 h", "Patch",          "PATCH",   "EA", False),
    ("NVX-202-T20",  "NVX-202", "Glifenor tablets 20 mg",                   "Tablet",         "TABLET",  "EA", False),
    ("NVX-404-I90",  "NVX-404", "Brontaclin inhaler 90 mcg",                "Inhaler",        "INHALE",  "EA", True),
    ("NVX-303-V200", "NVX-303", "Relvamab IV infusion 200 mg",              "IV infusion",    "INJECT",  "ML", False),
]
# active substances the plants make for the finished products (the app's semi-finished materials)
ACTIVE_SUBSTANCES = [("NVX-101", "API"), ("NVX-202", "API"), ("NVX-808", "API"), ("NVX-707", "BIOL")]

# never in any generated file: real-company names, plus the source app's own names and places (from the private
# file on the build machine, when present)
DENY = ["pfizer", "novartis", r"\broche\b", "sanofi", r"\bmerck\b", "glaxo", r"\bgsk\b",
        r"\blilly\b", r"\bbayer\b", "takeda", r"\bamgen\b", "gilead", "biogen", "abbvie", "regeneron", "novo nordisk",
        "boehringer", "moderna",
        # the original app's made-up variants of real molecules (real generic names as background therapy are fine)
        "pembrolizumab-next", "dupilumab-plus", "adalimumab-bio", "ranibizumab-eye", "tiotropium-x",
        "atorvastatin-plus", "metformin-extended", "donepezil-advanced", "oxycodone-controlled", "respiflow", "oncoshield",
        "diabecare", "dermaheal", "cardioguard", "neurobridge", "rheumarelief", "visionclear", "immunovax", "painaway"]
# the snapshot's own table names that carry the source app's branding (from the private file too)
TEAM_TABLE = None
try:
    import pharma_private
    DENY += pharma_private.DENY
    TEAM_TABLE = getattr(pharma_private, "TEAM_TABLE", None)
except ImportError:
    pass


def snap(name):
    """One table from the clinical trials app's snapshot (crm/ or trial/)."""
    for d in ("crm", "trial"):
        p = SNAP / d / f"{name}.parquet"
        if p.exists():
            return pd.read_parquet(p)
    raise SystemExit(f"{name} not in the snapshot at {SNAP}: see data/master/README.md, Sources")


def write_gz(df, name):
    """Gzipped CSV with no timestamp in the header, so the same data gives the same bytes."""
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=9, mtime=0) as gz:
        gz.write(df.to_csv(index=False, lineterminator="\n").encode("utf-8"))
    (OUT / f"{name}.csv.gz").write_bytes(buf.getvalue())
    print(f"  {name}: {len(df):,} rows")


def frames():
    from faker import Faker

    rng = np.random.default_rng(SEED)
    compound = pd.DataFrame(COMPOUNDS, columns=["COMPOUND_ID", "GENERIC_NAME", "MODALITY", "THERAPEUTIC_AREA", "MECHANISM"])
    ta = dict(compound[["COMPOUND_ID", "THERAPEUTIC_AREA"]].values)

    # programmes: the app's, with its product name replaced by the master compound
    p = snap("ENGAGEMENT.PROGRAMME")
    programme = pd.DataFrame({"PROGRAMME_ID": p.PROGRAMME_ID, "COMPOUND_ID": p.ASSET.map(names.COMPOUND_FOR_PRODUCT),
                              "DISEASE": p.INDICATION_GROUP})
    programme["THERAPEUTIC_AREA"] = programme.COMPOUND_ID.map(ta)

    # studies: every study the app knows (active, early phase, historical), re-keyed onto NOVA-nnn
    proto = snap("ENGAGEMENT.PROTOCOL")[["STUDY_ID", "STUDY_NAME", "PHASE_CODE", "STATUS", "PROGRAMME_ID"]]
    hist = snap("ENGAGEMENT.HISTORICAL_STUDY")[["STUDY_ID", "START_DATE", "END_DATE", "STATUS"]].rename(columns={"STATUS": "H_STATUS"})
    raw = snap("RAW.STUDY")[["ID", "ENROLLMENT_START_DATE", "TARGET_ENROLLMENT_END_DATE"]].rename(columns={"ID": "STUDY_ID"})
    st = proto.merge(hist, on="STUDY_ID", how="left").merge(raw, on="STUDY_ID", how="left")
    st["START_DATE"] = st.START_DATE.fillna(st.ENROLLMENT_START_DATE)
    st["END_DATE"] = st.END_DATE.fillna(st.TARGET_ENROLLMENT_END_DATE)
    st["APP_STUDY_ID"] = st.STUDY_ID
    st["STUDY_ID"] = st.STUDY_ID.map(names.study_id)
    st = st.merge(programme[["PROGRAMME_ID", "COMPOUND_ID", "DISEASE", "THERAPEUTIC_AREA"]], on="PROGRAMME_ID")
    roman = {"I": 1, "II": 2, "III": 3, "IV": 4}
    study = pd.DataFrame({
        "STUDY_ID": st.STUDY_ID, "STUDY_TITLE": st.STUDY_NAME.map(names.rewrite), "THERAPEUTIC_AREA": st.THERAPEUTIC_AREA,
        "INVESTIGATIONAL_PRODUCT": st.COMPOUND_ID, "PHASE": st.PHASE_CODE.map(roman), "STATUS": st.STATUS,
        "PROGRAMME_ID": st.PROGRAMME_ID, "DISEASE": st.DISEASE,
        "START_DATE": pd.to_datetime(st.START_DATE).dt.date, "END_DATE": pd.to_datetime(st.END_DATE).dt.date,
        "TARGET_ENROLMENT": None, "IN_RESEARCH_SHARE": st.STUDY_ID.isin(RESEARCH_STUDIES),
        "APP_STUDY_ID": st.APP_STUDY_ID})
    for sid, title, area, product, phase, status in RESEARCH:   # the research rows win
        i = study.index[study.STUDY_ID == sid][0]
        study.loc[i, ["STUDY_TITLE", "THERAPEUTIC_AREA", "INVESTIGATIONAL_PRODUCT", "PHASE", "STATUS", "TARGET_ENROLMENT"]] = \
            [title, area, product, phase, status, 200]
    study = study.sort_values("STUDY_ID").reset_index(drop=True)
    study["PHASE"] = study.PHASE.astype(int)

    # sites: the twelve research-sharing sites, then the app's institutions (their own neutral INS- keys)
    inst = snap("MDM.INSTITUTION")
    site = pd.concat([
        pd.DataFrame([(sid, c, r, city, f"{city} Clinical Research Unit", "Research site", None, True)
                      for sid, c, r, city in RESEARCH_SITES],
                     columns=["SITE_ID", "COUNTRY", "REGION", "CITY", "SITE_NAME", "SITE_TYPE", "CTMS_ORGANIZATION_ID", "IN_RESEARCH_SHARE"]),
        pd.DataFrame({"SITE_ID": inst.INSTITUTION_ID, "COUNTRY": inst.COUNTRY_NAME, "REGION": inst.REGION.map(REGION),
                      "CITY": inst.CITY, "SITE_NAME": inst.INSTITUTION_NAME, "SITE_TYPE": inst.INSTITUTION_TYPE,
                      "CTMS_ORGANIZATION_ID": inst.CTMS_ORGANIZATION_ID, "IN_RESEARCH_SHARE": False}),
    ], ignore_index=True)

    # investigators: the app's (synthetic people), then one principal investigator per research site
    inv = snap("MDM.INVESTIGATOR")
    investigator = pd.DataFrame({"INVESTIGATOR_ID": inv.INVESTIGATOR_ID, "SITE_ID": inv.PRIMARY_INSTITUTION_ID,
                                 "FULL_NAME": inv.FULL_NAME, "SPECIALTY": inv.SPECIALTY, "THERAPEUTIC_AREA": inv.THERAPEUTIC_AREA,
                                 "COUNTRY": inv.COUNTRY_NAME, "EMAIL": inv.EMAIL.map(names.rewrite)})
    extra = []
    for k, (sid, country, _r, city) in enumerate(RESEARCH_SITES):
        fake = Faker(LOCALE[country]); fake.seed_instance(SEED + 10 + k)
        first, last = fake.first_name(), fake.last_name()
        handle = re.sub(r"[^a-z]", "", (first[:1] + last).lower()) or f"pi{k}"
        extra.append((f"INV-3{k:04d}", sid, f"{first} {last}", "Clinical research", "Multiple", country,
                      f"{handle}@{city.lower().replace(' ', '')}-cru.example.org"))
    investigator = pd.concat([investigator, pd.DataFrame(extra, columns=investigator.columns)], ignore_index=True)

    # study-sites: the app's (SITE- keys, at an institution, with a PI), then the research studies at S01-S12
    ss = snap("RAW.STUDY_SITE").merge(snap("RAW.STUDY_COUNTRY")[["ID", "STUDY_ID"]].rename(columns={"ID": "STUDY_COUNTRY_ID"}),
                                      on="STUDY_COUNTRY_ID")
    org = dict(inst[["CTMS_ORGANIZATION_ID", "INSTITUTION_ID"]].dropna().values)
    src = snap("MDM.SOURCE_INVESTIGATOR_RECORD"); xref = snap("MDM.INVESTIGATOR_XREF")
    pi = src[src.SOURCE_KEY.fillna("").str.startswith("PI-")].merge(xref, on="SOURCE_RECORD_ID")
    pi = dict(pi[["SOURCE_KEY", "INVESTIGATOR_ID"]].drop_duplicates("SOURCE_KEY").values)
    study_site = pd.DataFrame({"STUDY_SITE_ID": ss.ID, "STUDY_ID": ss.STUDY_ID.map(names.study_id),
                               "SITE_ID": ss.ORGANIZATION_ID.map(org), "PRINCIPAL_INVESTIGATOR_ID": ss.PERSON_ID.map(pi),
                               "SOURCE": "Clinical trials app"})
    research_ss = [(f"{s}-{sid}", s, sid, f"INV-3{k:04d}", "Research sharing")
                   for s in RESEARCH_STUDIES for k, (sid, *_x) in enumerate(RESEARCH_SITES)]
    study_site = pd.concat([study_site, pd.DataFrame(research_ss, columns=study_site.columns)], ignore_index=True)

    plant = pd.DataFrame(PLANTS, columns=["PLANT_ID", "PLANT_NAME", "TOWN", "COUNTRY", "LATITUDE", "LONGITUDE", "CAPABILITY"])
    market = pd.DataFrame(MARKETS, columns=["MARKET_ID", "MARKET_NAME", "CURRENCY"])
    product = pd.DataFrame(PRODUCTS, columns=["PRODUCT_ID", "COMPOUND_ID", "DESCRIPTION", "DOSAGE_FORM", "COSTING_GROUP",
                                              "UNIT", "WINTER_SEASONAL"])
    gen = dict(compound[["COMPOUND_ID", "GENERIC_NAME"]].values)
    substance = pd.DataFrame([(f"{c}-API", c, f"{gen[c].capitalize()} {'biologic' if g == 'BIOL' else 'active'} substance", g)
                              for c, g in ACTIVE_SUBSTANCES],
                             columns=["SUBSTANCE_ID", "COMPOUND_ID", "DESCRIPTION", "COSTING_GROUP"])

    # the sponsor's own clinical team: the app's (synthetic people)
    if not TEAM_TABLE:
        raise SystemExit("Set TEAM_TABLE in setup/tools/pharma_private.py: the snapshot's sponsor team table")
    t = snap(TEAM_TABLE)
    sponsor_team = pd.DataFrame({"MEMBER_ID": t.TEAM_MEMBER_ID, "FULL_NAME": t.FULL_NAME, "ROLE": t.JOB_TITLE,
                                 "FUNCTION": t.FUNCTION, "REGION": t.REGION, "EMAIL": t.EMAIL.map(names.rewrite)})

    return {"compound": compound, "programme": programme, "study": study, "site": site, "study_site": study_site,
            "investigator": investigator, "plant": plant, "market": market, "product": product,
            "substance": substance, "sponsor_team": sponsor_team}


def generate():
    OUT.mkdir(parents=True, exist_ok=True)
    print(f"Writing {OUT.relative_to(ROOT)}/ (seed {SEED})")
    for name, df in frames().items():
        for c in [c for c in df.columns[df.dtypes == object] if c != "APP_STUDY_ID"]:
            df[c] = df[c].map(names.rewrite)   # the app's source text onto the lab's names
        write_gz(df, name)


def read(name):
    return pd.read_csv(OUT / f"{name}.csv.gz", keep_default_na=False)


def deny_hits(paths):
    """Every deny-listed term in the given files: [(path, term, line)]."""
    pats = [re.compile(p, re.I) for p in DENY]
    hits = []
    for p in paths:
        text = gzip.decompress(p.read_bytes()).decode() if p.suffix == ".gz" else p.read_text(errors="ignore")
        for ln, line in enumerate(text.splitlines(), 1):
            hits += [(p, pat.pattern, ln) for pat in pats if pat.search(line)]
    return hits


def validate():
    ok = True

    def check(cond, msg):
        nonlocal ok
        print(("PASS " if cond else "FAIL ") + msg)
        ok &= bool(cond)

    d = {n: read(n) for n in ["compound", "programme", "study", "site", "study_site", "investigator", "plant",
                              "market", "product", "substance", "sponsor_team"]}
    # the research-sharing rows must never move: the lab's checks and Expect lines depend on them
    fixed = d["study"][d["study"].STUDY_ID.isin(RESEARCH_STUDIES)].set_index("STUDY_ID")
    check(fixed.loc["NOVA-202", "STUDY_TITLE"] == "Once-daily SGLT2 inhibitor in type 2 diabetes with CKD"
          and fixed.loc["NOVA-101", "STATUS"] == "Completed" and int(fixed.loc["NOVA-303", "PHASE"]) == 2,
          "NOVA-101/202/303 unchanged")
    s12 = d["site"][d["site"].IN_RESEARCH_SHARE.astype(str) == "True"]
    check(sorted(s12.SITE_ID) == [f"S{i:02d}" for i in range(1, 13)] and s12.set_index("SITE_ID").CITY["S07"] == "Boston",
          "S01-S12 unchanged")
    for name, key in [("compound", "COMPOUND_ID"), ("programme", "PROGRAMME_ID"), ("study", "STUDY_ID"),
                      ("site", "SITE_ID"), ("study_site", "STUDY_SITE_ID"), ("investigator", "INVESTIGATOR_ID"),
                      ("plant", "PLANT_ID"), ("product", "PRODUCT_ID"), ("sponsor_team", "MEMBER_ID")]:
        check(d[name][key].is_unique, f"{name}.{key} unique")
    check(set(d["study"].INVESTIGATIONAL_PRODUCT) <= set(d["compound"].COMPOUND_ID), "every study's product is a compound")
    active = set(d["study"][~d["study"].STATUS.isin(["Completed"])].STUDY_ID) - {"NOVA-525"}
    check(set(d["study_site"].SITE_ID) <= set(d["site"].SITE_ID) and set(d["study_site"].STUDY_ID) <= set(d["study"].STUDY_ID)
          and active <= set(d["study_site"].STUDY_ID), "every active study has sites; every study-site is a known study and site")
    check(set(d["study_site"].PRINCIPAL_INVESTIGATOR_ID) <= set(d["investigator"].INVESTIGATOR_ID), "every study-site has a PI")
    check(set(d["product"].COMPOUND_ID) <= set(d["compound"].COMPOUND_ID) and set(d["substance"].COMPOUND_ID) <= set(d["compound"].COMPOUND_ID),
          "every product and active substance is a known compound")
    rs = d["study_site"][d["study_site"].STUDY_ID.isin(RESEARCH_STUDIES) & (d["study_site"].SOURCE == "Research sharing")]
    check(len(rs) == 36 and set(rs.SITE_ID) == {f"S{i:02d}" for i in range(1, 13)}, "each research study runs at S01-S12")
    check(d["study"].set_index("STUDY_ID").APP_STUDY_ID.reindex(list(RESEARCH_STUDIES)).tolist() == ["VT-510", "VT-505", "VT-504"],
          "NOVA-101/202/303 are the clinical trials app's VT-510/505/504")
    check(set(d["programme"].COMPOUND_ID) <= set(d["compound"].COMPOUND_ID) and len(d["programme"]) == 16, "16 programmes, each a compound")
    emails = pd.concat([d["investigator"].EMAIL, d["sponsor_team"].EMAIL])
    check((emails.str.endswith(".example.org") | emails.str.endswith("@example.org")).all(), "every email is on example.org")
    hits = deny_hits(sorted(OUT.glob("*.csv.gz")))
    check(not hits, f"no deny-listed names ({len(hits)} found{': ' + ', '.join(f'{p.name}:{l} {t}' for p, t, l in hits[:5]) if hits else ''})")
    big = [p.name for p in OUT.glob("*.csv.gz") if p.stat().st_size > 50e6]
    check(not big, "every file under 50 MB")
    print("ALL CHECKS PASSED" if ok else "SOME CHECKS FAILED")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "validate"
    {"generate": generate, "validate": validate}[cmd]()
