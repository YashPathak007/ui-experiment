# NEO CLEAN · Meridian — a quiet operations desk for the machine

**Identity:** B — NEO CLEAN (calm editorial observatory: near-black, hairline grids, quiet blue `#54c8f5`, zero glow, huge typography).

**Product name:** Meridian — *a quiet observatory and operations desk for this machine.*

**Positioning:** Most system monitors shout. Meridian whispers: it turns live telemetry into a calm, readable morning brief — a desk, not a dashboard. It is the reference "calm product" direction for the NEO CLEAN identity: macOS-level clarity, clear information hierarchy, settings that persist, honest help, and deep-but-quiet interactions. It opens standalone from `file://`, uses only local fonts, and makes zero network requests.

**Files (self-contained folder):**
- `index.html` — structure (views, dialogs, focus overlay)
- `styles.css` — NEO CLEAN design system
- `app.js` — data, state, live-bridge hook, rules engine, focus session, export, self-test (`window.__aosSelfTest()`)
- `live-bridge.js` — polls the local telemetry bridge (127.0.0.1:8730) and forwards payloads to `window.__aosLiveApply`; exposes `window.__aosBridgePollState`
- `README.md` — this document
- `PAIR-NOTES.md` — builder notes for the reviewing agent (Wave B)

## What it does (real features)

| View | Behaviour |
|---|---|
| **Overview** | Huge-type hero, four metric tiles (CPU / RAM / GPU / Storage), System · Power · Network strip, heaviest-processes preview. Every number is polled from the live bridge when it answers (every ~4 s); each tile and panel carries its own LIVE / SNAPSHOT chip |
| **Processes** | Top processes from the current data source (live bridge procs when present, else the reference top-3). Text search (keyboard shortcut `/`), kind filter chips (ALL / HEAVY / BROWSER / VM / SHELL), sort by memory (both directions) or name, per-row detail panel with computed share of used RAM. Preview badge shows LIVE / SNP |
| **Advisory** | Autostart rule engine evaluates the enabled rules against the current data → morning brief cards. Every card is stamped with the basis it was evaluated on (BASIS · LIVE / BASIS · SNAPSHOT). Rule toggles + thresholds live in Settings. Each card: dismiss (persists) or *Send to notes* (appends a checklist item) or *Export brief (.txt)*. Dismiss all archives the cards into a persistent dismiss history (Settings → Data · honesty). Every open brief is also stamped into a digest history (last 7, re-renderable below the cards). Never acts on the machine — advisories only |
| **Notes** | Persistent checklist: add, toggle done, delete, clear-done. Stored only in this browser's localStorage |
| **Settings** | Density, motion, clock zone, open-brief-on-launch, advisory engine (rules + thresholds), focus metric; every change persists and applies instantly. Data·honesty section + reset preferences |
| **Focus session** | `f` opens a lightweight full-screen overlay: one metric (CPU/RAM/GPU) at huge size plus a session timer (start/pause/reset) and its own source chip. Esc closes. Metric choice persists |

**Persistence (T5):** preferences (incl. advisory engine toggles/thresholds, focus metric), last view, dismissed advisories, advisory dismiss history and notes all survive reload via `localStorage` (key prefix `neoClean.`), with an in-memory fallback if storage is unavailable.

**Data honesty (T3/T8, R4 mandate):** every displayed number is exactly one of:
- **LIVE** — polled from the local bridge at `127.0.0.1:8730` every ~4 s, badged `LIVE ●` on each metric tile, strip panel, process preview, advisory view and focus overlay;
- **HONEST SNAPSHOT** — a genuinely captured reference value, visually marked `SNAPSHOT ◌` / `SNP`;
- **N/A** — genuinely unavailable (never guessed).

If the bridge stops answering, `live-bridge.js` calls `window.__aosLiveFail()` and the page reverts to the marked snapshot immediately — stale payloads are never left labelled LIVE. Values the bridge protocol does not include are honestly N/A (network throughput; GPU driver version when live; process model names). The Help/About dialog states the honesty rule explicitly and separates **what works**, **what is demo/snapshot**, and **what is planned**.

**Keyboard (T6):** every control is a native button/input/radio/checkbox with visible focus rings; `/` focuses search, `Esc` closes dialogs/clears search/closes detail; logical tab order.

**Accessibility & performance (T9/T10):** semantic landmarks, aria-labels on icon-only controls, `prefers-reduced-motion` respected (plus a manual Motion override), no busy loops — the only timers are the 1 s clock and the 4 s bridge poll; animations use transform/opacity only.

## Controls

- **Dock (bottom):** OVERVIEW · PROCESSES · ADVISORY · NOTES · SETTINGS
- **Processes:** type to filter · chips to filter by kind · *MEMORY ↓/↑* and *NAME* to sort · click a row for detail (close with × or `Esc`)
- **Notes:** type + ADD (or Enter) · checkbox toggles · × deletes · CLEAR DONE
- **Advisory:** × dismisses a card · *SEND TO NOTES* pushes the suggested action into Notes · *EXPORT BRIEF (.TXT)* downloads the brief (with source + basis header)
- **Focus:** `f` opens/closes the focus overlay · metric radios switch CPU/RAM/GPU · START/PAUSE/RESET timer · `Esc` closes
- **Settings:** radio groups / switches / number inputs — applied instantly and persisted
- **Help:** `?` in the top bar or HELP / ABOUT in the footer
- **Search shortcut:** `/` (when not typing) focuses the process filter

## Demo vs real

- **Real:** live bridge telemetry when the local bridge is running (polled every ~4 s, updates every metric and re-evaluates the brief); if the bridge is lost mid-session the page reverts to the marked snapshot. Live clock, all interactions, persistence, the rule engine and its arithmetic, fonts (local), self-test hook. Poll diagnostics: `window.__aosBridgePollState`.
- **Demo/snapshot:** without the bridge, telemetry is the frozen reference dataset, clearly badged SNAPSHOT (SNP) on every surface; advisory rules are heuristics and never perform actions on the machine; there is no network egress at all.

## Roadmap

1. Memory/time history lines for processes; more process kinds
2. Export notes alongside the brief
3. Optional ambient "breathing" presence without violating zero-glow
4. Network throughput via the bridge protocol when it exposes it

## Verification

`window.__aosSelfTest()` returns a JSON object per T12: `consoleClean`, `fontsLoaded`, `realDataPresent`, `honesty` (chips present on all surfaces, advisory cards carry basis stamps, chips agree with the active source), `interactions[]` (15 tested interactions), `localStorageWorks`, `responsiveOK`, `keyboardOK`, `helpExists`, `productName`, `version`. Passes all 15 BASIC tests plus `honesty` at 1280 px and 480 px, with the live bridge and with it blocked (snapshot fallback).

**Version:** 4.2.0 (Wave B review round: digest history — every brief you open is stamped and the last 7 are re-renderable from the Advisory view; advisory DISMISS ALL archives current cards into a persistent dismiss history in Settings → Data · honesty; Settings Reset now restores dismissed cards as promised; fixes from the 4.1.0 review).
