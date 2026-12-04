// One authoritative clock. Real frame time is fed in, and the simulation
// advances in fixed steps so results do not depend on frame rate.
export function createClock({ step = 0.1, maxCatchUp = 0.5 } = {}) {
  return { step, maxCatchUp, carry: 0, paused: false };
}
// Calls update(step) zero or more times. Long gaps (a background tab, a slow
// phone) are capped at maxCatchUp seconds so nothing jumps.
export function advanceClock(clock, realSeconds, update) {
  if (clock.paused || !(realSeconds > 0)) return 0;
  clock.carry += Math.min(realSeconds, clock.maxCatchUp);
  let steps = 0;
  while (clock.carry >= clock.step - 1e-9) {
    clock.carry -= clock.step;
    update(clock.step);
    steps++;
  }
  return steps;
}
