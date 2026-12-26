import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, commands as C, progressOf, saveProgress, loadProgress, currentObjective, toolShown, OBJECTIVES, allSlots, takenSlots } from '../public/sim/index.js';
import { makeQuestion, readAnswer, hintFor, addRight, stickers, TO_STICKER } from '../public/sim/practice.js';

const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const run = (s, seconds) => { const ev = []; for (let t = 0; t < seconds; t += 0.1) ev.push(...C.tick(s, 0.1).events); return ev; };
const done = ev => ev.filter(e => e.type === 'objectiveDone').map(e => e.objective.id);

test('a new shop walks through the first lessons from real play, one at a time', () => {
  const s = createState({ seed: 1 });
  assert.equal(currentObjective(s).id, 'look');
  assert.equal(toolShown(s, 'staff'), false); assert.equal(toolShown(s, 'build'), false);
  assert.equal(done(C.noteGuide(s, 'shelf').events).length, 0, 'out of order does nothing');
  assert.deepEqual(done(C.noteGuide(s, 'looked').events), ['look']);
  assert.deepEqual(done(C.noteGuide(s, 'shelf').events), ['shelf']);
  // Alex walks in and asks for milk.
  for (let t = 0; t < 100 && !s.shoppers.length; t++) C.tick(s, 0.1);
  const sh = s.shoppers[0];
  const slot = allSlots(s.layout).find(x => x.product === sh.todo[0] && !takenSlots(s).has(x.id));
  assert.deepEqual(done(C.collect(s, slot.id).events), ['help']);
  for (let t = 0; t < 300 && !sh.atCounter; t++) C.tick(s, 0.1);
  C.openCheckout(s, { payment: 'card' });
  const cash = s.cash;
  assert.deepEqual(done(C.submitAnswer(s, (s.checkout.expected / 100).toFixed(2)).events), ['serve']);
  const r = C.setAutoServe(s, true);
  assert.deepEqual(done(r.events), ['auto']);
  assert.equal(r.events.find(e => e.type === 'objectiveDone').reward, 200);
  assert.ok(s.cash > cash);
  assert.equal(toolShown(s, 'staff'), true, 'Staff appears when the guide needs it');
  assert.deepEqual(done(C.possess(s, 's0').events), ['possess']);
  assert.deepEqual(done(C.release(s, {}).events), ['return']);
  assert.equal(currentObjective(s).id, 'closeDay');
});

test('progress saves and resumes at the right step; rewards are never paid twice (even on replay)', () => {
  const store = memory();
  const s = createState({ seed: 2 });
  C.noteGuide(s, 'looked'); C.noteGuide(s, 'shelf');
  s.guide.done.push('help', 'serve');
  C.setAutoServe(s, true);
  saveProgress(store, progressOf(s));
  const b = createState({ seed: 2, progress: loadProgress(store).progress });
  assert.equal(currentObjective(b).id, 'possess');
  assert.ok(C.replayGuide(b).ok);
  assert.equal(currentObjective(b).id, 'look');
  for (const id of ['look', 'shelf', 'help', 'serve']) b.guide.done.push(id);
  C.setAutoServe(b, false);
  const cash = b.cash;
  const again = C.setAutoServe(b, true).events.find(e => e.type === 'objectiveDone');
  assert.equal(again.objective.id, 'auto'); assert.equal(again.reward, 0); assert.equal(b.cash, cash);
});

test('skipping shows every tool and no objectives; a shop from before the guide starts at what is new', () => {
  const s = createState({ seed: 3 });
  C.skipGuide(s);
  assert.equal(currentObjective(s), null);
  assert.equal(toolShown(s, 'build'), true);
  const old = createState({ seed: 3, progress: { day: 4, cash: 1000, owned: [] } });
  assert.equal(currentObjective(old).id, 'hire');
  assert.equal(toolShown(old, 'staff'), true, 'the basics were already learned, so Staff is shown');
});

test('the guide can be renamed and dressed, with safe values only', () => {
  const s = createState({ seed: 4 });
  assert.ok(C.setGuideLook(s, { name: 'Captain <b>Gull</b>!!', color: '#f7d67f', hat: 'crown' }).ok);
  assert.equal(s.guide.name, 'Captain bGul'); assert.equal(s.guide.hat, 'crown');
  assert.equal(C.setGuideLook(s, { name: '!!!' }).ok, false);
  assert.equal(C.setGuideLook(s, { hat: 'helmet' }).ok, false);
});

test('practice questions: the math is right, answers are read kindly, stickers come at 5', () => {
  for (let i = 0; i < 30; i++) {
    const one = makeQuestion('one', i), tot = makeQuestion('total', i), ch = makeQuestion('change', i);
    assert.equal(one.answer, one.items[0].price);
    assert.equal(tot.answer, tot.items.reduce((t, p) => t + p.price, 0)); assert.ok(tot.items.length >= 2 && tot.items.length <= 3);
    assert.ok(ch.paid > ch.total && ch.answer === ch.paid - ch.total && [500, 1000, 2000, 5000].includes(ch.paid));
  }
  assert.deepEqual(makeQuestion('total', 7), makeQuestion('total', 7), 'the same seed makes the same question');
  assert.deepEqual(['3.75', '$3.75', '3,75', ' 4 ', '3.7x', ''].map(readAnswer), [375, 375, 375, 400, null, null]);
  assert.match(hintFor(makeQuestion('change', 1)), /Count up from/);
  let p = {}, got = [];
  for (let i = 0; i < TO_STICKER; i++) { const r = addRight(p, 'one'); p = r.progress; got.push(r.newSticker); }
  assert.deepEqual(got, [false, false, false, false, true]);
  assert.deepEqual(stickers(p), ['⭐']);
});

test('the final shell reward is in the same report as the expansion gift, once', () => {
  const doneBeforeExpansion = OBJECTIVES.slice(0, -2).map(o => o.id);
  const s = createState({ seed: 123, progress: { day: 4, cash: 21185, reputation: 80, guide: { done: doneBeforeExpansion } } });
  assert.ok(C.buyPlot(s, 'annex').ok);
  assert.equal(s.today.guide, 1000);
  s.dayDone = true;
  const report = C.closeDay(s).events[0].summary;
  assert.equal(report.guide, 2000);
  assert.equal(report.endCash, 8185);
  assert.equal(report.cashAfter, s.cash);
  assert.equal(report.endCash, s.banked);
  assert.equal(report.reconciles, true);
  assert.equal(report.operating, 0);
  const shop = createState({ progress: progressOf(s) });
  assert.equal(shop.cash, report.endCash);
  C.replayGuide(shop);
  shop.guide.done = OBJECTIVES.slice(0, -1).map(o => o.id);
  shop.dayDone = true;
  const again = C.closeDay(shop).events[0].summary;
  assert.equal(again.guide, 0);
  assert.equal(again.endCash, report.endCash);
});
