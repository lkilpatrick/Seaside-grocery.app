// The "drawn look" (issue #53, anime style since the anime look: see docs/anime-look.md).
// Only rendering: nothing here touches the simulation or saves.
//
// 1. Cel shading: a material plugin for the game's standard materials. Each surface is either in
//    light or in shade, with one crisp edge that follows the sun. Shade leans lavender, light
//    takes a little of the sun's colour, shine is a small crisp highlight, and round things get
//    a thin rim of light. Flat things (signs, labels, speech bubbles, anything with its lights
//    off) are left alone.
// 2. Soft coloured lines: one full-screen pass that draws a line wherever depth jumps or the
//    surface turns sharply, read from Babylon's geometry buffer. The line is a dark version of
//    the colour it belongs to. Its cost does not grow with the number of things in the shop,
//    and it works for animated characters too.

export const INK = [0.29, 0.2, 0.33]; // plum: mixed into every line
// Line width in pixels for a screen this tall (1.2 to 2.3).
export const LINE_WIDTH = h => Math.max(1.2, Math.min(2.3, h / 540));

// The two tones the shader uses, for tests and for anyone tuning the look. `edge` is how far a
// surface must face the sun (-1 away, 1 straight at it) to be in the light.
export const BANDS = { edge: 0.08, soft: 0.02, shade: [0.8, 0.77, 0.92], lit: [1.04, 1.02, 0.99] };
export function toonBand(facing) {
  const { edge, soft } = BANDS, t = Math.min(1, Math.max(0, (facing - edge + soft) / (2 * soft)));
  return t * t * (3 - 2 * t);
}
// Rim light: how edge-on a round surface must be, and how much light it adds.
export const RIM = { from: 0.66, to: 0.72, light: 0.22 };

export const FLAT = /bubble|tag|sign|label|screen|monitor|text|sky|shadow|contact|ghost|footprint|grid|pick|proxy|selection|outside|boardwalk|door opening/i;
export const isFlat = m => !m || m.disableLighting || FLAT.test(m.name ?? '');

export function setupLook(B, scene, camerasOf) {
  let on = false, ready = false;
  const g = BANDS;
  const sunDir = new B.Vector3(0.45, 0.8, -0.35), sunTint = new B.Color3(1, 1, 1);
  // The plugin reads the shop's sun once a frame, so shade moves with the time of day.
  scene.onBeforeRenderObservable.add(() => {
    const sun = scene.lights.find(l => l instanceof B.DirectionalLight);
    if (!on || !sun) return;
    sun.direction.scaleToRef(-1, sunDir); sunDir.normalize();
    // Only a little of the sun's colour, so a sunset warms the shop without hiding its colours.
    sunTint.set(...['r', 'g', 'b'].map(k => 1 + (sun.diffuse[k] - 1) * 0.2));
  });
  const rims = (scene.getEngine().webGLVersion ?? 2) > 1; // the rim needs WebGL 2
  class ToonPlugin extends B.MaterialPluginBase {
    constructor(material) {
      super(material, 'SeasideToon', 200, { SEASIDE_TOON: false });
      this._enable(!isFlat(material));
    }
    prepareDefines(defines) { defines.SEASIDE_TOON = on && !isFlat(this._material); }
    getClassName() { return 'SeasideToonPlugin'; }
    getUniforms() {
      return {
        ubo: [{ name: 'seasideSun', size: 3, type: 'vec3' }, { name: 'seasideTint', size: 3, type: 'vec3' }],
        fragment: '#ifdef SEASIDE_TOON\nuniform vec3 seasideSun;\nuniform vec3 seasideTint;\n#endif',
      };
    }
    bindForSubMesh(ubo) {
      if (!on) return;
      ubo.updateVector3('seasideSun', sunDir); ubo.updateColor3('seasideTint', sunTint);
    }
    getCustomCode(shaderType) {
      if (shaderType !== 'fragment') return null;
      const f = v => v.toFixed(3), v3 = v => `vec3(${v.map(f).join(', ')})`;
      return {
        // Just before the standard material adds up its colour: replace the smooth light with two tones.
        '!vec3 emissiveColor=vEmissiveColor;': `
          #ifdef SEASIDE_TOON
          float seasideFacing = dot(normalW, seasideSun);
          float seasideLit = smoothstep(${f(g.edge - g.soft)}, ${f(g.edge + g.soft)}, seasideFacing);
          diffuseBase = mix(${v3(g.shade)}, ${v3(g.lit)} * seasideTint, seasideLit);
          ${rims ? `// Flat walls and floors do not get a rim: their direction never changes across the screen.
          float seasideRound = smoothstep(0.0005, 0.004, length(fwidth(normalW)));
          float seasideRim = smoothstep(${f(RIM.from)}, ${f(RIM.to)}, 1.0 - max(0.0, dot(normalW, viewDirectionW)));
          diffuseBase += seasideRim * seasideRound * smoothstep(-0.1, 0.3, seasideFacing) * ${f(RIM.light)};` : ''}
          #ifdef SPECULARTERM
          specularBase = vec3(smoothstep(0.42, 0.5, dot(specularBase, vec3(0.333)))) * 0.2;
          #endif
          #endif
          vec3 emissiveColor=vEmissiveColor;`,
      };
    }
  }
  B.RegisterMaterialPlugin('SeasideToon', m => (m instanceof B.StandardMaterial ? new ToonPlugin(m) : null));

  // Lines from depth and surface direction. Babylon keeps them in two large pictures; here the
  // depth travels in the spare fourth number of the direction, so there is one small picture to
  // fill and one to read.
  const store = B.Effect.ShadersStore, direction = 'gl_FragData[NORMAL_INDEX]=vec4(normalOutput,1.0);';
  store.geometryPixelShader = store.geometryPixelShader?.replace(direction, 'gl_FragData[NORMAL_INDEX]=vec4(normalOutput,vViewPos.z/vViewPos.w);');
  store.seasideInkFragmentShader = `
    precision highp float;
    varying vec2 vUV;
    uniform sampler2D textureSampler;
    uniform sampler2D shapeSampler;
    uniform vec2 texel;
    uniform vec3 inkColor;
    uniform float lineWidth;
    float depthEdge = 0.0, turnEdge = 0.0, nearest;
    vec2 nearUV;
    vec4 shapeAt(vec2 uv) { vec4 s = texture2D(shapeSampler, uv); if (s.w <= 0.0) s.w = 1000.0; return s; }
    void look(vec4 here, vec2 uv) {
      vec4 s = shapeAt(uv);
      depthEdge = max(depthEdge, abs(s.w - here.w) / min(here.w, s.w));
      turnEdge = max(turnEdge, 1.0 - dot(here.xyz, s.xyz));
      if (s.w < nearest) { nearest = s.w; nearUV = uv; }
    }
    void main(void) {
      // Bright, clear anime colour: a little more saturated.
      vec4 color = texture2D(textureSampler, vUV);
      vec3 c = clamp(mix(vec3(dot(color.rgb, vec3(0.299, 0.587, 0.114))), color.rgb, 1.16), 0.0, 1.0);
      vec4 here = shapeAt(vUV);
      nearest = here.w; nearUV = vUV;
      vec2 w = texel * lineWidth, k = w * 0.7071;
      look(here, vUV + vec2(w.x, 0.0)); look(here, vUV - vec2(w.x, 0.0));
      look(here, vUV + vec2(0.0, w.y)); look(here, vUV - vec2(0.0, w.y));
      // Most of the picture is the middle of something: no line, and nothing more to look up.
      if (depthEdge > 0.015 || turnEdge > 0.2) {
        look(here, vUV + k); look(here, vUV - k);
        look(here, vUV + vec2(k.x, -k.y)); look(here, vUV + vec2(-k.x, k.y));
        // Lines get lighter far away, so the shop does not turn dark from above.
        float fade = 1.0 - 0.6 * smoothstep(24.0, 60.0, here.w);
        // A clear line around the outside of things; only faint lines where a surface folds,
        // so boxy models read as shapes, not as stacks of blocks.
        float silhouette = smoothstep(0.04, 0.09, depthEdge) * 0.92;
        float crease = smoothstep(0.55, 0.9, turnEdge) * 0.4;
        // The line is a dark version of the thing in front, mixed with plum.
        vec3 line = mix(texture2D(textureSampler, nearUV).rgb * 0.42, inkColor, 0.45);
        c = mix(c, line, max(silhouette, crease) * fade);
      }
      gl_FragColor = vec4(c, color.a);
    }`;
  let gbuffer = null;
  const passes = [];
  function addOutlines() {
    const caps = scene.getEngine().getCaps(), K = B.Constants;
    if (!caps.textureHalfFloatRender || !caps.textureHalfFloatLinearFiltering || !store.geometryPixelShader?.includes('vec4(normalOutput,vViewPos.z')) return false;
    const small = { textureType: K.TEXTURETYPE_HALF_FLOAT, textureFormat: K.TEXTUREFORMAT_RGBA };
    gbuffer = scene.enableGeometryBufferRenderer(1.0, undefined, { [B.GeometryBufferRenderer.NORMAL_TEXTURE_TYPE]: small });
    if (!gbuffer) return false;
    gbuffer.enableDepth = false;
    for (const cam of camerasOf()) {
      const pp = new B.PostProcess('ink outlines', 'seasideInk', ['texel', 'inkColor', 'lineWidth'], ['shapeSampler'], 1.0, cam);
      pp.onApply = effect => {
        effect.setTexture('shapeSampler', gbuffer.getGBuffer().textures[0]);
        effect.setFloat2('texel', 1 / pp.width, 1 / pp.height);
        effect.setFloat3('inkColor', ...INK);
        // Thicker lines on big screens so they read like a pen, not a hairline.
        effect.setFloat('lineWidth', LINE_WIDTH(pp.height));
      };
      passes.push(pp);
    }
    return true;
  }
  // The classic look needs smooth edges. The canvas has them when the shop opened in that look; after
  // a switch in Settings, draw through a smoothed picture instead.
  let smooth = [];
  function smoothEdges(needed) {
    for (const pp of smooth.splice(0)) pp.dispose();
    if (!needed || scene.getEngine()._gl?.getContextAttributes?.()?.antialias) return;
    for (const cam of camerasOf()) { const pp = new B.PassPostProcess('smooth edges', 1.0, cam); pp.samples = 4; smooth.push(pp); }
  }
  function removeOutlines() {
    for (const pp of passes.splice(0)) pp.dispose();
    scene.disableGeometryBufferRenderer();
    gbuffer = null;
  }

  // Film-style grading suits a photographic look; a drawn look wants flat, honest colour.
  const ip = scene.imageProcessingConfiguration;
  let film = {}; // the shop's own grading, kept while the drawn look is on
  function set(enabled) {
    enabled = !!enabled;
    if (enabled === on && ready) return on;
    ready = true; on = enabled;
    smoothEdges(!on);
    for (const m of scene.materials) if (m instanceof B.StandardMaterial) m.markAsDirty(B.Material.AllDirtyFlag);
    if (on) {
      film = { toneMappingEnabled: ip.toneMappingEnabled, exposure: ip.exposure, contrast: ip.contrast, vignetteWeight: ip.vignetteWeight };
      ip.toneMappingEnabled = false; ip.exposure = 1.04; ip.contrast = 1.05; ip.vignetteWeight = 0.35;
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
