# Peregryn demo

Passive drone detection for guarded critical sites: a grid of sensor nodes receives drone Remote ID broadcasts, a hub fuses them, checks for spoofing and gives the alarm centre one incident per drone, and the patrol guard gets the alert on an Android phone.

This repo holds the demo: one real sensor node, a test-bench transmitter, simulated nodes, the operator dashboard and the guard app.

## What's here
| Path | What it is |
| --- | --- |
| `docs/parallax/brief.md` | The build brief: every design decision for the screens, data and look |
| `docs/parallax/domain-research.md` | Research behind the brief, with sources |
| `docs/parallax/checkpoint.md` | What was proposed and what was chosen |
| `docs/parallax/orchestrator-prompt.md` | Instructions for the coding session that builds the app |
| `docs/parallax/page-checks.js` | Layout checks run in the browser |
| `.claude/agents/` | UI, logic and critic subagents for the build |
| `firmware/rid_wifi/`, `firmware/rid_ble/` | ESP32-S3 Remote ID receivers (one sensor node = both boards) |
| `firmware/rid_testbench/` | Low-power fake-drone transmitter with scenarios 0–3 |
| `tools/rid_monitor.py` | Original terminal monitor with the spoofing checks; the hub ports it |

## Build the app
Start a Claude Code session in this repo on the most capable model at high effort, then send:

```
Read docs/parallax/orchestrator-prompt.md and follow it.
```
