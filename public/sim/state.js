// The authoritative game state: plain, serializable data with no Babylon or
// DOM objects. Everything the shop knows lives here.
import { PRODUCTS, START_CASH } from './catalog.js';
import { laneSpots, allSlots, asLayout, defaultLayout, fixedFixtures, fixtureRect, FIXTURE_KINDS, decorCount, PLOTS, onFloor } from './layout.js';
import { seedFrom } from './rng.js';
import { CASHIER_SPOT, IDLE_SPOTS, candidatesFor } from './staff.js';
import { newStock, stockSnapshot, SAVE_MAX } from './stock.js';
import { loadOrders, ordersForSave } from './supply.js';
import { initPool, priceRange } from './economy.js';
import { REP_START, demandFor, extraGoal, extraShoppers, modifiers } from './reputation.js';
import { loadGuide, guideForSave } from './guide.js';
import { restOf, restForSave } from './rest.js';
import { stampBook } from './stamps.js';

export const STATE_VERSION = 2;

export const newDayStats = () => ({
  sales: 0, earn: 0, tips: 0, firstTry: 0, best: 0, streak: 0, auto: 0, autoGood: 0,
  supplies: 0, building: 0, upgrades: 0, cogs: 0, wages: 0, departedWages: 0, guide: 0,
  helped: 0, bargains: 0, units: {}, visits: [],
});

export function createState({ seed = Date.now(), progress = null, starter = null } = {}) {
  // The shop's own seed is saved (issue #30), so today's job seekers are the same people after a reload.
  const rngSeed = Number.isInteger(progress?.shopSeed) && progress.shopSeed > 0 ? progress.shopSeed : seedFrom(seed);
  const s = {
    version: STATE_VERSION,
    seed: rngSeed,
    rng: progress?.rng ?? rngSeed,
    time: 0,
    // Progress that is saved between sessions.
    day: progress?.day ?? 1,
    cash: progress?.cash ?? START_CASH,
    owned: [...(progress?.owned ?? [])],
    // The shop layout (issue #12): saved shelves and decorations, plus the fixed fixtures of owned upgrades.
    layout: loadLayout(progress, starter),
    building: null,
    served: progress?.served ?? 0,
    best: progress?.best ?? 0,
    // Today only.
    tipJar: 0,
    today: newDayStats(),
    stamps: stampBook(progress?.stamps),
    // The register (issue #7): Auto serve uses the starter helper until you hire a cashier.
    // Auto serve is remembered across reloads (issue #20: Pip kept stopping after a reload).
    register: { auto: progress?.autoServe === true, serving: null },
    // Shoppers in the shop today, the line at the register, and items the player handed over.
    shoppers: [],
    queue: [],
    assisted: [],
    spawnedToday: 0,
    nextSpawnAt: 0,
    orderCount: 0,
    lastName: null,
    checkout: null,
    // Extra checkouts at work today (never saved: like the main register, a reload restarts the day).
    lanes: {},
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
    interviews: {},
    // Breaks and days off (issue #31): helpers having today off (never on the shop floor), and the
    // two "do it for me" switches. Auto breaks is on unless the player turned it off.
    away: [],
    rest: { autoBreaks: progress?.rest?.autoBreaks !== false, autoDaysOff: progress?.rest?.autoDaysOff === true },
    // Possession (issue #9) is a view of the same shop, so it is never saved.
    possessed: null,
    // Stock (issue #10). The player's box (walking in, or as a possessed worker) is never saved.
    stock: null,
    hands: null,
  };
  s.stock = progress?.stock ? loadStock(progress.stock, s.layout) : newStock(s.layout);
  // Like money, stock is saved as it stood at the start of the day (or at closing).
  s.bankedStock = stockSnapshot(s);
  // The economy (issue #14): prices, the cost pool, wages owed from a short payday, and settled paydays.
  s.prices = {};
  for (const [k, v] of Object.entries(progress?.prices ?? {})) { const i = PRODUCTS.findIndex(p => p.id === k), r = i >= 0 && priceRange(i); if (r && Number.isInteger(v) && v >= r.min && v <= r.max && v % 25 === 0) s.prices[k] = v; }
  s.wagesDue = Number.isInteger(progress?.wagesDue) && progress.wagesDue > 0 ? progress.wagesDue : 0;
  s.paidDays = Array.isArray(progress?.paidDays) ? progress.paidDays.filter(Number.isInteger).slice(-10) : [];
  s.lastRescueDay = Number.isInteger(progress?.lastRescueDay) ? progress.lastRescueDay : -99;
  s.dayStartCash = s.cash;
  // The guide (issue #16): objectives done, skipped or not, and how Mia dressed the guide.
  s.guide = loadGuide(progress?.guide, !progress);
  // Reputation (issue #15), 0..100, saved; and the parts of the last day's score.
  s.reputation = Number.isInteger(progress?.reputation) ? Math.max(0, Math.min(100, progress.reputation)) : REP_START;
  s.lastReport = progress?.lastReport && typeof progress.lastReport === 'object' ? progress.lastReport : null;
  { const counts = {}, empty = new Set(s.stock.empty);
    for (const [k, v] of Object.entries(s.stock.storeroom)) counts[k] = v;
    for (const sl of allSlots(s.layout)) if (!empty.has(sl.id)) { const k = PRODUCTS[sl.product].id; counts[k] = (counts[k] ?? 0) + 1; }
    initPool(s, counts); }
  // Supplier orders (issue #11). Buying is saved straight away, so an order is never lost or paid twice.
  Object.assign(s, loadOrders(progress));
  // Pip, the free starter cashier, is given once per shop. The grant is saved, so reloading cannot farm it.
  const roster = progress?.staff ? progress.staff.map(w => ({ ...w })) : [];
  if (!s.staffGranted) { roster.push({ id: 's0', name: 'Pip', role: 'cashier', trait: 'starter', station: 'register', starter: true, look: 0 }); s.staffGranted = true; }
  placeRoster(s, roster);
  s.candidates = candidatesFor(rngSeed, s.day, teamOf(s).map(w => w.name));
  // Interview answers asked today (issue #30): kept for today's job seekers only.
  s.interviews = Object.fromEntries(Object.entries(progress?.interviews ?? {}).filter(([id]) => s.candidates.some(c => c.id === id)));
  return s;
}
// Rebuilds saved stock. Unknown slots are dropped and "delivered" is recomputed, so totals always add up.
function loadStock(saved, layout) {
  const slots = allSlots(layout), valid = new Set(slots.map(x => x.id)), st = newStock(layout, false);
  const int = v => (Number.isInteger(v) && v >= 0 ? v : 0);
  st.empty = [...new Set((Array.isArray(saved.empty) ? saved.empty : []).filter(id => valid.has(id)))];
  for (const k of Object.keys(st.storeroom)) st.storeroom[k] = Math.min(SAVE_MAX, int(saved.storeroom?.[k]));
  st.sold = int(saved.sold);
  st.delivered = Object.values(st.storeroom).reduce((a, b) => a + b, 0) + slots.length - st.empty.length + st.sold;
  return st;
}
// The saved layout holds only what the player built or moved; fixed fixtures come from owned upgrades.
// A layout that doesn't fit (overlaps, outside the floor, unknown kinds) falls back to the original shop.
export function loadLayout(progress, starter = null) {
  const owned = progress?.owned ?? [], saved = progress?.layout;
  // Bought plots (v0.11): only known ones, each needing its prerequisites.
  const plots = ['base'];
  for (const id of Object.keys(PLOTS)) if (id !== 'base' && (progress?.plots ?? []).includes(id) && PLOTS[id].needs.every(n => (progress?.plots ?? []).includes(n))) plots.push(id);
  if (!saved || !Array.isArray(saved.fixtures)) return { ...defaultLayout(owned, { starter: progress ? false : validStarter(starter) ?? true }), plots };
  const movable = saved.fixtures.filter(f => FIXTURE_KINDS[f.kind] && !FIXTURE_KINDS[f.kind].fixed).map(f => ({ ...f }));
  const layout = { rev: 0, nextId: saved.nextId ?? 0, plots, fixtures: [...movable, ...fixedFixtures(owned)] };
  layout.nextId = Math.max(layout.nextId, ...movable.map(f => (+String(f.id).replace(/\D/g, '') || 0) + 1), 6);
  const rects = layout.fixtures.map(fixtureRect);
  // Player-built fixtures need walking clearance. A fixed upgrade may be
  // closer to a wall (the fish tank is 20 cm away), but must still fit.
  const inside = r => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.minX, r.maxZ], [r.maxX, r.maxZ], [(r.minX + r.maxX) / 2, r.minZ], [(r.minX + r.maxX) / 2, r.maxZ], [r.minX, (r.minZ + r.maxZ) / 2], [r.maxX, (r.minZ + r.maxZ) / 2]].every(([x, z]) => onFloor(x, z, FIXTURE_KINDS[r.kind].fixed ? 0 : 0.29, layout));
  const overlap = (a, b) => a.minX < b.maxX - 0.01 && b.minX < a.maxX - 0.01 && a.minZ < b.maxZ - 0.01 && b.minZ < a.maxZ - 0.01;
  const ids = new Set(layout.fixtures.map(f => f.id));
  if (ids.size !== layout.fixtures.length || !rects.every(inside) || rects.some((a, i) => rects.some((b, j) => j > i && overlap(a, b)))) return { ...defaultLayout(owned), plots };
  return layout;
}
// Three different products that need no upgrade, or null.
function validStarter(list) {
  if (!Array.isArray(list) || list.length !== 3 || new Set(list).size !== 3) return null;
  return list.every(i => Number.isInteger(i) && PRODUCTS[i] && !PRODUCTS[i].unlockedBy) ? [...list] : null;
}
// The part of the layout that is saved.
export const layoutForSave = layout => ({ nextId: layout.nextId, fixtures: layout.fixtures.filter(f => !f.fixed).map(({ id, kind, x, z, rot, product, day }) => ({ id, kind, x, z, rot, ...(product != null ? { product } : {}), day })) });
// Everyone on the team: in the shop today, or having the day off (issue #31).
export const teamOf = s => [...s.staff.filter(w => w.status !== 'leaving'), ...(s.away ?? [])];
// Cover a day off without changing anyone's usual assignment. Run this same
// plan on reload and on a new morning. An older save may have two employees
// claiming a single checkout after somebody returned from a day off.
const usualStation = (w, station = w.station) => w.dayCover ? w.dayCover.from : station ?? null;

// Neither a reload nor tomorrow's shift resumes a break. Work from a snapshot
// so that the order of the two cashiers in the roster makes no difference.
export function stationsAfterBreaks(s) {
  const team = s.staff.filter(w => w.status !== 'leaving');
  const stations = new Map(team.map(w => [w.id, w.station ?? null]));
  for (const w of team) {
    if (w.status !== 'break' || !w.breakFrom) continue;
    const holder = team.find(o => o.station === w.breakFrom);
    if (holder && holder.coveringFor !== w.id) continue; // A manager explicitly assigned somebody else.
    if (holder) stations.set(holder.id, null);
    stations.set(w.id, w.breakFrom);
  }
  return stations;
}
export function placeRoster(s, roster) {
  const stations = ['register', ...s.layout.fixtures.filter(f => f.kind === 'checkout').map(f => f.id)];
  const taken = new Set(), absent = new Set();
  const team = roster.map(w => {
    const station = usualStation(w);
    const r = { ...w, station: w.role === 'cashier' && stations.includes(station) ? station : null };
    if (r.dayOff === s.day) absent.add(r.station);
    else if (r.station) {
      if (taken.has(r.station)) r.station = null;
      else taken.add(r.station);
    }
    return r;
  });
  const available = team.filter(w => w.dayOff !== s.day && w.role === 'cashier');
  const covers = new Map();
  for (const station of stations) {
    if (!absent.has(station) || taken.has(station)) continue;
    // The main queue cannot advance if only an extra lane is staffed.
    const cover = available.find(w => !w.station) ??
      (station === 'register' ? available.find(w => w.station !== 'register') : null);
    if (!cover) continue;
    covers.set(cover.id, { from: cover.station });
    cover.station = station;
  }
  for (const r of team) {
    const w = placeStaff(s, r);
    if (covers.has(r.id)) w.dayCover = covers.get(r.id);
  }
}

// Start of a day: a helper with today off stays home (no body, no jobs); everyone else is at work.
export function placeStaff(s, r) {
  const rest = restOf(r, s.day);
  if (rest.dayOff === s.day) { const away = { ...recordOf(r), ...rest }; s.away.push(away); return away; }
  return addStaffToFloor(s, r);
}
// The saved shape of a worker.
export const recordOf = w => ({ id: w.id, name: w.name, role: w.role, trait: w.trait, station: w.station ?? null, starter: !!w.starter, look: w.look ?? 0, ...(w.pay ? { pay: w.pay, hiredDay: w.hiredDay, owed: w.owed ?? 0 } : {}) });
// Puts a worker in the shop at their station (start of day), without walking in.
export function addStaffToFloor(s, r) {
  // A cashier saved on an extra checkout starts there, if that checkout still exists.
  const lane = r.station && r.station !== 'register' ? (s.layout?.fixtures ?? []).find(f => f.id === r.station && f.kind === 'checkout') : null;
  if (r.station && r.station !== 'register' && !lane) r = { ...r, station: null };
  const idleIndex = s.staff.filter(w => !w.station).length;
  const spot = r.station === 'register' ? CASHIER_SPOT : lane ? laneSpots(lane).cashier : IDLE_SPOTS[idleIndex % IDLE_SPOTS.length];
  const w = { id: s.nextWalker++, role: 'staff', state: 'walk', x: spot.x, z: spot.z, heading: r.station === 'register' ? Math.PI : lane ? spot.heading : 0, route: [], speed: 1 };
  s.walkers.push(w);
  const worker = { id: r.id, name: r.name, role: r.role, trait: r.trait, station: r.station ?? null, starter: !!r.starter, look: r.look ?? 0, walker: w.id, status: 'idle', task: null, cheerUntil: -1, cheerReadyAt: 0, shift: 0,
    ...(r.pay ? { pay: r.pay, hiredDay: r.hiredDay, owed: r.owed ?? 0 } : {}),
    // Rest (issue #31): energy, mood and the schedule, plus today's break count and time worked.
    ...restOf(r, s.day), breaksToday: 0, workedToday: 0, breakLeft: 0, breakFrom: null };
  worker.dayStartEnergy = worker.energy;
  s.staff.push(worker);
  return worker;
}

// Demand (issue #15): more shoppers each day as the shop grows and its rating rises, always capped.
export const dayGoal = s => Math.min(3 + s.day, 8) + extraGoal(s.reputation ?? REP_START);
// Upgrades and expansion plots both unlock things (issue #13).
export const owns = (s, id) => s.owned.includes(id) || !!s.layout?.plots?.includes(id);
export const unlockedProducts = s => PRODUCTS.map((p, i) => i).filter(i => !PRODUCTS[i].unlockedBy || owns(s, PRODUCTS[i].unlockedBy));
// Decorations make the shop nicer to wait in: +3% patience each, up to +15% (issue #12).
export const decorBonus = s => 1 + Math.min(0.15, 0.03 * decorCount(s.layout ?? s.owned));
export const patienceFor = (s, items) => Math.round((38 + 13 * items.length) * modifiers(s, decorCount(s.layout ?? s.owned)).patience * 100) / 100;

const slotCache = new WeakMap();
export function slotsFor(s) {
  const layout = s.layout ?? asLayout(s.owned);
  if (!slotCache.has(layout)) slotCache.set(layout, new Map(allSlots(layout).map(slot => [slot.id, slot])));
  return slotCache.get(layout);
}
export const slotById = (s, id) => slotsFor(s).get(id);
export const countOf = (list, p) => list.filter(x => x === p).length;
// ---- Shoppers (issue #6) ----
export const shopperById = (s, id) => s.shoppers.find(x => x.id === id);
export const activeShoppers = s => s.shoppers.filter(x => x.state !== 'leaving');
export const isHelpable = sh => ['waiting-help', 'entering', 'shopping'].includes(sh.state) && sh.todo.length > 0;
// A few shoppers at once early on, more as the shop grows.
export const shopperCap = s => (s.day < 3 ? 3 : s.day < 5 ? 4 : 5) + extraShoppers(s.reputation ?? REP_START);
export const spawnGap = s => Math.max(5, (16 - 1.5 * s.day) / demandFor(s.reputation ?? REP_START));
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
// Prices are captured when an item goes in the basket (issue #14), so a price change never changes a basket.
export const itemPrice = (s, sh, slotId) => sh?.prices?.[slotId] ?? (s.prices?.[PRODUCTS[slotById(s, slotId).product].id] ?? PRODUCTS[slotById(s, slotId).product].price);
export const basketTotal = (s, sh = focusShopper(s)) => (sh ? sh.basket.reduce((sum, id) => sum + itemPrice(s, sh, id), 0) : 0);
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
  const stations = stationsAfterBreaks(s);
  return {
    day: s.day, cash: s.banked, owned: [...s.owned], served: s.served, best: s.best, rng: s.rng,
    // A helper on a break is saved at the station they will go back to.
    staff: [...s.staff.filter(w => w.status !== 'leaving').map(w => ({ ...recordOf(w), station: usualStation(w, stations.get(w.id)), ...restForSave(w, s.closed) })),
      ...(s.away ?? []).map(w => ({ ...recordOf(w), ...restForSave(w) }))],
    rest: { ...s.rest },
    interviews: s.interviews,
    shopSeed: s.seed,
    staffGranted: s.staffGranted, nextStaffId: s.nextStaffId,
    autoServe: s.register.auto,
    stock: s.bankedStock,
    reputation: s.reputation, lastReport: s.lastReport, guide: guideForSave(s.guide), stamps: stampBook(s.stamps),
    prices: { ...s.prices }, wagesDue: s.wagesDue, paidDays: [...s.paidDays], lastRescueDay: s.lastRescueDay,
    layout: layoutForSave(s.layout),
    plots: (s.layout.plots ?? []).filter(id => id !== 'base'),
    ...ordersForSave(s),
  };
}
