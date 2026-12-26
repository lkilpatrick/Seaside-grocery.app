// Shoppers: who walks in, what they want, the line, and the player handing them things.
import { BASKET_LIMIT, NAMES, PRODUCTS, TUTORIAL_ORDERS } from '../catalog.js';
import { priceOf, reactionTo } from '../economy.js';
import { DOOR, HELP_SPOT, QUEUE_SPOTS, shelfPorts } from '../layout.js';
import { gridFor, routeTo } from '../nav.js';
import { REP_START, extraItems, visitOf } from '../reputation.js';
import { nextRandom, pickRandom } from '../rng.js';
import { activeShoppers, dayGoal, isHelpable, owns, patienceFor, shopperById, shopperCap, slotById, slotsFor, takenSlots, unlockedProducts } from '../state.js';
import { OUT_WAIT, OUT_WAIT_INCOMING, emptySet, fixtureForProduct, fixturesForProduct, isStocked, stockOf } from '../stock.js';
import { BROWSE_TIME, FOLLOW_UP_WAIT, HELP_WAIT, TUTORIAL_HELP_WAIT, no, ok } from './shared.js';

// The clock advances in 0.1 s steps. Use the same boundary when undoing a pick.
const canWaitForHelp = sh => sh.tutorial && sh.helpWait + 1e-9 < sh.helpUntil;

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

// Day 1's first two shoppers wait just inside. Only the first needs the longer lesson.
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
    shopper.helpUntil = s.orderCount === 1 ? TUTORIAL_HELP_WAIT : HELP_WAIT;
    const r = routeTo(gridFor(s.layout), w, HELP_SPOT);
    if (!r.ok) events.push({ type: 'noRoute', walker: w.id, reason: r.reason });
  }
  return ok(events);
}

// A sale or a shopper leaving empty-handed can be the last visit of the day.
export function recordVisit(s, sh, paid, events) {
  s.today.visits.push(visitOf(sh, paid));
  const goal = dayGoal(s), closingTime = s.today.sales < goal;
  if (!s.dayDone && (!closingTime || s.today.visits.length >= 2 * goal)) {
    s.dayDone = true;
    events.push({ type: 'dayComplete', closingTime });
  }
}

function enqueue(s, sh, events) {
  sh.state = 'queued'; sh.target = null; sh.browse = 0;
  if (!s.queue.includes(sh.id)) s.queue.push(sh.id);
  events.push({ type: 'orderReady', shopper: sh });
  routeQueue(s);
}
// Everyone in line walks to their place: the first person stands at the counter.
export function routeQueue(s) {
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
  if (reactionTo(s, slot.product) === 'tooPricey') return no(p.name + ' is too pricey for ' + sh.name + '. Try lowering the price.');
  sh.todo.splice(sh.todo.indexOf(slot.product), 1);
  if (sh.target?.product === slot.product) { sh.target = null; sh.browse = 0; }
  sh.basket.push(slotId); (sh.prices ??= {})[slotId] = priceOf(s, slot.product);
  s.assisted.push({ shopper: sh.id, slotId, product: slot.product });
  // Count only time spent at the help spot. A late handoff or Undo must never
  // restart the wait or send someone who already left back to the entrance.
  if (sh.state === 'waiting-help' && sh.todo.length) {
    sh.helpUntil = Math.min(sh.helpUntil, sh.helpWait + FOLLOW_UP_WAIT);
  }
  const events = [{ type: 'collected', slotId, product: slot.product, shopper: sh }];
  reactToPrice(s, sh, slot.product, events);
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
  // Back preserves a receipt only while its basket is unchanged. Once a pick
  // is undone, another shopper may be first or the next pick may cost more.
  if (s.checkout?.shopper === sh.id) s.checkout = null;
  sh.basket.splice(sh.basket.indexOf(last.slotId), 1);
  sh.todo.push(last.product); sh.todo.sort((a, b) => a - b);
  if (sh.state === 'queued') {
    s.queue = s.queue.filter(id => id !== sh.id); sh.queueSpot = undefined; sh.atCounter = false;
    sh.state = canWaitForHelp(sh) ? 'waiting-help' : 'shopping';
    const w = s.walkers.find(x => x.id === sh.walker);
    if (w && sh.state === 'waiting-help') routeTo(gridFor(s.layout), w, HELP_SPOT); else if (w) w.route = [];
    routeQueue(s);
  }
  return ok([{ type: 'returned', slotId: last.slotId, product: last.product, shopper: sh }]);
}


function freeSlotFor(s, product, taken) {
  const empty = emptySet(s);
  for (const slot of slotsFor(s).values()) if (slot.product === product && !taken.has(slot.id) && !empty.has(slot.id)) return slot;
  return null;
}
export function nearestPort(s, product, from, fixture = null) {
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

// A reaction is shared across identical units, but a refusal must apply to
// every unit, even when the price changed on the walk to the shelf.
function reactToPrice(s, sh, product, events) {
  const feel = reactionTo(s, product);
  const seen = sh.priceReactions ??= {};
  if (seen[product] !== feel) {
    const first = !seen[product];
    seen[product] = feel;
    (sh.feels ??= []).push(feel);
    events.push({ type: 'priceReaction', shopper: sh, product, feel });
    if (first && feel === 'bargain') sh.patience = Math.min(sh.maxPatience, sh.patience + 5);
    if (first && feel === 'pricey') sh.patience = Math.max(1, sh.patience - 5);
  }
  return feel;
}

// One shopper's next move. Called every simulation step.
export function stepShopper(s, sh, dt, grid, events) {
  const w = s.walkers.find(x => x.id === sh.walker);
  if (!w) return;
  const arrived = !w.route.length;
  if (sh.state === 'waiting-help') {
    if (arrived) sh.helpWait += dt;
    if (!canWaitForHelp(sh)) { sh.state = 'shopping'; events.push({ type: 'shopperState', shopper: sh, state: 'shopping', note: 'selfService' }); }
    return;
  }
  if (sh.state === 'entering') { sh.state = 'shopping'; events.push({ type: 'shopperState', shopper: sh, state: 'shopping' }); }
  if (sh.state === 'shopping') {
    if (!sh.target) {
      if (!sh.todo.length) {
        if (sh.basket.length) enqueue(s, sh, events);
        else {
          sh.state = 'leaving'; w.state = 'leave'; routeTo(grid, w, DOOR); events.push({ type: 'leftEmpty', shopper: sh });
          recordVisit(s, sh, false, events);
        }
        return;
      }
      const product = sh.todo[0], slot = freeSlotFor(s, product, takenSlots(s)), port = nearestPort(s, product, w);
      if (!port) { skip(sh, product, 'unavailable', events); return; }
      if (reactToPrice(s, sh, product, events) === 'tooPricey') { skip(sh, product, 'tooPricey', events); return; }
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
        if (reactToPrice(s, sh, product, events) === 'tooPricey') {
          sh.browse = 0;
          skip(sh, product, 'tooPricey', events);
          return;
        }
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
