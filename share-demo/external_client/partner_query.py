"""What a partner runs on their own laptop: no Snowflake login, only a programmatic access token.

  python3 -m venv .venv && .venv/bin/pip install 'pyiceberg[pyarrow]==0.9.1' pandas
  PARTNER_PAT=<token> HORIZON_HOST=<account>.snowflakecomputing.com .venv/bin/python partner_query.py
"""
import os

from pyiceberg.catalog.rest import RestCatalog

host = os.environ["HORIZON_HOST"]
cat = RestCatalog(
    "horizon", uri=f"https://{host}/polaris/api/catalog", warehouse=os.environ.get("CATALOG_DB", "PHARMA_HOL"),
    credential=os.environ["PARTNER_PAT"], scope="session:role:PARTNER_READER",
    **{"header.X-Iceberg-Access-Delegation": "vended-credentials"},
)
print({".".join(n): [t[-1] for t in cat.list_tables(n)] for n in cat.list_namespaces()})
print(cat.load_table("RAW_DATA.STUDY").scan().to_pandas().to_string(index=False))
