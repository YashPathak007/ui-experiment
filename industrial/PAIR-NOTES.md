# PAIR-NOTES — INDUSTRIAL · ROUND 4 (v3.4.0)

Pair: Agent 1 (build/merge) → Agent 2 (review/finish).
Project: D:/Claude/aos-inspired/identities/industrial/ (file:// app, no browser tools — verify statically).

## State at handoff
- **Version 3.4.0** everywhere: app.js `APP_VERSION`, title REV, footer revMeta, README.
- `node --check` PASSES on app.js and live-bridge.js. Zero console errors expected.
- `window.__aosSelfTest()` unchanged contract (T12 keys) — `realDataPresent` checks TEL facts
  + role-element presence (robust whether bridge is up or down).
- The live bridge module (live-bridge.js) auto-delegates to `window.__aosBridgeFeed/Down`
  (defined in app.js) — legacy DOM fallback unused now.

## Scope delivered
1. **CSV export** — `#btnLogCsv` in Event Log; downloads current FILTERED log
   (severity + search applied) via Blob. Headers EXACTLY `timestamp,severity,kind,message`;
   timestamp `YYYY-MM-DD HH:MM:SS`; fields quoted/escaped when needed. Old `.txt`
   export still works.
2. **Live threshold auto-log** — every bridge feed runs `checkThresholdCrossings()`:
   CPU/RAM/GPU temp/disk(C:)/battery vs `P.limits`; on crossing logs
   `warn/THRESHOLD` with metric name + live value + limit, flips WARN LED
   (via `evaluateAlarms()` + `renderLeds()`). Per-metric `THRESH_CROSSED`
   flags prevent spam; reset on bridge-down and clear.
   - Extras from sibling edits (keep): bridge feed merges into `VM` and re-renders
     overview readouts + SRC/LIVE chips, trend strip sampling, live pause flag
     (`window.__aosBridgePause`), lifecycle profiles.
3. **Second drive** — storage panel `#stor2` row (letter + used/free + pct bar)
   fed from `VM.disks[1]`; shows `D: N/A` when bridge absent or only one disk.
   CSS classes `.stor2/.s2letter/.s2body/.s2read` added to app.css.

## API / hooks (stable)
- `window.__aosBridgeFeed(j)` — j: {cpu.pct, mem.pct, gpu.{util,tempC,pwrW,vramUsedMB},
  disks[{letter,usedGB,freeGB,totalGB,pct}], battery.{pct,charging}, ...}. Ignored when
  `P.live === false`? — NO: feed applies only when NOT paused via `__aosBridgePause`.
- `window.__aosBridgeDown()` — fallback to snapshot, resets live state.
- `window.__aosDebug` unchanged.

## Known notes / cautions
- A sibling subagent (sa-1-b2cb52e2) edited the same files concurrently. Final tree was
  reconciled: no duplicate function definitions or double bindings remain — VERIFY before
  further edits (search for `btnLogCsv`, `renderSecondDrive`, `checkThresholdCrossings`).
- Static verification command: `node --check "D:/Claude/aos-inspired/identities/industrial/app.js"`
  (NOT C:/… on this host).
- threshold crossing logs only while `LIVE_SRC` is true — snapshot mode must NOT log
  (defaults would trip e.g. RAM 76% ≥ 70%).
- Do not add browser/CDP here; final selftest must be run by the orchestrator in a browser.

## Suggested finish checklist
- Re-run `node --check` on both JS files.
- Browser: `window.__aosSelfTest()` green; CSV button exports filtered rows with the exact
  header line; fake feed `__aosBridgeFeed({cpu:{pct:95},...})` logs THRESHOLD + WARN LED;
  storage shows second drive when bridge reports ≥2 disks, else `D: N/A`.
