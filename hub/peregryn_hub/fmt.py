"""Shared formatting: Python port of web/src/contract.ts section 5.

Every sentence the hub builds goes through these functions, so the UI and the hub never format the
same value two ways. Tested against the contract's FORMAT_EXAMPLES in tests/test_format.py.
"""
from __future__ import annotations

import math
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

NBSP = " "
MINUS = "−"
DASH = "—"
NBHY = "\u2011"  # non-breaking hyphen in "take‑off" (findings report 1, F10)
HEL = ZoneInfo("Europe/Helsinki")


def js_round(x: float) -> int:
    """Math.round semantics (half rounds toward +infinity), unlike Python's banker's rounding."""
    return int(math.floor(x + 0.5))


def _to_fixed(x: float, digits: int) -> str:
    """Number.prototype.toFixed for non-negative x (round half up on the decimal value)."""
    from decimal import ROUND_HALF_UP, Decimal

    q = Decimal(1).scaleb(-digits)
    return str(Decimal(repr(float(x))).quantize(q, rounding=ROUND_HALF_UP))


def fmt_int(n: float) -> str:
    r = js_round(n)
    s = f"{abs(r):,}".replace(",", NBSP)
    return (MINUS if r < 0 else "") + s


def fmt_dec1(n: float) -> str:
    s = _to_fixed(abs(n), 1).replace(".", ",")
    neg = n < 0 and float(s.replace(",", ".")) != 0
    return (MINUS if neg else "") + s


def fmt_distance(m: float | None) -> str:
    if m is None:
        return DASH
    if js_round(m) < 1000:
        return f"{fmt_int(m)}{NBSP}m"
    return f"{fmt_dec1(m / 1000)}{NBSP}km"


def fmt_height(m: float | None, ref: str | None = "takeoff") -> str:
    if m is None:
        return DASH
    return f"{fmt_int(m)}{NBSP}m above {'ground' if ref == 'ground' else 'take' + NBHY + 'off'}"


def fmt_speed(ms: float | None) -> str:
    if ms is None:
        return DASH
    return f"{fmt_dec1(ms)}{NBSP}m/s"


SECTOR_ABBR = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
SECTOR_WORD = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]


def sector_index(deg: float) -> int:
    return js_round((((deg % 360) + 360) % 360) / 45) % 8


def sector_abbr(deg: float) -> str:
    return SECTOR_ABBR[sector_index(deg)]


def sector_word(deg: float) -> str:
    return SECTOR_WORD[sector_index(deg)]


def fmt_heading(deg: float | None) -> str:
    if deg is None:
        return DASH
    d = js_round(((deg % 360) + 360) % 360) % 360
    return f"{d:03d}°{NBSP}({sector_abbr(d)})"


def fmt_latlon(p: dict | None, radius_m: float | None = None, digits: int = 5) -> str:
    if not p:
        return DASH
    lat = f"{_to_fixed(abs(p['lat']), digits)}°{NBSP}{'N' if p['lat'] >= 0 else 'S'}"
    lon = f"{_to_fixed(abs(p['lon']), digits)}°{NBSP}{'E' if p['lon'] >= 0 else 'W'}"
    r = f"{NBSP}±{fmt_int(radius_m)}{NBSP}m" if radius_m is not None else ""
    return f"{lat}, {lon}{r}"


def fmt_dbm(dbm: float) -> str:
    return f"{fmt_int(dbm)}{NBSP}dBm"


def fmt_heard_by(lst: list[dict]) -> str:
    if not lst:
        return DASH
    return " · ".join(
        f"{h['node']}{NBSP}{fmt_dbm(h['rssiDbm'])}" if i == 0 else f"{h['node']}{NBSP}{fmt_int(h['rssiDbm'])}"
        for i, h in enumerate(lst)
    )


def fmt_age(seconds: float) -> str:
    s = max(0, math.floor(seconds))
    h, m, ss = s // 3600, (s % 3600) // 60, s % 60
    return f"{h}:{m:02d}:{ss:02d}" if h > 0 else f"{m}:{ss:02d}"


# ── times ───────────────────────────────────────────────────────────────────


def iso(t: float) -> str:
    """Epoch seconds → ISO 8601 UTC with milliseconds and Z (the contract's time format)."""
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def parse_iso(s: str) -> float:
    return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def _hel(t: float | str) -> datetime:
    if isinstance(t, str):
        t = parse_iso(t)
    return datetime.fromtimestamp(math.floor(t), timezone.utc).astimezone(HEL)


def _zone(d: datetime) -> str:
    return "EEST" if d.utcoffset().total_seconds() == 3 * 3600 else "EET"


def fmt_date_time(t: float | str) -> str:
    d = _hel(t)
    return f"{d:%d.%m.%Y %H.%M.%S} {_zone(d)}"


def fmt_date_time_hm(t: float | str) -> str:
    d = _hel(t)
    return f"{d:%d.%m.%Y %H.%M} {_zone(d)}"


def fmt_time(t: float | str) -> str:
    return f"{_hel(t):%H.%M.%S}"


def fmt_time_hm(t: float | str) -> str:
    return f"{_hel(t):%H.%M}"


def fmt_date(t: float | str) -> str:
    return f"{_hel(t):%d.%m.%Y}"


def hel_date(t: float) -> str:
    return fmt_date(t)


def fmt_iso_utc(t: float | str) -> str:
    if isinstance(t, str):
        t = parse_iso(t)
    return datetime.fromtimestamp(math.floor(t), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def fmt_etrs(c: dict | None) -> str:
    if not c:
        return DASH
    return f"N{NBSP}{fmt_int(c['n'])} E{NBSP}{fmt_int(c['e'])}"


def capitalise(s: str) -> str:
    return s[:1].upper() + s[1:]


def lower_first(s: str) -> str:
    return s[:1].lower() + s[1:]
