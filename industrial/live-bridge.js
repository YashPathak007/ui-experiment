/* live-bridge.js v8 — live telemetry bridge client (aOS INDUSTRIAL)
   Polls http://127.0.0.1:8730/api/live (loopback only).
   If the host page exposes window.__aosBridgeFeed / __aosBridgeDown,
   this module delegates ALL rendering to the app and only feeds data;
   otherwise it updates [data-role] readouts directly (legacy fallback).
   Respects window.__aosBridgePause (set by the app's LIVE toggle).
   Missing bridge = silent fallback (app reverts to badged SNAPSHOT). */
(function () {
  'use strict';
  var ENDPOINT = 'http://127.0.0.1:8730/api/live';
  var POLL_MS = 3000;
  var TIMEOUT_MS = 1500;
  var delegated = typeof window.__aosBridgeFeed === 'function';

  function setRole(role, text) {
    var el = document.querySelector('[data-role="' + role + '"]');
    if (!el) return;
    var cur = el.textContent || '';
    var num = String(text).replace(/%/g, '').trim();
    if (/^\d+(?:\.\d+)?$/.test(cur.trim())) {
      el.textContent = num;
    } else {
      el.textContent = cur.replace(/(\d+(?:\.\d+)?)/, num);
    }
  }

  function applyLegacy(j) {
    try {
      if (j.cpu && typeof j.cpu.pct === 'number') setRole('cpu-read', Math.round(j.cpu.pct) + '%');
      if (j.mem && typeof j.mem.pct === 'number') setRole('mem-read', Math.round(j.mem.pct));
      if (j.gpu) {
        if (typeof j.gpu.util === 'number') setRole('gpu-load', j.gpu.util);
        if (typeof j.gpu.tempC === 'number') setRole('gpu-temp', j.gpu.tempC);
        if (typeof j.gpu.pwrW === 'number') setRole('gpu-pwr', j.gpu.pwrW);
        if (typeof j.gpu.vramUsedMB === 'number') setRole('gpu-vram', j.gpu.vramUsedMB);
      }
      if (j.disks && j.disks[0] && typeof j.disks[0].usedGB === 'number') setRole('disk-used', Math.round(j.disks[0].usedGB));
      if (j.battery && typeof j.battery.pct === 'number') setRole('batt-pct', j.battery.pct);
    } catch (e) { /* never break the host page */ }
  }

  function poll() {
    if (window.__aosBridgePause) return;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { try { ctrl && ctrl.abort(); } catch (e) {} }, TIMEOUT_MS);
    fetch(ENDPOINT, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j) {
          if (delegated) window.__aosBridgeFeed(j);
          else applyLegacy(j);
        } else {
          if (delegated) window.__aosBridgeDown();
        }
      })
      .catch(function () { if (delegated) window.__aosBridgeDown(); })
      .then(function () { clearTimeout(timer); });
  }

  window.__aosBridge = {
    pollNow: poll,
    endpoint: ENDPOINT,
    paused: function () { return !!window.__aosBridgePause; },
    delegated: delegated
  };

  setTimeout(poll, 800);
  setInterval(poll, POLL_MS);
})();
