// A toy rocket of thin tin that can crumple, and the steam gauge on its belly, for "Why slow down on the way up?". Metres, made in code.
import * as THREE from 'three';
import { Grains } from '../../garage/air.js';
import { lathe, matte, mesh, paint } from '../../garage/things.js';
import { metals } from '../props.js';
import { clamp, smooth } from '../../sim/planet.js';

const PI = Math.PI, TAU = PI * 2, LOW = -1.25, TOP = 1.92, NECK = 0.945, F0 = -0.3, F1 = 0.92, FOLDS = 4, LOBES = 5;   // the hull (props.js, toyRocket): its lower edge, its tip, where the red nose begins · where it folds
const hull = [[-1.25, 0.40], [-1.1, 0.44], [0, 0.46], [0.9, 0.42], [NECK, 0.41]];
export const tinR = y => { if (y >= NECK) return 0.41 * (1 - clamp((y - NECK) / (TOP - NECK), 0, 1) ** 1.8) ** 0.75; let i = 1; while (i < hull.length - 1 && hull[i][0] < y) i++; const [a, b] = [hull[i - 1], hull[i]]; return a[1] + (b[1] - a[1]) * clamp((y - a[0]) / (b[0] - a[0]), 0, 1); };

// The hull of props.js' toy rocket (same size, same colours), cut into rings. k 0: smooth, 1: crushed. Pushed together it folds as a drinks can does: rows of diamonds, each row turned by half a step;
// in the middle it gives way to one side, and the nose hangs over like a sleeping cap. go(1) crushes it, go(0) lets it spring back with a boing.
export class Tin {
  constructor(parent, { color = '#d93a2b' } = {}) {
    const ys = [], add = (a, b, n) => { for (let i = ys.length ? 1 : 0; i <= n; i++) ys.push(a + (b - a) * i / n); }; add(LOW, -0.62, 3); add(-0.62, -0.34, 1); add(-0.34, F0, 1); add(F0, F1, FOLDS * 4); add(F1, NECK, 1); for (let i = 1; i <= 12; i++) ys.push(NECK + (TOP - 0.004 - NECK) * (1 - (1 - i / 12) ** 1.5));
    const n = this.n = 30, m = this.m = ys.length, tri = (m - 1) * n * 2; this.ys = ys; this.g = new Float32Array(m * n * 3); this.c = new Float32Array(m * 3); this.ix = new Uint16Array(tri * 3); const P = new Float32Array(tri * 9), N = new Float32Array(tri * 9), C = new Float32Array(tri * 9), white = new THREE.Color('#f6f1e4'), red = new THREE.Color(color); let v = 0;
    for (let j = 0; j < m - 1; j++) { const y = (ys[j] + ys[j + 1]) / 2, c = y > NECK || y > -0.62 && y < -0.34 ? red : white; for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, d = a + n, e = b + n; for (const q of [a, d, b, b, d, e]) { this.ix[v] = q; C.set([c.r, c.g, c.b], v * 3); v++; } } }
    const geo = this.geo = new THREE.BufferGeometry(); geo.setAttribute('position', this.P = new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', this.N = new THREE.BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); this.mesh = mesh(geo, paint('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), parent); this.mesh.frustumCulled = false;
    this.k = 0; this.v = 0; this.goal = 0; this.neck = new THREE.Vector3(0, NECK, 0); this.lean = 0; this.pose(0);
  }
  get flat() { return this.goal === 0 && Math.abs(this.k) < 0.02; }
  go(k) { this.goal = k; if (k) this.v = 14; }
  pose(k) {
    const { ys, n, m, g, ix } = this, P = this.P.array, N = this.N.array; let cx = 0, cy = LOW, was = LOW;
    for (let j = 0; j < m; j++) {
      const y = ys[j], th = k * (-0.34 * smooth(0, 0.5, y) + 1.05 * smooth(0.86, 1.12, y) + 0.62 * smooth(1.12, 1.8, y)), press = k * (0.42 * smooth(F0 - 0.05, F0 + 0.1, y) * (1 - smooth(F1 - 0.05, F1 + 0.1, y)) + 0.12 * smooth(NECK, 1.3, y)), d = (y - was) * (1 - press); was = y; cx += Math.sin(th) * d; cy += Math.cos(th) * d; if (y <= NECK) { this.neck.set(cx, cy, 0); this.lean = th; }
      const f = clamp((y - F0) / (F1 - F0), 0, 1) * FOLDS, q = Math.min(FOLDS - 1, Math.floor(f)), u = f - q, w = smooth(0, 0.35, f) * smooth(FOLDS, FOLDS - 0.35, f), tw = 1 - Math.abs(2 * u - 1), r0 = tinR(y), nose = smooth(NECK, 1.2, y) * (1 - smooth(1.5, 1.9, y)), c = Math.cos(th), s = Math.sin(th);
      for (let i = 0; i < n; i++) { const a = i / n * TAU, r = r0 * (1 + k * (w * (0.17 * Math.cos(LOBES * a + PI * q) * (1 - 2 * u) + 0.1 - 0.3 * tw) + 0.1 * nose * Math.cos(3 * a + 1 + y * 4))), x = Math.cos(a) * r, o = (j * n + i) * 3; g[o] = cx + x * c; g[o + 1] = cy - x * s; g[o + 2] = Math.sin(a) * r * (1 - 0.22 * k * nose); }
    }
    for (let i = 0; i < ix.length; i++) { const a = ix[i] * 3, o = i * 3; P[o] = g[a]; P[o + 1] = g[a + 1]; P[o + 2] = g[a + 2]; }
    if (Math.abs(k) < 0.03) { for (let i = 0; i < ix.length; i++) { const j = Math.floor(ix[i] / n), a = (ix[i] % n) / n * TAU, y = ys[j], dr = (tinR(Math.min(TOP - 0.005, y + 0.02)) - tinR(y - 0.02)) / 0.04, l = Math.hypot(1, dr), o = i * 3; N[o] = Math.cos(a) / l; N[o + 1] = -dr / l; N[o + 2] = Math.sin(a) / l; } }
    else for (let i = 0; i < ix.length; i += 3) { const o = i * 3, ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; for (let e = 0; e < 9; e += 3) { N[o + e] = x; N[o + e + 1] = y; N[o + e + 2] = z; } }   // folds are sharp
    this.P.needsUpdate = this.N.needsUpdate = true;
  }
  update(dt) { if (this.goal === this.k && !this.v) return; const n = Math.max(1, Math.ceil(dt / 0.008)), s = dt / n; for (let i = 0; i < n; i++) { this.v += ((this.goal - this.k) * 420 - this.v * (this.goal ? 26 : 9)) * s; this.k += this.v * s; } if (Math.abs(this.goal - this.k) < 0.002 && Math.abs(this.v) < 0.02) { this.k = this.goal; this.v = 0; } this.pose(this.k); }
}

// A steam gauge: a brass ring, a face with a green, a yellow and a red part, a black needle, and a thin red one that stays where the black one has been farthest. Origin in the middle of the face, which looks
// along +z. most: the end of the scale, 1: where the red part begins. burst(): its spring jumps out. mend(): whole again.
export class Dial {
  constructor(parent, { r = 0.46, most = 1.2, warn = 0.72, text = 'PUSH' } = {}) {
    const g = this.g = new THREE.Group(), { gold, iron, steel } = metals(); parent.add(g); this.most = most; this.v = this.w = this.at = this.top = 0; this.goal = 0; this.shiver = 0; this.t = 0; mesh(lathe([[0, -0.16], [r * 0.8, -0.16], [r + 0.06, -0.12], [r + 0.085, 0], [r + 0.07, 0.075], [r + 0.02, 0.1], [r - 0.015, 0.06], [r - 0.02, 0.01]], 56).rotateX(PI / 2), gold, g);
    const c = document.createElement('canvas'), S = c.width = c.height = 512, x = c.getContext('2d'), ang = v => (225 - v / most * 270) * -PI / 180, arc = (a, b, col, w = 58, R = 196) => { x.beginPath(); x.arc(S / 2, S / 2, R, ang(a), ang(b)); x.lineWidth = w; x.strokeStyle = col; x.stroke(); }; this.ang = ang; x.fillStyle = '#fffaf0'; x.fillRect(0, 0, S, S); arc(0, warn, '#6cc04e'); arc(warn, 1, '#ffc22e'); arc(1, most, '#e2331f'); x.strokeStyle = '#26323f'; x.lineCap = 'round';
    for (let i = 0; i <= 12; i++) { const a = ang(most * i / 12), l = i % 2 ? 30 : 46; x.lineWidth = i % 2 ? 6 : 10; x.beginPath(); x.moveTo(S / 2 + Math.cos(a) * 224, S / 2 + Math.sin(a) * 224); x.lineTo(S / 2 + Math.cos(a) * (224 - l), S / 2 + Math.sin(a) * (224 - l)); x.stroke(); } x.fillStyle = '#26323f'; x.font = '700 92px Fredoka, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, S / 2, 404);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; mesh(new THREE.CircleGeometry(r, 56), matte('#ffffff', { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.22 }), g, false).position.z = 0.012;
    const hand = (l, w, col, z) => { const s = new THREE.Shape([[-l * 0.24, -w * 0.8], [l * 0.55, -w * 0.62], [l, 0], [l * 0.55, w * 0.62], [-l * 0.24, w * 0.8]].map(p => new THREE.Vector2(...p))), m = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false }), matte(col), g, false); m.position.z = z; return m; }; this.far = hand(r * 0.86, 0.022, '#e2331f', 0.022); this.hand = hand(r * 0.8, 0.052, '#1d2630', 0.042); mesh(lathe([[0, 0], [0.075, 0], [0.07, 0.04], [0.04, 0.055], [0, 0.058]], 24).rotateX(PI / 2), gold, g, false).position.z = 0.055;
    mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.14, 18), gold, g).position.set(0, r + 0.12, -0.04); mesh(new THREE.TorusGeometry(0.09, 0.026, 10, 24), iron, g).position.set(0, r + 0.25, -0.04);
    const pts = Array.from({ length: 121 }, (_, i) => { const u = i / 120, a = u * TAU * 6.5, q = 0.11 - 0.035 * u; return new THREE.Vector3(Math.cos(a) * q, Math.sin(a) * q, u); }); this.coil = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.016, 7), steel, g); this.coil.visible = false; this.knob = mesh(new THREE.SphereGeometry(0.06, 14, 10), paint('#d93a2b'), g); this.knob.visible = false; this.len = this.lv = 0; this.out = false; this.pose();
  }
  set(v, shiver = 0) { this.goal = v; this.shiver = shiver; }
  clear() { this.top = 0; }
  burst() { this.out = true; this.len = 0.05; this.lv = 9; this.coil.visible = this.knob.visible = true; this.w = 26; } mend() { this.out = false; this.coil.visible = this.knob.visible = false; this.at = this.w = 0; }
  pose() { const a = v => -this.ang(clamp(v, -0.02, this.most * 1.03)); this.hand.rotation.z = a(this.at) + this.shiver * 0.05 * Math.sin(this.t * 71); this.far.rotation.z = a(this.top); }
  update(dt) {
    this.t += dt; const n = Math.max(1, Math.ceil(dt / 0.008)), s = dt / n;
    if (this.out) { for (let i = 0; i < n; i++) { this.lv += ((0.62 - this.len) * 190 - this.lv * 3.4) * s; this.len += this.lv * s; this.w += (-2.2 * Math.sin(this.hand.rotation.z + PI / 2) * 30 - this.w * 1.6) * s; this.hand.rotation.z += this.w * s; } const l = Math.max(0.05, this.len), b = 0.12 * Math.sin(this.t * 9); this.coil.scale.set(1.15, 1.15, l * 1.25); this.coil.rotation.set(-0.75 - b, 0.85 + b, 0); this.knob.position.set(0, 0, l * 1.25).applyEuler(this.coil.rotation); return; }   // a broken needle swings from its pin
    for (let i = 0; i < n; i++) { this.w += ((this.goal - this.at) * 900 - this.w * 52) * s; this.at += this.w * s; } this.top = Math.max(this.top, this.at); this.pose();
  }
}

// Small bits that fly off (bolts, sparks, splinters): thrown, slowed by the air if there is any, pulled down. off: what is taken from their height (a stage that climbs).
export class Bits {
  constructor(fx, max = 160) { this.g = fx.add(new Grains(fx, { max, stretch: 0.02, px: 1.6, order: 4, shine: 0.4, soft: 0.2 })); this.p = []; this.max = max; this.off = 0; }
  burst(x, y, z, n, { v = 5, up = 2, drag = 0.8, r = 0.05, life = 1.6, glow = 0, colors = [[0.89, 0.67, 0.25], [0.55, 0.58, 0.63], [0.96, 0.94, 0.88]], flat = 0 } = {}) { for (let i = 0; i < n && this.p.length < this.max; i++) { const a = Math.random() * TAU, s = (Math.random() * 2 - 1) * (1 - flat), c = Math.sqrt(1 - s * s), q = v * (0.45 + 0.75 * Math.random()); this.p.push({ x, y, z, vx: Math.cos(a) * c * q, vy: s * q + up, vz: Math.sin(a) * c * q, k: drag, r: r * (0.6 + 0.8 * Math.random()), t: 0, l: life * (0.6 + 0.7 * Math.random()), c: colors[i % colors.length], g: glow }); } }
  update(dt) { let n = 0; for (const p of this.p) { p.t += dt; const e = Math.exp(-dt * p.k); p.vx *= e; p.vz *= e; p.vy = p.vy * e - 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.t < p.l) this.g.set(n++, p.x, p.y - this.off, p.z, p.r, p.vx, p.vy, p.vz, ...p.c, Math.min(1, (p.l - p.t) * 3), p.g); } this.p = this.p.filter(p => p.t < p.l); this.g.count = n; this.g.sync(); }
}
