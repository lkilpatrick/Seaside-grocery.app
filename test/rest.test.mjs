// Breaks, days off and happy helpers (issue #31, Mia's idea).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import {
  createState, commands as C, PRODUCTS, progressOf, saveProgress, loadProgress, allSlots, takenSlots, createClock, advanceClock, fixtures, stockOf,
} from '../public/sim/index.js';
import {
  BREAK_TIME, TIRED_AT, AUTO_BREAK_AT, START_MOOD, ENERGY_DRAIN, QUIT_AT, LEAVE_WARN_AT, DAYS_IN_A_ROW, restSpeed, willQuit, leaveWarnings,
} from '../public/sim/rest.js';
import { serveSpeedOf, walkSpeedOf, registerWorker } from '../public/sim/staff.js';

const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const run = (s, seconds, step = 0.1) => { const ev = []; for (let t = 0; t < seconds - 1e-9; t += step) ev.push(...C.tick(s, step).events); return ev; };
// Day 5 so nobody is in their grace period (saved helpers with rest fields have none).
const rested = { energy: 100, mood: START_MOOD, daysWorked: 0, graceUntil: 0, warnings: [] };
const shop = (extra = {}, staff = null) => createState({ seed: 7, progress: { day: 5, cash: 50000, owned: [], staffGranted: true, rest: { autoBreaks: false }, staff: staff ?? [{ id: 's0', name: 'Pip', role: 'cashier', trait: 'starter', station: 'register', starter: true, ...rested }], ...extra } });
const pip = s => s.staff.find(w => w.id === 's0');
const hireAs = (s, role) => { const c = s.candidates.find(x => x.role === role) ?? Object.assign(s.candidates[0], { role }); const w = hired(s, c.id, { role }).events[0].worker; w.graceUntil = 0; run(s, 15); return w; };
// A quiet working day: no shoppers, but the helpers are in the shop and get tired.
function workDay(s, { seconds = 210, breakFor = [] } = {}) {
  s.dayDone = true;
  const ev = [];
  for (let t = 0; t < seconds; t += 0.1) {
    if (Math.abs(t - 60) < 0.05) for (const id of breakFor) ev.push(...C.startBreak(s, id).events);
    ev.push(...C.tick(s, 0.1).events);
  }
  const close = C.closeDay(s);
  assert.ok(close.ok, close.reason);
  ev.push(...close.events);
  assert.ok(C.startDay(s).ok);
  return ev;
}
const summaryOf = ev => ev.find(e => e.type === 'dayClosed').summary;
function shopper(s, items = [0]) {
  s.shoppers = []; s.queue = []; s.walkers = s.walkers.filter(w => w.role === 'staff');
  C.newCustomer(s); const sh = s.shoppers.at(-1); sh.items = [...items]; sh.todo = [...items];
  for (const p of items) { const slot = allSlots(s.layout).find(x => x.product === p && !takenSlots(s).has(x.id) && !s.stock.empty.includes(x.id)); assert.ok(C.collect(s, slot.id).ok); }
  return sh;
}
const unitsTotal = s => { let n = Object.values(s.stock.storeroom).reduce((a, b) => a + b, 0) + allSlots(s.layout).length - s.stock.empty.length + s.stock.sold; for (const t of s.tasks) n += t.qty ?? 0; return n; };

test('working uses energy only while the clock runs: never while paused or closed', () => {
  const s = shop();
  const clock = createClock();
  advanceClock(clock, 10, dt => C.tick(s, dt));
  const after = pip(s).energy;
  assert.ok(Math.abs(after - (100 - ENERGY_DRAIN * 0.5)) < 1e-6, 'a 10 s gap is capped to half a second of game time');
  clock.paused = true;
  advanceClock(clock, 30, dt => C.tick(s, dt));
  assert.equal(pip(s).energy, after, 'paused: no tiredness');
  s.dayDone = true; C.closeDay(s);
  const night = pip(s).energy;
  run(s, 20);
  assert.equal(pip(s).energy, night, 'closed: no tiredness');
});

test('a new hire, a new shop and helpers from older saves start rested with a grace period', () => {
  const fresh = createState({ seed: 1 });
  assert.deepEqual([pip(fresh).energy, pip(fresh).mood], [100, START_MOOD]);
  run(fresh, 60);
  assert.equal(pip(fresh).energy, 100, 'Day 1: Pip does not get tired during the tutorial');
  const old = createState({ seed: 1, progress: { day: 9, cash: 1000, staffGranted: true, staff: [{ id: 's0', name: 'Pip', role: 'cashier', trait: 'starter', station: 'register', starter: true }] } });
  assert.equal(pip(old).graceUntil, 10, 'an older save gets today and tomorrow to settle in');
  run(old, 30); assert.equal(pip(old).energy, 100);
});

test('tired helpers work a little slower, never slower than the cap, and say so once a day', () => {
  const s = shop();
  const fast = serveSpeedOf(s, pip(s));
  pip(s).energy = TIRED_AT + 0.05;
  const ev = run(s, 2);
  assert.equal(ev.filter(e => e.type === 'restWarning' && e.kind === 'break').length, 1);
  assert.equal(restSpeed(pip(s)), 0.85);
  assert.ok(Math.abs(serveSpeedOf(s, pip(s)) - fast * 0.85) < 1e-9);
  pip(s).energy = 0;
  assert.equal(restSpeed(pip(s)), 0.85, 'capped: exhaustion is never worse than tired');
  assert.equal(run(s, 5).filter(e => e.type === 'restWarning').length, 0, 'no warning spam');
  assert.equal(pip(s).warnings.filter(x => x.kind === 'break').length, 1);
});

test('Break now: a cashier mid-checkout hands the customer back to the line, rests, and returns to the register', () => {
  const s = shop({ autoServe: true });
  s.register.auto = true;
  const sh = shopper(s);
  pip(s).energy = 40;
  let ev = [];
  for (let i = 0; i < 400 && !s.register.serving; i++) ev.push(...C.tick(s, 0.1).events);
  assert.ok(s.register.serving, 'Pip is serving');
  const cash = s.cash, sold = s.stock.sold;
  ev = C.startBreak(s, 's0').events;
  assert.ok(ev.some(e => e.type === 'serviceInterrupted'));
  const br = ev.find(e => e.type === 'breakStarted');
  assert.equal(br.station, 'register'); assert.equal(br.cover, null);
  assert.match(br.advice, /serve customers yourself/);
  assert.equal(s.register.serving, null);
  assert.equal(sh.state, 'queued'); assert.equal(s.queue[0], sh.id);
  assert.equal(registerWorker(s), undefined, 'the register is free for someone else');
  assert.equal(s.cash, cash); assert.equal(s.stock.sold, sold);
  // Nobody can make them work: possession, stations and the helping hand all wait.
  assert.match(C.possess(s, 's0').reason, /on a break/);
  assert.match(C.assignStation(s, 's0', 'register').reason, /on a break/);
  assert.match(C.dropWorker(s, 's0', 6, -3).reason, /on a break/);
  assert.match(C.startBreak(s, 's0').reason, /on a break/);
  ev = run(s, BREAK_TIME - 1);
  assert.equal(s.register.serving, null, 'no serving while on a break');
  assert.ok(pip(s).energy > 80, 'a break is restorative');
  ev = run(s, 30);
  assert.ok(ev.some(e => e.type === 'breakOver' && e.station === 'register'));
  assert.equal(ev.filter(e => e.type === 'sale' && e.shopper.id === sh.id).length, 1, 'back at work, Pip serves the same customer once');
});

test('a free cashier covers the register during a break, then steps aside', () => {
  const s = shop();
  const kai = hireAs(s, 'cashier');
  assert.equal(kai.station, null);
  const ev = C.startBreak(s, 's0').events;
  assert.equal(ev.find(e => e.type === 'breakStarted').cover, kai.name);
  assert.equal(kai.station, 'register');
  run(s, BREAK_TIME + 15);
  assert.equal(pip(s).station, 'register');
  assert.equal(kai.station, null);
});

test('a stock clerk taken off mid-restock puts the box back; stock always adds up', () => {
  const s = shop();
  const clerk = hireAs(s, 'clerk');
  const f = fixtures(s)[0];
  s.stock.empty.push(...f.slots.slice(0, 4));
  s.stock.storeroom[PRODUCTS[f.product].id] = 20;
  const before = unitsTotal(s);
  assert.ok(C.requestRestock(s, f.id).ok);
  let ev = [];
  for (let i = 0; i < 400 && !ev.some(e => e.type === 'boxPicked'); i++) ev.push(...C.tick(s, 0.1).events);
  assert.ok(ev.some(e => e.type === 'restockStarted'));
  assert.ok(clerk.carrying, 'mid-restock: carrying a box');
  ev = C.startBreak(s, clerk.id).events;
  assert.ok(ev.some(e => e.type === 'boxReturned'));
  assert.equal(clerk.carrying, null); assert.equal(clerk.task, null);
  assert.equal(unitsTotal(s), before);
  run(s, 5);
  assert.equal(clerk.task, null, 'no jobs on a break');
  run(s, BREAK_TIME + 40);
  assert.equal(stockOf(s, f.id).empty, 0, 'after the break the clerk fills the shelf');
  assert.equal(unitsTotal(s), before);
});

test('a possessed helper cannot take a break to skip work, and possessing does not stop tiredness', () => {
  const s = shop();
  assert.ok(C.possess(s, 's0').ok);
  assert.match(C.startBreak(s, 's0').reason, /Hand Pip back/);
  const e = pip(s).energy; run(s, 5);
  assert.ok(pip(s).energy < e);
});

test('auto breaks: one helper at a time, once a day, only when tired and between jobs', () => {
  const s = shop({ rest: { autoBreaks: true } });
  const kai = hireAs(s, 'cashier');
  pip(s).energy = AUTO_BREAK_AT - 1; kai.energy = AUTO_BREAK_AT - 1;
  let ev = run(s, 1);
  assert.equal(ev.filter(e => e.type === 'breakStarted').length, 1);
  assert.ok(ev.find(e => e.type === 'breakStarted').auto);
  assert.equal(s.staff.filter(w => w.status === 'break').length, 1, 'breaks never overlap');
  ev = run(s, BREAK_TIME + 1);
  assert.equal(ev.filter(e => e.type === 'breakStarted').length, 1, 'the second helper goes next');
  run(s, BREAK_TIME + 1);
  pip(s).energy = 10; kai.energy = 10;
  assert.equal(run(s, 30).filter(e => e.type === 'breakStarted').length, 0, 'once a day');
  C.setAutoBreaks(s, false);
  assert.equal(progressOf(s).rest.autoBreaks, false);
});

test('days off: validated, explained, the helper stays home, then comes back the next day', () => {
  const s = shop();
  const kai = hireAs(s, 'cashier');
  assert.match(C.scheduleDayOff(s, 's0', s.day).reason, /from tomorrow/);
  assert.match(C.scheduleDayOff(s, 's0', s.day + 8).reason, /a week ahead/);
  let r = C.scheduleDayOff(s, 's0');
  assert.ok(r.ok); assert.equal(pip(s).dayOff, s.day + 1);
  assert.deepEqual(r.events[0].cover, [kai.name]);
  r = C.scheduleDayOff(s, kai.id, s.day + 1);
  assert.match(r.events[0].advice, /Nobody else can serve customers/);
  assert.deepEqual(r.events[0].alsoOff, ['Pip']);
  assert.ok(C.cancelDayOff(s, kai.id).ok);
  assert.match(C.cancelDayOff(s, kai.id).reason, /no day off/);
  const today = s.day;
  workDay(s);
  assert.equal(s.day, today + 1);
  assert.equal(s.staff.some(w => w.id === 's0'), false, 'Pip is not in the shop');
  assert.equal(s.walkers.length, s.staff.length, 'no phantom body');
  assert.equal(s.away[0].id, 's0');
  assert.equal(registerWorker(s)?.id, kai.id, 'the promised cashier covers the register');
  assert.equal(progressOf(s).staff.find(w => w.id === kai.id).station, null, 'cover is temporary');
  assert.equal(registerWorker(createState({ progress: progressOf(s) }))?.id, kai.id, 'cover survives a reload');
  assert.match(C.possess(s, 's0').reason, /gone home/);
  assert.match(C.cancelDayOff(s, 's0').reason, /already having today off/);
  assert.equal(progressOf(s).staff.length, 2, 'still on the team in the save');
  const before = s.away[0].mood;
  workDay(s);
  assert.ok(pip(s), 'Pip is back');
  assert.equal(pip(s).station, 'register');
  assert.deepEqual([pip(s).energy, pip(s).daysWorked, pip(s).dayOff], [100, 0, null]);
  assert.equal(pip(s).mood, Math.min(100, before + 15));
  assert.equal(s.away.length, 0);
});

test('payday still happens on a day off; days off are not paid and nothing is paid twice', () => {
  const s = shop();
  const c = s.candidates[0]; c.pay = 'weekly';
  const kai = hired(s, c.id, { role: 'clerk' }).events[0].worker; kai.graceUntil = 0;
  // Hired on Day 5, so payday is at closing on Day 11. Have that day off.
  for (let d = 5; d < 10; d++) workDay(s);
  assert.equal(s.day, 10);
  const earned = s.staff.find(w => w.id === kai.id).owed;
  assert.ok(earned > 0);
  assert.ok(C.scheduleDayOff(s, kai.id, 11).ok);
  workDay(s);
  const ev = workDay(s);
  const sum = summaryOf(ev);
  const away = sum.payday.find(p => p.id === kai.id);
  assert.ok(away, 'paid on their day off');
  assert.ok(away.amount >= earned);
  assert.equal(sum.reconciles, true);
  assert.equal(s.staff.find(w => w.id === kai.id).owed, 0);
});

test('a responsibly managed helper stays happy for weeks', () => {
  const s = shop();
  for (let i = 0; i < 21; i++) {
    if (pip(s) && pip(s).daysWorked >= 5 && pip(s).dayOff == null) assert.ok(C.scheduleDayOff(s, 's0').ok);
    const ev = workDay(s, { breakFor: pip(s) ? ['s0'] : [] });
    assert.equal(summaryOf(ev).staffNotes.length, 0, 'no warnings on day ' + i);
  }
  const p = pip(s) ?? s.away[0];
  assert.ok(p.mood >= 70, 'happy: ' + p.mood);
});

test('neglect: warnings with reasons, recovery prevents leaving, continued neglect ends in a safe resignation', () => {
  const s = shop({}, [{ id: 's0', name: 'Pip', role: 'cashier', trait: 'starter', station: 'register', starter: true, ...rested }]);
  const c = s.candidates[0]; c.pay = 'monthly';
  const kai = hired(s, c.id, { role: 'clerk' }).events[0].worker; kai.graceUntil = 0;
  run(s, 15);
  const notes = [];
  let quitEv = null, day = 0;
  // First stretch: no breaks, no days off. Warnings arrive in order and early.
  while (!quitEv && day < 30) {
    const ev = workDay(s);
    day++;
    const sum = summaryOf(ev);
    for (const n of sum.staffNotes.filter(n => n.id === kai.id)) notes.push([day, n.kind]);
    if (sum.quits.length) quitEv = { ev, sum, day };
    // Recovery test: the first time Kai says they are thinking of leaving, rest them, once.
    if (notes.some(n => n[1] === 'leaving') && !s.recovered) {
      s.recovered = true;
      const k = s.staff.find(w => w.id === kai.id);
      assert.ok(!willQuit(k, s.day), 'one warning is never enough to leave');
      assert.ok(C.scheduleDayOff(s, kai.id).ok);
      const mood = k.mood;
      workDay(s); workDay(s); day += 2;
      const back = s.staff.find(w => w.id === kai.id);
      assert.ok(back.mood > mood, 'a day off cheers them up');
      assert.ok(back.mood > QUIT_AT);
    }
  }
  assert.deepEqual(notes.slice(0, 1).map(n => n[1]), ['dayOff'], 'the first warning is about a day off');
  assert.ok(notes.some(n => n[1] === 'leaving'));
  assert.ok(quitEv, 'continued neglect eventually ends in a resignation');
  assert.ok(quitEv.day > 10, 'plenty of time to fix it first (day ' + quitEv.day + ')');
  const { sum, ev } = quitEv;
  assert.deepEqual(sum.quits.map(q => q.name), [kai.name]);
  assert.ok(ev.some(e => e.type === 'staffQuit'));
  assert.ok(sum.payday.some(p => p.id === kai.id && p.final), 'final pay settled on a monthly agreement');
  assert.equal(sum.reconciles, true);
  assert.equal(s.staff.some(w => w.id === kai.id), false);
  assert.equal(progressOf(s).staff.some(w => w.id === kai.id), false);
  assert.ok(pip(s) || s.away.some(w => w.id === 's0'), 'Pip, the starter, never leaves');
  assert.ok((pip(s) ?? s.away[0]).mood <= LEAVE_WARN_AT, 'Pip was neglected too');
});

test('a resignation happens once: closing cannot run twice and nobody is duplicated', () => {
  const s = shop();
  const kai = hireAs(s, 'clerk');
  Object.assign(kai, { mood: 5, warnings: [{ day: 2, kind: 'leaving' }, { day: 3, kind: 'leaving' }] });
  assert.equal(leaveWarnings(kai, s.day), 2);
  s.dayDone = true;
  const r = C.closeDay(s);
  assert.equal(r.events.filter(e => e.type === 'staffQuit').length, 1);
  assert.match(C.closeDay(s).reason, /already closed/);
  assert.equal(progressOf(s).staff.filter(w => w.id === kai.id).length, 0);
  C.startDay(s);
  assert.equal(s.staff.filter(w => w.id === kai.id).length, 0);
  assert.equal(s.walkers.length, s.staff.length);
});

test('happiness and energy stay between 0 and 100', () => {
  const s = shop();
  Object.assign(pip(s), { mood: 99, daysWorked: 0 });
  C.scheduleDayOff(s, 's0'); workDay(s); workDay(s);
  assert.equal(pip(s).mood, 100);
  Object.assign(pip(s), { mood: 1, daysWorked: 30 });
  pip(s).energy = 1; workDay(s);
  assert.equal(pip(s).mood, 0); assert.ok(pip(s).energy >= 0 && pip(s).energy <= 100);
});

test('rest, schedules and warnings survive save and reload; mid-day saves restart the day\'s energy', () => {
  const s = shop();
  const kai = hireAs(s, 'clerk');
  kai.warnings = [{ day: 4, kind: 'dayOff' }];
  C.scheduleDayOff(s, kai.id, s.day + 2);
  C.setAutoDaysOff(s, true);
  const start = pip(s).dayStartEnergy;
  run(s, 60);
  assert.ok(pip(s).energy < start);
  const store = memory();
  saveProgress(store, progressOf(s));
  const back = createState({ seed: 7, progress: loadProgress(store).progress });
  assert.equal(pip(back).energy, start, 'a reload restarts the day: energy as it was this morning');
  const k = back.staff.find(w => w.id === kai.id);
  assert.equal(k.dayOff, s.day + 2);
  assert.deepEqual(k.warnings, [{ day: 4, kind: 'dayOff' }]);
  assert.deepEqual(back.rest, { autoBreaks: false, autoDaysOff: true });
  // A save made on someone's day off loads them as away again, not on the floor.
  workDay(s); workDay(s);
  assert.equal(s.away[0]?.id, kai.id);
  saveProgress(store, progressOf(s));
  const off = createState({ seed: 7, progress: loadProgress(store).progress });
  assert.deepEqual([off.away.map(w => w.id), off.staff.some(w => w.id === kai.id)], [[kai.id], false]);
});

test('a helper on a break is saved back at their own checkout', () => {
  const s = shop();
  C.startBreak(s, 's0');
  assert.equal(progressOf(s).staff[0].station, 'register');
  const back = createState({ seed: 7, progress: progressOf(s) });
  assert.equal(pip(back).station, 'register');
  assert.equal(pip(back).status, 'idle');
});

test('older saves without rest data load with no duplicates and auto breaks on', () => {
  const old = { version: 2, day: 6, cash: 2000, owned: [], staffGranted: true, nextStaffId: 3, staff: [
    { id: 's0', name: 'Pip', role: 'cashier', trait: 'starter', station: 'register', starter: true },
    { id: 's2', name: 'Nia', role: 'clerk', trait: 'strong', station: null, pay: 'weekly', hiredDay: 3, owed: 300 }] };
  const store = memory(); store.setItem('seaside-groceries-save-v2', JSON.stringify(old));
  const s = createState({ seed: 3, progress: loadProgress(store).progress });
  assert.deepEqual(s.staff.map(w => w.id), ['s0', 's2']);
  assert.equal(s.staff[1].owed, 300);
  assert.deepEqual(s.staff.map(w => [w.energy, w.mood, w.dayOff]), [[100, START_MOOD, null], [100, START_MOOD, null]]);
  assert.deepEqual(s.rest, { autoBreaks: true, autoDaysOff: false });
});

test('plan days off for me gives the longest-working helper the next day off, one at a time', () => {
  const s = shop({ rest: { autoBreaks: true, autoDaysOff: true } });
  const kai = hireAs(s, 'clerk');
  Object.assign(pip(s), { daysWorked: DAYS_IN_A_ROW - 2 }); Object.assign(kai, { daysWorked: DAYS_IN_A_ROW - 3 });
  s.dayDone = true;
  const sum = C.closeDay(s).events[0].summary;
  assert.deepEqual(sum.autoDayOff, { id: 's0', name: 'Pip', day: s.day });
  assert.equal(kai.dayOff, null, 'one at a time');
  C.startDay(s);
  assert.equal(s.away[0].id, 's0');
});

test('saying goodbye to someone on their day off settles what they are owed', () => {
  const s = shop();
  const c = s.candidates[0]; c.pay = 'monthly';
  const kai = hired(s, c.id, { role: 'clerk' }).events[0].worker; kai.graceUntil = 0;
  run(s, 15);
  C.scheduleDayOff(s, kai.id);
  workDay(s);
  const owed = s.away[0].owed;
  assert.ok(owed > 0);
  const due = s.wagesDue;
  assert.ok(C.dismiss(s, kai.id).ok);
  assert.equal(s.away.length, 0);
  assert.equal(s.wagesDue, due + owed);
});

test('hiring counts helpers on a day off, so the team never grows past the limit', () => {
  const s = shop();
  for (let i = 0; i < 3; i++) hireAs(s, 'clerk');
  assert.equal(s.staff.length, 4);
  C.scheduleDayOff(s, s.staff[3].id);
  workDay(s);
  assert.equal(s.staff.length, 3);
  const c = s.candidates[0];
  assert.match(hired(s, c.id).reason, /room for 4/);
  assert.ok(!s.candidates.some(x => s.away.some(w => w.name === x.name)), 'job seekers never share a name with the team');
});

test('accelerated time gives the same tiredness as normal time', () => {
  const a = shop(), b = shop();
  const ca = createClock(), cb = createClock(); cb.speed = 3;
  for (let i = 0; i < 300; i++) advanceClock(ca, 0.1, dt => C.tick(a, dt));
  for (let i = 0; i < 100; i++) advanceClock(cb, 0.1, dt => C.tick(b, dt));
  assert.ok(Math.abs(pip(a).energy - pip(b).energy) < 1e-6);
  assert.ok(walkSpeedOf(a, pip(a)) > 0);
});

test('a second lane covers a day off at the main register and goes back after reload', () => {
  const s = shop({ plots: ['annex'], autoServe: true });
  C.beginBuild(s);
  assert.ok(C.placeFixture(s, 'checkout', { x: 10.5, z: -2 }).ok);
  C.endBuild(s);
  const extra = hireAs(s, 'cashier');
  const lane = extra.station;
  assert.match(lane, /^checkout/);
  assert.ok(C.scheduleDayOff(s, 's0').ok);
  workDay(s, { seconds: 0 });
  assert.equal(registerWorker(s).id, extra.id);
  const saved = memory();
  assert.ok(saveProgress(saved, progressOf(s)).ok);
  const back = createState({ progress: loadProgress(saved).progress });
  assert.equal(registerWorker(back).id, extra.id);
  assert.equal(back.away[0].id, 's0');
  assert.ok(run(back, 90).some(e => e.type === 'sale' && e.auto && e.worker === extra.name));
  workDay(back, { seconds: 0 });
  assert.equal(registerWorker(back).id, 's0');
  assert.equal(back.staff.find(w => w.id === extra.id).station, lane);
  assert.equal(back.staff.filter(w => w.station === 'register').length, 1);
});

test('a legacy double booking is repaired and manual reassignment survives a return', () => {
  const saved = progressOf(shop());
  saved.staff.push({ ...saved.staff[0], name: 'Marlo', id: 's1', starter: false, trait: 'friendly' });
  const s = createState({ progress: saved });
  assert.equal(s.staff.filter(w => w.station === 'register').length, 1);
  assert.equal(s.staff[1].station, null);
  C.scheduleDayOff(s, 's0');
  workDay(s, { seconds: 0 });
  assert.equal(registerWorker(s).id, 's1');
  assert.ok(C.assignStation(s, 's1', null).ok);
  assert.ok(C.assignStation(s, 's1', 'register').ok);
  workDay(s, { seconds: 0 });
  assert.equal(registerWorker(s).id, 's1');
  assert.equal(pip(s).station, null);
});

test('a month of fast shifts with both schedules enabled keeps helpers happy', () => {
  const s = shop({ rest: { autoBreaks: true, autoDaysOff: true } }, [
    { id:'s0', name:'Pip', role:'cashier', trait:'starter', station:'register', starter:true, ...rested },
    { id:'s1', name:'Marlo', role:'cashier', trait:'steady', station:null, ...rested },
    { id:'s2', name:'Cleo', role:'clerk', trait:'strong', station:null, ...rested },
    { id:'s3', name:'Juno', role:'clerk', trait:'speedy', station:null, ...rested },
  ]);
  for (let day = 0; day < 30; day++) {
    const { quits, staffNotes } = summaryOf(workDay(s, { seconds: 85 + day % 5 * 7 }));
    assert.deepEqual(quits, []);
    assert.ok(!staffNotes.some(note => note.kind === 'leaving'));
    assert.ok(registerWorker(s), 'the main register always has cover');
    assert.ok([...s.staff, ...s.away].every(w => w.mood >= 70), 'happy team on shift ' + day);
  }
});

test('Pip can be unhappy but never threatens to leave', () => {
  const s = shop();
  pip(s).mood = 15;
  const { staffNotes } = summaryOf(workDay(s));
  assert.ok(pip(s).mood < 15, 'a long shift without a break still costs happiness');
  assert.ok(!staffNotes.some(note => note.kind === 'leaving'));
});

test('a covered break is temporary across both reload and closing, in either roster order', () => {
  for (const swap of [false, true]) {
    const s = shop();
    const cover = hireAs(s, 'cashier');
    if (swap) s.staff.reverse();
    assert.ok(C.startBreak(s, 's0').ok);
    assert.equal(registerWorker(s).id, cover.id);
    const store = memory();
    assert.ok(saveProgress(store, progressOf(s)).ok);
    assert.equal(registerWorker(s).id, cover.id, 'saving leaves the current shift alone');
    const reload = () => createState({ progress: loadProgress(store).progress });
    assert.equal(registerWorker(reload()).id, 's0');
    s.dayDone = true;
    assert.ok(C.closeDay(s).ok);
    assert.ok(saveProgress(store, progressOf(s)).ok);
    assert.equal(registerWorker(reload()).id, 's0');
    assert.ok(C.startDay(s).ok);
    assert.equal(registerWorker(s).id, 's0');
    assert.equal(s.staff.find(w => w.id === cover.id).station, null);
  }
});

test('reassigning a break cover explicitly takes priority when saving', () => {
  const s = shop(), cover = hireAs(s, 'cashier');
  C.startBreak(s, 's0');
  assert.ok(C.assignStation(s, cover.id, null).ok);
  assert.ok(C.assignStation(s, cover.id, 'register').ok);
  const again = createState({ progress: progressOf(s) });
  assert.equal(registerWorker(again).id, cover.id);
  assert.equal(pip(again).station, null);
});
