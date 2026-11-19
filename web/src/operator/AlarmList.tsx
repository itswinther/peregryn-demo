import type { Incident } from "../contract";
import { fmtAge, fmtTimeHm } from "../contract";
import { closeReasonLabel, isLost, isStale, sinceS, stateText } from "../lib/incidents";
import { SeverityLabel } from "./common";

export type ListTab = "active" | "closed";

function Line3({ i, now }: { i: Incident; now: number }) {
  if (i.state === "closed") return <span>{closeReasonLabel(i)}</span>;
  const pos = i.inZone ? "In zone" : "Outside zone";
  if (isLost(i, now)) return <span>Lost contact · last heard {fmtAge(sinceS(i.lastHeardAt, now))} ago</span>;
  if (isStale(i, now)) return <span>Last heard {fmtAge(sinceS(i.lastHeardAt, now))} ago</span>;
  return (
    <span>
      {pos} · <span className="num">{fmtAge(sinceS(i.receivedAt, now))}</span>
    </span>
  );
}

export function AlarmList({
  active,
  closed,
  tab,
  onTab,
  selectedId,
  onSelect,
  now,
  loading,
}: {
  active: Incident[];
  closed: Incident[];
  tab: ListTab;
  onTab: (t: ListTab) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  now: number;
  loading: boolean;
}) {
  const rows = tab === "active" ? active : closed;
  return (
    <section className="alarms" aria-label="Alarms">
      <div className="alarms-head">
        <h2 className="t-title">Alarms · {loading ? "…" : `${active.length} active`}</h2>
        <div className="seg" role="tablist" aria-label="Alarm list">
          <button role="tab" aria-selected={tab === "active"} className="seg-btn t-small" onClick={() => onTab("active")}>
            Active <span className="num">{active.length}</span>
          </button>
          <button role="tab" aria-selected={tab === "closed"} className="seg-btn t-small" onClick={() => onTab("closed")}>
            Closed today <span className="num">{closed.length}</span>
          </button>
        </div>
      </div>
      <div className="alarms-rows scroll" role="listbox" aria-label={tab === "active" ? "Active alarms" : "Closed today"}>
        {loading && <p className="empty-note t-body">Connecting to hub…</p>}
        {!loading && rows.length === 0 && (
          <p className="empty-note t-body">
            {tab === "active"
              ? `No active alarms. ${closed.length} closed today: see the Closed today tab.`
              : "No alarms closed today."}
          </p>
        )}
        {rows.map((i) => {
          const stale = isStale(i, now);
          return (
            <button
              key={i.id}
              role="option"
              aria-selected={i.id === selectedId}
              className={`alarm-row${i.id === selectedId ? " is-selected" : ""}${stale ? " is-stale" : ""}`}
              onClick={() => onSelect(i.id)}
              title={i.level === "possible" ? i.levelReason : undefined}
            >
              <span className="alarm-l1">
                <SeverityLabel severity={i.severity} size="row" />
                <span className="alarm-state t-small">
                  {i.state === "closed" && i.closedAt ? `Closed ${fmtTimeHm(i.closedAt)}` : stateText(i)}
                </span>
              </span>
              <span className="alarm-l2">
                <span className="alarm-uas t-data" title={i.uasId}>
                  {i.uasId}
                </span>
                <span className={`alarm-level t-small${i.level === "possible" ? " is-possible" : ""}`}>
                  {i.level === "confirmed" ? "Confirmed" : "Possible"}
                </span>
              </span>
              <span className="alarm-l3 t-small">
                <Line3 i={i} now={now} />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
