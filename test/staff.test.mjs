import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import { createState, commands as C, progressOf, allSlots, takenSlots } from '../public/sim/index.js';
import { addTask, nextTaskFor, claimTask, releaseTask, finishTask, CASHIER_SPOT, STAFF_LIMIT, registerWorker } from '../public/sim/staff.js';

const run = (s, seconds, step = 0.1) => { const ev = []; for (let t = 0; t < seconds - 1e-9; t += step) ev.push(...C.tick(s, step).events); return ev; };
const day2 = (seed, extra = {}) => createState({ seed, progress: { day: 2, cash: 10000, owned: [], ...extra } });
const walkerOf = (s, worker) => s.walkers.find(w => w.id === worker.walker);
const atRegister = (s, worker) => { const w = walkerOf(s, worker); return Math.hypot(w.x - CASHIER_SPOT.x, w.z - CASHIER_SPOT.z) < 0.05; };
const cashierCandidate = s => s.candidates.find(c => c.role === 'cashier') ?? (s.candidates[0].role = 'cashier', s.candidates[0]);

test('a new shop starts with Pip, the free starter cashier, at the register', () => {
  const s = createState({ seed: 1 });
  assert.equal(s.staff.length, 1);
  const pip = s.staff[0];
  assert.deepEqual([pip.name, pip.role, pip.station, pip.starter], ['Pip', 'cashier', 'register', true]);
  assert.ok(atRegister(s, pip));
  assert.equal(s.candidates.length, 3);
});

test('the dispatcher picks the highest priority, then the oldest job, for the right role only', () => {
  const s = createState({ seed: 2 });
  const pip = s.staff[0];
  addTask(s, { type: 'serve', role: 'clerk', priority: 9, target: 'x' });
  const low = addTask(s, { type: 'serve', role: 'cashier', priority: 1, target: 'a' });
  const highOld = addTask(s, { type: 'serve', role: 'cashier', priority: 3, target: 'b' });
  addTask(s, { type: 'serve', role: 'cashier', priority: 3, target: 'c' });
  assert.equal(nextTaskFor(s, pip), highOld);
  assert.ok(claimTask(s, highOld, pip));
  assert.equal(claimTask(s, highOld, { id: 'other', role: 'cashier', task: null }), false, 'two workers cannot claim the same job');
  assert.equal(claimTask(s, low, pip), false, 'one job at a time');
  assert.ok(releaseTask(s, highOld));
  assert.equal(highOld.state, 'queued');
  assert.equal(pip.task, null);
  assert.equal(nextTaskFor(s, pip), highOld, 'a released job goes back in the queue');
  finishTask(s, highOld, 'cancelled');
  assert.equal(nextTaskFor(s, pip).target, 'c');
});

test('a hired cashier walks in from the door to the register and serves several shoppers by themselves', () => {
  const s = day2(3);
  C.dismiss(s, 's0');
  run(s, 15);
  assert.equal(s.staff.length, 0, 'Pip has gone home');
  const r = hired(s, cashierCandidate(s).id);
  assert.ok(r.ok);
  const kai = r.events[0].worker;
  assert.equal(kai.status, 'arriving');
  assert.equal(kai.station, 'register');
  C.setAutoServe(s, true);
  const sales = [];
  for (let t = 0; t < 300 && sales.length < 3; t += 0.1) for (const e of C.tick(s, 0.1).events) if (e.type === 'sale') sales.push(e);
  assert.ok(atRegister(s, kai));
  assert.equal(sales.length, 3);
  assert.ok(sales.every(e => e.auto && e.worker === kai.name));
});

test('only one cashier can be on the register, and the second waits free', () => {
  const s = day2(4);
  const r = hired(s, cashierCandidate(s).id);
  const kai = r.events[0].worker;
  assert.equal(kai.station, null, 'Pip already has the register');
  assert.match(C.assignStation(s, kai.id, 'register').reason, /Pip is already on the register/);
  C.assignStation(s, 's0', null);
  assert.ok(C.assignStation(s, kai.id, 'register').ok);
  assert.equal(registerWorker(s), kai);
});

test('taking a cashier off mid-sale puts the customer back in line and the job back in the queue', () => {
  const s = day2(5);
  C.setAutoServe(s, true);
  for (let t = 0; t < 200 && !s.register.serving; t += 0.1) C.tick(s, 0.1);
  const served = s.register.serving.shopper, pip = s.staff[0];
  const r = C.assignStation(s, pip.id, null);
  assert.ok(r.events.some(e => e.type === 'serviceInterrupted'));
  assert.equal(s.register.serving, null);
  assert.equal(s.shoppers.find(x => x.id === served).state, 'queued');
  const cash = s.cash;
  run(s, 10);
  assert.equal(s.cash, cash, 'nobody on the register, so nobody is charged');
  C.assignStation(s, pip.id, 'register');
  const sale = run(s, 30).find(e => e.type === 'sale');
  assert.equal(sale.shopper.id, served, 'the same customer is served once Pip is back');
});

test('saying goodbye mid-sale finishes the customer first, then the manager can serve by hand', () => {
  const s = day2(6);
  C.setAutoServe(s, true);
  for (let t = 0; t < 200 && !s.register.serving; t += 0.1) C.tick(s, 0.1);
  const r = C.dismiss(s, 's0');
  assert.equal(r.events[0].afterTask, true);
  const ev = run(s, 8);
  assert.ok(ev.some(e => e.type === 'sale' && e.worker === 'Pip'), 'the customer still gets served');
  assert.equal(s.staff[0].status, 'leaving');
  run(s, 20);
  assert.equal(s.staff.length, 0);
  for (let t = 0; t < 200 && !s.shoppers.find(x => x.id === s.queue[0])?.atCounter; t += 0.1) C.tick(s, 0.1);
  run(s, 2);
  assert.equal(s.register.serving, null, 'nobody serves automatically without a cashier');
  assert.ok(C.openCheckout(s, { payment: 'card' }).ok);
  assert.equal(C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2)).events[0].type, 'sale');
});

test('dropping a cashier by the register puts them to work; dropping elsewhere snaps to open floor', () => {
  const s = day2(7);
  const kai = hired(s, cashierCandidate(s).id).events[0].worker;
  C.assignStation(s, 's0', null);
  assert.ok(C.dropWorker(s, kai.id, 6.2, -3.1).ok);
  assert.equal(kai.station, 'register');
  assert.ok(atRegister(s, kai));
  assert.ok(C.dropWorker(s, kai.id, -5, 0).ok, 'dropped on top of a shelf');
  const w = walkerOf(s, kai);
  assert.equal(kai.station, null);
  assert.ok(Math.abs(w.x + 5) > 0.9 || Math.abs(w.z) > 1.4, 'not inside the shelf');
});

test('a missing route raises a gentle alert instead of teleporting', () => {
  const s = day2(8);
  const pip = s.staff[0], w = walkerOf(s, pip);
  w.x = -5; w.z = 0; // stuck inside a shelf
  const r = C.assignStation(s, pip.id, null);
  assert.ok(r.events.some(e => e.type === 'staffAlert'));
  assert.equal(w.x, -5, 'no teleport');
});

test('cheer gives a short boost with a cooldown', () => {
  const s = day2(9);
  assert.ok(C.cheer(s, 's0').ok);
  run(s, 1);
  assert.equal(walkerOf(s, s.staff[0]).speed, 1.5);
  assert.match(C.cheer(s, 's0').reason, /still buzzing/);
  run(s, 10);
  assert.equal(walkerOf(s, s.staff[0]).speed, 1);
  run(s, 20);
  assert.ok(C.cheer(s, 's0').ok);
});

test('hiring respects the staff limit and each candidate can only be hired once', () => {
  const s = day2(10);
  const c = s.candidates[0];
  assert.ok(hired(s, c.id).ok);
  assert.equal(hired(s, c.id).ok, false);
  for (const x of [...s.candidates]) hired(s, x.id);
  s.candidates = [{ id: 'extra', name: 'Extra', role: 'clerk', trait: 'speedy', wage: 1100, look: 1 }];
  assert.equal(s.staff.length, STAFF_LIMIT);
  assert.match(hired(s, 'extra').reason, /room for/);
});

test('names can be changed, but must contain a letter', () => {
  const s = day2(11);
  assert.ok(C.renameWorker(s, 's0', '  Captain Pip!!  ').ok);
  assert.equal(s.staff[0].name, 'Captain Pip');
  assert.equal(C.renameWorker(s, 's0', '!!!').ok, false);
});

test('staff are saved and reloaded, and the starter grant cannot be farmed by reloading', () => {
  const s = day2(12);
  const kai = hired(s, cashierCandidate(s).id).events[0].worker;
  C.renameWorker(s, kai.id, 'Mia');
  const saved = JSON.parse(JSON.stringify(progressOf(s)));
  const again = createState({ seed: 99, progress: saved });
  assert.deepEqual(again.staff.map(w => [w.name, w.role, w.trait, w.station]), s.staff.map(w => [w.name, w.role, w.trait, w.station]));
  assert.equal(again.staff.filter(w => w.starter).length, 1, 'still exactly one Pip');
  // Saying goodbye to Pip is permanent: reloading does not bring him back.
  C.dismiss(again, 's0'); run(again, 30);
  const third = createState({ seed: 3, progress: JSON.parse(JSON.stringify(progressOf(again))) });
  assert.equal(third.staff.some(w => w.starter), false);
  // An old save without staff gets Pip exactly once.
  assert.equal(createState({ seed: 4, progress: { day: 3, cash: 500, owned: [] } }).staff.length, 1);
});

test('money earned mid-day is only saved at closing time, so reloading cannot farm sales', () => {
  const s = createState({ seed: 13 });
  C.newCustomer(s);
  C.collect(s, allSlots([]).find(x => x.product === 2 && !takenSlots(s).has(x.id)).id);
  C.openCheckout(s, { payment: 'card' }); C.submitAnswer(s, '3.50');
  assert.equal(s.cash, 10350);
  assert.equal(progressOf(s).cash, 10000);
  s.dayDone = true; C.closeDay(s);
  assert.equal(progressOf(s).cash, s.cash);
  C.startDay(s);
  assert.equal(s.staff.length, 1);
  assert.ok(atRegister(s, s.staff[0]), 'Pip starts the new day at the register');
});
