// The same picture with less work for the graphics card (see "Speed" in docs/anime-look.md).
// It matters most on computers and tablets with no fast graphics chip.
//
// 1. Cheaper sums. Babylon's shaders raise numbers to powers for every dot on the screen: for the
//    shine, and twice more to grade the colour. The sums here give the same colour (within one
//    step in 255) without them.
// 2. Ground is lit once. Floors, sand and rugs face straight up, so all of one gets the same light.
//    That light is worked out once a frame here, not again for every dot.
// 3. Textures are read once, not up to four times. Only things seen at a flat angle need more.
import { BANDS, FLAT, toonBand } from './look.js';

// x^2.2 and x^(1/2.2) for colours from 0 to 1.05, without powers.
const LINEAR = [0.555776, 0.983797, -0.867246, 0.328012];
const GAMMA = [0.912429, 0.161809, -0.032735, -0.042268];
export const toLinear = x => x * x * (LINEAR[0] + x * (LINEAR[1] + x * (LINEAR[2] + x * LINEAR[3])));
export function toGamma(x) {
  const a = Math.sqrt(x), b = Math.sqrt(a), c = Math.sqrt(b);
  return GAMMA[0] * a + GAMMA[1] * b + GAMMA[2] * c + GAMMA[3] * x;
}
const n = v => v.toFixed(6);
const FINISH = `
vec3 seasideLinear(vec3 x) { return x * x * (${n(LINEAR[0])} + x * (${n(LINEAR[1])} + x * (${n(LINEAR[2])} + x * ${n(LINEAR[3])}))); }
vec3 seasideGamma(vec3 x) { vec3 a = sqrt(x), b = sqrt(a), c = sqrt(b); return ${n(GAMMA[0])} * a + ${n(GAMMA[1])} * b + ${n(GAMMA[2])} * c + ${n(GAMMA[3])} * x; }
vec4 seasideFinish(vec4 result) {
  vec3 gain = vec3(1.0);
  #ifdef EXPOSURE
  gain *= exposureLinear;
  #endif
  #ifdef VIGNETTE
  vec2 at = gl_FragCoord.xy * vInverseScreenSize * 2.0 - 1.0;
  vec3 v = vec3(at * vignetteSettings1.xy + vignetteSettings1.zw, 1.0);
  gain *= mix(vignetteSettings2.rgb, vec3(1.0), pow(dot(v, v), vignetteSettings2.w));
  #endif
  #if TONEMAPPING==2
  result.rgb = seasideGamma(ACESFitted(seasideLinear(result.rgb) * gain));
  #else
  // With no film look, brightening the light is the same as brightening the finished colour.
  result.rgb *= seasideGamma(gain);
  #endif
  result.rgb = clamp(result.rgb, 0.0, 1.0);
  #ifdef CONTRAST
  result.rgb = contrast < 1.0 ? mix(vec3(0.5), result.rgb, contrast) : mix(result.rgb, result.rgb * result.rgb * (3.0 - 2.0 * result.rgb), contrast - 1.0);
  #endif
  #ifdef COLORCURVES
  float luma = getLuminance(result.rgb);
  vec2 m = clamp(vec2(luma * 3.0 - 1.5, luma * -3.0 + 1.5), 0.0, 1.0);
  vec4 curve = vCameraColorCurveNeutral + m.x * vCameraColorCurvePositive - m.y * vCameraColorCurveNegative;
  result.rgb = mix(vec3(luma), result.rgb * curve.rgb, curve.a);
  #endif
  return result;
}`;
const swap = (store, name, from, to) => {
  const text = store?.[name];
  if (!text?.includes(from)) return false;
  store[name] = text.split(from).join(to);
  return true;
};
// Must run before the first material is drawn. If a future Babylon words its shaders another way,
// nothing is changed and the shop looks the same, only slower (tests/game.spec.ts checks it took).
export function cheaperShaders(B) {
  B.Texture.DEFAULT_ANISOTROPIC_FILTERING_LEVEL = 1;
  const inc = B.Effect.IncludesShadersStore, main = B.Effect.ShadersStore;
  // Every material here has Babylon's usual shine, a 64th power: six multiplications.
  const shine = swap(inc, 'lightsFragmentFunctions', 'specComp=pow(specComp,max(1.,glossiness));',
    'specComp*=specComp;specComp*=specComp;specComp*=specComp;specComp*=specComp;specComp*=specComp;specComp*=specComp;');
  let finish = false;
  if (inc.imageProcessingFunctions && !inc.imageProcessingFunctions.includes('seasideFinish')) {
    finish = swap(main, 'defaultPixelShader', 'color.rgb=toLinearSpace(color.rgb);color=applyImageProcessing(color);', 'color=seasideFinish(color);');
    if (finish) inc.imageProcessingFunctions += FINISH;
  }
  return { shine, finish };
}

// Light for things that face straight up. `add(material)` once; the colour follows the time of day.
export function createGroundLight(B, scene, { sun, sky, drawn }) {
  const list = [], plain = new B.Color3(), toon = new B.Color3(), dir = new B.Vector3();
  scene.onBeforeRenderObservable.add(() => {
    sun.direction.normalizeToRef(dir);
    const up = -dir.y, lit = toonBand(up);
    for (const [i, k] of ['r', 'g', 'b'].entries()) {
      plain[k] = sky.diffuse[k] * sky.intensity + Math.max(0, up) * sun.diffuse[k] * sun.intensity;
      const tint = 1 + (sun.diffuse[k] - 1) * 0.2;
      toon[k] = BANDS.shade[i] * (1 - lit) + BANDS.lit[i] * tint * lit;
    }
    for (const g of list) g.material.emissiveColor.copyFrom(drawn() && !g.flat ? toon : plain);
  });
  return {
    add(material) {
      material.disableLighting = true;
      list.push({ material, flat: FLAT.test(material.name) });
      material.onDisposeObservable.addOnce(() => { const i = list.findIndex(g => g.material === material); if (i >= 0) list.splice(i, 1); });
      return material;
    },
  };
}
