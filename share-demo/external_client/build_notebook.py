"""Build partner_rest_api.ipynb: the partner's own laptop calling the Snowflake Horizon Iceberg REST API.

Run once after editing the cells: python3 share-demo/external_client/build_notebook.py
"""
import json
import os

md = lambda s: {"cell_type": "markdown", "metadata": {}, "source": s.strip("\n")}
code = lambda s: {"cell_type": "code", "metadata": {}, "execution_count": None, "outputs": [], "source": s.strip("\n")}

CELLS = [
    md("""
# A partner's laptop, querying Iceberg through the Snowflake Horizon REST API

Nothing here logs in to Snowflake. The laptop has only a **programmatic access token** tied to one partner role, and talks to
**Snowflake Horizon Catalog's Iceberg REST API** (`https://<account>.snowflakecomputing.com/polaris/api/catalog`; Apache Polaris
is built into Horizon Catalog, hence the address).

1. Exchange the token for a short-lived access token scoped to the partner role.
2. Call the catalogue: config, namespaces, tables, load a table with vended storage credentials.
3. Read the same tables with PyIceberg, an open-source Iceberg client.
4. See the governance hold: tables with masking or row access policies are refused to a client that can't apply them.

Setup (once): `bash share-demo/external_client/setup.sh`, then `bash share-demo/external_client/issue_laptop_token.sh 1 <snow connection>`.
Choose the kernel **Partner laptop (PyIceberg)**.
"""),
    md("## 0. The partner's settings\nRead from `.partner.env` next to this notebook. The token is never printed in full."),
    code("""
import json, os, pathlib, requests

def load_env():
    for d in [pathlib.Path.cwd(), pathlib.Path.cwd() / "share-demo" / "external_client"]:
        f = d / ".partner.env"
        if f.exists():
            return dict(line.split("=", 1) for line in f.read_text().splitlines() if "=" in line)
    raise FileNotFoundError("No .partner.env: run share-demo/external_client/issue_laptop_token.sh first")

env = load_env()
HOST, DB, ROLE, PAT = env["HORIZON_HOST"], env["CATALOG_DB"], env["PARTNER_ROLE"], env["PARTNER_PAT"]
CATALOG_URI = f"https://{HOST}/polaris/api/catalog"
mask = lambda t: f"{t[:4]}...{t[-4:]} ({len(t)} characters)"

print("Catalogue    :", CATALOG_URI)
print("Warehouse    :", DB, "(the Snowflake database)")
print("Role scope   :", f"session:role:{ROLE}")
print("Service user :", env["SERVICE_USER"], "- no password, no Snowflake UI login")
print("Token        :", mask(PAT), f"- expires in {env['TOKEN_DAYS']} day(s)")
"""),
    md("## 1. Exchange the token for an access token\nStandard OAuth client credentials. The scope pins the session to the partner role."),
    code("""
r = requests.post(f"{CATALOG_URI}/v1/oauth/tokens", data={
    "grant_type": "client_credentials", "scope": f"session:role:{ROLE}", "client_secret": PAT})
print("POST", r.url, "->", r.status_code)
r.raise_for_status()
tok = r.json()
ACCESS = tok["access_token"]
print({k: (mask(v) if k == "access_token" else v) for k, v in tok.items()})
H = {"Authorization": f"Bearer {ACCESS}"}
"""),
    md("## 2. Ask the catalogue for its settings\nThe `prefix` it returns addresses every other call."),
    code("""
r = requests.get(f"{CATALOG_URI}/v1/config", params={"warehouse": DB}, headers=H)
print("GET", r.url, "->", r.status_code)
cfg = r.json()
print(json.dumps(cfg, indent=2))
PREFIX = cfg["overrides"]["prefix"]
"""),
    md("## 3. List what this role can see"),
    code("""
r = requests.get(f"{CATALOG_URI}/v1/{PREFIX}/namespaces", headers=H)
print("GET namespaces ->", r.status_code, [".".join(n) for n in r.json().get("namespaces", [])])

r = requests.get(f"{CATALOG_URI}/v1/{PREFIX}/namespaces/RAW_DATA/tables", headers=H)
print("GET RAW_DATA tables ->", r.status_code, [t["name"] for t in r.json().get("identifiers", [])])
"""),
    md("""
## 3b. Browse the catalogue: what each table means, before reading a row
One `loadTable` call per table. Snowflake's table and column comments arrive as Iceberg metadata: the table's
`comment` property and each column's `doc`. Row counts come from the current snapshot. No data is read.
"""),
    code("""
import pandas as pd

rows = []
for name in [t["name"] for t in requests.get(f"{CATALOG_URI}/v1/{PREFIX}/namespaces/RAW_DATA/tables", headers=H).json()["identifiers"]]:
    t = requests.get(f"{CATALOG_URI}/v1/{PREFIX}/namespaces/RAW_DATA/tables/{name}", headers=H).json()
    m = t["metadata"]
    snap = next((s for s in m.get("snapshots", []) if s["snapshot-id"] == m.get("current-snapshot-id")), {})
    rows.append({"table": f"RAW_DATA.{name}",
                 "description": m.get("properties", {}).get("comment", ""),
                 "rows": int(snap.get("summary", {}).get("total-records", 0)),
                 "access": "policies apply" if t.get("config", {}).get("scan-planning-mode") == "server" else "direct read"})
pd.set_option("display.max_colwidth", None)
pd.DataFrame(rows)
"""),
    code("""
# the same descriptions through PyIceberg, an open-source Iceberg library: they are part of the table's schema
from pyiceberg.catalog.rest import RestCatalog

cat = RestCatalog("horizon", uri=CATALOG_URI, warehouse=DB, credential=PAT, scope=f"session:role:{ROLE}",
                  **{"header.X-Iceberg-Access-Delegation": "vended-credentials"})
dm = cat.load_table("RAW_DATA.DM")
print(dm.properties.get("comment"), "\\n")
pd.DataFrame([{"column": f.name, "type": str(f.field_type), "description": f.doc} for f in dm.schema().fields])
"""),
    md("## 4. Load a table, with vended storage credentials\nThe catalogue returns the Iceberg metadata and short-lived credentials for this table's files only. Credential values are hidden here."),
    code("""
r = requests.get(f"{CATALOG_URI}/v1/{PREFIX}/namespaces/RAW_DATA/tables/STUDY",
                 headers={**H, "X-Iceberg-Access-Delegation": "vended-credentials"})
print("GET RAW_DATA.STUDY ->", r.status_code)
t = r.json()
meta = t["metadata"]
schema = next(s for s in meta["schemas"] if s["schema-id"] == meta["current-schema-id"])
print("Metadata location :", t["metadata-location"])
print("Description       :", meta.get("properties", {}).get("comment", "(none)"))
print("Format version    :", meta["format-version"])
for f in schema["fields"]:
    print(f"  {f['name']:24} {str(f['type']):8} {f.get('doc', '')}")
secret_words = ("key", "token", "secret", "sas", "credential")
print("Storage settings  :", {k: ("(hidden)" if any(w in k.lower() for w in secret_words) else v) for k, v in t.get("config", {}).items()})
"""),
    md("## 5. Read the data with PyIceberg\nAn open-source Iceberg client: it does the token exchange and the calls above for you, then reads the Parquet files with the vended credentials."),
    code("""
from pyiceberg.catalog.rest import RestCatalog

cat = RestCatalog("horizon", uri=CATALOG_URI, warehouse=DB, credential=PAT, scope=f"session:role:{ROLE}",
                  **{"header.X-Iceberg-Access-Delegation": "vended-credentials"})
print({".".join(n): [t[-1] for t in cat.list_tables(n)] for n in cat.list_namespaces()})
cat.load_table("RAW_DATA.STUDY").scan().to_pandas()
"""),
    code("""
# a table without data policies: read it, aggregate locally
sites = cat.load_table("RAW_DATA.SITE").scan().to_pandas()
sites.groupby(["REGION", "COUNTRY"]).size().rename("SITES").reset_index()
"""),
    md("## 6. Governance holds outside Snowflake\n`DM` carries a masking policy on the birth date, `BIOSAMPLE` a consent row access policy and `MH` a lab-only policy. For these tables the catalogue still returns the schema, but **no storage credentials**, and sets `scan-planning-mode: server`: the client must ask Snowflake to plan the scan, which is where the policies apply. PyIceberg 0.9.1 reads the files directly instead, so storage denies it. An engine that uses server-side scan planning (the partner's Spark) gets the rows with the policies applied."),
    code("""
H2 = {**H, "X-Iceberg-Access-Delegation": "vended-credentials"}
for t in ["STUDY", "DM", "BIOSAMPLE", "MH"]:
    j = requests.get(f"{CATALOG_URI}/v1/{PREFIX}/namespaces/RAW_DATA/tables/{t}", headers=H2).json()
    print(f"{t:10} storage credentials: {'yes' if j.get('storage-credentials') else 'none':4}  scan planning: {j.get('config', {}).get('scan-planning-mode', 'client')}")
"""),
    code("""
for name in ["RAW_DATA.DM", "RAW_DATA.BIOSAMPLE"]:
    try:
        rows = cat.load_table(name).scan(limit=5).to_pandas()
        print(name, "-> read", len(rows), "rows")
    except Exception as e:
        denied = "ACCESS_DENIED" in str(e) or "403" in str(e)
        print(name, "-> refused:", "no storage credentials were vended, so reading the files directly is denied at storage"
              if denied else f"{type(e).__name__} {str(e)[:300]}")
"""),
    md("""
## 7. Read the policy tables through server-side scan planning
The Iceberg REST way to read a table the client can't govern itself: ask the catalogue to plan the scan
(`POST .../tables/{table}/plan`, then poll `GET .../plan/{plan-id}`). Snowflake applies the masking and row access
policies for the partner's role, writes the result to a temporary Iceberg file, and vends short-lived credentials to read it.
The laptop then reads it with pyarrow.
"""),
    code("""
import time
import pyarrow.fs as pafs, pyarrow.parquet as pq

def read_planned(table):
    T = f"{CATALOG_URI}/v1/{PREFIX}/namespaces/RAW_DATA/tables/{table}"
    r = requests.post(f"{T}/plan", headers={**H2, "Content-Type": "application/json"}, json={"case-sensitive": True})
    plan = r.json()
    plan_id = plan.get("plan-id")
    print(f"POST {table}/plan -> {r.status_code} {plan['status']} (plan {plan_id})")
    while plan["status"] == "submitted":
        time.sleep(1)
        plan = requests.get(f"{T}/plan/{plan_id}", headers=H2).json()
    files = [t["data-file"] for t in plan["file-scan-tasks"]]
    print(f"  {plan['status']}: {len(files)} file(s), {sum(f['record-count'] for f in files)} rows, with short-lived credentials to read it")
    c = plan["storage-credentials"][0]["config"]
    fs = pafs.S3FileSystem(access_key=c["s3.access-key-id"], secret_key=c["s3.secret-access-key"],
                           session_token=c["s3.session-token"], region=c.get("client.region"))
    return pq.ParquetDataset([f["file-path"].removeprefix("s3://") for f in files], filesystem=fs).read().to_pandas()

dm = read_planned("DM")
print("Birth dates with a value:", dm["BIRTH_DATE"].notna().sum(), "of", len(dm), "(masked for this role)")
dm[["USUBJID", "STUDY_ID", "SEX", "BIRTH_DATE"]].head()
"""),
    code("""
bs = read_planned("BIOSAMPLE")
print("Samples returned:", len(bs), "| all consented for external sharing:", bool(bs["CONSENT_EXTERNAL_SHARING"].all()))
bs.groupby("SAMPLE_TYPE").size().rename("SAMPLES").reset_index()
"""),
    md("""
## 8. See these reads in Snowflake
Run as an administrator; reads appear after two to three minutes. Or open **Who read what** in the External sharing demo.

```sql
SELECT QUERY_START_TIME, USER_NAME, f.value:"objectName"::STRING AS TABLE_READ
FROM SNOWFLAKE.ACCOUNT_USAGE.ACCESS_HISTORY, LATERAL FLATTEN(BASE_OBJECTS_ACCESSED) f
WHERE USER_NAME IN ('PARTNER_SVC', 'PARTNER_COLLAB_SVC')
ORDER BY QUERY_START_TIME DESC LIMIT 20;
```

## Clean up
`bash share-demo/external_client/issue_laptop_token.sh --remove <snow connection>` removes the laptop token now; otherwise it expires on its own.
"""),
]

for i, c in enumerate(CELLS):
    c["id"] = f"cell{i:04d}"
    c["source"] = c["source"].splitlines(keepends=True)

nb = {"cells": CELLS, "metadata": {"kernelspec": {"display_name": "Partner laptop (PyIceberg)", "language": "python", "name": "partner-laptop"},
                                    "language_info": {"name": "python"}}, "nbformat": 4, "nbformat_minor": 5}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "partner_rest_api.ipynb")
with open(out, "w") as fh:
    json.dump(nb, fh, indent=1)
print("Wrote", out)
