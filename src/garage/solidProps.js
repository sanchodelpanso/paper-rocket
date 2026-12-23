// Things for the solid-rocket lesson, made in code: box, candle, bell glass, chain and hook, fish tank, the red STOP button. Metres; every
// group stands on its own (0, 0, 0). Solid, rounded toys: the painted look draws an ink line wherever a shape turns.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { lathe, matte, mesh, paint } from './things.js';

export const PI = Math.PI, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rbox = (w, h, d, r, mat, parent, x = 0, y = 0, z = 0) => { const m = mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat, parent); m.position.set(x, y, z); return m; };
export const cyl = (r0, r1, h, mat, parent, x = 0, y = 0, z = 0, n = 24) => { const m = mesh(new THREE.CylinderGeometry(r1, r0, h, n), mat, parent); m.position.set(x, y, z); return m; };
// Takes a group out of the picture for good; what belongs to the models stays.
export const away = g => { g.removeFromParent(); g.traverse(o => { if (o.isMesh && !o.userData.shared) { o.geometry.dispose(); for (const m of [].concat(o.material)) if (!m.userData.shared) m.dispose(); } }); };
export const BRASS = '#d9a441', STEEL = '#8d959e', IRON = '#3a3d44', RED = '#d93a2b', CREAM = '#f3e7d0', WOOD = '#c08a54', WOOD2 = '#a8733f';
const group = parent => { const g = new THREE.Group(); parent?.add(g); return g; };

// ---------- A wooden box to put things on ----------
export function crate(parent, { w = 1.3, h = 1.0, d = 0.95 } = {}) {
  const g = group(parent), a = matte(WOOD), b = matte(WOOD2), t = matte('#cf9b63'), n = 3, bh = (h - 0.12) / n;
  for (const x of [-1, 1]) for (const z of [-1, 1]) rbox(0.12, h - 0.06, 0.12, 0.018, b, g, x * (w / 2 - 0.06), (h - 0.06) / 2, z * (d / 2 - 0.06));
  for (let i = 0; i < n; i++) { const y = 0.05 + bh * (i + 0.5); for (const z of [-1, 1]) rbox(w - 0.16, bh - 0.025, 0.05, 0.014, a, g, 0, y, z * (d / 2 - 0.05)); for (const x of [-1, 1]) rbox(0.05, bh - 0.025, d - 0.16, 0.014, a, g, x * (w / 2 - 0.05), y, 0); }
  for (let i = 0; i < 4; i++) { const q = (d + 0.08) / 4; rbox(w + 0.10, 0.07, q - 0.014, 0.018, t, g, 0, h - 0.035, -(d + 0.08) / 2 + q * (i + 0.5)); }
  const l = Math.hypot(w - 0.26, h - 0.24), s = rbox(l, 0.10, 0.035, 0.012, b, g, 0, h / 2 - 0.02, d / 2 - 0.008); s.rotation.z = Math.atan2(h - 0.30, w - 0.26); return g;
}
// ---------- A fat candle on a brass dish ----------
export function candle(parent) {
  const g = group(parent), wax = matte('#f4ead2'), brass = paint(BRASS, { metalness: 0.7, roughness: 0.3 }); mesh(lathe([[0, 0], [0.24, 0], [0.27, 0.018], [0.285, 0.05], [0.275, 0.055], [0.25, 0.028], [0, 0.028]], 36), brass, g); const ear = mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 20), brass, g); ear.position.set(0.32, 0.055, 0);
  mesh(lathe([[0.115, 0.028], [0.122, 0.05], [0.120, 0.44], [0.124, 0.475], [0.116, 0.492], [0.100, 0.482], [0.05, 0.468], [0, 0.466]], 30), wax, g); for (const [a, l, r] of [[0.5, 0.17, 0.019], [1.35, 0.09, 0.016], [2.6, 0.12, 0.018], [-0.5, 0.075, 0.015], [-1.9, 0.14, 0.018]]) { const m = mesh(new THREE.CapsuleGeometry(r, l, 4, 10), wax, g); m.position.set(Math.sin(a) * 0.121, 0.478 - l / 2 - 0.008, Math.cos(a) * 0.121); }
  const w = mesh(new THREE.CapsuleGeometry(0.0085, 0.055, 3, 8), matte('#3b322c'), g); w.position.set(0.004, 0.497, 0); w.rotation.z = -0.16; g.userData.wick = V3(0.010, 0.522, 0); return g;
}
// ---------- A bell of glass ----------
export function cloche(parent, { r = 0.42, h = 1.12 } = {}) {
  const g = group(parent), K = [[r + 0.018, 0], [r + 0.020, 0.022], [r + 0.003, 0.055], [r, 0.12], [r * 0.99, h * 0.50], [r * 0.955, h * 0.68], [r * 0.86, h * 0.83], [r * 0.66, h * 0.935], [r * 0.36, h * 0.988], [0, h]], P = new THREE.CatmullRomCurve3(K.map(p => V3(p[0], p[1], 0)), false, 'centripetal').getPoints(34).map(p => [Math.max(0, p.x), p.y]), glass = paint('#cfe9f7', { transparent: true, opacity: 0.20, depthWrite: false, side: THREE.DoubleSide, roughness: 0.12, metalness: 0 });
  mesh(lathe(P, 44), glass, g, false); const lip = mesh(new THREE.TorusGeometry(r + 0.012, 0.015, 10, 48).rotateX(PI / 2), paint('#dff2fb', { roughness: 0.2 }), g, false); lip.position.y = 0.014;
  const shine = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }), Q = P.slice(8, 27).map(p => new THREE.Vector2(p[0] + 0.004, p[1])); for (const [a, w, o] of [[-0.80, 0.12, 1], [-0.60, 0.035, 0.75], [0.90, 0.05, 0.7]]) { const m = mesh(new THREE.LatheGeometry(Q, 5, a, w), o === 1 ? shine : Object.assign(shine.clone(), { opacity: 0.5 * o }), g, false); m.renderOrder = 1; }
  const brass = paint(BRASS, { metalness: 0.7, roughness: 0.3 }); mesh(lathe([[0, h - 0.004], [0.075, h - 0.006], [0.08, h + 0.010], [0.034, h + 0.026], [0.03, h + 0.050], [0.052, h + 0.075], [0.052, h + 0.105], [0.03, h + 0.130], [0, h + 0.134]], 22), brass, g); const e = mesh(new THREE.TorusGeometry(0.036, 0.010, 8, 18), brass, g); e.position.y = h + 0.163; g.userData.top = h + 0.195; g.userData.r = r; g.userData.h = h; return g;
}
// ---------- A chain from the beam with a hook ----------
export class Chain {
  constructor(parent, x, z, { top = 5.05, max = 90 } = {}) {
    this.top = top; this.g = group(parent); this.g.position.set(x, 0, z); const steel = paint('#9aa2ab', { metalness: 0.6, roughness: 0.35 }), link = new THREE.TorusGeometry(0.026, 0.0085, 6, 12).scale(0.72, 1.18, 1); this.links = new THREE.InstancedMesh(link, steel, max); this.links.castShadow = true; this.links.frustumCulled = false; this.g.add(this.links); this.max = max; this.M = new THREE.Matrix4(); this.R = [new THREE.Matrix4(), new THREE.Matrix4().makeRotationY(PI / 2)];
    const k = this.hook = group(this.g), red = paint(RED); mesh(new THREE.CapsuleGeometry(0.052, 0.05, 6, 16), red, k).position.y = 0.17; cyl(0.016, 0.016, 0.08, steel, k, 0, 0.085); const c = new THREE.CatmullRomCurve3([[0, 0.07], [0.012, 0.035], [0.040, 0.004], [0.036, -0.036], [0, -0.052], [-0.036, -0.036], [-0.044, -0.004]].map(p => V3(p[0], p[1], 0))); mesh(new THREE.TubeGeometry(c, 26, 0.0125, 8), steel, k); mesh(new THREE.SphereGeometry(0.0135, 8, 6), steel, k).position.set(-0.044, -0.004, 0);
    const t = this.trolley = group(this.g), iron = paint(IRON, { roughness: 0.5 }); rbox(0.24, 0.13, 0.20, 0.03, iron, t, 0, top + 0.04, 0); this.y = null;
  }
  // y: where the hook's bend hangs
  set(y) { if (Math.abs(y - this.y) < 1e-4) return; this.y = y; this.hook.position.y = y + 0.045; const a = y + 0.29, n = Math.min(this.max, Math.max(0, Math.ceil((this.top - a) / 0.046))); for (let i = 0; i < n; i++) { this.M.copy(this.R[i & 1]).setPosition(0, this.top - i * 0.046, 0); this.links.setMatrixAt(i, this.M); } this.links.count = n; this.links.instanceMatrix.needsUpdate = true; }
}
// ---------- What holds the stick ----------
export function cup(parent) { const g = group(parent), m = paint('#7d868f', { metalness: 0.6, roughness: 0.35 }); mesh(lathe([[0, 0], [0.19, 0], [0.205, 0.016], [0.205, 0.040], [0.165, 0.055], [0.160, 0.125], [0.168, 0.135], [0.150, 0.135], [0.145, 0.05], [0, 0.05]], 30), m, g); g.userData.y = 0.05; return g; }
export function bail(parent, { w = 0.215, h = 1.12 } = {}) { const g = group(parent), m = paint('#7d868f', { metalness: 0.6, roughness: 0.35 }), P = []; P.push(V3(-w, 0.03, 0), V3(-w, 0.4, 0), V3(-w, h - w, 0)); for (let i = 1; i < 6; i++) { const a = PI - i / 6 * PI; P.push(V3(Math.cos(a) * w, h - w + Math.sin(a) * w, 0)); } P.push(V3(w, h - w, 0), V3(w, 0.4, 0), V3(w, 0.03, 0)); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, false, 'centripetal'), 60, 0.0125, 8), m, g); const e = mesh(new THREE.TorusGeometry(0.035, 0.0105, 8, 18), m, g); e.position.y = h + 0.034; g.userData.top = h + 0.069; return g; }

// ---------- A fish tank ----------
// Water in it, a toy castle, some weed. wave(): how much the water dances (it calms down by itself).
export class Tank {
  constructor(parent, { w = 1.7, h = 1.25, d = 0.90, level = 1.02 } = {}) {
    const g = this.g = group(parent); Object.assign(this, { w, h, d, level, k: 0, t: 0, lift: 0 }); const frame = paint('#4b5560', { metalness: 0.5, roughness: 0.35 }), e = 0.034;
    for (const y of [e / 2, h - e / 2]) { for (const z of [-1, 1]) rbox(w, e, e, 0.010, frame, g, 0, y, z * (d - e) / 2); for (const x of [-1, 1]) rbox(e, e, d - e, 0.010, frame, g, x * (w - e) / 2, y, 0); } for (const x of [-1, 1]) for (const z of [-1, 1]) rbox(e, h - e, e, 0.010, frame, g, x * (w - e) / 2, h / 2, z * (d - e) / 2);
    const glass = paint('#d9f1fa', { transparent: true, opacity: 0.10, depthWrite: false, roughness: 0.1, metalness: 0 }); for (const z of [-1, 1]) { const m = mesh(new THREE.BoxGeometry(w - e, h - e, 0.008), glass, g, false); m.position.set(0, h / 2, z * (d - e) / 2); m.renderOrder = z > 0 ? 6 : -6; }
    this.water = paint('#2f9ed0', { transparent: true, opacity: 0.42, emissive: '#1b6f9c', emissiveIntensity: 0.35, depthWrite: false, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }); this.water.userData.matt = true; const W = w - 0.07, Dp = d - 0.07; this.W = W; this.D = Dp; for (const z of [-1, 1]) { const m = mesh(new THREE.PlaneGeometry(W, level - 0.03).translate(0, (level + 0.03) / 2, 0), this.water, g, false); m.position.z = z * Dp / 2; m.renderOrder = z > 0 ? 5 : -5; }
    this.top = mesh(new THREE.PlaneGeometry(W, Dp, 34, 14).rotateX(-PI / 2), paint('#a6e2f1', { transparent: true, opacity: 0.62, depthWrite: false, roughness: 0.12, metalness: 0, side: THREE.DoubleSide }), g, false); this.top.position.y = level; this.top.renderOrder = -4; this.edge = mesh(new THREE.PlaneGeometry(W, 1, 34, 1), paint('#e4fafd', { roughness: 0.9, side: THREE.DoubleSide }), g, false); this.edge.position.z = Dp / 2 + 0.002; this.edge.material.userData.matt = true;
    const sand = matte('#e0c58e'); rbox(W, 0.09, Dp, 0.03, sand, g, 0, 0.065, 0); const peb = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 7), matte('#ffffff'), 54), M = new THREE.Matrix4(), q = new THREE.Quaternion(), C = ['#c9b8a0', '#a99b8b', '#e9dcc4', '#b87f63', '#8f979d']; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 54; i++) { const r = 0.018 + 0.026 * rnd(); peb.setMatrixAt(i, M.compose(V3((rnd() - 0.5) * (W - 0.1), 0.108, (rnd() - 0.5) * (Dp - 0.1)), q, V3(r * 1.25, r * 0.75, r))); peb.setColorAt(i, new THREE.Color(C[i % 5])); } peb.castShadow = peb.receiveShadow = true; g.add(peb);
    const c = group(g), clay = matte('#cf7350'), roof = matte('#5a7fa8'); c.position.set(-w * 0.31, 0.10, -d * 0.18); cyl(0.105, 0.098, 0.26, clay, c, 0, 0.13); cyl(0.118, 0.118, 0.035, clay, c, 0, 0.275); mesh(new THREE.ConeGeometry(0.125, 0.16, 22), roof, c).position.y = 0.37; cyl(0.07, 0.066, 0.16, clay, c, 0.165, 0.08, 0.03); mesh(new THREE.ConeGeometry(0.085, 0.11, 18), roof, c).position.set(0.165, 0.215, 0.03); const door = mesh(new THREE.CircleGeometry(0.036, 16), matte('#5b3428'), c, false); door.position.set(0, 0.055, 0.105); for (const [x, y] of [[-0.03, 0.17], [0.035, 0.20]]) { const o = mesh(new THREE.CircleGeometry(0.015, 12), matte('#5b3428'), c, false); o.position.set(x, y, 0.102); }
    this.weed = []; const green = [matte('#4f9e4a', { side: THREE.DoubleSide }), matte('#6fb552', { side: THREE.DoubleSide })]; for (const [x, z, n, hh] of [[w * 0.36, -d * 0.2, 6, 0.46], [w * 0.27, d * 0.12, 4, 0.30], [-w * 0.10, -d * 0.30, 4, 0.36]]) for (let i = 0; i < n; i++) { const l = hh * (0.65 + 0.5 * rnd()), b = new THREE.PlaneGeometry(0.045, l, 2, 8).translate(0, l / 2, 0), P = b.attributes.position; for (let k = 0; k < P.count; k++) { const u = P.getY(k) / l; P.setX(k, P.getX(k) * (0.35 + 1.6 * u * (1 - u) + 0.5 * (1 - u)) * (u > 0.98 ? 0.05 : 1)); P.setZ(k, 0.10 * u * u + 0.18 * P.getX(k) ** 2 / 0.02); } b.computeVertexNormals(); const m = mesh(b, green[i % 2], g); m.position.set(x + (rnd() - 0.5) * 0.10, 0.10, z + (rnd() - 0.5) * 0.10); m.rotation.y = rnd() * PI * 2; m.userData.a = rnd() * 6; this.weed.push(m); }
    this.warm = [sand, peb.material, clay, roof, ...green]; for (const m of this.warm) { m.emissive.copy(m.color).multiply(new THREE.Color('#ff9c3c')); m.emissiveIntensity = 0; } this.update(0);
  }
  // Lit up by the fire in it.
  light(k) { for (const m of this.warm) m.emissiveIntensity = k * 0.75; }
  splash(k = 1) { this.k = Math.max(this.k, k); }
  // The water's surface at x, z of the tank.
  surface(x, z) { const t = this.t, k = 0.0035 + 0.030 * this.k; return this.level + this.lift + k * (Math.sin(x * 9 - t * 5.2) + Math.sin(x * 17 + z * 11 + t * 7.9) * 0.6 + Math.sin(z * 14 - t * 6.3 + x * 4) * 0.5); }
  update(dt) {
    this.t += dt; this.k *= Math.exp(-dt * 0.9); const P = this.top.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, this.surface(P.getX(i), P.getZ(i)) - this.level); P.needsUpdate = true; if (this.k > 0.004 || !this.n1) { this.top.geometry.computeVertexNormals(); this.n1 = true; }
    const E = this.edge.geometry.attributes.position, n = 35; for (let i = 0; i < n; i++) { const x = E.getX(i), y = this.surface(x, this.D / 2); E.setY(i, y + 0.006); E.setY(i + n, y - 0.009); } E.needsUpdate = true; for (const m of this.weed) m.rotation.x = Math.sin(this.t * 1.1 + m.userData.a) * (0.10 + 0.25 * this.k);
  }
}

// ---------- The big red STOP button ----------
// press(): one push. The third one sends the cap flying: it was never connected to anything.
export class StopButton {
  constructor(parent) {
    const g = this.g = group(parent), yellow = paint('#f0b92e', { roughness: 0.38 }), black = paint('#2f3238', { roughness: 0.55 }), steel = paint('#a7afb8', { metalness: 0.6, roughness: 0.3 }), post = cyl(0.085, 0.085, 1, black, g, 0, 0.5, 0); this.post = post; mesh(lathe([[0, 0], [0.34, 0], [0.36, 0.02], [0.34, 0.055], [0.12, 0.085], [0, 0.085]], 36), black, g); const b = this.box = group(g); b.position.y = 1.0; b.rotation.x = 0.50; rbox(0.64, 0.64, 0.26, 0.05, yellow, b); for (const x of [-1, 1]) for (const y of [-1, 1]) { const s = cyl(0.026, 0.026, 0.02, steel, b, x * 0.255, y * 0.255, 0.135, 14); s.rotation.x = PI / 2; }
    const col = mesh(lathe([[0.27, 0], [0.275, 0.05], [0.25, 0.075], [0.215, 0.075], [0.21, 0]], 40), steel, b); col.rotation.x = PI / 2; col.position.z = 0.125; const cap = this.cap = group(b); cap.position.z = 0.17; const dome = mesh(lathe([[0, 0.012], [0.19, 0.012], [0.205, 0.0], [0.222, 0.03], [0.224, 0.075], [0.205, 0.115], [0.15, 0.148], [0.08, 0.164], [0, 0.168]], 40), paint('#e23324', { roughness: 0.28, emissive: '#e23324', emissiveIntensity: 0.12 }), cap); dome.rotation.x = PI / 2; this.dome = dome;
    const c = Array.from({ length: 120 }, (_, i) => { const u = i / 119; return V3(Math.cos(u * PI * 11) * 0.075, Math.sin(u * PI * 11) * 0.075, u); }), s = this.spring = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 240, 0.011, 7), steel, b); s.position.z = 0.02; s.scale.z = 0.12; this.x = 0; this.v = 0; this.k = 0; this.off = null; this.n = 0;
    const cable = new THREE.CatmullRomCurve3([[0, 0.86, -0.12], [0.05, 0.55, -0.34], [0.12, 0.10, -0.42], [0.42, 0.025, -0.36], [0.66, 0.025, -0.16], [0.80, 0.03, 0.06]].map(p => V3(...p))); mesh(new THREE.TubeGeometry(cable, 50, 0.018, 8), black, g); const plug = this.plug = group(g); plug.position.set(0.83, 0.05, 0.11); plug.rotation.y = -0.55; rbox(0.10, 0.09, 0.13, 0.028, matte('#f3e7d0'), plug); for (const x of [-1, 1]) { const p = cyl(0.011, 0.011, 0.07, paint(BRASS, { metalness: 0.7 }), plug, x * 0.026, 0, 0.095, 10); p.rotation.x = PI / 2; }
  }
  press() { this.n++; this.v = -2.6; if (this.n >= 3 && !this.off) { this.off = { v: V3(0.55, 3.4, 1.5), w: V3(6, 3, 2), t: 0 }; this.k = 1; } }
  update(dt) {
    if (!this.off) { this.v += (-this.x * 900 - this.v * 24) * dt; this.x = clamp(this.x + this.v * dt, -0.062, 0.03); this.cap.position.z = 0.17 + this.x; } else {
      const o = this.off, c = this.cap; o.t += dt; if (o.t < 4) { o.v.y -= 9.8 * dt; c.position.addScaledVector(o.v.clone().applyAxisAngle(V3(1, 0, 0), -0.50), dt); c.rotation.x += o.w.x * dt; c.rotation.y += o.w.y * dt; c.updateWorldMatrix(true, false); const p = this.box.localToWorld(c.position.clone()); this.g.worldToLocal(p); if (p.y < 0.10 && o.v.y < 0) { o.v.y *= -0.42; o.v.x *= 0.7; o.v.z *= 0.6; o.w.multiplyScalar(0.55); o.hit = true; if (Math.abs(o.v.y) < 0.5) { o.t = 9; } } }
      this.k *= Math.exp(-dt * 1.7); const l = 0.36 + 0.13 * this.k * Math.sin(o.t * 26); this.spring.scale.z = l; this.spring.rotation.y = 0.35 * this.k * Math.sin(o.t * 19);
    }
  }
}
