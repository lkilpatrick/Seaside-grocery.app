import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import {
  createState, commands as C, progressOf, PRODUCTS, allSlots, takenSlots, fixtureForProduct, fixtureById, stockOf, stockTotals,
  saveProgress, loadProgress, createClock, advanceClock, caseCost, marginOf, suggestions, incomingUnits, DELIVERY_TIME, STOREROOM_CAP, MAX_OPEN_ORDERS,
} from '../public/sim/index.js';

const run = (s, seconds, step = 0.1) => { const ev = []; for (let t = 0; t < seconds - 1e-9; t += step) { ev.push(...C.tick(s, step).events); balanced(s); } return ev; };
const day2 = (seed, extra = {}) => createState({ seed, progress: { day: 2, cash: 10000, owned: [], ...extra } });
function balanced(s) {
  const t = stockTotals(s);
  assert.equal(t.delivered, t.storeroom + t.shelves + t.inTransit + t.sold, JSON.stringify(t));
  assert.ok(Number.isInteger(s.cash) && s.cash >= 0);
}
const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const freeze = s => JSON.stringify({ ...s, rng: 0 });
const MILK = 2;
// Takes every unit of a product out of the storeroom (as if it had been used up earlier).
function emptyStoreroom(s, p) { const k = PRODUCTS[p].id; s.stock.delivered -= s.stock.storeroom[k]; s.stock.storeroom[k] = 0; s.bankedStock.storeroom[k] = 0; }
function sellDown(s, p, keep) {
  const f = fixtureForProduct(s, p), full = f.slots.filter(id => !s.stock.empty.includes(id));
  const gone = full.slice(0, full.length - keep); s.stock.empty.push(...gone); s.stock.sold += gone.length;
}

test('wholesale prices are whole cents at about 55% of retail, and margins are positive', () => {
  for (const p of PRODUCTS) {
    assert.ok(Number.isInteger(p.cost) && Number.isInteger(p.price));
    assert.ok(p.cost >= p.price * 0.45 && p.cost <= p.price * 0.65, p.id);
  }
  assert.equal(caseCost(MILK), 1140, 'a box of 6 milk costs $11.40');
  assert.equal(marginOf(MILK), 160, 'you keep $1.60 on each milk');
  assert.equal(marginOf(MILK, {prices:{milk:400}}), 210);
  assert.equal(marginOf(MILK, {prices:{milk:175}}), -15);
});

test('buy one box of milk: exact cost, delivery after the wait, clerk fills the shelf, a shopper buys it', () => {
  const s = day2(1);
  const clerk = hired(s, (s.candidates.find(c => c.role === 'clerk') ?? Object.assign(s.candidates[0], { role: 'clerk' })).id).events[0].worker;
  emptyStoreroom(s, MILK); sellDown(s, MILK, 0);
  const cash = s.cash, banked = s.banked;
  const r = C.placeOrder(s, [{ product: MILK, cases: 1 }], { ref: 'cart-1' });
  assert.ok(r.ok);
  assert.equal(s.cash, cash - 1140); assert.equal(s.banked, banked - 1140);
  assert.equal(s.today.supplies, 1140);
  assert.equal(r.events[0].order.id, 'PO-001');
  assert.equal(incomingUnits(s, MILK), 6);
  let ev = run(s, DELIVERY_TIME - 1);
  assert.ok(!ev.some(e => e.type === 'delivered'), 'not before the van arrives');
  ev = run(s, 2);
  const d = ev.filter(e => e.type === 'delivered');
  assert.equal(d.length, 1); assert.equal(d[0].units, 6); assert.ok(d[0].complete);
  assert.equal(s.orders[0].status, 'delivered');
  ev = run(s, 60);
  assert.ok(ev.some(e => e.type === 'restocked' && e.product === MILK && e.worker.id === clerk.id));
  assert.equal(run(s, 30).filter(e => e.type === 'delivered').length, 0, 'stock is added exactly once');
  // A shopper buys a carton from that box. (Clear the shop first so there is room for them.)
  s.shoppers = []; s.queue = []; s.walkers = s.walkers.filter(w => w.role === 'staff');
  assert.ok(C.newCustomer(s).ok); const sh = s.shoppers.at(-1); sh.todo = [MILK]; sh.items = [MILK];
  const slot = allSlots([]).find(x => x.product === MILK && !takenSlots(s).has(x.id) && !s.stock.empty.includes(x.id));
  assert.ok(slot, 'milk on the shelf');
  const got = C.collect(s, slot.id);
  assert.ok(got.ok, got.reason);
  const sold = s.stock.sold;
  assert.ok(C.openCheckout(s, { payment: 'card' }).ok);
  C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2));
  assert.equal(s.stock.sold, sold + 1);
  assert.equal(s.today.units.milk, 1);
  balanced(s);
});

test('bad orders are refused and change nothing', () => {
  const s = day2(2, { cash: 2000 });
  const before = freeze(s);
  for (const [lines, why] of [
    [[], /empty/], [[{ product: MILK, cases: 0 }], /at least one/], [[{ product: MILK, cases: -2 }], /at least one/],
    [[{ product: MILK, cases: 1.5 }], /at least one/], [[{ product: 99, cases: 1 }], /not sold/], [[{ product: 6, cases: 1 }], /freezer/],
    [[{ product: MILK, cases: 11 }], /At most 10/], [[{ product: 0, cases: 10 }, { product: 1, cases: 10 }, { product: 3, cases: 10 }, { product: 4, cases: 1 }], /only holds 30/],
    [[{ product: 5, cases: 1 }], /Not enough store money/], [null, /empty/],
  ]) {
    const r = C.placeOrder(s, lines);
    assert.equal(r.ok, false); assert.match(r.reason, why);
    assert.equal(freeze(s), before);
  }
});

test("today's takings can't be spent until closing (so a reload can never turn sales into free stock)", () => {
  const s = day2(3, { cash: 1000 });
  s.cash += 5000; // sales made today, not banked yet
  assert.match(C.placeOrder(s, [{ product: 5, cases: 1 }]).reason, /after closing time/);
  s.dayDone = true; C.closeDay(s);
  assert.ok(C.placeOrder(s, [{ product: 5, cases: 1 }]).ok);
});

test('a double tap or repeated submission is only paid once', () => {
  const s = day2(4);
  const cash = s.cash;
  assert.ok(C.placeOrder(s, [{ product: MILK, cases: 1 }], { ref: 'cart-7' }).ok);
  const again = C.placeOrder(s, [{ product: MILK, cases: 1 }], { ref: 'cart-7' });
  assert.equal(again.ok, false); assert.match(again.reason, /already placed/);
  assert.equal(s.cash, cash - 1140);
  assert.equal(s.orders.length, 1);
});

test('several orders at once each arrive, merged lines, and a limit on open orders', () => {
  const s = day2(5, { cash: 50000 });
  const store0 = { ...s.stock.storeroom };
  assert.ok(C.placeOrder(s, [{ product: 0, cases: 1 }, { product: 0, cases: 1 }, { product: 1, cases: 2 }]).ok);
  assert.equal(s.orders[0].lines.length, 2, 'same product merged');
  assert.equal(s.orders[0].lines[0].cases, 2);
  run(s, 5);
  assert.ok(C.placeOrder(s, [{ product: 3, cases: 1 }]).ok);
  for (let i = 0; i < MAX_OPEN_ORDERS - 2; i++) assert.ok(C.placeOrder(s, [{ product: 4, cases: 1 }]).ok);
  assert.match(C.placeOrder(s, [{ product: 4, cases: 1 }]).reason, /Wait for some deliveries/);
  run(s, DELIVERY_TIME + 1);
  assert.equal(s.stock.storeroom.apples, store0.apples + 12);
  assert.equal(s.stock.storeroom.bread, store0.bread + 12);
  assert.equal(s.stock.storeroom.bananas, store0.bananas + 6);
  assert.ok(s.orders.every(o => o.status === 'delivered'));
});

test('a full storeroom takes what fits; the rest waits on the order and arrives later, never lost', () => {
  const s = day2(6, { cash: 50000 });
  s.stock.storeroom.milk = STOREROOM_CAP - 2; s.stock.delivered += STOREROOM_CAP - 2 - 36;
  C.placeOrder(s, [{ product: MILK, cases: 2 }]);
  const ev = run(s, DELIVERY_TIME + 1);
  assert.ok(ev.some(e => e.type === 'deliveryWaiting'));
  const o = s.orders[0];
  assert.equal(o.status, 'waiting'); assert.equal(o.lines[0].delivered, 2);
  assert.equal(s.stock.storeroom.milk, STOREROOM_CAP);
  balanced(s);
});

test('partial delivery tops up as space frees', () => {
  const s = day2(7, { cash: 50000 });
  s.stock.storeroom.milk = STOREROOM_CAP - 2; s.stock.delivered += STOREROOM_CAP - 2 - 36;
  C.placeOrder(s, [{ product: MILK, cases: 2 }]);
  run(s, DELIVERY_TIME + 1);
  // Twenty cartons leave the storeroom (as if used up); the rest of the delivery comes in.
  s.stock.storeroom.milk -= 20; s.stock.sold += 20;
  balanced(s);
  const ev = run(s, 1);
  assert.ok(ev.some(e => e.type === 'delivered' && !e.first && e.complete));
  assert.equal(s.orders[0].status, 'delivered');
  assert.equal(s.orders[0].lines[0].delivered, 12);
});

test('cancelling refunds only what has not arrived, exactly once', () => {
  const s = day2(8, { cash: 50000 });
  const cash = s.cash;
  C.placeOrder(s, [{ product: MILK, cases: 2 }]);
  const id = s.orders[0].id;
  const r = C.cancelOrder(s, id);
  assert.ok(r.ok); assert.equal(r.events[0].refund, 2280);
  assert.equal(s.cash, cash);
  assert.equal(s.today.supplies, 0);
  assert.match(C.cancelOrder(s, id).reason, /already cancelled/);
  assert.equal(s.cash, cash);
  run(s, DELIVERY_TIME + 2);
  assert.equal(s.orders[0].lines[0].delivered, 0, 'a cancelled order never arrives');
  // Partly delivered: only the undelivered part comes back.
  s.stock.storeroom.milk = STOREROOM_CAP - 6; s.stock.delivered += STOREROOM_CAP - 6 - 36;
  C.placeOrder(s, [{ product: MILK, cases: 2 }]);
  run(s, DELIVERY_TIME + 1);
  const o = s.orders.at(-1), c2 = s.cash;
  assert.equal(o.lines[0].delivered, 6);
  assert.equal(C.cancelOrder(s, o.id).events[0].refund, 6 * 190);
  assert.equal(s.cash, c2 + 6 * 190);
  // Delivered orders can't be cancelled.
  C.placeOrder(s, [{ product: 0, cases: 1 }]); run(s, DELIVERY_TIME + 1);
  assert.match(C.cancelOrder(s, s.orders.at(-1).id).reason, /already been delivered/);
  balanced(s);
});

test('pausing stops the van; reloading before it arrives keeps the order, the payment and the time left', () => {
  const store = memory();
  const s = day2(9);
  C.placeOrder(s, [{ product: MILK, cases: 1 }]);
  const clock = createClock({ step: 0.1, maxCatchUp: 0.5 });
  clock.paused = true;
  for (let i = 0; i < 100; i++) advanceClock(clock, 1, () => C.tick(s, 0.1));
  assert.equal(s.orders[0].status, 'ordered', 'paused: nothing happens');
  run(s, 10);
  saveProgress(store, progressOf(s));
  const b = createState({ seed: 9, progress: loadProgress(store).progress });
  assert.equal(b.cash, s.banked, 'the payment is saved');
  assert.equal(b.orders.length, 1);
  assert.ok(Math.abs(b.orders[0].dueAt - 20) < 0.2, 'about 20 s left');
  const milk0 = b.stock.storeroom.milk;
  assert.equal(run(b, 19).filter(e => e.type === 'delivered').length, 0);
  assert.equal(run(b, 2).filter(e => e.type === 'delivered').length, 1);
  assert.equal(b.stock.storeroom.milk, milk0 + 6);
  // Reloading after the delivery (still mid-day) keeps the boxes and never delivers them again.
  saveProgress(store, progressOf(b));
  const c = createState({ seed: 9, progress: loadProgress(store).progress });
  assert.equal(c.stock.storeroom.milk, milk0 + 6);
  assert.equal(c.orders[0].status, 'delivered');
  assert.equal(run(c, 40).filter(e => e.type === 'delivered').length, 0);
  balanced(c);
});

test('a damaged save cannot make stock free: costs and units come from the catalog', () => {
  const store = memory();
  const s = day2(10);
  C.placeOrder(s, [{ product: MILK, cases: 1 }]);
  const p = progressOf(s);
  p.orders[0].cost = 1; p.orders[0].lines[0].units = 600; p.orders[0].lines[0].unitCost = 0; p.orders[0].dueIn = -50;
  p.orders.push({ id: 'PO-999', status: 'nonsense', lines: [] });
  saveProgress(store, p);
  const b = createState({ seed: 10, progress: loadProgress(store).progress });
  assert.equal(b.orders.length, 1);
  assert.equal(b.orders[0].cost, 1140); assert.equal(b.orders[0].lines[0].units, 6);
  assert.equal(b.nextOrder, 2);
});

test('auto-reorder never buys unless switched on, then keeps a product topped up within the cash reserve', () => {
  const s = day2(11, { cash: 5000 });
  emptyStoreroom(s, MILK);
  run(s, 20);
  assert.equal(s.orders.length, 0, 'off by default');
  assert.ok(C.setAutoOrder(s, MILK, { on: true, threshold: 6, cases: 2 }).ok);
  assert.equal(C.setAutoOrder(s, MILK, { cases: 0 }).ok, false);
  assert.equal(C.setAutoOrder(s, 6, { on: true }).ok, false, 'ice cream needs the freezer');
  const ev = run(s, 10);
  const placed = ev.filter(e => e.type === 'orderPlaced' && e.auto);
  assert.equal(placed.length, 1, 'one order while one is on its way');
  assert.equal(placed[0].cost, 2280);
  run(s, DELIVERY_TIME + 6);
  assert.ok(s.stock.storeroom.milk >= 6);
  // Below the reserve it says so once and buys nothing.
  assert.ok(C.setAutoReserve(s, s.banked).ok);
  emptyStoreroom(s, MILK);
  const n = s.orders.length;
  const ev2 = run(s, 30);
  assert.equal(s.orders.length, n);
  assert.equal(ev2.filter(e => e.type === 'autoOrderSkipped').length, 1);
});

test('reorder suggestions point at what is running low', () => {
  const s = day2(12);
  assert.deepEqual(suggestions(s), {}, 'a full starter storeroom needs nothing');
  emptyStoreroom(s, MILK);
  assert.equal(suggestions(s)[MILK], 4);
  C.placeOrder(s, [{ product: MILK, cases: 4 }]);
  assert.equal(suggestions(s)[MILK], undefined, 'boxes on the way count');
});
