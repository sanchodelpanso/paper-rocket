// What travels between the game and its ground workers (tileWorker.js, crew.js): geometries as plain arrays, handed over and not copied. Only three's core by its path, never
// 'three' by its name: a worker knows no import map.
import * as THREE from '../../vendor/three/three.core.js';
import { R } from '../sim/planet.js';

// A geometry as numbers. `out` collects the buffers that change hands.
export function wrap(g, out) {
  if (!g) return null; const at = Object.entries(g.attributes).map(([name, a]) => { out.push(a.array.buffer); return [name, a.array, a.itemSize, a.normalized]; });
  out.push(g.index.array.buffer); const s = g.boundingSphere; return { at, index: g.index.array, ball: [s.center.x, s.center.y, s.center.z, s.radius] };
}
export function unwrap(p) {
  if (!p) return null; const g = new THREE.BufferGeometry(); for (const [name, a, size, norm] of p.at) g.setAttribute(name, new THREE.BufferAttribute(a, size, norm));
  g.setIndex(new THREE.BufferAttribute(p.index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...p.ball), p.ball[3]); return g;
}

// Several geometries with the same attributes as one.
export function join(list) {
  if (!list.length) return null; if (list.length === 1) return list[0];
  const g = new THREE.BufferGeometry(), total = list.reduce((a, q) => a + q.attributes.position.count, 0);
  for (const [name, a] of Object.entries(list[0].attributes)) { const arr = new a.array.constructor(total * a.itemSize); let o = 0; for (const q of list) { arr.set(q.attributes[name].array, o); o += q.attributes[name].array.length; } g.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized)); }
  const idx = new (total > 65535 ? Uint32Array : Uint16Array)(list.reduce((a, q) => a + q.index.count, 0)); let o = 0, v = 0;
  for (const q of list) { const I = q.index.array; for (let i = 0; i < I.length; i++) idx[o++] = I[i] + v; v += q.attributes.position.count; }
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}

// Spots kept free of trees and flowers (round each building, along town streets), in 16 m cells so terrain.js can
// ask about a point quickly: clears.has([x, y, z]). Those of the towns and roads (town = true) also keep the hand-placed
// scenery off: clears.has(p, true).
export function clearMap() {
  const cells = new Map(), S = 16, at = v => Math.floor(v / S) + 512, log = [];
  return {
    list: () => { const a = Float64Array.from(log); log.length = 0; return a; },   // those added since it was last asked, as [x, y, z, radius, town], for the ground workers
    add(d, radius, town = false) {
      log.push(d.x, d.y, d.z, radius, town ? 1 : 0);
      const e = { x: d.x, y: d.y, z: d.z, cos: Math.cos(radius / R), town }, x = d.x * R, y = d.y * R, z = d.z * R;
      const i1 = at(x + radius), j1 = at(y + radius), k1 = at(z + radius);
      for (let i = at(x - radius); i <= i1; i++) for (let j = at(y - radius); j <= j1; j++) for (let k = at(z - radius); k <= k1; k++) {
        const key = (i * 1024 + j) * 1024 + k, l = cells.get(key); if (l) l.push(e); else cells.set(key, [e]);
      }
    },
    has(p, town = false) {
      const l = cells.get((at(p[0] * R) * 1024 + at(p[1] * R)) * 1024 + at(p[2] * R));
      if (l) for (const c of l) if ((c.town || !town) && p[0] * c.x + p[1] * c.y + p[2] * c.z > c.cos) return true;
      return false;
    },
  };
}
// The same in a worker, from such lists. Kept in flat arrays: as many small objects they would take ten times the room. `learn` takes in another list; `add` notes the worker's own (forgotten with `forget`:
// the game sends them back with the next list).
export class Clears {
  constructor() { this.parts = []; this.own = null; }
  learn(a) { if (a.length) this.parts.push(new Part(a)); }
  add(d, r, town = false) { (this.own ||= clearMap()).add(d, r, town); }
  forget() { this.own = null; }
  has(p, town = false) { for (const q of this.parts) if (q.has(p, town)) return true; return !!this.own && this.own.has(p, town); }
}
const at = v => Math.floor(v / 16) + 512;
class Part {
  constructor(a) {
    const B = this.B = 1 << 20, n = a.length / 5, start = new Uint32Array(B + 1); this.a = a; this.cos = Float64Array.from({ length: n }, (_, i) => Math.cos(a[5 * i + 3] / R));
    const each = fn => { for (let e = 0; e < n; e++) { const x = a[5 * e] * R, y = a[5 * e + 1] * R, z = a[5 * e + 2] * R, r = a[5 * e + 3], i1 = at(x + r), j1 = at(y + r), k1 = at(z + r); for (let i = at(x - r); i <= i1; i++) for (let j = at(y - r); j <= j1; j++) for (let k = at(z - r); k <= k1; k++) fn(this.slot(i, j, k), e); } };
    // counted into the slot after its own, so that filling the list moves every start to where it belongs
    each(b => { if (b + 2 <= B) start[b + 2]++; }); for (let b = 1; b < B; b++) start[b + 1] += start[b]; let all = 0; each(() => all++); const list = new Uint32Array(all); each((b, e) => { list[start[b + 1]++] = e; }); this.start = start; this.list = list;
  }
  slot(i, j, k) { return (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & (this.B - 1); }   // two cells may share one: harmless, every entry is measured anyway
  has(p, town) {
    const { a, cos, list, start } = this, b = this.slot(at(p[0] * R), at(p[1] * R), at(p[2] * R));
    for (let q = start[b]; q < start[b + 1]; q++) { const e = list[q]; if ((a[5 * e + 4] || !town) && p[0] * a[5 * e] + p[1] * a[5 * e + 1] + p[2] * a[5 * e + 2] > cos[e]) return true; }
    return false;
  }
}
