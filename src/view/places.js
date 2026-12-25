// What stands at the places built by hand (sim/places.js): their models go into decor's lists, before the rest of the scenery, which keeps off them.
//   things: [[kind, u, v, turn, options]…]     build({ set, up, r, water }): the same by a function, for rows, walkways and whatever needs the ground's height
// turn: degrees, anticlockwise from above; at 0 a model's front looks at the viewer. Options: size (a number or [x, y, z]) · h: the height of its foot (else it stands on the lowest
// spot under it) or 'water' · sink (0.2 m) · tint (CSS colour, for models with tinted walls) · room: metres kept free of trees round it (else its own half width + 2; 0: none).
// The ground workers do this too, each a share of the places (tileWorker.js, lot.js): only three's core by its path here.
import * as THREE from '../../vendor/three/three.core.js';
import { WATER, inlandDir } from '../sim/planet.js';
import { meshHeightCache, tileOfDir } from '../sim/tiles.js';
import { PLACES, dirAt, hold, uvOf } from '../sim/places.js';
import { yawFor } from './facing.js';
import { rng } from '../sim/dice.js';

// lay(tile, kind, thing) puts a thing up, clears.add(d, radius, town) keeps its ground free.
export function addPlaces({ kinds, lay, clears }, list = PLACES, ground = meshHeightCache(), missing = new Set()) {
  for (const p of list) {
    const others = PLACES.filter(q => q !== p && q.c[0] * p.c[0] + q.c[1] * p.c[1] + q.c[2] * p.c[2] > 0.99), theirs = (u, v, d) => others.length && others.some(q => { const k = hold(q, ...uvOf(q, d)); return k > 0.5 && k > hold(p, u, v); });   // ground a neighbour shapes: a house there would stand on its cliffs
    const r = rng(9001 + 17 * p.roll), up = (u, v) => ground(...dirAt(p, u, v)), water = (u, v) => { const w = inlandDir(...dirAt(p, u, v)); return w && w.d < 6 ? w.level : WATER; };
    const set = (kind, u, v, turn = 0, o = {}) => {
      const K = kinds[kind]; if (!K) { missing.add(kind); return null; }
      const a = turn * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), size = Array.isArray(o.size) ? o.size : [o.size || 1, o.size || 1, o.size || 1], d = dirAt(p, u, v); if (theirs(u, v, d)) return null;
      K.geo.boundingBox || K.geo.computeBoundingBox(); const b = K.geo.boundingBox, x0 = b.min.x * size[0], x1 = b.max.x * size[0], z0 = b.min.z * size[2], z1 = b.max.z * size[2];
      let h = o.h === 'water' ? water(u, v) : o.h; if (h === undefined) { h = up(u, v); if (x1 - x0 > 3) for (const x of [x0, x1]) for (const z of [z0, z1]) { const X = x * 0.85, Z = z * 0.85; h = Math.min(h, up(u + X * c + Z * s, v + X * s - Z * c)); } }
      const thing = { d: new THREE.Vector3(...d), h: h - (o.sink ?? 0.2), scale: new THREE.Vector3(...size), yaw: yawFor(new THREE.Vector3(...d), [0, 1, 2].map(i => s * p.X[i] - c * p.Y[i])), color: o.tint };
      lay(tileOfDir(d[0], d[1], d[2]).id, kind, thing);
      // Its ground stays free: small circles over the whole footprint, so a long wall does not clear a field.
      if (o.room !== 0) { const m = o.room ?? 2, w = Math.min(x1 - x0, z1 - z0) / 2, n = Math.max(1, Math.round((x1 - x0) / Math.max(4, 2 * w))), k = Math.max(1, Math.round((z1 - z0) / Math.max(4, 2 * w)));
        for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const X = x0 + (i + 0.5) / n * (x1 - x0), Z = z0 + (j + 0.5) / k * (z1 - z0); clears.add(new THREE.Vector3(...dirAt(p, u + X * c + Z * s, v + X * s - Z * c)), w * 1.15 + m, true); } }
      return thing;
    };
    try { for (const t of p.things || []) set(...t); p.build?.({ set, up, water, r }); } catch (e) { console.error(`Places: ${p.id} could not be built`, e); }   // one faulty place must not keep the game from starting
    for (const [u, v, m] of p.free || []) clears.add(new THREE.Vector3(...dirAt(p, u, v)), m);   // kept free of trees
  }
  if (list === PLACES && missing.size) console.warn('Places: no model called', [...missing].join(', '));
}
