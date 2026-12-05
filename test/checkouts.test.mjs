// More checkouts and more cashiers once the shop has grown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, commands as C, progressOf, saveProgress, loadProgress, stockTotals, laneSpots, checkoutsOf, staffLimit, MAX_EXTRA_CHECKOUTS } from '../public/sim/index.js';
import { hired } from './interview.mjs';

const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const grown = (extra = {}) => createState({ seed: 'lanes', progress: { day: 6, cash: 80000, owned: [], plots: ['annex'], reputation: 90, ...extra } });
const SPOT = { x: 10.5, z: -2, rot: 0 }, SPOT2 = { x: 10.5, z: 2.5, rot: 0 };
function build(s, spot = SPOT) { C.beginBuild(s); const r = C.placeFixture(s, 'checkout', spot); C.endBuild(s); assert.ok(r.ok, r.reason); return s.layout.fixtures.at(-1); }
const hireCashiers = s => s.candidates.slice().map(c => hired(s, c.id, { role: 'cashier' }).events[0].worker);
const balanced = s => { const t = stockTotals(s); assert.equal(t.delivered, t.storeroom + t.shelves + t.inTransit + t.sold); };

test('extra checkouts need a bigger shop, and there can be two of them', () => {
  const small = createState({ seed: 'lanes', progress: { day: 6, cash: 80000, owned: [] } });
  C.beginBuild(small);
  const r = C.placeFixture(small, 'checkout', { x: 3, z: 1.5, rot: 0 });
  assert.match(r.reason, /Grow your shop first/);
  const s = grown();
  build(s); build(s, SPOT2);
  assert.equal(checkoutsOf(s.layout).length, 2);
  C.beginBuild(s);
  assert.match(C.placeFixture(s, 'checkout', { x: 12.5, z: 6, rot: 0 }).reason, new RegExp('room for ' + MAX_EXTRA_CHECKOUTS));
});

test('a bigger shop has room for a bigger team', () => {
  assert.equal(staffLimit(createState({ seed: 1 })), 4);
  assert.equal(staffLimit(grown()), 6);
  assert.equal(staffLimit(grown({ plots: ['annex', 'dock', 'garden'] })), 10);
});

test('a second checkout with its own cashier serves people from the shared line; the books balance', () => {
  const s = grown(), f = build(s);
  const [first, second] = hireCashiers(s);
  // Pip already has the main register, so the first new cashier goes to the free checkout.
  assert.equal(first.station, f.id);
  assert.equal(second.station, null);
  C.setAutoServe(s, true);
  const by = {}, tx = new Set();
  let served = 0;
  for (let t = 0; t < 20000 && !s.dayDone; t++) for (const e of C.tick(s, 0.1).events) if (e.type === 'sale') {
    served++; by[e.worker] = (by[e.worker] ?? 0) + 1;
    assert.ok(!tx.has(e.txId), 'a sale is never booked twice'); tx.add(e.txId);
  }
  assert.ok(s.dayDone);
  assert.ok(by[first.name] > 0, 'checkout 2 served someone: ' + JSON.stringify(by));
  assert.ok(by.Pip > 0, 'the main register too');
  for (let t = 0; t < 100; t++) C.tick(s, 0.1);
  const sum = C.closeDay(s).events[0].summary;
  assert.ok(sum.reconciles);
  assert.equal(sum.sales, served);
  balanced(s);
});

test('if a checkout cashier is moved away mid-sale, the customer goes back in line and pays once', () => {
  const s = grown(), f = build(s);
  const lane = hireCashiers(s).find(w => w.station === f.id);
  C.setAutoServe(s, true);
  let moved = false, sales = 0;
  const tx = new Set();
  for (let t = 0; t < 20000 && !s.dayDone; t++) {
    for (const e of C.tick(s, 0.1).events) if (e.type === 'sale') { sales++; assert.ok(!tx.has(e.txId)); tx.add(e.txId); }
    if (!moved && s.lanes[f.id]?.serving) {
      const who = s.lanes[f.id].serving.shopper;
      const r = C.assignStation(s, lane.id, null);
      assert.ok(r.ok, r.reason);
      assert.ok(r.events.some(e => e.type === 'serviceInterrupted'));
      const sh = s.shoppers.find(x => x.id === who);
      assert.equal(sh.state, 'queued');
      assert.ok(s.queue.includes(who));
      moved = true;
    }
  }
  assert.ok(moved, 'the checkout served someone');
  assert.ok(s.dayDone);
  for (let t = 0; t < 100; t++) C.tick(s, 0.1);
  assert.ok(C.closeDay(s).events[0].summary.reconciles);
});

test('selling a checkout frees its cashier; a checkout someone is using cannot be sold or moved', () => {
  const s = grown(), f = build(s);
  const lane = hireCashiers(s).find(w => w.station === f.id);
  C.setAutoServe(s, true);
  for (let t = 0; t < 20000 && !s.lanes[f.id]?.serving; t++) C.tick(s, 0.1);
  C.beginBuild(s);
  assert.match(C.sellFixture(s, f.id).reason, /customer is using this checkout/);
  assert.match(C.moveFixture(s, f.id, { x: 10.5, z: 3, rot: 0 }).reason, /customer is using this checkout/);
  C.endBuild(s);
  // Take the cashier off; when the checkout is quiet it can be sold, and the cashier is free.
  C.assignStation(s, lane.id, null);
  assert.ok(!s.lanes[f.id]?.serving && !s.lanes[f.id]?.calling);
  C.assignStation(s, lane.id, f.id);
  C.beginBuild(s);
  assert.ok(C.sellFixture(s, f.id).ok);
  assert.equal(s.staff.find(w => w.id === lane.id).station, null);
});

test('a cashier on checkout 2 is saved there and starts there after a reload', () => {
  const store = memory(), s = grown(), f = build(s);
  const lane = hireCashiers(s).find(w => w.station === f.id);
  saveProgress(store, progressOf(s));
  const again = createState({ seed: 'x', progress: loadProgress(store).progress });
  const w = again.staff.find(x => x.id === lane.id), spot = laneSpots(f).cashier;
  assert.equal(w.station, f.id);
  const walker = again.walkers.find(x => x.id === w.walker);
  assert.deepEqual([walker.x, walker.z], [spot.x, spot.z]);
  // A save that names a checkout which no longer exists frees the cashier instead.
  const p = loadProgress(store).progress; p.layout.fixtures = p.layout.fixtures.filter(x => x.kind !== 'checkout');
  assert.equal(createState({ seed: 'x', progress: p }).staff.find(x => x.id === lane.id).station, null);
});

test('turned checkouts put the cashier and the customer on opposite sides, off the counter', () => {
  for (const rot of [0, 90]) {
    const f = { x: 10, z: 0, rot }, { cashier, customer } = laneSpots(f);
    assert.ok(Math.hypot(cashier.x - customer.x, cashier.z - customer.z) > 1.8);
    assert.ok(Math.abs(cashier.x - f.x) + Math.abs(cashier.z - f.z) > 0.9);
  }
  const s = grown();
  build(s, { x: 11, z: 0, rot: 90 });
});
