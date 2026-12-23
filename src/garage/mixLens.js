// A round zoom glass over the gas of an engine: so big that the bits can be counted. Blue balls are air, gold drops are petrol. Every drop takes hold of PER bits of air;
// one that finds none is left over and turns to soot. How many of each there are comes from the engine's own gas (sim/cylinder.js), see the engine lesson.
//   const g = new MixLens(parent); g.place(at, r, from) every frame · g.open(on) · g.set(air, drops) · g.pair = true: they take hold of each other · g.burn() · g.fresh() · g.update(dt)
import * as THREE from 'three';
import { mesh, paint, matte } from './things.js';

export const PER = 3, FULL = 18;   // bits of air for one drop, and in a glass down on the ground
export const airIn = air => Math.round(FULL * air), dropsIn = (n, mix) => Math.max(0, Math.floor(n / PER * mix + 0.28));   // mix: 1 = just right. A drop too many shows from 1.12 on, where the simulation begins to make soot
const TAU = Math.PI * 2, RA = 0.088, RD = 0.108, MAX = 64, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), near = (k, to, v) => k + clamp(to - k, -v, v);
const AIR = new THREE.Color('#4fb0f0'), PETROL = new THREE.Color('#ffa51a'), SOOT = new THREE.Color('#17151a'), HOT = new THREE.Color('#fff0a8'), BURNT = new THREE.Color('#c9c0d6');

export class MixLens {
  constructor(parent) {
    const g = this.g = new THREE.Group(); parent.add(g); g.visible = false; this.k = this.to = 0; this.balls = []; this.air = this.drops = 0; this.pair = false; this.t = 0; this.fire = -1; this.at = new THREE.Vector3(); this.from = new THREE.Vector3(); this.r = 0.3; this.v = new THREE.Vector3();
    mesh(new THREE.CircleGeometry(1, 56), matte('#f1e8d4', { emissive: '#f1e8d4', emissiveIntensity: 0.12 }), g, false).position.z = -0.14; mesh(new THREE.TorusGeometry(1.03, 0.055, 14, 64), paint('#d9a035', { metalness: 0.5, roughness: 0.3 }), g, false);
    const many = mat => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), mat, MAX); m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.count = 0; g.add(m); return m; };
    this.m = many(paint('#ffffff', { roughness: 0.35 })); this.m.setColorAt(0, AIR); this.f = many(new THREE.MeshBasicMaterial({ color: '#ffc531' })); this.M = new THREE.Matrix4(); this.c = new THREE.Color();
    // The spot it looks at, and the light between the two.
    this.ring = mesh(new THREE.TorusGeometry(1, 0.09, 8, 36), paint('#d9a035', { metalness: 0.5, roughness: 0.3 }), parent, false); this.beam = mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3)), new THREE.MeshBasicMaterial({ color: '#fff3d0', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }), parent, false); this.beam.geometry.setIndex([0, 1, 2, 0, 2, 3]); this.beam.frustumCulled = false; this.ring.visible = this.beam.visible = false;
  }
  // at: its middle, r: how big (m), from: the place in the engine it looks at
  place(at, r, from, dt = 0) { const k = this.k && dt ? 1 - Math.exp(-dt * 5) : 1; this.at.lerp(this.v.fromArray(at), k); this.r += (r - this.r) * k; this.from.copy(from); }
  open(on = true) { this.to = on ? 1 : 0; if (on && !this.k) { this.balls.length = 0; this.fire = -1; } }
  set(air, drops) { this.air = air; this.drops = drops; }
  // The flame runs through: what has its air burns, the rest is left as soot.
  burn() { this.fire = 0; this.pair = true; }
  // The old gas goes, and new gas may come in.
  fresh() { this.fire = -1; for (const b of this.balls) this.drop(b); }
  get lonely() { return this.balls.find(b => b.drop && b.want && !b.burnt && b.soot > 0.5); }   // a drop that found no air
  spot(b, out = new THREE.Vector3()) { return out.set(b.x, b.y, 0.1).multiplyScalar(this.g.scale.x).add(this.g.position); }   // where a ball is, in the parent's frame

  // New ones rush in on the side of the engine.
  add(drop) { const e = Math.atan2(this.from.y - this.at.y, this.from.x - this.at.x) + (Math.random() - 0.5) * 0.9, a = e + Math.PI + (Math.random() - 0.5) * 1.5, v = 1.5 + 2.6 * Math.random(); this.balls.push({ drop, x: Math.cos(e) * 0.84, y: Math.sin(e) * 0.84, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: 0.3, want: true, of: null, crew: null, turn: Math.random() * TAU, seed: Math.random() * 99, alone: 0, soot: 0, burnt: 0, flash: -1, black: false }); }
  drop(b) { b.want = false; this.free(b); if (b.of) this.free(b.of); }
  free(d) { if (d.crew) for (const a of d.crew) a.of = null; d.crew = null; }
  count(drop, n) {   // brings the number of them to n; those without a partner go first
    const L = this.balls.filter(b => b.drop === drop && b.want && !b.burnt && !b.black); for (let i = L.length; i < n && this.balls.length < MAX; i++) this.add(drop); if (L.length > n) { L.sort((a, b) => !!(a.of || a.crew) - !!(b.of || b.crew)); for (let i = 0; i < L.length - n; i++) this.drop(L[i]); }
  }
  update(dt) {
    this.k = near(this.k, this.to, dt / 0.55); const on = this.k > 0; this.g.visible = this.ring.visible = this.beam.visible = on; if (!on) return; this.t += dt; const e = this.k * this.k * (3 - 2 * this.k), B = this.balls, s = Math.max(1e-3, this.r * e * (1 + 0.5 * e * (1 - e))); this.g.position.lerpVectors(this.from, this.at, e); this.g.scale.setScalar(s);
    { const q = this.r * 0.13, p = this.beam.geometry.attributes.position, d = this.v.copy(this.g.position).sub(this.from), l = Math.hypot(d.x, d.y) || 1, nx = -d.y / l, ny = d.x / l; this.ring.position.copy(this.from); this.ring.scale.setScalar(q); [[this.from, q], [this.g.position, s], [this.g.position, -s], [this.from, -q]].forEach(([c, w], i) => p.setXYZ(i, c.x + nx * w, c.y + ny * w, c.z - 0.02)); p.needsUpdate = true; }
    if (this.fire < 0) { this.count(false, this.air); this.count(true, this.drops); }
    // Who holds whom: a drop has all its air or none.
    if (this.pair && this.fire < 0) { let free = B.filter(b => !b.drop && b.want && !b.of && !b.burnt); for (const d of B) { if (!d.drop || !d.want || d.crew || d.burnt || d.black || free.length < PER) continue; free.sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y)); d.crew = free.slice(0, PER); free = free.slice(PER); for (const a of d.crew) a.of = d; d.crew.sort((a, b) => Math.atan2(a.y - d.y, a.x - d.x) - Math.atan2(b.y - d.y, b.x - d.x)); d.turn = Math.atan2(d.crew[0].y - d.y, d.crew[0].x - d.x); } }
    if (this.fire >= 0) { this.fire += dt; const front = 1 - this.fire * 2.6; for (const d of B) if (d.drop && d.want && !d.lit && d.y > front) { d.lit = true; if (d.crew) for (const b of [d, ...d.crew]) { b.burnt = 1e-3; b.flash = 0; const dx = b.x - d.x, dy = b.y - d.y; b.vx += dx * 7; b.vy += dy * 7; } else d.black = true; if (d.crew) this.free(d); } }
    for (const b of B) { b.alone = this.pair && b.drop && !b.crew && !b.burnt ? b.alone + dt : 0; b.soot = near(b.soot, b.black || (this.fire < 0 && b.alone > 0.4) ? 1 : 0, dt * 3); if (b.burnt) b.burnt = Math.min(1, b.burnt + dt / 0.9); if (b.flash >= 0) b.flash += dt; b.s = near(b.s, b.want ? 1 : 0, dt / 0.4); }
    // They drift, keep apart and stay in the glass.
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let q = 0; q < n; q++) {
      for (const b of B) { const w = b.of ? 0.1 : 0.55, t = this.t * 0.9 + b.seed; b.vx += Math.sin(t * 1.7 + b.seed * 3) * w * h; b.vy += Math.cos(t * 1.3 + b.seed * 5) * w * h; if (b.of) { const d = b.of, i = d.crew.indexOf(b), a = d.turn + i * TAU / PER, R = (RA + RD) * 0.93; b.vx += ((d.x + Math.cos(a) * R - b.x) * 90 - (b.vx - d.vx) * 15) * h; b.vy += ((d.y + Math.sin(a) * R - b.y) * 90 - (b.vy - d.vy) * 15) * h; } if (b.crew) b.turn += 0.5 * h * Math.sin(b.seed); }
      for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (a.of === b || b.of === a || (a.of && a.of === b.of)) continue; const dx = b.x - a.x, dy = b.y - a.y, w = a.crew && b.crew ? 0.56 : a.crew || b.crew ? 0.33 : (a.drop ? RD : RA) + (b.drop ? RD : RA) + 0.03, d2 = dx * dx + dy * dy; if (d2 > w * w || !d2) continue; const d = Math.sqrt(d2), f = (w - d) / d * 26 * h * Math.min(a.s, b.s); a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f; }
      const slow = Math.exp(-h * 2.6); for (const b of B) { b.vx *= slow; b.vy *= slow; b.x += b.vx * h; b.y += b.vy * h; const R = b.crew ? 0.7 : 0.87, d = Math.hypot(b.x, b.y); if (d > R) { const f = (d - R) / d * 40 * h; b.vx -= b.x * f; b.vy -= b.y * f; if (d > 0.89) { b.x *= 0.89 / d; b.y *= 0.89 / d; } } }
    }
    this.balls = B.filter(b => b.want || b.s > 0); let i = 0, j = 0; const { M, c } = this;
    for (const b of this.balls) { const r = (b.drop ? RD * (1 - 0.12 * b.soot) : RA) * b.s, z = b.drop ? 0.03 : 0; M.makeScale(r, r, r).setPosition(b.x, b.y, z); this.m.setMatrixAt(i, M); c.copy(b.drop ? PETROL : AIR); if (b.soot) c.lerp(SOOT, b.soot); if (b.burnt) c.copy(HOT).lerp(BURNT, clamp((b.burnt - 0.35) / 0.65, 0, 1)); this.m.setColorAt(i++, c); if (b.drop && b.flash >= 0 && b.flash < 0.5) { const u = b.flash / 0.5, q = 0.34 * Math.sin(Math.PI * Math.sqrt(u)); M.makeScale(q, q, q * 0.3).setPosition(b.x, b.y, 0.08); this.f.setMatrixAt(j++, M); } }
    this.m.count = i; this.f.count = j; this.m.instanceMatrix.needsUpdate = this.f.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true;
  }
}
