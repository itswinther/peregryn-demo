"""The hub's formatter reproduces contract.ts FORMAT_EXAMPLES (copied verbatim; U+00A0 and U+2212)."""
import pytest

from peregryn_hub import fmt

FORMAT_EXAMPLES = [
    ("fmtDistance", 40, "40\u00a0m"),
    ("fmtDistance", 999.4, "999\u00a0m"),
    ("fmtDistance", 1999.6, "2,0\u00a0km"),
    ("fmtDistance", 12400, "12,4\u00a0km"),
    ("fmtHeight", 1250, "1\u00a0250\u00a0m above take\u2011off"),
    ("fmtSpeed", 254.3, "254,3\u00a0m/s"),
    ("fmtHeading", 90, "090°\u00a0(E)"),
    ("fmtHeading", 315, "315°\u00a0(NW)"),
    ("fmtLatLon", {"lat": 60.18712, "lon": 24.86411}, "60.18712°\u00a0N, 24.86411°\u00a0E"),
    ("fmtDbm", -52, "\u221252\u00a0dBm"),
    ("fmtAge", 18, "0:18"),
    ("fmtAge", 3765, "1:02:45"),
    ("fmtDateTime", "2026-11-19T12:02:31Z", "19.11.2026 14.02.31 EET"),
    ("fmtEtrs", {"n": 6674512, "e": 380233}, "N\u00a06\u00a0674\u00a0512 E\u00a0380\u00a0233"),
]

FNS = {
    "fmtDistance": fmt.fmt_distance,
    "fmtHeight": fmt.fmt_height,
    "fmtSpeed": fmt.fmt_speed,
    "fmtHeading": fmt.fmt_heading,
    "fmtLatLon": fmt.fmt_latlon,
    "fmtDbm": fmt.fmt_dbm,
    "fmtAge": fmt.fmt_age,
    "fmtDateTime": fmt.fmt_date_time,
    "fmtEtrs": fmt.fmt_etrs,
}


@pytest.mark.parametrize("fn,inp,out", FORMAT_EXAMPLES)
def test_format_examples(fn, inp, out):
    assert FNS[fn](inp) == out


def test_vectors_match_contract_file():
    """Guard against the contract's vectors changing without this test following."""
    import json
    import re
    from pathlib import Path

    ts = (Path(__file__).resolve().parents[2] / "web" / "src" / "contract.ts").read_text()
    block = ts[ts.index("FORMAT_EXAMPLES"):]
    outputs = [json.loads('"' + o + '"') for o in re.findall(r'output: "([^"]*)"', block)]
    assert outputs == [o for _, _, o in FORMAT_EXAMPLES]


def test_other_rules():
    assert fmt.fmt_int(-1250) == "−1 250"
    assert fmt.fmt_dec1(-0.04) == "0,0"
    assert fmt.fmt_distance(None) == "—"
    assert fmt.fmt_heading(None) == "—"
    assert fmt.fmt_date_time("2026-07-01T12:00:00Z").endswith("EEST")
    assert fmt.fmt_heard_by([{"node": "N1", "rssiDbm": -52}, {"node": "N2", "rssiDbm": -88}]) == "N1\u00a0\u221252\u00a0dBm · N2\u00a0\u221288"
    assert fmt.fmt_time("2026-11-19T12:02:51.700Z") == "14.02.51"
