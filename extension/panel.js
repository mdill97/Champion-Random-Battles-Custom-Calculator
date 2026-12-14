// Champions Randbats Calc: the panel.
// Runs in the extension's own isolated world. Receives battle snapshots from bridge.js,
// asks engine.js for the numbers, and draws a floating panel on the Showdown page.
(function () {
'use strict';
if (window.__crcPanelLoaded) return;
window.__crcPanelLoaded = true;

const SETS_URL = 'https://raw.githubusercontent.com/pkmn/randbats/main/data/gen9championsrandombattle.json';
const REFRESH_MS = 12 * 60 * 60 * 1000;
const TYPE_COLORS = {Normal: '#84897a', Fire: '#d9601f', Water: '#3879c9', Electric: '#a98300', Grass: '#3f8f33', Ice: '#2c96a3', Fighting: '#b0412e', Poison: '#8d4aa8', Ground: '#a07a2c', Flying: '#5f76c8', Psychic: '#d1437a', Bug: '#6f8a14', Rock: '#8a7636', Ghost: '#5f4c96', Dragon: '#5546cf', Dark: '#54463c', Steel: '#5f7686', Fairy: '#c357a6'};

const CSS = `
:host{all:initial}
.panel{--bg:#fff;--ink:#151a23;--muted:#5b6473;--line:#d5d8d1;--accent:#93690a;--soft:#f3e7c4;--track:#e4e6e0;--good:#2f9e5b;--mid:#d39a12;--low:#d14b3c;
  font:400 13px/1.4 system-ui,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-top:3px solid var(--accent);border-radius:6px;
  width:360px;max-height:82vh;display:flex;flex-direction:column;box-shadow:0 6px 24px rgba(0,0,0,.28)}
.panel.dark{color-scheme:dark;--bg:#171c26;--ink:#e9ecf1;--muted:#98a2b3;--line:#2b3242;--accent:#e2b23c;--soft:#3a2f12;--track:#252c3a;--good:#41b872;--mid:#e4b03a;--low:#e8695b}
*{box-sizing:border-box}
header{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 10px;cursor:move;user-select:none;border-bottom:1px solid var(--line)}
.title{font-weight:700;letter-spacing:.04em;text-transform:uppercase;font-size:12px}
.turn{color:var(--muted);font-size:12px;flex:1}
button{font:inherit;color:inherit;cursor:pointer}
.icon{border:1px solid var(--line);background:transparent;border-radius:4px;width:24px;height:22px;line-height:1;padding:0}
.icon:hover{border-color:var(--ink)}
.body{padding:8px 10px 10px;overflow-y:auto;scrollbar-width:thin;display:flex;flex-direction:column;gap:8px}
.panel.collapsed .body{display:none}
.panel.collapsed{width:auto}
.speed{font:500 12px ui-monospace,Consolas,monospace;background:var(--soft);border-left:3px solid var(--accent);padding:4px 8px;border-radius:2px}
.speed .warn{display:block;color:var(--low);font-weight:600}
h2{font:700 12px/1.2 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;margin:4px 0 0;padding-top:8px;border-top:1px solid var(--line)}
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
.type{background:var(--t,#777);color:#fff;font:700 10px/1 system-ui,sans-serif;letter-spacing:.05em;text-transform:uppercase;padding:2px 4px;border-radius:2px}
.cat{font:400 11px ui-monospace,Consolas,monospace;color:var(--muted)}
.pct{font:600 13px ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums;white-space:nowrap}
.hp{position:relative;height:7px;background:var(--track);border-radius:2px;overflow:hidden;grid-column:1/-1}
.hp i{position:absolute;top:0;bottom:0;left:0}
.hp .hit{background:color-mix(in srgb,var(--c) 22%,var(--track))}
.hp .roll{background:repeating-linear-gradient(135deg,var(--c) 0 3px,color-mix(in srgb,var(--c) 35%,var(--track)) 3px 6px)}
.hp .rem{background:var(--c)}
.ko{font:400 11px ui-monospace,Consolas,monospace;color:var(--muted);grid-column:1/-1}
.ko.ohko{color:var(--low);font-weight:600}.ko.maybe{color:var(--mid);font-weight:600}
.more{font:400 11px/1.45 ui-monospace,Consolas,monospace;color:var(--muted);padding:0 0 6px;overflow-wrap:anywhere}
.note{color:var(--muted);font-size:12px;margin:0}
.note b{color:var(--ink);font-weight:500}
.foot{color:var(--muted);font-size:11px;border-top:1px solid var(--line);padding-top:6px}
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

let host, shadow, panel, body, turnEl;
let snap = null, ready = false, setsNote = 'built-in snapshot';
const overrides = {};          // opponent key -> {set, role, item, ability}
const openRows = new Set();

function build() {
  host = document.createElement('div');
  host.id = 'crc-host';
  host.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483000;display:none';
  shadow = host.attachShadow({mode: 'open'});
  shadow.innerHTML = '<style>' + CSS + '</style><div class="panel"><header><span class="title">Champ Rands Calc</span><span class="turn"></span>' +
    '<button class="icon" type="button" data-act="collapse" aria-label="Collapse or expand the panel">–</button></header><div class="body"></div></div>';
  panel = shadow.querySelector('.panel'); body = shadow.querySelector('.body'); turnEl = shadow.querySelector('.turn');
  (document.body || document.documentElement).appendChild(host);

  shadow.addEventListener('click', onClick);
  shadow.addEventListener('change', onChange);
  shadow.addEventListener('toggle', ev => {
    const d = ev.target;
    if (!d.classList || !d.classList.contains('mv')) return;
    if (d.open) openRows.add(d.dataset.key); else openRows.delete(d.dataset.key);
  }, true);
  enableDrag(shadow.querySelector('header'));

  store.get('crcUi').then(ui => {
    if (!ui) return;
    if (ui.collapsed) panel.classList.add('collapsed');
    if (typeof ui.left === 'number' && typeof ui.top === 'number') place(ui.left, ui.top);
  });
}
function place(left, top) {
  const w = host.offsetWidth || 360, h = host.offsetHeight || 40;
  left = Math.max(0, Math.min(window.innerWidth - Math.min(w, window.innerWidth), left));
  top = Math.max(0, Math.min(window.innerHeight - Math.min(h, 40), top));
  host.style.left = left + 'px'; host.style.top = top + 'px'; host.style.right = 'auto'; host.style.bottom = 'auto';
}
function saveUi() {
  const r = host.getBoundingClientRect();
  const ui = {collapsed: panel.classList.contains('collapsed')};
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
  const text = m.max === 0 ? 'No damage' : pct(m.min, max).toFixed(1) + ' – ' + pct(m.max, max).toFixed(1) + '%';
  let koClass = '';
  if (/guaranteed OHKO/.test(m.ko)) koClass = ' ohko'; else if (/OHKO/.test(m.ko)) koClass = ' maybe';
  const cat = (m.category === 'Physical' ? 'Phys' : 'Spec') + (m.bp ? ' ' + m.bp : '') + (m.hits > 1 ? ' ×' + m.hits : '');
  const key = side + ':' + m.name;
  return '<details class="mv" data-key="' + esc(key) + '"' + (openRows.has(key) ? ' open' : '') + '><summary>' +
    '<span class="mv-l">' + (side === 'opp' && m.revealed ? '<span class="dot" title="Seen this battle"></span>' : '') +
    '<span class="mv-name">' + esc(m.name) + '</span>' + typeChip(m.type) + '<span class="cat">' + cat + '</span></span>' +
    '<span class="pct">' + text + '</span>' +
    '<span class="hp" style="--c:' + color + '"><i class="hit" style="width:' + w(cur) + '"></i><i class="roll" style="width:' + w(remMax) + '"></i><i class="rem" style="width:' + w(remMin) + '"></i></span>' +
    '<span class="ko' + koClass + '">' + esc(m.ko || (m.max === 0 ? 'immune or blocked' : '')) + '</span>' +
    '</summary><div class="more">' + (m.desc ? esc(m.desc) + '<br>' : '') + esc(rollsText(m)) + '</div></details>';
}
function moveList(side, moves) {
  let html = moves.damaging.length ? moves.damaging.map(m => row(side, m)).join('') : '<p class="note">No damaging moves.</p>';
  if (moves.status.length) {
    html += '<p class="note">Status: <b>' + moves.status.map(m => (side === 'opp' && m.revealed ? '● ' : '') + esc(m.name)).join(', ') + '</b></p>';
  }
  return html;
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
function oppControls(v) {
  const o = v.opp;
  let html = '';
  if (o.candidates.length > 1) {
    html += '<div class="chips"><span class="lab">Could be</span>' + o.candidates.map(n =>
      '<button class="tog" type="button" data-set="' + esc(n) + '" aria-pressed="' + (n === o.setName) + '">' + esc(n) + '</button>').join('') + '</div>';
  }
  if (o.allRoles.length > 1) {
    html += '<div class="chips"><span class="lab">Role</span>' +
      '<button class="tog" type="button" data-role="" aria-pressed="' + !o.roleLocked + '">Auto</button>' +
      o.allRoles.map(r => '<button class="tog" type="button" data-role="' + esc(r) + '" aria-pressed="' + (o.roleLocked && o.roles[0] === r) + '"' +
        (o.fitRoles.includes(r) ? '' : ' style="opacity:.5" title="Does not fit what has been revealed"') + '>' + esc(r) + '</button>').join('') + '</div>';
  }
  const select = (kind, list, value) => '<select data-pick="' + kind + '" aria-label="Opponent ' + kind + '">' +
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
  const v = CRC.compute(snap, overrides[lastOppKey()] || {});
  turnEl.textContent = v.turn ? 'Turn ' + v.turn : '';
  const foot = '<div class="foot">Sets: ' + esc(setsNote) + '. Hazards and move priority are not counted.</div>';
  if (v.state === 'waiting') { body.innerHTML = '<p class="note">' + (v.ended ? 'Battle over.' : 'Waiting for both Pokémon to be on the field.') + '</p>' + foot; return; }
  if (v.state !== 'ok') { body.innerHTML = '<p class="note">No random battle set found for <b>' + esc(v.missing || 'this Pokémon') + '</b>.</p>' + foot; return; }
  currentOppKey = v.oppKey;
  const keep = body.scrollTop;
  body.innerHTML = speedLine(v) +
    '<h2 style="border-top:0;padding-top:0">' + esc(v.you.name) + ' → ' + esc(v.opp.name) + ' <small>Lv ' + v.you.level + (v.you.item ? ' · ' + esc(v.you.item) : '') + '</small></h2>' +
    moveList('you', v.you.moves) +
    '<h2>' + esc(v.opp.name) + ' → ' + esc(v.you.name) + ' <small>Lv ' + v.opp.level + ' · ' + (v.opp.revealedCount >= 4 ? 'all 4 moves seen' : v.opp.revealedCount + ' of 4 moves seen') + '</small></h2>' +
    oppControls(v) + moveList('opp', v.opp.moves) + foot;
  body.scrollTop = keep;
}
let currentOppKey = '';
function lastOppKey() {
  const b = snap && snap.opp && snap.opp.active;
  return b ? (snap.roomid || '') + '|' + (b.ident || b.name || b.speciesForme) : '';
}

/* ---------- interaction ---------- */
function choice() { const k = lastOppKey(); overrides[k] = overrides[k] || {}; return overrides[k]; }
function onClick(ev) {
  const t = ev.target.closest('button');
  if (!t) return;
  if (t.dataset.act === 'collapse') { panel.classList.toggle('collapsed'); saveUi(); return; }
  if (t.dataset.set !== undefined) { const c = choice(); c.set = t.dataset.set; delete c.role; delete c.item; delete c.ability; render(); return; }
  if (t.dataset.role !== undefined) { const c = choice(); if (t.dataset.role) c.role = t.dataset.role; else delete c.role; render(); }
}
function onChange(ev) {
  const t = ev.target;
  if (!t.dataset || !t.dataset.pick) return;
  choice()[t.dataset.pick] = t.value;
  render();
}

/* ---------- data ---------- */
function stamp(ms) {
  try { return new Date(ms).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}); } catch (e) { return 'recently'; }
}
async function loadSets() {
  const bundled = await fetch(chrome.runtime.getURL('sets.json')).then(r => r.json());
  CRC.init(window.calc, CRC.normalizeSets(bundled));
  ready = true;
  render();
  // Random battle sets change often, so look for a newer copy twice a day and keep it for next time.
  const cached = await store.get('crcSets');
  if (cached && cached.rows && CRC.loadSets(cached.rows)) { setsNote = 'updated ' + stamp(cached.at); render(); }
  if (cached && Date.now() - cached.at < REFRESH_MS) return;
  try {
    const res = await fetch(SETS_URL, {cache: 'no-store'});
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const rows = CRC.normalizeSets(await res.json());
    if (rows.length > 100 && CRC.loadSets(rows)) {
      store.set('crcSets', {at: Date.now(), rows});
      setsNote = 'updated ' + stamp(Date.now());
      render();
    }
  } catch (e) { /* keep what we have */ }
}

window.addEventListener('message', ev => {
  if (ev.source !== window || !ev.data || ev.data.source !== 'crc-bridge') return;
  snap = ev.data.snap;
  render();
});

build();
loadSets().catch(() => { ready = false; });
window.postMessage({source: 'crc-panel', type: 'hello'}, window.location.origin);
})();
