import { useEffect } from "react";
import { COLOR } from "./tokens";
import { navigate, useRoute } from "./lib/route";
import { Live } from "./operator/Live";
import { Sensors } from "./operator/Sensors";
import { Evidence } from "./evidence/Evidence";
import { Guard } from "./guard/Guard";

/** SVG defs shared by Leaflet paths: the site's 8 % `text` hatch (6.1 Map layers). */
function SvgDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <defs>
        <pattern id="site-hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke={COLOR.text} strokeWidth="1.5" />
        </pattern>
      </defs>
    </svg>
  );
}

export function App() {
  const route = useRoute();
  useEffect(() => {
    document.documentElement.dataset.route = route.name;
  }, [route.name]);
  return (
    <>
      <SvgDefs />
      {route.name === "live" && <Live />}
      {route.name === "sensors" && <Sensors />}
      {route.name === "guard" && <Guard />}
      {route.name === "evidence" && <Evidence id={route.id} />}
      {route.name === "unknown" && (
        <main className="page-note">
          <p className="t-body">
            No such page.{" "}
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate("/");
              }}
            >
              Open the Live screen
            </a>
            .
          </p>
        </main>
      )}
    </>
  );
}
