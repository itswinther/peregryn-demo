import { useEffect, useRef, useState } from "react";
import type { CloseReason } from "../contract";
import { CLOSE_REASONS, POLICE_CRITERIA } from "../contract";

function Dialog({
  title,
  onCancel,
  children,
}: {
  title: string;
  onCancel: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input, textarea, button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className="dialog" role="dialog" aria-modal="false" aria-label={title} ref={ref}>
      <h2 className="t-title">{title}</h2>
      {children}
    </div>
  );
}

export function PoliceDialog({
  onCancel,
  onSubmit,
}: {
  onCancel: () => void;
  onSubmit: (criteria: string[]) => void;
}) {
  const [ticked, setTicked] = useState<string[]>([]);
  return (
    <Dialog title="Notify police (112)" onCancel={onCancel}>
      <fieldset className="dialog-fields">
        <legend className="t-small muted">Which police criterion applies?</legend>
        {POLICE_CRITERIA.map((c) => (
          <label key={c} className="choice t-body">
            <input
              type="checkbox"
              checked={ticked.includes(c)}
              onChange={(e) => setTicked((t) => (e.target.checked ? [...t, c] : t.filter((x) => x !== c)))}
            />
            {c}
          </label>
        ))}
      </fieldset>
      <p className="t-small muted">Police ask not to call 112 for every drone.</p>
      <p className="t-small muted">Peregryn doesn't call; it records that you notified the police.</p>
      <div className="dialog-buttons">
        <button className="btn-outline" onClick={onCancel}>
          Cancel · Esc
        </button>
        <button className="btn-primary btn-36" disabled={ticked.length === 0} onClick={() => onSubmit(ticked)}>
          Mark as notified
        </button>
      </div>
      {ticked.length === 0 && <p className="t-small muted dialog-hint">Tick at least one criterion.</p>}
    </Dialog>
  );
}

export function CloseDialog({
  onCancel,
  onSubmit,
}: {
  onCancel: () => void;
  onSubmit: (reason: CloseReason, note: string) => void;
}) {
  const [reason, setReason] = useState<CloseReason | null>(null);
  const [note, setNote] = useState("");
  return (
    <Dialog title="Close incident" onCancel={onCancel}>
      <fieldset className="dialog-fields">
        <legend className="t-small muted">Reason</legend>
        {CLOSE_REASONS.map((r) => (
          <label key={r.reason} className="choice t-body">
            <input type="radio" name="close-reason" checked={reason === r.reason} onChange={() => setReason(r.reason)} />
            {r.label}
          </label>
        ))}
      </fieldset>
      <label className="dialog-note t-small muted">
        Note (optional, 200 characters)
        <textarea className="t-body" maxLength={200} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="dialog-buttons">
        <button className="btn-outline" onClick={onCancel}>
          Cancel · Esc
        </button>
        <button className="btn-primary btn-36" disabled={!reason} onClick={() => reason && onSubmit(reason, note.trim())}>
          Close incident
        </button>
      </div>
    </Dialog>
  );
}

export function DemoControls({
  scenario,
  stoppedNodes,
  onScenario,
  onNode,
  onReset,
  onHide,
}: {
  scenario: number | null;
  stoppedNodes: string[];
  onScenario: (n: 0 | 1 | 2 | 3) => void;
  onNode: (node: string, stopped: boolean) => void;
  onReset: () => void;
  onHide: () => void;
}) {
  const names = ["Normal", "Teleport", "Far away", "Swarm"] as const;
  const n3Stopped = stoppedNodes.includes("N3");
  return (
    <div className="demo-controls" role="region" aria-label="Demo controls">
      <div className="demo-head">
        <h2 className="t-title">Demo controls</h2>
        <button className="btn-text t-small" onClick={onHide}>
          Hide · Shift+D
        </button>
      </div>
      <div className="demo-row">
        {names.map((name, n) => (
          <button
            key={n}
            className="btn-outline btn-small"
            aria-pressed={scenario === n}
            onClick={() => onScenario(n as 0 | 1 | 2 | 3)}
          >
            {n} {name}
          </button>
        ))}
      </div>
      <div className="demo-row">
        <button className="btn-outline btn-small" onClick={() => onNode("N3", !n3Stopped)}>
          {n3Stopped ? "Start N3" : "Stop N3"}
        </button>
        <button className="btn-outline btn-small" onClick={onReset}>
          Reset demo
        </button>
      </div>
    </div>
  );
}
