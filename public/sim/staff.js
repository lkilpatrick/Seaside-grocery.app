// Staff and the task dispatcher (issue #8).
// Workers are people in the shop with a role, a trait and a station. Jobs are tasks that
// a worker with the right role claims; a task can only be claimed by one worker at a time.
import { seedFrom } from './rng.js';

export const ROLES = {
  cashier: { name: 'Cashier', emoji: '🧾', wage: 1200 },
  clerk: { name: 'Stock clerk', emoji: '📦', wage: 1100 },
};
export const TRAITS = {
  starter: { name: 'Starter helper', desc: 'Your first helper. Free to keep.' },
  speedy: { name: 'Speedy', desc: 'Walks 30% faster.', walk: 1.3 },
  friendly: { name: 'Friendly', desc: 'Customers tip 25% more when served.', tip: 1.25 },
  steady: { name: 'Steady hands', desc: 'Serves customers 25% faster.', serve: 1.25 },
  strong: { name: 'Strong', desc: 'Will carry more stock (coming soon).' },
};
export const STAFF_LIMIT = 4;
export const STAFF_NAMES = ['Kai', 'Marlo', 'Nia', 'Otto', 'Bea', 'Remy', 'Juno', 'Sol', 'Tilly', 'Wren', 'Ike', 'Lola', 'Cleo', 'Dash', 'Mina', 'Ravi'];
export const CHEER_TIME = 10, CHEER_COOLDOWN = 30, CHEER_BOOST = 1.5;
// Possession (issue #9): a worker the manager controls works a bit faster. Worth doing, not just a camera trick.
export const POSSESS_BOOST = 1.25;
// Where a cashier stands behind the register, and where idle staff wait (front left, out of the way).
export const CASHIER_SPOT = { x: 6.05, z: -2.95 };
export const IDLE_SPOTS = [{ x: -5.5, z: -6.2 }, { x: -4.4, z: -6.2 }, { x: -3.3, z: -6.2 }, { x: -2.2, z: -6.2 }, { x: -5.5, z: -5.2 }];

export const isCheered = (s, w) => (w.cheerUntil ?? -1) > s.time;
// Upgrades (issue #15): sneakers speed every helper up 15%, the fast scanner makes serving 30% faster.
export const walkSpeedOf = (s, w) => (TRAITS[w.trait]?.walk ?? 1) * (isCheered(s, w) ? CHEER_BOOST : 1) * (s.owned?.includes('sneakers') ? 1.15 : 1);
export const serveSpeedOf = (s, w) => (TRAITS[w.trait]?.serve ?? 1) * (isCheered(s, w) ? CHEER_BOOST : 1) * (s.owned?.includes('scanner') ? 1.3 : 1);
export const isPossessed = (s, w) => !!w && s.possessed === w.id;
export const workerById = (s, id) => s.staff.find(w => w.id === id);
export const registerWorker = s => s.staff.find(w => w.station === 'register' && w.status !== 'leaving');

// ---- Tasks ----
export function addTask(s, { type, role, priority = 0, target, qty = 0 }) {
  const task = { id: s.nextTask++, type, role, priority, target, state: 'queued', claimedBy: null, qty };
  s.tasks.push(task);
  return task;
}
// Highest priority first, then oldest first: the same state always gives the same answer.
export function nextTaskFor(s, worker, accept = () => true) {
  let best = null;
  for (const t of s.tasks) {
    if (t.state !== 'queued' || t.role !== worker.role || !accept(t)) continue;
    if (!best || t.priority > best.priority || (t.priority === best.priority && t.id < best.id)) best = t;
  }
  return best;
}
export function claimTask(s, task, worker) {
  if (!task || task.state !== 'queued' || worker.task != null || task.role !== worker.role) return false;
  task.state = 'claimed'; task.claimedBy = worker.id; worker.task = task.id;
  return true;
}
export function startTask(task) { if (task.state === 'claimed') task.state = 'in-progress'; }
// Put an interrupted job back in the queue for someone else.
export function releaseTask(s, task) {
  if (!task || !['claimed', 'in-progress'].includes(task.state)) return false;
  const w = workerById(s, task.claimedBy);
  if (w && w.task === task.id) w.task = null;
  task.state = 'queued'; task.claimedBy = null;
  return true;
}
export function finishTask(s, task, state = 'completed') {
  if (!task) return;
  const w = workerById(s, task.claimedBy);
  if (w && w.task === task.id) w.task = null;
  task.state = state;
}
export const taskById = (s, id) => s.tasks.find(t => t.id === id);
export function pruneTasks(s) { s.tasks = s.tasks.filter(t => t.state === 'queued' || t.state === 'claimed' || t.state === 'in-progress'); }

// Three people looking for a job today. Deterministic from the shop's seed and the day.
export function candidatesFor(seed, day, taken = []) {
  let h = seedFrom(seed + ':' + day);
  const r = () => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ (h >>> 15), h | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const traits = ['speedy', 'friendly', 'steady', 'strong'], out = [], names = STAFF_NAMES.filter(n => !taken.includes(n));
  for (let i = 0; i < 3; i++) {
    const role = i === 2 ? 'clerk' : r() < 0.7 ? 'cashier' : 'clerk';
    const name = names.splice(Math.floor(r() * names.length), 1)[0] ?? 'Sam ' + (i + 1);
    out.push({ id: 'c' + day + '-' + i, name, role, trait: traits[Math.floor(r() * traits.length)], wage: ROLES[role].wage, look: Math.floor(r() * 4294967296) });
  }
  return out;
}
