// Google Analytics events. The tag itself is in the <head> of index.html and game.html, which only
// load Google's script on seaside-grocery.app (never on localhost or in browser tests).
// Events carry game counts and choices only: never a shopper's or helper's name, a typed answer,
// or anything about the player. Offline, or with the script blocked, nothing is sent and nothing breaks.
import { OBJECTIVES } from './sim/guide.js';

export function track(name, params = {}) {
  try { if (typeof window.gtag === 'function') window.gtag('event', name, params); } catch (_) {}
}

// Turns a simulation event (see sim/commands/) into an Analytics event, if it is one we count.
export function trackSim(e) {
  switch (e.type) {
    case 'sale': if (!e.auto) track('checkout_math', { result: 'right', first_try: !!e.first, streak: e.streak ?? 0 }); break;
    case 'wrongAnswer': track('checkout_math', { result: 'wrong', attempts: e.attempts ?? 1 }); break;
    case 'dayClosed': { const s = e.summary || {}; track('level_end', { level_name: 'day_' + s.day, success: true, day: s.day, stars: s.stars, customers: s.sales }); break; }
    case 'staffHired': track('staff_hired', { role: e.worker?.role }); break;
    case 'orderPlaced': if (!e.auto) track('stock_ordered', { boxes: (e.order?.lines || []).reduce((n, l) => n + (l.cases || 0), 0) }); break;
    case 'fixturePlaced': track('build_placed', { kind: e.fixture?.kind }); break;
    case 'plotBought': track('room_bought', { plot: e.id }); break;
    case 'upgradeBought': track('upgrade_bought', { upgrade: e.id }); break;
    case 'autoServe': track('auto_serve', { on: !!e.on }); break;
    case 'possessed': track('take_control', { role: e.worker?.role }); break;
    case 'objectiveDone':
      track('tutorial_step', { step: e.objective?.id });
      if (e.objective?.id === OBJECTIVES.at(-1).id) track('tutorial_complete');
      break;
    case 'guideSkipped': track('tutorial_skip'); break;
  }
}
