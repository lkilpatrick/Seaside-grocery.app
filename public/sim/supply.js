// Buying stock from the supplier (issue #11). Orders are paid for once, when they are placed,
// and arrive in the storeroom a little later. Everything is whole cents and whole units.
import { PRODUCTS } from './catalog.js';
import { STOREROOM_CAP, storeroomCap, productKey, toStoreroom, fixturesForProduct } from './stock.js';
import { PLOTS } from './layout.js';
import { UPGRADES } from './catalog.js';
import { addToPool, priceOf } from './economy.js';
// What unlocks a product, in words: an upgrade or a plot.
export const unlockName = id => (PLOTS[id]?.name ?? UPGRADES.find(u => u.id === id)?.name ?? id).toLowerCase();

export const SUPPLIER = 'Harbor Wholesale';
// Game seconds from ordering to the van arriving.
export const DELIVERY_TIME = 30;
export const MAX_CASES_PER_LINE = 10, MAX_CASES_PER_ORDER = 30, MAX_OPEN_ORDERS = 6;
// Finished orders kept for the purchase history.
export const HISTORY = 12;
// Auto-reorder (opt-in per product): checked every few seconds, never spends below the reserve.
export const AUTO_CHECK = 5, AUTO_RESERVE = 2000, AUTO_DEFAULT = { threshold: 12, cases: 2 };

export const unitCost = p => PRODUCTS[p].cost;
export const caseUnits = p => PRODUCTS[p].caseSize;
export const caseCost = p => PRODUCTS[p].cost * PRODUCTS[p].caseSize;
export const marginOf = (p, s = {}) => priceOf(s, p) - PRODUCTS[p].cost;
export const isFinal = o => o.status === 'delivered' || o.status === 'cancelled';
export const openOrders = s => s.orders.filter(o => !isFinal(o));
const unlocked = (s, p) => !PRODUCTS[p].unlockedBy || s.owned.includes(PRODUCTS[p].unlockedBy) || !!s.layout?.plots?.includes(PRODUCTS[p].unlockedBy);
const ok = (events = []) => ({ ok: true, events });
const no = reason => ({ ok: false, reason, events: [] });

// Units of a product paid for but not in the storeroom yet.
export function incomingUnits(s, p) {
  let n = 0;
  for (const o of openOrders(s)) for (const l of o.lines) if (l.product === p) n += l.units - l.delivered;
  return n;
}
// How many boxes to order of each product: enough to bring the storeroom (plus what is coming)
// up to about four boxes, a little more for things that sold well today.
export function suggestions(s) {
  const out = {};
  PRODUCTS.forEach((prod, p) => {
    // Only things the shop has a shelf for (the order panel lists only those).
    if (!unlocked(s, p) || !s.layout.fixtures.some(f => f.product === p)) return;
    const have = (s.stock.storeroom[prod.id] ?? 0) + incomingUnits(s, p);
    const target = 4 * prod.caseSize + Math.floor((s.today.units?.[prod.id] ?? 0) / 2);
    if (have <= 2 * prod.caseSize) out[p] = Math.min(MAX_CASES_PER_LINE, Math.ceil((target - have) / prod.caseSize));
  });
  return out;
}
// Money that can be spent on stock. Only money already banked can be spent, so reloading
// mid-day can never turn today's (unsaved) sales into saved stock.
export const spendable = s => Math.max(0, Math.min(s.cash, s.banked));

function cleanLines(s, lines) {
  if (!Array.isArray(lines) || !lines.length) return { error: 'Your order is empty. Add some boxes first.' };
  const merged = new Map();
  for (const l of lines) {
    const p = l?.product, cases = l?.cases;
    if (!Number.isInteger(p) || !PRODUCTS[p]) return { error: 'That product is not sold here.' };
    if (!unlocked(s, p)) return { error: PRODUCTS[p].name + ' needs the ' + unlockName(PRODUCTS[p].unlockedBy) + ' first.' };
    if (!fixturesForProduct(s, p).length) return { error: 'No shelf sells ' + PRODUCTS[p].name.toLowerCase() + ' yet. Build one first.' };
    if (!Number.isInteger(cases) || cases <= 0) return { error: 'Choose at least one box.' };
    merged.set(p, (merged.get(p) ?? 0) + cases);
  }
  let total = 0;
  for (const [p, cases] of merged) {
    if (cases > MAX_CASES_PER_LINE) return { error: 'That is a lot of ' + PRODUCTS[p].name + '! At most ' + MAX_CASES_PER_LINE + ' boxes of one thing.' };
    total += cases;
  }
  if (total > MAX_CASES_PER_ORDER) return { error: 'The van only holds ' + MAX_CASES_PER_ORDER + ' boxes.' };
  return { lines: [...merged].sort((a, b) => a[0] - b[0]).map(([product, cases]) => ({ product, cases, units: cases * caseUnits(product), delivered: 0, unitCost: unitCost(product) })) };
}
export function orderCost(lines) { return lines.reduce((n, l) => n + l.units * l.unitCost, 0); }

// Places an order. ref makes a repeated tap (or a double submission) harmless: the same ref is only ever paid once.
export function placeOrder(s, lines, { ref = null, auto = false } = {}) {
  if (ref != null && s.orders.some(o => o.ref === ref)) return no('That order was already placed.');
  if (openOrders(s).length >= MAX_OPEN_ORDERS) return no('Wait for some deliveries to arrive before ordering more.');
  const c = cleanLines(s, lines);
  if (c.error) return no(c.error);
  const cost = orderCost(c.lines);
  if (cost > s.cash) return no('Not enough store money for this order.');
  if (cost > spendable(s)) return no("Today's sales can be spent after closing time.");
  const order = {
    id: 'PO-' + String(s.nextOrder++).padStart(3, '0'), ref, auto, day: s.day,
    placedAt: s.time, dueAt: s.time + DELIVERY_TIME, lines: c.lines, cost, refunded: 0, status: 'ordered',
  };
  s.orders.push(order);
  s.cash -= cost; s.banked -= cost;
  s.today.supplies = (s.today.supplies ?? 0) + cost; s.totalSupplies += cost;
  trimHistory(s);
  return ok([{ type: 'orderPlaced', order, cost, auto }]);
}

// Cancel before everything has arrived: you get back exactly what has not been delivered, once.
export function cancelOrder(s, id) {
  const o = s.orders.find(x => x.id === id);
  if (!o) return no('That order is not on the list.');
  if (o.status === 'cancelled') return no('That order was already cancelled.');
  if (o.status === 'delivered') return no('That order has already been delivered.');
  const refund = o.lines.reduce((n, l) => n + (l.units - l.delivered) * l.unitCost, 0);
  if (refund <= 0) return no('Nothing left to cancel.');
  o.status = 'cancelled'; o.refunded = refund;
  s.cash += refund; s.banked += refund;
  s.today.supplies = (s.today.supplies ?? 0) - refund; s.totalSupplies -= refund;
  trimHistory(s);
  return ok([{ type: 'orderCancelled', order: o, refund }]);
}

export function setAutoOrder(s, product, { on, threshold, cases } = {}) {
  if (!Number.isInteger(product) || !PRODUCTS[product] || !unlocked(s, product)) return no('That product is not sold here.');
  const cur = s.autoOrder.skus[PRODUCTS[product].id] ?? { on: false, ...AUTO_DEFAULT };
  const next = { on: on ?? cur.on, threshold: threshold ?? cur.threshold, cases: cases ?? cur.cases };
  if (typeof next.on !== 'boolean' || !Number.isInteger(next.threshold) || next.threshold < 0 || next.threshold > STOREROOM_CAP || !Number.isInteger(next.cases) || next.cases < 1 || next.cases > MAX_CASES_PER_LINE) return no('Those auto-order settings are not allowed.');
  s.autoOrder.skus[PRODUCTS[product].id] = next;
  return ok([{ type: 'autoOrderSet', product, settings: next }]);
}
export function setAutoReserve(s, cents) {
  if (!Number.isInteger(cents) || cents < 0 || cents > 1000000) return no('Choose a whole amount of money.');
  s.autoOrder.reserve = cents;
  return ok([{ type: 'autoOrderSet', reserve: cents }]);
}

// Called every step: deliveries arrive, and auto-reorder (if switched on) tops up low products.
export function stepSupply(s, dt, events) {
  for (const o of openOrders(s)) {
    if (s.time < o.dueAt) continue;
    let units = 0;
    for (const l of o.lines) {
      const k = productKey(l.product), room = Math.max(0, storeroomCap(s) - (s.stock.storeroom[k] ?? 0));
      const n = Math.min(l.units - l.delivered, room);
      if (n <= 0) continue;
      toStoreroom(s, l.product, n);
      l.delivered += n; units += n;
      s.stock.delivered += n;
      addToPool(s, l.product, n, l.unitCost);
      // Deliveries are kept even if the page reloads mid-day (they were paid for straight away).
      if (s.bankedStock) s.bankedStock.storeroom[k] = (s.bankedStock.storeroom[k] ?? 0) + n;
    }
    const first = o.status === 'ordered', done = o.lines.every(l => l.delivered === l.units);
    if (done) o.status = 'delivered';
    else if (o.status !== 'waiting') { o.status = 'waiting'; events.push({ type: 'deliveryWaiting', order: o }); }
    if (units > 0 || first) events.push({ type: 'delivered', order: o, units, first, complete: done });
  }
  if (!s.closed && s.time >= (s.autoCheckAt ?? 0)) {
    s.autoCheckAt = s.time + AUTO_CHECK;
    PRODUCTS.forEach((prod, p) => {
      const a = s.autoOrder.skus[prod.id];
      if (!a?.on || !unlocked(s, p) || !fixturesForProduct(s, p).length) return;
      if (openOrders(s).some(o => o.auto && o.lines.some(l => l.product === p))) return;
      if ((s.stock.storeroom[prod.id] ?? 0) + incomingUnits(s, p) > a.threshold) return;
      const cost = a.cases * caseCost(p);
      if (spendable(s) - cost < s.autoOrder.reserve) {
        if (!a.warned) { a.warned = true; events.push({ type: 'autoOrderSkipped', product: p, cost }); }
        return;
      }
      a.warned = false;
      const r = placeOrder(s, [{ product: p, cases: a.cases }], { auto: true });
      events.push(...r.events);
    });
  }
  trimHistory(s);
}
function trimHistory(s) {
  const done = s.orders.filter(isFinal);
  if (done.length > HISTORY) { const drop = new Set(done.slice(0, done.length - HISTORY)); s.orders = s.orders.filter(o => !drop.has(o)); }
}

// ---- Saving ----
const STATUSES = new Set(['ordered', 'waiting', 'delivered', 'cancelled']);
const isInt = (v, min = 0, max = Infinity) => Number.isInteger(v) && v >= min && v <= max;
// Saved orders store how long is left (dueIn), because the clock starts again at 0 after a reload.
export function ordersForSave(s) {
  return {
    orders: s.orders.map(o => ({ id: o.id, ref: o.ref, auto: o.auto, day: o.day, status: o.status, cost: o.cost, refunded: o.refunded,
      dueIn: Math.max(0, Math.round((o.dueAt - s.time) * 10) / 10), lines: o.lines.map(l => ({ ...l })) })),
    nextOrder: s.nextOrder,
    autoOrder: { reserve: s.autoOrder.reserve, skus: Object.fromEntries(Object.entries(s.autoOrder.skus).map(([k, v]) => [k, { on: v.on, threshold: v.threshold, cases: v.cases }])) },
    totalSupplies: s.totalSupplies,
  };
}
// Cleans saved orders. Costs and units are worked out again from the catalog, so a damaged save can't make stock free.
export function validateOrders(p) {
  const ids = new Set(PRODUCTS.map(x => x.id));
  const orders = (Array.isArray(p?.orders) ? p.orders : []).slice(-40).flatMap(o => {
    if (!o || typeof o.id !== 'string' || !STATUSES.has(o.status) || !Array.isArray(o.lines) || !o.lines.length || o.lines.length > PRODUCTS.length) return [];
    const lines = [];
    for (const l of o.lines) {
      if (!isInt(l?.product, 0, PRODUCTS.length - 1) || !isInt(l.cases, 1, MAX_CASES_PER_LINE)) return [];
      const units = l.cases * caseUnits(l.product);
      lines.push({ product: l.product, cases: l.cases, units, delivered: isInt(l.delivered, 0, units) ? l.delivered : 0, unitCost: unitCost(l.product) });
    }
    const cost = orderCost(lines), status = o.status === 'delivered' && lines.some(l => l.delivered < l.units) ? 'waiting' : o.status;
    return [{ id: o.id.slice(0, 12), ref: typeof o.ref === 'string' ? o.ref.slice(0, 40) : null, auto: o.auto === true, day: isInt(o.day, 1) ? o.day : 1,
      status, cost, refunded: status === 'cancelled' && isInt(o.refunded, 0, cost) ? o.refunded : 0,
      dueIn: typeof o.dueIn === 'number' && o.dueIn >= 0 ? Math.min(o.dueIn, DELIVERY_TIME) : 0, lines }];
  });
  const skus = {};
  for (const [k, v] of Object.entries(p?.autoOrder?.skus ?? {})) {
    if (!ids.has(k) || typeof v !== 'object') continue;
    skus[k] = { on: v.on === true, threshold: isInt(v.threshold, 0, STOREROOM_CAP) ? v.threshold : AUTO_DEFAULT.threshold, cases: isInt(v.cases, 1, MAX_CASES_PER_LINE) ? v.cases : AUTO_DEFAULT.cases };
  }
  return {
    orders, nextOrder: isInt(p?.nextOrder, 1) ? p.nextOrder : undefined,
    autoOrder: { reserve: isInt(p?.autoOrder?.reserve, 0, 1000000) ? p.autoOrder.reserve : AUTO_RESERVE, skus },
    totalSupplies: Number.isInteger(p?.totalSupplies) ? p.totalSupplies : 0,
  };
}
export function loadOrders(progress) {
  const v = validateOrders(progress ?? {});
  const highest = v.orders.reduce((n, o) => Math.max(n, +o.id.replace(/\D/g, '') || 0), 0);
  return {
    orders: v.orders.map(({ dueIn, ...o }) => ({ ...o, placedAt: 0, dueAt: dueIn })),
    nextOrder: Math.max(v.nextOrder ?? 1, highest + 1),
    autoOrder: v.autoOrder, totalSupplies: v.totalSupplies, autoCheckAt: 0,
  };
}
