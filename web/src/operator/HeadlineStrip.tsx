import { WifiOff } from "lucide-react";
import type { Incident, OperatorState } from "../contract";
import { fmtInt } from "../contract";
import type { Conn } from "../lib/socket";
import { timerView } from "../lib/incidents";
import { IC, SeverityLabel } from "./common";

export function HeadlineStrip({
  state,
  conn,
  top,
  dataNow,
}: {
  state: OperatorState | null;
  conn: Conn;
  top: Incident | null;
  dataNow: number;
}) {
  const perf = performance.now();
  if (conn.status === "lost" && conn.lostAtPerf != null) {
    const age = Math.floor((perf - conn.lostAtPerf) / 1000);
    return (
      <div className="headline headline-error" role="alert">
        <WifiOff {...IC} />
        <span className="headline-text t-headline">
          Connection to the hub lost {fmtInt(age)} s ago. Data on screen is frozen.
        </span>
      </div>
    );
  }
  if (!state) {
    // Loading: no headline sentence until the first state arrives (max 3 s), then say the hub can't be reached.
    const waited = perf - conn.startedPerf;
    if (waited < 3000) return <div className="headline" aria-busy="true" />;
    return (
      <div className="headline headline-error" role="alert">
        <WifiOff {...IC} />
        {/* PARALLAX-QUESTION: 6.1 Error covers a connection that was lost; a hub that never answered has no
            "lost {age} s ago". Same strip, wording without the age. */}
        <span className="headline-text t-headline">No connection to the hub. Retrying every 2 s.</span>
      </div>
    );
  }
  const timer = top ? timerView(top, dataNow) : null;
  const reconnected = conn.reconnectedAtPerf != null && perf - conn.reconnectedAtPerf < 3000;
  return (
    <div className="headline" aria-live="polite">
      {top && <SeverityLabel severity={top.severity} size="strip" />}
      <span className="headline-text t-headline">{state.headline}</span>
      {reconnected && <span className="headline-reconnected t-small">Reconnected</span>}
      {timer && <span className={`headline-timer t-timer num timer-${timer.tone}`}>{timer.text}</span>}
    </div>
  );
}
