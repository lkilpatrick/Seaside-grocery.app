// The authoritative game state: plain, serializable data with no Babylon or
// DOM objects. Everything the shop knows lives here.
import { PRODUCTS, START_CASH } from './catalog.js';
import { allSlots } from './layout.js';
import { seedFrom } from './rng.js';
import { CASHIER_SPOT, IDLE_SPOTS, candidatesFor } from './staff.js';
import { newStock, stockSnapshot, SAVE_MAX } from './stock.js';
import { loadOrders, ordersForSave } from './supply.js';

export const STATE_VERSION = 2;

export function createState({ seed = Date.now(), progress = null } = {}) {
  const rngSeed = seedFrom(seed);
  const s = {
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
    today: { sales: 0, earn: 0, tips: 0, firstTry: 0, best: 0, streak: 0, auto: 0, autoGood: 0, supplies: 0, units: {} },
    // The register (issue #7): Auto serve uses the starter helper until you hire a cashier.
    register: { auto: false, serving: null },
    // Shoppers in the shop today, the line at the register, and items the player handed over.
    shoppers: [],
    queue: [],
    assisted: [],
    spawnedToday: 0,
    nextSpawnAt: 0,
    orderCount: 0,
    lastName: null,
    checkout: null,
    dayDone: false,
    closed: false,
    nextTx: 1,
    walkers: [],
    nextWalker: 1,
    booked: [],
    // Staff (issue #8). Money is only saved as it stood at the start of the day ("banked"),
    // so reloading mid-day can never be used to earn the same sales twice.
    staff: [],
    tasks: [],
    nextTask: 1,
    nextStaffId: progress?.nextStaffId ?? 1,
    staffGranted: !!progress?.staffGranted,
    banked: progress?.cash ?? START_CASH,
    candidates: [],
    // Possession (issue #9) is a view of the same shop, so it is never saved.
    possessed: null,
    // Stock (issue #10). The player's box (walking in, or as a possessed worker) is never saved.
    stock: progress?.stock ? loadStock(progress.stock, progress?.owned ?? []) : newStock(progress?.owned ?? []),
    hands: null,
  };
  // Like money, stock is saved as it stood at the start of the day (or at closing).
  s.bankedStock = stockSnapshot(s);
  // Supplier orders (issue #11). Buying is saved straight away, so an order is never lost or paid twice.
  Object.assign(s, loadOrders(progress));
  // Pip, the free starter cashier, is given once per shop. The grant is saved, so reloading cannot farm it.
  const roster = progress?.staff ? progress.staff.map(w => ({ ...w })) : [];
  if (!s.staffGranted) { roster.push({ id: 's0', name: 'Pip', role: 'cashier', trait: 'starter', station: 'register', starter: true, look: 0 }); s.staffGranted = true; }
  for (const r of roster) addStaffToFloor(s, r);
  s.candidates = candidatesFor(rngSeed, s.day, s.staff.map(w => w.name));
  return s;
}
// Rebuilds saved stock. Unknown slots are dropped and "delivered" is recomputed, so totals always add up.
function loadStock(saved, owned) {
  const slots = allSlots(owned), valid = new Set(slots.map(x => x.id)), st = newStock(owned, false);
  const int = v => (Number.isInteger(v) && v >= 0 ? v : 0);
  st.empty = [...new Set((Array.isArray(saved.empty) ? saved.empty : []).filter(id => valid.has(id)))];
  for (const k of Object.keys(st.storeroom)) st.storeroom[k] = Math.min(SAVE_MAX, int(saved.storeroom?.[k]));
  st.sold = int(saved.sold);
  st.delivered = Object.values(st.storeroom).reduce((a, b) => a + b, 0) + slots.length - st.empty.length + st.sold;
  return st;
}
// Puts a worker in the shop at their station (start of day), without walking in.
export function addStaffToFloor(s, r) {
  const idleIndex = s.staff.filter(w => w.station !== 'register').length;
  const spot = r.station === 'register' ? CASHIER_SPOT : IDLE_SPOTS[idleIndex % IDLE_SPOTS.length];
  const w = { id: s.nextWalker++, role: 'staff', state: 'walk', x: spot.x, z: spot.z, heading: r.station === 'register' ? Math.PI : 0, route: [], speed: 1 };
  s.walkers.push(w);
  const worker = { id: r.id, name: r.name, role: r.role, trait: r.trait, station: r.station ?? null, starter: !!r.starter, look: r.look ?? 0, walker: w.id, status: 'idle', task: null, cheerUntil: -1, cheerReadyAt: 0 };
  s.staff.push(worker);
  return worker;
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
export const countOf = (list, p) => list.filter(x => x === p).length;
// ---- Shoppers (issue #6) ----
export const shopperById = (s, id) => s.shoppers.find(x => x.id === id);
export const activeShoppers = s => s.shoppers.filter(x => x.state !== 'leaving');
export const isHelpable = sh => ['waiting-help', 'entering', 'shopping'].includes(sh.state) && sh.todo.length > 0;
// A few shoppers at once early on, more as the shop grows.
export const shopperCap = s => (s.day < 3 ? 3 : s.day < 5 ? 4 : 5);
export const spawnGap = s => Math.max(6, 16 - 1.5 * s.day);
// Slots no one else may take: everything in a basket plus what shoppers are reaching for.
export function takenSlots(s) {
  const taken = new Set();
  for (const sh of s.shoppers) { for (const id of sh.basket) taken.add(id); if (sh.target) taken.add(sh.target.slotId); }
  return taken;
}
// The shopper the order card talks about: the one paying, else first in line, else the first who still needs things.
export function focusShopper(s) {
  if (s.checkout) return shopperById(s, s.checkout.shopper) ?? null;
  if (s.queue.length) return shopperById(s, s.queue[0]) ?? null;
  return s.shoppers.find(isHelpable) ?? null;
}
export const basketProducts = (s, sh = focusShopper(s)) => (sh ? sh.basket.map(id => slotById(s, id).product) : []);
export const basketTotal = (s, sh = focusShopper(s)) => basketProducts(s, sh).reduce((sum, p) => sum + PRODUCTS[p].price, 0);
// True when the focus shopper has everything on their list and is ready to pay.
export function orderComplete(s, sh = focusShopper(s)) {
  return !!sh && sh.todo.length === 0 && sh.basket.length > 0 && ['queued', 'paying'].includes(sh.state);
}
// Stars: right-first-time answers count, and so do helper sales made before the customer got impatient.
export function stars(s) {
  const t = s.today, r = t.sales ? (t.firstTry + (t.autoGood || 0)) / t.sales : 0;
  return r >= 0.9 ? 3 : r >= 0.6 ? 2 : 1;
}
// The part of the state that is kept between sessions.
export function progressOf(s) {
  return {
    day: s.day, cash: s.banked, owned: [...s.owned], served: s.served, best: s.best, rng: s.rng,
    staff: s.staff.filter(w => w.status !== 'leaving').map(w => ({ id: w.id, name: w.name, role: w.role, trait: w.trait, station: w.station, starter: w.starter, look: w.look })),
    staffGranted: s.staffGranted, nextStaffId: s.nextStaffId,
    stock: s.bankedStock,
    ...ordersForSave(s),
  };
}
