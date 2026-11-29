/* ═══════════════════════════════════════════════════════════════
   NEO CLEAN · Meridian — application logic
   Quiet observatory / operations desk. Self-contained, offline-only.
   Data source: live bridge (127.0.0.1:8730) when it answers, otherwise
   the frozen reference snapshot — always visibly badged.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  /* ── error instrumentation (for T1 consoleClean) ── */
  var __pageErrors = [];
  window.addEventListener("error", function (e) { __pageErrors.push(String(e.message || e.type)); });
  window.addEventListener("unhandledrejection", function (e) { __pageErrors.push("unhandledrejection: " + (e.reason && e.reason.message || e.reason)); });
  var __origConsoleError = console.error;
  console.error = function () {
    __pageErrors.push(Array.prototype.slice.call(arguments).join(" "));
    __origConsoleError.apply(console, arguments);
  };

  /* ── utilities ── */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function fmtMem(mb) { return mb >= 1024 ? (mb / 1024).toFixed(1) + " GB" : Math.round(mb) + " MB"; }
  function fmtPct(v) { return Math.round(v) + "%"; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function setBar(barEl, pct) {
    if (!barEl) return;
    var p = clamp(Math.round(Number(pct) || 0), 0, 100);
    barEl.setAttribute("data-pct", p);
    barEl.style.setProperty("--w", p + "%");
  }
  function setHTML(id, html) { var n = $(id); if (n) n.innerHTML = html; }
  function setText(id, txt) { var n = $(id); if (n) n.textContent = txt; }

  /* ── REAL TELEMETRY SNAPSHOT (fallback / DEMO source) ── */
  var TELEMETRY = {
    cpu: { util: 42, cores: 16, freqGHz: null },
    ram: { util: 76, usedGB: 12.2, totalGB: 16 },
    gpu: {
      model: "NVIDIA GeForce RTX 5060 Laptop",
      util: 0, vramUsedMB: 0, vramTotalMB: 8151,
      tempC: 63, watts: 8.4, driver: "621.14"
    },
    storage: { label: "C:", usedGB: 337, freeGB: 140, totalGB: 477 },
    battery: { level: 79, charging: true },
    uptime: "3h 04m",
    uptimeS: 11040,
    hostname: "DESKTOP-J8ETEV0",
    os: "Windows 11 Home",
    processes: [
      { name: "msedge.exe", kind: "browser", memMB: 1228.8, desc: "Microsoft Edge — browser processes" },
      { name: "qemu-system-x86_64.exe", kind: "vm", memMB: 980, desc: "QEMU virtual machine" },
      { name: "electron.exe", kind: "shell", memMB: 640, desc: "Electron shell" }
    ]
  };
  window.__neoTelemetry = TELEMETRY;

  /* ── live bridge state ── */
  var livePayload = null;
  var liveActive = false;
  var liveAt = 0;

  function inferKind(name) {
    var n = (name || "").toLowerCase();
    if (/(edge|chrome|firefox|opera|brave|vivaldi)/.test(n)) return "browser";
    if (/(qemu|vmware|virtualbox|vbox|hyper-v|vmms|vmmem)/.test(n)) return "vm";
    if (/(electron|code|slack|discord|notion|todoist|obsidian|spotify)/.test(n)) return "shell";
    return "other";
  }
  function procDesc(p) {
    if (p.desc) return p.desc;
    var map = { browser: "browser process", vm: "virtual machine", shell: "app shell / runtime", other: "process" };
    return (map[p.kind] || "process") + " · " + p.name;
  }

  function fmtUptime(s) {
    s = Math.max(0, Math.floor(Number(s) || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h + "h " + pad(m) + "m";
  }
  function osLabel(os) {
    var o = String(os || "");
    if (/windows_nt/i.test(o)) return "WIN NT " + o.split(" ").pop();
    if (/linux/i.test(o)) return "LINUX";
    return o.toUpperCase() || "N/A";
  }

  /* currentData(): effective dataset — live bridge if present, else snapshot */
  function currentData() {
    if (!liveActive || !livePayload) {
      return {
        source: "snapshot",
        cpu: { pct: TELEMETRY.cpu.util, cores: TELEMETRY.cpu.cores, freqGHz: null },
        ram: { pct: TELEMETRY.ram.util, usedGB: TELEMETRY.ram.usedGB, totalGB: TELEMETRY.ram.totalGB },
        gpu: {
          model: TELEMETRY.gpu.model, util: TELEMETRY.gpu.util,
          vramUsedMB: TELEMETRY.gpu.vramUsedMB, vramTotalMB: TELEMETRY.gpu.vramTotalMB,
          tempC: TELEMETRY.gpu.tempC, pwrW: TELEMETRY.gpu.watts, driver: TELEMETRY.gpu.driver
        },
        storage: {
          letter: TELEMETRY.storage.label, usedGB: TELEMETRY.storage.usedGB,
          freeGB: TELEMETRY.storage.freeGB, totalGB: TELEMETRY.storage.totalGB,
          pct: Math.round(TELEMETRY.storage.usedGB / TELEMETRY.storage.totalGB * 100)
        },
        battery: { pct: TELEMETRY.battery.level, charging: TELEMETRY.battery.charging },
        uptime: TELEMETRY.uptime, uptimeS: TELEMETRY.uptimeS,
        hostname: TELEMETRY.hostname, os: TELEMETRY.os,
        processes: TELEMETRY.processes.slice()
      };
    }
    var p = livePayload;
    var procs = (p.procs || []).slice(0, 8).map(function (x) {
      var kind = inferKind(x.name);
      return { name: x.name, pid: x.pid, kind: kind, memMB: x.memMB || 0, desc: null };
    });
    var gpu = p.gpu ? {
      model: null, util: p.gpu.util, vramUsedMB: p.gpu.vramUsedMB,
      vramTotalMB: p.gpu.vramTotalMB, tempC: p.gpu.tempC, pwrW: p.gpu.pwrW, driver: null
    } : null;
    var disk = (p.disks && p.disks.length) ? p.disks[0] : null;
    var storage = disk ? {
      letter: disk.letter || "C:", usedGB: disk.usedGB, freeGB: disk.freeGB,
      totalGB: disk.totalGB, pct: disk.pct
    } : null;
    return {
      source: "live",
      cpu: { pct: p.cpu.pct, cores: p.cpu.cores, freqGHz: p.cpu.freqGHz },
      ram: { pct: p.mem.pct, usedGB: p.mem.usedGB, totalGB: p.mem.totalGB },
      gpu: gpu,
      storage: storage,
      battery: p.battery || null,
      uptime: fmtUptime(p.sys.uptimeS), uptimeS: p.sys.uptimeS,
      hostname: p.sys.hostname, os: p.sys.os,
      processes: procs
    };
  }
  function usedMB() { return Math.round(currentData().ram.usedGB * 1024); }

  /* ── honesty: per-surface source chips (LIVE ● / SNAPSHOT ◌) ── */
  function setSrcChip(id, live) {
    var n = $(id);
    if (!n) return;
    n.textContent = live ? "LIVE" : "SNAPSHOT";
    n.classList.toggle("live", !!live);
    n.classList.toggle("snp", !live);
    n.setAttribute("data-src", live ? "live" : "snapshot");
  }
  function markSource() {
    var live = liveActive && !!livePayload;
    ["#srcCpu", "#srcRam", "#srcGpu", "#srcSto", "#srcSys", "#srcPwr", "#srcNet", "#srcAdv", "#srcFocus", "#srcProcs"].forEach(function (id) {
      setSrcChip(id, live);
    });
    var badge = $("#procSrcBadge");
    if (badge) {
      badge.textContent = live ? "LIVE" : "SNP";
      badge.classList.toggle("live", live);
      badge.classList.toggle("snp", !live);
      badge.setAttribute("data-src", live ? "live" : "snapshot");
    }
    var pcs = $("#srcProcs");
    if (pcs) {
      /* processes toolbar chip carries the search-freshness claim (3s) */
      pcs.textContent = live ? "LIVE · 3S" : "SNAPSHOT";
      pcs.classList.toggle("live", live);
      pcs.classList.toggle("snp", !live);
      pcs.setAttribute("data-src", live ? "live" : "snapshot");
    }
    document.body.setAttribute("data-src", live ? "live" : "snapshot");
  }

  /* ── persistence (localStorage with safe fallback) ── */
  var MEM = {};
  function lsGet(key, fb) {
    try {
      var raw = localStorage.getItem("neoClean." + key);
      return raw === null ? fb : JSON.parse(raw);
    } catch (e) { return (key in MEM) ? MEM[key] : fb; }
  }
  function lsSet(key, val) {
    MEM[key] = val;
    try { localStorage.setItem("neoClean." + key, JSON.stringify(val)); return true; }
    catch (e) { return false; }
  }
  function lsDel(key) {
    delete MEM[key];
    try { localStorage.removeItem("neoClean." + key); } catch (e) {}
  }

  /* ── brief digest history (localStorage key: meridian.briefs) ── */
  var HIST_KEY = "meridian.briefs";
  var HIST_MAX = 7;
  function histGet() {
    try {
      var raw = localStorage.getItem(HIST_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function histSet(arr) {
    try { localStorage.setItem(HIST_KEY, JSON.stringify(arr)); } catch (e) {}
  }
  var briefStamp = null;
  var historyMode = null; /* null | {date, at, source, cards} */
  function stampBrief() {
    var now = new Date();
    return {
      date: now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()),
      at: pad(now.getHours()) + ":" + pad(now.getMinutes())
    };
  }
  function recordBrief() {
    try {
      var D = currentData();
      var s = stampBrief();
      var cards = buildBrief().map(function (r) { return { id: r.id, sev: r.sev, title: r.title }; });
      var list = histGet();
      var last = list[0];
      if (last && last.date === s.date && JSON.stringify(last.cards) === JSON.stringify(cards)) {
        return; /* same-day identical digest — no duplicate */
      }
      list.unshift({ date: s.date, at: s.at, source: D.source, cards: cards });
      histSet(list.slice(0, HIST_MAX));
    } catch (e) { /* never break navigation on storage failure */ }
  }

  var DEFAULT_ENGINE = {
    on: true,
    rules: { "mem-pressure": true, "qemu-idle": true, "edge-heavy": true, "gpu-quiet": true, "storage-health": true, "power-good": true },
    ramPressurePct: 70, gpuTempC: 70, storageUsedPct: 80, batteryLowPct: 30
  };
  var DEFAULT_PREFS = {
    density: "std", motion: "auto", zone: "local", briefOnLoad: false,
    engine: DEFAULT_ENGINE, focusMetric: "ram"
  };
  function normalizeEngine(e) {
    e = e || {};
    var out = {
      on: e.on !== false,
      rules: {},
      ramPressurePct: clamp(Number(e.ramPressurePct) || DEFAULT_ENGINE.ramPressurePct, 0, 100),
      gpuTempC: clamp(Number(e.gpuTempC) || DEFAULT_ENGINE.gpuTempC, 0, 110),
      storageUsedPct: clamp(Number(e.storageUsedPct) || DEFAULT_ENGINE.storageUsedPct, 0, 100),
      batteryLowPct: clamp(Number(e.batteryLowPct) || DEFAULT_ENGINE.batteryLowPct, 0, 100)
    };
    Object.keys(DEFAULT_ENGINE.rules).forEach(function (k) {
      out.rules[k] = e.rules ? e.rules[k] !== false : true;
    });
    return out;
  }
  var loadedPrefs = lsGet("prefs", {});
  var prefs = Object.assign({}, DEFAULT_PREFS, loadedPrefs);
  prefs.engine = normalizeEngine(loadedPrefs.engine);
  if (!prefs.focusMetric) prefs.focusMetric = "ram";
  function savePrefs() { lsSet("prefs", prefs); }

  var notes = lsGet("notes", []);
  var dismissedAdv = lsGet("dismissedAdv", []);
  var advHist = lsGet("advHistory", []);
  var procFilter = "all", procQuery = "", procSort = "mem", memAsc = false;
  var selectedProc = null;

  /* ── clock + focus timer ── */
  var clockEl = $("#clock"), zoneLabel = $("#clockZoneLabel");
  function tick() {
    var d = new Date(), h = prefs.zone === "utc" ? d.getUTCHours() : d.getHours(),
        m = prefs.zone === "utc" ? d.getUTCMinutes() : d.getMinutes(),
        s = prefs.zone === "utc" ? d.getUTCSeconds() : d.getSeconds();
    clockEl.textContent = pad(h) + ":" + pad(m) + ":" + pad(s);
    zoneLabel.textContent = prefs.zone === "utc" ? "UTC" : "LOCAL";
    focusTick();
  }
  tick();

  /* ── views ── */
  var VIEW_NAMES = { overview: "OVERVIEW", processes: "PROCESSES", advisory: "ADVISORY", notes: "NOTES", settings: "SETTINGS" };
  function showView(name, persist) {
    $$(".view").forEach(function (v) { v.hidden = v.id !== "view-" + name; });
    $$(".dock button").forEach(function (b) {
      var on = b.getAttribute("data-view") === name;
      if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    setText("#crumbView", VIEW_NAMES[name] || name);
    if (name === "advisory") {
      /* opening the brief generates a dated digest for history */
      briefStamp = stampBrief();
      recordBrief();
      if (historyMode) { historyMode = null; renderAdv(); }
      renderHistory();
    }
    if (persist !== false) lsSet("lastView", name);
  }
  function initialView() {
    if (prefs.briefOnLoad) return "advisory";
    return lsGet("lastView", "overview");
  }

  /* ── live apply (called by live-bridge.js) ── */
  function applyLive(payload) {
    if (!payload || typeof payload !== "object") return;
    if (!payload.cpu || !payload.mem) return;
    livePayload = payload;
    liveActive = true;
    liveAt = Date.now();
    document.body.classList.add("src-live");
    setText("#livePillText", "LIVE · 4s");
    setText("#footTelem", "TELEMETRY: LIVE BRIDGE");
    markSource();
    updateMetrics();
    renderPreview();
    renderProcs();
    renderAdv();
    renderFocus();
  }
  window.__aosLiveApply = applyLive;
  window.__aosBridgeStatus = function () { return { active: liveActive, at: liveAt, payload: livePayload }; };

  /* Called by live-bridge.js when the bridge fails/times out. Reverts to
     the frozen snapshot and visibly re-badges everything (SNP). Never
     leaves stale payloads labelled LIVE. */
  function liveFail() {
    liveActive = false;
    livePayload = null;
    document.body.classList.remove("src-live");
    setText("#livePillText", "SNAPSHOT");
    setText("#footTelem", "TELEMETRY: FROZEN SNAPSHOT (SNP)");
    markSource();
    updateMetrics();
    renderPreview();
    renderProcs();
    renderAdv();
    renderFocus();
  }
  window.__aosLiveFail = liveFail;

  function updateMetrics() {
    var D = currentData();
    var live = D.source === "live";

    /* CPU */
    setHTML("#cpuVal", fmtPct(D.cpu.pct) + "<small>%</small>");
    setText("#cpuCores", D.cpu.cores);
    setText("#cpuFreq", live ? (D.cpu.freqGHz != null ? D.cpu.freqGHz + " GHz" : "—") : "N/A");
    setText("#cpuAux", live && D.cpu.cores ? "CORE 0–" + (D.cpu.cores - 1) : "CORE 0–15");
    setBar($("#cpuBar"), D.cpu.pct);

    /* RAM */
    setHTML("#ramVal", fmtPct(D.ram.pct) + "<small>%</small>");
    setText("#ramUsed", D.ram.usedGB + " / " + D.ram.totalGB + " GB used");
    setText("#ramAux", "UPTIME " + D.uptime.toUpperCase());
    setBar($("#ramBar"), D.ram.pct);

    /* GPU */
    if (D.gpu) {
      setHTML("#gpuVal", fmtPct(D.gpu.util) + "<small>%</small>");
      setText("#gpuTherm", D.gpu.tempC + " °C · " + D.gpu.pwrW + " W");
      setText("#gpuVram", "VRAM " + D.gpu.vramUsedMB + "/" + D.gpu.vramTotalMB + " MB");
      setBar($("#gpuBar"), D.gpu.util);
      setText("#gpuModel", live ? "GPU" : (D.gpu.model || "GPU"));
      setText("#gpuRow", D.gpu.tempC + "°C · " + fmtPct(D.gpu.util) + " · " + D.gpu.pwrW + "W");
      setText("#driverVal", live ? "N/A" : (D.gpu.driver || "N/A"));
    } else {
      setHTML("#gpuVal", "N/A");
      setText("#gpuTherm", "—");
      setText("#gpuVram", "N/A");
      setBar($("#gpuBar"), 0);
      setText("#gpuModel", live ? "GPU" : (TELEMETRY.gpu.model || "GPU"));
      setText("#gpuRow", "N/A");
      setText("#driverVal", "N/A");
    }

    /* Storage */
    if (D.storage) {
      setHTML("#stoVal", D.storage.usedGB + "<small>GB</small>");
      setText("#stoFree", D.storage.freeGB + " GB free");
      setText("#stoAux", "OF " + D.storage.totalGB + " GB · " + D.storage.pct + "%");
      setBar($("#stoBar"), D.storage.pct);
      setText("#stoLabel", D.storage.letter + ":");
    } else {
      setHTML("#stoVal", "N/A");
      setText("#stoFree", "—");
      setText("#stoAux", "N/A");
      setBar($("#stoBar"), 0);
      setText("#stoLabel", "Storage");
    }

    /* System strip */
    setText("#sysUptime", D.uptime);
    setText("#sysHost", D.hostname || "N/A");
    setText("#sysOs", osLabel(D.os));

    /* Network: bridge reports interfaces (name/ip) but no throughput → rates
       are N/A; snapshot captured no interfaces → honest NOT CAPTURED. */
    if (live && livePayload && livePayload.net && livePayload.net.length) {
      var upIf = livePayload.net.filter(function (n) { return n.opstate === "up"; });
      var first = (upIf.length ? upIf : livePayload.net)[0];
      setText("#netDown", "N/A");
      setText("#netUp", "N/A");
      setText("#netState", first && first.name
        ? String(first.name).replace(/[^A-Za-z0-9 \-]/g, "").trim().toUpperCase().slice(0, 18) + " · " + (first.ip || "?")
        : "N/A");
    } else {
      setText("#netDown", "N/A");
      setText("#netUp", "N/A");
      setText("#netState", live ? "N/A" : "NOT CAPTURED");
    }

    /* Battery */
    if (D.battery) {
      setHTML("#battVal", D.battery.pct + "<small>%</small>");
      setText("#battState", D.battery.charging ? "charging" : "discharging");
      setBar($("#battBar"), D.battery.pct);
    } else {
      setHTML("#battVal", "N/A");
      setText("#battState", "no battery");
      setBar($("#battBar"), 0);
    }
  }

  /* ── processes: preview + full view ── */
  function procRowHTML(p, idx, rank) {
    var procs = currentData().processes;
    var maxMem = procs.length ? Math.max.apply(null, procs.map(function (x) { return x.memMB; })) : 1;
    var w = Math.round(p.memMB / maxMem * 100);
    return '<span class="p-rank">' + pad(rank) + "</span>" +
      '<span class="p-id"><b>' + p.name + "</b><span>" + procDesc(p) + "</span></span>" +
      '<span class="p-mem">' + fmtMem(p.memMB) + "</span>" +
      '<span class="p-bar"><i data-pct="' + w + '"></i></span>';
  }
  function renderPreview() {
    var box = $("#previewRows");
    box.innerHTML = "";
    var D = currentData();
    var badge = $("#procSrcBadge");
    if (badge) badge.textContent = D.source === "live" ? "LIVE" : "SNP";
    var procs = D.processes;
    if (!procs.length) {
      box.appendChild(el("div", "adv-empty", "No process data (N/A)."));
      return;
    }
    procs.slice().sort(function (a, b) { return b.memMB - a.memMB; }).forEach(function (p, i) {
      var b = el("button", "proc preview");
      b.type = "button";
      b.innerHTML = procRowHTML(p, i, i + 1);
      b.addEventListener("click", function () { showView("processes"); });
      box.appendChild(b);
    });
    settleBars(box);
  }

  function matchesProc(p) {
    if (procFilter === "heavy" && p.memMB < 700) return false;
    if (procFilter !== "all" && procFilter !== "heavy" && p.kind !== procFilter) return false;
    if (procQuery) {
      var q = procQuery.toLowerCase();
      if (p.name.toLowerCase().indexOf(q) === -1 &&
          (p.kind || "").toLowerCase().indexOf(q) === -1 &&
          (procDesc(p) || "").toLowerCase().indexOf(q) === -1) return false;
    }
    return true;
  }
  function renderProcs() {
    var list = $("#proclist");
    list.innerHTML = "";
    var visible = currentData().processes.filter(matchesProc);
    visible.sort(function (a, b) {
      if (procSort === "name") return a.name.localeCompare(b.name);
      return memAsc ? a.memMB - b.memMB : b.memMB - a.memMB;
    });
    visible.forEach(function (p, i) {
      var li = el("li");
      var b = el("button", "proc" + (selectedProc === p.name ? " sel" : ""));
      b.type = "button";
      b.innerHTML = procRowHTML(p, i, i + 1);
      b.setAttribute("aria-label", p.name + ", " + fmtMem(p.memMB));
      b.addEventListener("click", function () { openDetail(p); });
      li.appendChild(b);
      list.appendChild(li);
    });
    var total = currentData().processes.length;
    setText("#procCount", visible.length + " of " + total + " shown · FILTER " + procFilter.toUpperCase());
    settleBars(list);
  }

  function settleBars(root) {
    $$("i[data-pct]", root).forEach(function (bar) {
      bar.style.setProperty("--w", (bar.getAttribute("data-pct") || "0") + "%");
    });
  }

  function openDetail(p) {
    selectedProc = p.name;
    var share = (p.memMB / usedMB() * 100).toFixed(1);
    setHTML("#pdBody",
      '<div class="pd-name">' + p.name + "</div>" +
      '<div class="pd-grid">' +
        '<div class="pd-cell"><div class="lbl">Kind</div><div class="val">' + p.kind.toUpperCase() + "</div></div>" +
        '<div class="pd-cell"><div class="lbl">Memory</div><div class="val">' + fmtMem(p.memMB) + "</div></div>" +
        '<div class="pd-cell"><div class="lbl">Share of used RAM</div><div class="val">' + share + "%</div></div>" +
      "</div>" +
      '<div class="pd-meta">' + procDesc(p) + " · computed from current data (" + share + "% of " + currentData().ram.usedGB + " GB in use).</div>");
    $("#procdetail").hidden = false;
    renderProcs();
  }
  function closeDetail() { selectedProc = null; $("#procdetail").hidden = true; renderProcs(); }

  /* ── advisory engine (rules over current data) ── */
  function buildBrief() {
    var eng = prefs.engine;
    if (!eng.on) return [];
    var D = currentData();
    var rules = [];

    if (eng.rules["mem-pressure"]) {
      var ramPct = D.ram.pct;
      if (ramPct >= eng.ramPressurePct) {
        var top3SumMB = D.processes.slice().sort(function (a, b) { return b.memMB - a.memMB; }).slice(0, 3)
          .reduce(function (a, p) { return a + p.memMB; }, 0);
        rules.push({
          id: "mem-pressure", sev: "notice",
          title: "Memory is running warm",
          body: D.ram.usedGB + " of " + D.ram.totalGB + " GB is in use (" + ramPct + "%). The three heaviest processes hold about " + fmtMem(top3SumMB).toLowerCase() + " combined — most of the working set.",
          action: "Before starting heavy work, close background apps to reclaim headroom.",
          suggests: "Close background work before heavy tasks"
        });
      }
    }

    if (eng.rules["qemu-idle"]) {
      var vm = D.processes.filter(function (p) { return p.kind === "vm"; }).sort(function (a, b) { return b.memMB - a.memMB; })[0];
      if (vm) {
        rules.push({
          id: "qemu-idle", sev: "info",
          title: "A virtual machine holds ~" + fmtMem(vm.memMB),
          body: vm.name + " is resident at " + fmtMem(vm.memMB).toLowerCase() + " while the machine is otherwise idle. If the guest is paused, suspending the VM frees that memory immediately (≈ " + Math.round(vm.memMB / usedMB() * 100) + "% of the RAM in use).",
          action: "Suspend or exit the VM if the guest is not needed.",
          suggests: "Suspend QEMU — frees ~" + fmtMem(vm.memMB)
        });
      }
    }

    if (eng.rules["edge-heavy"]) {
      var br = D.processes.filter(function (p) { return p.kind === "browser"; }).sort(function (a, b) { return b.memMB - a.memMB; })[0];
      if (br) {
        rules.push({
          id: "edge-heavy", sev: "info",
          title: "A browser is the largest single resident",
          body: br.name + " uses " + fmtMem(br.memMB) + " — the biggest contributor on this machine, with network traffic idle.",
          action: "With the link idle, closing disposable tabs would quiet it further.",
          suggests: "Review browser tabs"
        });
      }
    }

    if (eng.rules["gpu-quiet"]) {
      if (D.gpu && D.gpu.util < 5 && D.gpu.tempC <= eng.gpuTempC) {
        rules.push({
          id: "gpu-quiet", sev: "ok",
          title: "GPU is quiet",
          body: "GPU at " + fmtPct(D.gpu.util) + " utilisation, " + D.gpu.tempC + " °C, " + D.gpu.pwrW + " W — inside a healthy idle envelope.",
          action: "Nothing to do.",
          suggests: null
        });
      }
    }

    if (eng.rules["storage-health"]) {
      if (D.storage && D.storage.pct <= eng.storageUsedPct) {
        rules.push({
          id: "storage-health", sev: "ok",
          title: "Storage has headroom",
          body: D.storage.letter + " has " + D.storage.freeGB + " GB free of " + D.storage.totalGB + " GB (" + D.storage.pct + "% used) — comfortably under the configured " + eng.storageUsedPct + "% comfort line.",
          action: "Nothing to do.",
          suggests: null
        });
      }
    }

    if (eng.rules["power-good"]) {
      if (D.battery && D.battery.pct >= eng.batteryLowPct) {
        rules.push({
          id: "power-good", sev: "ok",
          title: "Power is fine",
          body: "Battery at " + D.battery.pct + "% and " + (D.battery.charging ? "charging" : "on battery") + "; no action needed.",
          action: "Nothing to do.",
          suggests: null
        });
      }
    }

    return rules.filter(function (r) { return dismissedAdv.indexOf(r.id) === -1; });
  }

  function renderAdv() {
    var eng = prefs.engine;
    var D = currentData();
    var sourceLive = D.source === "live";
    var box = $("#advList");
    box.innerHTML = "";

    /* historical snapshot mode: re-render a stored digest */
    if (historyMode) {
      setText("#engStatus", "HISTORY · " + historyMode.date + " · GENERATED " + historyMode.at + " · " + (historyMode.source === "live" ? "LIVE" : "SNAPSHOT"));
      setSrcChip("#srcAdv", historyMode.source === "live");
      setText("#briefDigest", "BRIEF · " + historyMode.date + " · GENERATED " + historyMode.at + " · HISTORY");
      if (!historyMode.cards.length) {
        box.appendChild(el("div", "adv-empty", "This historical brief had no advisory cards."));
      } else {
        historyMode.cards.forEach(function (c) {
          var card = el("article", "advcard sev-" + c.sev);
          var head = el("div", "adv-head");
          head.appendChild(el("span", "adv-sev", c.sev));
          head.appendChild(el("span", "adv-title", c.title));
          card.appendChild(head);
          var foot = el("div", "adv-foot");
          foot.appendChild(el("span", "adv-basis", "BASIS · " + (historyMode.source === "live" ? "LIVE" : "SNAPSHOT")));
          foot.appendChild(el("span", "adv-cardid", "RULE " + String(c.id || "").toUpperCase().replace("-", " ")));
          card.appendChild(foot);
          box.appendChild(card);
        });
      }
      var back = el("button", "ghostlink hist-back", "← BACK TO LIVE BRIEF");
      back.type = "button";
      back.addEventListener("click", function () { historyMode = null; renderAdv(); renderHistory(); });
      box.appendChild(back);
      return;
    }

    if (!briefStamp) briefStamp = stampBrief();
    setText("#briefDigest", "BRIEF · " + briefStamp.date + " · GENERATED " + briefStamp.at);
    var enabledCount = Object.keys(eng.rules).filter(function (k) { return eng.rules[k]; }).length;
    setText("#engStatus", (sourceLive ? "LIVE ●" : "SNAPSHOT ◌") + " ENGINE " + (eng.on ? "ON" : "OFF") + " · " + enabledCount + " RULES" + (sourceLive ? " · POLL 4s" : ""));
    setSrcChip("#srcAdv", sourceLive);

    var rules = buildBrief();
    if (!rules.length) {
      var msg = eng.on
        ? "No advisory cards right now — nothing crosses your thresholds. Dismissed cards can be restored from Settings (Data · honesty → Reset)."
        : "Advisory engine is off (Settings → Advisory engine). Enable it to see rule cards.";
      box.appendChild(el("div", "adv-empty", msg));
      return;
    }
    rules.forEach(function (r) {
      var card = el("article", "advcard sev-" + r.sev);
      var head = el("div", "adv-head");
      head.appendChild(el("span", "adv-sev", r.sev));
      head.appendChild(el("span", "adv-title", r.title));
      var dis = el("button", "iconbtn adv-dismiss", "×");
      dis.type = "button";
      dis.setAttribute("aria-label", "Dismiss advisory: " + r.title);
      dis.addEventListener("click", function () {
        dismissedAdv.push(r.id);
        lsSet("dismissedAdv", dismissedAdv);
        renderAdv();
      });
      head.appendChild(dis);
      card.appendChild(head);
      card.appendChild(el("p", "adv-body", r.body));
      card.appendChild(el("p", "adv-action", r.action));
      var foot = el("div", "adv-foot");
      if (r.suggests) {
        var send = el("button", "adv-send", "SEND TO NOTES");
        send.type = "button";
        send.addEventListener("click", function () {
          addNote(r.suggests, true);
          send.textContent = "SENT ✓";
          send.disabled = true;
        });
        foot.appendChild(send);
      }
      foot.appendChild(el("span", "adv-basis", "BASIS · " + (sourceLive ? "LIVE" : "SNAPSHOT")));
      foot.appendChild(el("span", "adv-cardid", "RULE " + r.id.toUpperCase().replace("-", " ")));
      card.appendChild(foot);
      box.appendChild(card);
    });
  }

  /* ── brief digest history panel ── */
  function renderHistory() {
    var ul = $("#histList");
    if (!ul) return;
    var list = histGet();
    ul.innerHTML = "";
    if (!list.length) {
      ul.appendChild(el("li", "hist-empty", "No briefs recorded yet — open the advisory view to generate one."));
      return;
    }
    list.forEach(function (h) {
      var li = el("li");
      var on = !!(historyMode && historyMode.date === h.date && historyMode.at === h.at);
      var b = el("button", "histitem" + (on ? " on" : ""));
      b.type = "button";
      b.setAttribute("aria-label", "Re-render brief from " + h.date + " at " + h.at);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.innerHTML =
        '<span class="h-date">' + h.date + "</span>" +
        '<span class="h-at">' + h.at + "</span>" +
        '<span class="h-src">' + (h.source === "live" ? "LIVE" : "SNP") + "</span>" +
        '<span class="h-cards">' + h.cards.length + " CARD" + (h.cards.length === 1 ? "" : "S") + "</span>" +
        '<span class="h-titles">' + h.cards.map(function (c) { return c.title; }).join(" · ") + "</span>";
      b.addEventListener("click", function () {
        historyMode = { date: h.date, at: h.at, source: h.source, cards: h.cards };
        renderAdv();
        renderHistory();
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
  }

  /* ── advisory dismiss-all + persistent dismiss history (4.2.0) ── */
  function pushAdvHistory(rules, sourceLive) {
    rules.forEach(function (r) {
      advHist.push({ id: r.id, title: r.title, sev: r.sev, basis: sourceLive ? "LIVE" : "SNAPSHOT", at: Date.now() });
    });
    if (advHist.length > 200) advHist.splice(0, advHist.length - 200);
  }
  function dismissAllAdv() {
    var D = currentData();
    var rules = buildBrief();
    if (!rules.length) return 0;
    pushAdvHistory(rules, D.source === "live");
    rules.forEach(function (r) { dismissedAdv.push(r.id); });
    lsSet("dismissedAdv", dismissedAdv);
    lsSet("advHistory", advHist);
    renderAdv();
    renderAdvHistory();
    return rules.length;
  }
  function renderAdvHistory() {
    var n = $("#advHistCount");
    if (n) n.textContent = advHist.length + (advHist.length === 1 ? " entry" : " entries");
  }
  function clearAdvHistory() {
    advHist = [];
    lsSet("advHistory", advHist);
    renderAdvHistory();
  }
  window.__aosDismissAllAdv = dismissAllAdv;
  window.__aosAdvHistory = function () { return advHist.slice(); };

  /* ── export brief → .txt ── */
  function stamp() {
    var d = new Date();
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes());
  }
  function exportBrief() {
    var eng = prefs.engine;
    var D = currentData();
    var rules = buildBrief();
    var L = [];
    L.push("MERIDIAN — ADVISORY BRIEF");
    L.push("Generated: " + new Date().toString());
    L.push("Source: " + (D.source === "live" ? "LIVE BRIDGE (127.0.0.1:8730) — polled every 4 s" : "FROZEN SNAPSHOT (DEMO) — marked SNP"));
    L.push("Basis: every card below was evaluated on " + (D.source === "live" ? "LIVE bridge data" : "the marked SNAPSHOT dataset") + ".");
    L.push("Engine: " + (eng.on ? "ON" : "OFF") + " · " + rules.length + " rule card(s) shown");
    L.push("Rules: " + Object.keys(eng.rules).filter(function (k) { return eng.rules[k]; }).join(", "));
    L.push("Thresholds: RAM ≥ " + eng.ramPressurePct + "% · GPU ≤ " + eng.gpuTempC + " °C · Storage ≤ " + eng.storageUsedPct + "% · Battery ≥ " + eng.batteryLowPct + "%");
    L.push("");
    if (eng.on && rules.length) {
      rules.forEach(function (r) {
        L.push("[" + r.sev.toUpperCase() + "] " + r.title);
        L.push(r.body);
        L.push("Suggested action: " + r.action);
        L.push("");
      });
    } else if (eng.on) {
      L.push("No advisory cards currently — nothing crosses the configured thresholds.");
    } else {
      L.push("The advisory engine is disabled in Settings.");
    }
    L.push("— Meridian · NEO CLEAN · v4.2.0 — a quiet observatory. Advisories only; nothing here acts on the machine.");
    var text = L.join("\n");
    try {
      var blob = new Blob([text], { type: "text/plain" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "meridian-brief-" + stamp() + ".txt";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    } catch (e) { /* browser refused download; text still returned */ }
    return text;
  }
  window.__aosExportBrief = exportBrief;

  /* ── notes ── */
  function saveNotes() { lsSet("notes", notes); }
  function addNote(text, fromAdv) {
    var t = (text || "").trim();
    if (!t) return false;
    notes.push({ id: "n" + Date.now() + Math.floor(Math.random() * 999), text: t, done: false, ts: Date.now() });
    saveNotes();
    renderNotes();
    if (!fromAdv) { $("#noteInput").value = ""; $("#noteInput").focus(); }
    return true;
  }
  function renderNotes() {
    var list = $("#noteList");
    list.innerHTML = "";
    if (!notes.length) {
      list.appendChild(el("li", "note-empty", "No notes yet — write one above, or pull an advisory action here."));
    }
    notes.forEach(function (n) {
      var li = el("li", "note" + (n.done ? " done" : ""));
      var cb = el("input");
      cb.type = "checkbox";
      cb.checked = n.done;
      cb.setAttribute("aria-label", "Mark done: " + n.text);
      cb.addEventListener("change", function () { n.done = cb.checked; saveNotes(); renderNotes(); });
      var txt = el("span", "note-text", n.text);
      var ts = el("span", "note-ts", new Date(n.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      var del = el("button", "iconbtn note-del", "×");
      del.type = "button";
      del.setAttribute("aria-label", "Delete note: " + n.text);
      del.addEventListener("click", function () {
        notes = notes.filter(function (x) { return x.id !== n.id; });
        saveNotes(); renderNotes();
      });
      li.appendChild(cb); li.appendChild(txt); li.appendChild(ts); li.appendChild(del);
      list.appendChild(li);
    });
    var done = notes.filter(function (n) { return n.done; }).length;
    setText("#noteCounter", notes.length ? done + " of " + notes.length + " done" : "EMPTY");
  }

  /* ── focus session overlay ── */
  var focus = { open: false, metric: prefs.focusMetric, running: false, startTs: 0, pausedAt: 0, elapsed: 0 };
  function focusMetric() {
    var D = currentData();
    switch (focus.metric) {
      case "cpu": return { pct: D.cpu.pct, sub: D.cpu.cores + " cores" + (D.source === "live" && D.cpu.freqGHz != null ? " · " + D.cpu.freqGHz + " GHz" : "") };
      case "gpu": return D.gpu ? { pct: D.gpu.util, sub: D.gpu.tempC + " °C · " + D.gpu.pwrW + " W" } : { pct: null, sub: "no GPU data (N/A)" };
      default: return { pct: D.ram.pct, sub: D.ram.usedGB + " / " + D.ram.totalGB + " GB" };
    }
  }
  function renderFocus() {
    if (!focus.open) return;
    var m = focusMetric();
    if (m.pct === null) {
      setHTML("#focusVal", "N/A");
      setBar($("#focusBar"), 0);
    } else {
      setHTML("#focusVal", fmtPct(m.pct) + "<small>%</small>");
      setBar($("#focusBar"), m.pct);
    }
    setText("#focusSub", m.sub);
    setSrcChip("#srcFocus", currentData().source === "live");
    var sel = $('input[name="focusMetric"][value="' + focus.metric + '"]');
    if (sel) sel.checked = true;
    var t = focus.elapsed + (focus.running ? (Date.now() - focus.startTs) : 0);
    var mins = Math.floor(t / 60000), secs = Math.floor((t % 60000) / 1000);
    setText("#focusTime", pad(mins) + ":" + pad(secs));
    var btn = $("#focusToggle");
    if (btn) {
      btn.textContent = focus.running ? "PAUSE" : (focus.elapsed || focus.pausedAt ? "RESUME" : "START");
      btn.setAttribute("aria-pressed", focus.running ? "true" : "false");
    }
  }
  function focusTick() { if (focus && focus.open && focus.running) renderFocus(); }
  function openFocus() {
    focus.open = true;
    $("#focusOverlay").hidden = false;
    renderFocus();
    var sel = $('input[name="focusMetric"][value="' + focus.metric + '"]');
    if (sel) sel.focus();
  }
  function closeFocus() {
    focus.open = false;
    $("#focusOverlay").hidden = true;
  }
  function toggleFocusTimer() {
    if (focus.running) {
      focus.elapsed += Date.now() - focus.startTs;
      focus.running = false;
    } else {
      focus.startTs = Date.now();
      focus.running = true;
    }
    renderFocus();
  }
  function resetFocusTimer() {
    focus.running = false; focus.elapsed = 0; focus.pausedAt = 0;
    renderFocus();
  }

  /* ── settings ── */
  function applyPrefs() {
    document.body.setAttribute("data-density", prefs.density);
    if (prefs.motion === "off") document.body.classList.add("no-anim");
    else document.body.classList.remove("no-anim");
    var rad = { density: prefs.density, motion: prefs.motion, zone: prefs.zone };
    Object.keys(rad).forEach(function (k) {
      var r = $('input[name="' + k + '"][value="' + rad[k] + '"]');
      if (r) r.checked = true;
    });
    $("#briefOnLoad").checked = !!prefs.briefOnLoad;

    /* advisory engine */
    var eng = prefs.engine;
    $("#engineOn").checked = !!eng.on;
    Object.keys(eng.rules).forEach(function (k) {
      var c = $("#rule-" + k);
      if (c) c.checked = !!eng.rules[k];
    });
    $("#thrRam").value = eng.ramPressurePct;
    $("#thrGpu").value = eng.gpuTempC;
    $("#thrSto").value = eng.storageUsedPct;
    $("#thrBatt").value = eng.batteryLowPct;

    var fsel = $('input[name="focusMetric"][value="' + prefs.focusMetric + '"]');
    if (fsel) fsel.checked = true;
    tick();
  }
  function bindSettings() {
    $$(".seg").forEach(function (grp) {
      grp.addEventListener("change", function (e) {
        var r = e.target;
        if (r.type !== "radio") return;
        if (r.name === "focusMetric") {
          prefs.focusMetric = r.value;
          focus.metric = r.value;
          savePrefs();
          renderFocus();
          return;
        }
        prefs[r.name] = r.value;
        savePrefs();
        applyPrefs();
      });
    });
    $("#briefOnLoad").addEventListener("change", function () {
      prefs.briefOnLoad = this.checked;
      savePrefs();
    });
    $("#engineOn").addEventListener("change", function () {
      prefs.engine.on = this.checked;
      savePrefs();
      renderAdv();
    });
    $$(".rulechips input[type=checkbox]").forEach(function (c) {
      c.addEventListener("change", function () {
        var id = c.id.replace("rule-", "");
        prefs.engine.rules[id] = c.checked;
        savePrefs();
        renderAdv();
      });
    });
    [["thrRam", "ramPressurePct"], ["thrGpu", "gpuTempC"], ["thrSto", "storageUsedPct"], ["thrBatt", "batteryLowPct"]].forEach(function (pair) {
      var input = $("#" + pair[0]);
      if (!input) return;
      input.addEventListener("input", function () {
        var v = parseInt(input.value, 10);
        if (isNaN(v)) return;
        var lo = parseInt(input.min, 10) || 0, hi = parseInt(input.max, 10) || 100;
        prefs.engine[pair[1]] = clamp(v, lo, hi);
        savePrefs();
        renderAdv();
      });
    });
    $("#resetPrefs").addEventListener("click", function () {
      prefs = Object.assign({}, DEFAULT_PREFS);
      prefs.engine = normalizeEngine(null);
      savePrefs();
      applyPrefs();
      renderAdv();
      dismissedAdv = [];
      lsSet("dismissedAdv", dismissedAdv);
      var btn = this;
      btn.textContent = "DEFAULTS RESTORED";
      setTimeout(function () { btn.textContent = "RESET"; }, 1800);
    });
  }

  /* ── help dialog ── */
  function openHelp() { $("#helpDialog").showModal(); }
  function closeHelp() { if ($("#helpDialog").open) $("#helpDialog").close(); }

  /* ── keyboard ── */
  document.addEventListener("keydown", function (e) {
    var tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
    var typing = tag === "input" || tag === "textarea";
    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!typing && !$("#view-processes").hidden) {
        e.preventDefault();
        $("#procSearch").focus();
      }
    }
    if (e.key === "f" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!typing) {
        e.preventDefault();
        if (focus.open) closeFocus(); else openFocus();
      }
    }
    if (e.key === "Escape") {
      if (focus.open) { closeFocus(); e.preventDefault(); return; }
      if ($("#helpDialog").open) { closeHelp(); e.preventDefault(); return; }
      if (document.activeElement === $("#procSearch") && procQuery) {
        procQuery = ""; $("#procSearch").value = ""; renderProcs(); e.preventDefault(); return;
      }
      if (!$("#procdetail").hidden) { closeDetail(); e.preventDefault(); }
    }
  });

  /* ── wiring ── */
  function wire() {
    $$(".dock button").forEach(function (b) {
      b.addEventListener("click", function () { showView(b.getAttribute("data-view")); });
    });
    $("#gotoProcs").addEventListener("click", function () { showView("processes"); });

    var search = $("#procSearch");
    search.addEventListener("input", function () {
      procQuery = search.value.trim();
      selectedProc = null; $("#procdetail").hidden = true;
      renderProcs();
    });

    $$(".chip").forEach(function (c) {
      c.addEventListener("click", function () {
        procFilter = c.getAttribute("data-filter");
        $$(".chip").forEach(function (x) {
          var on = x === c;
          x.classList.toggle("on", on);
          x.setAttribute("aria-pressed", on ? "true" : "false");
        });
        renderProcs();
      });
    });

    $("#sortMem").addEventListener("click", function () {
      if (procSort === "mem") { memAsc = !memAsc; }
      else { procSort = "mem"; memAsc = false; }
      $("#sortName").setAttribute("aria-pressed", "false");
      this.setAttribute("aria-pressed", "true");
      this.textContent = "MEMORY " + (memAsc ? "↑" : "↓");
      renderProcs();
    });
    $("#sortName").addEventListener("click", function () {
      procSort = "name"; memAsc = false;
      $("#sortMem").setAttribute("aria-pressed", "false");
      $("#sortMem").textContent = "MEMORY ↓";
      this.setAttribute("aria-pressed", "true");
      renderProcs();
    });

    $("#detailClose").addEventListener("click", closeDetail);

    $("#noteForm").addEventListener("submit", function (e) {
      e.preventDefault();
      addNote($("#noteInput").value);
    });
    $("#clearDone").addEventListener("click", function () {
      notes = notes.filter(function (n) { return !n.done; });
      saveNotes(); renderNotes();
    });

    $("#helpBtn").addEventListener("click", openHelp);
    $("#helpBtn2").addEventListener("click", openHelp);
    $("#helpClose").addEventListener("click", closeHelp);

    $("#exportBrief").addEventListener("click", function () {
      exportBrief();
      var btn = this;
      btn.textContent = "EXPORTED ✓";
      setTimeout(function () { btn.textContent = "EXPORT BRIEF (.TXT)"; }, 1800);
    });
    $("#dismissAll").addEventListener("click", function () {
      dismissAllAdv();
      var btn = this;
      btn.textContent = "DISMISSED ALL ✓";
      setTimeout(function () { btn.textContent = "DISMISS ALL"; }, 1800);
    });
    $("#clearAdvHist").addEventListener("click", clearAdvHistory);

    $("#histClear").addEventListener("click", function () {
      histSet([]);
      historyMode = null;
      renderHistory();
      renderAdv();
    });

    /* focus overlay */
    $("#focusClose").addEventListener("click", closeFocus);
    $("#focusToggle").addEventListener("click", toggleFocusTimer);
    $("#focusReset").addEventListener("click", resetFocusTimer);
    $("#focusOverlay").addEventListener("click", function (e) {
      if (e.target === this) closeFocus();
    });

    bindSettings();
  }

  /* ── init ── */
  function init() {
    applyPrefs();
    markSource();
    renderPreview();
    renderProcs();
    renderAdv();
    renderHistory();
    renderNotes();
    renderAdvHistory();
    wire();
    showView(initialView(), false);
    document.body.classList.add("ready");
    settleBars(document);
    requestAnimationFrame(function () { /* rAF (if it ever fires) is no longer required for bars */ });
    setInterval(tick, 1000);
  }

  /* ── SELF-TEST (T12) ── */
  window.__aosSelfTest = async function () {
    var results = { interactions: [] };
    var pass = function (id) { results.interactions.push({ id: id, passed: true }); };
    var fail = function (id, why) { results.interactions.push({ id: id, passed: false, why: why }); };

    /* consoleClean: no page errors captured since load */
    results.consoleClean = __pageErrors.length === 0;
    if (!results.consoleClean) results.consoleErrors = __pageErrors.slice();

    /* fontsLoaded */
    try {
      await document.fonts.ready;
      results.fontsLoaded =
        document.fonts.check("12px Rajdhani") &&
        document.fonts.check("700 12px Rajdhani") &&
        document.fonts.check('12px "Share Tech Mono"');
    } catch (e) { results.fontsLoaded = false; }

    /* realDataPresent: constants intact + DOM shows real numbers (live or snapshot) */
    var t = TELEMETRY;
    var snapOk =
      t.cpu.util === 42 && t.cpu.cores === 16 &&
      t.ram.util === 76 && t.ram.usedGB === 12.2 && t.ram.totalGB === 16 &&
      t.gpu.util === 0 && t.gpu.vramTotalMB === 8151 && t.gpu.tempC === 63 &&
      t.gpu.watts === 8.4 && t.gpu.driver === "621.14" &&
      t.storage.usedGB === 337 && t.storage.freeGB === 140 && t.storage.totalGB === 477 &&
      t.battery.level === 79 && t.battery.charging === true &&
      t.uptime === "3h 04m" && t.hostname === "DESKTOP-J8ETEV0" &&
      t.processes.length === 3;
    var numIn = function (sel) { var n = $(sel); return !!(n && /\d/.test(n.textContent)); };
    var domOk;
    if (liveActive) {
      domOk = numIn("#cpuVal") && numIn("#ramVal") && numIn("#gpuVal") && numIn("#stoVal") &&
        ($("#sysHost").textContent.trim().length > 0) && ($("#sysUptime").textContent.trim().length > 0);
    } else {
      domOk =
        $("#metric-cpu").textContent.indexOf("42") !== -1 &&
        $("#metric-ram").textContent.indexOf("76") !== -1 &&
        $("#metric-gpu").textContent.indexOf("0") !== -1 &&
        $("#metric-storage").textContent.indexOf("337") !== -1 &&
        document.body.textContent.indexOf("DESKTOP-J8ETEV0") !== -1;
    }
    results.realDataPresent = snapOk && domOk;

    /* honesty: every metric surface carries a source chip, every advisory
       card carries a basis stamp — and chips agree with the actual source */
    var chipOK = ["#srcCpu", "#srcRam", "#srcGpu", "#srcSto", "#srcSys", "#srcPwr", "#srcNet", "#srcAdv", "#srcProcs"].every(function (sel) {
      var n = $(sel);
      return !!(n && /LIVE|SNAPSHOT/.test(n.textContent));
    });
    var cards = $$(".advcard");
    var advBasisOK = cards.every(function (c) {
      return c.querySelector(".adv-basis") && /BASIS · (LIVE|SNAPSHOT)/.test(c.querySelector(".adv-basis").textContent);
    });
    var sourceAgree = document.body.getAttribute("data-src") === (currentData().source === "live" ? "live" : "snapshot");
    results.honesty = chipOK && advBasisOK && sourceAgree;

    /* localStorageWorks */
    var lsOk = false;
    try {
      var probe = "neoClean.selftest.probe";
      localStorage.setItem(probe, "1");
      lsOk = localStorage.getItem(probe) === "1";
      localStorage.removeItem(probe);
    } catch (e) { lsOk = false; }
    results.localStorageWorks = lsOk;

    /* responsiveOK */
    var doc = document.documentElement;
    results.responsiveOK = doc.scrollWidth <= window.innerWidth + 1;

    /* keyboardOK */
    var bad = [];
    $$("button, input").forEach(function (n) {
      if (n.disabled) return;
      if (n.tabIndex === -1) bad.push(n.className || n.tagName);
    });
    var viewBefore = $("#view-processes").hidden;
    showView("processes", false);
    $("#procSearch").focus();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true }));
    var shortcutOk = document.activeElement === $("#procSearch");
    showView(viewBefore ? "overview" : "processes", false);
    results.keyboardOK = bad.length === 0 && shortcutOk;

    /* helpExists */
    results.helpExists = !!$("#helpDialog") && $("#helpDialog").textContent.indexOf("demo") !== -1;

    /* ── real interaction tests ── */
    var restored = { lastView: lsGet("lastView", "overview") };
    var engBefore = JSON.stringify(prefs.engine);
    var focusBefore = prefs.focusMetric;
    try {
      /* 1 · view switch */
      showView("processes", false);
      if (!$("#view-processes").hidden) pass("view-switch"); else fail("view-switch");

      /* 2 · search filtering */
      var s = $("#procSearch");
      s.value = "edge";
      s.dispatchEvent(new Event("input", { bubbles: true }));
      if ($$("#proclist .proc").length >= 1 && $("#proclist").textContent.indexOf("edge") !== -1) pass("search-filter");
      else fail("search-filter", "expected ≥1 row for 'edge'");
      s.value = ""; s.dispatchEvent(new Event("input", { bubbles: true }));

      /* 3 · kind filter chip */
      var chip = $('.chip[data-filter="browser"]');
      chip.click();
      var browserRows = $$("#proclist .proc").filter(function (r) { return r.textContent.indexOf("edge") !== -1 || r.textContent.indexOf("chrome") !== -1; }).length;
      if ($$("#proclist .proc").length >= 1 && browserRows >= 1) pass("kind-filter");
      else fail("kind-filter", "expected browser-kind rows");
      $('.chip[data-filter="all"]').click();

      /* 4 · sort toggle (source-agnostic: order must flip) */
      var parseMem = function (s) {
        var m = (s || "").match(/([\d.]+)\s*(MB|GB)/i);
        if (!m) return 0;
        var v = parseFloat(m[1]);
        return m[2].toUpperCase() === "GB" ? v * 1024 : v;
      };
      var memRows = function () {
        return Array.prototype.slice.call(document.querySelectorAll("#proclist .proc .p-mem")).map(function (n) { return parseMem(n.textContent); });
      };
      var rowsBefore = memRows();
      $("#sortMem").click();
      var rowsAfter = memRows();
      var flipped = rowsBefore.length >= 2 && rowsAfter.length === rowsBefore.length &&
        (rowsBefore[0] !== rowsAfter[0] || rowsBefore[rowsBefore.length - 1] !== rowsAfter[rowsAfter.length - 1]);
      if (flipped) pass("sort-toggle");
      else fail("sort-toggle", "sort should flip the order");
      $("#sortMem").click();

      /* 5 · process detail */
      var firstRowName = $("#proclist .proc .p-id b");
      var firstName = firstRowName ? firstRowName.textContent : "";
      $("#proclist .proc").click();
      if (!$("#procdetail").hidden && firstName && $("#pdBody").textContent.indexOf(firstName) !== -1) pass("proc-detail");
      else fail("proc-detail", "detail should open showing " + firstName);
      $("#detailClose").click();

      /* 6 · notes add / toggle / delete */
      var notesBefore = JSON.stringify(notes);
      var added = addNote("__selftest__ note");
      if (added && notes.some(function (n) { return n.text === "__selftest__ note"; })) {
        var cb = $('.note input[type="checkbox"][aria-label="Mark done: __selftest__ note"]');
        if (cb) cb.click();
        var doneOk = notes.filter(function (n) { return n.text === "__selftest__ note"; })[0].done === true;
        notes = JSON.parse(notesBefore);
        saveNotes(); renderNotes();
        if (doneOk) pass("notes-add-toggle"); else fail("notes-add-toggle");
      } else fail("notes-add-toggle");

      /* 7 · advisory dismiss */
      var dismissedBefore = dismissedAdv.slice();
      var card = $(".advcard");
      if (card) {
        var cardTitle = card.querySelector(".adv-title").textContent;
        card.querySelector(".adv-dismiss").click();
        var titles = $$(".advcard .adv-title").map(function (n) { return n.textContent; });
        if (titles.indexOf(cardTitle) === -1) pass("advisory-dismiss");
        else fail("advisory-dismiss");
        dismissedAdv = dismissedBefore;
        lsSet("dismissedAdv", dismissedAdv);
        renderAdv();
      } else fail("advisory-dismiss", "no advisory card present");

      /* 8 · settings persist */
      var zoneBefore = prefs.zone;
      var utcRadio = $('input[name="zone"][value="utc"]');
      utcRadio.checked = true;
      utcRadio.dispatchEvent(new Event("change", { bubbles: true }));
      if (prefs.zone === "utc" && zoneLabel.textContent === "UTC" && lsGet("prefs", {}).zone === "utc") pass("settings-persist");
      else fail("settings-persist");
      prefs.zone = zoneBefore;
      savePrefs();
      applyPrefs();

      /* 9 · focus overlay open/close + metric switch */
      var ae = document.activeElement;
      if (ae && ae.blur) ae.blur();
      document.body.focus();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "f", bubbles: true, cancelable: true }));
      if (!focus.open || $("#focusOverlay").hidden) fail("focus-overlay", "overlay did not open");
      else {
        var cpuRadio = $('input[name="focusMetric"][value="cpu"]');
        cpuRadio.checked = true;
        cpuRadio.dispatchEvent(new Event("change", { bubbles: true }));
        if (focus.metric === "cpu" && /\d|N\/A/.test($("#focusVal").textContent)) pass("focus-overlay");
        else fail("focus-overlay", "metric switch failed");
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      }
      prefs.focusMetric = focusBefore;
      savePrefs();

      /* 10 · advisory engine rule toggle persists */
      var ruleId = "gpu-quiet";
      var ruleBefore = prefs.engine.rules[ruleId];
      var ruleCb = $("#rule-" + ruleId);
      ruleCb.checked = !ruleBefore;
      ruleCb.dispatchEvent(new Event("change", { bubbles: true }));
      if (prefs.engine.rules[ruleId] === !ruleBefore && lsGet("prefs", {}).engine.rules[ruleId] === !ruleBefore) pass("adv-rule-toggle");
      else fail("adv-rule-toggle");
      ruleCb.checked = ruleBefore;
      ruleCb.dispatchEvent(new Event("change", { bubbles: true }));

      /* 11 · threshold affects the brief */
      var thr = $("#thrRam");
      var thrBefore = prefs.engine.ramPressurePct;
      thr.value = "1";
      thr.dispatchEvent(new Event("input", { bubbles: true }));
      var memCard = $$(".advcard .adv-title").some(function (n) { return n.textContent.indexOf("Memory is running warm") !== -1; });
      if (memCard) pass("adv-threshold"); else fail("adv-threshold", "mem-pressure card should appear at threshold 1%");
      thr.value = String(thrBefore);
      thr.dispatchEvent(new Event("input", { bubbles: true }));

      /* 12 · export brief */
      var exported = exportBrief();
      if (typeof exported === "string" && exported.indexOf("MERIDIAN — ADVISORY BRIEF") !== -1 && exported.indexOf("v4.2.0") !== -1) pass("export-brief");
      else fail("export-brief", "export text malformed");

      /* 13 · brief digest records a dated entry into meridian.briefs */
      var histBefore = histGet();
      histSet([]);
      recordBrief();
      var histNow = histGet();
      var recOk = histNow.length === 1 && !!histNow[0].date && !!histNow[0].at &&
        Array.isArray(histNow[0].cards) && (histNow[0].source === "live" || histNow[0].source === "snapshot");
      if (recOk) pass("brief-history"); else fail("brief-history", "recordBrief should persist one dated digest");
      histSet(histBefore);

      /* 14 · history item re-renders the stored snapshot */
      var synth = { date: "2000-01-01", at: "00:00", source: "snapshot", cards: [{ id: "mem-pressure", sev: "notice", title: "Memory is running warm" }] };
      historyMode = synth;
      renderAdv();
      var restOk = $("#advList").textContent.indexOf("Memory is running warm") !== -1 &&
        $("#advList").textContent.indexOf("BACK TO LIVE BRIEF") !== -1 &&
        $("#briefDigest").textContent.indexOf("HISTORY") !== -1;
      historyMode = null;
      renderAdv();
      if (restOk) pass("brief-restore"); else fail("brief-restore", "history card should re-render the stored snapshot");

      /* 15 · advisory dismiss-all writes a persistent dismiss history */
      var dHistBefore = advHist.slice();
      var disBefore = dismissedAdv.slice();
      var shownTitles = $$(".advcard .adv-title").map(function (n) { return n.textContent; });
      var nEvents = dismissAllAdv();
      var newEntries = advHist.slice().filter(function (h) { return dHistBefore.indexOf(h) === -1; }).length;
      var titlesNow = $$(".advcard .adv-title").map(function (n) { return n.textContent; });
      var gone = shownTitles.every(function (t) { return titlesNow.indexOf(t) === -1; });
      var histOk = newEntries >= nEvents && nEvents > 0;
      if (histOk && gone) pass("advisory-dismiss-all");
      else fail("advisory-dismiss-all", "dismiss-all should remove cards and write history");
      advHist = dHistBefore;
      lsSet("advHistory", advHist);
      dismissedAdv = disBefore;
      lsSet("dismissedAdv", dismissedAdv);
      renderAdv();
      renderAdvHistory();
    } catch (err) {
      fail("interactions-run", String(err && err.message || err));
    }
    prefs.engine = JSON.parse(engBefore);
    savePrefs();
    renderAdv();
    showView(restored.lastView, false);

    results.productName = "Meridian";
    results.version = "4.2.0";
    return results;
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else init();
})();
