// The way up and down in the jet lesson: the striped balloon that carries the whole stand, the parachute that saves a cold engine, and the flight of an engine that burns again.
import * as THREE from 'three';
import { matte, mesh } from './things.js';
import { BACK, TOP } from './jetStage.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = t => t * t * (3 - 2 * t), V = (x, y, z) => new THREE.Vector3(x, y, z);
const HANG = TOP + 2.5, SIZE = 0.64;   // how high the basket floats over the stand's beam, the balloon's size

export class Lift {
  constructor(L, stand) {
    this.L = L; this.stand = stand; const M = L.models.balloon, g = this.g = new THREE.Group(); L.add(g); if (M) { this.root = M.root; g.add(M.root); M.root.position.set(0, 0, 0); M.root.rotation.set(0, 0.35, 0); M.root.scale.setScalar(SIZE); M.root.visible = true; }
    // The ropes from the basket to the beam; they are paid out when it arrives.
    const m = matte('#8a6a48'), G = new THREE.CylinderGeometry(0.022, 0.022, 1, 7).translate(0, -0.5, 0); this.ropes = [[-0.45, -2.3], [0.45, 2.3], [-0.2, -0.6], [0.2, 0.6]].map(([a, b]) => { const r = mesh(G, m, g); r.position.set(a, 0.08, 0); const d = V(b - a, TOP + 0.22 - HANG, 0); r.userData.len = d.length(); r.quaternion.setFromUnitVectors(V(0, -1, 0), d.normalize()); r.visible = false; return r; });
    this.from = V(17.5, 0, -7); this.g.position.copy(this.from); this.k = 0; this.on = false; this.t = 0; this.bob = 1;
  }
  // From its place beside the garage up and over the stand, then the ropes.
  async come(sec = 2.6) {
    const a = this.from, b = V(0, HANG, BACK), L = this.L; await L.tween(sec, k => { const e = ease(k), up = ease(clamp(k * 1.7, 0, 1)); this.g.position.set(a.x + (b.x - a.x) * e, a.y + (17 - a.y) * up + (b.y - 17) * ease(clamp((k - 0.45) / 0.55, 0, 1)), a.z + (b.z - a.z) * ease(clamp(k * 1.25, 0, 1))); }); if (L.dead) return;
    await L.tween(0.35, k => { for (const r of this.ropes) { r.visible = k > 0.02; r.scale.y = Math.max(0.02, r.userData.len * k); } }); this.on = true;
  }
  here() { for (const r of this.ropes) { r.visible = true; r.scale.y = r.userData.len; } this.on = true; }   // hooked on, without the show
  update(dt) { this.t += dt; if (this.on) this.g.position.set(Math.sin(this.t * 0.5) * 0.02, this.stand.y + HANG, BACK); this.g.rotation.y = 0.08 * Math.sin(this.t * 0.25); }
  dispose() { if (this.root) { this.root.removeFromParent(); this.root.scale.setScalar(1); this.root.rotation.set(0, 0, 0); } }
}

export class Chute {
  constructor(L) { const M = L.models.chutes; this.g = new THREE.Group(); L.add(this.g); this.g.visible = false; if (!M) return; this.root = M.root; this.vis = M.root.children.map(o => [o, o.visible]); const c = this.c = M.nodes.chute_main; for (const [o] of this.vis) { let mine = false; o.traverse(q => { if (q === c) mine = true; }); o.visible = mine; } this.g.add(M.root); M.root.position.copy(c.position).multiplyScalar(-1); }
  open() { this.g.visible = true; this.k = 0; } hide() { this.g.visible = false; }
  update(dt, at) { if (!this.g.visible) return; this.k = Math.min(1, this.k + dt * 2.2); const e = 1 - (1 - this.k) ** 3, s = 0.62; this.g.position.copy(at); this.g.scale.set(s * (0.15 + 0.85 * e), s * (0.5 + 0.5 * e), s * (0.15 + 0.85 * e)); this.g.rotation.z = 0.10 * Math.sin((this.t = (this.t || 0) + dt) * 1.7); }
  dispose() { if (this.root) { for (const [o, v] of this.vis) o.visible = v; this.root.removeFromParent(); this.root.position.set(0, 0, 0); } }
}

// An engine that burns again pulls out of its dive and climbs away to the left. F: { x, y, turn, v, t }; the nose points where it flies.
export function fly(F, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n; for (let i = 0; i < n; i++) {
    F.t += h; const low = Math.max(30, F.y - 20), need = Math.max(0.95, F.v * 0.62 / low), to = F.t < 5.5 ? -0.40 : -0.10; F.w = (F.w || 0) + (clamp((to - F.turn) * 1.7, -need, need) * ease(clamp(F.t / 0.8, 0, 1)) - (F.w || 0)) * Math.min(1, h * 7); F.turn += F.w * h;
    const want = F.t < 5 ? 34 : 7; F.v += (want - F.v) * Math.min(1, h * (F.t < 5 ? 0.75 : 0.8)); F.x -= Math.cos(F.turn) * F.v * h; F.y -= Math.sin(F.turn) * F.v * h;
  }
  return F;
}

// Shreds of cloud that stand in the sky while the engine rushes past them: they show how fast it falls. They belong to the world, and the ones left behind come up again ahead.
export class Wisps {
  constructor(L, n = 26) {
    this.n = n; this.m = matte('#ffffff', { transparent: true, opacity: 0.0, depthWrite: false }); const i = this.i = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 9), this.m, n); i.frustumCulled = false; i.castShadow = i.receiveShadow = false; i.visible = false; L.add(i); this.k = 0; this.o = new THREE.Object3D();
    this.p = Array.from({ length: n }, () => ({ x: (Math.random() - 0.5) * 2 * BOX[0], y: (Math.random() - 0.5) * 2 * BOX[1], z: -10 - 62 * Math.random() ** 1.3, w: 3 + 6 * Math.random(), h: 0.5 + 0.9 * Math.random(), r: (Math.random() - 0.5) * 0.25 }));
  }
  // at: the engine · want: how thick they are, 0 … 1
  update(dt, at, want) {
    this.k += (want - this.k) * Math.min(1, dt * 1.6); this.i.visible = this.k > 0.01; this.m.opacity = 0.62 * this.k; if (!this.i.visible) return; const o = this.o, wrap = (v, c, B) => c + ((((v - c + B) % (2 * B)) + 2 * B) % (2 * B)) - B;
    this.p.forEach((q, j) => { const far = 0.6 + -q.z / 40; q.x = wrap(q.x, at.x, BOX[0] * far); q.y = wrap(q.y, at.y, BOX[1] * far); o.position.set(q.x, q.y, at.z + q.z); o.rotation.z = q.r; o.scale.set(q.w, q.h, q.h * 1.5); o.updateMatrix(); this.i.setMatrixAt(j, o.matrix); }); this.i.instanceMatrix.needsUpdate = true;
  }
}
const BOX = [34, 24];
