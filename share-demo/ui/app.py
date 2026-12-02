"""Partner workbench UI: a small web front end that calls the partner engine service. No Snowflake login and no Snowflake SQL: every read goes through the engine."""
import os

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

ENGINE_URL = os.environ.get("ENGINE_URL", "http://partner-engine:8000")
# Start and Stop change the engine for everyone. Empty means anyone who can open the console; otherwise a comma list of sign-in names.
ADMIN_USERS = {u.strip().upper() for u in os.environ.get("ADMIN_USERS", "").split(",") if u.strip()}
app = FastAPI(title="Partner workbench")


@app.get("/")
def index():
    return FileResponse("index.html")


@app.get("/api/{path:path}")
async def proxy_get(path: str, request: Request):
    async with httpx.AsyncClient(timeout=300) as c:
        r = await c.get(f"{ENGINE_URL}/api/{path}", params=dict(request.query_params))
    return JSONResponse(r.json(), status_code=r.status_code)


@app.get("/ui/me")
def me(request: Request):
    user = request.headers.get("sf-context-current-user", "")
    return {"user": user, "can_administer": not ADMIN_USERS or user.upper() in ADMIN_USERS}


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
