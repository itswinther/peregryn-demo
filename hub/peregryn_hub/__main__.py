"""Peregryn hub entry point.

    python -m peregryn_hub --sim --port 8000                     # simulator only (dev)
    python -m peregryn_hub --node /dev/ttyACM0 /dev/ttyACM1 --bench /dev/ttyACM2 --port 8000

--sim       simulate the test bench as heard by N1 (ignored when --node is given: the real node
            replaces the simulator's N1 lines; N2–N4 are always simulated from N1's packets)
--node      serial ports of the real node N1 (its WiFi and BLE boards)
--bench     serial port of the test bench; scenario changes write the digit there
"""
from __future__ import annotations

import argparse
import logging

import uvicorn

from .app import create_app
from .hub import Hub
from .serial_io import BenchWriter, NodeReader


def main() -> None:
    p = argparse.ArgumentParser(prog="peregryn_hub", description="Peregryn hub")
    p.add_argument("--sim", action="store_true", help="simulate the test bench heard by N1")
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--host", default="0.0.0.0")
    p.add_argument("--node", nargs="+", metavar="PORT", help="serial ports of the real node N1")
    p.add_argument("--bench", metavar="PORT", help="serial port of the test bench")
    p.add_argument("--log-level", default="info")
    a = p.parse_args()
    logging.basicConfig(level=a.log_level.upper(), format="%(asctime)s %(name)s %(levelname)s %(message)s")

    hub = Hub(sim=a.sim, node_ports=a.node, bench_port=a.bench)
    readers = []
    baud = hub.site.get("serialBaud", 115200)
    for node_id, ports in hub.site.get("nodePorts", {}).items():
        for port in ports or []:
            readers.append(NodeReader(hub, port, node_id, baud))
    if hub.bench_port:
        hub.bench_writer = BenchWriter(hub.bench_port, baud)
    app = create_app(hub, readers=readers)
    uvicorn.run(app, host=a.host, port=a.port, log_level=a.log_level.lower())


if __name__ == "__main__":
    main()
