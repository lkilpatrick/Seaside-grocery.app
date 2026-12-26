import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { validateManifest, duplicateIds } from '../public/render/manifest.js';
import { createAssets } from '../public/render/assets.js';
import { checkAssets } from '../scripts/check-assets.mjs';
import { PRODUCTS } from '../public/sim/catalog.js';
import { sizeOf } from '../public/sim/layout.js';

const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url)));

test('the asset registry, files, budgets and licences agree', () => {
  const { errors, total } = checkAssets();
  assert.deepEqual(errors, []);
  assert.ok(total < manifest.budget.totalBytes);
  // Every product has a model or a written reason to keep its drawn shape.
  for (const p of PRODUCTS) assert.ok(manifest.products[p.type] || manifest.fallbacks[p.type], p.type);
});

test('the validator catches bad entries', () => {
  const bad = structuredClone(manifest);
  bad.assets['product.apple'].scale = -1;
  bad.assets['product.apple'].offset = [0, 'x', 0];
  bad.assets['product.banana'].pack = 'nope';
  bad.products.milk = 'product.nothing';
  const errors = validateManifest(bad, { 'products/apple.glb': 10 });
  for (const bit of ['apple: scale', 'apple: offset', 'banana: unknown pack', 'milk points at unknown', 'missing file products/banana.glb']) assert.ok(errors.some(e => e.includes(bit)), bit);
  assert.ok(validateManifest(bad, { 'products/apple.glb': 900000 }).some(e => e.includes('over the products budget')));
  assert.deepEqual(duplicateIds('{\n  "assets": {\n    "product.a": {},\n    "product.a": {}\n  }\n}'), ['product.a']);
});

// A pretend Babylon: enough to count requests and make copies.
function fakeBabylon({ fail = new Set(), delay = 0 } = {}) {
  const calls = [];
  class Node { constructor(n) { this.name = n; this.parent = null; this.scaling = { setAll: v => { this.scale = v; } }; this.rotation = {}; this.position = { set: (...p) => { this.pos = p; } }; this.children = []; } getChildMeshes() { return this.children; } }
  const B = {
    PBRMaterial: class {}, StandardMaterial: class {}, TransformNode: Node,
    SceneLoader: {
      IsPluginForExtensionAvailable: () => true,
      LoadAssetContainerAsync: async (dir, file) => {
        calls.push(dir + file);
        if (delay) await new Promise(r => setTimeout(r, delay));
        if (fail.has(file)) throw new Error('404');
        return { materials: [], meshes: [], instantiateModelsToScene: () => ({ rootNodes: [new Node(file)], animationGroups: [], skeletons: [] }) };
      },
    },
  };
  return { B, calls };
}

test('one request per model, copies share it, failures fall back quietly', async () => {
  const { B, calls } = fakeBabylon({ fail: new Set(['banana.glb']) });
  const warnings = [];
  const a = createAssets(B, {}, manifest, { warn: m => warnings.push(m) });
  await a.preload(['product.apple', 'product.apple', 'product.banana', 'product.bread', 'product.bread-round']);
  await a.load('product.apple');
  assert.equal(calls.filter(c => c.endsWith('apple.glb')).length, 1);
  assert.ok(a.has('product.apple') && !a.has('product.banana'));
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /banana\.glb/);
  const parent = new B.TransformNode('slot');
  const one = a.instantiate('product.apple', parent), two = a.instantiate('product.apple', parent);
  assert.notEqual(one.root, two.root);
  assert.equal(one.root.scale, manifest.assets['product.apple'].scale);
  assert.equal(a.instantiate('product.banana', parent), null);
  assert.equal(a.stats().requests, 4);
});

test('a slow model never holds up opening the shop', async () => {
  const { B } = fakeBabylon({ delay: 300 });
  const a = createAssets(B, {}, manifest, { timeoutMs: 50, warn: () => {} });
  const t = Date.now();
  await a.preload(['product.apple'], 100);
  assert.ok(Date.now() - t < 250);
  assert.equal(a.has('product.apple'), false);
});

test('without the glTF loader the drawn shapes stay', async () => {
  const { B } = fakeBabylon();
  B.SceneLoader.IsPluginForExtensionAvailable = () => false;
  const a = createAssets(B, {}, manifest, { warn: () => {} });
  await a.preload(['product.apple']);
  assert.equal(a.has('product.apple'), false);
});

test('only official CC0 packs or our own Blender work may be registered', () => {
  const pack = Object.keys(manifest.packs).find(p => manifest.packs[p].original);
  const using = change => { const m = structuredClone(manifest); change(m); return validateManifest(m); };
  assert.deepEqual(using(() => {}), []);
  assert.deepEqual(using(m => { m.packs.extra = { name: 'Kenney Food Kit', version: '2.0', url: 'https://kenney.nl/assets/food-kit', license: 'CC0 1.0' }; }), []);
  for (const [what, bad] of [
    ['an unknown site', { name: 'X', version: '1', url: 'https://example.com/', license: 'CC0 1.0' }],
    ['an official site without CC0', { name: 'X', version: '1', url: 'https://kenney.nl/assets/x', license: 'All rights reserved' }],
    ['someone else calling their work original', { name: 'X', version: '1', url: 'https://example.com/', license: 'Made for this game', original: true }],
    ['our address without the original mark', { ...manifest.packs[pack], original: undefined }],
  ]) assert.ok(using(m => { m.packs.extra = bad; }).some(e => e.includes('pack extra')), what);
  // Our own models have to name the script that makes them, and the script has to exist.
  assert.ok(using(m => { m.assets['product.apple'].file = 'apple.blend'; }).some(e => e.includes('product.apple: name the script')));
  for (const [id, a] of Object.entries(manifest.assets)) if (manifest.packs[a.pack].original) assert.ok(existsSync(new URL('../' + a.file, import.meta.url)), id);
});

test('character roles point at fitted people with the required clips and palettes', () => {
  const { shoppers, cashier, clerk } = manifest.characters;
  assert.ok(new Set(shoppers).size >= 3);
  for (const id of [...shoppers, cashier, clerk]) {
    const model = manifest.assets[id];
    assert.ok(model.tris <= 7000, id + ' triangles');
    assert.ok(model.art?.face, id + ' has a painted face');
    assert.ok(model.palette.some(([name]) => name === 'Skin') && model.palette.length <= 8, id + ' palette');
    assert.ok(model.bounds[1] >= 1.65 && model.bounds[1] <= 1.9, id);
    assert.deepEqual(model.offset, [0, 0, 0]);
    for (const role of ['idle', 'walk', 'carryWalk', 'serve', 'wave']) assert.ok(model.animations[role], id + ' ' + role);
    if (shoppers.includes(id)) assert.equal(model.animations.kidWalk, 'Walk_Kid', id + ' child stride');
  }
});


test('our models stay light: few triangles, and hidden insides are not drawn', () => {
  const most = { product: 1800, fixture: 2500, decor: 1800, character: 7000 };
  for (const [id, a] of Object.entries(manifest.assets)) {
    if (!manifest.packs[a.pack].original) continue;
    assert.ok(a.tris <= most[id.split('.')[0]], id + ' has ' + a.tris + ' triangles');
    const file = readFileSync(new URL('../public/assets/' + a.url, import.meta.url));
    const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
    // Drawing both sides makes every pixel cost more. Only the palm's thin leaves need it.
    if (id !== 'decor.palm') assert.ok(gltf.materials.every(m => !m.doubleSided), id + ' draws its hidden inside');
  }
});

test('curated fixtures match their existing floor footprints', () => {
  for (const kind of ['shelf', 'register', 'freezer', 'shells']) {
    const asset = manifest.assets[manifest.fixtures[kind]];
    const { w, d } = sizeOf({ kind, rot: 0 });
    assert.deepEqual([asset.bounds[0], asset.bounds[2]], [w, d], kind);
  }
});
