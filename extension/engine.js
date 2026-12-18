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
const TERRAIN_BY_ABILITY = {'Electric Surge': 'Electric', 'Grassy Surge': 'Grassy', 'Psychic Surge': 'Psychic', 'Misty Surge': 'Misty'};
// Abilities that take no damage from one type of move. The library has its own rule for the ones it
// lists; this table only covers one it does not list yet (Storm Drain, as of 0.12.0).
const ABSORB = {'Storm Drain': 'Water', 'Water Absorb': 'Water', 'Dry Skin': 'Water', 'Volt Absorb': 'Electric', 'Lightning Rod': 'Electric',
  'Motor Drive': 'Electric', 'Flash Fire': 'Fire', 'Well-Baked Body': 'Fire', 'Sap Sipper': 'Grass', 'Earth Eater': 'Ground'};
// Abilities that let an attack ignore the target's ability (Sturdy, Disguise, Storm Drain...).
const BREAKERS = ['Mold Breaker', 'Teravolt', 'Turboblaze'];
// Moves that take half of the HP the target has left. The library returns no damage for them.
const HALVERS = ['superfang', 'naturesmadness', 'ruination'];
// Stands in for Protean or Libero once it has been used up, so the library stops adding its bonus.
// Pressure changes nothing about damage.
const SPENT_ABILITY = 'Pressure';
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
    const mod = stat === 'hp' ? 0 : this.species.rbMods && this.species.rbMods[stat];
    // A transformed Pokemon carries the stats it copied (and its own HP), not ones worked out from its level.
    const fixed = this.species.rbStats && this.species.rbStats[stat];
    if (fixed > 0) return mod ? Math.floor(fixed * mod) : fixed;
    const base = this.species.baseStats[stat], sp = this.evs[stat] || 0;
    const core = Math.floor((2 * base + 31 + Math.max(2 * sp - 1, 0)) * lv / 100);
    if (stat === 'hp') return base === 1 ? 1 : core + lv + 10;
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
let allMoves = [];
let setInfo = {count: 0, skipped: [], unknown: {moves: [], items: [], abilities: []}};
function loadSets(rows) {
  const next = new Map();
  // Anything the bundled calc library has never heard of, so the panel can say so instead of
  // quietly leaving it out.
  const skipped = [], moves = new Set(), items = new Set(), abilities = new Set();
  (rows || []).forEach(row => {
    if (!row || !row.name || !row.roles) return;
    if (row.name !== 'Aegislash' && !exists(row.name)) { skipped.push(row.name); return; }
    next.set(row.name, row);
    (row.items || []).forEach(x => { if (!dex('items', x)) items.add(x); });
    (row.abilities || []).forEach(x => { if (!dex('abilities', x)) abilities.add(x); });
    Object.values(row.roles).forEach(role => {
      (role.moves || []).forEach(x => { if (!dex('moves', x)) moves.add(x); });
      (role.items || []).forEach(x => { if (!dex('items', x)) items.add(x); });
      (role.abilities || []).forEach(x => { if (!dex('abilities', x)) abilities.add(x); });
    });
  });
  if (!next.size) return 0;
  sets = next;
  setInfo = {count: sets.size, skipped, unknown: {moves: [...moves], items: [...items], abilities: [...abilities]}};
  const every = new Set();
  sets.forEach(row => Object.values(row.roles).forEach(role => (role.moves || []).forEach(x => every.add(x))));
  allMoves = [...every].sort();
  return sets.size;
}
// What changed between two copies of the sets. Key order is ignored, because upstream does not
// keep roles in a fixed order.
function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
function diffSets(before, after) {
  const A = new Map((before || []).map(r => [r.name, r])), B = new Map((after || []).map(r => [r.name, r]));
  const out = {added: [], removed: [], changed: 0, levels: 0};
  B.forEach((row, name) => {
    const old = A.get(name);
    if (!old) { out.added.push(name); return; }
    if (stable(old) !== stable(row)) { out.changed++; if (old.level !== row.level) out.levels++; }
  });
  A.forEach((_, name) => { if (!B.has(name)) out.removed.push(name); });
  return out;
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

// A Mega's ability. Showdown's own data wins when the page has sent it; the bundled library is
// the fallback, and for the newest Megas that can be a placeholder.
let liveMega = {};
function megaAbility(setName) {
  if (liveMega[setName]) return abilityLabel(liveMega[setName]);
  const sp = speciesData(setName);
  return sp && sp.abilities && sp.abilities[0] ? sp.abilities[0] : '';
}
// An ability's proper name, or the text as given when the bundled library does not know it yet.
function abilityLabel(x) { return x ? (abilityName(x) || String(x)) : ''; }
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
// A Pokemon that can Mega Evolve but has not done so yet is calculated in its base forme, which is
// what is actually on the field. ctx.forme: 'mega' or 'base' when you picked one in the panel.
// ctx.forme can also name the Mega set itself, for a species with more than one Mega.
function wantsMega(megaSet, megaNow, ctx) {
  if (!megaSet) return false;
  if (megaNow) return true;
  return !!(ctx && ctx.forme && ctx.forme !== 'base');
}
// Every Mega this species has a set for, whatever its level, so the panel can always offer it.
// An item already seen rules a Mega out unless it is that Mega's stone; so does a lost item,
// because a Mega Stone cannot be removed.
function megaChoices(mon) {
  if (isMega(mon.speciesForme || '')) return [];
  const start = resolveSetName(mon.speciesForme) || resolveSetName(mon.baseForme);
  if (!start) return [];
  let megas = family(start).filter(isMega);
  if (!mon.item && mon.prevItem) return [];
  if (mon.item) megas = megas.filter(n => Object.values(sets.get(n).roles).some(r => has(r.items || sets.get(n).items, mon.item)));
  return megas;
}
function megaLabel(setName, count) {
  const m = /-Mega(?:-([XYZ]))?$/.exec(setName);
  return count > 1 && m && m[1] ? 'Mega ' + m[1] : 'Mega';
}
function hiddenModel(mon, override, ctx) {
  override = override || {};
  const cands = candidates(mon);
  if (!cands.length) return null;
  let setName = cands.includes(override.set) ? override.set : cands[0];
  // Asking for the Mega switches to that Mega's set, even when the level points at the regular set.
  const megas = megaChoices(mon), want = ctx && ctx.forme;
  if (want && want !== 'base' && megas.length) {
    if (megas.includes(want)) setName = want;
    else if (!isMega(setName)) setName = megas.find(n => sets.get(n).level === mon.level) || megas[0];
  }
  const entry = sets.get(setName);
  const megaSet = isMega(setName);
  const megaNow = megaSet && isMega(mon.speciesForme || '');
  const useMega = wantsMega(megaSet, megaNow, ctx);
  // The level in battle tells the sets apart. If no Mega set has this level, say so when Mega is picked.
  const offLevel = megas.length && !megas.some(n => sets.get(n).level === mon.level) ? {level: mon.level, megaLevels: uniq(megas.map(n => sets.get(n).level))} : null;
  const megaOptions = megas.map(n => ({set: n, label: megaLabel(n, megas.length)}));
  const revealed = uniq((mon.moveTrack || []).filter(n => n && n.charAt(0) !== '*').map(moveName));
  const itemSeen = itemName(mon.item), itemLost = !itemSeen && !!mon.prevItem;
  // What it has right now, as Showdown tracks it: the Mega's ability after it evolves, a traced or
  // swapped ability while it stays in, and its own again once it has switched out.
  const abilityNow = abilityLabel(mon.ability);
  // What it was generated with, for telling its sets apart. After evolving that is no longer known.
  const abilityBase = megaNow ? '' : abilityName(mon.baseAbility || mon.ability);
  const abilitySeen = megaNow ? abilityNow : (abilityNow || abilityBase);
  const match = rolesMatching(entry, revealed, itemSeen || itemName(mon.prevItem), abilityBase);
  const roles = match.roles.includes(override.role) ? [override.role] : match.roles;

  const moves = [];
  revealed.forEach(m => moves.push({name: m, role: roles.find(r => has(entry.roles[r].moves, m)) || roles[0], revealed: true}));
  if (revealed.length < 4) {
    roles.forEach(r => entry.roles[r].moves.forEach(m => {
      const n = moveName(m);
      if (n && !moves.some(x => x.name === n)) moves.push({name: n, role: r, revealed: false});
    }));
  }
  // Upstream lists roles in no fixed order, so sort the possible items by the set's own item list.
  // Otherwise the default guess, and every number that depends on it, could change between updates.
  const order = (entry.items || []).map(itemName);
  const rank = x => { const i = order.indexOf(x); return i < 0 ? order.length : i; };
  const items = uniq([].concat(...roles.map(r => entry.roles[r].items || entry.items || [])).map(itemName)).sort((x, y) => rank(x) - rank(y));
  const abilities = useMega ? [megaAbility(setName)] : uniq([].concat(...roles.map(r => entry.roles[r].abilities || entry.abilities || [])).map(abilityName));
  let item = itemSeen;
  if (!itemSeen && !itemLost) item = items.includes(override.item) || override.item === '' ? override.item : (items[0] || '');
  // On a Mega that has evolved, what Showdown shows beats the data. One that has not evolved yet
  // (you picked Mega to look ahead) can only use the data.
  let ability = megaNow ? (abilitySeen || megaAbility(setName)) : useMega ? megaAbility(setName) : abilitySeen;
  if (!ability) ability = abilities.includes(override.ability) ? override.ability : (abilities[0] || '');

  return {
    hidden: true, setName, entry, candidates: cands, megaSet, megaNow, useMega, megaOptions, megaOffLevel: offLevel,
    roles, fitRoles: match.roles, allRoles: Object.keys(entry.roles), roleLocked: roles.length === 1 && override.role === roles[0], rolesExact: match.exact,
    moves, items, abilities, item, ability,
    itemKnown: !!itemSeen, itemLost, abilityKnown: useMega || !!abilitySeen,
    defaultRole: roles[0]
  };
}

// Your own Pokemon: the server tells us the exact moves, item and ability.
function ownModel(mon, server, ctx) {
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
  const megaNow = megaSet && isMega(mon.speciesForme || '');
  const useMega = wantsMega(megaSet, megaNow, ctx);
  const moves = uniq((server.moves || []).map(moveName));
  const match = rolesMatching(entry, moves, '', '');
  const role = match.roles[0];
  return {
    hidden: false, setName, entry, candidates: [setName], megaSet, megaNow, useMega,
    roles: [role], allRoles: Object.keys(entry.roles), rolesExact: match.exact,
    moves: moves.map(m => ({name: m, role, revealed: true})),
    items: [item], abilities: [], item,
    // Your own Pokemon: the ability it has at this moment. Showdown's battle view knows about Trace
    // and similar changes first; otherwise the server's own record is used.
    ability: !megaNow && useMega ? megaAbility(setName)
      : (abilityLabel(mon.ability) || abilityLabel(server.ability) || abilityLabel(server.baseAbility) || (megaNow ? megaAbility(setName) : '')),
    itemKnown: true, itemLost: false, abilityKnown: true, defaultRole: role
  };
}

// Transform and Imposter. The user keeps its own HP, level and item, and copies everything else
// from the target as it stood at that moment: the other five stats, typing, ability and moves
// (5 PP each). Stat stages are copied too; Showdown's client already reports those.
// self: this Pokemon's own model (Ditto's set). target: the copied Pokemon's model.
// mon: the Pokemon as the battle shows it now. asItself: the same Pokemon under its own name.
function transformModel(self, mon, asItself, target, targetMon, forme, side, exactMoves) {
  if (!exists(forme)) return null;
  const plain = m => Object.assign({}, m, {boosts: {}, status: '', volatiles: [], fainted: false, hp: 100, maxhp: 100});
  const own = buildMon(self, plain(asItself), side, self.defaultRole, false);
  // The copy takes the target's bare stats, so the target's item must not leak into them.
  const copied = buildMon(Object.assign({}, target, {item: ''}), plain(targetMon), side, target.defaultRole, false);
  const stats = {hp: own.rawStats.hp};
  BOOSTS.forEach(b => { stats[b] = copied.rawStats[b]; });
  const used = (mon.moveTrack || []).filter(n => n && n.charAt(0) === '*').map(n => moveName(n.slice(1)));
  const ability = abilityName(mon.ability) || target.ability;
  return Object.assign({}, self, {
    megaSet: false, megaNow: false, useMega: false,
    moves: target.moves.map(m => ({name: m.name, role: self.defaultRole, revealed: exactMoves || !!m.revealed || used.includes(m.name)})),
    ability, abilities: [ability], abilityKnown: true,
    transform: {forme, stats, into: forme}
  });
}

// The forme whose stats the calculation should use right now.
function calcForme(model, mon, attacking) {
  if (model.transform) return model.transform.forme;
  const cur = mon.speciesForme || '';
  if (model.setName === 'Aegislash') {
    if (/Blade/.test(cur) && exists('Aegislash-Blade')) return 'Aegislash-Blade';
    if (exists('Aegislash-Both')) return 'Aegislash-Both';
    return attacking ? 'Aegislash-Blade' : 'Aegislash-Shield';
  }
  if (model.megaSet) {
    if (model.useMega) return model.setName;        // it Mega Evolves before anything lands
    return exists(cur) && !isMega(cur) ? cur : baseOf(model.setName);
  }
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
  // Slow Start halves Attack and Speed for the first five turns on the field.
  if (ability === 'Slow Start' && (mon.volatiles || []).includes('slowstart')) { mods.atk = (mods.atk || 1) * 0.5; mods.spe = 0.5; }
  return mods;
}
// Protean and Libero change the user's type once per stay on the field (Showdown, data/abilities.ts).
// After that the Pokemon keeps the type it took, and only moves of that type get the same-type bonus.
// The library gives the bonus to every move, so once the type has changed the ability is left out.
function typeShiftSpent(model, mon) {
  return (model.ability === 'Protean' || model.ability === 'Libero') && (mon.volatiles || []).includes('typechange');
}
// Unburden doubles Speed once the item is gone, for as long as the Pokemon stays in. Showdown marks a
// lost item with 'itemremoved' and clears the mark when the Pokemon switches, which ends the boost.
function unburdened(model, mon) {
  return model.ability === 'Unburden' && !model.item && (mon.volatiles || []).includes('itemremoved');
}
// Charge (the move, Electromorphosis or Wind Power): the next Electric move does double damage.
function charged(mon) { return (mon.volatiles || []).includes('charge'); }
function buildMon(model, mon, side, roleName, attacking) {
  const boosts = {};
  BOOSTS.forEach(b => { boosts[b] = Math.max(-6, Math.min(6, (mon.boosts && mon.boosts[b]) || 0)); });
  const forme = calcForme(model, mon, attacking);
  const found = dex('species', forme);
  const overrides = Object.assign({}, found && !found.native ? found.data : {}, {rbLevel: mon.level || model.entry.level, rbMods: statMods(model, mon)});
  if (model.transform) overrides.rbStats = model.transform.stats;
  // Use the typing Showdown reports for the Pokemon as it stands (Protean, Soak, Roost...). Not when
  // looking ahead to a Mega that has not evolved yet: what Showdown shows then is the base forme.
  // The library works with two types, so a third one added by a move is left out.
  if (!(model.useMega && !model.megaNow)) {
    const live = uniq((mon.types || []).map(t => { const d = gen.types.get(toID(t)); return d ? d.name : ''; })).slice(0, 2);
    // The library lays these over the species' own types slot by slot, so a Pokemon that drops from
    // two types to one (Protean, Soak, Roost) would keep its old second type. '???' fills that slot:
    // it is neutral to everything and matches no move.
    const own = (found && found.data.types) || [];
    if (live.length) overrides.types = live.length < own.length ? live.concat('???') : live;
  }
  const p = new calc.Pokemon(gen, forme, {
    overrides,
    evs: spFor(model.entry, roleName || model.defaultRole), nature: 'Serious',
    ability: typeShiftSpent(model, mon) ? SPENT_ABILITY : (model.ability || undefined), item: model.item || undefined,
    status: STATUSES.includes(mon.status) ? mon.status : '',
    boosts,
    abilityOn: (mon.volatiles || []).includes('flashfire') || unburdened(model, mon),
    alliesFainted: Math.min(5, (side && side.faintCounter) || 0)
  });
  p.crcHits = Math.max(0, Number(mon.timesAttacked) || 0);                     // hits taken, as Showdown counts them
  const max = p.maxHP();
  if (mon.fainted || !(mon.hp > 0)) { p.originalCurHP = max; return p; }      // a fainted Pokemon is shown at full HP
  const ratio = mon.maxhp > 0 ? mon.hp / mon.maxhp : 1;
  p.originalCurHP = mon.maxhp === max ? Math.max(1, Math.min(max, mon.hp)) : Math.max(1, Math.min(max, Math.round(max * ratio)));
  return p;
}

const SCREENS = ['reflect', 'lightscreen', 'auroraveil'];
function screenOn(side, key, ov) {
  const real = !!((side && side.conditions) || {})[key];
  return ov && ov[key] !== undefined ? !!ov[key] : real;
}
function sideObj(side, incoming, ov) {
  const c = (side && side.conditions) || {};
  const out = {isReflect: screenOn(side, 'reflect', ov), isLightScreen: screenOn(side, 'lightscreen', ov), isAuroraVeil: screenOn(side, 'auroraveil', ov), isTailwind: !!c.tailwind};
  // A Pokemon already on the field has taken its hazard damage. One you are thinking of
  // bringing in has not, so hazards count for it.
  if (incoming) { out.isSR = !!c.stealthrock; out.spikes = Math.max(0, Math.min(3, c.spikes || 0)); }
  return out;
}
// What the battle says the weather and terrain are, and what the panel should use instead if
// you picked something by hand (fo.weather / fo.terrain: undefined = follow the battle, '' = none).
function fieldState(snap, extraWeather, fo, extraTerrain) {
  fo = fo || {};
  const pw = (snap.pseudoWeather || []).map(n => toID(n));
  const terrainId = pw.find(n => TERRAIN[n]);
  const battleWeather = WEATHER[toID(snap.weather || '')] || extraWeather || '';
  // A terrain that a Mega will set as it evolves replaces whatever terrain is up now.
  const battleTerrain = extraTerrain || (terrainId ? TERRAIN[terrainId] : '');
  return {
    pw, battleWeather, battleTerrain,
    weather: fo.weather !== undefined ? fo.weather : battleWeather, weatherAuto: fo.weather === undefined,
    terrain: fo.terrain !== undefined ? fo.terrain : battleTerrain, terrainAuto: fo.terrain === undefined
  };
}
function fieldFor(fs, attSide, defSide, attIncoming, defIncoming, attOv, defOv, attCharged) {
  return new calc.Field({
    gameType: 'Singles',
    weather: fs.weather || undefined,
    terrain: fs.terrain || undefined,
    isGravity: fs.pw.includes('gravity'),
    attackerSide: Object.assign(sideObj(attSide, attIncoming, attOv), {isCharge: !!attCharged}), defenderSide: sideObj(defSide, defIncoming, defOv)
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
  // Rage Fist grows by 50 for every hit taken, up to 350. The library has no rule for it. The count
  // comes from Showdown's client, which in Champions resets it when the Pokemon switches out.
  if (name === 'Rage Fist' && attacker.crcHits > 0) { power = Math.min(350, 50 + 50 * attacker.crcHits); changed = true; }
  if (lacksAbility && power) {
    if (attacker.ability === 'Toxic Boost' && data.category === 'Physical' && (attacker.status === 'psn' || attacker.status === 'tox')) { power *= 2; changed = true; }
    if (attacker.ability === "Dragon's Maw" && data.type === 'Dragon') { power = Math.round(power * 1.5); changed = true; }
    if (attacker.ability === 'Transistor' && data.type === 'Electric') { power = Math.round(power * 1.3); changed = true; }
  }
  if (found.native && !changed) return undefined;
  return Object.assign({}, found.native ? {} : data, changed ? {basePower: power} : {});
}
// A Mega Stone cannot be knocked off its own Pokemon, so Knock Off gets no bonus against it. The
// library knows that for the stones it lists; this covers the ones borrowed from the mainline data.
function stuckStone(p) {
  if (!p.item || gen.items.get(toID(p.item))) return false;
  const found = dex('items', p.item), stone = found && found.data.megaStone;
  return !!stone && Object.keys(stone).some(k => p.name === k || p.name.indexOf(k + '-') === 0);
}
// True when the target's ability soaks up this type of move and the library has no rule for it.
function absorbed(attacker, defender, type) {
  const ability = defender.ability;
  if (!ability || ABSORB[ability] !== type || gen.abilities.get(toID(ability))) return false;
  return !BREAKERS.includes(attacker.ability);
}
// Super Fang and the like: half of the HP the target has left, at least 1, and nothing into a type
// that is immune to the move.
function halfDamage(attacker, defender, type) {
  const chart = gen.types.get(toID(type));
  const scrappy = (attacker.ability === 'Scrappy' || attacker.ability === "Mind's Eye") && (type === 'Normal' || type === 'Fighting');
  const immune = (defender.types || []).some(t => !(scrappy && t === 'Ghost') && chart && chart.effectiveness[t] === 0);
  return immune ? 0 : Math.max(1, Math.floor(defender.curHP() / 2));
}
// What stops a hit that the numbers say should knock the target out. The library's KO text does
// not look at any of these, so it is replaced here.
//  - Disguise takes the first hit for Mimikyu.
//  - Sturdy and Focus Sash leave the holder on 1 HP when it is hit from full HP.
// A move that hits more than once gets through all three, and so do entry hazards on a Pokemon
// that has not come in yet, because it is then no longer at full HP.
function survivalNote(attacker, defender, field, out) {
  if (!(out.max > 0) || out.hits > 1) return '';
  const breaker = BREAKERS.includes(attacker.ability);
  if (defender.ability === 'Disguise' && defender.name === 'Mimikyu' && !breaker) return 'Disguise takes this hit';
  const side = field && field.defenderSide;
  if (out.curHP !== out.maxHP || out.max < out.curHP || (side && (side.isSR || side.spikes))) return '';
  if (defender.ability === 'Sturdy' && !breaker) return 'Sturdy: survives on 1 HP';
  if (defender.item === 'Focus Sash') return 'Focus Sash: survives on 1 HP';
  return '';
}
function runMove(attacker, defender, move, field, crit) {
  const out = {name: move.name, revealed: !!move.revealed};
  try {
    const id = toID(move.name);
    const m = new calc.Move(gen, move.name, {ability: attacker.ability, item: attacker.item, species: attacker.name, isCrit: !!crit, overrides: moveOverrides(move.name, attacker)});
    let target = defender;
    if (id === 'knockoff' && stuckStone(defender)) { target = defender.clone(); target.item = undefined; }
    const r = calc.calculate(gen, attacker, target, m, field);
    const range = r.range();
    out.type = r.move.type; out.category = r.move.category; out.hits = r.move.hits;
    // The power the move actually has here, when it differs from the printed one (Stored Power, Facade...).
    out.bp = (r.rawDesc && Number(r.rawDesc.moveBP) > 0 ? Number(r.rawDesc.moveBP) : 0) || r.move.bp;
    out.min = range[0]; out.max = range[1];
    out.maxHP = r.defender.maxHP(); out.curHP = r.defender.curHP();
    out.spe = [r.attacker.stats.spe, r.defender.stats.spe];
    out.ko = ''; out.desc = '';
    if (out.max > 0) {   // the library logs to the console when asked about a move that does nothing
      try { out.ko = r.kochance(false).text || ''; } catch (e) { out.ko = ''; }
      try { out.desc = r.fullDesc('%', false); } catch (e) { out.desc = ''; }
    }
    if (out.category !== 'Status') {
      if (HALVERS.includes(id) && out.max === 0) {
        const half = halfDamage(attacker, defender, out.type);
        if (half > 0) { out.min = out.max = half; out.ko = 'half of its current HP'; out.desc = move.name + ' takes half of the HP the target has left.'; }
      }
      if (out.max > 0 && absorbed(attacker, defender, out.type)) {
        out.min = out.max = 0; out.ko = 'absorbed by ' + defender.ability; out.desc = defender.ability + ' takes no damage from ' + out.type + ' moves.';
      }
      const note = survivalNote(attacker, defender, field, out);
      if (note) out.ko = note;
    }
  } catch (err) {
    out.error = String((err && err.message) || err);
  }
  return out;
}
// PP left and full PP for one move: the server's own count for your Pokemon on the field, then
// Showdown's running count of PP used, then full PP for a move that has not been used yet.
function ppOf(snap, mon, server, name, copied) {
  const id = toID(name);
  if (copied) {   // a move copied by Transform: 5 PP at most
    const cap = Math.min(5, (snap.ppMax && Number(snap.ppMax[id])) || 5);
    const exact = server && server.pp && server.pp[id], seen = mon && mon.pp && mon.pp['*' + id];
    const one = x => Array.isArray(x) && x.length === 2 && Number.isFinite(x[0]) && x[1] > 0 ? {left: Math.max(0, Math.min(x[1], x[0])), max: x[1]} : null;
    return one(exact) || one(seen) || {left: cap, max: cap};
  }
  const pair = x => Array.isArray(x) && x.length === 2 && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[1] > 0 ? {left: Math.max(0, Math.min(x[1], x[0])), max: x[1]} : null;
  const full = snap.ppMax && Number(snap.ppMax[id]);
  return pair(server && server.pp && server.pp[id]) || pair(mon && mon.pp && mon.pp[id]) || (full > 0 ? {left: full, max: full} : null);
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

function keyOf(m) { return m.ident || m.name || m.speciesForme; }
function alive(c) { return !!c && !c.mon.fainted && c.mon.hp > 0; }

// Both teams as far as they are known. Your side comes from the server (all six, exact HP,
// moves and items); the other side is whatever has been sent out so far.
function roster(snap) {
  const youSide = snap.you || {}, oppSide = snap.opp || {};
  const youSeen = youSide.team && youSide.team.length ? youSide.team : (youSide.active ? [youSide.active] : []);
  const oppSeen = oppSide.team && oppSide.team.length ? oppSide.team : (oppSide.active ? [oppSide.active] : []);
  const fromBattle = m => ({key: keyOf(m), mon: m, server: null, active: m.active || (m === youSide.active) || (m === oppSide.active)});
  let you;
  const mine = (snap.my || []).filter(Boolean);
  if (mine.length) {
    you = mine.map(sv => {
      const seen = youSeen.find(m => (sv.ident && m.ident === sv.ident) || (!sv.ident && m.baseForme === sv.speciesForme)) ||
        (sv.active && youSide.active ? youSide.active : null);
      const mon = Object.assign({
        ident: sv.ident, name: sv.name || sv.speciesForme, speciesForme: sv.speciesForme, baseForme: sv.speciesForme,
        level: sv.level, status: sv.status === '???' ? '' : (sv.status || ''), boosts: {}, moveTrack: [], item: '', prevItem: '',
        ability: '', baseAbility: '', volatiles: [], icon: sv.icon
      }, seen || {}, {hp: sv.hp, maxhp: sv.maxhp, fainted: !!sv.fainted || !(sv.hp > 0)});
      if (!mon.level) mon.level = sv.level;
      if (!mon.icon) mon.icon = sv.icon;
      return {key: keyOf(mon), mon, server: sv, active: !!sv.active};
    });
  } else {
    you = youSeen.map(fromBattle);
  }
  return {you, opp: oppSeen.map(fromBattle), oppUnseen: Math.max(0, (oppSide.total || 6) - oppSeen.length), youUnseen: mine.length ? 0 : Math.max(0, (youSide.total || 6) - youSeen.length)};
}
// A Pokemon you clicked is shown even if it has fainted. Left alone, the view follows whatever
// is on the field and still standing.
// When a Pokemon faints and nothing has replaced it yet, stay on the one that just went down
// instead of showing nothing. fallbacks, in order: the Pokemon the panel last saw on that side of
// the field, then the one Showdown says left most recently. Showdown forgets that at the end of
// every turn, so it cannot be relied on alone. Failing both (the page was reloaded mid-battle),
// use the most recently revealed Pokemon that has fainted.
function choose(list, wanted, fallbacks) {
  const picked = wanted && list.find(c => c.key === wanted);
  if (picked) return picked;
  const onField = list.find(c => c.active && alive(c));
  if (onField) return onField;
  for (const k of fallbacks || []) { const c = k && list.find(x => x.key === k); if (c) return c; }
  return list.find(c => c.active) || list.slice().reverse().find(c => !alive(c)) || null;
}
function teamView(list, chosen) {
  return list.map(c => ({
    key: c.key, name: c.mon.speciesForme || c.mon.name, icon: c.mon.icon || '',
    hp: c.mon.maxhp > 0 ? Math.max(0, Math.min(100, Math.round(c.mon.hp / c.mon.maxhp * 100))) : 0,
    fainted: !alive(c), active: !!c.active, selected: !!chosen && c.key === chosen.key,
    status: alive(c) && STATUSES.includes(c.mon.status) ? c.mon.status : ''
  }));
}

// What happens to a Pokemon's stat stages the moment it switches in, so a benched Pokemon can be
// judged as it will actually arrive. Sticky Web lowers Speed by one stage on a grounded Pokemon;
// some abilities block that, reverse it or answer it (Competitive, Defiant).
// model: the Pokemon in its base forme, because a Mega has not evolved yet when it comes in.
const NO_DROP = ['Clear Body', 'White Smoke', 'Full Metal Body', 'Mirror Armor'];
function entryEffects(model, mon, side) {
  const out = {boosts: {}, notes: []};
  const cond = (side && side.conditions) || {};
  if (!cond.stickyweb) return out;
  const sp = speciesData(calcForme(model, mon, false));
  const types = (sp && sp.types) || [];
  const ability = model.ability || '', item = model.item || '';
  if (types.includes('Flying') || ability === 'Levitate' || item === 'Air Balloon' || item === 'Heavy-Duty Boots') return out;
  if (NO_DROP.includes(ability) || item === 'Clear Amulet') { out.notes.push('Sticky Web is blocked by ' + (item === 'Clear Amulet' ? item : ability)); return out; }
  const d = ability === 'Contrary' ? 1 : ability === 'Simple' ? -2 : -1;
  out.boosts.spe = d;
  out.notes.push('Sticky Web ' + (d > 0 ? '+' : '\u2212') + Math.abs(d) + ' Spe' + (ability === 'Contrary' ? ' (Contrary)' : ''));
  if (d < 0 && ability === 'Defiant') { out.boosts.atk = 2; out.notes.push('Defiant +2 Atk'); }
  if (d < 0 && ability === 'Competitive') { out.boosts.spa = 2; out.notes.push('Competitive +2 SpA'); }
  return out;
}

// Values changed by hand in the panel for one Pokemon: stat stages, HP percent and status.
// Returns the Pokemon as the calculation should see it, plus what the battle really says, so the
// panel can show which values are yours and drop them once the real ones change.
function applyEdits(mon, e) {
  e = e || {};
  const real = {boosts: {}, hpPct: mon.fainted || !(mon.hp > 0) || !(mon.maxhp > 0) ? 100 : Math.max(1, Math.round(mon.hp / mon.maxhp * 100)), status: STATUSES.includes(mon.status) ? mon.status : ''};
  BOOSTS.forEach(b => { real.boosts[b] = Math.max(-6, Math.min(6, (mon.boosts && mon.boosts[b]) || 0)); });
  const out = Object.assign({}, mon, {boosts: Object.assign({}, real.boosts)});
  const manual = {boosts: {}, hp: false, status: false};
  BOOSTS.forEach(b => {
    if (e.boosts && typeof e.boosts[b] === 'number') { out.boosts[b] = Math.max(-6, Math.min(6, Math.round(e.boosts[b]))); manual.boosts[b] = true; }
  });
  if (typeof e.status === 'string') { out.status = e.status; manual.status = true; }
  if (typeof e.hp === 'number') { out.hp = Math.max(1, Math.min(100, Math.round(e.hp))); out.maxhp = 100; out.fainted = false; manual.hp = true; }
  return {
    mon: out, real, manual,
    now: {boosts: out.boosts, hpPct: manual.hp ? out.hp : real.hpPct, status: STATUSES.includes(out.status) ? out.status : ''}
  };
}

// snapshot (from bridge.js) + what you clicked in the panel -> everything the panel shows.
// opts: {pick: {you, opp} team keys to view instead of the active Pokemon,
//        crit: {you, opp} treat that side's attacks as critical hits,
//        formes: {key: 'mega' | 'base'} for a Pokemon that could still Mega Evolve,
//        field: {weather, terrain, you: {reflect, lightscreen, auroraveil}, opp: {...}} set by hand,
//        edits: {key: {boosts: {atk..spe}, hp, status}} stat stages, HP percent and status set by hand,
//        overrides: {key: {set, role, item, ability}} your guesses for hidden sets}
function compute(snap, opts) {
  opts = opts || {};
  liveMega = (snap && snap.megaAbility) || {};
  if (!supported(snap)) return {state: 'unsupported'};
  const youSide = snap.you, oppSide = snap.opp;
  const teams = roster(snap);
  const pick = opts.pick || {}, crit = opts.crit || {};
  const seen = opts.last || {};
  const A = choose(teams.you, pick.you, [seen.you, youSide.last]), B = choose(teams.opp, pick.opp, [seen.opp, oppSide.last]);
  const view = {
    turn: snap.turn, ended: snap.ended,
    teams: {you: teamView(teams.you, A), opp: teamView(teams.opp, B), youUnseen: teams.youUnseen, oppUnseen: teams.oppUnseen},
    activeKeys: {you: (teams.you.find(c => c.active) || {}).key || '', opp: (teams.opp.find(c => c.active) || {}).key || ''}
  };
  if (!A || !B) return Object.assign(view, {state: 'waiting'});
  const oppKey = (snap.roomid || '') + '|' + B.key, youKey = (snap.roomid || '') + '|' + A.key;
  const override = (opts.overrides || {})[oppKey] || {};
  const ctxYou = {forme: (opts.formes || {})[youKey]};
  const ctxOpp = {forme: (opts.formes || {})[oppKey]};

  // A transformed Pokemon (Ditto) is modelled as itself first, then given what it copied.
  const tfOf = m => (m.transform && (m.volatiles || []).includes('transform') && m.transform.forme ? m.transform : null);
  const asSelf = m => Object.assign({}, m, {speciesForme: m.baseForme || m.speciesForme, ability: m.baseAbility || '', moveTrack: (m.moveTrack || []).filter(n => n && n.charAt(0) !== '*')});
  const baseModel = (c, m, key, ctx, tf) => (c.server ? ownModel(tf ? asSelf(m) : m, c.server, ctx) : hiddenModel(tf ? asSelf(m) : m, (opts.overrides || {})[key] || {}, ctx));

  // A Pokemon that is still on the bench is shown as it will be once it has switched in.
  const entryFor = (c, key, side) => {
    if (c.active || !alive(c)) return {boosts: {}, notes: []};
    const pre = baseModel(c, c.mon, key, {forme: 'base'}, tfOf(c.mon));
    return pre ? entryEffects(pre, c.mon, side) : {boosts: {}, notes: []};
  };
  const entA = entryFor(A, youKey, youSide), entB = entryFor(B, oppKey, oppSide);
  const arriving = (m, ent) => (Object.keys(ent.boosts).length ? Object.assign({}, m, {boosts: Object.assign({}, m.boosts, ent.boosts)}) : m);
  const editA = applyEdits(arriving(A.mon, entA), (opts.edits || {})[youKey]), editB = applyEdits(arriving(B.mon, entB), (opts.edits || {})[oppKey]);
  const a = editA.mon, b = editB.mon;
  const tfA = tfOf(a), tfB = tfOf(b);
  let you = baseModel(A, a, youKey, ctxYou, tfA);
  let opp = baseModel(B, b, oppKey, ctxOpp, tfB);
  if (!you || !opp) return Object.assign(view, {state: 'unknown', missing: !you ? a.speciesForme : b.speciesForme});
  const transformed = (self, selfMon, selfEntry, tf, side) => {
    // The copied Pokemon, in the forme it had when it was copied. It is normally on the other team.
    const other = selfEntry === A ? teams.opp : teams.you, same = selfEntry === A ? teams.you : teams.opp;
    const X = other.find(c => c.key === tf.ident) || same.find(c => c.key === tf.ident && c !== selfEntry);
    const xMon = Object.assign({}, X ? X.mon : {ident: '', name: tf.forme, baseForme: tf.forme, level: tf.level, moveTrack: [], volatiles: [], boosts: {}, item: '', prevItem: '', ability: '', baseAbility: ''}, {speciesForme: tf.forme});
    const ctx = {forme: isMega(tf.forme) ? 'mega' : 'base'};
    const target = X && X.server ? ownModel(xMon, X.server, ctx) : hiddenModel(xMon, X ? (opts.overrides || {})[(snap.roomid || '') + '|' + X.key] || {} : {}, ctx);
    if (!target) return null;
    // Your own transformed Pokemon: the server lists the exact moves it copied.
    if (selfEntry.server && (selfEntry.server.moves || []).length) {
      const exact = uniq(selfEntry.server.moves.map(moveName));
      if (exact.length) target.moves = exact.map(n => ({name: n, role: target.defaultRole, revealed: true}));
    }
    return transformModel(self, selfMon, asSelf(selfMon), target, xMon, tf.forme, side, !!(X && X.server) || !!selfEntry.server);
  };
  if (tfA) you = transformed(you, a, A, tfA, youSide) || you;
  if (tfB) opp = transformed(opp, b, B, tfB, oppSide) || opp;
  const megaView = model => (model.transform ? {can: false, on: false} : model.hidden
    ? {can: !model.megaNow && (model.megaSet || (model.megaOptions || []).length > 0), on: model.useMega, options: model.megaOptions || [], chosen: model.useMega ? model.setName : '', offLevel: model.megaOffLevel || null}
    : {can: model.megaSet && !model.megaNow, on: model.useMega});
  const shown = (m, model) => (model.transform ? (m.baseForme || 'Ditto') + ' (' + model.transform.into + ')' : m.speciesForme);

  // A Mega that has not evolved yet will bring its weather with it.
  // So will one whose ability sets a terrain (Mega Raichu X and Electric Terrain).
  let extraWeather, extraTerrain;
  [you, opp].forEach(m => {
    if (!m.useMega || m.megaNow) return;
    if (WEATHER_BY_ABILITY[m.ability]) extraWeather = WEATHER_BY_ABILITY[m.ability];
    if (TERRAIN_BY_ABILITY[m.ability]) extraTerrain = TERRAIN_BY_ABILITY[m.ability];
  });

  const fo = opts.field || {};
  const fs = fieldState(snap, extraWeather, fo, extraTerrain);
  const fieldYou = fieldFor(fs, youSide, oppSide, !A.active, !B.active, fo.you, fo.opp, charged(a));
  const fieldOpp = fieldFor(fs, oppSide, youSide, !B.active, !A.active, fo.opp, fo.you, charged(b));
  // The tags beside the status: Showdown's own effects, plus Unburden once it is in play.
  const effectsOf = (model, m) => (m.volatiles || []).concat(unburdened(model, m) ? ['unburden'] : []);
  // What is known and what is still a guess about a set. Your own Pokemon is known from the server;
  // the opponent's is guessed, and so are both sides when you are watching someone else's battle.
  const guessView = m => ({hidden: !!m.hidden, candidates: m.candidates || [], roles: m.roles || [], fitRoles: m.fitRoles || [], allRoles: m.allRoles || [],
    roleLocked: !!m.roleLocked, rolesExact: m.rolesExact, item: m.item, items: m.items || [], itemKnown: m.itemKnown, itemLost: m.itemLost,
    ability: m.ability, abilities: m.abilities || [], abilityKnown: m.abilityKnown, revealedCount: m.moves.filter(x => x.revealed).length});
  const screens = (side, ov) => SCREENS.map(k => ({key: k, on: screenOn(side, k, ov), auto: !(ov && ov[k] !== undefined)}));
  const adjust = (built, edit) => ({types: built.types.filter(t => t && t !== '???'), stats: Object.assign({}, built.rawStats), sp: Object.assign({}, built.evs), boosts: edit.now.boosts, hpPct: edit.now.hpPct, status: edit.now.status, manual: edit.manual, real: edit.real});
  const oppDef = buildMon(opp, b, oppSide, opp.defaultRole, false);
  const youDef = buildMon(you, a, youSide, you.defaultRole, false);

  const yourRows = you.moves.map(m => Object.assign(runMove(buildMon(you, a, youSide, m.role, true), oppDef, m, fieldYou, crit.you), {pp: ppOf(snap, a, A.server, m.name, !!you.transform)}));
  const oppRows = opp.moves.map(m => Object.assign(runMove(buildMon(opp, b, oppSide, m.role, true), youDef, m, fieldOpp, crit.opp), {pp: ppOf(snap, b, null, m.name, !!opp.transform)}));

  // Speed, including the Choice Scarf the opponent might be hiding.
  const trickRoom = fs.pw.includes('trickroom');
  let speed = null;
  const mine = yourRows.find(r => r.spe), theirs = oppRows.find(r => r.spe);
  if (mine) speed = {you: mine.spe[0], opp: mine.spe[1], trickRoom};
  else if (theirs) speed = {you: theirs.spe[1], opp: theirs.spe[0], trickRoom};
  if (speed && theirs && !opp.itemKnown && !opp.itemLost && opp.items.includes('Choice Scarf') && opp.item !== 'Choice Scarf') {
    const scarfed = Object.assign({}, opp, {item: 'Choice Scarf'});
    const p2 = runMove(buildMon(scarfed, b, oppSide, opp.defaultRole, true), youDef, {name: theirs.name}, fieldOpp);
    if (p2.spe) speed.oppScarf = p2.spe[0];
  }

  return Object.assign(view, {
    state: 'ok', isPlayer: !!A.server, oppKey, youKey,
    field: {
      weather: fs.weather, weatherAuto: fs.weatherAuto, battleWeather: fs.battleWeather,
      terrain: fs.terrain, terrainAuto: fs.terrainAuto, battleTerrain: fs.battleTerrain,
      screens: {you: screens(youSide, fo.you), opp: screens(oppSide, fo.opp)}
    },
    you: Object.assign({name: shown(a, you), entry: entA.notes, effects: effectsOf(you, a), transformed: you.transform ? you.transform.into : '', level: a.level, setName: you.setName, live: !!A.active, fainted: !alive(A), crit: !!crit.you,
      adj: adjust(youDef, editA),
      mega: megaView(you), moves: sortMoves(yourRows)}, guessView(you)),
    opp: Object.assign({
      name: shown(b, opp), entry: entB.notes, effects: effectsOf(opp, b), transformed: opp.transform ? opp.transform.into : '', level: b.level, setName: opp.setName, live: !!B.active, fainted: !alive(B), crit: !!crit.opp,
      mega: megaView(opp), adj: adjust(oppDef, editB),
      moves: sortMoves(oppRows)
    }, guessView(opp)),
    speed
  });
}

root.CRC = {init, loadSets, normalizeSets, diffSets, compute, supported, setCount: () => sets.size, info: () => setInfo, moveNames: () => allMoves.slice(), megaNames: () => [...sets.keys()].filter(isMega)};
})(typeof globalThis !== 'undefined' ? globalThis : this);
