// Practice mode (issue #16): checkout math with no timer, no shoppers waiting and no penalty.
// Three levels, each with a sticker for 5 right answers. Pure functions, so they can be tested.
import { PRODUCTS, money } from './catalog.js';
import { seedFrom } from './rng.js';

export const LEVELS = [
  { id: 'one', name: 'One thing', emoji: '🍎', sticker: '⭐', desc: 'What is the price?' },
  { id: 'total', name: 'Add it up', emoji: '🧺', sticker: '🐚', desc: 'Add two or three prices together.' },
  { id: 'change', name: 'Give change', emoji: '💵', sticker: '🐬', desc: 'How much change from the cash?' },
];
export const TO_STICKER = 5;
const BASIC = PRODUCTS.filter(p => !p.unlockedBy);

// A small seeded random generator, so each question can be made again from its seed.
function rng(seed) { let h = seedFrom(String(seed)); return () => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ (h >>> 15), h | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Makes a question: { level, items, total, paid?, answer (cents), prompt }.
export function makeQuestion(level, seed) {
  const r = rng(level + ':' + seed), pick = () => BASIC[Math.floor(r() * BASIC.length)];
  const n = level === 'one' ? 1 : 2 + Math.floor(r() * 2);
  const items = Array.from({ length: n }, pick);
  const total = items.reduce((t, p) => t + p.price, 0);
  if (level !== 'change') return { level, items, total, answer: total, prompt: level === 'one' ? 'How much is the ' + items[0].name.toLowerCase() + '?' : 'What is the total?' };
  // Cash: the next note up ($5, $10, $20 or $50), so there is always change to give.
  const paid = [500, 1000, 2000, 5000].find(v => v > total);
  return { level, items, total, paid, answer: paid - total, prompt: 'The total is ' + money(total) + '. They pay ' + money(paid) + '. How much change?' };
}
// Reads "3.75", "$3.75", "3,75" or "375c"-free whole dollars; returns cents or null.
export function readAnswer(text) {
  const t = String(text).trim().replace('$', '').replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
// A gentle hint after a wrong answer (never a penalty).
export function hintFor(q) {
  if (q.level === 'one') return 'Look at the price tag: ' + q.items[0].emoji + ' costs ' + money(q.items[0].price) + '.';
  if (q.level === 'total') return 'Add one at a time: ' + q.items.map(p => money(p.price)).join(' + ') + '.';
  return 'Count up from ' + money(q.total) + ' to ' + money(q.paid) + '.';
}
// Progress is a count of right answers per level; a sticker at 5. Kept on this device only.
export function addRight(progress, level) {
  const next = { ...progress, [level]: Math.min(99, (progress?.[level] ?? 0) + 1) };
  return { progress: next, newSticker: (progress?.[level] ?? 0) < TO_STICKER && next[level] >= TO_STICKER };
}
export const stickers = progress => LEVELS.filter(l => (progress?.[l.id] ?? 0) >= TO_STICKER).map(l => l.sticker);
