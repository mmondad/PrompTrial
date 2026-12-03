import json
import os
from pathlib import Path

import httpx
from dotenv import dotenv_values
from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles

from .arena import Gemini, Inputs, run

ROOT = Path(__file__).resolve().parents[1]
config = {**dotenv_values(ROOT / ".env.example"), **dotenv_values(ROOT / ".env"), **os.environ}
model = config.get("MODEL") or "gemini-3.5-flash-lite"
app = FastAPI(title="PrompTrial")


@app.get("/api/config")
async def public_config():
    return {"provider": "Gemini", "model": model}


@app.post("/api/runs")
async def compare(inputs: Inputs):
    key = config.get("KEY")
    if not key:
        raise HTTPException(503, "Set KEY in the server’s .env file and restart FastAPI.")

    async def stream():
        async with httpx.AsyncClient(timeout=httpx.Timeout(90, connect=10)) as client:
            async for event in run(inputs, Gemini(client, key, model)):
                yield json.dumps(event, ensure_ascii=False) + "\n"

    return StreamingResponse(stream(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


dist = ROOT / "frontend" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="dashboard")
