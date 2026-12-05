// npm run assets:inventory — refreshes "tris" and "bounds" in the manifest from the files,
// and prints the inventory table used in public/assets/LICENSES.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { glbInfo } from './glb-info.mjs';
const path = new URL('../public/assets/manifest.json', import.meta.url).pathname;
let text = readFileSync(path, 'utf8');
const m = JSON.parse(text);
const rows = ['| Game asset | File | Source file (pack) | Bytes | Triangles | Size in game (m) |', '|---|---|---|---:|---:|---|'];
for (const [id, a] of Object.entries(m.assets)) {
  const i = glbInfo(new URL('../public/assets/' + a.url, import.meta.url).pathname);
  const bounds = i.size.map(v => +(v * a.scale).toFixed(2));
  // Edit the one line in place so the hand-written layout of the file is kept.
  text = text.replace(new RegExp(`("${id.replace('.', '\\.')}": \\{[^\\n]*?"bounds": )\\[[^\\]]*\\](, "tris": )\\d+`), `$1[${bounds.join(', ')}]$2${i.tris}`);
  rows.push(`| ${id} | ${a.url} | ${a.file} (${m.packs[a.pack].name} ${m.packs[a.pack].version}) | ${i.bytes} | ${i.tris} | ${bounds.join(' × ')} |`);
}
writeFileSync(path, text);
console.log(rows.join('\n'));
