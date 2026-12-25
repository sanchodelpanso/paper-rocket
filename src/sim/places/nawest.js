// The west of North America: San Francisco, Los Angeles, Seattle, Vancouver, Bixby Bridge, the coast road, the redwoods, a fruit valley, Yosemite, Crater Lake.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, rng, smooth } from './shape.js';
import { R } from '../size.js';

// ---- Tools
const SEA = -1.6, RAD = Math.PI / 180, far = (u, v, a, b) => Math.hypot(u - a, v - b);
const lazy = make => { let f = null; return (u, v) => (f ||= make())(u, v); };
const xy = L => L.map(q => [q[0], q[1]]), hash = (i, j) => { const k = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return k - Math.floor(k); };
const face = (fu, fv) => Math.atan2(fu, -fv) / RAD;   // the turn for a model whose front looks along (fu, fv)
const lump = (u, v, a, b, ra, rb, h, p = 1.5) => { const d = ((u - a) / ra) ** 2 + ((v - b) / rb) ** 2; return d >= 1 ? 0 : h * (1 - d) ** p; };   // a soft hill
const rnd = (i, s) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(s | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
const fold = (x, s) => { const i = Math.floor(x), f = x - i; return rnd(i, s) * (1 - f) + rnd(i + 1, s) * f; };   // −1 … 1 in straight pieces: folds with sharp edges
// Mountains as painters block them in: every summit [u, v, height, slope, faces, turn°, kids] is a pyramid of flat faces, smaller ones lean on its edges, shallow gullies run down. The highest wins.
function massif(seed, tops, base, o = {}) {
  const r = rng(seed), S = [], add = (x, y, z, m, n, a0) => {
    const F = []; for (let i = 0; i < n; i++) { const a = a0 + (i + r.in(-0.22, 0.22)) * 6.2832 / n; F.push(Math.cos(a), Math.sin(a), m * r.in(0.9, 1.14)); }
    S.push({ x, y, z, F, n, R: ((z - base) / (m * 0.9) * 1.5) ** 2, w: r.in(13, 24), g: z - base > 40 ? r.in(0.16, 0.27) : 0.07, s: r() * 50 });
  };
  for (const [x, y, z, m = 1, n = 5, a = 20, kids = o.kids ?? 7] of tops) {
    add(x, y, z, m, n, a * RAD); const H = z - base;
    for (let k = 0; k < kids; k++) { const q = r() * 6.2832, f = r.in(0.34, 0.9), d = f * H / m * 0.86, zz = z - f * H * r.in(0.78, 1); add(x + Math.cos(q) * d, y + Math.sin(q) * d, zz, m * r.in(1.05, 1.5), 3 + (r() * 3 | 0), r() * 6.28); }
  }
  S.sort((a, b) => b.z - a.z);
  return (u, v) => {
    let h = -99; for (const q of S) { if (q.z <= h) break; const x = u - q.x, y = v - q.y, d2 = x * x + y * y; if (d2 > q.R) continue; let z = 1e9, k = 0; const F = q.F; for (let i = 0; i < q.n; i++) { const e = q.z - F[3 * i + 2] * (x * F[3 * i] + y * F[3 * i + 1]); if (e < z) { z = e; k = i; } }
      if (z <= h) continue; const d = Math.sqrt(d2), t = (y * F[3 * k] - x * F[3 * k + 1]) / q.w + q.s, g = Math.abs(t - Math.floor(t) - 0.5) * 2; z -= q.g * Math.min(26, Math.max(0, d - 6)) * g; if (z > h) h = z; }
    return h;
  };
}
// A volcano: [u, v, radius, height over the sea], steeper toward its top, n gullies; flat: how much of its tip is missing, dent: how deep its crater is (m).
const cone = ([a, b, r, H], { n = 9, seed = 1, flat = 0.1, dent = 0, pow = 1.3, gully = 0.16 } = {}) => (u, v) => {
  const x = u - a, y = v - b, d = Math.hypot(x, y) / r; if (d > 1.2) return -99; const t = Math.atan2(y, x), g = Math.abs(((t / 6.283 * n + 0.3 * noise(d * 3, t * 1.4, seed) + 100) % 1) * 2 - 1), k = Math.max(0, 1 - d), e = 1 - flat, s = k ** pow;
  return H * (s < e ? s * (1 - gully * g * smooth(0, 0.25, k) * smooth(e, e * 0.72, s)) : e - dent / H * smooth(e, e + 0.35 * flat, s)) + 3.5 * fbm(x / 22, y / 22, seed + 3, 3) * smooth(0, 0.16, k) * smooth(e, e * 0.8, s);
};
const most = (...L) => (u, v) => { let h = -99; for (const f of L) { const q = f(u, v); if (q > h) h = q; } return h; };
const pick = (w, list) => { for (const [p, k] of list) { if (w < p) return k; w -= p; } return null; };   // w 0 … 1: which plant, by its share
const grove = (kinds, pts, lo = 0.8, hi = 1.15) => pts.map(([u, v, s = 1], i) => [kinds[i % kinds.length], u, v, s * (lo + (hi - lo) * ((i * 0.618 + 0.3) % 1)), (i * 137) % 360]);   // single trees at these spots
const paint = (o, style, s = 1) => { o.style = style; o.s = s; }, land = (o, col, c = 1) => { o.col = col; o.c = c; };
const pad = (z, u, v, [a, b, r, h, e = 9]) => mix(h, z, smooth(r, r + e, far(u, v, a, b)));   // level ground for a house: r metres round (a, b) at height h

// ---- Roads that run on from one of these places into the next, and the bed they lie in. A road's points are [u, v, height] in the metres of the place it is listed for.
const AT = { sanfrancisco: [37.8, -122.65, 90], losangeles: [34.15, -118.3, 25], seattle: [47.3, -122.1, 140], vancouver: [49.4, -123.6, 15], bixby: [35.6, -121.4, 50], highway1: [39.6, -123.9, 150], redwoods: [41.6, -123.6, 40], fruitvalley: [36.7, -120, 80], yosemite: [38.2, -119.2, 80], craterlake: [43.1, -121.8, 0] };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], frameOf = id => { const [a, b, t] = AT[id].map(q => q * RAD), sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), E = [-sb, cb, 0], N = [-sa * cb, -sa * sb, ca], c = Math.cos(t), s = Math.sin(t); return [[ca * cb, ca * sb, sa], E.map((e, k) => e * c - N[k] * s), E.map((e, k) => e * s + N[k] * c)]; };
const into = (from, to) => { const [c, X, Y] = frameOf(from), [, X2, Y2] = frameOf(to); return ([u, v, ...q]) => { const x = u / R, y = v / R, k = Math.sqrt(1 - x * x - y * y), d = c.map((e, i) => e * k + X[i] * x + Y[i] * y); return [R * dot(d, X2), R * dot(d, Y2), ...q]; }; };   // a point of one place in another's metres
const BEDS = [], road = (id, P, ahead = null, behind = null) => { const C = curve(P, 6); BEDS.push([id, [...(ahead ? [ahead] : []), ...C, ...(behind ? [behind] : [])]]); return xy(C); };   // ahead, behind: the bed alone runs on to there (under a bridge's end)   // the line of a road; its bed goes into the ground of every place it runs through
// The ground of place `id` with the roads' beds in it: level with the road for 5 m, then a bank or a cutting up to the ground beside it.
const bedsOf = id => { let L = null; return (u, v, z) => {
  L ||= BEDS.map(([from, C]) => { const Q = from === id ? C : C.map(into(from, id)), U = Q.map(q => q[0]), V = Q.map(q => q[1]); return { Q, f: lineAt(xy(Q)), u0: Math.min(...U) - 30, u1: Math.max(...U) + 30, v0: Math.min(...V) - 30, v1: Math.max(...V) + 30 }; }).filter(b => b.u1 > -380 && b.u0 < 380 && b.v1 > -380 && b.v0 < 380);
  if (z < SEA + 0.1) return z; for (const b of L) { if (u < b.u0 || u > b.u1 || v < b.v0 || v > b.v1) continue; const d = Math.max(0, b.f(u, v) - 5); if (d > 28) continue; const i = b.f.i, y = mix(b.Q[i][2], b.Q[i + 1][2], b.f.k); z = clamp(z, y - 2.6 * d, y + 1.05 * d); } return z; }; };

const GOLD = [0.82, 0.68, 0.37], GREEN = [0.50, 0.66, 0.27], MEADOW = [0.60, 0.73, 0.32], WOODS = [0.27, 0.42, 0.20];

// ---- Tools for the towns (as in citiesb.js): houses in rows along a hill or a road, a street grid, a paved quay.
const SIZE = { sea_tower_a: [12.4, 12.4], sea_tower_b: [12, 11.2], sea_tower_c: [12.4, 11.2], van_tower_a: [10.6, 10.3], van_tower_b: [11.2, 10.6], van_tower_c: [10.6, 10.2], van_tower_d: [10.6, 10.2], city_mod_glass: [18.4, 18.2], city_mod_deco: [14.6, 13.5], city_mod_spire: [13.2, 13.2], home_c: [12.4, 9.4], sfo_lady_a: [7, 11.6], sfo_lady_b: [7.1, 11.4], sfo_lady_c: [7, 11.6], sfo_lady_d: [7, 11.4], sfo_tower_a: [12.6, 12.4], sfo_tower_b: [14.2, 12.8], sfo_tower_c: [12, 11], shop_a: [7.7, 11.1], shop_b: [8.6, 10.6], shop_c: [8.3, 10.3], shop_e: [6.9, 9.6], shop_f: [9, 10.7], flats_a: [12.4, 10], flats_b: [11.4, 9.1], flats_c: [10.9, 9.5], flats_d: [11.5, 10.4], flats_e: [13.7, 9.1], flats_f: [13.9, 10.5],
  home_a: [7.6, 9.7], home_b: [8.5, 7], home_d: [10.3, 9.9], home_e: [11.9, 7.8], home_f: [7.3, 8.7], shop_d: [8.9, 9.9], sp_low_a: [8.8, 9.3], sp_low_b: [10.4, 8.7], sp_low_c: [8.8, 9.3], lax_house_a: [12.1, 10.1], lax_house_b: [12.3, 8.8], lax_house_c: [12.6, 9.8], lax_house_d: [11.4, 9.1],
  nyc_tower_a: [13.3, 12.5], nyc_tower_b: [12.5, 11.5], nyc_tower_c: [13.1, 11.7], nyc_tower_d: [13.3, 12.7], nyc_tower_e: [15.2, 10.8], chi_tower_a: [13.3, 12.3], chi_tower_b: [12.9, 12.3], chi_tower_c: [13.2, 9.2], chi_tower_d: [12.4, 11.4], bos_row_a: [7.1, 10.5], bos_row_b: [7.1, 10.4], bos_row_c: [7, 11.1], nyc_brown_a: [9, 11.5], nyc_brown_b: [8, 11.5], nyc_brown_c: [10, 11.5], tor_house_a: [8.1, 12.3], tor_house_b: [8.1, 12.3], home_h: [8.1, 8.3], home_l: [8.9, 8.6], lax_tower_c: [12.4, 11.2], lax_tower_d: [12.6, 11.6] };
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
  // Houses along a road [[u, v]…], `off` metres from its middle to their fronts, on both sides or one (1: left of the way, −1: right).
  street(P, off, pick, { sides = [1, -1], gap = [0.6, 2.5], from = 0, to = 1e9 } = {}) {
    const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + far(P[i][0], P[i][1], P[i - 1][0], P[i - 1][1])); const end = Math.min(to, S[S.length - 1]), at = s => { let i = 1; while (i < P.length - 1 && S[i] < s) i++; const k = clamp((s - S[i - 1]) / (S[i] - S[i - 1]), 0, 1), a = P[i - 1], b = P[i], l = S[i] - S[i - 1]; return [mix(a[0], b[0], k), mix(a[1], b[1], k), (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    for (const side of sides) for (let s = from; s < end;) { const [u0, v0] = at(s), q = pick(u0, v0, side, this.r); if (!q) { s += 4; continue; } const [kind, o = {}] = q, z = o.size || 1, [w, d] = SIZE[kind], [u, v, x, y] = at(s + w * z / 2); if (s + w * z > end + 2) break;
      const nx = -y * side, ny = x * side, k = off + (o.back || 0) + d * z / 2; if (this.put(kind, u + nx * k, v + ny * k, Math.atan2(-nx, ny) / RAD, o, 0.1, 0.2)) s += w * z + this.r.in(...gap); else s += 2; } return this;
  }
}
// Whatever the streets have left free: a box [u0, v0, u1, v1] searched row by row (every `step` metres) and filled with pick(u, v) → [kind, options] or null; turn(u, v): which way the houses there look.
Rows.prototype.pack = function (box, pick, { step = 2.5, gap = 0.8, deep = 0.8, turn = 0, tries = 2 } = {}) { for (let v = box[1]; v <= box[3]; v += step) for (let u = box[0]; u <= box[2]; u += step) { if (this.ok && !this.ok(u, v)) continue; const t = typeof turn === 'function' ? turn(u, v) : turn; for (let i = 0; i < tries; i++) { const q = pick(u, v); if (q && this.put(q[0], u, v, t, q[1], gap, deep)) break; } } return this; };
const touch = (a, b) => { for (const [x, y] of [[a.c, a.s], [-a.s, a.c], [b.c, b.s], [-b.s, b.c]]) { const e = q => q.w / 2 * Math.abs(q.c * x + q.s * y) + q.d / 2 * Math.abs(-q.s * x + q.c * y); if (Math.abs((b.u - a.u) * x + (b.v - a.v) * y) > e(a) + e(b)) return false; } return true; };
// A function of the ground, remembered on a grid of e metres (for the thousands of questions a town's rows of houses ask).
const onGrid = (f, e = 3) => { const n = 260, T = new Float32Array(n * n).fill(NaN), at = (i, j) => { const k = i * n + j; return T[k] === T[k] ? T[k] : (T[k] = f((i - n / 2) * e, (j - n / 2) * e)); }; return (u, v) => { const x = clamp(u / e + n / 2, 0, n - 2), y = clamp(v / e + n / 2, 0, n - 2), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; return (at(i, j) * (1 - b) + at(i, j + 1) * b) * (1 - a) + (at(i + 1, j) * (1 - b) + at(i + 1, j + 1) * b) * a; }; };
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
// How deep the ground lies s metres inland from a shore (negative: out at sea): a beach, then the land behind it at `flat`; calm water that drops away at once, so no breakers roll in.
const coast = (s, flat, beach = 9, rise = 10, strip = 10, deep = 11) => (s < 0 ? SEA - 0.15 - Math.min(deep, Math.min(-s, strip) * 0.07 + Math.max(0, -s - strip) * 0.6) : s < beach ? SEA + 0.05 + s / beach * 1.5 : mix(SEA + 1.55, flat, smooth(beach, beach + rise, s)));
const quayside = (s, flat) => (s < -1 ? SEA - 2.2 - Math.min(9, -s * 0.6) : mix(SEA - 2.2, flat, smooth(-1, 0.8, s)));   // a wall right at the water
const beside = (L, o) => L.map((q, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [q[0] + y / l * o, q[1] - x / l * o]; });   // the same line o metres to its right
const lines = (cls, ...L) => L.map(p => ({ p, cls })), door = p => ({ p, cls: 'major', open: true }), oval = (u, v, a, c, n = 28) => Array.from({ length: n + 1 }, (_, i) => [u + a * Math.cos(i / n * 2 * Math.PI), v + c * Math.sin(i / n * 2 * Math.PI)]);
// The world's rivers go round a place: points nearer than r1 to its middle are pushed out, to r0 at least, ahead of the line v = v0 (whole from v1 on).
const roundIt = (r0, r1, v0, v1) => (u, v) => { const d = Math.hypot(u, v); if (d >= r1 || d < 1) return [u, v]; const k = 1 + smooth(v0, v1, v) * ((r0 + (r1 - r0) * (d / r1) ** 2) / d - 1); return [u * k, v * k]; };

// ======== Crater Lake: a deep blue lake in a broken volcano, Wizard Island in it, a road round the rim ========
const CL = [0, 0], CL_LEVEL = 26, clRho = t => 73 + 2.6 * Math.sin(2 * t + 0.6) + 1.8 * Math.sin(5 * t + 2), CL_RING = Array.from({ length: 40 }, (_, i) => { const t = i / 40 * 2 * Math.PI, r = clRho(t); return [CL[0] + r * Math.cos(t), CL[1] + r * Math.sin(t)]; });
// Height of the rim by direction (degrees, 0 right, 90 ahead, 270 at the viewer) and how far behind the water it stands.
const CL_CREST = [[0, 54, 26], [24, 57, 26], [50, 66, 27], [72, 64, 25], [92, 60, 24], [106, 65, 25], [118, 75, 30], [130, 68, 31], [144, 45, 27], [156, 43, 26], [170, 55, 27], [186, 58, 29], [204, 52, 27], [225, 45, 24], [246, 41, 21], [270, 40, 20], [300, 40.5, 20], [322, 43, 22], [342, 50, 25], [360, 54, 26]];
const clCrest = a => { let i = 0; while (i < CL_CREST.length - 2 && CL_CREST[i + 1][0] <= a) i++; const p = CL_CREST[i], q = CL_CREST[i + 1], k = smooth(0, 1, (a - p[0]) / (q[0] - p[0])); return [mix(p[1], q[1], k), mix(p[2], q[2], k)]; };
const clAt = (u, v) => { const x = u - CL[0], y = v - CL[1], t = Math.atan2(y, x); return [Math.hypot(x, y) - clRho(t), t < 0 ? t / RAD + 360 : t / RAD, Math.hypot(x, y)]; };
const CL_ROAD = road('craterlake', Array.from({ length: 73 }, (_, i) => { const a = (i * 5 - 90 + 360) % 360, t = a * RAD, r = clRho(t) + clCrest(a)[1] + 7.5 + 13 * smooth(20, 6, Math.abs(a - 249)), e = q => clCrest((a + q + 360) % 360)[0], m = (e(-20) + e(-10) + e(0) + e(10) + e(20)) / 5; return [CL[0] + r * Math.cos(t), CL[1] + r * Math.sin(t), Math.min(m, 57) - 0.3]; }));   // it swings out round the lodge, and keeps lower than the highest peak of the rim
const CL_DOWN = road('craterlake', [[18, -98.6, 40], [44, -112, 38], [74, -122, 33.4], [102, -138, 27.6], [124, -160, 21.4], [140, -186, 15.4]]), clBeds = bedsOf('craterlake');
const clPeaks = most(cone([-100, 244, 100, 84], { n: 8, seed: 4, flat: 0.05 }), cone([16, 284, 100, 84], { n: 7, seed: 5, flat: 0.05 }), cone([112, 238, 108, 96], { n: 9, seed: 6, flat: 0.06 }), cone([204, 172, 92, 82], { n: 7, seed: 7, flat: 0.06 }));
function crater(u, v, h) {
  const [d, a, r] = clAt(u, v), out = mix(15, h, 0.3) + 3 * fbm(u / 46, v / 46, 3) + lump(u, v, 160, -8, 34, 28, 17, 1.2) + lump(u, v, 10, -178, 120, 78, 29, 0.9); let z;
  const [H, W] = clCrest(a), n = noise(a * 0.21, 3, 7);
  if (d < 0) z = CL_LEVEL - 0.6 - Math.min(9, -d * 0.6);
  else if (d < W) { const k = clamp((d + 1.4 * fold(a / 5.4, 9) * smooth(2, 8, d)) / W, 0, 1), top = H - CL_LEVEL, cliff = 0.40 + 0.10 * n;   // fallen rock below, layered cliffs above it
    z = CL_LEVEL + top * (k < 0.52 ? cliff * (k / 0.52) ** 1.1 : cliff + (1 - cliff) * smooth(0.50, 0.94, k)) + 1.4 * fbm(u / 9, v / 9, 5, 2) * smooth(0, 6, d) * smooth(W, W - 6, d); }
  else { const e = d - W, q = H - (e < 12 ? 0.02 * e : 0.24 + (H - 18) * (1 - Math.exp(-(e - 12) / 62)) + 1.8 * fbm(u / 30, v / 30, 11) * smooth(12, 30, e)); z = Math.max(q, mix(q, out, smooth(40, 104, e))); if (e > 70) z = mix(z, out, smooth(70, 120, e)); }
  if (r < 60) { const x = u + 20, y = v + 9, i = Math.hypot(x / 1.18, y) + 2.6 * noise(u / 9, v / 9, 21) - 2.5 * smooth(4, -16, y) * smooth(0, 14, Math.abs(x)); z = Math.max(z, i < 24 ? CL_LEVEL - 0.7 + 5.4 * smooth(24, 11, i) + 11 * clamp((13.5 - i) / 9.6, 0, 1) - 3 * smooth(4.4, 1.6, i) : -99); }
  return clBeds(u, v, pad(Math.max(z, d > 60 ? clPeaks(u, v) : -99), u, v, [-36, -94, 13, 40.2]));
}
const CRATER = {
  id: 'craterlake', pic: 'na-geo-crater-lake', name: 'Crater Lake', at: [43.1, -121.8], bearing: 0, rim: [[0, 0, 188], [22, -130, 122], [10, 90, 190], [-70, 190, 160], [70, 210, 165], [180, 150, 135]], fade: 52, clear: [], wild: 0, drain: true, water: 'deep',
  lakes: [{ n: 'Crater Lake', level: CL_LEVEL, ring: CL_RING, isles: [[-20, -9, 23]] }, { n: 'a mountain lake', level: 11, ring: [[-140, 118], [-126, 110], [-114, 118], [-116, 134], [-130, 140], [-142, 132]] }],
  rivers: [{ n: 'the Willamette River', p: [[-130, 134, 5, 11], [-138, 150, 6, 9.8], [-146, 164, 7, 8.4], [-154, 182, 8, 7.4], [-158, 214, 8, 6.6]] }],
  top: crater,
  look(u, v, o) {
    const [d, a] = clAt(u, v), W = clCrest(a)[1]; o.farm = o.wood = 0; o.floor = 10; o.biome = 'forest'; o.rock = 0; o.snow = 400;
    if (d < W + 3) { if (d < -2) { land(o, [0.36, 0.40, 0.24]); if (far(u, v, -20, -9) < 9) { paint(o, 'caldera'); land(o, [0.50, 0.40, 0.33]); } } else { paint(o, 'caldera'); land(o, d > W - 2 ? [0.74, 0.64, 0.47] : [0.58, 0.49, 0.40]); } return; }
    if (d > 60 && clPeaks(u, v) > 24) { o.rock = 1; o.tone = 0.7; o.snow = 48 + 6 * noise(u / 20, v / 20, 3); o.floor = 22; land(o, [0.36, 0.48, 0.24]); return; }
    const bare = noise(u / 26, v / 26, 14) + 0.5 * noise(u / 11, v / 11, 15), q = smooth(0.25, 0.5, bare + 0.5 * smooth(20, 2, d - W)); land(o, [mix(0.20, 0.78, q), mix(0.33, 0.68, q), mix(0.15, 0.48, q)]); if (q < 0.4) { o.wood = 0.95; paint(o, 'firwood', smooth(0.4, 0.1, q)); } if (far(u, v, 160, -8) < 24) land(o, [0.62, 0.48, 0.36]);
  },
  paths: [{ p: CL_ROAD, w: 5, lay: true }, { p: CL_DOWN, w: 5 }],
  things: [['lodge_old', -36, -95, 158, { sink: 0.4, size: 0.74 }], ['rock_ship', 22, -32, 20, { h: CL_LEVEL, sink: 0.3, size: 1.05 }]],
  trees: [...Array.from({ length: 96 }, (_, i) => { const t = hash(i, 5) * 6.283, r = 8 + 14.5 * Math.sqrt(hash(i, 6)); return ['tree_fir', -20 + r * 1.2 * Math.cos(t), -9 + r * Math.sin(t), 0.30 + 0.24 * hash(i, 2), i * 50]; }).filter(q => noise(q[1] / 7, q[2] / 7, 21) > -0.12), ...grove(['tree_fir', 'tree_fir', 'tree_pine'], [[-64, -122], [-70, -116], [-58, -130], [-18, -122], [-10, -124], [-24, -132], [2, -118], [-74, -104], [30, -84, 0.7], [36, -81, 0.7], [-8, -86, 0.7], [-16, -86, 0.7], [44, -92, 0.8], [-62, -84, 0.7], [-58, -88, 0.6]], 0.8, 1.2)],
  plant: [[5400, (u, v, h, rise, w) => {
    const [d, a] = clAt(u, v), W = clCrest(a)[1]; if (rise > 0.9) return null;
    if (d < 0) return null;
    if (d < W + 13) return d > 4 && d < W * 0.5 && w < 0.05 ? ['tree_fir', 0.5] : null; if (h > 44 && d > 100) return null;
    const bare = noise(u / 26, v / 26, 14) + 0.5 * noise(u / 11, v / 11, 15); return bare > 0.22 ? (w < 0.03 ? ['tree_fir', 0.7] : null) : pick(w, [[0.62, ['tree_fir', 0.85]], [0.14, ['tree_pine', 0.9]]]);
  }]],
  fly: [
    { name: 'Over the rim, round Wizard Island and out by the gap', kind: 'round', way: [[68, -214, 42], [67, -150, 32], [68, -92, 25], [68, -46, 24], ...Array.from({ length: 25 }, (_, i) => [1 + 67 * Math.cos(i * 20 * RAD), 1 + 67 * Math.sin(i * 20 * RAD), 15 + Math.max(0, i - 15) * 2]), [-66, 40, 34], [-100, 30, 17], [-150, 18, 30]], room: 12 },
  ],
};

// ======== Yosemite: El Capitan, waterfalls over granite walls, Half Dome behind a green valley ========
const yRing = P => ringAt(xy(curve(P, 7, true)));
const yCap = yRing([[-23, -92], [-44, -88], [-70, -90], [-104, -98], [-150, -96], [-196, -70], [-206, -10], [-170, 40], [-110, 40], [-64, 18], [-34, -22], [-16, -62]]), yFalls = yRing([[-18, -18], [-24, -8], [-18, 2], [-4, -8], [14, -4], [24, 12], [16, 40], [-20, 74], [-90, 86], [-160, 70], [-160, 10], [-80, 0], [-52, -26], [-40, -26]]);
const yCath = yRing([[70, -26], [90, -34], [97, -26], [108, -42], [124, -66], [160, -84], [220, -80], [220, 20], [170, 46], [116, 40], [84, 14]]), yDomeBase = yRing([[8, 88], [30, 70], [62, 62], [96, 66], [130, 78], [150, 110], [120, 150], [60, 156], [20, 126]]);
// A wall of granite: d metres outside its foot line, H high, `deep` metres from its foot to its edge, with a skirt of fallen rock.
const wall = (d, H, deep, skirt = 0.16, wide = 26) => (d < -deep ? H : d < 0 ? H * (skirt + (1 - skirt) * (1 - (1 + d / deep) ** 1.7)) : H * skirt * (1 - smooth(0, wide, d)) ** 1.5);
const yCrack = (u, v, s) => 2.4 * fold((u + 0.6 * v) / 7, s) + 2 * noise(u / 21, v / 21, s);
const Y_FLOOR = [[-300, 3], [-250, 5], [-215, 11], [-180, 21], [-150, 25], [-110, 27.5], [-50, 29.5], [40, 31.5], [90, 33], [200, 38], [400, 44]], yFloor = v => { let i = 0; while (i < Y_FLOOR.length - 2 && Y_FLOOR[i + 1][0] < v) i++; const a = Y_FLOOR[i], b = Y_FLOOR[i + 1]; return mix(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0]), 0, 1)); };
const yPeaks = massif(8, [[-150, 190, 78, 0.7, 5, 30, 6], [-40, 262, 86, 0.75, 5, 10, 7], [28, 268, 80, 0.8, 4, 40, 6], [150, 236, 78, 0.7, 5, 0, 6], [214, 150, 74, 0.7, 4, 20, 5]], 34);
const Y_RIVER = [[34, 46, 7, 31.2, 0], [46, 26, 7.5, 30.9, 0.1], [58, 2, 8, 30.4, 0.2], [72, -24, 8.5, 29.6, 0.3], [79, -48, 9, 28.8, 0.3], [78, -70, 9, 28, 0.4], [64, -86, 9, 27.2, 0.5], [50, -96, 9, 26.4, 0.7], [38, -108, 9.5, 25.2, 0.9], [26, -124, 10, 23.4, 0.9], [14, -146, 10, 21, 0.9], [10, -172, 10, 17.4, 0.9], [18, -200, 10, 12, 0.9], [34, -228, 10, 6.6, 0.7], [47, -256, 10, 4, 0.2]];
const yRiver = lineAt(xy(curve(Y_RIVER))), Y_ROAD = road('yosemite', [[113, -175, 11], [115, -152, 14.5], [104, -132, 18.5], [86, -116, 22.6], [68, -106, 26], [52, -97, 27.8], [34, -86, 28.4], [22, -70, 29], [16, -48, 30], [8, -30, 31], [2, -24, 31.4]]), yBeds = bedsOf('yosemite');
function yosemite(u, v, h) {
  const F = yFloor(v), side = smooth(0, 120, -u - 60) + smooth(96, 190, u); let z = F + 1.1 * fbm(u / 40, v / 40, 2) + 10 * side * smooth(-240, -170, v) + 7 * smooth(30, 110, Math.abs(u - 40)) * smooth(-150, 0, v);
  const c1 = yCrack(u, v, 3), a = yCap(u, v) + c1; if (a < 26) z = Math.max(z, F + wall(a, 62, 15, 0.13, 26) + (a < -14 ? 9 * smooth(13, 70, -a) + 1.6 * fbm(u / 26, v / 26, 6) : 0));
  const b = yFalls(u, v) + 0.8 * c1; if (b < 24) z = Math.max(z, F + wall(b, 24, 7, 0.16, 20) + (b < -12 ? 15 * smooth(12, 22, -b) + 12 * smooth(19, 80, -b) : 0));   // two steps: the lower and the upper fall
  const c = yCath(u, v) + yCrack(u, v, 5); if (c < 24) { const s = 28 + 25 * smooth(27, 5, far(u, v, 118, -4)) + 15 * smooth(90, 125, u) * smooth(-20, -60, v) + 17 * smooth(26, 5, far(u, v, 146, 14)) + 8 * smooth(24, 6, far(u, v, 90, 6)) - 5 * smooth(12, 4, Math.abs(u - 101)) * smooth(-40, -20, v); z = Math.max(z, F + wall(c, s, 9, 0.18, 24)); }
  const e = yDomeBase(u, v) + yCrack(u, v, 7); if (e < 34) z = Math.max(z, F + 21 * smooth(34, -34, e) + 6 * noise(u / 14, v / 14, 4) * smooth(8, -10, e));
  { const x = (u - 66) * 0.94 + (v - 104) * 0.34, y = -(u - 66) * 0.34 + (v - 104) * 0.94, k = x < -13 + 0.12 * c1 ? 0 : Math.max(0, 1 - ((x + 13) / 54) ** 2 - (y / 31) ** 2); if (k > 0) { const cut = smooth(0, 9, x + 13 - 0.12 * c1 * 1); z = Math.max(z, F + 17 + (13 + 27 * Math.sqrt(k)) * cut); } }   // Half Dome: a round back, and the half that is missing
  z = Math.max(z, F + 46 * Math.sqrt(Math.max(0, 1 - ((u + 62) / 50) ** 2 - ((v - 132) / 38) ** 2)), F + 50 * Math.sqrt(Math.max(0, 1 - ((u + 86) / 26) ** 2 - ((v + 142) / 24) ** 2)) * 0.55);
  return yBeds(u, v, Math.max(z, v > 60 ? yPeaks(u, v) : -99));
}
const YOSEMITE = {
  id: 'yosemite', pic: 'na-geo-yosemite', name: 'Yosemite', at: [38.623, -119.296], bearing: 80, rim: [[-52, 0, 205], [22, -90, 128], [94, -4, 104], [50, 110, 175], [-20, 190, 140]], fade: 46, clear: [], wild: 0, drain: true, water: 'turquoise',
  lakes: [{ n: 'Mirror Lake', level: 31.2, ring: [[22, 44], [34, 38], [46, 46], [44, 58], [30, 62], [20, 54]] }],
  rivers: [{ n: 'the Merced River', p: Y_RIVER }],
  falls: [{ p: [[-19, 5], [-18.5, -2], [-17.5, -10], [-16, -19], [-14, -26]], w: 4 }, { p: [[101, -22], [100, -31], [98.5, -40], [96, -47]], w: 4 }],
  top: yosemite,
  look(u, v, o) {
    const F = yFloor(v), h = yosemite(u, v, 20); o.farm = o.wood = 0; o.biome = 'forest'; o.floor = 20; o.snow = 400; o.rock = 0;
    if (v > 60 && yPeaks(u, v) > h - 0.5) { o.rock = 1; o.tone = 0.9; o.snow = 56; o.floor = 38; land(o, [0.40, 0.52, 0.26]); return; }
    const m = noise(u / 30, v / 30, 8); if (h > F + 7) paint(o, 'elcap'); if (h > F + 14) { land(o, m > 0.05 ? [0.66, 0.63, 0.55] : [0.45, 0.54, 0.27]); return; }
    const wood = smooth(16, 40, yRiver(u, v)) * smooth(-0.1, 0.25, m); land(o, wood > 0.5 ? [0.42, 0.55, 0.25] : m < -0.35 ? [0.74, 0.74, 0.36] : [0.60, 0.72, 0.30]);
  },
  paths: [{ p: Y_ROAD, w: 4.6, bridge: { kind: 'stone', rise: 1.6 } }],
  things: [['cabin_log', 84, -96, -26, { sink: 0.3 }]],
  trees: [['tree_redwood', -6, -104, 0.36, 20], ['tree_redwood', 2, -108, 0.42, 80], ['tree_redwood', 100, -98, 0.38, 140], ...grove(['tree_fir'], [[10, -110], [16, -116], [6, -118], [-14, -100], [30, -84], [38, -78], [42, -84], [36, -92], [70, -66], [66, -60], [62, -56], [48, -52], [52, -48], [40, -22], [36, -18], [32, -24], [94, -104], [104, -110], [92, -118], [76, -122]], 0.8, 1.2)],
  plant: [[5200, (u, v, h, rise, w) => {
    const F = yFloor(v), d = yRiver(u, v), m = noise(u / 30, v / 30, 8); if (d < 9 || rise > 0.75) return null; if (h > F + 14) return m > 0.05 || h > 96 ? null : pick(w, [[0.34, ['tree_fir', 0.6]], [0.1, 'tree_shrub']]);
    if (d < 34 && u < 74 && v > -112 && v < 40) return w < 0.012 ? ['tree_fir', 0.8] : w < 0.03 ? ['tree_boulders', 0.8] : null; if (v < -70 && u < 0) return pick(w, [[0.34, ['tree_shrub', 1.2]], [0.14, 'tree_fir'], [0.10, 'tree_oak'], [0.05, ['tree_rock_big', 0.6]]]);
    return pick(w, [[u > 60 || v > 0 ? 0.62 : 0.4, ['tree_fir', 0.9]], [0.08, ['tree_pine', 0.9]], [0.05, 'tree_shrub']]);
  }]],
  fly: [
    { name: 'Through the gate of El Capitan and round Half Dome', kind: 'round', way: [[24, -250, 40], [22, -180, 30], [30, -110, 28], [38, -50, 30], [31, 8, 37], [4, 64, 45], [9, 132, 50], [54, 172, 56], [110, 169, 60], [169, 116, 67]], room: 12 },
  ],
};

// ======== The redwoods: giants beside a clear stream that runs out over a wide beach, one of them fallen across it ========
const RW_SHORE = [[-270, 330], [-214, 250], [-184, 170], [-166, 90], [-150, 30], [-143, 0], [-124, -26], [-100, -36], [-76, -42], [-52, -62], [-34, -74], [-16, -78], [-14, -90], [-20, -100], [-14, -110], [-2, -120], [14, -142], [40, -176], [90, -214], [170, -250], [330, -300], [460, 460]], rwSea = ringAt(xy(curve(RW_SHORE, 6, true)));
const RW_RIVER = [[40, 150, 6, 9, 0.2], [24, 116, 6.5, 7.6, 0.4], [13, 80, 7, 5.8, 0.5], [6, 48, 7.5, 4, 0.4], [-12, 20, 8, 2.6, 0.3], [-14, -6, 8, 1.4, 0.3], [2, -26, 8.5, 0.3, 0.3], [19, -40, 9, -0.6, 0.3], [25, -54, 9, -1, 0.1], [17, -67, 9.5, -1.3, 0], [0, -75, 11, -1.5, 0], [-18, -81, 13, -1.6, 0], [-26, -86, 14, -1.6, 0]], rwRiver = lineAt(xy(curve(RW_RIVER)));
const RW_LOG = [25, -54, -25], rwLog = (u, v) => { const c = Math.cos(RW_LOG[2] * RAD), s = Math.sin(RW_LOG[2] * RAD), x = u - RW_LOG[0], y = v - RW_LOG[1]; return [x * c + y * s, -x * s + y * c]; };
const RW_PATH = road('redwoods', [[95, 63, 13.6], [84, 40, 11], [64, 18, 8.4], [53, 0, 7], [52, -22, 6.4], [56, -38, 6.4], [67, -54, 6.8], [82, -72, 7.6], [98, -96, 8.6]]), rwBeds = bedsOf('redwoods'), rwPath = lineAt(RW_PATH);
// The giants: [u, v, size]. The first is the one with the gate in it; the next ones stand along the lane for a slalom.
const GIANTS = [[82, -46, 1], [97, 30, 0.95], [80, 112, 0.82], [118, -74, 0.8], [126, -20, 0.95], [58, 56, 0.85], [128, 72, 0.85], [54, 108, 0.7], [118, 140, 0.7], [-30, -8, 0.8], [-48, 38, 1], [-92, 28, 0.8], [-70, 62, 0.74], [34, 62, 0.74], [-20, 96, 0.66], [-100, 86, 0.6], [156, 20, 0.8], [160, 90, 0.7], [150, -66, 0.7], [-44, 130, 0.6]];
const RW_LANE = Array.from({ length: 15 }, (_, i) => { const v = -140 + i * 20; return [88 + 11 * Math.cos((v + 50) / 160 * 2 * Math.PI), v]; }), rwLane = lineAt(RW_LANE), rwFly = lineAt([[-5, -118], [25, -54], [31, -28], [28, 5], [14, 40], [4, 80]]);
function redwoods(u, v, h) {
  const s = -rwSea(u, v), g = rwRiver(u, v); if (s < 0) return Math.max(-14, SEA - 0.15 + 0.10 * s * (1 + 0.6 * smooth(0, 60, -s)));
  const wide = mix(26, 34, smooth(-90, -110, v)) * mix(1, 0.75, smooth(0, 60, v)); let z = s < wide ? SEA + 0.05 + 2.6 * (s / wide) ** 1.2 : 1.05 + 3.4 * smooth(wide, wide + 26, s) + 0.018 * (s - wide);
  z += lump(u, v, 150, 120, 120, 110, 36, 1.3) + lump(u, v, -52, 160, 90, 70, 24, 1.2) + lump(u, v, 70, 190, 80, 60, 20, 1.2) + 1.2 * fbm(u / 34, v / 34, 5) * smooth(wide, wide + 30, s);
  const [x, y] = rwLog(u, v), bank = smooth(8, 23, Math.abs(x)) * smooth(48, 34, Math.abs(x)) * smooth(23, 7, Math.abs(y)); z = Math.max(z, 17.1 * bank);   // the two banks the fallen giant lies on
  z = Math.max(z, 1 + 9 * smooth(20, 46, g) * smooth(-96, -60, v) * smooth(-10, 40, u) * smooth(wide, wide + 20, s));
  return rwBeds(u, v, pad(z, u, v, [104, 73, 8, 14]));
}
const REDWOODS = {
  id: 'redwoods', pic: 'na-nat-redwoods', name: 'the redwood coast', at: [41.38, -123.845], bearing: 40, rim: [[-40, -30, 162], [30, 20, 165], [-90, 30, 152], [100, 20, 134]], fade: 48, wild: 0.2, drain: true, water: 'green', land: redwoods,
  rivers: [{ n: 'the Klamath River', p: RW_RIVER }],
  look(u, v, o) {
    const s = -rwSea(u, v), h = redwoods(u, v, 0), g = rwRiver(u, v); o.farm = 0; o.rock = 0; o.wood = 0; o.biome = 'rain'; o.floor = 0; if (s < 0) return; const sand = h < 2.3 && s < 40;
    if (g < 10 && s > 12) { paint(o, 'gravel', 0.9); land(o, [0.72, 0.69, 0.62]); return; }
    land(o, sand ? [0.90, 0.80, 0.58] : rwPath(u, v) < 8 ? [0.52, 0.66, 0.28] : [0.33, 0.49, 0.22]);
  },
  things: [['redwood_fallen', RW_LOG[0], RW_LOG[1], RW_LOG[2], { h: 5, sink: 0, room: 0 }], ['tree_redwood_gate', 52, -22, 0, { sink: 0.4, size: 1.2, room: 0 }], ['cabin_log', 104, 73, -30, { sink: 0.3 }]],
  paths: [{ p: RW_PATH, w: 4.4 }],
  trees: [...GIANTS.map(([u, v, k], i) => ['tree_redwood', u, v, k, i * 77]), ...grove(['tree_ipe_pink'], [[-2, -56], [6, -86], [40, -84], [46, -94], [56, -50], [66, -44], [70, -58], [38, -34], [96, -86], [90, -70], [58, -108], [66, -114], [30, -98], [110, -108], [-8, -62], [74, -92]], 0.24, 0.36), ...grove(['tree_fern_tall', 'tree_fern'], [[48, -78], [54, -84], [44, -104], [60, -96], [50, -112], [36, -100], [66, -80], [46, -48], [58, -32], [42, -14]], 0.7, 1.1)],
  plant: [
    [6500, (u, v, h, rise, w) => {
      const s = -rwSea(u, v), g = rwRiver(u, v); if (s < 24 || h < 2.2 || g < 8 || rwPath(u, v) < 4 || rise > 0.9) return null; const [x, y] = rwLog(u, v); if (Math.abs(x) < 36 && Math.abs(y) < 9) return null; const low = rwLane(u, v) < 12 || rwFly(u, v) < 13 || rwPath(u, v) < 9, m = noise(u / 34, v / 34, 6);
      if (low) return pick(w, [[0.16, 'tree_shrub'], [0.16, ['tree_fern', 1.6]]]); if (h > 13 && v > 40) return pick(w, [[0.5, ['tree_fir', 0.8]], [0.12, 'tree_pine']]);
      return pick(w, [[0.26, ['tree_shrub', 1.5]], [0.17, ['tree_oak', 0.72]], [0.08, ['tree_birch', 0.7]], [0.05, ['tree_oak_moss', 0.6]], [m > 0 ? 0.12 : 0.03, ['tree_fir', 0.8]], [0.12, ['tree_fern', 1.5]]]);
    }],
  ],
  fly: [
    { name: 'In from the sea and under the fallen giant', kind: 'under', way: [[-66, -238, 30], [-36, -182, 16], [-5, -118, 11], [11, -84, 9.2], [25, -54, 9], [31, -28, 13], [29, 5, 17], [18, 40, 21], [6, 80, 27], [0, 140, 34]], room: 9 },
    { name: 'A slalom between the giants', kind: 'between', way: [[85, -209, 24], [80, -155, 18], [94, -94, 27.7], [97, -54, 14.8], [86, -17, 18.8], [74, 15, 11.6], [74, 55, 20.5], [87, 99, 18.9], [89, 143, 15.4], [82, 166, 30]], room: 11 },
  ],
};

// ======== A fruit valley in California: a white mission, a palm drive, canals, vines, oranges and almond blossom, the snowy Sierra behind ========
const FO = [-33, -97], FT = 36.4, fc = Math.cos(FT * RAD), fs = Math.sin(FT * RAD), fTo = (a, b) => [FO[0] + a * fc - b * fs, FO[1] + a * fs + b * fc];   // a: metres along the canal, b: to its left
const quad = (u, v, [, a, b, w, d, turn = 0]) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD), x = u - a, y = v - b; return Math.max(Math.abs(x * c + y * s) - w / 2, Math.abs(-x * s + y * c) - d / 2); };   // metres to a field [paint, middle, wide, deep, turned]
const orchard = (kind, [, a, b, w, d, turn = 0], gu, gv, k = 1) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD), L = [], n = Math.round(w / gu), m = Math.round(d / gv); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * w / n - w / 2, y = (j + 0.5) * d / m - d / 2, q = hash(i + a, j + b); L.push([kind, a + x * c - y * s + q - 0.5, b + x * s + y * c + hash(j, i) - 0.5, k * (0.86 + 0.28 * q), q * 360]); } return L; };
const FL_RIVER = [[-50, -144, 10, 4.1], [-36, -120, 10, 4], [-34, -98, 10, 3.85], [-44, -82, 10, 3.7], [-62, -72, 10, 3.5], [-90, -72, 10, 3.2], [-124, -84, 10, 2.8], [-158, -104, 10.5, 2.4], [-192, -122, 11, 1.8], [-214, -138, 11, 1.2], [-221, -163, 11.5, 0.4], [-217, -194, 12, -0.8], [-218, -216, 13, -1.6], [-219, -234, 14, -1.6]];   // it leaves the valley on the left and runs into San Francisco's bay
const FR_RIVER = [[150, 158, 6, 13], [140, 126, 7, 11.4], [122, 96, 7.5, 10], [112, 64, 8, 9], [116, 34, 8.5, 8.2], [106, 6, 9, 7.6], [86, -20, 9.5, 7], [72, -42, 10, 6.5], [78, -64, 10, 6.1], [88, -86, 10, 5.7], [80, -112, 10, 5.3], [54, -132, 10, 4.9], [18, -144, 10, 4.6], [-20, -147, 10, 4.3], [-50, -144, 10, 4.1]];
const F_CANAL = [[106, 6, 6, 7.6], [98, 0, 6, 7.4], fTo(140, 0).concat(6, 6.9), fTo(90, 0).concat(6, 5.9), fTo(45, 0).concat(6, 4.9), fTo(14, 0).concat(6, 4.3), fTo(0, 0).concat(6, 3.85)];
const flRiver = lineAt(xy(curve(FL_RIVER))), frRiver = lineAt(xy(curve(FR_RIVER))), fCanal = lineAt(xy(F_CANAL)), fWet = (u, v) => Math.min(flRiver(u, v), frRiver(u, v), fCanal(u, v));
const F_DRIVE = [[-20, -96], [-25, -87], [-41, -64], [-55, -44]], fDrive = lineAt(F_DRIVE), F_ROAD = road('fruitvalley', [[34, -112, 6.6], [14, -112, 6.4], [-8, -106, 6.2], [-25, -87, 6.4], [-41, -64, 8], [-50, -48, 9.4], [-40, -34, 10], [-16, -20, 8.6], [4, 2, 9.6], [34, 24, 11], [70, 40, 10], [112, 48, 9.6], [150, 40, 13], [178, 34, 15.6], [206, 33, 14.6], [236, 28, 11], into('losangeles', 'fruitvalley')([-200, 60, 7]), into('losangeles', 'fruitvalley')([-193, 28, 4.4])]);   // to the freeway of Los Angeles
const F_NORTH = road('fruitvalley', [[-46, -56, 8.8], [-64, -58, 8.4], [-84, -58, 8.2], [-99, -48, 9], [-103, -40, 10.2], into('yosemite', 'fruitvalley')([113, -175, 11])]), F_BAY = road('fruitvalley', [into('sanfrancisco', 'fruitvalley')([88, 98, 4.3]), into('sanfrancisco', 'fruitvalley')([104, 120, 4.8]), into('sanfrancisco', 'fruitvalley')([120, 148, 5.4]), [-82, -166, 5.8], [-46, -168, 5.8], [-8, -164, 5.8], [22, -156, 6.2], [34, -138, 6.6], [34, -112, 6.6]]);   // to Yosemite, and to San Francisco
const fRoad = nearest([F_ROAD, F_NORTH, F_BAY]), fBeds = bedsOf('fruitvalley');
const F_FIELDS = [['wheat', ...fTo(40, -31), 50, 44, FT], ['greens', ...fTo(82, -24), 28, 30, FT], ['vines', ...fTo(80, -56), 34, 28, FT], ['vines', 22, -28, 46, 40, -20], ['vines', -132, -34, 52, 46, 8], ['orchard', -92, -111, 78, 42, 12], ['orchard', 112, -62, 34, 40, 14], ['orchard', 80, 14, 40, 26, 30], ['orchard', 134, -22, 34, 34, 10],
  ['vines', -10, 52, 60, 30, 12], ['greens', 64, 74, 50, 28, 8], ['ploughed', 4, 92, 52, 26, 10], ['wheat', 60, 112, 56, 28, 4], ['vines', -2, 126, 46, 26, 6], ['greens', 104, 140, 36, 26, 0], ['vines', 156, 84, 34, 40, 6], ['ploughed', 34, 150, 44, 24, 4], ['greens', 30, -186, 60, 26, 8]];
const fField = (u, v) => { let d = 99, k = null; for (const f of F_FIELDS) { const q = quad(u, v, f); if (q < d) { d = q; k = f; } } return [d, k]; };
const fSierra = massif(31, [[42, 262, 78, 0.95, 5, 10, 6], [92, 240, 104, 1.0, 5, 40, 9], [136, 252, 90, 1.0, 4, 5, 7], [172, 218, 84, 1.0, 5, 60, 7]], 16);
function fruit(u, v, h) {
  const P = 7 + 0.0125 * u + 0.0125 * (v + 60) + 4 * smooth(20, 160, v) - 2.4 * smooth(-110, -200, v); let z = Math.max(P, 0.2);
  const roll = lump(u, v, -66, -18, 74, 56, 4.6, 0.9) + lump(u, v, -120, 34, 80, 56, 15, 1.4) + lump(u, v, -52, 86, 64, 44, 13, 1.3) + lump(u, v, 10, 22, 52, 26, 4.5, 1.3) + lump(u, v, 178, 40, 66, 60, 13, 1.4) + lump(u, v, 96, 178, 70, 36, 13, 1.3) + lump(u, v, 26, 186, 60, 34, 12, 1.3) + lump(u, v, -150, -46, 60, 60, 6, 1.2);
  z += roll * smooth(6, 34, fWet(u, v)) + 0.35 * noise(u / 20, v / 20, 4) * smooth(8, 20, fWet(u, v)); return fBeds(u, v, pad(Math.max(z, v > 120 ? fSierra(u, v) : -99, mix(-20, h * 0.62, smooth(-30, -84, u) * smooth(44, 84, v))), u, v, [-72, -24, 20, 11.4, 14]));
}
const F_MIS = [-72, -24, 24];
const FRUIT = {
  id: 'fruitvalley', pic: 'na-farm-california', name: 'the fruit valley', at: [36.7, -120], bearing: 80, rim: [[0, -30, 138], [-80, -70, 122], [30, 60, 140], [84, 70, 144], [96, 176, 130]], fade: 48, wild: 0.05, drain: true, water: 'turquoise', land: fruit,
  rivers: [{ n: 'the San Joaquin River', p: [...FR_RIVER, ...FL_RIVER.slice(1)] }, { n: 'the canal', p: F_CANAL }],
  look(u, v, o) {
    o.farm = o.wood = 0; o.biome = 'meadow'; o.floor = 14; o.rock = 0; o.snow = 62; if (v > 120 && fSierra(u, v) > fruit(u, v, 0) - 0.4) { o.rock = 1; o.tone = 0.75; o.floor = 22; land(o, GOLD); return; }
    const [d, f] = fField(u, v); if (d < 0) { paint(o, f[0]); land(o, f[0] === 'wheat' ? GOLD : [0.55, 0.62, 0.30]); return; }
    const g = fWet(u, v), near = smooth(26, 10, g) * smooth(-0.3, 0.2, noise(u / 20, v / 20, 9)); land(o, [mix(GOLD[0], 0.58, near), mix(GOLD[1], 0.68, near), mix(GOLD[2], 0.31, near)]); if (near < 0.4 && d > 5) paint(o, 'gold', 0.7);
  },
  things: [['cal_mission', ...F_MIS, { sink: 0.2, size: 1.3 }], ['tank_wood', -25, -18, 0, { sink: 0.2 }], ['cal_shed', -7, -46, 12, { sink: 0.2 }], ['cal_shed', -19, -58, 24, { sink: 0.2, size: 0.62 }], ['cal_shed', 20, -98, 20, { sink: 0.3, size: 0.8 }]],
  paths: [{ p: F_ROAD, w: 5, bridge: { kind: 'stone', rise: 1.2 } }, { p: F_NORTH, w: 5 }, { p: F_BAY, w: 6.5, kind: 'road', bridge: { kind: 'stone', rise: 1.2 } }],
  trees: [...[1, -1].flatMap(s => along(F_DRIVE.slice(1), 9).map(([u, v, t], i) => ['tree_fan_palm', u - Math.sin(t * RAD) * 12 * s, v + Math.cos(t * RAD) * 12 * s, 0.66 + 0.06 * (i % 2), i * 50])),
    ...orchard('tree_orange', F_FIELDS[5], 6.2, 6.2, 1.4), ...orchard('tree_orange', F_FIELDS[6], 6.6, 6.6, 1.1), ...orchard('tree_almond', F_FIELDS[7], 6, 6, 1.15), ...orchard('tree_almond', F_FIELDS[8], 6, 6, 1.15),
    ...grove(['tree_oak', 'tree_live_oak'], [[-104, -26], [-100, -16], [-94, 6], [-44, 8], [-30, 14], [-112, 6], [-126, 14], [-60, 30], [-84, 40], [-104, 50], [-40, 60], [2, -72], [8, -80], [14, -60], [66, -12], [94, -34], [60, -66], [112, -40], [140, 16], [160, 30], [176, 20], [150, 60], [-24, -132], [2, -122], [58, -112], [118, -112], [108, -52], [-66, 62], [-20, 30], [28, 6]], 0.55, 0.95), ...grove(['tree_cypress'], [[-92, -4], [-97, -8], [-50, 2], [-55, 5], [-88, 0]], 0.7, 1)],
  plant: [[1500, (u, v, h, rise, w) => (fField(u, v)[0] < 3 || fWet(u, v) < 9 || fRoad(u, v) < 6 || fDrive(u, v) < 17 || far(u, v, F_MIS[0], F_MIS[1]) < 36 || v > 120 && fSierra(u, v) > 24 ? null : fWet(u, v) < 20 ? pick(w, [[0.12, 'tree_shrub'], [0.03, ['tree_oak', 0.6]]]) : pick(w, [[0.025, ['tree_oak', 0.7]], [0.05, 'tree_shrub'], [0.10, 'tree_tussock']]))]],
  fly: [
    { name: 'Along the canal', kind: 'over', way: [[-150, -184, 34], [...fTo(-60, 0), 16], [...fTo(0, 0), 12], [...fTo(50, 0), 11], [...fTo(100, 0), 11], [...fTo(150, 0), 13], [...fTo(200, 4), 18], [...fTo(260, 14), 34]], room: 11 },
    { name: 'Down the palm drive to the mission', kind: 'between', way: [[47, -206, 24], [13, -149, 30], [-21, -104, 10.1], [-38, -79, 14], [-58, -51, 24], [-66, -32, 29.4], [-93, 12, 25.4], [-130, 61, 32]], room: 9 },
  ],
};

// ======== Bixby Bridge: a slender white arch over a canyon with a beach, golden headlands full of poppies, sharp snowy peaks close behind ========
const BX = { u: 5, v: -72, t: 17, z: 28 }, bxOn = x => [BX.u + x * Math.cos(BX.t * RAD), BX.v + x * Math.sin(BX.t * RAD)];
const BX_SHORE = [[-300, 74], [-250, 66], [-226, 40], [-212, 0], [-196, -46], [-168, -84], [-132, -106], [-104, -112], [-78, -125], [-56, -117], [-40, -101], [-31, -84], [-27, -70], [-16, -62], [0, -57], [14, -58], [26, -63], [36, -75], [54, -80], [78, -72], [98, -54], [112, -36], [132, -24], [160, -12], [188, 6], [216, 34], [250, 50], [320, 60], [460, 60], [460, 460], [-460, 460], [-460, 74]], bxSea = ringAt(xy(curve(BX_SHORE, 6, true)));
const BX_CANYON = [[10, -105, 31, -2], [5, -72, 30, -1], [-1, -48, 24, 0.4], [-6, -20, 16, 1.6], [0, 12, 11, 3.6], [12, 44, 9, 6.6], [18, 76, 8, 10.4], [12, 112, 7, 15]], bxC = curve(BX_CANYON), bxCanyon = lineAt(xy(bxC).map((q, i) => [q[0], q[1], bxC[i][2]]));
const bxSf = into('sanfrancisco', 'bixby'), BX_ROADL = road('bixby', [bxSf([88, 98, 4.3]), bxSf([106, 100, 4.6]), bxSf([130, 97, 5.6]), bxSf([152, 95, 8]), bxSf([170, 86, 12]), bxSf([188, 70, 16.5]), bxSf([204, 52, 20]), [-172, -14, 23], [-154, -50, 25.5], [-126, -78, 27.2], [-96, -92, 28], [-66, -92.5, 28], [...bxOn(-55), 28]]);   // from San Francisco down the coast
const BX_ROADR = road('bixby', [[...bxOn(55), 28], [70, -50, 28], [86, -36, 28], [104, -14, 27], [134, -2, 24.5], [160, 12, 21], [184, 40, 14.4], [206, 66, 8], into('losangeles', 'bixby')([-212, 26, 4.6]), into('losangeles', 'bixby')([-193, 28, 4.4])]), bxBeds = bedsOf('bixby'), bxRoad = lineAt(BX_ROADL), bxRoad2 = lineAt(BX_ROADR), bxR = (u, v) => Math.min(bxRoad(u, v), bxRoad2(u, v));
const bxPeaks = massif(17, [[62, 88, 108, 1.25, 5, 20, 9], [98, 82, 98, 1.3, 4, 50, 6], [30, 108, 90, 1.25, 5, 0, 6], [138, 66, 82, 1.25, 4, 10, 6], [176, 72, 66, 1.2, 4, 35, 4], [-124, 86, 84, 1.2, 5, 15, 7], [-164, 66, 74, 1.2, 4, 40, 5], [-74, 104, 74, 1.2, 4, 5, 5]], 24);
function bixby(u, v, h) {
  const s = -bxSea(u, v); if (s < -0.5) return Math.max(-13, SEA - 0.3 + 0.34 * s);
  const top = BX.z - 0.5 - 13 * smooth(150, 232, Math.abs(u)) , cr = 2.2 * fold((u - 0.7 * v) / 9, 4) + 1.6 * noise(u / 12, v / 12, 8), e = Math.max(0, s + cr * smooth(0, 6, s)); let z = SEA + 0.4 + (top - SEA) * smooth(0, 11, e) ** 0.8;
  const in1 = smooth(14, 40, s) * smooth(6, 20, bxR(u, v)); z += in1 * (lump(u, v, -118, -22, 74, 62, 30, 1.1) + lump(u, v, 80, 8, 62, 52, 36, 1.1) + lump(u, v, -44, 26, 50, 60, 18, 1.2) + lump(u, v, -176, 20, 60, 60, 16, 1.2) + 5 * fbm(u / 38, v / 38, 5) + 0.05 * Math.max(0, v + 40));
  z = Math.max(z, bxPeaks(u, v)); const c = bxCanyon(u, v), f = bxC[bxCanyon.i][3]; if (c < 60) z = Math.min(z, f + (c < 0 ? 0 : 1.16 * c + 1.5 * fold((u + v) / 11, 6) * smooth(0, 10, c)));
  if (c < 0 && s > 0 && s < 30) z = Math.min(z, SEA + 0.05 + 0.09 * s + 0.004 * s * s); return c < 4 ? z : bxBeds(u, v, z);
}
const BIXBY = {
  id: 'bixby', pic: 'na-bridge-bixby', name: 'Bixby Bridge', at: [35.279, -121.185], bearing: 50, rim: [[0, -40, 190], [-88, 0, 150], [92, 0, 152]], fade: 52, wild: 0, drain: true, land: bixby,
  rivers: [{ n: 'Bixby Creek', p: [[14, 104, 5, 13, 0.4], [19, 78, 5, 10, 0.6], [12, 46, 5.5, 6.2, 0.6], [1, 14, 6, 3.2, 0.5], [-5, -18, 6.5, 1.2, 0.3], [-2, -40, 7, 0, 0.1], [-6, -54, 8, -1.2, 0], [-8, -64, 9, -1.6, 0]] }],
  look(u, v, o) {
    const s = -bxSea(u, v), h = bixby(u, v, 0); o.farm = o.wood = o.rock = 0; o.biome = 'meadow'; o.floor = 20; o.snow = 400; if (s < 0) { if (s > -45) { paint(o, 'cliff'); land(o, [0.68, 0.60, 0.44]); } return; }
    if (bxPeaks(u, v) > h - 0.4 && h > 34) { o.rock = 1; o.tone = 0.7; o.snow = 74; o.floor = 40; land(o, [0.60, 0.62, 0.30]); return; }
    if (h < 2 && s < 26) { land(o, [0.90, 0.80, 0.58]); return; } const m = noise(u / 24, v / 24, 3), n = noise(u / 17, v / 17, 31), l = noise(u / 13, v / 13, 37); land(o, m > 0.12 ? [0.55, 0.60, 0.30] : [0.76, 0.68, 0.36]); const d = bxR(u, v), c = bxCanyon(u, v);
    if (s < 15 || c < 22 || h < 24) { paint(o, 'cliff'); land(o, s < 10 || c < 22 ? [0.68, 0.60, 0.44] : [0.70, 0.66, 0.38]); } if (s > 9 && h > 25.5 && h < 38 && bxCanyon(u, v) > 24 && d > 5 && (n > 0.28 || l > 0.36) && Math.abs(bixby(u + 4, v, 0) - h) + Math.abs(bixby(u, v - 4, 0) - h) < 3.4) { if (n > 0.28) paint(o, 'coastpoppies'); else paint(o, 'lupins'); }
  },
  things: [['bix_bridge', BX.u, BX.v, BX.t, { h: BX.z, sink: 0, room: 0 }], ['sea_arch', 44, -104, 38, { h: 'water', sink: 0, size: 1.15, room: 0 }],
    ...[['a', 88, -92, 20, 0.8], ['b', 104, -78, 60, 0.6], ['a', 124, -60, 100, 1], ['b', 142, -44, 10, 0.7], ['a', -34, -122, 40, 0.9], ['b', -22, -112, 0, 0.5], ['a', 176, -36, 70, 0.9], ['b', 72, -104, 130, 0.5], ['a', -108, -134, 0, 0.7], ['b', -94, -140, 50, 0.5], ['b', -146, -118, 50, 0.7]].map(([k, u, v, t, z]) => ['sea_stack_' + k, u, v, t, { h: 'water', sink: 0, size: z, room: 0 }])],
  paths: [{ p: BX_ROADL, w: 6.5, kind: 'road' }, { p: BX_ROADR, w: 6.5, kind: 'road' }],
  trees: [...grove(['tree_monterey'], [[-60, -101], [-52, -98], [-68, -104], [-88, -76], [-104, -72], [44, -46], [52, -38], [30, -36], [66, -66], [92, -46], [-150, -36], [-140, -50], [60, -24], [118, -26]], 0.9, 1.4).map(q => [q[0], q[1], q[2], q[3], 60]), ...grove(['tree_shrub'], [[-80, -108], [-74, -86], [-98, -104], [-110, -86], [72, -40], [60, -70], [40, -56], [-56, -78], [-60, -70]], 1, 1.8)],
  plant: [[2600, (u, v, h, rise, w) => { const s = -bxSea(u, v), c = bxCanyon(u, v); if (s < 12 || h > 62 || h < 2 || rise > 1 || c < 3 || bxR(u, v) < 7) return null; const m = noise(u / 24, v / 24, 3); return c < 26 ? pick(w, [[0.30, 'tree_shrub'], [0.06, ['tree_oak', 0.6]]]) : m > 0.12 ? pick(w, [[0.32, ['tree_shrub', 1.2]], [0.07, ['tree_oak', 0.6]], [0.03, 'tree_monterey']]) : pick(w, [[0.03, 'tree_shrub'], [0.12, 'tree_tussock']]); }]],
  fly: [{ name: 'Through the sea arch, under Bixby Bridge and up the canyon', kind: 'under', way: [[137, -223, 30], [100, -175, 14], [44, -104, 9.4], [10, -68, 11], [-4, -33, 10], [-4, 2, 17], [9, 40, 25], [18, 84, 36], [8, 130, 50], [-30, 184, 60]], room: 10 }],
};

// ======== The coast road: arch bridges over a ravine, a lighthouse on a cape, a double sea arch, an old mill village ========
const HW_SHORE = [[66, -330], [60, -250], [52, -200], [44, -158], [37, -122], [28, -100], [12, -86], [-10, -78], [-25, -76], [-31, -66], [-20, -62], [0, -68], [18, -60], [32, -52], [40, -40], [44, -26], [62, -28], [84, -28], [104, -18], [111, -2], [104, 14], [84, 24], [58, 28], [30, 34], [6, 46], [-18, 62], [-28, 74], [-16, 83], [12, 84], [32, 90], [38, 108], [26, 134], [14, 160], [8, 200], [0, 260], [-10, 330], [-460, 330], [-460, -330]], hwSea = ringAt(xy(curve(HW_SHORE, 6, true)));
const HW_COVES = [[36, -44, 24], [8, -84, 24], [-26, 70, 22], [-4, 52, 26]], HZ = 22, HW_A = [-43, -62, 36], HW_B = [-113, -17, 54], hwEnd = ([u, v, t], x) => [u + x * Math.cos(t * RAD), v + x * Math.sin(t * RAD)];
const HW_RAVINE = [[-20, -74, 9, -2.8], [-34, -66, 7, -2.7], [-52, -54, 6, -2.6], [-63, -47, 5.5, -2.3], [-76, -39, 5.5, 1.4], [-96, -28, 5, 4], [-116, -14, 5, 6], [-138, 8, 5, 9], [-152, 34, 5, 13]], hwC = curve(HW_RAVINE), hwRavine = lineAt(hwC.map(q => [q[0], q[1], q[2]]));
const hwSf = into('sanfrancisco', 'highway1'), HW_ROADA = road('highway1', [into('redwoods', 'highway1')([98, -96, 8.6]), [-116, -146, 10.6], [-94, -158, 13.6], [-74, -146, 17.4], [-62, -120, 21], [-61, -96, 22], [-62, -80, 22], [...hwEnd(HW_A, -20), 22]], null, [...hwEnd(HW_A, -15), 22]);   // from the redwoods; HW_ROADB goes on to the Golden Gate Bridge
const HW_ROADB = road('highway1', [[...hwEnd(HW_A, 20), 22], [-14, -42, 22], [2, -36, 22], [14, -26, 22], [13, -11, 21.8], [0, -3, 21.4], [-18, 4, 20], [-34, 17, 17.6], [-50, 36, 14], [-58, 58, 10.4], [-59, 84, 8.6], [-62, 114, 10], [-70, 140, 13], hwSf([-180, 2, 14.5]), hwSf([-162, 22, 15.6]), hwSf([-141, 42, 15.2])], [...hwEnd(HW_A, 15), 22]), HW_ROADC = road('highway1', [[...hwEnd(HW_B, 20), 22], [-96, 14, 21], [-90, 30, 19], [-74, 42, 15.6], [-54, 45, 12.6]], [...hwEnd(HW_B, 15), 22]), HW_ROADD = road('highway1', [[...hwEnd(HW_B, -20), 22], [-134, -46, 20.4], [-149, -62, 17], [-154, -88, 13], [-146, -114, 11], into('redwoods', 'highway1')([98, -96, 8.6])], [...hwEnd(HW_B, -15), 22]), hwBeds = bedsOf('highway1'), HW_LANE = curve([[13, -14], [30, -10], [44, -4], [58, -4]], 5);
const hwRoads = [HW_ROADA, HW_ROADB, HW_ROADC, HW_ROADD, HW_LANE].map(p => lineAt(p)), hwR = (u, v) => { let d = 1e9; for (const f of hwRoads) d = Math.min(d, f(u, v)); return d; };
const hwPeaks = massif(23, [[-172, 62, 100, 1.3, 4, 30, 7], [-138, 116, 86, 1.3, 5, 10, 6], [-206, 20, 86, 1.25, 4, 45, 6], [-190, -14, 62, 1.1, 4, 15, 4], [-128, 150, 60, 1.2, 5, 0, 5], [-200, 120, 84, 1.2, 4, 5, 5]], 18);
function highway(u, v, h) {
  const s = -hwSea(u, v); if (s < -0.5) return Math.max(-13, SEA - 0.3 + 0.32 * s);
  const cove = HW_COVES.reduce((m, [a, b, r]) => Math.max(m, smooth(r, r * 0.45, far(u, v, a, b))), 0), low = smooth(12, 92, v) * smooth(-150, -90, u), top = mix(HZ, 7.5, low) - 2 * smooth(70, 100, u) - 14 * smooth(-150, -230, v) + 0.6 * noise(u / 18, v / 18, 3);
  const cr = 2.2 * fold((u + 0.7 * v) / 9, 14) + 1.6 * noise(u / 12, v / 12, 18), e = Math.max(0, s - 12 * cove + cr * smooth(0, 6, s)), deep = mix(9.5, 11, low); let z = s < 12 * cove ? SEA + 0.05 + 0.14 * s : SEA + 0.4 + 1.6 * cove + (top - SEA - 1.6 * cove) * smooth(0, deep, e) ** 0.8;
  z += smooth(12, 40, s) * smooth(5, 20, hwR(u, v)) * (lump(u, v, -34, -20, 40, 34, 2.5, 1.2) + lump(u, v, -110, -86, 60, 60, 9, 1.2) + lump(u, v, -70, 14, 34, 40, 5, 1.2) + lump(u, v, -96, 110, 60, 60, 14, 1.3) + 2.6 * fbm(u / 32, v / 32, 12) * (1 - low * 0.7));
  z = Math.max(z, hwPeaks(u, v)); const c = hwRavine(u, v), f = hwC[hwRavine.i][3]; if (c < 40) z = Math.min(z, f + (c < 0 ? 0 : 1.35 * c + 1.4 * fold((u - v) / 10, 16) * smooth(0, 8, c))); return c < 3 ? z : hwBeds(u, v, z);
}
const HIGHWAY = {
  id: 'highway1', pic: 'na-road-highway1', name: 'Highway 1', at: [39.652, -124.154], bearing: 150, rim: [[0, -20, 170], [30, -110, 120], [-70, 50, 132], [60, 20, 150], [-90, 0, 112], [-116, 48, 126], [-6, 88, 124], [-66, -112, 92], [-150, -56, 86]], fade: 50, wild: 0, dry: true, land: highway,
  rivers: [{ n: 'the creek under the coast road', p: [[-150, 30, 4.5, 11.6, 0.6], [-137, 8, 5, 8.2, 0.6], [-116, -14, 5, 5.2, 0.5], [-96, -28, 5.5, 3.2, 0.4], [-76, -39, 6, 0.8, 0.5], [-66, -45, 6, -1.4, 0.3], [-62, -47.5, 6, -1.6, 0]] }],
  look(u, v, o) {
    const s = -hwSea(u, v), h = highway(u, v, 0); o.farm = o.wood = o.rock = 0; o.biome = 'meadow'; o.floor = 16; o.snow = 400; if (s < 0) { if (s > -45) { paint(o, 'cliff'); land(o, [0.74, 0.62, 0.43]); } return; }
    if (hwPeaks(u, v) > h - 0.4 && h > 26) { o.rock = 1; o.tone = 0.85; o.snow = 80; o.floor = 26; land(o, [0.72, 0.64, 0.34]); return; }
    if (h < 1.2 && s < 16) { land(o, [0.90, 0.80, 0.58]); return; } const m = noise(u / 26, v / 26, 23), n = noise(u / 17, v / 17, 41), l = noise(u / 12, v / 12, 43); land(o, m > 0.3 ? [0.56, 0.62, 0.28] : [0.84, 0.70, 0.38]);
    if (s < 15 || hwRavine(u, v) < 18 || hwR(u, v) < 8) { paint(o, 'cliff'); if (s < 9 || hwRavine(u, v) < 14) land(o, [0.74, 0.62, 0.43]); } if (s > 9 && h > 15 && h < 31 && hwRavine(u, v) > 16 && hwR(u, v) > 5 && (n > 0.36 || l > 0.46) && Math.abs(highway(u + 4, v, 0) - h) + Math.abs(highway(u, v - 4, 0) - h) + Math.abs(highway(u - 4, v, 0) - h) < 4) paint(o, n > 0.36 ? 'coastpoppies' : 'lupins');
  },
  things: [['hwy_bridge', ...HW_A, { h: HZ, sink: 0, room: 0 }], ['hwy_bridge', ...HW_B, { h: HZ, sink: 0, room: 0 }], ['light_red', 80, -5, 180, { sink: 0.3, size: 1.9 }], ['sea_arch_double', 70, -80, -35, { h: 'water', sink: 0, size: 1.13, room: 0 }], ['tank_wood', -22, 104, 0, { sink: 0.4, size: 1.9 }],
    ...[[-2, 97, 8, 1.15], [17, 102, 0, 1.05], [-5, 115, 20, 1], [15, 120, -8, 0.95], [-40, 97, 30, 0.85], [-38, 115, 10, 0.8], [-22, 130, 0, 0.85], [2, 134, 14, 0.75]].map(([u, v, t, z]) => ['cal_shed', u, v, t, { sink: 0.6, size: z }]),
    ['peg_shed_c', 2, 78, 0, { h: 'water', sink: 0 }], ['peg_shed_c', 12, 78, 0, { h: 'water', sink: 0, size: 0.9 }], ['pier', 44, 88, 78, { h: 'water', sink: 0 }], ['pier', 50, 110, 84, { h: 'water', sink: 0 }], ['boat_fish_b', 30, 72, 40, { h: 'water', sink: 0 }], ['boat_fish_b', 58, 98, -10, { h: 'water', sink: 0 }],
    ...along(Array.from({ length: 21 }, (_, i) => { const t = (i / 20 * 316 + 202) * RAD; return [82 + 17 * Math.cos(t), -4 + 14.5 * Math.sin(t)]; }), 5.05).map(([u, v, t]) => ['fence', u, v, t, { sink: 0.1, room: 0 }]),
    ...[['a', 92, -46, 20, 0.7], ['b', 84, -52, 60, 0.5], ['a', 158, -20, 100, 0.9], ['b', 164, 6, 10, 0.6], ['a', 34, -118, 40, 0.8], ['b', 46, -124, 0, 0.5], ['a', 122, -96, 70, 0.8], ['b', 116, -110, 130, 0.5], ['b', 24, -74, 0, 0.6], ['a', 134, 30, 0, 0.7], ['b', 58, -46, 50, 0.45]].map(([k, u, v, t, z]) => ['sea_stack_' + k, u, v, t, { h: 'water', sink: 0, size: z, room: 0 }])],
  paths: [HW_ROADA, HW_ROADB, HW_ROADC, HW_ROADD].map(p => ({ p, w: 6.5, kind: 'road' })).concat([{ p: HW_LANE, w: 4 }]),
  trees: [...grove(['tree_monterey'], [[-86, -118], [-80, -112], [-78, -80], [-6, -88], [-46, -34], [-34, -30], [26, -8], [34, -14], [-58, 4], [-66, 22], [-30, -100], [-48, -132], [-22, -132], [6, -124]], 0.9, 1.35).map(q => [q[0], q[1], q[2], q[3], 200]), ...grove(['tree_fir', 'tree_pine'], [[-112, -52], [-118, -48], [-106, -58], [-124, -56], [-130, -62], [-100, -56], [-116, -64], [-138, -66]], 0.7, 1.1), ...grove(['tree_shrub', 'tree_rock_flat', 'tree_shrub'], [[-66, -140], [-40, -112], [-22, -96], [-88, -94], [-52, -100], [-8, -26], [-30, -14], [14, -98], [-30, -122], [-4, -108], [18, -130], [-98, -98]], 0.8, 1.5)],
  plant: [[2200, (u, v, h, rise, w) => { const s = -hwSea(u, v), c = hwRavine(u, v); if (s < 11 || h > 60 || h < 2.5 || rise > 1 || c < 2 || hwR(u, v) < 7 || far(u, v, 78, -5) < 22 || v > 84 && v < 140 && u > -46) return null; const m = noise(u / 26, v / 26, 23); return c < 20 ? pick(w, [[0.26, 'tree_shrub']]) : m > 0.3 ? pick(w, [[0.24, ['tree_shrub', 1.2]], [0.06, 'tree_monterey'], [0.05, ['tree_fir', 0.7]]]) : pick(w, [[0.03, 'tree_shrub'], [0.12, 'tree_tussock'], [0.01, 'tree_boulders']]); }]],
  fly: [{ name: 'Through the double sea arch and round the lighthouse', kind: 'through', way: [[-22, -237, 57], [19, -188, 24], [66, -137, 14.4], [83, -89, 8.8], [105, -58, 11.6], [134, -16, 14], [138, 32, 20], [112, 74, 24], [61, 94, 33], [11, 82, 34], [-40, 57, 36]], room: 9 }],
};

// ======== San Francisco: the red bridge over the strait, rows of painted ladies on a hill, the white pyramid, Coit Tower, Alcatraz ========
const SF_SHORE = [[-460, -270], [-300, -240], [-256, -170], [-222, -112], [-186, -93], [-150, -85], [-118, -80], [-92, -72], [-76, -58], [-68, -40], [-65, -18], [-69, 6], [-68, 32], [-54, 56], [-24, 73], [14, 77], [44, 70], [62, 50], [68, 26], [66, 8], [69, -12], [76, -30], [87, -47], [104, -58], [124, -60], [142, -52], [151, -36], [152, -10], [153, 16], [155, 46], [164, 80], [178, 108], [198, 128], [236, 138], [300, 130], [460, 100], [460, 460], [-460, 460]], sfSea = ringAt(xy(curve(SF_SHORE, 6, true)));
const SFB = { u: 0, v: -8, t: 186, k: 0.75, y: 1.26, up: 3 }, SF_DECK = 25.3, sfOn = x => [SFB.u + x * Math.cos(6 * RAD), SFB.v + x * Math.sin(6 * RAD)];   // x: metres along the bridge to the right (its model is turned round, so that the fort stands on the city's side)
const SF_R1 = road('sanfrancisco', [[...sfOn(97.5), SF_DECK], [104, 8, SF_DECK], [109, 20, 22.6], [107, 34, 19.4], [102, 48, 16], [96, 62, 12.6], [93, 80, 8.7], [86, 98, 5], [66, 108, 4.2], [40, 101, 3.8], [14, 97, 3.6], [-20, 95, 3.6], [-50, 92, 3.6], [-78, 92, 4], [-106, 90, 5.4], [-130, 74, 9.6], [-141, 42, 15.2], [-134, 12, 21.4], [-118, -11, SF_DECK], [...sfOn(-97.5), SF_DECK]], [...sfOn(93), SF_DECK], [...sfOn(-93), SF_DECK]), SF_R2 = road('sanfrancisco', [[104, 8, SF_DECK], [110, 0, 23.2], [116, -8, 20.8], [125, -12, 18.4], [135, -11.4, 16], [144, -7, 13.9]]);
const sfRow = v => 2.6 + 14.8 * smooth(-60, 6, v) ** 0.9 - 13 * smooth(28, 82, v), sfBeds = bedsOf('sanfrancisco');   // the hill of the painted ladies: how high it stands v metres ahead
const sfRoads = nearest([SF_R1, SF_R2, ...[BX_ROADL.slice(0, 40), F_BAY.slice(0, 22), HW_ROADB.slice(-30)].map((P, i) => P.map(into(['bixby', 'fruitvalley', 'highway1'][i], 'sanfrancisco')))]), sfSac = [[-188, 124, 5, 8.8, 0.2], [-170, 120, 6, 7.8, 0.3], [-150, 112, 7, 6.2, 0.3], [-122, 100, 8.5, 4.2, 0.3], [-98, 82, 9.5, 1.6, 0.2], [-78, 62, 11, -0.8, 0], [-64, 50, 12, -1.6, 0], [-50, 42, 13, -1.6, 0]], sfJoa = [[34, 200, 10.5, 2.4], [5, 174, 11, 1.8], [-14, 152, 11, 1.2], [-15, 128, 11.5, 0.4], [-7, 98, 12, -0.8], [-4, 76, 13, -1.6], [0, 60, 14, -1.6]], sfRivers = nearest([curve(sfSac), curve(sfJoa)].map(xy));
const sfHill = (u, v) => (v > 70 ? 0 : (sfRow(v) - 3.2) * smooth(68, 84, u)), sfCoit = (u, v) => 23 * smooth(27, 9, far(u, v, 130, 72));
function sanfran(u, v, h) {
  const s = -sfSea(u, v), city = u > 50 && v < 150, w = sfRivers(u, v); if (s < 0) { const z = coast(s, 3, 9, 10, mix(24, 9, smooth(-84, -30, v)), 5.6); return u > 150 ? sfBeds(u, v, Math.max(z, mix(-14, h, smooth(154, 176, u) * smooth(-10, 34, v)))) : z; }
  const beach = v < -40 ? 13 : 5; let z = coast(s, city ? 3.4 : 4, beach, 9);
  if (city) z += Math.max(sfHill(u, v) * smooth(1, 11, s), sfCoit(u, v) * smooth(3, 14, s)) + 2.2 * smooth(30, 60, v) * smooth(8, 24, s);
  else z += smooth(beach + 2, beach + 34, s) * (lump(u, v, -128, -28, 74, 58, 19, 0.9) + lump(u, v, -190, -30, 84, 80, 26, 1.1) + 1.8 * fbm(u / 34, v / 34, 4)) * (1 - smooth(60, 110, v) * 0.6);
  const back = smooth(104, 132, v) * smooth(8, 40, w); z += back * (lump(u, v, -84, 148, 66, 42, 44, 1.1) + lump(u, v, 46, 156, 54, 44, 46, 1.1) + lump(u, v, -160, 150, 66, 50, 36, 1.1) + 2 * fbm(u / 40, v / 40, 9));
  z = mix(z, Math.max(z, h * 0.85), Math.max(smooth(-176, -214, u), smooth(140, 185, v), smooth(165, 200, u)) * smooth(10, 40, s));
  const x = (u - SFB.u) * Math.cos(6 * RAD) + (v - SFB.v) * Math.sin(6 * RAD), y = -(u - SFB.u) * Math.sin(6 * RAD) + (v - SFB.v) * Math.cos(6 * RAD);   // the bridge's ends: a bank under each, level ground for the fort under the arch
  if (x > 58 && x < 125 && Math.abs(y) < 30) { const e = Math.max(Math.abs(y) - 9, 0); z = x < 94 ? Math.min(z, 1.3 + 1.3 * smooth(0, 12, e) * e) : mix(SF_DECK - 0.3, z, smooth(5, 14, Math.hypot(Math.max(0, x - 106), e))); }
  if (x < -70 && x > -125 && Math.abs(y) < 26) { const e = Math.max(Math.abs(y) - 7, 0); z = x > -95 ? Math.min(z, SF_DECK - 0.7 * (x + 95)) : mix(SF_DECK - 0.3, z, smooth(4, 14, Math.hypot(Math.max(0, -108 - x), e))); }
  return Math.abs(x) < 96 && Math.abs(y) < 14 ? z : sfBeds(u, v, z);
}
const SF_TINT = ['#ffd0dc', '#bfe3e6', '#ffe9a8', '#cfe8c8', '#d9ccf0', '#ffc9b0', '#fff4e0', '#b9d4f2', '#f6b8a8', '#e8f0c0'], LADIES = ['sfo_lady_a', 'sfo_lady_b', 'sfo_lady_c', 'sfo_lady_d'];
const SANFRAN = {
  id: 'sanfrancisco', pic: 'na-2-san-francisco', name: 'San Francisco', at: [38.158, -122.923], bearing: 90, rim: [[6, -10, 202], [50, 10, 172], [-74, 16, 152]], fade: 48, wild: 0.1, drain: true, instead: 330, land: sanfran,
  rivers: [{ n: 'the Sacramento River', p: sfSac }],   // the San Joaquin comes from the fruit valley and is laid there (FL_RIVER; `sfJoa` is the same water, seen from here)
  look(u, v, o) {
    const s = -sfSea(u, v), h = sanfran(u, v, 0); o.farm = o.wood = o.rock = 0; o.biome = 'meadow'; o.floor = 6; o.snow = 400; if (s < 0) return; if (h < 0.6 && s < 15) { land(o, [0.92, 0.82, 0.60]); return; }
    const m = noise(u / 40, v / 40, 12), gold = Math.max(smooth(96, 140, v), smooth(-0.1, 0.4, m) * smooth(-60, -100, u)); land(o, u > 50 && v < 110 ? [0.50, 0.66, 0.28] : [mix(0.58, 0.85, gold), mix(0.70, 0.71, gold), mix(0.29, 0.40, gold)]); if (u < 50 && s < 24) paint(o, 'cliff', 0.7);
    if (u > 58 && u < 150 && v > 40 && v < 112 && h < 9) land(o, [0.70, 0.68, 0.60]);
  },
  things: [['sfo_gate', SFB.u, SFB.v, SFB.t, { h: 'water', sink: -SFB.up, size: [SFB.k, SFB.y, 1], room: 0 }], ['sfo_fort', ...sfOn(80.6), 6, { h: 1.2, sink: 0, size: 0.8, room: 0 }], ['sfo_pyramid', 80, 63, 0, { sink: 0.3 }], ['sfo_coit', 130, 72, 0, { sink: 0.3 }], ['sfo_alcatraz', 189, -4, 14, { h: 'water', sink: 0 }], ['sfo_tower_b', 110, 116, 10, { sink: 0.3 }], ['sfo_tower_a', 74, 84, 0, { sink: 0.3 }], ['sfo_tower_a', 126, 112, 20, { sink: 0.3, size: 0.85 }], ['sfo_tower_c', 62, 74, 10, { sink: 0.3, tint: '#fff3dc' }], ['sfo_tower_c', 108, 88, -8, { sink: 0.3, tint: '#ffe0cc' }],
    ['tram_cable', 94.6, 71, 98, { sink: -0.1, room: 0 }], ['tram_cable', 40, 99.4, 8, { sink: -0.1, room: 0 }], ['ferry', 20, 44, 20, { h: 'water', sink: 0 }], ['yacht', 164, -66, 40, { h: 'water', sink: 0 }], ['ship_schooner', -34, 34, 140, { h: 'water', sink: 0, size: 0.8 }], ['yacht', 176, 60, 100, { h: 'water', sink: 0 }]],
  paths: [{ p: SF_R1, w: 7, kind: 'road' }, { p: SF_R2, w: 5, kind: 'road' }],
  build({ set, r }) {
    const S = new Rows(set, 31), hill = onGrid((u, v) => sanfran(u, v, 0)), sea = onGrid((u, v) => -sfSea(u, v)); let n = 0; for (const [P, w] of [[SF_R1, 9], [SF_R2, 5.2], ...[[BX_ROADL, 'bixby'], [F_BAY, 'fruitvalley'], [HW_ROADB, 'highway1']].map(([P, id]) => [P.map(into(id, 'sanfrancisco')).filter(q => far(...q, 0, 0) < 230), 9])]) S.road(P, w); S.keep(...sfOn(90), 44, 34, 6); S.keep(...sfOn(-90), 44, 22, 6);
    for (const [u, v, w] of [[80, 63, 17], [130, 72, 30], [110, 116, 16], [74, 84, 15], [126, 112, 14], [62, 74, 14], [108, 88, 14]]) S.keep(u, v, w, w);
    const lady = (u, v, h, q) => [LADIES[(n += 1 + (q() * 3 | 0)) % 4], { tint: SF_TINT[(n * 7) % 10], size: 0.98 }], mid = () => { const k = ['shop_a', 'flats_c', 'shop_e', 'flats_b', 'shop_b', 'flats_d', 'shop_c', 'flats_a'][n++ % 8]; return [k, { tint: SF_TINT[(n * 3) % 10], size: 0.9 }]; };
    for (const [v, u0, u1] of [[-40, 94, 140], [-21, 84, 146], [-1.6, 117, 148], [17, 116, 149], [34, 114, 150]]) for (let u = u0 + 3.6; u < u1; u += 7.15) { const y = v + 0.0022 * (u - 116) ** 2, h = hill(u, y - 4); if (sea(u, y - 5) > 6 && sea(u + 3, y) > 4) S.put(...lady(u, y, h, r).slice(0, 1), u, y, 0, { ...lady(u, y, h, r)[1], h: h + 0.5, sink: 0 }, 0, 0.1); }   // the rows of ladies, all of them looking out over the strait
    S.street(SF_R1.slice(34), 5.2, (u, v, side) => (u > 58 || u < 70 && v > 88 ? (sfRivers(u, v) < 15 || sea(u, v) < 9 || u < -90 ? null : u > 40 ? mid() : (n++, [LADIES[n % 4], { tint: SF_TINT[(n * 7) % 10], size: 0.9 }])) : null), { sides: [1, -1], gap: [0.1, 1] });
    for (let v = 48; v < 120; v += 13) for (let u = 58; u < 150; u += 13) { const q = mid(), x = u + 2 * r(), y = v + 2 * r(), h = hill(x, y); if (sea(x, y) > 11 && h < 9.5 && (v > 60 || u < 100) && Math.abs(hill(x + 5, y) - hill(x - 5, y)) < 1.4 && Math.abs(hill(x, y + 5) - hill(x, y - 5)) < 1.4) S.put(q[0], x, y, [0, 90, 180, 270][r() * 4 | 0], q[1], 0.3, 0.3); }
    for (let v = 106; v < 124; v += 11) for (let u = -60; u < 74; u += 10) { if (sfRivers(u, v) < 16) continue; const h = hill(u, v); if (Math.abs(hill(u, v + 5) - hill(u, v - 5)) < 2.6) S.put(LADIES[n++ % 4], u + 3 * r(), v + 2 * r(), 0, { tint: SF_TINT[(n * 7) % 10], size: 0.88 }, 0.3, 0.4); }
  },
  trees: [...grove(['tree_redwood'], [[-150, -62, 1.15], [-143, -66], [-132, -58, 1.2], [-126, -62], [-120, -56, 1.1], [-114, -60], [-106, -58, 1.1], [-101, -54], [-156, -56, 0.9], [-96, 14, 1.1], [-102, 18], [-90, 20], [-108, 24, 1.1], [-84, 16, 0.9]], 0.24, 0.33), ...grove(['tree_monterey', 'tree_oak', 'tree_monterey'], [[-84, -50], [-92, -32], [-108, -36], [-78, 2], [-120, -30], [-80, 32], [-100, 46], [-146, -20], [-160, -44], [-170, -10], [-112, 60], [-60, 118], [-30, 140], [20, 142], [50, 160], [78, -30], [82, -42], [90, -50], [80, -16], [88, -34], [98, -11], [104, -12], [120, 80], [140, 76], [124, 62], [138, 64], [128, 84], [120, 70]], 0.7, 1.1)],
  plant: [[2200, (u, v, h, rise, w) => { const s = -sfSea(u, v); if (s < 14 || sfRoads(u, v) < 8 || sfRivers(u, v) < 10 || rise > 0.9) return null; if (far(u, v, 130, 72) < 22) return far(u, v, 130, 72) > 8 && w < 0.5 ? ['tree_oak', 0.5] : null; if (u > 50 && v < 126) return h > 8 && w < 0.10 ? ['tree_shrub', 1] : null; if (v > 100 && v < 130 && u > -64) return w < 0.04 ? 'tree_shrub' : null; const m = noise(u / 30, v / 30, 7); return m > 0.15 && v < 100 ? pick(w, [[0.22, 'tree_shrub'], [0.10, ['tree_oak', 0.7]], [0.05, ['tree_monterey', 0.9]]]) : pick(w, [[0.02, ['tree_oak', 0.7]], [0.03, 'tree_shrub'], [0.05, 'tree_tussock']]); }]],
  fly: [
    { name: 'Under the Golden Gate Bridge', kind: 'under', way: [[-16, -260, 34], [-8, -160, 15], [-3, -80, 11.2], [0, -8, 11], [2, 30, 14], [2, 70, 25], [-2, 112, 38], [-10, 160, 32], [-16, 220, 40]], room: 12 },
    { name: 'Between the towers and round the city to Alcatraz', kind: 'between', way: [[-22, -230, 62], [-8, -110, 54], [0, -8, 50], [4, 48, 50], [42, 123, 42], [102, 148, 48], [162, 125, 48], [197, 62, 41], [197, 8, 42], [176, -52, 31], [140, -120, 28]], room: 12 },
  ],
};

// ======== Los Angeles: a long beach with a pier and its wheel, palm streets, white houses with red roofs, towers, the observatory on its golden hill ========
const LA_SHORE = [[-460, -108], [-310, -98], [-230, -86], [-180, -79], [-120, -75], [-60, -73], [-10, -73], [40, -77], [84, -87], [126, -103], [170, -126], [230, -158], [320, -210], [460, -270]], laSea = ringAt([...xy(curve(LA_SHORE, 6)), [460, 460], [-460, 460]]), LA_FRONT = curve(LA_SHORE, 6);
const laIn = o => beside(LA_FRONT, -o).filter(q => q[0] > -186 && q[0] < 178), LA_BLVD = laIn(27).filter((_, i) => i % 3 === 0), LA_HILL = [-122, 56], laHill = (u, v) => { const d = Math.hypot((u - LA_HILL[0]) / 1.25, v - LA_HILL[1]) + 5 * noise(u / 20, v / 20, 3); return 27 * smooth(56, 17, d) + (d > 14 && d < 60 ? 2.2 * noise(u / 10, v / 10, 5) * smooth(14, 26, d) * smooth(60, 44, d) : 0); };
const LA_FREE = xy(curve([[-193, 28], [-176, 16], [-150, 9], [-110, 6], [-50, 8], [4, 8], [60, 4], [110, -6], [150, -18], [196, -34], [250, -50]], 6)), laBeds = bedsOf('losangeles'), LA_X = [4, 8], laFree = lineAt(LA_FREE), laPeaks = massif(41, [[-66, 226, 104, 1.0, 5, 10, 9], [-22, 246, 92, 1.0, 4, 40, 7], [-112, 230, 88, 1.0, 5, 0, 7], [18, 258, 74, 0.95, 4, 20, 6], [-154, 206, 64, 0.95, 4, 30, 5]], 10), laMesa = ringAt(xy(curve([[118, 142], [150, 128], [186, 130], [214, 146], [196, 168], [150, 172], [122, 162]], 6, true)));
function losangeles(u, v, h) {
  const s = -laSea(u, v); if (s < 0) return coast(s, 3, 9, 10, 30); let z = coast(s, 3.2 + 0.012 * Math.max(0, s - 40), 18, 8); const town = smooth(150, 112, v);
  z += laHill(u, v) + smooth(96, 140, v) * (lump(u, v, -44, 150, 66, 44, 24, 1.2) + lump(u, v, 26, 170, 70, 46, 20, 1.2) + lump(u, v, 90, 176, 60, 40, 14, 1.2)) + smooth(-130, -170, u) * smooth(20, 60, s) * (14 + 9 * fbm(u / 36, v / 36, 6)) * smooth(-24, 20, v);
  const m = laMesa(u, v) + 2 * fold((u + v) / 9, 5); if (m < 30) z += m < -9 ? 27 : m < 0 ? 27 * (0.42 + 0.58 * smooth(0, -9, m)) : 27 * 0.42 * (1 - m / 30) ** 1.6; return laBeds(u, v, Math.max(z, v > 130 ? laPeaks(u, v) : -99, mix(-20, h, 1 - town) * 0.6));
}
const LA_U = [-182, -148, -112, -73, -34, 44, 84, 122, 156], LA_RAMPS = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => road('losangeles', [[4 + 5.5 * a, 8 + 46 * b, 3.8], [4 + 8 * a, 8 + 35 * b, 4.3], [4 + 16 * a, 8 + 23 * b, 5.8], [4 + 27 * a, 8 + 13.5 * b, 7.6], [4 + 40 * a, 8 + 8.4 * b, 8.8], [4 + 46 * a, 8 + 8.2 * b, 9]])), laBack = u => { let v = -99; for (let i = 1; i < LA_BLVD.length; i++) { const [a, b] = [LA_BLVD[i - 1], LA_BLVD[i]]; if (u >= a[0] && u <= b[0]) v = mix(a[1], b[1], (u - a[0]) / (b[0] - a[0])); } return v; };
const LA_STREETS = [...lines('main', LA_BLVD), ...lines('main', [[4, laBack(4) - 3], [4, -20], [4, 40], [6, 80], [8, 112]]), ...lines('minor', ...LA_U.flatMap(u => (u === -34 || u === 44 ? [[[u, laBack(u) - 3], [u, -19]], [[u, 39], [u, 104]]] : [[[u, laBack(u) - 3], [u + (u > 60 ? -4 : 0), -10], [u + (u > 60 ? -6 : 0), u < -60 ? -16 : 104]]]))), ...lines('minor', [[-186, -44], [-148, -42], [-112, -40]], [[-186, -18], [-148, -20], [-73, -19], [4, -19], [84, -26], [124, -40], [164, -58]], [[-37, 38], [4, 39], [80, 36], [120, 30], [156, 22]], [[-37, 71], [6, 72], [80, 70], [154, 62]], [[-37, 101], [8, 101], [78, 101], [154, 96]])];
const laStreets = nearest(LA_STREETS.map(q => q.p)), LA_KNOT = [[62, 21, 'lax_cityhall', 0, 0.95], [24, 56, 'lax_tower_a', 0, 1], [62, 54, 'lax_crown', 0, 1], [98, 50, 'lax_tower_b', 0, 0.95], [24, 86, 'lax_tower_c', 0, 0.9], [62, 86, 'lax_tower_c', 0, 1], [99, 82, 'lax_tower_a', 0, 0.85], [-54, 56, 'lax_tower_d', 0, 0.9], [-16, 54, 'lax_tower_d', 0, 1], [-54, 28, 'city_mod_glass', 0, 0.7], [-15, 86, 'city_mod_glass', 0, 0.75], [102, 18, 'city_mod_deco', 0, 0.75]];
// The freeway runs through the town on legs: pieces of 48 m from LA_UP[0] to LA_UP[1], and on banks beyond.
const LA_UP = [-130, 158], laMid = u => { let i = 1; while (i < LA_FREE.length - 1 && LA_FREE[i][0] < u) i++; const [a, b] = [LA_FREE[i - 1], LA_FREE[i]]; return mix(a[1], b[1], clamp((u - a[0]) / (b[0] - a[0]), 0, 1)); }, LA_BANKS = [road('losangeles', [[-193, 28, 4.4], [-176, 16, 5.4], [-150, 9, 7.8], [LA_UP[0], laMid(LA_UP[0]), 8.9]], null, [LA_UP[0] + 9, laMid(LA_UP[0] + 9), 8.9]), road('losangeles', [[LA_UP[1], laMid(LA_UP[1]), 8.9], [176, laMid(176), 6.8], [196, -34, 4.6], [222, laMid(222), 3.8], [250, -50, 3]], [LA_UP[1] - 9, laMid(LA_UP[1] - 9), 8.9])], LA_LEGS = Array.from({ length: 6 }, (_, i) => { const a = LA_UP[0] + 48 * i, b = a + 48, y = laMid(a), z = laMid(b); return ['keys_bridge', (a + b) / 2, (y + z) / 2, Math.atan2(z - y, 48) / RAD, { h: 3.9, sink: 0, size: [Math.hypot(48, z - y) / 48 + 0.004, 1, 1.3], room: 0 }]; });
const LA_PIER = [-17, -52, -28], laPier = (x, y) => { const c = Math.cos(LA_PIER[2] * RAD), s = Math.sin(LA_PIER[2] * RAD), z = y - 35; return [LA_PIER[0] + x * c - z * s, LA_PIER[1] + x * s + z * c]; };
const LOSANGELES = {
  id: 'losangeles', pic: 'na-los-angeles', name: 'Los Angeles', at: [34.12, -118.222], bearing: 25, rim: [[0, -10, 208], [90, 0, 166], [-40, 170, 180], [120, 110, 140]], fade: 52, wild: 0.1, drain: true, land: losangeles,
  look(u, v, o) {
    const s = -laSea(u, v), h = losangeles(u, v, 0); o.farm = o.wood = o.rock = 0; o.biome = 'meadow'; o.floor = 8; o.snow = 400; if (s < 0) return; if (s < 24) { land(o, [0.93, 0.83, 0.61]); return; }
    if (v > 130 && laPeaks(u, v) > h - 0.5 && h > 16) { o.rock = 1; o.tone = 0.35; o.snow = 74; o.floor = 26; land(o, [0.72, 0.58, 0.36]); return; }
    if (laMesa(u, v) < 24) { paint(o, 'redwall'); land(o, [0.80, 0.58, 0.38]); return; }
    const m = noise(u / 26, v / 26, 4); if (h > 9 || v > 118 || u > 172 || laHill(u, v) > 0.6 && v > 14) { land(o, m > 0.4 ? [0.58, 0.55, 0.31] : [0.82, 0.65, 0.37]); return; } land(o, u > -40 && v > 12 ? [0.70, 0.68, 0.54] : m > 0.1 ? [0.70, 0.68, 0.42] : [0.60, 0.66, 0.38]);
  },
  city: { at: [22, 14], size: 2, style: 'lax', streets: LA_STREETS, houses: false, door: false, areas: [], slots: [], square: [30, 8], monument: ['fountain', 0.8], keep: () => false },
  build({ set, r }) {
    const S = new Rows(set, 59), T = ['#ffffff', '#fff1dc', '#f6e2c8', '#ffe6d6', '#f4f4ee']; let n = 0; for (const q of LA_STREETS) S.road(q.p, q.cls === 'main' ? 8.6 : 5.6); S.road(LA_FREE, 14); for (const p of LA_RAMPS) S.road(p, 7); for (const [u, v, k, t, z] of LA_KNOT) { const c = { lax_cityhall: [27, 18], lax_crown: [19, 19], city_mod_glass: [19, 19], city_mod_deco: [15, 14] }[k] || [14, 13]; S.keep(u, v, c[0] * z, c[1] * z, t); } S.keep(LA_HILL[0], LA_HILL[1], 46, 26, 12);
    const flat = onGrid((u, v) => Math.abs(losangeles(u + 5, v, 0) - losangeles(u - 5, v, 0)) + Math.abs(losangeles(u, v + 5, 0) - losangeles(u, v - 5, 0))); S.ok = (u, v) => -laSea(u, v) > 33 && laHill(u, v) < 7 && laMesa(u, v) > 24 && flat(u, v) < 1.8;
    const tilt = u => { const i = LA_BLVD.findIndex(q => q[0] > u), a = LA_BLVD[Math.max(0, i - 1)], b = LA_BLVD[Math.max(1, i)]; return Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD; }, slant = (u, v) => (tilt(clamp(u, -170, 160)) * smooth(60, 0, v));
    const villa = () => { const k = ['lax_house_a', 'lax_house_b', 'lax_house_d', 'lax_house_c', 'lax_house_b', 'lax_house_a'][n++ % 6]; return [k, { size: 0.56 + 0.06 * r(), tint: T[(n * 3) % 5] }]; };
    const shop = () => { const k = ['sp_low_a', 'nyc_tower_a', 'sp_low_c', 'lax_house_d', 'nyc_brown_a', 'sp_low_b'][n++ % 6]; return [k, { size: k === 'nyc_tower_a' ? 0.42 : 0.72, tint: T[(n * 3) % 5] }]; };
    const mid = () => { const k = ['sp_low_b', 'nyc_tower_a', 'lax_tower_d', 'nyc_brown_c', 'sp_low_a', 'nyc_tower_c', 'nyc_tower_b', 'sp_low_c', 'lax_tower_c'][n++ % 9]; return [k, { size: k.includes('tower') ? 0.5 + 0.2 * r() : 0.9, tint: T[(n * 3) % 5] }]; };
    S.pack([-44, 14, 116, 118], mid, { step: 2, gap: 0.8, deep: 0.8, tries: 3 }).pack([-44, 14, 116, 104], () => [['nyc_tower_c', 'sp_low_c', 'nyc_tower_a', 'lax_tower_d', 'sp_low_a'][n++ % 5], { size: 0.46 + 0.1 * r(), tint: T[n % 5] }], { step: 1.5, gap: 0.5, deep: 0.5, tries: 3 }).pack([-26, -48, 36, -8], shop, { step: 1.5, gap: 0.8, deep: 0.8, turn: slant, tries: 3 }).pack([-188, -92, 176, 120], villa, { step: 1.5, gap: 0.9, deep: 0.9, turn: slant, tries: 3 });
  },
  things: [['lax_pier', ...laPier(0, 0), LA_PIER[2], { h: 'water', sink: 0, room: 0 }], ['ferris', ...laPier(0, 1), LA_PIER[2], { h: 1.9, sink: 0, room: 0 }], ...LA_LEGS, ['lax_observatory', LA_HILL[0], LA_HILL[1], 12, { sink: -0.2 }], ...LA_KNOT.map(([u, v, k, t, z]) => [k, u, v, t, { size: z, sink: 0.3, room: 1 }]),
    ['yacht', -78, -104, 20, { h: 'water', sink: 0 }], ['yacht', 52, -118, -24, { h: 'water', sink: 0 }], ['yacht', 120, -140, 160, { h: 'water', sink: 0 }]],
  paths: [...LA_BANKS.map(p => ({ p, w: 10, kind: 'road' })), ...LA_RAMPS.map(p => ({ p, w: 5, kind: 'road' }))],
  paving: () => [...[[-13, 14.5], [13, 14.5], [-13, -14.5], [13, -14.5]].map(([a, b]) => ({ line: oval(LA_X[0] + a, LA_X[1] + b, 7.2, 7), from: -1.6, to: 1.6, color: '#8f9097', lift: 0.27 }))],
  trees: [...laIn(20.5).filter(q => far(...q, LA_PIER[0], LA_PIER[1]) > 14).filter((_, i) => i % 2 === 0).map(([u, v], i) => ['tree_fan_palm', u, v, 0.72 + 0.16 * hash(i, 4), i * 40]), ...[4].flatMap(u => [-6.5, 6.5].flatMap(d => [-40, -31, 48, 57, 66].map((v, i) => ['tree_fan_palm', u + d, v, 0.72 + 0.1 * hash(i, d), i * 70]))), ...[-148, -73, 84, 122].flatMap(u => [-5, 5].flatMap(d => [-0.2, 0.2, 0.6].map((k, i) => ['tree_fan_palm', u + d + (u > 60 ? -2 : 0), mix(laBack(u), -14, 0.25 + k * 0.8), 0.6 + 0.1 * hash(i, u + d), i * 70]))), ...grove(['tree_oak', 'tree_shrub'], [[-92, -31], [-54, -30], [24, -34], [64, -36], [104, -52], [142, -70], [-166, -32], [-130, -31], [-60, 34], [116, 40], [140, 46], [118, 78], [144, 80]], 0.4, 0.6), ...grove(['tree_oak', 'tree_shrub', 'tree_shrub'], [[-150, 44], [-140, 30], [-128, 26], [-110, 26], [-94, 34], [-84, 46], [-86, 62], [-98, 78], [-124, 82], [-146, 74], [-156, 60], [-104, 22], [-78, 56], [-160, 34]], 0.7, 1.2)],
  plant: [[1500, (u, v, h, rise, w) => { const s = -laSea(u, v); if (s < 24 || rise > 0.9 || laFree(u, v) < 9 || laMesa(u, v) < 8 || h > 60 || far(u, v, LA_HILL[0], LA_HILL[1]) < 27) return null; const m = noise(u / 26, v / 26, 4); if (h > 8 || v > 112 || u < -150) return m > 0.15 ? pick(w, [[0.26, 'tree_shrub'], [0.06, ['tree_oak', 0.6]]]) : pick(w, [[0.05, 'tree_shrub'], [0.05, 'tree_tussock']]); return null; }]],
  fly: [
    { name: 'Along the beach and past the wheel', kind: 'over', way: [[220, -178, 24], [168, -148, 15], [112, -122, 14], [56, -106, 14], [0, -100, 17], [-42, -99, 19], [-90, -96, 17], [-150, -92, 14], [-210, -96, 24]], room: 9 },
    { name: 'Round the observatory', kind: 'round', way: [[-60, -170, 44], [-53, -90, 40], [-52, -20, 42], ...Array.from({ length: 10 }, (_, i) => [-122 + 70 * Math.cos(i * 20 * RAD), 52 + 70 * Math.sin(i * 20 * RAD), i < 6 ? 44 : 36]), [-191, -16, 28], [-172, -80, 28], [-140, -140, 32]], room: 12 },
  ],
};

// ======== Seattle: the needle by the water, a crowd of towers behind the piers, the wheel, ferries, the great white volcano ========
const SE_FRONT = [[-164, -460], [-158, -290], [-134, -226], [-98, -188], [-70, -162], [-52, -140], [-36, -122], [-18, -108], [-3, -94], [13, -77], [31, -67], [53, -61], [74, -64], [94, -61], [111, -57], [138, -53], [172, -54], [215, -64], [280, -84], [460, -120], [460, -460]], seFront = ringAt(xy(curve(SE_FRONT, 6, true)));   // water inside
const SE_CHAN = [[-128, -214, 18], [-150, -166, 16], [-162, -118, 14], [-158, -78, 12.5], [-141, -56, 11], [-118, -44, 10], [-100, -27, 9], [-84, -10, 9.5], [-66, 0, 12], [-46, 6, 15], [-24, 7, 16], [-4, 6, 13]], SE_SOUND = [[-160, -84, 13], [-178, -50, 16], [-182, -10, 19], [-162, 22, 20], [-130, 42, 18], [-102, 54, 13], [-84, 64, 8]];
const seChan = lineAt(curve(SE_CHAN)), seSound = lineAt(curve(SE_SOUND)), seWater = onGrid((u, v) => Math.min(seFront(u, v), seChan(u, v), seSound(u, v))), SE_MT = [38, 178, 138, 110], seCone = cone(SE_MT, { n: 11, seed: 5, flat: 0.1, dent: 5, pow: 1.0, gully: 0.16 }), sePeaks = massif(61, [[-56, 206, 54, 0.8, 5, 10, 6], [-94, 176, 38, 0.7, 4, 40, 4], [118, 136, 48, 0.75, 5, 20, 5], [150, 168, 44, 0.7, 5, 50, 4]], 12), SE_COL = nearest([[[-250, 65], [-236, 78], [-216, 78], [-201, 76], [-186, 85], [-169, 100], [-165, 119], [-170, 133], [-165, 151], [-151, 170], [-138, 190], [-128, 209], [-125, 230]], [[51, 289], [72, 277], [89, 267], [90, 254], [101, 240], [115, 227], [133, 214], [153, 207], [177, 202], [191, 188], [209, 169], [217, 151], [207, 130], [195, 107], [190, 84], [198, 63], [217, 49], [232, 29], [247, 9], [262, -11]]]);
function seattle(u, v, h) {
  const s = seWater(u, v), c = SE_COL(u, v), own = smooth(16, 44, c); if (s < 0) return mix(h, coast(s, 3, 6, 8, 14), own); const quay = smooth(-18, -4, u) * smooth(-30, -44, v) * smooth(200, 180, u);
  const city = smooth(-82, -66, u) * smooth(-108, -84, v) * smooth(64, 44, v), pen = smooth(-86, -100, u) * smooth(-34, -20, v); let z = mix(coast(s, 3.4, 5, 12), quayside(s, 2.6), quay);
  z += smooth(6, 34, s) * (1 - city) * (lump(u, v, -92, -110, 74, 64, 9, 1.2) + lump(u, v, -40, -136, 40, 34, 4, 1.2) + 1.6 * fbm(u / 30, v / 30, 5)) + pen * smooth(3, 22, s) * (6 + 2 * noise(u / 30, v / 30, 6)) + 0.03 * Math.max(0, v + 20) * smooth(4, 30, s) * city;
  z += smooth(40, 84, v) * smooth(8, 40, s) * (11 + lump(u, v, -20, 84, 84, 36, 11, 1.2) + lump(u, v, 110, 82, 70, 34, 10, 1.2) + lump(u, v, -120, 104, 60, 44, 12, 1.2) + 3 * fbm(u / 34, v / 34, 8)); if (v > 40) z = Math.max(z, seCone(u, v), sePeaks(u, v));
  const x = Math.cos(136.6 * RAD), y = Math.sin(136.6 * RAD), a = (u + 100) * x + (v + 27) * y, b = -(u + 100) * y + (v + 27) * x; if (Math.abs(a) > 14 && Math.abs(a) < 46 && Math.abs(b) < 18) z = mix(4.1, z, Math.max(smooth(4, 14, Math.abs(b)), smooth(28, 44, Math.abs(a))));   // level banks for the bridge
  return seBeds(u, v, mix(h, z, own));
}
const SE_S1 = curve([[-68, -92], [-48, -84], [-30, -77], [-12, -69], [8, -58], [27, -51], [46, -47], [66, -47], [86, -47], [106, -44], [126, -40], [146, -38], [168, -38]], 6);
const SE_STREETS = [...lines('main', SE_S1), ...lines('minor', [[-70, -30], [-30, -26], [8, -22], [46, -17], [86, -15], [126, -11], [170, -9]], [[43, 17], [86, 19], [126, 22], [169, 24]], [[43, 50], [86, 52], [129, 54]], [[-66, -94], [-66, -27]], [[-30, -80], [-30, -23]], [[8, -61], [8, -19]], [[46, -50], [46, 53]], [[86, -50], [86, 55]], [[126, -43], [126, 57]], [[166, -41], [166, 27]])];
const SE_R1 = curve([[-66, -52], [-76, -48.5], [-85.5, -40.7]], 5), SE_R2 = curve([[-114.5, -13.3], [-122, -3], [-120, 12], [-104, 25], [-84, 34], [-58, 38], [-20, 38], [14, 40], [44, 50]], 6), SE_R3 = road('seattle', [[-84, 34, 4.2], [-70, 48, 5.6], [-66, 70, 9.4], [-80, 94, 14.6], [-102, 114, 17.6], [-120, 136, 18], [-130, 164, 17]]), seBeds = bedsOf('seattle'), seRoads = nearest([SE_R1, SE_R2, SE_R3, ...SE_STREETS.map(q => q.p)]);
const SE_BIG = [[74, -31, 'sea_dark', 0, 1]];
const SEATTLE = {
  id: 'seattle', pic: 'na-seattle', name: 'Seattle', at: [47.225, -122.559], bearing: 140, rim: [[0, -20, 190], [-60, -40, 162], [36, 150, 152], [96, -84, 134]], fade: 50, wild: 0.06, land: seattle,
  look(u, v, o) {
    const s = seWater(u, v), h = seattle(u, v, 8); o.farm = o.wood = o.rock = 0; o.biome = 'meadow'; o.floor = 14; o.snow = 400; if (s < 0) return; const m = noise(u / 26, v / 26, 8);
    if (v > 40 && h > 20 && Math.max(seCone(u, v), sePeaks(u, v)) > h - 0.6) { o.floor = 16; if (h < 34 + 5 * m) { land(o, [0.24, 0.40, 0.20]); paint(o, 'firwood'); o.biome = 'forest'; return; } o.rock = 1; o.tone = 0.7; o.snow = 46 + 5 * m; land(o, [0.36, 0.46, 0.26]); return; }
    const town = u > -82 && u < 184 && v > -100 && v < 62 && seRoads(u, v) < 34; if (town) { land(o, u > 14 && v < 20 ? [0.62, 0.66, 0.52] : [0.46, 0.64, 0.30]); return; } if (v < -60 && u < -10) { land(o, m > 0.1 ? [0.36, 0.54, 0.24] : [0.58, 0.72, 0.30]); return; } land(o, m > -0.1 ? [0.30, 0.47, 0.22] : [0.46, 0.62, 0.28]); if (h > 10) { o.biome = 'forest'; if (m > -0.1) paint(o, 'firwood', smooth(-0.1, 0.1, m)); }
  },
  city: { at: [48, -14], size: 2, style: 'sea', streets: SE_STREETS, houses: false, door: false, areas: [], slots: [], square: [106, -30], monument: ['fountain', 0.8], keep: () => false },
  things: [['sea_needle', -32, -101, 0, { sink: 0.3 }], ...SE_BIG.map(([u, v, k, t, z]) => [k, u, v, t, { size: z, sink: 0.4, room: 1 }]), ['sea_draw', -100, -27, 136.6, { h: 'water', sink: 0, room: 0 }],
    ['sea_market', 38, -70, 14, { h: 2.4, sink: 0, room: 0 }], ['ferry', 10, -112, -14, { h: 'water', sink: 0 }], ['ferry', 82, -100, -32, { h: 'water', sink: 0 }], ['ferry', -176, -20, 80, { h: 'water', sink: 0, size: 0.8 }], ['pier', -4, -112, -46, { h: 'water', sink: 0, room: 0, size: [1, 1, 0.8] }], ['pier', 13, -93, -40, { h: 'water', sink: 0, room: 0, size: [1, 1, 0.8] }], ['pier', 96, -76, 4, { h: 'water', sink: 0, room: 0, size: [1, 1, 0.7] }], ['pier', 122, -71, 8, { h: 'water', sink: 0, room: 0, size: [1, 1, 0.7] }],
    ...[-6, 6].flatMap(a => [-6, 6].map(b => ['quay_deck', 66 + a, -76 + b, 0, { h: 'water', sink: 0, room: 0 }])), ['ferris', 66, -76, 12, { h: 0.4, sink: 0, room: 0 }],
    ...[[-128, -50, 30], [-138, -58, 24], [-90, -14, 46], [-72, 4, 20], [-36, 14, 10], [108, -78, 90], [134, -76, 80], [150, -92, 20], [-12, 0, 160]].map(([u, v, t], i) => ['yacht', u, v, t, { h: 'water', sink: 0, size: 0.7 + 0.1 * (i % 3), room: 0 }]),
    ...[[-34, -8.6, 0], [-22, -9.4, 0], [-10, -8.4, 6], [-46, -8.2, -8]].map(([u, v, t], i) => ['houseboat_' + 'ab'[i % 2], u, v + 2.6, t + 180, { h: 'water', sink: 0, room: 0, tint: ['#e88a6a', '#8fc0d8', '#f0d080', '#a8cf98'][i] }])],
  paths: [{ p: SE_R1, w: 7, kind: 'road' }, { p: SE_R2, w: 7, kind: 'road' }, { p: SE_R3, w: 7, kind: 'road' }],
  build({ set, r }) {   // homes on the far side of the channel and on the slope behind the lake
    const S = new Rows(set, 41), T = ['#ffffff', '#f3dcc8', '#e8eef0', '#f6cdb8', '#dfe8da']; let n = 0; S.road(SE_R1, 8).road(SE_R2, 8).road(SE_R3, 8); for (const q of SE_STREETS) S.road(q.p, q.cls === 'main' ? 8.6 : 5.6); S.keep(74, -31, 18, 19); S.keep(-32, -101, 40, 40); S.keep(106, -30, 26, 24);
    S.ok = (u, v) => seWater(u, v) > 6 && seCone(u, v) < 12; const home = () => [['home_h', 'tor_house_a', 'home_b', 'home_l', 'home_f', 'tor_house_b', 'home_c'][n++ % 7], { size: 0.72, tint: T[(n * 3) % 5] }], low = () => { const k = ['sp_low_c', 'sp_low_b', 'nyc_tower_c', 'sp_low_a', 'nyc_tower_a', 'nyc_brown_a', 'sp_low_c', 'sea_tower_c', 'sp_low_b', 'nyc_tower_b', 'sp_low_a'][n++ % 11]; return [k, { size: k.includes('tower') ? 0.54 + 0.14 * r() : k[0] === 's' ? 0.92 : 0.76, tint: T[(n * 3) % 5] }]; };
    const HIGH = ['nyc_tower_c', 'sea_tower_b', 'chi_tower_b', 'sea_tower_c', 'nyc_tower_a', 'chi_tower_c', 'nyc_tower_e', 'sea_tower_a', 'nyc_tower_b', 'chi_tower_d', 'nyc_tower_d', 'van_tower_c'], high = () => { const k = HIGH[n++ % 12]; return [k, { size: [(k === 'nyc_tower_e' || k === 'nyc_tower_d' ? 0.76 : 0.8) + 0.05 * r(), 0.72 + 0.44 * r(), 0.8] }]; };
    const yard = S.put; S.put = function (k, u, v, t, o, g, d) { return Array.isArray(o.size) ? this.free(this.box(u, v, SIZE[k][0] * o.size[0] + 2 * g, SIZE[k][1] * o.size[2] + 2 * d, t)) && (!this.ok || this.ok(u, v)) ? (this.keep(u, v, SIZE[k][0] * o.size[0], SIZE[k][1] * o.size[2], t), this.set(k, u, v, t, o), true) : false : yard.call(this, k, u, v, t, o, g, d); };
    S.pack([12, -58, 126, 17], high, { step: 1.5, gap: 0.6, deep: 0.5, turn: 4, tries: 3 });   // the crowd of towers
    S.pack([-64, -96, 11, -20], (u, v) => (v < -78 && u > -46 ? null : low()), { step: 1.5, gap: 0.6, deep: 0.6, turn: u => (u < -8 ? 22 : 12), tries: 3 }).pack([128, -42, 168, 25], low, { step: 1.5, gap: 0.7, deep: 0.8, turn: 4 }).pack([46, 20, 128, 51], home, { gap: 0.8, deep: 1.6, turn: 3 });   // and the low town round it
    S.street(SE_R2, 5, home, { sides: [1, -1], gap: [1.2, 5] }).street(SE_R3.slice(0, 9), 5, home, { sides: [1, -1], gap: [2, 7] }); for (let v = 58; v < 100; v += 11) for (let u = -54; u < 160; u += 11) { const x = u + 5 * r(), y = v + 5 * r(); if (r() < 0.7 && seCone(x, y) < 12 && Math.abs(seattle(x + 5, y, 8) - seattle(x - 5, y, 8)) + Math.abs(seattle(x, y + 5, 8) - seattle(x, y - 5, 8)) < 3) S.put(home()[0], x, y, 20 * r() - 10, { size: 0.82, tint: T[n % 5] }, 1, 1); }
  },
  paving: () => { const L = xy(curve(SE_FRONT, 6, true)).filter(q => q[0] > -12 && q[0] < 196 && q[1] > -110 && q[1] < -40).sort((a, b) => a[0] - b[0]); return [{ line: L, wall: [-3, 2.75], at: 0, wide: 1, color: '#8d8a84', cap: '#cfc8ba' }, { line: L, from: 1, to: 6.5, color: '#c9bfae', lift: 0.2 }]; },
  trees: [...grove(['tree_fir'], [[-74, -118, 1.2], [-82, -122, 1.3], [-90, -116, 1.2], [-98, -120, 1.3], [-86, -108, 1.1], [-108, -112, 1.2], [-70, -108], [-66, -128, 1.1], [-58, -124], [-104, -100, 1.2], [-112, -92, 1.1], [-96, -92], [-78, -132, 1.2], [-92, -134, 1.3], [-118, -104, 1.2], [-122, -84, 1.1], [-116, -74], [-106, -70], [-60, -112, 0.9], [-54, -116, 0.8]], 0.9, 1.2), ...grove(['tree_oak', 'tree_maple', 'tree_oak'], [[-18, -96], [-16, -88], [-24, -86], [-44, -92], [-46, -104], [-42, -114], [-20, -100], [-10, -84], [-50, -98], [2, -76], [-6, -78]], 0.5, 0.75)],
  plant: [[3200, (u, v, h, rise, w) => { const s = seWater(u, v); if (s < 8 || seRoads(u, v) < 9 || rise > 1.1 || h > 36 || SE_COL(u, v) < 22) return null; const m = noise(u / 26, v / 26, 8); if (u > -82 && u < 184 && v > -100 && v < 60 && seRoads(u, v) < 30) return null;
    if (v < -40 && u < -20) return far(u, v, -32, -101) < 26 ? null : m > 0.05 ? pick(w, [[0.6, ['tree_fir', 1.1]], [0.16, 'tree_pine']]) : pick(w, [[0.03, ['tree_fir', 0.9]], [0.04, 'tree_shrub']]); return m > -0.1 || h > 24 ? pick(w, [[0.44, ['tree_fir', 0.85]], [0.10, 'tree_pine']]) : pick(w, [[0.10, ['tree_fir', 0.8]], [0.06, ['tree_oak', 0.6]]]); }]],
  fly: [
    { name: 'Once round the needle, then over the ferries', kind: 'round', way: [[34, -260, 60], [40, -180, 56], ...Array.from({ length: 14 }, (_, i) => [-32 + 72 * Math.cos(i * 20 * RAD), -101 + 72 * Math.sin(i * 20 * RAD), 58 - i]), [-20, -172, 42], [14, -163, 37], [76, -136, 27], [126, -118, 22], [186, -110, 30]], room: 12 },
    { name: 'Up the channel and round the snow of the volcano', kind: 'round', way: [[-104, -260, 36], [-140, -190, 24], [-162, -118, 20], [-150, -62, 22], [-114, -14, 32], [-83, 39, 38], [-70, 85, 50], [-62, 138, 57], [-43, 206, 34], [4, 245, 33], [78, 244, 34], [131, 202, 36], [167, 142, 55]], room: 12 },
  ],
};

// ======== Vancouver: glass towers round a cove, white sails on their pier, the dark park with its totem poles, a green bridge, steep snowy peaks ========
const VA_LAND = [[-460, -280], [-250, -236], [-150, -204], [-84, -176], [-40, -164], [4, -158], [28, -146], [35, -128], [28, -112], [12, -108], [-8, -110], [-20, -112], [-24, -102], [-30, -91], [-42, -89], [-52, -95], [-62, -104], [-74, -102], [-78, -91], [-70, -83], [-55, -80], [-42, -79], [-31, -72], [-24, -60], [-8, -59], [8, -64], [20, -66], [28, -59], [23, -48], [8, -42], [-6, -38], [-12, -25], [-22, -15], [-44, -9], [-66, -12], [-82, -21], [-100, -27], [-120, -31], [-140, -35], [-152, -26], [-148, -12], [-162, 0], [-192, 4], [-260, 4], [-460, 4]], VA_BACK = [[460, -230], [260, -190], [190, -156], [150, -122], [118, -96], [99, -82], [93, -66], [96, -48], [89, -35], [79, -26], [70, -10], [50, 6], [20, 15], [-10, 17], [-50, 19], [-90, 17], [-120, 21], [-150, 29], [-190, 38], [-260, 44], [-460, 50], [-460, 460], [460, 460]];
const vaCity = ringAt(xy(curve(VA_LAND, 5, true))), vaBack = ringAt(xy(curve(VA_BACK, 5, true))), vaLand = onGrid((u, v) => Math.max(-vaCity(u, v), -vaBack(u, v))), VB = { u: 38, v: -28, t: 5, k: 0.55 }, vbOn = x => [VB.u + x * Math.cos(VB.t * RAD), VB.v + x * Math.sin(VB.t * RAD)], VB_L = vbOn(-60.5), VB_R = vbOn(60.5), VA_DECK = 20.4;
const VA_FRASER = [[106, 252, 12, 5.2], [116, 222, 12, 4.9], [132, 190, 12, 4.6], [152, 158, 12, 4.2], [172, 122, 12.5, 3.6], [184, 84, 13, 3], [186, 46, 13, 2.3], [178, 8, 13.5, 1.6], [168, -28, 14, 0.9], [160, -62, 14.5, 0.1], [152, -90, 15, -1], [144, -112, 16, -1.6], [137, -130, 18, -1.6]], vaFraser = lineAt(xy(curve(VA_FRASER)));
const vaPeaks = massif(53, [[-18, 104, 113, 1.5, 5, 24, 9], [-112, 124, 106, 1.4, 5, 8, 8], [-170, 104, 84, 1.3, 4, 30, 6], [-64, 150, 92, 1.35, 5, 0, 5], [62, 74, 74, 1.5, 5, 44, 6], [36, 156, 92, 1.35, 5, 15, 7], [104, 128, 66, 1.25, 5, 10, 5], [-200, 150, 78, 1.1, 5, 0, 5], [-20, 192, 80, 1.1, 5, 40, 5]], 10);
function vancouver(u, v, h) {
  const a = -vaCity(u, v), b = -vaBack(u, v), s = vaLand(u, v), w = vaFraser(u, v) - 13; if (s < 0) return coast(s, 3, 5, 8, 12); let z = coast(s, 3.2, 3.5, 7); if (u > 80 && v < -44 && v > -100) z = mix(z, quayside(s, 2.6), smooth(-44, -52, v) * smooth(-100, -92, v));
  if (a > b) { const quay = Math.max(smooth(-100, -84, u) * smooth(-30, -40, u) * smooth(-66, -76, v) * smooth(-101, -96, v), smooth(-22, -14, u) * smooth(-98, -103, v) * smooth(-134, -126, v)); z = mix(z, quayside(s, 2.6), quay); const d = Math.max(0, far(u, v, ...VB_L) - 5); z = Math.max(z, Math.min(VA_DECK - 0.3 - 0.2 * d + 1.2 * noise(u / 14, v / 14, 5) * smooth(4, 14, d), 0.2 + 1.05 * s)); z += smooth(-128, -170, u) * smooth(6, 40, s) * (8 + 5 * fbm(u / 30, v / 30, 4)); }
  else { const d = Math.max(0, far(u, v, VB_R[0] + 8, VB_R[1]) - 9), k = smooth(4, 40, w); z = Math.max(z, Math.min(VA_DECK - 0.3 - 0.3 * d, 0.2 + 1.05 * s)); z += k * smooth(4, 40, s) * smooth(-60, 10, v) * (lump(u, v, 134, 26, 60, 50, 14, 1.2) + 7 * smooth(20, 70, v) + 2.6 * fbm(u / 30, v / 30, 7)); if (v > 4) z = Math.max(z, Math.min(vaPeaks(u, v), 1.2 + 1.6 * s)); if (w < 30) z = Math.min(z, 5 + 1.1 * Math.max(0, w)); }
  return vaBeds(u, v, z);
}
const VA_STREETS = [...lines('main', [[-152, -76], [-114, -75], [-82, -72], [-62, -70], [-45, -68]], [[-152, -112], [-114, -114], [-82, -116], [-58, -122], [-28, -126], [2, -126], [24, -130]]), ...lines('minor', [[-152, -49], [-114, -48], [-80, -46], [-45, -42]], [[-148, -115], [-148, -46]], [[-114, -117], [-114, -45]], [[-82, -119], [-88, -98], [-82, -72], [-80, -43]], [[-48, -71], [-48, -39.5]], [[-148, -146], [-114, -150], [-82, -148], [-28, -146]], [[-148, -149], [-148, -112]], [[-114, -153], [-114, -112]], [[-82, -151], [-82, -113]], [[-28, -149], [-28, -123]])];
const VA_R1 = road('vancouver', [[-80, -45, 3.4], [-72, -35, 5.2], [-58, -27, 9], [-42, -26, 13.8], [-31, -30, 17.6], [...VB_L, 20.2]]), VA_R2 = road('vancouver', [[...VB_R, 20.2], [108, -21, 18.8], [121, -27, 15.4], [126, -42, 11], [127, -58, 7.2], [128, -74, 4], [122, -88, 3.2]]), VA_R3 = road('vancouver', [[108, -21, 18.8], [122, -12, 15.2], [142, -6, 10.4], [164, -4, 6.4], [192, -2, 6.2], [222, 6, 5]]), vaBeds = bedsOf('vancouver'), vaRoads = nearest([VA_R1, VA_R2, VA_R3, ...VA_STREETS.map(q => q.p)]);
const VANCOUVER = {
  id: 'vancouver', pic: 'na-vancouver', name: 'Vancouver', at: [49.091, -123.953], bearing: 15, rim: [[0, -16, 198], [-54, 50, 172], [50, 70, 172]], fade: 50, wild: 0.06, drain: true, land: vancouver,
  rivers: [{ n: 'the Fraser River', p: VA_FRASER }],
  look(u, v, o) {
    const s = vaLand(u, v), h = vancouver(u, v, 0), m = noise(u / 24, v / 24, 8); o.farm = o.wood = o.rock = 0; o.biome = 'meadow'; o.floor = 14; o.snow = 400; if (s < 0) return;
    if (v > 10 && vaPeaks(u, v) > h - 0.5 && h > 12) { o.floor = 16; if (h < 34 + 7 * m) { land(o, [0.13, 0.29, 0.15]); paint(o, 'firwood'); o.wood = 0.8; o.biome = 'forest'; return; } o.rock = 1; o.tone = 0.36; o.snow = 66 + 7 * m; land(o, [0.40, 0.50, 0.26]); return; }
    if (u > -46 && u < 36 && v > -70 && v < -4) { land(o, [0.26, 0.42, 0.20]); return; } if (u < -40 && v < -30 || u < 40 && v < -100) { land(o, vaRoads(u, v) < 30 && u > -124 ? [0.52, 0.64, 0.38] : [0.44, 0.61, 0.28]); return; } land(o, u > 88 && u < 128 && v < -44 ? [0.66, 0.65, 0.58] : m > 0 ? [0.38, 0.56, 0.24] : [0.56, 0.70, 0.30]);
  },
  city: { at: [-92, -92], size: 2, style: 'van', streets: VA_STREETS, houses: false, door: false, areas: [], slots: [], square: [-98, -61], monument: ['fountain', 0.8], keep: () => false },
  things: [['van_ball', -38, -105, 0, { sink: 0.2, size: 0.95 }], ['van_sails', -6, -75, -11, { h: 'water', sink: 0, room: 0 }], ['van_bridge', VB.u, VB.v, VB.t, { h: 'water', sink: -4, size: [VB.k, 1, 1], room: 0 }],
    ['totem_a', 13, -56, 10, { sink: 0.3 }], ['totem_b', 6, -55, -8, { sink: 0.3 }], ['totem_c', 18.5, -58, 20, { sink: 0.3 }], ['totem_c', 1, -53.5, 0, { sink: 0.3 }], ...[[-6, -122, 0], [12, -122, 0], [2, -138, 0]].map(([u, v, t], i) => ['containers', u, v - 12 * (i < 2 ? 1 : 0.4), t, { sink: 0.2, size: 0.9 }]), ['crane_red', 4, -113, 180, { sink: 0.2, size: 0.9 }], ['crane_red', 21, -113.5, 180, { sink: 0.2, size: 0.9 }], ['ship', 14, -99, 2, { h: 'water', sink: 0, size: 0.7 }],
    ['crane_red', 98.5, -72, 100, { sink: 0.2, size: 0.9 }], ['crane_red', 100, -56, 86, { sink: 0.2, size: 0.9 }], ['containers', 114, -76, 84, { sink: 0.2, size: 0.9 }], ['containers', 113, -58, 90, { sink: 0.2, size: 0.9 }], ['containers', 122, -92, 60, { sink: 0.2, size: 0.8 }], ['ship_container', 82, -74, 98, { h: 'water', sink: 0, size: 0.62 }],
    ...[[-14, -94, 4], [-15, -88, 4], [66, -47, 20], [80, -45, 10], [74, -40, 14]].map(([u, v, t]) => ['log_boom', u, v, t, { h: 'water', sink: 0, size: 0.72, room: 0 }]), ...[[58, -88, 30], [44, -112, -20], [72, -104, 60], [24, -88, 10], [-46, 2, 40], [-96, -4, 20], [-66, -91, 10], [-62, -96, 14]].map(([u, v, t], i) => [i < 6 ? 'ship_schooner' : 'yacht', u, v, t, { h: 'water', sink: 0, size: i < 6 ? 0.5 : 0.7, room: 0 }])],
  paths: [{ p: VA_R1, w: 7, kind: 'road' }, { p: VA_R2, w: 7, kind: 'road' }, { p: VA_R3, w: 7, kind: 'road', bridge: { kind: 'stone', rise: 1.4 } }],
  build({ set, r }) {   // homes on the north shore
    const S = new Rows(set, 47), T = ['#ffffff', '#eef4f4', '#f3e4d6', '#e4ecea', '#f6d8c8']; let n = 0; S.road(VA_R1, 8).road(VA_R2, 8).road(VA_R3, 8); for (const q of VA_STREETS) S.road(q.p, q.cls === 'main' ? 8.6 : 5.6); S.keep(-38, -105, 28, 30); S.keep(-98, -61, 22, 18); S.keep(6, -128, 58, 44); S.keep(106, -72, 26, 62); S.ok = (u, v) => vaLand(u, v) > 5.5 && far(u, v, ...VB_L) > 30 && v < -30 && u < 24;
    const GLASS = ['van_tower_a', 'van_tower_c', 'van_tower_d', 'nyc_tower_c', 'van_tower_b', 'chi_tower_c', 'van_tower_d', 'van_tower_c'], low = () => { const k = ['sp_low_a', 'nyc_brown_a', 'sp_low_b', 'bos_row_b', 'sp_low_c', 'nyc_tower_a', 'nyc_brown_b', 'van_tower_d'][n++ % 8]; return [k, { size: k[0] === 'n' && k[4] === 't' ? 0.52 : k[0] === 'v' ? 0.6 : 0.76, tint: T[(n * 3) % 5] }]; };
    const tower = (u, v) => (hash(Math.round(u / 9), Math.round(v / 9)) < 0.5 ? [GLASS[n++ % 8], { size: 0.62 + 0.2 * r() }] : low());
    S.pack([-116, -110, -42, -38], tower, { step: 1.5, gap: 0.7, deep: 0.6, tries: 3 }).pack([-108, -152, -44, -118], tower, { step: 1.5, gap: 0.7, deep: 0.6, tries: 3 }).pack([-164, -156, -42, -36], low, { step: 1.5, gap: 0.6, deep: 0.8, tries: 3 });   // glass towers among low houses
    S.ok = (u, v) => vaLand(u, v) > 14 && vaFraser(u, v) > 22 && far(u, v, ...VB_R) > 22; const home = () => [['home_a', 'sp_low_b', 'home_f', 'flats_a', 'home_e', 'shop_d'][n++ % 6], { size: 0.88, tint: T[(n * 3) % 5] }];
    S.street(VA_R2, 5, home, { sides: [1, -1], gap: [1, 4] }).street(VA_R3, 5, home, { sides: [1, -1], gap: [2, 6] }); for (let v = -110; v < -20; v += 14) for (let u = 124; u < 156; u += 13) { const x = u + 4 * r(), y = v + 4 * r(); if (r() < 0.8) S.put(home()[0], x, y, 90 * (r() * 4 | 0), { size: 0.84, tint: T[n % 5] }, 1, 1); }
  },
  paving: () => { const L = xy(curve(VA_LAND, 5, true)), i = L.findIndex(q => q[0] < -76 && q[1] > -96 && q[1] < -86 && q[0] > -82), Q = L.slice(i, i + 22).filter(q => q[0] < -30); return [{ line: Q, wall: [-3, 2.75], at: 0, wide: 1, color: '#8d8a84', cap: '#cfc8ba' }]; },
  trees: [...grove(['tree_oak', 'tree_maple'], [[-52, -108], [-54, -114], [-22, -116], [-16, -114], [-46, -116], [-60, -112], [-56, -75], [-40, -73], [-70, -78]], 0.5, 0.7), ...Array.from({ length: 13 * 17 }, (_, i) => [-46 + (i % 17) * 5.1 + 3 * hash(i, 1), -70 + Math.floor(i / 17) * 5.2 + 3 * hash(i, 2)]).filter(([u, v]) => vaLand(u, v) > 5 && vaRoads(u, v) > 6 && far(u, v, 9, -56) > 13 && far(u, v, ...VB_L) > 7).map(([u, v], i) => [i % 9 ? 'tree_fir' : 'tree_redwood', u, v, i % 9 ? 0.78 + 0.35 * hash(i, 3) : 0.26, i * 77])],   // the dark park
  plant: [[4200, (u, v, h, rise, w) => { const s = vaLand(u, v); if (s < 5 || vaRoads(u, v) < 7 || vaFraser(u, v) < 20 || rise > 1.6 || h > 46) return null; if (u > -48 && u < 34 && v > -70 && v < -4) return null;
    if (u < 40 && v < -28) return u < -150 ? pick(w, [[0.25, ['tree_fir', 0.9]]]) : null; const m = noise(u / 24, v / 24, 8); if (v < -10 && u > 90) return m > 0.3 && w < 0.12 ? ['tree_oak', 0.7] : null; return u > 84 && v < 70 ? pick(w, [[0.10, ['tree_oak', 0.9]], [0.08, ['tree_maple', 0.7]], [0.12, ['tree_fir', 0.9]]]) : pick(w, [[v > 24 ? 0.7 : 0.42, ['tree_fir', 1]], [0.08, 'tree_pine']]); }]],
  fly: [
    { name: 'Under the green bridge into the fjord', kind: 'under', way: [[142, -234, 37], [92, -148, 28], [64, -76, 13], [38, -28, 9.4], [2, 0, 11.4], [-42, 8, 15], [-86, 0, 23], [-130, -3, 26], [-174, 11, 33], [-226, 21, 48]], room: 11 },
    { name: 'Between the white peaks', kind: 'between', way: [[-6, -240, 40], [-24, -150, 50], [-50, -59, 62], [-60, 0, 84], [-79, 71, 105], [-71, 138, 80], [-51, 194, 100], [-30, 240, 96]], room: 12 },
  ],
};

// Sowings stay well inside their own rim, or they would stand on a neighbour's ground.
const within = p => ({ ...p, plant: p.plant?.map(([n, f]) => [n, (u, v, ...q) => { let k = -1; for (const [a, b, r] of p.rim) k = Math.max(k, r - far(u, v, a, b)); return k > 0.45 * (p.fade ?? 70) ? f(u, v, ...q) : null; }]) });
export default [HIGHWAY, BIXBY, SANFRAN, YOSEMITE, FRUIT, LOSANGELES, CRATER, REDWOODS, SEATTLE, VANCOUVER].map(within);
