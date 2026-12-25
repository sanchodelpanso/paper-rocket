// Thin air that hits a body many times faster than sound, worked out on the graphics chip: the equations of a gas (mass, push, energy, a little friction and heat
// flow) on a grid of small cells, a few steps for every picture. Nothing is drawn by hand: the bow wave that stands off a flat side and sits on a sharp tip, the
// hot cushion behind it, the stream round the edge and the thin wake all come out by themselves, whatever way the body is turned.
//
// The grid lies in the page's plane (metres) and moves with the body: the air comes from the right with speed 1 (`pace`: metres of the page in a second). Its density is
// 1 there. Second order in space and time (van Leer's slopes, Hancock's half step), Einfeldt's flux between the cells, one direction after the other. The body is a
// closed outline; at its wall the gas is turned back like in a mirror, sticks a little (friction) and is cooled. The air can also get out of the way toward the viewer and
// away from them, as it does round a round body: the extra term `relief`, with the foremost point of the body as its middle (exact when the body meets the air head on).
// Air as hot as this shines, and loses heat by it, the thicker the faster (`shine`): so the cushion is hottest at the bow wave and cooler toward the wall.
import * as THREE from 'three';

const FLOAT = THREE.FloatType, HALF = THREE.HalfFloatType, SCREEN = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const rt = (w, h, type, soft) => { const f = soft ? THREE.LinearFilter : THREE.NearestFilter; return new THREE.WebGLRenderTarget(w, h, { type, minFilter: f, magFilter: f, depthBuffer: false, generateMipmaps: false }); };
const pass = (uniforms, code) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms, vertexShader: SCREEN, fragmentShader: `precision highp float; precision highp int; precision highp sampler2D; layout(location = 0) out vec4 o;\n${code}` });
export const LUMPS = 3;
// Lumps of thicker air that come along with the stream: [x now, y, size, how much thicker]
export const LUMP_GLSL = /* glsl */`uniform vec4 uLump[${LUMPS}]; float lumps(vec2 p) { float r = 0.0; for (int i = 0; i < ${LUMPS}; i++) { vec2 d = (p - uLump[i].xy) / max(uLump[i].z, 0.01); r += uLump[i].w * exp(-dot(d, d) * 2.2); } return r; }`;

export class Gas {
  // fx: the overlay (air.js), it knows how to run a pass · box: [x from, x to, y from, y to] · cell: size of a cell · mach: times the speed of sound · re: how little friction there is
  // points: corners of the outline · shine: how fast hot air cools by its own light · wall: heat of the cooled wall as a share of the stopped air's
  constructor(fx, { box = [-4.6, 2.4, -2.4, 2.4], cell = 0.035, mach = 7, gamma = 1.3, re = 400, wall = 0.18, points = 40, pace = 6, relief = 1, shine = 0.022 } = {}) {
    this.fx = fx; fx.solvers.add(this); this.box = box; this.cell = cell; this.pace = pace; const W = this.W = Math.round((box[1] - box[0]) / cell), H = this.H = Math.round((box[3] - box[2]) / cell), g1 = gamma - 1; this.dt = 0.5 * cell; this.owe = 0; this.t = 0; this.fresh = true; this.odd = false; this.turn = 0;
    this.T0 = (1 + g1 / 2 * mach * mach) / (gamma * mach * mach); this.p0 = 0.93;   /* the heat and the push of air that has been stopped (its first speed, density and gas constant are 1) */
    this.a = rt(W, H, FLOAT); this.b = rt(W, H, FLOAT); this.body = rt(W, H, FLOAT); this.view = rt(W, H, HALF, true); this.shape = rt(W, H, HALF, true); this.pts = Array.from({ length: points }, () => new THREE.Vector2());
    const F = v => v.toFixed(6), u = this.u = { tU: { value: null }, tB: { value: this.body.texture }, uAxis: { value: 0 }, uK: { value: 0 }, uMu: { value: 1 / re }, uRelief: { value: relief }, uShine: { value: shine }, uYs: { value: 0 }, uP: { value: this.pts }, uLump: { value: Array.from({ length: LUMPS }, () => new THREE.Vector4(99, 0, 1, 0)) }, uFresh: { value: 0 } }; this.lump = u.uLump.value;
    const HEAD = `const float G = ${F(gamma)}, G1 = ${F(g1)}, P1 = ${F(1 / (gamma * mach * mach))}, T0 = ${F(this.T0)}, DX = ${F(cell)}; const ivec2 N = ivec2(${W}, ${H}); const vec2 LO = vec2(${F(box[0])}, ${F(box[2])}); vec2 at(ivec2 c) { return LO + (vec2(c) + 0.5) * DX; }
      vec4 prim(vec4 U) { float r = max(U.x, 0.004); vec2 v = U.yz / r; return vec4(r, v, max(G1 * (U.w - 0.5 * r * dot(v, v)), 0.15 * P1)); }
      vec4 cons(vec4 W) { return vec4(W.x, W.x * W.yz, W.w / G1 + 0.5 * W.x * dot(W.yz, W.yz)); }`;
    // How far each cell is from the outline (inside: negative), and which way is out.
    this.shaper = pass({ uP: u.uP }, `${HEAD} uniform vec2 uP[${points}];
      void main() {
        vec2 p = at(ivec2(gl_FragCoord.xy)), near = p - uP[0]; float d = dot(near, near), s = 1.0;
        for (int i = 0, j = ${points - 1}; i < ${points}; j = i, i++) { vec2 e = uP[j] - uP[i], w = p - uP[i], q = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-9), 0.0, 1.0); float l = dot(q, q); if (l < d) { d = l; near = q; } bvec3 c = bvec3(p.y >= uP[i].y, p.y < uP[j].y, e.x * w.y > e.y * w.x); if (all(c) || all(not(c))) s = -s; }
        d = sqrt(d); o = vec4(s * d, near * s / max(d, 1e-6), 1.0);
      }`);
    this.stepper = pass(u, `${HEAD} uniform sampler2D tU, tB; uniform int uAxis; uniform float uK, uMu, uRelief, uShine, uYs, uFresh; ${LUMP_GLSL}
      vec4 stream(ivec2 c) { float r = 1.0 + lumps(at(c)); return cons(vec4(r, -1.0, 0.0, P1 * r)); }
      vec4 get(ivec2 c) { return c.x >= N.x ? stream(c) : texelFetch(tU, clamp(c, ivec2(0), N - 1), 0); }
      vec4 wall(ivec2 c) { return texelFetch(tB, clamp(c, ivec2(0), N - 1), 0); }
      vec4 mirror(vec4 W, vec2 n) { W.yz -= 2.0 * dot(W.yz, n) * n; return W; }
      vec4 lim(vec4 a, vec4 b) { vec4 p = max(a * b, 0.0), s = a + b; return 2.0 * p / (s + mix(vec4(-1e-9), vec4(1e-9), greaterThanEqual(s, vec4(0.0)))) * step(vec4(1e-20), p); }
      vec4 flux(vec4 W, vec2 d) { float q = dot(W.yz, d); return vec4(W.x * q, W.x * W.yz * q + W.w * d, (W.w * G / G1 + 0.5 * W.x * dot(W.yz, W.yz)) * q); }
      void halves(vec4 W, vec4 s, vec2 d, out vec4 L, out vec4 R) { vec4 a = W - 0.5 * s, b = W + 0.5 * s, e = 0.5 * uK * (flux(a, d) - flux(b, d)); L = prim(cons(a) + e); R = prim(cons(b) + e); }
      vec4 hlle(vec4 L, vec4 R, vec2 d) {
        float l = sqrt(L.x), r = sqrt(R.x), k = 1.0 / (l + r), ul = dot(L.yz, d), ur = dot(R.yz, d), cl = G * L.w / L.x, cr = G * R.w / R.x, u = (l * ul + r * ur) * k, c = sqrt((l * cl + r * cr) * k + 0.5 * l * r * k * k * (ur - ul) * (ur - ul));
        float a = min(min(ul - sqrt(cl), u - c), 0.0), b = max(max(ur + sqrt(cr), u + c), 0.0); return (b * flux(L, d) - a * flux(R, d) + a * b * (cons(R) - cons(L))) / max(b - a, 1e-6);
      }
      void main() {
        ivec2 c = ivec2(gl_FragCoord.xy), e = uAxis == 0 ? ivec2(1, 0) : ivec2(0, 1); vec2 d = vec2(e); if (uFresh > 0.5) { o = stream(c); return; }
        if (wall(c).x < 0.0) { o = 0.5 * (get(c - e) + get(c + e)); return; }   /* inside the body: what is around it, for the moment when it turns away */
        vec4 W = prim(get(c)), m1 = wall(c - e), p1 = wall(c + e), m2 = wall(c - 2 * e), p2 = wall(c + 2 * e), A, B, C, D; bool sm = m1.x < 0.0, sp = p1.x < 0.0;
        B = sm ? mirror(W, m1.yz) : prim(get(c - e)); C = sp ? mirror(W, p1.yz) : prim(get(c + e)); A = sm ? mirror(C, m1.yz) : m2.x < 0.0 ? mirror(B, m2.yz) : prim(get(c - 2 * e)); D = sp ? mirror(B, p1.yz) : p2.x < 0.0 ? mirror(C, p2.yz) : prim(get(c + 2 * e));
        vec4 l0, r0, lm, rm, lp, rp; halves(W, lim(W - B, C - W), d, l0, r0); halves(B, lim(B - A, W - B), d, lm, rm); halves(C, lim(C - W, D - C), d, lp, rp); vec4 U = cons(W) - uK * (hlle(r0, lp, d) - hlle(rm, l0, d));
        /* friction and heat flow; the wall holds the gas and cools it */
        const float CP = G / G1 / 0.72; float k = uMu * uK / DX, T = W.w / W.x, Tw = ${F(wall)} * T0, kp = min(k, 0.16 * min(W.x, C.x)), km = min(k, 0.16 * min(W.x, B.x)), Tp = sp ? max(2.0 * Tw - T, 0.2 * Tw) : C.w / C.x, Tm = sm ? max(2.0 * Tw - T, 0.2 * Tw) : B.w / B.x; vec2 v = W.yz, vp = sp ? -v : C.yz, vm = sm ? -v : B.yz;
        U.yz += kp * (vp - v) + km * (vm - v); U.w += kp * (CP * (Tp - T) + 0.5 * (dot(vp, vp) - dot(v, v))) + km * (CP * (Tm - T) + 0.5 * (dot(vm, vm) - dot(v, v)));
        if (uAxis == 1) { vec4 Q = prim(U); float y = at(c).y - uYs, w = clamp(Q.z * y / (y * y + 1.5 * DX * DX) * uRelief * uK * DX, -0.12, 0.12); U -= w * vec4(Q.x, Q.x * Q.yz, U.w + Q.w); Q = prim(U); U.w -= min(uShine * Q.x * uK * DX, 0.3) * Q.x * max(Q.w / Q.x - Tw, 0.0) / G1; }
        o = cons(prim(U));
      }`);
    this.viewer = pass({ tU: u.tU, tB: u.tB }, `${HEAD} uniform sampler2D tU, tB; void main() { vec4 W = prim(texelFetch(tU, ivec2(gl_FragCoord.xy), 0)); o = vec4(W.yz, W.x, W.w / W.x / T0); }`);
    this.copy = pass({ tB: u.tB }, 'uniform sampler2D tB; void main() { o = texelFetch(tB, ivec2(gl_FragCoord.xy), 0); }');
    // For drawing and for the grains: vec4 gas(vec2 p) → speed (x, y; 1: the free stream), density (1: the free stream), heat (1: air that has been stopped) · float hull(vec2 p): metres to the wall, inside negative
    this.d = { tGas: { value: this.view.texture }, tHull: { value: this.shape.texture }, uLump: u.uLump };
    this.glsl = `uniform sampler2D tGas, tHull; ${LUMP_GLSL} const vec2 GLO = vec2(${F(box[0])}, ${F(box[2])}), GN = vec2(${F(W)}, ${F(H)}); const float GC = ${F(cell)}, GT = ${F(1 / (gamma * mach * mach) / this.T0)};
      vec4 smoothAt(sampler2D t, vec2 u) { vec2 q = u * GN - 0.5, f = fract(q); q -= f; vec2 f2 = f * f, f3 = f2 * f, w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, a = (q + w1 / g0 - 0.5) / GN, b = (q + w3 / g1 + 1.5) / GN; return g0.y * (g0.x * texture(t, vec2(a.x, a.y)) + g1.x * texture(t, vec2(b.x, a.y))) + g1.y * (g0.x * texture(t, vec2(a.x, b.y)) + g1.x * texture(t, vec2(b.x, b.y))); }   /* a smooth surface through the cells */
      vec4 free(vec2 p) { return vec4(-1.0, 0.0, 1.0 + lumps(p), GT); }
      vec4 gas(vec2 p) { vec2 u = (p - GLO) / (GN * GC), e = min(u, 1.0 - u); float k = clamp(min(e.x, e.y) * 14.0, 0.0, 1.0); return k <= 0.0 ? free(p) : mix(free(p), texture(tGas, u), k); }
      vec4 gasFine(vec2 p) { vec2 u = (p - GLO) / (GN * GC), e = min(u, 1.0 - u); float k = clamp(min(e.x, e.y) * 14.0, 0.0, 1.0); return k <= 0.0 ? free(p) : mix(free(p), smoothAt(tGas, u), k); }
      float hull(vec2 p) { return texture(tHull, (p - GLO) / (GN * GC)).x; }`;
  }
  // The outline of the body, once round: [[x, y], …] (as many as `points`), and the y of its foremost point.
  outline(P, front = 0) { for (let i = 0; i < this.pts.length; i++) { const p = P[Math.min(i, P.length - 1)]; this.pts[i].set(p[0], p[1]); } this.u.uYs.value = front; this.moved = true; }
  step(dt) {
    const { fx, u } = this; if (!(this.able ||= fx.able([[this.shaper, this.body], [this.copy, this.shape], [this.stepper, this.a], [this.viewer, this.view]]))) return 0; if (this.moved || this.fresh) { fx.run(this.shaper, this.body); fx.run(this.copy, this.shape); this.moved = false; }
    if (this.fresh) { u.uFresh.value = 1; fx.run(this.stepper, this.a); u.uFresh.value = 0; this.fresh = false; }
    this.owe = Math.min(this.owe + dt * this.pace / this.dt, 14); u.uK.value = this.dt / this.cell; let n = 0; for (; this.owe >= 1; this.owe--, n++) { this.odd = !this.odd; for (const x of this.odd ? [0, 1] : [1, 0]) { u.uAxis.value = x; u.tU.value = this.a.texture; fx.run(this.stepper, this.b); const t = this.a; this.a = this.b; this.b = t; } }
    if (n || !this.seen) { this.seen = true; u.tU.value = this.a.texture; fx.run(this.viewer, this.view); } this.t += dt; return n;
  }
  dispose() { for (const x of [this.a, this.b, this.body, this.view, this.shape, this.shaper, this.stepper, this.viewer, this.copy]) x.dispose(); }
}
