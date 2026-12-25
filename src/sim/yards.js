// The yards of the farmsteads (view/farmsteads.js puts them there): the painted fields stop round them. No three.js here: the ground worker (view/tileWorker.js) reads it too.
import { R, smooth } from './planet.js';

export const YARD = 27;   // a yard's radius (m)
const yards = new Map(), list = [], at = v => Math.floor(v * R / 64) + 128, keyOf = (i, j, k) => (i * 256 + j) * 256 + k;

// How much of the painted fields stays at a place (1 = all, 0 = a farm's yard, which is grass).
export function fieldLeft(x, y, z) {
  const l = yards.get(keyOf(at(x), at(y), at(z))); if (!l) return 1;
  let m = 1; for (const d of l) m = Math.min(m, smooth(YARD, YARD + 16, Math.hypot(x - d.x, y - d.y, z - d.z) * R));
  return m;
}
export function addYard(d) {
  const e = (YARD + 16) / R; list.push(d.x, d.y, d.z);
  for (let i = at(d.x - e); i <= at(d.x + e); i++) for (let j = at(d.y - e); j <= at(d.y + e); j++) for (let k = at(d.z - e); k <= at(d.z + e); k++) { const q = keyOf(i, j, k), l = yards.get(q); if (l) l.push(d); else yards.set(q, [d]); }
}
// All of them as numbers, for the worker, and back.
export const yardList = () => Float64Array.from(list);
export const setYards = a => { yards.clear(); list.length = 0; for (let i = 0; i < a.length; i += 3) addYard({ x: a[i], y: a[i + 1], z: a[i + 2] }); };
