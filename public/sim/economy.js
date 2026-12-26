// The shop's money story (issue #14): prices, wages, the cost of things sold, and the day report.
// Every amount is a whole number of cents.
//
// Balancing constants (tuned with the seeded 5-day test in test/economy.test.mjs):
// - Wholesale costs are about 55% of the suggested price, so each sale keeps about 45%.
// - Helpers cost WAGE_PER_MINUTE of game time they are in the shop (Pip, the starter, is free).
//   A day lasts about 3 to 4 game minutes, so a helper costs roughly $2 a day.
// - With Pip and one stock clerk and normal play, a shop makes $20 to $40 a day on Days 1 to 5:
//   enough to build a new shelf ($30) about every 2 days.
import { PRODUCTS } from './catalog.js';

export const PRICE_STEP = 25;
// Prices can go from half to double the suggested price.
export function priceRange(p) {
  const base = PRODUCTS[p].price;
  return { min: Math.max(PRICE_STEP, Math.round(base * 0.5 / PRICE_STEP) * PRICE_STEP), max: Math.round(base * 2 / PRICE_STEP) * PRICE_STEP, suggested: base };
}
export const priceOf = (s, p) => s.prices?.[PRODUCTS[p].id] ?? PRODUCTS[p].price;
// How a shopper feels about a price, compared with the suggested price.
// Too pricey (more than 1.5×) and they leave it on the shelf, and say so.
export function reactionTo(s, p, price = priceOf(s, p)) {
  const r = price / PRODUCTS[p].price;
  return r <= 0.9 ? 'bargain' : r <= 1.15 ? 'fair' : r <= 1.5 ? 'pricey' : 'tooPricey';
}
export const REACTION = { bargain: '😍', fair: '🙂', pricey: '😬', tooPricey: '🙅' };

// Wages, in cents per game minute in the shop.
export const WAGE_PER_MINUTE = { cashier: 60, clerk: 50 };
export const DAY_MINUTES = 3.5;
export const wageRate = w => (w.starter ? 0 : WAGE_PER_MINUTE[w.role] ?? 0);
export const wageOf = w => Math.round(wageRate(w) * (w.shift ?? 0) / 60);
export const dailyWage = role => Math.round(WAGE_PER_MINUTE[role] * DAY_MINUTES);
// Wages earned so far today (shown live; paid at closing time).
export const wagesSoFar = s => s.staff.reduce((n, w) => n + (w.status === 'leaving' ? 0 : wageOf(w)), 0) + (s.today.departedWages ?? 0);

// A guide reward can arrive as part of closing. Keep the report, the banked
// balance and the check in sync without counting gifts as operating profit.
export function reconcileCash(s, summary) {
  summary.guide = s.today.guide ?? 0;
  summary.endCash = summary.cashAfter = s.cash;
  const moneyIn = summary.earn + summary.tips + summary.guide;
  const moneyOut = summary.supplies + summary.building + summary.upgrades + summary.wages;
  summary.reconciles = summary.startCash + moneyIn - moneyOut === summary.endCash;
}

// ---- Cost of goods sold: weighted average cost per product ----
// Each product keeps a pool of units and their total cost. Buying adds to it; selling takes
// units out at the pool's average cost. Supplier prices don't change (yet), so the average is
// simply the wholesale cost, but the pool keeps it right if they ever do.
export function initPool(s, counts) {
  s.costPool = {};
  for (const p of PRODUCTS) { const n = counts[p.id] ?? 0; s.costPool[p.id] = { units: n, value: n * p.cost }; }
}
export function addToPool(s, p, units, unitCost) {
  const k = PRODUCTS[p].id, pool = (s.costPool[k] ??= { units: 0, value: 0 });
  pool.units += units; pool.value += units * unitCost;
}
export function takeFromPool(s, p, units) {
  const k = PRODUCTS[p].id, pool = (s.costPool[k] ??= { units: 0, value: 0 });
  if (pool.units <= 0) return units * PRODUCTS[p].cost;
  const cost = Math.round(pool.value * Math.min(units, pool.units) / pool.units) + Math.max(0, units - pool.units) * PRODUCTS[p].cost;
  pool.value = Math.max(0, pool.value - cost); pool.units = Math.max(0, pool.units - units);
  return cost;
}

// ---- Helping hand: the shop can never get stuck ----
// If a new day starts with less than $10 to spend and fewer than 12 things to sell, Harbor
// Wholesale gives a free box of the cheapest product with a shelf (at most once every 3 days).
export const RESCUE = { cash: 1000, units: 12, gift: 12, everyDays: 3 };
