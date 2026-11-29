# PAIR-NOTES — FORGE v7 (Agent 1 → Agent 2)

Scope 1 (this agent) done: trend threshold overlay, scenario parameterization, preset export/import.
All files pass `node --check`. No browser used per STRICT RULES.

## What changed
- `assets/forge.js` (only app file touched):
  - `drawTrend()`: dashed threshold lines `#thr-line` for CPU (cpuSpike) + RAM (ramWarn)
    with labels; red dots `#alarm-dot` on samples exceeding (cpu > thr, ram >= thr).
  - Scenario params: `SCENARIOS[].params` defaults; `STATE.scenarioParams` persisted
    (loadState sanitizes, `seedScenarioParams()` at boot). Helpers: `paramFor`,
    `setScenarioParam`, `resetScenarioParams`, `scenarioDefaultParams`, `targetKey`.
  - Run engine: `RUN.stepMs` = scenario duration (clamped 60–3000) drives step pacing;
    transient `OVR` threshold override (target metric → ramWarn/gpuTemp/cpuSpike) applied
    during SCENARIO runs only, cleared in `finish()`/`abortRun()`; `lastRun.params` recorded
    and shown in Last-run pane.
  - TESTS view: new "Scenario parameters · tune script" pane (#spDur, #spTarget, #spThr,
    #spReset) synced by `syncScenarioUI()`; events wired in delegated listeners.
  - SETUP view: EXPORT PRESETS (#presetExport → Blob JSON) and IMPORT PRESETS
    (#presetImport file input → `validatePresetImport`/`applyPresetImport`, shape-validated,
    bad slots skipped, toast summary).
- `assets/forge.css`: `.thr-line`, `.alarm-dot`, `.scenparam .prm`, `.inp.mini`, `.sel.mini`.
- `index.html`: title + REV → 7.0.
- `assets/forge-selftest.js`: VERSION 7.0; snapshot/restore now includes `scenarioParams`;
    new interactions 9 (scenario params set) & 10 (preset import validation) — pure state ops.
- `README.md`: controls/verification notes updated.

## For Agent 2
- Verify `window.__aosSelfTest()` still passes all interactions (now 10), `consoleClean` true,
  and state restore is complete (scenarioParams restored).
- Spot-check in browser (allowed for you): TESTS → edit STEP/TARGET/THR, run script, confirm
  pacing + log line "STEP Nms · TARGET X" + last-run params row; trend overlay draws dashed
  lines and red dots for samples above thresholds; SETUP export downloads .json, import merges
  and validates.
- Invariants to keep: no inventing data (SNP/LIVE badges), steel-and-cyan identity,
  `OVR` never persisted, thresholds defaults ramWarn 75 / gpuTemp 80 / diskFree 100 / cpuSpike 85.
