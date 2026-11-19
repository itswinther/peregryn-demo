// Visual tokens from brief section 7. This is the only file with colour values; main.tsx writes them to
// :root as CSS custom properties, and Leaflet / three.js (which need literal colours) import them from here.

export const COLOR = {
  bg: "#E4E7EA",
  surface: "#F7F8F9",
  text: "#1B1F24",
  textMuted: "#4B535C",
  border: "#7E868F",
  mapBase: "#E9EBEC",
  zone: "#3D454E",
  alarmFill: "#B3261E",
  alarmText: "#A3241B",
  alarmMarker: "#C62D22",
  cautionFill: "#F2B233",
  cautionText: "#7A4E00",
  cautionMarker: "#A86F00",
  own: "#1F56B0",
  ok: "#1E6B43",
  stale: "#7B838C",
  gBg: "#101418",
  gText: "#EEF1F3",
  gMuted: "#A9B3BC",
  gBorder: "#5C6670",
  gAlarm: "#C62D22",
  gCaution: "#F2B233",
  // PARALLAX-QUESTION: section 7 says "white text on `alarm` fill" and "`text` fill with white text" but lists
  // no white token. Added as the one extra colour so the contrast figures in section 7 hold.
  onFill: "#FFFFFF",
} as const;

export const SHADOW = "0 4px 12px rgba(27,31,36,0.16)";

function kebab(k: string): string {
  return k.replace(/([A-Z])/g, "-$1").toLowerCase();
}

/** Writes every colour token to :root as --{kebab-name}, e.g. --text-muted, --alarm-fill. */
export function applyTokens(root: HTMLElement = document.documentElement): void {
  for (const [k, v] of Object.entries(COLOR)) root.style.setProperty(`--${kebab(k)}`, v);
  root.style.setProperty("--shadow", SHADOW);
}

export type SeverityColours = { fill: string; text: string; marker: string };
export const SEVERITY_COLOUR: Record<"red" | "amber", SeverityColours> = {
  red: { fill: COLOR.alarmFill, text: COLOR.alarmText, marker: COLOR.alarmMarker },
  amber: { fill: COLOR.cautionFill, text: COLOR.cautionText, marker: COLOR.cautionMarker },
};
