// What the rocket will do, shown on the rocket: the push (orange arrow) beside the weight (grey arrow), the point where it balances (yellow and black
// ball) and the place where the air grabs it (blue ring). They grow and slide as parts go on; a tap on one explains it.
import * as THREE from 'three';
import { Arrow, matte, mesh } from '../garage/things.js';
import { DECK } from './stack.js';
import { grip } from './pieces.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = new THREE.Vector3();
export class Signs {
  constructor(yard) {
    this.yard = yard; const g = this.g = new THREE.Group(); yard.root.add(g); this.push = new Arrow(g, '#ff8a2a', { r: 0.17 }); this.weight = new Arrow(g, '#8d9aab', { r: 0.17 }); this.p = { v: 0, d: 0, to: 0 }; this.w = { v: 0, d: 0, to: 0 }; this.b = { v: 2, d: 0, to: 2 }; this.r = { v: 4, d: 0, to: 4 }; this.on = false; this.bal = 0; this.balTo = 0; this.x = 3.3; this.beat = {}; this.t = 0;
    const ball = this.ball = new THREE.Group(), Y = matte('#ffd035', { emissive: '#ffd035', emissiveIntensity: 0.2 }), K = matte('#23272f'); for (let i = 0; i < 8; i++) mesh(new THREE.SphereGeometry(0.46, 10, 8, (i % 4) * Math.PI / 2, Math.PI / 2, i < 4 ? 0 : Math.PI / 2, Math.PI / 2), (i % 4 + (i < 4 ? 0 : 1)) % 2 ? K : Y, ball, false); ball.rotation.set(0.32, 0.5, 0); g.add(ball);
    this.rod = mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 8).rotateZ(Math.PI / 2).translate(0.5, 0, 0), matte('#ffd035', { emissive: '#ffd035', emissiveIntensity: 0.25 }), g, false); this.ring = mesh(new THREE.TorusGeometry(1, 0.085, 10, 56).rotateX(Math.PI / 2), matte('#3fa9ff', { emissive: '#3fa9ff', emissiveIntensity: 0.35 }), g, false); this.rad = 1.5;
    this.grips = {}; for (const [id, w, h] of [['push', 1.15, 1], ['weight', 1.15, 1], ['ball', 1.6, 1.6], ['ring', 0.9, 0.9]]) { const b = new THREE.Group(), m = grip(w, h, 0.8, b); m.position.y = id === 'push' || id === 'weight' ? h / 2 : 0; g.add(b); b.userData.tap = () => yard.explain(id); this.grips[id] = b; } this.show(false);
  }
  get taps() { return Object.values(this.grips); }
  // X: what sim/workshop.js says about the rocket. most: the biggest force of the plan, which fills the picture
  set(X, most, tall, wide) { const k = Math.min(9.5, 0.52 * Math.max(8, tall)) / Math.max(1, most, X.push, X.weight); this.p.to = X.push * k; this.w.to = X.weight * k; this.b.to = X.bal.cm; this.r.to = clamp(X.bal.cp, 0, Math.max(1, X.h)); this.balTo = X.parts.length > 1 && (X.has('fins') || X.parts.length > 3 || this.balTo) ? 1 : 0; this.x = wide ? 3.9 : 3.3; this.rad = X.has('fairing') || X.has('fairing_base') || X.has('capsule') ? 1.62 : 1.42; this.any = X.parts.length > 0; }
  show(v) { this.on = v; this.g.visible = v; }
  flash(id) { this.beat[id] = 1; }
  update(dt) {
    this.t += dt; if (!this.on) return; for (const s of [this.p, this.w, this.b, this.r]) { s.d += ((s.to - s.v) * 60 - s.d * 9) * dt; s.v += s.d * dt; } this.bal += (this.balTo - this.bal) * Math.min(1, dt * 6); const w = id => { const b = this.beat[id] = Math.max(0, (this.beat[id] || 0) - dt * 0.7); return 1 + 0.35 * b * Math.abs(Math.sin(b * 9)); }, y0 = DECK + 0.12, z = 1.3;
    const p = Math.max(0, this.p.v), q = Math.max(0, this.w.v); this.push.set(V.set(this.x, y0, z), 0, p); this.push.g.scale.set(w('push'), 1, w('push')); this.weight.set(V.set(this.x + 1.25, y0 + q, z), 0, -q); this.weight.g.scale.set(w('weight'), 1, w('weight')); this.pushTip = (this.pushTip || new THREE.Vector3()).set(this.x, y0 + Math.max(0.2, p) + 0.1, z); this.weightAt = (this.weightAt || new THREE.Vector3()).set(this.x + 1.5, y0 + Math.max(0.5, q * 0.62), z);
    for (const [id, x, h] of [['push', this.x, p], ['weight', this.x + 1.25, q]]) { const b = this.grips[id]; b.visible = h > 0.3; b.position.set(x, y0, z); b.scale.y = Math.max(0.9, h); }
    const k = this.bal, bob = Math.sin(this.t * 2.1) * 0.05; this.ball.visible = this.ring.visible = this.rod.visible = k > 0.02; this.grips.ball.visible = this.grips.ring.visible = k > 0.5; if (k > 0.02) { const by = DECK + this.b.v, bx = -this.x + 0.35; this.ball.position.set(bx, by + bob, 1.1); this.ball.scale.setScalar(k * w('ball')); this.ball.rotation.y = 0.5 + this.t * 0.5; this.rod.position.set(bx + 0.45, by, 0.7); this.rod.scale.set(Math.max(0.1, (-bx - 1.35) * k), 1, 1); this.ring.position.set(0, DECK + this.r.v - bob, 0); const R = this.rad * w('ring') * k; this.ring.scale.set(R, 1, R); this.grips.ball.position.set(bx, by, 1.1); this.grips.ring.position.set(-1.6, DECK + this.r.v, 1.2); }
  }
  dispose() { this.g.removeFromParent(); this.g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
}
