"""Port of tools/rid_monitor.py: grouping by drone, MAC→ID merging and the spoofing checks
PHYS, RSSI, MULTI, BURST, OPDIST with the original constants.

Differences from the original, all on purpose:
- state lives in a class (one per hub; cleared on demo reset) and every call takes `now`, so tests
  can drive it with a fake clock;
- each flag also stores structured details, so the hub can build the brief's check sentences;
- Remote ID "unknown" codes (speed 255 → decoded ≥ 254.25 m/s, vertical speed 63 m/s, direction 361)
  are treated as unknown instead of as real values, so they never trip PHYS (brief section 10:
  "Unknown codes … become null"). The original would flag PHYS on an unknown speed.
- the RSSI check takes the receiving node's position per message (the hub passes N1's).
"""
from __future__ import annotations

import math
from collections import deque

from .geo import distance_m

STALE_AFTER = 60
FLAG_HOLD = 60

MAX_SPEED = 100.0
MAX_VSPEED = 50.0
MIN_DT = 0.5

RSSI_AT_1M = -20.0
RSSI_MARGIN = 10.0
MIN_CHECK_DISTANCE = 100.0

MULTI_ID_WINDOW = 60
MULTI_ID_COUNT = 3
BURST_WINDOW = 10
BURST_COUNT = 5
MAX_OPERATOR_DISTANCE = 10000.0

CODES = {"phys": "PHYS", "rssi": "RSSI", "multi": "MULTI", "burst": "BURST", "opdist": "OPDIST"}

UNKNOWN_SPEED = 254.25  # encoded 255 with the multiplier bit
UNKNOWN_VSPEED = 63.0
UNKNOWN_ALT = -1000.0


def rssi_limit(d: float) -> float:
    return RSSI_AT_1M - 20 * math.log10(d) + RSSI_MARGIN


def clean_speed(v):
    return None if v is None or v >= UNKNOWN_SPEED else v


def clean_vspeed(v):
    return None if v is None or abs(v) >= UNKNOWN_VSPEED else v


def clean_dir(v):
    return None if v is None or v > 360 or v < 0 else v


def clean_alt(v):
    return None if v is None or v <= UNKNOWN_ALT else v


class Monitor:
    def __init__(self):
        self.drones: dict[str, dict] = {}
        self.mac_to_key: dict[str, str] = {}
        self.mac_ids: dict[str, dict[str, float]] = {}
        self.new_drones: deque = deque()
        self.alerts: deque = deque(maxlen=10)
        self.boards: dict[str, dict] = {}

    # ── helpers ──────────────────────────────────────────────────────────
    @staticmethod
    def new_record(now: float) -> dict:
        return {"sources": set(), "flags": {}, "details": {}, "first_seen": now}

    def flag(self, key, check, detail: dict, now):
        rec = self.drones.get(key)
        if rec is None:
            return
        last = rec["flags"].get(check)
        if last is None or now - last > FLAG_HOLD:
            self.alerts.appendleft((now, key, CODES[check], detail))
        rec["flags"][check] = now
        rec["details"][check] = dict(detail, t=now)

    def record_for(self, mac, now):
        key = self.mac_to_key.get(mac)
        if key is None or key not in self.drones:
            key = "mac:" + mac
            self.mac_to_key[mac] = key
            self.drones.setdefault(key, self.new_record(now))
        return key

    # ── message handlers ─────────────────────────────────────────────────
    def on_basic_id(self, mac, key, drone_id, now):
        if drone_id not in self.drones:
            self.drones[drone_id] = self.new_record(now)
            self.new_drones.append((now, drone_id))
        while self.new_drones and now - self.new_drones[0][0] > BURST_WINDOW:
            self.new_drones.popleft()
        if len(self.new_drones) >= BURST_COUNT:
            for _, other in self.new_drones:
                self.flag(other, "burst", {"n": len(self.new_drones)}, now)

        ids = self.mac_ids.setdefault(mac, {})
        ids[drone_id] = now
        for old in [i for i, t in ids.items() if now - t > MULTI_ID_WINDOW]:
            del ids[old]
        if len(ids) >= MULTI_ID_COUNT:
            for other in ids:
                self.flag(other, "multi", {"n": len(ids), "mac": mac}, now)

        merged_from = None
        if key != drone_id:
            if key.startswith("mac:"):
                old = self.drones.pop(key, None)
                if old:
                    merged_from = key
                    target = self.drones[drone_id]
                    target["sources"] |= old["sources"]
                    for field, value in old.items():
                        if field not in ("sources", "flags", "details", "first_seen"):
                            target.setdefault(field, value)
            self.mac_to_key[mac] = drone_id
        self.drones[drone_id]["id"] = drone_id
        return drone_id, merged_from

    def on_location(self, key, msg, now, receiver):
        rec = self.drones[key]
        lat, lon = msg.get("lat", 0), msg.get("lon", 0)
        alt = msg.get("alt_geo", UNKNOWN_ALT)
        speed = clean_speed(msg.get("speed"))
        vspeed = clean_vspeed(msg.get("vspeed", 0))

        if speed is not None and speed > MAX_SPEED:
            self.flag(key, "phys", {"kind": "speed", "v": speed}, now)
        if vspeed is not None and abs(vspeed) > MAX_VSPEED:
            self.flag(key, "phys", {"kind": "vspeed", "v": abs(vspeed)}, now)

        status = msg.get("status")
        rec["status"] = status
        rec["dir"] = clean_dir(msg.get("dir"))
        if not (lat or lon):
            return
        rec["lat"], rec["lon"], rec["speed"] = lat, lon, speed
        rec["loc_time"] = now
        if alt > UNKNOWN_ALT:
            rec["alt"] = alt
        if msg.get("height", UNKNOWN_ALT) > UNKNOWN_ALT:
            rec["height"] = msg["height"]
        else:
            rec.pop("height", None)

        last = rec.get("last_fix")
        if last is None:
            rec["last_fix"] = (lat, lon, alt, now)
        elif now - last[3] >= MIN_DT:
            dt = now - last[3]
            d = distance_m(last[0], last[1], lat, lon)
            if d / dt > MAX_SPEED:
                self.flag(key, "phys", {"kind": "jump", "d": d, "dt": dt, "v": d / dt}, now)
            if alt > UNKNOWN_ALT and last[2] > UNKNOWN_ALT and abs(alt - last[2]) / dt > MAX_VSPEED:
                dz = abs(alt - last[2])
                self.flag(key, "phys", {"kind": "climb", "d": dz, "dt": dt, "v": dz / dt}, now)
            rec["last_fix"] = (lat, lon, alt, now)

        rssi = msg.get("rssi")
        if receiver and rssi is not None:
            d = distance_m(receiver[0], receiver[1], lat, lon)
            rec["dist"] = d
            if d >= MIN_CHECK_DISTANCE:
                loudest = rssi_limit(d)
                if rssi > loudest:
                    self.flag(key, "rssi", {"rssi": rssi, "d": d, "limit": loudest}, now)
        self.check_operator(key, now)

    def on_system(self, key, msg, now):
        rec = self.drones[key]
        if msg.get("op_lat") or msg.get("op_lon"):
            rec["op_lat"], rec["op_lon"] = msg["op_lat"], msg["op_lon"]
            rec["op_alt"] = clean_alt(msg.get("op_alt"))
            self.check_operator(key, now)

    def check_operator(self, key, now):
        rec = self.drones[key]
        if "op_lat" in rec and "lat" in rec:
            d = distance_m(rec["op_lat"], rec["op_lon"], rec["lat"], rec["lon"])
            if d > MAX_OPERATOR_DISTANCE:
                self.flag(key, "opdist", {"d": d}, now)

    def handle(self, msg: dict, now: float, receiver=None):
        """Apply one decoded message. Returns (key, merged_from) or None for status/invalid lines."""
        kind = msg.get("msg")
        if kind == "status":
            self.boards[msg.get("src", "?")] = dict(msg, time=now)
            return None
        mac = msg.get("mac")
        if not mac:
            return None
        key = self.record_for(mac, now)
        merged_from = None

        if kind == "basic_id" and msg.get("id"):
            key, merged_from = self.on_basic_id(mac, key, msg["id"], now)
            rec = self.drones[key]
            rec["id_type"] = msg.get("id_type")
            rec["ua_type"] = msg.get("ua_type")
        elif kind == "location":
            self.on_location(key, msg, now, receiver)
        elif kind == "system":
            self.on_system(key, msg, now)
        elif kind == "operator_id":
            self.drones[key]["operator"] = msg.get("id")
        elif kind == "self_id":
            self.drones[key]["text"] = msg.get("text")

        rec = self.drones[key]
        rec["sources"].add(msg.get("src", "?"))
        rec["rssi"] = msg.get("rssi")
        rec["seen"] = now
        return key, merged_from

    def expire(self, now: float) -> list[str]:
        """rid_monitor.render(): drop drones not heard for STALE_AFTER seconds."""
        gone = [k for k, r in self.drones.items() if now - r.get("seen", now) > STALE_AFTER]
        for key in gone:
            del self.drones[key]
            for mac in [m for m, k in self.mac_to_key.items() if k == key]:
                del self.mac_to_key[mac]
        return gone
