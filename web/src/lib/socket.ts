import { useEffect, useRef, useState } from "react";
import { RECONNECT_EVERY_MS } from "../contract";

export type ConnStatus = "connecting" | "open" | "lost";

export interface Conn {
  status: ConnStatus;
  everOpen: boolean;
  /** performance.now() when the connection was lost (status "lost"). */
  lostAtPerf: number | null;
  /** performance.now() of the last reconnect after a loss; the UI shows "Reconnected" for 3 s. */
  reconnectedAtPerf: number | null;
  /** performance.now() when the hook started; Loading lasts at most 3 s from here. */
  startedPerf: number;
}

export interface Received<T> {
  data: T;
  /** performance.now() when this message arrived; hub-clock ages advance from here. */
  recvPerf: number;
}

function wsUrl(path: string): string {
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${path}`;
}

/**
 * Keeps a WebSocket open to `path`, reconnecting every 2 s. A connection that stays silent for
 * `watchdogMs` is treated as lost (the hub sends every 500 ms on the operator socket, every 5 s on the guard).
 */
export function useHubSocket<T>(path: string | null, watchdogMs: number) {
  const [msg, setMsg] = useState<Received<T> | null>(null);
  const [conn, setConn] = useState<Conn>(() => ({
    status: "connecting",
    everOpen: false,
    lostAtPerf: null,
    reconnectedAtPerf: null,
    startedPerf: performance.now(),
  }));
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!path) return;
    let stopped = false;
    let retry: number | undefined;
    let lastMsg = performance.now();
    let opened = false;
    let everOpen = false;

    const markLost = () => {
      if (!everOpen) return;
      setConn((c) => (c.status === "lost" ? c : { ...c, status: "lost", lostAtPerf: performance.now() }));
    };

    const connect = () => {
      if (stopped) return;
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl(path));
      } catch {
        retry = window.setTimeout(connect, RECONNECT_EVERY_MS);
        return;
      }
      wsRef.current = ws;
      opened = false;
      ws.onopen = () => {
        opened = true;
        lastMsg = performance.now();
      };
      ws.onmessage = (ev) => {
        lastMsg = performance.now();
        let data: T;
        try {
          data = JSON.parse(ev.data as string) as T;
        } catch {
          return;
        }
        setMsg({ data, recvPerf: lastMsg });
        if (!everOpen) {
          everOpen = true;
          setConn((c) => ({ ...c, status: "open", everOpen: true }));
        } else {
          setConn((c) =>
            c.status === "open" ? c : { ...c, status: "open", lostAtPerf: null, reconnectedAtPerf: performance.now() },
          );
        }
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        markLost();
        if (!stopped) retry = window.setTimeout(connect, RECONNECT_EVERY_MS);
      };
      ws.onerror = () => {
        /* onclose follows */
      };
    };

    connect();
    const watchdog = window.setInterval(() => {
      const ws = wsRef.current;
      if (ws && opened && ws.readyState === WebSocket.OPEN && performance.now() - lastMsg > watchdogMs) {
        markLost();
        ws.close();
      }
    }, 500);

    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.clearInterval(watchdog);
      wsRef.current?.close();
    };
  }, [path, watchdogMs]);

  return { msg, setMsg, conn, setConn };
}

/** Re-renders the caller every `ms` milliseconds. */
export function useTick(ms: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setN((x) => x + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return n;
}
