// npm run assets:inventory — refreshes "tris" and "bounds" in the manifest from the files,
// and prints the inventory table used in public/assets/LICENSES.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { glbInfo } from './glb-info.mjs';
const path = new URL('../public/assets/manifest.json', import.meta.url).pathname;
const m = JSON.parse(readFileSync(path, 'utf8'));
const rows = ['| Game asset | File | Source file (pack) | Bytes | Triangles | Size in game (m) |', '|---|---|---|---:|---:|---|'];
for (const [id, a] of Object.entries(m.assets)) {
  const i = glbInfo(new URL('../public/assets/' + a.url, import.meta.url).pathname);
  const bounds = i.size.map(v => +(v * a.scale).toFixed(2));
  a.bounds = bounds; a.tris = i.tris;
  rows.push(`| ${id} | ${a.url} | ${a.file} (${m.packs[a.pack].name} ${m.packs[a.pack].version}) | ${i.bytes} | ${i.tris} | ${bounds.join(' × ')} |`);
}
writeFileSync(path, JSON.stringify(m, null, 2) + '\n');
console.log(rows.join('\n'));
