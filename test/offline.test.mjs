import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { precacheBlock, currentBlock, precacheFiles } from '../scripts/precache.mjs';

const read = p => readFileSync(new URL('../public/' + p, import.meta.url), 'utf8');

test('the service worker caches every file the game uses (run `npm run sw` if this fails)', () => {
  assert.equal(currentBlock(), precacheBlock());
  const files = precacheFiles();
  for (const f of ['/index.html', '/game.html', '/game.js', '/assets/manifest.json', '/vendor/babylonjs-7.54.3/babylon.js', '/vendor/babylonjs-7.54.3/babylonjs.loaders.min.js', '/manifest.webmanifest', '/icons/icon-192.png'])
    assert.ok(files.includes(f), f);
  assert.ok(!files.includes('/sw.js'));
  // Every model and texture in the asset registry is cached, so the shop looks the same offline.
  const m = JSON.parse(read('assets/manifest.json'));
  for (const a of Object.values(m.assets)) assert.ok(files.includes('/assets/' + a.url), a.url);
  // Every module a page or script imports is cached.
  for (const f of files.filter(f => /\.(js|html)$/.test(f) && !f.startsWith('/vendor/'))) {
    const dir = f.slice(0, f.lastIndexOf('/') + 1);
    for (const [, spec] of read(f.slice(1)).matchAll(/(?:from|import|src=)\s*["']([./][^"']+\.(?:js|css))["']/g)) {
      const path = new URL(spec, 'https://x' + dir).pathname;
      assert.ok(files.includes(path) || path === '/sw-register.js', `${f} uses ${path}`);
    }
  }
});

test('Babylon.js is served from this site, not a CDN, and matches the published npm files', () => {
  for (const page of ['index.html', 'game.html']) {
    const html = read(page);
    assert.doesNotMatch(html, /cdn\.jsdelivr|unpkg|cdn\.babylonjs/, page);
    assert.match(html, /sw-register\.js/, page + ' registers the service worker');
  }
  assert.match(read('game.html'), /<script src="\/vendor\/babylonjs-7\.54\.3\/babylon\.js"><\/script><script src="\/vendor\/babylonjs-7\.54\.3\/babylonjs\.loaders\.min\.js"><\/script><script type="module" src="\/game\.js">/);
  // sha256 of babylonjs@7.54.3/babylon.js and babylonjs-loaders@7.54.3/babylonjs.loaders.min.js from npm.
  const sha = p => createHash('sha256').update(readFileSync(new URL('../public/vendor/babylonjs-7.54.3/' + p, import.meta.url))).digest('hex');
  assert.equal(sha('babylon.js'), '420088fc4c31c22591703ce207c7736f15419faa556b0678d28f71dbf7ea523a');
  assert.equal(sha('babylonjs.loaders.min.js'), '02a6782cf71693218165ae87b114697a74b9cb081c8123e3fcc310e159598d6c');
  assert.ok(existsSync(new URL('../public/vendor/babylonjs-7.54.3/LICENSE.md', import.meta.url)), 'Apache 2.0 licence kept');
});
