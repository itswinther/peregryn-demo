// UI ↔ logic contract for Peregryn (brief section 10). This TypeScript file is the source of truth;
// hub/peregryn_hub/contract.py mirrors every type with pydantic models of the same field names.
//
// Only the orchestrator changes this file. Builders who need a change report it; they never edit it.
// Additions beyond the brief's section 10 listing are marked `// + added:` with the reason, and logged
// in docs/parallax/build-log.md.
//
// Contents
//   1. Types (brief section 10, plus marked additions)
//   2. Endpoints: paths, request and response bodies, errors
//   3. Site configuration (same numbers as hub/site.json)
//   4. Shared rules and thresholds
//   5. Shared formatting (the hub's Python sentences use the same rules; see FORMAT_EXAMPLES)
//   6. Mock data plan (hero records both builders work against)

// ─────────────────────────────────────────────────────────────────────────────
// 1. Types
// ─────────────────────────────────────────────────────────────────────────────

export type Severity = "red" | "amber";
export type IncidentState = "new" | "accepted" | "guard_dispatched" | "guard_answered" | "closed";
export type CheckCode = "POS" | "PHYS" | "RSSI" | "MULTI" | "BURST" | "OPDIST";
export type CloseReason = "harmless" | "unfounded" | "left" | "police";
export type GuardAnswer = "sees" | "cannot_see";

export interface LatLon {
  lat: number;
  lon: number;
}

export interface Node {
  id: string; // "N1"
  name: string; // "Undergraduate Centre"; shown in 6.3 Location column
  position: LatLon;
  simulated: boolean;
  receiving: boolean; // packet in last 15 s (NODE_NO_DATA_AFTER_S)
  lastPacketAt: string | null; // ISO 8601 UTC
  packets5min: number;
  radios: string; // "WiFi ch 6 · Bluetooth"
  boards?: { wifi?: string; ble?: string }; // "alive" | "no status"; real node only
  // + added: time of the newest board status line, so 6.3 can show "Board status 12 s old" (6.3 Stale data).
  boardStatusAt?: string | null;
}

export interface Check {
  code: CheckCode;
  failed: boolean;
  sentence: string; // final UI sentence, built by the hub (section 6.1 Checks templates)
  rule: string; // tooltip text: the rule in plain words, e.g. "Fails when the claimed position is more than 150 m (or 2.5 × the uncertainty) from the measured one."
}

export interface Claimed {
  position: LatLon | null; // null if 0,0 or not yet received
  accuracyM: number | null;
  heightM: number | null; // above take-off; null if -1000
  heightRef: "takeoff" | "ground" | null;
  speedMs: number | null; // null if 255 (or decoded speed ≥ 254.25)
  headingDeg: number | null; // null if 361
  status: "ground" | "airborne" | "emergency" | null;
  track: { t: string; position: LatLon }[]; // last 60 s, oldest first
}

export interface Measured {
  position: LatLon;
  radiusM: number;
  heardBy: { node: string; rssiDbm: number }[]; // median over last 3 s
}

// + added: one timeline entry kind, so the UI can colour "Guard: I can see it" in `ok` and the
//   evidence page can find exports, without matching on text.
export type TimelineKind =
  | "received"
  | "escalated"
  | "accepted"
  | "dispatched"
  | "guard_answer"
  | "police"
  | "export"
  | "lost_contact"
  | "closed"
  | "note";

export interface TimelineEntry {
  t: string; // ISO UTC
  text: string; // final UI text, e.g. "Guard: I can see it" (the UI prefixes the HH.MM.SS time)
  kind: TimelineKind; // + added (see above)
  // + added: for kind "guard_answer", which answer; lets the UI colour "sees" in `ok`.
  answer?: GuardAnswer;
}

export interface Incident {
  id: string; // "2026-0001"
  uasId: string; // or "mac:C0:DE:00:00:00:01" until Basic ID arrives
  idType: string | null; // "Serial number"
  uaType: string | null; // "Multirotor"
  operatorId: string | null;
  selfId: string | null;
  severity: Severity;
  level: "confirmed" | "possible";
  levelReason: string; // "Heard by 4 nodes: position measured" / "Heard by 1 node: position can't be measured"
  state: IncidentState;
  escalated: boolean; // true from an amber→red escalation until the next accept; UI shows "New · escalated"
  receivedAt: string; // ISO UTC, restarts on escalation
  acceptedAt: string | null;
  lastHeardAt: string;
  inZone: boolean; // claimed or measured position inside the 300 m zone
  distanceToSiteM: number | null; // measured position if there is one, else claimed; 0 inside the polygon
  gapM: number | null; // distance(claimed, measured); null if either is missing
  headline: string; // final headline sentence for this incident, built by the hub (6 First-screen test)
  claimed: Claimed;
  measured: Measured | null;
  checks: Check[]; // ordered for display: failed first, then POS, PHYS, RSSI, MULTI, BURST, OPDIST
  guard: { dispatchedAt: string | null; answer: GuardAnswer | null; answeredAt: string | null };
  closeReason: CloseReason | null;
  timeline: TimelineEntry[]; // oldest first; the UI shows newest at the bottom
  // never contains pilot position

  // + added: first packet of this incident; never restarts (receivedAt does). Evidence time window and
  //   the 6.2 "covers 14.02.11–14.03.10" banner need it.
  firstHeardAt: string;
  // + added: when the incident was closed; Closed tab and the empty state's "last closed" summary.
  closedAt: string | null;
  // + added: optional close note (200 chars max) from the Close dialog.
  closeNote: string | null;
  // + added: the assessment sentence under the severity banner (6.1 Assessment block), built by the hub.
  //   red: the verdict, capitalised, e.g. "It claims to be 2,0 km east, but our sensors measure it 10 m from node N1."
  //   amber with a measurement: "Remote ID and our measurement agree within 20 m."
  //   amber without a measurement: the level reason, e.g. "Heard by 1 node: position can't be measured."
  assessment: string;
  // + added: nodes that heard the transmitter in the last 3 s (median RSSI), even when fewer than 3 did and
  //   `measured` is null; drives "Heard by" in the claimed vs measured table. Same order as node ids.
  heardBy: { node: string; rssiDbm: number }[];
  // + added: both distances for the claimed vs measured table ("2,0 km" / "40 m"); 0 inside the polygon.
  claimedDistanceToSiteM: number | null;
  measuredDistanceToSiteM: number | null;
  // + added: police notification record from the Notify police dialog; null until marked notified.
  police: { notifiedAt: string; criteria: string[] } | null;
  // + added (findings report 1, F4): who accepted. "demo_seed" for the reset's auto-accept, so the UI shows
  //   "Accepted · demo seed" instead of a staged "Accepted in 0:00". null until accepted.
  acceptedBy: "operator" | "demo_seed" | null;
}

export interface OperatorState {
  now: string; // hub clock, ISO UTC; the UI computes ages from this, not from the browser clock
  site: { name: string; address: string; centre: LatLon; polygon: LatLon[]; zoneRadiusM: number };
  nodes: Node[];
  incidents: Incident[]; // active + closed today
  headline: string; // headline strip sentence for the top incident, or the no-incident sentence
  source: "live+sim" | "sim" | "replay";
  scenario: 0 | 1 | 2 | 3;
  dataAgeS: number; // seconds since the newest packet from any node
  // + added: demo-control state, so "Stop N3" / "Start N3" shows the command state immediately,
  //   not 15 s later when the node turns "No data".
  demo: { stoppedNodes: string[] };
}

export interface GuardAlert {
  alertId: string;
  severity: Severity;
  sentAt: string;
  locationPhrase: string; // "Near the south-west fence"
  approx: LatLon;
  radiusM: number;
  state: "active" | "answered" | "closed";
  answer: GuardAnswer | null;
  // + added: time of the last change to this alert (position, answer, close); 6.4 Stale data
  //   ("Last update 2 min ago") compares it with GuardState.now.
  updatedAt: string;
  // + added: answer time, for "Reported: I can see it 14.02.51".
  answeredAt: string | null;
  // + added: close time, for "Alert closed by the control room at 14.05.10".
  closedAt: string | null;
}

export interface GuardState {
  connected: true;
  site: { name: string; polygon: LatLon[] };
  alert: GuardAlert | null;
  // + added: hub clock, so "Sent 14.02.35 · 4 s ago" doesn't depend on the phone's clock.
  now: string;
}
// Guard payload rule (A8, ban list): GuardState must never contain the keys operatorId, uasId, pilot,
// op_lat, op_lon, selfId or any Remote ID field. Build it from the incident by the 6.4 phrase rule only.

export interface EvidencePackage {
  incident: Incident;
  pilot: {
    position: LatLon | null;
    altitudeM: number | null;
    locationType: "takeoff" | "live" | "fixed" | null;
    etrsTm35fin: { n: number; e: number } | null;
  };
  samples: { t: string; claimed: LatLon | null; measured: LatLon | null; radiusM: number | null; gapM: number | null }[]; // every 5 s
  exportedAt: string;
  exportedBy: string; // "Operator · Control room"
  cerDraft: { detected: string; nature: string; likelyCause: string; dueBy: string }; // dueBy ISO UTC = first detection + 24 h
  // + added: section 6 "Sensors" of the police package: per node, packets heard during the incident and median RSSI.
  sensors: { node: string; name: string; simulated: boolean; packets: number; medianRssiDbm: number | null }[];
  // + added: section 5 "Checks": every check, failed = failed at any time during the incident, with the
  //   sentence of its most recent failure (or the passed sentence). Incident.checks only covers the last 60 s.
  checks: Check[];
  // + added: site name and address for section 1 "Summary".
  site: { name: string; address: string };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Endpoints
// ─────────────────────────────────────────────────────────────────────────────
// All REST errors return FastAPI's body { detail: string } with the status listed.
// The WebSocket messages are the bare JSON of OperatorState / GuardState, nothing wrapped around them.

export interface ApiError {
  detail: string;
}

export interface DispatchRequest {
  guard: string; // "G1"
}
export interface PoliceRequest {
  criteria: string[]; // labels from POLICE_CRITERIA
}
export interface CloseRequest {
  reason: CloseReason;
  note?: string; // ≤ 200 chars
}
export interface GuardAnswerRequest {
  answer: GuardAnswer;
}
export interface ScenarioRequest {
  scenario: 0 | 1 | 2 | 3;
}
// + added: demo control "Stop N3" / "Start N3" (brief section 10 mock data plan names the control, not the endpoint).
export interface DemoNodeRequest {
  node: string; // "N3"
  stopped: boolean;
}
export interface OkResponse {
  ok: true;
}

export const GUARD_ID = "G1";

export const API = {
  // WS /ws/operator → OperatorState every 500 ms and on change. Close → 6.1 Error state.
  wsOperator: "/ws/operator",
  // WS /ws/guard?guard=G1 → GuardState on change and every 5 s. Close → 6.4 disconnected band.
  wsGuard: (guard: string = GUARD_ID) => `/ws/guard?guard=${encodeURIComponent(guard)}`,
  // POST → Incident. 404 unknown id; 409 if state is not "new".
  accept: (id: string) => `/api/incidents/${id}/accept`,
  // POST DispatchRequest → Incident. 404; 409 if state is not "accepted".
  dispatch: (id: string) => `/api/incidents/${id}/dispatch`,
  // POST PoliceRequest → Incident. 404; 422 if criteria is empty; 409 if state is "new" or "closed" (+ added).
  police: (id: string) => `/api/incidents/${id}/police`,
  // POST CloseRequest → Incident. 404; 409 if state is "new" or already "closed"; 422 bad reason or note > 200.
  close: (id: string) => `/api/incidents/${id}/close`,
  // GET → EvidencePackage. 404. Every call logs "Evidence package exported" in the incident timeline.
  evidence: (id: string) => `/api/incidents/${id}/evidence`,
  // POST GuardAnswerRequest → GuardAlert. 404 unknown alert; 409 if the alert is closed (+ added).
  //   A second answer replaces the first ("Change my answer"); both are logged in the incident timeline.
  guardAnswer: (alertId: string) => `/api/guard/${alertId}/answer`,
  // POST ScenarioRequest → OkResponse; also writes the digit to the test bench port if --bench is set. 422.
  demoScenario: "/api/demo/scenario",
  // POST → OkResponse. Clears incidents, loads the seed, sets scenario 0, restarts stopped nodes,
  //   guard alert → null (phone back to Standby).
  demoReset: "/api/demo/reset",
  // + added: POST DemoNodeRequest → OkResponse. 404 unknown node; 422 for N1 (the real node can't be stopped).
  demoNode: "/api/demo/node",
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// 3. Site configuration (identical numbers in hub/site.json; the UI uses this only for the Loading
//    skeleton before the first OperatorState arrives, then uses OperatorState.site / .nodes)
// ─────────────────────────────────────────────────────────────────────────────

export const SITE_CONFIG = {
  name: "Otaniemi substation",
  label: "Otaniemi substation · Demo site",
  mapLabel: "Otaniemi substation (demo site)",
  address: "Otakaari 1, 02150 Espoo",
  centre: { lat: 60.18696, lon: 24.82908 },
  // fictional substation, 120 m × 80 m, N1 at its south-west corner; order SW, NW, NE, SE
  polygon: [
    { lat: 60.1866, lon: 24.828 },
    { lat: 60.18732, lon: 24.828 },
    { lat: 60.18732, lon: 24.83017 },
    { lat: 60.1866, lon: 24.83017 },
  ],
  zoneRadiusM: 300,
  nodes: [
    { id: "N1", name: "Undergraduate Centre", position: { lat: 60.1866, lon: 24.828 }, simulated: false },
    { id: "N2", name: "NE fence", position: { lat: 60.18732, lon: 24.83017 }, simulated: true },
    { id: "N3", name: "SE fence", position: { lat: 60.1866, lon: 24.83017 }, simulated: true },
    { id: "N4", name: "NW fence", position: { lat: 60.18732, lon: 24.828 }, simulated: true },
  ],
  // the test bench sits 2 m east of N1 (true transmitter position for the simulated RSSI)
  benchOffsetEastM: 2,
  // Offline basemap: web/public/offline-otaniemi.png (rendered from the operator basemap tiles at zoom 16),
  // used as a Leaflet ImageOverlay when tiles fail for 5 s.
  offlineImage: {
    url: "/offline-otaniemi.png",
    bounds: [
      [60.1786, 24.8120],
      [60.1953, 24.8462],
    ] as [[number, number], [number, number]],
  },
  // Changed 19.11.2026 (build log): CARTO basemaps now answer every keyless tile with "API KEY REQUIRED".
  // Esri World Light Gray / Dark Gray Canvas are the closest keyless light-grey / dark styles. Native tiles
  // stop at zoom 16 here ("Map data not yet available" at 17), so set maxNativeZoom 16 and let Leaflet
  // upscale to maxZoom 19.
  basemap: {
    operator: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    guard: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    maxNativeZoom: 16,
    maxZoom: 19,
    attribution: "Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community",
  },
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// 4. Shared rules and thresholds
// ─────────────────────────────────────────────────────────────────────────────

// Timer turns `alarm` with "Overdue" after this many seconds in state "new" (Priority 1 assumption).
export const ACCEPT_TARGET_S: Record<Severity, number> = { red: 30, amber: 90 };
export const STALE_AFTER_S = 10; // no packets for 10 s → claimed marker and track `stale`, row "Last heard 0:42 ago"
export const LOST_AFTER_S = 60; // no packets for 60 s → "Lost contact"
export const NODE_NO_DATA_AFTER_S = 15; // node "No data"
export const BOARD_STATUS_STALE_S = 10; // "Board status 12 s old"
export const GUARD_STALE_AFTER_S = 120; // guard "Last update 2 min ago"
export const RECONNECT_EVERY_MS = 2000;

// Lost contact while state is "new": the primary action stays "Accept" (the server refuses close on "new";
// an unaccepted alarm is accepted first). In accepted / guard_dispatched / guard_answered, lost contact
// makes "Close…" the primary action. (Orchestrator decision, build log.)

// Alarm row line 3, position word: inZone → "In zone"; otherwise "Outside zone". (Orchestrator decision.)

// Sentences the hub builds (Incident.headline, OperatorState.headline, Incident.assessment, Check.sentence),
// using the formatting rules in section 5:
//   Headline, red:   "Drone {in protected zone|near the protected zone}. ID looks fake: {verdict}."
//   Headline, amber: "Drone {in protected zone|near the protected zone}. ID valid: {uasId}, {height}, {where}."
//                    {height} = fmtHeight (part left out when null); {where} = "{fmtDistance} from the site",
//                    or "over the site" when distanceToSiteM is 0.
//   Headline, none:  "No Remote ID broadcasts received at Otaniemi substation. Sensors {r}/{t} receiving."
//   "in protected zone" when the claimed or the measured position is inside the 300 m zone.
//   {verdict} = the first failed check's verdict (display order). For POS the verdict is the hero script's
//     wording (brief section 8): "it claims to be {gap} {sectorWord}, but our sensors measure it
//     {fmtDistance(measured centre → nearest node)} from node {nearest node id}"; for other checks it is
//     the check sentence with its first letter lower-cased and its final full stop dropped.
//     Example: "Drone in protected zone. ID looks fake: it claims to be 2,0 km east, but our sensors measure
//     it 10 m from node N1." (Orchestrator decision: brief 6 says {verdict} is the check sentence, but its own
//     example, the checkpoint and the hero script all use this wording; the hero moment is never cut.)
//   Check sentences: brief 6.1 Checks templates, with {gap}/{d} via fmtDistance (unit included, so
//     "It jumped 2,0 km in 3,0 s (667 m/s); no drone flies that fast."), {dir} = sectorWord of the bearing
//     from measured to claimed, {r} via fmtInt, {dt} via fmtDec1, {v} via fmtInt, {rssi}/{limit} via fmtInt.

// Default sort (alarm list and "top incident"): state != closed first; then unaccepted (state "new") first;
// then red before amber; then, among unaccepted, oldest receivedAt first (it has waited longest);
// among the rest, newest receivedAt first. The hub's headline uses the same order.

export const POLICE_CRITERIA = [
  "Inside a prohibited area",
  "Near a critical site",
  "Flying dangerously",
  "Possible reconnaissance",
  "Drone has fallen",
] as const;

export const CLOSE_REASONS: { reason: CloseReason; label: string }[] = [
  { reason: "harmless", label: "Harmless or authorised flight" },
  { reason: "unfounded", label: "Unfounded: no drone" },
  { reason: "left", label: "Drone left the area" },
  { reason: "police", label: "Handled: police notified" },
];

export const GUARD_ANSWER_TEXT: Record<GuardAnswer, string> = {
  sees: "I can see it",
  cannot_see: "Can't see it",
};

// ─────────────────────────────────────────────────────────────────────────────
// 5. Shared formatting
// ─────────────────────────────────────────────────────────────────────────────
// Finnish conventions (brief section 4): decimal comma, no-break space (U+00A0) as thousands separator,
// minus sign U+2212, dates DD.MM.YYYY, times HH.MM.SS, Europe/Helsinki. Coordinates keep the decimal
// point (brief 6.1 Data fields). The hub's sentence builder implements the same rules in Python and is
// tested against FORMAT_EXAMPLES.

const NBSP = " ";
const MINUS = "−";
export const DASH = "—";

/** Integer with no-break-space thousands separators and a real minus sign: 1250 → "1 250". */
export function fmtInt(n: number): string {
  const r = Math.round(n);
  const s = Math.abs(r).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return (r < 0 ? MINUS : "") + s;
}

/** One decimal with a comma: 5 → "5,0". */
export function fmtDec1(n: number): string {
  const s = Math.abs(n).toFixed(1).replace(".", ",");
  return (n < 0 && Number(s.replace(",", ".")) !== 0 ? MINUS : "") + s;
}

// Findings report 1, F10: a no-break space (NBSP) joins every number to its unit, and "take‑off" uses a
// non-breaking hyphen (U+2011), so a line never ends between "30" and "m" or inside "take-off".
const NBHY = "\u2011";

/** Distance: < 1 000 m as "40 m", else "2,0 km". null → "—". */
export function fmtDistance(m: number | null | undefined): string {
  if (m == null) return DASH;
  if (Math.round(m) < 1000) return `${fmtInt(m)}${NBSP}m`;
  return `${fmtDec1(m / 1000)}${NBSP}km`;
}

/** Height: "20 m above take-off" (or "above ground"); null → "—". */
export function fmtHeight(m: number | null | undefined, ref: "takeoff" | "ground" | null = "takeoff"): string {
  if (m == null) return DASH;
  return `${fmtInt(m)}${NBSP}m above ${ref === "ground" ? "ground" : `take${NBHY}off`}`;
}

/** Speed: "5,0 m/s"; null → "—". */
export function fmtSpeed(ms: number | null | undefined): string {
  if (ms == null) return DASH;
  return `${fmtDec1(ms)}${NBSP}m/s`;
}

const SECTOR_ABBR = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
const SECTOR_WORD = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"] as const;

/** 8-sector index for a bearing in degrees (0 = north, clockwise). */
export function sectorIndex(deg: number): number {
  return Math.round((((deg % 360) + 360) % 360) / 45) % 8;
}
/** "NE" */
export function sectorAbbr(deg: number): string {
  return SECTOR_ABBR[sectorIndex(deg)];
}
/** "north-east" (guard location phrase, check sentences) */
export function sectorWord(deg: number): string {
  return SECTOR_WORD[sectorIndex(deg)];
}

/** Heading: "090° (E)"; null → "—". */
export function fmtHeading(deg: number | null | undefined): string {
  if (deg == null) return DASH;
  const d = Math.round(((deg % 360) + 360) % 360) % 360;
  return `${d.toString().padStart(3, "0")}°${NBSP}(${sectorAbbr(d)})`;
}

/** Position: "60.18712° N, 24.86411° E"; with radius: "… ±40 m". null → "—". */
export function fmtLatLon(p: LatLon | null | undefined, radiusM?: number | null, digits = 5): string {
  if (!p) return DASH;
  const lat = `${Math.abs(p.lat).toFixed(digits)}°${NBSP}${p.lat >= 0 ? "N" : "S"}`;
  const lon = `${Math.abs(p.lon).toFixed(digits)}°${NBSP}${p.lon >= 0 ? "E" : "W"}`;
  const r = radiusM != null ? `${NBSP}±${fmtInt(radiusM)}${NBSP}m` : "";
  return `${lat}, ${lon}${r}`;
}

/** Signal: "−52 dBm". */
export function fmtDbm(dbm: number): string {
  return `${fmtInt(dbm)}${NBSP}dBm`;
}

/** Heard by: "N1 −52 dBm · N2 −88 · N3 −90 · N4 −91" (unit once, after the first). Empty → "—". */
export function fmtHeardBy(list: { node: string; rssiDbm: number }[]): string {
  if (!list.length) return DASH;
  return list.map((h, i) => (i === 0 ? `${h.node}${NBSP}${fmtDbm(h.rssiDbm)}` : `${h.node}${NBSP}${fmtInt(h.rssiDbm)}`)).join(" · ");
}

/** Elapsed seconds as "0:18", "12:05", ≥ 1 h "1:02:45". Negative → "0:00". */
export function fmtAge(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = (s % 60).toString().padStart(2, "0");
  return h > 0 ? `${h}:${m.toString().padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Seconds between two ISO times (b − a). */
export function secondsBetween(aIso: string, bIso: string): number {
  return (Date.parse(bIso) - Date.parse(aIso)) / 1000;
}

const HEL = "Europe/Helsinki";
function helParts(iso: string) {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: HEL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  // offset in minutes between Helsinki wall time and UTC → EET (+120) or EEST (+180)
  const wall = Date.UTC(+get("year"), +get("month") - 1, +get("day"), +get("hour"), +get("minute"), +get("second"));
  const offsetMin = Math.round((wall - Math.floor(d.getTime() / 1000) * 1000) / 60000);
  return {
    date: `${get("day")}.${get("month")}.${get("year")}`,
    hms: `${get("hour")}.${get("minute")}.${get("second")}`,
    hm: `${get("hour")}.${get("minute")}`,
    zone: offsetMin === 180 ? "EEST" : "EET",
  };
}

/** Top-bar clock and document times: "19.11.2026 14.02.31 EET". */
export function fmtDateTime(iso: string): string {
  const p = helParts(iso);
  return `${p.date} ${p.hms} ${p.zone}`;
}
/** "19.11.2026 14.02 EET" (CER due-by line). */
export function fmtDateTimeHm(iso: string): string {
  const p = helParts(iso);
  return `${p.date} ${p.hm} ${p.zone}`;
}
/** Timeline and log times: "14.02.31". */
export function fmtTime(iso: string): string {
  return helParts(iso).hms;
}
/** Short times: "14.02". */
export function fmtTimeHm(iso: string): string {
  return helParts(iso).hm;
}
/** "19.11.2026" */
export function fmtDate(iso: string): string {
  return helParts(iso).date;
}
/** ISO UTC to the second: "2026-11-19T12:02:11Z" (evidence package, next to local time). */
export function fmtIsoUtc(iso: string): string {
  return new Date(iso).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** ETRS-TM35FIN: "N 6 674 512 E 380 233". */
export function fmtEtrs(c: { n: number; e: number } | null | undefined): string {
  if (!c) return DASH;
  return `N${NBSP}${fmtInt(c.n)} E${NBSP}${fmtInt(c.e)}`;
}

/** Test vectors shared with the hub's Python formatter (hub tests assert the same outputs). */
export const FORMAT_EXAMPLES: { fn: string; input: unknown; output: string }[] = [
  { fn: "fmtDistance", input: 40, output: "40\u00A0m" },
  { fn: "fmtDistance", input: 999.4, output: "999\u00A0m" },
  { fn: "fmtDistance", input: 1999.6, output: "2,0\u00A0km" },
  { fn: "fmtDistance", input: 12400, output: "12,4\u00A0km" },
  { fn: "fmtHeight", input: 1250, output: "1\u00A0250\u00A0m above take\u2011off" },
  { fn: "fmtSpeed", input: 254.3, output: "254,3\u00A0m/s" },
  { fn: "fmtHeading", input: 90, output: "090°\u00A0(E)" },
  { fn: "fmtHeading", input: 315, output: "315°\u00A0(NW)" },
  { fn: "fmtLatLon", input: { lat: 60.18712, lon: 24.86411 }, output: "60.18712°\u00A0N, 24.86411°\u00A0E" },
  { fn: "fmtDbm", input: -52, output: "\u221252\u00A0dBm" },
  { fn: "fmtAge", input: 18, output: "0:18" },
  { fn: "fmtAge", input: 3765, output: "1:02:45" },
  { fn: "fmtDateTime", input: "2026-11-19T12:02:31Z", output: "19.11.2026 14.02.31 EET" },
  { fn: "fmtEtrs", input: { n: 6674512, e: 380233 }, output: "N\u00A06\u00A0674\u00A0512 E\u00A0380\u00A0233" },
];

// ─────────────────────────────────────────────────────────────────────────────
// 6. Mock data plan
// ─────────────────────────────────────────────────────────────────────────────
// Logic side (brief section 10):
//   - hub/peregryn_hub/sim.py ports rid_testbench.ino scenarios 0–3 with HOME = N1 (60.18660, 24.82800):
//     same IDs (TESTBENCH0001, TEST-OPERATOR, "TEST BENCH NOT A DRONE", TESTSWARM01–08), same flight
//     (circle 30 m + 15 m·i at 5 m/s, height 20 m + 5 m·i, pilot at the circle centre), same message mix
//     (BLE legacy one message per 200 ms, BLE long range pack per 1 s, WiFi pack per 500 ms), same MACs
//     (BLE C0:DE:00:00:00:01 / :02; WiFi a fixed made-up station address), JSON lines exactly as odid.h
//     prints them, N1 rssi −50 ± 3 dBm, seeded random (seed 7). Teleport: +2 000 m east on every other
//     3 s window. Board status lines every 2 s for the real node's wifi and ble boards.
//   - Simulated nodes N2–N4 synthesise RSSI from N1's packets (brief section 10 formula, bench 2 m east of N1).
//   - hub/seed.json: closed incident 2026-0000, TESTBENCH0001, amber, first heard 14 min before the reset
//     and closed 3 min after that (a reset at 14.02 gives the brief's 13.48–13.51), accepted 12 s after
//     first heard, close reason "harmless", timeline Received → Accepted by Operator → Closed: Harmless or
//     authorised flight, a 3-minute claimed track circling 30 m around N1 with measured positions within
//     20 m of N1, pilot at N1, all checks passed. seed.json stores times as offsets from the reset, so the
//     seed is always earlier today and never in the future.
//   - POST /api/demo/reset → incidents cleared, seed loaded, scenario 0, stopped nodes restarted, guard alert
//     cleared; the first incident created after reset (2026-0001, TESTBENCH0001, amber) is auto-accepted
//     with timeline "Accepted by Operator (demo seed)". The hub runs a reset at startup, so a cold open of
//     6.1 always shows 2026-0001 amber accepted plus 2026-0000 in the Closed tab (brief section 8 cold-open).
//   - Incident ids: "YYYY-NNNN" per site, 2026-0000 is the seed, the next new incident is 2026-0001.
//
// UI side (web/src/mock/state.ts, typed against this file, used until the WebSocket is joined and kept
// for the 6.1 mock frames afterwards):
//   - MOCK_SEED: OperatorState as after reset: 2026-0001 amber accepted (claimed circling 30 m around N1,
//     measured within 15 m of N1, radius ±25 m, all checks passed, heardBy N1 −50, N2 −97, N3 −101,
//     N4 −95, level confirmed), 2026-0000 closed 13.51.
//   - MOCK_TELEPORT: 2026-0001 red, state "new", escalated, receivedAt 8 s before `now`, claimed
//     60.18712° N, 24.86411° E (2 km east), measured near N1 ±40 m, POS/PHYS/RSSI failed, headline
//     "Drone in protected zone. ID looks fake: it claims to be 2,0 km east, but our sensors measure it
//     10 m from node N1."
//   - MOCK_EMPTY: no active incidents, only 2026-0000 closed.
//   - MOCK_SWARM: TESTSWARM01–08 all red new, MULTI and BURST failed, plus 2026-0001.
//   - MOCK_GUARD_STANDBY and MOCK_GUARD_ALERT: GuardState without and with a red alert
//     "Near the south-west fence", radius 100 m.
