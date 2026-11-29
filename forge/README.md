# FORGE — Workload Forge (identity E)

An engineer's instrument console for this machine: **inspect → tune → test → report**.
Steel-and-cyan sci-fi hardware DNA — chamfered clipped panels, radial load dial
with sweep, metallic gradients, Share Tech Mono readouts.

**Version 5.1.0** — scenario tuning (step delay / target metric / threshold
override per script), preset export/import (JSON), trend threshold lines with
alarm dots, live-bridge parity fixes.

## Concept

FORGE behaves like a piece of bench instrumentation, not a dashboard. It takes
the machine's telemetry snapshot and turns it into a working instrument
workbench with four core loops:

- **Inspect** — the central knob cycles the headline metric (CPU 42% → RAM 76%
  → GPU 0%) and drives the dial arc, cap, readout and aux gauge. Three instrument
  racks (processes, GPU, core map) plus workspace views for storage and system
  detail.
- **Tune** — SETUP holds display/notification toggles, annunciator thresholds
  (steppers), and named setup slots: store / recall / delete complete rig states
  (thresholds + toggles + knob metric + workspace) in localStorage.
- **Test** — TESTS runs reusable scenario scripts (3 built-in instrument
  sequences) and a 7-check diagnostics sequence against the telemetry snapshot
  and your thresholds: timeline, step list, run log, verdict, per-script
  last-run memory, persisted last-run, and a clearable run history (last 10).
- **Record & report** — a trend recorder samples the snapshot every 5 s into an
  SVG trace (persisted, up to 80 samples), and one button exports a full text
  report (snapshot + thresholds + runs + history + trend).

## Controls

| Control | Behaviour |
|---|---|
| Central dial | Click / wheel / ← → cycles CPU → RAM → GPU (readout, arc, cap) |
| Soft keys (rail) | Switch workspaces: OVERVIEW, PROCESSES, STORAGE, TESTS, ALARMS, SETUP, HELP (also keys 1–7) |
| Process filter | Live text filter over the top-3 process list |
| Scenario scripts | Dropdown selects a sequence; RUN SCRIPT executes it; LAST RUN badge per script |
| Scenario parameters | STEP delay (ms), TARGET metric, THR override for the active script — persisted, used at run time |
| Preset export/import | EXPORT PRESETS downloads `.json`; IMPORT PRESETS validates shape and merges valid slots |
| Diagnostic sequence | RUN SEQUENCE executes the 7 checks; RESET VIEW clears the panel |
| Trend recorder | REC toggle arms 5 s sampling; SVG trace of CPU/RAM/GPU with threshold lines + alarm dots; sample count |
| Report export | EXPORT TEXT REPORT downloads `forge-report-<date>.txt` (Blob URL) |
| Annunciator | Per-alarm ARM/OFF toggles, ACK ALL, event log, alarm toast |
| Setup toggles | Click FX, 12/24 h clock, sweep/scanline FX, alarm LED, event log, trend recorder |
| Thresholds | ±1 / ±5 steppers for RAM warn %, GPU temp warn °C, disk free warn GB |
| Preset slots | Name input + STORE / RECALL / DELETE; dropdown selects the active slot |
| Run history | CLEAR HISTORY empties the persisted verdict log; EXPORT HISTORY downloads `.txt` of the last 10 runs |

Persisted: view, knob metric, scenario selection, toggles, thresholds, active
preset slot, presets, last-run, scenario last-runs, scenario params, trend
samples, history (localStorage key `forge.v5.state`).

## Data & honesty

- All telemetry is the provided snapshot, verbatim: CPU 42% · 16 cores ·
  ~2.4 GHz; RAM 76% · 12.2/16 GB; GPU RTX 5060 · 0% · VRAM 0/8151 MB ·
  63 °C · 8.4 W · driver 621.14; storage C: 337 used / 140 free / 477 GB;
  NET 0 KB/s; battery 79% charging; uptime from 3 h 04 m; host
  DESKTOP-J8ETEV0; Windows 11 Home; top procs msedge 1.2G / qemu 980M /
  electron 640M. Uncovered fields render N/A. Never invented data.
- Scenario and diagnostic verdicts are computed against that snapshot + your
  thresholds — they run no real software or instrument commands (stated in
  HELP). Trend traces replay snapshot values across sample times.
- Self-contained `file://` launch, local fonts from `../fonts/`, no network,
  no CDN, no build step.

## Verification

`window.__aosSelfTest()` exposes the T12 hook (consoleClean, fontsLoaded,
realDataPresent, interactions, localStorageWorks, responsiveOK, keyboardOK,
helpExists, productName, version). BASIC_TESTS T1–T12 are exercised in
browser via CDP.

## Roadmap

- Live sensor polling (OS bridge) instead of a snapshot
- Custom scenario builder — define your own check scripts
- Trend/chart recorder over run history with multi-run comparison
- Report export to richer formats (HTML/JSON)
- Remote rig link (SCPI/VISA-style instrument control)

## Files

- `index.html` — shell, dial SVG, racks, rail
- `assets/forge.css` — steel/cyan system, chamfers, focus, reduced-motion
- `assets/forge.js` — app logic, state, persistence, views, engine
- `assets/forge-selftest.js` — `__aosSelfTest()` (T12)
- `README.md` — this file
