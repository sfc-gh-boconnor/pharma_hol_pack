#!/usr/bin/env python3
"""Build the product costing app's data: synthetic SAP product costing, raw SAP extracts and energy prices.

Run once, offline, by the lab team. The cost model lives with the app (apps/product-costing/generator/); this
builder runs it, takes the rows it would have written as INSERT statements, and writes one gzipped CSV per table
to data/product_costing/, the standard way (docs/SYNTHETIC_DATA.md). Plants, finished products and active
substances come from the pharma master data, so NVX-202 costed here is the compound NOVA-202 tests.

  ~/data_sources/venv/bin/python setup/tools/build_product_costing.py generate   # data/product_costing/*.csv.gz
  ~/data_sources/venv/bin/python setup/tools/build_product_costing.py validate   # keys, story, deny-list

Needs: pandas (the shared venv). No downloads.
"""
import gzip
import io
import re
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/product_costing"
GEN = ROOT / "apps/product-costing/generator"
MASTER = ROOT / "data/master"
sys.path.insert(0, str(GEN))
sys.path.insert(0, str(Path(__file__).resolve().parent))

# table -> schema in the app's database (see apps/product-costing/setup/)
SCHEMA = {"PLANT_MASTER": "SAP_BDC", "MATERIAL_MASTER": "SAP_BDC", "MATERIAL_VALUATION": "SAP_BDC",
          "COSTING_HEADER": "SAP_BDC", "COST_COMPONENT_SPLIT": "SAP_BDC", "MATERIAL_LEDGER": "SAP_BDC",
          "COST_BUDGET": "SAP_BDC", "MARA_RAW": "SAP_RAW", "T001W_RAW": "SAP_RAW", "TCURR_RAW": "SAP_RAW",
          "MBEW_RAW": "SAP_RAW", "MATERIAL_LEDGER_DOC": "SAP_RAW", "KEPH_RAW": "SAP_RAW",
          "ENERGY_PRICE_INDICES": "ENERGY_MARKET"}

TOKEN = re.compile(r"\s*(?:'((?:[^']|'')*)'|(NULL)|([-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)|(TRUE|FALSE)|(CURRENT_TIMESTAMP\(\)))\s*(,|\))")
# the energy feed stamps each row with its load time; a fixed one keeps the files identical run to run
LOADED_AT = "2026-07-01 06:00:00"


def parse_row(text):
    """One SQL VALUES tuple, as the generators write it, into Python values."""
    text = text.strip().rstrip(",")
    assert text.startswith("("), text[:40]
    vals, pos = [], 1
    while pos < len(text):
        m = TOKEN.match(text, pos)
        if not m:
            raise ValueError(f"can't parse value at {text[pos:pos + 40]!r}")
        s, null, num, boolean, now, end = m.groups()
        vals.append(s.replace("''", "'") if s is not None else None if null else LOADED_AT if now else
                    (boolean == "TRUE") if boolean else float(num) if any(c in num for c in ".eE") else int(num))
        pos = m.end()
        if end == ")":
            break
    return vals


def collect():
    """Run the three generators with their INSERT writer swapped for one that keeps the rows."""
    tables = {}

    def keep(table_cols, rows, batch=1000):
        name, cols = re.match(r"\s*(\w+)\s*\((.*)\)\s*$", table_cols).groups()
        t = tables.setdefault(name, {"cols": [c.strip().strip('"') for c in cols.split(",")], "rows": []})
        t["rows"] += [parse_row(r) for r in rows]
        return ""

    import generate_data as gd
    gd.chunked_insert = keep
    series, std = gd.build_series()
    for f in (gd.plant_inserts, gd.material_inserts):
        f()
    gd.valuation_inserts(std); gd.costing_and_components(series, std)
    gd.material_ledger_inserts(series); gd.budget_inserts(series)

    import generate_raw_data as gr
    gr.chunked_insert = keep
    gr.mara_inserts(); gr.t001w_inserts(); gr.tcurr_inserts(gd.YEAR_MONTHS); gr.mbew_inserts(std)
    gr.material_ledger_doc_inserts(series); gr.keph_inserts(series, std)

    import generate_energy_data as ge
    ge.chunked_insert = keep
    keep('ENERGY_PRICE_INDICES ("DATE", "INDEX", DELIVERY, VOLUME, WA, STATUS, FLAG, _META_LOADED_AT, _META_SOURCE_FILE_NAME)',
         ge.energy_rows())
    return {n: pd.DataFrame(t["rows"], columns=t["cols"]) for n, t in tables.items()}


def write_gz(df, name):
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=9, mtime=0) as gz:
        gz.write(df.to_csv(index=False, lineterminator="\n").encode("utf-8"))
    (OUT / f"{name.lower()}.csv.gz").write_bytes(buf.getvalue())
    print(f"  {SCHEMA.get(name, '?')}.{name}: {len(df):,} rows")


def generate():
    OUT.mkdir(parents=True, exist_ok=True)
    print(f"Writing {OUT.relative_to(ROOT)}/")
    for name, df in collect().items():
        write_gz(df, name)


def validate():
    from build_pharma_master import deny_hits

    ok = True

    def check(cond, msg):
        nonlocal ok
        print(("PASS " if cond else "FAIL ") + msg)
        ok &= bool(cond)

    read = lambda n: pd.read_csv(OUT / f"{n}.csv.gz", keep_default_na=False)
    files = {p.name.split(".")[0].upper() for p in OUT.glob("*.csv.gz")}
    check(set(SCHEMA) <= files, f"every table written ({len(files)} files)")
    master_products = set(pd.read_csv(MASTER / "product.csv.gz").PRODUCT_ID + "-FIN")
    master_plants = set(pd.read_csv(MASTER / "plant.csv.gz").PLANT_ID)
    mat = read("material_master")
    check(master_products <= set(mat.MATNR), "every master product is a costed material (PRODUCT_ID-FIN)")
    check(set(read("plant_master").WERKS) == master_plants, "plants are the master's")
    # the FY2026 story: an April API price shock, a May yield crisis at PL03/PL05, a June recovery
    cc = read("cost_component_split")
    cc = cc[cc.GJAHR.astype(int) == 2026]
    m = (cc.groupby(cc.POPER.astype(int)).ACTUAL_COST.sum() / cc.groupby(cc.POPER.astype(int)).STANDARD_COST.sum())
    check(m[4] > m[3] + 0.05 and m[5] > m[4] and m[6] < m[5],
          f"FY2026 actual/standard: P3 {m[3]:.3f}, P4 {m[4]:.3f}, P5 {m[5]:.3f}, P6 {m[6]:.3f}")
    may = cc[cc.POPER.astype(int) == 5].groupby("WERKS")[["ACTUAL_COST", "STANDARD_COST"]].sum()
    plant5 = may.ACTUAL_COST / may.STANDARD_COST
    check(plant5[["PL03", "PL05"]].min() > plant5.drop(["PL03", "PL05"]).max(), "May yield crisis at PL03 and PL05")
    hits = deny_hits(sorted(OUT.glob("*.csv.gz")) + sorted(GEN.glob("*.py")))
    check(not hits, f"no deny-listed names ({len(hits)}{': ' + ', '.join(f'{p.name}:{l} {t}' for p, t, l in hits[:5]) if hits else ''})")
    check(all(p.stat().st_size < 50e6 for p in OUT.glob("*.csv.gz")), "every file under 50 MB")
    print("ALL CHECKS PASSED" if ok else "SOME CHECKS FAILED")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    {"generate": generate, "validate": validate}[sys.argv[1] if len(sys.argv) > 1 else "validate"]()
