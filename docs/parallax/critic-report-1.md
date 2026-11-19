# Critic report, run 1 (Peregryn)

Scope: pass 1 walk-through (scenario steps 1–5, 7–10; step 6 on a Playwright-emulated phone), hero moment, page-checks at 1920×970, 1440×800, 1280×720 and 960×970, and the pass 2 ban list. Everything ran on the live app. I used no mock frames, and no real hardware.
Screenshots are in `/home/user/peregryn-demo/docs/parallax/critic-screens/`, named `run1-pass1-NN-...`.
The hub was killed and restarted for step 9. It is running again, and I ran `POST /api/demo/reset` at the end.

## First-screen test (1920×970, cold, no click)

**Thumbnail (quarter size), what caught my eye:**
1. The black filled button in the incident panel ("Dispatch guard · D"). It is the darkest, highest-contrast object on the screen.
2. The amber "ID valid" tag with the headline sentence beside it.
3. The hatched site polygon on the map, then the dark "Accepted in 0:00" at the top right.

The measured circle and the claimed marker are tiny. They are present, but they don't pull the eye. The thumbnail test in brief section 6 names the claimed marker and measured circle as top emphasis, and they are not. The wordmark, tabs and legend stayed quiet, as intended.
Files: `run1-pass1-01-live-1920x970-thumb.png`, `run1-pass1-02-live-1920x970-cold.png`.

**Questions, answered from the full screenshot:**

| Question | My answer | Matches data? | How hard to read |
| --- | --- | --- | --- |
| Is there a drone alarm, and how many? | "Alarms · 1 active" and an amber row | Yes | Easy |
| Which one needs me first, and can its ID be trusted? | "ID valid" in the label and the headline | Yes | Easy |
| How long has it waited? | The strip says "Accepted in 0:00" | **Wrong** | The answer is misleading. The seeded accept shows 0:00 forever, and "0:00" in 20 px mono reads as "accepted instantly" or as a broken timer. The row's own "In zone · 0:27" age is the only real elapsed time. |
| Can I trust the silence? | "Sensors 4/4 receiving (1 real, 3 simulated) · Remote ID broadcasters only" | Yes | Found by searching: 12 px text in the bottom bar. With N3 stopped it was one more small line ("N3 not receiving since 11.47.00"). Nothing in the headline or the top of the screen moves. |
| What do I do next? | The black "Dispatch guard · D" button | Yes | Easy |

Other things the first screen gets wrong or hides:
- The "Heard by" row is cut off at the bottom of the incident panel. The panel has 1191 px of content in 826 px.
- The Remote ID block and the Timeline are below the fold.
- Level "Confirmed" is shown on every row, as the brief expects.

## Sponsor asks not met, or met only in name

- **A6 (a claimed position that doesn't match our measurement is a high-priority alert):** the escalation logic works. The map element that shows it is poorly met; see findings 1 and 2.
- **A1 (credibility, "claimed/measured pair" on the map):** met only in name at the primary view. The measured circle is 15 m, and in the fitted views it is a dot or a ring that the claimed track smears over. At 1280 and 960 the initial view shows the whole 300 m zone, so the measured circle is invisible and the four node labels crowd into one spot.
- **A4 (two alert levels, possible and confirmed):** "Possible" never appears in the demo. Every row reads "Confirmed". A user cannot see it working. Brief 6.1 accepts this as demo data.
- **A7 (repeat visits):** declined for the demo; shown as "Coming later" on Sensors. Fine.
- **A2, A3, A5, A8:** met. The pilot row reads "In evidence package (police only)", and the guard app shows no pilot or ID fields. The CER tab, the evidence button and the export audit line are all present.

## Ranked findings (worst first)

1. **Claimed track reads as a smear of parallel lines (after Teleport).**
   - **Location:** Live map, 1920×970, after scenario 1, and in the arrow-click view.
   - **Observed:** the claimed track draws many horizontal red and grey lines from the site out to the east edge. The scenario alternates between the home position and 2 km east every other 3 s, so the line zig-zags across the whole map. After "Claimed 2,0 km E" is clicked, the map fits both positions but shows a bundle of lines with the drone glyph and its label sitting on top of N1/N3/N4. The "reads as" sentence ("the drone said it was there, our sensors measured it here") cannot be read from it.
   - **Why it matters:** this is the hero moment. A shift lead sees a messy bundle of lines instead of one clear lie, and has to interpret it.
   - **Evidence:** `run1-pass1-24-live-1920x970-track-smear.png`, `run1-pass1-41-live-1920x970-overdue.png`, `run1-pass1-42-live-1920x970-arrowclick.png`, `run1-pass1-23-live-1920x970-closed.png`.

2. **The claimed values in the incident panel flip between the fake and the home position while the incident is red.**
   - **Location:** Live, incident panel, claimed vs measured table.
   - **Observed:** the table showed "Distance to site 1,9 km" and a claimed position near 24.8643, but a few seconds later "1 m" and 24.82854 in the same red incident. The marker, the "Gap 2,0 km" chip and the headline's "2,0 km east" flip with it. The cause is the scenario's alternating positions.
   - **Why it matters:** she cannot tell whether the drone is near or 2 km away. It looks like a fault in the tool.
   - **Evidence:** `run1-pass1-42-live-1920x970-arrowclick.png` (claimed 60.18659 / 24.82854, "1 m", under a red headline), compared with `run1-pass1-15-live-1920x970-escalated.png`.

3. **The timer and the first screen after the seeded accept.**
   - **Location:** Live headline strip and incident panel, cold open and every time the demo is reset.
   - **Observed:** "Accepted in 0:00" in the largest mono type. The brief's own cold open expects this state. It is the loudest number on the screen and carries no information.
   - **Why it matters:** the strip is the answer to "how long has it waited". Here it answers wrongly, and the real elapsed time is only in the row.
   - **Evidence:** `run1-pass1-02-live-1920x970-cold.png`.

4. **Measured circle and claimed marker do not carry the first screen; the black button does.**
   - **Location:** Live, 1920×970 thumbnail.
   - **Observed:** the incident-panel button has the strongest contrast on the screen. The 15 m measured circle is small. At 1280×720 and 960×970 the initial view fits the whole 300 m zone: the measured circle is invisible, and "N4 SIM / N2 SIM / N1 / N3 SIM" labels are packed together on a ~30 px square. The build log says the fit was done for the primary viewport only.
   - **Why it matters:** the "where is it" part of the verdict is not readable at the sizes the projector and the half-screen layout will use.
   - **Evidence:** `run1-pass1-01-live-1920x970-thumb.png`, `run1-pass1-34-live-1280x720-escalated.png`, `run1-pass1-38-live-960x970-escalated.png`.

5. **A stopped node is easy to miss on the Live screen.**
   - **Location:** Live status bar, with N3 stopped.
   - **Observed:** the fault shows as a small "N3 not receiving since 11.47.00" line next to a "3/4" in 12 px text, and "N3 SIM · no data" on the map. It is not red, which is correct, but nothing in the headline strip or the alarm list says the network is degraded. The Sensors page shows it clearly ("No data 18 s ago", greyed row). The first-screen question "can I trust the silence" can only be answered by searching the bottom line.
   - **Why it matters:** a lost node is the case she must catch while no drone alarm is on screen.
   - **Evidence:** `run1-pass1-11-live-1920x970-n3stopped.png`, `run1-pass1-12-sensors-1920x970-n3stopped.png`.

6. **Swarm: nine identical rows, nine separate accepts, no grouping.**
   - **Location:** Live alarm list after scenario 3.
   - **Observed:** 9 rows (the 8 TESTSWARM IDs plus the escalated TESTBENCH0001), all "ID looks fake · New · Confirmed · In zone". Packets do not add rows, which is correct. The headline reads "one transmitter sent 9 different drone IDs in 60 s": the cause is one transmitter, yet there are 9 alarms to accept one by one inside 30 s each.
   - **Why it matters:** she asked for "not a flood". The list is not a flood of packets, but it is 8 more Priority 1 acceptances from what the text itself says is one device.
   - **Evidence:** `run1-pass1-26-live-1920x970-swarm.png`.

7. **Claimed label drawn over the node label.**
   - **Location:** Live map, 1920×970, amber state, tight zoom.
   - **Observed:** "Claimed · TESTBENCH0001" covers "N3 SIM" at the polygon corner. The page-checks tool did not report it, because the map is clipped.
   - **Why it matters:** a node label that cannot be read when a drone is close to it.
   - **Evidence:** `run1-pass1-03-live-1920x970-panel-scrolled.png`.

8. **Map loads blank, grey and zoomed out on one cold open.**
   - **Location:** Live map, 1920×970, after the panel was scrolled to its end.
   - **Observed:** the basemap was missing (flat grey, with the 300 m dashed zone circle filling the map). The other cold loads showed the Esri tiles. I could not tell whether this was slow tiles or the offline-image fallback timing.
   - **Why it matters:** the map is the main feature. A tile outage looks like a broken tool.
   - **Evidence:** `run1-pass1-03-live-1920x970-panel-scrolled.png`.

9. **960×970: the whole page scrolls, not the panel.**
   - **Location:** Live at 960×970, Incident tab.
   - **Observed:** the document is 1673 px tall at 970 px. The map and headline scroll away with the page, and "Incident" is below the map and the tab bar. Accept is visible without scrolling.
   - **Why it matters:** brief 6.1 says the panel scrolls. Checks and the Remote ID block are below the fold, with the map (45 % of the height) taking the top.
   - **Evidence:** `run1-pass1-39-live-960x970-incident-tab.png`, `run1-pass1-40-live-960x970-incident-scrolled.png`.

10. **The escalation timeline line lists fewer failed checks than the panel shows.**
    - **Location:** Live timeline against the Checks list.
    - **Observed:** the timeline reads "Escalated: ID looks fake (POS, RSSI)", while the Checks list shows POS, PHYS and RSSI failed.
    - **Why it matters:** in the evidence package and the report, the failed-check list should match.
    - **Evidence:** the timeline text in the walk-through output; `run1-pass1-15-live-1920x970-escalated.png` (three failed checks).

11. **3D view has no labels or legend.**
    - **Location:** Live, 3D, with the claimed drone 2 km away.
    - **Observed:** the nodes, the cylinders and the zone ring have no node names. The claimed sphere is out of view (2 km east of a 300 m ring). The legend disappears.
    - **Why it matters:** it is on the cut line and she will not use it, but a judge will open it. It does not show the lie.
    - **Evidence:** `run1-pass1-43-live-1920x970-3d.png`.

12. **Evidence page: "open" logs an export.**
    - **Location:** `/evidence/2026-0000`.
    - **Observed:** opening the page adds "Evidence package exported" to the timeline each time, so merely reading it creates the audit line. The brief asks for this behaviour. The page has no link back to Live, and the demo-seeded pilot position is identical to N1.
    - **Evidence:** `run1-pass1-06-evidence-1920x970-top.png`.

13. **Sensors table has a column that never varies.**
    - **Location:** `/sensors`.
    - **Observed:** Radios reads "WiFi ch 6 · Bluetooth" on every row, and Boards reads "—" on 3 of 4 rows. page-checks did not flag it. Brief 6.3 accepts a constant Type column, but the Radios column is not covered.
    - **Evidence:** `run1-pass1-09-sensors-1920x970-cold.png`.

14. **Guard app (small).**
    - **Location:** `/guard`, 412×915.
    - **Observed:**
      - There is an empty band of about 350 px between the mini map and the answer buttons. The map attribution line is large and wraps over two lines.
      - On the Start shift screen with the hub down, "Connected to control room" shows the same crossed-circle icon as the other unchecked items; there is no visible "not connected" message in the checklist.
    - **Evidence:** `run1-pass1-18-guard-412x915-alert.png`, `run1-pass1-29-guard-412x915-hublost.png`.

## Checks that passed

- **Hero moment:** clicking the middle of "1 Teleport" gave a red headline, row and timer 0,28 s later (the escalation, not the track).
- **Escalation needs a new accept:** state "New · escalated", timer restarted at "Waiting 0:00". Overdue showed "Overdue 0:32" in red text at 32 s. Accept (A) gave "Accepted in 0:09", then Dispatch (D).
- **Phone:** the alert arrived at once. The guard answered "Can't see it", changed it to "I can see it", and the operator timeline lists both answers ("Guard: Can't see it 11.47.53", "Guard: I can see it 11.47.55"). The guard screen shows "Near the south-west fence · Within about 100 m · Keep 150 m away. Don't look for the pilot." and no pilot or ID. The page called `navigator.vibrate` once and created 2 oscillators.
- **Notify police:** "Mark as notified" is disabled until a criterion is ticked (the dialog gives no text saying why). With "Near a critical site" ticked it logged "Police notified (112) · criteria: Near a critical site". Closing as "Handled: police notified" worked; the empty state then reads "No Remote ID broadcasters received at Otaniemi substation. Sensors 4/4 receiving."
- **Hub killed:** the headline became "Connection to the hub lost 2 s ago. Data on screen is frozen." on a grey strip, values stayed visible greyed, and the Dispatch button greyed out. After restart "Reconnected" showed within 1,6 s with no reload.
- **Page checks:** at all four viewports and on /sensors and /evidence: no page wider than the window, no overlaps, no spills, no same-value or coloured-column leads. The only cut-text entries are the Leaflet containers.
- **Fonts:** only IBM Plex Sans and IBM Plex Mono render.

## Pass 2: ban list

- **Gradients and glow:** no `gradient`, `backdrop`, `blur(`, `drop-shadow`, `glow`, `neon` or `Sparkles` in `web/src`. `box-shadow` appears three times, in `styles.css` at lines 716 (`none !important`), 927 and 964 (`var(--shadow)` on dialogs and tooltips). Clean. No fading or halos in the screenshots.
- **Marketing layout:** no hero, tagline or centred headings. The app opens straight into the working view. Clean.
- **Dots:** `border-radius: 50%` at `styles.css:789` and `:806` are the legend's measured-circle swatch and the node marker, both explained by the legend. No pulses or animations. Clean.
- **Eyebrows:** no uppercase or `letter-spacing` outside the brand mark (`styles.css:295`, `:1259` set it to 0). Clean.
- **Italics:** none. Clean.
- **Fonts:** only the `@fontsource` Plex files are imported in `src/main.tsx` lines 3–10. The page-checks report shows no other family. Clean.
- **Project additions:** red is used only for ID looks fake, an unaccepted alarm and the overdue timer; the disconnected strip and node fault are grey. No "airspace clear", "illegal", "violation", jam or neutralise strings in the UI; the one grep hit is "The incident data is safe in the hub" (`src/evidence/Evidence.tsx:551`), which is not about airspace. No raw -1000, 255 or 361 values on screen, and the guard payload and screen show no pilot fields.

## Works well, keep it

The one-sentence headline with its label, the single filled button per state, the plain check sentences with their "Claimed" and "Measured" column headers, the grey frozen "hub lost" state, the red text only where allowed, the status-bar coverage line, and the phone's three-element alert screen.
