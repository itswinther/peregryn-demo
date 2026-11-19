# Domain research: Peregryn

Date: 2026-11-19 · Challenge: Founder Principles course demo (Aalto), then investors and grant reviewers · Idea: passive Remote ID drone detection grid for guarded critical sites, with operator dashboard and guard phone app · Sponsor: none (customers: Finnish guarding companies and site security managers)
Method: 1 research round, three parallel tracks (users and tasks; real tools; standards and data). Vendor pages and PDFs opened normally; real product images of 8 products were viewed (saved under the session scratchpad `research-shots/`). Finlex PDFs, valtioneuvosto.fi and a few trade sites were blocked; where only a search result was seen, it is marked. A second round was not run: the remaining thin questions need practitioner interviews, not more searching (see Sponsor questions).

## Inputs extracted
- **Sponsor:** none. Buyers are Finnish guarding companies (Avarn and smaller firms first; Securitas and Loihde have their own drone products) and security managers (turvallisuuspäällikkö) at critical entities designated under the CER act (310/2025).
- **Real users:** primary = alarm centre operator (hälytyskeskuspäivystäjä) at the guarding company's EN 50518 alarm centre; secondary = mobile patrol guard (piirivartija / hälytysvartija) with an Android phone; also the site security manager and the police (receivers of reports).
- **Judges:** course jury at a live demo at Otaniemi (Undergraduate Centre), later investors and grant reviewers (Business Finland, NATO DIANA). They watch a projected or shared screen for minutes; one Android phone is shown live.
- **Deadline:** none set by the team ("don't worry about deadline"). No time plan.
- **Data:** Remote ID messages decoded by the team's ESP32 receivers (`odid.h`), one JSON line per message: `basic_id` (id_type, ua_type, id), `location` (status, lat, lon, alt_baro, alt_geo, height, speed, vspeed, dir), `system` (op_lat, op_lon, op_alt), `operator_id` (id), `self_id` (text), `auth`, plus `src` (wifi/ble), `mac`, `rssi`; board `status` lines (seen, channel). Test bench IDs: `TESTBENCH0001`, `TEST-OPERATOR`, self ID `TEST BENCH NOT A DRONE`; swarm `TESTSWARM01…08`. Spoof checks from `rid_monitor.py`: PHYS, RSSI, MULTI, BURST, OPDIST; new grid check POS (claimed vs measured).
- **Starter stack:** none yet. Team prefers React + three.js and Python + a web page.

## Library rules applied
Library has no matching archetype yet. Candidate archetypes for later: `operations-control-room` (operator dashboard) and `field-mobile` (guard app).

## Answers

### Q1 Primary user
Alarm centre operator: Finnish *hälytyskeskuspäivystäjä*, *hälytyspäivystäjä* (Finance Finland standard), *päivystäjä*; in-house site rooms *valvomovartija*. English: alarm centre operator / dispatcher. Entry requirements are low: a guard card (vartijakortti), basic IT, Finnish and English; Avarn hires summer workers with no security background; senior roles ask 3+ years. Vocabulary: hälytys, hälytystiedon arviointi, aiheeton hälytys / virhehälytys, kohde, kohdekortti, kuittaus, hälyttää vartija kohteeseen, hälytyskäynti, vasteaika, toimenpiteet, tapahtumailmoitus, yhteyshenkilö; drones: *drooni*, *droonihavainto*, official *miehittämätön ilma-alus (lennokki)*.
Evidence: CERTEGO job ad (read) [1]; Avarn operator profile (read) [2]; Finance Finland alarm guidance 2026 (read, PDF) [3]; Yle 26.9.2025 (read) [4]; Kuntaliitto guidance (read) [5]. Confidence: high.

### Q2 Where and how
Operator: 24/7 seated control room certified to EN 50518; one alarm-management application plus camera, access control and building automation windows. Monitor count and resolution not found (assumption: 2–3 × 1920×1080; Peregryn is one window among several). Guard: drives alone between sites, nights, cold, darkness, sits long in the car; help from colleagues is slow. Device model not found.
Evidence: TTL guarding work-conditions report Dec 2025 (read, PDF) [6]; Finance Finland alarm-centre list 2026 (snippet) [7]. Confidence: high for setting, low for screens and device.

### Q3 How often, how long
Shifts 8–12 h, up to 14 h; hectic peaks and quiet stretches; breaks interrupted. Alarm-load benchmark: about 1 per 10 min acceptable, 2 per 10 min maximum manageable, >10 per 10 min is a flood. Over half of security alarms are accidental or faulty (ISS Finland). Drone alarms will be rare inside this stream; police get "dozens of reports a month" nationally.
Evidence: [1], [6], evalink blog (read) [8], Virta/ISS 2012 (read, PDF) [9], [4], Emerson alarm numbers (snippet) [10]. Confidence: medium.

### Q4 What's at stake
Worst case: a real reconnaissance flight over a critical site goes unnoticed, or the pilot leaves before police arrive (police say they usually do). Opposite risk: needless 112 calls (police: "don't call 112 for every drone") and needless call-outs, which cost credibility and money. Wrong data to the wrong person (pilot location) is a GDPR problem. Timing: EN 50518 Priority 1 alarms must be accepted by the operator within 30 s (80 %) / 60 s (98.5 %); guard arrival benchmark about 20 min; CER initial notice within 24 h for significant incidents (decided by the critical entity).
Evidence: [4], [3], Kiwa EN 50518 interpretation (read, PDF) [11], CER §16–17 transcription (read) [12]. Confidence: high.

### Q5 Today's tools and what they do badly
Drones are spotted by eye and reported via 112. Alarm-centre software in Finland not confirmed (FSM/Valsoft makes alarm-centre software; Securitas SecureStat HQ portal; snippets). Competitors: Loihde (browser map + SMS alerts, flags repeat visits), Securitas (alerts to on-site guard and SOC, sends patrols to the pilot), Stanley Validrone in Milestone. Weaknesses named by practitioners and researchers: alert duplication and overload ("A system that generates ten alerts for one object creates workload", L3Harris in Shephard 2026) [13]; false alarms make operators ignore the screen (DroneXL 2026) [14]; uncertainty hidden in numeric fields (Royal Military Academy HF study, AHFE 2026) [15]; phone Remote ID apps miss drones and say "Airspace clear" when they hear nothing (App Store reviews of Dronetag Drone Scanner) [16]; receivers themselves can be spoofed (Nozomi Networks on DroneScout ds230, snippet) [17]; guard reporting historically on paper, "hard and slow to fill" (HAMK thesis, snippet) [18].
Confidence: high for competitors, low for Finnish ARC software.

### Q6 Core decisions
1. **Assess: possible or confirmed, and is the ID trustworthy?** Trigger: new detection. Needs: nodes and sources that heard it, spoof checks, recurrence. Done: accepted (kuitattu) and classified.
2. **Authorised flight or threat?** Needs: operator ID, self-ID text, behaviour, site contact. Done: marked harmless with a reason, or escalated.
3. **Dispatch a guard?** Needs: approximate area, colour, safety note (keep 150 m, never approach or seek the pilot). Done: guard reports "sees it / can't see it", time logged.
4. **Call 112?** Only on police criteria: prohibited area, near a critical site, dangerous flight, possible reconnaissance, fallen drone. Done: call logged with time.
5. **Close.** Drone gone, guard reported, police informed or not. Done: close with result and actions (Finance Finland report fields).
6. **Report.** Police: timestamps, track, operator ID, pilot position, evidence. Security manager: CER §17 initial-notice fields and repeat visits.
Evidence: [3] §5.2, CISA drone-call guidance (read, PDF) [19], [4], Securitas blog (read) [20], Loihde (read) [21], [12]. Confidence: medium-high.

### Q7 Real tools
See "Real tools reviewed". Conventions agreed by 2+ products: map in the centre with list and detail beside it; drone, pilot and home as linked glyphs; sensors as round badges with health; zones as translucent fills; colour red = alert/hostile, amber = unknown/warning, green = friendly or OK, blue = own sensors, grey = stale; a verify/classify step and a persistent alarm count; Remote ID detail grouped by message type with RSSI and "last seen". Differences: theme (Dedrone light; DroneShield, D-Fend, Milestone dark), basemap (grey vector vs satellite), list density (table vs cards). Typefaces are undocumented; Windows tools likely Segoe UI, Android apps Roboto (low confidence). No shipping product shows Remote ID spoof checks on screen. Confidence: high for conventions, low for typefaces.

### Q8 Standards and constraints
- **High-performance HMI / ISA-101** (secondary sources [22], [23]): display hierarchy Level 1 overview → 2 unit → 3 detail → 4 diagnostics; neutral low-saturation background; normal states muted, not green; saturated colour only for abnormal states; alarm colours never reused (e.g. not red for "off"). ISA-101 itself sets no colour values.
- **ISA-18.2 / IEC 62682** (secondary [10], [24]): ≤3–4 priorities, each with a fixed colour plus shape or label; distinct states unacknowledged / acknowledged / returned-unacknowledged / shelved / out of service; only unacknowledged alarms sound; group repeats to avoid floods.
- **ISO 11064** (secondary, low confidence): limit glare, avoid strong surface contrasts; dimmed 24/7 rooms.
- **EN 50518:2019+A1:2023** [11], [25]: time sync, event logging, alarm verification, "unexpected increase in alarm signals", transmission path failures; acceptance timing as in Q4. In Finland approved alarm centres need EN 50518 + ISO 9001 [7].
- **Remote ID** (EN 4709-002:2023 [26], EU 2019/945 Part 6 [27]): fields as listed in Q9; C1/C2/C3/C5/C6 must broadcast, C0 and C4 not (EASA Opinion 06/2026 proposes 100 g, pending [28]); intended receivers include "critical infrastructure managers"; **§1.2: no integrity, authenticity or spoofing detection**; operator ID checksum includes 3 secret characters never broadcast, so receivers cannot verify it [29].
- **GDPR**: operator number and pilot location are personal data; Helsinki's drone situation picture treats Remote ID data as indirect personal data, Art. 6(1)(e), 3-year retention [30]. Private operators would rely on 6(1)(f) or 6(1)(c) (inference). UI needs role-based visibility, an export audit log, a visible retention rule.
- **Finnish law**: permanent prohibited areas are Loviisa, Olkiluoto and Kilpilahti; other UAS zones via Traficom OPS M1-29; **no general substation or power-station zone found** [31]. CER act 310/2025 §16–17: initial notice within 24 h to supervisory authority and Government Situation Centre, content listed in Q9 of brief [12]. Jammers being criminalised (HE 12/2026) [32]; only police get drone-stopping powers (bill 15.9.2026) [33]. Public guidance: call 112 near important sites, keep 150 m, don't seek the operator, document from a distance [34].
- **Accessibility**: WCAG 2.2 AA (4.5:1 text, 3:1 non-text, 1.4.1 colour not alone, 2.5.8 target ≥24 px) [35]; Android 48 dp targets [36].
- **Android alerts**: Android 14+ grants full-screen intents by default only to calling/alarm apps; others must ask the user; channel settings are user-owned [37].
- **Language**: no statutory duty for private B2B suppliers; Finnish expected in practice for operators and guards [38].

### Q9 Data conventions
Finnish date 19.11.2026; time 14.02 (14:02 accepted in software); EET UTC+2 on the demo date; decimal comma and space thousands separator (12,5 m/s; 1 250 m) [39]. Remote ID: lat/lon int32 × 1e-7° (show 5–6 decimals); altitudes 0,5 m resolution, −1000 = unknown; geodetic altitude is ellipsoid height (HAE), not sea level; height above take-off or ground with a flag; speed 0,25 m/s steps up to 63,75 then 0,75, 255 = unknown; vertical speed 0,5 m/s, 63 = unknown; direction 0–359° true, 361 = unknown; lat/lon 0,0 = invalid; accuracy enums (±1/3/10/30 m …); Location ≥1 Hz [40], [41]. Operator ID: FIN + 12 lower-case alphanumerics + 1 checksum, e.g. FIN87astrdge12k8 (standard's own example) [26]. Serial (ANSI/CTA-2063-A): 4-char manufacturer code + length char + serial, e.g. DJI prefix 1581F [42]. Coordinates for authorities: WGS84 decimal degrees plus ETRS-TM35FIN (EPSG:3067) [43]. Compass: 045° (NE / koillinen).

## Real tools reviewed
| Product | View | Source | What it shows |
| --- | --- | --- | --- |
| DedroneTracker.AI | Main monitoring | [44] (image viewed) | Light UI, desaturated grey vector map with range rings; top bar with red ALERT and uppercase nav; left Verified/Unverified table (ID, type, duration), target details (location, speed, altitude, heading, POI distance), actions Friend/Foe/Verify/Non-priority; sensors as blue waveform badges with translucent bearing wedges; pilot as person glyph with distance callout; bottom filter by class colour; clock with zone (CET) |
| DedroneTracker.AI | Replay / report | [44], [45] (images viewed) | Drone, PILOT, HOME linked; alert zone translucent red; replay scrubber; monthly report with KPI tiles and heatmap |
| DroneShield DroneSentry-C2 | Operator screen | [46] (image viewed) | Dark UI on satellite; left site/installations with sensor health rings; right stacked track cards with "80% Threat", RSSI −120 dBm, distance, crimson ALERT block with protocol; detail with Confidence 75 %, serial, lat/long, height, speed, time on target, GCS (pilot) and home position; old tracks greyed |
| D-Fend EnforceAir | Operations | [47] (image viewed) | Dark chrome, satellite; "Real-Time Risks (2)" cards; drone, pilot, home as numbered orange pins; blue protected circle; hatched alert area; toast "Drone entered alert area" |
| OpenDroneID receiver (Android) | Map + detail | [48] (image viewed) | Light Material app; red drone pin, blue operator pin, red flown path; detail grouped by message type with accuracies; operator ID FIN87astrdge12k8 |
| Dronetag Drone Scanner | List, detail, export | [16] (images viewed) | Light grey map, bottom sheet list with UAS ID, flag + operator ID, distance, RSSI, "3s ago"; empty state "Airspace clear"; GPX export |
| BlueMark DroneScout Dashboard | Web map | [49] (image viewed) | OSM light tiles, flight polyline, start/finish markers, operator glyph, Excel export |
| Milestone XProtect Smart Client | Alarm Manager | [50] (docs read, image viewed) | Dark dense grid: Priority, State, Time, Source, Name, Owner, Message; quick filters New / In progress / On hold / Closed with counts; acknowledge moves New → In progress; alarmed device red on maps |
| Genetec Security Center | Alarm monitoring | [51] (docs read) | Acknowledge, Acknowledge (alternate) for false alarms, Investigate, Snooze, Forward, Show alarm procedure; activity trail |
| TrackTik Guard Tour | Guard Android | [52] (PDF read, image viewed) | Dark tile grid, red unread banner; dispatch flow Accept → En route → On site → Complete |
| Robin Radar IRIS | Track plot | [53] (image viewed) | Light vector map, red drone and orange other tracks |

## What today's tools do badly
| Weakness | Who says so (source) | What the build could do instead |
| --- | --- | --- |
| One object produces many alerts; poorly correlated data | Brian Shand, L3Harris, Shephard 1.9.2026 [13] | One incident per drone, fused across nodes and radios; packets never become separate alarms |
| Uncertainty and confidence hidden in numeric fields | Doroftei et al., Royal Military Academy, AHFE 2026 [15] | Measured position drawn with its uncertainty circle on the map, next to the claimed position |
| Remote ID trusted at face value; no spoof checks on screen | EN 4709-002 §1.2 [26]; absence in all reviewed tools; CSCI Scout the only bearing-mismatch indicator [54] | Claimed vs measured comparison and plain-language spoof reasons as the main incident content |
| "Airspace clear" when nothing is heard | Dronetag App Store reviewers [16] | Say "No Remote ID broadcasts received" and state coverage ("Remote ID broadcasters only") |
| False alarms make operators ignore the screen | DroneXL 6.8.2026 [14]; ISS Finland [9] | One-line reason for possible vs confirmed; harmless flights closed with a reason, not ignored |
| Police get reports too late; pilot gone | Itä-Suomen poliisi, Yle [4] | One-click police evidence package with pilot position, timestamps, track |
| Guard reporting slow, paper-based | HAMK thesis [18] | Two-button guard answer, time-stamped automatically |

## Sponsor asks
No sponsor. Customer and course feedback, numbered for the brief:
| # | Ask, in their words | Where they said it |
| --- | --- | --- |
| A1 | "Credibility must be solved first" | Course feedback 26–27.10.2026 (Team Brief) |
| A2 | Handle sensitive site information securely ("confidentiality") | Course feedback; Team Brief buyer criteria |
| A3 | Save the security manager's own time; "data that slots straight into the risk assessment" | Team Brief buyer criteria |
| A4 | Two alert levels, "possible" (one sensor) and "confirmed" (two sensor types or decoded ID) | Team Brief, Technology in short |
| A5 | "Police-ready evidence package in one tap" | Idea note, Solution 3 |
| A6 | "A claimed position that doesn't match our measured direction is a high-priority alert" | Idea note, corrected 5.11.2026 |
| A7 | Flag repeat visits ("same drone signature near three substations in a week") | Idea note, Solution 4; Team Brief |
| A8 | Pilot location to police only; guard sees drone and approximate location | Founder, this session |

## Vocabulary
| Term users say | Meaning | Use in UI as |
| --- | --- | --- |
| hälytys / alarm | any incoming alarm | Alarm |
| droonihavainto / drone detection | detected drone | Drone detection (incident title) |
| kuittaus, kuitata / acknowledge | operator takes ownership | Accept (EN 50518 wording) |
| hälytystiedon arviointi / assessment | real or false | Assessment |
| aiheeton hälytys / unfounded alarm | closed, no threat | Close reason "Unfounded" |
| hälyttää vartija kohteeseen / dispatch guard | send mobile guard | Dispatch guard |
| hälytyskäynti / call-out | guard visit | Call-out |
| piirivartija / mobile guard | secondary user | Guard |
| kohde / site | protected site | Site |
| kohdekortti / site card | site instructions | Site procedure |
| yhteyshenkilö / contact person | site contact | Site contact |
| vasteaika / response time | timer | Time to accept |
| tapahtumailmoitus / event report | report | Event report |
| miehittämätön ilma-alus / UAS | official term | police export only |
| lennättäjä, kauko-ohjaaja / pilot | person flying | Pilot (police export only) |
| poikkeama, ensi-ilmoitus / incident, first notice | CER report | CER initial notice |

## Conflicts with the library
None (library empty).

## Assumptions
- Operators run 2–3 monitors at 1920×1080 and Peregryn shares the screen: if they have a dedicated wall screen, density can grow.
- Peregryn runs as its own browser window, not inside the alarm-centre software: if integration via SIA/API is required, the dashboard becomes a detail view behind their alarm list.
- Guards use company Android phones without MDM: with MDM, full-screen alerts can be granted centrally.
- A drone alarm is Priority 1 under EN 50518: if Priority 2, the acceptance target becomes 90 s.
- English UI for the demo audience, Finnish later: if customers demand Finnish in pilots, translation comes before the first trial.
- No substation UAS zone exists; the site's protected zone is the customer's own perimeter, not an airspace rule.

## Sponsor questions (for the guarding-company and security-manager interviews)
- How many screens does an operator have, at what resolution, and would Peregryn get its own window? — Own window: keep three-column layout. Shared half-screen: list and detail collapse into one column.
- Would you want drone alarms inside your existing alarm software (which one?) or as a separate screen? — Inside: we build an integration and a detail page. Separate: keep the full dashboard.
- Is a drone alarm Priority 1 or 2 in your contracts? — Changes the acceptance timer target (30 s vs 90 s).
- How do police want a private alarm centre's drone evidence (112 call, email, form)? — Changes export format and the "Notify police" action.
- Do sites keep a list of authorised drone flights? — If yes: an "Authorised flights" list that auto-tags matching operator IDs.
- Which phones do guards carry, with MDM? — Decides whether the alert-readiness check is needed.
- Must the UI be in Finnish for a pilot? — Decides when translation is done.

## Sources
1. CERTEGO hälytyskeskustyöntekijä ad, duunitori.fi/tyopaikat/tyo/halytyskeskustyontekija-scsom-20267807 — tasks, shifts, requirements
2. Avarn summer job profile, duunitori.fi/tyoelama/avarn-security-kesatyo-vartiointialalla — operator with no prior experience
3. Finance Finland, Murtohälytysjärjestelmät ja -palvelut ohje 2026, finanssiala.fi/wp-content/uploads/2026/06/fa-murtohalytysjarjestelmat-ja-palvelut-ohje_2026.pdf — alarm-centre terms, report fields, 20 min example
4. Yle 26.9.2025, yle.fi/a/74-20185153 — police on when to call 112, pilots gone, dozens of reports a month
5. Kuntaliitto drone danger guidance (.docx), kuntaliitto.fi — official drone wording
6. TTL, Turvallisuuden tekijät loppuraportti 2025, ttl.fi/sites/default/files/2026-01/turvallisuuden-tekijat-vartiointialan-tyoolot-ja-tyohyvinvointi-turva-loppuraportti.pdf — shifts, lone work, cold, darkness
7. Finance Finland approved alarm centres 2026, finanssiala.fi/wp-content/uploads/2026/06/halytyskeskukset.pdf — EN 50518 + ISO 9001 listing
8. evalink, Alarm (mis)management, evalink.io/blog/alarm-(mis)management-5-steps-towards-real-change-in-control-rooms — alarm-rate bands
9. Virta, ISS Security, Aalto PRO 2012, aaltoee.fi/media/aalto-ee-publications/tjk/virta_tjk12.pdf — over half of alarms false
10. Emerson, Alarm management by numbers (snippet) — 1 and 2 per 10 min, flood, 80/15/5
11. Kiwa EN 50518 interpretation K21030 v8, careers.kiwa.com/…/kiwa-guidance-and-interpretation-document-security-marc-50518---k21030-en-v8.pdf — acceptance timing
12. CER act §16–17 transcription, cyberday.ai/requirement/cer-finland-16-ss-poikkeamia-koskeva-ilmoitusvelvollisuus — 24 h notice and contents
13. Shephard, 1.9.2026, L3Harris quote on alert workload
14. DroneXL, 6.8.2026, Rafael Suárez on untrusted alerts
15. Doroftei, De Cubber, Depreytere, Human Factors in the Design of HMIs for Counter-Drone Systems, AHFE 2026 (PDF read)
16. Dronetag Drone Scanner, apps.apple.com/us/app/drone-scanner/id1644548782 and …/drone-scanner-gen-2/id6742736434 — screens and reviews
17. Nozomi Networks, DroneScout ds230 vulnerabilities (snippet)
18. HAMK thesis, theseus.fi/handle/10024/153174 (snippet) — paper guard reports
19. CISA, Responding to Drone Calls: Guidance for Emergency Communications Centers (PDF read)
20. Securitas, How drone detection is changing data center security, securitas.com/en/newsroom/blog/…
21. Loihde drone threat detection service, loihde.com/en/drone-threat-detection-service; STT release sttinfo.fi/tiedote/72122851
22. Control Global, Give the operators what they need, controlglobal.com/articles/2017/give-the-operators-what-they-need
23. ISA blog, The high performance HMI (snippet)
24. ICONICS ISA 18.2 alarm state diagram (snippet); OPC UA Part 9 (snippet)
25. SIST EN 50518:2019 sample, cdn.standards.iteh.ai/samples/25281/…/SIST-EN-50518-2019.pdf
26. SIST EN 4709-002:2023 sample, cdn.standards.iteh.ai/samples/72429/…/SIST-EN-4709-002-2023.pdf — fields, §1.2, operator ID format
27. UK CAA regulatory library, Reg 2019/945 Part 6
28. EASA Opinion 06/2026, easa.europa.eu/en/document-library/opinions/opinion-no-062026
29. Wingtra, operator registration number, knowledge.wingtra.com/en/oprn
30. City of Helsinki, Droonien seurannan tietosuojaseloste, hel.fi/…/Droonienseurannan-tietosuojaseloste.pdf
31. Traficom, Where flying is prohibited, traficom.fi/en/where-flying-prohibited
32. HE 12/2026, edilex.fi/he/20260012 — jammers
33. Yle, police drone powers bill, yle.fi/a/74-20246405
34. Keminmaa drone threat guidance 2026 (PDF read); valtioneuvosto.fi drone guidance (snippet)
35. W3C, Understanding SC 2.5.8, w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
36. Android developers, accessibility, developer.android.com/guide/topics/ui/accessibility/apps
37. Android 14 behaviour changes, developer.android.com/about/versions/14/behavior-changes-14; notification channels docs
38. Language Act 423/2003 commentary (snippet)
39. Date and time notation in Finland, en.wikipedia.org/wiki/Date_and_time_notation_in_Finland
40. opendroneid-core-c, opendroneid.h / opendroneid.c (read)
41. MAVLink Open Drone ID, mavlink.io/en/services/opendroneid.html
42. FAA Remote ID talking points, SkySafe, Parrot forum (snippets) — serial structure
43. JHS 197, Maanmittauslaitos (snippets) — ETRS-TM35FIN
44. Dedrone software page, dedrone.com/products/software (images)
45. Dedrone blog, dedrone.com/blog/turning-drone-detection-data-into-action-with-dedronetracker; DedroneTracker.AI 6.0 release notes
46. DroneShield DroneSentry-C2, droneshield.com/dronesentry-c2 (images)
47. D-Fend EnforceAir operations interface, d-fendsolutions.com/enforceair-operations-interface/
48. OpenDroneID receiver-android, github.com/opendroneid/receiver-android
49. BlueMark DroneScout Dashboard, bluemark.io/2024/04/dronescout-dashboard-visualize-store-and-export-captured-remoteid-data/
50. Milestone XProtect Smart Client, doc.milestonesys.com/2024R1/en-US/feature_flags/ff_managealarms/sc_workingwithalarms.htm
51. Genetec Security Center User Guide 5.12, techdocs.genetec.com/r/en-US/Security-Center-User-Guide-5.12/Responding-to-alarms
52. TrackTik support guide PDF, support.tracktik.com/hc/article_attachments/40129750857111
53. Robin Radar IRIS DNN blog, robinradar.com/blog/elevating-drone-detection-how-we-use-deep-neural-networks-dnn-in-the-iris-radar
54. CSCI Scout, csci-va.com/scout/
