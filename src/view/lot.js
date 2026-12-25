// A list of what a worker wants to stand on the land (places built by hand, farms): it works out where, the game puts it up (tileWorker.js, crew.js, decor.js, farmsteads.js).
// Things are { d: direction, h: height of the foot, scale, yaw, color }, as in decor.byTile. Only three's core by its path: a worker knows no import map.
import * as THREE from '../../vendor/three/three.core.js';

const ROW = 11;   // kind, tile, direction (3), height, size (3), yaw, the thing has a colour
export class Lot {
  constructor(wheels = []) { this.things = []; this.turns = []; this.keep = []; this.wheels = new Set(wheels); this.clears = { add: (d, r, town = false) => { this.keep.push(d.x, d.y, d.z, r, town ? 1 : 0); } }; }
  lay = (id, kind, t) => { this.things.push([id, kind, t]); };
  turn = (t, wheel, at, rate, fit = 1) => { if (t && this.wheels.has(wheel)) this.turns.push([this.things.findLastIndex(q => q[2] === t), wheel, at, rate, fit]); };
  // As numbers. `out` collects the buffers that change hands.
  pack(out) {
    const names = [], at = new Map(), num = new Float64Array(this.things.length * ROW), tints = {}, keep = Float64Array.from(this.keep);
    this.things.forEach(([id, kind, t], i) => { let k = at.get(kind); if (k === undefined) { at.set(kind, k = names.length); names.push(kind); } num.set([k, id, t.d.x, t.d.y, t.d.z, t.h, t.scale.x, t.scale.y, t.scale.z, t.yaw, 0], i * ROW); if (t.color !== undefined) tints[i] = t.color; });
    out.push(num.buffer, keep.buffer); return { names, num, tints, turns: this.turns, keep };
  }
}
// Put up what a Lot holds, in the order it was laid. to: { lay(tile, kind, thing), turn(thing, wheel, at, rate, fit), clears }.
export function unload(p, { lay, turn, clears }) {
  const { names, num, tints, turns, keep } = p, things = [], n = num.length / ROW;
  for (let i = 0, o = 0; i < n; i++, o += ROW) { const t = { d: new THREE.Vector3(num[o + 2], num[o + 3], num[o + 4]), h: num[o + 5], scale: new THREE.Vector3(num[o + 6], num[o + 7], num[o + 8]), yaw: num[o + 9], color: tints[i] }; things.push(t); lay(num[o + 1], names[num[o]], t); }
  for (const [i, ...how] of turns) turn(things[i], ...how); const v = new THREE.Vector3();
  for (let i = 0; i < keep.length; i += 5) clears.add(v.set(keep[i], keep[i + 1], keep[i + 2]), keep[i + 3], !!keep[i + 4]);
}

// How big the models are is all a worker has to know of them: { name: [lowest corner, highest corner] }, and the same looking like the game's list of kinds.
export function boxesOf(kinds) { const o = {}; for (const [name, k] of Object.entries(kinds)) if (k?.geo) { k.geo.boundingBox || k.geo.computeBoundingBox(); const { min, max } = k.geo.boundingBox; o[name] = [min.x, min.y, min.z, max.x, max.y, max.z]; } return o; }
export const kindsOf = boxes => Object.fromEntries(Object.entries(boxes).map(([name, b]) => [name, { geo: { boundingBox: new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])) } }]));
