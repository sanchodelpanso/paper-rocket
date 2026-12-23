// Red feelers on the nose of a rocket: thin ribbons tied to its skin, like the wool threads test pilots glue to a wing. In still air
// they lie along the hull; when the wind comes from the side they stream away to the other one. So the wind can be read off the rocket itself.
// They live in the rocket's own frame (y: along the hull, 0 at its balance point), in the scene of the world.
import * as THREE from 'three';
import { clamp } from '../sim/planet.js';

const N = 8, STRONG = 2.4;   // pieces of one ribbon · how much stronger the sideways part of the wind is drawn, to be seen from 50 m away
// Where they are tied: [metres below the tip, angle round the hull, length, half its width]
const TIES = [[0.04, 0, 6.6, 0.24], ...Array.from({ length: 7 }, (_, i) => [2.3, i / 7 * Math.PI * 2 + 0.3, 3.9, 0.16])];
const skin = d => (d < 2.1 ? 1.25 * Math.sqrt(Math.max(0, d) / 2.1) : d < 4.4 ? 1.27 : 1.04) + 0.07;   // how thick the rocket is, so far below its tip (the shells of Mission 7)
const W = new THREE.Vector3(), E = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3(), A = new THREE.Vector3(), T = new THREE.Vector3(), Q = new THREE.Quaternion();

export class Feelers {
  constructor(parent) {
    const n = TIES.length, pos = new Float32Array(n * (N + 1) * 6), nor = new Float32Array(pos.length), col = new Float32Array(pos.length), idx = [], a = new THREE.Color('#e2331f'), b = new THREE.Color('#ff7a45'), c = new THREE.Color();
    for (let k = 0, v = 0; k < n; k++) for (let i = 0; i <= N; i++) { c.copy(a).lerp(b, (i / N) ** 2); for (let q = 0; q < 2; q++, v++) { col.set([c.r, c.g, c.b], v * 3); nor[v * 3 + 2] = 1; } if (i < N) idx.push(v - 2, v - 1, v, v, v - 1, v + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    const m = this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; parent.add(m);
    this.dirs = TIES.map(() => Array.from({ length: N }, () => new THREE.Vector3(0, -1, 0))); this.t = 0;
  }
  hide() { this.mesh.visible = false; }
  // fr: { pos, quat, up, air: how the rocket moves through the air (world, m/s), eye } · top: its tip above the balance point (m) · gust: 0 … 1, how wild they flutter
  update(dt, fr, top, gust = 0) {
    const m = this.mesh, p = m.geometry.attributes.position; m.visible = true; m.position.copy(fr.pos); m.quaternion.copy(fr.quat); this.t += dt; const t = this.t; Q.copy(fr.quat).invert(); E.copy(fr.eye).sub(fr.pos).applyQuaternion(Q);
    // The wind as the rocket feels it, in its own frame. Hardly any wind: they hang down.
    W.copy(fr.air).negate().applyQuaternion(Q); const v = W.length(); W.x *= STRONG; W.z *= STRONG; if (v > 0.1) W.normalize(); D.copy(fr.up).negate().applyQuaternion(Q); W.lerp(D, 1 - clamp(v / 9, 0, 1)).normalize(); const wild = 0.05 + 0.08 * clamp(v / 60, 0, 1) + 0.1 * gust;
    TIES.forEach(([drop, a, len, half], k) => {
      let x = Math.cos(a) * skin(drop), y = top - drop, z = Math.sin(a) * skin(drop); if (drop < 0.1) x = z = 0; const L = len / N, list = this.dirs[k];
      for (let i = 0; i <= N; i++) {
        const d = list[Math.min(i, N - 1)]; if (i < N) { const s = t * 15 - i * 1.05 + k * 2.1, w = wild * (0.35 + i / N * 1.3); D.set(W.x + Math.sin(s) * w, W.y, W.z + Math.cos(s * 0.83 + k) * w).normalize(); d.lerp(D, 1 - Math.exp(-dt * (13 - i * 1.1))).normalize(); }
        A.set(x, y, z); S.crossVectors(d, T.subVectors(E, A)); if (S.lengthSq() < 1e-6) S.set(1, 0, 0); S.normalize().multiplyScalar(half * (1 - 0.72 * (i / N) ** 2)); const j = (k * (N + 1) + i) * 2; p.setXYZ(j, x - S.x, y - S.y, z - S.z); p.setXYZ(j + 1, x + S.x, y + S.y, z + S.z);
        if (i === N) break; x += d.x * L; y += d.y * L; z += d.z * L; const r = Math.hypot(x, z), low = top - y > 0 ? skin(top - y) : 0; if (r < low) { if (r > 1e-3) { x *= low / r; z *= low / r; } else x = low; }   // they lie on the skin, never in it
      }
    }); p.needsUpdate = true;
  }
}
