// Things the "Why?" pages share, made in code: a cannon on wheels, an iron ball, a piece of lawn with rails on it that can be carried up into the
// sky on a very long pole. Metres (or any other unit: scale the group). Colours and shapes as in the lessons (garage/things.js).
import * as THREE from 'three';
import { Flame } from '../view/flame.js';
import { lathe, matte, mesh, paint } from '../garage/things.js';

const PI = Math.PI, rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
export const metals = () => ({ iron: paint('#3d4350', { metalness: 0.55, roughness: 0.32 }), gold: paint('#e2ab3f', { metalness: 0.6, roughness: 0.3 }), steel: paint('#8b939e', { metalness: 0.6, roughness: 0.35 }) });

// A cannon that shoots along +x; origin in the middle of the barrel's axis, about 1 long (barrel from -0.36 to 0.53). wheels: false for a barrel on its own.
export function cannon({ wheels = true } = {}) {
  const g = new THREE.Group(), { iron, gold } = metals(), wood = matte('#a8683a'), dark = matte('#6d4227'), tube = new THREE.Group(); g.add(tube);
  mesh(lathe([[0, -0.36], [0.05, -0.35], [0.065, -0.31], [0.04, -0.28], [0.125, -0.25], [0.15, -0.2], [0.14, 0.1], [0.115, 0.42], [0.145, 0.47], [0.145, 0.53], [0.085, 0.53], [0.08, 0.3]], 30), iron, tube); for (const y of [-0.12, 0.14, 0.36]) mesh(new THREE.TorusGeometry(0.146 - y * 0.06, 0.018, 10, 30).rotateX(PI / 2).translate(0, y, 0), gold, tube); tube.rotation.z = -PI / 2; g.userData.tube = tube; if (!wheels) return g;
  for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(-0.02, -0.12, s * 0.21); g.add(w); mesh(new THREE.TorusGeometry(0.15, 0.028, 10, 28), wood, w); mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.07, 14).rotateX(PI / 2), gold, w); for (let i = 0; i < 6; i++) mesh(new THREE.BoxGeometry(0.022, 0.28, 0.022).rotateZ(i / 6 * PI), dark, w, false); }
  for (const s of [-1, 1]) { const b = mesh(new THREE.BoxGeometry(0.62, 0.1, 0.05), wood, g); b.position.set(-0.2, -0.15, s * 0.12); b.rotation.z = 0.22; } return g;
}
// A toy rocket, nose up, 3.6 long, 0.92 wide; origin in its middle (tail at -1.68, nose at 1.92). userData: fins (a Group, to show or move), flame (view/flame.js:
// flame.set(power 0 … 1, air 0 … 1, time)), body. space: true for pages in the second scene.
export function toyRocket({ fins = true, color = '#d93a2b' } = {}) {
  const g = new THREE.Group(), b = new THREE.Group(), white = paint('#f6f1e4'), red = paint(color), iron = paint('#3d4350', { metalness: 0.55, roughness: 0.32, side: THREE.DoubleSide }); g.add(b); mesh(lathe([[0, -1.25], [0.4, -1.25], [0.44, -1.1], [0.46, 0], [0.42, 0.9], [0.41, 0.95]], 32), white, b); mesh(lathe([[0.41, 0.94], [0.36, 1.25], [0.24, 1.6], [0.1, 1.85], [0, 1.92]], 32), red, b); mesh(lathe([[0.467, -0.62], [0.468, -0.34]], 32), red, b); mesh(lathe([[0.17, -1.25], [0.14, -1.33], [0.2, -1.46], [0.33, -1.68], [0.3, -1.67], [0.12, -1.36]], 28), iron, b);
  const F = new THREE.Group(); g.add(F); F.visible = fins; const s = new THREE.Shape([[0.42, -1.2], [0.98, -1.5], [0.98, -1.05], [0.42, -0.45]].map(p => new THREE.Vector2(...p))), f = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).translate(0, 0, -0.035); for (let i = 0; i < 4; i++) mesh(f, red, F).rotation.y = i * PI / 2 + PI / 4;
  const flame = new Flame('solid', 0.3); flame.group.position.y = -1.66; g.add(flame.group); Object.assign(g.userData, { flame, fins: F, body: b }); return g;
}
export const ball = (r = 0.2, color = '#4a5163') => { const g = new THREE.Group(); mesh(new THREE.SphereGeometry(r, 26, 18), paint(color, { metalness: 0.45, roughness: 0.28 }), g); mesh(new THREE.TorusGeometry(r * 0.99, r * 0.07, 8, 30), paint('#e2ab3f', { metalness: 0.6, roughness: 0.3 }), g); return g; };

// A piece of lawn with soil under it: `l` long (x), `w` wide (z), the grass at y = 0. rails: a railway along x with a buffer at each end.
export function island({ l = 28, w = 8, deep = 1.7, rails = true, gauge = 1.3 } = {}) {
  const g = new THREE.Group(), N = 56, P = [], C = [], col = c => new THREE.Color(c), grass = [col('#8fbf52'), col('#9cc95c'), col('#83b34b')], soil = [col('#9a6c46'), col('#8a5f3d'), col('#a87b52')], stone = col('#b9b2a4');
  const edge = (i, k = 1, y = 0) => { const a = i / N * PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.32, q = k * (1 + (rnd(i % N + 7) - 0.5) * 0.05), x = Math.sign(c) * Math.abs(c) ** e * l / 2 * q, z = Math.sign(s) * Math.abs(s) ** e * w / 2 * q; return [x, y, z]; };
  const tri = (a, b, c, q) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(q.r, q.g, q.b); };
  for (let i = 0; i < N; i++) {
    const a = edge(i), b = edge(i + 1), a1 = edge(i, 0.86), b1 = edge(i + 1, 0.86); tri(a, b1, b, grass[i % 3]); tri(a, a1, b1, grass[(i + 1) % 3]); tri(a1, [0, 0, 0], b1, grass[0]);
    const lip0 = edge(i, 1.004, -0.16 - rnd(i) * 0.12), lip1 = edge(i + 1, 1.004, -0.16 - rnd((i + 1) % N) * 0.12); tri(a, b, lip0, grass[2]); tri(b, lip1, lip0, grass[2]);
    const m0 = edge(i, 0.96, -deep * (0.5 + 0.12 * rnd(i + 90))), m1 = edge(i + 1, 0.96, -deep * (0.5 + 0.12 * rnd((i + 1) % N + 90))), d0 = edge(i, 0.72, -deep * (0.92 + 0.3 * rnd(i + 40))), d1 = edge(i + 1, 0.72, -deep * (0.92 + 0.3 * rnd((i + 1) % N + 40))); tri(lip0, lip1, m0, soil[i % 3]); tri(lip1, m1, m0, soil[(i + 1) % 3]); tri(m0, m1, d0, rnd(i + 3) > 0.86 ? stone : soil[1]); tri(m1, d1, d0, soil[(i + 2) % 3]); tri(d0, d1, [0, -deep * 1.25, 0], soil[1]);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals(); mesh(geo, matte('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), g);
  if (rails) {
    const { steel } = metals(), wood = matte('#8d5f3b'), n = Math.floor((l - 2.4) / 0.62), I = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.1, gauge * 1.55), wood, n), M = new THREE.Matrix4(); for (let i = 0; i < n; i++) I.setMatrixAt(i, M.makeRotationY((rnd(i + 5) - 0.5) * 0.06).setPosition((i - (n - 1) / 2) * 0.62, 0.05, 0)); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; g.add(I);
    for (const s of [-1, 1]) { const r = mesh(new THREE.BoxGeometry(l - 2, 0.1, 0.08), steel, g); r.position.set(0, 0.15, s * gauge / 2); const b = new THREE.Group(); b.position.set(s * (l / 2 - 0.9), 0, 0); g.add(b); const red = paint('#d93a2b'); for (const z of [-0.5, 0.5]) mesh(new THREE.BoxGeometry(0.16, 0.95, 0.16), wood, b).position.set(0, 0.47, z); mesh(new THREE.BoxGeometry(0.2, 0.26, 1.5), red, b).position.set(-s * 0.06, 0.78, 0); (g.userData.stops ||= []).push(b); }
  }
  return g;
}
// The longest pole in the world: red and white pieces of 60 m, standing on the ground and carrying something at y = -top. set(h): how far down the ground is.
export class Mast {
  constructor(parent, { r = 0.8, top = 1.6, max = 1500 } = {}) { this.top = top; const n = Math.ceil(max / 60), g = new THREE.CylinderGeometry(r, r, 60, 20).translate(0, -30, 0), M = new THREE.Matrix4(), c = new THREE.Color(); this.m = new THREE.InstancedMesh(g, paint('#ffffff', { roughness: 0.5 }), n); for (let i = 0; i < n; i++) { this.m.setMatrixAt(i, M.makeTranslation(0, -top - i * 60, 0)); this.m.setColorAt(i, c.set(i % 2 ? '#f6ecd6' : '#d93a2b')); } this.m.frustumCulled = false; this.m.castShadow = false; this.m.count = 0; parent.add(this.m); }
  set(h) { this.m.count = h > this.top ? Math.min(this.m.instanceMatrix.count, Math.ceil((h - this.top) / 60)) : 0; }
}
// A low wagon for the rails; origin on top of the rails, wheels turn with roll(x).
export function wagon({ l = 3.4, w = 1.5, gauge = 1.3, color = '#d93a2b' } = {}) {
  const g = new THREE.Group(), { iron, gold } = metals(), red = paint(color), cream = paint('#f3e7d0'), wheels = []; const deck = mesh(new THREE.BoxGeometry(l, 0.16, w), cream, g); deck.position.y = 0.62; for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(l + 0.1, 0.22, 0.12), red, g).position.set(0, 0.5, s * (w / 2 - 0.02)); for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(0.14, 0.26, w * 0.9), red, g).position.set(s * l / 2, 0.52, 0); for (const z of [-0.38, 0.38]) { const b = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 16).rotateZ(PI / 2), iron, g); b.position.set(s * (l / 2 + 0.13), 0.52, z); } }
  for (const x of [-l * 0.32, l * 0.32]) for (const s of [-1, 1]) { const q = new THREE.Group(); q.position.set(x, 0.26, s * gauge / 2); g.add(q); wheels.push(q); mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 24).rotateX(PI / 2), iron, q); mesh(new THREE.TorusGeometry(0.25, 0.03, 8, 26), red, q); mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12).rotateX(PI / 2), gold, q); for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(0.42, 0.045, 0.12).rotateZ(i / 3 * PI), cream, q, false); }
  g.userData.roll = x => { for (const q of wheels) q.rotation.z = -x / 0.26; }; g.userData.deck = 0.7; return g;
}
// A tall frame to hang things from: two ladders leaning together and a striped beam across, `h` high, `w` apart (x); feet on the ground at y = 0.
export function gantry(h = 17, w = 9.4) {
  const g = new THREE.Group(), white = paint('#f6f1e4'), red = paint('#d93a2b'), { steel } = metals(), rod = (a, b, r, m) => { const d = new THREE.Vector3().subVectors(b, a), l = d.length(), o = mesh(new THREE.CylinderGeometry(r, r, l, 10).translate(0, l / 2, 0), m, g); o.position.copy(a); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return o; }, V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const s of [-1, 1]) { const at = (y, z) => V(s * (w / 2 - 0.35 * y / h), y, z * (2.1 - 1.75 * y / h)); for (const z of [-1, 1]) { rod(at(0, z), at(h, z), 0.13, white); mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.14, 20), red, g).position.copy(at(0.07, z)); } for (let y = 1.6; y < h - 0.5; y += 1.7) { rod(at(y, -1), at(y, 1), 0.07, red); rod(at(y, -1), at(Math.min(h, y + 1.7), 1), 0.035, steel); } }
  const n = 9, L = w + 0.9; for (let i = 0; i < n; i++) mesh(new THREE.BoxGeometry(L / n, 0.5, 0.62), i % 2 ? white : red, g).position.set((i - (n - 1) / 2) * L / n, h + 0.1, 0); return g;
}
// A pulley with a rope that ends in a hook; set(y): how high the hook hangs (its own origin: the beam above it).
export class Hook {
  constructor(parent, x, top) { const { iron, gold } = metals(); this.top = top; this.g = new THREE.Group(); this.g.position.set(x, top, 0); parent.add(this.g); mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 22).rotateX(PI / 2), gold, this.g).position.y = -0.3; mesh(new THREE.BoxGeometry(0.12, 0.5, 0.3), iron, this.g).position.y = -0.12; this.rope = mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8).translate(0, -0.5, 0), matte('#e9d8b0'), this.g); this.rope.position.y = -0.3; this.claw = new THREE.Group(); this.g.add(this.claw); this.jaw = [-1, 1].map(s => { const j = new THREE.Group(); this.claw.add(j); j.position.set(s * 0.07, 0.1, 0); const c = mesh(new THREE.TorusGeometry(0.13, 0.035, 8, 16, PI * 0.9).rotateZ(s > 0 ? -PI / 2 : PI / 2), iron, j); c.position.set(-s * 0.07, -0.12, 0); return j; }); mesh(new THREE.SphereGeometry(0.11, 14, 10), gold, this.claw).position.y = 0.16; this.open = 0; this.set(top - 1); }
  set(y) { const l = this.top - y; this.rope.scale.y = Math.max(0.05, l - 0.46); this.claw.position.y = -l; }
  jaws(k) { this.jaw.forEach((j, i) => { j.rotation.z = (i ? 1 : -1) * k * 0.9; }); }
}
// A big hammer that hangs head down; origin at the bottom of its head, the end of its handle at `up`.
export function hammer() { const g = new THREE.Group(), { iron, gold } = metals(); const head = mesh(new THREE.BoxGeometry(1.25, 0.62, 0.62), iron, g); head.position.y = 0.31; for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(0.1, 0.72, 0.72), gold, g).position.set(s * 0.42, 0.31, 0); mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.16, 24).rotateZ(PI / 2), iron, g).position.set(s * 0.68, 0.31, 0); } mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.5, 14), matte('#b9834e'), g).position.y = 1.75; mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.7, 14), matte('#d93a2b'), g).position.y = 2.55; mesh(new THREE.TorusGeometry(0.11, 0.03, 8, 18), iron, g).position.y = 3.08; g.userData.up = 3.14; return g; }
// A wooden box with iron corners and an eyelet on top; origin in the middle of its bottom.
export function box(s = 1.1, color = '#c98f52') { const g = new THREE.Group(), { iron, gold } = metals(), wood = matte(color), dark = matte('#a06c3a'), e = s * 0.09; mesh(new THREE.BoxGeometry(s * 0.94, s * 0.94, s * 0.94), wood, g).position.y = s / 2; for (const a of [-1, 1]) for (const b of [-1, 1]) { mesh(new THREE.BoxGeometry(s, e, e), dark, g).position.set(0, s / 2 + a * (s - e) / 2, b * (s - e) / 2); mesh(new THREE.BoxGeometry(e, e, s), dark, g).position.set(a * (s - e) / 2, s / 2 + b * (s - e) / 2, 0); mesh(new THREE.BoxGeometry(e, s, e), dark, g).position.set(a * (s - e) / 2, s / 2, b * (s - e) / 2); } for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [0, 1]) mesh(new THREE.BoxGeometry(e * 1.7, e * 1.7, e * 1.7), iron, g).position.set(a * (s - e) / 2, e / 2 + c * (s - e), b * (s - e) / 2); for (const z of [-1, 1]) { const d = mesh(new THREE.CylinderGeometry(s * 0.24, s * 0.24, 0.02, 26).rotateX(PI / 2), matte('#fff4de'), g); d.position.set(0, s / 2, z * s * 0.475); const st = mesh(star(s * 0.17), matte('#e2402f'), g); st.position.set(0, s / 2, z * s * 0.488); } mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 20), gold, g).position.y = s + 0.1; return g; }
const star = r => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, q = i % 2 ? r * 0.42 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }).translate(0, 0, -0.006); };
// A clear tent that is blown up with air: set(k): 0 flat on the ground … 1 full. `r` wide, `h` high, with a brass ring round its foot.
export class Tent {
  constructor(parent, r = 7.3, h = 21) {
    this.g = new THREE.Group(); parent.add(this.g); this.r = r; this.h = h; const { gold } = metals(), P = [[0.985, 0], [1.02, 0.12], [1.03, 0.45], [1, 0.64], [0.88, 0.80], [0.64, 0.915], [0.34, 0.978], [0, 1]], C = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0] * r, p[1] * h, 0)), false, 'centripetal'), pts = C.getPoints(46).map(p => [Math.max(0, p.x), p.y]); this.prof = pts;
    this.skin = new THREE.Group(); this.g.add(this.skin); const film = paint('#bfe4ff', { transparent: true, opacity: 0.13, roughness: 0.06, depthWrite: false, side: THREE.DoubleSide }); mesh(lathe(pts, 64), film, this.skin, false).renderOrder = 6; const seam = matte('#e8f6ff', { transparent: true, opacity: 0.62 }); const line = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0] * 1.002, p[1], 0))), T = new THREE.TubeGeometry(line, 40, 0.035, 5); for (let i = 0; i < 8; i++) { const m = mesh(T, seam, this.skin, false); m.rotation.y = (i + 0.5) / 8 * PI * 2; m.renderOrder = 7; }
    const ring = mesh(new THREE.TorusGeometry(r, 0.2, 10, 80).rotateX(PI / 2), gold, this.g); ring.position.y = 0.08; this.v = 0; this.k = 0; this.goal = 0; this.t = 0; this.set(0);
  }
  set(k) { this.k = k; this.skin.visible = k > 0.01; const s = Math.max(0.004, k); this.skin.scale.set(1 + 0.05 * Math.sin(Math.min(1, k) * PI), s, 1 + 0.05 * Math.sin(Math.min(1, k) * PI)); }
  // Blown up it overshoots a little and wobbles, let out it sinks.
  update(dt) { this.t += dt; if (this.goal > this.k || this.goal > 0.5) { this.v += ((this.goal - this.k) * 9 - this.v * 3.4) * dt; this.set(this.k + this.v * dt); } else { this.v = 0; this.set(Math.max(0, this.k - dt * 0.75)); } }
  inside(x, y, z, m = 0.4) { if (y < 0 || this.k < 0.05) return false; const u = y / (this.h * this.k); if (u > 1) return false; const P = this.prof; let i = 1; while (i < P.length - 1 && P[i][1] < u * this.h) i++; return Math.hypot(x, z) < P[i][0] - m; }
}
