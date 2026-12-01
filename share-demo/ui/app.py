"""Partner workbench UI: a small web front end that calls the partner engine service. No Snowflake login for the partner's tools."""
import json
import os

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

ENGINE_URL = os.environ.get("ENGINE_URL", "http://partner-engine:8000")
# Start and Stop change the engine for everyone. Empty means anyone who can open the console; otherwise a comma list of sign-in names.
ADMIN_USERS = {u.strip().upper() for u in os.environ.get("ADMIN_USERS", "").split(",") if u.strip()}
# "Ask the data team": the console sends partner A's question to the pharma company through two fixed procedures,
# using this service's own Snowflake session (SPCS gives every service an OAuth token). The partner's catalogue token
# stays read only and is never used for this.
TOKEN_FILE = "/snowflake/session/token"
SQL_API = f"https://{os.environ.get('SNOWFLAKE_HOST', '')}/api/v2/statements"
REQUESTS_WAREHOUSE = os.environ.get("REQUESTS_WAREHOUSE", "PHARMA_WH")
app = FastAPI(title="Partner workbench")


async def call_procedure(statement: str, bindings: dict | None = None):
    """Run one fixed CALL through the SQL API with the service's session token; return the rows."""
    try:
        with open(TOKEN_FILE) as fh:
            token = fh.read().strip()
    except OSError:
        raise HTTPException(503, "The console has no Snowflake session to send requests with.")
    body = {"statement": statement, "warehouse": REQUESTS_WAREHOUSE, "timeout": 120}
    if bindings:
        body["bindings"] = bindings
    headers = {"Authorization": f"Bearer {token}", "X-Snowflake-Authorization-Token-Type": "OAUTH",
               "Content-Type": "application/json", "Accept": "application/json"}
    async with httpx.AsyncClient(timeout=180) as c:
        r = await c.post(SQL_API, json=body, headers=headers)
    j = r.json() if r.headers.get("content-type", "").startswith("application/json") else {"message": r.text[:300]}
    if r.status_code >= 400:
        raise HTTPException(502, j.get("message", "The request service didn't answer"))
    cols = [c["name"] for c in j.get("resultSetMetaData", {}).get("rowType", [])]
    return [dict(zip(cols, row)) for row in j.get("data", [])]


@app.get("/")
def index():
    return FileResponse("index.html")


@app.get("/api/{path:path}")
async def proxy_get(path: str):
    async with httpx.AsyncClient(timeout=300) as c:
        r = await c.get(f"{ENGINE_URL}/api/{path}")
    return JSONResponse(r.json(), status_code=r.status_code)


@app.get("/ui/me")
def me(request: Request):
    user = request.headers.get("sf-context-current-user", "")
    return {"user": user, "can_administer": not ADMIN_USERS or user.upper() in ADMIN_USERS}


@app.get("/ui/requests")
async def my_requests():
    rows = await call_procedure("CALL PHARMA_HOL.LAB.PARTNER_MY_REQUESTS()")
    for r in rows:
        if isinstance(r.get("RULE_NOTES"), str):
            try:
                r["RULE_NOTES"] = json.loads(r["RULE_NOTES"])
            except ValueError:
                pass
    return rows


@app.post("/ui/requests")
async def ask(request: Request):
    question = str((await request.json()).get("question", "")).strip()[:1000]
    if len(question) < 8:
        raise HTTPException(400, "Ask a question in a sentence or two.")
    rows = await call_procedure("CALL PHARMA_HOL.LAB.PARTNER_SUBMIT_REQUEST(?)", {"1": {"type": "TEXT", "value": question}})
    value = next(iter(rows[0].values())) if rows else "{}"
    return json.loads(value) if isinstance(value, str) else value


@app.post("/api/{path:path}")
async def proxy_post(path: str, request: Request):
    if path in ("spark/start", "spark/stop") and ADMIN_USERS:
        if request.headers.get("sf-context-current-user", "").upper() not in ADMIN_USERS:
            raise HTTPException(403, "Only the engine administrators can start or stop Spark.")
    async with httpx.AsyncClient(timeout=300) as c:
        r = await c.post(f"{ENGINE_URL}/api/{path}", json=await request.json())
    if r.status_code >= 400:
        raise HTTPException(r.status_code, r.json().get("detail", r.text))
    return JSONResponse(r.json())
