# TEAM NOTES — Meridian (NEO CLEAN) · Builder Wave A
**Round 4 · Version 4.0.0**

## Decisions
1. **Live bridge everywhere.** `live-bridge.js` now forwards every payload to
   `window.__aosLiveApply(payload)` (new hook in app.js). When a payload lands,
   *all* numbers update: overview tiles (CPU/RAM/GPU/storage incl. bars), the
   System/Power strip, processes list (top 3 preview + full list, kind inferred),
   and the Advisory engine re-evaluates against live values. No bridge = clean
   fallback to the frozen snapshot, visibly badged SNAPSHOT. The old topbar
   "LIVE" pill lied — it now honestly reads SNAPSHOT until real data arrives,
   then flips to "LIVE · 3s".
2. **Advisory engine settings.** New Settings group: engine master toggle, six
   rule toggles, four numeric thresholds (RAM pressure %, GPU temp °C, storage
   used %, battery floor %). All persisted in prefs (localStorage). Rules honour
   toggles + thresholds; disabled rules simply don't render.
3. **Focus session overlay.** `f` toggles a lightweight full-screen overlay
   (Esc closes): pick CPU/RAM/GPU, huge live value + bar, running session timer
   (pause/resume/close). Last metric persisted.
4. **Export brief to .txt.** Advisory view gets EXPORT BRIEF (.TXT) — Blob +
   `a[download]`, works from file://. Includes timestamp, source label and every
   active rule card. Exposed as `window.__aosExportBrief()`.
5. Anti-fake: every number is LIVE (bridge) or badged SNAPSHOT (fallback) or
   N/A. GPU driver has no live source → becomes N/A when live.

## Expected behaviour (demo)
- Bridge running → pill "LIVE · 3s", all overview/strip/adv numbers move with
  real payload every ~3 s; brief recomputes.
- Bridge absent → pill "SNAPSHOT", frozen reference dataset, everything still
  fully usable.
- Settings changes persist across reload; engine toggles/thresholds apply
  instantly to the brief.
- Self-test (window.__aosSelfTest) returns all T12 keys, passes with bridge on
  or off.

## Files touched
index.html, app.js, live-bridge.js, styles.css, README.md, team-notes.md.

## Round 4 · fix pass (builder wave A verification)
Decisions kept; verification found and fixed these defects:
1. **Critical init crash.** `tick()` calls `focusTick()` before the `focus`
   object is assigned (`var` hoisting → undefined), which threw and aborted the
   entire IIFE: no hooks (`__aosSelfTest` etc.), no render. Fixed with a null
   guard in `focusTick()`.
2. **Anti-fake: Network strip in live mode.** The S3 rows ("0 KB/s", "IDLE ·
   ETHERNET") were static snapshot numbers that stayed visible when the bridge
   was live. They are now N/A in live mode (no network fields in the bridge
   payload) and show the dataset values in snapshot mode.
3. **Anti-fake: CPU "CORE 0–15" aux** was a static number; it now renders the
   live core range (`0–cores-1`) when live, snapshot text otherwise.
4. **Bars never drew without rAF.** `body.ready` (which gates all bar widths)
   was only set inside `requestAnimationFrame`, which can be throttled/halted;
   now set synchronously in init, so bars always render. Settled via
   `settleBars` too.
5. **Self-test robustness.** `sort-toggle` asserted the exact snapshot process
   name and failed with live data — now source-agnostic (asserts the order
   flips). `focus-overlay` now clears focus before dispatching `f` (a focused
   radio made the handler treat it as typing).

Verified (file:// + live bridge present and absent): `window.__aosSelfTest()`
→ 12/12 interactions pass, `consoleClean`, `fontsLoaded`, `realDataPresent`,
`localStorageWorks`, `responsiveOK` (1280 & 480), `keyboardOK`, `helpExists`
all true; live branch shows LIVE pill, network/driver N/A, dynamic cores/freq,
live processes; snapshot branch shows SNAPSHOT pill with frozen dataset; focus
overlay opens via real `f` key and closes via Esc; brief export returns full
text (Blob+`a[download]`). Anti-fake DOM scan clean in both modes.

## Open questions for critic
- Bridge presence is intermittent on this host (up/down within seconds); the
  app handles both, but poll cadence (3 s) means the badge flips with a small
  lag after a bridge stop.
- `a[download]` export is browser-mediated; in headless verification the
  returned string is validated, not the actual file write.
- Network is intentionally N/A when live (not in bridge payload); if the
  bridge later exposes net traffic, hook it into the S3 strip.
