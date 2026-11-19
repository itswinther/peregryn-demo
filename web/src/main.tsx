import { createRoot } from "react-dom/client";
// Fonts (section 7): IBM Plex Sans 400/600 and Plex Mono 400/500, latin and latin-ext subsets only.
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-ext-400.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-ext-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-ext-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-ext-500.css";
import "leaflet/dist/leaflet.css";
import "./styles.css";
import { applyTokens } from "./tokens";
import { App } from "./App";

applyTokens();
createRoot(document.getElementById("root")!).render(<App />);
