// The Seaside stamp book. Every goal uses real sales, never a timer or the
// shop's money. The player can choose a different stamp until closing time.
import { currentObjective } from './guide.js';
import { ok, no } from './commands/shared.js';

const FIRST_DAY = 5;
export const STAMPS = [
  { id:'dolphin', icon:'🐬', name:'Dolphin', target:5, goal:'Full baskets', hint:'Help shoppers find everything on their list. Check for empty shelves.',
    count:t => t.visits.filter(v => v.found).length },
  { id:'crab', icon:'🦀', name:'Crab', target:3, goal:'Items you pick', hint:'Pick items for customers. They count when the customer pays.',
    count:t => t.helped },
  { id:'seal', icon:'🦭', name:'Seal', target:6, goal:'Quick checkouts', hint:'Serve shoppers before half their patience is gone. Your team can help!',
    count:t => t.visits.filter(v => v.paid && !v.waited).length },
  { id:'octopus', icon:'🐙', name:'Octopus', target:2, goal:'Right first time', hint:'Turn off Auto serve and solve checkout questions on your first try. Take your time!',
    count:t => t.firstTry },
  { id:'turtle', icon:'🐢', name:'Turtle', target:3, goal:'Different goods sold', hint:'Sell different kinds of groceries. A second milk counts as the same kind.',
    count:t => Object.keys(t.units).length },
  { id:'fish', icon:'🐠', name:'Reef fish', target:3, goal:'Bargains sold', hint:'Lower a price until you see 😍. Sell those items and watch how much you keep.',
    count:t => t.bargains },
];
const valid = id => STAMPS.some(stamp => stamp.id === id);
export function stampBook(raw) {
  const earned = Array.isArray(raw?.earned) ? [...new Set(raw.earned.filter(valid))].slice(0, STAMPS.length - 1) : [];
  return {
    pages: Number.isSafeInteger(raw?.pages) && raw.pages >= 0 ? raw.pages : 0,
    earned,
    choice: valid(raw?.choice) && !earned.includes(raw.choice) ? raw.choice : null,
  };
}
export function stampGoals(s) {
  if (s.day < FIRST_DAY || s.closed || currentObjective(s)) return [];
  const { pages, earned, choice } = s.stamps;
  const start = (s.day - FIRST_DAY) % STAMPS.length;
  const featured = [...STAMPS.slice(start), ...STAMPS.slice(0, start)].find(g => !earned.includes(g.id));
  return STAMPS.map(({ count, ...g }) => {
    // A three-shelf shop can still play the whole book. Later pages ask
    // for a little more practice, with a cap for young players.
    const target = g.target + (g.id === 'turtle' ? 0 : Math.min(pages, 2));
    const value = Math.min(target, count(s.today) ?? 0);
    return { ...g, target, value, ready:value === target, earned:earned.includes(g.id), active:g.id === (choice ?? featured.id) };
  });
}
export const todaysStamp = s => stampGoals(s).find(g => g.active);
export function chooseStamp(s, id) {
  const goal = stampGoals(s).find(g => g.id === id && !g.earned);
  if (!goal || s.dayDone) return no('Choose an empty space in your stamp book tomorrow.');
  s.stamps.choice = id;
  return ok([{ type:'stampChosen', goal }]);
}
// Only closeDay calls this, behind its single-settlement guard. Partial
// progress restarts with the day, just like the sales it came from.
export function settleStamp(s) {
  const goal = todaysStamp(s);
  s.stamps.choice = null;
  if (!goal) return null;
  const book = s.stamps;
  if (goal.ready) book.earned.push(goal.id);
  const result = { ...goal, page:book.pages + 1, collected:[...book.earned] };
  if (book.earned.length === STAMPS.length) { book.pages++; book.earned = []; }
  return result;
}
