# Champions Randbats Calc

A damage calculator for **[Gen 9 Champions] Random Battle** (singles) on Pokémon Showdown. It comes in two forms:

- **A Chrome extension** (`extension/`) that adds a live panel to Showdown and follows your battle turn by turn.
- **A standalone page** (`index.html`) where you pick any two Pokémon by hand.

Both fill in the level, stat points, abilities, items and move pool that the format can actually generate.

## Why this exists

- Showdex loads in Champions random battles but gives the opponent 0 stat points, so its ranges come out too high.
- The official calc has a Champions mode, but no random battle sets for it, and its library fixes Champions Pokémon at level 50.

Champions random battles run the **Level Clause Mod**: every set has its own level and stats follow the mainline formula, with 11 stat points in each stat unless the set says otherwise. This project uses the official library's Champions damage mechanics and corrects the levels and stats on top.

## The Chrome extension

### Install

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder inside this project.
4. Open or refresh https://play.pokemonshowdown.com and start a Champions random battle.

After changing any file in `extension/`, click the reload arrow on the extension's card in `chrome://extensions`, then refresh Showdown.

### What it shows

- **Both teams** as rows of icons: all six of yours, and theirs as they are revealed. Click any Pokémon on either side to see that matchup instead of the one on the field. Fainted Pokémon can be clicked too; they are shown at full HP. The view goes back to the battle when a new Pokémon comes in.
- **Your moves into their Pokémon**, using your real moves, item, ability and HP.
- **Every move they could have into yours.** Moves you have seen are marked with a dot, and the list narrows to the roles that still fit what has been revealed. Once four moves are seen, only those four are listed.
- **Who moves first**, with a warning when a hidden Choice Scarf would change that.
- **Their item and ability.** Revealed ones are used automatically. Until then you can pick from what the set allows.
- **Crit** buttons on each half, to see the numbers if those attacks land a critical hit.
- **Mega or base forme.** A Pokémon holding a Mega Stone that has not evolved yet gets Base and Mega buttons, on either side. It always starts on Base, the forme that is actually on the field, until you pick Mega or it Mega Evolves for real. Picking Mega also brings the weather or terrain that Mega sets as it evolves. An opposing Pokémon gets a Mega button whenever its species has a Mega set (one per Mega, so Charizard gets X and Y), with a note when its level says it is the regular set.
- **Stats and adjustments** under each heading: one column per stat showing its stat points, the stat itself and a stage control, plus typing, HP percent and status. They follow the battle until you change one. The Spe cell shows the Speed used for turn order, so paralysis, a Choice Scarf, Unburden and Tailwind show in it.
- **Every move gets a row**, status moves included (shown as "No damage"), each with its PP left. For your Pokémon on the field the PP is the server's own count, the same one on the move buttons; for everything else it is Showdown's running count of PP used. A move nobody has used yet shows full PP.
- **Transform and Imposter (Ditto)** are handled: the transformed Pokémon keeps its own HP, level and item, and takes the copied Pokémon's other stats, typing, ability and moves (5 PP each).
- **Switch-in effects on a benched Pokémon.** With Sticky Web on its side, a Pokémon you click on the bench is shown at −1 Speed, as it will arrive. Competitive and Defiant add their +2, Contrary flips the drop, and Clear Body, Levitate and Flying types are unaffected.
- **Abilities and typing follow the battle.** The ability and types used are the ones Showdown reports at that moment: a Mega's ability once it evolves, a traced ability, and a type changed by Protean, Soak or Roost. They return to normal when the Pokémon switches out. Protean and Libero give their same-type bonus once per stay on the field: after the type has changed, only moves of the new type get it.
- **Unburden, Charge and Slow Start.** Unburden doubles Speed once the item is gone and stops after a switch. Charge, from the move or from Electromorphosis or Wind Power, doubles the next Electric move. Slow Start halves Attack and Speed for its first five turns. Each shows as a tag beside the status while it is in play.
- **Hits that will not knock out.** The KO text says so when Sturdy or a Focus Sash leaves a full-HP Pokémon on 1 HP, and when Mimikyu's Disguise takes the hit. A move that hits more than once gets through, and so does Mold Breaker against Sturdy and Disguise.
- **Weather, terrain and screens** follow the battle, and each can be set by hand to test a scenario. A setting made by hand is outlined, and is dropped as soon as the real thing changes in the battle.
- **Hazards** count for a Pokémon you are viewing that is not on the field yet, since it would take them on the way in.
- Stat changes, status, weather, terrain, screens, Tailwind and Trick Room are read from the battle.

The panel only appears in Champions random battles. Drag it by its header, resize it from any edge or corner, or use the header buttons to jump between the small and large size and to collapse it. When it is wide enough, the two halves sit side by side. It remembers its size and position.

### How it works

| File | Job |
|---|---|
| `manifest.json` | Tells Chrome which pages the extension runs on |
| `bridge.js` | Runs inside the Showdown page and reads the battle state. It only reads, never clicks or sends anything |
| `engine.js` | Works out which set each Pokémon is and runs the damage calculations |
| `panel.js` | Draws the panel |
| `sets.json` | Bundled copy of the format's sets, used until a newer copy is downloaded |
| `vendor/` | Unmodified @smogon/calc 0.12.0 browser build (MIT) |

The extension asks for one permission, `storage`, to remember the panel's size and position and to keep a copy of the sets. It sends nothing anywhere.

### Staying in step with the sets

The sets decide levels, move pools, items and roles, so the extension reads them straight from [pkmn/randbats](https://github.com/pkmn/randbats) on GitHub instead of relying on the copy in this repo:

- It checks when Showdown loads, at the start of every battle, and every few minutes while the page is open, but downloads at most once every 15 minutes. GitHub itself serves the file from a 5 minute cache.
- When the file differs, the new sets are used immediately and the panel footer says what changed: new and removed Pokémon, how many sets changed, and how many of those were level changes.
- **Check now** in the footer forces a check.
- If GitHub cannot be reached, the last copy that worked is kept, the footer says so, and it tries again a minute later.
- The footer also lists anything in the sets that the calc library does not know (a brand new Pokémon, move, item or ability), so a gap is visible instead of silently wrong.

`extension/sets.json` is only the starting copy, used the first time the extension runs or if GitHub has never been reachable.

## The standalone page

The page fetches `sets.json`, which browsers block when a file is opened straight from disk, so serve the folder over HTTP:

```
npx serve -l 8000
```

Then open http://localhost:8000. The page loads @smogon/calc 0.12.0 from the jsDelivr CDN.

## Update the bundled sets

```
node scripts/update-sets.mjs
```

This pulls `data/gen9championsrandombattle.json` from [pkmn/randbats](https://github.com/pkmn/randbats) and rewrites both `sets.json` and `extension/sets.json`. Afterwards, change the snapshot date in the footer of `index.html`.

## How the stat fix works

The fix is the `calcStat` override in `extension/engine.js` (and near the top of the script in `index.html`). It follows `statModify` in Showdown's `data/mods/champions/scripts.ts`:

```
core  = floor((2 × base + 31 + max(2 × SP − 1, 0)) × level / 100)
HP    = core + level + 10
other = core + 5
```

The first stat point is worth 4 EVs and each one after is worth 8. Random battle sets use a neutral nature.

## Newer Pokémon, moves and items

Champions adds content faster than the calc library is released. As of 14 Dec 2026 the format has 373 sets, and @smogon/calc 0.12.0 (Sept 2026) does not know 28 of those Pokémon or items such as Choice Band, Choice Specs and Assault Vest.

The extension works around this in `engine.js`:

- Pokémon and moves missing from the library's Champions list are taken from the mainline data the library also ships.
- Choice Band, Choice Specs, Assault Vest, Toxic Boost, Dragon's Maw, Transistor, Slow Start and Dragon Energy are applied as the flat multipliers the library's newer source uses. These land within a point or two of the exact result.
- Rage Fist's power follows Showdown's own count of hits taken (50 more per hit, up to 350). In Champions that count resets when the Pokémon switches out.
- Storm Drain takes no damage from Water moves, and Knock Off gets no bonus against the Mega Stones the library does not list (Heatranite, Latiasite, Latiosite, Tatsugirinite).
- Super Fang takes half of the HP the target has left. The library returns no damage for it in any generation, so this rule stays on.

Each workaround switches itself off once the library lists the item or ability, so replacing the two files in `extension/vendor/` with a newer release is enough.

The standalone page does not have these workarounds yet: it leaves the 28 newest Pokémon out and does not count those three items.

## What has been checked

- Stats for the original 342 Pokémon match the formula above, and about 37,800 damage calculations agree between two independent builds of the fix.
- One live battle: Pinsir's Earthquake into Slurpuff did 35% (calc 32.2 to 38.0%), and Slurpuff's Flamethrower into Pinsir did 52.8%, which is exactly 84 damage, one of the 16 rolls the calc lists.
- The extension reproduces that battle's numbers, and every one of the 373 sets calculates without errors as both attacker and defender.
- 18 Dec 2026: base stats and typing for all 373 Pokémon, and power, type and category for all 283 moves in the sets, match Showdown's data files. About 90 ability and item cases, the four terrains and the four weathers were run through the engine; the fixes in 0.9.9 came out of that check.
- The extension was tested in Chrome against a simulated Showdown page, not yet in a live battle.

## Known limits

- Singles only.
- Move priority is not counted.
- An unknown item is a guess until it is revealed. The guess is the first item the set lists, so check the dropdown when a Choice Band or Choice Specs is possible.
- When you watch someone else's battle, both sides are guesses. The left side then gets the same set, role, item and ability controls as the right.
- Illusion is not detected: a disguised Zoroark is treated as the Pokémon it appears to be.
- New Mega abilities added after the library's release may not be modelled.

## Credits

- Sets: [pkmn/randbats](https://github.com/pkmn/randbats)
- Damage mechanics: [@smogon/calc](https://github.com/smogon/damage-calc) (MIT, see `extension/vendor/LICENSE-smogon-calc.txt`)
- Typeface: [Space Grotesk](https://github.com/floriankarsten/space-grotesk) (SIL Open Font License 1.1, see `extension/fonts/LICENSE-space-grotesk.txt`). It is bundled in the extension, so nothing is loaded from a font service.
- Stat formula and battle state: [smogon/pokemon-showdown](https://github.com/smogon/pokemon-showdown) and its client

Pokémon is a trademark of Nintendo, Creatures and GAME FREAK. This is an unofficial fan project.
