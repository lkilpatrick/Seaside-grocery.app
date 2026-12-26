// The guide (issue #16): a friendly pelican who teaches one thing at a time.
// Objectives are data: each has a short sentence, the button to highlight, the earliest day,
// how it is completed (from real game events), and an optional small reward.
// Progress is saved; a reward is only ever paid once; the whole guide can be skipped or replayed.

import { reconcileCash } from './economy.js';

export const GUIDE_NAME = 'Pelly';
export const GUIDE_COLORS = ['#f4f1ea', '#f7d67f', '#8fd3c7', '#f4a6c0', '#b79bda'];
export const GUIDE_HATS = ['none', 'captain', 'sun', 'crown', 'bucket'];

// done(e, s): true when this event completes the objective. Signals from the view (looking around,
// selecting a shelf) arrive as { type: 'signal', name } through the noteGuide command.
export const OBJECTIVES = [
  { id: 'look', day: 1, text: 'Welcome to your shop! Drag to look around.', done: e => e.type === 'signal' && e.name === 'looked' },
  { id: 'shelf', day: 1, text: 'Tap a shelf to see what is on it.', highlight: 'canvas', done: e => e.type === 'signal' && e.name === 'shelf' },
  { id: 'help', day: 1, text: 'A shopper needs something. Tap Pick 1 to help them.', done: e => e.type === 'collected' },
  { id: 'serve', day: 1, text: 'Tap the register, then Serve customer. Add up the prices!', done: e => e.type === 'sale' && !e.auto },
  // Points at the one-tap Auto serve button by the speed button (finding it on the register card was hard on an iPad).
  { id: 'auto', day: 1, text: 'Tap the glowing Auto serve button. Pip will help!', highlight: '#auto-serve', done: e => e.type === 'autoServe' && e.on, reward: 200 },
  { id: 'possess', day: 1, text: 'Tap Pip, then Take control. You can be Pip!', done: e => e.type === 'possessed' },
  // As Pip there is something to try before going back (playtest: Pelly said to leave at once).
  { id: 'return', day: 1, text: "You're Pip! Tap Checkout to serve someone, then tap Return to manager.", highlight: '#view-toggle', done: e => e.type === 'possessionEnded' && e.reason === 'returned' },
  // With Auto serve on Pip serves the line; the player's job is helping shoppers find things.
  { id: 'closeDay', day: 1, text: s => s.register?.auto ? 'Help shoppers find their things. Pip will serve them!' : 'Serve everyone to finish the day!', done: e => e.type === 'dayClosed' },
  { id: 'hire', day: 2, text: 'Tap Staff, interview someone, and hire a stock clerk.', highlight: '#staff-btn', done: e => e.type === 'staffHired' && e.worker.role === 'clerk' },
  { id: 'restock', day: 2, text: 'Tap a shelf that is not full, then press Restock now.', done: e => e.type === 'restockRequested' || (e.type === 'restocked' && !e.worker) },
  { id: 'order', day: 2, text: 'Tap Order and buy a box from Harbor Wholesale.', highlight: '#order-btn', done: e => e.type === 'orderPlaced' && !e.auto, reward: 300 },
  { id: 'build', day: 3, text: 'Tap Build and add a plant or a bench.', highlight: '#build-btn', done: e => e.type === 'fixturePlaced', reward: 500 },
  { id: 'profit', day: 3, text: 'Make a profit today: sell more than things cost!', done: e => e.type === 'dayClosed' && e.summary.operating > 0 },
  { id: 'expand', day: 3, text: 'Tap a For sale plot to make your shop bigger.', done: e => e.type === 'plotBought', reward: 1000 },
  { id: 'rating', day: 4, text: 'Make shoppers happy and reach 4 seashells!', highlight: '#rating-btn', done: e => e.type === 'dayClosed' && e.summary.shellsAfter >= 4, reward: 1000 },
];
// Which buttons the guide has introduced (earlier ones stay hidden in a brand new shop).
export const TOOL_INTRO = { staff: 'possess', order: 'order', build: 'build' };

export function newGuide() { return { done: [], skipped: false, name: GUIDE_NAME, color: GUIDE_COLORS[0], hat: 'captain' }; }
export function loadGuide(saved, isNewShop) {
  const g = newGuide();
  if (!saved || typeof saved !== 'object') {
    // Shops from before the guide already know the basics: start them at what is new.
    if (!isNewShop) g.done = OBJECTIVES.filter(o => o.day === 1).map(o => o.id);
    return g;
  }
  const ids = new Set(OBJECTIVES.map(o => o.id));
  g.done = [...new Set((Array.isArray(saved.done) ? saved.done : []).filter(id => ids.has(id)))];
  g.paid = [...new Set((Array.isArray(saved.paid) ? saved.paid : []).filter(id => ids.has(id)))];
  g.skipped = saved.skipped === true;
  if (typeof saved.name === 'string') g.name = cleanName(saved.name) || GUIDE_NAME;
  if (GUIDE_COLORS.includes(saved.color)) g.color = saved.color;
  if (GUIDE_HATS.includes(saved.hat)) g.hat = saved.hat;
  return g;
}
export const cleanName = n => String(n).replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 12);
export const guideForSave = g => ({ done: [...g.done], paid: [...(g.paid ?? [])], skipped: g.skipped, name: g.name, color: g.color, hat: g.hat });

// The objective to show now: the first one not done whose day has come. None if skipped.
// An objective's sentence (some depend on the shop, like whether Auto serve is on).
export const objectiveText = (o, s) => typeof o.text === 'function' ? o.text(s) : o.text;
export function currentObjective(s) {
  const g = s.guide;
  if (!g || g.skipped) return null;
  return OBJECTIVES.find(o => !g.done.includes(o.id) && s.day >= o.day) ?? null;
}
export const toolShown = (s, tool) => !s.guide || s.guide.skipped || s.guide.done.includes(TOOL_INTRO[tool]) || currentObjective(s)?.id === TOOL_INTRO[tool]
  || (tool === 'staff' && s.staff.length > 1) || (tool === 'order' && s.orders.length > 0) || (tool === 'build' && s.layout.fixtures.some(f => f.day > 0));

// Look at events from a command; complete the current objective if one of them does it.
// Rewards go straight into the shop's (saved) money, once.
export function guideStep(s, events) {
  const out = [];
  for (let guard = 0; guard < 3; guard++) {
    const o = currentObjective(s);
    if (!o || !events.some(e => o.done(e, s))) break;
    s.guide.done.push(o.id);
    const paidBefore = (s.guide.paid ?? []).includes(o.id);
    if (o.reward && !paidBefore) {
      s.cash += o.reward; s.banked += o.reward; s.today.guide = (s.today.guide ?? 0) + o.reward;
      const closing = events.find(e => e.type === 'dayClosed');
      if (closing) reconcileCash(s, closing.summary);
    }
    out.push({ type: 'objectiveDone', objective: o, reward: paidBefore ? 0 : (o.reward ?? 0), next: currentObjective(s) });
  }
  return out;
}
