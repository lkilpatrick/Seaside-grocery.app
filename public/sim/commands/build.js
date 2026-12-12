// Build mode (issue #12) and expanding the shop (issue #13).
import { PRODUCTS } from '../catalog.js';
import { COUNTER_SPOT, FIXTURE_KINDS, HELP_SPOT, MAX_EXTRA_CHECKOUTS, PLANTS, PLOTS, QUEUE_SPOTS, REGISTER_SPOT, RESERVED, baseShelvesLeft, cellRect, checkoutsOf, fixtureRect, laneSpots, onFloor, shelfPorts, slotsOfFixture } from '../layout.js';
import { gridFor, reachableFrom, reaches, routeTo, toCell, walkable } from '../nav.js';
import { CASHIER_SPOT, finishTask, taskById } from '../staff.js';
import { owns, slotById } from '../state.js';
import { STORE_SPOT, fixtureById, storeroomCap, toStoreroom } from '../stock.js';
import { unlockName } from '../supply.js';
import { no, ok } from './shared.js';
import { nearestPort } from './shoppers.js';
import { spotFor } from './workers.js';

export const overlaps = (a, b) => a.minX < b.maxX - 0.01 && b.minX < a.maxX - 0.01 && a.minZ < b.maxZ - 0.01 && b.minZ < a.maxZ - 0.01;
const roundCents = c => Math.round(c / 5) * 5;
// What selling a fixture gives back: everything if it was built today, three quarters otherwise.
export const refundFor = (s, f) => roundCents((FIXTURE_KINDS[f.kind].cost ?? 0) * (f.day === s.day ? 1 : 0.75));
// The places that must stay reachable from the front door, with what to say if they aren't.
const MUST_REACH = [
  [COUNTER_SPOT, 'That would block the way to the register.'], [REGISTER_SPOT, 'That would block the way behind the counter.'],
  [CASHIER_SPOT, 'That would block the way behind the counter.'], [STORE_SPOT, 'That would block the way to the storeroom.'],
  [HELP_SPOT, 'That would block the entrance.'], ...QUEUE_SPOTS.map(q => [q, 'That would block the line for the register.']),
];
// Would this fixture fit here? Checks the floor, other fixtures, reserved areas, people, routes and money.
// Returns { ok, reason, cost }. Nothing is changed.
export function checkPlacement(s, cand, ignoreId = null) {
  const kind = FIXTURE_KINDS[cand?.kind];
  if (!kind || kind.fixed) return { ok: false, reason: "That can't be built." };
  if (cand.rot !== 0 && cand.rot !== 90) return { ok: false, reason: 'Turn it a quarter at a time.' };
  if (!Number.isFinite(cand.x) || !Number.isFinite(cand.z)) return { ok: false, reason: 'Choose a spot on the floor.' };
  if (kind.needsProduct && !(Number.isInteger(cand.product) && PRODUCTS[cand.product])) return { ok: false, reason: 'Choose what the shelf will sell.' };
  // The first room holds BASE_SHELVES shelves (three more than a new shop opens with); after that,
  // new shelves need a new room (moving the shelves you have is always fine).
  if (cand.kind === 'shelf' && ignoreId == null && baseShelvesLeft(s.layout) === 0) return { ok: false, reason: 'Your shop is full! Buy a new room, then you can add more shelves.', needsRoom: true };
  // Extra checkouts also need a bigger shop, and there can be a few of them at most.
  if (cand.kind === 'checkout' && ignoreId == null) {
    if ((s.layout.plots ?? ['base']).length < 2) return { ok: false, reason: 'Grow your shop first! Buy a new room, then you can add another checkout.', needsRoom: true };
    if (checkoutsOf(s.layout).length >= MAX_EXTRA_CHECKOUTS) return { ok: false, reason: 'Your shop has room for ' + MAX_EXTRA_CHECKOUTS + ' extra checkouts.' };
  }
  if (kind.needsProduct && PRODUCTS[cand.product].unlockedBy && !owns(s, PRODUCTS[cand.product].unlockedBy)) return { ok: false, reason: PRODUCTS[cand.product].name + ' needs the ' + unlockName(PRODUCTS[cand.product].unlockedBy) + ' first.' };
  const r = fixtureRect(cand), cells = cellRect(cand);
  const pts = [];
  for (let i = 0; i <= 4; i++) for (const t of [0, 1]) { const u = r.minX + (r.maxX - r.minX) * i / 4, v = r.minZ + (r.maxZ - r.minZ) * i / 4; pts.push([u, t ? r.maxZ : r.minZ], [t ? r.maxX : r.minX, v]); }
  if (!pts.every(([px, pz]) => onFloor(px, pz, 0.29, s.layout))) return { ok: false, reason: 'That would go through a wall.' };
  for (const z of RESERVED) if (overlaps(r, z)) return { ok: false, reason: z.why };
  // Grid squares: the new footprint may not share a square with another fixture's footprint.
  for (const f of s.layout.fixtures) if (f.id !== ignoreId && overlaps(cells, cellRect(f))) return { ok: false, reason: 'Something is already there: ' + FIXTURE_KINDS[f.kind].name.toLowerCase() + '.' };
  for (const p of PLANTS) if (overlaps(cells, { minX: p.x - 0.3, maxX: p.x + 0.3, minZ: p.z - 0.3, maxZ: p.z + 0.3 })) return { ok: false, reason: 'A plant is already there.' };
  const near = { minX: r.minX - 0.35, maxX: r.maxX + 0.35, minZ: r.minZ - 0.35, maxZ: r.maxZ + 0.35 };
  for (const w of s.walkers) if (w.state !== 'gone' && w.x > near.minX && w.x < near.maxX && w.z > near.minZ && w.z < near.maxZ) return { ok: false, reason: 'Someone is standing there.' };
  // Try the new layout: every shelf, the register, the line and the storeroom must still be reachable,
  // and nobody may be shut in.
  const fixturesNext = s.layout.fixtures.filter(f => f.id !== ignoreId).concat({ ...cand, id: ignoreId ?? '__new' });
  const next = { ...s.layout, rev: -1, fixtures: fixturesNext };
  const now = gridFor(s.layout), grid = gridFor(next), seen = reachableFrom(grid);
  for (const [spot, why] of MUST_REACH) if (!reaches(seen, spot.x, spot.z)) return { ok: false, reason: why };
  // Every checkout needs room for its customer in front and its cashier behind, both reachable.
  for (const f of fixturesNext) if (f.kind === 'checkout') {
    const mine = f.id === (ignoreId ?? '__new');
    for (const [spot, who] of [[laneSpots(f).customer, 'customers'], [laneSpots(f).cashier, 'the cashier']]) {
      const blocked = !onFloor(spot.x, spot.z, 0.29, next) || fixturesNext.some(g => g !== f && overlaps({ minX: spot.x - .3, maxX: spot.x + .3, minZ: spot.z - .3, maxZ: spot.z + .3 }, cellRect(g)));
      if (blocked || !reaches(seen, spot.x, spot.z)) return { ok: false, reason: mine ? 'There is no room for ' + who + ' at that checkout. Try turning it, or another spot.' : 'That would block a checkout.' };
    }
  }
  const ports = shelfPorts(next);
  for (const f of fixturesNext) if (f.kind === 'shelf' || f.kind === 'freezer') {
    if (!ports.some(p => p.fixture === f.id && reaches(seen, p.x, p.z))) return { ok: false, reason: f.id === (ignoreId ?? '__new') ? "Shoppers couldn't reach that shelf there." : 'That would block the ' + PRODUCTS[f.product].name + ' shelf.' };
  }
  for (const w of s.walkers) {
    const c = toCell(w.x, w.z);
    if (w.state !== 'gone' && walkable(now, c.c, c.r) && !reaches(seen, w.x, w.z)) return { ok: false, reason: 'That would trap someone.' };
  }
  const cost = ignoreId ? 0 : kind.cost;
  if (cost > s.cash) return { ok: false, reason: 'Not enough store money.', cost };
  if (cost > spendableNow(s)) return { ok: false, reason: "Today's sales can be spent after closing time.", cost };
  return { ok: true, reason: '', cost };
}
const spendableNow = s => Math.max(0, Math.min(s.cash, s.banked));
const snapshotFor = s => JSON.parse(JSON.stringify({ layout: s.layout, cash: s.cash, banked: s.banked, stock: s.stock, bankedStock: s.bankedStock, building: s.today.building ?? 0 }));
function setLayout(s, fixtures) { s.layout = { ...s.layout, rev: s.layout.rev + 1, fixtures }; }

export function beginBuild(s) {
  if (s.building) return no('You are already building.');
  if (s.checkout?.open) return no('Finish the checkout first.');
  if (s.possessed) return no('Return to the manager view first.');
  s.building = { undo: [] };
  return ok([{ type: 'buildStarted' }]);
}
export function endBuild(s) {
  if (!s.building) return no('You are not building.');
  s.building = null;
  return ok([{ type: 'buildEnded' }]);
}
// Everyone heading somewhere finds a new way there, and anyone reaching for a moved shelf walks to its new side.
function replan(s, movedId = null) {
  const grid = gridFor(s.layout);
  for (const sh of s.shoppers) {
    const w = s.walkers.find(x => x.id === sh.walker);
    if (!w) continue;
    if (movedId && sh.target && slotById(s, sh.target.slotId)?.fixture === movedId) {
      const port = nearestPort(s, sh.target.product, w, movedId);
      if (!port || !routeTo(grid, w, port).ok) { sh.target = null; sh.browse = 0; w.route = []; }
      else sh.browse = 0;
    } else if (w.route.length) { const dest = w.route[w.route.length - 1]; if (!routeTo(grid, w, dest).ok) w.route = []; }
  }
  for (const worker of s.staff) {
    const w = s.walkers.find(x => x.id === worker.walker), task = taskById(s, worker.task);
    if (!w) continue;
    if (movedId && task?.type === 'restock' && task.target === movedId && task.phase === 'carry') {
      const f = fixtureById(s, movedId), port = f && nearestPort(s, f.product, w, movedId);
      if (!port || !routeTo(grid, w, port).ok) w.route = [];
    } else if (worker.station && worker.station !== 'register') {
      // A cashier on an extra checkout follows it when it moves, and is free again if it is sold.
      if (!s.layout.fixtures.some(f => f.id === worker.station)) worker.station = null;
      const spot = spotFor(s, worker);
      if (!routeTo(grid, w, spot).ok) w.route = [];
    } else if (w.route.length) { const dest = w.route[w.route.length - 1]; if (!routeTo(grid, w, dest).ok) w.route = []; }
  }
}
// Build something new. Shelves start empty: stock them from the storeroom.
export function placeFixture(s, kind, { x, z, rot = 0, product } = {}) {
  if (!s.building) return no('Open Build mode first.');
  const cand = { kind, x, z, rot, ...(FIXTURE_KINDS[kind]?.needsProduct ? { product } : {}) };
  const c = checkPlacement(s, cand);
  if (!c.ok) return no(c.reason);
  s.building.undo.push(snapshotFor(s));
  const id = (kind === 'shelf' ? 'shelf' : kind === 'checkout' ? 'checkout' : 'decor') + s.layout.nextId;
  const f = { id, ...cand, day: s.day };
  s.layout = { ...s.layout, rev: s.layout.rev + 1, nextId: s.layout.nextId + 1, fixtures: [...s.layout.fixtures, f] };
  s.cash -= c.cost; s.banked -= c.cost; s.today.building = (s.today.building ?? 0) + c.cost;
  // A new shelf's slots are empty (no stock appears from nowhere), now and in the saved snapshot.
  const slots = slotsOfFixture(f).map(x => x.id);
  s.stock.empty.push(...slots); s.bankedStock.empty.push(...slots);
  replan(s);
  return ok([{ type: 'fixturePlaced', fixture: f, cost: c.cost }]);
}
// Move or turn a fixture. Its stock, id and slot ids stay the same.
export function moveFixture(s, id, { x, z, rot } = {}) {
  if (!s.building) return no('Open Build mode first.');
  const f = s.layout.fixtures.find(g => g.id === id);
  if (!f) return no('That is not in the shop.');
  if (FIXTURE_KINDS[f.kind].fixed) return no('The ' + FIXTURE_KINDS[f.kind].name.toLowerCase() + " can't be moved yet.");
  const cand = { ...f, x: x ?? f.x, z: z ?? f.z, rot: rot ?? f.rot };
  if (cand.x === f.x && cand.z === f.z && cand.rot === f.rot) return no('It is already there.');
  if (f.kind === 'checkout' && (s.lanes?.[id]?.serving || s.lanes?.[id]?.calling)) return no('A customer is using this checkout. Wait until they have paid.');
  const c = checkPlacement(s, cand, id);
  if (!c.ok) return no(c.reason);
  s.building.undo.push(snapshotFor(s));
  setLayout(s, s.layout.fixtures.map(g => (g.id === id ? cand : g)));
  replan(s, id);
  return ok([{ type: 'fixtureMoved', fixture: cand, from: f }]);
}
// Sell a fixture. Its stock goes back to the storeroom; a shelf someone is using can't be sold.
export function sellFixture(s, id) {
  if (!s.building) return no('Open Build mode first.');
  const f = s.layout.fixtures.find(g => g.id === id);
  if (!f) return no('That is not in the shop.');
  if (FIXTURE_KINDS[f.kind].fixed) return no('The ' + FIXTURE_KINDS[f.kind].name.toLowerCase() + " can't be sold.");
  const slots = slotsOfFixture(f).map(x => x.id), mine = new Set(slots);
  if (s.shoppers.some(sh => sh.basket.some(x => mine.has(x)) || (sh.target && mine.has(sh.target.slotId)))) return no('A shopper is using this shelf. Wait until they have paid.');
  if (s.tasks.some(t => t.type === 'restock' && t.target === id && t.qty > 0)) return no('A clerk is bringing a box to this shelf. Wait until they finish.');
  if (f.kind === 'checkout' && (s.lanes?.[id]?.serving || s.lanes?.[id]?.calling)) return no('A customer is using this checkout. Wait until they have paid.');
  const empty = new Set(s.stock.empty), units = slots.filter(x => !empty.has(x)).length;
  if (f.kind === 'shelf' && units > 0) {
    const k = PRODUCTS[f.product].id, room = storeroomCap(s) - (s.stock.storeroom[k] ?? 0);
    if (units > room) return no('No room in the storeroom for ' + units + ' ' + PRODUCTS[f.product].name + '. Sell some first.');
  }
  s.building.undo.push(snapshotFor(s));
  if (f.kind === 'shelf') {
    toStoreroom(s, f.product, units);
    s.stock.empty = s.stock.empty.filter(x => !mine.has(x));
    // The saved snapshot moves the same way, so a reload can't bring the stock back twice.
    const bEmpty = new Set(s.bankedStock.empty), bUnits = slots.filter(x => !bEmpty.has(x)).length, k = PRODUCTS[f.product].id;
    s.bankedStock.storeroom[k] = (s.bankedStock.storeroom[k] ?? 0) + bUnits;
    s.bankedStock.empty = s.bankedStock.empty.filter(x => !mine.has(x));
    for (const t of s.tasks) if (t.type === 'restock' && t.target === id && t.state === 'queued') finishTask(s, t, 'cancelled');
  }
  const refund = refundFor(s, f);
  s.cash += refund; s.banked += refund; s.today.building = (s.today.building ?? 0) - refund;
  setLayout(s, s.layout.fixtures.filter(g => g.id !== id));
  replan(s);
  return ok([{ type: 'fixtureSold', fixture: f, refund, units }]);
}
// Take back the last build action (any number of times while Build mode is open).
export function undoBuild(s) {
  const snap = s.building?.undo.pop();
  if (!snap) return no('Nothing to undo.');
  s.layout = { ...snap.layout, rev: s.layout.rev + 1 };
  s.cash = snap.cash; s.banked = snap.banked; s.stock = snap.stock; s.bankedStock = snap.bankedStock; s.today.building = snap.building;
  replan(s);
  return ok([{ type: 'buildUndone' }]);
}

// ---- Expanding the shop (issue #13) ----
// Why a plot can't be bought yet, or null if it can. Nothing is changed.
export function plotBlocker(s, id) {
  const plot = PLOTS[id];
  if (!plot || id === 'base') return 'That plot is not for sale.';
  if (s.layout.plots.includes(id)) return 'You already own the ' + plot.name.toLowerCase() + '.';
  const missing = plot.needs.filter(n => !s.layout.plots.includes(n));
  if (missing.length) return 'Buy the ' + missing.map(n => PLOTS[n].name.toLowerCase()).join(' and the ') + ' first.';
  if (s.day < plot.day) return 'For sale from day ' + plot.day + '.';
  if (plot.cost > s.cash) return 'Not enough store money yet.';
  if (plot.cost > Math.max(0, Math.min(s.cash, s.banked))) return "Today's sales can be spent after closing time.";
  return null;
}
// Buy a plot: the wall between opens up and the new floor is empty and ready to build on.
export function buyPlot(s, id) {
  if (s.building) return no('Finish building first.');
  const why = plotBlocker(s, id);
  if (why) return no(why);
  const plot = PLOTS[id];
  s.cash -= plot.cost; s.banked -= plot.cost; s.today.building = (s.today.building ?? 0) + plot.cost;
  s.layout = { ...s.layout, rev: s.layout.rev + 1, plots: [...s.layout.plots, id] };
  replan(s);
  return ok([{ type: 'plotBought', id, plot, cost: plot.cost }]);
}
