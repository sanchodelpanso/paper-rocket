// The paint chosen in the passport (game/paints.js) on the real machines. The planes have materials of their own for red
// and cream. On the rocket parts both are mixed into the vertex colours, so there each vertex is recoloured and keeps its shade.
import * as THREE from 'three';

const own = new WeakMap();   // how it was made: material -> colour, vertex colours -> array
export function paintPlane(group, paint) {
  group?.traverse(o => {
    const m = o.material, part = m && !Array.isArray(m) && /_(red|cream)$/.exec(m.name || ''); if (!part) return;
    if (!own.has(m)) own.set(m, m.color.clone());
    if (paint.id === 'red') m.color.copy(own.get(m)); else m.color.set(part[1] === 'red' ? paint.hex : paint.trim);
  });
}

// lib: from loadRocketParts (rocketView.js). RED and CREAM: the red channel of the two colours as modelled, in full light.
const RED = 0.694, CREAM = 0.896;
export function paintRocket(lib, paint) {
  if (!lib || (lib.paint || 'red') === paint.id) return; lib.paint = paint.id;
  const A = new THREE.Color(paint.hex), T = new THREE.Color(paint.trim), seen = new Set();
  for (const node of Object.values(lib.nodes)) node.traverse(o => {
    const a = o.isMesh && o.userData.mat === 'paint' && o.geometry.attributes.color; if (!a || seen.has(a)) return; seen.add(a);
    if (!own.has(a)) own.set(a, a.array.slice()); a.array.set(own.get(a));
    if (paint.id !== 'red') for (let i = 0; i < a.count; i++) {
      const r = a.getX(i), g = a.getY(i) / r, b = a.getZ(i) / r; if (!(r > 0)) continue;
      const to = g < 0.16 && b < 0.13 ? [A, r / RED] : g > 0.84 && g < 0.945 && b > 0.62 && b < 0.79 ? [T, r / CREAM] : null;
      if (to) a.setXYZ(i, Math.min(1, to[0].r * to[1]), Math.min(1, to[0].g * to[1]), Math.min(1, to[0].b * to[1]));
    }
    a.needsUpdate = true;
  });
}
// A second set of the rocket's parts with a paint of its own (Ingrid's twin rocket in Mission 6): shapes of its own, the materials are shared.
export function ownLib(lib, paint) {
  const nodes = {}, shapes = new Map(); for (const n in lib.nodes) { const c = nodes[n] = lib.nodes[n].clone(true); c.traverse(o => { const a = o.isMesh && o.userData.mat === 'paint' && o.geometry.attributes.color; if (!a) return; let g = shapes.get(o.geometry); if (!g) { g = o.geometry.clone(); if (own.has(a)) g.attributes.color.array.set(own.get(a)); shapes.set(o.geometry, g); } o.geometry = g; }); }
  const mine = { ...lib, nodes, paint: 'red' }; paintRocket(mine, paint); return mine;
}
