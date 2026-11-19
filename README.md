# Peregryn demo

Passive drone detection for guarded critical sites. A grid of sensor nodes receives drone Remote ID broadcasts. A hub fuses them, checks for spoofing and gives the alarm centre one incident per drone, and the patrol guard gets the alert on an Android phone.

This repo holds the whole demo: one real sensor node (two ESP32-S3 boards), a test-bench transmitter (a third ESP32-S3), three simulated nodes, the operator dashboard and the guard phone app.

Get the code:

```bash
git clone https://github.com/itswinther/peregryn-demo.git
```

## 1. What you need

**On the laptop:**
- macOS or Linux. On Windows, see "Windows" at the end of section 4.
- Node.js 22 (20.19 or newer works).
- Python 3.13 or 3.14.
- git.
- For flashing the boards: Arduino IDE 2 with the "esp32 by Espressif Systems" board package, version 3.2.1.

**Hardware:**
- The sensor node N1: two ESP32-S3 boards, one flashed with `firmware/rid_wifi`, one with `firmware/rid_ble`.
- The test bench: one ESP32-S3 flashed with `firmware/rid_testbench`. It's a low-power fake drone with a range of a few metres.
- One Android phone with Chrome, for the guard app.
- Three USB cables, plus a hub if the laptop has fewer ports.
- A Wi-Fi network or phone hotspot that both the laptop and the Android phone join. It needs internet, because the map tiles come from Esri. If the tiles don't load within 5 s, the app falls back to a built-in offline map image.

## 2. Install (once)

Run these from the repo folder:

```bash
cd web && npm install && cd ..
```

```bash
python3.13 -m venv hub/.venv
```

```bash
hub/.venv/bin/pip install -r hub/requirements.txt
```

If you have `uv`, `uv venv hub/.venv --python 3.13 && uv pip install --python hub/.venv/bin/python -r hub/requirements.txt` does the same, faster.

## 3. Try it without hardware

```bash
./scripts/dev.sh
```

- Operator dashboard: http://localhost:5173
- Guard app: http://localhost:5173/guard (open it in a second window)

Everything is simulated: the test bench as heard by N1, plus N2–N4. The status bar says "Source: Simulator".

**Demo controls:** press **Shift+D** on the dashboard. You get scenario buttons (0 Normal, 1 Teleport, 2 Far away, 3 Swarm), "Stop N3" / "Start N3" (a sensor fault) and "Reset demo".

**Keyboard on the dashboard:**
- **A** Accept
- **D** Dispatch guard
- **P** Notify police…
- **C** Close…
- **E** Evidence package
- **↑ / ↓** move between alarms
- **Esc** closes dialogs

## 4. Live demo with the sensors

### 4.1 Flash the boards (before demo day)
1. Arduino IDE settings for all three boards:
   - board package **esp32 3.2.1**;
   - **Bluedroid** Bluetooth stack (the default in 3.2.1);
   - the test bench also needs **16 MB flash with a 3 MB app** partition scheme.

   Each sketch's header lists its settings.
2. Flash `firmware/rid_wifi/rid_wifi.ino` and `firmware/rid_ble/rid_ble.ino` onto the two node boards. Each folder already has its own copy of `odid.h`.
3. Flash `firmware/rid_testbench/rid_testbench.ino` onto the third board.
   - **Its `HOME_LAT` / `HOME_LON` must equal N1 in `hub/site.json`** (60.18660, 24.82800). The file is already set to that.
   - If you change N1's position in `site.json` (the whole demo site is drawn around N1), change HOME in the sketch to match and reflash.
   - If HOME and N1 differ, the bench's claimed positions won't match what the sensors measure, and the drone shows red ("ID looks fake") from the start.

### 4.2 Plug in and find the ports
Plug in all three boards, then list the serial ports:

```bash
ls /dev/cu.usbmodem* /dev/ttyACM* /dev/ttyUSB* 2>/dev/null
```

- macOS ports look like `/dev/cu.usbmodem1101`; Linux ports like `/dev/ttyACM0`.
- To tell the boards apart, unplug one, list again, and see which port disappeared.
- The test bench prints "Test bench running. Type 0 normal, 1 teleport, 2 far, 3 swarm." at 115200 baud.
- On Linux, if a port says "permission denied", add yourself to the `dialout` group and log in again:

```bash
sudo usermod -a -G dialout $USER
```

### 4.3 Start the hub with the real node

```bash
./scripts/demo.sh --node /dev/cu.usbmodem1101 /dev/cu.usbmodem1201 --bench /dev/cu.usbmodem1301
```

- `--node` takes the **two N1 boards** (WiFi and BLE, in either order).
- `--bench` takes the **test bench**.

The script builds the web app and serves everything from the hub on port **8000**:
- Dashboard on the laptop: http://localhost:8000
- Check the status bar: "Sensors 4/4 receiving (1 real, 3 simulated) · … · Source: Live node + simulator".
- Open **Sensors** in the top bar: N1 should say "Receiving" with "WiFi alive · BLE alive" under Boards.

How the hardware fits in:
- **Real and simulated nodes:** N1 is the real node. N2–N4 stay simulated, derived from what N1 actually hears, and are labelled SIM everywhere.
- **The test bench port:** with `--bench`, the hub holds the bench's serial port. Switch scenarios with the **Shift+D** demo controls; the hub writes the digit to the bench.
  - The Arduino Serial Monitor can't open that port at the same time.
  - If you'd rather type `1` into the Serial Monitor yourself, start without `--bench`.
- **Failures:** a missing or unplugged port is logged and retried every 2 s; the hub keeps running.

### 4.4 Connect the guard phone
1. Put the phone on the **same Wi-Fi or hotspot** as the laptop.
2. Find the laptop's IP address:
   - macOS: `ipconfig getifaddr en0`
   - Linux: `hostname -I`
3. On the phone, in Chrome, open `http://<laptop-ip>:8000/guard`, for example `http://192.168.1.23:8000/guard`.
4. Go through **Start shift**. Test the sound and vibration buttons, then tap "Start shift"; this unlocks sound. The phone then shows "On patrol · No drone alerts · Connected to control room".
5. Keep the page open with the screen on. It's a web page, not a native app, so alerts only arrive while it's open.

Notes:
- **"Screen stays on" doesn't tick:** browsers only allow the screen wake lock on HTTPS. Either set the phone's screen timeout to 10 min for the demo, or in Chrome on the phone open `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, add `http://<laptop-ip>:8000`, enable it and restart Chrome.
- **Phone can't connect:** the laptop's firewall may be blocking port 8000. On macOS, allow incoming connections for Python when asked, or in System Settings → Network → Firewall. Some guest or university Wi-Fi networks block devices from talking to each other; a phone hotspot avoids that.

Windows (PowerShell; the `.sh` scripts and `&&` don't work there). Run these one at a time from the repo folder. Python 3.13 or 3.14 both work; `py --list` shows which you have.

```powershell
cd web; npm install; npm run build; cd ..
```

```powershell
py -3.14 -m venv hub\.venv
```

```powershell
.\hub\.venv\Scripts\python.exe -m pip install -r hub\requirements.txt
```

```powershell
cd hub; .\.venv\Scripts\python.exe -m peregryn_hub --sim --port 8000 --node COM3 COM4 --bench COM5
```

- **Ports:** they're `COM3`, `COM4`, … in Device Manager.
- **Simulator only:** leave out `--node … --bench …`.
- **Where:** the dashboard is then on http://localhost:8000.
- **Firewall:** if Windows Firewall asks about Python, allow it on private networks so the phone can connect.
- **Typing `hub\...`:** keep the `.\` at the start, or PowerShell reads `hub` as a module name.

## 5. The demo script (about 60 s)
Start from a clean state: Shift+D → **Reset demo**. The phone returns to "On patrol".

The opening screen shows incident 2026-0001 for TESTBENCH0001 in amber, "ID valid", accepted by the demo seed, circling next to N1. Incident 2026-0000 is in the "Closed today" tab.

| When | You do or say | On screen |
| --- | --- | --- |
| 0:00 | "This drone broadcasts a valid Remote ID. Now it starts lying about where it is." Shift+D → **1 Teleport** (or type `1` in the bench's Serial Monitor if you started without `--bench`) | The claimed marker jumps toward the east edge, with "Claimed 2,0 km E →" |
| 0:03 | — | The row and headline turn red: "Drone in protected zone. ID looks fake: it claims to be 2,0 km east, but our sensors measure it at node N1." The timer starts and a tone plays |
| 0:10 | "Our sensors measure it here, right next to the fence." Press **A** | "Accepted in 0:07"; the button becomes "Dispatch guard" |
| 0:15 | Press **D** | The phone vibrates: red "Drone alert · ID looks fake · Near the south-west fence" |
| 0:25 | Tap **I can see it** on the phone | The dashboard timeline shows "Guard: I can see it" |
| 0:35 | Press **E** | The police evidence package opens in a new tab: time window, tracks, pilot position, checks |
| 0:55 | "The pilot position goes to the police only. The guard never sees it." | — |

Between takes: Shift+D → **0 Normal**, then **Reset demo**.

Other things to show:
- the **3D** toggle on the map;
- **Sensors**, with Shift+D → Stop N3 as a sensor fault that shows grey, not red;
- **3 Swarm**: 8 fake IDs from one transmitter give 8 incidents, not a flood of packets;
- the **CER initial notice (draft)** tab on the evidence page.

## 6. Before the audience arrives
- [ ] Map tiles load on the venue network or hotspot. If not, the offline map appears after 5 s; check that it does.
- [ ] Status bar: "Sensors 4/4 receiving … Source: Live node + simulator".
- [ ] The opening incident is amber "ID valid". If it's red from the start, the bench's HOME doesn't match N1 (section 4.1).
- [ ] The phone is on "On patrol · Connected to control room", with sound on and its screen kept on.
- [ ] One full run of the script above, then **Reset demo**.
- [ ] Projector: the dashboard is designed for 1920×970, and also works at 1440×800 and 1280×720 (browser zoom 100 %).

Troubleshooting:
- **Dashboard says "Connection to the hub lost":** the hub stopped. Start `./scripts/demo.sh …` again. The pages reconnect on their own, no reload needed.
- **N1 shows "No data":** the wrong ports were passed to `--node`, or a board isn't flashed or printing. The Arduino Serial Monitor on that port should show `{"src":"wifi",…}` lines.
- **"Sensors 0/4 receiving":** the hub hears nothing from N1, so the simulated N2–N4, which are derived from N1's packets, go silent too. Fix N1 first. The terminal running the hub logs "could not open port …" for a wrong port.
- **No drone at all with the real node:** the test bench is unpowered, or out of range of the node. It transmits at the lowest power, so keep it within a few metres.
- **Teleport does nothing:** check that `--bench` names the test bench's port, or type `1` in its Serial Monitor (start without `--bench`).

## What's here
| Path | What it is |
| --- | --- |
| `web/` | Operator dashboard and guard app (React, Vite, Leaflet, three.js) |
| `hub/` | Python hub: serial readers, simulator, spoofing checks, position estimate, incidents, evidence package (FastAPI) |
| `hub/site.json` | Site geometry, node positions and names |
| `hub/tests/` | Hub tests: `cd hub && .venv/bin/python -m pytest` |
| `scripts/dev.sh` | Development: hub on :8000 with the simulator, plus the dashboard on :5173 |
| `scripts/demo.sh` | Live demo: builds the web app and serves everything from the hub on :8000 |
| `firmware/rid_wifi/`, `firmware/rid_ble/` | ESP32-S3 Remote ID receivers (one sensor node = both boards) |
| `firmware/rid_testbench/` | Low-power fake-drone transmitter with scenarios 0–3 |
| `tools/rid_monitor.py` | Original terminal monitor with the spoofing checks; the hub ports it |
| `docs/parallax/brief.md` | The build brief: every design decision for the screens, data and look |
| `docs/parallax/build-log.md` | Decisions made during the build that depart from or fill gaps in the brief |
| `docs/parallax/critic-report-1.md`, `findings-report-1.md` | Review of the first build, and what was fixed |
| `docs/parallax/domain-research.md`, `checkpoint.md` | Research behind the brief, and what was chosen |
