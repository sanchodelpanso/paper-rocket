// Western Europe: London, Edinburgh, Paris, the red bridge over the Forth, a farm in Ireland, the Highlands, the Cliffs of Moher, Étretat, Stonehenge, the Giant's Causeway, the Mont-Saint-Michel.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { turnLoop } from './citiesb.js';
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, smooth } from './shape.js';

const SEA = -1.6, D = Math.PI / 180, { min, max, hypot } = Math;
// ---- Tools
// The ground along a shore: d is metres to the waterline, positive on land. A beach of `beach` metres, then up to `flat` over `rise` metres. Under water a gentle strip, then steep and deep.
const coast = (d, flat, beach = 9, rise = 10, strip = 8) => (d < 0 ? SEA - 0.15 - min(9, min(-d, strip) * 0.08 + max(0, -d - strip) * 0.5) : d < beach ? SEA + 0.05 + d / beach * 1.5 : mix(SEA + 1.55, flat, smooth(beach, beach + rise, d)));
const quay = (d, flat) => (d < -1 ? SEA - 2.2 - min(8, -d * 0.5) : mix(SEA - 2.2, flat, smooth(-1, 0.8, d)));   // a wall right at the water
const lakeside = (d, level, flat, beach = 8, rise = 10) => (d < beach ? level + 0.2 + max(0, d) / beach * 1.2 : mix(level + 1.4, flat, smooth(beach, beach + rise, d)));   // the same at a lake (its bed is dug for us)
const face = (fu, fv) => Math.atan2(fu, -fv) / D;   // the turn for a model whose front should look along (fu, fv)
const beside = (L, o) => L.map((q, i) => { const a = L[max(0, i - 1)], b = L[min(L.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y); return [q[0] + y / l * o, q[1] - x / l * o]; });   // the same line `o` metres to its right
const at = (P, x, y = 0) => { const [u, v, t] = P, c = Math.cos(t * D), s = Math.sin(t * D); return [u + x * c - y * s, v + x * s + y * c]; };   // x metres along and y metres to the left of something that stands at [u, v] and is turned by t
const shelf = P => { const f = lineAt(P.map(q => [q[0], q[1]])), g = (u, v, h, half = 4.5, soft = 6) => { const d = f(u, v); g.d = d; return d > half + soft ? h : mix(P[f.i][2] + (P[f.i + 1][2] - P[f.i][2]) * f.k, h, smooth(half, half + soft, d)); }; g.d = 0; return g; };   // a road on ground of its own [[u, v, height]…]
const course = p => { const P = curve(p), f = lineAt(P.map(q => [q[0], q[1]])), o = { d: 0, y: 0, t: 0, w: 0 }; return (u, v) => { o.d = f(u, v); const a = P[f.i], b = P[f.i + 1]; o.y = a[3] + (b[3] - a[3]) * f.k; o.w = (a[2] + (b[2] - a[2]) * f.k) / 2; o.t = f.t; return o; }; };   // a river's middle: metres to it, its level, half its width, how far along
const dome = (u, v, a, b, r, H, p = 1.5) => { const e = hypot(u - a, v - b) / r; return e > 1 ? 0 : H * (1 - e * e) ** p; };
// Houses side by side; the line is where their fronts stand, and they look to its right. kinds: [[name, width, depth]…]; skip: [[from u, to u]…]
function row(set, P, kinds, { gap = 0.1, r, sizes = [0.98, 1.02], skip = [], sink = 0.3, tints = [undefined] } = {}) {
  let last = '', t = 0; const f = [0]; for (let i = 1; i < P.length; i++) f.push(f[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const on = m => { let i = 1; while (i < P.length - 1 && f[i] < m) i++; const a = P[i - 1], b = P[i], l = f[i] - f[i - 1], k = (m - f[i - 1]) / l; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  for (;;) { let k = Math.floor(r() * kinds.length); if (kinds[k][0] === last) k = (k + 1) % kinds.length; const [kind, w, d] = kinds[k], s = sizes[0] + (sizes[1] - sizes[0]) * r(); if (t + w * s > f[f.length - 1]) return; const [a, b, x, y] = on(t + w * s / 2), u = a - y * d * s / 2, v = b + x * d * s / 2; t += w * s + gap; last = kind; if (!skip.some(q => u > q[0] && u < q[1])) set(kind, u, v, face(y, -x), { size: s, sink, room: 0.5, tint: tints[Math.floor(r() * tints.length)] }); }
}
const lines = (cls, ...L) => L.map(p => ({ p, cls })), door = p => ({ p, cls: 'major', open: true });   // door: the street a highway comes in by
const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], oval = (u, v, a, b, n = 22, t = 0) => Array.from({ length: n }, (_, i) => { const x = a * Math.cos(i / n * 2 * Math.PI), y = b * Math.sin(i / n * 2 * Math.PI), c = Math.cos(t * D), s = Math.sin(t * D); return [u + x * c - y * s, v + x * s + y * c]; });
const quad = (u, v, [a, b, w, d, turn = 0]) => { const c = Math.cos(turn * D), s = Math.sin(turn * D), x = u - a, y = v - b; return max(Math.abs(x * c + y * s) - w / 2, Math.abs(-x * s + y * c) - d / 2); };   // metres to a field: middle, width, depth, turned
const pick = (w, list) => { for (const [p, k] of list) { if (w < p) return k; w -= p; } return null; };   // w 0 … 1: which plant, by its share
const spot = (kinds, pts, lo = 0.8, hi = 1.15) => pts.map(([u, v, s], i) => [kinds[i % kinds.length], u, v, s || lo + (hi - lo) * ((i * 0.618 + 0.3) % 1), (i * 137) % 360]);   // single trees at these spots
const treesAlong = (kinds, P, gap, lo = 0.8, hi = 1.1) => spot(kinds, along(P, gap), lo, hi).map((q, i) => (q[3] = lo + (hi - lo) * ((i * 0.618 + 0.3) % 1), q));
const alongLine = (kind, P, gap, o, add = 0) => along(P, gap).map(([u, v, t]) => [kind, u, v, t + add, o]), fences = (...L) => L.flatMap(P => alongLine('fence', P, 5.05, { sink: 0.1, room: 0 }));
const outward = (kind, L, o) => L.map(([u, v, fu, fv, s = 1, off = 0]) => { const l = hypot(fu, fv); return [kind, u + fu / l * off, v + fv / l * off, face(fu, fv), { ...o, size: s }]; });   // models that look along (fu, fv), `off` metres that way: piers off a quay
const LEAFY = [[0.62, 'tree_oak'], [0.24, 'tree_birch'], [0.14, 'tree_poplar']];
const sow = (w, share, list = LEAFY, size = 1) => { if (w >= share) return null; const k = pick(w / share, list); return k && [k, size]; };   // a wood, `share` of the tries take
const green = (o, col = [0.47, 0.64, 0.28]) => { o.rock = 0; o.farm = 0; o.wood = 0.15; o.biome = 'forest'; o.col = col; o.c = 0.9; o.wild = 0; };
const paint = (o, style, s = 1) => { o.style = style; o.s = s; }, land = (o, col, c = 0.95) => { o.col = col; o.c = c; o.wood = 0; };
const hills = (L, seed) => (u, v) => { let q = 0; for (const [a, b, r, H, k = 1] of L) { const x = u - a, y = (v - b) * k, e = hypot(x, y) / r; if (e < 1) q = max(q, H * (1 - e * e) ** 1.4 * (1 + 0.16 * noise(u / 22, v / 22, seed))) + 0.18 * min(q, H * (1 - e * e) ** 1.4); } return q; };   // round wooded hills [u, v, radius, height, squeeze]
const BRICK = ['#ffffff', '#ffeedd', '#efe2d6', '#ffffff', '#ffdcc4'];
const rocky = (d, flat, wide = 7) => (d < 0 ? SEA - 0.2 - min(9, -d * 0.55) : mix(SEA + 0.1, flat, smooth(0, wide, d)));   // a cliff right out of the sea
const face0 = P => { const [u, v, t] = P; return [u, v, face(...t)]; };   // [u, v, [fu, fv]] → [u, v, turn]
const ringOf = (u, v, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * D; return [u + r * Math.cos(a), v + r * Math.sin(a)]; });
const longer = (P, e = 4) => { const a = P[0], b = P[1], y = P[P.length - 2], z = P[P.length - 1], f = (p, q) => { const l = hypot(p[0] - q[0], p[1] - q[1]); return [p[0] + (p[0] - q[0]) / l * e, p[1] + (p[1] - q[1]) / l * e]; }; return [f(a, b), ...P.slice(1, -1), f(z, y)]; }, cross = (cls, ...L) => lines(cls, ...L.map(p => longer(p)));   // streets 4 m longer at both ends, so that they cross the ones they end at
const quadRing = (u, v, w, d, t = 0) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(q => at([u, v, t], ...q));

// Whole blocks as models. A quarter is a net of streets: { at, turn, cols: [[from, to]…], rows: [[from, to]…] } (metres along and away); between the cells run its streets. Every cell gets the block that fits it, and where the shore or a square cuts into a cell, shorter rows of houses stand along its edges.
const blocksOf = (kinds, thin) => { const put = [], free = (keep, w, d, P) => { const n = Math.ceil(w / 5), m = Math.ceil(d / 5); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const [u, v] = at(P, (i / n - 0.5) * w, (j / m - 0.5) * d); if (!keep(u, v) || put.some(q => quad(u, v, q) < 0.2)) return false; } return !put.some(q => [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, 0]].some(([a, b]) => { const [u, v] = at([q[0], q[1], q[4]], a * q[2], b * q[3]); return quad(u, v, [P[0], P[1], w, d, P[2]]) < 0.2; })); };
  const add = (set, keep, k, w, d, P, o) => { if (!free(keep, w, d, P)) return false; put.push([P[0], P[1], w, d, P[2]]); set(k, P[0], P[1], P[2], { room: 0, sink: 0.35, ...(typeof o === 'function' ? o(P[0], P[1]) : o) }); return true; };
  const cell = (set, keep, F, [a0, a1], [b0, b1], o) => { const W = a1 - a0, H = b1 - b0, m = (a0 + a1) / 2, n = (b0 + b1) / 2; for (const [k, w, d] of kinds) for (const [ww, dd, t] of [[w, d, 0], [d, w, 90]]) if (ww <= W + 0.6 && dd <= H + 0.6 && ww > W - 9 && dd > H - 7) { const [u, v] = at(F, m, n); if (add(set, keep, k, w, d, [u, v, F[2] + t], o)) return; }
    for (const [k, w, d] of thin) { for (let x = a0 + w / 2; x <= a1 - w / 2 + 0.1; x += max(4, min(w, (a1 - a0 - w) || 4))) for (const [y, t] of [[b0 + d / 2, 0], [b1 - d / 2, 180]]) add(set, keep, k, w, d, [...at(F, x, y), F[2] + t], o); for (let y = b0 + w / 2; y <= b1 - w / 2 + 0.1; y += 4) for (const [x, t] of [[a0 + d / 2, -90], [a1 - d / 2, 90]]) add(set, keep, k, w, d, [...at(F, x, y), F[2] + t], o); } };
  return { put, add, fill: (set, keep, q, o) => { for (const c of q.cols) for (const w of q.rows) cell(set, keep, [...q.at, q.turn], c, w, o); } }; };
const runs = (P, keep, least = 16) => { const out = []; let cur = []; for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [c, d] = P[i], n = Math.ceil(hypot(c - a, d - b) / 3); for (let k = i > 1 ? 1 : 0; k <= n; k++) { const q = [a + (c - a) * k / n, b + (d - b) * k / n]; if (keep(...q)) cur.push(q); else { if (cur.length) out.push(cur); cur = []; } } } if (cur.length) out.push(cur); return out.filter(q => q.length * 3 > least).map(q => { const r = [q[0]]; for (let i = 5; i < q.length - 3; i += 5) r.push(q[i]); r.push(q[q.length - 1]); return r; }); };   // the pieces of a line where keep(u, v) is true
const netOf = ({ at: O, turn, cols, rows }) => { const F = [...O, turn], out = [], a0 = cols[0][0] - 4, a1 = cols[cols.length - 1][1] + 4, b0 = rows[0][0] - 4, b1 = rows[rows.length - 1][1] + 4; for (let i = 0; i <= cols.length; i++) { const x = i === 0 ? a0 : i === cols.length ? a1 : (cols[i - 1][1] + cols[i][0]) / 2; out.push([at(F, x, b0), at(F, x, b1)]); } for (let i = 0; i <= rows.length; i++) { const y = i === 0 ? b0 : i === rows.length ? b1 : (rows[i - 1][1] + rows[i][0]) / 2; out.push([at(F, a0, y), at(F, a1, y)]); } return out; };

// ==================== London: the Thames between two quays, Tower Bridge open, the sea on the left ====================
const LON_W = [[-160, 260], [-160, 187], [-150, 130], [-134, 86], [-112, 58], [-94, 30], [-89, 4], [-85, -24], [-79, -52], [-66, -80], [-52, -98], [-49, -122], [-50, -146], [-38, -158], [-25, -150], [-21, -128], [-24, -106], [-29.5, -92], [-26, -72], [-21, -38], [-19, 0], [-20, 36], [-15, 60], [4, 90], [22, 108], [50, 121], [90, 131], [140, 132], [200, 118], [250, 94], [300, 90], [300, 260]];
const LON_E = [[215, 74], [170, 95], [130, 98], [104, 87], [86, 69], [74, 48], [66, 28], [60, 4], [59, -20], [62, -46], [70, -68], [72, -88], [79, -116], [94, -150], [120, -170], [160, -152], [190, -108], [206, -40], [216, 20]];
const lonW = ringAt(LON_W), lonE = ringAt(LON_E), LON_BR = [22, -83, 12.6], LON_LAKE = [[84, 4], [92, 9], [104, 8], [114, 1], [126, 1], [138, -4], [147, -11], [146, -19], [136, -21], [124, -17], [112, -20], [100, -23], [88, -16], [82, -7]], LON_ISLE = [-150, 6];
function lonLand(u, v, h) {
  const w = -lonW(u, v), e = -lonE(u, v), flat = 4.9; let q = quay(w, flat + 1.6 * smooth(70, 140, v) * smooth(8, 40, w));
  if (w > 0 && v > 150) q = mix(q, max(q, h), smooth(150, 200, v));
  q = max(q, u > 178 ? coast(e, flat, 8, 12) : u > 160 ? mix(quay(e, flat), coast(e, flat, 8, 12), smooth(160, 178, u)) : quay(e, flat));
  const i = 17 - hypot((u - LON_ISLE[0]) * 0.7, (v - LON_ISLE[1]) * 0.45); if (i > -24) q = max(q, coast(i, 0.5, 5, 6, 12));
  return q;
}
const lonGreen = ringAt([[62, -33], [62, 20], [70, 33], [168, 32], [163, -34], [96, -44], [76, -58]]), lonMoat = ringAt([[-72, -57], [-60, -76], [-34, -80], [-27, -20], [-78, -17]]), LON_RING = [[-60, -66], [-36, -69], [-32, -28], [-69, -24], [-70, -46]], LON_WQ = LON_W.slice(2, 29), LON_EQ = LON_E.slice(1, 15);
const lonQ = [ringAt([[-127, 114.5], [-62, 114.5], [-62, 133.5], [-126, 133]]), ringAt([[-101, 71], [-86, 69], [-60, 99], [-121, 99.5], [-114, 90]])];   // two quarters on the left bank whose houses are set by hand
const LON_WAY2 = [[-86, 27], [-56, 33], [-21, 38.5], [71, 42.5], [100, 40], [140, 40], [172, 37], [198, 31]];
const LONDON = {
  id: 'london', pic: 'eu-london', name: 'London', at: [51.356, 0.563], bearing: 285, rim: [[0, -20, 172], [66, -16, 166], [-60, 20, 128], [30, 64, 112]], fade: 34, wob: 6, top: lonLand, drain: true, kind: 0,
  look(u, v, o) { green(o, [0.50, 0.66, 0.30]); const w = -lonW(u, v), e = -lonE(u, v); if (w < 2 && e < 2) return; if (lonGreen(u, v) < 0 || lonMoat(u, v) < 0) paint(o, 'lawn'); else if (v < 152 && u < 186) paint(o, 'town'); },
  lakes: [{ n: 'the lake in the park', level: 4.1, ring: LON_LAKE }],
  rivers: [{ n: 'the Thames', p: [[4, 151, 7, 0], [16, 145, 8, -0.4], [25, 136, 9, -0.9], [31, 122, 12, -1.4], [36, 108, 14, -1.55]] }],
  city: {
    at: [20, 0], size: 2, style: 'lon', exact: true, square: null, door: [-93, 156], roads: (u, v) => v > 146,
    streets: [
      ...lines('major', [[-43, -146], [-42, -122], [-44.5, -101], [-57, -83], [-70.5, -53], [-77, -22], [-81, 4], [-86, 30], [-103, 60], [-125, 88], [-138, 122], [-141, 140]], [[-90, 26.5], [-56, 33], [-23, 38.3]], [[73, 42.4], [100, 40], [140, 40], [172, 37], [198, 31]], [[80, -69.8], [98, -65], [130, -56], [166, -46], [188, -38]], [[86, -72], [83.5, -90], [90, -116], [104, -146]]),
      ...lines('minor', [[-55, 36], [-56, 10], [-52, -13]], [[-84, -10], [-52, -11], [-29, -9]], [[-64, 28], [-80, 60], [-46, 104], [-17, 136], [16, 148]], [[-107, 63], [-77, 62]], [[-138, 108], [-46, 107]], [[-20, 132], [-60, 142], [-103, 141], [-141, 140]], [[110, -65], [108, -88], [114, -116], [126, -148]], [[86, -114], [114, -115], [150, -110], [182, -96]], [[104, -88], [150, -80], [186, -68]], [[150, -54], [150, -82], [148, -114]], [[166, -49], [171, -10], [172, 40]], [[114, 37], [113, 62], [106, 76]], [[190, 30], [186, 66], [168, 82]]),
      door([[-103, 141], [-93, 156]]),
    ],
    voids: [[-52, -47, 46, 58], [-26, 92, 104, 46, 50], [84, 60, 66, 26, 58], [150, 74, 76, 46, 14], [36, 141, 34, 26], [68, 146, 28, 28], [10, 128, 22, 22]],
    keep: (u, v) => (-lonW(u, v) > 7.5 || -lonE(u, v) > 7.5) && v < 154 && lonGreen(u, v) > -1 && lonMoat(u, v) > -1 && !(u < -20 && v < -84) && lonQ[0](u, v) > 0 && lonQ[1](u, v) > 0, zone: (u, v) => (v < -34 ? 'row' : v < 38 && u < 0 ? 'block' : v > 96 ? 'glass' : u > 0 ? 'block' : 'mix'),
  },
  instead: 190,
  paths: [{ p: LON_WAY2.slice(1, 5), w: 9, kind: 'road', lay: true, bridge: { kind: 'stone', tone: 'sand', rise: 0.03 } }, { p: [at(LON_BR, -56.5), [-38, -96.4], [-46, -98]], w: 9, kind: 'road', lay: true }, { p: [at(LON_BR, 56.5), [82, -69.3], [92, -66.6]], w: 9, kind: 'road', lay: true }],
  build({ set, r }) {
    const A = [['lon_row_a', 12, 9], ['lon_row_b', 12, 9], ['lon_row_a', 12, 9]], o = { r, gap: 0, sizes: [0.97, 1], tints: BRICK };
    row(set, [[-37, -109], [-37.6, -148]], A, { ...o, sizes: [0.8, 0.84] });
    row(set, [[164, -40], [92, -59.2]].reverse(), A, o);
    const M = [['lon_office_a', 23, 15], ['lon_row_c', 13.2, 10.5], ['lon_office_b', 19, 14], ['lon_row_b', 12.1, 9], ['lon_office_c', 21, 15.6], ['lon_shop', 12.7, 9]], q = { r, gap: 0.6, sizes: [0.74, 0.86], tints: ['#ffffff', '#ffeedd', '#efe2d6'] };
    row(set, [[-131, 112.6], [-56, 112.2]], M, q); row(set, [[-58, 136.2], [-130, 135]], M, q); row(set, [[-60, 101.6], [-126, 102]], M, q); row(set, [[-83, 67], [-65, 90]], M, q); row(set, [[-116, 87], [-102, 69]], M, q);
  },
  paving: [{ line: LON_WQ, from: 0.6, to: 5.4, color: '#d8cfbd', free: false }, { line: LON_WQ, wall: [-5.5, 5.5], at: -1.9, wide: 2.6, color: '#a59b88', cap: '#d3c8b2' }, { line: LON_WQ, rail: 1, at: 0.4, gap: 2.4, color: '#4c5458' }, { line: LON_EQ, from: 0.6, to: 5.4, color: '#d8cfbd', free: false }, { line: LON_EQ, wall: [-5.5, 5.5], at: -1.9, wide: 2.6, color: '#a59b88', cap: '#d3c8b2' }, { line: LON_EQ, rail: 1, at: 0.4, gap: 2.4, color: '#4c5458' },
    ...[[[70, 24], [84, 16], [104, 14], [120, 8], [140, 4], [156, -12]], [[70, -40], [78, -22], [76, -6], [84, 16]], [[78, -22], [96, -30], [116, -27], [140, -28], [156, -12], [164, -4]], [[104, 14], [110, 30]]].map(line => ({ line, from: -1.2, to: 1.2, color: '#e2d2ab' }))],
  things: [
    ['lon_bridge', LON_BR[0], LON_BR[1], LON_BR[2], { h: 'water', sink: 0, room: 4 }],
    ['lon_tower', -51, -46, 12, { size: 0.86 }], ...LON_RING.flatMap((a, i) => { const b = LON_RING[(i + 1) % 5], l = hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 11.5), t = Math.atan2(b[1] - a[1], b[0] - a[0]) / D; return [['lon_bastion', a[0], a[1], t, { size: 0.86 }], ...Array.from({ length: n }, (_, k) => ['lon_wall', a[0] + (b[0] - a[0]) * (k + 0.5) / n, a[1] + (b[1] - a[1]) * (k + 0.5) / n, t, { size: [l / n / 12, 0.86, 1], room: 1 }])]; }),
    ['lon_parliament', -27, 91, 50, { size: 0.86 }], ['lon_bigben', 10, 128, 50, { size: 0.92 }], ['lon_eye', 78, 58, -122, { h: SEA + 4, sink: 0, room: 3 }], ['lon_dome', 150, 74, -76, { size: 0.84 }],
    ['lon_gherkin', 42, 143, 0], ['lon_shard', 68, 146, 0], ['van_tower_a', 96, 146, 0], ['chi_tower_d', 116, 142, 20, { size: 0.8 }], ['van_tower_b', -4, 158, 10, { size: 0.9 }], ['chi_tower_d', -30, 156, 30, { size: 0.72 }], ['van_tower_a', -58, 154, 0, { size: 0.7 }], ['van_tower_b', -76, 124, 0, { size: 0.86 }], ['chi_tower_d', -100, 124, 0, { size: 0.8 }], ['van_tower_a', -122, 124, 0, { size: 0.72 }], ['van_tower_b', 178, 60, 0, { size: 0.8 }],
    ['fountain', 78, -31, 0, { size: 0.7 }], ['fountain', 96, 20, 0, { size: 0.6 }],
    ...outward('pier', [[-14, -28, 1, -0.1, [0.9, 1, 0.42], 8], [68, -100, -1, 0.3, [0.9, 1, 0.4], 7], [66, 56, -0.86, 0.5, [0.9, 1, 0.4], 6]], { h: 'water', sink: 0, room: 0 }),
    ['boat_river', 44, 14, 80, { h: 'water' }], ['ferry', 10, -8, 96, { h: 'water', size: 0.8 }], ['yacht', 30, 70, 40, { h: 'water', size: 0.8 }], ['yacht', -112, -60, 60, { h: 'water' }], ['yacht', -128, -96, 20, { h: 'water', size: 0.8 }],
  ],
  trees: [...treesAlong(['tree_oak'], [[-24, -14], [-23.4, 4], [-24.4, 30]], 7, 0.62, 0.75), ...treesAlong(['tree_oak', 'tree_oak', 'tree_birch'], [[-66, 34], [-88, 58], [-54, 98]], 7.5, 0.6, 0.75), ...treesAlong(['tree_oak'], [[-29, -104], [-26, -128], [-30, -148]], 9, 0.5, 0.62), ...treesAlong(['tree_oak', 'tree_birch'], [[74, 33.5], [165, 32]], 7, 0.62, 0.85), ...spot(['tree_oak'], [[-66, -68], [-56, -74], [-44, -75], [-35, -46], [-38, -36], [-64, -30], [76, -80], [82, -104], [94, -132]], 0.6, 0.8)],
  plant: [[2600, (u, v, h, rise, w) => { if (lonGreen(u, v) < -3) { const l = quad(u, v, [114, -6, 66, 32]); return l < -2 ? null : sow(w, 0.42, [[0.8, 'tree_oak'], [0.2, 'tree_birch']], 0.8); } if (hypot(u - LON_ISLE[0], (v - LON_ISLE[1]) * 0.6) < 14) return sow(w, 0.5, LEAFY, 0.7); return null; }]],
  fly: [
    { name: 'Through the open Tower Bridge', kind: 'between', room: 9, way: [[70, -260, 41.6], [52, -200, 23.6], [35, -141, 15.1], [27.4, -107, 14], [22, -83, 13.6], [16.6, -59, 14.2], [14, -20, 17.6], [22, 30, 25.6], [42, 76, 33.6], [78, 104, 43.6], [130, 116, 55.6]] },
    { name: 'Round the great wheel', kind: 'round', room: 9, way: [[-20.4, -219.7, 85.4], [0.4, -150.2, 80.2], [9.8, -79.8, 72.8], [8, -17.2, 65.6], [-1.6, 53.9, 63.6], [28.6, 107, 59.6], [77.2, 124.7, 59.4], [120.3, 111.4, 64.4], [147.2, 76.5, 63.4], [150.7, 33, 59.6], [131.4, -5.1, 58], [97.7, -30.1, 47.1]] },
  ],
};

// ==================== Edinburgh: the castle on its black rock, the old town running down from it, the deep valley with its bridge, the straight new town ====================
const EDI_COAST = [[-60, 260], [-66, 150], [-92, 118], [-124, 92], [-146, 70], [-150, 44], [-172, 24], [-168, -6], [-182, -36], [-176, -70], [-190, -100], [-176, -132], [-190, -170], [-240, -210], [-240, -300], [40, -300], [44, -232], [66, -196], [104, -178], [138, -160], [146, -128], [162, -104], [156, -72], [140, -50], [148, -22], [168, -2], [160, 24], [142, 42], [156, 66], [172, 92], [160, 118], [150, 150], [150, 260]];
const ediC = ringAt(EDI_COAST), EDI_MILE = [[50, 8], [60, -28], [76, -72], [92, -108]], EDI_MILE_H = [[50, 8, 29.5], [60, -28, 25.5], [76, -72, 19.5], [92, -108, 11.5], [112, -140, 9]], ediMile = lineAt(EDI_MILE_H.map(q => [q[0], q[1]]));
const EDI_T = Math.atan2(-0.75, 0.66) / D, EN = (t, b) => at([-58, -28, EDI_T], t, -b);   // the new town: t metres along its main street toward the viewer's right, b metres away from the valley
const ediVale = lineAt([[60, -210, 30], [46, -160, 26], [35, -122, 22], [19, -76, 19], [2, -48, 22], [-15, -25, 30], [-34, 12, 22], [-54, 48, 16], [-70, 100, 16]]), EDI_CIRCUS = [...EN(16, 71), EDI_T + 90], EDI_FRONT = [EN(100, 0), [34, -92], [58, -84], [81, -82]], ediFront = lineAt(EDI_FRONT);
const ediNew = ringAt([EN(-70, -9), EN(106, -9), EN(108, 42), EN(96, 82), EN(56, 104), EN(-20, 104), EN(-62, 84), EN(-72, 44)]);
const EDI_BR = [-15, -25, 12], EDI_ROCK = [12, 30], ediCrag = lineAt([[-30, 98], [-8, 88], [22, 83], [52, 88], [72, 100]]);
function ediLand(u, v, h) {
  const c = -ediC(u, v), n = noise(u / 26, v / 26, 9), m = noise(u / 9, v / 9, 4), d0 = ediMile(u, v), a = EDI_MILE_H[ediMile.i], b = EDI_MILE_H[ediMile.i + 1], mile = a[2] + (b[2] - a[2]) * ediMile.k;
  let q = 10 + 2.2 * n + dome(u, v, -140, -146, 46, 13) + dome(u, v, 126, -14, 40, 8) + dome(u, v, 130, -100, 44, 7);
  q = mix(q, 20, smooth(13, 0, ediNew(u, v))); q = max(q, 12 + dome(u, v, -108, 32, 52, 25, 1.2));
  const left = u < mix(a[0], b[0], ediMile.k), half = left ? 33 : 21; q = max(q, mix(mile, 9, smooth(half, half + 17, d0)));
  q = max(q, 8 + dome(u, v, 28, 112, 66, 48, 1.25) * (1 + 0.1 * n) + 0.5 * dome(u, v, -22, 120, 50, 50, 1.3)); const e = ediCrag(u, v), up = v > 60 && v > mix(98, 84, clamp((u + 30) / 40, 0, 1)) - 2 ? 1 : -1; q += 12 * smooth(-3, 2.5, e * up + 1.6 * m) * smooth(40, 14, e * (up > 0 ? 1 : 2)) * smooth(-38, -20, u) * smooth(80, 64, u);
  const w = ediVale(u, v); q = min(q, mix(3 + 1.6 * smooth(60, -110, v) - 3.5 * smooth(44, 16, Math.abs(v + 25)), q, smooth(-3, 17, w)));
  const x = u - EDI_ROCK[0], y = v - EDI_ROCK[1], C = Math.cos(-20 * D), S = Math.sin(-20 * D), r = hypot((x * C + y * S) / 1.28, -x * S + y * C) + 2.4 * m, k = smooth(52, 27.5, r); if (k > 0) q = max(q, mix(q, 43, k ** 0.62));
  q = max(q, mix(q, 30.5, smooth(17, 11, hypot(u - 53, v - 8))));
  const fr = ediFront(u, v); q = mix(mix(20, 17.5, clamp(ediFront.t, 0, 1)), q, smooth(5.5, 17, fr));   // first ask, then read .t: it belongs to the last point asked for
  const p = quad(u, v, [92, -114, 78, 62, -34]); q = mix(q, 10.5, smooth(10, -2, p));
  const s = rocky(c, q, 6 + 4 * smooth(-0.2, 0.5, m)); return v < -190 || v > 150 ? mix(s, max(s, h), smooth(20, 60, max(-190 - v, v - 150))) : s;
}
const EDI_OLD = [['edi_old_a', 8.4, 10], ['edi_old_b', 10.2, 10], ['edi_old_c', 7.4, 10], ['edi_old_d', 8, 10]];
const EDINBURGH = {
  id: 'edinburgh', pic: 'eu-edinburgh', name: 'Edinburgh', at: [55.701, -3.084], bearing: 320, rim: [[-20, -50, 158], [-60, -30, 132], [46, 72, 82], [90, -80, 90]], fade: 32, wob: 7, top: ediLand, drain: true, instead: 200, kind: 0.42,
  look(u, v, o) {
    green(o, [0.50, 0.66, 0.28]); const x = hypot(u - EDI_ROCK[0], v - EDI_ROCK[1]), c = -ediC(u, v); if (c < 1) return;
    if (x < 64 && u < 56 && ediMile(u, v) > 20) return paint(o, 'basalt'); if (c < 13) return paint(o, 'basalt', 0.9); if (u > -60 && v > 62) { o.rock = 0; o.col = [0.54, 0.65, 0.29]; const e = Math.abs(ediCrag(u, v) + 4); if (e < 13 && u > -36 && u < 78) return paint(o, 'basalt', 0.9); return paint(o, 'leaves', 0.12); }
    if (hypot(u - EDI_CIRCUS[0], v - EDI_CIRCUS[1]) < 11.4) return paint(o, 'lawn'); if (ediNew(u, v) < 0) return paint(o, 'town'); if (ediMile(u, v) < (u < 60 + (v + 28) * -0.36 ? 33 : 19) && v > -100 && v < 14 && !(u < 62 && v < -66)) return paint(o, 'town'); if (ediVale(u, v) < 2) return paint(o, 'lawn');
    paint(o, 'leaves', 0.16);
  },
  paths: [
    { p: EDI_MILE.concat([[98, -124]]), w: 9, kind: 'road', lay: true }, { p: [EN(100, 0), EN(40, 0), EN(-20, 0), EN(-62, 0), [-94, 44], [-79, 78], [-62, 118], [-52, 150], [-40, 176]], w: 9, kind: 'road', lay: true }, { p: [EN(100, 42), EN(40, 42), EN(-20, 42), EN(-61, 42)], w: 7, kind: 'road', lay: true }, ...[[101.5, 0, 42], [62, 0, 92], [1.5, 0, 42], [-60.5, 0, 82]].map(([t, a, b]) => ({ p: [EN(t, a), EN(t, (a + b) / 2), EN(t, b)], w: 7, kind: 'road', lay: true })), { p: [EN(16, 42), EN(16, 57)], w: 6, kind: 'road', lay: true }, { p: EDI_FRONT, w: 8, kind: 'road', lay: true },
    { p: [EN(62, 92), EN(40, 100), EN(-20, 100), EN(-60.5, 82)], w: 6, kind: 'road', lay: true }, { p: [EN(-60.5, 82), [-158, -34], [-176, -30]], w: 4, kind: 'dirt', lay: true }, { p: [at(EDI_BR, 51), [46, -10], [55, -8]], w: 8, kind: 'road', lay: true }, { p: [[37, -16], [45, -46], [58, -84]].map(([u, v]) => [u + 9, v]), w: 4, kind: 'road', lay: true },
    { p: ringOf(EDI_CIRCUS[0], EDI_CIRCUS[1], 14, 0, 360, 28), w: 5, kind: 'road', lay: true }, { p: [[-22, -56], [2, -76], [14, -86]], w: 2.6, kind: 'foot', lay: true }, { p: [[-6, -40], [10, -58], [26, -84]], w: 2.6, kind: 'foot', lay: true }, { p: [[-14, -46], [4, -52], [20, -48]], w: 2.4, kind: 'foot', lay: true }, { p: [[-8, -66], [12, -68], [32, -66]], w: 2.4, kind: 'foot', lay: true },
    { p: [[-106, 16], [-126, 26], [-114, 40], [-98, 30]], w: 2.4, kind: 'foot', lay: true }, { p: [[-22, -30], [-34, 0], [-52, 40], [-66, 84]], w: 2.2, kind: 'foot', lay: true }, { p: [[118, -40], [112, 0], [122, 34], [104, 62], [70, 66]], w: 2.4, kind: 'foot', lay: true }, { p: [[66, -112], [92, -140], [128, -128], [140, -90], [118, -40]], w: 2.4, kind: 'foot', lay: true },
  ],
  build({ set, r }) {
    const o = { r, gap: 0, sizes: [0.94, 1.04], sink: 0.9, tints: ['#ffffff', '#fff2e0', '#efe6d8', '#ffffff'] }, n = { r, gap: 0, sizes: [0.97, 1], sink: 0.5 }, col = { ...o, tints: ['#f6d9b0', '#e8b8a0', '#ffffff', '#d9e4ea', '#f4e2c0', '#cfe0cc'] };
    row(set, beside(EDI_MILE, 5.2).reverse(), EDI_OLD, { ...o, skip: [] }); row(set, beside([[53, -4], ...EDI_MILE.slice(1, 3), [80, -81]], -5.2), EDI_OLD, { ...o, skip: [[66, 100]].map(() => [71, 91]) });
    for (const [k, x, off] of [['edi_oldrow_b', 25, 25], ['edi_oldrow_c', 61, 25.5], ['edi_oldrow_a', 96, 25]]) { const L = beside(EDI_MILE, off), q = along(L, 1, x)[0]; set(k, q[0], q[1], q[2] + 180, { sink: 0.9, room: 0 }); }   // the row that looks over the valley
    for (const [k, t, b, a = 0] of [['edi_square', 34, 21], ['edi_square', -30, 21], ['edi_square_b', 82, 21], ['edi_square_b', -38, 63], ['edi_square_b', 82, 63], ['edi_terrace', -24, 92], ['edi_terrace', 44, 109, 0]]) set(k, ...EN(t, b), EDI_T + a, { sink: 0.35, room: 0 });
    for (const a of [0, 180]) set('edi_crescent', ...EDI_CIRCUS.slice(0, 2), EDI_CIRCUS[2] + a, { sink: 0.35, room: 0 });
    const T = (P, off, s, keep = () => true) => { for (const [u, v, t] of along(beside(P, off), 22.6 * s, 11.3 * s)) if (keep(u, v)) set('tree_avenue', u, v, t, { size: s, sink: 0.1, room: 0 }); }, away = (u, v) => quad(u, v, [EDI_BR[0], EDI_BR[1], 108, 18, EDI_BR[2]]) > 0 && hypot(u + 10, v + 63) > 9; T([EN(98, 0), EN(-58, 0)], 7, 0.7, away); T([[-26, -48], [0, -72], [12, -84]], 0, 0.7, away); T([[-2, -38], [14, -56], [32, -80]], 0, 0.7, away); T([[8, -36], [26, -54], [42, -78]], 0, 0.62, away); T([[10, -112], [18, -140], [24, -176]], 0, 0.75); T([[58, -110], [56, -136], [58, -170]], 0, 0.75);
  },
  things: [
    ['edi_castle', EDI_ROCK[0], EDI_ROCK[1], -20, { h: 43, sink: 0, room: 0 }], ['edi_bridge', EDI_BR[0], EDI_BR[1], EDI_BR[2], { h: 0, sink: 0, room: 0 }], ['edi_monument', -10, -63, 10], ['edi_station', 40, -128, 105, { sink: 0.2 }], ['edi_giles', 88, -46, 70, { sink: 0.8 }], ['edi_palace', 96, -114, -34, { sink: 0.4 }],
    ['edi_temple', -120, 26, 12], ['edi_nelson', -92, 34, 0], ['fountain', 10, -62, 0, { size: 0.5 }], ['fountain', EDI_CIRCUS[0], EDI_CIRCUS[1], 0, { size: 0.4 }],
    ...alongLine('rail_track', [[39, -146], [44, -170], [52, -200]], 12, { sink: 0.05, room: 0 }), ...alongLine('rail_track', [[46, -144], [51, -168], [59, -198]], 12, { sink: 0.05, room: 0 }),
  ],
  trees: [...spot(['tree_oak', 'tree_birch'], ringOf(EDI_CIRCUS[0], EDI_CIRCUS[1], 7.5, 0, 300, 5), 0.55, 0.7), ...spot(['tree_oak', 'tree_oak', 'tree_birch'], [[-20, -44], [2, -58], [22, -72], [-2, -80], [24, -62], [16, -44], [8, -88], [30, -82], [70, -98], [64, -106], [12, -124], [14, -150], [60, -150]], 0.6, 0.8)],
  plant: [[5200, (u, v, h, rise, w) => {
    if (h < 0 || rise > 0.55) return null; const c = -ediC(u, v), g = ediVale(u, v); if (c < 8) return null;
    if (ediNew(u, v) < 3 || ediFront(u, v) < 9 || ediMile(u, v) < 36 && v > -100 && v < 20 || quad(u, v, [92, -114, 60, 48, -34]) < 4) return null;
    if (g < 0) return v < -20 ? null : sow(w, 0.4, [[0.8, 'tree_oak'], [0.2, 'tree_birch']], 0.75);
    if (g < 14 && v > -20) return sow(w, 0.5, LEAFY, 0.8); if (u > 6 && v > 50) { const t = noise(u / 14, v / 14, 21); return t > 0.12 && h < 46 ? sow(w, 0.34, [[1, 'tree_gorse']], 1.1) : hypot(u + 4, v - 70) < 26 ? sow(w, 0.4, LEAFY, 0.8) : w < 0.03 ? ['tree_shrub', 0.8] : null; }
    if (u > 60 && v < -60) return sow(w, 0.42, LEAFY, 0.85); const t = noise(u / 17, v / 17, 5); return t > 0.15 ? sow(w, 0.4, LEAFY, 0.8) : t < -0.35 ? sow(w, 0.25, [[1, 'tree_gorse']], 1) : null;
  }]],
  fly: [
    { name: 'Under the great stone bridge', kind: 'under', room: 8, way: [[96, -262, 67.6], [76, -206.1, 51.7], [57, -153.3, 32.8], [44.8, -104.5, 29.1], [20.5, -65.4, 22.5], [0.8, -46.8, 14.2], [-15, -23.9, 8.2], [-35.3, -5.9, 12.2], [-55.2, 18.4, 19.7], [-71.6, 62.2, 24.9], [-90.5, 90.3, 41.3]] },
    { name: 'Round the castle', kind: 'round', room: 9, way: [[-150, -170.2, 77.1], [-103.6, -80.2, 42.4], [-72, -10.8, 40], [-54.3, 47.2, 60.8], [-17, 82.7, 48], [33.4, 88.4, 18.7], [76.5, 60.9, 53.9], [104.5, -3.3, 54.6], [112.4, -49.9, 46], [120, -110, 39.5]] },
  ],
};

// ==================== Paris: the Seine with its island, the iron tower with a gate to fly through, cream-coloured blocks. Tall things keep left of the way down to London's landing strip ====================
const PAR_L = [[16, -172], [8, -140], [2, -104], [-2, -76], [-6, -50], [-12, -26], [-28, -4], [-54, 16], [-84, 36], [-110, 54]], PAR_R = [[54, -172], [47, -140], [43, -104], [43, -78], [44, -50], [38, -24], [22, -4], [-4, 18], [-36, 42], [-68, 64], [-94, 82]];
const PAR_ISLE = [[27, -87], [32, -78], [33, -58], [30, -38], [23, -26], [17, -24], [12, -31], [9.5, -48], [11, -68], [18, -84]], PAR_W = 2.4, PAR_H = 6, parS = ringAt([...PAR_L, ...PAR_R.slice().reverse()]), parI = ringAt(PAR_ISLE), PAR_E = [-58, -46, -50], PAR_STAR = [-138, 2], PAR_PK = [-95, -127, 40], PAR_LV = [1, 60, -37], PAR_BUTTE = [5, 122];
const parPark = (u, v) => quad(u, v, [PAR_PK[0], PAR_PK[1], 62, 52, 40]), parLawn = (u, v) => quad(u, v, [-58, -46, 76, 76, -50]);
function parLand(u, v, h) {
  const s = parS(u, v), i = -parI(u, v), wild = smooth(110, 160, hypot(u, v * 0.92)); let q = mix(PAR_H + 0.35 * noise(u / 60, v / 60, 3), max(5, h), wild);
  q += dome(u, v, ...PAR_BUTTE, 46, 22, 1.1) * (hypot(u - PAR_BUTTE[0], v - PAR_BUTTE[1]) < 46 ? 1 : 0); const f = hypot((u - PAR_BUTTE[0]) / 15, (v - PAR_BUTTE[1]) / 23); q = mix(q, 24, smooth(1.4, 1, f));
  if (s < 3) q = min(q, i > -2 ? mix(PAR_W - 4, PAR_H, smooth(-0.8, 0.8, i)) : mix(PAR_W - 4, q, smooth(-0.8, 0.8, s)));
  return q;
}
// Whole blocks as single models. On the left bank ten avenues run out from the round square of the arch; between them and the river the nets of streets lie along the tower's lawn and the quays.
const PAR_QL = [[8, -186], [5, -172], [-3, -140], [-9, -106], [-12.5, -76], [-15.5, -52], [-22, -30], [-36, -13], [-60, 6], [-90, 26], [-112, 44]], PAR_QR = [[57, -146], [51.5, -104], [51, -78], [52, -48], [46, -20], [28, 4], [1, 27], [-31, 51], [-62, 73], [-90, 91]], PAR_DOOR = [[52, -63], [84, -63], [120, -63], [168, -58]], PAR_E4 = [-58, -46, 40];
const PAR_LAWN = [[at(PAR_E4, 24, -44), at(PAR_E4, -44, -44), at(PAR_E4, -44, 44), at(PAR_E4, 10, 44)]], parMain = [PAR_QL, PAR_QR, PAR_DOOR, ...PAR_LAWN].map(L => lineAt(L)), PAR_LOIRE = [[-158, -143, 11, 8.8], [-178, -128, 11, 8.2], [-199, -98, 11, 7], [-211, -58, 11.5, 5], [-213, -20, 12, 3.3], [-207, 11, 12, 2.5]], PAR_AWAY = [[-90, 60, 30, PAR_W], [-112, 74, 30, PAR_W], [-128, 92, 28, 2.1], [-122, 114, 24, 1.6], [-96, 133, 20, 1], [-58, 146, 17, 0.4], [-20, 156, 14, -0.2], [8, 158, 13, -0.6], [11, 181, 13, -0.8]], PAR_MARNE = [[126, -138, 8, 3.1], [108, -152, 8, 3], [84, -160, 9, 2.8], [62, -163, 11, 2.6], [46, -160, 12, PAR_W]];
const parWater = [PAR_LOIRE, PAR_AWAY, PAR_MARNE].map(L => lineAt(L.map(q => [q[0], q[1], q[2] / 2]))), PAR_RIM = [[0, -4, 196], [-60, 10, 190], [20, 30, 190]], parRim = (u, v) => max(...PAR_RIM.map(([a, b, r]) => r - hypot(u - a, v - b)));
const parRoom = (u, v, g) => parS(u, v) > 8 + g && parPark(u, v) > g && parLawn(u, v) > g && quad(u, v, [70, -92, 34, 40]) > g - 1 && quad(u, v, [PAR_LV[0], PAR_LV[1], 90, 54, PAR_LV[2]]) > g - 1 && quad(u, v, [-72, 118, 34, 34, 150]) > g - 1 && hypot(u - PAR_BUTTE[0], v - PAR_BUTTE[1]) > 43 + g && parWater.every(f => f(u, v) > 3 + g);
const parBlock = (u, v) => parRoom(u, v, 3) && parMain.every(f => f(u, v) > 5.8) && parRim(u, v) > 22, parStreet = (u, v) => parRoom(u, v, 0.6) && parRim(u, v) > 18 && hypot(u - PAR_STAR[0], v - PAR_STAR[1]) > 21;
const parStarFree = (u, v) => parBlock(u, v) && !(quad(u, v, [...at(PAR_E4, -32, -92), 144, 98, 40]) < 0), PAR_RAY = Array.from({ length: 10 }, (_, i) => -53 + 36 * i), parRay = (a, r0, r1) => [r0, r1].map(r => [PAR_STAR[0] + r * Math.cos(a * D), PAR_STAR[1] + r * Math.sin(a * D)]);
const PAR_NETS = [{ at: [-58, -46], turn: 40, cols: [[-104, -77], [-70, -43], [-36, -9], [-2, 25]], rows: [[-138, -114], [-108, -84], [-77, -50]] }, { at: [0, 0], turn: 0, cols: [[59, 86], [93, 129], [136, 172]], rows: [[-175, -148], [-141, -114], [-107, -70], [-56, -29]] }, { at: PAR_LV.slice(0, 2), turn: PAR_LV[2], cols: [[-131, -95], [-88, -52], [-45, -9], [-2, 42], [50, 86], [93, 129], [136, 172]], rows: [[-21, 6], [13, 40], [47, 74], [81, 108], [115, 142]] }];
function parStarFree2(u, v) { return !(quad(u, v, [...at(PAR_E4, -32, -92), 144, 98, 40]) < 0) && !(u > -60 && v < 60); }
function parStarOnly(u, v) { return hypot(u - PAR_STAR[0], v - PAR_STAR[1]) < 156 && parS(u, v) > 0 && u < 20 - v && parStarFree2(u, v) && !(v > 60 && u > -88) && u < 30; }
const PAR_BLOCKS = [], PAR_B = (() => { const set = (...q) => PAR_BLOCKS.push(q);
    const B = blocksOf([['par_quarter_a', 36, 27], ['par_quarter_c', 44, 20], ['par_quarter_b', 27, 24]], [['par_row', 34, 8.4], ['par_row_b', 18, 9]]), tone = ['#ffffff', '#fff8ec', '#fdf0e0', '#f7f1e6'], o = (u, v) => ({ sink: 0.5, tint: tone[Math.floor(Math.abs(Math.sin(u * 12.9 + v * 78.2)) * 3.99)], size: [1, u > 50 && v > 6 ? 0.5 : u > 60 && v > -44 ? 0.72 : 1, 1] });
    for (const [r0, r1, deg, k, w, d, step, off] of [[29, 52, 36, 'par_wedge', 19.5, 22, 36, 18], [59, 85, 36, 'par_sector', 40, 25, 36, 18], [92, 117, 18, 'par_sector_b', 26.5, 25, 18, 9], [124, 151, 18, 'par_quarter_a', 36, 27, 18, 9]]) for (let a = -53 + off; a < 306; a += step) {
      const c = r0 > 120 ? 137.5 : (r0 + r1) / 2 * Math.cos(deg / 2 * D), P = q => [...parRay(a, q, q)[0], a - 90]; if (B.add(set, parStarFree, k, w - (r0 < 92 ? 7 : 3), d, P(c), o)) continue;
      const f = [...P(c)]; for (const [n, W, H] of [['par_row', 34, 8.4], ['par_row_b', 18, 9]]) for (const x of r0 < 40 ? [0] : [0, -9, 9]) for (const [y, t] of [[-d / 2 + H / 2, 0], [d / 2 - H / 2, 180]]) if (Math.abs(x) + W / 2 < w / 2 + 1) B.add(set, parStarFree, n, W, H, [...at(f, x, y), f[2] + t], o);
    }
    for (const q of PAR_NETS) B.fill(set, (u, v) => parBlock(u, v) && !parStarOnly(u, v) && hypot(u - 41, v - 159) > 15, q, o);   // the hole keeps London's landing lane free (tools/shots/lane12.mjs)
    return B; })();
const parNear = (u, v) => PAR_B.put.some(q => quad(u, v, q) < 7.5);   // streets run only where there are houses beside them
const PAR_STREETS = [...lines('major', ...PAR_QL.length ? [PAR_QL, PAR_QR, PAR_DOOR, ...PAR_LAWN] : []), ...PAR_RAY.flatMap(a => runs(parRay(a, 22, 121), (u, v) => parStreet(u, v) && parNear(u, v) && parStarFree2(u, v))).map(p => ({ p, cls: 'major' })), ...PAR_RAY.flatMap(a => runs(parRay(a + 18, 88.5, 152), (u, v) => parStreet(u, v) && parNear(u, v) && parStarFree2(u, v))).map(p => ({ p, cls: 'minor' })), ...[55.5, 88.5, 120.5].flatMap(r => runs(ringOf(...PAR_STAR, r, 0, 360, 48), (u, v) => parStreet(u, v) && parNear(u, v) && parStarFree2(u, v), 20)).map(p => ({ p, cls: 'minor' })), ...PAR_NETS.flatMap(netOf).flatMap(L => runs(L, (u, v) => parStreet(u, v) && parNear(u, v) && !parStarOnly(u, v))).map(p => ({ p, cls: 'minor' })), { cls: 'major', p: ringOf(...PAR_STAR, 21, 0, 360, 30) }];
const PARIS = {
  id: 'paris', pic: 'eu-paris', name: 'Paris', at: [49.079, 2.285], bearing: 300, rim: PAR_RIM, fade: 34, wob: 5, top: parLand, drain: true, instead: 190,
  look(u, v, o) { green(o, [0.52, 0.67, 0.31]); const e = hypot(u - PAR_BUTTE[0], v - PAR_BUTTE[1]); if (e >= 30 && e < 50 && v > PAR_BUTTE[1] - 22) { o.rock = 0; return; } if (parPark(u, v) < 0 || parLawn(u, v) < -4 || hypot(u - PAR_BUTTE[0], v - PAR_BUTTE[1]) < 30) return paint(o, 'lawn'); if (v > 92 && u > -8 && hypot(u - PAR_BUTTE[0], v - PAR_BUTTE[1]) > 44) { o.farm = 0.9; o.c = 0.3; return; } if (hypot(u + 14, v * 0.95 - 6) < 200) paint(o, 'town'); },
  lakes: [{ n: 'the Seine', level: PAR_W, round: false, ring: [...PAR_L, ...PAR_R.slice().reverse()], isles: [[26, -78, 6], [23, -70, 9.5], [22, -60, 10.5], [21, -50, 10.5], [19, -40, 9.5], [18, -32, 7]] }],
  rivers: [{ n: 'the Seine', p: [[13, -209, 7, 5.6], [23, -181, 8, 5.2], [33, -170, 14, 3], [35, -160, 26, PAR_W]] }, { n: 'the Seine', p: PAR_AWAY },
    { n: 'the Marne', p: PAR_MARNE }, { n: 'the Loire', p: PAR_LOIRE }],
  city: {
    at: [-10, -10], size: 2, style: 'par', exact: true, houses: false, door: [168, -58], roads: u => u > 150 || u < -150, areas: [], slots: [], streets: PAR_STREETS,
    voids: [[-58, -46, 78, 78, -50], [PAR_PK[0], PAR_PK[1], 60, 50, 40], [70, -92, 32, 38, 0], [...PAR_LV.slice(0, 2), 90, 54, PAR_LV[2]], [...PAR_BUTTE, 60, 66], [...PAR_STAR, 38, 38]], keep: () => false,
  },
  paths: [{ p: [[-3, -125], [2, -124.6], [46, -122], [54, -121.5]], w: 9, kind: 'road', lay: true, bridge: { kind: 'stone', tone: 'sand', rise: 0.04 } }, { p: [[-38, -11], [-30, -1], [-8, 23], [1, 31]], w: 8, kind: 'road', lay: true, bridge: { kind: 'stone', tone: 'sand', rise: 0.04 } }, { p: [[-80, 19], [-72, 28], [-52, 53], [-45, 61]], w: 8, kind: 'road', lay: true, bridge: { kind: 'stone', tone: 'sand', rise: 0.04 } },
    { p: [[52, -40], [45, -39], [29, -37], [22, -36]], w: 5.5, kind: 'road', lay: true, bridge: { kind: 'stone', tone: 'sand', rise: 0.05 } }, ],
  build({ set, r }) {
    for (const q of PAR_BLOCKS) set(...q);
    for (let i = 0; i < 14; i++) { const a = (200 + i * 12.5) * D, q = i % 2 ? 36 : 29; if (PAR_BUTTE[0] + q * Math.cos(a) > 26) continue; set(['par_block_d', 'par_block_a'][i % 2], PAR_BUTTE[0] + q * Math.cos(a) * 1.02, PAR_BUTTE[1] + q * Math.sin(a), face(Math.cos(a), Math.sin(a)), { size: 0.5, sink: 1.4, room: 0 }); }
    const T = (P, off, s, keep = () => true) => { for (const [u, v, t] of along(beside(P, off), 22.6 * s, 11.3 * s)) if (keep(u, v)) set('tree_avenue', u, v, t, { size: s, sink: 0.1, room: 0 }); }, ok = (u, v) => parS(u, v) > 3 && parPark(u, v) > 1 && parLawn(u, v) > 1 && parRim(u, v) > 20 && PAR_B.put.every((q, i) => PAR_BLOCKS[i][0].startsWith('par_wedge') || PAR_BLOCKS[i][0].startsWith('par_sector') || quad(u, v, q) > 1) && parWater.every(f => f(u, v) > 3);   // rows of trees along the avenues and the quays
    for (const a of PAR_RAY) for (const s of [-1, 1]) T(parRay(a, 31, 116), s * 4.4, 0.62, (u, v) => ok(u, v) && parStarFree2(u, v) && parMain.every(f => f(u, v) > 7)); T(PAR_L.slice(0, 9), -3.5, 0.66); T(PAR_R.slice(0, 10), 3.5, 0.66, (u, v) => hypot(u - 48, v + 40) > 9); T(PAR_DOOR, 4.8, 0.55, ok); T(PAR_DOOR, -4.8, 0.55, ok); for (const L of PAR_LAWN) { T(L.slice(0, 2), 5, 0.6, ok); T(L.slice(1, 3), 5, 0.6, ok); T(L.slice(1, 3), -5, 0.7, (u, v) => parLawn(u, v) < 3); }
  },
  paving: [{ line: PAR_L.slice().reverse(), wall: [PAR_W - 3, PAR_H + 0.6], at: -0.6, wide: 1.6, color: '#c9bd9f', cap: '#e6dcc2' }, { line: PAR_R, wall: [PAR_W - 3, PAR_H + 0.6], at: -0.6, wide: 1.6, color: '#c9bd9f', cap: '#e6dcc2' }, { line: [...PAR_ISLE, PAR_ISLE[0]], wall: [PAR_W - 3, PAR_H + 0.5], at: -0.6, wide: 1.4, color: '#c9bd9f', cap: '#e6dcc2' },
    { line: [at(PAR_E, 0, -37), at(PAR_E, 0, 37)], from: -4, to: 4, color: '#dcc79c' }, { line: [at(PAR_E, -37, 0), at(PAR_E, 37, 0)], from: -2.4, to: 2.4, color: '#dcc79c' }, { ring: ringOf(-58, -46, 12, 0, 345, 20), color: '#dcc79c' }, { ring: quadRing(...at(PAR_LV, 0, -14).slice(0, 2), 52, 20, PAR_LV[2]), color: '#ead9b8' }, { ring: ringOf(...PAR_STAR, 17.6, 0, 345, 20), color: '#ddd0b2' }, { ring: quadRing(70, -110, 24, 14, 0), color: '#e6d6b4' }, ...[-14, 0, 14].map(x => ({ line: [at(PAR_PK, -30, x), at(PAR_PK, 30, x)], from: -1.6, to: 1.6, color: '#e6d3a8' })), { line: [at(PAR_PK, 0, -26), at(PAR_PK, 0, 26)], from: -1.8, to: 1.8, color: '#e6d3a8' }],
  things: [
    ['par_eiffel', ...PAR_E, { h: PAR_H, sink: 0, room: 0, size: 0.88 }], ['par_arc', PAR_STAR[0], PAR_STAR[1], 55, { sink: 0.2, size: 0.72 }], ['par_notredame', 21.5, -55, -80, { size: 0.68, sink: 0.2 }], ['par_louvre', ...PAR_LV, { size: 0.85, sink: 0.3 }], ['par_pyramid', ...at(PAR_LV, 0, -6), PAR_LV[2], { size: 0.72, sink: 0.05 }], ['par_sacre', ...PAR_BUTTE, 0, { size: 0.96, h: 24, sink: 0 }], ['par_invalides', 70, -92, 0, { size: 0.9 }], ['par_garnier', -72, 118, 150, { size: 0.8 }],
    ...[[-22, -8], [18, 6], [2, 16]].map(([x, y]) => ['fountain', ...at(PAR_PK, x, y), 0, { size: 0.6 }]), ['boat_river', 24, -112, 84, { h: 'water', size: 0.9 }], ['boat_river', -20, 14, 142, { h: 'water', size: 0.85 }], ['boat_river', 0, -58, 96, { h: 'water', size: 0.7 }],
  ],
  trees: [...spot(['tree_oak', 'tree_birch'], [[at(PAR_E, 30, 30)], [at(PAR_E, 32, 18)], [at(PAR_E, 32, -20)], [at(PAR_E, 30, -32)], [at(PAR_E, 18, -33)], [at(PAR_E, 18, 32)]].map(q => q[0]), 0.62, 0.8), ...spot(['tree_oak'], [[24, -82], [28, -74], [15, -32], [20, -30], [26, -36], [13, -66]], 0.5, 0.6), ...treesAlong(['tree_oak'], [[58, -70], [82, -70]], 6, 0.5, 0.6), ...treesAlong(['tree_oak'], [[56, -84], [56, -110]], 6.5, 0.5, 0.6), ...treesAlong(['tree_oak'], [[85, -84], [85, -110]], 6.5, 0.5, 0.6)],
  plant: [[2400, (u, v, h, rise, w) => { if (v > 96 && u > -4 && hypot(u - PAR_BUTTE[0], v - PAR_BUTTE[1]) > 46) return noise(u / 18, v / 18, 9) > -0.15 ? sow(w, 0.4, LEAFY, 0.62) : null;
    const p = parPark(u, v); if (p < -2) { const c = Math.cos(40 * D), s = Math.sin(40 * D), x = (u - PAR_PK[0]) * c + (v - PAR_PK[1]) * s, y = -(u - PAR_PK[0]) * s + (v - PAR_PK[1]) * c, a = Math.abs(x) % 30, b = min(Math.abs(y), Math.abs(Math.abs(y) - 14)); return b < 5 && b > 2.4 || Math.abs(x) > 26 ? sow(w, 0.55, [[1, 'tree_oak']], 0.78) : null; }
    if (parLawn(u, v) < -5 && quad(u, v, [-58, -46, 60, 60, -50]) > 0 && Math.abs((u + 58) * 0.643 - (v + 46) * 0.766) > 15) return sow(w, 0.5, [[0.8, 'tree_oak'], [0.2, 'tree_birch']], 0.72); const e = hypot(u - PAR_BUTTE[0], v - PAR_BUTTE[1]); if (e < 30 && e > 18 && !(v < 104 && Math.abs(u - 5) < 9)) return sow(w, 0.6, [[1, 'tree_oak']], 0.62);
    if (hypot(u, v * 0.95) > 154) return sow(w, 0.22, LEAFY, 0.9); return null;
  }]],
  fly: [
    { name: 'Under the iron tower', kind: 'through', room: 9, way: [[-212.2, -163.4, 52.3], [-147.2, -132.9, 39.3], [-112.3, -109.2, 24.8], [-95.1, -87.2, 16.2], [-60.1, -46.8, 10.7], [-35.8, -26.2, 13.5], [-12.8, 4.1, 30.3], [28.8, 38.6, 41.3], [68.7, 59.4, 53.6]] },
    { name: 'Along the Seine past the island', kind: 'between', room: 8, way: [[52, -270, 54], [40, -210, 27.7], [29, -160, 19.9], [17, -118, 17.4], [4, -78, 16.9], [-0.5, -50, 16.9], [-8, -22, 17.9], [-28, 6, 19.9], [-58, 31, 22.9], [-92, 54, 29.9], [-128, 78, 41.6]] },
  ],
};

// ==================== The Forth: the red bridge with its three diamonds, a white one behind it, a fishing village, an abbey on an islet ====================
const FOR_BR = [52, 8, 23.3], FOR_Q = [24, 106, 6], FOR_W = [[-300, 190], [-112, 190], [-108, 150], [-92, 134], [-94, 116], [-112, 96], [-114, 84], [-124, 66], [-128, 40], [-117, 12], [-98, -8], [-80, -22], [-56, -30], [-47, -44], [-56, -55], [-72, -60], [-80, -70], [-79, -84], [-68, -92], [-50, -95], [-36, -97], [-24, -103], [-16, -101], [-6, -112], [-12, -136], [-42, -156], [-110, -176], [-200, -196], [-300, -200]];
const FOR_E = [[172, 78], [164, 62], [176, 48], [200, 42], [222, 28], [262, 30], [276, 80], [262, 140], [220, 178], [170, 176], [152, 158], [156, 140], [176, 126], [170, 104]];
const forW = ringAt(FOR_W), forE = ringAt(FOR_E), forIsle = lineAt([[-8, -88, 9], [8, -86, 13], [22, -84, 9]]), forSpit = lineAt([[-22, -103, 3], [-12, -96, 2.4], [-2, -91, 3]]);
function forLand(u, v, h) {
  const w = -forW(u, v), e = -forE(u, v), n = noise(u / 30, v / 30, 7), m = noise(u / 9, v / 9, 3);
  let q = SEA - 0.2 - min(9, -max(w, e) * 0.16), village = smooth(44, 26, hypot(u + 82, v + 84));
  if (w > -40) { const hill = 6 + 7 * smooth(14, 60, w) + 3 * n + dome(u, v, -160, 80, 60, 9) + dome(u, v, -60, -150, 40, 5); let f = mix(max(hill, min(h, hill + 8)), 4.2 + 0.05 * max(0, -u - 80), village); f = max(f, 26.2 * smooth(26, 12, hypot(u + 152, v + 80))); q = max(q, coast(w, f, u < -118 ? 9 : 4, 12)); }
  if (e > -40) { let f = 7 + 6 * smooth(10, 46, e) + 3 * n + dome(u, v, 226, 120, 60, 14); f = max(f, 26.2 * smooth(24, 13, hypot(u - 226, v - 83))); q = max(q, coast(e, f, 7, 12)); }
  const i = -forIsle(u, v), s = -forSpit(u, v), l = 6.5 - hypot(u - 50, v + 45); if (i > -20) q = max(q, rocky(i, 2.6 + 0.9 * m, 5)); if (s > -16) q = max(q, rocky(s, -0.4 + 0.5 * m, 3)); if (l > -16) q = max(q, rocky(l, 0.6 + 0.4 * m, 4)); return q;
}
const FOR_V1 = [[-40, -107], [-60, -103], [-78, -96.5], [-89, -84], [-90, -70]], FOR_V2 = [[-52, -121], [-76, -114.5], [-96, -101], [-107.5, -82], [-108, -70]], FOR_HOUSES = [['for_house_a', 8.6, 7.6], ['for_house_b', 7, 8.4], ['for_house_c', 10.4, 7.8], ['for_house_a', 8.6, 7.6]];
const FORTH = {
  id: 'forth', pic: 'eu-bridge-forth', name: 'the Forth Bridge', at: [57.142, -2.857], bearing: 300, rim: [[20, -16, 160], [130, 20, 146], [150, 40, 140], [-34, 20, 112], [-60, -100, 92]], fade: 30, wob: 7, top: forLand, drain: true, instead: 190,
  look(u, v, o) {
    green(o, [0.50, 0.66, 0.29]); const w = -forW(u, v), e = -forE(u, v); if (forIsle(u, v) < 6 || forSpit(u, v) < 6 || hypot(u - 50, v + 45) < 14) return paint(o, 'cliff'); if (w < 2 && e < 2) return;
    if (w > 12 && quad(u, v, [-82, -86, 62, 62]) > 0 || e > 14) { o.farm = 0.95; o.c = 0.3; } else if (quad(u, v, [-82, -88, 40, 40]) < 0) paint(o, 'town', 0.6);
  },
  paths: [{ p: [[-34, -104], [-58, -98.6], [-76, -92], [-85, -81.5], [-86, -68], [-93, -48], [-109, -25]], w: 6.5, kind: 'road' }, { ...turnLoop(-109, -25, 122, 8), lay: true }, { p: [[-186, 113.5], [-164, 115], [-140, 113], [-117, 114], at(FOR_Q, -129)], w: 7, kind: 'road', lay: true }, { p: [[-97, -112], [-108, -118], [-134, -124], [-168, -136], [-206, -150]], w: 6.5, kind: 'road' }, { p: [[-44, -113.5], [-68, -108.5], [-88, -98.5], [-98.6, -83], [-99, -70], [-93, -48]], w: 5, kind: 'road', lay: true }, { p: [[-88, -98.5], [-97, -112]], w: 6, kind: 'road', lay: true },
    { p: [at(FOR_Q, 129), [186, 143], [214, 128], [236, 98], [240, 66]], w: 7, kind: 'road', lay: true }, { ...turnLoop(240, 66, -80, 8), lay: true }, { p: [[-142, -76], [-168, -88], [-204, -98]], w: 4.4, kind: 'rail', lay: true }, { p: [[224, 82], [246, 92], [272, 96]], w: 4.4, kind: 'rail', lay: true }],
  build({ set, r }) {
    const o = { r, gap: 0.6, sizes: [0.94, 1.06], tints: ['#ffffff', '#f6e2c8', '#ffffff', '#f0cfa8', '#e9eef0'] };
    row(set, FOR_V1.slice().reverse(), FOR_HOUSES, o); row(set, FOR_V2.slice().reverse(), FOR_HOUSES, { ...o, gap: 1.6 });
    for (const [a, b] of [[[-79.5, -86], [-71, -92.5]], [[-71, -92.5], [-53, -95.2]], [[-79.5, -86], [-80.5, -70]]]) for (const [u, v, t] of along([a, b], 11)) set('quay_wall', u, v, t, { h: SEA, sink: 1.6, size: [0.95, 0.62, 1], room: 0 });
    for (const L of [[[-55, -55], [-44, -57], [-38, -64], [-37, -72]], [[-46, -96], [-38, -92], [-34, -84]]]) for (const [u, v, t] of along(L, 5.6, 2)) set('quay_deck', u, v, t, { h: SEA, sink: 4.4, size: [0.52, 1, 0.42], room: 0 });
  },
  things: [
    ['for_bridge', ...FOR_BR, { h: 'water', sink: 0, room: 0 }], ...[-146, -172, -198].map(x => ['for_approach', ...at(FOR_BR, x), FOR_BR[2], { h: 'water', sink: 0, room: 0 }]), ...[146, 172].map(x => ['for_approach', ...at(FOR_BR, x), FOR_BR[2], { h: 'water', sink: 0, room: 0 }]), ['for_queens', ...FOR_Q, { h: 'water', sink: 0, room: 0 }],
    ...[-184, -172.1, -160.2, -148.3].map((x, i) => [i ? 'train_car' : 'loco_steam', ...at(FOR_BR, x), FOR_BR[2] + 180, { h: SEA + 28.1, sink: 0, room: 0 }]),
    ['for_abbey', 9, -86, 14, { size: 0.92, sink: 0.5 }], ['bos_light', 50, -45, 0, { size: 0.8, sink: 0.3 }], ['buoy', 40, -88, 0, { h: 'water', size: 1.7 }],
    ['boat_fish_a', -66, -78, 30, { h: 'water', size: 0.62 }], ['boat_fish_b', -58, -68, 200, { h: 'water', size: 0.62 }], ['boat_fish_c', -50, -84, 80, { h: 'water', size: 0.62 }], ['boat_fish_a', -16, -58, 150, { h: 'water', size: 0.8 }], ['yacht', 96, -20, 60, { h: 'water' }], ['yacht', 120, -60, 20, { h: 'water', size: 0.9 }],
    ['for_house_c', 222, 60, -20], ['est_barn', 236, 118, 60, { size: 0.8 }],
    ...[[22, -96], [28, -91], [-10, -78], [33, -86], [-24, -110], [-4, -99], [-52, -38], [-46, -52], [-118, 86], [172, 40], [58, -50]].map(([u, v], i) => ['rock_granite_b', u, v, i * 70, { size: 0.55 + 0.12 * (i % 3), h: SEA - 0.5, sink: 0, room: 0 }]),
    ...alongLine('ire_wall', [[-30, -122], [-58, -130], [-90, -128], [-116, -138]], 9, { sink: 0.35, room: 0 }), ...alongLine('ire_wall', [[-120, -96], [-126, -112]], 9, { sink: 0.35, room: 0 }),
  ],
  plant: [[4200, (u, v, h, rise, w) => { const l = max(-forW(u, v), -forE(u, v)); if (l < 11 || rise > 0.5) return null; if (quad(u, v, [-82, -86, 60, 60]) < 0) return w < 0.03 ? ['tree_oak', 0.6] : null; const t = noise(u / 15, v / 15, 12); return t > 0.34 ? sow(w, 0.5, LEAFY, 0.8) : t < -0.34 ? sow(w, 0.4, [[1, 'tree_gorse']], 1.1) : w < 0.02 ? ['tree_oak', 0.8] : null; }]],
  fly: [
    { name: 'Under the red bridge and over the white one', kind: 'under', room: 12, way: [[62, -240, 63.6], [54, -178, 37.6], [38, -114, 25.6], [24, -54, 14.6], [12, -9, 12.6], [1, 38, 17.6], [-9, 72, 28.6], [-17, 102, 38.6], [-30, 140, 38], [-56, 178, 51.5], [-98, 206, 59.6]] },
    { name: 'Through the steel diamond', kind: 'through', room: 8, way: [[150, -200, 77.6], [118, -140, 59.6], [86, -72, 46.6], [52, 8, 43.6], [26, 68, 49.6], [6, 116, 75.6], [-6, 160, 85.6]] },
  ],
};

// ==================== The Highlands: a loch that winds between brown and violet hills, a castle on its islet, a curved viaduct with a steam train under a grey pyramid of rock ====================
const HIG_L = [[-320, -92], [-150, -92], [-122, -88], [-92, -80], [-76, -66], [-60, -50], [-40, -35], [-16, -19], [2, 0], [14, 22], [19, 48], [21, 78], [26, 100], [40, 110], [52, 104], [60, 92], [59, 74], [57, 48], [48, 28], [40, 8], [37, -14], [30, -30], [10, -36], [3, -46], [20, -55], [38, -66], [46, -80], [42, -94], [32, -108], [12, -120], [4, -136], [-2, -160], [-8, -260], [320, -260], [320, 340], [-320, 340]];
const higW = ringAt(HIG_L), higIsle = lineAt([[-40, -84, 11], [-26, -86, 17], [-10, -85, 13], [-2, -86, 6]]), HIG_ARC = [30, -40, 118], higOn = a => [HIG_ARC[0] + HIG_ARC[2] * Math.cos(a * D), HIG_ARC[1] + HIG_ARC[2] * Math.sin(a * D)], HIG_BAYS = [122.8, 110.2, 97.6, 85, 72.4, 59.8, 47.2, 34.6], HIG_RAIL = 26, higEndL = higOn(129.2), higEndR = higOn(28.2);
const higGap = lineAt([[42, 84, 13], [54, 116, 15], [80, 148, 17], [124, 184, 24]]);
const HIG_HILLS = [[-136, 40, 88, 68], [-58, 124, 74, 42], [-152, -44, 62, 30], [-88, 2, 40, 14], [148, 40, 74, 44], [126, -80, 58, 38], [70, -128, 54, 20], [150, -150, 70, 24]];
function higLand(u, v, h) {
  const w = -higW(u, v), n = noise(u / 34, v / 34, 15), m = noise(u / 10, v / 10, 6), f = fbm(u / 46, v / 46, 8, 3); let hill = 0, sum = 0;
  for (const [a, b, r, H] of HIG_HILLS) { const e = hypot(u - a, v - b) / r; if (e < 1) { const q = H * (1 - e * e) ** 1.35 * (1 + 0.28 * f); hill = max(hill, q); sum += q; } } hill += 0.22 * (sum - hill); if (hill > 9) hill += 4.6 * smooth(-0.1, 0.35, noise(u / 19, v / 27, 33)) * smooth(9, 22, hill);   // crags: steps in the slopes
  const x = u - 12, y = v - 156, a = Math.atan2(y, x), d = hypot(x, y) * (1 + 0.10 * Math.cos(5 * a + 0.8) + 0.07 * Math.cos(3 * a - 1) + 0.05 * m), k = max(0, 1 - d / 104); hill = max(hill, 108 * k ** 1.15 * (1 - 0.1 * smooth(0.15, 0, Math.abs((d % 17) / 17 - 0.5)) * k));
  let q = 4.4 + 2 * n + 0.6 * m + hill * smooth(2, 34, w + 6 * smooth(20, 60, hill)); q = max(q, 6 + 3.4 * m * smooth(26, 8, hypot(u - 14, v + 45)) * smooth(26, 8, hypot(u - 14, v + 45)));
  for (const [e, l] of [[higEndL, -1], [higEndR, 1]]) { const c = hypot(u - e[0] - 14 * l, v - e[1] + (l > 0 ? 9 : 8)); q = mix(q, max(q, HIG_RAIL - 0.6), smooth(30, 13, c)); q = mix(q, min(q, HIG_RAIL - 0.6), smooth(18, 9, c)); }
  const vis = Math.abs(hypot(u - HIG_ARC[0], v - HIG_ARC[1]) - HIG_ARC[2]), an = Math.atan2(v - HIG_ARC[1], u - HIG_ARC[0]) / D; if (an > 34 && an < 124) q = min(q, mix(9 + 6 * smooth(20, 40, Math.abs(an - 85)), 999, smooth(12, 34, vis)));
  q = min(q, 5.4 + 0.8 * n + 100 * smooth(2, 62, higGap(u, v)));   // the loch's way out to the sea: planes leave the viaduct here
  q = coast(w, q, 5, 9); const i = -higIsle(u, v); if (i > -20) q = max(q, rocky(i, 3 + 0.5 * m, 5)); return q;
}
const HIGHLANDS = {
  id: 'highlands', pic: 'eu-nat-highlands', name: 'the Highlands', at: [57.483, -5.608], bearing: 40, rim: [[0, -24, 160], [-20, 88, 126], [-56, 60, 150], [-40, -60, 140]], fade: 34, wob: 8, top: higLand, drain: true, instead: 170, kind: 0.8, water: 'deep',
  look(u, v, o) {
    green(o, [0.55, 0.60, 0.30]); const w = -higW(u, v), i = higIsle(u, v); o.water = 4; o.w = 0.6; if (i < 6) return paint(o, 'cliff', 0.9); if (w < -4) return paint(o, 'sandbar', 0.12); if (w < 8) return paint(o, 'gravel', 0.9); o.col = [0.56, 0.55, 0.29];
    const field = max(smooth(18, 8, quad(u, v, [-26, 12, 40, 44, 40])), smooth(18, 6, quad(u, v, [70, -64, 34, 34, -10])), smooth(16, 6, quad(u, v, [84, 24, 40, 40, 30]))); if (field > 0.5) { o.rock = 0; o.col = [0.48, 0.65, 0.27]; return; } const d = hypot(u - 12, v - 156); if (d < 62) { o.col = [0.50, 0.52, 0.34]; paint(o, 'greywall', smooth(70, 44, d)); } else paint(o, 'moor', 0.92);
  },
  falls: [{ p: [[-118, -46], [-110, -56], [-102, -66], [-95, -77]], w: 2.4, mist: 0.6 }],
  paths: [{ p: [higOn(129.4), [-58, 44], [-96, 40], [-146, 34], [-196, 26]], w: 4.4, kind: 'rail' }, { p: [higOn(28), [141, -4], [150, -44], [168, -84], [190, -130]], w: 4.4, kind: 'rail' }, { p: [[39.5, -104.2], [52, -96], [60, -80], [84, -52], [92, -20], [84, 14], [98, 44], [110, 60]], w: 2.6, kind: 'foot', lay: true }, { p: [[-44, 24], [-30, 4], [-12, -8]], w: 2.4, kind: 'foot', lay: true }],
  build({ set }) { for (const a of HIG_BAYS) { const [u, v] = higOn(a); set('hig_arch', u, v, a - 90, { h: HIG_RAIL - 28, sink: 0, room: 0, size: [1.012, 1, 1] }); } [97, 90.9, 85.1, 79.3, 73.5].forEach((a, i) => { const [u, v] = higOn(a); set(i ? 'train_car' : 'loco_steam', u, v, a - 90 + 180, { h: HIG_RAIL + 0.1, sink: 0, room: 0 }); }); },
  things: [
    ['hig_castle', -26, -86, 6, { size: 0.92, h: 2.6, sink: 0 }], ['hig_bridge', 15, -95.6, -19, { size: [0.8, 1, 1], h: 'water', sink: 0, room: 0 }], ['hig_keep', 24, -46, 20, { size: 0.9, sink: 0.4 }], ['hig_croft', 74, -66, -20, { size: 0.95 }], ['hig_byre', 88, -58, 30, { size: 0.8 }], ['hig_croft', -34, 14, 30, { size: 0.9 }], ['hig_croft', -20, 22, 24, { size: 0.85 }], ['hig_croft', 86, 28, -30, { size: 0.85 }],
    ...[[[54, -84], [56, -70], [54, -52], [66, -44], [90, -44]], [[56, -68], [96, -72]], [[-52, -4], [-34, -10], [-14, 2]], [[-46, 30], [-24, 36], [-6, 20]], [[-34, -10], [-24, 36]].map(([u, v]) => [u + 14, v]), [[64, 12], [84, 6], [104, 14]], [[84, 6], [88, 44]]].flatMap(L => alongLine('ire_wall', L, 9, { sink: 0.35, room: 0 })),
    ...[[-52, -92], [-44, -98], [-12, -101], [4, -80], [0, -118], [8, -108], [-64, -48], [-84, -78], [6, -34], [2, -40], [44, -90], [-60, -110]].map(([u, v], i) => ['rock_granite_b', u, v, i * 70, { size: 0.6 + 0.14 * (i % 3), h: SEA - 0.5, sink: 0, room: 0, tint: '#b9b6b0' }]), ['yacht', -66, -112, 30, { h: 'water', size: 0.8 }],
  ],
  trees: [...spot(['tree_red_pine'], [[30, -112, 1.05], [36, -118, 0.95], [44, -106, 0.85], [22, -36, 0.7], [44, -34, 0.8], [50, -38, 0.75], [8, -44, 0.6]]), ...spot(['tree_birch'], [[62, -92], [66, -96], [70, -90], [74, -95], [78, -88], [-14, -78], [-8, -92], [-6, -80]], 0.6, 0.85)],
  plant: [[6400, (u, v, h, rise, w) => {
    const l = -higW(u, v); if (l < 6 || h > 46 || rise > 0.6) return null; const t = noise(u / 20, v / 20, 31), s = noise(u / 13, v / 13, 8); if (max(-quad(u, v, [-26, 12, 40, 44, 40]), -quad(u, v, [70, -64, 34, 34, -10]), -quad(u, v, [84, 24, 40, 40, 30])) > 0) return w < 0.02 ? ['tree_oak', 0.6] : null;
    if (u < -50 && v < 10 && l < 46 && l > 6) return t > -0.1 ? sow(w, 0.5, [[0.6, 'tree_fir'], [0.4, 'tree_pine']], 0.75) : sow(w, 0.42, [[1, 'tree_birch']], 0.7); if (l < 24 && s > 0.05) return sow(w, 0.4, [[0.6, 'tree_birch'], [0.4, 'tree_oak']], 0.7);
    if (t > 0.42 && h < 30) return sow(w, 0.42, [[0.7, 'tree_fir'], [0.3, 'tree_birch']], 0.72); if (s > 0.18) return sow(w, 0.4, [[0.86, 'tree_heather'], [0.14, 'tree_shrub']], 1.1); return w < 0.012 ? ['tree_boulders', 0.9] : null;
  }]],
  fly: [
    { name: 'Up the loch and under the viaduct', kind: 'under', room: 9, way: [[-110, -240, 51.6], [-86, -170, 27.6], [-66, -116, 15.6], [-48, -66, 13.6], [-20, -38, 13.1], [8, -16, 12.6], [26, 14, 12.1], [36, 48, 12.1], [41, 84, 12.6], [52, 116, 12.2], [76, 148, 29.6], [112, 180, 45.6], [150, 210, 59.6]] },
    { name: 'Round the island castle', kind: 'round', room: 9, way: [[121, -262.5, 63.3], [69.6, -200.5, 46.5], [24.2, -172, 36.4], [-45.3, -162.9, 29.5], [-85.9, -130.8, 29.5], [-98.5, -81.3, 29.8], [-81.2, -37.7, 18], [-45.2, -13, 24], [1.2, -8.1, 35.8], [37.2, 1.3, 44.6], [79.1, 34.7, 41.4], [100, 85.3, 65.9]] },
  ],
};

// ==================== The Cliffs of Moher: headland behind headland of dark level beds, a tower on the edge, a stack in the surf, an arch, a harbour behind ====================
const MOH_C = [[70, -300], [40, -190], [30, -160], [30, -140], [45, -130], [55, -118], [47, -104], [41, -92], [36, -80], [14, -73], [-8, -70], [-27, -63], [-35, -49], [-31, -34], [-19, -22], [-6, -8], [4, 8], [20, 22], [30, 40], [36, 58], [44, 76], [56, 80], [70, 72], [88, 72], [101, 84], [102, 98], [92, 109], [74, 112], [60, 108], [46, 120], [30, 133], [16, 148], [11, 170], [24, 200], [30, 260], [320, 300], [320, -300]];
const mohC = ringAt(MOH_C), mohLedge = ringAt([[-12, -86], [6, -94], [28, -95], [44, -94], [48, -78], [10, -64], [-10, -68]]), MOH_BAY = [80, 91], MOH_ARCH = [17, 62, -16], MOH_DOL = [88, -88];
// A cliff in two steps: a wall right out of the sea, a ledge of changing width, and a second wall up to the top
const mohStep = (c, top, u, v, m) => { if (c < 0) return SEA - 0.2 - min(9, -c * 0.55); const lh = clamp(18 + 5 * noise(u / 24, v / 24, 8), 11, top - 5), lw = 5.2 * smooth(-0.15, 0.45, noise(u / 17, v / 17, 3)) * smooth(9, 24, hypot(u + 19, v + 43)), a = 3.2 + 1.2 * m; return c < a ? mix(SEA + 0.1, lh, smooth(0, a, c)) : c < a + lw ? lh + 0.16 * (c - a) : mix(lh + 0.16 * lw, top, smooth(0, 4.4 + 1.2 * m, c - a - lw)); };
const mohGreen = (u, v) => smooth(1, 0.55, hypot((u - 47) / 20, (v + 84) / 15));   // one place where the wall has slid down into a green slope
function mohLand(u, v, h) {
  const c = -mohC(u, v), l = -mohLedge(u, v), n = noise(u / 36, v / 36, 5), m = noise(u / 8, v / 8, 13); if (c < -40 && l < -40) return min(h, SEA - 9); const b = hypot(u - MOH_BAY[0], v - MOH_BAY[1]);
  let top = 35 + 5 * smooth(-60, -110, v) + 2.2 * n + 3 * dome(u, v, -16, -42, 40, 1) - 7 * smooth(50, 150, u); top = mix(5, top, smooth(26, 84, b + 14 * smooth(20, -30, u - 40))); if (v > 100) top = max(top, 31 * smooth(74, 36, u + 0.15 * (v - 140)) + 1.5 * n);
  let q = b < 46 && u > 50 && v < 118 && v > 66 ? coast(c, top, 6, 10) : mohStep(c, top, u, v, m); { const k = mohGreen(u, v); if (k > 0 && c > 0) q = mix(q, min(top, SEA + 5 + 1.35 * c + 1.2 * n), k); } q = max(q, rocky(l, 19 + 1.2 * n, 5.5 + m)); { const g = hypot(u - 45, v + 100) - 4; if (g < 12) q = max(q, SEA - 2.4 + 3.7 * smooth(12, 3, g) * (0.7 + 0.5 * m)); } return c > 0 ? mix(q, max(q, h), smooth(110, 170, u)) : q;
}
const MOHER = {
  id: 'moher', pic: 'eu-nat-moher', name: 'the Cliffs of Moher', at: [52.596, -9.742], bearing: 20, rim: [[0, -30, 160], [10, 92, 122], [-30, 40, 130]], fade: 30, wob: 6, top: mohLand, drain: true, instead: 150,
  look(u, v, o) {
    green(o, [0.47, 0.66, 0.27]); const c = -mohC(u, v), l = -mohLedge(u, v), b = hypot(u - MOH_BAY[0], v - MOH_BAY[1]); if (hypot(u - 96, (v + 92) * 0.8) < 27 + 5 * noise(u / 9, v / 9, 2) && c > 9) return paint(o, 'slabs', 0.96);
    if (c < 17 && !(b < 40 && u > 56) || l > -2 && c < 4) return mohGreen(u, v) > 0.45 && c > 1.5 ? undefined : paint(o, 'shale'); if (c > 26 && (v > -30 && u > 30 || u > 96)) { o.farm = 0.9; o.c = 0.35; } o.s = 0;
  },
  paths: [{ p: [[66, -170], [71, -150], [79, -130], [81, -112], [78, -95], [73, -80], [65, -66], [49, -55], [28, -49], [8, -45], [-3, -40], [-1, -31], [12, -18], [26, 0], [38, 15], [50, 38]], w: 2.4, kind: 'foot', lay: true }, { p: [[52, 121], [74, 121.5], [96, 118], [111, 102], [122, 84], [131, 75]], w: 5.5, kind: 'road' }, { p: [[122, 84], [116, 40], [124, 4], [138, -40], [152, -90], [150, -150]], w: 4.5, kind: 'dirt', lay: true }],
  build({ set, r }) { row(set, [[64, 125.4], [76, 125.8], [98, 122]].reverse(), [['hig_croft', 12.6, 6.4], ['for_house_a', 8.8, 7.6], ['hig_croft', 12.6, 6.4]], { r, gap: 2.4, sizes: [0.78, 0.86] }); row(set, [[102, 119], [116, 101], [126, 85]].reverse(), [['hig_croft', 12.6, 6.4], ['for_house_a', 8.8, 7.6]], { r, gap: 2.6, sizes: [0.76, 0.84] }); for (const [u, v, t] of along([[57, 86], [66, 88], [73, 94], [74, 101]], 5.4, 2)) set('quay_deck', u, v, t, { h: SEA, sink: 4.8, size: [0.5, 1, 0.4], room: 0 }); },
  things: [
    ['moh_stack', -74, -66, 20, { h: 'water', sink: 0, room: 0 }], ['moh_arch', ...MOH_ARCH, { h: 'water', sink: 0, room: 0 }], ['moh_tower', -19, -43, 0, { sink: 0.3 }], ['moh_dolmen', ...MOH_DOL, 20, { size: 1.15, sink: 0.2 }], ['ire_cottage', 104, -26, -25], ['hig_croft', 74, 28, 20, { size: 0.9 }], ['hig_byre', 112, -34, 60, { size: 0.7 }],
    ['boat_fish_a', 80, 88, 40, { h: 'water', size: 0.6 }], ['boat_fish_b', 88, 96, 160, { h: 'water', size: 0.6 }], ['boat_fish_c', 82, 103, 90, { h: 'water', size: 0.55 }], ['yacht', -90, 60, 30, { h: 'water' }],
    ...[[-26, -76], [-40, -58], [44, -100], [38, -104], [48, -96], [42, -112], [-6, -92], [30, -102], [34, -150], [-24, -26], [26, 46], [-82, -58], [-66, -74], [10, 140], [4, 166], [-14, -98], [2, -101], [16, -103], [24, -100], [34, -98], [-20, -88], [-18, -78], [-32, -68], [-43, -46], [-38, -38], [-27, -30], [41, -118], [38, -126], [27, -146], [26, -170], [20, 30], [-2, 0], [36, -108]].map(([u, v], i) => ['lava_rock', u, v, i * 70, { size: 0.7 + 0.35 * (i % 4), h: SEA - 0.5, sink: 0, room: 0 }]),
    ...[[[62, -76], [58, -52], [38, -34], [28, -10], [40, 6]], [[58, -52], [92, -58], [130, -52]], [[38, -34], [76, -28], [118, -14]], [[76, -28], [70, 4], [62, 36]], [[40, 6], [70, 4], [112, 14]], [[92, -58], [96, -24]], [[62, 36], [106, 44]], [[66, 134], [70, 154], [110, 150]], [[30, 152], [70, 154]]].flatMap(L => alongLine('ire_wall', L, 9, { sink: 0.35, room: 0 })),
  ],
  plant: [[2600, (u, v, h, rise, w) => { const c = -mohC(u, v); if (c < 14 || rise > 0.4) return null; const t = noise(u / 13, v / 13, 12), b = hypot(u - MOH_BAY[0], v - MOH_BAY[1]); if (u > 92 && v > 20 && t > 0.3) return sow(w, 0.4, [[0.7, 'tree_hawthorn'], [0.3, 'tree_oak']], 0.7); if (b < 60 && v > 118) return w < 0.05 ? ['tree_oak', 0.6] : null; if (u > 78 && t > 0.45) return sow(w, 0.4, [[1, 'tree_hawthorn']], 0.8); return t < -0.45 && u > 60 ? sow(w, 0.25, [[1, 'tree_gorse']], 0.9) : null; }]],
  fly: [
    { name: 'Between the stack and the cliff, and through the arch', kind: 'through', room: 9, way: [[-84, -270, 63.6], [-74.2, -199.5, 43.1], [-61.2, -129.5, 23], [-48.9, -66.4, 14.2], [-36.5, -17.9, 14.2], [-10.7, 25.4, 13.6], [11.4, 63.2, 12.4], [15.6, 97.8, 12.8], [3.2, 130.9, 24.3], [-23.9, 155.6, 41.7], [-67.3, 169.4, 48.8]] },
  ],
};

// ==================== Étretat: white cliffs with three gates and a needle, a grey beach, a small town of slate roofs in the gap between them ====================
const ETR_C = [[-50, 340], [-58, 230], [-66, 176], [-58, 146], [-61, 131], [-58, 116], [-50, 92], [-44, 62], [-38, 34], [-31, 8], [-25, -14], [-18, -27], [-4, -30], [8, -26], [20, -30], [40, -56], [50, -72], [54, -84], [57, -97], [52, -114], [46, -132], [42, -160], [46, -220], [52, -320], [340, -320], [340, 340]];
const etrC = ringAt(ETR_C), etrBeach = lineAt([[-22, -34, 1], [-6, -40, 9], [6, -46, 13], [18, -62, 15], [30, -78, 15], [42, -96, 13], [42, -116, 9], [36, -138, 6], [36, -164, 2]]), etrTown = lineAt([[14, -46, 20], [36, -22, 24], [62, 6, 24], [92, 38, 20], [124, 60, 16], [164, 58, 14], [206, 44, 12]]);
const ETR_A = [-43, -31, 20], ETR_B = [-85, 128, 8], ETR_D = [40, -106, -3], ETR_ST = [[22, -46], [42, -20], [64, 6], [92, 38], [124, 60], [162, 58], [202, 44]];
function etrLand(u, v, h) {
  const c = -etrC(u, v), b = -etrBeach(u, v), t = etrTown(u, v), n = noise(u / 40, v / 40, 11), m = noise(u / 9, v / 9, 4); if (c < -40 && b < -40) return min(h, SEA - 5);
  let q = 35 + 2.4 * n - 9 * smooth(40, 150, u) * smooth(-120, 40, v); q *= mix(1, 0.3, smooth(64, 124, u * 0.69 + v * 0.72)); q = mix(4 + 5 * clamp(etrTown.t - 0.25, 0, 1), q, smooth(0, 38, t)); q = rocky(c, q, 7 + 1.4 * m);
  q = max(q, b > 0 ? SEA + 0.05 + min(5.6, b * 0.30) : SEA - 0.15 - min(5, -b * 0.13)); return c > 0 ? mix(q, max(q, h), smooth(140, 190, hypot(u * 0.9, v))) : q;
}
const ETRETAT = {
  id: 'etretat', pic: 'eu-nat-etretat', name: 'Étretat', at: [48.692, -3.782], bearing: 60, rim: [[0, -30, 165], [-40, 86, 112], [60, -90, 130], [58, 20, 92]], fade: 32, wob: 6, top: etrLand, drain: true, instead: 170, water: 'turquoise',
  look(u, v, o) {
    green(o, [0.53, 0.70, 0.29]); const c = -etrC(u, v), t = etrTown(u, v), b = -etrBeach(u, v); if (b > -4 && c < 1.5) return paint(o, 'gravel', 0.95); if (t < 1 && u < 118) return paint(o, 'town', 0.85); if (c < 17) return paint(o, 'chalk');
    if (quad(u, v, [128, -96, 40, 50, 20]) < 0 || quad(u, v, [-10, 96, 34, 40, 10]) < 0) return paint(o, 'wheat'); if (quad(u, v, [106, -34, 56, 40, 30]) < 0) return paint(o, 'lawn'); if (hypot(u - 14, v - 26) < 34) { o.wood = 0.9; return; } if (v > 60 || u > 120) { o.farm = 0.85; o.c = 0.4; }
  },
  paths: [{ p: ETR_ST, w: 6, kind: 'road', lay: true }, { p: [[42, -20], [30, -4], [38, 16], [64, 6]], w: 4.5, kind: 'road', lay: true }, { p: [[36, -28], [58, -40], [82, -16], [64, 6]], w: 4.5, kind: 'road', lay: true },
    { p: [[58, -40], [78, -56], [72, -78], [70, -104], [62, -132], [60, -176]], w: 2.6, kind: 'foot', lay: true }, { p: [[72, -78], [98, -84], [124, -66], [150, -62]], w: 3, kind: 'foot', lay: true }, { p: [[38, 16], [22, 24], [4, 22], [-12, 14], [-18, 36], [-30, 72], [-36, 110], [-44, 140]], w: 2.4, kind: 'foot', lay: true }],
  paving: [{ line: [[1, -32], [14, -40.5], [26, -52], [37, -65]], from: -3.4, to: 2.4, color: '#d9d0bf', free: false }, { line: [[1, -32], [14, -40.5], [26, -52], [37, -65]], wall: [0.5, 5.2], at: 2.8, wide: 0.9, color: '#b7ae9d', cap: '#e2dac8' }],
  build({ set, r }) {
    const H = [['etr_house_a', 8.3, 8.4], ['etr_house_b', 9.7, 8], ['etr_house_c', 9.1, 8]], o = { r, gap: 0.3, sizes: [0.9, 1.02], sink: 0.6, tints: ['#ffffff', '#fff0dc', '#f3e0d0', '#ffffff'] };
    row(set, [[7, -28.4], [18.6, -37.2]], H, o); row(set, [[25.6, -44.4], [44, -61.6]], H, o); const S = ETR_ST.slice(0, 4), a = [[29, -37.6], ...S.slice(1)], up = beside(a, 3.8), dn = beside(a, -3.8).reverse(); row(set, up.reverse(), H, o); row(set, dn, H, o);
    row(set, beside([[41, -16], [31, -4], [38, 14]], 3.4).reverse(), H, { ...o, gap: 2 }); row(set, beside([[44, -34], [57, -36], [78, -16]], 3.4).reverse(), H, { ...o, gap: 1.5 });
    for (let i = 0; i < 9; i++) { const k = i / 8, u = 1 + 22 * k + 3 * (i % 2), v = -42 - 26 * k - 2 * (i % 2); set(['boat_fish_a', 'boat_lobster', 'boat_fish_c', 'canoe'][i % 4], u, v, 40 + i * 11, { size: i % 4 === 3 ? 0.9 : 0.5, sink: 0.25, room: 0 }); }
  },
  things: [
    ['etr_needle', -73, -67, 15, { h: 'water', sink: 0, room: 0 }], ['etr_arch', ...ETR_A, { h: 'water', sink: 0, room: 0 }], ['etr_arch_b', ...ETR_B, { h: 'water', sink: 0, room: 0 }], ['etr_arch_b', ...ETR_D, { h: 'water', sink: 0, room: 0, size: [0.96, 0.84, 1] }], ['etr_chapel', 67, -67, 20, { sink: 0.4 }], ['etr_farm', 88, -112, -24, { sink: 0.4 }], ['etr_farm', 112, -66, -30, { size: 0.95, sink: 0.4 }], ['etr_farm', 4, 72, 20, { size: 0.9, sink: 0.4 }], ['etr_house_b', 120, 10, -30],
    ...[[22, -86], [28, -100], [-28, -44], [-62, -50], [-80, -60], [-66, -76], [30, -126], [-98, 122], [-26, 0], [-40, 60]].map(([u, v], i) => ['rock_granite_b', u, v, i * 70, { size: 0.45 + 0.14 * (i % 3), h: SEA - 0.5, sink: 0, room: 0, tint: '#e6e0cf' }]), ['yacht', -40, -112, 40, { h: 'water', size: 0.9 }], ['yacht', -130, 20, 10, { h: 'water', size: 0.9 }],
    ...alongLine('fence', [[76, -100], [74, -128], [98, -136], [106, -112]], 5.05, { sink: 0.1, room: 0 }),
  ],
  trees: [...[0, 1, 2].flatMap(i => [0, 1, 2, 3].map(j => ['tree_almond', 80 + j * 6.4 + i * 1.4, -132 + i * 6.6 + j * 1.2, 0.72 + 0.05 * ((i + j) % 3), i * 70 + j * 40])), ...spot(['tree_oak'], [[84, -60], [94, -50], [62, -52], [104, -56], [120, -52], [112, -90], [126, -114], [70, -90], [98, -20], [110, -14]], 0.7, 0.95)],
  plant: [[4600, (u, v, h, rise, w) => { const c = -etrC(u, v), t = etrTown(u, v); if (c < 11 || rise > 0.55) return null; if (hypot(u - 14, (v - 26) * 0.9) < 33 && t > 4) return sow(w, 0.72, [[0.85, 'tree_oak'], [0.15, 'tree_birch']], 0.85); if (t < 3) return null; if (t < 26 && v > -30) return sow(w, 0.3, LEAFY, 0.75); const s = noise(u / 16, v / 16, 9); if (v > 50 || u > 124) return s > 0.3 ? sow(w, 0.5, LEAFY, 0.85) : null; return c < 24 && s < -0.3 ? sow(w, 0.16, [[1, 'tree_gorse']], 0.7) : null; }]],
  fly: [
    { name: 'Past the needle through two white gates', kind: 'through', room: 9, way: [[-6, -240, 61.6], [-14, -180, 41.6], [-23, -120, 22.6], [-35, -70, 14.6], [-47.2, -32.5, 13.6], [-58, 0, 13.6], [-69, 42, 13.6], [-79, 86, 13.1], [-87, 127.8, 12.6], [-94, 172, 19.6], [-108, 226, 41.6]] },
    { name: 'Down the valley and out through the near gate', kind: 'through', room: 8, way: [[166, 120, 70.4], [122.2, 72, 52.8], [86.7, 23.9, 36.8], [51.2, -23.3, 33.5], [40, -57.5, 21.6], [37.1, -105.3, 8.8], [32.3, -153, 16.4], [13.3, -187.2, 27.2], [-20, -230, 47.6]] },
  ],
};

// ==================== Stonehenge: the ring on its rise, a white horse on the hill, a thatched village by the young Thames, wheat with rings in it ====================
const STO_C = [-58, -28], STO_T = 14, STO_HILL = [-72, 160], stoStream = lineAt([[128, -92], [112, -84], [98, -71], [87, -50], [76, -28], [62, -8], [49, 12], [51, 36], [70, 58], [92, 78], [104, 105]]);
const STO_MOUNDS = [[48, -108, 12, 4.6], [74, -100, 15, 6], [-150, 52, 12, 4.4], [-168, 40, 11, 4], [-146, 78, 11, 4], [-128, 96, 12, 4.4], [-106, 82, 10, 3.6]];
function stoLand(u, v, h) {
  const n = noise(u / 44, v / 44, 21), e = hypot(u - STO_C[0], v - STO_C[1]), r = hypot(u - STO_HILL[0], (v - STO_HILL[1]) * 1.04), s = stoStream(u, v);
  let q = 7.5 + 1.8 * n + 5 * dome(u, v, -10, -120, 90, 1) + 34 * smooth(100, 12, r) + dome(u, v, -168, 112, 84, 22) + dome(u, v, 44, 138, 70, 13) + dome(u, v, 150, -110, 60, 7);
  q = mix(q, 9.4, smooth(66, 46, e)); q += 1.3 * max(0, 1 - Math.abs(e - 45.4) / 4) - 2.6 * max(0, 1 - Math.abs(e - 53) / 4.6); for (const [a, b, R1, H] of STO_MOUNDS) q += dome(u, v, a, b, R1, H, 1.1);
  q = mix(3.4 + 0.5 * n, q, smooth(10, 44, s)); q = mix(q, 3.8, smooth(40, 24, hypot((u - 80) * 0.95, v - 26))); q = mix(q, 5 + 0.03 * (u - 110) + 0.4 * n, smooth(12, -4, quad(u, v, [150, 6, 84, 84, 0])));
  return mix(q, h, smooth(150, 200, hypot(u, v)) * (u > 60 ? 1 : 0.5));
}
const STO_ROAD = [[80, 20], [95, -2], [102, -34], [106, -60], [105, -78], [98, -104], [84, -140], [70, -196]];
const STONEHENGE = {
  id: 'stonehenge', pic: 'eu-geo-stonehenge', name: 'Stonehenge', at: [51.458, -3.04], bearing: 60, rim: [[0, -20, 160], [-40, 76, 118], [112, -20, 88]], fade: 32, wob: 7, land: stoLand, drain: true, instead: 160,
  look(u, v, o) {
    green(o, [0.52, 0.69, 0.29]); if (Math.abs(u + 52) < 46 && v > 92 && v < 150) return paint(o, 'downs'); if (quad(u, v, [150, 6, 84, 84, 0]) < 0) return paint(o, 'downs');
    if (quad(u, v, [8, 112, 44, 40, -14]) < 0 || quad(u, v, [62, 104, 46, 34, 10]) < 0) return paint(o, 'wheat');
    if (Math.abs(hypot(u - STO_C[0], v - STO_C[1]) - 53) < 11) return paint(o, 'downs', 0.06);
    if (hypot(u - STO_C[0], v - STO_C[1]) > 60) { const p = max(1 - hypot((u - 34) * 0.8, v + 52) / 36, 1 - hypot(u + 98, (v + 98) * 1.2) / 34, 1 - hypot((u + 36) * 0.8, v + 116) / 30, 1 - hypot(u + 150, v + 36) / 32, 1 - hypot(u + 20, v - 44) / 26); if (p > 0) return paint(o, 'downs', min(1, 0.35 + p)); }
    if (hypot(u - STO_HILL[0], v - STO_HILL[1]) < 20) return paint(o, 'leaves', 0.7); if (u > 100 && v < -50) { o.farm = 0.7; o.c = 0.4; }
  },
  lakes: [{ n: 'the mill pond', level: 2.2, ring: [[122, -98], [130, -104], [140, -100], [141, -90], [133, -84], [124, -87]] }],
  rivers: [{ n: 'the Thames', p: [[130, -93, 3.5, 2.2], [112, -84, 3.6, 2.1], [98, -71, 3.8, 2], [87, -50, 4, 1.8], [76, -28, 4.2, 1.6], [62, -8, 4.4, 1.4], [49, 12, 4.6, 1.2], [51, 36, 5, 1], [70, 58, 5.6, 0.7], [92, 78, 6.6, 0.3], [103, 92, 7.4, 0], [104, 105, 8, -0.1]] }],
  paths: [{ p: [[119, 42], [111, 20], [106, 0], [102, -34]], w: 5.5, kind: 'road', lay: true }, { p: STO_ROAD, w: 5, kind: 'dirt', bridge: { kind: 'stone', tone: 'grey', rise: 0.06 } }, { p: [[80, 20], [62, 18], [34, 12], [0, 0], [-10, -8]], w: 3, kind: 'foot', lay: true, bridge: { kind: 'stone', tone: 'grey', rise: 0.06 } }, { p: [[80, 20], [76, 38], [58, 40]], w: 3, kind: 'foot', lay: true }, { p: [[111, 20], [103, 40], [86, 44], [76, 38]], w: 3, kind: 'foot', lay: true },
    { p: [[-106, -26], [-140, -24], [-206, -20]], w: 1.5, kind: 'foot', lay: true }, { p: [[-78, -74], [-86, -112], [-112, -170]], w: 1.5, kind: 'foot', lay: true }, { p: [[-46, -78], [-30, -72], [-10, -94], [2, -120], [6, -190]], w: 1.5, kind: 'foot', lay: true }, { p: [[-92, 10], [-118, 46], [-140, 100], [-170, 150]], w: 1.5, kind: 'foot', lay: true },],
  things: [
    ['sto_henge', ...STO_C, STO_T, { sink: 0.1, room: 0 }], ['henge_church', 92, 33, 8, { sink: 0.2 }], ['sto_cottage_c', 82, 6, 24], ['sto_cottage_a', 68, 28, -12], ['sto_cottage_b', 64, 46, 10], ['sto_cottage_a', 78, 50, -6], ['sto_cottage_b', 70, 10, 30], ['sto_cottage_a', 86, -16, 70], ['sto_cottage_a', 98, 50, -12], ['sto_cottage_b', 110, 44, -40], ['sto_cottage_c', 60, 28, 60, { size: 0.9 }], ['est_barn', 118, -48, 60, { size: 0.7 }],
    ...[[-104, -12, 1], [-98, -56, 0.9], [-24, -62, 1.4], [-14, -40, 1.1], [-12, -20, 1.3], [-86, -70, 0.9]].map(([u, v, s], i) => ['rock_granite_b', u, v, i * 80, { size: [s, s * 0.45, s * 0.8], tint: '#b8b5ac' }]),
    ...alongLine('fence', [[72, 0], [78, -6], [90, -4]], 5.05, { sink: 0.1, room: 0 }),
  ],
  trees: [...spot(['tree_oak'], [[110, -100], [122, -112], [116, -88], [116, 10], [88, 58], [60, 58], [100, 16], [74, 60], [108, 56]], 0.8, 1.1)],
  plant: [[5200, (u, v, h, rise, w) => {
    const e = hypot(u - STO_C[0], v - STO_C[1]), r = hypot(u - STO_HILL[0], v - STO_HILL[1]), s = stoStream(u, v); if (e < 78 || quad(u, v, [150, 6, 88, 88]) < 0 || quad(u, v, [8, 112, 48, 44, -14]) < 0 || quad(u, v, [62, 104, 50, 38, 10]) < 0) return null; if (r < 17) return sow(w, 0.95, [[1, 'tree_oak']], 1.05);
    if (hypot(u + 170, v - 114) < 16) return sow(w, 0.8, [[1, 'tree_oak']], 0.95); if (r < 74 || hypot((u - 82) * 0.9, v - 26) < 38) return null; if (v > 74 && u > -14 && u < 90) return w < 0.1 ? ['tree_oak', 0.8] : null; const t = noise(u / 15, v / 15, 14); if (s > 5 && s < 14) return w < 0.05 ? ['tree_oak', 0.75] : null; return v < 20 && u < 96 ? (w < 0.004 ? ['tree_hawthorn', 0.75] : null) : t > 0.6 ? sow(w, 0.5, LEAFY, 0.85) : w < 0.006 ? ['tree_hawthorn', 0.8] : null;
  }]],
  fly: [
    { name: 'Through the great stone gate', kind: 'through', room: 8, way: [[2, -268, 77.6], [-10.7, -217, 67.6], [-25.8, -157, 52.2], [-33.9, -91, 41.8], [-59, -23.6, 8.5], [-67.8, 19.4, 10.3], [-84, 64.1, 27], [-125, 103.2, 26.7], [-175.9, 115.8, 57.5]] },
    { name: 'Round the ring', kind: 'round', room: 12, way: [[69.7, -209.7, 45.8], [32.2, -139.7, 20.1], [21, -81.4, 22.7], [19.6, -11.2, 20.6], [-14.2, 38.9, 22.4], [-63.4, 54.2, 26.8], [-113.4, 33.6, 24.1], [-141.4, -16.9, 24.5], [-130.5, -78, 25], [-88, -115.1, 25.2], [-27.5, -126.6, 26.2]] },
  ],
};

// ==================== The Giant's Causeway: tongues of six-sided stones, an organ of basalt, a ruined castle on its rock, a white sea arch, a rope bridge ====================
const GIA_C = [[24, -300], [30, -200], [34, -160], [40, -134], [42, -118], [58, -104], [60, -92], [50, -82], [30, -72], [10, -63], [-5, -55], [-13, -43], [-15, -30], [-13, -16], [-8, -2], [2, 12], [16, 26], [30, 38], [26, 46], [8, 47], [-9, 49], [-12, 62], [-2, 74], [0, 86], [-10, 98], [-28, 105], [-37, 115], [-36, 128], [-22, 138], [10, 142], [36, 132], [52, 112], [58, 96], [54, 84], [62, 74], [76, 74], [86, 84], [86, 100], [100, 122], [140, 128], [170, 100], [176, 40], [170, -20], [180, -80], [200, -160], [220, -300]];
const giaC = ringAt(GIA_C), GIA_ROCK = [-57, -28], GIA_ISLE = [-107, 132], GIA_ROPE = [-66, 126, -9], GIA_ARCH = [-36, 52, 4], GIA_B = [-24, -29.5, -2];
const GIA_T = [[[16, -86, 8], [-6, -86, 9], [-24, -83, 9], [-40, -76, 8], [-56, -73, 5]], [[14, -98, 8], [-4, -96, 8], [-22, -98, 7], [-40, -103, 6], [-56, -107, 5], [-70, -109, 3]], [[-60, -90, 4], [-72, -92, 5], [-84, -95, 3]]], giaT = GIA_T.map(lineAt), giaBeach = lineAt([[-22, -44, 5], [-14, -58, 7], [0, -74, 9], [18, -88, 12], [28, -106, 12], [26, -136, 9], [22, -180, 8]]), giaSkirt = lineAt([[-4, -62], [16, -72], [40, -84], [48, -98], [40, -112]]), giaPorts = [[-6, 80], [70, 88]];
function giaLand(u, v, h) {
  const c = -giaC(u, v), n = noise(u / 40, v / 40, 17), m = noise(u / 8, v / 8, 5), tong = min(...giaT.map(f => f(u, v))), b = -giaBeach(u, v), k = giaSkirt(u, v); if (c < -46 && tong > 40 && hypot(u - GIA_ROCK[0], v - GIA_ROCK[1]) > 60 && hypot(u - GIA_ISLE[0], v - GIA_ISLE[1]) > 50) return min(h, SEA - 8);
  let top = 27 + 5 * smooth(-60, -120, v) + 2.4 * n - 9 * smooth(60, 160, u) - 4 * smooth(20, 100, v) + dome(u, v, 120, -4, 60, 7); for (const [a, e] of giaPorts) top = mix(4, top, smooth(17, a < 0 ? 40 : 62, hypot(u - a, v - e))); top = max(top, 22 * smooth(26, 14, hypot(u + 24, v - 122)));
  const port = giaPorts.some(([a, e]) => hypot(u - a, v - e) < 30); let q = port || u > 140 ? coast(c, top, 5, 12) : rocky(c, top, 6.5 + 1.8 * m);
  q = max(q, SEA + 0.1 + min(4.4, b * 0.34) * (b > 0 ? 1 : 0.5)); if (c < 9 && b > -8) q = max(q, 11 * smooth(15, 0, k) * (0.8 + 0.3 * m));
  q = max(q, SEA - 0.1 + (tong < 0 ? 0.6 + min(2.4, -tong * 0.36) : -min(9, tong * 0.4)) + 0.3 * m);
  const x = hypot((u - GIA_ROCK[0]) / 1.45, v - GIA_ROCK[1]) + 2.2 * m; q = max(q, x < 27 ? mix(SEA - 1, 17, smooth(25, 15.5, x)) : -99); const i = 17 - hypot(u - GIA_ISLE[0], v - GIA_ISLE[1]) + 2 * m; q = max(q, i > -10 ? rocky(i, 22, 7) : -99);
  return c > 0 ? mix(q, max(q, h), smooth(-130, -190, v)) : q;
}
const CAUSEWAY = {
  id: 'giantscauseway', pic: 'eu-geo-giantscauseway', name: "the Giant's Causeway", at: [55.307, -6.173], bearing: 60, rim: [[10, -10, 170], [60, 26, 140], [-56, 40, 130]], fade: 32, wob: 7, top: giaLand, drain: true, instead: 160, kind: 0.42,
  look(u, v, o) {
    green(o, [0.50, 0.67, 0.27]); const c = -giaC(u, v), t = min(...giaT.map(f => f(u, v))), b = giaBeach(u, v); if (t < 5) return paint(o, 'causeway'); if (hypot(u - GIA_ROCK[0], v - GIA_ROCK[1]) < 48 && u < -24 || hypot(u - GIA_ISLE[0], v - GIA_ISLE[1]) < 26) return paint(o, 'basalt', 0.95);
    if (b < 3 && c < 7) return paint(o, u < 4 && v > -74 ? 'gravel' : 'causeway', 0.9); if (c < 16 && v > 14 && v < 72 && u < 42) return paint(o, 'chalk'); if (c < 16 && !giaPorts.some(([a, e]) => hypot(u - a, v - e) < 34)) return paint(o, 'basalt', 0.95); if (c > 22 && (u > 84 || v > 0) && !(hypot(u - 70, v - 88) < 40)) { o.farm = 0.92; o.c = 0.35; }
  },
  paths: [{ p: [[30, -200], [46, -146], [56, -124], [72, -100], [70, -80], [48, -60], [20, -48], [2, -36], [0, -20], [6, 0], [24, 16], [40, 40], [46, 62]], w: 2.6, kind: 'foot', lay: true }, { p: [[2, -36], [-9, -29.6]], w: 2.4, kind: 'foot', lay: true }, { p: [[70, -80], [58, -76], [40, -96], [28, -100]], w: 2.2, kind: 'foot', lay: true }, { p: [[46, 62], [30, 66], [14, 72], [10, 88], [-4, 104], [-30, 121]], w: 2.4, kind: 'foot', lay: true },
    { p: [[50, 71], [62, 65], [78, 65], [94, 74], [110, 62], [126, 34], [134, 0], [128, -40], [120, -90], [126, -140], [136, -206]], w: 5.5, kind: 'road' }],
  build({ set, r }) {
    for (const L of GIA_T) { const P = L.map(q => q.slice(0, 2)), all = along(P, 8.6, 3); all.forEach(([u, v, t], i) => { const k = i / all.length; for (const s of L[0][2] > 6 ? [-1, 0.1, 1] : [-0.6, 0.6]) { const a = t * D, d = s * 5.6 + (r() - 0.5) * 2, x = u - Math.sin(a) * d, y = v + Math.cos(a) * d, w = r(), crest = Math.abs(s) < 0.5 && k < 0.75, n = noise(x / 11, y / 11, 7);
      const kind = crest ? (w < 0.42 ? 'gia_cols_d' : w < 0.8 ? 'gia_cols_c' : 'gia_cols_a') : w < 0.42 ? 'gia_cols_b' : w < 0.86 ? 'gia_cols_a' : 'gia_cols_c'; set(kind, x, y, r() * 360, { h: -1.2 - 1.3 * k + 2.2 * n + 1.1 * r() + (crest ? 1.5 : 0), sink: 0, room: 0, size: [0.8 + 0.2 * r(), 0.9 + 0.6 * r(), 0.8 + 0.2 * r()] }); } }); }   // mounds with ochre tops along the middle, low dark steps toward the water
    const W = [['hig_croft', 12.6, 6.4], ['for_house_a', 8.8, 7.6]], o = { r, gap: 1.6, sizes: [0.72, 0.82] }; row(set, [[8, 70], [11, 82], [6, 96]], W, o); row(set, [[50, 74.5], [60, 68.6], [78, 68.6], [92, 78], [95, 94]], W, o);
    for (const L of [[[-14, 62], [-20, 70], [-20, 80]], [[56, 98], [64, 104], [74, 105]]]) for (const [u, v, t] of along(L, 5.4, 2)) set('quay_deck', u, v, t, { h: SEA, sink: 4.8, size: [0.5, 1, 0.4], room: 0 });
  },
  things: [
    ['gia_castle', GIA_ROCK[0], GIA_ROCK[1], 4, { h: 17, sink: 0.2, room: 0 }], ['gia_bridge', ...GIA_B, { h: 17.2, sink: 0, room: 0, size: [0.86, 1, 1] }], ['etr_arch', ...GIA_ARCH, { h: SEA - 1, sink: 0, room: 0, size: [0.96, 0.82, 1] }], ['gia_rope', ...GIA_ROPE, { h: -2, sink: 0, room: 0 }], ['hig_byre', GIA_ISLE[0] - 1, GIA_ISLE[1] + 3, 20, { size: 0.6, tint: '#ffffff' }],
    ['gia_organ', 8, -67.5, -24, { size: [1.02, 1.62, 1], h: 6, sink: 0, room: 0 }], ['gia_organ', 29.5, -77, -24, { size: [1.02, 1.55, 1], h: 6.5, sink: 0, room: 0 }], ['gia_organ', -9, -55, -48, { size: [0.7, 1.4, 0.9], h: 6, sink: 0, room: 0 }], ['gia_chimneys', 47, -101, -20, { h: 6, sink: 0, size: [1, 1.1, 1], room: 0 }],
    ['hig_croft', 104, -46, -24], ['hig_croft', 116, -50, -24, { size: 0.86 }], ['hig_byre', 124, -56, -30, { size: 0.6 }], ['hig_croft', 142, 22, -40], ['hig_croft', 112, 82, 20, { size: 0.9 }],
    ['boat_fish_a', -10, 78, 30, { h: 'water', size: 0.6 }], ['boat_fish_b', -8, 86, 170, { h: 'water', size: 0.55 }], ['boat_fish_c', 68, 88, 70, { h: 'water', size: 0.6 }], ['boat_fish_a', 74, 94, 200, { h: 'water', size: 0.55 }], ['boat_fish_b', 64, 94, 120, { h: 'water', size: 0.55 }], ['yacht', -120, 40, 40, { h: 'water' }],
    ...[[-96, -40], [-90, -8], [-84, -52], [-30, -52], [-36, -8], [-126, 122], [-92, 118], [-76, 44], [10, -114], [16, -124], [2, -108], [20, -140], [-14, -70], [-96, -98], [-130, 142]].map(([u, v], i) => ['lava_rock', u, v, i * 70, { size: 0.7 + 0.3 * (i % 4), h: SEA - 0.5, sink: 0, room: 0 }]),
    ...[[[60, -72], [82, -70], [112, -74]], [[82, -70], [80, -42], [96, -30], [118, -28]], [[80, -42], [52, -34], [34, -20], [30, 0]], [[52, -34], [60, 0], [54, 34]], [[60, 0], [96, 4], [126, 8]], [[96, -30], [96, 4], [90, 40]], [[54, 34], [90, 40], [116, 44]]].flatMap(L => alongLine('ire_wall', L, 9, { sink: 0.35, room: 0 })),
  ],
  plant: [[3600, (u, v, h, rise, w) => { const c = -giaC(u, v); if (c < 12 || h < 3 || rise > 0.45) return null; const t = noise(u / 13, v / 13, 9); if (t > 0.30 && u < 100 && v < 40) return sow(w, 0.5, [[1, 'tree_gorse']], 1.15); if (u > 86 && t < -0.42) return sow(w, 0.45, [[0.6, 'tree_oak'], [0.4, 'tree_hawthorn']], 0.7); return w < 0.008 ? ['tree_boulders', 0.8] : null; }]],
  fly: [
    { name: 'Through the white arch and under the rope bridge', kind: 'through', room: 8, way: [[-50.1, -270.2, 65.7], [-71.8, -193.3, 43], [-86.7, -146.9, 29.6], [-107.6, -69.3, 31.5], [-93.1, -20.1, 25.8], [-56.4, 16, 13.3], [-41.5, 52.4, 11.1], [-46.4, 91.8, 12.6], [-66.3, 126.1, 10.2], [-85.8, 165.4, 15.9], [-130.7, 210, 41.1]] },
  ],
};

// ==================== The Mont-Saint-Michel: the abbey on its rock in the middle of tidal sand, winding channels, a wooden footbridge, a weir, a mill ====================
const MSM_O = [42, 32, 57, 40], MSM_A = [40, 42, 6], msmE = (u, v) => hypot((u - MSM_O[0]) / MSM_O[2], (v - MSM_O[1]) / MSM_O[3]), MSM_ROCK = [-52, 132];
const msmLand = ringAt([[-300, 40], [-190, 24], [-168, -6], [-140, -28], [-112, -44], [-92, -62], [-70, -74], [-52, -82], [-24, -88], [-8, -80], [14, -78], [38, -84], [58, -90], [84, -82], [108, -76], [140, -62], [176, -34], [230, -10], [300, 0], [300, -300], [-300, -300]]);
const MSM_LOIRE = [[1, -185, 13, 2.16, 0], [-30, -173, 13, 2.14, 0], [-56, -160, 14, 2.12, 0], [-78, -152, 13, 2.1, 0], [-111, -151, 13, 2.08, 0]], MSM_UP = [[-52, -160, 13, 2.12, 0], [-56, -140, 18, 2.11, 0], [-50, -118, 22, 2.1, 0], [-41.5, -96, 25, 2.09, 0]], MSM_MAIN = [[-40, -91.5, 25, -0.6, 1], [-37, -84, 25, -0.8, 0.8], [-29, -76, 22, -1.0, 0], [-8, -62, 17, -1.1], [16, -57, 14, -1.15], [20, -45, 12, -1.2], [4, -31, 11, -1.2], [-26, -26, 10, -1.22], [-60, -26, 11, -1.25], [-96, -23, 12, -1.28], [-122, -8, 12, -1.3], [-114, 12, 12, -1.32], [-84, 14, 12, -1.34], [-62, 28, 12, -1.36], [-70, 46, 13, -1.38], [-100, 56, 14, -1.4], [-108, 78, 15, -1.42], [-84, 94, 16, -1.45], [-44, 92, 17, -1.48], [-14, 108, 20, -1.52], [12, 124, 24, -1.55], [36, 142, 30, -1.56], [48, 166, 30, -1.56]];
const MSM_RIGHT = [[86, -132, 3.5, 1.6], [76, -112, 4, 1.4], [64, -96, 5, 0.6, 0.4], [66, -78, 7, -1.0, 0.2], [96, -62, 9, -1.15], [134, -48, 11, -1.2], [150, -26, 12, -1.22], [138, -2, 11, -1.25], [118, 16, 10, -1.3], [124, 36, 11, -1.33], [152, 48, 13, -1.4], [176, 74, 16, -1.45], [190, 120, 22, -1.55]], MSM_LINK = [[22, -58, 8, -1.15], [42, -66, 6, -1.16], [70, -69, 7, -1.17]];
function msmTop(u, v, h) {
  const m = -msmLand(u, v), n = noise(u / 30, v / 30, 27), f = noise(u / 13, v / 13, 4), e = msmE(u, v), far = smooth(116, 156, hypot(u * 0.86, v - 10)) * smooth(0, 60, v);
  let q = -0.55 + 0.3 * n + 0.12 * f; q = mix(q, -3.2, far); q = m > 0 ? max(q, -0.4 + 1.9 * smooth(0, 5, m + 3 * f) + 2.6 * smooth(4, 26, m) + 0.7 * n * smooth(10, 40, m)) : q;
  if (e < 1.35) { const d = quad(u, v, [MSM_A[0], MSM_A[1], 56, 32, MSM_A[2]]), t = mix(3.8, 24.5, smooth(27, 2.5, d)) + (v > 48 || u < 6 ? 1.6 * f : 0); q = max(q, mix(q, t, smooth(1.10, 0.98, e))); }
  const r = 15 - hypot((u - MSM_ROCK[0]) * 0.75, v - MSM_ROCK[1]) + 2.5 * f; if (r > -4) q = max(q, -1 + 10 * smooth(-2, 12, r)); return m > 40 ? mix(q, max(q, h), smooth(-150, -200, v)) : q;
}
const MSM_WALL = ringOf(0, 0, 1, 176, 372, 40).map(([x, y]) => [MSM_O[0] + x * MSM_O[2] * 0.985, MSM_O[1] + y * MSM_O[3] * 0.985]), msmArc = (k, a0, a1, dv = 0) => ringOf(0, 0, 1, a0, a1, 30).map(([x, y]) => [MSM_O[0] + x * MSM_O[2] * k, MSM_O[1] + dv + y * MSM_O[3] * k]);
const MSM_FOOT = curve([[-64, -84], [-60, -70], [-51, -50], [-43, -32], [-33, -14], [-17, 5]], 3);
const MSM = {
  id: 'montsaintmichel', pic: 'eu-geo-montsaintmichel', name: 'the Mont-Saint-Michel', at: [48.609, -1.382], bearing: 330, rim: [[0, -24, 166], [40, 0, 160], [-30, 40, 140]], fade: 34, wob: 7, top: msmTop, drain: true, instead: 170, water: 'tidal',
  look(u, v, o) {
    const m = -msmLand(u, v), e = msmE(u, v); green(o, [0.52, 0.67, 0.31]); if (v < -92 && u < 40) { o.water = 3; o.w = 0.5; } if (hypot((u - MSM_ROCK[0]) * 0.75, v - MSM_ROCK[1]) < 20) return paint(o, 'cliff', 0.9); if (e < 1.02) { if (e < 0.97 && v < 26 || u > 72) paint(o, 'town', 0.8); else paint(o, 'granite', 0.9); return; }
    if (m < 3) { o.biome = 'desert'; o.wild = 0; land(o, [0.86, 0.80, 0.68], 1); return paint(o, 'sand', 0.95); } if (m < 40) { const t = noise(u / 22, v / 22, 6); o.col = t > 0.1 ? [0.55, 0.60, 0.33] : [0.50, 0.66, 0.31]; } if (quad(u, v, [-112, -92, 44, 30, 20]) < 0) o.col = [0.66, 0.70, 0.33]; if (v < -110 && u > 50) { o.farm = 0.8; o.c = 0.4; }
  },
  rivers: [{ n: 'the Loire', p: MSM_LOIRE }, { n: 'the Couesnon', p: MSM_UP }, { n: 'the Couesnon', p: MSM_MAIN }, { n: 'a tidal channel', p: MSM_RIGHT }, { n: 'a tidal channel', p: MSM_LINK }],
  paths: [{ p: [at([-41, -94, -13], -28), [-78, -92], [-104, -104], [-140, -120], [-206, -132]], w: 6, kind: 'road' }, { p: [at([-41, -94, -13], 28), [0, -103], [22, -100], [38, -108], [52, -124], [58, -150], [66, -200]], w: 5, kind: 'dirt', lay: true }, { p: [[22, -100], [48, -98], [76, -100], [110, -94], [150, -84], [204, -72]], w: 3.4, kind: 'dirt' }, { p: [[0, -103], [-6, -118], [-4, -140]], w: 2.6, kind: 'foot', lay: true }, { p: [[-70, -88.4], [-65, -85]], w: 3, kind: 'foot', lay: true }, { p: [[0, -103], [-4, -96]], w: 2.4, kind: 'foot', lay: true }],
  build({ set, r }) {
    const H = [['msm_house_a', 8.1, 8], ['msm_house_b', 9.1, 7.6], ['msm_house_c', 7.5, 8]], o = { r, gap: 0.2, sizes: [0.78, 0.92], sink: 1.2, tints: ['#ffffff', '#f4ead8', '#ffffff', '#ead9c4'] };
    row(set, msmArc(0.80, 212, 352), H, o); row(set, msmArc(0.60, 214, 348, 1), H, { ...o, sizes: [0.74, 0.86] }); row(set, msmArc(0.44, 224, 330, 0), H, { ...o, sizes: [0.7, 0.8] });
    along(MSM_WALL, 11.4, 5).forEach(([u, v, t], i) => { set('msm_wall', u, v, t, { h: 0.3, sink: 0, room: 0, size: [1, 0.86, 1] }); if (i % 3 === 0) { const a = (t - 90) * D; set(i % 2 ? 'msm_bastion' : 'msm_tower', u + 5.7 * Math.cos(t * D) + Math.cos(a), v + 5.7 * Math.sin(t * D) + Math.sin(a), t, { h: 0.3, sink: 0, room: 0, size: 0.88 }); } });
    const P = along(MSM_FOOT, 14.6, 7.3); P.forEach(([u, v, t]) => set('msm_bridge', u, v, t, { h: 5.4, sink: 0, room: 0, size: [1.01, 1, 1] }));
    row(set, [[6, -118], [26, -114]], H, { ...o, gap: 2.4, sizes: [0.9, 1], sink: 0.5 }); row(set, [[44, -100], [34, -96.4], [20, -95.4]], H, { ...o, gap: 2.4, sizes: [0.9, 1], sink: 0.5 }); set('msm_house_b', 46, -122, -50, { sink: 0.5 }); set('msm_house_a', 44, -110, -60, { sink: 0.5 });
  },
  things: [
    ['msm_abbey', ...MSM_A, { h: 24.5, sink: 0, room: 0 }], ['msm_weir', -41, -94, -13, { h: -1.4, sink: 0, room: 0, size: [0.96, 1, 1] }], ['msm_mill', -6, -92, 20, { sink: 0.3 }], ['msm_bastion', -14, 14, 0, { h: 0.6, sink: 0 }], ['msm_house_b', -9, 24, -60, { sink: 0.6, size: 0.95 }], ['msm_house_c', -88, -86, 24, { size: 0.9, tint: '#ffffff' }],
    ...[[[-70, -100], [-92, -112], [-126, -124]], [[-84, -76], [-104, -80]], [[-34, -106], [-30, -134], [-10, -142]], [[56, -108], [84, -122], [112, -128]]].flatMap(L => alongLine('ire_wall', L, 9, { sink: 0.35, room: 0 })),
    ...[[-14, 4], [-18, 30], [-6, 46], [8, 66], [30, 74], [60, 74], [84, 64], [96, 48], [-2, 58], [-66, 126], [-40, 136]].map(([u, v], i) => [i % 2 ? 'rock_granite_a' : 'rock_granite_b', u, v, i * 70, { size: 0.6 + 0.14 * (i % 3), sink: 0.7, room: 0, tint: '#c8bda8' }]),
  ],
  trees: [...[0, 1, 2, 3].flatMap(i => [0, 1, 2, 3].map(j => ['tree_almond', -26 + j * 6 + i * 0.8, -138 + i * 7 - j * 1.4, 0.72 + 0.05 * ((i + j) % 3), i * 70 + j * 40])), ...spot(['tree_oak', 'tree_poplar'], [[-100, -84], [-104, -92], [-78, -82], [-120, -88], [8, -88], [30, -86], [52, -104], [56, -114], [14, -124], [32, -122]], 0.6, 0.85)],
  plant: [[3000, (u, v, h, rise, w) => { const e = msmE(u, v), m = -msmLand(u, v); if (e < 0.95) { const d = quad(u, v, [MSM_A[0], MSM_A[1], 58, 34, MSM_A[2]]); return d > 1.5 && (d < 9 || u < 14 || v > 50) ? sow(w, 0.55, [[0.8, 'tree_oak'], [0.2, 'tree_pine']], 0.55) : null; } if (m < 24 || rise > 0.4) return null; const t = noise(u / 16, v / 16, 14); return t > 0.42 ? sow(w, 0.45, LEAFY, 0.8) : w < 0.012 ? ['tree_oak', 0.7] : null; }]],
  fly: [
    { name: 'Spiral round the abbey', kind: 'round', room: 12, way: [[40.4, -260.3, 53], [92.6, -178.7, 30.4], [129.3, -99.7, 26.8], [142.6, -19.7, 30.6], [129.4, 60.7, 32.6], [82.2, 113.2, 38.2], [19.6, 120.5, 43.8], [-32.3, 84.2, 50.2], [-48.8, 27.5, 60.4], [-28, -29.9, 66.6], [20.9, -58.3, 74.6], [82, -48, 82.6], [126, 0, 90.6], [134.6, 61.2, 99]] },
  ],
};

// ==================== The green middle of Ireland: crooked fields between stone walls and hedges, a river with a grey bridge of four arches, an abbey whose great window is empty, a slim round tower, a yard with a thatched cottage and red barns ====================
const IRE_C = [[-300, -70], [-190, -84], [-160, -96], [-146, -108], [-134, -106], [-126, -120], [-116, -132], [-102, -134], [-90, -128], [-72, -134], [-58, -140], [-40, -138], [-26, -150], [-8, -154], [4, -146], [18, -152], [36, -158], [50, -148], [64, -150], [80, -142], [90, -128], [106, -126], [118, -114], [132, -110], [140, -96], [152, -88], [158, -72], [170, -62], [168, -44], [180, -30], [184, -8], [176, 12], [182, 34], [174, 56], [190, 80], [230, 104], [320, 130], [320, 340], [60, 340], [36, 200], [24, 160], [6, 136], [-14, 118], [-40, 106], [-68, 100], [-92, 106], [-112, 122], [-130, 146], [-156, 164], [-300, 176]], ireC = ringAt(IRE_C);
const IRE_R = [[170, 118, 5, 4.4], [172, 98, 7, 4.1], [160, 76, 10, 3.7], [138, 58, 13, 3.2], [108, 43, 15, 2.7], [74, 24, 17, 2.1], [44, 4, 19, 1.6], [20, -16, 20, 1.1], [-6, -40, 21, 0.6], [-32, -66, 22, 0], [-54, -92, 23, -0.6], [-70, -116, 25, -1.1], [-80, -134, 28, -1.6], [-86, -154, 32, -1.6]], ireRiver = course(IRE_R.map(q => [q[0], q[1], q[2], q[3]]));
const IRE_B = [-28, -57, -10], IRE_A = [-73, -27, -53], IRE_T = [-43, -26], IRE_K = [-113, -41], IRE_COT = [18, -91, 14], IRE_POOLS = [[137, 0, 13, 5, -6], [128, -34, 9.5, 4.2, 4]], IRE_ST = [[62, 112], [86, 100], [112, 92], [138, 92]];
const IRE_ROAD = [[44, -127], [40, -120], [37, -98], [30, -82], [8, -70], [2, -62.3]], IRE_LANE = [[-58, -51.7], [-78, -58], [-98, -60], [-116, -56], [-136, -40], [-172, -28]], IRE_BACK = [[-98, -60], [-101, -36], [-92, -8], [-64, 14], [-30, 36], [10, 62], [40, 92], [62, 112]];
const ireRoads = [IRE_ROAD, IRE_LANE, IRE_BACK, [[37, -98], [62, -112], [92, -104], [112, -72], [100, -40], [92, 4], [96, 26], [106, 62], [112, 92]]].map(L => lineAt(L)), ireRoad = (u, v) => min(...ireRoads.map(f => f(u, v))), ireSt = lineAt(IRE_ST), ireYard = [[26, -118], [22, -100], [30, -84], [44, -76], [52, -88], [62, -84], [70, -100], [62, -104], [54, -118]], ireYd = ringAt(ireYard), IRE_OUT = [[-134, 26, 10], [-150, 12, 9], [88, 72, 10], [-44, 70, 10], [-112, 60, 9], [-100, 84, 8]];
const ireBog = (u, v) => min(...IRE_POOLS.map(([a, b, x, y, t]) => { const c = Math.cos(t * D), s = Math.sin(t * D), p = u - a, q = v - b; return hypot((p * c + q * s) / x, (-p * s + q * c) / y) * (x + y) / 2 - (x + y) / 2; })) + 1.4 * noise(u / 7, v / 7, 5);   // metres to a pool's edge
// The fields: a net of crooked cells that lies along the river
const IRE_X = Math.cos(28 * D), IRE_Y = -Math.sin(28 * D), ireWarp = (u, v) => [u * IRE_X + v * IRE_Y + 9 * noise(u / 50, v / 50, 31), -u * IRE_Y + v * IRE_X + 8 * noise(u / 50, v / 50, 32)], ireBack = (x, y) => { let u = x * IRE_X - y * IRE_Y, v = x * IRE_Y + y * IRE_X; for (let i = 0; i < 6; i++) { const [a, b] = ireWarp(u, v), p = x - a, q = y - b; u += p * IRE_X - q * IRE_Y; v += p * IRE_Y + q * IRE_X; } return [u, v]; };
const IRE_W = 44, IRE_H = 33, ireOff = j => 15 * (((j * 7) % 5 + 5) % 5) / 2, ireRnd = (i, j, k = 0) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const IRE_GREENS = [[0.45, 0.66, 0.22], [0.78, 0.84, 0.30], [0.33, 0.55, 0.20], [0.68, 0.80, 0.28], [0.52, 0.72, 0.26], [0.38, 0.58, 0.18], [0.84, 0.84, 0.36], [0.30, 0.50, 0.20]];
const ireFree = (u, v, gap = 0) => -ireC(u, v) > 9 + gap && ireRiver(u, v).d > ireRiver(u, v).w + 5 + gap && ireRoad(u, v) > 3.4 + gap && ireSt(u, v) > 17 + gap && ireBog(u, v) > 11 + gap && hypot(u - IRE_A[0], v - IRE_A[1]) > 25 + gap && hypot(u - IRE_T[0], v - IRE_T[1]) > 8 + gap && hypot(u - IRE_K[0], v - IRE_K[1]) > 11 + gap && ireYd(u, v) > 2.5 + gap && quad(u, v, [66, -84, 34, 38, 45]) > gap && hypot(u - IRE_COT[0], v - IRE_COT[1]) > 13 + gap && quad(u, v, [...IRE_B.slice(0, 2), 64, 10, IRE_B[2]]) > gap && !IRE_OUT.some(([a, b, r]) => hypot(u - a, v - b) < r + gap) && hypot(u, v) < 184;
function ireLand(u, v, h) {
  const c = -ireC(u, v), n = noise(u / 42, v / 42, 41), m = noise(u / 9, v / 9, 8), g = noise(u / 4.5, v / 4.5, 18), r = ireRiver(u, v), rd = r.d, rw = r.w, ry = r.y; if (c < -40) return min(h, SEA - 5);
  let q = 6.6 + 1.6 * n + 5 * dome(u, v, -92, -26, 74, 1) + 5 * dome(u, v, -120, -44, 50, 1) + 7 * dome(u, v, -84, 62, 80, 1) + 10 * dome(u, v, 50, 118, 90, 1) + 3 * dome(u, v, 74, -100, 60, 1) + 4 * dome(u, v, 40, -20, 50, 1);
  q = mix(6.4, q, smooth(8, 26, max(0, ireYd(u, v)))); q = mix(6 + 0.3 * m, q, smooth(5, 20, ireBog(u, v))); q = mix(7.6, q, smooth(20, 34, hypot(u - IRE_A[0], v - IRE_A[1])));
  q = mix(6.8 + 0.02 * (u - 100), q, smooth(16, 34, ireSt(u, v))); q = mix(ry + 1.3, q, smooth(rw + 2.5, rw + 15, rd)); for (const s of [-1, 1]) { const [a, b] = at(IRE_B, s * 31); q = mix(5.6, q, smooth(5, 17, hypot(u - a, v - b))); }
  const cl = c < 0 ? SEA - 0.2 - min(9, -c * 0.5) + (c > -9 ? max(0, 2.2 * g - 0.5) : 0) : mix(SEA + 0.2 + 1.6 * max(0, g), mix(q * 0.5, q, smooth(6.5, 9.5 + 1.5 * m, c)), smooth(0.5 + g, 4.4 + 2 * m, c));   // a ragged little cliff in two steps, stones at its foot
  return mix(cl, h, smooth(150, 188, hypot(u, v + 6)) * (c > 0 ? 1 : 0));
}
const ireEdges = (() => { const out = []; for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) { const x = i * IRE_W + ireOff(j), y = j * IRE_H; out.push([[0, 1, 2, 3, 4].map(k => ireBack(x, y + k / 4 * IRE_H)), ireRnd(i, j, 1)], [[0, 1, 2, 3, 4, 5].map(k => ireBack(x + k / 5 * IRE_W, y)), ireRnd(i, j, 2)]); } return out; })();
const IRELAND = {
  id: 'ireland', pic: 'eu-farm-ireland', name: 'the green fields of Ireland', at: [52.907, -6.803], bearing: 310, rim: [[14, -24, 162], [8, 44, 112], [60, 30, 124]], fade: 34, wob: 7, land: ireLand, drain: true, instead: 160, kind: 0.8,
  look(u, v, o) {
    const c = -ireC(u, v), [x, y] = ireWarp(u, v), j = Math.floor(y / IRE_H), i = Math.floor((x - ireOff(j)) / IRE_W), k = ireRnd(i, j), R = ireRiver(u, v), b = R.d - R.w; green(o, IRE_GREENS[Math.floor(k * 8)]); o.c = 1; if (c < 8) return paint(o, 'shale', 0.95); if (b < 2.6) return paint(o, 'gravel', 0.55);
    if (ireBog(u, v) < 10) return land(o, [0.60, 0.42, 0.58]); if (ireYd(u, v) < 0.5) return land(o, [0.80, 0.70, 0.48]); if (ireSt(u, v) < 12) return paint(o, 'town', 0.7); if (ireFree(u, v, -5) && ireRnd(i, j, 5) < 0.42) return paint(o, 'lawn', 0.45);
  },
  lakes: IRE_POOLS.map(([u, v, a, b, t]) => ({ n: 'a pool in the bog', level: 5.4, ring: oval(u, v, a, b, 16, t) })), rivers: [{ n: 'the Shannon', p: IRE_R }],
  paths: [{ p: IRE_ROAD, w: 4.6, kind: 'dirt', lay: true }, { p: IRE_LANE, w: 4.6, kind: 'dirt', lay: true }, { p: IRE_BACK, w: 4.4, kind: 'road', lay: true }, { p: IRE_ST, w: 6.5, kind: 'road', lay: true }, { p: [[138, 92], [150, 92]], w: 5, kind: 'road', lay: true }, { p: [[62, 112], [52, 140], [40, 176], [36, 206]], w: 5, kind: 'road' }, { p: [[37, -98], [62, -112], [92, -104], [112, -72], [100, -40], [92, 4], [96, 26], [106, 62], [112, 92]], w: 4.2, kind: 'dirt', bridge: { kind: 'stone', tone: 'grey', rise: 0.07 } }],
  build({ set, r }) {
    const S = [['ire_shop_a', 7.5, 8], ['ire_shop_b', 8.3, 8], ['ire_shop_c', 7.1, 8], ['ire_shop_d', 7.9, 8]], o = { r, gap: 0.12, sizes: [0.86, 0.94], sink: 0.4 }; row(set, beside(IRE_ST, -5.2), S, o); row(set, beside([...IRE_ST].reverse(), -5.2), S, { ...o, skip: [[104, 118]] });
    for (const [P, w] of ireEdges) { if (w > 0.98) continue; const wall = w < 0.22; for (const [u, v, t] of along(P, wall ? 9 : 7.8, wall ? 4.5 : 3.9)) if (ireFree(u, v)) { if (wall) set('ire_wall', u, v, t, { sink: 0.3, room: 0 }); else set('tree_hedge', u, v, t + 6 * (r() - 0.5), { size: 0.96 + 0.24 * r(), sink: 0.15, room: 0 }); if (!wall && r() < 0.09) set('tree_hawthorn', u, v, r() * 360, { size: 0.8 + 0.3 * r(), sink: 0.1, room: 0 }); } }
    const pts = IRE_R.map(q => [q[0], q[1]]).slice(3, 12); for (const s of [-1, 1]) for (const [u, v, t] of along(beside(curve(pts, 5), s * 15.6), 9, 4.5)) if (hypot(u - IRE_B[0], v - IRE_B[1]) > 34 && ireRoad(u, v) > 5 && r() < 0.72 && -ireC(u, v) > 9) set('ire_wall', u, v, t, { sink: 0.3, room: 0 });   // walls along the river
    for (const [u, v, t] of along([...ireYard.slice(1, 3), ...ireYard.slice(3, 4)].map(q => [q[0] + (q[0] < 40 ? -2 : 0), q[1] + 2]), 7.8, 3.9)) if (ireRoad(u, v) > 5) set('tree_hedge', u, v, t, { sink: 0.15, room: 0 });
  },
  things: [
    ['ire_abbey', ...IRE_A, { sink: 0.3 }], ['ire_tower', ...IRE_T, 0, { sink: 0.3, size: 1.12 }], ['ire_castle', ...IRE_K, 18, { sink: 0.4, size: [1, 0.72, 1] }], ['ire_bridge', ...IRE_B, { h: 5.7, sink: 0, room: 0 }],
    ['ire_cottage', ...IRE_COT, { sink: 0.2, size: 1.35 }], ['ire_barn', 58, -76, 222, { sink: 0.2, size: 0.9 }], ['ire_barn', 74, -92, 222, { sink: 0.2, size: 0.96 }], ['tractor', 41, -106, 330, { tint: '#ffffff', size: 1.15 }], ['ire_turf', 70, -114, 40, { size: 1.1 }], ['hay', 58, -110, 20, { room: 0 }], ['hay', 61, -107, 40, { room: 0 }], ['hay', 62, -111, 70, { room: 0, size: 0.94 }],
    ['ire_cottage', -134, 26, -20, { size: 0.95 }], ['ire_barn', -150, 12, 30, { size: 0.7 }], ['ire_cottage', 88, 72, -20, { size: 0.95 }], ['ire_cottage', -44, 70, 10, { size: 0.95 }], ['hig_byre', -112, 60, 50, { size: 0.6 }], ['ire_castle', -100, 84, 30, { size: [0.9, 0.5, 0.9], sink: 0.4 }], ['ire_turf', 118, 14, 30], ['ire_turf', 112, -18, 60, { size: 0.9 }], ['ire_turf', 146, -24, 100, { size: 0.9 }],
    ...[[20, -46], [28, -42], [36, -48], [70, -30], [-24, -10], [-14, 4], [-120, -78], [-108, -84], [-40, 24]].map(([u, v], i) => ['ire_bale', u, v, i * 60, { room: 0 }]),
    ...IRE_C.slice(3, 35).map(([u, v], i) => ['lava_rock', u + 6 * Math.sin(i * 2.4), v - 5 * (u > 160 ? 0 : 1) + 3 * Math.cos(i * 1.7), i * 70, { size: 0.7 + 0.3 * (i * 7 % 4), h: SEA - 0.5, sink: 0, room: 0 }]).filter(q => hypot(q[1] + 82, q[2] + 140) > 24),
  ],

  falls: [{ steam: at(IRE_COT, 6.6, 0), h: 16, size: 0.22, w: 0.5 }],
  trees: spot(['tree_oak', 'tree_oak', 'tree_birch'], [[-4, -84], [30, -70], [84, -84], [88, -100], [64, -62], [76, -72], [-92, -44], [-104, -26], [-52, -10], [-60, -4], [-126, -50], [-34, -20], [104, 84], [66, 104], [90, 112], [124, 104], [146, 80], [12, 40], [-20, 52]], 0.6, 0.95),
  plant: [[4200, (u, v, h, rise, w) => { const c = -ireC(u, v); if (c < 9 || rise > 0.5) return null; const b = ireBog(u, v), t = noise(u / 15, v / 15, 14); if (b < 10.5) return b > 0.3 ? sow(w, 1, [[0.94, 'tree_heather'], [0.06, 'tree_tuft']], 1.15) : null; if (c < 20 && t > 0) return sow(w, 0.4, [[1, 'tree_gorse']], 1); if (v > 96 && t > 0.35) return sow(w, 0.35, LEAFY, 0.75); return null; }]],
  fly: [
    { name: 'Through the empty window of the abbey', kind: 'through', room: 8, way: [[80, -230, 61.6], [44.2, -181.4, 45.3], [1.3, -124.8, 21.4], [-37.4, -79.3, 27], [-61, -43.2, 11.8], [-83.7, -14.1, 12.3], [-110.8, 20.2, 24], [-129.4, 67.4, 14.5]] },
    { name: 'Round the slim tower', kind: 'round', room: 12, way: [[66.9, -221.2, 51], [51.9, -142.4, 31.8], [40, -70.3, 26.2], [26.3, -5.6, 22.4], [-5.1, 30.9, 40.8], [-51.9, 43.2, 15.5], [-98.5, 25.4, 17.6], [-122.8, -17.5, 25], [-114.3, -74.3, 28], [-75.2, -115.2, 43.8], [-21.4, -129.1, 39.6]] },
  ],
};

export default [EDINBURGH, PARIS, FORTH, HIGHLANDS, MOHER, ETRETAT, STONEHENGE, LONDON, CAUSEWAY, MSM, IRELAND];
