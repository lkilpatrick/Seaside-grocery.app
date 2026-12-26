// Issue #19: every released save format loads, saves are verified with a backup,
// and the shop postcard (export/import) round-trips without touching the current shop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hired } from './interview.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { createState, progressOf, commands as C, stockTotals } from '../public/sim/index.js';
import { loadProgress, saveProgress, lastSaved, exportShop, importShop, migrate, MIGRATIONS, KEY, KEY_BACKUP, KEY_V1, POSTCARD_MAX } from '../public/sim/save.js';
import { STATE_VERSION } from '../public/sim/state.js';

const memory = (initial = {}) => ({ data: { ...initial }, getItem(k) { return k in this.data ? this.data[k] : null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const dir = new URL('./fixtures/', import.meta.url);
const fixtures = readdirSync(dir).filter(f => /^save-v[\d.]+\.json$/.test(f)).map(f => JSON.parse(readFileSync(new URL(f, dir))));
const balanced = s => { const t = stockTotals(s); assert.equal(t.delivered, t.storeroom + t.shelves + t.inTransit + t.sold, JSON.stringify(t)); };

test('there is a fixture for the first save format and for recent releases', () => {
  const releases = fixtures.map(f => f.release);
  for (const r of ['v0.3.0', 'v0.8.0', 'v0.14.0', 'v0.18.0']) assert.ok(releases.includes(r), r);
  // Every format below the current one has a migration step.
  for (let v = 1; v < STATE_VERSION; v++) assert.equal(typeof MIGRATIONS[v], 'function', 'migration from ' + v);
});

for (const f of fixtures) test(`a ${f.release} save loads, keeps its money and upgrades, plays a day and saves again`, () => {
  const store = memory({ [f.key ?? KEY]: JSON.stringify(f.save) });
  const { progress, source } = loadProgress(store);
  assert.equal(source, f.key === KEY_V1 ? 'v1' : 'v2');
  assert.equal(progress.day, f.save.day);
  assert.equal(progress.cash, f.save.cash);
  assert.deepEqual(progress.owned, f.save.owned);
  const s = createState({ seed: 7, progress });
  assert.equal(s.cash, f.save.cash);
  balanced(s);
  C.setAutoServe(s, true);
  for (let t = 0; t < 15000 && !s.dayDone; t++) C.tick(s, 0.1);
  assert.ok(s.dayDone, 'the day can be finished');
  C.closeDay(s); C.startDay(s);
  balanced(s);
  assert.ok(saveProgress(store, progressOf(s)).ok);
  const again = loadProgress(store);
  assert.equal(again.source, 'v2');
  assert.deepEqual(again.progress, progressOf(s));
});

test('migrations reject what they cannot read instead of guessing', () => {
  for (const bad of [null, 'text', [], { version: 0, day: 1 }, { version: 99, day: 1, cash: 1 }, { version: 1.5 }]) assert.equal(migrate(bad), null, JSON.stringify(bad));
  const store = memory({ [KEY]: JSON.stringify({ version: 99, day: 4, cash: 100 }) });
  assert.equal(loadProgress(store).source, 'corrupt', 'a save from a newer game is not overwritten');
});

test('saves count up a revision, keep the previous good save as a backup, and record the time', () => {
  const store = memory();
  const s = createState({ seed: 1, progress: { day: 2, cash: 5000, owned: [] } });
  assert.equal(lastSaved(store), null);
  const a = saveProgress(store, progressOf(s), 1000);
  s.banked = 6000; s.cash = 6000;
  const b = saveProgress(store, progressOf(s), 2000);
  assert.deepEqual([a.rev, b.rev], [1, 2]);
  assert.deepEqual(lastSaved(store), { rev: 2, savedAt: 2000 });
  assert.equal(JSON.parse(store.data[KEY_BACKUP]).cash, 5000);
  // A damaged main save loads from the backup; the next save keeps counting.
  store.data[KEY] = '{"version":2,"day":';
  const { progress, source } = loadProgress(store);
  assert.equal(source, 'backup');
  assert.equal(progress.cash, 5000);
  assert.equal(saveProgress(store, progress, 3000).rev, 2);
});

test('a save that does not read back puts the old one back; a full disk keeps the old save', () => {
  const s = createState({ seed: 1, progress: { day: 3, cash: 4200, owned: [] } });
  const store = memory();
  saveProgress(store, progressOf(s));
  const before = store.data[KEY];
  // Storage that quietly cuts what it is given.
  const cutting = { ...store, data: store.data, getItem: store.getItem, removeItem: store.removeItem, cut: true, setItem(k, v) { this.data[k] = k === KEY && this.cut ? String(v).slice(0, 20) : String(v); if (k === KEY) this.cut = false; } };
  assert.deepEqual(saveProgress(cutting, progressOf(s)), { ok: false, reason: 'storage' });
  assert.equal(store.data[KEY], before);
  // Storage that is full.
  const full = { ...memory({ [KEY]: before }), setItem() { throw new DOMException('full', 'QuotaExceededError'); } };
  assert.deepEqual(saveProgress(full, progressOf(s)), { ok: false, reason: 'storage' });
  assert.equal(full.data[KEY], before);
});

test('mid-delivery, mid-restock and mid-checkout: reload and finish, and nothing happens twice', () => {
  const store = memory();
  const s = createState({ seed: 'reload', progress: { day: 3, cash: 20000, owned: [] } });
  // Hire a clerk and order milk: the order is paid now and saved straight away.
  const clerk = s.candidates.find(c => c.role === 'clerk') ?? Object.assign(s.candidates[0], { role: 'clerk' });
  hired(s, clerk.id);
  assert.ok(C.placeOrder(s, [{ product: 2, cases: 2 }]).ok);
  const paid = s.banked;
  saveProgress(store, progressOf(s));
  // Sell for a while (a checkout may be half done), then "close the tab" before the truck arrives.
  C.setAutoServe(s, true);
  for (let t = 0; t < 100; t++) C.tick(s, 0.1);
  assert.equal(s.orders.length, 1, 'still on its way');
  const a = createState({ seed: 'reload', progress: loadProgress(store).progress });
  assert.equal(a.banked, paid, 'the order is not charged again');
  assert.equal(a.orders.length, 1, 'the order is still coming');
  assert.equal(a.checkout, null, 'no half-finished checkout comes back');
  assert.deepEqual(a.tasks, [], 'no stale task claims');
  // The delivery arrives once, is saved, and a second reload does not deliver it again.
  const delivered = [];
  C.setAutoServe(a, true);
  for (let t = 0; t < 3000 && !delivered.length; t++) delivered.push(...C.tick(a, 0.1).events.filter(e => e.type === 'delivered'));
  assert.equal(delivered.length, 1);
  saveProgress(store, progressOf(a));
  const milkAfter = a.bankedStock.storeroom.milk;
  const b = createState({ seed: 'reload', progress: loadProgress(store).progress });
  assert.deepEqual(b.orders.map(o => o.status), ['delivered'], 'kept as history, not open');
  assert.equal(b.stock.storeroom.milk, milkAfter, 'delivered milk is kept, once');
  let again = 0;
  for (let t = 0; t < 600; t++) again += C.tick(b, 0.1).events.filter(e => e.type === 'delivered').length;
  assert.equal(again, 0);
  balanced(b);
});

test('a shop postcard round-trips the whole shop, with no device details', () => {
  const s = createState({ seed: 3, progress: { day: 5, cash: 12345, owned: ['freezer'] } });
  C.setPrice(s, 2, 300);
  const text = exportShop(progressOf(s), Date.UTC(2026, 11, 4));
  const card = JSON.parse(text);
  assert.deepEqual(Object.keys(card), ['kind', 'version', 'exportedAt', 'shop']);
  assert.ok(!/userAgent|navigator|email|\blocation\b|\bip\b|device/i.test(text));
  const back = importShop(text);
  assert.ok(back.ok);
  assert.deepEqual(back.progress, progressOf(s));
  assert.ok(text.length < 20000);
});

test('a bad postcard is refused with a kind message and the current shop is untouched', () => {
  const store = memory();
  const s = createState({ seed: 3, progress: { day: 2, cash: 999, owned: [] } });
  saveProgress(store, progressOf(s));
  const before = JSON.stringify(store.data);
  const good = JSON.parse(exportShop(progressOf(s)));
  const cases = [
    ['not json', 'not a shop postcard'],
    [JSON.stringify({ hello: 1 }), 'not a shop postcard'],
    [JSON.stringify({ ...good, version: STATE_VERSION + 1 }), 'newer version'],
    [JSON.stringify({ ...good, shop: { ...good.shop, cash: -5 } }), 'damaged'],
    [JSON.stringify({ ...good, shop: { ...good.shop, day: '<script>alert(1)</script>' } }), 'damaged'],
    ['x'.repeat(POSTCARD_MAX + 1), 'too big'],
    [42, 'not a shop postcard'],
  ];
  for (const [input, words] of cases) {
    const r = importShop(input);
    assert.equal(r.ok, false);
    assert.match(r.reason, new RegExp(words));
  }
  // Unknown extra fields (even code-looking text) are dropped, never kept or run.
  const sneaky = importShop(JSON.stringify({ ...good, shop: { ...good.shop, onload: 'alert(1)', __proto__x: 1 } }));
  assert.ok(sneaky.ok);
  assert.equal('onload' in sneaky.progress, false);
  assert.equal(JSON.stringify(store.data), before);
});

test('"last saved" reads like a person would say it', async () => {
  const { ago } = await import('../public/shop-file.js');
  const now = 10_000_000;
  assert.equal(ago(now - 5000, now), 'just now');
  assert.equal(ago(now - 60_000, now), '1 minute ago');
  assert.equal(ago(now - 7 * 60_000, now), '7 minutes ago');
  assert.equal(ago(now - 3 * 3600_000, now), '3 hours ago');
  assert.equal(ago(now - 30 * 3600_000, now), 'yesterday');
  assert.equal(ago(now - 9 * 86400_000, now), '9 days ago');
  assert.equal(ago(undefined, now), null);
});

test('Day 22 shop with a fish tank keeps its shelves, stock and extra checkout through a postcard', () => {
  const s = createState({ seed:123, progress: { day:23, cash:23396, plots:['annex','dock','garden'],
    owned:['scanner','sneakers','freezer','bookcorner','aquarium','bunting','storeroom','bell'],
    layout:{ nextId:13, fixtures:[
      ['shelf0',-5,0,2], ['shelf1',-5,3.6,1], ['shelf2',-1,0,3], ['decor6',5.5,4.5],
      ['shelf7',10.5,2,7], ['checkout8',10.5,-2], ['shelf9',-2,10,8], ['shelf10',4.5,1.5,9],
      ['shelf11',-5,10,4], ['shelf12',8,4,17],
    ].map(([id,x,z,product]) => ({ id, x, z, product, kind:id.startsWith('shelf')?'shelf':id==='decor6'?'plant':'checkout', rot:0, day:1 })) },
    stock:{ empty:['shelf12-l0-w0','shelf9-l0-e1'], storeroom:{fish:12}, sold:502 },
    staff:[{ id:'s3', name:'Tilly', role:'cashier', trait:'strong', station:'checkout8' }],
  } });
  assert.equal(s.layout.fixtures.length, 13);
  const store = memory();
  assert.ok(saveProgress(store, progressOf(s)).ok);
  const file = exportShop(loadProgress(store).progress);
  const back = createState({ progress:importShop(file).progress });
  assert.equal(back.layout.fixtures.length, 13);
  assert.equal(back.layout.fixtures.find(f => f.id === 'shelf12').product, 17);
  assert.equal(back.staff.find(w => w.name === 'Tilly').station, 'checkout8');
  assert.deepEqual(back.stock.empty, ['shelf12-l0-w0','shelf9-l0-e1']);
  assert.equal(back.stock.storeroom.fish, 12);
  assert.deepEqual(progressOf(back).layout, progressOf(s).layout);
});

test('an expanded shop can save over 200 empty slots without creating free stock', () => {
  const s = createState({ seed:123, progress:{day:26, cash:90000, owned:['freezer'], plots:['annex','dock','garden'], guide:{skipped:true}} });
  C.beginBuild(s);
  for (const [x,z] of [[-6,10],[-3,10],[0,10],[3,10],[6,10],[9,10],[12,10],[9,5],[12,5],[6,1],[9,1],[12,1]]) {
    const r = C.placeFixture(s, 'shelf', {x,z,product:17});
    assert.ok(r.ok,r.reason);
  }
  C.endBuild(s);
  assert.equal(s.stock.empty.length, 216);
  const store = memory();
  assert.ok(saveProgress(store, progressOf(s)).ok);
  const b = createState({ progress:importShop(exportShop(loadProgress(store).progress)).progress });
  assert.deepEqual(b.stock.empty, s.stock.empty);
  assert.deepEqual(stockTotals(b), stockTotals(s));
  assert.equal(b.cash, s.cash);
});
