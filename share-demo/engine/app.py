"""Simulated external partner engine: Spark and PyIceberg reading Snowflake Horizon IRC with a PAT only."""
import json
import os
import re
import threading
import traceback
from urllib.parse import quote

import requests
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

HOST = os.environ.get("HORIZON_HOST") or os.environ["SNOWFLAKE_HOST"]
CATALOG_URI = f"https://{HOST}/polaris/api/catalog"
DB = os.environ.get("CATALOG_DB", "PHARMA_HOL")
ROLE = os.environ.get("CATALOG_ROLE", "PARTNER_READER")
PAT = os.environ["CUSTOM_PAT"]
USER = os.environ.get("CUSTOM_USER", "")
MAX_ROWS = 200

app = FastAPI(title="Partner engine")
_spark = None
_lock = threading.Lock()


def spark():
    global _spark
    with _lock:
        if _spark is None:
            from pyspark.sql import SparkSession as Sp
            cat = "pharma"
            _spark = (
                Sp.builder.appName("PartnerEngine").master("local[2]")
                .config("spark.driver.memory", "4g")
                .config("spark.jars", "/opt/jars/iceberg-spark-runtime-3.5_2.12-1.11.0.jar,/opt/jars/iceberg-aws-bundle-1.11.0.jar")
                .config("spark.sql.extensions", "org.apache.iceberg.spark.extensions.IcebergSparkSessionExtensions")
                .config("spark.sql.defaultCatalog", cat)
                .config(f"spark.sql.catalog.{cat}", "org.apache.iceberg.spark.SparkCatalog")
                .config(f"spark.sql.catalog.{cat}.type", "rest")
                .config(f"spark.sql.catalog.{cat}.uri", CATALOG_URI)
                .config(f"spark.sql.catalog.{cat}.warehouse", DB)
                .config(f"spark.sql.catalog.{cat}.credential", PAT)
                .config(f"spark.sql.catalog.{cat}.scope", f"session:role:{ROLE}")
                .config(f"spark.sql.catalog.{cat}.header.X-Iceberg-Access-Delegation", "vended-credentials")
                .config("spark.sql.iceberg.vectorization.enabled", "false")
                .getOrCreate()
            )
        return _spark


def rest_catalog():
    from pyiceberg.catalog.rest import RestCatalog
    return RestCatalog(
        "horizon", uri=CATALOG_URI, warehouse=DB, credential=PAT, scope=f"session:role:{ROLE}",
        **{"header.X-Iceberg-Access-Delegation": "vended-credentials"},
    )


class Query(BaseModel):
    engine: str = "spark"
    sql: str | None = None
    table: str | None = None


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/api/whoami")
def whoami():
    return {"user": USER, "role": ROLE, "catalog": DB, "catalog_uri": CATALOG_URI,
            "snowflake_ui_login": False, "auth": "programmatic access token"}


@app.get("/api/tables")
def tables():
    try:
        cat = rest_catalog()
        out = {}
        for ns in cat.list_namespaces():
            name = ".".join(ns)
            out[name] = [t[-1] for t in cat.list_tables(ns)]
        return out
    except Exception as e:
        raise HTTPException(500, f"{type(e).__name__}: {e}")


@app.post("/api/query")
def query(q: Query):
    try:
        if q.engine == "pyiceberg":
            cat = rest_catalog()
            df = cat.load_table(q.table).scan(limit=MAX_ROWS).to_pandas()
        else:
            df = spark().sql(q.sql).limit(MAX_ROWS).toPandas()
        df = df.astype(object).where(df.notna(), None)
        return {"columns": list(df.columns),
                "rows": [[str(v) if v is not None else None for v in r] for r in df.values.tolist()],
                "engine": q.engine}
    except Exception as e:
        raise HTTPException(500, f"{type(e).__name__}: {str(e)[:1500]}")


@app.get("/api/selftest")
def selftest():
    steps = {}
    for name, fn in (
        ("list_tables", lambda: tables()),
        ("pyiceberg_scan_dm", lambda: query(Query(engine="pyiceberg", table="RAW_DATA.DM"))["rows"][:2]),
        ("spark_count_dm", lambda: query(Query(engine="spark", sql="SELECT COUNT(*) FROM RAW_DATA.DM"))["rows"]),
    ):
        try:
            steps[name] = {"ok": True, "result": fn()}
        except HTTPException as e:
            steps[name] = {"ok": False, "error": e.detail}
        except Exception:
            steps[name] = {"ok": False, "error": traceback.format_exc()[-800:]}
    return steps


@app.post("/udf/selftest")
def udf_selftest(body: dict):
    return {"data": [[row[0], selftest()] for row in body["data"]]}


CATALOG_OPS = {"config", "namespaces", "tables", "table"}
TABLE_NAME = re.compile(r"^[A-Za-z][A-Za-z0-9_]{0,127}$")
MASK = "••••"


def catalog_call(op: str, name: str | None = None) -> dict:
    """One read-only Horizon REST call, made from inside the partner pool the way PyIceberg makes it.

    The PAT is exchanged at the catalogue's OAuth token endpoint for an access token scoped to the partner
    role; the calls use that access token. The PAT and the access token are masked in everything returned.
    """
    if op not in CATALOG_OPS:
        raise ValueError("Unknown operation.")
    token_url = f"{CATALOG_URI}/v1/oauth/tokens"
    form = {"grant_type": "client_credentials", "client_secret": MASK, "scope": f"session:role:{ROLE}"}
    auth_step = {"method": "POST", "url": token_url, "headers": {"Content-Type": "application/x-www-form-urlencoded"}, "form": form}
    token = requests.post(token_url, data={"grant_type": "client_credentials", "client_secret": PAT, "scope": f"session:role:{ROLE}"},
                          headers={"Content-Type": "application/x-www-form-urlencoded"}, timeout=30)
    if token.status_code != 200:
        return {"auth": {"step": auth_step, "status": token.status_code, "body": token.text.replace(PAT, MASK)}}
    access = token.json()["access_token"]
    auth = {"step": auth_step, "status": token.status_code, "body": {"token_type": "bearer", "access_token": MASK}}
    shown = {"Authorization": f"Bearer {MASK}", "Accept": "application/json"}

    def mask(text: str) -> str:
        return text.replace(PAT, MASK).replace(access, MASK)

    def get(url):
        r = requests.get(url, headers={"Authorization": f"Bearer {access}", "Accept": "application/json"}, timeout=30)
        text = mask(r.text)
        try:
            return r.status_code, json.loads(text)
        except ValueError:
            return r.status_code, text

    base = f"{CATALOG_URI}/v1"
    config_url = f"{base}/config?warehouse={DB}"
    status, body = get(config_url)
    if op == "config":
        return {"auth": auth, "step": {"method": "GET", "url": config_url, "headers": shown}, "status": status, "body": body}

    # the catalogue's prefix (from /config) addresses the namespaces, as in the Iceberg REST spec
    prefix = body.get("overrides", {}).get("prefix") if isinstance(body, dict) else None
    root = f"{base}/{quote(prefix, safe='')}" if prefix else base
    if op == "namespaces":
        url = f"{root}/namespaces"
    elif op == "tables":
        url = f"{root}/namespaces/RAW_DATA/tables"
    else:
        if not name or not TABLE_NAME.match(name):
            raise ValueError("Pick a table from the list.")
        url = f"{root}/namespaces/RAW_DATA/tables/{quote(name, safe='')}"
    status, body = get(url)
    return {"auth": auth, "step": {"method": "GET", "url": url, "headers": shown}, "status": status, "body": body}


@app.post("/udf/catalog")
def udf_catalog(body: dict):
    out = []
    for row in body["data"]:
        try:
            out.append([row[0], catalog_call(row[1], row[2] if len(row) > 2 else None)])
        except ValueError as e:
            out.append([row[0], {"error": str(e)}])
        except Exception as e:
            out.append([row[0], {"error": f"{type(e).__name__}: {str(e)[:300]}"}])
    return {"data": out}


@app.post("/udf/query")
def udf_query(body: dict):
    out = []
    for row in body["data"]:
        try:
            out.append([row[0], query(Query(engine=row[1], sql=row[2], table=row[3] if len(row) > 3 else None))])
        except HTTPException as e:
            out.append([row[0], {"error": e.detail}])
    return {"data": out}
