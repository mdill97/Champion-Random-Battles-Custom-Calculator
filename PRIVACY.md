# Privacy

Champions Randbats Calc for Showdown does not collect, send or sell any personal data. There are no accounts, no analytics and no ads.

## What it reads

While a Pokémon Showdown tab is open, the extension reads the state of the battle on that page: the Pokémon on each side, their HP, status, stat changes, moves and PP, and the field conditions. It uses this only to work out damage ranges and show them in its panel. This happens inside your browser. None of it is sent anywhere.

It never clicks, types or sends anything on Showdown, and it does not run on any other website.

## What it stores

Using Chrome's local extension storage, on your device only:

- the panel's position, size and whether it is collapsed
- a copy of the public random battle set list, so the panel works before the next update check

Removing the extension deletes this.

## Network requests

The extension downloads the public Champions random battle set list from the `pkmn/randbats` project on GitHub (`raw.githubusercontent.com`). The request carries no information about you or your battles. As with any web request, GitHub sees the IP address it comes from.

The small team icons in the panel come from Showdown's own icon image, the same file the Showdown page already loads. The extension contacts no other site.

## Contact

Questions or problems: open an issue at https://github.com/mdill97/Champion-Random-Battles-Custom-Calculator/issues
