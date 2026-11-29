/* live-bridge.js v9 — polls the local telemetry bridge and hands every
   payload to the host page via window.__aosLiveApply(payload) (defined in
   app.js). If the hook is absent (foreign page), it falls back to minimal
   pinned-selector patches of the metric values. Missing bridge / any
   failure = liveFail() → the page reverts to its frozen snapshot,
   visibly badged SNAPSHOT (SNP). */
(function () {
  'use strict';
  var ENDPOINT = 'http://127.0.0.1:8730/api/live';
  var POLL_MS = 4000;
  var TIMEOUT_MS = 6000;
  var FIRST_DELAY_MS = 800;
  var inFlight = false;
  var CONFIG = { cpu: { sel: '#metric-cpu > div.m-value' }, ram: { sel: '#metric-ram > div.m-value' }, gpu: { sel: '#metric-gpu > div.m-value' } };

  var state = { ok: 0, fail: 0, lastOkAt: 0, lastError: null, lastCode: null, pollMs: POLL_MS, timeoutMs: TIMEOUT_MS, endpoint: ENDPOINT };
  if (typeof window !== 'undefined') window.__aosBridgePollState = state;

  function rewriteNumber(el, text) {
    /* replace the first number in innerHTML, preserving unit markup */
    var html = el.innerHTML;
    var m = html.match(/(\d+(?:\.\d+)?)/);
    if (m) el.innerHTML = html.replace(m[0], text);
  }
  function setText(metric, text) {
    var cfg = CONFIG[metric];
    if (!cfg) return;
    var els = document.querySelectorAll(cfg.sel);
    if (els && els.length) rewriteNumber(els[0], text);
  }
  function fmtPct(v) { return Math.round(v) + ''; }

  function apply(payload) {
    try {
      var hook = window.__aosLiveApply;
      if (typeof hook === 'function') { hook(payload); return; }
      if (payload.cpu && typeof payload.cpu.pct === 'number') setText('cpu', fmtPct(payload.cpu.pct));
      if (payload.mem && typeof payload.mem.pct === 'number') setText('ram', fmtPct(payload.mem.pct));
      if (payload.gpu && typeof payload.gpu.util === 'number') setText('gpu', fmtPct(payload.gpu.util));
    } catch (e) { /* never break the host page */ }
  }

  function fail() {
    try { if (typeof window.__aosLiveFail === 'function') window.__aosLiveFail(); } catch (e) {}
  }

  function poll() {
    if (inFlight) return;
    inFlight = true;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { try { ctrl && ctrl.abort(); } catch (e) {} }, TIMEOUT_MS);
    fetch(ENDPOINT, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j) { state.ok++; state.lastOkAt = Date.now(); state.lastError = null; state.lastCode = 200; apply(j); }
        else { state.fail++; state.lastError = 'HTTP non-ok'; state.lastCode = null; fail(); }
      })
      .catch(function (e) { state.fail++; state.lastError = String(e && e.message || e); state.lastCode = null; fail(); })
      .then(function () { clearTimeout(timer); inFlight = false; });
  }

  setTimeout(poll, FIRST_DELAY_MS);
  setInterval(poll, POLL_MS);
})();
