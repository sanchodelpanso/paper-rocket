// A zoom glass on the mouth of the little jet: every ball is some air, and there are as many as at the height the jet is at. Some hit it and hold it back, some are swallowed and feed the fire.
// Below it lie the drops of fuel that one kilometre costs. Both numbers come from the flight (sim/reach.js), so they can be counted.
//   const g = new NoseGlass(parent, { at, r }) · g.open(on) · g.set({ air, drops, lit, drag }) · g.update(dt) · g.count: balls in the glass now
import * as THREE from 'three';
import { mesh, matte, paint } from './things.js';
import { FULL } from './mixLens.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, RB = 0.082, MOUTH = 0.27, LIP = 0.47, MAX = 40, GOLD = 14, BLUE = new THREE.Color('#8fd3fb'), RED = new THREE.Color('#ff8a6a'), HOT = new THREE.Color('#ffe9a0');
export class NoseGlass {
  constructor(parent, { at = [0, 2, 0], r = 0.68 } = {}) {
    const g = this.g = new THREE.Group(); g.position.fromArray(at); parent.add(g); g.visible = false; Object.assign(this, { r, at: g.position.clone(), k: 0, to: 0, t: 0, air: 1, drops: 11, lit: true, balls: [], due: 0, seq: 0, eat: 0, bang: 0, M: new THREE.Matrix4(), c: new THREE.Color(), onHit: null });
    mesh(new THREE.CircleGeometry(1, 64), matte('#1d3f68', { emissive: '#1d3f68', emissiveIntensity: 0.4 }), g, false).position.z = -0.20; mesh(new THREE.TorusGeometry(1.03, 0.055, 14, 72), paint('#d9a035', { metalness: 0.5, roughness: 0.3 }), g, false);
    // The nose, cut open: two lips, the pipe between them, the fan and the fire.
    const body = this.body = new THREE.Group(); g.add(body); const lip = s => { const p = new THREE.Shape(); p.moveTo(-0.97, s * MOUTH * 0.92); p.lineTo(-0.40, s * MOUTH * 0.96); p.bezierCurveTo(-0.24, s * MOUTH, -0.10, s * (MOUTH + 0.03), -0.10, s * (MOUTH + 0.10)); p.bezierCurveTo(-0.10, s * (LIP + 0.05), -0.34, s * (LIP + 0.10), -0.60, s * (LIP + 0.13)); p.lineTo(-0.80, s * (LIP + 0.13)); p.closePath(); return p; };
    this.skin = paint('#d9402f', { emissive: '#d9402f', emissiveIntensity: 0.12 }); for (const s of [1, -1]) mesh(new THREE.ExtrudeGeometry(lip(s), { depth: 0.10, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.02, bevelSegments: 3 }), this.skin, body, false).position.z = -0.12; mesh(new THREE.PlaneGeometry(0.62, MOUTH * 1.9).translate(-0.66, 0, -0.16), matte('#12243c'), body, false);
    this.fan = new THREE.Group(); this.fan.position.set(-0.42, 0, -0.04); body.add(this.fan); const steel = paint('#cfd8e0', { metalness: 0.4, roughness: 0.35 }); this.blades = Array.from({ length: 9 }, () => mesh(new THREE.BoxGeometry(0.075, 0.034, 0.03), steel, this.fan, false)); mesh(new THREE.SphereGeometry(0.07, 14, 10).scale(1.7, 1, 1), paint('#f7eedb'), this.fan, false);
    this.fire = Array.from({ length: 6 }, (_, i) => { const o = mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: ['#ff6a24', '#ff6a24', '#ff9a2c', '#ff9a2c', '#ffd24a', '#fff0a8'][i] }), body, false); return o; });
    this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), paint('#ffffff', { roughness: 0.3, emissive: '#5fb4ea', emissiveIntensity: 0.25 }), MAX); this.m.setColorAt(0, BLUE); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = false; g.add(this.m);
    // The tray with the drops.
    const tray = this.tray = new THREE.Group(); tray.position.y = -1.33; g.add(tray); mesh(new THREE.BoxGeometry(1.86, 0.045, 0.16).translate(0, -0.13, 0), matte('#a8683a'), tray); const drop = new THREE.LatheGeometry([[0, -0.075], [0.045, -0.062], [0.064, -0.02], [0.05, 0.03], [0.02, 0.08], [0, 0.115]].map(p => new THREE.Vector2(...p)), 18); this.gold = Array.from({ length: GOLD }, (_, i) => { const o = mesh(drop, paint('#ffb32a', { roughness: 0.25, emissive: '#ffa51a', emissiveIntensity: 0.35 }), tray, false); o.userData.k = 0; o.position.x = (i - (GOLD - 1) / 2) * 0.132; return o; });
  }
  open(on = true) { this.to = on ? 1 : 0; } get want() { return Math.round(FULL * this.air); }
  set({ air, drops, lit, drag }) { this.air = air; this.drops = drops; this.lit = lit; if (drag !== undefined) this.drag = drag; }
  spot(x, y, out = new THREE.Vector3()) { return out.set(x, y, 0.05).multiplyScalar(this.g.scale.x).add(this.g.position); }
  update(dt) {
    this.k += clamp(this.to - this.k, -dt / 0.5, dt / 0.5); this.g.visible = this.k > 0; if (!this.g.visible) return; this.t += dt; const e = this.k * this.k * (3 - 2 * this.k); this.g.scale.setScalar(Math.max(1e-3, this.r * e * (1 + 0.5 * e * (1 - e)))); const B = this.balls, V = this.pace ?? 0.72;
    // They come from the right at one pace, as many in the glass as the height has air. Their rows take turns, so that some always meet the lips and some the mouth.
    this.due += dt * this.want * V / 1.9; while (this.due >= 1 && B.length < MAX) { this.due -= 1; const y = ((this.seq++ * 0.6180) % 1 - 0.5) * 1.62; B.push({ x: Math.sqrt(Math.max(0.05, 0.93 - y * y)), y, vx: -V, vy: 0, s: 0, hot: 0, red: 0, in: Math.abs(y) < MOUTH - 0.05 }); }
    for (const b of B) {
      b.s = Math.min(1, b.s + dt * 5); b.red = Math.max(0, b.red - dt * 2.2); b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.in) { if (b.x < -0.2) b.y *= Math.exp(-dt * 1.4); if (b.x < -0.62) { b.hot = 1; b.vx = -Math.max(1.3, V); if (!b.fed) { b.fed = true; if (this.lit) this.eat = 1; } } }
      else if (!b.hit && Math.abs(b.y) < LIP + 0.10 && b.x < -0.02 - 0.32 * clamp((Math.abs(b.y) - MOUTH - 0.08) / 0.3, 0, 1)) { b.hit = true; b.red = 1; b.vx = 0.34; b.vy = Math.sign(b.y) * 0.62; this.bang = 1; this.onHit?.(b); }
      if (b.hit) { b.vx += (-V - b.vx) * dt * 1.8; if (Math.abs(b.y) > LIP + 0.22) b.vy *= Math.exp(-dt * 4); }
      const d = Math.hypot(b.x, b.y); if (d > 0.90 && b.x < 0.2) b.s -= dt * 9 * Math.max(1, V * 1.6);
    }
    this.balls = B.filter(b => b.s > 0); this.count = this.want; let i = 0; for (const b of this.balls) { const r = RB * b.s; this.m.setMatrixAt(i, this.M.makeScale(r, r, r).setPosition(b.x, b.y, 0.02)); this.c.copy(BLUE); if (b.red) this.c.lerp(RED, b.red); if (b.hot && this.lit) this.c.copy(HOT); this.m.setColorAt(i++, this.c); } this.m.count = i; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true;
    this.eat = Math.max(0, this.eat - dt * 1.6); this.bang = Math.max(0, this.bang - dt * 6); this.body.position.x = -0.022 * this.bang; this.glow = mix(this.glow ?? 1, this.lit ? 1 : 0, Math.min(1, dt * 6)); this.fire.forEach((o, n) => { const s = this.glow * (0.70 + 0.34 * this.eat + 0.10 * Math.sin(this.t * (15 + n * 3) + n * 2)), w = [0.13, 0.12, 0.095, 0.085, 0.062, 0.038][n]; o.visible = s > 0.04; o.scale.set(w * s * 1.7, w * s, w * 0.4); o.position.set([-0.80, -0.72, -0.79, -0.70, -0.76, -0.72][n], [0.035, -0.035, 0.02, -0.02, 0, 0][n] + 0.012 * Math.sin(this.t * 11 + n * 2), -0.05 + n * 0.018); });
    this.blades.forEach((o, n) => { const a = (this.t * (this.lit ? 5 : 1.5) + n * Math.PI * 2 / 9) % (Math.PI * 2), y = Math.sin(a); o.position.set(0, y * MOUTH * 0.86, Math.cos(a) * 0.05); o.scale.y = 0.5 + 1.6 * Math.abs(Math.cos(a)); o.rotation.z = 0.5; o.visible = Math.cos(a) > -0.05; });
    this.gold.forEach((o, n) => { const on = n < this.drops && this.lit ? 1 : 0; o.userData.k = mix(o.userData.k, on, Math.min(1, dt * 10)); o.visible = o.userData.k > 0.03; o.scale.setScalar(o.userData.k); o.position.y = 0.4 * (1 - o.userData.k); });
  }
  dispose() { this.m.dispose(); }
}
