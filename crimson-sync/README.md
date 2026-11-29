# CRIMSON SYNC — v3.2.0 · Machine Alert & Response Console (identity F)

**Essence:** intense red/rose HUD — two-tone ambient, angular chamfered panels, glowing left rail, GPU-telemetry dial, glitch-light edge.
**Source:** `index.html` — fully self-contained, launches from `file://`, offline-only (no CDN, no network, no remote APIs). Local fonts via `../fonts/` (Rajdhani, Share Tech Mono). Optional live telemetry via `live-bridge.js` → host bridge at `http://127.0.0.1:8730/api/live`.

## What it is

CRIMSON SYNC is a machine-alert & response console for the host node. It watches telemetry, evaluates user-defined alert rules against it, and gives the operator an incident workflow — acknowledge, investigate, resolve — with a searchable audit timeline and on-demand diagnostics.

## Data honesty — live vs snapshot

- **LIVE mode:** when the bridge (`127.0.0.1:8730`) answers within a freshness window, every sensor value on the overview, pills, dial, rules and diagnostics comes from the live stream and actually ticks. Rules and diagnostics evaluate the live values.
- **SNAPSHOT mode:** when the bridge is unreachable, the console falls back to an honest static host dataset (CPU 42%/16 cores · RAM 76% 12.2/16 GB · GPU RTX 5060 0% · VRAM 0/8151 MB · 63 °C · 8.4 W · driver 621.14 · Storage C: 337/140/477 GB · NET 0 KB/s · Battery 79% charging · Uptime 3h 04m · hostname DESKTOP-J8ETEV0 · Windows 11 Home · top procs msedge 1.2 GB / qemu 980 MB / electron 640 MB) — never fabricated. The live clock always ticks from current time.
- Every evaluation surface shows a **LIVE** or **SNAPSHOT** badge: header link state, alert-rules view, diagnostics view, overview telemetry link tile, and per-evaluation hints (EVAL line, diagnostic-run summary, timeline entries). Diagnostics store the basis of each run (`src`) and report it on re-read.
- « Simulate incident » generates synthetic demo incidents; they are always tagged `SIM` and explained in Help.

## Product features (all working, most persist across reloads)

| Area | Feature | Persists |
|---|---|---|
| Alert Rules | Create / edit / delete / enable-disable rules on 7 metrics (GPU temp, power, VRAM, CPU, RAM, disk, network) with operator + threshold + severity. Live "current value" readout per rule (ticks with the bridge). Reset to defaults. | ✅ localStorage |
| Incidents | Real rule-driven incidents auto-open on breach (deduped via rule id, 60 s re-fire window). Acknowledge → investigate note → resolve → reopen. Pin (sort priority) and mute (dim / silent) per incident. | ✅ localStorage |
| Incident tags | Per-incident tag chips — add/remove per incident (list + board), persisted, included in full-text search. | ✅ localStorage |
| Incident board | LIST/BOARD toggle in the queue; cards carry severity accent, status, pin/mute state, tag chips, SLA countdown for acked incidents (1 s tick), same filters + search. | — |
| Incident queue | Filter by status (ALL/OPEN/ACKED/RESOLVED/OVERDUE), full-text search. | — |
| Timeline | Every alert/action/rule/diag/system event logged with UTC timestamp; filter by kind + search; capped at 300 entries. Bridge link-up/loss and diagnostic-run basis (LIVE/SNAPSHOT) are logged. Copy current filtered view to clipboard or download as CSV. | ✅ localStorage |
| Diagnostics | Quick-run evaluates 9 checks against current telemetry (memory pressure, GPU thermal, VRAM, disk headroom, network, power, host…) → PASS/WARN/CRIT/INFO; results stored with their evaluation basis; also logged to timeline. | ✅ localStorage |
| Command palette | `Ctrl+K` (or CMD button): type-to-filter, ↑↓, Enter, Esc. Navigates views, runs diagnostics, ack, simulate, new rule, settings toggles. | — |
| Settings | Compact density, alert chime (WebAudio beep), ack escalation timer, quiet hours, erase-local-data reset. | ✅ localStorage |
| Live header | Real clock (UTC+5:30), status pills (live values when bridge up), open-incident badge on rail. | — |
| Self-test | `window.__aosSelfTest()` returns `{consoleClean, fontsLoaded, realDataPresent, interactions[], localStorageWorks, responsiveOK, keyboardOK, helpExists, productName, version}`. | — |

## Controls & keyboard

- `Ctrl+K` command palette · `Esc` closes overlays · Tab/Shift+Tab reach everything, Space/Enter activate, visible rose focus ring.
- Rail: Overview · Incidents · Alert Rules · Timeline · Diagnostics · Help/About.

## Implementation notes (live wiring)

- `live-bridge.js` (v8) is a pure feeder: it polls the bridge and calls the page hooks `window.__aosOnLive(payload)` / `window.__aosOnBridgeMiss()` — it holds no selector knowledge. The page owns all rendering.
- Only fresh payloads (< 12 s old) are honored; stale payloads flip the UI back to SNAPSHOT until the bridge answers again.
- Rule engine and diagnostics both read through `effectiveData()` (live merge → snapshot fallback), so a single source of truth drives pills, cards, dial, rules, diagnostics, and self-test.

## Status & roadmap

- v3.1 (build 2026.11): live-or-honest telemetry — rules & diagnostics evaluate live bridge values when present, snapshot basis marked everywhere.
- v3.2.0 (build 2026.11): incident tag chips (add/remove, persisted, searchable), LIST/BOARD queue views with SLA countdown, timeline CSV export; rule-driven incident dedupe fixed (ruleId now carried into incidents).
- Planned: escalation timers/SLA color-coding, export (JSON), multi-node views, bridge reconnect backoff.

## Verification

T1 clean load (zero console errors) · T2 offline-only (file:// resources only) · T3 real data (self-test `realDataPresent`; live mode verified against the bridge) · T4 10+ state-changing interactions · T5 localStorage persistence across reload · T6 keyboard operable with visible focus · T7 no overflow at 1280/480 · T8 Help/About states real vs demo vs planned (LIVE/SNAPSHOT badges explained) · T9 throttled timers, cheap animations · T10 landmarks, aria-labels, reduced-motion · T11 self-contained + README · T12 `window.__aosSelfTest()` hook.
