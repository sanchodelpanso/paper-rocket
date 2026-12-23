// Rocket fuel you can look into: grey stuff with amber grains (fuel) and icy ones (oxygen) baked into one block, and the shapes that burn away.
//
//   fuelMaterial()   the stuff. A geometry of it needs an attribute aHot: 0 cold … 1 on fire
//   BoreBlock        a block with a round hole, cut open along the middle: its hole grows
//   EndGrain         a block seen from behind, with any core of sim/solidMotor.js: the fire's edge eats its way outward (or, without a hole, straight in)
//   Stick            a square stick that burns down from the top
import * as THREE from 'three';
import { GRAINS, R as RCM } from '../sim/solidMotor.js';

const PI = Math.PI, TAU = PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const RIM = 0.075;   // metres next to the fire that are scorched

// cell: the size of a grain's own room, metres
export function fuelMaterial({ cell = 0.055, color = '#8f949e' } = {}) {
  const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }), u = { uCell: { value: 1 / cell }, uGlow: { value: 1 } }; m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHot; varying float vHot; varying vec3 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = position; vHot = aHot;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying float vHot; varying vec3 vF; uniform float uCell, uGlow;
      vec3 fuH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      vec4 grains(vec3 p) {   // the nearest grain: its colour, and how much of this pixel it covers
        vec3 i = floor(p), f = p - i, o = step(0.5, f) * 2.0 - 1.0; float best = 9.0; vec3 at = vec3(0.0), q = vec3(0.0);
        for (int k = 0; k < 8; k++) { vec3 c = i + o * vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)), r = fuH(c + 17.0), d = p - (c + 0.5 + (r - 0.5) * 0.62); float l = length(d) / (0.36 + 0.20 * r.y); if (l < best) { best = l; at = r; q = d; } }
        float aa = length(fwidth(p)) * 0.9, icy = step(at.x, 0.52), l = best; if (icy > 0.5) { vec3 a = abs(q) / (0.34 + 0.19 * at.y); l = max(max(a.x, a.y), max(a.z, (a.x + a.y + a.z) * 0.66)); }
        vec3 c = mix(vec3(0.93, 0.52, 0.075), vec3(0.66, 0.87, 0.97), icy); c *= 0.86 + 0.26 * at.z; float w = aa * 3.4; return vec4(c, (1.0 - smoothstep(1.0 - w, 1.0, l)) * (1.0 - smoothstep(0.35, 0.9, aa)));
      }`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec4 g = grains(vF * uCell); float calm = smoothstep(0.35, 0.9, length(fwidth(vF * uCell)) * 0.9); diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.42, 0.42, 0.42), calm * 0.5), g.rgb, g.a); float ch = smoothstep(0.12, 0.62, vHot); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.30, 0.22, 0.20), ch); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float w = vHot + 0.05 * sin(vF.x * 61.0 + vF.y * 47.0) * sin(vF.z * 53.0 + vF.y * 39.0); vec3 e = mix(vec3(0.50, 0.07, 0.01), vec3(1.0, 0.33, 0.04), smoothstep(0.62, 0.74, w)); e = mix(e, vec3(1.0, 0.70, 0.18), smoothstep(0.78, 0.84, w)); e = mix(e, vec3(1.0, 0.94, 0.66), smoothstep(0.91, 0.95, w)); totalEmissiveRadiance += e * smoothstep(0.42, 0.60, w) * uGlow; }`);
  };
  m.customProgramCacheKey = () => 'solid-fuel'; return m;
}
const geo = (n, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aHot', new THREE.Float32BufferAttribute(new Float32Array(n), 1)); for (const a of Object.values(g.attributes)) a.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix); return g; };
const solid = (g, mat, parent) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent?.add(m); return m; };
class Pen {   // writes vertices one after another
  constructor(g) { this.g = g; this.p = g.attributes.position.array; this.n = g.attributes.normal.array; this.h = g.attributes.aHot.array; this.i = 0; }
  put(x, y, z, a, b, c, hot = 0) { const j = this.i * 3; this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.n[j] = a; this.n[j + 1] = b; this.n[j + 2] = c; this.h[this.i++] = hot; }
  done() { for (const a of Object.values(this.g.attributes)) a.needsUpdate = true; }
}
const grid = (ix, at, rows, cols, flip = false) => { for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = at + r * cols + c, b = a + 1, d = a + cols, e = d + 1; flip ? ix.push(a, d, b, b, d, e) : ix.push(a, b, d, b, e, d); } return at + rows * cols; };

// ---------- A block with a round hole, cut along its middle ----------
// It lies along x from 0 to len; the front half is cut away at z = 0. set(hole): hole(x) → [radius, on fire 0 … 1]
export class BoreBlock {
  constructor(parent, mat, { len = 0.5, R = 0.515, seg = 10, round = 18 } = {}) {
    Object.assign(this, { len, R, seg, round }); const S = seg + 1, C = round + 1, ix = []; let n = 0; n = grid(ix, n, S, 3); n = grid(ix, n, S, 3, true); n = grid(ix, n, S, C); n = grid(ix, n, 3, C); n = grid(ix, n, 3, C, true); n = grid(ix, n, 2, C, true); this.g = geo(n, ix); this.mesh = solid(this.g, mat, parent);
  }
  set(hole) {
    const { len, R, seg, round, g } = this, P = new Pen(g), H = []; let any = false; for (let i = 0; i <= seg; i++) { const q = hole(i / seg * len); q[0] = Math.min(q[0], R); if (q[0] < R - 0.004) any = true; H.push(q); } this.mesh.visible = any; if (!any) return;
    for (const s of [1, -1]) for (let i = 0; i <= seg; i++) { const [r, h] = H[i], x = i / seg * len; P.put(x, s * r, 0, 0, 0, 1, h); P.put(x, s * Math.min(R, r + RIM), 0, 0, 0, 1, 0); P.put(x, s * R, 0, 0, 0, 1, 0); }
    for (let i = 0; i <= seg; i++) { const [r, h] = H[i], x = i / seg * len; for (let k = 0; k <= round; k++) { const a = k / round * PI, c = Math.cos(a), s = Math.sin(a); P.put(x, r * c, -r * s, 0, -c, s, h * 0.86); } }
    for (const e of [0, 1]) { const [r, h] = H[e * seg], x = e * len, nx = e ? 1 : -1; for (const [q, w] of [[r, h], [Math.min(R, r + RIM), 0], [R, 0]]) for (let k = 0; k <= round; k++) { const a = k / round * PI; P.put(x, q * Math.cos(a), -q * Math.sin(a), nx, 0, 0, w); } }
    for (const x of [0, len]) for (let k = 0; k <= round; k++) { const a = k / round * PI; P.put(x, R * Math.cos(a), -R * Math.sin(a), 0, Math.cos(a), -Math.sin(a), 0); }
    P.done();
  }
}

// ---------- A block seen from behind ----------
// core: 'tube', 'star' or 'none' of sim/solidMotor.js · R: its radius in metres · long: how far it goes back. It looks along +z, its face lies in z = 0.
export class EndGrain {
  constructor(parent, mat, core, { R = 0.5, long = 0.6, n = 180 } = {}) {
    this.core = core; this.G = GRAINS[core]; this.R = R; this.long = long; this.n = n; this.k = R / RCM; const ix = [], C = n + 1; let v = 0; v = grid(ix, v, 3, C, true); if (this.G) v = grid(ix, v, 3, C, true); this.g = geo(v, ix); this.mesh = solid(this.g, mat, parent); this.r = new Float32Array(C); this.gone = false; this.set(0, 0);
  }
  angle(i) { return PI / 2 + i / this.n * TAU; }
  // b: how deep it has burned (cm of the grain) · hot: 0 cold … 1 on fire
  set(b, hot) {
    const { G, R, k, n, long, r } = this, P = new Pen(this.g); this.b = b; this.hot = hot; const C = n + 1;
    if (!G) { this.z = -Math.min(b * k, long); this.gone = b * k >= long - 0.004; this.mesh.visible = !this.gone; for (const q of [0.0, 0.62, 1]) for (let i = 0; i < C; i++) { const a = this.angle(i); r[i] = R; P.put(Math.cos(a) * R * q, Math.sin(a) * R * q, this.z, 0, 0, 1, hot); } P.done(); return; }
    let any = false; for (let i = 0; i < C; i++) { r[i] = i < n ? G.front(this.angle(i), b) * k : r[0]; if (r[i] < R - 0.002) any = true; } this.gone = !any; this.mesh.visible = any; this.z = 0;
    for (const w of [0, 1, 2]) for (let i = 0; i < C; i++) { const a = this.angle(i), q = w === 0 ? r[i] : w === 1 ? Math.min(R, r[i] + RIM) : R, left = r[i] < R - 0.002; P.put(Math.cos(a) * q, Math.sin(a) * q, 0, 0, 0, 1, w === 0 && left ? hot : 0); }
    for (const w of [0, 0.35, 1]) for (let i = 0; i < C; i++) { const a = this.angle(i), h = (i + n - 1) % n, j = (i + 1) % n, x0 = Math.cos(this.angle(h)) * r[h], y0 = Math.sin(this.angle(h)) * r[h], x1 = Math.cos(this.angle(j)) * r[j], y1 = Math.sin(this.angle(j)) * r[j], l = Math.hypot(x1 - x0, y1 - y0) || 1; P.put(Math.cos(a) * r[i], Math.sin(a) * r[i], -w * long, -(y1 - y0) / l, (x1 - x0) / l, 0, r[i] < R - 0.002 ? hot * (0.86 - 0.2 * w) : 0); }
    P.done();
  }
}

// ---------- A stick that burns down ----------
// It stands on (0, 0, 0). set(top, hot): how tall it still is, and how hot its top.
export class Stick {
  constructor(parent, mat, { w = 0.2, h = 0.62, round = 0.045 } = {}) {
    this.w = w; this.h = h; const O = this.o = [], q = w / 2 - round; for (let c = 0; c < 4; c++) for (let i = 0; i <= 5; i++) { const a = c * PI / 2 + i / 5 * PI / 2, cx = (c === 0 || c === 3 ? 1 : -1) * q, cz = (c < 2 ? 1 : -1) * q; O.push([cx + Math.cos(a) * round, cz + Math.sin(a) * round, Math.cos(a), Math.sin(a)]); } O.push(O[0]);
    const ix = []; let v = grid(ix, 0, 5, O.length, true); v = grid(ix, v, 3, O.length, true); this.g = geo(v, ix); this.mesh = solid(this.g, mat, parent); this.set(h, 0);
  }
  set(top, hot) {
    this.top = top; this.mesh.visible = top > 0.012; const P = new Pen(this.g), O = this.o, sag = i => hot * 0.012 * Math.sin(i * 1.7);
    for (const [k, h] of [[0, 0], [Math.max(0.3, 1 - 0.14 / Math.max(top, 0.05)), 0], [Math.max(0.6, 1 - 0.05 / Math.max(top, 0.05)), hot * 0.55], [1 - 0.012 / Math.max(top, 0.05), hot], [1, hot]]) O.forEach(([x, z, a, b], i) => { const s = k === 1 ? 0.94 : 1; P.put(x * s, Math.max(0, k * top + (k > 0.99 ? sag(i) : 0)), z * s, a, k === 1 ? 0.5 : 0, b, h); });
    for (const q of [1, 0.5, 0]) O.forEach(([x, z], i) => P.put(x * 0.94 * q, top + sag(i) * q + hot * 0.02 * (1 - q), z * 0.94 * q, x * 0.6, 1, z * 0.6, hot)); P.done();
  }
}
