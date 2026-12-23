// The wind machine and the hay cart on the lawn, for "What are the fins for?" and "Why does the satellite wear a shell?". Metres, made in code, origin on the grass.
import * as THREE from 'three';
import { lathe, matte, mesh, paint } from '../../garage/things.js';
import { metals } from '../props.js';
import { Hay } from './_lawn.js';
import { clamp } from '../../sim/planet.js';

const PI = Math.PI, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ease = k => k * k * (3 - 2 * k);
const rod = (a, b, r, m, parent, n = 12) => { const d = V().subVectors(b, a), l = d.length(), o = mesh(new THREE.CylinderGeometry(r, r, l, n).translate(0, l / 2, 0), m, parent); o.position.copy(a); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; };

// A big fan in a ring that blows down on what stands under it. It hangs on an arm that swings aside round the post behind. r: inside of the ring, h: how high the ring's middle is,
// reach: from the post to the middle. swing(k): 0 over the thing, 1 aside. update(dt, wind): wind in m/s, the blades follow it lazily.
export class WindMachine {
  constructor(parent, { r = 1.7, h = 6.6, reach = 2.6, aside = 2.1 } = {}) {
    const g = this.g = new THREE.Group(), { iron, gold, steel } = metals(), red = paint('#d93a2b'), cream = paint('#f6f1e4'), yellow = paint('#ffc22e'); parent.add(g); this.r = r; this.h = h; this.aside = aside; this.low = h - 0.36; this.k = 1; this.goal = 1; this.v = 0; const post = new THREE.Group(); post.position.z = -reach; g.add(post);
    mesh(lathe([[0, -0.4], [1.02, -0.4], [1.02, 0.1], [0.94, 0.18], [0.5, 0.26], [0.36, 0.42], [0.31, 0.7], [0, 0.7]], 40), iron, post); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.13, 6), gold, post).position.set(Math.cos(a) * 0.78, 0.24, Math.sin(a) * 0.78); }
    const top = h + 0.42; mesh(lathe([[0.27, 0.6], [0.24, 1.4], [0.2, top - 0.2], [0, top - 0.2]], 28), cream, post); for (const y of [1.5, 2.1]) mesh(lathe([[0.25, y - 0.13], [0.262, y - 0.1], [0.255, y + 0.1], [0.24, y + 0.13]], 28), red, post);
    // The arm: two booms with struts between them, a counterweight behind, a stay over a small mast.
    const arm = this.arm = new THREE.Group(); arm.position.y = top; post.add(arm); mesh(lathe([[0, -0.3], [0.33, -0.3], [0.36, -0.22], [0.36, 0.2], [0.3, 0.28], [0, 0.28]], 32), yellow, arm); mesh(lathe([[0.365, -0.05], [0.4, -0.02], [0.4, 0.06], [0.365, 0.09]], 32), iron, arm);
    const x = 0.17, end = reach - 0.1; for (const s of [-1, 1]) rod(V(s * x, 0.02, -0.95), V(s * x, 0.02, end), 0.055, red, arm); for (let i = 0; i < 6; i++) rod(V(i % 2 ? x : -x, 0.02, 0.4 + i * (end - 0.5) / 6), V(i % 2 ? -x : x, 0.02, 0.4 + (i + 1) * (end - 0.5) / 6), 0.026, cream, arm, 8);
    const w = mesh(new THREE.BoxGeometry(0.66, 0.5, 0.42, 1, 1, 1), iron, arm); w.position.set(0, 0.02, -0.98); mesh(new THREE.BoxGeometry(0.68, 0.12, 0.44), yellow, arm).position.set(0, 0.06, -0.98); rod(V(0, 0.2, 0), V(0, 1.02, 0), 0.05, cream, arm); mesh(new THREE.SphereGeometry(0.09, 16, 12), gold, arm).position.y = 1.06; rod(V(0, 1.0, 0), V(0, 0.08, end), 0.014, steel, arm, 6); rod(V(0, 1.0, 0), V(0, 0.2, -0.95), 0.014, steel, arm, 6);
    // The ring, its guard of wires, the motor.
    const ring = this.ring = new THREE.Group(); ring.position.set(0, -0.42, reach); arm.add(ring); mesh(lathe([[r + 0.02, -0.3], [r + 0.08, -0.36], [r + 0.16, -0.33], [r + 0.21, -0.2], [r + 0.22, 0.02], [r + 0.17, 0.22], [r + 0.1, 0.32], [r + 0.03, 0.31], [r, 0.2], [r - 0.02, 0], [r + 0.02, -0.3]], 72), red, ring); mesh(lathe([[r + 0.218, -0.11], [r + 0.232, -0.08], [r + 0.232, 0.05], [r + 0.214, 0.09]], 72), cream, ring);
    const wire = matte('#f4efe2'), W = new THREE.Group(); ring.add(W); for (const y of [-0.31, 0.29]) { for (let i = 1; i <= 4; i++) mesh(new THREE.TorusGeometry(0.2 + (r - 0.2) * i / 4.4, 0.014, 6, 56).rotateX(PI / 2), wire, W, false).position.y = y; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; rod(V(Math.cos(a) * 0.2, y, Math.sin(a) * 0.2), V(Math.cos(a) * (r + 0.03), y, Math.sin(a) * (r + 0.03)), 0.013, wire, W, 6).castShadow = false; } }
    mesh(lathe([[0, 0.24], [0.33, 0.24], [0.36, 0.3], [0.36, 0.62], [0.31, 0.7], [0.12, 0.74], [0, 0.74]], 32), iron, ring); for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.365, 0.02, 6, 32).rotateX(PI / 2), steel, ring).position.y = 0.34 + i * 0.075; rod(V(0, 0.44, -0.34), V(0, 0.44, -r * 0.6), 0.05, red, ring); mesh(lathe([[0, -0.42], [0.1, -0.4], [0.19, -0.33], [0.2, -0.28], [0, -0.28]], 24), yellow, ring);
    // Five broad blades, turned less toward the tips.
    const f = this.fan = new THREE.Group(); ring.add(f); const geo = new THREE.PlaneGeometry(1, 1, 12, 4), P = geo.attributes.position, C = new Float32Array(P.count * 3), c0 = new THREE.Color('#fff3d6'), c1 = new THREE.Color('#ff8a3a'); for (let i = 0; i < P.count; i++) { const u = P.getX(i) + 0.5, v = P.getY(i), c = (0.36 + 0.5 * Math.sin(PI * (0.12 + 0.72 * u))) * (r / 1.7), a = 0.86 - 0.5 * u, q = u > 0.84 ? c1 : c0; P.setXYZ(i, 0.17 + u * (r - 0.24), Math.sin(a) * v * c + 0.02 * Math.cos(v * PI), Math.cos(a) * v * c + 0.1 * u * u); C.set([q.r, q.g, q.b], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.computeVertexNormals(); const bm = matte('#ffffff', { vertexColors: true, side: THREE.DoubleSide }); for (let i = 0; i < 5; i++) mesh(geo, bm, f).rotation.y = i / 5 * TAU; mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 24), yellow, f).position.y = -0.05;
    this.blur = mesh(new THREE.CircleGeometry(r - 0.05, 48).rotateX(-PI / 2), matte('#fff1d2', { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), ring, false); this.set(1);
  }
  set(k) { this.k = this.goal = k; this.pose(); }
  pose() { this.arm.rotation.y = -this.aside * ease(this.k); }
  swing(k) { this.goal = k; }   // where it shall go; it takes about a second
  get over() { return this.k < 0.02; } get clear() { return this.k > 0.72; }
  update(dt, wind = 0) { const d = clamp(this.goal - this.k, -dt * 1.15, dt * 1.15); this.k += d; if (d) this.pose(); this.v += (wind - this.v) * (1 - Math.exp(-dt * 2.6)); this.fan.rotation.y -= this.v * 1.9 * dt; this.blur.material.opacity = 0.16 * clamp(this.v / 10, 0, 1); }
}

// A small motor cart full of hay that hurries to where something is going to fall. drive(goal, dt): on its own wheels, as fast as it can; ground(x): how high the grass is there.
export class HayCart {
  constructor(parent, { r = 1.6, h = 1.75, x = 0, z = 0 } = {}) {
    const g = this.g = new THREE.Group(), b = this.b = new THREE.Group(), { iron, gold } = metals(), wood = matte('#b5793f'), dark = matte('#8d5a2e'), blue = paint('#2f7fc4'), cream = paint('#f6f1e4'), red = paint('#d93a2b'); parent.add(g); g.position.set(x, 0, z); this.x = x; this.v = this.lean = this.lv = 0; this.wheels = []; b.position.y = 0.42; g.add(b);
    const L = 3.7, W = 2.3; for (let i = 0; i < 9; i++) mesh(new THREE.BoxGeometry(L / 9 - 0.03, 0.09, W), i % 2 ? wood : dark, b).position.set((i - 4) * L / 9, 0.4, 0); for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(L + 0.12, 0.2, 0.11), blue, b).position.set(0, 0.36, s * (W / 2)); mesh(new THREE.BoxGeometry(0.11, 0.2, W + 0.1), blue, b).position.set(s * L / 2, 0.36, 0); }
    for (const s of [-1, 1]) for (const z of [-0.9, -0.3, 0.3, 0.9]) { const p = mesh(new THREE.BoxGeometry(0.09, 0.95, 0.11), wood, b); p.position.set(s * (L / 2 - 0.02), 0.85, z); p.rotation.z = -s * 0.16; } for (const s of [-1, 1]) for (const y of [0.88, 1.18]) { const p = mesh(new THREE.BoxGeometry(0.07, 0.11, W + 0.06), wood, b); p.position.set(s * (L / 2 + 0.05 + (y - 0.85) * 0.16), y, 0); }
    // The motor in front, with two lamps and a chimney.
    mesh(new THREE.BoxGeometry(0.62, 0.5, 1.05), blue, b).position.set(-L / 2 - 0.4, 0.34, 0); mesh(new THREE.CylinderGeometry(0.525, 0.525, 0.62, 26, 1, false, 0, PI).rotateZ(PI / 2), cream, b).position.set(-L / 2 - 0.4, 0.5, 0); for (const z of [-0.34, 0.34]) { const q = mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.2, 20).rotateZ(PI / 2), gold, b); q.position.set(-L / 2 - 0.78, 0.44, z); mesh(new THREE.SphereGeometry(0.125, 16, 12), matte('#fff2b8', { emissive: '#ffe28a', emissiveIntensity: 0.6 }), b, false).position.set(-L / 2 - 0.86, 0.44, z); }
    this.pipe = V(-L / 2 - 0.3, 1.62, -0.24); mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 14), iron, b).position.set(-L / 2 - 0.3, 1.12, -0.24); mesh(lathe([[0.06, 0], [0.12, 0.12], [0.12, 0.16], [0.05, 0.1]], 16), red, b).position.set(-L / 2 - 0.3, 1.46, -0.24);
    this.hay = new Hay(b, { r, h, y: 0.42 }); this.top = 0.42 + 0.42 + h;
    for (const px of [-1.35, 1.35]) for (const s of [-1, 1]) { const q = new THREE.Group(); q.position.set(px, 0.46, s * (W / 2 + 0.2)); g.add(q); this.wheels.push(q); mesh(new THREE.TorusGeometry(0.42, 0.055, 10, 34), iron, q); mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 32), red, q); mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 16).rotateX(PI / 2), gold, q); for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.72, 0.05, 0.06).rotateZ(i / 4 * PI), cream, q); }
  }
  // How fast it goes at most, how hard it pulls. Gives the share of its strength it uses now (for smoke from the chimney).
  drive(goal, dt, { fast = 15, pull = 34 } = {}) { const n = Math.max(1, Math.ceil(dt / 0.012)), s = dt / n; let a = 0; for (let i = 0; i < n; i++) { const d = goal - this.x, want = clamp(Math.sign(d) * Math.sqrt(Math.abs(d) * pull * 1.1), -fast, fast), e = Math.abs(d) < 0.02 && Math.abs(this.v) < 0.3; if (e) { this.v *= 0.8; this.x += d * 0.2; a = 0; } else { a = clamp((want - this.v) / 0.05, -pull, pull); this.v += a * s; this.x += this.v * s; } this.lv += (-a * 0.3 - this.lean * 130 - this.lv * 8) * s; this.lean += this.lv * s; } return Math.abs(a) / pull; }
  update(dt, ground = null) { this.g.position.x = this.x; if (ground) this.g.position.y = ground(this.x); this.b.rotation.z = -this.lean * 1.2; for (const q of this.wheels) q.rotation.z = -this.x / 0.46; this.hay.update(dt); }
}
