// Checks the asset registry. Pure: no Babylon, no DOM, no file system.
// `files` maps a URL (relative to /assets/) to its size in bytes, or is missing it.
export function validateManifest(m, files = null) {
  const errors = [];
  if (!m || typeof m !== 'object' || !m.assets) return ['manifest has no assets'];
  const num = v => typeof v === 'number' && Number.isFinite(v);
  let total = 0;
  for (const [id, a] of Object.entries(m.assets)) {
    if (!/^[a-z]+\.[a-z0-9-]+$/.test(id)) errors.push(`${id}: id must look like kind.name`);
    if (typeof a.url !== 'string' || !/^[a-z]+\/[a-z0-9-]+\.glb$/.test(a.url)) errors.push(`${id}: url must be folder/name.glb`);
    if (!num(a.scale) || a.scale <= 0 || a.scale > 20) errors.push(`${id}: scale must be a positive number`);
    if (!num(a.rotationY ?? 0)) errors.push(`${id}: rotationY must be a number`);
    if (!Array.isArray(a.offset) || a.offset.length !== 3 || !a.offset.every(num)) errors.push(`${id}: offset must be [x,y,z]`);
    if (!Array.isArray(a.bounds) || a.bounds.length !== 3 || !a.bounds.every(v => num(v) && v > 0)) errors.push(`${id}: bounds must be three sizes`);
    if (!m.packs?.[a.pack]) errors.push(`${id}: unknown pack ${a.pack}`);
    if (typeof a.file !== 'string' || !a.file) errors.push(`${id}: missing source file`);
    if (a.animations) for (const [role, clip] of Object.entries(a.animations)) if (typeof clip !== 'string' || !clip) errors.push(`${id}: animation ${role} needs a clip name`);
    if (files) {
      const size = files[a.url];
      if (size == null) errors.push(`${id}: missing file ${a.url}`);
      else {
        const kind = a.url.split('/')[0];
        const cap = { products: m.budget?.productBytes, fixtures: m.budget?.fixtureBytes, characters: m.budget?.characterBytes, decor: m.budget?.productBytes }[kind];
        if (cap && size > cap) errors.push(`${id}: ${size} bytes is over the ${kind} budget of ${cap}`);
      }
    }
  }
  if (files) {
    total = Object.entries(files).reduce((t, [, s]) => t + s, 0);
    if (m.budget?.totalBytes && total > m.budget.totalBytes) errors.push(`assets total ${total} bytes is over budget`);
  }
  for (const map of ['products', 'fixtures', 'characters', 'decor']) for (const [key, id] of Object.entries(m[map] || {})) {
    const ids = Array.isArray(id) ? id : [id];
    for (const i of ids) if (!m.assets[i]) errors.push(`${map}.${key} points at unknown asset ${i}`);
  }
  // A pack is either an official CC0 download or our own work, made by the scripts in tools/blender.
  const official = i => /^https:\/\/(kenney\.nl|quaternius\.com|kaylousberg\.itch\.io)\//.test(i.url || '') && /CC0/.test(i.license || '');
  const ours = i => i.original === true && i.url === 'https://github.com/lkilpatrick/Seaside-grocery.app' && i.license === 'Made for this game';
  for (const [p, info] of Object.entries(m.packs || {})) if (!official(info) && !ours(info)) errors.push(`pack ${p} needs an official URL and CC0 license, or to be marked as made for this game`);
  for (const [id, a] of Object.entries(m.assets)) if (m.packs?.[a.pack]?.original && !/^tools\/blender\/[a-z_]+\.py$/.test(a.file || '')) errors.push(`${id}: name the script in tools/blender that makes it`);
  return errors;
}
// JSON.parse keeps the last of two equal keys, so look for repeats in the text itself.
export function duplicateIds(text) {
  const seen = new Set(), dup = [];
  for (const [, id] of text.matchAll(/^\s{4}"([a-z]+\.[a-z0-9-]+)":\s*\{/gm)) { if (seen.has(id)) dup.push(id); seen.add(id); }
  return dup;
}
