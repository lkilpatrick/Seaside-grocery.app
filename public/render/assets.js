// Loads curated models once per URL and hands out independent copies.
// Never required: if a model is missing, slow or broken, `has` stays false and
// the game keeps drawing its procedural shape.
export function createAssets(B, scene, manifest, { base = '/assets/', timeoutMs = 8000, concurrency = 4, warn = (...a) => console.warn(...a) } = {}) {
  const byUrl = new Map();   // url -> Promise<container|null>
  const ready = new Map();   // asset id -> container
  const stats = { requests: 0, loaded: 0, failed: 0, copies: 0 };
  let active = 0; const waiting = [];
  const slot = () => new Promise(res => { if (active < concurrency) { active++; res(); } else waiting.push(res); });
  const free = () => { const next = waiting.shift(); if (next) next(); else active--; };
  const timeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' took too long')), ms))]);

  const textures = new Map();
  function plainTexture(src) {
    const key = src.url + '|' + [src.uOffset, src.vOffset, src.uScale, src.vScale, src.wAng].join(',');
    if (textures.has(key)) return textures.get(key);
    // The loader names buffer images "data:" + their path; real data URIs stay as they are.
    const url = /^data:\//.test(src.url) ? src.url.slice(5) : src.url;
    // If the image cannot load again, go back to the loader's copy so the shop never waits on it.
    const tex = new B.Texture(url, scene, false, src.invertY, src.samplingMode, null, () => { for (const m of scene.materials) if (m.diffuseTexture === tex) m.diffuseTexture = src; });
    for (const k of ['uOffset', 'vOffset', 'uScale', 'vScale', 'uAng', 'vAng', 'wAng', 'wrapU', 'wrapV', 'coordinatesIndex']) tex[k] = src[k];
    tex.hasAlpha = src.hasAlpha;
    textures.set(key, tex);
    return tex;
  }

  // glTF uses physically based materials. The shop is lit with simple lights,
  // so copy each one to a standard material that matches the procedural look.
  function soften(container) {
    const swap = new Map();
    for (const mat of container.materials) {
      if (!(mat instanceof B.PBRMaterial)) continue;
      const s = new B.StandardMaterial(mat.name + ' (shop)', scene);
      // The loader decodes base colour to linear light; the shop renders in gamma
      // space, so load the same image again as an ordinary (sRGB) texture.
      s.diffuseTexture = mat.albedoTexture ? plainTexture(mat.albedoTexture) : null;
      if (mat.albedoColor) s.diffuseColor = mat.albedoTexture ? new B.Color3(1, 1, 1) : mat.albedoColor.clone();
      s.specularColor = new B.Color3(.06, .06, .06);
      s.backFaceCulling = mat.backFaceCulling;
      swap.set(mat, s);
    }
    for (const m of container.meshes) if (m.material && swap.has(m.material)) m.material = swap.get(m.material);
    for (const [old, s] of swap) { container.materials.splice(container.materials.indexOf(old), 1); container.materials.push(s); s._isShared = true; old.dispose(false, false); }
  }

  function loadUrl(url) {
    if (byUrl.has(url)) return byUrl.get(url);
    const p = (async () => {
      await slot();
      stats.requests++;
      try {
        if (!B.SceneLoader?.IsPluginForExtensionAvailable?.('.glb')) throw new Error('the glTF loader is not available');
        const cut = url.lastIndexOf('/') + 1;
        const c = await timeout(B.SceneLoader.LoadAssetContainerAsync(base + url.slice(0, cut), url.slice(cut), scene), timeoutMs, url);
        soften(c); stats.loaded++; return c;
      } catch (e) { stats.failed++; warn('Using the drawn model instead of ' + url + ': ' + (e?.message || e)); return null; }
      finally { free(); }
    })();
    byUrl.set(url, p);
    return p;
  }

  async function load(id) {
    const a = manifest.assets?.[id];
    if (!a) return null;
    const c = await loadUrl(a.url);
    if (c) ready.set(id, c);
    return c;
  }

  // Waits for the listed models, but never longer than `ms`: the shop must open.
  function preload(ids, ms = timeoutMs) {
    return Promise.race([Promise.all(ids.map(load)), new Promise(res => setTimeout(res, ms))]).then(() => ready.size);
  }

  // A fresh copy under `parent`, with its own transforms (and its own skeleton and
  // animations for characters). Geometry, materials and textures stay shared.
  function instantiate(id, parent, name = id) {
    const c = ready.get(id), a = manifest.assets[id];
    if (!c || !a) return null;
    const copy = c.instantiateModelsToScene(n => name + ' ' + n, false, { doNotInstantiate: true });
    const root = new B.TransformNode(name + ' asset', scene);
    root.parent = parent;
    root.scaling.setAll(a.scale);
    root.rotation.y = a.rotationY || 0;
    root.position.set(...a.offset);
    for (const r of copy.rootNodes) r.parent = root;
    for (const m of root.getChildMeshes()) { m.isPickable = false; m.metadata = { ...(m.metadata || {}), asset: id }; }
    root.metadata = { asset: id };
    stats.copies++;
    return { root, animations: copy.animationGroups, skeletons: copy.skeletons };
  }

  return { load, preload, instantiate, has: id => ready.has(id), stats: () => ({ ...stats, urls: byUrl.size, ready: [...ready.keys()] }), manifest };
}
