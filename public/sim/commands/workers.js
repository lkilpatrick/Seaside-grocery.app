// Staff commands (issue #8), interviews (issue #30) and possession (issue #9).
import { money } from '../catalog.js';
import { dailyWage, wageOf } from '../economy.js';
import { DOOR, checkoutsOf, laneSpots } from '../layout.js';
import { COLS, ROWS, cellCenter, gridFor, routeTo, toCell, walkable } from '../nav.js';
import { onBreak, rest, restOf } from '../rest.js';
import { CASHIER_SPOT, CHEER_COOLDOWN, CHEER_TIME, IDLE_SPOTS, QUESTIONS, REQUIRED_QUESTIONS, ROLES, answerOf, claimTask, finishTask, isPossessed, laneCashier, nextTaskFor, registerWorker, releaseTask, serveSpeedOf, staffLimit, startTask, taskById, walkSpeedOf, workerById } from '../staff.js';
import { basketTotal, shopperById, teamOf } from '../state.js';
import { endBreak, onBreakText } from './breaks.js';
import { releaseLane } from './checkout.js';
import { dropBox, returnBox, stepClerk } from './restock.js';
import { AUTO_SERVE_TIME, no, ok } from './shared.js';

export function spotFor(s, worker) {
  if (worker.station === 'register') return CASHIER_SPOT;
  const lane = worker.station && s.layout.fixtures.find(f => f.id === worker.station && f.kind === 'checkout');
  if (lane) return laneSpots(lane).cashier;
  const idle = s.staff.filter(w => !w.station && w.status !== 'leaving');
  return IDLE_SPOTS[Math.max(0, idle.indexOf(worker)) % IDLE_SPOTS.length];
}
export function walkTo(s, worker, spot, events) {
  const w = s.walkers.find(x => x.id === worker.walker);
  const r = routeTo(gridFor(s.layout), w, spot);
  if (!r.ok) events.push({ type: 'staffAlert', worker, reason: worker.name + " can't find a way there. Try a different spot." });
  return r.ok;
}
// Stops whatever the worker is doing. A customer being served goes back to the front of the line.
export function interrupt(s, worker, events) {
  if (worker.station && worker.station !== 'register') { const lane = s.lanes?.[worker.station]; if (lane?.serving || lane?.calling) releaseLane(s, worker.station, events); }
  const reg = s.register;
  if (reg.serving?.worker === worker.id) {
    const sh = shopperById(s, reg.serving.shopper);
    if (sh) sh.state = 'queued';
    reg.serving = null;
    events.push({ type: 'serviceInterrupted', worker, shopper: sh });
  }
  const task = taskById(s, worker.task);
  if (task?.type === 'restock') returnBox(s, worker, task, events);
  else if (task) releaseTask(s, task);
  worker.task = null;
  if (worker.status === 'working') worker.status = 'idle';
}
export function sendHome(s, worker) {
  // A helper who leaves is still paid for the time they worked today (at closing).
  s.today.departedWages = (s.today.departedWages ?? 0) + wageOf(worker); worker.shift = 0;
  // Anything still owed on a weekly or monthly agreement is paid at today's closing (issue #30).
  if (worker.owed) { s.wagesDue += worker.owed; worker.owed = 0; }
  worker.status = 'leaving'; worker.station = null; worker.dismissPending = false;
  const w = s.walkers.find(x => x.id === worker.walker);
  if (w) { w.state = 'leave'; routeTo(gridFor(s.layout), w, DOOR); }
}

// One worker's step: walk, arrive, and (for a cashier at the register) claim and start serving jobs.
export function stepWorker(s, worker, dt, events) {
  const w = s.walkers.find(x => x.id === worker.walker);
  if (worker.status === 'break') {
    rest(worker, dt);
    worker.breakLeft = Math.max(0, worker.breakLeft - dt);
    if (worker.breakLeft === 0) endBreak(s, worker, events);
    return;
  }
  if (!w || worker.status === 'leaving' || isPossessed(s, worker)) return;
  w.speed = walkSpeedOf(s, worker);
  const arrived = !w.route.length;
  if (worker.status === 'arriving' && arrived) { worker.status = 'idle'; events.push({ type: 'staffArrived', worker }); }
  if (worker.role === 'clerk') { stepClerk(s, worker, w, arrived, dt, events); return; }
  if (worker.station === 'register' && arrived) w.heading = Math.PI;
  const reg = s.register;
  const atStation = worker.station === 'register' && arrived && Math.hypot(w.x - CASHIER_SPOT.x, w.z - CASHIER_SPOT.z) < 0.05;
  if (!atStation || worker.status !== 'idle' || worker.task != null || reg.serving || s.checkout?.open || worker.dismissPending) return;
  const task = nextTaskFor(s, worker, t => t.type === 'serve');
  if (!task || !claimTask(s, task, worker)) return;
  const head = shopperById(s, task.target);
  if (!head || !head.atCounter || head.state !== 'queued') { finishTask(s, task, 'cancelled'); return; }
  // If the manager opened this customer's checkout and went Back, the worker takes over the same sale.
  const pending = s.checkout?.shopper === head.id ? s.checkout : null;
  const total = basketTotal(s, head);
  const duration = AUTO_SERVE_TIME / serveSpeedOf(s, worker);
  reg.serving = { txId: pending ? pending.txId : 'tx' + s.nextTx++, shopper: head.id, total, remaining: duration, duration, worker: worker.id, task: task.id };
  s.checkout = null;
  startTask(task);
  worker.status = 'working'; head.state = 'paying';
  events.push({ type: 'autoServeStarted', shopper: head, serving: reg.serving, worker });
}

// Hire someone from today's candidates. They walk in from the door to their station.
// Ask a job seeker one interview question (issue #30). Answers are stable and asking again is fine.
export function askCandidate(s, candidateId, question) {
  const c = s.candidates.find(x => x.id === candidateId);
  if (!c) return no('That person already found a job.');
  if (!QUESTIONS[question]) return no('Ask one of the interview questions.');
  const asked = s.interviews[c.id] ?? [];
  if (!asked.includes(question)) s.interviews = { ...s.interviews, [c.id]: [...asked, question] };
  return ok([{ type: 'interviewAnswer', candidate: c, question, answer: answerOf(c, question) }]);
}
export const interviewDone = (s, c) => REQUIRED_QUESTIONS.every(q => (s.interviews[c.id] ?? []).includes(q));

// Hire after the interview, into the job the manager chooses (the suggestion is only advice).
export function hire(s, candidateId, { role } = {}) {
  const c = s.candidates.find(x => x.id === candidateId);
  if (!c) return no('That person already found a job.');
  if (!interviewDone(s, c)) return no('Interview ' + c.name + ' first: ask what they are best at and how they want to be paid.');
  role = role ?? c.role;
  if (!ROLES[role]) return no('Choose a job for ' + c.name + '.');
  if (teamOf(s).length >= staffLimit(s)) return no('Your shop has room for ' + staffLimit(s) + ' staff.');
  if (s.cash < dailyWage(role)) return no('Keep at least ' + money(dailyWage(role)) + ' for ' + c.name + "'s wages.");
  const w = { id: s.nextWalker++, role: 'staff', state: 'walk', x: DOOR.x, z: DOOR.z, heading: 0, route: [], speed: 1 };
  s.walkers.push(w);
  const worker = { id: 's' + s.nextStaffId++, name: c.name, role, trait: c.trait, pay: c.pay, hiredDay: s.day, owed: 0, station: role === 'cashier' ? freeStation(s) : null, starter: false, look: c.look, walker: w.id, status: 'arriving', task: null, cheerUntil: -1, cheerReadyAt: 0, shift: 0,
    ...restOf({}, s.day), breaksToday: 0, workedToday: 0, breakLeft: 0, breakFrom: null, dayStartEnergy: 100 };
  s.staff.push(worker);
  s.candidates = s.candidates.filter(x => x !== c);
  const { [c.id]: _done, ...rest } = s.interviews; s.interviews = rest;
  const events = [{ type: 'staffHired', worker }];
  walkTo(s, worker, spotFor(s, worker), events);
  return ok(events);
}

// The first checkout with nobody on it: the main register, then any extra checkout.
function freeStation(s) {
  if (!registerWorker(s)) return 'register';
  return checkoutsOf(s.layout).find(f => !laneCashier(s, f.id))?.id ?? null;
}
// Put a worker on the register (cashiers only) or take them off it.
export function assignStation(s, id, station) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (onBreak(worker)) return no(onBreakText(worker));
  const lane = station && station !== 'register' ? s.layout.fixtures.find(f => f.id === station && f.kind === 'checkout') : null;
  if (station !== null && station !== 'register' && !lane) return no('Unknown station.');
  if (station === worker.station) return no(worker.name + (station === 'register' ? ' is already on the register.' : station ? ' is already on that checkout.' : ' is already free.'));
  if (station) {
    if (worker.role !== 'cashier') return no('Only a cashier can work a checkout.');
    const other = station === 'register' ? registerWorker(s) : laneCashier(s, station);
    if (other && other !== worker) return no(other.name + (station === 'register' ? ' is already on the register.' : ' is already on that checkout.'));
  }
  const events = [];
  interrupt(s, worker, events);
  worker.station = station; worker.coveringFor = null; worker.dayCover = null;
  walkTo(s, worker, spotFor(s, worker), events);
  events.push({ type: 'staffAssigned', worker, station });
  return ok(events);
}

// Nearest open floor cell to a point (people are never left inside a shelf).
function nearestOpen(grid, x, z) {
  const start = toCell(x, z);
  if (walkable(grid, start.c, start.r)) return { x, z };
  let best = null, bestD = Infinity;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (walkable(grid, c, r)) { const d = (c - start.c) ** 2 + (r - start.r) ** 2; if (d < bestD) { bestD = d; best = { c, r }; } }
  return best && cellCenter(best.c, best.r);
}
// The Helping Hand: pick a worker up and drop them somewhere. Dropped near the register,
// a cashier starts working it; anywhere else they wait there.
export function dropWorker(s, id, x, z) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (onBreak(worker)) return no(onBreakText(worker));
  const grid = gridFor(s.layout), w = s.walkers.find(v => v.id === worker.walker);
  const nearRegister = Math.hypot(x - CASHIER_SPOT.x, z - CASHIER_SPOT.z) < 1.6;
  let spot = null, station = null;
  const laneNear = worker.role === 'cashier' && checkoutsOf(s.layout).find(f => Math.hypot(x - laneSpots(f).cashier.x, z - laneSpots(f).cashier.z) < 1.2 && (!laneCashier(s, f.id) || laneCashier(s, f.id) === worker));
  if (nearRegister && worker.role === 'cashier' && (!registerWorker(s) || registerWorker(s) === worker)) { spot = CASHIER_SPOT; station = 'register'; }
  else if (laneNear) { spot = laneSpots(laneNear).cashier; station = laneNear.id; }
  else {
    // Nearest open floor cell to where they were dropped.
    const start = toCell(x, z); let best = null, bestD = Infinity;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (walkable(grid, c, r)) { const d = (c - start.c) ** 2 + (r - start.r) ** 2; if (d < bestD) { bestD = d; best = { c, r }; } }
    if (!best) return no('There is no room there.');
    spot = cellCenter(best.c, best.r);
  }
  const events = [];
  interrupt(s, worker, events);
  worker.station = station; worker.coveringFor = null; worker.dayCover = null;
  w.x = spot.x; w.z = spot.z; w.route = [];
  if (worker.status === 'arriving') worker.status = 'idle';
  events.push({ type: 'workerDropped', worker, station });
  return ok(events);
}

// A friendly boost: a short burst of speed with a cooldown. Never a punishment.
export function cheer(s, id) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (s.time < worker.cheerReadyAt) return no(worker.name + ' is still buzzing from the last cheer!');
  worker.cheerUntil = s.time + CHEER_TIME; worker.cheerReadyAt = s.time + CHEER_COOLDOWN;
  if (s.register.serving?.worker === worker.id) s.register.serving.remaining /= 1.5;
  return ok([{ type: 'cheered', worker }]);
}

export function renameWorker(s, id, name) {
  const worker = workerById(s, id);
  const clean = String(name ?? '').replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 14);
  if (!worker) return no('That worker has gone home.');
  if (!clean) return no('Names need at least one letter.');
  worker.name = clean;
  return ok([{ type: 'staffRenamed', worker }]);
}

// Say goodbye: they finish serving the current customer first, then wave and walk out.
export function dismiss(s, id) {
  // A helper having the day off can be said goodbye to as well; anything they are owed is paid at closing.
  const away = s.away.find(w => w.id === id);
  if (away) { s.away = s.away.filter(w => w !== away); if (away.owed) s.wagesDue += away.owed; return ok([{ type: 'staffLeaving', worker: away, afterTask: false, away: true }]); }
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has already gone home.');
  const events0 = [];
  if (isPossessed(s, worker)) endPossession(s, worker, events0, 'dismissed');
  if (s.register.serving?.worker === worker.id) { worker.dismissPending = true; return ok([...events0, { type: 'staffLeaving', worker, afterTask: true }]); }
  const events = events0;
  interrupt(s, worker, events);
  sendHome(s, worker);
  events.push({ type: 'staffLeaving', worker, afterTask: false });
  return ok(events);
}

// ---- Possession (issue #9) ----
// Take control of one worker. Their autonomous job is safely cancelled (a customer being served
// goes back to the front of the line), and they stop walking until the player moves them.
export function possess(s, id) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (s.checkout?.open) return no('Finish the checkout first.');
  if (isPossessed(s, worker)) return no('You are already ' + worker.name + '.');
  if (onBreak(worker)) return no(onBreakText(worker));
  const events = [];
  const other = workerById(s, s.possessed);
  if (other) endPossession(s, other, events, 'switched');
  interrupt(s, worker, events);
  const w = s.walkers.find(x => x.id === worker.walker);
  if (w) w.route = [];
  if (worker.status === 'arriving') worker.status = 'idle';
  s.possessed = worker.id;
  events.push({ type: 'possessed', worker });
  return ok(events);
}
export function endPossession(s, worker, events, reason) {
  s.possessed = null;
  events.push({ type: 'possessionEnded', worker, reason });
}
// Hand the worker back. They stay exactly where the player left them (nudged out of a shelf
// if needed), and a cashier who belongs on the register walks back to it and carries on.
export function release(s, { x, z, heading } = {}) {
  const worker = workerById(s, s.possessed);
  if (!worker) return no('You are not controlling anyone.');
  if (s.checkout?.open) return no('Finish the checkout first.');
  const events = [];
  const w = s.walkers.find(v => v.id === worker.walker);
  if (w && Number.isFinite(x) && Number.isFinite(z)) {
    const spot = nearestOpen(gridFor(s.layout), x, z);
    if (spot) { w.x = spot.x; w.z = spot.z; }
    if (Number.isFinite(heading)) w.heading = heading;
  }
  dropBox(s, events);
  endPossession(s, worker, events, 'returned');
  if (w && worker.station === 'register' && Math.hypot(w.x - CASHIER_SPOT.x, w.z - CASHIER_SPOT.z) > 0.05) walkTo(s, worker, CASHIER_SPOT, events);
  return ok(events);
}
