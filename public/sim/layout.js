// Where things are in the shop, in metres. Plain numbers only, so the
// simulation, the 3D view and tests all agree on the same layout.
export const SHELF_LEVELS = [0.46, 0.94, 1.42];
// Each shelf block holds one product: index = block * 2 + (back row ? 1 : 0).
export const SHELVES = [];
for (const [i, x] of [-5, -1, 3].entries()) for (const z of [0, 3.6]) SHELVES.push({ x, z, product: i * 2 + (z ? 1 : 0) });
export const CHECKOUT = { x: 5.4, z: -3.9 };
export const FREEZER = { x: 0, z: 6.55 };

// Every product slot gets a stable id. Ids never change between versions,
// because the basket stores them.
export function shelfSlots() {
  const slots = [];
  SHELVES.forEach((s, b) => SHELF_LEVELS.forEach((y, l) => [-1, 1].forEach(side => {
    for (let j = 0; j < 3; j++) slots.push({
      id: `shelf${b}-l${l}-${side < 0 ? 'w' : 'e'}${j}`, product: s.product,
      x: s.x + side * 0.52, y: y + 0.06, z: s.z - 0.9 + j * 0.9,
      axis: 'x', side, shelf: s.x,
    });
  })));
  return slots;
}
export function freezerSlots() {
  const slots = [];
  for (let j = 0; j < 4; j++) for (const row of [0, 1]) slots.push({
    id: `freezer-${j}-${row}`, product: 6,
    x: FREEZER.x - 0.84 + j * 0.56, y: 0.84, z: FREEZER.z - 0.2 + row * 0.3,
    axis: 'z', side: -1, shelf: FREEZER.z,
  });
  return slots;
}
export function allSlots(owned) {
  return owned.includes('freezer') ? shelfSlots().concat(freezerSlots()) : shelfSlots();
}

// ---- Floor, walls and fixtures that block walking (issue #5) ----
// The floor is 16 m by 15 m. Walls are at x = ±8 and z = ±7.5.
export const FLOOR = { minX: -8, maxX: 8, minZ: -7.5, maxZ: 7.5 };
export const AQUARIUM = { x: -7.35, z: -4.3 };
export const PLANTS = [{ x: -7, z: 6.5 }, { x: 7, z: 6.5 }, { x: -7, z: -6.6 }];
// Where customers come in, wait to pay, and where the player stands to serve.
export const DOOR = { x: 0, z: -7.05 };
export const COUNTER_SPOT = { x: 5.4, z: -5.3 };
export const REGISTER_SPOT = { x: 5.4, z: -2.4 };
// Day 1's first shoppers wait here, just inside the door, to ask for help.
export const HELP_SPOT = { x: 1.6, z: -5.8 };
// The line for the register: the first spot is at the counter, the rest trail towards the door.
export const QUEUE_SPOTS = [COUNTER_SPOT, { x: 4.3, z: -5.6 }, { x: 3.2, z: -5.85 }, { x: 2.1, z: -6.1 }, { x: 1.0, z: -6.35 }];
const rect = (x, z, w, d, kind) => ({ kind, minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
// Every blocking footprint, as axis-aligned rectangles. The player's collision and
// the navigation grid are both built from this one list.
export function obstacleRects(owned = []) {
  const list = SHELVES.map(s => rect(s.x, s.z, 1.8, 2.8, 'shelf'));
  list.push(rect(CHECKOUT.x, CHECKOUT.z, 2.5, 1.3, 'register'));
  for (const p of PLANTS) list.push(rect(p.x, p.z, 0.45, 0.45, 'plant'));
  if (owned.includes('freezer')) list.push(rect(FREEZER.x, FREEZER.z, 2.4, 0.9, 'freezer'));
  if (owned.includes('aquarium')) list.push(rect(AQUARIUM.x, AQUARIUM.z, 0.9, 2.0, 'aquarium'));
  return list;
}
// Where a shopper stands to reach a shelf side (one port per side, issue #5 review).
export function shelfPorts(owned = []) {
  const ports = [];
  for (const s of SHELVES) for (const side of [-1, 1]) ports.push({ product: s.product, side, x: s.x + side * 1.35, z: s.z });
  if (owned.includes('freezer')) ports.push({ product: 6, side: -1, x: FREEZER.x, z: FREEZER.z - 0.95 });
  return ports;
}
