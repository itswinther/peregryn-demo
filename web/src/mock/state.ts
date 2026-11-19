// Mock frames from contract section 6, typed against the contract. `?mock=seed|teleport|empty|swarm` on / and
// /sensors, `?mock=standby|alert` on /guard and `?mock=1` on /evidence/2026-0000 render these instead of the hub.
// Geometry follows SITE_CONFIG; numbers are formatted with the contract's functions, so the sentences read
// exactly as the hub's will.

import type {
  Check,
  CheckCode,
  EvidencePackage,
  GuardState,
  Incident,
  LatLon,
  Node,
  OperatorState,
  TimelineEntry,
} from "../contract";
import { SITE_CONFIG, fmtDistance, fmtInt, fmtDec1, fmtHeight, sectorWord, fmtDateTime, fmtTime } from "../contract";
import { bearingDeg, distM, distToPolygonM, offsetM } from "../lib/geo";

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const T = (s: string) => Date.parse(s);

// Clock: the demo reset ran at 14.02.00 EET; the screen shows 14.02.31.
export const MOCK_NOW = "2026-11-19T12:02:31Z";
const NOW = T(MOCK_NOW);
const RESET = T("2026-11-19T12:02:00Z");

const N1: LatLon = SITE_CONFIG.nodes[0].position;
const polygon: LatLon[] = SITE_CONFIG.polygon.map((p) => ({ lat: p.lat, lon: p.lon }));
const site: OperatorState["site"] = {
  name: SITE_CONFIG.name,
  address: SITE_CONFIG.address,
  centre: { ...SITE_CONFIG.centre },
  polygon,
  zoneRadiusM: SITE_CONFIG.zoneRadiusM,
};

const RULES: Record<CheckCode, string> = {
  POS: "Fails when the claimed position is more than 150 m (or 2.5 × the uncertainty) from the measured one.",
  PHYS: "Fails when the claimed track implies more than 60 m/s or a climb no drone can make.",
  RSSI: "Fails when the signal is stronger than a transmitter at the claimed distance could produce. Not checked under 100 m.",
  MULTI: "Fails when one radio address sends more than one drone ID within 60 s.",
  BURST: "Fails when more than 3 new drones appear within 10 s.",
  OPDIST: "Fails when the pilot position is more than 5 km from the drone.",
};
const ORDER: CheckCode[] = ["POS", "PHYS", "RSSI", "MULTI", "BURST", "OPDIST"];

function checks(failed: Partial<Record<CheckCode, string>>, passed: Partial<Record<CheckCode, string>> = {}): Check[] {
  const base: Record<CheckCode, string> = {
    POS: passed.POS ?? "Claimed and measured positions agree.",
    PHYS: "Speed and climb are physically possible.",
    RSSI: passed.RSSI ?? "Signal strength fits the claimed distance.",
    MULTI: "One ID per transmitter.",
    BURST: "No burst of new drones.",
    OPDIST: "Pilot within radio range of the drone.",
  };
  const list = ORDER.map((code) => ({
    code,
    failed: code in failed,
    sentence: failed[code] ?? base[code],
    rule: RULES[code],
  }));
  return [...list.filter((c) => c.failed), ...list.filter((c) => !c.failed)];
}

/** Test bench flight: circle of radius r around N1 at 5 m/s, clockwise from north. */
function circlePos(tS: number, r = 30): LatLon {
  const a = (tS * 5) / r;
  return offsetM(N1, r * Math.cos(a), r * Math.sin(a));
}
function circleHeading(tS: number, r = 30): number {
  return ((((tS * 5) / r) * 180) / Math.PI + 90) % 360;
}

function track(fromMs: number, toMs: number, pos: (tS: number) => LatLon) {
  const out: { t: string; position: LatLon }[] = [];
  const start = Math.max(fromMs, toMs - 60_000);
  for (let ms = start; ms <= toMs; ms += 1000) out.push({ t: iso(ms), position: pos((ms - RESET) / 1000) });
  return out;
}

function nodes(nowMs: number, overrides: Partial<Record<string, Partial<Node>>> = {}): Node[] {
  const packets: Record<string, number> = { N1: 2214, N2: 2187, N3: 2160, N4: 2203 };
  return SITE_CONFIG.nodes.map((n) => ({
    id: n.id,
    name: n.name,
    position: { ...n.position },
    simulated: n.simulated,
    receiving: true,
    lastPacketAt: iso(nowMs - 200),
    packets5min: packets[n.id],
    radios: "WiFi ch 6 · Bluetooth",
    ...(n.simulated ? {} : { boards: { wifi: "alive", ble: "alive" }, boardStatusAt: iso(nowMs - 1000) }),
    ...overrides[n.id],
  }));
}

const HEARD_SEED = [
  { node: "N1", rssiDbm: -50 },
  { node: "N2", rssiDbm: -97 },
  { node: "N3", rssiDbm: -101 },
  { node: "N4", rssiDbm: -95 },
];
const HEARD_TELEPORT = [
  { node: "N1", rssiDbm: -52 },
  { node: "N2", rssiDbm: -88 },
  { node: "N3", rssiDbm: -90 },
  { node: "N4", rssiDbm: -91 },
];

function tl(t: number, kind: TimelineEntry["kind"], text: string, extra: Partial<TimelineEntry> = {}): TimelineEntry {
  return { t: iso(t), kind, text, ...extra };
}

function where(i: { distanceToSiteM: number | null }): string {
  return i.distanceToSiteM === 0 ? "over the site" : `${fmtDistance(i.distanceToSiteM)} from the site`;
}

// ── 2026-0000: closed seed incident, 13.48.00–13.51.00 ──────────────────────
const C0_FIRST = RESET - 14 * 60_000;
const C0_CLOSED = RESET - 11 * 60_000;
const c0Claimed = circlePos((C0_CLOSED - RESET) / 1000);
const c0Measured = offsetM(N1, -9, 4);

function closedSeed(): Incident {
  const gap = distM(c0Claimed, c0Measured);
  const measuredDist = distToPolygonM(c0Measured, polygon);
  return {
    id: "2026-0000",
    uasId: "TESTBENCH0001",
    idType: "Serial number",
    uaType: "Multirotor",
    operatorId: "TEST-OPERATOR",
    selfId: "TEST BENCH NOT A DRONE",
    severity: "amber",
    level: "confirmed",
    levelReason: "Heard by 4 nodes: position measured",
    state: "closed",
    escalated: false,
    receivedAt: iso(C0_FIRST),
    acceptedAt: iso(C0_FIRST + 12_000),
    acceptedBy: "operator",
    lastHeardAt: iso(C0_CLOSED),
    inZone: true,
    distanceToSiteM: measuredDist,
    gapM: gap,
    headline: "",
    claimed: {
      position: c0Claimed,
      accuracyM: 10,
      heightM: 20,
      heightRef: "takeoff",
      speedMs: 5,
      headingDeg: circleHeading((C0_CLOSED - RESET) / 1000),
      status: "airborne",
      track: track(C0_FIRST, C0_CLOSED, (t) => circlePos(t)),
    },
    measured: { position: c0Measured, radiusM: 25, heardBy: HEARD_SEED },
    checks: checks({}, { POS: `Claimed and measured positions agree within ${fmtDistance(gap)}.`, RSSI: "Too close to judge by signal strength." }),
    guard: { dispatchedAt: null, answer: null, answeredAt: null },
    closeReason: "harmless",
    timeline: [
      tl(C0_FIRST, "received", "Received"),
      tl(C0_FIRST + 12_000, "accepted", "Accepted by Operator"),
      tl(C0_CLOSED, "closed", "Closed: Harmless or authorised flight"),
    ],
    firstHeardAt: iso(C0_FIRST),
    closedAt: iso(C0_CLOSED),
    closeNote: null,
    assessment: `Remote ID and our measurement agree within ${fmtDistance(gap)}.`,
    heardBy: HEARD_SEED,
    claimedDistanceToSiteM: distToPolygonM(c0Claimed, polygon),
    measuredDistanceToSiteM: measuredDist,
    police: null,
  };
}

// ── 2026-0001: the test bench drone, accepted by the demo seed ──────────────
const I1_FIRST = RESET + 3000;

function seedIncident(nowMs: number): Incident {
  const tS = (nowMs - RESET) / 1000;
  const claimed = circlePos(tS);
  const measured = offsetM(N1, -12, -6);
  const gap = distM(claimed, measured);
  const measuredDist = distToPolygonM(measured, polygon);
  const inc: Incident = {
    id: "2026-0001",
    uasId: "TESTBENCH0001",
    idType: "Serial number",
    uaType: "Multirotor",
    operatorId: "TEST-OPERATOR",
    selfId: "TEST BENCH NOT A DRONE",
    severity: "amber",
    level: "confirmed",
    levelReason: "Heard by 4 nodes: position measured",
    state: "accepted",
    escalated: false,
    receivedAt: iso(I1_FIRST),
    acceptedAt: iso(I1_FIRST),
    acceptedBy: "demo_seed",
    lastHeardAt: iso(nowMs - 200),
    inZone: true,
    distanceToSiteM: measuredDist,
    gapM: gap,
    headline: "",
    claimed: {
      position: claimed,
      accuracyM: 10,
      heightM: 20,
      heightRef: "takeoff",
      speedMs: 5,
      headingDeg: circleHeading(tS),
      status: "airborne",
      track: track(I1_FIRST, nowMs, (t) => circlePos(t)),
    },
    measured: { position: measured, radiusM: 25, heardBy: HEARD_SEED },
    checks: checks({}, { POS: `Claimed and measured positions agree within ${fmtDistance(gap)}.`, RSSI: "Too close to judge by signal strength." }),
    guard: { dispatchedAt: null, answer: null, answeredAt: null },
    closeReason: null,
    timeline: [tl(I1_FIRST, "received", "Received"), tl(I1_FIRST, "accepted", "Accepted by Operator (demo seed)")],
    firstHeardAt: iso(I1_FIRST),
    closedAt: null,
    closeNote: null,
    assessment: `Remote ID and our measurement agree within ${fmtDistance(gap)}.`,
    heardBy: HEARD_SEED,
    claimedDistanceToSiteM: distToPolygonM(claimed, polygon),
    measuredDistanceToSiteM: measuredDist,
    police: null,
  };
  inc.headline = `Drone in protected zone. ID valid: ${inc.uasId}, ${fmtHeight(20)}, ${where(inc)}.`;
  return inc;
}

function teleportIncident(nowMs: number): Incident {
  const received = nowMs - 8000;
  const claimed: LatLon = { lat: 60.18712, lon: 24.86411 };
  const measured = offsetM(N1, 8, 6);
  const gap = distM(measured, claimed);
  const dir = sectorWord(bearingDeg(measured, claimed));
  const fromN1 = distM(measured, N1);
  const jump = distM(circlePos((received - 3000 - RESET) / 1000), claimed);
  const claimedDist = distToPolygonM(claimed, polygon);
  const verdict = `it claims to be ${fmtDistance(gap)} ${dir}, but our sensors measure it ${fmtDistance(fromN1)} from node N1`;
  const base = seedIncident(nowMs);
  return {
    ...base,
    severity: "red",
    state: "new",
    escalated: true,
    receivedAt: iso(received),
    acceptedAt: null,
    acceptedBy: null,
    distanceToSiteM: distToPolygonM(measured, polygon),
    gapM: gap,
    headline: `Drone in protected zone. ID looks fake: ${verdict}.`,
    claimed: {
      ...base.claimed,
      position: claimed,
      headingDeg: 90,
      // every other 3 s window the bench adds 2 000 m east (rid_testbench.ino TELEPORT)
      track: track(I1_FIRST, nowMs, (t) =>
        Math.floor(t / 3) % 2 === 1 ? offsetM(circlePos(t), 0, 2000) : circlePos(t),
      ).map((p, i, a) => (i === a.length - 1 ? { ...p, position: claimed } : p)),
    },
    measured: { position: measured, radiusM: 40, heardBy: HEARD_TELEPORT },
    checks: checks({
      POS: `It claims to be ${fmtDistance(gap)} ${dir} of where our sensors measure it (4 nodes, ±${fmtInt(40)} m).`,
      PHYS: `It jumped ${fmtDistance(jump)} in ${fmtDec1(3)} s (${fmtInt(jump / 3)} m/s); no drone flies that fast.`,
      RSSI: `Signal ${fmtInt(-52)} dBm is too strong for ${fmtDistance(gap)} away (expected below ${fmtInt(-83)} dBm).`,
    }),
    timeline: [
      ...base.timeline,
      tl(received, "escalated", "Escalated: ID looks fake (POS, PHYS, RSSI)"),
    ],
    assessment: verdict.charAt(0).toUpperCase() + verdict.slice(1) + ".",
    heardBy: HEARD_TELEPORT,
    claimedDistanceToSiteM: claimedDist,
    measuredDistanceToSiteM: distToPolygonM(measured, polygon),
  };
}

function swarmIncident(i: number, nowMs: number): Incident {
  const r = 30 + 15 * i;
  const received = nowMs - 9000 + i * 1100;
  const tS = (nowMs - RESET) / 1000;
  const claimed = offsetM(circlePos(tS + i * 4, r), 0, 0);
  const measured = offsetM(N1, -6 + i, 5 - i);
  const gap = distM(claimed, measured);
  const measuredDist = distToPolygonM(measured, polygon);
  const id = `TESTSWARM0${i + 1}`;
  const failed = {
    MULTI: "One transmitter sent 8 different drone IDs in 60 s.",
    BURST: "8 new drones appeared within 10 s.",
  };
  return {
    id: `2026-${String(i + 2).padStart(4, "0")}`,
    uasId: id,
    idType: "Serial number",
    uaType: "Multirotor",
    operatorId: "TEST-OPERATOR",
    selfId: "TEST BENCH NOT A DRONE",
    severity: "red",
    level: "confirmed",
    levelReason: "Heard by 4 nodes: position measured",
    state: "new",
    escalated: false,
    receivedAt: iso(received),
    acceptedAt: null,
    acceptedBy: null,
    lastHeardAt: iso(nowMs - 300),
    inZone: true,
    distanceToSiteM: measuredDist,
    gapM: gap,
    headline: `Drone in protected zone. ID looks fake: one transmitter sent 8 different drone IDs in 60 s.`,
    claimed: {
      position: claimed,
      accuracyM: 10,
      heightM: 20 + 5 * i,
      heightRef: "takeoff",
      speedMs: 5,
      headingDeg: circleHeading(tS + i * 4, r),
      status: "airborne",
      track: track(received, nowMs, (t) => circlePos(t + i * 4, r)),
    },
    measured: { position: measured, radiusM: 30, heardBy: HEARD_SEED },
    checks: checks(failed, {
      POS: `Claimed and measured positions agree within ${fmtDistance(gap)}.`,
      RSSI: gap < 100 ? "Too close to judge by signal strength." : "Signal strength fits the claimed distance.",
    }),
    guard: { dispatchedAt: null, answer: null, answeredAt: null },
    closeReason: null,
    timeline: [tl(received, "received", "Received")],
    firstHeardAt: iso(received),
    closedAt: null,
    closeNote: null,
    assessment: "One transmitter sent 8 different drone IDs in 60 s.",
    heardBy: HEARD_SEED,
    claimedDistanceToSiteM: distToPolygonM(claimed, polygon),
    measuredDistanceToSiteM: measuredDist,
    police: null,
  };
}

function frame(incidents: Incident[], headline: string, scenario: OperatorState["scenario"]): OperatorState {
  return {
    now: MOCK_NOW,
    site,
    nodes: nodes(NOW),
    incidents,
    headline,
    source: "live+sim",
    scenario,
    dataAgeS: 0,
    demo: { stoppedNodes: [] },
  };
}

const NO_INCIDENT = "No Remote ID broadcasts received at Otaniemi substation. Sensors 4/4 receiving.";

const seed1 = seedIncident(NOW);
export const MOCK_SEED: OperatorState = frame([seed1, closedSeed()], seed1.headline, 0);

const tele1 = teleportIncident(NOW);
export const MOCK_TELEPORT: OperatorState = frame([tele1, closedSeed()], tele1.headline, 1);

export const MOCK_EMPTY: OperatorState = frame([closedSeed()], NO_INCIDENT, 0);

const swarm = Array.from({ length: 8 }, (_, i) => swarmIncident(i, NOW));
export const MOCK_SWARM: OperatorState = frame([...swarm, seedIncident(NOW), closedSeed()], swarm[0].headline, 3);

export const MOCK_OPERATOR_FRAMES: Record<string, OperatorState> = {
  seed: MOCK_SEED,
  teleport: MOCK_TELEPORT,
  empty: MOCK_EMPTY,
  swarm: MOCK_SWARM,
};

// ── Guard ──────────────────────────────────────────────────────────────────
export const MOCK_GUARD_STANDBY: GuardState = {
  connected: true,
  site: { name: SITE_CONFIG.name, polygon },
  alert: null,
  now: MOCK_NOW,
};

export const MOCK_GUARD_ALERT: GuardState = {
  connected: true,
  site: { name: SITE_CONFIG.name, polygon },
  alert: {
    alertId: "G-2026-0001-1",
    severity: "red",
    sentAt: iso(NOW - 4000),
    // measured centre 10 m from N1, rounded to 25 m; radius max(100, 40 rounded up to 50)
    locationPhrase: "Near the south-west fence",
    approx: offsetM(N1, 0, 0),
    radiusM: 100,
    state: "active",
    answer: null,
    updatedAt: iso(NOW - 4000),
    answeredAt: null,
    closedAt: null,
  },
  now: MOCK_NOW,
};

export const MOCK_GUARD_FRAMES: Record<string, GuardState> = {
  standby: MOCK_GUARD_STANDBY,
  alert: MOCK_GUARD_ALERT,
};

// ── Evidence package for 2026-0000 ─────────────────────────────────────────
export const MOCK_EVIDENCE_EXPORTED_AT = "2026-11-19T12:03:10Z";

export function mockEvidence(): EvidencePackage {
  const inc = closedSeed();
  const exportedAt = MOCK_EVIDENCE_EXPORTED_AT;
  inc.timeline = [...inc.timeline, tl(T(exportedAt), "export", "Evidence package exported")];
  const samples: EvidencePackage["samples"] = [];
  for (let ms = C0_FIRST; ms <= C0_CLOSED; ms += 5000) {
    const tS = (ms - RESET) / 1000;
    const claimed = circlePos(tS);
    const k = (ms - C0_FIRST) / 5000;
    const measured = offsetM(N1, -9 + ((k * 7) % 11) - 5, 4 + ((k * 5) % 9) - 4);
    samples.push({ t: iso(ms), claimed, measured, radiusM: 25 + (k % 3) * 5, gapM: distM(claimed, measured) });
  }
  return {
    incident: inc,
    pilot: { position: { ...N1 }, altitudeM: 14, locationType: "takeoff", etrsTm35fin: { n: 6674174, e: 379548 } },
    samples,
    exportedAt,
    exportedBy: "Operator · Control room",
    cerDraft: {
      detected: `${fmtDateTime(inc.firstHeardAt)}, by Peregryn passive Remote ID sensors at Otaniemi substation (4 nodes: 1 real, 3 simulated). Accepted by the alarm centre operator at ${fmtTime(inc.acceptedAt!)}.`,
      nature: `A multirotor drone (Remote ID TESTBENCH0001) flew inside the 300 m protected zone for 3 min, ${fmtHeight(20)}, closest ${fmtDistance(inc.measuredDistanceToSiteM)} from the site fence. All Remote ID checks passed.`,
      likelyCause: "Harmless or authorised flight (alarm centre close reason).",
      dueBy: iso(C0_FIRST + 24 * 3600_000),
    },
    sensors: [
      { node: "N1", name: "Undergraduate Centre", simulated: false, packets: 1440, medianRssiDbm: -50 },
      { node: "N2", name: "NE fence", simulated: true, packets: 1412, medianRssiDbm: -97 },
      { node: "N3", name: "SE fence", simulated: true, packets: 1398, medianRssiDbm: -101 },
      { node: "N4", name: "NW fence", simulated: true, packets: 1421, medianRssiDbm: -95 },
    ],
    checks: inc.checks,
    site: { name: SITE_CONFIG.name, address: SITE_CONFIG.address },
  };
}
