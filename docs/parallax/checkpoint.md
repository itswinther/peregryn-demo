# Checkpoint: Peregryn

Date: 2026-11-19. Research details and sources: `docs/parallax/domain-research.md`.

## 1. Users and tasks
**Primary user:** alarm centre operator (*hälytyskeskuspäivystäjä*) at a guarding company's EN 50518 alarm centre. Often junior (summer hires with no security background), 8–14 h shifts, Peregryn is one window among camera, access-control and alarm software. **Secondary:** mobile patrol guard (*piirivartija*), alone, nights, cold, Android phone, often in a car.

**Core tasks, ranked (frequency × stakes):**
1. Accept a new drone alarm and assess it: possible or confirmed, and can the ID be trusted.
2. Decide the response: dispatch a guard, notify police (only on police criteria), or close as harmless / unfounded.
3. Follow the guard's answer and close the incident with result and actions.
4. Export the police evidence package; give the security manager a CER initial-notice draft.
5. Check sensor health (can the silence be trusted).

**Facts that drove the design:**
- Operators may be novices; drone alarms are rare among burglary, fire and technical alarms, over half of which are false (Avarn profile, ISS Finland).
- EN 50518: Priority 1 alarms must be accepted within 30 s (80 %) / 60 s (98.5 %), timed from receipt (Kiwa interpretation).
- Police: "don't call 112 for every drone"; call for prohibited areas, critical sites, danger, reconnaissance; pilots are usually gone before police arrive (Yle, Itä-Suomen poliisi).
- EN 4709-002 §1.2: Remote ID has no authenticity or spoofing protection; the operator-ID checksum can't be verified by receivers. No shipping product shows spoof checks on screen (all 11 tools reviewed).
- Real tools: map in the centre with list and detail beside it; drone / pilot / home as linked glyphs; red = alert, amber = unknown, blue = own sensors, grey = stale; a verify step and an alarm count.
- High-performance HMI practice: neutral grey background, saturated colour only for abnormal states, alarm colours never reused.
- Guard: keep 150 m, never approach or seek the pilot (public guidance 2026); "Can't see it" is a normal answer when the guard arrives ~20 min later.
- No 2025 rule making substations or power stations no-fly zones was found; only Loviisa, Olkiluoto and Kilpilahti are permanent prohibited areas. **This contradicts our idea note and Team Brief**, so the UI never labels a flight "illegal".

**Evidence:** one research round, three tracks; pages and PDFs opened; real product images of 8 products viewed. A second round was not run: what is still thin needs interviews (questions in section 11).

**What today's tools do badly → where Peregryn departs:**
1. Remote ID is taken at face value; uncertainty hidden in numbers → **claimed vs measured position drawn side by side on the map, with the measured uncertainty circle, and the spoof verdict in one plain sentence.**
2. One object produces many alerts → **one incident per drone, fused across nodes and radios; never one alarm per packet.**
3. Police get reports too late; reporting is slow → **one-click police evidence package and a CER §17 initial-notice draft, from the incident.**
Everything else follows the conventions.

## 2. Screens
| Screen | Task | View type | Top emphasis |
| --- | --- | --- | --- |
| S1 Operator · Live | 1, 2, 3 | Three regions: alarm list (left), site map (centre), incident panel (right) | Incident headline sentence and time-to-accept timer |
| S2 Operator · Evidence | 4 | Print-ready document with two tabs: Police package, CER initial notice draft | Time window, measured position, pilot position |
| S3 Operator · Sensors | 5 | Table of nodes (Level 4 diagnostics), opened from the status bar | Nodes not receiving, last packet age |
| S4 Guard app | dispatch answer | One screen with states Standby / Alert / Reported, plus an Alert readiness check | Colour + "Drone near <fence segment>" + two big buttons |

The 3D view is a toggle on the S1 map (secondary; first on the cut line).

**First-screen questions (S1), answered without a click:**
1. Is there a drone alarm at the site now, and how many? → alarm list header "1 active" and the headline.
2. Which needs me first, and can its ID be trusted? → first row, red "ID looks fake" or amber "ID valid", always with the word and icon.
3. How long has it waited? → time-to-accept timer, turning red after 30 s.
4. Can I trust the silence? → status bar "Sensors 4/4 receiving (1 real, 3 simulated) · Remote ID broadcasters only".
5. What do I do next? → one primary button per state: Accept → Dispatch guard → Close.

**Headline (teleport scenario):** "Drone in protected zone. ID looks fake: it claims to be 2,0 km east, but our sensors measure it 40 m from node N1." With no alarms: "No Remote ID broadcasts received at Otaniemi substation. Sensors 4/4 receiving."

**Viewports:**
| Viewport | Size | What changes |
| --- | --- | --- |
| Alarm centre desktop (primary) | 1920×970 | All three regions side by side |
| Demo laptop / projector | 1440×800 and 1280×720 | Alarm list narrows to 280 px; incident panel 380 px; map takes the rest |
| Half-screen (operator snaps window) | 960×970 | Map on top 50 %, list and incident panel as tabs below |
| Guard phone (Android) | 412×915 | Guard app only |

**Language:** English UI for the demo audience; Finnish terms kept in the vocabulary table for the Finnish version.

**Asks (no sponsor; customer and course feedback):**
| # | Ask | Met by |
| --- | --- | --- |
| A1 | Credibility first | Measured-vs-claimed map, plain spoof reasons, honest "SIM" labels, standards-correct units |
| A2 | Confidentiality | Pilot position only in the evidence package; export audit line; "personal data" marker |
| A3 | Save the security manager's time | CER initial-notice draft in S2 |
| A4 | Two alert levels, possible / confirmed | Level label on every alarm row with its one-line reason |
| A5 | Police evidence in one tap | "Evidence package" button in S1 → S2 |
| A6 | Claim/measurement mismatch = high priority | POS check sets red and Priority 1 |
| A7 | Flag repeat visits | Proposed to decline for the demo (one site, no history); listed as "coming later" in S3 |
| A8 | Pilot location to police only | Guard payload has no pilot fields; operator sees "Pilot: in evidence package" |

## 3. Fonts
| Option | Pairing | Why for this domain | Checked (Fontsource 5.3.0, 2026-11-19) |
| --- | --- | --- | --- |
| 1 | IBM Plex Sans + IBM Plex Mono | Timers, dBm and distances stay still while changing (tabular digits by default); serifed capital I keeps I/l apart in labels; dotted zero in the mono for serials and FIN… operator IDs; full ä/ö/å; it's mockup B's face | Sans tabular, no `tnum` needed; mono dotted zero, tabular |
| 2 | Atkinson Hyperlegible Next + Atkinson Hyperlegible Mono | Built so similar characters can't be confused: for junior operators, a washed-out projector and a guard reading at night; slashed zero and distinct 1/l/I even in the sans | Sans digits proportional by default, `tnum` present (turn on for numbers); mono slashed zero, tabular |
| 3 | System stack (Segoe UI on Windows alarm-centre PCs, Roboto on Android) + Roboto Mono | Looks native next to Milestone/Genetec on Windows and the guard's other Android apps; loads nothing | Roboto draws I and l alike, so all IDs must be mono; renders differently per OS; the demo shows only the presenting laptop's font |

Dropped: Inter (I and l identical in the shipped file), Source Sans 3 (I/l identical), B612 (zero not distinguished).

## 4. Palette
Dashboard: light neutral grey (high-performance HMI, low glare; Dedrone's live view is also light). Guard app: dark for night patrol, with the alert colour filling the top band.

| Token | Hex | Meaning | Contrast |
| --- | --- | --- | --- |
| `bg` | #E4E7EA | App background | text 13.3:1 |
| `surface` | #F7F8F9 | Panels, list, incident card | text 15.6:1 |
| `text` | #1B1F24 | Primary text | — |
| `text-muted` | #4B535C | Labels, secondary values | 7.3:1 on surface, 6.3:1 on bg |
| `border` | #7E868F | 1 px region and control borders | 3.5:1 on surface |
| `map-base` | #E9EBEC (desaturated grey basemap) | Map ground | — |
| `zone` | #3D454E dashed, 6 % fill | Protected-zone outline (never red) | 8.1:1 vs map |
| `alarm` | #B3261E fill / #A3241B text / #C62D22 marker | ID looks fake; Priority 1 unaccepted; timer over 30 s | white on fill 6.5:1; text 7.0:1; marker 4.6:1 vs map |
| `caution` | #F2B233 fill / #7A4E00 text / #A86F00 marker | Drone in zone with a valid ID | text on fill 8.8:1; text 6.8:1; marker 3.6:1 vs map |
| `own` | #1F56B0 | Our sensor nodes and the measured-position circle | text 6.6:1; marker 5.8:1 |
| `ok` | #1E6B43 | Text only: "Receiving", guard "Sees it" (never a fill) | 6.1:1 |
| `stale` | #7B838C | Tracks older than 10 s, nodes with no data | 3.2:1 vs map |
| `g-bg` / `g-text` / `g-muted` | #101418 / #EEF1F3 / #A9B3BC | Guard app ground and text | 16.3:1 / 8.7:1 |
| `g-alarm` / `g-caution` | #C62D22 (white text) / #F2B233 (dark text) | Guard alert band | 5.5:1 / 9.9:1 |

Red and amber are close in lightness (1.3:1), so every red or amber element also carries its word and icon ("ID looks fake" ⚠ / "ID valid" ✓), never colour alone.

## 5. Stack (versions checked 2026-11-19)
- Frontend: React 19.3.1, react-dom 19.3.1, Vite 8.3.8, @vitejs/plugin-react 6.3.0, Leaflet 1.9.4, react-leaflet 5.0.0 (peer React ^19, Leaflet ^1.9), three 0.187.0 for the 3D toggle. Plain CSS custom properties from section 4; no component library.
- Basemap: CARTO Positron raster tiles (light grey vector style, like Dedrone's map), needs internet via the phone hotspot; offline fallback: a pre-rendered image of the Otaniemi area as a Leaflet image overlay.
- Backend: Python 3.13, FastAPI 0.165.0, uvicorn 0.54.0, numpy 2.5.5, pyserial 3.5. One process: serial readers, simulator, fusion and spoof checks, WebSocket to both UIs, evidence endpoint.
- Fallback: plain HTML + vanilla JS + Leaflet served by the same FastAPI app.
- Switch rule: if the S1 map isn't showing live tracks from the hub within 2 hours of setup, switch the frontend to the fallback.

## 6. Hero moment
Starting state: test bench in normal mode; one amber drone (TESTBENCH0001, valid ID) circling inside the zone, accepted and still open. Script:
1. Presenter types `1` (teleport) on the test bench. Within 3 s the claimed track jumps 2 km east; the measured circle stays at N1; the alarm turns red, a new incident tops the list with "ID looks fake" and the headline sentence; the timer starts. (On camera within 10 s.)
2. Operator clicks **Accept** (timer stops at ~0:08), then **Dispatch guard**.
3. The Android phone on the table vibrates and shows the red alert "Drone near south-west fence". Presenter taps **I can see it**.
4. The incident log shows "Guard: sees it 14.02.51". Operator clicks **Evidence package**: S2 opens with track, measured position, operator ID and pilot position.
Total about 60 s.

## 7. Library conflicts
None (library empty).

## 8. Project ban additions
1. Red only for "ID looks fake", Priority 1 unaccepted alarms and the overdue timer; never for the zone outline, brand, buttons or offline states (high-performance HMI practice, Control Global; ISA blog).
2. Never "Airspace clear" or "All clear"; say "No Remote ID broadcasts received" (Dronetag App Store reviews).
3. Never show Remote ID "unknown" codes raw (−1000 m, 255 m/s, 361°, 0,0); show "—" (opendroneid-core-c).
4. No countermeasure words or buttons (neutralise, jam, take over, intercept) (HE 12/2026; police powers bill).
5. Never label a flight "illegal" or a "violation" from position alone (Traficom: no substation zones found).
6. No pilot or operator fields in the guard app or its data payload (A8; GDPR data minimisation).

## 9. Keep and remove (from the mockups canvas)
- **Brand mark:** keep the "Peregryn" wordmark, set in the chosen UI font, until a logo is picked from the logo concepts canvas (its 5 concepts still use the placeholder name VAHTI).
- **Keep:** B's three-column layout; plain-language reasons with A's check codes (POS, PHYS, RSSI) as small tags; the dashed claimed-to-measured line with the off-map arrow; "SIM" labels on simulated nodes; the pilot-location lock; the guard's two big stacked buttons (A) for gloves.
- **Remove:** dark dashboard theme (low-glare grey instead); the "live" status dots and pulse (ban 3); uppercase letter-spaced section labels (ban 4); Inter, Space Grotesk and JetBrains Mono (ban 6, and Inter fails I/l); the KPI-style "1 active incident" pill in the header (replaced by the alarm-list count).

## 10. Time plan and cut line
No deadline. Cut line if needed, most expendable first: 3D toggle → S3 as a full screen (keep the status-bar summary) → CER draft tab (keep the police package) → half-screen layout. Never cut: the first-screen answers and the hero moment.

## 11. Sponsor questions (for the customer interviews)
- Operator screens and resolution; would Peregryn get its own window? → layout density and the half-screen layout.
- Drone alarms inside your existing alarm software (which?) or separate? → integration vs standalone dashboard.
- Priority 1 or 2 for drone alarms? → timer target 30 s vs 90 s.
- How do police want evidence from a private alarm centre? → export format and the police action.
- Do sites keep a list of authorised drone flights? → an "Authorised flights" auto-tag.
- Guard phones and MDM? → whether the alert readiness check is needed.
- Must the UI be Finnish for a pilot? → when translation happens.

## Chosen
2026-11-19, by the founder:
- Fonts: **IBM Plex Sans + IBM Plex Mono** (option 1).
- Approved as proposed: Screens, Palette, Stack, Hero moment.
- Interviews: not asked yet; keep section 11 as open questions and use the stated assumptions.
- Approved: Project ban additions; Keep and remove (Peregryn wordmark as brand mark until a logo is chosen).

## Brief refinements (no new decision)
- Hero moment: the teleport escalates the existing incident 2026-0001 from amber to red (state back to "New · escalated", new accept needed) instead of creating a second incident, so the "one incident per drone" principle holds. See brief section 8.
