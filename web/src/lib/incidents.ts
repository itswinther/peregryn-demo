import type { Incident, IncidentState } from "../contract";
import { distM } from "./geo";
import { CLOSE_REASONS, LOST_AFTER_S, STALE_AFTER_S, ACCEPT_TARGET_S, fmtAge } from "../contract";

// Default sort, contract section 4: open first; unaccepted first; red before amber;
// among unaccepted the oldest receivedAt first, among the rest the newest first.
export function sortIncidents(list: Incident[]): Incident[] {
  return [...list].sort((a, b) => {
    const ac = a.state === "closed" ? 1 : 0;
    const bc = b.state === "closed" ? 1 : 0;
    if (ac !== bc) return ac - bc;
    const an = a.state === "new" ? 0 : 1;
    const bn = b.state === "new" ? 0 : 1;
    if (an !== bn) return an - bn;
    const as = a.severity === "red" ? 0 : 1;
    const bs = b.severity === "red" ? 0 : 1;
    if (as !== bs) return as - bs;
    const ta = Date.parse(a.receivedAt);
    const tb = Date.parse(b.receivedAt);
    if (a.state === "new") return ta - tb;
    return tb - ta;
  });
}

export function activeIncidents(list: Incident[]): Incident[] {
  return sortIncidents(list.filter((i) => i.state !== "closed"));
}

/** Closed today, newest close first. */
export function closedIncidents(list: Incident[]): Incident[] {
  return list
    .filter((i) => i.state === "closed")
    .sort((a, b) => Date.parse(b.closedAt ?? b.lastHeardAt) - Date.parse(a.closedAt ?? a.lastHeardAt));
}

export function topIncident(list: Incident[]): Incident | null {
  return activeIncidents(list)[0] ?? null;
}

export function sinceS(iso: string, nowMs: number): number {
  return (nowMs - Date.parse(iso)) / 1000;
}

export function isStale(i: Incident, nowMs: number): boolean {
  return i.state !== "closed" && sinceS(i.lastHeardAt, nowMs) >= STALE_AFTER_S;
}
export function isLost(i: Incident, nowMs: number): boolean {
  return i.state !== "closed" && sinceS(i.lastHeardAt, nowMs) >= LOST_AFTER_S;
}

export const STATE_TEXT: Record<IncidentState, string> = {
  new: "New",
  accepted: "Accepted",
  guard_dispatched: "Guard dispatched",
  guard_answered: "Guard answered",
  closed: "Closed",
};

export function stateText(i: Incident): string {
  if (i.state === "new" && i.escalated) return "New · escalated";
  return STATE_TEXT[i.state];
}

export function closeReasonLabel(i: Incident): string {
  return CLOSE_REASONS.find((r) => r.reason === i.closeReason)?.label ?? "";
}

export type TimerView = { text: string; tone: "normal" | "overdue" | "muted" };

/** 6.1 Timer: "Waiting m:ss" while New; "Overdue m:ss" in `alarm` after the target; "Accepted in m:ss" after. */
export function timerView(i: Incident, nowMs: number): TimerView | null {
  if (i.state === "new") {
    const s = sinceS(i.receivedAt, nowMs);
    if (s >= ACCEPT_TARGET_S[i.severity]) return { text: `Overdue ${fmtAge(s)}`, tone: "overdue" };
    return { text: `Waiting ${fmtAge(s)}`, tone: "normal" };
  }
  if (i.acceptedBy === "demo_seed") return { text: "Accepted · demo seed", tone: "muted" };
  if (i.acceptedAt) return { text: `Accepted in ${fmtAge(sinceS(i.receivedAt, Date.parse(i.acceptedAt)))}`, tone: "muted" };
  return null;
}

// F1/F2: the PHYS limit. Two consecutive claimed points further apart than this speed allows are a jump:
// the track is broken there, and the number of jumps is stated under the claimed position.
export const JUMP_SPEED_MS = 100;

type TrackPoint = Incident["claimed"]["track"][number];

function isJump(a: TrackPoint, b: TrackPoint): boolean {
  const dt = Math.max(0.001, (Date.parse(b.t) - Date.parse(a.t)) / 1000);
  return distM(a.position, b.position) / dt > JUMP_SPEED_MS;
}

/** Runs of physically plausible consecutive points (each run is drawn as its own line). */
export function trackRuns(track: TrackPoint[]): TrackPoint[][] {
  const runs: TrackPoint[][] = [];
  let cur: TrackPoint[] = [];
  for (let k = 0; k < track.length; k++) {
    if (k > 0 && isJump(track[k - 1], track[k])) {
      runs.push(cur);
      cur = [];
    }
    cur.push(track[k]);
  }
  if (cur.length) runs.push(cur);
  return runs;
}

/** Jumps faster than JUMP_SPEED_MS in the claimed track (the contract keeps the last 60 s). */
export function countJumps(track: TrackPoint[]): number {
  let n = 0;
  for (let k = 1; k < track.length; k++) if (isJump(track[k - 1], track[k])) n++;
  return n;
}
