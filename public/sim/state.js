// The authoritative game state: plain, serializable data with no Babylon or
// DOM objects. Everything the shop knows lives here.
import { PRODUCTS, START_CASH } from './catalog.js';
import { allSlots } from './layout.js';
import { seedFrom } from './rng.js';

export const STATE_VERSION = 2;

export function createState({ seed = Date.now(), progress = null } = {}) {
  const rngSeed = seedFrom(seed);
  return {
    version: STATE_VERSION,
    seed: rngSeed,
    rng: progress?.rng ?? rngSeed,
    time: 0,
    // Progress that is saved between sessions.
    day: progress?.day ?? 1,
    cash: progress?.cash ?? START_CASH,
    owned: [...(progress?.owned ?? [])],
    served: progress?.served ?? 0,
    best: progress?.best ?? 0,
    // Today only.
    tipJar: 0,
    today: { sales: 0, earn: 0, tips: 0, firstTry: 0, best: 0, streak: 0 },
    basket: [],
    order: null,
    orderCount: 0,
    lastName: null,
    checkout: null,
    dayDone: false,
    closed: false,
    nextTx: 1,
    walkers: [],
    nextWalker: 1,
    booked: [],
  };
}

export const dayGoal = s => Math.min(3 + s.day, 8);
export const owns = (s, id) => s.owned.includes(id);
export const unlockedProducts = s => PRODUCTS.map((p, i) => i).filter(i => !PRODUCTS[i].unlockedBy || owns(s, PRODUCTS[i].unlockedBy));
export const patienceFor = (s, items) => (38 + 13 * items.length) * (owns(s, 'bunting') ? 1.3 : 1);

const slotCache = new Map();
export function slotsFor(s) {
  const key = owns(s, 'freezer') ? 'freezer' : 'base';
  if (!slotCache.has(key)) slotCache.set(key, new Map(allSlots(s.owned).map(slot => [slot.id, slot])));
  return slotCache.get(key);
}
export const slotById = (s, id) => slotsFor(s).get(id);
export const basketProducts = s => s.basket.map(id => slotById(s, id).product);
export const countOf = (list, p) => list.filter(x => x === p).length;
export const basketTotal = s => basketProducts(s).reduce((sum, p) => sum + PRODUCTS[p].price, 0);

export function orderComplete(s) {
  if (!s.order) return false;
  const got = basketProducts(s);
  return got.length === s.order.items.length && PRODUCTS.every((p, i) => countOf(got, i) === countOf(s.order.items, i));
}
export function stars(s) {
  const r = s.today.sales ? s.today.firstTry / s.today.sales : 0;
  return r >= 0.9 ? 3 : r >= 0.6 ? 2 : 1;
}
// The part of the state that is kept between sessions.
export function progressOf(s) {
  return { day: s.day, cash: s.cash, owned: [...s.owned], served: s.served, best: s.best, rng: s.rng };
}
