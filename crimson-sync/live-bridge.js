/* live-bridge.js v8 — live host telemetry feeder for CRIMSON SYNC.
   Polls the host telemetry endpoint and hands every fresh payload to the
   console via window.__aosOnLive(payload) (page-owned render pipeline).
   On a failed/stale poll it signals window.__aosOnBridgeMiss() so the UI can
   flip its LIVE/SNP badges and fall back to the honest snapshot dataset.
   No DOM knowledge here — the page owns the selectors. */
(function () {
  'use strict';
  var ENDPOINT = 'http://127.0.0.1:8730/api/live';
  var POLL_MS = 3000;
  var TIMEOUT_MS = 1500;
  var missCount = 0;

  function deliver(payload, ok) {
    try {
      if (ok && window.__aosOnLive) {
        window.__aosOnLive(payload);
        missCount = 0;
      } else if (!ok && window.__aosOnBridgeMiss) {
        missCount++;
        window.__aosOnBridgeMiss(missCount);
      }
    } catch (e) { /* never break the host page */ }
  }

  function poll() {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () {
      try { ctrl && ctrl.abort(); } catch (e) {}
    }, TIMEOUT_MS);
    fetch(ENDPOINT, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { deliver(j, !!j); })
      .catch(function () { deliver(null, false); })
      .then(function () { clearTimeout(timer); });
  }

  setTimeout(poll, 1000);
  setInterval(poll, POLL_MS);
})();
