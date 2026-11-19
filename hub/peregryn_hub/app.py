"""FastAPI app: the contract's WebSocket and REST endpoints (contract.ts section 2), plus web/dist
serving with SPA fallback when the web app has been built (scripts/demo.sh)."""
from __future__ import annotations

import asyncio
import contextlib
import json
import logging
from pathlib import Path

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse

from . import contract as C
from .hub import Hub, HubError

log = logging.getLogger("peregryn.app")

WEB_DIST = Path(__file__).resolve().parents[2] / "web" / "dist"
TICK_S = 0.1
OPERATOR_EVERY_S = 0.5
GUARD_EVERY_S = 5.0
POLL_S = 0.1


def _validation_detail(exc: RequestValidationError) -> str:
    errs = exc.errors()
    if not errs:
        return "Invalid request"
    e = errs[0]
    where = ".".join(str(x) for x in e.get("loc", ()) if x != "body")
    return f"{where}: {e.get('msg', 'invalid')}" if where else e.get("msg", "Invalid request")


def create_app(hub: Hub, *, run_loop: bool = True, readers: list | None = None, web_dist: Path = WEB_DIST) -> FastAPI:
    @contextlib.asynccontextmanager
    async def lifespan(app: FastAPI):
        task = None
        if run_loop:
            async def ticker():
                while True:
                    try:
                        hub.advance()
                    except Exception:  # noqa: BLE001 - keep the hub alive; log the fault
                        log.exception("tick failed")
                    await asyncio.sleep(TICK_S)

            task = asyncio.create_task(ticker())
        for r in readers or []:
            r.start()
        try:
            yield
        finally:
            if task:
                task.cancel()
            for r in readers or []:
                r.stop.set()

    app = FastAPI(title="Peregryn hub", lifespan=lifespan)
    app.state.hub = hub

    @app.exception_handler(HubError)
    async def hub_error(_: Request, exc: HubError):
        return JSONResponse({"detail": exc.detail}, status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        return JSONResponse({"detail": _validation_detail(exc)}, status_code=422)

    @app.get("/api/health")
    async def health():
        return C.ok()

    @app.get("/api/state")
    async def state():
        """Convenience: one OperatorState snapshot (same JSON the WebSocket sends)."""
        return hub.operator_state()

    @app.post("/api/incidents/{inc_id}/accept")
    async def accept(inc_id: str):
        return hub.accept(inc_id)

    @app.post("/api/incidents/{inc_id}/dispatch")
    async def dispatch(inc_id: str, body: C.DispatchRequest | None = None):
        return hub.dispatch(inc_id, (body.guard if body else C.GUARD_ID) or C.GUARD_ID)

    @app.post("/api/incidents/{inc_id}/police")
    async def police(inc_id: str, body: C.PoliceRequest):
        return hub.police(inc_id, body.criteria)

    @app.post("/api/incidents/{inc_id}/close")
    async def close(inc_id: str, body: C.CloseRequest):
        return hub.close(inc_id, body.reason, body.note)

    @app.get("/api/incidents/{inc_id}/evidence")
    async def evidence(inc_id: str):
        return hub.evidence(inc_id)

    @app.post("/api/guard/{alert_id}/answer")
    async def guard_answer(alert_id: str, body: C.GuardAnswerRequest):
        return hub.guard_answer(alert_id, body.answer)

    @app.post("/api/demo/scenario")
    async def demo_scenario(body: C.ScenarioRequest):
        await asyncio.to_thread(hub.set_scenario, body.scenario)
        return C.ok()

    @app.post("/api/demo/reset")
    async def demo_reset():
        await asyncio.to_thread(hub.reset)
        return C.ok()

    @app.post("/api/demo/node")
    async def demo_node(body: C.DemoNodeRequest):
        hub.set_node(body.node, body.stopped)
        return C.ok()

    @app.websocket("/ws/operator")
    async def ws_operator(ws: WebSocket):
        await ws.accept()
        loop = asyncio.get_running_loop()
        last_v, last_t = None, 0.0
        try:
            while True:
                if hub.version != last_v or loop.time() - last_t >= OPERATOR_EVERY_S:
                    last_v, last_t = hub.version, loop.time()
                    await ws.send_text(json.dumps(hub.operator_state(), ensure_ascii=False))
                await asyncio.sleep(POLL_S)
        except (WebSocketDisconnect, RuntimeError):
            pass

    @app.websocket("/ws/guard")
    async def ws_guard(ws: WebSocket, guard: str = C.GUARD_ID):
        await ws.accept()
        loop = asyncio.get_running_loop()
        last_body, last_t = None, 0.0
        try:
            while True:
                st = hub.guard_state(guard)
                body = json.dumps({k: v for k, v in st.items() if k != "now"}, sort_keys=True)
                if body != last_body or loop.time() - last_t >= GUARD_EVERY_S:
                    last_body, last_t = body, loop.time()
                    await ws.send_text(json.dumps(st, ensure_ascii=False))
                await asyncio.sleep(POLL_S)
        except (WebSocketDisconnect, RuntimeError):
            pass

    # ── built web app (scripts/demo.sh) ──────────────────────────────────
    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        if path.startswith(("api/", "ws/")) or path in ("api", "ws"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        index = web_dist / "index.html"
        if not index.exists():
            return JSONResponse({"detail": "Web app not built: run scripts/demo.sh, or use Vite on :5173"},
                                status_code=404)
        if path:
            f = (web_dist / path).resolve()
            if f.is_file() and web_dist.resolve() in f.parents:
                return FileResponse(f)
        return FileResponse(index)

    return app
