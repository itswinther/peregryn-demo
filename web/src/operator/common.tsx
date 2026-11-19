import { CircleCheck, TriangleAlert } from "lucide-react";
import type { Severity } from "../contract";
import { fmtDateTime, SITE_CONFIG } from "../contract";
import { navigate } from "../lib/route";
import { useTick } from "../lib/socket";

/** lucide icon props for operator screens: 16 px, stroke 1.75 (section 7 Icon set). */
export const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

const isoS = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

/** Severity label (6.1): icon + word, never colour alone. Sizes: strip/panel 28 px, row 22 px. */
export function SeverityLabel({ severity, size }: { severity: Severity; size: "strip" | "row" }) {
  const red = severity === "red";
  return (
    <span className={`sev sev-${severity} sev-${size}`}>
      {red ? <TriangleAlert {...IC} /> : <CircleCheck {...IC} />}
      <span>{red ? "ID looks fake" : "ID valid"}</span>
    </span>
  );
}

export function Clock({ now }: { now: () => number }) {
  useTick(250);
  return <span className="clock t-data num">{fmtDateTime(isoS(now()))}</span>;
}

export function TopBar({ active, now }: { active: "live" | "sensors"; now: () => number }) {
  const go = (path: string) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(path);
  };
  return (
    <header className="topbar">
      <span className="wordmark">Peregryn</span>
      <span className="topbar-site t-body">{SITE_CONFIG.label}</span>
      <nav className="topbar-tabs" aria-label="Screens">
        <a href="/" className="topbar-tab t-body" aria-current={active === "live" ? "page" : undefined} onClick={go("/")}>
          Live
        </a>
        <a
          href="/sensors"
          className="topbar-tab t-body"
          aria-current={active === "sensors" ? "page" : undefined}
          onClick={go("/sensors")}
        >
          Sensors
        </a>
      </nav>
      <span className="topbar-spacer" />
      <Clock now={now} />
      <span className="topbar-user t-small">Operator · Control room</span>
    </header>
  );
}
