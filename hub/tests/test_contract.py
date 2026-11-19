"""contract.py field names equal contract.ts interface fields (JSON names), so the UI reads what we send."""
import re
from pathlib import Path

import pytest

from peregryn_hub import contract as C

TS = (Path(__file__).resolve().parents[2] / "web" / "src" / "contract.ts").read_text()


def ts_fields(name: str) -> set[str]:
    m = re.search(r"export interface " + name + r" \{\n(.*?)\n\}", TS, re.S)
    assert m, name
    fields = set()
    depth = 0
    for line in m.group(1).splitlines():
        s = line.strip()
        if depth == 0:
            f = re.match(r"(\w+)\??:", s)
            if f:
                fields.add(f.group(1))
        depth += s.count("{") - s.count("}")
    return fields


def model_fields(model) -> set[str]:
    return {f.alias or n for n, f in model.model_fields.items()}


PAIRS = [
    ("Node", C.Node), ("Check", C.Check), ("Claimed", C.Claimed), ("Measured", C.Measured),
    ("TimelineEntry", C.TimelineEntry), ("Incident", C.Incident), ("OperatorState", C.OperatorState),
    ("GuardAlert", C.GuardAlert), ("GuardState", C.GuardState), ("EvidencePackage", C.EvidencePackage),
    ("DispatchRequest", C.DispatchRequest), ("PoliceRequest", C.PoliceRequest), ("CloseRequest", C.CloseRequest),
    ("GuardAnswerRequest", C.GuardAnswerRequest), ("ScenarioRequest", C.ScenarioRequest),
    ("DemoNodeRequest", C.DemoNodeRequest),
]


@pytest.mark.parametrize("name,model", PAIRS)
def test_fields_match(name, model):
    assert model_fields(model) == ts_fields(name)


def test_nested_names():
    assert model_fields(C.Pilot) == {"position", "altitudeM", "locationType", "etrsTm35fin"}
    assert model_fields(C.CerDraft) == {"detected", "nature", "likelyCause", "dueBy"}
    assert model_fields(C.SensorRow) == {"node", "name", "simulated", "packets", "medianRssiDbm"}
    assert model_fields(C.Sample) == {"t", "claimed", "measured", "radiusM", "gapM"}
    assert model_fields(C.GuardInfo) == {"dispatchedAt", "answer", "answeredAt"}
    assert model_fields(C.PoliceRecord) == {"notifiedAt", "criteria"}
    assert model_fields(C.SiteInfo) == {"name", "address", "centre", "polygon", "zoneRadiusM"}
    assert model_fields(C.DemoInfo) == {"stoppedNodes"}


def test_site_json_matches_contract():
    import json

    site = json.loads((Path(__file__).resolve().parents[1] / "site.json").read_text())
    for key in ("name", "label", "mapLabel", "address"):
        assert f'{key}: "{site[key]}"' in TS
    assert f"lat: {site['centre']['lat']}, lon: {site['centre']['lon']}" in TS
    for p in site["polygon"]:
        assert f"{{ lat: {p['lat']}, lon: {p['lon']} }}" in TS
    for n in site["nodes"]:
        assert (f'{{ id: "{n["id"]}", name: "{n["name"]}", position: {{ lat: {n["position"]["lat"]}, '
                f'lon: {n["position"]["lon"]} }}, simulated: {str(n["simulated"]).lower()} }}') in TS
    assert f"zoneRadiusM: {site['zoneRadiusM']}," in TS
    assert f"benchOffsetEastM: {site['benchOffsetEastM']}," in TS
