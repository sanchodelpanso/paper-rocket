// The test piece of "Why fly with the flat side first?": a steel cone as big as a capsule, with the same bare steel on its point and on its flat side, a window, and an ice
// lolly inside. One outline serves for everything: the gas that flows round it (_gas.js), the heat of its wall and the picture. It follows from how far the point has
// melted (melt 0 … 1) and how much it droops. Metres; x runs along its axis from the flat side to the point, it is turned about z in the page's plane by the angle a (0: the
// point looks into the stream, which comes from +x; π: the flat side does). ψ goes round the axis: 0 up, π/2 toward the viewer.
import * as THREE from 'three';
import { lathe, matte, mesh, paint } from '../../garage/things.js';
import { clamp, smooth } from '../../sim/planet.js';

const PI = Math.PI, SLOPE = Math.atan(1 / 2.1), SA = Math.sin(SLOPE), CA = Math.cos(SLOPE), EDGE = 0.1, X0 = -0.7 + EDGE * SA, R0 = 1 - EDGE + EDGE * CA, APEX = X0 + R0 * CA / SA, line = x => R0 - (x - X0) * SA / CA, mix = (a, b, k) => a + (b - a) * k;
const WIN = [-0.5, -0.31, -0.12, 0.07, 0.26, 0.46], M = 25, K = 48, KA = 5, KB = 19, J0 = 11, J1 = 16, WALL = 0.075, WARM = 1118;   /* window: stations J0 … J1, ψ from KA to KB · WARM: heat (K) of the flat side's middle */
export const CORNERS = 2 * M - 2;
// Flat tones for glowing steel by its heat in °C, the same as for the fire.
export const GLOW_GLSL = 'vec4 steel(float c) { float w = max(fwidth(c), 6.0); vec3 k = mix(vec3(0.62, 0.13, 0.11), vec3(0.90, 0.27, 0.14), smoothstep(-w, w, c - 800.0)); k = mix(k, vec3(1.0, 0.57, 0.20), smoothstep(-w, w, c - 980.0)); k = mix(k, vec3(1.0, 0.84, 0.40), smoothstep(-w, w, c - 1170.0)); k = mix(k, vec3(1.0, 0.98, 0.88), smoothstep(-w, w, c - 1380.0)); return vec4(k, smoothstep(540.0, 660.0, c) * mix(0.74, 0.97, smoothstep(780.0, 990.0, c))); }';

export class Cone {
  constructor(L, tilt) {
    this.L = L; this.g = L.add(new THREE.Group()); this.g.rotation.x = -tilt; this.spin = new THREE.Group(); this.g.add(this.spin); this.tilt = tilt; this.a = 0; this.melt = 0; this.droop = 0; this.top = 20; this.hot = [new Float32Array(M).fill(20), new Float32Array(M).fill(20)];
    for (const k of ['X', 'R', 'cx', 'cy', 'nx', 'ny']) this[k] = new Float32Array(M); this.out = Array.from({ length: CORNERS }, () => [0, 0]);
    // ---------- The outer skin, with a hole for the window ----------
    const W = K + 1, P = this.P = new Float32Array(M * W * 3), pos = this.pos = new THREE.BufferAttribute(P, 3), nor = this.nor = new THREE.BufferAttribute(new Float32Array(M * W * 3), 3), quads = (a, b) => { const ix = []; for (let j = a; j < b; j++) for (let k = 0; k < K; k++) { if (j >= J0 && j < J1 && k >= KA && k < KB) continue; const p = j * W + k; ix.push(p, p + 1, p + W, p + 1, p + W + 1, p + W); } return ix; }, skin = (a, b, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setIndex(quads(a, b)); const o = mesh(g, m, this.spin); o.frustumCulled = false; return o; };
    this.full = new THREE.BufferGeometry(); this.full.setAttribute('position', pos); this.full.setIndex(quads(0, M - 1)); this.shape(); const steel = paint('#b4bfca', { roughness: 0.38 }), cream = paint('#f4ecd9'), red = paint('#dc3b2c'); skin(0, 10, steel); skin(10, 11, red); skin(11, 16, cream); skin(16, 17, red); skin(17, 24, steel);
    // ---------- Inside: a lined cabin that ends in front of the solid point ----------
    const I = [[-0.7, 0], [-0.7, 0.5], [-0.7, line(-0.7) - WALL / CA], ...WIN.map(x => [x, line(x) - WALL / CA]), [0.5, line(0.5) - WALL / CA], [0.5, 0]], Q = [], qi = []; I.forEach(([x, r]) => { for (let k = 0; k <= K; k++) { const q = k / K * 2 * PI; Q.push(x, r * Math.cos(q), r * Math.sin(q)); } }); for (let j = 0; j < I.length - 1; j++) for (let k = 0; k < K; k++) { if (j >= 3 && j < 8 && k >= KA && k < KB) continue; const p = j * W + k; qi.push(p, p + W, p + 1, p + 1, p + W, p + W + 1); }
    const lining = new THREE.BufferGeometry(); lining.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); lining.setIndex(qi); lining.computeVertexNormals(); mesh(lining, matte('#5b93a8', { emissive: '#5b93a8', emissiveIntensity: 0.22 }), this.spin);
    // The wall's thickness round the hole, and a red frame on it.
    const at = (x, r, k) => { const q = k / K * 2 * PI; return new THREE.Vector3(x, r * Math.cos(q), r * Math.sin(q)); }, rim = [], ri = [], ring = []; for (let j = 0; j < 5; j++) ring.push([WIN[j], KA]); for (let k = KA; k < KB; k++) ring.push([WIN[5], k]); for (let j = 5; j > 0; j--) ring.push([WIN[j], KB]); for (let k = KB; k > KA; k--) ring.push([WIN[0], k]);
    ring.forEach(([x, k], i) => { const a = at(x, line(x), k), b = at(x, line(x) - WALL / CA, k); rim.push(...a, ...b); const p = i * 2, q = (i + 1) % ring.length * 2; ri.push(p, q, p + 1, p + 1, q, q + 1); }); const cut = new THREE.BufferGeometry(); cut.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3)); cut.setIndex(ri); cut.computeVertexNormals(); mesh(cut, matte('#e9d9b4', { side: THREE.DoubleSide }), this.spin);
    const path = []; for (const [i, j, k0, k1] of [[0, 5, KA, KA], [5, 5, KA, KB], [5, 0, KB, KB], [0, 0, KB, KA]]) for (let n = 1; n < 9; n++) { const u = n / 9, x = mix(WIN[i], WIN[j], u); path.push(at(x, line(x) + 0.008, mix(k0, k1, u))); } mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, true, 'centripetal'), 140, 0.036, 8, true), red, this.spin);
    const nail = new THREE.SphereGeometry(0.026, 8, 6), nails = new THREE.InstancedMesh(nail, steel, 24), T = new THREE.Matrix4(); for (let i = 0; i < 24; i++) nails.setMatrixAt(i, T.setPosition(at(-0.58, line(-0.58) + 0.006, i * 2 + 1))); this.spin.add(nails);
    // Two strokes of light on the pane.
    const glint = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }), pane = (u0, u1) => { const p = [], ix = []; for (let i = 0; i <= 10; i++) { const k = mix(KA + 1.2, KB - 2.5, i / 10), x = mix(u0, u0 + 0.36, i / 10); for (const e of [0, u1]) { const X = Math.min(0.42, Math.max(-0.46, x + e)); p.push(...at(X, line(X) - 0.02, k)); } if (i) { const q = i * 2; ix.push(q - 2, q - 1, q, q - 1, q + 1, q); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const o = mesh(g, glint, this.spin, false); o.renderOrder = 3; return o; }; pane(-0.36, 0.1); pane(-0.2, 0.035);
    // ---------- On board ----------
    const lolly = this.ice = new THREE.Group(), base = -0.42, bit = (h0, h1, r0, r1, color, nose) => { const p = [[0, h0], [r0 * 0.86, h0], [r0, h0 + 0.025], [r1, h1 - 0.03], [r1 * 0.88, h1]]; if (nose) { p.length = 3; for (let i = 0; i <= 8; i++) { const q = i / 8 * PI / 2; p.push([Math.max(0, r1 * Math.cos(q)), h1 - r1 * 1.05 + r1 * 1.05 * Math.sin(q)]); } } else p.push([0, h1]); return mesh(lathe(p, 26).rotateZ(-PI / 2), paint(color, { emissive: color, emissiveIntensity: 0.16, roughness: 0.3 }), lolly); };
    bit(0, 0.25, 0.2, 0.215, '#57cfa3'); bit(0.25, 0.51, 0.215, 0.205, '#ffd23f'); bit(0.51, 0.86, 0.205, 0.19, '#ff5a86', true); lolly.position.x = base; lolly.scale.z = 0.72; this.spin.add(lolly); mesh(new THREE.BoxGeometry(0.34, 0.1, 0.045).translate(base - 0.13, 0, 0), paint('#e9c48b'), this.spin); mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.12, 20).rotateZ(-PI / 2).translate(-0.64, 0, 0), steel, this.spin);
    this.pool = mesh(new THREE.SphereGeometry(1, 22, 14), paint('#f58a9b', { emissive: '#f58a9b', emissiveIntensity: 0.16, roughness: 0.2 }), this.spin, false); this.pool.visible = false; this.slosh = -0.6; this.ice.updateMatrix();
    // The glow of hot steel: the skin once more, in the overlay, so that it shines the same in either look.
    const g = this.full; this.heat = new THREE.BufferAttribute(new Float32Array(M * W), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aHot', this.heat); const m = L.fx.material(`in float aHot; out float vHot; out vec3 vP; void main() { vHot = aHot; vP = position; vec3 transformed = position;
      #include <project_vertex>
      }`, `in float vHot; in vec3 vP; ${GLOW_GLSL} float onTop() { if (uOver < 0.5) return 1.0; float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r; return step(eyeZ(gl_FragCoord.z) - 0.045, eyeZ(d)); }
      void main() { vec4 g = steel(vHot + 26.0 * sin(vP.x * 23.0 + sin(vP.y * 9.0) * 2.0) * sin(vP.y * 17.0 + vP.z * 13.0)); if (g.a < 0.01) discard; float a = g.a * onTop(); if (a < 0.01) discard; col = shown(g.rgb, a); }`, {}, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.FrontSide });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 1; this.glow = L.fx.add({ mesh: o, update() {}, dispose() { g.dispose(); m.dispose(); } }); this.lolly(1); this.turn(PI / 2);
  }
  // The outline from the state of the point: 25 stations from the middle of the flat side over its edge and along the flank to the tip.
  shape() {
    const { X, R, cx, cy, nx, ny, P, melt: m, droop: d } = this, W = K + 1, rt = this.rt = 0.04 + 0.045 * m, x0 = APEX - 0.04 / SA, xc = x0 - 0.12 * smooth(0, 1, m), xt = this.xt = xc + rt, xa = xc + rt * SA, ya = rt * CA;
    for (let j = 0; j < M; j++) { let x, r; if (j < 7) { r = 0.9 * j / 6; x = -0.8 - 0.05 * (1 - (j / 6) ** 2); } else if (j < 11) { const a = PI - (PI / 2 + SLOPE) * (j - 6) / 4; x = -0.7 + EDGE * Math.cos(a); r = 0.9 + EDGE * Math.sin(a); } else if (j < 17) { x = WIN[j - 11]; r = line(x); } else if (j < 21) { const k = (j - 16) / 4; x = mix(WIN[5], xa, k); r = mix(line(WIN[5]), ya, k) * (1 + m * 0.2 * Math.sin(k * 7.5 + 0.4)); } else { const a = (PI / 2 - SLOPE) * (1 - (j - 20) / 4); x = xc + rt * Math.cos(a); r = rt * Math.sin(a); } X[j] = x; R[j] = r; }
    for (let j = 0; j < M; j++) { const l = xt - WIN[5], k = clamp((X[j] - WIN[5]) / l, 0, 1), s = -2 * d * k, q = Math.hypot(1, s); cx[j] = X[j] - d * d * 0.3 * l * k ** 3; cy[j] = -d * l * k * k; nx[j] = -s / q; ny[j] = 1 / q; const w = j > 16 ? m * 0.13 : 0; for (let i = 0; i <= K; i++) { const a = i / K * 2 * PI, r = R[j] * (1 + w * Math.max(0, Math.sin(a * 5 + j * 0.5))), c = Math.cos(a) * r, o = (j * W + i) * 3; P[o] = cx[j] + nx[j] * c; P[o + 1] = cy[j] + ny[j] * c; P[o + 2] = Math.sin(a) * r; } }
    this.pos.needsUpdate = true; const g = this.full, n = this.nor.array; if (!g.attributes.normal) g.setAttribute('normal', this.nor); g.computeVertexNormals(); for (let j = 0; j < M; j++) { const a = j * W * 3, b = a + K * 3; for (let i = 0; i < 3; i++) n[a + i] = n[b + i] = (n[a + i] + n[b + i]) / 2; } this.nor.needsUpdate = true; this.done = `${m.toFixed(3)} ${d.toFixed(3)}`;
  }
  turn(a, x = 0, y = 0) { this.a = a; this.spin.rotation.z = a; this.spin.position.set(x, y, 0); this.spin.updateMatrix(); this.g.updateMatrix(); this.glow.mesh.matrix.multiplyMatrices(this.g.matrix, this.spin.matrix); this.glow.mesh.matrixWorldNeedsUpdate = true; }
  // A point of the plane (metres; z toward the viewer) in the page's frame, and a point of the cone's axis (h: across it).
  place(x, y, z = 0, out = new THREE.Vector3()) { const c = Math.cos(this.tilt), s = Math.sin(this.tilt); return out.set(x, y * c + z * s, z * c - y * s); }
  on(x, h = 0, out) { const c = Math.cos(this.a), s = Math.sin(this.a), p = this.spin.position; return this.place(p.x + x * c - h * s, p.y + x * s + h * c, 0, out); }
  skin(side, j, out) { const q = (side ? -1 : 1) * this.R[j]; return this.on(this.cx[j] + this.nx[j] * q, this.cy[j] + this.ny[j] * q, out); }   // a place of its outline: side 0 the upper, 1 the lower, station j
  // Pushes a drop [x, y, …] that has come into the cone out to its nearer flank.
  out1(b) { const c = Math.cos(this.a), s = Math.sin(this.a), p = this.spin.position, X = b[0] - p.x, Y = (b[1] - p.y) / Math.cos(this.tilt), x = X * c + Y * s, y = Y * c - X * s, r = x < -0.8 || x > 1 ? 0 : line(x) + 0.04; if (Math.abs(y) >= r) return; const h = y < 0 ? -r : r; b[0] = p.x + x * c - h * s; b[1] = p.y + (x * s + h * c) * Math.cos(this.tilt); }
  tip(out) { const j = M - 1; return this.on(this.cx[j], this.cy[j], out); }
  // The corners of the outline, turned as it is now, and the height of the foremost one.
  outline() {
    const { cx, cy, nx, ny, R, out } = this, c = Math.cos(this.a), s = Math.sin(this.a), p = this.spin.position; let n = 0, fx = -9, fy = 0; const put = (x, y) => { const X = p.x + x * c - y * s, Y = p.y + x * s + y * c; out[n][0] = X; out[n++][1] = Y; if (X > fx + 1e-4) { fx = X; fy = Y; } };
    for (let j = 0; j < M; j++) put(cx[j] + nx[j] * R[j], cy[j] + ny[j] * R[j]); for (let j = M - 2; j > 0; j--) put(cx[j] - nx[j] * R[j], cy[j] - ny[j] * R[j]); this.front = [fx, Math.abs(fy) < 0.03 ? 0 : fy]; return out;
  }
  // The heat of the wall, by the rule engineers use for a first guess (Sutton and Graves): the rounder the front, the less heat gets into it, one over the root of its radius; and
  // steel gives the heat off again as light, with the fourth power of its temperature (Stefan and Boltzmann). air: how strong the stream is, 0 … 1.
  warm(air, dt) {
    const { cx, cy, nx, ny, R } = this, c = Math.cos(this.a), s = Math.sin(this.a), lean = Math.abs(this.a - PI - 2 * PI * Math.round((this.a - PI) / (2 * PI))), corner = 1.1 + 1.67 * smooth(0.14, 0.7, lean), W = K + 1, H = this.heat.array; let top = 0;
    for (const u of [0, 1]) {
      const q = u ? -1 : 1, T = this.hot[u]; for (let j = 0; j < M; j++) {
        const a = Math.max(0, j - 1), b = Math.min(M - 1, j + 1); let tx = cx[b] + q * nx[b] * R[b] - cx[a] - q * nx[a] * R[a], ty = cy[b] + q * ny[b] * R[b] - cy[a] - q * ny[a] * R[a]; const l = Math.hypot(tx, ty) || 1; let mx = -q * ty / l, my = q * tx / l; if (!j) { mx = -1; my = 0; } else if (j === M - 1) { mx = ny[j]; my = -nx[j]; }
        const f = mx * c - my * s, inv = j < 7 ? 0.707 + (corner - 1.1) * 0.35 * smooth(3, 6, j) : j < 11 ? corner : j < 20 ? 1.29 : 1 / Math.sqrt(this.rt), k = f > 0 ? f ** 1.5 * inv : 0, goal = 20 + (Math.max(300, WARM * (k * 1.414) ** 0.25) - 293) * Math.sqrt(air), quick = j > 20 ? 2.6 : j > 6 && j < 11 ? 1.9 : 1.2; T[j] += (goal - T[j]) * (1 - Math.exp(-dt * (goal > T[j] ? quick : 1.3))); top = Math.max(top, T[j]);
      }
    }
    /* the thin point passes its heat on along the steel */ const far = this.far ||= new Float32Array(M); for (let j = 0; j < M; j++) far[j] = j > 10 ? Math.exp(-Math.hypot(this.X[j] - this.xt, R[j]) / 0.3) : 0; for (let j = 0; j < M; j++) for (let k = 0; k <= K; k++) H[j * W + k] = Math.max(mix(this.hot[1][j], this.hot[0][j], 0.5 + 0.5 * Math.cos(k / K * 2 * PI)), 0) * (1 - far[j]) + (this.tipHeat || 20) * far[j]; this.heat.needsUpdate = true; this.top = top; let q = 0; for (let j = 19; j < M; j++) q = Math.max(q, this.hot[0][j], this.hot[1][j]); this.tipHeat = q; return top;
  }
  get flatHeat() { return this.hot[0][0]; }
  // How much is left of the lolly, 0 … 1; the rest is a puddle that runs to whichever end is in front.
  lolly(k, dt = 0) {
    this.left = k; const r = 0.12 + 0.88 * k ** 0.6, o = this.ice; o.visible = k > 0.02; o.scale.set(0.2 + 0.8 * k ** 0.8, r, r * 0.72); const p = this.pool, v = Math.cbrt(1 - k), to = Math.cos(this.a) > 0 ? 0.47 : -0.67; this.slosh += (to - this.slosh) * (1 - Math.exp(-dt * 5)); p.visible = k < 0.97; p.position.set(this.slosh, 0, 0); const wide = this.slosh > 0 ? 0.3 : 0.5; p.scale.set(0.09 * v + 0.01, wide * v, wide * v * 0.8);
  }
}
