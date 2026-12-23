// The dark cloth behind the stage. Smoke, gas and fire show best before a plain dark ground, so a lesson draws it shut when there is air to
// look at (Lesson.cloth). It runs on a rail under the roof beams, from behind the wind tunnel across the hall. Open, it is not there at all.
import * as THREE from 'three';
import { matte, paint, mesh } from './things.js';

const X0 = -5.4, X1 = 5.6, TOP = 4.9, LOW = 0.05, Z = 2.42, NU = 232, NV = 7, FOLDS = 29, FULL = 1.2;   // the rail from … to, upper and lower hem, how many folds, metres of cloth per metre of rail when shut
const hash = i => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); }, wave = x => { const i = Math.floor(x), f = x - i, e = f * f * (3 - 2 * f); return hash(i) * (1 - e) + hash(i + 1) * e; };
export class Curtain {
  constructor(parent) {
    this.g = new THREE.Group(); this.g.visible = false; parent.add(this.g); this.k = this.goal = 0; this.sec = 1.8; this.lag = this.lagV = 0; this.last = -1; this.rest = 0; this.shut = false; this.onShut = null;   // shut: nobody sees what stands behind it
    const steel = paint('#59616a', { metalness: 0.6, roughness: 0.4 }), L = X1 - X0, rail = mesh(new THREE.CylinderGeometry(0.026, 0.026, L + 0.5, 12).rotateZ(Math.PI / 2), steel, this.g, false); rail.position.set((X0 + X1) / 2, TOP + 0.09, Z); for (const x of [X0 + 0.2, X0 + L / 3, X0 + L * 2 / 3, X1 - 0.2]) mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 8).translate(0, 0.31, 0), steel, this.g, false).position.set(x, TOP + 0.09, Z);
    const n = (NU + 1) * (NV + 1), geo = this.geo = new THREE.BufferGeometry(), idx = []; for (const k of ['position', 'normal', 'color']) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } geo.setIndex(idx);
    this.cloth = mesh(geo, matte('#70859e', { vertexColors: true, side: THREE.DoubleSide }), this.g, false); this.cloth.receiveShadow = true; this.cloth.frustumCulled = false;
    this.rings = new THREE.InstancedMesh(new THREE.TorusGeometry(0.046, 0.008, 5, 12).rotateY(Math.PI / 2), paint('#d9a441', { metalness: 0.7, roughness: 0.3 }), FOLDS); this.rings.frustumCulled = false; this.g.add(this.rings); this.m = new THREE.Matrix4(); this.g.traverse(o => { if (o.isMesh) o.userData.shared = true; });
  }
  draw(on, sec = 1.8) { this.goal = on ? 1 : 0; this.sec = Math.max(sec, 0.01); if (on) this.g.visible = true; }
  hide() { this.k = this.goal = 0; this.lag = this.lagV = 0; this.g.visible = false; this.close(false); }
  close(v) { if (v !== this.shut) { this.shut = v; this.onShut?.(v); } }
  update(dt) {
    if (!this.g.visible) return; const a = this.k; this.k = this.goal > a ? Math.min(this.goal, a + dt / this.sec) : Math.max(this.goal, a - dt / this.sec); if (this.k <= 0 && this.goal === 0) { this.hide(); return; } this.close(this.k > 0.995);
    const e = k => k * k * (3 - 2 * k), v = dt > 0 ? (e(this.k) - e(a)) / dt * (X1 - X0) : 0; this.lagV += ((v * 0.16 - this.lag) * 34 - this.lagV * 4.2) * Math.min(dt, 0.04); this.lag += this.lagV * Math.min(dt, 0.04);
    this.rest = Math.abs(this.lag) + Math.abs(this.lagV) + (this.k !== a ? 1 : 0); if (this.rest < 0.004 && this.last === this.k) return; this.last = this.k; this.shape(e(this.k));
  }
  shape(k) {
    const w = 0.75 + (X1 - X0 - 0.75) * k, per = (X1 - X0) * FULL / FOLDS, lam = w / FOLDS, amp = 0.19 * Math.sqrt(Math.max(0, per * per - lam * lam)), P = this.geo.attributes.position.array, C = this.geo.attributes.color.array; let q = 0;
    for (let i = 0; i <= NU; i++) {
      const u = i / NU, f = u * FOLDS, own = 0.62 + 0.76 * wave(u * 17.3), ph = f * Math.PI * 2 + (wave(u * 9.1 + 40) - 0.5) * 2.2, s = Math.sin(ph), x = X0 + w * u;
      for (let j = 0; j <= NV; j++) { const d = j / NV, open = 0.6 + 0.4 * d, z = amp * own * s * open + 0.05 * (wave(u * 5 + 7) - 0.5) * d; P[q] = x - this.lag * d * d * (0.35 + 0.65 * u) + (wave(f * 0.5 + 90) - 0.5) * 0.10 * d * k; P[q + 1] = TOP + (LOW - TOP) * d + (j === NV ? 0.02 * s : 0); P[q + 2] = Z + z; const c = 0.80 + 0.20 * (0.5 + 0.5 * s); C[q] = c * 0.98; C[q + 1] = c; C[q + 2] = c * 1.03; q += 3; }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true; this.geo.computeVertexNormals();
    for (let i = 0; i < FOLDS; i++) { this.m.makeTranslation(X0 + w * (i + 0.25) / FOLDS, TOP + 0.05, Z); this.rings.setMatrixAt(i, this.m); } this.rings.instanceMatrix.needsUpdate = true;
  }
}
