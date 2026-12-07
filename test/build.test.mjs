import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import {
  createState, commands as C, progressOf, saveProgress, loadProgress, gridFor, findPath, shelfPorts, fixtureRect, slotsOfFixture,
  stockOf, stockTotals, fixtureById, PRODUCTS, DOOR, FIXTURE_KINDS, allSlots, takenSlots, patienceFor, STOREROOM_CAP,
} from '../public/sim/index.js';

// Build tests use a shop that has grown into the annex, so new shelves are allowed.
const day2 = (seed, extra = {}) => createState({ seed, progress: { day: 2, cash: 20000, owned: [], plots: ['annex'], ...extra } });
const run = (s, seconds, step = 0.1) => { const ev = []; for (let t = 0; t < seconds - 1e-9; t += step) ev.push(...C.tick(s, step).events); return ev; };
const freeze = s => JSON.stringify(s);
const balanced = s => { const t = stockTotals(s); assert.equal(t.delivered, t.storeroom + t.shelves + t.inTransit + t.sold, JSON.stringify(t)); };
const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
// An open spot on the right side of the shop, clear of the original shelves and the register.
const SPOT = { x: 6.2, z: 3.5 };
const MILK = 2;

test('a saved shop from before Build mode gets the original layout; footprints rotate', () => {
  const s = createState({ seed: 1, progress: { day: 3, cash: 500, owned: ['freezer'] } });
  assert.deepEqual(s.layout.fixtures.filter(f => f.kind === 'shelf').map(f => f.id), ['shelf0', 'shelf1', 'shelf2', 'shelf3', 'shelf4', 'shelf5']);
  assert.ok(s.layout.fixtures.some(f => f.id === 'freezer') && s.layout.fixtures.some(f => f.id === 'register0'));
  assert.equal(allSlots(s.layout).length, 6 * 18 + 8, 'same slots (and ids) as before');
  const r0 = fixtureRect({ kind: 'shelf', x: 0, z: 0, rot: 0 }), r90 = fixtureRect({ kind: 'shelf', x: 0, z: 0, rot: 90 });
  assert.equal(+(r0.maxX - r0.minX).toFixed(2), 1.8); assert.equal(+(r0.maxZ - r0.minZ).toFixed(2), 2.8);
  assert.equal(+(r90.maxX - r90.minX).toFixed(2), 2.8); assert.equal(+(r90.maxZ - r90.minZ).toFixed(2), 1.8);
  const turned = slotsOfFixture({ id: 'shelf9', kind: 'shelf', x: 0, z: 0, rot: 90, product: 1 });
  assert.ok(turned.every(x => x.axis === 'z' && Math.abs(Math.abs(x.z) - 0.52) < 1e-9), 'turned shelves face along z');
});

test('build mode stops time; placing a shelf costs once, starts empty and gets restocked', () => {
  const s = day2(2);
  assert.match(C.placeFixture(s, 'shelf', { ...SPOT, rot: 0, product: MILK }).reason, /Open Build mode/);
  assert.ok(C.beginBuild(s).ok);
  const t0 = s.time; run(s, 5); assert.equal(s.time, t0, 'time is paused while building');
  const cash = s.cash;
  const r = C.placeFixture(s, 'shelf', { ...SPOT, rot: 0, product: MILK });
  assert.ok(r.ok, r.reason);
  const f = r.events[0].fixture;
  assert.equal(f.id, 'shelf6'); assert.equal(s.cash, cash - FIXTURE_KINDS.shelf.cost); assert.equal(s.banked, 20000 - FIXTURE_KINDS.shelf.cost);
  const st = stockOf(s, f.id);
  assert.equal(st.onShelf, 0); assert.equal(st.empty, 18);
  balanced(s);
  C.endBuild(s);
  // A clerk fills the new shelf, and shoppers can reach it.
  hired(s, (s.candidates.find(c => c.role === 'clerk') ?? Object.assign(s.candidates[0], { role: 'clerk' })).id);
  assert.ok(C.requestRestock(s, f.id).ok);
  const ev = run(s, 90);
  assert.ok(ev.some(e => e.type === 'restocked' && e.fixture === f.id));
  const port = shelfPorts(s.layout).find(p => p.fixture === f.id);
  assert.ok(findPath(gridFor(s.layout), DOOR, port).ok, 'shoppers can walk from the door to the new shelf');
  balanced(s);
});

test('invalid spots are refused with a reason and change nothing', () => {
  const s = day2(3, { cash: 2500 });
  C.beginBuild(s);
  const before = freeze(s);
  for (const [cand, why] of [
    [{ kind: 'shelf', x: -5, z: 0, rot: 0, product: 0 }, /already there/],
    [{ kind: 'shelf', x: -7.6, z: -4, rot: 0, product: 0 }, /wall/],
    [{ kind: 'plant', x: 0, z: -6, rot: 0 }, /entrance/],
    [{ kind: 'plant', x: 3.5, z: -5.8, rot: 0 }, /line up/],
    [{ kind: 'plant', x: -7, z: 1.8, rot: 0 }, /Staff only/],
    [{ kind: 'shelf', ...SPOT, rot: 45, product: 0 }, /quarter/],
    [{ kind: 'shelf', ...SPOT, rot: 0 }, /what the shelf will sell/],
    [{ kind: 'shelf', ...SPOT, rot: 0, product: 6 }, /freezer/],
    [{ kind: 'shelf', ...SPOT, rot: 0, product: 0 }, /Not enough store money/],
    [{ kind: 'register', ...SPOT, rot: 0 }, /can't be built/],
  ]) {
    const r = C.placeFixture(s, cand.kind, cand);
    assert.equal(r.ok, false, JSON.stringify(cand)); assert.match(r.reason, why);
    assert.equal(freeze(s), before);
  }
  // Someone standing on the spot.
  const w = s.walkers.find(x => x.role === 'staff'); const ox = w.x, oz = w.z; w.x = SPOT.x; w.z = SPOT.z;
  assert.match(C.placeFixture(s, 'plant', { ...SPOT, rot: 0 }).reason, /standing there/);
  w.x = ox; w.z = oz;
});

test('a layout that would cut off a shelf is refused', () => {
  const s = day2(4, { cash: 100000 });
  C.beginBuild(s);
  // Cover the east side of the peas shelf (x 3, z 0)...
  const a = C.placeFixture(s, 'shelf', { x: 5, z: 0, rot: 0, product: 0 });
  assert.ok(a.ok, a.reason);
  // ...then its west side: nobody could reach the peas any more.
  const b = C.placeFixture(s, 'shelf', { x: 1.0, z: 0, rot: 0, product: 0 });
  assert.equal(b.ok, false);
  assert.match(b.reason, /block the Peas shelf/);
  // A shelf squeezed in next to the wall, sharing grid squares with the apples, is refused too.
  assert.equal(C.placeFixture(s, 'shelf', { x: -6.8, z: -0.6, rot: 0, product: 0 }).ok, false);
});

test('moving a shelf keeps its stock, id and slots; shoppers heading there walk to the new spot', () => {
  const s = day2(5);
  const f0 = s.layout.fixtures.find(f => f.id === 'shelf2');
  const stock0 = stockOf(s, 'shelf2');
  C.newCustomer(s); const sh = s.shoppers[0]; sh.state = 'shopping'; sh.todo = [MILK]; sh.items = [MILK];
  run(s, 0.2);
  assert.ok(sh.target, 'heading for milk');
  C.beginBuild(s);
  const r = C.moveFixture(s, 'shelf2', { ...SPOT, rot: 90 });
  assert.ok(r.ok, r.reason);
  assert.equal(s.cash, 20000, 'moving is free');
  const moved = stockOf(s, 'shelf2');
  assert.equal(moved.onShelf, stock0.onShelf); assert.equal(moved.empty, stock0.empty); assert.equal(moved.reserved, 1, 'the reservation survives the move');
  assert.ok(sh.target, 'still wants that carton');
  const w = s.walkers.find(x => x.id === sh.walker), dest = w.route.at(-1);
  const port = shelfPorts(s.layout).find(p => p.fixture === 'shelf2' && Math.hypot(p.x - dest.x, p.z - dest.z) < 0.6);
  assert.ok(port, 'walking to the moved shelf');
  C.endBuild(s);
  const ev = run(s, 40);
  assert.ok(ev.some(e => e.type === 'picked' && e.shopper.id === sh.id && e.product === MILK));
  const f1 = s.layout.fixtures.find(f => f.id === 'shelf2');
  assert.deepEqual([f1.x, f1.z, f1.rot], [SPOT.x, SPOT.z, 90]);
  assert.deepEqual([f0.x, f0.z], [-1, 0]);
  balanced(s);
});

test('selling refunds 100% today and 75% for older fixtures, stock goes to the storeroom, in-use shelves are protected', () => {
  const s = day2(6);
  C.beginBuild(s);
  const plant = C.placeFixture(s, 'plant', { x: 6.5, z: 1, rot: 0 }).events[0].fixture;
  const cash = s.cash;
  assert.equal(C.sellFixture(s, plant.id).events[0].refund, FIXTURE_KINDS.plant.cost, 'today: everything back');
  assert.equal(s.cash, cash + FIXTURE_KINDS.plant.cost);
  // An original shelf (built long ago): 75% back, and its 18 units go to the storeroom.
  const store = s.stock.storeroom.apples;
  const r = C.sellFixture(s, 'shelf0');
  assert.ok(r.ok);
  assert.equal(r.events[0].refund, 2250); assert.equal(r.events[0].units, 18);
  assert.equal(s.stock.storeroom.apples, store + 18);
  assert.ok(!s.layout.fixtures.some(f => f.id === 'shelf0'));
  balanced(s);
  // No room in the storeroom.
  s.stock.storeroom.bread = STOREROOM_CAP - 2; s.stock.delivered += STOREROOM_CAP - 2 - 36;
  assert.match(C.sellFixture(s, 'shelf1').reason, /No room in the storeroom/);
  C.endBuild(s);
  // A shelf a shopper is taking from can't be sold.
  C.newCustomer(s); const sh = s.shoppers[0]; sh.state = 'shopping'; sh.todo = [MILK]; sh.items = [MILK];
  run(s, 0.2);
  C.beginBuild(s);
  assert.match(C.sellFixture(s, 'shelf2').reason, /shopper is using/);
  assert.match(C.sellFixture(s, 'register0').reason, /can't be sold/);
  assert.match(C.moveFixture(s, 'register0', { x: 0, z: 0 }).reason, /can't be moved/);
});

test('unlimited undo while building restores the layout, money and stock exactly', () => {
  const s = day2(7);
  C.beginBuild(s);
  const before = JSON.stringify({ layout: s.layout.fixtures, cash: s.cash, banked: s.banked, stock: s.stock });
  C.placeFixture(s, 'shelf', { ...SPOT, rot: 0, product: 4 });
  assert.ok(C.moveFixture(s, 'shelf6', { x: 6.0, z: 0.5, rot: 90 }).ok);
  C.sellFixture(s, 'shelf0');
  assert.ok(C.placeFixture(s, 'shells', { x: 5.5, z: 6.6, rot: 0 }).ok);
  for (let i = 0; i < 4; i++) assert.ok(C.undoBuild(s).ok);
  assert.match(C.undoBuild(s).reason, /Nothing to undo/);
  assert.equal(JSON.stringify({ layout: s.layout.fixtures, cash: s.cash, banked: s.banked, stock: s.stock }), before);
  C.endBuild(s);
  assert.equal(C.undoBuild(s).ok, false, 'undo ends with build mode');
});

test('the layout saves and reloads; built shelves keep their stock and nothing is duplicated', () => {
  const store = memory();
  const s = day2(8);
  C.beginBuild(s);
  C.placeFixture(s, 'shelf', { ...SPOT, rot: 90, product: 1 });
  assert.ok(C.placeFixture(s, 'bench', { x: 4.5, z: 6.6, rot: 0 }).ok);
  C.sellFixture(s, 'shelf5');
  C.endBuild(s);
  saveProgress(store, progressOf(s));
  const b = createState({ seed: 8, progress: loadProgress(store).progress });
  assert.deepEqual(b.layout.fixtures.map(f => f.id).sort(), s.layout.fixtures.map(f => f.id).sort());
  assert.equal(stockOf(b, 'shelf6').onShelf, 0, 'a new shelf is still empty after a reload');
  assert.equal(b.cash, s.banked);
  balanced(b);
  assert.ok(b.layout.nextId >= 8, 'new ids never repeat');
  // A damaged layout falls back to the original shop.
  const p = loadProgress(store).progress;
  p.layout.fixtures.push({ id: 'shelf99', kind: 'shelf', x: -5, z: 0, rot: 0, product: 0, day: 1 });
  saveProgress(store, p);
  const c = createState({ seed: 8, progress: loadProgress(store).progress });
  assert.equal(c.layout.fixtures.filter(f => f.kind === 'shelf').length, 6);
  balanced(c);
});

test('decorations make shoppers a little more patient (up to 15%)', () => {
  const s = day2(9, { cash: 100000 });
  const base = patienceFor(s, [0, 1]);
  C.beginBuild(s);
  C.placeFixture(s, 'plant', { x: 6.5, z: 1, rot: 0 });
  assert.ok(Math.abs(patienceFor(s, [0, 1]) / base - 1.03) < 0.001);
  for (const [x, z] of [[6.5, 2], [6.5, 3], [6.5, 4], [6.5, 5], [6.5, 6]]) C.placeFixture(s, 'plant', { x, z, rot: 0 });
  assert.ok(Math.abs(patienceFor(s, [0, 1]) / base - 1.15) < 0.001);
});

test('buying the freezer needs its spot to be free', () => {
  const s = day2(10, { cash: 100000 });
  C.beginBuild(s);
  assert.ok(C.placeFixture(s, 'bench', { x: 0, z: 6.6, rot: 0 }).ok);
  C.endBuild(s);
  assert.match(C.buyUpgrade(s, 'freezer').reason, /Make room/);
  C.beginBuild(s); C.sellFixture(s, s.layout.fixtures.at(-1).id); C.endBuild(s);
  assert.ok(C.buyUpgrade(s, 'freezer').ok);
  assert.ok(s.layout.fixtures.some(f => f.id === 'freezer'));
  assert.equal(stockOf(s, 'freezer').onShelf, 8);
});

test('build grid: footprints take whole grid squares, snapping puts their edges on grid lines', async () => {
  const { cellSizeOf, cellRect, snapToGrid, BUILD_GRID } = await import('../public/sim/layout.js');
  assert.deepEqual(cellSizeOf({ kind: 'shelf', rot: 0 }), { w: 2, d: 3 });
  assert.deepEqual(cellSizeOf({ kind: 'shelf', rot: 90 }), { w: 3, d: 2 });
  assert.deepEqual(cellSizeOf({ kind: 'bench', rot: 0 }), { w: 1.5, d: 1 });
  assert.deepEqual(cellSizeOf({ kind: 'plant', rot: 0 }), { w: 1, d: 1 });
  const onLine = v => Math.abs(v / BUILD_GRID - Math.round(v / BUILD_GRID)) < 1e-6;
  for (const kind of ['shelf', 'plant', 'bench', 'shells']) for (const rot of [0, 90]) for (const [x, z] of [[0.13, -1.37], [2.61, 3.4], [-4.9, 0.74]]) {
    const p = snapToGrid(kind, rot, x, z), r = cellRect({ kind, rot, ...p });
    for (const v of [r.minX, r.maxX, r.minZ, r.maxZ]) assert.ok(onLine(v), `${kind} ${rot} edge ${v}`);
    assert.ok(Math.abs(p.x - x) <= 0.25 + 1e-9 && Math.abs(p.z - z) <= 0.25 + 1e-9, 'never jumps more than half a square');
  }
  // Two shelves can sit side by side, square to square, with nothing between.
  const a = snapToGrid('shelf', 0, 8.5, 5), b = snapToGrid('shelf', 0, 10.5, 5);
  const free = createState({ seed: 5, progress: { day: 6, cash: 100000, owned: [], plots: ['annex'] } });
  C.beginBuild(free);
  const one = C.placeFixture(free, 'shelf', { ...a, rot: 0, product: 0 });
  const two = C.placeFixture(free, 'shelf', { ...b, rot: 0, product: 1 });
  assert.ok(one.ok, one.reason);
  assert.notEqual(two.reason, 'Something is already there: shelf.', 'touching footprints are fine');
});

test('a brand new shop opens with three shelves (apples, bread, milk) and stock only for them', () => {
  const s = createState({ seed: 'new' });
  assert.deepEqual(s.layout.fixtures.filter(f => f.kind === 'shelf').map(f => [f.id, PRODUCTS[f.product].id]), [['shelf0', 'apples'], ['shelf1', 'bread'], ['shelf2', 'milk']]);
  assert.deepEqual(Object.entries(s.stock.storeroom).filter(([, n]) => n > 0).map(([k]) => k).sort(), ['apples', 'bread', 'milk']);
  // Shoppers only ask for what is on the shelves.
  for (let i = 0; i < 40; i++) { s.orderCount = 5; s.day = 4; const sh = C.newCustomer(s); if (!sh.ok) continue; const last = s.shoppers.at(-1); for (const p of last.items) assert.ok([0, 1, 2].includes(p), 'wants ' + p); s.shoppers = []; s.walkers = s.walkers.filter(w => w.role === 'staff'); }
  // An older save without a layout keeps its six shelves.
  const old = createState({ seed: 'old', progress: { day: 4, cash: 5000, owned: [] } });
  assert.equal(old.layout.fixtures.filter(f => f.kind === 'shelf').length, 6);
});

test('a new shop can add three more shelves to its first room, then needs a new room for more', () => {
  const s = createState({ seed: 'three-more', starter: [3, 10, 15] });
  s.cash = 50000;
  C.beginBuild(s);
  const spots = [{ x: -1, z: 3.6 }, { x: 3, z: 0 }, { x: 3, z: 3.6 }];
  for (const [i, p] of spots.entries()) {
    const r = C.placeFixture(s, 'shelf', { ...p, rot: 0, product: [16, 20, 22][i] });
    assert.ok(r.ok, `shelf ${i + 4}: ${r.reason}`);
  }
  assert.equal(s.layout.fixtures.filter(f => f.kind === 'shelf').length, 6);
  const seventh = C.placeFixture(s, 'shelf', { x: 5.5, z: 4, rot: 90, product: 11 });
  assert.equal(seventh.ok, false);
  assert.match(seventh.reason, /Your shop is full/);
  // Selling one makes room again.
  const gone = s.layout.fixtures.find(f => f.kind === 'shelf' && f.product === 22);
  assert.ok(C.sellFixture(s, gone.id).ok);
  assert.ok(C.placeFixture(s, 'shelf', { x: 3, z: 3.6, rot: 0, product: 22 }).ok, 'room again after selling one');
  C.endBuild(s);
});

test('no new shelves until the shop grows into a new room; decorations and moves are fine', () => {
  const s = createState({ seed: 'grow', progress: { day: 3, cash: 50000, owned: [] } });
  C.beginBuild(s);
  const shelf = C.placeFixture(s, 'shelf', { x: 3, z: 1.5, rot: 0, product: 3 });
  assert.equal(shelf.ok, false);
  assert.match(shelf.reason, /Your shop is full/);
  assert.ok(C.placeFixture(s, 'plant', { x: 5.5, z: 5.5, rot: 0 }).ok, 'plants are fine');
  C.endBuild(s);
  // Bananas can't be ordered without a shelf for them.
  const fresh = createState({ seed: 'grow2', progress: { day: 3, cash: 50000, owned: [], layout: { nextId: 6, fixtures: [] } } });
  const r = C.placeOrder(fresh, [{ product: 3, cases: 1 }]);
  assert.equal(fresh.layout.fixtures.some(f => f.product === 3), false);
  assert.match(r.reason, /No shelf sells bananas/);
  // After buying the annex, a new shelf can go in.
  s.dayDone = true; C.closeDay(s); C.startDay(s);
  assert.ok(C.buyPlot(s, 'annex').ok);
  C.beginBuild(s);
  const later = C.placeFixture(s, 'shelf', { x: 11, z: 0, rot: 0, product: 3 });
  assert.ok(later.ok, later.reason);
});
