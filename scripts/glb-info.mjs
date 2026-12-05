// Reads size facts from a .glb file without any libraries: triangles, raw bounds,
// external images and animation names. Used by the asset check and inventory.
import { readFileSync } from 'node:fs';
export function glbInfo(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(path + ' is not a .glb file');
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
  let tris = 0; const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const m of json.meshes || []) for (const p of m.primitives) {
    const pos = json.accessors[p.attributes.POSITION];
    tris += (p.indices != null ? json.accessors[p.indices].count : pos.count) / 3;
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos.min[k]); max[k] = Math.max(max[k], pos.max[k]); }
  }
  return {
    bytes: buf.length, tris,
    size: max.map((v, k) => +(v - min[k]).toFixed(3)),
    images: (json.images || []).filter(i => i.uri).map(i => i.uri),
    animations: (json.animations || []).map(a => a.name),
  };
}
