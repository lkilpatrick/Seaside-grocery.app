// Helpers shared by every command file: the result shapes and a few timings.
export const ok = (events = []) => ({ ok: true, events });
export const no = reason => ({ ok: false, reason, events: [] });
export const BROWSE_TIME = 1.2;
export const HELP_WAIT = 20;
// Leave time to learn the first pick. A partly filled basket only needs a short follow-up.
export const TUTORIAL_HELP_WAIT = 90;
export const FOLLOW_UP_WAIT = 10;
// The starter helper is slower than a quick manager, so doing the math yourself is worth it.
export const AUTO_SERVE_TIME = 6;
export const HELPER_NAME = 'Pip';

export const isOpen = t => t.state === 'queued' || t.state === 'claimed' || t.state === 'in-progress';
