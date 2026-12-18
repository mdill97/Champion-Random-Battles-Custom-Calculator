// Champions Randbats Calc: the panel.
// Runs in the extension's own isolated world. Receives battle snapshots from bridge.js,
// asks engine.js for the numbers, and draws a floating panel on the Showdown page.
(function () {
'use strict';
if (window.__crcPanelLoaded) return;
window.__crcPanelLoaded = true;

const SETS_URL = 'https://raw.githubusercontent.com/pkmn/randbats/main/data/gen9championsrandombattle.json';
const CHECK_MS = 15 * 60 * 1000;          // look at GitHub at most this often (its own cache is 5 minutes)
const TYPE_COLORS = {Normal: '#84897a', Fire: '#d9601f', Water: '#3879c9', Electric: '#a98300', Grass: '#3f8f33', Ice: '#2c96a3', Fighting: '#b0412e', Poison: '#8d4aa8', Ground: '#a07a2c', Flying: '#5f76c8', Psychic: '#d1437a', Bug: '#6f8a14', Rock: '#8a7636', Ghost: '#5f4c96', Dragon: '#5546cf', Dark: '#54463c', Steel: '#5f7686', Fairy: '#c357a6'};

const CSS = `
:host{all:initial}
.panel{--ui:"CRC Space Grotesk",system-ui,"Segoe UI",Roboto,sans-serif;--num:"CRC Space Grotesk",ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums;--bg:#fff;--ink:#151a23;--muted:#5b6473;--line:#d5d8d1;--accent:#93690a;--soft:#f3e7c4;--track:#e4e6e0;--good:#2f9e5b;--mid:#d39a12;--low:#d14b3c;
  font:400 13px/1.4 var(--ui);color:var(--ink);background:var(--bg);border:1px solid var(--line);border-top:3px solid var(--accent);border-radius:6px;
  position:relative;width:var(--w,360px);height:var(--h,auto);max-height:var(--mh,82vh);display:flex;flex-direction:column;box-shadow:0 6px 24px rgba(0,0,0,.28)}
.panel.dark{color-scheme:dark;--bg:#171c26;--ink:#e9ecf1;--muted:#98a2b3;--line:#2b3242;--accent:#e2b23c;--soft:#3a2f12;--track:#252c3a;--good:#41b872;--mid:#e4b03a;--low:#e8695b}
*{box-sizing:border-box}
header{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 10px;cursor:move;user-select:none;border-bottom:1px solid var(--line)}
.title{font-weight:700;letter-spacing:.04em;text-transform:uppercase;font-size:12px}
.turn{color:var(--muted);font-size:12px;flex:1}
.ver{color:var(--muted);font:400 10px var(--num)}
button{font:inherit;color:inherit;cursor:pointer}
.icon{border:1px solid var(--line);background:transparent;border-radius:4px;width:24px;height:22px;line-height:1;padding:0}
.icon:hover{border-color:var(--ink)}
.body{padding:8px 10px 10px;overflow-y:auto;scrollbar-width:thin;display:flex;flex-direction:column;gap:8px;flex:1;min-height:0;container-type:inline-size}
.panel.collapsed .body,.panel.collapsed .rz{display:none}
.panel.collapsed{width:auto;height:auto}
.rz{position:absolute;z-index:2;touch-action:none}
.rz.n,.rz.s{left:10px;right:10px;height:7px;cursor:ns-resize}.rz.n{top:-4px}.rz.s{bottom:-4px}
.rz.e,.rz.w{top:10px;bottom:10px;width:7px;cursor:ew-resize}.rz.e{right:-4px}.rz.w{left:-4px}
.rz.nw,.rz.ne,.rz.sw,.rz.se{width:14px;height:14px}
.rz.nw{left:-4px;top:-4px;cursor:nwse-resize}.rz.se{right:-4px;bottom:-4px;cursor:nwse-resize}
.rz.ne{right:-4px;top:-4px;cursor:nesw-resize}.rz.sw{left:-4px;bottom:-4px;cursor:nesw-resize}
.rz.se::after{content:"";position:absolute;right:6px;bottom:6px;width:7px;height:7px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);opacity:.7}
.fl{font-size:11px;color:var(--muted);display:flex;align-items:center;gap:4px}
.fl.manual select,.tog.manual{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.adj{display:flex;flex-direction:column;gap:5px;font-size:11px}
/* Status colours: the box and each choice in its list are tinted, with the name still written out. */
[data-st="brn"]{--st:#e8693a}[data-st="par"]{--st:#e4b03a}[data-st="psn"]{--st:#a55fd0}[data-st="tox"]{--st:#8e44c2}[data-st="slp"]{--st:#8b93a3}[data-st="frz"]{--st:#4aa8e8}
select.st:not([data-st="ok"]){background:color-mix(in srgb,var(--st) 42%,var(--bg));border-color:var(--st);font-weight:600}
select.st option{background:var(--bg);color:var(--ink);font-weight:400}
.fx{border:1px solid var(--line);border-radius:3px;padding:0 6px;font-size:10.5px;font-weight:600;line-height:1.7;color:var(--muted);white-space:nowrap}
.fx.c{--st:#2fb5a8}.fx.a{--st:#ef6fa8}
.fx.c,.fx.a{border-color:var(--st);background:color-mix(in srgb,var(--st) 42%,var(--bg));color:var(--ink)}
select.st option:not([data-st="ok"]){background:color-mix(in srgb,var(--st) 42%,var(--bg));font-weight:600}
.adj summary{cursor:pointer;color:var(--muted);font-size:11px;list-style:none}
.adj summary::-webkit-details-marker{display:none}
.adj summary::before{content:"\\25B8  "}
.adj[open] summary::before{content:"\\25BE  "}
.sg{width:100%;table-layout:fixed;border-collapse:collapse;font:500 11px var(--num);text-align:center;font-variant-numeric:tabular-nums}
.sg col.lab{width:36px}
.sg th,.sg td{padding:1px 0;font-weight:500;white-space:nowrap}
.sg thead th{color:var(--muted);font-size:10px;letter-spacing:.04em;text-transform:uppercase}
.sg th[scope="row"]{text-align:left;color:var(--muted);font-size:10px;letter-spacing:.04em;text-transform:uppercase}
.sg .sp td{color:var(--muted)}
.sg .sp td.off{color:var(--accent)}
.sg .val td{color:var(--ink);font-weight:600;font-size:12px}
.sg .val td.pos{color:var(--good)}
.sg .val td.neg{color:var(--low)}
.stage{display:flex;align-items:center;justify-content:center;max-width:44px;margin:0 auto}
.stage output{flex:0 0 auto;min-width:16px;text-align:center}
.stage output.pos{color:var(--good)}.stage output.neg{color:var(--low)}
.stage.manual output{outline:1px solid var(--accent);border-radius:2px}
.stage button{flex:1 1 0;min-width:0;height:18px;border:0;background:transparent;color:var(--muted);border-radius:3px;line-height:1;padding:0;font:inherit;cursor:pointer}
.stage button:hover{background:var(--track);color:var(--ink)}
.stage button:focus-visible{outline:1px solid var(--accent)}
.adj input[type="number"]{font:inherit;font-size:12px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:3px;padding:1px 4px;width:54px}
.fl.manual input{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.teams,.cols{display:flex;flex-direction:column;gap:8px}
.cols section,.cols .top,.cols .mvs{display:flex;flex-direction:column;gap:8px;min-width:0}
.cols section h2{border-top:0;padding-top:0}
/* Weather, terrain and screens sit in one band between the stats and the moves. */
.fieldband{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;justify-items:center;align-items:start;padding:8px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.fb{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}
.fb .cap{font:700 10px/1.3 var(--ui);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.fb .tog{min-width:92px;text-align:center;padding:1px 6px}
.fb select{max-width:128px}
.fb.w{order:1}.fb.t{order:2}.fb.y{order:3}.fb.o{order:4}
@container (min-width:620px){
  .teams{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 20px;align-items:start}
  /* Two columns that share three rows: headings and stats, the field band, then the moves. */
  .cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:auto auto auto;gap:8px 20px;align-items:start}
  .cols section{display:grid;grid-template-rows:subgrid;grid-row:1 / span 3;row-gap:8px}
  .cols section.side-you{grid-column:1}.cols section.side-opp{grid-column:2}
  .cols section .top{grid-row:1}.cols section .mvs{grid-row:3}
  /* The two columns span the band's row too, so the band has to sit above them to stay clickable. */
  /* Weather and terrain stay in the middle; each side's screens are centred in the space left on that side. */
  .fieldband{grid-column:1 / -1;grid-row:2;grid-template-columns:minmax(0,1fr) max-content max-content minmax(0,1fr);gap:0 24px;position:relative;z-index:1}
  .fb.y{order:1}.fb.w{order:2}.fb.t{order:3}.fb.o{order:4}
}
.speed{font:500 12px var(--num);background:var(--soft);border-left:3px solid var(--accent);padding:4px 8px;border-radius:2px}
.speed .warn{display:block;color:var(--low);font-weight:600}
h2{font:700 12px/1.2 var(--ui);letter-spacing:.06em;text-transform:uppercase;margin:4px 0 0;padding-top:8px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;align-items:center;gap:3px 6px}
h2 .sp{flex:1}
h2 .tog{text-transform:none;letter-spacing:0;font-weight:400}
.tag{font:600 10px/1 var(--ui);letter-spacing:.05em;text-transform:uppercase;background:var(--soft);color:var(--accent);padding:2px 5px;border-radius:2px}
.team{display:flex;align-items:center;gap:2px}
.team .lab{font-size:11px;color:var(--muted);width:32px;flex:none}
.mon{position:relative;width:46px;height:40px;padding:1px 0 0;border:1px solid transparent;border-radius:5px;background:transparent;display:flex;flex-direction:column;align-items:center;gap:1px;flex:none}
.mon:hover:not(:disabled){border-color:var(--muted)}
.mon[aria-pressed="true"]{border-color:var(--accent);background:var(--soft)}
.mon .ic{width:40px;height:30px;display:block;background-repeat:no-repeat}
.mon .nm{font-size:9px;line-height:30px;height:30px;max-width:44px;overflow:hidden;white-space:nowrap}
.mon .bar{width:34px;height:3px;background:var(--track);border-radius:2px;overflow:hidden;display:block}
.mon .bar i{display:block;height:100%}
/* The dot: white for the Pokemon on the field, the status colour for one with a status (on the field
   or on the bench), and the status colour with a white ring for both at once. White, not gold,
   because gold is too close to the yellow used for paralysis. */
.mon.on::after{content:"";position:absolute;top:2px;right:2px;width:6px;height:6px;border-radius:50%;background:var(--ink)}
.mon[data-st]::after{content:"";position:absolute;top:2px;right:2px;width:7px;height:7px;border-radius:50%;background:var(--st)}
.mon.on[data-st]::after{box-shadow:0 0 0 1.5px var(--bg),0 0 0 3px var(--ink)}
.mon.ko .ic,.mon.ko .nm{opacity:.35;filter:grayscale(1)}
.mon.unseen{border:1px dashed var(--line);color:var(--muted);font-size:14px;justify-content:center;padding:0}
h2 small{font-weight:400;color:var(--muted);text-transform:none;letter-spacing:0}
.meta{color:var(--muted);font-size:12px}
.meta b{color:var(--ink);font-weight:500}
.chips{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.chips .lab{font-size:11px;color:var(--muted);margin-right:2px}
.tog{border:1px solid var(--line);background:transparent;border-radius:999px;padding:1px 8px;font-size:11.5px}
.tog:hover{border-color:var(--muted)}
.tog[aria-pressed="true"]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
select{font:inherit;font-size:12px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:3px;padding:1px 4px;max-width:150px}
.mv{border-bottom:1px solid var(--line)}
.mv summary{list-style:none;cursor:pointer;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;padding:5px 0;align-items:center}
.mv summary::-webkit-details-marker{display:none}
.mv-l{display:flex;flex-wrap:wrap;align-items:center;gap:3px 5px;min-width:0}
.mv-name{font-weight:600}
.dot{width:7px;height:7px;border-radius:50%;background:var(--accent);display:inline-block}
.type{background:var(--t,#777);color:#fff;font:700 10px/1 var(--ui);letter-spacing:.05em;text-transform:uppercase;padding:2px 4px;border-radius:2px}
.cat{font:400 11px var(--num);color:var(--muted)}
.pp{font:400 11px var(--num);color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}
.pp.out{color:var(--low);font-weight:600}
.pct{font:600 13px var(--num);font-variant-numeric:tabular-nums;white-space:nowrap}
.hp{position:relative;height:7px;background:var(--track);border-radius:2px;overflow:hidden;grid-column:1/-1}
.hp i{position:absolute;top:0;bottom:0;left:0}
.hp .hit{background:color-mix(in srgb,var(--c) 22%,var(--track))}
.hp .roll{background:repeating-linear-gradient(135deg,var(--c) 0 3px,color-mix(in srgb,var(--c) 35%,var(--track)) 3px 6px)}
.hp .rem{background:var(--c)}
.ko{font:400 11px var(--num);color:var(--muted);grid-column:1/-1}
.ko.ohko{color:var(--low);font-weight:600}.ko.maybe{color:var(--mid);font-weight:600}
.more{font:400 11px/1.45 var(--num);color:var(--muted);padding:0 0 6px;overflow-wrap:anywhere}
.note{color:var(--muted);font-size:12px;margin:0}
.note b{color:var(--ink);font-weight:500}
.foot{color:var(--muted);font-size:11px;border-top:1px solid var(--line);padding-top:6px;display:flex;flex-direction:column;gap:3px}
.foot b{color:var(--ink);font-weight:500}
.foot .warn{color:var(--low)}
.foot .link{border:0;background:none;padding:0;color:var(--accent);text-decoration:underline;font-size:11px}
:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
`;

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const store = {
  get(key) {
    return new Promise(resolve => {
      try { chrome.storage.local.get(key, v => resolve(v ? v[key] : undefined)); } catch (e) { resolve(undefined); }
    });
  },
  set(key, value) { try { chrome.storage.local.set({[key]: value}); } catch (e) { /* storage unavailable */ } }
};

// Shown in the header so it is obvious which version is actually running on the page.
const VERSION = (() => { try { return chrome.runtime.getManifest().version; } catch (e) { return ''; } })();
let host, shadow, panel, body, turnEl;
let snap = null, ready = false;
// Where the sets came from and how the last look at GitHub went.
const sync = {source: 'built-in copy', rows: null, hash: '', changedAt: 0, checkedAt: 0, ok: true, busy: false, lastDiff: null};
const overrides = {};          // opponent key -> {set, role, item, ability}
const openRows = new Set();
const pick = {you: null, opp: null};      // team member being viewed instead of the active one
const crit = {you: false, opp: false};
const lastActive = {you: '', opp: ''};
let lastRoom = '';
const formes = {};                        // key -> 'mega' | 'base' for a Pokemon that can still Mega Evolve
// Stat stages, HP percent and status changed by hand, per Pokemon. editRef remembers the real value
// at the moment of the change; when the battle's value moves, your change is dropped.
const edits = {}, editRef = {};
const adjOpen = {you: true, opp: true};
const STAT_LABELS = {hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe'};
const STATUS_OPTIONS = [['', 'Healthy'], ['brn', 'Burned'], ['par', 'Paralyzed'], ['psn', 'Poisoned'], ['tox', 'Badly poisoned'], ['slp', 'Asleep'], ['frz', 'Frozen']];
function dropStaleEdits(key, real) {
  const e = edits[key], ref = editRef[key];
  if (!e || !ref) return false;
  let changed = false;
  Object.keys(e.boosts || {}).forEach(b => { if (real.boosts[b] !== ref.boosts[b]) { delete e.boosts[b]; changed = true; } });
  if (e.hp !== undefined && real.hpPct !== ref.hp) { delete e.hp; changed = true; }
  if (e.status !== undefined && real.status !== ref.status) { delete e.status; changed = true; }
  return changed;
}
function editFor(key, real) {
  edits[key] = edits[key] || {boosts: {}};
  editRef[key] = editRef[key] || {boosts: {}};
  return edits[key];
}
// Field settings changed by hand. undefined / missing = follow the battle. fieldRef remembers what the
// battle said when you changed something, so the setting is dropped once the real thing changes.
const fieldOv = {weather: undefined, terrain: undefined, you: {}, opp: {}};
const fieldRef = {weather: '', terrain: '', you: {}, opp: {}};
const WEATHERS = ['Sun', 'Rain', 'Sand', 'Snow'], TERRAINS = ['Electric', 'Grassy', 'Psychic', 'Misty'];
const SCREEN_NAMES = {reflect: 'Reflect', lightscreen: 'Light Screen', auroraveil: 'Aurora Veil'};
function realTerrain() { return ((snap && snap.pseudoWeather) || []).filter(n => /terrain/i.test(n)).join(','); }
function realScreen(side, key) { return !!(((snap && snap[side] && snap[side].conditions) || {})[key]); }
function resetField() { fieldOv.weather = fieldOv.terrain = undefined; fieldOv.you = {}; fieldOv.opp = {}; }
function syncField() {
  if (fieldOv.weather !== undefined && (snap.weather || '') !== fieldRef.weather) fieldOv.weather = undefined;
  if (fieldOv.terrain !== undefined && realTerrain() !== fieldRef.terrain) fieldOv.terrain = undefined;
  ['you', 'opp'].forEach(side => Object.keys(fieldOv[side]).forEach(k => { if (realScreen(side, k) !== fieldRef[side][k]) delete fieldOv[side][k]; }));
}

function build() {
  host = document.createElement('div');
  host.id = 'crc-host';
  host.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483000;display:none';
  shadow = host.attachShadow({mode: 'open'});
  shadow.innerHTML = '<style>' + CSS + '</style><div class="panel"><header><span class="title">Champ Rands Calc</span><span class="ver">' + (VERSION ? 'v' + esc(VERSION) : '') + '</span><span class="turn"></span>' +
    '<button class="icon" type="button" data-act="size" aria-label="Switch between the small and large panel size" title="Small / large size">⤢</button>' +
    '<button class="icon" type="button" data-act="collapse" aria-label="Collapse or expand the panel" title="Collapse">–</button></header><div class="body"></div>' +
    ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'].map(d => '<div class="rz ' + d + '" data-dir="' + d + '"></div>').join('') + '</div>';
  panel = shadow.querySelector('.panel'); body = shadow.querySelector('.body'); turnEl = shadow.querySelector('.turn');
  (document.body || document.documentElement).appendChild(host);

  shadow.addEventListener('click', onClick);
  shadow.addEventListener('change', onChange);
  shadow.addEventListener('toggle', ev => {
    const d = ev.target;
    if (d.classList && d.classList.contains('adj')) { adjOpen[d.dataset.adjside] = d.open; return; }
    if (!d.classList || !d.classList.contains('mv')) return;
    if (d.open) openRows.add(d.dataset.key); else openRows.delete(d.dataset.key);
  }, true);
  enableDrag(shadow.querySelector('header'));
  enableResize();
  window.addEventListener('resize', () => { applySize(); if (host.style.left) { const r = host.getBoundingClientRect(); place(r.left, r.top); } });

  store.get('crcUi').then(ui => {
    if (!ui) return;
    if (ui.collapsed) panel.classList.add('collapsed');
    if (ui.w > 0) size.w = ui.w;
    if (ui.h > 0) size.h = ui.h;
    applySize();
    if (typeof ui.left === 'number' && typeof ui.top === 'number') place(ui.left, ui.top);
  });
}

/* ---------- size ---------- */
const MIN_W = 300, MIN_H = 180, SMALL_W = 360;
const size = {w: SMALL_W, h: 0};          // h 0 = as tall as the content needs
function applySize() {
  size.w = Math.max(MIN_W, Math.min(window.innerWidth, size.w));
  panel.style.setProperty('--w', size.w + 'px');
  if (size.h) {
    size.h = Math.max(MIN_H, Math.min(window.innerHeight, size.h));
    panel.style.setProperty('--h', size.h + 'px');
    panel.style.setProperty('--mh', 'none');
  } else {
    panel.style.removeProperty('--h');
    panel.style.removeProperty('--mh');
  }
}
// Pin the panel by its top-left corner so that resizing moves only the edge being dragged.
function pin() {
  const r = host.getBoundingClientRect();
  host.style.left = r.left + 'px'; host.style.top = r.top + 'px'; host.style.right = 'auto'; host.style.bottom = 'auto';
  return r;
}
function enableResize() {
  shadow.querySelectorAll('.rz').forEach(handle => {
    let st = null;
    handle.addEventListener('pointerdown', ev => {
      ev.preventDefault(); ev.stopPropagation();
      const r = pin();
      st = {x: ev.clientX, y: ev.clientY, l: r.left, t: r.top, w: r.width, h: r.height, dir: handle.dataset.dir};
      handle.setPointerCapture(ev.pointerId);
    });
    handle.addEventListener('pointermove', ev => {
      if (!st) return;
      const dx = ev.clientX - st.x, dy = ev.clientY - st.y, d = st.dir;
      let w = st.w, h = st.h, l = st.l, t = st.t;
      if (d.includes('e')) w = Math.min(st.w + dx, window.innerWidth - st.l);
      if (d.includes('w')) w = Math.min(st.w - dx, st.l + st.w);
      if (d.includes('s')) h = Math.min(st.h + dy, window.innerHeight - st.t);
      if (d.includes('n')) h = Math.min(st.h - dy, st.t + st.h);
      w = Math.max(MIN_W, w); h = Math.max(MIN_H, h);
      if (d.includes('w')) l = st.l + st.w - w;
      if (d.includes('n')) t = st.t + st.h - h;
      size.w = Math.round(w);
      if (d.includes('n') || d.includes('s')) size.h = Math.round(h);
      applySize();
      host.style.left = Math.max(0, l) + 'px'; host.style.top = Math.max(0, t) + 'px';
    });
    const end = () => { if (st) { st = null; saveUi(); } };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  });
}
// One click between the compact panel and a large one about the size of a Showdown side pane.
function toggleSize() {
  const large = size.w >= 600;
  const r = pin();
  if (large) { size.w = SMALL_W; size.h = 0; }
  else { size.w = Math.min(760, window.innerWidth - 24); size.h = Math.min(window.innerHeight - 24, Math.max(520, window.innerHeight - 160)); }
  applySize();
  const nr = host.getBoundingClientRect();            // keep the corner nearest the screen edge in place
  place(r.left > window.innerWidth - r.right ? r.right - nr.width : r.left, r.top > window.innerHeight - r.bottom ? r.bottom - nr.height : r.top);
  saveUi();
}
function place(left, top) {
  const w = host.offsetWidth || 360, h = host.offsetHeight || 40;
  left = Math.max(0, Math.min(window.innerWidth - Math.min(w, window.innerWidth), left));
  top = Math.max(0, Math.min(window.innerHeight - Math.min(h, 40), top));
  host.style.left = left + 'px'; host.style.top = top + 'px'; host.style.right = 'auto'; host.style.bottom = 'auto';
}
function saveUi() {
  const r = host.getBoundingClientRect();
  const ui = {collapsed: panel.classList.contains('collapsed'), w: size.w, h: size.h};
  if (host.style.left) { ui.left = r.left; ui.top = r.top; }
  store.set('crcUi', ui);
}
function enableDrag(handle) {
  let start = null;
  handle.addEventListener('pointerdown', ev => {
    if (ev.target.closest('button')) return;
    const r = host.getBoundingClientRect();
    start = {dx: ev.clientX - r.left, dy: ev.clientY - r.top};
    handle.setPointerCapture(ev.pointerId);
  });
  handle.addEventListener('pointermove', ev => { if (start) place(ev.clientX - start.dx, ev.clientY - start.dy); });
  const end = () => { if (start) { start = null; saveUi(); } };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

/* ---------- drawing ---------- */
const typeChip = t => '<span class="type" style="--t:' + (TYPE_COLORS[t] || '#777') + '">' + esc(t) + '</span>';
const pct = (n, d) => Math.floor(n / d * 1000) / 10;
function rollsText(m) {
  return 'Target ' + m.curHP + '/' + m.maxHP + ' HP';
}
function row(side, m) {
  if (m.error) return '<p class="note">' + esc(m.name) + ': not calculated</p>';
  const cur = m.curHP, max = m.maxHP;
  const remMin = Math.max(0, cur - m.max), remMax = Math.max(0, cur - m.min);
  const w = v => Math.max(0, Math.min(100, v / max * 100)).toFixed(1) + '%';
  const mid = (remMin + remMax) / 2 / max;
  const color = mid > 0.5 ? 'var(--good)' : mid > 0.2 ? 'var(--mid)' : 'var(--low)';
  const isStatus = m.category === 'Status';
  const text = m.max === 0 ? 'No damage' : pct(m.min, max).toFixed(1) + ' – ' + pct(m.max, max).toFixed(1) + '%';
  let koClass = '';
  if (/guaranteed OHKO/.test(m.ko)) koClass = ' ohko'; else if (/OHKO/.test(m.ko)) koClass = ' maybe';
  const cat = isStatus ? 'Status' : (m.category === 'Physical' ? 'Phys' : 'Spec') + (m.bp ? ' ' + m.bp : '') + (m.hits > 1 ? ' ×' + m.hits : '');
  const pp = m.pp && m.pp.max > 0 ? '<span class="pp' + (m.pp.left <= 0 ? ' out' : '') + '" title="PP left">PP ' + Math.round(m.pp.left) + '/' + Math.round(m.pp.max) + '</span>' : '';
  const key = side + ':' + m.name;
  return '<details class="mv" data-key="' + esc(key) + '"' + (openRows.has(key) ? ' open' : '') + '><summary>' +
    '<span class="mv-l">' + (side === 'opp' && m.revealed ? '<span class="dot" title="Seen this battle"></span>' : '') +
    '<span class="mv-name">' + esc(m.name) + '</span>' + typeChip(m.type) + '<span class="cat">' + cat + '</span>' + pp + '</span>' +
    '<span class="pct">' + text + '</span>' +
    '<span class="hp" style="--c:' + color + '"><i class="hit" style="width:' + w(cur) + '"></i><i class="roll" style="width:' + w(remMax) + '"></i><i class="rem" style="width:' + w(remMin) + '"></i></span>' +
    (isStatus ? '' : '<span class="ko' + koClass + '">' + esc(m.ko || (m.max === 0 ? 'immune or blocked' : '')) + '</span>') +
    '</summary><div class="more">' + (isStatus ? 'Status moves deal no damage.<br>' : m.desc ? esc(m.desc) + '<br>' : '') + esc(rollsText(m)) + '</div></details>';
}
function moveList(side, moves) {
  // Damaging moves first, hardest hit at the top, then status moves as rows of their own.
  const all = moves.damaging.concat(moves.status);
  return all.length ? all.map(m => row(side, m)).join('') : '<p class="note">No moves known yet.</p>';
}
// Showdown's own team icon, rebuilt from the two numbers and the sheet address so that nothing
// else from the page ends up in our styles.
let iconsBroken = false, iconProbe = '';
function iconStyle(raw) {
  if (iconsBroken) return '';
  const m = /url\((https:\/\/[a-z0-9.-]+\/sprites\/pokemonicons-sheet\.png(?:\?v\d+)?)\)\s+no-repeat\s+scroll\s+(-?\d+)px\s+(-?\d+)px/.exec(String(raw || ''));
  if (!m) return '';
  const hostName = m[1].split('/')[2];
  if (!/(^|\.)(pokemonshowdown\.com|psim\.us)$/.test(hostName)) return '';
  if (iconProbe !== m[1]) {            // if the icon sheet will not load, show names instead
    iconProbe = m[1];
    const img = new Image();
    img.onerror = () => { iconsBroken = true; render(); };
    img.src = m[1];
  }
  return 'background-image:url(' + m[1] + ');background-position:' + m[2] + 'px ' + m[3] + 'px';
}
function teamRow(side, label, list, unseen) {
  let html = '<div class="team"><span class="lab">' + label + '</span>';
  html += list.map(t => {
    const st = iconStyle(t.icon);
    const c = t.hp > 50 ? 'var(--good)' : t.hp > 20 ? 'var(--mid)' : 'var(--low)';
    const statusName = t.status ? (STATUS_OPTIONS.find(o => o[0] === t.status) || ['', ''])[1].toLowerCase() : '';
    const tip = t.name + (t.fainted ? ' (fainted)' : ' ' + t.hp + '%') + (statusName ? ', ' + statusName : '') + (t.active ? ', on the field' : '');
    return '<button class="mon' + (t.active && !t.fainted ? ' on' : '') + (t.fainted ? ' ko' : '') + '" type="button"' + (t.status ? ' data-st="' + t.status + '"' : '') + ' data-team="' + side + '" data-key="' + esc(t.key) + '" aria-pressed="' + t.selected + '"' +
      ' title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' +
      (st ? '<span class="ic" style="' + esc(st) + '"></span>' : '<span class="nm">' + esc(t.name.slice(0, 8)) + '</span>') +
      '<span class="bar"><i style="width:' + t.hp + '%;background:' + c + '"></i></span></button>';
  }).join('');
  for (let i = 0; i < unseen; i++) html += '<span class="mon unseen" title="Not seen yet">?</span>';
  return html + '</div>';
}
function teamRows(v) {
  if (!v.teams) return '';
  return '<div class="teams">' + teamRow('you', 'You', v.teams.you, v.teams.youUnseen) + teamRow('opp', 'Them', v.teams.opp, v.teams.oppUnseen) + '</div>';
}
function listSome(names, max) {
  return names.slice(0, max).map(esc).join(', ') + (names.length > max ? ' and ' + (names.length - max) + ' more' : '');
}
function footer() {
  const info = CRC.info();
  let line = '<b>' + info.count + ' sets</b> from ' + esc(sync.source);
  if (sync.busy) line += ' \u00b7 checking GitHub\u2026';
  else if (sync.checkedAt) line += sync.ok ? ' \u00b7 matched GitHub at ' + esc(clock(sync.checkedAt)) : ' \u00b7 <span class="warn">could not reach GitHub at ' + esc(clock(sync.checkedAt)) + '</span>';
  line += ' \u00b7 <button class="link" type="button" data-act="sync">Check now</button>';
  let html = '<div class="foot"><span>' + line + '</span>';
  const d = sync.lastDiff;
  if (d && (d.added.length || d.removed.length || d.changed)) {
    const parts = [];
    if (d.added.length) parts.push('new: ' + listSome(d.added, 4));
    if (d.removed.length) parts.push('removed: ' + listSome(d.removed, 4));
    if (d.changed) parts.push(d.changed + ' changed' + (d.levels ? ' (' + d.levels + ' level change' + (d.levels > 1 ? 's' : '') + ')' : ''));
    html += '<span><b>Sets updated ' + esc(stamp(sync.changedAt)) + '</b> \u00b7 ' + parts.join(' \u00b7 ') + '</span>';
  }
  if (info.skipped.length) html += '<span class="warn">Not in the calc library yet, so left out: ' + listSome(info.skipped, 5) + '</span>';
  const u = info.unknown, missing = u.moves.concat(u.items, u.abilities);
  if (missing.length) html += '<span class="warn">Unknown to the calc library, so ignored: ' + listSome(missing, 5) + '</span>';
  return html + '<span>Hazards count only for a Pok\u00e9mon that is not on the field yet. Move priority is not counted.</span></div>';
}
function fieldRow(v) {
  const f = v.field;
  if (!f) return '';
  const select = (kind, label, list, value, auto, battle) => '<label class="fb ' + kind.charAt(0) + ' fl' + (auto ? '' : ' manual') + '"><span class="cap">' + label + '</span><select data-field="' + kind + '" aria-label="' + label + '">' +
    '<option value="auto"' + (auto ? ' selected' : '') + '>Auto: ' + esc(battle || 'none') + '</option>' +
    '<option value=""' + (!auto && value === '' ? ' selected' : '') + '>None</option>' +
    list.map(x => '<option value="' + x + '"' + (!auto && value === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></label>';
  const screens = (side, label) => '<div class="fb ' + (side === 'you' ? 'y' : 'o') + '" role="group" aria-label="' + label + ' screens"><span class="cap">' + label + '</span>' + f.screens[side].map(x =>
    '<button class="tog' + (x.auto ? '' : ' manual') + '" type="button" data-screen="' + side + ':' + x.key + '" data-on="' + x.on + '" aria-pressed="' + x.on + '">' + SCREEN_NAMES[x.key] + '</button>').join('') + '</div>';
  return '<div class="fieldband">' + screens('you', 'Yours') + select('weather', 'Weather', WEATHERS, f.weather, f.weatherAuto, f.battleWeather) +
    select('terrain', 'Terrain', TERRAINS, f.terrain, f.terrainAuto, f.battleTerrain) + screens('opp', 'Theirs') + '</div>';
}
// Effects that sit on top of a status and come and go with the battle: a Pokemon can be paralyzed
// and confused at once. They are shown as tags beside the status. Only the last three change the
// numbers: Charge doubles the next Electric move, Unburden doubles Speed once the item is gone, and
// Slow Start halves Attack and Speed for its first five turns.
const EFFECTS = {confusion: ['Confused', 'c'], attract: ['Infatuated', 'a'], leechseed: ['Leech Seed', ''], yawn: ['Drowsy', ''], taunt: ['Taunted', ''],
  encore: ['Encored', ''], disable: ['Disabled', ''], curse: ['Cursed', ''], saltcure: ['Salt Cure', ''], substitute: ['Substitute', ''],
  perish3: ['Perish in 3', ''], perish2: ['Perish in 2', ''], perish1: ['Perish in 1', ''], perish0: ['Perish now', ''],
  charge: ['Charged: Electric \u00d72', ''], unburden: ['Unburden: Speed \u00d72', ''], slowstart: ['Slow Start: Atk and Speed \u00d7\u00bd', '']};
function effectTags(list) {
  return (list || []).filter(id => EFFECTS[id]).map(id => '<span class="fx' + (EFFECTS[id][1] ? ' ' + EFFECTS[id][1] : '') + '">' + EFFECTS[id][0] + '</span>').join('');
}
function adjustRow(side, adj, effects, speed) {
  if (!adj) return '';
  const m = adj.manual, any = m.hp || m.status || Object.keys(m.boosts).length;
  const KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const stage = b => {
    if (b === 'hp') return '<td></td>';
    const v = adj.boosts[b] || 0;
    return '<td><span class="stage' + (m.boosts[b] ? ' manual' : '') + '">' +
      '<button type="button" data-stage="' + side + ':' + b + ':-1" aria-label="Lower ' + STAT_LABELS[b] + ' one stage">\u2212</button>' +
      '<output class="' + (v > 0 ? 'pos' : v < 0 ? 'neg' : '') + '">' + (v > 0 ? '+' : '') + v + '</output>' +
      '<button type="button" data-stage="' + side + ':' + b + ':1" aria-label="Raise ' + STAT_LABELS[b] + ' one stage">+</button></span></td>';
  };
  // The stat as it stands with its stage applied (+1 is x1.5, -1 is x2/3, and so on), coloured
  // when a stage is in play. Items, status and weather are left to the damage rows, except for
  // Speed: that cell shows the number that decides turn order, the same one as the line at the
  // top, so paralysis, a Choice Scarf, Unburden, Tailwind and weather abilities all show in it.
  const statCell = k => {
    const raw = adj.stats[k], n = k === 'hp' ? 0 : (adj.boosts[k] || 0);
    const now = n ? Math.floor(raw * (n > 0 ? (2 + n) / 2 : 2 / (2 - n))) : raw;
    if (k === 'spe' && speed > 0 && speed !== now) {
      const why = [];
      if (n) why.push('the ' + (n > 0 ? '+' : '') + n + ' stage');
      if (adj.status === 'par') why.push('paralysis');
      if (speed !== (adj.status === 'par' ? Math.floor(now / 2) : now)) why.push('item, ability or field effects');
      return '<td class="' + (speed > raw ? 'pos' : speed < raw ? 'neg' : '') + '" title="' + raw + ' before ' + why.join(', ') + '">' + speed + '</td>';
    }
    if (!n) return '<td>' + raw + '</td>';
    return '<td class="' + (n > 0 ? 'pos' : 'neg') + '" title="' + raw + ' before the ' + (n > 0 ? '+' : '') + n + ' stage">' + now + '</td>';
  };
  // One column per stat, like Showdex: stat points, the stat itself, then its stage.
  const sp = adj.sp || {};
  const grid = '<table class="sg"><colgroup><col class="lab"><col span="6"></colgroup>' +
    '<thead><tr><td></td>' + KEYS.map(k => '<th scope="col">' + STAT_LABELS[k] + '</th>').join('') + '</tr></thead><tbody>' +
    '<tr class="sp"><th scope="row" title="Stat points">SPs</th>' + KEYS.map(k => { const n = sp[k] === undefined ? 11 : sp[k]; return '<td' + (n === 11 ? '' : ' class="off" title="This set does not use the usual 11"') + '>' + n + '</td>'; }).join('') + '</tr>' +
    '<tr class="val"><th scope="row">Stat</th>' + KEYS.map(statCell).join('') + '</tr>' +
    '<tr><th scope="row">Stage</th>' + KEYS.map(stage).join('') + '</tr></tbody></table>';
  return '<details class="adj" data-adjside="' + side + '"' + (adjOpen[side] ? ' open' : '') + '><summary>Stats and adjustments</summary>' +
    grid +
    '<div class="chips">' + adj.types.map(typeChip).join('') +
      '<label class="fl' + (m.hp ? ' manual' : '') + '">HP % <input type="number" min="1" max="100" value="' + adj.hpPct + '" data-adj="' + side + ':hp" aria-label="Current HP percent"></label>' +
      '<label class="fl' + (m.status ? ' manual' : '') + '">Status <select class="st" data-st="' + (adj.status || 'ok') + '" data-adj="' + side + ':status" aria-label="Status">' +
        STATUS_OPTIONS.map(o => '<option data-st="' + (o[0] || 'ok') + '" value="' + o[0] + '"' + (o[0] === adj.status ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label>' +
      effectTags(effects) +
      (any ? '<button class="tog" type="button" data-adjreset="' + side + '">Back to the battle\'s values</button>' : '') +
    '</div></details>';
}
function megaRow(side, m) {
  if (!m || !m.can) return '';
  // One Mega button per Mega the species has (Charizard gets X and Y).
  const megas = m.options && m.options.length
    ? m.options.map(o => '<button class="tog" type="button" data-forme="' + side + ':' + esc(o.set) + '" aria-pressed="' + (m.on && m.chosen === o.set) + '">' + esc(o.label) + '</button>').join('')
    : '<button class="tog" type="button" data-forme="' + side + ':mega" aria-pressed="' + m.on + '">Mega</button>';
  const off = m.on && m.offLevel
    ? '<p class="note">Its level (' + m.offLevel.level + ') matches the regular set. The Mega set is level ' + m.offLevel.megaLevels.join(' or ') + ', so it is probably not holding the stone.</p>' : '';
  return '<div class="chips"><span class="lab">Forme</span>' +
    '<button class="tog" type="button" data-forme="' + side + ':base" aria-pressed="' + !m.on + '">Base</button>' + megas + '</div>' + off;
}
function speedLine(v) {
  const s = v.speed;
  if (!s) return '';
  let text;
  if (s.you === s.opp) text = 'Speed tie at ' + s.you;
  else {
    const youFirst = (s.you > s.opp) !== s.trickRoom;
    text = (youFirst ? 'You move first' : esc(v.opp.name) + ' moves first') + ' · ' + s.you + ' vs ' + s.opp + ' Spe' + (s.trickRoom ? ' in Trick Room' : '');
  }
  let warn = '';
  if (s.oppScarf && (s.you > s.opp) !== (s.you > s.oppScarf)) warn = '<span class="warn">Choice Scarf is possible: ' + s.oppScarf + ' Spe would outspeed you</span>';
  return '<div class="speed">' + text + warn + '</div>';
}
function guessControls(side, o) {
  const at = ' data-side="' + side + '"';
  let html = '';
  if (o.candidates.length > 1) {
    html += '<div class="chips"><span class="lab">Could be</span>' + o.candidates.map(n =>
      '<button class="tog" type="button"' + at + ' data-set="' + esc(n) + '" aria-pressed="' + (n === o.setName) + '">' + esc(n) + '</button>').join('') + '</div>';
  }
  if (o.allRoles.length > 1) {
    html += '<div class="chips"><span class="lab">Role</span>' +
      '<button class="tog" type="button"' + at + ' data-role="" aria-pressed="' + !o.roleLocked + '">Auto</button>' +
      o.allRoles.map(r => '<button class="tog" type="button"' + at + ' data-role="' + esc(r) + '" aria-pressed="' + (o.roleLocked && o.roles[0] === r) + '"' +
        (o.fitRoles.includes(r) ? '' : ' style="opacity:.5" title="Does not fit what has been revealed"') + '>' + esc(r) + '</button>').join('') + '</div>';
  }
  const select = (kind, list, value) => '<select' + at + ' data-pick="' + kind + '" aria-label="' + esc(o.name) + ' ' + kind + '">' +
    list.map(x => '<option value="' + esc(x) + '"' + (x === value ? ' selected' : '') + '>' + esc(x) + '</option>').join('') +
    (kind === 'item' ? '<option value=""' + (value === '' ? ' selected' : '') + '>No item</option>' : '') + '</select>';
  let item;
  if (o.itemKnown) item = '<b>' + esc(o.item) + '</b> (seen)';
  else if (o.itemLost) item = '<b>none</b> (used or removed)';
  else item = select('item', o.items, o.item);
  const ability = o.abilityKnown || o.abilities.length < 2 ? '<b>' + esc(o.ability || 'unknown') + '</b>' : select('ability', o.abilities, o.ability);
  html += '<div class="chips meta"><span class="lab">Item</span>' + item + '<span class="lab" style="margin-left:6px">Ability</span>' + ability + '</div>';
  return html;
}
function render() {
  if (!ready || !window.CRC || !CRC.supported(snap)) { host.style.display = 'none'; return; }
  host.style.display = '';
  panel.classList.toggle('dark', document.documentElement.classList.contains('dark'));
  if (snap.roomid !== lastRoom) {
    lastRoom = snap.roomid; pick.you = pick.opp = null; crit.you = crit.opp = false; lastActive.you = lastActive.opp = ''; resetField();
    checkSets(false);                     // a new battle is a good moment to make sure the sets are current
  }
  syncField();
  // last: the Pokemon most recently seen on each side of the field, so a faint does not blank the panel.
  const opts = {pick, crit, overrides, formes, field: fieldOv, edits, last: lastActive};
  let v = CRC.compute(snap, opts);
  // When a new Pokemon comes onto the field, go back to following the battle.
  let moved = false;
  ['you', 'opp'].forEach(side => {
    const k = v.activeKeys ? v.activeKeys[side] : '';
    if (k && k !== lastActive[side]) { lastActive[side] = k; if (pick[side]) { pick[side] = null; moved = true; } }
  });
  if (moved) v = CRC.compute(snap, opts);
  if (v.state === 'ok') {
    const stale = [dropStaleEdits(v.youKey, v.you.adj.real), dropStaleEdits(v.oppKey, v.opp.adj.real)];
    if (stale[0] || stale[1]) v = CRC.compute(snap, opts);
    lastAdj = {you: v.you.adj, opp: v.opp.adj};
  }

  turnEl.textContent = v.turn ? 'Turn ' + v.turn : '';
  const foot = footer();
  if (v.state === 'waiting') { body.innerHTML = teamRows(v) + '<p class="note">' + (v.ended ? 'Battle over.' : 'Waiting for both Pok\u00e9mon to be on the field.') + '</p>' + foot; return; }
  if (v.state !== 'ok') { body.innerHTML = teamRows(v) + '<p class="note">No random battle set found for <b>' + esc(v.missing || 'this Pok\u00e9mon') + '</b>.</p>' + foot; return; }
  currentOppKey = v.oppKey; currentYouKey = v.youKey;
  const keep = body.scrollTop;
  const bench = (live, fainted) => fainted ? '<span class="tag">fainted \u00b7 shown at full HP</span>' : (live ? '' : '<span class="tag">not on the field</span>');
  // Transform and Imposter: say what was copied, since the numbers no longer match the name's own stats.
  // Stat changes a benched Pokemon will take the moment it comes in. They are already in the numbers.
  const entryNote = s => (s.entry && s.entry.length ? '<p class="note">On switching in: <b>' + s.entry.map(esc).join('</b>, <b>') + '</b></p>' : '');
  const copyNote = s => s.transformed ? '<p class="note">Transformed into <b>' + esc(s.transformed) + '</b>: its stats, typing, ability and moves are copied. HP, level and item stay its own.</p>' : '';
  const seen = s => (s.revealedCount >= 4 ? 'all 4 moves seen' : s.revealedCount + ' of 4 moves seen');
  const critBtn = (side, on) => '<span class="sp"></span><button class="tog" type="button" data-crit="' + side + '" aria-pressed="' + on + '" title="Treat these attacks as critical hits">Crit</button>';
  // Only offered when you clicked away from the field yourself. A Pokemon that has just fainted stays
  // on screen until its replacement arrives, and there is nothing to go back to in the meantime.
  const back = !(pick.you || pick.opp) || (v.you.live && v.opp.live && !v.you.fainted && !v.opp.fainted) ? '' : '<div class="chips"><button class="tog" type="button" data-act="live">Back to the Pok\u00e9mon on the field</button></div>';
  body.innerHTML = teamRows(v) + back + speedLine(v) + '<div class="cols"><section class="side-you"><div class="top">' +
    '<h2>' + esc(v.you.name) + ' \u2192 ' + esc(v.opp.name) + ' <small>Lv ' + v.you.level + (v.you.hidden ? ' \u00b7 ' + seen(v.you) : (v.you.item ? ' \u00b7 ' + esc(v.you.item) : '') + (v.you.ability ? ' \u00b7 ' + esc(v.you.ability) : '')) + '</small>' + bench(v.you.live, v.you.fainted) + critBtn('you', v.you.crit) + '</h2>' +
    copyNote(v.you) + entryNote(v.you) + megaRow('you', v.you.mega) + (v.you.hidden ? guessControls('you', v.you) : '') + adjustRow('you', v.you.adj, v.you.effects, v.speed && v.speed.you) + '</div><div class="mvs">' + moveList('you', v.you.moves) + '</div></section>' +
    fieldRow(v) + '<section class="side-opp"><div class="top">' +
    '<h2>' + esc(v.opp.name) + ' \u2192 ' + esc(v.you.name) + ' <small>Lv ' + v.opp.level + ' \u00b7 ' + seen(v.opp) + '</small>' + bench(v.opp.live, v.opp.fainted) + critBtn('opp', v.opp.crit) + '</h2>' +
    copyNote(v.opp) + entryNote(v.opp) + megaRow('opp', v.opp.mega) + guessControls('opp', v.opp) + adjustRow('opp', v.opp.adj, v.opp.effects, v.speed && v.speed.opp) + '</div><div class="mvs">' + moveList('opp', v.opp.moves) + '</div></section></div>' + foot;
  body.scrollTop = keep;
}
let currentOppKey = '', currentYouKey = '', lastAdj = {you: null, opp: null};

/* ---------- interaction ---------- */
function choice(side) { const k = side === 'you' ? currentYouKey : currentOppKey; overrides[k] = overrides[k] || {}; return overrides[k]; }
function onClick(ev) {
  const t = ev.target.closest('button');
  if (!t) return;
  if (t.dataset.act === 'collapse') { panel.classList.toggle('collapsed'); saveUi(); return; }
  if (t.dataset.act === 'size') { panel.classList.remove('collapsed'); toggleSize(); return; }
  if (t.dataset.act === 'live') { pick.you = pick.opp = null; render(); return; }
  if (t.dataset.act === 'sync') { checkSets(true); return; }
  if (t.dataset.team) { pick[t.dataset.team] = t.classList.contains('on') ? null : t.dataset.key; render(); return; }
  if (t.dataset.crit) { crit[t.dataset.crit] = !crit[t.dataset.crit]; render(); return; }
  if (t.dataset.stage) {
    const parts = t.dataset.stage.split(':'), side = parts[0], stat = parts[1], adj = lastAdj[side];
    if (!adj) return;
    const key = side === 'you' ? currentYouKey : currentOppKey, e = editFor(key);
    const next = Math.max(-6, Math.min(6, (adj.boosts[stat] || 0) + Number(parts[2])));
    if (next === adj.real.boosts[stat]) delete e.boosts[stat]; else { e.boosts[stat] = next; editRef[key].boosts[stat] = adj.real.boosts[stat]; }
    render(); return;
  }
  if (t.dataset.adjreset) { const key = t.dataset.adjreset === 'you' ? currentYouKey : currentOppKey; delete edits[key]; delete editRef[key]; render(); return; }
  if (t.dataset.forme) {
    const parts = t.dataset.forme.split(':');
    formes[parts[0] === 'you' ? currentYouKey : currentOppKey] = parts[1];
    render(); return;
  }
  if (t.dataset.screen) {
    const parts = t.dataset.screen.split(':'), side = parts[0], key = parts[1];
    const want = t.dataset.on !== 'true', real = realScreen(side, key);
    if (want === real) delete fieldOv[side][key]; else { fieldOv[side][key] = want; fieldRef[side][key] = real; }
    render(); return;
  }
  if (t.dataset.set !== undefined) { const c = choice(t.dataset.side); c.set = t.dataset.set; delete c.role; delete c.item; delete c.ability; render(); return; }
  if (t.dataset.role !== undefined) { const c = choice(t.dataset.side); if (t.dataset.role) c.role = t.dataset.role; else delete c.role; render(); }
}
function onChange(ev) {
  const t = ev.target;
  if (t.dataset && t.dataset.adj) {
    const parts = t.dataset.adj.split(':'), side = parts[0], adj = lastAdj[side];
    if (!adj) return;
    const key = side === 'you' ? currentYouKey : currentOppKey, e = editFor(key);
    if (parts[1] === 'hp') {
      const pctValue = Math.max(1, Math.min(100, Math.round(Number(t.value) || 0)));
      if (pctValue === adj.real.hpPct) delete e.hp; else { e.hp = pctValue; editRef[key].hp = adj.real.hpPct; }
    } else if (t.value === adj.real.status) delete e.status; else { e.status = t.value; editRef[key].status = adj.real.status; }
    render(); return;
  }
  if (t.dataset && t.dataset.field) {
    fieldOv[t.dataset.field] = t.value === 'auto' ? undefined : t.value;
    if (t.dataset.field === 'weather') fieldRef.weather = snap.weather || ''; else fieldRef.terrain = realTerrain();
    render(); return;
  }
  if (!t.dataset || !t.dataset.pick) return;
  choice(t.dataset.side)[t.dataset.pick] = t.value;
  render();
}

/* ---------- data ---------- */
function stamp(ms) {
  try { return new Date(ms).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}); } catch (e) { return 'recently'; }
}
function clock(ms) {
  try { return new Date(ms).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}); } catch (e) { return 'just now'; }
}
function hashOf(text) {                   // FNV-1a, only used to notice that the file changed
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16) + ':' + text.length;
}
// The page script works out full PP for every move in the sets; it needs their names to do it.
let namesSentAt = 0;
function sendMoveNames() {
  namesSentAt = Date.now();
  window.postMessage({source: 'crc-panel', type: 'moves', names: CRC.moveNames(), megas: CRC.megaNames()}, window.location.origin);
}
async function loadSets() {
  const bundled = CRC.normalizeSets(await fetch(chrome.runtime.getURL('sets.json')).then(r => r.json()));
  CRC.init(window.calc, bundled);
  sync.rows = bundled;
  ready = true;
  sendMoveNames();
  // Use the copy saved from the last successful check until GitHub answers.
  const cached = await store.get('crcSets');
  if (cached && cached.rows && CRC.loadSets(cached.rows)) {
    sendMoveNames();
    sync.rows = cached.rows; sync.hash = cached.hash || ''; sync.changedAt = cached.at || 0; sync.source = 'GitHub';
  }
  const meta = await store.get('crcSetsMeta');
  if (meta && meta.checkedAt) { sync.checkedAt = meta.checkedAt; sync.ok = meta.ok !== false; }
  render();
  checkSets(false);
  setInterval(() => checkSets(false), 5 * 60 * 1000);       // checkSets itself decides whether it is time
}
// Compare our sets with the file on GitHub and switch to the new one the moment it differs.
// The sets drive levels, move pools, items and roles, so a stale copy means wrong numbers.
async function checkSets(force) {
  if (!ready || sync.busy) return;
  const now = Date.now();
  const wait = force ? 20 * 1000 : (sync.ok ? CHECK_MS : 60 * 1000);        // after a failed check, try again soon
  if (now - sync.checkedAt < wait) { if (force) render(); return; }
  sync.busy = true; render();
  try {
    const res = await fetch(SETS_URL, {cache: 'no-cache'});
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    const hash = hashOf(text);
    if (hash !== sync.hash) {
      const rows = CRC.normalizeSets(JSON.parse(text));
      if (rows.length < 100) throw new Error('unexpected file');
      const before = sync.rows;
      if (!CRC.loadSets(rows)) throw new Error('no usable sets');
      sendMoveNames();
      const d = CRC.diffSets(before, rows);
      const real = d.added.length || d.removed.length || d.changed;
      if (real || !sync.changedAt) sync.changedAt = Date.now();
      if (real && sync.hash) sync.lastDiff = d;             // only announce a change we actually watched happen
      sync.rows = rows; sync.hash = hash; sync.source = 'GitHub';
      store.set('crcSets', {at: sync.changedAt, hash, rows});
    }
    sync.ok = true;
  } catch (e) {
    sync.ok = false;                                         // keep using what we have
  }
  sync.checkedAt = Date.now(); sync.busy = false;
  store.set('crcSetsMeta', {checkedAt: sync.checkedAt, ok: sync.ok});
  render();
}

window.addEventListener('message', ev => {
  if (ev.source !== window || !ev.data || ev.data.source !== 'crc-bridge') return;
  snap = ev.data.snap;
  // If the page script started after the names were sent, send them again (at most every 3 seconds).
  if (snap && ready && snap.ppNames !== CRC.moveNames().length && Date.now() - namesSentAt > 3000) sendMoveNames();
  render();
});

build();
// Space Grotesk ships inside the extension. It is read from the package and handed to the page as
// font data, so nothing is fetched from another site. If it fails, the system font is used instead.
async function loadFonts() {
  if (!document.fonts || typeof FontFace !== 'function') return;
  await Promise.all([400, 500, 600, 700].map(async w => {
    try {
      const data = await fetch(chrome.runtime.getURL('fonts/space-grotesk-' + w + '.woff2')).then(r => r.arrayBuffer());
      document.fonts.add(await new FontFace('CRC Space Grotesk', data, {weight: String(w), style: 'normal'}).load());
    } catch (e) { /* keep the fallback font for this weight */ }
  }));
}
loadFonts();
loadSets().catch(() => { ready = false; });
window.postMessage({source: 'crc-panel', type: 'hello'}, window.location.origin);
})();
