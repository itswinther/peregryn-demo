"""Serial ports for the real hardware: node readers (JSON lines → hub) and the test bench writer.

Both fail soft: a missing or unplugged port is logged and retried; the hub keeps running.
"""
from __future__ import annotations

import logging
import threading
import time

log = logging.getLogger("peregryn.serial")
RETRY_S = 2.0


class NodeReader(threading.Thread):
    """Reads one receiver board's port forever (as rid_monitor.read_port) and pushes lines to the hub."""

    def __init__(self, hub, path: str, node_id: str, baud: int = 115200):
        super().__init__(daemon=True, name=f"serial-{node_id}-{path}")
        self.hub, self.path, self.node_id, self.baud = hub, path, node_id, baud
        self.stop = threading.Event()

    def run(self) -> None:
        while not self.stop.is_set():
            try:
                import serial  # pyserial

                with serial.Serial(self.path, self.baud, timeout=1) as port:
                    log.info("%s: reading node %s", self.path, self.node_id)
                    while not self.stop.is_set():
                        raw = port.readline()
                        if not raw:
                            continue
                        line = raw.decode("utf-8", "replace").strip()
                        if line.startswith("{"):
                            self.hub.push_line(self.node_id, line)
            except Exception as err:  # noqa: BLE001 - any port error: log and retry
                log.warning("%s: %s - retrying in %.0f s", self.path, err, RETRY_S)
                self.stop.wait(RETRY_S)


class BenchWriter:
    """Writes the scenario digit to the test bench's serial monitor port."""

    def __init__(self, path: str, baud: int = 115200):
        self.path, self.baud = path, baud
        self.port = None
        self.lock = threading.Lock()

    def write_digit(self, scenario: int) -> bool:
        with self.lock:
            for attempt in range(2):
                try:
                    if self.port is None:
                        import serial

                        self.port = serial.Serial(self.path, self.baud, timeout=1, write_timeout=1)
                        time.sleep(0.05)
                    self.port.write(f"{scenario}\n".encode())
                    self.port.flush()
                    log.info("bench %s: scenario %d", self.path, scenario)
                    return True
                except Exception as err:  # noqa: BLE001
                    log.warning("bench %s: %s", self.path, err)
                    try:
                        if self.port is not None:
                            self.port.close()
                    except Exception:  # noqa: BLE001
                        pass
                    self.port = None
            return False
