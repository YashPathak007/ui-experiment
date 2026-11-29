# PAIR-NOTES — Meridian (NEO CLEAN) · Round 5

**Version 4.2.0 — brief scheduling + digest history + processes live indicator**

## This round (Agent 1 scope)

1. **Morning-brief scheduling.** `Open Brief on launch`
   (Settings → Startup → `#briefOnLoad`, already persisted in prefs) now
   lands on the Advisory view *and the header shows the digest stamp*:
   `<div id="briefDigest">` renders `BRIEF · YYYY-MM-DD · GENERATED HH:MM`
   (stamped when the advisory view is opened / on brief-on-load).
2. **Digest history (localStorage key `meridian.briefs`, last 7).**
   - `recordBrief()` runs whenever the advisory view opens: stores
     `{date, at, source: live|snapshot, cards:[{id,sev,title}…]}`;
     same-day-identical digests are deduped.
   - History panel below the cards (`#histPanel` → `#histList`): each entry
     shows date, time, source chip, card count and titles. Click → re-renders
     the stored snapshot (`historyMode` in `renderAdv()`), with a
     `← BACK TO LIVE BRIEF` button; `CLEAR` empties the history. Panel text
     is honest: historical cards are stamped `BASIS · LIVE/SNAPSHOT` from the
     stored source.
3. **Live process-search indicator.** `#srcProcs` chip added to the
   Processes toolbar (`sortwrap`): pulsing dot + `LIVE · 3S` when the bridge
   is up (the existing `srcchip.live` breath animation + `markSource()`),
   `SNAPSHOT` otherwise. Included in the `honesty` chip check.

## Files touched
- `index.html` — `#srcProcs`, `#briefDigest`, `#histPanel`; help dialog lines;
  footer `v4.2`.
- `app.js` — history helpers (`histGet/histSet/stampBrief/recordBrief`),
  markSource override for `#srcProcs`, `showView` advisory hook, `renderAdv`
  history mode + digest stamp, `renderHistory`, `#histClear` binding, init
  wiring, self-test interactions 13 (`brief-history`) & 14 (`brief-restore`),
  export/self-test version `4.2.0`.
- `styles.css` — `.briefdigest`, `.histpanel/.histlist/.histitem/.h-*`
  (+ responsive + reduced-motion neutral).

## Agent 2 scope (merged alongside — no overlap)
Dismiss-all + persistent dismissed-cards history
(`advHist` / `#advHistCount` in Settings · Data → honesty, exports
`__aosDismissAllAdv`, `__aosAdvHistory`); README/version 4.2.0 updated.
**Please re-read files before editing — this folder is edited by two agents
and files changed under us mid-run (observed multiple times).**

## Verification (run before release)
- `node --check app.js` / `live-bridge.js` — pass.
- Browser: `__aosSelfTest()` → expect 15/15 interactions, `honesty` true
  (now includes `#srcProcs`), `consoleClean` (13 `brief-history`, 14
  `brief-restore`, 15 `advisory-dismiss-all`).
- Manual: toggle `Open Brief on launch` → reload → Advisory view + digest
  stamp; kill bridge → `#srcProcs` flips to SNAPSHOT; open a history entry →
  cards re-render from storage; `CLEAR` empties `meridian.briefs`.

## Known limits / decisions to review
- History snapshot stores titles/severity only (not bodies/actions) — enough
  to re-render the card titles, not the full text.
- `recordBrief` triggers on *opening* the advisory view (not every 4s poll) —
  keeps storage quiet; digest time = the moment the brief was viewed.
- `#srcProcs` label says `3S` (search freshness claim) while the bridge poll
  is 4s; chip is a status label, not a poll counter.

