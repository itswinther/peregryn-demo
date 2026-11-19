"""Every sentence the hub sends: check sentences and rules (brief 6.1 Checks), headlines and the
assessment (contract section 4), level reasons, timeline texts and the guard location phrase (6.4).
All numbers go through fmt.py, the port of the contract's formatting functions.
"""
from __future__ import annotations

import math

from .contract import CHECK_ORDER, CLOSE_REASON_LABEL, GUARD_ANSWER_TEXT
from .fmt import NBSP, capitalise, fmt_dec1, fmt_distance, fmt_int, js_round, lower_first, sector_word

# ── checks ──────────────────────────────────────────────────────────────────

RULES = {
    "POS": "Fails when the claimed position is more than 150 m (or 2.5 × the uncertainty) from the measured one.",
    "PHYS": "Fails when the drone jumps or reports a speed above 100 m/s, or climbs or descends faster than 50 m/s.",
    "RSSI": "Fails when the signal is more than 10 dB stronger than any drone could produce at the claimed distance. Not checked under 100 m.",
    "MULTI": "Fails when one transmitter sends 3 or more different drone IDs within 60 s.",
    "BURST": "Fails when 5 or more new drones appear within 10 s.",
    "OPDIST": "Fails when the pilot is more than 10 km from the drone.",
}

PASSED = {
    "PHYS": "Speed and climb are physically possible.",
    "MULTI": "One ID per transmitter.",
    "BURST": "No burst of new drones.",
    "OPDIST": "Pilot within radio range of the drone.",
}

# PARALLAX-QUESTION: the brief has no sentence for a check that can't run yet (no claimed position, or
# fewer than 3 nodes so nothing is measured). These two "Not checked" sentences are the smallest
# wording that stays honest (principle 3); the check counts as passed.
NOT_CHECKED_NO_CLAIM = "Not checked: no claimed position received yet."
NOT_CHECKED_NO_MEASURE = f"Not checked: our sensors can't measure the position (fewer than 3{NBSP}nodes hear it)."


def pos_failed_sentence(d: dict) -> str:
    return (f"It claims to be {fmt_distance(d['gap'])} {sector_word(d['bearing'])} of where our sensors "
            f"measure it ({d['nodes']}{NBSP}nodes, ±{fmt_int(d['radius'])}{NBSP}m).")


def pos_verdict(d: dict) -> str:
    """Hero wording for the red headline (contract section 4)."""
    # Orchestrator decision (build log): closer to the node than the smallest uncertainty radius (15 m),
    # "0 m from node N1" reads as a glitch; say "at node N1" instead.
    where = (f"at node {d['nearest']}" if d['nearest_d'] < 15
             else f"{fmt_distance(d['nearest_d'])} from node {d['nearest']}")
    return (f"it claims to be {fmt_distance(d['gap'])} {sector_word(d['bearing'])}, but our sensors measure it "
            f"{where}")


def failed_sentence(code: str, d: dict) -> str:
    if code == "POS":
        return pos_failed_sentence(d)
    if code == "PHYS":
        kind = d.get("kind")
        if kind == "jump":
            return (f"It jumped {fmt_distance(d['d'])} in {fmt_dec1(d['dt'])}{NBSP}s ({fmt_int(d['v'])}{NBSP}m/s); "
                    f"no drone flies that fast.")
        if kind == "speed":
            return f"It reports {fmt_int(d['v'])}{NBSP}m/s."
        if kind == "vspeed":
            # PARALLAX-QUESTION: brief has one "It reports {v} m/s." template; vertical speed says so.
            return f"It reports {fmt_int(d['v'])}{NBSP}m/s vertical."
        # kind == "climb"
        # PARALLAX-QUESTION: brief has no template for an altitude jump; follows the jump sentence.
        return (f"It changed altitude {fmt_distance(d['d'])} in {fmt_dec1(d['dt'])}{NBSP}s ({fmt_int(d['v'])}{NBSP}m/s); "
                f"no drone climbs that fast.")
    if code == "RSSI":
        return (f"Signal {fmt_int(d['rssi'])}{NBSP}dBm is too strong for {fmt_distance(d['d'])} away "
                f"(expected below {fmt_int(d['limit'])}{NBSP}dBm).")
    if code == "MULTI":
        return f"One transmitter sent {d['n']}{NBSP}different drone IDs in 60{NBSP}s."
    if code == "BURST":
        return f"{d['n']}{NBSP}new drones appeared within 10{NBSP}s."
    if code == "OPDIST":
        return f"The pilot is {fmt_distance(d['d'])} from the drone."
    raise ValueError(code)


def verdict(code: str, d: dict, sentence: str) -> str:
    if code == "POS":
        return pos_verdict(d)
    return lower_first(sentence).rstrip(".")


def passed_sentence(code: str, *, claimed: bool, measured: bool, gap: float | None,
                    claimed_to_n1: float | None) -> str:
    if code == "POS":
        if not claimed:
            return NOT_CHECKED_NO_CLAIM
        if not measured or gap is None:
            return NOT_CHECKED_NO_MEASURE
        return f"Claimed and measured positions agree within {fmt_distance(gap)}."
    if code == "RSSI":
        if claimed_to_n1 is None:
            return NOT_CHECKED_NO_CLAIM
        if claimed_to_n1 < 100:
            return "Too close to judge by signal strength."
        return "Signal strength fits the claimed distance."
    return PASSED[code]


def order_checks(checks: list[dict]) -> list[dict]:
    return sorted(checks, key=lambda c: (not c["failed"], CHECK_ORDER.index(c["code"])))


# ── headline, assessment, level ─────────────────────────────────────────────


def zone_words(in_zone: bool) -> str:
    return "in protected zone" if in_zone else "near the protected zone"


def headline_red(in_zone: bool, verdict_text: str) -> str:
    return f"Drone {zone_words(in_zone)}. ID looks fake: {verdict_text}."


def headline_amber(in_zone: bool, uas_id: str, height: str | None, distance_to_site: float | None) -> str:
    parts = [uas_id]
    if height is not None:
        parts.append(height)
    if distance_to_site is not None:
        parts.append("over the site" if js_round(distance_to_site) == 0 else f"{fmt_distance(distance_to_site)} from the site")
    return f"Drone {zone_words(in_zone)}. ID valid: {', '.join(parts)}."


def headline_none(site_name: str, receiving: int, total: int) -> str:
    return f"No Remote ID broadcasts received at {site_name}. Sensors {receiving}/{total} receiving."


def assessment_red(verdict_text: str) -> str:
    return capitalise(verdict_text) + "."


def assessment_amber(gap: float | None, level_reason: str) -> str:
    if gap is not None:
        return f"Remote ID and our measurement agree within {fmt_distance(gap)}."
    return level_reason.rstrip(".") + "."


def level_reason(n: int, measured: bool, decoded: bool) -> str:
    if not decoded:
        # PARALLAX-QUESTION: brief gives reasons only by node count; an undecoded transmitter says why.
        return f"No Remote ID decoded yet; heard by {n}{NBSP}node{'s' if n != 1 else ''}"
    nodes = f"Heard by {n}{NBSP}node{'s' if n != 1 else ''}"
    return f"{nodes}: position measured" if measured else f"{nodes}: position can't be measured"


# ── timeline ────────────────────────────────────────────────────────────────

T_RECEIVED = "Received"
T_ACCEPTED = "Accepted by Operator"
T_ACCEPTED_SEED = "Accepted by Operator (demo seed)"
T_DISPATCHED = "Guard dispatched"
T_EXPORTED = "Evidence package exported"
T_LOST = "Lost contact"


def t_escalated(codes: list[str]) -> str:
    return f"Escalated: ID looks fake ({', '.join(codes)})"


def t_also_failed(codes: list[str]) -> str:
    return f"Also failed: {', '.join(codes)}"


def t_guard(answer: str) -> str:
    return f"Guard: {GUARD_ANSWER_TEXT[answer]}"


def t_police(criteria: list[str]) -> str:
    return f"Police notified (112) · criteria: {', '.join(criteria)}"


def t_closed(reason: str) -> str:
    return f"Closed: {CLOSE_REASON_LABEL[reason]}"


# ── guard location phrase (6.4) ─────────────────────────────────────────────


def round_to(x: float, step: float) -> float:
    return js_round(x / step) * step


def guard_radius(uncertainty_m: float | None) -> float:
    u = uncertainty_m or 0.0
    return float(max(100, math.ceil(u / 50.0) * 50))


def location_phrase(e: float, n: float, inside: bool, edge_m: float, bearing: float) -> str:
    sector = sector_word(bearing)
    if edge_m <= 150:
        return f"Near the {sector} fence"
    if inside:
        return "Inside the site"
    return f"{fmt_int(round_to(edge_m, 50))}{NBSP}m {sector} of the site"
