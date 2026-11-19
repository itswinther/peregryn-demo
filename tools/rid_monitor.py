#!/usr/bin/env python3
"""rid_monitor.py - merge RemoteID messages from both ESP32 boards and flag likely spoofing.

Usage:
    python3 rid_monitor.py PORT [PORT ...] [--lat LAT --lon LON]

    PORT        serial ports of the receiver boards, e.g. /dev/cu.usbmodem1101
    --lat/--lon where the receivers are. Optional, but the signal-strength
                check (RSSI) only runs when it is given.

Each board prints one JSON object per line. This script reads every port,
groups messages by drone, runs three spoofing checks, and redraws a table
once per second.

Spoofing checks (codes shown in the SUSPECT column):
  PHYS   the drone moved or claims to move faster than a real drone can
  RSSI   the signal is far too strong for how far away the drone claims to be
  MULTI  one transmitter is sending several different drone IDs
  BURST  many new drones appeared at the same moment
  OPDIST the operator (pilot) is implausibly far from the drone
"""
import argparse
import json
import math
import sys
import threading
import time
from collections import deque

STALE_AFTER = 60  # seconds without a message before a drone is dropped
FLAG_HOLD = 60    # seconds a spoofing flag stays shown after it last triggered

# --- Check 1: physics -------------------------------------------------------
MAX_SPEED = 100.0  # m/s (360 km/h): faster than almost any civilian drone
MAX_VSPEED = 50.0  # m/s climb or descent
MIN_DT = 0.5       # compare positions at least this many seconds apart

# --- Check 2: signal strength vs. claimed distance ---------------------------
# A radio signal weakens by at least 20*log10(distance) dB in open air (free
# space; real terrain only makes it weaker). Starting from the strongest a
# drone transmitter could plausibly be at 1 m gives the loudest signal any
# real drone at distance d could produce. Anything louder is suspicious.
RSSI_AT_1M = -20.0         # dBm, generous upper bound for a drone at 1 m
RSSI_MARGIN = 10.0         # dB of slack for antennas and measurement noise
MIN_CHECK_DISTANCE = 100.0  # m; closer than this, RSSI says too little

# --- Check 3: behaviour -----------------------------------------------------
MULTI_ID_WINDOW = 60    # s
MULTI_ID_COUNT = 3      # this many IDs from one transmitter in the window -> MULTI
BURST_WINDOW = 10       # s
BURST_COUNT = 5         # this many brand-new drones in the window -> BURST
MAX_OPERATOR_DISTANCE = 10000.0  # m between pilot and drone

CODES = {"phys": "PHYS", "rssi": "RSSI", "multi": "MULTI", "burst": "BURST", "opdist": "OPDIST"}

lock = threading.Lock()
drones = {}      # key -> record; key is the drone ID if known, otherwise "mac:<address>"
mac_to_key = {}  # transmitter address -> key in drones
mac_ids = {}     # transmitter address -> {drone ID: last time seen}
new_drones = deque()  # (time, ID) of drones seen for the first time
alerts = deque(maxlen=10)
boards = {}      # "wifi"/"ble" -> last status message
receiver = None  # (lat, lon) of the receivers, if given


def distance_m(lat1, lon1, lat2, lon2):
    """Great-circle distance in metres (haversine formula)."""
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def new_record():
    return {"sources": set(), "flags": {}}


def flag(key, check, detail, now):
    """Mark a drone as suspicious. A new alert is logged unless the same
    check already fired for this drone within FLAG_HOLD seconds."""
    rec = drones.get(key)
    if rec is None:
        return
    last = rec["flags"].get(check)
    if last is None or now - last > FLAG_HOLD:
        alerts.appendleft((now, key, CODES[check], detail))
    rec["flags"][check] = now


def record_for(mac):
    """Find (or create) the record for the transmitter with this address."""
    key = mac_to_key.get(mac)
    if key is None or key not in drones:
        key = "mac:" + mac
        mac_to_key[mac] = key
        drones.setdefault(key, new_record())
    return key


def on_basic_id(mac, key, drone_id, now):
    """Link a transmitter to a drone ID and run the behaviour checks."""
    # BURST: count drones we have never seen before.
    if drone_id not in drones:
        drones[drone_id] = new_record()
        new_drones.append((now, drone_id))
    while new_drones and now - new_drones[0][0] > BURST_WINDOW:
        new_drones.popleft()
    if len(new_drones) >= BURST_COUNT:
        for _, other in new_drones:
            flag(other, "burst", f"{len(new_drones)} new drones within {BURST_WINDOW}s", now)

    # MULTI: how many different IDs has this transmitter used recently?
    ids = mac_ids.setdefault(mac, {})
    ids[drone_id] = now
    for old in [i for i, t in ids.items() if now - t > MULTI_ID_WINDOW]:
        del ids[old]
    if len(ids) >= MULTI_ID_COUNT:
        for other in ids:
            flag(other, "multi", f"transmitter {mac} sent {len(ids)} different IDs", now)

    # A drone heard over both WiFi and Bluetooth uses two addresses but one ID,
    # so data collected under a bare address is moved to the ID's record.
    if key != drone_id:
        if key.startswith("mac:"):
            old = drones.pop(key, None)
            if old:
                target = drones[drone_id]
                target["sources"] |= old["sources"]
                for field, value in old.items():
                    if field not in ("sources", "flags"):
                        target.setdefault(field, value)
        mac_to_key[mac] = drone_id
    drones[drone_id]["id"] = drone_id
    return drone_id


def on_location(key, msg, now):
    rec = drones[key]
    lat, lon = msg.get("lat", 0), msg.get("lon", 0)
    alt = msg.get("alt_geo", -1000)
    speed = msg.get("speed")

    # PHYS (a): the speed the drone itself reports.
    if speed is not None and speed > MAX_SPEED:
        flag(key, "phys", f"reports {speed:.0f} m/s", now)
    if abs(msg.get("vspeed", 0)) > MAX_VSPEED:
        flag(key, "phys", f"reports {msg['vspeed']:.0f} m/s vertical", now)

    if not (lat or lon):
        return  # no position fix yet
    rec["lat"], rec["lon"], rec["speed"] = lat, lon, speed
    if alt > -1000:
        rec["alt"] = alt
    if msg.get("height", -1000) > -1000:
        rec["height"] = msg["height"]

    # PHYS (b): the speed implied by consecutive positions. The previous fix
    # is only replaced once a comparison has been made, so two reports
    # arriving close together cannot hide a jump.
    last = rec.get("last_fix")
    if last is None:
        rec["last_fix"] = (lat, lon, alt, now)
    elif now - last[3] >= MIN_DT:
        dt = now - last[3]
        d = distance_m(last[0], last[1], lat, lon)
        if d / dt > MAX_SPEED:
            flag(key, "phys", f"jumped {d:.0f} m in {dt:.1f} s", now)
        if alt > -1000 and last[2] > -1000 and abs(alt - last[2]) / dt > MAX_VSPEED:
            flag(key, "phys", f"altitude changed {abs(alt - last[2]):.0f} m in {dt:.1f} s", now)
        rec["last_fix"] = (lat, lon, alt, now)

    # RSSI: is the signal too strong for the claimed distance?
    rssi = msg.get("rssi")
    if receiver and rssi is not None:
        d = distance_m(receiver[0], receiver[1], lat, lon)
        rec["dist"] = d
        if d >= MIN_CHECK_DISTANCE:
            loudest = RSSI_AT_1M - 20 * math.log10(d) + RSSI_MARGIN
            if rssi > loudest:
                flag(key, "rssi", f"{rssi} dBm but claims {d:.0f} m away "
                                  f"(expected below {loudest:.0f} dBm)", now)
    check_operator(key, now)


def on_system(key, msg, now):
    rec = drones[key]
    if msg.get("op_lat") or msg.get("op_lon"):
        rec["op_lat"], rec["op_lon"] = msg["op_lat"], msg["op_lon"]
        check_operator(key, now)


def check_operator(key, now):
    """OPDIST: a pilot normally stands within radio range of the drone."""
    rec = drones[key]
    if "op_lat" in rec and "lat" in rec:
        d = distance_m(rec["op_lat"], rec["op_lon"], rec["lat"], rec["lon"])
        if d > MAX_OPERATOR_DISTANCE:
            flag(key, "opdist", f"operator {d / 1000:.1f} km from drone", now)


def handle(msg, now=None):
    """Apply one decoded message to the table."""
    now = now if now is not None else time.time()
    kind = msg.get("msg")
    if kind == "status":
        boards[msg.get("src", "?")] = dict(msg, time=now)
        return
    mac = msg.get("mac")
    if not mac:
        return
    key = record_for(mac)

    if kind == "basic_id" and msg.get("id"):
        key = on_basic_id(mac, key, msg["id"], now)
    elif kind == "location":
        on_location(key, msg, now)
    elif kind == "system":
        on_system(key, msg, now)
    elif kind == "operator_id":
        drones[key]["operator"] = msg.get("id")
    elif kind == "self_id":
        drones[key]["text"] = msg.get("text")

    rec = drones[key]
    rec["sources"].add(msg.get("src", "?"))
    rec["rssi"] = msg.get("rssi")
    rec["seen"] = now


def read_port(path):
    """Read JSON lines from one board forever, reconnecting if unplugged."""
    import serial  # pyserial

    while True:
        try:
            with serial.Serial(path, 115200, timeout=1) as port:
                while True:
                    line = port.readline().decode("utf-8", "replace").strip()
                    if not line.startswith("{"):
                        continue  # boot messages and other noise
                    try:
                        msg = json.loads(line)
                    except ValueError:
                        continue
                    with lock:
                        handle(msg)
        except Exception as err:
            print(f"{path}: {err} - retrying", file=sys.stderr)
            time.sleep(2)


def fmt(value, pattern):
    return pattern.format(value) if value is not None else "-"


def render(now=None):
    now = now if now is not None else time.time()
    for key in [k for k, r in drones.items() if now - r.get("seen", now) > STALE_AFTER]:
        del drones[key]
        for mac in [m for m, k in mac_to_key.items() if k == key]:
            del mac_to_key[mac]

    lines = []
    for src in ("wifi", "ble"):
        st = boards.get(src)
        if st is None:
            lines.append(f"{src:5} board: no data yet")
        else:
            lines.append(f"{src:5} board: alive, {st.get('seen', 0)} packets heard, "
                         f"last report {now - st['time']:.0f}s ago")
    if receiver is None:
        lines.append("receiver position not set: RSSI check off (use --lat and --lon)")
    lines.append("")
    lines.append(f"{'DRONE ID':22} {'VIA':9} {'RSSI':>5} {'LAT':>10} {'LON':>10} "
                 f"{'ALT m':>6} {'m/s':>5} {'DIST m':>7} {'AGE':>4}  SUSPECT")
    for key, r in sorted(drones.items(), key=lambda kv: -kv[1].get("seen", 0)):
        active = [CODES[c] for c, t in r["flags"].items() if now - t <= FLAG_HOLD]
        lines.append(
            f"{key[:22]:22} {'+'.join(sorted(r['sources'])):9} {fmt(r.get('rssi'), '{}'):>5} "
            f"{fmt(r.get('lat'), '{:.5f}'):>10} {fmt(r.get('lon'), '{:.5f}'):>10} "
            f"{fmt(r.get('alt'), '{:.0f}'):>6} {fmt(r.get('speed'), '{:.1f}'):>5} "
            f"{fmt(r.get('dist'), '{:.0f}'):>7} {now - r.get('seen', now):4.0f}  "
            f"{' '.join(sorted(active)) or 'ok'}")
    if not drones:
        lines.append("(no drones heard)")

    lines.append("")
    lines.append("RECENT ALERTS")
    for t, key, code, detail in alerts:
        lines.append(f"  {time.strftime('%H:%M:%S', time.localtime(t))}  {code:6} {key[:22]:22} {detail}")
    if not alerts:
        lines.append("  (none)")
    return "\n".join(lines)


def main():
    global receiver
    parser = argparse.ArgumentParser(description="RemoteID monitor with spoofing checks")
    parser.add_argument("ports", nargs="+", help="serial ports of the receiver boards")
    parser.add_argument("--lat", type=float, help="receiver latitude, decimal degrees")
    parser.add_argument("--lon", type=float, help="receiver longitude, decimal degrees")
    args = parser.parse_args()
    if (args.lat is None) != (args.lon is None):
        parser.error("give both --lat and --lon, or neither")
    if args.lat is not None:
        receiver = (args.lat, args.lon)

    for path in args.ports:
        threading.Thread(target=read_port, args=(path,), daemon=True).start()
    try:
        while True:
            with lock:
                table = render()
            print("\033[2J\033[H" + table, flush=True)  # clear screen, redraw
            time.sleep(1)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
