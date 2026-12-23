// The launch range on the grass: a little rocket with an egg in a basket on its nose, a cage of lamps under balloons that the egg has to turn round in, and a pole
// with flags that remember how high every flight went. How it flies is worked out in solidFlight.js; here it is only drawn.
import * as THREE from 'three';
import { GRAINS, R as RCM } from '../sim/solidMotor.js';
import { Duct, rocketFlow } from '../sim/duct.js';
import { Stream, HOT } from './stream.js';
import { Confetti, Lamps, balloon, pole } from './fair.js';
import { lathe, matte, mesh, paint } from './things.js';
import { groundAt } from './place.js';
import { WHITE } from './solidAir.js';
import { BoreBlock, fuelMaterial } from './solidFuel.js';
import { Flight, MOST, RAW, ROOM, SEG, TESTS, reach } from './solidFlight.js';
import { V3, PI, clamp, mix, soft, rbox, cyl, BRASS, STEEL, IRON, RED, CREAM } from './solidProps.js';

const TAU = PI * 2, rnd = (a = 1) => Math.random() * a, off = a => (Math.random() * 2 - 1) * a, ease = k => k * k * (3 - 2 * k), back = k => { const u = k - 1; return 1 + 2.4 * u * u * u + 1.4 * u * u; };
export const K = 0.8;                               // metres in the picture for one metre of the flight model
const AZ = -30, R = 0.25, BODY = 2.436, TIP = 3.15, TABLE = 0.42, SLOT = 0.32, FOOT = 0.32, MID = 1.75;
export const EGG = TABLE + TIP + 0.26;       // how high the egg's middle is on the pad
export const COLOR = { tube: '#3f8fd6', star: '#f3b52e', none: '#e8604a' };
const CAGE = 1.18, HALF = ROOM * K, POLE = 2.75;

// ---------- Eggs ----------
// Boiled ones are painted, as at Easter; the raw one is plain.
function egg(kind) {
  const n = 44, m = 40, g = new THREE.SphereGeometry(1, n, m), p = g.attributes.position, c = new Float32Array(p.count * 3), C = k => new THREE.Color(k), P = { red: ['#d8402f', '#fff1d6', '#f3b93a'], blue: ['#3b87d0', '#fff1d6', '#f0705a'], raw: ['#f3dfc6', '#d8b48c', '#f3dfc6'] }[kind].map(C);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = 0.185 * (1 - 0.15 * y); p.setXYZ(i, x * r, y * 0.245, z * r); let k = 0; if (kind === 'raw') k = Math.sin(a * 7 + y * 19) * Math.sin(a * 5 - y * 23 + 1) > 0.88 ? 1 : 0; else { const zig = 0.10 * (Math.abs(((a / TAU * 9) % 1 + 1) % 1 - 0.5) * 4 - 1); if (Math.abs(y - zig) < 0.10) k = 1; else if (Math.abs(Math.abs(y) - 0.50) < 0.075) k = 2; else if (Math.abs(y) > 0.80) k = 1; } P[k].toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

// ---------- The little rocket ----------
class Rocket {
  constructor(F, kind) {
    this.F = F; this.kind = kind; const N = F.nodes, g = this.g = new THREE.Group(), tilt = this.tilt = new THREE.Group(), b = this.b = new THREE.Group(); tilt.position.y = MID; b.position.y = -MID; g.add(tilt); tilt.add(b); F.g.add(g); const cream = paint(CREAM), red = paint(RED, { roughness: 0.32 }), dark = matte('#2b2e34', { side: THREE.DoubleSide }), cut = matte('#d5402e'), black = paint('#33363c', { roughness: 0.55 }), W = new THREE.Group(); b.add(W); W.scale.set(R / 0.1, BODY / 1.16, R / 0.1);
    if (N.little) { for (const n of ['nose', 'fins']) { const o = N[n].clone(); o.visible = true; W.add(o); } } else { mesh(lathe([[0.10, 0], [0.098, 0.08], [0.085, 0.18], [0.055, 0.28], [0.02, 0.335], [0, 0.34]], 40), red, W).position.y = 1.16; for (let i = 0; i < 3; i++) { const f = rbox(0.13, 0.30, 0.02, 0.008, red, W, 0, 0, 0), a = -PI / 2 + i * TAU / 3; f.position.set(Math.cos(a) * 0.16, 0.20, -Math.sin(a) * 0.16); f.rotation.y = a; } }
    const top = FOOT + SLOT * MOST + 0.02; mesh(lathe([[R - 0.02, 0.10], [R, 0.10], [R, FOOT - 0.01], [R - 0.02, FOOT - 0.01], [R - 0.02, 0.10]], 44), cream, b); mesh(lathe([[R - 0.025, top], [R, top], [R, BODY], [R - 0.03, BODY]], 44), cream, b); mesh(lathe([[R + 0.002, top + 0.12], [R + 0.004, top + 0.13], [R + 0.004, top + 0.23], [R + 0.002, top + 0.24]], 44), red, b);
    const shell = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 30, PI / 2, PI); mesh(shell([[R, FOOT - 0.012], [R, top + 0.002]]), cream, b).material.side = THREE.DoubleSide; mesh(shell([[R - 0.024, FOOT - 0.012], [R - 0.024, top + 0.002]]), dark, b); for (const s of [1, -1]) rbox(0.034, top - FOOT + 0.02, 0.02, 0.006, cut, b, s * (R - 0.012), (top + FOOT) / 2, 0.0); for (const y of [FOOT - 0.012, top + 0.004]) { const h = mesh(new THREE.CircleGeometry(R - 0.01, 30).rotateX(y < 1 ? -PI / 2 : PI / 2), dark, b); h.position.y = y; }
    mesh(lathe([[0.06, FOOT], [0.105, FOOT - 0.02], [0.085, FOOT - 0.09], [0.10, 0.16], [0.135, 0.06], [0.150, 0.0], [0.135, 0.0], [0.115, 0.07], [0.085, 0.15], [0.07, FOOT - 0.09], [0.075, FOOT - 0.03]], 36), black, b);
    this.blocks = Array.from({ length: MOST }, (_, i) => { const k = new BoreBlock(b, F.fuel, { len: SLOT - 0.012, R: R - 0.028, seg: 6, round: 14 }); k.mesh.rotation.z = PI / 2; k.y = FOOT + 0.004 + i * SLOT; k.mesh.position.set(0, k.y, 0); k.mesh.visible = false; k.in = 0; return k; });
    const e = this.e = new THREE.Group(); e.position.y = TIP - 0.10; b.add(e); mesh(lathe([[0, 0.0], [0.055, 0.0], [0.050, 0.05], [0.075, 0.085], [0.150, 0.135], [0.188, 0.21], [0.196, 0.285], [0.186, 0.292], [0.172, 0.22], [0.135, 0.155], [0, 0.10]], 40), paint('#e9b03c', { metalness: 0.35, roughness: 0.3 }), e); mesh(new THREE.TorusGeometry(0.192, 0.014, 10, 40).rotateX(PI / 2), cream, e).position.y = 0.285;
    this.shell = egg(kind); this.shell.castShadow = true; this.shell.position.y = 0.36; e.add(this.shell); this.core = null; this.n = 0; this.chute = null; this.open = 0; this.y = TABLE; this.x = 0; this.z = 0; this.vy = 0; this.a = 0; this.va = 0; this.mode = 'pad'; this.hot = 0; this.t = 0; this.pop = 0; g.position.set(0, TABLE, 0);
  }
  // The blocks go in one after another
  load(core, n) { if (core === this.core && n === this.n) return; const same = core === this.core; this.core = core; this.n = n; this.blocks.forEach((k, i) => { if (i >= n) { k.mesh.visible = false; k.in = 0; } else { if (!same || !k.in) { k.in = -0.05 * (same ? i - this.blocks.filter(q => q.in > 0).length : i); k.mesh.visible = false; } } }); this.paint(0, 0); }
  // How the fuel looks after burning b deep
  paint(b, hot) {
    const G = GRAINS[this.core], n = this.n; if (!n) return; if (G) { let r = 0; for (let i = 0; i < 20; i++) r += G.front(i / 20 * TAU, b) / 20; r = r / RCM * (R - 0.028); const gone = r > R - 0.034; this.blocks.forEach((k, i) => { if (i < n) k.set(() => [gone ? 9 : r, hot]); }); } else { const top = b / (n * SEG) * n * SLOT; this.blocks.forEach((k, i) => { if (i < n) k.set(x => { const y = i * SLOT + x; return y < top - 0.001 ? [9, 0] : [0.0001, hot * (1 - soft(0, 0.05, y - top))]; }); }); }
    this.blocks.forEach((k, i) => { if (i < n && k.in < 0) k.mesh.visible = false; });
  }
  get eggY() { return this.y + TIP + 0.26; }
  // The raw egg gives up
  splat() {
    if (this.broken) return; this.broken = true; this.shell.visible = false; const e = this.e, yolk = paint('#ffc21f', { roughness: 0.18, emissive: '#ff9d00', emissiveIntensity: 0.12 }), white = paint('#fdf8ec', { roughness: 0.16 }), sh = matte('#f3dfc6', { side: THREE.DoubleSide }); this.goo = []; const y = mesh(new THREE.SphereGeometry(0.115, 24, 16), yolk, e); y.position.set(0.01, 0.30, 0.07); y.scale.set(1, 0.72, 1); this.yolk = y; const w = mesh(new THREE.SphereGeometry(0.17, 24, 14), white, e); w.scale.set(1.12, 0.36, 1.12); w.position.y = 0.26;
    for (let i = 0; i < 7; i++) { const a = (i + 0.5) / 7 * PI * 1.3 - 0.45, d = mesh(new THREE.CapsuleGeometry(0.030 + 0.012 * (i % 3), 0.10, 6, 12), i % 3 === 1 ? yolk : white, e); this.goo.push({ d, a, v: 0.25 + rnd(0.35), l: 0, max: 0.12 + rnd(0.62) }); } const F = this.F, p = F.out(V3(this.x, this.eggY + 0.05, this.z)); for (let i = 0; i < 26; i++) F.m.bit(p.x, p.y, p.z, off(2.6), 1.5 + rnd(3), off(2.2), { c: i % 3 ? [0.98, 0.94, 0.86] : [1, 0.78, 0.16], glow: 0.05, r: i % 3 ? 0.030 : 0.024, life: 1.5, g: 9.8, drag: 0.5 });
    for (const s of [1, -1]) { const h = mesh(new THREE.SphereGeometry(0.18, 18, 8, 0, TAU, 0, PI * 0.42), sh, e); h.position.set(s * 0.12, 0.40, 0.02); h.rotation.set(0.3, 0, s * 2.2); this.goo.push({ half: h, v: V3(s * 0.8, 1.6, 0.4), w: s * 5 }); }
  }
  update(dt) {
    this.t += dt; for (const k of this.blocks) if (k.mesh && this.blocks.indexOf(k) < this.n && k.in < 1) { const was = k.in; k.in = Math.min(1, k.in + dt * 6 / Math.max(0.2, this.F.L.timeScale)); if (was <= 0 && k.in > 0) { this.F.L.play('click', 0.35, 1.25 + 0.08 * this.blocks.indexOf(k)); this.paint(0, 0); k.mesh.visible = true; } k.mesh.position.z = 0.55 * (1 - ease(clamp(k.in, 0, 1))); }
    if (this.goo) for (const q of this.goo) { if (q.half) { q.v.y -= 9.8 * dt; q.half.position.addScaledVector(q.v, dt); q.half.rotation.z += q.w * dt; if (q.half.position.y < -6) q.half.visible = false; } else { q.l = Math.min(q.max, q.l + q.v * dt); const y = 0.27 - q.l, r = q.l < 0.10 ? 0.198 : q.l < 0.24 ? 0.198 - (q.l - 0.10) * 0.85 : Math.min(R + 0.01, 0.075 + 0.40 * (q.l - 0.24)); q.d.position.set(Math.sin(q.a) * r, y, Math.cos(q.a) * r); q.d.scale.y = 1 + q.l * 1.6; } }
    if (this.mode === 'fall') { this.fall += dt; const T = this.fall; if (T < 0.55) { this.vy -= 9.81 * K * dt * 0.8; this.va += (this.side * 3.4 - this.va) * Math.min(1, dt * 5); this.a += this.va * dt; } else { if (!this.chute) this.deploy(); this.open = Math.min(1, this.open + dt * 2.6); const s = 0.12 + 0.88 * back(clamp(this.open, 0, 1)); this.chute.scale.set(3.1 * s, 3.1 * Math.max(0.35, s), 3.1 * s); this.vy += (-1.7 - this.vy) * Math.min(1, dt * 5 * this.open); this.va += (-this.a * 14 - this.va * 2.3) * dt; this.a += this.va * dt; const f = soft(0.5, 1.6, T); this.x += (this.to.x - this.x) * Math.min(1, dt * 0.95 * f); this.z += (this.to.z - this.z) * Math.min(1, dt * 0.9 * f); this.a += 0.10 * Math.sin(T * 1.7) * dt; }
      this.y += this.vy * dt; const floor = this.F.floor(this.x, this.z) - 0.02; if (this.y < floor) { this.y = floor; this.mode = 'landed'; this.fall = 0; this.vy = 0; this.F.L.play('touchdown', 0.22, 1.5); } }
    else if (this.mode === 'landed') { this.fall += dt; this.a *= Math.exp(-dt * 6); if (this.chute) { const k = clamp(this.fall / 1.1, 0, 1); this.chute.rotation.z = this.side * 1.45 * ease(k); this.chute.scale.set(3.1 * (1 - 0.15 * k), 3.1 * (1 - 0.45 * k), 3.1 * (1 - 0.45 * k)); if (k >= 1 && !this.flat) { this.flat = true; } } }
    this.g.position.set(this.x, this.y, this.z); this.tilt.rotation.z = this.a; if (this.pop < 1) { this.pop = Math.min(1, this.pop + dt * 3.4); this.g.scale.setScalar(Math.max(0.01, back(this.pop))); }
  }
  // Over the top: it tips over, and the parachute comes out
  tip(side, to) { this.mode = 'fall'; this.fall = 0; this.side = side; this.to = to; this.vy = 0; }
  deploy() { const N = this.F.nodes; let c; if (N.chute) { c = N.chute.clone(); c.visible = true; } else { c = new THREE.Group(); const a = paint('#f08a2e', { side: THREE.DoubleSide }), w = paint('#fff6e6', { side: THREE.DoubleSide }); for (let i = 0; i < 10; i++) mesh(new THREE.SphereGeometry(0.47, 5, 10, i / 10 * TAU, TAU / 10, 0, PI * 0.5), i % 2 ? a : w, c).position.y = 0.52; for (let i = 0; i < 10; i++) { const q = i / 10 * TAU, l = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.70, 4), matte('#e9e2d2'), c); l.position.set(Math.cos(q) * 0.235, 0.26, Math.sin(q) * 0.235); l.rotation.set(Math.sin(q) * 0.735, 0, -Math.cos(q) * 0.735); } } c.position.set(0, BODY, -0.02); this.b.add(c); this.chute = c; this.open = 0; this.F.L.play('chute', 0.5, 1.05); }
  remove() { this.g.removeFromParent(); }
}

// ---------- The cage of lamps ----------
class Cage {
  constructor(F) {
    const g = this.g = new THREE.Group(); F.g.add(g); this.F = F; const P = Array.from({ length: 28 }, (_, i) => { const a = i / 28 * TAU; return V3(Math.cos(a) * CAGE, 0, Math.sin(a) * CAGE); }); this.low = new Lamps(P, { every: 0.46, wire: 0.030, bulb: 0.075 }); this.high = new Lamps(P, { every: 0.46, wire: 0.030, bulb: 0.075 }); this.low.g.position.y = -HALF; this.high.g.position.y = HALF; g.add(this.low.g, this.high.g); const rope = matte('#fff1cf');
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; cyl(0.011, 0.011, HALF * 2, rope, g, Math.cos(a) * CAGE, 0, Math.sin(a) * CAGE, 6); } this.balls = ['#e8483a', '#f3c13a', '#3f8fd6'].map((c, i) => { const b = balloon(c, { r: 0.44, up: 1.25 }), a = i / 3 * TAU + 0.55; b.position.set(Math.cos(a) * CAGE, HALF, Math.sin(a) * CAGE); g.add(b); return b; });
    this.t = rnd(9); this.home = V3(0, 0, 0); this.p = V3(0, 0, 0); this.d = 0; this.v = 0; this.light('next', 'next');
  }
  light(a, b) { if (a) this.low.light(a); if (b) this.high.light(b); }
  nudge(v) { this.v += v; }
  update(dt) { this.t += dt; const q = 1 - Math.exp(-dt * (this.pace || 2.4)); this.p.lerp(this.home, q); this.v += (-this.d * 34 - this.v * 3.2) * dt; this.d += this.v * dt; this.g.position.set(this.p.x + Math.sin(this.t * 0.7) * 0.03, this.p.y + Math.sin(this.t * 0.9) * 0.03 + this.d * 0.14, this.p.z); this.g.rotation.y = Math.sin(this.t * 0.3) * 0.10; this.balls.forEach((b, i) => { b.rotation.z = Math.sin(this.t * 0.8 + i * 2) * 0.09 - this.d * 0.2; b.rotation.x = Math.cos(this.t * 0.6 + i) * 0.07; }); this.low.update(dt); this.high.update(dt); }
}

export const ICON = { tube: '<circle cx="8" cy="8" r="6.6" fill="#aab0ba"/><circle cx="8" cy="8" r="2.7" fill="#23262b"/>', star: '<circle cx="8" cy="8" r="6.6" fill="#aab0ba"/><path d="M8 2.6l1.3 3.7 3.9.1-3.1 2.4 1.1 3.8L8 10.4l-3.2 2.2 1.1-3.8-3.1-2.4 3.9-.1z" fill="#23262b"/>', none: '<circle cx="8" cy="8" r="6.6" fill="#aab0ba"/>' };
export const icon = (core, px = 15) => `<svg viewBox="0 0 16 16" width="${px}" height="${px}" style="vertical-align:-2px;margin-right:3px">${ICON[core]}</svg>`;

const FLOWN = [];   // the flights of this visit: their flags still hang there when the lesson is played again

export class Range {
  // motes: the lesson's smoke and sparks · rings: how much higher than on the pad the egg has to turn round, for each of the three
  constructor(L, motes, { rings, at = [8.5, 17], phone = false } = {}) {
    this.L = L; this.m = motes; this.rings = rings; this.phone = phone; const y = this.y0 = groundAt(at[0], at[1]), g = this.g = new THREE.Group(); g.position.set(at[0], y, at[1]); g.rotation.y = AZ * PI / 180; L.add(g); g.updateMatrix(); this.inv = g.matrix.clone().invert(); const M = L.models.motor_solid; this.nodes = M ? M.nodes : {}; this.fuel = fuelMaterial({ cell: 0.046 }); this.t = 0; this.used = 0; this.i = -1; this.old = []; this.flags = []; this.cages = []; this.busy = false; this.mode = 'choose'; this.load1 = 0; this.burn = -1; this.high = Math.max(...rings);
    // The pad, its table, the rail the rocket slides up
    const stone = matte('#d9cdb4'), iron = paint(IRON, { roughness: 0.5 }), steel = paint('#aab2ba', { metalness: 0.5, roughness: 0.35 }), red = paint(RED); mesh(lathe([[0, 0.13], [1.42, 0.13], [1.50, 0.10], [1.52, 0.02], [1.52, -0.25]], 56), stone, g); mesh(lathe([[0.92, 0.132], [0.92, 0.142], [1.12, 0.142], [1.12, 0.132]], 56), paint('#e8b23f'), g); const d = mesh(lathe([[0, 0.30], [0.05, 0.285], [0.16, 0.20], [0.34, 0.145], [0.50, 0.13]], 36), steel, g); d.position.y = 0;
    const tt = mesh(new THREE.TorusGeometry(0.40, 0.045, 10, 40), iron, g); tt.rotation.x = PI / 2; tt.position.y = TABLE - 0.045; for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU, l = cyl(0.035, 0.045, 0.30, iron, g, Math.cos(a) * 0.44, 0.24, Math.sin(a) * 0.44, 10); l.rotation.set(Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22); }
    for (const x of [-0.11, 0.11]) cyl(0.028, 0.028, 3.1, steel, g, x, 1.65, -0.46, 10); for (let i = 0; i < 9; i++) cyl(0.014, 0.014, 0.24, steel, g, 0, 0.36 + i * 0.33, -0.46, 8).rotation.z = PI / 2; mesh(new THREE.SphereGeometry(0.075, 16, 12), red, g).position.set(0, 3.24, -0.46); rbox(0.44, 0.12, 0.40, 0.04, iron, g, 0, 0.18, -0.50);
    // The red box with its cable
    const bx = V3(-2.05, 0, 0.95), box = new THREE.Group(); box.position.copy(bx); box.rotation.y = 0.4; g.add(box); box.position.y = this.floor(bx.x, bx.z); rbox(0.62, 0.46, 0.46, 0.05, paint('#e23c2c', { roughness: 0.36 }), box, 0, 0.24, 0); rbox(0.66, 0.07, 0.50, 0.025, iron, box, 0, 0.47, 0); this.plunger = new THREE.Group(); box.add(this.plunger); cyl(0.026, 0.026, 0.36, steel, this.plunger, 0, 0.62, 0, 12); const bar = cyl(0.036, 0.036, 0.36, paint('#2f3238'), this.plunger, 0, 0.81, 0, 14); bar.rotation.z = PI / 2; this.cable = new THREE.CatmullRomCurve3([[-1.75, 0.10, 0.82], [-1.35, 0.03, 1.05], [-0.95, 0.16, 0.62], [-0.55, 0.15, 0.36], [-0.16, 0.30, 0.10], [0, TABLE + 0.05, 0.02]].map(p => V3(...p))); mesh(new THREE.TubeGeometry(this.cable, 60, 0.020, 7), paint('#d93a2b'), g);
    // The pole with its flags; a green sleeve at the height of the cage, a gold ring that rises with the egg
    this.top = EGG + this.high * K + HALF; const h = Math.ceil(this.top + 1.6), p = pole(h, { x: 0, z: 0 }); p.position.set(POLE, this.floor(POLE, 0), 0); g.add(p); this.sleeve = new THREE.Group(); g.add(this.sleeve); this.sleeve.position.set(POLE, EGG, 0); const green = paint('#63c257', { roughness: 0.4, emissive: '#63c257', emissiveIntensity: 0.25 }); mesh(new THREE.CylinderGeometry(0.14, 0.14, HALF * 2, 24), green, this.sleeve); for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.145, 0.035, 10, 30), paint('#ffffff'), this.sleeve).position.y = s * HALF; for (const o of this.sleeve.children.slice(1)) o.rotation.x = PI / 2;
    this.rider = new THREE.Group(); g.add(this.rider); const gold = paint('#f6c338', { metalness: 0.3, roughness: 0.25, emissive: '#f6b012', emissiveIntensity: 0.3 }), rt = mesh(new THREE.TorusGeometry(0.20, 0.055, 12, 34), gold, this.rider); rt.rotation.x = PI / 2; this.rider.position.set(POLE, EGG, 0); this.riderY = EGG; this.sleeveY = EGG;
    // The gas of the little motor
    const D = this.D = new Duct([[-0.45, 0, 0.24], [-0.26, 0, 0.23], [-0.14, 0, 0.20], [0, 0, 0.15], [0.16, 0, 0.23], [0.30, 0, 0.30]], { n: 200, after: 5.8 }), S = this.S = new Stream(L.fx, D, { at: this.gas = this.out(V3(0, TABLE, 0)), scale: 0.55, max: phone ? 1100 : 1900, size: 0.016, pace: 9, bend: 0.55, hot: [2.0, 5.0], blot: 0.10, fire: 0.13, order: 1 }); S.turn = -PI / 2; rocketFlow(D, { pc: 26, pa: 1 }); S.tune(); S.source({ kind: HOT, T: 9, place: () => [-0.43 + rnd(0.15), Math.random()] }); D.still(); this.flow = 0; this.conf = new Confetti(L.fx, phone ? 160 : 260); L.fx.add(this.conf.g);
    for (const f of [...TESTS, ...FLOWN]) this.flag(f.core, f.n, EGG + reach(f.core, f.n).top * K, true);
  }
  // From the range's own frame (x: right in the picture, z: toward you) to the garage's, and the ground's height there
  out(p) { return p.applyMatrix4(this.g.matrix); }
  floor(x, z) { const p = this.out(V3(x, 0, z)); return groundAt(p.x, p.z) - this.y0; }
  // The part of the picture from x0 to x1 and y0 to y1 as a view for the camera
  box(x0, x1, y0, y1, o = {}) { return { at: this.out(V3((x0 + x1) / 2, (y0 + y1) / 2, 0)).toArray(), w: x1 - x0, h: y1 - y0, az: AZ, el: 4, fov: 32, ...o }; }
  get choose() { const low = innerHeight < 480, top = (this.cage ? this.cage.home.y : EGG) + HALF + (low ? 0.9 : 2.2); return this.box(-2.2, 4.5, -0.25, Math.max(top, EGG + 5.6)); }
  get close() { return this.box(-1.3, 1.3, EGG - 1.35, EGG + 0.95, { el: 6 }); }
  get pad() { return this.box(-2.4, 2.4, -0.2, 5.4, { el: 3 }); }
  // A flag on the pole at the height a rocket got to
  flag(core, n, y, test = false) {
    let f = this.flags.find(q => q.core === core && q.n === n); if (f) { f.k = 0; return f; } if (!test && !FLOWN.some(q => q.core === core && q.n === n)) { FLOWN.push({ core, n }); if (FLOWN.length > 5) FLOWN.shift(); } f = { core, n, y, k: 0 }; const g = f.g = new THREE.Group(); this.g.add(g); const s = f.s = this.flags.some(q => Math.abs(q.y - y) < 0.46 && q.s > 0) ? -1 : 1, W = 0.92, H = 0.56, geo = new THREE.PlaneGeometry(W, H, 14, 5); geo.translate(s * (W / 2 + 0.10), 0, 0); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const q = Math.abs(p.getX(i)) - 0.1; p.setY(i, p.getY(i) * (1 - 0.30 * q / W) - 0.05 * q); } f.geo = geo; f.base = p.array.slice(); const m = matte(COLOR[core], { side: THREE.DoubleSide }); m.userData.matt = true; mesh(geo, m, g); const t = mesh(new THREE.TorusGeometry(0.13, 0.035, 8, 24), paint(COLOR[core]), g); t.rotation.x = PI / 2; g.position.set(POLE, 0, 0); this.flags.push(f); this.sortFlags(); return f;
  }
  sortFlags() { for (const f of this.flags) f.g.position.y = f.y; }
  // Signs that would lie on each other: every other one moves further out
  lanes() { const a = this.L.G.screen(this.out(V3(POLE, 2, 0))), b = this.L.G.screen(this.out(V3(POLE, 3, 0))); this.ppm = Math.max(5, Math.abs(a.y - b.y)); let last = null; for (const f of [...this.flags].sort((a, b) => a.y - b.y)) { if (f.s < 0) { f.lane = 0; continue; } f.lane = innerWidth > innerHeight && last && (f.y - last.y) * this.ppm < 23 && !last.lane ? 1 : 0; last = f; } }
  tags(on) { this.flags.forEach((f, i) => { const id = 'flag' + i; if (on) this.L.tag(id, `${icon(f.core)}×${f.n}`, () => this.out(V3(POLE + f.s * (1.04 + (f.lane ? 56 / (this.ppm || 30) : 0)), f.y, 0)), { side: f.s > 0 ? 'r' : 'l' }); else this.L.untag(id); }); }
  // Ring i comes floating in
  ring(i) { if (this.i === i) return; this.i = i; const c = this.cage = new Cage(this); this.cages.push(c); c.home.set(0, EGG + this.rings[i] * K, 0); c.p.set(-7, c.home.y + 3.5, -4); c.pace = 2.6; this.raw = i === 2; }
  // A fresh rocket on the pad
  fresh() { if (this.r && this.r.mode === 'pad' && !this.old.includes(this.r)) return; this.r = new Rocket(this, ['red', 'blue', 'raw'][this.i]); this.r.load(this.core, this.n); this.L.play('pop', 0.4, 0.9); this.riderY = EGG; this.load1 = 0; }
  pick(core, n) { this.core = core; this.n = n; if (this.r?.mode === 'pad') this.r.load(core, n); }
  // Light it. Resolves with { hit, gap (metres over + or under −), dud, broke: '' | 'start' | 'end' }
  async launch() {
    if (this.busy || !this.r) return null; this.busy = true; const { L } = this; this.used++; this.mode = 'fuse'; this.tags(false); this.burn = 0; L.play('fuse', 0.5, 1.1); await L.tween(0.75, k => { this.burn = k; this.plunger.position.y = -0.24 * Math.min(1, k * 6); }); if (L.dead) return null; this.burn = -1; this.f = new Flight(this.core, this.n); this.mode = 'fly'; this.passed = 0; L.timeScale = 0.42; L.play('ignition', 0.7, 1.05); L.play('whoomph', 0.6, 0.9); L.rig.shake = 0.9; this.blast(60); this.res = null; this.follow = null;
    return new Promise(res => { this.end = res; });
  }
  blast(n) { const p = this.out(V3(0, 0.22, 0)); for (let i = 0; i < n; i++) { const a = rnd(TAU), v = 1.6 + rnd(3.4), c = Math.cos(a), s = Math.sin(a); this.m.puff(p.x + c * 0.4, p.y + rnd(0.15), p.z + s * 0.4, c * v, 0.15 + rnd(0.5), s * v, { heat: 0.5, cool: 0.10, life: 3.0, r0: 0.13, r1: 0.62, drag: 2.1, lift: 0.16, turb: 0.5, c: WHITE, a: 0.95 }); } }
  settle() {   // the highest point: is the egg between the hoops?
    const { L, cage, r, f } = this, y = r.eggY, gap = y > cage.home.y + HALF ? y - cage.home.y - HALF : y < cage.home.y - HALF ? y - cage.home.y + HALF : 0, broke = r.broken ? r.when : ''; const ok = !gap && !broke && !f.dud; if (!f.dud) this.flag(this.core, this.n, y); if (ok) { cage.light('hit', 'hit'); cage.nudge(1.2); const p = this.out(V3(0, y, 0)); this.conf.burst(p, this.phone ? 90 : 150, { up: 4.2, wide: 3.0, size: 0.055, floor: this.y0 }); [1047, 1319, 1568, 2093].forEach((h, i) => L.wait(i * 0.09).then(() => !L.dead && L.chime(h))); } else if (gap > 0) cage.light(null, 'bad');
    this.res = { hit: ok, gap, dud: f.dud, broke, core: this.core, n: this.n }; if (!f.dud) { const k = this.old.length % 3; r.tip(1, V3(-3.7 - k * 1.5, 0, -1.4 - k * 0.7)); } this.old.push(r); while (this.old.length > 3) this.old.shift().remove(); this.end?.(this.res);
  }
  // The caged ring drifts aside and stays there, green
  done() { const c = this.cage, i = this.i; c.pace = 0.9; c.home.set(-4.6 - i * 1.6, c.home.y + 1.4 - i * 0.4, -5.5 - i * 1.2); }
  // The dud is taken off the pad
  clear() { const r = this.old[this.old.length - 1]; if (r && r.mode === 'pad') { this.old.pop(); r.remove(); this.r = null; const p = this.out(V3(0, 1.4, 0)); for (let i = 0; i < 16; i++) this.m.puff(p.x + off(0.3), p.y + off(1), p.z + off(0.3), off(0.8), off(0.8), off(0.8), { life: 0.9, r0: 0.12, r1: 0.4, c: WHITE }); this.L.play('puff', 0.4, 1); } }
  camera(dt) {   // follows the flight: from the rocket's tail to the cage, closing in when the egg gets near
    const { r, cage } = this; if (!r || !cage) return; const lo = cage.home.y - HALF, hi = cage.home.y + HALF, e = r.eggY, near = soft(5.0, 0.4, lo - e), over = Math.max(0, e - hi); let y0 = mix(Math.max(-0.3, r.y - 1.6), e - 2.3, near), y1 = Math.max(hi + mix(1.6, 0.75, near), e + 1.0); if (over > 0) y0 = Math.min(y0, lo - 0.3); const down = this.mode === 'top' ? soft(0.6, 1.6, this.topT) : 0; if (down) y0 = Math.min(y0, mix(y0, r.y + 0.6, down)); const x1 = mix(3.5, this.L.rig.aspect < 1 ? 1.7 : 3.2, near), x0 = Math.min(mix(-2.3, -1.7, near), down ? mix(9, r.x - 1.9, down) : 9), w = [x0, x1, y0, y1], v = this.follow ||= w.slice(), s = 1 - Math.exp(-dt * 3.2); for (let i = 0; i < 4; i++) v[i] += (w[i] - v[i]) * s; this.L.rig.view = this.box(...v);
  }
  update(dt, real = dt) {
    this.t += dt; const { L, r, D, S, m } = this; let want = 0;
    if (this.mode === 'fuse' && this.burn >= 0) { const p = this.out(this.cable.getPointAt(clamp(this.burn, 0, 1))); m.sparks(p.x, p.y + 0.02, p.z, 3, { v: 1.8, wide: 0.9, life: 0.35, r: 0.016, g: 5 }); m.puff(p.x, p.y, p.z, off(0.1), 0.4, off(0.1), { life: 0.9, r0: 0.03, r1: 0.11, c: WHITE, a: 0.8 }); }
    if (this.mode === 'fly' && this.f && r) {
      const f = this.f; f.step(dt); r.y = TABLE + f.h * K; r.paint(f.b, 1); want = f.burning ? clamp(f.push / 95, 0.12, 1.25) : 0; this.load1 += (f.load - this.load1) * Math.min(1, dt * 14); if (r.t * 60 % 3 < 1) r.a = f.left ? 0.010 * Math.sin(this.t * 23) : 0;
      if (this.raw && !r.broken && f.left && f.load > RAW) { r.when = f.burnt < 0.45 ? 'start' : 'end'; r.splat(); L.play('splash', 0.7, 1.5); L.play('crash', 0.3, 1.7); this.onSplat?.(r.when); }
      const e = r.eggY, c = this.cage.home.y; if (this.passed === 0 && e > c - HALF) { this.passed = 1; this.cage.light('hit'); this.cage.nudge(0.5); L.chime(1047); } if (this.passed === 1 && e > c + HALF) { this.passed = 2; this.cage.light('bad', 'bad'); this.cage.nudge(1); L.play('miss', 0.5, 1.1); } const slow = !f.burning && f.v < 5 && !f.dud; L.timeScale += ((slow ? 0.24 : f.t < 0.25 ? 0.36 : 0.50) - L.timeScale) * Math.min(1, real * 5);
      const q = this.out(V3(0, r.y + 0.02, 0)), h = r.y - TABLE; if (f.burning && dt > 0) { this.owe = (this.owe || 0) + dt * 60; while (this.owe > 1) { this.owe--; m.puff(q.x + off(0.10), q.y - 1.2 - rnd(0.6), q.z + off(0.10), off(0.4), -0.7 - rnd(0.8), off(0.4), { heat: 0.35, cool: 0.10, life: 2.8, r0: 0.15, r1: 0.52, c: WHITE, turb: 0.6, drag: 1.4, a: 0.95 }); if (h < 3.2 && rnd() < 1 - h / 3.2) { const a = rnd(TAU), v = 1.8 + rnd(2.4), p = this.out(V3(0, 0.2, 0)); m.puff(p.x + Math.cos(a) * 0.5, p.y + rnd(0.1), p.z + Math.sin(a) * 0.5, Math.cos(a) * v, 0.2 + rnd(0.3), Math.sin(a) * v, { heat: 0.3, cool: 0.08, life: 2.6, r0: 0.13, r1: 0.55, drag: 2, lift: 0.16, c: WHITE, a: 0.95 }); } } m.sparks(q.x, q.y - 0.3, q.z, dt > 0 && rnd() < dt * 40 ? 1 : 0, { v: 5, wide: 0.25, dy: -1, life: 0.5, r: 0.014 }); L.rig.shake = Math.max(L.rig.shake, 0.16 * want); }
      this.riderY = Math.max(this.riderY, e); if (f.over) { this.mode = 'top'; this.topT = 0; this.settle(); }
    }
    if (this.mode === 'top') { this.topT += real; L.timeScale += ((this.topT < 0.6 ? 0.34 : 1) - L.timeScale) * Math.min(1, real * 4); }
    // The gas
    this.flow += (want - this.flow) * Math.min(1, dt * (want ? 16 : 7)); const fl = this.flow; rocketFlow(D, { pc: 1 + 26 * fl, pa: 1, Tc: 1 + 9 * Math.min(1, fl * 3) }); if (r) { const p = this.out(V3(r.x, r.y + 0.16, r.z)); this.gas.copy(p); } S.sources[0].on = want > 0; S.step(dt, Math.max(0.001, Math.min(1.1, fl))); L.loop('rocket', 0.7 * Math.min(1, fl), 0.95 + 0.25 * fl, 0.06);
    for (const o of this.old) if (o !== r) o.update(dt); r?.update(dt); for (const c of this.cages) c.update(dt); this.conf.update(dt); if (this.cage) this.sleeveY += (this.cage.home.y - this.sleeveY) * (this.mode === 'choose' || this.mode === 'fuse' ? 1 - Math.exp(-real * 3) : 0); this.sleeve.position.y = this.sleeveY; this.rider.position.y += (this.riderY - this.rider.position.y) * Math.min(1, dt * 20); if (this.mode !== 'fuse' && this.burn < 0) this.plunger.position.y *= Math.exp(-real * 5);
    for (const f of this.flags) { const p = f.geo.attributes.position, b = f.base; f.k = Math.min(1, f.k + real * 2.2); f.g.scale.setScalar(Math.max(0.01, back(f.k))); if (this.phone && (this.tick = (this.tick || 0) + 1) % 2) continue; for (let i = 0; i < p.count; i++) { const x = b[i * 3], q = Math.max(0, Math.abs(x) - 0.12); p.setZ(i, 0.10 * q * Math.sin(q * 5.5 - this.t * 3.4 + f.y * 2)); } p.needsUpdate = true; f.geo.computeVertexNormals(); }
    if (this.mode === 'fly' || this.mode === 'top') this.camera(real);
  }
}
