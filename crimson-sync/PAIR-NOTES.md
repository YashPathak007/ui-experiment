# PAIR-NOTES — CRIMSON SYNC v3.2 (identity F) · Wave A + Wave B
(File maintained by Agent 1/2; Wave B notes appended at bottom)

Pair: **Hermes (Wave A builder)** — task: wire rules + diagnostics to the live bridge, mark snapshot basis, update README.

## What changed

1. **`live-bridge.js` v7 → v8 (rewritten)** — was a pinned-selector DOM poking (fragile, and it never fed the page's own engine). Now it is a pure feeder:
   - polls `http://127.0.0.1:8730/api/live` every 3 s (1.5 s timeout, AbortController);
   - delivers fresh payloads via `window.__aosOnLive(payload)`;
   - signals misses via `window.__aosOnBridgeMiss()`.
   - Zero selector knowledge — the page owns all rendering.

2. **`index.html` — page-side wiring (pre-existing hooks, previously dead)**
   - `window.__aosOnLive` now actually gets called by the bridge → `applyLiveUI()` + `updateBridgeUI()` + `evaluateRules()` + `renderRules()` (rule CURRENT readouts tick live).
   - `effectiveData()` already merged live fields with a snapshot fallback — that path now fires. Single source of truth for pills, cards, dial, rules, diagnostics, self-test.
   - `net.kbps` metric now reads `effectiveData().net.kb_s` (was hardcoded snapshot; bridge exposes interfaces without throughput, so it honestly falls back to 0 KB/s).
   - Dial center numeral now has `id="dialTemp"` (was un-addressable → never ticked; arcs already did).

3. **LIVE/SNP chips (basis marking)**
   - New chip on the Diagnostics view head (`diagSrcTag`) and on the Overview "TELEMETRY LINK" tile (`ovSrcTag`); Alert Rules already had `ruleSrcTag`. All three flip `LIVE`/`SNAPSHOT` with `updateBridgeUI()`.
   - Footer link state, EVAL line (`… · LIVE`/`… · SNAP`), rules hint, diagnostics hint all reflect the active basis.

4. **Diagnostics basis is persisted** — each run stores `diag.src` (`live`|`snap`); the hint shows "LAST RUN … · LIVE BASIS · 9 CHECKS"; timeline entries log `EVAL LIVE`/`EVAL SNAP`; toast reports the basis.

5. **README.md** rewritten for v3.1: live-vs-snapshot honesty section, badge map, wiring notes, updated feature/verification tables.

## Verified (real host bridge on 127.0.0.1:8730 — autodiscovered; the fake stub I wrote lost the port and was deleted)

- Load: zero console errors; all badges flip to LIVE within ~3 s; pills/cards/dial rows tick.
- Rule eval (live): real live RAM 90–95% tripped the default MEMORY PRESSURE ≥ 90 rule (snapshot 76% would not); a new rule `GPU TEMP <= 100` opened an incident with live value "GPU TEMP 66°C"; rule CURRENT readout shows the live value.
- Diagnostics (live): run recorded `src="live"`, hint "LIVE BASIS", timeline `EVAL LIVE · MEMORY PRESSURE=CRIT`.
- Fallback (simulated staleness, real bridge untouched): all four badges → SNAPSHOT; diagnostics run recorded `EVAL SNAP · MEMORY PRESSURE=WARN` (snapshot 76% band) — evidence the basis switch is real, not cosmetic.
- Recovery: next poll returns to LIVE; self-test `window.__aosSelfTest()` all true (consoleClean, fontsLoaded, realDataPresent, localStorageWorks, responsiveOK, keyboardOK, helpExists), version `3.1`.

## Known limitations / notes

- Bridge schema has no throughput numbers under `net` (it's an interface list), so NET stays honestly at snapshot 0 KB/s; a future bridge version could add `net.kbps`.
- 60 s rule re-fire window and 12 s payload freshness are unchanged; CPU/GPU values move on their own cadence.
- Test artifacts in browser localStorage were erased via the in-app reset before finishing.
- The pre-existing default sample incidents (SIM) remain unaffected; live rule fires add non-SIM incidents on top.

---

# Wave B (Agent 1) — v3.2: board / CSV export / muted-rule clarity

## What changed (all in index.html; live-bridge.js untouched)

1. **Incident BOARD sub-view** — Incidents head gained LIST/BOARD chips (`btnModeList`/`btnModeBoard`, `incMode`/`setIncMode`). `#incBoard` grid of `.bcard` cards:
   - severity accent `.bcard.sev-crit/warn/info::before`; status stamp `.stat` (OPEN/ACKED/RESOLVED/OVERDUE); tags SIM/PINNED/MUTED;
   - **SLA countdown** from ack timer (`slaRemainingMs` = `ackTimeoutMs() − (now − ackedAt)`), live 1s `tickSla()` on `[data-sla-id]` spans (PENDING open / CLEAR resolved / pulsing OVERDUE, re-render on flip);
   - quick actions on card: ACK/RE-ACK, RESOLVE, REOPEN, PIN/UNPIN, MUTE/UNMUTE (same handlers as list);
   - filters/search shared via extracted `filteredIncidents()`.
   - ⚠ Agent 2: `matchingIncidents()` from `_apply.js` was NOT applied — `_apply.js` targets the pre-edit file shape; rebase your tags filter on `filteredIncidents()` instead of re-running it.

2. **Timeline CSV export** — `⇩ CSV` (`btnExportCsv` → `exportTimelineCsv()`): downloads **current filtered** timeline (same `tlFilter`/`tlQuery`, last 250, newest-first) via Blob+object URL `crimson-sync-timeline-YYYY-MM-DD.csv`, headers `timestamp,kind,text` (ISO, RFC-4180 quoting); logs/tracks `export-timeline-csv`; palette command added. Clipboard EXPORT LOG unchanged.

3. **Muted-rule clarity** — disabled rules: `.rule.dim` → `.rule.muted` (opacity .5+grayscale) and tag `DISABLED` → **MUTED** (`.tag.mtag`).

## Verified (no browser — per strict rules)

- `node --check` on extracted inline `<script>` → exit 0; no duplicate ids; HTML parser clean.
- Self-test hook intact, version now `3.2`; `live-bridge.js` untouched.

## ⚠ Concurrency note

Overlapping writer (Agent 2 `_apply.js` side) rewrote `index.html` mid-wave: CRLF→LF and `\n` escapes → real newlines (broke script, ate `var url = URL.`). Repaired; file now LF-normalized, stable md5 6s. **One writer at a time; re-read before whole-file rewrites.** Retire `_apply.js`/`_inline_check.js`/`_mid.txt` scratch artifacts.

## Hand-off

- Rebase tags work on `filteredIncidents()`; your `ruleId` + `tags:[]` edits are preserved in file.
- Do final browser load (self-test + zero console errors) — Agent 1 was barred from browser tools.

---

# Wave C (Agent 2 finalizer) — v3.2.0: tags + dedupe fix + 3.2.0

## What changed
1. **Incident tag chips (new feature)** — per-incident `tags[]` (persisted; normalized on load for old saves, samples start `[]`). Add via `+ TAG` row in the list row's note area; remove via `×` on any chip (list AND board cards). Chips styled `.tag.itag`; included in full-text search (`filteredIncidents()` haystack). `addTag`/`removeTag` log + track + persist. Help page mentions tags.
2. **ruleId dedupe fix** — `addIncident()` now carries `o.ruleId` into the incident record, so rule-driven incidents dedupe against open/acked incidents of the same rule (was silently dropping ruleId — every 60 s cooldown re-fire could stack duplicate incidents).
3. **Syntax repair** — `exportTimeline()` clipboard export had a broken string literal (newline inside `lines.join("…")`); rejoined as `lines.join("\n")`. The earlier CSV `join` break (Agent 1 repaired) was re-verified.
4. **Version → 3.2.0** — `PRODUCT.version`, Help status line, README title/roadmap/feature table (tags, board, CSV moved from planned → shipped; Adds v3.2.0 changelog line; planned list trimmed).
5. **README.md updated** accordingly (features table + roadmap + verification).

## Verified (static only — no browser per rules)
- `node --check` inline `<script>` → OK; `live-bridge.js` → OK.
- No duplicate functions, no missing `el()` ids; all markers present (ruleId, tags migration, chips in list+board, 3.2.0).
- Files LF-normalized; scratch artifacts removed.
- Follow-up: browser load (self-test + consoleClean + tag round-trip) pending for human/Agent with browser access.
