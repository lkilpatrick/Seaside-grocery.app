// Test helper (issue #30): hiring needs an interview first, so tests ask the two required questions.
import { commands as C } from '../public/sim/index.js';
export function hired(s, id, opts) {
  C.askCandidate(s, id, 'best');
  C.askCandidate(s, id, 'pay');
  return C.hire(s, id, opts);
}
