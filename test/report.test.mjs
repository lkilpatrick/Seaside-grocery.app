import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkoutRows } from '../public/ui/day-end.js';
import { suggestionsFor } from '../public/sim/reputation.js';

test('manual results use only the questions answered, with staff speed shown separately', () => {
  const rows = counts => Object.fromEntries(checkoutRows(counts));
  assert.deepEqual(rows({ sales:4, auto:2, autoGood:2, firstTry:1, best:1 }), {
    'Customers served':'4', 'You got it right first time':'1 of 2', 'Your best streak':'1', 'Your team served quickly':'2 of 2',
  });
  assert.deepEqual(rows({ sales:6, auto:6, autoGood:5, firstTry:0, best:0 }), {
    'Customers served':'6', 'Your team served quickly':'5 of 6',
  });
  assert.deepEqual(rows({ sales:3, auto:0, autoGood:0, firstTry:3, best:3 }), {
    'Customers served':'3', 'You got it right first time':'3 of 3', 'Your best streak':'3',
  });
  assert.deepEqual(rows({ sales:0, auto:0 }), { 'Customers served':'0' });
});

test('advice distinguishes a slow team from a missed math question', () => {
  const scores = { found:1, wait:0.6, price:1, service:0.6 };
  const tips = suggestionsFor(scores, { sales:6, auto:5, firstTry:1 });
  assert.equal(tips.length, 1);
  assert.match(tips[0], /cashier/);
  assert.ok(suggestionsFor(scores, { sales:6, auto:1, firstTry:2 }).some(t => /math/.test(t)));
});

test('reviews use actual goods, rotate with the day and explain price refusals', async () => {
  const { visitOf, reviewsFor } = await import('../public/sim/reputation.js');
  const visit = items => visitOf({ items, skipped:[], patience:100, maxPatience:100 }, true);
  const peas = reviewsFor([visit([4])])[0].text;
  assert.match(peas, /peas/i);
  assert.doesNotMatch(peas, /honey/i);
  const list = [visit([1,2])];
  assert.match(reviewsFor(list, [], 1)[0].text, /milk/);
  assert.match(reviewsFor(list, [], 2)[0].text, /bread/);
  const today = { sales:0, firstTry:0, auto:0, visits:[{missing:[{product:3, reason:'tooPricey'}]}] };
  const tips = suggestionsFor({found:0, price:0, wait:1, service:1}, today);
  assert.equal(tips.length, 1);
  assert.match(tips[0], /prices/);
  today.visits[0].missing.push({product:2, reason:'outOfStock'});
  assert.ok(suggestionsFor({found:0, price:0}, today).some(t => /stock/.test(t)));
});
