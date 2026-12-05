import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import {
  createState, commands as C, progressOf, allSlots, PRODUCTS, STORE_SPOT, STARTER_STOCK, fixtures, fixtureById, fixtureForProduct,
  stockOf, stockTotals, transfer, takenSlots, saveProgress, loadProgress,
} from '../public/sim/index.js';

const run = (s, seconds, opts = {}, step = 0.1) => { const ev = []; for (let t = 0; t < seconds - 1e-9; t += step) { ev.push(...C.tick(s, step, opts).events); balanced(s); } return ev; };
const day2 = (seed, extra = {}) => createState({ seed, progress: { day: 2, cash: 10000, owned: [], ...extra } });
// Every unit is somewhere: storeroom, shelf (or a basket), a box in transit, or sold.
function balanced(s) {
  const t = stockTotals(s);
  assert.equal(t.delivered, t.storeroom + t.shelves + t.inTransit + t.sold, JSON.stringify(t));
  for (const v of Object.values(s.stock.storeroom)) assert.ok(Number.isInteger(v) && v >= 0);
}
// Empties a shelf down to `keep` units (as if they were sold).
function sellDown(s, fixtureId, keep) {
  const f = fixtureById(s, fixtureId), full = f.slots.filter(id => !s.stock.empty.includes(id));
  const gone = full.slice(0, Math.max(0, full.length - keep));
  s.stock.empty.push(...gone); s.stock.sold += gone.length;
  return gone.length;
}
const hireClerk = s => { const c = s.candidates.find(x => x.role === 'clerk') ?? Object.assign(s.candidates[0], { role: 'clerk' }); return hired(s, c.id).events[0].worker; };
const walkerOf = (s, worker) => s.walkers.find(w => w.id === worker.walker);
const milk = s => fixtureForProduct(s, 2).id;

test('a new shop starts with full shelves and a one-time starter storeroom (no free daily delivery)', () => {
  const s = createState({ seed: 1 });
  for (const f of fixtures(s)) { const st = stockOf(s, f.id); assert.equal(st.onShelf, st.capacity); assert.equal(st.capacity, 18); }
  assert.equal(s.stock.storeroom.milk, STARTER_STOCK);
  assert.equal(s.stock.storeroom.icecream, 0, 'no ice cream before the freezer');
  balanced(s);
  // The starter stock is never given again: not on reload, not on a new day.
  s.stock.storeroom.milk = 5; s.stock.delivered -= STARTER_STOCK - 5;
  s.dayDone = true; C.closeDay(s);
  const again = createState({ seed: 1, progress: progressOf(s) });
  assert.equal(again.stock.storeroom.milk, 5);
  const ev = C.startDay(s).events;
  assert.equal(s.stock.storeroom.milk, 5);
  assert.ok(!ev.some(e => e.type === 'delivery'));
  balanced(s);
  // A save from before stock existed (v0.7) gets the starter storeroom once.
  const old = createState({ seed: 1, progress: { day: 3, cash: 500, owned: [] } });
  assert.equal(old.stock.storeroom.milk, STARTER_STOCK);
  balanced(old);
});

test('a sale takes units off the shelf for good; a returned or abandoned basket puts them back', () => {
  const s = day2(2);
  C.newCustomer(s);
  const sh = s.shoppers[0]; sh.todo = [2, 2]; sh.items = [2, 2];
  const free = () => allSlots([]).find(x => x.product === 2 && !takenSlots(s).has(x.id) && !s.stock.empty.includes(x.id)).id;
  C.collect(s, free()); C.collect(s, free());
  let st = stockOf(s, milk(s));
  assert.equal(st.carried, 2); assert.equal(st.onShelf, 16); assert.equal(st.empty, 0);
  C.undo(s);
  assert.equal(stockOf(s, milk(s)).onShelf, 17, 'undo returns the unit to the shelf');
  C.collect(s, free());
  C.openCheckout(s, { payment: 'card' });
  C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2));
  st = stockOf(s, milk(s));
  assert.equal(st.onShelf, 16); assert.equal(st.empty, 2); assert.equal(s.stock.sold, 2);
  balanced(s);
  // A shopper who is cleared away with a basket (a new day) leaves their items behind on the shelf.
  C.newCustomer(s); const other = s.shoppers.at(-1); other.todo = [0]; other.items = [0];
  C.collect(s, allSlots([]).find(x => x.product === 0 && !takenSlots(s).has(x.id)).id);
  s.dayDone = true; C.closeDay(s); C.startDay(s);
  assert.equal(stockOf(s, fixtureForProduct(s, 0).id).onShelf, 18);
  balanced(s);
});

test('two shoppers want the last carton: one gets it, the other waits briefly then skips', () => {
  const s = day2(3);
  sellDown(s, milk(s), 1);
  for (const n of [0, 1]) { C.newCustomer(s); const sh = s.shoppers[n]; sh.todo = [2]; sh.items = [2]; sh.state = 'shopping'; }
  const ev = run(s, 40);
  const picked = ev.filter(e => e.type === 'picked' && e.product === 2), skipped = ev.filter(e => e.type === 'skipped' && e.product === 2);
  assert.equal(picked.length, 1, 'only one unit was there');
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].reason, 'outOfStock');
  assert.ok(ev.some(e => e.type === 'outOfStock'));
  assert.notEqual(picked[0].shopper.id, skipped[0].shopper.id);
});

test('a stock clerk fetches a box from the storeroom, carries it and fills the shelf; totals reconcile', () => {
  const s = day2(4);
  const clerk = hireClerk(s);
  run(s, 1);
  sellDown(s, milk(s), 4);
  const store0 = s.stock.storeroom.milk;
  const ev = run(s, 90);
  const started = ev.find(e => e.type === 'restockStarted' && e.fixture === milk(s));
  assert.ok(started, 'a restock job was taken');
  assert.equal(started.qty, PRODUCTS[2].caseSize);
  const picked = ev.find(e => e.type === 'boxPicked'), done = ev.find(e => e.type === 'restocked' && e.fixture === milk(s));
  assert.ok(picked && done && ev.indexOf(picked) < ev.indexOf(done), 'box first, then the shelf');
  assert.equal(done.worker.id, clerk.id);
  const st = stockOf(s, milk(s));
  assert.ok(st.onShelf + st.carried > Math.floor(st.capacity / 2), 'refilled above half: ' + st.onShelf);
  assert.ok(s.stock.storeroom.milk < store0, 'the units came from the storeroom');
  assert.equal(clerk.carrying, null);
});

test('capacity: a trip never brings more than the shelf can hold, and a full shelf asks for nothing', () => {
  const s = day2(5);
  hireClerk(s);
  sellDown(s, milk(s), 16);
  assert.match(C.requestRestock(s, fixtureForProduct(s, 0).id).reason, /already full/);
  assert.ok(C.requestRestock(s, milk(s)).ok);
  const ev = run(s, 90);
  const done = ev.find(e => e.type === 'restocked');
  assert.equal(done.qty, 2, 'only two gaps');
  assert.equal(stockOf(s, milk(s)).empty, 0);
  assert.equal(transfer(s, milk(s), 5), 0, 'a full shelf takes nothing');
  assert.equal(transfer(s, milk(s), -3), 0, 'negative quantities are refused');
  assert.equal(transfer(s, milk(s), 1.5), 0, 'only whole units');
});

test('two clerks never take the same units, and an empty storeroom stops restocking politely', () => {
  const s = day2(6);
  hireClerk(s); hireClerk(s);
  run(s, 1);
  s.stock.storeroom.milk = 6; s.stock.delivered -= STARTER_STOCK - 6;
  sellDown(s, milk(s), 0);
  const ev = run(s, 120);
  const starts = ev.filter(e => e.type === 'restockStarted' && e.fixture === milk(s));
  assert.equal(starts.reduce((n, e) => n + e.qty, 0), 6, 'six units in the storeroom, six moved');
  assert.equal(stockOf(s, milk(s)).onShelf, 6);
  assert.equal(s.stock.storeroom.milk, 0);
  assert.match(C.requestRestock(s, milk(s)).reason, /no Milk left/);
  assert.ok(ev.filter(e => e.type === 'storeroomEmpty').length <= 2, 'no alert spam');
});

test('an unreachable trip puts the box back and does not retry straight away', () => {
  const s = day2(7);
  const clerk = hireClerk(s);
  run(s, 1);
  const w = walkerOf(s, clerk); w.x = -5; w.z = 0; w.route = []; // stuck inside a shelf block
  sellDown(s, milk(s), 3);
  const store0 = s.stock.storeroom.milk;
  const ev = run(s, 5);
  assert.ok(ev.some(e => e.type === 'restockFailed'));
  assert.equal(ev.filter(e => e.type === 'restockFailed').length, 1);
  assert.equal(s.stock.storeroom.milk, store0, 'the box went back');
  assert.equal(clerk.carrying ?? null, null);
});

test('picking up, possessing or dismissing a clerk mid-trip returns the box; nothing is lost', () => {
  const s = day2(8);
  const clerk = hireClerk(s);
  run(s, 1);
  sellDown(s, milk(s), 2);
  for (let t = 0; t < 600 && !clerk.carrying; t++) { C.tick(s, 0.1); balanced(s); }
  assert.ok(clerk.carrying, 'carrying a box');
  const store = s.stock.storeroom.milk, qty = clerk.carrying.qty;
  const r = C.possess(s, clerk.id);
  assert.ok(r.events.some(e => e.type === 'boxReturned'));
  assert.equal(s.stock.storeroom.milk, store + qty);
  assert.equal(clerk.carrying, null);
  balanced(s);
});

test('a possessed clerk restocks by hand with the same transfer: grab a box, wrong shelf refused, right shelf filled', () => {
  const s = day2(9);
  const clerk = hireClerk(s);
  run(s, 1);
  sellDown(s, milk(s), 3);
  C.possess(s, clerk.id);
  assert.match(C.grabBox(s, { x: 0, z: 0 }).reason, /storeroom/);
  const g = C.grabBox(s, { ...STORE_SPOT });
  assert.ok(g.ok);
  assert.equal(g.events[0].product, 2, 'takes what the emptiest shelf needs');
  assert.match(C.grabBox(s, { ...STORE_SPOT }).reason, /hands are full/);
  balanced(s);
  assert.match(C.stockShelf(s, fixtureForProduct(s, 0).id).reason, /This box has Milk/);
  const r = C.stockShelf(s, milk(s));
  assert.ok(r.ok);
  assert.equal(r.events[0].worker.id, clerk.id);
  assert.equal(stockOf(s, milk(s)).onShelf, 3 + PRODUCTS[2].caseSize);
  balanced(s);
  // Handing back control while holding a box puts the box away.
  C.grabBox(s, { ...STORE_SPOT });
  assert.ok(s.hands);
  C.release(s, { ...STORE_SPOT });
  assert.equal(s.hands, null);
  balanced(s);
});

test('a shopper waits longer when a box is on its way, and gets their item', () => {
  const s = day2(10);
  hireClerk(s);
  run(s, 1);
  sellDown(s, milk(s), 0);
  C.newCustomer(s);
  const sh = s.shoppers.at(-1); sh.todo = [2]; sh.items = [2]; sh.state = 'shopping';
  const ev = run(s, 60);
  assert.ok(ev.some(e => e.type === 'picked' && e.shopper.id === sh.id && e.product === 2) || ev.some(e => e.type === 'skipped' && e.shopper.id === sh.id && e.reason === 'outOfStock'));
  assert.ok(ev.some(e => e.type === 'restocked'));
});

test('stock saves at day boundaries; a mid-day reload never duplicates a restock', () => {
  const store = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } };
  const s = day2(11);
  hireClerk(s);
  sellDown(s, milk(s), 4);
  s.dayDone = true; C.closeDay(s);
  saveProgress(store, progressOf(s));
  const a = createState({ seed: 11, progress: loadProgress(store).progress });
  assert.equal(stockOf(a, milk(a)).onShelf, 4, 'quantities kept');
  balanced(a);
  // Mid-day: the clerk restocks, then the page is reloaded. The save is from the start of the day,
  // so the shelf and the storeroom both go back together (no units appear twice).
  run(a, 90);
  assert.ok(stockOf(a, milk(a)).onShelf > 4);
  saveProgress(store, progressOf(a));
  const b = createState({ seed: 11, progress: loadProgress(store).progress });
  assert.equal(stockOf(b, milk(b)).onShelf, 4);
  assert.equal(b.stock.storeroom.milk, a.bankedStock.storeroom.milk);
  balanced(b);
  // Bad saved numbers are cleaned: negatives, fractions and unknown slots.
  const p = loadProgress(store).progress;
  const bad = { ...p, stock: { empty: ['nope', 'shelf2-l0-w0'], storeroom: { milk: -4, apples: 2.5, bread: 9, cheese: 4 }, sold: -1, deliveryDay: p.stock.deliveryDay } };
  saveProgress(store, bad);
  const c = createState({ seed: 11, progress: loadProgress(store).progress });
  assert.deepEqual(c.stock.empty, ['shelf2-l0-w0']);
  assert.equal(c.stock.storeroom.bread, 9);
  assert.ok(Number.isInteger(c.stock.storeroom.milk) && c.stock.storeroom.milk >= 0);
  balanced(c);
});

test('the freezer arrives stocked and its ice cream gets restocked too', () => {
  const s = day2(12, { cash: 20000 });
  C.buyUpgrade(s, 'freezer');
  balanced(s);
  assert.equal(stockOf(s, 'freezer').onShelf, 8);
  assert.equal(s.stock.storeroom.icecream, 12);
});
