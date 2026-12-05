import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import { createState, commands as C, progressOf } from '../public/sim/index.js';
import { CASHIER_SPOT } from '../public/sim/staff.js';
import { gridFor, toCell, walkable } from '../public/sim/nav.js';

const run = (s, seconds, opts = {}, step = 0.1) => { const ev = []; for (let t = 0; t < seconds - 1e-9; t += step) ev.push(...C.tick(s, step, opts).events); return ev; };
const day2 = (seed, extra = {}) => createState({ seed, progress: { day: 2, cash: 10000, owned: [], ...extra } });
const walkerOf = (s, worker) => s.walkers.find(w => w.id === worker.walker);
const untilServing = s => { for (let t = 0; t < 200 && !s.register.serving; t += 0.1) C.tick(s, 0.1); return s.register.serving; };
const hireRole = (s, role) => { const c = s.candidates.find(x => x.role === role) ?? Object.assign(s.candidates[0], { role }); return hired(s, c.id).events[0].worker; };

test('taking control mid-sale safely cancels the job: the customer goes back to the front, nobody is charged', () => {
  const s = day2(11);
  C.setAutoServe(s, true);
  const sv = untilServing(s), pip = s.staff[0], cash = s.cash, sales = s.served;
  const r = C.possess(s, pip.id);
  assert.ok(r.ok);
  assert.deepEqual(r.events.map(e => e.type), ['serviceInterrupted', 'possessed']);
  assert.equal(s.possessed, pip.id);
  assert.equal(s.register.serving, null);
  assert.equal(s.queue[0], sv.shopper);
  assert.equal(s.shoppers.find(x => x.id === sv.shopper).state, 'queued');
  assert.equal(s.tasks.find(t => t.target === sv.shopper && t.state !== 'cancelled' && t.state !== 'completed')?.claimedBy ?? null, null);
  // While possessed, Pip never serves on his own, even with auto serve on.
  const at = { x: CASHIER_SPOT.x, z: CASHIER_SPOT.z, heading: Math.PI };
  run(s, 20, { possessed: at });
  assert.equal(s.register.serving, null);
  assert.equal(s.cash, cash);
  assert.equal(s.served, sales);
  // The possessed cashier serves by hand: one sale for that customer, booked once.
  assert.ok(C.openCheckout(s, { payment: 'card' }).ok);
  assert.equal(s.checkout.shopper, sv.shopper);
  assert.match(C.possess(s, pip.id).reason, /Finish the checkout/);
  assert.match(C.release(s, at).reason, /Finish the checkout/);
  const sale = C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2)).events.find(e => e.type === 'sale');
  assert.equal(sale.shopper.id, sv.shopper);
  assert.equal(s.served, sales + 1);
});

test('returning puts the worker at their exact final spot, and a register cashier walks back and resumes', () => {
  const s = day2(12);
  const pip = s.staff[0];
  assert.ok(C.possess(s, pip.id).ok);
  const spot = { x: 0, z: -5.75, heading: 1.2 };
  const grid = gridFor(s.owned), c = toCell(spot.x, spot.z);
  assert.ok(walkable(grid, c.c, c.r), 'test spot is open floor');
  run(s, 1, { possessed: spot });
  const r = C.release(s, spot);
  assert.ok(r.ok);
  assert.equal(r.events[0].type, 'possessionEnded');
  assert.equal(s.possessed, null);
  const w = walkerOf(s, pip);
  assert.equal(w.x, 0); assert.equal(w.z, -5.75); assert.equal(w.heading, 1.2);
  assert.ok(w.route.length > 0, 'walking back to the register');
  assert.equal(pip.station, 'register', 'still the register cashier');
  C.setAutoServe(s, true);
  const sale = run(s, 120).find(e => e.type === 'sale');
  assert.ok(sale && sale.auto && sale.worker === 'Pip', 'Pip resumes auto serving');
});

test('returning inside a shelf nudges the worker onto open floor (never respawned at the door)', () => {
  const s = day2(13);
  const pip = s.staff[0];
  C.possess(s, pip.id);
  const grid = gridFor(s.owned);
  let inside = null;
  for (let x = -7; x < 7 && !inside; x += 0.25) for (let z = -6; z < 6; z += 0.25) { const c = toCell(x, z); if (!walkable(grid, c.c, c.r)) { inside = { x, z }; break; } }
  C.release(s, inside);
  const w = walkerOf(s, pip), c = toCell(w.x, w.z);
  assert.ok(walkable(grid, c.c, c.r));
  assert.ok(Math.hypot(w.x - inside.x, w.z - inside.z) < 1.5, 'close to where they were left');
});

test('a possessed stock clerk cannot run the register, and only one worker is possessed at a time', () => {
  const s = day2(14);
  const clerk = hireRole(s, 'clerk');
  C.setAutoServe(s, false);
  for (let t = 0; t < 200 && !s.shoppers.find(x => x.id === s.queue[0])?.atCounter; t += 0.1) C.tick(s, 0.1);
  assert.ok(C.possess(s, clerk.id).ok);
  assert.match(C.openCheckout(s).reason, /Only a cashier/);
  const r = C.possess(s, 's0');
  assert.deepEqual(r.events.map(e => e.type), ['possessionEnded', 'possessed']);
  assert.equal(r.events[0].worker, clerk);
  assert.equal(s.possessed, 's0');
  assert.match(C.possess(s, 's0').reason, /already Pip/);
  assert.ok(C.openCheckout(s, { payment: 'card' }).ok, 'a possessed cashier can serve');
});

test('the rest of the shop keeps going during possession', () => {
  const s = day2(15);
  run(s, 3);
  const pip = s.staff[0];
  C.possess(s, pip.id);
  const before = new Map(s.walkers.map(w => [w.id, { x: w.x, z: w.z }]));
  const ev = run(s, 15, { possessed: { x: CASHIER_SPOT.x, z: CASHIER_SPOT.z } });
  const others = s.walkers.filter(w => w.id !== pip.walker && before.has(w.id));
  assert.ok(others.some(w => Math.hypot(w.x - before.get(w.id).x, w.z - before.get(w.id).z) > 0.5), 'shoppers keep moving');
  assert.ok(ev.some(e => e.type === 'picked' || e.type === 'shopperArrived' || e.type === 'joinedQueue') || s.shoppers.some(sh => sh.basket.length), 'shopping continues');
});

test('saying goodbye to the possessed worker ends possession; a new day and saves never keep it', () => {
  const s = day2(16);
  const kai = hireRole(s, 'cashier');
  run(s, 1);
  C.possess(s, kai.id);
  const r = C.dismiss(s, kai.id);
  assert.equal(r.events[0].type, 'possessionEnded');
  assert.equal(r.events[0].reason, 'dismissed');
  assert.equal(s.possessed, null);
  C.possess(s, 's0');
  assert.equal(progressOf(s).possessed, undefined, 'possession is a view, not saved');
  const again = createState({ seed: 1, progress: JSON.parse(JSON.stringify(progressOf(s))) });
  assert.equal(again.possessed, null);
  assert.equal(walkerOf(again, again.staff[0]) && again.staff[0].status !== 'leaving', true);
});

test('switching control ten times leaves the shop consistent', () => {
  const s = day2(17);
  const kai = hireRole(s, 'cashier');
  C.setAutoServe(s, true);
  run(s, 20);
  const walkers = s.walkers.filter(w => w.role === 'staff').length;
  for (let i = 0; i < 10; i++) {
    const id = i % 2 ? kai.id : 's0';
    assert.ok(C.possess(s, id).ok);
    run(s, 0.5, { possessed: walkerOf(s, s.staff.find(w => w.id === id)) });
    assert.ok(C.release(s, walkerOf(s, s.staff.find(w => w.id === id))).ok);
    run(s, 0.5);
  }
  assert.equal(s.possessed, null);
  assert.equal(s.walkers.filter(w => w.role === 'staff').length, walkers, 'no extra avatars');
  assert.ok(s.tasks.filter(t => t.state === 'in-progress' || t.state === 'claimed').length <= 1);
  const sale = run(s, 120).find(e => e.type === 'sale');
  assert.ok(sale?.auto, 'serving resumes afterwards');
});
