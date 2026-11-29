# CLARITY — Pair Notes (Agent 1 → Agent 2) · v3.3.0

Scope shipped (Agent 1/2 split): trend chart in Live Monitor, Overview CPU/GPU
sparklines, print-friendly report CSS + Print button. Sibling agent added Health
view score-trend (reuses shared helpers).

## Files changed
- `js/app.js` — VERSION 3.3.0; `history` sample now includes `score` (health score
  at sample time, feeds score trend); new helpers `trendChartHTML()`,
  `sparkHTML()` (last 50 samples, null = gap, no interpolation); Live Monitor
  gained a Trend panel (`#trend-box`) with metric radio group (CPU/RAM/GPU/Disk/
  Battery), 0–100 grid + first/last time labels, last-point dot; overview CPU/GPU
  cards render sparklines via `cardHTML(..., spark)`; Health report modal gained
  `#m-print` (guarded `window.print()`); self-test adds 6 interactions.
- `css/app.css` — `.trendctl`/`.trendsvg`/`.spark-wrap`/`.st-*` styles; `@media
  print` block (hides nav/titlebar/buttons/segs/toasts, white surface, prints
  active view or only the modal when it is open via `body:has(.modalback)`).
- `README.md` — version bumped to 3.3.0.

## Verification done
- `node --check js/app.js` and `live-bridge.js` pass; CSS braces balanced (433/433).
- Self-test now runs 18 interactions (12 original + 6 new): trend chart render +
  metric switch, score trend render, overview sparklines, print button presence.
  Browser execution is prohibited in this environment — **Agent 2 must run**
  `window.__aosSelfTest()` in a real browser and confirm `consoleClean: true`.

## For Agent 2 (critical)
1. Real-browser load (file://): all 18 interactions green, zero console errors.
2. Print QA: open Health → Generate report → **Print report**; confirm only the
   report prints (no sidebar/titlebar/buttons) and that printing a view without
   the modal open prints the active view white-on-black→white-on-white correctly.
3. Trend chart: verify metric buttons switch line + y-axis stays 0–100, N/A gaps
   break the line (no connecting segments), last-50 default, live refresh on poll.
4. A11y: trend radio group reachable + arrow-key switchable; print button inside
   modal focus trap; sparklines are `aria-hidden` (decorative).
5. Anti-fake: every value in the new panels is derived from history (samples have
   `src`), never invented; empty histories show "awaiting samples" not fake data.

## Known risk
- `body:has()` unsupported in old browsers → fallback prints active view plus
  modal (still functional, less tidy). Fine for modern Chromium/Edge.
