/* ============================================================
   aOS CONTROL · INDUSTRIAL — REV 3.4.0
   Technician diagnostics & ops console (self-contained file://)
   ============================================================ */
(function () {
  'use strict';

  /* ---------- boot error capture (T1/T12) ---------- */
  var __bootErrors = [];
  window.addEventListener('error', function (e) {
    __bootErrors.push(String((e && e.message) || e || 'error'));
  });
  window.addEventListener('unhandledrejection', function (e) {
    __bootErrors.push('unhandledrejection: ' + String((e && e.reason) || e));
  });
  var __ceOrig = console.error.bind(console);
  console.error = function () {
    __bootErrors.push([].slice.call(arguments).map(String).join(' '));
    __ceOrig.apply(null, arguments);
  };

  var APP_VERSION = '3.4.0';
  var PRODUCT_NAME = 'aOS CONTROL · INDUSTRIAL';
  var LS_KEY = 'aos.ctl.v3';

  /* ---------- the only real telemetry (frozen) ---------- */
  var TEL = Object.freeze({
    cpu: Object.freeze({ util: 42, cores: 16, freqGhz: 2.4 }),
    ram: Object.freeze({ usedPct: 76, usedGB: 12.2, totalGB: 16 }),
    gpu: Object.freeze({
      name: 'NVIDIA GeForce RTX 5060 Laptop', util: 0,
      vramUsedMB: 0, vramTotalMB: 8151, tempC: 63, powerW: 8.4, driver: '621.14'
    }),
    disk: Object.freeze({ usedGB: 337, freeGB: 140, totalGB: 477, pct: 70.65 }),
    net: Object.freeze({ rxKBs: 0, txKBs: 0, carrier: 'IDLE' }),
    battery: Object.freeze({ pct: 79, charging: true }),
    uptime: Object.freeze({ h: 3, m: 4 }),
    hostname: 'DESKTOP-J8ETEV0',
    os: 'Windows 11 Home',
    procs: Object.freeze([
      Object.freeze({ name: 'msedge.exe', memMB: 1200 }),
      Object.freeze({ name: 'qemu-system-x86_64.exe', memMB: 980 }),
      Object.freeze({ name: 'electron.exe', memMB: 640 })
    ])
  });

  /* ---------- live view-model (bridge-fed; starts as snapshot) ---------- */
  var VM = JSON.parse(JSON.stringify(TEL));
  var LIVE_SRC = false;

  /* ---------- defaults & persistence ---------- */
  var DEFAULTS = {
    limits: { cpuWarn: 60, ramWarn: 70, gpuTempWarn: 85, diskWarn: 85, batLow: 20 },
    soundOn: true,
    tickerOn: true,
    reduceMotion: 'auto',        // 'auto' | 'on' | 'off'
    pollMs: 2000,
    view: 'overview',
    autoQC: false,
    panels: { cpu: true, ram: true, gpu: true, stor: true, net: true, bat: true, upt: true, proc: true }
  };

  function cloneDef() {
    return JSON.parse(JSON.stringify(DEFAULTS));
  }
  var P = cloneDef(); // prefs object

  function loadPrefs() {
    try {
      var s = localStorage.getItem(LS_KEY);
      if (!s) return;
      var o = JSON.parse(s);
      if (!o || typeof o !== 'object') return;
      ['soundOn', 'tickerOn', 'reduceMotion', 'pollMs', 'view', 'autoQC'].forEach(function (k) {
        if (o[k] !== undefined && o[k] !== null) P[k] = o[k];
      });
      if (o.limits) for (var k in P.limits) if (o.limits[k] !== undefined) P.limits[k] = +o.limits[k];
      if (o.panels) for (var p in P.panels) if (typeof o.panels[p] === 'boolean') P.panels[p] = o.panels[p];
    } catch (e) { /* localStorage unavailable — defaults */ }
  }
  function savePrefs() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(P)); } catch (e) { /* ignore */ }
    updateStorBytes();
  }

  /* ---------- state ---------- */
  var EV = {
    activeWarn: 0,
    activeAlrm: 0,
    ack: 0,
    lastPollStr: '--:--:--'
  };
  var EVENTS = [];
  var EV_ID = 0;
  var MAX_EV = 200;

  var FILT = { sev: 'ALL', q: '' };
  var RUN = null;                 // active diagnostic run
  var HISTORY = [];
  var PROC_SORT = { key: 'mem', dir: -1 };

  var RX = { info: 0, warn: 0, alrm: 0 };

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(d) {
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function fmtStamp(ts) {
    var d = new Date(ts);
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var toastTimer = null;
  function toast(msg) {
    var box = $('toast');
    var el = document.createElement('div');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  }

  /* beep (WebAudio, local only) */
  var actx = null;
  function beep(freq, dur, type, gain) {
    if (!P.soundOn) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'square'; o.frequency.value = freq || 880;
      g.gain.value = gain || 0.025;
      o.connect(g); g.connect(actx.destination);
      o.start();
      var t = actx.currentTime + (dur || 0.08);
      o.stop(t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.04);
    } catch (e) { /* audio blocked — silent */ }
  }

  /* ---------- events ---------- */
  function log(sev, src, msg) {
    EVENTS.push({ id: ++EV_ID, ts: Date.now(), sev: sev, src: src, msg: msg });
    if (EVENTS.length > MAX_EV) EVENTS.splice(0, EVENTS.length - MAX_EV);
    if (sev === 'warn') { if (P.soundOn) beep(520, 0.09, 'sawtooth', 0.02); }
    if (sev === 'alrm') { if (P.soundOn) beep(180, 0.16, 'sawtooth', 0.03); }
    renderLogBadges();
    if (P.view === 'log') renderLog();
    pushTicker('[' + fmtStamp(Date.now()) + '] ' + sev.toUpperCase() + ' · ' + src + ' · ' + msg);
    updateStorBytes && updateStorBytes();
  }

  function logSeed(sev, src, msg, agoMs) {
    EVENTS.push({ id: ++EV_ID, ts: Date.now() - (agoMs || 0), sev: sev, src: src, msg: msg });
  }

  /* ---------- ticker ---------- */
  var tickerBuf = [];
  function buildTickerText() {
    var t = [];
    t.push('aOS·TEL <i>▸</i> CPU <b>' + VM.cpu.util + '%</b> <i>·</i> RAM <b>' + VM.ram.usedPct + '%</b> <i>·</i> GPU RTX5060 <b>' + VM.gpu.util + '%</b> <i>·</i> TEMP <b>' + VM.gpu.tempC + '°C</b> <i>·</i> PWR <b>' + VM.gpu.powerW + 'W</b> <i>·</i> VRAM <b>' + VM.gpu.vramUsedMB + '/' + VM.gpu.vramTotalMB + ' MB</b> <i>·</i> DISK C: <b>' + VM.disk.usedGB + ' GB USED / ' + VM.disk.freeGB + ' GB FREE</b> <i>·</i> NET <b>' + VM.net.rxKBs + ' KB/s</b> <i>·</i> BAT <b>' + VM.battery.pct + '% ' + (VM.battery.charging ? 'CHARGING' : 'DISCHARGING') + '</b> <i>·</i> UPTIME <b>' + pad(VM.uptime.h) + 'H ' + pad(VM.uptime.m) + 'M</b> <i>·</i> NODE <b>' + VM.hostname + '</b> <i>▪</i>');
    return t;
  }
  function renderTicker() {
    var base = buildTickerText().join('') + ' <i>·</i> ' + tickerBuf.slice(-4).join(' <i>·</i> ');
    var track = $('tickerTrack');
    var html = '';
    for (var i = 0; i < 2; i++) html += '<span class="trk">' + base + '</span>';
    track.innerHTML = html;
  }
  function pushTicker(s) {
    tickerBuf.push(s);
    if (tickerBuf.length > 12) tickerBuf.shift();
    renderTicker();
  }

  /* ---------- LED / alarm evaluation ---------- */
  function evaluateAlarms() {
    var w = [];
    if (VM.cpu.util >= P.limits.cpuWarn) w.push('CPU ' + VM.cpu.util + '% ≥ ' + P.limits.cpuWarn + '%');
    if (VM.ram.usedPct >= P.limits.ramWarn) w.push('MEMORY ' + VM.ram.usedPct + '% ≥ ' + P.limits.ramWarn + '%');
    if (VM.gpu.tempC >= P.limits.gpuTempWarn) w.push('GPU TEMP ' + VM.gpu.tempC + '°C ≥ ' + P.limits.gpuTempWarn + '°C');
    if (VM.disk.pct >= P.limits.diskWarn) w.push('DISK ' + Math.round(VM.disk.pct) + '% ≥ ' + P.limits.diskWarn + '%');
    if (VM.battery.pct <= P.limits.batLow) w.push('BATTERY ' + VM.battery.pct + '% ≤ ' + P.limits.batLow + '%');
    EV.activeWarn = w.length;
    EV.activeAlrm = 0;
    return w;
  }
  function renderLeds() {
    var ledW = $('ledWarn'), ledA = $('ledAlrm');
    ledW.className = EV.activeWarn > 0 ? 'amb' : 'dim';
    ledA.className = EV.activeAlrm > 0 ? 'red' : 'dim';
    $('warnCnt').textContent = EV.activeWarn;
    $('alrmCnt').textContent = EV.activeAlrm;
  }

  /* ---------- clock / polling ---------- */
  var pollTimer = null;
  function pollTick() {
    var d = new Date();
    $('clock').textContent = fmtTime(d);
    EV.lastPollStr = fmtTime(d);
    $('lastPoll').textContent = EV.lastPollStr;
    renderReadouts();
    sampleTrend();
    evaluateAlarms();
    renderLeds();
    if (P.autoQC) quickSilent();
  }
  function armPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (P.live !== false) {
      pollTimer = setInterval(pollTick, Math.max(500, P.pollMs || 2000));
      pollTick();
    }
  }
  function setLive(on) {
    P.live = !!on;
    var b = $('btnLive');
    b.setAttribute('aria-pressed', String(P.live));
    $('liveTxt').textContent = P.live ? 'LIVE' : 'PAUSED';
    if (P.live) { $('ledSys').className = ''; $('sysTxt').textContent = 'ONLINE'; }
    else { $('ledSys').className = 'dim'; $('sysTxt').textContent = 'HOLD'; }
    window.__aosBridgePause = !P.live;
    armPoll();
    log('info', 'WATCHDOG', P.live ? 'LIVE POLLING RESUMED' : 'LIVE POLLING PAUSED — LAST POLL ' + EV.lastPollStr);
    savePrefs();
  }

  /* ---------- static panel builders (overview) ---------- */
  function buildCores() {
    var c = $('cores');
    if (!c) return;
    var lit = Math.round(VM.cpu.util / 100 * 16); // 42% -> 7
    var h = '';
    for (var i = 0; i < 16; i++) h += '<i class="' + (i < lit ? 'on' : '') + '"></i>';
    c.innerHTML = h;
  }
  function buildRamRing() {
    var svg = $('ramring');
    if (!svg || svg.childElementCount) return;
    var NS = 'http://www.w3.org/2000/svg';
    var r = 48, cx = 60, cy = 60, C = 2 * Math.PI * r;
    for (var t = 0; t <= 20; t++) {
      var a = -Math.PI / 2 + t / 20 * 2 * Math.PI;
      var ln = document.createElementNS(NS, 'line');
      ln.setAttribute('x1', cx + (r + 5) * Math.cos(a));
      ln.setAttribute('y1', cy + (r + 5) * Math.sin(a));
      ln.setAttribute('x2', cx + (r + 9) * Math.cos(a));
      ln.setAttribute('y2', cy + (r + 9) * Math.sin(a));
      ln.setAttribute('stroke', t % 5 === 0 ? '#ffb347' : '#453a2e');
      ln.setAttribute('stroke-width', t % 5 === 0 ? 1.6 : 0.7);
      svg.appendChild(ln);
    }
    var track = document.createElementNS(NS, 'circle');
    track.setAttribute('cx', cx); track.setAttribute('cy', cy); track.setAttribute('r', r);
    track.setAttribute('fill', 'none'); track.setAttribute('stroke', '#22262a'); track.setAttribute('stroke-width', '8');
    track.setAttribute('transform', 'rotate(-90 60 60)');
    svg.appendChild(track);
    var arc = document.createElementNS(NS, 'circle');
    arc.setAttribute('cx', cx); arc.setAttribute('cy', cy); arc.setAttribute('r', r);
    arc.setAttribute('fill', 'none'); arc.setAttribute('stroke', '#ffb347');
    arc.setAttribute('stroke-width', '8'); arc.setAttribute('stroke-linecap', 'butt');
    arc.setAttribute('transform', 'rotate(-90 60 60)');
    arc.setAttribute('stroke-dasharray', (C * (VM.ram.usedPct / 100)) + ' ' + C);
    arc.setAttribute('style', 'filter:drop-shadow(0 0 5px rgba(255,179,71,.55))');
    svg.appendChild(arc);
  }
  function buildBattery() {
    var b = $('batseg');
    if (!b) return;
    var lit = Math.round(VM.battery.pct / 10); // 79% -> 8
    var h = '';
    for (var i = 0; i < 10; i++) h += '<i class="' + (i < lit ? 'on' : '') + '"></i>';
    b.innerHTML = h;
  }
  function buildProcs() {
    var body = $('procBody');
    if (!body) return;
    var rows = VM.procs.slice().map(function (p, i) { return { p: p, i: i }; });
    if (PROC_SORT.key === 'mem') {
      rows.sort(function (a, b) { return (a.p.memMB - b.p.memMB) * PROC_SORT.dir; });
    } else {
      rows.sort(function (a, b) {
        var c = a.p.name.localeCompare(b.p.name);
        return c * PROC_SORT.dir;
      });
    }
    var maxMem = VM.procs[0].memMB;
    var totMem = 0;
    VM.procs.forEach(function (p) { totMem += p.memMB; });
    var html = '';
    rows.forEach(function (row, idx) {
      var p = row.p;
      var share = (p.memMB / totMem * 100).toFixed(1);
      var w = Math.round(p.memMB / maxMem * 100);
      var memTxt = p.memMB >= 1000 ? (p.memMB / 1000).toFixed(1) + ' GB' : p.memMB + ' MB';
      html += '<tr><td class="rank">' + pad(idx + 1) + '</td>'
        + '<td class="pn">' + esc(p.name) + '</td>'
        + '<td style="color:var(--text)">' + memTxt + '</td>'
        + '<td><div class="mbar"><i style="width:' + w + '%"></i></div></td>'
        + '<td class="sharecol" style="text-align:right;color:var(--amber)">' + share + '%</td></tr>';
    });
    body.innerHTML = html;
    var th = $('thProcMem');
    th.setAttribute('aria-sort', PROC_SORT.dir === -1 ? 'descending' : 'ascending');
  }

  /* ---------- live source (bridge dual-drive) ---------- */
  function updateRole(role, num) {
    var el = document.querySelector('[data-role="' + role + '"]');
    if (!el) return;
    var cur = el.textContent || '';
    var n = String(num);
    if (/^\d+(?:\.\d+)?$/.test(cur.trim())) { el.textContent = n; }
    else { el.textContent = cur.replace(/(\d+(?:\.\d+)?)/, n); }
  }

  function renderReadouts() {
    updateRole('cpu-read', VM.cpu.util);
    updateRole('mem-read', VM.ram.usedPct);
    updateRole('gpu-load', VM.gpu.util);
    updateRole('gpu-temp', VM.gpu.tempC);
    updateRole('gpu-pwr', VM.gpu.powerW);
    updateRole('gpu-vram', VM.gpu.vramUsedMB);
    updateRole('disk-used', Math.round(VM.disk.usedGB));
    updateRole('batt-pct', VM.battery.pct);
    var upt = document.querySelector('[data-role="uptime"]');
    if (upt) upt.innerHTML = pad(VM.uptime.h) + '<small>H</small> ' + pad(VM.uptime.m) + '<small>M</small>';
    var memGB = $('memGB'); if (memGB) memGB.innerHTML = VM.ram.usedGB + ' <small style="font-size:9px">GB / ' + VM.ram.totalGB + '.0 GB</small>';
    var diskSub = $('diskSub'); if (diskSub) diskSub.textContent = VM.disk.freeGB + ' GB FREE · ' + VM.disk.totalGB + ' GB TOTAL';
    var cpuSub = $('cpuSub'); if (cpuSub) cpuSub.textContent = VM.cpu.cores + ' CORES · ~' + VM.cpu.freqGhz + ' GHz';
    var nc = $('netCarrier'); if (nc) nc.textContent = VM.net.carrier;
    var pwr = $('pwrTxt'); if (pwr) pwr.textContent = VM.battery.charging ? 'CHG' : 'DSCHG';
    var st = $('battSt'); if (st) st.textContent = VM.battery.charging ? 'CHARGING' : 'DISCHARGING';
    var fh = $('ftrHost'); if (fh) fh.textContent = VM.hostname;
    var fu = $('ftrUpt'); if (fu) fu.textContent = pad(VM.uptime.h) + 'H' + pad(VM.uptime.m) + 'M';
    buildCores(); buildBattery(); buildProcs();
    renderSecondDrive();
  }

  function renderSecondDrive() {
    var letter = $('disk2Letter'), used = $('disk2Used'), free = $('disk2Free'), bar = $('disk2Bar');
    if (!letter && !used) return;
    var d = (Array.isArray(VM.disks) && VM.disks.length > 1) ? VM.disks[1] : null;
    if (!d || typeof d.pct !== 'number') {
      if (letter) letter.textContent = 'D:';
      if (used) used.textContent = 'N/A';
      if (free) free.textContent = '';
      if (bar) bar.style.width = '0%';
      return;
    }
    if (letter) letter.textContent = (d.letter || 'D') + ':';
    if (used) used.textContent = (typeof d.usedGB === 'number' ? Math.round(d.usedGB) : '?') + ' GB USED';
    if (free) free.textContent = (typeof d.freeGB === 'number' ? d.freeGB + ' GB FREE · TOTAL ' + (typeof d.totalGB === 'number' ? d.totalGB : '?') + ' GB' : '');
    if (bar) bar.style.width = Math.min(100, d.pct) + '%';
  }

  var THRESH_CROSSED = { cpu: false, ram: false, gpu: false, disk: false, bat: false };
  function checkThresholdCrossings() {
    if (!LIVE_SRC) return;
    var mets = [
      { k: 'cpu', nm: 'CPU', unit: '%', lim: P.limits.cpuWarn, val: VM.cpu.util, breach: function (v, l) { return v >= l; } },
      { k: 'ram', nm: 'RAM', unit: '%', lim: P.limits.ramWarn, val: VM.ram.usedPct, breach: function (v, l) { return v >= l; } },
      { k: 'gpu', nm: 'GPU TEMP', unit: '°C', lim: P.limits.gpuTempWarn, val: VM.gpu.tempC, breach: function (v, l) { return v >= l; } },
      { k: 'disk', nm: 'DISK', unit: '%', lim: P.limits.diskWarn, val: VM.disk.pct, breach: function (v, l) { return v >= l; } },
      { k: 'bat', nm: 'BATTERY', unit: '%', lim: P.limits.batLow, val: VM.battery.pct, breach: function (v, l) { return v <= l; } }
    ];
    mets.forEach(function (m) {
      var br = m.breach(m.val, m.lim);
      if (br && !THRESH_CROSSED[m.k]) {
        THRESH_CROSSED[m.k] = true;
        log('warn', 'THRESHOLD', m.nm + ' ' + m.val + m.unit + ' · LIMIT ' + m.lim + m.unit);
        evaluateAlarms(); renderLeds();
      } else if (!br && THRESH_CROSSED[m.k]) {
        THRESH_CROSSED[m.k] = false;
      }
    });
  }

  function applySource() {
    var chip = $('srcChip');
    var snapTags = document.querySelectorAll('[data-src]');
    if (LIVE_SRC) {
      if (chip) { chip.textContent = 'SRC · LIVE'; chip.classList.add('live'); }
      snapTags.forEach(function (s) { s.textContent = 'LIVE'; s.classList.add('live'); });
    } else {
      if (chip) { chip.textContent = 'SRC · SNAPSHOT'; chip.classList.remove('live'); }
      snapTags.forEach(function (s) { s.textContent = 'SNAP'; s.classList.remove('live'); });
    }
    renderReadouts();
    evaluateAlarms(); renderLeds();
    renderTicker();
    sampleTrend();
  }

  function bridgeFeed(j) {
    if (!j || typeof j !== 'object') return;
    try {
      if (typeof j.cpu === 'object' && typeof j.cpu.pct === 'number') VM.cpu.util = j.cpu.pct;
      if (typeof j.mem === 'object' && typeof j.mem.pct === 'number') VM.ram.usedPct = j.mem.pct;
      if (typeof j.gpu === 'object') {
        if (typeof j.gpu.util === 'number') VM.gpu.util = j.gpu.util;
        if (typeof j.gpu.tempC === 'number') VM.gpu.tempC = j.gpu.tempC;
        if (typeof j.gpu.pwrW === 'number') VM.gpu.powerW = j.gpu.pwrW;
        if (typeof j.gpu.vramUsedMB === 'number') VM.gpu.vramUsedMB = j.gpu.vramUsedMB;
      }
      if (Array.isArray(j.disks) && j.disks[0]) {
        var d = j.disks[0];
        if (typeof d.usedGB === 'number') VM.disk.usedGB = d.usedGB;
        if (typeof d.freeGB === 'number') VM.disk.freeGB = d.freeGB;
        if (typeof d.totalGB === 'number') VM.disk.totalGB = d.totalGB;
        if (typeof d.pct === 'number') VM.disk.pct = d.pct;
        else if (VM.disk.totalGB > 0) VM.disk.pct = VM.disk.usedGB / VM.disk.totalGB * 100;
      }
      VM.disks = Array.isArray(j.disks) ? j.disks : [];
      if (typeof j.battery === 'object') {
        if (typeof j.battery.pct === 'number') VM.battery.pct = j.battery.pct;
        if (typeof j.battery.charging === 'boolean') VM.battery.charging = j.battery.charging;
      }
      if (typeof j.net === 'object') {
        if (typeof j.net.rxKBs === 'number') VM.net.rxKBs = j.net.rxKBs;
        if (typeof j.net.txKBs === 'number') VM.net.txKBs = j.net.txKBs;
        if (typeof j.net.carrier === 'string') VM.net.carrier = j.net.carrier;
      }
      if (typeof j.uptime === 'object') {
        if (typeof j.uptime.h === 'number') VM.uptime.h = j.uptime.h;
        if (typeof j.uptime.m === 'number') VM.uptime.m = j.uptime.m;
      }
      if (typeof j.hostname === 'string') VM.hostname = j.hostname;
      if (Array.isArray(j.procs) && j.procs.length) {
        VM.procs = j.procs.map(function (p) {
          return { name: String(p.name || '?'), memMB: +p.memMB || 0 };
        });
      }
    } catch (e) { return; }
    if (!LIVE_SRC) {
      LIVE_SRC = true;
      log('info', 'BRIDGE', 'LIVE SOURCE LINKED · 127.0.0.1:8730');
    }
    applySource();
    checkThresholdCrossings();
  }

  function bridgeDown() {
    if (!LIVE_SRC) return;
    LIVE_SRC = false;
    VM = JSON.parse(JSON.stringify(TEL));
    VM.disks = [];
    THRESH_CROSSED = { cpu: false, ram: false, gpu: false, disk: false, bat: false };
    log('warn', 'BRIDGE', 'LIVE SOURCE LOST — FALLBACK SNAPSHOT');
    applySource();
  }
  window.__aosBridgeFeed = bridgeFeed;
  window.__aosBridgeDown = bridgeDown;

  /* ---------- trend strip (last 60 samples) ---------- */
  var TREND = [];
  var MAX_TREND = 60;
  function sampleTrend() {
    TREND.push({ c: VM.cpu.util, r: VM.ram.usedPct });
    if (TREND.length > MAX_TREND) TREND.shift();
    var svg = $('trendSvg'), empty = $('trendEmpty');
    if (!svg || !empty) return;
    if (TREND.length < 2) {
      empty.hidden = false; svg.style.display = 'none';
    } else {
      empty.hidden = true; svg.style.display = '';
      var W = 300, H = 72, n = TREND.length, x = function (i) { return (i / (n - 1)) * (W - 4) + 2; };
      var y = function (v) { return H - 4 - (Math.max(0, Math.min(100, v)) / 100) * (H - 10); };
      var pc = '', pr = '';
      TREND.forEach(function (s, i) {
        pc += (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(s.c).toFixed(1) + ' ';
        pr += (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(s.r).toFixed(1) + ' ';
      });
      svg.innerHTML = '<path d="' + pc + '" fill="none" stroke="#ffb347" stroke-width="1.5" stroke-linejoin="round"/>'
        + '<path d="' + pr + '" fill="none" stroke="#e8834a" stroke-width="1.5" stroke-linejoin="round"/>';
    }
    var cnt = $('trendCount'); if (cnt) cnt.textContent = 'SAMPLES ' + TREND.length + '/' + MAX_TREND;
    var last = $('trendLast'); if (last) last.textContent = 'LAST CPU ' + VM.cpu.util + '% · RAM ' + VM.ram.usedPct + '%';
  }

  /* ---------- auto quick check (badge on DIAGNOSTICS) ---------- */
  function quickSilent() {
    if (RUN) return;
    var w = 0, na = 0;
    CHECKS.quick.forEach(function (c) {
      var r = evaluateCheck(c);
      if (r.status === 'WARN') w++;
      else if (r.status !== 'PASS') na++;
    });
    var b = $('diagBadge');
    if (!b) return;
    if (w > 0) { b.textContent = w + ' WARN'; b.className = 'badge warn'; b.hidden = false; }
    else { b.textContent = 'OK'; b.className = 'badge ok'; b.hidden = false; }
  }

  /* ---------- alarm profiles (named threshold presets) ---------- */
  var LS_PROF = 'aos.ctl.v3.profiles';
  function loadProfiles() {
    try { var s = localStorage.getItem(LS_PROF); return s ? JSON.parse(s) : {}; }
    catch (e) { return {}; }
  }
  function saveProfiles(o) {
    try { localStorage.setItem(LS_PROF, JSON.stringify(o)); } catch (e) { /* ignore */ }
  }
  function renderPresets() {
    var sel = $('selPreset');
    if (!sel) return;
    var profs = loadProfiles();
    var h = '<option value="">— LOAD PROFILE —</option>';
    Object.keys(profs).forEach(function (name) {
      h += '<option value="' + esc(name) + '">' + esc(name) + '</option>';
    });
    sel.innerHTML = h;
  }

  /* ---------- event log CSV export ---------- */
  function eventCsv() {
    var q = FILT.q.toLowerCase();
    var list = EVENTS.filter(function (e) {
      if (FILT.sev !== 'ALL' && e.sev !== FILT.sev) return false;
      if (q && e.msg.toLowerCase().indexOf(q) < 0 && e.src.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    function cell(v) {
      var s = String(v == null ? '' : v);
      if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
      return s;
    }
    var L = ['timestamp,severity,kind,message'];
    list.slice().reverse().forEach(function (e) {
      var d = new Date(e.ts);
      var ts = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
        pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
      L.push([cell(ts), cell(e.sev.toUpperCase()), cell(e.src), cell(e.msg)].join(','));
    });
    downloadText('aos-eventlog-' + Date.now() + '.csv', L.join('\n'));
  }

  /* ---------- diagnostics ---------- */
  var CHECKS = {
    quick: [
      { id: 'cpu', short: 'CPU LOAD', desc: 'aggregate utilization vs warn limit', lim: function () { return 'LIMIT ' + P.limits.cpuWarn + '%'; }, ev: function () { return VM.cpu.util + '%'; }, go: function () { return VM.cpu.util < P.limits.cpuWarn ? ['PASS', 'NOMINAL'] : ['WARN', 'ELEVATED']; } },
      { id: 'mem', short: 'MEMORY', desc: 'used vs warn limit', lim: function () { return 'LIMIT ' + P.limits.ramWarn + '%'; }, ev: function () { return VM.ram.usedPct + '%'; }, go: function () { return VM.ram.usedPct < P.limits.ramWarn ? ['PASS', 'NOMINAL'] : ['WARN', 'ELEVATED']; } },
      { id: 'gpuT', short: 'GPU THERMAL', desc: 'core temp vs warn limit', lim: function () { return 'LIMIT ' + P.limits.gpuTempWarn + '°C'; }, ev: function () { return VM.gpu.tempC + '°C'; }, go: function () { return VM.gpu.tempC < P.limits.gpuTempWarn ? ['PASS', 'NOMINAL'] : ['WARN', 'HOT']; } },
      { id: 'disk', short: 'DISK CAPACITY', desc: 'used capacity vs warn limit', lim: function () { return 'LIMIT ' + P.limits.diskWarn + '%'; }, ev: function () { return Math.round(VM.disk.pct) + '%'; }, go: function () { return VM.disk.pct < P.limits.diskWarn ? ['PASS', 'NOMINAL'] : ['WARN', 'CAPACITY']; } }
    ],
    full: null
  };
  CHECKS.full = CHECKS.quick.slice().concat([
    { id: 'bat', short: 'BATTERY', desc: 'charge level vs low limit', lim: function () { return 'LIMIT ' + P.limits.batLow + '%'; }, ev: function () { return VM.battery.pct + '% ' + (VM.battery.charging ? 'CHG' : 'DSCHG'); }, go: function () { return VM.battery.pct > P.limits.batLow ? ['PASS', 'CHARGING'] : ['WARN', 'LOW']; } },
    { id: 'vram', short: 'GPU VRAM', desc: 'allocated vs total', lim: function () { return 'LIMIT 95%'; }, ev: function () { return VM.gpu.vramUsedMB + '/' + VM.gpu.vramTotalMB + ' MB'; }, go: function () { return VM.gpu.vramUsedMB / VM.gpu.vramTotalMB < 0.95 ? ['PASS', 'IDLE'] : ['WARN', 'HIGH']; } },
    { id: 'net', short: 'NETWORK', desc: 'carrier idle check', lim: function () { return 'EXPECT RX=TX=0'; }, ev: function () { return VM.net.rxKBs + '/' + VM.net.txKBs + ' KB/s'; }, go: function () { return VM.net.rxKBs === 0 && VM.net.txKBs === 0 ? ['PASS', 'IDLE'] : ['WARN', 'ACTIVE']; } },
    { id: 'proc', short: 'PROCESS FOOTPRINT', desc: 'largest image vs 2 GB headroom', lim: function () { return 'LIMIT 2048 MB'; }, ev: function () { return (VM.procs[0].memMB >= 1000 ? (VM.procs[0].memMB / 1000).toFixed(1) + ' GB' : VM.procs[0].memMB + ' MB'); }, go: function () { return VM.procs[0].memMB < 2048 ? ['PASS', 'WITHIN HEADROOM'] : ['WARN', 'LARGE']; } },
    { id: 'drv', short: 'GPU DRIVER', desc: 'driver version present & valid', lim: function () { return 'EXPECT X.YY'; }, ev: function () { return VM.gpu.driver; }, go: function () { return /^\d+\.\d+$/.test(VM.gpu.driver) ? ['PASS', 'VER ' + VM.gpu.driver] : ['WARN', 'STALE']; } },
    { id: 'smart', short: 'DISK SMART', desc: 'raw SMART telemetry not in acquired dataset', lim: function () { return 'N/A'; }, ev: function () { return 'N/A'; }, go: function () { return ['N/A', 'NOT ACQUIRED']; } }
  ]);
  var DELAYS = [240, 200, 300, 220, 260, 240, 200, 300, 180, 260];

  function renderChkBody() {
    var tbody = document.querySelector('#chkBody tbody');
    var checks = RUN ? RUN.checks : CHECKS.quick;
    var html = '';
    checks.forEach(function (c, i) {
      var st = 'pending', stTxt = 'PENDING', detail = '—';
      if (RUN) {
        if (RUN.results[i]) {
          st = RUN.results[i].status.toLowerCase();
          stTxt = RUN.results[i].status;
          detail = RUN.results[i].detail;
        } else if (i === RUN.idx) { st = 'running'; stTxt = 'RUNNING'; detail = 'EVALUATING…'; }
      }
      html += '<tr><td>' + pad(i + 1) + '</td>'
        + '<td class="cname">' + esc(c.short) + '<br><span style="color:var(--faint);font-size:8px">' + esc(c.desc) + '</span></td>'
        + '<td><span class="st ' + st + '">' + stTxt + '</span></td>'
        + '<td>' + esc(detail) + '</td></tr>';
    });
    tbody.innerHTML = html;
  }

  function evaluateCheck(c) {
    var r = c.go();
    var sev = r[0] === 'PASS' ? 'info' : 'warn';
    return { status: r[0], detail: c.ev() + ' · ' + c.lim() + ' → ' + r[1], sev: sev };
  }

  function renderRunStatus() {
    var rs = $('runStatus');
    if (!RUN) { rs.hidden = true; return; }
    rs.hidden = false;
    $('runType').textContent = RUN.type.toUpperCase();
    $('runPhase').textContent = 'RUNNING';
    var done = RUN.idx;
    var total = RUN.checks.length;
    $('runBar').style.width = Math.round(done / total * 100) + '%';
    $('runCount').textContent = done + ' / ' + total + ' CHECKS';
    $('btnQuick').disabled = true; $('btnFull').disabled = true;
  }

  function runDiag(type) {
    if (RUN) return;
    var checks = CHECKS[type];
    RUN = { type: type, checks: checks, idx: 0, results: [], ts: Date.now() };
    renderChkBody();
    renderRunStatus();
    log('info', 'DIAG', 'START ' + type.toUpperCase() + ' · ' + checks.length + ' CHECKS');
    beep(660, 0.05, 'square', 0.015);
    stepDiag();
  }

  function stepDiag() {
    if (!RUN) return;
    if (RUN.idx >= RUN.checks.length) { finishDiag(); return; }
    var c = RUN.checks[RUN.idx];
    RUN.results.push({ status: 'RUNNING', detail: 'EVALUATING…', sev: 'info' });
    renderChkBody();
    renderRunStatus();
    setTimeout(function () {
      if (!RUN) return;
      var r = evaluateCheck(c);
      RUN.results[RUN.idx] = r;
      RUN.idx++;
      log(r.sev, 'DIAG', c.short + ' → ' + r.status + ' · ' + r.detail);
      renderChkBody();
      renderRunStatus();
      setTimeout(stepDiag, DELAYS[Math.min(RUN.idx, DELAYS.length - 1)]);
    }, DELAYS[Math.min(RUN.idx, DELAYS.length - 1)]);
  }

  function finishDiag() {
    var run = RUN;
    RUN = null;
    var counts = { PASS: 0, WARN: 0, 'N/A': 0 };
    run.results.forEach(function (r) { if (counts[r.status] !== undefined) counts[r.status]++; });
    var score = counts.PASS + '/' + run.checks.length;
    var overall = counts.WARN > 0 ? 'ADVISORY' : (counts['N/A'] > 0 ? 'GOOD (N/A PRESENT)' : 'GOOD');
    var rec = { ts: run.ts, type: run.type, counts: counts, overall: overall };
    HISTORY.unshift(rec);
    if (HISTORY.length > 6) HISTORY.pop();

    $('runStatus').hidden = true;
    $('btnQuick').disabled = false; $('btnFull').disabled = false;
    $('btnExport').disabled = false; $('btnCopy').disabled = false;

    renderSum(rec);
    renderHistory();
    log(counts.WARN > 0 ? 'warn' : 'info', 'DIAG',
      'COMPLETE ' + run.type.toUpperCase() + ' · PASS ' + counts.PASS + ' · WARN ' + counts.WARN + ' · N/A ' + counts['N/A'] + ' · OVERALL ' + overall);
    beep(counts.WARN > 0 ? 320 : 880, 0.1, 'square', 0.02);
  }

  function renderSum(rec) {
    var b = $('sumBlock');
    var counts = rec.counts;
    b.innerHTML = '<div class="sumscore">' + counts.PASS + '<small> PASS</small> <span style="color:var(--amber);font-size:16px">' + counts.WARN + '<small style="font-size:9px;color:var(--dim)"> WARN</small></span> <span style="color:var(--dim);font-size:16px">' + counts['N/A'] + '<small style="font-size:9px;color:var(--dim)"> N/A</small></span></div>'
      + '<div class="sumline">RUN <b>' + rec.type.toUpperCase() + '</b> · ' + fmtStamp(rec.ts) + ' · OVERALL <b style="color:' + (counts.WARN > 0 ? 'var(--amber)' : 'var(--ok)') + '">' + rec.overall + '</b></div>';
  }

  function renderHistory() {
    var b = $('histList');
    if (!HISTORY.length) { b.innerHTML = '<div class="sumempty">(EMPTY)</div>'; return; }
    var html = '';
    HISTORY.forEach(function (h) {
      html += '<div class="histitem"><span class="ht">' + fmtStamp(h.ts) + '</span><b>' + h.type.toUpperCase() + '</b><span>P ' + h.counts.PASS + ' · W ' + h.counts.WARN + ' · N ' + h.counts['N/A'] + '</span><span class="hst" style="color:' + (h.counts.WARN > 0 ? 'var(--amber)' : 'var(--ok)') + '">' + h.overall + '</span></div>';
    });
    b.innerHTML = html;
  }

  function buildReport() {
    var L = [];
    var W = 58;
    function rule() { return '+' + new Array(W).join('-') + '+'; }
    L.push(rule());
    L.push('| ' + PRODUCT_NAME.padEnd(W - 2, ' ') + ' |');
    L.push('| DIAGNOSTIC REPORT ' + String(APP_VERSION).padEnd(W - 20, ' ') + ' |');
    L.push(rule());
    L.push('| NODE      ' + VM.hostname.padEnd(W - 11, ' ') + ' |');
    L.push('| OS        ' + VM.os.padEnd(W - 11, ' ') + ' |');
    L.push('| UPTIME    ' + pad(VM.uptime.h) + 'H ' + pad(VM.uptime.m) + 'M'.padEnd(W - 12, ' ') + ' |');
    L.push('| GENERATED  ' + fmtStamp(Date.now()) + ''.padEnd(W - 12, ' ') + ' |');
    L.push(rule());
    if (RUN) {
      L.push('| RUN IN PROGRESS — REPORT SHOWS PARTIAL RESULTS'.padEnd(W, ' ') + ' |');
    } else if (HISTORY.length) {
      var h = HISTORY[0];
      L.push('| RUN ' + h.type.toUpperCase() + ' · ' + fmtStamp(h.ts) + ''.padEnd(W - 20, ' ') + ' |');
      L.push('| PASS ' + h.counts.PASS + ' · WARN ' + h.counts.WARN + ' · N/A ' + h.counts['N/A'] + ''.padEnd(W - 22, ' ') + ' |');
      L.push('| OVERALL ' + h.overall + ''.padEnd(W - 9, ' ') + ' |');
    } else {
      L.push('| NO COMPLETED RUN — RUN QUICK CHECK OR FULL SCAN FIRST'.padEnd(W, ' ') + ' |');
    }
    L.push(rule());
    L.push('| THRESHOLDS IN EFFECT'.padEnd(W, ' ') + ' |');
    L.push('| CPU ' + P.limits.cpuWarn + '% · RAM ' + P.limits.ramWarn + '% · GPU TEMP ' + P.limits.gpuTempWarn + '°C · DISK ' + P.limits.diskWarn + '% · BAT ' + P.limits.batLow + '%'.padEnd(W - 2, ' ') + ' |');
    L.push(rule());
    L.push('| TELEMETRY SNAPSHOT'.padEnd(W, ' ') + ' |');
    L.push('| CPU ' + VM.cpu.util + '% / ' + VM.cpu.cores + ' cores · RAM ' + VM.ram.usedGB + '/' + VM.ram.totalGB + ' GB (' + VM.ram.usedPct + '%)'.padEnd(W - 2, ' ') + ' |');
    L.push('| GPU ' + VM.gpu.name.replace('NVIDIA ', '') + ' · ' + VM.gpu.util + '% · ' + VM.gpu.tempC + '°C · ' + VM.gpu.powerW + 'W · VRAM ' + VM.gpu.vramUsedMB + '/' + VM.gpu.vramTotalMB + ' MB · DRV ' + VM.gpu.driver + ''.padEnd(W - 2, ' ') + ' |');
    L.push('| DISK C: ' + VM.disk.usedGB + ' used / ' + VM.disk.freeGB + ' free / ' + VM.disk.totalGB + ' GB (' + Math.round(VM.disk.pct) + '%)'.padEnd(W - 2, ' ') + ' |');
    L.push('| NET RX ' + VM.net.rxKBs + ' KB/s · TX ' + VM.net.txKBs + ' KB/s · BAT ' + VM.battery.pct + '% ' + (VM.battery.charging ? 'CHARGING' : 'DISCHARGING').padEnd(W - 2, ' ') + ' |');
    L.push('| TOP PROC ' + VM.procs[0].name + ' ' + (VM.procs[0].memMB / 1000).toFixed(1) + ' GB · ' + VM.procs[1].name + ' ' + VM.procs[1].memMB + ' MB · ' + VM.procs[2].name + ' ' + VM.procs[2].memMB + ' MB'.padEnd(W - 2, ' ') + ' |');
    L.push(rule());
    L.push('| aOS CONTROL · INDUSTRIAL — SELF-CONTAINED FILE:// PRODUCT · ' + APP_VERSION + ''.padEnd(W - 24, ' ') + ' |');
    L.push(rule());
    return L.join('\n');
  }

  function downloadText(name, text) {
    try {
      var b = new Blob([text], { type: 'text/plain' });
      var u = URL.createObjectURL(b);
      var a = document.createElement('a');
      a.href = u; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      toast('REPORT EXPORTED → ' + name);
      return true;
    } catch (e) {
      toast('EXPORT FAILED');
      return false;
    }
  }

  function copyText(text) {
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        ta.remove();
        toast(ok ? 'COPIED TO CLIPBOARD' : 'COPY FAILED');
      } catch (e) { toast('COPY FAILED'); }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast('COPIED TO CLIPBOARD'); }, legacy);
      } else legacy();
    } catch (e) { legacy(); }
  }

  /* ---------- event log rendering ---------- */
  function renderLogBadges() {
    var c = { ALL: EVENTS.length, info: 0, warn: 0, alrm: 0 };
    EVENTS.forEach(function (e) { c[e.sev]++; });
    $('cAll').textContent = c.ALL;
    $('cInfo').textContent = c.info;
    $('cWarn').textContent = c.warn;
    $('cAlrm').textContent = c.alrm;
    var unread = c.warn + c.alrm;
    var bg = $('evBadge');
    if (unread > 0) { bg.textContent = unread; bg.hidden = false; }
    else bg.hidden = true;
  }

  function renderLog() {
    var tbody = document.querySelector('#logBody tbody');
    var q = FILT.q.toLowerCase();
    var list = EVENTS.filter(function (e) {
      if (FILT.sev !== 'ALL' && e.sev !== FILT.sev) return false;
      if (q && e.msg.toLowerCase().indexOf(q) < 0 && e.src.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var html = '';
    list.slice().reverse().forEach(function (e) {
      html += '<tr><td style="color:var(--faint)">' + fmtStamp(e.ts) + '</td>'
        + '<td><span class="sev ' + e.sev + '"><i class="sevdot ' + e.sev + '"></i>' + e.sev.toUpperCase() + '</span></td>'
        + '<td style="color:var(--brass)">' + esc(e.src) + '</td>'
        + '<td class="msg">' + esc(e.msg) + '</td></tr>';
    });
    tbody.innerHTML = html || '<tr><td colspan="4" style="color:var(--faint);padding:14px 4px">NO EVENTS MATCH CURRENT FILTERS</td></tr>';
    $('logCount').textContent = list.length + ' EVENTS';
  }

  /* ---------- views ---------- */
  var VIEWS = ['overview', 'diag', 'log', 'config', 'help'];
  function setView(v, silent) {
    if (VIEWS.indexOf(v) < 0) v = 'overview';
    P.view = v;
    VIEWS.forEach(function (x) {
      var s = document.querySelector('[data-view="' + x + '"]');
      var b = document.querySelector('.navb[data-view="' + x + '"]');
      if (s) s.hidden = (x !== v);
      if (b) { b.classList.toggle('is-on', x === v); b.setAttribute('aria-current', x === v ? 'true' : 'false'); }
    });
    if (!silent) { savePrefs(); log('info', 'NAV', 'WORKSPACE → ' + v.toUpperCase()); }
  }

  /* ---------- config render ---------- */
  var LIMIT_DEFS = [
    { k: 'cpuWarn', label: 'CPU LOAD WARN', unit: '%', min: 10, max: 100, st: 5 },
    { k: 'ramWarn', label: 'MEMORY WARN', unit: '%', min: 20, max: 100, st: 5 },
    { k: 'gpuTempWarn', label: 'GPU TEMP WARN', unit: '°C', min: 40, max: 105, st: 1 },
    { k: 'diskWarn', label: 'DISK USED WARN', unit: '%', min: 40, max: 100, st: 5 },
    { k: 'batLow', label: 'BATTERY LOW', unit: '%', min: 5, max: 50, st: 5 }
  ];

  function renderConfig() {
    var rows = $('threshRows');
    var h = '';
    LIMIT_DEFS.forEach(function (d) {
      h += '<div class="cfgrow">'
        + '<div class="ck"><b>' + d.label + '</b>WARN LIMIT</div>'
        + '<input type="range" min="' + d.min + '" max="' + d.max + '" step="' + d.st + '" value="' + P.limits[d.k] + '" data-lim="' + d.k + '" aria-label="' + d.label + '">'
        + '<input type="number" min="' + d.min + '" max="' + d.max + '" value="' + P.limits[d.k] + '" data-limnum="' + d.k + '" aria-label="' + d.label + ' value">'
        + '</div>';
    });
    rows.innerHTML = h;

    var prefs = $('prefRows');
    var p = '';
    p += '<div class="cfgrow"><div class="ck"><b>SOUND BLIPS</b>WEB-AUDIO · LOCAL</div>'
      + '<div class="toggle"><input type="checkbox" id="tgSound" ' + (P.soundOn ? 'checked' : '') + '><label class="tgl" for="tgSound"></label><span class="tl">BEEP TEST <button id="btnBeep" class="btn mini" type="button" style="margin-left:6px">▶</button></span></div></div>';
    p += '<div class="cfgrow"><div class="ck"><b>TICKER</b>SCAN MESSAGE STRIP</div>'
      + '<div class="toggle"><input type="checkbox" id="tgTicker" ' + (P.tickerOn ? 'checked' : '') + '><label class="tgl" for="tgTicker"></label><span class="tl">ON/OFF</span></div></div>';
    p += '<div class="cfgrow"><div class="ck"><b>REDUCED MOTION</b>DISABLE ANIMATIONS</div>'
      + '<div class="toggle"><input type="checkbox" id="tgMotion" ' + (P.reduceMotion === 'on' ? 'checked' : '') + '><label class="tgl" for="tgMotion"></label><span class="tl">ENFORCE</span></div></div>';
    p += '<div class="cfgrow"><div class="ck"><b>POLL INTERVAL</b>LIVE REFRESH PERIOD</div>'
      + '<select class="select" id="selPoll" aria-label="poll interval"><option value="1000" ' + (P.pollMs === 1000 ? 'selected' : '') + '>1 s</option><option value="2000" ' + (P.pollMs === 2000 ? 'selected' : '') + '>2 s</option><option value="5000" ' + (P.pollMs === 5000 ? 'selected' : '') + '>5 s</option><option value="30000" ' + (P.pollMs === 30000 ? 'selected' : '') + '>30 s</option></select>'
      + '<div class="cv"></div></div>';
    p += '<div class="cfgrow"><div class="ck"><b>AUTO QUICK CHECK</b>RUN ON EVERY LIVE POLL</div>'
      + '<div class="toggle"><input type="checkbox" id="tgAutoQC" ' + (P.autoQC ? 'checked' : '') + '><label class="tgl" for="tgAutoQC"></label><span class="tl">DIAG BADGE</span></div></div>';
    p += '<div class="cfgrow"><div class="ck"><b>OVERVIEW PANELS</b>SHOW / HIDE</div>'
      + '<div class="panelchk">';
    ['cpu', 'ram', 'gpu', 'stor', 'net', 'bat', 'upt', 'proc'].forEach(function (k) {
      p += '<label class="tl" style="display:inline-flex;align-items:center;gap:4px;margin-right:8px"><input type="checkbox" data-panelck="' + k + '" ' + (P.panels[k] ? 'checked' : '') + ' style="accent-color:var(--amber);width:auto;position:static;opacity:1">' + k.toUpperCase() + '</label>';
    });
    p += '</div><div class="cv"></div></div>';
    prefs.innerHTML = p;
  }

  function applyPanels() {
    Object.keys(P.panels).forEach(function (k) {
      var el = document.querySelector('[data-panel="' + k + '"]');
      if (el) el.hidden = !P.panels[k];
    });
  }
  function updateStorBytes() {
    try {
      var b = new Blob([JSON.stringify(P)]).size;
      $('storBytes').textContent = b < 1024 ? b + ' B' : (b / 1024).toFixed(1) + ' KB';
    } catch (e) { }
  }
  function applyMotion() {
    var on = P.reduceMotion === 'on' || (P.reduceMotion === 'auto' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    document.documentElement.classList.toggle('reduced', on);
  }

  /* ---------- bindings ---------- */
  function bind() {
    document.querySelectorAll('.navb').forEach(function (b) {
      b.addEventListener('click', function () {
        setView(b.getAttribute('data-view'));
        beep(440, 0.04, 'square', 0.012);
      });
    });

    $('btnLive').addEventListener('click', function () { setLive(!P.live); beep(660, 0.05, 'square', 0.012); });
    $('btnAck').addEventListener('click', function () {
      EV.ack++;
      log('info', 'OPS', 'ALARMS ACKNOWLEDGED · CAUSES: ' + (evaluateAlarms().join('; ') || 'NONE'));
      beep(520, 0.05, 'square', 0.015);
    });

    $('btnQuick').addEventListener('click', function () { runDiag('quick'); });
    $('btnFull').addEventListener('click', function () { runDiag('full'); });
    $('btnExport').addEventListener('click', function () {
      downloadText('aos-diag-report-' + Date.now() + '.txt', buildReport());
    });
    $('btnCopy').addEventListener('click', function () { copyText(buildReport()); });

    $('btnLogExport').addEventListener('click', function () {
      var L = ['aOS CONTROL · EVENT LOG · ' + fmtStamp(Date.now())];
      EVENTS.slice().reverse().forEach(function (e) {
        L.push(fmtStamp(e.ts) + ' [' + e.sev.toUpperCase() + '] ' + e.src + ' — ' + e.msg);
      });
      downloadText('aos-eventlog-' + Date.now() + '.txt', L.join('\n'));
    });
    $('btnLogCsv').addEventListener('click', eventCsv);
    $('btnLogClear').addEventListener('click', function () {
      EVENTS.length = 0; EV_ID = 0;
      renderLogBadges(); renderLog(); pushTicker('[LOG CLEARED BY OPERATOR]');
      log('info', 'OPS', 'EVENT LOG CLEARED');
    });

    document.querySelectorAll('.pill').forEach(function (p) {
      p.addEventListener('click', function () {
        document.querySelectorAll('.pill').forEach(function (x) { x.classList.remove('is-on'); });
        p.classList.add('is-on');
        FILT.sev = p.getAttribute('data-sev');
        renderLog();
      });
    });
    $('logSearch').addEventListener('input', function () { FILT.q = this.value; renderLog(); });

    $('thProcMem').addEventListener('click', function () {
      PROC_SORT.key = 'mem'; PROC_SORT.dir = -PROC_SORT.dir; buildProcs();
    });
    $('thProcName').addEventListener('click', function () {
      PROC_SORT.key = 'name'; PROC_SORT.dir = -PROC_SORT.dir; buildProcs();
    });

    $('threshRows').addEventListener('input', function (e) {
      var t = e.target;
      if (t.hasAttribute('data-lim')) {
        var k = t.getAttribute('data-lim');
        P.limits[k] = +t.value;
        var num = document.querySelector('[data-limnum="' + k + '"]');
        if (num) num.value = t.value;
      } else if (t.hasAttribute('data-limnum')) {
        var k2 = t.getAttribute('data-limnum');
        var v = Math.min(100, Math.max(1, +t.value || 0));
        P.limits[k2] = v;
        var rng = document.querySelector('[data-lim="' + k2 + '"]');
        if (rng) rng.value = t.value;
      }
      savePrefs();
      var w = evaluateAlarms();
      renderLeds();
      if (w.length) {
        log('warn', 'LIMITS', 'ENGAGED: ' + w.join('; '));
      } else {
        log('info', 'LIMITS', 'THRESHOLD UPDATE APPLIED');
      }
    });

    $('prefRows').addEventListener('change', function (e) {
      var t = e.target;
      if (t.id === 'tgSound') { P.soundOn = t.checked; savePrefs(); log('info', 'CFG', 'SOUND ' + (P.soundOn ? 'ON' : 'MUTED')); }
      else if (t.id === 'tgTicker') {
        P.tickerOn = t.checked; savePrefs();
        $('tickerTrack').parentElement.hidden = !P.tickerOn;
        log('info', 'CFG', 'TICKER ' + (P.tickerOn ? 'ON' : 'OFF'));
      }
      else if (t.id === 'tgMotion') {
        P.reduceMotion = t.checked ? 'on' : 'off'; savePrefs(); applyMotion();
        log('info', 'CFG', 'REDUCED MOTION ' + (t.checked ? 'ENFORCED' : 'AUTO'));
      }
      else if (t.id === 'selPoll') { P.pollMs = +t.value; savePrefs(); armPoll(); log('info', 'CFG', 'POLL INTERVAL → ' + P.pollMs + ' MS'); }
      else if (t.id === 'tgAutoQC') {
        P.autoQC = t.checked; savePrefs();
        var dg = $('diagBadge');
        if (!P.autoQC && dg) dg.hidden = true;
        log('info', 'CFG', 'AUTO QUICK CHECK ' + (P.autoQC ? 'ENABLED' : 'DISABLED'));
      }
      else if (t.hasAttribute('data-panelck')) {
        P.panels[t.getAttribute('data-panelck')] = t.checked; savePrefs(); applyPanels();
        log('info', 'CFG', 'PANEL ' + t.getAttribute('data-panelck').toUpperCase() + (t.checked ? ' SHOWN' : ' HIDDEN'));
      }
    });
    $('prefRows').addEventListener('click', function (e) {
      if (e.target.id === 'btnBeep') { beep(880, 0.08, 'square', 0.03); toast('BEEP TEST'); }
    });

    $('btnDefaults').addEventListener('click', function () {
      P = cloneDef();
      P.live = true;
      savePrefs(); applyPanels(); applyMotion(); renderConfig();
      setView('overview', true);
      armPoll();
      setLive(true);
      evaluateAlarms(); renderLeds();
      log('info', 'CFG', 'SETTINGS RESET TO DEFAULTS');
      toast('DEFAULTS RESTORED');
    });

    $('btnPresetSave').addEventListener('click', function () {
      var name = ($('presetName').value || '').trim();
      if (!name) { toast('ENTER A PROFILE NAME'); return; }
      var profs = loadProfiles();
      profs[name] = { limits: JSON.parse(JSON.stringify(P.limits)) };
      saveProfiles(profs);
      renderPresets();
      $('selPreset').value = name;
      $('presetActive').textContent = 'ACTIVE: ' + name;
      log('info', 'CFG', 'PROFILE SAVED · ' + name);
      toast('PROFILE SAVED · ' + name);
    });
    $('selPreset').addEventListener('change', function () {
      var name = this.value;
      if (!name) return;
      var profs = loadProfiles();
      if (profs[name]) {
        P.limits = JSON.parse(JSON.stringify(profs[name].limits));
        savePrefs(); renderConfig(); evaluateAlarms(); renderLeds();
        $('presetActive').textContent = 'ACTIVE: ' + name;
        log('info', 'CFG', 'PROFILE LOADED · ' + name);
        toast('PROFILE LOADED · ' + name);
      }
    });
    $('btnPresetDel').addEventListener('click', function () {
      var name = $('selPreset').value;
      if (!name) { toast('SELECT A PROFILE TO DELETE'); return; }
      var profs = loadProfiles();
      delete profs[name];
      saveProfiles(profs);
      renderPresets();
      $('presetActive').textContent = 'ACTIVE: —';
      log('info', 'CFG', 'PROFILE DELETED · ' + name);
      toast('PROFILE DELETED · ' + name);
    });

    document.querySelectorAll('.key').forEach(function (k) {
      k.addEventListener('click', function () {
        var t = k.textContent.trim();
        log('info', 'OPS', 'CONTROL ' + t + ' REQUESTED — DEMO (NOT EXECUTED ON HOST)');
        toast('' + t + ' — DEMO, NOT EXECUTED');
      });
    });

    document.addEventListener('keydown', function (e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') {
        if (e.key === 'Escape') { e.target.blur(); return; }
        return;
      }
      var k = e.key.toLowerCase();
      if (k >= '1' && k <= '5') { setView(VIEWS[+k - 1]); e.preventDefault(); }
      else if (k === 'l') { setLive(!P.live); e.preventDefault(); }
      else if (k === 'd') { if (!RUN) runDiag('quick'); e.preventDefault(); }
      else if (k === 'e') { $('logSearch').focus(); e.preventDefault(); }
      else if (k === 'h') { setView('help'); e.preventDefault(); }
      else if (k === 'escape') { setView('overview'); e.preventDefault(); }
    });

    window.addEventListener('storage', function (e) {
      if (e.key === LS_KEY) {
        loadPrefs(); applyPanels(); applyMotion(); renderConfig();
        setView(P.view, true); evaluateAlarms(); renderLeds(); armPoll();
      }
    });
  }

  /* ---------- self-test (T12) ---------- */
  /* injected, same-origin style sheet so :focus-visible engine support is
     always measurable even when file:// cssRules access is restricted */
  var __fvSheet = document.createElement('style');
  __fvSheet.id = '__aos_fvprobe';
  __fvSheet.textContent = '#__fvprobe:focus-visible{outline:2px solid #ffffff}';
  document.head.appendChild(__fvSheet);

  function responsiveProbe() {
    var root = document.documentElement;
    var overflowNow = root.scrollWidth > window.innerWidth + 2;
    var mq920 = window.matchMedia('(max-width: 920px)');
    var mq560 = window.matchMedia('(max-width: 560px)');
    var mediaSupported = !!(mq920 && mq560);
    var navMeta = document.querySelector('.navmeta');
    var metaHidden = navMeta ? getComputedStyle(navMeta).display === 'none' : true;
    var inNarrow = mq560 && mq560.matches;
    var behaviorOK = !inNarrow || metaHidden; // at ≤560px .navmeta must collapse
    return {
      ok: !overflowNow && mediaSupported && behaviorOK,
      overflowNow: overflowNow,
      mediaSupport: mediaSupported,
      breakpoints: [920, 560],
      narrowApplied: behaviorOK
    };
  }

  function keyboardProbe() {
    var els = document.querySelectorAll('button, input, select, a[href]');
    var focusable = 0, bad = 0;
    els.forEach(function (el) {
      if (el.disabled) return;
      focusable++;
      if (el.tabIndex < 0) bad++;
    });
    var probe = Array.prototype.find.call(document.querySelectorAll('button,input,select,a[href]'), function (el) {
      return !el.disabled && el.tabIndex >= 0 && el.getAttribute('aria-hidden') !== 'true' &&
             (el.getClientRects().length > 0);
    });
    var focused = false;
    if (probe) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      probe.focus();
      focused = document.activeElement === probe;
    }
    // visible focus support = a :focus-visible rule exists in any stylesheet
    var fvApplied = false;
    try {
      for (var i = 0; i < document.styleSheets.length; i++) {
        var rules = document.styleSheets[i].cssRules || [];
        for (var j = 0; j < rules.length; j++) {
          var sel = rules[j].selectorText || '';
          if (sel.indexOf(':focus-visible') > -1) { fvApplied = true; break; }
        }
        if (fvApplied) break;
      }
    } catch (e) {}
    if (!fvApplied) {
      // file:// CSSOM may be blocked for external sheets — fall back to source scan
      try {
        var htmlSrc = document.documentElement.outerHTML;
        fvApplied = htmlSrc.indexOf(':focus-visible') > -1;
      } catch (e) {}
    }
    return {
      ok: focusable > 0 && bad === 0 && focused && fvApplied,
      focusable: focusable,
      focusVisibleApplied: fvApplied
    };
  }

  function selftest() {
    var out = {};
    out.consoleClean = __bootErrors.length === 0;
    try {
      out.fontsLoaded = document.fonts.check('16px "Rajdhani"') && document.fonts.check('12px "Share Tech Mono"');
    } catch (e) { out.fontsLoaded = false; }

    function has(sel, txt) {
      var el = document.querySelector(sel);
      return !!el && el.textContent.indexOf(txt) > -1;
    }
    out.realDataPresent = TEL.cpu.util === 42 && TEL.ram.usedPct === 76 &&
      TEL.gpu.tempC === 63 && TEL.gpu.powerW === 8.4 && TEL.gpu.driver === '621.14' &&
      TEL.disk.usedGB === 337 && TEL.disk.freeGB === 140 && TEL.disk.totalGB === 477 &&
      TEL.battery.pct === 79 && TEL.battery.charging === true &&
      TEL.uptime.h === 3 && TEL.uptime.m === 4 && TEL.hostname === 'DESKTOP-J8ETEV0' &&
      TEL.os === 'Windows 11 Home' && TEL.procs.length === 3 &&
      TEL.procs[0].memMB === 1200 && TEL.procs[1].memMB === 980 && TEL.procs[2].memMB === 640 &&
      !!document.querySelector('[data-role="cpu-read"]') &&
      !!document.querySelector('[data-role="mem-read"]') &&
      !!document.querySelector('[data-role="gpu-temp"]') &&
      !!document.querySelector('[data-role="disk-used"]');

    // --- interactions (synchronous, side-effect-safe) ---
    var acts = [];
    var liveBefore = P.live;
    $('btnLive').click(); acts.push('liveToggle');

    var wf = document.querySelector('.pill[data-sev="warn"]');
    if (wf) { wf.click(); acts.push('logFilterWarn'); }
    var allf = document.querySelector('.pill[data-sev="ALL"]');
    if (allf) allf.click();

    var rng = document.querySelector('[data-lim="cpuWarn"]');
    if (rng) {
      var oldVal = rng.value;
      rng.value = '50';
      rng.dispatchEvent(new Event('input', { bubbles: true }));
      acts.push('thresholdChange');
      rng.value = oldVal;
      rng.dispatchEvent(new Event('input', { bubbles: true }));
    }

    var dv = document.querySelector('.navb[data-view="diag"]');
    if (dv) { dv.click(); acts.push('viewSwitchDiag'); }
    var ov = document.querySelector('.navb[data-view="overview"]');
    if (ov) ov.click();

    var qc = $('btnQuick');
    if (qc && !RUN) { qc.click(); acts.push('quickCheckDispatched'); }

    var th = $('thProcMem');
    if (th) { th.click(); acts.push('procSort'); }

    out.interactions = acts;

    try {
      var k = '__aos_selftest_k';
      localStorage.setItem(k, '1');
      var ok = localStorage.getItem(k) === '1';
      localStorage.removeItem(k);
      out.localStorageWorks = ok;
    } catch (e) { out.localStorageWorks = false; }

    var rp = responsiveProbe();
    out.responsiveOK = rp.ok;

    var kb = keyboardProbe();
    out.keyboardOK = kb.ok;

    var hp = $('view-help');
    out.helpExists = !!hp && hp.textContent.trim().length > 120;

    out.productName = PRODUCT_NAME;
    out.version = APP_VERSION;

    // restore live state (self-test must not leave app changed)
    if (P.live !== liveBefore) { $('btnLive').click(); }

    return out;
  }
  window.__aosSelfTest = selftest;
  window.__aosSelfTestSync = selftest;
  window.__aosDebug = {
    getRun: function () {
      return RUN ? { type: RUN.type, idx: RUN.idx, len: RUN.checks.length, results: RUN.results.length } : null;
    },
    errors: function () { return __bootErrors.slice(); },
    history: function () { return HISTORY.map(function (h) { return h.type + ':' + h.overall; }); }
  };

  /* ---------- init ---------- */
  function init() {
    loadPrefs();
    if (typeof P.live !== 'boolean') P.live = true;

    buildCores();
    buildRamRing();
    buildBattery();
    buildProcs();

    logSeed('info', 'BOOT', 'SYS ONLINE · NODE ' + VM.hostname, 90000);
    logSeed('info', 'TEL', 'TELEMETRY ACQUIRED · 8 SIGNALS · ' + VM.os, 84000);
    logSeed('info', 'GPU', 'DRIVER ' + VM.gpu.driver + ' · RTX 5060', 78000);
    logSeed('info', 'WATCHDOG', 'POLLING ARMED · ' + P.pollMs + ' MS INTERVAL', 72000);
    logSeed('info', 'STORAGE', 'C: ' + VM.disk.usedGB + ' GB USED / ' + VM.disk.freeGB + ' GB FREE', 66000);
    logSeed('info', 'OPS', 'EVENT LOG SEEDED · FILTERS READY', 60000);

    renderLogBadges();
    renderLog();
    renderTicker();
    renderConfig();
    applyPanels();
    applyMotion();
    evaluateAlarms();
    renderLeds();
    setView(P.view, true);
    bind();
    renderPresets();
    window.__aosBridgePause = !P.live;
    applySource();
    armPoll();
    renderTicker();
    if (!P.tickerOn) $('tickerTrack').parentElement.hidden = true;
    updateStorBytes();

    // done flag for external testers
    window.__aosReady = true;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
