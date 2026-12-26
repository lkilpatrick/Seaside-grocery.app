// Slow devices only: when frames stay slow, the 3D picture is drawn with a few dots fewer and
// stretched to fit. Text, buttons and menus are not part of that picture, so they stay sharp.
// It waits for two slow spells in a row and never goes up and down with the moment, so nothing
// flickers. If a step does not help (the graphics card was not the slow part), it is undone.
export const SCALES = [1, 0.85, 0.7];
export const SLOW = 45; // milliseconds a frame: about 22 frames a second

const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1];

export function createQuality({ scales = SCALES, slow = SLOW, spell = 3000, fewest = 12 } = {}) {
  let step = 0, times = [], total = 0, slowSpells = 0, warmingUp = true, before = 0, done = false;
  return {
    get scale() { return scales[step]; },
    // Call once a frame with the time since the last one. True means: the scale has just changed.
    frame(ms) {
      if (done || !(ms > 0) || ms > 1000) return false; // a long gap is a hidden tab, not a slow frame
      times.push(ms); total += ms;
      if (total < spell || times.length < fewest) return false;
      const now = middle(times); times = []; total = 0;
      if (warmingUp) { warmingUp = false; return false; } // models are still arriving, or the size just changed
      if (before) {
        const helped = now < before * 0.92; before = 0;
        if (!helped) { step--; done = true; return true; }
      }
      slowSpells = now > slow ? slowSpells + 1 : 0;
      if (slowSpells < 2) return false;
      if (step === scales.length - 1) { done = true; return false; }
      before = now; step++; slowSpells = 0; warmingUp = true;
      return true;
    },
  };
}
