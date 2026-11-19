import type { Incident, IncidentState } from "../contract";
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
  if (i.acceptedAt) return { text: `Accepted in ${fmtAge(sinceS(i.receivedAt, Date.parse(i.acceptedAt)))}`, tone: "muted" };
  return null;
}
