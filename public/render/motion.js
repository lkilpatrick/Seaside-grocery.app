// The view follows the simulation. No step here can change a route, sale or arrival time.
import { WALK_SPEED } from '../sim/nav.js';

// Face the actual displacement, including sub-centimetre frames on fast displays.
// On a sharp reversal, turn through the first part in place before taking a step.
export function movePerson(person, x, z, pace, dt, restHeading) {
  const dx = x - person.x, dz = z - person.z, distance = Math.hypot(dx, dz);
  const rotation = person.root.rotation, moving = distance > 1e-5;
  const target = moving ? Math.atan2(dx, dz) : restHeading ?? rotation.y;
  const delta = target - rotation.y, turn = Math.atan2(Math.sin(delta), Math.cos(delta));
  const rate = moving ? 13 * pace / WALK_SPEED : 6;
  const remaining = turn * Math.exp(-rate * dt);
  rotation.y += turn - remaining;
  if (!moving || dt <= 0 || (distance <= 3 && Math.abs(remaining) > Math.PI / 2)) return false;
  // Allow a little catch-up after turning. Keep a walking pace through the door,
  // even when the simulation has removed the walker and the target is outside.
  const step = pace * 1.25 * dt;
  const fraction = distance > 3 ? 1 : Math.min(1, step / distance);
  person.x += dx * fraction;
  person.z += dz * fraction;
  return true;
}

// Sample the grown-up's path 80 cm back. Include the current partial segment every
// frame so the child doesn't stop and restart between saved points on the trail.
export function followTarget(kid, x, z, blocked) {
  const trail = kid.trail ??= [{ x: kid.x, z: kid.z }];
  const last = trail.at(-1);
  let need = .8, tx = x, tz = z;
  for (let i = trail.length - 1; i >= 0; --i) {
    const p = trail[i], dx = p.x - tx, dz = p.z - tz, length = Math.hypot(dx, dz);
    if (length >= need) {
      tx += dx * need / length;
      tz += dz * need / length;
      if (i) trail.splice(0, i);
      break;
    }
    need -= length;
    tx = p.x;
    tz = p.z;
  }
  if (Math.hypot(x - last.x, z - last.z) >= .05) trail.push({ x, z });
  // When the grown-up doubles back, two points 80 cm apart along the trail
  // can be on top of each other. Pass on one clear side until the turn ends.
  // Get their new direction from this frame, as the last sample may precede the turn.
  const dx = x - (kid.prevX ?? x), dz = z - (kid.prevZ ?? z), travel = Math.hypot(dx, dz);
  kid.prevX = x;
  kid.prevZ = z;
  if (Math.hypot(tx - x, tz - z) >= .7) kid.aside = null;
  else if (!kid.aside && blocked && travel > 1e-5 &&
           (kid.x - x) * dx + (kid.z - z) * dz > travel * .12) {
    const nx = -dz / travel, nz = dx / travel;
    const across = (kid.x - x) * nx + (kid.z - z) * nz;
    const side = Math.sign(across) || 1;
    for (const gap of [.57, .46, -.57, -.46]) {
      const step = side * gap - across;
      const px = kid.x + nx * step, pz = kid.z + nz * step;
      if (!blocked(px, pz, .18)) {
        kid.aside = { x: px, z: pz };
        break;
      }
    }
  }
  return kid.aside ?? { x: tx, z: tz };
}
