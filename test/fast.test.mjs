import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toLinear, toGamma} from '../public/render/fast.js';

test('the quick colour sums match the exact ones within one step in 255', () => {
  for (let x = 0; x <= 1.0001; x += 0.001) {
    assert.ok(Math.abs(toLinear(x) ** (1 / 2.2) - x) * 255 < 1, 'light ' + x);
    assert.ok(Math.abs(toGamma(x) - x ** (1 / 2.2)) * 255 < 1, 'colour ' + x);
  }
});
