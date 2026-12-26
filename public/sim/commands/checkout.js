// The register and extra checkouts: the checkout math, booking a sale, and lanes.
import { PRODUCTS, money } from '../catalog.js';
import { reactionTo, takeFromPool } from '../economy.js';
import { DOOR, checkoutsOf, laneSpots } from '../layout.js';
import { gridFor, routeTo } from '../nav.js';
import { nextRandom } from '../rng.js';
import { TRAITS, finishTask, isPossessed, laneCashier, serveSpeedOf, taskById, workerById } from '../staff.js';
import { basketTotal, itemPrice, isHelpable, owns, shopperById, slotById } from '../state.js';
import { AUTO_SERVE_TIME, HELPER_NAME, no, ok } from './shared.js';
import { recordVisit, routeQueue } from './shoppers.js';
import { sendHome } from './workers.js';

// Opens the register for the first shopper in line. Reopening after Back keeps the
// same payment, so a child cannot reroll an awkward cash amount.
export function openCheckout(s, { payment } = {}) {
  const me = workerById(s, s.possessed);
  if (me && me.role !== 'cashier') return no('Only a cashier can work the register. Return to manager view to serve.');
  if (s.checkout?.open) return no('The register is already open.');
  if (s.register.serving) return no((workerById(s, s.register.serving.worker)?.name ?? HELPER_NAME) + ' is already serving ' + (shopperById(s, s.register.serving.shopper)?.name ?? 'someone') + '. One at a time!');
  const sh = shopperById(s, s.queue[0]);
  if (!sh) return no(s.shoppers.some(isHelpable) ? 'Nobody is ready to pay yet. Help a shopper finish their list!' : 'There is no customer to serve.');
  const total = basketTotal(s, sh);
  if (s.checkout?.shopper === sh.id && s.checkout.total === total) {
    s.checkout.open = true; sh.state = 'paying';
    return ok([{ type: 'checkoutOpened', checkout: s.checkout }]);
  }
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
  s.stock.empty.push(...sh.basket); s.stock.sold += sh.basket.length;
  for (const id of sh.basket) {
    const p = slotById(s, id).product, k = PRODUCTS[p].id;
    t.units[k] = (t.units[k] ?? 0) + 1;
    t.cogs += takeFromPool(s, p, 1);
    if (s.assisted.some(a => a.shopper === sh.id && a.slotId === id)) t.helped++;
    if (reactionTo(s, p, itemPrice(s, sh, id)) === 'bargain') t.bargains++;
  }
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
  recordVisit(s, sh, true, events);
  return ok(events);
}


// ---- Extra checkouts ----
// Each extra checkout has its own cashier, who serves on their own. They call the next person in
// the shared line (never the one standing at the main counter, who belongs to the main register).
const laneOf = (s, id) => (s.lanes[id] ??= { serving: null, calling: null });
export function stepLanes(s, dt, events) {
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
        const total = basketTotal(s, sh), duration = AUTO_SERVE_TIME / serveSpeedOf(s, cashier);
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
export function releaseLane(s, id, events) {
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
