"""Evidence package (brief 6.2): police package data and the CER initial-notice draft."""
from __future__ import annotations

import statistics
from typing import TYPE_CHECKING

from pyproj import Transformer

from . import contract as C
from .fmt import fmt_date_time, fmt_iso_utc, iso

if TYPE_CHECKING:
    from .hub import Hub, Inc

_TO_ETRS = Transformer.from_crs("EPSG:4326", "EPSG:3067", always_xy=True)
EXPORTED_BY = "Operator · Control room"
CER_DUE_S = 24 * 3600


def to_etrs(lat: float, lon: float) -> dict:
    e, n = _TO_ETRS.transform(lon, lat)
    return {"n": round(n), "e": round(e)}


def build_evidence(hub: "Hub", inc: "Inc", now: float) -> dict:
    model = hub.incident_model(inc, now)
    p = inc.pilot
    if p and (p.get("lat") or p.get("lon")):
        pilot = {
            "position": {"lat": p["lat"], "lon": p["lon"]},
            "altitude_m": p.get("alt"),
            # PARALLAX-QUESTION: odid.h's System line has no operator-location-type field, so the hub
            # can't know take-off vs live; the package says "unknown" rather than guess.
            "location_type": p.get("locationType"),
            "etrs_tm35fin": to_etrs(p["lat"], p["lon"]),
        }
    else:
        pilot = {"position": None, "altitude_m": None, "location_type": None, "etrs_tm35fin": None}

    sensors = []
    for n in hub.nodes:
        s = inc.sensors.get(n["id"])
        if s is None:
            packets, median = 0, None
        elif "median" in s:
            packets, median = s["packets"], s["median"]
        else:
            packets = s["packets"]
            median = round(statistics.median(s["rssi"])) if s["rssi"] else None
        sensors.append({"node": n["id"], "name": n["name"], "simulated": n["simulated"],
                        "packets": packets, "median_rssi_dbm": median})

    checks = hub._checks(inc, inc.closed_at or now, ever=True)
    failed = [c["code"] for c in checks if c["failed"]]
    site = hub.site
    first = inc.first_heard
    heard_nodes = sum(1 for s in sensors if s["packets"] > 0)
    zone = "inside" if model.in_zone else "near"
    detected = (f"{fmt_date_time(first)} ({fmt_iso_utc(first)}): detected automatically by Peregryn's Remote ID "
                f"sensors at {site['name']} ({heard_nodes} of {len(hub.nodes)} nodes heard it).")
    if failed:
        nature = (f"A drone flew {zone} the 300 m protected zone of {site['name']}. Its Remote ID broadcast "
                  f"failed spoofing checks ({', '.join(failed)}), so its identity and position can't be trusted.")
        likely = "Not known. A drone broadcasting a Remote ID that looks fake may be hiding who flies it."
    else:
        nature = (f"A drone flew {zone} the 300 m protected zone of {site['name']}. Its Remote ID broadcast "
                  f"passed every spoofing check.")
        likely = "Not known. The drone identified itself with a valid Remote ID."
    if inc.guard.get("answer"):
        nature += f" Guard on site: {C.GUARD_ANSWER_TEXT[inc.guard['answer']]}."

    pkg = C.EvidencePackage(
        incident=model,
        pilot=pilot,
        samples=[{"t": iso(s["t"]), "claimed": s["claimed"], "measured": s["measured"],
                  "radius_m": s["radiusM"], "gap_m": s["gapM"]} for s in inc.samples],
        exported_at=iso(now),
        exported_by=EXPORTED_BY,
        cer_draft={"detected": detected, "nature": nature, "likely_cause": likely, "due_by": iso(first + CER_DUE_S)},
        sensors=sensors,
        checks=checks,
        site={"name": site["name"], "address": site["address"]},
    )
    return pkg.dump()
