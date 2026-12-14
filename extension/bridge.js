// Champions Randbats Calc: page bridge.
// Runs inside the Showdown page itself (the "MAIN" world), because that is the only place the
// client's battle object can be read. It only reads. Every half second it copies the few fields
// the calculator needs into a plain object and posts it to the panel script.
(function () {
'use strict';
if (window.__crcBridgeLoaded) return;
window.__crcBridgeLoaded = true;

let last = '';

function findBattle() {
  // Classic client: a Backbone app with the open rooms on it.
  try {
    const a = window.app;
    if (a) {
      if (a.curRoom && a.curRoom.battle) return a.curRoom.battle;
      if (a.curSideRoom && a.curSideRoom.battle) return a.curSideRoom.battle;
    }
  } catch (e) { /* not the classic client */ }
  // Newer client: a global PS model.
  try {
    // eslint-disable-next-line no-undef
    const ps = typeof PS !== 'undefined' ? PS : window.PS;
    if (ps) {
      if (ps.room && ps.room.battle) return ps.room.battle;
      if (ps.panel && ps.panel.battle) return ps.panel.battle;
    }
  } catch (e) { /* not the new client */ }
  return null;
}

function monInfo(p) {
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
    item: String(p.item || ''), prevItem: String(p.prevItem || ''),
    ability: String(p.ability || ''), baseAbility: String(p.baseAbility || ''),
    volatiles: Object.keys(p.volatiles || {})
  };
}
function sideInfo(s) {
  if (!s) return null;
  const conditions = {};
  for (const k in (s.sideConditions || {})) conditions[k] = Number(s.sideConditions[k] && s.sideConditions[k][1]) || 1;
  return {name: String(s.name || ''), conditions, faintCounter: Number(s.faintCounter) || 0, active: monInfo(s.active && s.active[0])};
}
function serverInfo(p) {
  if (!p) return null;
  return {
    speciesForme: String(p.speciesForme || ''), level: Number(p.level) || 0,
    hp: Number(p.hp) || 0, maxhp: Number(p.maxhp) || 0, active: !!p.active, fainted: !!p.fainted,
    moves: (p.moves || []).map(String), item: String(p.item || ''),
    ability: String(p.ability || ''), baseAbility: String(p.baseAbility || '')
  };
}

function snapshot() {
  const b = findBattle();
  if (!b) return null;
  const mine = b.myPokemon && b.mySide ? b.mySide : b.nearSide;
  if (!mine) return null;
  const foe = mine.foe || (b.sides || []).find(s => s && s !== mine) || b.farSide;
  return {
    v: 1, roomid: String(b.roomid || b.id || ''), tier: String(b.tier || ''), gameType: String(b.gameType || ''),
    turn: Number(b.turn) || 0, ended: !!b.ended,
    weather: String(b.weather || ''), pseudoWeather: (b.pseudoWeather || []).map(w => String(w && w[0] || '')),
    you: sideInfo(mine), opp: sideInfo(foe),
    my: b.myPokemon ? b.myPokemon.map(serverInfo) : null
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
window.addEventListener('message', function (ev) {
  if (ev.source === window && ev.data && ev.data.source === 'crc-panel' && ev.data.type === 'hello') { last = ''; tick(); }
});
setInterval(tick, 500);
tick();
})();
