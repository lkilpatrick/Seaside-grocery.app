import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, commands as C, dayGoal, allSlots, takenSlots } from '../public/sim/index.js';
import { AUTO_SERVE_TIME, parseAmount } from '../public/sim/commands.js';

const freeSlot = (s, p) => allSlots(s.owned).find(x => x.product === p && !takenSlots(s).has(x.id) && !s.stock.empty.includes(x.id)).id;
const run = (s, seconds, step = 0.1) => { const ev = []; for (let t = 0; t < seconds - 1e-9; t += step) ev.push(...C.tick(s, step).events); return ev; };
const day2 = seed => createState({ seed, progress: { day: 2, cash: 10000, owned: [] } });
// Waits until someone is standing at the counter.
function untilAtCounter(s, max = 120) { for (let t = 0; t < max; t += 0.1) { C.tick(s, 0.1); const h = s.shoppers.find(x => x.id === s.queue[0]); if (h?.atCounter) return h; } return null; }

test('auto serve takes a few seconds, not an instant', () => {
  const s = day2(31);
  C.setAutoServe(s, true);
  const head = untilAtCounter(s);
  assert.ok(head);
  const cash = s.cash;
  run(s, 0.2);
  assert.ok(s.register.serving, 'the helper has started');
  assert.equal(s.cash, cash, 'no money yet');
  const events = run(s, AUTO_SERVE_TIME + 0.2);
  const sale = events.find(e => e.type === 'sale');
  assert.ok(sale && sale.auto);
  assert.equal(s.cash, cash + sale.total);
  assert.notEqual(s.register.serving?.shopper, sale.shopper.id, 'that customer is done (the next one may already be up)');
});

test('helper sales never build or break the math streak and earn smaller tips', () => {
  const s = day2(32);
  s.today.streak = 2;
  C.setAutoServe(s, true);
  untilAtCounter(s);
  const sale = run(s, AUTO_SERVE_TIME + 1).find(e => e.type === 'sale');
  assert.equal(sale.first, false);
  assert.equal(s.today.streak, 2);
  assert.equal(s.today.firstTry, 0);
  assert.equal(s.today.auto, 1);
  const full = (25 + 25 * sale.shopper.items.length);
  assert.ok(sale.tip <= Math.round(full * 0.6 / 25) * 25);
});

test('one service at a time: the manager cannot open the register while the helper is serving', () => {
  const s = day2(33);
  C.setAutoServe(s, true);
  untilAtCounter(s); run(s, 0.2);
  const r = C.openCheckout(s, { payment: 'card' });
  assert.equal(r.ok, false);
  assert.match(r.reason, /Pip is already serving/);
  assert.equal(s.checkout, null);
});

test('the helper waits while the manager has the register open', () => {
  const s = day2(34);
  const head = untilAtCounter(s);
  C.openCheckout(s, { payment: 'card' });
  C.setAutoServe(s, true);
  run(s, AUTO_SERVE_TIME + 1);
  assert.equal(s.register.serving, null, 'no helper service while the manager is serving');
  assert.equal(s.checkout.shopper, head.id);
  C.closeCheckout(s);
  run(s, 0.2);
  assert.equal(s.register.serving?.shopper, head.id, 'after Back, the helper takes over the same customer');
});

test('turning auto serve off lets the current customer finish', () => {
  const s = day2(35);
  C.setAutoServe(s, true);
  untilAtCounter(s); run(s, 0.2);
  C.setAutoServe(s, false);
  assert.ok(run(s, AUTO_SERVE_TIME + 1).some(e => e.type === 'sale'));
  assert.equal(C.setAutoServe(s, false).ok, false);
});

test('a whole day can run on auto serve, FIFO, with each sale booked once and closing paid once', () => {
  const s = day2(36);
  C.setAutoServe(s, true);
  const served = [], ready = [];
  for (let t = 0; t < 900 && !s.dayDone; t += 0.1) for (const e of C.tick(s, 0.1).events) {
    if (e.type === 'orderReady') ready.push(e.shopper.id);
    if (e.type === 'sale') served.push(e.shopper.id);
  }
  assert.ok(s.dayDone, 'the day finishes with no manager input');
  assert.equal(served.length, dayGoal(s));
  assert.deepEqual(served, ready.slice(0, served.length), 'served in the order they finished shopping');
  assert.equal(new Set(served).size, served.length, 'nobody is charged twice');
  assert.equal(s.cash, 10000 + s.today.earn);
  const goal = dayGoal(s), r = C.closeDay(s);
  assert.equal(r.events[0].summary.auto, goal);
  assert.equal(C.closeDay(s).ok, false);
  assert.ok(r.events[0].summary.stars >= 1);
});

test('Day 1 can be finished from the manager view without walking: help the tutorial shoppers, then auto serve', () => {
  const s = createState({ seed: 37 });
  run(s, 1);
  for (const p of [...s.shoppers[0].todo]) C.collect(s, freeSlot(s, p));
  C.setAutoServe(s, true);
  for (let t = 0; t < 900 && !s.dayDone; t += 0.1) {
    C.tick(s, 0.1);
    const sam = s.shoppers.find(x => x.tutorial && x.state === 'waiting-help');
    if (sam) for (const p of [...sam.todo]) C.collect(s, freeSlot(s, p));
  }
  assert.ok(s.dayDone);
  assert.equal(s.today.sales, 4);
});

test('cash payments always need some change, and wrong or empty answers are rejected', () => {
  const s = day2(38);
  untilAtCounter(s);
  C.openCheckout(s, { payment: 'cash' });
  assert.ok(s.checkout.expected > 0, 'the note is always bigger than the total');
  for (const bad of ['0', '', 'abc', '-1', '1.234']) assert.equal(C.submitAnswer(s, bad).events[0].type, 'wrongAnswer');
  assert.equal(parseAmount('1,50'), 150);
  assert.equal(parseAmount('.5'), 50);
  const r = C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2));
  assert.equal(r.events[0].type, 'sale');
  assert.equal(C.submitAnswer(s, '1').ok, false, 'a second confirm does nothing');
});

test('the last empty basket closes the day exactly once and skips no checkout', () => {
  const s = day2(123), goal = dayGoal(s);
  s.stock.empty = allSlots(s.layout).map(x => x.id);
  s.stock.storeroom = {};
  const events = run(s, 250);
  assert.equal(s.today.sales, 0);
  assert.equal(s.today.visits.length, 2 * goal);
  assert.equal(s.spawnedToday, 2 * goal);
  assert.deepEqual(events.filter(e => e.type === 'dayComplete'), [{ type: 'dayComplete', closingTime: true }]);
  assert.equal(s.shoppers.length, 0);
  const cash = s.cash;
  assert.equal(C.closeDay(s).events[0].summary.reconciles, true);
  assert.equal(C.closeDay(s).ok, false);
  assert.equal(s.cash, cash);
  assert.ok(C.startDay(s).ok);
  assert.equal(s.day, 3);
});

test('a shopper paying at the visit limit finishes before the day closes', () => {
  const s = day2(92);
  s.today.visits = Array.from({ length: 2 * dayGoal(s) - 1 }, () => ({ paid: false, found: false, missing: [] }));
  assert.ok(untilAtCounter(s));
  assert.ok(C.openCheckout(s, { payment: 'card' }).ok);
  run(s, 35);
  assert.equal(s.spawnedToday, 1);
  assert.equal(s.dayDone, false);
  const result = C.submitAnswer(s, String(s.checkout.total / 100));
  assert.deepEqual(result.events.map(e => e.type), ['sale', 'dayComplete']);
  assert.equal(s.today.sales, 1);
  assert.equal(s.dayDone, true);
  assert.ok(C.closeDay(s).events[0].summary.reconciles);
});

for (const payment of ['card', 'cash', 'auto']) {
  test('Back, Undo and a new pickup use the new price for ' + payment, () => {
    const s = createState({seed: 7});
    C.newCustomer(s);
    assert.ok(C.collect(s, freeSlot(s, 2)).ok);
    C.openCheckout(s, { payment: payment === 'cash' ? 'cash' : 'card' });
    assert.equal(s.checkout.total, 350);
    C.closeCheckout(s);
    C.setPrice(s, 2, 375);
    C.openCheckout(s);
    assert.equal(s.checkout.total, 350, 'the item was already in the basket');
    C.closeCheckout(s);
    assert.ok(C.undo(s).ok);
    assert.equal(C.openCheckout(s).ok, false, 'there is no shopper in line');
    assert.ok(C.collect(s, freeSlot(s, 2)).ok);
    if (payment === 'auto') {
      C.setAutoServe(s, true);
      const sales = run(s, 22).filter(e => e.type === 'sale');
      assert.equal(sales.length, 1);
      assert.equal(sales[0].total, 375);
    } else {
      C.openCheckout(s, { payment });
      assert.equal(s.checkout.total, 375);
      assert.equal(C.submitAnswer(s, payment === 'cash' ? '1.50' : '3.50').events[0].type, 'wrongAnswer');
      assert.equal(C.submitAnswer(s, payment === 'cash' ? '1.25' : '3.75').events[0].type, 'sale');
    }
    assert.deepEqual([s.today.sales, s.stock.sold, s.today.earn], [1, 1, 375]);
  });
}

test('Undo moves the previous customer out of line without keeping their checkout', () => {
  const s = day2(45);
  C.newCustomer(s);
  const first = s.shoppers[0];
  for (const product of [...first.todo]) C.collect(s, freeSlot(s, product));
  C.openCheckout(s); C.closeCheckout(s);
  C.newCustomer(s);
  const second = s.shoppers[1];
  for (let t = 0; t < 600 && s.queue.length < 2; t++) C.tick(s, 0.1);
  assert.deepEqual(s.queue, [first.id, second.id]);
  C.undo(s);
  assert.equal(s.queue[0], second.id);
  C.openCheckout(s);
  assert.equal(s.checkout.shopper, second.id);
});
