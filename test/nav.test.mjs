import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridFor, findPath, toCell, cellCenter, walkable, lineClear, stepWalker, routeTo, gridToText, COLS, ROWS, CELL, AGENT_RADIUS } from '../public/sim/nav.js';
import { DOOR, COUNTER_SPOT, REGISTER_SPOT, shelfPorts, obstacleRects, SHELVES } from '../public/sim/layout.js';
import { createState, commands as C } from '../public/sim/index.js';

const grid = gridFor([]);
const inside = (p, o) => p.x > o.minX && p.x < o.maxX && p.z > o.minZ && p.z < o.maxZ;
// Walks along a path in 5 cm steps and checks no point is inside a fixture or within reach of a wall.
function assertClearPath(points, owned = []) {
  const rects = obstacleRects(owned);
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1], b = points[k], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let i = 0; i <= n; i++) {
      const p = { x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n };
      for (const o of rects) assert.ok(!inside(p, o), `path enters ${o.kind} at ${p.x.toFixed(2)},${p.z.toFixed(2)}`);
      assert.ok(Math.abs(p.x) < 7.9 && p.z < 7.4 && p.z > -7.5, 'path stays inside the walls');
    }
  }
}

test('grid size and world/cell round trip', () => {
  assert.equal(COLS, 44); assert.equal(ROWS, 42); assert.equal(CELL, 0.5); // the grid covers every plot the shop could buy
  for (const [c, r] of [[0, 0], [43, 41], [16, 0], [10, 20]]) { const p = cellCenter(c, r); assert.deepEqual(toCell(p.x, p.z), { c, r }); }
});

test('shelves and the register are blocked, aisles and the door are open', () => {
  for (const s of SHELVES) { const { c, r } = toCell(s.x, s.z); assert.equal(walkable(grid, c, r), false); }
  const reg = toCell(5.4, -3.9); assert.equal(walkable(grid, reg.c, reg.r), false);
  for (const p of [DOOR, COUNTER_SPOT, REGISTER_SPOT, { x: -3, z: 0 }, { x: 1, z: 0 }]) { const { c, r } = toCell(p.x, p.z); assert.ok(walkable(grid, c, r), `${p.x},${p.z} should be open`); }
  const wall = toCell(-7.9, 0); assert.equal(walkable(grid, wall.c, wall.r), false);
});

test('a route exists from the door to every shelf side, the counter and back out', () => {
  for (const port of shelfPorts([])) {
    const r = findPath(grid, DOOR, port);
    assert.ok(r.ok, `no route to ${port.product} side ${port.side}`);
    assertClearPath(r.points);
    assertClearPath(findPath(grid, port, DOOR).points);
  }
  for (const spot of [COUNTER_SPOT, REGISTER_SPOT]) assertClearPath(findPath(grid, DOOR, spot).points);
});

test('paths are shortest and never cut corners', () => {
  const straight = findPath(grid, cellCenter(1, 11), cellCenter(9, 11));
  assert.ok(straight.ok); assert.equal(straight.length, 8 * CELL);
  // Going round a shelf block costs more than the straight-line distance but is still sensible.
  const a = { x: -3, z: -2 }, b = { x: -3, z: 6.5 };
  const r = findPath(grid, { x: -6.6, z: 0 }, { x: -3.35, z: 0 });
  assert.ok(r.ok && r.length > 3.25 && r.length < 12);
  assert.ok(findPath(grid, a, b).ok);
  for (let i = 1; i < r.cells.length; i++) {
    const p = r.cells[i - 1], q = r.cells[i], pc = p % COLS, pr = (p / COLS) | 0, qc = q % COLS, qr = (q / COLS) | 0;
    if (pc !== qc && pr !== qr) { assert.ok(walkable(grid, qc, pr) && walkable(grid, pc, qr), 'diagonal step squeezed past a corner'); }
  }
});

test('impossible targets return a reason instead of a path', () => {
  assert.deepEqual(findPath(grid, DOOR, { x: SHELVES[0].x, z: SHELVES[0].z }), { ok: false, reason: 'blocked-target' });
  const walledIn = new Set(); const t = toCell(-3, 0);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) walledIn.add((t.r + b) * COLS + t.c + a);
  assert.equal(findPath(grid, DOOR, { x: -3, z: 0 }, walledIn).reason, 'no-route');
});

test('pathfinding is deterministic', () => {
  const a = JSON.stringify(findPath(grid, DOOR, { x: 4.8, z: 3.6 })), b = JSON.stringify(findPath(grid, DOOR, { x: 4.8, z: 3.6 }));
  assert.equal(a, b);
});

test('buying the freezer changes the layout and routes go around it', () => {
  const withFreezer = gridFor(['freezer']);
  assert.notEqual(withFreezer.revision, grid.revision);
  assert.equal(gridFor(['freezer']), withFreezer, 'grid is cached per layout');
  const freezerCell = toCell(0, 6.55);
  assert.ok(walkable(grid, freezerCell.c, freezerCell.r));
  assert.equal(walkable(withFreezer, freezerCell.c, freezerCell.r), false);
  const r = findPath(withFreezer, { x: -2, z: 6.6 }, { x: 2, z: 6.6 });
  assert.ok(r.ok); assertClearPath(r.points, ['freezer']);
  const port = shelfPorts(['freezer']).find(p => p.product === 6);
  assert.ok(findPath(withFreezer, DOOR, port).ok);
});

test('two shoppers swapping ends of one aisle both get through without overlapping', () => {
  const a = { id: 1, x: 1, z: -1.2 }, b = { id: 2, x: 1, z: 5.4 };
  routeTo(grid, a, { x: 1, z: 5.4 }); routeTo(grid, b, { x: 1, z: -1.2 });
  let closest = Infinity, t = 0, doneA = false, doneB = false;
  while (t < 30 && !(doneA && doneB)) {
    doneA = stepWalker(a, 0.1, grid, [a, b]) === 'arrived' || doneA;
    doneB = stepWalker(b, 0.1, grid, [a, b]) === 'arrived' || doneB;
    closest = Math.min(closest, Math.hypot(a.x - b.x, a.z - b.z)); t += 0.1;
  }
  assert.ok(doneA && doneB, 'both arrive within 30 seconds');
  assert.ok(closest > AGENT_RADIUS, `they never walk through each other (closest ${closest.toFixed(2)} m)`);
});

test('a customer walks in, waits at the counter, then walks out through the door', () => {
  const s = createState({ seed: 1 });
  C.newCustomer(s);
  const sh = s.shoppers[0], w = s.walkers.find(x => x.id === sh.walker);
  C.collect(s, 'shelf2-l0-e0');
  let t = 0;
  while (!sh.atCounter && t < 20) { C.tick(s, 0.1); t += 0.1; }
  assert.ok(sh.atCounter);
  assert.ok(Math.hypot(w.x - COUNTER_SPOT.x, w.z - COUNTER_SPOT.z) < 0.01);
  C.openCheckout(s, { payment: 'card' }); C.submitAnswer(s, '3.50');
  assert.equal(w.state, 'leave');
  let gone = false;
  for (let k = 0; k < 300 && !gone; k++) gone = C.tick(s, 0.1).events.some(e => e.type === 'walkerGone' && e.walker === w.id);
  assert.ok(gone); assert.equal(s.walkers.some(x => x.id === w.id), false);
});

test('the grid text picture shows fixtures and people', () => {
  const pic = gridToText(grid, [{ id: 7, x: DOOR.x, z: DOOR.z }]);
  assert.equal(pic.split('\n').length, ROWS);
  assert.ok(pic.includes('####') && pic.includes('7'));
});

test('a straight line through a shelf is not clear', () => {
  assert.equal(lineClear(grid, { x: -6.6, z: 0 }, { x: -3.35, z: 0 }), false);
  assert.equal(lineClear(grid, { x: 1, z: -1 }, { x: 1, z: 5 }), true);
});

test('shop decor blocks walking only where it stands, and only in rooms that are bought', async () => {
  const { DECOR, decorShown, defaultLayout, STAFF_DOOR, STORE_SPOT } = await import('../public/sim/index.js');
  const base = defaultLayout(), all = defaultLayout(['annex', 'dock', 'garden']);
  all.plots = ['base', 'annex', 'dock', 'garden'];
  assert.deepEqual(decorShown(base).map(d => d.id), ['produce stand', 'crates']);
  assert.deepEqual(decorShown(all).map(d => d.id), DECOR.map(d => d.id));
  for (const layout of [base, all]) {
    const grid = gridFor(layout);
    for (const d of decorShown(layout)) { const c = toCell(d.x, d.z); assert.ok(!walkable(grid, c.c, c.r), d.id + ' blocks'); }
    // Every shelf side and the storeroom stay reachable from the door.
    for (const p of [...shelfPorts(layout), STORE_SPOT, COUNTER_SPOT]) assert.ok(findPath(grid, DOOR, p).ok, `reach ${p.x},${p.z}`);
  }
  // A fixture built over a piece packs it away.
  const covered = { ...all, fixtures: [...all.fixtures, { id: 'p1', kind: 'plant', x: 13.1, z: -6.55, rot: 0 }] };
  assert.ok(!decorShown(covered).some(d => d.id === 'beach corner'));
});
