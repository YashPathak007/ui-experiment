# TEAM NOTES — EMBER LIGHT v4.2.0 (Builder wave A, Round 4)

## Decisions

1. **Live bridge wiring (CPU / RAM / GPU / battery).**
   - `live-bridge.js` is now a thin poller: fetch `http://127.0.0.1:8730/api/live` every 3 s → hand payload to `window.__elApplyLive` (page-side hook).
   - The page owns mapping, rendering and honesty. Live payload fields override the snapshot (`eff()`); snapshot is the fallback. Missing/unavailable sensor → `N/A` (e.g. `battery: null` on a desktop).
   - Overview metric cards, topbar battery chip and the new Today snapshot card all refresh from live values when the bridge answers; provenance is explicit per element (LIVE badge vs SNAPSHOT badge, battery-chip dot, SYSTEM LIVE / SNAPSHOT MODE chip).
   - **Staleness:** no bridge payload for >15 s → honest fallback to the SNAPSHOT reading with a toast (values/badges revert). Never a stale value claiming to be live.
   - Storage remains snapshot-badged (out of this round's scope; disk data exists in the payload but is deliberately not wired — see open questions).
   - Wellness score factors now read effective (live-where-available) data, so the score stays consistent with what the cards show. Score is disclosed as a heuristic in Help.

2. **Today snapshot card (Overview).**
   - New panel `#tsCard` under the metric cards: at-a-glance live readings (CPU / memory / GPU / battery) with a timestamp (`#tsStamp`, stamped from the bridge payload ts) and a provenance line (`LIVE BRIDGE · POLLS EVERY 3S` vs `SNAPSHOT SOURCE · REFRESH RE-READS IT`).

3. **Focus streak (persisted).**
   - `el-streak-v4` in localStorage: `{current, best, lastDate}`.
   - Advances only on a completed focus session; consecutive-days semantics (yesterday → +1, same day → unchanged, gap → reset to 1; best kept).
   - Shown in the Focus view session-log header (`STREAK n D · BEST m`); wiped by Settings → Erase local data.
   - Pure `streakAdvance(prev, todayKey)` is unit-tested via the self-test.

4. **Care-task due dates + overdue.**
   - Each task gets an inline `<input type="date">`; the date persists on the task (`t.due`). Old tasks without dates are unaffected.
   - A task is OVERDUE when not done and `due < today` (local date): red chip + red left-edge highlight; Tasks summary counts overdue. Completed tasks never show overdue.

5. **Anti-fake compliance.**
   - Every telemetry number is either (a) live-updated by the bridge, (b) inside a SNAPSHOT-badged container (cards, today card, Help machine sheet header), or (c) N/A. Functional non-telemetry numbers (timer, streak, task counts, clock) are user/local UI and remain.
   - Regex scan of the rendered DOM (text-node level) confirms no unbadged static telemetry numbers.

## Expected behavior

- `file://` open, no bridge → snapshot values, SNAPSHOT badges, zero console errors.
- Bridge running → within ~1–4 s values/badges flip to LIVE; poll every 3 s; kill bridge → within ~15 s reverts to SNAPSHOT with toast.
- `window.__aosSelfTest()` returns `consoleClean`, `fontsLoaded`, `realDataPresent`, 12 interactions (view-switch, view-switch-care, accent-switch, animations-toggle, health-compute, task-add-filter-toggle-remove, focus-timer, snapshot-refresh, onboarding, **live-bridge**, **streak**, **due-overdue**), `localStorageWorks`, `responsiveOK` (1280 + 480), `keyboardOK`, `helpExists`, productName, version 4.0.0.

## What is demo

- Wellness score (transparent heuristic), snapshot refresh without bridge, storage snapshot mode. Bridge itself is real when present (loopback, tray agent).

## Open questions for the critic

- Should storage/disk join the live set next round (payload already carries it)? Scope kept it snapshot-badged this round.
- Streak semantics: calendar-day based (00:00 rollover) — acceptable, or should "day" be a rolling 24 h window?
- The cloud/remote browser cannot reach host loopback, so live end-to-end was verified via the real hook with a captured payload; on-host bridge test is recommended.
