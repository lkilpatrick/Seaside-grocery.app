// Where things are in the shop, in metres. Plain numbers only, so the
// simulation, the 3D view and tests all agree on the same layout.
//
// Since v0.10 (issue #12) the shop has a layout the player can change in Build mode:
// { rev, nextId, fixtures: [{ id, kind, x, z, rot, product?, day, fixed? }] }.
// Every function below that takes a layout also accepts the old "owned upgrades" list,
// which means the original shop (defaultLayout).
export const SHELF_LEVELS = [0.46, 0.94, 1.42];
// The original shelf blocks. Each holds one product: index = block * 2 + (back row ? 1 : 0).
export const SHELVES = [];
for (const [i, x] of [-5, -1, 3].entries()) for (const z of [0, 3.6]) SHELVES.push({ x, z, product: i * 2 + (z ? 1 : 0) });
export const CHECKOUT = { x: 5.4, z: -3.9 };
export const FREEZER = { x: 0, z: 6.55 };

// ---- Floor, walls and fixtures that block walking (issue #5) ----
// The floor is 16 m by 15 m. Walls are at x = ±8 and z = ±7.5.
export const FLOOR = { minX: -8, maxX: 8, minZ: -7.5, maxZ: 7.5 };
// ---- Expansion plots (issue #13) ----
// The shop can grow onto these plots. Each one adjoins the shop along a whole wall, which opens up
// when it is bought. needs: other plots first; day: the earliest day it is for sale; unlocks: products.
export const PLOTS = {
  base: { name: 'Your shop', rect: FLOOR },
  annex: { name: 'Seaside annex', emoji: '🏖️', rect: { minX: 8, maxX: 14, minZ: -7.5, maxZ: 7.5 }, cost: 15000, day: 3, needs: [], unlocks: [7], desc: 'A sunny room for beach things. Sells sunscreen.' },
  dock: { name: 'Dock storage', emoji: '⚓', rect: { minX: -8, maxX: 8, minZ: 7.5, maxZ: 13.5 }, cost: 20000, day: 4, needs: [], unlocks: [8], desc: 'A big back room by the water. Sells fresh fish.' },
  garden: { name: 'Garden corner', emoji: '🌿', rect: { minX: 8, maxX: 14, minZ: 7.5, maxZ: 13.5 }, cost: 12000, day: 5, needs: ['annex', 'dock'], unlocks: [], desc: 'A quiet corner for plants and benches.' },
};
export const PLOT_IDS = Object.keys(PLOTS).filter(id => id !== 'base');
// Everything the shop could ever cover. The navigation grid always spans this, and cells
// outside the floor the player owns are simply blocked.
export const WORLD = { minX: -8, maxX: 14, minZ: -7.5, maxZ: 13.5 };
export const floorRects = x => (asLayout(x).plots ?? ['base']).map(id => PLOTS[id].rect);
// Is (x, z) on the floor, at least `margin` metres from every outside wall?
export function onFloor(x, z, margin = 0, layout = null) {
  const rects = floorRects(layout);
  const inside = (px, pz) => rects.some(r => px >= r.minX && px <= r.maxX && pz >= r.minZ && pz <= r.maxZ);
  if (!inside(x, z)) return false;
  if (!margin) return true;
  const d = margin * Math.SQRT1_2;
  return inside(x + margin, z) && inside(x - margin, z) && inside(x, z + margin) && inside(x, z - margin)
    && inside(x + d, z + d) && inside(x - d, z + d) && inside(x + d, z - d) && inside(x - d, z - d);
}
// Bounds of the floor the player owns (for the cameras).
export function floorBounds(x) {
  const rs = floorRects(x);
  return { minX: Math.min(...rs.map(r => r.minX)), maxX: Math.max(...rs.map(r => r.maxX)), minZ: Math.min(...rs.map(r => r.minZ)), maxZ: Math.max(...rs.map(r => r.maxZ)) };
}
// Wall segments around the owned floor: a plot's side is a wall unless an owned plot is on the other side.
// Each segment: { side: 'left'|'right'|'front'|'back', at, from, to, plot }.
export function wallSegments(x) {
  const owned = asLayout(x).plots ?? ['base'], segs = [];
  const has = (pred) => owned.some(id => pred(PLOTS[id].rect));
  for (const id of owned) {
    const r = PLOTS[id].rect;
    if (!has(o => o.maxX === r.minX && o.minZ <= r.minZ && o.maxZ >= r.maxZ)) segs.push({ side: 'left', at: r.minX, from: r.minZ, to: r.maxZ, plot: id });
    if (!has(o => o.minX === r.maxX && o.minZ <= r.minZ && o.maxZ >= r.maxZ)) segs.push({ side: 'right', at: r.maxX, from: r.minZ, to: r.maxZ, plot: id });
    if (!has(o => o.maxZ === r.minZ && o.minX <= r.minX && o.maxX >= r.maxX)) segs.push({ side: 'front', at: r.minZ, from: r.minX, to: r.maxX, plot: id });
    if (!has(o => o.minZ === r.maxZ && o.minX <= r.minX && o.maxX >= r.maxX)) segs.push({ side: 'back', at: r.maxZ, from: r.minX, to: r.maxX, plot: id });
  }
  return segs;
}
export const AQUARIUM = { x: -7.35, z: -4.3 };
export const PLANTS = [{ x: -7, z: 6.5 }, { x: 7, z: 6.5 }, { x: -7, z: -6.6 }];
// Shop dressing that stands on the floor: a produce stand by the front windows and spare crates
// by the Staff only door. Each blocks walking, unless a built fixture covers its spot (then it is
// packed away and the fixture wins).
export const DECOR = [
  { id: 'produce stand', x: -4.3, z: -7.15, w: 2.6, d: 0.6 },
  { id: 'crates', x: -7.55, z: 3.65, w: 0.7, d: 1.2 },
  // Each bought room gets its own corner: a beach umbrella and deck chair in the annex,
  // barrels and rope on the dock, a cluster of pots in the garden.
  { id: 'beach corner', plot: 'annex', x: 13.1, z: -6.55, w: 1.5, d: 1.5 },
  { id: 'dock corner', plot: 'dock', x: -7.1, z: 12.65, w: 1.5, d: 1.4 },
  { id: 'garden corner', plot: 'garden', x: 13.15, z: 12.7, w: 1.4, d: 1.3 },
];
// Where customers come in, wait to pay, and where the player stands to serve.
export const DOOR = { x: 0, z: -7.05 };
export const COUNTER_SPOT = { x: 5.4, z: -5.3 };
export const REGISTER_SPOT = { x: 5.4, z: -2.4 };
// Day 1's first shoppers wait here, just inside the door, to ask for help.
export const HELP_SPOT = { x: 1.6, z: -5.8 };
// The line for the register: the first spot is at the counter, the rest trail towards the door.
export const QUEUE_SPOTS = [COUNTER_SPOT, { x: 4.3, z: -5.6 }, { x: 3.2, z: -5.85 }, { x: 2.1, z: -6.1 }, { x: 1.0, z: -6.35 }];
const rect = (x, z, w, d, kind) => ({ kind, minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

// ---- Fixtures (issue #12) ----
// w is the size along x and d along z when rot is 0; rot 90 swaps them.
// cost is the build price in cents. Fixed fixtures come with the shop or an upgrade and can't be moved.
export const FIXTURE_KINDS = {
  shelf: { name: 'Shelf', emoji: '🗄️', w: 1.8, d: 2.8, cost: 3000, needsProduct: true },
  plant: { name: 'Potted plant', emoji: '🪴', w: 0.6, d: 0.6, cost: 300, decor: true },
  bench: { name: 'Bench', emoji: '🪑', w: 1.4, d: 0.6, cost: 600, decor: true },
  shells: { name: 'Seashell display', emoji: '🐚', w: 0.8, d: 0.8, cost: 800, decor: true },
  // An extra checkout (needs a bigger shop): a counter with a till, a cashier behind it and a
  // customer in front. Its cashier serves on their own.
  checkout: { name: 'Checkout', emoji: '🛒', w: 2.0, d: 0.8, cost: 12000, lane: true },
  register: { name: 'Register', w: 2.5, d: 1.3, fixed: true },
  freezer: { name: 'Ice cream freezer', w: 2.4, d: 0.9, fixed: true },
  aquarium: { name: 'Fish tank', w: 0.9, d: 2.0, fixed: true },
};
export const BUILDABLE = Object.keys(FIXTURE_KINDS).filter(k => !FIXTURE_KINDS[k].fixed);
// Places nothing may be built on: the entrance, the line for the register, behind the counter
// and in front of the Staff only door (shown in red while building).
export const RESERVED = [
  { ...rect(0, -6.15, 3.6, 2.7), why: 'Keep the entrance clear.' },
  { ...rect(4.0, -6.05, 7.4, 2.9), why: 'Shoppers line up here for the register.' },
  { ...rect(6.0, -2.55, 3.6, 1.5), why: 'The cashier stands behind the counter.' },
  { ...rect(-7.2, 1.8, 1.6, 1.8), why: 'Keep the Staff only door clear.' },
];

// A brand new shop opens with three shelves (the game picks three products at random, see
// pickStarter; true means the classic apples, bread and milk). More shelves can be built once the
// shop grows into a new room. Shops saved before this keep their original six.
export const STARTER_PRODUCTS = [0, 1, 2];
// Before the shop grows into a new room it can hold this many shelves: the three it opens with
// and up to three more.
export const BASE_SHELVES = 6;
// How many more shelves fit before the shop needs a new room (Infinity once it has one).
export function baseShelvesLeft(layout) {
  if ((layout.plots ?? ['base']).length >= 2) return Infinity;
  return Math.max(0, BASE_SHELVES - layout.fixtures.filter(f => f.kind === 'shelf').length);
}
// The original shop, plus the fixed fixtures that come with upgrades.
export function defaultLayout(owned = [], { starter = false } = {}) {
  const pick = starter === true ? STARTER_PRODUCTS : starter;
  const fixtures = SHELVES.map((s, b) => ({ id: 'shelf' + b, kind: 'shelf', x: s.x, z: s.z, rot: 0, product: s.product, day: 0 }))
    .filter((f, b) => !pick || b < pick.length).map((f, b) => (pick ? { ...f, product: pick[b] } : f));
  fixtures.push(...fixedFixtures(owned));
  return { rev: 0, nextId: SHELVES.length, plots: ['base'], fixtures };
}
export function fixedFixtures(owned = []) {
  const list = [{ id: 'register0', kind: 'register', x: CHECKOUT.x, z: CHECKOUT.z, rot: 0, fixed: true, day: 0 }];
  if (owned.includes('freezer')) list.push({ id: 'freezer', kind: 'freezer', x: FREEZER.x, z: FREEZER.z, rot: 0, product: 6, fixed: true, day: 0 });
  if (owned.includes('aquarium')) list.push({ id: 'aquarium', kind: 'aquarium', x: AQUARIUM.x, z: AQUARIUM.z, rot: 0, fixed: true, day: 0 });
  return list;
}
// Accepts a layout, or a list of owned upgrades (meaning the original shop).
const layoutCache = new Map();
export function asLayout(x) {
  if (x && Array.isArray(x.fixtures)) return x;
  const key = [...(x ?? [])].sort().join(',');
  if (!layoutCache.has(key)) layoutCache.set(key, defaultLayout(x ?? []));
  return layoutCache.get(key);
}
export const sizeOf = f => { const k = FIXTURE_KINDS[f.kind]; return f.rot === 90 ? { w: k.d, d: k.w } : { w: k.w, d: k.d }; };
export const fixtureRect = f => { const { w, d } = sizeOf(f); return rect(f.x, f.z, w, d, f.kind); };
// Extra checkouts (issue: more than one register): where the customer and the cashier stand.
// Turn 0: cashier behind (+z) facing the customer, customer in front (-z) facing the counter.
export const MAX_EXTRA_CHECKOUTS = 2;
export const LANE_GAP = 0.95;
export function laneSpots(f) {
  // Turned (the view turns fixtures by -90°): the cashier ends up on the -x side, the customer on +x.
  if (f.rot === 90) return { cashier: { x: f.x - LANE_GAP, z: f.z, heading: Math.PI / 2 }, customer: { x: f.x + LANE_GAP, z: f.z, heading: -Math.PI / 2 } };
  return { cashier: { x: f.x, z: f.z + LANE_GAP, heading: Math.PI }, customer: { x: f.x, z: f.z - LANE_GAP, heading: 0 } };
}
export const checkoutsOf = layout => (layout?.fixtures ?? []).filter(f => f.kind === 'checkout');
// Build grid (issue #12 fix): buildable fixtures take whole 0.5 m grid squares, so the
// green footprint in build mode always lines up with the grid. The model sits in the middle
// of its squares; walking still uses the model's real size (fixtureRect).
export const BUILD_GRID = 0.5;
const toCells = v => Math.ceil(v / BUILD_GRID - 1e-9) * BUILD_GRID;
export const cellSizeOf = f => { const { w, d } = sizeOf(f); return FIXTURE_KINDS[f.kind]?.fixed ? { w, d } : { w: toCells(w), d: toCells(d) }; };
export const cellRect = f => { const { w, d } = cellSizeOf(f); return rect(f.x, f.z, w, d, f.kind); };
// Snap a wanted centre so the footprint's edges sit on grid lines.
export function snapToGrid(kind, rot, x, z) {
  const { w, d } = cellSizeOf({ kind, rot });
  const edge = v => Math.round(v / BUILD_GRID) * BUILD_GRID;
  const r = v => Math.round(v * 1000) / 1000;
  return { x: r(edge(x - w / 2) + w / 2), z: r(edge(z - d / 2) + d / 2) };
}

// Every product slot gets a stable id made from its fixture's id, so baskets and stock
// survive a move. Shelf slots: 3 levels × 2 sides × 3 along the shelf = 18.
export function slotsOfFixture(f) {
  const slots = [];
  if (f.kind === 'shelf') {
    SHELF_LEVELS.forEach((y, l) => [-1, 1].forEach(side => {
      for (let j = 0; j < 3; j++) {
        const along = -0.9 + j * 0.9, id = `${f.id}-l${l}-${side < 0 ? 'w' : 'e'}${j}`;
        if (f.rot === 90) slots.push({ id, product: f.product, x: f.x + along, y: y + 0.06, z: f.z + side * 0.52, axis: 'z', side, shelf: f.z, fixture: f.id });
        else slots.push({ id, product: f.product, x: f.x + side * 0.52, y: y + 0.06, z: f.z + along, axis: 'x', side, shelf: f.x, fixture: f.id });
      }
    }));
  } else if (f.kind === 'freezer') {
    for (let j = 0; j < 4; j++) for (const row of [0, 1]) slots.push({
      id: `freezer-${j}-${row}`, product: 6,
      x: f.x - 0.84 + j * 0.56, y: 0.84, z: f.z - 0.2 + row * 0.3,
      axis: 'z', side: -1, shelf: f.z, fixture: f.id,
    });
  }
  return slots;
}
export function shelfSlots() { return asLayout([]).fixtures.flatMap(slotsOfFixture); }
export function freezerSlots() { return slotsOfFixture(fixedFixtures(['freezer'])[1]); }
const slotCache = new WeakMap();
export function allSlots(x) {
  const layout = asLayout(x);
  if (!slotCache.has(layout)) slotCache.set(layout, layout.fixtures.flatMap(slotsOfFixture));
  return slotCache.get(layout);
}

// Every blocking footprint, as axis-aligned rectangles. The player's collision and
// the navigation grid are both built from this one list.
export function obstacleRects(x) {
  const list = asLayout(x).fixtures.map(fixtureRect);
  for (const p of PLANTS) list.push(rect(p.x, p.z, 0.45, 0.45, 'plant'));
  for (const d of decorShown(x)) list.push({ ...rect(d.x, d.z, d.w, d.d, 'decor'), id: d.id });
  return list;
}
// The floor decor that is out: pieces in rooms not bought yet are not there, and anything a
// built fixture overlaps is packed away.
export function decorShown(x) {
  const layout = asLayout(x), fx = layout.fixtures.map(fixtureRect);
  return DECOR.filter(d => {
    if (d.plot && !layout.plots.includes(d.plot)) return false;
    const r = rect(d.x, d.z, d.w, d.d);
    return !fx.some(o => o.minX < r.maxX && o.maxX > r.minX && o.minZ < r.maxZ && o.maxZ > r.minZ);
  });
}
// Where a shopper (or clerk) stands to reach a shelf side: one port per side.
export function shelfPorts(x) {
  const ports = [];
  for (const f of asLayout(x).fixtures) {
    if (f.kind === 'shelf') for (const side of [-1, 1]) ports.push(f.rot === 90
      ? { fixture: f.id, product: f.product, side, x: f.x, z: f.z + side * 1.35 }
      : { fixture: f.id, product: f.product, side, x: f.x + side * 1.35, z: f.z });
    else if (f.kind === 'freezer') ports.push({ fixture: f.id, product: 6, side: -1, x: f.x, z: f.z - 0.95 });
  }
  return ports;
}
export const decorCount = x => asLayout(x).fixtures.filter(f => FIXTURE_KINDS[f.kind]?.decor).length;
