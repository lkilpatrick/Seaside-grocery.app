// Daylight follows the shop clock: soft morning light at 9, a high bright sun at midday and a
// golden sunset at 5 when the shop closes. Lights, the sky colour, the sea haze and the painted
// window views all move together. Cheap: a few colour blends a frame, no new meshes.
const KEYS = [
  // hour, sun direction, sun colour, sun strength, sky light, sky colour, light off the floor, sky/haze, window tint
  // ...plus warm: how much the whole picture is tinted towards sunset orange (0 to 1).
  { h: 9, dir: [-0.65, -1, 0.45], sun: [1, 0.9, 0.74], sunI: 0.52, skyI: 0.84, sky: [1, 0.98, 0.94], ground: [0.66, 0.6, 0.52], clear: [0.66, 0.87, 0.95], view: [1, 1, 1], warm: 0.08 },
  { h: 12.5, dir: [-0.2, -1, 0.15], sun: [1, 0.97, 0.9], sunI: 0.6, skyI: 0.9, sky: [1, 1, 0.98], ground: [0.68, 0.63, 0.55], clear: [0.56, 0.84, 0.96], view: [1, 1, 1], warm: 0 },
  { h: 15, dir: [0.45, -0.85, -0.25], sun: [1, 0.84, 0.62], sunI: 0.55, skyI: 0.86, sky: [1, 0.93, 0.84], ground: [0.67, 0.56, 0.46], clear: [0.76, 0.86, 0.9], view: [1, 0.92, 0.82], warm: 0.35 },
  { h: 17, dir: [0.7, -0.62, -0.35], sun: [1, 0.55, 0.3], sunI: 0.62, skyI: 0.86, sky: [1, 0.8, 0.64], ground: [0.6, 0.42, 0.36], clear: [1, 0.7, 0.56], view: [1, 0.68, 0.52], warm: 1 },
];
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
export function lightAt(hour) {
  const h = Math.max(KEYS[0].h, Math.min(KEYS.at(-1).h, hour));
  let i = 0;
  while (i < KEYS.length - 2 && h > KEYS[i + 1].h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (h - a.h) / (b.h - a.h), e = t * t * (3 - 2 * t);
  const out = {};
  for (const k of Object.keys(a)) out[k] = Array.isArray(a[k]) ? mix3(a[k], b[k], e) : mix(a[k], b[k], e);
  out.h = h;
  return out;
}
export function createSky({ B, scene, sun, sky, views = [] }) {
  // The warm grade: Babylon's colour curves push the whole picture towards orange at sunset.
  const ip = scene.imageProcessingConfiguration, curves = new B.ColorCurves();
  ip.colorCurvesEnabled = true; ip.colorCurves = curves;
  curves.globalHue = 30;
  // A window view shows its painting times the tint below, so sunset really colours the sea.
  for (const m of views) m.emissiveTexture = null;
  let last = -1, forced = null;
  return {
    // For tests and screenshots: show a given hour (null goes back to the clock).
    force(h) { forced = h; last = -1; },
    update(hour) {
      if (forced != null) hour = forced;
      if (Math.abs(hour - last) < 0.01) return;
      last = hour;
      const L = lightAt(hour);
      sun.direction.set(...L.dir);
      sun.diffuse.set(...L.sun); sun.intensity = L.sunI;
      sky.intensity = L.skyI; sky.diffuse.set(...L.sky); sky.groundColor.set(...L.ground);
      scene.clearColor.set(...L.clear, 1);
      scene.fogColor.set(...L.clear);
      for (const m of views) if (m.emissiveColor) m.emissiveColor.set(...L.view);
      curves.globalDensity = 38 * L.warm; curves.globalSaturation = 8 * L.warm;
    },
    get hour() { return last; },
  };
}
