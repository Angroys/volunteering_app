// Builds public/fonts/icons.woff2 with only the icons used in src/.
// The full font is 1.4 MB, so phones showed empty circles while it loaded.
// Run `npm run icons` after using a new icon name.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const get = async (url, headers) => {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r;
};
const list = await (await get('https://raw.githubusercontent.com/google/material-design-icons/master/variablefont/MaterialSymbolsRounded%5BFILL%2CGRAD%2Copsz%2Cwght%5D.codepoints')).text();
const known = new Set(list.split('\n').map((l) => l.split(' ')[0]));
const used = new Set();
for (const f of readdirSync(join(root, 'src'), { recursive: true })) {
  if (!/\.tsx?$/.test(f)) continue;
  for (const [, name] of readFileSync(join(root, 'src', f), 'utf8').matchAll(/(?<=['"`>])([a-z][a-z0-9_]+)(?=['"`<])/g)) {
    if (known.has(name)) used.add(name);
  }
}
const names = [...used].sort();
const css = await (await get(`https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:FILL@0..1&icon_names=${names.join(',')}`,
  { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' })).text();
const font = Buffer.from(await (await get(css.match(/https:[^)]+/)[0])).arrayBuffer());
writeFileSync(join(root, 'public/fonts/icons.woff2'), font);
console.log(`${names.length} icons, ${font.length} bytes`);
