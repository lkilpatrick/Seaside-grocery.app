import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import {
  createState, commands as C, progressOf, saveProgress, loadProgress, PRODUCTS, allSlots, takenSlots, priceOf, priceRange, wagesSoFar,
  dailyWage, createClock, advanceClock, stockOf, STORE_SPOT,
} from '../public/sim/index.js';

const shop = (seed, extra = {}) => createState({ seed, progress: { day: 2, cash: 10000, owned: [], ...extra } });
const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const run = (s, seconds, step = 0.1) => { const ev = []; for (let t = 0; t < seconds - 1e-9; t += step) ev.push(...C.tick(s, step).events); return ev; };
const MILK = 2;
const free = (s, p) => allSlots(s.layout).find(x => x.product === p && !takenSlots(s).has(x.id) && !s.stock.empty.includes(x.id)).id;
function sell(s, items, { payment = 'card' } = {}) {
  s.shoppers = []; s.queue = []; s.walkers = s.walkers.filter(w => w.role === 'staff');
  C.newCustomer(s); const sh = s.shoppers.at(-1); sh.items = [...items]; sh.todo = [...items];
  for (const p of items) assert.ok(C.collect(s, free(s, p)).ok);
  assert.ok(C.openCheckout(s, { payment }).ok);
  return C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2)).events.find(e => e.type === 'sale');
}
// These payroll tests are about daily pay, which is how workers from before job interviews (#30)
// are still paid, so the hire has no weekly or monthly agreement.
const hireRole = (s, role) => { const c = s.candidates.find(x => x.role === role) ?? Object.assign(s.candidates[0], { role }); delete c.pay; return hired(s, c.id).events[0].worker; };

test('prices move in 25 cent steps between half and double; baskets keep the price they were picked at', () => {
  const s = shop(1);
  const r = priceRange(MILK);
  assert.deepEqual([r.min, r.max, r.suggested], [175, 700, 350]);
  const before = JSON.stringify(s.prices);
  for (const [v, why] of [[360, /steps of 25/], [150, /too cheap/], [725, /Nobody would pay/], [3.5, /steps of 25/]]) { assert.match(C.setPrice(s, MILK, v).reason, why); assert.equal(JSON.stringify(s.prices), before); }
  // A carton picked at $3.50 is still $3.50 after the price goes up.
  s.shoppers = []; C.newCustomer(s); const sh = s.shoppers[0]; sh.items = [MILK]; sh.todo = [MILK];
  C.collect(s, free(s, MILK));
  assert.ok(C.setPrice(s, MILK, 400).ok);
  assert.equal(priceOf(s, MILK), 400);
  C.openCheckout(s, { payment: 'card' });
  assert.equal(s.checkout.total, 350);
  assert.ok(C.setPrice(s, MILK, 350).ok);
  assert.deepEqual(s.prices, {}, 'back to the suggested price');
});

test('shoppers react gently to price, and leave things that are far too pricey', () => {
  const s = shop(2);
  for (const [price, feel] of [[300, 'bargain'], [375, 'fair'], [500, 'pricey'], [600, 'tooPricey']]) {
    C.setPrice(s, MILK, price);
    s.shoppers = []; s.walkers = s.walkers.filter(w => w.role === 'staff');
    C.newCustomer(s); const sh = s.shoppers.at(-1); sh.state = 'shopping'; sh.items = [MILK]; sh.todo = [MILK];
    const ev = run(s, 0.3);
    assert.equal(ev.find(e => e.type === 'priceReaction')?.feel, feel, price + '');
    if (feel === 'tooPricey') assert.ok(ev.some(e => e.type === 'skipped' && e.reason === 'tooPricey'));
  }
});

test('the cost of things sold uses the average cost; a full day reconciles to the cent', () => {
  const s = shop(3);
  const start = s.cash;
  C.setPrice(s, MILK, 400);
  const a = sell(s, [MILK, MILK, 0]);
  assert.equal(a.total, 400 + 400 + 125);
  assert.equal(s.today.cogs, 190 * 2 + 70);
  // Buy stock (cash out, not a cost), and get a refund on part of it.
  C.placeOrder(s, [{ product: MILK, cases: 1 }, { product: 0, cases: 1 }]);
  C.cancelOrder(s, s.orders[0].id);
  C.placeOrder(s, [{ product: 1, cases: 1 }]);
  sell(s, [1]);
  s.dayDone = true;
  const r = C.closeDay(s).events[0].summary;
  assert.equal(r.startCash, start);
  assert.equal(r.earn, 925 + 250);
  assert.equal(r.cogs, 190 * 2 + 70 + 140);
  assert.equal(r.gross, r.earn - r.cogs);
  assert.equal(r.operating, r.gross + r.tips - r.todayWages);
  assert.equal(r.endCash, s.cash);
  assert.ok(r.reconciles, 'start + money in - money out = end');
  assert.equal(r.endCash, start + r.earn + r.tips - r.supplies - r.wages - r.building - r.upgrades);
});

test('wages build up with time worked (not while paused), are paid once at closing, and a reload cannot pay twice', () => {
  const store = memory();
  const s = shop(4);
  assert.equal(wagesSoFar(s), 0, 'Pip is free');
  const clerk = hireRole(s, 'clerk');
  const clock = createClock({ step: 0.1, maxCatchUp: 0.5 });
  clock.paused = true;
  for (let i = 0; i < 50; i++) advanceClock(clock, 1, () => C.tick(s, 0.1));
  assert.equal(wagesSoFar(s), 0, 'nothing while paused');
  run(s, 120);
  assert.equal(wagesSoFar(s), 100, 'two minutes at 50¢ a minute');
  C.beginBuild(s); run(s, 60); C.endBuild(s);
  assert.equal(wagesSoFar(s), 100, 'nothing while building');
  s.dayDone = true;
  const cash = s.cash + s.tipJar;
  const r = C.closeDay(s).events[0].summary;
  assert.equal(r.wages, 100); assert.equal(s.cash, cash - 100);
  assert.equal(r.payslips[0].name, clerk.name);
  assert.equal(C.closeDay(s).ok, false, 'closing again does nothing');
  saveProgress(store, progressOf(s));
  const b = createState({ seed: 4, progress: loadProgress(store).progress });
  assert.equal(b.cash, s.cash, 'the paid amount is saved');
  assert.ok(b.paidDays.includes(2));
  assert.equal(wagesSoFar(b), 0);
});

test('a helper who leaves is paid for their time; hiring needs a day of wages', () => {
  const s = shop(5, { cash: 150 });
  const c = s.candidates.find(x => x.role === 'cashier') ?? s.candidates[0];
  assert.match(hired(s, c.id).reason, /wages/);
  s.cash = 10000; s.banked = 10000;
  const w = hireRole(s, 'cashier');
  run(s, 60);
  C.dismiss(s, w.id);
  run(s, 60);
  assert.equal(wagesSoFar(s), 60, 'one minute at 60¢, then nothing after leaving');
  assert.ok(dailyWage('cashier') > 100 && dailyWage('cashier') < 400, 'about $2 a day');
});

test('never below zero: wages that cannot be paid wait for the next payday', () => {
  const s = shop(6);
  hireRole(s, 'clerk'); hireRole(s, 'cashier');
  run(s, 300);
  const d = 200 - s.cash; s.cash += d; s.banked += d; s.dayStartCash += d; s.dayDone = true;
  const owed = wagesSoFar(s);
  const r = C.closeDay(s).events[0].summary;
  assert.equal(s.cash, 0); assert.equal(r.wages, 200); assert.equal(s.wagesDue, owed - 200);
  assert.ok(r.reconciles);
  C.startDay(s); s.cash += 5000; s.banked += 5000; s.dayStartCash += 5000; s.dayDone = true;
  const r2 = C.closeDay(s).events[0].summary;
  assert.equal(s.wagesDue, 0);
  assert.ok(r2.wages >= owed - 200, 'the left-over wages are paid first');
  assert.ok(r2.reconciles);
});

test('a shop with no money and nothing to sell gets a free box, at most every 3 days', () => {
  const s = shop(7, { cash: 300 });
  for (const k of Object.keys(s.stock.storeroom)) { s.stock.delivered -= s.stock.storeroom[k]; s.stock.storeroom[k] = 0; }
  for (const f of s.layout.fixtures) for (const sl of allSlots(s.layout).filter(x => x.fixture === f.id)) if (!s.stock.empty.includes(sl.id)) { s.stock.empty.push(sl.id); s.stock.sold++; }
  s.dayDone = true; C.closeDay(s);
  const ev = C.startDay(s).events;
  const gift = ev.find(e => e.type === 'helpingHand');
  assert.ok(gift); assert.equal(gift.units, 12); assert.equal(gift.product, 0, 'apples are the cheapest');
  // No clerk yet, so the supplier also stacks the shelf (issue #20).
  assert.equal(gift.stacked, 12);
  assert.equal(s.stock.storeroom.apples, 0);
  const back = allSlots(s.layout).filter(x => x.product === 0 && !s.stock.empty.includes(x.id)).map(x => x.id);
  assert.equal(back.length, 12);
  s.stock.empty.push(...back); s.stock.delivered -= 12; s.dayDone = true; C.closeDay(s);
  assert.ok(!C.startDay(s).events.some(e => e.type === 'helpingHand'), 'not again the next day');
});

test('an older save (cash only, no prices or wages) still loads', () => {
  const s = createState({ seed: 1, progress: { day: 3, cash: 4321, owned: ['freezer'] } });
  assert.equal(s.cash, 4321); assert.deepEqual(s.prices, {}); assert.equal(s.wagesDue, 0);
  assert.equal(s.costPool.milk.units, 18 + 36);
});

test('balance: with Pip and a stock clerk, a careful shop can afford a new shelf about every 2 days (Days 1 to 5)', () => {
  const s = createState({ seed: 'balance' });
  C.setAutoServe(s, true);
  for (const p of [0, 1, 2, 3, 4, 5]) C.setAutoOrder(s, p, { on: true, threshold: 12, cases: 2 });
  const cashAt = [];
  let hired = false;
  for (let d = 1; d <= 5; d++) {
    cashAt.push(s.cash);
    if (d === 2 && !hired) { hireRole(s, 'clerk'); hired = true; }
    for (let t = 0; t < 15000 && !s.dayDone; t++) C.tick(s, 0.1);
    assert.ok(s.dayDone, 'day ' + d + ' finished');
    run(s, 10);
    C.closeDay(s);
    assert.ok(s.cash >= 0);
    C.startDay(s);
  }
  cashAt.push(s.cash);
  const twoDay = [cashAt[3] - cashAt[1], cashAt[5] - cashAt[3]];
  // Ordering stock spends money on things the shop keeps, so count what is in the storeroom too.
  console.log('balance', cashAt.map(c => (c / 100).toFixed(2)).join(' → '));
  assert.ok(twoDay.every(g => g >= 3000), 'two-day gains ' + twoDay.map(g => '$' + (g / 100).toFixed(2)).join(', ') + ' (cash at day starts ' + cashAt.map(c => (c / 100).toFixed(2)).join(', ') + ')');
});

test('a shopper rejects every overpriced duplicate but reacts only once', () => {
  const s = shop(2);
  C.setPrice(s, MILK, 550);
  C.newCustomer(s);
  const sh = s.shoppers[0];
  sh.items = [MILK, MILK, MILK];
  sh.todo = [...sh.items];
  sh.state = 'shopping';
  const events = run(s, 1);
  assert.deepEqual(sh.skipped, [MILK, MILK, MILK]);
  assert.equal(events.filter(e => e.shopper === sh && e.type === 'priceReaction').length, 1);
  assert.deepEqual(sh.basket, []);
  assert.equal(s.today.visits[0].paid, false);
});

test('a changed price is checked on arrival and on handoff, without repricing earlier picks', () => {
  const s = shop(3);
  C.newCustomer(s);
  const sh = s.shoppers[0];
  sh.items = [MILK, MILK, MILK];
  sh.todo = [...sh.items]; sh.state = 'shopping';
  assert.ok(C.collect(s, free(s, MILK)).ok);
  run(s, 0.1);
  assert.equal(sh.target.product, MILK);
  C.setPrice(s, MILK, 550);
  assert.match(C.collect(s, free(s, MILK)).reason, /too pricey/);
  assert.equal(sh.todo.length, 2);
  for (let i = 0; i < 300 && !sh.skipped.length; i++) C.tick(s, 0.1);
  assert.deepEqual(sh.skipped, [MILK]);
  C.setPrice(s, MILK, 325);
  assert.ok(C.collect(s, free(s, MILK)).ok);
  assert.deepEqual(sh.basket.map(id => sh.prices[id]), [350,325]);
});
