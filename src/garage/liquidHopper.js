// The little hopper of the liquid rocket lesson: the same cut-open engine at less than half size, two glass tanks, four legs on springs. And the cage of lamps it
// has to stay in: two rings of bulbs joined by ropes, hanging from toy balloons. Made in code, in metres; origin: on the ground under the middle, front to +z.
import * as THREE from 'three';
import { balloon } from './fair.js';
import { lathe, matte, mesh, paint } from './things.js';

const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const TALL = 2.05, THROAT = 0.80, SIZE = 0.42;   // how tall it stands, how high its throat is, the engine's scale
const tube = (P, r, mat, parent, closed = false) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, closed, 'centripetal'), P.length * 6, r, 10, closed), mat, parent);

export class Hopper {
  constructor(L, nodes) {
    const g = this.g = new THREE.Group(), b = this.b = new THREE.Group(); g.add(b); L.add(g); this.c = 0; this.vc = 0; this.tilt = 0; this.broken = 0; this.t = 0;
    const cream = paint('#f3e7d0'), red = paint('#d93a2b', { roughness: 0.3 }), frame = paint('#7f9ea6'), dark = paint('#3a3d44'), brass = paint('#d9a441', { metalness: 0.4, roughness: 0.3 }), steel = paint('#c9cdd2', { metalness: 0.35, roughness: 0.35 });
    const e = this.engine = new THREE.Group(); e.rotation.z = -PI / 2; e.scale.setScalar(SIZE); e.position.y = THROAT; b.add(e); for (const k of ['chamber', 'injector']) if (nodes[k]) { const c = nodes[k].clone(); c.visible = true; e.add(c); }
    // The belt that carries engine, legs and tanks. It is open in front, where you look into the engine.
    const A = [], R = 0.46, Y = 1.06, open = 48 * PI / 180; for (let i = 0; i <= 26; i++) { const a = PI - open + (PI + open * 2) * i / 26; A.push(V3(Math.cos(a) * R, Y, Math.sin(a) * R)); } tube(A, 0.030, frame, b); const top = Y + 0.72, posts = [open, PI - open, PI + 0.72, -0.72];
    for (const a of posts) tube([V3(Math.cos(a) * R, Y, Math.sin(a) * R), V3(Math.cos(a) * R, Y + 0.36, Math.sin(a) * R), V3(Math.cos(a) * R, top, Math.sin(a) * R)], 0.024, frame, b);
    mesh(lathe([[0, 0], [0.60, 0], [0.655, 0.018], [0.67, 0.045], [0.655, 0.072], [0.60, 0.09], [0, 0.09]], 48), cream, b).position.y = top; mesh(lathe([[0.42, 0], [0.45, 0.02], [0.43, 0.07], [0.37, 0.135], [0.27, 0.19], [0.14, 0.222], [0, 0.232]], 40), red, b).position.y = top + 0.088; mesh(new THREE.TorusGeometry(0.435, 0.022, 10, 44).rotateX(PI / 2), brass, b).position.y = top + 0.10;
    mesh(new THREE.CylinderGeometry(0.010, 0.014, 0.22, 10), steel, b).position.set(0.12, top + 0.40, 0); mesh(new THREE.SphereGeometry(0.042, 16, 12), paint('#f3c13a'), b).position.set(0.12, top + 0.52, 0);
    // Two glass tanks: fuel left, oxygen right
    this.level = []; const glass = new THREE.MeshStandardMaterial({ color: '#cfe7f5', transparent: true, opacity: 0.13, roughness: 0.08, depthWrite: false }), h = 0.56, r = 0.20;
    for (const [x, col, k] of [[-0.68, '#f0a02c', 0], [0.68, '#a9daf2', 1]]) {
      const t = new THREE.Group(); t.position.set(x, Y - 0.02, 0.02); b.add(t); mesh(new THREE.CylinderGeometry(r, r, h, 32, 1, true).translate(0, h / 2 + 0.06, 0), glass, t, false).renderOrder = 2; const l = mesh(new THREE.CylinderGeometry(r - 0.012, r - 0.012, h, 28).translate(0, h / 2, 0), paint(col, { roughness: 0.2 }), t); l.position.y = 0.06; this.level[k] = l;
      for (const y of [0, h + 0.06]) mesh(lathe([[0, -0.03], [r - 0.03, -0.03], [r + 0.014, 0], [r + 0.02, 0.03], [r + 0.014, 0.06], [r - 0.03, 0.085], [0, 0.085]], 32), steel, t).position.y = y; if (k) mesh(new THREE.CylinderGeometry(r + 0.004, r + 0.004, 0.15, 32, 1, true).translate(0, 0.22, 0), matte('#f4f9fc'), t, false);
      const s = Math.sign(x); mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 10).rotateZ(PI / 2), frame, b).position.set(s * 0.44, top - 0.12, 0); tube([V3(x, Y - 0.05, 0), V3(x, Y - 0.15, 0), V3(s * 0.50, Y - 0.20, -0.05), V3(s * 0.40, Y + 0.05, -0.12), V3(s * 0.34, Y + 0.38, -0.12), V3(s * 0.16, Y + 0.44, -0.10)], 0.024, k ? steel : paint('#c9764a', { metalness: 0.4 }), b);
    }
    // Four legs with springs round their struts; they fold outward when it sinks into them
    this.legs = [open, PI - open, PI + 0.72, -0.72].map(a => {
      const p = new THREE.Group(); p.position.set(Math.cos(a) * R, Y, Math.sin(a) * R); p.rotation.y = -a; b.add(p); const l = new THREE.Group(); p.add(l); const LEN = this.len = 1.19; mesh(new THREE.SphereGeometry(0.055, 16, 12), brass, l); mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.52, 14).translate(0, -0.28, 0), frame, l); mesh(new THREE.CylinderGeometry(0.022, 0.022, LEN - 0.3, 12).translate(0, -(LEN + 0.3) / 2, 0), steel, l);
      const C = Array.from({ length: 60 }, (_, i) => V3(Math.cos(i / 59 * PI * 11) * 0.052, -0.54 - i / 59 * 0.28, Math.sin(i / 59 * PI * 11) * 0.052)); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(C), 110, 0.011, 6), brass, l); const f = new THREE.Group(); f.position.y = -LEN; l.add(f); mesh(lathe([[0, 0.055], [0.045, 0.055], [0.085, 0.02], [0.155, 0.0], [0.165, -0.022], [0.15, -0.045], [0, -0.045]], 28), dark, f); return { p, l, f, bad: 0 };
    }); this.pose();
  }
  set fuel(v) { this.level[0].scale.y = Math.max(0.02, v); } set ox(v) { this.level[1].scale.y = Math.max(0.02, v); }
  land(v) { this.vc += Math.min(3.4, v * 1.1); }   // it sinks into its springs
  pose() { const H = 1.06 - 0.045; this.b.position.y = -this.c; this.legs.forEach((g, i) => { const k = clamp((H - this.c) / this.len, 0.05, 1), a = Math.acos(k); g.l.rotation.z = a + g.bad; g.f.rotation.z = -a - g.bad * 0.4; }); }
  update(dt, on) {   // on: it stands on its legs
    this.t += dt; const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; for (let i = 0; i < n; i++) { this.vc += ((on ? 0.030 : 0) - this.c) * 210 * h - this.vc * 7 * h; this.c += this.vc * h; if (this.c < 0) { this.c = 0; this.vc *= -0.2; } if (this.c > 0.42) { this.c = 0.42; this.vc *= -0.3; } } this.pose();
  }
  crash() { this.legs[0].bad = 0.62; this.legs[3].bad = 0.35; this.broken = 1; } mend() { for (const l of this.legs) l.bad = 0; this.broken = 0; this.c = this.vc = 0; this.g.rotation.set(0, 0, 0); this.pose(); }
}

// ---------- The cage of lamps ----------
const OFF = new THREE.Color('#fff1c9'), GOLD = new THREE.Color('#ffc42e'), GREEN = new THREE.Color('#62d84a'), RED = new THREE.Color('#ff5a3c');
export class Cage {
  constructor(L, { r = 1.72, high = 3.8, n = 22 } = {}) {
    const g = this.g = new THREE.Group(); L.add(g); this.high = high; const wire = paint('#d9a441', { metalness: 0.4, roughness: 0.3 }), rope = matte('#fff6e0'), P = [], M = new THREE.Matrix4(); this.y = 0; this.t = Math.random() * 9; this.bad = 0; this.wob = 0;
    for (const y of [0, high]) { mesh(new THREE.TorusGeometry(r, 0.034, 9, 72).rotateX(PI / 2), wire, g).position.y = y; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * PI * 2 + PI / 2; P.push([Math.cos(a) * r, y, Math.sin(a) * r, i / n]); } }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * PI * 2; mesh(new THREE.CylinderGeometry(0.011, 0.011, high, 5), rope, g, false).position.set(Math.cos(a) * r, high / 2, Math.sin(a) * r); }
    this.mat = paint('#ffffff', { roughness: 0.25, emissive: '#ffffff', emissiveIntensity: 0.0 }); const I = this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.088, 14, 10), this.mat, P.length); P.forEach((p, i) => { I.setMatrixAt(i, M.makeTranslation(p[0], p[1], p[2])); I.setColorAt(i, OFF); }); I.castShadow = false; I.frustumCulled = false; g.add(I); this.P = P; this.col = new THREE.Color();
    this.balls = ['#e8483a', '#f3c13a', '#3f8fd6', '#6fbf5a', '#f08a3c'].map((c, i, all) => { const b = balloon(c, { r: 0.46, up: 1.25 + (i % 2) * 0.22 }), a = i / all.length * PI * 2 + 0.3; b.position.set(Math.cos(a) * r, high, Math.sin(a) * r); g.add(b); return b; });
  }
  at(x, y, z) { this.home = [x, z]; this.y = y; return this; }   // y: the lower ring
  // share: how much of the time is done (bulbs turn green one after another), here: 0 waiting, 1 it is inside
  update(dt, share = 0, here = 0) {
    this.t += dt; this.bad = Math.max(0, this.bad - dt * 1.6); this.wob *= Math.exp(-dt * 2.5); const t = this.t, puls = 0.5 + 0.5 * Math.sin(t * 6.5); this.P.forEach((p, i) => { const c = this.col; if (p[3] < share) c.copy(GREEN); else if (here) c.copy(OFF).lerp(GOLD, 0.65); else c.copy(OFF).lerp(GOLD, puls); if (this.bad > 0) c.lerp(RED, Math.min(1, this.bad * 1.5)); this.bulbs.setColorAt(i, c); }); this.bulbs.instanceColor.needsUpdate = true;
    this.g.position.set(this.home[0], this.y, this.home[1]); this.g.rotation.z = Math.sin(t * 0.9) * 0.012 + Math.sin(t * 9) * 0.03 * this.wob; this.balls.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.8 + i * 2) * 0.10; b.rotation.x = Math.cos(t * 0.6 + i) * 0.08; });
  }
}
