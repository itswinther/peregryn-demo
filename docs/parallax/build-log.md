# Build log: Peregryn

One line per decision that departs from or fills a gap in the brief, with the reason; plus stack switches, contract changes, cuts, browser settings and fixes the founder asked for.

## Setup (2026-11-19)
- **Stack:** installed exactly the brief section 9 versions (react 19.3.1, react-dom 19.3.1, vite 8.3.8, @vitejs/plugin-react 6.3.0, leaflet 1.9.4, react-leaflet 5.0.0, three 0.187.0, lucide-react 1.76.0, @fontsource/ibm-plex-sans 5.3.0, @fontsource/ibm-plex-mono 5.3.0; fastapi 0.165.0, uvicorn[standard] 0.54.0, numpy 2.5.5, pyserial 3.5, pyproj 3.8.0). Node is 22.23.5 here (brief says 22.23.4 installed; same major, Vite 8 range satisfied).
- **Gap: type checking.** The brief asks for a contract that compiles but lists no TypeScript. Added dev-only `typescript` 6.0.3 (last JS-based major; 7.x is the native port, not needed), `@types/react` 19.3.0, `@types/react-dom` 19.3.0, `@types/leaflet` 1.9.22, `@types/three` 0.187.0. No runtime effect.
- **Gap: hub tests.** Added `pytest` and `httpx` to the hub venv only (not in `requirements.txt`), for the logic builder's hero-path test and FastAPI TestClient.
- **Python env:** `hub/.venv` (uv, Python 3.13.18), `hub/requirements.txt` pins the brief's versions.
- **Run:** `./scripts/dev.sh` starts `python -m peregryn_hub --sim --port 8000` from `hub/` and Vite on :5173 (proxy `/api`, `/ws` → :8000). App answered on http://localhost:5173 at setup.
- **Browser launch settings (for orchestrator, builders' tests and critic):** Playwright `1.63.0` added as a web dev dependency, same version as the machine's preinstalled one, so it finds the preinstalled Chromium 157.0.8103.78 under `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`. Launch with `require("/home/user/peregryn-demo/web/node_modules/playwright").chromium.launch()` and no options: no `channel` needed. Do not run `playwright install`. Fallback if a project pins another version: `executablePath: "/opt/pw-browsers/chromium"`. Proof screenshot taken at 1920×970.
- **Environment limits (cloud container):** no USB, so no real sensor node, no test bench and no Android phone here. Everything runs on the simulator (`--sim`); the phone is emulated in Playwright at 412×915 with `navigator.vibrate` and audio observed through stubs. Real-hardware checks (acceptance criterion "with the real node plus test bench", integration point "real Android phone") are left for the founder's dry run.
- **Time plan:** brief has no deadline and no time plan, so no phase end times and no cuts are planned. Switch rule (2 h to live tracks on 6.1) timed from setup start.

## Contract (web/src/contract.ts, v1 before spawning builders)
- **Contract additions** (fields the brief's screens need but section 10 doesn't carry; all marked `// + added:` in the file):
  - `Incident.firstHeardAt` — `receivedAt` restarts on escalation, so the 6.2 time window and "covers 14.02.11–…" banner need the first packet time.
  - `Incident.closedAt`, `closeNote` — Closed tab times and the 6.1 empty state's "last closed incident" line; the Close dialog's optional note.
  - `Incident.assessment` — the 6.1 assessment sentence, built by the hub so formatting lives in one place.
  - `Incident.heardBy` — `Measured.heardBy` is null below 3 nodes, but "Heard by" and the "Possible" case need it.
  - `Incident.claimedDistanceToSiteM`, `measuredDistanceToSiteM` — the claimed vs measured table has a Distance to site value in each column.
  - `Incident.police` — record of the Notify police dialog (time, criteria).
  - `TimelineEntry.kind` (+ `answer`) — the UI colours "Guard: I can see it" in `ok` without matching text.
  - `Node.boardStatusAt` — 6.3 "Board status 12 s old".
  - `OperatorState.demo.stoppedNodes` and endpoint `POST /api/demo/node` — the brief names the "Stop N3 / Start N3" demo control but no endpoint.
  - `GuardAlert.updatedAt`, `answeredAt`, `closedAt`; `GuardState.now` — 6.4 Stale ("Last update 2 min ago"), Reported time, "closed by the control room at …", and ages from the hub clock rather than the phone clock.
  - `EvidencePackage.sensors`, `.checks` (failed at any time during the incident), `.site` — police package sections 1, 5 and 6.
- **Gap: police endpoint state.** `POST /police` returns 409 in `new` and `closed` (UI disables it until accepted, per 6.1; enforced in logic too).
- **Gap: guard answer on a closed alert** → 409. A second answer replaces the first; both logged.
- **Gap: Lost contact while `new`.** 6.1 Stale says the primary action becomes "Close…" after 60 s, but the contract refuses close on `new`. Decision: while `new`, the primary stays "Accept" (EN 50518: an unaccepted alarm is accepted first); in later open states, lost contact makes "Close…" primary. Principle 2.
- **Gap: alarm row line 3 when not in zone** → "Outside zone".
- **Gap: sort tie-break.** Brief: "unaccepted first, then severity red before amber, then newest"; headline: "highest severity, then oldest unaccepted, then newest". Decision: unaccepted first, red before amber, then among unaccepted the oldest first (waited longest, EN 50518 timing), among the rest newest first. One order for the list and the headline.
- **Brief disagrees with itself: red headline verdict.** 6 says `{verdict}` is the first failed check's sentence, but the 6 example, the checkpoint and the section 8 hero script all show "it claims to be 2,0 km east, but our sensors measure it 40 m from node N1", which the POS check template doesn't produce. Decision: for POS the verdict uses the hero wording, with the real measured distance to the nearest node (data wins over the "40 m" example); other checks use their check sentence. The hero moment is never cut.
- **Gap: amber headline when the drone is over the site** (distance 0): "over the site" instead of "0 m from the site". Distance uses the measured position when there is one (principle 3), else the claimed one.
- **Shared formatting in the contract.** Number, distance, coordinate, time (Europe/Helsinki, EET/EEST) formatters live in `contract.ts` with test vectors (`FORMAT_EXAMPLES`) that the hub's Python sentence builder must also pass, so the two sides can't format the same value two ways. Thousands separator: no-break space; minus: U+2212.
- **Gap: offline basemap bounds** set in the contract and `hub/site.json` (about 1,9 × 1,9 km around the site); the image is rendered from CARTO Positron tiles at build time.
- **Data wins over example: seed time.** The brief fixes 2026-0000 at 13.48–13.51; a demo run before 13.51 would show a closed incident in the future. Seed times are offsets from the reset (first heard −14 min, closed −11 min), so a reset at 14.02 reproduces the brief's 13.48–13.51.
- **Gap: cold open.** The hub runs `POST /api/demo/reset` logic at start-up, so a cold open of 6.1 always shows the section 8 opening state.
- **Gap: mock frames in the UI.** `?mock=seed|teleport|empty|swarm` on 6.1 (and `?mock=standby|alert` on /guard) renders the contract's mock frames instead of the WebSocket, for building before the hub is ready and for checking states the live demo reaches only by script.
- **Servers during the build:** Vite and the hub run as two separate background processes (not `dev.sh`), so the logic builder can restart the hub without killing Vite. `dev.sh` is unchanged for the founder.

## Deadline and time plan (set 09:33 UTC = 11:33 EET)
- **Founder set a deadline:** demo ready within 2 h 30 min, at 12:03 UTC (14:03 EET). The brief had none, so this replaces "no time plan". Phases:
  - 09:35–10:15 builders finish (hard stops: logic 10:10, UI 10:15). UI priority: guard app and live screen → evidence (police package) → sensors → half-screen → CER tab.
  - 10:15–10:50 integration: first-screen test, hero moment, page checks at every viewport, cold opens, fixes.
  - 10:50–11:20 critic run 1, scoped to the primary viewport, the hero script, the guard app and the ban list (the full section 14 walk-through doesn't fit).
  - 11:20–11:35 verify findings, findings report, founder picks fixes.
  - 11:35–11:50 apply chosen fixes, re-run hero and page checks.
  - 11:50–12:03 reserved for the founder's own look and hand-over; never borrowed.
  - No second critic run.
- **Cut (time):** 3D toggle, first on the cut line, is cut unless it already works by 10:00 UTC; if cut, the 3D option is removed from the map toolbar.
- **Founder override (09:40 UTC): no feature cuts.** All features stay, including the 3D toggle, the Sensors screen, the CER tab and the half-screen layout; only critic runs may be dropped. Revised plan: UI builder hard stop 10:30; integration and my own checks (first-screen, thumbnail, hero, page checks at every viewport, cold opens, sponsor asks, acceptance criteria) and fixes 10:30–11:50; 11:50–12:03 founder's look and hand-over. Critic run 1 is dropped from the plan; it runs in the background only if the integrated app passes the hero moment with time to spare before 11:00.

## Integration
- **Logic done 09:50 UTC** (50 tests pass). Hub notes taken: measured centre lands ~0,2 m from N1 (N1's −50 dBm dominates the 10 m grid), radius clamped to 15 m; amber headline says "over the site" (measured at the polygon corner); `claimed.accuracyM` always null (odid.h prints no accuracy codes); teleport windows anchored to the scenario switch so the jump comes at once (real bench may take up to ~3,5 s); after close, packets from the same drone feed the closed incident and a new incident opens only after 60 s of silence or when a drone closed as amber starts failing a check; pilot location type null (odid.h prints none).
- **Data wins over example: "0 m from node N1".** The hero wording with real data read "measure it 0 m from node N1". Decision: under 15 m (the smallest uncertainty radius) the verdict says "at node N1": "Drone in protected zone. ID looks fake: it claims to be 2,0 km east, but our sensors measure it at node N1." (hub/peregryn_hub/sentences.py)
- **Stack switch (basemap), 09:58 UTC.** CARTO basemaps now return an "API KEY REQUIRED" image for keyless tiles (checked with curl: 200, image says "carto.com/basemaps/apikey"), and tile.openstreetmap.org returns "Access blocked" (418) for this kind of use. Switched the contract's basemap to Esri World Light Gray Canvas (operator) and World Dark Gray Canvas (guard), the closest keyless light-grey and dark styles to Positron and Dark Matter; maxNativeZoom 16 (Esri shows "Map data not yet available" at 17 here), maxZoom 19. Offline image rendered from the same tiles. Founder: check the tiles load on the demo laptop and hotspot; the offline image covers a failure.
- **First-screen fix (thumbnail):** initial map view fits the selected incident's claimed position and measured circle (max zoom 18) instead of the whole 300 m zone, so the claimed marker and measured circle catch the eye (brief 6 thumbnail test).
- **Hero moment on the live hub, 09:38 UTC (first run):** reset → amber accepted → scenario 1 → red "New · escalated" visible 0,2 s after the switch → Accept (timer "Accepted in 0:04") → Dispatch → guard alert "Drone alert · ID looks fake · Near the south-west fence · Within about 100 m" at once, vibration and tone → "I can see it" reaches the operator in 0,2 s → Evidence package opens /evidence/2026-0001. Total 12,9 s of driving.
- **Page checks, first pass (all screens, all viewports):** no page wider than the window, nothing cut below, no overlaps or spills; only IBM Plex Sans and Mono render. Map containers report clipped text: expected (a map clips its panes), not a finding.
- **Data wins over 6.2 "Constant values: None":** in the positions table of 2026-0000, Measured is identical on 36/36 samples and Gap on 35/36 (the 36th is "—"). Decision: when a column is constant (ignoring "—"), drop it and state the value once in a summary line above the table; keep it when values differ (2026-0001 after the teleport). Time and Claimed always stay.
- **UI defects sent to the builder from the hero screenshots:** offline ImageOverlay outline always visible; tile seams from upscaling past zoom 16; Leaflet attribution flag (saturated colour outside the palette); static-map labels cut at the edges; initial 6.1 view fitted to the whole zone (thumbnail test).
- **Integration checks 09:44–10:03 UTC:** first-screen and thumbnail tests (seed and red), hero at 1920/1440/1280/960 (all pass), page checks on every screen and size on the production build (clean), timer vs hub (within 1 s; Overdue at 30 s), keys A/D/P/C/E/Esc, swarm (8 incidents), N3 stop (grey fault line, Sensors "No data"), 5 cold opens (24/24 tiles), guard payload keys. Production build (`npm run build`) served by a second hub on :8001 for the orchestrator's checks, so the critic's hub kill didn't collide.
- **Critic run 1** finished 09:54 UTC (scoped plan not needed; full scenario ran). Report saved unchanged as `critic-report-1.md`; findings verified in `findings-report-1.md`.

## Fixes after critic run 1 (founder chose "all confirmed and partly right", 10:02 UTC)
- **Chosen:** F1–F10, F12, F13. Not done: F11 (swarm "accept all", needs a brief change and touches the hero path), F14 (not reproduced).
- **Contract changes:** `Incident.acceptedBy` (F4); formatters join number and unit with U+00A0 and use U+2011 in "take‑off" (F10), with updated `FORMAT_EXAMPLES` (the hub's vector test follows them).
- **F2 wording:** the report proposed "Jumps between 2 positions every 3 s (see PHYS)"; built as "Jumps back and forth: {n} jumps in 60 s (see PHYS)" because the count comes from the data, while "2 positions every 3 s" would describe the test bench rather than what was measured.
- **Split:** hub (F4 field, F7 "Also failed: …" timeline line, F10 sentences) and UI (F1, F2, F3, F4 display, F5, F6, F8, F9, F12, F13) in parallel; stop times 10:45 and 10:50 UTC.
