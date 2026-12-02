#!/usr/bin/env python3
"""Build the bill of materials behind product costing: which materials make up each finished product, and what each costs.

Run once, offline, by the lab team (docs/SYNTHETIC_DATA.md). Reads the costed products, plants and cost components
from data/product_costing/ (built by build_product_costing.py) and splits each product's May 2026 standard and actual
cost for API, excipients, solvents and packaging across its component lines, so the lines add back to the cost the
costing app reports.

  ~/data_sources/venv/bin/python setup/tools/build_bom.py generate   # data/product_costing/bom_component.csv.gz
  ~/data_sources/venv/bin/python setup/tools/build_bom.py validate   # ties to the cost split, story, deny-list

Needs: pandas, numpy (the shared venv). No downloads.
"""
import gzip
import io
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/product_costing"
sys.path.insert(0, str(Path(__file__).resolve().parent))

SEED = 20261202                      # date-style seed; one stream per product so changing one leaves the rest alone
FISCAL_YEAR, PERIOD = 2026, 5        # the month the tour tells the margin story about
AS_OF = "2026-05"

# cost component -> (component type shown in the app, how many lines it is split into, lines for each line)
LINES = {
    "API / Drug Substance": ["Active substance"],
    "Excipients & Solvents": ["Filler", "Binder", "Solvent"],
    "Primary Packaging": ["Primary pack"],
    "Secondary Packaging": ["Carton", "Leaflet"],
}
NAMES = {
    "Filler": ["Microcrystalline Cellulose PH102", "Lactose Monohydrate 200M"],
    "Binder": ["Povidone K30", "Hypromellose E5"],
    "Solvent": ["Water for Injection", "Purified Water"],
    "Primary pack": {"TABLET": "Blister Foil Alu-Alu 250mm", "CAPSULE": "HDPE Bottle 100mL", "INJECT": "Glass vial 10 mL, type I",
                     "ORAL": "HDPE Bottle 100mL", "INHALE": "Inhaler canister 12 mL", "BIOL": "Pre-filled syringe 1 mL",
                     "BIOLOG": "Pre-filled syringe 1 mL", "PATCH": "Laminated backing film"},
    "Carton": ["Printed carton, 28 count"],
    "Leaflet": ["Patient information leaflet"],
}
SUPPLIERS = {"ingredient": ["Harrowgate Chemicals", "Tarnwick Ingredients", "Saltmarsh Biologics", "Quillon Excipients"],
             "pack": ["Corvane Packaging", "Eastbourne Polymers", "Brackenridge Glass", "Lindenmere Materials"]}
SINGLE_SOURCE_API = {"NVX-101", "NVX-202", "NVX-707", "NVX-808"}   # the active substances made in-house stay single-sourced
HOT = {("NVX-202", "Active substance"): 1.22, ("NVX-707", "Active substance"): 1.28,   # planted: the May cost climb sits in a few lines
       ("NVX-101", "Active substance"): 1.18, ("NVX-404", "Primary pack"): 1.20}


def rng_for(matnr):
    return np.random.default_rng(SEED + sum(map(ord, matnr)))


def frame():
    split = pd.read_csv(OUT / "cost_component_split.csv.gz", keep_default_na=False)
    split = split[(split.GJAHR.astype(int) == FISCAL_YEAR) & (split.POPER.astype(int) == PERIOD)]
    mm = pd.read_csv(OUT / "material_master.csv.gz", keep_default_na=False)
    fin = mm[mm.MTART == "FERT"].set_index("MATNR")
    avg = split.groupby(["MATNR", "COST_COMPONENT"])[["STANDARD_COST", "ACTUAL_COST"]].mean()
    rows = []
    for matnr in sorted(fin.index):
        rng = rng_for(matnr)
        compound = "-".join(matnr.split("-")[:2])
        group = fin.loc[matnr, "MATKL"]
        line_no = 0
        for comp, kinds in LINES.items():
            std, act = avg.loc[(matnr, comp)]
            w = rng.dirichlet(np.full(len(kinds), 6.0))
            ratio = act / std
            for kind, share in zip(kinds, w):
                line_no += 1
                if kind == "Active substance":
                    name, cid = f"{fin.loc[matnr, 'MAKTX'].split(' ')[0]} active substance", f"{compound}-API"
                else:
                    pool = NAMES[kind]
                    name = pool.get(group, "HDPE Bottle 100mL") if isinstance(pool, dict) else pool[int(rng.integers(len(pool)))]
                    cid = f"RM-{kind[:4].upper()}-{(sum(map(ord, name)) % 900) + 100}"
                hot = HOT.get((compound, kind), 1.0)
                std_l = round(std * share, 4)
                act_l = round(std_l * ratio * hot, 4)
                single = kind == "Active substance" and compound in SINGLE_SOURCE_API
                rows.append({
                    "MATERIAL_NUMBER": matnr, "LINE_NO": line_no, "COST_COMPONENT": comp, "COMPONENT_ID": cid,
                    "COMPONENT_NAME": name, "SUPPLIER": SUPPLIERS["pack" if "Packaging" in comp else "ingredient"][int(rng.integers(4))],
                    "SOURCING": "Single source" if single else ("Single source" if rng.random() < 0.2 else "Dual source"),
                    "LEAD_TIME_DAYS": int(rng.integers(35, 120)) if kind == "Active substance" else int(rng.integers(7, 56)),
                    "STANDARD_COST_PER_UNIT": std_l, "ACTUAL_COST_PER_UNIT": act_l, "PERIOD": AS_OF, "CURRENCY": "USD",
                })
    return pd.DataFrame(rows)


def write_gz(df, name):
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=9, mtime=0) as gz:
        gz.write(df.to_csv(index=False, lineterminator="\n").encode("utf-8"))
    (OUT / f"{name}.csv.gz").write_bytes(buf.getvalue())
    print(f"  SAP_BDC.BOM_COMPONENT: {len(df):,} rows")


def generate():
    write_gz(frame(), "bom_component")


def validate():
    from build_pharma_master import deny_hits

    ok = True

    def check(cond, msg):
        nonlocal ok
        print(("PASS " if cond else "FAIL ") + msg)
        ok &= bool(cond)

    path = OUT / "bom_component.csv.gz"
    bom = pd.read_csv(path, keep_default_na=False)
    mm = pd.read_csv(OUT / "material_master.csv.gz", keep_default_na=False)
    check(set(bom.MATERIAL_NUMBER) == set(mm[mm.MTART == "FERT"].MATNR), "every finished product has a bill of materials")
    check(not bom.duplicated(["MATERIAL_NUMBER", "LINE_NO"]).any(), "line keys are unique")
    split = pd.read_csv(OUT / "cost_component_split.csv.gz", keep_default_na=False)
    split = split[(split.GJAHR.astype(int) == FISCAL_YEAR) & (split.POPER.astype(int) == PERIOD)]
    std = split.groupby(["MATNR", "COST_COMPONENT"]).STANDARD_COST.mean()
    tied = bom.groupby(["MATERIAL_NUMBER", "COST_COMPONENT"]).STANDARD_COST_PER_UNIT.sum()
    gap = (tied - std.reindex(tied.index)).abs().max()
    check(gap < 0.01, f"standard cost of the lines adds back to the cost split (largest gap {gap:.4f})")
    hot = bom[bom.ACTUAL_COST_PER_UNIT / bom.STANDARD_COST_PER_UNIT > 1.25]
    check(len(hot) >= 4, f"planted hot lines present ({len(hot)} lines over 25% above standard)")
    check(bom.SOURCING.isin(["Single source", "Dual source"]).all(), "sourcing values are known")
    again = frame()
    check(again.equals(bom), "generate is deterministic against the committed file")
    hits = deny_hits([path])
    check(not hits, f"no deny-listed names ({len(hits)})")
    check(path.stat().st_size < 50e6, "file under 50 MB")
    print("ALL CHECKS PASSED" if ok else "SOME CHECKS FAILED")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    {"generate": generate, "validate": validate}[sys.argv[1] if len(sys.argv) > 1 else "validate"]()
