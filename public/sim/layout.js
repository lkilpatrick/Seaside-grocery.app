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
