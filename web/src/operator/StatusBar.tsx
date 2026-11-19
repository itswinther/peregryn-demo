import { CircleSlash } from "lucide-react";
import type { OperatorState } from "../contract";
import { fmtInt, fmtTime } from "../contract";
import { navigate } from "../lib/route";
import { IC } from "./common";

const SOURCE: Record<OperatorState["source"], string> = {
  "live+sim": "Live node + simulator",
  sim: "Simulator",
  replay: "Replay",
};

export function sensorSummary(state: OperatorState) {
  const total = state.nodes.length;
  const receiving = state.nodes.filter((n) => n.receiving).length;
  const real = state.nodes.filter((n) => !n.simulated).length;
  return { total, receiving, real, sim: total - real };
}

export function StatusBar({ state, frozenForS }: { state: OperatorState | null; frozenForS: number }) {
  const go = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    navigate("/sensors");
  };
  if (!state) {
    return (
      <footer className="statusbar t-small">
        <span>Remote ID broadcasters only</span>
        <span className="statusbar-spacer" />
        <a href="/sensors" onClick={go}>
          Sensors
        </a>
      </footer>
    );
  }
  const s = sensorSummary(state);
  const faults = state.nodes.filter((n) => !n.receiving);
  return (
    <footer className="statusbar t-small">
      <span>
        <span className={faults.length ? "statusbar-fault-text" : undefined}>
          Sensors <span className="num">{s.receiving}/{s.total}</span> receiving
        </span>{" "}
        ({s.real} real, {s.sim} simulated) · Remote ID
        broadcasters only · Data <span className="num">{fmtInt(state.dataAgeS + frozenForS)}</span> s old · Source:{" "}
        {SOURCE[state.source]}
      </span>
      {faults.map((n) => (
        <span key={n.id} className="statusbar-fault statusbar-fault-text">
          <CircleSlash {...IC} />
          {n.id} not receiving{n.lastPacketAt ? ` since ${fmtTime(n.lastPacketAt)}` : ""}
        </span>
      ))}
      <span className="statusbar-spacer" />
      <a href="/sensors" onClick={go}>
        Sensors
      </a>
    </footer>
  );
}
