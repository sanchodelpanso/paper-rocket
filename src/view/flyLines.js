// Shows the lines a plane can fly at the places built by hand (`fly` in sim/places/): a glowing thread in the air with arrow heads, for the dev page and for trying them out.
//   const g = showLines(scene, place);  … scene.remove(g)     startOf(place, i): { pos, dir } at the beginning of line i, for PlaneSim.placeAt
// Missions read the checked lines from sim/flyLines.js (made by tools/fly.mjs --write).
import * as THREE from 'three';
import { R, WATER, inlandDir } from '../sim/planet.js';
import { meshHeightCache } from '../sim/tiles.js';
import { dirAt } from '../sim/places.js';
import { curve } from '../sim/places/shape.js';

let ground = null;
function points(p, line) {
  ground ||= meshHeightCache(); const top = (u, v) => { const d = dirAt(p, u, v), w = inlandDir(...d); return Math.max(ground(...d), WATER, w && w.d < 0 ? w.level : -99); };
  return curve(line.way.map(([u, v, h]) => [u, v, line.sea ? h : top(u, v) + h]), 8).map(q => new THREE.Vector3(...dirAt(p, q[0], q[1])).multiplyScalar(R + q[2]));
}
export function showLines(scene, p) {
  const G = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: 0xffd95a }), head = new THREE.ConeGeometry(1.5, 4.5, 6).rotateX(Math.PI / 2);
  for (const l of p.fly || []) {
    const Q = points(p, l); G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Q), Q.length * 2, 0.28, 5), glow));
    for (let i = 3; i < Q.length - 1; i += 5) { const a = new THREE.Mesh(head, glow); a.position.copy(Q[i]); a.lookAt(Q[i + 1]); G.add(a); }
  }
  G.traverse(o => { o.frustumCulled = false; }); scene.add(G); return G;
}
export function startOf(p, i) { const Q = points(p, p.fly[i]); return { pos: Q[0], dir: Q[1].clone().sub(Q[0]).normalize() }; }
