# Chrome Web Store listing

Everything to paste into the Developer Dashboard for this extension. Upload the newest ZIP in `dist/` as the package.

## Store listing tab

**Name** (comes from the package): Champions Randbats Calc for Showdown

**Summary** (comes from the package): Live damage calculator panel for [Gen 9 Champions] Random Battle (singles) on Pokemon Showdown.

**Category:** Games (if it is not offered, Tools)

**Language:** English

**Description:**

```
A damage calculator that sits beside your battle in [Gen 9 Champions] Random Battle (singles) on Pokémon Showdown and updates as the battle goes.

Champions random battles give every set its own level and stat points, so a calculator that assumes level 50 or 0 stat points gives the wrong numbers. This one uses the same set list the format generates teams from, with the official @smogon/calc damage formulas.

What it shows
• Damage ranges and KO chances for your moves and for every move the opponent could have
• Both teams. Click any Pokémon to see that matchup, including fainted ones
• Who moves first, with a warning when a Choice Scarf could change it
• Each Pokémon's stat points, stats and stat stages in one grid
• PP left on every move, in step with the game

What you can change
• The opponent's likely set, role, item and ability, narrowed as moves are revealed
• Mega or base forme for a Pokémon that can still Mega Evolve
• Weather, terrain, Reflect, Light Screen and Aurora Veil
• Critical hits, stat stages, HP and status

It keeps itself current
The set list is checked against the public pkmn/randbats data and updates on its own when levels change or new Pokémon are added.

Privacy
The panel only reads the battle on your screen. It never clicks or sends anything, collects nothing, and runs only on Pokémon Showdown.

Not for other formats: the panel stays hidden outside Champions random battles (singles).

What's new in version 0.9.9 (18 December 2026)
• Storm Drain: Water moves into Tatsugiri show as absorbed
• Protean and Libero give their same-type bonus once per switch-in, as in the game
• A Pokémon that drops to one type (Protean, Soak, Roost) no longer keeps its old second type
• Picking Mega for Raichu X brings Electric Terrain with it
• Knock Off gets no bonus against a Mega Stone on Heatran, Latias, Latios or Tatsugiri
• Super Fang shows half of the target's remaining HP
• Slow Start halves Speed as well as Attack
• The KO text says when Sturdy, a Focus Sash or Disguise will stop a knockout

Version 0.9.8 and earlier
• The Spe stat shows the Speed used for turn order, so paralysis, a Choice Scarf and Unburden show in it
• Watching a battle: pick the item, ability and set for the left side as well as the right
• Unburden doubles Speed once the item is gone, and stops when the Pokémon switches out
• Charge doubles the next Electric move, from the move Charge or from Electromorphosis
• Typing follows the battle: a Pokémon that changes type (Protean, Soak, Roost) is calculated with the typing it has now
• Abilities follow the battle: the ability a Mega Evolution gains, one copied by Trace, and the original coming back after a switch
• Your own ability shows beside your Pokémon's level and item
• Sticky Web counts before a Pokémon comes in, with the boost from Defiant or Competitive
• Status is colour coded, and each team icon carries a dot in its status colour
• Confusion, infatuation, Leech Seed and similar effects show beside the status
• A fainted Pokémon stays on screen until its replacement comes in
• Ditto and Transform copy the target's stats, typing, ability and moves
• A Mega button for every Pokémon that can Mega Evolve, with Base as the default
• New typeface, and weather, terrain and screens in one band under the stats

This is an unofficial fan project. It is not affiliated with or endorsed by Nintendo, Game Freak, The Pokémon Company, Smogon or Pokémon Showdown. Pokémon and Pokémon character names are trademarks of Nintendo.
```

With each release, replace the "What's new" block in the description with that version's changes, then save the draft and submit it together with the new package. The store has no separate field for release notes, so the description is where they go.

**Store icon (128x128):** `extension/icons/icon128.png`

**Screenshot (1280x800):** `store/screenshot-1280x800.png`. Add your own from real battles as well, up to 5 in total. Each must be exactly 1280x800 or 640x400.

**Small promo tile (440x280):** `store/promo-tile-440x280.png`

**Homepage URL:** leave empty

**Support URL:** leave empty

## Privacy practices tab

**Single purpose:**

```
Shows a damage calculator panel during [Gen 9 Champions] Random Battle games on Pokémon Showdown.
```

**Justification for the "storage" permission:**

```
Saves the panel's position and size, and a cached copy of the public random battle set list, on the user's device. No personal data is stored.
```

**Justification for host access (play.pokemonshowdown.com and psim.us):**

```
The extension runs only on Pokémon Showdown. It reads the state of the battle shown on the page (the Pokémon, their HP, moves and the field) to calculate damage, and draws its panel on that page. It does not change the page or send anything.
```

**Remote code:** No, I am not using remote code. (All JavaScript is inside the package. The set list it downloads from GitHub is JSON data that is parsed, never executed.)

**Data usage:** tick **Website content** only. The extension reads the battle shown on the Showdown page, and Google counts reading page content as handling user data even when nothing leaves the browser. Leave every other box empty, then tick the three certification statements.

**Privacy policy URL:** the link to the published privacy page (the text is in `PRIVACY.md`). Do not use a GitHub link here.

## Distribution tab

**Payments:** Free. **Visibility:** Public. **Regions:** All regions.
