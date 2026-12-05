// Grid navigation shared by every walking person (issue #5).
// The floor is split into 0.5 m cells. A cell is blocked if a person of
// radius AGENT_RADIUS standing at its centre would touch a wall or fixture.
import { WORLD, DOOR, obstacleRects, asLayout, onFloor } from './layout.js';

export const CELL = 0.5;
export const AGENT_RADIUS = 0.3;
// The grid spans every plot the shop could ever own (issue #13); cells off the owned floor are blocked.
export const COLS = Math.round((WORLD.maxX - WORLD.minX) / CELL);
export const ROWS = Math.round((WORLD.maxZ - WORLD.minZ) / CELL);

export const toCell = (x, z) => ({ c: Math.min(COLS - 1, Math.max(0, Math.floor((x - WORLD.minX) / CELL))), r: Math.min(ROWS - 1, Math.max(0, Math.floor((z - WORLD.minZ) / CELL))) });
export const cellCenter = (c, r) => ({ x: WORLD.minX + (c + 0.5) * CELL, z: WORLD.minZ + (r + 0.5) * CELL });
const idx = (c, r) => r * COLS + c;

function touches(x, z, o, radius) {
  const cx = Math.max(o.minX, Math.min(x, o.maxX)), cz = Math.max(o.minZ, Math.min(z, o.maxZ));
  return (x - cx) ** 2 + (z - cz) ** 2 < radius * radius;
}

const gridCache = new WeakMap();
let builds = 0;
// The grid only changes when the layout changes (Build mode, or an upgrade adds a fixture),
// so it is built once per layout and reused. Accepts a layout or a list of owned upgrades.
export function gridFor(x = []) {
  const layout = asLayout(x);
  if (gridCache.has(layout)) return gridCache.get(layout);
  const rects = obstacleRects(layout);
  const blocked = new Uint8Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const { x, z } = cellCenter(c, r);
    const nearWall = !onFloor(x, z, AGENT_RADIUS + 0.1, layout);
    if (nearWall || rects.some(o => touches(x, z, o, AGENT_RADIUS))) blocked[idx(c, r)] = 1;
  }
  // The front door is a gap in the wall: keep the cells in front of it open.
  const door = toCell(DOOR.x, DOOR.z);
  for (let c = door.c - 1; c <= door.c; c++) for (let r = 0; r <= door.r; r++) blocked[idx(c, r)] = 0;
  const grid = { key: 'r' + layout.rev, revision: ++builds, blocked, rects };
  gridCache.set(layout, grid);
  return grid;
}
// Every cell a person can walk to from the front door (used to check a new layout keeps everything reachable).
export function reachableFrom(grid, from = DOOR) {
  const seen = new Uint8Array(COLS * ROWS), s = toCell(from.x, from.z), stack = [];
  if (!walkable(grid, s.c, s.r)) return seen;
  seen[idx(s.c, s.r)] = 1; stack.push([s.c, s.r]);
  while (stack.length) {
    const [c, r] = stack.pop();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (walkable(grid, nc, nr) && !seen[idx(nc, nr)]) { seen[idx(nc, nr)] = 1; stack.push([nc, nr]); }
    }
  }
  return seen;
}
export const reaches = (seen, x, z) => { const c = toCell(x, z); return !!seen[idx(c.c, c.r)]; };
export const walkable = (grid, c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && !grid.blocked[idx(c, r)];

const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

// A* with 8 directions, no corner cutting, and deterministic tie-breaking.
// extraBlocked: optional Set of cell indexes to avoid (other people standing there).
export function findPath(grid, from, to, extraBlocked = null) {
  const s = toCell(from.x, from.z), g = toCell(to.x, to.z);
  const ok = (c, r) => walkable(grid, c, r) && !(extraBlocked && extraBlocked.has(idx(c, r)));
  if (!walkable(grid, g.c, g.r)) return { ok: false, reason: 'blocked-target' };
  if (!walkable(grid, s.c, s.r)) return { ok: false, reason: 'blocked-start' };
  const N = COLS * ROWS, gScore = new Float64Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const h = (c, r) => { const dx = Math.abs(c - g.c), dz = Math.abs(r - g.r); return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz); };
  const open = [];
  const start = idx(s.c, s.r), goal = idx(g.c, g.r);
  gScore[start] = 0; open.push({ i: start, f: h(s.c, s.r), h: h(s.c, s.r) });
  while (open.length) {
    // Small grid (under 2,000 cells): a linear scan keeps the ordering obvious and deterministic.
    let best = 0;
    for (let k = 1; k < open.length; k++) {
      const a = open[k], b = open[best];
      if (a.f < b.f - 1e-9 || (Math.abs(a.f - b.f) <= 1e-9 && (a.h < b.h - 1e-9 || (Math.abs(a.h - b.h) <= 1e-9 && a.i < b.i)))) best = k;
    }
    const { i } = open.splice(best, 1)[0];
    if (closed[i]) continue;
    if (i === goal) break;
    closed[i] = 1;
    const c = i % COLS, r = (i / COLS) | 0;
    for (const [dc, dr, cost] of DIRS) {
      const nc = c + dc, nr = r + dr;
      if (!ok(nc, nr)) continue;
      if (dc && dr && (!ok(c + dc, r) || !ok(c, r + dr))) continue; // no corner cutting
      const ni = idx(nc, nr), tentative = gScore[i] + cost;
      if (tentative < gScore[ni] - 1e-9) { gScore[ni] = tentative; came[ni] = i; open.push({ i: ni, f: tentative + h(nc, nr), h: h(nc, nr) }); }
    }
  }
  if (gScore[goal] === Infinity) return { ok: false, reason: 'no-route' };
  const cells = [];
  for (let i = goal; i !== -1; i = came[i]) cells.push(i);
  cells.reverse();
  const points = cells.map(i => cellCenter(i % COLS, (i / COLS) | 0));
  points[points.length - 1] = { x: to.x, z: to.z };
  return { ok: true, cells, length: gScore[goal] * CELL, points: smooth(grid, [{ x: from.x, z: from.z }, ...points.slice(1)], extraBlocked) };
}

// Straight line between two points stays on walkable cells.
export function lineClear(grid, a, b, extraBlocked = null) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(d / 0.1));
  for (let k = 0; k <= steps; k++) {
    const t = k / steps, { c, r } = toCell(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    if (!walkable(grid, c, r) || (k > 0 && extraBlocked && extraBlocked.has(idx(c, r)))) return false;
  }
  return true;
}
// String-pulling: drop waypoints you can see past, so people walk in natural straight lines.
function smooth(grid, pts, extraBlocked) {
  if (pts.length <= 2) return pts;
  const out = [pts[0]];
  let anchor = 0;
  for (let k = 2; k < pts.length; k++) if (!lineClear(grid, pts[anchor], pts[k], extraBlocked)) { out.push(pts[k - 1]); anchor = k - 1; }
  out.push(pts[pts.length - 1]);
  return out;
}

// ---- Walkers: anyone following a route (customers now, staff later) ----
export const WALK_SPEED = 1.55;
const PERSONAL_SPACE = 0.62;
// Move one walker along its route for dt seconds. Returns 'arrived', 'moving' or 'waiting'.
// People give way: if someone is right in front, wait; after a second, find another way round.
// Seconds a walker waits behind someone before squeezing past (so a crowd can never deadlock).
export const STUCK_LIMIT = 5;
// Detours reset the waiting timer, so also watch real progress: if someone gets no closer
// to where they are going for NO_PROGRESS_LIMIT seconds (walking round and round someone
// standing in the way), they squeeze past (issue #20: a full queue could circle for ever).
export const NO_PROGRESS_LIMIT = 10;
export function stepWalker(w, dt, grid, others) {
  if (!w.route?.length) { w.goalKey = null; return 'arrived'; }
  const fin = w.route[w.route.length - 1], fd = Math.hypot(fin.x - w.x, fin.z - w.z), key = fin.x + ',' + fin.z;
  if (w.goalKey !== key) { w.goalKey = key; w.bestD = fd; w.noProgress = 0; }
  else if (fd < w.bestD - 0.25) { w.bestD = fd; w.noProgress = 0; }
  else w.noProgress = (w.noProgress || 0) + dt;
  if (w.noProgress > NO_PROGRESS_LIMIT) { w.noProgress = 0; w.bestD = fd; w.squeeze = 2; }
  const t = w.route[0], dx = t.x - w.x, dz = t.z - w.z, d = Math.hypot(dx, dz);
  const ux = d ? dx / d : 0, uz = d ? dz / d : 0;
  const blocker = others.find(o => o !== w && Math.hypot(o.x - w.x, o.z - w.z) < PERSONAL_SPACE && ((o.x - w.x) * ux + (o.z - w.z) * uz) > 0.15);
  // Close enough: someone is standing on the spot we are heading for, but we are within reach
  // of it (a shelf can be reached from a step away), so we have arrived.
  if (blocker && w.route.length === 1 && d < 1.0) { w.route = []; w.blockedBy = null; w.wait = 0; w.stuck = 0; return 'arrived'; }
  // Never stuck forever: after STUCK_LIMIT seconds of waiting, squeeze past politely.
  if (blocker && (w.stuck || 0) > STUCK_LIMIT) { w.stuck = 0; w.squeeze = 1.2; }
  if (blocker && !(w.squeeze > 0)) {
    w.stuck = (w.stuck || 0) + dt;
    // Nobody walks through anyone. Both stop; the newer arrival steps around first,
    // the older one only re-routes if still stuck (a deterministic rule, no deadlock).
    w.blockedBy = blocker.id; w.wait = (w.wait || 0) + dt;
    const patience = typeof blocker.id === 'number' && typeof w.id === 'number' && w.id < blocker.id ? 2 : 0.3;
    if (w.wait > patience) {
      w.wait = 0;
      const mine = toCell(w.x, w.z), dest = w.route[w.route.length - 1], goal = toCell(dest.x, dest.z), around = new Set();
      for (const o of others) if (o !== w && Math.hypot(o.x - w.x, o.z - w.z) < 3) { const oc = toCell(o.x, o.z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) around.add((oc.r + b) * COLS + oc.c + a); }
      around.delete(mine.r * COLS + mine.c); around.delete(goal.r * COLS + goal.c);
      const r = findPath(grid, w, dest, around);
      if (r.ok) w.route = r.points.slice(1);
    }
    return 'waiting';
  }
  w.blockedBy = null; w.wait = 0;
  if (w.squeeze > 0) w.squeeze -= dt; else w.stuck = 0;
  const step = WALK_SPEED * (w.speed || 1) * dt;
  w.heading = Math.atan2(dx, dz);
  if (d <= step) { w.x = t.x; w.z = t.z; w.route.shift(); return w.route.length ? 'moving' : 'arrived'; }
  w.x += ux * step; w.z += uz * step;
  return 'moving';
}
export function routeTo(grid, w, dest) {
  const r = findPath(grid, w, dest);
  if (!r.ok) return r;
  w.route = r.points.slice(1);
  return r;
}

// Text picture of the grid for tests and debugging: # blocked, . open, letters for people.
export function gridToText(grid, walkers = []) {
  const rows = [];
  for (let r = ROWS - 1; r >= 0; r--) {
    let line = '';
    for (let c = 0; c < COLS; c++) {
      const w = walkers.find(w => { const p = toCell(w.x, w.z); return p.c === c && p.r === r; });
      line += w ? String(w.id).slice(-1) : grid.blocked[idx(c, r)] ? '#' : '.';
    }
    rows.push(line);
  }
  return rows.join('\n');
}
