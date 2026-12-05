// Issue #19: randomised but seeded command sequences. Whatever the player does, the shop
// keeps its books: every unit is somewhere, money is whole cents, no two workers share a task,
// every shelf can be reached from the door, and every closed day reconciles to the cent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import { createState, commands as C, progressOf, stockTotals, gridFor, reachableFrom, reaches, shelfPorts, DOOR, PRODUCTS, saveProgress, loadProgress } from '../public/sim/index.js';

const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function check(s, where) {
  const t = stockTotals(s);
  assert.equal(t.delivered, t.storeroom + t.shelves + t.inTransit + t.sold, where + ' stock ' + JSON.stringify(t));
  for (const v of Object.values(s.stock.storeroom)) assert.ok(Number.isInteger(v) && v >= 0, where + ' storeroom');
  for (const k of ['cash', 'banked']) assert.ok(Number.isInteger(s[k]) && s[k] >= 0, `${where} ${k} ${s[k]}`);
  const claims = s.tasks.filter(x => x.claimedBy != null).map(x => x.claimedBy);
  assert.equal(new Set(claims).size, claims.length, where + ' a worker holds two tasks');
  const grid = gridFor(s.layout), seen = reachableFrom(grid, DOOR);
  const byFixture = new Map();
  for (const p of shelfPorts(s.layout)) byFixture.set(p.fixture, (byFixture.get(p.fixture) ?? false) || reaches(seen, p.x, p.z));
  for (const [id, ok] of byFixture) assert.ok(ok, `${where} ${id} cannot be reached from the door`);
}

const ACTIONS = [
  ['tick', 8, (s, r) => { for (let i = 0; i < 20 + Math.floor(r() * 200); i++) C.tick(s, 0.1); }],
  ['price', 2, (s, r) => C.setPrice(s, Math.floor(r() * 6), 25 * (2 + Math.floor(r() * 40)))],
  ['order', 2, (s, r) => C.placeOrder(s, [{ product: Math.floor(r() * 6), cases: 1 + Math.floor(r() * 2) }])],
  ['cancel', 1, s => { const o = s.orders.find(x => x.status === 'ordered'); if (o) C.cancelOrder(s, o.id); }],
  ['auto', 1, (s, r) => C.setAutoServe(s, r() < 0.7)],
  ['autoOrder', 1, (s, r) => C.setAutoOrder(s, Math.floor(r() * 6), { on: r() < 0.6, threshold: 8, cases: 1 })],
  ['hire', 1, s => { if (s.candidates[0]) hired(s, s.candidates[0].id); }],
  ['dismiss', 1, s => { const w = s.staff.find(x => !x.starter && x.status !== 'leaving'); if (w) C.dismiss(s, w.id); }],
  ['build', 1, (s, r) => { if (!C.beginBuild(s).ok) return; C.placeFixture(s, r() < 0.5 ? 'plant' : 'bench', { x: -6 + r() * 12, z: -5 + r() * 10, rot: r() < 0.5 ? 0 : 90 }); C.endBuild(s); }],
  ['restock', 1, s => { const f = s.layout.fixtures.find(x => x.kind === 'shelf'); if (f) C.requestRestock(s, f.id); }],
];
const pick = r => { const total = ACTIONS.reduce((n, a) => n + a[1], 0); let x = r() * total; for (const a of ACTIONS) if ((x -= a[1]) < 0) return a; return ACTIONS[0]; };

for (const seed of [11, 29, 404]) test(`seeded random play keeps the books (seed ${seed})`, () => {
  const r = rng(seed), store = memory();
  let s = createState({ seed, progress: { day: 2, cash: 30000, owned: [] } });
  check(s, 'start');
  const log = [];
  for (let day = 0; day < 3; day++) {
    for (let step = 0; step < 60 && !s.dayDone; step++) {
      const [name, , act] = pick(r);
      log.push(name);
      act(s, r);
      check(s, `day ${s.day} step ${step} after ${name} (${log.slice(-5).join(',')})`);
      // Sometimes the page reloads mid-day: carry on from the last save.
      if (r() < 0.05) { saveProgress(store, progressOf(s)); s = createState({ seed: seed + day, progress: loadProgress(store).progress }); check(s, 'after reload'); log.push('reload'); }
    }
    C.setAutoServe(s, true);
    for (let t = 0; t < 20000 && !s.dayDone; t++) C.tick(s, 0.1);
    assert.ok(s.dayDone, 'day finishes');
    for (let t = 0; t < 100; t++) C.tick(s, 0.1);
    const closed = C.closeDay(s);
    assert.ok(closed.ok, closed.reason);
    assert.ok(closed.events[0].summary.reconciles, 'day reconciles ' + JSON.stringify(closed.events[0].summary));
    check(s, 'closed');
    saveProgress(store, progressOf(s));
    C.startDay(s);
    check(s, 'next day');
  }
  assert.ok(log.length > 20);
});
