import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightAt } from '../public/render/sky.js';

test('daylight follows the shop day: cool morning, bright midday, warm golden closing time', () => {
  const morning = lightAt(9), noon = lightAt(12.5), closing = lightAt(17);
  assert.ok(noon.sunI >= morning.sunI, 'the midday sun is at least as strong as the morning sun');
  const steep = d => -d[1] / Math.hypot(...d);
  assert.ok(steep(noon.dir) > steep(morning.dir) && steep(noon.dir) > steep(closing.dir), 'the sun is highest at midday');
  assert.ok(closing.sun[2] < morning.sun[2] - 0.3, 'the closing-time sun is orange');
  assert.ok(closing.warm > 0.9 && noon.warm < 0.05, 'the warm grade comes on at sunset');
  assert.deepEqual(lightAt(6), lightAt(9), 'before opening it is morning');
  assert.deepEqual(lightAt(20), lightAt(17), 'after closing it stays at sunset');
  // Smooth: no jumps between neighbouring minutes.
  for (let h = 9; h < 17; h += 1 / 60) assert.ok(Math.abs(lightAt(h + 1 / 60).sunI - lightAt(h).sunI) < 0.01);
});
