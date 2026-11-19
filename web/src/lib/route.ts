import { useEffect, useState } from "react";

// Four routes, no routing library: "/", "/evidence/:id", "/guard", "/sensors".
export type Route =
  | { name: "live" }
  | { name: "sensors" }
  | { name: "guard" }
  | { name: "evidence"; id: string }
  | { name: "unknown" };

export function parseRoute(pathname: string): Route {
  if (pathname === "/" || pathname === "") return { name: "live" };
  if (pathname === "/sensors") return { name: "sensors" };
  if (pathname === "/guard") return { name: "guard" };
  const m = pathname.match(/^\/evidence\/([^/]+)\/?$/);
  if (m) return { name: "evidence", id: decodeURIComponent(m[1]) };
  return { name: "unknown" };
}

/** Navigate within the app, keeping the ?mock= parameter so a mock frame survives tab switches. */
export function navigate(path: string): void {
  const mock = new URLSearchParams(location.search).get("mock");
  const url = mock && !path.includes("?") ? `${path}?mock=${encodeURIComponent(mock)}` : path;
  history.pushState(null, "", url);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.pathname));
  useEffect(() => {
    const on = () => setRoute(parseRoute(location.pathname));
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  return route;
}

export function queryParam(name: string): string | null {
  return new URLSearchParams(location.search).get(name);
}
