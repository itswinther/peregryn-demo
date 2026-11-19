import type { LatLon } from "../contract";

// Local planar maths around the site (distances under ~20 km; error well under 1 %).
const R = 6371008.8;
const RAD = Math.PI / 180;

export function toLocal(origin: LatLon, p: LatLon): { x: number; y: number } {
  const y = (p.lat - origin.lat) * RAD * R;
  const x = (p.lon - origin.lon) * RAD * R * Math.cos(((p.lat + origin.lat) / 2) * RAD);
  return { x, y };
}

export function offsetM(p: LatLon, northM: number, eastM: number): LatLon {
  const lat = p.lat + northM / (R * RAD);
  const lon = p.lon + eastM / (R * RAD * Math.cos(lat * RAD));
  return { lat, lon };
}

export function distM(a: LatLon, b: LatLon): number {
  const { x, y } = toLocal(a, b);
  return Math.hypot(x, y);
}

/** Bearing from a to b in degrees, 0 = north, clockwise. */
export function bearingDeg(a: LatLon, b: LatLon): number {
  const { x, y } = toLocal(a, b);
  return ((Math.atan2(x, y) / RAD) % 360 + 360) % 360;
}

function inPolygon(pt: { x: number; y: number }, poly: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Distance from p to the polygon edge in metres; 0 inside. */
export function distToPolygonM(p: LatLon, polygon: readonly LatLon[]): number {
  const o = polygon[0];
  const pt = toLocal(o, p);
  const poly = polygon.map((q) => toLocal(o, q));
  if (inPolygon(pt, poly)) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy)));
  }
  return best;
}
