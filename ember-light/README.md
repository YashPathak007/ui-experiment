# EMBER LIGHT — PC Wellness & Care Studio (identity G)

**Product:** EMBER LIGHT v4.2.0 — a friendly daylight care studio for your PC.
**Identity DNA preserved:** premium day-mode — ice-white glass shell, blue tonal system `#2563eb → #38bdf8`, soft depth shadows, segmented views with sliding thumb, count-ups, live clock.

## Concept

EMBER LIGHT turns the machine's real telemetry into a calm, honest care experience — like a wellness tracker for a computer.

- When the local loopback bridge (`http://127.0.0.1:8730/api/live`) is present, **CPU, RAM, GPU and battery stream live** into the Overview cards, the battery chip and the new **Today snapshot** card (every 3 s). Live values carry a green LIVE badge; the topbar chip reads SYSTEM LIVE.
- Without the bridge, EMBER LIGHT honestly falls back to the provided SNAPSHOT dataset (CPU 42% / 16 cores, RAM 76% · 12.2/16 GB, GPU RTX 5060 · 0% · 63 °C · 8.4 W, storage C: 337/140/477 GB, battery 79% charging, uptime 3h 04m, DESKTOP-J8ETEV0, Windows 11 Home). Every unmarked reading is explicitly badged SNAPSHOT — never invented.
- The **Wellness score** is a transparent weighted heuristic derived from the effective (live-where-available) numbers, re-computed every 30 s, on live updates and on refresh.
- **Focus streak** (persisted, `el-streak-v4`) counts consecutive days with a completed focus session; best streak kept.
- **Care tasks** support optional due dates with OVERDUE highlighting (persisted).
- Nothing is faked: unavailable values display as N/A; refresh re-reads the snapshot (or re-pulls the bridge when live); the Help view is explicit about what is real vs demo vs planned.

## Controls

| View | What it does |
|---|---|
| **Overview** | Greeting by time of day, session timer, Wellness score ring + factor grades, real metric cards (CPU / RAM / GPU / Storage, live-badged where applicable), **Today snapshot card** (at-a-glance live readings + timestamp), quick actions. |
| **Care** | Per-subsystem grade cards derived from the real numbers, honest notes (e.g. memory pressure), scoring disclosure, refresh button. |
| **Focus** | Timer (Micro 10 / Focus 25 / Deep 45) with progress ring, start/pause/resume/reset, completed-session log saved locally, **streak counter** (current + best), **Export log → .txt** (date · preset · duration · completed). |
| **Tasks** | Care-task checklist: add (Enter), toggle done, delete, **due date picker per task with OVERDUE highlighting**, filter All/Active/Done/Today, **search + sort (newest / due date / A–Z, persisted)**, live summary incl. overdue count; saved locally. |
| **Trends** | **Wellness trend chart** — SVG lines of wellness score + CPU/RAM/battery over session history (telemetry captured at each completion) or, until history accumulates, the latest 30 poll samples (persisted `el.trend`). |
| **Settings** | Accent theme (Blueprint / Ice / Glacier — all blue-family), animations toggle, default focus duration, telemetry source (snapshot vs live bridge), erase local data (prefs, tasks, sessions, streak, trend). |
| **Help** | Honesty matrix (REAL / DEMO / PLANNED), keyboard & machine sheet (snapshot-tagged). |

Onboarding: 3-step guided tour on first run (welcome → accent → focus length), skippable, persisted.

Keyboard: every control is a real button/input with visible `:focus-visible` outlines, logical tab order, Enter adds tasks, Esc closes the tour. Reduced-motion respected (CSS + JS).

## Telemetry honesty

- Live bridge values (LIVE badge) or the labeled SNAPSHOT dataset are the only telemetry shown; no sensor values are invented; missing → N/A.
- The Wellness score is a transparent heuristic over the effective real numbers (weights visible in Care), re-computed every 30 s, on live updates and on refresh.
- "Refresh telemetry" re-pulls the bridge when live, otherwise re-reads the snapshot and re-stamps the time — values are unchanged by design in snapshot mode, and the UI says so.
- Staleness: if the bridge stops answering for >15 s, the app reverts to the SNAPSHOT reading with a toast (never shows stale values as live).

## Roadmap

1. Wire storage/disk into the live set (payload already carries it).
2. Configurable scoring weights and custom factor exclusions.
3. Full care report export (focus log export already ships in the Focus view).
4. Focus soundscapes + gentle end-of-session chime.
5. Scheduled care reminders (e.g. "free memory before closing").

## Verify

Open `index.html` from `file://` (no server, no build). Run `window.__aosSelfTest()` in the console — returns JSON with `consoleClean`, `fontsLoaded`, `realDataPresent`, `interactions` (15 scripted checks: view switching, accent, animations, health compute, task CRUD/filter, focus timer, snapshot refresh, onboarding, live-bridge apply, streak advance, due-date overdue, today-filter, **trend chart**, **task search/sort**, **focus export**), `localStorageWorks`, `responsiveOK`, `keyboardOK`, `helpExists`, `productName`, `version` 4.2.0. Verified passing at 1280 px and 480 px viewports; zero console errors; anti-fake DOM scan clean.

