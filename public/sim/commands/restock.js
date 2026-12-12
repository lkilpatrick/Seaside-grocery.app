// Stock and restocking (issue #10): clerks, the player's own box, and putting boxes away.
import { PRODUCTS } from '../catalog.js';
import { addTask, claimTask, finishTask, isPossessed, nextTaskFor, pruneTasks, releaseTask, startTask, stockSpeedOf, taskById, workerById } from '../staff.js';
import { FETCH_TIME, STOCK_TIME, STORE_REACH, STORE_SPOT, fixtureById, fixtureForProduct, fixtures, productKey, stockOf, toStoreroom, transfer } from '../stock.js';
import { isOpen, no, ok } from './shared.js';
import { nearestPort } from './shoppers.js';
import { spotFor, walkTo } from './workers.js';

// A clerk interrupted mid-job puts their box back in the storeroom; the job goes back in the queue.
export function returnBox(s, worker, task, events) {
  const f = fixtureById(s, task.target);
  if (task.qty > 0 && f) { toStoreroom(s, f.product, task.qty); events.push({ type: 'boxReturned', worker, product: f.product, qty: task.qty }); }
  task.qty = 0; task.phase = null; task.wait = 0;
  worker.carrying = null;
  releaseTask(s, task);
}
// Cancels every restock trip in progress and puts the player's box away (closing time, a new day).
export function putAwayBoxes(s) {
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
export function stepClerk(s, worker, w, arrived, dt, events) {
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
