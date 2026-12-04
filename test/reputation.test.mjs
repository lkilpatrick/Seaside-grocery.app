import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createState, commands as C, progressOf, saveProgress, loadProgress, dayGoal, spawnGap, shopperCap, patienceFor, modifiers, shellsFor,
  nextReputation, dayScore, demandFor, CAPS, REP_STEP_MAX, allSlots, takenSlots, storeroomCap, walkSpeedOf, serveSpeedOf,
} from '../public/sim/index.js';

const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const visit = (o = {}) => ({ paid: true, found: true, missing: [], waited: false, priceOk: true, bargain: false, dept: 'Bakery', ...o });

test('seashells, bounded steps and the day score', () => {
  assert.deepEqual([0, 20, 49, 50, 90, 100].map(shellsFor), [1, 1, 2, 3, 5, 5]);
  assert.equal(nextReputation(40, 100), 40 + REP_STEP_MAX, 'at most 10 up in a day');
  assert.equal(nextReputation(40, 0), 40 - REP_STEP_MAX, 'at most 10 down in a day');
  assert.equal(nextReputation(98, 100), 99);
  assert.equal(nextReputation(2, 0), 1);
  assert.equal(nextReputation(0, 0), 0);
  const { score, part } = dayScore([visit(), visit({ found: false, missing: [{ product: 2, reason: 'outOfStock' }] }), visit({ waited: true }), visit({ priceOk: false })], 1);
  assert.deepEqual(part, { found: 0.75, wait: 0.75, price: 0.75, service: 1 });
  assert.equal(score, 78); // 40·0.75 + 30·0.75 + 20·0.75 + 10·1
});

// Two seeded shops play the same day: one runs well, the other has empty shelves and a slow line.
function playDay(seed, { stockout }) {
  const s = createState({ seed, progress: { day: 3, cash: 20000, owned: [] } });
  if (stockout) for (const sl of allSlots(s.layout).filter(x => x.product === 2 || x.product === 1)) if (!s.stock.empty.includes(sl.id)) { s.stock.empty.push(sl.id); s.stock.sold++; }
  if (stockout) for (const k of ['milk', 'bread']) { s.stock.delivered -= s.stock.storeroom[k]; s.stock.storeroom[k] = 0; }
  C.setAutoServe(s, !stockout);
  let served = 0;
  for (let t = 0; t < 8000 && !s.dayDone; t++) {
    C.tick(s, 0.1);
    // The slow shop serves by hand only after the customer has waited a long time.
    const head = s.shoppers.find(x => x.id === s.queue[0]);
    if (stockout && head?.atCounter && head.patience / head.maxPatience < 0.3 && !s.checkout) { C.openCheckout(s, { payment: 'card' }); C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2)); served++; }
  }
  for (let t = 0; t < 100; t++) C.tick(s, 0.1);
  if (!s.dayDone) s.dayDone = true;
  return C.closeDay(s).events[0].summary;
}

test('a well-run shop gains reputation; one with empty shelves and long waits loses it, and the report says why', () => {
  const good = playDay(5, { stockout: false }), bad = playDay(5, { stockout: true });
  console.log('good', good.score, JSON.stringify(good.part), 'bad', bad.score, JSON.stringify(bad.part));
  assert.ok(good.repAfter > good.repBefore, 'good: ' + good.repBefore + ' → ' + good.repAfter + ' score ' + good.score);
  assert.ok(good.repAfter > bad.repAfter, 'the well-run shop ends the day better rated');
  assert.ok(good.score - bad.score >= 15, 'and the scores show it: ' + good.score + ' vs ' + bad.score);
  assert.ok(bad.part.found < good.part.found && bad.part.wait < good.part.wait);
  assert.ok(bad.reviews.some(r => /none|Waited/.test(r.text)), JSON.stringify(bad.reviews));
  assert.ok(bad.advice.some(a => /shelves full|line faster/.test(a)), JSON.stringify(bad.advice));
  assert.ok(good.reviews.length >= 1 && good.reviews.length <= 3);
  assert.ok(good.reviews.every(r => r.text.length < 60), 'short enough to read aloud');
});

test('demand grows gently with reputation and is always capped', () => {
  const at = rep => { const s = createState({ seed: 1, progress: { day: 4, cash: 100, owned: [] } }); s.reputation = rep; return { goal: dayGoal(s), gap: spawnGap(s), cap: shopperCap(s) }; };
  const low = at(0), mid = at(50), high = at(100);
  assert.ok(low.gap > mid.gap && mid.gap > high.gap, 'shoppers come more often');
  assert.ok(high.gap >= 5, 'never faster than every 5 seconds');
  assert.equal(low.goal, 7); assert.equal(high.goal, 9);
  assert.ok(high.cap <= 6);
  assert.ok(demandFor(100) / demandFor(0) < 1.5);
  const later = createState({ seed: 1, progress: { day: 30, cash: 100, owned: [], reputation: 100 } });
  assert.ok(dayGoal(later) <= 10 && shopperCap(later) <= 6 && spawnGap(later) >= 5);
});

test('upgrades each apply once, are capped, and survive a reload; old upgrade saves keep working', () => {
  const store = memory();
  const s = createState({ seed: 2, progress: { day: 3, cash: 100000, owned: ['bunting', 'aquarium', 'sneakers'] } });
  const pip = s.staff[0];
  const base = serveSpeedOf(s, pip), walk = walkSpeedOf(s, pip);
  assert.ok(Math.abs(walk - 1.15) < 1e-9, 'sneakers: helpers walk 15% faster');
  assert.ok(C.buyUpgrade(s, 'scanner').ok);
  assert.match(C.buyUpgrade(s, 'scanner').reason, /already own/);
  assert.ok(Math.abs(serveSpeedOf(s, pip) / base - 1.3) < 1e-9);
  assert.equal(storeroomCap(s), 60);
  assert.ok(C.buyUpgrade(s, 'storeroom').ok);
  assert.equal(storeroomCap(s), 100);
  // Lots of decorations still can't push patience past the cap.
  const m = modifiers(s, 50);
  assert.ok(m.patience <= CAPS.patience && m.tips <= CAPS.tips && m.staffWalk <= CAPS.walk);
  assert.ok(patienceFor(s, [0]) <= 51 * CAPS.patience);
  saveProgress(store, progressOf(s));
  const b = createState({ seed: 2, progress: loadProgress(store).progress });
  assert.deepEqual([...b.owned].sort(), ['aquarium', 'bunting', 'scanner', 'sneakers', 'storeroom']);
  assert.equal(storeroomCap(b), 100);
  assert.ok(Math.abs(serveSpeedOf(b, b.staff[0]) - 1.3) < 1e-9);
});

test('reputation and the last report are saved; old saves start at 3 shells', () => {
  const store = memory();
  const s = createState({ seed: 3, progress: { day: 2, cash: 100, owned: [] } });
  assert.equal(shellsFor(s.reputation), 3);
  s.reputation = 77; s.lastReport = { day: 2, score: 80, repAfter: 77, part: { found: 1, wait: 0.5, price: 1, service: 1 } };
  saveProgress(store, progressOf(s));
  const b = createState({ seed: 3, progress: loadProgress(store).progress });
  assert.equal(b.reputation, 77); assert.equal(b.lastReport.part.wait, 0.5);
});
