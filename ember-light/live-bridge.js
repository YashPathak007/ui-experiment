/* live-bridge.js v8 — thin poller for EMBER LIGHT: fetch the loopback bridge
   and hand each payload to the page's apply hook (`window.__elApplyLive`).
   The page owns rendering, provenance badges and snapshot fallback. */
(function () {
  'use strict';
  var ENDPOINT = 'http://127.0.0.1:8730/api/live';
  var POLL_MS = 3000;
  var TIMEOUT_MS = 2000;

  function poll() {
    window.__elPollCount = (window.__elPollCount || 0) + 1;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { try { ctrl && ctrl.abort(); } catch (e) {} }, TIMEOUT_MS);
    fetch(ENDPOINT, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && window.__elApplyLive) window.__elApplyLive(j); })
      .catch(function () {})
      .then(function () { clearTimeout(timer); });
  }

  setTimeout(poll, 800);
  setInterval(poll, POLL_MS);

  /* export an immediate poll for the page's Refresh button (real pull) */
  window.__elPollNow = poll;
})();
