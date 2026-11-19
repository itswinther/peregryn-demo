"""Hero path (brief section 8) end to end through the REST API, on the simulator with a fake clock."""
import re

from peregryn_hub import contract as C
from peregryn_hub.fmt import parse_iso
from peregryn_hub.geo import dist

from .conftest import all_keys

N1 = {"lat": 60.1866, "lon": 24.828}
HEADLINE_RED = re.compile(
    r"^Drone in protected zone\. ID looks fake: it claims to be 2,0\u00a0km east, but our sensors measure it "
    r"(\d+ m from node N1|at node N1)\.$"
)


def test_cold_open_state(sim):
    sim.run(5)
    st = sim.state()
    ids = [i["id"] for i in st["incidents"]]
    assert ids == ["2026-0001", "2026-0000"]
    live, seed = st["incidents"]
    assert live["severity"] == "amber" and live["state"] == "accepted"
    assert live["uasId"] == "TESTBENCH0001" and live["level"] == "confirmed"
    assert [e["text"] for e in live["timeline"]] == ["Received", "Accepted by Operator (demo seed)"]
    assert st["headline"].startswith("Drone in protected zone. ID valid: TESTBENCH0001, 20\u00a0m above take\u2011off, ")
    assert all(not c["failed"] for c in live["checks"])
    assert live["measured"] is not None and dist(live["measured"]["position"], N1) <= 40
    # seed: closed, harmless, first heard 14 min before the reset, closed 3 min later
    assert seed["state"] == "closed" and seed["closeReason"] == "harmless" and seed["severity"] == "amber"
    t_reset = sim.clock.t - 5
    assert round(parse_iso(seed["firstHeardAt"]) - t_reset) == -840
    assert round(parse_iso(seed["closedAt"]) - t_reset) == -660
    assert [e["text"] for e in seed["timeline"]] == [
        "Received", "Accepted by Operator", "Closed: Harmless or authorised flight"]
    assert st["scenario"] == 0 and st["source"] == "sim" and st["demo"] == {"stoppedNodes": []}
    assert [n["id"] for n in st["nodes"] if n["receiving"]] == ["N1", "N2", "N3", "N4"]


def test_hero_path(client_sim):
    sim, client = client_sim
    sim.run(10)
    inc = sim.incident("2026-0001")
    assert (inc["severity"], inc["state"]) == ("amber", "accepted")

    # 0:00 teleport
    assert client.post("/api/demo/scenario", json={"scenario": 1}).json() == {"ok": True}
    t1 = sim.clock.t

    def escalated(st):
        i = next(x for x in st["incidents"] if x["id"] == "2026-0001")
        return i["severity"] == "red" and i["state"] == "new" and i["escalated"]

    elapsed = sim.run(3.0, until=escalated)
    assert escalated(sim.state()), "2026-0001 must escalate within 3 s"
    assert elapsed <= 3.0
    inc = sim.incident("2026-0001")
    assert parse_iso(inc["receivedAt"]) >= t1  # timer restarts on escalation
    assert inc["acceptedAt"] is None
    assert HEADLINE_RED.match(inc["headline"]), inc["headline"]
    assert sim.state()["headline"] == inc["headline"]
    failed = [c["code"] for c in inc["checks"] if c["failed"]]
    assert failed[:1] == ["POS"] and {"POS", "PHYS", "RSSI"} <= set(failed)
    assert inc["timeline"][-1]["kind"] == "escalated"
    assert inc["timeline"][-1]["text"].startswith("Escalated: ID looks fake (POS")
    assert inc["assessment"].startswith("It claims to be 2,0\u00a0km east, but our sensors measure it")

    # measured stays at N1 while the claimed position is 2 km east
    max_claimed_east, max_measured_off = 0.0, 0.0
    for _ in range(20):
        sim.run(0.5)
        i = sim.incident("2026-0001")
        assert i["severity"] == "red"
        max_measured_off = max(max_measured_off, dist(i["measured"]["position"], N1))
        c = i["claimed"]["position"]
        if c["lon"] > N1["lon"]:
            max_claimed_east = max(max_claimed_east, dist(c, N1))
    assert max_measured_off <= 40
    assert 1900 <= max_claimed_east <= 2100

    # 0:10 accept (a second accept is refused)
    r = client.post("/api/incidents/2026-0001/accept")
    assert r.status_code == 200 and r.json()["state"] == "accepted" and r.json()["escalated"] is False
    assert client.post("/api/incidents/2026-0001/accept").status_code == 409
    assert client.post("/api/incidents/2026-9999/accept").status_code == 404
    # police and close are not allowed before accept elsewhere; here dispatch first
    sim.run(1)

    # 0:15 dispatch → guard alert
    r = client.post("/api/incidents/2026-0001/dispatch", json={"guard": "G1"})
    assert r.status_code == 200 and r.json()["state"] == "guard_dispatched"
    assert client.post("/api/incidents/2026-0001/dispatch", json={"guard": "G1"}).status_code == 409
    sim.run(1)
    gs = sim.hub.guard_state("G1")
    alert = gs["alert"]
    assert alert["locationPhrase"] == "Near the south-west fence"
    assert alert["severity"] == "red" and alert["state"] == "active" and alert["radiusM"] == 100
    assert not (all_keys(gs) & C.GUARD_FORBIDDEN_KEYS)
    text = str(gs)
    assert "TESTBENCH0001" not in text and "TEST-OPERATOR" not in text

    # 0:25 guard answers "Can't see it", then changes to "I can see it"
    aid = alert["alertId"]
    r = client.post(f"/api/guard/{aid}/answer", json={"answer": "cannot_see"})
    assert r.status_code == 200 and r.json()["answer"] == "cannot_see"
    assert sim.incident("2026-0001")["state"] == "guard_answered"
    r = client.post(f"/api/guard/{aid}/answer", json={"answer": "sees"})
    assert r.json()["state"] == "answered" and r.json()["answer"] == "sees"
    assert client.post("/api/guard/A-9999/answer", json={"answer": "sees"}).status_code == 404
    inc = sim.incident("2026-0001")
    answers = [(e["text"], e.get("answer")) for e in inc["timeline"] if e["kind"] == "guard_answer"]
    assert answers == [("Guard: Can't see it", "cannot_see"), ("Guard: I can see it", "sees")]
    assert inc["guard"]["answer"] == "sees"

    # police: empty criteria refused with a string detail, then "Near a critical site"
    r = client.post("/api/incidents/2026-0001/police", json={"criteria": []})
    assert r.status_code == 422 and isinstance(r.json()["detail"], str)
    r = client.post("/api/incidents/2026-0001/police", json={"criteria": ["Near a critical site"]})
    assert r.status_code == 200
    assert r.json()["police"]["criteria"] == ["Near a critical site"]
    assert r.json()["timeline"][-1]["text"] == "Police notified (112) · criteria: Near a critical site"

    # 0:35 evidence package
    r = client.get("/api/incidents/2026-0001/evidence")
    assert r.status_code == 200
    ev = r.json()
    p = ev["pilot"]
    assert dist(p["position"], N1) < 1
    assert abs(p["etrsTm35fin"]["n"] - 6674174) <= 2 and abs(p["etrsTm35fin"]["e"] - 379548) <= 2
    assert isinstance(p["etrsTm35fin"]["n"], int)
    assert ev["incident"]["timeline"][-1]["text"] == "Evidence package exported"
    assert ev["exportedBy"] == "Operator · Control room"
    assert ev["samples"] and all(s["t"] for s in ev["samples"])
    assert parse_iso(ev["cerDraft"]["dueBy"]) - parse_iso(ev["incident"]["firstHeardAt"]) == 24 * 3600
    assert {c["code"] for c in ev["checks"] if c["failed"]} >= {"POS", "PHYS", "RSSI"}
    assert [s["node"] for s in ev["sensors"]] == ["N1", "N2", "N3", "N4"]
    assert all(s["packets"] > 0 and s["medianRssiDbm"] is not None for s in ev["sensors"])
    assert ev["site"] == {"name": "Otaniemi substation", "address": "Otakaari 1, 02150 Espoo"}
    exports = [e for e in sim.incident("2026-0001")["timeline"] if e["text"] == "Evidence package exported"]
    assert len(exports) == 1
    client.get("/api/incidents/2026-0001/evidence")
    exports = [e for e in sim.incident("2026-0001")["timeline"] if e["kind"] == "export"]
    assert len(exports) == 2
    assert client.get("/api/incidents/2026-9999/evidence").status_code == 404

    # the operator payload never carries the pilot position
    st = sim.state()
    assert "pilot" not in all_keys(st) and "op_lat" not in str(st)

    # close as police; the guard alert closes too; closing again is refused
    assert client.post("/api/incidents/2026-0001/close", json={"reason": "bogus"}).status_code == 422
    assert client.post("/api/incidents/2026-0001/close",
                       json={"reason": "police", "note": "x" * 201}).status_code == 422
    r = client.post("/api/incidents/2026-0001/close", json={"reason": "police"})
    assert r.status_code == 200
    inc = r.json()
    assert inc["state"] == "closed" and inc["closeReason"] == "police" and inc["closedAt"]
    assert inc["timeline"][-1]["text"] == "Closed: Handled: police notified"
    assert client.post("/api/incidents/2026-0001/close", json={"reason": "police"}).status_code == 409
    assert client.post("/api/incidents/2026-0001/police",
                       json={"criteria": ["Near a critical site"]}).status_code == 409
    gs = sim.hub.guard_state("G1")
    assert gs["alert"]["state"] == "closed" and gs["alert"]["closedAt"]
    assert client.post(f"/api/guard/{aid}/answer", json={"answer": "sees"}).status_code == 409

    # the drone still transmitting does not reopen a new incident (one incident per drone)
    sim.run(10)
    st = sim.state()
    assert [i["id"] for i in st["incidents"]] == ["2026-0001", "2026-0000"]
    assert st["headline"].startswith("No Remote ID broadcasts received at Otaniemi substation. Sensors 4/4")

    # reset: back to the opening state, guard on standby
    assert client.post("/api/demo/reset").json() == {"ok": True}
    assert sim.hub.guard_state("G1")["alert"] is None
    sim.run(2)
    st = sim.state()
    assert [(i["id"], i["state"], i["severity"]) for i in st["incidents"]] == [
        ("2026-0001", "accepted", "amber"), ("2026-0000", "closed", "amber")]


def test_state_rules_before_accept(client_sim):
    sim, client = client_sim
    sim.run(3)
    client.post("/api/demo/scenario", json={"scenario": 1})
    sim.run(2)
    assert sim.incident("2026-0001")["state"] == "new"
    assert client.post("/api/incidents/2026-0001/dispatch", json={"guard": "G1"}).status_code == 409
    assert client.post("/api/incidents/2026-0001/close", json={"reason": "harmless"}).status_code == 409
    assert client.post("/api/incidents/2026-0001/police",
                       json={"criteria": ["Near a critical site"]}).status_code == 409
    assert client.post("/api/demo/scenario", json={"scenario": 7}).status_code == 422
    assert client.post("/api/incidents/2026-0000/close", json={"reason": "harmless"}).status_code == 409


def test_evidence_seed_incident(client_sim):
    sim, client = client_sim
    sim.run(1)
    r = client.get("/api/incidents/2026-0000/evidence")
    assert r.status_code == 200
    ev = r.json()
    assert dist(ev["pilot"]["position"], N1) < 1
    assert ev["pilot"]["etrsTm35fin"] is not None
    assert len(ev["samples"]) >= 30
    assert all(s["measured"] and dist(s["measured"], N1) <= 20 for s in ev["samples"])
    assert all(not c["failed"] for c in ev["checks"])
    assert ev["incident"]["timeline"][-1]["text"] == "Evidence package exported"
    assert "Evidence package exported" in [e["text"] for e in sim.incident("2026-0000")["timeline"]]


def test_guard_websocket_payload(client_sim):
    sim, client = client_sim
    sim.run(3)
    client.post("/api/demo/scenario", json={"scenario": 1})
    sim.run(2)
    client.post("/api/incidents/2026-0001/accept")
    client.post("/api/incidents/2026-0001/dispatch", json={"guard": "G1"})
    with client.websocket_connect("/ws/guard?guard=G1") as ws:
        msg = ws.receive_json()
    assert msg["connected"] is True and msg["alert"]["locationPhrase"] == "Near the south-west fence"
    assert set(msg) == {"connected", "site", "alert", "now"}
    assert not (all_keys(msg) & C.GUARD_FORBIDDEN_KEYS)
    with client.websocket_connect("/ws/operator") as ws:
        st = ws.receive_json()
    assert st["incidents"][0]["id"] == "2026-0001"


def test_accepted_by(client_sim):
    sim, client = client_sim
    sim.run(3)
    st = sim.state()
    assert sim.incident("2026-0001")["acceptedBy"] == "demo_seed"
    assert sim.incident("2026-0000")["acceptedBy"] == "operator"
    client.post("/api/demo/scenario", json={"scenario": 1})
    sim.run(2)
    assert sim.incident("2026-0001")["acceptedBy"] is None
    assert client.post("/api/incidents/2026-0001/accept").json()["acceptedBy"] == "operator"


def test_also_failed_logged_once(client_sim):
    """F7: a check that fails after the escalation line is logged once, and reaches the evidence."""
    sim, client = client_sim
    sim.run(3)
    client.post("/api/demo/scenario", json={"scenario": 1})
    sim.run(2)
    client.post("/api/incidents/2026-0001/accept")
    esc = next(e for e in sim.incident("2026-0001")["timeline"] if e["kind"] == "escalated")
    assert esc["text"] == "Escalated: ID looks fake (POS, PHYS, RSSI)"
    client.post("/api/demo/scenario", json={"scenario": 3})  # MULTI then fires on TESTBENCH0001
    sim.run(20)
    notes = [e["text"] for e in sim.incident("2026-0001")["timeline"] if e["kind"] == "note"]
    assert notes and all(n.startswith("Also failed: ") for n in notes)
    codes = [c for n in notes for c in n.removeprefix("Also failed: ").split(", ")]
    assert "MULTI" in codes and len(codes) == len(set(codes))  # once per check
    assert not {"POS", "PHYS", "RSSI"} & set(codes)  # already named in the escalation line
    sim.run(20)
    assert [e["text"] for e in sim.incident("2026-0001")["timeline"] if e["kind"] == "note"] == notes
    ev = client.get("/api/incidents/2026-0001/evidence").json()
    assert notes[0] in [e["text"] for e in ev["incident"]["timeline"]]
