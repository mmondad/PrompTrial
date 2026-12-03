"""Run the three public examples through the application and print their records."""

import asyncio
import json
from pathlib import Path

import httpx

from backend.main import app


async def main():
    inputs = json.loads(Path(__file__).with_name("inputs.json").read_text())
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://local") as client:
        for item in inputs:
            response = await client.post("/api/runs", json=item)
            response.raise_for_status()
            events = [json.loads(line) for line in response.text.splitlines()]
            print(json.dumps({"inputs": item, "events": events}, ensure_ascii=False), flush=True)
            if events[-1]["stage"] != "complete":
                raise SystemExit("Recording stopped after an incomplete run.")


if __name__ == "__main__":
    asyncio.run(main())
