"""Simulated external partner engine: Spark and PyIceberg reading Snowflake Horizon IRC with a PAT only."""
import os
import threading
import traceback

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


@app.post("/udf/query")
def udf_query(body: dict):
    out = []
    for row in body["data"]:
        try:
            out.append([row[0], query(Query(engine=row[1], sql=row[2], table=row[3] if len(row) > 3 else None))])
        except HTTPException as e:
            out.append([row[0], {"error": e.detail}])
    return {"data": out}
