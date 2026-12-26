import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createQuality, SCALES} from '../public/render/quality.js';

// Plays frames at a speed that depends on the scale; returns every scale it settled on, in order.
const play = (q, msAt, seconds = 120) => {
  const seen = [q.scale];
  for (let t = 0; t < seconds * 1000;) { const ms = msAt(q.scale, t); t += ms; if (q.frame(ms)) seen.push(q.scale); }
  return seen;
};

test('a fast device always gets the full picture', () => {
  assert.deepEqual(play(createQuality(), () => 17), [1]);
  assert.deepEqual(play(createQuality(), () => 40), [1]);
});
test('one slow moment or a hidden tab changes nothing', () => {
  assert.deepEqual(play(createQuality(), (_, t) => (t > 20000 && t < 22500 ? 120 : 17)), [1]);
  assert.deepEqual(play(createQuality(), (_, t) => (Math.floor(t / 5000) % 2 ? 5000 : 17)), [1]);
});
test('a slow device steps down, only as far as it needs, and never back and forth', () => {
  assert.deepEqual(play(createQuality(), s => 55 * s * s), [1, SCALES[1]]);
  assert.deepEqual(play(createQuality(), s => 150 * s * s, 600), SCALES);
});
test('if fewer dots do not help, the full picture comes back and stays', () => {
  assert.deepEqual(play(createQuality(), () => 90, 600), [1, SCALES[1], 1]);
});
