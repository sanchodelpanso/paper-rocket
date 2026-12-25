// China: Beijing, Shanghai, Hong Kong, a water town, Tianmen, the rice terraces, Guilin, Zhangjiajie, the bamboo sea, the Great Wall, the rainbow hills, the oasis in the Gobi.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { along, clamp, curve, lineAt, mix, noise, ringAt, smooth, table } from './shape.js';
import { TENTS } from '../placePaints.js';

const SEA = -1.6, D = Math.PI / 180, { min, max, hypot, abs } = Math;
// ---- Tools
const face = (fu, fv) => Math.atan2(fu, -fv) / D;   // the turn for a model whose front should look along (fu, fv)
const at = (P, x, y = 0) => { const [u, v, t] = P, c = Math.cos(t * D), s = Math.sin(t * D); return [u + x * c - y * s, v + x * s + y * c]; };   // x metres along and y metres to the left of something that stands at [u, v] and is turned by t
const beside = (L, o) => L.map((q, i) => { const a = L[max(0, i - 1)], b = L[min(L.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y) || 1; return [q[0] + y / l * o, q[1] - x / l * o]; });   // the same line `o` metres to its right
const coast = (d, flat, beach = 9, rise = 10, strip = 8) => (d < 0 ? SEA - 0.15 - min(9, min(-d, strip) * 0.08 + max(0, -d - strip) * 0.5) : d < beach ? SEA + 0.05 + d / beach * 1.5 : mix(SEA + 1.55, flat, smooth(beach, beach + rise, d)));   // the ground along a shore: d is metres to the waterline, positive on land
const quay = (d, flat) => (d < -1 ? SEA - 2.2 - min(8, -d * 0.5) : mix(SEA - 2.2, flat, smooth(-1, 0.8, d)));   // a wall right at the water
const rocky = (d, flat, wide = 7) => (d < 0 ? SEA - 0.2 - min(9, -d * 0.55) : mix(SEA + 0.1, flat, smooth(0, wide, d)));   // a cliff right out of the sea
const lakeside = (d, level, flat, beach = 8, rise = 10) => (d < beach ? level + 0.2 + max(0, d) / beach * 1.2 : mix(level + 1.4, flat, smooth(beach, beach + rise, d)));   // the same at a lake (its bed is dug for us)
const course = p => { const P = curve(p), f = lineAt(P.map(q => [q[0], q[1]])), o = { d: 0, y: 0, t: 0, w: 0 }; return (u, v) => { o.d = f(u, v); const a = P[f.i], b = P[f.i + 1]; o.y = a[3] + (b[3] - a[3]) * f.k; o.w = (a[2] + (b[2] - a[2]) * f.k) / 2; o.t = f.t; return o; }; };   // a river's middle: metres to it, its level, half its width, how far along
const shelf = P => { const f = lineAt(P.map(q => [q[0], q[1]])), g = (u, v, h, half = 4.5, soft = 6) => { const d = f(u, v); g.d = d; return d > half + soft ? h : mix(P[f.i][2] + (P[f.i + 1][2] - P[f.i][2]) * f.k, h, smooth(half, half + soft, d)); }; g.d = 0; return g; };   // a road on ground of its own [[u, v, height]…]
const dome = (u, v, a, b, r, H, p = 1.5) => { const e = hypot(u - a, v - b) / r; return e > 1 ? 0 : H * (1 - e * e) ** p; };
const quad = (u, v, [a, b, w, d, turn = 0]) => { const c = Math.cos(turn * D), s = Math.sin(turn * D), x = u - a, y = v - b; return max(abs(x * c + y * s) - w / 2, abs(-x * s + y * c) - d / 2); };   // metres to a field: middle, width, depth, turned
const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], oval = (u, v, a, b, n = 22, t = 0) => Array.from({ length: n }, (_, i) => { const x = a * Math.cos(i / n * 2 * Math.PI), y = b * Math.sin(i / n * 2 * Math.PI), c = Math.cos(t * D), s = Math.sin(t * D); return [u + x * c - y * s, v + x * s + y * c]; });
const ringOf = (u, v, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * D; return [u + r * Math.cos(a), v + r * Math.sin(a)]; });
const pick = (w, list) => { for (const [p, k] of list) { if (w < p) return k; w -= p; } return null; };   // w 0 … 1: which plant, by its share
const sow = (w, share, list, size = 1) => { if (w >= share) return null; const k = pick(w / share, list); return k && [k, size]; };   // a wood, `share` of the tries take
const spot = (kinds, pts, lo = 0.8, hi = 1.15) => pts.map(([u, v, s], i) => [kinds[i % kinds.length], u, v, s || lo + (hi - lo) * ((i * 0.618 + 0.3) % 1), (i * 137) % 360]);   // single trees at these spots
const treesAlong = (kinds, P, gap, lo = 0.8, hi = 1.1) => spot(kinds, along(P, gap), lo, hi).map((q, i) => (q[3] = lo + (hi - lo) * ((i * 0.618 + 0.3) % 1), q));
const alongLine = (kind, P, gap, o, add = 0) => along(P, gap).map(([u, v, t]) => [kind, u, v, t + add, o]);
const lines = (cls, ...L) => L.map(p => ({ p, cls }));
const green = (o, col = [0.47, 0.64, 0.28], c = 0.9) => { o.rock = 0; o.farm = 0; o.wood = 0.12; o.biome = 'forest'; o.col = col; o.c = c; o.wild = 0; };
const paint = (o, style, s = 1) => { o.style = style; o.s = s; }, land = (o, col, c = 0.95) => { o.col = col; o.c = c; o.wood = 0; };
const fieldsOf = L => (u, v) => { for (const f of L) { const d = quad(u, v, f[1]); if (d < 0) return (fieldsOf.edge = -d, f); } return null; };   // [[paint, [middle, width, depth, turn], colour]…]: the first field here
// Houses side by side; the line is where their fronts stand, and they look to its right. kinds: [[name, width, depth]…]
function row(set, P, kinds, { gap = 0.2, r, sizes = [0.96, 1.02], skip = () => false, sink = 0.3, tints = [undefined], h } = {}) {
  let last = '', t = 0; const f = [0]; for (let i = 1; i < P.length; i++) f.push(f[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const on = m => { let i = 1; while (i < P.length - 1 && f[i] < m) i++; const a = P[i - 1], b = P[i], l = f[i] - f[i - 1], k = (m - f[i - 1]) / l; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  for (;;) { let k = Math.floor(r() * kinds.length); if (kinds[k][0] === last) k = (k + 1) % kinds.length; const [kind, w, d] = kinds[k], s = sizes[0] + (sizes[1] - sizes[0]) * r(); if (t + w * s > f[f.length - 1]) return; const [a, b, x, y] = on(t + w * s / 2), u = a - y * d * s / 2, v = b + x * d * s / 2; t += w * s + gap; last = kind; if (!skip(u, v)) set(kind, u, v, face(y, -x), { size: s, sink, room: 0.5, tint: tints[Math.floor(r() * tints.length)], h }); }
}
// A wall of pieces `long` metres each from corner to corner: [[u, v]…], closed or not
const wallOf = (kind, P, long, o = {}, closed = false) => (closed ? [...P, P[0]] : P).slice(0, closed ? P.length : -1).flatMap((a, i) => { const b = P[(i + 1) % P.length], l = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.round(l / long)), t = Math.atan2(b[1] - a[1], b[0] - a[0]) / D; return Array.from({ length: n }, (_, k) => [kind, a[0] + (b[0] - a[0]) * (k + 0.5) / n, a[1] + (b[1] - a[1]) * (k + 0.5) / n, t + (o.add || 0), { room: 1, ...o, size: [l / n / long * (o.size || 1), o.size || 1, o.size || 1] }]); });
const cloudy = (u, v, s = 40, seed = 1) => noise(u / s, v / s, seed);
const bandOf = (P, w) => { const L = curve(P.map(q => [q[0], q[1], (q[2] || w) / 2]), 7), a = L.map((q, i) => { const p = L[max(0, i - 1)], n = L[min(L.length - 1, i + 1)], x = n[0] - p[0], y = n[1] - p[1], l = hypot(x, y); return [q[0] - y / l * q[2], q[1] + x / l * q[2]]; }), b = L.map((q, i) => { const p = L[max(0, i - 1)], n = L[min(L.length - 1, i + 1)], x = n[0] - p[0], y = n[1] - p[1], l = hypot(x, y); return [q[0] + y / l * q[2], q[1] - x / l * q[2]]; }); return { left: a, right: b, ring: [...a, ...b.slice().reverse()], line: L }; };   // a canal: its left bank, its right bank, the outline of its water

// ==================== Beijing: the palace behind its moat on one straight line, the hill behind it, the round blue temple in front, grey courtyard houses, the lake, the leaning loop ====================
const BJ = 5.0, BJ_T = [0, -66], BJ_HILL = [0, 206], BJ_P = [74, 4, 154];   // flat ground; the temple; the hill; the palace wall: half its width, front, back
const bjLake = curve([[-270, 84], [-258, 58], [-222, 46], [-178, 48], [-146, 62], [-138, 90], [-152, 116], [-196, 126], [-244, 116]], 8, true), bjL = ringAt(bjLake), BJ_ISLE = [-186, 88, 18];
const BJ_PARK = [[-20, -110], [20, -110], [42, -94], [48, -66], [44, -40], [34, -25], [-34, -25], [-44, -40], [-48, -66], [-42, -94]], bjPark = ringAt(BJ_PARK);
const BJ_MOAT = [[-26, -18], [-26, 0], [-79, 0], [-79, 158], [79, 158], [79, 0], [26, 0], [26, -18], [98, -18], [98, 177], [-98, 177], [-98, -18]];
const BJ_FIELDS = fieldsOf([['ploughed', [-124, -86, 74, 38, 4]], ['wheat', [-114, -132, 88, 42, 5]], ['canola', [-58, -128, 26, 70, 10]], ['wheat', [90, -112, 62, 66, -28]], ['wheat', [146, -76, 54, 42, -26]], ['greens', [36, -142, 58, 32, -26]], ['greens', [168, -120, 54, 40, -28]], ['wheat', [204, -52, 48, 38, -26]], ['greens', [232, 2, 46, 52, -20]], ['greens', [-196, -98, 54, 46, 5]], ['wheat', [-238, 6, 40, 46, 8]], ['canola', [-60, -188, 80, 30, 8]], ['wheat', [46, -184, 84, 34, -20]], ['ploughed', [120, -160, 60, 34, -28]]].map(([k, [a, b, w, d, t]]) => [k, [a, b, w * 1.14, d * 1.16, t]]));
const BJ_ROAD1 = [[-20, -240], [-32, -180], [-48, -124], [-64, -76], [-76, -48], [-96, -30], [-106, 0], [-108, 60], [-110, 130], [-114, 190], [-122, 230], [-130, 280]], BJ_ROAD2 = [[-40, -152], [-8, -122], [36, -106], [62, -86], [98, -58], [150, -32], [206, -10], [290, 14]], BJ_ROAD3 = [[62, -86], [76, -126], [86, -170], [90, -240]];
// Quarters of courtyard houses: [middle, turn, columns, rows]
const BJ_HUT = [[76, -40, -3, 2, 1], [-64, -36, 2, 1, 1], [-190, -30, 5, 2, 2], [140, -62, -24, 1, 1], [-126, -30, 4, 2, 2], [134, -8, -8, 3, 1], [-128, 26, 2, 1, 2], [130, 50, -2, 2, 4], [186, 16, -14, 2, 1], [-186, -8, 6, 2, 1], [-134, 160, 0, 1, 3], [132, 146, 0, 2, 3]];
const BJ_COURTS = [['bei_court_a', 25, 20.6], ['bei_court_b', 21, 16.4], ['bei_court_c', 27, 15], ['bei_court_a', 25, 20.6]];
const bjHut = (u, v) => BJ_HUT.some(([a, b, t, m, n]) => quad(u, v, [a, b, m * 30 + 4, n * 24 + 4, t]) < 0);
const BEIJING = {
  id: 'beijing', pic: 'as-beijing', name: 'Beijing', at: [38.9, 115.992], bearing: 350, rim: [[0, -10, 205], [-120, 70, 172], [110, 60, 172], [0, 130, 130]], fade: 45, wob: 8, drain: true, noLake: true, instead: 420, kind: 0.1, thin: [0.35, 420],
  land(u, v, h) { const [a, b] = BJ_HILL, r = hypot((u - a) / 1.45, v - b); return BJ + 0.5 * cloudy(u, v, 60, 3) * smooth(190, 230, hypot(u, v)) + 40 * smooth(46, 5, r) * (1 + 0.05 * cloudy(u, v, 9, 4)); },
  look(u, v, o) {
    green(o, [0.52, 0.68, 0.32]); const T = hypot(u - BJ_T[0], v - BJ_T[1]);
    if (hypot((u - BJ_HILL[0]) / 1.3, v - BJ_HILL[1]) < 43) { o.wood = 0.9; o.col = [0.34, 0.52, 0.25]; return; }
    if (abs(u) < 99 && v > -19 && v < 178 || abs(u) < 27 && v > -27 && v < 0) return paint(o, 'town');
    if (bjPark(u, v) < 0) { if (T > 30) paint(o, 'lawn', 0.9); return; }
    const l = bjL(u, v); if (l < 14) { o.col = [0.45, 0.62, 0.30]; return; } if (bjHut(u, v)) return paint(o, 'town');
    const f = BJ_FIELDS(u, v); if (f) paint(o, f[0], smooth(-0.5, 4.5, fieldsOf.edge));
  },
  lakes: [{ n: 'the palace moat', level: BJ - 1.6, ring: BJ_MOAT, round: false }, { n: 'the North Lake', level: BJ - 1.5, ring: bjLake, isles: [BJ_ISLE] }], water: 'calm',
  paths: [{ p: BJ_ROAD1, w: 6, kind: 'dirt' }, { p: BJ_ROAD2, w: 6, kind: 'dirt' }, { p: BJ_ROAD3, w: 5, kind: 'dirt' }],
  paving: [
    { ring: rect(-72, 6, 72, 152), color: '#d3c9b6', h: BJ + 0.16, free: false }, { ring: rect(-28, 6, 28, 152), color: '#e6decd', h: BJ + 0.24, free: false }, { ring: rect(-25, -27, 25, 3), color: '#dcd3c0', h: BJ + 0.18 }, { ring: rect(-2.6, -122, 2.6, -92), color: '#dcd3c0', h: BJ + 0.2 },
    { ring: oval(...BJ_T, 29.5, 29.5, 40), color: '#cdc7ba', h: BJ + 0.16 }, { ring: oval(...BJ_T, 23, 23, 36), color: '#dcd8cc', h: BJ + 0.24 }, { ring: rect(28, -68, 48, -64), color: '#dcd3c0', h: BJ + 0.2 }, { ring: rect(-48, -68, -28, -64), color: '#dcd3c0', h: BJ + 0.2 },
    { line: [[-26, -18.5], [-98.5, -18.5], [-98.5, 177.5], [98.5, 177.5], [98.5, -18.5], [26, -18.5]], from: 0, to: 3.4, color: '#c9c2b4', h: BJ + 0.2 },
    { line: [[-26, -18.5], [-98.5, -18.5], [-98.5, 177.5], [98.5, 177.5], [98.5, -18.5], [26, -18.5]], wall: [BJ - 4, BJ + 0.3], at: 0, wide: 0.9, color: '#b5ad9f', cap: '#d9d2c4' }, { line: [[-26, 4], [-26, -19]], wall: [BJ - 4, BJ + 0.4], at: 0, wide: 0.9, color: '#b5ad9f', cap: '#d9d2c4' }, { line: [[26, -19], [26, 4]], wall: [BJ - 4, BJ + 0.4], at: 0, wide: 0.9, color: '#b5ad9f', cap: '#d9d2c4' },
  ],
  things: [
    ['bei_temple', ...BJ_T, 0, { sink: 0, room: 2, size: 0.74 }], ['bei_parkgate', 0, -110, 0, { size: 0.85 }], ...wallOf('bei_parkwall', [[5.5, -110], ...BJ_PARK.slice(1), [-5.5, -110]], 10), ['bei_parkgate', -48, -66, 90, { size: 0.6 }], ['bei_parkgate', 48, -66, 90, { size: 0.6 }],
    ['bei_gate', 0, BJ_P[1], 0, { sink: 0.1 }], ...wallOf('bei_wall', [[23, 4], [74, 4], [74, 154], [14, 154]], 12, { sink: 0 }), ...wallOf('bei_wall', [[-14, 154], [-74, 154], [-74, 4], [-23, 4]], 12, { sink: 0 }), ['bei_gate', 0, 154, 180, { size: 0.62 }],
    ...[[-74, 4], [74, 4], [74, 154], [-74, 154]].map(([a, b]) => ['bei_corner', a, b, 0, { sink: 0 }]), ['bei_house_a', -31, -22, 90, { size: 0.8 }], ['bei_house_a', 31, -22, -90, { size: 0.8 }],
    ['bei_hall_a', 0, 58, 0, { size: 0.86, sink: 0 }], ['bei_hall_b', 0, 97, 0, { size: 0.9, sink: 0 }], ['bei_hall_c', 0, 129, 0, { size: 0.86, sink: 0 }], ['bei_house_a', -14, 28, 0, { sink: 0, size: 0.9 }], ['bei_house_a', 14, 28, 0, { sink: 0, size: 0.9 }],
    ...[-1, 1].flatMap(s => [24, 48, 72, 96, 120, 142].map(v => ['bei_gallery', s * 32.5, v, s * -90, { sink: 0, size: [1, 0.9, 0.9] }])),
    ...[-1, 1].flatMap(s => [[56, 21, 'b'], [47, 44, 'a'], [63, 46, 'a'], [55, 66, 'b'], [48, 90, 'a'], [62, 88, 'b'], [54, 112, 'b'], [47, 134, 'a'], [62, 136, 'b']].map(([u, v, k]) => ['bei_house_' + k, s * u, v, 0, { sink: 0, size: 0.92 }])),
    ['bei_pavilion', ...BJ_HILL, 0, { size: 1.05 }],
    ['bei_dagoba', BJ_ISLE[0], BJ_ISLE[1], 0, { size: 1.05 }], ['wat_bridge_b', -154, 84, 5, { h: 'water', sink: 0, size: [1.25, 1.1, 1.2] }], ['bei_lakehouse', -212, 48, 30], ['bei_lakehouse', -254, 72, 60, { size: 0.9 }], ['bei_lakehouse', -146, 104, -60, { size: 0.9 }], ['bei_lakehouse', -244, 114, 150, { size: 0.8 }],
    ['bei_loop', 186, 126, -10], ['bei_nest', 200, 62, -12, { size: 0.95 }],
    ...[[40, 220, 0.7], [58, 230, 0.8], [84, 216, 0.86], [104, 226, 1.12], [122, 214, 0.82], [134, 230, 0.7], [234, 134, 0.62], [248, 108, 0.56], [224, 154, 0.7], [72, 212, 0.55]].map(([u, v, s], i) => ['bei_tower', u, v, i * 20, { size: [min(1, s + 0.15), s, min(1, s + 0.15)] }]),
  ],
  build({ set, r }) {
    for (const [a, b, t, m, n] of BJ_HUT) for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) { const [kind, w] = BJ_COURTS[Math.floor(r() * 4)], [u, v] = at([a, b, t], (i - (m - 1) / 2) * 30, (k - (n - 1) / 2) * 24); set(kind, u, v, t + (r() < 0.25 ? 180 : 0), { size: [28 / max(w, 26), 1, 1], room: 0, sink: 0.25 }); }
  },
  trees: [...spot(['tree_white_pine', 'tree_pine'], BJ_PARK.flatMap(([u, v], i) => { const [a, b] = BJ_PARK[(i + 1) % 10]; return [0.2, 0.45, 0.7, 0.95].map(k => [(u + (a - u) * k) * 0.88, BJ_T[1] + (v + (b - v) * k - BJ_T[1]) * 0.88]); }).filter(([u, v]) => abs(u) > 6 && abs(v + 66) > 5), 0.6, 0.85), ...treesAlong(['tree_willow'], bjLake.map(([u, v]) => [-200 + (u + 200) * 1.13, 86 + (v - 86) * 1.2]), 13, 0.7, 0.95), ...treesAlong(['tree_oak'], [[-103, -8], [-103, 176]], 13, 0.55, 0.75), ...treesAlong(['tree_oak'], [[103, -8], [103, 176]], 13, 0.55, 0.75), ...spot(['tree_oak'], [[-40, 34], [-60, 32], [40, 32], [58, 56], [-58, 76], [-42, 102], [40, 104], [60, 124], [-60, 124], [-40, 146], [42, 146], [-172, 86], [-198, 98], [-194, 76], [-178, 100], [-174, 78]], 0.45, 0.65)],
  plant: [[1500, (u, v, h, rise, w) => { const d = hypot((u - BJ_HILL[0]) / 1.3, v - BJ_HILL[1]); if (d < 42) return d < 12 ? null : sow(w, 0.9, [[0.6, 'tree_oak'], [0.4, 'tree_white_pine']], 0.75); if (v > 185 || abs(u) > 235) return sow(w, 0.22, [[0.7, 'tree_oak'], [0.3, 'tree_poplar']]); if (bjHut(u, v)) return sow(w, 0.3, [[1, 'tree_oak']], 0.5); return null; }]],
  fly: [
    { name: 'Over the palace gates', kind: 'over', room: 12, sea: true, way: [[-2.1, -250.9, 64.7], [0, -170, 52], [0, -80, 47], [0, 0, 45], [0, 70, 46], [0, 130, 52], [20, 190, 74], [57.9, 259.1, 88.7]] },
    { name: 'Through the leaning towers', kind: 'through', room: 11, sea: true, way: [[241.4, -81.4, 65.8], [234.3, 12.5, 45.6], [195.8, 68.5, 51.5], [186.4, 128.6, 38.4], [187, 197.1, 54.1], [143.3, 268.9, 50.2]] },
    { name: 'Round the blue temple', kind: 'round', room: 12, sea: true, way: [[-131.6, -205.4, 79.9], [-93.4, -132.1, 67.8], [-84.7, -83.9, 53.2], [-51.5, -26.1, 58.1], [-2.9, -8.3, 69.7], [45.2, -29.2, 61.2], [66, -76.5, 42.1], [48.9, -128.9, 64], [6.2, -155.9, 58.8], [-47.5, -161.7, 69.6], [-116.3, -203.1, 84.4]] },
  ],
};

// ==================== Shanghai: the river's great bend, the giants on its inner side, the old stone waterfront on the other bank ====================
const SH = 3.0;
const SHA_E = curve([[-30, 40], [-34, 0], [-24, -30], [6, -46], [50, -56], [100, -62], [146, -58], [186, -40], [206, -4], [212, 40], [206, 90], [180, 128], [130, 146], [70, 150], [14, 138], [-18, 104], [-28, 72]], 8, true), shaE = ringAt(SHA_E);
const SHA_WQ = curve([[-60, 210], [-78, 186], [-92, 150], [-98, 110], [-98, 60], [-98, 10], [-92, -34], [-76, -74], [-46, -104], [0, -122], [50, -132], [110, -138], [170, -138]], 8), SHA_W = [...SHA_WQ, [240, -146], [270, -280], [-280, -280], [-330, 0], [-280, 300], [-60, 300]], shaW = ringAt(SHA_W);
const SHA_BR = [133, -98, -72], SHA_POND = [-148, -76, 21], SHA_FRONT = beside(SHA_WQ, 17);   // the bridge; the old garden's pond; the line where the stone houses stand
const shaBridge = shelf([[...at(SHA_BR, -88), 14], [...at(SHA_BR, -100), 12], [...at(SHA_BR, -140), 3]]);
const SHA_ROAD = [[-70, 262], [-92, 214], [-109, 150], [-114, 110], [-114, 60], [-114, 8], [-109, -40], [-94, -84], [-62, -118], [-12, -140], [60, -150], [130, -152]];
const SHA_LANES = [[-162, 60, 0, 1, 5], [-190, 60, 0, 1, 5], [-168, -16, 4, 2, 1], [150, 60, 0, 1, 2], [176, 22, 10, 1, 2], [-216, -20, 6, 1, 3], [-170, 180, 14, 2, 2]];
const shaLane = (u, v) => SHA_LANES.some(([a, b, t, m, n]) => quad(u, v, [a, b, m * 38 + 2, n * 23 + 3, t]) < 0);
const SHANGHAI = {
  id: 'shanghai', pic: 'as-shanghai', name: 'Shanghai', at: [31.3, 121.4], bearing: 280, rim: [[20, 20, 205], [-110, 40, 160], [100, 0, 165], [-40, -80, 150]], fade: 34, wob: 8, drain: true, noLake: true, instead: 330, thin: [0.4, 380],
  top(u, v, h) {
    const w = -shaW(u, v), e = -shaE(u, v), flat = SH + 0.3 * cloudy(u, v, 50, 8); let q = max(quay(w, flat), quay(e, flat));
    if (w > 60 && u < -190) q = mix(q, max(q, h), smooth(-190, -250, u)); return shaBridge(u, v, q, 6, 10);
  },
  look(u, v, o) {
    green(o, [0.50, 0.66, 0.33]); const w = -shaW(u, v), e = -shaE(u, v); if (w < 1 && e < 1) { o.water = 'huangpu'; o.w = 1; return; } if (w < 12 && e < 12) { o.water = 'huangpu'; o.w = 1; }
    if (hypot(u - SHA_POND[0], v - SHA_POND[1]) < 36) { o.col = [0.45, 0.63, 0.31]; return; }
    if (e > 0) return paint(o, u > 100 && v < 30 || v > 120 ? 'lawn' : 'town', 0.95); if (shaLane(u, v) || w < 48) return paint(o, 'town'); if (u < -226) { o.farm = 0.9; o.c = 0; }
  },
  lakes: [{ n: 'the old garden', level: SH - 1.0, ring: oval(SHA_POND[0], SHA_POND[1], 21, 17, 16) }],
  rivers: [{ n: 'the Yangtze River', p: [[112, 214, 60, -1], [70, 196, 60, -1.1], [20, 176, 60, -1.3], [-30, 158, 60, -1.5]] }],
  paths: [{ p: SHA_ROAD, w: 8, kind: 'road' }, { p: [at(SHA_BR, -89), at(SHA_BR, -110), at(SHA_BR, -150)], w: 8, kind: 'road', lay: true }, { p: [[118, 6], [84, 12], [40, 14], [8, 6], [-6, 22], [-10, 60], [6, 104], [50, 122], [104, 118], [130, 84], [132, 40], [118, 6]], w: 7, kind: 'road', lay: true }, { p: [[84, 12], [76, -20], [40, -38], [4, -30], [-14, 0], [-6, 22]], w: 6, kind: 'road', lay: true }],
  paving: [
    { line: [...SHA_E, SHA_E[0]], from: 0.6, to: 9, color: '#dcc79c', free: false }, { line: [...SHA_E, SHA_E[0]], wall: [-5.5, SH + 0.5], at: -1.9, wide: 2.6, color: '#b7a27c', cap: '#dcc79c' },
    { line: SHA_WQ.slice().reverse(), from: -9, to: -0.6, color: '#dcc79c', free: false }, { line: SHA_WQ, wall: [-5.5, SH + 0.5], at: 1.9, wide: 2.6, color: '#b7a27c', cap: '#dcc79c' }, { line: SHA_WQ, rail: 1, at: -0.6, gap: 2.4, color: '#8d8a7c' },
    { ring: oval(-2, 52, 24, 24, 28), color: '#e9e2d2', h: SH + 0.8 }, { ring: rect(28, 66, 64, 100), color: '#e2dccd', h: SH + 0.7 },
  ],
  things: [
    ['sha_pearl', -2, 52, 0, { size: 0.93, h: SH + 0.5 }], ['sha_opener', 46, 84, 0, { size: 0.95 }], ['sha_twist', 92, 96, 0, { size: 0.84 }], ['sha_jin', 68, 44, 0, { size: 0.9 }],
    ['sha_tower_a', 20, 112, 10, { size: 0.9 }], ['sha_tower_b', 28, 40, 0, { size: 0.72 }], ['sha_tower_c', 118, 58, 0], ['sha_tower_a', 34, -10, 20, { size: 0.62 }], ['sha_tower_b', 104, 30, 0, { size: 0.85 }], ['sha_tower_c', -12, 92, 0, { size: 1.1 }], ['sha_tower_a', 76, 124, 0], ['sha_tower_b', 122, 106, 30], ['city_mod_glass', 10, 14, 0, { size: 0.9 }], ['city_mod_deco', 60, 4, 0, { size: 0.9 }], ['sha_tower_c', 148, 100, 0, { size: 0.8 }], ['city_mod_glass', 98, 66, 0], ['sha_tower_c', 14, 76, 0, { size: 0.7 }],
    ['sha_bridge', ...SHA_BR, { h: SEA + 3, sink: 0, room: 2 }], ['sha_spiral', ...at(SHA_BR, 88, 19), SHA_BR[2], { h: SEA + 3 }],
    ['sha_teahouse', SHA_POND[0] - 2, SHA_POND[1] + 2, 20, { h: 'water', sink: 0, size: 0.9 }], ['sha_zigzag', SHA_POND[0] + 14, SHA_POND[1] - 13, -50, { h: 'water', sink: 0, size: [0.8, 0.9, 0.9] }], ['wat_pavilion', -170, -96, 0], ['wat_rocks', -172, -58, 0], ['wat_rocks', -130, -104, 70, { size: 0.8 }], ...wallOf('wat_wall', [[-184, -46], [-184, -106], [-128, -114]], 10),
    ['ship_container', 22, -86, 8, { h: 'water', sink: 0 }], ['ship_container', -66, 90, 88, { h: 'water', sink: 0, size: 0.8 }], ['ship_junk', 70, -92, -150, { h: 'water', sink: 0, tint: '#a35a34' }], ['ferry', -62, 10, 80, { h: 'water', sink: 0, size: 0.8 }], ['ship_container', 232, 20, 80, { h: 'water', sink: 0, size: 0.8 }], ['boat_river', -30, -72, 30, { h: 'water', sink: 0 }], ['ferry', 0, 160, 170, { h: 'water', sink: 0, size: 0.8 }],
  ],
  build({ set, r }) {
    row(set, SHA_FRONT.filter(([u, v]) => v > -62 && v < 186), [['sha_bund_d', 45, 19], ['sha_bund_a', 35, 23], ['sha_bund_c', 19, 25], ['sha_bund_d', 45, 19], ['sha_bund_b', 23, 21]], { r, gap: 1.2, sizes: [0.9, 0.96], sink: 0.2 });
    const L = [['sha_lane_a', 35], ['sha_lane_b', 25], ['sha_lane_a', 35]];
    for (const [a, b, t, m, n] of SHA_LANES) for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) { const [kind, w] = L[Math.floor(r() * 3)], [u, v] = at([a, b, t], (i - (m - 1) / 2) * 38, (k - (n - 1) / 2) * 23); set(kind, u, v, t, { size: [35 / w * 0.98, 1, 1], room: 0 }); }
  },
  trees: [...treesAlong(['tree_oak'], SHA_WQ.map(([u, v]) => [u, v]).filter(([u, v]) => v < 190).map((q, i, A) => beside(A, 7)[i]), 8.5, 0.5, 0.62), ...treesAlong(['tree_oak'], SHA_E.map((q, i, A) => beside(A, -13)[i]), 11, 0.5, 0.65), ...spot(['tree_willow'], [[-168, -84], [-164, -62], [-140, -52], [-126, -72], [-130, -92], [-150, -104]], 0.7, 0.85), ...spot(['tree_sakura'], [[-176, -76], [-136, -110], [-122, -58]], 0.6, 0.7), ...spot(['tree_oak', 'tree_birch'], [[160, -30], [176, -16], [140, -40], [120, -44], [90, -44], [184, 70], [170, 100], [150, 124], [110, 136], [60, 138], [20, 128]], 0.6, 0.85)],
  plant: [[700, (u, v, h, rise, w) => (u < -230 || v < -150 && u < 60 ? sow(w, 0.3, [[0.7, 'tree_oak'], [0.3, 'tree_poplar']]) : shaLane(u, v) ? sow(w, 0.25, [[1, 'tree_oak']], 0.5) : null)]],
  fly: [
    { name: 'Through the bottle opener', kind: 'through', room: 8, sea: true, way: [[46, -250, 88], [46, -160, 92], [46, -60, 91.5], [46, 20, 91.5], [46, 84, 91.5], [46, 150, 91.5], [46, 240, 96]] },
    { name: 'Along the river, under the bridge', kind: 'under', room: 8, sea: true, way: [[-66, 230, 40], [-68.3, 162.8, 28.2], [-64, 90, 34], [-72.2, 25.7, 41.8], [-56, -44, 32], [-14, -80, 29], [25.7, -89.2, 31.2], [62, -97, 20], [96.1, -95.6, 14], [133, -98, 8.2], [180, -92, 9], [238.1, -81.1, 23.6], [295.7, -67.2, 38.2]] },
  ],
};

// ==================== Hong Kong: the wall of slim towers between the harbour and the steep green mountain ====================
const HK = 3.2;
const HK_MAIN = curve([[-300, 300], [-300, 44], [-240, 40], [-206, 44], [-184, 54], [-152, 48], [-140, 30], [-122, 12], [-110, -10], [-104, -32], [-94, -50], [-72, -59], [-54, -57], [-48, -46], [-56, -34], [-74, -27], [-60, -22], [-30, -17], [-4, -10], [20, 2], [44, 20], [66, 38], [92, 58], [118, 74], [142, 100], [150, 140], [138, 190], [126, 240], [110, 300]], 6), hkM = ringAt(HK_MAIN);
const HK_LEFT = curve([[-300, 4], [-230, 0], [-184, 4], [-152, 0], [-134, -12], [-124, -28], [-120, -48], [-128, -66], [-126, -84], [-110, -96], [-86, -97], [-66, -88], [-44, -80], [-26, -80], [-16, -90], [-22, -104], [-34, -118], [-40, -142], [-46, -280], [-300, -280]], 6), hkL = ringAt(HK_LEFT);
const HK_R1 = [104, -64, 36, 25], HK_R2 = curve([[156, 6], [172, 20], [210, 30], [320, 40], [320, -140], [200, -128], [160, -100], [146, -70], [150, -34]], 6, true), hkR = ringAt(HK_R2), HK_R3 = [[118, -106, 11, 9], [-2, -104, 9, 7], [236, 186, 30, 12], [300, 160, 34, 20], [320, 210, 40, 30]];
const HK_CREST = [[-290, 150, 38], [-236, 158, 64], [-200, 165, 74], [-150, 170, 76], [-112, 168, 68], [-70, 172, 86], [-22, 178, 110], [6, 180, 118], [44, 176, 94], [84, 162, 62], [116, 146, 34], [134, 150, 12]], hkCrest = lineAt(HK_CREST.map(q => [q[0], q[1]]));
const hkNeck = lineAt([[136, -62], [156, -58]]), lineIsle = (u, v) => hkNeck(u, v);
const HK_BR = [186, 48, -30], HK_END = at(HK_BR, -101), HK_END2 = at(HK_BR, 101);   // the long bridge and where its ends stand
const HK_QUAY = HK_MAIN.filter(([u, v]) => u > -76 && u < 116 && v < 76 && v > -28), HK_ROAD = [[-206, -30], [-160, -20], [-140, -22], [-112, -26], [-96, -16], [-72, -14], [-34, -5], [-6, 2], [16, 14], [40, 32], [62, 50], [84, 68]];
const HK_FIELDS = fieldsOf([['rice', [-168, -28, 60, 40, 8]], ['rice', [-76, -44, 40, 18, -6]], ['rice', [-92, -118, 60, 26, 12]], ['rice', [-196, -80, 60, 44, 6]]]);
const HONGKONG = {
  id: 'hongkong', pic: 'as-hongkong', name: 'Hong Kong', at: [22.4, 114.2], bearing: 20, rim: [[0, 40, 215], [-120, 0, 175], [130, 0, 170], [0, -100, 130], [-140, 120, 140], [70, 140, 125]], fade: 40, wob: 8, drain: true, noLake: true, instead: 360, thin: [0.4, 700], kind: 0.2,
  top(u, v, h) {
    const m = -hkM(u, v), l = -hkL(u, v), r = -hkR(u, v), n = cloudy(u, v, 20, 5), n2 = cloudy(u, v, 9, 6);
    let q = u > -78 && u < 124 && v > -30 || u < -148 && v > 30 ? quay(m, HK) : coast(m, HK, 8, 8);
    const d = hkCrest(u, v), a = HK_CREST[hkCrest.i], b = HK_CREST[hkCrest.i + 1], H = a[2] + (b[2] - a[2]) * hkCrest.k, t = clamp(1 - d / (56 + 0.42 * H), 0, 1); if (m > 4 && t > 0) q = max(q, HK + H * (0.55 * t + 0.45 * t * t) * (1 + 0.10 * n + 0.05 * n2) * smooth(4, 20, m));
    q = mix(q, 17.6, smooth(20, 9, hypot(u - HK_END[0], v - HK_END[1])));
    const c = l < 18 && u > -44 && v < -72 ? rocky(l, 7 + 3 * n, 7) : coast(l, 2.6 + 1.2 * n + 6 * smooth(60, 120, l) + 5 * smooth(-60, -36, u) * smooth(-70, -90, v), 7, 9); q = max(q, c);
    const i1 = 30 * (1 - hypot((u - HK_R1[0]) / HK_R1[2], (v - HK_R1[1]) / HK_R1[3])); q = max(q, coast(i1, 11 + 3 * n, 6, 14)); q = max(q, coast(max(r, 5.5 - lineIsle(u, v)), 4 + 13 * smooth(14, 40, r) + 4 * n, 7, 16)); q = mix(q, 17.6, smooth(22, 9, hypot(u - HK_END2[0], v - HK_END2[1])));
    for (const [a1, b1, x, y] of HK_R3) q = max(q, rocky(min(x, y) * (1 - hypot((u - a1) / x, (v - b1) / y)), 5 + 0.3 * min(x, y) + 2 * n, 8)); return q;
  },
  look(u, v, o) {
    green(o, [0.46, 0.64, 0.28]); const m = -hkM(u, v), l = -hkL(u, v); o.biome = 'rain'; if (m < 0 && l < 0 && hkR(u, v) > 0) { if (hypot(u - 108, v + 70) < 60) { o.style = 'reef'; o.s = 0.35; } return; }
    const d = hkCrest(u, v); if (m > 6 && d < 78 && v > 60) { o.wood = 1; o.col = [0.20, 0.40, 0.19]; o.c = 0.85; return; }
    const f = HK_FIELDS(u, v); if (f) return paint(o, f[0], smooth(-0.5, 4.5, fieldsOf.edge)); if (m > 0 && (v > -16 || u > -40) && u < 126) return paint(o, 'town'); if (m > 0 && u < -140 && v < 90) { land(o, [0.72, 0.69, 0.63]); return; } if (hkR(u, v) < -10 || hypot((u - HK_R1[0]) / 36, (v - HK_R1[1]) / 25) < 0.72) { o.wood = 0.9; o.col = [0.28, 0.50, 0.22]; }
  },
  rivers: [{ n: 'the Xi River', p: [[-292, 14, 18, 0.3], [-250, 16, 20, -0.4], [-210, 20, 24, -1.2], [-176, 26, 28, -1.55]] }],
  paths: [{ p: [[-82, 74], [-90, 104], [-99, 132], [-104, 150]], w: 4, kind: 'red', lay: true }, { p: HK_ROAD, w: 8, kind: 'road' }, { p: [[84, 68], [94, 78], [100, 92], at(HK_BR, -108), at(HK_BR, -100)], w: 7, kind: 'road' }, { p: [at(HK_BR, 100), [277, -9], [274, -21], [262, -35], [246, -48], [234, -62], [229, -76], [232, -86], [229, -95], [220, -97], [213, -91], [215, -82], [223, -78], [229, -78]], w: 7, kind: 'road' }],
  paving: [{ line: HK_QUAY, from: -8, to: -0.6, color: '#c98f74', free: false }, { line: HK_QUAY, wall: [-6, HK + 0.5], at: 1.8, wide: 2.4, color: '#a39c90', cap: '#d8d0c0' }, { line: HK_QUAY, rail: 1, at: -0.6, gap: 2.4, color: '#6c7478' }],
  things: [
    ['hkg_zigzag', -44, 46, 0, { size: 0.82 }], ['hkg_crown', 42, 50, 0, { size: 0.86 }], ['hkg_hole', -82, 20, 10, { size: [0.94, 1.26, 0.9] }], ['hkg_peak', -112, 160, 0, { size: 1.2 }], ['hkg_tram', -93, 112, -74, { sink: 0 }], ['hkg_clock', 33, 5, 30], ['ferris', 6, 5, 20, { size: 0.95 }],
    ...[[44, 8], [60, 23], [77, 37], [94, 50], [110, 60]].map(([u, v]) => ['hkg_pier', u + 6, v - 8, 38, { h: 'water', sink: 0, room: 0, size: [0.9, 0.9, 0.72] }]), ['hkg_pier', -6, -24, 12, { h: 'water', sink: 0, room: 0, size: [0.7, 0.8, 0.5] }],
    ['hkg_ferry', 18, -34, 60, { h: 'water', sink: 0 }], ['hkg_ferry', 30, -64, 12, { h: 'water', sink: 0 }], ['hkg_ferry', 58, -8, 140, { h: 'water', sink: 0 }], ['hkg_ferry', 62, -98, -50, { h: 'water', sink: 0 }], ['hkg_junk', -6, -78, 24, { h: 'water', sink: 0 }], ['hkg_junk', -44, -34, 10, { h: 'water', sink: 0, size: 0.8 }], ['hkg_junk', 74, -26, -160, { h: 'water', sink: 0, size: 0.85 }],
    ['hkg_bridge', ...HK_BR, { h: SEA, sink: 0, size: [0.8, 0.9, 0.9], room: 1 }],
    ...[[-104, -74, 90, 'b'], [-108, -90, 60, 'a'], [-92, -88, 20, 'b'], [-116, -58, 100, 'a'], [-104, -58, 90, 'b'], [-88, -74, 40, 'a'], [-76, -82, 0, 'b'], [-68, -64, 200, 'a']].map(([u, v, t, k]) => ['hkg_stilt_' + k, u, v, t, { h: 'water', sink: 0, room: 0 }]), ['boat_fish_a', -80, -66, 30, { h: 'water', sink: 0 }], ['wat_boat', -92, -64, 80, { h: 'water', sink: 0 }], ['wat_boat', -96, -46, 100, { h: 'water', sink: 0 }], ['farm_cn', -150, -70, 20],
    ['ship_container', -176, 36, 6, { h: 'water', sink: 0, size: 0.85 }], ...[[-196, 56], [-168, 60], [-226, 50]].map(([u, v]) => ['crane_red', u, v, 4, { size: 0.9 }]), ...[[-206, 72, 0], [-180, 74, 0], [-154, 66, 20], [-232, 66, 4], [-206, 86, 0], [-178, 88, 0]].map(([u, v, t]) => ['containers', u, v, t]),
  ],
  build({ set, up, r }) {
    const out = lineAt([[-82, 20], [-94, 60], [-130, 100], [-190, 118]]), S = ['hkg_flat_a', 'hkg_flat_b', 'hkg_flat_c', 'hkg_flat_d', 'hkg_block_b', 'hkg_flat_a', 'hkg_flat_d', 'sha_tower_c', 'hkg_block_a'], T = ['#ffffff', '#f7cfcb', '#d4ead8', '#fdeeda', '#ffffff', '#f3b9ad', '#cfe6ea'], done = [[-44, 46, 13], [42, 50, 13.5], [-82, 20, 25], [HK_END[0], HK_END[1], 20]];
    const base = HK_MAIN.filter(([u, v]) => u > -66 && v < 100 && v > -23); let i = 0;
    for (const off of [19, 32, 44, 56, 68, 80, 93, 106]) for (const [u, v, t] of along(beside(base, -off), off < 30 ? 15 : 13, 6)) { const y = up(u, v); if (y > HK + 5 || u > 118 || hkM(u, v) > -9 || out(u, v) < 17 || done.some(q => hypot(u - q[0], v - q[1]) < q[2])) continue; done.push([u, v, 11.4]); const k = S[i++ % S.length], s = 0.52 + 0.40 * r() + 0.10 * smooth(30, 70, off); set(k, u, v, t, { size: [0.72, s, 0.72], room: 0.5, tint: T[Math.floor(r() * 7)] }); }
    for (const [u, v] of [[-130, 60], [-150, 78], [-112, 50], [-126, 84], [-98, 66], [-120, 34], [-108, 92], [-168, 96], [-138, 74], [-162, 64], [-140, 92], [-112, 74], [-96, 82], [-124, 70]]) { if (out(u, v) < 17) continue; set(S[i++ % 4], u, v, 10 * r(), { size: [0.76, 0.5 + 0.35 * r(), 0.76], tint: T[Math.floor(r() * 7)] }); }
    for (const [u, v, k] of [[-190, 160, 'a'], [-172, 164, 'b'], [-150, 166, 'a'], [-60, 158, 'b'], [-40, 162, 'a'], [-24, 150, 'b'], [-160, 140, 'b'], [20, 152, 'a'], [-90, 140, 'b'], [-204, 150, 'b']]) set('hkg_villa_' + k, u, v, 10 - 20 * r(), { sink: 1 });
  },
  free: [[-85, 86, 5], [-90, 104, 5], [-94, 116, 5], [-98, 130, 5], [-102, 144, 6]],
  trees: [...treesAlong(['tree_palm'], [[-120, -104], [-90, -104], [-66, -96], [-48, -92]], 11, 0.7, 0.9), ...treesAlong(['tree_oak'], HK_QUAY.map((q, i, A) => beside(A, -15)[i]), 12, 0.4, 0.5), ...spot(['tree_banyan', 'tree_oak'], [[-134, -52], [-142, -40], [-132, -26], [-104, 4], [-96, 0], [-118, 22], [-36, -98], [-150, -84], [-164, -60]], 0.7, 0.9)],
  plant: [[5200, (u, v, h, rise, w) => { const d = hkCrest(u, v); if (hkM(u, v) < -8 && d < 80 && h > HK + 3.5 && v > 50) return v > 200 ? sow(w, 0.4, [[0.6, 'tree_jungle'], [0.4, 'tree_oak']]) : sow(w, 0.85, [[0.55, 'tree_jungle'], [0.45, 'tree_oak']], 0.9); if (h > 1.5 && (hkR(u, v) < -14 || hypot((u - HK_R1[0]) / 36, (v - HK_R1[1]) / 25) < 0.72)) return sow(w, 0.9, [[0.6, 'tree_jungle'], [0.4, 'tree_oak']], 0.85); if (hkL(u, v) < -60) return sow(w, 0.3, [[0.6, 'tree_oak'], [0.4, 'tree_palm']]); return null; }]],
  fly: [
    { name: 'Through the hole in the tower block', kind: 'through', room: 7, sea: true, way: [[-60, -200, 44], [-66, -120, 31], [-73, -34, 30.6], [-78.5, 0, 30.6], [-82, 20, 30.6], [-85.5, 40, 31], [-96, 68, 34], [-124, 96, 46], [-190, 118, 70], [-270, 110, 92]] },
    { name: 'Between the junks', kind: 'between', room: 9, sea: true, way: [[-86.2, -200.1, 49.3], [-48.2, -115.6, 18.5], [-8.5, -60.9, 21.1], [26.1, -43.5, 11.3], [51.2, -42, 15.2], [80.3, -38.5, 27.4], [130.8, -18.5, 34]] },
    { name: 'Under the long bridge', kind: 'under', room: 8, sea: true, way: [[36.5, -113.5, 25.6], [106.5, -19.3, 19.1], [139.4, 7.1, 7.4], [189.6, 45.6, 7], [225.1, 95, 6.9], [229.9, 149.7, 18.7]] },
  ],
};

// ==================== The water town: green canals between white houses with black roofs, moon bridges, a garden on the island in the middle ====================
const WT = 3.0, WT_Y = 1.3, WT_1 = bandOf([[92, -190, 20], [74, -146, 22], [54, -108, 24], [40, -78, 25], [31, -52, 24], [40, -24, 17], [47, 8, 16], [42, 46, 16], [28, 84, 15], [14, 118, 15], [8, 152, 14]], 16), WT_2 = bandOf([[34, -52, 20], [6, -54, 16], [-24, -46], [-50, -31], [-70, -6], [-81, 30], [-92, 68], [-106, 110], [-116, 146]], 14), WT_3 = bandOf([[-42, -38], [-53, -60], [-78, -75], [-112, -79], [-150, -77], [-182, -74]], 14);
const wtW = [WT_1, WT_2, WT_3].map(c => ringAt(c.ring)), WT_LAKE = curve([[112, 66], [110, 38], [128, 18], [156, 10], [190, 18], [224, 44], [238, 84], [222, 120], [186, 128], [146, 112], [122, 94]], 8, true), wtL = ringAt(WT_LAKE), WT_POND = curve([[-22, 6], [-10, -2], [12, -4], [24, 4], [22, 18], [8, 28], [-12, 26], [-24, 18]], 5, true), wtP = ringAt(WT_POND), WT_LOTUS = [oval(-118, -24, 22, 13, 14, 20), oval(-24, -114, 17, 9, 12, -8)], wtLo = WT_LOTUS.map(ringAt);
const wtIsle = ringAt([[10, -44], [28, -36], [38, -4], [34, 44], [16, 78], [-30, 80], [-74, 66], [-62, 0], [-40, -24], [-18, -38]]);
const WT_TOWN = ringAt([[62, -190], [70, -90], [52, -40], [58, 8], [52, 50], [36, 92], [40, 130], [96, 116], [104, 60], [112, 14], [150, -4], [178, -40], [172, -130], [150, -190]]), WT_FIELDS = fieldsOf([['rice', [-170, 26, 70, 84, 14]], ['rice', [-206, -46, 60, 40, 10]], ['rice', [-112, -118, 52, 44, -4]], ['rice', [-170, -124, 50, 44, -4]], ['orchard', [-58, -106, 46, 42, 6]]]);
const WT_BR = [40, -78, 19];
const wtBank = WT_1.right.filter(([, v]) => v > -186 && v < 124).sort((a, b) => a[1] - b[1]), WT_ST = beside(wtBank, 34), wtRow = (o, back) => { const L = beside(wtBank, o); return back ? L.reverse() : L; };   // the town on the right: rows and streets one behind the other, all along the canal's bank (which runs away from the viewer)
const WATERTOWN = {
  id: 'watertown', pic: 'as-town-watertown', name: 'the water town', at: [30.352, 119.16], bearing: 300, rim: [[0, 10, 195], [70, 20, 165], [-90, 10, 150]], fade: 45, wob: 8, drain: true, noLake: true, instead: 300, kind: 0.4, water: 'huangpu', thin: [0.5, 360],
  land(u, v, h) { const n = cloudy(u, v, 40, 3); let q = WT + 0.4 * n + 7 * smooth(130, 190, v + 0.2 * abs(u)) * (0.7 + 0.5 * n); const p = (a, b, r, H) => { const e = hypot(u - a, v - b) / r; return e > 1 ? 0 : H * (1 - e) ** 1.12 * (1 + 0.12 * cloudy(u, v, 8, 4)); }; return q + p(-140, 178, 50, 66) + p(-100, 184, 27, 32); },
  look(u, v, o) {
    green(o, [0.46, 0.66, 0.28]); const p = max(1 - hypot(u + 140, v - 178) / 50, 1 - hypot(u + 100, v - 184) / 27); if (p > 0.25) { o.rock = 0.75; o.tone = 0.8; o.floor = WT; o.col = [0.38, 0.58, 0.28]; return; }
    if (wtLo[0](u, v) < 6 || wtLo[1](u, v) < 6) return; if (wtL(u, v) < 4) { o.water = 'calm'; o.w = 1; return; } const f = WT_FIELDS(u, v); if (f) return paint(o, f[0], smooth(-0.5, 4.5, fieldsOf.edge)); if (v > 100 && abs(u) < 230) { o.wood = 0.8; o.col = [0.40, 0.60, 0.24]; }
    if (wtIsle(u, v) < 0) return paint(o, v < -23 || u < -44 && v < 60 ? 'town' : 'lawn', 0.95); if (WT_TOWN(u, v) < 0) return paint(o, 'town'); if (min(wtW[1](u, v), wtW[2](u, v)) < 8 && v < 20 || v < -62 && v > -112 && u > -48) paint(o, 'town', 0.8);
  },
  lakes: [{ n: 'the canal', level: WT_Y, ring: WT_1.ring, round: false }, { n: 'the canal', level: WT_Y, ring: WT_2.ring, round: false }, { n: 'the canal', level: WT_Y, ring: WT_3.ring, round: false }, { n: 'the great lake', level: WT_Y, ring: WT_LAKE }, { n: 'the garden pond', level: WT_Y + 0.3, ring: WT_POND }, ...WT_LOTUS.map(ring => ({ n: 'the lotus pond', level: WT_Y + 0.3, ring }))],
  paths: [{ p: [[-60, -240], [-40, -190], [-30, -140], [0, -106], at(WT_BR, -44)], w: 5, kind: 'dirt', lay: true }, { p: [at(WT_BR, 44), ...WT_ST.filter(([, v], i) => v > -46 && v < 112 && i % 3 === 0), [66, 160], [84, 230], [96, 290]], w: 5, kind: 'dirt', lay: true }, { p: [at(WT_BR, 44), ...WT_ST.filter(([, v], i) => v < -78 && i % 3 === 0).reverse()], w: 5, kind: 'dirt', lay: true }, { p: [[-140, 90], [-136, 30], [-142, -40], [-150, -58]], w: 4, kind: 'foot', lay: true }],
  paving: [...[[WT_1.right, -1, v => v > -160 && v < 100], [WT_1.left, 1, v => v > -36 && v < 88], [WT_2.left, 1, v => v < 40], [WT_2.right, -1, v => v < 56], [WT_3.left, 1, () => true], [WT_3.right, -1, () => true]].flatMap(([L, s, ok]) => { const line = L.filter(q => ok(q[1])); return [{ line, from: s > 0 ? 0 : -3.2, to: s > 0 ? 3.2 : 0, color: '#cfc5b1', h: WT + 0.3, free: false }, { line, wall: [WT_Y - 4, WT + 0.4], at: 0, wide: 0.9, color: '#a89e8c', cap: '#d8cfbd' }]; }),
    { ring: [[-26, -34], [8, -42], [26, -33], [32, -20], [10, -24], [-14, -24], [-34, -19]], color: '#ddd2bb', h: WT + 0.34 }],
  things: [
    ['wat_bridge_a', ...WT_BR, { h: WT_Y, sink: 0, size: 1.2, room: 2 }], ['wat_bridge_b', -47, -34, 62, { h: WT_Y, sink: 0, size: [1.25, 1.2, 1.2] }], ['wat_bridge_b', -50, -53, -26, { h: WT_Y, sink: 0, size: [1.15, 1.1, 1.1] }], ['wat_bridge_b', -76, 14, 18, { h: WT_Y, sink: 0, size: [1.2, 1.1, 1.1] }], ['wat_bridge_b', -98, 86, 20, { h: WT_Y, sink: 0, size: [1.2, 1, 1] }], ['wat_bridge_b', 47, 26, 6, { h: WT_Y, sink: 0, size: [1.3, 1.2, 1.2] }], ['wat_bridge_b', 24, 94, 22, { h: WT_Y, sink: 0, size: [1.3, 1.1, 1.1] }],
    ['wat_pagoda', -44, 46, 0], ['wat_pavilion', 20, 10, 0, { h: WT_Y + 1.2, size: 1.1 }], ['wat_moongate', -2, -25, 0, { size: 1.1 }], ...wallOf('wat_wall', [[-12, -25], [-34, -19], [-43, -6]], 10), ...wallOf('wat_wall', [[8, -25], [28, -20], [34, -6]], 10), ['wat_rocks', -12, 32, 0], ['wat_rocks', 26, 24, 40, { size: 0.9 }], ['wat_rocks', -27, 14, 90, { size: 0.8 }],
    ['wat_house_b', -14, 50, 0], ['wat_house_a', 4, 56, 0], ['wat_house_c', -2, 74, 0], ['wat_house_a', 20, 62, 0], ['wat_house_a', -36, 74, 0], ['wat_house_b', 14, 74, 0], ['wat_house_b', -24, 68, 0],
    ['wat_row_a', -84, -60, 6, { h: WT_Y + 0.4 }], ['wat_row_b', -118, -63, -2, { h: WT_Y + 0.4 }], ['wat_row_b', -148, -61, -2, { h: WT_Y + 0.4 }], ['wat_house_b', -34, -76, 62], ['wat_house_c', -26, -90, 62], ['wat_house_a', -52, -86, 10], ['wat_house_b', 6, -116, 24, { size: 1.35 }], ['wat_house_c', 22, -126, 24, { size: 1.3 }], ['wat_house_a', -12, -78, 62], ['wat_house_b', -46, -112, 10], ['wat_house_a', -2, -100, 62, { size: 1.1 }], ['wat_house_a', 34, -140, 24, { size: 1.2 }], ['wat_house_b', 10, -146, 20, { size: 1.1 }], ['wat_house_c', -8, -132, 20],
    ['wat_boat', 62, -108, 118, { h: 'water', sink: 0 }], ['wat_boat', 74, -124, 110, { h: 'water', sink: 0 }], ['wat_boat', 42, -20, 100, { h: 'water', sink: 0 }], ['wat_boat', 22, -51, 10, { h: 'water', sink: 0 }], ['wat_boat', -76, -73, 10, { h: 'water', sink: 0 }], ['wat_boat', -78, 40, 100, { h: 'water', sink: 0 }], ['wat_boat', 170, 50, 30, { h: 'water', sink: 0 }], ['wat_boat', 196, 90, 10, { h: 'water', sink: 0 }],
    ...[[-126, -26], [-112, -22], [-118, -32], [-104, -18], [-30, -114], [-18, -116], [10, 14], [-8, 12]].map(([u, v], i) => ['wat_lotus', u, v, i * 50, { h: 'water', sink: 0, room: 0, size: i > 5 ? 0.7 : 0.95 }]),
  ],
  build({ set, r }) {
    const A = [['wat_row_b', 23, 14.6], ['wat_house_c', 13, 10.4], ['wat_house_b', 14.6, 9.6], ['wat_row_a', 31, 14], ['wat_house_a', 11, 9.6]], H = [['wat_house_a', 11, 9.6], ['wat_house_b', 14.6, 9.6], ['wat_house_c', 13, 10.4]];
    const done = [], hot = (u, v) => { if (wtL(u, v) < 9 || quad(u, v, [WT_BR[0], WT_BR[1], 96, 13, WT_BR[2]]) < 6 || hypot(u - 10, v - 10) > 190 && hypot(u - 70, v - 20) > 160 || done.some(q => hypot(q[0] - u, q[1] - v) < 11.6)) return true; done.push([u, v]); return false; };   // where nothing may stand: the lake, the bridge's foot, the rim, and close to another house
    row(set, wtRow(0.5, true), A, { r, gap: 1, sizes: [1.05, 1.15], h: WT_Y + 0.4, sink: 0, skip: hot }); for (const [o, back] of [[30, false], [38, true], [64, false], [72, true], [98, false], [106, true]]) row(set, o > 70 ? wtRow(o, back).filter(q => q[1] < 10) : wtRow(o, back), H, { r, gap: o > 60 ? 2.6 : 1.4, sizes: [1.14, 1.3], skip: hot });
    row(set, beside(WT_2.left.filter(q => q[1] > -36 && q[1] < 44), -4).sort((a, b) => a[1] - b[1]), H, { r, gap: 1.2, sizes: [0.98, 1.1], skip: (u, v) => wtLo[0](u, v) < 7 || hypot(u + 76, v - 14) < 13 });
    row(set, beside(WT_2.right.filter(q => q[1] > -26 && q[1] < 62), 4).sort((a, b) => b[1] - a[1]), H, { r, gap: 1.2, sizes: [0.98, 1.1], skip: (u, v) => hypot(u + 47, v + 34) < 14 || hypot(u + 76, v - 14) < 13 });
    row(set, [[-164, -42], [-120, -46], [-82, -40]].reverse(), H, { r, gap: 1.4, sizes: [1, 1.1], skip: (u, v) => wtLo[0](u, v) < 6 });
  },
  trees: [...spot(['tree_willow'], [[8, -36], [-14, -33], [30, -28], [-36, -106], [-6, -78], [12, -76], [58, -92], [66, -140], [-44, -100], [-128, -52], [-108, -56], [-88, -90], [-140, -86], [56, 40], [60, 66], [-88, 0], [-70, 36], [-104, 40], [-20, -28], [24, -26], [2, -92], [-4, -74], [-104, -90], [-66, -52], [62, -66], [118, 104], [104, 84], [146, 6], [36, -118], [-128, -88], [30, 40], [-60, -22], [174, 6]], 0.75, 0.95), ...spot(['tree_sakura'], [[-10, -25], [-34, 2], [-30, 38], [76, -72], [34, 34], [-12, -104], [-20, -98], [14, 40], [96, -76], [60, 104], [20, 100]], 0.55, 0.75), ...spot(['tree_ceibo'], [[32, 52], [104, 26], [44, 108], [150, -20], [138, -34], [-90, 130], [40, 150], [70, 176], [-10, 140]], 0.8, 1), ...spot(['tree_white_pine', 'tree_red_pine'], [[-28, 28], [30, -8], [-36, 24], [12, 34]], 0.55, 0.75), ...Array.from({ length: 20 }, (_, i) => ['tree_orange', ...at([-58, -106, 6], ((i % 5) - 2) * 8.6, (Math.floor(i / 5) - 1.5) * 9.4), 1.25, i * 40])],
  plant: [[3600, (u, v, h, rise, w) => { if (WT_FIELDS(u, v) || WT_TOWN(u, v) < 4 || wtIsle(u, v) < 4) return null; if (v > 96) { const p = hypot(u + 140, v - 178); return p < 34 ? null : sow(w, 0.42, [[0.7, 'tree_oak'], [0.2, 'tree_birch'], [0.07, 'tree_ceibo'], [0.03, 'tree_sakura']], 0.95); } return sow(w, u < -90 ? 0.16 : 0.2, [[0.55, 'tree_oak'], [0.25, 'tree_willow'], [0.2, 'tree_bamboo']], 0.8); }]],
  fly: [
    { name: 'Under the great moon bridge', kind: 'under', room: 8, sea: true, way: [[110, -300, 60], [92, -226, 32], [70, -158, 14], [54, -118, 10.4], [40, -78, 10.2], [26, -38, 13], [10, 10, 30], [-6, 80, 48]] },
    { name: 'Along the canal', kind: 'between', room: 9, sea: true, way: [[-30, 260, 50], [-4, 190, 30], [12, 124, 24], [30, 78, 22], [44, 36, 22], [46, -4, 24], [38, -40, 32], [36, -84, 42], [50, -150, 50]] },
  ],
};
// ==================== Tianmen: one mighty wall with the door in it, the long stairs up to it, the pale road in its bends, the glass walk along the cliff ====================
// The wall (tia_massif_l, tia_gate, tia_massif_r), the road (tia_road) and the walk's cliff (tia_cliff) are models laid out in the place's own metres; the ground comes up inside them, so woods stand on their tops.
const tmL = ringAt([[-120, 116], [-110, 106], [-94, 97], [-76, 95], [-64, 97], [-64, 136], [-96, 136], [-118, 130]]), tmT = ringAt([[-61, 104], [-50, 98], [-38, 100], [-32, 110], [-35, 126], [-46, 132], [-60, 126]]), tmR = ringAt([[42, 100], [50, 97], [66, 92], [84, 93], [100, 92], [114, 98], [128, 106], [136, 117], [126, 134], [100, 140], [60, 140], [40, 130]]);
const TM_WALL = [[50, -32], [56, -54], [64, -75], [84, -90], [112, -99], [150, -101], [196, -92]], tmC = ringAt([[63, -30], [67, -51], [75, -68], [92, -80], [117, -88], [150, -90], [196, -81], [206, -20], [170, 16], [120, 8], [84, -10]]), tmF1 = ringAt([[-166, 72], [-150, 50], [-118, 43], [-94, 50], [-72, 56], [-58, 74], [-56, 98], [-130, 112], [-168, 98]]), tmF2 = ringAt([[56, 80], [64, 52], [78, 39], [100, 33], [132, 40], [152, 66], [154, 98], [58, 98]]);
const TM_ROAD = curve([[24, -103, 6.9], [18, -96, 7.2], [2, -88, 7.8], [-20, -83, 8.8], [-40, -77, 10], [-49, -69, 11.2], [-40, -61, 12.4], [-14, -60, 13.8], [10, -59, 15.2], [20, -51, 16.4], [10, -43, 17.6], [-12, -43, 18.8], [-30, -41, 20], [-38, -33, 21.2], [-29, -25, 22.4], [-6, -25, 23.6], [13, -24, 24.8], [21, -16, 25.8], [12, -8, 26.8], [1, -4, 27.6], [0, 7, 28]], 5), tmRoad = lineAt(TM_ROAD.map(q => [q[0], q[1]])), tmBends = ringAt([[24, -105], [-20, -85], [-42, -79], [-51, -69], [-43, -58], [-42, -45], [-40, -33], [-31, -22], [-10, -8], [-6, 10], [6, 10], [14, -5], [23, -16], [22, -34], [22, -51], [14, -64], [8, -78]]);
const TM_RIVER = [[-190, -30, 14, 1.4], [-150, -34, 14, 1.4], [-112, -50, 14, 1.4], [-88, -82, 14, 1.3], [-52, -108, 14, 1.3], [-14, -117, 13, 1.3], [26, -119, 13, 1.2], [58, -124, 13, 1.2], [96, -130, 13, 1.1], [140, -124, 13, 1.1], [190, -100, 13, 1.0]], tmRiv = course(TM_RIVER);
const tmUp = v => (v < -72 ? mix(5, 7.5, smooth(-104, -72, v)) : v < 6 ? mix(7.5, 25, (v + 72) / 78) : v < 98 ? mix(25, 49.4, (v - 6) / 92) : v < 134 ? 49.4 : mix(49.4, 14, smooth(134, 204, v)));   // the spur that carries road and stairs
const TIANMEN = {
  id: 'tianmen', pic: 'as-road-tianmen', name: "Heaven's Gate", at: [27.881, 110.603], bearing: 330, rim: [[0, 0, 190], [20, 60, 160], [60, -60, 140]], fade: 45, wob: 8, drain: true, noLake: true, instead: 300, kind: 0.35, thin: [0.12, 1700], plain: true,
  top(u, v, h) {
    const n = cloudy(u, v, 26, 3), m = cloudy(u, v, 9, 7); let q = 5.4 + 1.6 * n + 5 * smooth(-110, -190, u) * smooth(-20, 40, v);
    q = max(q, (12 + 16 * smooth(-10, 90, v) + 20 * smooth(96, 140, v)) * smooth(200, 110, hypot(u, v - 70)) + 2 * m); q = mix(q, tmUp(v) + 1.2 * m, smooth(76, 34, abs(u + 4) + 26 * smooth(-10, 40, v)));
    q = max(q, table(tmF1(u, v) + 3 * n, 47 + 2 * m, 8, 0.3, 24), table(tmF2(u, v) + 2 * n, 48 + 2 * m, 8, 0.25, 20)); q = max(q, table(tmL(u, v), 101 + 2 * m, 9, 0.42, 12), table(tmR(u, v), 120 - 14 * smooth(112, 138, u) + 2 * m, 9, 0.38, 12), table(tmT(u, v), 134, 8, 0.7, 6));
    if (v > 60 && v < 150) q = mix(q, tmUp(v), smooth(33, 23, abs(u))); q = max(q, table(tmC(u, v), 55 + 13 * smooth(-74, -10, v) + 3 * n, 9, 0.24, 14));
    if (abs(u) < 11 && v > 4 && v < 102) q = mix(q, mix(27, 49, (v - 8) / 90), smooth(11, 7, abs(u)));
    const e = tmBends(u, v); if (e < 6) { tmRoad(u, v - 9); const a = TM_ROAD[tmRoad.i], b = TM_ROAD[tmRoad.i + 1]; q = mix(a[2] + (b[2] - a[2]) * tmRoad.k - 0.9, min(q, tmUp(v)), smooth(0, 6, e)); }   // between the bends the ground lies as high as the lane below it, so that the walls show
    const R = tmRiv(u, v), b = max(0, R.d - R.w); return min(q, lakeside(b, R.y, max(q, 5), 5, 16) + (b > 26 ? 200 : 0));
  },
  look(u, v, o) {
    green(o, [0.36, 0.58, 0.24]); o.wood = 0.9; o.biome = 'rain'; const R = tmRiv(u, v); if (R.d < R.w + 14) { o.wood = 0; o.col = [0.52, 0.68, 0.32]; }
    if (tmL(u, v) < 14 || tmR(u, v) < 14 || tmC(u, v) < 16 || tmF1(u, v) < 16 || tmF2(u, v) < 14) { paint(o, 'limestone'); return; }
    const f = TM_FIELDS(u, v); if (f && fieldsOf.edge > 1.5 && R.d > R.w + 6) paint(o, f[0]);
  },
  rivers: [{ n: 'the Yuan River', p: TM_RIVER }], water: 'calm',
  falls: [{ p: [[-112, 54], [-112, 45], [-112, 37]], w: 4 }, { p: [[86, 47], [85, 37], [84, 28]], w: 4 }],
  paths: [{ p: [[62, -250], [58, -190], [46, -146], [34, -122], [25.5, -106]], w: 7, kind: 'road', lay: true }],
  things: [
    ['tia_massif_l', 0, 106, 0, { h: 40, sink: 0, room: 0 }], ['tia_gate', 0, 106, 0, { h: 40, sink: 0, room: 0 }], ['tia_massif_r', 0, 106, 0, { h: 40, sink: 0, room: 0 }], ['tia_cliff', 0, 0, 0, { h: 10, sink: 0, room: 0 }], ['tia_road', 0, 0, 0, { h: 0, sink: 0, room: 0 }],
    ['tia_stairs', 0, 52, 0, { h: 28, sink: 0, size: [1, 0.64, 1.22], room: 3 }], ['tia_temple', 60, 109, -4, { size: 1.05, h: 118.6, sink: 0 }],
    ['gui_hill_c', -172, 122, 0, { size: [1.9, 1.7, 1], h: 8 }], ['gui_hill_d', -206, 74, 40, { size: [1.8, 1.7, 0.85], h: 4 }], ['gui_hill_a', -150, 190, 20, { size: [2, 1.7, 1.15] }], ['gui_hill_d', -226, 150, 80, { size: [1.9, 1.7, 1.1] }], ['gui_hill_a', 196, 150, 60, { size: [2, 1.8, 0.95] }], ['gui_hill_c', 214, 80, 90, { size: [1.8, 1.7, 0.85] }], ['gui_hill_d', 150, 210, 0, { size: [2, 1.7, 1] }],
  ],
  build({ set, up }) {
    for (const [u, v, t] of along(beside(TM_WALL, -1.5), 15.6, 14)) if (u < 190) set('tia_walk', u, v, t, { h: 44, sink: 0, room: 0 });
    const a = [44, -128, 22], b = [17, 94, 66], l = hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]) / D, n = 10; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; set('mat_cable', mix(a[0], b[0], k), mix(a[1], b[1], k), t, { h: mix(a[2], b[2], k), sink: 0, room: 0, size: [l / n / 20, (b[2] - a[2]) / n / 5, 1] }); }
    for (let i = 0; i < 9; i++) { const k = 0.06 + i * 0.1; set(['cable_car', 'cable_car_b', 'cable_car_c', 'cable_car_d'][i % 4], mix(a[0], b[0], k) + 0.9, mix(a[1], b[1], k), t - 90, { h: mix(a[2], b[2], k) - 2.4, sink: 0, room: 0, size: 0.95 }); }
    for (const k of [0.02, 0.42, 0.72]) { const u = mix(a[0], b[0], k), v = mix(a[1], b[1], k), g = up(u, v), y = mix(a[2], b[2], k); set('cable_pylon', u, v, t - 90, { size: [1, max(0.5, (y - g) / 15.6), 1], h: g - 0.3, sink: 0 }); }
  },
  trees: [...spot(['tree_white_pine', 'tree_red_pine'], [[88, 106], [98, 108], [112, 112], [122, 118], [48, 110], [52, 116], [-50, 112], [-44, 116], [-104, 116], [-112, 120], [-84, 108], [-74, 108], [92, -68], [104, -70], [124, -76], [84, -48], [146, -78]], 0.8, 1.1)],
  plant: [[4200, (u, v, h, rise, w) => {
    const R = tmRiv(u, v), r = tmRoad(u, v); if (R.d < R.w + 4 || r < 6.5 || abs(u) < 12 && v > 4 && v < 140 || rise > 1.1 || u > 14 && u < 42 && v < -96) return null; if (TM_FIELDS(u, v)) return null; if (hypot(u - 66, v - 108) < 22) return null;
    if (tmBends(u, v) < 3) return sow(w, 0.22, [[1, 'tree_bush_rock']], 0.55); if (abs(u) < 74 && v < 8 && v > -94) return sow(w, 0.4, [[0.6, 'tree_oak'], [0.4, 'tree_bush_rock']], 0.62); if (R.d < R.w + 26 && v < 0) return sow(w, 0.45, [[0.6, 'tree_bamboo_tall'], [0.4, 'tree_oak']], 0.8); if (h > 92) return sow(w, 0.6, [[0.4, 'tree_white_pine'], [0.6, 'tree_oak']], 0.8); return sow(w, v > 140 ? 0.16 : 0.55, [[0.55, 'tree_oak'], [0.2, 'tree_bush_rock'], [0.25, 'tree_white_pine']], 0.72); }]],
  fly: [
    { name: "Up the bends and through Heaven's Gate", kind: 'through', room: 11, sea: true, way: [[50, -280, 46], [30, -200, 34], [2, -130, 32], [-14, -76, 38], [-14, -24, 48], [-5, 30, 60], [0, 72, 66], [0, 106, 67], [0, 170, 74], [20, 250, 88]] },
    { name: 'Along the glass walk', kind: 'between', room: 10, sea: true, way: [[-170, -100, 40], [-80, -128, 42], [10, -132, 46], [80, -126, 50], [150, -126, 56], [230, -130, 64]] },
  ],
};
const TM_FIELDS = fieldsOf([['rice', [-154, -84, 62, 56, 10]], ['rice', [-104, -130, 66, 30, -4]], ['rice', [-24, -146, 74, 30, 4]]]);

// ==================== The rice terraces: one broad hill in steps of water and yellow rice, the village of mushroom houses on its shoulder, the cleft with its stream ====================
const RT_V = 20, RT_TOP = 60, RT_CLEFT = [[6, 30, 5, 55], [10, 10, 5.6, 51], [15, -14, 7, 44], [19, -44, 7.5, 34], [21, -80, 8, 27.4], [27, -114, 8, 22], [32, -146, 8, 17.4]], rtCleft = lineAt(curve(RT_CLEFT).map(q => [q[0], q[1]])), rtFloor = curve(RT_CLEFT);
const RT_RIVER = [[-128, 160, 11, 18.7], [-172, 90, 11, 18.4], [-182, 6, 11, 18.1], [-148, -84, 11, 17.8], [-76, -138, 11, 17.4], [0, -152, 12, 17.1], [58, -152, 12, 16.8], [128, -164, 11, 16.4]], rtRiv = course(RT_RIVER);
const rtRaw = (u, v) => {   // the hill before its steps are cut
  const x = u / (1.28 + 0.0010 * abs(u)), y = v - 38, a = Math.atan2(y, x), e = hypot(x, y * (y > 0 ? 1.25 : 1)) / 164 * (1 + 0.085 * Math.sin(a * 3 + 0.9) + 0.05 * Math.sin(a * 7 + 2)) + 0.06 * cloudy(u, v, 34, 5) + 0.012 * cloudy(u, v, 15, 8);
  let q = RT_V + (RT_TOP - RT_V + 5) * clamp((1.0 - e) / 0.74, 0, 1.06) ** 1.05; const d = (p, r, H) => { const k = hypot(u - p[0], v - p[1]) / r; return RT_V + H * clamp(1.15 * (1 - k), 0, 1); }; q = max(q, d([-168, 96], 104, 34), d([190, 86], 100, 34)); return q;
};
const rtVill = ringAt([[-62, 2], [-40, -8], [-6, -4], [4, 14], [18, 4], [44, -4], [74, 6], [70, 40], [20, 56], [-40, 48]]);
const RT_PATH = curve([[-52, -190], [-38, -140], [-30, -108], [-18, -74], [-22, -44], [-12, -18], [-24, 4], [-8, 26], [2, 52], [10, 90], [4, 140], [12, 220]], 6).map(([u, v]) => [u, v, v < -128 ? RT_V : min(RT_TOP - 3.8 + 0.10 * (v + 8), rtRaw(u, v))]), rtPath = shelf(RT_PATH);
const RICETERRACES = {
  id: 'riceterraces', pic: 'as-farm-riceterraces', name: 'the rice terraces', at: [23.2, 102.8], bearing: 330, rim: [[0, 0, 200], [-90, 30, 160], [100, 30, 165]], fade: 45, wob: 8, drain: true, noLake: true, instead: 300, kind: 0.9, wild: 0, thin: [0.12, 1700],
  top(u, v, h) {
    let r = rtRaw(u, v); r = mix(RT_TOP - 4 + 0.10 * (v + 8), r, smooth(-2, 12, rtVill(u, v))); let q = r + 1.2 * cloudy(u, v, 20, 2) * smooth(150, 185, hypot(u * 0.86, v - 10)); q = max(RT_V - 0.6, q);
    const R = rtRiv(u, v), b = max(0, R.d - R.w); q = min(q, lakeside(b, R.y, max(q, RT_V), 5, 14) + (b > 24 ? 200 : 0)); q = rtPath(u, v, q, 3, 3);
    const d = rtCleft(u, v), a = rtFloor[rtCleft.i], c = rtFloor[rtCleft.i + 1], f = a[3] + (c[3] - a[3]) * rtCleft.k; return v < 34 ? min(q, f + 0.3 + max(0, d - 4.5) * (1.05 + 0.25 * cloudy(u, v, 8, 3))) : q;
  },
  look(u, v, o) {
    green(o, [0.44, 0.60, 0.25]); o.biome = 'rain'; const r = rtRaw(u, v), d = rtCleft(u, v); if (rtVill(u, v) < 0) { o.col = [0.56, 0.66, 0.32]; return; } if (d < 17 && v < 22 || rtRiv(u, v).d < 14) { o.wood = 0.7; o.col = [0.32, 0.52, 0.22]; return; }
    if (rtGrove(u, v) < 0) { o.wood = 1; o.col = [0.24, 0.42, 0.20]; return; } if (r > RT_V + 0.5 && hypot(u * 0.86, v - 10) < 176) paint(o, 'rice'); else { o.wood = 0.6; o.col = [0.36, 0.55, 0.24]; }
  },
  rivers: [{ n: 'the Red River', p: RT_RIVER }, { n: 'the brook of the terraces', p: RT_CLEFT.map(([u, v, w, y]) => [u, v, w, y, 0.8]) }],
  falls: [{ p: [[12, 4], [15, -14], [17, -30], [19, -44]], w: 6 }, { p: [[19.5, -52], [20.5, -68], [21, -84], [24, -100]], w: 6.5 }],
  paths: [{ p: RT_PATH.map(q => [q[0], q[1]]), w: 4.4, kind: 'red', lay: true }],
  things: [
    ['ric_bridge', 19, -46, 4, { h: 34.6, sink: 0, size: 1.12, room: 1 }],
    ...[[-44, 6, 8, 'c'], [-38, 28, -10, 'b'], [-20, 14, 20, 'a'], [-12, 40, 0, 'b'], [24, 26, 0, 'c'], [38, 12, -12, 'b'], [56, 16, -8, 'c'], [48, 34, 10, 'a'], [-54, 24, 14, 'a'], [66, 32, -14, 'b'], [16, 50, 6, 'a'], [-28, 46, 12, 'b']].map(([u, v, t, k]) => ['ric_house_' + k, u, v, t, { size: 1.12, sink: 0.4 }]), ['ric_barn', 30, 40, 20], ['ric_barn', -30, 0, 0], ['ric_watermill', 7, -18, 80, { h: 43, sink: 0 }],
    ['ric_house_b', -150, 100, 20], ['ric_house_a', -164, 92, 0], ['ric_house_c', 184, 90, -10], ['ric_house_a', 170, 96, 10],
  ],
  plant: [[8000, (u, v, h, rise, w) => { const d = rtCleft(u, v); if (rtPath(u, v, 0) !== 0 && rtPath.d < 5) return null; if (rtGrove(u, v) < 0) return sow(w, 0.95, [[0.55, 'tree_bamboo_tall'], [0.25, 'tree_jungle_tall'], [0.2, 'tree_banana']], 0.9); if (d > 6 && d < 20 && v < 16 && v > -140) return sow(w, 0.95, [[0.4, 'tree_banana'], [0.42, 'tree_jungle'], [0.18, 'tree_fern_tall']], 0.85); const R = rtRiv(u, v); if (R.d < 26 && R.d > R.w + 4) return sow(w, 0.4, [[0.6, 'tree_jungle'], [0.4, 'tree_oak']], 0.9); if (rtVill(u, v) < 0) return sow(w, 0.05, [[0.5, 'tree_banana'], [0.5, 'tree_oak']], 0.7); if (hypot(u * 0.86, v - 10) > 178) return sow(w, 0.4, [[0.6, 'tree_jungle'], [0.4, 'tree_oak']]); return sow(w, 0.006, [[0.5, 'tree_oak'], [0.5, 'tree_banana']], 0.7); }]],
  fly: [
    { name: 'Down the cleft and under the stone bridge', kind: 'under', room: 8, sea: true, way: [[-30.2, 229.5, 117.9], [-8.4, 128.1, 98.1], [3.4, 52.7, 78.3], [10.1, 13.5, 68.2], [18, -20, 54.8], [18.9, -43.3, 43.5], [21.6, -91.9, 44.6], [32.4, -148.2, 45.7], [58.4, -229, 48.4]] },
    { name: 'Round the curved steps', kind: 'round', room: 12, sea: true, way: [[-240, 60, 80], [-190, -20, 64], [-130, -80, 52], [-60, -118, 48], [20, -128, 50], [96, -96, 52], [160, -30, 60], [210, 60, 74]] },
  ],
};
const rtG1 = ringAt(oval(-46, 66, 34, 17, 14, 14)), rtG2 = ringAt(oval(54, 68, 34, 17, 14, -14)), rtGrove = (u, v) => min(rtG1(u, v), rtG2(u, v));

// ==================== Guilin: the jade river between steep round hills, the elephant that drinks from it, the hill with the moon in it ====================
const GL = 5.4, GL_RIVER = [[36, 214, 10, 5.2], [30, 160, 16, 4.4], [22, 118, 20, 3.8], [12, 84, 21, 3.4], [0, 44, 21, 3.2], [-2, 6, 21, 3.1], [-8, -36, 23, 3.0], [-6, -68, 32, 2.9], [0, -98, 46, 2.9], [0, -130, 36, 2.6], [-4, -160, 18, 1.8], [-6, -194, 11, 0.4]], glRiv = course(GL_RIVER);
const GL_HILLS = [[-80, -40, 'a', 0.62], [-54, -57, 'd', 0.95], [-34, -76, 'a', 0.52], [-54, -8, 'e', 0.52], [-32, -30, 'd', 0.62], [-46, 26, 'a', 0.62], [-32, 66, 'b', 0.42], [-20, 12, 'd', 0.55], [-66, 10, 'c', 0.5], [-24, 40, 'd', 0.6], [36, 26, 'e', 0.5], [54, 10, 'a', 0.52], [78, 46, 'b', 0.4], [66, -22, 'e', 0.46], [84, -14, 'd', 0.75], [58, -48, 'a', 0.42], [40, 52, 'c', 0.55], [34, -8, 'd', 0.6], [92, -52, 'd', 0.9], [30, 86, 'd', 0.8], [66, 78, 'a', 0.5],
  [-146, 116, 'b', 0.9], [-176, 132, 'c', 0.95], [-206, 60, 'e', 0.8], [-196, 20, 'a', 0.62], [196, 70, 'e', 0.7], [214, 126, 'b', 0.85], [214, 20, 'a', 0.6], [-90, 176, 'e', 0.95], [-40, 206, 'a', 1], [0, 214, 'd', 1.1], [66, 206, 'b', 0.85], [200, 186, 'c', 1], [-120, 206, 'a', 0.9], [30, 226, 'a', 0.95]];
const GL_FIELDS = fieldsOf([['rice', [-108, -112, 104, 60, 8]], ['rice', [-158, -44, 84, 66, 14]], ['rice', [-120, 50, 90, 76, 4]], ['rice', [150, -72, 84, 70, -10]], ['rice', [150, 4, 60, 44, -16]], ['rice', [92, -118, 50, 38, -6]]]);
const GL_ROAD = curve([[-200, -40], [-150, -66], [-112, -82], [-76, -88], [-46, -96], [-34, -58], [-40, -40], [-36, -38]], 6);
const GUILIN = {
  id: 'guilin', pic: 'as-nat-guilin', name: 'Guilin', at: [25, 110.4], bearing: 340, rim: [[0, 0, 195], [-70, 60, 170], [80, 60, 165]], fade: 45, wob: 8, drain: true, noLake: true, instead: 300, kind: 0.48, thin: [0.12, 1700], water: 'calm',
  top(u, v, h) {
    const n = cloudy(u, v, 30, 3); let q = GL + 1.0 * n + 5 * smooth(110, 200, v) + 3 * smooth(120, 200, abs(u)); for (const [a, b, , s] of GL_HILLS) { const d = hypot(u - a, v - b); if (d < 46 * s) q = max(q, GL + 9 * s * smooth(46 * s, 16 * s, d)); } q = max(q, GL + 9 * smooth(70, 34, hypot((u - 112) * 0.8, v - 122)));
    const R = glRiv(u, v), b = max(0, R.d - R.w); return min(q, lakeside(b, R.y, max(q, GL), 7, 9) + (b > 18 ? 200 : 0));
  },
  look(u, v, o) {
    green(o, [0.45, 0.65, 0.27]); o.biome = 'rain'; const R = glRiv(u, v), d = R.d - R.w; if (d < 2) return; if (d < 11 && noise(u / 26, v / 26, 6) > -0.15 && v < 70) { paint(o, 'sand', 0.95); return; }
    const f = GL_FIELDS(u, v); if (f) return paint(o, f[0], smooth(-0.5, 4.5, fieldsOf.edge)); for (const [a, b, , s] of GL_HILLS) if (hypot(u - a, v - b) < 34 * s) { o.wood = 0.9; o.col = [0.30, 0.52, 0.22]; return; } if (v > 90 || u > 100) { o.wood = 0.7; o.col = [0.38, 0.58, 0.24]; }
  },
  rivers: [{ n: 'the Li River', p: GL_RIVER.map(q => [...q, 0]) }],
  paths: [{ p: [[-230, -30], [-180, -50], [-140, -76], [-104, -88], [-70, -90], [-48, -100], [-40, -122], [-60, -170], [-70, -230]], w: 5, kind: 'dirt', lay: true }, { p: [[230, 30], [190, 12], [160, -14], [118, -30], [104, -76], [110, -130], [130, -210]], w: 5, kind: 'dirt', lay: true }],
  things: [
    ['gui_elephant', 30, -84, 4, { h: 2.4, sink: 0, size: [0.56, 0.74, 0.68], room: 3 }], ['gui_moon', 112, 122, -8, { h: GL + 5, sink: 0, size: 1.12, room: 3 }], ['gui_bridge', -8, -40, 4, { h: 2.6, sink: 0, size: 0.84 }],
    ...GL_HILLS.map(([u, v, k, s], i) => ['gui_hill_' + k, u, v, (i * 67) % 360, { size: [s * 1.12, s, s * 1.12], sink: 1, room: 1 }]), ['zha_pavilion', -46, 26, 0, { h: GL + 8 + 38, sink: 0, size: 0.66, room: 0 }], ['wat_pavilion', -4, 104, 0, { size: 0.8 }],
    ['gui_raft', -12, -88, 60, { h: 'water', sink: 0 }], ['gui_raft', -8, -106, -40, { h: 'water', sink: 0 }], ['gui_raft', 14, -112, 60, { h: 'water', sink: 0 }], ['gui_raft', 4, -20, 80, { h: 'water', sink: 0 }],
    ...[[-92, -76, 20, 'b'], [-80, -80, 0, 'a'], [-104, -72, 30, 'c'], [-88, -62, 10, 'a'], [-74, -68, -10, 'b'], [70, -62, -20, 'a'], [80, -70, 10, 'b'], [152, 34, -10, 'b'], [166, 30, 0, 'a'], [160, 44, 20, 'c'], [178, 40, -20, 'b'], [-140, 0, 10, 'a'], [-154, 6, 30, 'b']].map(([u, v, t, k]) => ['wat_house_' + k, u, v, t, { size: 0.9 }]),
  ],
  trees: [...spot(['tree_bamboo_tall'], [[-32, -98, 0.8], [-38, -92, 0.7], [-28, -58, 0.6], [-26, -64, 0.7], [-44, -108, 0.8], [24, -116, 0.8], [32, -112, 0.7], [-20, 8, 0.6], [16, 20, 0.6], [14, -2, 0.7], [86, -98, 0.8], [18, -24, 0.7], [-24, -14, 0.6]]), ...spot(['tree_palm'], [[-112, -88], [-118, -76], [-62, -88], [104, -104], [-134, -66]], 0.7, 0.9)],
  plant: [[5000, (u, v, h, rise, w) => { const R = glRiv(u, v), d = R.d - R.w; if (d < 9 || GL_FIELDS(u, v)) return null; for (const [a, b, , s] of GL_HILLS) if (hypot(u - a, v - b) < 15 * s) return null; if (hypot(u - 44, v + 86) < 30) return null; return sow(w, v > 80 ? 0.5 : u > 40 ? 0.62 : 0.42, [[0.62, 'tree_oak'], [0.24, 'tree_jungle'], [0.14, 'tree_bamboo']], 0.85); }]],
  fly: [
    { name: 'Through the moon hill', kind: 'through', room: 12, sea: true, way: [[70, -210, 80], [82, -110, 70], [92, -10, 60], [103, 60, 55], [112, 122, 53.5], [121, 186, 58], [130, 260, 76]] },
    { name: 'Along the river between the hills', kind: 'between', room: 8, sea: true, way: [[-10, -270, 44], [-4, -190, 24], [-2, -120, 18], [-8, -76, 21], [-3.9, -38.1, 29.7], [-1, 10, 24], [6, 56, 24], [18, 104, 28], [35.2, 158.1, 47.2], [47.1, 227.9, 68.7]] },
  ],
};

// ==================== Zhangjiajie: the forest of sandstone pillars, the natural bridge between two of them, the lift of glass ====================
const ZJ = 6, ZJ_RIVER = [[-176, -128, 8, 5.6], [-120, -122, 11, 5.0], [-72, -116, 13, 4.6], [-28, -97, 14, 4.2], [4, -98, 14, 4.0], [30, -110, 14, 3.7], [48, -96, 14, 3.4], [80, -102, 14, 3.0], [124, -96, 14, 2.6], [172, -50, 15, 2.1], [198, 20, 15, 1.7], [222, 66, 16, 1.4]], zjRiv = course(ZJ_RIVER);
const ZJ_BROOK = [[16, 96, 6, 9], [10, 50, 7, 8.2], [3, 6, 9, 7.2], [4, -34, 11, 6.2], [-4, -66, 14, 5.0], [2, -96, 15, 4.0]], zjBr = course(ZJ_BROOK);
const ZJ_ROCKS = [[-104, -88, 'c', 0.86, 20], [-62, -98, 'e', 0.5, 0], [-96, -48, 'b', 0.8, 0], [-108, -8, 'a', 0.7, 60], [-60, 34, 'b', 0.78, 100], [-26, -20, 'a', 0.76, 30], [30, -20, 'b', 0.8, 200], [28, -66, 'e', 0.86, 90], [70, 36, 'a', 0.76, 140], [104, -28, 'c', 0.62, 200], [156, 6, 'd', 0.7, 0], [136, -58, 'c', 0.7, 120], [-140, -50, 'a', 0.62, 200],
  [-150, 30, 'd', 0.8, 40], [-128, 66, 'e', 0.95, 0], [-92, 60, 'b', 0.66, 150], [-84, 96, 'd', 0.8, 0], [-46, 78, 'a', 0.62, 220], [-56, 122, 'e', 1, 40], [-30, 118, 'd', 0.8, 10], [-8, 100, 'b', 0.58, 80], [16, 112, 'e', 0.9, 170], [40, 84, 'd', 0.86, 20], [58, 110, 'a', 0.62, 260], [86, 88, 'b', 0.7, 10], [96, 60, 'd', 0.7, 70], [114, 118, 'e', 0.95, 100], [128, 72, 'a', 0.58, 0], [150, 104, 'd', 0.72, 40], [-112, 112, 'a', 0.6, 130], [-160, 92, 'b', 0.6, 30], [176, 62, 'e', 0.7, 0], [36, 130, 'a', 0.6, 0], [-92, 134, 'd', 0.86, 0], [80, 134, 'd', 0.8, 90]];
const ZJ_BR = [0, 40, 0];
const ZHANGJIAJIE = {
  id: 'zhangjiajie', pic: 'as-nat-zhangjiajie', name: 'Zhangjiajie', at: [29.819, 110.497], bearing: 340, rim: [[0, 0, 180], [-60, 60, 150], [60, 60, 150]], fade: 45, wob: 8, noLake: true, instead: 300, kind: 0.35, thin: [0.12, 1700], water: 'turquoise',
  top(u, v, h) {
    const n = cloudy(u, v, 28, 3); let q = ZJ + 4 + 2.2 * n + 5 * smooth(90, 160, abs(u)); q = max(q, ZJ + 38 * smooth(134, 178, v + 0.05 * abs(u) + 10 * n) * smooth(220, 120, abs(u)));
    for (const [a, b, , s] of ZJ_ROCKS) { const d = hypot(u - a, v - b); if (d < 34 * s) q += 7 * s * smooth(34 * s, 12 * s, d); }
    const B = zjBr(u, v), b0 = max(0, B.d - B.w); if (v < 100) q = min(q, lakeside(b0, B.y, max(q, ZJ), 4, 14) + (b0 > 20 ? 200 : 0)); const R = zjRiv(u, v), b = max(0, R.d - R.w); return min(q, lakeside(b, R.y, max(q, ZJ), 4, 12) + (b > 18 ? 200 : 0));
  },
  look(u, v, o) { green(o, [0.34, 0.56, 0.24]); o.wood = 0.9; o.biome = 'rain'; if (v > 140) { o.rock = 0; o.col = [0.36, 0.56, 0.25]; } if (u > 120 && v > 20) { o.wood = 0.2; o.col = [0.50, 0.66, 0.32]; const f = ZJ_FIELDS(u, v); if (f) paint(o, f[0], smooth(-0.5, 4.5, fieldsOf.edge)); } },
  rivers: [{ n: 'the Golden Whip Stream', p: ZJ_BROOK.map((q, i) => [...q, i < 5 ? 0.5 : 0.2]) }, { n: 'the Li River', p: ZJ_RIVER.map(q => [...q, 0.25]) }],
  falls: [[-84, 0], [-14, 52], [46, 14], [98, 8]].map(p => ({ steam: p, h: 16, size: 3.4, w: 1.4 })),   // mist between the pillars: each plume costs about a millisecond, so there are few
  things: [
    ['zha_bridge', ...ZJ_BR, { h: ZJ + 2, sink: 0, size: [0.96, 0.84, 0.96], room: 3 }], ['zha_lift', -54, -58, 0, { size: 0.72, sink: 1, room: 3 }], ['zha_pillar_c', 62, -44, 0, { size: [0.92, 0.94, 0.92], sink: 1 }], ['zha_pavilion', 57, -44, 0, { h: ZJ + 74.5, sink: 0, size: 0.8, room: 0 }],
    ...ZJ_ROCKS.map(([u, v, k, s, t]) => ['zha_pillar_' + k, u, v, t, { size: [s * 1.04, s, s * 1.04], sink: 1.5, room: 1 }]),
    ...[[-12, -84, 0], [10, -84, 80], [-8, -58, 40], [8, -46, 120], [-6, -30, 10], [14, -96, 60], [22, -104, 20], [-10, -96, 90]].map(([u, v, t]) => ['rock_granite_' + (t % 40 ? 'a' : 'b'), u, v, t, { size: 0.34, sink: 0.3, room: 0 }]),
  ],
  build({ set }) {
    const rope = (a, b, n, sag, kind = 'zha_rope') => { const l = hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]) / D; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; set(kind, mix(a[0], b[0], k), mix(a[1], b[1], k), t, { h: mix(a[2], b[2], k) - sag * 4 * k * (1 - k), sink: 0, room: 0, size: [l / n / 40, 1, 1] }); } };
    rope([-40, -52, ZJ + 66], [-30, -22, ZJ + 62], 1, 0); rope([-22, -14, ZJ + 62], [-24, 26, ZJ + 66], 1, 0);
    const line = (a, b, n, c) => { const l = hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]) / D; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; set('mat_cable', mix(a[0], b[0], k), mix(a[1], b[1], k), t, { h: mix(a[2], b[2], k), sink: 0, room: 0, size: [l / n / 20, max(0.02, abs(b[2] - a[2]) / n / 5), 1] }); } for (let i = 0; i < c; i++) { const k = (i + 0.7) / (c + 0.4); set(['cable_car_b', 'cable_car', 'cable_car_c'][i % 3], mix(a[0], b[0], k), mix(a[1], b[1], k), t - 90, { h: mix(a[2], b[2], k) - 3.2, sink: 0, room: 0, size: 1.25 }); } };
    line([34, -20, ZJ + 60], [58, -36, ZJ + 74], 2, 1); line([-100, -78, ZJ + 56], [-66, -56, ZJ + 66], 2, 2);
  },
  plant: [[4400, (u, v, h, rise, w) => { if (zjBr(u, v).d < 9 && v < 104 || zjRiv(u, v).d < 12 || rise > 1.2) return null; for (const [a, b, , s] of ZJ_ROCKS) if (hypot(u - a, v - b) < 13 * s) return null; if (hypot(u, v - 40) < 16) return null; if (u > 124 && v > 10) return sow(w, 0.12, [[1, 'tree_oak']]); return sow(w, v > 20 && v < 130 ? 0.34 : 0.72, [[0.62, 'tree_oak'], [0.28, 'tree_jungle'], [0.1, 'tree_white_pine']], 0.95); }]],
  fly: [
    { name: 'Under the natural stone bridge', kind: 'under', room: 9, sea: true, way: [[11.8, -254.8, 65.8], [19.7, -170, 62], [10, -106.8, 44.9], [8.1, -35.5, 32.3], [2.5, 39.9, 38.6], [2.3, 84.3, 60.2], [0.5, 131.8, 81.4], [12.5, 209.9, 94.6]] },
    { name: 'Between the pillars', kind: 'between', room: 8, sea: true, way: [[-191.1, -204, 74.6], [-120, -150, 46], [-61.6, -120, 37.9], [-1.5, -90.2, 40.2], [45.8, -86.6, 39], [86.8, -73.3, 41.5], [117.3, -47.8, 50.6], [150, -20, 47], [188.4, 16.5, 61.1], [240, 60, 68]] },
  ],
};
const ZJ_FIELDS = fieldsOf([['rice', [160, 90, 50, 60, 10]], ['wheat', [150, 150, 60, 40, -10]], ['ploughed', [190, 120, 30, 60, 10]]]);

// ==================== The bamboo sea: a sunny lane under tall bamboo, the bamboo bridge over it, the red cliff with its waterfall and temple, the tea farm ====================
const BB = 7, BB_CLIFF = [-112, 8, 32], BB_RIVER = [[-34, 196, 26, 3.9], [2, 168, 28, 3.8], [40, 146, 32, 3.7], [50, 116, 36, 3.65], [26, 90, 42, 3.6], [8, 64, 48, 3.55], [30, 42, 46, 3.5], [68, 44, 38, 3.4], [104, 68, 32, 3.3], [138, 84, 28, 3.2], [168, 52, 25, 3.1], [178, -4, 24, 3.0], [172, -56, 24, 3.0], [153, -90, 24, 2.9]], bbRiv = course(BB_RIVER);
const BB_LAKE = [[-142, -44], [-128, -32], [-112, -22], [-98, -20], [-82, -32], [-62, -46], [-58, -60], [-76, -76], [-98, -80], [-122, -72], [-140, -58]], bbLake = ringAt(BB_LAKE), bbMesa = ringAt([at(BB_CLIFF, -52, 14), at(BB_CLIFF, 46, 14), at(BB_CLIFF, 60, 34), at(BB_CLIFF, 40, 62), at(BB_CLIFF, -10, 76), at(BB_CLIFF, -60, 60)]);
const BB_LANE = curve([[-30, -260], [-14, -200], [-4, -150], [2, -112], [8, -76], [14, -52], [16, -30], [14, -19]], 6), bbLane = lineAt(BB_LANE);
const BB_TER = [[60, -72], [76, -84], [108, -88], [134, -76], [146, -46], [146, -6], [134, 30], [108, 40], [84, 24], [70, -6], [60, -36]], bbTer = ringAt(BB_TER), bbStep = d => (d <= 0 ? 0 : 4.6 * (Math.floor(d / 13) + smooth(0.74, 0.98, (d / 13) % 1)));
const bbSee = lineAt([at(BB_CLIFF, 38, -30), at(BB_CLIFF, 36, -46), [-48, -80]]), BB_YARD = [[104, -58], [98, 4], [124, -4], [116, -30]];
const BAMBOO = {
  id: 'bamboo', pic: 'as-nat-bamboo', name: 'the bamboo sea', at: [28.5, 104.9], bearing: 300, rim: [[0, 0, 190], [-80, 40, 150], [70, 20, 150]], fade: 45, wob: 8, drain: true, noLake: true, instead: 300, kind: 0.8, thin: [0.12, 1700], water: 'huangpu',
  top(u, v, h) {
    const n = cloudy(u, v, 30, 3); let q = BB + 1.4 * n + 9 * smooth(120, 185, hypot(u, v + 10)); q = max(q, BB + dome(u, v, -60, 104, 58, 34) + dome(u, v, 100, 118, 40, 22), BB + dome(u, v, -140, 120, 80, 48), BB + dome(u, v, 128, 144, 54, 32), BB + dome(u, v, -4, 170, 54, 28));
    q = max(q, table(bbMesa(u, v) + 3 * n, 49, 9, 0.3, 26)); const t = -bbTer(u, v); if (t > 0) q = max(q, BB + 1 + min(18.4, bbStep(t + 4)));
    if (bbLane(u, v) < 9 && v < 14) q = mix(BB - 0.4, q, smooth(4, 9, bbLane.d ?? bbLane(u, v)));
    const L = bbLake(u, v); if (L < 24 && v < 6) q = min(q, lakeside(max(0, L), 5.4, max(q, BB), 5, 8) + (L > 14 ? 200 : 0)); const R = bbRiv(u, v), b = max(0, R.d - R.w); return min(q, lakeside(b, R.y, max(q, BB), 8, 14) + (b > 24 ? 200 : 0));
  },
  look(u, v, o) {
    green(o, [0.42, 0.62, 0.24]); o.biome = 'rain'; const R = bbRiv(u, v); if (R.d < R.w + 6) { paint(o, 'sand', 0.6); return; } if (bbLake(u, v) < 6) { o.water = 'calm'; o.w = 1; } if (bbMesa(u, v) < 16) { o.wood = 0.8; o.col = [0.32, 0.54, 0.20]; if (bbMesa(u, v) > -3) { paint(o, 'redwall', 0.8); } return; }
    if (bbLake(u, v) < 12 && v < 4) { o.col = [0.60, 0.62, 0.36]; return; } if (bbLane(u, v) < 12) { o.col = [0.60, 0.68, 0.32]; return; } const t = -bbTer(u, v); if (t > 0) { if (t < 31 && (t + 4) % 13 < 9.4 && v < 24) paint(o, 'greens', 1); else o.col = [0.58, 0.66, 0.34]; return; } o.wood = 0.8;
  },
  rivers: [{ n: 'the Yangtze River', p: BB_RIVER }], lakes: [{ n: 'the lake under the cliff', ring: BB_LAKE, level: 5.4 }],
  falls: [{ p: [at(BB_CLIFF, -22, -23.5), at(BB_CLIFF, -22, -29), at(BB_CLIFF, -22, -35)], w: 6, over: [45.6, 5.5] }, { steam: [-40, 70], h: 18, size: 4, w: 0.9 }, { steam: [70, 100], h: 18, size: 4, w: 0.9 }],
  paths: [{ p: BB_LANE.map(q => [q[0], q[1]]), w: 7, kind: 'dirt', lay: true }, { p: [[14, -56], [-14, -40], [-40, -22], [-54, -8]], w: 4, kind: 'dirt' }, { p: [[14, -46], [40, -30], [62, -20], [80, -13], [97, -14]], w: 3.4, kind: 'dirt' }],
  things: [
    ['bam_cliff', ...BB_CLIFF, { h: BB - 0.8, sink: 0, room: 3 }], ['bam_temple', ...at(BB_CLIFF, 41, -25), BB_CLIFF[2] - 6, { h: BB - 0.6, sink: 0, size: 1.36, room: 3 }], ['bam_bridge', 10, -62, 8, { h: BB - 0.6, sink: 0, size: 1.12, room: 2 }],
    ['gui_raft', -84, -58, 40, { h: 'water', sink: 0 }], ['gui_raft', -76, -52, 44, { h: 'water', sink: 0 }], ['gui_raft', -112, -52, -20, { h: 'water', sink: 0 }],
    ['bam_house_a', 112, -56, -24], ['bam_house_b', 104, -32, -20], ['wat_house_a', 88, -26, -10], ['bam_house_a', 118, -10, -30], ['wat_house_b', 100, 8, -16], ['bam_house_a', 88, 6, -6], ['wat_house_c', 124, 12, -20], ['wat_house_a', 126, -30, -30],
    ...[[-128, -28], [-80, -22], [-124, -84], [-58, -34], [-60, -72]].map(([u, v], i) => ['rock_pink_' + (i % 2 ? 'b' : 'a'), u, v, i * 70, { size: 0.4, sink: 0.5 }]),
  ],
  trees: [...spot(['tree_oak'], [[-54, -20], [-38, -34], [-62, 6], [-122, -92], [66, -30], [78, -90], [140, -40], [138, -10]], 0.8, 1.1)],
  plant: [[6600, (u, v, h, rise, w) => {
    const R = bbRiv(u, v); if (R.d < R.w + 5 || bbLake(u, v) < 6 || bbTer(u, v) < 3 || rise > 1.2) return null; const l = bbLane(u, v); if (u > -40 && u < 80 && v > -46 && v < 56 && bbTer(u, v) > 0 && (u > 14 || v > -26)) return sow(w, 0.22, [[1, 'tree_bush_rock']], 0.7); if (bbSee(u, v) < 20) return null; if (bbLake(u, v) < 34 && v < -34 && u < -44) return sow(w, 0.3, [[0.7, 'tree_bush_rock'], [0.3, 'tree_oak']], 0.6); if (l < 8.5 || v < -40 && v > -84 && abs(u - 10) < 15) return null; const c = Math.cos(BB_CLIFF[2] * D), s = Math.sin(BB_CLIFF[2] * D), x = (u + 112) * c + (v - 8) * s, y = -(u + 112) * s + (v - 8) * c; if (abs(x) < 66 && y > -52 && y < 8 && h < 40) return null;
    return hypot(u, v + 60) < 130 || bbMesa(u, v) < 0 ? sow(w, 0.78, [[0.86, 'tree_bamboo_tall'], [0.14, 'tree_bamboo']], l < 14 ? 0.85 : 1) : sow(w, 0.6, [[0.45, 'tree_bamboo_tall'], [0.3, 'tree_bamboo'], [0.25, 'tree_oak']], 0.95); }]],
  fly: [
    { name: 'Along the lane and under the bamboo bridge', kind: 'under', room: 7, sea: true, way: [[-30.2, -280.4, 46.7], [-14.7, -211.8, 32.7], [-10.3, -146.1, 21.9], [6.1, -107.2, 24.7], [10.2, -61.6, 15.4], [21.3, -20.1, 24.7], [18.4, 43, 32], [37.8, 109.6, 50.7], [61, 188.3, 78.2]] },
    { name: 'Behind the waterfall', kind: 'behind', room: 8, sea: true, way: [[88, -118, 50], [56, -78, 38], [30, -47, 29], [8, -28, 22.5], [-12, -18, 20.5], [-34, -14.5, 20], [-58, -18.5, 21], [-84, -33, 25], [-106, -53, 32], [-130, -84, 44]].map(([x, y, h]) => [...at(BB_CLIFF, x, y), h]) },
  ],
};

// ==================== The Great Wall: over all the crests from tower to tower, the fort with its great gate in the pass, the village by the lake ====================
const gwNodes = P => {   // the wall in pieces of eight metres: its corners [u, v, height], each at most 5 m above the one before
  const L = curve(P, 2), out = [[P[0][0], P[0][1], Math.round(P[0][2])]]; let s = 0; const all = L.reduce((t, q, i) => t + (i ? hypot(q[0] - L[i - 1][0], q[1] - L[i - 1][1]) : 0), 0), n = Math.round(all / 8), g = all / n;
  for (let i = 1, next = g; i < L.length; i++) { const a = L[i - 1], b = L[i], l = hypot(b[0] - a[0], b[1] - a[1]); while (s + l >= next - 1e-6 && out.length <= n) { const k = (next - s) / l, y = mix(a[2], b[2], k), q = out[out.length - 1][2]; out.push([mix(a[0], b[0], k), mix(a[1], b[1], k), q + Math.round(clamp(y - q, -5, 5))]); next += g; } s += l; } return out;
};
const GW_1 = gwNodes([[-196, -150, 34], [-150, -128, 31], [-116, -108, 26], [-84, -92, 20], [-60, -77.6, 10]]), GW_2 = gwNodes([[-62, -76, 11], [-70, -52, 18], [-82, -30, 27], [-108, -14, 33], [-134, 8, 42], [-134, 36, 40], [-122, 62, 47], [-146, 84, 40], [-168, 104, 41], [-196, 118, 34], [-222, 124, 30]]);
const GW_3 = gwNodes([[-12, -58.5, 10], [-2, -40, 19], [-10, -14, 30], [-24, 8, 36], [-22, 34, 43], [-6, 56, 49], [-4, 82, 58], [20, 98, 50], [42, 120, 45], [74, 142, 50], [104, 162, 59], [128, 172, 64], [160, 168, 54], [190, 156, 44]]), GW_4 = gwNodes([[-8, -95, 10], [16, -92, 14], [42, -86, 20], [62, -91, 19], [82, -88, 20], [91, -66, 23], [92, -40, 29], [112, -22, 36], [136, -4, 45], [136, 22, 42], [146, 48, 42], [160, 66, 45], [184, 86, 46], [206, 100, 38]]);
const GW_5 = gwNodes([[41, -88, 20], [36, -102, 20], [23, -122, 21], [13, -146, 23], [6, -180, 25], [4, -214, 26]]), GW_WALLS = [GW_1, GW_2, GW_3, GW_4, GW_5], gwLines = GW_WALLS.map(N => [N, lineAt(N.map(q => [q[0], q[1]]))]);
const GW_LAKE = [[14, -26], [30, -36], [54, -34], [66, -16], [62, 6], [70, 24], [62, 32], [50, 14], [36, 4], [18, -4]], gwLake = ringAt(GW_LAKE), GW_POND = [[-66, -14], [-58, -26], [-50, -14], [-52, 8], [-60, 20], [-68, 6]], gwPond = ringAt(GW_POND), GW_BROOK = [[-70, 176, 5, 15], [-60, 130, 6, 13.6], [-70, 90, 6, 12], [-56, 54, 7, 10.6], [-60, 14, 8, 9.4]], gwBrook = course(GW_BROOK);
const GW_ROAD = curve([[-70, -260], [-48, -190], [-34, -140], [-26, -104], [-34, -72], [-44, -44], [-50, -30]], 6), GW_ROAD2 = curve([[-27, -108], [-16, -80], [0, -66], [20, -60], [44, -56]], 5), gwR = lineAt(GW_ROAD), gwR2 = lineAt(GW_ROAD2);
const GW_COURTS = [['bei_court_a', 6, -52, 12, 0.72], ['bei_court_b', 26, -46, 10, 0.72], ['bei_court_c', 14, -68, 14, 0.7], ['bei_court_a', 36, -66, 12, 0.7], ['bei_court_b', 54, -58, 16, 0.66]];
const GREATWALL = {
  id: 'greatwall', pic: 'as-geo-greatwall', name: 'the Great Wall', at: [41.05, 116.909], bearing: 330, rim: [[0, 0, 200], [-80, 40, 165], [90, 50, 160]], fade: 45, wob: 8, drain: true, noLake: true, instead: 300, kind: 0.3, thin: [0.4, 360], wild: 0.3,
  top(u, v, h) {
    const n = cloudy(u, v, 24, 3), m = cloudy(u, v, 10, 9), k = 0.60 * (1 + 0.42 * n + 0.2 * m); let q = 9.4 + 1.6 * n + 16 * smooth(120, 190, abs(u)) * (0.6 + 0.4 * n) + 24 * smooth(110, 190, v) * smooth(-0.6, 0.6, n); q = max(q, 9 + dome(u, v, -92, 178, 70, 48), 9 + dome(u, v, 70, 78, 44, 24));
    for (const [N, f] of gwLines) { const d = f(u, v); if (d > 90) continue; const y = N[f.i][2] + (N[f.i + 1][2] - N[f.i][2]) * f.k; q = max(q, y - 0.3 - max(0, d - 4.6) * k); }
    q = mix(9.2, q, smooth(-1, 9, quad(u, v, [28, -58, 74, 36, 12]))); const a = quad(u, v, [-36, -68, 47, 24, 22]); if (a < 10) q = mix(8.6, q, smooth(0, 10, a)); for (const f of [gwR, gwR2]) { const d = f(u, v); if (d < 12 && v < -34) q = min(q, 8.6 + 1.2 * max(0, d - 5)); }
    const L = min(gwLake(u, v), gwPond(u, v) + 0); q = min(q, lakeside(max(0, L), gwLake(u, v) < gwPond(u, v) ? 7.4 : 9.2, max(q, 9), 4, 6) + (L > 10 ? 300 : 0)); const R = gwBrook(u, v); if (R.d < 26) q = min(q, R.y + 0.4 + max(0, R.d - R.w) * 0.6); return q;
  },
  look(u, v, o) {
    green(o, [0.42, 0.59, 0.26]); o.wood = 0.6; for (const [, f] of gwLines) if (f(u, v) < 9) { o.wood = 0; o.col = [0.60, 0.66, 0.36]; } if (quad(u, v, [28, -58, 74, 36, 12]) < 2 || gwR(u, v) < 9 || gwR2(u, v) < 7) { o.wood = 0; o.col = [0.64, 0.68, 0.38]; } if (gwLake(u, v) < 6) o.col = [0.74, 0.68, 0.46];
  },
  lakes: [{ n: 'the lake at the Great Wall', ring: GW_LAKE, level: 7.4 }, { n: 'the pond in the pass', ring: GW_POND, level: 9.2 }], rivers: [{ n: 'the brook in the pass', p: GW_BROOK }],
  paths: [{ p: GW_ROAD.map(q => [q[0], q[1]]), w: 6, kind: 'dirt', lay: true }, { p: GW_ROAD2.map(q => [q[0], q[1]]), w: 4.6, kind: 'dirt', lay: true }],
  things: [
    ['gwl_gate', -36, -68, 22, { h: 8.8, sink: 0, size: 1.04, room: 2 }], ...GW_COURTS.map(([k, u, v, t, s]) => [k, u, v, t, { size: s, sink: 0.3 }]),
    ...[[-104, -78, 0, 'a', 0.30], [-118, -70, 60, 'b', 0.26], [-70, -108, 20, 'a', 0.24], [28, -24, 30, 'b', 0.24], [118, -46, 0, 'a', 0.26], [98, -100, 70, 'b', 0.3], [58, -104, 0, 'a', 0.3], [70, -108, 40, 'b', 0.26], [-24, -30, 10, 'a', 0.2], [150, -30, 30, 'a', 0.26], [-96, 30, 90, 'b', 0.24], [16, 60, 0, 'a', 0.24], [-130, -96, 30, 'b', 0.34], [-90, -120, 80, 'a', 0.3], [-46, -128, 10, 'b', 0.28], [40, -134, 60, 'a', 0.3], [-160, 20, 0, 'a', 0.36], [-110, 90, 50, 'b', 0.34], [60, 100, 20, 'a', 0.36], [112, 20, 80, 'b', 0.3], [170, 40, 10, 'a', 0.3], [-40, 40, 40, 'b', 0.24]].map(([u, v, t, k, s]) => ['crag_grey_' + k, u, v, t, { size: s, sink: 2, room: 0 }]),
  ],
  build({ set, r }) {
    const wall = (N, kind, top) => { for (let i = 1; i < N.length; i++) { const a = N[i - 1], b = N[i], d = b[2] - a[2], up = d >= 0, l = hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]) / D + (up ? 0 : 180), k = min(top, abs(d)); set(kind(k), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, t, { h: min(a[2], b[2]), sink: 0, room: 0, size: [l / 8, 1, 1] }); } };
    for (const N of [GW_1, GW_2, GW_3, GW_4]) wall(N, k => 'gwl_wall_' + k, 5); wall(GW_5, k => 'gwl_ruin_' + (k < 1.5 ? 0 : k < 3 ? 2 : 4), 5);
    const tower = (N, L) => L.forEach(([u, v, k, s = 1]) => { let b = 1e9, j = 0; N.forEach((q, i) => { const d = hypot(q[0] - u, q[1] - v); if (d < b) { b = d; j = i; } }); const p = N[max(0, j - 1)], n = N[min(N.length - 1, j + 1)]; set('gwl_tower_' + k, N[j][0], N[j][1], Math.atan2(n[1] - p[1], n[0] - p[0]) / D, { h: N[j][2] + 0.2, sink: 0, room: 0, size: s }); });
    tower(GW_1, [[-84, -92, 'a', 1.12], [-150, -128, 'b']]); tower(GW_2, [[-82, -30, 'a'], [-134, 8, 'a'], [-122, 62, 'b'], [-168, 104, 'a']]); tower(GW_3, [[-10, -14, 'a'], [-24, 20, 'b'], [-4, 82, 'a', 1.1], [42, 120, 'b'], [128, 172, 'a', 1.1], [190, 156, 'b']]); tower(GW_4, [[-8, -95, 'b', 0.8], [42, -86, 'a', 1.15], [86, -86, 'b'], [92, -40, 'a'], [136, 0, 'a'], [146, 48, 'b'], [184, 86, 'a']]); tower(GW_5, [[4, -214, 'b']]);
  },
  trees: [...spot(['tree_sakura'], [[-52, -104], [-60, -58], [-74, -66], [10, -112], [54, -110], [66, -78], [4, -36], [38, 28], [-92, -52], [120, -40]], 0.45, 0.6), ...spot(['tree_maple'], [[84, -112], [112, -104], [122, -90], [132, -80], [104, -56], [120, -70]], 0.7, 1)],
  plant: [[7600, (u, v, h, rise, w) => {
    if (rise > 1.1 || gwLake(u, v) < 5 || gwPond(u, v) < 4 || gwBrook(u, v).d < 7 || quad(u, v, [28, -58, 74, 36, 12]) < 4 || quad(u, v, [-36, -68, 52, 30, 22]) < 4) return null; for (const [, f] of gwLines) if (f(u, v) < 8.5) return null; if (gwR(u, v) < 7 || gwR2(u, v) < 6) return null; return sow(w, 0.60 + 0.4 * cloudy(u, v, 30, 12), [[0.58, 'tree_oak'], [0.26, 'tree_bush_rock'], [0.14, 'tree_white_pine'], [0.02, 'tree_maple']], 0.72); }]],
  fly: [
    { name: 'Through the gate in the pass', kind: 'through', room: 8, sea: true, way: [[-30.1, -278.1, 66.5], [-24, -191.2, 38.3], [-22.1, -110.1, 19.5], [-30.6, -81.1, 17.5], [-36.1, -66.1, 17.3], [-43.5, -49.8, 17.5], [-55, -24.6, 27], [-65.2, 38.5, 41.1], [-64, 113.2, 54.1], [-42, 203.2, 84.1]] },
    { name: 'Along the wall from tower to tower', kind: 'along', room: 12, sea: true, way: [[-230, -210, 86], [-150, -146, 66], [-76, -112, 48], [0, -108, 46], [66, -72, 56], [112, -40, 72], [160, 20, 84], [200, 100, 90]] },
  ],
};

// ==================== The rainbow hills of Danxia: striped ridges with rills, the lookouts on the great hill, the red rock gate, the narrow gorge, a village with maize and rapeseed ====================
const DX = 13, dxCrest = lineAt([[-62, -78], [-54, -64], [-48, -50], [-39, -30], [-24, -16], [-11, 0]]), DX_CH = [3, 17, 27, 41, 46, 32];
const DX_SNOW = [[-232, 196, 60, 0.9], [-196, 226, 74, 0.95], [-152, 214, 58, 0.9], [-118, 238, 84, 1], [-78, 222, 64, 0.9], [-42, 240, 82, 1], [-4, 222, 72, 0.9], [38, 216, 116, 1.1], [66, 238, 88, 1], [104, 226, 74, 0.95], [142, 236, 88, 1], [182, 218, 68, 0.95], [214, 228, 84, 1], [250, 200, 62, 0.9]];   // [u, v, height over the valley, how steep]
const dxTent = (u, v) => { let q = 0; const w = 1 + 0.16 * cloudy(u, v, 13, 21); for (const [a, b, H, ks, x, y] of TENTS) { const du = u - a, dv = v - b; if (hypot(du, dv) > 90) continue; const s = Math.sqrt((du * x + dv * y) ** 2 + 5) - 2.2, p = max(0, abs(du * y - dv * x) * w - 1.2); q = max(q, H - ks * s - (b > 100 ? 0.8 : a < 0 && a > -60 && b < 10 ? 0.95 : 1.12) * p + 0.0062 * p * p * smooth(80, 50, p)); } return q; };
const dxPeak = (u, v) => { let q = 0; for (const [a, b, H, k] of DX_SNOW) { const du = u - a, dv = v - b, d = hypot(du, dv); if (d > 130) continue; const t = Math.atan2(dv, du), rib = abs(((t * 5 / (2 * Math.PI) + 0.4 * cloudy(u, v, 40, 31) + a) % 1 + 1) % 1 * 2 - 1); q = max(q, H - k * d * (0.74 + 0.5 * rib * smooth(4, 22, d)) + 0.0016 * d * d); } return q; };
const DX_LANE = curve([[-118, -260], [-96, -180], [-62, -132], [-44, -106], [-18, -96], [-3, -80], [-2, -58], [-4, -30], [4, 6], [26, 30], [60, 32], [120, 26], [220, 30]], 6), dxLane = lineAt(DX_LANE), DX_LANE2 = curve([[-46, -108], [-70, -92], [-60, -62], [-72, -36], [-70, 0], [-46, 30], [-6, 26]], 6), dxLane2 = lineAt(DX_LANE2), DX_LANE3 = curve([[-3, -84], [22, -60], [60, -56], [120, -62], [230, -70]], 6), dxLane3 = lineAt(DX_LANE3);
const dxFlat = ringAt([[-74, -240], [-50, -120], [-22, -102], [-5, -88], [8, -66], [30, -52], [56, -54], [74, -62], [120, -68], [200, -78], [230, -240]]);
const DX_FIELDS = fieldsOf([['cane', [8, -95, 26, 25, -36], [0.40, 0.60, 0.22]], ['canola', [-11, -110, 23, 40, -36], [0.97, 0.85, 0.20]], ['cane', [-33, -129, 23, 44, -36], [0.42, 0.62, 0.24]], ['cane', [64, -74, 40, 19, -8], [0.42, 0.63, 0.24]], ['canola', [103, -80, 32, 21, -8], [0.97, 0.85, 0.20]], ['cane', [139, -86, 34, 23, -8], [0.44, 0.64, 0.24]], ['canola', [132, -109, 40, 20, -8], [0.97, 0.85, 0.20]], ['canola', [40, -160, 40, 24, 10], [0.97, 0.85, 0.20]], ['cane', [90, -150, 44, 26, 0], [0.42, 0.62, 0.24]]]);
const DANXIA = {
  id: 'danxia', pic: 'as-nat-danxia', name: 'the rainbow hills', at: [38.8, 100.2], bearing: 200, rim: [[0, 0, 195], [-70, 30, 160], [80, 30, 160], [-110, 170, 130], [10, 190, 130], [130, 170, 130]], fade: 45, wob: 8, drain: true, noLake: true, instead: 300, wild: 0.2, kind: 0.1, thin: [0.4, 340],
  top(u, v, h) {
    const n = cloudy(u, v, 30, 3), g = DX + 0.8 * n; let q = max(g, DX + dxTent(u, v), v > 90 ? DX + dxPeak(u, v) : 0); const e = dxCrest(u, v); if (e < 24) { const i = dxCrest.i; q = max(q, DX + DX_CH[i] + (DX_CH[i + 1] - DX_CH[i]) * dxCrest.k - 1.7 * max(0, e - 1.5)); }
    if (dxFlat(u, v) < 14) q = mix(DX - 0.2, q, smooth(0, 14, dxFlat(u, v))); const l = min(dxLane(u, v), dxLane2(u, v), dxLane3(u, v)); return min(q, DX - 0.7 + max(0, l - 4.5) * 1.25);
  },
  look(u, v, o) {
    green(o, [0.80, 0.62, 0.42]); o.wood = 0; o.biome = 'desert'; const l = min(dxLane(u, v), dxLane2(u, v), dxLane3(u, v)); if (l < 5) { o.col = [0.90, 0.82, 0.66]; return; } if (v > 110 && dxPeak(u, v) > dxTent(u, v)) { o.rock = 1; o.tone = 0.25; o.snow = DX + 60; o.floor = DX; o.col = [0.72, 0.60, 0.44]; return; } const F = dxFlat(u, v);
    if (F < 2) { const f = DX_FIELDS(u, v); if (f && fieldsOf.edge > 0.2) { paint(o, f[0], smooth(-0.5, 4.5, fieldsOf.edge)); land(o, f[2]); return; } o.col = u > 26 && v > -100 ? [0.60, 0.68, 0.36] : [0.80, 0.66, 0.44]; return; } const te = dxTent(u, v); if (l > 5.4 && te > 0.1) paint(o, 'rainbow', smooth(4.8, 7.5, l) * smooth(-0.8, 1.2, te)); o.col = [0.82, 0.52, 0.34];
  },
  paths: [{ p: DX_LANE.map(q => [q[0], q[1]]).filter(q => q[1] < -84 || q[0] > 10), w: 7, kind: 'dirt', lay: true }, { p: [[60, -230], [44, -150], [36, -116], [32, -98], [26, -82], [30, -62], [28, -56]], w: 4.4, kind: 'dirt', lay: true }, { p: [[34, -100], [60, -92], [90, -96], [130, -108], [200, -120]], w: 4, kind: 'dirt', lay: true }],
  things: [
    ['dan_gate', 32, -70, -4, { h: DX - 0.4, sink: 0, size: 0.84, room: 3 }], ['bei_dagoba', 88, -90, 0, { size: 0.42 }],
    ['dan_house_a', 46, -88, -6, { size: 0.72 }], ['dan_house_a', 62, -86, -6, { size: 0.72 }], ['dan_house_b', 74, -86, -4, { size: 0.7 }], ['dan_house_b', 20, -88, 8, { size: 0.62 }], ['dan_house_b', 20, -103, 8, { size: 0.7 }], ['dan_house_a', 22, -118, 8, { size: 0.72 }], ['dan_house_a', 58, -106, -8, { size: 0.76 }], ['dan_house_a', 78, -106, -10, { size: 0.72 }], ['dan_house_b', 44, -108, -8, { size: 0.72 }], ['dan_house_a', 104, -96, -6, { size: 0.72 }], ['dan_house_b', 42, -122, 0, { size: 0.76 }],
    ['rock_pink_a', -4, -90, 20, { size: 0.2, room: 0 }], ['rock_pink_b', 4, -78, 70, { size: 0.24, room: 0 }], ['rock_pink_a', 62, -52, 0, { size: 0.24, room: 0 }],
  ],
  build({ set, up }) {
    const crest = [[-53, -62], [-48, -50], [-39, -30], [-26, -17]].map(([u, v], i, A) => { const a = A[max(0, i - 1)], b = A[min(3, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), x = (b[1] - a[1]) / l, y = (a[0] - b[0]) / l; let t = 0; for (let k = -14; k <= 14; k++) if (up(u + x * k, v + y * k) - 0.05 * abs(k) > up(u + x * t, v + y * t) - 0.05 * abs(t)) t = k; return [u + x * t, v + y * t]; }), walk = gwNodes(curve(crest, 3).map(q => [q[0], q[1], up(q[0], q[1]) + 0.9])), piece = (N, kind, step, top, lift) => { for (let i = 1; i < N.length; i++) { const a = N[i - 1], b = N[i], d = b[2] - a[2], k = min(top, abs(d)), t = Math.atan2(b[1] - a[1], b[0] - a[0]) / D + (d >= 0 ? 0 : 180), l = hypot(b[0] - a[0], b[1] - a[1]); set(kind(k), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, t, { h: min(a[2], b[2]) + lift, sink: 0, room: 0, size: [l / step, step === 8 && kind(4) === 'gwl_wall_4' ? 0.62 : 1, 1] }); } };
    piece(walk, k => 'dan_walk_' + (k < 1 ? 0 : k < 3 ? 2 : 4), 8, 5, 0.4); set('dan_lookout', ...crest[0], 20, { h: up(...crest[0]) + 0.6, sink: 0, room: 0, size: 0.9 }); set('dan_lookout', ...crest[3], 0, { h: up(...crest[3]) + 1, sink: 0, room: 0, size: 0.95 });
    const W = (p, T) => { const N = gwNodes(curve(p, 3).map(q => [q[0], q[1], up(q[0], q[1]) - 1.5])); piece(N, k => 'gwl_wall_' + k, 8, 5, 0); for (const i of T) if (N[i]) set('gwl_tower_b', N[i][0], N[i][1], 0, { h: N[i][2], sink: 0, room: 0, size: [0.58, 0.62, 0.58] }); };
    W([[12, -27], [25, -20], [39, -14], [52, -13], [66, -14], [80, -17], [94, -20], [107, -18], [120, -17], [134, -19], [147, -21], [160, -19], [173, -17], [190, -15]], [0, 4, 7, 11, 14, 18, 21]); W([[-168, -42], [-141, -20], [-126, 8], [-105, 34], [-80, 58]], [0, 4, 8, 12, 15]);
  },
  trees: [...spot(['tree_sakura'], [[14, -88], [12, -103], [10, -114], [50, -98], [68, -80], [106, -106], [52, -114]], 0.5, 0.66), ...spot(['tree_oak'], [[-24, -112], [38, -76], [44, -76], [46, -100], [60, -98], [96, -84], [50, -60], [86, -62], [112, -66], [114, -88], [34, -110], [96, -112]], 0.5, 0.75), ...treesAlong(['tree_poplar'], [[-30, -140], [-28, -200]], 9), ...treesAlong(['tree_poplar'], [[110, -112], [180, -120]], 10)],
  plant: [[2600, (u, v, h, rise, w) => { if (rise > 0.3 || h > DX + 2 || dxLane(u, v) < 6 || DX_FIELDS(u, v)) return null; return sow(w, dxFlat(u, v) < 0 ? 0.05 : 0.06, [[0.7, 'tree_shrub'], [0.3, 'tree_tuft']], 0.8); }]],
  fly: [
    { name: 'Through the red rock gate', kind: 'through', room: 8, sea: true, way: [[19, -280, 80.4], [27.1, -198.3, 53.1], [34.3, -134.2, 34.5], [31.6, -111.8, 24.8], [34.4, -65.2, 22.1], [38.3, -45.6, 42], [43.7, -29.3, 41.6], [47.7, -13.4, 56.4], [51.5, 25.2, 58.8], [46, 104.3, 94.4]] },
    { name: 'Down the striped gorge', kind: 'gorge', room: 8, sea: true, way: [[90.2, 179.1, 91.7], [52.2, 89.2, 85.1], [16.5, 19, 46.9], [0, -24.9, 39.1], [-7.8, -63.9, 31.9], [-20.9, -93.7, 36.3], [-67, -154.6, 37.7], [-133.6, -235.4, 60.4]] },
  ],
};

// ==================== The oasis in the Gobi: the crescent lake between great dunes, rocks carved by the wind, the cliff with the caves and the nine storeys ====================
const GO = 14, GO_CRESTS = [   // the dunes' crests [u, v, metres over the plain]; the lee side, steep and dark, lies to their right
  [[[14, 74, 14], [8, 44, 27], [10, 18, 36], [16, -10, 33], [4, -38, 27], [-4, -62, 22], [2, -86, 17], [-22, -108, 11], [-66, -130, 7], [-110, -168, 5]], 0.36, 0.64], [[[-164, -110, 12], [-152, -66, 26], [-138, -24, 44], [-112, -2, 38], [-78, 20, 27], [-40, 36, 20]], 0.42, 0.62],
  [[[-214, 128, 30], [-150, 92, 52], [-112, 86, 46], [-90, 64, 36], [-92, 40, 24]], 0.40, 0.62], [[[-200, 20, 26], [-176, 40, 34], [-150, 50, 26]], 0.4, 0.6]];
const goC = GO_CRESTS.map(([p, a, b]) => { const C = curve(p, 6); return { C, f: lineAt(C.map(q => [q[0], q[1]])), a, b }; });
const GO_LAKE = [[-82, -74], [-66, -80], [-48, -74], [-32, -56], [-23, -34], [-24, -10], [-38, 4], [-56, 4], [-60, -6], [-48, -18], [-46, -34], [-56, -48], [-72, -58]], goLake = ringAt(GO_LAKE), GO_STREAM = bandOf([[250, 110], [214, 70], [186, 34], [178, -8], [196, -50], [236, -90]], 15), goStream = lineAt(GO_STREAM.line);
const GO_WALL = [[-70, 190], [-30, 178], [14, 160], [60, 148], [92, 134], [134, 136], [178, 134], [224, 146]], goWall = lineAt(GO_WALL), goPlain = ringAt([[14, -240], [10, -120], [14, -90], [16, -56], [30, -20], [36, 30], [10, 74], [-30, 120], [-60, 176], [240, 140], [240, -240]]);
const GO_ROCKS = [['a', -2, -106, 42, 0.95], ['a', 27, -112, 82, 0.95], ['a', 56, -118, 112, 0.9], ['a', 90, -104, 134, 0.95], ['a', 122, -74, 146, 0.95], ['b', 20, -78, 60, 0.7], ['b', 28, -50, 30, 0.8], ['c', 40, -60, 80, 0.62], ['b', 44, -30, 70, 0.45], ['b', 58, -18, 110, 0.45], ['b', 78, -14, 130, 0.42], ['b', 88, -12, 150, 0.42], ['b', 104, -44, 130, 0.62], ['b', 112, -28, 140, 0.5], ['b', 134, -36, 150, 0.5]];
const GO_FIELDS = fieldsOf([['vines', [54, 62, 34, 20, -6], [0.42, 0.56, 0.24]], ['vines', [98, 54, 44, 24, -6], [0.40, 0.54, 0.22]], ['vines', [18, 86, 30, 16, 14], [0.42, 0.56, 0.24]], ['vines', [140, 74, 28, 18, 0], [0.42, 0.56, 0.24]]]), GO_ROAD = curve([[70, -260], [44, -180], [42, -128], [44, -92], [50, -44], [66, 0], [76, 36], [80, 74], [88, 104]], 6), GO_ROAD2 = curve([[80, 84], [50, 104], [10, 122], [-40, 142]], 6);
const GOBI = {
  id: 'gobi', pic: 'as-nat-gobi', name: 'the oasis in the Gobi', at: [40.1, 94.7], bearing: 200, rim: [[0, 0, 200], [-90, 40, 160], [100, 40, 165]], fade: 45, wob: 8, drain: true, noLake: true, instead: 300, wild: 0, kind: 0.35, water: 'teal', thin: [0.3, 340],
  top(u, v, h) {
    const n = cloudy(u, v, 34, 3); let q = GO + 1.2 * n + 4 * smooth(20, 90, v) * smooth(200, 60, abs(u - 60));
    for (const { C, f, a, b } of goC) { const d = max(0, f(u, v)); if (d > 130) continue; const A = C[f.i], B = C[f.i + 1], y = A[2] + (B[2] - A[2]) * f.k, r = (B[0] - A[0]) * (v - A[1]) - (B[1] - A[1]) * (u - A[0]) < 0; q = max(q, GO + y - (r ? d * b : d * a * (1 - min(0.42, d / 260)))); }
    q = max(q, GO + dome(u, v, -90, 160, 100, 40) , GO + dome(u, v, -196, -60, 60, 24)); const w = goWall(u, v), A = GO_WALL[goWall.i], B = GO_WALL[goWall.i + 1], back = (B[0] - A[0]) * (v - A[1]) - (B[1] - A[1]) * (u - A[0]) > 0, W = back ? w : -w;
    if (W > -20 && u > -90) q = mix(q, GO + 22 + 13 * smooth(10, 50, W) * (0.6 + 0.8 * cloudy(u, v, 30, 8)), smooth(1, 6, W)); const e = goPlain(u, v); if (e < 0 && W < 0) q = min(q, GO + 3 + 0.9 * n + 0.66 * max(0, 34 + e));
    q = mix(GO + 1, q, smooth(-3, 14, quad(u, v, [-90, -36, 46, 34, 12]))); const L = goLake(u, v); if (L < 26) q = min(q, lakeside(max(0, L), GO - 0.4, max(q, GO), 5, 12) + (L > 16 ? 300 : 0)); q = mix(GO + 0.6, q, smooth(12, 28, hypot(u - 72, v + 58))); const S = max(0, goStream(u, v) - 7.5); return min(q, S < 26 ? mix(GO - 7.4, max(q, GO), smooth(3, 22, S)) : q);
  },
  look(u, v, o) {
    o.rock = 0; o.farm = 0; o.wood = 0; o.biome = 'desert'; o.c = 1; o.wild = 0; const L = goLake(u, v), S = goStream(u, v) - 7.5; if (L < 9) { o.water = 'nordic'; o.w = 1; } if (L < 7) { o.col = [0.46, 0.62, 0.28]; o.biome = 'meadow'; return; } if (S < 22 && u > 186) { o.col = [0.52, 0.64, 0.32]; return; }
    const f = GO_FIELDS(u, v); if (f && fieldsOf.edge > 0.2) { paint(o, f[0], smooth(-0.5, 4.5, fieldsOf.edge)); land(o, f[2]); return; } if (v > 46 && v < 100 && goPlain(u, v) < -6 && u < 170) { o.col = [0.68, 0.66, 0.40]; return; } if (goPlain(u, v) < -2 && v < 46 && u < 150) { o.col = [0.86, 0.72, 0.50]; return; } paint(o, 'golddune'); o.col = [0.90, 0.72, 0.42];
  },
  lakes: [{ n: 'the Crescent Lake', ring: GO_LAKE, level: GO - 0.4 }, { n: 'the river in the Gobi', ring: GO_STREAM.ring, level: GO - 7.6 }],
  paths: [{ p: GO_ROAD.map(q => [q[0], q[1]]), w: 5, kind: 'dirt', lay: true }, { p: GO_ROAD2.map(q => [q[0], q[1]]), w: 4, kind: 'dirt', lay: true }, { p: [[-230, -120], [-180, -104], [-130, -82], [-106, -60], [-100, -52]], w: 4, kind: 'dirt', lay: true }],
  paving: [{ line: [[-6, 78], [40, 74], [80, 70], [120, 70], [160, 66]], from: -1.6, to: 1.6, color: [0.36, 0.62, 0.66], h: GO + 4.3 }],
  things: [
    ['gob_pavilion', -88, -36, 12, { size: 0.92, sink: 0.2, room: 2 }], ['gob_arch', 72, -58, -14, { size: [0.8, 1.06, 0.8], sink: 0.4, room: 3 }], ['gob_ninestorey', 92, 124, 0, { size: 1, sink: 0.4, room: 2 }], ['gob_beacon', 146, 40, 10, { size: 1 }],
    ...GO_ROCKS.map(([k, u, v, t, s]) => ['gob_yard_' + k, u, v, t, { size: s, sink: 0.8, room: 1 }]),
    ...[[-52, 186, -14, 'b'], [-8, 170, -20, 'a'], [38, 154, -15, 'b'], [70, 143, -14, 'a'], [116, 135, 0, 'a'], [158, 135, 0, 'b'], [200, 140, 12, 'a']].map(([u, v, t, k]) => ['gob_cliff_' + k, u, v, t, { h: GO + 2.4, sink: 0, room: 1 }]),
    ['farm_cn', 120, 92, 0, { size: 0.8 }], ['farm_cn', 30, 102, 10, { size: 0.8 }],
  ],
  trees: [...spot(['tree_willow'], [[-76, -52], [-94, -62], [-110, -58], [-62, 10], [-70, 2], [-58, -30], [-52, -12]], 0.6, 0.85), ...spot(['tree_poplar'], [[-66, -4], [-72, 6], [-112, -40], [30, 78], [34, 78], [38, 77], [84, 74], [90, 74], [94, 74], [130, 80], [136, 80], [60, 78], [66, 78]], 0.7, 1), ...spot(['tree_oak'], [[70, 72], [112, 76], [118, 74], [124, 76], [150, 80], [74, 48], [122, 44], [206, 60], [212, 40], [204, 16], [214, 4]], 0.6, 0.8), ...along([...GO_LAKE, GO_LAKE[0]], 4.2).map(([u, v], i) => ['tree_reeds', u + (i % 3 - 1), v + (i % 2), 0.8 + 0.1 * (i % 3), i * 77])],
  plant: [[1500, (u, v, h, rise, w) => { if (rise > 0.35 || goLake(u, v) < 8 || GO_FIELDS(u, v)) return null; return sow(w, goPlain(u, v) < 0 ? 0.05 : 0.014, [[0.6, 'tree_shrub'], [0.4, 'tree_tuft']], 0.7); }]],
  fly: [
    { name: 'Along the ridge of the great dune and round the crescent lake', kind: 'along', room: 12, sea: true, way: [[120, 230, 96], [64.4, 139.6, 82.6], [20.4, 69.6, 66.6], [10.6, 7.6, 73.5], [0.4, -46.4, 62.6], [-32.3, -91.6, 41.2], [-92.1, -108.4, 44.5], [-145.6, -90.4, 64.6], [-230, -60, 84]] },
    { name: 'Through the window in the rock', kind: 'through', room: 8, sea: true, way: [[40, -280, 70], [50, -180, 58], [60, -113, 39], [72, -58, 23.9], [81, -18, 33.5], [95, 30, 46], [110, 90, 66], [120, 180, 90]] },
  ],
};

export default [BEIJING, SHANGHAI, HONGKONG, WATERTOWN, TIANMEN, RICETERRACES, GUILIN, ZHANGJIAJIE, BAMBOO, GREATWALL, DANXIA, GOBI];
