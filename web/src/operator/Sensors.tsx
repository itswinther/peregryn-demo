import { Check, CircleSlash } from "lucide-react";
import type { Node } from "../contract";
import { BOARD_STATUS_STALE_S, DASH, fmtAge, fmtInt } from "../contract";
import { navigate } from "../lib/route";
import { useTick } from "../lib/socket";
import { IC, TopBar } from "./common";
import { HeadlineStrip } from "./HeadlineStrip";
import { sensorSummary } from "./StatusBar";
import { useOperator } from "./useOperator";

function ago(iso: string | null, now: number): string {
  if (!iso) return DASH;
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  return s < 60 ? `${fmtInt(Math.floor(s))} s ago` : `${fmtAge(s)} ago`;
}

function boards(n: Node, now: number): string {
  if (n.simulated || !n.boards) return DASH;
  if (n.boardStatusAt) {
    const age = (now - Date.parse(n.boardStatusAt)) / 1000;
    if (age > BOARD_STATUS_STALE_S) return `Board status ${fmtInt(Math.floor(age))} s old`;
  }
  return `WiFi ${n.boards.wifi ?? "no status"} · BLE ${n.boards.ble ?? "no status"}`;
}

const COLS = ["Node", "Location", "Type", "Status", "Last packet", "Packets (5\u00a0min)", "Boards"];

export function Sensors() {
  const src = useOperator();
  const { state, conn } = src;
  useTick(500);
  const now = src.dataNow();
  const frozen = conn.status === "lost";
  const showStrip = frozen || (!state && performance.now() - conn.startedPerf > 3000);

  const open = (id: string) => {
    try {
      sessionStorage.setItem("peregryn.highlightNode", id);
    } catch {
      /* highlight is a convenience */
    }
    navigate("/");
  };

  let summary = "";
  if (state && state.nodes.length) {
    const s = sensorSummary(state);
    // F12: radios are the same on every node, so they are stated once here instead of in a column.
    const radios = [...new Set(state.nodes.map((n) => n.radios).filter(Boolean))];
    const radiosText = radios.length === 1 ? ` · All nodes: ${radios[0]}` : "";
    summary = `${s.receiving} of ${s.total} nodes receiving · ${s.real} real, ${s.sim} simulated${radiosText} · Remote ID only`;
  }

  return (
    <div className={`sensors-page${frozen ? " frozen" : ""}`}>
      <TopBar active="sensors" now={src.hubNow} />
      {showStrip && <HeadlineStrip state={null} conn={conn} top={null} dataNow={now} />}
      <main className="sensors-main">
        <p className="sensors-summary t-body">{state ? summary : !showStrip ? "Connecting to hub…" : ""}</p>
        {state && state.nodes.length === 0 ? (
          <p className="t-body">No sensor nodes configured. Add nodes in hub/site.json.</p>
        ) : (
          <table className="data-table sensors-table">
            <colgroup>
              <col style={{ width: "7%" }} />
              <col style={{ width: "21%" }} />
              <col style={{ width: "11%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "23%" }} />
            </colgroup>
            <thead>
              <tr>
                {COLS.map((c, k) => (
                  <th key={c} scope="col" className={`t-small${k === 5 ? " num-col" : ""}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!state &&
                [0, 1, 2, 3].map((k) => (
                  <tr key={k} className="skeleton-row" aria-hidden="true">
                    {COLS.map((c) => (
                      <td key={c}>
                        <span className="skeleton-bar" />
                      </td>
                    ))}
                  </tr>
                ))}
              {state?.nodes.map((n) => (
                <tr
                  key={n.id}
                  className={`clickable${n.receiving ? "" : " is-nodata"}`}
                  onClick={() => open(n.id)}
                  title="Show on the Live map"
                >
                  <td className="t-data">{n.id}</td>
                  <td className="truncate" title={n.name}>
                    {n.name}
                  </td>
                  <td>{n.simulated ? "Simulated" : "Real"}</td>
                  <td className="nowrap">
                    {n.receiving ? (
                      <span className="status-ok">
                        <Check {...IC} />
                        Receiving
                      </span>
                    ) : (
                      <span className="status-nodata t-headline">
                        <CircleSlash {...IC} />
                        No data
                      </span>
                    )}
                  </td>
                  <td className={`nowrap num${n.receiving ? "" : " t-headline"}`}>{ago(n.lastPacketAt, now)}</td>
                  <td className="num num-col">{fmtInt(n.packets5min)}</td>
                  <td>{boards(n, now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <h2 className="t-title later-title">Coming later</h2>
        <table className="data-table later-table">
          <tbody>
            {["RF fingerprinting", "Acoustic", "Repeat visits across sites"].map((r) => (
              <tr key={r}>
                <td>{r}</td>
                <td className="muted">Coming later</td>
              </tr>
            ))}
          </tbody>
        </table>
      </main>
    </div>
  );
}
