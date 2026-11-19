# Brief: Peregryn

Written 2026-11-19 by parallax-domain · Research: docs/parallax/domain-research.md · Checkpoint: docs/parallax/checkpoint.md

**When this brief disagrees:**
- With itself: the more specific part wins. A screen's own subsection in section 6 beats a summary, a principle or an acceptance criterion that describes the same thing.
- With the data: the data wins over any example value written here.
- Either way, the orchestrator logs the case in `docs/parallax/build-log.md`.

## 1. Summary
- Challenge: Founder Principles course (Aalto) live demo at Otaniemi, later shown to investors and grant reviewers (Business Finland, NATO DIANA). The demo must look and behave like a credible product for Finnish guarding companies' alarm centres and their patrol guards.
- Idea: Peregryn, passive drone detection for guarded critical sites. A grid of cheap sensor nodes receives drone Remote ID broadcasts and measures signal strength; a hub fuses detections, estimates where the transmitter really is, runs spoofing checks, and gives the alarm centre one incident per drone. The operator dispatches a patrol guard, whose phone shows the drone's approximate location; the police get an evidence package with the pilot position.
- Sponsor: none. Customers: Finnish guarding companies (Avarn and smaller firms first) and security managers of critical entities under the CER act (310/2025).
- Deadline: None: the founder set no date ("don't worry about deadline"). Hand-in: live demo on the founder's laptop with one real sensor node, the test bench transmitter and one Android phone.
- Who judges, and how they see it: course jury, then investors and grant reviewers; live demo, laptop screen mirrored to a projector or TV (unknown which), the phone shown in hand.
- Existing UI: None in code. A static mockups canvas exists (directions A dark and B light); B's layout and plain-language reasons are kept, the dark dashboard is removed (checkpoint section 9).
- Feedback so far: course feedback 26–27.10.2026: "Credibility must be solved first"; handle sensitive information securely; save the customer's own time; cost is not the main factor.
- Judging criteria (course and investor view; no published weights):
  | Criterion | Weight | What judges look for |
  | --- | --- | --- |
  | Credibility | Not published | Looks and behaves like a tool alarm centres would use; honest about what is real and simulated |
  | Customer fit | Not published | Fits how guarding companies and security managers work (alarm handling, police, CER) |
  | Differentiation | Not published | Something Loihde, Securitas/Validrone, Freya and Dedrone don't do: spoof checks on Remote ID |
  | Working demo | Not published | Live hardware to screen to phone, end to end |

## 2. Users
### Primary persona
| Field | Value |
| --- | --- |
| Role | Alarm centre operator (hälytyskeskuspäivystäjä) at a guarding company's EN 50518 alarm centre |
| Environment | 24/7 control room, dimmed lighting, seated, headset and phone; other operators nearby |
| Device | Desktop PC, assumed 2–3 monitors at 1920×1080; mouse and keyboard; Peregryn is one browser window among alarm, camera and access-control software |
| Session length | 8–12 h shifts (up to 14 h), tool open all shift |
| Frequency | Drone alarms rare (a few per site per month at most) inside a stream of burglary, fire and technical alarms; benchmark ≤6 alarms per operator per hour |
| Stress | Priority 1 alarms must be accepted within 30 s (80 %) / 60 s (98.5 %); wrong 112 calls and needless call-outs cost credibility; a missed reconnaissance flight costs the customer |
| Expertise | Often junior: guard card, basic IT, sometimes no prior security work; no radio knowledge; knows alarm handling words |
| Vocabulary | alarm, accept (kuittaus), assessment, unfounded alarm, site, site procedure, site contact, dispatch guard, call-out, time to accept, event report, drone detection |

### Secondary users
- **Patrol guard (piirivartija)**: Android phone, alone, nights, cold, gloves, often in a car. Needs: an unmistakable alert, where to look, and two buttons. Must never be sent toward the pilot.
- **Site security manager (turvallisuuspäällikkö)**: reads the CER initial-notice draft and the police package after the event.
- **Police**: receive the evidence package; never use the tool.

### Viewports
| Viewport (width × height) | Who sees the tool at this size | What changes from the primary layout |
| --- | --- | --- |
| 1920 × 970 | Operator, alarm centre desktop | Primary layout: alarm list 320 px, map flexible, incident panel 420 px |
| 1440 × 800 | Founder's laptop, mirrored to projector | Alarm list 280 px, incident panel 380 px, map flexible |
| 1280 × 720 | Projector at 1280×800 with browser chrome | Alarm list 260 px, incident panel 360 px; incident panel scrolls |
| 960 × 970 | Operator who snaps the window to half a screen | Map on top (45 % height); below it a tab bar "Alarms · Incident" switching the two panels |
| 412 × 915 | Patrol guard, Android phone | Guard app (6.4) only; the operator screens are not designed for phones |

At every viewport listed, every region can be reached by scrolling, no text is drawn over other text, and the page is no wider than the window.

## 3. Core tasks (ranked)
| Rank | Task | Trigger | Decision made | Information needed | Done looks like |
| --- | --- | --- | --- | --- | --- |
| 1 | Accept and assess a drone alarm | New incident, or an incident escalates (amber → red) | Possible or confirmed; can the ID be trusted | Level and its reason, spoof verdict sentence, claimed vs measured on the map, which nodes heard it, time waiting | Incident state "Accepted", timer stopped, assessment visible |
| 2 | Decide the response | Incident accepted | Dispatch guard, notify police, close as harmless or unfounded | Site procedure, police criteria, guard availability | Guard dispatched, police notified (logged), or closed with a reason |
| 3 | Follow up and close | Guard answers, drone disappears | Close now or keep watching | Guard answer and time, last seen time | Incident "Closed" with result and actions |
| 4 | Report | Incident accepted or closed | What police and the security manager get | Track, times, IDs, pilot position, guard answer, checks | Evidence package opened, printed or downloaded; export logged |
| 5 | Check sensors | Status bar shows a node not receiving | Trust the silence or report a fault | Node list, last packet age | Fault noted or resolved |

## 4. Domain facts and assumptions
### Facts
- Operators are often junior: Avarn hires summer workers with no security background as alarm centre operators. [Duunitori, Avarn](https://duunitori.fi/tyoelama/avarn-security-kesatyo-vartiointialalla)
- Alarm-centre terms (hälytyspäivystäjä, kohdekortti, aiheeton hälytys, hälytystiedon arviointi) and report fields (time received, cause, guard arrival, actions, end time, contact informed). [Finance Finland 2026](https://www.finanssiala.fi/wp-content/uploads/2026/06/fa-murtohalytysjarjestelmat-ja-palvelut-ohje_2026.pdf)
- EN 50518 Priority 1 alarms: 80 % accepted within 30 s, 98.5 % within 60 s, from receipt. [Kiwa interpretation](https://careers.kiwa.com/globalassets/netherlands/kiwa-ncp/pdf/kiwa-guidance-and-interpretation-document-security-marc-50518---k21030-en-v8.pdf)
- Police: report a drone in a prohibited area, near a critical site, dangerous, or possibly reconnoitring; don't call 112 for every drone; pilots usually leave before police arrive. [Yle 26.9.2025](https://yle.fi/a/74-20185153)
- Public guidance: keep 150 m, don't seek the drone's origin, document from a distance. Keminmaa 2026 guidance, valtioneuvosto.fi (domain-research.md source 34)
- Remote ID has no authenticity or spoofing protection (EN 4709-002 §1.2); the operator-ID checksum includes 3 secret characters that are never broadcast. [EN 4709-002 sample](https://cdn.standards.iteh.ai/samples/72429/), [Wingtra](https://knowledge.wingtra.com/en/oprn)
- C0 and C4 drones don't broadcast Remote ID; EASA proposes lowering the threshold to 100 g. [EASA Opinion 06/2026](https://www.easa.europa.eu/en/document-library/opinions/opinion-no-062026)
- Remote ID encodings: lat/lon ×1e-7°, altitude 0,5 m steps with −1000 = unknown, speed 0,25 m/s steps with 255 = unknown, direction 361 = unknown, 0,0 = invalid; Location ≥1 Hz. [opendroneid-core-c](https://github.com/opendroneid/opendroneid-core-c)
- Real tools: map in the centre with list and detail beside it; drone/pilot/home as linked glyphs; red alert, amber unknown, blue own sensors, grey stale; verify step and alarm count. Dedrone, DroneShield, D-Fend, Milestone (domain-research.md, Real tools reviewed)
- No reviewed product shows Remote ID spoof checks on screen. domain-research.md, Q7
- High-performance HMI: neutral background, saturated colour only for abnormal states, alarm colours never reused. [Control Global](https://www.controlglobal.com/articles/2017/give-the-operators-what-they-need)
- Only Loviisa, Olkiluoto and Kilpilahti are permanent prohibited areas; no substation zone found. [Traficom](https://traficom.fi/en/where-flying-prohibited)
- CER §16–17: initial notice within 24 h of awareness for significant incidents, with when and how detected, nature, likely cause, consequences and users affected, cross-border effects. [CER §16 transcription](https://www.cyberday.ai/requirement/cer-finland-16-ss-poikkeamia-koskeva-ilmoitusvelvollisuus)
- Pilot location and operator number are personal data; Helsinki's drone situation picture keeps them 3 years under Art. 6(1)(e). [Helsinki privacy notice](https://www.hel.fi/static/liitteet-2019/Kaupunginkanslia/Rekisteriselosteet/Kymp/Droonienseurannan-tietosuojaseloste.pdf)
- Android 14+: full-screen alerts are granted by default only to calling and alarm apps. [Android 14 changes](https://developer.android.com/about/versions/14/behavior-changes-14)
- Finnish formats: 19.11.2026, 14.02 (14:02 accepted in software), decimal comma, space thousands separator, EET UTC+2 on the demo date. [Date and time notation in Finland](https://en.wikipedia.org/wiki/Date_and_time_notation_in_Finland)

### Assumptions
- Operators run 1920×1080 screens and Peregryn shares them — if they have a dedicated screen, density can grow.
- Peregryn runs as its own window, not inside the alarm software — if integration is required, S1 becomes a detail view behind their alarm list.
- Drone alarms are Priority 1 — if Priority 2, the timer threshold becomes 90 s (one constant).
- The Undergraduate Centre real node sits at 60.18660, 24.82800 — the founder checks it on a map before the demo; all site geometry is relative to it.
- The demo substation is fictional and drawn next to the Undergraduate Centre — labelled "Demo site" in the UI.
- English UI for the demo — a Finnish version later uses the vocabulary table in domain-research.md.

### Sponsor asks
| # | Ask, in their words | Where they said it | Met by (screen and element), or "Declined: <why>" |
| --- | --- | --- | --- |
| A1 | "Credibility must be solved first" | Course feedback, Team Brief | 6.1 map claimed/measured pair; 6.1 assessment sentence; "SIM" node labels; status bar coverage line |
| A2 | Handle sensitive site information securely | Course feedback, Team Brief | 6.1 pilot row "In evidence package (police only)"; 6.2 export audit line; guard payload without pilot fields (6.4) |
| A3 | Save the security manager's time; data that slots into the risk assessment | Team Brief | 6.2 tab "CER initial notice (draft)" |
| A4 | Two alert levels, "possible" and "confirmed" | Team Brief | 6.1 alarm row level label with its one-line reason |
| A5 | "Police-ready evidence package in one tap" | Idea note | 6.1 button "Evidence package" → 6.2 |
| A6 | "A claimed position that doesn't match our measured direction is a high-priority alert" | Idea note | POS check → red, Priority 1 (6.1, section 10 rules) |
| A7 | Flag repeat visits | Idea note, Team Brief | Declined for the demo: one site, no history; shown as "Repeat visits — coming later" in 6.3 |
| A8 | Pilot location to police only; the guard sees a drone and approximate location | Founder, this session | 6.4 shows no pilot or operator fields; 6.1 operator sees "In evidence package (police only)" |

## 5. Domain design principles
1. **Colour marks abnormal states only.** The screen is neutral grey; red means "ID looks fake", an unaccepted Priority 1 alarm or an overdue timer; amber means a drone with a valid ID in the zone; blue means our own sensors and measurements. Normal states stay grey; green appears only as text. Why: high-performance HMI practice (Control Global; ISA blog) and the colour conventions shared by Dedrone, DroneShield and D-Fend.
2. **One incident per drone, with an explicit accept.** Repeated packets, both radios and all nodes fold into one incident; the operator accepts it once and a timer shows how long it waited. An escalation (amber → red) needs a new accept. Why: EN 50518 acceptance timing; ISA-18.2 acknowledgement states; L3Harris on duplicate alerts.
3. **Say what was measured, not what the drone claims.** Remote ID values are labelled "Claimed (Remote ID)"; our position estimate is "Measured (sensors)" with its uncertainty. Unknown values show "—". Why: EN 4709-002 §1.2; opendroneid encodings; Royal Military Academy HF study on explicit uncertainty.
4. **Tell the next step in plain words.** Each incident state has one primary action, and the assessment is a sentence, so a junior operator never interprets RF data. "Notify police" shows which police criterion applies. Why: junior operators (Avarn); police "don't call 112 for every drone".
5. **Be honest about coverage.** The tool says "Remote ID broadcasters only" and "No Remote ID broadcasts received", never "clear"; simulated nodes are labelled SIM. Why: Dronetag reviews; course feedback on credibility.
6. **The guard observes, never approaches.** The guard app shows only colour, approximate area and two answers, with "Keep 150 m. Don't look for the pilot." Why: 2026 public guidance; GDPR minimisation; founder decision A8.

### Where this beats today's tools
| Today's tools | This build | Source of the weakness |
| --- | --- | --- |
| Remote ID position shown as truth; confidence hidden in numbers | Claimed and measured positions side by side on the map, measured with its uncertainty circle, joined by a dashed line labelled with the gap; one-sentence verdict | EN 4709-002 §1.2; Doroftei et al., AHFE 2026; no spoof checks in 11 tools reviewed |
| One object, many alerts | One incident per drone, fused across nodes and radios | Brian Shand, L3Harris, Shephard 1.9.2026 |
| Reports reach police late; security manager writes the CER notice by hand | Evidence package and CER initial-notice draft generated from the incident in one click | Yle (pilots gone before police arrive); CER §16–17 |

## 6. Screens
### First-screen test
- **Opens on:** 6.1 Operator · Live at `/`, with the demo seed loaded (section 10, mock data plan): simulator running scenario 0 (normal), incident 2026-0001 for TESTBENCH0001 accepted, amber, still open; one closed incident 2026-0000 from 13.48 in the Closed tab.
- **Headline:** one sentence in the headline strip, computed from the top incident (highest severity, then oldest unaccepted, then newest):
  - Red: "Drone in protected zone. ID looks fake: {verdict}." where {verdict} is the first failed check's sentence (section 6.1 Checks). Example: "Drone in protected zone. ID looks fake: it claims to be 2,0 km east, but our sensors measure it 40 m from node N1."
  - Amber: "Drone in protected zone. ID valid: {uas_id}, {height} m above take-off, {distance} m from the site." Example: "Drone in protected zone. ID valid: TESTBENCH0001, 20 m above take-off, 30 m from the site."
  - No active incident: "No Remote ID broadcasts received at Otaniemi substation. Sensors {receiving}/{total} receiving."
  - "in protected zone" becomes "near the protected zone" when neither position is inside the 300 m zone.
- **Questions the first screen answers:**
  | Question | Answer from the data (query or file) | Where on the first screen it is read |
  | --- | --- | --- |
  | Is there a drone alarm now, and how many? | `count(incidents where state != closed)` from `OperatorState.incidents` | Alarm list header "Alarms · {n} active"; headline |
  | Which needs me first, and can its ID be trusted? | top incident by severity then age; `severity` red/amber | First alarm row's label "ID looks fake" / "ID valid"; headline |
  | How long has it waited? | `now - incident.received_at` while state is New | Timer at the right end of the headline strip, "Waiting 0:18" |
  | Can I trust the silence? | `nodes where receiving` / `nodes`; coverage text constant | Status bar "Sensors 4/4 receiving (1 real, 3 simulated) · Remote ID broadcasters only" |
  | What do I do next? | `incident.state` → primary action (6.1 Components) | The one filled button in the incident panel |
- **Thumbnail test:** in a screenshot of 6.1 at 1920×970 shrunk to a quarter of its size, what catches the eye is the severity label at the start of the headline, the headline sentence, the timer, and the red or amber claimed marker with the blue measured circle on the map, and not the wordmark, the navigation tabs, the layer toggles, the legend or the status bar.

### 6.1 Operator · Live
- **Purpose:** accept, assess and respond to drone alarms at one site · **Serves task:** 1 Accept and assess, 2 Decide the response, 3 Follow up and close
- **Primary view type:** map with an alarm queue and a detail panel
- **Top emphasis:** the headline sentence and the timer, because accepting within 30 s and judging "can the ID be trusted" are the decisions; on the map, the claimed marker and the measured circle.
- **Layout regions:**
  | Region | Position and share of the screen | Contents |
  | --- | --- | --- |
  | Top bar | Full width, 48 px | Wordmark "Peregryn"; site "Otaniemi substation · Demo site"; tabs "Live", "Sensors"; clock "19.11.2026 14.02.31 EET"; "Operator · Control room" |
  | Headline strip | Full width, 64 px, below top bar | Severity label (icon + word), headline sentence, timer at right |
  | Alarm list | Left, 320 px (1920), 280 px (1440), 260 px (1280) | Header "Alarms · {n} active", tabs "Active" / "Closed today", alarm rows |
  | Map | Centre, remaining width, full height between headline strip and status bar | Basemap, site, zone, nodes, drones; toolbar top-left; legend bottom-left; off-map arrows at edges |
  | Incident panel | Right, 420 px (1920), 380 px (1440), 360 px (1280) | Incident header, severity banner, timer, actions, checks, claimed vs measured, Remote ID, timeline |
  | Status bar | Full width, 32 px, bottom | Sensor summary and coverage, data age, source, link "Sensors" |
- **Scrolling:** at 1920×970 the alarm list and the incident panel each scroll on their own; the map, top bar, headline strip and status bar never scroll. At 1440×800 and 1280×720 the same. At 960×970 the map takes the top 45 % and a tab bar "Alarms · Incident" switches the panel below it, which scrolls.
- **Components:**
  - **Wordmark:** "Peregryn" in IBM Plex Sans 600, 16 px, `text` colour, no icon until a logo is chosen.
  - **Clock:** IBM Plex Mono 13 px tabular, local time Europe/Helsinki, format `DD.MM.YYYY HH.MM.SS EET`, updates every second.
  - **Severity label:** red: icon `TriangleAlert` + "ID looks fake", white text on `alarm` fill, radius 4 px, height 28 px; amber: icon `CircleCheck` + "ID valid", `text` on `caution` fill. Never colour without the word.
  - **Timer:** "Waiting m:ss" while New (counts from `received_at`), `text` colour until 30 s (red severity) or 90 s (amber), then `alarm` text with "Overdue"; after accept shows "Accepted in m:ss" in `text-muted`.
  - **Alarm row** (64 px tall, full list width): line 1: severity label (small, 22 px) + state text right-aligned; line 2: UAS ID in mono + level "Confirmed"/"Possible" in `text-muted`; line 3: "In zone · 0:18" (position and age since received). Selected row gets `bg` background and a 1 px `border` outline. New rows are inserted at their sorted place; sort: unaccepted first, then severity red before amber, then newest.
  - **Level rule:** "Confirmed" when Remote ID was decoded and at least 2 nodes heard the transmitter in the last 10 s (position measurable); "Possible" when only 1 node heard it; the reason shows as a tooltip and in the panel: "Heard by 1 node: position can't be measured".
  - **States of an incident** (`incident.state`): `new`, `accepted`, `guard_dispatched`, `guard_answered`, `closed`. Escalation: when severity rises from amber to red, the state returns to `new` with label "New · escalated", the timer restarts, and the event is logged.
  - **Primary action** (one filled button, 44 px tall, `text` fill with white text, full panel width): `new` → "Accept" (key A); `accepted` → "Dispatch guard" (key D); `guard_dispatched` → no filled button, text "Guard notified 14.02.35 · waiting for answer"; `guard_answered` → "Close incident" (key C); `closed` → none.
  - **Secondary actions** (outline buttons, 36 px): "Notify police…" (key P), "Close…" (key C when not primary), "Evidence package" (key E). Disabled until accepted, except Evidence package.
  - **Notify police dialog:** title "Notify police (112)"; checklist of the police criteria: "Inside a prohibited area", "Near a critical site", "Flying dangerously", "Possible reconnaissance", "Drone has fallen"; button "Mark as notified" enabled when at least one is ticked; logs "Police notified (112) · criteria: …" with time. The app never calls; it records. Note under the list: "Police ask not to call 112 for every drone."
  - **Close dialog:** reasons (radio): "Harmless or authorised flight", "Unfounded: no drone", "Drone left the area", "Handled: police notified"; optional note (200 chars); button "Close incident".
  - **Assessment block:** the verdict sentence (emphasis 2) under the severity banner; for amber: "Remote ID and our measurement agree within {gap} m."
  - **Checks list:** heading "Checks"; one row per check, 2 columns: code tag (mono 11 px, 1 px `border`, radius 3 px) and sentence. Failed: `TriangleAlert` icon + sentence in `alarm` text. Passed: `Check` icon + sentence in `text-muted`. Order: failed first, then POS, PHYS, RSSI, MULTI, BURST, OPDIST. Sentences:
    - POS failed: "It claims to be {gap} {dir} of where our sensors measure it ({nodes} nodes, ±{r} m)." passed: "Claimed and measured positions agree within {gap} m."
    - PHYS failed: "It jumped {d} m in {dt} s ({v} m/s); no drone flies that fast." / "It reports {v} m/s." passed: "Speed and climb are physically possible."
    - RSSI failed: "Signal {rssi} dBm is too strong for {d} away (expected below {limit} dBm)." passed: "Signal strength fits the claimed distance." (not checked under 100 m: "Too close to judge by signal strength.")
    - MULTI failed: "One transmitter sent {n} different drone IDs in 60 s." passed: "One ID per transmitter."
    - BURST failed: "{n} new drones appeared within 10 s." passed: "No burst of new drones."
    - OPDIST failed: "The pilot is {d} km from the drone." passed: "Pilot within radio range of the drone." (the pilot position itself is never shown)
  - **Claimed vs measured table:** two value columns with headers "Claimed (Remote ID)" and "Measured (sensors)"; rows: Position (claimed `60.18712° N, 24.86411° E ±10 m` / measured `60.18667° N, 24.82811° E ±40 m`), Distance to site (`2,0 km` / `40 m`), Height (`20 m above take-off` / "—"), Speed (`5,0 m/s` / "—"), Heading (`090° (E)` / "—"), Heard by (— / `N1 −52 dBm · N2 −88 · N3 −90 · N4 −91`).
  - **Remote ID block:** UAS ID (mono), ID type ("Serial number"), aircraft type ("Multirotor"), Operator ID (mono) with a small "Personal data" tag, Self ID text, Status ("Airborne"), Pilot: `Lock` icon + "In evidence package (police only)".
  - **Timeline:** newest at the bottom, each line `HH.MM.SS` (mono) + event text: "Received", "Escalated: ID looks fake (POS, PHYS, RSSI)", "Accepted by Operator", "Guard dispatched", "Guard: I can see it", "Police notified (112) · criteria: Near a critical site", "Evidence package exported", "Closed: Handled: police notified".
  - **Map toolbar** (top-left, over the map, `surface` with 1 px `border`): segmented "2D · 3D"; layer toggles "Remote ID" (on, not switchable off), "RF fingerprint · coming later" (disabled), "Acoustic · coming later" (disabled).
  - **Map layers:** basemap CARTO Positron; site polygon (1,5 px `text-muted` stroke, 8 % `text` hatch fill, label "Otaniemi substation (demo site)"); zone circle 300 m (`zone`, 1,5 px dashed 6 4, 6 % fill, label "Protected zone 300 m" at the top); real node: filled `own` circle 12 px, label "N1" mono below; simulated node: 12 px ring 2 px dashed `own`, label "N2 SIM"; node not receiving: `stale` ring, label "N3 · no data"; measured position: `own` circle with radius = uncertainty in metres, 12 % fill, 2 px stroke, 6 px centre dot; claimed position: drone glyph (quad-X, 20 px) in `alarm` marker or `caution` marker colour with a 1,5 px `text` outline and label "Claimed · {uas_id}"; claimed track: last 60 s, 2 px line in the same colour, segments older than 10 s in `stale`; gap line: 1,5 px dashed severity colour from measured centre to claimed marker with a chip "Gap 2,0 km" at its midpoint, drawn when gap > uncertainty radius; off-map claimed: arrow at the map edge in severity colour with chip "Claimed 2,0 km E →", click fits both in view. No pilot glyph, no guard position.
  - **Legend** (bottom-left over the map): "Measured by our sensors" (blue circle), "Claimed by Remote ID" (drone glyph), "Real node", "Simulated node".
  - **3D view:** three.js scene in the map region: ground plane in `map-base` with the site outline, zone ring and node pillars (real solid, SIM wireframe), claimed drone as a sphere at its claimed height with a vertical drop line, measured position as a translucent `own` cylinder (radius = uncertainty, height 0–120 m); orbit with mouse; same colours as 2D.
  - **Status bar:** "Sensors {r}/{t} receiving ({real} real, {sim} simulated) · Remote ID broadcasters only · Data {age} s old · Source: {Live node + simulator | Simulator | Replay}" and link "Sensors".
- **Data fields:**
  | UI label | Source | Format | Example (record ID) | Longest real value |
  | --- | --- | --- | --- | --- |
  | UAS ID | `basic_id.id` | as broadcast, mono | TESTBENCH0001 (test bench) | 20 chars (Basic ID field limit); test data 13 |
  | ID type | `basic_id.id_type` | 1 Serial number, 2 Registration, 3 UTM UUID, 4 Session ID | Serial number | "Registration (CAA)" 18 |
  | Aircraft type | `basic_id.ua_type` | 2 → "Multirotor", 1 → "Aeroplane", 0 → "—" | Multirotor | "Helicopter or multirotor" 24 |
  | Operator ID | `operator_id.id` | as broadcast, mono | TEST-OPERATOR (test bench) | 20 chars; EU format 16 (FIN87astrdge12k8) |
  | Self ID | `self_id.text` | as broadcast | TEST BENCH NOT A DRONE | 23 chars |
  | Claimed position | `location.lat`, `location.lon` | 5 decimals + ° N/E, decimal point | 60.18712° N, 24.86411° E | 26 chars |
  | Height | `location.height` | integer m + "above take-off"; −1000 → "—" | 20 m above take-off | "1 250 m above take-off" |
  | Speed | `location.speed` | 1 decimal, comma, m/s; 255 → "—" | 5,0 m/s | "254,3 m/s" |
  | Heading | `location.dir` | `DDD° (NE)`; 361 → "—" | 090° (E) | "315° (NW)" |
  | Status | `location.status` | 1 On ground, 2 Airborne, 3 Emergency, 0 "—" | Airborne | "Emergency" |
  | Measured position | `derived: fusion estimate (section 10)` | 5 decimals + "±{r} m" | 60.18667° N, 24.82811° E ±40 m | 33 chars |
  | Heard by | `derived: nodes with RSSI in last 3 s, median dBm` | `N1 −52 dBm · N2 −88 …` | N1 −52 dBm · N2 −88 · N3 −90 · N4 −91 | 4 nodes, 38 chars |
  | Distance to site | `derived: distance from position to site polygon edge, 0 inside` | < 1 000 m as "40 m", else "2,0 km" | 2,0 km | "12,4 km" |
  | Gap | `derived: distance(claimed, measured)` | as distance | 2,0 km | "12,4 km" |
  | Age / timer | `derived: now − received_at` | m:ss; ≥ 1 h as h:mm:ss | 0:18 | "1:02:45" |
  | Incident ID | `derived: YYYY-NNNN per site` | mono | 2026-0001 | 9 chars |
- **When a row doesn't fit:** in the alarm list, the UAS ID truncates with an ellipsis and the full value in a tooltip; the severity label and the age never truncate. In the claimed vs measured table, labels never truncate; values wrap at a space. Self ID wraps.
- **Constant values:** level "Confirmed" fills every row while all four nodes receive (demo data); it is shown as small `text-muted` text, never coloured, and only "Possible" draws attention through its reason line. "Remote ID broadcasters only" is constant and appears once in the status bar.
- **Charts:** None.
- **States:**
  | State | What the user sees |
  | --- | --- |
  | Empty | Headline "No Remote ID broadcasts received at Otaniemi substation. Sensors 4/4 receiving."; alarm list "No active alarms" with the Closed tab count; incident panel "Select an alarm" plus the last closed incident's one-line summary; map shows site, zone, nodes |
  | Loading | Top bar and map skeleton with the site outline from config; alarm list and panel show "Connecting to hub…"; no headline sentence until the first state arrives (max 3 s) |
  | Error | Hub WebSocket lost: headline strip replaced by "Connection to the hub lost {age} s ago. Data on screen is frozen." in `text` on `bg` with `WifiOff` icon; every value keeps its last value with `stale` colour; retries every 2 s, shows "Reconnected" for 3 s |
  | Alert | New or escalated incident: alarm row inserted at its sorted place, headline switches, timer starts, a short two-tone sound plays once (not repeating), tab title becomes "(1) Peregryn"; overdue timer turns `alarm` text "Overdue 0:31" |
  | Stale data | Drone with no packets for 10 s: claimed marker and track turn `stale`, row line 3 shows "Last heard 0:42 ago"; after 60 s the incident stays open with "Lost contact" and the primary action becomes "Close…" |
- **Interactions:** when nothing is selected, the top incident under the default sort is selected automatically, so keyboard actions always have a target; click a row selects the incident (map pans to fit claimed and measured); click a marker selects its incident; click the off-map arrow fits both positions; hover a check code shows the check's rule; map wheel zoom and drag; 2D/3D toggle keeps the selection.
- **Keyboard shortcuts:** A Accept, D Dispatch guard, P Notify police…, C Close…, E Evidence package, ↑/↓ move selection in the alarm list, Esc closes dialogs. Shown as hints on the buttons ("Accept · A"). Alarm-centre tools and the counter-drone HF study expect hotkeys for acknowledge and escalate.

### 6.2 Operator · Evidence
- **Purpose:** give the police and the security manager everything they need from one incident · **Serves task:** 4 Report
- **Primary view type:** document (A4 portrait print layout), opened in a new browser tab at `/evidence/{incident_id}`
- **Top emphasis:** time window (first and last heard), measured position, pilot position.
- **Layout regions:**
  | Region | Position and share of the screen | Contents |
  | --- | --- | --- |
  | Toolbar | Top, 48 px, hidden when printing | Tabs "Police package" / "CER initial notice (draft)"; buttons "Print or save PDF", "Download data (JSON)"; audit line |
  | Document | Centre column, 794 px (A4 at 96 dpi), white `surface`, 32 px padding | The selected tab's content |
- **Scrolling:** the whole page scrolls; toolbar sticks to the top. At 1280×720 the document column keeps 794 px; below 860 px wide it becomes full width.
- **Components:**
  - **Audit line:** "Exported by Operator · Control room, 19.11.2026 14.03.10 EET. Contains personal data (operator ID, pilot position): police only." Every open of this page is logged in the incident timeline.
  - **Police package**, sections with level-2 headings: 1 Summary (incident ID, site, address "Otakaari 1, 02150 Espoo", first heard, last heard, duration, severity and checks failed, each time in local `19.11.2026 14.02.11 EET` and ISO `2026-11-19T12:02:11Z`); 2 Map (static, non-interactive Leaflet map fitted to the measured track, the claimed track and the pilot position; pilot as a person glyph in `text` labelled "Pilot ({take-off point|live})"); 3 Positions table (every 5 s: time, claimed lat/lon, measured lat/lon ±, gap); 4 Remote ID as broadcast (all fields, operator ID, pilot position in WGS84 decimal degrees and ETRS-TM35FIN N/E metres, pilot location type); 5 Checks (the 6.1 sentences with numbers); 6 Sensors (node, real or simulated, packets, median RSSI); 7 Guard observation (answer and time); 8 Actions (the timeline); 9 Data handling ("Generated by Peregryn from passive reception of Remote ID broadcasts (EN 4709-002). Remote ID is not authenticated; measured positions come from our sensor network.").
  - **CER initial notice (draft):** fields from CER act §17: "When and how detected", "Nature of the incident", "Likely cause", "Consequences and users affected" (empty input "[To be assessed by the security manager]"), "Cross-border effects" ("None known"), plus a line "If the security manager judges this a significant incident, the initial notice is due by 20.11.2026 14.02 EET (24 h after detection)." and checkbox "Significant incident (decided by the security manager)". No pilot data in this tab.
- **Data fields:** as 6.1 plus `system.op_lat`, `system.op_lon` (pilot position, 5 decimals), `derived: pyproj EPSG:4326 → EPSG:3067` (ETRS-TM35FIN, integer metres "N 6 674 512 E 380 233"), `system.op_alt` (m, −1000 → "—").
- **When a row doesn't fit:** positions table columns never truncate; the table font drops to 11 px mono in print.
- **Constant values:** None: checked against the test bench scenarios (every sample has a different time and position).
- **Charts:** the static map; reads as "the drone said it was there, our sensors measured it here, the pilot stood there"; works from 400 × 300 px.
- **States:**
  | State | What the user sees |
  | --- | --- |
  | Empty | Unknown incident ID: "No incident {id}. Open an incident from the Live screen." with a link |
  | Loading | Document skeleton with section headings, "Building evidence package…" |
  | Error | "Couldn't build the package: {reason}. The incident data is safe in the hub." and button "Try again" |
  | Alert | Incident still open: banner above the document "Incident still open; this package covers 14.02.11–14.03.10 and will grow." with "Refresh" |
  | Stale data | Hub offline: banner "Hub not reachable; showing the package as exported at {time}." |
- **Interactions:** tab switch, print (`window.print()`), download JSON (`GET /api/incidents/{id}/evidence`).
- **Keyboard shortcuts:** Ctrl+P prints (browser default). None other: a document view.

### 6.3 Operator · Sensors
- **Purpose:** show whether every node is receiving, so the operator can trust "no broadcasts" · **Serves task:** 5 Check sensors
- **Primary view type:** table
- **Top emphasis:** nodes not receiving and the age of their last packet.
- **Layout regions:**
  | Region | Position and share of the screen | Contents |
  | --- | --- | --- |
  | Top bar | As 6.1 | Tab "Sensors" selected |
  | Summary line | Full width, 48 px | "4 of 4 nodes receiving · 1 real, 3 simulated · Remote ID only" |
  | Node table | Full width, max 1200 px | One row per node |
  | Coming later | Below the table | Rows "RF fingerprinting", "Acoustic", "Repeat visits across sites", each "Coming later" in `text-muted` |
- **Scrolling:** the page scrolls; the table header sticks.
- **Components:** table columns: Node (mono "N1"), Location ("Undergraduate Centre", "NE fence"…), Type ("Real" / "Simulated"), Radios ("WiFi ch 6 · Bluetooth" from board status), Status ("Receiving" in `ok` text with `Check`, "No data" in `text` with `CircleSlash` and `stale` row text), Last packet ("2 s ago"), Packets (5 min) (integer, tabular), Boards ("WiFi alive · BLE alive" from `status` lines, real node only).
- **Data fields:** `status.seen`, `status.channel`, `status.src` per board; `derived: last packet time per node`; config `site.json` nodes.
- **When a row doesn't fit:** Location truncates with tooltip; Status and Last packet never truncate.
- **Constant values:** Type is "Simulated" on 3 of 4 rows; stated once in the summary line and kept in the column because the founder wants simulation visible.
- **Charts:** None.
- **States:**
  | State | What the user sees |
  | --- | --- |
  | Empty | No nodes configured: "No sensor nodes configured. Add nodes in hub/site.json." |
  | Loading | Table skeleton with 4 rows |
  | Error | Hub lost: as 6.1 Error |
  | Alert | Node with no packets for 15 s: row Status "No data", summary "3 of 4 nodes receiving"; a `fault` event (not red) is added to 6.1's status bar: "N3 not receiving since 14.05.12" |
  | Stale data | Board status older than 10 s: "Board status 12 s old" in the Boards column |
- **Interactions:** click a node row highlights it on the 6.1 map when returning to Live.
- **Keyboard shortcuts:** None: a reference view.

### 6.4 Guard app
- **Purpose:** get the guard's eyes on the drone and their answer back fast · **Serves task:** 2–3, the guard's part
- **Primary view type:** single full-screen alert
- **Top emphasis:** severity colour with its word, the location phrase, the two answer buttons.
- **Layout regions:**
  | Region | Position and share of the screen | Contents |
  | --- | --- | --- |
  | Alert band | Top, 220 px, full width | `g-alarm` or `g-caution` fill; "Drone alert" (24 px 600); severity word + icon; "Sent 14.02.35 · 4 s ago" |
  | Location | 120 px | Location phrase (22 px 600), "Within about {r} m", safety line |
  | Mini map | 260 px | CARTO Dark Matter tiles, site outline, circle in severity colour, north arrow; no zoom controls, pinch allowed |
  | Answers | Bottom, 2 × 72 px buttons with 12 px gap, 16 px side padding | "I can see it" (filled `g-text` on `g-bg` inverted), "Can't see it" (2 px `g-border` outline) |
- **Scrolling:** none at 412×915; below 760 px tall the mini map shrinks to 160 px.
- **Components:**
  - **Start shift screen** (first open): heading "Start shift", site name, readiness checklist with live ticks: "Sound on" (test button plays the alert tone), "Vibration works" (test button), "Screen stays on" (Wake Lock granted), "Connected to control room"; button "Start shift" (unlocks audio, requests wake lock). Without it alerts can't sound, so the page says so.
  - **Standby:** "On patrol" (24 px), "No drone alerts.", connection line "Connected to control room" with `Check`, shift start time; on disconnect: "Not connected: alerts won't arrive. Reconnecting…" in `g-text` on a `g-caution` band (a fault, not an alarm).
  - **Alert:** vibration pattern 400-200-400 ms repeated every 3 s and a two-tone sound every 3 s until answered; screen stays on.
  - **Location phrase rule:** position = measured centre (claimed if no measurement), rounded to 25 m; radius = max(100, uncertainty rounded up to 50) m; within 150 m of the polygon edge, inside or outside → "Near the {sector} fence", with the sector from the site centre's bearing to the position in 8 compass sectors (north, north-east, …); more than 150 m inside → "Inside the site"; otherwise "{distance rounded to 50 m} m {sector} of the site".
  - **Safety line:** "Keep 150 m away. Don't look for the pilot." in `g-muted`, always on the alert.
  - **Reported:** big `Check` + "Reported: I can see it" or "Reported: Can't see it", time, "The control room has your answer.", button "Change my answer" (48 px), log of alert received and answer.
  - **Closed by control room:** "Alert closed by the control room at 14.05.10." then back to Standby after 10 s.
- **Data fields:** guard payload only: `alert_id`, `severity` (red/amber), `sent_at`, `location_phrase`, `approx_lat`, `approx_lon`, `radius_m`, `state`. No UAS ID, operator ID or pilot fields.
- **When a row doesn't fit:** the location phrase wraps to two lines; buttons never shrink below 72 px.
- **Constant values:** None.
- **Charts:** the mini map; reads as "look toward this circle"; works from 300 × 160 px.
- **States:**
  | State | What the user sees |
  | --- | --- |
  | Empty | Standby (above) |
  | Loading | "Connecting to control room…" as plain text |
  | Error | Disconnected band (above); answers made while offline are queued and sent on reconnect, marked "Sending…" |
  | Alert | Alert layout (above), vibration and sound |
  | Stale data | Alert older than 2 min without update: "Last update 2 min ago" under the band |
- **Interactions:** tap answers; "Change my answer" returns to the Alert layout without vibration.
- **Keyboard shortcuts:** None: field mobile with gloves.

## 7. Visual system
- **Fonts (picked by the founder at the checkpoint):**
  | Role | Family | Weights | Features | Source and licence | Fallback stack |
  | --- | --- | --- | --- | --- | --- |
  | UI | IBM Plex Sans | 400, 600 | Digits tabular by default (checked in the 5.3.0 latin file: one advance width); no `zero` feature in this build | `@fontsource/ibm-plex-sans` 5.3.0, OFL 1.1 | `"IBM Plex Sans", system-ui, "Segoe UI", Roboto, sans-serif` |
  | Mono | IBM Plex Mono | 400, 500 | Tabular; dotted zero by default | `@fontsource/ibm-plex-mono` 5.3.0, OFL 1.1 | `"IBM Plex Mono", ui-monospace, "Cascadia Mono", monospace` |
  Load only `latin` and `latin-ext` subsets (ä ö å). IDs, coordinates, times, dBm and the timer are always mono.
- **Type scale:**
  | Token | Size / line height | Weight | Used for |
  | --- | --- | --- | --- |
  | `t-headline` | 20 / 28 px | 600 | Headline sentence |
  | `t-timer` | 20 / 28 px mono | 500 | Timer in the headline strip |
  | `t-title` | 16 / 24 px | 600 | Panel titles, assessment sentence, wordmark |
  | `t-body` | 14 / 20 px | 400 | Body, table cells, buttons (600) |
  | `t-small` | 12 / 16 px | 400 | Secondary labels, legend, status bar |
  | `t-data` | 13 / 18 px mono | 400 | IDs, coordinates, times, dBm |
  | `t-tag` | 11 / 16 px mono | 500 | Check code tags |
  | `g-band` | 28 / 34 px | 600 | Guard "Drone alert" |
  | `g-place` | 22 / 28 px | 600 | Guard location phrase |
  | `g-body` | 16 / 24 px | 400 | Guard body text |
  | `g-button` | 20 / 24 px | 600 | Guard answer buttons |
- **Emphasis levels:**
  | Level | Type token and weight | Used for |
  | --- | --- | --- |
  | 1 | `t-headline` 600, `t-timer` 500, severity label | The headline sentence, the timer, the severity label; in 6.2 the time window, measured position and pilot position; in 6.3 "No data" rows; in 6.4 the band and location phrase |
  | 2 | `t-title` 600 | Assessment sentence, panel titles, UAS ID in the incident header |
  | 3 | `t-body` / `t-small` / `t-data` 400 | Everything else |
- **Tabular figures:** Plex Sans and Plex Mono are tabular by default; additionally set `font-variant-numeric: tabular-nums` on the clock, timer, alarm age, table number columns and the positions table so a fallback font also aligns.
- **Colour tokens:**
  | Token | Hex | Meaning | Contrast on background | Used for |
  | --- | --- | --- | --- | --- |
  | `bg` | #E4E7EA | App background | `text` 13.3:1 | Page ground, selected alarm row |
  | `surface` | #F7F8F9 | Panels | `text` 15.6:1 | Alarm list, incident panel, top bar, status bar, dialogs, evidence page |
  | `text` | #1B1F24 | Primary text | — | Text, primary button fill, outlines on markers |
  | `text-muted` | #4B535C | Secondary text | 7.3:1 on `surface`, 6.3:1 on `bg` | Labels, passed checks, level text |
  | `border` | #7E868F | Separation | 3.5:1 on `surface` | 1 px region borders, outline buttons, tags |
  | `map-base` | #E9EBEC | Map ground (CARTO Positron) | — | Map background while tiles load |
  | `zone` | #3D454E | Protected zone | 8.1:1 vs map | Zone outline (dashed) and 6 % fill |
  | `alarm` | #B3261E fill, #A3241B text, #C62D22 marker | ID looks fake; unaccepted Priority 1; overdue timer | white on fill 6.5:1; text 7.0:1 on `surface`; marker 4.6:1 vs map | Red severity label, failed check text, claimed marker and track of a red incident, overdue timer |
  | `caution` | #F2B233 fill, #7A4E00 text, #A86F00 marker | Drone with valid ID in or near zone | `text` on fill 8.8:1; text 6.8:1; marker 3.6:1 vs map | Amber severity label, claimed marker and track of an amber incident |
  | `own` | #1F56B0 | Our sensors and our measurement | text 6.6:1; marker 5.8:1 vs map | Nodes, measured circle, focus ring |
  | `ok` | #1E6B43 | Text only: receiving, guard sees it | 6.1:1 | "Receiving", "Guard: I can see it" |
  | `stale` | #7B838C | Old or missing data | 3.2:1 vs map | Tracks older than 10 s, nodes with no data, frozen values |
  | `g-bg` | #101418 | Guard app ground | `g-text` 16.3:1 | Guard background |
  | `g-text` | #EEF1F3 | Guard text, inverted button fill | — | Text, "I can see it" button fill (text `g-bg`) |
  | `g-muted` | #A9B3BC | Guard secondary text | 8.7:1 | Safety line, times |
  | `g-border` | #5C6670 | Guard outlines | 3.2:1 | "Can't see it" outline |
  | `g-alarm` | #C62D22 | Guard red alert band | white text 5.5:1 | Alert band, ID looks fake |
  | `g-caution` | #F2B233 | Guard amber alert band, disconnected band | `g-bg` text 9.9:1 | Alert band, ID valid; disconnected band |
  Red and amber differ by only 1.3:1 in lightness: every red or amber element carries its word and icon.
- **Spacing and density:** base unit 4 px; panel padding 16 px; gaps 8/12/16 px; alarm row 64 px; table rows 32 px with 8 px cell padding; regions separated by 1 px `border`, no gutters between regions; buttons 44 px primary, 36 px secondary; touch targets in 6.4 ≥ 72 px.
- **Borders, radius, elevation:** 1 px `border`; radius 4 px (buttons, labels, tags, inputs), 6 px (dialogs), 0 on regions; elevation only for dialogs and tooltips: `0 4px 12px rgba(27,31,36,0.16)`.
- **Brand mark:** wordmark "Peregryn", IBM Plex Sans 600, 16 px, letter-spacing 0, `text`, top-left of the top bar with 16 px left padding; in 6.4 Start shift and Standby screens, 18 px. No logo until the founder picks one from the logo concepts canvas.
- **Icon set:** `lucide-react` 1.76.0, 16 px in operator screens and 24 px in 6.4, stroke width 1.75, colour inherits text. Icons used: TriangleAlert, CircleCheck, Check, Lock, WifiOff, CircleSlash, ArrowRight, Map, Box (3D), Printer, Download, Radio (nodes legend). Always with a text label, except map zoom buttons and the off-map arrow, which carry `aria-label`.
- **Chart rules:** No charts: the decisions are about one drone at a time; maps carry the spatial reading (6.1 Map, 6.2 static map, 6.4 mini map).
- **Component library theme:** No component library. Leaflet default control styles are replaced: zoom buttons use `surface`, `border`, `text`; attribution in `t-small` `text-muted`.

## 8. Hero moment
- **What it shows:** a drone whose Remote ID looks normal is caught lying about its position, the operator acts within seconds, the guard confirms from the field, and the police package is ready — the spoof check no competitor shows, inside the alarm workflow guarding companies already run.
- **Starting state:** after `POST /api/demo/reset`: test bench (or simulator) in scenario 0 (normal); incident 2026-0001 for TESTBENCH0001, severity amber, state `accepted` (timeline "Accepted by Operator (demo seed)"), claimed position circling 30 m around N1; incident 2026-0000 closed 13.48 "Harmless or authorised flight" in the Closed tab; guard phone on Standby after "Start shift". 2026-0001 is the only and therefore first row under the default sort.
- **Script:**
  | Time | Presenter does or says | System does | On screen |
  | --- | --- | --- | --- |
  | 0:00 | "This drone broadcasts a valid Remote ID. Now it starts lying about where it is." Types `1` in the test bench serial monitor (or clicks "Teleport" in the demo controls) | Test bench claims positions 2 km east every other 3 s | Claimed marker jumps toward the east edge; off-map arrow "Claimed 2,0 km E →" |
  | 0:03 | — | POS, PHYS, RSSI fail; incident escalates to red, state `new` | Row turns red "ID looks fake · New · escalated"; headline "Drone in protected zone. ID looks fake: it claims to be 2,0 km east, but our sensors measure it 40 m from node N1."; timer starts; tone plays |
  | 0:10 | "Our four sensors measure it here, right next to the fence." Presses A | State `accepted` | Timer "Accepted in 0:07"; primary button "Dispatch guard" |
  | 0:15 | Presses D | Guard alert sent | Panel "Guard notified 14.02.35 · waiting for answer"; the phone vibrates, red band "Drone alert · ID looks fake", "Near the south-west fence" |
  | 0:25 | Taps "I can see it" on the phone | Answer sent | Phone "Reported: I can see it"; incident timeline "Guard: I can see it 14.02.51" in `ok` |
  | 0:35 | Presses E | Evidence page opens in a new tab | Police package with time window, measured and claimed tracks, pilot position, checks |
  | 0:55 | "The pilot position goes to the police only. The guard never sees it." | — | — |
- **The state change:** within 3 s of typing `1`, in the map and the headline strip: the claimed marker leaves while the blue measured circle stays at N1, and the row and headline turn red.
- **Reset:** type `0` on the test bench, then `POST /api/demo/reset` (button "Reset demo" in the demo controls, see 10); the guard phone returns to Standby on reset.

### What a judge sees cold
| Screen | Opening state in the demo | What it shows without a click |
| --- | --- | --- |
| 6.1 Operator · Live | Seed: 2026-0001 amber accepted, live track | Headline "Drone in protected zone. ID valid: TESTBENCH0001, 20 m above take-off, …", map with claimed and measured agreeing, checks all passed |
| 6.2 Operator · Evidence | `/evidence/2026-0000` link in the Closed tab | Full police package of the 13.48 seed incident |
| 6.3 Operator · Sensors | 4 nodes receiving | Table with N1 real and N2–N4 simulated, all "Receiving" |
| 6.4 Guard app | Standby after Start shift; before it, the Start shift checklist | "On patrol · No drone alerts · Connected to control room" |

## 9. Stack
| Package | Exact version | From | Why |
| --- | --- | --- | --- |
| node | 22.x (22.23.4 installed) | runtime | Vite 8 needs ^20.19 or ≥22.12 |
| react | 19.3.1 | added | UI |
| react-dom | 19.3.1 | added | UI |
| vite | 8.3.8 | added | Dev server and build |
| @vitejs/plugin-react | 6.3.0 | added | React in Vite (peer vite ^8) |
| leaflet | 1.9.4 | added | 2D maps |
| react-leaflet | 5.0.0 | added | Leaflet in React (peer react ^19, leaflet ^1.9) |
| three | 0.187.0 | added | 3D toggle |
| lucide-react | 1.76.0 | added | Icons (peer react ^19 allowed) |
| @fontsource/ibm-plex-sans | 5.3.0 | added | UI font |
| @fontsource/ibm-plex-mono | 5.3.0 | added | Mono font |
| python | 3.13 | runtime | Hub |
| fastapi | 0.165.0 | added | HTTP and WebSocket |
| uvicorn[standard] | 0.54.0 | added | Server |
| numpy | 2.5.5 | added | Position estimate grid |
| pyserial | 3.5 | added | Real node and test bench serial ports |
| pyproj | 3.8.0 | added | WGS84 → ETRS-TM35FIN in the evidence package |
- Versions checked: 2026-11-19, `npm view <pkg> version`, `npm view <pkg>@<v> peerDependencies`, `pip index versions <pkg>`.
- Basemaps: CARTO Positron `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png` (operator), CARTO Dark Matter `…/dark_all/…` (guard), attribution "© OpenStreetMap contributors © CARTO". Offline fallback: `web/public/offline-otaniemi.png` with its bounds in `hub/site.json`, used as a Leaflet ImageOverlay when tiles fail for 5 s.
- Run: `./scripts/dev.sh` (starts the hub on :8000 with `--sim`, and Vite on :5173 proxying `/api` and `/ws` to :8000) → http://localhost:5173 (operator), http://localhost:5173/guard (guard). Live demo: `./scripts/demo.sh --node /dev/ttyACM0 /dev/ttyACM1 --bench /dev/ttyACM2` builds the web app and serves everything from the hub on http://<laptop-ip>:8000.
- **Fallback:** plain HTML + vanilla JS + Leaflet 1.9.4 served from `hub/static/`, same contract.
- **Switch rule:** if 6.1 isn't showing live tracks from the hub within 2 hours of setup, switch the frontend to the fallback.

## 10. UI ↔ logic contract
- **Contract file:** `web/src/contract.ts` (TypeScript) and `hub/peregryn_hub/contract.py` (pydantic models with the same field names); the TypeScript file is the source of truth.
- **Types:**
  ```ts
  export type Severity = "red" | "amber";
  export type IncidentState = "new" | "accepted" | "guard_dispatched" | "guard_answered" | "closed";
  export type CheckCode = "POS" | "PHYS" | "RSSI" | "MULTI" | "BURST" | "OPDIST";
  export type CloseReason = "harmless" | "unfounded" | "left" | "police";
  export type GuardAnswer = "sees" | "cannot_see";

  export interface LatLon { lat: number; lon: number }

  export interface Node {
    id: string;              // "N1"
    name: string;            // "Undergraduate Centre"
    position: LatLon;
    simulated: boolean;
    receiving: boolean;      // packet in last 15 s
    lastPacketAt: string | null;   // ISO 8601 UTC
    packets5min: number;
    radios: string;          // "WiFi ch 6 · Bluetooth"
    boards?: { wifi?: string; ble?: string };  // "alive" | "no status"
  }

  export interface Check {
    code: CheckCode;
    failed: boolean;
    sentence: string;        // final UI sentence, built by the hub (section 6.1 templates)
    rule: string;            // tooltip text
  }

  export interface Claimed {
    position: LatLon | null; // null if 0,0 or not yet received
    accuracyM: number | null;
    heightM: number | null;  // above take-off; null if -1000
    heightRef: "takeoff" | "ground" | null;
    speedMs: number | null;  // null if 255
    headingDeg: number | null; // null if 361
    status: "ground" | "airborne" | "emergency" | null;
    track: { t: string; position: LatLon }[]; // last 60 s
  }

  export interface Measured {
    position: LatLon;
    radiusM: number;
    heardBy: { node: string; rssiDbm: number }[]; // median over last 3 s
  }

  export interface Incident {
    id: string;              // "2026-0001"
    uasId: string;           // or "mac:C0:DE:00:00:00:01" until Basic ID arrives
    idType: string | null;   // "Serial number"
    uaType: string | null;   // "Multirotor"
    operatorId: string | null;
    selfId: string | null;
    severity: Severity;
    level: "confirmed" | "possible";
    levelReason: string;
    state: IncidentState;
    escalated: boolean;
    receivedAt: string;      // ISO UTC, restarts on escalation
    acceptedAt: string | null;
    lastHeardAt: string;
    inZone: boolean;
    distanceToSiteM: number | null;
    gapM: number | null;
    headline: string;        // final sentence, built by the hub
    claimed: Claimed;
    measured: Measured | null;
    checks: Check[];
    guard: { dispatchedAt: string | null; answer: GuardAnswer | null; answeredAt: string | null };
    closeReason: CloseReason | null;
    timeline: { t: string; text: string }[];
    // never contains pilot position
  }

  export interface OperatorState {
    now: string;
    site: { name: string; address: string; centre: LatLon; polygon: LatLon[]; zoneRadiusM: number };
    nodes: Node[];
    incidents: Incident[];   // active + closed today
    headline: string;
    source: "live+sim" | "sim" | "replay";
    scenario: 0 | 1 | 2 | 3;
    dataAgeS: number;
  }

  export interface GuardAlert {
    alertId: string;
    severity: Severity;
    sentAt: string;
    locationPhrase: string;  // "Near the south-west fence"
    approx: LatLon;
    radiusM: number;
    state: "active" | "answered" | "closed";
    answer: GuardAnswer | null;
  }
  export interface GuardState { connected: true; site: { name: string; polygon: LatLon[] }; alert: GuardAlert | null }

  export interface EvidencePackage {
    incident: Incident;
    pilot: { position: LatLon | null; altitudeM: number | null; locationType: "takeoff" | "live" | "fixed" | null; etrsTm35fin: { n: number; e: number } | null };
    samples: { t: string; claimed: LatLon | null; measured: LatLon | null; radiusM: number | null; gapM: number | null }[];
    exportedAt: string;
    exportedBy: string;
    cerDraft: { detected: string; nature: string; likelyCause: string; dueBy: string };
  }
  ```
- **Functions or endpoints:**
  | Name | Input | Output | Errors | Used by screen |
  | --- | --- | --- | --- | --- |
  | `WS /ws/operator` | — | `OperatorState` every 500 ms and on change | close → UI Error state | 6.1, 6.3 |
  | `WS /ws/guard?guard=G1` | — | `GuardState` on change and every 5 s | close → 6.4 disconnected | 6.4 |
  | `POST /api/incidents/{id}/accept` | — | `Incident` | 404, 409 if not `new` | 6.1 |
  | `POST /api/incidents/{id}/dispatch` | `{guard: "G1"}` | `Incident` | 409 if not `accepted` | 6.1 |
  | `POST /api/incidents/{id}/police` | `{criteria: string[]}` | `Incident` | 422 if empty | 6.1 |
  | `POST /api/incidents/{id}/close` | `{reason: CloseReason, note?: string}` | `Incident` | 409 if `new` | 6.1 |
  | `GET /api/incidents/{id}/evidence` | — | `EvidencePackage` (logs the export) | 404 | 6.2 |
  | `POST /api/guard/{alertId}/answer` | `{answer: GuardAnswer}` | `GuardAlert` | 404 | 6.4 |
  | `POST /api/demo/scenario` | `{scenario: 0..3}` | `{ok: true}` (also writes the digit to the test bench port if `--bench` is set) | 422 | demo controls |
  | `POST /api/demo/reset` | — | `{ok: true}` | — | demo controls |
- **Hub rules (logic):**
  - Input: JSON lines exactly as `odid.h` prints them, per real node from its two serial ports (`--node` lists the ports of N1), plus the simulator; port-to-node mapping in `hub/site.json`.
  - Grouping and checks: port `rid_monitor.py` (MAC→ID merging, PHYS, RSSI, MULTI, BURST, OPDIST with its constants).
  - Simulated nodes N2–N4: for each message N1 hears, synthesise `rssi = rssi_N1 − 10·2.5·log10(d_node / d_N1) + N(0, 3 dB)` with the transmitter's true position = N1 position + `bench_offset` (2 m east) from `site.json`; d in metres, minimum 1 m.
  - Measured position: needs ≥3 nodes with RSSI in the last 3 s (median per node); grid ±600 m around the site centre at 10 m; per cell, P = mean(rssi_i + 25·log10(d_i)), cost = Σ(rssi_i − (P − 25·log10 d_i))²; estimate = min-cost cell; radius = sqrt(cells with cost ≤ min + 6·9 × 100 m² / π), clamped 15–500 m.
  - POS fails when gap > max(150 m, 2.5 × radius). Severity red if any check failed in the last 60 s, else amber.
  - Level confirmed when ≥2 nodes heard it in the last 10 s, else possible.
  - Incident per UAS ID; `received_at` restarts on escalation (amber → red), state back to `new`.
  - Guard payload built from the incident by the phrase rule in 6.4; no pilot or ID fields.
  - Unknown codes: −1000 m, 255 m/s, 63 m/s vertical, 361°, lat/lon 0,0 become `null`.
  - Times: hub clock, ISO 8601 UTC in the contract; the UI formats Europe/Helsinki.
- **Mock data plan:** `hub/peregryn_hub/sim.py` ports `rid_testbench.ino` scenarios 0–3 (same positions, IDs, message mix: BLE legacy one message per 200 ms, BLE long range pack per 1 s, WiFi pack per 500 ms) and prints the same JSON lines for N1 with `rssi` −50 ± 3 dBm; seeded random (seed 7) so every take is identical. `hub/seed.json` holds closed incident 2026-0000 (13.48–13.51, amber, harmless) with a 3-minute track. `POST /api/demo/reset` clears incidents, loads the seed, sets scenario 0, and auto-accepts the first incident created after reset with timeline text "Accepted by Operator (demo seed)". With `--node` ports given, the real node replaces the simulator's N1 lines; the simulator then only supplies N2–N4. Demo controls (scenario 0–3 buttons, "Stop N3" / "Start N3" to simulate a node fault, and "Reset demo") sit behind the key `Shift+D` in 6.1 as a small panel labelled "Demo controls", hidden by default.
- **Site geometry (`hub/site.json`):** N1 Undergraduate Centre 60.18660, 24.82800 (real; founder verifies on a map); fictional substation polygon 120 m × 80 m with N1 at its south-west corner: SW 60.18660, 24.82800 · NW 60.18732, 24.82800 · NE 60.18732, 24.83017 · SE 60.18660, 24.83017; N2 SIM at NE, N3 SIM at SE, N4 SIM at NW; site centre 60.18696, 24.82908; zone radius 300 m; address "Otakaari 1, 02150 Espoo"; test bench HOME = N1.

### Agent rules
No agent.

## 11. Work split and order
### parallax-ui
1. Vite + React app with fonts, tokens (section 7) as CSS custom properties, routes `/`, `/evidence/:id`, `/guard`, `/sensors` — done when each route renders its Loading state against a mock `OperatorState` from `web/src/mock/state.ts`.
2. 6.1 layout regions, alarm list, incident panel, headline strip, status bar with the mock — done when the first-screen test passes on the mock at 1920×970.
3. 6.1 map (Leaflet layers, legend, off-map arrow, gap line) — done when the teleport mock frame shows claimed, measured, gap chip and arrow.
4. 6.4 guard app (Start shift, Standby, Alert, Reported, Closed, disconnected) — done when it passes at 412×915 with vibration and sound on an Android phone.
5. 6.2 evidence page with print CSS, 6.3 sensors table — done when Print produces an A4 PDF with no cut-off table.
6. 3D toggle — done when the teleport mock shows the sphere at height and the measured cylinder.
### parallax-logic
1. `hub/` package, `site.json`, contract models, WebSocket and REST endpoints with a static state — done when the UI connects and renders it.
2. Simulator port of scenarios 0–3 and serial reader for real node ports — done when both feed the same parser and `rid_monitor.py` checks fire as in the original for scenarios 1–3.
3. Simulated nodes, position estimate, POS check, incident lifecycle, escalation, guard payload and phrase rule — done when scenario 1 escalates 2026-0001 to red within 3 s and the measured position stays within 40 m of N1.
4. Evidence package with pyproj conversion and CER draft fields; demo reset and seed; scenario endpoint writing to the bench port — done when the hero script runs end to end on the simulator.
### Integration points
| When | What is joined | Checked by |
| --- | --- | --- |
| After ui 1 and logic 1 | WebSocket `OperatorState` replaces the mock | Orchestrator: 6.1 renders live data |
| After ui 3 and logic 3 | Teleport scenario on the live map | Orchestrator: hero steps 0:00–0:10 |
| After ui 4 and logic 3 | Dispatch to the phone and answer back | Orchestrator on a real Android phone on the same network |
| After ui 5 and logic 4 | Evidence page from the real package | Critic |

### Time plan
No deadline: no time plan.

### Cut line
1. 3D toggle — dropped first if anything else is late.
2. 6.3 as a full screen (keep the status-bar summary and fault text).
3. CER initial notice tab in 6.2 (keep the police package).
4. Half-screen 960×970 layout.
The first-screen test and the hero moment are never cut.

## 12. Ban list

Patterns that make a tool look AI-generated instead of like the real tools of its domain. Builders avoid them, and the critic checks for them in pass 2.

This list changes only through `parallax-domain-learn`, after the user confirms a new item as a ban. Project-specific additions belong in the brief's section 12, not here.

The "How the critic finds it" lines are search aids for existing bans, not extra bans. A grep hit is a lead to inspect, not automatically a violation.

### 1. Gradients and glow

**Banned:** gradient fills, glassmorphism, blurred blobs, glowing or neon borders, "AI sparkle" decoration.

**Why:** These carry no information, and in a tool colour has a job: it shows state. A gradient or glow competes with the status colours for attention and makes the screen look like a demo instead of something people work in for a shift. Blur and transparency also lower text contrast.

**Instead:** flat surfaces from the neutral tokens, 1px borders to separate regions, and elevation (a small, soft shadow) only for things that float above the page, such as menus and dialogs. Let the semantic status colours be the only saturated colour on screen.

**Not covered:** a colour scale that encodes data, such as a heat map legend. That is a chart, governed by the brief's chart rules.

**How the critic finds it:** grep for `linear-gradient`, `radial-gradient`, `conic-gradient`, `bg-gradient-`, `from-` with `to-` classes, `backdrop-filter`, `backdrop-blur`, `blur(`, `filter: blur`, `box-shadow` with a zero offset and a large blur, `drop-shadow`, `glow`, `neon`, `Sparkles`, `✨`, `bg-clip-text` with `text-transparent`. In screenshots, look for colour fading across a surface and halos around borders or buttons.

### 2. Marketing-page layout on a tool

**Banned:** hero sections, taglines, "AI-powered" copy, big centred headings, feature-card grids.

**Why:** A tool's user has already chosen it; they open it to work. A landing-page layout pushes the work below the fold and tells the judges the team built a pitch instead of a product. "AI-powered" says nothing about what the system did.

**Instead:** open straight into the working view (the queue, the table, the map). Put the product name small in the top bar. Left-align headings at the size of the content they label. Describe what the system did in the domain's words, for example "Checked 3 later ferry departures; 14:30 has space", instead of labelling it as AI.

**How the critic finds it:** grep for `hero`, `tagline`, `AI-powered`, `Powered by AI`, `AI-driven`, `text-center` on page-level headings, `text-4xl` and larger, and grids of cards that each hold an icon, a title and a sentence. In screenshots, check what is above the fold on first load.

### 3. Small dots that serve no purpose

**Banned:** small dots that serve no purpose. A dot is allowed only if it encodes a state that is also explained in text or a legend.

**Why:** Decorative dots (before list items, next to headings, "live" pulses with nothing behind them) read as status indicators, so users look for a meaning that isn't there. A real status dot that nobody explains is just as bad: colour alone fails colour-blind users and anyone looking at a washed-out projector.

**Instead:** use a text status label, or an icon paired with a label. If a dot earns its place, for example in a dense table column, pair it with a visible text label or a legend on the same screen.

**How the critic finds it:** grep for `rounded-full` with small fixed sizes (`w-1` to `w-3`, `h-1` to `h-3`), `border-radius: 50%` on elements under about 12px, `•`, `·` used as decoration, `animate-pulse`, `animate-ping`. For each dot found in a screenshot, find the text or legend that explains it.

### 4. Eyebrows without a real purpose

**Banned:** small labels above headings that repeat the heading, the section or the navigation, or that add nothing.

**Why:** An eyebrow such as "OVERVIEW" above "Overview", or "DASHBOARD" above a section the sidebar already names, costs vertical space and attention in a dense tool and says nothing new. It is a marketing-page habit.

**Instead:** delete it. If the label carries information the heading doesn't, such as an order number above a customer name, keep it and style it as data, not as decoration.

**Not covered:** the letter-spacing of a logo or wordmark the human chose to keep, recorded as the brand mark in the brief's section 7. It is the team's identity, not a label.

**How the critic finds it:** look for small uppercase or letter-spaced text directly above a heading: grep for `uppercase` with `tracking-` classes, `letter-spacing` on small text, `eyebrow`, `overline`, `kicker`. Compare each one with its heading and the navigation.

### 5. Random italics

**Banned:** italics used for flair or emphasis. Italics appear only where an established convention requires them.

**Why:** Italic text is harder to read at small sizes and on low-resolution screens, and when it is used for mood it looks like styling for its own sake. In a tool, emphasis should mean something specific.

**Instead:** use weight or a semantic colour token for emphasis, sparingly, and only where the brief says so. Use italics only where a convention demands them, for example scientific names or mathematical variables, and name that convention in the brief.

**How the critic finds it:** grep for `italic`, `font-style: italic`, `<em>`, `<i>` that wraps text rather than an icon, and `*text*` in rendered Markdown. For each, find the convention the brief names.

### 6. Fonts picked by the AI

**Banned:** any font the human didn't pick. The skill only suggests; the human chooses at the checkpoint.

**Why:** Left to itself, an AI reaches for the same few fashionable fonts every time, which is part of why AI-made tools look alike. The font also has to fit the domain (small sizes, tabular figures, clear 0/O and 1/l/I, language coverage), and that judgement belongs to the person who knows the team and the sponsor.

**Instead:** use only the families, weights and fallback stacks listed in the brief's section 7. Don't add web fonts, and don't let a component library load its own font.

**Not covered:** the font of a logo or wordmark the human chose to keep, recorded as the brand mark in the brief's section 7 and used for nothing else. The human picked it, which is the point of this ban.

**How the critic finds it:** grep for `font-family`, `@font-face`, `fonts.googleapis`, `@fontsource`, `next/font`, `fontFamily` in Tailwind or theme config. In the running app, list the families actually rendered: `docs/parallax/page-checks.js` reports them as `fontFamiliesRendered` and `fontsLoaded`. Flag any family not named in the brief.

### Confirmed additions

Bans added through `parallax-domain-learn` after the user confirmed them. Each has the same parts as above, plus the event where it was learned.

None yet.

### Additions for this project
- **Red only for "ID looks fake", unaccepted Priority 1 alarms and the overdue timer.** Never for the zone outline, the brand, buttons, node faults or the disconnected state. — source: high-performance HMI practice (Control Global; ISA blog), checkpoint answer.
- **Never "Airspace clear", "All clear" or "Safe".** Say "No Remote ID broadcasts received". — source: Dronetag App Store reviews; checkpoint answer.
- **Never show Remote ID unknown codes raw** (−1000 m, 255 m/s, 63 m/s vertical, 361°, lat/lon 0,0); show "—" and never plot 0,0. — source: opendroneid-core-c; checkpoint answer.
- **No countermeasure words or controls** (neutralise, jam, take over, intercept, mitigate). — source: HE 12/2026; police drone powers bill 15.9.2026; checkpoint answer.
- **Never label a flight "illegal" or a "violation" from its position.** — source: Traficom prohibited areas (no substation zone found); checkpoint answer.
- **No pilot position, operator ID or UAS ID in the guard app or its WebSocket payload.** — source: founder decision A8; GDPR data minimisation; checkpoint answer.

## 13. Acceptance criteria
- [ ] **First screen.** At the primary viewport, with no click and no scrolling, the first screen answers every question in section 6's first-screen test, and each answer matches the data.
- [ ] **Thumbnail.** In a quarter-size screenshot of the first screen, what catches the eye is what section 6's thumbnail test names, and nothing it says must stay quiet.
- [ ] **Sponsor asks.** Every ask in section 4 that isn't declined can be pointed at on a screen.
- [ ] **Cold open.** Every screen opens in the demo as section 8's cold-open table says, with no bare empty state.
- [ ] **Viewports.** At every viewport in section 2, on every screen: every region can be reached by scrolling, no text is drawn over other text, the page is no wider than the window, and the only cut-off text is in the columns section 6 says may truncate.
- [ ] Scenario 1 on the simulator turns incident 2026-0001 red with state "New · escalated" within 3 s, and the measured position stays within 50 m of N1 while the claimed marker is 2 km east.
- [ ] Scenario 0 runs for 5 minutes with every check passed and the incident amber.
- [ ] Scenario 3 (swarm) adds exactly 8 incidents, one per TESTSWARM01–08 ID, all red with MULTI and BURST failed; repeated packets never add rows.
- [ ] The timer counts from receipt, stops on Accept, and turns `alarm` with "Overdue" after 30 s for red and 90 s for amber.
- [ ] Each incident state shows exactly one filled button, as listed in 6.1 Primary action; keys A, D, P, C, E work.
- [ ] Every red or amber element on every screen also carries its word and icon (check by viewing a grayscale screenshot: severity still readable).
- [ ] `grep -ri "airspace clear\|all clear\|illegal\|violation\|jam\|neutrali" web/src hub/peregryn_hub` returns nothing in UI strings.
- [ ] The guard WebSocket payload (`/ws/guard`) contains none of the keys `operatorId`, `uasId`, `pilot`, `op_lat`, `op_lon` (inspect in the browser network tab).
- [ ] The evidence package for 2026-0000 shows the pilot position in WGS84 and ETRS-TM35FIN, and every time in both local and ISO UTC form.
- [ ] Opening the evidence page adds "Evidence package exported" to the incident timeline.
- [ ] No value on any screen reads −1000, 255, 361 or 0.00000.
- [ ] The guard phone vibrates and sounds within 2 s of Dispatch, and the operator sees the guard's answer within 2 s of the tap.
- [ ] Killing the hub shows the 6.1 Error state within 3 s and the 6.4 disconnected band within 5 s; restarting reconnects both without reloading.
- [ ] Every simulated node is labelled SIM on the map and "Simulated" in 6.3.
- [ ] Only IBM Plex Sans and IBM Plex Mono render (`docs/parallax/page-checks.js` `fontFamiliesRendered`).
- [ ] The whole hero script in section 8 runs end to end on the simulator, and with the real node plus test bench, three times in a row after `Reset demo`.

## 14. Critic brief
- **Persona:** Sanna, shift lead at a Finnish guarding company's EN 50518 alarm centre, 9 years in the job, trains summer hires. Cares about: accepting alarms inside the timing target, never sending a guard into danger, reports the police actually use, and tools a new operator understands on night three. Rejects a tool when it shows numbers she has to interpret, raises one alarm per packet, hides what is uncertain, or looks like a sales demo.
- **Scenario:**
  1. Opens 6.1 cold at 1920×970 and, without clicking, says how many drone alarms there are, which needs her, how long it has waited, whether the sensors work and what to do next (first-screen test). Takes the quarter-size screenshot.
  2. Opens the Closed tab, opens 2026-0000, reads its evidence package (6.2) and the CER draft tab; prints to PDF.
  3. Opens Sensors (6.3); stops the simulator's N3 (demo controls) and checks the fault shows as a fault, not a red alarm; restores it.
  4. Runs the hero script (section 8) and times Accept; checks that the escalation needed a new accept.
  5. Opens "Notify police…" and tries to submit with no criterion; then ticks "Near a critical site" and marks notified.
  6. On the Android phone (412×915) goes through Start shift, receives the alert, answers "Can't see it", then "Change my answer" → "I can see it"; checks the operator timeline shows both.
  7. Closes the incident as "Handled: police notified".
  8. Runs scenario 3 (swarm) and checks that eight drones give eight rows, not a flood.
  9. Kills the hub, watches the Error and disconnected states, restarts it.
  10. Repeats steps 1 and 4 at 1440×800, 1280×720 and 960×970.
- **What this persona would never accept:** one alarm per packet; a timer that doesn't start at receipt; red used for anything that isn't urgent; raw codes like −1000 m; "Airspace clear"; the guard told where the pilot is; any button that implies jamming; a frozen screen that still looks live.

## 15. Open questions
### For the sponsor or mentor
- How many screens does an operator have, and would Peregryn get its own window? — if shared half-screen: make 960×970 the primary layout.
- Should drone alarms arrive inside your existing alarm software (which one)? — if yes: build an integration and keep 6.1 as the detail view.
- Is a drone alarm Priority 1 or 2 in your contracts? — if 2: timer threshold 90 s for red too.
- How do police want evidence from a private alarm centre? — changes 6.2's export format and the "Notify police" wording.
- Do sites keep a list of authorised drone flights? — if yes: an "Authorised flights" list that auto-tags matching operator IDs amber with "Authorised".
- Which phones do guards carry, and are they managed (MDM)? — decides whether a native Android app with full-screen alerts replaces the web guard app.
- Must the UI be in Finnish for a pilot deployment? — if yes: translate from the vocabulary table before the first trial.
### Unresolved assumptions
- Undergraduate Centre coordinates 60.18660, 24.82800 — decided for now as the N1 position; the founder verifies on a map and sets the test bench HOME to the same point.
- The test bench's operator ID "TEST-OPERATOR" is not in EU format — decided for now: no format check in the demo; consider switching the bench to the standard's example ID FIN87astrdge12k8 and adding a format check later.
- The guard app is a web page, not a native app — decided for now: it only alerts while open with the screen on (Start shift keeps it on); a native app is the production answer.
- Projector or TV at the demo — decided for now: light theme works on both; check contrast on the real projector at the dry run.
