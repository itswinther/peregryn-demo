"""The hub: fuses node lines into one incident per drone, runs the checks, keeps the incident
lifecycle, and builds OperatorState, GuardState and the evidence package (contract.ts).

Everything is driven by `advance(now)` with an injected clock, so tests run on a fake clock.
All state changes happen under one lock; serial reader threads only push lines into a queue.
"""
from __future__ import annotations

import json
import logging
import math
import queue
import random
import statistics
import threading
import time
from collections import deque
from pathlib import Path
from typing import Callable

from . import contract as C
from . import sentences as S
from .estimate import Estimator
from .fmt import fmt_date_time, fmt_distance, fmt_height, fmt_iso_utc, hel_date, iso
from .geo import LocalFrame, dist, dist_to_edge, point_in_polygon
from .monitor import CODES, Monitor
from .odid import parse_line
from .sim import TestBench, synth_rssi

log = logging.getLogger("peregryn.hub")

HUB_DIR = Path(__file__).resolve().parent.parent
SITE_PATH = HUB_DIR / "site.json"
SEED_PATH = HUB_DIR / "seed.json"

SEED_RANDOM = 7
CHECK_WINDOW_S = 60        # severity red if any check failed in the last 60 s
MEASURE_WINDOW_S = 3       # measured position: median RSSI per node over the last 3 s
LEVEL_WINDOW_S = 10        # level: nodes heard in the last 10 s
PENDING_MAC_S = 3          # a transmitter with no Basic ID yet becomes an incident after 3 s
SAMPLE_EVERY_S = 5
TRACK_SPACING_S = 0.5
ESTIMATE_EVERY_S = 0.5
PACKET_WINDOW_S = 300

ID_TYPES = {1: "Serial number", 2: "Registration", 3: "UTM UUID", 4: "Session ID"}
UA_TYPES = {
    1: "Aeroplane", 2: "Multirotor", 3: "Gyroplane", 4: "Hybrid lift", 5: "Ornithopter", 6: "Glider",
    7: "Kite", 8: "Free balloon", 9: "Captive balloon", 10: "Airship", 11: "Parachute", 12: "Rocket",
    13: "Tethered aircraft", 14: "Ground obstacle", 15: "Other",
}
STATUS = {1: "ground", 2: "airborne", 3: "emergency"}


class HubError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status
        self.detail = detail


class Inc:
    """Internal incident record; `Hub.incident_model()` turns it into the contract's Incident."""

    def __init__(self, inc_id: str, key: str, t: float):
        self.id = inc_id
        self.key = key
        self.uas_id = key
        self.id_type = None
        self.ua_type = None
        self.operator_id = None
        self.self_id = None
        self.severity = "amber"
        self.initialized = False
        self.level = "possible"
        self.level_reason = ""
        self.state = "new"
        self.escalated = False
        self.received_at = t
        self.accepted_at = None
        self.accepted_by = None
        self.reported_codes: set[str] | None = None  # F7: codes already named in the timeline
        self.first_heard = t
        self.last_heard = t
        self.closed_at = None
        self.close_reason = None
        self.close_note = None
        self.timeline: list[dict] = []
        self.guard = {"dispatchedAt": None, "answer": None, "answeredAt": None}
        self.police = None
        # claimed
        self.claimed_pos = None
        self.loc_time = None
        self.height = None
        self.speed = None
        self.heading = None
        self.status = None
        self.track: deque = deque()  # (t, lat, lon)
        # measured
        self.measured = None  # {"position", "radiusM", "heardBy", "t"}
        self.heard_by: list[dict] = []
        self.last_estimate_t = -1e18
        self.pos_checked_loc = None
        # checks: code → {"t", "sentence", "verdict"}; recent (last fire) and ever (for evidence)
        self.failures: dict[str, dict] = {}
        # pilot (evidence only)
        self.pilot = None
        self.samples: list[dict] = []
        self.next_sample_t = t
        self.sensors: dict[str, dict] = {}
        self.lost_logged = False

    def log(self, t: float, text: str, kind: str, answer: str | None = None) -> None:
        e = {"t": t, "text": text, "kind": kind}
        if answer:
            e["answer"] = answer
        self.timeline.append(e)


class Hub:
    def __init__(self, *, site_path: Path | str = SITE_PATH, seed_path: Path | str | None = SEED_PATH,
                 sim: bool = True, node_ports: list[str] | None = None, bench_port: str | None = None,
                 clock: Callable[[], float] = time.time):
        self.site = json.loads(Path(site_path).read_text())
        self.seed_path = Path(seed_path) if seed_path else None
        self.clock = clock
        self.lock = threading.RLock()
        self.node_ports = list(node_ports or [])
        if self.node_ports:
            self.site["nodePorts"] = {"N1": self.node_ports}
        self.bench_port = bench_port or self.site.get("benchPort")
        self.sim_bench = sim and not self.node_ports  # with a real node, the bench lines are real too
        self.source = "live+sim" if self.node_ports else "sim"
        self.inbox: queue.Queue = queue.Queue()
        self.bench_writer = None  # set by serial_io when --bench is given

        self.frame = LocalFrame(self.site["centre"])
        self.nodes = self.site["nodes"]
        self.node_by_id = {n["id"]: n for n in self.nodes}
        self.real_nodes = {n["id"] for n in self.nodes if not n["simulated"]}
        self.node_en = {n["id"]: self.frame.to_en(n["position"]) for n in self.nodes}
        self.poly_en = [self.frame.to_en(p) for p in self.site["polygon"]]
        self.estimator = Estimator(self.frame, self.node_en)
        n1 = self.node_by_id["N1"]["position"]
        e1, nn1 = self.node_en["N1"]
        self.tx_true = self.frame.to_ll(e1 + float(self.site.get("benchOffsetEastM", 2)), nn1)
        self.d_tx = {nid: dist(self.node_by_id[nid]["position"], self.tx_true) for nid in self.node_by_id}
        self.n1 = n1
        self.version = 0
        self.reset(self.clock())

    # ── demo control ─────────────────────────────────────────────────────
    def reset(self, now: float | None = None) -> None:
        with self.lock:
            now = self.clock() if now is None else now
            self.t0 = now
            self.rng = random.Random(SEED_RANDOM)
            self.monitor = Monitor()
            self.bench = TestBench(self.n1["lat"], self.n1["lon"], self.rng, self.site["simWifiMac"])
            self.scenario = 0
            self.stopped: set[str] = set()
            self.incidents: list[Inc] = []
            self.by_id: dict[str, Inc] = {}
            self.open_by_key: dict[str, Inc] = {}
            self.closed_by_uas: dict[str, dict] = {}
            self.next_number = 1
            self.auto_accept_next = True
            self.alerts: dict[str, dict] = {}  # guard id → alert
            self.alert_counter = 0
            self.obs: dict[str, deque] = {}
            self.node_packets = {n["id"]: deque() for n in self.nodes}
            self.node_last = {n["id"]: None for n in self.nodes}
            self.board_status: dict[str, dict] = {}
            self.last_tick = now
            try:
                while True:
                    self.inbox.get_nowait()
            except queue.Empty:
                pass
            if self.seed_path and self.seed_path.exists():
                self._load_seed(now)
            self._bump()
        self._write_bench(0)

    def set_scenario(self, scenario: int) -> None:
        with self.lock:
            now = self.clock()
            self.advance(now)
            self.scenario = scenario
            self.bench.set_scenario(scenario, now - self.t0)
            self._bump()
        self._write_bench(scenario)

    def set_node(self, node: str, stopped: bool) -> None:
        with self.lock:
            if node not in self.node_by_id:
                raise HubError(404, f"Unknown node {node}")
            if not self.node_by_id[node]["simulated"]:
                raise HubError(422, f"{node} is the real node and can't be stopped")
            if stopped:
                self.stopped.add(node)
            else:
                self.stopped.discard(node)
            self._bump()

    def _write_bench(self, scenario: int) -> None:
        if self.bench_writer is not None:
            self.bench_writer.write_digit(scenario)

    def _bump(self) -> None:
        self.version += 1

    # ── input ────────────────────────────────────────────────────────────
    def push_line(self, node_id: str, line: str, t: float | None = None) -> None:
        """Thread-safe entry for serial readers."""
        self.inbox.put((self.clock() if t is None else t, node_id, line))

    def advance(self, now: float | None = None) -> None:
        with self.lock:
            now = self.clock() if now is None else now
            if self.sim_bench:
                for tb, line in self.bench.run_until(now - self.t0):
                    self._ingest_line("N1", line, self.t0 + tb)
            while True:
                try:
                    t, node_id, line = self.inbox.get_nowait()
                except queue.Empty:
                    break
                self._ingest_line(node_id, line, t)
            self._tick(now)
            self.last_tick = now

    def _ingest_line(self, node_id: str, line: str, t: float) -> None:
        msg = parse_line(line)
        if msg is not None:
            self.ingest(node_id, msg, t)

    def _count_packet(self, node_id: str, t: float) -> None:
        self.node_packets[node_id].append(t)
        self.node_last[node_id] = t

    def ingest(self, node_id: str, msg: dict, t: float) -> None:
        if node_id not in self.node_by_id:
            return
        if msg.get("msg") == "status":
            self.monitor.handle(msg, t)
            self.board_status[msg.get("src", "?")] = dict(msg, time=t, node=node_id)
            return
        if not msg.get("mac"):
            return
        pos = self.node_by_id[node_id]["position"]
        res = self.monitor.handle(msg, t, receiver=(pos["lat"], pos["lon"]))
        if res is None:
            return
        key, merged_from = res
        if merged_from:
            self._merge_key(merged_from, key)
        self._count_packet(node_id, t)
        rssi = msg.get("rssi")
        heard = [(node_id, rssi)] if rssi is not None else []
        if node_id == "N1" and rssi is not None:
            for n in self.nodes:
                if n["simulated"] and n["id"] not in self.stopped:
                    r = synth_rssi(rssi, self.d_tx[n["id"]], self.d_tx["N1"], self.rng)
                    heard.append((n["id"], r))
                    self._count_packet(n["id"], t)
        ob = self.obs.setdefault(key, deque())
        for nid, r in heard:
            ob.append((t, nid, r))
        inc = self._incident_for(key, t)
        if inc is None:
            return
        self._update_from_record(inc, t)
        for nid, r in heard:
            s = inc.sensors.setdefault(nid, {"packets": 0, "rssi": []})
            s["packets"] += 1
            if len(s["rssi"]) < 50000:
                s["rssi"].append(r)

    def _merge_key(self, old: str, new: str) -> None:
        if old in self.obs:
            self.obs.setdefault(new, deque()).extend(self.obs.pop(old))
            self.obs[new] = deque(sorted(self.obs[new]))
        inc_old = self.open_by_key.pop(old, None)
        if inc_old is None:
            return
        if new in self.open_by_key:
            # the ID already has an incident: the bare-address one was a placeholder; fold it in
            self.incidents.remove(inc_old)
            self.by_id.pop(inc_old.id, None)
        else:
            inc_old.key = new
            self.open_by_key[new] = inc_old

    # ── incidents ────────────────────────────────────────────────────────
    def _new_id(self, now: float) -> str:
        year = hel_date(now)[-4:]
        inc_id = f"{year}-{self.next_number:04d}"
        self.next_number += 1
        return inc_id

    def _incident_for(self, key: str, t: float) -> Inc | None:
        inc = self.open_by_key.get(key)
        if inc is not None:
            return inc
        rec = self.monitor.drones.get(key)
        if key.startswith("mac:"):
            if rec is None or t - rec.get("first_seen", t) < PENDING_MAC_S:
                return None
        closed = self.closed_by_uas.get(key)
        if closed is not None:
            c_inc = closed["inc"]
            new_failure = rec is not None and any(ft > c_inc.closed_at for ft in rec["flags"].values())
            if t - closed["last"] < C.LOST_AFTER_S and not (c_inc.severity == "amber" and new_failure):
                # PARALLAX-QUESTION: a drone still in the air after its incident was closed keeps
                # feeding the closed incident's silence timer instead of opening a new incident on the
                # next packet (one incident per drone, principle 2). A new incident opens after 60 s of
                # silence (a new visit), or when a drone closed as amber starts failing a check.
                closed["last"] = t
                return None
            del self.closed_by_uas[key]
        inc = Inc(self._new_id(t), key, t)
        inc.log(t, S.T_RECEIVED, "received")
        if self.auto_accept_next:
            self.auto_accept_next = False
            inc.state = "accepted"
            inc.accepted_at = t
            inc.accepted_by = "demo_seed"
            inc.log(t, S.T_ACCEPTED_SEED, "accepted")
        self.incidents.append(inc)
        self.by_id[inc.id] = inc
        self.open_by_key[key] = inc
        self._bump()
        return inc

    def _update_from_record(self, inc: Inc, t: float) -> None:
        rec = self.monitor.drones.get(inc.key)
        if rec is None:
            return
        inc.last_heard = t
        inc.lost_logged = False
        inc.uas_id = rec.get("id") or inc.key
        if rec.get("id_type") is not None:
            inc.id_type = ID_TYPES.get(rec["id_type"])
            inc.ua_type = UA_TYPES.get(rec.get("ua_type"))
        if rec.get("operator") is not None:
            inc.operator_id = rec["operator"] or None
        if rec.get("text") is not None:
            inc.self_id = rec["text"] or None
        inc.status = STATUS.get(rec.get("status"))
        inc.heading = rec.get("dir")
        if "lat" in rec and rec.get("loc_time") != inc.loc_time:
            inc.loc_time = rec["loc_time"]
            inc.claimed_pos = {"lat": rec["lat"], "lon": rec["lon"]}
            inc.speed = rec.get("speed")
            inc.height = rec.get("height")
            if not inc.track or t - inc.track[-1][0] >= TRACK_SPACING_S:
                inc.track.append((t, rec["lat"], rec["lon"]))
            while inc.track and inc.track[0][0] < t - C.LOST_AFTER_S:
                inc.track.popleft()
        if "op_lat" in rec:
            inc.pilot = {"lat": rec["op_lat"], "lon": rec["op_lon"], "alt": rec.get("op_alt")}

    def _tick(self, now: float) -> None:
        for key in self.monitor.expire(now):
            if key not in self.open_by_key:
                self.obs.pop(key, None)
        for ob in self.obs.values():
            while ob and ob[0][0] < now - LEVEL_WINDOW_S:
                ob.popleft()
        for dq in self.node_packets.values():
            while dq and dq[0] < now - PACKET_WINDOW_S:
                dq.popleft()
        # transmitters still without a Basic ID after PENDING_MAC_S become incidents
        for key, rec in list(self.monitor.drones.items()):
            if key.startswith("mac:") and key not in self.open_by_key and now - rec.get("seen", 0) < C.STALE_AFTER_S:
                inc = self._incident_for(key, now)
                if inc is not None:
                    self._update_from_record(inc, rec["seen"])
        for inc in list(self.open_by_key.values()):
            self._evaluate(inc, now)
        self._update_alerts(now)

    def _heard(self, key: str, now: float, window: float) -> dict[str, list[float]]:
        out: dict[str, list[float]] = {}
        for t, nid, r in self.obs.get(key, ()):
            if t >= now - window:
                out.setdefault(nid, []).append(r)
        return out

    def _node_order(self, d: dict) -> list[dict]:
        return [{"node": n["id"], "rssiDbm": d[n["id"]]} for n in self.nodes if n["id"] in d]

    def _record_failure(self, inc: Inc, code: str, t: float, detail: dict) -> None:
        sentence = S.failed_sentence(code, detail)
        inc.failures[code] = {"t": t, "sentence": sentence, "verdict": S.verdict(code, detail, sentence)}

    def _failed_codes(self, inc: Inc, ref: float) -> list[str]:
        return [c for c in C.CHECK_ORDER if c in inc.failures and inc.failures[c]["t"] >= ref - CHECK_WINDOW_S]

    def _evaluate(self, inc: Inc, now: float) -> None:
        rec = self.monitor.drones.get(inc.key)
        if rec is not None:
            for check, ft in rec["flags"].items():
                code = CODES[check]
                if ft > inc.failures.get(code, {}).get("t", -1e18):
                    self._record_failure(inc, code, ft, rec["details"][check])

        recent = self._heard(inc.key, now, MEASURE_WINDOW_S)
        med = {nid: float(statistics.median(v)) for nid, v in recent.items()}
        if med:
            inc.heard_by = self._node_order({k: round(v) for k, v in med.items()})
        else:
            inc.heard_by = []
        if len(med) >= 3:
            if now - inc.last_estimate_t >= ESTIMATE_EVERY_S or inc.measured is None:
                res = self.estimator.estimate(med)
                if res is not None:
                    pos, radius = res
                    inc.measured = {"position": pos, "radiusM": radius, "heardBy": list(inc.heard_by), "t": now}
                    inc.last_estimate_t = now
        elif med or (inc.measured and now - inc.measured["t"] > C.STALE_AFTER_S):
            # heard by fewer than 3 nodes: can't measure. With no packets at all the last
            # estimate stays on screen (stale) for STALE_AFTER_S, then goes.
            inc.measured = None

        n10 = len(self._heard(inc.key, now, LEVEL_WINDOW_S))
        if n10 > 0:
            decoded = not inc.key.startswith("mac:")
            inc.level = "confirmed" if decoded and n10 >= 2 else "possible"
            inc.level_reason = S.level_reason(n10, len(med) >= 3 and inc.measured is not None, decoded)
        elif not inc.level_reason:
            inc.level_reason = S.level_reason(0, False, not inc.key.startswith("mac:"))

        # POS: each new claimed position against the current measurement
        if inc.claimed_pos and inc.measured and inc.measured["t"] >= now - 1.0 and inc.loc_time != inc.pos_checked_loc:
            inc.pos_checked_loc = inc.loc_time
            m = inc.measured
            gap = dist(inc.claimed_pos, m["position"])
            if gap > max(150.0, 2.5 * m["radiusM"]):
                from .geo import bearing_deg
                nearest = min(self.nodes, key=lambda n: dist(n["position"], m["position"]))
                self._record_failure(inc, "POS", inc.loc_time, {
                    "gap": gap, "bearing": bearing_deg(m["position"], inc.claimed_pos),
                    "nodes": len(m["heardBy"]), "radius": m["radiusM"], "nearest": nearest["id"],
                    "nearest_d": dist(nearest["position"], m["position"]),
                })

        failed = self._failed_codes(inc, now)
        severity = "red" if failed else "amber"
        if not inc.initialized:
            inc.initialized = True
            inc.severity = severity
            if severity == "red":
                inc.reported_codes = set(failed)  # born red: the baseline for "Also failed"
        elif inc.severity == "amber" and severity == "red":
            inc.severity = "red"
            inc.state = "new"
            inc.escalated = True
            inc.received_at = now
            inc.accepted_at = None
            inc.accepted_by = None
            inc.log(now, S.t_escalated(failed), "escalated")
            inc.reported_codes = (inc.reported_codes or set()) | set(failed)
            self._bump()
        else:
            inc.severity = severity
            # F7: a further check failing on an open red incident is logged once per check
            if severity == "red" and inc.state != "closed" and inc.reported_codes is not None:
                new = [c for c in failed if c not in inc.reported_codes]
                if new:
                    inc.reported_codes |= set(new)
                    inc.log(now, S.t_also_failed(new), "note")
                    self._bump()

        if now - inc.last_heard >= C.LOST_AFTER_S and not inc.lost_logged:
            inc.lost_logged = True
            inc.log(now, S.T_LOST, "lost_contact")
            self._bump()

        while now >= inc.next_sample_t:
            st = inc.next_sample_t
            inc.next_sample_t += SAMPLE_EVERY_S
            claimed = inc.claimed_pos if inc.loc_time is not None and st - inc.loc_time <= C.STALE_AFTER_S else None
            m = inc.measured
            if claimed is None and m is None:
                continue
            inc.samples.append({
                "t": st, "claimed": dict(claimed) if claimed else None,
                "measured": dict(m["position"]) if m else None,
                "radiusM": round(m["radiusM"], 1) if m else None,
                "gapM": round(dist(claimed, m["position"]), 1) if (claimed and m) else None,
            })

    # ── geometry per incident ────────────────────────────────────────────
    def _site_distance(self, p: dict | None) -> float | None:
        if p is None:
            return None
        x, y = self.frame.to_en(p)
        if point_in_polygon(x, y, self.poly_en):
            return 0.0
        return round(dist_to_edge(x, y, self.poly_en), 1)

    def _in_zone(self, p: dict | None) -> bool:
        return p is not None and dist(p, self.site["centre"]) <= self.site["zoneRadiusM"]

    # ── operator actions ─────────────────────────────────────────────────
    def _get(self, inc_id: str) -> Inc:
        inc = self.by_id.get(inc_id)
        if inc is None:
            raise HubError(404, f"No incident {inc_id}")
        return inc

    def accept(self, inc_id: str) -> dict:
        with self.lock:
            inc = self._get(inc_id)
            if inc.state != "new":
                raise HubError(409, f"Incident {inc_id} is {inc.state}, not new")
            now = self.clock()
            inc.state = "accepted"
            inc.accepted_at = now
            inc.accepted_by = "operator"
            inc.escalated = False
            inc.log(now, S.T_ACCEPTED, "accepted")
            self._bump()
            return self.incident_model(inc, now).dump()

    def dispatch(self, inc_id: str, guard: str) -> dict:
        with self.lock:
            inc = self._get(inc_id)
            if inc.state != "accepted":
                raise HubError(409, f"Incident {inc_id} is {inc.state}, not accepted")
            now = self.clock()
            inc.state = "guard_dispatched"
            inc.guard = {"dispatchedAt": now, "answer": None, "answeredAt": None}
            inc.log(now, S.T_DISPATCHED, "dispatched")
            self.alert_counter += 1
            alert = {"alertId": f"A-{self.alert_counter:04d}", "guard": guard, "incident": inc.id,
                     "sentAt": now, "state": "active", "answer": None, "answeredAt": None,
                     "closedAt": None, "updatedAt": now}
            alert.update(self._alert_geometry(inc))
            self.alerts[guard] = alert
            self._bump()
            return self.incident_model(inc, now).dump()

    def police(self, inc_id: str, criteria: list[str]) -> dict:
        with self.lock:
            inc = self._get(inc_id)
            if not criteria:
                raise HubError(422, "Tick at least one police criterion")
            bad = [c for c in criteria if c not in C.POLICE_CRITERIA]
            if bad:
                raise HubError(422, f"Unknown police criterion: {bad[0]}")
            if inc.state in ("new", "closed"):
                raise HubError(409, f"Incident {inc_id} is {inc.state}; accept it first" if inc.state == "new"
                               else f"Incident {inc_id} is closed")
            now = self.clock()
            crit = [c for c in C.POLICE_CRITERIA if c in criteria]
            inc.police = {"notifiedAt": now, "criteria": crit}
            inc.log(now, S.t_police(crit), "police")
            self._bump()
            return self.incident_model(inc, now).dump()

    def close(self, inc_id: str, reason: str, note: str | None) -> dict:
        with self.lock:
            inc = self._get(inc_id)
            if inc.state == "new":
                raise HubError(409, f"Incident {inc_id} is new; accept it first")
            if inc.state == "closed":
                raise HubError(409, f"Incident {inc_id} is already closed")
            if reason not in C.CLOSE_REASON_LABEL:
                raise HubError(422, f"Unknown close reason {reason}")
            if note is not None and len(note) > 200:
                raise HubError(422, "Note is longer than 200 characters")
            now = self.clock()
            inc.state = "closed"
            inc.closed_at = now
            inc.close_reason = reason
            inc.close_note = (note or "").strip() or None
            inc.escalated = False
            inc.log(now, S.t_closed(reason), "closed")
            if self.open_by_key.get(inc.key) is inc:
                del self.open_by_key[inc.key]
            self.closed_by_uas[inc.key] = {"inc": inc, "last": inc.last_heard}
            for alert in self.alerts.values():
                if alert["incident"] == inc.id and alert["state"] != "closed":
                    alert["state"] = "closed"
                    alert["closedAt"] = now
                    alert["updatedAt"] = now
            self._bump()
            return self.incident_model(inc, now).dump()

    def guard_answer(self, alert_id: str, answer: str) -> dict:
        with self.lock:
            alert = next((a for a in self.alerts.values() if a["alertId"] == alert_id), None)
            if alert is None:
                raise HubError(404, f"No alert {alert_id}")
            if alert["state"] == "closed":
                raise HubError(409, f"Alert {alert_id} is closed")
            now = self.clock()
            alert.update(state="answered", answer=answer, answeredAt=now, updatedAt=now)
            inc = self.by_id.get(alert["incident"])
            if inc is not None and inc.state != "closed":
                inc.guard = dict(inc.guard, answer=answer, answeredAt=now)
                if inc.state == "guard_dispatched":
                    inc.state = "guard_answered"
                inc.log(now, S.t_guard(answer), "guard_answer", answer=answer)
            self._bump()
            return self.alert_model(alert).dump()

    # ── guard ────────────────────────────────────────────────────────────
    def _alert_geometry(self, inc: Inc) -> dict:
        """6.4 phrase rule. Uses only positions; never IDs or pilot data."""
        if inc.measured:
            p, unc = inc.measured["position"], inc.measured["radiusM"]
        elif inc.claimed_pos:
            p, unc = inc.claimed_pos, None
        else:
            p, unc = self.site["centre"], None
        e, n = self.frame.to_en(p)
        e, n = S.round_to(e, 25), S.round_to(n, 25)
        inside = point_in_polygon(e, n, self.poly_en)
        edge = dist_to_edge(e, n, self.poly_en)
        bearing = (math.degrees(math.atan2(e, n)) + 360) % 360
        approx = self.frame.to_ll(e, n)
        return {
            "locationPhrase": S.location_phrase(e, n, inside, edge, bearing),
            "approx": {"lat": round(approx["lat"], 6), "lon": round(approx["lon"], 6)},
            "radiusM": S.guard_radius(unc),
            "severity": inc.severity,
        }

    def _update_alerts(self, now: float) -> None:
        for alert in self.alerts.values():
            if alert["state"] == "closed":
                continue
            inc = self.by_id.get(alert["incident"])
            if inc is None:
                continue
            geo = self._alert_geometry(inc)
            if any(alert.get(k) != v for k, v in geo.items()):
                alert.update(geo)
                alert["updatedAt"] = now

    def alert_model(self, a: dict) -> C.GuardAlert:
        return C.GuardAlert(
            alert_id=a["alertId"], severity=a["severity"], sent_at=iso(a["sentAt"]),
            location_phrase=a["locationPhrase"], approx=a["approx"], radius_m=a["radiusM"],
            state=a["state"], answer=a["answer"], updated_at=iso(a["updatedAt"]),
            answered_at=iso(a["answeredAt"]) if a["answeredAt"] else None,
            closed_at=iso(a["closedAt"]) if a["closedAt"] else None,
        )

    def guard_state(self, guard: str = C.GUARD_ID) -> dict:
        with self.lock:
            a = self.alerts.get(guard)
            return C.GuardState(
                site={"name": self.site["name"], "polygon": self.site["polygon"]},
                alert=self.alert_model(a) if a else None,
                now=iso(self.clock()),
            ).dump()

    # ── operator state ───────────────────────────────────────────────────
    def _checks(self, inc: Inc, ref: float, ever: bool) -> list[dict]:
        out = []
        claimed_to_n1 = dist(inc.claimed_pos, self.n1) if inc.claimed_pos else None
        gap = dist(inc.claimed_pos, inc.measured["position"]) if (inc.claimed_pos and inc.measured) else None
        for code in C.CHECK_ORDER:
            f = inc.failures.get(code)
            failed = f is not None and (ever or f["t"] >= ref - CHECK_WINDOW_S)
            sentence = f["sentence"] if failed else S.passed_sentence(
                code, claimed=inc.claimed_pos is not None, measured=inc.measured is not None,
                gap=gap, claimed_to_n1=claimed_to_n1)
            out.append({"code": code, "failed": failed, "sentence": sentence, "rule": S.RULES[code]})
        return S.order_checks(out)

    def _headline_parts(self, inc: Inc, ref: float):
        failed = self._failed_codes(inc, ref)
        verdict = inc.failures[failed[0]]["verdict"] if failed else None
        return failed, verdict

    def incident_model(self, inc: Inc, now: float) -> C.Incident:
        ref = inc.closed_at if inc.closed_at else now
        m = inc.measured
        claimed_d = self._site_distance(inc.claimed_pos)
        measured_d = self._site_distance(m["position"]) if m else None
        dist_site = measured_d if m else claimed_d
        in_zone = self._in_zone(inc.claimed_pos) or (m is not None and self._in_zone(m["position"]))
        gap = round(dist(inc.claimed_pos, m["position"]), 1) if (inc.claimed_pos and m) else None
        failed, verdict = self._headline_parts(inc, ref)
        severity = inc.severity
        height_ref = "takeoff" if inc.height is not None else None
        if severity == "red" and verdict:
            headline = S.headline_red(in_zone, verdict)
            assessment = S.assessment_red(verdict)
        else:
            headline = S.headline_amber(in_zone, inc.uas_id,
                                        fmt_height(inc.height, height_ref) if inc.height is not None else None,
                                        dist_site)
            assessment = S.assessment_amber(gap if m else None, inc.level_reason)
        track_end = inc.last_heard
        track = [{"t": iso(t), "position": {"lat": la, "lon": lo}} for t, la, lo in inc.track
                 if t >= track_end - C.LOST_AFTER_S]
        return C.Incident(
            id=inc.id, uas_id=inc.uas_id, id_type=inc.id_type, ua_type=inc.ua_type,
            operator_id=inc.operator_id, self_id=inc.self_id, severity=severity, level=inc.level,
            level_reason=inc.level_reason, state=inc.state, escalated=inc.escalated,
            received_at=iso(inc.received_at), accepted_at=iso(inc.accepted_at) if inc.accepted_at else None,
            last_heard_at=iso(inc.last_heard), in_zone=in_zone, distance_to_site_m=dist_site, gap_m=gap,
            headline=headline,
            claimed={
                "position": inc.claimed_pos, "accuracy_m": None, "height_m": inc.height,
                "height_ref": height_ref, "speed_ms": inc.speed, "heading_deg": inc.heading,
                "status": inc.status, "track": track,
            },
            measured={"position": m["position"], "radius_m": round(m["radiusM"], 1),
                      "heard_by": m["heardBy"]} if m else None,
            checks=self._checks(inc, ref, ever=False),
            guard={"dispatched_at": iso(inc.guard["dispatchedAt"]) if inc.guard["dispatchedAt"] else None,
                   "answer": inc.guard["answer"],
                   "answered_at": iso(inc.guard["answeredAt"]) if inc.guard["answeredAt"] else None},
            close_reason=inc.close_reason,
            timeline=[dict(e, t=iso(e["t"])) for e in inc.timeline],
            first_heard_at=iso(inc.first_heard), closed_at=iso(inc.closed_at) if inc.closed_at else None,
            close_note=inc.close_note, assessment=assessment, heard_by=inc.heard_by,
            claimed_distance_to_site_m=claimed_d, measured_distance_to_site_m=measured_d,
            police={"notified_at": iso(inc.police["notifiedAt"]), "criteria": inc.police["criteria"]}
            if inc.police else None,
            accepted_by=inc.accepted_by,
        )

    @staticmethod
    def sort_key(inc: Inc):
        closed = inc.state == "closed"
        unaccepted = inc.state == "new"
        red = inc.severity == "red"
        age_key = inc.received_at if unaccepted else -inc.received_at
        return (closed, not unaccepted, not red, age_key)

    def visible_incidents(self, now: float) -> list[Inc]:
        today = hel_date(now)
        out = [i for i in self.incidents if i.state != "closed" or hel_date(i.closed_at) == today]
        return sorted(out, key=self.sort_key)

    def node_models(self, now: float) -> list[C.Node]:
        wifi = self.board_status.get("wifi")
        channel = wifi.get("channel") if wifi else None
        radios = f"WiFi ch {channel} · Bluetooth" if channel else "WiFi ch 6 · Bluetooth"
        out = []
        for n in self.nodes:
            last = self.node_last[n["id"]]
            node = {
                "id": n["id"], "name": n["name"], "position": n["position"], "simulated": n["simulated"],
                "receiving": last is not None and now - last <= C.NODE_NO_DATA_AFTER_S,
                "last_packet_at": iso(last) if last is not None else None,
                "packets5min": sum(1 for t in self.node_packets[n["id"]] if t >= now - PACKET_WINDOW_S),
                "radios": radios,
            }
            if not n["simulated"]:
                boards, times = {}, []
                for src in ("wifi", "ble"):
                    st = self.board_status.get(src)
                    if st and st.get("node") == n["id"]:
                        boards[src] = "alive"
                        times.append(st["time"])
                    else:
                        boards[src] = "no status"
                node["boards"] = boards
                node["board_status_at"] = iso(max(times)) if times else None
            out.append(C.Node(**node))
        return out

    def operator_state(self) -> dict:
        with self.lock:
            now = self.clock()
            nodes = self.node_models(now)
            incs = self.visible_incidents(now)
            models = [self.incident_model(i, now) for i in incs]
            active = [m for m in models if m.state != "closed"]
            if active:
                headline = active[0].headline
            else:
                headline = S.headline_none(self.site["name"], sum(1 for n in nodes if n.receiving), len(nodes))
            lasts = [t for t in self.node_last.values() if t is not None]
            data_age = now - max(lasts) if lasts else now - self.t0
            return C.OperatorState(
                now=iso(now),
                site={"name": self.site["name"], "address": self.site["address"], "centre": self.site["centre"],
                      "polygon": self.site["polygon"], "zone_radius_m": self.site["zoneRadiusM"]},
                nodes=nodes, incidents=models, headline=headline, source=self.source,
                scenario=self.scenario, data_age_s=round(max(0.0, data_age), 1),
                demo={"stopped_nodes": sorted(self.stopped)},
            ).dump()

    # ── evidence ─────────────────────────────────────────────────────────
    def evidence(self, inc_id: str) -> dict:
        from .evidence import build_evidence

        with self.lock:
            inc = self._get(inc_id)
            now = self.clock()
            inc.log(now, S.T_EXPORTED, "export")
            self._bump()
            return build_evidence(self, inc, now)

    # ── seed ─────────────────────────────────────────────────────────────
    def _load_seed(self, now: float) -> None:
        seed = json.loads(self.seed_path.read_text())
        for s in seed["incidents"]:
            self._add_seed_incident(s, now)

    def _add_seed_incident(self, s: dict, now: float) -> None:
        at = lambda off: now + off  # noqa: E731
        inc = Inc(s["id"], s["uasId"], at(s["firstHeardOffsetS"]))
        inc.uas_id = s["uasId"]
        inc.id_type, inc.ua_type = s["idType"], s["uaType"]
        inc.operator_id, inc.self_id = s["operatorId"], s["selfId"]
        inc.severity, inc.initialized = s["severity"], True
        inc.level, inc.level_reason = s["level"], s["levelReason"]
        inc.state = "closed"
        inc.received_at = at(s["firstHeardOffsetS"])
        inc.accepted_at = at(s["acceptedOffsetS"])
        inc.accepted_by = s.get("acceptedBy", "operator")
        inc.last_heard = at(s["lastHeardOffsetS"])
        inc.closed_at = at(s["closedOffsetS"])
        inc.close_reason, inc.close_note = s["closeReason"], s.get("closeNote")
        inc.timeline = [{"t": at(e["offsetS"]), "text": e["text"], "kind": e["kind"]} for e in s["timeline"]]
        c = s["claimed"]
        inc.track = deque((at(off), la, lo) for off, la, lo in s["track"])
        if inc.track:
            _, la, lo = inc.track[-1]
            inc.claimed_pos = {"lat": la, "lon": lo}
            inc.loc_time = inc.track[-1][0]
        inc.height, inc.speed, inc.heading, inc.status = c["heightM"], c["speedMs"], c["headingDeg"], c["status"]
        m = s["measured"]
        inc.measured = {"position": m["position"], "radiusM": m["radiusM"], "heardBy": m["heardBy"],
                        "t": inc.last_heard}
        inc.heard_by = m["heardBy"]
        inc.pilot = s["pilot"]
        inc.samples = [{"t": at(x["offsetS"]), "claimed": x["claimed"], "measured": x["measured"],
                        "radiusM": x["radiusM"], "gapM": x["gapM"]} for x in s["samples"]]
        inc.sensors = {r["node"]: {"packets": r["packets"], "median": r["medianRssiDbm"]} for r in s["sensors"]}
        self.incidents.append(inc)
        self.by_id[inc.id] = inc
