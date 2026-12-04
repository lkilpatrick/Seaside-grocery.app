// Every change to the shop goes through a command. A command either succeeds
// and returns { ok: true, events }, or is rejected with { ok: false, reason }
// and leaves the state exactly as it was.
import { PRODUCTS, UPGRADES, NAMES, TUTORIAL_ORDERS, BASKET_LIMIT, money } from './catalog.js';
import { nextRandom, pickRandom } from './rng.js';
import { DOOR, COUNTER_SPOT } from './layout.js';
import { gridFor, routeTo, stepWalker } from './nav.js';
import {
  dayGoal, owns, unlockedProducts, patienceFor, slotById, basketProducts, countOf,
  basketTotal, orderComplete, stars,
} from './state.js';

const ok = (events = []) => ({ ok: true, events });
const no = reason => ({ ok: false, reason, events: [] });

function makeOrder(s) {
  const index = s.orderCount;
  if (s.day === 1 && index < TUTORIAL_ORDERS.length) return { ...TUTORIAL_ORDERS[index], items: [...TUTORIAL_ORDERS[index].items] };
  const pool = unlockedProducts(s);
  const min = s.day < 3 ? 1 : s.day < 6 ? 2 : 3;
  const max = Math.min(5, 1 + Math.ceil(s.day / 1.5));
  const n = min + Math.floor(nextRandom(s) * (max - min + 1));
  const items = [];
  for (let i = 0; i < n; i++) {
    let p = pickRandom(s, pool);
    if (s.day < 3) while (items.includes(p) && items.length < pool.length) p = pickRandom(s, pool);
    items.push(p);
  }
  // New items show up more often right after they are unlocked.
  if (owns(s, 'freezer') && nextRandom(s) < 0.35 && !items.includes(6)) items[0] = 6;
  items.sort((a, b) => a - b);
  let name = pickRandom(s, NAMES);
  if (name === s.lastName) name = pickRandom(s, NAMES);
  return { name, items };
}

export function newCustomer(s) {
  if (s.order) return no('A customer is already being served.');
  if (s.dayDone) return no('The shop is closed for today.');
  const base = makeOrder(s);
  const maxPatience = patienceFor(s, base.items);
  s.orderCount++;
  s.lastName = base.name;
  s.order = { id: 'o' + s.orderCount + '-d' + s.day, ...base, maxPatience, patience: maxPatience, arrived: false, look: Math.floor(nextRandom(s) * 4294967296) };
  // The customer walks in from the front door to the counter along the navigation grid.
  const w = { id: s.nextWalker++, orderId: s.order.id, role: 'customer', state: 'enter', x: DOOR.x, z: DOOR.z, heading: 0, route: [] };
  const route = routeTo(gridFor(s.owned), w, COUNTER_SPOT);
  s.walkers.push(w);
  s.order.walker = w.id;
  return ok([{ type: 'customer', order: s.order, walker: w }, ...(route.ok ? [] : [{ type: 'noRoute', walker: w.id, reason: route.reason }])]);
}

export function customerArrived(s) {
  if (!s.order || s.order.arrived) return no('Nobody is walking in.');
  s.order.arrived = true;
  return ok([{ type: 'arrived', order: s.order }]);
}

export function collect(s, slotId) {
  if (!s.order) return no('Your next customer is on the way!');
  if (s.checkout?.open) return no('Finish the checkout first.');
  const slot = slotById(s, slotId);
  if (!slot) return no('That shelf is empty.');
  if (s.basket.includes(slotId)) return no('That item is already in your basket.');
  if (s.basket.length >= BASKET_LIMIT) return no('Your basket is full. Use Undo to put something back.');
  const p = PRODUCTS[slot.product];
  if (countOf(basketProducts(s), slot.product) >= countOf(s.order.items, slot.product)) return no('This customer does not need more ' + p.name + '.');
  s.basket.push(slotId);
  const events = [{ type: 'collected', slotId, product: slot.product }];
  if (orderComplete(s)) events.push({ type: 'orderReady' });
  return ok(events);
}

export function undo(s) {
  if (!s.basket.length) return no('Your basket is empty.');
  if (s.checkout?.open) return no('Finish the checkout first.');
  const slotId = s.basket.pop();
  return ok([{ type: 'returned', slotId, product: slotById(s, slotId).product }]);
}

// Opens the register. Reopening after Back keeps the same payment, so a
// child cannot reroll an awkward cash amount.
export function openCheckout(s, { payment } = {}) {
  if (!s.order) return no('There is no customer to serve.');
  if (s.checkout?.open) return no('The register is already open.');
  if (!orderComplete(s)) return no('Check the customer order. Undo extra items or collect what is missing.');
  if (!s.checkout) {
    const total = basketTotal(s);
    const roll = nextRandom(s);
    const card = payment ? payment === 'card' : roll < 0.5;
    // Early days use the next $5 note; later days sometimes hand over a bigger note.
    let note = 500;
    if (s.day >= 3) { const r = nextRandom(s); note = r < 0.55 ? 500 : r < 0.85 ? 1000 : 2000; }
    const paid = Math.ceil((total + 1) / note) * note;
    s.checkout = { txId: 'tx' + s.nextTx++, total, card, paid, expected: card ? total : paid - total, attempts: 0, open: true };
  } else s.checkout.open = true;
  return ok([{ type: 'checkoutOpened', checkout: s.checkout }]);
}

export function closeCheckout(s) {
  if (!s.checkout?.open) return no('The register is not open.');
  s.checkout.open = false;
  return ok([{ type: 'checkoutClosed' }]);
}

export function parseAmount(text) {
  const a = String(text ?? '').trim();
  if (!(/^\d+(?:[.,]\d{0,2})?$/.test(a) || /^[.,]\d{1,2}$/.test(a))) return null;
  return Math.round(Number(a.replace(',', '.')) * 100);
}
export function hintFor(c) {
  if (c.card) return 'Try adding one price at a time. Write each running total on the receipt in your head!';
  return 'Count up from ' + money(c.total) + ' to ' + money(c.paid) + '. How much did you add?';
}

export function submitAnswer(s, text) {
  const c = s.checkout;
  if (!c?.open) return no('The register is not open.');
  const cents = parseAmount(text);
  if (cents !== c.expected) {
    c.attempts++;
    s.today.streak = 0;
    return ok([{ type: 'wrongAnswer', attempts: c.attempts, hint: c.attempts >= 2 ? hintFor(c) : null }]);
  }
  return finalizeSale(s);
}

// The one place money from a sale is booked. A transaction id can only ever be booked once.
export function finalizeSale(s) {
  const c = s.checkout, o = s.order;
  if (!c || !o) return no('No sale to finish.');
  if (s.booked.includes(c.txId)) return no('This sale was already completed.');
  const first = c.attempts === 0;
  // Tips reward speed and getting it right first time. They go in the tip jar until closing time.
  const frac = Math.max(0, o.patience / o.maxPatience);
  let tip = (25 + 25 * o.items.length) * frac * (first ? 1 : 0.5);
  if (first && s.today.streak + 1 >= 3) tip *= 1.5;
  if (owns(s, 'aquarium')) tip *= 1.25;
  tip = Math.round(tip / 25) * 25;
  const t = s.today;
  if (first) { t.firstTry++; t.streak++; t.best = Math.max(t.best, t.streak); s.best = Math.max(s.best, t.streak); }
  s.cash += c.total; s.served++; t.sales++; t.earn += c.total; t.tips += tip; s.tipJar += tip;
  s.booked = [...s.booked.slice(-49), c.txId];
  const sale = { type: 'sale', txId: c.txId, total: c.total, tip, first, streak: t.streak, order: o, slots: [...s.basket] };
  const w = s.walkers.find(x => x.id === o.walker);
  if (w) { w.state = 'leave'; routeTo(gridFor(s.owned), w, DOOR); }
  s.basket = []; s.checkout = null; s.order = null;
  const events = [sale];
  if (t.sales >= dayGoal(s)) { s.dayDone = true; events.push({ type: 'dayComplete' }); }
  return ok(events);
}

// people: extra bodies to walk around (for example the player when walking in the shop).
export function tick(s, dt, { people = [] } = {}) {
  s.time += dt;
  const events = [];
  const grid = gridFor(s.owned), everyone = [...s.walkers, ...people];
  for (const w of s.walkers) {
    const result = stepWalker(w, dt, grid, everyone);
    if (result !== 'arrived') continue;
    if (w.state === 'enter') {
      w.state = 'wait'; w.heading = 0;
      if (s.order && s.order.walker === w.id && !s.order.arrived) { s.order.arrived = true; events.push({ type: 'arrived', order: s.order }); }
    } else if (w.state === 'leave') { w.state = 'gone'; events.push({ type: 'walkerGone', walker: w.id }); }
  }
  s.walkers = s.walkers.filter(w => w.state !== 'gone');
  const o = s.order;
  if (o && o.arrived && !s.checkout?.open && o.patience > 0) {
    o.patience = Math.max(0, o.patience - dt);
    if (o.patience === 0) events.push({ type: 'patienceOut', order: o });
  }
  return ok(events);
}

// Closing time: empty the tip jar into the store money, exactly once.
export function closeDay(s) {
  if (!s.dayDone) return no('There are still customers to serve today.');
  if (s.closed) return no('The shop is already closed.');
  const tips = s.tipJar;
  const summary = {
    day: s.day, sales: s.today.sales, earn: s.today.earn, tips, firstTry: s.today.firstTry,
    best: s.today.best, stars: stars(s), cashAfter: s.cash + tips,
  };
  s.cash += tips; s.tipJar = 0; s.closed = true; s.day++;
  return ok([{ type: 'dayClosed', summary }]);
}

export function startDay(s) {
  if (!s.closed) return no('Close the shop first.');
  s.closed = false; s.dayDone = false; s.order = null; s.basket = []; s.checkout = null; s.walkers = [];
  s.today = { sales: 0, earn: 0, tips: 0, firstTry: 0, best: 0, streak: 0 };
  s.orderCount = Math.max(s.orderCount, TUTORIAL_ORDERS.length);
  return ok([{ type: 'dayStarted', day: s.day, goal: dayGoal(s) }]);
}

export function buyUpgrade(s, id) {
  const u = UPGRADES.find(x => x.id === id);
  if (!u) return no('Unknown upgrade.');
  if (owns(s, id)) return no('You already own the ' + u.name + '.');
  if (s.cash < u.cost) return no('Not enough store money yet.');
  s.cash -= u.cost; s.owned.push(id);
  return ok([{ type: 'upgradeBought', id }]);
}
