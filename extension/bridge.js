// Champions Randbats Calc: page bridge.
// Runs inside the Showdown page itself (the "MAIN" world), because that is the only place the
// client's battle object can be read. It only reads. Every half second it copies the few fields
// the calculator needs into a plain object and posts it to the panel script.
(function () {
'use strict';
if (window.__crcBridgeLoaded) return;
window.__crcBridgeLoaded = true;

let last = '';
let moveNames = [];            // every move in the random battle sets, sent over by the panel
let ppMaxKey = '', ppMaxMap = {};
const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

// The open battle room. The room holds the battle and, for your own side, the server's last request.
function findRoom() {
  // Classic client: a Backbone app with the open rooms on it.
  try {
    const a = window.app;
    if (a) {
      if (a.curRoom && a.curRoom.battle) return a.curRoom;
      if (a.curSideRoom && a.curSideRoom.battle) return a.curSideRoom;
    }
  } catch (e) { /* not the classic client */ }
  // Newer client: a global PS model.
  try {
    // eslint-disable-next-line no-undef
    const ps = typeof PS !== 'undefined' ? PS : window.PS;
    if (ps) {
      if (ps.room && ps.room.battle) return ps.room;
      if (ps.panel && ps.panel.battle) return ps.panel;
    }
  } catch (e) { /* not the new client */ }
  return null;
}

// A move's full PP, worked out the way Showdown's own tooltip does it. Champions caps the base
// at 20 and gives every move one fixed step up (5 -> 8, 10 -> 12, 15 -> 16, 20 -> 20).
function maxPP(b, name) {
  try {
    // eslint-disable-next-line no-undef
    const d = (b && b.dex) || (typeof Dex !== 'undefined' ? Dex : window.Dex);
    const move = d && d.moves && typeof d.moves.get === 'function' ? d.moves.get(name) : null;
    if (!move || move.exists === false) return 0;
    let pp = Number(move.pp) || 0;
    if (!pp) return 0;
    if (String((b && b.tier) || '').includes('Champions')) {
      if (pp > 20) pp = 20;
      return pp === 1 || move.noPPBoosts ? pp : (pp / 5 + 1) * 4;
    }
    return pp === 1 || move.noPPBoosts ? pp : pp * 8 / 5;
  } catch (e) { return 0; }
}
// PP left on each move a Pokemon has been seen using: {moveid: [left, max]}. Showdown's client
// keeps the count of PP used (Pressure included) for both sides.
function trackedPP(p, b) {
  const out = {};
  (p.moveTrack || []).forEach(row => {
    let name = String((row && row[0]) || '');
    if (!name) return;
    // A move copied by Transform is tracked with a star in front and has 5 PP at most.
    const copied = name.charAt(0) === '*';
    if (copied) name = name.slice(1);
    let max = maxPP(b, name);
    if (!max) return;
    if (copied) max = Math.min(5, max);
    let used = row[1];
    if (Array.isArray(used)) used = used[0];
    used = used === Infinity ? max : (Number(used) || 0);
    out[(copied ? '*' : '') + toID(name)] = [Math.max(0, Math.min(max, max - used)), max];
  });
  return out;
}
// Exact PP for your own Pokemon on the field, from the same request that fills in the move buttons.
function requestPP(req) {
  const out = {};
  const act = req && req.active && req.active[0];
  ((act && act.moves) || []).forEach(m => {
    if (m && typeof m.pp === 'number' && typeof m.maxpp === 'number' && m.maxpp > 0) out[toID(m.id || m.move)] = [m.pp, m.maxpp];
  });
  return out;
}
// Each Mega's ability, straight from Showdown's own data. The calc library bundled with the
// extension can be behind on new Megas, so Showdown is the one to trust for this.
let megaNames = [], megaKey = '', megaMap = {};
function megaAbilityFor(b) {
  const key = String(b.roomid || b.id || '') + '|' + megaNames.length;
  if (key !== megaKey) {
    megaKey = key; megaMap = {};
    try {
      // eslint-disable-next-line no-undef
      const d = (b && b.dex) || (typeof Dex !== 'undefined' ? Dex : window.Dex);
      megaNames.forEach(n => {
        const sp = d && d.species && typeof d.species.get === 'function' ? d.species.get(n) : null;
        const ab = sp && sp.exists !== false && sp.abilities ? (sp.abilities['0'] || sp.abilities[0]) : '';
        if (ab) megaMap[n] = String(ab);
      });
    } catch (e) { megaMap = {}; }
  }
  return megaMap;
}
// Full PP for every move in the sets, so a move nobody has used yet can still show its count.
function ppMaxFor(b) {
  const key = String(b.roomid || b.id || '') + '|' + moveNames.length;
  if (key !== ppMaxKey) {
    ppMaxKey = key; ppMaxMap = {};
    moveNames.forEach(n => { const max = maxPP(b, n); if (max) ppMaxMap[toID(n)] = max; });
  }
  return ppMaxMap;
}

// The small team icon, as the CSS the Showdown client itself would use. The panel re-checks it.
function iconOf(p) {
  try {
    // eslint-disable-next-line no-undef
    const d = typeof Dex !== 'undefined' ? Dex : window.Dex;
    if (d && typeof d.getPokemonIcon === 'function') return String(d.getPokemonIcon(p) || '');
  } catch (e) { /* no icon, the panel falls back to the name */ }
  return '';
}
// The Pokemon's typing right now, as Showdown works it out: Protean and Libero, Soak, Roost,
// Forest's Curse and the rest all change it for as long as the Pokemon stays in.
function typesOf(p) {
  try {
    if (typeof p.getTypeList === 'function') {
      const t = p.getTypeList();
      if (Array.isArray(t)) return t.map(String).filter(Boolean).slice(0, 3);
    }
  } catch (e) { /* fall through to the raw record */ }
  try {
    const v = p.volatiles || {};
    if (!v.typechange) return [];
    const t = String(v.typechange[1] || '').split('/').filter(Boolean);
    if (v.typeadd && v.typeadd[1]) t.push(String(v.typeadd[1]));
    return t.slice(0, 3);
  } catch (e) { return []; }
}
// Transform and Imposter: which Pokemon this one has turned into, and in which forme.
function transformInfo(p) {
  try {
    const t = p.volatiles && p.volatiles.transform;
    if (!t) return null;
    const target = t[1] || {}, fc = p.volatiles.formechange;
    return {ident: String(target.ident || ''), forme: String((fc && fc[1]) || target.speciesForme || ''), level: Number(t[4] || target.level) || 0};
  } catch (e) { return null; }
}
function monInfo(p, side, b) {
  if (!p) return null;
  let forme = p.speciesForme || '';
  try { if (typeof p.getSpeciesForme === 'function') forme = p.getSpeciesForme() || forme; } catch (e) { /* keep base forme */ }
  const boosts = {};
  for (const k in (p.boosts || {})) if (typeof p.boosts[k] === 'number') boosts[k] = p.boosts[k];
  return {
    ident: String(p.ident || ''), name: String(p.name || ''),
    speciesForme: String(forme), baseForme: String(p.speciesForme || ''),
    level: Number(p.level) || 0, hp: Number(p.hp) || 0, maxhp: Number(p.maxhp) || 0,
    fainted: !!p.fainted, status: String(p.status || ''), boosts,
    moveTrack: (p.moveTrack || []).map(m => String(m && m[0] || '')),
    pp: trackedPP(p, b),
    item: String(p.item || ''), prevItem: String(p.prevItem || ''),
    ability: String(p.ability || ''), baseAbility: String(p.baseAbility || ''),
    // Showdown keeps Charge from Electromorphosis and Wind Power in a second list; report it with the rest.
    volatiles: Object.keys(p.volatiles || {}).concat(p.movestatuses && p.movestatuses.charge && !(p.volatiles || {}).charge ? ['charge'] : []),
    types: typesOf(p),
    transform: transformInfo(p),
    timesAttacked: Number(p.timesAttacked) || 0,     // hits taken this stay on the field (Rage Fist)
    active: !!(side && side.active && side.active.indexOf(p) >= 0),
    icon: iconOf(p)
  };
}
function sideInfo(s, b) {
  if (!s) return null;
  const conditions = {};
  for (const k in (s.sideConditions || {})) conditions[k] = Number(s.sideConditions[k] && s.sideConditions[k][1]) || 1;
  return {
    name: String(s.name || ''), conditions, faintCounter: Number(s.faintCounter) || 0,
    active: monInfo(s.active && s.active[0], s, b),
    // The Pokemon that most recently left the field. When one faints, this is it.
    last: String((s.lastPokemon && s.lastPokemon.ident) || ''),
    team: (s.pokemon || []).map(p => monInfo(p, s, b)).filter(Boolean),
    total: Number(s.totalPokemon) || 6
  };
}
function serverInfo(p, pp) {
  if (!p) return null;
  return {
    pp: pp || null,
    ident: String(p.ident || ''), name: String(p.name || ''),
    speciesForme: String(p.speciesForme || ''), level: Number(p.level) || 0,
    hp: Number(p.hp) || 0, maxhp: Number(p.maxhp) || 0, active: !!p.active, fainted: !!p.fainted,
    status: String(p.status || ''), icon: iconOf(p),
    moves: (p.moves || []).map(String), item: String(p.item || ''),
    ability: String(p.ability || ''), baseAbility: String(p.baseAbility || '')
  };
}

function snapshot() {
  const room = findRoom();
  const b = room && room.battle;
  if (!b) return null;
  const mine = b.myPokemon && b.mySide ? b.mySide : b.nearSide;
  if (!mine) return null;
  const foe = mine.foe || (b.sides || []).find(s => s && s !== mine) || b.farSide;
  // The request lists your team with the Pokemon on the field first, and its moves' PP beside it.
  let activePP = null;
  try {
    const req = room.request, first = b.myPokemon && b.myPokemon[0], lead = req && req.side && req.side.pokemon && req.side.pokemon[0];
    if (first && first.active && lead && lead.ident === first.ident) activePP = requestPP(req);
  } catch (e) { activePP = null; }
  return {
    v: 2, roomid: String(b.roomid || b.id || ''), tier: String(b.tier || ''), gameType: String(b.gameType || ''),
    turn: Number(b.turn) || 0, ended: !!b.ended,
    weather: String(b.weather || ''), pseudoWeather: (b.pseudoWeather || []).map(w => String(w && w[0] || '')),
    you: sideInfo(mine, b), opp: sideInfo(foe, b),
    my: b.myPokemon ? b.myPokemon.map((p, i) => serverInfo(p, i === 0 && activePP ? activePP : null)) : null,
    ppMax: ppMaxFor(b), ppNames: moveNames.length, megaAbility: megaAbilityFor(b)
  };
}

function tick() {
  let snap = null;
  try { snap = snapshot(); } catch (e) { snap = null; }
  const text = JSON.stringify(snap);
  if (text === last) return;
  last = text;
  window.postMessage({source: 'crc-bridge', snap: snap}, window.location.origin);
}

// The panel asks for a fresh copy when it starts, in case it loaded after the first post.
// It also sends the names of every move in the sets, which is plain public data.
window.addEventListener('message', function (ev) {
  if (ev.source !== window || !ev.data || ev.data.source !== 'crc-panel') return;
  if (ev.data.type === 'hello') { last = ''; tick(); }
  if (ev.data.type === 'moves' && Array.isArray(ev.data.names)) {
    moveNames = ev.data.names.filter(n => typeof n === 'string' && n.length > 0 && n.length <= 40).slice(0, 2000);
    megaNames = (Array.isArray(ev.data.megas) ? ev.data.megas : []).filter(n => typeof n === 'string' && n.length > 0 && n.length <= 40).slice(0, 500);
    ppMaxKey = ''; megaKey = ''; last = ''; tick();
  }
});
setInterval(tick, 500);
tick();
})();
