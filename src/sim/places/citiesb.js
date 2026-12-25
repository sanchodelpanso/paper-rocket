// Towns of South America: Cusco, La Paz, Valparaíso, Ushuaia, a town in the Pampas and one in Patagonia. (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
// The town planner lays out what is level (`city`); houses on slopes stand in rows that follow the hill (Rows.hill below), houses along a road of the place's own in Rows.street.
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, rng, smooth, table } from './shape.js';


const RAD = Math.PI / 180, far = (u, v, a, b) => Math.hypot(u - a, v - b);
// Mountains as painters block them in: every summit [u, v, height, slope, faces, turn°] is a pyramid of flat faces, smaller ones lean on its edges, and shallow gullies run down its faces. The highest wins.
function massif(seed, tops, base, o = {}) {
  const r = rng(seed), S = [], add = (x, y, z, m, n, a0) => {
    const F = []; for (let i = 0; i < n; i++) { const a = a0 + (i + r.in(-0.22, 0.22)) * 6.2832 / n; F.push(Math.cos(a), Math.sin(a), m * r.in(0.9, 1.14)); }
    S.push({ x, y, z, F, n, R: ((z - base) / (m * 0.9) * 1.5) ** 2, w: r.in(13, 24), g: z - base > 40 ? r.in(0.16, 0.27) : 0.07, s: r() * 50 }); return S[S.length - 1];
  };
  for (const [x, y, z, m = 1, n = 5, a = 20, kids = o.kids ?? 7] of tops) {
    const t = add(x, y, z, m, n, a * RAD), H = z - base;
    for (let k = 0; k < kids; k++) { const a = r() * 6.2832, f = r.in(0.34, 0.9), d = f * H / m * 0.86, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d, zz = z - f * H * r.in(0.78, 1); add(X, Y, zz, m * r.in(1.05, 1.5), 3 + (r() * 3 | 0), r() * 6.28); }
  }
  S.sort((a, b) => b.z - a.z);
  return (u, v) => {
    let h = -99; for (const q of S) { if (q.z <= h) break; const x = u - q.x, y = v - q.y, d2 = x * x + y * y; if (d2 > q.R) continue; let z = 1e9, k = 0, F = q.F; for (let i = 0; i < q.n; i++) { const e = q.z - F[3 * i + 2] * (x * F[3 * i] + y * F[3 * i + 1]); if (e < z) { z = e; k = i; } }
      if (z <= h) continue; const d = Math.sqrt(d2), t = (y * F[3 * k] - x * F[3 * k + 1]) / q.w + q.s, g = Math.abs(t - Math.floor(t) - 0.5) * 2; z -= q.g * Math.min(26, Math.max(0, d - 6)) * g; if (z > h) h = z; }
    return h;
  };
}
// Steps up a hill: x metres into it, `run` metres a step, each `rise` high with a steep face.
const steps = (x, run, rise, face = 0.24) => { const k = Math.floor(x / run); return x <= 0 ? 0 : rise * (k + smooth(1 - face, 1, x / run - k)); };

// ---- Houses in rows. Everything that stands or runs somewhere is kept as a box, so nothing touches. SIZE: width and depth of the models used here.
const SIZE = { cus_house_a: [12.5, 10.3], cus_house_b: [9.8, 9.7], cus_house_c: [11, 9.7], cus_house_d: [12.4, 9.9], lpb_brick_a: [6.3, 6.5], lpb_brick_b: [8, 7.2], lpb_brick_c: [5.9, 6.3], lpb_brick_d: [8.2, 6.9], lpb_brick_e: [6.9, 6.3], lpb_row_a: [22, 6.5], lpb_row_b: [22, 6.5], lpb_row_c: [22, 6.5],
  lpb_cholet_a: [10.3, 10.7], lpb_cholet_b: [10.3, 10.7], lpb_cholet_c: [10.3, 10.7], vap_house_a: [7.2, 9.4], vap_house_b: [8.6, 8.7], vap_house_c: [9, 8.8], vap_house_d: [9.8, 8.8], vap_house_e: [6.9, 8.5], vap_row_a: [22, 7], vap_row_b: [22, 7], vap_row_c: [22, 7],
  ush_house_a: [7.8, 9.7], ush_house_b: [9.7, 8.8], ush_house_c: [9.3, 8.1], ush_house_d: [8.4, 8.8], pat_house_a: [10.6, 8.5], pat_house_b: [8.7, 8.2], pat_house_c: [10, 9.2], pat_house_d: [9.4, 8.4], pam_house_a: [11.3, 9.7], pam_house_b: [10.3, 9.7], pam_house_c: [9.1, 10.2] };
class Rows {
  constructor(set, seed) { this.set = set; this.r = rng(seed); this.cells = new Map(); this.count = 0; }
  each(b, fn) { const m = Math.hypot(b.w, b.d) / 2, c = 24; for (let i = Math.floor((b.u - m) / c); i <= Math.floor((b.u + m) / c); i++) for (let j = Math.floor((b.v - m) / c); j <= Math.floor((b.v + m) / c); j++) if (fn(i * 4096 + j)) return true; return false; }
  box(u, v, w, d, turn = 0) { const b = { u, v, w, d, c: Math.cos(turn * RAD), s: Math.sin(turn * RAD) }; return b; }
  keep(...a) { const b = this.box(...a); this.each(b, k => { const l = this.cells.get(k); if (l) l.push(b); else this.cells.set(k, [b]); }); return this; }     // nothing may stand here
  road(P, w) { for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], l = far(a[0], a[1], b[0], b[1]); this.keep((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l + 1, w, Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD); } return this; }
  free(b) { return !this.each(b, k => (this.cells.get(k) || []).some(q => touch(b, q))); }
  // One house, if there is room (and this.ok(u, v), if it is set, has nothing against it): gap metres at its sides, deep metres before and behind it.
  put(kind, u, v, turn, o = {}, gap = 0.5, deep = 0.8) { const [w, d] = SIZE[kind], z = o.size || 1; if (this.ok && !this.ok(u, v)) return false; if (!this.free(this.box(u, v, w * z + 2 * gap, d * z + 2 * deep, turn))) return false; this.keep(u, v, w * z, d * z, turn); this.set(kind, u, v, turn, o); this.count++; return true; }
  // foot: the models have so much foundation under their floor, so on a slope they stand higher instead of deep in the hill.
  // Houses on a hillside h(u, v): one seed after the other, then along the hill to both sides, all of them looking downhill. pick(u, v, h, r) says which house, as [kind, options], or null where none may stand.
  hill(h, box, pick, { gap = [0.3, 1.2], deep = 1.6, step = 6, least = 0.08, most = 0.75, seeds = null, foot = 0 } = {}) {
    const r = this.r, [u0, v0, u1, v1] = box, L = seeds || []; if (!seeds) { for (let v = v0; v <= v1; v += step) for (let u = u0; u <= u1; u += step) L.push([u + r.in(-1.5, 1.5), v + r.in(-1.5, 1.5)]); }
    const g = [0, 0, 0], grad = (u, v) => { const e = 3; g[0] = (h(u + e, v) - h(u - e, v)) / 6; g[1] = (h(u, v + e) - h(u, v - e)) / 6; g[2] = Math.hypot(g[0], g[1]); return g[2]; };
    for (const [su, sv] of L) { if (su < u0 || su > u1 || sv < v0 || sv > v1) continue; const z = h(su, sv), at = [0, 0]; if (grad(su, sv) < least || g[2] > most) continue;
      for (const side of [1, -1]) { let u = su, v = sv, before = 0, miss = 0; for (let n = 0; n < 60 && miss < 3; n++) {
        const q = pick(u, v, h(u, v), r); if (!q || grad(u, v) < least || g[2] > most) { if (!n) break; miss++; before = 0; } else { const [kind, o = {}] = q, w = SIZE[kind][0] * (o.size || 1), turn = Math.atan2(-g[0], g[1]) / RAD;
          if (n) { const k = side * (before / 2 + w / 2 + r.in(...gap)); u += -g[1] / g[2] * k; v += g[0] / g[2] * k; if (grad(u, v) < least || g[2] > most) { miss++; before = 0; continue; } const e = (z - h(u, v)) / g[2]; u += g[0] / g[2] * clamp(e, -3, 3); v += g[1] / g[2] * clamp(e, -3, 3); grad(u, v); }
          if (pick(u, v, h(u, v), r) && this.put(kind, u, v, Math.atan2(-g[0], g[1]) / RAD, foot ? { ...o, sink: 0.2 - Math.min(foot, g[2] * SIZE[kind][1] * 0.42) } : o, 0.15, deep)) { before = w; miss = 0; continue; } if (!n) break; before = 5; miss++; } } }
    } return this;
  }
  // A block of the old towns: houses wall to wall round a court. box: [a0, b0, a1, b1] in the grid G; deep: metres of a house; sides: which of the four are built ('n' b1, 's' b0, 'e' a1, 'w' a0).
  block(G, [a0, b0, a1, b1], pick, { deep = 8.5, wide = 11, sides = 'nsew' } = {}) {
    const put = (a, b, l, t) => { const q = pick(a, b, this.r); if (!q) return; const [kind, o = {}] = q, [w, d] = SIZE[kind], [u, v] = G.to(a, b); this.keep(u, v, l, deep, G.turn + t); this.set(kind, u, v, G.turn + t, { ...o, size: [(l + 0.15) / w, o.size || 1, deep / d] }); this.count++; };
    const run = (x0, x1, fn) => { const l = x1 - x0; if (l < 5) return; const n = Math.max(1, Math.round(l / wide)), k = Array.from({ length: n }, () => this.r.in(0.85, 1.15)), all = k.reduce((x, y) => x + y); let x = x0; for (const q of k) { const w = q / all * l; fn(x + w / 2, w); x += w; } };
    const S = sides.includes('s'), N = sides.includes('n'); if (S) run(a0, a1, (x, w) => put(x, b0 + deep / 2, w, 0)); if (N) run(a0, a1, (x, w) => put(x, b1 - deep / 2, w, 180));
    const lo = b0 + (S ? deep : 0), hi = b1 - (N ? deep : 0); if (sides.includes('w')) run(lo, hi, (x, w) => put(a0 + deep / 2, x, w, -90)); if (sides.includes('e')) run(lo, hi, (x, w) => put(a1 - deep / 2, x, w, 90)); return this;
  }
  // Houses along a road [[u, v]…], `off` metres from its middle to their fronts, on both sides or one (1: left of the way, −1: right).
  street(P, off, pick, { sides = [1, -1], gap = [0.6, 2.5], from = 0, to = 1e9 } = {}) {
    const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + far(P[i][0], P[i][1], P[i - 1][0], P[i - 1][1])); const end = Math.min(to, S[S.length - 1]), at = s => { let i = 1; while (i < P.length - 1 && S[i] < s) i++; const k = clamp((s - S[i - 1]) / (S[i] - S[i - 1]), 0, 1), a = P[i - 1], b = P[i], l = S[i] - S[i - 1]; return [mix(a[0], b[0], k), mix(a[1], b[1], k), (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    for (const side of sides) for (let s = from; s < end;) { const [u0, v0] = at(s), q = pick(u0, v0, side, this.r); if (!q) { s += 4; continue; } const [kind, o = {}] = q, z = o.size || 1, [w, d] = SIZE[kind], [u, v, x, y] = at(s + w * z / 2); if (s + w * z > end + 2) break;
      const nx = -y * side, ny = x * side, k = off + (o.back || 0) + d * z / 2; if (this.put(kind, u + nx * k, v + ny * k, Math.atan2(-nx, ny) / RAD, o, 0.1, 0.2)) s += w * z + this.r.in(...gap); else s += 2; } return this;
  }
}
const touch = (a, b) => { for (const [x, y] of [[a.c, a.s], [-a.s, a.c], [b.c, b.s], [-b.s, b.c]]) { const e = q => q.w / 2 * Math.abs(q.c * x + q.s * y) + q.d / 2 * Math.abs(-q.s * x + q.c * y); if (Math.abs((b.u - a.u) * x + (b.v - a.v) * y) > e(a) + e(b)) return false; } return true; };
// A function of the ground, remembered on a grid of e metres (for the thousands of questions a town's rows of houses ask).
const fallOf = (h, e = 4) => (u, v) => { const q = [h(u - e, v - e), h(u + e, v - e), h(u - e, v + e), h(u + e, v + e)]; return Math.max(...q) - Math.min(...q); };   // how far the ground falls under a house
const lazy = (f, e = 3) => { const n = 260, T = new Float32Array(n * n).fill(NaN), at = (i, j) => { const k = i * n + j; return T[k] === T[k] ? T[k] : (T[k] = f((i - n / 2) * e, (j - n / 2) * e)); }; return (u, v) => { const x = clamp(u / e + n / 2, 0, n - 2), y = clamp(v / e + n / 2, 0, n - 2), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; return (at(i, j) * (1 - b) + at(i, j + 1) * b) * (1 - a) + (at(i + 1, j) * (1 - b) + at(i + 1, j + 1) * b) * a; }; };
const hash = (i, j) => { const k = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return k - Math.floor(k); };

// A street grid of a town: a metres along its first direction (degrees from the picture's right), b along the second.
const gridOf = ([u0, v0], turn) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD); return { to: (a, b) => [u0 + a * c - b * s, v0 + a * s + b * c], a: (u, v) => (u - u0) * c + (v - v0) * s, b: (u, v) => -(u - u0) * s + (v - v0) * c, turn }; };
const nearest = L => { const F = L.map(p => lineAt(p)); return (u, v) => { let d = 1e9; for (const f of F) d = Math.min(d, f(u, v)); return d; }; };

// A quay {at, w, d, t}: paved deck in pieces of about 12 m, a harbour wall round it (its sides 'nsew' in its own frame; s: front).
function quay(set, { at: [u, v], w, d, t }, level, sides = 'nsew') {
  const c = Math.cos(t * RAD), s = Math.sin(t * RAD), put = (k, x, y, turn, size) => set(k, u + x * c - y * s, v + x * s + y * c, t + turn, { h: level, sink: 0, size, room: 0 }), nx = Math.max(1, Math.round(w / 12)), ny = Math.max(1, Math.round(d / 12)), a = w / nx, b = d / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) put('quay_deck', -w / 2 + a * (i + 0.5), -d / 2 + b * (j + 0.5), 0, [a / 12, 1, b / 12]);
  for (let i = 0; i < nx; i++) { const x = -w / 2 + a * (i + 0.5); if (sides.includes('s')) put('quay_wall', x, -d / 2 + 0.9, 0, [a / 12, 1, 1]); if (sides.includes('n')) put('quay_wall', x, d / 2 - 0.9, 180, [a / 12, 1, 1]); }
  for (let j = 0; j < ny; j++) { const y = -d / 2 + b * (j + 0.5); if (sides.includes('e')) put('quay_wall', w / 2 - 0.9, y, 90, [b / 12, 1, 1]); if (sides.includes('w')) put('quay_wall', -w / 2 + 0.9, y, -90, [b / 12, 1, 1]); }
}
// A turning loop at the end of a road, r metres round: (u, v) is on it, dir (degrees) the way the road comes in.
export const turnLoop = (u, v, dir, r = 7, kind = 'road', w = 5) => { const x = u + r * Math.cos(dir * RAD), y = v + r * Math.sin(dir * RAD), P = []; for (let k = 0; k < 14; k++) { const t = (dir + 180 + k * 360 / 14) * RAD; P.push([x + r * Math.cos(t), y + r * Math.sin(t)]); } P.push(P[0]); return { p: P, w, kind }; };
const loopAt = (P, o) => { const n = P.length, a = P[n - 2], b = P[n - 1]; return turnLoop(b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD, ...(o || [])); };
const inFrame = ({ at: [u, v], t }) => (x, y) => [u + x * Math.cos(t * RAD) - y * Math.sin(t * RAD), v + x * Math.sin(t * RAD) + y * Math.cos(t * RAD)];
// A field [u, v, w, d, turn°] full of one crop, and a fence along a line, as `things`; a row of trees as `trees`.
const crop = (kind, [u, v, w, d, t], a = 12.4, b = 12) => { const f = inFrame({ at: [u, v], t }), L = [], nx = Math.max(1, Math.round(w / a)), ny = Math.max(1, Math.round(d / b)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) L.push([kind, ...f(-w / 2 + w / nx * (i + 0.5), -d / 2 + d / ny * (j + 0.5)), t, { size: [w / nx / a, 1, d / ny / b], sink: 0.05, room: 0 }]); return L; };
const fence = P => along(P, 5.05).map(([u, v, t]) => ['fence', u, v, t, { sink: 0.05, room: 0 }]);
const row = (kind, P, step, size, jit = 0.5, seed = 1) => along(P, step).map(([u, v], i) => [kind, u + jit * (hash(i, seed) - 0.5) * 2, v + jit * (hash(seed, i) - 0.5) * 2, size * (0.82 + 0.36 * hash(i, seed + 5)), 360 * hash(i, 3)]);

// ======== Cusco: a town of red roofs in a high valley, between terraced hills, the walls of Sacsayhuamán and snow peaks ========
const CZ = 38, cusRaw = massif(11, [[-236, 88, 182, 1.05, 4, 100, 10], [-168, 196, 158, 1.05, 4, 60, 6], [-158, 104, 96, 1.25, 4, 10, 3], [-80, 152, 132, 2.2, 4, 35, 1], [-55, 146, 102, 2.2, 4, 10, 1], [116, 172, 152, 1.0, 4, 52, 8], [190, 176, 108, 1.2, 4, 10, 4], [262, 104, 164, 1.0, 4, 80, 8], [218, 56, 88, 1.1, 4, 20, 4]], 30);
const cusGate = lineAt([[37, 76, 13], [20, 110, 13], [8, 150, 14], [2, 200, 17], [-4, 260, 22], [-8, 330, 30]]), cusPeaks = (u, v) => { const h = cusRaw(u, v), d = h > 34 && v > 60 ? cusGate(u, v) : 999; return d < 110 ? Math.min(h, 33 + 1.25 * Math.max(0, d)) : h; };   // the green valley between them
const CG = gridOf([4, -50], -25), CUSROADS = [['major', -23, -92, -23, 128], ['major', 23, -92, 23, 128], ['minor', -60, -92, -60, 56], ['minor', 60, -92, 60, 128], ['minor', 94, -56, 94, 90],
  ['minor', -60, -92, 60, -92], ['minor', -60, -56, 94, -56], ['major', -60, -21, 94, -21], ['major', -60, 21, 94, 21], ['minor', -60, 56, 94, 56], ['minor', -23, 90, 94, 90], ['minor', -23, 128, 60, 128]].map(([cls, a, b, c, d]) => ({ cls, p: [CG.to(a, b), CG.to(c, d)] }));
const cusStreet = nearest(CUSROADS.map(q => q.p)), SAX = [-104, 62], sax = (u, v) => Math.hypot((u - SAX[0]) / 1.5, v - SAX[1]) + 1.2 * noise(u / 18, v / 18, 5);
const SAXSTEP = [[52, 5], [43, 10], [34, 15], [25, 20]];
const cusLeft = (u, v) => -76 - CG.a(u, v) + 4 * noise(u / 40, v / 40, 6), cusRight = (u, v) => CG.a(u, v) - 111 + 4 * noise(u / 36, v / 36, 7);
function cusco(u, v) {
  const out = smooth(16, 60, cusStreet(u, v)); let h = CZ + out * (1.6 + 1.6 * fbm(u / 42, v / 42, 8, 3)) - 9 * smooth(95, 200, v) * smooth(120, 40, Math.abs(u - 14));
  const l = cusLeft(u, v), r = cusRight(u, v); if (l > 0) h = Math.max(h, CZ + Math.min(24, steps(l, 8.5, 2.5))); if (r > 0) h = Math.max(h, CZ + Math.min(38, steps(r, 8.2, 2.9)));
  const s = sax(u, v); if (s < 60) { let k = 0; for (const [e] of SAXSTEP) k += 6.4 * smooth(e + 0.5, e - 3.5, s); h = Math.max(h, CZ + 2.5 * smooth(62, 54, s) + k + 1.2 * smooth(20, 4, s) + (s < 24 ? 0.8 * noise(u / 7, v / 7, 9) : 0)); }
  return Math.max(h, cusPeaks(u, v));
}
const CROPS = [[0.42, 0.56, 0.20], [0.62, 0.66, 0.24], [0.80, 0.68, 0.26], [0.50, 0.50, 0.20], [0.66, 0.50, 0.28], [0.36, 0.50, 0.22], [0.70, 0.72, 0.30]];
const CUSCO = {
  id: 'cusco', plain: true, pic: 'sa-cusco', name: 'Cusco', at: [-12.9, -71.3], bearing: 30, rim: [[0, 10, 190], [-205, 125, 140], [-70, 165, 118], [116, 170, 135], [240, 95, 135], [130, -20, 125]], fade: 50, wild: 0.15, land: (u, v) => cusco(u, v),
  look(u, v, o) {
    const m = cusPeaks(u, v), h = cusco(u, v), l = cusLeft(u, v), r = cusRight(u, v), s = sax(u, v); o.farm = 0; o.wood = 0; o.floor = 34; o.biome = 'meadow'; o.col = [0.46, 0.60, 0.24]; o.c = 0.8;
    if (m > h - 0.6) { o.rock = 1; o.tone = v > 40 && u > 40 ? 0.85 : 0.25; o.snow = u < -120 ? 104 : u > 100 ? 122 : 200; o.style = 'greywall'; o.s = u > 20 ? 0.7 : 0.35; return; }
    if (s < 59) { o.style = 'terraces'; o.s = 0.9; o.col = [0.52, 0.62, 0.26]; return; }
    const x = l > 0 ? l / 8.5 : r > 0 ? r / 8.2 : -1; if (x > 0 && x < 10) { o.style = 'andenes'; o.s = 1; const k = Math.floor(x), q = Math.floor(CG.b(u, v) / 15 + 0.4 * k); o.col = CROPS[Math.floor(hash(k + (l > 0 ? 3 : 40), q) * CROPS.length)]; o.c = 1; }
  },
  city: { at: CG.to(12, 18), size: 1.75, pattern: 'city', style: 'cus', seed: 41, turn: -25, streets: CUSROADS, houses: false, square: CG.to(0, 0), monument: ['fountain', 0.85], areas: [], slots: [] },
  paths: [{ p: [CG.to(-23, 128), [20, 110], [8, 150], [2, 200], [-4, 260], [-8, 300]], w: 5 }],
  build({ set, r }) {
    // The blocks: closed rings of houses round courts, churches and arcades on the square.
    const S = new Rows(set, 13), A = [-60, -23, 23, 60, 94], B = [-92, -56, -21, 21, 56, 90, 128], kinds = ['cus_house_a', 'cus_house_b', 'cus_house_c', 'cus_house_d'], house = (a, b, r) => [r.pick(kinds), { size: r.in(0.86, 1.12) }], half = [2.5, 3.25, 3.25, 2.5, 2.5];
    set('cus_plaza', ...CG.to(0, 0), CG.turn, { size: [1.12, 1, 1.12], sink: 0, room: 0 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) {
      if (i === 1 && j === 2 || i === 0 && j > 3 || i === 3 && (j === 0 || j === 5)) continue; const e = 1.7, b = [A[i] + half[i] + e, B[j] + (j === 2 || j === 3 ? 3.25 : 2.5) + e, A[i + 1] - half[i + 1] - e, B[j + 1] - (j === 1 || j === 2 ? 3.25 : 2.5) - e];
      if (i === 0 && j === 2) { set('cus_cathedral', ...CG.to(b[2] - 13, 1), CG.turn + 90, { size: 1.12, sink: 0.1 }); S.block(CG, [b[0], b[1], b[0] + 5.6, b[3]], house, { deep: 5.6, sides: 'w' }); continue; }
      if (i === 1 && j === 3) { set('cus_compania', ...CG.to(9, b[1] + 13.6), CG.turn, { size: 1.18, sink: 0.1 }); set('cus_arcade', ...CG.to(b[0] + 7.5, b[1] + 5.6), CG.turn); S.block(CG, [b[0], b[1] + 11.2, 0, b[3]], house, { sides: 'nw' }); S.block(CG, [18, b[1], b[2], b[3]], house, { deep: 7, sides: 'e' }); continue; }
      if (i === 2 && j === 2) { for (const y of [-12, 0.2, 12.4]) set('cus_arcade', ...CG.to(b[0] + 5.6, y), CG.turn - 90, { size: [0.89, 1, 1] }); S.block(CG, [b[0] + 11, b[1], b[2], b[3]], house, { sides: 'nse' }); continue; }
      if (i === 1 && j === 1) { for (const x of [-12.2, 0, 12.2]) set('cus_arcade', ...CG.to(x, b[3] - 5.6), CG.turn + 180, { size: [0.89, 1, 1] }); S.block(CG, [b[0], b[1], b[2], b[3] - 11], house, { sides: 'sew' }); continue; }
      S.block(CG, b, house, { deep: j === 3 || i === 3 ? 8 : 8.5 });
    }
    this.count = S.count;
    // the walls of Sacsayhuamán: four lines round the front of the hill
    SAXSTEP.forEach(([e], k) => { const P = []; for (let a = -160 + 4 * k; a <= -14; a += 2) P.push([SAX[0] + 1.5 * (e + 0.6) * Math.cos(a * RAD), SAX[1] + (e + 0.6) * Math.sin(a * RAD)]); for (const [u, v, t] of along(P, 13.6, 7)) if (cusPeaks(u, v) < CZ + 3) set('cus_wall', u, v, t, { size: [1, 1.42, 1.1], room: 0.5, sink: 0.4, h: CZ + 2.4 + 6.4 * k }); });
  },
  // rows of tall dark trees along the edge of town, on both sides, and small trees on the square and in the courts
  trees: [...[[-69, -96, -69, 40, 6.5], [-78, -90, -78, -30, 7], [103, -58, 103, 88, 6.5], [66, -92, 66, -60, 6]].flatMap(([a, b, c, d, s], i) => { const L = []; for (let t = 0, l = Math.abs(d - b); t < l; t += s) if (hash(i, t) > 0.22) L.push(['tree_cypress', ...CG.to(a + 3 * hash(t, i) - 1.5, b + t), 0.85 + 0.5 * hash(t, 7)]); return L; }),
    ...[-1, 1].flatMap(x => [-1, 1].flatMap(y => [[12.5, 7.5], [8, 11.5], [15, 12]].map(([a, b], i) => [i ? 'tree_oak' : 'tree_cypress', ...CG.to(x * a, y * b), i ? 0.42 : 0.4]))),
    ...[[-42, -74], [0, -76], [42, -74], [-42, -39], [42, -39], [0, -45], [78, -38], [44, 38], [78, 38], [42, 73], [0, 73], [0, 109], [42, 109], [42, 0]].flatMap(([a, b], i) => [[-3, 2], [4, -2]].map(([x, y], k) => ['tree_oak', ...CG.to(a + x, b + y), 0.5 + 0.2 * hash(i, k)]))],
  plant: [
    [1100, (u, v, h, rise, w) => { const m = cusPeaks(u, v), l = cusLeft(u, v), r = cusRight(u, v), s = sax(u, v); return cusStreet(u, v) > 11 && s > 60 && h - m < 1.5 && h < 60 && rise < 0.8 && w < (l > 8 && l < 76 || r > 8 && r < 74 ? 0.10 : 0.6) ? [w < 0.05 ? 'tree_cypress' : w < 0.22 ? 'tree_oak' : 'tree_shrub', 0.8 + 0.5 * w] : null; }],
  ],
  fly: [{ name: 'Over the square and out through the green valley', kind: 'through', way: [[20, -200, 45], [24, -100, 38], [20, 20, 42], [18, 100, 30], [6, 150, 26], [0, 200, 28], [-6, 260, 36]], room: 14 }],
};

// ======== La Paz: a bowl full of brick houses, dug into the golden high plain, cable cars over it, Illimani behind ========
const LF = 12, LC = [48, 4];   // the bowl's floor and its middle
// Where the plain breaks off into the bowl: [u, v] round it, anticlockwise from the right.
const LRIM = [[206, 14], [200, 52], [178, 80], [140, 98], [92, 108], [40, 122], [-20, 128], [-66, 120], [-112, 108], [-150, 92], [-172, 66], [-168, 30], [-128, 6], [-86, -8], [-60, -14], [-38, -20], [-18, -30], [-4, -50], [12, -66], [34, -78], [60, -85], [92, -88], [128, -84], [162, -66], [190, -30]];
const lpAngle = (u, v) => Math.atan2(v - LC[1], u - LC[0]), LRAD = (() => { const P = curve(LRIM, 3, true), f = ringAt(P), T = new Float64Array(721); for (let i = 0; i <= 720; i++) { const a = i / 720 * 6.28318 - 3.14159; let d = 20, q; while (d < 330 && (q = f(LC[0] + Math.cos(a) * d, LC[1] + Math.sin(a) * d)) < 0) d += Math.max(1, Math.floor(-2 * q - 0.001)) / 2; T[i] = Math.min(330, d); } return T; })();
const lpRad = a => { const x = (a + 3.14159) / 6.28318 * 720, i = clamp(Math.floor(x), 0, 719); return mix(LRAD[i], LRAD[i + 1], x - i); };
const LROADS = [0.24, 0.56], LFLOOR = 45;   // the ring roads: how far up the slope
const lpGate = lineAt([[34, 70, 10], [24, 110, 14], [4, 150, 14], [-20, 190, 14], [-34, 240, 16], [-36, 300, 20], [-30, 370, 34]]), lpNoise = (u, v) => 1.2 * fbm(u / 50, v / 50, 21, 2);
// The slope inside: 0 at the floor … 1 at the edge; level where a ring road runs.
function lpIn(u, v) {
  const d = Math.hypot(u - LC[0], v - LC[1]), a = lpAngle(u, v), B = lpRad(a), S = B - LFLOOR, s = d - LFLOOR; if (s <= 0) return LF + 0.02 * s; if (s >= S) return 999;
  let q = s; for (const f of LROADS) q -= clamp(s - (f * S - 4), 0, 8) * 0.85; const E = S - 2 * 8 * 0.85, wall = 7.5, t = q / (E - wall), top = 48 - 12;
  return t < 1 ? LF + (top - LF) * (0.30 * t * t + 0.70 * t) : top + 12 * smooth(0, 1, (q - (E - wall)) / wall) ** 0.8;
}
const lpPeaks = massif(23, [[62, 280, 198, 0.95, 4, 82, 9], [116, 292, 186, 0.95, 5, 30, 7], [168, 290, 164, 1.0, 4, 50, 6], [222, 280, 118, 1.1, 4, 20, 3], [-200, 232, 166, 1.12, 4, 80, 6], [-138, 274, 138, 1.2, 4, 40, 3], [-98, 268, 128, 1.3, 4, 10, 2], [-276, 186, 132, 1.1, 4, 60, 4], [300, 226, 138, 1.2, 4, 80, 4], [340, 150, 118, 1.2, 4, 30, 3]], 38);
const lpFoot = (u, v) => Math.min(lpPeaks(u, v), 47 + 1.4 * Math.max(0, Math.hypot(u - LC[0], v - LC[1]) - lpRad(lpAngle(u, v)) - 46));   // the mountains stand back from the edge
function lapaz(u, v) {
  const side = smooth(-10, 60, v), rim = 48 + 3.2 * side + lpNoise(u, v) * smooth(2, 30, Math.hypot(u - LC[0], v - LC[1]) - lpRad(lpAngle(u, v)) - 14); let h = lpIn(u, v); h = h > 900 ? rim : h * (1 + 0.066 * side * smooth(30, 48, h));
  const g = lpGate(u, v), f = mix(LF + 5, 34, smooth(60, 330, v)), m = lpFoot(u, v); if (g < 90) h = Math.min(h, f + Math.max(0, g) * 0.42 + 9 * smooth(30, 38, g)); return Math.max(h, g < 130 ? Math.min(m, f + 1.45 * Math.max(0, g)) : m);
}
const LPLAKE = [[-196, -62], [-150, -46], [-112, -44], [-86, -36], [-73, -41], [-52, -29], [-44, -37], [-51, -50], [-37, -62], [-45, -70], [-64, -79], [-69, -66], [-78, -58], [-86, -70], [-98, -90], [-130, -112], [-190, -120]], lpLake = ringAt(LPLAKE);
const lpRing = (at, a0, a1) => { const P = []; for (let a = a0; a <= a1; a += 3) { const f = at(a); const r = a * RAD, w = ((r + 3.14159) % 6.28318 + 6.28318) % 6.28318 - 3.14159, d = LFLOOR + f * (lpRad(w) - LFLOOR); P.push([LC[0] + Math.cos(r) * d, LC[1] + Math.sin(r) * d]); } return P; };
const lpTop = (a0, a1, o) => { const P = []; for (let a = a0; a <= a1; a += 2.5) { const r = a * RAD, w = ((r + 3.14159) % 6.28318 + 6.28318) % 6.28318 - 3.14159, d = lpRad(w) + o; P.push([LC[0] + Math.cos(r) * d, LC[1] + Math.sin(r) * d]); } return curve(P.filter((_, i) => i % 2 === 0), 5); };
// The lower ring runs all the way round; the upper one is in two halves that come down to it at both ends; the streets along the edge go round a row of houses.
const lpDown = (a0, a1, k = 34) => lpRing(a => LROADS[0] + (LROADS[1] - LROADS[0]) * smooth(0, 1, (a - a0) / k) * smooth(0, 1, (a1 - a) / k), a0, a1);
const LPR = { low: lpRing(() => LROADS[0], 0, 360), high: lpDown(-100, 72), highL: lpDown(112, 206), left: lpTop(124, 163, 9), right: lpTop(2, 62, 9) };
const LPCABLE = [[[-124, 118], [44, 16], [[-108, 96], [-68, 66], [-28, 42], [10, 26]]], [[184, 92], [76, 14], [[166, 76], [138, 56], [106, 34]]], [[-62, 136], [106, 118], [[-40, 118], [84, 100]]]];
const LG = gridOf([42, -2], -28), LSTREETS = [['major', -26, -19, 46, -19], ['major', -26, 19, 46, 19], ['minor', -26, -19, -26, 19], ['minor', 9, -19, 9, 19], ['minor', 46, -19, 46, 19]].map(([cls, a, b, c, d]) => ({ cls, p: [LG.to(a, b), LG.to(c, d)] }));
const LAPAZ = {
  id: 'lapaz', plain: true, pic: 'sa-la-paz', name: 'La Paz', at: [-16.75, -67.1], bearing: 60, rim: [[20, 10, 205], [80, 260, 170], [-170, 170, 145], [-110, 250, 120], [270, 180, 125], [-120, -40, 120]], fade: 55, wild: 0, land: (u, v) => lapaz(u, v),
  lakes: [{ n: 'the lake on the Altiplano', level: 43.4, ring: LPLAKE }], water: 'turquoise',
  look(u, v, o) {
    const m = lpFoot(u, v), h = lapaz(u, v); o.farm = 0; o.wood = 0; o.floor = 40; o.biome = 'steppe'; o.col = [0.80, 0.66, 0.34]; o.c = 0.9;
    if (m > h - 0.6) { o.rock = 1; o.tone = 0.1; o.snow = u > 10 && u < 215 ? 100 : 106; o.style = 'cliff'; o.s = 0.25; return; }
    const d = Math.hypot(u - LC[0], v - LC[1]), B = lpRad(lpAngle(u, v)); if (d < B + 1 || lpGate(u, v) < 34 && v > 0) { o.style = 'clay'; o.s = 0.5; o.col = [0.66, 0.60, 0.32]; o.c = 0.9; if (d > B - 12) { o.style = 'cliff'; o.s = 1; } return; }
    const w = lpLake(u, v); if (w > 0 && w < 26) { o.col = [0.62, 0.68, 0.30]; o.c = 0.85 * (1 - w / 30) + 0.1; } if (w < 9) { o.style = 'cliff'; o.s = 1; } else { o.style = 'gold'; o.s = 0.5; }
  },
  paths: [{ p: [[262, -34], [240, -14], ...LPR.right], w: 6, kind: 'road' }, { p: LPR.low, w: 5, kind: 'road' }, loopAt(LPR.right), loopAt(LPR.left), loopAt([...LPR.left].reverse()), { p: LPR.high, w: 5, kind: 'road' }, { p: LPR.highL, w: 5, kind: 'road' }, { p: LPR.left, w: 6, kind: 'road' }],
  city: { at: LC, size: 1, pattern: 'city', metro: true, style: 'lpb', seed: 17, streets: LSTREETS, square: LG.to(-7, 0), keep: (u, v) => Math.abs(LG.a(u, v) - 10) < 40 && Math.abs(LG.b(u, v)) < 24, areas: [], slots: [{ at: 'right', kind: 'lpb_church', near: LG.to(12, 0) }], sets: { cable: LPCABLE.map(([a, b, via], i) => [a, b, 'lpb', { via, stations: [i < 2, i < 2] }]) } },
  build({ set }) {
    const S = new Rows(set, 5), slope = lazy(lapaz); S.keep(238, 36, 26, 48);   // the ground drops away there
    for (const p of [LPR.low, LPR.high, LPR.highL, LPR.left, LPR.right]) S.road(p, 6.2); for (const p of [LPR.right, LPR.left, [...LPR.left].reverse()]) S.road(loopAt(p).p, 6.2);
    const lines = lazy(nearest(LPCABLE.map(([a, b, via]) => [a, ...via, b]))); for (const [a, b, via] of LPCABLE) { for (const [u, v] of via) S.keep(u, v, 5, 5); }
    for (const [u, v, t] of [[...LPCABLE[0][0], -31], [...LPCABLE[0][1], -31], [...LPCABLE[1][0], 36], [...LPCABLE[1][1], 36]]) S.keep(u, v, 16, 13, t);
    // the middle: church, square, taller houses
    S.keep(...LG.to(10, 0), 82, 48, LG.turn); for (const [k, a, b, t, z] of [['bog_brick_a', 54.6, 9, -90, 0.9], ['lpb_brick_e', 54.6, -5, 90, 1.35], ['lpb_cholet_b', -7, 30, 0, 1.1], ['lpb_cholet_a', 8, 30, 0, 1], ['bog_brick_a', 24, 30, 0, 0.95]]) { S.keep(...LG.to(a, b), 12, 11, LG.turn + t); set(k, ...LG.to(a, b), LG.turn + t, { size: z }); }
    const brick = ['lpb_brick_a', 'lpb_brick_b', 'lpb_brick_c', 'lpb_brick_d', 'lpb_brick_e'], low = ['lpb_brick_b', 'lpb_brick_e'], chol = ['lpb_cholet_a', 'lpb_cholet_b', 'lpb_cholet_c'];
    let n = 0; const top = (u, v, side, r) => { if (lines(u, v) < 9) return null; return ++n % 5 === 0 || n % 5 === 2 ? [chol[(n * 0.4 | 0) % 3], { size: r.in(1.05, 1.3) }] : [r.pick(brick), { size: r.in(1.05, 1.4) }]; };
    S.street(LPR.left, 4.4, top, { sides: [-1], gap: [0.2, 1.2] }).street(LPR.right, 4.4, top, { sides: [-1], gap: [0.2, 1.2] });
    const back = p => p.map(([u, v]) => { const d = Math.hypot(u - LC[0], v - LC[1]); return [LC[0] + (u - LC[0]) * (d + 13) / d, LC[1] + (v - LC[1]) * (d + 13) / d]; }), only = (u, v, side, r) => (lines(u, v) < 9 ? null : [r.pick(brick), { size: r.in(0.9, 1.15) }]); S.street(back(LPR.left), 4, only, { sides: [-1], gap: [0.3, 3] }).street(back(LPR.right), 4, only, { sides: [-1], gap: [0.3, 3] });
    const pick = (u, v, h, r) => { const d = Math.hypot(u - LC[0], v - LC[1]), B = lpRad(lpAngle(u, v)); if (d > B - 12 && lpGate(u, v) > 20 || h > 42) return null; return [r.pick(lines(u, v) < 6 ? low : brick), { size: r.in(0.92, 1.12) }]; };
    S.hill(slope, [-172, -88, 206, 190], pick, { gap: [0.2, 1.4], deep: 1.0, step: 5, least: 0.03, most: 0.9 });
    S.hill(slope, [-172, -88, 206, 190], (u, v, h, r) => { const q = pick(u, v, h, r); return q && [r.pick(low), { size: r.in(0.8, 0.9) }]; }, { gap: [0.2, 0.8], deep: 0.4, step: 4, least: 0.02, most: 1 });
    this.count = S.count;
  },
  trees: [['tree_cardon', -52, -118, 1.5], ['tree_cardon', 16, -96, 1.35, 60], ['tree_cardon', -18, -66, 1.1], ['tree_cactus', -120, -20, 1.2], ['tree_cactus', 84, -112, 1.1], ['tree_cardon', -150, -24, 1.2], ['tree_cactus', 34, -124, 1]], plant: [
    [500, (u, v, h, rise, w) => (h > 46 && v < 10 && rise < 0.3 && lpLake(u, v) > 4 ? (w < 0.10 ? ['tree_cardon', 0.8 + 3 * w] : w < 0.5 ? ['tree_tussock', 1.1] : w < 0.62 ? 'tree_scrub' : null) : null)],
    [500, (u, v, h, rise, w) => (h > LF + 1 && h < 42 && rise > 0.05 && w < 0.35 ? [w < 0.1 ? 'tree_oak' : 'tree_shrub', w < 0.1 ? 0.5 : 0.8 + w] : null)],
  ],
  fly: [{ name: 'Down over the edge into the bowl and out by the gorge', kind: 'through', way: [[120, -210, 40], [85, -110, 40], [50, 10, 34], [30, 90, 28], [6, 150, 24], [-18, 195, 24], [-36, 260, 30], [-40, 320, 34]], room: 12 }],
};

// ======== Valparaíso: a harbour in a crescent of steep hills, coloured houses all over them, lifts, mansions, the Andes behind ========
// The shore, the sea on its right (as one walks along it from the left): beach, headland, the quays, and round to the viewer on the right. Quays are level ground with a wall.
const VSHORE = [[-330, 70], [-262, 34], [-214, 12], [-178, 14], [-152, 20], [-138, 4], [-126, -12], [-112, -10], [-104, -20], [-90, -18], [-80, -22], [-70, -18], [-60, -14], [-44, 2], [-24, 13], [0, 17], [26, 17], [50, 13], [70, 4], [84, -10], [92, -28], [92, -48], [84, -62], [72, -72], [62, -84], [52, -100], [46, -122], [52, -150], [66, -180], [80, -230], [90, -320]];
const vShoreRing = [...curve(VSHORE, 4), [420, -320], [420, 420], [-330, 420]].map(q => [q[0], q[1]]), vSea = ringAt(vShoreRing);   // negative on land
const VQ = 1.5, VQUAYS = [{ at: [-34, -18], w: 76, d: 19, t: -29 }, { at: [72, -44], w: 48, d: 28, t: 10 }, { at: [30, -61], w: 62, d: 9, t: 12 }, { at: [22, 4], w: 9, d: 24, t: 4 }, { at: [50, 0], w: 9, d: 22, t: -12 }];
const boxAt = b => { const c = Math.cos(b.t * RAD), s = Math.sin(b.t * RAD); return (u, v) => { const x = u - b.at[0], y = v - b.at[1], a = Math.abs(x * c + y * s) - b.w / 2, e = Math.abs(-x * s + y * c) - b.d / 2; return a > 0 && e > 0 ? Math.hypot(a, e) : Math.max(a, e); }; };
const vQuays = VQUAYS.map(boxAt), vQuay = (u, v) => { let d = 1e9; for (const f of vQuays) { const q = f(u, v); if (q < d) d = q; } return d; };
// The ravines between the hills: [line, floor at the start, how much it climbs a metre].
const VGAPS = [[[[14, 14], [20, 40], [34, 70], [52, 104], [72, 140], [92, 190], [110, 260]], 2.6, 0.045], [[[-70, -14], [-62, 14], [-46, 40], [-28, 66], [-16, 100]], 3, 0.10], [[[86, -6], [112, 14], [140, 44], [160, 84]], 3, 0.14], [[[94, -58], [128, -52], [162, -44], [200, -30]], 4, 0.16], [[[-26, 12], [-10, 40], [-8, 66]], 3, 0.16]].map(([P, z, k]) => ({ f: lineAt(curve(P, 8).map(q => [q[0], q[1]])), z, k }));
const VHILLS = [[-92, 34, 40, 44, 52], [-34, 62, 36, 44, 42], [-6, 108, 27, 60, 60], [66, 62, 30, 36, 50], [124, 88, 42, 50, 60], [132, 4, 44, 40, 34], [158, -78, 46, 62, 36], [108, -118, 40, 46, 40], [190, 20, 50, 60, 60], [150, 140, 40, 60, 50]];   // u, v, height, half width, half depth
const vPeaks = massif(37, [[-206, 214, 138, 0.95, 4, 70, 9], [-262, 262, 112, 1.0, 4, 20, 4], [156, 322, 150, 0.8, 5, 40, 11], [110, 336, 118, 0.9, 5, 10, 4], [214, 326, 120, 0.9, 5, 60, 4], [246, 196, 150, 1.05, 4, 60, 9], [196, 226, 116, 1.1, 4, 25, 4]], 8);
const vBald = (u, v) => { const x = (u + 70) / 160, y = (v - 240) / 122, d = Math.hypot(x, y); return d > 1 ? 0 : 98 * (1 - d * d) ** 1.4 * (0.88 + 0.16 * noise(u / 46, v / 46, 51)) + 3 * fbm(u / 30, v / 30, 52, 2) * smooth(1, 0.7, d); };
const VMANSIONS = [[-94, 36, 24, 1.1], [132, 2, -52, 1.05], [160, -76, -62, 1.1], [128, 92, -24, 1]];   // big houses on the tops
let vPads = null; function vCity(u, v) {   // the hills with a level terrace under each of the big houses
  vPads ||= VMANSIONS.map(([a, b]) => vHills(a, b)); let h = vHills(u, v);
  for (let i = 0; i < 4; i++) { const d = Math.hypot(u - VMANSIONS[i][0], v - VMANSIONS[i][1]); if (d < 22) h += (vPads[i] - h) * smooth(22, 12, d); } return h;
}
function vHills(u, v) {   // the hills of the town alone (the houses follow them)
  const s = -vSea(u, v); if (s < 0) return Math.max(-13, -1.6 + s * (u < -140 ? 0.16 : 0.6) - 0.5); let h = 2.6 + Math.max(0, s - 15) * 0.02; const up = smooth(13, 60, s); let q = 0; for (const [a, b, z, w, d] of VHILLS) { const x = (u - a) / w, y = (v - b) / d, e = x * x + y * y; if (e < 4) q = Math.max(q, z * Math.exp(-0.62 * e * e * 0.6)); }
  h += Math.max(q, 13 * smooth(20, 120, s)) * up; for (const g of VGAPS) { const d = g.f(u, v); if (d < 46) h = Math.min(h, g.z + g.k * g.f.t * g.f.long + Math.max(0, d - 5) * 0.62); } return h;
}
function valparaiso(u, v) {
  const s = -vSea(u, v), k = vQuay(u, v); let h = vCity(u, v); if (s > 0 && u < -132) h = Math.min(h, 0.2 + 0.05 * s + 0.4 * Math.max(0, s - 40)); if (s < 26 && u < -76 && u > -140 && s > 0) h = Math.max(h, 1.5 + 6.5 * smooth(1, 8, s) * smooth(-144, -118, u) * smooth(-62, -96, u));   // the beach and the cliffs of the headland
  if (k < 1) h = Math.min(h, 0.9);
  return s > 30 ? Math.max(h, vPeaks(u, v), vBald(u, v)) : h;
}
const VROAD = curve(VSHORE.slice(9, 23).map(q => [q[0], q[1]]), 5);
const vIn = o => { const P = curve(VSHORE.slice(5, 27), 6), out = []; for (let i = 1; i < P.length - 1; i++) { const a = P[i - 1], b = P[i + 1], l = far(a[0], a[1], b[0], b[1]) || 1; out.push([P[i][0] - (b[1] - a[1]) / l * o, P[i][1] + (b[0] - a[0]) / l * o]); } return out; };
const vWater = vIn(11), vWaterLine = curve(vWater.filter((q, i) => i % 3 === 0 && q[0] > -120), 5);
const VROADS = curve([[-306, 100], [-262, 64], [-214, 42], [-170, 37], [-138, 25], [-116, 8], [-96, 2], [-78, -1], ...vWaterLine.filter((q, i) => i % 3 === 0 && q[0] > -66), [66, -148]], 5);
const VLIFTS = [[-62, 26, 22], [84, 34, -8], [128, -38, -58]];
const VTINT = ['#f4c542', '#5fb3d8', '#f6efd8', '#7cc06a', '#b48ad4', '#f7d978', '#4f98d0', '#f0a04a', '#f3b8c4', '#66c4b0', '#e8604a', '#fbf4e2'];
const VALPO = {
  id: 'valparaiso', plain: true, pic: 'sa-valparaiso', name: 'Valparaíso', at: [-31.005, -71.476], bearing: 80, rim: [[0, 10, 200], [-150, 120, 150], [-60, 240, 130], [160, 270, 130], [215, 170, 115], [150, -80, 135]], fade: 60, wild: 0.1, land: (u, v) => valparaiso(u, v),
  look(u, v, o) {
    const h = valparaiso(u, v), m = vPeaks(u, v), b = vBald(u, v), s = -vSea(u, v); o.farm = 0; o.wood = 0; o.floor = 2; o.biome = 'meadow'; o.col = [0.47, 0.58, 0.27]; o.c = 0.8; if (s < 0) return;
    if (m > h - 0.6 && m > 10) { o.rock = 1; o.tone = 0.55; o.snow = u > 90 && u < 190 && v > 260 ? 78 : 96; o.floor = u > 180 ? 40 : 14; o.col = u > 170 ? [0.40, 0.54, 0.24] : [0.62, 0.60, 0.28]; o.style = 'cliff'; o.s = 0.2; return; }
    if (b > h - 0.6 && b > 8) { o.col = [0.80, 0.66, 0.36]; o.c = 1; o.style = 'gold'; o.s = 0.6; return; }
    if (s < 30 && u < -74 && u > -140) { o.style = 'cliff'; o.s = 1; } else if (s < 19 && u > -76) { o.col = [0.70, 0.68, 0.64]; o.c = 1; o.style = 'gravel'; o.s = 0.6; } else { o.style = 'cliff'; o.s = 0.5; }
  },
  paths: [{ p: VROADS, w: 8, kind: 'road' }, loopAt(VROADS, [9])],
  city: { at: [20, 24], size: 1, pattern: 'city', style: 'rio', seed: 23, streets: [], areas: [], slots: [], keep: () => false },   // all of it by hand below; this keeps the world's old city away
  build({ set, r }) {
    const S = new Rows(set, 9), hill = lazy(vCity), sea = lazy(vSea), wild = lazy((u, v) => Math.max(vPeaks(u, v), vBald(u, v) + 1)); S.road(VROADS, 9.5); S.road(loopAt(VROADS, [9]).p, 9); const falls = fallOf(hill); S.ok = (u, v) => falls(u, v) < 7; S.keep(-122, 109, 16, 16);
    for (const [u, v, t] of VLIFTS) { const a = t * RAD; S.keep(u, v, 10.4, 47, t); set('vap_lift', u, v, t, { h: valparaiso(u + Math.sin(a) * 19.4, v - Math.cos(a) * 19.4), sink: 0.1 }); }
    for (const [u, v, t, z] of VMANSIONS) { S.keep(u, v, 18, 17, t); set('vap_mansion', u, v, t, { size: z, sink: 0 }); }
    VQUAYS.forEach((q, i) => quay(set, q, VQ, i === 1 ? 'nsw' : i === 2 ? 'nsw' : i === 0 ? 'nse' : 'sew')); const [q0, q1, q2] = VQUAYS.map(inFrame), dk = { h: VQ, sink: 0, room: 0 };
    for (const [f, x, y, t, k, o] of [[q0, 33, 0, 0, 'horn_light', 0.8], [q2, -26, 0, 0, 'horn_light', 0.8], [q1, -17, 7, -90, 'crane_port', 1], [q1, -17, -7, -90, 'crane_port', 1], [q0, -4, 2.8, 180, 'crane_port', 0.8], [q0, 12, 2.8, 180, 'crane_port', 0.8],
      [q1, -2, -8, 90, 'containers', 1], [q1, 8, -8, 90, 'containers', 1], [q1, -2, 7, 90, 'containers', 1], [q1, 8, 7, 90, 'containers', 1], [q1, 18, 2, 90, 'containers', 0.9], [q0, -16, -5.2, 0, 'containers', 0.8], [q0, 1, -5.4, 0, 'containers', 0.8], [q0, 17, -5.4, 0, 'containers', 0.8]]) set(k, ...f(x, y), (f === q0 ? VQUAYS[0].t : f === q1 ? VQUAYS[1].t : VQUAYS[2].t) + t, { ...dk, size: o });
    const kinds = ['vap_house_a', 'vap_house_b', 'vap_house_c', 'vap_house_d', 'vap_house_e'], rows = ['vap_row_a', 'vap_row_b', 'vap_row_c']; let n = 0;
    S.street(vWaterLine, 5.2, (u, v, side, r) => (u < -58 || v < -100 ? null : r() < 0.55 ? [rows[n++ % 3]] : [r.pick(kinds), { tint: VTINT[n++ % 12] }]), { sides: [1], gap: [0, 0.8] });
    S.hill(hill, [-124, -140, 200, 190], (u, v, h, r) => { const s = -sea(u, v); return s < 22 || h > 48 || u > 176 || v < -128 || wild(u, v) > h || (u < -76 && s < 34) ? null : [r.pick(kinds), { tint: VTINT[(n += 1 + (r() * 4 | 0)) % 12], size: r.in(0.84, 1) }]; }, { gap: [0.1, 1], deep: 0.5, step: 5, least: 0.02, most: 0.95, foot: 3.3 });
    this.count = S.count;
  },
  things: [['ship', 20, -48, 12, { h: 'water', sink: 1 }], ['ship', -14, -2, -29, { h: 'water', sink: 1, size: 0.85 }], ['ship_schooner', 38, -12, -30, { h: 'water', sink: 0, size: 0.8 }], ['boat_river', 16, -22, 40, { h: 'water', sink: 0, size: 0.7 }], ['boat_river', 64, -14, 100, { h: 'water', sink: 0, size: 0.7 }], ['boat_river', -76, -44, 20, { h: 'water', sink: 0, size: 0.7 }], ['boat_river', 6, 0, 80, { h: 'water', sink: 0, size: 0.6 }],
    ...[[-132, -22, 1.3], [-122, -27, 1.7], [-112, -26, 1.2], [-100, -34, 1.6], [-90, -30, 1.2], [-140, -8, 1.4], [-128, -36, 0.9], [-84, -40, 0.9], [40, -108, 1], [36, -120, 1.4], [44, -138, 1.2]].map(([u, v, z], i) => ['tree_rock_big', u, v, 70 * i, { h: 'water', sink: 0.8, size: z, room: 0 }])],
  trees: [...row('tree_royal_palm', vIn(4.6).filter(q => q[0] > -58 && q[1] > -80), 11, 0.62, 0.4, 3)],
  plant: [
    [1500, (u, v, h, rise, w) => (h > 5 && h < 60 && -vSea(u, v) > 26 && rise < 1.1 && w < 0.5 && vBald(u, v) < h - 1 && vPeaks(u, v) < h ? [w < 0.12 ? 'tree_oak' : w < 0.16 ? 'tree_cypress' : 'tree_shrub', w < 0.12 ? 0.55 : 0.9] : null)],
    [1500, (u, v, h, rise, w) => (h < 62 && rise < 1 && (vPeaks(u, v) >= h - 0.5 && u > 60 || u < -150 && v > 60) && w < 0.55 ? [u < 0 ? 'tree_oak' : 'tree_pine', 0.7 + 0.5 * w] : null)],
  ],
  fly: [{ name: 'Over the harbour and up between the hills', kind: 'over', way: [[-60, -200, 40], [-20, -110, 42], [14, 0, 40], [34, 70, 34], [60, 140, 32], [60, 210, 34], [30, 290, 40]], room: 12 }],
};

// ======== Ushuaia: coloured houses with steep roofs on a slope by the Beagle Channel, peat bogs, dark peaks, a striped lighthouse ========
const USHORE = [[110, -330], [84, -240], [62, -170], [46, -128], [34, -104], [24, -88], [14, -74], [10, -62], [14, -50], [24, -40], [38, -32], [50, -20], [60, -6], [66, 6], [60, 18], [54, 34], [56, 60], [66, 100], [86, 150], [112, 204], [126, 250], [112, 310], [70, 380]];
const uSea = ringAt([...curve(USHORE, 5).map(q => [q[0], q[1]]), [-420, 380], [-420, -330]]);
const USTREETS = [['major', [-46, -60], [-32, -51], [-4, -43], [16, -35], [27, -24], [38, -8]], ['major', [-32, -51], [-30, -26], [-32, 0], [-38, 24], [-43, 50]], ['major', [-4, -43], [-3, -18], [-6, 6], [-12, 28], [-16, 54]], ['major', [27, -24], [25, -2], [21, 16], [15, 36], [11, 58]], ['minor', [-31, -6], [-5, -2], [25, -4], [38, -8]], ['minor', [-43, 50], [-16, 54], [11, 58]]].map(([cls, ...p]) => ({ cls, p: curve(p, 6).map(q => [q[0], q[1]]) }));
const uPeaks = massif(53, [[-250, 176, 148, 1.15, 4, 75, 12], [-206, 196, 112, 1.3, 4, 15, 5], [-150, 262, 138, 1.2, 4, 40, 9], [-104, 236, 122, 1.2, 4, 70, 8], [-46, 292, 104, 1.15, 4, 30, 6], [-330, 150, 118, 1.1, 4, 50, 6], [-300, 214, 124, 1.1, 4, 20, 4]], 4);
const blob = (u, v, a, b = a, seed = 1, n = 9) => Array.from({ length: n }, (_, i) => { const t = i / n * 6.2832, k = 0.82 + 0.34 * hash(seed, i); return [u + Math.cos(t) * a * k, v + Math.sin(t) * b * k]; });
const UPOOLS = [[-66, -28, 17, 10], [-92, -82, 10, 7], [-60, -84, 11, 8], [-112, -66, 16, 9], [-112, -20, 12, 7], [-100, 8, 13, 7], [-64, 12, 13, 7], [-150, 4, 15, 8], [-82, -112, 12, 7], [-112, -104, 12, 8], [-172, -54, 13, 8]];
function ushuaia(u, v) {
  const s = -uSea(u, v); if (s < 0) { const i = Math.hypot((u - 122) / 25, (v + 10) / 12) + 0.16 * noise(u / 9, v / 9, 67); return Math.max(-15, -1.6 + s * (v < -62 ? 0.35 : 0.7) - 0.4, i < 1.6 ? mix(-14, 3.4, smooth(1.5, 0.35, i)) : -99); }
  const x = (u + 8) / 62, y = (v - 40) / 92, d = Math.hypot(x, y); let h = Math.min(2.7, -1.2 + s * 0.42) + 11 * smooth(1.02, 0.1, d) * smooth(4, 34, s) + 0.5 * noise(u / 22, v / 22, 61) * smooth(12, 30, s) * smooth(0.8, 1.1, d);
  h += 0.10 * Math.max(0, v - 60 + 0.35 * Math.max(0, -60 - u)) * smooth(10, 60, s) + 3 * fbm(u / 40, v / 40, 62, 2) * smooth(60, 130, v); return Math.max(h, s > 24 ? uPeaks(u, v) : -9);
}
const UTRACK = [[-46, -60], [-70, -50], [-92, -38], [-122, -44], [-160, -24], [-188, -20]], UTRACK2 = [[-46, -60], [-42, -76], [-44, -96], [-56, -122], [-84, -138], [-118, -128], [-146, -108], [-150, -76], [-140, -52], [-134, -39]];
const UTINT = ['#e2574a', '#f7c948', '#6cb8e6', '#f7efdf', '#f08a4a', '#76c894', '#fbf3dc', '#e8705a', '#f9d568', '#9ad6ee'];
const USHUAIA = {
  id: 'ushuaia', plain: true, pic: 'sa-ushuaia', name: 'Ushuaia', at: [-54.444, -68.451], bearing: 350, rim: [[0, 0, 195], [-150, 150, 175], [-270, 130, 130], [-40, 260, 120], [100, -20, 125]], fade: 60, wild: 0, land: (u, v) => ushuaia(u, v),
  lakes: UPOOLS.map(([u, v, a, b], i) => ({ n: 'a pool in the peat bog', level: 1.75, ring: blob(u, v, a, b, 3 + i) })), rivers: [{ n: 'the Río Pipo', p: [[-20, -66, 11, 1.6], [-14, -74, 10, 1.3], [-18, -88, 7, 0.8], [-10, -100, 7, 0.2], [4, -112, 8, -0.6], [22, -120, 10, -1.6], [46, -124, 12, -1.6]] }], water: 'deep',
  look(u, v, o) {
    const h = ushuaia(u, v), m = uPeaks(u, v), s = -uSea(u, v); o.farm = 0; o.wood = 0; o.floor = 6; o.biome = 'steppe'; if (s < 0) { if (h > -3) { o.col = [0.45, 0.44, 0.42]; o.c = 1; o.style = 'greywall'; o.s = 1; } return; } o.col = [0.52, 0.56, 0.24]; o.c = 0.85;
    if (m > h - 0.6 && m > 7) { o.rock = 1; o.tone = -1.4; o.snow = 92; o.floor = 30; o.style = 'greywall'; o.s = 0.8; o.col = v > 200 ? [0.36, 0.44, 0.22] : [0.46, 0.38, 0.18]; if (h < 34) { o.rock = 0; o.style = 0; o.wood = 1; } return; }
    if (s < 15 && v < -50) { o.col = [0.68, 0.64, 0.54]; o.c = 1; o.style = 'gravel'; o.s = 0.35; return; }
    if (u < -44 + 0.1 * v && v < 40 || v < -62) { const k = noise(u / 19, v / 13, 64) + 0.5 * noise(u / 8, v / 7, 65); o.style = 'bog'; o.s = k > -0.4 ? 1 : 0.5; o.col = k > 0.2 ? [0.72, 0.34, 0.14] : k > -0.1 ? [0.80, 0.56, 0.22] : k > -0.45 ? [0.66, 0.56, 0.24] : [0.52, 0.54, 0.22]; o.c = 1; }
  },
  paths: [{ p: UTRACK, w: 5.4 }, loopAt(UTRACK, [9, 'dirt', 5.4]), { p: UTRACK2, w: 5.4 }, ...USTREETS.map(q => ({ p: q.p, w: q.cls === 'major' ? 6 : 5, kind: 'road' }))],
  instead: 330,
  build({ set }) {
    const S = new Rows(set, 71); S.ok = (u, v) => -uSea(u, v) > 9 && v > -62 && Math.hypot(u + 18, v + 68) > 13; const kinds = ['ush_house_a', 'ush_house_b', 'ush_house_c', 'ush_house_d']; let n = 0; for (const q of USTREETS) S.road(q.p, q.cls === 'major' ? 7 : 6); S.road(curve(UTRACK, 6), 7).road(curve(UTRACK2, 6), 7);
    const pick = (u, v, side, r) => [r.pick(kinds), { tint: UTINT[(n += 1 + (r() * 3 | 0)) % 10], size: r.in(0.74, 0.9) }], dry = (u, v) => -uSea(u, v) > 11;
    for (const back of [0, 9.2]) for (const i of [2, 1, 3, 0, 5, 4]) S.street(USTREETS[i].p, i < 4 ? 3.9 : 3.4, (u, v, side, r) => { if (i === 0 && u < -40 || !dry(u, v)) return null; const q = pick(u, v, side, r); q[1].back = back; return q; }, { gap: back ? [1, 4] : [0.5, 1.8], from: 1 });

    this.count = S.count;
  },
  things: [['ush_house_c', -200, -2, 20, { tint: '#e8935f' }], ['ush_house_b', -212, -26, 80, { tint: '#f2e2b8', size: 0.8 }], ['ush_light', 122, -10, 20, { h: 2.6, size: 1.75, sink: 0.4 }], ...[[98, -14, 1.5], [104, -20, 1.1], [142, -6, 1.6], [150, -12, 1], [112, 0, 1.2], [134, -18, 1.3], [92, -8, 0.8]].map(([u, v, z], i) => ['tree_rock_big', u, v, 80 * i, { h: 'water', sink: 0.9, size: z, room: 0 }]), ...[[22, -100, 1.1], [30, -108, 0.8], [40, -122, 1.2], [18, -92, 0.7]].map(([u, v, z], i) => ['tree_rock_big', u, v, 80 * i, { sink: 0.6, size: z, room: 0 }]), ['pier', 34, -61, 88, { h: 'water', size: [1, 1, 0.95], sink: 0 }], ['pier', 44, -47, 84, { h: 'water', size: [1, 1, 0.8], sink: 0 }], ['pier', 66, -27, 74, { h: 'water', size: [1.15, 1, 1], sink: 0 }], ['pier', 80, -36, -8, { h: 'water', size: [1.1, 1, 0.55], sink: 0 }], ['boat_river', 52, -54.5, 85, { h: 'water', size: 0.7, sink: 0 }], ['ship_schooner', 66, -44, 70, { h: 'water', size: 0.8, sink: 0 }]],
  trees: [], plant: [
    [2600, (u, v, h, rise, w) => { const s = -uSea(u, v), hill = v > 64 || u < -60 && v > 26; return hill && s > 14 && h < 40 && rise < 0.9 && w < 0.9 ? [noise(u / 26, v / 26, 66) > 0.05 ? 'tree_lenga_red' : 'tree_lenga', 0.7 + 0.4 * ((w * 7) % 1)] : null; }],
    [2600, (u, v, h, rise, w) => (u < -58 && v > 24 && v < 150 && h > 3 && h < 44 && rise < 1 && w < 0.85 ? [noise(u / 30, v / 20, 68) > -0.35 ? 'tree_lenga_red' : 'tree_lenga', 0.7 + 0.4 * ((w * 9) % 1)] : null)],
    [500, (u, v, h, rise, w) => (h > 1.5 && h < 5 && (u < -44 || v < -62) && w < 0.42 ? (w < 0.10 ? ['tree_bush_rock', 0.7] : w < 0.3 ? ['tree_tussock', 1] : ['tree_shrub', 0.8]) : null)],
  ],
  fly: [{ name: 'Round the lighthouse', kind: 'round', way: [[104, -195, 24], [150, -120, 20], [191, -49, 18], [202, -8, 18], [191, 33, 18], [161, 63, 20], [120, 74, 26], [79, 63, 32], [49, 33, 36], [38, -8, 36], [36, -80, 34], [30, -165, 30]], room: 12 }],
};

// ======== A town in the Pampas: a grid of low houses round a square, Salamone's tower, church, silos and the railway, wheat and sunflowers ========
const PZ = 6, PMG = gridOf([12, 10], 30), PSTREETS = [['main', -150, -25, 62, -25], ['major', -62, 17, 62, 17], ['minor', -62, 56, 62, 56], ['major', -62, -62, 62, -62], ['major', -21, -62, -21, 56], ['main', 21, -62, 21, 56], ['minor', -62, -62, -62, 56], ['minor', 62, -62, 62, 56]].map(([cls, a, b, c, d]) => ({ cls, p: [PMG.to(a, b), PMG.to(c, d)] }));
const pamStreet = nearest(PSTREETS.map(q => q.p)), PRAIL = [[-104, 157.8], [196, 42]], pamRail = lineAt(PRAIL), onRail = (u, off = 0) => { const t = 21.1 * RAD; return [u + off * Math.sin(t), 187.1 - (u + 180) * Math.tan(t) + off * Math.cos(t)]; };   // off: metres behind the track
const PWHEAT = [[-112, -28, 62, 48, 30], [-106, 38, 50, 36, 30], [128, 14, 48, 36, -21], [-168, 4, 50, 48, 30]], PSUN = [[110, -58, 60, 34, -21]], PPLOW = [[-150, 72, 50, 36, 30], [50, 148, 70, 40, -21]], PGREEN = [[-60, 108, 70, 30, -21], [-184, 60, 30, 44, 30], [124, 112, 60, 40, -21]];
const inBoxOf = ([a, b, w, d, t]) => { const f = boxAt({ at: [a, b], w, d, t }); return f; }, pamW = PWHEAT.map(inBoxOf), pamS = PSUN.map(inBoxOf), pamP = PPLOW.map(inBoxOf), pamG = PGREEN.map(inBoxOf);
const pamLand = (u, v) => PZ + smooth(20, 90, Math.min(pamStreet(u, v), pamRail(u, v))) * 1.6 * fbm(u / 60, v / 60, 71, 2);
const PAMPAS = {
  id: 'pampas', plain: true, pic: 'sa-pampas-town', name: 'a town in the Pampas', at: [-36.024, -63.789], bearing: 357, alone: 340, rim: [[0, 5, 150], [-75, -50, 130], [50, 50, 120], [90, -50, 75], [15, 90, 110]], fade: 50, wild: 0, land: pamLand,
  look(u, v, o) {
    o.wood = 0; o.biome = 'meadow'; o.farm = 0; o.col = [0.62, 0.68, 0.30]; o.c = 0.8; const d = pamStreet(u, v); if (d < 12 && PMG.a(u, v) > -64) { o.col = [0.56, 0.66, 0.30]; return; }
    for (const f of pamW) if (f(u, v) < 0) { o.col = [0.88, 0.72, 0.32]; o.c = 1; return; } for (const f of pamS) if (f(u, v) < 0) { o.col = [0.86, 0.72, 0.18]; o.c = 1; return; } for (const f of pamP) if (f(u, v) < 0) { o.col = [0.60, 0.42, 0.28]; o.c = 1; return; } for (const f of pamG) if (f(u, v) < 0) { o.col = [0.42, 0.62, 0.26]; o.c = 1; return; }
    const k = noise(u / 30, v / 22, 72) + 0.4 * noise(u / 11, v / 9, 73); o.col = v < -40 || k > 0.35 ? (k > -0.25 ? [0.84, 0.74, 0.38] : [0.70, 0.70, 0.32]) : [0.60, 0.68, 0.30]; o.c = 1; if (v < -40) { o.style = 'gold'; o.s = 0.35; } if (Math.hypot(u, v - 10) > 165) { o.farm = 1; o.c = 0.2; }
  },
  paths: [{ p: [[-226, -118], [-196, -110], [-150, -98], PMG.to(-150, -25), PMG.to(-120, -25)], w: 7, kind: 'road' }, { p: [PMG.to(21, -62), [67, -56], [84, -84], [110, -97], [138, -96], [153, -78], [146, -50], [122, -26], PMG.to(62, -62)], w: 5 }],
  city: { at: PMG.to(0, -4), size: 1.5, pattern: 'city', style: 'pam', seed: 7, turn: 30, streets: PSTREETS, houses: false, square: PMG.to(0, -4), monument: ['ba_obelisk', 0.24], keep: (u, v) => { const a = PMG.a(u, v), b = PMG.b(u, v); return a > -66 && pamRail(u, v) > 13 && b > -80 && !(Math.abs(a) < 17 && b > 18 && b < 44); }, areas: [{ at: PMG.to(0, -4), r: 50, zone: 'high' }], slots: [] },
  build({ set }) {   // low houses wall to wall round the blocks, a gap here and there, and single ones round the edge
    const S = new Rows(set, 31), A = [-62, -21, 21, 62], B = [-62, -25, 17, 56], K = ['pam_house_a', 'pam_house_b', 'pam_house_c'], T = ['#fbf8f0', '#d08a68', '#f6ecd8', '#fbf8f0', '#efdcb4', '#fdfaf2', '#c87c5c', '#f3e8d0']; let n = 0; for (const q of PSTREETS) S.road(q.p, q.cls === 'main' ? 8.6 : q.cls === 'major' ? 7 : 5.6);
    S.road([PMG.to(21, -62), [67, -56], [84, -84]], 5.5); const house = (a, b, r) => (r() < 0.13 ? null : [r.pick(K), { size: r.in(0.95, 1.35), tint: T[(n += 1 + (r() * 3 | 0)) % 8] }]);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const b = [A[i] + 5.6, B[j] + 6, A[i + 1] - 5.6, B[j + 1] - 6]; if (i === 1 && j > 0 || i === 0 && j === 1) continue; S.block(PMG, b, house, { deep: 10, wide: 12.5 }); }
    S.block(PMG, [-56.4, -19, -48, 11], house, { deep: 8.4, wide: 12, sides: 'w' });
    S.ok = (u, v) => pamRail(u, v) > 13 && pamS[0](u, v) > 7 && pamW[2](u, v) > 7; const out = (u, v, side, r) => (r() < 0.2 ? null : [r.pick(K), { size: r.in(1, 1.2), tint: T[(n += 1 + (r() * 3 | 0)) % 8] }]), P = (a, b, c, d) => [PMG.to(a, b), PMG.to(c, d)];
    S.street(P(-54, -62, 62, -62), 5, out, { sides: [-1], gap: [1, 6] }).street(P(62, -58, 62, 50), 4.6, out, { sides: [-1], gap: [1, 5] }).street(P(-58, 56, 58, 56), 4.6, out, { sides: [1], gap: [1, 5] });
    this.count = S.count;
  },
  things: [['pam_church', ...PMG.to(-37, -4), PMG.turn + 90, { size: 1.05 }], ['pam_salamone', ...PMG.to(0, 31), PMG.turn, { size: [1.15, 1.6, 1.15] }], ['pam_station', ...onRail(58, 6.9), -21.1, { size: 1.1 }], ['pam_tank', ...onRail(86, 13), -21.1, { size: 1.35 }], ['pam_elevator', ...onRail(118, 12), -21.1, { size: 1.4 }], ['train_loco', ...onRail(92), -21.1, { h: PZ + 0.62, sink: 0 }], ['train_car', ...onRail(80.5), -21.1, { h: PZ + 0.62, sink: 0 }], ['train_car', ...onRail(69), -21.1, { h: PZ + 0.62, sink: 0 }],
    ['est_barn', 170, 30, -21, { size: 1.1 }], ['barn', 146, 44, -21], ['silo', 131, 46, 0, { size: 0.8 }], ['windpump', 122, 42, 0, { size: 1.2 }], ['windpump', -78, 74, 0, { size: 1.2 }],
    ...PWHEAT.flatMap(q => crop('crop_wheat', q)), ...PSUN.flatMap(q => crop('crop_sunflower', q)), ...PWHEAT.slice(0, 3).concat(PSUN).flatMap(([u, v, w, d, t]) => { const f = inFrame({ at: [u, v], t }), a = w / 2 + 1.4, b = d / 2 + 1.4; return [[f(-a, -b), f(a, -b)], [f(a, -b), f(a, b)], [f(-a, b), f(-a, -b)]].flatMap(fence); }),
    ...[[-150, 74], [-140, 66], [-160, 82], [70, 148]].map(([u, v], i) => ['hay', u, v, 40 * i]), ...along(PRAIL, 12).map(([u, v, t]) => ['rail_track', u, v, t, { h: PZ, sink: -0.02, room: 1 }])],
  trees: [...[[-14, -18], [0, -19], [14, -18], [-14, 10], [14, 10], [0, 11]].map(([a, b], i) => ['tree_jacaranda', ...PMG.to(a, b), 0.75 + 0.1 * (i % 3)]), ...[[-7, -8], [7, -8], [-7, 1], [7, 1]].map(([a, b]) => ['tree_royal_palm', ...PMG.to(a, b), 0.8]),
    ...row('tree_poplar', [PMG.to(-68.5, -52), PMG.to(-68.5, 24)], 4.6, 0.92, 0.3, 4), ...row('tree_poplar', [[-136, 66], [-82, 96]], 5, 0.95, 0.4, 5), ...[[-72, 60, 1], [-82, 8, 1.1], [84, -40, 0.9], [112, 12, 1], [104, -8, 0.8], [160, 34, 1.1], [-140, 4, 1], [40, 100, 0.9], [-30, 96, 1], [-112, 164, 1.2], [-104, 170, 1], [-118, 154, 1.1], [-60, -46, 0.8]].map(([u, v, z]) => ['tree_oak', u, v, z]),
    ...[[-34, -98, 1.2], [18, -112, 0.8], [-78, -112, 0.8], [66, -118, 0.9], [-10, -128, 0.7], [88, -128, 1], [-110, -122, 0.9]].map(([u, v, z]) => ['tree_shrub', u, v, z * 1.5]), ...[[6, -104, 1], [34, -90, 0.7], [-54, -120, 0.9], [84, -110, 0.8], [50, -130, 1]].map(([u, v, z]) => ['tree_boulders', u, v, z])],
  plant: [[700, (u, v, h, rise, w) => (v < -45 && pamStreet(u, v) > 14 && w < 0.5 ? [w < 0.4 ? 'tree_tussock' : 'tree_shrub', 0.8] : null)], [500, (u, v, h, rise, w) => (v > 90 && w < 0.12 ? ['tree_oak', 0.8 + 3 * w] : null)]],
  free: [], fly: [{ name: 'Round the white tower', kind: 'round', way: [[77, -150, 40], [78, -50, 38], [77, 37, 38], [53, 93, 40], [-3, 117, 40], [-60, 93, 40], [-84, 37, 38], [-85, -50, 38], [-82, -150, 40]], room: 12 }],
};

// ======== A town in Patagonia: coloured tin houses and rows of poplars, a tin church, a shearing shed, a turquoise river, mesas, a peak like Fitz Roy ========
const TZ = 7, TG = gridOf([0, -20], 10), TSTREETS = [['major', -50, -36, 84, -36], ['major', -50, 4, 84, 4], ['minor', -50, 42, 44, 42], ['major', -50, -36, -50, 42], ['minor', 0, -36, 0, 42], ['minor', 44, -36, 44, 42], ['minor', 84, -36, 84, 4]].map(([cls, a, b, c, d]) => ({ cls, p: [TG.to(a, b), TG.to(c, d)] }));
const patStreet = nearest(TSTREETS.map(q => q.p)), TRIVER = [[-70, 262, 5, 13], [-104, 200, 6, 11.5], [-122, 140, 7, 10], [-108, 84, 8, 8.4], [-112, 36, 8.5, 7.0], [-134, -2, 9, 5.6], [-143, -40, 10, 4.4], [-130, -78, 10, 3.2], [-134, -120, 11, 1.8], [-156, -170, 12, 0.2], [-176, -214, 13, -1.4]], patRiver = lineAt(curve(TRIVER, 8).map(q => [q[0], q[1], q[2] / 2]));
const TMESA = [{ P: [[-330, 118], [-240, 112], [-186, 98], [-152, 80], [-158, 54], [-210, 36], [-330, 30]], H: 27 }, { P: [[78, 118], [96, 88], [140, 72], [186, 72], [206, 92], [196, 124], [150, 142], [104, 140]], H: 25 }].map(m => ({ f: ringAt(curve(m.P, 6, true).map(q => [q[0], q[1]])), H: m.H }));
const tPeaks = massif(67, [[-186, 240, 180, 1.5, 4, 62, 3], [-216, 232, 146, 2.3, 4, 20, 0], [-234, 226, 124, 2.2, 4, 75, 0], [-252, 220, 100, 1.9, 4, 40, 0], [-157, 234, 142, 2.3, 4, 50, 0], [-139, 228, 120, 2.2, 4, 10, 0], [-120, 226, 94, 1.9, 4, 70, 0], [-190, 238, 106, 0.88, 5, 40, 14], [-120, 262, 72, 1.0, 5, 10, 4], [-28, 296, 104, 1.05, 4, 60, 7], [52, 310, 84, 1.0, 4, 30, 4], [206, 268, 112, 1.0, 4, 70, 7], [252, 250, 106, 1.05, 4, 20, 5], [310, 214, 98, 1.0, 4, 50, 5], [-300, 226, 84, 1.0, 4, 30, 4]], 10);
function patagonia(u, v) {
  const d = Math.min(patStreet(u, v), 60), r = patRiver(u, v); let h = TZ + smooth(18, 60, d) * (1.4 * fbm(u / 46, v / 46, 81, 3) + 0.03 * Math.max(0, v - 40)) - 0.035 * Math.max(0, -90 - v) - 5 * smooth(-150, -230, v);
  for (const m of TMESA) { const q = m.f(u, v) + 2.4 * noise(u / 13, v / 13, 82); if (q < 26) h += table(q, m.H, 5, 0.32, 26); }
  return Math.max(h, tPeaks(u, v));
}
const PATTOWN = {
  id: 'patagoniatown', plain: true, pic: 'sa-patagonia-town', name: 'a town in Patagonia', at: [-48.762, -68.017], bearing: 290, rim: [[0, 0, 200], [-190, 205, 165], [-30, 285, 125], [220, 230, 140], [170, 40, 125]], fade: 55, wild: 0, land: (u, v) => patagonia(u, v),
  ownRiver: true, alone: 380, rivers: [{ n: 'the Río Santa Cruz', p: TRIVER.map((q, i) => [...q, i < 4 ? 0.3 : 0.15]) }], water: 'turquoise',
  look(u, v, o) {
    const h = patagonia(u, v), m = tPeaks(u, v); o.farm = 0; o.wood = 0; o.floor = 9; o.biome = 'steppe'; const k = noise(u / 34, v / 26, 83); o.col = k > 0 ? [0.82, 0.72, 0.36] : [0.72, 0.68, 0.32]; o.c = 0.95;
    if (m > h - 0.6 && m > 12) { o.rock = 1; o.tone = 0.8; o.snow = u < -90 ? 96 : 62; o.floor = 26; o.style = 'greywall'; o.s = 0.5; o.col = [0.40, 0.54, 0.26]; return; }
    for (const q of TMESA) if (q.f(u, v) < 24) { o.style = 'cliff'; o.s = 1; return; } if (patRiver(u, v) < 5) { o.style = 'gravel'; o.s = 0.7; return; } o.style = 'gold'; o.s = 0.45;
  },
  paths: [{ p: [[-250, -24], [-230, -30], [-172, -44], [-143, -44], [-118, -42], [-92, -36], TG.to(-50, -12)], w: 6, kind: 'road', bridge: { kind: 'stone', tone: 'grey', rise: 0.05 } }, { p: [TG.to(84, 4), [120, 0], [150, -2], [188, 8], [200, 28], [184, 46], [150, 62], [118, 62], [84, 52], TG.to(44, 42)], w: 5 }, { p: [[200, 28], [226, 33], [262, 33], [300, 26]], w: 5 }],
  city: { at: TG.to(14, 0), size: 1.2, pattern: 'city', style: 'pat', seed: 12, turn: 10, streets: TSTREETS, square: TG.to(22, -16), areas: [], slots: [{ at: 'right', kind: 'pat_church', near: TG.to(50, -18) }] },
  things: [['pat_shed', 44, -86, 24], ['pat_corral', 64, -92, 24], ['windpump', 82, -76, 10, { size: 1.25 }], ['turbine', 150, 12, 30], ['turbine', 128, 46, 30], ['turbine', 186, 24, 30],
    ...[[TG.to(-46, -42), TG.to(20, -42)], [[-86, -62], [-60, -70], [-30, -72], [6, -78], [24, -92]], [[24, -92], [14, -128]], [[92, -50], [120, -44], [150, -52]], [[-84, -52], [-88, -96]], [TG.to(90, -40), TG.to(90, 0)]].flatMap(fence), ['hay', 96, -96, 20], ['hay', 102, -90, 60]],
  // poplars against the wind: rows along the streets in the middle and round the edges; dark pines in front on the left
  trees: [...row('tree_poplar', [TG.to(-5.6, -30), TG.to(-5.6, 38)], 4.4, 0.95, 0.2, 1), ...row('tree_poplar', [TG.to(5.8, 8), TG.to(5.8, 38)], 4.6, 0.95, 0.2, 2), ...row('tree_poplar', [TG.to(-55, -34), TG.to(-55, 44)], 5, 0.85, 0.3, 3), ...row('tree_poplar', [TG.to(-44, 48), TG.to(40, 48)], 5, 0.95, 0.3, 4), ...row('tree_poplar', [[-66, -78], [-84, -110]], 5, 0.9, 0.4, 5),
    ...[[-74, -92, 1.1], [-64, -100, 1.2], [-54, -92, 0.9], [-70, -112, 1.3], [-46, -108, 1], [-82, -124, 1.2], [-92, -100, 1], [-58, -122, 0.9]].map(([u, v, z]) => ['tree_pine', u, v, z]), ...[[-40, -96, 0.6], [-32, -112, 0.7], [-24, -88, 0.5], [16, -52, 0.6], [34, -34, 0.55], [12, -30, 0.55], [30, -20, 0.5], [108, 20, 0.8], [112, 34, 0.7], [98, -30, 0.7], [-70, 10, 0.8], [-78, -14, 0.7], [-80, 34, 0.8]].map(([u, v, z]) => ['tree_oak', u, v, z]), ...[[116, 60, 0.9], [140, 62, 0.8], [106, 52, 0.8], [168, 40, 0.8]].map(([u, v, z]) => ['tree_pine', u, v, z])],
  plant: [[900, (u, v, h, rise, w) => (h < 30 && patStreet(u, v) > 14 && patRiver(u, v) > 5 && w < 0.45 ? [w < 0.34 ? 'tree_tussock' : w < 0.42 ? 'tree_shrub' : 'tree_boulders', 0.9] : null)], [400, (u, v, h, rise, w) => (v > 100 && h > 14 && h < 44 && tPeaks(u, v) > h - 0.6 && w < 0.5 ? ['tree_pine', 0.7 + 0.6 * w] : null)]], fly: [{ name: 'Between the wind turbines', kind: 'between', way: [[240, 94, 26], [190, 62, 20], [139, 29, 15], [88, -4, 24], [30, -42, 36]], room: 9 }, { name: 'Over the bridge and up the river', kind: 'over', way: [[-190, -200, 30], [-160, -110, 22], [-143, -40, 18], [-116, 30, 20], [-108, 90, 20], [-120, 145, 22], [-106, 200, 26]], room: 12 }],
};
export default [CUSCO, LAPAZ, VALPO, USHUAIA, PAMPAS, PATTOWN].map(p => ({ ...p, city: p.city?.streets ? { exact: true, ...p.city } : p.city, paths: (p.paths || []).map(l => ({ lay: true, ...l })) }));   // lay: their roads lie on the ground made for them; exact: their streets stay as drawn
