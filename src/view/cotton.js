// Cotton-wool smoke: solid lumpy puffs that swell, drift and shrink away. All puffs of one cloud are one instanced mesh, so
// a whole launch is one draw call. Solid puffs suit the toy look and need no sorting.
import * as THREE from 'three';
import { puffBall, rng, paint, shadeBottom } from './toy.js';
import { plainMaterial } from './chunks.js';

let geo = null; const puff = () => geo ||= shadeBottom(paint(puffBall(1, 8, rng(5), { detail: 2, spread: 0.8, squashY: 0.92 }), '#ffffff'), -0.9, 0.6, 0.72);
const lifted = u => { const f = sh => { sh.uniforms.uLift = u; sh.fragmentShader = 'uniform float uLift;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLift;'); }; f.key = 'cotton'; return f; };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

export class Cotton {
  // plain: for the scene drawn over the world (space), without the planet's light and bend
  constructor(parent, max = 200, { plain = false, shadow = false } = {}) {
    this.max = max; this.list = []; this.lift = { value: 0.42 }; const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), patch = lifted(this.lift);
    if (plain) plainMaterial(mat, patch); else { mat.onBeforeCompile = patch; mat.customProgramCacheKey = () => 'cotton'; }
    const m = this.mesh = new THREE.InstancedMesh(puff(), mat, max); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = false; parent.add(m);
  }
  // o: { grow: how much bigger it gets, drag: share of speed lost per second, up: [x, y, z] drift it eases to (m/s) }
  spawn(x, y, z, vx, vy, vz, size, life, color = '#ffffff', o = {}) {
    if (this.list.length >= this.max) this.list.shift(); C.set(color);
    this.list.push({ x, y, z, vx, vy, vz, size, life, t: 0, r: C.r, g: C.g, b: C.b, grow: o.grow ?? 2.2, drag: o.drag ?? 1.4, ux: o.up?.[0] || 0, uy: o.up?.[1] || 0, uz: o.up?.[2] || 0, q: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5], spin: (Math.random() - 0.5) * 0.6, warm: o.warm || 0 });
  }
  clear() { this.list.length = 0; this.mesh.count = 0; }
  end() { this.mesh.removeFromParent(); this.mesh.material.dispose(); this.mesh.dispose(); }   // the shape is shared by all
  // eye: the camera (in the parent's frame). Puffs between it and 30 m away stay small, so no wall of smoke hides the picture.
  step(dt, eye = null) {
    const m = this.mesh, L = this.list; let n = 0; for (let i = 0; i < L.length; i++) { const p = L[i]; p.t += dt; if (p.t >= p.life) continue; L[n++] = p; } L.length = n;
    for (let i = 0; i < n; i++) {
      const p = L[i], k = p.t / p.life, d = Math.exp(-p.drag * dt); p.vx = p.ux + (p.vx - p.ux) * d; p.vy = p.uy + (p.vy - p.uy) * d; p.vz = p.uz + (p.vz - p.uz) * d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const pop = Math.min(1, p.t * 7), s = p.size * pop * (1 + (p.grow - 1) * (1 - Math.exp(-3.2 * k))) * (k > 0.6 ? Math.cos((k - 0.6) / 0.4 * Math.PI / 2) : 1);
      const near = eye ? Math.min(1, Math.max(0, (Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) - 5) / 25)) : 1; Q.set(p.q[0], p.q[1], p.q[2], p.q[3]).normalize(); M.compose(P.set(p.x, p.y, p.z), Q, S.setScalar(Math.max(s * near, 1e-3))); m.setMatrixAt(i, M);
      const w = p.warm * Math.exp(-p.t * 3.2); m.instanceColor.setXYZ(i, p.r + w, p.g + w * 0.45, p.b + w * 0.05 * 0);
    }
    m.count = n; if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
}
