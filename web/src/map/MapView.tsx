import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { Circle, CircleMarker, ImageOverlay, MapContainer, Marker, Polygon, Polyline, TileLayer, ZoomControl } from "react-leaflet";
import { ArrowRight } from "lucide-react";
import type { Incident, LatLon, Node, OperatorState } from "../contract";
import { SITE_CONFIG, STALE_AFTER_S, fmtDistance, sectorAbbr } from "../contract";
import { COLOR, SEVERITY_COLOUR } from "../tokens";
import { bearingDeg, distM, offsetM } from "../lib/geo";
import { isStale, trackRuns } from "../lib/incidents";
import { droneSvg, esc } from "./glyphs";
import { IC } from "../operator/common";

const ll = (p: LatLon): L.LatLngTuple => [p.lat, p.lon];

type Site = OperatorState["site"];

/** Plain-text attribution prefix (no flag icon: colour outside the palette). Call from a MapContainer ref. */
export function plainPrefix(map: L.Map | null): void {
  map?.attributionControl?.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
}

export function zoneBounds(site: { centre: LatLon; zoneRadiusM: number }): L.LatLngBounds {
  const r = site.zoneRadiusM;
  return L.latLngBounds([ll(offsetM(site.centre, -r, -r)), ll(offsetM(site.centre, r, r))]);
}

/** Basemap with the 5 s offline fallback (section 9): if no tile has loaded 5 s after start or after an error,
 *  the pre-rendered image takes over as an ImageOverlay. */
export function BaseMap({ url }: { url: string }) {
  const [offline, setOffline] = useState(false);
  const lastLoad = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const arm = useCallback(() => {
    if (timer.current !== undefined) return;
    const armedAt = performance.now();
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (lastLoad.current < armedAt) setOffline(true);
    }, 5000);
  }, []);
  useEffect(() => {
    arm();
    return () => window.clearTimeout(timer.current);
  }, [arm]);
  return (
    <>
      <TileLayer
        url={url}
        attribution={SITE_CONFIG.basemap.attribution}
        maxNativeZoom={SITE_CONFIG.basemap.maxNativeZoom}
        maxZoom={SITE_CONFIG.basemap.maxZoom}
        eventHandlers={{
          tileload: () => {
            lastLoad.current = performance.now();
          },
          tileerror: arm,
        }}
      />
      {offline && (
        <ImageOverlay url={SITE_CONFIG.offlineImage.url} bounds={SITE_CONFIG.offlineImage.bounds} interactive={false} />
      )}
    </>
  );
}

export function SiteLayers({ site, labels = true }: { site: Site; labels?: boolean }) {
  const top = offsetM(site.centre, site.zoneRadiusM, 0);
  const north = Math.max(...site.polygon.map((p) => p.lat));
  const zoneLabel = useMemo(
    () => L.divIcon({ className: "mk-text", html: `<span class="mk-label mk-label-above t-small">Protected zone ${site.zoneRadiusM} m</span>`, iconSize: [0, 0] }),
    [site.zoneRadiusM],
  );
  const siteLabel = useMemo(
    () => L.divIcon({ className: "mk-text", html: `<span class="mk-label mk-label-above t-small">${esc(SITE_CONFIG.mapLabel)}</span>`, iconSize: [0, 0] }),
    [],
  );
  return (
    <>
      <Circle
        center={ll(site.centre)}
        radius={site.zoneRadiusM}
        interactive={false}
        pathOptions={{ color: COLOR.zone, weight: 1.5, dashArray: "6 4", fillColor: COLOR.zone, fillOpacity: 0.06 }}
      />
      <Polygon
        positions={site.polygon.map(ll)}
        interactive={false}
        pathOptions={{ color: COLOR.textMuted, weight: 1.5, fillColor: "url(#site-hatch)", fillOpacity: 0.32 }}
      />
      {labels && <Marker position={ll(top)} icon={zoneLabel} interactive={false} keyboard={false} />}
      {labels && <Marker position={[north, site.centre.lon]} icon={siteLabel} interactive={false} keyboard={false} />}
    </>
  );
}

// PARALLAX-QUESTION: 6.1 writes "N3 · no data" but acceptance asks every simulated node to read SIM on the map;
// a stopped simulated node reads "N3 SIM · no data".
export function nodeLabel(n: Node): string {
  const base = n.simulated ? `${n.id} SIM` : n.id;
  return n.receiving ? base : `${base} · no data`;
}

function NodeMarker({ n, highlighted, frozen }: { n: Node; highlighted: boolean; frozen: boolean }) {
  const kind = !n.receiving || frozen ? "nodata" : n.simulated ? "sim" : "real";
  const icon = useMemo(
    () =>
      L.divIcon({
        className: `mk-node-wrap${highlighted ? " is-highlighted" : ""}`,
        html: `<span class="mk-node mk-node-${kind}${n.simulated ? " is-sim" : ""}"></span><span class="mk-label mk-label-below t-data">${esc(nodeLabel(n))}</span>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      }),
    [kind, highlighted, n],
  );
  return <Marker position={ll(n.position)} icon={icon} keyboard={false} title={`${n.name}${n.simulated ? " (simulated)" : " (real)"}`} />;
}

/** F1: the claimed track as separate polylines, broken at every jump faster than the PHYS limit; within a run,
 *  points older than 10 s are drawn in `stale`. */
function trackLines(i: Incident, now: number): { pts: L.LatLngTuple[]; old: boolean }[] {
  const cut = now - STALE_AFTER_S * 1000;
  const out: { pts: L.LatLngTuple[]; old: boolean }[] = [];
  for (const run of trackRuns(i.claimed.track)) {
    const firstFresh = run.findIndex((p) => Date.parse(p.t) >= cut);
    if (firstFresh === -1) out.push({ pts: run.map((p) => ll(p.position)), old: true });
    else {
      if (firstFresh > 0) out.push({ pts: run.slice(0, firstFresh + 1).map((p) => ll(p.position)), old: true });
      out.push({ pts: run.slice(firstFresh).map((p) => ll(p.position)), old: false });
    }
  }
  return out.filter((l) => l.pts.length > 1);
}

function ClaimedLayer({
  i,
  now,
  selected,
  labelled,
  frozen,
  onSelect,
}: {
  i: Incident;
  now: number;
  selected: boolean;
  labelled: boolean;
  frozen: boolean;
  onSelect: (id: string) => void;
}) {
  const stale = frozen || isStale(i, now);
  const colour = stale ? COLOR.stale : SEVERITY_COLOUR[i.severity].marker;
  const lines = trackLines(i, now);
  const icon = useMemo(
    () =>
      L.divIcon({
        className: `mk-claimed mk-${stale ? "stale" : i.severity}${selected ? " is-selected" : ""}`,
        html: `${droneSvg()}${labelled ? `<span class="mk-label mk-label-top t-small">Claimed · ${esc(i.uasId)}</span>` : ""}`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      }),
    [stale, i.severity, i.uasId, selected, labelled],
  );
  return (
    <>
      {lines.map((l, k) => (
        <Polyline key={k} positions={l.pts} interactive={false} pathOptions={{ color: l.old ? COLOR.stale : colour, weight: 2 }} />
      ))}
      {i.claimed.position && (
        <Marker
          position={ll(i.claimed.position)}
          icon={icon}
          zIndexOffset={selected ? 1000 : 0}
          title={`Claimed · ${i.uasId}`}
          eventHandlers={{ click: () => onSelect(i.id) }}
        />
      )}
    </>
  );
}

function MeasuredLayer({ i, frozen, onSelect }: { i: Incident; frozen: boolean; onSelect: (id: string) => void }) {
  if (!i.measured) return null;
  const own = frozen ? COLOR.stale : COLOR.own;
  const m = i.measured;
  const showGap = i.claimed.position && i.gapM != null && i.gapM > m.radiusM;
  const sev = frozen ? COLOR.stale : SEVERITY_COLOUR[i.severity].marker;
  return (
    <>
      <Circle
        center={ll(m.position)}
        radius={m.radiusM}
        pathOptions={{ color: own, weight: 2, fillColor: own, fillOpacity: 0.12 }}
        eventHandlers={{ click: () => onSelect(i.id) }}
      />
      <CircleMarker center={ll(m.position)} radius={3} interactive={false} pathOptions={{ stroke: false, fillColor: own, fillOpacity: 1 }} />
      {showGap && (
        <Polyline
          positions={[ll(m.position), ll(i.claimed.position!)]}
          interactive={false}
          pathOptions={{ color: sev, weight: 1.5, dashArray: "6 4" }}
        />
      )}
    </>
  );
}

type Overlay = {
  arrow: { x: number; y: number; side: "l" | "r" | "t" | "b"; angle: number; text: string } | null;
  gap: { x: number; y: number; text: string } | null;
};

/** Clips segment a→b to the rectangle [lo, hi]; Liang–Barsky. */
function clip(a: L.Point, b: L.Point, lo: L.Point, hi: L.Point): [L.Point, L.Point] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const tests: [number, number][] = [
    [-dx, a.x - lo.x],
    [dx, hi.x - a.x],
    [-dy, a.y - lo.y],
    [dy, hi.y - a.y],
  ];
  for (const [p, q] of tests) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return null;
  }
  return [L.point(a.x + t0 * dx, a.y + t0 * dy), L.point(a.x + t1 * dx, a.y + t1 * dy)];
}

function computeOverlay(map: L.Map, i: Incident | null, site: Site): Overlay {
  const none: Overlay = { arrow: null, gap: null };
  if (!i || !i.claimed.position || i.state === "closed") return none;
  const size = map.getSize();
  const inset = 28;
  const lo = L.point(inset, inset);
  const hi = L.point(size.x - inset, size.y - inset);
  const p = map.latLngToContainerPoint(ll(i.claimed.position));
  const out: Overlay = { arrow: null, gap: null };
  const inside = p.x >= lo.x && p.x <= hi.x && p.y >= lo.y && p.y <= hi.y;
  const from = i.measured?.position ?? site.centre;
  if (!inside) {
    const c = L.point(size.x / 2, size.y / 2);
    const seg = clip(c, p, lo, hi);
    if (seg) {
      const e = seg[1];
      const side = Math.abs(e.x - hi.x) < 1 ? "r" : Math.abs(e.x - lo.x) < 1 ? "l" : Math.abs(e.y - lo.y) < 1 ? "t" : "b";
      const dist = i.gapM ?? null;
      const text = `Claimed ${fmtDistance(dist)} ${sectorAbbr(bearingDeg(from, i.claimed.position))}`;
      out.arrow = { x: e.x, y: e.y, side, angle: (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI, text };
    }
  }
  if (i.measured && i.gapM != null && i.gapM > i.measured.radiusM) {
    const m = map.latLngToContainerPoint(ll(i.measured.position));
    const seg = clip(m, p, lo, hi);
    if (seg) {
      const mid = L.point((seg[0].x + seg[1].x) / 2, (seg[0].y + seg[1].y) / 2);
      // keep the chip clear of the off-map arrow chip; on a segment shorter than the chip itself the chip would
      // cover both markers, so only the dashed line is drawn.
      // PARALLAX-QUESTION: 6.1 draws the chip whenever gap > radius; at zone zoom a 30 m gap is ~40 px.
      if (seg[0].distanceTo(seg[1]) >= 110 && (!out.arrow || mid.distanceTo(L.point(out.arrow.x, out.arrow.y)) > 140))
        out.gap = { x: mid.x, y: mid.y, text: `Gap ${fmtDistance(i.gapM)}` };
    }
  }
  return out;
}

export function MapView({
  state,
  selected,
  fitSeq,
  now,
  frozen,
  highlightNode,
  onSelect,
}: {
  state: OperatorState | null;
  selected: Incident | null;
  fitSeq: number;
  now: number;
  frozen: boolean;
  highlightNode: string | null;
  onSelect: (id: string, fit: boolean) => void;
}) {
  const [map, setMap] = useState<L.Map | null>(null);
  const [overlay, setOverlay] = useState<Overlay>({ arrow: null, gap: null });
  const site: Site = state?.site ?? {
    name: SITE_CONFIG.name,
    address: SITE_CONFIG.address,
    centre: SITE_CONFIG.centre,
    polygon: [...SITE_CONFIG.polygon],
    zoneRadiusM: SITE_CONFIG.zoneRadiusM,
  };
  const nodes: Node[] =
    state?.nodes ??
    SITE_CONFIG.nodes.map((n) => ({ ...n, receiving: true, lastPacketAt: null, packets5min: 0, radios: "" }));
  const active = state ? state.incidents.filter((i) => i.state !== "closed") : [];
  const selectedOpen = selected && selected.state !== "closed" ? selected : null;
  const shown = selected && selected.state === "closed" ? [selected] : active;

  // Initial view (first-screen thumbnail test): the selected incident's measured circle, the site polygon and
  // the claimed marker when it is near; a far claimed position is left to the off-map arrow. No incident: the zone.
  // F3: refit after every container resize (at every viewport the container reaches its final size after
  // the first layout) until the user drags or zooms the map themselves.
  const userMoved = useRef(false);
  const initialFit = useCallback(() => {
    if (!map) return;
    map.invalidateSize({ animate: false });
    const i = selectedOpen;
    if (!state || !i || (!i.measured && !i.claimed.position)) {
      map.fitBounds(zoneBounds(site), { paddingTopLeft: [16, 64], paddingBottomRight: [16, 16], animate: false });
      return;
    }
    const b = L.latLngBounds(site.polygon.map(ll));
    if (i.measured) b.extend(L.latLng(ll(i.measured.position)).toBounds(i.measured.radiusM * 2));
    const anchor = i.measured?.position ?? site.centre;
    if (i.claimed.position && distM(anchor, i.claimed.position) < 400) b.extend(ll(i.claimed.position));
    map.fitBounds(b, { paddingTopLeft: [64, 72], paddingBottomRight: [64, 48], maxZoom: 18, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, !!state, selectedOpen?.id]);
  const initialFitRef = useRef(initialFit);
  initialFitRef.current = initialFit;
  useEffect(() => {
    if (!userMoved.current) initialFit();
  }, [initialFit]);
  useEffect(() => {
    if (!map) return;
    const el = map.getContainer();
    const onUser = () => {
      userMoved.current = true;
    };
    el.addEventListener("wheel", onUser, { passive: true });
    el.addEventListener("pointerdown", onUser);
    map.on("zoomstart", (e) => {
      // zoom buttons are user actions too; programmatic fits pass no originalEvent
      if ((e as unknown as { originalEvent?: Event }).originalEvent) onUser();
    });
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      if (!userMoved.current) initialFitRef.current();
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      el.removeEventListener("wheel", onUser);
      el.removeEventListener("pointerdown", onUser);
    };
  }, [map]);

  // On a user selection: fit claimed and measured.
  const fit = useCallback(
    (i: Incident | null) => {
      if (!map || !i) return;
      const pts = [i.claimed.position, i.measured?.position].filter((p): p is LatLon => !!p).map(ll);
      if (!pts.length) return;
      const b = L.latLngBounds(pts);
      if (i.measured) b.extend(L.latLng(ll(i.measured.position)).toBounds(i.measured.radiusM * 2));
      map.fitBounds(b, { padding: [72, 72], maxZoom: 18 });
    },
    [map],
  );
  const selRef = useRef(selected);
  selRef.current = selected;
  useEffect(() => {
    if (fitSeq > 0) {
      userMoved.current = true;
      fit(selRef.current);
    }
  }, [fitSeq, fit]);

  // Recompute the off-map arrow and the gap chip on every view or data change.
  const [viewSeq, setViewSeq] = useState(0);
  useEffect(() => {
    if (!map) return;
    const on = () => setViewSeq((n) => n + 1);
    map.on("move zoom resize viewreset", on);
    return () => {
      map.off("move zoom resize viewreset", on);
    };
  }, [map]);
  useEffect(() => {
    if (map) setOverlay(computeOverlay(map, selectedOpen, site));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, viewSeq, selectedOpen?.claimed.position?.lat, selectedOpen?.claimed.position?.lon, selectedOpen?.measured?.position.lat, selectedOpen?.id, selectedOpen?.gapM]);

  // PARALLAX-QUESTION: with many drones (swarm: 9) the "Claimed · {uas_id}" labels would draw over each other;
  // above 3 open incidents only the selected one is labelled (the others carry it as a tooltip).
  const labelAll = shown.length <= 3;
  const arrowColour = selectedOpen && !frozen && !isStale(selectedOpen, now) ? `chip-${selectedOpen.severity}` : "chip-stale";

  return (
    <div className="map-canvas">
      <MapContainer
        ref={(m) => {
          plainPrefix(m);
          setMap(m);
        }}
        center={ll(site.centre)}
        zoom={16}
        zoomSnap={1}
        zoomControl={false}
        attributionControl={true}
        className="leaflet-map"
      >
        <BaseMap url={SITE_CONFIG.basemap.operator} />
        <ZoomControl position="topright" />
        <SiteLayers site={site} />
        {nodes.map((n) => (
          <NodeMarker key={n.id} n={n} highlighted={highlightNode === n.id} frozen={frozen} />
        ))}
        {selected && <MeasuredLayer i={selected} frozen={frozen} onSelect={(id) => onSelect(id, false)} />}
        {shown.map((i) => (
          <ClaimedLayer
            key={i.id}
            i={i}
            now={now}
            selected={i.id === selected?.id}
            labelled={labelAll || i.id === selected?.id}
            frozen={frozen || i.state === "closed"}
            onSelect={(id) => onSelect(id, false)}
          />
        ))}
      </MapContainer>
      {overlay.gap && (
        <span className={`map-chip gap-chip t-small ${arrowColour}`} style={{ left: overlay.gap.x, top: overlay.gap.y }}>
          {overlay.gap.text}
        </span>
      )}
      {overlay.arrow && (
        <button
          className={`map-chip offmap offmap-${overlay.arrow.side} t-small ${arrowColour}`}
          style={{ left: overlay.arrow.x, top: overlay.arrow.y }}
          onClick={() => fit(selectedOpen)}
          aria-label={`${overlay.arrow.text}: show both positions`}
        >
          <span>{overlay.arrow.text}</span>
          <ArrowRight {...IC} style={{ transform: `rotate(${overlay.arrow.angle}deg)` }} />
        </button>
      )}
    </div>
  );
}
