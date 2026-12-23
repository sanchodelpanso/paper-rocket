// Lines for the "Why?" pages: paths, rings and dashed plans, drawn as clean brush strokes in an Overlay (garage/air.js), so they stay crisp in
// both looks and hide behind solid things. Points are in the page's frame; w is half the width in metres of the world, px the least width on screen.
import * as THREE from 'three';

export class Trail {
  // dash: length of a dash in the page's units (0: a solid line) · fade: over what length the tail of a growing path fades · flow: dashes run along (units a second)
  constructor(fx, { color = '#ffffff', w = 40, px = 1.7, max = 900, dash = 0, fade = 0, alpha = 1, order = 2, flow = 0 } = {}) {
    this.max = max; this.n = 0; this.len = 0; this.flow = flow; this.P = new Float32Array(max * 6); this.T = new Float32Array(max * 6); const S = new Float32Array(max * 2), L = this.L = new Float32Array(max * 2), idx = new Uint32Array((max - 1) * 6);
    for (let i = 0; i < max; i++) { S[i * 2] = -1; S[i * 2 + 1] = 1; if (i < max - 1) { const a = i * 2, j = i * 6; idx[j] = a; idx[j + 1] = a + 1; idx[j + 2] = a + 2; idx[j + 3] = a + 1; idx[j + 4] = a + 3; idx[j + 5] = a + 2; } }
    const g = this.g = new THREE.BufferGeometry(), dyn = (a, n) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', dyn(this.P, 3)); g.setAttribute('aT', dyn(this.T, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 1)); g.setAttribute('aL', dyn(L, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    this.u = { uPx: { value: px }, uW: { value: w }, uCol: { value: new THREE.Color(color).convertLinearToSRGB() }, uA: { value: alpha }, uDash: { value: dash }, uFade: { value: fade }, uEnd: { value: 0 }, uRun: { value: 0 } };
    this.mesh = new THREE.Mesh(g, fx.material(`in vec3 aT; in float aS, aL; uniform float uW; out float vS, vL, vThin;
      /*ribbon*/
      void main() { ribbon(position, aT, aS, uW); vS = aS; vL = aL; vThin = thin; }`, `in float vS, vL, vThin; uniform vec3 uCol; uniform float uA, uDash, uFade, uEnd, uRun;
      void main() { float a = uA * mix(0.35, 1.0, vThin) * smoothstep(1.0, 0.55, abs(vS)) * seen(); if (uDash > 0.0) a *= smoothstep(0.32, 0.27, abs(fract((vL - uRun) / uDash) - 0.5)); if (uFade > 0.0) a *= clamp(1.0 - (uEnd - vL) / uFade, 0.0, 1.0); if (a < 0.01) discard; col = shown(uCol, a); }`, this.u));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  color(c) { this.u.uCol.value.set(c).convertLinearToSRGB(); return this; }
  get alpha() { return this.u.uA.value; } set alpha(v) { this.u.uA.value = v; this.mesh.visible = v > 0.004; }
  put(i, x, y, z) { const j = i * 6, P = this.P; P[j] = P[j + 3] = x; P[j + 1] = P[j + 4] = y; P[j + 2] = P[j + 5] = z; if (i) { const k = j - 6, l = Math.hypot(x - P[k], y - P[k + 1], z - P[k + 2]); this.L[i * 2] = this.L[i * 2 + 1] = this.L[i * 2 - 1] + l; } else this.L[0] = this.L[1] = 0; }
  aim(i) { const n = this.n, a = Math.max(0, i - 1) * 6, b = Math.min(n - 1, i + 1) * 6, P = this.P, T = this.T, j = i * 6; for (let c = 0; c < 3; c++) T[j + c] = T[j + 3 + c] = P[b + c] - P[a + c]; }
  sync() { const at = this.g.attributes; at.position.needsUpdate = at.aT.needsUpdate = at.aL.needsUpdate = true; this.g.setDrawRange(0, Math.max(0, this.n - 1) * 6); this.len = this.n ? this.L[this.n * 2 - 1] : 0; this.u.uEnd.value = this.len; }
  clear() { this.n = 0; this.sync(); return this; }
  // The next place of something that moves; places closer than `gap` to the last fixed one only move the end.
  add(x, y, z, gap = 0) {
    const n = this.n; if (n > 1) { const j = (n - 2) * 6; if (Math.hypot(x - this.P[j], y - this.P[j + 1], z - this.P[j + 2]) < gap) { this.put(n - 1, x, y, z); this.aim(n - 1); this.sync(); return this; } }
    if (n >= this.max) { this.P.copyWithin(0, 12); this.n = this.max - 2; for (let i = 0; i < this.n; i++) this.put(i, this.P[i * 6], this.P[i * 6 + 1], this.P[i * 6 + 2]); for (let i = 0; i < this.n; i++) this.aim(i); }
    this.put(this.n++, x, y, z); if (this.n > 1) this.aim(this.n - 2); this.aim(this.n - 1); this.sync(); return this;
  }
  // A whole line at once: [[x, y, z], …]
  set(points) { this.n = Math.min(this.max, points.length); for (let i = 0; i < this.n; i++) this.put(i, points[i][0], points[i][1], points[i][2] || 0); for (let i = 0; i < this.n; i++) this.aim(i); this.sync(); return this; }
  // The first n points of it only (a line that draws itself).
  upTo(k) { this.g.setDrawRange(0, Math.max(0, Math.round((this.n - 1) * k)) * 6); }
  update(dt) { if (this.flow) this.u.uRun.value += this.flow * dt; }
  dispose() { this.g.dispose(); this.mesh.material.dispose(); }
}

// Points of a circle in the picture's plane (z = 0), from the top, clockwise.
export const circle = (r, n = 180, x = 0, y = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2; return [x + Math.sin(a) * r, y + Math.cos(a) * r, 0]; });

// ---------- A body on its way round a planet (page's units: km; speeds in m/s) ----------
// o: { x, y, vx, vy } in km and m/s round the middle at (0, 0). gm in m³/s². One leapfrog step of h seconds, with an extra push ax, ay (m/s²).
export function fall(o, gm, h, ax = 0, ay = 0) {
  const pull = () => { const x = o.x * 1000, y = o.y * 1000, r2 = x * x + y * y, g = -gm / (r2 * Math.sqrt(r2)); return [x * g + ax, y * g + ay]; }; let [a, b] = pull(); o.vx += a * h / 2; o.vy += b * h / 2; o.x += o.vx * h / 1000; o.y += o.vy * h / 1000; [a, b] = pull(); o.vx += a * h / 2; o.vy += b * h / 2; return o;
}
// The path from here on: an ellipse round the middle. → { a, e, lo, hi (km from the middle), at(θ) → point, way: +1 clockwise (to the right at the top) }
export function pathOf(o, gm) {
  const x = o.x * 1000, y = o.y * 1000, r = Math.hypot(x, y), v2 = o.vx * o.vx + o.vy * o.vy, rv = x * o.vx + y * o.vy, ex = (v2 / gm - 1 / r) * x - rv / gm * o.vx, ey = (v2 / gm - 1 / r) * y - rv / gm * o.vy, e = Math.hypot(ex, ey), a = 1 / (2 / r - v2 / gm), h = x * o.vy - y * o.vx, p = h * h / gm, w = e > 1e-6 ? Math.atan2(ey, ex) : 0;
  return { a: a / 1000, e, lo: p / (1 + e) / 1000, hi: e < 1 ? p / (1 - e) / 1000 : Infinity, w, way: h < 0 ? 1 : -1, r: th => p / (1 + e * Math.cos(th - w)) / 1000, at(th) { const q = p / (1 + e * Math.cos(th - w)) / 1000; return [Math.cos(th) * q, Math.sin(th) * q, 0]; } };
}
