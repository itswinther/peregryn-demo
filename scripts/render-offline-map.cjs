// Renders web/public/offline-otaniemi.png: the operator basemap tiles (SITE_CONFIG.basemap.operator) at
// zoom 16, cropped exactly to SITE_CONFIG.offlineImage.bounds in Web Mercator, so Leaflet's ImageOverlay
// lines up with the live tiles. Run from the repo root: node scripts/render-offline-map.cjs
// Needs network access to the tile server and the Playwright Chromium (web dev dependency).
const fs = require("fs");
const path = require("path");
const { chromium } = require(path.join(__dirname, "../web/node_modules/playwright"));

const contract = fs.readFileSync(path.join(__dirname, "../web/src/contract.ts"), "utf8");
const url = contract.match(/operator:\s*"([^"]+)"/)[1];
const b = contract.match(/bounds:\s*\[\s*\[([\d.]+),\s*([\d.]+)\],\s*\[([\d.]+),\s*([\d.]+)\]/).slice(1).map(Number);
const [south, west, north, east] = b;
const Z = 16;
const px = (lat, lon) => {
  const n = 256 * 2 ** Z;
  const x = ((lon + 180) / 360) * n;
  const s = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
  return { x, y };
};
const tl = px(north, west);
const br = px(south, east);
const W = Math.round(br.x - tl.x);
const H = Math.round(br.y - tl.y);
let imgs = "";
for (let tx = Math.floor(tl.x / 256); tx <= Math.floor(br.x / 256); tx++)
  for (let ty = Math.floor(tl.y / 256); ty <= Math.floor(br.y / 256); ty++) {
    const src = url.replace("{z}", Z).replace("{x}", tx).replace("{y}", ty).replace("{s}", "a").replace("{r}", "");
    imgs += `<img src="${src}" style="position:absolute;left:${tx * 256 - tl.x}px;top:${ty * 256 - tl.y}px;width:256px;height:256px">`;
  }
const html = `<html><body style="margin:0"><div id="m" style="position:relative;overflow:hidden;width:${W}px;height:${H}px">${imgs}</div></body></html>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(html, { waitUntil: "networkidle" });
  const out = path.join(__dirname, "../web/public/offline-otaniemi.png");
  await page.locator("#m").screenshot({ path: out });
  await browser.close();
  console.log(`wrote ${out} ${W}x${H}`);
})();
