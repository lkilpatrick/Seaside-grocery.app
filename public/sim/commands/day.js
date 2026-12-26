// The shop day: each simulation step, closing time, the next morning, upgrades, prices
// and the helping hand.
import { PRODUCTS, TUTORIAL_ORDERS, UPGRADES, money } from '../catalog.js';
import { PRICE_STEP, RESCUE, addToPool, priceRange, reactionTo, reconcileCash, wageOf, wagesSoFar } from '../economy.js';
import { DOOR, FIXTURE_KINDS, fixedFixtures, fixtureRect } from '../layout.js';
import { gridFor, routeTo, stepWalker } from '../nav.js';
import { REP_START, dayScore, nextReputation, reviewsFor, shellsFor, suggestionsFor } from '../reputation.js';
import { DAYS_IN_A_ROW, TIRED_AT, addWarning, closeDayOff, closeWorkday, drain, onBreak, willQuit } from '../rest.js';
import { addTask, candidatesFor, finishTask, isPayday, isPossessed, pruneTasks, workerById } from '../staff.js';
import { activeShoppers, dayGoal, owns, placeRoster, shopperById, shopperCap, spawnGap, stars, teamOf } from '../state.js';
import { fixtureById, fixtures, isLow, stockOf, stockSnapshot, toStoreroom, transfer } from '../stock.js';
import { stepSupply } from '../supply.js';
import { autoBreak } from './breaks.js';
import { overlaps } from './build.js';
import { finalizeSale, stepLanes } from './checkout.js';
import { putAwayBoxes } from './restock.js';
import { isOpen, no, ok } from './shared.js';
import { newCustomer, stepShopper } from './shoppers.js';
import { endPossession, interrupt, stepWorker } from './workers.js';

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
    // Count shoppers already inside against both limits. Everyone gets to finish
    // shopping before closing, even on a day when the shelves are bare.
    if (!tutorialBusy && s.today.sales + active.length < dayGoal(s) &&
        s.today.visits.length + active.length < 2 * dayGoal(s) && active.length < shopperCap(s)) {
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
    best: t.best, auto: t.auto, autoGood: t.autoGood, stars: stars(s), supplies: t.supplies ?? 0, building: t.building ?? 0,
    upgrades: t.upgrades ?? 0, cogs: t.cogs, wages: paid, wagesOwed: owed, wagesDue: s.wagesDue, gross,
    startCash: s.dayStartCash, payslips, payday, owedLater,
  };
  // Operating profit counts today's wages, whether or not they could all be paid yet.
  summary.todayWages = todayWages;
  summary.operating = gross + tips - todayWages;
  reconcileCash(s, summary);
  // Reputation: today's score from what really happened, then a gentle step towards it.
  const firstRate = t.sales ? (t.firstTry + (t.autoGood || 0)) / t.sales : 1;
  const { score, part } = dayScore(t.visits, Math.min(1, firstRate));
  const repBefore = s.reputation ?? REP_START;
  s.reputation = t.visits.length ? nextReputation(repBefore, score) : repBefore;
  Object.assign(summary, { repBefore, repAfter: s.reputation, shellsBefore: shellsFor(repBefore), shellsAfter: shellsFor(s.reputation), score, part,
    visits: t.visits.length, reviews: reviewsFor(t.visits, s.owned), advice: suggestionsFor(part, t) });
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
    const line = teamOf(s).filter(w => w.dayOff == null && w.daysWorked > 0)
      .sort((a, b) => b.daysWorked - a.daysWorked || a.mood - b.mood || String(a.id).localeCompare(String(b.id)));
    // Stagger days off when several people started together. If we wait
    // another day, the last person in line may have to work a seventh day.
    const tired = line[0];
    if (tired && (tired.daysWorked >= DAYS_IN_A_ROW - 1 || line.some((w, i) => w.daysWorked + i >= DAYS_IN_A_ROW))) {
      tired.dayOff = s.day;
      summary.autoDayOff = { id: tired.id, name: tired.name, day: s.day };
    }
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
  placeRoster(s, roster);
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
