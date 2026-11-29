/* live-bridge.js v7 — pinned-selector live updater, one config per identity. */
(function () {
  'use strict';
  var ENDPOINT = 'http://127.0.0.1:8730/api/live';
  var POLL_MS = 3000;
  var TIMEOUT_MS = 1500;
  var CONFIG = {"batt": {"sel": "div.stage:nth-of-type(1) > header.top > div.m:nth-of-type(2) > span.chip:nth-of-type(1) > b"}};

  function updateToken(el, text) {
    var cur = el.textContent || '';
    var num = text.replace(/%/g, '').trim();
    if (/^\d+(?:\.\d+)?$/.test(cur.trim())) {
      el.textContent = num;
    } else if (/%/.test(cur)) {
      el.textContent = cur.replace(/(\d+(?:\.\d+)?)/, num);
    }
  }

  function setText(metric, text) {
    var cfg = CONFIG[metric];
    if (!cfg) return;
    var el = document.querySelector(cfg.sel);
    if (el) updateToken(el, text);
  }

  function fmtPct(v) { return Math.round(v) + '%'; }

  function apply(payload) {
    try {
      if (payload.cpu && typeof payload.cpu.pct === 'number') setText('cpu', fmtPct(payload.cpu.pct));
      if (payload.mem && typeof payload.mem.pct === 'number') setText('ram', fmtPct(payload.mem.pct));
      if (payload.gpu && typeof payload.gpu.tempC === 'number') setText('gpu', fmtPct(payload.gpu.util || 0));
      if (payload.disks && payload.disks.length) {
        var d = payload.disks[0];
        if (d && typeof d.pct === 'number') setText('disk', fmtPct(d.pct));
      }
      if (payload.battery && typeof payload.battery.pct === 'number') setText('batt', fmtPct(payload.battery.pct));
    } catch (e) { /* never break the host page */ }
  }

  function poll() {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { try { ctrl && ctrl.abort(); } catch (e) {} }, TIMEOUT_MS);
    fetch(ENDPOINT, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j) apply(j); })
      .catch(function () {})
      .then(function () { clearTimeout(timer); });
  }

  setTimeout(poll, 1000);
  setInterval(poll, POLL_MS);
})();
