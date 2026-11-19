import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Map as MapIcon } from "lucide-react";
import type { CloseReason, Incident } from "../contract";
import { activeIncidents, closedIncidents, topIncident } from "../lib/incidents";
import { attachAudioUnlock, playTwoTone } from "../lib/sound";
import { useTick } from "../lib/socket";
import { MapView } from "../map/MapView";
import { droneSvg } from "../map/glyphs";
import { AlarmList, type ListTab } from "./AlarmList";
import { IC, TopBar } from "./common";
import { CloseDialog, DemoControls, PoliceDialog } from "./Dialogs";
import { HeadlineStrip } from "./HeadlineStrip";
import { IncidentPanel, primaryAction } from "./IncidentPanel";
import { StatusBar } from "./StatusBar";
import { useOperator } from "./useOperator";

const Scene3D = lazy(() => import("../map/Scene3D"));

const HIGHLIGHT_KEY = "peregryn.highlightNode";

function MapToolbar({ mode, onMode }: { mode: "2d" | "3d"; onMode: (m: "2d" | "3d") => void }) {
  return (
    <div className="map-toolbar" role="toolbar" aria-label="Map">
      <div className="seg" role="group" aria-label="View">
        <button className="seg-btn t-small" aria-pressed={mode === "2d"} onClick={() => onMode("2d")}>
          <MapIcon {...IC} />
          2D
        </button>
        <button className="seg-btn t-small" aria-pressed={mode === "3d"} onClick={() => onMode("3d")}>
          <Box {...IC} />
          3D
        </button>
      </div>
      <label className="layer t-small" title="Always on">
        <input type="checkbox" checked disabled readOnly />
        Remote ID
      </label>
      <label className="layer t-small is-later">
        <input type="checkbox" disabled />
        RF fingerprint · coming later
      </label>
      <label className="layer t-small is-later">
        <input type="checkbox" disabled />
        Acoustic · coming later
      </label>
    </div>
  );
}

function Legend() {
  return (
    <div className="map-legend t-small" aria-label="Legend">
      <span className="legend-item">
        <span className="lg-measured" aria-hidden="true" />
        Measured by our sensors
      </span>
      <span className="legend-item">
        <span className="lg-claimed" aria-hidden="true" dangerouslySetInnerHTML={{ __html: droneSvg(16) }} />
        Claimed by Remote ID
      </span>
      <span className="legend-item">
        <span className="mk-node mk-node-real" aria-hidden="true" />
        Real node
      </span>
      <span className="legend-item">
        <span className="mk-node mk-node-sim" aria-hidden="true" />
        Simulated node
      </span>
    </div>
  );
}

export function Live() {
  const src = useOperator();
  const { state, conn, actions } = src;
  useTick(500);
  const frozen = conn.status === "lost";
  const now = src.dataNow();
  const loading = !state;

  const [tab, setTab] = useState<ListTab>("active");
  const [mobileTab, setMobileTab] = useState<"alarms" | "incident">("incident");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fitSeq, setFitSeq] = useState(0);
  const [dialog, setDialog] = useState<null | "police" | "close">(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [mode, setMode] = useState<"2d" | "3d">("2d");
  const [actionError, setActionError] = useState<string | null>(null);
  const [highlightNode] = useState<string | null>(() => {
    try {
      const v = sessionStorage.getItem(HIGHLIGHT_KEY);
      sessionStorage.removeItem(HIGHLIGHT_KEY);
      return v;
    } catch {
      return null;
    }
  });

  const incidents = state?.incidents ?? [];
  const active = useMemo(() => activeIncidents(incidents), [incidents]);
  const closed = useMemo(() => closedIncidents(incidents), [incidents]);
  const top = useMemo(() => topIncident(incidents), [incidents]);
  // When nothing is selected, the top incident is selected, so keyboard actions always have a target.
  const selected: Incident | null = incidents.find((i) => i.id === selectedId) ?? top;

  // Alert: a new or escalated incident plays the two-tone once; the tab title counts unaccepted alarms.
  const seen = useRef<Map<string, string> | null>(null);
  useEffect(() => attachAudioUnlock(), []);
  useEffect(() => {
    if (!state) return;
    const cur = new Map(state.incidents.filter((i) => i.state === "new").map((i) => [i.id, i.receivedAt]));
    if (seen.current) {
      for (const [id, at] of cur) if (seen.current.get(id) !== at) {
        playTwoTone();
        break;
      }
    }
    seen.current = cur;
    const n = cur.size;
    document.title = n > 0 ? `(${n}) Peregryn` : "Peregryn";
  }, [state]);
  useEffect(() => () => void (document.title = "Peregryn"), []);

  const select = useCallback((id: string, fit: boolean) => {
    setSelectedId(id);
    setActionError(null);
    setMobileTab("incident");
    if (fit) setFitSeq((n) => n + 1);
  }, []);

  const run = useCallback(async (p: Promise<string | null>, what: string) => {
    const err = await p;
    setActionError(err ? `Couldn't ${what}: ${err}.` : null);
  }, []);

  const openEvidence = useCallback(
    (i: Incident) => {
      window.open(`/evidence/${encodeURIComponent(i.id)}${src.mock ? "?mock=1" : ""}`, "_blank");
    },
    [src.mock],
  );

  const doAccept = useCallback((i: Incident) => run(actions.accept(i.id), "accept"), [actions, run]);
  const doDispatch = useCallback((i: Incident) => run(actions.dispatch(i.id), "dispatch the guard"), [actions, run]);
  const doPolice = (i: Incident, criteria: string[]) => {
    setDialog(null);
    void run(actions.police(i.id, criteria), "record the police notification");
  };
  const doClose = (i: Incident, reason: CloseReason, note: string) => {
    setDialog(null);
    void run(actions.close(i.id, reason, note || undefined), "close the incident");
  };

  const canAct = !!selected && !frozen;
  const accepted = !!selected && selected.state !== "new" && selected.state !== "closed";

  // Keyboard: A, D, P, C, E, ↑/↓, Esc (dialogs handle Esc), Shift+D demo controls.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "D" && e.shiftKey) {
        e.preventDefault();
        setDemoOpen((o) => !o);
        return;
      }
      if (dialog) return;
      const key = e.key.toLowerCase();
      if (key === "arrowdown" || key === "arrowup") {
        const list = tab === "active" ? active : closed;
        if (!list.length) return;
        e.preventDefault();
        const idx = list.findIndex((i) => i.id === selected?.id);
        const next = key === "arrowdown" ? Math.min(list.length - 1, idx + 1) : Math.max(0, idx - 1);
        select(list[next < 0 ? 0 : next].id, true);
        return;
      }
      if (!selected || e.shiftKey) return;
      if (key === "e") {
        e.preventDefault();
        openEvidence(selected);
        return;
      }
      if (!canAct) return;
      const primary = primaryAction(selected, now);
      if (key === "a" && primary.kind === "accept") {
        e.preventDefault();
        void doAccept(selected);
      } else if (key === "d" && primary.kind === "dispatch") {
        e.preventDefault();
        void doDispatch(selected);
      } else if (key === "p" && accepted) {
        e.preventDefault();
        setDialog("police");
      } else if (key === "c" && accepted) {
        e.preventDefault();
        setDialog("close");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog, tab, active, closed, selected, canAct, accepted, now, select, openEvidence, doAccept, doDispatch]);

  const lastClosed = closed[0] ?? null;
  const frozenForS = frozen && conn.lostAtPerf != null ? Math.floor((performance.now() - conn.lostAtPerf) / 1000) : 0;

  const onModeChange = (m: "2d" | "3d") => setMode(m);

  return (
    <div className={`live${frozen ? " frozen" : ""}`} data-mobile-tab={mobileTab}>
      <TopBar active="live" now={src.hubNow} />
      <HeadlineStrip state={state} conn={conn} top={top} dataNow={now} />
      <div className="live-body">
        <div className="col-alarms">
          <AlarmList
            active={active}
            closed={closed}
            tab={tab}
            onTab={setTab}
            selectedId={selected?.id ?? null}
            onSelect={(id) => select(id, true)}
            now={now}
            loading={loading}
          />
        </div>
        <div className="col-map">
          {mode === "2d" ? (
            <MapView
              state={state}
              selected={selected}
              fitSeq={fitSeq}
              now={now}
              frozen={frozen}
              highlightNode={highlightNode}
              onSelect={select}
            />
          ) : (
            <Suspense fallback={<div className="map-canvas" />}>
              <Scene3D state={state} selected={selected} frozen={frozen} now={now} />
            </Suspense>
          )}
          <MapToolbar mode={mode} onMode={onModeChange} />
          {mode === "2d" && <Legend />}
          {dialog === "police" && selected && <PoliceDialog onCancel={() => setDialog(null)} onSubmit={(c) => doPolice(selected, c)} />}
          {dialog === "close" && selected && (
            <CloseDialog onCancel={() => setDialog(null)} onSubmit={(r, n) => doClose(selected, r, n)} />
          )}
          {demoOpen && (
            <DemoControls
              scenario={state?.scenario ?? null}
              stoppedNodes={state?.demo?.stoppedNodes ?? []}
              onScenario={(n) => void run(actions.scenario(n), "switch the scenario")}
              onNode={(node, stopped) => void run(actions.node(node, stopped), `${stopped ? "stop" : "start"} ${node}`)}
              onReset={() => {
                setSelectedId(null);
                setTab("active");
                void run(actions.reset(), "reset the demo");
              }}
              onHide={() => setDemoOpen(false)}
            />
          )}
        </div>
        <div className="mobile-tabs" role="tablist" aria-label="Panels">
          <button role="tab" className="t-body" aria-selected={mobileTab === "alarms"} onClick={() => setMobileTab("alarms")}>
            Alarms
          </button>
          <button role="tab" className="t-body" aria-selected={mobileTab === "incident"} onClick={() => setMobileTab("incident")}>
            Incident
          </button>
        </div>
        <div className="col-panel">
          <IncidentPanel
            incident={selected}
            lastClosed={lastClosed}
            now={now}
            loading={loading}
            error={actionError}
            onAccept={() => selected && canAct && void doAccept(selected)}
            onDispatch={() => selected && canAct && void doDispatch(selected)}
            onPolice={() => canAct && setDialog("police")}
            onClose={() => canAct && setDialog("close")}
            onEvidence={() => selected && openEvidence(selected)}
          />
        </div>
      </div>
      <StatusBar state={state} frozenForS={frozenForS} />
    </div>
  );
}
