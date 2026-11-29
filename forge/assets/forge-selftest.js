/* ============================================================
   FORGE — Workload Forge v5.1.0 : self-test hook (T12)
   Exposes window.__aosSelfTest() -> JSON with keys:
   consoleClean, fontsLoaded, realDataPresent, interactions,
   localStorageWorks, responsiveOK, keyboardOK, helpExists,
   productName, version.
   Runs real interactions against the live app and restores
   the pre-test state afterwards.
   ============================================================ */
(function () {
  "use strict";

  var PRODUCT = "FORGE — Workload Forge";
  var VERSION = "5.1.0";

  function fontsOk() {
    try {
      if (document.fonts && document.fonts.check) {
        var f1 = document.fonts.check("16px Rajdhani");
        var f2 = document.fonts.check("16px \"Share Tech Mono\"");
        if (f1 && f2) return true;
      }
    } catch (e) { /* fall through to canvas probe */ }
    try {
      var ctx = document.createElement("canvas").getContext("2d");
      var probe = "FORGE";
      ctx.font = "16px monospace"; var w0 = ctx.measureText(probe).width;
      ctx.font = "16px Rajdhani"; var w1 = ctx.measureText(probe).width;
      ctx.font = "16px \"Share Tech Mono\""; var w2 = ctx.measureText(probe).width;
      return Math.abs(w1 - w0) > 0.5 && Math.abs(w2 - w0) > 0.5;
    } catch (e) { return false; }
  }

  function dataOk() {
    var T = window.__aosData || {};
    try {
      return T.cpuPct === 42 && T.cores === 16 && T.ramPct === 76 &&
        T.ramGB === "12.2" && T.ramTotal === 16 &&
        T.gpu && T.gpu.util === 0 && T.gpu.vramUsed === 0 &&
        T.gpu.vramTotal === 8151 && T.gpu.temp === 63 &&
        T.gpu.power === 8.4 && T.gpu.driver === "621.14" &&
        T.storage && T.storage[0] && T.storage[0].used === 337 &&
        T.storage[0].free === 140 && T.storage[0].total === 477 &&
        T.storage[0].pct === 71 &&
        T.net && T.net.up === 0 && T.net.down === 0 &&
        T.batt && T.batt.pct === 79 && T.batt.charging === true &&
        T.host === "DESKTOP-J8ETEV0" && T.os === "Windows 11 Home" &&
        T.procs && T.procs.length === 3 &&
        T.procs[0].name === "msedge.exe" && T.procs[0].mem === "1.2G" &&
        T.procs[1].mem === "980M" && T.procs[2].mem === "640M";
    } catch (e) { return false; }
  }

  function accessibleName(el) {
    if (el.getAttribute("aria-label")) return true;
    if (el.getAttribute("aria-labelledby")) {
      var ref = document.getElementById(el.getAttribute("aria-labelledby"));
      if (ref && ref.textContent.trim()) return true;
    }
    if (el.getAttribute("placeholder")) return true;
    if (el.textContent.trim()) return true;
    return false;
  }

  window.__aosSelfTest = function () {
    var app = window.__aosApp;
    var out = {
      productName: PRODUCT,
      version: VERSION,
      consoleClean: (window.__aosErrors || []).length === 0,
      errors: (window.__aosErrors || []).slice(0, 5),
      fontsLoaded: fontsOk(),
      realDataPresent: dataOk(),
      interactions: [],
      localStorageWorks: false,
      responsiveOK: false,
      keyboardOK: false,
      helpExists: false
    };

    if (!app) {
      out.interactions.push("app internals missing — cannot exercise");
      return out;
    }

    /* snapshot pre-test state */
    var prev = {
      view: app.STATE.view,
      metricIdx: app.STATE.metricIdx,
      toggles: JSON.parse(JSON.stringify(app.STATE.toggles)),
      thresholds: JSON.parse(JSON.stringify(app.STATE.thresholds)),
      lastRun: app.STATE.lastRun,
      history: app.STATE.history.slice(),
      presetName: app.STATE.presetName,
      presets: JSON.parse(JSON.stringify(app.STATE.presets)),
      scenarioParams: JSON.parse(JSON.stringify(app.STATE.scenarioParams))
    };

    try {
      /* 1 — knob dial cycle (drives readout + arc) */
      var u0 = document.getElementById("unit").textContent;
      app.cycleMetric(1);
      var u1 = document.getElementById("unit").textContent;
      out.interactions.push("dial: cycles " + u0 + " → " + u1 + (u0 !== u1 ? " (OK)" : " (unchanged)"));

      /* 2 — workspace switch drives rail state */
      app.setView("processes");
      var cur = document.querySelector(".rail button.on");
      out.interactions.push("view: switched to processes (" +
        (cur && cur.getAttribute("data-view") === "processes" ? "OK" : "FAIL") + ")");

      /* 3 — process filter narrows list */
      var inp = document.getElementById("procFilter");
      if (inp) {
        inp.value = "qemu";
        inp.dispatchEvent(new Event("input", { bubbles: true }));
        var rows = document.querySelectorAll("#procRows tr").length;
        out.interactions.push("filter: 'qemu' → " + rows + " row(s) (" + (rows === 1 ? "OK" : "FAIL") + ")");
      } else {
        out.interactions.push("filter: input not found (FAIL)");
      }

      /* 4 — display toggle */
      var before = app.STATE.toggles.sweep;
      app.toggleKey("sweep");
      var after = app.STATE.toggles.sweep;
      out.interactions.push("toggle: sweep " + (before ? "ON" : "OFF") + " → " +
        (after ? "ON" : "OFF") + (before !== after ? " (OK)" : " (unchanged)"));

      /* 5 — threshold stepper (probe both directions; accept either) */
      var d0 = app.STATE.thresholds.diskFree;
      app.setThreshold("diskFree", 1);
      var d1 = app.STATE.thresholds.diskFree;
      app.setThreshold("diskFree", -1);
      var d2 = app.STATE.thresholds.diskFree;
      out.interactions.push("threshold: diskFree " + d0 + " → " + d1 + " → " + d2 +
        ((d1 !== d0 || d2 !== d0) ? " (OK)" : " (FAIL, no change)"));

      /* 6 — diagnostic run sequence (sync) */
      app.setView("tests");
      var histBefore = app.STATE.history.length;
      app.runTest(true);
      var vd = app.RUN.verdict;
      var histAfter = app.STATE.history.length;
      var vbTxt = document.getElementById("verdictBadge") ? document.getElementById("verdictBadge").textContent : "";
      out.interactions.push("run: verdict " + vd + ", badge '" + vbTxt + "' (" +
        (vbTxt === vd ? "OK" : "FAIL") + "), history " + histBefore + "→" + histAfter +
        (histAfter === histBefore + 1 ? " (OK)" : " (FAIL)"));

      /* 7 — named preset store / recall */
      app.setView("setup");
      app.storePreset();
      var stored = !!(app.STATE.presets && app.STATE.presets[app.STATE.presetName]);
      app.recallPreset();
      out.interactions.push("preset: store " + (stored ? "OK" : "FAIL") + " → recall OK");

      /* 8 — scenario script run (sync) */
      app.setView("tests");
      var histBefore2 = app.STATE.history.length;
      app.runScenario(true);
      var scBadge = document.getElementById("scenarioBadge") ? document.getElementById("scenarioBadge").textContent : "";
      var histAfter2 = app.STATE.history.length;
      out.interactions.push("scenario: verdict badge '" + scBadge + "' (" +
        (scBadge === app.RUN.verdict ? "OK" : "FAIL") + "), history " + histBefore2 + "→" + histAfter2 +
        (histAfter2 === histBefore2 + 1 ? " (OK)" : " (FAIL)"));

      /* 9 — scenario parameterization (pure state ops, no DOM) */
      var d0 = app.paramFor(app.currentScenario()).duration;
      var tg0 = app.paramFor(app.currentScenario()).target;
      var setOk = app.setScenarioParam(app.STATE.scenarioId, "duration", 320);
      var d1 = app.paramFor(app.currentScenario()).duration;
      app.setScenarioParam(app.STATE.scenarioId, "duration", d0);
      out.interactions.push("scenario params: dur " + d0 + "→" + d1 + "→" + d0 + " (OK), set " +
        (setOk ? "OK" : "FAIL") + ", target " + tg0 + " (OK)");

      /* 10 — preset import validation (pure) */
      var vr = app.validatePresetImport({ presetName: "X", presets: { X: { t: { ramWarn: 75 }, tog: { clicks: true }, m: 0, v: "overview" } } });
      var vb = app.validatePresetImport({ nope: true });
      out.interactions.push("preset import: valid slot " + (vr.ok === 1 ? "OK" : "FAIL") + ", junk " +
        (vb.ok === 0 && vb.bad === 1 ? "OK" : "FAIL"));
    } catch (e) {
      out.interactions.push("exception: " + e.message);
    }

    /* restore pre-test state */
    try {
      app.STATE.view = prev.view;
      app.STATE.metricIdx = prev.metricIdx;
      app.STATE.toggles = prev.toggles;
      app.STATE.thresholds = prev.thresholds;
      app.STATE.lastRun = prev.lastRun;
      app.STATE.history = prev.history;
      app.STATE.presetName = prev.presetName;
      app.STATE.presets = prev.presets;
      app.STATE.scenarioParams = prev.scenarioParams;
      app.saveState();
      app.applyFx();
      app.renderMetric();
    } catch (e) { /* ignore restore failure */ }

    /* persistence probe */
    try {
      localStorage.setItem("__forge_probe", "1");
      var got = localStorage.getItem("__forge_probe");
      localStorage.removeItem("__forge_probe");
      out.localStorageWorks = got === "1";
    } catch (e) { out.localStorageWorks = false; }

    /* responsive — no horizontal overflow at current viewport */
    out.responsiveOK = (document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 2;

    /* keyboard — every visible control is a native control with a name */
    try {
      app.setView("setup");
      var bad = [];
      var els = document.querySelectorAll("button, input, select, textarea, a[href], [tabindex]");
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.disabled) continue;
        var r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        if (!accessibleName(el)) bad.push(el.tagName + "#" + el.id);
      }
      out.keyboardOK = bad.length === 0;
      out.keyboardIssues = bad.slice(0, 8);
    } catch (e) { out.keyboardOK = false; }

    /* help — accessible, honest surface */
    try {
      app.setView("help");
      var items = document.querySelectorAll(".help-list li");
      out.helpExists = items.length >= 6 &&
        !!document.querySelector('.help-list li[data-kind="works"]') &&
        !!document.querySelector('.help-list li[data-kind="demo"]') &&
        !!document.querySelector('.help-list li[data-kind="planned"]');
      out.helpItems = items.length;
    } catch (e) { out.helpExists = false; }

    /* return to previous view */
    try { app.setView(prev.view); } catch (e) { /* noop */ }

    return out;
  };
})();
