// Issue #30 (Mia's idea): job interviews, chosen roles, and weekly or monthly pay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, commands as C, progressOf, candidatesFor, answerOf, isPayday, nextPayday, PAY, STRENGTHS, saveProgress, loadProgress, stockTotals } from '../public/sim/index.js';
import { hired } from './interview.mjs';

const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const shop = (extra = {}) => createState({ seed: 'jobs', progress: { day: 3, cash: 50000, owned: [], ...extra } });
const runDay = s => { C.setAutoServe(s, true); for (let t = 0; t < 20000 && !s.dayDone; t++) C.tick(s, 0.1); for (let t = 0; t < 100; t++) C.tick(s, 0.1); const r = C.closeDay(s); assert.ok(r.ok, r.reason); return r.events[0].summary; };
const snapshot = s => JSON.stringify({ p: progressOf(s), c: s.candidates, staff: s.staff.map(w => w.id), cash: s.cash, walkers: s.walkers.length });

test('job seekers and their answers are the same every time for the same shop and day', () => {
  const a = candidatesFor('jobs', 3), b = candidatesFor('jobs', 3);
  assert.deepEqual(a, b);
  for (const c of a) {
    assert.ok(['weekly', 'monthly'].includes(c.pay));
    assert.ok(STRENGTHS[c.trait], c.trait);
    assert.match(answerOf(c, 'best'), /!/);
    assert.match(answerOf(c, 'pay'), c.pay === 'weekly' ? /week/ : /month/);
    assert.match(answerOf(c, 'enjoy'), c.role === 'cashier' ? /register/ : /shelves/);
  }
  // Both kinds of pay show up across a few days, so a child can compare.
  const pays = new Set([1, 2, 3, 4, 5, 6].flatMap(d => candidatesFor('jobs', d).map(c => c.pay)));
  assert.deepEqual([...pays].sort(), ['monthly', 'weekly']);
});

test('hiring needs both answers first; a refused hire changes nothing', () => {
  const s = shop(), c = s.candidates[0], before = snapshot(s);
  assert.match(C.hire(s, c.id).reason, /Interview .* first/);
  assert.ok(C.askCandidate(s, c.id, 'best').ok);
  assert.match(C.hire(s, c.id).reason, /Interview .* first/);
  assert.equal(snapshot(s).replace(/"interviews":\{[^}]*\}/, ''), before.replace(/"interviews":\{[^}]*\}/, ''));
  assert.equal(C.askCandidate(s, c.id, 'nonsense').ok, false);
  assert.equal(C.askCandidate(s, 'nobody', 'best').ok, false);
  // Asking again is fine and does not repeat the question.
  C.askCandidate(s, c.id, 'best'); C.askCandidate(s, c.id, 'pay'); C.askCandidate(s, c.id, 'pay');
  assert.deepEqual(s.interviews[c.id], ['best', 'pay']);
  const r = C.hire(s, c.id, { role: 'clerk' });
  assert.ok(r.ok, r.reason);
  // A double tap cannot hire twice.
  assert.equal(C.hire(s, c.id, { role: 'clerk' }).ok, false);
  assert.equal(s.staff.filter(w => w.name === c.name).length, 1);
});

test('the manager chooses the job; the suggestion is only advice', () => {
  const s = shop();
  const c = s.candidates[0], suggested = STRENGTHS[c.trait].role, other = suggested === 'cashier' ? 'clerk' : 'cashier';
  C.askCandidate(s, c.id, 'best'); C.askCandidate(s, c.id, 'pay');
  assert.equal(C.hire(s, c.id, { role: 'astronaut' }).ok, false);
  const w = C.hire(s, c.id, { role: other }).events[0].worker;
  assert.equal(w.role, other);
  assert.equal(w.pay, c.pay);
  assert.equal(w.hiredDay, 3);
});

test('interview answers survive a reload; a new day brings new job seekers', () => {
  const store = memory(), s = shop(), c = s.candidates[1];
  C.askCandidate(s, c.id, 'best');
  saveProgress(store, progressOf(s));
  const again = createState({ seed: 'jobs', progress: loadProgress(store).progress });
  assert.deepEqual(again.candidates.map(x => x.id), s.candidates.map(x => x.id));
  assert.deepEqual(again.interviews[c.id], ['best']);
  again.dayDone = true; C.closeDay(again); C.startDay(again);
  assert.deepEqual(again.interviews, {});
});

test('weekly pay: wages build up each day and are paid in full on payday, and every day reconciles', () => {
  const s = shop({ day: 3 });
  const c = s.candidates.find(x => x.pay === 'weekly') ?? Object.assign(s.candidates[0], { pay: 'weekly' });
  const w = hired(s, c.id, { role: 'clerk' }).events[0].worker;
  let owed = 0;
  for (let day = 3; day <= 10; day++) {
    const sum = runDay(s);
    assert.ok(sum.reconciles, 'day ' + day + ' reconciles');
    const me = s.staff.find(x => x.id === w.id);
    if (day === 9) {
      assert.equal(sum.payday.length, 1, 'payday on day 9');
      assert.ok(sum.payday[0].amount > owed);
      assert.equal(me.owed, 0);
      assert.ok(sum.wages >= sum.payday[0].amount);
    } else {
      assert.equal(sum.payday.length, 0);
      assert.ok(me.owed > owed, 'owed grows on day ' + day);
      assert.equal(sum.owedLater, me.owed);
    }
    // Profit counts the wages earned today, paid or not, so a monthly contract does not look cheaper.
    assert.equal(sum.operating, sum.gross + sum.tips - sum.todayWages);
    owed = me.owed;
    C.startDay(s);
  }
});

test('payday dates: weekly and monthly, including a hire late in the month', () => {
  const weekly = { pay: 'weekly', hiredDay: 3 }, monthly = { pay: 'monthly', hiredDay: 25 };
  assert.deepEqual([3, 8, 9, 15, 16].map(d => isPayday(weekly, d)), [false, false, true, false, true]);
  assert.equal(nextPayday(weekly, 10), 16);
  assert.equal(nextPayday(monthly, 25), 54);
  assert.equal(nextPayday(monthly, 30), 54);
  assert.ok(isPayday(monthly, 54) && isPayday(monthly, 84) && !isPayday(monthly, 55));
  assert.equal(PAY.monthly.days, 30);
  assert.equal(isPayday({}, 9), false, 'daily workers have no payday');
});

test('closing twice or reloading at closing never pays twice', () => {
  const store = memory(), s = shop({ day: 3 });
  const c = Object.assign(s.candidates[0], { pay: 'weekly' });
  const w = hired(s, c.id, { role: 'cashier' }).events[0].worker;
  for (let d = 3; d < 9; d++) { runDay(s); C.startDay(s); }
  const sum = runDay(s);
  assert.equal(sum.payday.length, 1);
  assert.equal(C.closeDay(s).ok, false);
  saveProgress(store, progressOf(s));
  const again = createState({ seed: 'jobs', progress: loadProgress(store).progress });
  assert.equal(again.staff.find(x => x.id === w.id).owed, 0);
  assert.equal(again.staff.find(x => x.id === w.id).pay, 'weekly');
  assert.equal(again.cash, s.cash);
});

test('leaving before payday: everything owed is paid at that closing (and survives a reload)', () => {
  const store = memory(), s = shop({ day: 3 });
  const c = Object.assign(s.candidates[0], { pay: 'monthly' });
  const w = hired(s, c.id, { role: 'clerk' }).events[0].worker;
  for (let d = 3; d < 6; d++) { runDay(s); C.startDay(s); }
  const owed = s.staff.find(x => x.id === w.id).owed;
  assert.ok(owed > 0);
  assert.ok(C.dismiss(s, w.id).ok);
  assert.equal(s.wagesDue, owed, 'moved to what the shop owes, which is saved');
  saveProgress(store, progressOf(s));
  assert.equal(loadProgress(store).progress.wagesDue, owed);
  const sum = runDay(s);
  assert.ok(sum.reconciles);
  assert.ok(sum.wages >= owed);
  assert.equal(s.wagesDue, 0);
});

test('a payday the shop cannot fully afford pays what it can, never goes below zero, and pays the rest later', () => {
  const s = shop({ day: 3, cash: 3000 });
  const c = Object.assign(s.candidates[0], { pay: 'weekly' });
  const w = hired(s, c.id, { role: 'clerk' }).events[0].worker;
  for (let d = 3; d < 9; d++) { runDay(s); C.startDay(s); }
  // A bad week: just before closing on payday, only $0.50 is left (the day's books are adjusted to match).
  C.setAutoServe(s, true); for (let t = 0; t < 20000 && !s.dayDone; t++) C.tick(s, 0.1); for (let t = 0; t < 100; t++) C.tick(s, 0.1);
  const delta = 50 - s.cash - s.tipJar; s.cash += delta; s.dayStartCash += delta;
  const sum = C.closeDay(s).events[0].summary;
  assert.equal(sum.payday.length, 1);
  assert.ok(s.cash >= 0);
  assert.ok(s.wagesDue > 0, 'the rest waits, in plain sight');
  assert.ok(sum.reconciles);
});

test('workers from older saves keep daily pay; only new hires have agreements', () => {
  const s = createState({ seed: 'old', progress: { day: 4, cash: 5000, owned: [], staffGranted: true, nextStaffId: 2,
    staff: [{ id: 's0', name: 'Pip', role: 'cashier', trait: 'starter', station: 'register', starter: true }, { id: 's1', name: 'Ravi', role: 'clerk', trait: 'steady' }] } });
  const ravi = s.staff.find(x => x.id === 's1');
  assert.equal(ravi.pay, undefined);
  const sum = runDay(s);
  assert.ok(sum.wages > 0, 'Ravi is paid at closing, as before');
  assert.equal(sum.payday.length, 0);
  assert.ok(sum.payslips.some(p => p.id === 's1'));
});

test('strong workers fill shelves faster: the strength they talk about is what they are good at', () => {
  const timeToRestock = trait => {
    const s = createState({ seed: 'strong', progress: { day: 3, cash: 50000, owned: [] } });
    const c = Object.assign(s.candidates[0], { trait, role: 'clerk' });
    hired(s, c.id, { role: 'clerk' });
    for (let t = 0; t < 30; t++) C.tick(s, 0.1); // walk in
    const f = s.layout.fixtures.find(x => x.product === 2);
    const empty = s.stock.empty.length;
    // Sell some milk off the shelf so there is something to restock.
    s.stock.empty.push(...['shelf2-l0-w0', 'shelf2-l0-w1', 'shelf2-l0-w2', 'shelf2-l1-w0', 'shelf2-l1-w1', 'shelf2-l1-w2'].filter(id => !s.stock.empty.includes(id)));
    s.stock.sold += s.stock.empty.length - empty;
    C.requestRestock(s, f.id);
    for (let t = 0; t < 3000; t++) { if (C.tick(s, 0.1).events.some(e => e.type === 'restocked')) return t; }
    return Infinity;
  };
  const strong = timeToRestock('strong'), steady = timeToRestock('steady');
  assert.ok(strong < steady, `strong ${strong} vs steady ${steady}`);
});

test('the same people are looking for work after a reload, even when the page picks a new seed', () => {
  const store = memory();
  const a = createState({ seed: 111, progress: { day: 4, cash: 5000, owned: [] } });
  saveProgress(store, progressOf(a));
  const b = createState({ seed: 999, progress: loadProgress(store).progress });
  assert.deepEqual(b.candidates, a.candidates);
});
