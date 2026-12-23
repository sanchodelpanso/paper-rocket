// The crane at the right of the pad. Nothing here decides where a part goes (work.js does): the crane is told where its hook should be, and jib,
// trolley and rope follow. What hangs on the hook swings like a real pendulum on a short rope.
import * as THREE from 'three';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion();
export const CX = 13.8, CZ = 10.8, HANG = 1.05, SLING = 0.75;   // where it stands (metres from the pad); from the rope's end to the load's hook; from there to the top of the load
const LONG = 19;   // as far as the trolley runs out

export class Crane {
  constructor(yard, nodes) {
    this.yard = yard; const g = this.g = new THREE.Group(), M = n => { const m = new THREE.Mesh(nodes[n].geometry, nodes[n].material); m.castShadow = m.receiveShadow = true; m.userData.shared = true; m.frustumCulled = false; return m; }; yard.root.add(g);
    this.y0 = yard.ground(CX, CZ); this.base = M('crane_base'); this.base.position.set(CX, this.y0, CZ); this.base.rotation.y = Math.atan2(CX, CZ); this.mast = M('crane_mast'); this.mast.position.set(CX, 6, CZ); this.mast.rotation.y = this.base.rotation.y; this.top = M('crane_top'); this.top.position.copy(this.mast.position); this.trolley = M('crane_trolley'); this.top.add(this.trolley); this.trolley.position.set(8, 0.8, 0); this.hook = M('crane_hook'); g.add(this.base, this.mast, this.top, this.hook);
    const rope = new THREE.MeshLambertMaterial({ color: '#3a3f49' }), line = new THREE.CylinderGeometry(0.045, 0.045, 1, 6).translate(0, -0.5, 0); this.ropes = [-0.13, 0.13].map(() => { const m = new THREE.Mesh(line, rope); m.frustumCulled = false; m.castShadow = true; g.add(m); return m; });
    const s = this.sling = new THREE.Group(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, m = new THREE.Mesh(line, rope), v = new THREE.Vector3(Math.cos(a), -1, Math.sin(a)); m.scale.y = v.length(); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.normalize()); m.frustumCulled = false; s.add(m); } s.visible = false; g.add(s);
    this.H = 7; this.Hwant = 16; this.at = new THREE.Vector3(6, 5, 12); this.v = new THREE.Vector3(); this.old = this.at.clone(); this.s = new THREE.Vector3(); this.sv = new THREE.Vector3(); this.load = null; this.yaw = Math.PI; this.out = 8; this.calm = 0; this.tilt = 0; this.rest = new THREE.Vector3(1.5, 0, 12.5); this.free = 0;
  }
  // The rope's end, this moment. load: { r, deep, a } where the four ropes hold on (pieces.js: holdOf), or null
  to(p, load = null) { this.at.copy(p); this.load = load; this.free = 0; }
  park() { return A.set(this.rest.x, this.H - 2.6, this.rest.z); }
  // Without anything to do the hook goes home, up under the jib.
  idle(dt) { this.load = null; this.free += dt; const p = this.park(), k = 1 - Math.exp(-dt * (this.free > 0.25 ? 3.2 : 1.2)); this.at.y += (p.y - this.at.y) * (1 - Math.exp(-dt * 6)); if (this.free > 0.12) { this.at.x += (p.x - this.at.x) * k; this.at.z += (p.z - this.at.z) * k; } }
  update(dt) {
    if (dt <= 0) return; const w = 8.5, z = 0.2; this.H += (this.Hwant - this.H) * (1 - Math.exp(-dt * 2.6)); B.copy(this.at).sub(this.old).divideScalar(dt); if (B.length() > 220) B.setLength(220); A.copy(B).sub(this.v).divideScalar(dt); this.v.copy(B); this.old.copy(this.at);
    for (const k of ['x', 'z']) { const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { this.sv[k] += (-w * w * this.s[k] - 2 * z * w * this.sv[k] - 0.42 * clamp(A[k], -160, 160)) * h; this.s[k] = clamp(this.s[k] + this.sv[k] * h, -1.7, 1.7); } }
    if (this.calm > 0) { this.s.multiplyScalar(1 - this.calm); this.sv.multiplyScalar(1 - this.calm); }
    this.mast.position.y = this.top.position.y = this.H; const dx = this.at.x - CX, dz = this.at.z - CZ, r = Math.hypot(dx, dz); if (r > 1.5) { let e = Math.atan2(-dz, dx) - this.yaw; e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI; this.yaw += e; } this.out = clamp(r, 3, LONG); this.top.rotation.y = this.yaw; this.trolley.position.x = this.out;
    const h = this.hook, tx = CX + Math.cos(this.yaw) * this.out, tz = CZ - Math.sin(this.yaw) * this.out, ty = this.H + 0.55; h.position.set(this.at.x + this.s.x, this.at.y, this.at.z + this.s.z); h.rotation.set(this.s.z * 0.16, this.yaw, -this.s.x * 0.16); this.ropes.forEach((m, i) => { const o = i ? 0.13 : -0.13, ox = -Math.sin(this.yaw) * o, oz = -Math.cos(this.yaw) * o; A.set(tx + ox, ty, tz + oz); B.set(h.position.x + ox, h.position.y - 0.05, h.position.z + oz).sub(A); m.position.copy(A); m.scale.y = Math.max(0.05, B.length()); m.quaternion.setFromUnitVectors(A.set(0, -1, 0), B.normalize()); });
    this.sling.visible = !!this.load; if (this.load) { this.sling.position.set(h.position.x, h.position.y - HANG + 0.12, h.position.z); const q = this.load.r; this.sling.scale.set(q, SLING + 0.12 + (this.load.deep || 0), q); const thin = 0.95 / Math.max(0.3, q); for (const m of this.sling.children) m.scale.x = m.scale.z = thin; this.sling.rotation.set(this.s.z * 0.12, this.load.a || 0, -this.s.x * 0.12 + this.tilt); }
  }
  // How the load leans on the rope (radians about z and x)
  lean(g) { g.rotation.z = -this.s.x * 0.16; g.rotation.x = this.s.z * 0.16; }
  dispose() { this.g.removeFromParent(); }
}
