// Champions Randbats Calc: battle logic.
// Turns a snapshot of a Showdown battle into damage numbers. No DOM and no chrome.* calls in
// this file, so it can also be run in Node for testing.
(function (root) {
'use strict';

let calc = null, gen = null, toID = null;
let older = [];            // mainline generations, used for anything the Champions list lacks
let sets = new Map();

const WEATHER = {sunnyday: 'Sun', raindance: 'Rain', sandstorm: 'Sand', snowscape: 'Snow', snow: 'Snow', hail: 'Hail',
  desolateland: 'Harsh Sunshine', primordialsea: 'Heavy Rain', deltastream: 'Strong Winds'};
const TERRAIN = {electricterrain: 'Electric', grassyterrain: 'Grassy', psychicterrain: 'Psychic', mistyterrain: 'Misty'};
const WEATHER_BY_ABILITY = {'Drought': 'Sun', 'Drizzle': 'Rain', 'Sand Stream': 'Sand', 'Snow Warning': 'Snow'};
const BOOSTS = ['atk', 'def', 'spa', 'spd', 'spe'];
const STATUSES = ['slp', 'psn', 'brn', 'frz', 'par', 'tox'];

function init(calcLib, rows) {
  calc = calcLib; gen = calc.Generations.get(0); toID = calc.toID;
  older = [9, 8, 7].map(n => calc.Generations.get(n));
  patchStats();
  loadSets(rows);
}

// The library fixes Champions Pokemon at level 50, but random battles run the Level Clause Mod:
// each set has its own level and stats follow the mainline formula, where the first stat point
// is worth 4 EVs and every later one 8 (Showdown, data/mods/champions/scripts.ts statModify).
// The level rides along in the species overrides so it survives the copies the library makes.
function patchStats() {
  const proto = calc.Pokemon.prototype;
  if (proto.crcPatched) return;
  const plain = proto.calcStat;
  proto.calcStat = function (g, stat) {
    const lv = this.species.rbLevel;
    if (g.num !== 0 || !lv) return plain.call(this, g, stat);
    this.level = lv;
    const base = this.species.baseStats[stat], sp = this.evs[stat] || 0;
    const core = Math.floor((2 * base + 31 + Math.max(2 * sp - 1, 0)) * lv / 100);
    if (stat === 'hp') return base === 1 ? 1 : core + lv + 10;
    const mod = this.species.rbMods && this.species.rbMods[stat];
    return mod ? Math.floor((core + 5) * mod) : core + 5;
  };
  proto.crcPatched = true;
}

// Champions keeps adding Pokemon, moves and items faster than the calc library is released.
// Look in the Champions data first, then fall back to the mainline data the library also ships.
function dex(kind, idOrName) {
  if (!idOrName) return null;
  const id = toID(idOrName);
  const own = gen[kind].get(id);
  if (own) return {data: own, native: true};
  for (const g of older) { const d = g[kind].get(id); if (d) return {data: d, native: false}; }
  return null;
}
function speciesData(name) { const d = dex('species', name); return d ? d.data : null; }
function exists(name) { return !!speciesData(name); }
function isMega(name) { return /-Mega(-[XYZ])?$/.test(name); }
function loadSets(rows) {
  const next = new Map();
  (rows || []).forEach(row => {
    if (row && row.name && row.roles && (row.name === 'Aegislash' || exists(row.name))) next.set(row.name, row);
  });
  if (next.size) sets = next;
  return sets.size;
}
// Accepts either the page's array form or the pkmn/randbats object form.
function normalizeSets(data) {
  if (Array.isArray(data)) return data;
  return Object.keys(data || {}).map(name => Object.assign({name}, data[name]));
}

function moveName(idOrName) { const m = dex('moves', idOrName); return m ? m.data.name : null; }
function itemName(idOrName) { const m = dex('items', idOrName); return m ? m.data.name : ''; }
function abilityName(idOrName) { const m = dex('abilities', idOrName); return m ? m.data.name : ''; }

// The set a Mega evolves from, e.g. Charizard-Mega-X -> Charizard, Floette-Mega -> Floette-Eternal.
function baseOf(name) {
  if (!isMega(name)) return name;
  const stripped = name.replace(/-Mega(-[XYZ])?$/, '');
  if (sets.has(stripped) || !exists(name)) return stripped;
  const b = speciesData(name).baseSpecies;
  return b && (sets.has(b) || !exists(stripped)) ? b : stripped;
}
function family(name) {
  const base = baseOf(name), out = [];
  sets.forEach((_, n) => { if (baseOf(n) === base) out.push(n); });
  return out;
}
// Battle forme name -> the set it was generated from.
function resolveSetName(forme) {
  if (!forme) return null;
  if (sets.has(forme)) return forme;
  const sp = speciesData(forme);
  if (sp && sp.baseSpecies && sets.has(sp.baseSpecies)) return sp.baseSpecies;
  const parts = forme.split('-');
  while (parts.length > 1) { parts.pop(); if (sets.has(parts.join('-'))) return parts.join('-'); }
  const id = toID(forme);
  for (const n of sets.keys()) if (toID(n) === id) return n;
  return null;
}

function megaAbility(setName) {
  const sp = speciesData(setName);
  return sp && sp.abilities && sp.abilities[0] ? sp.abilities[0] : '';
}
function spFor(entry, roleName) {
  const sp = {hp: 11, atk: 11, def: 11, spa: 11, spd: 11, spe: 11};
  const role = roleName && entry.roles[roleName];
  return Object.assign(sp, (role ? role.evs : entry.evs) || {});
}
function has(list, value) { const id = toID(value); return (list || []).some(x => toID(x) === id); }

// Which sets an opposing Pokemon could be. A base forme can still be hiding a Mega set,
// but each set has its own level, so the level shown in battle usually settles it.
function candidates(mon) {
  const forme = mon.speciesForme || mon.baseForme;
  if (isMega(forme) && sets.has(forme)) return [forme];
  const start = resolveSetName(forme) || resolveSetName(mon.baseForme);
  if (!start) return [];
  let fam = family(start);
  const byLevel = fam.filter(n => sets.get(n).level === mon.level);
  if (byLevel.length) fam = byLevel;
  const item = mon.item || mon.prevItem;
  if (item) {
    const byItem = fam.filter(n => Object.values(sets.get(n).roles).some(r => has(r.items || sets.get(n).items, item)));
    if (byItem.length) fam = byItem;
  }
  return fam.sort((a, b) => (isMega(a) ? 1 : 0) - (isMega(b) ? 1 : 0));
}

function rolesMatching(entry, moves, item, ability) {
  const names = Object.keys(entry.roles);
  const test = (checkItem, checkAbility) => names.filter(r => {
    const role = entry.roles[r];
    if (!moves.every(m => has(role.moves, m))) return false;
    if (checkItem && item && !has(role.items || entry.items, item)) return false;
    if (checkAbility && ability && !has(role.abilities || entry.abilities, ability)) return false;
    return true;
  });
  let ok = test(true, true);
  if (!ok.length) ok = test(false, false);
  return ok.length ? {roles: ok, exact: true} : {roles: names, exact: false};
}
function uniq(list) { return list.filter((x, i) => x && list.indexOf(x) === i); }

// Everything we can say about a Pokemon whose set we cannot see.
function hiddenModel(mon, override) {
  override = override || {};
  const cands = candidates(mon);
  if (!cands.length) return null;
  const setName = cands.includes(override.set) ? override.set : cands[0];
  const entry = sets.get(setName);
  const megaSet = isMega(setName);
  const megaNow = megaSet && isMega(mon.speciesForme || '');
  const revealed = uniq((mon.moveTrack || []).filter(n => n && n.charAt(0) !== '*').map(moveName));
  const itemSeen = itemName(mon.item), itemLost = !itemSeen && !!mon.prevItem;
  const abilitySeen = megaSet ? '' : abilityName(mon.ability || mon.baseAbility);
  const match = rolesMatching(entry, revealed, itemSeen || itemName(mon.prevItem), abilitySeen);
  const roles = match.roles.includes(override.role) ? [override.role] : match.roles;

  const moves = [];
  revealed.forEach(m => moves.push({name: m, role: roles.find(r => has(entry.roles[r].moves, m)) || roles[0], revealed: true}));
  if (revealed.length < 4) {
    roles.forEach(r => entry.roles[r].moves.forEach(m => {
      const n = moveName(m);
      if (n && !moves.some(x => x.name === n)) moves.push({name: n, role: r, revealed: false});
    }));
  }
  const items = uniq([].concat(...roles.map(r => entry.roles[r].items || entry.items || [])).map(itemName));
  const abilities = megaSet ? [megaAbility(setName)] : uniq([].concat(...roles.map(r => entry.roles[r].abilities || entry.abilities || [])).map(abilityName));
  let item = itemSeen;
  if (!itemSeen && !itemLost) item = items.includes(override.item) || override.item === '' ? override.item : (items[0] || '');
  let ability = megaSet ? megaAbility(setName) : abilitySeen;
  if (!ability) ability = abilities.includes(override.ability) ? override.ability : (abilities[0] || '');

  return {
    hidden: true, setName, entry, candidates: cands, megaSet, megaNow,
    roles, fitRoles: match.roles, allRoles: Object.keys(entry.roles), roleLocked: roles.length === 1 && override.role === roles[0], rolesExact: match.exact,
    moves, items, abilities, item, ability,
    itemKnown: !!itemSeen, itemLost, abilityKnown: megaSet || !!abilitySeen,
    defaultRole: roles[0]
  };
}

// Your own Pokemon: the server tells us the exact moves, item and ability.
function ownModel(mon, server) {
  const item = itemName(server.item);
  const start = resolveSetName(mon.speciesForme) || resolveSetName(mon.baseForme) || resolveSetName(server.speciesForme);
  if (!start) return null;
  let fam = family(start);
  let setName = null;
  if (isMega(mon.speciesForme || '') && sets.has(mon.speciesForme)) setName = mon.speciesForme;
  if (!setName && item) setName = fam.find(n => isMega(n) && Object.values(sets.get(n).roles).some(r => has(r.items || sets.get(n).items, item))) || null;
  if (!setName) {
    const plain = fam.filter(n => !isMega(n));
    setName = plain.find(n => sets.get(n).level === mon.level) || plain[0] || fam[0];
  }
  const entry = sets.get(setName);
  const megaSet = isMega(setName);
  const moves = uniq((server.moves || []).map(moveName));
  const match = rolesMatching(entry, moves, '', '');
  const role = match.roles[0];
  return {
    hidden: false, setName, entry, candidates: [setName], megaSet, megaNow: megaSet && isMega(mon.speciesForme || ''),
    roles: [role], allRoles: Object.keys(entry.roles), rolesExact: match.exact,
    moves: moves.map(m => ({name: m, role, revealed: true})),
    items: [item], abilities: [], item,
    ability: megaSet ? megaAbility(setName) : abilityName(server.ability || server.baseAbility),
    itemKnown: true, itemLost: false, abilityKnown: true, defaultRole: role
  };
}

// The forme whose stats the calculation should use right now.
function calcForme(model, mon, attacking) {
  const cur = mon.speciesForme || '';
  if (model.setName === 'Aegislash') {
    if (/Blade/.test(cur) && exists('Aegislash-Blade')) return 'Aegislash-Blade';
    if (exists('Aegislash-Both')) return 'Aegislash-Both';
    return attacking ? 'Aegislash-Blade' : 'Aegislash-Shield';
  }
  if (model.megaSet) return model.setName;          // assume it Mega Evolves before anything lands
  if (exists(cur) && resolveSetName(cur) === model.setName) return cur;   // Palafin-Hero, Mimikyu-Busted...
  return model.setName;
}

// Items and abilities added to Champions after the bundled library was released. Each is a flat
// multiplier in the real formula, so until the library knows them it is applied to the stat here.
// A library that lists the item or ability handles it itself and these are skipped.
function statMods(model, mon) {
  const mods = {};
  const item = model.item, ability = model.ability;
  if (item && !gen.items.get(toID(item))) {
    if (item === 'Choice Band') mods.atk = 1.5;
    if (item === 'Choice Specs') mods.spa = 1.5;
    if (item === 'Assault Vest') mods.spd = 1.5;
  }
  if (ability === 'Slow Start' && (mon.volatiles || []).includes('slowstart')) mods.atk = (mods.atk || 1) * 0.5;
  return mods;
}
function buildMon(model, mon, side, roleName, attacking) {
  const boosts = {};
  BOOSTS.forEach(b => { boosts[b] = Math.max(-6, Math.min(6, (mon.boosts && mon.boosts[b]) || 0)); });
  const forme = calcForme(model, mon, attacking);
  const found = dex('species', forme);
  const overrides = Object.assign({}, found && !found.native ? found.data : {}, {rbLevel: mon.level || model.entry.level, rbMods: statMods(model, mon)});
  const p = new calc.Pokemon(gen, forme, {
    overrides,
    evs: spFor(model.entry, roleName || model.defaultRole), nature: 'Serious',
    ability: model.ability || undefined, item: model.item || undefined,
    status: STATUSES.includes(mon.status) ? mon.status : '',
    boosts,
    abilityOn: (mon.volatiles || []).includes('flashfire'),
    alliesFainted: Math.min(5, (side && side.faintCounter) || 0)
  });
  const max = p.maxHP();
  const ratio = mon.maxhp > 0 ? mon.hp / mon.maxhp : 1;
  p.originalCurHP = mon.maxhp === max ? Math.max(1, Math.min(max, mon.hp)) : Math.max(1, Math.min(max, Math.round(max * ratio)));
  return p;
}

function sideObj(side) {
  const c = (side && side.conditions) || {};
  // Hazards are left out on purpose: a Pokemon already on the field has taken that damage.
  return {isReflect: !!c.reflect, isLightScreen: !!c.lightscreen, isAuroraVeil: !!c.auroraveil, isTailwind: !!c.tailwind};
}
function fieldFor(snap, attSide, defSide, extraWeather) {
  const pw = (snap.pseudoWeather || []).map(n => toID(n));
  const terrainId = pw.find(n => TERRAIN[n]);
  return new calc.Field({
    gameType: 'Singles',
    weather: WEATHER[toID(snap.weather || '')] || extraWeather || undefined,
    terrain: terrainId ? TERRAIN[terrainId] : undefined,
    isGravity: pw.includes('gravity'),
    attackerSide: sideObj(attSide), defenderSide: sideObj(defSide)
  });
}

// The same idea for moves: borrow the mainline entry when Champions lacks one, and apply the
// power changes the bundled library does not know yet (values from the library's newer source).
function moveOverrides(name, attacker) {
  const found = dex('moves', name);
  if (!found) return undefined;
  const data = found.data;
  let power = data.basePower || 0, changed = false;
  const lacksAbility = attacker.ability && !gen.abilities.get(toID(attacker.ability));
  if (!found.native && name === 'Dragon Energy') { power = Math.max(1, Math.floor(150 * attacker.curHP() / attacker.maxHP())); changed = true; }
  if (lacksAbility && power) {
    if (attacker.ability === 'Toxic Boost' && data.category === 'Physical' && (attacker.status === 'psn' || attacker.status === 'tox')) { power *= 2; changed = true; }
    if (attacker.ability === "Dragon's Maw" && data.type === 'Dragon') { power = Math.round(power * 1.5); changed = true; }
    if (attacker.ability === 'Transistor' && data.type === 'Electric') { power = Math.round(power * 1.3); changed = true; }
  }
  if (found.native && !changed) return undefined;
  return Object.assign({}, found.native ? {} : data, changed ? {basePower: power} : {});
}
function runMove(attacker, defender, move, field) {
  const out = {name: move.name, revealed: !!move.revealed};
  try {
    const m = new calc.Move(gen, move.name, {ability: attacker.ability, item: attacker.item, species: attacker.name, overrides: moveOverrides(move.name, attacker)});
    const r = calc.calculate(gen, attacker, defender, m, field);
    const range = r.range();
    out.type = r.move.type; out.category = r.move.category; out.bp = r.move.bp; out.hits = r.move.hits;
    out.min = range[0]; out.max = range[1];
    out.maxHP = r.defender.maxHP(); out.curHP = r.defender.curHP();
    out.spe = [r.attacker.stats.spe, r.defender.stats.spe];
    out.ko = ''; out.desc = '';
    if (out.max > 0) {   // the library logs to the console when asked about a move that does nothing
      try { out.ko = r.kochance(false).text || ''; } catch (e) { out.ko = ''; }
      try { out.desc = r.fullDesc('%', false); } catch (e) { out.desc = ''; }
    }
  } catch (err) {
    out.error = String((err && err.message) || err);
  }
  return out;
}
function sortMoves(rows) {
  const dmg = rows.filter(m => m.error || m.category !== 'Status').sort((a, b) => (b.max || 0) - (a.max || 0));
  const status = rows.filter(m => !m.error && m.category === 'Status');
  return {damaging: dmg, status: status};
}

function supported(snap) {
  if (!snap) return false;
  const id = String(snap.roomid || '').toLowerCase(), tier = String(snap.tier || '').toLowerCase();
  if (snap.gameType && snap.gameType !== 'singles') return false;
  if (/doubles/.test(id) || /doubles/.test(tier)) return false;
  return /gen9championsrandombattle/.test(id) || (/champions/.test(tier) && /random battle/.test(tier));
}

// snapshot (from bridge.js) + your manual choices for the opponent -> everything the panel shows.
function compute(snap, override) {
  if (!supported(snap)) return {state: 'unsupported'};
  const youSide = snap.you, oppSide = snap.opp;
  const a = youSide && youSide.active, b = oppSide && oppSide.active;
  if (!a || !b || a.fainted || b.fainted || !(a.hp > 0) || !(b.hp > 0)) return {state: 'waiting', turn: snap.turn, ended: snap.ended};

  const server = (snap.my || []).find(p => p && p.active);
  const you = server ? ownModel(a, server) : hiddenModel(a, {});
  const opp = hiddenModel(b, override);
  if (!you || !opp) return {state: 'unknown', missing: !you ? a.speciesForme : b.speciesForme, turn: snap.turn};

  // A Mega that has not evolved yet will bring its weather with it.
  let extraWeather;
  [you, opp].forEach(m => { if (m.megaSet && !m.megaNow && WEATHER_BY_ABILITY[m.ability]) extraWeather = WEATHER_BY_ABILITY[m.ability]; });

  const fieldYou = fieldFor(snap, youSide, oppSide, extraWeather), fieldOpp = fieldFor(snap, oppSide, youSide, extraWeather);
  const oppDef = buildMon(opp, b, oppSide, opp.defaultRole, false);
  const youDef = buildMon(you, a, youSide, you.defaultRole, false);

  const yourRows = you.moves.map(m => runMove(buildMon(you, a, youSide, m.role, true), oppDef, m, fieldYou));
  const oppRows = opp.moves.map(m => runMove(buildMon(opp, b, oppSide, m.role, true), youDef, m, fieldOpp));

  // Speed, including the Choice Scarf the opponent might be hiding.
  const pw = (snap.pseudoWeather || []).map(n => toID(n));
  const trickRoom = pw.includes('trickroom');
  let speed = null;
  const mine = yourRows.find(r => r.spe), theirs = oppRows.find(r => r.spe);
  if (mine) speed = {you: mine.spe[0], opp: mine.spe[1], trickRoom};
  else if (theirs) speed = {you: theirs.spe[1], opp: theirs.spe[0], trickRoom};
  if (speed && theirs && !opp.itemKnown && !opp.itemLost && opp.items.includes('Choice Scarf') && opp.item !== 'Choice Scarf') {
    const scarfed = Object.assign({}, opp, {item: 'Choice Scarf'});
    const p2 = runMove(buildMon(scarfed, b, oppSide, opp.defaultRole, true), youDef, {name: theirs.name}, fieldOpp);
    if (p2.spe) speed.oppScarf = p2.spe[0];
  }

  return {
    state: 'ok', turn: snap.turn, ended: snap.ended, isPlayer: !!server,
    oppKey: (snap.roomid || '') + '|' + (b.ident || b.name || b.speciesForme),
    you: {name: a.speciesForme, level: a.level, setName: you.setName, item: you.item, ability: you.ability, moves: sortMoves(yourRows)},
    opp: {
      name: b.speciesForme, level: b.level, setName: opp.setName, candidates: opp.candidates,
      roles: opp.roles, fitRoles: opp.fitRoles, allRoles: opp.allRoles, roleLocked: !!opp.roleLocked, rolesExact: opp.rolesExact,
      item: opp.item, items: opp.items, itemKnown: opp.itemKnown, itemLost: opp.itemLost,
      ability: opp.ability, abilities: opp.abilities, abilityKnown: opp.abilityKnown,
      revealedCount: opp.moves.filter(m => m.revealed).length,
      moves: sortMoves(oppRows)
    },
    speed
  };
}

root.CRC = {init, loadSets, normalizeSets, compute, supported, setCount: () => sets.size};
})(typeof globalThis !== 'undefined' ? globalThis : this);
