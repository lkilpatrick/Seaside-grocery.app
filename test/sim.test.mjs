import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, commands as C, dayGoal, allSlots, PRODUCTS, STORE_SPOT, fixtureForProduct, stockTotals, createClock, advanceClock, progressOf, takenSlots, focusShopper, isHelpable, shopperCap } from '../public/sim/index.js';

const snapshot = s => JSON.stringify(s);
const freeSlot = (s, product) => allSlots(s.owned).find(x => x.product === product && !takenSlots(s).has(x.id) && !s.stock.empty.includes(x.id)).id;
const helpable = s => s.shoppers.find(isHelpable);
const run = (s, seconds, step = 0.1) => { const events = []; for (let t = 0; t < seconds - 1e-9; t += step) events.push(...C.tick(s, step).events); return events; };

// Hands the first shopper who still needs things everything on their list, then pays.
function serve(s, { payment, wrongFirst = false } = {}) {
  const sh = helpable(s);
  assert.ok(sh, 'someone to help');
  for (const p of [...sh.todo]) {
    // Shelves really empty now (v0.8): restock by hand when one runs out.
    if (!allSlots(s.owned).some(x => x.product === p && !takenSlots(s).has(x.id) && !s.stock.empty.includes(x.id))) {
      if (!s.stock.storeroom[PRODUCTS[p].id]) { s.stock.storeroom[PRODUCTS[p].id] += 24; s.stock.delivered += 24; } // a delivery, as if ordered
      assert.ok(C.grabBox(s, { ...STORE_SPOT, product: p }).ok, 'storeroom has ' + PRODUCTS[p].name);
      assert.ok(C.stockShelf(s, fixtureForProduct(s, p).id).ok);
    }
    assert.ok(C.collect(s, freeSlot(s, p)).ok);
  }
  assert.equal(s.queue[0], sh.id, 'they are first in line');
  assert.ok(C.openCheckout(s, { payment }).ok);
  if (wrongFirst) C.submitAnswer(s, '0.01');
  return C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2));
}

test('tutorial customers are Alex (milk) then Sam (apples and bread)', () => {
  const s = createState({ seed: 'x' });
  C.newCustomer(s);
  assert.equal(s.shoppers[0].name, 'Alex');
  assert.deepEqual(s.shoppers[0].items, [2]);
  assert.equal(s.shoppers[0].state, 'waiting-help');
  serve(s, { payment: 'card' });
  C.newCustomer(s);
  const sam = s.shoppers.find(x => x.state !== 'leaving');
  assert.equal(sam.name, 'Sam');
  assert.deepEqual(sam.items, [0, 1]);
});

test('card total and cash change match v0.3 prices', () => {
  const s = createState({ seed: 1 });
  C.newCustomer(s);
  C.collect(s, freeSlot(s, 2));
  C.openCheckout(s, { payment: 'card' });
  assert.equal(s.checkout.expected, 350);
  assert.equal(C.submitAnswer(s, '3.50').events[0].type, 'sale');
  assert.equal(s.cash, 10350);
  C.newCustomer(s); C.collect(s, freeSlot(s, 0)); C.collect(s, freeSlot(s, 1));
  C.openCheckout(s, { payment: 'cash' });
  assert.equal(s.checkout.paid, 500);
  assert.equal(s.checkout.expected, 125);
});

test('same seed and same commands give identical state', () => {
  const replay = () => {
    const s = createState({ seed: 42 });
    run(s, 30);
    for (let i = 0; i < 3; i++) { if (helpable(s)) serve(s, { wrongFirst: i === 1 }); run(s, 15); }
    return snapshot(s);
  };
  assert.equal(replay(), replay());
});

test('rejected commands leave the state unchanged', () => {
  const s = createState({ seed: 3 });
  const before = snapshot(s);
  for (const r of [C.collect(s, freeSlot(s, 0)), C.undo(s), C.openCheckout(s), C.closeDay(s), C.buyUpgrade(s, 'nope'), C.startDay(s)]) assert.equal(r.ok, false);
  assert.equal(snapshot(s), before);
  C.newCustomer(s);
  const mid = snapshot(s);
  assert.match(C.collect(s, freeSlot(s, 0)).reason, /Alex does not need more Apples/);
  assert.equal(C.collect(s, 'not-a-slot').ok, false);
  assert.equal(C.openCheckout(s).ok, false, 'nobody in line yet');
  assert.equal(snapshot(s), mid);
});

test('a sale is booked exactly once', () => {
  const s = createState({ seed: 5 });
  C.newCustomer(s); C.collect(s, freeSlot(s, 2)); C.openCheckout(s, { payment: 'card' });
  const cashBefore = s.cash;
  assert.ok(C.submitAnswer(s, '3.50').ok);
  assert.equal(s.cash, cashBefore + 350);
  assert.equal(C.submitAnswer(s, '3.50').ok, false);
  assert.equal(C.finalizeSale(s).ok, false);
  assert.equal(s.cash, cashBefore + 350);
});

test('reopening the register keeps the same payment', () => {
  const s = createState({ seed: 9 });
  C.newCustomer(s); C.collect(s, freeSlot(s, 2)); C.openCheckout(s);
  const first = { ...s.checkout };
  C.closeCheckout(s);
  assert.equal(s.shoppers[0].state, 'queued');
  C.openCheckout(s);
  assert.equal(s.checkout.txId, first.txId);
  assert.equal(s.checkout.paid, first.paid);
  assert.equal(s.checkout.card, first.card);
});

test('wrong answers break the streak and give a counting-up hint after two tries', () => {
  const s = createState({ seed: 2 });
  C.newCustomer(s); C.collect(s, freeSlot(s, 2)); C.openCheckout(s, { payment: 'cash' });
  assert.equal(C.submitAnswer(s, '9').events[0].hint, null);
  assert.match(C.submitAnswer(s, '9').events[0].hint, /Count up from \$3\.50 to \$5\.00/);
  const sale = C.submitAnswer(s, '1.50').events[0];
  assert.equal(sale.first, false);
  assert.equal(s.today.firstTry, 0);
});

test('fast first-try service fills the tip jar and builds a streak', () => {
  const s = createState({ seed: 4 });
  for (let i = 0; i < 3; i++) { C.newCustomer(s); serve(s); }
  assert.equal(s.today.streak, 3);
  assert.ok(s.tipJar > 0);
  assert.equal(s.cash, 10000 + s.today.earn, 'tips stay in the jar until closing');
});

test('patience runs down only while waiting in line, pauses at the register, never below zero', () => {
  const s = createState({ seed: 6 });
  s.day = 2; // Day 1's tutorial shoppers never tire
  C.newCustomer(s);
  const sh = s.shoppers[0], max = sh.maxPatience;
  run(s, 5);
  assert.equal(sh.patience, max, 'not in line yet');
  C.collect(s, freeSlot(s, 2));
  run(s, 2);
  assert.ok(sh.patience < max, 'waiting in line');
  C.openCheckout(s, { payment: 'card' });
  const atOpen = sh.patience; run(s, 5);
  assert.equal(sh.patience, atOpen, 'paused while paying');
  C.closeCheckout(s); run(s, 1000, 1);
  assert.equal(sh.patience, 0);
  C.openCheckout(s);
  assert.equal(C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2)).events[0].tip, 0);
});

test('closing time pays the tip jar once and starts the next day', () => {
  const s = createState({ seed: 7 });
  for (let i = 0; i < dayGoal(s); i++) { C.newCustomer(s); serve(s); }
  assert.equal(s.dayDone, true);
  assert.equal(C.newCustomer(s).ok, false);
  const jar = s.tipJar, cash = s.cash;
  assert.equal(C.closeDay(s).events[0].summary.tips, jar);
  assert.equal(s.cash, cash + jar);
  assert.equal(s.day, 2);
  assert.equal(C.closeDay(s).ok, false, 'no second payout');
  assert.equal(s.cash, cash + jar);
  assert.ok(C.startDay(s).ok);
  assert.equal(dayGoal(s), 5 + (s.reputation >= 80 ? 2 : s.reputation >= 60 ? 1 : 0), 'day 2 goal (a well-liked shop gets a little more)');
  assert.deepEqual([s.shoppers.length, s.queue.length, s.walkers.filter(w => w.role !== 'staff').length, s.assisted.length], [0, 0, 0, 0], 'a fresh shop floor');
  assert.equal(s.staff.length, 1, 'Pip is back at work');
  C.newCustomer(s);
  assert.equal(s.shoppers[0].tutorial, false, 'tutorial does not repeat');
});

test('upgrades cost money once and unlock ice cream', () => {
  const s = createState({ seed: 8, progress: { day: 3, cash: 9000, owned: [] } });
  assert.equal(C.buyUpgrade(s, 'freezer').ok, true);
  assert.equal(s.cash, 1000);
  assert.equal(C.buyUpgrade(s, 'freezer').ok, false);
  assert.equal(C.buyUpgrade(s, 'aquarium').ok, false, 'cannot afford');
  let sawIceCream = false;
  for (let i = 0; i < 40 && !sawIceCream; i++) { s.shoppers = []; s.walkers = []; C.newCustomer(s); sawIceCream = s.shoppers[0].items.includes(6); }
  assert.ok(sawIceCream);
  assert.equal(PRODUCTS[6].price, 225);
});

test('cash never goes negative across a long seeded run', () => {
  const s = createState({ seed: 11 });
  for (let d = 0; d < 6; d++) {
    while (!s.dayDone) { if (!helpable(s)) C.newCustomer(s); serve(s, { wrongFirst: s.today.sales % 3 === 1 }); }
    C.closeDay(s);
    for (const id of ['bell', 'bunting', 'sneakers', 'aquarium', 'freezer']) C.buyUpgrade(s, id);
    assert.ok(s.cash >= 0);
    C.startDay(s);
  }
  assert.equal(s.day, 7);
  const t = stockTotals(s);
  assert.equal(t.delivered, t.storeroom + t.shelves + t.inTransit + t.sold, 'every unit is accounted for');
  assert.ok(t.sold > 30);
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

// ---- Shoppers who shop by themselves (issue #6) ----
const day2 = seed => createState({ seed, progress: { day: 2, cash: 10000, owned: [] } });

test('shoppers arrive on a schedule, never more than the cap, and only enough for the goal', () => {
  const s = day2(21);
  let most = 0;
  for (let t = 0; t < 120; t += 0.1) { C.tick(s, 0.1); most = Math.max(most, s.shoppers.filter(x => x.state !== 'leaving').length); }
  assert.ok(most >= 2, 'several shoppers at once');
  assert.ok(most <= shopperCap(s));
  assert.equal(s.spawnedToday, Math.min(dayGoal(s), shopperCap(s)), 'nobody extra arrives while the first ones wait to pay');
});

test('shoppers fill their own baskets with exactly their list, then line up first come first served', () => {
  const s = day2(22);
  const readyOrder = [];
  for (let t = 0; t < 120; t += 0.1) for (const e of C.tick(s, 0.1).events) if (e.type === 'orderReady') readyOrder.push(e.shopper.id);
  assert.ok(s.queue.length >= 2);
  assert.deepEqual(s.queue, readyOrder.slice(0, s.queue.length), 'queue is FIFO by finishing time');
  for (const id of s.queue) {
    const sh = s.shoppers.find(x => x.id === id);
    const got = sh.basket.map(slot => allSlots([]).find(x => x.id === slot).product).sort();
    assert.deepEqual(got, [...sh.items].sort(), `${sh.name} has exactly their list`);
  }
  const all = s.shoppers.flatMap(x => x.basket);
  assert.equal(new Set(all).size, all.length, 'no item is in two baskets');
  assert.equal(s.today.sales, 0, 'nobody counts as served before paying');
  assert.ok(s.shoppers.find(x => x.id === s.queue[0]).atCounter, 'the first in line stands at the counter');
});

test('serving the line moves everyone up and keeps baskets separate', () => {
  const s = day2(23);
  run(s, 120);
  const [first, second] = s.queue;
  C.openCheckout(s, { payment: 'card' });
  assert.equal(s.checkout.shopper, first);
  C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2));
  assert.equal(s.queue[0], second);
  run(s, 15);
  assert.ok(s.shoppers.find(x => x.id === second).atCounter);
  assert.equal(s.shoppers.some(x => x.id === first), false, 'the first shopper has walked out');
});

test('Alex waits a long time for help (90 seconds on Day 1), then shops by himself', () => {
  const s = createState({ seed: 24 });
  run(s, 0.1);
  const alex = s.shoppers[0];
  assert.equal(alex.state, 'waiting-help');
  run(s, 60);
  assert.equal(alex.state, 'waiting-help');
  const events = run(s, 60);
  assert.ok(events.some(e => e.type === 'shopperState' && e.note === 'selfService'));
  assert.ok(events.some(e => e.type === 'picked' && e.product === 2));
  assert.equal(s.queue[0], alex.id);
  assert.equal(s.shoppers.length, 1, 'Sam only comes after Alex is served');
});

// Sam's tomato bubble used to hide the missing bread for the rest of a 90-second wait.
function tomatoShop() {
  const s = createState({ seed: 58, starter: [11, 1, 3] });
  function give(product) {
    const slot = allSlots(s.layout).find(x => x.product === product && !takenSlots(s).has(x.id) && !s.stock.empty.includes(x.id));
    const result = C.collect(s, slot.id);
    assert.ok(result.ok, result.reason);
    return slot.id;
  }
  C.setAutoServe(s, true);
  run(s, 0.1);
  give(3); // Alex gets the bananas.
  let sam;
  for (let i = 0; i < 300 && !(sam?.helpWait > 0); i++) {
    C.tick(s, 0.1);
    sam = s.shoppers.find(sh => sh.tutorial && sh.name === 'Sam');
  }
  assert.deepEqual(sam.todo, [1, 11]);
  assert.equal(sam.helpWait, 0.1);
  return { s, sam, give };
}

test('Sam gets the missing item after ten seconds and pays for each item once', () => {
  for (const [first, missing] of [[11, 1], [1, 11]]) {
    const { s, sam, give } = tomatoShop();
    run(s, 3);
    const given = give(first);
    run(s, 9.9);
    assert.equal(sam.state, 'waiting-help');
    assert.deepEqual(sam.todo, [missing]);
    run(s, 0.1);
    assert.equal(sam.state, 'shopping');
    const events = run(s, 120).filter(e => e.shopper === sam);
    const picks = events.filter(e => e.type === 'picked');
    assert.deepEqual(picks.map(e => e.product), [missing]);
    const sales = events.filter(e => e.type === 'sale');
    assert.equal(sales.length, 1);
    assert.equal(sales[0].total, 425);
    assert.deepEqual(sales[0].slots, [given, picks[0].slotId]);
    assert.equal(s.dayDone, true);
    assert.equal(s.today.sales, 4);
  }
});

test('Sam waits at most twenty seconds, even after a late handoff or undo', () => {
  for (const late of [false, true]) {
    const { s, sam, give } = tomatoShop();
    run(s, 18);
    if (late) {
      give(11);
      give(1);
      assert.equal(sam.state, 'queued');
      assert.ok(C.undo(s).ok);
      assert.deepEqual(sam.todo, [1]);
    }
    run(s, 1.8);
    assert.equal(sam.state, 'waiting-help');
    run(s, 0.1);
    assert.equal(sam.state, 'shopping');
    if (late) {
      give(1);
      assert.ok(C.undo(s).ok);
      assert.equal(sam.state, 'shopping', 'undo cannot send Sam back to the door');
    }
  }
});

test('helping crosses the item off the list, so a shopper never picks it twice', () => {
  const s = day2(25);
  let sh;
  for (let t = 0; t < 30 && !(sh = s.shoppers.find(x => x.target)); t += 0.1) C.tick(s, 0.1);
  assert.ok(sh, 'someone is reaching for something');
  const product = sh.target.product, wanted = sh.items.filter(p => p === product).length;
  const helped = s.shoppers.find(x => isHelpable(x) && x.todo.includes(product));
  assert.ok(C.collect(s, freeSlot(s, product)).ok);
  run(s, 120);
  const got = helped.basket.map(slot => allSlots([]).find(x => x.id === slot).product).filter(p => p === product).length;
  assert.equal(got, helped.items.filter(p => p === product).length, 'exactly the number they wanted, no duplicate pick');
  assert.ok(wanted >= 1);
});

test('undo takes back a handed-over item and sends the shopper back to shopping', () => {
  const s = createState({ seed: 26 });
  C.newCustomer(s);
  C.collect(s, freeSlot(s, 2));
  assert.deepEqual(s.queue, [s.shoppers[0].id]);
  assert.ok(C.undo(s).ok);
  assert.deepEqual(s.queue, []);
  assert.deepEqual(s.shoppers[0].todo, [2]);
  assert.equal(s.shoppers[0].state, 'waiting-help');
  assert.equal(C.undo(s).ok, false);
});

test('an unavailable item is skipped, and an empty-handed shopper leaves without counting as a sale', () => {
  const s = day2(27);
  // Another shopper is holding every carton of milk.
  const milk = allSlots([]).filter(x => x.product === 2).map(x => x.id);
  s.shoppers.push({ id: 'holder', name: 'Holder', items: [], tutorial: false, walker: -1, state: 'queued', todo: [], basket: milk, skipped: [], target: null, browse: 0, helpWait: 0, maxPatience: 1, patience: 1 });
  C.newCustomer(s);
  const sh = s.shoppers[1]; sh.items = [2]; sh.todo = [2];
  const events = run(s, 40);
  assert.ok(events.some(e => e.type === 'skipped' && e.product === 2 && e.reason === 'outOfStock'));
  assert.ok(events.some(e => e.type === 'leftEmpty' && e.shopper.id === sh.id));
  assert.equal(s.today.sales, 0);
  assert.equal(s.queue.includes(sh.id), false);
});

test('a new day starts with no leftover shoppers, reservations or line', () => {
  const s = day2(28);
  run(s, 20);
  assert.ok(s.shoppers.length > 0);
  s.dayDone = true; C.closeDay(s); C.startDay(s);
  assert.equal(takenSlots(s).size, 0);
  assert.deepEqual(s.queue, []);
  assert.equal(focusShopper(s), null);
});

test('fast speed doubles steps without increasing the catch-up cap', () => {
  const clock = createClock();
  const sizes = [];
  const record = step => sizes.push(step);
  assert.equal(advanceClock(clock, .2, record), 2);
  clock.speed = 2;
  assert.equal(advanceClock(clock, .2, record), 4);
  assert.equal(advanceClock(clock, 30, record), 5);
  assert.ok(sizes.every(step => step === .1));
  assert.equal(advanceClock(clock, .2, () => { clock.paused = true; }), 1);
  assert.equal(advanceClock(clock, 30, record), 0);
  clock.paused = false;
  assert.equal(advanceClock(clock, .05, record), 1);
});

test('tutorial shoppers never tire, and nobody in line tires while the player does the checkout math', () => {
  const s = createState({ seed: 6 });
  C.newCustomer(s);
  const alex = s.shoppers[0];
  assert.equal(alex.tutorial, true);
  C.collect(s, freeSlot(s, alex.todo[0]));
  run(s, 300, 1);
  assert.equal(alex.patience, alex.maxPatience, 'tutorial shopper is still happy');
  // Day 2: two shoppers in line; while the first one's checkout is open, the second keeps their patience.
  const t = createState({ seed: 7 }); t.day = 2;
  C.newCustomer(t); C.newCustomer(t);
  const [a, b] = t.shoppers;
  for (const sh of [a, b]) { sh.state = 'queued'; sh.todo = []; t.queue.push(sh.id); }
  C.openCheckout(t, { payment: 'card' });
  const before = b.patience; run(t, 20, 1);
  assert.equal(b.patience, before, 'second in line waits patiently during the math');
  C.closeCheckout(t); run(t, 2, 1);
  assert.ok(b.patience < before, 'and tires again once the math screen is closed');
});

test('a new shop opens with three random products, and its first shoppers want them', async () => {
  const { pickStarter, STARTER_POOL, PRODUCTS, createState, commands: Cmd } = await import('../public/sim/index.js');
  assert.ok(PRODUCTS.length >= 20, 'at least double the original ten products');
  const seen = new Set();
  for (let seed = 1; seed < 400; seed++) {
    const pick = pickStarter(seed * 104729);
    assert.equal(new Set(pick).size, 3);
    for (const p of pick) { assert.ok(STARTER_POOL.includes(p)); assert.ok(!PRODUCTS[p].unlockedBy); seen.add(p); }
  }
  assert.equal(seen.size, STARTER_POOL.length, 'every starter product can come up');
  const start = pickStarter(42);
  const s = createState({ seed: 42, starter: start });
  assert.deepEqual(s.layout.fixtures.filter(f => f.kind === 'shelf').map(f => f.product), start);
  for (const p of start) assert.ok(s.stock.storeroom[PRODUCTS[p].id] > 0, 'a starter storeroom for each starting product');
  // The tutorial shoppers, then everyone else on day 1, ask only for what is on those shelves.
  const asked = [];
  for (let i = 0; i < 12; i++) {
    s.dayDone = false; s.closed = false; s.shoppers = []; s.walkers = s.walkers.filter(w => w.role !== 'customer');
    const r = Cmd.newCustomer(s);
    assert.ok(r.ok, r.reason);
    const sh = s.shoppers.at(-1);asked.push({ name: sh.name, items: sh.items });
  }
  assert.deepEqual(asked[0], { name: 'Alex', items: [start[2]] });
  assert.deepEqual(asked[1], { name: 'Sam', items: [start[0], start[1]].sort((a, b) => a - b) });
  for (const a of asked) for (const p of a.items) assert.ok(start.includes(p), `${a.name} asked only for starting products`);
  // A bad list falls back to the classic apples, bread and milk; a saved shop keeps its own shelves.
  assert.deepEqual(createState({ seed: 1, starter: [0, 0, 1] }).layout.fixtures.filter(f => f.kind === 'shelf').map(f => f.product), [0, 1, 2]);
  assert.deepEqual(createState({ seed: 1, starter: [0, 1, 6] }).layout.fixtures.filter(f => f.kind === 'shelf').map(f => f.product), [0, 1, 2]);
});
