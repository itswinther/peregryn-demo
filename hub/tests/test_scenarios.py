"""Simulator scenarios 0–3 (rid_testbench.ino port), node faults and Remote ID unknown codes."""
import json
import re

from peregryn_hub import odid
from peregryn_hub.geo import dist
from peregryn_hub.sim import BLE_LEGACY_MAC

from .conftest import Sim

N1 = {"lat": 60.1866, "lon": 24.828}


def failed_codes(inc):
    return {c["code"] for c in inc["checks"] if c["failed"]}


def test_scenario0_five_minutes_amber_all_passed(sim):
    for _ in range(60):  # 5 min, checked every 5 s
        sim.run(5)
        st = sim.state()
        live = [i for i in st["incidents"] if i["state"] != "closed"]
        assert [i["id"] for i in live] == ["2026-0001"]
        inc = live[0]
        assert inc["severity"] == "amber", inc["checks"]
        assert not failed_codes(inc)
        assert inc["level"] == "confirmed"
        assert inc["measured"] and dist(inc["measured"]["position"], N1) <= 40
        assert inc["assessment"].startswith("Remote ID and our measurement agree within ")
    assert not any(e["kind"] == "escalated" for e in inc["timeline"])
    assert len(sim.hub.incidents) == 2


def test_scenario1_teleport_checks_fire(sim):
    sim.run(3)
    sim.hub.set_scenario(1)
    sim.run(10)
    inc = sim.incident("2026-0001")
    assert {"POS", "PHYS", "RSSI"} <= failed_codes(inc)
    assert not {"MULTI", "BURST", "OPDIST"} & failed_codes(inc)
    phys = next(c for c in inc["checks"] if c["code"] == "PHYS")
    assert re.match(r"^It jumped 2,0 km in \d,\d s \(\d[\d ]* m/s\); no drone flies that fast\.$", phys["sentence"])
    rssi = next(c for c in inc["checks"] if c["code"] == "RSSI")
    assert re.match(r"^Signal −(4[7-9]|5[0-3]) dBm is too strong for 2,0 km away \(expected below −76 dBm\)\.$",
                    rssi["sentence"]), rssi["sentence"]
    pos = next(c for c in inc["checks"] if c["code"] == "POS")
    assert re.match(r"^It claims to be 2,0 km east of where our sensors measure it \(4 nodes, ±15 m\)\.$",
                    pos["sentence"]), pos["sentence"]
    # back to normal: red holds for 60 s after the last failure, then amber without a new escalation
    sim.hub.set_scenario(0)
    sim.run(30)
    assert sim.incident("2026-0001")["severity"] == "red"
    sim.run(35)
    inc = sim.incident("2026-0001")
    assert inc["severity"] == "amber" and inc["state"] == "new"


def test_scenario2_far_rssi(sim):
    sim.run(3)
    sim.hub.set_scenario(2)
    sim.run(8)
    inc = sim.incident("2026-0001")
    assert "RSSI" in failed_codes(inc) and "POS" in failed_codes(inc)
    assert inc["severity"] == "red" and inc["state"] == "new" and inc["escalated"]
    assert 4500 < inc["gapM"] < 5500
    assert inc["inZone"] is True  # measured position is at N1
    assert inc["claimedDistanceToSiteM"] > 4000 and inc["measuredDistanceToSiteM"] < 5


def test_scenario3_swarm_eight_incidents(sim):
    sim.run(5)
    sim.hub.set_scenario(3)
    sim.run(30)
    st = sim.state()
    swarm = [i for i in st["incidents"] if i["uasId"].startswith("TESTSWARM")]
    assert sorted(i["uasId"] for i in swarm) == [f"TESTSWARM{k:02d}" for k in range(1, 9)]
    assert len(st["incidents"]) == 10  # 8 swarm + 2026-0001 + seed 2026-0000
    for i in swarm:
        assert i["severity"] == "red" and i["state"] == "new"
        assert {"MULTI", "BURST"} <= failed_codes(i)
    multi = next(c for c in swarm[0]["checks"] if c["code"] == "MULTI")
    assert re.match(r"^One transmitter sent \d+ different drone IDs in 60 s\.$", multi["sentence"])
    burst = next(c for c in swarm[0]["checks"] if c["code"] == "BURST")
    assert re.match(r"^\d+ new drones appeared within 10 s\.$", burst["sentence"])
    # no mac: placeholders, and repeated packets never add incidents
    assert not any(i["uasId"].startswith("mac:") for i in st["incidents"])
    sim.run(60)
    assert len(sim.state()["incidents"]) == 10
    # swarm rows sort before the accepted incident (unaccepted first, red first, oldest first)
    assert sim.state()["incidents"][0]["uasId"].startswith("TESTSWARM")


def test_node_stop_no_data_after_15s(sim):
    sim.run(5)
    sim.hub.set_node("N3", True)
    assert sim.state()["demo"]["stoppedNodes"] == ["N3"]
    sim.run(14)
    assert next(n for n in sim.state()["nodes"] if n["id"] == "N3")["receiving"] is True
    sim.run(2)
    st = sim.state()
    nodes = {n["id"]: n for n in st["nodes"]}
    assert nodes["N3"]["receiving"] is False
    assert all(nodes[k]["receiving"] for k in ("N1", "N2", "N4"))
    inc = sim.incident("2026-0001")
    assert inc["severity"] == "amber" and inc["state"] == "accepted"  # a node fault is not an alarm
    assert inc["levelReason"] == "Heard by 3\u00a0nodes: position measured"
    assert [h["node"] for h in inc["heardBy"]] == ["N1", "N2", "N4"]
    sim.hub.set_node("N3", False)
    sim.run(1)
    assert next(n for n in sim.state()["nodes"] if n["id"] == "N3")["receiving"] is True
    # N1 is real: can't be stopped; unknown nodes are refused
    import pytest

    from peregryn_hub.hub import HubError
    with pytest.raises(HubError) as e:
        sim.hub.set_node("N1", True)
    assert e.value.status == 422
    with pytest.raises(HubError) as e:
        sim.hub.set_node("N9", True)
    assert e.value.status == 404


def test_lost_contact_and_stale(sim):
    sim.run(3)
    sim.hub.set_scenario(3)  # TESTBENCH0001 stops transmitting
    sim.run(65)
    inc = sim.incident("2026-0001")
    assert inc["timeline"][-1]["text"] == "Lost contact"
    assert inc["state"] != "closed"


def test_reset_restores_cold_open(sim):
    sim.run(3)
    sim.hub.set_scenario(3)
    sim.hub.set_node("N3", True)
    sim.run(10)
    sim.hub.reset(sim.clock.t)
    sim.run(2)
    st = sim.state()
    assert [(i["id"], i["state"]) for i in st["incidents"]] == [("2026-0001", "accepted"), ("2026-0000", "closed")]
    assert st["scenario"] == 0 and st["demo"]["stoppedNodes"] == []


def test_simulated_lines_are_odid_format():
    from peregryn_hub.sim import TestBench
    import random

    tb = TestBench(60.1866, 24.828, random.Random(7), "02:7E:57:BE:4C:01")
    lines = [l for _, l in tb.run_until(2.0)]
    kinds = [json.loads(l)["msg"] for l in lines]
    assert set(kinds) == {"basic_id", "location", "system", "operator_id", "self_id", "status"}
    loc = next(l for l in lines if '"msg":"location"' in l)
    assert re.match(
        r'^\{"src":"(ble|wifi)","mac":"[0-9A-F:]{17}","rssi":-\d+,"msg":"location","status":2,'
        r'"lat":\d+\.\d{7},"lon":\d+\.\d{7},"alt_baro":\d+\.\d,"alt_geo":\d+\.\d,"height":20\.0,'
        r'"speed":5\.00,"vspeed":0\.0,"dir":\d+\}$', loc), loc
    assert lines[0] == ('{"src":"ble","mac":"C0:DE:00:00:00:01","rssi":%d,"msg":"basic_id","id_type":1,'
                        '"ua_type":2,"id":"TESTBENCH0001"}' % json.loads(lines[0])["rssi"])
    assert '{"src":"ble","mac":"C0:DE:00:00:00:01","rssi":' in lines[0]
    assert any(l == '{"src":"wifi","msg":"status","seen":4,"channel":6}' for l in lines)
    sid = next(l for l in lines if '"self_id"' in l)
    assert sid.endswith('"msg":"self_id","text":"TEST BENCH NOT A DRONE"}')
    # every N1 rssi within −50 ± 3
    assert all(-53 <= json.loads(l)["rssi"] <= -47 for l in lines if '"rssi"' in l)


def test_simulator_is_deterministic():
    a, b = Sim(), Sim()
    a.run(20)
    b.run(20)
    sa, sb = a.state(), b.state()
    assert sa["incidents"][0]["claimed"] == sb["incidents"][0]["claimed"]
    assert sa["incidents"][0]["heardBy"] == sb["incidents"][0]["heardBy"]


def test_unknown_codes_never_reach_payload():
    s = Sim(sim=False, seed_path=None)
    hub, t = s.hub, s.clock.t
    mac = "AA:BB:CC:00:00:01"
    head = '{"src":"wifi","mac":"%s","rssi":-60,' % mac
    lines = [
        head + '"msg":"basic_id","id_type":1,"ua_type":0,"id":"UNKNOWN01"}',
        head + '"msg":"location","status":0,"lat":0.0000000,"lon":0.0000000,"alt_baro":-1000.0,'
               '"alt_geo":-1000.0,"height":-1000.0,"speed":254.25,"vspeed":63.0,"dir":361}',
        head + '"msg":"system","op_lat":0.0000000,"op_lon":0.0000000,"op_alt":-1000.0}',
    ]
    for k, line in enumerate(lines):
        hub.push_line("N1", line, t + 0.1 * k)
    s.run(1)
    inc = s.state()["incidents"][0]
    c = inc["claimed"]
    assert c["position"] is None and c["heightM"] is None and c["speedMs"] is None
    assert c["headingDeg"] is None and c["status"] is None and c["track"] == []
    assert inc["uaType"] is None and not failed_codes(inc)
    # a position fix with unknown height/speed/direction
    hub.push_line("N1", head + '"msg":"location","status":2,"lat":60.1867000,"lon":24.8282000,"alt_baro":-1000.0,'
                  '"alt_geo":-1000.0,"height":-1000.0,"speed":254.25,"vspeed":63.0,"dir":361}', s.clock.t)
    s.run(1)
    inc = s.state()["incidents"][0]
    c = inc["claimed"]
    assert c["position"] == {"lat": 60.1867, "lon": 24.8282}
    assert c["heightM"] is None and c["speedMs"] is None and c["headingDeg"] is None
    assert all(p["position"]["lat"] != 0 for p in c["track"])
    assert "PHYS" not in failed_codes(inc)
    assert "−1000" not in inc["headline"] and "-1000" not in json.dumps(inc)
    assert not re.search(r"\b(361|254\.25|255)\b", json.dumps(inc["claimed"]))
    ev = hub.evidence(inc["id"])
    assert ev["pilot"]["position"] is None and ev["pilot"]["etrsTm35fin"] is None
    # an undecoded transmitter: incident under its address after 3 s, renamed when Basic ID arrives
    mac2 = "AA:BB:CC:00:00:02"
    h2 = '{"src":"ble","mac":"%s","rssi":-70,' % mac2
    hub.push_line("N1", h2 + '"msg":"location","status":2,"lat":60.1868000,"lon":24.8290000,"alt_baro":40.0,'
                  '"alt_geo":40.0,"height":20.0,"speed":3.00,"vspeed":0.0,"dir":90}', s.clock.t)
    s.run(1)
    assert not any(i["uasId"].startswith("mac:") for i in s.state()["incidents"])
    for _ in range(4):
        hub.push_line("N1", h2 + '"msg":"location","status":2,"lat":60.1868000,"lon":24.8290000,"alt_baro":40.0,'
                      '"alt_geo":40.0,"height":20.0,"speed":3.00,"vspeed":0.0,"dir":90}', s.clock.t)
        s.run(1)
    mac_inc = next(i for i in s.state()["incidents"] if i["uasId"] == "mac:" + mac2)
    assert mac_inc["level"] == "possible"
    hub.push_line("N1", h2 + '"msg":"basic_id","id_type":1,"ua_type":2,"id":"LATEID01"}', s.clock.t)
    s.run(1)
    ids = [i["uasId"] for i in s.state()["incidents"]]
    assert "LATEID01" in ids and "mac:" + mac2 not in ids
    assert next(i for i in s.state()["incidents"] if i["uasId"] == "LATEID01")["id"] == mac_inc["id"]


def test_ble_mac_constant():
    assert BLE_LEGACY_MAC == "C0:DE:00:00:00:01"
    assert odid.parse_line("Test bench running.") is None
    assert odid.parse_line("{bad json") is None
