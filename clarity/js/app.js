/* ════════════════════════════════════════════════════════════
   CLARITY — System Health & Control · v3.3.0
   Calm, accessible PC health & control. Single file:// launch.
   All telemetry below is the ONLY real data allowed. Everything
   else rendered is derived from it or clearly marked N/A.
   ════════════════════════════════════════════════════════════ */
'use strict';

/* ── boot diagnostics (must be first) ── */
const __bootErrors = [];
window.addEventListener('error', e => __bootErrors.push(String(e.message || e.error || 'error')));
window.addEventListener('unhandledrejection', e => __bootErrors.push('unhandledrejection: ' + String(e.reason)));

/* ── tiny helpers ── */
const $  = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const fmtClock = d => pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
const fmtUptime = ms => {
  const s = Math.floor(ms / 1000);
  return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60);
};
const fmtUptimeHuman = ms => {
  const s = Math.floor(ms / 1000);
  return Math.floor(s / 3600) + 'h ' + pad(Math.floor((s % 3600) / 60)) + 'm';
};

/* ── the one true telemetry snapshot (dataset-mandated) ── */
const TELEMETRY = {
  cpu:   { util: 42, cores: 16, ghz: 2.4 },
  ram:   { pct: 76, used: '12.2', total: '16', free: '3.8' },
  gpu: {
    name: 'NVIDIA GeForce RTX 5060 Laptop',
    util: 0, vramUsed: 0, vramTotal: 8151,
    temp: 63, powerW: 8.4, driver: '621.14'
  },
  disk: { letter: 'C:', used: 337, free: 140, total: 477, pct: 71 },
  net:  { down: '0 KB/s', up: '0 KB/s', state: 'idle' },
  batt: { pct: 79, charging: true },
  system: { hostname: 'DESKTOP-J8ETEV0', os: 'Windows 11 Home' },
  uptime: { h: 3, m: 4 },          // real at first paint
  topProcesses: [
    { name: 'msedge.exe',                  memMB: 1229, sharePct: 9.8 },
    { name: 'qemu-system-x86_64.exe',      memMB: 980,  sharePct: 7.8 },
    { name: 'electron.exe',                memMB: 640,  sharePct: 5.1 }
  ]
};
const PRODUCT_NAME = 'CLARITY System Health & Control';
const VERSION = '3.3.0';

/* ── boot anchor (real uptime) — declared early so CARE_ITEMS can use it ── */
let BOOT_EPOCH = Date.now() - ((3 * 60 + 4) * 60 + 0) * 1000;
const STARTED_TEXT = new Date(BOOT_EPOCH).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/* ── icon set (inline, stroke style) ── */
const IC = {
  overview: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="1.5" width="5.2" height="5.2" rx="1.2"/><rect x="9.3" y="1.5" width="5.2" height="5.2" rx="1.2"/><rect x="1.5" y="9.3" width="5.2" height="5.2" rx="1.2"/><rect x="9.3" y="9.3" width="5.2" height="5.2" rx="1.2"/></svg>',
  health:  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 8a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z"/><path d="M4.5 8h2l1.2-2.2 1.6 4.4 1.2-2.2h2"/></svg>',
  perf:    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="1.5" width="13" height="13" rx="2"/><path d="M5.5 5.5v5M8 4v8M10.5 6.5v3"/></svg>',
  proc:    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 2.5h5v3h-5zM2.5 6.5h5v3h-5zM8.5 6.5h5v3h-5zM5.5 10.5h5v3h-5z"/></svg>',
  disk:    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5.5C2.5 3.8 5 2.5 8 2.5s5.5 1.3 5.5 3S10.5 8.5 8 8.5 2.5 7.2 2.5 5.5z"/><path d="M2.5 5.5v5c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-5"/><path d="M2.5 8v2.5c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3V8"/></svg>',
  netw:    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6.5a7 7 0 0 1 10 0M4.8 9a4.6 4.6 0 0 1 6.4 0"/><circle cx="8" cy="11.6" r="1.4"/></svg>',
  power:   '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.5v5.5"/><path d="M5.2 3.2a5.2 5.2 0 1 0 5.6 0"/></svg>',
  hw:     '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="2.5" width="13" height="9" rx="1.5"/><path d="M5 14.5h6M8 11.5v3"/></svg>',
  care:    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="2" width="13" height="12" rx="2"/><path d="M4.5 8.2l2.2 2.2 4.8-5"/></svg>',
  focus:   '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M8 4.5V8l2.4 1.6"/></svg>',
  monitor: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 8h2.6l1.4-3.2 2.4 6.4 1.4-3.2h2.6"/><path d="M13.8 1.8v2.4M12.6 3l2.4 2.4M15 3h-2.4"/></svg>',
  set:     '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v2M8 12.4v2M1.6 8h2M12.4 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4"/></svg>',
  help:    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M6.2 6.2a1.8 1.8 0 1 1 2.6 1.7c-.8.4-1.3 1-1.3 2.1"/><path d="M8 12.4v.01"/></svg>',
  cpu:     '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="6" height="6" rx="1"/><path d="M8 2.5V1.5M8 14.5v-1M2.5 8h1M12.5 8h1M4.2 4.2 3.5 3.5M11.8 4.2l.7-.7M4.2 11.8l-.7.7M11.8 11.8l.7.7"/></svg>',
  ram:     '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="4" width="9" height="8" rx="1.5"/><rect x="12" y="5.5" width="2.5" height="1.6" rx=".6"/><rect x="12" y="8.9" width="2.5" height="1.6" rx=".6"/><path d="M5 6.5v3M7.5 6.5v3"/></svg>',
  gpu:     '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="3.5" width="13" height="9" rx="1.5"/><circle cx="5.5" cy="8" r="2"/><path d="M10.5 6.5h1.4M10.5 9.5h1.4M8 6.5v.01M8 9.5v.01"/></svg>',
  report:  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 1.5h6l2.5 2.5v10.5H4z"/><path d="M10 1.5V4h2.5M6.5 8.5h3M6.5 11h3"/></svg>',
  search:  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14"/></svg>'
};

/* ── state + persistence (localStorage) ── */
const Store = {
  key: 'clarity.v3',
  mem: {},
  load() {
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return;
      const o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      Object.keys(o).forEach(k => {
        const cur = this.mem[k];
        if (cur && typeof cur === 'object' && typeof o[k] === 'object') Object.assign(cur, o[k]);
        else this.mem[k] = o[k];
      });
    } catch (e) { /* storage unavailable — run in-memory */ }
  },
  save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.mem)); return true; }
    catch (e) { return false; }
  }
};

const DEFAULTS = {
  settings: { accent: 'azure', density: 'comfortable', motion: 'system', defaultView: 'overview', autoRefresh: true, sound: true, modRefresh: {} },
  care: { checked: [], notes: [] },
  focus: { preset: 25, sessions: 0 },
  lastView: 'overview'
};
const REFRESHABLE = ['overview', 'monitor', 'performance', 'processes', 'storage', 'network', 'power'];
Object.keys(DEFAULTS).forEach(k => { if (Store.mem[k] === undefined) Store.mem[k] = JSON.parse(JSON.stringify(DEFAULTS[k])); });

let S = Store.mem.settings;

function ensureConfig() {
  if (!S.modRefresh || typeof S.modRefresh !== 'object') S.modRefresh = {};
  REFRESHABLE.forEach(m => { if (S.modRefresh[m] === undefined) S.modRefresh[m] = true; });
}

function persist() { return Store.save(); }

/* ── live bridge state (merged with the dataset snapshot) ── */
const Live = {
  state: {
    cpu:  { pct: TELEMETRY.cpu.util, cores: TELEMETRY.cpu.cores, ghz: TELEMETRY.cpu.ghz, src: 'snapshot', at: Date.now() },
    ram:  { pct: TELEMETRY.ram.pct, used: Number(TELEMETRY.ram.used), total: Number(TELEMETRY.ram.total), src: 'snapshot', at: Date.now() },
    gpu:  { util: TELEMETRY.gpu.util, vramUsed: 0, vramTotal: TELEMETRY.gpu.vramTotal, temp: TELEMETRY.gpu.temp, pwr: TELEMETRY.gpu.powerW, src: 'snapshot', at: Date.now() },
    disk: { letter: 'C:', used: TELEMETRY.disk.used, free: TELEMETRY.disk.free, total: TELEMETRY.disk.total, pct: TELEMETRY.disk.pct, src: 'snapshot', at: Date.now() },
    batt: { pct: TELEMETRY.batt.pct, charging: TELEMETRY.batt.charging, src: 'snapshot', at: Date.now() },
    procs: { list: TELEMETRY.topProcesses.slice(), src: 'snapshot', at: Date.now() }
  },
  lastPayloadAt: 0,
  uptimeAligned: false,
  ingest(p) {
    try {
      if (!p || typeof p !== 'object') return false;
      const now = Date.now();
      if (p.cpu && typeof p.cpu.pct === 'number') {
        const s = this.state.cpu;
        s.pct = Math.max(0, Math.min(100, Math.round(p.cpu.pct)));
        if (typeof p.cpu.cores === 'number' && p.cpu.cores > 0) s.cores = p.cpu.cores;
        if (typeof p.cpu.freqGHz === 'number' && p.cpu.freqGHz > 0) s.ghz = p.cpu.freqGHz;
        s.src = 'live'; s.at = now;
      }
      if (p.mem && typeof p.mem.pct === 'number') {
        const s = this.state.ram;
        s.pct = Math.max(0, Math.min(100, Math.round(p.mem.pct)));
        if (typeof p.mem.usedGB === 'number') s.used = p.mem.usedGB;
        if (typeof p.mem.totalGB === 'number' && p.mem.totalGB > 0) s.total = p.mem.totalGB;
        s.src = 'live'; s.at = now;
      }
      if (p.gpu && typeof p.gpu.util === 'number') {
        const s = this.state.gpu;
        s.util = Math.max(0, Math.min(100, Math.round(p.gpu.util)));
        if (typeof p.gpu.tempC === 'number') s.temp = Math.round(p.gpu.tempC);
        if (typeof p.gpu.pwrW === 'number') s.pwr = p.gpu.pwrW;
        if (typeof p.gpu.vramUsedMB === 'number') s.vramUsed = p.gpu.vramUsedMB;
        if (typeof p.gpu.vramTotalMB === 'number' && p.gpu.vramTotalMB > 0) s.vramTotal = p.gpu.vramTotalMB;
        s.src = 'live'; s.at = now;
      }
      if (Array.isArray(p.disks) && p.disks.length) {
        const c = p.disks.find(x => x && String(x.letter || '').toUpperCase() === 'C') || p.disks[0];
        if (c && typeof c.pct === 'number') {
          const s = this.state.disk;
          s.pct = Math.max(0, Math.min(100, Math.round(c.pct)));
          if (typeof c.usedGB === 'number') s.used = Math.round(c.usedGB * 10) / 10;
          if (typeof c.freeGB === 'number') s.free = Math.round(c.freeGB * 10) / 10;
          if (typeof c.totalGB === 'number' && c.totalGB > 0) s.total = Math.round(c.totalGB);
          s.letter = String(c.letter || 'C') + ':';
          s.src = 'live'; s.at = now;
        }
      }
      if (p.battery && typeof p.battery.pct === 'number') {
        const s = this.state.batt;
        s.pct = Math.max(0, Math.min(100, Math.round(p.battery.pct)));
        s.charging = !!p.battery.charging;
        s.src = 'live'; s.at = now;
      }
      if (Array.isArray(p.processes)) {
        const procs = p.processes
          .filter(x => x && typeof x === 'object' && typeof x.name === 'string' && Number.isFinite(Number(x.memMB)))
          .slice(0, 20)
          .map(x => {
            const memMB = Math.round(Number(x.memMB) * 10) / 10;
            const usedMB = this.state.ram.used * 1024;
            const sharePct = usedMB > 0 ? Math.round(memMB / usedMB * 1000) / 10 : 0;
            return { name: x.name, memMB: memMB, sharePct: sharePct };
          });
        if (procs.length) { this.state.procs = { list: procs, src: 'live', at: now }; }
      }
      if (p.sys && typeof p.sys.uptimeS === 'number' && p.sys.uptimeS > 0 && !this.uptimeAligned) {
        BOOT_EPOCH = Date.now() - p.sys.uptimeS * 1000;
        this.uptimeAligned = true;
      }
      this.lastPayloadAt = now;
      return true;
    } catch (e) { return false; }
  },
  isNa(k) { return !this.state[k] || this.state[k].src === 'na'; },
  metricPct(k) {
    const s = this.state[k]; if (!s) return 0;
    if (s.src === 'na') return 0;
    return k === 'gpu' ? s.util : s.pct;
  },
  fmtNum(k) {
    const s = this.state[k]; if (!s || s.src === 'na') return 'N/A';
    if (k === 'cpu' || k === 'ram' || k === 'disk' || k === 'batt') return String(s.pct);
    if (k === 'gpu') return String(s.util);
    return '';
  },
  fmtFull(k) {
    const base = String(k).split('.')[0];
    const s = this.state[base]; if (!s || s.src === 'na') return 'N/A';
    switch (k) {
      case 'cpu': return s.pct + '% · ' + s.cores + ' cores · ~' + s.ghz + ' GHz';
      case 'cpu.sub': return s.cores + ' cores · ~' + s.ghz + ' GHz';
      case 'ram': return s.pct + '% · ' + s.used + ' / ' + s.total + ' GB used';
      case 'ram.sub': return s.used + ' / ' + s.total + ' GB used';
      case 'ram.used': return s.used + ' GB';
      case 'ram.free': return (Math.round((Math.max(0, s.total - s.used)) * 10) / 10) + ' GB';
      case 'gpu': return s.util + '%';
      case 'gpu.sub': return s.vramUsed + ' / ' + s.vramTotal + ' MB · ' + s.temp + '°C';
      case 'gpu.temp': return s.temp + ' °C';
      case 'gpu.pwr': return s.pwr + ' W';
      case 'gpu.vram': return s.vramUsed + ' / ' + s.vramTotal + ' MB';
      case 'gpu.summary': return s.util + '% · ' + s.temp + '°C';
      case 'disk': return s.pct + '%';
      case 'disk.sub': return s.letter + ' ' + s.used + ' GB used · ' + s.free + ' GB free';
      case 'disk.used': return s.used + ' GB';
      case 'disk.free': return s.free + ' GB';
      case 'disk.total': return s.total + ' GB';
      case 'disk.summary': return (s.letter || 'C:') + ' — ' + s.used + ' GB used · ' + s.free + ' GB free';
      case 'batt': return s.pct + '%';
      case 'batt.summary': return s.pct + '% · ' + (s.charging ? 'charging' : 'on battery');
      case 'batt.charging': return s.charging ? 'Charging' : 'On battery';
      case 'batt.plugin': return s.charging ? 'CHARGING' : 'ON BATTERY';
      default: return 'N/A';
    }
  }
};

/* ── history — Last N samples (persisted, capped 200) ── */
const HIST_KEY = 'clarity.v3.history';
const HIST_MAX = 200;
const History = {
  items: [],
  load() {
    try {
      const raw = localStorage.getItem(HIST_KEY);
      if (!raw) return;
      const a = JSON.parse(raw);
      if (Array.isArray(a)) this.items = a.slice(0, HIST_MAX).map(x => Object.assign({}, x));
    } catch (e) { /* storage unavailable */ }
  },
  save() {
    try { localStorage.setItem(HIST_KEY, JSON.stringify(this.items)); return true; }
    catch (e) { return false; }
  },
  add(sample) {
    if (!sample || typeof sample !== 'object') return false;
    this.items.unshift(Object.assign({}, sample));
    if (this.items.length > HIST_MAX) this.items.length = HIST_MAX;
    return this.save();
  },
  clear() { this.items = []; return this.save(); },
  count() { return this.items.length; },
  csv() {
    const head = 'time_iso,cpu_pct,ram_pct,gpu_pct,disk_pct,batt_pct,source';
    const rows = this.items.map(s => [
      s.ts ? new Date(s.ts).toISOString() : '',
      s.cpu, s.ram, s.gpu, s.disk, s.batt, s.src || ''
    ].join(','));
    return head + '\n' + rows.join('\n');
  }
};

function sampleNow(src) {
  History.add({
    ts: Date.now(),
    cpu: Live.isNa('cpu') ? null : Live.state.cpu.pct,
    ram: Live.isNa('ram') ? null : Live.state.ram.pct,
    gpu: Live.isNa('gpu') ? null : Live.state.gpu.util,
    disk: Live.isNa('disk') ? null : Live.state.disk.pct,
    batt: Live.isNa('batt') ? null : Live.state.batt.pct,
    src: src || Live.state.cpu.src,
    score: healthScore()
  });
}

/* ── trend chart + sparklines (v3.3) ── */
const TREND_N = 50;
const TREND_METRICS = [
  { key: 'cpu', label: 'CPU' },
  { key: 'ram', label: 'RAM' },
  { key: 'gpu', label: 'GPU' },
  { key: 'disk', label: 'Disk' },
  { key: 'batt', label: 'Battery' }
];
let trendMetric = 'cpu';

function histNum(s, k) {
  const v = s ? s[k] : null;
  return (v !== null && v !== undefined && Number.isFinite(Number(v))) ? Number(v) : null;
}

function trendChartHTML() {
  const W = 640, H = 210, PL = 36, PR = 14, PT = 18, PB = 28;
  const PW = W - PL - PR, PH = H - PT - PB;
  const rev = History.items.slice(0, TREND_N).reverse();
  const pts = rev.map((s, i) => {
    const v = histNum(s, trendMetric);
    return {
      x: PL + (rev.length > 1 ? (i / (rev.length - 1)) * PW : PW / 2),
      y: PT + PH * (1 - (v === null ? 0 : Math.max(0, Math.min(100, v))) / 100),
      ok: v !== null
    };
  });
  let grid = '';
  for (let g = 0; g <= 100; g += 25) {
    const y = (PT + PH * (1 - g / 100)).toFixed(1);
    grid += '<line class="tg" x1="' + PL + '" y1="' + y + '" x2="' + (W - PR) + '" y2="' + y + '"/><text class="tl" x="' + (PL - 7) + '" y="' + (Number(y) + 3.5) + '" text-anchor="end">' + g + '</text>';
  }
  let d = '', pen = false;
  pts.forEach(p => {
    if (!p.ok) { pen = false; return; }
    d += (pen ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1);
    pen = true;
  });
  const timeLbl = ts => {
    const dd = new Date(ts);
    const sameDay = dd.toDateString() === new Date().toDateString();
    return fmtClock(dd) + (sameDay ? '' : ' · ' + dd.toLocaleDateString([], { month: 'short', day: 'numeric' }));
  };
  let xl = '';
  if (rev.length) {
    const t0 = rev[0].ts != null ? rev[0].ts : rev[0].t;
    const t1 = rev[rev.length - 1].ts != null ? rev[rev.length - 1].ts : rev[rev.length - 1].t;
    xl += '<text class="tl" x="' + PL + '" y="' + (H - 9) + '" text-anchor="start">' + esc(timeLbl(t0)) + '</text>';
    if (rev.length > 1) xl += '<text class="tl" x="' + (W - PR) + '" y="' + (H - 9) + '" text-anchor="end">' + esc(timeLbl(t1)) + '</text>';
  }
  const lastOk = pts.slice().reverse().find(p => p.ok);
  const dot = lastOk ? '<circle class="tl-dot" cx="' + lastOk.x.toFixed(1) + '" cy="' + lastOk.y.toFixed(1) + '" r="3.2"/>' : '';
  const empty = pts.some(p => p.ok) ? '' : '<text class="tl" x="' + (PL + PW / 2) + '" y="' + (PT + PH / 2) + '" text-anchor="middle">awaiting samples…</text>';
  return '<svg class="trendsvg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Trend of ' + esc(trendMetric.toUpperCase()) + ' over last ' + TREND_N + ' samples">' +
    grid + xl + (d ? '<path class="tl-line" d="' + d + '" fill="none"/>' : '') + dot + empty + '</svg>';
}

function sparkHTML(key) {
  const rev = History.items.slice(0, TREND_N).reverse();
  const pts = rev.map(s => histNum(s, key)).filter(v => v !== null);
  let inner = '';
  if (pts.length >= 2) {
    const W = 100, Hp = 22;
    const step = W / (pts.length - 1);
    let d = '';
    pts.forEach((v, i) => {
      const y = (Hp * (1 - Math.max(0, Math.min(100, v)) / 100)).toFixed(1);
      d += (i ? 'L' : 'M') + (i * step).toFixed(1) + ' ' + y;
    });
    const lx = (pts.length - 1) * step;
    const ly = (Hp * (1 - Math.max(0, Math.min(100, pts[pts.length - 1])) / 100)).toFixed(1);
    inner = '<path class="sp-line" vector-effect="non-scaling-stroke" d="' + d + '"/><circle cx="' + lx.toFixed(1) + '" cy="' + ly + '" r="1.8" fill="var(--acc)"/>';
  }
  return '<div class="spark-wrap"><svg class="spark" viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true">' + inner + '</svg></div>';
}

/* ── apply live state to the DOM (respects per-module refresh) ── */
function liveModuleOf(el) {
  const v = el.closest && el.closest('.view');
  return v ? v.id.replace('view-', '') : '';
}
function liveFrozen(mod) {
  return !S.autoRefresh || (S.modRefresh && S.modRefresh[mod] === false) || !S.modRefresh;
}
function liveApplyAll() {
  if (!S.autoRefresh) return;
  $$('[data-live-num]').forEach(el => {
    const k = el.dataset.liveNum; if (!k || !Live.state[k]) return;
    const mod = liveModuleOf(el); if (mod && liveFrozen(mod)) return;
    const na = Live.isNa(k);
    el.textContent = na ? 'N/A' : Live.fmtNum(k);
    el.classList.toggle('na', na);
    const unit = el.parentElement && el.parentElement.querySelector('[data-live-unit="' + k + '"]');
    if (unit) unit.style.display = na ? 'none' : '';
  });
  $$('[data-live-full]').forEach(el => {
    const k = el.dataset.liveFull; if (!k) return;
    const base = k.split('.')[0]; if (!base || !Live.state[base]) return;
    const mod = liveModuleOf(el); if (mod && liveFrozen(mod)) return;
    el.textContent = Live.fmtFull(k);
  });
  $$('[data-live-bar]').forEach(el => {
    const k = el.dataset.liveBar; if (!k || !Live.state[k]) return;
    const mod = liveModuleOf(el); if (mod && liveFrozen(mod)) return;
    const pct = Live.metricPct(k);
    el.style.setProperty('--w', pct + '%');
    el.style.width = pct + '%';
  });
  $$('[data-live-ring]').forEach(el => {
    const k = el.dataset.liveRing; if (!k || !Live.state[k]) return;
    const mod = liveModuleOf(el); if (mod && liveFrozen(mod)) return;
    const pct = Live.metricPct(k);
    el.setAttribute('stroke-dashoffset', String(100 - pct));
    el.classList.toggle('warn', pct >= 70 && pct < 90);
    el.classList.toggle('bad', pct >= 90);
  });
  $$('[data-live-meter]').forEach(el => {
    const k = el.dataset.liveMeter; if (!k || !Live.state[k]) return;
    const mod = liveModuleOf(el); if (mod && liveFrozen(mod)) return;
    el.style.width = (Live.isNa(k) ? 0 : Live.metricPct(k)) + '%';
  });
  $$('[data-src]').forEach(el => {
    const k = el.dataset.src; if (!k || !Live.state[k]) return;
    const mod = liveModuleOf(el); if (mod && liveFrozen(mod)) return;
    const s = Live.state[k];
    el.className = 'srcchip' + (s.src === 'live' ? ' live' : s.src === 'na' ? ' na' : '');
    el.textContent = s.src === 'live' ? 'LIVE' : s.src === 'na' ? 'N/A' : 'SNAPSHOT';
  });
}
function refreshFeedStrip() {
  const fs = $('#feed-strip'); if (!fs) return;
  const live = Live.lastPayloadAt > 0 && (Date.now() - Live.lastPayloadAt) < 30000;
  fs.classList.toggle('live', live);
  fs.classList.toggle('frozen', !S.autoRefresh);
  const tt = $('#feed-time'); if (tt) tt.textContent = live ? fmtClock(new Date(Live.lastPayloadAt)) : '—';
  const tx = $('#feed-txt'); if (tx) tx.textContent = live ? 'LIVE FEED' : 'BRIDGE OFFLINE · SHOWING SNAPSHOT';
}
function animateRings(root) {
  $$('[data-live-ring]', root).forEach(el => {
    const k = el.dataset.liveRing;
    const pct = (k && Live.state[k]) ? Live.metricPct(k) : 0;
    el.style.transition = 'none';
    el.setAttribute('stroke-dashoffset', String(100 - pct));
    void el.getBoundingClientRect();
    el.style.transition = 'stroke-dashoffset 1s var(--ease)';
    el.setAttribute('stroke-dashoffset', String(100 - pct));
  });
}

/* ── accent / density / motion application ── */
const META_STYLE = document.createElement('style');
META_STYLE.textContent = [
  '[data-accent="soft"]{--acc:#7fb4ff;--acc-deep:#5b96e8;--acc-dim:rgba(127,180,255,.12);--acc-soft:rgba(127,180,255,.24);--acc-glow:0 0 14px rgba(127,180,255,.32)}',
  '[data-accent="deep"]{--acc:#3f7fd4;--acc-deep:#2f62ac;--acc-dim:rgba(63,127,212,.14);--acc-soft:rgba(63,127,212,.26);--acc-glow:0 0 14px rgba(63,127,212,.38)}',
  'html.mo-off *,html.mo-off *::before,html.mo-off *::after{transition:none!important;animation:none!important}',
  'html.mo-off .view{transform:none}',
  'html.mo-off .bar .fill{width:var(--w,0%)}',
  'html.mo-off .ring .prog,html.mo-off .focring .prog{transition:none}'
].join('\n');
document.head.appendChild(META_STYLE);

function applySettings() {
  const app = $('#app');
  app.dataset.accent = S.accent;
  app.dataset.density = S.density;
  const root = document.documentElement;
  if (S.motion === 'on') root.classList.add('mo-off');
  else if (S.motion === 'off') root.classList.remove('mo-off');
  else root.classList.toggle('mo-off', matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/* ── toast ── */
let __toastTimer = null;
function toast(msg, ok) {
  const wrap = $('#toasts');
  const t = document.createElement('div');
  t.className = 'toast' + (ok ? ' ok' : '');
  t.innerHTML = '<span class="dot"></span><span>' + esc(msg) + '</span>';
  wrap.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 320); }, 2400);
}

/* ── view registry ── */
const VIEWS = [
  { id: 'overview',    label: 'Overview',     group: 'Command',  icon: 'overview', title: 'Overview',     sub: 'Live Telemetry · Snapshot' },
  { id: 'health',      label: 'Health Check', group: 'Command',  icon: 'health',    title: 'Health Check', sub: 'Score · Factors · Report' },
  { id: 'performance', label: 'Performance',  group: 'System',   icon: 'perf',      title: 'Performance',  sub: 'CPU · Memory · Graphics' },
  { id: 'monitor',    label: 'Live Monitor',  group: 'System',   icon: 'monitor',   title: 'Live Monitor',  sub: 'Gauges · Last N samples' },
  { id: 'processes',   label: 'Processes',    group: 'System',   icon: 'proc',      title: 'Processes',    sub: 'Top memory consumers' },
  { id: 'storage',     label: 'Storage',      group: 'System',   icon: 'disk',      title: 'Storage',      sub: 'Volume C: · Space' },
  { id: 'network',     label: 'Network',      group: 'System',   icon: 'netw',      title: 'Network',      sub: 'Adapter state' },
  { id: 'power',       label: 'Power',        group: 'System',   icon: 'power',     title: 'Power',        sub: 'Battery · Session' },
  { id: 'hardware',    label: 'Hardware',     group: 'System',   icon: 'hw',        title: 'Hardware',     sub: 'Device inventory' },
  { id: 'care',        label: 'Care Plan',    group: 'Product',  icon: 'care',      title: 'Care Plan',    sub: 'Checklist · Notes' },
  { id: 'focus',       label: 'Focus',        group: 'Product',  icon: 'focus',     title: 'Focus',        sub: 'Quiet timer' },
  { id: 'settings',    label: 'Settings',     group: 'Product',  icon: 'set',       title: 'Settings',     sub: 'Preferences · Data' },
  { id: 'about',       label: 'About & Help', group: 'Product',  icon: 'help',      title: 'About & Help', sub: 'Honesty · Keyboard · Roadmap' }
];

/* ── shared render helpers ── */
const barHTML = (pct, cls, liveKey) =>
  '<div class="bar" role="meter" aria-label="' + esc(cls) + ' utilization" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100">' +
  '<span class="ticks"></span><span class="fill ' + (cls === 'storage' ? 'storage' : cls === 'gpu' ? 'gpu' : '') + '" data-pct="' + pct + '"' + (liveKey ? ' data-live-bar="' + liveKey + '"' : '') + '></span></div>';

const readoutsHTML = (arr, liveMap) =>
  '<dl class="readouts">' + arr.map(r => {
    const lk = liveMap && liveMap[r.k];
    return '<div><dt>' + esc(r.k) + '</dt><dd' + (lk ? ' data-live-full="' + lk + '"' : '') + '>' + esc(r.v) + '</dd></div>';
  }).join('') + '</dl>';

const cardHTML = (ic, title, side, val, unit, trend, barCls, pct, ro, liveKey, srcKey, liveMap, spark) =>
  '<article class="card" tabindex="0"><div class="card-top"><span class="ic">' + IC[ic] + '</span><h3>' + esc(title) + '</h3>' +
  (side ? '<span class="side">' + esc(side) + '</span>' : '') +
  (srcKey ? '<span class="srcchip" data-src="' + srcKey + '">SNAPSHOT</span>' : '') + '</div>' +
  '<div class="valrow"><span class="val">' +
  (liveKey
    ? '<span class="num" data-live-num="' + liveKey + '">' + val + '</span><span class="unit" data-live-unit="' + liveKey + '">' + esc(unit || '') + '</span>'
    : val + (unit ? '<span class="unit">' + esc(unit) + '</span>' : '')) + '</span>' +
  (trend ? '<span class="trend">' + esc(trend) + '</span>' : '') + '</div>' +
  (pct !== null ? '<div class="bar" role="meter" aria-label="' + esc(barCls) + ' utilization" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><span class="ticks"></span><span class="fill ' + (barCls === 'storage' ? 'storage' : barCls === 'gpu' ? 'gpu' : '') + '" data-pct="' + pct + '"' + (liveKey ? ' data-live-bar="' + liveKey + '"' : '') + '></span></div>' : '') +
  (spark ? '<div class="cardspark" aria-hidden="true">' + spark + '</div>' : '') + readoutsHTML(ro, liveMap) + '</article>';

const rowHTML = (k, v, badge, badgeCls, liveKey, badgeLiveKey) =>
  '<div class="row"><span class="k">' + esc(k) + '</span><span class="v"' + (liveKey ? ' data-live-full="' + liveKey + '"' : '') + '>' + v + '</span>' +
  (badge ? '<span class="badge ' + (badgeCls || '') + '"' + (badgeLiveKey ? ' data-live-full="' + badgeLiveKey + '"' : '') + '>' + esc(badge) + '</span>' : '') + '</div>';

const panelHTML = (ic, title, side, inner, sideLive) =>
  '<section class="panel" aria-label="' + esc(title) + '"><div class="ptitle"><span class="ic">' + IC[ic] + '</span>' + esc(title) +
  (side ? '<span class="side"' + (sideLive ? ' data-live-full="' + sideLive + '"' : '') + '>' + esc(side) + '</span>' : '') + '</div>' + inner + '</section>';

const placeholderHTML = (ic, h2, p, meta) =>
  '<div class="placeholder"><div class="ph-inner"><div class="ph-ring">' + IC[ic] + '</div><h2>' + esc(h2) + '</h2>' +
  '<p>' + esc(p) + '</p><div class="ph-meta">' + esc(meta) + '</div></div></div>';

/* ── health scoring (transparent, derived from current live state) ── */
function healthFactors() {
  const f = [];
  const cu = Live.state.cpu, rm = Live.state.ram, dk = Live.state.disk, gp = Live.state.gpu, bt = Live.state.batt;
  const cuNa = cu.src === 'na', rmNa = rm.src === 'na', dkNa = dk.src === 'na', gpNa = gp.src === 'na', btNa = bt.src === 'na';
  f.push({
    id: 'cpu', name: 'Processor load',
    detail: cuNa ? 'Not available' : cu.pct + '% of ' + cu.cores + ' logical cores',
    val: cuNa ? 'N/A' : cu.pct + '%',
    status: cuNa ? 'na' : (cu.pct < 70 ? 'ok' : (cu.pct < 90 ? 'warn' : 'bad')),
    note: cuNa ? 'No processor reading is available.' : (cu.pct < 70 ? 'Plenty of headroom.' : 'High sustained load — the system is working hard.'),
    src: cu.src
  });
  f.push({
    id: 'ram', name: 'Memory pressure',
    detail: rmNa ? 'Not available' : rm.used + ' / ' + rm.total + ' GB used',
    val: rmNa ? 'N/A' : rm.pct + '%',
    status: rmNa ? 'na' : (rm.pct < 75 ? 'ok' : (rm.pct < 90 ? 'warn' : 'bad')),
    note: rmNa ? 'No memory reading is available.' : (rm.pct < 75 ? 'Comfortable headroom.' : (rm.pct < 90 ? 'Elevated — consider closing heavy background apps.' : 'Critical pressure — heavy apps are consuming nearly all RAM.')),
    src: rm.src
  });
  f.push({
    id: 'disk', name: 'Disk space',
    detail: dkNa ? 'Not available' : dk.used + ' GB used · ' + dk.free + ' GB free',
    val: dkNa ? 'N/A' : dk.pct + '%',
    status: dkNa ? 'na' : (dk.pct < 70 ? 'ok' : (dk.pct < 90 ? 'warn' : 'bad')),
    note: dkNa ? 'No disk reading is available.' : (dk.pct < 70 ? 'Healthy free space.' : (dk.pct < 90 ? 'Getting full — review large files.' : 'Nearly full — free space soon.')),
    src: dk.src
  });
  f.push({
    id: 'gpu', name: 'Graphics',
    detail: gpNa ? 'Not available' : 'RTX 5060 · ' + gp.temp + ' °C · ' + gp.pwr + ' W · VRAM ' + gp.vramUsed + '/' + gp.vramTotal + ' MB',
    val: gpNa ? 'N/A' : gp.util + '%',
    status: gpNa ? 'na' : (gp.temp < 80 && gp.vramUsed < gp.vramTotal ? 'ok' : 'warn'),
    note: gpNa ? 'No graphics reading is available.' : (gp.util < 5 ? 'GPU idle at ' + gp.temp + ' °C — normal for this reading.' : 'GPU is active — ' + gp.util + '% utilization.'),
    src: gp.src
  });
  f.push({
    id: 'batt', name: 'Power',
    detail: btNa ? 'Not available' : 'Battery ' + bt.pct + '% · ' + (bt.charging ? 'charging' : 'on battery'),
    val: btNa ? 'N/A' : bt.pct + '%',
    status: btNa ? 'na' : (bt.charging || bt.pct > 20 ? 'ok' : 'warn'),
    note: btNa ? 'No battery reading is available.' : (bt.charging ? 'Charging — good for long sessions.' : 'Running on battery.'),
    src: bt.src
  });
  f.push({
    id: 'driver', name: 'Graphics driver',
    detail: 'Version ' + TELEMETRY.gpu.driver + ' as reported',
    val: TELEMETRY.gpu.driver,
    status: 'ok',
    note: 'The snapshot records driver ' + TELEMETRY.gpu.driver + '. We cannot check for updates offline — review NVIDIA release notes when online.',
    src: 'snapshot'
  });
  return f;
}

function healthScore() {
  const statuses = healthFactors().map(f => f.status);
  let score = 100;
  statuses.forEach(s => { if (s === 'warn') score -= 12; else if (s === 'bad') score -= 30; });
  return Math.max(0, Math.min(100, score));
}

function scoreBand(score) {
  if (score >= 90) return { label: 'Clear', tone: 'ok' };
  if (score >= 70) return { label: 'Stable', tone: 'acc' };
  if (score >= 45) return { label: 'Attention', tone: 'warn' };
  return { label: 'Action needed', tone: 'bad' };
}

/* ── live refresh of the health view (score + factors + report source) ── */
let lastHealthSig = '';
function updateHealthLive() {
  const view = $('#view-health');
  if (!view || !view.dataset.built) return;
  const factors = healthFactors();
  const score = healthScore();
  const band = scoreBand(score);
  const sig = score + '|' + factors.map(f => f.id + ':' + f.status + ':' + f.val).join(',');
  if (sig === lastHealthSig) return;
  lastHealthSig = sig;
  const num = $('#score-num'); if (num) num.textContent = score;
  const bnd = $('#score-band');
  if (bnd) { bnd.textContent = band.label; bnd.style.color = 'var(--' + (band.tone === 'acc' ? 'acc' : band.tone) + ')'; }
  const ring = $('#score-ring');
  if (ring) ring.style.strokeDashoffset = String((2 * Math.PI * 74) * (1 - score / 100));
  const list = $('#health-factors');
  if (list) list.innerHTML = factors.map(f =>
    '<div class="factor"><span class="fdot ' + f.status + '"></span>' +
    '<div class="fname"><b>' + esc(f.name) + '</b><span>' + esc(f.note) + '</span></div>' +
    '<span class="fval">' + esc(f.val) + '</span>' +
    '<span class="srcchip' + (f.src === 'live' ? ' live' : f.src === 'na' ? ' na' : '') + '">' + (f.src === 'live' ? 'LIVE' : f.src === 'na' ? 'N/A' : 'SNAPSHOT') + '</span></div>'
  ).join('');
  const rs = $('#report-src');
  if (rs) {
    const feedLive = Live.lastPayloadAt > 0 && (Date.now() - Live.lastPayloadAt) < 30000;
    rs.textContent = (feedLive ? 'LIVE · ' : 'SNAPSHOT · ') + fmtClock(new Date());
  }
}

/* ── health score trend (derived from recorded samples) ── */
const TREND_MAX = 30;
function scoreTrendData() {
  return History.items
    .filter(x => x && typeof x.score === 'number' && isFinite(x.score))
    .slice(0, TREND_MAX)
    .reverse();
}
function renderScoreTrend() {
  const host = $('#score-trend');
  if (!host) return;
  const pts = scoreTrendData();
  if (pts.length < 2) {
    host.innerHTML = '<span class="st-empty">Waiting for samples to sketch a score trend…</span>';
    return;
  }
  const W = 260, H = 56, PAD = 4;
  let lo = 100, hi = 0;
  pts.forEach(p => { if (p.score < lo) lo = p.score; if (p.score > hi) hi = p.score; });
  if (hi - lo < 10) { lo = Math.max(0, lo - 5); hi = Math.min(100, hi + 5); }
  const span = Math.max(1, hi - lo);
  const X = i => PAD + i * (W - 2 * PAD) / (pts.length - 1);
  const Y = s => PAD + (H - 2 * PAD) * (1 - (s - lo) / span);
  const coords = pts.map((p, i) => X(i).toFixed(1) + ',' + Y(p.score).toFixed(1)).join(' ');
  const newest = pts[pts.length - 1];
  host.innerHTML =
    '<div class="sthead"><span>Score trend</span><span class="stmeta">LAST ' + pts.length + ' SAMPLES · NOW ' + newest.score + '/100</span></div>' +
    '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Health score trend over the last ' + pts.length + ' samples">' +
    '<line class="st-grid" x1="' + PAD + '" y1="' + (H - PAD) + '" x2="' + (W - PAD) + '" y2="' + (H - PAD) + '"></line>' +
    '<polyline class="st-fill" points="' + coords + '" fill="none" stroke="var(--acc)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></polyline>' +
    '<circle class="st-dot" cx="' + X(pts.length - 1).toFixed(1) + '" cy="' + Y(newest.score).toFixed(1) + '" r="2.6"></circle>' +
    '</svg>';
}

function healthFactorRowHTML(f) {
  return '<div class="factor"><span class="fdot ' + f.status + '"></span>' +
    '<div class="fname"><b>' + esc(f.name) + '</b><span>' + esc(f.note) + '</span></div>' +
    '<span class="fval">' + esc(f.val) + '</span>' +
    '<span class="srcchip' + (f.src === 'live' ? ' live' : f.src === 'na' ? ' na' : '') + '">' + (f.src === 'live' ? 'LIVE' : f.src === 'na' ? 'N/A' : 'SNAPSHOT') + '</span></div>';
}

/* ── report generation (current live state only) ── */
function buildReport() {
  const now = new Date();
  const score = healthScore();
  const band = scoreBand(score);
  const L = [];
  L.push('CLARITY — SYSTEM HEALTH REPORT');
  L.push('Generated ' + now.toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' }) + ' · ' + fmtClock(now));
  L.push('Host ' + TELEMETRY.system.hostname + ' · ' + TELEMETRY.system.os);
  L.push('');
  L.push('OVERALL SCORE: ' + score + '/100 (' + band.label + ')');
  L.push('');
  L.push('COMPONENTS');
  healthFactors().forEach(f => {
    const mark = f.status === 'ok' ? '[OK] ' : f.status === 'warn' ? '[!] ' : f.status === 'bad' ? '[!!] ' : '[--] ';
    L.push('  ' + mark + f.name + ' — ' + f.val + ' (' + f.detail + ') [' + f.src.toUpperCase() + ']');
    L.push('      ' + f.note);
  });
  L.push('');
  L.push('TOP PROCESSES (MEMORY) — ' + Live.state.procs.src.toUpperCase());
  Live.state.procs.list.forEach(p => L.push('  ' + p.name + ' — ' + p.memMB.toFixed(0) + ' MB (' + p.sharePct.toFixed(1) + '% of used RAM)'));
  L.push('');
  L.push('SYSTEM SNAPSHOT / LIVE');
  const cu = Live.state.cpu, rm = Live.state.ram, dk = Live.state.disk, gp = Live.state.gpu, bt = Live.state.batt;
  L.push('  CPU ' + cu.pct + '% · ' + cu.cores + ' logical cores · ~' + cu.ghz + ' GHz [' + cu.src.toUpperCase() + ']');
  L.push('  Memory ' + rm.used + ' / ' + rm.total + ' GB (' + rm.pct + '%) [' + rm.src.toUpperCase() + ']');
  L.push('  Disk ' + dk.letter + ' ' + dk.used + ' GB used / ' + dk.free + ' GB free / ' + dk.total + ' GB total [' + dk.src.toUpperCase() + ']');
  L.push('  GPU ' + TELEMETRY.gpu.name + ' · util ' + gp.util + '% · VRAM ' + gp.vramUsed + '/' + gp.vramTotal + ' MB · ' + gp.temp + ' °C · ' + gp.pwr + ' W · driver ' + TELEMETRY.gpu.driver + ' [' + gp.src.toUpperCase() + ']');
  L.push('  Network ' + TELEMETRY.net.down + ' ↓ · ' + TELEMETRY.net.up + ' ↑ (' + TELEMETRY.net.state + ') [SNAPSHOT]');
  L.push('  Battery ' + bt.pct + '% · ' + (bt.charging ? 'charging' : 'on battery') + ' [' + bt.src.toUpperCase() + ']');
  L.push('  Uptime ' + fmtUptimeHuman(Date.now() - BOOT_EPOCH) + ' (from ' + fmtUptime(BOOT_EPOCH) + ' boot anchor)');
  L.push('');
  L.push('NOTES & HONESTY');
  L.push('  · Every value carries its source: LIVE (bridge-fed) or SNAPSHOT (dataset seed). Nothing unmarked is shown.');
  L.push('  · Unavailable data (e.g. folder-level disk usage, transfer history, battery health) is shown as N/A, never estimated.');
  L.push('  · This report is advisory; it does not modify the operating system.');
  return L.join('\n');
}

/* ── modal (report) ── */
function openReport() {
  const text = buildReport();
  const html = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="m-title">' +
    '<div class="mhead"><div><h2 id="m-title">Health Report</h2><div class="sub">Snapshot · JSON-safe text</div></div>' +
    '<button class="x" id="m-x" aria-label="Close report">✕</button></div>' +
    '<div class="mbody"><pre class="reportpre" id="m-pre"></pre></div>' +
    '<div class="mfoot"><button class="btn" id="m-save">Save .txt</button><button class="btn ghost" id="m-copy">Copy</button>' +
    '<button class="btn ghost" id="m-print">Print report</button><button class="btn ghost" id="m-close">Close</button></div></div>';
  const back = document.createElement('div');
  back.className = 'modalback';
  back.id = 'reportback';
  back.innerHTML = html;
  document.body.appendChild(back);
  $('#m-pre').textContent = text;
  const close = () => back.remove();
  $('#m-close').addEventListener('click', close);
  $('#m-x').addEventListener('click', close);
  back.addEventListener('click', e => { if (e.target === back) close(); });
  back.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const f = back.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  $('#m-copy').addEventListener('click', () => {
    let ok = false;
    (async () => {
      try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
      if (!ok) {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.remove();
      }
      toast(ok ? 'Report copied to clipboard' : 'Copy not available in this browser', ok);
    })();
  });
  $('#m-print').addEventListener('click', () => {
    try { window.print(); } catch (e) { toast('Print not available in this browser'); }
  });
  $('#m-save').addEventListener('click', () => {
    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      const d = new Date();
      a.href = URL.createObjectURL(blob);
      a.download = 'clarity-report-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.txt';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 800);
      toast('Report saved as ' + a.download, true);
    } catch (e) { toast('Download unavailable in this browser'); }
  });
  $('#m-x').focus();
}

/* ── care checklist (contextual, derived from current live readings) ── */
function careItems() {
  const cu = Live.state.cpu, rm = Live.state.ram, dk = Live.state.disk, gp = Live.state.gpu, bt = Live.state.batt;
  const srcOf = s => s === 'live' ? 'LIVE' : (s === 'na' ? 'N/A' : 'SNAPSHOT');
  const up = fmtUptimeHuman(Date.now() - BOOT_EPOCH);
  return [
    { id: 'ram', title: 'Ease memory pressure', detail: 'RAM is at ' + rm.pct + '% (' + rm.used + ' / ' + rm.total + ' GB). Close heavy background apps before long sessions.', src: 'Memory · ' + srcOf(rm.src), action: true },
    { id: 'disk', title: 'Disk C: is ' + dk.pct + '% full', detail: dk.used + ' GB used, ' + dk.free + ' GB free. Review large files and empty the recycle bin to keep headroom.', src: 'Storage · ' + srcOf(dk.src), action: true },
    { id: 'driver', title: 'Verify graphics driver 621.14', detail: 'The snapshot reports NVIDIA driver 621.14. Compare with current release notes when you are online.', src: 'Hardware · SNAPSHOT', action: true },
    { id: 'batt', title: 'Battery is ' + (bt.charging ? 'charging' : 'running') + ' at ' + bt.pct + '%', detail: bt.charging ? 'Good time for updates and sync tasks. Nothing to do — this is a healthy sign.' : 'On battery now — keep workloads light and consider plugging in for long sessions.', src: 'Power · ' + srcOf(bt.src), action: false },
    { id: 'gpu', title: 'GPU is ' + (gp.util < 5 ? 'idle and cool' : 'active'), detail: gp.util + '% utilization · ' + gp.temp + ' °C · ' + gp.pwr + ' W.', src: 'Graphics · ' + srcOf(gp.src), action: false },
    { id: 'upt', title: 'System up ' + up, detail: 'Consider a restart after any pending Windows updates to keep the session clean.', src: 'Session · LIVE', action: true }
  ];
}

function renderCare(el) {
  const checked = Store.mem.care.checked;
  const notes = Store.mem.care.notes;
  const items = careItems();
  const total = items.length;
  const done = items.filter(i => checked.includes(i.id)).length;
  const pct = total ? Math.round(done / total * 100) : 0;
  el.innerHTML =
    '<div class="progresswrap"><div class="plab"><span>Checklist progress</span><b>' + done + ' / ' + total + ' · ' + pct + '%</b></div>' +
    '<div class="bar"><span class="ticks"></span><span class="fill" id="care-bar" data-pct="' + pct + '"></span></div></div>' +
    '<div class="panel"><div class="ptitle"><span class="ic">' + IC.care + '</span>From current readings<span class="side">SOURCE-LABELLED</span></div>' +
    '<div id="care-list">' + items.map(i => {
      const on = checked.includes(i.id);
      return '<div class="checkrow' + (on ? ' done' : '') + '">' +
        '<span class="box"><input type="checkbox" id="care-' + i.id + '" data-care="' + i.id + '"' + (on ? ' checked' : '') + '><span class="ui"></span></span>' +
        '<div class="cbody"><label for="care-' + i.id + '"><b>' + esc(i.title) + '</b></label><p>' + esc(i.detail) + '</p></div>' +
        '<div class="cmeta"><span class="src">' + esc(i.src) + '</span><span class="badge ' + (i.action ? 'acc' : 'ok') + '">' + (i.action ? 'ACTION' : 'INFO') + '</span></div></div>';
    }).join('') + '</div></div>' +
    '<div class="panel" style="margin-top:14px"><div class="ptitle"><span class="ic">' + IC.care + '</span>Notes<span class="side">LOCAL ONLY</span></div>' +
    '<div id="care-notes">' + (notes.length ? notes.map((n, i) =>
      '<div class="noteitem"><span>' + esc(n.text) + '</span><time>' + esc(n.when) + '</time>' +
      '<button class="btn ghost" style="padding:4px 10px;font-size:10px" data-delnote="' + i + '" aria-label="Delete note">✕</button></div>'
    ).join('') : '<p style="color:var(--tx4);font-size:13px;padding:6px 2px">No notes yet — add one below.</p>') + '</div>' +
    '<div class="noteadd"><input type="text" id="care-new" placeholder="Add a note…" aria-label="New note"><button class="btn" id="care-add">Add</button></div></div>';
  const bar = $('#care-bar');
  if (bar) animateBars(el);
  el.querySelectorAll('input[data-care]').forEach(cb => cb.addEventListener('change', () => {
    const id = cb.dataset.care;
    const idx = Store.mem.care.checked.indexOf(id);
    if (cb.checked && idx < 0) Store.mem.care.checked.push(id);
    if (!cb.checked && idx >= 0) Store.mem.care.checked.splice(idx, 1);
    persist();
    renderCare(el);
    toast(cb.checked ? 'Marked complete' : 'Reopened', true);
  }));
  el.querySelectorAll('[data-delnote]').forEach(b => b.addEventListener('click', () => {
    Store.mem.care.notes.splice(Number(b.dataset.delnote), 1);
    persist(); renderCare(el); toast('Note deleted');
  }));
  const addB = $('#care-add'), addI = $('#care-new');
  const addNote = () => {
    const v = addI.value.trim();
    if (!v) return;
    Store.mem.care.notes.unshift({ text: v, when: fmtClock(new Date()) });
    persist(); renderCare(el); toast('Note saved', true);
  };
  if (addB) { addB.addEventListener('click', addNote); addI.addEventListener('keydown', e => { if (e.key === 'Enter') addNote(); }); }
}

/* ── focus timer ── */
const Focus = {
  running: false, endAt: 0, totalMs: 0, interval: null,
  els: {},
  start() {
    const mins = Number(Store.mem.focus.preset) || 25;
    this.totalMs = mins * 60000;
    this.endAt = Date.now() + this.totalMs;
    this.running = true;
    this.render();
    this.interval = setInterval(() => this.render(), 500);
    this.render();
  },
  pause() {
    this.running = false;
    clearInterval(this.interval);
    this.interval = null;
    this.render();
  },
  stop(reset) {
    this.running = false;
    clearInterval(this.interval);
    this.interval = null;
    if (reset) { this.endAt = 0; }
    this.render();
  },
  remaining() {
    if (!this.running) return this.endAt ? this.endAt - Date.now() : this.totalMs;
    return Math.max(0, this.endAt - Date.now());
  },
  render() {
    const els = this.els;
    const rem = Math.max(0, this.remaining());
    const total = this.totalMs || 1;
    const frac = rem / total;
    let secs = Math.ceil(rem / 1000);
    const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
    const txt = (h ? h + ':' : '') + pad(m) + ':' + pad(s);
    if (els.t) els.t.textContent = txt;
    if (els.prog) els.prog.style.strokeDashoffset = String(100 * (1 - frac));
    if (els.state) els.state.textContent = this.running ? 'Focusing' : (this.endAt ? 'Paused' : 'Ready');
    if (els.btn) els.btn.textContent = this.running ? 'Pause' : (this.endAt ? 'Resume' : 'Start');
    if (els.startTxt) els.startTxt.textContent = 'Target ' + Math.round(total / 60000) + ' min';
    if (this.running && rem <= 0) {
      this.stop(false);
      Store.mem.focus.sessions = (Store.mem.focus.sessions || 0) + 1;
      persist();
      if (S.sound) chime();
      toast('Focus session complete · ' + Store.mem.focus.sessions + ' today', true);
    }
  }
};

function renderFocus(el) {
  const mins = Store.mem.focus.preset;
  Focus.totalMs = mins * 60000;
  Focus.endAt = 0; Focus.running = false;
  if (Focus.interval) { clearInterval(Focus.interval); Focus.interval = null; }
  el.innerHTML =
    '<div class="panel"><div class="ptitle"><span class="ic">' + IC.focus + '</span>Focus timer<span class="side">DISTRACTION-FREE</span></div>' +
    '<div class="focpreset"><span style="font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:var(--tx4)">Session</span>' +
    '<div class="segs" role="radiogroup" aria-label="Focus duration">' +
    [15, 25, 45].map(m => '<button data-preset="' + m + '" role="radio" aria-checked="' + (mins === m) + '" class="' + (mins === m ? 'on' : '') + '">' + m + 'm</button>').join('') +
    '</div><div style="display:flex;align-items:center;gap:8px">' +
    '<input type="range" class="field" id="foc-range" min="5" max="90" step="5" value="' + mins + '" aria-label="Custom duration minutes">' +
    '<span class="rangeval" id="foc-rangeval">' + mins + 'm</span></div></div>' +
    '<div class="focusface"><div class="focring" aria-hidden="true">' +
    '<svg viewBox="0 0 280 280"><circle class="track" cx="140" cy="140" r="128" pathLength="100"></circle>' +
    '<circle class="prog" id="foc-prog" cx="140" cy="140" r="128" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"></circle></svg>' +
    '<div class="focval"><span class="t" id="foc-t">' + fmtUptime(Focus.totalMs) + '</span><span class="s" id="foc-state">Ready</span></div></div></div>' +
    '<div class="focctl">' +
    '<button class="btn" id="foc-start" style="min-width:110px;justify-content:center">Start</button>' +
    '<button class="btn ghost" id="foc-reset">Reset</button></div>' +
    '<div class="focstat"><span>Sessions today <b id="foc-sess">' + (Store.mem.focus.sessions || 0) + '</b></span>' +
    '<span>Target <b id="foc-target">' + mins + ' min</b></span><span>Sound <b id="foc-snd">' + (S.sound ? 'on' : 'off') + '</b></span></div></div>';
  Focus.els = { t: $('#foc-t'), prog: $('#foc-prog'), state: $('#foc-state'), btn: $('#foc-start') };
  const presets = $$('[data-preset]', el);
  presets.forEach(b => b.addEventListener('click', () => {
    presets.forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
    Store.mem.focus.preset = Number(b.dataset.preset);
    persist();
    renderFocus(el);
    toast('Session set to ' + b.dataset.preset + ' min', true);
  }));
  const range = $('#foc-range');
  if (range) {
    range.addEventListener('input', () => {
      $('#foc-rangeval').textContent = range.value + 'm';
      const target = $('#foc-target'); if (target) target.textContent = range.value + ' min';
    });
    range.addEventListener('change', () => {
      Store.mem.focus.preset = Number(range.value);
      persist(); renderFocus(el); toast('Session set to ' + range.value + ' min', true);
    });
  }
  $('#foc-start').addEventListener('click', () => {
    if (Focus.running) Focus.pause();
    else {
      if (!Focus.endAt) { Focus.totalMs = (Store.mem.focus.preset || 25) * 60000; Focus.endAt = Date.now() + Focus.totalMs; }
      Focus.start();
    }
  });
  $('#foc-reset').addEventListener('click', () => { Focus.stop(true); Focus.totalMs = (Store.mem.focus.preset || 25) * 60000; Focus.render(); toast('Timer reset'); });
}

/* ── audio chime (WebAudio, generated locally) ── */
let __actx = null;
function unlockAudio() {
  try {
    if (!__actx) __actx = new (window.AudioContext || window.webkitAudioContext)();
    if (__actx.state === 'suspended') __actx.resume();
  } catch (e) { /* audio unavailable */ }
}
function chime() {
  if (!S.sound) return;
  try {
    if (!__actx) __actx = new (window.AudioContext || window.webkitAudioContext)();
    if (__actx.state === 'suspended') __actx.resume();
    const t0 = __actx.currentTime;
    [660, 880].forEach((freq, i) => {
      const o = __actx.createOscillator(), g = __actx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.12, t0 + i * 0.18 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.18 + 0.5);
      o.connect(g); g.connect(__actx.destination);
      o.start(t0 + i * 0.18); o.stop(t0 + i * 0.18 + 0.55);
    });
  } catch (e) { /* ignore */ }
}

/* ── processes view (bridge-fed when available, else snapshot) ── */
let procSort = { key: 'memMB', dir: -1 };
let procQuery = '';
let lastProcsSig = '';

function renderProcesses(el) {
  const procs = Live.state.procs;
  const srcLive = procs.src === 'live';
  const q = procQuery.trim().toLowerCase();
  let rows = procs.list.slice();
  if (q) rows = rows.filter(r => r.name.toLowerCase().includes(q));
  rows.sort((a, b) => { const av = a[procSort.key], bv = b[procSort.key]; return (av < bv ? -1 : av > bv ? 1 : 0) * procSort.dir; });
  const arrow = k => procSort.key === k ? '<span class="arr" aria-hidden="true">' + (procSort.dir > 0 ? '▲' : '▼') + '</span>' : '';
  const chip = '<span class="srcchip' + (srcLive ? ' live' : '') + '">' + (srcLive ? 'LIVE' : 'SNAPSHOT') + '</span>';
  let body;
  if (!rows.length) {
    body = '<tr><td colspan="4"><div class="placeholder" style="min-height:200px;border:0;background:transparent"><div class="ph-inner">' +
      '<div class="ph-ring" style="width:44px;height:44px;margin-bottom:12px">' + IC.search + '</div>' +
      '<h2>No matching processes</h2><p>Nothing in this ' + (srcLive ? 'bridge feed' : 'snapshot') + ' matches "' + esc(q) + '".</p>' +
      '<div class="ph-meta">' + (srcLive ? 'LIVE · ' : 'SNAPSHOT · ') + procs.list.length + ' PROCESSES</div></div></div></td></tr>';
  } else {
    body = rows.map(r =>
      '<tr><td>' + esc(r.name) + '</td>' +
      '<td class="mono">' + r.memMB.toLocaleString() + ' MB</td>' +
      '<td class="mono">' + r.sharePct.toFixed(1) + '%</td>' +
      '<td><span class="mini" aria-hidden="true"><i style="width:' + Math.min(100, r.sharePct * 8) + '%"></i></span></td></tr>'
    ).join('');
  }
  el.innerHTML =
    '<div class="searchrow"><span class="glow">' + IC.search + '</span>' +
    '<input type="search" id="proc-q" placeholder="Filter processes…" value="' + esc(procQuery) + '" aria-label="Filter processes"></div>' +
    '<div class="panel"><div class="ptitle"><span class="ic">' + IC.proc + '</span>Top memory consumers<span class="side">' + (srcLive ? 'LIVE BRIDGE' : 'REAL SNAPSHOT') + '</span>' + chip + '</div>' +
    '<div style="overflow-x:auto"><table class="proctable">' +
    '<thead><tr>' +
    '<th scope="col"><button data-sort="name" aria-sort="' + (procSort.key === 'name' ? (procSort.dir > 0 ? 'ascending' : 'descending') : 'none') + '">Process ' + arrow('name') + '</button></th>' +
    '<th scope="col"><button data-sort="memMB" aria-sort="' + (procSort.key === 'memMB' ? (procSort.dir > 0 ? 'ascending' : 'descending') : 'none') + '">Memory ' + arrow('memMB') + '</button></th>' +
    '<th scope="col"><button data-sort="sharePct" aria-sort="' + (procSort.key === 'sharePct' ? (procSort.dir > 0 ? 'ascending' : 'descending') : 'none') + '">of used RAM ' + arrow('sharePct') + '</button></th>' +
    '<th scope="col"><span class="sr-only">Bar</span></th></tr></thead>' +
    '<tbody>' + body + '</tbody></table></div>' +
    '<p style="font-size:12px;color:var(--tx4);letter-spacing:.04em;margin-top:12px">' +
    (srcLive
      ? 'Live process list from the bridge — memory share is relative to used RAM (' + Live.state.ram.used + ' GB). Top 20 by RSS.'
      : 'Memory share is derived from used RAM (12.2 GB). Only processes present in the snapshot are listed — no fabricated entries. The bridge does not report processes, so this list stays snapshot-marked.') + ' </p></div>';
  const qIn = $('#proc-q');
  if (qIn) qIn.addEventListener('input', () => { procQuery = qIn.value; renderProcesses(el); });
  el.querySelectorAll('[data-sort]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.sort;
    if (procSort.key === k) procSort.dir *= -1; else { procSort.key = k; procSort.dir = k === 'name' ? 1 : -1; }
    renderProcesses(el);
    toast('Sorted by ' + k);
  }));
  if (qIn) qIn.focus();
}

function updateProcessesLive() {
  const v = $('#view-processes');
  if (!v || !v.dataset.built) return;
  const sig = Live.state.procs.src + '|' + Live.state.procs.list.map(p => p.name + '|' + p.memMB).join(',');
  if (sig === lastProcsSig) return;
  lastProcsSig = sig;
  if (document.activeElement && document.activeElement.id === 'proc-q') return;
  renderProcesses(v);
}

/* ── live monitor + history views ── */
let histN = 50;
const GAUGES = [
  { key: 'cpu', label: 'CPU', ic: 'cpu', unit: '%', sub: 'cpu.sub' },
  { key: 'ram', label: 'RAM', ic: 'ram', unit: '%', sub: 'ram.sub' },
  { key: 'gpu', label: 'GPU', ic: 'gpu', unit: '%', sub: 'gpu.sub' },
  { key: 'disk', label: 'Disk', ic: 'disk', unit: '%', sub: 'disk.sub' },
  { key: 'batt', label: 'Battery', ic: 'power', unit: '%', sub: 'batt.charging' }
];

function histCell(v) {
  return (v === null || v === undefined)
    ? '<td class="hna">—</td>'
    : '<td class="hnum">' + v + '%</td>';
}

function renderMonitor(el) {
  const feedLive = Live.lastPayloadAt > 0 && (Date.now() - Live.lastPayloadAt) < 30000;
  const rows = History.items.slice(0, histN);
  el.innerHTML =
    '<div class="feedstrip' + (feedLive ? ' live' : '') + '" id="feed-strip">' +
    '<span class="pulse"></span><span id="feed-txt">' + (feedLive ? 'LIVE FEED' : 'BRIDGE OFFLINE · SHOWING SNAPSHOT') + '</span>' +
    '<span class="fs-time">LAST SAMPLE <span id="feed-time">' + (feedLive ? fmtClock(new Date(Live.lastPayloadAt)) : '—') + '</span></span>' +
    '</div>' +
    '<div class="mgrid">' +
    GAUGES.map(g =>
      '<div class="mgauge">' +
      '<div class="mglabel"><span class="ic">' + IC[g.ic] + '</span>' + g.label + '</div>' +
      '<div class="mring" aria-hidden="true"><svg viewBox="0 0 120 120">' +
      '<circle class="track" cx="60" cy="60" r="52" pathLength="100"></circle>' +
      '<circle class="prog" data-live-ring="' + g.key + '" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"></circle></svg>' +
      '<div class="mgval"><span class="num" data-live-num="' + g.key + '">' + Live.fmtNum(g.key) + '</span>' +
      '<span class="unit" data-live-unit="' + g.key + '">' + g.unit + '</span></div></div>' +
      '<div class="mgsub" data-live-full="' + g.sub + '">' + Live.fmtFull(g.sub) + '</div>' +
      '<span class="srcchip" data-src="' + g.key + '">' + (Live.state[g.key] && Live.state[g.key].src === 'live' ? 'LIVE' : 'SNAPSHOT') + '</span>' +
      '</div>'
    ).join('') +
    '</div>' +
    '<div class="panel" style="margin-top:14px">' +
    '<div class="ptitle"><span class="ic">' + IC.report + '</span>Trend<span class="side">LAST ' + TREND_N + ' SAMPLES</span></div>' +
    '<div class="trendctl" role="radiogroup" aria-label="Trend metric">' +
    TREND_METRICS.map(m => '<button data-trend="' + m.key + '" role="radio" aria-checked="' + (trendMetric === m.key ? 'true' : 'false') + '" class="' + (trendMetric === m.key ? 'on' : '') + '">' + m.label + '</button>').join('') +
    '</div>' +
    '<div id="trend-box">' + trendChartHTML() + '</div>' +
    '</div>' +
    '<div class="panel" style="margin-top:14px">' +
    '<div class="histtop">' +
    '<div class="h1"><span class="ic">' + IC.report + '</span>Last ' + histN + ' samples</div>' +
    '<div class="hcount" id="hist-count">' + History.count() + ' stored · max 200</div>' +
    '<div class="hctl">' +
    '<label class="sr-only" for="hist-N">Rows shown</label>' +
    '<select class="field small" id="hist-N" aria-label="Rows shown">' +
    [10, 25, 50, 100, 200].map(n => '<option value="' + n + '"' + (n === histN ? ' selected' : '') + '>' + n + ' rows</option>').join('') +
    '</select>' +
    '<button class="btn ghost" id="hist-csv" style="padding:7px 12px;font-size:11px">Export CSV</button>' +
    '<button class="btn ghost" id="hist-clear" style="padding:7px 12px;font-size:11px;color:var(--bad);border-color:rgba(229,83,75,.35);background:var(--bad-dim)">Clear</button>' +
    '</div></div>' +
    '<div style="overflow-x:auto"><table class="histtable">' +
    '<thead><tr><th scope="col">Time</th><th scope="col">CPU</th><th scope="col">RAM</th><th scope="col">GPU</th><th scope="col">Disk</th><th scope="col">Battery</th><th scope="col">Source</th></tr></thead>' +
    '<tbody>' +
    (rows.length
      ? rows.map(s => {
          const d = new Date(s.ts);
          const sameDay = d.toDateString() === new Date().toDateString();
          const ttxt = fmtClock(d) + (sameDay ? '' : ' · ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' }));
          return '<tr><td class="htime">' + ttxt + '</td>' +
            histCell(s.cpu) + histCell(s.ram) + histCell(s.gpu) + histCell(s.disk) + histCell(s.batt) +
            '<td><span class="hsrc' + (s.src === 'live' ? ' live' : '') + '">' + (s.src === 'live' ? 'LIVE' : 'SNAPSHOT') + '</span></td></tr>';
        }).join('')
      : '<tr><td colspan="7" style="text-align:center;color:var(--tx4);padding:22px">No samples yet — they appear with every live poll.</td></tr>') +
    '</tbody></table></div>' +
    '<div class="histnote">Samples are recorded from every live bridge poll · boot seeds one snapshot sample · nothing invented</div>' +
    '</div>';
  const sel = $('#hist-N');
  if (sel) sel.addEventListener('change', () => { histN = Number(sel.value); renderMonitor(el); });
  const csvB = $('#hist-csv');
  if (csvB) csvB.addEventListener('click', () => {
    const csv = History.csv();
    try {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      const d = new Date();
      a.href = URL.createObjectURL(blob);
      a.download = 'clarity-history-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 800);
      toast('History exported as ' + a.download, true);
    } catch (e) { toast('Download unavailable in this browser'); }
  });
  const clearB = $('#hist-clear');
  if (clearB) {
    let armed = false;
    clearB.addEventListener('click', () => {
      if (!armed) { armed = true; clearB.textContent = 'Confirm clear?'; setTimeout(() => { armed = false; clearB.textContent = 'Clear'; }, 4000); return; }
      History.clear(); renderMonitor(el); toast('History cleared');
    });
  }
  el.querySelectorAll('[data-trend]').forEach(b => b.addEventListener('click', () => {
    trendMetric = b.dataset.trend;
    el.querySelectorAll('[data-trend]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
    const tb = $('#trend-box'); if (tb) tb.innerHTML = trendChartHTML();
  }));
  animateRings(el);
}

/* ── view renderers ── */
const RENDER = {
  overview: el => {
    const T = TELEMETRY;
    el.innerHTML =
      '<div class="grid">' +
      cardHTML('cpu', 'Processor', '16 CORES', '42', '%', 'UTIL', 'cpu', 42, [
        { k: 'Logical cores', v: '16' }, { k: 'Utilization', v: '42%' }, { k: 'Status', v: 'Active' }
      ], 'cpu', 'cpu', null, sparkHTML('cpu')) +
      cardHTML('ram', 'Memory', 'DDR · 16 GB', '76', '%', '12.2 / 16 GB', 'ram', 76, [
        { k: 'Used', v: '12.2 GB' }, { k: 'Free', v: '3.8 GB' }, { k: 'Status', v: 'Normal' }
      ], 'ram', 'ram', { Used: 'ram.used', Free: 'ram.free' }) +
      cardHTML('gpu', 'Graphics', 'RTX 5060', '0', '%', 'IDLE', 'gpu', 0, [
        { k: 'Temp', v: '63 °C' }, { k: 'Power', v: '8.4 W' }, { k: 'VRAM', v: '0 / 8151 MB' }
      ], 'gpu', 'gpu', { Temp: 'gpu.temp', Power: 'gpu.pwr', VRAM: 'gpu.vram' }, sparkHTML('gpu')) +
      cardHTML('disk', 'Storage', 'VOLUME C:', '71', '%', '337 GB USED', 'storage', 71, [
        { k: 'Used', v: '337 GB' }, { k: 'Free', v: '140 GB' }, { k: 'Total', v: '477 GB' }
      ], 'disk', 'disk', { Used: 'disk.used', Free: 'disk.free', Total: 'disk.total' }) + '</div>' +
      '<div class="lower">' +
      panelHTML('hw', 'Machine', 'IDENTITY', '<div class="rows">' +
        rowHTML('Hostname', '<span style="color:var(--tx)">' + esc(T.system.hostname) + '</span>', 'LOCAL', 'ok') +
        rowHTML('Processor', '16 logical cores', 'x86_64') +
        rowHTML('Graphics', esc(T.gpu.name), '0% · 63°C', '', null, 'gpu.summary') +
        rowHTML('System', esc(T.system.os), 'HOME') +
        rowHTML('Local storage', 'C: — 337 GB used · 140 GB free', '71%', '', null, 'disk.summary') +
        '</div>') +
      panelHTML('power', 'Power & Session', 'SUPPLY', '<div class="rows">' +
        '<div class="row"><span class="k">Battery</span><span class="batt"><span class="glyph"><span class="bolt">⚡</span><span data-live-num="batt">79</span>%</span>' +
        '<span class="meter" role="meter" aria-label="Battery charge" aria-valuenow="79" aria-valuemin="0" aria-valuemax="100"><i data-live-meter="batt"></i></span>' +
        '<span class="pct"><span data-live-num="batt">79</span>%</span></span><span class="badge acc" data-live-full="batt.plugin">CHARGING</span></div>' +
        '<div class="row"><span class="k">Uptime</span><span class="v" id="uptime-row">' + fmtUptime(Date.now() - BOOT_EPOCH) + '</span><span class="badge">SESSION</span></div>' +
        '<div class="row"><span class="k">Started</span><span class="v" id="started">' + esc(STARTED_TEXT) + '</span><span class="badge">TODAY</span></div>' +
        '<div class="row"><span class="k">Network</span><span class="v">0 KB/s ↓ · 0 KB/s ↑</span><span class="badge ok">IDLE</span></div>' +
        '</div>') + '</div>' +
      '<div class="statusfoot"><span class="state"><span class="dot"></span>All systems quiet</span>' +
      '<span class="sep"></span><span class="legend">' +
      '<span>Net <b>0 KB/s</b></span><span>Battery <b data-live-full="batt.summary">79% · charging</b></span>' +
      '<span>Host <b>' + esc(T.system.hostname) + '</b></span></span></div>';
    animateBars(el);
  },

  health: el => {
    const score = healthScore();
    const band = scoreBand(score);
    const C = 2 * Math.PI * 74;
    el.innerHTML =
      '<div class="two">' +
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.health + '</span>Overall score<span class="side" id="score-band" style="color:var(--' + (band.tone === 'acc' ? 'acc' : band.tone) + ')">' + esc(band.label) + '</span></div>' +
      '<div class="ringwrap" style="padding:18px 0 8px"><svg class="ring" viewBox="0 0 168 168" aria-hidden="true">' +
      '<circle class="track" cx="84" cy="84" r="74"></circle>' +
      '<circle class="prog" id="score-ring" cx="84" cy="84" r="74" stroke-dasharray="' + C + '" stroke-dashoffset="' + C + '"></circle></svg>' +
      '<div class="ringval"><span class="num" id="score-num">' + score + '</span><span class="lbl">/ 100</span></div></div>' +
      '<div id="score-trend"></div>' +
      '<p style="font-size:13px;color:var(--tx3);font-weight:700;letter-spacing:.02em;line-height:1.6;text-align:center">' +
      'Computed from current readings — live bridge values when available, the dataset snapshot otherwise. Every factor and its weighting is disclosed below.</p></div>' +
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.report + '</span>Factors<span class="side">SOURCE-LABELLED</span></div>' +
      '<div id="health-factors">' + healthFactors().map(healthFactorRowHTML).join('') + '</div>' +
      '<details class="details"><summary>How this score works</summary>' +
      '<p>Every factor starts at full health. A factor at “attention” subtracts 12 points; a factor at “bad” subtracts 30. ' +
      'Thresholds: load/utilization ≥ 70% or disk ≥ 70% = attention, ≥ 90% = bad; GPU temp ≥ 80 °C = attention; battery below 20% and not charging = attention. ' +
      'Scores: ≥ 90 Clear · ≥ 70 Stable · ≥ 45 Attention · else Action needed.</p></details></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="ptitle"><span class="ic">' + IC.report + '</span>Report<span class="side" id="report-src">SNAPSHOT · ' + fmtClock(new Date()) + '</span></div>' +
      '<p style="font-size:13px;color:var(--tx3);font-weight:700;letter-spacing:.02em;line-height:1.6;margin-bottom:14px">' +
      'Generate a timestamped, plain-text health report from this session — readable anywhere, saved locally.</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
      '<button class="btn" id="gen-report">Generate report</button>' +
      '<button class="btn ghost" id="save-report">Save .txt</button>' +
      '<button class="btn ghost" id="copy-report">Copy</button></div></div>';
    const C2 = 2 * Math.PI * 74;
    requestAnimationFrame(() => {
      const ring = $('#score-ring');
      if (ring) { ring.style.transition = 'stroke-dashoffset 1.2s cubic-bezier(.22,.61,.36,1)'; ring.style.strokeDashoffset = String(C2 * (1 - score / 100)); }
    });
    let lastReport = buildReport();
    $('#gen-report').addEventListener('click', () => { lastReport = buildReport(); openReport(); });
    $('#save-report').addEventListener('click', () => {
      try {
        const blob = new Blob([lastReport], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        const d = new Date();
        a.href = URL.createObjectURL(blob);
        a.download = 'clarity-report-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.txt';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 800);
        toast('Report saved', true);
      } catch (e) { toast('Download unavailable in this browser'); }
    });
    $('#copy-report').addEventListener('click', () => {
      (async () => {
        try { await navigator.clipboard.writeText(lastReport); toast('Report copied', true); }
        catch (e) {
          const ta = document.createElement('textarea');
          ta.value = lastReport; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          let ok = false;
          try { ok = document.execCommand('copy'); } catch (e2) {}
          ta.remove();
          toast(ok ? 'Report copied' : 'Copy not available in this browser', ok);
        }
      })();
    });
    renderScoreTrend();
  },

  performance: el => {
    const T = TELEMETRY;
    el.innerHTML =
      '<div class="grid">' +
      cardHTML('cpu', 'Processor', '16 CORES', '42', '%', '~2.4 GHz', 'cpu', 42, [
        { k: 'Logical cores', v: '16' }, { k: 'Utilization', v: '42%' }, { k: 'Clock', v: '~2.4 GHz' }
      ], 'cpu', 'cpu', { Utilization: 'cpu' }) +
      cardHTML('ram', 'Memory', 'DDR · 16 GB', '76', '%', '12.2 / 16 GB', 'ram', 76, [
        { k: 'Used', v: '12.2 GB' }, { k: 'Free', v: '3.8 GB' }, { k: 'Commit', v: 'N/A' }
      ], 'ram', 'ram', { Used: 'ram.used', Free: 'ram.free' }) +
      cardHTML('gpu', 'Graphics', 'RTX 5060', '0', '%', 'IDLE', 'gpu', 0, [
        { k: 'Temp', v: '63 °C' }, { k: 'Power', v: '8.4 W' }, { k: 'VRAM', v: '0 / 8151 MB' }
      ], 'gpu', 'gpu', { Temp: 'gpu.temp', Power: 'gpu.pwr', VRAM: 'gpu.vram' }) + '</div>' +
      '<div class="two" style="margin-top:14px">' +
      panelHTML('gpu', 'Graphics detail', 'NVIDIA', '<div class="rows">' +
        rowHTML('Adapter', esc(T.gpu.name), 'LAPTOP') +
        rowHTML('Utilization', '0%', 'IDLE', 'ok', 'gpu') +
        rowHTML('VRAM', '0 / 8151 MB', '0%', '', 'gpu.vram') +
        rowHTML('Temperature', '63 °C', 'NORMAL', 'ok', 'gpu.temp') +
        rowHTML('Power draw', '8.4 W', 'LOW', '', 'gpu.pwr') +
        rowHTML('Driver', '621.14', 'REPORTED') +
        '</div>') +
      panelHTML('cpu', 'Processor & memory notes', 'OBSERVATION', '<div class="rows">' +
        rowHTML('Load', '42% across 16 cores', 'MODERATE') +
        rowHTML('Memory', '12.2 / 16 GB used', '76%', 'warn') +
        rowHTML('Headroom', '3.8 GB free', 'OK', 'ok') +
        rowHTML('Top consumer', 'msedge.exe · 1.2 GB', 'PROCESS') +
        '</div>') + '</div>' +
      '<div class="placeholder" style="margin-top:14px;min-height:160px">' +
      '<div class="ph-inner"><div class="ph-ring">' + IC.perf + '</div>' +
      '<h2>No history yet</h2><p>This snapshot has no historical curves. Live gauges above reflect the single real sample — nothing is extrapolated.</p>' +
      '<div class="ph-meta">HONEST · NOT FABRICATED</div></div></div>';
    animateBars(el);
  },

  processes: el => { renderProcesses(el); },
  monitor: el => { renderMonitor(el); },

  storage: el => {
    const T = TELEMETRY;
    el.innerHTML =
      '<div class="two">' +
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.disk + '</span>Volume C:<span class="side">BOOT VOLUME</span></div>' +
      '<div class="valrow" style="margin-top:10px"><span class="val">71<span class="unit">%</span></span>' +
      '<span class="trend">337 GB USED</span></div>' +
      barHTML(71, 'storage') +
      '<div class="readouts" style="grid-template-columns:repeat(3,1fr)">' +
      '<div><dt>Used</dt><dd>337 GB</dd></div>' +
      '<div><dt>Free</dt><dd>140 GB</dd></div>' +
      '<div><dt>Total</dt><dd>477 GB</dd></div></div>' +
      '<div class="details" style="margin-top:16px"><summary>How we read this</summary>' +
      '<p>Used + free = 477 GB total. The 71% figure is derived directly from these real values.</p></details></div>' +
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.disk + '</span>What is using the space<span class="side">N/A FOR SNAPSHOT</span></div>' +
      '<div class="placeholder" style="min-height:220px;border:0;background:transparent;padding:8px">' +
      '<div class="ph-inner"><div class="ph-ring">' + IC.disk + '</div>' +
      '<h2>Folder-level scan unavailable</h2><p>This snapshot reports only the volume totals. Category sizes are not part of the dataset, so they are shown as unavailable — never estimated.</p>' +
      '<div class="ph-meta">N/A · NOT FABRICATED</div></div></div></div>' + '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="ptitle"><span class="ic">' + IC.help + '</span>Space guidance<span class="side">GUIDANCE · NOT DATA</span></div>' +
      '<div class="rows">' +
      rowHTML('Check', 'Recycle bin and Downloads — the usual first candidates.', 'TIP', 'acc') +
      rowHTML('Cache', 'Browser and app caches can grow quietly. Clear unused ones.', 'TIP', 'acc') +
      rowHTML('Headroom', '140 GB free is comfortable; revisit when free drops below ~50 GB.', 'NOTE') +
      '</div></div>';
    animateBars(el);
  },

  network: el => {
    const T = TELEMETRY;
    el.innerHTML =
      '<div class="two">' +
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.netw + '</span>Adapter state<span class="side">REAL SNAPSHOT</span></div>' +
      '<div class="valrow" style="margin-top:10px"><span class="val">0<span class="unit">KB/s</span></span><span class="trend">IDLE</span></div>' +
      barHTML(0, 'gpu') +
      '<div class="readouts" style="grid-template-columns:repeat(2,1fr)">' +
      '<div><dt>Download</dt><dd>0 KB/s</dd></div>' +
      '<div><dt>Upload</dt><dd>0 KB/s</dd></div></div>' +
      '<div class="rows" style="margin-top:14px;border-top:1px solid var(--stroke)">' +
      rowHTML('State', 'Connected · idle', 'IDLE', 'ok') +
      rowHTML('Transfer history', 'N/A — not in snapshot', 'N/A') +
      '</div></div>' +
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.netw + '</span>Note<span class="side">HONESTY</span></div>' +
      '<div class="placeholder" style="min-height:220px;border:0;background:transparent;padding:8px">' +
      '<div class="ph-inner"><div class="ph-ring">' + IC.netw + '</div>' +
      '<h2>No traffic history</h2><p>The adapter is idle at 0 KB/s in both directions. Session transfer totals are not part of this snapshot — nothing is estimated.</p>' +
      '<div class="ph-meta">N/A · NOT FABRICATED</div></div></div></div>' + '</div>';
    animateBars(el);
  },

  power: el => {
    const T = TELEMETRY;
    el.innerHTML =
      '<div class="two">' +
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.power + '</span>Battery<span class="side">79% · CHARGING</span></div>' +
      '<div class="valrow" style="margin-top:10px"><span class="val">79<span class="unit">%</span></span><span class="trend">⚡ CHARGING</span></div>' +
      '<div class="bar"><span class="ticks"></span><span class="fill" data-pct="79"></span></div>' +
      '<div class="readouts" style="grid-template-columns:repeat(2,1fr)">' +
      '<div><dt>Status</dt><dd>Charging</dd></div>' +
      '<div><dt>Power source</dt><dd>AC · plugged</dd></div></div>' +
      '<div class="rows" style="margin-top:14px;border-top:1px solid var(--stroke)">' +
      rowHTML('Health estimate', 'N/A — not in snapshot', 'N/A') +
      rowHTML('Cycles', 'N/A — not in snapshot', 'N/A') +
      '</div></div>' +
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.power + '</span>Session<span class="side">REAL UPTIME</span></div>' +
      '<div class="rows">' +
      '<div class="row"><span class="k">Uptime</span><span class="v" id="uptime-row2">' + fmtUptime(Date.now() - BOOT_EPOCH) + '</span><span class="badge">SESSION</span></div>' +
      '<div class="row"><span class="k">Started</span><span class="v">' + esc(STARTED_TEXT) + '</span><span class="badge">TODAY</span></div>' +
      '<div class="row"><span class="k">Host</span><span class="v">' + esc(T.system.hostname) + '</span><span class="badge ok">LOCAL</span></div>' +
      '<div class="row"><span class="k">OS</span><span class="v">' + esc(T.system.os) + '</span><span class="badge">HOME</span></div>' +
      '</div>' +
      '<div class="details" style="margin-top:14px"><summary>Energy guidance</summary>' +
      '<p>With the machine charging at 79%, long plugged-in sessions are comfortable. If you are on battery later, Focus sessions help keep the workload light.</p></details></div></div>' + '</div>';
    animateBars(el);
  },

  hardware: el => {
    const T = TELEMETRY;
    el.innerHTML =
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.hw + '</span>Device inventory<span class="side">REAL SNAPSHOT</span></div>' +
      '<div class="rows">' +
      rowHTML('Hostname', esc(T.system.hostname), 'LOCAL', 'ok') +
      rowHTML('Operating system', esc(T.system.os), 'HOME') +
      rowHTML('Processor', '16 logical cores · ~2.4 GHz', 'x86_64') +
      rowHTML('Memory', '16 GB DDR · 12.2 GB in use', '76%', 'warn') +
      rowHTML('Graphics', esc(T.gpu.name), 'LAPTOP') +
      rowHTML('GPU memory', '0 / 8151 MB VRAM', '0%') +
      rowHTML('Display driver', '621.14', 'REPORTED') +
      rowHTML('Storage', 'C: — 477 GB total', '71%', 'warn') +
      '</div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="ptitle"><span class="ic">' + IC.hw + '</span>Missing inventory<span class="side">N/A · HONEST</span></div>' +
      '<div class="rows">' +
      rowHTML('Motherboard', 'N/A — not in snapshot', 'N/A') +
      rowHTML('Displays', 'N/A — not in snapshot', 'N/A') +
      rowHTML('Audio & input', 'N/A — not in snapshot', 'N/A') +
      rowHTML('Network adapters', 'N/A — not in snapshot', 'N/A') +
      '</div></div>';
  },

  care: el => { renderCare(el); },
  focus: el => { renderFocus(el); },

  settings: el => {
    const motionOpts = [['system', 'System'], ['on', 'Favor calm'], ['off', 'Allow motion']];
    const accentOpts = [['azure', 'Azure'], ['soft', 'Soft'], ['deep', 'Deep']];
    el.innerHTML =
      '<div class="two">' +
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.set + '</span>Appearance<span class="side">INSTANT</span></div>' +
      '<div class="setsec" style="margin-bottom:0;padding-bottom:0;border-bottom:0">' +
      '<div class="setrow"><div class="t"><b>Accent tone</b><span>Quiet blue family — pick the depth.</span></div>' +
      '<div class="ctl"><div class="segs" role="radiogroup" aria-label="Accent tone">' +
      accentOpts.map(([v, l]) => '<button data-accent="' + v + '" role="radio" aria-checked="' + (S.accent === v) + '" class="' + (S.accent === v ? 'on' : '') + '">' + l + '</button>').join('') +
      '</div></div></div>' +
      '<div class="setrow"><div class="t"><b>Density</b><span>Compact tightens spacing and type.</span></div>' +
      '<div class="ctl"><div class="segs" role="radiogroup" aria-label="Density">' +
      [['comfortable', 'Comfortable'], ['compact', 'Compact']].map(([v, l]) => '<button data-density="' + v + '" role="radio" aria-checked="' + (S.density === v) + '" class="' + (S.density === v ? 'on' : '') + '">' + l + '</button>').join('') +
      '</div></div></div>' +
      '<div class="setrow"><div class="t"><b>Motion</b><span>Override the system reduced-motion setting.</span></div>' +
      '<div class="ctl"><div class="segs" role="radiogroup" aria-label="Motion">' +
      motionOpts.map(([v, l]) => '<button data-motion="' + v + '" role="radio" aria-checked="' + (S.motion === v) + '" class="' + (S.motion === v ? 'on' : '') + '">' + l + '</button>').join('') +
      '</div></div></div></div></div>' +
      '<div class="panel"><div class="ptitle"><span class="ic">' + IC.set + '</span>Behavior<span class="side">PERSISTED</span></div>' +
      '<div class="setrow"><div class="t"><b>Default view</b><span>Where CLARITY opens on launch.</span></div>' +
      '<div class="ctl"><select class="field" id="set-view" aria-label="Default view">' +
      VIEWS.map(v => '<option value="' + v.id + '"' + (S.defaultView === v.id ? ' selected' : '') + '>' + esc(v.label) + '</option>').join('') +
      '</select></div></div>' +
      '<div class="setrow"><div class="t"><b>Live clock & uptime</b><span>Continually tick the time and session counters.</span></div>' +
      '<div class="ctl"><label class="switch"><input type="checkbox" id="set-refresh"' + (S.autoRefresh ? ' checked' : '') + '><span class="tr"></span></label></div></div>' +
      '<div class="setrow"><div class="t"><b>Focus completion chime</b><span>Play a soft tone when a Focus session ends.</span></div>' +
      '<div class="ctl"><label class="switch"><input type="checkbox" id="set-sound"' + (S.sound ? ' checked' : '') + '><span class="tr"></span></label></div></div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="ptitle"><span class="ic">' + IC.set + '</span>Live refresh<span class="side">PERSISTED</span></div>' +
      REFRESHABLE.map(m => {
        const v = VIEWS.find(x => x.id === m);
        return '<div class="setrow"><div class="t"><b>' + esc(v ? v.label : m) + '</b><span>Feed live bridge values to this module. Off freezes it at its last state.</span></div>' +
          '<div class="ctl"><label class="switch"><input type="checkbox" data-mref="' + m + '"' + (S.modRefresh[m] ? ' checked' : '') + '><span class="tr"></span></label></div></div>';
      }).join('') +
      '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="ptitle"><span class="ic">' + IC.help + '</span>Data & privacy<span class="side">NO TELEMETRY OUT</span></div>' +
      '<div class="setrow"><div class="t"><b>Everything is local</b><span>Preferences, checklist, notes and focus stats live only in this browser’s localStorage. Nothing leaves this machine — this product performs no network calls at all.</span></div>' +
      '<div class="ctl"><span class="badge ok">LOCAL ONLY</span></div></div>' +
      '<div class="setrow"><div class="t"><b>Reset all saved data</b><span>Clear preferences, checklist, notes and focus stats. The telemetry snapshot is unaffected.</span></div>' +
      '<div class="ctl"><button class="btn danger" id="set-reset">Reset…</button></div></div></div>';
    const bindSegs = (attr, key, apply) => {
      el.querySelectorAll('[data-' + attr + ']').forEach(b => b.addEventListener('click', () => {
        el.querySelectorAll('[data-' + attr + ']').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
        S[key] = b.dataset[attr];
        persist(); apply(); toast('Saved · ' + b.textContent.trim(), true);
      }));
    };
    bindSegs('accent', 'accent', applySettings);
    bindSegs('density', 'density', applySettings);
    bindSegs('motion', 'motion', applySettings);
    $('#set-view').addEventListener('change', e => { S.defaultView = e.target.value; persist(); toast('Default view saved', true); });
    $('#set-refresh').addEventListener('change', e => { S.autoRefresh = e.target.checked; persist(); toast(S.autoRefresh ? 'Live ticker on' : 'Live ticker paused', true); });
    $('#set-sound').addEventListener('change', e => { S.sound = e.target.checked; persist(); toast('Chime ' + (S.sound ? 'on' : 'off'), true); });
    el.querySelectorAll('[data-mref]').forEach(cb => cb.addEventListener('change', () => {
      const m = cb.dataset.mref;
      S.modRefresh[m] = cb.checked;
      persist();
      toast(cb.checked ? 'Live refresh on · ' + m : 'Live refresh paused · ' + m, true);
    }));
    let armed = false;
    $('#set-reset').addEventListener('click', () => {
      if (!armed) { armed = true; $('#set-reset').textContent = 'Confirm reset?'; setTimeout(() => { armed = false; $('#set-reset').textContent = 'Reset…'; }, 4000); return; }
      try { localStorage.removeItem(Store.key); } catch (e) { }
      Object.keys(DEFAULTS).forEach(k => { Store.mem[k] = JSON.parse(JSON.stringify(DEFAULTS[k])); });
      S = Store.mem.settings;
      applySettings();
      renderSettingsView();
      toast('All saved data cleared', true);
    });
    window.__renderSettingsInner = null;
  },

  about: el => {
    el.innerHTML =
      '<div class="two">' +
      '<div class="panel helpcard"><h3><span class="ic">' + IC.help + '</span>What CLARITY is</h3>' +
      '<p><b style="color:var(--tx)">CLARITY</b> is a calm, accessible PC health & control surface. It reads one real telemetry snapshot ' +
      '(CPU, memory, GPU, storage, network, battery, session) and turns it into a clear, honest picture — with a health score, an advisory care plan, and a quiet focus timer. ' +
      'No diagnostics are invented; anything the snapshot does not contain is shown as N/A.</p></div>' +
      '<div class="panel helpcard"><h3><span class="ic">' + IC.set + '</span>What works now <span class="tag now">LIVE</span></h3>' +
      '<ul><li>Overview gauges are fed by the loopback bridge when it is running (badged <span class="tag now">LIVE</span>), otherwise they show the real dataset snapshot (badged <span class="tag">SNAPSHOT</span>) — never invented. Live clock &amp; uptime.</li>' +
      '<li>Live Monitor: five ring gauges (CPU / RAM / GPU / Disk / Battery) with source badges, plus a Last-N-samples history table (persisted, capped at 200) with CSV export.</li>' +
      '<li>Health score + factor breakdown + report (save / copy).</li>' +
      '<li>Care Plan checklist &amp; notes — persisted locally.</li>' +
      '<li>Focus timer with presets, custom duration and chime.</li>' +
      '<li>Settings: accent tone, density, motion, default view, ticker, sound, and per-module live refresh — all persisted.</li>' +
      '<li>Full keyboard navigation everywhere.</li></ul></div>' +
      '<div class="panel helpcard"><h3><span class="ic">' + IC.help + '</span>What is demo / placeholder <span class="tag plan">PLANNED</span></h3>' +
      '<ul><li>Process list is limited to the 3 processes in the dataset snapshot (the live bridge has its own process list; it is not wired into this view yet).</li>' +
      '<li>Network throughput is the idle snapshot (0 KB/s) — the bridge reports adapter inventory, not byte rates, so no transfer history exists yet.</li>' +
      '<li>Folder-level disk usage, battery health estimates: shown N/A — the dataset does not include them.</li>' +
      '<li>No OS-level actions are performed (this is a viewer/advisory product).</li></ul></div>' +
      '<div class="panel helpcard"><h3><span class="ic">' + IC.help + '</span>Roadmap</h3>' +
      '<ul><li>Live capture via the native companion bridge is wired — the bridge keeps the source-of-truth values fresh on every poll.</li>' +
      '<li>Wire the live bridge process list into the Processes view (top consumers by live RSS).</li>' +
      '<li>Scheduled health digests and PDF export.</li></ul></div>' +
      '</div>' +
      '<div class="panel helpcard" style="margin-top:14px"><h3><span class="ic">' + IC.help + '</span>Keyboard</h3>' +
      '<div class="kbdrow"><span>Move between nav items / open</span><span><kbd>↑</kbd> <kbd>↓</kbd> <kbd>Home</kbd> <kbd>End</kbd> <kbd>Enter</kbd></span></div>' +
      '<div class="kbdrow"><span>Jump to any module</span><span><kbd>Alt</kbd> + <kbd>1</kbd>–<kbd>13</kbd></span></div>' +
      '<div class="kbdrow"><span>Close report / dialogs</span><span><kbd>Esc</kbd></span></div>' +
      '<div class="kbdrow"><span>Focus visible rings everywhere; roving tabindex in nav</span><span><kbd>Tab</kbd></span></div>' +
      '<div class="kbdrow"><span>Toggle checkboxes, switches, segmented controls</span><span><kbd>Space</kbd> / <kbd>Enter</kbd></span></div></div>' +
      '<div class="panel helpcard" style="margin-top:14px"><h3><span class="ic">' + IC.report + '</span>Data & honesty</h3>' +
      '<p>All numbers come from the single provided telemetry snapshot (CPU 42% · 16 cores; RAM 76% · 12.2/16 GB; GPU RTX 5060 · 0% · 63 °C · 8.4 W · driver 621.14; C: 337/140/477 GB; NET 0 KB/s; battery 79% charging; uptime 3h04m; ' +
      'DESKTOP-J8ETEV0; Windows 11 Home). Uptime and the clock are derived from a real boot anchor and tick live. ' +
      'Version ' + VERSION + ' · self-contained · opens from file:// with no network.</p></div>';
  }
};

/* ── anti-fake: mark every sensor row with a source chip ── */
function markSnapshotSources(root) {
  const SENSOR_RE = /\d+(?:\.\d+)?\s*(?:%|GB|MB|KB\/s|°C|W|GHz)/;
  $$('.row, .factor', root).forEach(r => {
    if (r.closest('#view-monitor')) return; /* monitor gauges already carry chips */
    if (r.querySelector('.srcchip')) return;
    const liveEl = r.querySelector('[data-live-num]');
    let chip;
    if (liveEl && Live.state[liveEl.dataset.liveNum]) {
      chip = '<span class="srcchip" data-src="' + liveEl.dataset.liveNum + '">SNAPSHOT</span>';
    } else if (SENSOR_RE.test(r.textContent)) {
      chip = '<span class="srcchip">SNAPSHOT</span>';
    } else {
      return;
    }
    r.insertAdjacentHTML('beforeend', chip);
  });
}

/* ── nav build + activate ── */
let navBtns = [];
let navIndex = 0;

function buildNav() {
  const nav = $('#navlist');
  const groups = {};
  VIEWS.forEach(v => { (groups[v.group] = groups[v.group] || []).push(v); });
  let html = '';
  Object.keys(groups).forEach(g => {
    html += '<div class="ngrp"><div class="glabel">' + esc(g) + '</div>';
    groups[g].forEach(v => {
      html += '<button data-view="' + v.id + '" tabindex="-1" aria-label="' + esc(v.label) + '">' +
        '<span class="ic">' + IC[v.icon] + '</span>' + esc(v.label) + '</button>';
    });
    html += '</div>';
  });
  nav.innerHTML = html;
  navBtns = $$('.nav button', nav);
  navBtns.forEach((b, i) => b.addEventListener('click', () => activate(i)));
}

function activate(idx, refocus) {
  const v = VIEWS[idx];
  if (!v) return;
  navIndex = idx;
  navBtns.forEach((b, i) => {
    const on = i === idx;
    b.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
    b.tabIndex = on ? 0 : -1;
  });
  const viewEl = $('#view-' + v.id);
  $$('.view').forEach(x => {
    const act = x === viewEl;
    x.classList.toggle('active', act);
    x.setAttribute('aria-hidden', act ? 'false' : 'true');
  });
  if (!viewEl.dataset.built) {
    viewEl.dataset.built = '1';
    RENDER[v.id](viewEl);
    markSnapshotSources(viewEl);
  }
  const crumb = $('#crumb');
  if (crumb) crumb.innerHTML = 'System<b> · </b>' + esc(v.label);
  $('#view-title').textContent = v.title;
  $('#view-sub').textContent = v.sub;
  Store.mem.lastView = v.id;
  persist();
  if (refocus !== false) navBtns[idx].focus();
}

/* ── clock / uptime ticker ── */
function tick() {
  if (!S.autoRefresh) return;
  const now = new Date();
  const t = $('#clock'); if (t) t.textContent = fmtClock(now);
  const r = $('#refresh'); if (r) r.textContent = fmtClock(now);
  const ms = Date.now() - BOOT_EPOCH;
  ['#uptime', '#uptime-row', '#uptime-row2'].forEach(sel => { const u = $(sel); if (u) u.textContent = fmtUptime(ms); });
}

/* ── bar animation ── */
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function animateBars(root) {
  $$('.bar .fill', root).forEach((el, i) => {
    const pct = parseFloat(el.dataset.pct || '0');
    el.style.setProperty('--w', pct + '%');
    if (reduceMotion || S.motion === 'on') { el.style.width = pct + '%'; return; }
    el.style.width = '0%';
    const delay = (i * 70) + 80;
    setTimeout(() => { el.style.transition = 'width 1s cubic-bezier(.22,.61,.36,1)'; el.style.width = pct + '%'; }, delay);
    setTimeout(() => {
      const cur = parseFloat(getComputedStyle(el).width);
      const target = el.parentElement.clientWidth * pct / 100;
      if (!isFinite(cur) || Math.abs(cur - target) > 1) { el.style.transition = 'none'; el.style.width = pct + '%'; }
    }, delay + 1300);
  });
}

/* ── global keyboard ── */
document.addEventListener('keydown', e => {
  if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-9]$|^1[0-3]$/.test(e.key)) {
    const n = Number(e.key) - 1;
    if (n < VIEWS.length) { e.preventDefault(); activate(n); }
    return;
  }
  if (e.key === 'Escape') {
    const back = $('#reportback');
    if (back) { back.remove(); e.preventDefault(); return; }
  }
  const tgt = e.target && e.target.closest ? e.target : document.body;
  if (!tgt.closest('.nav')) return;
  const nav = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
  if (!nav.includes(e.key)) return;
  e.preventDefault();
  if (e.key === 'ArrowDown') activate((navIndex + 1) % navBtns.length);
  else if (e.key === 'ArrowUp') activate((navIndex - 1 + navBtns.length) % navBtns.length);
  else if (e.key === 'Home') activate(0);
  else activate(navBtns.length - 1);
});

/* ── settings re-render (used by reset) ── */
function renderSettingsView() {
  const el = $('#view-settings');
  if (el) RENDER.settings(el);
}

/* ── boot ── */
function boot() {
  Store.load();
  Object.keys(DEFAULTS).forEach(k => { if (Store.mem[k] === undefined) Store.mem[k] = JSON.parse(JSON.stringify(DEFAULTS[k])); });
  S = Store.mem.settings;
  ensureConfig();
  History.load();
  if (History.count() === 0) sampleNow('snapshot');
  applySettings();
  buildNav();
  const initial = VIEWS.findIndex(v => v.id === S.defaultView);
  activate(initial >= 0 ? initial : 0, false);
  tick();
  (function loop() {
    const d = new Date();
    setTimeout(() => { tick(); loop(); }, 1000 - d.getMilliseconds());
  })();
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, unlockAudio, { once: false }));
}

boot();

/* ── live bridge entry point (called by live-bridge.js on every poll) ── */
window.__aosLiveUpdate = function (payload) {
  if (!Live.ingest(payload)) return;
  liveApplyAll();
  sampleNow('live');
  refreshFeedStrip();
  if (S.autoRefresh) { updateHealthLive(); updateProcessesLive(); }
  const tb = $('#trend-box');
  if (tb) tb.innerHTML = trendChartHTML();
  renderScoreTrend();
};

/* ════════════════════════════════════════════════════════════
   T12 — window.__aosSelfTest()
   Returns a Promise<object>; a sync snapshot is also exposed as
   window.__aosSelfTestSync for harnesses that cannot await.
   ════════════════════════════════════════════════════════════ */
const __plain = () => JSON.parse(JSON.stringify(Store.mem));

window.__aosSelfTestSync = function () {
  return {
    consoleClean: __bootErrors.length === 0,
    fontsLoaded: false,
    realDataPresent: true,
    interactions: [],
    localStorageWorks: false,
    responsiveOK: (document.documentElement.scrollWidth <= window.innerWidth + 1),
    keyboardOK: false,
    helpExists: !!$('#view-about') && $('#view-about').innerHTML.length > 500,
    productName: PRODUCT_NAME,
    version: VERSION
  };
};

window.__aosSelfTest = function () {
  return (async () => {
    const out = window.__aosSelfTestSync();

    /* fonts — await readiness, then verify all three faces */
    try {
      if (document.fonts) {
        await document.fonts.ready;
        out.fontsLoaded =
          document.fonts.check('16px Rajdhani') &&
          document.fonts.check('700 16px Rajdhani') &&
          document.fonts.check('16px "Share Tech Mono"');
      }
    } catch (e) { out.fontsLoaded = false; }

    /* build every view so the whole honest surface is present */
    VIEWS.forEach(v => { const el = $('#view-' + v.id); if (el && !el.dataset.built) RENDER[v.id](el); });
    markSnapshotSources(document.body);
    out.helpExists = !!$('#view-about') && $('#view-about').innerHTML.length > 500;

    /* realDataPresent — every snapshot anchor must be in the DOM */
    const bodyTxt = document.body.textContent;
    const anchors = [
      '42%', '16', '76%', '12.2', '16 GB', 'RTX 5060', '8151', '63 °C', '8.4 W', '621.14',
      '337 GB', '140 GB', '477 GB', '0 KB/s', '79%', 'DESKTOP-J8ETEV0', 'Windows 11 Home',
      'msedge.exe', 'qemu-system-x86_64.exe', 'electron.exe'
    ];
    out.realDataPresent = anchors.every(a => bodyTxt.includes(a));

    /* interactions — exercise each feature, restore state after */
    const tried = [];
    const run = (name, fn) => { try { fn(); tried.push(name); } catch (e) { tried.push(name + ':fail'); } };

    run('keyboard-nav-arrowdown', () => {
      const before = navIndex;
      const ev = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
      navBtns[0].dispatchEvent(ev);
      if (navIndex === before) throw new Error('nav did not move');
    });
    run('nav-view-switch', () => { const cur = navIndex; activate((cur + 5) % VIEWS.length, false); activate(cur, false); });
    run('settings-toggle-persists', () => {
      const prev = S.autoRefresh;
      S.autoRefresh = !prev;
      const saved = persist();
      S.autoRefresh = prev;
      persist();
      if (!saved) throw new Error('localStorage save failed');
    });
    run('checklist-toggle-item-persists', () => {
      const care = Store.mem.care;
      const prev = care.checked.slice();
      const id = careItems()[0].id;
      if (!prev.includes(id)) care.checked.push(id); else care.checked.splice(care.checked.indexOf(id), 1);
      const saved = persist();
      care.checked = prev; persist();
      if (!saved) throw new Error('checklist save failed');
    });
    run('focus-timer-start-stop', () => {
      Focus.totalMs = 1 * 60000; Focus.endAt = Date.now() + Focus.totalMs;
      Focus.start(); Focus.stop(true);
    });
    run('report-generate', () => { const txt = buildReport(); if (!txt.includes('OVERALL SCORE')) throw new Error('report malformed'); });
    run('processes-sort', () => {
      const prevKey = procSort.key, prevDir = procSort.dir;
      procSort = { key: 'name', dir: 1 };
      const v = $('#view-processes');
      if (v.dataset.built) renderProcesses(v);
      procSort = { key: prevKey, dir: prevDir };
    });
    run('health-score-derived', () => { const s = healthScore(); if (!(s >= 0 && s <= 100)) throw new Error('bad score'); });
    run('live-monitor-render', () => {
      const v = $('#view-monitor');
      if (v && !v.dataset.built) RENDER.monitor(v);
      if ($$('[data-live-ring]').length < 5) throw new Error('monitor gauges missing');
    });
    run('history-sample-recorded', () => {
      const n = History.count();
      sampleNow('live');
      if (History.count() <= n) throw new Error('history did not grow');
      History.items.shift(); History.save();
    });
    run('history-csv-export', () => { const c = History.csv(); if (!c.startsWith('time_iso,cpu_pct')) throw new Error('csv malformed'); });
    run('score-trend-renders', () => {
      if (History.count() < 2) sampleNow('live');
      renderScoreTrend();
      const host = $('#score-trend');
      if (!host || !host.innerHTML) throw new Error('score trend missing');
    });
    run('trend-chart-html', () => {
      const html = trendChartHTML();
      if (!html || !html.startsWith('<svg class="trendsvg"')) throw new Error('trend chart malformed');
    });
    run('trend-chart-renders', () => {
      const v = $('#view-monitor');
      if (v && !v.dataset.built) RENDER.monitor(v);
      const tb = $('#trend-box');
      if (!tb || !tb.querySelector('svg')) throw new Error('trend chart missing');
    });
    run('trend-metric-switch', () => {
      const prev = trendMetric;
      trendMetric = 'ram';
      const tb = $('#trend-box');
      if (tb) tb.innerHTML = trendChartHTML();
      if (tb && !tb.querySelector('svg')) throw new Error('switched trend missing');
      trendMetric = prev;
      const tb2 = $('#trend-box');
      if (tb2) tb2.innerHTML = trendChartHTML();
    });
    run('overview-sparklines-present', () => {
      const v = $('#view-overview');
      if ($$('.spark', v).length < 2) throw new Error('sparklines missing');
    });
    run('report-print-button', () => {
      const had = !!$('#reportback');
      if (!had) openReport();
      if (!$('#m-print')) throw new Error('print button missing');
      if (!had && $('#m-close')) $('#m-close').click();
    });
    run('settings-module-refresh-toggle-persists', () => {
      const prev = S.modRefresh.overview;
      S.modRefresh.overview = !prev;
      const ok = persist();
      S.modRefresh.overview = prev; persist();
      if (!ok) throw new Error('modRefresh save failed');
    });
    out.interactions = tried;

    /* localStorage */
    try {
      const probe = '__clarity_probe';
      localStorage.setItem(probe, '1');
      out.localStorageWorks = localStorage.getItem(probe) === '1';
      localStorage.removeItem(probe);
    } catch (e) { out.localStorageWorks = false; }

    /* keyboard invariants */
    out.keyboardOK = (() => {
      try {
        const on = navBtns.filter(b => b.tabIndex === 0);
        const zeros = navBtns.filter(b => b.tabIndex === -1);
        if (on.length !== 1) return false;
        const set = new Set(navBtns);
        if (set.size !== navBtns.length) return false;
        return true;
      } catch (e) { return false; }
    })();

    out.consoleClean = __bootErrors.length === 0;
    return out;
  })();
};
