// Refreshes the bundled sets from pkmn/randbats, for both the page and the extension.
// Run from the repo root:  node scripts/update-sets.mjs
// Needs Node 18 or newer (uses the built-in fetch).
import { writeFile } from 'node:fs/promises';

const SOURCE = 'https://raw.githubusercontent.com/pkmn/randbats/main/data/gen9championsrandombattle.json';

const res = await fetch(SOURCE);
if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
const data = await res.json();

// One Pokemon per line keeps git diffs readable.
const rows = Object.entries(data).map(([name, set]) => JSON.stringify({ name, ...set }));
if (rows.length < 100) throw new Error(`Only ${rows.length} sets found, refusing to overwrite the sets files`);

const text = `[\n${rows.join(',\n')}\n]\n`;
for (const target of ['../sets.json', '../extension/sets.json']) {
  await writeFile(new URL(target, import.meta.url), text);
}
console.log(`Wrote ${rows.length} sets to sets.json and extension/sets.json`);
