/* ============================================================
   FORGE — OPS Console v5.1.0  (identity E)
   Instrument-control console: knob-driven metric selection,
   soft-key workspaces, annunciator, diagnostics run sequencer,
   reusable scenario scripts, trend recorder, report export,
   persisted setups.
   ============================================================ */
(function () {
  "use strict";

  /* ---- error capture (must be first) ---- */
  window.__aosErrors = window.__aosErrors || [];
  window.addEventListener("error", function (e) {
    var m = e.message || (e.target && (e.target.src || e.target.href)) || "script error";
    window.__aosErrors.push(String(m));
  });
  window.addEventListener("unhandledrejection", function (e) {
    window.__aosErrors.push("unhandledrejection: " + (e.reason && e.reason.message ? e.reason.message : e.reason));
  });

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var pad = function (n) { return String(n).padStart(2, "0"); };
  var esc = function (s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;");
  };

  var VERSION = "5.1.0";
  var PRODUCT = "FORGE — Workload Forge";

  /* ============================================================
     DATA — the ONLY numbers allowed (snapshot from dataset)
     ============================================================ */
  var T = {
    cpuPct: 42, cores: 16, freq: "~2.4 GHz",
    ramPct: 76, ramGB: "12.2", ramTotal: 16,
    gpu: { name: "NVIDIA GeForce RTX 5060 Laptop", util: 0, vramUsed: 0, vramTotal: 8151, temp: 63, power: 8.4, driver: "621.14" },
    storage: [{ vol: "C:", used: 337, free: 140, total: 477, pct: 71 }],
    net: { up: 0, down: 0, unit: "KB/s" },
    batt: { pct: 79, charging: true },
    upBase: 3 * 3600 + 4 * 60,
    host: "DESKTOP-J8ETEV0", os: "Windows 11 Home",
    procs: [
      { pid: "P01", name: "msedge.exe", mem: "1.2G", w: 100 },
      { pid: "P02", name: "qemu-system-x86_64.exe", mem: "980M", w: 82 },
      { pid: "P03", name: "electron.exe", mem: "640M", w: 53 }
    ]
  };
  window.__aosData = T;

  /* ============================================================
     LIVE DATA (bridge at http://127.0.0.1:8730/api/live)
     Missing bridge => silent fallback to snapshot, badged DEMO.
     ============================================================ */
  var LIVE = null;          // normalized live payload
  var LIVE_UP = 0;          // epoch ms of sys.uptimeS reference
  var LIVE_TS = 0;          // epoch ms of last successful bridge payload
  var SRC = "demo";         // "live" | "demo" (demo = honest snapshot mark)

  function fmtMem(mb) {
    if (typeof mb !== "number" || !isFinite(mb)) return "N/A";
    return mb >= 1024 ? (mb / 1024).toFixed(1) + "G" : Math.round(mb) + "M";
  }
  function fmtFreq(ghz) {
    if (typeof ghz !== "number" || !isFinite(ghz)) return "N/A";
    return "~" + ghz.toFixed(2) + " GHz";
  }
  function normalizeLive(p) {
    var o = { cpu: null, mem: null, gpu: null, disks: [], battery: null, sys: null, procs: [], ifaces: [] };
    try {
      if (p.cpu && typeof p.cpu.pct === "number") o.cpu = p.cpu;
      if (p.mem && typeof p.mem.pct === "number") o.mem = p.mem;
      if (p.gpu && typeof p.gpu.tempC === "number") {
        /* normalize bridge field names to the app's T.gpu shape */
        o.gpu = {
          name: p.gpu.name || T.gpu.name,
          util: typeof p.gpu.util === "number" ? p.gpu.util : 0,
          vramUsed: typeof p.gpu.vramUsedMB === "number" ? p.gpu.vramUsedMB : 0,
          vramTotal: typeof p.gpu.vramTotalMB === "number" ? p.gpu.vramTotalMB : T.gpu.vramTotal,
          temp: p.gpu.tempC,
          power: typeof p.gpu.pwrW === "number" ? p.gpu.pwrW : 0,
          driver: p.gpu.driver || T.gpu.driver
        };
      }
      if (Array.isArray(p.disks)) o.disks = p.disks.filter(function (d) { return d && typeof d.freeGB === "number"; });
      if (p.battery && typeof p.battery.pct === "number") o.battery = p.battery;
      if (p.sys && typeof p.sys.uptimeS === "number") {
        o.sys = p.sys;
        LIVE_UP = Date.now() - p.sys.uptimeS * 1000;
      }
      if (Array.isArray(p.procs)) o.procs = p.procs.filter(function (q) { return q && q.name && typeof q.memMB === "number"; });
      if (Array.isArray(p.net)) o.ifaces = p.net.filter(function (n) { return n && n.name; });
    } catch (e) { /* malformed payload — keep snapshot */ }
    return o;
  }

  /* current-values accessors: live when bridge present, else snapshot */
  function curCpu() { return (LIVE && LIVE.cpu) ? LIVE.cpu : { pct: T.cpuPct, cores: T.cores, freqGHz: null }; }
  function curMem() { return (LIVE && LIVE.mem) ? LIVE.mem : { pct: T.ramPct, usedGB: parseFloat(T.ramGB), totalGB: T.ramTotal }; }
  function curGpu() { return (LIVE && LIVE.gpu) ? LIVE.gpu : T.gpu; }
  function curDisk() { return (LIVE && LIVE.disks && LIVE.disks[0]) ? LIVE.disks[0] : T.storage[0]; }
  function curBatt() { return (LIVE && LIVE.battery) ? LIVE.battery : T.batt; }
  function curProcs() {
    if (LIVE && LIVE.procs && LIVE.procs.length) {
      var max = 1;
      LIVE.procs.forEach(function (p) { if (p.memMB > max) max = p.memMB; });
      return LIVE.procs.slice(0, 3).map(function (p, i) {
        return { pid: String(p.pid || ("P" + (i + 1))), name: p.name, mem: fmtMem(p.memMB), w: Math.max(6, Math.round(p.memMB / max * 100)) };
      });
    }
    return T.procs;
  }
  /* full live process list (top 8 from bridge) for the PROCESSES view */
  function curProcsAll() {
    if (LIVE && LIVE.procs && LIVE.procs.length) {
      var max = 1;
      LIVE.procs.forEach(function (p) { if (p.memMB > max) max = p.memMB; });
      return LIVE.procs.map(function (p, i) {
        return { pid: String(p.pid || ("P" + (i + 1))), name: p.name, mem: fmtMem(p.memMB), w: Math.max(6, Math.round(p.memMB / max * 100)) };
      });
    }
    return T.procs;
  }
  function curIfaces() { return (LIVE && LIVE.ifaces) ? LIVE.ifaces : []; }
  function curUp() {
    if (LIVE_UP) return (Date.now() - LIVE_UP) / 1000;
    return T.upBase + (upElapsed || 0);
  }

  /* ============================================================
     STATE + PERSISTENCE
     ============================================================ */
  var LS_KEY = "forge.v5.state";
  var DEFAULT_STATE = {
    view: "overview", metricIdx: 0, scenarioId: "std",
    filter: "",
    toggles: { clicks: true, clock24: true, sweep: true, alarmLed: true, evlog: true, record: false },
    thresholds: { ramWarn: 75, gpuTemp: 80, diskFree: 100, cpuSpike: 85 },
    presetName: "WORKSHOP",
    profile: null,
    lastRun: null,
    history: [],
    presets: {},
    scenarioRuns: {},
    scenarioParams: {},
    trend: []
  };
  var STATE = JSON.parse(JSON.stringify(DEFAULT_STATE));

  function lsAvailable() {
    try { localStorage.setItem("__probe", "1"); localStorage.removeItem("__probe"); return true; }
    catch (e) { return false; }
  }
  var HAS_LS = lsAvailable();

  function saveState() {
    if (!HAS_LS) return false;
    try { localStorage.setItem(LS_KEY, JSON.stringify(STATE)); return true; }
    catch (e) { return false; }
  }
  function loadState() {
    if (!HAS_LS) return;
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      var k, t, th;
      for (k in DEFAULT_STATE) if (saved[k] !== undefined) STATE[k] = saved[k];
      for (t in DEFAULT_STATE.toggles) if (saved.toggles && saved.toggles[t] !== undefined) STATE.toggles[t] = saved.toggles[t];
      for (th in DEFAULT_STATE.thresholds) if (saved.thresholds && saved.thresholds[th] !== undefined) STATE.thresholds[th] = saved.thresholds[th];
      if (Array.isArray(saved.history)) STATE.history = saved.history.slice(0, 10);
      if (Array.isArray(saved.trend)) STATE.trend = saved.trend.slice(0, 80);
      var ps = saved.presets;
      if (ps && typeof ps === "object") {
        var ok = {}, n, p;
        for (n in ps) {
          p = ps[n];
          if (p && typeof p === "object" && p.t && p.tog && typeof p.m === "number" && typeof p.v === "string") ok[n] = p;
        }
        if (Object.keys(ok).length) STATE.presets = ok;
      }
      var sr = saved.scenarioRuns;
      if (sr && typeof sr === "object") {
        var sok = {}, n2;
        for (n2 in sr) if (sr[n2] && sr[n2].verdict) sok[n2] = sr[n2];
        STATE.scenarioRuns = sok;
      }
      var sp = saved.scenarioParams;
      if (sp && typeof sp === "object") {
        var spok = {}, sid;
        for (sid in sp) if (sp[sid] && typeof sp[sid] === "object") spok[sid] = sp[sid];
        STATE.scenarioParams = spok;
      }
    } catch (e) { /* corrupted state -> defaults */ }
  }

  /* ============================================================
     METRIC SELECTOR (central knob) — values are live when bridge
     is present, else snapshot (badged DEMO).
     ============================================================ */
  var ORDER = ["cpu", "ram", "gpu"];
  var METRICS = {
    cpu:  { lbl: "CPU LOAD",   sub: function () { var c = curCpu(); return c.cores + " CORES · " + c.pct + "% OF BW"; },
            v: function () { return curCpu().pct; }, unit: "%" },
    ram:  { lbl: "MEMORY LOAD", sub: function () { var m = curMem(); return m.usedGB.toFixed(1) + " / " + m.totalGB + " GB"; },
            v: function () { return curMem().pct; }, unit: "%" },
    gpu:  { lbl: "GPU UTIL",   sub: function () { var g = curGpu(); return "RTX 5060 · " + g.temp + "°C · " + g.power + " W"; },
            v: function () { var g = curGpu(); return typeof g.util === "number" ? g.util : 0; }, unit: "%" }
  };
  var C = 779.1, CAUX = 263.9;
  var arcEl = $("#arc"), capEl = $("#capWrap"), unitEl = $("#unit"),
      lblEl = $("#lbl"), subEl = $("#sub"), auxArcEl = $("#auxArc");

  function renderMetric() {
    var m = METRICS[ORDER[STATE.metricIdx]];
    var v = m.v();
    if (arcEl) arcEl.style.strokeDashoffset = C * (1 - v / 100);
    if (capEl) capEl.setAttribute("transform", "rotate(" + (-90 + v * 3.6) + " 130 130)");
    if (unitEl) unitEl.textContent = Math.round(v) + m.unit;
    if (lblEl) lblEl.textContent = m.lbl;
    if (subEl) subEl.textContent = m.sub();
    var g = curGpu();
    var gv = typeof g.util === "number" ? g.util : 0;
    if (auxArcEl) auxArcEl.style.strokeDashoffset = CAUX * (1 - gv / 100);
    var auxMid = document.querySelector(".dial .aux .g .mid b");
    if (auxMid) auxMid.textContent = Math.round(gv) + "%";
    var af = $("#auxFreq"), av = $("#auxVram"), at = $("#auxTemp");
    var cc = curCpu();
    if (af) af.textContent = cc.freqGHz ? fmtFreq(cc.freqGHz) : "▼ IDLE";
    if (av) av.textContent = g.vramUsed + " / " + g.vramTotal + " MB";
    if (at) at.textContent = g.temp + "°C";
    var ds = $("#dialSrc");
    if (ds) { ds.textContent = SRC === "live" ? "LIVE" : "DEMO"; ds.className = "src " + SRC; }
  }

  function cycleMetric(dir) {
    var d = (dir === undefined || dir > 0) ? 1 : ORDER.length - 1;
    STATE.metricIdx = (STATE.metricIdx + d) % ORDER.length;
    renderMetric();
    blip();
    saveState();
  }

  /* ============================================================
     LIVE INGEST + DOM UPDATE (bridge polled by live-bridge.js)
     ============================================================ */
  function setBadge(id, live) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = live ? "LIVE" : "SNP";
    el.title = live ? "Live telemetry from OS bridge" : "Honest snapshot — bridge offline";
    el.className = "src " + (live ? "live" : "demo");
  }

  function updateRack() {
    var live = SRC === "live";
    setBadge("srcState", live);
    setBadge("dialSrc", live);
    setBadge("procSrc", live);
    setBadge("gpuSrc", live);
    setBadge("thermSrc", live);
    setBadge("coreSrc", live);

    /* header battery + uptime */
    var bt = $("#battTxt");
    if (bt) {
      var b = curBatt();
      bt.textContent = b.pct + "% " + (b.charging ? "⚡" : "▽");
    }
    var up = $("#up");
    if (up) up.textContent = fmtUp();

    /* processes rack */
    var procs = curProcs();
    for (var i = 0; i < 3; i++) {
      var p = procs[i] || { pid: "—", name: "N/A", mem: "N/A", w: 0 };
      var nm = document.getElementById("p-nm-" + i);
      var me = document.getElementById("p-mem-" + i);
      var pi = document.getElementById("p-pid-" + i);
      var ba = document.getElementById("p-bar-" + i);
      if (nm) nm.textContent = p.name;
      if (me) me.textContent = p.mem;
      if (pi) pi.textContent = p.pid;
      if (ba) ba.style.width = p.w + "%";
    }

    /* GPU rack quad + bar */
    var g = curGpu();
    var gq = {
      temp: $("#gq-temp"), pwr: $("#gq-pwr"), util: $("#gq-util"), vram: $("#gq-vram")
    };
    if (gq.temp) gq.temp.textContent = g.temp + "°C";
    if (gq.pwr) gq.pwr.textContent = g.power + " W";
    if (gq.util) gq.util.textContent = (typeof g.util === "number" ? g.util : 0) + "%";
    if (gq.vram) gq.vram.textContent = g.vramUsed + " / " + g.vramTotal;
    var gb = $("#gBarI");
    if (gb) gb.style.width = Math.min(100, Math.max(0, g.temp)) + "%";

    /* thermal watch tile */
    var th = {
      temp: $("#th-temp"), pwr: $("#th-pwr"), util: $("#th-util"), vrm: $("#th-vrm"), bar: $("#th-bar")
    };
    if (th.temp) th.temp.textContent = g.temp + "°C";
    if (th.pwr) th.pwr.textContent = g.power + " W";
    if (th.util) th.util.textContent = (typeof g.util === "number" ? g.util : 0) + "%";
    if (th.vrm) th.vrm.textContent = g.vramUsed + " / " + g.vramTotal;
    if (th.bar) th.bar.style.width = Math.min(100, Math.max(0, g.temp)) + "%";

    /* core map */
    var cc = curCpu();
    var lit = Math.max(1, Math.round(cc.cores * cc.pct / 100));
    var cores = $("#cores");
    if (cores) {
      var s = "";
      for (var k = 0; k < cc.cores; k++) s += '<span' + (k < lit ? ' class="on"' : "") + '></span>';
      cores.innerHTML = s;
    }
    var ct = $("#coreTag"), cr = $("#coreRow");
    if (ct) ct.textContent = cc.cores + " CORES";
    if (cr) cr.textContent = cc.pct + "% ACTIVE";
  }

  function procRender() {
    var q = STATE.filter.toLowerCase();
    var list = curProcs().filter(function (p) { return p.name.toLowerCase().indexOf(q) >= 0; });
    var rows = "";
    list.forEach(function (p) {
      rows += '<tr><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.pid) + '</td>' +
        '<td class="memcell"><b>' + esc(p.mem) + '</b></td>' +
        '<td class="memcell"><span class="pbar" style="width:56px;display:inline-block;vertical-align:middle"><i style="width:' + p.w + '%"></i></span></td></tr>';
    });
    if (!rows) rows = '<tr><td colspan="4" style="color:var(--dim)">NO MATCH — ' + esc(q) + '</td></tr>';
    var body = $("#procRows");
    if (body) body.innerHTML = rows;
    var cnt = $("#procCount");
    if (cnt) cnt.textContent = list.length + " / " + curProcs().length;
  }

  function legendSync() {
    var lg = { cpu: $("#lgCpu"), ram: $("#lgRam"), gpu: $("#lgGpu") };
    if (lg.cpu) lg.cpu.textContent = "▬ CPU " + Math.round(curCpu().pct) + "%";
    if (lg.ram) lg.ram.textContent = "▬ RAM " + Math.round(curMem().pct) + "%";
    if (lg.gpu) lg.gpu.textContent = "▬ GPU " + Math.round((typeof curGpu().util === "number" ? curGpu().util : 0)) + "%";
  }

  function ingestLive(payload) {
    if (!payload) return;
    LIVE = normalizeLive(payload);
    LIVE_TS = Date.now();
    SRC = "live";
    updateRack();
    renderMetric();
    var v = STATE.view;
    if (v === "overview" || v === "storage" || v === "tests") {
      setView(v);
    } else if (v === "processes") {
      procRender();
    } else if (v === "alarms") {
      evalAlarms(false);
    }
    if (v === "tests") { legendSync(); syncRecUI(); drawTrend(); }
    if (STATE.toggles.evlog) pushEvent("SYS", "BRIDGE LINK UP · LIVE TELEMETRY");
  }

  function markDemo() {
    if (SRC === "live") {
      pushEvent("SYS", "BRIDGE OFFLINE · FALLBACK TO SNAPSHOT (SNP)");
    }
    SRC = "demo";
    setBadge("srcState", false);
    setBadge("dialSrc", false);
    setBadge("procSrc", false);
    setBadge("gpuSrc", false);
    setBadge("thermSrc", false);
    setBadge("coreSrc", false);
    /* keep rack refreshed from last captured values / snapshot (honest SNP mark) */
    updateRack();
    renderMetric();
  }

  /* ============================================================
     AUDIO blip (click fx)
     ============================================================ */
  var actx = null;
  function blip() {
    if (!STATE.toggles.clicks) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = "square"; o.frequency.value = 880; g.gain.value = 0.035;
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + 0.05);
    } catch (e) { /* audio blocked — silent */ }
  }

  /* ============================================================
     KNOB DIAL STATICS (ticks + core map)
     ============================================================ */
  (function buildStatics() {
    var tk = $("#ticks"), s = "";
    for (var i = 0; i < 60; i++) {
      var a = i * 6, major = i % 5 === 0, r1 = major ? 104 : 110, r2 = major ? 114 : 112;
      var x1 = 130 + r1 * Math.cos(a * Math.PI / 180), y1 = 130 + r1 * Math.sin(a * Math.PI / 180);
      var x2 = 130 + r2 * Math.cos(a * Math.PI / 180), y2 = 130 + r2 * Math.sin(a * Math.PI / 180);
      s += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) +
           '" y2="' + y2.toFixed(1) + '" stroke="' + (major ? "rgba(160,225,255,.5)" : "rgba(84,200,245,.22)") +
           '" stroke-width="' + (major ? 2 : 1) + '"/>';
    }
    if (tk) tk.innerHTML = s;

    var cores = $("#cores"), c = "";
    var lit = { 0: 1, 2: 1, 4: 1, 6: 1, 8: 1, 11: 1, 13: 1 };
    for (var k = 0; k < 16; k++) c += '<span' + (lit[k] ? ' class="on"' : "") + '></span>';
    if (cores) cores.innerHTML = c;
  })();

  /* ============================================================
     WORKSPACES (soft-key views)
     ============================================================ */
  var VIEWS = {};

  function paneHead(title, live) {
    var src = '<span class="src ' + (live ? "live" : "demo") + '" title="' + (live ? "Live telemetry from OS bridge" : "Honest snapshot — bridge offline") + '">' + (live ? "LIVE" : "SNP") + '</span>';
    return '<div class="pane"><i class="glint"></i><h6><i></i>' + esc(title) + src + '</h6>';
  }

  function paneLive() { return SRC === "live"; }

  /* ---- OVERVIEW ---- */
  VIEWS.overview = function () {
    var m = curMem(), d = curDisk(), cc = curCpu(), b = curBatt(), g = curGpu();
    var live = paneLive();
    return paneHead("Memory", live && LIVE && LIVE.mem) +
      '<div class="v">' + m.usedGB.toFixed(1) + '<small> / ' + m.totalGB + ' GB</small></div>' +
      '<div class="bar"><i style="width:' + Math.round(m.pct) + '%"></i><div class="ticks"><b></b><b></b><b></b><b></b><b></b></div></div>' +
      '<div class="row" style="margin-top:10px"><span class="tag">LOAD</span><b>' + Math.round(m.pct) + '%</b></div>' +
      '</div>' +
      paneHead("Storage · " + d.letter + ":", live && LIVE && LIVE.disks.length) +
      '<div class="v">' + d.usedGB + '<small> GB used</small></div>' +
      '<div class="bar"><i style="width:' + Math.round(d.pct) + '%"></i><div class="ticks"><b></b><b></b><b></b><b></b><b></b></div></div>' +
      '<div class="row" style="margin-top:10px"><span class="tag">FREE</span><b>' + d.freeGB + ' GB</b></div>' +
      '<div class="row"><span class="tag">TOTAL</span><b>' + d.totalGB + ' GB</b></div>' +
      '<div class="row"><span class="tag">SMART</span><b>N/A</b></div>' +
      '</div>' +
      paneHead("System", live && LIVE) +
      '<div class="row"><span class="tag">CPU LOAD</span><b>' + Math.round(cc.pct) + '% · ' + cc.cores + ' CORES</b></div>' +
      '<div class="row"><span class="tag">CPU FREQ</span><b>' + (cc.freqGHz ? fmtFreq(cc.freqGHz) : T.freq) + '</b></div>' +
      '<div class="row"><span class="tag">HOST</span><b>' + (LIVE && LIVE.sys ? LIVE.sys.hostname : T.host) + '</b></div>' +
      '<div class="row"><span class="tag">UPTIME</span><b id="up2">' + fmtUp() + '</b></div>' +
      '<div class="row"><span class="tag">OS</span><b>' + (LIVE && LIVE.sys ? LIVE.sys.os : T.os) + '</b></div>' +
      '<div class="row"><span class="tag">GPU</span><b>RTX 5060 · ' + g.temp + '°C · ' + g.power + ' W</b></div>' +
      '<div class="row"><span class="tag">NET ↓ / ↑</span><b>' + (curIfaces().length ? curIfaces().length + ' IFACES UP (KB/s N/A)' : '0 / 0 KB/s') + '</b></div>' +
      '<div class="row"><span class="tag">BATTERY</span><b style="color:#ffe08a">' + b.pct + '% · ' + (b.charging ? 'CHARGING' : 'DISCHARGING') + '</b></div>' +
      '<div class="row"><span class="tag">DDR SPEED</span><b>N/A</b></div>' +
      '</div>';
  };

  /* ---- PROCESSES ---- */
  VIEWS.processes = function () {
    var q = STATE.filter.toLowerCase();
    var list = curProcsAll().filter(function (p) { return p.name.toLowerCase().indexOf(q) >= 0; });
    var rows = "";
    list.forEach(function (p) {
      rows += '<tr><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.pid) + '</td>' +
        '<td class="memcell"><b>' + esc(p.mem) + '</b></td>' +
        '<td class="memcell"><span class="pbar" style="width:56px;display:inline-block;vertical-align:middle"><i style="width:' + p.w + '%"></i></span></td></tr>';
    });
    if (!rows) rows = '<tr><td colspan="4" style="color:var(--dim)">NO MATCH — ' + esc(q) + '</td></tr>';
    return paneHead("Process explorer", paneLive() && LIVE && LIVE.procs.length) +
      '<div style="margin-top:10px"><input class="inp" id="procFilter" type="text" value="' + esc(STATE.filter) +
      '" placeholder="FILTER Ε.g. qemu" aria-label="Filter processes by name"></div>' +
      '<div class="row" style="margin-top:8px;padding:0 0 2px"><span class="tag">SHOWING</span><b id="procCount">' + list.length + ' / ' + curProcsAll().length + '</b></div>' +
      '<table class="tbl" id="procTable"><thead><tr><th>PROCESS</th><th>PID</th><th>MEM</th><th style="text-align:right">BAR</th></tr></thead>' +
      '<tbody id="procRows">' + rows + '</tbody></table>' +
      '<div class="row"><span class="tag">FULL PS TABLE</span><b>' + (paneLive() && LIVE && LIVE.procs.length ? "LIVE · top " + LIVE.procs.length : "N/A · dataset top 3") + '</b></div>' +
      '</div>';
  };

  /* ---- STORAGE ---- */
  VIEWS.storage = function () {
    var v = curDisk();
    var live = paneLive() && LIVE && LIVE.disks.length;
    return paneHead("Volume · " + v.letter + ":", live) +
      '<div class="v">' + v.usedGB + '<small> GB used of ' + v.totalGB + '</small></div>' +
      '<div class="bar"><i style="width:' + Math.round(v.pct) + '%"></i><div class="ticks"><b></b><b></b><b></b><b></b><b></b></div></div>' +
      '<div class="row" style="margin-top:10px"><span class="tag">USED</span><b>' + v.usedGB + ' GB · ' + Math.round(v.pct) + '%</b></div>' +
      '<div class="row"><span class="tag">FREE</span><b>' + v.freeGB + ' GB</b></div>' +
      '<div class="row"><span class="tag">TOTAL</span><b>' + v.totalGB + ' GB</b></div>' +
      '</div>' +
      paneHead("Other volumes", live) +
      '<div class="row"><span class="tag">VOLUMES</span><b>' + (LIVE && LIVE.disks.length > 1 ? LIVE.disks.slice(1).map(function (d) { return d.letter + " " + Math.round(d.pct) + "%"; }).join(" · ") : "N/A · not reported") + '</b></div>' +
      '<div class="row"><span class="tag">TRANSFER RATE</span><b>N/A</b></div>' +
      '<div class="row"><span class="tag">WEAR LEVEL</span><b>N/A</b></div>' +
      '</div>';
  };

  /* ============================================================
     CHECK REGISTRY + SCENARIO SCRIPTS
     ============================================================ */
  var OVR = {}; // transient scenario threshold override (never persisted)

  var CHECKS = {
    cpu: { name: "CPU LOAD", val: function () { return Math.round(curCpu().pct) + "% · thr " + thrVal("cpuSpike") + "%"; },
      level: function () { var p = curCpu().pct; return p >= 95 ? "FAIL" : (p > thrVal("cpuSpike") ? "WARN" : "PASS"); } },
    ram: { name: "RAM LOAD", val: function () { return Math.round(curMem().pct) + "% · thr " + thrVal("ramWarn") + "%"; },
      level: function () { var p = curMem().pct; return p >= 95 ? "FAIL" : (p >= thrVal("ramWarn") ? "WARN" : "PASS"); } },
    gpuTemp: { name: "GPU TEMP", val: function () { return curGpu().temp + "°C · thr " + thrVal("gpuTemp") + "°C"; },
      level: function () { var t = curGpu().temp; return t >= 95 ? "FAIL" : (t >= thrVal("gpuTemp") ? "WARN" : "PASS"); } },
    vram: { name: "VRAM BUDGET", val: function () { var g = curGpu(); return g.vramUsed + " / " + g.vramTotal + " MB"; },
      level: function () { var g = curGpu(); var p = g.vramUsed / g.vramTotal * 100; return p >= 90 ? "WARN" : "PASS"; } },
    disk: { name: "DISK FREE", val: function () { var d = curDisk(); return d.freeGB + " GB free · thr " + thrVal("diskFree") + " GB"; },
      level: function () { return curDisk().freeGB < thrVal("diskFree") ? "WARN" : "PASS"; } },
    batt: { name: "BATTERY CHARGE", val: function () { var b = curBatt(); return b.pct + "% · " + (b.charging ? "charging" : "not charging"); },
      level: function () { return curBatt().charging ? "PASS" : "WARN"; } },
    net: { name: "NET IDLE", val: function () { return curIfaces().length ? curIfaces().length + " ifaces up · KB/s N/A" : "0 / 0 KB/s"; },
      level: function () { return "PASS"; } },
    therm: { name: "THERMAL PWR", val: function () { return curGpu().power + " W · " + curGpu().temp + "°C"; },
      level: function () { return curGpu().power < 60 ? "PASS" : "WARN"; } }
  };

  function thrVal(k) { return (OVR[k] !== undefined && OVR[k] !== null) ? OVR[k] : STATE.thresholds[k]; }

  var SCENARIOS = [
    { id: "std", name: "STANDARD SURVEILLANCE", desc: "full 7-check suite · every subsystem", checks: ["cpu", "ram", "gpuTemp", "vram", "disk", "batt", "net"],
      params: { duration: 260, target: "cpu", threshold: null } },
    { id: "boot", name: "BOOT & POWER CHECK", desc: "charge, idle net, disk headroom, cpu", checks: ["batt", "net", "disk", "cpu"],
      params: { duration: 260, target: "cpu", threshold: null } },
    { id: "thermal", name: "THERMAL WATCH", desc: "gpu temp, thermal pwr, vram budget, ram, cpu", checks: ["gpuTemp", "therm", "vram", "ram", "cpu"],
      params: { duration: 260, target: "gpu", threshold: null } }
  ];

  function currentScenario() {
    for (var i = 0; i < SCENARIOS.length; i++) if (SCENARIOS[i].id === STATE.scenarioId) return SCENARIOS[i];
    return SCENARIOS[0];
  }

  /* ---- scenario parameterization (duration / target metric / threshold override) ---- */
  function clampNum(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function targetKey(t) { return { cpu: "cpuSpike", ram: "ramWarn", gpu: "gpuTemp" }[t] || null; }
  function scenarioDefaultParams(sc) {
    var p = sc.params || {};
    return { duration: (typeof p.duration === "number" ? p.duration : 260), target: p.target || "cpu", threshold: (p.threshold === undefined ? null : p.threshold) };
  }
  function paramFor(sc) {
    var o = (STATE.scenarioParams && STATE.scenarioParams[sc.id]) || {};
    var d = scenarioDefaultParams(sc);
    var p = {};
    p.duration = (typeof o.duration === "number" && isFinite(o.duration)) ? clampNum(Number(o.duration), 60, 3000) : d.duration;
    p.target = (ORDER.indexOf(o.target) >= 0) ? o.target : d.target;
    p.threshold = (o.threshold === null || o.threshold === undefined || o.threshold === "") ? null :
      (isFinite(Number(o.threshold)) ? Number(o.threshold) : null);
    return p;
  }
  function seedScenarioParams() {
    if (!STATE.scenarioParams || typeof STATE.scenarioParams !== "object") STATE.scenarioParams = {};
    SCENARIOS.forEach(function (sc) {
      if (!STATE.scenarioParams[sc.id]) STATE.scenarioParams[sc.id] = scenarioDefaultParams(sc);
    });
  }
  function resetScenarioParams(id) {
    var sc = null;
    SCENARIOS.forEach(function (x) { if (x.id === id) sc = x; });
    if (!sc) return false;
    STATE.scenarioParams[id] = scenarioDefaultParams(sc);
    saveState();
    return true;
  }
  function setScenarioParam(id, key, val) {
    var sc = null;
    SCENARIOS.forEach(function (x) { if (x.id === id) sc = x; });
    if (!sc) return false;
    var p = paramFor(sc);
    if (key === "duration") {
      var d = parseInt(val, 10);
      if (isFinite(d)) p.duration = clampNum(d, 60, 3000);
    } else if (key === "target") {
      if (ORDER.indexOf(val) >= 0) p.target = val;
    } else if (key === "threshold") {
      if (val === "" || val === null || val === undefined) p.threshold = null;
      else { var t = Number(val); p.threshold = isFinite(t) ? t : null; }
    } else { return false; }
    STATE.scenarioParams[id] = p;
    saveState();
    return true;
  }

  /* ---- scenario profile gallery (rendered in SETUP) ---- */
  function renderProfiles() {
    var s = "";
    SCENARIOS.forEach(function (sc) {
      var pf = paramFor(sc);
      var lr = STATE.scenarioRuns[sc.id];
      s += '<div class="pro">' +
        '<b>' + esc(sc.name) + '</b>' +
        '<span class="pro-desc">' + esc(sc.desc) + '</span>' +
        '<span class="pro-params">STEP ' + pf.duration + 'ms · TARGET ' + pf.target.toUpperCase() +
        (pf.threshold !== null ? ' · THR ' + pf.threshold : ' · GLOBAL THR') + '</span>' +
        '<span class="pro-last">LAST ' + (lr ? '<span class="badge ' + lr.verdict.toLowerCase() + '">' + lr.verdict + '</span>' : '<span class="badge run">—</span>') + '</span>' +
        '</div>';
    });
    return s;
  }

  /* ---- generalized run engine ---- */
  var RUN = { active: false, timer: null, i: 0, steps: [], results: [], verdict: "RUN", kind: "DIAG", name: "SEQUENCE" };

  function buildStepSet(checks) {
    return checks.map(function (c) {
      var d = CHECKS[c];
      return { id: c, name: d.name, val: d.val, level: d.level };
    });
  }

  function abortRun() {
    RUN.active = false;
    OVR = {};
    if (RUN.timer) { clearTimeout(RUN.timer); RUN.timer = null; }
  }

  function startRun(kind, name, checks, sync) {
    if (RUN.active) return;
    abortRun();
    RUN.active = true;
    RUN.i = 0;
    RUN.steps = buildStepSet(checks);
    RUN.results = [];
    RUN.verdict = "RUN";
    RUN.kind = kind;
    RUN.name = name;
    RUN.stepMs = 260;
    var sc = null;
    if (kind === "SCENARIO") {
      sc = currentScenario();
      var pf = paramFor(sc);
      RUN.stepMs = clampNum(pf.duration, 60, 3000);
      if (pf.threshold !== null) {
        var tk = targetKey(pf.target);
        if (tk) OVR[tk] = pf.threshold;
      }
    }
    var btn = $("#runTest"), fill = $("#tlFill"), pct = $("#tlPct"), list = $("#stepList"), log = $("#testLog");
    if (btn) btn.disabled = true;
    if (fill) fill.style.width = "0%";
    if (pct) pct.textContent = "0/" + RUN.steps.length;
    if (list) {
      var s = "";
      RUN.steps.forEach(function (st) {
        s += '<div class="step" data-id="' + st.id + '"><span class="no">' + st.id + '</span>' +
             '<span class="nm">' + esc(st.name) + '</span><span class="val">' + esc(st.val()) + '</span>' +
             '<span class="badge run" data-badge="RUN">RUN</span></div>';
      });
      list.innerHTML = s;
    }
    logLine(log, "RUN", kind + " " + name + " · " + RUN.steps.length + " CHECKS" +
      (kind === "SCENARIO" && sc ? " · STEP " + RUN.stepMs + "ms · TARGET " + paramFor(sc).target.toUpperCase() : ""));

    var advance = function () {
      if (!RUN.active) return;
      var st = RUN.steps[RUN.i];
      var lvl = st.level();
      RUN.results.push(lvl);
      RUN.i++;
      if (list) {
        var row = list.querySelector('[data-id="' + st.id + '"]');
        if (row) {
          var bg = row.querySelector("[data-badge]");
          if (bg) { bg.textContent = lvl; bg.className = "badge " + lvl.toLowerCase(); }
        }
      }
      if (fill) fill.style.width = Math.round(RUN.i / RUN.steps.length * 100) + "%";
      if (pct) pct.textContent = RUN.i + "/" + RUN.steps.length;
      logLine(log, st.id, st.name + " → " + lvl);
      if (RUN.i >= RUN.steps.length) { finish(); return; }
      if (!sync) RUN.timer = setTimeout(advance, RUN.stepMs);
    };
    var finish = function () {
      RUN.active = false;
      var mk = { PASS: 0, WARN: 0, FAIL: 0, RUN: 0 };
      RUN.results.forEach(function (r) { mk[r]++; });
      var verdict = mk.FAIL > 0 ? "FAIL" : (mk.WARN > 0 ? "WARN" : "PASS");
      RUN.verdict = verdict;
      var lrParams = null;
      if (kind === "SCENARIO" && sc) {
        var pf2 = paramFor(sc);
        lrParams = { duration: pf2.duration, target: pf2.target, threshold: pf2.threshold };
      }
      STATE.lastRun = { at: new Date().toISOString(), pass: mk.PASS, warn: mk.WARN, fail: mk.FAIL, verdict: verdict,
                        kind: kind, name: name, thresholds: JSON.parse(JSON.stringify(STATE.thresholds)), params: lrParams };
      OVR = {};
      if (kind === "SCENARIO") STATE.scenarioRuns[STATE.scenarioId] = { verdict: verdict, pass: mk.PASS, warn: mk.WARN, fail: mk.FAIL, at: STATE.lastRun.at };
      recordHistory(mk, verdict, kind, name);
      saveState();
      if (btn) btn.disabled = false;
      logLine(log, "END", "VERDICT " + verdict + " · PASS " + mk.PASS + " WARN " + mk.WARN + " FAIL " + mk.FAIL);
      var box = $("#lastRunBox");
      if (box) box.innerHTML = renderLastRun(true);
      var vb = $("#verdictBadge");
      if (vb) { vb.textContent = verdict; vb.className = "badge " + verdict.toLowerCase(); }
      syncScenarioUI();
    };
    if (sync) { while (RUN.active) advance(); }
    else { advance(); }
  }

  function runTest(sync) { startRun("DIAG", "SEQUENCE", ["cpu", "ram", "gpuTemp", "vram", "disk", "batt", "net"], sync); }
  function runScenario(sync) { var sc = currentScenario(); startRun("SCENARIO", sc.name, sc.checks, sync); }

  function renderLastRun(long) {
    var lr = STATE.lastRun;
    if (!lr) return '<div class="row"><span class="tag">NO RUN YET</span><b>—</b></div>';
    var when = new Date(lr.at);
    var d = pad(when.getHours()) + ":" + pad(when.getMinutes()) + " · " + pad(when.getDate()) + "/" + pad(when.getMonth() + 1);
    var s = '<div class="row"><span class="tag">VERDICT</span><span class="badge ' + lr.verdict.toLowerCase() + '">' + lr.verdict + '</span></div>' +
      '<div class="row"><span class="tag">SCRIPT</span><b>' + esc(lr.kind || "DIAG") + ' · ' + esc(lr.name || "SEQUENCE") + '</b></div>' +
      '<div class="row"><span class="tag">SCORE</span><b>' + lr.pass + ' PASS · ' + lr.warn + ' WARN · ' + lr.fail + ' FAIL</b></div>' +
      '<div class="row"><span class="tag">WHEN</span><b>' + d + '</b></div>';
    if (long) {
      s += '<div class="row"><span class="tag">THRESHOLDS USED</span><b>RAM ≥ ' + lr.thresholds.ramWarn +
        '% · GPU ≥ ' + lr.thresholds.gpuTemp + '°C · DISK ≥ ' + lr.thresholds.diskFree + ' GB</b></div>';
      if (lr.params) {
        s += '<div class="row"><span class="tag">SCENARIO PARAMS</span><b>STEP ' + lr.params.duration +
          'ms · TARGET ' + String(lr.params.target).toUpperCase() + ' · THR ' +
          (lr.params.threshold === null ? 'GLOBAL' : lr.params.threshold) + '</b></div>';
      }
    }
    return s;
  }

  function recordHistory(mk, verdict, kind, name) {
    STATE.history.unshift({ at: new Date().toISOString(), verdict: verdict, pass: mk.PASS, warn: mk.WARN, fail: mk.FAIL, kind: kind, name: name });
    if (STATE.history.length > 10) STATE.history.pop();
  }

  function renderHistory() {
    if (!STATE.history.length) return '<div class="row"><span class="tag">NO RUNS RECORDED</span><b>—</b></div>';
    var s = "";
    STATE.history.forEach(function (h) {
      var d = new Date(h.at);
      var t = pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
      s += '<div class="hist-row"><span class="t">' + t + '</span><span class="badge ' + h.verdict.toLowerCase() + '">' + h.verdict + '</span>' +
           '<span class="score">' + esc(h.kind || "DIAG") + ' · P ' + h.pass + ' · W ' + h.warn + ' · F ' + h.fail + '</span></div>';
    });
    return s;
  }

  function clearHistory() {
    STATE.history = [];
    saveState();
    var hl = $("#histList");
    if (hl) hl.innerHTML = renderHistory();
    var cb = $("#cmpBox");
    if (cb) cb.innerHTML = renderCompare();
    toast("RUN HISTORY CLEARED");
  }

  function exportHistory() {
    var L = [];
    var d = new Date();
    L.push("FORGE — RUN HISTORY EXPORT");
    L.push("GENERATED " + d.toISOString());
    L.push("RUNS " + STATE.history.length + " (last 10 kept)");
    L.push("");
    if (!STATE.history.length) L.push("no runs recorded");
    STATE.history.forEach(function (h, i) {
      L.push(String(i + 1) + ". " + h.at + " " + (h.kind || "DIAG") + " " + (h.name || "") +
        " → " + h.verdict + " (P " + h.pass + " W " + h.warn + " F " + h.fail + ")");
    });
    L.push("");
    L.push("END OF HISTORY EXPORT · FORGE v" + VERSION);
    var blob = new Blob([L.join("\n")], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "forge-history-" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
      "-" + pad(d.getHours()) + pad(d.getMinutes()) + ".txt";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 2000);
    toast("HISTORY EXPORTED · " + a.download);
  }

  /* ---- last-3 verdict comparison (side-by-side) ---- */
  function renderCompare() {
    var rows = STATE.history.slice(0, 3);
    var s = "";
    for (var i = 0; i < 3; i++) {
      var h = rows[i];
      if (!h) {
        s += '<div class="c empty"><span class="t">NO RUN</span><span class="badge run">—</span>' +
             '<span class="score">—</span></div>';
        continue;
      }
      var d = new Date(h.at);
      var t = pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
      s += '<div class="c"><span class="t">' + t + '</span>' +
           '<span class="badge ' + h.verdict.toLowerCase() + '">' + h.verdict + '</span>' +
           '<span class="scr">' + esc(h.kind || "DIAG") + ' · ' + esc(h.name || "SEQUENCE") + '</span>' +
           '<span class="score">P ' + h.pass + ' · W ' + h.warn + ' · F ' + h.fail + '</span></div>';
    }
    return s;
  }

  /* ---- trend recorder ---- */
  function sampleTrend() {
    if (!STATE.toggles.record) return;
    STATE.trend.push({ t: Date.now(), src: SRC, cpu: Math.round(curCpu().pct), ram: Math.round(curMem().pct), gpu: Math.round(typeof curGpu().util === "number" ? curGpu().util : 0) });
    if (STATE.trend.length > 80) STATE.trend.shift();
    drawTrend();
    saveState();
  }

  function drawTrend() {
    var svg = $("#trendSvg");
    if (!svg) return;
    var n = STATE.trend.length;
    var W = 480, H = 90, P = 6;
    if (!n) {
      svg.innerHTML = '<text x="10" y="50" fill="rgba(95,134,166,.8)" font-size="9" font-family="Share Tech Mono,monospace">NO SAMPLES — ARM REC ORDER</text>';
      return;
    }
    function yOf(v) { return H - P - (v / 100) * (H - 2 * P); }
    function line(key, color) {
      var pts = "", last = "";
      for (var i = 0; i < n; i++) {
        var x = (n === 1 ? W / 2 : i / (n - 1) * W);
        var y = yOf(STATE.trend[i][key]);
        pts += (i ? " " : "") + x.toFixed(1) + "," + y.toFixed(1);
        last = x.toFixed(1) + "," + y.toFixed(1);
      }
      return '<polyline points="' + pts + '" fill="none" stroke="' + color + '" stroke-width="1.6" opacity="0.9"/>' +
             '<circle cx="' + last.split(",")[0] + '" cy="' + last.split(",")[1] + '" r="2.6" fill="' + color + '"/>';
    }
    function thrLine(thr, color, lbl) {
      var y = yOf(thr);
      if (y < P || y > H - P) return "";
      var ly = (y < 16) ? y + 8 : y - 3;
      return '<line class="thr-line" x1="' + P + '" y1="' + y.toFixed(1) + '" x2="' + (W - P) +
        '" y2="' + y.toFixed(1) + '" stroke="' + color + '" stroke-width="1" opacity="0.55"/>' +
        '<text x="' + (W - 6) + '" y="' + ly.toFixed(1) + '" text-anchor="end" fill="' + color +
        '" font-size="7" opacity="0.85" font-family="Share Tech Mono,monospace">' + esc(lbl) + '</text>';
    }
    function dot(x, y) {
      return '<circle class="alarm-dot" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="2.4"/>';
    }
    var s = line("cpu", "#54c8f5") + line("ram", "#8fb4d2") + line("gpu", "#ffb454");
    var thrCpu = STATE.thresholds.cpuSpike, thrRam = STATE.thresholds.ramWarn;
    s += thrLine(thrCpu, "#54c8f5", "CPU ≥ " + thrCpu + "%");
    s += thrLine(thrRam, "#8fb4d2", "RAM ≥ " + thrRam + "%");
    var dots = "";
    for (var i2 = 0; i2 < n; i2++) {
      var smp = STATE.trend[i2];
      var x = (n === 1 ? W / 2 : i2 / (n - 1) * W);
      if (smp.cpu > thrCpu) dots += dot(x, yOf(smp.cpu));
      if (smp.ram >= thrRam) dots += dot(x, yOf(smp.ram));
    }
    s += dots;
    svg.innerHTML = s;
  }

  function syncScenarioUI() {
    var sc = currentScenario();
    var sel = $("#scenarioSel");
    if (sel) {
      var s = "";
      SCENARIOS.forEach(function (x) {
        s += '<option value="' + x.id + '"' + (x.id === sc.id ? " selected" : "") + '>' + esc(x.name) + '</option>';
      });
      sel.innerHTML = s;
    }
    var desc = $("#scenarioDesc");
    var pf = paramFor(sc);
    if (desc) desc.textContent = sc.desc + " · " + sc.checks.length + " CHECKS · STEP " + sc.checks.map(function (c) { return c.toUpperCase(); }).join(" / ") +
      " · STEP " + pf.duration + "ms · TARGET " + pf.target.toUpperCase() + (pf.threshold !== null ? " · THR " + pf.threshold : "");
    var dur = $("#spDur");
    if (dur) dur.value = pf.duration;
    var tg = $("#spTarget");
    if (tg) tg.value = pf.target;
    var th = $("#spThr");
    if (th) th.value = (pf.threshold === null ? "" : pf.threshold);
    var lr = STATE.scenarioRuns[sc.id];
    var bg = $("#scenarioBadge");
    if (bg) { bg.textContent = lr ? lr.verdict : "—"; bg.className = "badge " + (lr ? lr.verdict.toLowerCase() : "run"); }
    legendSync();
  }

  function syncRecUI() {
    var b = $("#recToggle"), c = $("#recCount");
    var on = !!STATE.toggles.record;
    if (b) { b.textContent = on ? "REC ON" : "REC OFF"; b.className = "recbtn" + (on ? " on" : ""); b.setAttribute("aria-pressed", String(on)); }
    if (c) c.textContent = STATE.trend.length + " smp";
    var ts = $("#trendSrc");
    if (ts) { ts.textContent = SRC === "live" ? "LIVE" : "SNP"; ts.className = "src " + (SRC === "live" ? "live" : "demo"); ts.title = SRC === "live" ? "Samples being taken from live bridge" : "Samples from honest snapshot (bridge offline)"; }
  }

  /* ---- report export ---- */
  function exportReport() {
    var L = [];
    var d = new Date();
    L.push("FORGE — WORKLOAD FORGE · TEXT REPORT");
    L.push("GENERATED " + d.toISOString());
    L.push("DEVICE " + (LIVE && LIVE.sys ? LIVE.sys.hostname : T.host) + " · " + (LIVE && LIVE.sys ? LIVE.sys.os : T.os));
    L.push("SRC " + (SRC === "live" ? "LIVE BRIDGE http://127.0.0.1:8730/api/live · last poll " + new Date(LIVE_TS).toISOString() : "HONEST SNAPSHOT (SNP) — bridge offline"));
    if (STATE.profile) L.push("PROFILE " + STATE.profile.toUpperCase());
    L.push("UPTIME " + fmtUp() + " · BATTERY " + curBatt().pct + "% " + (curBatt().charging ? "CHARGING" : "DISCHARGING"));
    L.push("");
    L.push("== CURRENT TELEMETRY (" + (SRC === "live" ? "LIVE" : "SNP SNAPSHOT") + ") ==");
    var cc = curCpu(), mm = curMem(), gg = curGpu(), dd = curDisk();
    L.push("CPU " + Math.round(cc.pct) + "% · " + cc.cores + " CORES · " + (cc.freqGHz ? fmtFreq(cc.freqGHz) : T.freq));
    L.push("RAM " + Math.round(mm.pct) + "% · " + mm.usedGB.toFixed(1) + " / " + mm.totalGB + " GB");
    L.push("GPU " + T.gpu.name);
    L.push("  UTIL " + gg.util + "% · VRAM " + gg.vramUsed + " / " + gg.vramTotal + " MB");
    L.push("  TEMP " + gg.temp + "°C · PWR " + gg.power + " W · DRIVER " + T.gpu.driver);
    L.push("STORAGE " + dd.letter + ": " + dd.usedGB + " GB used / " + dd.freeGB + " GB free / " + dd.totalGB + " GB total");
    L.push("NET " + (curIfaces().length ? curIfaces().length + " IFACES UP · KB/s N/A" : "0 / 0 KB/s"));
    L.push("TOP PROCESSES " + curProcsAll().map(function (p) { return p.name + " " + p.mem; }).join(" · "));
    L.push("");
    L.push("== THRESHOLDS ==");
    L.push("RAM WARN ≥ " + STATE.thresholds.ramWarn + "% · GPU TEMP WARN ≥ " + STATE.thresholds.gpuTemp + "°C · DISK FREE WARN ≤ " + STATE.thresholds.diskFree + " GB");
    L.push("");
    L.push("== LAST RUN ==");
    if (STATE.lastRun) L.push((STATE.lastRun.kind || "DIAG") + " " + (STATE.lastRun.name || "SEQUENCE") + " → " + STATE.lastRun.verdict +
      " (P " + STATE.lastRun.pass + " W " + STATE.lastRun.warn + " F " + STATE.lastRun.fail + ") at " + STATE.lastRun.at);
    else L.push("none recorded");
    L.push("");
    L.push("== RUN HISTORY (" + STATE.history.length + ") ==");
    STATE.history.forEach(function (h) { L.push(h.at + " " + (h.kind || "DIAG") + " " + (h.name || "") + " → " + h.verdict); });
    L.push("");
    L.push("== TREND RECORDER (" + STATE.trend.length + " SAMPLES) ==");
    var mixedSrc = STATE.trend.some(function (s) { return s.src !== SRC; });
    STATE.trend.forEach(function (s) { L.push(new Date(s.t).toISOString() + " CPU " + s.cpu + "% RAM " + s.ram + "% GPU " + s.gpu + "%" + (mixedSrc ? " [" + (s.src === "live" ? "LIVE" : "SNP") + "]" : "")); });
    L.push("");
    L.push("END OF REPORT · FORGE v" + VERSION);
    var blob = new Blob([L.join("\n")], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "forge-report-" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) + ".txt";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 2000);
    toast("REPORT EXPORTED · " + a.download);
  }

  /* ---- TESTS VIEW ---- */
  VIEWS.tests = function () {
    var sc = currentScenario();
    var lr = STATE.scenarioRuns[sc.id];
    var live = paneLive();
    return paneHead("Scenario scripts · runnable sequences", live) +
      '<div class="scenbar"><select class="sel" id="scenarioSel" aria-label="Select scenario script">' +
      SCENARIOS.map(function (x) { return '<option value="' + x.id + '"' + (x.id === sc.id ? " selected" : "") + '>' + esc(x.name) + '</option>'; }).join("") +
      '</select><button class="btn primary" id="runScenario" type="button">▶ RUN SCRIPT</button></div>' +
      '<div class="scen-desc" id="scenarioDesc"></div>' +
      '<div class="row" style="margin-top:6px"><span class="tag">LAST RUN</span><span class="badge ' + (lr ? lr.verdict.toLowerCase() : "run") + '" id="scenarioBadge">' + (lr ? lr.verdict : "—") + '</span></div>' +
      '</div>' +
      paneHead("Scenario parameters · tune script", live) +
      '<div class="scenparam" id="scenParamBox">' +
      '<div class="row"><span class="tag">STEP DELAY</span><span class="prm"><input class="inp mini" id="spDur" type="number" min="60" max="3000" step="10" value="260" aria-label="Step delay in milliseconds per check"></span></div>' +
      '<div class="row"><span class="tag">TARGET METRIC</span><span class="prm"><select class="sel mini" id="spTarget" aria-label="Target metric for this scenario">' +
      ORDER.map(function (o) { return '<option value="' + o + '">' + o.toUpperCase() + '</option>'; }).join("") +
      '</select></span></div>' +
      '<div class="row"><span class="tag">THR OVERRIDE</span><span class="prm"><input class="inp mini" id="spThr" type="number" min="0" max="999" step="1" placeholder="USE GLOBAL" aria-label="Threshold override — leave blank to use the global threshold"></span></div>' +
      '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn sm" id="spReset" type="button">RESET DEFAULTS</button>' +
      '<span class="badge info" id="spStatus">ACTIVE SCRIPT PARAMS</span></div>' +
      '</div></div>' +
      paneHead("Diagnostics · run sequencer", live) +
      '<div class="row" style="margin-top:6px"><span class="tag">VERDICT</span><span class="badge run" id="verdictBadge">—</span></div>' +
      '<div class="tl"><i id="tlFill"></i><b id="tlPct">0/7</b></div>' +
      '<div style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap">' +
      '<button class="btn primary" id="runTest" type="button">▶ RUN SEQUENCE</button>' +
      '<button class="btn sm" id="runReset" type="button">RESET VIEW</button></div>' +
      '</div>' +
      paneHead("Step sequence", live) + '<div class="steps" id="stepList"></div></div>' +
      paneHead("Run log", live) + '<div class="log" id="testLog"></div></div>' +
      paneHead("Trend recorder · live samples", live) +
      '<div class="trend"><div class="tgrid"><i style="top:0%"></i><i style="top:33%"></i><i style="top:66%"></i><i style="top:100%"></i></div>' +
      '<svg id="trendSvg" viewBox="0 0 480 90" preserveAspectRatio="none" aria-hidden="true"></svg>' +
      '<div class="legend"><b class="lg-cpu" id="lgCpu">▬ CPU 42%</b><b class="lg-ram" id="lgRam">▬ RAM 76%</b><b class="lg-gpu" id="lgGpu">▬ GPU 0%</b>' +
      '<button class="recbtn" id="recToggle" type="button" data-rec="1" aria-pressed="false">REC OFF</button>' +
      '<span id="recCount" style="margin-left:auto">0 smp</span>' +
      '<span class="src demo" id="trendSrc" title="Samples from honest snapshot (bridge offline)">SNP</span></div></div></div>' +
      paneHead("Run comparison · last 3 verdicts", false) +
      '<div class="cmp" id="cmpBox">' + renderCompare() + '</div></div>' +
      paneHead("Report export", false) +
      '<div style="margin-top:8px"><button class="btn" id="exportBtn" type="button">⇩ EXPORT TEXT REPORT</button></div></div>' +
      paneHead("Last run", live) + '<div id="lastRunBox">' + renderLastRun(true) + '</div></div>' +
      paneHead("Run history · last 10", false) + '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" id="histClear" type="button">CLEAR HISTORY</button>' +
      '<button class="btn sm" id="histExport" type="button">⇩ EXPORT HISTORY (.TXT)</button></div>' +
      '<div class="hist" id="histList">' + renderHistory() + '</div></div>';
  };

  /* ---- ALARMS (annunciator) ---- */
  var ALARMS = [
    { id: "ram", name: "RAM LOAD", adj: true,
      desc: function () { var m = curMem(); return "USED " + Math.round(m.pct) + "% · THR " + STATE.thresholds.ramWarn + "%"; },
      level: function () { var p = curMem().pct; return p >= 95 ? "FAIL" : (p >= STATE.thresholds.ramWarn ? "WARN" : "OK"); } },
    { id: "gpu", name: "GPU HOT", adj: true,
      desc: function () { var g = curGpu(); return g.temp + "°C · THR " + STATE.thresholds.gpuTemp + "°C"; },
      level: function () { var t = curGpu().temp; return t >= 95 ? "FAIL" : (t >= STATE.thresholds.gpuTemp ? "WARN" : "OK"); } },
    { id: "disk", name: "DISK FREE", adj: true,
      desc: function () { var d = curDisk(); return d.freeGB + " GB FREE · THR " + STATE.thresholds.diskFree + " GB"; },
      level: function () { return curDisk().freeGB < STATE.thresholds.diskFree ? "WARN" : "OK"; } },
    { id: "net", name: "NET IDLE", adj: false,
      desc: function () { return curIfaces().length ? curIfaces().length + " IFACES UP · KB/s N/A" : "0 / 0 KB/s"; },
      level: function () { return "OK"; } },
    { id: "bat", name: "CHARGE", adj: false,
      desc: function () { var b = curBatt(); return b.pct + "% · " + (b.charging ? "CHARGING" : "DISCHARGING"); },
      level: function () { return curBatt().charging ? "INFO" : "WARN"; } }
  ];
  var ARM = { ram: true, gpu: true, disk: false, net: true, bat: true };
  var ACK = { all: true, dirty: false };
  var prevLevels = {};
  var EVENTS = [];

  function renderEventLog() {
    var box = $("#eventLog");
    if (!box) return;
    var h = "";
    EVENTS.forEach(function (e) {
      var cls = e.k === "WARN" ? "warn" : (e.k === "FAIL" ? "fail" : (e.k === "INFO" ? "run" : "ok"));
      h += '<div><span class="t">' + e.t + '</span><span class="k">' + e.k + '</span><span class="' + cls + '">' + esc(e.s) + '</span></div>';
    });
    box.innerHTML = h;
  }

  function pushEvent(kind, text) {
    var d = new Date();
    EVENTS.unshift({ t: pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()), k: kind, s: text });
    if (EVENTS.length > 30) EVENTS.pop();
    var box = $("#eventLog");
    if (box) {
      var h = "";
      EVENTS.forEach(function (e) {
        var cls = e.k === "WARN" ? "warn" : (e.k === "FAIL" ? "fail" : (e.k === "INFO" ? "run" : "ok"));
        h += '<div><span class="t">' + e.t + '</span><span class="k">' + e.k + '</span><span class="' + cls + '">' + esc(e.s) + '</span></div>';
      });
      box.innerHTML = h;
    }
  }

  function evalAlarms(silent) {
    var any = 0;
    var s = "";
    ALARMS.forEach(function (a) {
      var lvl = a.level();
      if (!ARM[a.id]) lvl = "OK";
      if (lvl === "WARN" || lvl === "FAIL") any++;
      if (!silent && ARM[a.id] && prevLevels[a.id] !== undefined && prevLevels[a.id] !== lvl && (lvl === "WARN" || lvl === "FAIL")) {
        ACK.all = false; ACK.dirty = true;
        pushEvent(a.id.toUpperCase(), a.name + " → " + lvl + " (" + a.desc() + ")");
        toast("ALARM " + a.id.toUpperCase() + " → " + lvl);
      }
      prevLevels[a.id] = lvl;
      var row = document.querySelector('.alarm[data-id="' + a.id + '"]');
      if (row) {
        var dot = row.querySelector(".st"), lv = row.querySelector(".lvl");
        if (dot) dot.className = "st " + lvl.toLowerCase();
        if (lv) { lv.textContent = lvl; lv.className = "lvl " + lvl.toLowerCase(); }
        var ds = row.querySelector(".nm span");
        if (ds) ds.textContent = a.desc();
      }
    });
    var chip = $("#alarmChip"), led = $("#alarmLed"), txt = $("#alarmTxt");
    if (any > 0) {
      chip.hidden = false;
      chip.classList.add("on");
      txt.textContent = "x" + any;
      led.classList.toggle("solid", ACK.all);
    } else {
      chip.hidden = true;
      chip.classList.remove("on");
    }
    return any;
  }

  VIEWS.alarms = function () {
    var s = paneHead("Annunciator · thresholds from SETUP") +
      '<div style="margin-top:8px">' +
      '<button class="btn sm" id="ackAlarms" type="button" style="margin-right:8px">ACK ALL</button>' +
      '<span class="badge info" id="ackState">' + (ACK.all ? "ARMED / QUIET" : "UNACKED") + '</span></div>' +
      '<div class="alarm" data-id="ram"><span class="st"></span><span class="nm"><b>RAM LOAD</b><span></span></span>' +
      '<span class="lvl"></span><button class="btn sm" type="button" data-arm="ram">' + (ARM.ram ? "ARM" : "OFF") + '</button></div>' +
      '<div class="alarm" data-id="gpu"><span class="st"></span><span class="nm"><b>GPU HOT</b><span></span></span>' +
      '<span class="lvl"></span><button class="btn sm" type="button" data-arm="gpu">' + (ARM.gpu ? "ARM" : "OFF") + '</button></div>' +
      '<div class="alarm" data-id="disk"><span class="st"></span><span class="nm"><b>DISK FREE</b><span></span></span>' +
      '<span class="lvl"></span><button class="btn sm" type="button" data-arm="disk">' + (ARM.disk ? "ARM" : "OFF") + '</button></div>' +
      '<div class="alarm" data-id="net"><span class="st"></span><span class="nm"><b>NET IDLE</b><span></span></span>' +
      '<span class="lvl"></span><button class="btn sm" type="button" data-arm="net">' + (ARM.net ? "ARM" : "OFF") + '</button></div>' +
      '<div class="alarm" data-id="bat"><span class="st"></span><span class="nm"><b>CHARGE</b><span></span></span>' +
      '<span class="lvl"></span><button class="btn sm" type="button" data-arm="bat">' + (ARM.bat ? "ARM" : "OFF") + '</button></div>' +
      '</div>' +
      paneHead("Event log") + '<div class="log" id="eventLog"></div></div>';
    return s;
  };

  /* ---- SETUP ---- */
  var TOGGLE_DEFS = [
    { k: "clicks", label: "KNOB CLICK FX", note: "audio blip on knob/keys" },
    { k: "clock24", label: "24H CLOCK", note: "12h otherwise" },
    { k: "sweep", label: "SWEEP / SCANLINE", note: "decorative FX" },
    { k: "alarmLed", label: "ALARM LED", note: "top-bar alert chip" },
    { k: "evlog", label: "EVENT LOG", note: "record transitions" },
    { k: "record", label: "TREND RECORDER", note: "sample telemetry every 5 s" }
  ];

  VIEWS.setup = function () {
    var s = paneHead("Display & notify");
    TOGGLE_DEFS.forEach(function (d) {
      var on = STATE.toggles[d.k];
      s += '<button class="switch" type="button" role="switch" aria-checked="' + on + '" data-k="' + d.k + '">' +
        '<span class="sw-track"><span class="sw-thumb"></span></span>' +
        '<span>' + d.label + '</span><span class="sw-note">' + d.note + '</span></button>';
    });
    s += '</div>';

    s += paneHead("Annunciator thresholds");
    var thr = [
      { k: "ramWarn", label: "RAM WARN", unit: "%", min: 40, max: 99 },
      { k: "gpuTemp", label: "GPU TEMP WARN", unit: "°C", min: 50, max: 120 },
      { k: "diskFree", label: "DISK FREE WARN", unit: " GB", min: 20, max: 400 }
    ];
    thr.forEach(function (t) {
      s += '<div class="stp"><span class="stp-label">' + t.label + '</span>' +
        '<button type="button" data-thr="' + t.k + '" data-d="-5" aria-label="Decrease ' + t.label + '">−5</button>' +
        '<button type="button" data-thr="' + t.k + '" data-d="-1" aria-label="Decrease ' + t.label + ' by 1">−1</button>' +
        '<span class="stp-val" data-thr-val="' + t.k + '">' + STATE.thresholds[t.k] + t.unit + '</span>' +
        '<button type="button" data-thr="' + t.k + '" data-d="1" aria-label="Increase ' + t.label + ' by 1">+1</button>' +
        '<button type="button" data-thr="' + t.k + '" data-d="5" aria-label="Increase ' + t.label + '">+5</button></div>';
    });
    s += '</div>';

    s += paneHead("Scenario profiles · gallery", false) +
      '<div class="profiles" id="profileGallery">' + renderProfiles() + '</div></div>';

    s += paneHead("Setups · named slots") +
      '<div style="margin-top:8px"><select class="sel" id="presetSel" aria-label="Select a saved setup slot">' +
      buildPresetOptions() + '</select></div>' +
      '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">' +
      '<input class="inp" id="presetName" type="text" value="' + esc(STATE.presetName) + '" aria-label="Preset slot name" style="flex:1;min-width:110px">' +
      '<button class="btn primary" id="presetStore" type="button">STORE</button>' +
      '<button class="btn" id="presetRecall" type="button">RECALL</button>' +
      '<button class="btn danger" id="presetDel" type="button">DELETE</button></div>' +
      '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">' +
      '<button class="btn" id="presetExport" type="button">⇪ EXPORT PRESETS (.JSON)</button>' +
      '<label class="btn" style="cursor:pointer;display:inline-block">⇩ IMPORT PRESETS' +
      '<input type="file" id="presetImport" accept="application/json,.json" style="display:none" aria-label="Import presets from a JSON file"></label></div>' +
      '<div class="row" style="margin-top:8px"><span class="tag">SLOT</span><b id="presetStatus">' + esc(STATE.presetName) + ' · ' + (HAS_LS ? "auto-save on" : "N/A · storage blocked") + '</b></div>' +
      '<div class="row"><span class="tag">PERSISTENCE</span><b>' + (HAS_LS ? "localStorage ✓" : "N/A — localStorage unavailable") + '</b></div>' +
      '</div>';
    return s;
  };

  /* ---- HELP (honest) ---- */
  VIEWS.help = function () {
    return paneHead("About") +
      '<div class="row" style="margin-top:6px"><span class="tag">PRODUCT</span><b>' + PRODUCT + '</b></div>' +
      '<div class="row"><span class="tag">VERSION</span><b>' + VERSION + '</b></div>' +
      '<div class="row"><span class="tag">ROLE</span><b>Engineer\'s instrument console — inspect, tune, test this machine</b></div>' +
      '<div class="row"><span class="tag">KNOB</span><b>click / wheel / ← → cycles metric</b></div>' +
      '<div class="row"><span class="tag">MODE</span><b>soft keys 1–7 switch workspaces</b></div>' +
      '<div class="row"><span class="tag">DATA</span><b>OS bridge telemetry — LIVE when reachable, else honest snapshot marked SNP</b></div>' +
      '</div>' +
      paneHead("What works") +
      '<ul class="help-list">' +
      '<li data-kind="works">Knob metric selector — cycles CPU / RAM / GPU, driven by live bridge values when connected</li>' +
      '<li data-kind="works">Workspace switching — overview / processes / storage / tests / alarms / setup / help</li>' +
      '<li data-kind="works">Process filter — live narrowing of the process list (top 3 rack / top 8 explorer)</li>' +
      '<li data-kind="works">Scenario scripts — 3 reusable instrument sequences run against current telemetry with verdicts and per-script last-run memory</li>' +
      '<li data-kind="works">Diagnostics run sequencer — 7 checks, timeline, verdict, persisted last-run</li>' +
      '<li data-kind="works">Trend recorder — samples live telemetry every 5 s, draws an SVG trace, persists up to 80 samples (snapshot-marked if bridge offline)</li>' +
      '<li data-kind="works">Report export — downloads a text report of current telemetry, thresholds, runs, history and trend</li>' +
      '<li data-kind="works">Run history — last 10 verdicts recorded per sequence, persisted, clearable</li>' +
      '<li data-kind="works">Annunciator — thresholds evaluated on live values, arm toggles, ACK, event log, alarm toast</li>' +
      '<li data-kind="works">Named setup slots — store / recall / delete complete rig states (thresholds, toggles, knob, view)</li>' +
      '<li data-kind="works">Notification/display toggles — click FX, 12/24h clock, sweep FX, alarm LED, event log, trend recorder</li>' +
      '<li data-kind="works">Live clock + uptime run from the live bridge\'s system uptime when connected</li>' +
      '</ul></div>' +
      paneHead("Honesty / limits") +
      '<ul class="help-list">' +
      '<li data-kind="demo">Data source: OS bridge at http://127.0.0.1:8730/api/live, polled every 3 s. Every pane shows LIVE or SNP — when the bridge is unreachable FORGE falls back to the captured snapshot and marks it SNP; nothing is ever invented</li>' +
      '<li data-kind="demo">Scenario and sequencer verdicts are computed against current telemetry (live or SNP snapshot) and your thresholds — they do not execute real software or instrument commands</li>' +
      '<li data-kind="demo">The bridge reports interfaces (count + IPs) but not transfer rates; NET KB/s stays N/A</li>' +
      '<li data-kind="demo">Run history stores verdict scores only; no raw sample graphs yet</li>' +
      '<li data-kind="demo">Audio blips are synthesized clicks, not system sounds</li>' +
      '<li data-kind="demo">Sweep/scanline/glint effects are cosmetic</li>' +
      '</ul></div>' +
      paneHead("Planned") +
      '<ul class="help-list">' +
      '<li data-kind="planned">Custom scenario builder — define your own check scripts</li>' +
      '<li data-kind="planned">Trend/chart recorder over run history with multi-run comparison</li>' +
      '<li data-kind="planned">Bridge exposes NET transfer rates (KB/s) per interface</li>' +
      '<li data-kind="planned">Remote rig link (SCPI/VISA-style) for instrument control</li>' +
      '</ul></div>';
  };

  function setView(v) {
    if (!VIEWS[v]) v = "overview";
    STATE.view = v;
    var host = $("#wsHost");
    if (host) host.innerHTML = VIEWS[v]();
    $$(".rail button[data-view]").forEach(function (b) {
      var on = b.getAttribute("data-view") === v;
      b.classList.toggle("on", on);
      if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    });
    if (v === "overview") { var u2 = $("#up2"); if (u2) u2.textContent = fmtUp(); }
    if (v === "alarms") { evalAlarms(); renderEventLog(); }
    if (v === "tests") {
      var lb = $("#lastRunBox"); if (lb) lb.innerHTML = renderLastRun(true);
      syncScenarioUI(); syncRecUI(); drawTrend();
    }
    saveState();
  }

  function fmtUp() {
    var t = curUp();
    return pad(Math.floor(t / 3600)) + ":" + pad(Math.floor(t % 3600 / 60)) + ":" + pad(t % 60);
  }
  var upElapsed = 0;

  function logLine(box, kind, text) {
    if (!box) return;
    var d = new Date();
    var t = pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
    var cls = kind === "RUN" || kind === "END" ? "run" : (kind === "WARN" ? "warn" : (kind === "FAIL" ? "fail" : "ok"));
    box.innerHTML = '<div><span class="t">' + t + '</span><span class="k">' + esc(kind) + '</span><span class="' + cls + '">' + esc(text) + '</span></div>' + box.innerHTML;
  }

  /* ============================================================
     EVENTS + TIMERS
     ============================================================ */
  function toggleKey(k) {
    STATE.toggles[k] = !STATE.toggles[k];
    applyFx();
    if (k === "record") syncRecUI();
    saveState();
  }
  function setThreshold(k, d) {
    var min = { ramWarn: 40, gpuTemp: 50, diskFree: 20 };
    var max = { ramWarn: 99, gpuTemp: 120, diskFree: 400 };
    var v = STATE.thresholds[k] + d;
    if (v < min[k]) v = min[k];
    if (v > max[k]) v = max[k];
    STATE.thresholds[k] = v;
    var el = document.querySelector('[data-thr-val="' + k + '"]');
    if (el) el.textContent = v + (k === "gpuTemp" ? "°C" : (k === "diskFree" ? " GB" : "%"));
    saveState();
    evalAlarms(true);
  }
  function applyFx() {
    document.body.classList.toggle("fx-off", !STATE.toggles.sweep);
    var led = $("#alarmLed");
    if (led) led.classList.toggle("solid", ACK.all);
  }
  function presetSnapshot() {
    return {
      t: JSON.parse(JSON.stringify(STATE.thresholds)),
      tog: JSON.parse(JSON.stringify(STATE.toggles)),
      m: STATE.metricIdx,
      v: STATE.view
    };
  }

  function buildPresetOptions() {
    var names = Object.keys(STATE.presets);
    if (!names.length) return '<option value="">— NO SLOTS —</option>';
    var s = "";
    names.forEach(function (n) {
      s += '<option value="' + esc(n) + '"' + (n === STATE.presetName ? ' selected' : "") + '>' + esc(n) + '</option>';
    });
    return s;
  }

  function syncPresetUI(status) {
    var sel = $("#presetSel");
    if (sel) {
      var cur = STATE.presetName;
      sel.innerHTML = buildPresetOptions();
      sel.value = cur;
    }
    var st = $("#presetStatus");
    if (st) {
      var d = new Date();
      st.innerHTML = esc(STATE.presetName) + " · " + (status || ("SAVED " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds())));
    }
  }

  function seedPresets() {
    var names = Object.keys(STATE.presets);
    if (!names.length) {
      STATE.presets.WORKSHOP = presetSnapshot();
      STATE.presetName = "WORKSHOP";
    } else if (names.indexOf(STATE.presetName) < 0) {
      STATE.presetName = names[0];
    }
  }

  function storePreset() {
    var inp = $("#presetName");
    if (inp) { var nm = inp.value.trim(); if (nm) STATE.presetName = nm; }
    STATE.presets[STATE.presetName] = presetSnapshot();
    saveState();
    syncPresetUI("STORED");
    toast("SETUP STORED → " + esc(STATE.presetName));
    blip();
  }

  function recallPreset() {
    var p = STATE.presets[STATE.presetName];
    if (!p) { toast("NO SLOT '" + esc(STATE.presetName) + "'"); return; }
    var k;
    for (k in p.t) STATE.thresholds[k] = p.t[k];
    for (k in p.tog) STATE.toggles[k] = p.tog[k];
    STATE.metricIdx = p.m;
    applyFx();
    renderMetric();
    setView(p.v);
    syncPresetUI("RECALLED");
    toast("SETUP RECALLED → " + esc(STATE.presetName));
    blip();
  }

  function deletePreset() {
    delete STATE.presets[STATE.presetName];
    seedPresets();
    saveState();
    syncPresetUI("DELETED");
    toast("SLOT DELETED → " + esc(STATE.presetName));
    blip();
  }

  /* ---- preset export / import (.json via Blob / file input) ---- */
  function exportPresets() {
    var payload = {
      app: "FORGE",
      version: VERSION,
      kind: "forge-presets",
      exportedAt: new Date().toISOString(),
      presetName: STATE.presetName,
      presets: STATE.presets
    };
    var d = new Date();
    var stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes());
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "forge-presets-" + stamp + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 2000);
    toast("PRESETS EXPORTED · " + a.download);
    blip();
  }

  function validatePresetImport(obj) {
    var bad = 0, slots = {}, nm;
    if (!obj || typeof obj !== "object" || !obj.presets || typeof obj.presets !== "object") {
      return { ok: 0, bad: 1, slots: slots, presetName: null, message: "missing presets object" };
    }
    var ps = obj.presets;
    for (nm in ps) {
      var p = ps[nm];
      if (p && typeof p === "object" && p.t && typeof p.t === "object" && p.tog && typeof p.tog === "object" &&
          typeof p.m === "number" && typeof p.v === "string" && !(p.m % 1)) {
        slots[nm] = {
          t: JSON.parse(JSON.stringify(p.t)),
          tog: JSON.parse(JSON.stringify(p.tog)),
          m: p.m,
          v: p.v
        };
      } else {
        bad++;
      }
    }
    return {
      ok: Object.keys(slots).length,
      bad: bad,
      slots: slots,
      presetName: (typeof obj.presetName === "string" && obj.presetName) ? obj.presetName : null,
      message: null
    };
  }

  function applyPresetImport(obj) {
    var r = validatePresetImport(obj);
    if (!r.ok) {
      toast("IMPORT FAILED — " + (r.message || "NO VALID SLOTS"));
      return r;
    }
    var nm;
    for (nm in r.slots) STATE.presets[nm] = r.slots[nm];
    if (r.presetName && STATE.presets[r.presetName]) STATE.presetName = r.presetName;
    saveState();
    syncPresetUI("IMPORTED");
    seedPresets();
    toast("IMPORTED " + r.ok + " SLOT(S)" + (r.bad ? " · SKIPPED " + r.bad : ""));
    blip();
    return r;
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3200);
  }

  function bindEvents() {
    var dial = $("#dialBtn");
    if (dial) {
      dial.addEventListener("click", function () { cycleMetric(1); });
      dial.addEventListener("wheel", function (e) {
        e.preventDefault();
        cycleMetric(e.deltaY < 0 ? 1 : -1);
      }, { passive: false });
    }

    document.addEventListener("keydown", function (e) {
      var tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") { e.preventDefault(); cycleMetric(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); cycleMetric(-1); }
      else if (e.key >= "1" && e.key <= "7") {
        var order = ["overview", "processes", "storage", "tests", "alarms", "setup", "help"];
        setView(order[Number(e.key) - 1]);
        blip();
      }
    });

    $$(".rail button[data-view]").forEach(function (b) {
      b.addEventListener("click", function () { setView(b.getAttribute("data-view")); blip(); });
    });

    var chip = $("#alarmChip");
    if (chip) chip.addEventListener("click", function () { setView("alarms"); });

    document.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target.closest("[data-k]") : null;
      if (t && t.getAttribute("role") === "switch") {
        var k = t.getAttribute("data-k");
        toggleKey(k);
        t.setAttribute("aria-checked", String(STATE.toggles[k]));
        if (k === "clicks") blip();
        toast("TOGGLE " + k.toUpperCase() + " → " + (STATE.toggles[k] ? "ON" : "OFF"));
        return;
      }
      var a = e.target.closest ? e.target.closest("[data-arm]") : null;
      if (a) {
        var id = a.getAttribute("data-arm");
        ARM[id] = !ARM[id];
        a.textContent = ARM[id] ? "ARM" : "OFF";
        pushEvent("CFG", "ALARM " + id.toUpperCase() + " " + (ARM[id] ? "ARMED" : "OFF"));
        evalAlarms(true);
        saveState();
        return;
      }
      var th = e.target.closest ? e.target.closest("[data-thr]") : null;
      if (th) { setThreshold(th.getAttribute("data-thr"), Number(th.getAttribute("data-d"))); blip(); return; }
      var ack = e.target.closest ? e.target.closest("#ackAlarms") : null;
      if (ack) {
        ACK.all = true; ACK.dirty = false;
        var ld = $("#alarmLed"); if (ld) ld.classList.add("solid");
        var as = $("#ackState"); if (as) as.textContent = "ARMED / QUIET";
        pushEvent("CFG", "ALARMS ACKNOWLEDGED");
        return;
      }
      var run = e.target.closest ? e.target.closest("#runTest") : null;
      if (run) { runTest(false); return; }
      var rsc = e.target.closest ? e.target.closest("#runScenario") : null;
      if (rsc) { runScenario(false); return; }
      var rs = e.target.closest ? e.target.closest("#runReset") : null;
      if (rs) {
        abortRun();
        var btn = $("#runTest"); if (btn) btn.disabled = false;
        var fill = $("#tlFill"); if (fill) fill.style.width = "0%";
        var pct = $("#tlPct"); if (pct) pct.textContent = "0/7";
        var list = $("#stepList"); if (list) list.innerHTML = "";
        var log = $("#testLog"); if (log) log.innerHTML = "";
        return;
      }
      var rec = e.target.closest ? e.target.closest("[data-rec]") : null;
      if (rec) { toggleKey("record"); toast("TREND RECORDER → " + (STATE.toggles.record ? "ON" : "OFF")); return; }
      var exp = e.target.closest ? e.target.closest("#exportBtn") : null;
      if (exp) { exportReport(); return; }
      var st = e.target.closest ? e.target.closest("#presetStore") : null;
      if (st) { storePreset(); return; }
      var rc = e.target.closest ? e.target.closest("#presetRecall") : null;
      if (rc) { recallPreset(); return; }
      var dl = e.target.closest ? e.target.closest("#presetDel") : null;
      if (dl) { deletePreset(); return; }
      var hc = e.target.closest ? e.target.closest("#histClear") : null;
      if (hc) { clearHistory(); return; }
      var he = e.target.closest ? e.target.closest("#histExport") : null;
      if (he) { exportHistory(); return; }
      var spr = e.target.closest ? e.target.closest("#spReset") : null;
      if (spr) {
        resetScenarioParams(STATE.scenarioId);
        syncScenarioUI();
        toast("SCENARIO PARAMS RESET → DEFAULTS");
        blip();
        return;
      }
      var pe = e.target.closest ? e.target.closest("#presetExport") : null;
      if (pe) { exportPresets(); return; }
    });

    document.addEventListener("change", function (e) {
      if (e.target && e.target.id === "presetSel") {
        STATE.presetName = e.target.value;
        saveState();
        var st = $("#presetStatus");
        if (st) st.innerHTML = esc(STATE.presetName) + " · SELECTED";
        blip();
      } else if (e.target && e.target.id === "scenarioSel") {
        STATE.scenarioId = e.target.value;
        saveState();
        syncScenarioUI();
        blip();
      } else if (e.target && e.target.id === "spTarget") {
        setScenarioParam(STATE.scenarioId, "target", e.target.value);
        syncScenarioUI();
        blip();
      } else if (e.target && e.target.id === "presetImport") {
        var f = e.target.files && e.target.files[0];
        if (f) {
          var rd = new FileReader();
          rd.onload = function () {
            try { applyPresetImport(JSON.parse(rd.result)); }
            catch (err) { toast("IMPORT FAILED — BAD JSON"); }
          };
          rd.readAsText(f);
        }
        e.target.value = "";
      }
    });

    document.addEventListener("input", function (e) {
      if (e.target && e.target.id === "procFilter") {
        STATE.filter = e.target.value;
        var q = STATE.filter.toLowerCase();
        var list = curProcsAll().filter(function (p) { return p.name.toLowerCase().indexOf(q) >= 0; });
        var rows = "";
        list.forEach(function (p) {
          rows += '<tr><td><b>' + esc(p.name) + '</b></td><td>' + p.pid + '</td>' +
            '<td class="memcell"><b>' + p.mem + '</b></td>' +
            '<td class="memcell"><span class="pbar" style="width:56px;display:inline-block;vertical-align:middle"><i style="width:' + p.w + '%"></i></span></td></tr>';
        });
        if (!rows) rows = '<tr><td colspan="4" style="color:var(--dim)">NO MATCH — ' + esc(q) + '</td></tr>';
        var body = $("#procRows");
        if (body) body.innerHTML = rows;
        var cnt = $("#procCount");
        if (cnt) cnt.textContent = list.length + " / " + curProcsAll().length;
      } else if (e.target && e.target.id === "spDur") {
        setScenarioParam(STATE.scenarioId, "duration", e.target.value);
      } else if (e.target && e.target.id === "spThr") {
        setScenarioParam(STATE.scenarioId, "threshold", e.target.value);
      }
    });
  }

  function startTimers() {
    setInterval(function () {
      var d = new Date();
      var h = d.getHours();
      var hh = STATE.toggles.clock24 ? pad(h) : pad(h % 12 === 0 ? 12 : h % 12);
      var ap = STATE.toggles.clock24 ? "" : (h >= 12 ? " PM" : " AM");
      $("#h").textContent = hh;
      $("#mi").textContent = pad(d.getMinutes());
      $("#s").textContent = pad(d.getSeconds());
      var DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
      var MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
      $("#dt").textContent = DAYS[d.getDay()] + " " + pad(d.getDate()) + " " + MONTHS[d.getMonth()] + " " + d.getFullYear() + ap;
    }, 1000);

    setInterval(function () {
      upElapsed++;
      var u = $("#up"); if (u) u.textContent = fmtUp();
      var u2 = $("#up2"); if (u2) u2.textContent = fmtUp();
    }, 1000);

    setInterval(function () { evalAlarms(); }, 2000);

    setInterval(function () { sampleTrend(); }, 5000);

    /* seed event log once */
    pushEvent("SYS", "CONSOLE ONLINE · SNAPSHOT DATA");
    pushEvent("CFG", "ALARMS ARM RAM/GPU/NET/CHARGE");
    evalAlarms(true);
  }

  /* ============================================================
     BOOT
     ============================================================ */
  loadState();
  seedPresets();
  seedScenarioParams();
  applyFx();
  renderMetric();
  bindEvents();
  setView(STATE.view);
  startTimers();

  /* export internals for selftest */
  window.__aosApp = {
    T: T, STATE: STATE, ORDER: ORDER, METRICS: METRICS, LS_KEY: LS_KEY,
    HAS_LS: HAS_LS, ARM: ARM, ACK: ACK, EVENTS: EVENTS, RUN: RUN,
    VERSION: VERSION, PRODUCT: PRODUCT, SCENARIOS: SCENARIOS, CHECKS: CHECKS,
    setView: setView, cycleMetric: cycleMetric, runTest: runTest, runScenario: runScenario,
    startRun: startRun, abortRun: abortRun,
    saveState: saveState, loadState: loadState,
    storePreset: storePreset, recallPreset: recallPreset, deletePreset: deletePreset,
    seedPresets: seedPresets, buildPresetOptions: buildPresetOptions, presetSnapshot: presetSnapshot,
    clearHistory: clearHistory, renderHistory: renderHistory, recordHistory: recordHistory,
    exportHistory: exportHistory,
    toggleKey: toggleKey, setThreshold: setThreshold, evalAlarms: evalAlarms,
    pushEvent: pushEvent, renderEventLog: renderEventLog, fmtUp: fmtUp, renderLastRun: renderLastRun,
    sampleTrend: sampleTrend, drawTrend: drawTrend, syncScenarioUI: syncScenarioUI,
    syncRecUI: syncRecUI, exportReport: exportReport, currentScenario: currentScenario,
    paramFor: paramFor, scenarioDefaultParams: scenarioDefaultParams, seedScenarioParams: seedScenarioParams,
    resetScenarioParams: resetScenarioParams, setScenarioParam: setScenarioParam, targetKey: targetKey,
    exportPresets: exportPresets, validatePresetImport: validatePresetImport, applyPresetImport: applyPresetImport
  };
})();
