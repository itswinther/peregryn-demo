// HTML for Leaflet divIcons. Colours come from CSS custom properties (tokens), set on the wrapper class.

/** Quad-X drone glyph, 20 px, filled with --mk and outlined 1,5 px in --text (6.1 Map layers). */
export function droneSvg(size = 20): string {
  const c = (x: number, y: number) =>
    `<circle cx="${x}" cy="${y}" r="3.1" style="fill:var(--mk);stroke:var(--text);stroke-width:1.5"/>`;
  return (
    `<svg width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true">` +
    `<path d="M4.6 4.6L15.4 15.4M15.4 4.6L4.6 15.4" style="stroke:var(--text);stroke-width:4;stroke-linecap:round"/>` +
    `<path d="M4.6 4.6L15.4 15.4M15.4 4.6L4.6 15.4" style="stroke:var(--mk);stroke-width:1.5;stroke-linecap:round"/>` +
    c(4.6, 4.6) +
    c(15.4, 4.6) +
    c(4.6, 15.4) +
    c(15.4, 15.4) +
    `<rect x="7.2" y="7.2" width="5.6" height="5.6" rx="1" style="fill:var(--mk);stroke:var(--text);stroke-width:1.5"/>` +
    `</svg>`
  );
}

/** Person glyph for the pilot in the evidence map, in --text. */
export function personSvg(size = 20): string {
  return (
    `<svg width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true">` +
    `<circle cx="10" cy="4.5" r="3" style="fill:var(--text)"/>` +
    `<path d="M5 19v-6.5a5 5 0 0 1 10 0V19z" style="fill:var(--text)"/>` +
    `</svg>`
  );
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}
