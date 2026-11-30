"""Partner workbench UI: a small web front end that calls the partner engine service. No Snowflake login for the partner's tools."""
import os

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

ENGINE_URL = os.environ.get("ENGINE_URL", "http://partner-engine:8000")
app = FastAPI(title="Partner workbench")


@app.get("/")
def index():
    return FileResponse("index.html")


@app.get("/api/{path:path}")
async def proxy_get(path: str):
    async with httpx.AsyncClient(timeout=300) as c:
        r = await c.get(f"{ENGINE_URL}/api/{path}")
    return JSONResponse(r.json(), status_code=r.status_code)


@app.post("/api/{path:path}")
async def proxy_post(path: str, request: Request):
    async with httpx.AsyncClient(timeout=300) as c:
        r = await c.post(f"{ENGINE_URL}/api/{path}", json=await request.json())
    if r.status_code >= 400:
        raise HTTPException(r.status_code, r.json().get("detail", r.text))
    return JSONResponse(r.json())
