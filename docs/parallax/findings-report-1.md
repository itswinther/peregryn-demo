# Findings report 1 (Peregryn)

Run 1, 19.11.2026, 09:57 UTC. Critic report: `docs/parallax/critic-report-1.md`; critic screenshots: `docs/parallax/critic-screens/run1-*`. Orchestrator checks ran on the dev stack (:5173/:8000) and the production build served by the hub (:8001), both on the simulator. Deadline 12:03 UTC; 11:50–12:03 is reserved for your own look.

## First-screen test
- **1920×970, cold, seed state (amber, accepted): all five questions answered without a click, and every answer matches the data.**
  - Alarms now and how many: "Alarms · 1 active" plus the headline.
  - Which needs me, can its ID be trusted: first row "ID valid" with its icon, same in the headline.
  - How long it has waited: "Accepted in 0:00". True, because the demo seed accepts at creation, but in the largest type it reads like a broken timer (F4).
  - Can I trust the silence: status bar "Sensors 4/4 receiving (1 real, 3 simulated) · Remote ID broadcasters only". Quiet, as the brief intends.
  - What next: the one filled button, "Dispatch guard · D".
- **1920×970, red state after the teleport: passes.** The headline reads "Drone in protected zone. ID looks fake: it claims to be 2,0 km east, but our sensors measure it at node N1." It shows "Waiting 0:08", turns red "Overdue" at 30 s, and Accept is the only filled button.
- **1440×800: passes.**
- **1280×720 and 960×970: fail on the map.** The initial view shows the whole 300 m zone, so the measured circle is a dot and the four node labels overlap (F3).

## Thumbnail test (quarter size, 1920×970)
- **Red state: passes.** The eye catches the red "ID looks fake" label, the headline, the timer, the red claimed track with the off-map "Claimed 2,0 km E →" chip, and the blue measured circle.
- **Amber seed state: partly passes.**
  - Caught the eye: the black primary button, the headline with its amber label, the large "Accepted in 0:00", and the blue measured circle.
  - The amber claimed glyph is hard to find.
  - The wordmark, tabs, toolbar, legend and status bar stay quiet.

## Sponsor asks not yet met
- **A1 Credibility (claimed and measured side by side): met in part.** After the teleport the claimed track becomes a bundle of parallel lines (F1), and the claimed values in the panel flip every 3 s (F2). At 1280 and 960 the measured circle can't be seen (F3).
- **A6 Mismatch is a high-priority alert: met.** The logic escalates to red Priority 1 in 0,2–0,8 s. The map reading of it is hurt by F1.
- **A4 Two levels, possible or confirmed: met in mechanism, never visible.** All four nodes receive, so every row reads "Confirmed". Brief 6.1 "Constant values" accepts this.
- **A2, A3, A5, A7 (declined, "Coming later" on Sensors), A8: met.**
  - A2: pilot row "In evidence package (police only)"; export audit line; guard payload keys checked live (`alert, connected, lat, lon, name, now, polygon, site`).
  - A3: the CER initial notice tab.
  - A5: Evidence package button and key E.
  - A8: guard screen shows no pilot or ID fields.

## Verified findings, worst first
Verdicts: **confirmed**, **partly right** or **rejected**. ✎ marks a fix that changes the brief's wording or design and needs your OK.

**F1. Claimed track after the teleport is a bundle of parallel red lines** (critic 1)
- Where: 6.1 map, every viewport, hero moment.
- Observed: the track joins every claimed point. The test bench alternates between home and 2 km east every 3 s, so the 60 s track zig-zags across the map. After clicking the arrow, the drone glyph sits on a bundle of lines over N1, N3 and N4.
- Verdict: **confirmed**. Seen in `run1-pass1-24`, `-42` and my own `fs2-full`. The cause is in `firmware/rid_testbench/rid_testbench.ino` ("jumps 2 km east and back every 3 s"), so the real bench does the same.
- Fix ✎: break the claimed track wherever two consecutive points imply more than 100 m/s (the PHYS limit). A jump is not a flight path; the gap line and the PHYS check already show it. Near positions then draw as the short circling track and far positions as their own short track.
- Effort: 15 min.

**F2. Claimed values in the panel flip between 2,0 km and 1 m while the incident is red** (critic 2)
- Where: 6.1 claimed vs measured table and claimed marker.
- Verdict: **partly right**.
  - Confirmed: the table and the marker show the latest claim, which alternates (`run1-pass1-42`: "1 m" under a red headline).
  - Rejected part: the headline and the checks do not flip. Both screenshots keep "claims to be 2,0 km east", because failed checks hold for 60 s.
- Fix ✎: when the claimed track jumped (PHYS jump) in the last 60 s, add a row under Position in the Claimed column, "Jumps between 2 positions every 3 s (see PHYS)". That says in plain words that the broadcast itself is inconsistent (principle 4). Not recommended: changing the bench firmware to hold the fake position, because it means reflashing the test bench before the demo.
- Effort: 15 min.

**F3. At 1280×720 and 960×970 the map opens on the whole zone: measured circle invisible, node labels overlap** (critic 4, my own 960 run)
- Where: 6.1 map at the projector and half-screen sizes.
- Verdict: **confirmed**. Seen in `run1-pass1-34`, `-38` and my `hero-960-0-start.png`. The fit to the selected incident only runs correctly when the map has its final size, as at 1920 and 1440.
- Fix: run the same fit at every size after the map container settles (`invalidateSize`, then fit to claimed plus measured circle plus site, max zoom 18).
- Effort: 10 min.

**F4. "Accepted in 0:00" after the demo seed's auto-accept** (critic 3)
- Where: 6.1 headline strip and panel, cold open and after every "Reset demo".
- Verdict: **partly right**. The value is true: brief 10 auto-accepts the first incident after a reset. But it is the loudest number on the screen and reads as broken or staged to a judge.
- Fix ✎: when the accept came from the demo seed, the strip and panel read "Accepted · demo seed" in `text-muted` instead of a time. The hub already writes "Accepted by Operator (demo seed)" in the timeline; add `acceptedBy` to the contract.
- Effort: 10 min.

**F5. A stopped node is easy to miss while an incident is open** (critic 5)
- Where: 6.1 status bar.
- Verdict: **partly right**.
  - As briefed: brief 6.3 puts the fault in the status bar, not red. With no incident the headline already says "Sensors 3/4 receiving" (checked live).
  - The problem: with an incident open, the fault is one 12 px muted line.
  - Sources: EN 50518 treats fault messages as alarm-centre signals ([BSI scope](https://knowledge.bsigroup.com/products/monitoring-and-alarm-receiving-centre-1/standard); domain-research Q8, "transmission path failures"). High-performance HMI shows abnormal states saliently but not in alarm colour (domain-research [22]).
- Fix ✎: in the status bar, set the fault text and the "Sensors 3/4" count in `text` colour, weight 600, with the `CircleSlash` icon. Not red, no new region.
- Effort: 10 min.

**F6. 960×970: the whole page scrolls instead of the panel** (critic 9)
- Where: 6.1 half-screen layout.
- Verdict: **confirmed** against brief 6.1 Scrolling: "a tab bar 'Alarms · Incident' switches the panel below it, which scrolls". The page is 1673 px tall at 970 (`run1-pass1-39`, `-40`).
- Fix: fixed-height layout under 1100 px wide. The map takes 45 % of the space between the headline strip and the status bar, then the tab bar; the tab panel scrolls.
- Effort: 15 min.

**F7. The escalation timeline line can list fewer failed checks than the panel** (critic 10)
- Where: 6.1 timeline and the evidence package's Actions section.
- Verdict: **confirmed**. It depends on timing: PHYS needs two fixes at least 0,5 s apart, so it can fail just after "Escalated: ID looks fake (POS, RSSI)" is written. The hub's own live run got all three.
- Fix ✎ (new timeline wording): when a further check fails on an open red incident, the hub logs "Also failed: PHYS" (once per check per incident).
- Effort: 10 min.

**F8. 3D view: no node labels, no legend, claimed sphere out of view** (critic 11)
- Where: 6.1 3D toggle.
- Verdict: **confirmed** (`run1-pass1-43`). The 2D map has an off-map arrow; 3D has nothing to show the lie when the claim is 2 km away.
- Fix: node labels in 3D (N1, N2 SIM…), keep the legend in 3D, and an edge chip "Claimed 2,0 km E →" like the 2D arrow, which recentres to fit both when clicked.
- Effort: 25 min.

**F9. "Claimed · TESTBENCH0001" label drawn over "N3 SIM"** (critic 7)
- Where: 6.1 map, amber state, close zoom.
- Verdict: **confirmed** (`run1-pass1-03`).
- Fix: put the claimed label above the glyph and the node labels below their markers, so they don't collide at the polygon corners.
- Effort: 10 min.

**F10. Numbers break from their units at line ends** (orchestrator)
- Where: 6.1 assessment "…agree within 30 / m."; table "20 m above / take-off"; same risk in every sentence.
- Verdict: **confirmed** in my `fs1-full.png`.
- Fix: no-break space between number and unit in the contract formatters and the hub's Python port (shared test vectors updated), and a non-breaking hyphen in "take-off".
- Effort: 10 min.

**F11. Swarm: 8 extra rows, each to be accepted separately, from one transmitter** (critic 6)
- Where: 6.1 alarm list, scenario 3.
- Verdict: **partly right**.
  - Domain: grouping alarms by cause cuts operator load ([Schleburg et al., J. Process Control 2013](https://spiral.imperial.ac.uk/bitstream/10044/1/14392/5/SchleburgEtAl_JProcControlRedutionOfAlerts2013.pdf); L3Harris in domain-research [13]).
  - But: brief principle 2 and acceptance criterion "exactly 8 incidents, one per TESTSWARM ID" require this behaviour. The headline already says it is one transmitter.
- Fix ✎ (needs a brief change): an "Accept all 8 from this transmitter" action on MULTI-failed incidents.
- Effort: 30–40 min, in both hub and UI. **Recommendation: not now.** It touches the incident lifecycle the hero moment depends on. Log it as an open question for the guarding-company interviews.

**F12. Sensors: Radios column is identical on all 4 rows** (critic 13)
- Where: 6.3 table.
- Verdict: **partly right**. It is constant (page checks skip tables under 5 rows). It also claims radios for simulated nodes.
- Fix ✎: state "All nodes: WiFi ch 6 · Bluetooth" once in the summary line and drop the column. Type keeps "Simulated" visible.
- Effort: 5 min.

**F13. Guard app details** (critic 14 and the police-dialog note)
- Verdict: **partly right**.
  - The mini-map attribution wraps onto 2 lines (confirmed).
  - The Start shift checklist gives no "not connected" text when the hub is down (confirmed).
  - "Mark as notified" is disabled with no hint why (confirmed).
- Fix:
  - Shorter attribution on the guard mini map ("© Esri · © OpenStreetMap contributors").
  - "Not connected yet: alerts won't arrive" under that checklist item.
  - "Tick at least one criterion." under the disabled button.
- Effort: 10 min.

**F14. Blank grey map on one cold open** (critic 8)
- Verdict: **partly right**. Not reproduced: 5 cold opens in fresh profiles loaded 24/24 tiles with no fallback overlay. Slow tiles at the moment of the critic's screenshot are the likely cause. The risk is real on a phone hotspot; the 5 s offline image covers a full outage.
- Fix: none in code. Check the tiles on the demo laptop and hotspot during your dry run.
- Effort: 0 min.

### Rejected
- **Opening the evidence page logs an export; no link back; pilot equals N1** (critic 12). Brief 6.2 requires "Every open of this page is logged in the incident timeline". The page opens in a new tab, as the brief says. The pilot position is the bench's data: the firmware puts the "pilot" at the circle centre, which is HOME, which is N1.
- **"Heard by" cut off; Remote ID and Timeline below the fold** (critic, first screen). Brief 6.1 says the incident panel scrolls on its own. Page checks find no unreachable region at any size.
- **"Possible" never appears** (critic, A4). Brief 6.1 "Constant values" covers it: all four nodes receive in the demo data.
- **Empty state reads "No Remote ID broadcasters received"** (critic, police step). A misquote: the UI string is "No Remote ID broadcasts received" (grep finds no "broadcasters received" in `web/src` or `hub/`).
- **Empty band above the guard buttons** (critic 14, part). Brief 6.4 puts the two 72 px answers at the bottom for thumb reach with gloves.
- **The black primary button dominates the thumbnail** (critic 4, part). Brief 6.1 specifies the primary button as a `text` fill, and the thumbnail test doesn't list it as something to keep quiet. The map half of that finding is F3.

## Acceptance criteria (brief 13)
**Pass:**
- First screen at 1920. With F4 noted.
- Cold opens of every screen in fresh profiles:
  - 6.1: 2026-0001 amber accepted, 2026-0000 in Closed today.
  - 6.2: `/evidence/2026-0000`, full package.
  - 6.3: 4 nodes receiving.
  - 6.4: Start shift, then Standby.
- Page checks at every size and screen: nothing wider than the window, nothing cut off below, no overlaps or spills, only IBM Plex. The 960 page scroll is F6.
- Scenario 1: red "New · escalated" in 0,2–0,8 s; measured centre 0 m from N1; claim 2,0 km east.
- Scenario 0 for 5 minutes, amber, all checks passed: hub test (not watched live for 5 minutes).
- Scenario 3: exactly 8 TESTSWARM incidents, all red with MULTI and BURST; no rows added in the next 10 s.
- Timer: counts from receipt (UI within 1 s of the hub), stops on Accept, red "Overdue" after 30 s. The 90 s amber threshold is checked in code only.
- One filled button per state; keys A, D, P, C, E and Esc work.
- Every red and amber element carries its word and icon. A grayscale screenshot was taken and the labels are always text plus icon.
- Ban-word grep: nothing.
- Guard payload: no forbidden keys (hub test, live check).
- Evidence: pilot position in WGS84 and ETRS-TM35FIN; times in local and ISO UTC; opening it logs the export.
- No raw −1000, 255, 361 or 0.00000 on screen.
- Guard alert within 2 s of Dispatch (measured 0,0 s); answer back within 2 s (0,1–0,2 s). Phone emulated.
- Hub killed: Error in about 2 s; reconnects in 1,6 s without a reload (critic). The guard disconnected state was shown but not timed by me.
- SIM labels on the map and "Simulated" in 6.3.
- Hero script end to end on the simulator: 6 runs at 1920, 1440, 1280 and 960.

**Partly:**
- Thumbnail (amber claimed glyph small; F3 at the smaller sizes).
- Sponsor asks A1 and A6 (F1, F2).

**Not testable here:**
- Hero with the real node and test bench.
- Vibration and sound on a real Android phone.

## Total
- **Recommended, all confirmed and partly right except F11 and F14:** about 2 h 10 min of work. Run in parallel by two builders (hub: F4 hub part, F7, F10 hub part; UI: the rest), that is about 1 h 15 min of wall time.
- **Time left:** it is 09:57 UTC. 1 h 53 min remain until 11:50, then 13 min for your look.
- If you want a shorter set: F1, F2, F3, F4, F6 and F10 are the ones a judge sees in the hero moment and on the projector, about 1 h 15 min of work and about 40 min wall time.
