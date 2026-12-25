// A round parachute as real cloth: points joined by threads that cannot stretch, sixteen strings down to the load. Where there is air it presses the
// cloth out from inside and it opens by itself; where there is none it stays the limp bundle it was. Metres; the load hangs under it and is moved by
// the page (load: where its eyelet is), the cloth follows.
import * as THREE from 'three';
import { matte, mesh } from '../garage/things.js';

const N = 16, M = 9, TAU = Math.PI * 2, STEP = 1 / 120;

export class Canopy {
  // arc: length of the cloth from the top to the rim, r: how round it is cut, strings: their length
  constructor(parent, { arc = 2.6, r = 1.75, strings = 2.5, colors = ['#e2402f', '#fff4de'], string = '#fff4de' } = {}) {
    const n = 1 + N * M; Object.assign(this, { n, arc, r, len: strings, p: new Float32Array(n * 3), q: new Float32Array(n * 3), nor: new Float32Array(n * 3), load: new THREE.Vector3(), hook: null, wind: [0, 0], open: 0, acc: 0, t: 0, floor: 0, thick: 0.15, box: null, C: [] });
    const at = (k, i) => k ? 1 + (k - 1) * N + (i % N + N) % N : 0, seg = arc / M; this.at = at;
    for (let k = 1; k <= M; k++) for (let i = 0; i < N; i++) { const s = k * seg, c = TAU * r * Math.sin(s / r) / N; this.C.push([at(k - 1, i), at(k, i), seg, 0.55], [at(k, i), at(k, i + 1), c, 0]); if (k > 1) this.C.push([at(k - 1, i), at(k, i + 1), Math.hypot(seg, c) * 1.02, 0]); }
    // Drawn gore by gore, so the colours meet in a clean seam.
    const geo = this.geo = new THREE.BufferGeometry(), V = N * 2 * (M + 1), P = new Float32Array(V * 3), Q = new Float32Array(V * 3), K = new Float32Array(V * 3), ix = [], src = this.src = new Uint16Array(V), cs = colors.map(c => new THREE.Color(c)); let v = 0;
    for (let i = 0; i < N; i++) for (let k = 0; k <= M; k++) for (const j of [0, 1]) { const c = cs[k === M ? 0 : i % cs.length]; K.set([c.r, c.g, c.b], v * 3); src[v] = at(k, i + j); if (k < M) { const a = v; if (!j) ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } v++; }
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); geo.setAttribute('color', new THREE.BufferAttribute(K, 3)); geo.setIndex(ix); this.m = mesh(geo, matte('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), parent); this.m.frustumCulled = false;
    this.lines = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 5).translate(0, 0.5, 0), matte(string), N); this.lines.frustumCulled = false; this.lines.castShadow = false; parent.add(this.lines); this.M4 = new THREE.Matrix4(); this.Q4 = new THREE.Quaternion(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1); this.up = new THREE.Vector3(0, 1, 0);
  }
  // Hang it up as a loose bundle: hook at the top, load below.
  hang(hook, load) { this.hook = hook.clone(); this.load.copy(load); const p = this.p, seg = this.arc / M; p.set([hook.x, hook.y, hook.z], 0); for (let k = 1; k <= M; k++) for (let i = 0; i < N; i++) { const a = i / N * TAU, w = (0.07 + 0.05 * k) * (i % 2 ? 1 : 0.45) + 0.02 * Math.sin(i * 5.1 + k), o = this.at(k, i) * 3; p[o] = hook.x + Math.cos(a) * w; p[o + 1] = hook.y - k * seg * 0.985; p[o + 2] = hook.z + Math.sin(a) * w; } this.q.set(p); for (let i = 0; i < 200; i++) this.step(1.62, 0, 0.97); this.draw(); }
  release() { this.hook = null; }
  normals() { const { p, nor } = this; nor.fill(0); for (let k = 0; k < M; k++) for (let i = 0; i < N; i++) { const a = this.at(k, i) * 3, b = this.at(k + 1, i) * 3, c = this.at(k + 1, i + 1) * 3, d = this.at(k, i + 1) * 3; for (const [x, y, z] of k ? [[a, b, c], [a, c, d]] : [[a, b, c]]) { const ux = p[y] - p[x], uy = p[y + 1] - p[x + 1], uz = p[y + 2] - p[x + 2], vx = p[z] - p[x], vy = p[z + 1] - p[x + 1], vz = p[z + 2] - p[x + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const e of [x, y, z]) { nor[e] -= nx; nor[e + 1] -= ny; nor[e + 2] -= nz; } } } for (let i = 0; i < this.n; i++) { const o = i * 3, l = Math.hypot(nor[o], nor[o + 1], nor[o + 2]) || 1; nor[o] /= l; nor[o + 1] /= l; nor[o + 2] /= l; } }
  // g: gravity, air: 0 … 1
  step(g, air, damp = 0.9995) {
    const { p, q, nor, load, hook, n } = this, h = STEP, h2 = h * h; this.t += h; if (air > 0) this.normals(); let fall = 0; for (let i = 0; i < N; i++) { const o = this.at(M, i) * 3 + 1; fall += (q[o] - p[o]) / h / N; } this.fall = fall; const push = air * Math.min(60, 24 * Math.max(0, fall) ** 2), k = air ? Math.exp(-h * 1.6 * air) : damp;
    for (let i = 0; i < n; i++) { const o = i * 3, vx = (p[o] - q[o]) * k, vy = (p[o + 1] - q[o + 1]) * k, vz = (p[o + 2] - q[o + 2]) * k; q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2]; let ax = 0, ay = -g, az = 0; if (air > 0) { const w = push * (1 + 0.22 * Math.sin(this.t * 7 + i * 1.7)), vn = (vx * nor[o] + vy * nor[o + 1] + vz * nor[o + 2]) / h, d = -vn * Math.min(12, Math.abs(vn) * 5) * air; ax += nor[o] * (w + d) + this.wind[0] * air; ay += nor[o + 1] * (w + d); az += nor[o + 2] * (w + d) + this.wind[1] * air; } p[o] += vx + ax * h2; p[o + 1] += vy + ay * h2; p[o + 2] += vz + az * h2; }
    const B = this.box, F = this.floor + 0.03, T = this.thick, T2 = T * T;
    // The cloth cannot pass through itself: a heap of it keeps some body.
    for (let a = 1 + N; a < n; a++) { const i = a * 3, x = p[i], y = p[i + 1], z = p[i + 2]; for (let b = a + 1; b < n; b++) { const j = b * 3, dy = p[j + 1] - y; if (dy > T || dy < -T) continue; const dx = p[j] - x, dz = p[j + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= T2 || d2 < 1e-9) continue; const d = Math.sqrt(d2), f = (T - d) / d * 0.22, fx = dx * f, fy = dy * f, fz = dz * f; p[i] -= fx; p[i + 1] -= fy; p[i + 2] -= fz; p[j] += fx; p[j + 1] += fy; p[j + 2] += fz; } }
    for (let it = 0; it < 9; it++) {
      for (const [a, b, l, min] of this.C) { const i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.hypot(dx, dy, dz) || 1e-6, want = d > l ? l : d < l * min ? l * min : 0; if (!want) continue; const f = (d - want) / d * 0.5; p[i] += dx * f; p[i + 1] += dy * f; p[i + 2] += dz * f; p[j] -= dx * f; p[j + 1] -= dy * f; p[j + 2] -= dz * f; }
      for (let i = 0; i < N; i++) { const o = this.at(M, i) * 3, dx = p[o] - load.x, dy = p[o + 1] - load.y, dz = p[o + 2] - load.z, d = Math.hypot(dx, dy, dz) || 1e-6; if (d > this.len) { const f = this.len / d; p[o] = load.x + dx * f; p[o + 1] = load.y + dy * f; p[o + 2] = load.z + dz * f; } }
      if (hook) { p[0] = hook.x; p[1] = hook.y; p[2] = hook.z; }
    }
    for (let i = 0; i < n; i++) { const o = i * 3; if (p[o + 1] < F) { p[o + 1] = F; q[o] += (p[o] - q[o]) * 0.5; q[o + 2] += (p[o + 2] - q[o + 2]) * 0.5; q[o + 1] = F; } if (B) { const x = p[o] - B.x, y = p[o + 1] - B.y, z = p[o + 2], w = B.w + 0.05; if (Math.abs(x) < w && Math.abs(z) < w && y < B.h + 0.05 && y > -0.1) { const up = B.h + 0.05 - y, sx = w - Math.abs(x), sz = w - Math.abs(z); if (up < sx && up < sz) { p[o + 1] = q[o + 1] = B.y + B.h + 0.05; q[o] += (p[o] - q[o]) * 0.4; q[o + 2] += (p[o + 2] - q[o + 2]) * 0.4; } else if (sx < sz) p[o] = B.x + Math.sign(x || 1) * w; else p[o + 2] = Math.sign(z || 1) * w; } } }
  }
  update(dt, g, air) { this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= STEP) { this.acc -= STEP; this.step(g, air); } let r = 0, cx = 0, cz = 0, cy = 0; const p = this.p; for (let i = 0; i < N; i++) { const o = this.at(M, i) * 3; cx += p[o] / N; cy += p[o + 1] / N; cz += p[o + 2] / N; } for (let i = 0; i < N; i++) { const o = this.at(M, i) * 3; r += Math.hypot(p[o] - cx, p[o + 2] - cz) / N; } this.open = Math.min(1, r / (this.r * Math.sin(this.arc / this.r))); this.mid = [cx, cy, cz]; this.draw(this.acc / STEP); }
  // k: how far the picture lies between the last two steps (q, p)
  draw(k = 1) {
    this.normals(); const { nor, src } = this, p = this.seen ||= new Float32Array(this.p.length), P0 = this.p, Q0 = this.q; for (let i = 0; i < p.length; i++) p[i] = Q0[i] + (P0[i] - Q0[i]) * k; const P = this.geo.attributes.position, Q = this.geo.attributes.normal; for (let i = 0; i < src.length; i++) { const o = src[i] * 3; P.setXYZ(i, p[o], p[o + 1], p[o + 2]); Q.setXYZ(i, nor[o], nor[o + 1], nor[o + 2]); } P.needsUpdate = Q.needsUpdate = true;
    for (let i = 0; i < N; i++) { const o = this.at(M, i) * 3; this.a.copy(this.load); this.b.set(p[o], p[o + 1], p[o + 2]).sub(this.a); const l = this.b.length() || 0.01; this.Q4.setFromUnitVectors(this.up, this.b.divideScalar(l)); this.s.set(1, l, 1); this.lines.setMatrixAt(i, this.M4.compose(this.a, this.Q4, this.s)); } this.lines.instanceMatrix.needsUpdate = true;
  }
}
