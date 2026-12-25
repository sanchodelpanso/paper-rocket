// The poster of the journey map: one tall picture of cut and torn paper whose height is altitude. plan() says where
// everything is (stops, chapter tapes, heights on the ruler, the flight path); Poster draws it with WebGL2: every paper
// shape is a few triangles (soft shadow, white torn edge, colour), so it stays sharp at any size and scrolling only moves
// a camera. Lower sheets lie on top of higher ones, so each torn upper edge shows the next sheet behind it.
import { ShapeUtils, Vector2 } from 'three';
import { ART, rng } from './stickers.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), RAD = Math.PI / 180;
export const RULER = 58, SIZE = 128;   // width of the ruler and of a sticker, in poster units

// ---------- Where things are (x from the middle, y up from the bottom edge, in units of u pixels) ----------
export function plan(W, H) {
  const u = clamp(Math.min(H / 760, W / 540), 0.62, 1.4), hw = W / u / 2, left = -hw + RULER + 78, right = hw - 78, cx = (left + right) / 2, half = Math.min(310, (right - left) / 2), X = f => cx + f * half, wide = hw > 420;
  const ring = Math.min(312, half + 10), E = { x: cx, y: 3395 + ring, r: ring / 1.25, ring }, yR = E.y + ring, M = { x: X(0.3), y: yR + 440, r: Math.min(160, half * 0.84) }, yD = yR + 700, B = { x: X(0), y: yD + 570, r: 88 }, titleY = yD + 1004, TOP = titleY + Math.max(132, 114 / u);
  const on = d => [E.x + ring * Math.cos(d * RAD), E.y + ring * Math.sin(d * RAD)];
  const at = { tunnel: [X(-0.62), 262], steer: [X(0.35), 306], piston: [X(-0.36), 470], m1: [X(0.78), 532], boca: [X(-0.5), 768], m2: [X(0.7), 790], jet: [X(-0.6), 1008], sf: [X(0.12), 1040], usa: [X(0.8), 1088], atl: [X(0.34), 1236], bcn: [X(-0.22), 1204], aurora: [X(-0.8), 1232], kili: [X(-0.5), 1408], home: [X(0.14), 1420], m3: [X(0.76), 1392], solid: [X(-0.6), 1892], m4: [X(0.45), 2092], liquid: [X(-0.45), 2296], m5: [X(0.42), 2504], m6: [X(0.36), 2872], m7: [X(-0.45), 3066],
    m8: on(wide ? -75 : -90), vacuum: on(-19), m9: on(39), m10: on(91), m11: [X(-0.5), yR + 248], m12: [M.x, M.y], ion: [X(-0.45), yD + 226], m13: [X(0.62), yD + 398] };
  // The flight path: through every stop, with a loop or two on the way.
  const loop = (x, y, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * RAD; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
  const way = [[X(-1.05), 236], 'tunnel', [X(-0.15), 246], 'steer', [X(0.66), 378], [X(0.3), 424], 'piston', [X(-0.2), 566], [X(0.3), 566], 'm1', [X(0.62), 612], ...loop(X(0.2), 672, 44, -90, -450), [X(-0.12), 662], 'boca', [X(-0.76), 870], [X(-0.84), 940], 'jet', [X(-0.22), 1050], 'sf', [X(0.5), 1024], 'usa', [X(0.9), 1190], [X(0.62), 1250], 'atl', [X(0.05), 1300], [X(-0.4), 1300], 'aurora', [X(-0.94), 1340], 'kili', [X(-0.16), 1392], 'home', [X(0.46), 1442], 'm3', [X(0.8), 1500], [X(0.3), 1530], [X(-0.3), 1520], [X(-0.72), 1580], [X(-0.86), 1720], 'solid',
    [X(-0.18), 1868], [X(0.3), 1920], [X(0.5), 1998], 'm4', [X(0.2), 2196], [X(-0.12), 2226], 'liquid', [X(-0.36), 2410], [X(0), 2440], 'm5', [X(0.6), 2640], [X(0.52), 2766], 'm6', [X(0.12), 2982], [X(-0.2), 3004], 'm7', [X(-0.62), 3180], [X(-0.52), E.y - ring * 0.99 - 30],
    ...(wide ? [-104, -90] : [-112, -100]).map(on), 'm8', ...[-60, -46, -33].map(on), 'vacuum', ...[-4, 10, 24].map(on), 'm9', ...[52, 65, 78].map(on), 'm10', [X(-0.42), yR + 22], [X(-0.74), yR + 110], 'm11', [X(-0.42), yR + 330], ...loop(M.x, M.y, M.r + 27, 196, -56, 11), [M.x + M.r * 0.12, M.y - M.r * 0.74], [M.x - M.r * 0.42, M.y - M.r * 0.42], 'm12',
    [M.x + 8, M.y + M.r * 0.72], [M.x - 20, M.y + M.r + 74], [X(-0.12), yD + 116], 'ion', [X(-0.2), yD + 318], ...loop(X(0.12), yD + 330, 38, 200, -160), [X(0.36), yD + 344], 'm13', [X(0.56), yD + 500], [B.x + B.r + 16, B.y + 6]];
  const P = [], mark = {}; way.forEach(p => { if (typeof p === 'string') { mark[p] = P.length; p = at[p]; } P.push(p); });
  const line = [], stop = {}; let s = 0;
  const d = (a, b) => Math.sqrt(Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])));
  for (let i = 0; i < P.length - 1; i++) {   // centripetal Catmull-Rom, so tight corners don't swing out
    const p1 = P[i], p2 = P[i + 1], p0 = P[i - 1] || [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]], p3 = P[i + 2] || [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]], t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 6));
    for (const k in mark) if (mark[k] === i) stop[k] = s;
    for (let j = 0; j < n; j++) { const t = t1 + (t2 - t1) * j / n, L = (a, b, ta, tb) => [0, 1].map(q => a[q] + (b[q] - a[q]) * (t - ta) / (tb - ta)), a1 = L(p0, p1, 0, t1), a2 = L(p1, p2, t1, t2), a3 = L(p2, p3, t2, t3), c = L(L(a1, a2, 0, t2), L(a2, a3, t1, t3), t1, t2); if (line.length) s += Math.hypot(c[0] - line.at(-1)[0], c[1] - line.at(-1)[1]); if (j === 0) for (const k in mark) if (mark[k] === i) stop[k] = s; line.push([c[0], c[1], s]); }
  }
  // Real heights: each sheet has its own scale. The star paper counts in ever bigger steps, up to the Moon.
  const g0 = 210, kA = 0.819, sea = 1742, kB = 0.489, air = sea + 2000 * kB, kC = (M.y - air) / Math.log(25), hC = km => air + kC * Math.log(km / 2), kD = (B.y - yD - 40) / 14.5, hD = km => yD + 40 + (km - 1.5) * kD;
  const marks = [{ y: g0 + 250 * kA, b: '250 m', t: 'propellers start to gasp' }, { y: g0 + 1300 * kA, b: '1,300 m', t: 'jets give up here' }, { y: air, b: '2,000 m', t: 'the air ends' }, { y: M.y, b: '50 km', t: 'the Moon' }, { y: B.y, b: '16 km', t: 'asteroid Pebble' }];
  const tapes = [[wide ? -0.3 : 0, wide ? 104 : 124, -1.4], [0.3, 898, 1.6], [0.12, 1652, -1.2], [0.42, 3196, 1.4], [wide ? 0.42 : 0.6, yR + (wide ? 122 : 103), -1.6], [0.3, yD + 72, 1.3]].map(([f, y, rot], i) => ({ n: i + 1, x: X(f), y, rot }));
  return { W, H, u, hw, cx, half, X, wide, at, stop, line, len: s, E, M, B, yR, yD, TOP, marks, tapes, heights: { g0, kA, sea, kB, air, hC, hD, seamA: 1560 }, titleY, dim: { x: E.x - (E.r + ring) / 2, y: E.y }, shelf: { x: cx, y: yD + 790 } };
}
// Where the path is after s units, and which way it runs.
export function along(L, s) { const a = L.line; let lo = 0, hi = a.length - 1; s = clamp(s, 0, L.len); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m][2] <= s) lo = m; else hi = m; } const p = a[lo], q = a[hi], t = (s - p[2]) / Math.max(1e-6, q[2] - p[2]), i = Math.max(0, lo - 2), j = Math.min(a.length - 1, hi + 2); return { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t, a: Math.atan2(a[j][1] - a[i][1], a[j][0] - a[i][0]) }; }

// ---------- Colours and noise ----------
const C = (h, a = 1) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255, a * 255]; }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), WHITE = C('#fffdf6'), INK = '#0b0a1c';
const smooth = t => t * t * (3 - 2 * t), wob = seed => { const r = rng(seed * 7919 + 13), a = Array.from({ length: 1024 }, r); return x => { const i = Math.floor(x), f = smooth(x - i); return (a[i & 1023] * (1 - f) + a[(i + 1) & 1023] * f) * 2 - 1; }; };
const PIX = { garage: [381, 245], barn: [239, 145], pump: [149, 255], pumpw: [116, 116], mill: [141, 251], millr: [241, 241], base: [349, 280], balloon: [173, 249], kite: [157, 236], light: [204, 328], pad: [467, 534], hall: [314, 255], boat: [340, 180], buoy: [89, 134], pebble: [489, 486], rover: [208, 147], junk: [180, 107] };

const VS = `#version 300 es
in vec2 aP; in vec2 aU; in vec4 aC; uniform vec3 uV; uniform vec4 uM; uniform vec4 uO; out vec2 vU; out vec4 vC; out highp vec2 vP;
void main() { vec2 p = aP - uO.zw; vP = aP; vU = aU; vC = aC; p = vec2(dot(p, uM.xy), dot(p, uM.zw)) + uO.zw + uO.xy; gl_Position = vec4(p.x * uV.x, (p.y - uV.z) * uV.y, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 vU; in vec4 vC; in highp vec2 vP; uniform sampler2D uT, uG; uniform int uK; uniform float uS, uA, uPx; out vec4 o;
float dash(vec2 p, float per, float len, float r) { p.x = (fract(p.x / per) - .5) * per; return length(vec2(max(abs(p.x) - len, 0.), p.y)) - r; }
void main() {
  if (uK == 1) { o = texture(uT, vU) * uA; return; }
  float g = texture(uG, vP / 190.).r, h = texture(uG, vP / 1130.).r; vec3 c = vC.rgb * (.915 + .115 * g + .055 * h); float a = vC.a;
  if (uK == 2) {   // the path: white dashes ahead, red stitches where we have been
    float l = vC.r * 2. - 1.; bool done = vU.x < uS; float d = done ? dash(vU, 21., 6., 3.) : dash(vU, 19., 3.4, 2.3), m = smoothstep(uPx, -uPx, d), sh = .5 * smoothstep(5.5, 0., done ? dash(vU + vec2(0., 1.5 * l), 21., 6., 2.) : dash(vU + vec2(0., 1.3 * l), 19., 3.4, 1.5));
    c = done ? mix(vec3(.72, .17, .13), vec3(.93, .36, .28), smoothstep(-2.6, 2.2, vU.y * l)) : vec3(1., .992, .965); float al = m * (done ? 1. : .93); a = (al + sh * (1. - al)) * vC.a; c = c * al / max(al + sh * (1. - al), .001);
  }
  o = vec4(c * a, a) * uA;
}`;

// ---------- Paper shapes ----------
class Paper {
  constructor(L) { this.L = L; this.n = 0; this.room(1 << 18); this.draws = []; this.swap = false; }
  room(n) { const b = new ArrayBuffer(n * 20), f = new Float32Array(b); if (this.F) f.set(this.F); this.buf = b; this.F = f; this.K = new Uint8Array(b); this.max = n; }
  v(x, y, c, s = 0, t = 0) { if (this.n === this.max) this.room(this.max * 2); const i = this.n++ * 5, F = this.F, K = this.K, j = i * 4 + 16; if (this.swap) { F[i] = y; F[i + 1] = x; } else { F[i] = x; F[i + 1] = y; } F[i + 2] = s; F[i + 3] = t; K[j] = c[0]; K[j + 1] = c[1]; K[j + 2] = c[2]; K[j + 3] = c[3]; }
  // Everything made in fn is one layer: p = parallax (0 moves with the stops, more = farther away), home = where it sits right.
  layer(o, fn) { const n = this.n; fn?.(); const c = this.n - n; let y0 = 1e9, y1 = -1e9; for (let i = n; i < n + c; i++) { const y = this.F[i * 5 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; } this.draws.push({ p: 0, k: 0, ...o, home: o.home ?? (y0 + y1) / 2, first: n, count: c, y0: y0 - (o.pad || 0), y1: y1 + (o.pad || 0) }); }
  strip(a, b, ca, cb) { const many = Array.isArray(ca[0]); for (let i = 0; i < a.length - 1; i++) { const A = a[i], B = a[i + 1], D = b[i], E = b[i + 1], q = many ? ca[i] : ca, r = many ? ca[i + 1] : ca; this.v(A[0], A[1], q); this.v(D[0], D[1], cb); this.v(B[0], B[1], r); this.v(B[0], B[1], r); this.v(D[0], D[1], cb); this.v(E[0], E[1], cb); } }
  // Soft shadow outside a line of points (the outside is on its left).
  halo(pts, r, a, { ox = 0, oy = 0, closed = false, c = INK } = {}) {
    const n = pts.length, N = pts.map((p, i) => { const q = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], s = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], dx = s[0] - q[0], dy = s[1] - q[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; }), ring = k => { const o = pts.map((p, i) => [p[0] + N[i][0] * k + ox, p[1] + N[i][1] * k + oy]); if (closed) o.push(o[0]); return o; };
    const R = [ring(-2), ring(0), ring(r * 0.3), ring(r * 0.62), ring(r)], A = [a, a, a * 0.5, a * 0.16, 0]; for (let i = 0; i < 4; i++) this.strip(R[i], R[i + 1], C(c, A[i]), C(c, A[i + 1]));
  }
  // A sheet torn along its top edge (dir -1: along the bottom). f(x) → edge, lo: how far the sheet goes.
  sheet(f, col, lo, { seed = 1, edge = 5, rough = 5, x0 = -this.L.hw - 40, x1 = this.L.hw + 40, step = 6.5, dir = 1, halo = 15, a = 0.3, foot = null, fade = 170, swap = false } = {}) {
    this.swap = swap; const n = wob(seed), m = wob(seed + 50), T = [], I = [], Z = [], B = []; for (let x = x0; x <= x1 + step; x += step) { const y = f(x) + dir * (n(x / 31) * rough + n(x / 9 + 70) * rough * 0.42), e = Math.max(1.2, edge * (0.8 + m(x / 17) * 0.75) + m(x / 5 + 40) * 1.5); T.push([x, y]); I.push([x, y - dir * e]); Z.push([x, dir > 0 ? Math.max(lo, y - e - fade) : Math.min(lo, y + e + fade)]); B.push([x, lo]); }
    const c = C(col), c2 = foot ? C(foot) : mix(c, C('#000000'), 0.07); this.halo(dir > 0 ? T : [...T].reverse(), halo, a); this.strip(T, I, WHITE, WHITE); this.strip(I, Z, mix(c, WHITE, 0.07), c2); this.strip(Z, B, c2, c2); this.swap = false;
  }
  blob(pts, c, c2 = c) { let x = 0, y = 0; for (const p of pts) { x += p[0]; y += p[1]; } x /= pts.length; y /= pts.length; let lo = 1e9, hi = -1e9; for (const p of pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); } const at = q => mix(c2, c, (q - lo) / (hi - lo || 1)); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; this.v(x, y, at(y)); this.v(...p, at(p[1])); this.v(...q, at(q[1])); }); }
  poly(pts, c) { const v = pts.map(p => new Vector2(...p)); for (const t of ShapeUtils.triangulateShape(v, [])) for (const i of t) this.v(...pts[i], c); }
  grow(pts, k) { const n = pts.length; return pts.map((p, i) => { const q = pts[(i + n - 1) % n], s = pts[(i + 1) % n], dx = s[0] - q[0], dy = s[1] - q[1], l = Math.hypot(dx, dy) || 1; return [p[0] - dy / l * k, p[1] + dx / l * k]; }); }
  // A cut-out with a white border. pts run clockwise.
  cut(pts, c, { c2 = c, border = 3.2, halo = 9, a = 0.32, ox = 1.5, oy = -3, fan = true } = {}) { const w = border ? this.grow(pts, border) : pts; this.halo(w, halo, a, { ox, oy, closed: true }); if (fan) { if (border) this.blob(w, WHITE); this.blob(pts, c, c2); } else { if (border) this.poly(w, WHITE); this.poly(pts, c); } }
  disc(x, y, r, c, o = {}) { this.cut(circle(x, y, r, o.n), c, o); }
  cloud(x, y, s, seed, c = '#ffffff', c2 = '#d5e8f2') {
    const r = rng(seed * 31 + 5), flip = r() < 0.5 ? -1 : 1, B = [[-60, 0, 17], [-35, 9, 21], [-3, 17, 30], [31, 8, 24], [58, 0, 18]].map(([a, b, q]) => [a * flip * s * (0.94 + r() * 0.12), (b + r() * 5) * s, q * s * (0.92 + r() * 0.2)]), x0 = Math.min(...B.map(b => b[0] - b[2])), x1 = Math.max(...B.map(b => b[0] + b[2])), top = [], bot = [], n = 84;
    for (let i = 0; i <= n; i++) { const q = x0 + (x1 - x0) * (0.5 - 0.5 * Math.cos(i / n * Math.PI)); let t = 0; for (const [bx, by, br] of B) if (Math.abs(q - bx) < br) t = Math.max(t, by + Math.sqrt(br * br - (q - bx) ** 2)); const e = Math.min(1, (q - x0) / (15 * s), (x1 - q) / (15 * s)); top.push([x + q, y + Math.max(0, t)]); bot.push([x + q, y - 9 * s * Math.sqrt(Math.max(0, 1 - (1 - e) ** 2))]); }
    const o = [...top, ...bot.reverse()]; bot.reverse(); this.halo(o, 13 * Math.sqrt(s), 0.24, { ox: 2, oy: -4, closed: true }); const hi = Math.max(...top.map(p => p[1])), a = C(c), b = C(c2); this.strip(top, bot, top.map(p => mix(b, a, clamp((p[1] - y) / (hi - y), 0, 1) * 0.7 + 0.3)), b);
  }
  tree(x, y, s, seed, col = '#4f9445') { const r = rng(seed), n = wob(seed), tall = r() < 0.3, w = 17 * s * (tall ? 0.6 : 1), h = 19 * s * (tall ? 1.6 : 1), cy = y + 13 * s + h; this.v(x - 2 * s, y, C('#7a5638')); this.v(x + 2 * s, y, C('#7a5638')); this.v(x, cy, C('#7a5638')); const pts = Array.from({ length: 22 }, (_, i) => { const a = -i / 22 * Math.PI * 2, k = 1 + n(i * 0.9) * 0.1; return [x + Math.cos(a) * w * k, cy + Math.sin(a) * h * k]; }), c = mix(C(col), C(r() < 0.5 ? '#8dc05a' : '#2f7a45'), r() * 0.45); this.cut(pts, mix(c, WHITE, 0.16), { c2: mix(c, C('#17402a'), 0.24), border: 1.9 * Math.sqrt(s), halo: 6, a: 0.3 }); }
  star(x, y, r, c = '#fff3cf') { const pts = []; for (let i = 0; i < 24; i++) { const a = -i / 24 * Math.PI * 2 + 0.14, k = Math.abs(Math.cos(2 * (a - 0.14))) ** 2.6; pts.push([x + Math.cos(a) * r * (0.27 + 0.73 * k), y + Math.sin(a) * r * (0.27 + 0.73 * k)]); } this.cut(pts, C(c), { border: 0, halo: 5, a: 0.4, ox: 1, oy: -2 }); }
  specks(n, seed, x0, x1, y0, y1) { const r = rng(seed); for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), q = 0.8 + r() * r() * 1.9, c = C(r() < 0.2 ? '#ffe2a0' : '#fff8e6', 0.45 + r() * 0.55); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832, b = (k + 1) / 6 * 6.2832; this.v(x, y, c); this.v(x + Math.cos(a) * q, y + Math.sin(a) * q, c); this.v(x + Math.cos(b) * q, y + Math.sin(b) * q, c); } } }
  ribbon(pts, w, a = 1) { let last; pts.forEach((p, i) => { const q = pts[Math.max(0, i - 1)], s = pts[Math.min(pts.length - 1, i + 1)], dx = s[0] - q[0], dy = s[1] - q[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w, c = [128 + 127 * dx / l, 0, 0, 255 * a], now = [[p[0] + nx, p[1] + ny, p[2], w, c], [p[0] - nx, p[1] - ny, p[2], -w, c]]; if (last) for (const t of [last[0], last[1], now[0], now[0], last[1], now[1]]) this.v(t[0], t[1], t[4], t[2], t[3]); last = now; }); }
  // One of our own machines or buildings, standing on (x, y).
  pic(name, x, y, w, o = {}) { const [pw, ph] = PIX[name], h = w * ph / pw, y0 = o.mid ? y - h / 2 : y, x0 = x - w / 2; this.layer({ k: 1, tex: name, home: o.home, p: o.p || 0, anim: o.anim, pivot: o.pivot ? [x0 + w * o.pivot[0], y0 + h * (1 - o.pivot[1])] : [x, y0], pad: 24, y: y0 }, () => { const q = [[x0, y0 + h, 0, 0], [x0, y0, 0, 1], [x0 + w, y0 + h, 1, 0], [x0 + w, y0 + h, 1, 0], [x0, y0, 0, 1], [x0 + w, y0, 1, 1]]; for (const [a, b, s, t] of q) this.v(a, b, WHITE, s, t); }); }
}
const circle = (x, y, r, n = 48) => Array.from({ length: n }, (_, i) => { const a = -i / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
const hill = (y, a, l, ph = 0) => x => y + a * Math.sin(x / l + ph) + a * 0.45 * Math.sin(x / l * 2.3 + ph * 1.7);

// ---------- The picture, from the back (the top of the poster) to the front (the field) ----------
function compose(L, earth) {
  const G = new Paper(L), { hw, X, E, M, B, yR, yD, TOP, wide } = L, H = L.heights, k = clamp(hw / 600, 0.6, 1), lowest = L.H / L.u / 2, all = (o, f) => G.layer(o, f), sway = (a, w, ph = 0) => t => [Math.sin(t * w + ph) * a, 0, 0, 1, 1];
  // Sheet 4: sunlight and Pebble.
  all({ home: 0 }, () => G.strip([[-hw - 40, TOP + 60], [hw + 40, TOP + 60]], [[-hw - 40, yD - 60], [hw + 40, yD - 60]], C('#4a357c'), C('#2b2258')));
  all({ p: 0.12 }, () => { G.specks(90, 91, -hw, hw, yD - 100, TOP + 100); });
  all({ p: 0.08 }, () => { G.sheet(y => -hw + 60 + 40 * Math.sin(y / 170), '#3b2b6b', -hw - 60, { swap: true, x0: yD - 160, x1: TOP + 160, seed: 61, halo: 24, a: 0.4 }); G.sheet(y => hw - 70 + 46 * Math.sin(y / 210 + 1), '#57408c', hw + 60, { swap: true, dir: -1, x0: yD - 160, x1: TOP + 160, seed: 62, halo: 24, a: 0.4 }); });
  const S = { x: wide ? hw - 96 : hw - 34, y: yD + 205, r: wide ? 96 : 74 };
  all({ p: 0.03, pivot: [S.x, S.y], anim: t => [0, 0, t * 0.035, 1, 1] }, () => { for (let i = 0; i < 20; i++) { const a = -i / 20 * 6.2832, l = S.r * (i % 2 ? 1.95 : 1.55), b = 0.1; G.cut([[S.x + Math.cos(a + b) * S.r * 0.9, S.y + Math.sin(a + b) * S.r * 0.9], [S.x + Math.cos(a) * l, S.y + Math.sin(a) * l], [S.x + Math.cos(a - b) * S.r * 0.9, S.y + Math.sin(a - b) * S.r * 0.9]], C(i % 2 ? '#ffc23c' : '#f79a35'), { border: 1.6, halo: 8, fan: true }); } });
  all({ p: 0.03 }, () => { G.disc(S.x, S.y, S.r * 1.04, C('#ffb731'), { border: 4, halo: 16, a: 0.4 }); G.disc(S.x, S.y, S.r * 0.8, C('#ffe07a'), { c2: C('#ffcf4a'), border: 0, halo: 8, a: 0.18 }); });
  all({}, () => { G.star(X(-0.9), yD + 330, 15); G.star(X(0.05), yD + 178, 9, '#ffd36a'); G.star(X(0.92), yD + 640, 12); G.star(X(-0.75), yD + 668, 10, '#ffd36a'); });
  G.pic('pebble', B.x, B.y, B.r * 2.08, { mid: true, pivot: [0.5, 0.5], anim: t => [0, Math.sin(t * 0.6) * 4, Math.sin(t * 0.13) * 0.16, 1, 1] });

  // Sheet 3: black star paper with the Earth, its orbit and the Moon.
  all({ home: 0 }, () => G.sheet(hill(yD, 9, 160, 1), '#1c1b40', H.air - 120, { seed: 41, edge: 7, rough: 9, halo: 34, a: 0.5, foot: '#141733', fade: 700 }));
  all({ p: 0.14 }, () => { G.specks(Math.round(300 * k), 17, -hw, hw, H.air - 140, yD - 70); });
  const off = (y, d) => 210 * smooth(clamp((y - yD + d + 190) / 170, 0, 1));
  all({ p: 0.1 }, () => { G.sheet(y => -hw + 74 + 52 * Math.sin(y / 230) - off(y, 150), '#1b2150', -hw - 60, { swap: true, x0: H.air - 200, x1: yD - 110, seed: 43, halo: 26, a: 0.45 }); G.sheet(y => hw - 60 + 50 * Math.sin(y / 190 + 2) + off(y, 150), '#20265a', hw + 60, { swap: true, dir: -1, x0: H.air - 200, x1: yD - 110, seed: 44, halo: 26, a: 0.45 }); });
  all({ p: 0.05 }, () => { G.sheet(y => -hw + 24 + 30 * Math.sin(y / 150 + 2) - off(y, 70), '#262e68', -hw - 60, { swap: true, x0: H.air - 200, x1: yD - 60, seed: 45, halo: 20, a: 0.4 }); G.sheet(y => hw - 18 + 26 * Math.sin(y / 170) + off(y, 70), '#2b3372', hw + 60, { swap: true, dir: -1, x0: H.air - 200, x1: yD - 60, seed: 46, halo: 20, a: 0.4 }); });
  all({ p: 0.04 }, () => { const r = rng(5); for (let i = 0; i < 17; i++) { const y = H.air + 60 + (yD - H.air - 140) * (i + r() * 0.7) / 17, x = (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.6) * Math.min(hw - 20, 520); G.star(x, y, 6 + r() * 10, r() < 0.3 ? '#ffd36a' : '#fff3cf'); } });
  all({}, () => {   // the air, the sea, the land, the ice
    const { x, y, r } = E; for (const [q, a] of [[1.167, 0.2], [1.08, 0.26]]) G.blob(circle(x, y, r * q, 72), C('#8fd4ff', a)); G.disc(x, y, r, C('#4aa3dc'), { c2: C('#2a74b4'), n: 72, border: 4.5, halo: 22, a: 0.5 });
    if (earth) { const f = r / 1000, w = o => { const p = o.map ? o : []; const q = []; for (let i = 0; i < p.length; i += 2) q.push([x + p[i] * f * 0.992, y + p[i + 1] * f * 0.992]); return ShapeUtils.isClockWise(q.map(e => new Vector2(...e))) ? q : q.reverse(); };
      for (const o of earth.land) { const q = w(o); G.halo(q, 7, 0.34, { ox: 1.5, oy: -2.5, closed: true }); G.poly(G.grow(q, 1.6), WHITE); G.poly(q, C('#7dbb58')); } for (const o of earth.ice) { const q = w(o); G.halo(q, 6, 0.25, { ox: 1, oy: -2, closed: true }); G.poly(q, C('#f7fbfd')); } }
  });
  all({ p: -0.012, home: E.y, anim: sway(7, 0.16) }, () => { const f = E.r / 250; for (const [a, b, s, q] of [[-150, 60, 0.4, 3], [-40, 128, 0.46, 4], [92, -66, 0.4, 6], [-96, -92, 0.34, 8], [120, 78, 0.3, 9]]) G.cloud(E.x + a * f, E.y + b * f, s * f * 1.1, q, '#ffffff', '#e4f0f7'); });
  { const o = []; for (let a = 96, s = 0; a <= 254; a += 2) { o.push([E.x + E.ring * Math.cos(a * RAD), E.y + E.ring * Math.sin(a * RAD), s]); s += E.ring * 2 * RAD; } all({ k: 2, plain: true }, () => G.ribbon(o, 8, 0.6)); }
  if (wide) G.pic('junk', X(1.32), E.y + E.ring * 0.72, 96, { mid: true, p: -0.05, pivot: [0.5, 0.5], anim: t => [Math.sin(t * 0.3) * 8, 0, t * 0.12, 1, 1] });
  all({}, () => {   // the Moon, with punched craters
    const { x, y, r } = M; G.disc(x, y, r, C('#f2ead6'), { c2: C('#cfc6b2'), n: 72, border: 5, halo: 24, a: 0.5 }); for (const [a, b, q] of [[-0.55, 0.46, 0.2], [0.08, 0.74, 0.13], [0.62, 0.4, 0.17], [0.74, -0.08, 0.09], [0.46, -0.6, 0.2], [-0.2, -0.74, 0.12], [-0.68, -0.34, 0.15], [-0.8, 0.08, 0.07], [0.36, 0.66, 0.06], [-0.24, 0.62, 0.07], [0.12, -0.6, 0.06], [-0.47, -0.58, 0.05], [0.84, 0.2, 0.05], [-0.36, 0.76, 0.045], [0.68, -0.36, 0.05]]) { const X0 = x + a * r, Y0 = y + b * r, R = q * r; G.blob(circle(X0, Y0, R, 30), C('#8f8674')); G.blob(circle(X0 + R * 0.1, Y0 - R * 0.15, R * 0.86, 30), C('#bdb39d'), C('#d3c9b3')); }
  });
  if (wide) G.pic('rover', M.x + M.r * 0.52, M.y - M.r * 0.74, 62, { mid: true });

  // Sheet 2: dusk by the sea, with the launch pad. Its torn top is where the air ends.
  const dusk = [[H.air, '#26326b', 0], [2612, '#34498c', 0.05], [2474, '#5463a6', 0.06], [2336, '#8776b0', 0.06], [2204, '#bd84a6', 0.06], [2082, '#e79c93', 0.05], [1972, '#f8bd8b', 0.05], [1872, '#ffdfa8', 0.04]];
  dusk.forEach(([y, c, p], i) => all({ p, home: y - 60 }, () => G.sheet(hill(y, i ? 11 : 6, 130 + i * 17, i * 1.7), c, y - 330, { seed: 21 + i, edge: i ? 4.5 : 8, rough: i ? 6 : 10, halo: i ? 16 : 36, a: i ? 0.26 : 0.55 })));
  all({ p: 0.05, home: 2650 }, () => G.specks(46, 23, -hw, hw, 2520, H.air - 24));
  all({ p: 0.035, home: 1800 }, () => { const x = X(0.02); G.disc(x, 1812, 62, C('#fff1c4'), { c2: C('#ffd987'), border: 3, halo: 40, a: 0.12, oy: 0, ox: 0 }); });
  const st = L.at.m4; for (const [dx, dy, s, q, c, c2, p, d] of [[-205, 60, 1.25, 11, '#5f5b7c', '#494563', 0.03, 9], [212, -4, 1.45, 12, '#6b6687', '#4e4a69', -0.03, -11], [90, 122, 0.8, 13, '#7b7596', '#5c5779', 0.02, 7]]) all({ p, home: st[1], anim: sway(d, 0.21, dx) }, () => { if (q === 12) G.cut([[0, 0], [15, 0], [6, -24], [18, -24], [-10, -66], [-1, -34], [-13, -34]].map(([a, b]) => [st[0] + dx * (wide ? 1 : 0.62) + a - 14, st[1] + dy - 4 + b]), C('#ffd95a'), { border: 1.8, halo: 8, fan: false }); G.cloud(st[0] + dx * (wide ? 1 : 0.62), st[1] + dy, s * (wide ? 1 : 0.68), q, c, c2); });
  all({ p: 0.05, home: 2300, anim: sway(16, 0.09) }, () => { G.cloud(-hw * 0.72, 2420, 1, 14, '#c9b6d6', '#a694c0'); G.cloud(hw * 0.8, 2330, 1.1, 15, '#d8b3c8', '#b893b4'); G.cloud(-hw * 0.66, 2090, 0.9, 16, '#ffd9c2', '#eeb3a6'); });
  const wave = (y, a, l, ph) => x => y + a * Math.abs(Math.sin(x / l + ph)) - a * 0.5;
  all({ p: 0.035, home: 1760, anim: sway(9, 0.5) }, () => G.sheet(wave(1772, 8, 42, 0), '#8cc3cf', 1600, { seed: 31, edge: 3.4, rough: 2, halo: 10 }));
  G.pic('light', wide ? -hw + 176 : -hw + 104, 1738, 132 * k, { p: 0.02, home: 1800 });
  all({ p: 0.018, home: 1740 }, () => G.sheet(x => { const a = (x - (wide ? hw * 0.36 : 34)) / 70; return a < 0 ? 1690 : 1690 + 66 * smooth(Math.min(1, a)) + 4 * Math.sin(x / 40); }, '#dcca92', 1590, { seed: 33, edge: 4, halo: 14 }));
  if (wide) G.pic('hall', hw * 0.44, 1738, 176 * k, { p: 0.018, home: 1740 });
  G.pic('pad', wide ? hw * 0.76 : hw - 92, wide ? 1716 : 1722, wide ? 286 * k : 172, { p: 0.018, home: 1740 });
  all({ p: 0.012, home: 1720, anim: sway(12, 0.42, 1) }, () => G.sheet(wave(1722, 9, 47, 1), '#58a9c6', 1590, { seed: 32, edge: 3.6, rough: 2, halo: 11 }));
  G.pic('boat', X(-0.18), 1698, 156 * Math.max(0.78, k), { p: 0.01, home: 1720, pivot: [0.5, 0.8], anim: t => [Math.sin(t * 0.11) * 26, Math.sin(t * 0.9) * 2.6, Math.sin(t * 0.9 + 1) * 0.035, 1, 1] });
  all({ p: 0.004, home: 1690, anim: sway(14, 0.36, 2) }, () => G.sheet(wave(1692, 10, 52, 2), '#3a8db6', 1500, { seed: 34, edge: 3.8, rough: 2, halo: 12 }));
  G.pic('buoy', X(0.86), 1636, 42, { pivot: [0.5, 0.86], anim: t => [0, Math.sin(t * 1.1) * 3, Math.sin(t * 1.1 + 0.6) * 0.09, 1, 1] });
  all({ anim: sway(16, 0.31, 3) }, () => G.sheet(wave(1642, 11, 57, 3), '#2c769f', 1480, { seed: 35, edge: 4, rough: 2, halo: 13 }));

  // Sheet 1: day over the pampas, the hills, the sea and the ice.
  const day = [[H.seamA, '#2f63ab', 0], [1424, '#3d79bf', 0.05], [1288, '#5192d0', 0.06], [1150, '#6baadb', 0.07], [1016, '#86c0e5', 0.07], [884, '#a2d2ec', 0.07], [764, '#bfe2f1', 0.07]];
  day.forEach(([y, c, p], i) => all({ p, home: y - 60 }, () => G.sheet(hill(y, i ? 11 : 7, 140 + i * 13, i * 2.1), c, y - 330 - (i > 5 ? 200 : 0), { seed: 1 + i, edge: i ? 4.5 : 8, rough: i ? 6 : 10, halo: i ? 16 : 36, a: i ? 0.22 : 0.55 })));
  { const y = H.g0 + 1300 * H.kA, o = []; for (let x = -hw - 20; x <= hw + 20; x += 12) o.push([x, y, x + hw]); all({ k: 2, plain: true }, () => G.ribbon(o, 8, 0.55)); }
  const cl = [[-0.62, 1372, 1.05, 1, 0.06, 20], [0.78, 1130, 1.3, 2, -0.05, -24], [-0.74, 1180, 0.9, 3, 0.04, 18], [0.12, 1392, 0.7, 4, 0.07, 14], [0.72, 846, 0.95, 5, 0.05, 20], [-0.8, 936, 1.15, 7, -0.05, -22], [0.16, 828, 0.6, 8, 0.07, 14]];
  for (const [f, y, s, q, p, d] of cl) all({ p, home: y, anim: sway(d, 0.12, q) }, () => G.cloud(f * Math.min(hw, 640), y, s * (wide ? 1 : 0.72), q));
  G.pic('balloon', wide ? -hw * 0.6 : X(0.95), wide ? 1020 : 1010, wide ? 104 : 64, { p: 0.02, pivot: [0.5, 0], anim: t => [Math.sin(t * 0.22) * 10, Math.sin(t * 0.5) * 7, Math.sin(t * 0.37) * 0.04, 1, 1] });
  if (wide) { G.pic('kite', hw * 0.66, 900, 66, { p: 0.02, pivot: [0.5, 0], anim: t => [Math.sin(t * 0.7) * 7, Math.sin(t * 0.9) * 6, Math.sin(t * 0.8) * 0.16, 1, 1] }); G.pic('kite', X(0.02), 760, 48, { p: 0.04, pivot: [0.5, 0], anim: t => [Math.sin(t * 0.8 + 2) * 6, Math.sin(t + 1) * 5, Math.sin(t * 0.9 + 2) * 0.18, 1, 1] }); }
  const peak = (y, a, seed, l) => { const n = wob(seed); return x => { const q = x / l, i = Math.floor(q), f = q - i, h = j => n(j * 1.37 + 0.5) * 0.5 + (j & 1 ? 0.55 : -0.35); return y + a * (h(i) * (1 - f) + h(i + 1) * f); }; };
  { const f = peak(640, 62, 3, 58), home = lowest; all({ p: 0.075, home }, () => { G.sheet(f, '#a9cbe2', 420, { seed: 71, edge: 3, rough: 3, halo: 14 }); });
    all({ p: 0.075, home }, () => { const n = wob(8), T = [], I = []; for (let x = -hw - 40; x < hw + 45; x += 5) { const y = f(x) - 2; T.push([x, y]); I.push([x, Math.min(y, Math.max(y - 34 - n(x / 14) * 13, 638 + n(x / 9) * 9))]); } G.strip(T, I, C('#ffffff'), C('#f1f8fc')); }); }
  const shelf = x => { const a = smooth(clamp((x + hw * 0.04) / 46, 0, 1)), b = smooth(clamp((-hw * 0.3 - x) / 40, 0, 1)); return 506 + a * (54 + 5 * Math.sin(x / 60)) + b * 30; };
  all({ p: 0.06, home: lowest }, () => { G.sheet(shelf, '#f4fafd', 400, { seed: 72, edge: 2, rough: 4, halo: 13, foot: '#b9dcee', fade: 62 }); });
  G.pic('base', wide ? hw * 0.7 : hw - 74, wide ? 536 : 542, wide ? 150 : 100, { p: 0.06, home: lowest });
  all({ p: 0.05, home: lowest, anim: sway(10, 0.4) }, () => G.sheet(wave(506, 7, 38, 0), '#63b4d8', 380, { seed: 73, edge: 3.2, rough: 1.8, halo: 9 }));
  all({ p: 0.045, home: lowest, anim: t => [Math.sin(t * 0.25) * 6, Math.sin(t * 0.8) * 2, 0, 1, 1] }, () => { for (const [x, y, s] of [[-hw * 0.16, 482, 1], [-hw * 0.62, 486, 0.72], [hw * 0.18, 478, 0.6]]) { const q = [[-34, 0], [-26, 24], [-8, 38], [6, 27], [22, 30], [34, 0]].map(([a, b]) => [x + a * s, y + b * s]); G.cut(q, C('#ffffff'), { c2: C('#cfe6f2'), border: 1.6, halo: 7 }); G.blob([[x + 6 * s, y + 27 * s], [x + 22 * s, y + 30 * s], [x + 34 * s, y], [x + 2 * s, y]], C('#b5d6e8')); } });
  all({ p: 0.04, home: lowest, anim: sway(12, 0.34, 2) }, () => G.sheet(wave(474, 8, 43, 1), '#439dc9', 340, { seed: 74, edge: 3.4, rough: 1.8, halo: 10 }));
  const h1 = hill(420, 17, 118, 0.6), h2 = hill(346, 15, 150, 2.4), h3 = hill(250, 7, 210, 1);
  all({ p: 0.028, home: lowest }, () => { G.sheet(h1, '#a6cf86', 250, { seed: 75, halo: 14 }); const r = rng(19); for (let i = 0; i < 26; i++) { const x = -hw + r() * hw * 2; G.tree(x, h1(x) - 9 - r() * 26, 0.46 + r() * 0.2, i + 200, '#5d9e4e'); } });
  all({ p: 0.014, home: lowest }, () => {   // hills with fields: wheat, ploughed earth, green crops
    G.sheet(h2, '#86bd64', 190, { seed: 76, halo: 15 }); const r = rng(7); for (let i = 0; i < 9; i++) { const x = -hw + (i + 0.2 + r() * 0.4) * hw * 2 / 9, w = 58 + r() * 40, y = h2(x + w / 2) - 34 - r() * 18, sk = 14 + r() * 12, c = ['#e6c560', '#c9d56e', '#b98a5a', '#f0d684', '#9fca6a'][i % 5], q = [[x, y], [x + sk, y + 24], [x + w + sk, y + 26], [x + w, y + 1]]; G.cut(q, C(c), { border: 1.8, halo: 5, a: 0.2, fan: false }); const d = mix(C(c), C('#5a3d1c'), 0.24); for (let j = 1; j < 7; j++) { const a = j / 7, X0 = x + w * a; G.v(X0 - 0.8, y + a, d); G.v(X0 + 0.8, y + a, d); G.v(X0 + sk + 0.5, y + 24 + a * 2, d); } }
    for (let i = 0; i < 20; i++) { const x = -hw + r() * hw * 2; G.tree(x, h2(x) - 8 - r() * 8, 0.62 + r() * 0.26, i + 300); } });
  if (wide) { G.pic('barn', hw * 0.42, 322, 118, { p: 0.014, home: lowest }); const mx = hw * 0.86, my = 262, mw = 84; G.pic('mill', mx, my, mw, { p: 0.006, home: lowest }); const mh = mw * 251 / 141; G.pic('millr', mx + (0.67 - 0.5) * mw, my + mh * (1 - 0.155), 132, { mid: true, p: 0.006, home: lowest, pivot: [0.5, 0.5], anim: t => [0, 0, -t * 0.5, 1, 1] }); }
  all({ p: 0.004, home: lowest }, () => { G.sheet(h3, '#6fae50', 60, { seed: 77, edge: 5, halo: 17 }); const q = [[-hw * 0.86, 196], [-hw * 0.78, 220], [hw * 0.5, 238], [hw * 0.56, 212]]; G.cut(q, C('#93c96b'), { border: 2.6, halo: 6, a: 0.18, fan: false }); for (let i = 1; i < 12; i++) { const a = i / 12, x = -hw * 0.82 + hw * 1.35 * a, y = 208 + 17 * a; G.poly([[x, y - 1.6], [x, y + 1.6], [x + hw * 0.055, y + 2.3], [x + hw * 0.055, y - 0.9]], WHITE); } });
  G.pic('garage', wide ? -hw * 0.66 : -hw + 112, wide ? 236 : 262, wide ? 236 * k : 118, { p: 0.004, home: lowest });
  { const x = wide ? -hw * 0.4 : hw - 34, y = wide ? 240 : 250, w = wide ? 74 : 52, h = w * 255 / 149; G.pic('pump', x, y, w, { p: 0.004, home: lowest }); G.pic('pumpw', x + (0.67 - 0.5) * w, y + h * (1 - 0.09), w * 0.76, { mid: true, p: 0.004, home: lowest, pivot: [0.5, 0.5], anim: t => [0, 0, t * 1.5, 1, 1] }); }
  all({ p: -0.02, home: lowest }, () => { G.sheet(hill(150, 8, 170, 3), '#579641', -260, { seed: 78, edge: 5, halo: 18, foot: '#47853a', fade: 130 }); const r = rng(77); for (let i = 0; i < 8; i++) { const x = -hw + (i + r()) * hw / 4; G.tree(x, 70 + r() * 44, 0.95 + r() * 0.3, i + 400, '#478a3e'); } });
  all({ p: -0.05, home: lowest }, () => { G.sheet(hill(54, 9, 130, 5), '#3f7f3a', -260, { seed: 79, edge: 5, halo: 18, foot: '#2f6733', fade: 100 }); const r = rng(78); for (let i = 0; i < 4; i++) G.tree(-hw + (i + 0.3 + r() * 0.4) * hw / 2, -8 + r() * 16, 1.5 + r() * 0.4, i + 420, '#3b7a37'); });

  // Tape on the seams, then the flight path over everything.
  const strip = (x, y, a) => { const w = 46, h = 15, z = []; for (let i = 0; i <= 5; i++) z.push([-w - (i % 2) * 3.5, -h + i * h * 0.4]); for (let i = 0; i <= 5; i++) z.push([w + (i % 2) * 3.5, h - i * h * 0.4]); const c = Math.cos(a), s = Math.sin(a), q = z.map(([p, r]) => [x + p * c - r * s, y + p * s + r * c]); G.halo(q, 6, 0.2, { oy: -2, closed: true }); G.poly(q, C('#efdcae', 0.86)); };
  all({}, () => { for (const y of [H.seamA, H.air, yD]) { strip(-hw + (wide ? 210 : 116), y + 2, 1.35); strip(hw - (wide ? 150 : 40), y - 2, 1.8); } });
  all({ k: 2 }, () => G.ribbon(L.line, 9));
  // Birds, made of three folds of paper.
  for (let i = 0; i < 6; i++) { const y = [590, 612, 700, 1118, 1140, 1986][i], R = [120, 128, 190, 160, 170, 210][i], x = [0.1, 0.02, -0.4, 0.34, 0.42, -0.5][i] * Math.min(hw, 640), s = [1.5, 1.2, 1.4, 1.5, 1.2, 1.4][i], w = 0.1 + i * 0.012, wing = q => [[x, y - 2 * s], [x + q * 8 * s, y + 9 * s], [x + q * 24 * s, y + 3 * s], [x + q * 10 * s, y + 3.4 * s]], c = C(i > 4 ? '#54486a' : '#fffdf6'), c2 = C(i > 4 ? '#3f3552' : '#c4d3e2');
    all({ pivot: [x, y], pad: R * 0.3, anim: t => { const a = t * w + i * 1.9; return [Math.cos(a) * R, Math.sin(a * 2) * R * 0.14, 0, 1, Math.sin(t * (5 + i * 0.4) + i) * 0.85 * (Math.sin(t * 0.5 + i) > -0.3 ? 1 : 0.12) + 0.25]; } }, () => { G.poly(wing(-1), c); G.poly(wing(1), c2); }); }
  return G;
}

// ---------- Drawing ----------
export class Poster {
  constructor(canvas) {
    this.canvas = canvas; const g = this.g = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', depth: false, stencil: false }); this.ok = !!g; this.tex = {}; this.earth = null; if (!g) return;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.tex = {}; this.setup(); if (this.L) this.build(this.L); }); this.setup();
    this.ready = fetch(ART + 'earth.json').then(r => r.json()).then(e => { this.earth = e; if (this.L) this.build(this.L); }).catch(() => {});
  }
  setup() {
    const g = this.g, sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error('poster', g.getShaderInfoLog(o)); return o; }, p = this.prog = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); ['aP', 'aU', 'aC'].forEach((n, i) => g.bindAttribLocation(p, i, n)); g.linkProgram(p); g.useProgram(p);
    this.U = Object.fromEntries(['uV', 'uM', 'uO', 'uT', 'uG', 'uK', 'uS', 'uA', 'uPx'].map(n => [n, g.getUniformLocation(p, n)])); g.uniform1i(this.U.uT, 0); g.uniform1i(this.U.uG, 1); this.vao = g.createVertexArray(); this.buf = g.createBuffer(); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    const N = 256, r = rng(9), a = Array.from({ length: 64 * 64 }, r), px = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x / 4, Y = y / 4, i = X | 0, j = Y | 0, u = X - i, v = Y - j, at = (p2, q) => a[(q & 63) * 64 + (p2 & 63)]; px[y * N + x] = 255 * clamp(0.5 + (r() - 0.5) * 0.5 + (((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v) - 0.5) * 0.75, 0, 1); }
    for (let i = 0; i < 260; i++) { let x = r() * N, y = r() * N, d = r() * 6.3; const up = r() < 0.6 ? 46 : -40; for (let k = 0; k < 9 + r() * 14; k++) { const q = ((y | 0) & 255) * N + ((x | 0) & 255); px[q] = clamp(px[q] + up, 0, 255); x += Math.cos(d); y += Math.sin(d); d += (r() - 0.5) * 0.5; } }
    const t = g.createTexture(); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.R8, N, N, 0, g.RED, g.UNSIGNED_BYTE, px); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.activeTexture(g.TEXTURE0);
  }
  load(name) {
    const t = this.tex[name] = { ok: false, a: 0 }, g = this.g, im = new Image(); im.src = ART + name + '.webp';
    im.decode().then(() => { t.t = g.createTexture(); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t.t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); t.ok = true; this.fresh = true; }).catch(() => {});
  }
  rest() { if (this.g) this.canvas.width = this.canvas.height = 1; }   // while the map is closed: no big picture buffer beside the game's
  build(L) {
    this.L = L; const g = this.g; if (!g) return; const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(L.W * dpr), h = Math.round(L.H * dpr); if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    const G = compose(L, this.earth), n = G.n;
    g.bindVertexArray(this.vao); g.bindBuffer(g.ARRAY_BUFFER, this.buf); g.bufferData(g.ARRAY_BUFFER, new Uint8Array(G.buf, 0, n * 20), g.STATIC_DRAW); [[0, 2, g.FLOAT, false, 0], [1, 2, g.FLOAT, false, 8], [2, 4, g.UNSIGNED_BYTE, true, 16]].forEach(([i, s, t, m, o]) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, s, t, m, 20, o); });
    this.draws = G.draws; this.tris = n / 3; for (const d of G.draws) if (d.tex && !this.tex[d.tex]) this.load(d.tex); this.fresh = true;
  }
  draw(cam, t, done) {
    const g = this.g, L = this.L, U = this.U; if (!g || !L || this.lost) return; const vh = L.H / L.u / 2; this.calls = 0;
    g.viewport(0, 0, this.canvas.width, this.canvas.height); g.clearColor(0.17, 0.13, 0.35, 1); g.clear(g.COLOR_BUFFER_BIT); g.useProgram(this.prog); g.bindVertexArray(this.vao); g.uniform3f(U.uV, 2 * L.u / L.W, 2 * L.u / L.H, cam); g.uniform1f(U.uPx, 0.6 * L.W / L.u / this.canvas.width * 1.4);
    for (const d of this.draws) {
      const dy = d.p ? (cam - d.home) * d.p : 0; if (d.y1 + dy < cam - vh - 12 || d.y0 + dy > cam + vh + 12) continue; let a = 1; if (d.tex) { const x = this.tex[d.tex]; if (!x?.ok) continue; a = x.a = Math.min(1, x.a + 0.08); g.bindTexture(g.TEXTURE_2D, x.t); }
      const m = d.anim ? d.anim(t) : null, c = m ? Math.cos(m[2]) : 1, s = m ? Math.sin(m[2]) : 0; g.uniform4f(U.uM, c * (m ? m[3] : 1), -s * (m ? m[4] : 1), s * (m ? m[3] : 1), c * (m ? m[4] : 1)); g.uniform4f(U.uO, m ? m[0] : 0, dy + (m ? m[1] : 0), d.pivot ? d.pivot[0] : 0, d.pivot ? d.pivot[1] : 0);
      g.uniform1i(U.uK, d.k); g.uniform1f(U.uA, a); if (d.k === 2) g.uniform1f(U.uS, d.plain ? -1 : done); g.drawArrays(g.TRIANGLES, d.first, d.count); this.calls++;
    }
  }
}
