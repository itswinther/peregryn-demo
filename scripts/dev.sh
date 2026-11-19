#!/usr/bin/env bash
# Dev: hub on :8000 with the simulator, Vite on :5173 proxying /api and /ws to the hub.
# Operator: http://localhost:5173   Guard: http://localhost:5173/guard
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="$ROOT/hub/.venv/bin/python"
[ -x "$PY" ] || PY="python3"

cleanup() { kill 0 2>/dev/null || true; }
trap cleanup EXIT INT TERM

(cd "$ROOT/hub" && exec "$PY" -m peregryn_hub --sim --port 8000 "$@") &
(cd "$ROOT/web" && exec npx vite --host 0.0.0.0 --port 5173 --strictPort) &
wait
