"""Geometry helpers: haversine, bearings, a local east/north projection around the site centre."""
from __future__ import annotations

import math

R_EARTH = 6371000.0
M_PER_DEG = 111320.0  # same constant as the test bench's movePoint()


def distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in metres (haversine), as rid_monitor.py."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R_EARTH * math.asin(math.sqrt(min(1.0, a)))


def dist(a: dict, b: dict) -> float:
    return distance_m(a["lat"], a["lon"], b["lat"], b["lon"])


def bearing_deg(a: dict, b: dict) -> float:
    """Initial bearing from a to b, degrees clockwise from north."""
    p1, p2 = math.radians(a["lat"]), math.radians(b["lat"])
    dl = math.radians(b["lon"] - a["lon"])
    x = math.sin(dl) * math.cos(p2)
    y = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def move_point(lat: float, lon: float, north: float, east: float) -> tuple[float, float]:
    """Port of the test bench's movePoint()."""
    return lat + north / M_PER_DEG, lon + east / (M_PER_DEG * math.cos(math.radians(lat)))


class LocalFrame:
    """Equirectangular east/north metres around an origin (good to well under 1 m over a few km)."""

    def __init__(self, origin: dict):
        self.lat0 = origin["lat"]
        self.lon0 = origin["lon"]
        self.kx = M_PER_DEG * math.cos(math.radians(self.lat0))

    def to_en(self, p: dict) -> tuple[float, float]:
        return (p["lon"] - self.lon0) * self.kx, (p["lat"] - self.lat0) * M_PER_DEG

    def to_ll(self, e: float, n: float) -> dict:
        return {"lat": self.lat0 + n / M_PER_DEG, "lon": self.lon0 + e / self.kx}


def point_in_polygon(x: float, y: float, poly: list[tuple[float, float]]) -> bool:
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def dist_to_segment(px, py, ax, ay, bx, by) -> float:
    dx, dy = bx - ax, by - ay
    l2 = dx * dx + dy * dy
    t = 0.0 if l2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / l2))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def dist_to_edge(x: float, y: float, poly: list[tuple[float, float]]) -> float:
    return min(dist_to_segment(x, y, *poly[i], *poly[(i + 1) % len(poly)]) for i in range(len(poly)))
