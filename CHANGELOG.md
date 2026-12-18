# Changelog

What changed in each version of Champions Randbats Calc for Showdown, newest first.

## 0.9.9 (2026-12-18)

Damage fixes from a check of the calc against Showdown's Champions rules.

- Storm Drain: Water moves into Tatsugiri show as absorbed instead of showing damage.
- Protean and Libero give the same-type bonus once per stay on the field, as in the game. After the type has changed, only moves of the new type get it. Before, every move got it, which read 50% too high.
- A Pokémon that drops from two types to one (Protean, Soak, Roost) no longer keeps its old second type. Before, a Greninja that turned Ice was still treated as part Dark, and a Charizard that used Roost as still Flying.
- Picking Mega for Raichu X before it evolves brings Electric Terrain with it, the way a weather Mega already brought its weather. Rising Voltage was reading less than half of its real damage.
- Knock Off gets no bonus against Heatran, Latias, Latios or Tatsugiri holding their Mega Stone. It was 50% too high.
- Super Fang shows half of the HP the target has left, instead of "No damage".
- Slow Start halves Speed as well as Attack, so the turn order line is right for Regigigas. A tag beside the status shows while it is active.
- The KO text says when a hit will not knock the target out: Sturdy or a Focus Sash on a Pokémon at full HP, and Mimikyu's Disguise. Before, it could say "guaranteed OHKO".

## 0.9.8 (2026-12-17)

- The Spe cell in the stat grid shows the Speed used for turn order, the same number as the line at the top. Paralysis, a Choice Scarf, Unburden and Tailwind now show in it, with the original stat in the tooltip.
- Watching someone else's battle: the left side has the same set, role, item and ability controls as the right, so both sides can be calculated with any item.

## 0.9.7 (2026-12-16)

- Unburden doubles Speed once the item is gone, on either side. The boost ends when the Pokémon switches out, as it does in the game.
- Charge doubles the next Electric move, whether it came from the move Charge, Electromorphosis or Wind Power.
- Both show as a tag beside the status while they are in play.

## 0.9.6 (2026-12-16)

- Typing follows the battle. A Pokémon that changes type (Protean, Soak, Roost) is calculated with the typing it has now, so immunities are right after a type change.
- Move rows show the power a move really has at that moment, such as Stored Power after boosts.

## 0.9.5 (2026-12-16)

- Abilities follow the battle: the ability a Mega Evolution gains, one copied by Trace, and the original coming back after a switch.
- Your own ability shows in your heading, beside the level and item.

## 0.9.4 (2026-12-16)

- Team icons carry a dot: white for the Pokémon on the field, the status colour for one with a status, and both for a statused Pokémon on the field.

## 0.9.3 (2026-12-16)

- Sticky Web counts before a Pokémon comes in. The Speed drop, and the boost from Defiant or Competitive, show while it is still on the bench.

## 0.9.2 (2026-12-16)

- Confusion, infatuation, Leech Seed and similar effects show as tags beside the status.

## 0.9.1 (2026-12-16)

- The status box is colour coded: burn, paralysis, poison, sleep and freeze each have a colour.

## 0.9.0 (2026-12-16)

- New typeface, Space Grotesk, packed inside the extension. Nothing is loaded from a font service.

## 0.8.8 (2026-12-16)

- When a Pokémon faints, the panel stays on it until its replacement comes in. This finishes the fix started in 0.8.5, which stopped working after the turn ended.

## 0.8.7 (2026-12-16)

- The field band is centred, with each side's screens spread out to its own side.

## 0.8.6 (2026-12-16)

- Weather, terrain and screens moved into one band under the stats.

## 0.8.5 (2026-12-16)

- First version of keeping a fainted Pokémon on screen instead of blanking the panel.

## 0.8.4 (2026-12-16)

- Status moves no longer carry a "status move" line under them.

## 0.8.3 (2026-12-16)

- Every Pokémon that can Mega Evolve has a Mega button, even when its level points to the regular set. Base stays the default.

## 0.8.2 (2026-12-16)

- The stat row shows each stat with its stage applied, and follows the stage you set with plus and minus.

## 0.8.1 (2026-12-16)

- Ditto and Transform copy the target's stats, typing, ability and moves, and keep their own HP, level and item.

## 0.8.0 (2026-12-15)

First public version, published on the Chrome Web Store.

- Damage ranges and KO chances for your moves and for every move the opponent could have.
- Both teams, with any Pokémon selectable, including fainted ones.
- Status moves listed with the damaging ones, and PP on every move.
- Mega or base forme, weather, terrain, screens, critical hits, stat stages, HP and status can all be changed by hand.
- The set list updates itself from the public pkmn/randbats data.
