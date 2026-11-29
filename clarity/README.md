# CLARITY — System Health & Control

**Identity D · direction:** fluent OS-clean layered acrylic — ambient quiet blue, hairline borders, 8px grid, tabular mono instruments. A calm, keyboard-first PC health & control surface.

**Product concept:** CLARITY turns one real telemetry snapshot into a clear, honest picture of the machine — health score, advisory care plan, quiet focus timer, and glanceable modules — without pretending to be a live OS agent. It is a viewer/advisory product: it performs **no** OS-level actions and makes **no** network calls.

## Files

| File | Role |
|---|---|
| `index.html` | Shell (titlebar, sidebar, view containers) — links local CSS/JS |
| `css/app.css` | All styling; local fonts via `../../fonts/` (Rajdhani, Share Tech Mono) |
| `js/app.js` | All logic: telemetry, views, state, persistence, self-test hook |
| `README.md` | This document |

Runs standalone from `file://` — no build step, no server, no CDN, no network.

## Modules (12)

- **Overview** — headline gauges (CPU 42% · RAM 76% · GPU 0% · storage 71%), machine + power/session summary, live clock & uptime, sparklines per card.
- **Live Monitor** — five ring gauges fed by the loopback bridge (LIVE badges), a Last-N-samples history table (persisted, max 200; CSV export + two-step clear), and a selectable metric trend chart.
- **Health Check** — transparent score from disclosed factors, per-factor status, report generate / save / copy.
- **Performance** — CPU/RAM/GPU detail + honest "no history" empty state.
- **Processes** — the 3 snapshot processes; filter + sort (name/memory/share).
- **Storage** — volume C: totals; N/A empty state for folder-level scan; guidance.
- **Network** — idle adapter; N/A for transfer history.
- **Power** — battery 79% charging; session (uptime, started, host, OS); guidance.
- **Hardware** — inventory from snapshot; missing inventory honestly N/A.
- **Care Plan** — checklist derived from live readings + local notes (persisted).
- **Focus** — quiet timer: presets 15/25/45, custom 5–90, pause/resume/reset, session counter, optional chime (WebAudio, generated locally).
- **Settings** — accent tone, density, motion override, default view, live ticker, chime; data/privacy + reset (all persisted).
- **About & Help** — what works, what is demo/placeholder, roadmap, keyboard, data honesty.

## Interactions (state-changing)

1. Module navigation (click or keyboard) — view switching.
2. Processes filter + sort.
3. Health report generate / save .txt / copy.
4. Care checklist toggle (persisted) + notes add/delete (persisted).
5. Focus timer start/pause/resume/reset; preset & custom duration (persisted).
6. Settings: appearance (accent/density/motion), default view, ticker, chime (persisted); reset data.

## Persistence

All preferences and user data live only in this browser's `localStorage` (key `clarity.v3`). Nothing leaves the machine.

## Keyboard

- `↑` / `↓` / `Home` / `End` — move in the module rail (roving tabindex), `Enter` opens.
- `Alt+1`…`Alt+12` — jump straight to a module.
- `Tab` — sequential focus with visible focus rings; `Space`/`Enter` operate switches, checkboxes, segmented controls.
- `Esc` — close the report dialog. Dialog traps focus while open.

## Accessibility

Semantic landmarks (header/nav/main/regions), `role="meter"` on gauges, `aria-current` on active nav, aria-labels on icon-only controls, contrast-safe blue palette, focus-visible rings everywhere, and full `prefers-reduced-motion` support (CSS + runtime override).

## Data & honesty

All numbers come from the single provided telemetry snapshot (CPU 42% · 16 cores; RAM 76% · 12.2/16 GB; GPU RTX 5060 · 0% · 63 °C · 8.4 W · driver 621.14; C: 337/140/477 GB; NET 0 KB/s; battery 79% charging; uptime 3h04m; DESKTOP-J8ETEV0; Windows 11 Home). The clock and uptime tick live from a real boot anchor. Anything not in the dataset renders as **N/A** — never estimated or fabricated.

## Roadmap

- Live capture via a native companion agent (real data, no fakes).
- Trend & sparkline charts now ship from recorded samples (Live Monitor trend chart, Overview sparklines, Health score sparkline).
- Scheduled health digests & PDF export.
- Multi-volume storage view.

## Self-test

`window.__aosSelfTest()` returns a Promise of `{ consoleClean, fontsLoaded, realDataPresent, interactions, localStorageWorks, responsiveOK, keyboardOK, helpExists, productName, version }`. `window.__aosSelfTestSync` gives a sync snapshot.

**Version:** 3.3.0

