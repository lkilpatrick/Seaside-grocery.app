import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, commands as C, dayGoal, allSlots, PRODUCTS, createClock, advanceClock, progressOf } from '../public/sim/index.js';

const slotFor = (product, skip = 0, owned = ['freezer']) => allSlots(owned).filter(s => s.product === product)[skip].id;
const snapshot = s => JSON.stringify(s);

// Collects the current order, opens the register and pays with the right answer.
function serve(s, { payment, wrongFirst = false } = {}) {
  const used = {};
  for (const p of s.order.items) { used[p] = (used[p] ?? -1) + 1; assert.ok(C.collect(s, slotFor(p, used[p])).ok); }
  assert.ok(C.openCheckout(s, { payment }).ok);
  if (wrongFirst) C.submitAnswer(s, '0.01');
  const c = s.checkout;
  return C.submitAnswer(s, (c.expected / 100).toFixed(2));
}

test('tutorial customers are Alex (milk) then Sam (apples and bread)', () => {
  const s = createState({ seed: 'x' });
  C.newCustomer(s);
  assert.equal(s.order.name, 'Alex');
  assert.deepEqual(s.order.items, [2]);
  serve(s, { payment: 'card' });
  C.newCustomer(s);
  assert.equal(s.order.name, 'Sam');
  assert.deepEqual(s.order.items, [0, 1]);
});

test('card total and cash change match v0.3 prices', () => {
  const s = createState({ seed: 1 });
  C.newCustomer(s); C.collect(s, slotFor(2));
  C.openCheckout(s, { payment: 'card' });
  assert.equal(s.checkout.expected, 350);
  const r = C.submitAnswer(s, '3.50');
  assert.equal(r.events[0].type, 'sale');
  assert.equal(s.cash, 10350);
  C.newCustomer(s); C.collect(s, slotFor(0)); C.collect(s, slotFor(1));
  C.openCheckout(s, { payment: 'cash' });
  assert.equal(s.checkout.paid, 500);
  assert.equal(s.checkout.expected, 125);
});

test('same seed and same commands give identical state', () => {
  const run = () => {
    const s = createState({ seed: 42 });
    for (let i = 0; i < 4; i++) { C.newCustomer(s); C.customerArrived(s); for (let k = 0; k < 30; k++) C.tick(s, 0.1); serve(s, { wrongFirst: i === 2 }); }
    C.closeDay(s); C.startDay(s); C.newCustomer(s);
    return snapshot(s);
  };
  assert.equal(run(), run());
});

test('rejected commands leave the state unchanged', () => {
  const s = createState({ seed: 3 });
  const before = snapshot(s);
  for (const r of [C.collect(s, slotFor(0)), C.undo(s), C.openCheckout(s), C.closeDay(s), C.buyUpgrade(s, 'nope'), C.startDay(s)]) assert.equal(r.ok, false);
  assert.equal(snapshot(s), before);
  C.newCustomer(s);
  const mid = snapshot(s);
  assert.equal(C.collect(s, slotFor(0)).ok, false, 'Alex does not want apples');
  assert.equal(C.collect(s, 'not-a-slot').ok, false);
  assert.equal(C.openCheckout(s).ok, false, 'basket incomplete');
  assert.equal(C.newCustomer(s).ok, false, 'one customer at a time');
  assert.equal(snapshot(s), mid);
});

test('a sale is booked exactly once', () => {
  const s = createState({ seed: 5 });
  C.newCustomer(s); C.collect(s, slotFor(2)); C.openCheckout(s, { payment: 'card' });
  const cashBefore = s.cash;
  assert.ok(C.submitAnswer(s, '3.50').ok);
  assert.equal(s.cash, cashBefore + 350);
  assert.equal(C.submitAnswer(s, '3.50').ok, false);
  assert.equal(C.finalizeSale(s).ok, false);
  assert.equal(s.cash, cashBefore + 350);
});

test('reopening the register keeps the same payment', () => {
  const s = createState({ seed: 9 });
  C.newCustomer(s); C.collect(s, slotFor(2)); C.openCheckout(s);
  const first = { ...s.checkout };
  C.closeCheckout(s); C.openCheckout(s);
  assert.equal(s.checkout.txId, first.txId);
  assert.equal(s.checkout.paid, first.paid);
  assert.equal(s.checkout.card, first.card);
});

test('wrong answers break the streak and give a counting-up hint after two tries', () => {
  const s = createState({ seed: 2 });
  C.newCustomer(s); C.collect(s, slotFor(2)); C.openCheckout(s, { payment: 'cash' });
  assert.equal(C.submitAnswer(s, '9').events[0].hint, null);
  assert.match(C.submitAnswer(s, '9').events[0].hint, /Count up from \$3\.50 to \$5\.00/);
  const sale = C.submitAnswer(s, '1.50').events[0];
  assert.equal(sale.first, false);
  assert.equal(s.today.firstTry, 0);
});

test('fast first-try service fills the tip jar and builds a streak', () => {
  const s = createState({ seed: 4 });
  for (let i = 0; i < 3; i++) { C.newCustomer(s); C.customerArrived(s); serve(s); }
  assert.equal(s.today.streak, 3);
  assert.ok(s.tipJar > 0);
  assert.equal(s.cash, 10000 + s.today.earn, 'tips stay in the jar until closing');
});

test('patience runs down only while the customer waits, and never below zero', () => {
  const s = createState({ seed: 6 });
  C.newCustomer(s);
  const max = s.order.maxPatience;
  C.tick(s, 0.5);
  assert.equal(s.order.patience, max, 'still walking in');
  assert.equal(s.order.arrived, false);
  let steps = 0;
  while (!s.order.arrived && steps < 200) { C.tick(s, 0.1); steps++; }
  assert.ok(s.order.arrived, 'the customer walks to the counter by themselves');
  for (let i = 0; i < 1000; i++) C.tick(s, 1);
  assert.equal(s.order.patience, 0);
  C.collect(s, slotFor(2)); C.openCheckout(s, { payment: 'card' });
  assert.equal(C.submitAnswer(s, '3.50').events[0].tip, 0);
});

test('closing time pays the tip jar once and starts the next day', () => {
  const s = createState({ seed: 7 });
  for (let i = 0; i < dayGoal(s); i++) { C.newCustomer(s); C.customerArrived(s); serve(s); }
  assert.equal(s.dayDone, true);
  assert.equal(C.newCustomer(s).ok, false);
  const jar = s.tipJar, cash = s.cash;
  const r = C.closeDay(s);
  assert.equal(r.events[0].summary.tips, jar);
  assert.equal(s.cash, cash + jar);
  assert.equal(s.day, 2);
  assert.equal(C.closeDay(s).ok, false, 'no second payout');
  assert.equal(s.cash, cash + jar);
  assert.ok(C.startDay(s).ok);
  assert.equal(dayGoal(s), 5);
  C.newCustomer(s);
  assert.notEqual(s.order.name + s.order.items, 'Alex2', 'tutorial does not repeat');
});

test('upgrades cost money once and unlock ice cream', () => {
  const s = createState({ seed: 8, progress: { day: 3, cash: 9000, owned: [] } });
  assert.equal(C.buyUpgrade(s, 'freezer').ok, true);
  assert.equal(s.cash, 1000);
  assert.equal(C.buyUpgrade(s, 'freezer').ok, false);
  assert.equal(C.buyUpgrade(s, 'aquarium').ok, false, 'cannot afford');
  assert.equal(s.cash, 1000);
  let sawIceCream = false;
  for (let i = 0; i < 40 && !sawIceCream; i++) { s.order = null; s.dayDone = false; C.newCustomer(s); sawIceCream = s.order.items.includes(6); }
  assert.ok(sawIceCream);
  assert.ok(PRODUCTS[6].price === 225);
});

test('cash never goes negative across a long seeded run', () => {
  const s = createState({ seed: 11 });
  for (let d = 0; d < 6; d++) {
    while (!s.dayDone) { C.newCustomer(s); C.customerArrived(s); for (let k = 0; k < 50; k++) C.tick(s, 0.1); serve(s, { wrongFirst: s.today.sales % 3 === 1 }); }
    C.closeDay(s);
    for (const id of ['bell', 'bunting', 'sneakers', 'aquarium', 'freezer']) C.buyUpgrade(s, id);
    assert.ok(s.cash >= 0);
    C.startDay(s);
  }
  assert.equal(s.day, 7);
  assert.ok(progressOf(s).served >= 4 + 5 + 6 + 7 + 8 + 8);
});

test('the clock uses fixed steps and caps catch-up after a pause', () => {
  const clock = createClock({ step: 0.1, maxCatchUp: 0.5 });
  let steps = 0;
  advanceClock(clock, 0.25, () => steps++);
  assert.equal(steps, 2);
  clock.paused = true;
  assert.equal(advanceClock(clock, 5, () => steps++), 0);
  clock.paused = false;
  assert.equal(advanceClock(clock, 60, () => steps++), 5, 'a 60 second gap is capped at 0.5 s');
});
