import { test } from 'node:test';
import assert from 'node:assert/strict';
import { movePerson, followTarget } from '../public/render/motion.js';
import { WALK_SPEED } from '../public/sim/nav.js';

const person = (x, z) => ({ x, z, root: { rotation: { y: 0 } } });

test('even tiny steps face along the aisle, including turns and reversals', () => {
  for (const fps of [24, 30, 60, 90, 120, 144, 240]) for (const speed of [1, 2]) {
    const p = person(0, 0), pace = WALK_SPEED * speed;
    let x = 0, z = 0;
    for (const [ux, uz] of [[0, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let frame = 0; frame < fps; frame++) {
        x += ux * pace / fps;
        z += uz * pace / fps;
        const beforeX = p.x, beforeZ = p.z;
        if (!movePerson(p, x, z, pace, 1 / fps)) continue;
        const yaw = p.root.rotation.y, dx = p.x - beforeX, dz = p.z - beforeZ;
        assert.ok(dx * Math.sin(yaw) + dz * Math.cos(yaw) >= 0, 'no backwards steps at ' + fps + ' fps');
        assert.ok(Math.hypot(dx, dz) <= 1.25 * pace / fps + 1e-6);
      }
      assert.ok(Math.hypot(x - p.x, z - p.z) < .001, 'caught up after the turn');
      assert.ok(Math.sin(p.root.rotation.y) * ux + Math.cos(p.root.rotation.y) * uz > .999);
    }
  }
});

test('stopped people hold their position and face their work', () => {
  const cashier = person(5, -3);
  for (let i = 0; i < 120; i++) {
    assert.equal(movePerson(cashier, 5, -3, WALK_SPEED, 1 / 120, Math.PI), false);
  }
  assert.ok(Math.cos(cashier.root.rotation.y) < -.999);
});

test('a child follows continuous footsteps around the shelf and stops behind the adult', () => {
  const child = person(0, -.8);
  for (let i = 0; i <= 400; i++) {
    const t = i / 100;
    const p = followTarget(child, Math.max(0, t - 2), Math.min(2, t), () => false);
    assert.ok(Math.abs(p.x - Math.max(0, t - 2.8)) < .02);
    assert.ok(Math.abs(p.z - Math.min(2, t - .8)) < .02);
    if (i) assert.ok(movePerson(child, p.x, p.z, 1, .01));
  }
  const p = followTarget(child, 2, 2);
  assert.equal(movePerson(child, p.x, p.z, 1, .01), false);
  assert.ok(child.trail.length < 20, 'old points are discarded');
});

test('on a reversal the child lets the adult pass on the clear side and rejoins the trail', () => {
  for (const side of [-1, 1]) {
    const child = person(0, -.8);
    const blocked = x => x * side > 0;
    for (let i = 0; i <= 240; i++) {
      const z = (120 - Math.abs(i - 120)) * WALK_SPEED / 60;
      const p = followTarget(child, 0, z, blocked);
      movePerson(child, p.x, p.z, WALK_SPEED, 1 / 60);
      assert.ok(!blocked(child.x), 'stepped into a fixture');
      assert.ok(Math.hypot(child.x, child.z - z) > .4, 'walked through the adult');
    }
    assert.ok(Math.hypot(child.x, child.z - .8) < .01);
  }
});
