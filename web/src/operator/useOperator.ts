import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CloseReason,
  CloseRequest,
  DemoNodeRequest,
  DispatchRequest,
  Incident,
  OperatorState,
  PoliceRequest,
  ScenarioRequest,
  TimelineEntry,
} from "../contract";
import { API, GUARD_ID, CLOSE_REASONS, NODE_NO_DATA_AFTER_S } from "../contract";
import { MOCK_OPERATOR_FRAMES, MOCK_SEED, MOCK_TELEPORT, MOCK_SWARM } from "../mock/state";
import { useHubSocket, type Conn } from "../lib/socket";
import { queryParam } from "../lib/route";

export interface OperatorActions {
  accept(id: string): Promise<string | null>;
  dispatch(id: string): Promise<string | null>;
  police(id: string, criteria: string[]): Promise<string | null>;
  close(id: string, reason: CloseReason, note?: string): Promise<string | null>;
  scenario(n: 0 | 1 | 2 | 3): Promise<string | null>;
  reset(): Promise<string | null>;
  node(node: string, stopped: boolean): Promise<string | null>;
}

export interface OperatorSource {
  state: OperatorState | null;
  conn: Conn;
  mock: string | null;
  /** Hub clock in ms, advanced locally since the last message. Keeps running when the hub is lost (top-bar clock). */
  hubNow(): number;
  /** Clock for ages and timers: frozen at the moment the connection was lost ("Data on screen is frozen"). */
  dataNow(): number;
  actions: OperatorActions;
}

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

async function post<T>(url: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!r.ok) {
      let detail = `${r.status}`;
      try {
        const j = (await r.json()) as { detail?: unknown };
        if (typeof j.detail === "string") detail = j.detail;
      } catch {
        /* keep status */
      }
      return { ok: false, error: detail };
    }
    return { ok: true, data: (await r.json()) as T };
  } catch {
    return { ok: false, error: "the hub is not reachable" };
  }
}

function patchIncident(s: OperatorState, inc: Incident): OperatorState {
  return { ...s, incidents: s.incidents.map((i) => (i.id === inc.id ? inc : i)) };
}

export function useOperator(): OperatorSource {
  const mockName = queryParam("mock");
  const mockFrame = mockName ? (MOCK_OPERATOR_FRAMES[mockName] ?? MOCK_SEED) : null;
  const silent = queryParam("silent") === "1"; // mock only: stop refreshing lastHeardAt, to see Stale / Lost contact
  const lostAfter = queryParam("lost"); // mock only: simulate losing the hub after N seconds

  const sock = useHubSocket<OperatorState>(mockFrame ? null : API.wsOperator, 3000);

  // Local copy of the newest state, so an action's response shows before the next WebSocket frame.
  const [local, setLocal] = useState<{ state: OperatorState; recvPerf: number } | null>(null);
  const [mockConn, setMockConn] = useState<Conn | null>(() =>
    mockFrame
      ? { status: "open", everOpen: true, lostAtPerf: null, reconnectedAtPerf: null, startedPerf: performance.now() }
      : null,
  );

  useEffect(() => {
    if (sock.msg) setLocal({ state: sock.msg.data, recvPerf: sock.msg.recvPerf });
  }, [sock.msg]);

  // Mock hub: advances `now` every 500 ms and keeps open incidents heard, like the hub's 500 ms frames.
  const mockRef = useRef<{ base: number; startPerf: number } | null>(null);
  useEffect(() => {
    if (!mockFrame) return;
    const startPerf = performance.now();
    mockRef.current = { base: Date.parse(mockFrame.now), startPerf };
    setLocal({ state: structuredClone(mockFrame), recvPerf: startPerf });
    let lost = false;
    const lostTimer =
      lostAfter != null
        ? window.setTimeout(() => {
            lost = true;
            setMockConn((c) => c && { ...c, status: "lost", lostAtPerf: performance.now() });
          }, Number(lostAfter) * 1000)
        : undefined;
    const id = window.setInterval(() => {
      if (lost) return;
      const perf = performance.now();
      const nowMs = Date.parse(mockFrame.now) + (perf - startPerf);
      const now = iso(nowMs);
      setLocal((cur) => {
        if (!cur) return cur;
        const s = cur.state;
        return {
          recvPerf: perf,
          state: {
            ...s,
            now,
            incidents: s.incidents.map((i) => (i.state === "closed" || silent ? i : { ...i, lastHeardAt: now })),
            nodes: s.nodes.map((n) =>
              s.demo.stoppedNodes.includes(n.id)
                ? { ...n, receiving: nowMs - Date.parse(n.lastPacketAt ?? now) < NODE_NO_DATA_AFTER_S * 1000 }
                : { ...n, lastPacketAt: now, boardStatusAt: n.boardStatusAt ? now : n.boardStatusAt },
            ),
          },
        };
      });
    }, 500);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(lostTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mockName]);

  const conn = mockConn ?? sock.conn;
  const connRef = useRef(conn);
  connRef.current = conn;
  const localRef = useRef(local);
  localRef.current = local;

  const hubNow = useCallback(() => {
    const l = localRef.current;
    if (!l) return Date.now();
    return Date.parse(l.state.now) + (performance.now() - l.recvPerf);
  }, []);
  const dataNow = useCallback(() => {
    const l = localRef.current;
    if (!l) return Date.now();
    const c = connRef.current;
    const at = c.status === "lost" && c.lostAtPerf != null ? c.lostAtPerf : performance.now();
    return Date.parse(l.state.now) + (at - l.recvPerf);
  }, []);

  const actions = useMemo<OperatorActions>(() => {
    const patchMock = (id: string, fn: (i: Incident, now: string) => Incident) => {
      setLocal((cur) => {
        if (!cur) return cur;
        const now = iso(Date.parse(cur.state.now) + (performance.now() - cur.recvPerf));
        return {
          ...cur,
          state: { ...cur.state, incidents: cur.state.incidents.map((i) => (i.id === id ? fn(i, now) : i)) },
        };
      });
      return Promise.resolve(null);
    };
    const add = (i: Incident, e: TimelineEntry): TimelineEntry[] => [...i.timeline, e];
    const applyLive = async (url: string, body?: unknown) => {
      const r = await post<Incident>(url, body);
      if (!r.ok) return r.error;
      setLocal((cur) => (cur ? { ...cur, state: patchIncident(cur.state, r.data) } : cur));
      return null;
    };
    const loadMock = (s: OperatorState) => {
      const startPerf = performance.now();
      const nowMs = mockRef.current ? mockRef.current.base + (startPerf - mockRef.current.startPerf) : Date.parse(s.now);
      // Re-base the mock frame on the running clock so timers continue.
      const shift = nowMs - Date.parse(s.now);
      const sh = (t: string | null) => (t ? iso(Date.parse(t) + shift) : t);
      const shifted: OperatorState = structuredClone(s);
      shifted.now = iso(nowMs);
      for (const i of shifted.incidents) {
        i.receivedAt = sh(i.receivedAt)!;
        i.firstHeardAt = sh(i.firstHeardAt)!;
        i.lastHeardAt = sh(i.lastHeardAt)!;
        i.acceptedAt = sh(i.acceptedAt);
        i.closedAt = sh(i.closedAt);
        i.timeline = i.timeline.map((e) => ({ ...e, t: sh(e.t)! }));
        i.claimed.track = i.claimed.track.map((p) => ({ ...p, t: sh(p.t)! }));
      }
      setLocal({ state: shifted, recvPerf: startPerf });
    };

    if (mockFrame) {
      return {
        accept: (id) =>
          patchMock(id, (i, now) => ({
            ...i,
            state: "accepted",
            escalated: false,
            acceptedAt: now,
            acceptedBy: "operator",
            timeline: add(i, { t: now, kind: "accepted", text: "Accepted by Operator" }),
          })),
        dispatch: (id) =>
          patchMock(id, (i, now) => ({
            ...i,
            state: "guard_dispatched",
            guard: { ...i.guard, dispatchedAt: now },
            timeline: add(i, { t: now, kind: "dispatched", text: "Guard dispatched" }),
          })),
        police: (id, criteria) =>
          patchMock(id, (i, now) => ({
            ...i,
            police: { notifiedAt: now, criteria },
            timeline: add(i, { t: now, kind: "police", text: `Police notified (112) · criteria: ${criteria.join(", ")}` }),
          })),
        close: (id, reason, note) =>
          patchMock(id, (i, now) => ({
            ...i,
            state: "closed",
            closeReason: reason,
            closeNote: note ?? null,
            closedAt: now,
            timeline: add(i, {
              t: now,
              kind: "closed",
              text: `Closed: ${CLOSE_REASONS.find((r) => r.reason === reason)?.label ?? reason}`,
            }),
          })),
        scenario: (n) => {
          loadMock(n === 1 ? MOCK_TELEPORT : n === 3 ? MOCK_SWARM : MOCK_SEED);
          return Promise.resolve(null);
        },
        reset: () => {
          loadMock(MOCK_SEED);
          return Promise.resolve(null);
        },
        node: (node, stopped) => {
          setLocal((cur) => {
            if (!cur) return cur;
            const stoppedNodes = stopped
              ? [...new Set([...cur.state.demo.stoppedNodes, node])]
              : cur.state.demo.stoppedNodes.filter((n) => n !== node);
            return { ...cur, state: { ...cur.state, demo: { stoppedNodes } } };
          });
          return Promise.resolve(null);
        },
      };
    }
    return {
      accept: (id) => applyLive(API.accept(id)),
      dispatch: (id) => applyLive(API.dispatch(id), { guard: GUARD_ID } satisfies DispatchRequest),
      police: (id, criteria) => applyLive(API.police(id), { criteria } satisfies PoliceRequest),
      close: (id, reason, note) =>
        applyLive(API.close(id), (note ? { reason, note } : { reason }) satisfies CloseRequest),
      scenario: async (n) => {
        const r = await post(API.demoScenario, { scenario: n } satisfies ScenarioRequest);
        return r.ok ? null : r.error;
      },
      reset: async () => {
        const r = await post(API.demoReset);
        return r.ok ? null : r.error;
      },
      node: async (node, stopped) => {
        const r = await post(API.demoNode, { node, stopped } satisfies DemoNodeRequest);
        return r.ok ? null : r.error;
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mockName]);

  return { state: local?.state ?? null, conn, mock: mockFrame ? mockName : null, hubNow, dataNow, actions };
}
