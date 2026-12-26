// Issue #20: ten seeded days played the way a real manager would, from a clean shop
// and from an upgraded v0.3.0 save. The run must never go negative, duplicate money,
// leave a task or a shopper stuck, or reach a cash state the shop cannot recover from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import { readFileSync } from 'node:fs';
import { createState, commands as C, progressOf, stockTotals, saveProgress, loadProgress, PRODUCTS, PLOTS, allSlots } from '../public/sim/index.js';

const memory = (initial = {}) => ({ data: { ...initial }, getItem(k) { return k in this.data ? this.data[k] : null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const STUCK = 240;  // seconds: nothing in a shop this size should take longer than this

function manage(s, day) {
  // What a careful manager does on each day of the release scenario.
  if (day === 1) { C.setAutoServe(s, true); for (const p of [0, 1, 2, 3, 4, 5]) C.setAutoOrder(s, p, { on: true, threshold: 12, cases: 2 }); }
  if (day === 2) { const c = s.candidates.find(x => x.role === 'clerk') ?? s.candidates[0]; if (c) hired(s, c.id); }
  if (day === 3) C.placeOrder(s, [{ product: 2, cases: 1 }]);
  if (day >= 4) for (const id of Object.keys(PLOTS)) if (id !== 'base' && !s.layout.plots.includes(id)) C.buyPlot(s, id);
  if (day >= 4 && s.layout.plots.length > 1) for (let p = 6; p < PRODUCTS.length; p++) C.setAutoOrder(s, p, { on: true, threshold: 8, cases: 1 });
}

function playTenDays(s, store, label) {
  const days = [];
  const firstSeen = new Map();
  for (let d = 0; d < 10; d++) {
    manage(s, d + 1);
    const start = s.cash;
    let t = 0;
    for (; t < 20000 && !s.dayDone; t++) {
      C.tick(s, 0.1);
      if (t % 10) continue;
      // Every unit is somewhere, nothing is negative.
      const st = stockTotals(s);
      assert.equal(st.delivered, st.storeroom + st.shelves + st.inTransit + st.sold, `${label} day ${s.day} stock`);
      for (const v of Object.values(s.stock.storeroom)) assert.ok(Number.isInteger(v) && v >= 0, `${label} day ${s.day} storeroom`);
      assert.ok(Number.isInteger(s.cash) && s.cash >= 0, `${label} day ${s.day} cash ${s.cash}`);
      // No task claimed for ever, no shopper stuck in one state for ever.
      for (const k of [...s.tasks.filter(x => x.claimedBy != null).map(x => 'task' + x.id), ...s.shoppers.map(x => 'shopper' + x.id + x.state)]) {
        if (!firstSeen.has(k)) firstSeen.set(k, s.time);
        else assert.ok(s.time - firstSeen.get(k) < STUCK || !k.endsWith('waiting') && !k.startsWith('task'), `${label} day ${s.day}: ${k} stuck since ${firstSeen.get(k)}`);
      }
    }
    assert.ok(s.dayDone, `${label} day ${s.day} never finished`);
    for (let i = 0; i < 100; i++) C.tick(s, 0.1);
    const r = C.closeDay(s);
    assert.ok(r.ok, r.reason);
    const sum = r.events[0].summary;
    assert.ok(sum.reconciles, `${label} day ${sum.day} does not reconcile: ${JSON.stringify(sum)}`);
    // Save at closing and reload, as the game does; the reloaded shop matches.
    assert.ok(saveProgress(store, progressOf(s)).ok);
    const loaded = createState({ seed: label + d, progress: loadProgress(store).progress });
    assert.equal(loaded.cash, s.cash, 'money survives the reload exactly once');
    assert.deepEqual(loaded.stock.storeroom, s.bankedStock.storeroom);
    s = loaded;
    C.startDay(s);
    firstSeen.clear();
    days.push({ day: sum.day, start, end: sum.endCash, earn: sum.earn, served: sum.served ?? sum.sales, plots: s.layout.plots.length, staff: s.staff.length, shells: sum.shellsAfter, minutes: +(t / 600).toFixed(1) });
  }
  return { s, days };
}

test('release scenario: ten seeded days from a clean shop', () => {
  const store = memory();
  const { s, days } = playTenDays(createState({ seed: 'release' }), store, 'clean');
  console.table(days);
  // The shop grows: it hired, expanded, and ends with more than it started with.
  assert.ok(s.staff.length >= 2, 'hired a helper');
  assert.ok(s.layout.plots.length > 1, 'bought at least one plot');
  assert.ok(days.at(-1).end > days[0].start, `money grew: ${days[0].start} to ${days.at(-1).end}`);
  // Never a day without sales after day 1 (no dead shop).
  for (const d of days) assert.ok(d.earn > 0, 'sales on day ' + d.day);
});

test('release scenario: ten seeded days from an upgraded v0.3.0 save', () => {
  const v1 = JSON.parse(readFileSync(new URL('./fixtures/save-v0.3.0.json', import.meta.url))).save;
  const store = memory({ 'seaside-groceries-save-v1': JSON.stringify(v1) });
  const { progress, source } = loadProgress(store);
  assert.equal(source, 'v1');
  const { s, days } = playTenDays(createState({ seed: 'release-v1', progress }), store, 'v0.3.0');
  console.table(days);
  assert.ok(s.owned.includes('freezer') && s.owned.includes('bell'), 'upgrades kept');
  assert.ok(days.at(-1).end >= 0);
});

test('a broke shop with nothing to sell always gets back on its feet', () => {
  const s = createState({ seed: 'broke', progress: { day: 6, cash: 0, owned: [] } });
  // Nothing in the storeroom and every shelf sold out.
  for (const k of Object.keys(s.stock.storeroom)) { s.stock.delivered -= s.stock.storeroom[k]; s.stock.storeroom[k] = 0; }
  for (const slot of allSlots(s.layout)) if (!s.stock.empty.includes(slot.id)) { s.stock.empty.push(slot.id); s.stock.sold += 1; }
  assert.equal(stockTotals(s).shelves + stockTotals(s).storeroom, 0);
  s.dayDone = true; C.closeDay(s); C.startDay(s);
  assert.equal(stockTotals(s).shelves, 12, 'the helping hand sends a free box and, with no clerk, stacks the shelf');
  C.setAutoServe(s, true);
  const c = s.candidates.find(x => x.role === 'clerk'); if (c) hired(s, c.id);
  for (let t = 0; t < 20000 && !s.dayDone; t++) C.tick(s, 0.1);
  for (let t = 0; t < 100; t++) C.tick(s, 0.1);
  const r = C.closeDay(s);
  assert.ok(r.ok && r.events[0].summary.reconciles);
  assert.ok(r.events[0].summary.earn > 0, 'the shop sold something again');
});

test('Auto serve is remembered across a reload, so Pip keeps serving', () => {
  const store = memory();
  const s = createState({ seed: 'auto' });
  C.setAutoServe(s, true);
  saveProgress(store, progressOf(s));
  assert.equal(createState({ seed: 'auto', progress: loadProgress(store).progress }).register.auto, true);
  C.setAutoServe(s, false);
  saveProgress(store, progressOf(s));
  assert.equal(createState({ seed: 'auto', progress: loadProgress(store).progress }).register.auto, false);
});

test("What's new shows once for a returning player, never for a new one", async () => {
  const { shouldShow, RELEASE, SEEN_KEY } = await import('../public/whats-new.js');
  const fresh = memory();
  assert.equal(shouldShow(fresh, { hasSave: false }), false);
  assert.equal(fresh.data[SEEN_KEY], RELEASE);
  const back = memory({ [SEEN_KEY]: '0.19.0' });
  assert.equal(shouldShow(back, { hasSave: true }), true);
  assert.equal(shouldShow(back, { hasSave: true }), false, 'only once');
  assert.equal(shouldShow(memory(), { hasSave: true }), true, 'a player from before the card existed');
});

test('Mia Kingtide nod: the Book corner waits for a new room, then brings storybooks to shelve', async () => {
  const { createState, commands: C, PRODUCTS } = await import('../public/sim/index.js');
  const s = createState({ seed: 3 }); s.day = 3; s.cash = 50000; s.banked = 50000;
  assert.ok(!C.buyUpgrade(s, 'bookcorner').ok, 'needs a new room first');
  assert.ok(C.buyPlot(s, 'annex').ok);
  assert.ok(C.buyUpgrade(s, 'bookcorner').ok);
  assert.equal(s.stock.storeroom.book, 8);
  const book = PRODUCTS.findIndex(p => p.id === 'book');
  C.beginBuild(s);
  assert.ok(C.placeFixture(s, 'shelf', { x: 11, z: 2, rot: 0, product: book }).ok, 'a Storybook shelf can be built');
});

// The 30-day browser playtest hired a second cashier and two clerks, then
// enabled auto breaks and days off. Exercise the actual roster past monthly payday.
test('a month with two checkouts survives nightly reloads, rest days and both pay schedules', () => {
  const store = memory();
  let progress = JSON.parse(readFileSync(new URL('./fixtures/playtest-day-9.json', import.meta.url)));
  const roster = progress.staff.map(w => w.id).sort();
  const paydays = [];
  for (let day = 9; day <= 38; day++) {
    const s = createState({ progress });
    assert.equal(s.day, day);
    const stations = s.staff.map(w => w.station).filter(Boolean);
    assert.ok(stations.includes('register'), 'register covered on Day ' + day);
    assert.equal(new Set(stations).size, stations.length, 'one cashier per checkout');
    for (let t = 0; t < 7000 && !s.dayDone; t++) C.tick(s, 0.1);
    assert.ok(s.dayDone, 'finished service on Day ' + day);
    for (let t = 0; t < 60; t++) C.tick(s, 0.1);
    const r = C.closeDay(s);
    assert.ok(r.ok, r.reason);
    const summary = r.events[0].summary;
    assert.ok(summary.reconciles && s.cash >= 0, 'balanced on Day ' + day);
    assert.deepEqual(summary.quits, []);
    for (const w of summary.payday) if (w.amount > 0) paydays.push([day, w.name]);
    const stock = stockTotals(s);
    assert.equal(stock.delivered, stock.shelves + stock.storeroom + stock.inTransit + stock.sold);
    assert.ok(saveProgress(store, progressOf(s)).ok);
    progress = loadProgress(store).progress;
    assert.equal(progress.cash, s.cash);
    assert.deepEqual(progress.staff.map(w => w.id).sort(), roster);
  }
  assert.deepEqual(paydays, [[15,'Juno'], [22,'Juno'], [29,'Juno'], [34,'Marlo'], [36,'Juno'], [37,'Cleo']]);
});

test('the release marker, home page, game and update card use the same version', async () => {
  const { RELEASE } = await import('../public/whats-new.js');
  const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const game = readFileSync(new URL('../public/game.html', import.meta.url), 'utf8');
  assert.ok(home.includes('<!-- Release: seaside-v' + RELEASE + ' -->'));
  assert.ok(home.includes('Version ' + RELEASE + ' ·'));
  assert.ok(game.includes('GROCERIES · v' + RELEASE + '<'));
});
