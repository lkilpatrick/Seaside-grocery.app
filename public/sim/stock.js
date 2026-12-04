// Finite stock (issue #10). Every slot on a shelf holds one unit or is empty.
// A unit is always in exactly one place: the storeroom, on a shelf (perhaps in a
// shopper's basket, still owed to its slot), in a box being carried, or sold.
// Counts are whole numbers only.
import { PRODUCTS } from './catalog.js';
import { SHELVES, allSlots } from './layout.js';

// The storeroom is behind a "Staff only" door on the left wall.
export const STAFF_DOOR = { x: -7.95, z: 1.8 };
// Where a worker (or the player) stands to fetch a box.
export const STORE_SPOT = { x: -7.25, z: 1.8 };
export const STORE_REACH = 1.6;
// Each product's storeroom holds at most this many units.
export const STOREROOM_CAP = 60;
// Starter delivery: until wholesale ordering arrives (#11), the storeroom is topped up to
// this many units of each product once at the start of each day. Remove in #11.
export const STARTER_STOCK = 36;
// A clerk restocks a shelf when it is half empty or less; a sign warns at 3 or fewer.
export const LOW_FRACTION = 0.5;
export const ALERT_AT = 3;
export const FETCH_TIME = 1.5, STOCK_TIME = 1.5;
// Shoppers who find a shelf empty wait a moment (longer if a box is on its way), then skip it.
export const OUT_WAIT = 2, OUT_WAIT_INCOMING = 10;

// Shelf blocks and the freezer are "fixtures". Slot ids start with the fixture id.
export const fixtureOfSlot = id => (id.startsWith('freezer') ? 'freezer' : id.split('-')[0]);
export function fixturesFor(owned = []) {
  const list = SHELVES.map((s, b) => ({ id: 'shelf' + b, product: s.product }));
  if (owned.includes('freezer')) list.push({ id: 'freezer', product: 6 });
  const slots = allSlots(owned);
  for (const f of list) f.slots = slots.filter(x => fixtureOfSlot(x.id) === f.id).map(x => x.id);
  return list;
}
const fixtureCache = new Map();
export function fixtures(s) {
  const key = s.owned.includes('freezer') ? 'freezer' : 'base';
  if (!fixtureCache.has(key)) fixtureCache.set(key, fixturesFor(s.owned));
  return fixtureCache.get(key);
}
export const fixtureById = (s, id) => fixtures(s).find(f => f.id === id);
export const fixtureForProduct = (s, product) => fixtures(s).find(f => f.product === product);
export const productKey = p => PRODUCTS[p].id;

// A new shop: shelves full and a generous storeroom.
export function newStock(owned = []) {
  const shelves = allSlots(owned).length;
  const st = { empty: [], storeroom: {}, delivered: shelves, sold: 0, deliveryDay: 0 };
  for (const p of PRODUCTS) st.storeroom[p.id] = 0;
  return st;
}
// The once-a-day starter delivery. Returns how many units arrived (0 if it already came today).
export function morningDelivery(s) {
  const st = s.stock;
  if (st.deliveryDay === s.day) return 0;
  let units = 0;
  PRODUCTS.forEach((p, i) => {
    if (p.unlockedBy && !s.owned.includes(p.unlockedBy)) return;
    const add = Math.max(0, Math.min(STARTER_STOCK, STOREROOM_CAP) - (st.storeroom[p.id] ?? 0));
    st.storeroom[p.id] = (st.storeroom[p.id] ?? 0) + add;
    units += add;
  });
  st.delivered += units;
  st.deliveryDay = s.day;
  return units;
}

export const emptySet = s => new Set(s.stock.empty);
export const isStocked = (s, slotId) => !s.stock.empty.includes(slotId);
// Units on their way to a fixture: boxes a clerk has taken from the storeroom, and the player's box.
export function incomingFor(s, fixtureId) {
  let n = 0;
  for (const t of s.tasks) if (t.type === 'restock' && t.target === fixtureId && t.qty > 0) n += t.qty;
  return n;
}
// Everything about one fixture's stock, worked out from the slots.
export function stockOf(s, fixtureId) {
  const f = fixtureById(s, fixtureId);
  if (!f) return null;
  const empty = emptySet(s), carried = new Set(), reserved = new Set();
  for (const sh of s.shoppers) { for (const id of sh.basket) carried.add(id); if (sh.target) reserved.add(sh.target.slotId); }
  let emptyN = 0, carriedN = 0, reservedN = 0;
  for (const id of f.slots) { if (empty.has(id)) emptyN++; else if (carried.has(id)) carriedN++; else if (reserved.has(id)) reservedN++; }
  const capacity = f.slots.length, onShelf = capacity - emptyN - carriedN;
  return {
    fixture: f.id, product: f.product, capacity, onShelf, available: onShelf - reservedN, reserved: reservedN,
    carried: carriedN, empty: emptyN, incoming: incomingFor(s, f.id), storeroom: s.stock.storeroom[productKey(f.product)] ?? 0,
  };
}
export const isLow = st => st.onShelf + st.incoming <= Math.floor(st.capacity * LOW_FRACTION);

// Fills up to qty empty slots of a fixture (bottom shelf first). Returns how many were filled.
export function transfer(s, fixtureId, qty) {
  if (!Number.isInteger(qty) || qty <= 0) return 0;
  const f = fixtureById(s, fixtureId);
  if (!f) return 0;
  const want = new Set(f.slots), filled = new Set();
  for (const id of s.stock.empty) { if (filled.size >= qty) break; if (want.has(id)) filled.add(id); }
  s.stock.empty = s.stock.empty.filter(id => !filled.has(id));
  return filled.size;
}
// Puts units back in the storeroom (never above its capacity: anything extra is still kept, so no unit is ever lost).
export function toStoreroom(s, product, qty) {
  if (!Number.isInteger(qty) || qty <= 0) return;
  const k = productKey(product);
  s.stock.storeroom[k] = (s.stock.storeroom[k] ?? 0) + qty;
}

// Where every unit is. delivered always equals storeroom + shelves + inTransit + sold.
export function stockTotals(s) {
  const storeroom = Object.values(s.stock.storeroom).reduce((a, b) => a + b, 0);
  const shelves = fixtures(s).reduce((n, f) => n + f.slots.length, 0) - s.stock.empty.length;
  let inTransit = s.hands?.qty ?? 0;
  for (const t of s.tasks) if (t.type === 'restock' && t.qty > 0) inTransit += t.qty;
  return { delivered: s.stock.delivered, storeroom, shelves, inTransit, sold: s.stock.sold };
}
// The stock part of a save: clean, whole numbers, and consistent.
export function stockSnapshot(s) {
  return { empty: [...s.stock.empty], storeroom: { ...s.stock.storeroom }, sold: s.stock.sold, deliveryDay: s.stock.deliveryDay };
}
