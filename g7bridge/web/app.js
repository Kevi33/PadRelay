// PadRelay window. Talks to the Python side via window.pywebview.api (poll/send).
import { t, setLang, getLang, initLang } from './i18n.js';
initLang();
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
const icon = id => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'i');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + id); s.append(u); return s; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pct = v => Math.round(v * 100) + ' %';

// ---------------- vocabulary (mirrors controller.py) ----------------
const XBOX = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'VIEW', 'MENU', 'XBOX', 'LS', 'RS', 'UP', 'DOWN', 'LEFT', 'RIGHT'];
const ACTIONS = ['ACT_SCREENSHOT', 'ACT_RECORD_THAT', 'ACT_RECORD', 'ACT_SNIP', 'ACT_GAMEBAR', 'ACT_OPEN_APP', 'ACT_NEXT_PROFILE', 'ACT_TOGGLE_DESKTOP'];
const DEFAULT_MAP = Object.fromEntries(XBOX.map(b => [b, b]));
DEFAULT_MAP.LT = 'LT';
DEFAULT_MAP.RT = 'RT';
DEFAULT_MAP.SHARE = 'ACT_SCREENSHOT';
DEFAULT_MAP.SHARE2 = 'ACT_OPEN_APP';
const NAME = {
  A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', VIEW: 'View', MENU: 'Menü', XBOX: 'Xbox-Taste',
  LS: 'Linker Stick drücken', RS: 'Rechter Stick drücken', UP: 'Steuerkreuz hoch', DOWN: 'Steuerkreuz runter',
  LEFT: 'Steuerkreuz links', RIGHT: 'Steuerkreuz rechts', SHARE: 'Share 1×', SHARE2: 'Share 2×',
  LT: 'LT', RT: 'RT', NONE: '– nichts –',
  ACT_SCREENSHOT: 'Screenshot', ACT_RECORD_THAT: 'Letzte Sekunden speichern', ACT_RECORD: 'Aufnahme starten/stoppen',
  ACT_SNIP: 'Bildschirmausschnitt', ACT_GAMEBAR: 'Game Bar öffnen', ACT_OPEN_APP: 'Diese App öffnen/schließen',
  ACT_NEXT_PROFILE: 'Nächstes Profil', ACT_TOGGLE_DESKTOP: 'Desktop-Maus an/aus', SHIFT: 'Ebene 2',
};
const SHIFT_KEYS = ['LS', 'RS', 'LB', 'RB', 'VIEW', 'MENU', 'A', 'B', 'X', 'Y', 'UP', 'DOWN', 'LEFT', 'RIGHT'];
const MACRO_KEYS = [...XBOX, 'LT', 'RT'];
const NO_TURBO = ['XBOX', 'SHARE', 'SHARE2'];
// keyboard keys (virtual-key codes) as mapping targets: 'KEY:17+65' = Strg + A
const VK_NAME = { 8: 'Rücktaste', 9: 'Tab', 13: 'Enter', 16: 'Umschalt', 17: 'Strg', 18: 'Alt', 19: 'Pause', 20: 'Feststell',
  27: 'Esc', 32: 'Leertaste', 33: 'Bild ↑', 34: 'Bild ↓', 35: 'Ende', 36: 'Pos1', 37: '←', 38: '↑', 39: '→', 40: '↓',
  44: 'Druck', 45: 'Einfg', 46: 'Entf', 91: 'Win', 92: 'Win', 93: 'Kontextmenü', 106: 'Num *', 107: 'Num +', 109: 'Num −',
  110: 'Num ,', 111: 'Num /', 144: 'Num', 145: 'Rollen', 186: 'Ü', 187: '+', 188: ',', 189: '-', 190: '.', 191: '#',
  192: 'Ö', 219: 'ß', 220: '^', 221: '´', 222: 'Ä', 226: '<' };
const MODS = [17, 16, 18, 91];
function vkName(k) {
  if (VK_NAME[k]) return VK_NAME[k];
  if ((k >= 48 && k <= 57) || (k >= 65 && k <= 90)) return String.fromCharCode(k);
  if (k >= 96 && k <= 105) return 'Num ' + (k - 96);
  if (k >= 112 && k <= 135) return 'F' + (k - 111);
  return 'Taste ' + k;
}
const keyCombo = t => t.slice(4).split('+').filter(Boolean).map(Number);
const tname = (t, p) => t?.startsWith('KEY:') ? 'Tastatur: ' + keyCombo(t).map(vkName).join(' + ')
  : t?.startsWith('MACRO:') ? 'Makro: ' + ((p || prof()).macros[t.slice(6)]?.name ?? '?') : (NAME[t] ?? t);
const GLYPH = { VIEW: 'View', MENU: 'Menü', XBOX: 'Xbox', LS: 'L3', RS: 'R3', SHARE: '1×', SHARE2: '2×' };
const GLYPH_ICON = { UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right' };
const GROUPS = [
  ['Aktionstasten', ['A', 'B', 'X', 'Y']],
  ['Schultern', ['LB', 'RB']],
  ['Trigger', ['LT', 'RT']],
  ['Steuerkreuz', ['UP', 'DOWN', 'LEFT', 'RIGHT']],
  ['Sticks', ['LS', 'RS']],
  ['Mitte', ['VIEW', 'MENU', 'XBOX', 'SHARE', 'SHARE2']],
];
const SUB = { SHARE: 'Einmal kurz antippen', SHARE2: 'Zweimal schnell antippen', XBOX: 'Öffnet sonst die Game Bar',
  LT: 'Linker Trigger', RT: 'Rechter Trigger' };
const MODEL_NAME = { xbox: 'Xbox Wireless Controller', xbox_elite: 'Xbox Elite Controller', dualsense: 'PlayStation DualSense' };
const STICK_DEF = { deadzone: 0.05, outer: 1, anti_deadzone: 0, curve: 1, invert_y: false };
const TRIG_DEF = { deadzone: 0.02, full_at: 1 };
const newProfile = (o = {}) => ({ mapping: {}, left: { ...STICK_DEF, ...o.left }, right: { ...STICK_DEF, ...o.right },
  lt: { ...TRIG_DEF, ...o.lt }, rt: { ...TRIG_DEF, ...o.rt }, shift: { key: '', mapping: {} }, turbo: [], turbo_hz: 10, macros: {} });
// starting points for a new profile: only stick and trigger feel, the buttons stay as games expect them
const TEMPLATES = [
  ['', 'Ohne Vorlage', '', {}],
  ['Shooter', 'Shooter', 'Shooter: rechter Stick feiner zum Zielen, LT und RT lösen früh aus.',
    { right: { curve: 1.6, deadzone: 0.04 }, lt: { full_at: 0.5 }, rt: { full_at: 0.3 } }],
  ['Rennspiel', 'Rennspiel', 'Rennspiel: Lenken mit kleiner Totzone und sanfter Mitte, Gas und Bremse über den ganzen Weg.',
    { left: { curve: 1.4, deadzone: 0.03 }, lt: { deadzone: 0.01 }, rt: { deadzone: 0.01 } }],
  ['Fußball', 'Fußball', 'Fußball: linker Stick reagiert direkter, Sprint auf RT ist schon bei halbem Weg voll da.',
    { left: { curve: 0.8, outer: 0.92 }, lt: { full_at: 0.5 }, rt: { full_at: 0.5 } }],
];

// ---------------- connection ----------------
let api = null, mock = false;
const S = {
  cfg: null, devices: [], tel: {}, fg: { exe: '', profile: '' }, recent: [], meta: {}, autostart: false,
  version: '', configPath: '', page: 'live', devKey: null, edit: null, layer: 1,
};

function send(msg) { return api ? api.send(msg) : undefined; }
let cfgTimer = 0;
function sendCfg() { clearTimeout(cfgTimer); cfgTimer = setTimeout(() => { cfgTimer = 0; send(['cfg', S.cfg]); }, 120); }

// ---------------- 3D ----------------
let scene = null, scene3dFailed = false;
async function ensureScene() {
  if (scene || scene3dFailed || S.cfg?.ui?.lite) return scene;
  try {
    const { ControllerScene, GLOW } = await import('./scene3d.js');
    glow = GLOW; applyTheme();
    scene = new ControllerScene();
    if (mock) { window.__scene = scene; window.__setNavMode = setNavMode; }
    scene.setAutoFocus(S.cfg?.ui?.auto_focus !== false);
    await scene.setModel(modelKind());
    window.addEventListener('resize', () => scene.resize());
    mountScene();
  } catch (e) {
    console.error(e);
    scene3dFailed = true;
  }
  return scene;
}
function mountScene() {
  const host = S.page === 'map' ? $('#stage-map') : $('#stage-live');
  const lite = !!S.cfg?.ui?.lite || scene3dFailed;
  $('#t-lite').setAttribute('aria-pressed', lite);
  if (lite) {
    if (scene) scene.canvas.remove();
    for (const st of ['#stage-live', '#stage-map']) if (!$('svg.lite', $(st))) $(st).prepend(liteSvg(modelKind()));
    return;
  }
  $$('svg.lite').forEach(e => e.remove());
  if (scene) { scene.mount(host); requestAnimationFrame(() => scene.resize()); }
}

// 2D view: flat front drawing with the same part names; sticks move, triggers fill
function liteSvg(kind) {
  const ns = 'http://www.w3.org/2000/svg';
  const ps = kind === 'dualsense';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 600 400'); svg.setAttribute('class', 'lite'); svg.dataset.kind = kind;
  const add = (tag, a, parent = svg) => { const e = document.createElementNS(ns, tag); for (const k in a) e.setAttribute(k, a[k]); parent.append(e); return e; };
  const OFF = '#2a303b', TXT = '#c9ced6';
  const label = (x, y, t, size = 13, parent = svg) => { const e = add('text', { x, y: y + size * 0.36, 'text-anchor': 'middle', fill: TXT, 'font-size': size, 'font-weight': 700, 'pointer-events': 'none' }, parent); e.textContent = t; return e; };
  const part = (n, tag, a, parent = svg) => add(tag, { ...a, fill: OFF, 'data-part': n }, parent);
  const defs = add('defs', {});
  const grad = add('linearGradient', { id: 'lite-body', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  add('stop', { offset: 0, 'stop-color': '#232833' }, grad); add('stop', { offset: 1, 'stop-color': '#171a21' }, grad);
  svg._trig = {};
  // triggers: outline + fill that grows with the analog value
  for (const [T, x] of [['LT', 110], ['RT', 380]]) {
    const clip = add('clipPath', { id: 'lite-clip-' + T }, defs);
    add('rect', { x, y: 22, width: 110, height: 30, rx: 10 }, clip);
    add('rect', { x, y: 22, width: 110, height: 30, rx: 10, fill: '#1b1f27', stroke: '#323947', 'stroke-width': 1.5 });
    const fill = part(T, 'rect', { x, y: 52, width: 110, height: 0, 'clip-path': `url(#lite-clip-${T})` });
    svg._trig[T] = fill;
    label(x + 55, 37, T, 12);
  }
  part('LB', 'path', { d: 'M112 84 C120 66 150 60 214 62 L226 80 C190 80 150 82 112 92 Z' });
  part('RB', 'path', { d: 'M488 84 C480 66 450 60 386 62 L374 80 C410 80 450 82 488 92 Z' });
  label(170, 74, 'LB', 11); label(430, 74, 'RB', 11);
  // body
  add('path', { fill: 'url(#lite-body)', stroke: '#363d4b', 'stroke-width': 2,
    d: ps ? 'M170 88 H430 C478 88 505 108 520 150 L560 300 C572 345 540 378 505 368 C480 361 462 330 440 300 C420 282 400 280 380 282 H220 C200 280 180 282 160 300 C138 330 120 361 95 368 C60 378 28 345 40 300 L80 150 C95 108 122 88 170 88 Z'
          : 'M180 90 H420 C470 90 505 112 522 160 L556 290 C568 340 535 375 500 364 C472 355 452 322 430 296 C405 272 380 268 300 268 C220 268 195 272 170 296 C148 322 128 355 100 364 C65 375 32 340 44 290 L78 160 C95 112 130 90 180 90 Z' });
  if (ps) add('rect', { x: 222, y: 104, width: 156, height: 84, rx: 16, fill: '#1e232c', stroke: '#363d4b', 'stroke-width': 1.5 });
  // sticks: well + cap group that moves
  svg._sticks = {};
  const stick = (n, cx, cy) => {
    add('circle', { cx, cy, r: 38, fill: '#0f1217', stroke: '#2c323d', 'stroke-width': 1.5 });
    const g = add('g', {});
    part(n, 'circle', { cx, cy, r: 24, stroke: '#3a4150', 'stroke-width': 2 }, g);
    add('circle', { cx, cy, r: 15, fill: 'none', stroke: '#3a4150', 'stroke-width': 1.5, 'pointer-events': 'none' }, g);
    label(cx, cy, n === 'LS' ? 'L3' : 'R3', 10, g);
    svg._sticks[n] = g;
  };
  // d-pad
  const dpad = (cx, cy) => {
    const w = 22, l = 24;
    part('UP', 'rect', { x: cx - w / 2, y: cy - w / 2 - l, width: w, height: l, rx: 4 });
    part('DOWN', 'rect', { x: cx - w / 2, y: cy + w / 2, width: w, height: l, rx: 4 });
    part('LEFT', 'rect', { x: cx - w / 2 - l, y: cy - w / 2, width: l, height: w, rx: 4 });
    part('RIGHT', 'rect', { x: cx + w / 2, y: cy - w / 2, width: l, height: w, rx: 4 });
    add('rect', { x: cx - w / 2, y: cy - w / 2, width: w, height: w, fill: OFF });
  };
  const face = (cx, cy) => {
    const glyph = ps ? { Y: '△', B: '○', A: '✕', X: '□' } : { Y: 'Y', B: 'B', A: 'A', X: 'X' };
    for (const [n, dx, dy] of [['Y', 0, -30], ['X', -30, 0], ['B', 30, 0], ['A', 0, 30]]) {
      part(n, 'circle', { cx: cx + dx, cy: cy + dy, r: 15, stroke: '#3a4150', 'stroke-width': 1.5 });
      label(cx + dx, cy + dy, glyph[n], ps ? 14 : 13);
    }
  };
  if (ps) { dpad(150, 160); face(450, 160); stick('LS', 225, 240); stick('RS', 375, 240); }
  else { stick('LS', 160, 160); dpad(225, 240); stick('RS', 375, 240); face(445, 160); }
  // middle buttons
  if (ps) {
    part('VIEW', 'rect', { x: 196, y: 100, width: 12, height: 24, rx: 6 });
    part('MENU', 'rect', { x: 392, y: 100, width: 12, height: 24, rx: 6 });
    part('XBOX', 'circle', { cx: 300, cy: 232, r: 13 }); label(300, 232, 'PS', 9);
    part('SHARE', 'rect', { x: 290, y: 254, width: 20, height: 7, rx: 3.5 });
  } else {
    part('VIEW', 'circle', { cx: 262, cy: 160, r: 9 });
    part('MENU', 'circle', { cx: 338, cy: 160, r: 9 });
    part('SHARE', 'rect', { x: 290, y: 157, width: 20, height: 8, rx: 4 });
    part('XBOX', 'circle', { cx: 300, cy: 118, r: 17, stroke: '#3a4150', 'stroke-width': 1.5 });
    label(300, 118, '⨯', 16);
  }
  return svg;
}
function updateLite(col, raw) {
  for (const svg of $$('svg.lite')) {
    if (svg.dataset.kind !== modelKind()) { const n = liteSvg(modelKind()); svg.replaceWith(n); continue; }
    for (const e of svg.querySelectorAll('[data-part]')) e.setAttribute('fill', HEX[col[e.dataset.part]] || '#2a303b');
    const m = 16;
    svg._sticks.LS?.setAttribute('transform', `translate(${(raw.lx * m).toFixed(1)} ${(-raw.ly * m).toFixed(1)})`);
    svg._sticks.RS?.setAttribute('transform', `translate(${(raw.rx * m).toFixed(1)} ${(-raw.ry * m).toFixed(1)})`);
    for (const T of ['LT', 'RT']) {
      const v = raw[T.toLowerCase()] / 255, r = svg._trig[T];
      r.setAttribute('y', 52 - 30 * v); r.setAttribute('height', 30 * v);
      if (!col[T] && v > 0.02) r.setAttribute('fill', '#4a5263');
    }
  }
}
const HEX = { on: '#5aa9ff', orange: '#fb923c', blue: '#f472b6' };
let ACC = '#5aa9ff', glow = null;       // accent of the colour theme; glow = the 3D view's colours once loaded
const THEMES = [['graphit', 'Graphit', '#5aa9ff', '#11141a'], ['tuerkis', 'Türkis', '#2dd4bf', '#0e1617'],
  ['smaragd', 'Smaragd', '#4ade80', '#101712'], ['violett', 'Violett', '#a78bfa', '#14111c'], ['oled', 'OLED-Schwarz', '#5aa9ff', '#000000']];
function applyTheme() {
  const th = THEMES.find(x => x[0] === S.cfg?.ui?.theme) || THEMES[0];
  document.documentElement.dataset.theme = th[0];
  ACC = HEX.on = th[2];
  if (glow) glow.on = parseInt(th[2].slice(1), 16);
  lastLive = ''; scene?.invalidate();
}
// model to draw: the device's own (or the one chosen in Controller > Modell-Optik)
function modelKind() {
  const d = curDev() || S.devices.find(x => x.connected) || S.devices[0];
  return d?.model || 'xbox';
}

// ---------------- helpers ----------------
const curDev = () => S.devices.find(d => d.key === S.devKey && d.connected) || S.devices.find(d => d.connected && d.supported) || null;
const prof = () => S.cfg.profiles[S.edit] || S.cfg.profiles[S.cfg.active_profile];
const mappingOf = p => ({ ...DEFAULT_MAP, ...(p?.mapping || {}) });
const activeMapping = () => mappingOf(S.cfg.profiles[S.fg.profile] || S.cfg.profiles[S.cfg.active_profile]);

function colorsFor(dev, mapping) {
  const col = {};
  if (!dev) return col;
  const raw = new Set(dev.raw.b), out = new Set(dev.out.targets);
  for (const t of out) if (XBOX.includes(t) || t === 'LT' || t === 'RT') col[t] = 'blue';
  for (const b of raw) {
    const part = b === 'SHARE2' ? 'SHARE' : b;
    col[part] = targetOf(dev, mapping, b) === b ? 'on' : 'orange';
  }
  for (const T of ['LT', 'RT']) if (dev.raw[T.toLowerCase()] > 8) col[T] = targetOf(dev, mapping, T) === T ? 'on' : 'orange';
  return col;
}
// what a pressed button does right now: the service knows (layer 2), the mapping is only the fallback
const targetOf = (dev, mapping, b) => dev?.out.src?.[b] ?? mapping[b] ?? 'NONE';

function stickOut(m, c) {
  const dz = clamp(c.deadzone, 0, 0.9), outer = clamp(c.outer, dz + 0.05, 1);
  if (m <= dz) return 0;
  let n = clamp((m - dz) / (outer - dz), 0, 1) ** clamp(c.curve, 0.2, 5);
  const a = clamp(c.anti_deadzone, 0, 0.9);
  return a + (1 - a) * n;
}
function trigOut(t, c) {
  const dz = clamp(c.deadzone, 0, 0.9), full = clamp(c.full_at, dz + 0.01, 1);
  return t <= dz ? 0 : clamp((t - dz) / (full - dz), 0, 1);
}

function fitCanvas(cv) {
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(r.width * dpr)), hh = Math.max(1, Math.round(r.height * dpr));
  if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
  return [cv.getContext('2d'), w, hh, dpr];
}

function drawStick(cv, x, y, ox, oy, c) {
  const [g, w, hh, dpr] = fitCanvas(cv);
  const R = Math.min(w, hh) / 2 - 6 * dpr, cx = w / 2, cy = hh / 2;
  g.clearRect(0, 0, w, hh);
  g.fillStyle = '#0b0d11'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  g.strokeStyle = '#323947'; g.lineWidth = dpr; g.stroke();
  g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.strokeStyle = '#1f242e'; g.stroke();
  if (c) {
    g.fillStyle = 'rgba(248,113,113,.10)'; g.beginPath(); g.arc(cx, cy, R * c.deadzone, 0, 7); g.fill();
    g.setLineDash([3 * dpr, 4 * dpr]); g.strokeStyle = '#465060';
    g.beginPath(); g.arc(cx, cy, R * c.outer, 0, 7); g.stroke(); g.setLineDash([]);
  }
  g.fillStyle = '#6b7484'; g.beginPath(); g.arc(cx + x * R, cy - y * R, 5 * dpr, 0, 7); g.fill();
  g.fillStyle = ACC; g.beginPath(); g.arc(cx + ox * R, cy - oy * R, 6.5 * dpr, 0, 7); g.fill();
}

// ---------------- navigation ----------------
const PAGES = ['live', 'map', 'tune', 'test', 'prof', 'dev', 'set'];
function show(page) {
  S.page = page;
  for (const b of $$('#nav button')) b.dataset.page === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  for (const p of PAGES) $('#p-' + p).classList.toggle('on', p === page);
  if (page === 'live' || page === 'map') ensureScene().then(mountScene);
  if (page === 'map') renderMap();
  if (page === 'tune') renderTune();
  if (page === 'test') renderTest(); else stopDrift();
  if (page === 'prof') renderProf();
  if (page === 'dev') renderDev();
  if (page === 'set') renderSet();
  $('#main').scrollTop = 0;
}
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(b.dataset.page); });

// ---------------- status / side ----------------
function renderSide() {
  const conn = S.devices.filter(d => d.connected && d.supported);
  const dot = $('#sdot');
  dot.className = 'dot' + (conn.length ? (S.meta.paused_all ? ' warn' : ' on') : '');
  $('#stext').textContent = !conn.length ? 'Warte auf Controller' :
    S.meta.paused_all ? 'Pausiert' : conn.length === 1 ? `${conn[0].name} · P${conn[0].slot}${playerOf(conn[0]) ? ' – ' + playerOf(conn[0]) : ''}` : `${conn.length} Controller verbunden`;
  $('#navcount').textContent = conn.length ? conn.length : '';
  $('#sprof').textContent = S.fg.profile || S.cfg.active_profile;
  $('#sapp').textContent = S.fg.test ? 'Testmodus: Screenshot, Game Bar & Co. gesperrt' : S.fg.desktop ? 'Desktop-Maus aktiv' : S.fg.by_game ? 'Spielprofil: ' + S.fg.exe : S.fg.exe ? 'Vordergrund: ' + S.fg.exe : '';
  const upd = S.meta.update || {}, note = $('#upd-note');
  note.hidden = upd.state !== 'new';
  if (upd.state === 'new') { const s = `Version ${upd.version} ist da`; if (note.dataset.v !== s) { note.dataset.v = s; note.textContent = s; } }
  const sel = $('#live-dev');
  const keys = conn.map(d => d.key).join();
  if (sel.dataset.keys !== keys) {
    sel.dataset.keys = keys;
    sel.replaceChildren(...conn.map(d => h('option', { value: d.key }, `P${d.slot} · ${d.name}`)));
    sel.hidden = conn.length < 2;
    if (S.devKey) sel.value = S.devKey;
  }
}
$('#live-dev').addEventListener('change', e => { S.devKey = e.target.value; });

const playerOf = d => (S.cfg?.devices?.[d.key] || {}).player || '';

// ---------------- live (per frame) ----------------
let lastLive = '';
function frameLive() {
  const dev = curDev();
  $('#live-empty').hidden = !!dev;
  const mapping = activeMapping();
  const col = colorsFor(dev, mapping);
  const raw = dev?.raw || { b: [], lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };
  const out = dev?.out || { targets: [], lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 };
  if (scene && !S.cfg.ui.lite) { scene.setModel(modelKind()); scene.update(col, { lx: raw.lx, ly: raw.ly, rx: raw.rx, ry: raw.ry, lt: raw.lt / 255, rt: raw.rt / 255,
    // LB + right stick on the Live page turns the 3D model (not while the app itself is steered by the pad)
    orbit: S.page === 'live' && raw.b.includes('LB') && Math.hypot(raw.rx, raw.ry) > 0.15, lbTurn: S.page === 'live' }); }
  updateLite(col, raw);
  if (S.page !== 'live') return;
  const key = JSON.stringify([raw, out, S.fg.profile]);
  if (key === lastLive) return;
  lastLive = key;
  // chips: what goes out
  const chips = [];
  const pressed = [...raw.b, ...['LT', 'RT'].filter(T => raw[T.toLowerCase()] > 8 && targetOf(dev, mapping, T) !== T)];
  const live = S.cfg.profiles[S.fg.profile] || prof();
  for (const b of pressed) {
    const t = targetOf(dev, mapping, b);
    if (t === b) chips.push(h('span', { class: 'chip acc' }, NAME[b]));
    else chips.push(h('span', { class: 'chip orange' }, NAME[b], h('span', { class: 'arr' }, '→'), h('span', { style: 'color:var(--sent)' }, tname(t, live))));
  }
  $('#live-chips').replaceChildren(...(chips.length ? chips : [h('span', { class: 'muted' }, 'Keine Taste gedrückt')]));
  $('#live-sub').textContent = dev ? `${dev.kind === 'ds4' ? 'DualShock 4' : 'Xbox 360'} · P${dev.slot}${playerOf(dev) ? ' – ' + playerOf(dev) : ''}${dev.pause_reason ? ' · ' + dev.pause_reason : ''}` : 'An den virtuellen Controller';
  const p = S.cfg.profiles[S.fg.profile] || prof();
  drawStick($('#cv-ls'), raw.lx, raw.ly, out.lx, out.ly, p.left);
  drawStick($('#cv-rs'), raw.rx, raw.ry, out.rx, out.ry, p.right);
  for (const t of ['lt', 'rt']) {
    $(`#b-${t}-raw`).style.width = (raw[t] / 2.55) + '%';
    $(`#b-${t}-out`).style.width = (out[t] / 2.55) + '%';
    $(`#o-${t}`).textContent = Math.round(out[t] / 2.55) + ' %';
  }
}

// view controls
$('#viewseg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !scene) return;
  $$('#viewseg button').forEach(x => x.setAttribute('aria-pressed', x === b));
  scene.view(b.dataset.view);
});
$('#t-auto').addEventListener('click', e => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', on);
  S.cfg.ui.auto_focus = on; sendCfg(); scene?.setAutoFocus(on);
});
$('#t-pip').addEventListener('click', e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); scene?.setPip(on); });
$('#t-xray').addEventListener('click', e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); scene?.setXray(on); });
$('#t-lite').addEventListener('click', () => setLite(!S.cfg.ui.lite));
function setLite(on) { S.cfg.ui.lite = on; sendCfg(); ensureScene().then(mountScene); renderSet(); }

// ---------------- profile selectors ----------------
function fillProfSel() {
  for (const sel of $$('.profsel')) {
    sel.replaceChildren(...Object.keys(S.cfg.profiles).map(n => h('option', { value: n }, n)));
    sel.value = S.edit;
  }
}
document.addEventListener('change', e => {
  if (e.target.matches('.profsel')) { S.edit = e.target.value; fillProfSel(); if (S.page === 'map') renderMap(); if (S.page === 'tune') renderTune(); if (S.page === 'test') renderTest(); }
});

// ---------------- mapping page ----------------
function targetSelect(src, value, inherited) {
  const og = (label, list) => h('optgroup', { label }, list.map(t => h('option', { value: t }, NAME[t])));
  const macros = Object.entries(prof().macros);
  const sel = h('select', { 'aria-label': 'Ziel für ' + NAME[src] },
    inherited ? h('option', { value: '__INHERIT__' }, `Wie Ebene 1 (${t(tname(inherited))})`) : null,
    h('option', { value: 'NONE' }, NAME.NONE),
    og('Xbox-Taste', XBOX), og('Trigger', ['LT', 'RT']),
    macros.length ? h('optgroup', { label: 'Makros' }, macros.map(([id, m]) => h('option', { value: 'MACRO:' + id }, 'Makro: ' + m.name))) : null,
    og('PC-Aktion', ACTIONS),
    h('optgroup', { label: 'Tastatur' },
      value.startsWith('KEY:') ? h('option', { value }, tname(value)) : null,
      h('option', { value: '__KEY__' }, 'Tastatur-Taste oder Kombination …')));
  sel.value = value;
  sel.dataset.prev = value;
  return sel;
}
function renderMap() {
  fillProfSel();
  const p = prof(), m = mappingOf(p);
  const box = $('#maplist');
  box.replaceChildren();
  const two = S.layer === 2, shift = p.shift.key;
  for (const b of $$('#layerseg button')) b.setAttribute('aria-pressed', String(+b.dataset.layer === S.layer));
  const ks = $('#layer-key');
  ks.replaceChildren(h('option', { value: '' }, 'Aus (keine Ebene 2)'), ...SHIFT_KEYS.map(k => h('option', { value: k }, NAME[k])));
  ks.value = shift;
  $('#layer-note').textContent = !shift ? 'Mit einer zweiten Ebene bekommt jede Taste eine zusätzliche Funktion. Wähle rechts, welche Taste du dafür hältst.'
    : two ? 'Diese Belegung gilt, solange du die Ebenen-Taste hältst. Alles, was du nicht änderst, bleibt wie auf Ebene 1.'
    : 'Halten schaltet auf Ebene 2. Kurzes Antippen löst weiter die normale Funktion aus.';
  renderMacros();
  for (const [title, srcs] of GROUPS) {
    const grp = h('div', { class: 'mapgroup' }, h('h3', {}, title));
    for (const src of srcs) {
      const own = p.shift.mapping[src], base = m[src] ?? 'NONE';
      const sel = two ? targetSelect(src, own ?? '__INHERIT__', base) : targetSelect(src, base);
      const changed = two ? own !== undefined : base !== DEFAULT_MAP[src];
      sel.classList.toggle('changed', changed);
      sel.classList.toggle('inherit', two && !changed);
      sel.disabled = two && !shift;
      const isShift = src === shift;
      const turboOn = p.turbo.includes(src), target = two && own ? own : base;
      const canTurbo = !NO_TURBO.includes(src) && !isShift && !/^(ACT_|MACRO:|NONE$|XBOX$)/.test(target);
      const turbo = canTurbo ? h('button', { class: 'btn ghost sm icon turbo' + (turboOn ? ' on' : ''), title: 'Turbo: beim Halten schnell wiederholen',
        'aria-label': 'Turbo für ' + NAME[src], 'aria-pressed': String(turboOn),
        onclick: () => { p.turbo = turboOn ? p.turbo.filter(x => x !== src) : [...p.turbo, src]; sendCfg(); renderMap(); $(`.maprow[data-src="${src}"] .turbo`)?.focus({ preventScroll: true }); } }, icon('bolt')) : h('span');
      const reset = h('button', { class: 'btn ghost sm icon reset' + (changed ? ' on' : ''), title: 'Auf Standard', 'aria-label': 'Auf Standard' }, icon('reset'));
      const glyph = h('div', { class: 'glyph' + (!GLYPH_ICON[src] && (GLYPH[src] || src).length > 2 ? ' wide' : ''), 'data-src': src }, GLYPH_ICON[src] ? icon(GLYPH_ICON[src]) : (GLYPH[src] || src));
      const row = h('div', { class: 'maprow', 'data-src': src }, glyph,
        h('div', { class: 'name' }, h('b', {}, NAME[src]), isShift ? h('span', {}, 'Halten: Ebene 2') : SUB[src] ? h('span', {}, SUB[src]) : null),
        isShift && two ? h('span', { class: 'fixed' }, 'Schaltet diese Ebene ein') : sel, turbo, isShift && two ? h('span') : reset);
      const apply = v => {
        if (two) { if (v === '__INHERIT__') delete p.shift.mapping[src]; else p.shift.mapping[src] = v; }
        else if (v === DEFAULT_MAP[src]) delete p.mapping[src]; else p.mapping[src] = v;
        sendCfg(); renderMap();
      };
      sel.addEventListener('change', () => {
        if (sel.value !== '__KEY__') return apply(sel.value);
        sel.value = sel.dataset.prev;
        captureKeys(NAME[src]).then(v => v && apply(v));
      });
      reset.addEventListener('click', () => apply(two ? '__INHERIT__' : DEFAULT_MAP[src]));
      const part = src === 'SHARE2' ? 'SHARE' : ['UP', 'DOWN', 'LEFT', 'RIGHT'].includes(src) ? 'DPAD' : src;
      const focus = () => { $$('.maprow.focus').forEach(r => r.classList.remove('focus')); row.classList.add('focus'); scene?.highlight(part); };
      row.addEventListener('mouseenter', focus);
      sel.addEventListener('focus', focus);
      grp.append(row);
    }
    box.append(grp);
  }
}
$('#map-reset').addEventListener('click', () => { if (S.layer === 2) prof().shift.mapping = {}; else { prof().mapping = {}; prof().turbo = []; } sendCfg(); renderMap(); });
$('#layerseg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.layer = +b.dataset.layer; renderMap(); } });
$('#layer-key').addEventListener('change', e => { const p = prof(); p.shift.key = e.target.value; S.layer = p.shift.key ? 2 : 1; sendCfg(); renderMap(); });
$('#maplist').addEventListener('mouseleave', () => { $$('.maprow.focus').forEach(r => r.classList.remove('focus')); scene?.highlight(null); });
function frameMap() {
  if (S.page !== 'map') return;
  const dev = curDev();
  const m = mappingOf(prof());
  const raw = new Set(dev?.raw.b || []), out = new Set(dev?.out.targets || []);
  if (dev?.raw.lt > 8) raw.add('LT');
  if (dev?.raw.rt > 8) raw.add('RT');
  for (const g of $$('#maplist .glyph')) {
    const s = g.dataset.src;
    const c = raw.has(s) ? (targetOf(dev, m, s) === s ? 'acc' : 'orange') : out.has(s) ? 'blue' : '';
    g.className = 'glyph' + (g.classList.contains('wide') ? ' wide' : '') + (c ? ' ' + c : '');
  }
}

// ---------------- macros ----------------
const macroMs = m => m.steps.reduce((n, s) => n + s.hold + s.wait, 0);
const stepCount = n => n === 1 ? '1 Schritt' : n + ' Schritte';
const secs = ms => (ms / 1000).toFixed(ms < 10000 ? 2 : 1).replace('.', getLang() === 'en' ? '.' : ',') + ' s';
let pendingMacro = null;
function renderMacros() {
  const p = prof();
  const hz = $('#turbo-hz');
  hz.replaceChildren(slider('Wiederholungen pro Sekunde', 3, 20, 1, p.turbo_hz, v => v + '×', v => { p.turbo_hz = v; sendCfg(); }));
  const all = Object.entries(p.macros);
  $('#macrolist').replaceChildren(...(all.length ? all.map(([id, m]) => {
    const on = [...new Set([...Object.entries(p.mapping), ...Object.entries(p.shift.mapping)].filter(([, t]) => t === 'MACRO:' + id).map(([s]) => s))];
    return h('div', { class: 'li' }, h('div', { class: 'grow' }, h('b', { translate: 'no' }, m.name),
        h('span', {}, `${stepCount(m.steps.length)} · ${secs(macroMs(m))}`, on.length ? ' · ' + on.map(s => GLYPH[s] || s).join(', ') : ' · keiner Taste zugeordnet')),
      h('button', { class: 'btn sm ghost icon', title: 'Bearbeiten', 'aria-label': 'Bearbeiten', onclick: () => openMacro(id) }, icon('pen')),
      h('button', { class: 'btn sm ' + (pendingMacro === id ? 'danger' : 'ghost icon'), title: 'Löschen', 'aria-label': 'Löschen', onclick: () => {
        if (pendingMacro !== id) { pendingMacro = id; renderMacros(); setTimeout(() => { if (pendingMacro === id) { pendingMacro = null; if (S.page === 'map') renderMacros(); } }, 3000); return; }
        pendingMacro = null; delete p.macros[id];
        for (const map of [p.mapping, p.shift.mapping]) for (const s in map) if (map[s] === 'MACRO:' + id) delete map[s];
        sendCfg(); renderMap();
      } }, pendingMacro === id ? 'Wirklich löschen?' : icon('trash')));
  }) : [h('p', { class: 'note' }, 'Noch keine Makros. Leg eins an und weise es dann links einer Taste zu.')]));
}
$('#macro-new').addEventListener('click', () => openMacro(null));

let modal = null;            // the open dialog: { box, close, frame? } (controller navigation stays inside it)
function openModal(content) {
  closeModal();
  const box = h('div', { class: 'modal' }, content);
  modal = { box, from: document.activeElement };
  document.body.append(box);
}
// on the document (the focus may be anywhere) and in the capture phase, so an open list or key prompt goes first
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modal && !picker && !keycap && !e.defaultPrevented) { e.preventDefault(); closeModal(); }
}, true);
function closeModal() {
  if (!modal) return;
  const m = modal; modal = null;
  m.box.remove();
  if (pad.on && m.from?.isConnected) m.from.focus();
}

// A step presses its buttons together for `hold` ms, then waits `wait` ms. Recording cuts what is pressed on the
// controller into such steps, so overlapping presses (down, down + right, right) are played back as they were.
const MACRO_MAX_MS = 30000, MACRO_MAX_STEPS = 64;
function openMacro(id) {
  const src = id ? prof().macros[id] : null;
  const m = src ? structuredClone(src) : { name: '', steps: [] };
  let rec = null;
  const name = h('input', { type: 'text', value: m.name, placeholder: 'Name, z. B. Spezialangriff', maxlength: '30', spellcheck: 'false' });
  const list = h('div', { class: 'me-list' });
  const info = h('span', { class: 'ac-status' });
  const recBtn = h('button', { class: 'btn' }, icon('rec'), h('span', {}, 'Vom Controller aufnehmen'));
  const add = h('button', { class: 'btn' }, icon('plus'), 'Schritt');
  const save = h('button', { class: 'btn primary' }, 'Speichern');
  const num = (st, k, lo) => { const i = h('input', { type: 'number', min: lo, max: 5000, step: 10, value: st[k], 'aria-label': k === 'hold' ? 'Halten (ms)' : 'Pause (ms)' });
    i.addEventListener('change', () => { st[k] = Math.round(clamp(+i.value || 0, lo, 5000)); i.value = st[k]; foot(); }); return i; };
  const foot = () => {
    const ms = macroMs(m), bad = ms > MACRO_MAX_MS;
    info.textContent = rec ? 'Aufnahme läuft: Drück die Tasten auf dem Controller.' : bad ? 'Zu lang: höchstens 30 Sekunden.' : `${stepCount(m.steps.length)} · ${secs(ms)}`;
    save.disabled = !!rec || bad || !m.steps.length;
    add.disabled = !!rec || m.steps.length >= MACRO_MAX_STEPS;
  };
  const render = () => {
    list.replaceChildren(...(m.steps.length ? [h('div', { class: 'me-row cap' }, h('span'), h('span', {}, 'Tasten'), h('span', {}, 'Halten (ms)'), h('span', {}, 'Pause (ms)'), h('span'), h('span'))]
      : [h('div', { class: 'ac-empty' }, 'Nimm die Tastenfolge vom Controller auf oder füge Schritte von Hand hinzu.')]),
    ...m.steps.map((st, i) => {
      const plus = h('select', { 'aria-label': 'Taste hinzufügen', title: 'Taste hinzufügen' }, h('option', { value: '', disabled: true }, ''),
        h('optgroup', { label: 'Xbox-Taste' }, XBOX.map(t => h('option', { value: t }, NAME[t]))), h('optgroup', { label: 'Trigger' }, ['LT', 'RT'].map(t => h('option', { value: t }, t))),
        h('optgroup', { label: 'Tastatur' }, h('option', { value: '__KEY__' }, 'Tastatur-Taste oder Kombination …')));
      plus.value = '';
      const put = v => { if (v && !st.keys.includes(v) && st.keys.length < 6) st.keys.push(v); render(); };
      plus.addEventListener('change', () => { const v = plus.value; if (v === '__KEY__') captureKeys('Makro').then(put); else put(v); });
      return h('div', { class: 'me-row' }, h('span', { class: 'no' }, i + 1),
        h('div', { class: 'me-keys' }, ...st.keys.map(k => h('button', { class: 'chip', title: 'Entfernen', onclick: () => { st.keys = st.keys.filter(x => x !== k); render(); } }, tname(k))), plus),
        num(st, 'hold', 20), num(st, 'wait', 0),
        h('button', { class: 'btn sm ghost icon', title: 'Nach oben', 'aria-label': 'Nach oben', disabled: i === 0, onclick: () => { m.steps.splice(i - 1, 0, m.steps.splice(i, 1)[0]); render(); } }, icon('up')),
        h('button', { class: 'btn sm ghost icon', title: 'Entfernen', 'aria-label': 'Entfernen', onclick: () => { m.steps.splice(i, 1); render(); } }, icon('trash')));
    }));
    foot();
  };
  const stopRec = () => {
    if (!rec) return;
    rec = null; modal.frame = null;
    const last = m.steps.at(-1); if (last) last.wait = 0;
    recBtn.classList.remove('rec'); recBtn.lastChild.textContent = 'Vom Controller aufnehmen'; render();
  };
  recBtn.addEventListener('click', () => {
    if (rec) return stopRec();
    if (!curDev()) { info.textContent = 'Kein Controller verbunden'; return; }
    setNavMode(false);
    rec = { keys: '', t: 0 }; m.steps = []; recBtn.classList.add('rec'); recBtn.lastChild.textContent = 'Aufnahme beenden'; render();
    modal.frame = () => {
      const dev = curDev(); if (!dev) return stopRec();
      const now = performance.now(), down = new Set(dev.raw.b);
      for (const T of ['LT', 'RT']) if (dev.raw[T.toLowerCase()] > 127) down.add(T);
      const keys = MACRO_KEYS.filter(k => k !== 'XBOX' && down.has(k)).join();
      if (keys === rec.keys) return;
      const dt = Math.round((now - rec.t) / 5) * 5, last = m.steps.at(-1);
      if (last) { if (rec.keys) last.hold = clamp(dt, 20, 5000); else last.wait = clamp(dt, 0, 5000); }
      if (m.steps.length >= MACRO_MAX_STEPS) return stopRec();
      if (keys) m.steps.push({ keys: keys.split(','), hold: 60, wait: 0 });
      rec.keys = keys; rec.t = now; render(); list.scrollTop = list.scrollHeight;
    };
  });
  add.addEventListener('click', () => { m.steps.push({ keys: ['A'], hold: 60, wait: 60 }); render(); list.scrollTop = list.scrollHeight; });
  save.addEventListener('click', () => {
    const p = prof();
    let key = id;
    if (!key) { let i = 1; while (p.macros['m' + i]) i++; key = 'm' + i; }
    p.macros[key] = { name: name.value.trim() || `${t('Makro')} ${Object.keys(p.macros).length + 1}`, steps: m.steps };
    sendCfg(); closeModal(); renderMap();
  });
  openModal(h('div', { class: 'me', role: 'dialog', 'aria-label': 'Makro bearbeiten' },
    h('div', { class: 'me-head' }, h('h3', {}, id ? 'Makro bearbeiten' : 'Neues Makro'), name),
    list,
    h('div', { class: 'me-foot' }, recBtn, add, info, h('div', { class: 'grow' }), h('button', { class: 'btn ghost', onclick: closeModal }, 'Abbrechen'), save)));
  render();
  name.focus();
}

// ---------------- controller test ----------------
// Works on the raw values of the controller (before deadzone and curve), so it shows the hardware itself.
const BINS = 36, DRIFT_MS = 3000;
const newStick = () => ({ rim: new Array(BINS).fill(0), drift: null, moved: false });
const T = { left: newStick(), right: newStick(), seen: new Set(), lt: 0, rt: 0, drift: 0, sig: '' };
const TEST_BTNS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'LS', 'RS', 'VIEW', 'MENU', 'XBOX', 'SHARE'];
const TEST_NAME = { LS: 'L3', RS: 'R3', XBOX: 'Xbox', SHARE: 'Share', UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' };
function stickVerdict(s) {
  const done = s.rim.every(v => v > 0.5), lo = Math.min(...s.rim);
  return { done, share: s.rim.filter(v => v > 0.5).length / BINS, lo,
    dz: s.drift === null ? null : clamp(Math.ceil((s.drift + 0.02) * 100) / 100, 0.03, 0.4),
    outer: done ? clamp(Math.floor(Math.min(lo, 1) * 100 - 1) / 100, 0.6, 1) : null };
}
function renderTest() {
  fillProfSel();
  const p = prof();
  $('#test-sticks').replaceChildren(...[['left', 'Linker Stick'], ['right', 'Rechter Stick']].map(([key, title]) => {
    const row = (k, label) => [h('dt', {}, label), h('dd', { 'data-t': `${key}-${k}` }, '–')];
    return h('div', { class: 'panel' }, h('h2', { style: 'margin-bottom:12px' }, title), h('div', { class: 'tstick' },
      h('canvas', { id: 'tcv-' + key }),
      h('div', {}, h('dl', {}, ...row('drift', 'Drift in Ruhe'), ...row('share', 'Rand abgefahren'), ...row('lo', 'Kleinster Ausschlag am Rand'), ...row('dz', 'Vorschlag: Totzone innen'), ...row('outer', 'Vorschlag: Volle Auslenkung ab')),
        h('p', { class: 'verdict', 'data-t': key + '-text' }),
        h('button', { class: 'btn', 'data-t': key + '-apply', disabled: true, onclick: () => {
          const v = stickVerdict(T[key]);
          if (v.dz !== null) p[key].deadzone = v.dz;
          if (v.outer !== null) p[key].outer = v.outer;
          sendCfg(); T.sig = ''; toast(`Für „${S.edit}“ übernommen`);
        } }, icon('check'), 'Vorschlag übernehmen'))));
  }));
  $('#test-btns').replaceChildren(...TEST_BTNS.map(b => h('span', { class: 'tbtn', 'data-b': b }, icon('check'), TEST_NAME[b] || NAME[b])));
  $('#test-trigs').replaceChildren(...['LT', 'RT'].map(k => h('div', { class: 'trig' }, h('b', {}, k),
    h('div', { class: 'bar' }, h('i', { class: 'raw', id: 'tt-max-' + k }), h('i', { class: 'out', id: 'tt-now-' + k })), h('output', { id: 'tt-out-' + k }))));
  T.sig = '';
}
function stopDrift(text = '') { if (T.drift) { T.drift = 0; $('#test-drift').disabled = false; } $('#test-state').textContent = text; }
$('#test-drift').addEventListener('click', () => {
  if (!curDev()) return stopDrift('Kein Controller verbunden');
  setNavMode(false);           // from here on the buttons are being tested, not used to navigate
  for (const k of ['left', 'right']) { T[k].drift = 0; T[k].moved = false; }
  T.drift = performance.now() + DRIFT_MS; $('#test-drift').disabled = true;
});
$('#test-reset').addEventListener('click', () => { stopDrift(); Object.assign(T, { left: newStick(), right: newStick(), seen: new Set(), lt: 0, rt: 0, sig: '' }); });
function frameTest() {
  if (S.page !== 'test') return;
  const dev = curDev(), raw = dev?.raw || { b: [], lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };
  const left = T.drift - performance.now();
  if (T.drift && !dev) { T.left.drift = T.right.drift = null; stopDrift('Kein Controller verbunden'); }
  else if (T.drift && left <= 0) {
    const moved = ['left', 'right'].filter(k => T[k].moved);
    for (const k of moved) T[k].drift = null;
    stopDrift(moved.length ? 'Ein Stick wurde bewegt. Bitte loslassen und nochmal messen.' : 'Drift gemessen. Jetzt beide Sticks am Rand kreisen.');
  } else if (T.drift) $('#test-state').textContent = `Sticks nicht berühren … ${Math.ceil(left / 1000)}`;
  for (const [key, x, y] of [['left', raw.lx, raw.ly], ['right', raw.rx, raw.ry]]) {
    const s = T[key], r = Math.hypot(x, y);
    if (T.drift) { s.drift = Math.max(s.drift, r); if (r > 0.35) s.moved = true; }
    if (r > 0.5) { const i = Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 1) * BINS) % BINS; s.rim[i] = Math.max(s.rim[i], r); }
    drawRim($('#tcv-' + key), s, x, y);
  }
  T.lt = Math.max(T.lt, raw.lt); T.rt = Math.max(T.rt, raw.rt);
  const now = new Set(raw.b.map(b => b === 'SHARE2' ? 'SHARE' : b));
  for (const k of ['LT', 'RT']) if (raw[k.toLowerCase()] > 200) now.add(k);
  now.forEach(b => T.seen.add(b));
  const sig = JSON.stringify([[...now], T.seen.size, T.lt, T.rt, raw.lt, raw.rt, T.left, T.right, !!T.drift, S.edit]);
  if (sig === T.sig) return;
  T.sig = sig;
  for (const e of $$('#test-btns .tbtn')) e.className = 'tbtn' + (T.seen.has(e.dataset.b) ? ' done' : '') + (now.has(e.dataset.b) ? ' now' : '');
  const n = TEST_BTNS.filter(b => T.seen.has(b)).length;
  $('#test-count').textContent = n === TEST_BTNS.length ? 'Alle Tasten funktionieren.' : `${n} von ${TEST_BTNS.length} geprüft. Drück jede Taste einmal, LT und RT ganz durch.`;
  for (const k of ['LT', 'RT']) {
    const v = raw[k.toLowerCase()] / 255, max = T[k.toLowerCase()] / 255;
    $('#tt-max-' + k).style.width = max * 100 + '%'; $('#tt-now-' + k).style.width = v * 100 + '%';
    $('#tt-out-' + k).textContent = `${pct(v)} · max. ${pct(max)}`;
  }
  for (const key of ['left', 'right']) {
    const s = T[key], v = stickVerdict(s), set = (k, text, cls = '') => { const e = $(`[data-t="${key}-${k}"]`); e.textContent = text; e.className = cls; };
    const known = s.drift !== null && !T.drift;
    set('drift', known ? pct(s.drift) : '–', known ? (s.drift <= 0.08 ? 'good' : 'bad') : '');
    set('share', pct(v.share)); set('lo', v.done ? pct(v.lo) : '–', v.done ? (v.lo >= 0.95 ? 'good' : 'bad') : '');
    set('dz', known ? pct(v.dz) : '–'); set('outer', v.done ? pct(v.outer) : '–');
    const text = [];
    if (known) text.push(s.drift <= 0.03 ? 'Der Stick ruht sauber in der Mitte.' : s.drift <= 0.08 ? 'Leichte Abweichung, völlig normal. Die Totzone fängt sie ab.' : 'Deutlicher Drift: ohne größere Totzone bewegt sich im Spiel etwas von allein.');
    if (v.done) text.push(v.lo >= 0.95 ? 'Der Stick erreicht rundum den vollen Ausschlag.' : 'Der Stick kommt nicht überall ganz an den Rand. Der Vorschlag gleicht das aus.');
    $(`[data-t="${key}-text"]`).replaceChildren(...text.map(x => h('span', {}, x + ' ')));
    $(`[data-t="${key}-apply"]`).disabled = !(known || v.done);
  }
}
function drawRim(cv, s, x, y) {
  if (!cv) return;
  const [g, w, hh, dpr] = fitCanvas(cv);
  const cx = w / 2, cy = hh / 2, R = Math.min(w, hh) / 2 / 1.12 - 4 * dpr;     // room for values a little beyond the circle
  const at = (i, r) => { const a = (i + 0.5) / BINS * 2 * Math.PI; return [cx + Math.cos(a) * r * R, cy - Math.sin(a) * r * R]; };
  g.clearRect(0, 0, w, hh);
  g.fillStyle = '#0b0d11'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  g.strokeStyle = '#3a414e'; g.lineWidth = dpr; g.stroke();
  g.strokeStyle = '#1f242e'; g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
  g.strokeStyle = ACC; g.lineWidth = 2.5 * dpr; g.lineCap = 'round';
  for (let i = 0; i < BINS; i++) {
    const a = s.rim[i], b = s.rim[(i + 1) % BINS];
    if (a > 0.5 && b > 0.5) { g.beginPath(); g.moveTo(...at(i, Math.min(a, 1.1))); g.lineTo(...at(i + 1, Math.min(b, 1.1))); g.stroke(); }
  }
  if (s.drift !== null) { g.fillStyle = 'rgba(251,146,60,.28)'; g.beginPath(); g.arc(cx, cy, Math.max(2 * dpr, s.drift * R), 0, 7); g.fill(); }
  g.fillStyle = '#e8ebf0'; g.beginPath(); g.arc(cx + x * R, cy - y * R, 5 * dpr, 0, 7); g.fill();
}

// ---------------- tuning page ----------------
function slider(label, min, max, step, value, fmt, onInput) {
  const id = 'r' + Math.random().toString(36).slice(2);
  const inp = h('input', { type: 'range', id, min, max, step, value });
  const out = h('output', { for: id }, fmt(+value));
  const paint = () => inp.style.setProperty('--p', ((inp.value - min) / (max - min) * 100) + '%');
  paint();
  inp.addEventListener('input', () => { out.textContent = fmt(+inp.value); paint(); onInput(+inp.value); });
  return h('div', { class: 'slider' }, h('label', { for: id }, label), out, inp);
}
const tuneCanvases = [];
function renderTune() {
  fillProfSel();
  const p = prof();
  tuneCanvases.length = 0;
  const sticks = $('#tune-sticks');
  sticks.replaceChildren();
  for (const [key, title] of [['left', 'Linker Stick'], ['right', 'Rechter Stick']]) {
    const c = p[key];
    const cvPos = h('canvas'), cvCurve = h('canvas');
    tuneCanvases.push({ kind: 'stick', key, cvPos, cvCurve });
    const upd = (k, v) => { c[k] = v; sendCfg(); };
    const presets = h('div', { class: 'seg' }, ...[['Linear', 1], ['Präzise', 1.8], ['Schnell', 0.6]].map(([n, v]) =>
      h('button', { 'aria-pressed': Math.abs(c.curve - v) < 0.01, onclick: e => { upd('curve', v); renderTune(); } }, n)));
    const inv = h('input', { type: 'checkbox' }); inv.checked = !!c.invert_y;
    inv.addEventListener('change', () => upd('invert_y', inv.checked));
    sticks.append(h('div', { class: 'panel' },
      h('div', { class: 'row', style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px' },
        h('h2', { style: 'margin:0' }, title),
        h('button', { class: 'btn sm', onclick: () => { p[key] = { ...STICK_DEF }; sendCfg(); renderTune(); } }, icon('reset'), 'Standard')),
      h('div', { class: 'tune' },
        h('div', { class: 'viz' }, cvPos, cvCurve,
          h('div', { class: 'vizcap' }, h('span', {}, h('i', { style: 'background:#6b7484' }), 'dein Stick'), h('span', {}, h('i', { style: 'background:var(--acc)' }), 'gesendet'))),
        h('div', { class: 'ctrls' },
          slider('Totzone innen', 0, 0.4, 0.01, c.deadzone, pct, v => upd('deadzone', v)),
          slider('Volle Auslenkung ab', 0.6, 1, 0.01, c.outer, pct, v => upd('outer', v)),
          slider('Anti-Totzone', 0, 0.4, 0.01, c.anti_deadzone, pct, v => upd('anti_deadzone', v)),
          h('p', { class: 'note', style: 'font-size:12.5px' }, 'Anti-Totzone gleicht große Totzonen im Spiel aus: Die Ausgabe startet direkt bei diesem Wert.'),
          h('div', {}, h('div', { class: 'slider' },
            h('label', {}, 'Ansprechkurve'), h('output', {}, ''),
          ), presets),
          slider('Kurve fein', 0.4, 3, 0.05, c.curve, v => v === 1 ? 'linear' : v.toFixed(2), v => { upd('curve', v); $$('button', presets).forEach(b => b.setAttribute('aria-pressed', 'false')); }),
          h('label', { class: 'switch' }, inv, h('span', { class: 't' }, h('b', {}, 'Y-Achse umkehren'))),
        ))));
  }
  const trig = $('#tune-trig');
  trig.replaceChildren();
  for (const [key, title] of [['lt', 'Linker Trigger (LT)'], ['rt', 'Rechter Trigger (RT)']]) {
    const c = p[key];
    const cv = h('canvas');
    tuneCanvases.push({ kind: 'trig', key, cv });
    const upd = (k, v) => { c[k] = v; sendCfg(); };
    trig.append(h('div', { class: 'panel trigtune' },
      h('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px' },
        h('h2', { style: 'margin:0' }, title),
        h('button', { class: 'btn sm', onclick: () => { p[key] = { ...TRIG_DEF }; sendCfg(); renderTune(); } }, icon('reset'), 'Standard')),
      h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start' },
        h('div', { class: 'viz', style: 'display:grid;gap:8px' }, cv,
          h('div', { class: 'vizcap' }, h('span', {}, 'gedrückt →'), h('span', {}, '↑ gesendet'))),
        h('div', { class: 'ctrls', style: 'display:grid;gap:12px' },
          slider('Totzone', 0, 0.3, 0.01, c.deadzone, pct, v => upd('deadzone', v)),
          slider('Hair-Trigger: 100 % erreicht bei', 0.05, 1, 0.01, c.full_at, pct, v => upd('full_at', v)),
          h('p', { class: 'note', style: 'font-size:12.5px' }, 'Kleiner Wert = Trigger löst schon nach kurzem Weg voll aus, gut für Shooter.')))));
  }
}
function frameTune() {
  if (S.page !== 'tune') return;
  const dev = curDev(), p = prof();
  const raw = dev?.raw || { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };
  for (const t of tuneCanvases) {
    if (t.kind === 'stick') {
      const c = p[t.key];
      const [x, y] = t.key === 'left' ? [raw.lx, raw.ly] : [raw.rx, raw.ry];
      const yy = c.invert_y ? -y : y;
      const m = Math.hypot(x, yy), o = stickOut(m, c), f = m ? o / m : 0;
      drawStick(t.cvPos, x, y, clamp(x * f, -1, 1), clamp(yy * f, -1, 1), c);
      drawCurve(t.cvCurve, v => stickOut(v, c), m);
    } else {
      const c = p[t.key];
      drawCurve(t.cv, v => trigOut(v, c), raw[t.key] / 255);
    }
  }
}
function drawCurve(cv, fn, at) {
  const [g, w, hh, dpr] = fitCanvas(cv);
  const pad = 10 * dpr, W = w - pad * 2, H = hh - pad * 2;
  g.clearRect(0, 0, w, hh);
  g.strokeStyle = '#1f242e'; g.lineWidth = dpr;
  for (let i = 0; i <= 4; i++) { const x = pad + W * i / 4, y = pad + H * i / 4; g.beginPath(); g.moveTo(x, pad); g.lineTo(x, pad + H); g.moveTo(pad, y); g.lineTo(pad + W, y); g.stroke(); }
  g.setLineDash([3 * dpr, 4 * dpr]); g.strokeStyle = '#3a414e'; g.beginPath(); g.moveTo(pad, pad + H); g.lineTo(pad + W, pad); g.stroke(); g.setLineDash([]);
  g.strokeStyle = ACC; g.lineWidth = 2 * dpr; g.beginPath();
  for (let i = 0; i <= 100; i++) { const v = i / 100, x = pad + W * v, y = pad + H * (1 - fn(v)); i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  if (at > 0.005) {
    const x = pad + W * clamp(at, 0, 1), y = pad + H * (1 - fn(clamp(at, 0, 1)));
    g.fillStyle = ACC; g.beginPath(); g.arc(x, y, 5 * dpr, 0, 7); g.fill();
    g.fillStyle = '#e8ebf0'; g.font = `${600} ${11 * dpr}px "JetBrains Mono"`;
    g.fillText(`${Math.round(at * 100)} → ${Math.round(fn(clamp(at, 0, 1)) * 100)} %`, Math.min(x + 8 * dpr, w - 90 * dpr), Math.max(y - 8 * dpr, 14 * dpr));
  }
}

// ---------------- profiles page ----------------
let pendingDelete = null;
function renderProf() {
  const list = $('#proflist');
  list.replaceChildren();
  for (const name of Object.keys(S.cfg.profiles)) {
    const isDef = name === S.cfg.active_profile, isNow = name === S.fg.profile;
    const games = new Set(Object.entries(S.cfg.games).filter(([, p]) => p === name).map(([e]) => (S.cfg.game_names || {})[e] || e)).size;
    const nameEl = h('div', { class: 'grow' }, h('b', {}, name),
      h('span', {}, games ? `${games} Spiel${games > 1 ? 'e' : ''}` : isDef ? 'gilt überall sonst' : 'keinem Spiel zugeordnet'));
    const row = h('div', { class: 'li' + (isNow ? ' sel' : '') }, nameEl,
      isNow ? h('span', { class: 'tag acc' }, 'aktiv') : null,
      isDef ? h('span', { class: 'tag' }, 'Standard') :
        h('button', { class: 'btn sm ghost', onclick: () => { S.cfg.active_profile = name; sendCfg(); renderProf(); } }, 'Als Standard'),
      h('button', { class: 'btn sm', title: 'Tastenbelegung und Sticks dieses Profils bearbeiten',
        onclick: () => { S.edit = name; show('map'); fillProfSel(); toast(`Profil „${name}“ wird bearbeitet`); } }, icon('map'), 'Bearbeiten'),
      h('button', { class: 'btn sm ghost icon', title: 'Umbenennen', 'aria-label': 'Umbenennen', onclick: () => renameProfile(name, nameEl) }, icon('pen')),
      h('button', { class: 'btn sm ghost icon', title: 'Duplizieren', 'aria-label': 'Duplizieren', onclick: () => {
        const copy = getLang() === 'en' ? 'copy' : 'Kopie';
        let n = `${name} ${copy}`, i = 2; while (S.cfg.profiles[n]) n = `${name} ${copy} ${i++}`;
        S.cfg.profiles[n] = structuredClone(S.cfg.profiles[name]); sendCfg(); renderProf();
      } }, icon('copy')),
      h('button', { class: 'btn sm ghost icon', title: 'Als Datei speichern', 'aria-label': 'Als Datei speichern', onclick: async () => {
        const file = await api?.save_profile?.(name, S.cfg.profiles[name], t('PadRelay Profil'));
        if (file) toast(`Gespeichert: ${file}`); else if (file === null) toast('Speichern fehlgeschlagen');
      } }, icon('save')),
      Object.keys(S.cfg.profiles).length > 1 ? h('button', {
        class: 'btn sm ' + (pendingDelete === name ? 'danger' : 'ghost icon'), title: 'Löschen', 'aria-label': 'Löschen',
        onclick: () => {
          if (pendingDelete !== name) { pendingDelete = name; renderProf(); setTimeout(() => { if (pendingDelete === name) { pendingDelete = null; renderProf(); } }, 3000); return; }
          pendingDelete = null;
          delete S.cfg.profiles[name];
          for (const [g, p] of Object.entries(S.cfg.games)) if (p === name) delete S.cfg.games[g];
          if (S.cfg.active_profile === name) S.cfg.active_profile = Object.keys(S.cfg.profiles)[0];
          if (S.edit === name) S.edit = S.cfg.active_profile;
          sendCfg(); renderProf();
        } }, pendingDelete === name ? 'Wirklich löschen?' : icon('trash')) : null);
    list.append(row);
  }
  const sel = (value, onchange) => {
    const s = h('select', {}, Object.keys(S.cfg.profiles).map(n => h('option', { value: n }, n)));
    s.value = value; s.addEventListener('change', () => onchange(s.value)); return s;
  };
  const gl = $('#gamelist');
  // one row per game/app (a game can have several exe files), named from the app list
  const names = S.cfg.game_names || {};
  const groups = new Map();
  for (const [exe, p] of Object.entries(S.cfg.games)) {
    const n = names[exe] || exe;
    if (!groups.has(n)) groups.set(n, { exes: [], profile: p });
    groups.get(n).exes.push(exe);
  }
  gl.replaceChildren(...(groups.size ? [...groups].map(([n, g]) => {
    const running = g.exes.includes(S.fg.exe);
    return h('div', { class: 'li app-row' + (running ? ' sel' : '') },
      appIcon(g.exes.map(appOf).find(Boolean), 'game'),
      h('div', { class: 'grow' }, h('b', {}, n),
        h('span', { class: 'mono', style: 'font-size:11.5px' }, (running ? 'läuft gerade · ' : '') + g.exes.join(', '))),
      sel(g.profile, v => { for (const e of g.exes) S.cfg.games[e] = v; sendCfg(); renderProf(); }),
      h('button', { class: 'btn sm ghost icon', title: 'Zuordnung entfernen', 'aria-label': 'Zuordnung entfernen',
        onclick: () => { for (const e of g.exes) { delete S.cfg.games[e]; delete names[e]; } sendCfg(); renderProf(); } }, icon('trash')));
  }) : [h('div', { class: 'empty-box' }, h('b', {}, 'Noch nichts zugeordnet'), 'Wähle oben „App oder Spiel hinzufügen“ oder unten ein zuletzt geöffnetes Programm.')]));
  const rl = $('#recentlist');
  const recent = S.recent.filter(e => !S.cfg.games[e]);
  rl.replaceChildren(...(recent.length ? recent.map(exe => {
    const s = h('select', { 'aria-label': 'Profil für ' + exe }, h('option', { value: '' }, 'Profil zuordnen …'), Object.keys(S.cfg.profiles).map(n => h('option', { value: n }, n)));
    const app = appOf(exe);
    s.addEventListener('change', () => { if (s.value) assignApp(app?.name || exe.replace(/\.exe$/, ''), app ? app.exes : [exe], s.value); });
    return h('div', { class: 'li app-row' }, appIcon(app),
      h('div', { class: 'grow' }, h('b', {}, app?.name || exe), app ? h('span', { class: 'mono', style: 'font-size:11.5px' }, exe) : null), s);
  }) : [h('p', { class: 'note' }, 'Noch nichts erkannt.')]));
  $('#sw-auto').checked = S.cfg.auto_profile;
  $('#sw-desk').checked = S.cfg.desktop_mode;
  $('#desk-opts').classList.toggle('off', !S.cfg.desktop_mode);
  for (const e of $$('#desk-opts input')) e.disabled = !S.cfg.desktop_mode;
  const ss = !!S.cfg.desktop_swap_sticks, st = !!S.cfg.desktop_swap_triggers;
  $('#sw-dsticks').checked = ss; $('#sw-dtrig').checked = st;
  $('#t-dsticks').textContent = ss ? 'Linker Stick bewegt die Maus, rechter scrollt.' : 'Rechter Stick bewegt die Maus, linker scrollt.';
  $('#t-dtrig').textContent = st ? 'LT klickt links, RT klickt rechts.' : 'RT klickt links, LT klickt rechts.';
  const sp = $('#r-dspeed'); sp.value = S.cfg.desktop_speed; $('#o-dspeed').textContent = (+S.cfg.desktop_speed).toFixed(1) + '×';
  sp.style.setProperty('--p', ((sp.value - 0.3) / 2.7 * 100) + '%');
  $('#auto-now').textContent = `Jetzt aktiv: ${S.fg.profile || S.cfg.active_profile}` + (S.fg.by_game ? ` (wegen ${S.fg.exe})` : S.fg.desktop ? ' · Desktop-Maus an' : '');
}
// ---------------- app / game chooser ----------------
// All installed apps and games (Steam, Epic, GOG, Xbox app, Start menu, programs) with search, or any exe via
// "Durchsuchen". The chosen profile applies whenever that program is in the foreground.
let appModal = null;
function appOf(exe) { return (S.apps || []).find(a => a.exes.includes(exe)); }
function appIcon(a, kind) {
  const src = a?.icon;
  return h('span', { class: 'ac-ic ' + (src ? 'img' : 'k-' + (a?.kind || kind || 'app')) },
    src ? h('img', { src, alt: '', draggable: 'false' }) : icon((a?.kind || kind) === 'game' ? 'pad' : 'slots'));
}
function assignApp(name, exes, profile) {
  S.cfg.game_names ||= {};
  for (const e of exes) { S.cfg.games[e] = profile; S.cfg.game_names[e] = name; }
  sendCfg(); renderProf();
  toast(`${name} → ${profile}`);
}
function openAppChooser() {
  closeAppChooser();
  const profs = Object.keys(S.cfg.profiles);
  const profSel = h('select', { 'aria-label': 'Profil' }, profs.map(n => h('option', { value: n }, n)));
  profSel.value = S.edit !== S.cfg.active_profile && S.cfg.profiles[S.edit] ? S.edit : (profs.find(n => n !== S.cfg.active_profile) || profs[0]);
  const search = h('input', { type: 'text', class: 'ac-search', placeholder: 'Suchen: Name oder Programmdatei …', spellcheck: 'false', autocomplete: 'off' });
  let filter = 'all';
  const seg = h('div', { class: 'seg' }, ...[['all', 'Alle'], ['game', 'Spiele'], ['app', 'Apps'], ['recent', 'Gerade benutzt']].map(([k, t]) => {
    const b = h('button', { 'aria-pressed': String(k === filter) }, t);
    b.addEventListener('click', () => { filter = k; $$('button', seg).forEach(x => x.setAttribute('aria-pressed', String(x === b))); render(); });
    return b;
  }));
  const list = h('div', { class: 'ac-list' });
  const status = h('span', { class: 'ac-status' });
  const browse = h('button', { class: 'btn' }, icon('ext'), 'Durchsuchen …');
  const rescan = h('button', { class: 'btn ghost' }, icon('reset'), 'Neu einlesen');
  const close = h('button', { class: 'btn ghost' }, 'Schließen');
  const box = h('div', { class: 'modal app-modal' }, h('div', { class: 'ac' },
    h('div', { class: 'ac-head' }, h('h3', {}, 'App oder Spiel hinzufügen'),
      h('label', { class: 'ac-prof' }, h('span', {}, 'Profil'), profSel)),
    h('div', { class: 'ac-tools' }, h('div', { class: 'ac-sbox' }, icon('search'), search), seg),
    list,
    h('div', { class: 'ac-foot' }, status, h('div', { class: 'grow' }), rescan, browse, close)));
  document.body.append(box);
  const render = () => {
    const words = fold(search.value.trim()).split(/\s+/).filter(Boolean);
    let items = filter === 'recent'
      ? S.recent.map(e => ({ name: (S.cfg.game_names || {})[e] || (S.apps || []).find(a => a.exes.includes(e))?.name || e, exes: [e], kind: 'app', source: 'Gerade benutzt' }))
      : (S.apps || []).filter(a => filter === 'all' || a.kind === filter);
    items = items.filter(a => words.every(w => fold(a.name + ' ' + a.exes.join(' ') + ' ' + a.source).includes(w)));
    list.replaceChildren(...items.slice(0, 300).map(a => {
      const cur = S.cfg.games[a.exes[0]];
      const row = h('button', { class: 'ac-item' },
        appIcon(a.icon ? a : appOf(a.exes[0]) || a),
        h('span', { class: 'ac-txt' }, h('b', {}, a.name), h('small', { class: 'mono' }, a.exes.join(', '))),
        h('span', { class: 'tag' }, a.source),
        cur ? h('span', { class: 'tag acc' }, cur) : null);
      row.addEventListener('click', () => { assignApp(a.name, a.exes, profSel.value); render(); });
      return row;
    }));
    if (!items.length) list.append(h('div', { class: 'ac-empty' }, !S.apps ? 'Apps werden gesucht …' :
      'Nichts gefunden. Mit „Durchsuchen …“ kannst du jedes Programm direkt auswählen.'));
    status.textContent = S.appsScanning ? 'Suche nach Apps und Spielen läuft …' : `${(S.apps || []).length} Apps und Spiele gefunden`;
  };
  appModal = { box, render };
  search.addEventListener('input', render);
  search.addEventListener('keydown', e => { if (e.key === 'Escape') closeAppChooser(); });
  browse.addEventListener('click', async () => {
    const path = await api?.pick_exe?.(t('Programme (*.exe)'), t('Alle Dateien (*.*)'));
    if (!path) return;
    const exe = path.split(/[\\/]/).pop().toLowerCase();
    const known = (S.apps || []).find(a => a.exes.includes(exe));
    assignApp(known?.name || exe.replace(/\.exe$/, ''), [exe], profSel.value);
    render();
  });
  rescan.addEventListener('click', () => { S.appsScanning = true; send(['list_apps', true]); render(); });
  close.addEventListener('click', closeAppChooser);
  box.addEventListener('mousedown', e => { if (e.target === box) closeAppChooser(); });
  send(['list_apps', !(S.apps && S.apps.length)]);
  render();
  search.focus();
}
function closeAppChooser() {
  if (!appModal) return;
  appModal.box.remove(); appModal = null;
  if (pad.on) $('#app-add')?.focus();
}
$('#app-add').addEventListener('click', openAppChooser);

function renameProfile(old, nameEl) {
  const inp = h('input', { type: 'text', value: old, style: 'width:100%' });
  nameEl.replaceChildren(inp); inp.focus(); inp.select();
  const done = ok => {
    const n = inp.value.trim();
    if (ok && n && n !== old && !S.cfg.profiles[n]) {
      const entries = Object.entries(S.cfg.profiles).map(([k, v]) => [k === old ? n : k, v]);
      S.cfg.profiles = Object.fromEntries(entries);
      for (const g in S.cfg.games) if (S.cfg.games[g] === old) S.cfg.games[g] = n;
      if (S.cfg.active_profile === old) S.cfg.active_profile = n;
      if (S.edit === old) S.edit = n;
      sendCfg();
    }
    renderProf();
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
  inp.addEventListener('blur', () => done(true));
}
$('#prof-new').addEventListener('click', () => {
  const n = $('#prof-name').value.trim() || t('Profil') + ' ' + (Object.keys(S.cfg.profiles).length + 1);
  if (S.cfg.profiles[n]) return;
  S.cfg.profiles[n] = newProfile(TEMPLATES.find(x => x[0] === $('#prof-tpl').value)?.[3]);
  $('#prof-name').value = ''; $('#prof-tpl').value = ''; $('#tpl-note').textContent = ''; S.edit = n; sendCfg(); renderProf();
});
$('#prof-tpl').replaceChildren(...TEMPLATES.map(([v, label]) => h('option', { value: v }, label)));
let tplName = '';
$('#prof-tpl').addEventListener('change', e => {
  const [v, , note] = TEMPLATES.find(x => x[0] === e.target.value), name = $('#prof-name');
  $('#tpl-note').textContent = note;
  if (!name.value.trim() || name.value === tplName) name.value = tplName = v ? freeName(t(v)) : '';
});
const freeName = n => { let out = n, i = 2; while (S.cfg.profiles[out]) out = `${n} ${i++}`; return out; };

// A profile file can come from anybody. Keyboard keys in it would be pressed on this PC, so they are listed
// first and can be left out.
const profileKeys = p => [...new Set([...Object.values(p.mapping), ...Object.values(p.shift.mapping),
  ...Object.values(p.macros).flatMap(m => m.steps.flatMap(s => s.keys))].filter(t => t.startsWith('KEY:')))];
function withoutKeys(p) {
  const q = structuredClone(p);
  for (const map of [q.mapping, q.shift.mapping]) for (const s in map) if (map[s].startsWith('KEY:')) delete map[s];
  for (const m of Object.values(q.macros)) for (const s of m.steps) s.keys = s.keys.filter(k => !k.startsWith('KEY:'));
  return q;
}
$('#prof-load').addEventListener('click', async () => {
  const r = await api?.load_profile?.(t('PadRelay Profil'), t('Alle Dateien (*.*)'));
  if (!r) return;
  if (r.error) return toast('Das ist keine gültige Profildatei');
  openImport(r.name, r.profile);
});
function openImport(name, p) {
  const keys = profileKeys(p), nShift = Object.keys(p.shift.mapping).length, nMacro = Object.keys(p.macros).length;
  const take = q => { const n = freeName(name); S.cfg.profiles[n] = q; S.edit = n; sendCfg(); closeModal(); renderProf(); toast(`Profil „${n}“ hinzugefügt`); };
  openModal(h('div', { class: 'kc', role: 'dialog', 'aria-label': 'Profil übernehmen' },
    h('h3', {}, `Profil „${name}“ übernehmen?`),
    h('ul', { class: 'imp-list' }, h('li', {}, `Umbelegte Tasten: ${Object.keys(p.mapping).length}`),
      p.shift.key ? h('li', {}, `Belegungen auf Ebene 2: ${nShift}`) : null,
      p.turbo.length ? h('li', {}, `Tasten mit Turbo: ${p.turbo.length}`) : null,
      nMacro ? h('li', {}, `Makros: ${nMacro}`) : null,
      h('li', {}, 'Einstellungen für Sticks und Trigger')),
    keys.length ? h('div', { class: 'callout warn imp-warn' }, icon('warn'), h('p', {}, h('b', {}, 'Dieses Profil drückt Tasten auf deiner Tastatur.'), ' Übernimm sie nur, wenn du der Quelle vertraust: ',
      ...keys.slice(0, 12).flatMap((k, i) => [i ? ', ' : '', h('code', {}, keyCombo(k).map(vkName).join(' + '))]), keys.length > 12 ? ' …' : '')) : null,
    h('div', { class: 'kc-btns' }, h('button', { class: 'btn ghost', onclick: closeModal }, 'Abbrechen'),
      keys.length ? h('button', { class: 'btn', onclick: () => take(p) }, 'Mit Tastatur') : null,
      h('button', { class: 'btn primary', onclick: () => take(keys.length ? withoutKeys(p) : p) }, keys.length ? 'Ohne Tastatur übernehmen' : 'Übernehmen'))));
  $('.modal .btn.primary').focus();
}
$('#sw-auto').addEventListener('change', e => { S.cfg.auto_profile = e.target.checked; sendCfg(); });
$('#sw-desk').addEventListener('change', e => { S.cfg.desktop_mode = e.target.checked; sendCfg(); renderProf(); });
$('#sw-dsticks').addEventListener('change', e => { S.cfg.desktop_swap_sticks = e.target.checked; sendCfg(); renderProf(); });
$('#sw-dtrig').addEventListener('change', e => { S.cfg.desktop_swap_triggers = e.target.checked; sendCfg(); renderProf(); });
$('#r-dspeed').addEventListener('input', e => { S.cfg.desktop_speed = +e.target.value; $('#o-dspeed').textContent = (+e.target.value).toFixed(1) + '×';
  e.target.style.setProperty('--p', ((e.target.value - 0.3) / 2.7 * 100) + '%'); sendCfg(); });

// ---------------- devices page ----------------
const telCanvases = {};
function renderDev() {
  const box = $('#devlist');
  const err = $('#vigem-err');
  err.hidden = !S.meta.vigem_error; $('p', err).textContent = S.meta.vigem_error || '';
  $('#dev-pause span').textContent = S.meta.paused_all ? 'Fortsetzen' : 'Alle pausieren';
  $('#sw-wired').checked = S.cfg.pause_on_wired !== false;
  const hh = S.meta.hidhide || {};
  $('#sw-hide').checked = S.cfg.hide_original !== false;
  $('#sw-hide').disabled = !hh.installed;
  $('#hh-open').hidden = !hh.installed;
  $('#hh-dot').className = 'dot' + (hh.active ? ' on' : '');
  $('#hh-text').textContent = !hh.installed ? 'HidHide ist nicht installiert.' :
    hh.active ? 'Aktiv: Spiele sehen nur den virtuellen Controller.' :
    S.cfg.hide_original === false ? 'Aus: Spiele sehen beide Controller.' : 'Wartet auf den Controller.';
  $('#wired-state').textContent = (S.meta.wired || []).length ? `Erkannt: ${S.meta.wired.length} GameSir-Gerät per Kabel/Dongle.` : 'Kein GameSir per Kabel oder Dongle angeschlossen.';
  for (const k in telCanvases) delete telCanvases[k];
  const devs = S.devices;
  if (!devs.length) {
    box.replaceChildren(h('div', { class: 'empty-box' }, h('b', {}, 'Kein Bluetooth-Controller gefunden'),
      'Koppel den Controller in den Windows-Bluetooth-Einstellungen und schalte ihn ein.'));
    return;
  }
  const live = devs.filter(d => d.supported && d.connected);
  box.replaceChildren(...devs.map(d => {
    const dc = S.cfg.devices[d.key] || (S.cfg.devices[d.key] = {});
    if (!d.supported) {
      const native = /^(045E|054C|057E)/.test(d.vidpid);
      return h('div', { class: 'dev' }, h('div', { class: 'slotbadge' }, '–'),
        h('div', {}, h('div', { class: 'devhead' }, h('h3', {}, d.name), h('span', { class: 'tag' }, 'nicht unterstützt')),
          h('p', { class: 'devmeta' }, `${d.vidpid}`),
          h('p', { class: 'note' }, native ? 'Diesen Controller unterstützen Windows und Steam schon direkt.' : 'Für dieses Modell kennt die Bridge das Bluetooth-Format noch nicht.')));
    }
    const i = live.findIndex(x => x.key === d.key);
    const opt = (v, t) => h('option', { value: v }, t);
    const outSel = h('select', {}, opt('auto', 'Automatisch'), opt('x360', 'Xbox 360 (XInput)'), opt('ds4', 'DualShock 4'));
    outSel.value = d.output; outSel.addEventListener('change', () => { dc.output = outSel.value; sendCfg(); });
    // the G7 Pro has the Xbox layout: say so, so "Xbox" does not look like a wrong detection
    const devName = (d.product || d.name || 'Controller').replace(/^GameSir[- ]?/i, 'GameSir ');
    const layout = { xbox: 'Xbox-Layout', xbox_elite: 'Xbox-Elite-Layout', dualsense: 'PlayStation-Layout' }[d.detected_model] || 'Xbox-Layout';
    const modelSel = h('select', { title: 'Nur die Darstellung in der 3D-Ansicht. Erkennung und Ausgabe ändern sich dadurch nicht.' },
      opt('', `Automatisch: ${devName} (${layout})`),
      ...Object.entries(MODEL_NAME).map(([k, v]) => opt(k, v)));
    modelSel.value = dc.model || ''; modelSel.addEventListener('change', () => { if (modelSel.value) dc.model = modelSel.value; else delete dc.model; d.model = modelSel.value || d.detected_model; sendCfg(); });
    const label = h('input', { type: 'text', value: dc.label || '', placeholder: d.product || d.name });
    label.addEventListener('change', () => { const v = label.value.trim(); if (v) dc.label = v; else delete dc.label; sendCfg(); });
    const pause = h('input', { type: 'checkbox' }); pause.checked = !!dc.paused;
    pause.addEventListener('change', () => { dc.paused = pause.checked; sendCfg(); });
    const cv = h('canvas');
    telCanvases[d.key] = cv;
    const stateTag = !d.connected ? h('span', { class: 'tag' }, 'getrennt') : d.pause_reason ? h('span', { class: 'tag orange' }, d.pause_reason) :
      h('span', { class: 'tag acc' }, d.kind === 'ds4' ? 'DualShock 4 aktiv' : 'Xbox 360 aktiv');
    return h('div', { class: 'dev' },
      slotBadge(d, dc, i, live),
      h('div', {},
        h('div', { class: 'devhead' }, h('h3', {}, d.name), dc.player ? h('span', { class: 'tag player', style: `--pc:${dc.color || 'var(--acc)'}` }, (d.slot ? 'P' + d.slot + ' – ' : '') + dc.player) : null, stateTag,
          h('span', { style: 'margin-left:auto;display:flex;gap:6px' },
            h('button', { class: 'btn sm icon', title: 'Platz nach vorn', 'aria-label': 'Platz nach vorn', disabled: i <= 0, onclick: () => send(['move_slot', d.key, -1]) }, icon('up')),
            h('button', { class: 'btn sm icon', title: 'Platz nach hinten', 'aria-label': 'Platz nach hinten', disabled: i < 0 || i >= live.length - 1, onclick: () => send(['move_slot', d.key, 1]) }, icon('down')))),
        h('p', { class: 'devmeta mono' }, [d.mac, d.vidpid, 'Bluetooth'].filter(Boolean).join(' · ')),
        h('div', { class: 'devgrid' },
          h('label', { class: 'field' }, h('span', {}, 'Name'), label),
          h('label', { class: 'field' }, h('span', {}, 'Ausgabe'), outSel),
          h('label', { class: 'field' }, h('span', {}, '3D-Modell'), modelSel,
            h('small', { class: 'field-hint' }, 'Nur die Darstellung. Ein eigenes G7-Pro-Modell gibt es nicht, darum wird das Xbox-Modell mit gleicher Tastenanordnung gezeigt.'))),
        h('label', { class: 'switch', style: 'margin-top:10px' }, pause, h('span', { class: 't' }, h('b', {}, 'Diesen Controller pausieren'), h('span', {}, 'Der virtuelle Controller wird entfernt, bis du fortsetzt.'))),
        h('div', { class: 'metrics' },
          h('div', { class: 'metric' }, h('b', { 'data-tel': 'hz' }, '–'), h('span', {}, 'Meldungen pro Sekunde')),
          h('div', { class: 'metric' }, h('b', { 'data-tel': 'iv' }, '–'), h('span', {}, 'Ø Abstand')),
          h('div', { class: 'metric' }, h('b', { 'data-tel': 'jit' }, '–'), h('span', {}, 'Schwankung (Jitter)')),
          h('div', { class: 'metric', title: 'Halber Meldungsabstand + Jitter + Bluetooth-Funkintervall (~3,75 ms) + Verarbeitung in PadRelay (~1 ms). Eine Schätzung, keine Messung.' }, h('b', { 'data-tel': 'lat' }, '–'), h('span', {}, 'Geschätzte Verzögerung')),
          cv,
          h('div', { class: 'tel-legend' },
            h('span', {}, h('i', { style: 'background:var(--acc)' }), h('b', {}, 'Meldungen pro Sekunde'), ' – wie oft der Controller Daten schickt. Hoch und gleichmäßig ist gut.'),
            h('span', {}, h('i', { style: 'background:#fb923c' }), h('b', {}, 'Jitter'), ' – wie stark die Abstände schwanken. Niedrig ist gut.'),
            h('span', { class: 'dim' }, 'Verlauf der letzten 60 Sekunden, links alt, rechts jetzt.'))),
        h('p', { class: 'note', style: 'margin-top:10px;font-size:12.5px' }, 'Akkustand und Gyro: Der G7 Pro sendet beides über Bluetooth nicht (jede Meldung enthält nur Sticks, Tasten und Trigger). Dafür braucht es den Dongle oder das Kabel.')));
  }));
  paintTel();
}
// ---------------- player slot badge: name, colour, swap ----------------
const PLAYER_COLORS = ['#5aa9ff', '#4ade80', '#f472b6', '#fbbf24', '#a78bfa', '#fb923c', '#2dd4bf', '#f87171'];
let slotPop = null;
function closeSlotPop() { slotPop?.el.remove(); const b = slotPop?.badge; slotPop = null; if (pad.on) b?.focus(); }
function slotBadge(d, dc, i, live) {
  const on = !!d.kind;
  const badge = h('button', { class: 'slotbadge' + (on ? ' on' : '') + (dc.color ? ' custom' : ''), style: dc.color ? `--pc:${dc.color}` : '',
    title: 'Spielername, Farbe und Platz', 'aria-label': `Platz ${d.slot ? 'P' + d.slot : 'keiner'}: Name, Farbe und Platz ändern` },
    d.slot ? 'P' + d.slot : '–', h('small', {}, d.kind === 'ds4' ? 'DS4' : d.kind ? 'Xbox' : 'aus'));
  badge.addEventListener('click', e => { e.stopPropagation(); slotPop?.key === d.key ? closeSlotPop() : openSlotPop(badge, d, dc, i, live); });
  return h('div', { class: 'slotwrap' }, badge);
}
function openSlotPop(badge, d, dc, i, live) {
  closeSlotPop();
  const name = h('input', { type: 'text', value: dc.player || '', placeholder: 'Spielername', maxlength: '20', spellcheck: 'false' });
  const saveName = () => { const v = name.value.trim(); if (v) dc.player = v; else delete dc.player; sendCfg(); };
  name.addEventListener('change', saveName);
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { saveName(); closeSlotPop(); renderDev(); } if (e.key === 'Escape') closeSlotPop(); });
  const swatches = h('div', { class: 'swatches' },
    h('button', { class: 'swatch none' + (dc.color ? '' : ' sel'), title: 'Standardfarbe', 'aria-label': 'Standardfarbe',
      onclick: () => { delete dc.color; sendCfg(); closeSlotPop(); renderDev(); } }),
    ...PLAYER_COLORS.map(c => h('button', { class: 'swatch' + (dc.color === c ? ' sel' : ''), style: `--pc:${c}`, 'aria-label': 'Farbe ' + c,
      onclick: () => { dc.color = c; saveName(); closeSlotPop(); renderDev(); } })));
  const slots = h('div', { class: 'slotpick' }, ...(i < 0 ? [h('span', { class: 'muted' }, 'Erst verbinden, dann gibt es einen Platz.')] :
    live.map((x, j) => h('button', { class: 'btn sm' + (j === i ? ' primary' : ''), disabled: j === i,
      title: j === i ? 'Aktueller Platz' : `Mit ${x.name}${(S.cfg.devices[x.key] || {}).player ? ' (' + S.cfg.devices[x.key].player + ')' : ''} tauschen`,
      onclick: () => { saveName(); send(['set_slot', d.key, j]); closeSlotPop(); } }, 'P' + (j + 1)))));
  const el = h('div', { class: 'slotpop', role: 'dialog', 'aria-label': 'Spieler und Platz' },
    h('label', { class: 'field' }, h('span', {}, 'Spielername'), name),
    h('div', { class: 'field' }, h('span', {}, 'Farbe'), swatches),
    h('div', { class: 'field' }, h('span', {}, 'Platz (tauscht mit dem Controller dort)'), slots));
  badge.parentElement.append(el);
  slotPop = { el, badge, key: d.key };
  name.focus();
}
document.addEventListener('mousedown', e => { if (slotPop && !slotPop.el.contains(e.target) && !slotPop.badge.contains(e.target)) closeSlotPop(); });

function paintTel() {
  for (const [key, cv] of Object.entries(telCanvases)) {
    const t = S.tel[key];
    const card = cv.closest('.dev');
    if (!t || !card) continue;
    const set = (k, v) => { const e = $(`[data-tel="${k}"]`, card); if (e) e.innerHTML = v; };
    set('hz', `${t.hz}<small>Hz</small>`);
    set('iv', t.hz ? `${(1000 / t.hz).toFixed(1)}<small>ms</small>` : '–');
    set('jit', `${t.jitter.toFixed(1)}<small>ms</small>`);
    set('lat', t.hz ? `≈ ${(500 / t.hz + t.jitter + 3.75 + 1).toFixed(0)}<small>ms</small>` : '–');
    const [g, w, hh, dpr] = fitCanvas(cv);
    g.clearRect(0, 0, w, hh);
    const hist = t.history;
    if (hist.length < 2) continue;
    const maxHz = Math.max(130, ...hist.map(x => x[0]));
    const maxJ = Math.max(4, ...hist.map(x => x[1]));
    const line = (sel, max, color) => {
      g.strokeStyle = color; g.lineWidth = 1.5 * dpr; g.beginPath();
      hist.forEach((x, i) => { const px = w * i / 59, py = hh - 3 * dpr - (hh - 6 * dpr) * x[sel] / max; i ? g.lineTo(px, py) : g.moveTo(px, py); });
      g.stroke();
    };
    line(1, maxJ, '#fb923c');
    line(0, maxHz, ACC);
  }
}
$('#dev-auto').addEventListener('click', () => send(['auto_assign']));
$('#dev-pause').addEventListener('click', () => send(['pause_all', !S.meta.paused_all]));
$('#sw-wired').addEventListener('change', e => { S.cfg.pause_on_wired = e.target.checked; sendCfg(); });
$('#sw-hide').addEventListener('change', e => { S.cfg.hide_original = e.target.checked; sendCfg(); renderDev(); });
$('#hh-open').addEventListener('click', () => send(['hidhide_client']));

// ---------------- settings page ----------------
let pendingQuit = false;
// a path that may wrap only after a folder separator (never "config.jso" / "n")
function pathParts(p) {
  if (!p) return ['–'];
  const out = [];
  p.split(/(?<=[\\/])/).forEach((seg, i) => { if (i) out.push(h('wbr')); out.push(seg); });
  return out;
}
function renderSet() {
  $('#sw-autostart').checked = S.autostart;
  $('#sw-lite').checked = !!S.cfg.ui.lite;
  const ov = S.cfg.overlay;
  for (const e of $$('[data-ov]')) e.checked = ov[e.dataset.ov];
  $('#ov-more').classList.toggle('off', !ov.on);
  for (const e of $$('#ov-more input, #ov-more select, #ov-more button')) e.disabled = !ov.on;
  $('#ov-pos').value = ov.pos;
  $('#themes').replaceChildren(...THEMES.map(([k, label, c, b]) => h('button', { class: 'theme', 'aria-pressed': String(S.cfg.ui.theme === k), style: `--tc:${c};--tb:${b}`,
    onclick: () => { S.cfg.ui.theme = k; applyTheme(); sendCfg(); renderSet(); if (pad.on) $('#themes [aria-pressed="true"]').focus(); } }, h('i'), label)));
  const u = S.meta.update || {};
  $('#sw-upd').checked = S.cfg.check_updates;
  $('#upd-state').textContent = { checking: 'Suche läuft …', current: 'Du hast die neueste Version.', new: `Version ${u.version} ist da. Du hast ${S.version}.`,
    error: 'Die Suche hat nicht geklappt. Bist du online?' }[u.state] || 'Noch nicht gesucht.';
  $('#upd-check').disabled = u.state === 'checking';
  $('#upd-open').hidden = u.state !== 'new';
  $('#about').replaceChildren(
    h('dt', {}, 'Version'), h('dd', { class: 'mono' }, S.version + (mock ? ' (Vorschau ohne Dienst)' : '')),
    h('dt', {}, 'Einstellungen'), h('dd', { class: 'mono path', title: S.configPath || '' }, ...pathParts(S.configPath)),
    h('dt', {}, '3D-Ansicht'), h('dd', {}, scene3dFailed ? 'nicht verfügbar (2D wird genutzt)' : S.cfg.ui.lite ? 'aus (2D)' : 'an'));
}
$('#sw-autostart').addEventListener('change', e => send(['autostart', e.target.checked]));
$('#sw-lite').addEventListener('change', e => setLite(e.target.checked));
for (const e of $$('[data-ov]')) e.addEventListener('change', () => { S.cfg.overlay[e.dataset.ov] = e.checked; sendCfg(); renderSet(); });
$('#ov-pos').addEventListener('change', e => { S.cfg.overlay.pos = e.target.value; sendCfg(); });
$('#ov-test').addEventListener('click', () => setTimeout(() => send(['overlay_test']), 160));     // after a pending settings change
$('#sw-upd').addEventListener('change', e => { S.cfg.check_updates = e.target.checked; sendCfg(); if (e.target.checked) send(['check_update']); });
$('#upd-check').addEventListener('click', () => send(['check_update']));
$('#upd-open').addEventListener('click', () => send(['open_release']));
$('#upd-note').addEventListener('click', () => send(['open_release']));
$('#cap-settings').addEventListener('click', () => send(['capture_settings']));
$('#open-cfg').addEventListener('click', () => send(['open_config_folder']));
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) send(['action', b.dataset.act]); });
$('#quit-all').addEventListener('click', e => {
  const b = e.currentTarget;
  if (!pendingQuit) { pendingQuit = true; b.lastChild.textContent = 'Wirklich beenden?'; setTimeout(() => { pendingQuit = false; b.lastChild.textContent = 'Bridge beenden'; }, 3000); return; }
  send(['quit']);
});

// ---------------- toast ----------------
let toastT = 0;
function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1800); }

// ---------------- selection list with search (replaces the native dropdown) ----------------
// Opens on click, Enter/Space or A on the controller. Typing searches (letters or whole words, umlauts
// optional), arrows / D-pad move, Enter / A takes the highlighted entry, Esc / B closes without change.
const fold = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
let picker = null;
function openPicker(sel) {
  closePicker();
  const items = [];
  for (const node of sel.children) {
    if (node.tagName === 'OPTGROUP') {
      items.push({ group: node.label });
      for (const o of node.children) if (!o.disabled) items.push({ value: o.value, label: o.textContent, group: node.label });
    } else if (!node.disabled) items.push({ value: node.value, label: node.textContent });
  }
  const search = h('input', { class: 'pick-search', type: 'text', placeholder: 'Tippen zum Suchen …', spellcheck: 'false', autocomplete: 'off' });
  const list = h('div', { class: 'pick-list', role: 'listbox' });
  const box = h('div', { class: 'picker', role: 'dialog' }, h('div', { class: 'pick-head' }, icon('search'), search), list);
  document.body.append(box);
  picker = { sel, box, list, search, items, rows: [], idx: -1, opened: performance.now() };
  const render = () => {
    const q = fold(search.value.trim());
    const words = q.split(/\s+/).filter(Boolean);
    const hit = it => !words.length || words.every(w => fold(it.label + ' ' + (it.group || '')).includes(w));
    list.replaceChildren(); picker.rows = [];
    let lastGroup = null, best = -1, bestScore = -1;
    for (const it of items) {
      if (!it.value && it.value !== '') continue;
      if (!hit(it)) continue;
      if (it.group && it.group !== lastGroup) { list.append(h('div', { class: 'pick-group' }, it.group)); lastGroup = it.group; }
      const row = h('div', { class: 'pick-item' + (it.value === sel.value ? ' cur' : ''), role: 'option' }, it.label);
      const i = picker.rows.length;
      row.addEventListener('mousemove', () => mark(i));
      row.addEventListener('mousedown', e => { e.preventDefault(); choose(i); });
      list.append(row); picker.rows.push({ row, it });
      const lab = fold(it.label);
      const score = !q ? (it.value === sel.value ? 1 : 0) : lab === q ? 3 : lab.startsWith(q) ? 2 : 1;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (!picker.rows.length) list.append(h('div', { class: 'pick-empty' }, 'Nichts gefunden'));
    mark(best);
  };
  const mark = i => {
    picker.rows[picker.idx]?.row.classList.remove('on');
    picker.idx = i;
    const r = picker.rows[i]?.row;
    if (r) { r.classList.add('on'); r.scrollIntoView({ block: 'nearest' }); }
  };
  const choose = i => {
    const it = picker.rows[i]?.it;
    closePicker();
    if (!it) return;
    if (it.value !== sel.value || it.value === '__KEY__') { sel.value = it.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
  };
  picker.move = d => { if (picker.rows.length) mark((picker.idx + d + picker.rows.length) % picker.rows.length); };
  picker.choose = () => choose(picker.idx);
  search.addEventListener('input', render);
  search.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); picker.move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); picker.move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); picker.choose(); }
    else if (e.key === 'Escape') { e.preventDefault(); closePicker(); }
    else if (e.key === 'Tab') { e.preventDefault(); }
  });
  // place under (or above) the select, as wide as it
  const r = sel.getBoundingClientRect();
  const w = Math.max(r.width, 240), maxH = 340;
  const below = innerHeight - r.bottom - 12, above = r.top - 12;
  const up = below < 220 && above > below;
  box.style.left = Math.min(r.left, innerWidth - w - 8) + 'px';
  box.style.width = w + 'px';
  box.style.maxHeight = Math.min(maxH, up ? above : below) + 'px';
  if (up) box.style.bottom = (innerHeight - r.top + 4) + 'px'; else box.style.top = (r.bottom + 4) + 'px';
  render();
  search.focus();
}
function closePicker() {
  if (!picker) return;
  const { sel, box } = picker;
  picker = null;
  box.remove();
  if (pad.on) sel.focus(); else sel.blur();
}
document.addEventListener('mousedown', e => {
  const sel = e.target.closest?.('select');
  if (sel && !sel.disabled) { e.preventDefault(); if (picker?.sel === sel) closePicker(); else openPicker(sel); return; }
  if (picker && !picker.box.contains(e.target)) closePicker();
}, true);
document.addEventListener('keydown', e => {
  const sel = e.target.closest?.('select');
  if (sel && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'F4')) { e.preventDefault(); openPicker(sel); }
});
window.addEventListener('resize', closePicker);
document.addEventListener('scroll', e => { if (picker && !picker.box.contains(e.target)) closePicker(); }, true);

// ---------------- keyboard key / combination capture ----------------
// Waits for a key or a combination (e.g. Strg + Umschalt + S) and returns 'KEY:17+16+83', or null.
function captureKeys(forName) {
  return new Promise(resolve => {
    let held = new Set(), combo = [], done = false;
    const show = h('div', { class: 'kc-keys' }, h('span', { class: 'kc-wait' }, 'Warte auf Eingabe …'));
    const ok = h('button', { class: 'btn primary', disabled: '' }, 'Übernehmen');
    const cancel = h('button', { class: 'btn' }, 'Abbrechen');
    const dlg = h('div', { class: 'modal' }, h('div', { class: 'kc' },
      h('h3', {}, `Tastatur für „${forName}“`),
      h('p', {}, 'Drücke jetzt die Taste oder Kombination auf der Tastatur, zum Beispiel Strg + Umschalt + S. Sie wird gehalten, solange du die Controllertaste hältst.'),
      show,
      h('p', { class: 'kc-hint' }, 'Nochmal drücken ersetzt die Aufnahme.'),
      h('div', { class: 'kc-btns' }, cancel, ok)));
    document.body.append(dlg);
    const order = ks => [...MODS.filter(m => ks.includes(m)), ...ks.filter(k => !MODS.includes(k))];
    const paint = () => {
      if (!combo.length) return;
      show.replaceChildren(...order(combo).flatMap((k, i) => [i ? h('span', { class: 'kc-plus' }, '+') : null, h('kbd', {}, vkName(k))]).filter(Boolean));
      ok.disabled = held.size > 0;
    };
    const norm = k => (k === 92 ? 91 : k);
    const down = e => {
      if (done || e.target.closest?.('.kc-btns') && !held.size && (e.key === 'Enter' || e.key === ' ') && combo.length) return;
      e.preventDefault(); e.stopPropagation();
      const k = norm(e.keyCode);
      if (!k || k === 229) return;
      if (!held.size) combo = [];
      held.add(k);
      if (!combo.includes(k) && combo.length < 4) combo.push(k);
      paint();
    };
    const up = e => { if (done) return; e.preventDefault(); e.stopPropagation(); held.delete(norm(e.keyCode)); paint(); if (!held.size && combo.length) ok.focus(); };
    const finish = v => {
      if (done) return; done = true;
      document.removeEventListener('keydown', down, true); document.removeEventListener('keyup', up, true);
      dlg.remove(); keycap = null; resolve(v);
    };
    document.addEventListener('keydown', down, true); document.addEventListener('keyup', up, true);
    ok.addEventListener('click', () => finish('KEY:' + order(combo).join('+')));
    cancel.addEventListener('click', () => finish(null));
    dlg.addEventListener('mousedown', e => { if (e.target === dlg) finish(null); });
    keycap = { ok: () => combo.length && !held.size && ok.click(), cancel: () => finish(null) };
  });
}
let keycap = null;

// ---------------- gamepad navigation ----------------
// Off by default, so testing buttons never clicks anything in the app. Hold View + Menü to switch it on
// (and again to switch it off). It also ends on mouse use, when the window loses focus or after 60 s idle.
const NAV_HOLD_MS = 600, NAV_IDLE_MS = 60000;
const pad = { prev: new Set(), rep: {}, on: false, holdT0: 0, holdDone: false, lastInput: 0, edit: null, lb: null };
function setNavMode(on) {
  if (pad.on === on) return;
  pad.on = on; pad.lb = null;
  $('#navmode').classList.toggle('on', on);
  document.documentElement.classList.toggle('padnav', on);
  if (on) { pad.lastInput = performance.now(); ($('#nav [aria-current]') || focusables()[0])?.focus(); }
  else { endEdit(); closePicker(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); }
}
// a slider is only changed after A was pressed on it ("editing"); A or B ends that
function endEdit() { pad.edit?.classList.remove('editing'); pad.edit = null; }
function focusables() {
  const root = modal ? [modal.box] : appModal ? [appModal.box] : slotPop ? [slotPop.el] : [$('#nav'), $('#p-' + S.page)];
  return root.flatMap(r => $$('button, select, input, [data-nav]', r))
    .filter(e => !e.disabled && e.offsetParent !== null && !e.closest('[hidden]') && e.getClientRects().length);
}
function moveFocus(dir) {
  const els = focusables();
  const cur = document.activeElement;
  if (!els.includes(cur)) { ($('#nav [aria-current]') || els[0])?.focus(); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestScore = Infinity;
  for (const e of els) {
    if (e === cur) continue;
    const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    const main = { UP: -dy, DOWN: dy, LEFT: -dx, RIGHT: dx }[dir];
    if (main <= 4) continue;
    const cross = dir === 'UP' || dir === 'DOWN' ? Math.abs(dx) : Math.abs(dy);
    const score = main + cross * 2.2;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
}
function adjust(el, d) {
  if (el.type === 'range') {
    el.value = +el.value + d * +el.step; el.dispatchEvent(new Event('input', { bubbles: true })); return true;
  }
  return false;
}
function padFrame() {
  const dev = curDev();
  if (modal?.frame) { modal.frame(); pad.prev = new Set(dev?.raw.b || []); return; }     // recording a macro
  const focused = document.hasFocus() || window.__padTest;
  if ((mock && !window.__padTest) || !dev || !focused) {
    pad.prev = new Set(dev?.raw.b || []); pad.holdT0 = 0;
    if (pad.on && !focused) setNavMode(false);
    $('#navhold').classList.remove('on');
    return;
  }
  const r = dev.raw;
  const now = performance.now();
  const held = new Set(r.b);
  // toggle: View + Menü held together
  const combo = held.has('VIEW') && held.has('MENU');
  if (combo) {
    if (!pad.holdT0) { pad.holdT0 = now; pad.holdDone = false; }
    const k = Math.min(1, (now - pad.holdT0) / NAV_HOLD_MS);
    const hold = $('#navhold');
    hold.firstChild.textContent = pad.on ? 'Controller-Bedienung beenden …' : 'Controller-Bedienung …';
    hold.classList.toggle('on', !pad.holdDone);
    hold.lastElementChild.style.setProperty('--p', k * 100 + '%');
    if (k >= 1 && !pad.holdDone) { pad.holdDone = true; hold.classList.remove('on'); setNavMode(!pad.on); }
  } else {
    pad.holdT0 = 0;
    $('#navhold').classList.remove('on');
  }
  if (!pad.on || combo || pad.holdDone && (held.has('VIEW') || held.has('MENU'))) {
    if (!held.has('VIEW') && !held.has('MENU')) pad.holdDone = false;
    pad.prev = held; return;
  }
  if (r.ly > 0.6) held.add('UP'); if (r.ly < -0.6) held.add('DOWN');
  if (r.lx < -0.6) held.add('LEFT'); if (r.lx > 0.6) held.add('RIGHT');
  const fresh = [...held].filter(b => !pad.prev.has(b));
  if (held.size) pad.lastInput = now;
  // Live page: LB held + right stick turns the 3D model; a short tap on LB (no stick) still switches the page
  if (pad.lb) {
    if (held.has('LB')) { if (Math.hypot(r.rx, r.ry) > 0.3) pad.lb.used = true; }
    else {
      const tap = !pad.lb.used && S.page === 'live' && !picker && !keycap && !modal && !pad.edit;
      pad.lb = null;
      if (tap) { show(PAGES[(PAGES.indexOf(S.page) - 1 + PAGES.length) % PAGES.length]); $('#nav [aria-current]')?.focus(); }
    }
  }
  if (now - pad.lastInput > NAV_IDLE_MS) { setNavMode(false); pad.prev = held; return; }
  for (const d of ['UP', 'DOWN', 'LEFT', 'RIGHT']) {
    if (!held.has(d)) { delete pad.rep[d]; continue; }
    const st = pad.rep[d];
    let fire = false;
    if (!st) { pad.rep[d] = { t0: now, last: now }; fire = true; }
    else if (now - st.t0 > 380 && now - st.last > 110) { st.last = now; fire = true; }
    if (!fire) continue;
    if (picker) { if (d === 'UP' || d === 'DOWN') picker.move(d === 'DOWN' ? 1 : -1); continue; }
    if (keycap) continue;
    const el = document.activeElement;
    if (pad.edit && pad.edit !== el) endEdit();
    if (pad.edit) { if (d === 'LEFT' || d === 'RIGHT') adjust(pad.edit, d === 'RIGHT' ? 1 : -1); continue; }
    moveFocus(d);
  }
  for (const b of fresh) {
    const el = document.activeElement;
    if (keycap) { if (b === 'A') keycap.ok(); else if (b === 'B') keycap.cancel(); continue; }
    if (picker) { if (b === 'A') picker.choose(); else if (b === 'B') closePicker(); continue; }
    if (modal && b === 'B' && !pad.edit) { closeModal(); continue; }
    if (appModal && b === 'B' && !pad.edit) { closeAppChooser(); continue; }
    if (slotPop && b === 'B' && !pad.edit) { closeSlotPop(); continue; }
    if (b === 'A') {
      if (pad.edit) endEdit();
      else if (!el || el === document.body) moveFocus('DOWN');
      else if (el.tagName === 'SELECT') openPicker(el);
      else if (el.type === 'range') { pad.edit = el; el.classList.add('editing'); }
      else el.click();
    } else if (b === 'B') {
      if (pad.edit) endEdit();
      else if (el && $('#main').contains(el)) $('#nav [aria-current]')?.focus();
      else setNavMode(false);
    } else if (picker || keycap || modal || pad.edit) {
      // no page switching while something is open
    } else if (b === 'LB' && S.page === 'live') {
      pad.lb = { used: false };            // decided on release: tap = page, hold + right stick = turn model
    } else if (b === 'LB' || b === 'RB') {
      const i = PAGES.indexOf(S.page);
      show(PAGES[(i + (b === 'RB' ? 1 : -1) + PAGES.length) % PAGES.length]);
      $('#nav [aria-current]')?.focus();
    }
  }
  pad.prev = held;
}
document.addEventListener('mousedown', () => setNavMode(false));
// WebView2 turns the (virtual) Xbox pad into key presses (A = activate the focused element). The app reads
// the controller itself, so outside the pad navigation mode those keys must not click anything here:
// e.g. A pressed to try it out would otherwise "click" the view button that was last clicked with the mouse.
const GAMEPAD_KEYS = k => k >= 195 && k <= 218;    // VK_GAMEPAD_A .. VK_GAMEPAD_RIGHT_THUMBSTICK_LEFT
for (const t of ['keydown', 'keyup', 'keypress'])
  window.addEventListener(t, e => { if (GAMEPAD_KEYS(e.keyCode) || /^Gamepad/.test(e.key || '')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
// buttons clicked with the mouse do not keep the focus (a controller press must never re-trigger them)
document.addEventListener('click', e => { if (e.detail > 0 && !pad.on) e.target.closest?.('button')?.blur(); }, true);
window.addEventListener('blur', () => setNavMode(false));

// ---------------- message handling ----------------
function onHello(hello) {
  S.cfg = hello.cfg; S.autostart = hello.autostart; S.version = hello.version; S.fg = hello.fg || S.fg;
  S.recent = hello.recent || []; S.apps = null; send(['list_apps', false]); S.meta = hello.meta || {}; S.configPath = hello.config_path || '';
  S.edit = S.fg.profile || S.cfg.active_profile;
  applyLang(); applyTheme();
  $('#ver').textContent = 'v' + S.version + ' · Bluetooth → Xbox';
  $('#t-auto').setAttribute('aria-pressed', S.cfg.ui.auto_focus !== false);
  show('live');
}
// the "open this app" button was pressed while the window is in front
async function closeByButton() {
  if (modal?.frame) return;              // recording a macro: the press belongs to the recording
  if (cfgTimer) { clearTimeout(cfgTimer); await send(['cfg', S.cfg]); }      // a change made just now must not get lost
  api?.close?.();
}
function onEvent(ev) {
  const [kind, a, b] = ev;
  if (kind === 'cfg') { S.cfg = a; applyLang(); applyTheme(); if (!S.cfg.profiles[S.edit]) S.edit = S.cfg.active_profile; rerender(); }
  else if (kind === 'fg') { const changed = a.profile !== S.fg.profile; S.fg = a; S.recent = b || S.recent; if (S.page === 'prof') renderProf(); if (changed && (S.page === 'map' || S.page === 'tune')) fillProfSel(); }
  else if (kind === 'meta') { S.meta = a; if (S.page === 'dev') renderDev(); if (S.page === 'set') renderSet(); }
  else if (kind === 'autostart') { S.autostart = a; if (S.page === 'set') renderSet(); }
  else if (kind === 'paused_all') { S.meta.paused_all = a; if (S.page === 'dev') renderDev(); }
  else if (kind === 'apps') { S.apps = a; S.appsScanning = !!b; appModal?.render(); if (S.page === 'prof') renderProf(); }
  else if (kind === 'toast') toast(a);
  else if (kind === 'toggle_close') closeByButton();
  else if (kind === 'gone') $('#gone').classList.add('on');
}
function applyLang() {
  const l = S.cfg?.ui?.lang;
  if ((l === 'de' || l === 'en') && l !== getLang()) setLang(l);
  const sel = $('#sel-lang');
  if (sel) sel.value = getLang();
}
$('#sel-lang').addEventListener('change', e => { S.cfg.ui.lang = e.target.value; setLang(e.target.value); sendCfg(); renderSet(); });
function rerender() { if (S.page === 'map') renderMap(); if (S.page === 'tune') renderTune(); if (S.page === 'test') renderTest(); if (S.page === 'prof') renderProf(); if (S.page === 'dev') renderDev(); if (S.page === 'set') renderSet(); }

let devSig = '';
async function tick() {
  let delay = 16;
  try {
    const r = await api.poll();
    for (const ev of r.events) onEvent(ev);
    if (r.latest.state) {
      S.devices = r.latest.state;
      const sig = JSON.stringify(S.devices.map(d => [d.key, d.connected, d.slot, d.kind, d.pause_reason, d.name, d.output, d.paused]));
      if (sig !== devSig) { devSig = sig; if (S.page === 'dev') renderDev(); }
    }
    if (r.latest.telemetry) { S.tel = r.latest.telemetry; if (S.page === 'dev') paintTel(); }
    renderSide();
    frameLive(); frameMap(); frameTune(); frameTest(); padFrame();
  } catch (e) { console.error(e); }
  if (document.hidden) { delay = 500; if (scene) scene.paused = true; }
  else { if (scene) { scene.paused = false; scene.idle = !document.hasFocus(); } if (!document.hasFocus()) delay = 60; }
  setTimeout(tick, delay);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && scene) { scene.paused = false; scene.invalidate(); } });

// ---------------- start ----------------
async function start() {
  if (window.pywebview?.api) api = window.pywebview.api;
  else api = makeMock();
  const hello = await api.init();
  onHello(hello);
  tick();
}
let started = false;
const go = () => { if (!started) { started = true; start(); } };
window.addEventListener('pywebviewready', go);
setTimeout(() => { if (!window.pywebview) go(); }, 700);

// Preview without the service (opened in a normal browser): animated demo data.
function makeMock() {
  mock = true;
  const cfg = { version: 2, profiles: { Standard: newProfile(), Shooter: { ...newProfile(TEMPLATES[1][3]), mapping: { RB: 'RT', SHARE2: 'ACT_RECORD_THAT', Y: 'MACRO:m1' },
      shift: { key: 'LS', mapping: { A: 'KEY:17+83', UP: 'ACT_NEXT_PROFILE' } }, turbo: ['X'],
      macros: { m1: { name: 'Combo', steps: [{ keys: ['DOWN'], hold: 60, wait: 0 }, { keys: ['DOWN', 'RIGHT'], hold: 60, wait: 0 }, { keys: ['X'], hold: 80, wait: 0 }] } } } },
    overlay: { on: true, pos: 'top', profile: true, controller: true, status: true }, check_updates: false,
    active_profile: 'Standard', games: { 'zenlesszonezero.exe': 'Shooter' }, auto_profile: true, desktop_mode: false,
    desktop_speed: 1, pause_on_wired: true, slots: [], devices: {}, ui: { lite: false, theme: 'graphit', lang: window.__lang || '' } };
  const hist = [];
  return {
    init: async () => ({ cfg, autostart: false, version: '0.6.1', fg: { exe: 'explorer.exe', profile: 'Standard', desktop: false, by_game: false },
      recent: ['zenlesszonezero.exe', 'steam.exe', 'firefox.exe'], meta: { wired: [], paused_all: false, vigem_error: '', hidhide: { installed: true, active: true } }, config_path: '%APPDATA%\\PadRelay\\config.json' }),
    poll: async () => {
      const t = performance.now() / 1000;
      const b = window.__fakeButtons ? [...window.__fakeButtons] : [];
      if (!window.__fakeButtons && Math.sin(t * 1.3) > 0.7) b.push('A');
      if (!window.__fakeButtons && Math.sin(t * 0.9 + 2) > 0.8) b.push('RB');
      const lx = Math.cos(t) * 0.8, ly = Math.sin(t * 1.4) * 0.6;
      const fx = window.__fakeButtons;
      const raw = { b, lx: fx ? (window.__lx || 0) : lx, ly: fx ? (window.__ly || 0) : ly, rx: fx ? (window.__rx || 0) : Math.sin(t * 0.7) * 0.4, ry: fx ? (window.__ry || 0) : 0.1, lt: window.__lt || 0, rt: fx ? (window.__rt || 0) : Math.max(0, Math.sin(t)) * 255 };
      const m = mappingOf(cfg.profiles.Standard);
      const out = { targets: b.map(x => m[x]), lt: 0, rt: raw.rt, lx: raw.lx, ly: raw.ly, rx: raw.rx, ry: raw.ry };
      if (hist.length < 60 && Math.random() < 0.05) hist.push([118 + Math.round(Math.random() * 6), 1 + Math.random()]);
      return { events: [], latest: {
        state: [{ key: 'a1b2c3d4e5f6', name: 'GameSir G7 Pro', product: 'GameSir-G7 Pro', mac: 'A1:B2:C3:D4:E5:F6', vidpid: '3537:1022',
          supported: true, connected: true, model: window.__model || 'xbox', detected_model: 'xbox', slot: 1, kind: 'x360', output: 'auto',
          paused: false, pause_reason: '', error: '', raw, out }],
        telemetry: { a1b2c3d4e5f6: { hz: 121, jitter: 1.4, history: hist } } } };
    },
    send: async m => {
      console.log('send', m);
      if (m[0] === 'list_apps') setTimeout(() => onEvent(['apps', window.__mockApps || [
        { name: 'Zenless Zone Zero', exes: ['zenlesszonezero.exe'], kind: 'game', source: 'Epic', path: '' },
        { name: 'Counter-Strike 2', exes: ['cs2.exe'], kind: 'game', source: 'Steam', path: '' },
        { name: 'Stardew Valley', exes: ['stardew valley.exe'], kind: 'game', source: 'Xbox', path: '' },
        { name: 'Grand Theft Auto V', exes: ['playgtav.exe', 'gta5.exe'], kind: 'game', source: 'Epic', path: '' },
        { name: 'Discord', exes: ['discord.exe'], kind: 'app', source: 'Startmenü', path: '' },
        { name: 'Mozilla Firefox', exes: ['firefox.exe'], kind: 'app', source: 'Installiert', path: '' },
      ], false]), 300);
    },
    save_profile: async n => n + '.padrelay',
    load_profile: async () => window.__import || { name: 'Shooter', profile: structuredClone(cfg.profiles.Shooter) },
    pick_exe: async () => 'C:\\Games\\Test\\TestGame.exe',
    close: () => {},
  };
}
