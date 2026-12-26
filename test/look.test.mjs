import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BANDS, INK, LINE_WIDTH, toonBand, isFlat} from '../public/render/look.js';

test('cel shading has two tones with one crisp edge, and shade is coloured, never dark', () => {
  assert.equal(toonBand(-1), 0); assert.equal(toonBand(0), 0); assert.equal(toonBand(1), 1);
  let last = 0, between = 0;
  for (let x = -1; x <= 1; x += 0.01) { const v = toonBand(x); assert.ok(v >= last - 1e-12); last = v; if (v > 0 && v < 1) between++; }
  assert.ok(between <= 5, 'the edge between light and shade is a line, not a gradient');
  const { shade, lit } = BANDS;
  assert.ok(Math.min(...shade) > 0.7, 'shade stays friendly, not black');
  assert.ok(shade[2] > shade[0] && shade[2] > shade[1], 'shade leans lavender-blue');
  assert.ok(shade.every((v, i) => v < lit[i]), 'shade is darker than light');
});

test('lines are coloured and stay thin on phones and big screens', () => {
  assert.ok(Math.max(...INK) - Math.min(...INK) > 0.05, 'plum, not black or grey');
  assert.ok(LINE_WIDTH(320) >= 1 && LINE_WIDTH(4000) <= 2.5 && LINE_WIDTH(1080) > LINE_WIDTH(600));
});

test('signs, bubbles and unlit things stay flat', () => {
  for (const name of ['speech bubble', 'price tag 3', 'shop sign', 'register screen', 'build ghost']) assert.ok(isFlat({name}), name);
  assert.ok(isFlat({name: 'shelf', disableLighting: true}));
  assert.ok(isFlat(null));
  for (const name of ['shelf wood', 'anime.png (shop)', 'floor']) assert.equal(isFlat({name}), false, name);
});
