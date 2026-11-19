import { useCallback, useEffect, useMemo, useState } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Polyline } from "react-leaflet";
import { Check as CheckIcon, Download, Lock, Printer, TriangleAlert } from "lucide-react";
import type { EvidencePackage, LatLon } from "../contract";
import {
  API,
  DASH,
  GUARD_ANSWER_TEXT,
  fmtAge,
  fmtDateTime,
  fmtDateTimeHm,
  fmtDbm,
  fmtDistance,
  fmtEtrs,
  fmtHeading,
  fmtHeight,
  fmtInt,
  fmtIsoUtc,
  fmtLatLon,
  fmtSpeed,
  fmtTime,
  secondsBetween,
} from "../contract";
import { COLOR, SEVERITY_COLOUR } from "../tokens";
import { mockEvidence } from "../mock/state";
import { navigate, queryParam } from "../lib/route";
import { BaseMap, SiteLayers, plainPrefix } from "../map/MapView";
import { droneSvg, esc, personSvg } from "../map/glyphs";
import { IC, SeverityLabel } from "../operator/common";
import { SITE_CONFIG } from "../contract";

type Load =
  | { kind: "loading" }
  | { kind: "ok"; pkg: EvidencePackage; offline: boolean }
  | { kind: "missing" }
  | { kind: "error"; reason: string };

const cacheKey = (id: string) => `peregryn.evidence.${id}`;

/** Local time and ISO UTC, as section 6.2 asks for every time in the package. */
function When({ iso, big }: { iso: string; big?: boolean }) {
  return (
    <span className="when">
      <span className={big ? "t-timer" : "t-data"}>{fmtDateTime(iso)}</span>
      <span className="t-data muted">{fmtIsoUtc(iso)}</span>
    </span>
  );
}

const ll = (p: LatLon): L.LatLngTuple => [p.lat, p.lon];
const LOC_TYPE = { takeoff: "take-off point", live: "live", fixed: "fixed location" } as const;

function EvidenceMap({ pkg }: { pkg: EvidencePackage }) {
  const [map, setMap] = useState<L.Map | null>(null);
  const measured = pkg.samples.map((s) => s.measured).filter((p): p is LatLon => !!p).map(ll);
  const claimed = pkg.samples.map((s) => s.claimed).filter((p): p is LatLon => !!p).map(ll);
  const pilot = pkg.pilot.position;
  const lastClaimed = claimed[claimed.length - 1];
  const last = [...pkg.samples].reverse().find((s) => s.measured);
  const sev = SEVERITY_COLOUR[pkg.incident.severity].marker;
  useEffect(() => {
    if (!map) return;
    const pts = [...measured, ...claimed, ...(pilot ? [ll(pilot)] : [])];
    if (pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [180, 48], paddingBottomRight: [220, 48], maxZoom: 18 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  const droneIcon = useMemo(
    () =>
      L.divIcon({
        className: `mk-claimed mk-${pkg.incident.severity}`,
        html: `${droneSvg()}<span class="mk-label mk-label-right t-small">Claimed · ${esc(pkg.incident.uasId)}</span>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      }),
    [pkg.incident.severity, pkg.incident.uasId],
  );
  const pilotIcon = useMemo(
    () =>
      L.divIcon({
        className: "mk-pilot",
        html: `${personSvg()}<span class="mk-label mk-label-left t-small">Pilot${pkg.pilot.locationType ? ` (${LOC_TYPE[pkg.pilot.locationType]})` : ""}</span>`,
        iconSize: [20, 20],
        iconAnchor: [10, 19],
      }),
    [pkg.pilot.locationType],
  );
  const site = {
    name: SITE_CONFIG.name,
    address: SITE_CONFIG.address,
    centre: SITE_CONFIG.centre,
    polygon: [...SITE_CONFIG.polygon],
    zoneRadiusM: SITE_CONFIG.zoneRadiusM,
  };
  return (
    <div className="ev-map">
      <MapContainer
        ref={(m) => {
          plainPrefix(m);
          setMap(m);
        }}
        center={ll(site.centre)}
        zoom={17}
        zoomSnap={1}
        zoomControl={false}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        touchZoom={false}
        boxZoom={false}
        keyboard={false}
        className="leaflet-map"
      >
        <BaseMap url={SITE_CONFIG.basemap.operator} />
        <SiteLayers site={site} labels={false} />
        {claimed.length > 1 && <Polyline positions={claimed} interactive={false} pathOptions={{ color: sev, weight: 2 }} />}
        {measured.length > 1 && <Polyline positions={measured} interactive={false} pathOptions={{ color: COLOR.own, weight: 2 }} />}
        {last?.measured && last.radiusM != null && (
          <Circle
            center={ll(last.measured)}
            radius={last.radiusM}
            interactive={false}
            pathOptions={{ color: COLOR.own, weight: 2, fillColor: COLOR.own, fillOpacity: 0.12 }}
          />
        )}
        {lastClaimed && <Marker position={lastClaimed} icon={droneIcon} interactive={false} keyboard={false} />}
        {pilot && <Marker position={ll(pilot)} icon={pilotIcon} interactive={false} keyboard={false} />}
      </MapContainer>
    </div>
  );
}

function PolicePackage({ pkg }: { pkg: EvidencePackage }) {
  const i = pkg.incident;
  const failed = pkg.checks.filter((c) => c.failed).map((c) => c.code);
  const lastHeard = i.state === "closed" ? i.lastHeardAt : i.lastHeardAt;
  const lastMeasured = i.measured ?? null;
  const lastSample = [...pkg.samples].reverse().find((s) => s.measured);
  const measuredPos = lastMeasured
    ? fmtLatLon(lastMeasured.position, lastMeasured.radiusM)
    : lastSample?.measured
      ? fmtLatLon(lastSample.measured, lastSample.radiusM)
      : DASH;
  const guardAnswer = i.timeline.filter((e) => e.kind === "guard_answer");
  // Data wins (orchestrator, build log): a Measured or Gap column with one value on every non-"—" row is
  // stated once above the table instead.
  const constant = (vals: string[]) => {
    const v = vals.filter((x) => x !== DASH);
    return v.length > 1 && v.every((x) => x === v[0]) ? v[0] : null;
  };
  const measuredConst = constant(pkg.samples.map((s) => fmtLatLon(s.measured, s.radiusM)));
  const gapConst = constant(pkg.samples.map((s) => fmtDistance(s.gapM)));
  return (
    <article className="doc-body">
      <h1 className="t-title doc-title">
        Police package · <span className="mono">{i.id}</span>
      </h1>

      <section>
        <h2 className="t-title">1 Summary</h2>
        <dl className="kv">
          <dt>Incident</dt>
          <dd className="t-data">{i.id}</dd>
          <dt>Site</dt>
          <dd>{pkg.site.name}</dd>
          <dt>Address</dt>
          <dd>{pkg.site.address}</dd>
          <dt>First heard</dt>
          <dd>
            <When iso={i.firstHeardAt} big />
          </dd>
          <dt>Last heard</dt>
          <dd>
            <When iso={lastHeard} big />
          </dd>
          <dt>Duration</dt>
          <dd className="t-data">{fmtAge(secondsBetween(i.firstHeardAt, lastHeard))}</dd>
          <dt>Measured position</dt>
          <dd className="t-timer">{measuredPos}</dd>
          <dt>Severity</dt>
          <dd className="sev-line">
            <SeverityLabel severity={i.severity} size="row" />
            <span>{failed.length ? `Checks failed: ${failed.join(", ")}` : "No check failed"}</span>
          </dd>
        </dl>
      </section>

      <section className="avoid-break">
        <h2 className="t-title">2 Map</h2>
        <EvidenceMap pkg={pkg} />
        <p className="ev-legend t-small">
          <span className="legend-item">
            <span className="lg-claimed" dangerouslySetInnerHTML={{ __html: droneSvg(16) }} /> Claimed by Remote ID
          </span>
          <span className="legend-item">
            <span className="lg-measured" /> Measured by our sensors
          </span>
          <span className="legend-item">
            <span className="lg-pilot" dangerouslySetInnerHTML={{ __html: personSvg(16) }} /> Pilot
          </span>
        </p>
      </section>

      <section>
        <h2 className="t-title">3 Positions (every 5 s)</h2>
        {measuredConst && (
          <p className="t-body">
            Measured by our sensors on every sample: <span className="t-data">{measuredConst}</span>.
          </p>
        )}
        {gapConst && (
          <p className="t-body">
            Gap between claimed and measured: <span className="t-data">{gapConst}</span> on every sample with a claimed position.
          </p>
        )}
        <table className="data-table positions">
          <thead>
            <tr>
              <th scope="col" className="t-small">Time (EET / UTC)</th>
              <th scope="col" className="t-small">Claimed (Remote ID)</th>
              {!measuredConst && <th scope="col" className="t-small">Measured (sensors)</th>}
              {!gapConst && <th scope="col" className="t-small num-col">Gap</th>}
            </tr>
          </thead>
          <tbody>
            {pkg.samples.map((s) => (
              <tr key={s.t}>
                <td className="mono-cell num">
                  {fmtTime(s.t)}
                  <br />
                  <span className="muted">{fmtIsoUtc(s.t)}</span>
                </td>
                <td className="mono-cell num">{fmtLatLon(s.claimed)}</td>
                {!measuredConst && <td className="mono-cell num">{fmtLatLon(s.measured, s.radiusM)}</td>}
                {!gapConst && <td className="mono-cell num num-col">{fmtDistance(s.gapM)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2 className="t-title">4 Remote ID as broadcast</h2>
        <dl className="kv">
          <dt>UAS ID</dt>
          <dd className="t-data">{i.uasId}</dd>
          <dt>ID type</dt>
          <dd>{i.idType ?? DASH}</dd>
          <dt>Aircraft type</dt>
          <dd>{i.uaType ?? DASH}</dd>
          <dt>Operator ID</dt>
          <dd>
            <span className="t-data">{i.operatorId ?? DASH}</span> <span className="tag t-tag">Personal data</span>
          </dd>
          <dt>Self ID</dt>
          <dd>{i.selfId ?? DASH}</dd>
          <dt>Last claimed position</dt>
          <dd className="t-data">{fmtLatLon(i.claimed.position, i.claimed.accuracyM)}</dd>
          <dt>Height</dt>
          <dd className="t-data">{fmtHeight(i.claimed.heightM, i.claimed.heightRef)}</dd>
          <dt>Speed</dt>
          <dd className="t-data">{fmtSpeed(i.claimed.speedMs)}</dd>
          <dt>Heading</dt>
          <dd className="t-data">{fmtHeading(i.claimed.headingDeg)}</dd>
          <dt>Pilot position (WGS84)</dt>
          <dd className="t-timer">{fmtLatLon(pkg.pilot.position)}</dd>
          <dt>Pilot position (ETRS-TM35FIN)</dt>
          <dd className="t-timer">{fmtEtrs(pkg.pilot.etrsTm35fin)}</dd>
          <dt>Pilot altitude</dt>
          <dd className="t-data">{pkg.pilot.altitudeM == null ? DASH : `${fmtInt(pkg.pilot.altitudeM)} m`}</dd>
          <dt>Pilot location type</dt>
          <dd>{pkg.pilot.locationType ? LOC_TYPE[pkg.pilot.locationType] : DASH}</dd>
        </dl>
      </section>

      <section>
        <h2 className="t-title">5 Checks</h2>
        <ul className="checks">
          {pkg.checks.map((c) => (
            <li key={c.code} className={`check${c.failed ? " is-failed" : ""}`}>
              <span className="tag t-tag" title={c.rule}>
                {c.code}
              </span>
              <span className="check-text t-body">
                {c.failed ? <TriangleAlert {...IC} /> : <CheckIcon {...IC} />}
                <span>{c.sentence}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="t-title">6 Sensors</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col" className="t-small">Node</th>
              <th scope="col" className="t-small">Location</th>
              <th scope="col" className="t-small">Real or simulated</th>
              <th scope="col" className="t-small num-col">Packets</th>
              <th scope="col" className="t-small num-col">Median RSSI</th>
            </tr>
          </thead>
          <tbody>
            {pkg.sensors.map((s) => (
              <tr key={s.node}>
                <td className="t-data">{s.node}</td>
                <td>{s.name}</td>
                <td>{s.simulated ? "Simulated" : "Real"}</td>
                <td className="num num-col">{fmtInt(s.packets)}</td>
                <td className="t-data num num-col">{s.medianRssiDbm == null ? DASH : fmtDbm(s.medianRssiDbm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2 className="t-title">7 Guard observation</h2>
        {guardAnswer.length === 0 && !i.guard.dispatchedAt && <p className="t-body">No guard was dispatched.</p>}
        {guardAnswer.length === 0 && i.guard.dispatchedAt && (
          <p className="t-body">
            Guard dispatched <When iso={i.guard.dispatchedAt} />; no answer.
          </p>
        )}
        {guardAnswer.map((e, k) => (
          <p key={k} className="t-body">
            {e.answer ? `Guard: ${GUARD_ANSWER_TEXT[e.answer]}` : e.text} · <When iso={e.t} />
          </p>
        ))}
      </section>

      <section>
        <h2 className="t-title">8 Actions</h2>
        <ol className="timeline ev-timeline">
          {i.timeline.map((e, k) => (
            <li key={k}>
              <When iso={e.t} />
              <span className="t-body">{e.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="t-title">9 Data handling</h2>
        <p className="t-body">
          Generated by Peregryn from passive reception of Remote ID broadcasts (EN 4709-002). Remote ID is not authenticated;
          measured positions come from our sensor network.
        </p>
      </section>
    </article>
  );
}

function CerDraft({ pkg }: { pkg: EvidencePackage }) {
  return (
    <article className="doc-body">
      <h1 className="t-title doc-title">
        CER initial notice (draft) · <span className="mono">{pkg.incident.id}</span>
      </h1>
      <p className="t-body">
        {pkg.site.name}, {pkg.site.address}
      </p>
      <dl className="cer">
        <dt className="t-title">When and how detected</dt>
        <dd className="t-body">{pkg.cerDraft.detected}</dd>
        <dt className="t-title">Nature of the incident</dt>
        <dd className="t-body">{pkg.cerDraft.nature}</dd>
        <dt className="t-title">Likely cause</dt>
        <dd className="t-body">{pkg.cerDraft.likelyCause}</dd>
        <dt className="t-title">
          <label htmlFor="cer-consequences">Consequences and users affected</label>
        </dt>
        <dd>
          <textarea id="cer-consequences" className="t-body" rows={3} placeholder="[To be assessed by the security manager]" />
        </dd>
        <dt className="t-title">Cross-border effects</dt>
        <dd className="t-body">None known</dd>
      </dl>
      <p className="t-body">
        If the security manager judges this a significant incident, the initial notice is due by{" "}
        <span className="t-data">{fmtDateTimeHm(pkg.cerDraft.dueBy)}</span> (24 h after detection).
      </p>
      <label className="choice t-body">
        <input type="checkbox" />
        Significant incident (decided by the security manager)
      </label>
    </article>
  );
}

function Skeleton() {
  return (
    <article className="doc-body" aria-busy="true">
      <p className="t-body">Building evidence package…</p>
      {["1 Summary", "2 Map", "3 Positions (every 5 s)", "4 Remote ID as broadcast", "5 Checks", "6 Sensors", "7 Guard observation", "8 Actions", "9 Data handling"].map(
        (h) => (
          <section key={h}>
            <h2 className="t-title">{h}</h2>
            <span className="skeleton-bar skeleton-wide" />
          </section>
        ),
      )}
    </article>
  );
}

export function Evidence({ id }: { id: string }) {
  const mock = queryParam("mock") != null;
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [tab, setTab] = useState<"police" | "cer">("police");

  const fetchPkg = useCallback(async () => {
    if (mock) {
      const pkg = mockEvidence();
      setLoad(pkg.incident.id === id ? { kind: "ok", pkg, offline: false } : { kind: "missing" });
      return;
    }
    let cached: EvidencePackage | null = null;
    try {
      const raw = sessionStorage.getItem(cacheKey(id));
      cached = raw ? (JSON.parse(raw) as EvidencePackage) : null;
    } catch {
      cached = null;
    }
    try {
      const r = await fetch(API.evidence(id));
      if (r.status === 404) {
        setLoad({ kind: "missing" });
        return;
      }
      if (!r.ok) {
        let reason = `the hub answered ${r.status}`;
        try {
          const j = (await r.json()) as { detail?: unknown };
          if (typeof j.detail === "string") reason = j.detail;
        } catch {
          /* keep status */
        }
        if (r.status >= 502 && cached) setLoad({ kind: "ok", pkg: cached, offline: true });
        else setLoad({ kind: "error", reason });
        return;
      }
      const pkg = (await r.json()) as EvidencePackage;
      try {
        sessionStorage.setItem(cacheKey(id), JSON.stringify(pkg));
      } catch {
        /* cache is a convenience */
      }
      setLoad({ kind: "ok", pkg, offline: false });
    } catch {
      if (cached) setLoad({ kind: "ok", pkg: cached, offline: true });
      else setLoad({ kind: "error", reason: "the hub is not reachable" });
    }
  }, [id, mock]);

  useEffect(() => {
    document.title = `Evidence ${id} · Peregryn`;
    void fetchPkg();
  }, [fetchPkg, id]);

  const pkg = load.kind === "ok" ? load.pkg : null;

  const download = () => {
    if (!pkg) return;
    if (!mock) {
      window.location.href = API.evidence(id);
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(pkg, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `peregryn-evidence-${id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="evidence-page">
      <header className="ev-toolbar">
        <div className="seg" role="tablist" aria-label="Document">
          <button role="tab" className="seg-btn t-body" aria-selected={tab === "police"} onClick={() => setTab("police")}>
            Police package
          </button>
          <button role="tab" className="seg-btn t-body" aria-selected={tab === "cer"} onClick={() => setTab("cer")}>
            CER initial notice (draft)
          </button>
        </div>
        <button className="btn-outline" onClick={() => window.print()} disabled={!pkg}>
          <Printer {...IC} />
          Print or save PDF
        </button>
        <button className="btn-outline" onClick={download} disabled={!pkg}>
          <Download {...IC} />
          Download data (JSON)
        </button>
        {pkg && (
          <p className="ev-audit t-small">
            <Lock {...IC} />
            <span>
              Exported by {pkg.exportedBy}, <span className="t-data">{fmtDateTime(pkg.exportedAt)}</span>. Contains personal data
              (operator ID, pilot position): police only.
            </span>
          </p>
        )}
      </header>

      {pkg && load.kind === "ok" && load.offline && (
        <div className="ev-banner t-body" role="status">
          Hub not reachable; showing the package as exported at <span className="t-data">{fmtDateTime(pkg.exportedAt)}</span>.
        </div>
      )}
      {pkg && pkg.incident.state !== "closed" && (
        <div className="ev-banner t-body" role="status">
          <span>
            Incident still open; this package covers{" "}
            <span className="t-data">
              {fmtTime(pkg.incident.firstHeardAt)}–{fmtTime(pkg.exportedAt)}
            </span>{" "}
            and will grow.
          </span>
          <button className="btn-outline" onClick={() => void fetchPkg()}>
            Refresh
          </button>
        </div>
      )}

      <main className="ev-doc">
        {load.kind === "loading" && <Skeleton />}
        {load.kind === "missing" && (
          <article className="doc-body">
            <p className="t-body">
              No incident <span className="t-data">{id}</span>. Open an incident from the{" "}
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/");
                }}
              >
                Live screen
              </a>
              .
            </p>
          </article>
        )}
        {load.kind === "error" && (
          <article className="doc-body">
            <p className="t-body">Couldn't build the package: {load.reason}. The incident data is safe in the hub.</p>
            <button className="btn-outline" onClick={() => void fetchPkg()}>
              Try again
            </button>
          </article>
        )}
        {pkg && (tab === "police" ? <PolicePackage pkg={pkg} /> : <CerDraft pkg={pkg} />)}
      </main>
    </div>
  );
}
