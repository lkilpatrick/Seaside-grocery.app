// The "drawn look" (issue #53): toon shading and ink outlines, like a picture book.
// Only rendering: nothing here touches the simulation or saves.
//
// 1. Toon shading: a material plugin for the game's standard materials. The light a surface
//    gets snaps into three soft-edged steps, shade leans cool sea-teal and light leans warm,
//    and shine becomes a small crisp highlight. Flat things (signs, labels, speech bubbles,
//    anything with its lights off) are left alone.
// 2. Ink outlines: one full-screen pass that draws a line wherever depth jumps or the
//    surface turns sharply, read from Babylon's geometry buffer. Its cost does not grow with
//    the number of things in the shop, and it works for animated characters too.

export const INK = [0.09, 0.2, 0.23];

// The same three steps the shader uses, for tests and for anyone tuning the look.
export const BANDS = { low: 0.4, high: 0.78, soft: 0.05, shade: 0.66, mid: 0.88, lit: 1.04 };
export function toonBand(light) {
  const s = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const { low, high, soft, shade, mid, lit } = BANDS;
  return shade + (mid - shade) * s(low - soft, low + soft, light) + (lit - mid) * s(high - soft, high + soft, light);
}

const FLAT = /bubble|tag|sign|label|screen|monitor|text|sky|shadow|contact|ghost|footprint|grid|pick|proxy|selection|outside|boardwalk|door opening/i;
export const isFlat = m => !m || m.disableLighting || FLAT.test(m.name ?? '');

export function setupLook(B, scene, camerasOf) {
  let on = false;
  const g = BANDS;
  class ToonPlugin extends B.MaterialPluginBase {
    constructor(material) {
      super(material, 'SeasideToon', 200, { SEASIDE_TOON: false });
      this._enable(!isFlat(material));
    }
    prepareDefines(defines) { defines.SEASIDE_TOON = on && !isFlat(this._material); }
    getClassName() { return 'SeasideToonPlugin'; }
    getCustomCode(shaderType) {
      if (shaderType !== 'fragment') return null;
      const f = v => v.toFixed(3);
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: `
          #ifdef SEASIDE_TOON
          vec3 seasideToon(vec3 light) {
            float l = dot(light, vec3(0.299, 0.587, 0.114));
            float band = ${f(g.shade)} + ${f(g.mid - g.shade)} * smoothstep(${f(g.low - g.soft)}, ${f(g.low + g.soft)}, l)
                       + ${f(g.lit - g.mid)} * smoothstep(${f(g.high - g.soft)}, ${f(g.high + g.soft)}, l);
            vec3 tint = mix(vec3(0.80, 0.90, 0.96), vec3(1.0, 0.985, 0.95), smoothstep(${f(g.shade)}, ${f(g.lit)}, band));
            return vec3(band) * tint;
          }
          #endif`,
        // Just before the standard material adds up its colour: replace the smooth light with steps.
        '!vec3 emissiveColor=vEmissiveColor;': `
          #ifdef SEASIDE_TOON
          diffuseBase = seasideToon(diffuseBase);
          #ifdef SPECULARTERM
          specularBase = vec3(smoothstep(0.42, 0.5, dot(specularBase, vec3(0.333)))) * 0.22;
          #endif
          #endif
          vec3 emissiveColor=vEmissiveColor;`,
      };
    }
  }
  B.RegisterMaterialPlugin('SeasideToon', m => (m instanceof B.StandardMaterial ? new ToonPlugin(m) : null));

  // Ink outlines from depth and surface direction.
  B.Effect.ShadersStore.seasideInkFragmentShader = `
    precision highp float;
    varying vec2 vUV;
    uniform sampler2D textureSampler;
    uniform sampler2D depthSampler;
    uniform sampler2D normalSampler;
    uniform vec2 texel;
    uniform vec3 inkColor;
    uniform float unsignedNormals;
    float depthAt(vec2 uv) { float d = texture2D(depthSampler, uv).r; return d <= 0.0 ? 1000.0 : d; }
    vec3 normalAt(vec2 uv) { vec3 n = texture2D(normalSampler, uv).rgb; return unsignedNormals > 0.5 ? n * 2.0 - 1.0 : n; }
    void main(void) {
      vec4 color = texture2D(textureSampler, vUV);
      float d = depthAt(vUV);
      vec3 n = normalAt(vUV);
      float depthEdge = 0.0, turnEdge = 0.0;
      vec2 o[4];
      o[0] = vec2(texel.x, 0.0); o[1] = vec2(-texel.x, 0.0); o[2] = vec2(0.0, texel.y); o[3] = vec2(0.0, -texel.y);
      for (int i = 0; i < 4; i++) {
        float dd = depthAt(vUV + o[i]);
        depthEdge = max(depthEdge, abs(dd - d) / min(d, dd));
        turnEdge = max(turnEdge, 1.0 - dot(n, normalAt(vUV + o[i])));
      }
      // Lines get lighter far away, so the shop does not turn dark from above.
      float fade = 1.0 - smoothstep(18.0, 40.0, d);
      float edge = max(smoothstep(0.05, 0.12, depthEdge), smoothstep(0.28, 0.55, turnEdge)) * fade;
      gl_FragColor = vec4(mix(color.rgb, inkColor, edge * 0.85), color.a);
    }`;
  let gbuffer = null;
  const passes = [];
  function addOutlines() {
    gbuffer = scene.enableGeometryBufferRenderer(1.0);
    if (!gbuffer) return false;
    for (const cam of camerasOf()) {
      const pp = new B.PostProcess('ink outlines', 'seasideInk', ['texel', 'inkColor', 'unsignedNormals'], ['depthSampler', 'normalSampler'], 1.0, cam);
      pp.onApply = effect => {
        const t = gbuffer.getGBuffer().textures;
        effect.setTexture('depthSampler', t[0]);
        effect.setTexture('normalSampler', t[1]);
        effect.setFloat2('texel', 1 / pp.width, 1 / pp.height);
        effect.setFloat3('inkColor', ...INK);
        effect.setFloat('unsignedNormals', gbuffer.normalsAreUnsigned ? 1 : 0);
      };
      passes.push(pp);
    }
    return true;
  }
  function removeOutlines() {
    for (const pp of passes.splice(0)) pp.dispose();
    scene.disableGeometryBufferRenderer();
    gbuffer = null;
  }

  // Film-style grading suits a photographic look; a drawn look wants flat, honest colour.
  const ip = scene.imageProcessingConfiguration;
  const film = { toneMappingEnabled: ip.toneMappingEnabled, exposure: ip.exposure, contrast: ip.contrast, vignetteWeight: ip.vignetteWeight };
  function set(enabled) {
    enabled = !!enabled;
    if (enabled === on) return on;
    on = enabled;
    for (const m of scene.materials) if (m instanceof B.StandardMaterial) m.markAsDirty(B.Material.AllDirtyFlag);
    if (on) {
      ip.toneMappingEnabled = false; ip.exposure = 1.08; ip.contrast = 1.06; ip.vignetteWeight = 0.9;
      try { if (!addOutlines()) console.warn('Drawn look: outlines are not available on this device.'); }
      catch (e) { console.warn('Drawn look: no outlines (' + (e?.message || e) + ')'); removeOutlines(); }
    } else {
      Object.assign(ip, film);
      removeOutlines();
    }
    return on;
  }
  return { set, isOn: () => on, hasOutlines: () => passes.length > 0 };
}
