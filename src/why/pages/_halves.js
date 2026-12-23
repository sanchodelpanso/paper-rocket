// Things for "Why throw half of the rocket away?": a window in the hull that shows how much fuel is left, the stripes and the rope of the rocket that is tied together, the springs that push two
// halves apart, and a fairground striker, a tower with lamps and two bells that is as high as the sky. Metres, made in code.
import * as THREE from 'three';
import { bell, lathe, matte, mesh, paint } from '../../garage/things.js';
import { metals } from '../props.js';
import { sign } from './_lawn.js';
import { clamp } from '../../sim/planet.js';

const PI = Math.PI, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const slot = (w, h, r) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; };

// A window in a tank, w × h, that looks along +z: a dark frame, dark behind, and the fuel, whose top is never still. set(0 … 1); shake: how wildly it splashes (1 while the engine burns).
export class Level {
  constructor(parent, { w = 0.62, h = 2.06, color = '#ff8a1e' } = {}) {
    const g = this.g = new THREE.Group(), out = slot(w + 0.26, h + 0.26, 0.24), N = this.N = 14; parent.add(g); this.w = w; this.h = h; this.k = this.goal = 1; this.t = Math.random() * 9; this.sw = this.sv = 0;
    out.holes.push(new THREE.Path(slot(w, h, 0.15).getPoints(6).reverse())); mesh(new THREE.ExtrudeGeometry(out, { depth: 0.2, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3, curveSegments: 6 }), paint('#33465c'), g).position.z = -0.16; mesh(new THREE.PlaneGeometry(w + 0.1, h + 0.1), matte('#1f2d3c', { emissive: '#1f2d3c', emissiveIntensity: 0.3 }), g, false).position.z = -0.012;
    const P = new Float32Array((N + 1) * 9), ix = []; for (let i = 0; i < N; i++) { const a = i * 3; ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); } const geo = new THREE.BufferGeometry(), C = new Float32Array((N + 1) * 9), body = new THREE.Color(color), top = new THREE.Color('#ffc65c'); geo.setAttribute('position', this.P = new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((N + 1) * 9).map((_, i) => i % 3 === 2 ? 1 : 0), 3));
    for (let i = 0; i <= N; i++) for (let j = 0; j < 3; j++) { const c = j === 2 ? top : body, o = (i * 3 + j) * 3; C[o] = c.r; C[o + 1] = c.g; C[o + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setIndex(ix); this.fuel = mesh(geo, matte('#ffffff', { vertexColors: true, emissive: color, emissiveIntensity: 0.34 }), g, false); this.fuel.frustumCulled = false; this.fuel.position.z = 0.004;
    const tick = matte('#e9f1f6', { emissive: '#e9f1f6', emissiveIntensity: 0.3 }); for (let i = 1; i < 4; i++) mesh(new THREE.PlaneGeometry(i === 2 ? 0.2 : 0.13, 0.035), tick, g, false).position.set(w / 2 - (i === 2 ? 0.1 : 0.065), (i / 4 - 0.5) * h, 0.012); const shine = new THREE.Mesh(new THREE.PlaneGeometry(0.05, h * 0.78), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.32, depthWrite: false })); shine.position.set(-w / 2 + 0.1, 0.05, 0.02); g.add(shine); this.pose();
  }
  set(k) { this.goal = k; } splash(v) { this.sv += v; }
  pose(wild = 0) { const { N, w, h } = this, A = this.P.array, y0 = -h / 2, l = clamp(this.k, 0, 1) * h, some = Math.min(1, l * 6); for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, y = Math.min(h, Math.max(0, l + some * (this.sw * u + wild * (0.026 * Math.sin(this.t * 13 + u * 5) + 0.018 * Math.sin(this.t * 21 - u * 9))))), x = u * w / 2, o = i * 9; A[o] = A[o + 3] = A[o + 6] = x; A[o + 1] = y0; A[o + 4] = y0 + Math.max(0, y - 0.07); A[o + 7] = y0 + y; } this.P.needsUpdate = true; }
  update(dt, wild = 0) { this.t += dt; this.k += clamp(this.goal - this.k, -dt * 1.6, dt * 0.9); const n = Math.max(1, Math.ceil(dt / 0.016)), s = dt / n; for (let i = 0; i < n; i++) { this.sv += (-this.sw * 60 - this.sv * 2.2) * s; this.sw += this.sv * s; } this.pose(wild); }
}

// Stripes like a barber's pole round a tank between y0 and y1, on a white sleeve of radius r.
export function stripes(parent, y0, y1, { r = 1.03, n = 3, turn = 0.42, wide = 0.5, color = '#2f7fd6' } = {}) {
  mesh(new THREE.CylinderGeometry(r - 0.006, r - 0.006, y1 - y0, 48, 1, true).translate(0, (y0 + y1) / 2, 0), paint('#f7f2e6'), parent, false); const M = 40, P = [], ix = []; let v = 0; for (let s = 0; s < n; s++) for (let i = 0; i <= M; i++) { const u = i / M, a0 = (s / n + u * turn) * TAU; for (let j = 0; j <= 6; j++) { const a = a0 + j / 6 * wide / n * TAU; P.push(Math.sin(a) * r, y0 + (y1 - y0) * u, Math.cos(a) * r); if (i < M && j < 6) ix.push(v, v + 1, v + 7, v + 1, v + 8, v + 7); v++; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); return mesh(g, paint(color, { side: THREE.DoubleSide }), parent, false);
}
// A rope wound round the hull at height y, with a big bow in front.
export function bow(parent, y, { r = 1.05, color = '#ffd24a' } = {}) {
  const g = new THREE.Group(), m = matte(color); g.position.y = y; parent.add(g); const P = Array.from({ length: 161 }, (_, i) => { const u = i / 160, a = u * TAU * 4; return V(Math.sin(a) * r, (u - 0.5) * 0.5, Math.cos(a) * r); }); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 260, 0.065, 8), m, g);
  const tube = (p, w = 0.075) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => V(...q))), 40, w, 8), m, g), z = r + 0.1; for (const s of [-1, 1]) { tube([[0, 0, z], [s * 0.34, 0.3, z + 0.1], [s * 0.72, 0.3, z + 0.02], [s * 0.74, 0.02, z], [s * 0.36, -0.06, z + 0.08], [0, 0, z + 0.02]]); tube([[0, 0, z], [s * 0.2, -0.26, z + 0.1], [s * 0.34, -0.62, z + 0.02], [s * 0.5, -0.86, z]]); } mesh(new THREE.SphereGeometry(0.15, 16, 12), m, g).position.set(0, 0, z + 0.05); return g;
}
// The springs under the joint: they stand on the lower half and push the upper one off. set(gap) in metres.
export class Springs {
  constructor(parent, y, { r = 0.8, n = 4, long = 0.75 } = {}) {
    const g = this.g = new THREE.Group(), { steel } = metals(), P = Array.from({ length: 97 }, (_, i) => { const u = i / 96, a = u * TAU * 5; return V(Math.cos(a) * 0.13, u, Math.sin(a) * 0.13); }), geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 180, 0.028, 6); g.position.y = y; parent.add(g); this.long = long; this.all = Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * TAU, m = mesh(geo, steel, g); m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); return m; }); this.k = 0.04; this.v = 0; this.set(0);
  }
  set(gap) { this.goal = clamp(gap, 0.04, this.long); }
  update(dt) { const n = Math.max(1, Math.ceil(dt / 0.01)), s = dt / n; for (let i = 0; i < n; i++) { this.v += ((this.goal - this.k) * 900 - this.v * 11) * s; this.k = clamp(this.k + this.v * s, 0.04, this.long * 1.5); } for (const m of this.all) { m.scale.y = this.k; m.visible = this.k > 0.06; } }
}

// The striker: a tower as high as `high` metres, with a row of lamps on either side and a bell over each row, all in the size of a map. grow(0 … 1): it shoots up out of the ground.
// light(side, h): the lamps of that side up to h; the bell rings (true once) when h reaches it. side: 0 left, 1 right.
export class Striker {
  constructor(parent, { high = 4000, at = 430, every = 250 } = {}) {
    const g = this.g = new THREE.Group(), { gold, iron } = metals(), cream = matte('#fff4de'), red = matte('#e2402f'), W = this.W = 112; parent.add(g); g.visible = false; this.high = high; this.k = 0;
    const box = (w, h, d, m, x, y, z = 0) => { const o = mesh(new THREE.BoxGeometry(w, h, d), m, g, false); o.position.set(x, y, z); return o; }; const top = high + 480; box(W * 2, top, 90, cream, 0, top / 2); for (const s of [-1, 1]) box(26, top, 104, red, s * W, top / 2); mesh(lathe([[0, 0], [300, 0], [300, 70], [230, 84], [214, 150], [130, 170], [0, 170]], 40), cream, g, false); for (let y = 500; y < high; y += 1000) box(W * 2 - 20, 50, 96, red, 0, y);
    for (let i = 1; i <= Math.round(high / 1000); i++) { const s = sign(`${i} km`, { w: 1.7 }); s.scale.setScalar(255); s.position.set(0, i * 1000, 66); g.add(s); }
    box(at * 2 + 190, 84, 90, red, 0, top); mesh(new THREE.SphereGeometry(84, 24, 16), gold, g, false).position.y = top + 110; this.bells = [-1, 1].map(s => { const h = new THREE.Group(); h.position.set(s * at, top - 40, 120); g.add(h); mesh(new THREE.CylinderGeometry(14, 14, 130, 10).translate(0, -65, 0), iron, h, false); const b = bell(236, '#f0b93e'); b.position.y = 40 - 480; h.add(b); return { h, a: 0, v: 0, hit: false }; });
    const n = this.n = Math.floor(high / every), geo = new THREE.SphereGeometry(40, 18, 12); this.every = every; this.off = new THREE.Color('#7a5c43'); this.on = new THREE.Color('#ffe98a'); this.rows = [-1, 1].map(s => { const I = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), n), M = new THREE.Matrix4(); for (let i = 0; i < n; i++) { I.setMatrixAt(i, M.makeTranslation(s * (W + 58), (i + 0.5) * every, 60)); I.setColorAt(i, this.off); } I.frustumCulled = false; g.add(I); return { I, lit: 0 }; });
  }
  grow(k) { this.goal = k; if (k && !this.g.visible) { this.k = 0.001; this.v = 0; this.g.visible = true; } }
  clear() { for (const r of this.rows) { r.lit = 0; for (let i = 0; i < this.n; i++) r.I.setColorAt(i, this.off); r.I.instanceColor.needsUpdate = true; } for (const b of this.bells) b.hit = false; }
  light(side, h, on) { const r = this.rows[side]; while (r.lit < this.n && h >= (r.lit + 0.5) * this.every) { r.I.setColorAt(r.lit++, this.on); r.I.instanceColor.needsUpdate = true; on?.(r.lit); } const b = this.bells[side]; if (!b.hit && h >= this.high) { b.hit = true; b.v = side ? 5.5 : -5.5; return true; } return false; }
  update(dt) { if (!this.g.visible) return; const n = Math.max(1, Math.ceil(dt / 0.01)), s = dt / n; for (let i = 0; i < n; i++) { this.v += (((this.goal || 0) - this.k) * 130 - this.v * 13) * s; this.k += this.v * s; for (const b of this.bells) { b.v += (-Math.sin(b.a) * 60 - b.v * 0.9) * s; b.a += b.v * s; } } if (!this.goal && this.k < 0.01) { this.g.visible = false; return; } this.g.scale.set(Math.min(1, this.k * 3), Math.max(0.001, this.k), Math.min(1, this.k * 3)); for (const b of this.bells) b.h.rotation.z = b.a; }
}
