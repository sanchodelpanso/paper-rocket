// What the vacuum lesson is made of (lessons/vacuum.js), around the cut-open engine of liquidRig.js. All made in code, in metres.
//
//   spread, Flutter   how the free flame looks: it fans out, runs on straight or is squeezed; and how it flaps about once it has let go of the wall
//   Cork, Boil        the cork in the throat, and the hot gas shut up behind it: grains that bounce off every wall
//   Pushes            the pushes on the walls as fat arrows
//   PaperSky          paper stars and a moon on strings that come down behind the engine: now we are in space
//   Air               the air outside as pale flecks: they stand round the flame, rush past a rocket, and creep into a bell that is too long
//   Telescope         a bell of eight rings that slide into each other
//   Ship              the rockets of the race · Plume: the flame of a rival · Rails: the two lines the flame should stay between · Gate: the finish
import * as THREE from 'three';
import { Duct, rocketFlow } from '../sim/duct.js';
import { Grains } from './air.js';
import { BACK, MEDIUM, PC, SHORT, WIDE, contour, radiusAt, whereWide } from './liquidShape.js';
import { phone } from './liquidRig.js';
import { HOT, Stream } from './stream.js';
import { Arrow, lathe, matte, mesh, paint } from './things.js';
import { SEP } from './vacuumRace.js';

const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const RED = '#d5402e', CREAM = '#f3e7d0', STEEL = '#c9cdd2', IRON = '#6d747d', COPPER = '#c9764a', BRASS = '#d9a441';

// ---------- The free flame ----------
// Drawn a little clearer than life, so that a small misfit can be seen. Where the gas leaves the bell with more pressure than the air has, it fans out; where both are alike, it runs on straight.
export function spread(D, info, pa) {
  const l = Math.log(Math.max(1e-3, info.pe) / Math.max(pa, 0.02)), R = info.Rs, hot = info.off ? 0.1 : 0.75 * Math.max(clamp(l / 2.5, 0, 1), soft(0.35, 1.5, D.xe)); for (let i = D.it; i < D.n; i++) D.T[i] *= 1 + hot * soft(0, 1.4, D.x0 + i * D.h);   // still glowing when it has spread
  const th = info.off || l < 0 ? 0 : 0.60 * (1 - Math.exp(-l * 0.55)), T = Math.tan(th), thin = info.off ? 0.24 : l < 0 ? clamp(-l * 0.72, 0, 0.36) : 0, i0 = Math.max(0, Math.ceil((info.xs - D.x0) / D.h - 1e-6));
  for (let i = i0; i < D.n; i++) { const s = Math.max(0, D.x0 + i * D.h - info.xs); D.out[i] = T > 0 ? R + 2.7 * (1 - Math.exp(-s * T / 2.7)) + s * 0.015 : R * (1 - thin * (1 - Math.exp(-s / (0.55 * R)))) + s * 0.02; }
}
// The flame has let go of the wall: it flaps from side to side. k: how much (0 … 1) · warn: it is about to, and trembles.
export class Flutter {
  constructor(S) { this.S = S; this.k = 0; this.xs = 0; }
  step(dt, off, xs, warn = 0) { this.k += ((off ? 1 : warn) - this.k) * Math.min(1, dt * (off ? 7 : 9)); if (off || warn) this.xs = xs; }
  // How far aside the flame is at a place s behind where it let go.
  side(s) { const t = this.S.t; return this.k * (0.05 * Math.min(1, s * 4) + 0.17 * s) * (Math.sin(t * 21 - s * 2.4) + 0.65 * Math.sin(t * 13.3 - s * 1.5 + 1.7)) * 0.72; }
  sway(M, x) { if (this.k < 0.01 || x <= this.xs) return; const s = x - this.xs, y = this.side(s); M[0] += y; M[2] += (this.side(s + 0.05) - y) / 0.05; }
}

// ---------- The cork ----------
const CORK = new THREE.CatmullRomCurve3([[0, -0.03], [0.09, -0.03], [0.15, -0.026], [0.174, 0], [0.198, 0.05], [0.243, 0.12], [0.294, 0.20], [0.338, 0.285], [0.372, 0.345], [0.425, 0.375], [0.463, 0.43], [0.466, 0.50], [0.432, 0.57], [0.35, 0.625], [0.21, 0.655], [0, 0.66]].map(p => V3(p[0], p[1], 0)), false, 'centripetal').getPoints(64).map(p => [Math.max(0, p.x), p.y]);
export class Cork {
  constructor(L) {
    const g = this.g = new THREE.Group(); L.add(g); mesh(lathe(CORK, 48).rotateZ(-PI / 2), matte('#d39a5c'), g); const spots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), matte('#b97f45'), 40), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V3(0, 0, 0), S = V3(1, 1, 1);
    for (let i = 0; i < 40; i++) { const h = k => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, x = i % 5 ? 0.05 + 0.27 * h(1) : 0.47 + 0.05 * h(1), a = (i + 0.7 * h(2)) * 2.39996, r = this.radius(x); P.set(x, Math.cos(a) * r, Math.sin(a) * r); Q.setFromUnitVectors(V3(0, 1, 0), V3(0, Math.cos(a), Math.sin(a))); const s = 0.016 + 0.026 * ((i * 0.37) % 1); S.set(s * 1.6, 0.007, s); spots.setMatrixAt(i, M.compose(P, Q, S)); } g.add(spots);
    const brass = paint(BRASS, { metalness: 0.45, roughness: 0.3 }); mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.05, 24).rotateZ(-PI / 2), brass, g).position.x = 0.668; mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.12, 14).rotateZ(PI / 2), brass, g).position.x = 0.72; mesh(new THREE.TorusGeometry(0.15, 0.030, 14, 40), brass, g).position.x = 0.91; this.v = V3(0, 0, 0); this.spin = 0; this.free = false; this.out = 0; this.low = 0.45;
  }
  radius(x) { let i = 1; while (i < CORK.length - 1 && CORK[i + 1][1] < x) i++; const a = CORK[i], b = CORK[i + 1]; return mix(a[0], b[0], clamp((x - a[1]) / (b[1] - a[1]), 0, 1)); }
  // In its place: throat (Vector3), pulled out by `out` metres, trembling by `shake`
  sit(p, shake = 0, t = 0) { this.g.position.set(p.x + this.out + Math.sin(t * 47) * 0.007 * shake, p.y + Math.sin(t * 61 + 1) * 0.006 * shake, p.z); this.g.rotation.z = Math.sin(t * 53) * 0.012 * shake; }
  fly(vx, vy) { this.free = true; this.v.set(vx, vy, 0.5); this.spin = -2.4; }
  step(dt, hit) { if (!this.free) return; const p = this.g.position, v = this.v; v.y -= 9.81 * dt; p.addScaledVector(v, dt); this.g.rotation.z += this.spin * dt; if (p.y < this.low) { p.y = this.low; if (v.y < -0.6) { hit?.(-v.y); v.y *= -0.42; v.x *= 0.72; v.z *= 0.6; this.spin *= 0.55; } else { v.y = 0; v.x *= Math.exp(-dt * 2.2); v.z *= Math.exp(-dt * 3); this.spin = -v.x / 0.45; } } }
}

// ---------- Hot gas behind the cork ----------
// The grains are the burner's own, only that they fly straight on until they hit a wall. When the cork is out, the burner takes over and they stream away.
export class Boil {
  constructor(B, { n = phone() ? 900 : 1500, x1 = -0.05 } = {}) { this.B = B; this.n = n; this.x1 = x1; const m = B.S.max; for (const k of ['y', 'z', 'vx', 'vy', 'vz']) this[k] = new Float32Array(m); }
  start() {
    const { S, D } = this.B; this.B.clear(); D.still(); S.fill(HOT, BACK + 0.03, this.x1, this.n);
    for (let i = 0; i < S.max; i++) if (S.live[i]) { const r = Math.sqrt(S.q[i]) * radiusAt(S.x[i]), a = Math.random() * PI * 2, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), s = 0.6 + Math.random() * 0.8; this.y[i] = r * Math.cos(S.f[i]); this.z[i] = r * Math.sin(S.f[i]); this.vx[i] = u * s; this.vy[i] = Math.cos(a) * q * s; this.vz[i] = Math.sin(a) * q * s; }
  }
  // heat: 0 lukewarm … 1 white hot
  step(dt, heat) {
    const { S } = this.B, { y, z, vx, vy, vz, x1 } = this, sp = 0.35 + 2.5 * Math.sqrt(heat); S.t += dt;
    for (let i = 0; i < S.max; i++) {
      if (!S.live[i]) continue; let x = S.x[i] + vx[i] * sp * dt; y[i] += vy[i] * sp * dt; z[i] += vz[i] * sp * dt; if (x < BACK + 0.03) { x = BACK + 0.03; vx[i] = Math.abs(vx[i]); } if (x > x1) { x = x1; vx[i] = -Math.abs(vx[i]); } if (z[i] < 0) { z[i] = -z[i]; vz[i] = Math.abs(vz[i]); }
      const R = radiusAt(x), Rm = R - 0.022, r = Math.hypot(y[i], z[i]); if (r > Rm) { const k = (radiusAt(x + 0.01) - radiusAt(x - 0.01)) / 0.02, N = Math.hypot(1, k), nx = -k / N, ny = y[i] / r / N, nz = z[i] / r / N, d = vx[i] * nx + vy[i] * ny + vz[i] * nz; if (d > 0) { vx[i] -= 2 * d * nx; vy[i] -= 2 * d * ny; vz[i] -= 2 * d * nz; } y[i] *= Rm / r; z[i] *= Rm / r; }
      const q = Math.min(r, Rm); S.x[i] = x; S.q[i] = (q / R) ** 2; S.f[i] = q > 1e-4 ? Math.acos(clamp(y[i] / q, -1, 1)) : 0; S.T[i] += (1.1 + 4.2 * heat * (0.6 + 0.8 * S.seed[i]) - S.T[i]) * Math.min(1, dt * 6); S.a[i] = 1; S.vx[i] = 0;
    }
    S.draw(dt);
  }
}

// ---------- The pushes on the walls ----------
// list: { id, x, y (where on the wall, in the engine's metres), dx, dy (which way), len, col, r }. len and strength glide to what you ask for.
export class Pushes {
  constructor(L, list, { z = 0.16, r = 0.05 } = {}) { this.g = new THREE.Group(); L.add(this.g); this.a = {}; for (const o of list) { const A = new Arrow(this.g, o.col || '#ffd35c', { r: o.r || r }), n = Math.hypot(o.dx, o.dy); this.a[o.id] = { ...o, A, dx: o.dx / n, dy: o.dy / n, k: 0, to: 0, from: V3(o.x, o.y, o.z ?? z), c0: new THREE.Color(o.col || '#ffd35c'), c1: new THREE.Color(o.col || '#ffd35c'), speed: 6 }; } this.t = 0; }
  want(id, k, col) { for (const i of [].concat(id)) { const a = this.a[i]; a.to = k; if (col) a.c1.set(col); } }
  at(x, y, z) { this.g.position.set(x, y, z); }
  step(dt, beat = 0) { this.t += dt; for (const i in this.a) { const a = this.a[i]; a.k += (a.to - a.k) * Math.min(1, dt * a.speed); a.c0.lerp(a.c1, Math.min(1, dt * 5)); a.A.m.color.copy(a.c0); a.A.m.emissive.copy(a.c0); const l = a.len * a.k * (1 + beat * 0.045 * Math.sin(this.t * 31 + a.x * 9 + a.y * 5)); if (l > 0.06) a.A.set(a.from, a.dx * l, a.dy * l); else a.A.show(false); } }
  hide() { for (const i in this.a) this.a[i].to = 0; }
}

// ---------- A paper sky ----------
function star(r, points = 5, inner = 0.5) { const s = new THREE.Shape(); for (let i = 0; i <= points * 2; i++) { const a = i / (points * 2) * PI * 2 + PI / 2, q = i % 2 ? r * inner : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.014, bevelSegments: 2, curveSegments: 3 }); }
export class PaperSky {
  constructor(L) {
    this.g = new THREE.Group(); this.g.visible = false; L.add(this.g); this.k = this.to = 0; this.t = 0; const gold = paint('#ffd76a', { emissive: '#ffc23a', emissiveIntensity: 0.55, roughness: 0.6 }), pale = paint('#fff4d6', { emissive: '#ffe9b0', emissiveIntensity: 0.6, roughness: 0.7 }), thread = matte('#c9cfda');
    const P = [[-3.9, 2.35, 0.13], [-2.95, 3.35, 0.10], [-1.55, 2.75, 0.09], [-0.65, 3.62, 0.15], [0.45, 2.95, 0.10], [1.25, 3.55, 0.09], [2.05, 2.62, 0.12], [3.62, 3.50, 0.14], [4.35, 2.55, 0.10], [3.25, 2.05, 0.08], [-4.6, 3.45, 0.11], [5.0, 3.25, 0.09]];
    this.s = P.map(([x, y, r], i) => { const g = new THREE.Group(); g.position.set(x, 4.98, 2.95 - (i % 3) * 0.12); this.g.add(g); const h = 4.98 - y; mesh(new THREE.CylinderGeometry(0.005, 0.005, h - r, 5).translate(0, -(h - r) / 2, 0), thread, g, false); const o = mesh(star(r, 5, 0.48), i % 3 === 1 ? pale : gold, g, false); o.position.y = -h; o.rotation.z = i * 0.7; return { g, o, i, h }; });
    { const g = new THREE.Group(), y = 3.10, h = 4.98 - y; g.position.set(2.85, 4.98, 2.86); this.g.add(g); const s = new THREE.Shape(); s.absarc(0, 0, 0.30, PI * 0.28, PI * 1.72, false); s.absarc(0.135, 0, 0.235, PI * 1.62, PI * 0.38, true); mesh(new THREE.CylinderGeometry(0.005, 0.005, h - 0.26, 5).translate(0, -(h - 0.26) / 2, 0), thread, g, false); const o = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.014, bevelSegments: 2, curveSegments: 24 }), pale, g, false); o.position.y = -h; o.rotation.z = -0.35; this.s.push({ g, o, i: 5.5, h, moon: true }); }
  }
  show(on) { this.to = on ? 1 : 0; if (on) this.g.visible = true; }
  step(dt) {
    this.t += dt; this.k += clamp(this.to - this.k, -dt / 1.1, dt / 1.5); if (this.k <= 0 && !this.to) { this.g.visible = false; return; }
    for (const s of this.s) { const d = (s.i * 0.37) % 1 * 0.35, u = clamp((this.k - d) / 0.65, 0, 1), e = this.to ? 1 - Math.exp(-u * 6) * Math.cos(u * 9) : u * u; s.g.position.y = 4.98 + (1 - e) * 3.6; s.g.rotation.z = Math.sin(this.t * 0.9 + s.i * 1.7) * 0.035 + (1 - u) * 0.2; if (!s.moon) s.o.rotation.y = Math.sin(this.t * 0.7 + s.i) * 0.7; }
  }
}

// ---------- The air outside ----------
// Flecks in the plane of the cut, along the engine's way (x) and across it (y). thick: how much of it there is (0 … 1) · wind: how fast it rushes along x · body(x): how far out the machine reaches there
export class Air {
  constructor(fx, { n = phone() ? 220 : 420, x0 = -0.2, x1 = 5, y1 = 1.5, body = () => 0, size = 0.013, deep = 0.35, col = [0.74, 0.88, 1], alpha = 0.75 } = {}) {
    Object.assign(this, { n, x0, x1, y1, body, size, deep, col, alpha }); this.g = fx.add(new Grains(fx, { max: n + 90, stretch: 0.035, px: 1.2, order: 4, shine: 0.4, soft: 0.4 })); this.p = Array.from({ length: n }, () => this.born({}, true)); this.c = Array.from({ length: 90 }, (_, i) => ({ u: Math.random(), s: i % 2 ? 1 : -1, r: Math.random(), v: 0.8 + Math.random() * 0.5 })); this.t = 0; this.creep = 0;
  }
  born(p, first) { p.x = first || this.calm || Math.random() < 0.25 ? mix(this.x0, this.x1, Math.random()) : this.x0 - Math.random() * 0.3; p.y = (Math.random() * 2 - 1) * this.y1; p.z = (Math.random() - 0.75) * this.deep; p.w = Math.random(); p.a = 0; p.r = Math.random() * 6.28; p.vx = p.vy = 0; p.t = first ? Math.random() * 4 : 0; p.life = 2.5 + Math.random() * 3; return p; }
  // B: { D, info, at, turn, s }: the engine it blows round
  step(dt, { D, info, at, turn = 0, s = 1, thick = 1, wind = 0 }) {
    this.t += dt; this.calm = wind < 1; const co = Math.cos(turn), si = Math.sin(turn), out = (x, y, z, vx, vy, r, a, i) => this.g.set(i, at.x + (x * co - y * si) * s, at.y + (x * si + y * co) * s, at.z + z * s, r * s, (vx * co - vy * si) * s, (vx * si + vy * co) * s, 0, ...this.col, a, 0.1); let n = 0; const edge = x => x > info.xs ? D.at(D.out, x) : x > 0 ? radiusAt(Math.min(x, D.xe)) : 0;
    for (const p of this.p) {
      const E = Math.max(edge(p.x), this.body(p.x)), ay = Math.abs(p.y), sg = p.y < 0 ? -1 : 1, near = Math.exp(-Math.max(0, ay - E) / 0.22) * (p.x > info.xs ? 1 : 0), ux = wind + 0.10 * Math.sin(this.t * 0.7 + p.r) + near * 1.7, uy = 0.12 * Math.sin(this.t * 1.1 + p.r * 2) - sg * near * 0.35; p.vx += (ux - p.vx) * Math.min(1, dt * 6); p.vy += (uy - p.vy) * Math.min(1, dt * 6); p.x += p.vx * dt; p.y += p.vy * dt; const F = Math.max(edge(p.x), this.body(p.x)) + 0.03; if (Math.abs(p.y) < F) p.y = sg * mix(Math.abs(p.y), F, Math.min(1, dt * 14 + (wind > 2 ? 1 : 0)));
      p.t += dt; if (p.x > this.x1 || Math.abs(p.y) > this.y1 * 1.15 || p.t > p.life) this.born(p, false); const on = p.w < thick ? 1 : 0; p.a += (on * Math.min(1, (this.x1 - p.x) * 1.5, (p.life - p.t) * 2.5) - p.a) * Math.min(1, dt * 5); if (p.a > 0.02) out(p.x, p.y, p.z, p.vx, p.vy, this.size * (0.7 + 0.6 * p.w), p.a * this.alpha, n++);
    }
    // Where the flame has let go, air creeps in along the wall and is dragged out again.
    this.creep += ((info.off ? 1 : 0) - this.creep) * Math.min(1, dt * 5); if (this.creep > 0.03 && D.xe > info.xs + 0.05) for (const c of this.c) { c.u += dt * c.v * 0.85; if (c.u > 1) c.u -= 1; const L = D.xe - info.xs, inn = c.u < 0.56, k = inn ? c.u / 0.56 : (c.u - 0.56) / 0.44, x = inn ? D.xe + 0.35 * (1 - k) - (L + 0.35 * (1 - k)) * k * 0.98 : info.xs + 0.02 * L + L * 1.15 * k * k, w = radiusAt(clamp(x, 0, D.xe)) - 0.03 - 0.05 * c.r + (x > D.xe ? (x - D.xe) * 0.5 : 0), f = Math.min(w, D.at(D.out, Math.max(x, info.xs)) + 0.02 + 0.05 * c.r), y = inn ? mix(w, mix(w, f, 0.5), k ** 3) : mix(mix(w, f, 0.5), f, Math.min(1, k * 3)); out(x, c.s * y, 0.02 - c.r * 0.1, inn ? -1.5 : 2.2, 0, this.size * 1.25, this.creep * 0.95 * Math.min(1, Math.min(c.u, 1 - c.u) * 9), n++); }
    this.g.count = n; this.g.sync();
  }
  off() { this.g.count = 0; this.g.sync(); }
}

// ---------- Rings that slide into each other ----------
// Half a tube with a thick wall, cut open in front. P: [[x, inner radius, outer radius], …] along x; whole: not cut
export function shell(P, { inside, skin, cut, whole = false, n = 44 }) {
  const g = new THREE.Group(), from = whole ? 0 : PI / 2, turn = whole ? PI * 2 : PI, a = P[0], b = P.at(-1), inn = P.map(p => V2(p[1], p[0])), out = [V2(b[1], b[0]), ...[...P].reverse().map(p => V2(p[2], p[0])), V2(a[1], a[0])]; mesh(new THREE.LatheGeometry(inn, n, from, turn).rotateZ(-PI / 2), inside, g); mesh(new THREE.LatheGeometry(out, n, from, turn).rotateZ(-PI / 2), skin, g);
  if (!whole) for (const s of [1, -1]) { const m = mesh(new THREE.ShapeGeometry(new THREE.Shape([...inn, ...out.slice(1, -1)].map(p => V2(p.y, p.x * s)))), cut, g, false); m.position.z = 0.002; m.receiveShadow = true; } return g;
}
export class Telescope {
  constructor(parent, { n = 6, thick = 0.034, whole = false, skin = '#d8dce0', inside = CREAM } = {}) {
    this.g = new THREE.Group(); parent.add(this.g); const M = { inside: paint(inside, { side: THREE.DoubleSide, roughness: 0.6 }), skin: paint(skin, { side: THREE.DoubleSide, metalness: 0.25, roughness: 0.4 }), cut: matte(RED, { side: THREE.DoubleSide }) }, r0 = radiusAt(SHORT), r1 = radiusAt(WIDE);
    this.r = Array.from({ length: n }, (_, i) => { const a = whereWide(mix(r0, r1, i / n)), b = whereWide(mix(r0, r1, (i + 1) / n)), P = Array.from({ length: 7 }, (_, k) => { const x = mix(a - 0.015, b, k / 6); return [x, radiusAt(x) + 0.004, radiusAt(x) + 0.004 + thick]; }); P.splice(6, 0, [b - 0.052, radiusAt(b - 0.052) + 0.004, radiusAt(b - 0.052) + thick + 0.005], [b - 0.046, radiusAt(b - 0.046) + 0.004, radiusAt(b - 0.046) + thick + 0.024]); P.at(-1)[2] += 0.018; const g = shell(P, { ...M, whole }); this.g.add(g); return { g, b }; });
  }
  set(xe) { for (const r of this.r) r.g.position.x = Math.min(0, xe - r.b); }
}

// ---------- The rockets of the race ----------
// Origin at the throat, nose up. nodes: the parts of engine_liquid for a rocket whose engine bay is open in front; else its bell is a plain one, or slides (tele).
export const STAND = 2.95, NOSE = 5.52;   // how high the throat is over the ground on its stand; how far up from the throat the tip is
export class Ship {
  constructor(L, { col = '#d93a2b', nodes = null, bell = SHORT, tele = false, brain = false } = {}) {
    const g = this.g = new THREE.Group(); L.add(g); const cream = paint(CREAM, { roughness: 0.5 }), c = paint(col, { roughness: 0.32 }), brass = paint(BRASS, { metalness: 0.45, roughness: 0.3 }), steel = paint(STEEL, { metalness: 0.3, roughness: 0.4 }), e = this.engine = new THREE.Group(); e.rotation.z = -PI / 2; g.add(e);
    // The engine bay: a tube one metre wide
    const bay = [[0.02, 0.93, 0.96], [0.05, 0.93, 0.985], [0.10, 0.93, 1.0], [2.56, 0.93, 1.0]]; const b = shell(bay, { inside: matte('#5f6f7c', { side: THREE.DoubleSide }), skin: paint(CREAM, { side: THREE.DoubleSide, roughness: 0.5 }), cut: matte(col, { side: THREE.DoubleSide }), whole: !nodes, n: 56 }); b.rotation.z = PI / 2; g.add(b);
    mesh(lathe([[0, 2.55], [0.985, 2.55], [1.0, 2.565], [1.0, 3.66], [0.985, 3.72], [0, 3.72]], 56), cream, g); mesh(lathe([[0.98, 2.60], [1.02, 2.61], [1.03, 2.64], [1.03, 2.94], [1.02, 2.97], [0.98, 2.98]], 56), c, g);
    const N = [[0.98, 3.70], [1.02, 3.72], [1.02, 3.78]]; for (let i = 0; i <= 16; i++) { const u = i / 16; N.push([Math.max(0.05, 1.0 * Math.cos(u * PI / 2) ** 0.78), 3.81 + 1.60 * Math.sin(u * PI / 2)]); } N.push([0, 5.42]); mesh(lathe(N, 56), c, g); mesh(new THREE.SphereGeometry(0.095, 20, 14), brass, g).position.y = 5.46;
    mesh(new THREE.TorusGeometry(0.29, 0.055, 14, 40), brass, g).position.set(0, 3.34, 0.985); const pane = mesh(new THREE.SphereGeometry(0.275, 28, 14, 0, PI * 2, 0, PI / 2).scale(1, 0.34, 1).rotateX(PI / 2), paint('#7fb8dc', { roughness: 0.12 }), g); pane.position.set(0, 3.34, 0.965);
    // Fins with round corners: left, right and one behind
    const F = new THREE.Shape(); F.moveTo(0, 1.75); F.quadraticCurveTo(0.10, 1.75, 0.18, 1.62); F.lineTo(0.56, 0.62); F.quadraticCurveTo(0.63, 0.48, 0.63, 0.30); F.lineTo(0.63, -0.40); F.quadraticCurveTo(0.63, -0.54, 0.50, -0.46); F.lineTo(0.10, 0.02); F.quadraticCurveTo(0, 0.08, 0, 0.18); const fin = new THREE.ExtrudeGeometry(F, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -0.035); for (const a of nodes ? [0, PI, PI / 2] : [0.18, PI - 0.18, PI / 2]) { const f = mesh(fin, c, g); f.rotation.y = a; f.position.set(Math.cos(a) * 0.985, 0, -Math.sin(a) * 0.985); }
    if (nodes) {
      for (const k of ['chamber', 'injector']) if (nodes[k]) { const n = nodes[k].clone(); n.visible = true; n.position.set(...(nodes[k].userData.home || [0, 0, 0])); e.add(n); } const T = (P, r, m) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(p => V3(...p)), false, 'centripetal'), P.length * 8, r, 12), m, g);
      T([[0, 2.02, -0.05], [0, 2.30, -0.06], [0, 2.60, -0.06]], 0.085, steel); T([[-0.66, 2.60, -0.12], [-0.70, 2.2, -0.12], [-0.74, 1.5, -0.12], [-0.74, 0.4, -0.12], [-0.68, -0.02, -0.12], [-0.42, -0.13, -0.10]], 0.05, paint(COPPER, { metalness: 0.4, roughness: 0.4 })); for (const y of [0.72, 1.62]) for (const s of [1, -1]) { const m = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.50, 14).rotateZ(PI / 2), paint(IRON), g); m.position.set(s * 0.74, y, -0.30); }
    }
    this.xe = bell; if (tele) this.tele = new Telescope(e, { whole: !nodes }); else { const P = Array.from({ length: 16 }, (_, i) => { const x = mix(-0.02, bell, i / 15); return [x, radiusAt(x), radiusAt(x) + 0.035]; }); P.at(-1)[2] += 0.02; e.add(shell(P, { inside: matte('#4a2f26', { side: THREE.DoubleSide }), skin: paint(COPPER, { side: THREE.DoubleSide, metalness: 0.35, roughness: 0.4 }), whole: true })); } this.set(bell);
    if (brain) { this.lamp = new THREE.MeshStandardMaterial({ color: '#ff5a3c', emissive: '#ff5a3c', emissiveIntensity: 1 }); mesh(new THREE.SphereGeometry(0.10, 18, 12), this.lamp, g).position.set(0, 2.79, 1.04); mesh(new THREE.CylinderGeometry(0.022, 0.030, 0.9, 10), steel, g).position.set(0.60, 5.22, 0); mesh(new THREE.SphereGeometry(0.075, 16, 12), this.lamp, g).position.set(0.60, 5.70, 0); const d = mesh(lathe([[0, 0], [0.12, 0.012], [0.24, 0.06], [0.30, 0.11], [0.285, 0.12], [0.23, 0.08], [0.11, 0.035], [0, 0.025]], 28), paint('#e9edf0', { side: THREE.DoubleSide }), g); d.position.set(-0.52, 4.85, 0.35); d.rotation.set(0.5, 0, 0.7); }
    this.shakes = 0; this.t = Math.random() * 9;
  }
  set(xe) { this.xe = xe; this.tele?.set(xe); }
  // Where it is; shake: it flutters, blink: the computer is at work, lean: turned in the picture's plane
  put(x, y, z, dt = 0, shake = 0, blink = 0, lean = 0) { this.t += dt; this.shakes += (shake - this.shakes) * Math.min(1, dt * 8); const t = this.t, q = this.shakes; this.g.position.set(x + Math.sin(t * 43) * 0.045 * q, y, z); this.g.rotation.z = lean + (Math.sin(t * 29) * 0.022 + Math.sin(t * 11) * 0.03) * q; if (this.lamp) this.lamp.emissiveIntensity = 0.25 + 1.6 * blink; }
}
// The stand it starts from: a ring on four legs over a slab of concrete. Origin on the ground.
export function stand(L, x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z); L.add(g); const iron = paint('#7f9ea6', { roughness: 0.5 }), dark = paint('#3a3d44'); mesh(lathe([[0, 0.05], [2.18, 0.05], [2.25, 0.02], [2.28, -0.08], [0, -0.08]], 60), matte('#b9b4a8'), g); { const m = mesh(new THREE.RingGeometry(1.62, 1.80, 60).rotateX(-PI / 2), matte('#e8483a'), g, false); m.position.y = 0.058; m.receiveShadow = true; }
  const h = STAND - 0.06; mesh(new THREE.TorusGeometry(1.10, 0.07, 14, 60).rotateX(PI / 2), iron, g).position.y = h; for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, c = Math.cos(a) * 1.12, s = Math.sin(a) * 1.12; mesh(new THREE.CylinderGeometry(0.065, 0.085, h, 16).translate(0, h / 2, 0), iron, g).position.set(c, 0, s); mesh(new THREE.CylinderGeometry(0.17, 0.20, 0.12, 20), dark, g).position.set(c, 0.10, s); } return g;
}

// ---------- The flame of a rival ----------
export class Plume {
  constructor(L, { bell = SHORT, max = phone() ? 420 : 760, after = 4.6 } = {}) {
    this.xe = bell; this.after = after; this.at = V3(0, 0, 0); this.D = this.duct(bell); const S = this.S = new Stream(L.fx, this.D, { cover: 1, at: this.at, scale: 1, max, pace: 15, size: 0.03, blot: 0.2, fire: 0.26, order: 2 }); S.turn = -PI / 2; S.taper = true; L.fx.remove(S.body); this.flap = new Flutter(S); S.map = (M, x) => this.flap.sway(M, x); rocketFlow(this.D, { pc: PC, pa: 1 }); S.tune(); S.source({ kind: HOT, share: 1, T: 8, place: () => [-0.2, Math.random(), S.turnTo()] }); this.k = 0;
  }
  duct(xe) { return new Duct([[-0.22, 0, radiusAt(-0.22)], ...contour(xe).filter(p => p[0] > -0.2)], { after: this.after, n: 130 }); }
  step(dt, { xe = this.xe, pa = 1, power = 1 }) { if (Math.abs(xe - this.xe) > 0.02) { this.xe = xe; this.D = this.S.D = this.duct(xe); } const i = this.info = rocketFlow(this.D, { pc: PC, pa, sep: SEP }); spread(this.D, i, pa); this.flap.step(dt, i.off && power > 0.5, i.xs); this.S.step(dt, power > 0.05 ? power : 0); }
  show(on) { this.S.g.mesh.visible = on; this.S.blaze.mesh.visible = on; if (!on) { this.S.g.count = 0; this.S.g.sync(); } }
}

// ---------- The two lines the flame should stay between ----------
export class Rails {
  constructor(fx, { n = 9, gap = 0.44 } = {}) { this.n = n; this.gap = gap; this.g = fx.add(new Grains(fx, { max: n * 4, stretch: 1, px: 1.6, order: 6, shine: 0, soft: 0.3 })); this.k = 0; this.c = new THREE.Color('#ffffff'); this.want = new THREE.Color(); this.t = 0; }
  // at: the throat, xe: the bell's end, turn: as the stream; show: 0 … 1; fit: how the flame fits (0: straight). Green: right, white: the bell is too short, red: too long. A dark edge keeps them clear before the sky and the flame alike.
  step(dt, { at, xe, turn = 0, show = 1, fit = 0, s = 1 }) {
    this.t += dt; this.k += (show - this.k) * Math.min(1, dt * 5); this.want.set(fit < -0.30 ? '#ff6a3a' : fit < 0.30 ? '#7dff6a' : '#fff6da'); this.c.lerp(this.want, Math.min(1, dt * 10)); const co = Math.cos(turn), si = Math.sin(turn), R = radiusAt(xe) + 0.06; let n = 0;
    if (this.k > 0.02) for (const e of [1, -1]) for (let i = 0; i < this.n; i++) { const x = xe + 0.22 + i * this.gap, y = e * R, a = this.k * (1 - (i / this.n) ** 2 * 0.7); for (const dark of [1, 0]) this.g.set(n++, at.x + (x * co - y * si) * s, at.y + (x * si + y * co) * s, at.z + 0.10 + (dark ? 0 : 0.01), (dark ? 0.062 : 0.034) * s, 0.26 * co * s, 0.26 * si * s, 0, dark ? 0.10 : this.c.r, dark ? 0.14 : this.c.g, dark ? 0.24 : this.c.b, dark ? a * 0.75 : a, 0.3); } this.g.count = n; this.g.sync();
  }
}

// ---------- The finish ----------
// Two little satellites that hold a chequered ribbon between them. userData.tear(t, x): the ribbon, t seconds after something went through it at x (t = 0: whole)
export function gate(L, w = 9) {
  const g = new THREE.Group(); L.add(g); const gold = paint('#e9b949', { metalness: 0.4, roughness: 0.35 }), blue = paint('#2f5fae', { roughness: 0.25 }), steel = paint(STEEL, { metalness: 0.3 }), white = matte('#fffaf0', { side: THREE.DoubleSide }), dark = matte('#23262d', { side: THREE.DoubleSide });
  for (const s of [1, -1]) { const q = new THREE.Group(); q.position.x = s * w / 2; g.add(q); mesh(new THREE.BoxGeometry(0.55, 0.62, 0.55, 1, 1, 1), gold, q); mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.10, 24), steel, q).position.y = 0.35; for (const u of [1, -1]) { mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 10), steel, q).position.y = u * 0.45; mesh(new THREE.BoxGeometry(0.62, 1.25, 0.05), blue, q).position.y = u * 1.20; for (const y of [0.78, 1.20, 1.62]) mesh(new THREE.BoxGeometry(0.66, 0.035, 0.065), steel, q).position.y = u * y; } const d = mesh(lathe([[0, 0], [0.12, 0.02], [0.25, 0.09], [0.24, 0.105], [0.11, 0.04], [0, 0.03]], 24), paint('#e9edf0', { side: THREE.DoubleSide }), q); d.position.set(s * 0.30, 0, 0.1); d.rotation.z = -s * PI / 2; }
  const n = 20, W = (w - 0.55) / n, h = 0.30, box = new THREE.BoxGeometry(W, h, 0.03), M = new THREE.Matrix4(), A = new THREE.InstancedMesh(box, white, n * 2 / 2), B = new THREE.InstancedMesh(box, dark, n * 2 / 2); let a = 0, b = 0; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { M.makeTranslation(-w / 2 + 0.275 + (i + 0.5) * W, (j - 0.5) * h, 0); if ((i + j) % 2) A.setMatrixAt(a++, M); else B.setMatrixAt(b++, M); } A.frustumCulled = B.frustumCulled = false; g.add(A, B); 
  const all = [A, B].flatMap(I => Array.from({ length: n }, (_, i) => { I.getMatrixAt(i, M); return { I, i, p: V3(0, 0, 0).setFromMatrixPosition(M), v: V3((Math.random() - 0.5) * 2.2, 0.1 + Math.random() * 0.9, (Math.random() - 0.3) * 1.6), a: V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 1 + Math.random() * 4 }; })); const Q = new THREE.Quaternion(), O = V3(1, 1, 1), at = V3(0, 0, 0);
  g.userData.tear = (t, x = 0) => { for (const o of all) { const d = o.p.x - x, near = 1.6 * Math.exp(-Math.abs(d) * 0.5); at.copy(o.p).addScaledVector(o.v, t * near); at.x += Math.sign(d || 1) * t * near * 0.7; o.I.setMatrixAt(o.i, M.compose(at, Q.setFromAxisAngle(o.a, o.w * t * near), O)); } A.instanceMatrix.needsUpdate = B.instanceMatrix.needsUpdate = true; }; return g;
}
