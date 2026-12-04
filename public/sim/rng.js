// Small, fast seeded random numbers (mulberry32). The state is a single
// uint32 that lives inside the game state, so saves and replays stay exact.
export function nextRandom(state) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function pickRandom(state, list) {
  return list[Math.floor(nextRandom(state) * list.length)];
}
export function seedFrom(value) {
  // Turn any string or number into a non-zero uint32 seed.
  const s = String(value);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) || 1;
}
