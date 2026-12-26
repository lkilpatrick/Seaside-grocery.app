// Public surface of the simulation.
export * from './catalog.js';
export * from './layout.js';
export * from './state.js';
import * as raw from './commands.js';
import { guideStep } from './guide.js';
// Every command's events also go past the guide (issue #16), so objectives follow real play.
export const commands = Object.fromEntries(Object.entries(raw).map(([k, f]) => [k, typeof f !== 'function' ? f : (s, ...a) => {
  const r = f(s, ...a);
  if (r && r.ok && Array.isArray(r.events) && r.events.length && s && s.guide) r.events.push(...guideStep(s, r.events));
  return r;
}]));
export { createClock, advanceClock } from './clock.js';
export { nextRandom, seedFrom } from './rng.js';
export { loadProgress, saveProgress, resetProgress } from './save.js';
export * from './nav.js';
export * from './staff.js';
export * from './stock.js';
export * from './supply.js';
export * from './economy.js';
export * from './reputation.js';
export * from './guide.js';
export * from './rest.js';
export { STAMPS, stampGoals, todaysStamp } from './stamps.js';
