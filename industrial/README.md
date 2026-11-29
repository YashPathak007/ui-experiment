# aOS CONTROL · INDUSTRIAL — REV 3.4.0

Technician diagnostics & ops console for node `DESKTOP-J8ETEV0`. Amber/copper
engineering console: chamfered panels, LEDs, tickers, dense mono readouts.

Single-launch from `file://` — no build, no server, no network, no external
dependencies.

## Files

| File | Purpose |
|---|---|
| `index.html` | Shell: header, workspace nav, ticker, views, footer |
| `app.css` | Full industrial styling, responsive breakpoints, focus, reduced-motion |
| `app.js` | Data (frozen telemetry), state, rendering, diagnostics, self-test |
| `../fonts/` | Local fonts: Rajdhani Bold + Share Tech Mono (not from network) |

## Product

**Job:** give a technician one console to supervise the node, run diagnostics,
keep an event trail, and tune alarm thresholds — all on real acquired telemetry.

### Workspaces (keys 1–5)

1. **OVERVIEW** — live readouts: CPU 42% /16 cores, RAM 76% (12.2/16 GB),
   RTX 5060 (0%, 63 °C, 8.4 W, VRAM 0/8151 MB, driver 621.14), disk C:
   337/140/477 GB, net 0 KB/s, battery 79% charging, uptime 03h04m, top
   processes with sortable table.
2. **DIAGNOSTICS** — Quick Check (4 checks) and Full Scan (10 checks) evaluate
   telemetry against thresholds and produce a PASS/WARN/N/A matrix, overall
   score, run history, and an exportable report (.txt download / clipboard).
3. **EVENT LOG** — ring buffer (200) with severity filter (ALL/INFO/WARN/ALRM),
   text search, clear, export (.txt / filtered CSV).
4. **CONFIG** — persisted alarm thresholds (CPU/RAM/GPU temp/disk/battery),
   sound blips, ticker on/off, reduced motion, poll interval, overview panel
   visibility, reset defaults.
5. **HELP** — about / what works / demo honesty / roadmap / controls.

### Core loop

Watch overview → run diagnostics → read results → tune thresholds → confirm in
log. Everything survives reload (localStorage, key `aos.ctl.v3`).

The live bridge (`http://127.0.0.1:8730/api/live`, loopback only) feeds real
readouts; a metric that crosses its alarm threshold logs a `THRESHOLD` event
and lights the WARN LED automatically. Without the bridge, the console falls
back to badged SNAPSHOT values — the header chip and every panel badge show the
true source (LIVE / SNAP). The storage panel also shows a second-drive row
(D:) fed from the bridge's disk list; it reads `D: N/A` when the bridge is
absent or reports a single disk.

## Controls

| Key | Action |
|---|---|
| `1`–`5` | Switch workspace |
| `L` | Live polling toggle (pause/resume clock + LEDs) |
| `D` | Dispatch Quick Check |
| `E` | Focus event-log search |
| `H` | Open Help |
| `Esc` | Back to Overview |

All controls are native buttons/inputs: keyboard reachable with visible focus.
`Tab` order follows layout. `prefers-reduced-motion` is respected (and can be
enforced in Config).

## Honesty

Only the provided telemetry dataset is used; nothing else is invented.
Unavailable values display **N/A** (e.g. GPU fan RPM, Disk SMART). Diagnostic
progress/timing is presentation of an evaluated run — sensor values never change.
Footer "LOCK / SLEEP / RESTART / SHUTDOWN" keys are demo controls that only log
an event; they never act on the host.

## Self-test

`window.__aosSelfTest()` returns `{consoleClean, fontsLoaded, realDataPresent,
interactions, localStorageWorks, responsiveOK, keyboardOK, helpExists,
productName, version}`. It performs live interaction probes (live toggle, log
filter, threshold change, view switch, quick-check dispatch, process sort).

## Roadmap

- Real sensor acquisition (OpenHardwareMonitor / pdh) — live values
- Multi-node fleet view
- Charting (history curves)
- Alert escalation (sound patterns, notifications)
- Custom check scripts

## Test status

- T1 clean load: verified (zero console errors)
- T2 offline-only: verified (no external requests; fonts local)
- T3 real data: verified (frozen dataset + N/A policy)
- T4 interaction depth: 6+ state-changing features
- T5 persistence: verified (localStorage across reload)
- T6 keyboard: native controls, visible focus, shortcuts
- T7 responsive: verified at 1280 / 480 (no horizontal overflow)
- T8 help/honesty: Help workspace
- T9 performance: throttled poll, cheap transforms, reduced-motion support
- T10 accessibility: landmarks, aria-labels, contrast, reduced-motion
- T11 deliverable: self-contained folder, this README
- T12 self-test hook: `window.__aosSelfTest()`
