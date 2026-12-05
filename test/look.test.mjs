import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BANDS, toonBand, isFlat} from '../public/render/look.js';

test('toon shading snaps light into three steps that never go dark', () => {
  assert.ok(Math.abs(toonBand(0) - BANDS.shade) < 1e-9);
  assert.ok(Math.abs(toonBand(0.6) - BANDS.mid) < 1e-9);
  assert.ok(Math.abs(toonBand(1) - BANDS.lit) < 1e-9);
  let last = 0;
  for (let x = 0; x <= 1.2; x += 0.01) { const v = toonBand(x); assert.ok(v >= last - 1e-12); last = v; }
  assert.ok(toonBand(0) > 0.5, 'shade stays friendly, not black');
});

test('signs, bubbles and unlit things stay flat', () => {
  for (const name of ['speech bubble', 'price tag 3', 'shop sign', 'register screen', 'build ghost']) assert.ok(isFlat({name}), name);
  assert.ok(isFlat({name: 'shelf', disableLighting: true}));
  assert.ok(isFlat(null));
  for (const name of ['shelf wood', 'kenney colormap', 'floor']) assert.equal(isFlat({name}), false, name);
});
