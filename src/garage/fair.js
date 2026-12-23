// Things for the games in front of the garage: toy balloons that carry rings of lamps, a scale to read heights from, confetti.
// All in metres, made in code. x, y, z in the garage's frame (place.js); the grass outside lies at y -0.1.
import * as THREE from 'three';
import { Grains } from './air.js';
import { lathe, matte, mesh, paint } from './things.js';

const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const KNOT = lathe([[0, -1.24], [0.10, -1.22], [0.05, -1.13], [0.13, -1.08], [0.45, -0.88], [0.76, -0.55], [0.95, -0.14], [0.99, 0.15], [0.90, 0.50], [0.66, 0.80], [0.34, 0.96], [0, 1.0]], 26); KNOT.userData.shared = true;
// A round toy balloon on a string. The string ends at (0, 0, 0), the balloon floats `up` metres above it.
export function balloon(color = '#e8483a', { r = 0.42, up = 1.2 } = {}) {
  const g = new THREE.Group(), b = mesh(KNOT, paint(color, { roughness: 0.22, emissive: color, emissiveIntensity: 0.12 }), g); b.scale.setScalar(r); b.position.y = up; b.userData.shared = true; const s = mesh(new THREE.CylinderGeometry(0.008, 0.008, up - r * 1.2, 5).translate(0, (up - r * 1.2) / 2, 0), matte('#fff6e0'), g, false); g.userData.ball = b; g.userData.string = s; return g;
}
// A row of lamp bulbs on a bent brass wire. path: Vector3s, closed: a loop. light(state): 'off' | 'next' (gold, pulsing) | 'hit' (green) | 'miss' (grey)
const GLOW = { off: ['#fff3d2', 0.25], next: ['#ffd24a', 1], hit: ['#8bea6a', 1], miss: ['#8d95a0', 0], bad: ['#ff6a4a', 0.9] };
export class Lamps {
  constructor(path, { closed = true, every = 0.45, wire = 0.035, bulb = 0.075, color = '#d9a441' } = {}) {
    this.g = new THREE.Group(); const c = new THREE.CatmullRomCurve3(path, closed, 'centripetal'), L = c.getLength(), n = Math.max(6, Math.round(L / every)); this.wire = paint(color, { metalness: 0.5, roughness: 0.3 }); mesh(new THREE.TubeGeometry(c, Math.min(220, Math.round(L * 9)), wire, 7, closed), this.wire, this.g);
    this.mat = paint('#fff3d2', { roughness: 0.25, emissive: '#fff3d2', emissiveIntensity: 0.25 }); const geo = new THREE.SphereGeometry(bulb, 12, 9), M = new THREE.Matrix4(), I = this.bulbs = new THREE.InstancedMesh(geo, this.mat, n); for (let i = 0; i < n; i++) { const p = c.getPointAt(closed ? i / n : i / (n - 1)); I.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)); } I.castShadow = false; I.frustumCulled = false; this.g.add(I); this.t = Math.random() * 9; this.light('off');
  }
  light(s) { if (this.state === s) return; this.state = s; const [c, e] = GLOW[s] || GLOW.off; this.mat.color.set(c); this.mat.emissive.set(c); this.e = e; this.mat.emissiveIntensity = e; }
  update(dt) { this.t += dt; if (this.state === 'next') this.mat.emissiveIntensity = this.e * (0.75 + 0.25 * Math.sin(this.t * 7)); }
}
// A ring of lamps to fly through, held up by balloons: stands upright in the plane x = 0 (axis 'x'), z = 0 ('z') or lies flat ('y').
export class Ring {
  constructor(parent, { r = 1.6, axis = 'y', colors = ['#e8483a', '#f3c13a', '#3f8fd6'], every = 0.45, ball = 0.42 } = {}) {
    this.g = new THREE.Group(); parent.add(this.g); this.r = r; const P = Array.from({ length: 28 }, (_, i) => { const a = i / 28 * PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; return axis === 'y' ? new THREE.Vector3(c, 0, s) : axis === 'x' ? new THREE.Vector3(0, s, c) : new THREE.Vector3(c, s, 0); }); this.lamps = new Lamps(P, { every }); this.g.add(this.lamps.g);
    this.balls = colors.map((c, i) => { const b = balloon(c, { r: ball, up: ball * 2.6 }), a = axis === 'y' ? i / colors.length * PI * 2 + 0.5 : (i - (colors.length - 1) / 2) * 0.62; if (axis === 'y') b.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); else if (axis === 'x') b.position.set(0, Math.cos(a) * r, Math.sin(a) * r); else b.position.set(Math.sin(a) * r, Math.cos(a) * r, 0); b.userData.tilt = axis === 'y' ? 0 : a; this.g.add(b); return b; }); this.t = Math.random() * 9; this.home = new THREE.Vector3(); this.bob = 1; this.v = 0; this.d = 0;
  }
  at(x, y, z) { this.home.set(x, y, z); this.g.position.set(x, y, z); return this; }
  light(s) { this.lamps.light(s); return this; }
  nudge(v = 1) { this.v += v; }   // something flew through: it dips and swings
  update(dt) { this.t += dt; this.v += (-this.d * 30 - this.v * 3) * dt; this.d += this.v * dt; this.g.position.set(this.home.x + Math.sin(this.t * 0.7) * 0.05 * this.bob, this.home.y + (Math.sin(this.t * 0.9) * 0.07 + this.d * 0.2) * this.bob, this.home.z); this.balls.forEach((b, i) => { b.rotation.z = Math.sin(this.t * 0.8 + i * 2) * 0.09 - this.d * 0.2; b.rotation.x = Math.cos(this.t * 0.6 + i) * 0.07; }); this.lamps.update(dt); }
}
// A tall wooden pole with a ring of colour every metre and a big one every five, to read heights from.
export function pole(h = 20, { step = 1, big = 5, x = 0, z = 0 } = {}) { const g = new THREE.Group(); g.position.set(x, -0.1, z); mesh(new THREE.CylinderGeometry(0.06, 0.09, h, 10).translate(0, h / 2, 0), matte('#f3e7d0'), g); for (let y = step; y <= h + 0.01; y += step) { const B = Math.abs(y / big - Math.round(y / big)) < 0.01; mesh(new THREE.CylinderGeometry(B ? 0.17 : 0.105, B ? 0.17 : 0.105, B ? 0.16 : 0.08, 12), matte(B ? '#e8483a' : '#3f8fd6'), g).position.y = y; } mesh(new THREE.SphereGeometry(0.2, 14, 10), paint('#f3c13a'), g).position.y = h + 0.15; return g; }

// Coloured paper that is thrown up and flutters down. burst(p, n) as often as you like.
const PAPER = [[0.93, 0.30, 0.24], [0.97, 0.78, 0.25], [0.29, 0.58, 0.87], [0.42, 0.78, 0.40], [1, 0.97, 0.88], [0.95, 0.55, 0.70]];
export class Confetti {
  constructor(fx, max = 260) { this.g = fx.add(new Grains(fx, { max, stretch: 0.0, px: 1.4, order: 5, shine: 0, soft: 0.2 })); this.p = []; this.max = max; }
  burst(at, n = 60, { up = 4.5, wide = 2.6, size = 0.045, floor = -0.08 } = {}) { for (let i = 0; i < n && this.p.length < this.max; i++) { const a = Math.random() * PI * 2, v = Math.random() * wide; this.p.push({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * (0.45 + 0.75 * Math.random()), t: 0, life: 2.6 + Math.random() * 1.6, r: size * (0.6 + 0.8 * Math.random()), c: PAPER[i % PAPER.length], f: Math.random() * 6, floor }); } }
  update(dt) { let n = 0; for (const p of this.p) { p.t += dt; const k = Math.exp(-dt * 2.2); p.vx *= k; p.vz *= k; p.vy = p.vy * Math.exp(-dt * 1.6) - 3.2 * dt; if (p.y > p.floor) { p.x += (p.vx + Math.sin(p.t * 5 + p.f) * 0.5) * dt; p.y += p.vy * dt; p.z += p.vz * dt; } if (p.t < p.life) this.g.set(n++, p.x, p.y, p.z, p.r * (0.55 + 0.45 * Math.abs(Math.sin(p.t * 9 + p.f))), 0, 0, 0, ...p.c, clamp((p.life - p.t) * 2, 0, 1), 0); } this.p = this.p.filter(p => p.t < p.life); this.g.count = n; this.g.sync(); }
}
