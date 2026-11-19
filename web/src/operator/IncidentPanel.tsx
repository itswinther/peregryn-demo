import { Check as CheckIcon, Lock, TriangleAlert } from "lucide-react";
import type { Incident } from "../contract";
import {
  DASH,
  GUARD_ANSWER_TEXT,
  fmtDistance,
  fmtHeading,
  fmtHeardBy,
  fmtHeight,
  fmtLatLon,
  fmtSpeed,
  fmtTime,
  fmtTimeHm,
} from "../contract";
import { closeReasonLabel, countJumps, isLost, stateText, timerView } from "../lib/incidents";
import { IC, SeverityLabel } from "./common";

export type Primary =
  | { kind: "accept"; label: "Accept"; key: "A" }
  | { kind: "dispatch"; label: "Dispatch guard"; key: "D" }
  | { kind: "closeIncident"; label: "Close incident"; key: "C" }
  | { kind: "closeLost"; label: "Close…"; key: "C" }
  | { kind: "waiting"; text: string }
  | { kind: "none" };

/** 6.1 Primary action, with the contract's Lost-contact rule (while "new" the primary stays Accept). */
export function primaryAction(i: Incident, now: number): Primary {
  const lost = isLost(i, now);
  switch (i.state) {
    case "new":
      return { kind: "accept", label: "Accept", key: "A" };
    case "accepted":
      return lost ? { kind: "closeLost", label: "Close…", key: "C" } : { kind: "dispatch", label: "Dispatch guard", key: "D" };
    case "guard_dispatched":
      return lost
        ? { kind: "closeLost", label: "Close…", key: "C" }
        : {
            kind: "waiting",
            text: `Guard notified ${i.guard.dispatchedAt ? fmtTime(i.guard.dispatchedAt) : ""} · waiting for answer`,
          };
    case "guard_answered":
      return { kind: "closeIncident", label: "Close incident", key: "C" };
    default:
      return { kind: "none" };
  }
}

const STATUS_TEXT = { ground: "On ground", airborne: "Airborne", emergency: "Emergency" } as const;

export function IncidentPanel({
  incident,
  lastClosed,
  now,
  loading,
  error,
  onAccept,
  onDispatch,
  onPolice,
  onClose,
  onEvidence,
}: {
  incident: Incident | null;
  lastClosed: Incident | null;
  now: number;
  loading: boolean;
  error: string | null;
  onAccept: () => void;
  onDispatch: () => void;
  onPolice: () => void;
  onClose: () => void;
  onEvidence: () => void;
}) {
  if (loading) {
    return (
      <section className="panel" aria-label="Incident">
        <p className="empty-note t-body">Connecting to hub…</p>
      </section>
    );
  }
  if (!incident) {
    return (
      <section className="panel" aria-label="Incident">
        <div className="panel-pad">
          <h2 className="t-title">Select an alarm</h2>
          {lastClosed && (
            <p className="t-body muted">
              Last closed: <span className="t-data">{lastClosed.id}</span> ·{" "}
              <span className="t-data">{lastClosed.uasId}</span> · {lastClosed.closedAt ? fmtTimeHm(lastClosed.closedAt) : ""} ·{" "}
              {closeReasonLabel(lastClosed)}
            </p>
          )}
        </div>
      </section>
    );
  }

  const i = incident;
  const primary = primaryAction(i, now);
  const timer = timerView(i, now);
  const accepted = i.state !== "new" && i.state !== "closed";
  const closePrimary = primary.kind === "closeIncident" || primary.kind === "closeLost";
  const lost = isLost(i, now);
  const jumps = countJumps(i.claimed.track);

  return (
    <section className="panel scroll" aria-label="Incident">
      <div className="panel-pad">
        <div className="inc-head">
          <span className="inc-uas t-title mono" title={i.uasId}>
            {i.uasId}
          </span>
          <span className="t-data muted">{i.id}</span>
        </div>

        <div className="inc-banner">
          <SeverityLabel severity={i.severity} size="strip" />
          <span className="inc-state t-body">
            {stateText(i)}
            {lost && i.state !== "closed" ? " · Lost contact" : ""}
          </span>
          <span className={`inc-level t-small${i.level === "possible" ? " is-possible" : ""}`}>
            {i.level === "confirmed" ? "Confirmed" : "Possible"}
          </span>
        </div>
        <p className="inc-assessment t-title">{i.assessment}</p>
        {i.level === "possible" && <p className="inc-reason t-body">{i.levelReason}</p>}

        {timer && <p className={`inc-timer t-data num timer-${timer.tone}`}>{timer.text}</p>}
        {i.state === "closed" && (
          <p className="t-body">
            Closed {i.closedAt ? fmtTime(i.closedAt) : ""} · {closeReasonLabel(i)}
            {i.closeNote ? ` · ${i.closeNote}` : ""}
          </p>
        )}

        <div className="inc-actions">
          {primary.kind === "accept" && (
            <button className="btn-primary" onClick={onAccept}>
              Accept · A
            </button>
          )}
          {primary.kind === "dispatch" && (
            <button className="btn-primary" onClick={onDispatch}>
              Dispatch guard · D
            </button>
          )}
          {closePrimary && (
            <button className="btn-primary" onClick={onClose}>
              {primary.label} · C
            </button>
          )}
          {primary.kind === "waiting" && <p className="inc-waiting t-body">{primary.text}</p>}
          {i.guard.answer && (
            <p className={`t-body${i.guard.answer === "sees" ? " ok" : ""}`}>
              Guard: {GUARD_ANSWER_TEXT[i.guard.answer]} {i.guard.answeredAt ? <span className="t-data">{fmtTime(i.guard.answeredAt)}</span> : null}
            </p>
          )}
          {i.police && (
            <p className="t-body">
              Police notified (112) <span className="t-data">{fmtTime(i.police.notifiedAt)}</span> · criteria:{" "}
              {i.police.criteria.join(", ")}
            </p>
          )}
          <div className="inc-secondary">
            <button className="btn-outline" disabled={!accepted} onClick={onPolice}>
              Notify police… · P
            </button>
            {!closePrimary && (
              <button className="btn-outline" disabled={!accepted} onClick={onClose}>
                Close… · C
              </button>
            )}
            <button className="btn-outline" onClick={onEvidence}>
              Evidence package · E
            </button>
          </div>
          {error && <p className="t-body inc-error">{error}</p>}
        </div>

        <h3 className="t-title section-title">Checks</h3>
        <ul className="checks">
          {i.checks.map((c) => (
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

        <table className="cvm t-body">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Value</span>
              </th>
              <th scope="col" className="t-small">
                Claimed (Remote ID)
              </th>
              <th scope="col" className="t-small">
                Measured (sensors)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Position</th>
              <td className="t-data">
                {fmtLatLon(i.claimed.position, i.claimed.accuracyM)}
                {jumps >= 2 && (
                  <span className="cvm-note t-small muted">
                    Jumps back and forth: {jumps} jumps in 60 s (see PHYS)
                  </span>
                )}
              </td>
              <td className="t-data">{i.measured ? fmtLatLon(i.measured.position, i.measured.radiusM) : DASH}</td>
            </tr>
            <tr>
              <th scope="row">Distance to site</th>
              <td className="t-data">{fmtDistance(i.claimedDistanceToSiteM)}</td>
              <td className="t-data">{fmtDistance(i.measuredDistanceToSiteM)}</td>
            </tr>
            <tr>
              <th scope="row">Height</th>
              <td className="t-data">{fmtHeight(i.claimed.heightM, i.claimed.heightRef).replace("-", "\u2011")}</td>
              <td className="t-data">{DASH}</td>
            </tr>
            <tr>
              <th scope="row">Speed</th>
              <td className="t-data">{fmtSpeed(i.claimed.speedMs)}</td>
              <td className="t-data">{DASH}</td>
            </tr>
            <tr>
              <th scope="row">Heading</th>
              <td className="t-data">{fmtHeading(i.claimed.headingDeg)}</td>
              <td className="t-data">{DASH}</td>
            </tr>
            <tr>
              <th scope="row">Heard by</th>
              <td className="t-data">{DASH}</td>
              <td className="t-data">{fmtHeardBy(i.heardBy)}</td>
            </tr>
          </tbody>
        </table>

        <h3 className="t-title section-title">Remote ID</h3>
        <dl className="rid">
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
          <dt>Status</dt>
          <dd>{i.claimed.status ? STATUS_TEXT[i.claimed.status] : DASH}</dd>
          <dt>Pilot</dt>
          <dd className="rid-pilot">
            <Lock {...IC} />
            In evidence package (police only)
          </dd>
        </dl>

        <h3 className="t-title section-title">Timeline</h3>
        <ol className="timeline">
          {i.timeline.map((e, k) => (
            <li key={k} className={e.kind === "guard_answer" && e.answer === "sees" ? "ok" : undefined}>
              <span className="t-data">{fmtTime(e.t)}</span>
              <span className="t-body">{e.text}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
