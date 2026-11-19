import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Circle, MapContainer, Polygon, TileLayer } from "react-leaflet";
import { ArrowUp, Check, CircleCheck, CircleSlash, TriangleAlert, WifiOff } from "lucide-react";
import type { GuardAlert, GuardAnswer, GuardAnswerRequest, GuardState, LatLon } from "../contract";
import { API, GUARD_ANSWER_TEXT, GUARD_STALE_AFTER_S, SITE_CONFIG, fmtInt, fmtTime, fmtTimeHm } from "../contract";
import { COLOR } from "../tokens";
import { MOCK_GUARD_FRAMES, MOCK_GUARD_STANDBY } from "../mock/state";
import { queryParam } from "../lib/route";
import { audioRunning, playTwoTone, unlockAudio } from "../lib/sound";
import { useHubSocket, useTick } from "../lib/socket";
import { offsetM } from "../lib/geo";
import { plainPrefix } from "../map/MapView";

/** lucide icon props in 6.4: 24 px, stroke 1.75. */
const GI = { size: 24, strokeWidth: 1.75, "aria-hidden": true } as const;
const isoS = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const ll = (p: LatLon): L.LatLngTuple => [p.lat, p.lon];

type Queued = { alertId: string; answer: GuardAnswer };

function useGuardSource() {
  const mockName = queryParam("mock");
  const mockFrame = mockName ? (MOCK_GUARD_FRAMES[mockName] ?? MOCK_GUARD_STANDBY) : null;
  const sock = useHubSocket<GuardState>(mockFrame ? null : API.wsGuard(), 12000);
  const [mockState, setMockState] = useState<{ data: GuardState; recvPerf: number } | null>(() =>
    mockFrame ? { data: structuredClone(mockFrame), recvPerf: performance.now() } : null,
  );
  const msg = mockState ?? sock.msg;
  const conn = mockFrame
    ? { status: "open" as const, everOpen: true, lostAtPerf: null, reconnectedAtPerf: null, startedPerf: 0 }
    : sock.conn;
  const msgRef = useRef(msg);
  msgRef.current = msg;
  const hubNow = useCallback(() => {
    const m = msgRef.current;
    return m ? Date.parse(m.data.now) + (performance.now() - m.recvPerf) : Date.now();
  }, []);

  const send = useCallback(
    async (q: Queued): Promise<boolean> => {
      if (mockFrame) {
        setMockState((s) => {
          if (!s || !s.data.alert) return s;
          const now = isoS(Date.parse(s.data.now) + (performance.now() - s.recvPerf));
          return {
            ...s,
            data: { ...s.data, alert: { ...s.data.alert, state: "answered", answer: q.answer, answeredAt: now, updatedAt: now } },
          };
        });
        return true;
      }
      try {
        const r = await fetch(API.guardAnswer(q.alertId), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answer: q.answer } satisfies GuardAnswerRequest),
        });
        if (!r.ok && r.status < 500) return true; // 404/409: the alert is gone or closed; nothing to resend
        if (!r.ok) return false;
        const a = (await r.json()) as GuardAlert;
        sock.setMsg((m) => (m ? { ...m, data: { ...m.data, alert: a } } : m));
        return true;
      } catch {
        return false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mockName],
  );
  return { state: msg?.data ?? null, conn, hubNow, send, mock: !!mockFrame };
}

function MiniMap({ alert, polygon, colour }: { alert: GuardAlert; polygon: LatLon[]; colour: string }) {
  const [map, setMap] = useState<L.Map | null>(null);
  useEffect(() => {
    if (!map) return;
    const r = alert.radiusM * 1.6;
    map.fitBounds(L.latLngBounds([ll(offsetM(alert.approx, -r, -r)), ll(offsetM(alert.approx, r, r))]));
  }, [map, alert.approx, alert.radiusM]);
  useEffect(() => {
    map?.invalidateSize();
  });
  return (
    <div className="g-map">
      <MapContainer
        ref={(m) => {
          plainPrefix(m);
          setMap(m);
        }}
        center={ll(alert.approx)}
        zoom={16}
        zoomSnap={1}
        zoomControl={false}
        attributionControl={true}
        doubleClickZoom={false}
        className="leaflet-map g-leaflet"
      >
        <TileLayer url={SITE_CONFIG.basemap.guard} attribution="© Esri · © OpenStreetMap contributors" maxNativeZoom={SITE_CONFIG.basemap.maxNativeZoom} maxZoom={SITE_CONFIG.basemap.maxZoom} />
        <Polygon positions={polygon.map(ll)} interactive={false} pathOptions={{ color: COLOR.gMuted, weight: 1.5, fill: false }} />
        <Circle
          center={ll(alert.approx)}
          radius={alert.radiusM}
          interactive={false}
          pathOptions={{ color: colour, weight: 2, fillColor: colour, fillOpacity: 0.2 }}
        />
      </MapContainer>
      <span className="g-north g-body" aria-label="North is up">
        <ArrowUp {...GI} />N
      </span>
    </div>
  );
}

function SeverityWord({ severity }: { severity: "red" | "amber" }) {
  return (
    <span className="g-sev g-place">
      {severity === "red" ? <TriangleAlert {...GI} /> : <CircleCheck {...GI} />}
      {severity === "red" ? "ID looks fake" : "ID valid"}
    </span>
  );
}

type Wake = { release(): Promise<void> } | null;

export function Guard() {
  const { state, conn, hubNow, send } = useGuardSource();
  useTick(1000);
  const [started, setStarted] = useState<number | null>(null);
  const [soundOk, setSoundOk] = useState(false);
  const [vibrateOk, setVibrateOk] = useState<boolean | null>(null);
  const [wakeOk, setWakeOk] = useState(false);
  const wake = useRef<Wake>(null);
  const [changing, setChanging] = useState<string | null>(null); // alertId being re-answered
  const [queue, setQueue] = useState<Queued | null>(null);
  const [localAnswer, setLocalAnswer] = useState<{ alertId: string; answer: GuardAnswer; at: number } | null>(null);
  const [closedSeen, setClosedSeen] = useState<{ alertId: string; at: number } | null>(null);
  const [receivedAt, setReceivedAt] = useState<Record<string, number>>({});

  const connected = conn.status === "open" && !!state;
  const now = hubNow();
  const alert = state?.alert ?? null;

  useEffect(() => {
    document.title = "Peregryn · Guard";
  }, []);

  // Wake Lock: requested on Start shift, re-requested when the page becomes visible again.
  const requestWake = useCallback(async () => {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<Wake & object> } };
      if (!nav.wakeLock) return;
      wake.current = await nav.wakeLock.request("screen");
      setWakeOk(true);
    } catch {
      setWakeOk(false);
    }
  }, []);
  useEffect(() => {
    if (!started) return;
    const on = () => document.visibilityState === "visible" && void requestWake();
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [started, requestWake]);

  const testSound = () => {
    unlockAudio();
    playTwoTone();
    window.setTimeout(() => setSoundOk(audioRunning()), 300);
  };
  const testVibrate = () => {
    try {
      setVibrateOk(typeof navigator.vibrate === "function" ? navigator.vibrate([400, 200, 400]) : false);
    } catch {
      setVibrateOk(false);
    }
  };
  const startShift = () => {
    unlockAudio();
    setSoundOk(audioRunning() || soundOk);
    window.setTimeout(() => setSoundOk(audioRunning()), 300);
    void requestWake();
    setStarted(hubNow());
  };

  // Remember when each alert first arrived on this phone (for the log).
  useEffect(() => {
    if (alert && receivedAt[alert.alertId] == null) setReceivedAt((r) => ({ ...r, [alert.alertId]: now }));
  }, [alert, receivedAt, now]);

  // Closed by the control room: show the closing line, then Standby after 10 s.
  useEffect(() => {
    if (alert?.state === "closed" && closedSeen?.alertId !== alert.alertId) setClosedSeen({ alertId: alert.alertId, at: performance.now() });
  }, [alert, closedSeen]);

  // Offline answers are queued and sent on reconnect.
  useEffect(() => {
    if (!queue || !connected) return;
    let cancelled = false;
    void send(queue).then((ok) => {
      if (!cancelled && ok) setQueue(null);
    });
    return () => {
      cancelled = true;
    };
  }, [queue, connected, send]);

  const answer = async (a: GuardAnswer) => {
    if (!alert) return;
    setChanging(null);
    setLocalAnswer({ alertId: alert.alertId, answer: a, at: hubNow() });
    const q = { alertId: alert.alertId, answer: a };
    if (!connected) {
      setQueue(q);
      return;
    }
    const ok = await send(q);
    if (!ok) setQueue(q);
  };

  const myAnswer = alert && localAnswer?.alertId === alert.alertId ? localAnswer : null;
  const answered = !!alert && (alert.answer != null || !!myAnswer);
  const view: "start" | "loading" | "standby" | "alert" | "reported" | "closed" = !started
    ? "start"
    : !state
      ? "loading"
      : !alert
        ? "standby"
        : alert.state === "closed"
          ? closedSeen && performance.now() - closedSeen.at > 10_000
            ? "standby"
            : "closed"
          : answered && changing !== alert.alertId
            ? "reported"
            : "alert";

  // Alert: vibration 400-200-400 and the two-tone every 3 s until answered ("Change my answer" doesn't vibrate).
  const ringing = view === "alert" && !answered;
  useEffect(() => {
    if (!ringing) return;
    const ring = () => {
      try {
        navigator.vibrate?.([400, 200, 400]);
      } catch {
        /* no vibration motor */
      }
      playTwoTone();
    };
    ring();
    const id = window.setInterval(ring, 3000);
    return () => {
      window.clearInterval(id);
      try {
        navigator.vibrate?.(0);
      } catch {
        /* ignore */
      }
    };
  }, [ringing]);

  // PARALLAX-QUESTION: 6.4 says the disconnected text is `g-text` on `g-caution`, which is light on amber
  // (unreadable); section 7 lists `g-bg` text on `g-caution` for this band. Used `g-bg`.
  const disconnectedBand =
    started && conn.status === "lost" ? (
      <div className="g-disconnected g-body" role="alert">
        <WifiOff {...GI} />
        Not connected: alerts won't arrive. Reconnecting…
      </div>
    ) : null;

  if (view === "start") {
    const items: [string, boolean | null, React.ReactNode][] = [
      ["Sound on", soundOk, <button key="s" className="g-test g-body" onClick={testSound}>Test sound</button>],
      [
        "Vibration works",
        vibrateOk,
        <button key="v" className="g-test g-body" onClick={testVibrate}>
          Test vibration
        </button>,
      ],
      ["Screen stays on", wakeOk, <span key="w" className="g-muted g-body">Asked when you start the shift</span>],
      ["Connected to control room", connected, null],
    ];
    return (
      <div className="guard">
        <div className="g-pad">
          <span className="g-wordmark">Peregryn</span>
          <h1 className="g-band g-heading">Start shift</h1>
          <p className="g-body g-muted">{state?.site.name ?? SITE_CONFIG.name}</p>
          <ul className="g-checklist">
            {items.map(([label, ok, action]) => (
              <li key={label} className="g-body">
                <span className="g-check-state">
                  {ok ? <Check {...GI} /> : <CircleSlash {...GI} className="g-muted" />}
                  <span>{label}</span>
                </span>
                {action}
                {label === "Connected to control room" && !connected && (
                  <span className="g-muted">Not connected yet: alerts won't arrive.</span>
                )}
                {label === "Vibration works" && vibrateOk === false && (
                  <span className="g-muted">This phone or browser can't vibrate.</span>
                )}
              </li>
            ))}
          </ul>
          <p className="g-body">Alerts can't sound until you start the shift.</p>
          <button className="g-btn g-btn-fill g-button" onClick={startShift}>
            Start shift
          </button>
        </div>
      </div>
    );
  }

  if (view === "loading") {
    return (
      <div className="guard">
        {disconnectedBand}
        <p className="g-pad g-body">Connecting to control room…</p>
      </div>
    );
  }

  if (view === "standby" || !alert) {
    return (
      <div className="guard">
        {disconnectedBand}
        <div className="g-pad">
          <span className="g-wordmark">Peregryn</span>
          {/* PARALLAX-QUESTION: 6.4 asks 24 px for "On patrol" and "Drone alert"; the type scale has no 24 px
              token (g-band is 28 px and names "Drone alert"). Used g-band for both. */}
          <h1 className="g-band g-heading">On patrol</h1>
          <p className="g-body">No drone alerts.</p>
          {connected && (
            <p className="g-body g-line">
              <Check {...GI} />
              Connected to control room
            </p>
          )}
          {started && (
            <p className="g-body g-muted">
              Shift started <span className="mono">{fmtTimeHm(isoS(started))}</span>
            </p>
          )}
        </div>
      </div>
    );
  }

  const sentAgo = Math.max(0, Math.floor((now - Date.parse(alert.sentAt)) / 1000));
  const staleS = (now - Date.parse(alert.updatedAt)) / 1000;
  const sevColour = alert.severity === "red" ? COLOR.gAlarm : COLOR.gCaution;
  const log = (
    <ol className="g-log g-body">
      <li>
        <span className="mono">{fmtTime(isoS(receivedAt[alert.alertId] ?? Date.parse(alert.sentAt)))}</span> Alert received
      </li>
      {(myAnswer || alert.answer) && (
        <li>
          <span className="mono">
            {myAnswer ? fmtTime(isoS(myAnswer.at)) : alert.answeredAt ? fmtTime(alert.answeredAt) : ""}
          </span>{" "}
          Answer: {GUARD_ANSWER_TEXT[(myAnswer?.answer ?? alert.answer)!]}
          {queue ? " · Sending…" : ""}
        </li>
      )}
    </ol>
  );

  if (view === "closed") {
    return (
      <div className="guard">
        {disconnectedBand}
        <div className="g-pad">
          <span className="g-wordmark">Peregryn</span>
          <h1 className="g-place g-heading">
            Alert closed by the control room at <span className="mono">{alert.closedAt ? fmtTime(alert.closedAt) : ""}</span>.
          </h1>
          {log}
        </div>
      </div>
    );
  }

  if (view === "reported") {
    const a = (myAnswer?.answer ?? alert.answer)!;
    const at = myAnswer ? isoS(myAnswer.at) : alert.answeredAt;
    return (
      <div className="guard">
        {disconnectedBand}
        <div className="g-pad g-reported">
          <Check size={48} strokeWidth={1.75} aria-hidden="true" />
          <h1 className="g-place">Reported: {GUARD_ANSWER_TEXT[a]}</h1>
          <p className="g-body mono">{at ? fmtTime(at) : ""}</p>
          <p className="g-body">{queue ? "Sending…" : "The control room has your answer."}</p>
          <button className="g-btn g-btn-outline g-body g-btn-48" onClick={() => setChanging(alert.alertId)}>
            Change my answer
          </button>
          {log}
        </div>
      </div>
    );
  }

  // Alert
  return (
    <div className="guard guard-alert">
      {disconnectedBand}
      <div className={`g-alert-band g-band-${alert.severity}`}>
        <span className="g-band">Drone alert</span>
        <SeverityWord severity={alert.severity} />
        <span className="g-body">
          Sent <span className="mono">{fmtTime(alert.sentAt)}</span> · {fmtInt(sentAgo)} s ago
        </span>
      </div>
      {staleS > GUARD_STALE_AFTER_S && (
        <p className="g-stale g-body">Last update {fmtInt(Math.floor(staleS / 60))} min ago</p>
      )}
      <div className="g-location">
        <p className="g-place">{alert.locationPhrase}</p>
        <p className="g-body">Within about {fmtInt(alert.radiusM)} m</p>
        <p className="g-body g-muted">Keep 150 m away. Don't look for the pilot.</p>
      </div>
      <MiniMap alert={alert} polygon={state?.site.polygon ?? [...SITE_CONFIG.polygon]} colour={sevColour} />
      <div className="g-answers">
        <button className="g-btn g-btn-fill g-button" onClick={() => void answer("sees")}>
          I can see it
        </button>
        <button className="g-btn g-btn-outline g-button" onClick={() => void answer("cannot_see")}>
          Can't see it
        </button>
      </div>
    </div>
  );
}

