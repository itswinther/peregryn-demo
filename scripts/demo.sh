#!/usr/bin/env bash
# Live demo: builds web/ and serves everything from the hub on :8000 (brief section 9).
#   ./scripts/demo.sh                                                  # simulator only
#   ./scripts/demo.sh --node /dev/ttyACM0 /dev/ttyACM1 --bench /dev/ttyACM2
# Operator: http://<laptop-ip>:8000   Guard: http://<laptop-ip>:8000/guard
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="$ROOT/hub/.venv/bin/python"
[ -x "$PY" ] || PY="python3"

(cd "$ROOT/web" && npm run build)
cd "$ROOT/hub"
# --sim simulates the test bench heard by N1; with --node the real node replaces it (N2–N4 stay simulated).
exec "$PY" -m peregryn_hub --sim --port 8000 "$@"
