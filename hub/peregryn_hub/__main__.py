"""Placeholder hub entry so ./scripts/dev.sh runs before parallax-logic builds the hub."""
import argparse

import uvicorn
from fastapi import FastAPI

app = FastAPI()


@app.get("/api/health")
def health():
    return {"ok": True}


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--sim", action="store_true")
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--host", default="0.0.0.0")
    a, _ = p.parse_known_args()
    uvicorn.run(app, host=a.host, port=a.port)
