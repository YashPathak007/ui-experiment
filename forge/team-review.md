# FORGE — Team Review (Agent 2 / Wave B)

Reviewed `assets/forge.js`, `assets/forge-selftest.js`, `index.html`, `README.md`,
`live-bridge.js` after Agent 1's Round-4 build (scenario parameterization, preset
export/import, trend threshold lines). No browser was used; verification was
`node --check` + static wiring audit (no-browser rule).

## Accepted claims
- Scenario parameterization (STEP DELAY / TARGET metric / THR OVERRIDE) is real,
  persisted under `STATE.scenarioParams`, applied at run time via `RUN.stepMs`
  and the transient `OVR` threshold overrides; reset + per-script last-run UI wired.
- Preset export/import (.JSON) validates shape (t/tog/m/v), merges valid slots,
  reports junk; import is guarded against bad JSON.
- Trend recorder now draws CPU/RAM threshold lines + alarm dots on samples that
  cross them; all values still come from live/snapshot telemetry.
- Selftest extended with checks 9 (scenario params) and 10 (preset import); it
  snapshots/restores `scenarioParams` too.

## Defects found & fixed
1. **`renderProfiles` referenced but never defined** — `VIEWS.setup()` threw
   `ReferenceError`, breaking the SETUP workspace and selftest steps 7+.
   Fixed: implemented `renderProfiles()` (renders the 3 scenario scripts + their
   current params + last-run verdict) and added matching CSS.
2. **Process filter used snapshot `T.procs`** in the input handler while the view
   renders live `curProcsAll()` — live-bridge mode filtered stale data. Fixed to
   `curProcsAll()` (both rows and count).
3. **CPU threshold override was a no-op** — `targetKey("cpu")` mapped to
   `cpuSpike`, but `CHECKS.cpu` used hardcoded 80/90. Fixed: `val()`/`level()`
   now honor `thrVal("cpuSpike")` (FAIL still ≥95%).
4. **Version mismatch** (forge.js 7.0 / selftest 5.0 / index REV 6.0). Unified
   everything to **5.1.0** per mandate: forge.js header + `VERSION`, selftest
   header + `VERSION`, index.html title + REV badge, README version line.
5. Missing CSS for `.profiles`/`.cmp` gallery + comparison cards — added.

## Feature added (review-clean)
- **Run-history export to `.txt`** — `exportHistory()` + `#histExport` button in
  the TESTS run-history pane (downloads `forge-history-<date>-<time>.txt`, last
  10 runs with verdict/score); exposed on `window.__aosApp`.

## Verification
- `node --check` passes on forge.js, forge-selftest.js, live-bridge.js.
- All `window.__aosApp` exports resolve to defined symbols.
- Version markers consistent at 5.1.0; no stale 5.0/6.0/7.0 left (except the
  generic shared `live-bridge.js` header comment, intentionally untouched).

## Open / remaining
- No browser runtime available in this wave; the T1–T12 CDP run (BASIC_TESTS)
  should re-run in the desktop harness to confirm interactions end-to-end.
- `cpuSpike` threshold is adjustable only via presets, not the SETUP steppers
  (step it shows in the trend line + scenario target overrides).
