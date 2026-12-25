// Two zoom glasses side by side, for one question: high up, why can the jet still breathe where the old engine gives up?
//   left:  a cylinder of the old engine, cut open. Its piston goes down and sips the air through a pipe; one ball is a little air, and the empty places show what is missing for a good bang.
//   right: the mouth of the jet (NoseGlass). It flies into the air with its mouth open.
// Both breathe for the same moment. How much goes in is worked out: what an engine of 200 kW swallows (15 kg of air for each kg of petrol) and what the jet's push needs (gulps() below).
//   const b = new BreathGlass(parent, { at, r, apart }) · b.open(on) · b.air = airAt(h) · b.sip() · b.gulp() · b.update(dt) · b.sipped, b.gulped: balls so far
import * as THREE from 'three';
import { mesh, matte, paint } from './things.js';
import { NoseGlass } from './noseGlass.js';
import { FULL } from './mixLens.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// Near the ground, each second: 200 kW from petrol with a quarter of its heat turned into work is 0.28 kg of air; a jet of 30 kN that throws the air out 600 m/s faster than it came in needs 50 kg.
export const GULPS = 50 / (200e3 / 0.25 / 43e6 * 15);   // how many times as much the jet swallows: about 180 times
const RB = 0.078, W = 0.36, TOP = 0.40, LOW = -0.36, LONG = 2.6, BLUE = new THREE.Color('#8fd3fb');
const slot = i => [(i % 6 - 2.5) * 0.118, TOP - 0.085 - Math.floor(i / 6) * 0.215];   // where ball i ends in the full cylinder: three rows of six

export class BreathGlass {
  constructor(parent, { at = [0, 2, 5.3], r = 0.66, apart = 0.86 } = {}) {
    Object.assign(this, { r, k: 0, to: 0, t: 0, air: 0.35, sipT: -1, gulpT: -1, sipped: 0, gulped: 0, onBall: null, onBang: null, M: new THREE.Matrix4() });
    const g = this.g = new THREE.Group(); g.position.set(at[0] - apart, at[1], at[2]); parent.add(g); g.visible = false; this.left = g.position.clone();
    mesh(new THREE.CircleGeometry(1, 64), matte('#1d3f68', { emissive: '#1d3f68', emissiveIntensity: 0.4 }), g, false).position.z = -0.2; mesh(new THREE.TorusGeometry(1.03, 0.055, 14, 72), paint('#d9a035', { metalness: 0.5, roughness: 0.3 }), g, false);
    // The cylinder: two walls with cooling fins, a head with a pipe that opens to the right, the piston with its rod.
    const steel = paint('#aab6c0', { metalness: 0.35, roughness: 0.4 }), dark = matte('#12243c'), box = (w, h, d, x, y, z, m) => { const o = mesh(new THREE.BoxGeometry(w, h, d), m, g, false); o.position.set(x, y, z); return o; };
    box(W * 2, 1.0, 0.02, 0, 0.0, -0.15, dark); for (const s of [1, -1]) { box(0.07, 0.98, 0.16, s * (W + 0.035), -0.04, -0.06, steel); for (let i = 0; i < 6; i++) box(0.09, 0.034, 0.14, s * (W + 0.11), 0.36 - i * 0.13, -0.07, steel); }
    box(W * 2 + 0.14, 0.07, 0.16, 0, TOP + 0.055, -0.06, steel); box(0.50, 0.20, 0.02, 0.62, TOP + 0.19, -0.15, dark); box(0.62, 0.04, 0.14, 0.60, TOP + 0.30, -0.06, steel); box(0.44, 0.04, 0.14, 0.68, TOP + 0.085, -0.06, steel); box(0.24, 0.16, 0.02, 0.20, TOP + 0.14, -0.148, dark); box(0.04, 0.24, 0.14, 0.08, TOP + 0.20, -0.06, steel);
    this.piston = new THREE.Group(); g.add(this.piston); const p = mesh(new THREE.BoxGeometry(W * 2 - 0.02, 0.17, 0.14), paint('#e9e2d2', { roughness: 0.35 }), this.piston, false); p.position.y = -0.085; for (const y of [-0.05, -0.10]) mesh(new THREE.BoxGeometry(W * 2 - 0.01, 0.016, 0.15), matte('#5a636b'), this.piston, false).position.y = y; mesh(new THREE.BoxGeometry(0.10, 0.6, 0.08), steel, this.piston, false).position.y = -0.42;
    this.valve = box(0.20, 0.035, 0.10, 0.20, TOP + 0.02, -0.02, paint('#d9402f'));
    // The empty places: thin rings that a ball fills.
    this.rings = Array.from({ length: FULL }, (_, i) => { const o = mesh(new THREE.RingGeometry(RB * 0.74, RB * 0.92, 24), new THREE.MeshBasicMaterial({ color: '#7fa3c4', transparent: true, opacity: 0 }), g, false), [x, y] = slot(i); o.position.set(x, y, -0.10); return o; });
    this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), paint('#ffffff', { roughness: 0.3, emissive: '#5fb4ea', emissiveIntensity: 0.25 }), FULL + 8); this.m.setColorAt(0, BLUE); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = false; g.add(this.m);
    this.fire = mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.95 }), g, false); this.fire.visible = false;
    this.jet = new NoseGlass(parent, { at: [at[0] + apart, at[1], at[2]], r }); this.jet.tray.visible = false; this.jet.pace = 0.16; this.right = this.jet.g.position.clone();
  }
  open(on = true) { this.to = on ? 1 : 0; this.jet.open(on); if (on) { this.sipT = this.gulpT = -1; this.sipped = this.gulped = 0; } }
  get want() { return Math.max(1, Math.round(FULL * this.air)); } get wantJet() { return Math.round(FULL * this.air * GULPS / 10) * 10; }
  get sipDone() { return this.sipT > LONG; } get gulpDone() { return this.gulpT > 2.2; }
  sip() { if (this.sipT < 0 || this.sipDone) { this.sipT = 0; this.sipped = 0; this.banged = false; return true; } return false; }
  gulp() { if (this.gulpT < 0 || this.gulpDone) { this.gulpT = 0; this.gulped = 0; return true; } return false; }
  update(dt) {
    this.k += clamp(this.to - this.k, -dt / 0.5, dt / 0.5); this.jet.set({ air: this.air, drops: 0, lit: this.gulpT > 0.5 }); this.jet.update(dt); this.g.visible = this.k > 0; if (!this.g.visible) return; this.t += dt; const e = smooth(this.k); this.g.scale.setScalar(Math.max(1e-3, this.r * e * (1 + 0.5 * e * (1 - e))));
    // One breath: down (1.3 s) and in come the balls, up (0.6 s), spark.
    const N = this.want, s = this.sipT; if (s >= 0) this.sipT += dt; const down = s < 0 ? 0.12 + 0.02 * Math.sin(this.t * 2) : s < 1.3 ? 0.12 + 0.88 * smooth(s / 1.3) : s < 1.9 ? 1 - 0.72 * smooth((s - 1.3) / 0.6) : 0.28 + 0.5 * (N / FULL) * smooth((s - 1.9) / 0.5), y = TOP + 0.02 + (LOW - TOP) * down; this.piston.position.y = y; const open = s >= 0 && s < 1.3; this.valve.position.y = TOP + (open ? -0.03 : 0.02);
    let n = 0; if (s >= 0 && s < 1.92) for (let i = 0; i < N; i++) {
      const go = 0.05 + i / N * 0.95, a = clamp((s - go) / 0.42, 0, 1); if (a <= 0) continue; if (a > 0.85 && this.sipped <= i) { this.sipped = i + 1; this.onBall?.(i); } const [sx, sy] = slot(i), squash = s > 1.3 ? (TOP - y) / (TOP - LOW) : 1, tx = sx, ty = Math.max(y + RB, TOP - (TOP - sy) * squash - (squash < 1 ? 0.02 : 0)), p = a < 0.6 ? [0.95 - 0.75 * (a / 0.6), TOP + 0.19] : [0.20 + (tx - 0.20) * smooth((a - 0.6) / 0.4), TOP + 0.19 + (ty - TOP - 0.19) * smooth((a - 0.6) / 0.4)];
      const r = RB * Math.min(1, a * 6); this.M.makeScale(r, r, r).setPosition(p[0], p[1], 0.02); this.m.setMatrixAt(n, this.M); this.m.setColorAt(n++, BLUE);
    } this.m.count = n; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true;
    this.rings.forEach((o, i) => { o.material.opacity = s >= 0.2 && s < 1.5 && i >= N ? 0.85 * clamp((s - 0.2) * 3, 0, 1) * clamp((1.5 - s) * 6, 0, 1) : 0; o.visible = o.material.opacity > 0.01; }); if (s >= 1.92 && !this.banged) { this.banged = true; this.onBang?.(N / FULL); }
    const f = s >= 1.92 ? clamp((s - 1.92) / 0.10, 0, 1) * clamp((2.5 - s) / 0.35, 0, 1) : 0, big = 0.10 + 0.34 * Math.max(0, (N / FULL - 0.2) / 0.8); this.fire.visible = f > 0.02; this.fire.scale.set(big * 1.15 * f, big * 0.8 * f, 0.08); this.fire.position.set(0, TOP - big * 0.7, 0);
    if (this.gulpT >= 0) { this.gulpT += dt; const a = clamp(this.gulpT / 2.2, 0, 1); this.jet.pace = 0.16 + 5.2 * smooth(this.gulpT / 0.5) * (1 - 0.55 * smooth((this.gulpT - 2.2) / 0.8)); this.gulped = Math.round(this.wantJet * (a < 0.12 ? a * a / 0.24 : a - 0.06) / 0.94 / 10) * 10; if (a >= 1) this.gulped = this.wantJet; }
  }
  dispose() { this.m.dispose(); this.jet.dispose(); }
}
