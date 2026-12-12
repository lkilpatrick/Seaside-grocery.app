// npm run sw — writes the list of files the service worker caches (public/sw.js, PRECACHE block),
// and a version made from their contents, so every change to the game installs a new cache.
// No build step: the site is still served straight from public/. test/offline.test.mjs fails
// when the block is out of date.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
const root = new URL('../public/', import.meta.url).pathname;
const swPath = join(root, 'sw.js');
// Licence texts are not needed to play; sw.js and its loader are fetched by the browser itself.
const skip = p => /\.(md|txt)$/i.test(p) || p === '/sw.js' || p === '/sw-register.js';

export function precacheFiles() {
  const out = [];
  const walk = d => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = join(d, f.name); if (f.isDirectory()) walk(p); else out.push('/' + relative(root, p).split(sep).join('/')); } };
  walk(root);
  return out.filter(p => !skip(p) && !p.split('/').some(s => s.startsWith('.'))).sort();
}
export function precacheBlock() {
  const files = precacheFiles(), h = createHash('sha256');
  for (const f of files) h.update(f + '\0').update(readFileSync(join(root, f))).update('\0');
  h.update(readFileSync(new URL('../public/sw-register.js', import.meta.url)));
  const version = h.digest('hex').slice(0, 12);
  return `// BEGIN PRECACHE\nconst VERSION = '${version}';\nconst FILES = [\n${files.map(f => `  '${f}',`).join('\n')}\n];\n// END PRECACHE`;
}
export function currentBlock(text = readFileSync(swPath, 'utf8')) {
  const m = text.match(/\/\/ BEGIN PRECACHE[\s\S]*?\/\/ END PRECACHE/);
  if (!m) throw new Error('public/sw.js has no PRECACHE block');
  return m[0];
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const text = readFileSync(swPath, 'utf8'), block = precacheBlock();
  if (currentBlock(text) === block) console.log('public/sw.js is up to date');
  else { writeFileSync(swPath, text.replace(currentBlock(text), block)); console.log('Updated public/sw.js: ' + block.match(/VERSION = '(\w+)'/)[1] + ', ' + precacheFiles().length + ' files'); }
}
