// Every change to the shop goes through a command. A command either succeeds
// and returns { ok: true, events }, or is rejected with { ok: false, reason }
// and leaves the state exactly as it was.
//
// The commands live in public/sim/commands/, one file per part of the shop. This file is the
// public list: sim/index.js wraps every function exported here as a command.
export { BROWSE_TIME, HELP_WAIT, TUTORIAL_HELP_WAIT, AUTO_SERVE_TIME, HELPER_NAME } from './commands/shared.js';
export { starterOf, newCustomer, collect, undo } from './commands/shoppers.js';
export { openCheckout, closeCheckout, setAutoServe, parseAmount, hintFor, submitAnswer, finalizeSale } from './commands/checkout.js';
export { tick, closeDay, startDay, buyUpgrade, setPrice } from './commands/day.js';
export { askCandidate, interviewDone, hire, assignStation, dropWorker, cheer, renameWorker, dismiss, possess, release } from './commands/workers.js';
export { requestRestock, grabBox, stockShelf, dropBox } from './commands/restock.js';
export { refundFor, checkPlacement, beginBuild, endBuild, placeFixture, moveFixture, sellFixture, undoBuild, plotBlocker, buyPlot } from './commands/build.js';
export { noteGuide, skipGuide, replayGuide, setGuideLook } from './commands/guide.js';
export { chooseStamp } from './stamps.js';
export { onBreakText, coverFor, startBreak, setAutoBreaks, setAutoDaysOff, dayOffCover, scheduleDayOff, cancelDayOff } from './commands/breaks.js';
// Supplier commands live in supply.js (issue #11).
export { placeOrder, cancelOrder, setAutoOrder, setAutoReserve } from './supply.js';
