// Every change to the shop goes through a command. A command either succeeds
// and returns { ok: true, events }, or is rejected with { ok: false, reason }
// and leaves the state exactly as it was.
import { PRODUCTS, UPGRADES, NAMES, TUTORIAL_ORDERS, BASKET_LIMIT, money } from './catalog.js';
import { nextRandom, pickRandom } from './rng.js';
import { laneSpots, checkoutsOf, MAX_EXTRA_CHECKOUTS, baseShelvesLeft, DOOR, HELP_SPOT, QUEUE_SPOTS, COUNTER_SPOT, REGISTER_SPOT, PLANTS, PLOTS, onFloor, RESERVED, FIXTURE_KINDS, shelfPorts, fixtureRect, cellRect, fixedFixtures, slotsOfFixture } from './layout.js';
import { gridFor, routeTo, stepWalker, toCell, cellCenter, walkable, reachableFrom, reaches, COLS, ROWS } from './nav.js';
import {
  laneCashier, staffLimit, ROLES, TRAITS, STAFF_LIMIT, CASHIER_SPOT, IDLE_SPOTS, CHEER_TIME, CHEER_COOLDOWN, walkSpeedOf, serveSpeedOf, workerById,
  registerWorker, isPossessed, POSSESS_BOOST, addTask, nextTaskFor, claimTask, startTask, releaseTask, finishTask, taskById, pruneTasks, candidatesFor,
  stockSpeedOf, QUESTIONS, REQUIRED_QUESTIONS, answerOf, isPayday,
} from './staff.js';
import {
  dayGoal, owns, unlockedProducts, patienceFor, slotById, slotsFor, stars,
  shopperById, takenSlots, activeShoppers, shopperCap, spawnGap, isHelpable, addStaffToFloor, itemPrice, placeStaff, teamOf,
} from './state.js';
import {
  BREAK_TIME, AUTO_BREAK_AT, TIRED_AT, REST_SPOT, DAYS_IN_A_ROW, PLAN_AHEAD, restOf, onBreak, drain, rest, addWarning, closeWorkday, closeDayOff, willQuit, firstPlannableDay,
} from './rest.js';
import {
  STORE_SPOT, STORE_REACH, STOREROOM_CAP, storeroomCap, FETCH_TIME, STOCK_TIME, OUT_WAIT, OUT_WAIT_INCOMING, fixtures, fixtureById, fixtureOfSlot, fixtureForProduct, fixturesForProduct,
  productKey, emptySet, isStocked, stockOf, isLow, transfer, toStoreroom, stockSnapshot,
} from './stock.js';
import { stepSupply, unlockName } from './supply.js';
import { GUIDE_COLORS, GUIDE_HATS } from './guide.js';
import { REP_START, extraItems, visitOf, dayScore, nextReputation, shellsFor, reviewsFor, suggestionsFor } from './reputation.js';
import { priceOf, priceRange, reactionTo, wageOf, wagesSoFar, dailyWage, takeFromPool, addToPool, RESCUE, PRICE_STEP } from './economy.js';
// Supplier commands live in supply.js (issue #11).
export { placeOrder, cancelOrder, setAutoOrder, setAutoReserve } from './supply.js';

const ok = (events = []) => ({ ok: true, events });
const no = reason => ({ ok: false, reason, events: [] });
export const BROWSE_TIME = 1.2;
export const HELP_WAIT = 20;
// Day 1's tutorial shoppers wait much longer for the player before fetching things themselves.
export const TUTORIAL_HELP_WAIT = 90;
// The starter helper is slower than a quick manager, so doing the math yourself is worth it.
export const AUTO_SERVE_TIME = 6;
export const HELPER_NAME = 'Pip';

// The products on the shop's first three shelves (a new shop's random start), for the tutorial shoppers.
export function starterOf(s) {
  const byId = id => s.layout.fixtures.find(f => f.id === id)?.product;
  const start = ['shelf0', 'shelf1', 'shelf2'].map(byId);
  return start.every(p => Number.isInteger(p)) && new Set(start).size === 3 ? start : [0, 1, 2];
}
function makeOrder(s) {
  const index = s.orderCount;
  if (s.day === 1 && index < TUTORIAL_ORDERS.length) {
    const start = starterOf(s);
    return { ...TUTORIAL_ORDERS[index], items: TUTORIAL_ORDERS[index].items.map(i => start[i]).sort((a, b) => a - b), tutorial: true };
  }
  // Shoppers only ask for things the shop has a shelf for (since Build mode, a product may have none).
  const shelved = new Set(shelfPorts(s.layout).map(p => p.product));
  const pool = unlockedProducts(s).filter(p => shelved.has(p));
  if (!pool.length) pool.push(...unlockedProducts(s));
  const min = s.day < 3 ? 1 : s.day < 6 ? 2 : 3;
  // Well-liked shops get shoppers with a little more to buy (issue #15).
  const max = Math.min(5, 1 + Math.ceil(s.day / 1.5) + extraItems(s.reputation ?? REP_START));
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
  return { name, items, tutorial: false };
}

// A new shopper walks in through the front door. Day 1's first two shoppers are new to
// the shop: they stop just inside and ask for help (the tutorial), then shop by
// themselves if nobody helps within HELP_WAIT seconds.
export function newCustomer(s) {
  if (s.dayDone || s.closed) return no('The shop is closed for today.');
  if (activeShoppers(s).length >= shopperCap(s)) return no('The shop is full right now.');
  const base = makeOrder(s);
  s.orderCount++;
  s.spawnedToday++;
  s.lastName = base.name;
  const maxPatience = patienceFor(s, base.items);
  const w = { id: s.nextWalker++, role: 'customer', state: 'walk', x: DOOR.x, z: DOOR.z, heading: 0, route: [] };
  const shopper = {
    id: 'o' + s.orderCount + '-d' + s.day, name: base.name, items: base.items, tutorial: base.tutorial,
    look: Math.floor(nextRandom(s) * 4294967296), walker: w.id,
    state: base.tutorial ? 'waiting-help' : 'entering', todo: [...base.items], basket: [], skipped: [],
    target: null, browse: 0, helpWait: 0, atCounter: false, maxPatience, patience: maxPatience,
  };
  s.walkers.push(w);
  s.shoppers.push(shopper);
  const events = [{ type: 'customer', shopper, walker: w }];
  if (base.tutorial) {
    const r = routeTo(gridFor(s.layout), w, HELP_SPOT);
    if (!r.ok) events.push({ type: 'noRoute', walker: w.id, reason: r.reason });
  }
  return ok(events);
}

function enqueue(s, sh, events) {
  sh.state = 'queued'; sh.target = null; sh.browse = 0;
  if (!s.queue.includes(sh.id)) s.queue.push(sh.id);
  events.push({ type: 'orderReady', shopper: sh });
  routeQueue(s);
}
// Everyone in line walks to their place: the first person stands at the counter.
function routeQueue(s) {
  const grid = gridFor(s.layout);
  s.queue.forEach((id, i) => {
    const sh = shopperById(s, id), w = s.walkers.find(x => x.id === sh.walker);
    if (!w || sh.queueSpot === i) return;
    sh.queueSpot = i; sh.atCounter = false;
    routeTo(grid, w, QUEUE_SPOTS[Math.min(i, QUEUE_SPOTS.length - 1)]);
  });
}

// Helping: the player hands one item to the first shopper who still needs it.
// The shopper crosses it off their list, so nobody picks the same item twice.
export function collect(s, slotId) {
  if (s.checkout?.open) return no('Finish the checkout first.');
  const slot = slotById(s, slotId);
  if (!slot || !isStocked(s, slotId)) return no('That spot on the shelf is empty.');
  if (takenSlots(s).has(slotId)) return no('Someone already has that one. Try the next one along.');
  const helpable = s.shoppers.filter(isHelpable);
  if (!helpable.length) return no(s.shoppers.length ? 'Everyone has what they need. Serve the line at the register!' : 'Your next customer is on the way!');
  const p = PRODUCTS[slot.product];
  const sh = helpable.find(x => x.todo.includes(slot.product));
  if (!sh) return no((helpable.length === 1 ? helpable[0].name : 'This customer') + ' does not need more ' + p.name + '.');
  if (sh.basket.length >= BASKET_LIMIT) return no('That basket is full.');
  sh.todo.splice(sh.todo.indexOf(slot.product), 1);
  if (sh.target?.product === slot.product) { sh.target = null; sh.browse = 0; }
  sh.basket.push(slotId); (sh.prices ??= {})[slotId] = priceOf(s, slot.product);
  s.assisted.push({ shopper: sh.id, slotId, product: slot.product });
  const events = [{ type: 'collected', slotId, product: slot.product, shopper: sh }];
  if (!sh.todo.length) enqueue(s, sh, events);
  return ok(events);
}

// Takes back the last item the player handed over, if that shopper has not paid yet.
export function undo(s) {
  if (s.checkout?.open) return no('Finish the checkout first.');
  const usable = a => { const sh = shopperById(s, a.shopper); return sh && ['waiting-help', 'entering', 'shopping', 'queued'].includes(sh.state) && sh.basket.includes(a.slotId); };
  const last = [...s.assisted].reverse().find(usable);
  if (!last) return no('Nothing to put back.');
  s.assisted = s.assisted.filter(a => a !== last && usable(a));
  const sh = shopperById(s, last.shopper);
  sh.basket.splice(sh.basket.indexOf(last.slotId), 1);
  sh.todo.push(last.product); sh.todo.sort((a, b) => a - b);
  if (sh.state === 'queued') {
    s.queue = s.queue.filter(id => id !== sh.id); sh.queueSpot = undefined; sh.atCounter = false;
    sh.state = sh.tutorial && sh.helpWait < TUTORIAL_HELP_WAIT ? 'waiting-help' : 'shopping';
    const w = s.walkers.find(x => x.id === sh.walker);
    if (w && sh.state === 'waiting-help') routeTo(gridFor(s.layout), w, HELP_SPOT); else if (w) w.route = [];
    routeQueue(s);
  }
  return ok([{ type: 'returned', slotId: last.slotId, product: last.product, shopper: sh }]);
}

// Opens the register for the first shopper in line. Reopening after Back keeps the
// same payment, so a child cannot reroll an awkward cash amount.
export function openCheckout(s, { payment } = {}) {
  const me = workerById(s, s.possessed);
  if (me && me.role !== 'cashier') return no('Only a cashier can work the register. Return to manager view to serve.');
  if (s.checkout?.open) return no('The register is already open.');
  if (s.register.serving) return no((workerById(s, s.register.serving.worker)?.name ?? HELPER_NAME) + ' is already serving ' + (shopperById(s, s.register.serving.shopper)?.name ?? 'someone') + '. One at a time!');
  if (s.checkout) { s.checkout.open = true; shopperById(s, s.checkout.shopper).state = 'paying'; return ok([{ type: 'checkoutOpened', checkout: s.checkout }]); }
  const sh = shopperById(s, s.queue[0]);
  if (!sh) return no(s.shoppers.some(isHelpable) ? 'Nobody is ready to pay yet. Help a shopper finish their list!' : 'There is no customer to serve.');
  const total = sh.basket.reduce((sum, id) => sum + itemPrice(s, sh, id), 0);
  const roll = nextRandom(s);
  const card = payment ? payment === 'card' : roll < 0.5;
  // Early days use the next $5 note; later days sometimes hand over a bigger note.
  let note = 500;
  if (s.day >= 3) { const r = nextRandom(s); note = r < 0.55 ? 500 : r < 0.85 ? 1000 : 2000; }
  const paid = Math.ceil((total + 1) / note) * note;
  s.checkout = { txId: 'tx' + s.nextTx++, shopper: sh.id, total, card, paid, expected: card ? total : paid - total, attempts: 0, open: true };
  sh.state = 'paying';
  // The manager is serving this customer, so nobody else should.
  for (const t of s.tasks) if (t.type === 'serve' && t.target === sh.id && t.state === 'queued') finishTask(s, t, 'cancelled');
  return ok([{ type: 'checkoutOpened', checkout: s.checkout }]);
}

export function closeCheckout(s) {
  if (!s.checkout?.open) return no('The register is not open.');
  s.checkout.open = false;
  const sh = shopperById(s, s.checkout.shopper);
  if (sh) sh.state = 'queued';
  return ok([{ type: 'checkoutClosed' }]);
}

// Turns the starter helper on or off. Someone already being served is finished first.
export function setAutoServe(s, on) {
  if (s.register.auto === !!on) return no(on ? 'Auto serve is already on.' : 'Auto serve is already off.');
  s.register.auto = !!on;
  return ok([{ type: 'autoServe', on: !!on }]);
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
// laneId: an extra checkout finishing its own sale (its cashier served it).
export function finalizeSale(s, laneId = null) {
  const lane = laneId ? s.lanes?.[laneId] : null;
  if (laneId && !lane?.serving) return no('No sale to finish.');
  const auto = lane ? true : !s.checkout && !!s.register.serving;
  const c = lane ? lane.serving : s.checkout ?? s.register.serving, sh = c && shopperById(s, c.shopper);
  if (!c || !sh) return no('No sale to finish.');
  if (s.booked.includes(c.txId)) return no('This sale was already completed.');
  const first = !auto && c.attempts === 0;
  // Tips reward speed and getting it right first time. They go in the tip jar until closing time.
  // The helper earns smaller tips and never builds (or breaks) the math streak.
  const frac = Math.max(0, sh.patience / sh.maxPatience);
  const worker = auto ? workerById(s, c.worker) : null;
  let tip = (25 + 25 * sh.items.length) * frac * (auto ? 0.6 : first ? 1 : 0.5);
  if (worker) tip *= TRAITS[worker.trait]?.tip ?? 1;
  if (first && s.today.streak + 1 >= 3) tip *= 1.5;
  if (owns(s, 'aquarium')) tip *= 1.25;
  tip = Math.round(tip / 25) * 25;
  const t = s.today;
  if (first) { t.firstTry++; t.streak++; t.best = Math.max(t.best, t.streak); s.best = Math.max(s.best, t.streak); }
  if (auto) { t.auto++; if (frac >= 0.5) t.autoGood++; }
  s.cash += c.total; s.served++; t.sales++; t.earn += c.total; t.tips += tip; s.tipJar += tip;
  s.booked = [...s.booked.slice(-49), c.txId];
  const sale = { type: 'sale', txId: c.txId, total: c.total, tip, first, auto, worker: worker?.name ?? null, streak: t.streak, shopper: sh, slots: [...sh.basket] };
  if (lane) lane.serving = null; else s.register.serving = null;
  if (auto) {
    if (c.task != null) finishTask(s, taskById(s, c.task));
    if (worker) { worker.status = 'idle'; if (worker.dismissPending) sendHome(s, worker); }
  }
  // The shopper takes their shopping home: those units are sold, and their slots are empty until restocked.
  t.visits.push(visitOf(sh, true));
  s.stock.empty.push(...sh.basket); s.stock.sold += sh.basket.length;
  for (const id of sh.basket) { const p = slotById(s, id).product, k = PRODUCTS[p].id; t.units[k] = (t.units[k] ?? 0) + 1; t.cogs += takeFromPool(s, p, 1); }
  sh.basket = []; sh.state = 'leaving'; sh.atCounter = false; sh.lane = null;
  if (!lane) s.checkout = null;
  s.queue = s.queue.filter(id => id !== sh.id);
  s.assisted = s.assisted.filter(a => a.shopper !== sh.id);
  const w = s.walkers.find(x => x.id === sh.walker);
  if (w) { w.state = 'leave'; routeTo(gridFor(s.layout), w, DOOR); }
  routeQueue(s);
  // On Day 1 the tutorial shoppers come one at a time: the next walks in straight away.
  if (sh.tutorial) s.nextSpawnAt = s.time;
  const events = [sale];
  if (t.sales >= dayGoal(s)) { s.dayDone = true; events.push({ type: 'dayComplete' }); }
  return ok(events);
}

function freeSlotFor(s, product, taken) {
  const empty = emptySet(s);
  for (const slot of slotsFor(s).values()) if (slot.product === product && !taken.has(slot.id) && !empty.has(slot.id)) return slot;
  return null;
}
function nearestPort(s, product, from, fixture = null) {
  let best = null, bestD = Infinity;
  for (const p of shelfPorts(s.layout)) if (p.product === product && (!fixture || p.fixture === fixture)) { const d = Math.hypot(p.x - from.x, p.z - from.z); if (d < bestD - 1e-9) { best = p; bestD = d; } }
  return best;
}
function skip(sh, product, reason, events) {
  (sh.skipReasons ??= {})[product] = reason;
  sh.todo.splice(sh.todo.indexOf(product), 1);
  sh.skipped.push(product); sh.target = null;
  events.push({ type: 'skipped', shopper: sh, product, reason });
}

// One shopper's next move. Called every simulation step.
function stepShopper(s, sh, dt, grid, events) {
  const w = s.walkers.find(x => x.id === sh.walker);
  if (!w) return;
  const arrived = !w.route.length;
  if (sh.state === 'waiting-help') {
    if (arrived) sh.helpWait += dt;
    if (sh.helpWait >= (sh.tutorial ? TUTORIAL_HELP_WAIT : HELP_WAIT)) { sh.state = 'shopping'; events.push({ type: 'shopperState', shopper: sh, state: 'shopping', note: 'selfService' }); }
    return;
  }
  if (sh.state === 'entering') { sh.state = 'shopping'; events.push({ type: 'shopperState', shopper: sh, state: 'shopping' }); }
  if (sh.state === 'shopping') {
    if (!sh.target) {
      if (!sh.todo.length) {
        if (sh.basket.length) enqueue(s, sh, events);
        else {
          sh.state = 'leaving'; w.state = 'leave'; routeTo(grid, w, DOOR); s.today.visits.push(visitOf(sh, false)); events.push({ type: 'leftEmpty', shopper: sh });
          // Closing time (issue #20): when the shelves are bare, the day still ends after twice the
          // usual number of visits, instead of shoppers coming and leaving for ever.
          if (!s.dayDone && s.today.visits.length >= 2 * dayGoal(s)) { s.dayDone = true; events.push({ type: 'dayComplete', closingTime: true }); }
        }
        return;
      }
      const product = sh.todo[0], slot = freeSlotFor(s, product, takenSlots(s)), port = nearestPort(s, product, w);
      if (!port) { skip(sh, product, 'unavailable', events); return; }
      // How do they feel about the price? (Once per product.) Far too pricey and they leave it.
      if (!(sh.seen ??= []).includes(product)) {
        sh.seen.push(product);
        const feel = reactionTo(s, product);
        (sh.feels ??= []).push(feel);
        events.push({ type: 'priceReaction', shopper: sh, product, feel });
        if (feel === 'bargain') sh.patience = Math.min(sh.maxPatience, sh.patience + 5);
        if (feel === 'pricey') sh.patience = Math.max(1, sh.patience - 5);
        if (feel === 'tooPricey') { skip(sh, product, 'tooPricey', events); return; }
      }
      if (!slot) {
        // Out of stock: wait a moment (longer if a box is on its way), then skip it.
        const f = fixtureForProduct(s, product), coming = fixturesForProduct(s, product).some(g => stockOf(s, g.id).incoming > 0);
        if (!sh.outWait) events.push({ type: 'outOfStock', shopper: sh, product, fixture: f?.id });
        sh.outWait = (sh.outWait ?? 0) + dt;
        if (sh.outWait >= (coming ? OUT_WAIT_INCOMING : OUT_WAIT)) { sh.outWait = 0; skip(sh, product, 'outOfStock', events); }
        return;
      }
      sh.outWait = 0;
      const r = routeTo(grid, w, port);
      if (!r.ok) { skip(sh, product, 'unreachable', events); return; }
      sh.target = { product, slotId: slot.id };
      events.push({ type: 'shopperState', shopper: sh, state: 'shopping', product });
      return;
    }
    if (arrived) {
      sh.browse += dt;
      if (sh.browse >= BROWSE_TIME) {
        const { product, slotId } = sh.target;
        sh.basket.push(slotId); (sh.prices ??= {})[slotId] = priceOf(s, product); sh.todo.splice(sh.todo.indexOf(product), 1);
        sh.target = null; sh.browse = 0;
        events.push({ type: 'picked', shopper: sh, slotId, product });
      }
    }
    return;
  }
  if (sh.state === 'queued' && arrived && sh.queueSpot === 0 && !sh.atCounter) {
    sh.atCounter = true; w.heading = 0;
    events.push({ type: 'arrived', shopper: sh });
  }
}

// people: extra bodies to walk around (for example the player when walking in the shop).
export function tick(s, dt, { people = [], possessed = null } = {}) {
  // Build mode stops time completely, so nothing can use the shop while it is being changed.
  if (s.building) return ok([]);
  s.time += dt;
  // The possessed worker goes wherever the player walks them; everyone else steps around them.
  const me = workerById(s, s.possessed), mine = me && s.walkers.find(w => w.id === me.walker);
  if (mine && possessed) { mine.x = possessed.x; mine.z = possessed.z; mine.heading = possessed.heading ?? mine.heading; mine.route = []; }
  const events = [];
  const grid = gridFor(s.layout), everyone = [...s.walkers, ...people];
  // New shoppers arrive on a gentle schedule until today's goal is covered.
  // An empty shop never waits long for its next shopper.
  if (!activeShoppers(s).length) s.nextSpawnAt = Math.min(s.nextSpawnAt, s.time + 2);
  if (!s.dayDone && !s.closed && s.time >= s.nextSpawnAt) {
    const active = activeShoppers(s);
    const tutorialBusy = s.day === 1 && s.orderCount < TUTORIAL_ORDERS.length && active.length > 0;
    if (!tutorialBusy && s.today.sales + active.length < dayGoal(s) && active.length < shopperCap(s)) {
      const r = newCustomer(s);
      events.push(...r.events);
      s.nextSpawnAt = s.time + spawnGap(s);
    }
  }
  for (const w of s.walkers) {
    const result = stepWalker(w, dt, grid, everyone);
    if (result === 'arrived' && w.state === 'leave') { w.state = 'gone'; events.push({ type: 'walkerGone', walker: w.id }); }
  }
  for (const sh of s.shoppers) stepShopper(s, sh, dt, grid, events);
  s.walkers = s.walkers.filter(w => w.state !== 'gone');
  s.staff = s.staff.filter(w => w.status !== 'leaving' || s.walkers.some(x => x.id === w.walker));
  s.shoppers = s.shoppers.filter(sh => sh.state !== 'leaving' || s.walkers.some(w => w.id === sh.walker));
  // ---- Staff and jobs (issue #8) ----
  const reg = s.register;
  // Serving jobs that no longer make sense are cancelled (the customer left, or auto serve is off).
  for (const t of s.tasks) if (t.type === 'serve' && t.state === 'queued') {
    const sh = shopperById(s, t.target);
    if (!reg.auto || !sh || sh.state !== 'queued' || sh.id !== s.queue[0]) finishTask(s, t, 'cancelled');
  }
  // One serving job for whoever is first in line and standing at the counter.
  if (reg.auto && !reg.serving && !s.checkout?.open) {
    const head = shopperById(s, s.queue[0]);
    if (head && head.atCounter && head.state === 'queued' && !s.tasks.some(t => t.type === 'serve' && t.target === head.id && t.state !== 'cancelled' && t.state !== 'completed'))
      addTask(s, { type: 'serve', role: 'cashier', priority: 2, target: head.id });
  }
  // A restock job for every shelf that is half empty, if the storeroom has some (one job per shelf).
  if (!s.closed) for (const f of fixtures(s)) {
    if (s.tasks.some(t => t.type === 'restock' && t.target === f.id && isOpen(t)) || (s.stock.cooldown?.[f.id] ?? -1) > s.time) continue;
    const st = stockOf(s, f.id);
    if (isLow(st) && st.storeroom > 0 && st.empty > 0) addTask(s, { type: 'restock', role: 'clerk', priority: 1, target: f.id, qty: 0 });
  }
  // Wages build up with time in the shop (never while paused, building or closed).
  if (!s.closed) for (const worker of s.staff) if (worker.status !== 'leaving' && !worker.starter) worker.shift = (worker.shift ?? 0) + dt;
  // Rest (issue #31): working uses energy; a helper on a break gets it back (in stepWorker).
  if (!s.closed) for (const worker of s.staff) if (worker.status !== 'leaving' && worker.status !== 'break') {
    worker.workedToday = (worker.workedToday ?? 0) + dt;
    drain(worker, dt, s.day);
    if (worker.energy < TIRED_AT && addWarning(worker, 'break', s.day)) events.push({ type: 'restWarning', worker, kind: 'break' });
  }
  for (const worker of s.staff) stepWorker(s, worker, dt, events);
  autoBreak(s, events);
  stepSupply(s, dt, events);
  if (reg.serving) {
    reg.serving.remaining = Math.max(0, reg.serving.remaining - dt);
    if (reg.serving.remaining === 0) events.push(...finalizeSale(s).events);
  }
  stepLanes(s, dt, events);
  pruneTasks(s);
  // Waiting in line uses up patience. Nobody's runs down while the player is doing the checkout
  // math (a child working out change should never be rushed), and Day 1's two tutorial shoppers
  // never tire at all (playtest: Alex was "Tired" before the first sale was done).
  const doingMath = !!s.checkout?.open;
  for (const id of s.queue) {
    const sh = shopperById(s, id);
    if (doingMath || sh.tutorial || sh.state !== 'queued' || sh.patience <= 0) continue;
    sh.patience = Math.max(0, sh.patience - dt);
    if (sh.patience === 0) events.push({ type: 'patienceOut', shopper: sh });
  }
  return ok(events);
}

// Closing time: empty the tip jar into the store money, exactly once.
export function closeDay(s) {
  if (!s.dayDone) return no('There are still customers to serve today.');
  if (s.closed) return no('The shop is already closed.');
  const tips = s.tipJar, t = s.today;
  s.cash += tips; s.tipJar = 0;
  // Rest and happiness (issue #31), once per day: before payday, so a helper who decides to leave is
  // paid everything they earned at this closing (nothing is lost, nothing is paid twice).
  const staffNotes = [], quitting = new Set();
  for (const w of s.staff) {
    if (w.status === 'leaving') continue;
    if (onBreak(w)) { w.status = 'idle'; if (w.breakFrom && !s.staff.some(o => o !== w && o.status !== 'leaving' && o.station === w.breakFrom)) w.station = w.breakFrom; w.breakFrom = null; w.breakLeft = 0; }
    for (const kind of closeWorkday(w, s.day)) staffNotes.push({ id: w.id, name: w.name, kind });
    if (willQuit(w, s.day)) quitting.add(w.id);
  }
  for (const w of s.away) closeDayOff(w);
  // Payday, settled exactly once per day (the day number is the settlement id, and it is saved).
  // Wages never take the cash below zero: anything that can't be paid waits for the next payday.
  // Workers hired after an interview (issue #30) are paid on their weekly or monthly payday:
  // what they earn each day is added to what the shop owes them, and paid in full on payday.
  // Everyone else is paid every day, as before.
  const todayWages = wagesSoFar(s), paidBefore = s.paidDays.includes(s.day);
  let owed = s.wagesDue + (t.departedWages ?? 0), payday = [];
  for (const w of [...s.staff, ...s.away]) {
    if (w.status === 'leaving') continue;
    if (!w.pay) { owed += wageOf(w); continue; }
    if (paidBefore) continue;
    w.owed = (w.owed ?? 0) + wageOf(w);
    if ((isPayday(w, s.day) || quitting.has(w.id)) && w.owed > 0) { owed += w.owed; payday.push({ id: w.id, name: w.name, amount: w.owed, pay: w.pay, ...(quitting.has(w.id) ? { final: true } : {}) }); w.owed = 0; }
  }
  if (paidBefore) owed = 0;
  const paid = paidBefore ? 0 : Math.min(owed, Math.max(0, s.cash));
  if (!paidBefore) {
    s.cash -= paid; s.wagesDue = owed - paid; t.wages = paid;
    s.paidDays = [...s.paidDays.slice(-9), s.day];
    for (const w of s.staff) w.shift = 0;
  }
  const owedLater = [...s.staff, ...s.away].reduce((n, w) => n + (w.status !== 'leaving' && w.pay ? w.owed ?? 0 : 0), 0);
  const payslips = [...s.staff, ...s.away].filter(w => w.status !== 'leaving' && !w.starter && (!w.pay || payday.some(p => p.id === w.id))).map(w => ({ id: w.id, name: w.name }));
  // The day's money story. Stock bought, building and upgrades are spending on things the shop keeps
  // (not costs of running it); the cost of the things sold is what counts against profit.
  const gross = t.earn - t.cogs;
  const summary = {
    day: s.day, sales: t.sales, earn: t.earn, tips, firstTry: t.firstTry,
    best: t.best, auto: t.auto, stars: stars(s), cashAfter: s.cash, supplies: t.supplies ?? 0, building: t.building ?? 0,
    upgrades: t.upgrades ?? 0, cogs: t.cogs, wages: paid, wagesOwed: owed, wagesDue: s.wagesDue, gross,
    startCash: s.dayStartCash, endCash: s.cash, payslips, payday, owedLater,
  };
  // Operating profit counts today's wages, whether or not they could all be paid yet.
  summary.todayWages = todayWages;
  summary.operating = gross + tips - todayWages;
  // Closing reconciliation: start + money in - money out = end, to the cent.
  summary.guide = t.guide ?? 0;
  summary.reconciles = s.dayStartCash + t.earn + tips + summary.guide - (t.supplies ?? 0) - (t.building ?? 0) - (t.upgrades ?? 0) - paid === s.cash;
  // Reputation: today's score from what really happened, then a gentle step towards it.
  const firstRate = t.sales ? (t.firstTry + (t.autoGood || 0)) / t.sales : 1;
  const { score, part } = dayScore(t.visits, Math.min(1, firstRate));
  const repBefore = s.reputation ?? REP_START;
  s.reputation = t.visits.length ? nextReputation(repBefore, score) : repBefore;
  Object.assign(summary, { repBefore, repAfter: s.reputation, shellsBefore: shellsFor(repBefore), shellsAfter: shellsFor(s.reputation), score, part,
    visits: t.visits.length, reviews: reviewsFor(t.visits, s.owned), advice: suggestionsFor(part) });
  s.lastReport = { day: summary.day, score, part, repAfter: s.reputation };
  // Someone who decided to leave waves goodbye and walks out. Their pay is settled above.
  const quits = [];
  for (const w of s.staff) if (quitting.has(w.id)) {
    const ev = [];
    if (isPossessed(s, w)) endPossession(s, w, ev, 'dismissed');
    interrupt(s, w, ev);
    w.status = 'leaving'; w.station = null; w.dismissPending = false; w.shift = 0;
    if (w.owed) { s.wagesDue += w.owed; w.owed = 0; }
    const wk = s.walkers.find(x => x.id === w.walker);
    if (wk) { wk.state = 'leave'; routeTo(gridFor(s.layout), wk, DOOR); }
    quits.push({ id: w.id, name: w.name, role: w.role });
  }
  summary.staffNotes = staffNotes; summary.quits = quits;
  s.closed = true; s.day++;
  // Plan days off for me: the helper who has worked the longest gets tomorrow off (one at a time).
  if (s.rest.autoDaysOff && !teamOf(s).some(w => w.dayOff === s.day)) {
    const tired = teamOf(s).filter(w => w.dayOff == null && w.daysWorked >= DAYS_IN_A_ROW - 1)
      .sort((a, b) => b.daysWorked - a.daysWorked || a.mood - b.mood || String(a.id).localeCompare(String(b.id)))[0];
    if (tired) { tired.dayOff = s.day; summary.autoDayOff = { id: tired.id, name: tired.name, day: s.day }; }
  }
  s.banked = s.cash;
  // Boxes still being carried go back to the storeroom, then stock is banked like money.
  putAwayBoxes(s);
  s.bankedStock = stockSnapshot(s);
  return ok([{ type: 'dayClosed', summary }, ...quits.map(q => ({ type: 'staffQuit', worker: q }))]);
}

export function startDay(s) {
  if (!s.closed) return no('Close the shop first.');
  putAwayBoxes(s);
  s.closed = false; s.dayDone = false; s.checkout = null; s.walkers = []; s.possessed = null; s.shoppers = []; s.queue = []; s.assisted = [];
  s.register.serving = null; s.lanes = {};
  s.today = { sales: 0, earn: 0, tips: 0, firstTry: 0, best: 0, streak: 0, auto: 0, autoGood: 0, supplies: 0, building: 0, upgrades: 0, cogs: 0, wages: 0, departedWages: 0, guide: 0, units: {}, visits: [] };
  // Everyone on the staff starts the new day at their station; jobs from yesterday are gone.
  // A helper with a day off today stays home (issue #31); yesterday's day off is over.
  const roster = teamOf(s);
  s.staff = []; s.away = []; s.tasks = [];
  for (const r of roster) placeStaff(s, r);
  s.banked = s.cash;
  s.dayStartCash = s.cash;
  // Helping hand: a shop with almost no money and almost nothing to sell gets a free box (see economy.js).
  const rescue = helpingHand(s);
  s.bankedStock = stockSnapshot(s);
  s.candidates = candidatesFor(s.seed, s.day, teamOf(s).map(w => w.name));
  s.interviews = {};
  s.orderCount = Math.max(s.orderCount, TUTORIAL_ORDERS.length);
  s.spawnedToday = 0; s.nextSpawnAt = s.time;
  return ok([{ type: 'dayStarted', day: s.day, goal: dayGoal(s) }, ...(rescue ? [rescue] : [])]);
}

export function buyUpgrade(s, id) {
  const u = UPGRADES.find(x => x.id === id);
  if (!u) return no('Unknown upgrade.');
  if (owns(s, id)) return no('You already own the ' + u.name + '.');
  if (u.needsRoom && (s.layout.plots?.length ?? 1) < 2) return no('Grow your shop first: buy a new room, then add the ' + u.name + '.');
  if (s.cash < u.cost) return no('Not enough store money yet.');
  // Upgrades that stand on the floor need their spot to be free (the player may have built there).
  const extra = fixedFixtures([...s.owned, id]).find(f => !s.layout.fixtures.some(g => g.id === f.id));
  if (extra) {
    const r = fixtureRect(extra), hit = s.layout.fixtures.find(g => overlaps(fixtureRect(g), r));
    if (hit) return no('Make room first: move the ' + FIXTURE_KINDS[hit.kind].name.toLowerCase() + ' that is where the ' + u.name.toLowerCase() + ' goes.');
  }
  s.cash -= u.cost; s.banked -= u.cost; s.owned.push(id); s.today.upgrades = (s.today.upgrades ?? 0) + u.cost;
  if (extra) s.layout = { ...s.layout, rev: s.layout.rev + 1, fixtures: [...s.layout.fixtures, extra] };
  // A new freezer arrives full of ice cream, with a little more in the storeroom.
  if (id === 'freezer') { const n = fixtureById(s, 'freezer').slots.length; s.stock.delivered += n + 12; toStoreroom(s, 6, 12); addToPool(s, 6, n + 12, PRODUCTS[6].cost); s.bankedStock = stockSnapshot(s); }
  // The Book corner comes with a first box of storybooks in the storeroom.
  if (id === 'bookcorner') { const b = PRODUCTS.findIndex(p => p.id === 'book'); s.stock.delivered += 8; toStoreroom(s, b, 8); addToPool(s, b, 8, PRODUCTS[b].cost); s.bankedStock = stockSnapshot(s); }
  return ok([{ type: 'upgradeBought', id }]);
}

// ---- Staff commands (issue #8) ----
function spotFor(s, worker) {
  if (worker.station === 'register') return CASHIER_SPOT;
  const lane = worker.station && s.layout.fixtures.find(f => f.id === worker.station && f.kind === 'checkout');
  if (lane) return laneSpots(lane).cashier;
  const idle = s.staff.filter(w => !w.station && w.status !== 'leaving');
  return IDLE_SPOTS[Math.max(0, idle.indexOf(worker)) % IDLE_SPOTS.length];
}
function walkTo(s, worker, spot, events) {
  const w = s.walkers.find(x => x.id === worker.walker);
  const r = routeTo(gridFor(s.layout), w, spot);
  if (!r.ok) events.push({ type: 'staffAlert', worker, reason: worker.name + " can't find a way there. Try a different spot." });
  return r.ok;
}
// Stops whatever the worker is doing. A customer being served goes back to the front of the line.
function interrupt(s, worker, events) {
  if (worker.station && worker.station !== 'register') { const lane = s.lanes?.[worker.station]; if (lane?.serving || lane?.calling) releaseLane(s, worker.station, events); }
  const reg = s.register;
  if (reg.serving?.worker === worker.id) {
    const sh = shopperById(s, reg.serving.shopper);
    if (sh) sh.state = 'queued';
    reg.serving = null;
    events.push({ type: 'serviceInterrupted', worker, shopper: sh });
  }
  const task = taskById(s, worker.task);
  if (task?.type === 'restock') returnBox(s, worker, task, events);
  else if (task) releaseTask(s, task);
  worker.task = null;
  if (worker.status === 'working') worker.status = 'idle';
}
function sendHome(s, worker) {
  // A helper who leaves is still paid for the time they worked today (at closing).
  s.today.departedWages = (s.today.departedWages ?? 0) + wageOf(worker); worker.shift = 0;
  // Anything still owed on a weekly or monthly agreement is paid at today's closing (issue #30).
  if (worker.owed) { s.wagesDue += worker.owed; worker.owed = 0; }
  worker.status = 'leaving'; worker.station = null; worker.dismissPending = false;
  const w = s.walkers.find(x => x.id === worker.walker);
  if (w) { w.state = 'leave'; routeTo(gridFor(s.layout), w, DOOR); }
}
// ---- Extra checkouts ----
// Each extra checkout has its own cashier, who serves on their own. They call the next person in
// the shared line (never the one standing at the main counter, who belongs to the main register).
const laneOf = (s, id) => (s.lanes[id] ??= { serving: null, calling: null });
function stepLanes(s, dt, events) {
  const grid = gridFor(s.layout);
  for (const f of checkoutsOf(s.layout)) {
    const lane = laneOf(s, f.id), spots = laneSpots(f), cashier = laneCashier(s, f.id);
    const cw = cashier && s.walkers.find(x => x.id === cashier.walker);
    const atSpot = cw && !cw.route.length && Math.hypot(cw.x - spots.cashier.x, cw.z - spots.cashier.z) < 0.05 && !isPossessed(s, cashier);
    if (atSpot) cw.heading = spots.cashier.heading;
    if (atSpot && !cashier.dismissPending && cashier.status === 'idle' && !lane.serving && !lane.calling) {
      const next = s.queue.map(id => shopperById(s, id)).find(sh => sh && sh.state === 'queued' && sh.queueSpot !== 0 && !sh.atCounter);
      const nw = next && s.walkers.find(x => x.id === next.walker);
      if (nw && routeTo(grid, nw, spots.customer).ok) {
        lane.calling = next.id; next.lane = f.id; next.queueSpot = -1; next.atCounter = false;
        s.queue = s.queue.filter(id => id !== next.id);
        cashier.status = 'working';
        events.push({ type: 'laneCalled', shopper: next, worker: cashier, lane: f.id });
        routeQueue(s);
      }
    }
    if (lane.calling && !lane.serving) {
      const sh = shopperById(s, lane.calling), w = sh && s.walkers.find(x => x.id === sh.walker);
      if (!sh || sh.state !== 'queued' || !cashier) { releaseLane(s, f.id, events); continue; }
      if (w && !w.route.length) {
        w.heading = spots.customer.heading;
        const total = sh.basket.reduce((sum, id) => sum + itemPrice(s, sh, id), 0), duration = AUTO_SERVE_TIME / serveSpeedOf(s, cashier);
        lane.serving = { txId: 'tx' + s.nextTx++, shopper: sh.id, total, remaining: duration, duration, worker: cashier.id, lane: f.id };
        lane.calling = null; sh.state = 'paying';
        events.push({ type: 'autoServeStarted', shopper: sh, serving: lane.serving, worker: cashier, lane: f.id });
      }
    }
    if (lane.serving) {
      lane.serving.remaining = Math.max(0, lane.serving.remaining - dt);
      if (lane.serving.remaining === 0) events.push(...finalizeSale(s, f.id).events);
    }
  }
}
// A checkout stops (its cashier left or moved): whoever it called or was serving goes back to the
// line, just behind the person at the main counter, and nothing is paid twice.
function releaseLane(s, id, events) {
  const lane = s.lanes[id]; if (!lane) return;
  const who = lane.serving?.shopper ?? lane.calling;
  lane.serving = null; lane.calling = null;
  const sh = who != null && shopperById(s, who);
  if (sh && sh.state !== 'leaving') {
    sh.state = 'queued'; sh.lane = null; sh.queueSpot = undefined; sh.atCounter = false;
    if (!s.queue.includes(sh.id)) s.queue.splice(Math.min(1, s.queue.length), 0, sh.id);
    events.push({ type: 'serviceInterrupted', shopper: sh });
    routeQueue(s);
  }
}

// One worker's step: walk, arrive, and (for a cashier at the register) claim and start serving jobs.
function stepWorker(s, worker, dt, events) {
  const w = s.walkers.find(x => x.id === worker.walker);
  if (worker.status === 'break') {
    rest(worker, dt);
    worker.breakLeft = Math.max(0, worker.breakLeft - dt);
    if (worker.breakLeft === 0) endBreak(s, worker, events);
    return;
  }
  if (!w || worker.status === 'leaving' || isPossessed(s, worker)) return;
  w.speed = walkSpeedOf(s, worker);
  const arrived = !w.route.length;
  if (worker.status === 'arriving' && arrived) { worker.status = 'idle'; events.push({ type: 'staffArrived', worker }); }
  if (worker.role === 'clerk') { stepClerk(s, worker, w, arrived, dt, events); return; }
  if (worker.station === 'register' && arrived) w.heading = Math.PI;
  const reg = s.register;
  const atStation = worker.station === 'register' && arrived && Math.hypot(w.x - CASHIER_SPOT.x, w.z - CASHIER_SPOT.z) < 0.05;
  if (!atStation || worker.status !== 'idle' || worker.task != null || reg.serving || s.checkout?.open || worker.dismissPending) return;
  const task = nextTaskFor(s, worker, t => t.type === 'serve');
  if (!task || !claimTask(s, task, worker)) return;
  const head = shopperById(s, task.target);
  if (!head || !head.atCounter || head.state !== 'queued') { finishTask(s, task, 'cancelled'); return; }
  // If the manager opened this customer's checkout and went Back, the worker takes over the same sale.
  const pending = s.checkout?.shopper === head.id ? s.checkout : null;
  const total = pending ? pending.total : head.basket.reduce((sum, id) => sum + itemPrice(s, head, id), 0);
  const duration = AUTO_SERVE_TIME / serveSpeedOf(s, worker);
  reg.serving = { txId: pending ? pending.txId : 'tx' + s.nextTx++, shopper: head.id, total, remaining: duration, duration, worker: worker.id, task: task.id };
  s.checkout = null;
  startTask(task);
  worker.status = 'working'; head.state = 'paying';
  events.push({ type: 'autoServeStarted', shopper: head, serving: reg.serving, worker });
}

// Hire someone from today's candidates. They walk in from the door to their station.
// Ask a job seeker one interview question (issue #30). Answers are stable and asking again is fine.
export function askCandidate(s, candidateId, question) {
  const c = s.candidates.find(x => x.id === candidateId);
  if (!c) return no('That person already found a job.');
  if (!QUESTIONS[question]) return no('Ask one of the interview questions.');
  const asked = s.interviews[c.id] ?? [];
  if (!asked.includes(question)) s.interviews = { ...s.interviews, [c.id]: [...asked, question] };
  return ok([{ type: 'interviewAnswer', candidate: c, question, answer: answerOf(c, question) }]);
}
export const interviewDone = (s, c) => REQUIRED_QUESTIONS.every(q => (s.interviews[c.id] ?? []).includes(q));

// Hire after the interview, into the job the manager chooses (the suggestion is only advice).
export function hire(s, candidateId, { role } = {}) {
  const c = s.candidates.find(x => x.id === candidateId);
  if (!c) return no('That person already found a job.');
  if (!interviewDone(s, c)) return no('Interview ' + c.name + ' first: ask what they are best at and how they want to be paid.');
  role = role ?? c.role;
  if (!ROLES[role]) return no('Choose a job for ' + c.name + '.');
  if (teamOf(s).length >= staffLimit(s)) return no('Your shop has room for ' + staffLimit(s) + ' staff.');
  if (s.cash < dailyWage(role)) return no('Keep at least ' + money(dailyWage(role)) + ' for ' + c.name + "'s wages.");
  const w = { id: s.nextWalker++, role: 'staff', state: 'walk', x: DOOR.x, z: DOOR.z, heading: 0, route: [], speed: 1 };
  s.walkers.push(w);
  const worker = { id: 's' + s.nextStaffId++, name: c.name, role, trait: c.trait, pay: c.pay, hiredDay: s.day, owed: 0, station: role === 'cashier' ? freeStation(s) : null, starter: false, look: c.look, walker: w.id, status: 'arriving', task: null, cheerUntil: -1, cheerReadyAt: 0, shift: 0,
    ...restOf({}, s.day), breaksToday: 0, workedToday: 0, breakLeft: 0, breakFrom: null, dayStartEnergy: 100 };
  s.staff.push(worker);
  s.candidates = s.candidates.filter(x => x !== c);
  const { [c.id]: _done, ...rest } = s.interviews; s.interviews = rest;
  const events = [{ type: 'staffHired', worker }];
  walkTo(s, worker, spotFor(s, worker), events);
  return ok(events);
}

// The first checkout with nobody on it: the main register, then any extra checkout.
function freeStation(s) {
  if (!registerWorker(s)) return 'register';
  return checkoutsOf(s.layout).find(f => !laneCashier(s, f.id))?.id ?? null;
}
// Put a worker on the register (cashiers only) or take them off it.
export function assignStation(s, id, station) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (onBreak(worker)) return no(onBreakText(worker));
  const lane = station && station !== 'register' ? s.layout.fixtures.find(f => f.id === station && f.kind === 'checkout') : null;
  if (station !== null && station !== 'register' && !lane) return no('Unknown station.');
  if (station === worker.station) return no(worker.name + (station === 'register' ? ' is already on the register.' : station ? ' is already on that checkout.' : ' is already free.'));
  if (station) {
    if (worker.role !== 'cashier') return no('Only a cashier can work a checkout.');
    const other = station === 'register' ? registerWorker(s) : laneCashier(s, station);
    if (other && other !== worker) return no(other.name + (station === 'register' ? ' is already on the register.' : ' is already on that checkout.'));
  }
  const events = [];
  interrupt(s, worker, events);
  worker.station = station; worker.coveringFor = null;
  walkTo(s, worker, spotFor(s, worker), events);
  events.push({ type: 'staffAssigned', worker, station });
  return ok(events);
}

// Nearest open floor cell to a point (people are never left inside a shelf).
function nearestOpen(grid, x, z) {
  const start = toCell(x, z);
  if (walkable(grid, start.c, start.r)) return { x, z };
  let best = null, bestD = Infinity;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (walkable(grid, c, r)) { const d = (c - start.c) ** 2 + (r - start.r) ** 2; if (d < bestD) { bestD = d; best = { c, r }; } }
  return best && cellCenter(best.c, best.r);
}
// The Helping Hand: pick a worker up and drop them somewhere. Dropped near the register,
// a cashier starts working it; anywhere else they wait there.
export function dropWorker(s, id, x, z) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (onBreak(worker)) return no(onBreakText(worker));
  const grid = gridFor(s.layout), w = s.walkers.find(v => v.id === worker.walker);
  const nearRegister = Math.hypot(x - CASHIER_SPOT.x, z - CASHIER_SPOT.z) < 1.6;
  let spot = null, station = null;
  const laneNear = worker.role === 'cashier' && checkoutsOf(s.layout).find(f => Math.hypot(x - laneSpots(f).cashier.x, z - laneSpots(f).cashier.z) < 1.2 && (!laneCashier(s, f.id) || laneCashier(s, f.id) === worker));
  if (nearRegister && worker.role === 'cashier' && (!registerWorker(s) || registerWorker(s) === worker)) { spot = CASHIER_SPOT; station = 'register'; }
  else if (laneNear) { spot = laneSpots(laneNear).cashier; station = laneNear.id; }
  else {
    // Nearest open floor cell to where they were dropped.
    const start = toCell(x, z); let best = null, bestD = Infinity;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (walkable(grid, c, r)) { const d = (c - start.c) ** 2 + (r - start.r) ** 2; if (d < bestD) { bestD = d; best = { c, r }; } }
    if (!best) return no('There is no room there.');
    spot = cellCenter(best.c, best.r);
  }
  const events = [];
  interrupt(s, worker, events);
  worker.station = station;
  w.x = spot.x; w.z = spot.z; w.route = [];
  if (worker.status === 'arriving') worker.status = 'idle';
  events.push({ type: 'workerDropped', worker, station });
  return ok(events);
}

// A friendly boost: a short burst of speed with a cooldown. Never a punishment.
export function cheer(s, id) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (s.time < worker.cheerReadyAt) return no(worker.name + ' is still buzzing from the last cheer!');
  worker.cheerUntil = s.time + CHEER_TIME; worker.cheerReadyAt = s.time + CHEER_COOLDOWN;
  if (s.register.serving?.worker === worker.id) s.register.serving.remaining /= 1.5;
  return ok([{ type: 'cheered', worker }]);
}

export function renameWorker(s, id, name) {
  const worker = workerById(s, id);
  const clean = String(name ?? '').replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 14);
  if (!worker) return no('That worker has gone home.');
  if (!clean) return no('Names need at least one letter.');
  worker.name = clean;
  return ok([{ type: 'staffRenamed', worker }]);
}

// Say goodbye: they finish serving the current customer first, then wave and walk out.
export function dismiss(s, id) {
  // A helper having the day off can be said goodbye to as well; anything they are owed is paid at closing.
  const away = s.away.find(w => w.id === id);
  if (away) { s.away = s.away.filter(w => w !== away); if (away.owed) s.wagesDue += away.owed; return ok([{ type: 'staffLeaving', worker: away, afterTask: false, away: true }]); }
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has already gone home.');
  const events0 = [];
  if (isPossessed(s, worker)) endPossession(s, worker, events0, 'dismissed');
  if (s.register.serving?.worker === worker.id) { worker.dismissPending = true; return ok([...events0, { type: 'staffLeaving', worker, afterTask: true }]); }
  const events = events0;
  interrupt(s, worker, events);
  sendHome(s, worker);
  events.push({ type: 'staffLeaving', worker, afterTask: false });
  return ok(events);
}

// ---- Possession (issue #9) ----
// Take control of one worker. Their autonomous job is safely cancelled (a customer being served
// goes back to the front of the line), and they stop walking until the player moves them.
export function possess(s, id) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (s.checkout?.open) return no('Finish the checkout first.');
  if (isPossessed(s, worker)) return no('You are already ' + worker.name + '.');
  if (onBreak(worker)) return no(onBreakText(worker));
  const events = [];
  const other = workerById(s, s.possessed);
  if (other) endPossession(s, other, events, 'switched');
  interrupt(s, worker, events);
  const w = s.walkers.find(x => x.id === worker.walker);
  if (w) w.route = [];
  if (worker.status === 'arriving') worker.status = 'idle';
  s.possessed = worker.id;
  events.push({ type: 'possessed', worker });
  return ok(events);
}
function endPossession(s, worker, events, reason) {
  s.possessed = null;
  events.push({ type: 'possessionEnded', worker, reason });
}
// Hand the worker back. They stay exactly where the player left them (nudged out of a shelf
// if needed), and a cashier who belongs on the register walks back to it and carries on.
export function release(s, { x, z, heading } = {}) {
  const worker = workerById(s, s.possessed);
  if (!worker) return no('You are not controlling anyone.');
  if (s.checkout?.open) return no('Finish the checkout first.');
  const events = [];
  const w = s.walkers.find(v => v.id === worker.walker);
  if (w && Number.isFinite(x) && Number.isFinite(z)) {
    const spot = nearestOpen(gridFor(s.layout), x, z);
    if (spot) { w.x = spot.x; w.z = spot.z; }
    if (Number.isFinite(heading)) w.heading = heading;
  }
  dropBox(s, events);
  endPossession(s, worker, events, 'returned');
  if (w && worker.station === 'register' && Math.hypot(w.x - CASHIER_SPOT.x, w.z - CASHIER_SPOT.z) > 0.05) walkTo(s, worker, CASHIER_SPOT, events);
  return ok(events);
}

// ---- Stock and restocking (issue #10) ----
const isOpen = t => t.state === 'queued' || t.state === 'claimed' || t.state === 'in-progress';
// A clerk interrupted mid-job puts their box back in the storeroom; the job goes back in the queue.
function returnBox(s, worker, task, events) {
  const f = fixtureById(s, task.target);
  if (task.qty > 0 && f) { toStoreroom(s, f.product, task.qty); events.push({ type: 'boxReturned', worker, product: f.product, qty: task.qty }); }
  task.qty = 0; task.phase = null; task.wait = 0;
  worker.carrying = null;
  releaseTask(s, task);
}
// Cancels every restock trip in progress and puts the player's box away (closing time, a new day).
function putAwayBoxes(s) {
  for (const t of s.tasks) if (t.type === 'restock' && t.qty > 0) { const f = fixtureById(s, t.target); if (f) toStoreroom(s, f.product, t.qty); t.qty = 0; finishTask(s, t, 'cancelled'); }
  for (const w of s.staff) w.carrying = null;
  dropBox(s, []);
  pruneTasks(s);
}
// A trip that cannot happen (no route): the box goes back and the shelf is left alone for a while.
function abandonRestock(s, worker, task, events) {
  const f = fixtureById(s, task.target);
  if (task.qty > 0 && f) toStoreroom(s, f.product, task.qty);
  task.qty = 0; worker.carrying = null;
  finishTask(s, task, 'cancelled');
  worker.status = 'idle';
  s.stock.cooldown = { ...(s.stock.cooldown ?? {}), [task.target]: s.time + 20 };
  events.push({ type: 'restockFailed', worker, fixture: task.target });
}
// How many units one trip should bring: a case, no more than the storeroom has or the shelf can take.
function tripSize(s, fixtureId) {
  const st = stockOf(s, fixtureId), f = fixtureById(s, fixtureId);
  return Math.max(0, Math.min(PRODUCTS[f.product].caseSize, st.storeroom, st.empty - st.incoming));
}
// A stock clerk's loop: take a job, fetch a box from the storeroom, carry it to the shelf, fill it.
function stepClerk(s, worker, w, arrived, dt, events) {
  let task = taskById(s, worker.task);
  if (!task) {
    if (worker.status !== 'idle' || worker.dismissPending || s.closed) return;
    const next = nextTaskFor(s, worker, t => t.type === 'restock');
    if (!next) return;
    const f = fixtureById(s, next.target), qty = f ? tripSize(s, f.id) : 0;
    if (!f || qty <= 0) {
      finishTask(s, next, 'cancelled');
      if (f && stockOf(s, f.id).storeroom === 0) { s.stock.cooldown = { ...(s.stock.cooldown ?? {}), [f.id]: s.time + 20 }; events.push({ type: 'storeroomEmpty', product: f.product, worker }); }
      return;
    }
    if (!claimTask(s, next, worker)) return;
    // The units are taken out of the storeroom now, so two clerks can never take the same ones.
    s.stock.storeroom[productKey(f.product)] -= qty;
    next.qty = qty; next.phase = 'fetch'; next.wait = 0;
    startTask(next); worker.status = 'working';
    events.push({ type: 'restockStarted', worker, fixture: f.id, product: f.product, qty });
    if (!walkTo(s, worker, STORE_SPOT, events)) abandonRestock(s, worker, next, events);
    return;
  }
  if (task.type !== 'restock' || !arrived) return;
  const f = fixtureById(s, task.target);
  if (!f) { abandonRestock(s, worker, task, events); return; }
  task.wait += dt * stockSpeedOf(s, worker);
  if (task.phase === 'fetch' && task.wait >= FETCH_TIME) {
    task.phase = 'carry'; task.wait = 0;
    worker.carrying = { product: f.product, qty: task.qty };
    events.push({ type: 'boxPicked', worker, product: f.product, qty: task.qty });
    const port = nearestPort(s, f.product, w);
    if (!port || !walkTo(s, worker, port, events)) abandonRestock(s, worker, task, events);
  } else if (task.phase === 'carry' && task.wait >= STOCK_TIME) {
    const n = transfer(s, f.id, task.qty), extra = task.qty - n;
    toStoreroom(s, f.product, extra);
    task.qty = 0; worker.carrying = null;
    finishTask(s, task); worker.status = 'idle';
    events.push({ type: 'restocked', worker, fixture: f.id, product: f.product, qty: n, extra });
    // Step back out of the aisle so shoppers can reach the shelf.
    walkTo(s, worker, spotFor(s, worker), events);
  }
}

// Ask for a shelf to be restocked now. With no stock clerk, the player can do it by hand.
export function requestRestock(s, fixtureId) {
  const f = fixtureById(s, fixtureId);
  if (!f) return no('That shelf does not exist.');
  const st = stockOf(s, f.id), name = PRODUCTS[f.product].name;
  if (st.empty === 0) return no('The ' + name + ' shelf is already full.');
  if (st.storeroom === 0) return no('The storeroom has no ' + name + ' left.');
  if (s.stock.cooldown) delete s.stock.cooldown[f.id];
  let task = s.tasks.find(t => t.type === 'restock' && t.target === f.id && isOpen(t));
  if (task) task.priority = Math.max(task.priority, 3);
  else task = addTask(s, { type: 'restock', role: 'clerk', priority: 3, target: f.id, qty: 0 });
  const clerk = s.staff.some(w => w.role === 'clerk' && w.status !== 'leaving' && !isPossessed(s, w));
  return ok([{ type: 'restockRequested', fixture: f.id, product: f.product, clerk }]);
}

// The player's own box: grab one at the storeroom door, carry it to a shelf, fill it.
// pos is where the player is standing (they must be at the storeroom door).
export function grabBox(s, { x, z, product } = {}) {
  if (s.hands) return no('Your hands are full. Take the box to its shelf first.');
  if (!(Math.hypot(x - STORE_SPOT.x, z - STORE_SPOT.z) <= STORE_REACH)) return no('Boxes are in the storeroom, behind the Staff only door.');
  // Without a choice, take whatever the emptiest shelf needs.
  let f = product != null ? fixtureForProduct(s, product) : null;
  if (!f) {
    let best = -1;
    for (const g of fixtures(s)) { const n = tripSize(s, g.id), st = stockOf(s, g.id); if (n > 0 && st.empty > best) { best = st.empty; f = g; } }
  }
  if (!f) return no('Every shelf is full. Nothing to restock right now!');
  const qty = tripSize(s, f.id);
  if (qty <= 0) return no(stockOf(s, f.id).storeroom ? 'That shelf is full.' : 'The storeroom has no ' + PRODUCTS[f.product].name + ' left.');
  s.stock.storeroom[productKey(f.product)] -= qty;
  s.hands = { product: f.product, qty, fixture: f.id };
  return ok([{ type: 'boxGrabbed', product: f.product, qty, fixture: f.id }]);
}
export function stockShelf(s, fixtureId) {
  const box = s.hands, f = fixtureById(s, fixtureId);
  if (!box) return no('Grab a box from the storeroom first.');
  if (!f) return no('That shelf does not exist.');
  if (f.product !== box.product) return no('This box has ' + PRODUCTS[box.product].name + '. Take it to the ' + PRODUCTS[box.product].name + ' shelf.');
  const n = transfer(s, f.id, box.qty), extra = box.qty - n;
  toStoreroom(s, box.product, extra);
  s.hands = null;
  return ok([{ type: 'restocked', worker: workerById(s, s.possessed) ?? null, fixture: f.id, product: f.product, qty: n, extra, byHand: true }]);
}
// Put the player's box back (leaving walk mode, handing back a worker, closing time).
export function dropBox(s, events = []) {
  if (!s.hands) return no('You are not carrying a box.');
  toStoreroom(s, s.hands.product, s.hands.qty);
  events.push({ type: 'boxReturned', worker: null, product: s.hands.product, qty: s.hands.qty });
  s.hands = null;
  return ok(events);
}

// ---- Build mode (issue #12) ----
const overlaps = (a, b) => a.minX < b.maxX - 0.01 && b.minX < a.maxX - 0.01 && a.minZ < b.maxZ - 0.01 && b.minZ < a.maxZ - 0.01;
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

// ---- Prices and the helping hand (issue #14) ----
// Set a product's price, in steps of 25 cents between half and double the suggested price.
// Baskets keep the price each item was picked at.
export function setPrice(s, product, cents) {
  if (!Number.isInteger(product) || !PRODUCTS[product]) return no('That product is not sold here.');
  const r = priceRange(product);
  if (!Number.isInteger(cents) || cents % PRICE_STEP) return no('Prices go up and down in steps of 25 cents.');
  if (cents < r.min) return no('That is too cheap: you would lose money. Lowest is ' + money(r.min) + '.');
  if (cents > r.max) return no('Nobody would pay that! Highest is ' + money(r.max) + '.');
  if (cents === PRODUCTS[product].price) delete s.prices[PRODUCTS[product].id]; else s.prices[PRODUCTS[product].id] = cents;
  return ok([{ type: 'priceSet', product, price: cents, feel: reactionTo(s, product) }]);
}
function helpingHand(s) {
  const counts = {}; let total = 0;
  for (const [k, v] of Object.entries(s.stock.storeroom)) { counts[k] = v; total += v; }
  const empty = new Set(s.stock.empty);
  for (const f of fixtures(s)) for (const id of f.slots) if (!empty.has(id)) total++;
  if (Math.min(s.cash, s.banked) >= RESCUE.cash || total >= RESCUE.units || s.day - s.lastRescueDay < RESCUE.everyDays) return null;
  const shelved = [...new Set(fixtures(s).map(f => f.product))].filter(p => !PRODUCTS[p].unlockedBy || owns(s, PRODUCTS[p].unlockedBy));
  if (!shelved.length) return null;
  const p = shelved.sort((a, b) => PRODUCTS[a].cost - PRODUCTS[b].cost)[0];
  toStoreroom(s, p, RESCUE.gift); s.stock.delivered += RESCUE.gift; addToPool(s, p, RESCUE.gift, 0);
  // With no clerk to carry it out, the supplier stacks the shelf too (issue #20: otherwise
  // a broke shop with no clerk had stock it could never sell).
  let stacked = 0;
  if (!s.staff.some(w => w.role === 'clerk' && w.status !== 'leaving')) {
    const k = PRODUCTS[p].id;
    for (const f of fixtures(s).filter(f => f.product === p)) { const n = transfer(s, f.id, s.stock.storeroom[k]); s.stock.storeroom[k] -= n; stacked += n; }
  }
  s.lastRescueDay = s.day;
  return { type: 'helpingHand', product: p, units: RESCUE.gift, stacked };
}

// ---- The guide (issue #16) ----
// Things only the view can see (looking around, tapping a shelf) are passed in as signals.
export function noteGuide(s, name) {
  if (!['looked', 'shelf'].includes(name)) return no('Unknown signal.');
  return ok([{ type: 'signal', name }]);
}
export function skipGuide(s) { s.guide.skipped = true; return ok([{ type: 'guideSkipped' }]); }
export function replayGuide(s) {
  // Replaying starts the lessons again, but rewards already paid are never paid twice.
  s.guide.paid = [...new Set([...(s.guide.paid ?? []), ...s.guide.done])];
  s.guide.done = []; s.guide.skipped = false;
  return ok([{ type: 'guideReplayed' }]);
}
export function setGuideLook(s, { name, color, hat } = {}) {
  const g = s.guide;
  if (name != null) { const n = String(name).replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 12); if (!n) return no('Give your guide a name with letters.'); g.name = n; }
  if (color != null) { if (!GUIDE_COLORS.includes(color)) return no('Pick one of the colours.'); g.color = color; }
  if (hat != null) { if (!GUIDE_HATS.includes(hat)) return no('Pick one of the hats.'); g.hat = hat; }
  return ok([{ type: 'guideChanged' }]);
}

// ---- Breaks and days off (issue #31, Mia's idea). The rules and numbers are in rest.js. ----
export const onBreakText = w => w.name + ' is on a break. Back in ' + Math.ceil(w.breakLeft) + ' seconds.';
const canCover = (s, o, worker) => o !== worker && o.status === 'idle' && o.task == null && !o.dismissPending && !isPossessed(s, o);
// Who looks after a helper's job while they rest: another free cashier for a checkout, another stock
// clerk for the shelves, or else the manager (you can always serve and fill shelves yourself).
export function coverFor(s, worker) {
  const station = worker.station ?? worker.breakFrom;
  if (worker.role === 'cashier' && station) {
    const o = s.staff.find(o => o.role === 'cashier' && !o.station && canCover(s, o, worker));
    return o ? { by: o.name, id: o.id, text: o.name + ' will look after the ' + (station === 'register' ? 'register' : 'checkout') + '.' }
      : { by: null, text: 'Nobody else is free to work the ' + (station === 'register' ? 'register' : 'checkout') + ': serve customers yourself until ' + worker.name + ' is back, or hire another cashier.' };
  }
  if (worker.role === 'clerk') {
    const o = s.staff.find(o => o.role === 'clerk' && o !== worker && o.status !== 'leaving' && !onBreak(o));
    return o ? { by: o.name, id: o.id, text: o.name + ' will keep filling the shelves.' } : { by: null, text: 'Nobody else fills shelves for now: fetch a box yourself, or wait until ' + worker.name + ' is back.' };
  }
  return { by: null, text: worker.name + ' is not on a checkout, so nobody needs to cover.' };
}
// Break now: a safe handoff. A customer being served goes back to the front of the line, a box goes
// back to the storeroom, and a free cashier steps in to the checkout if there is one.
export function startBreak(s, id) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (s.closed) return no('The shop is closed: everyone is resting already.');
  if (onBreak(worker)) return no(onBreakText(worker));
  if (isPossessed(s, worker)) return no('Hand ' + worker.name + ' back first (tap Done), then they can rest.');
  if (worker.dismissPending) return no(worker.name + ' is finishing up before going home.');
  const events = [];
  beginBreak(s, worker, events, false);
  return ok(events);
}
function beginBreak(s, worker, events, auto) {
  const cover = coverFor(s, worker);
  interrupt(s, worker, events);
  const from = worker.station;
  worker.breakFrom = from; worker.station = null; worker.status = 'break'; worker.breakLeft = BREAK_TIME;
  worker.breaksToday = (worker.breaksToday ?? 0) + 1;
  const helper = cover.id && workerById(s, cover.id);
  if (from && helper && helper.role === 'cashier') { helper.station = from; helper.coveringFor = worker.id; walkTo(s, helper, spotFor(s, helper), events); }
  // To the rest spot by the staff door if it can be reached; otherwise they rest where they are.
  const w = s.walkers.find(x => x.id === worker.walker);
  if (w && !routeTo(gridFor(s.layout), w, REST_SPOT).ok) w.route = [];
  events.push({ type: 'breakStarted', worker, auto, station: from, back: BREAK_TIME, cover: cover.by, advice: cover.text });
}
// Back to work: to their old checkout if it is free (a cashier who covered steps aside), or free to help.
function endBreak(s, worker, events) {
  worker.status = 'idle'; worker.breakLeft = 0;
  const from = worker.breakFrom; worker.breakFrom = null;
  const exists = from === 'register' || (from && checkoutsOf(s.layout).some(f => f.id === from));
  const holder = exists ? (from === 'register' ? registerWorker(s) : laneCashier(s, from)) : null;
  if (holder && holder.coveringFor === worker.id && holder.status === 'idle' && holder.task == null && !isPossessed(s, holder)) {
    holder.station = null; holder.coveringFor = null; walkTo(s, holder, spotFor(s, holder), events);
  }
  if (exists && !(from === 'register' ? registerWorker(s) : laneCashier(s, from))) worker.station = from;
  walkTo(s, worker, spotFor(s, worker), events);
  events.push({ type: 'breakOver', worker, station: worker.station });
}
// Auto breaks (on unless turned off): one helper at a time, once a day, when they are getting tired
// and are not in the middle of a job.
function autoBreak(s, events) {
  if (s.closed || !s.rest?.autoBreaks || s.staff.some(onBreak)) return;
  const w = s.staff.find(w => w.status === 'idle' && w.task == null && !w.dismissPending && !isPossessed(s, w) && (w.breaksToday ?? 0) === 0 && w.energy < AUTO_BREAK_AT
    && !(w.station && w.station !== 'register' && (s.lanes?.[w.station]?.serving || s.lanes?.[w.station]?.calling)));
  if (w) beginBreak(s, w, events, true);
}
export function setAutoBreaks(s, on) { s.rest.autoBreaks = !!on; return ok([{ type: 'restSettings', rest: { ...s.rest } }]); }
export function setAutoDaysOff(s, on) { s.rest.autoDaysOff = !!on; return ok([{ type: 'restSettings', rest: { ...s.rest } }]); }

// Who works on a day if this helper has it off. Explains a schedule gap before it happens.
export function dayOffCover(s, id, day) {
  const w = teamOf(s).find(x => x.id === id);
  if (!w) return { by: [], text: '' };
  const by = teamOf(s).filter(o => o.id !== id && o.role === w.role && o.dayOff !== day).map(o => o.name);
  const job = w.role === 'cashier' ? 'serve customers' : 'fill shelves';
  return { by, text: by.length ? by.join(' and ') + (by.length > 1 ? ' will ' : ' will ') + job + ' that day.'
    : 'Nobody else can ' + job + ' that day. You can ' + (w.role === 'cashier' ? 'serve customers yourself' : 'fetch boxes yourself') + ', hire another ' + (w.role === 'cashier' ? 'cashier' : 'stock clerk') + ', or let things go a bit slower.' };
}
// Plan a day off (tomorrow by default, up to a week ahead). One planned day off per helper at a time.
export function scheduleDayOff(s, id, day = firstPlannableDay(s)) {
  const w = teamOf(s).find(x => x.id === id);
  if (!w) return no('That worker has gone home.');
  const first = firstPlannableDay(s);
  if (!Number.isInteger(day) || day < first) return no('Days off are planned from tomorrow on.');
  if (day > first + PLAN_AHEAD - 1) return no('Plan days off up to a week ahead.');
  if (w.dayOff === day) return no(w.name + ' already has Day ' + day + ' off.');
  const others = teamOf(s).filter(o => o.id !== id && o.dayOff === day).map(o => o.name);
  w.dayOff = day;
  const cover = dayOffCover(s, id, day);
  return ok([{ type: 'dayOffPlanned', worker: w, day, cover: cover.by, advice: cover.text, alsoOff: others }]);
}
export function cancelDayOff(s, id) {
  const w = teamOf(s).find(x => x.id === id);
  if (!w) return no('That worker has gone home.');
  if (w.dayOff == null) return no(w.name + ' has no day off planned.');
  if (s.away.includes(w)) return no(w.name + ' is already having today off.');
  const day = w.dayOff; w.dayOff = null;
  return ok([{ type: 'dayOffCancelled', worker: w, day }]);
}
