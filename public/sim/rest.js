// Breaks, days off and happy helpers (issue #31, Mia's idea).
// Pure rules only: no Babylon, no DOM. The commands in commands.js use these numbers and helpers.
//
// Every helper has two bounded numbers, 0 to 100:
// - energy: goes down while they work in the shop, comes back on a break, overnight and on a day off.
// - mood (happiness): changes once a day at closing. A break and a day off make it go up;
//   a long tiring day with no break, or working many days in a row, makes it go down slowly.
//
// Balancing (a day lasts about 3.5 game minutes; tune with Mia):
// - Energy drops ENERGY_DRAIN a second: about 67 in a full day without a break.
// - A break lasts BREAK_TIME seconds and gives back BREAK_RATE a second (50 in all). Breaks are paid.
// - Overnight brings back OVERNIGHT energy; a day off fills energy up and adds DAY_OFF_MOOD happiness.
//   Days off are not paid (there is no time in the shop to pay for), and paydays still happen on them.
// - Below TIRED_AT energy a helper works TIRED_SPEED as fast (never slower) and says "I could use a break".
// - At closing: a day with a break +BREAK_MOOD; a tiring day with no break -MISSED_BREAK_MOOD;
//   more than DAYS_IN_A_ROW days without a day off -LONG_STRETCH_MOOD for each extra day.
// - Below LEAVE_WARN_AT happiness they say "I'm thinking about leaving" (at most once a day).
//   They only leave at closing when happiness is at QUIT_AT or less AND they already warned you on
//   QUIT_AFTER_WARNINGS earlier days. With the numbers above, a new helper who never gets a break or
//   a day off warns on about Day 7 and 8 of work and leaves on about Day 9; one day off at any warning
//   (+15, plus a fresh week) is enough to turn it around.
// - Pip, the free starter cashier, gets tired and grumpy too, but never leaves: you can always rest them.
// - New helpers and helpers from older saves have a GRACE_DAYS grace period with no tiredness.
export const ENERGY_MAX = 100, MOOD_MAX = 100;
export const START_MOOD = 80;
export const ENERGY_DRAIN = 0.32;
export const BREAK_TIME = 20, BREAK_RATE = 2.5;
export const OVERNIGHT = 40;
export const TIRED_AT = 35, TIRED_SPEED = 0.85;
export const AUTO_BREAK_AT = 55;
export const BREAK_MOOD = 3, MISSED_BREAK_MOOD = 8, LONG_STRETCH_MOOD = 6, DAY_OFF_MOOD = 15;
export const DAYS_IN_A_ROW = 6;
export const MIN_WORK_FOR_MOOD = 60;
export const LEAVE_WARN_AT = 30, QUIT_AT = 10, QUIT_AFTER_WARNINGS = 2;
export const GRACE_DAYS = 2;
export const PLAN_AHEAD = 7;
export const WARNING_HISTORY = 12;
export const REST_SPOT = { x: -6.9, z: 0.4 };

export const WARNINGS = {
  break: { icon: '☕', say: 'I could use a break.', fix: 'Tap Break now in Staff, or turn on Auto breaks.' },
  dayOff: { icon: '🏖️', say: "I haven't had a day off in a while.", fix: 'Give them a day off in Staff.' },
  leaving: { icon: '😟', say: "I'm thinking about leaving.", fix: 'Give them a break today and a day off soon.' },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const int = (v, lo, hi, d) => (Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : d);

// Rest fields for a worker record (saved or new). Missing fields get friendly defaults and a grace period.
export function restOf(r, day) {
  const fresh = !Number.isFinite(r?.mood);
  return {
    energy: int(r?.energy, 0, ENERGY_MAX, ENERGY_MAX),
    mood: int(r?.mood, 0, MOOD_MAX, START_MOOD),
    daysWorked: int(r?.daysWorked, 0, 999, 0),
    dayOff: Number.isInteger(r?.dayOff) && r.dayOff >= day ? r.dayOff : null,
    graceUntil: Number.isInteger(r?.graceUntil) ? r.graceUntil : fresh ? day + GRACE_DAYS - 1 : 0,
    warnings: Array.isArray(r?.warnings) ? r.warnings.filter(x => x && WARNINGS[x.kind] && Number.isInteger(x.day)).slice(-WARNING_HISTORY).map(x => ({ day: x.day, kind: x.kind })) : [],
  };
}
// What is saved. Mid-day, energy is saved as it was at the start of the day (like money), so a reload
// that restarts the day also restarts the helper's energy.
export const restForSave = (w, closed = true) => ({
  energy: Math.round(closed ? w.energy : w.dayStartEnergy ?? w.energy),
  mood: Math.round(w.mood), daysWorked: w.daysWorked, dayOff: w.dayOff ?? null, graceUntil: w.graceUntil, warnings: w.warnings.map(x => ({ ...x })),
});

export const inGrace = (w, day) => day <= (w.graceUntil ?? 0);
export const isTired = w => (w.energy ?? ENERGY_MAX) < TIRED_AT;
export const onBreak = w => w?.status === 'break';
// Tired helpers work a bit slower (one capped step, never a reason to overwork anyone).
export const restSpeed = w => (isTired(w) ? TIRED_SPEED : 1);
export const moodOf = w => {
  const m = w.mood ?? START_MOOD;
  return m >= 70 ? { face: '😊', word: 'Happy' } : m >= 40 ? { face: '🙂', word: 'Okay' } : m > QUIT_AT ? { face: '😟', word: 'Unhappy' } : { face: '😢', word: 'Very unhappy' };
};
export const energyOf = w => {
  const e = w.energy ?? ENERGY_MAX;
  return e >= 70 ? { icon: '⚡', word: 'Full of energy' } : e >= TIRED_AT ? { icon: '🔋', word: 'A bit tired' } : { icon: '🪫', word: 'Tired' };
};
export const warnedOn = (w, kind, day) => w.warnings.some(x => x.kind === kind && x.day === day);
export const leaveWarnings = (w, beforeDay) => new Set(w.warnings.filter(x => x.kind === 'leaving' && x.day < beforeDay).map(x => x.day)).size;
// Adds a warning to the history, once per kind per day (no spam). Returns true if it is new.
export function addWarning(w, kind, day) {
  if (warnedOn(w, kind, day)) return false;
  w.warnings = [...w.warnings, { day, kind }].slice(-WARNING_HISTORY);
  return true;
}

// Energy while working: only real simulated time in the shop counts (tick never runs paused or closed).
export function drain(w, dt, day) {
  if (inGrace(w, day)) return;
  w.energy = clamp(w.energy - ENERGY_DRAIN * dt, 0, ENERGY_MAX);
}
export function rest(w, dt) { w.energy = clamp(w.energy + BREAK_RATE * dt, 0, ENERGY_MAX); }

// Closing time for one helper who worked today. Returns the warnings they give.
export function closeWorkday(w, day) {
  const out = [];
  if (!inGrace(w, day)) {
    w.daysWorked += 1;
    let d = 0;
    if ((w.breaksToday ?? 0) > 0) d += BREAK_MOOD;
    // Fast shops can finish long before a full-energy helper needs a break.
    // Use the same threshold as Auto breaks, including on short shifts.
    else if (w.energy < AUTO_BREAK_AT && (w.workedToday ?? 0) >= MIN_WORK_FOR_MOOD) d -= MISSED_BREAK_MOOD;
    if (w.daysWorked > DAYS_IN_A_ROW) d -= LONG_STRETCH_MOOD;
    w.mood = clamp(w.mood + d, 0, MOOD_MAX);
    if (w.daysWorked >= DAYS_IN_A_ROW && w.dayOff == null && addWarning(w, 'dayOff', day)) out.push('dayOff');
    if (!w.starter && w.mood < LEAVE_WARN_AT && addWarning(w, 'leaving', day)) out.push('leaving');
  }
  w.energy = clamp(w.energy + OVERNIGHT, 0, ENERGY_MAX);
  return out;
}
// Closing time for a helper who had the day off: rested, happier and a fresh week.
export function closeDayOff(w) {
  w.energy = ENERGY_MAX; w.mood = clamp(w.mood + DAY_OFF_MOOD, 0, MOOD_MAX); w.daysWorked = 0; w.dayOff = null;
}
// After sustained neglect only: very unhappy, and they already warned you on earlier days.
export const willQuit = (w, day) => !w.starter && w.mood <= QUIT_AT && leaveWarnings(w, day) >= QUIT_AFTER_WARNINGS;

// The first day a day off can be planned for: tomorrow (or the next morning, once the shop has closed).
export const firstPlannableDay = s => (s.closed ? s.day : s.day + 1);
