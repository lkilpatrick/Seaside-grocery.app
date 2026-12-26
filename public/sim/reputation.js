// Reputation (issue #15): how the town feels about the shop, shown as 1 to 5 seashells.
// It moves a little each day from what really happened to shoppers, never ends the game,
// and gently brings more (and bigger-basket) shoppers. Every effect is capped.
import { PRODUCTS } from './catalog.js';

// A new shop starts in the middle: 3 shells.
export const REP_START = 50;
// What makes a good day, out of 100. Weights are configurable and add up to 100.
export const REP_WEIGHTS = { found: 40, wait: 30, price: 20, service: 10 };
// How far the rating moves each day towards the day's score (at most REP_STEP_MAX either way).
export const REP_PULL = 0.35, REP_STEP_MAX = 10;
export const shellsFor = rep => Math.max(1, Math.min(5, Math.round(rep / 20)));
// A shopper "waited a long time" if they had used up more than half their patience by the time they paid.
export const LONG_WAIT = 0.5;

// What happened to one shopper, recorded when they pay or leave.
export function visitOf(sh, paid) {
  const feels = sh.feels ?? [];
  return {
    paid, found: paid && sh.skipped.length === 0,
    missing: sh.skipped.map(p => ({ product: p, reason: sh.skipReasons?.[p] ?? 'unavailable' })),
    waited: paid && sh.patience / sh.maxPatience < LONG_WAIT,
    priceOk: feels.length ? feels.every(f => f === 'bargain' || f === 'fair') : true,
    bargain: feels.includes('bargain'), dept: sh.items.length ? PRODUCTS[sh.items[0]].dept : null,
  };
}

// The day's score and its parts (each 0..1), from the shoppers' visits.
export function dayScore(visits, firstTryRate) {
  const n = visits.length;
  const part = {
    found: n ? visits.filter(v => v.found).length / n : 1,
    wait: n ? visits.filter(v => !v.waited).length / n : 1,
    price: n ? visits.filter(v => v.priceOk).length / n : 1,
    service: firstTryRate,
  };
  const score = Object.entries(REP_WEIGHTS).reduce((t, [k, w]) => t + w * part[k], 0);
  return { score: Math.round(score), part };
}
export function nextReputation(rep, score) {
  const step = Math.max(-REP_STEP_MAX, Math.min(REP_STEP_MAX, (score - rep) * REP_PULL));
  return Math.max(0, Math.min(100, Math.round(rep + step)));
}

// Demand: a better rating brings shoppers a little more often, with a little more to buy.
// demand is 0.85 at 0 reputation and 1.25 at 100.
export const demandFor = rep => 0.85 + 0.4 * (rep / 100);
export const extraItems = rep => (rep >= 70 ? 1 : 0);
export const extraGoal = rep => (rep >= 80 ? 2 : rep >= 60 ? 1 : 0);
export const extraShoppers = rep => (rep >= 80 ? 1 : 0);

// Three short reviews from real visits, and the one or two most useful things to improve.
const REVIEW = {
  found: { Bakery: 'Found everything! The bread smelled amazing.', Produce: 'Found everything, and the fruit looked so fresh!', Chilled: 'Found everything. Lovely cold milk!', Seafood: 'Found everything! Best fish in town.', Beach: 'Found everything for the beach!', Drinks: 'Found everything, and the drinks were nice and cold!', Pantry: 'Found everything. That honey!', default: 'Found everything I needed. Great shop!' },
  waited: 'Waited a long time at the register.',
  missing: p => 'I wanted ' + PRODUCTS[p].name.toLowerCase() + ' but there was none.',
  pricey: p => PRODUCTS[p].name + ' was a bit pricey.',
  bargain: 'Such good prices!',
  aquarium: 'Love the fish tank!',
};
export function reviewsFor(visits, owned = [], seed = 0) {
  const lines = [];
  const add = (stars, text) => { if (!lines.some(l => l.text === text)) lines.push({ stars, text }); };
  if (owned.includes('aquarium') && visits.length) add(5, REVIEW.aquarium);
  for (const v of visits) {
    if (v.missing.length) add(2, v.missing[0].reason === 'tooPricey' ? REVIEW.pricey(v.missing[0].product) : REVIEW.missing(v.missing[0].product));
    else if (v.waited) add(3, REVIEW.waited);
    else if (v.found) add(5, REVIEW.found[v.dept] ?? REVIEW.found.default);
    if (v.bargain) add(5, REVIEW.bargain);
  }
  // Show a mix: the first bad one (if any) and the best good ones.
  const bad = lines.filter(l => l.stars < 4), good = lines.filter(l => l.stars >= 4);
  const pick = [...good.slice(0, bad.length ? 2 : 3), ...bad.slice(0, 1)];
  return (pick.length ? pick : [{ stars: 4, text: 'A nice little shop by the sea.' }]).slice(0, 3);
}
const TIPS = {
  found: 'Keep shelves full: order more stock, or hire a stock clerk.',
  wait: 'Serve the line faster: turn on Auto serve, add a cashier, or get the fast scanner.',
  price: 'Some prices feel too high. Try lowering them a little.',
  service: 'Take your time with the checkout math: right first time earns more.',
};
export function suggestionsFor(part, today) {
  const missedMath = !today || today.firstTry < today.sales - today.auto;
  const tips = Object.entries(part).filter(([, v]) => v < 0.85)
    .sort((a, b) => (1 - b[1]) * REP_WEIGHTS[b[0]] - (1 - a[1]) * REP_WEIGHTS[a[0]])
    .map(([k]) => TIPS[k === 'service' && !missedMath ? 'wait' : k]);
  return [...new Set(tips)].slice(0, 2);
}

// ---- Upgrade effects, all in one place and all capped ----
export const CAPS = { patience: 1.5, tips: 1.6, walk: 1.5, serve: 2 };
export function modifiers(s, decorCount = 0) {
  const has = id => s.owned.includes(id);
  const patience = Math.min(CAPS.patience, (has('bunting') ? 1.3 : 1) * (1 + Math.min(0.15, 0.03 * decorCount)));
  return {
    patience,
    tips: Math.min(CAPS.tips, has('aquarium') ? 1.25 : 1),
    staffWalk: Math.min(CAPS.walk, has('sneakers') ? 1.15 : 1),
    playerWalk: Math.min(CAPS.walk, has('sneakers') ? 1.3 : 1),
    serve: Math.min(CAPS.serve, has('scanner') ? 1.3 : 1),
    storeroom: has('storeroom') ? 100 : 60,
  };
}
