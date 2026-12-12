// Breaks and days off (issue #31, Mia's idea). The rules and numbers are in ../rest.js.
import { checkoutsOf } from '../layout.js';
import { gridFor, routeTo } from '../nav.js';
import { AUTO_BREAK_AT, BREAK_TIME, PLAN_AHEAD, REST_SPOT, firstPlannableDay, onBreak } from '../rest.js';
import { isPossessed, laneCashier, registerWorker, workerById } from '../staff.js';
import { teamOf } from '../state.js';
import { no, ok } from './shared.js';
import { interrupt, spotFor, walkTo } from './workers.js';

export const onBreakText = w => w.name + ' is on a break. Back in ' + Math.ceil(w.breakLeft) + ' seconds.';
const canCover = (s, o, worker) => o !== worker && o.status === 'idle' && o.task == null && !o.dismissPending && !isPossessed(s, o);
// Who looks after a helper's job while they rest: another free cashier for a checkout, another stock
// clerk for the shelves, or else the manager (you can always serve and fill shelves yourself).
export function coverFor(s, worker) {
  const station = worker.station ?? worker.breakFrom;
  if (worker.role === 'cashier' && station) {
    const o = s.staff.find(o => o.role === 'cashier' && !o.station && canCover(s, o, worker));
    return o ? { by: o.name, id: o.id, text: o.name + ' will look after the ' + (station === 'register' ? 'register' : 'checkout') + '.' }
      : { by: null, text: 'Nobody else is free to work the ' + (station === 'register' ? 'register' : 'checkout') + ': serve customers yourself until ' + worker.name + ' is back, or hire another cashier.' };
  }
  if (worker.role === 'clerk') {
    const o = s.staff.find(o => o.role === 'clerk' && o !== worker && o.status !== 'leaving' && !onBreak(o));
    return o ? { by: o.name, id: o.id, text: o.name + ' will keep filling the shelves.' } : { by: null, text: 'Nobody else fills shelves for now: fetch a box yourself, or wait until ' + worker.name + ' is back.' };
  }
  return { by: null, text: worker.name + ' is not on a checkout, so nobody needs to cover.' };
}
// Break now: a safe handoff. A customer being served goes back to the front of the line, a box goes
// back to the storeroom, and a free cashier steps in to the checkout if there is one.
export function startBreak(s, id) {
  const worker = workerById(s, id);
  if (!worker || worker.status === 'leaving') return no('That worker has gone home.');
  if (s.closed) return no('The shop is closed: everyone is resting already.');
  if (onBreak(worker)) return no(onBreakText(worker));
  if (isPossessed(s, worker)) return no('Hand ' + worker.name + ' back first (tap Done), then they can rest.');
  if (worker.dismissPending) return no(worker.name + ' is finishing up before going home.');
  const events = [];
  beginBreak(s, worker, events, false);
  return ok(events);
}
function beginBreak(s, worker, events, auto) {
  const cover = coverFor(s, worker);
  interrupt(s, worker, events);
  const from = worker.station;
  worker.breakFrom = from; worker.station = null; worker.status = 'break'; worker.breakLeft = BREAK_TIME;
  worker.breaksToday = (worker.breaksToday ?? 0) + 1;
  const helper = cover.id && workerById(s, cover.id);
  if (from && helper && helper.role === 'cashier') { helper.station = from; helper.coveringFor = worker.id; walkTo(s, helper, spotFor(s, helper), events); }
  // To the rest spot by the staff door if it can be reached; otherwise they rest where they are.
  const w = s.walkers.find(x => x.id === worker.walker);
  if (w && !routeTo(gridFor(s.layout), w, REST_SPOT).ok) w.route = [];
  events.push({ type: 'breakStarted', worker, auto, station: from, back: BREAK_TIME, cover: cover.by, advice: cover.text });
}
// Back to work: to their old checkout if it is free (a cashier who covered steps aside), or free to help.
export function endBreak(s, worker, events) {
  worker.status = 'idle'; worker.breakLeft = 0;
  const from = worker.breakFrom; worker.breakFrom = null;
  const exists = from === 'register' || (from && checkoutsOf(s.layout).some(f => f.id === from));
  const holder = exists ? (from === 'register' ? registerWorker(s) : laneCashier(s, from)) : null;
  if (holder && holder.coveringFor === worker.id && holder.status === 'idle' && holder.task == null && !isPossessed(s, holder)) {
    holder.station = null; holder.coveringFor = null; walkTo(s, holder, spotFor(s, holder), events);
  }
  if (exists && !(from === 'register' ? registerWorker(s) : laneCashier(s, from))) worker.station = from;
  walkTo(s, worker, spotFor(s, worker), events);
  events.push({ type: 'breakOver', worker, station: worker.station });
}
// Auto breaks (on unless turned off): one helper at a time, once a day, when they are getting tired
// and are not in the middle of a job.
export function autoBreak(s, events) {
  if (s.closed || !s.rest?.autoBreaks || s.staff.some(onBreak)) return;
  const w = s.staff.find(w => w.status === 'idle' && w.task == null && !w.dismissPending && !isPossessed(s, w) && (w.breaksToday ?? 0) === 0 && w.energy < AUTO_BREAK_AT
    && !(w.station && w.station !== 'register' && (s.lanes?.[w.station]?.serving || s.lanes?.[w.station]?.calling)));
  if (w) beginBreak(s, w, events, true);
}
export function setAutoBreaks(s, on) { s.rest.autoBreaks = !!on; return ok([{ type: 'restSettings', rest: { ...s.rest } }]); }
export function setAutoDaysOff(s, on) { s.rest.autoDaysOff = !!on; return ok([{ type: 'restSettings', rest: { ...s.rest } }]); }

// Who works on a day if this helper has it off. Explains a schedule gap before it happens.
export function dayOffCover(s, id, day) {
  const w = teamOf(s).find(x => x.id === id);
  if (!w) return { by: [], text: '' };
  const by = teamOf(s).filter(o => o.id !== id && o.role === w.role && o.dayOff !== day).map(o => o.name);
  const job = w.role === 'cashier' ? 'serve customers' : 'fill shelves';
  return { by, text: by.length ? by.join(' and ') + (by.length > 1 ? ' will ' : ' will ') + job + ' that day.'
    : 'Nobody else can ' + job + ' that day. You can ' + (w.role === 'cashier' ? 'serve customers yourself' : 'fetch boxes yourself') + ', hire another ' + (w.role === 'cashier' ? 'cashier' : 'stock clerk') + ', or let things go a bit slower.' };
}
// Plan a day off (tomorrow by default, up to a week ahead). One planned day off per helper at a time.
export function scheduleDayOff(s, id, day = firstPlannableDay(s)) {
  const w = teamOf(s).find(x => x.id === id);
  if (!w) return no('That worker has gone home.');
  const first = firstPlannableDay(s);
  if (!Number.isInteger(day) || day < first) return no('Days off are planned from tomorrow on.');
  if (day > first + PLAN_AHEAD - 1) return no('Plan days off up to a week ahead.');
  if (w.dayOff === day) return no(w.name + ' already has Day ' + day + ' off.');
  const others = teamOf(s).filter(o => o.id !== id && o.dayOff === day).map(o => o.name);
  w.dayOff = day;
  const cover = dayOffCover(s, id, day);
  return ok([{ type: 'dayOffPlanned', worker: w, day, cover: cover.by, advice: cover.text, alsoOff: others }]);
}
export function cancelDayOff(s, id) {
  const w = teamOf(s).find(x => x.id === id);
  if (!w) return no('That worker has gone home.');
  if (w.dayOff == null) return no(w.name + ' has no day off planned.');
  if (s.away.includes(w)) return no(w.name + ' is already having today off.');
  const day = w.dayOff; w.dayOff = null;
  return ok([{ type: 'dayOffCancelled', worker: w, day }]);
}
