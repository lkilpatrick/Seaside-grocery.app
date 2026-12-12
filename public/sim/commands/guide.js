// The guide (issue #16).
import { GUIDE_COLORS, GUIDE_HATS } from '../guide.js';
import { no, ok } from './shared.js';

// Things only the view can see (looking around, tapping a shelf) are passed in as signals.
export function noteGuide(s, name) {
  if (!['looked', 'shelf'].includes(name)) return no('Unknown signal.');
  return ok([{ type: 'signal', name }]);
}
export function skipGuide(s) { s.guide.skipped = true; return ok([{ type: 'guideSkipped' }]); }
export function replayGuide(s) {
  // Replaying starts the lessons again, but rewards already paid are never paid twice.
  s.guide.paid = [...new Set([...(s.guide.paid ?? []), ...s.guide.done])];
  s.guide.done = []; s.guide.skipped = false;
  return ok([{ type: 'guideReplayed' }]);
}
export function setGuideLook(s, { name, color, hat } = {}) {
  const g = s.guide;
  if (name != null) { const n = String(name).replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 12); if (!n) return no('Give your guide a name with letters.'); g.name = n; }
  if (color != null) { if (!GUIDE_COLORS.includes(color)) return no('Pick one of the colours.'); g.color = color; }
  if (hat != null) { if (!GUIDE_HATS.includes(hat)) return no('Pick one of the hats.'); g.hat = hat; }
  return ok([{ type: 'guideChanged' }]);
}
