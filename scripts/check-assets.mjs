// npm run check:assets — the registry, files, budgets and licence notes agree.
import { readFileSync, statSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { validateManifest, duplicateIds } from '../public/render/manifest.js';
import { glbInfo } from './glb-info.mjs';
const root = new URL('../public/assets/', import.meta.url).pathname;
export function checkAssets() {
  const text = readFileSync(join(root, 'manifest.json'), 'utf8');
  const m = JSON.parse(text);
  const files = {};
  const walk = d => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(glb|png)$/.test(f.name)) files[relative(root, p)] = statSync(p).size; } };
  walk(root);
  const errors = validateManifest(m, files).concat(duplicateIds(text).map(id => 'duplicate id ' + id));
  const licenses = existsSync(join(root, 'LICENSES.md')) ? readFileSync(join(root, 'LICENSES.md'), 'utf8') : '';
  const used = new Set(Object.values(m.assets).map(a => a.url));
  for (const [id, a] of Object.entries(m.assets)) {
    if (files[a.url] == null) continue;
    const info = glbInfo(join(root, a.url));
    for (const img of info.images) if (files[join(a.url.split('/')[0], img)] == null) errors.push(`${id}: needs ${img} next to it`);
    if (Math.abs(info.tris - a.tris) > 0) errors.push(`${id}: manifest says ${a.tris} triangles, file has ${info.tris}`);
    if (a.animations) for (const clip of Object.values(a.animations)) if (!info.animations.includes(clip)) errors.push(`${id}: no animation called ${clip}`);
    if (!licenses.includes(a.file)) errors.push(`${id}: LICENSES.md does not list ${a.file}`);
  }
  for (const f of Object.keys(files)) if (f.endsWith('.glb') && !used.has(f)) errors.push(`unused file ${f} (remove it or add it to the manifest)`);
  for (const p of Object.keys(m.packs)) if (!licenses.includes(m.packs[p].name)) errors.push(`LICENSES.md does not mention ${m.packs[p].name}`);
  return { errors, files, total: Object.values(files).reduce((a, b) => a + b, 0) };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const { errors, total, files } = checkAssets();
  console.log(`${Object.keys(files).length} files, ${(total / 1024).toFixed(1)} KB`);
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('Assets OK');
}
