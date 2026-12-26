import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  commands as C, createState, progressOf, todaysStamp, stampGoals, STAMPS, allSlots, takenSlots,
} from '../public/sim/index.js';
import { exportShop, importShop } from '../public/sim/save.js';

function shop(extra = {}) {
  return createState({seed:123, progress:{day:5, cash:50000, owned:[], guide:{skipped:true}, ...extra}});
}
function close(s) {
  s.dayDone = true;
  const result = C.closeDay(s);
  assert.ok(result.ok);
  return result.events[0].summary;
}
const postcard = s => createState({progress:importShop(exportShop(progressOf(s))).progress});

test('stamp book waits for Day 5 and never competes with a guide lesson', () => {
  assert.deepEqual(stampGoals(shop({day:4})), []);
  assert.deepEqual(stampGoals(shop({guide:{skipped:false,done:[]}})), []);
  const s = shop();
  assert.equal(stampGoals(s).length, 6);
  assert.equal(todaysStamp(s).id, 'dolphin');
  assert.equal(C.chooseStamp(s, 'bogus').ok, false);
  assert.ok(C.chooseStamp(s, 'crab').ok);
  assert.equal(todaysStamp(postcard(s)).id, 'crab');
  assert.ok(C.replayGuide(s).ok);
  assert.equal(todaysStamp(s), undefined);
});

test('only paid handoffs count and bargains use the actual receipt price', () => {
  const s = shop();
  C.newCustomer(s);
  const sh = s.shoppers[0];
  sh.items = [0,1,2]; sh.todo = [...sh.items];
  const pick = product => {
    const slot = allSlots(s.layout).find(slot => slot.product === product && !takenSlots(s).has(slot.id));
    assert.ok(C.collect(s, slot.id).ok);
  };
  for (const [i, price] of [[0,100],[1,200],[2,300]]) {
    assert.ok(C.setPrice(s,i,price).ok);
    pick(i);
  }
  assert.ok(C.undo(s).ok);
  pick(2);
  assert.ok(C.setPrice(s,2,350).ok);
  assert.equal(s.today.helped, 0);
  assert.equal(s.today.bargains, 0);
  assert.ok(C.openCheckout(s, {payment:'card'}).ok);
  assert.ok(C.submitAnswer(s,'6.00').ok);
  const values = Object.fromEntries(stampGoals(s).map(g => [g.id,g.value]));
  assert.deepEqual(values, { dolphin:1, crab:3, seal:1, octopus:1, turtle:3, fish:3 });
  assert.ok(C.chooseStamp(s,'fish').ok);
  assert.equal(todaysStamp(s).ready, true);
  const reload = postcard(s);
  assert.deepEqual(reload.stamps.earned, []);
  assert.equal(todaysStamp(reload).value, 0);
  assert.equal(close(s).stamp.ready, true);
  assert.equal(C.closeDay(s).ok, false);
  assert.deepEqual(postcard(s).stamps.earned, ['fish']);
  assert.ok(C.startDay(s).ok);
  assert.equal(C.chooseStamp(s,'fish').ok, false);
  assert.equal(s.today.helped, 0);
  assert.equal(s.today.bargains, 0);
});

test('one stamp per day, a fresh page for every six, and no lost money for a missed goal', () => {
  const s = shop(), cash = s.cash;
  assert.equal(close(s).stamp.ready, false);
  assert.equal(s.cash, cash);
  assert.ok(C.startDay(s).ok);
  for (let page = 1; page <= 4; page++) {
    for (const [i,g] of STAMPS.entries()) {
      assert.ok(C.chooseStamp(s, g.id).ok);
      const t = s.today;
      t.visits = Array.from({length:8}, () => ({found:true,paid:true,waited:false,priceOk:true,missing:[]}));
      Object.assign(t, {sales:8, firstTry:8, helped:6, bargains:6, units:{milk:1,bread:1,apples:1}});
      const stamp = close(s).stamp;
      assert.equal(stamp.page, page);
      assert.equal(stamp.ready, true);
      assert.equal(stamp.collected.length, i+1);
      assert.equal(s.stamps.pages, page-1+Number(i===5));
      assert.ok(C.startDay(s).ok);
    }
    assert.deepEqual(s.stamps.earned, []);
    assert.equal(postcard(s).stamps.pages, page);
    assert.ok(Math.max(...stampGoals(s).map(g => g.target)) <= 8);
  }
});

test('bad or repeated stamp ids cannot break a returning shop', () => {
  const s = shop({ stamps:{pages:-1, earned:['crab','crab','not-an-id'], choice:'crab'} });
  assert.deepEqual(s.stamps, { pages:0, earned:['crab'], choice:null });
  assert.deepEqual(postcard(s).stamps, s.stamps);
});
