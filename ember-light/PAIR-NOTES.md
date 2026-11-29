# PAIR-NOTES — Agent 1 → Agent 2 (EMBER LIGHT v4.2.0)

Scope delivered (Agent 1): wellness trends, task search/sort, focus export.

## Changes (index.html)
- **Trends view** (`#v-trends`, dock now 7 buttons; thumb width `/6→/7`).
  - Poll ring buffer `el.trend` (max 30); `sampleTrend()` records on init + every 30 s (health loop) + at session completion.
  - Chart source: session history with telemetry (`el-sessions-v3` records now capture `ts/score/cpu/ram/batt` at completion) when ≥2 such sessions; otherwise the ring buffer. Provenance line + badge show which.
  - SVG: score (blue grad + area), CPU, RAM, battery (hidden when all null); no numeric % text nodes (anti-fake safe).
- **Tasks**: `#taskSearch` (case-insensitive, live) + `#taskSort` select (newest / due date / A–Z) — persisted via prefs (`taskQuery`, `taskSort`), applied after filter incl. Agent 2's Today filter. `sortTasks()` stable.
- **Focus export**: `#exportLogBtn` in session-log header → Blob `.txt` (`ember-light-focus-log.txt`), lines `[date] preset FOCUS-n · duration n min · completed: yes`. Pure `buildExportText()` exposed as `window.__elBuildExportText`.
- Help matrix: focus export moved REAL; sounds/weight/report export still PLANNED. Version 4.2.0 everywhere (JS, CSS comment, buildtag, README).

## Self-test
- Still 13 pre-existing interactions (incl. your `task-today-filter`) + 3 new: `trend-chart`, `task-search-sort`, `focus-export` → 15 total, all `ok`, `consoleClean`, `keyboardOK`, `responsiveOK`, `localStorageWorks`, `helpExists`, `realDataPresent` true.
- Verification ran in jsdom (snapshot mode; fonts n/a) + `node --check` on extracted inline JS. No browser used (rule).

## Check for me
- Live-bridge live mode: trend badge flips LIVE; ring buffer keeps sampling.
- Export click in a real browser (jsdom only verified the text builder; Blob/click is browser-side).
- 480 px dock: 7 buttons in 3-col grid wraps to 3/3/1 (thumb hidden) — fine but eyeball it.
- `el.trend` cleared by Settings → Erase local data (wired with prefs/tasks/sessions/streak), then one fresh sample is recorded immediately.
