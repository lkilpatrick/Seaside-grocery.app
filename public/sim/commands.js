// Every change to the shop goes through a command. A command either succeeds
// and returns { ok: true, events }, or is rejected with { ok: false, reason }
// and leaves the state exactly as it was.
import { PRODUCTS, UPGRADES, NAMES, TUTORIAL_ORDERS, BASKET_LIMIT, money } from './catalog.js';
import { nextRandom, pickRandom } from './rng.js';
import { DOOR, HELP_SPOT, QUEUE_SPOTS, shelfPorts } from './layout.js';
import { gridFor, routeTo, stepWalker, toCell, cellCenter, walkable, COLS, ROWS } from './nav.js';
import {
  ROLES, TRAITS, STAFF_LIMIT, CASHIER_SPOT, IDLE_SPOTS, CHEER_TIME, CHEER_COOLDOWN, walkSpeedOf, serveSpeedOf, workerById,
  registerWorker, isPossessed, POSSESS_BOOST, addTask, nextTaskFor, claimTask, startTask, releaseTask, finishTask, taskById, pruneTasks, candidatesFor,
} from './staff.js';
import {
  dayGoal, owns, unlockedProducts, patienceFor, slotById, slotsFor, stars,
  shopperById, takenSlots, activeShoppers, shopperCap, spawnGap, isHelpable, addStaffToFloor,
} from './state.js';

const ok = (events = []) => ({ ok: true, events });
const no = reason => ({ ok: false, reason, events: [] });
export const BROWSE_TIME = 1.2;
export const HELP_WAIT = 20;
// The starter helper is slower than a quick manager, so doing the math yourself is worth it.
export const AUTO_SERVE_TIME = 6;
export const HELPER_NAME = 'Pip';

function makeOrder(s) {
  const index = s.orderCount;
  if (s.day === 1 && index < TUTORIAL_ORDERS.length) return { ...TUTORIAL_ORDERS[index], items: [...TUTORIAL_ORDERS[index].items], tutorial: true };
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
    const r = routeTo(gridFor(s.owned), w, HELP_SPOT);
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
  const grid = gridFor(s.owned);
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
  if (!slot) return no('That shelf is empty.');
  if (takenSlots(s).has(slotId)) return no('Someone already has that one. Try the next one along.');
  const helpable = s.shoppers.filter(isHelpable);
  if (!helpable.length) return no(s.shoppers.length ? 'Everyone has what they need. Serve the line at the register!' : 'Your next customer is on the way!');
  const p = PRODUCTS[slot.product];
  const sh = helpable.find(x => x.todo.includes(slot.product));
  if (!sh) return no((helpable.length === 1 ? helpable[0].name : 'This customer') + ' does not need more ' + p.name + '.');
  if (sh.basket.length >= BASKET_LIMIT) return no('That basket is full.');
  sh.todo.splice(sh.todo.indexOf(slot.product), 1);
  if (sh.target?.product === slot.product) { sh.target = null; sh.browse = 0; }
  sh.basket.push(slotId);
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
    sh.state = sh.tutorial && sh.helpWait < HELP_WAIT ? 'waiting-help' : 'shopping';
    const w = s.walkers.find(x => x.id === sh.walker);
    if (w && sh.state === 'waiting-help') routeTo(gridFor(s.owned), w, HELP_SPOT); else if (w) w.route = [];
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
  const total = sh.basket.reduce((sum, id) => sum + PRODUCTS[slotById(s, id).product].price, 0);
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
export function finalizeSale(s) {
  const auto = !s.checkout && !!s.register.serving;
  const c = s.checkout ?? s.register.serving, sh = c && shopperById(s, c.shopper);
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
  s.register.serving = null;
  if (auto) {
    finishTask(s, taskById(s, c.task));
    if (worker) { worker.status = 'idle'; if (worker.dismissPending) sendHome(s, worker); }
  }
  // The shopper takes their shopping home; the shelves are topped up (real stock comes in #10).
  sh.basket = []; sh.state = 'leaving'; sh.atCounter = false;
  s.checkout = null;
  s.queue = s.queue.filter(id => id !== sh.id);
  s.assisted = s.assisted.filter(a => a.shopper !== sh.id);
  const w = s.walkers.find(x => x.id === sh.walker);
  if (w) { w.state = 'leave'; routeTo(gridFor(s.owned), w, DOOR); }
  routeQueue(s);
  // On Day 1 the tutorial shoppers come one at a time: the next walks in straight away.
  if (sh.tutorial) s.nextSpawnAt = s.time;
  const events = [sale];
  if (t.sales >= dayGoal(s)) { s.dayDone = true; events.push({ type: 'dayComplete' }); }
  return ok(events);
}

function freeSlotFor(s, product, taken) {
  for (const slot of slotsFor(s).values()) if (slot.product === product && !taken.has(slot.id)) return slot;
  return null;
}
function nearestPort(s, product, from) {
  let best = null, bestD = Infinity;
  for (const p of shelfPorts(s.owned)) if (p.product === product) { const d = Math.hypot(p.x - from.x, p.z - from.z); if (d < bestD - 1e-9) { best = p; bestD = d; } }
  return best;
}
function skip(sh, product, reason, events) {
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
    if (sh.helpWait >= HELP_WAIT) { sh.state = 'shopping'; events.push({ type: 'shopperState', shopper: sh, state: 'shopping', note: 'selfService' }); }
    return;
  }
  if (sh.state === 'entering') { sh.state = 'shopping'; events.push({ type: 'shopperState', shopper: sh, state: 'shopping' }); }
  if (sh.state === 'shopping') {
    if (!sh.target) {
      if (!sh.todo.length) {
        if (sh.basket.length) enqueue(s, sh, events);
        else { sh.state = 'leaving'; w.state = 'leave'; routeTo(grid, w, DOOR); events.push({ type: 'leftEmpty', shopper: sh }); }
        return;
      }
      const product = sh.todo[0], slot = freeSlotFor(s, product, takenSlots(s)), port = nearestPort(s, product, w);
      if (!slot || !port) { skip(sh, product, 'unavailable', events); return; }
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
        sh.basket.push(slotId); sh.todo.splice(sh.todo.indexOf(product), 1);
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
  s.time += dt;
  // The possessed worker goes wherever the player walks them; everyone else steps around them.
  const me = workerById(s, s.possessed), mine = me && s.walkers.find(w => w.id === me.walker);
  if (mine && possessed) { mine.x = possessed.x; mine.z = possessed.z; mine.heading = possessed.heading ?? mine.heading; mine.route = []; }
  const events = [];
  const grid = gridFor(s.owned), everyone = [...s.walkers, ...people];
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
  for (const worker of s.staff) stepWorker(s, worker, dt, events);
  if (reg.serving) {
    reg.serving.remaining = Math.max(0, reg.serving.remaining - dt);
    if (reg.serving.remaining === 0) events.push(...finalizeSale(s).events);
  }
  pruneTasks(s);
  // Waiting in line uses up patience (paused while their checkout is open).
  for (const id of s.queue) {
    const sh = shopperById(s, id);
    if (sh.state !== 'queued' || sh.patience <= 0) continue;
    sh.patience = Math.max(0, sh.patience - dt);
    if (sh.patience === 0) events.push({ type: 'patienceOut', shopper: sh });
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
    best: s.today.best, auto: s.today.auto, stars: stars(s), cashAfter: s.cash + tips,
  };
  s.cash += tips; s.tipJar = 0; s.closed = true; s.day++;
  s.banked = s.cash;
  return ok([{ type: 'dayClosed', summary }]);
}

export function startDay(s) {
  if (!s.closed) return no('Close the shop first.');
  s.closed = false; s.dayDone = false; s.checkout = null; s.walkers = []; s.possessed = null; s.shoppers = []; s.queue = []; s.assisted = [];
  s.register.serving = null;
  s.today = { sales: 0, earn: 0, tips: 0, firstTry: 0, best: 0, streak: 0, auto: 0, autoGood: 0 };
  // Everyone on the staff starts the new day at their station; jobs from yesterday are gone.
  const roster = s.staff.filter(w => w.status !== 'leaving');
  s.staff = []; s.tasks = [];
  for (const r of roster) addStaffToFloor(s, r);
  s.banked = s.cash;
  s.candidates = candidatesFor(s.seed, s.day, s.staff.map(w => w.name));
  s.orderCount = Math.max(s.orderCount, TUTORIAL_ORDERS.length);
  s.spawnedToday = 0; s.nextSpawnAt = s.time;
  return ok([{ type: 'dayStarted', day: s.day, goal: dayGoal(s) }]);
}

export function buyUpgrade(s, id) {
  const u = UPGRADES.find(x => x.id === id);
  if (!u) return no('Unknown upgrade.');
  if (owns(s, id)) return no('You already own the ' + u.name + '.');
  if (s.cash < u.cost) return no('Not enough store money yet.');
  s.cash -= u.cost; s.banked -= u.cost; s.owned.push(id);
  return ok([{ type: 'upgradeBought', id }]);
}

// ---- Staff commands (issue #8) ----
function spotFor(s, worker) {
  if (worker.station === 'register') return CASHIER_SPOT;
  const idle = s.staff.filter(w => w.station !== 'register' && w.status !== 'leaving');
  return IDLE_SPOTS[Math.max(0, idle.indexOf(worker)) % IDLE_SPOTS.length];
}
function walkTo(s, worker, spot, events) {
  const w = s.walkers.find(x => x.id === worker.walker);
  const r = routeTo(gridFor(s.owned), w, spot);
  if (!r.ok) events.push({ type: 'staffAlert', worker, reason: worker.name + " can't find a way there. Try a different spot." });
  return r.ok;
}
// Stops whatever the worker is doing. A customer being served goes back to the front of the line.
function interrupt(s, worker, events) {
  const reg = s.register;
  if (reg.serving?.worker === worker.id) {
    const sh = shopperById(s, reg.serving.shopper);
    if (sh) sh.state = 'queued';
    reg.serving = null;
    events.push({ type: 'serviceInterrupted', worker, shopper: sh });
  }
  const task = taskById(s, worker.task);
  if (task) releaseTask(s, task);
  worker.task = null;
  if (worker.status === 'working') worker.status = 'idle';
}
function sendHome(s, worker) {
  worker.status = 'leaving'; worker.station = null; worker.dismissPending = false;
  const w = s.walkers.find(x => x.id === worker.walker);
  if (w) { w.state = 'leave'; routeTo(gridFor(s.owned), w, DOOR); }
}
// One worker's step: walk, arrive, and (for a cashier at the register) claim and start serving jobs.
function stepWorker(s, worker, dt, events) {
  const w = s.walkers.find(x => x.id === worker.walker);
  if (!w || worker.status === 'leaving' || isPossessed(s, worker)) return;
  w.speed = walkSpeedOf(s, worker);
  const arrived = !w.route.length;
  if (worker.status === 'arriving' && arrived) { worker.status = 'idle'; events.push({ type: 'staffArrived', worker }); }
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
  const total = pending ? pending.total : head.basket.reduce((sum, id) => sum + PRODUCTS[slotById(s, id).product].price, 0);
  const duration = AUTO_SERVE_TIME / serveSpeedOf(s, worker);
  reg.serving = { txId: pending ? pending.txId : 'tx' + s.nextTx++, shopper: head.id, total, remaining: duration, duration, worker: worker.id, task: task.id };
  s.checkout = null;
  startTask(task);
  worker.status = 'working'; head.state = 'paying';
  events.push({ type: 'autoServeStarted', shopper: head, serving: reg.serving, worker });
}

// Hire someone from today's candidates. They walk in from the door to their station.
export function hire(s, candidateId) {
  const c = s.candidates.find(x => x.id === candidateId);
  if (!c) return no('That person already found a job.');
  if (s.staff.filter(w => w.status !== 'leaving').length >= STAFF_LIMIT) return no('Your shop has room for ' + STAFF_LIMIT + ' staff.');
  const w = { id: s.nextWalker++, role: 'staff', state: 'walk', x: DOOR.x, z: DOOR.z, heading: 0, route: [], speed: 1 };
  s.walkers.push(w);
  const worker = { id: 's' + s.nextStaffId++, name: c.name, role: c.role, trait: c.trait, station: c.role === 'cashier' && !registerWorker(s) ? 'register' : null, starter: false, look: c.look, walker: w.id, status: 'arriving', task: null, cheerUntil: -1, cheerReadyAt: 0 };
  s.staff.push(worker);
  s.candidates = s.candidates.filter(x => x !== c);
  const events = [{ type: 'staffHired', worker }];
  walkTo(s, worker, spotFor(s, worker), events);
  return ok(events);
}

// Put a worker on the register (cashiers only) or take them off it.
export function assignStation(s, id, station) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (station !== null && station !== 'register') return no('Unknown station.');
  if (station === worker.station) return no(worker.name + (station ? ' is already on the register.' : ' is already free.'));
  if (station === 'register') {
    if (worker.role !== 'cashier') return no('Only a cashier can work the register.');
    const other = registerWorker(s);
    if (other && other !== worker) return no(other.name + ' is already on the register.');
  }
  const events = [];
  interrupt(s, worker, events);
  worker.station = station;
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
  const grid = gridFor(s.owned), w = s.walkers.find(v => v.id === worker.walker);
  const nearRegister = Math.hypot(x - CASHIER_SPOT.x, z - CASHIER_SPOT.z) < 1.6;
  let spot = null, station = null;
  if (nearRegister && worker.role === 'cashier' && (!registerWorker(s) || registerWorker(s) === worker)) { spot = CASHIER_SPOT; station = 'register'; }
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
    const spot = nearestOpen(gridFor(s.owned), x, z);
    if (spot) { w.x = spot.x; w.z = spot.z; }
    if (Number.isFinite(heading)) w.heading = heading;
  }
  endPossession(s, worker, events, 'returned');
  if (w && worker.station === 'register' && Math.hypot(w.x - CASHIER_SPOT.x, w.z - CASHIER_SPOT.z) > 0.05) walkTo(s, worker, CASHIER_SPOT, events);
  return ok(events);
}
