import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import {
  createState, commands as C, progressOf, saveProgress, loadProgress, gridFor, findPath, shelfPorts, PLOTS, DOOR, onFloor, floorBounds,
  wallSegments, stockOf, PRODUCTS, toCell, walkable,
} from '../public/sim/index.js';

const shop = (day, cash, extra = {}) => createState({ seed: day, progress: { day, cash, owned: [], ...extra } });
const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const SUN = 7, FISH = 8;

test('plots are locked until their day, need money and prerequisites, and can only be bought once', () => {
  const s = shop(2, 100000);
  assert.match(C.buyPlot(s, 'annex').reason, /day 3/);
  assert.match(C.buyPlot(s, 'garden').reason, /annex and the dock storage first/);
  assert.match(C.buyPlot(s, 'moon').reason, /not for sale/);
  const poor = shop(3, 1000);
  const before = JSON.stringify(poor);
  assert.match(C.buyPlot(poor, 'annex').reason, /Not enough store money/);
  assert.equal(JSON.stringify(poor), before, 'nothing changes when refused');
  const t = shop(3, 100000);
  const r = C.buyPlot(t, 'annex');
  assert.ok(r.ok);
  assert.equal(t.cash, 100000 - PLOTS.annex.cost);
  assert.match(C.buyPlot(t, 'annex').reason, /already own/);
});

test('buying the annex opens the right wall, extends the floor and the grid, and keeps the shop as it was', () => {
  const s = shop(3, 100000);
  const fixtures = JSON.stringify(s.layout.fixtures), stock = JSON.stringify(s.stock);
  assert.equal(onFloor(11, 0, 0.4, s.layout), false);
  assert.ok(wallSegments(s.layout).some(w => w.side === 'right' && w.at === 8));
  C.buyPlot(s, 'annex');
  assert.equal(onFloor(11, 0, 0.4, s.layout), true);
  assert.ok(!wallSegments(s.layout).some(w => w.side === 'right' && w.at === 8), 'the wall between is gone');
  assert.ok(wallSegments(s.layout).some(w => w.side === 'right' && w.at === 14));
  assert.deepEqual(floorBounds(s.layout), { minX: -8, maxX: 14, minZ: -7.5, maxZ: 7.5 });
  assert.equal(JSON.stringify(s.layout.fixtures), fixtures); assert.equal(JSON.stringify(s.stock), stock);
  const c = toCell(8, 0);
  assert.ok(walkable(gridFor(s.layout), c.c, c.r), 'you can walk where the wall was');
  assert.ok(findPath(gridFor(s.layout), DOOR, { x: 12, z: 3 }).ok, 'from the front door into the annex');
});

test('a sunscreen shelf in the annex gets stocked, shoppers walk to it and buy it, and it all reloads', () => {
  const store = memory();
  const s = shop(3, 100000);
  C.buyPlot(s, 'annex');
  assert.ok(PRODUCTS[SUN].unlockedBy === 'annex');
  C.beginBuild(s);
  const r = C.placeFixture(s, 'shelf', { x: 11, z: 2, rot: 0, product: SUN });
  assert.ok(r.ok, r.reason);
  assert.match(C.placeFixture(s, 'shelf', { x: 15, z: 2, rot: 0, product: SUN }).reason, /wall/);
  C.endBuild(s);
  assert.ok(C.placeOrder(s, [{ product: SUN, cases: 2 }]).ok);
  hired(s, (s.candidates.find(c => c.role === 'clerk') ?? Object.assign(s.candidates[0], { role: 'clerk' })).id);
  for (let t = 0; t < 900 && stockOf(s, 'shelf6').onShelf < 4; t++) C.tick(s, 0.1);
  assert.ok(stockOf(s, 'shelf6').onShelf >= 4, 'the clerk filled the annex shelf');
  // A shopper who wants sunscreen walks into the annex and picks some.
  s.shoppers = []; s.queue = []; s.walkers = s.walkers.filter(w => w.role === 'staff');
  C.newCustomer(s); const sh = s.shoppers[0]; sh.state = 'shopping'; sh.todo = [SUN]; sh.items = [SUN];
  let picked = false;
  for (let t = 0; t < 600 && !picked; t++) picked = C.tick(s, 0.1).events.some(e => e.type === 'picked' && e.product === SUN);
  assert.ok(picked);
  const port = shelfPorts(s.layout).find(p => p.fixture === 'shelf6' && p.x > 8);
  assert.ok(port);
  s.dayDone = true; C.closeDay(s);
  saveProgress(store, progressOf(s));
  const b = createState({ seed: 3, progress: loadProgress(store).progress });
  assert.deepEqual(b.layout.plots, ['base', 'annex']);
  assert.ok(b.layout.fixtures.some(f => f.id === 'shelf6' && f.x === 11));
  assert.ok(onFloor(11, 0, 0.4, b.layout));
});

test('the garden needs both neighbours; a save with a plot whose neighbour is missing drops it', () => {
  const s = shop(5, 100000);
  C.buyPlot(s, 'annex'); C.buyPlot(s, 'dock');
  assert.ok(C.buyPlot(s, 'garden').ok);
  assert.ok(findPath(gridFor(s.layout), DOOR, { x: 12, z: 11 }).ok);
  assert.equal(wallSegments(s.layout).filter(w => w.at === 7.5 || w.at === 8).length, 0, 'no walls left inside the shop');
  const odd = createState({ seed: 1, progress: { day: 5, cash: 10, owned: [], plots: ['garden'] } });
  assert.deepEqual(odd.layout.plots, ['base']);
  // An old save (with the freezer) still loads as the original shop.
  const old = createState({ seed: 1, progress: { day: 4, cash: 100, owned: ['freezer'] } });
  assert.deepEqual(old.layout.plots, ['base']);
  assert.equal(stockOf(old, 'freezer').capacity, 8);
});

test('shoppers only ask for things the shop has a shelf for', () => {
  const s = shop(4, 100000);
  C.buyPlot(s, 'annex');
  for (let i = 0; i < 40; i++) { const r = C.newCustomer(s); if (!r.ok) { s.shoppers = []; s.walkers = s.walkers.filter(w => w.role === 'staff'); continue; } assert.ok(!s.shoppers.at(-1).items.includes(SUN), 'no sunscreen shelf yet'); s.shoppers.pop(); }
  C.beginBuild(s); C.placeFixture(s, 'shelf', { x: 11, z: 2, rot: 0, product: SUN }); C.endBuild(s);
  let seen = false;
  for (let i = 0; i < 80 && !seen; i++) { s.shoppers = []; s.walkers = s.walkers.filter(w => w.role === 'staff'); C.newCustomer(s); seen = s.shoppers.at(-1)?.items.includes(SUN); }
  assert.ok(seen, 'now they do');
});
