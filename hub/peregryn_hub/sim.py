"""Simulator: port of firmware/rid_testbench/rid_testbench.ino scenarios 0–3, received by a simulated
N1 (brief section 10 mock data plan), plus the RSSI synthesis for the simulated nodes N2–N4.

The bench's messages are encoded with the bench's encoder and decoded with the receivers' decoder
(odid.py), so every line is exactly what the real node prints. Times are bench seconds (`tb`, the
bench's millis()/1000) from the last demo reset; the hub maps them to its clock.
"""
from __future__ import annotations

import math
import random

from . import odid
from .geo import move_point

TEST_ID = "TESTBENCH0001"
OPERATOR_ID = "TEST-OPERATOR"
SELF_ID_TEXT = "TEST BENCH NOT A DRONE"
SWARM_SIZE = 8
HOME_ALT = 20.0
WIFI_CHANNEL = 6
BLE_LEGACY_MAC = "C0:DE:00:00:00:01"
BLE_LONG_RANGE_MAC = "C0:DE:00:00:00:02"
SCENARIO_NAMES = ["normal", "teleport", "far", "swarm"]

LEGACY_EVERY = 0.2
LONG_EVERY = 1.0
WIFI_EVERY = 0.5
STATUS_EVERY = 2.0  # contract mock data plan: board status lines every 2 s


class TestBench:
    """Port of rid_testbench.ino loop(): same flight, IDs, message order and per-radio timing."""

    def __init__(self, home_lat: float, home_lon: float, rng: random.Random, wifi_mac: str):
        self.home_lat, self.home_lon = home_lat, home_lon
        self.rng = rng
        self.wifi_mac = wifi_mac
        self.scenario = 0
        self.teleport_anchor = 0.0
        self.tb = 0.0
        self.legacy_msg = 0
        self.legacy_drone = 0
        self.long_drone = 0
        self.wifi_drone = 0
        self.next = {"legacy": LEGACY_EVERY, "long": LONG_EVERY, "wifi": WIFI_EVERY, "status": STATUS_EVERY}
        self.wifi_seen = 0
        self.ble_seen = 0

    def set_scenario(self, scenario: int, tb: float) -> None:
        self.scenario = scenario
        # PARALLAX-QUESTION: the firmware jumps on every odd 3 s window of its uptime, so after typing
        # `1` the first jump can take up to 3 s plus a packet. The simulator anchors the windows to the
        # moment scenario 1 is selected, starting with a jump window, so the hero's "within 3 s" holds on
        # every take. The flight itself (circle, speed, heights) follows uptime as in the firmware.
        self.teleport_anchor = tb

    # ── flight (simulate()) ──────────────────────────────────────────────
    def simulate(self, i: int, t: float) -> dict:
        radius = 30.0 + i * 15.0
        speed = 5.0
        a = speed / radius * t + i * 0.8
        c_lat, c_lon = self.home_lat, self.home_lon
        if self.scenario == 2:
            c_lat, c_lon = move_point(self.home_lat, self.home_lon, 5000, 0)
        north = radius * math.sin(a)
        east = radius * math.cos(a)
        if self.scenario == 1 and int((t - self.teleport_anchor) / 3.0) % 2 == 0:
            east += 2000
        lat, lon = move_point(c_lat, c_lon, north, east)
        direction = math.fmod(math.degrees(math.atan2(-math.sin(a), math.cos(a))) + 360.0, 360.0)
        height = 20.0 + i * 5.0
        return {"lat": lat, "lon": lon, "alt": HOME_ALT + height, "height": height, "speed": speed,
                "dir": direction, "op_lat": c_lat, "op_lon": c_lon}

    def drone_id(self, i: int) -> str:
        return TEST_ID if self.scenario != 3 else f"TESTSWARM{i + 1:02d}"

    def build_messages(self, i: int, t: float) -> list[bytes]:
        f = self.simulate(i, t)
        return [
            odid.encode_basic_id(self.drone_id(i)),
            odid.encode_location(f["lat"], f["lon"], f["alt"], f["height"], f["speed"], 0, f["dir"], 2,
                                 millis=int(t * 1000)),
            odid.encode_system(f["op_lat"], f["op_lon"], HOME_ALT),
            odid.encode_operator_id(OPERATOR_ID),
            odid.encode_self_id(SELF_ID_TEXT),
        ]

    def n1_rssi(self) -> int:
        return self.rng.randint(-53, -47)  # N1 hears the bench at −50 ± 3 dBm

    # ── loop() ───────────────────────────────────────────────────────────
    def run_until(self, tb_end: float) -> list[tuple[float, str]]:
        """All lines the simulated N1 prints up to bench time tb_end, in time order."""
        out: list[tuple[float, str]] = []
        order = ("legacy", "long", "wifi", "status")
        while True:
            name = min(order, key=lambda k: (self.next[k], order.index(k)))
            t = self.next[name]
            if t > tb_end + 1e-9:
                break
            count = SWARM_SIZE if self.scenario == 3 else 1
            if name == "legacy":
                self.legacy_drone %= count
                msgs = self.build_messages(self.legacy_drone, t)
                payload = msgs[self.legacy_msg]
                self.legacy_msg += 1
                if self.legacy_msg >= 5:
                    self.legacy_msg = 0
                    self.legacy_drone = (self.legacy_drone + 1) % count
                self.ble_seen += 1
                for line in odid.decode_payload(payload, "ble", BLE_LEGACY_MAC, self.n1_rssi()):
                    out.append((t, line))
                self.next[name] = round(t + LEGACY_EVERY, 6)
            elif name == "long":
                self.long_drone = (self.long_drone + 1) % count
                pack = odid.build_pack(self.build_messages(self.long_drone, t))
                self.ble_seen += 1
                for line in odid.decode_payload(pack, "ble", BLE_LONG_RANGE_MAC, self.n1_rssi()):
                    out.append((t, line))
                self.next[name] = round(t + LONG_EVERY, 6)
            elif name == "wifi":
                self.wifi_drone = (self.wifi_drone + 1) % count
                pack = odid.build_pack(self.build_messages(self.wifi_drone, t))
                self.wifi_seen += 1
                for line in odid.decode_payload(pack, "wifi", self.wifi_mac, self.n1_rssi()):
                    out.append((t, line))
                self.next[name] = round(t + WIFI_EVERY, 6)
            else:
                out.append((t, odid.wifi_status_line(self.wifi_seen, WIFI_CHANNEL)))
                out.append((t, odid.ble_status_line(self.ble_seen)))
                self.next[name] = round(t + STATUS_EVERY, 6)
        self.tb = tb_end
        return out


def synth_rssi(rssi_n1: float, d_node: float, d_n1: float, rng: random.Random) -> int:
    """Brief section 10: rssi = rssi_N1 − 10·2.5·log10(d_node / d_N1) + N(0, 3 dB); d ≥ 1 m."""
    d_node, d_n1 = max(1.0, d_node), max(1.0, d_n1)
    return int(round(rssi_n1 - 25.0 * math.log10(d_node / d_n1) + rng.gauss(0.0, 3.0)))
