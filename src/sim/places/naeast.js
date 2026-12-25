// The north-east of North America: New York, Boston, Washington, Chicago, Toronto, Québec, a town in Vermont, a covered bridge, an apple orchard, Peggy's Cove, Niagara Falls.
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
const BRICK = ['#ffffff', '#ffeedd', '#efe2d6', '#ffffff', '#ffdcc4'];
const AUTUMN = [[0.56, 'tree_maple'], [0.30, 'tree_oak'], [0.07, 'tree_birch'], [0.07, 'tree_pine']], GREENER = [[0.24, 'tree_maple'], [0.58, 'tree_oak'], [0.08, 'tree_birch'], [0.10, 'tree_pine']];
const sow = (w, share, list = AUTUMN, size = 1) => { if (w >= share) return null; const k = pick(w / share, list); return k && [k, size]; };   // a wood, `share` of the tries take
const green = (o, col = [0.47, 0.64, 0.28]) => { o.rock = 0; o.farm = 0; o.wood = 0.15; o.biome = 'forest'; o.col = col; o.c = 0.9; o.wild = 0; };
const paint = (o, style, s = 1) => { o.style = style; o.s = s; }, land = (o, col, c = 0.95) => { o.col = col; o.c = c; o.wood = 0; };
const STONE = [0.76, 0.73, 0.67];   // the ground of a town between its houses
const hills = (L, seed) => (u, v) => { let q = 0; for (const [a, b, r, H, k = 1] of L) { const x = u - a, y = (v - b) * k, e = hypot(x, y) / r; if (e < 1) q = max(q, H * (1 - e * e) ** 1.4 * (1 + 0.16 * noise(u / 22, v / 22, seed))) + 0.18 * min(q, H * (1 - e * e) ** 1.4); } return q; };   // round wooded hills [u, v, radius, height, squeeze]

// ==================== New York: Manhattan between two waters, Brooklyn's wooded bank, New Jersey ====================
const NYC_M = [[-92, -58], [-84, -68], [-50, -76], [-14, -85], [10, -82], [28, -70], [37, -50], [44, -30], [50, 0], [56, 36], [60, 72], [66, 102], [88, 128], [124, 140], [176, 139], [280, 134], [280, 420], [-36, 420], [-40, 180], [-48, 158], [-60, 136], [-74, 114], [-84, 86], [-92, 40], [-96, -10]], NYC_B = [[98, -130], [92, -100], [98, -70], [108, -36], [114, 0], [109, 44], [111, 78], [126, 100], [152, 110], [190, 102], [214, 78], [224, 36], [218, -40], [202, -100], [170, -146], [130, -152]], NYC_J = [[-420, -240], [-250, -160], [-200, -106], [-154, -58], [-140, -10], [-134, 50], [-126, 90], [-108, 128], [-84, 154], [-68, 180], [-66, 420], [-420, 420]];
const nycM = ringAt(NYC_M), nycB = ringAt(NYC_B), nycJ = ringAt(NYC_J), NYC_BR = [80, -24, 0], NYC_UP = 5, nycEnd = at(NYC_BR, 63), nycRoad = shelf([[...nycEnd, 16.2], [156, -17, 15], [172, 2, 12], [180, 30, 8], [176, 64, 5]]), NYC_LIB = [-46, -101, 13.5];
const nycHills = hills([[-250, 60, 130, 15], [-205, 130, 90, 16], [-190, 0, 60, 7], [30, 205, 90, 16], [-20, 175, 50, 7], [180, 50, 56, 6]], 3);
function nycLand(u, v, h) {
  const m = -nycM(u, v), b = -nycB(u, v), j = -nycJ(u, v), back = smooth(128, 176, v);
  let q = quay(m, 3.1 + 0.9 * smooth(8, 50, m) + 3 * smooth(118, 160, v) * smooth(4, 40, m));
  if (b > -40) q = max(q, coast(b, 4 + nycHills(u, v) + 1.2 * noise(u / 24, v / 24, 5), 9, 14)), b > 0 && (q = nycRoad(u, v, max(q, min(4 + b * 0.5, 16 * smooth(46, 16, hypot(u - 143, v + 24)))), 5, 9));
  if (j > -40) q = max(q, mix(quay(j, 2.4), 3 + nycHills(u, v) * smooth(-170, -110, v), smooth(6, 40, j)));
  const l = NYC_LIB[2] - hypot(u - NYC_LIB[0], v - NYC_LIB[1]); if (l > -20) q = max(q, coast(l, 0.9, 1.5, 2, 5));
  return m > 0 ? mix(q, max(q, h + 2 + nycHills(u, v)), back) : q;
}
const NYC_Q = [[-74, 114], [-84, 86], [-92, 40], [-96, -10], [-92, -58], [-84, -68], [-50, -76], [-14, -85], [10, -82], [28, -70], [37, -50], [44, -30], [50, 0], [56, 36], [60, 72], [66, 102]], NYC_JQ = [[-200, -106], [-154, -58], [-140, -10], [-134, 50], [-126, 90], [-108, 128]], nycHigh = at(NYC_BR, -63), nycPark = (u, v) => quad(u, v, [-14, 46, 34, 70]);
const NEWYORK = {
  id: 'newyork', pic: 'na-3-new-york', name: 'New York', at: [40.803, -73.547], bearing: 20, rim: [[0, -20, 206], [136, 36, 134], [50, -150, 140], [-80, -110, 130]], fade: 38, wob: 6,
  top: nycLand, drain: true,
  look(u, v, o) { green(o); const m = -nycM(u, v); if (m > 0 && v < 114) { if (nycPark(u, v) < 0) paint(o, 'lawn'); else paint(o, 'town'); } else if (m > 0 || -nycB(u, v) > 12 || -nycJ(u, v) > 9) paint(o, 'leaves', 0.75); },
  lakes: [{ n: 'a pond in the park', level: 3.1, ring: [[-24, 50], [-20, 58], [-10, 61], [-2, 56], [-2, 47], [-10, 42], [-20, 43]] }],
  city: {
    at: [-14, 20], size: 2, style: 'nyc', square: null, door: [6, 142], roads: (u, v) => v > 118,
    streets: [
      ...lines('major', [[-58, 114], [-74, 84], [-82, 40], [-86, -10], [-82, -57], [-48, -66], [-14, -75], [6, -72], [20, -62], [28, -48], [35, -28], [41, 0], [47, 36], [51, 72], [56, 112]], [[-62, -27], [-62, 8], [-60, 44], [-54, 84], [-47, 111]], [[-34, -73], [-34, 111]], [[-34, 8], [-34, 11]], [[-88, -24], [40, -24]], [[-88, 8], [45, 8]], [[-66, 108], [59, 108]]),
      ...lines('minor', [[22, 5], [22, 111]], [[-85, 44], [-31, 44]], [[3, 44], [51, 44]], [[-77, 84], [56, 84]]), door([[6, -75], [6, 142]]),
    ],
    voids: [[-62, -48, 19, 32], [-47, -8, 22, 22], [-21, -10, 17, 17], [16.5, -8, 14, 26], [-14, 46, 36, 72], [2, -49, 74, 46], [31, -8, 20, 30], [30, 58, 56, 100], [-9, 96, 52, 22]],
    keep: (u, v) => -nycM(u, v) > 7.5 && v < 150, zone: (u, v) => (v > 112 ? 'brown' : v < -24 ? (u > -34 ? 'brown' : 'mix') : v < 8 ? 'tower' : u > 5 ? 'brown' : (u + v) % 40 > 18 ? 'tower' : 'mix'),
  },
  paths: [{ p: [at(NYC_BR, 62), [156, -17], [171, 0], [180, 27], [177, 56], [172, 70]], w: 7, kind: 'road', lay: true }, { ...turnLoop(172, 70, 110, 8), lay: true }],
  build({ set, r }) {
    const B = [['nyc_brown_a', 9, 11.5], ['nyc_brown_b', 8, 11.5], ['nyc_brown_c', 10, 11.5]], o = { r, gap: 0.05, tints: BRICK };
    row(set, [[-30, -64.5], [-14, -69], [3.5, -66], [15, -57.5], [22, -46], [26.6, -36]], [B[0], ['sp_low_b', 10.6, 9], B[1], ['flats_a', 12.6, 10], B[2]], { ...o, sizes: [0.86, 1.02], tints: ['#ffffff', '#ffeedd', '#f2d6b8', '#ffffff', '#e9bfa2'] }); row(set, [[17, -32.4], [-28, -32.4]], B, o); row(set, [[34.4, -16], [38, 3]], B, o);
    row(set, [[18, 13], [18, 40]], B, o); row(set, [[37.6, 13], [42, 40]], B, o); row(set, [[18, 49], [18, 80]], B, o); row(set, [[43.4, 49], [47.4, 80]], B, o); row(set, [[-29, 89], [17, 89]], B, o); row(set, [[27, 89], [47, 89]], B, o);
  },
  paving: [{ line: NYC_Q, from: 0.6, to: 5.6, color: '#d6cdbd', free: false }, { line: NYC_Q, wall: [-5, 3.5], at: -1.9, wide: 2.6, color: '#a59c8e', cap: '#cfc6b6' }, { line: NYC_Q, rail: 1, at: 0.5, gap: 2.4, color: '#5c6468' }, { line: NYC_JQ, wall: [-5, 2.8], at: -1.9, wide: 2.6, color: '#a59c8e', cap: '#cfc6b6' }, { line: NYC_JQ, from: 0.6, to: 4.6, color: '#cfc6b6' },
    ...[[[-34, 14], [-26, 26], [-27, 44], [-28, 62], [-18, 70], [2, 80]], [[2, 14], [-6, 26], [-14, 36], [-27, 40]], [[2, 34], [2, 62], [-12, 68]]].map(line => ({ line, from: -1.1, to: 1.1, color: '#dccaa2' }))],
  things: [
    ['nyc_one', -62, -46, 0, { sink: 0.1 }], ['nyc_empire', -47, -7, 0, { size: [0.98, 1, 0.98] }], ['nyc_chrysler', -21, -10, 0], ['nyc_flatiron', 16.5, -6, 0, { size: 0.84 }], ['nyc_tower_a', -19, -50.4, 0, { size: 0.86, tint: '#f6dcc0' }], ['nyc_tower_b', -4.5, -49.6, 0, { size: 0.84, tint: '#efe2cc' }], ['nyc_liberty', NYC_LIB[0], NYC_LIB[1], -6, { h: 0.9, sink: 0, size: 0.96 }],
    ['nyc_brooklyn', NYC_BR[0], NYC_BR[1], NYC_BR[2], { size: [0.6, 0.86, 0.82], h: SEA + NYC_UP, sink: 0 }], ['nyc_ramp', ...at([...nycHigh, 0], -22.7), 0, { size: [0.7, 0.94, 0.9], h: 2.2, sink: 0, room: 0 }],
    ...outward('pier', [[4, -83, 0.12, -1, [1, 1, 0.42], 8.5], [18, -77, 0.5, -0.8, [1, 1, 0.4], 8], [30, -66, 0.8, -0.5, [1, 1, 0.42], 8.5], [36.5, -52, 0.9, -0.4, [1, 1, 0.38], 7.5], [-12, -84.6, 0.05, -1, [0.9, 1, 0.36], 7], [24.4, -72.2, 0.62, -0.62, [0.9, 1, 0.36], 7.2], [33.4, -59, 0.82, -0.46, [0.9, 1, 0.36], 7.2], [-94, -34, -1, 0.08, [0.9, 1, 0.4], 8]], { h: 'water', sink: 0, room: 0 }),
    ['ferry', -104, -122, 30, { h: 'water' }], ['yacht', 22, -124, 200, { h: 'water' }], ['yacht', 92, 74, 80, { h: 'water', size: 0.8 }], ['boat_fish_a', 44, -78, 40, { h: 'water' }],
    ...[[158, 82, 'a'], [167, 84, 'c'], [176, 84, 'b']].map(([u, v, k], i) => ['nyc_brown_' + k, u, v, [-12, 0, 0, 12][i], { size: 0.92 }]), ['nyc_warehouse', 150, 62, 90, { size: 0.8 }],
  ],
  trees: [...treesAlong(['tree_oak'], [[-81, -62.5], [-49, -71], [-20, -78]], 6.4, 0.46, 0.6), ...treesAlong(['tree_oak', 'tree_oak', 'tree_maple'], [[46, -8], [51.5, 36], [55.6, 72], [61, 100]], 9, 0.45, 0.6), ...treesAlong(['tree_oak'], [[-90, -44], [-91, -10], [-87.4, 38], [-80, 82]], 9, 0.45, 0.6), ['tree_shrub', -56, -98, 1.2], ['tree_shrub', -37, -96, 1.0]],
  plant: [[4600, (u, v, h, rise, w) => { const m = -nycM(u, v); if (m > 0) return v > 122 && Math.abs(u - 6) > 7 ? sow(w, 0.6, AUTUMN, 1.1) : nycPark(u, v) < 2 && hypot(u + 12, v - 34) > 10 && hypot(u + 13, v - 51) > 14 ? sow(w, 0.6, AUTUMN, 0.8) : null; if (-nycB(u, v) > 11) return v > 50 && v < 92 && u > 140 && u < 196 ? sow(w, 0.12) : sow(w, 0.66, AUTUMN, 1.2); return -nycJ(u, v) > 8 ? sow(w, 0.62, AUTUMN, 1.15) : null; }]],
  fly: [
    { name: 'Under the bridge to Brooklyn', kind: 'under', room: 8, way: [[50, -190, 22], [62, -130, 13], [73, -76, 8.6], [80, -24, 8.3], [83, 24, 8.6], [84, 66, 12], [92, 108, 21], [112, 146, 34]] },
    { name: 'Past the lady with the torch', kind: 'round', room: 10, way: [[40, -170, 34], [-10, -146, 24], [-60, -128, 17], [-98, -92, 14], [-116, -46, 13], [-117, 6, 13], [-112, 56, 14], [-100, 98, 22], [-78, 140, 40]] },
  ],
  rivers: [{ n: 'the Hudson River', p: [[-55, 169, 10, 2.7], [-60, 156, 11, 2.0], [-76, 140, 14, 0.2], [-92, 118, 22, -1.3], [-102, 94, 28, -1.6]] }],
};

// ==================== Boston: a harbour with an old frigate, a cable bridge with two leaning towers, brick rows, the golden dome over a common ====================
const BOS_C = [[-240, 8], [-210, -4], [-180, -10], [-154, -8], [-140, 6], [-130, 34], [-124, 70], [-122, 102], [-112, 128], [-92, 138], [-72, 126], [-60, 100], [-52, 74], [-48, 48], [-54, 20], [-66, 2], [-62, -16], [-44, -30], [-22, -42], [2, -50], [28, -58], [60, -62], [86, -55], [100, -42], [114, -44], [134, -54], [162, -60], [200, -60], [320, -56], [320, 320], [-320, 320], [-320, 20]], bosC = ringAt(BOS_C), BOS_BR = [-95, 42, 18], BOS_ISL = [[-72, -100, 15, 1.7], [-58, -106, 12, 1.4], [82, -99, 11, 1.5], [92, -95, 9, 1.3], [-128, -70, 17, 1.8], [32, -103, 8, 2.6], [38, -101, 6, 1.9]];
const bosHill = (u, v) => 10.5 * smooth(49, 15, hypot(u - 62, (v - 62) * 1.1));
function bosLand(u, v, h) {
  const s = -bosC(u, v), town = smooth(-90, -70, u) * smooth(108, 98, u), left = u < -90 ? 1 : 0, flat = 3 + bosHill(u, v) + 0.6 * smooth(30, 90, s);
  let q = mix(coast(s, flat, 9, 9), quay(s, flat), max(town, left * 0.8)); if (s < 12) for (const [a, b, r, H] of BOS_ISL) { const d = r + 2.6 * noise(u / 9, v / 9, 9) - hypot(u - a, v - b); if (d > -22) q = max(q, a > 20 && a < 40 ? coast(d + 2, H, 2.6, 5, 4) : coast(d, H, 5, 7)); }
  return mix(q, max(q, h + 1.5), smooth(120, 180, v) * (s > 0 ? 1 : 0));
}
const BOS_Q = [[-92, 138], [-72, 126], [-60, 100], [-52, 74], [-48, 48], [-54, 20], [-66, 2], [-62, -16], [-44, -30], [-22, -42], [2, -50], [28, -58], [60, -62], [86, -55], [100, -42]], bosEnd = at(BOS_BR, 57), bosFoot = [...at([...bosEnd, 18], 22.6), 198], bosFoot2 = [...at([...at(BOS_BR, -57), 18], -22.6), 18], bosRock = (u, v) => hypot(u - 34, v + 102) < 15, bosCommon = ringAt(curve([[16, -46], [30, -53], [60, -56], [84, -49], [95, -38], [98, -26], [86, -19], [56, -19], [20, -18], [14, -30]], 4, true));
const BOSTON = {
  id: 'boston', pic: 'na-boston', name: 'Boston', at: [42.018, -71.167], bearing: 280, rim: [[12, 0, 175], [-78, 5, 138]], fade: 34, wob: 7, top: bosLand,
  look(u, v, o) { green(o); const s = -bosC(u, v), hill = hypot(u - 62, v - 62); if (bosRock(u, v)) return paint(o, 'slabs', 0.75); if (s < 0) return; if (bosCommon(u, v) < 0) paint(o, 'lawn'); else if (u > -60 && u < 16 && v < 100 || u > 104 && v > -12 && v < 114 || v < -4 && u > -66 && u < 100 && s < 12 || u < -124 && u > -178 && v < 104 && s > 4) paint(o, 'town'); else if (s > 10 && hill > 24) paint(o, 'leaves', 0.7); },
  lakes: [{ n: 'the pond in the common', level: 2.0, ring: [[48, -40], [56, -34], [68, -32], [78, -35], [82, -42], [74, -47], [62, -48], [52, -47]] }],
  city: {
    at: [30, 30], size: 2, style: 'bos', square: null, door: [138, 110], roads: (u, v) => v > 108 && u > 120 && u < 168,
    streets: [
      ...lines('major', [[-52, 114], [-46, 96], [-38, 76], [-36, 61], [-37, 48], [-43, 20], [-54, 1], [-51, -11], [-37, -20], [-17, -31], [6, -39.5], [16, -41]].slice(1), [[11, -44], [12, -20], [14, 10], [14, 40], [11, 72], [2, 106]], [[9, -14], [40, -14.5], [60, -14], [80, -12], [104, -10], [132, -8], [176, -4]], [[103, -14], [110, 20], [114, 54], [113, 92], [110, 114]]),
      ...lines('minor', [[-55, 5.6], [-8, -8], [15, -12.8]], [[-49, 22.6], [-4, 12.5], [17, 8]], [[-45, 39.7], [17, 27.5]], [[-41, 57], [17, 46.5]], [[-41, 75], [15, 66.3]], [[-49, 96], [9, 87.5]], [[-3, 100], [30, 113], [62, 116], [96, 112], [138, 110], [174, 106]], [[136, -11], [138, 20], [140, 54], [140, 92], [138, 113]], [[170, -7], [171, 20], [171, 54], [171, 109]], [[107, 20], [174, 20]], [[110, 82], [174, 82]]), ...lines('minor', [[111, 51], [174, 50]]),
    ],
    voids: [[34, 127, 60, 18], [80, 130, 16, 16], [62, 60, 36, 30], [60, 0, 94, 30], [96, 98, 20, 10], [155, 67, 17, 17], [154, 34, 10, 10], [-19, 38, 80, 164], [56, -36, 86, 38], [62, 62, 84, 84], [126, 96, 14, 13], [126, 66, 14, 13], [156, 96, 17, 12], [126, 36, 14, 13]],
    keep: (u, v) => -bosC(u, v) > 8 && hypot(u - 62, (v - 62) * 1.1) > 47 && (u > 0 || v > -44) && (u < 105 || v > -13), zone: (u, v) => (u < 100 ? 'row' : v < 22 ? 'mix' : 'tower'),
  },
  paths: [{ p: [at(BOS_BR, -102), [-201, 20], [-197, 48], [-178, 82], [-150, 112], [-126, 148], [-114, 174]], w: 7, kind: 'road' }],
  build({ set, r }) {
    const B = [['bos_row_a', 7.05, 10.5], ['bos_row_b', 7.05, 10.5], ['bos_row_c', 7, 10.6]], o = { r, gap: 0, sizes: [0.99, 1.03], tints: BRICK };
    for (const P of [[[-33, -15.5], [-14.5, -25.6], [5.5, -33.4]], [[-44, 7.2], [-8, -3.4], [8, -7]], [[-38.5, 24.9], [-4, 17.3], [9.5, 14.2]], [[-34, 42.2], [9.5, 33.6]], [[-11, 56], [8.6, 52.5]], [[-32, 78.2], [-15, 75.6]], [[-41, 99.5], [0, 93.4]], [[18, -9.2], [51, -9.4]], [[71, -8.4], [97, -6]], [[-141, 38], [-133.6, 70], [-131, 98]]]) row(set, P, B, o);
  },
  paving: [{ line: BOS_Q, from: 0.6, to: 6, color: '#cdc3b2', free: false }, { line: BOS_Q, wall: [-5, 3.2], at: -1.9, wide: 2.6, color: '#8f8778', cap: '#c9bfae' }, { line: BOS_Q, rail: 1, at: 0.5, gap: 2.4, color: '#4c5458' },
    ...[[[14, -26], [30, -28], [44, -34], [48, -45], [60, -52], [78, -50], [88, -42]], [[30, -28], [44, -22], [66, -27], [84, -31], [88, -42]], [[60, -19], [66, -27]], [[44, -34], [30, -48]]].map(line => ({ line, from: -1.1, to: 1.1, color: '#dccaa2' }))],
  things: [
    ['bos_statehouse', 62, 60, 0, { size: 1.12 }], ['bos_meeting', 61, 3, 0, { size: 0.94 }], ['bos_glass', 96, 98, 20, { size: [1.15, 1.3, 1.15] }], ['bos_square', 155, 67, 0, { size: [1.1, 1.3, 1.1] }], ['city_eu_clock', 154, 34, 0, { size: [1.3, 1.6, 1.3], tint: '#dcc8a4' }],
    ['chi_tower_d', 126, 96, 0, { tint: '#dfe6ea' }], ['nyc_tower_c', 126, 66, 0], ['nyc_tower_e', 156, 96, 0, { size: 0.95 }], ['nyc_tower_b', 126, 36, 0, { size: 0.9, tint: '#ecd6bc' }], ['nyc_tower_d', 36, 127, 0, { size: 1.05 }], ['nyc_tower_c', 58, 129, 0, { size: 0.95 }], ['nyc_tower_b', 14, 126, 0, { size: 0.9, tint: '#e8d8c0' }], ['nyc_tower_a', 80, 130, 0, { tint: '#e0b8a0' }],
    ['bos_zakim', BOS_BR[0], BOS_BR[1], BOS_BR[2], { size: [0.68, 1, 1], h: SEA + 4.5, sink: 0 }], ['nyc_ramp', ...bosFoot, { size: [0.7, 0.875, 1], h: 2.8, sink: 0, room: 0 }], ['nyc_ramp', ...bosFoot2, { size: [0.7, 0.875, 1], h: 2.8, sink: 0, room: 0 }],
    ...[[-76, 13, 172], [-84, -9, 186], [-67, -41, 232], [-42, -58, 246]].map(([u, v, t]) => ['bos_wharf', u, v, t, { size: [0.82, 0.92, 0.92], h: 'water', sink: 0, room: 0 }]),
    ['ship_old', -4, -72, 24, { h: 'water', sink: 0, size: 1.05 }], ['pier', -14, -57, -30, { size: [1.6, 1, 0.55], h: 'water', sink: 0, room: 0 }], ...outward('pier', [[29, -58.4, 0.2, -1, [1, 1, 0.4], 8], [87, -53.6, 0.5, -0.8, [0.9, 1, 0.36], 7], [97, -46, 0.7, -0.6, [0.9, 1, 0.34], 6.6]], { h: 'water', sink: 0, room: 0 }),
    ['bos_light', 31, -103.5, 0, { size: 1.12 }], ['peg_house_b', 38.4, -101, -20, { size: 0.62, tint: '#ffffff' }], ['ferry', 23, -76, 74, { h: 'water', size: 0.66 }], ['ferry', -147, -35, 160, { h: 'water', size: 0.9 }], ['yacht', -164, -62, 60, { h: 'water' }], ['ship_schooner', -98, -52, 200, { h: 'water' }], ['yacht', 4, -118, 20, { h: 'water', size: 0.8 }], ['boat_fish_a', -26, -70, 60, { h: 'water', size: 0.9 }], ['boat_fish_c', -60, -62, 30, { h: 'water' }],
    ['nyc_tower_b', -166, 45, 0, { size: 0.86, tint: '#e6ddd0' }], ['flats_d', -167, 64, 0, { tint: '#e2ab92' }], ['flats_a', -158, 82, 0, { tint: '#e8d4b8' }], ['nyc_warehouse', -169, 2, 0, { size: 0.7 }],
    ...[[24, -107], [40, -106], [27, -97], [38, -96], [44, -101], [20, -101], [30, -114], [38, -113], [22, -109], [46, -107]].map(([u, v], i) => ['rock_granite_b', u, v, i * 70, { size: 0.55 + 0.1 * (i % 3), h: SEA - 0.4, sink: 0, room: 0 }]),
  ],
  trees: [...treesAlong(['tree_maple', 'tree_maple', 'tree_oak', 'tree_birch', 'tree_maple'], [[18, -47], [32, -54], [60, -57.5], [82, -51], [93, -40], [96, -28]], 7, 0.62, 0.85), ...treesAlong(['tree_maple', 'tree_oak', 'tree_maple', 'tree_oak'], [[18, -19], [54, -19], [86, -18]], 8, 0.55, 0.8), ...spot(['tree_oak', 'tree_birch', 'tree_maple'], [[46, -28], [38, -40], [70, -29], [90, -34], [26, -36], [80, -29]], 0.6, 0.8),
    ...spot(['tree_pine', 'tree_maple', 'tree_oak'], [[-76, -96], [-68, -92], [-62, -98], [-78, -104], [-56, -104], [-130, -66], [-122, -72], [-136, -74], [82, -96], [87, -100], [84, -92]], 0.55, 0.85)],
  plant: [[4400, (u, v, h, rise, w) => { const s = -bosC(u, v); if (s < 8 || bosCommon(u, v) < 3 || v < 4 && u < 100) return null; if (u < -90) return u > -182 && v < 104 ? null : sow(w, 0.3); const e = hypot(u - 62, v - 60); if (e < 23 && v > 40) return null; if (v < 116 && (u < 18 || u > 104 && v > -12)) return null; if (h < 2.4) return null; if (v < 50 && u < 104) return Math.abs(u - 62 * (v + 180) / 232) < 15 ? (w < 0.06 ? ['tree_oak', 0.5] : null) : sow(w, 0.5, AUTUMN, 0.75); if (v > 114 && v < 142 && u < 92) return null; return sow(w, 0.55, AUTUMN, v < 30 ? 0.95 : 1.05); }]],
  fly: [
    { name: 'Between the leaning towers', kind: 'under', room: 8, way: [[-130, -190, 28], [-128, -130, 15], [-123, -66, 9], [-115, -14, 8.6], [-106, 22, 8.4], [-101, 52, 8.6], [-96, 84, 13], [-92, 120, 27], [-92, 160, 42]] },
    { name: 'Between the old ship and the lighthouse', kind: 'between', room: 9, way: [[-66, -190, 26], [-24, -140, 14], [16, -94, 11], [46, -56, 22], [80, -22, 36], [122, 6, 50], [172, 20, 56]] },
  ],
};

// ==================== Washington: the Mall from temple to dome, the river, the round basin with its cherry trees ====================
const WAS_L = [-46, -71, 40.4], WAS_LV = 3.2, was = (x, y) => at(WAS_L, x, y);   // along the Mall from Lincoln's temple: x metres on, y to the left
const WAS_RIVER = [[-85, 211, 8, 7.0], [-92, 196, 11, 5.8], [-136, 158, 15, 3.4], [-164, 104, 20, 1.6], [-166, 46, 26, 0.4], [-148, -10, 34, -0.3], [-112, -62, 46, -0.7], [-62, -106, 54, -0.9], [-10, -140, 50, -0.95], [24, -181, 38, -1.0], [13, -231, 33, -1.0]];
const WAS_BASIN = [[-16, -72], [-3, -63], [12, -60], [26, -63], [37, -71], [42, -83], [37, -96], [24, -103], [8, -102], [-6, -96], [-15, -85]], WAS_CANAL = [[86, -61], [112, -70], [140, -82], [168, -98], [172, -112], [150, -104], [120, -90], [96, -80], [84, -71]], WAS_POOL = [was(20, 7.6), was(60, 7.6), was(60, -7.6), was(20, -7.6)];
const wasRiver = course(WAS_RIVER), wasWater = ringAt(curve(WAS_CANAL, 4, true)), wasHills = hills([[-230, 60, 80, 15], [-216, 150, 90, 20], [-90, 260, 110, 24], [60, 270, 120, 22], [200, 190, 90, 18], [-150, -160, 70, 11], [-218, -90, 80, 13]], 13);
function wasLand(u, v, h) {
  const cap = hypot(u - 122, v - 60), r = wasRiver(u, v), wild = smooth(140, 210, hypot(u, v * 1.0));
  let q = WAS_LV + 5.2 * smooth(64, 38, cap) + wasHills(u, v) * smooth(8, 40, r.d - r.w); if (u > 60 && v < -90) q = min(q, coast(200 - hypot(u - 60, v), 3, 10, 12)); q = min(q, r.y + 0.7 + max(0, r.d - r.w) * 0.34); return mix(q, max(q, min(h, 14)), wild * smooth(20, 60, r.d) * (v > 60 ? 1 : 0));
}
const wasX = (u, v) => { const c = Math.cos(WAS_L[2] * D), s = Math.sin(WAS_L[2] * D); return [(u - WAS_L[0]) * c + (v - WAS_L[1]) * s, -(u - WAS_L[0]) * s + (v - WAS_L[1]) * c]; }, wasBasin = ringAt(curve(WAS_BASIN, 4, true)), wasTown = (x, y) => (y > 44 && y < 178 && x > -8 && x < 232 && hypot(x - 212, y + 4) > 66 && !(x > 158 && y < 66) && !(x > 41 && x < 93 && y < 105)) || (y < -44 && y > -76 && x > 92 && x < 164) || (y < -74 && y > -132 && x > 128 && x < 244);
const WAS_T = 40.4, wm = (kind, x, y, turn, o) => [kind, ...was(x, y), WAS_T + turn, o], wl = (cls, ...L) => L.map(P => ({ cls, p: P.map(q => was(...q)) })), SPRING = [[0.82, 'tree_oak'], [0.10, 'tree_birch'], [0.08, 'tree_pine']];
const WASHINGTON = {
  id: 'washington', pic: 'na-washington', name: 'Washington', at: [38.357, -76.76], bearing: 325, rim: [[0, 0, 232]], fade: 45, wob: 8, top: wasLand, drain: true,
  look(u, v, o) {
    green(o, [0.46, 0.66, 0.29]); const [x, y] = wasX(u, v), cap = hypot(u - 122, v - 60);
    if (x > -14 && x < 190 && Math.abs(y) < 21 || cap < 62 || x > 41 && x < 93 && y > 48 && y < 104 || wasBasin(u, v) < 16 && wasBasin(u, v) > 0) paint(o, 'lawn', 0.9); else if (wasTown(x, y) || Math.abs(y) < 48 && x > 98 && x < 166) paint(o, 'town', 0.8); else if (u < -90 || v > 150) o.wood = 0.5;
  },
  city: {
    at: [20, 30], size: 2.2, style: 'was', square: null, door: was(256, -101), roads: (u, v) => u > 176 && v < 80,
    streets: [
      ...wl('major', [[-8, 46], [166, 46]], [[91, -46], [166, -46]], [[91, -73], [241, -73]], [[94, 169], [94, -76]], [[158, 169], [158, 43]], [[158, -43], [158, -132]]), { cls: 'major', open: true, p: [was(127, -101), was(180, -101), was(238, -101), was(256, -101)] },
      ...wl('minor', [[-8, 76], [43, 76]], [[91, 76], [225, 76]], [[-4, 106], [225, 106]], [[8, 136], [225, 136]], [[30, 166], [225, 166]], [[190, 73], [190, 169]], [[222, 73], [222, 169]], [[126, 133], [126, 169]], [[67, 133], [67, 169]], [[40, 133], [40, 169]], [[-4, 43], [-4, 109]], [[18, 43], [18, 139]], [[40, 43], [40, 139]], [[67, 103], [67, 139]], [[126, 43], [126, 139]], [[130, -70], [130, -104]], [[155, -129], [241, -129]], [[186, -70], [186, -132]], [[212, -70], [212, -132]], [[238, -70], [238, -132]], [[158, 48], [158, -46]]),
    ],
    voids: [[...was(67, 76), 50, 58, WAS_T], [...was(126, 37), 72, 15, WAS_T], [...was(126, -37), 72, 15, WAS_T], [...was(125, 0), 66, 50, WAS_T], [...was(126, -59.5), 72, 24, WAS_T], [...was(200, -103), 146, 70, WAS_T]],
    keep: (u, v) => { const r = wasRiver(u, v); const [x, y] = wasX(u, v); return r.d - r.w > 12 && hypot(u - 122, v - 60) > 63 && (wasTown(x, y) || x > 88 && x < 164 && Math.abs(y) < 50 || x > 126 && x < 262 && y < -66 && y > -138); }, zone: (u, v) => (wasX(u, v)[1] < 0 ? 'row' : 'office'),
  },
  paths: [{ p: [[-22.5, -78.5], [-20, -70], [-11, -59.5], [4, -53.5], [22, -54], [38, -58], was(95, -46)], w: 7, kind: 'road' }, { p: [[-77.5, -149.5], [-86, -160], [-112, -166], [-150, -160], [-196, -150], [-240, -146]], w: 7, kind: 'road' }, { p: [was(94, -72), [75, -78], [74, -96], [82, -114], [108, -123], [150, -122], [180, -108], [190, -84], [197, -56], was(212, -126)], w: 7, kind: 'road' }],
  build({ set, r }) { for (const s of [130, 158, 186, 212, 238]) for (const [a, b] of [[-77.6, -97.4], [-105.2, -126]]) if (s < 238 || a > -100) row(set, [was(s + 4.4, a), was(s + 4.4, b)], [['was_row_a', 7, 10.7], ['was_row_b', 8.1, 10.7], ['was_row_c', 7.5, 10.8]], { r, gap: 0, tints: BRICK, sizes: [0.9, 0.94] }); },
  paving: [{ line: [...WAS_POOL, WAS_POOL[0]], from: 0.2, to: 3.2, color: '#e9dfca' }, { ring: oval(...was(78, 0), 10.5, 10.5), color: '#e9dfca' }, ...[[was(64, 0), was(70, 0)], [was(86, 0), was(196, 0)], [was(78, 20), was(78, 9)], [was(78, -20), was(78, -9)], [was(88, 20), was(84, 7)], [was(110, 20), was(110, -20)], [was(142, 20), was(142, -20)]].map(line => ({ line, from: -1.3, to: 1.3, color: '#e3d3ae' })), { ring: oval(54, -88, 15, 15), color: '#e6dcc6' }, { ring: oval(...was(-2, 0), 17, 15, 22, WAS_T), color: '#e6dcc6' }, { line: curve([...WAS_BASIN, WAS_BASIN[0]], 4), from: 1.2, to: 3.4, color: '#ddd2bb' }],
  things: [
    ['was_lincoln', ...was(0, 0), face(-0.76, -0.65)], ['was_obelisk', ...was(78, 0), 0, { sink: 0, size: [1, 0.87, 1] }], ['was_capitol', 118.5, 63.5, face(-0.76, -0.65), { size: [1.05, 0.95, 1.05] }], ['was_jefferson', 54, -88, -52, {}], wm('was_whitehouse', 67, 78, 0, {}),
    ...[['a', 111.5, 34.6, 0], ['a', 140.5, 34.6, 0], ['a', 111.5, -34.6, 180], ['b', 140.5, -34.6, 180], ['b', 111.5, -59.5, 0], ['a', 140.5, -59.5, 0]].map(([k, x, y, t]) => wm('was_ministry_' + k, x, y, t, { size: [0.8, 1, 0.88] })),
    ['was_bridge', -50, -114, 52, { size: [0.56, 1, 0.92], h: 1.5, sink: 0, room: 0 }], ['yacht', 18, -84, 40, { h: 'water', size: 0.5 }], ['yacht', -96, -84, 130, { h: 'water' }], ['yacht', 6, -146, 110, { h: 'water' }],
    ...[[-168, -34], [-178, -20], [-186, -44], [-172, -56], [-194, -26], [-178, 60], [-164, -78], [-182, -72]].map(([u, v], i) => [['home_b', 'home_h', 'home_l', 'home_e'][i % 4], u, v, -40 + i * 31, { size: 0.8, tint: ['#fbe6cc', '#ffffff', '#f3c9b0'][i % 3] }]),
  ],
  trees: [
    ...[[14, 14.5], [14, 18.5], [-14, -14.5], [-14, -18.5]].flatMap(([, y], i) => treesAlong(['tree_oak'], [was(14, y), was(66, y)], 6.6, 0.5, 0.64)), ...[14, 18.5, -14, -18.5].flatMap(y => treesAlong(['tree_oak'], [was(98, y), was(190, y)], 7, 0.5, 0.64)),
    ...along(curve(WAS_BASIN.map(([u, v]) => { const l = hypot(u - 12, v + 82); return [u + (u - 12) / l * 5.6, v + (v + 82) / l * 5.6]; }), 4, true), 4.4).filter(([u, v]) => !(u > 32 && v < -72)).map(([u, v], i) => ['tree_almond', u, v, 0.98 + 0.12 * (i % 3), i * 77]),
    ...treesAlong(['tree_almond'], [[-32, -92], [-22, -102], [-6, -113], [8, -117], [24, -116], [38, -111]], 4.6, 0.95, 1.2),
    ...treesAlong(['tree_oak'], oval(...was(67, 74), 23, 24, 22, WAS_T), 7, 0.5, 0.7), ...treesAlong(['tree_oak'], oval(121, 61, 50, 50), 7.5, 0.55, 0.8).filter(q => { const [x, y] = wasX(q[1], q[2]); return Math.abs(y) > 13 || x > 220; }),
  ],
  plant: [[2600, (u, v, h, rise, w) => { const [x, y] = wasX(u, v), r = wasRiver(u, v); if (r.d - r.w < 6 || wasBasin(u, v) < 13 || wasTown(x, y) || Math.abs(y) < 50 && x > -16 && x < 200 || hypot(u - 122, v - 60) < 62 || hypot(u - 54, v + 88) < 17 || hypot(u + 50, v + 114) < 46 && Math.abs(-(u + 50) * 0.788 + (v + 114) * 0.616) < 8) return null; return sow(w, u < -90 || v > 160 ? 0.32 : u > 60 && v < -40 ? 0.10 : 0.16, SPRING); }]],
  fly: [
    { name: 'Low along the Mall', kind: 'round', room: 9, way: [[-125, -5, 32], [-62, -6, 29], [0, -9, 27], [40, -12, 18], [78, -15, 15], [112, -11, 15], [146, 2, 18], [180, 22, 29], [215, 44, 42], [262, 66, 52]].map(([x, y, h]) => [...was(x, y), h]) },
    { name: 'Round the tall white needle', kind: 'round', room: 14, way: Array.from({ length: 11 }, (_, i) => { const a = (-150 + i * 33) * D; return [13.4 + 80 * Math.cos(a), -20.5 + 80 * Math.sin(a), 36]; }) },
  ],
  rivers: [{ n: 'the Potomac River', p: WAS_RIVER }],
  lakes: [{ n: 'the Tidal Basin', level: 2.3, ring: WAS_BASIN }, { n: 'the Washington Channel', level: 2.2, ring: WAS_CANAL }, { n: 'the Reflecting Pool', level: 2.75, ring: WAS_POOL, round: false }],
};

// ==================== Chicago: a lake like a sea, a river between towers with two raised bridges, the pier with its wheel ====================
const CHI = 1.4, CHI_LAKE = [[-2, -117], [-10, -138], [-12, -160], [4, -180], [50, -190], [120, -190], [200, -184], [300, -190], [340, -120], [300, -46], [236, -24], [190, -4], [156, 8], [128, 8], [108, -4], [98, -22], [84, -36], [74, -44], [70, -54], [54, -62], [38, -70], [26, -82], [21, -96], [24, -108]], CHI_RIVER = [[-180, 26, 8, 1.75], [-150, 40, 10, 1.7], [-118, 56, 13, 1.65], [-84, 60, 16, 1.6], [-54, 46, 20, 1.55], [-38, 18, 25, 1.5], [-28, -18, 29, 1.45], [-20, -54, 30, 1.42], [-9, -86, 30, 1.4], [6, -114, 34, 1.4], [22, -136, 44, 1.4]];
const chiLake = ringAt(curve(CHI_LAKE, 4, true)), chiRiver = course(CHI_RIVER), CHI_MID = curve(CHI_RIVER.map(q => [q[0], q[1]]), 3), chiEdge = (s, o = 0) => beside(CHI_MID, s).map(([u, v], i) => { const c = CHI_MID[i], w = chiRiver(...c).w + o; return [c[0] + (u - c[0]) * w, c[1] + (v - c[1]) * w]; }), CHI_BED = [...chiEdge(1), ...chiEdge(-1).reverse()], chiHills = hills([[-60, 250, 140, 12], [90, 240, 120, 12], [-220, 130, 90, 9], [210, 130, 100, 9], [-200, -110, 70, 4]], 19);
function chiLand(u, v, h) {
  const l = chiLake(u, v), r = chiRiver(u, v), beach = l > 0 && u > 18 && u < 150 && v > -100 && !(u < 30 && v < -92);
  const w = max(0, r.d - r.w), flat = min(4.3 + chiHills(u, v) * smooth(10, 60, w) * smooth(16, 70, l), CHI + 0.4 + w * mix(0.42, 6, smooth(-100, -92, v) * smooth(-62, -54, u)));
  return v < -165 ? lakeside(l, CHI, max(4.3, h), 8, 14) : l < 26 ? mix(flat, lakeside(l, CHI, flat, 10, 8), smooth(14, 26, u) * smooth(150, 130, u) * (1 - smooth(68, 74, u) * smooth(96, 90, u))) : flat;
}
const CHI_EL = curve([[32, 40], [32, 10], [31, -18], [28, -38], [15, -54], [-6, -58.5], [-28, -55.5], [-50, -48], [-68, -34], [-79, -10], [-85, 14], [-83, 40], [-68, 62], [-40, 72], [-12, 71], [14, 68], [28, 58]], 4, true), CHI_FIELDS = [[-121, -92, 28, 54, 12, 'wheat'], [-120, -30, 26, 58, 6, 'wheat'], [-120, 28, 26, 44, 2, 'greens'], [-150, -60, 22, 70, 10, 'greens'], [-166, 4, 32, 54, 6, 'ploughed'], [-180, -60, 28, 80, 10, 'wheat'], [-124, -146, 40, 38, 12, 'wheat'], [-166, -128, 34, 46, 14, 'ploughed'], [-196, 70, 60, 30, -12, 'wheat'], [-140, 92, 56, 30, 14, 'greens']], chiB1 = at([-28, -18, 14], -23.5), chiB1r = at([-28, -18, 14], 23.5), chiB2 = at([-9, -86, 23.4], -23.5), chiB2r = at([-9, -86, 23.4], 23.5);
const chiShore = CHI_LAKE.slice(8, 26).reverse();
const CHICAGO = { id: 'chicago', pic: 'na-chicago', name: 'Chicago', at: [42.439, -87.376], bearing: 255, rim: [[0, 0, 232]], fade: 45, wob: 8, top: chiLand, noLake: true,
  look(u, v, o) {
    green(o, [0.50, 0.70, 0.29]); const r = chiRiver(u, v), l = chiLake(u, v); if (l < 0 || r.d < r.w) return;
    if (u < -104) { for (const f of CHI_FIELDS) if (quad(u, v, f) < 0) { paint(o, f[5]); return; } o.wood = 0.3; return; }
    if (l < 13 && u > 14 && u < 150 && v > -112) return paint(o, 'yard');
    if (u > 14 && u < 62 && v > -64 && v < -34 || u < -16 && u > -58 && v < -98) return paint(o, 'lawn');
    if (v < 116 && (u > -13 && u < 128 && v > -96 || u <= -13 && u > -90 && v > -52 && v < 62)) paint(o, 'town'); else if (v > 130) o.wood = 0.5;
  },
  city: {
    at: [-10, 0], size: 2.2, style: 'chg', square: null, door: [64, 150], roads: (u, v) => v > 116 && u > 20,
    streets: [
      ...lines('major', [[14, -81], [5, -65], [0, -50], [-4, -30], [-6, -12], [-10, 14], [-21, 42], [-34, 66]], [[8, -73], [22, -66], [38, -57], [54, -48], [65, -40], [78, -26], [92, -10], [112, 6], [136, 17], [172, 18]], [[-7, -30], [74, -30]], [[32, -33], [32, 107]], [[-33, -101], [-42, -76], [-46, -54], [-50, -34], [-54, -18], [-57, 4], [-60, 12]], [[-66, -146], [-66, -110], [-70, -70], [-77, -30], [-82, 4], [-82, 40]]),
      ...lines('minor', [[-10, 2], [106, 2]], [[-21, 36], [130, 36]], [[-38, 70], [130, 70]], [[2, 104], [130, 104]], [[5, 67], [5, 107]], [[96, -9], [97, 107]], [[-86, 10], [-58, 6]], [[126, 10], [127, 107]], [[-31, -95], [-68, -104], [-94, -108]], [[-43, -54], [-72, -62], [-99, -65]], [[-51, -22], [-80, -22], [-102, -23]], [[-54, 9], [-84, 8], [-104, 9]], [[-79, 36], [-105, 35]], [[-63, -143], [-91, -143]], [[-87, -146], [-90, -110], [-95, -66], [-98, -24], [-100, 10], [-101, 38]]), door([[64, -43], [64, 107], [64, 150]]),
    ],
    voids: [...along(CHI_EL, 11).map(([u, v, t]) => [u, v, 13, 9, t]), [9, -46, 19, 15], [7.5, -14, 24, 14], [1, 18, 15, 12], [-69.5, 24, 16, 16], [38, -46, 34, 24], [-68, -5, 14, 14], [-46, -122, 24, 40]],
    keep: (u, v) => { const r = chiRiver(u, v); return r.d - r.w > 3.5 && chiLake(u, v) > 9; }, zone: (u, v) => (u < -84 || u < -58 && v < -40 ? 'house' : u > 98 || v < -32 ? 'mid' : 'tower'),
  },
  paths: [{ p: [[-66, -143], [-65, -180], [-64, -240]], w: 7, kind: 'road' }, { p: [chiB2, [-36, -100]], w: 7, kind: 'road' }, { p: [chiB1, at([-28, -18, 14], -28)], w: 7, kind: 'road' }, { p: [[-60, 6], [-56, 22], [-42, 33], [-20, 36], [-8, 36]], w: 7, kind: 'road' }],
  paving: [{ line: chiShore, from: -0.4, to: 0.1, color: '#e8d6a8' }, { ring: oval(39, -46, 13, 11), color: '#eac3ae' }, ...[[[24, -52], [30, -48]], [[52, -44], [48, -45]], [[39, -36], [39, -32]]].map(line => ({ line, from: -1.4, to: 1.4, color: '#e6c4ac' })), ...[[[-46, -138], [-34, -122], [-36, -106]], [[-34, -122], [-22, -128]]].map(line => ({ line, from: -1.1, to: 1.1, color: '#e3d3ae' })),
    ...[1, -1].flatMap(s => { const L = chiEdge(s, 0.5).filter(([u, v]) => u > -58 && v > -96), P = s > 0 ? L.reverse() : L; return [{ line: P, from: 0, to: 3.2, color: '#d5cbb8', h: 4.45, free: false }, { line: P, wall: [-1.5, 4.5], at: -1.7, wide: 2.4, color: '#b3a894', cap: '#dcd3c2' }]; }),
    ...along(CHI_EL, 11).filter(([u, v]) => { const r = chiRiver(u, v); return r.d < r.w + 1; }).map(([u, v, t]) => ({ line: [at([u, v, t], 0, 4), at([u, v, t], 0, -4)], wall: [-3, 4.4], at: -0.7, wide: 1.4, color: '#7d4638' }))],
  build({ set, up }) {
    const L = along(CHI_EL, 11.4); for (const [u, v, t] of L) set('chi_el', u, v, t, { h: 4.3, sink: 0, size: [0.98, 1, 1], room: 0 }); L.forEach(([u, v, t], i) => { if (i === 0 || i === 1 || i === 2) set('train_car', ...at([...L[(i + 14) % L.length].slice(0, 2), L[(i + 14) % L.length][2]], 0, 1.7), L[(i + 14) % L.length][2], { h: 9.35, sink: 0, room: 0, size: 0.94 }); });
    for (const [u, v, wide, deep, turn, kind] of CHI_FIELDS) if (kind === 'wheat') for (let i = 0; i < 4; i++) set('hay', ...at([u, v, turn], (i - 1.5) * wide / 5, ((i * 7) % 4 - 1.5) * deep / 5), i * 40);
  },
  things: [
    ['chi_willis', -69.5, 24, 0], ['chi_hancock', 1, 18, 0], ['chi_corncob', 7.5, -14, 0, { size: [0.84, 1, 0.95] }], ['chi_wrigley', 10, -46.5, 0, { size: 0.98 }], ['chi_tower_b', -68, -5, 0, { size: 0.95 }], ['chi_fountain', 39, -46, 0, { size: 1.3 }],
    ['chi_bascule', -28, -18, 14, { size: [1.2, 0.85, 1], h: 1.45, sink: 0, room: 1 }], ['chi_bascule', -9, -86, 23.4, { size: [1.2, 0.85, 1], h: 1.4, sink: 0, room: 1 }],
    ['pier', 82, -68, 20, { size: [2.6, 1, 1.4], h: 'water', sink: 0, room: 0 }], ['ferris', 86.5, -80, 78, { h: 3.4, sink: 0, size: 0.94 }], ['greenhouse', 78.5, -57.5, 110, { h: 3.4, sink: 0, size: [0.8, 1.2, 0.9] }], ['bandstand', 91, -92, 0, { h: 3.4, sink: 0, size: 0.9 }], ['yacht', 118, -78, 60, { h: 'water' }], ['yacht', 56, -112, 200, { h: 'water' }], ['ferry', 192, -128, 150, { h: 'water' }], ['yacht', 146, -40, 100, { h: 'water', size: 0.8 }], ['boat_fish_a', -6, -108, 60, { h: 'water', size: 0.7 }],
    ['farmhouse', -140, 14, 40], ['barn_red', -148, 32, 60, { size: 0.9 }], ['silo', -138, 38, 0],
    ...[[8.6, -95.5, 0.5], [10.4, -98.6, 0.6], [13, -101.4, 0.55], [15.6, -104, 0.65], [18.6, -106.2, 0.6], [21.6, -107.6, 0.7], [24.4, -105.6, 0.5], [12, -97, 0.45], [16.4, -101.6, 0.5], [6.4, -92.6, 0.4]].map(([u, v, s], i) => [i % 2 ? 'rock_granite_a' : 'rock_granite_b', u, v, i * 71, { size: i % 2 ? s * 0.6 : s, h: CHI - 0.3, sink: 0, room: 0 }]),
  ],
  trees: [...treesAlong(['tree_oak'], [[22, -60.5], [36, -54], [52, -44.5], [60, -39]], 5.4, 0.28, 0.36), ...treesAlong(['tree_oak'], [[21, -56], [22.4, -46], [25, -36], [56, -35.5]], 5.6, 0.4, 0.55), ...spot(['tree_oak', 'tree_oak', 'tree_birch'], [[-30, -116], [-40, -112], [-50, -120], [-28, -134], [-42, -130], [-52, -138], [-24, -106], [-54, -108], [-20, -140], [-36, -144]], 0.8, 1.1)],
  plant: [[3000, (u, v, h, rise, w) => { const r = chiRiver(u, v), l = chiLake(u, v); if (r.d - r.w < 5 || l < 15 || u > -104 && u < 132 && v > -150 && v < 112) return null; if (u < -104) { for (const f of CHI_FIELDS) if (quad(u, v, f) < 2) return null; return sow(w, 0.3, GREENER); } if (u < 0 && v < 50) return sow(w, 0.22, GREENER); return sow(w, v > 118 ? 0.4 : 0.22, SPRING, 1.1); }]],
  fly: [
    { name: 'Up the river through the open bridges', kind: 'between', room: 8, way: [[60, -214, 34], [22, -150, 20], [-9, -86, 13], [-21, -50, 21], [-28, -18, 14], [-37, 16, 20], [-46, 52, 36], [-66, 96, 50], [-100, 140, 56]] },
    { name: 'Round the big wheel', kind: 'round', room: 10, way: [[-40, -198, 38], [26, -160, 24], [84, -138, 16], [134, -112, 15], [158, -64, 20], [152, -6, 38], [122, 44, 58]] },
  ], lakes: [{ n: 'Lake Michigan', level: CHI, ring: CHI_LAKE }, { n: 'the Chicago River', level: CHI, ring: CHI_BED, round: false }, { n: 'a pond', level: 1.8, ring: [[-204, 30], [-192, 26], [-184, 34], [-188, 46], [-202, 44]] }] };

// ==================== Toronto: the needle by the lake, the open dome, two curved towers, green islands in the harbour ====================
const TOR = 1.4, TOR_LAKE = [[-176, -92], [-150, -80], [-127, -73], [-104, -80], [-84, -88], [-66, -88], [-50, -78], [-22, -70], [0, -64], [30, -62], [54, -62], [64, -70], [80, -78], [92, -70], [84, -58], [100, -54], [126, -52], [150, -62], [178, -72], [230, -84], [280, -110], [280, -158], [120, -166], [40, -166], [-40, -170], [-110, -172], [-170, -150], [-186, -118]], TOR_ISL = [[-42, -92, 12], [-33, -99, 12], [-22, -106, 12], [-10, -110, 11.5], [2, -110, 11], [13, -107, 10.5], [24, -103, 10], [34, -98, 9.5], [43, -93, 9], [52, -88, 8.5], [70, -116, 9], [80, -112, 9.5], [91, -107, 9.5], [102, -102, 9.5], [112, -95, 9.5], [120, -86, 9], [126, -76, 8.5]];
const TOR_BACK = [[-190, 150], [-150, 128], [-110, 126], [-70, 138], [-30, 158], [10, 172], [40, 196], [20, 230], [-60, 250], [-150, 250], [-200, 210]], torLake = ringAt(curve(TOR_LAKE, 4, true)), torBack = ringAt(curve(TOR_BACK, 4, true)), torHills = hills([[150, 170, 100, 10], [90, 230, 90, 9], [-230, 60, 90, 8], [210, 40, 80, 8]], 23);
function torLand(u, v, h) { const l = torLake(u, v), b = torBack(u, v), flat = 4.6 + 1.2 * smooth(0, 110, v) + torHills(u, v) * smooth(6, 50, b); return min(l < 0 ? 3.0 : u > -60 && u < 130 ? max(3.4, mix(3.6, flat, smooth(2, 12, l))) : lakeside(l, TOR, flat, 6, 10), lakeside(b, TOR, max(flat, 4), 6, 16)); }
const TOR_QUAY = curve(TOR_LAKE.slice(5, 17), 4).filter(q => q[0] > -51 && q[0] < 101), torIsle = (u, v) => { let q = 99; for (const [a, b, r] of TOR_ISL) q = min(q, hypot(u - a, v - b) - r); return q; }, TOR_FIELDS = [[150, 130, 54, 30, 10, 'wheat'], [120, 164, 44, 34, 14, 'ploughed'], [196, 96, 40, 40, 6, 'greens'], [84, 146, 34, 30, 8, 'greens'], [160, 172, 40, 30, 10, 'greens'], [200, 40, 34, 44, 8, 'wheat'], [-186, 60, 26, 44, 8, 'greens']];
const TORONTO = { id: 'toronto', pic: 'na-toronto', name: 'Toronto', at: [44.682, -80.416], bearing: 330, rim: [[-20, 30, 192], [70, 10, 160]], fade: 38, wob: 7, top: torLand, noLake: true,
  look(u, v, o) {
    green(o, [0.49, 0.67, 0.29]); if (torLake(u, v) < 0) { if (torIsle(u, v) < 2) land(o, [0.56, 0.74, 0.32], 1); return; } for (const f of TOR_FIELDS) if (quad(u, v, f) < 0) return paint(o, f[5]);
    if (torLake(u, v) < 7 && (u < -60 || u > 130)) return paint(o, 'dunes'); if (u > -66 && u < 132 && v < 106) paint(o, 'town'); else if (v > 108 && torBack(u, v) > 10 || u < -160) paint(o, 'leaves', 0.55);
  },
  city: {
    at: [0, 10], size: 2.2, style: 'tor', square: null, door: [204, 36], roads: (u, v) => u > 160 && v > 0 && v < 90,
    streets: [
      ...lines('major', [[-176, -58], [-150, -62], [-124, -58], [-92, -66], [-62, -66], [-40, -59], [0, -52], [30, -50], [60, -50], [80, -50], [104, -41], [126, -39], [152, -47], [176, -55]], [[-160, 2], [162, 2]], [[-60, -69], [-60, 107]], [[60, -53], [60, 107]]),
      ...lines('minor', [[-160, 70], [162, 70]], [[-126, 104], [128, 104]], [[-92, -28], [-57, -28]], [[57, -24], [159, -24]], [[-156, -64], [-156, 73]], [[-124, -61], [-124, 107]], [[-92, -69], [-92, 107]], [[-28, -1], [-28, 107]], [[2, -1], [2, 107]], [[30, -1], [30, 107]], [[92, -48], [92, 107]], [[124, -42], [124, 107]], [[156, -50], [156, 73]]), { cls: 'major', open: true, p: [[-160, 36], [100, 36], [204, 36]] },
    ],
    voids: [[-31, -29, 50, 50], [4, -14, 22, 22], [4, -40, 26, 26], [32, -24, 30, 27], [76, 19, 16, 14], [45, 19, 15, 13], [45, 53, 15, 13]],
    keep: (u, v) => torLake(u, v) > 8 && torBack(u, v) > 12, zone: (u, v) => (u > -92 && u < 92 && v < 70 ? (u < -60 || u > 60 || v > 36 ? ((u * 7 + v * 3) % 50 > 14 ? 'tower' : 'mix') : 'tower') : u > -60 && u < 92 ? 'mix' : 'house'),
  },
  paving: [{ ring: oval(4, -14, 15, 14), color: '#ddd6c8' }, { ring: rect(16, -41, 48, -37), color: '#ddd6c8' }, { ring: rect(16, -48, 48, -41), color: '#cfc7b6' }, { ring: rect(-5, -47, 14, -33), color: '#ddd6c8' }, { line: TOR_QUAY, from: 0.5, to: 5, color: '#cfc6b6', free: false }, { line: TOR_QUAY, wall: [-2.5, 3.6], at: -2.2, wide: 2.9, color: '#9c9486', cap: '#cfc7b8' }],
  things: [
    ['tor_cn', 4, -14, 0, { size: [1, 0.92, 1] }], ['tor_dome', -31, -29, -8, { size: 0.9 }], ['tor_hall', 32, -24, 0], ['tor_bank_a', 76, 19, 0], ['tor_bank_b', 45, 19, 0], ['tor_bank_c', 45, 53, 0],
    ['ferry', 58, -84, 20, { h: 'water', size: 0.7 }], ['ferry', -104, -122, 10, { h: 'water', size: 0.9 }], ['yacht', -14, -84, 60, { h: 'water', size: 0.7 }], ['yacht', 10, -80, 110, { h: 'water', size: 0.7 }], ['yacht', 24, -86, 40, { h: 'water', size: 0.7 }], ['yacht', 34, -76, 80, { h: 'water', size: 0.6 }], ['ferry', -66, -100, 150, { h: 'water', size: 0.6 }], ['yacht', 6, -140, 30, { h: 'water' }],
    ...outward('pier', [[6, -64, 0.05, -1, [1, 1, 0.3], 6], [22, -63, 0, -1, [1, 1, 0.34], 7], [40, -62, 0, -1, [1, 1, 0.3], 6], [104, -53.6, -0.1, -1, [1.6, 1, 0.4], 8], [118, -52.6, 0, -1, [1.6, 1, 0.4], 8], [-34, -72, -0.3, -1, [1, 1, 0.3], 6]], { h: 'water', sink: 0, room: 0 }), ['pier', -30, -117, -20, { size: [0.8, 1, 0.3], h: 'water', sink: 0, room: 0 }],
    ['farmhouse', 162, 140, 0], ['barn_red', 186, 122, 30, { size: 0.9 }],
  ],
  trees: [...TOR_ISL.flatMap(([a, b, r], i) => spot([['tree_oak', 'tree_maple', 'tree_oak'][i % 3], 'tree_oak'], [[a + r * 0.45 * Math.cos(i * 2.4), b + r * 0.45 * Math.sin(i * 2.4)], [a - r * 0.5 * Math.cos(i * 1.7), b - r * 0.5 * Math.sin(i * 1.7)]].slice(i % 2), 0.45, 0.65)), ...treesAlong(['tree_oak'], [[-3, -46], [12, -46]], 6, 0.36, 0.42), ...treesAlong(['tree_oak'], [[-58, -72], [-24, -63.5], [0, -58.5], [52, -56.5]], 9, 0.42, 0.55), ...treesAlong(['tree_oak'], oval(4, -14, 17, 16), 8, 0.42, 0.56)],
  plant: [[3600, (u, v, h, rise, w) => { const l = torLake(u, v), b = torBack(u, v); if (l < 8 || b < 7) return null; for (const f of TOR_FIELDS) if (quad(u, v, f) < 3) return null; if (u > -96 && u < 96 && v < 108) return null; if (u > -164 && u < 164 && v < 108) return u < -96 && v > 8 ? sow(w, 0.26, AUTUMN, 0.95) : sow(w, 0.12, AUTUMN, 0.8); return sow(w, u < 0 || v < 120 ? 0.42 : 0.2, u < -60 ? AUTUMN : GREENER, 1.1); }]],
  fly: [
    { name: 'Round the needle', kind: 'round', room: 10, way: Array.from({ length: 11 }, (_, i) => { const a = (-130 + i * 33) * D; return [4 + 86 * Math.cos(a), -14 + 86 * Math.sin(a), 80]; }) },
    { name: 'Over the open roof', kind: 'over', room: 8.5, way: [[-60, -200, 26], [-46, -140, 17], [-37, -90, 16], [-33, -56, 19], [-30, -30, 30], [-28, 4, 44], [-20, 60, 60], [-10, 120, 66]] },
  ], lakes: [{ n: 'Lake Ontario', level: TOR, ring: TOR_LAKE, isles: TOR_ISL }, { n: 'a lake', level: TOR, ring: TOR_BACK }] };

// ==================== Québec: a hill of autumn trees, the wide river, a rock wall with the castle on it, the lower town at its foot ====================
const QUE_RIVER = [[-215, 48, 33, -1.0], [-178, 42, 40, -1.0], [-150, 20, 54, -1.0], [-120, 0, 60, -1.02], [-80, -24, 54, -1.04], [-30, -44, 48, -1.06], [30, -58, 46, -1.08], [84, -68, 44, -1.09], [130, -62, 42, -1.1], [160, -38, 38, -1.1], [186, 2, 34, -1.1], [234, 21, 34, -1.1]], queRiver = course(QUE_RIVER), QUE_BR = [-122, 4, 50], QUE_UP = 22, QUE_ROAD = 4 + 15;
const QUE_EDGE = [[-120, 90], [-96, 72], [-84, 50], [-66, 28], [-44, 10], [-20, 0], [4, -5], [30, -8], [58, -10], [90, -10], [112, -4], [128, 10], [138, 30], [146, 60], [160, 110], [170, 260], [-150, 260], [-140, 140]], queEdge = ringAt(QUE_EDGE), queHills = hills([[-60, 250, 130, 24], [70, 280, 130, 22], [-180, 170, 80, 20], [190, 170, 80, 14]], 29);
const queRoad = shelf([[...at(QUE_BR, 67), 19], [-70, 66, 20], [-50, 82, 21.6]]), queNear = shelf([[...at(QUE_BR, -67), 19], [-178, -58, 18.4], [-198, -76, 16.5], [-228, -90, 13.5], [-262, -100, 11]]);
function queLand(u, v, h) {
  const r = queRiver(u, v), w = r.d - r.w, near = v < (u < -80 ? -0.72 * (u + 122) + 4 : u > 130 ? 1.6 * (u - 160) - 38 : -48);
  if (near) { const hill = 3 + 7 * smooth(2, 34, w) + 4 * smooth(30, 90, w) + 2.5 * fbm(u / 40, v / 40, 31) * smooth(6, 40, w) + 7 * smooth(60, 20, hypot(u + 168, v + 48)); return queNear(u, v, min(hill, 1 + w * 1.4 + 0.5), 5, 9); }
  const e = queEdge(u, v) + 1.7 * noise(u / 12, v / 12, 33) + 1.2 * Math.abs(noise(u / 5, v / 5, 34)), low = 1.7 + 0.5 * smooth(6, 30, w) + 9 * smooth(140, 210, u) * smooth(10, 60, w), up = QUE_UP + 0.5 * fbm(u / 50, v / 50, 35) * smooth(20, 60, -e) - 12 * smooth(60, 175, v) + queHills(u, v);
  const q = e < 0 ? up : mix(up, low + 5 * smooth(14, 4, e), smooth(0, 5.5, e)); return queRoad(u, v, q, 5, 7);
}
const QUE_BANK = beside(curve(QUE_RIVER.map(q => [q[0], q[1]]), 6), -1).map(([u, v]) => { const r = queRiver(u, v); return [u, v, r.w + 1]; }), queShore = beside(QUE_BANK, 0).map((q, i, L) => { const a = L[max(0, i - 1)], b = L[min(L.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y), o = QUE_BANK[i][2]; return [q[0] - y / l * o, q[1] + x / l * o]; }).filter(q => q[0] > -24 && q[0] < 172);
const QUE_STAR = [[-52, 34], [-40, 38], [-30, 26], [-16, 36], [-2, 24], [4, 38], [18, 46], [6, 58], [6, 72], [-12, 66], [-28, 76], [-36, 62], [-50, 60], [-44, 48]], queStar = ringAt(QUE_STAR), QUE_KIND = [['que_house_a', 7.6, 10], ['que_house_b', 8.4, 10], ['que_house_d', 7, 10], ['que_house_c', 9, 10], ['que_house_e', 8, 10]];
const queQuay = beside(queShore, -11.5), queNearBank = (u, v) => v < (u < -80 ? -0.72 * (u + 122) + 4 : u > 130 ? 1.6 * (u - 160) - 38 : -48);
const QUEBEC = { id: 'quebec', pic: 'na-quebec', name: 'Québec', at: [47.085, -70.865], bearing: 320, rim: [[0, 0, 232], [-60, -40, 200]], fade: 45, wob: 8, top: queLand, drain: true, roads: [[-262, -100, 'road']],
  look(u, v, o) {
    green(o, [0.46, 0.62, 0.27]); const e = queEdge(u, v); if (queNearBank(u, v)) return paint(o, 'leaves', 0.9); if (e > -3 && e < 9 && u > -100) { paint(o, 'greywall', 1); o.tone = 0.7; o.wood = 0; return; }
    if (e < -3) { if (queStar(u, v) < 6) return paint(o, 'lawn'); if (u > -8 && v < 24 && u < 140 || u > 18 && v < 84 && u < 140) return paint(o, 'town', 0.8); paint(o, v > 90 || u < -50 ? 'leaves' : 'lawn', 0.8); return; } if (u > -16 && u < 176 && v < 60) return paint(o, 'town'); paint(o, 'leaves', 0.8);
  },
  city: {
    at: [80, 40], size: 1.4, style: 'que', square: null, door: false,
    streets: [...lines('major', [[26, 8], [30, 44], [35, 79]], [[26, 42], [66, 42], [100, 38], [130, 33]], [[30, 74], [68, 74], [106, 70], [138, 64]]), ...lines('minor', [[98, 8], [100, 38], [106, 80]], [[66, 39], [68, 77]], [[126, 28], [134, 68]], [[82, 36], [86, 76]])],
    voids: [[66, 19, 63, 34], [106, 88, 90, 10], [113, 14, 26, 26]], keep: (u, v) => queEdge(u, v) < -7 && v < 84 && u > 20, zone: () => 'old',
  },
  paths: [{ p: [at(QUE_BR, 66), [-70, 66], [-50, 82], [-20, 86], [10, 83], [34, 76]], w: 7, kind: 'road', lay: true }, { p: [at(QUE_BR, -66), [-178, -58], [-198, -76], [-228, -90], [-262, -100]], w: 7, kind: 'road', lay: true }, { p: [...queQuay.filter((_, i) => i % 3 === 0), [162, 32], [170, 52], [177, 72], [181, 92], [184, 112]], w: 6, kind: 'road', lay: true },
    { p: [[106, 80], [106, 96], [104, 120], [101, 140], [108, 158], [117, 173], [122, 188], [124, 202], [126, 218]], w: 6, kind: 'road', lay: true }],   // out through the old gate, and along the harbour
  paving: [{ line: queShore, from: -0.5, to: 7.6, color: '#d2c8b6', free: false }, { line: queShore, wall: [-3.6, 2.2], at: -2.7, wide: 3.3, color: '#9a9285', cap: '#cbc2b2' }],
  build({ set, up, r }) {
    row(set, beside(queShore, -16).filter(q => q[0] > -8 && q[0] < 164), QUE_KIND, { r, gap: 0.05, skip: [[26, 40], [118, 125]], sink: 0.5, sizes: [1.06, 1.16] }); for (const P of [[[-2, 9], [23, 6]], [[101, 5.5], [112, 8], [123, 14]], [[104, 24], [123, 22]]]) row(set, P, QUE_KIND, { r, gap: 0.05, sink: 0.6 });
    row(set, beside(queShore, -29).filter(q => q[0] > 116 && q[0] < 150 && queEdge(q[0], q[1] + 10) > 4), QUE_KIND, { r, gap: 0.05, sink: 0.5 });
    for (const P of [[...QUE_STAR, QUE_STAR[0]]]) for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], l = hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 12) || 1, t = Math.atan2(b[1] - a[1], b[0] - a[0]) / D; for (let k = 0; k < n; k++) { const u = a[0] + (b[0] - a[0]) * (k + 0.5) / n, v = a[1] + (b[1] - a[1]) * (k + 0.5) / n; set('que_wall', u, v, t, { size: [l / n / 12 * 1.04, 0.85, 0.9], h: up(u, v), sink: 0.3, room: 0 }); } }
  },
  things: [
    ['que_frontenac', 66, 18.5, 0, { sink: 0.3, size: [1.12, 1.18, 1.12] }], ...[[34, -2.5], [57, -4.5], [80, -4.5], [103, -1]].map(([u, v], i) => ['que_terrace', u, v, [-3, -2, 0, 14][i], { size: [0.97, 1, 1], h: QUE_UP - 0.2, sink: 0, room: 0 }]),
    ['que_bridge', QUE_BR[0], QUE_BR[1], QUE_BR[2], { size: [0.7, 1, 1], h: 4, sink: 0 }], ['que_gate', 106, 88, 0, { sink: 0.6 }], ...[-1, 1].flatMap(s => [0, 1, 2].map(i => ['que_wall', 106 + s * (13 + 12 * i), 88 - (i > 1 && s > 0 ? 2 : 0), i > 1 ? -s * 8 : 0, { sink: 0.8, room: 0 }])), ['que_church', 32.5, -19, 0, { size: 0.9 }],
    ['que_house_c', -27, 50, 14, { size: [1.5, 0.6, 0.8] }], ['que_house_a', -10, 53, -14, { size: [1.6, 0.62, 0.8] }], ['que_house_d', -39, 48, 80, { size: [1.3, 0.6, 0.8] }],
    ['ship_schooner', 66, -55, 12, { h: 'water', size: 0.9 }], ['ship_old', 136, -52, 34, { h: 'water', size: 0.66 }], ['ship_schooner', 100, -52, 84, { h: 'water', size: 0.7 }], ...outward('pier', [[88, -45.5, 0, -1, [1.4, 1, 0.42], 7], [112, -45, 0.1, -1, [1.2, 1, 0.42], 7]], { h: 'water', sink: 0, room: 0 }), ['ferry', -48, -53, -20, { h: 'water', size: 0.8 }], ['yacht', 0, -36, 30, { h: 'water' }],
    ['que_house_d', -8, -88, 150], ['que_house_b', 12, -95, 170], ['que_house_a', 22, -95.5, 176], ['que_house_d', 36, -98, 190], ['que_house_a', -20, -84, 140],
  ],
  trees: [...treesAlong(['tree_maple', 'tree_oak', 'tree_maple'], [[-6, -5.5], [30, -13.5], [62, -16], [92, -16], [114, -9.5]], 6, 0.6, 0.85), ...spot(['tree_maple', 'tree_oak'], [[44, 34], [54, 35], [80, 34], [88, 33], [38, 14], [94, 12], [30, -24], [79, -26], [121, -24], [110, 8], [131, 16]], 0.55, 0.8)],
  plant: [[5600, (u, v, h, rise, w) => { const r = queRiver(u, v), d = r.d - r.w; if (d < 5) return null; if (queNear.d < 7 && queNearBank(u, v) && u < -140) return null; if (queNearBank(u, v)) return Math.abs(u - 8) < 36 && v > -106 ? sow(w, 0.1, AUTUMN, 0.7) : sow(w, 0.6, AUTUMN, v > -110 ? 0.8 : 0.95); const e = queEdge(u, v); if (e < 0) return queStar(u, v) < 4 || u > -8 && v < 24 && u < 30 || u > 14 && v < 92 && u < 142 || rise > 0.7 ? null : v < 92 && u > -58 && v > 0 ? sow(w, 0.12, AUTUMN, 0.8) : sow(w, 0.5, AUTUMN, 1.15); if (u > -14 && u < 172 && v < 40) return null; return rise > 0.8 ? null : sow(w, 0.5, AUTUMN, 1.05); }]],
  fly: [
    { name: 'Up the great river and under the iron bridge', kind: 'under', room: 8, way: [[250, 10, 40], [206, 0, 30], [168, -30, 24], [128, -66, 24], [84, -76, 18], [36, -66, 14], [-28, -46, 11], [-78, -24, 9], [-122, 4, 8.6], [-162, 27, 9], [-206, 46, 16], [-250, 60, 28]] },
    { name: 'Past the castle windows', kind: 'over', room: 9, way: [[-150, -44, 44], [-90, -34, 40], [-30, -24, 38], [30, -24, 38], [90, -26, 38], [130, -14, 40], [176, 14, 44]] },
  ], rivers: [{ n: 'the Saint Lawrence River', p: QUE_RIVER }, { n: 'the Saint John River', p: [[150, -112, 6, 1.6], [170, -104, 8, 1.35], [206, -103, 8, 1.3]] }], lakes: [{ n: 'a forest lake', level: 1.6, ring: [[128, -124], [142, -118], [152, -110], [146, -104], [132, -108], [122, -116]] }] };

// ==================== A town in Vermont: a white steeple by a green, a mill at its weir, a pond, red and gold hills ====================
const VER_POND = [[-30, -76], [-18, -72], [-4, -72], [12, -76], [26, -82], [34, -92], [34, -106], [26, -118], [14, -122], [8, -112], [0, -100], [-10, -96], [-22, -96], [-32, -88]], VER_P = 4.2, VER_RIVER = [[84, 112, 9, 9.2], [62, 86, 9, 9.0], [44, 64, 9, 8.8], [22, 44, 9, 8.5], [2, 22, 9, 8.1], [-14, 4, 9, 7.8], [-26, -16, 10, 7.6], [-31, -38, 11, 7.5]], VER_LOW = [[-32, -48, 11, VER_P, 0.9], [-32, -62, 11, VER_P, 0.3], [-26, -80, 13, VER_P, 0]];
const verPond = ringAt(curve(VER_POND, 4, true)), verRiver = course(VER_RIVER), verLow = course(VER_LOW), verHills = hills([[-96, -24, 52, 15], [-124, 30, 60, 17], [-120, 96, 56, 12], [106, -46, 47, 17], [122, 6, 56, 18], [128, 74, 60, 13], [96, -114, 44, 9], [-134, -112, 34, 5], [20, 190, 110, 10], [-60, 170, 70, 8]], 37);
function verLand(u, v, h) {
  const low = smooth(-34, -72, v), p = verPond(u, v), r = verRiver(u, v), g = 8.7 + 1.4 * smooth(20, 110, v) - 2.6 * low + 0.5 * noise(u / 26, v / 26, 39) * smooth(0, 30, Math.abs(v + 30));
  let q = g + verHills(u, v); q = min(q, VER_P + 0.7 + max(0, p) * 0.3); const w = r.d - r.w; if (v > -44) q = min(q, r.y + 0.7 + max(0, w) * 0.28); const l = verLow(u, v); if (v < -44) q = min(q, VER_P + 1.6 + max(0, l.d - l.w) * 0.6);
  return mix(5.5, hypot(u + 32, v + 62) < 22 && v < -48 ? max(q, VER_P + 0.8) : q, smooth(0, 5, quad(u, v, [-19, -49, 11, 11])));
}
const REDDER = [[0.74, 'tree_maple'], [0.12, 'tree_oak'], [0.06, 'tree_birch'], [0.08, 'tree_pine']], VER_FIELDS = [[-54, 66, 36, 26, 14, 'ploughed'], [-20, 96, 40, 30, 10, 'greens'], [44, 122, 34, 24, -8, 'wheat'], [-64, 112, 44, 30, 16, 'wheat'], [0, 132, 40, 22, 6, 'ploughed']], VER_GREEN = [[10, -48], [18, -34], [32, -29], [50, -31], [58, -42], [50, -54], [30, -57]], verGreen = ringAt(curve(VER_GREEN, 4, true)), verRoad = lineAt([[56, -52], [56, -70], [50, -92], [47, -118], [50, -150], [56, -190]]), verRoad2 = lineAt([[-22, -57], [-43, -66.5], [-60, -76], [-82, -88], [-112, -92], [-150, -86], [-196, -80]]);
const verOpen = (u, v) => hypot((u - 20) / 62, (v + 40) / 40) < 1;
const VERMONT = { id: 'vermonttown', pic: 'na-town-new-england', name: 'a town in Vermont', at: [44.28, -70.74], bearing: 300, rim: [[0, 0, 166]], fade: 38, wob: 7, top: verLand, drain: true, roads: [[-196, -80, 'dirt']],
  look(u, v, o) {
    green(o, [0.55, 0.66, 0.27]); for (const f of VER_FIELDS) if (quad(u, v, f) < 0) return paint(o, f[5]); if (verGreen(u, v) < 0) return paint(o, 'lawn');
    const a = hypot(u - 78, v + 48), b = hypot(u + 84, v + 16); if (a < 24 || b < 21) return land(o, noise(u / 3.5, v / 14, 71) > 0 ? [0.70, 0.62, 0.42] : [0.62, 0.60, 0.36], 0.9); if (verOpen(u, v) || verPond(u, v) < 10 || v > 44 && Math.abs(u) < 84) return; paint(o, 'leaves', 0.8);
  },
  falls: [{ lip: [[-37.5, -42.6], [-31.5, -43.2], [-25.8, -42.6]], back: 5, ahead: 7, mist: 0.5 }],
  paths: [{ p: [[56, -52], [56, -70], [50, -92], [47, -118], [50, -150], [56, -190]], w: 5, kind: 'dirt' }, { p: [...VER_GREEN, VER_GREEN[0], VER_GREEN[1]], w: 4.4, kind: 'dirt' }, { p: [[10, -48], [-4, -50], [-14, -54], [-22.5, -57.4]], w: 4.4, kind: 'dirt' }, { p: [[-42.6, -66.6], [-60, -76], [-82, -88], [-112, -92], [-150, -86], [-196, -80]], w: 5, kind: 'dirt' }],
  paving: [[[14, -44], [34, -44], [52, -34]], [[34, -44], [32, -30]], [[34, -44], [38, -56]]].map(line => ({ line, from: -0.9, to: 0.9, color: '#dcc79c', lift: 0.2 })),
  things: [
    ['ver_church', 37, -12, 4, { size: 1.18 }], ['bandstand', 43, -42, 0], ['ver_mill', -19, -48.5, 0, { h: 5.1, sink: 0 }], ['bridge_covered', -32.5, -62, 25, { size: [0.62, 0.9, 0.9], h: 7.1, sink: 0, tint: '#b0a08a' }],
    ['ver_house_a', 2, -30, 40, { tint: '#f0dfa0' }], ['ver_house_c', 14, -20, 20, { tint: '#d9a98c' }], ['ver_house_b', 23, -10, 10, { tint: '#ffffff' }], ['ver_house_a', 61, -20, -30, { tint: '#ffffff' }], ['ver_house_d', 67, -36, -64, { tint: '#fff4e0', size: 0.9 }], ['ver_house_c', -2, -62, 24, { tint: '#f0dfa0' }], ['ver_store', 12, -65, 8, { size: 0.86 }], ['ver_house_b', 30, -68, 0, { tint: '#ffffff', size: 0.95 }], ['ver_house_a', 66, -64, -74, { tint: '#ffffff' }],
    ['barn_red', -52, -98, 30, { size: 0.72 }], ...[[-90, -72], [-78, -74], [-88, -60], [-76, -62]].map(([u, v]) => ['crop_pumpkin', u, v, 10, { room: 0 }]), ...[[-60, 60], [-48, 63]].map(([u, v]) => ['crop_pumpkin', u, v, 14, { room: 0 }]), ['silo', -36, 48, 0], ['barn_red', -26, 60, 20, { size: 0.8 }],
    ...fences([[-46, -73], [-62, -82], [-78, -93]], [[-14, -48.5], [-24, -52]], [[-10, -68], [-6, -71], [8, -72], [20, -76]], [[-44, -60], [-58, -69], [-70, -76]]), ...[[26, -112], [-30, -84], [8, -108], [34, -98]].map(([u, v], i) => ['rock_granite_b', u, v, i * 80, { size: 0.45, room: 0 }]),
  ],
  trees: [...spot(['tree_maple', 'tree_maple', 'tree_oak'], [[18, -40, 0.85], [-12, -58, 0.9], [40, -72, 1.1], [52, -20, 0.9], [26, -28, 0.7], [50, -8, 1], [30, 2, 1], [8, -6, 0.9], [-44, -76, 0.9], [-26, -88, 0.7], [84, -30, 0.9]]), ...spot(['tree_birch'], [[-16, -101], [-10, -104]], 0.7, 0.8), ...spot(['tree_pine'], [[16, -113, 0.95], [-60, -112], [-48, -118], [-70, -104], [-34, -112], [60, -100], [-38, -120], [2, -128], [-6, -122]], 0.8, 1.15)],
  plant: [[3600, (u, v, h, rise, w) => { const r = verRiver(u, v), l = verLow(u, v), p = verPond(u, v); if (p < 4 || r.d - r.w < 9 || l.d - l.w < 6 || verRoad(u, v) < 4.5 || verRoad2(u, v) < 4.5 || verOpen(u, v) || rise > 0.9) return null; for (const f of VER_FIELDS) if (quad(u, v, f) < 2) return null; if (hypot(u + 82, v + 67) < 20 || hypot(u + 52, v + 98) < 14 || hypot(u + 78, v - 48) < 17) return null; if (hypot(u - 78, v + 48) < 22 || hypot(u + 84, v + 16) < 19) return null; if (v > 40 && Math.abs(u) < 96) return sow(w, 0.13, GREENER); return sow(w, p < 26 ? 0.26 : 0.52, REDDER, 1.15); }]],
  fly: [
    { name: 'Down the brook, over the mill and the pond', kind: 'over', room: 9, way: [[120, 176, 38], [88, 122, 24], [54, 78, 15], [20, 38, 13.5], [-6, 0, 14], [-22, -36, 17], [-26, -72, 20], [-16, -108, 17], [10, -144, 18], [48, -176, 28], [92, -202, 40]] },
    { name: 'Round the white steeple', kind: 'round', room: 10, way: Array.from({ length: 11 }, (_, i) => { const a = (-160 + i * 33) * D, u = 36 + 84 * Math.cos(a), v = -12 + 84 * Math.sin(a); return [u, v, 28]; }) },
  ], lakes: [{ n: 'the mill pond', level: VER_P, ring: VER_POND }, { n: 'a lake in the hills', level: 9.2, ring: [[80, 104], [96, 100], [112, 108], [114, 120], [98, 126], [84, 122]] }], rivers: [{ n: 'the mill stream', p: VER_RIVER }, { n: 'the mill stream', p: VER_LOW }] };

// ==================== The covered bridge: a red wooden bridge high over a lively river, a mill, a farm, hills in autumn colours ====================
const COV_BR = [17, -65, 28], COV_ROAD = 21, COV_RIVER = [[-38, 160, 7, 4.0, 0], [-18, 137, 8, 4.0, 0], [-6, 108, 9, 3.95, 0], [-22, 76, 9.5, 3.9, 0.1], [-26, 44, 10, 3.8, 0.3], [-8, 18, 11, 3.75, 0.6], [-4, -12, 12, 3.65, 0.8], [6, -44, 13, 3.55, 0.6], [17, -65, 13.5, 3.5, 0.7], [29, -88, 14, 3.4, 1], [36, -112, 14, 3.25, 0.8], [30, -134, 13, 3.1, 0.5], [6, -146, 12, 2.95, 0.3], [-30, -146, 11, 2.85, 0.1], [-69, -158, 10, 2.7, 0]];
const covRiver = course(COV_RIVER), covHills = hills([[-62, -62, 50, 14], [-104, -90, 52, 11], [62, 24, 44, 13], [102, 40, 68, 23], [122, -28, 50, 15], [88, 100, 58, 15], [92, -80, 46, 7], [-150, 60, 60, 6], [-20, 210, 90, 14]], 41), covRoad = shelf([[-44, -150, 13], [-38, -128, 14.4], [-30, -106, 17], [-19, -90, 20], [...at(COV_BR, -23), COV_ROAD], [...at(COV_BR, -17.4), COV_ROAD]]), covRoad2 = shelf([[...at(COV_BR, 17.4), COV_ROAD], [...at(COV_BR, 23), COV_ROAD], [52, -44, 20], [64, -28, 17], [62, -8, 14.4], [44, 8, 12.4], [34, 34, 11], [42, 70, 10], [44, 110, 10], [40, 160, 9]]);
function covLand(u, v, h) {
  const r = covRiver(u, v), w = r.d - r.w, ridge = smooth(-6, -50, v), near = smooth(60, 20, hypot(u - 17, v + 65));
  let q = 9 + 0.6 * noise(u / 30, v / 30, 43) + covHills(u, v) + ridge * (4 + 5 * near) * smooth(-150, -110, v); q = max(q, (COV_ROAD - 0.8) * smooth(46, 24, hypot(u - 17, v + 65)));
  q = min(q, r.y + 0.8 + max(0, w) * mix(0.35, 1.25, max(near, 0.7 * ridge)) + 0.6 * noise(u / 6, v / 6, 44) * smooth(1, 5, w)); q = mix(4.7, q, smooth(0, 5, quad(u, v, [10, -15, 12, 12]))); q = covRoad(u, v, q, 3.4, 6); q = covRoad2(u, v, q, 3.4, 6); return q;
}
const COV_WAY = [[-50, -196], [-46, -170], [-44, -150], [-38, -128], [-30, -106], [-19, -90], at(COV_BR, -22.8)], COV_WAY2 = [at(COV_BR, 22.8), [52, -44], [64, -28], [62, -8], [44, 8], [34, 34], [42, 70], [44, 110], [40, 160], [38, 200]], covWay = lineAt(COV_WAY), covWay2 = lineAt(COV_WAY2);
const COV_FIELDS = [[-60, 6, 46, 40, 10, 'wheat'], [-92, 58, 40, 34, 20, 'wheat'], [-118, 10, 44, 36, 12, 'greens'], [-60, 60, 18, 40, 20, 'ploughed'], [-132, 66, 30, 40, 20, 'ploughed'], [-96, 104, 50, 30, 16, 'greens'], [-60, 116, 26, 30, 16, 'wheat'], [14, 100, 26, 22, 0, 'ploughed'], [-126, -30, 40, 30, 14, 'wheat']];
const COVERED = { id: 'coveredbridge', pic: 'na-bridge-covered', name: 'the covered bridge', at: [42.9, -73.6], bearing: 350, rim: [[0, 0, 170]], fade: 36, wob: 6, top: covLand, drain: true,
  look(u, v, o) { green(o, [0.52, 0.68, 0.27]); const r = covRiver(u, v); if (r.d - r.w < 5) return; for (const f of COV_FIELDS) if (quad(u, v, f) < 0) return paint(o, f[5]); if (hypot(u - 62, v - 24) < 24 || hypot((u + 56) / 1.2, v + 84) < 16) return land(o, noise(u / 3.5, v / 14, 73) > 0 ? [0.68, 0.61, 0.42] : [0.60, 0.62, 0.36], 0.85); if (u > 54 || v > 130) paint(o, 'leaves', 0.75); },
  paths: [{ p: COV_WAY, w: 5, kind: 'dirt', lay: true }, { p: COV_WAY2, w: 5, kind: 'dirt', lay: true }, { p: [[42, 70], [16, 74], [-4, 78]], w: 4, kind: 'dirt', lay: true }],
  things: [
    ['bridge_covered', COV_BR[0], COV_BR[1], COV_BR[2], { size: [1.35, 1.36, 1.36], h: COV_ROAD + 0.1, sink: 0 }], ['ver_mill', 9, -15, 0, { h: 4.3, sink: 0 }], ['barn_red', -58, 22, 10, { size: 0.86 }], ['silo', -74, 19, 0, { size: 0.95 }], ['ver_house_b', -31, 24, 6, { tint: '#ffffff' }], ['ver_house_a', 4, 87, 0, { tint: '#f4e2c0' }],
    ...[[-70, 2], [-62, -4], [-54, 4], [-46, -2], [-60, 8], [-44, 8], [-76, -6], [-50, -10]].map(([u, v], i) => ['hay', u, v, i * 47, { room: 1 }]), ['barn_red', -128, 96, 40, { size: 0.9 }], ['silo_blue', -140, 92, 0, { size: 0.8 }],
    ...[COV_WAY.slice(2), COV_WAY2.slice(0, 6)].flatMap(P => [1, -1].flatMap(s => fences(beside(curve(P, 6), s * 3.9)))),
    ...[[27, -84], [44, -94], [21, -96], [46, -108], [25, -104], [6, -76], [32, -58], [44, -80], [-7, -50], [-14, 10], [2, -30], [-12, -26], [-14, -8], [48, -118], [21, -116], [-36, 50], [-16, 46]].map(([u, v], i) => [['rock_granite_a', 'rock_granite_b'][i % 2], u, v, i * 71, { size: 0.36 + 0.09 * (i % 4), sink: 0.5, room: 0 }]),
  ],
  trees: [...spot(['tree_maple', 'tree_maple', 'tree_oak'], [[-46, -24], [-30, -18], [-24, -14], [-66, -40], [-54, -44], [-40, -40], [-18, -118, 1.1], [-8, -112, 1.2], [4, -108], [0, -120], [-14, 40], [50, 12], [62, -62], [68, -72], [22, 52], [6, 56], [-40, 40], [-48, 40]], 0.9, 1.2), ...spot(['tree_pine'], [[-64, -128], [58, -58], [60, -50], [66, -54], [40, 0], [48, 26], [-20, -124]], 0.8, 1.1)],
  plant: [[3600, (u, v, h, rise, w) => { const r = covRiver(u, v); if (r.d - r.w < 9 || covWay(u, v) < 6 || covWay2(u, v) < 6 || rise > 0.95) return null; for (const f of COV_FIELDS) if (quad(u, v, f) < 2) return null; if (hypot(u - 9, v + 15) < 16 || hypot(u + 31, v - 24) < 12 || hypot(u - 4, v - 87) < 11) return null; if (hypot(u - 62, v - 24) < 18 || hypot((u + 56) / 1.2, v + 84) < 13) return sow(w, 0.05); if (u > 66) return sow(w, 0.46, AUTUMN, 1.15); if (u > 30 && v < -40) return sow(w, 0.24); if (v < -34) return sow(w, u < -80 ? 0.32 : 0.13); return sow(w, v > 120 ? 0.36 : 0.13, GREENER); }]],
  fly: [{ name: 'Down the river, under the covered bridge', kind: 'under', room: 8, way: [[-46, 186, 34], [-28, 140, 22], [-20, 100, 16], [-16, 64, 14], [-13, 30, 14], [-7, -2, 13], [2, -34, 9.5], [17, -65, 8.1], [33, -97, 9.5], [50, -130, 20], [68, -166, 34]] }], rivers: [{ n: 'the river under the covered bridge', p: COV_RIVER }] };

// ==================== The apple orchard: rows of trees down to the big river, a mill, a maze, a sugar shack with steam, a wooded hill ====================
const ORC_RIVER = [[-72, -143, 33, 0.0], [-78, -128, 33, -0.08], [-104, -92, 34, -0.25], [-130, -50, 36, -0.42], [-138, -12, 36, -0.55], [-126, 26, 36, -0.7], [-110, 58, 35, -0.85], [-137, 98, 33, -1.0]], ORC_ARM = [[56, -74, 5, 0.5], [42, -68, 8, 0.45], [26, -58, 11, 0.4], [10, -50, 13, 0.3], [-10, -38, 15, 0.2], [-30, -26, 16, 0.1], [-52, -16, 15, 0], [-80, -10, 13, -0.2], [-108, -8, 15, -0.4], [-138, -10, 18, -0.56]];
const orcRiver = course(ORC_RIVER), orcArm = course(ORC_ARM), orcHills = hills([[2, 104, 72, 28], [60, 118, 66, 17], [-54, 96, 56, 15], [120, 70, 60, 10], [130, -20, 46, 4], [-76, -84, 26, 4]], 47);
function orcLand(u, v, h) { const r = orcRiver(u, v), a = orcArm(u, v), w = r.d - r.w, b = a.d - a.w; let q = 4.6 + 1.0 * smooth(40, 120, u) + 0.5 * noise(u / 34, v / 34, 49) + orcHills(u, v); q = min(q, r.y + 0.4 + max(0, w) * 0.2 + max(0, w - 14) * 0.6); return mix(1.1, min(q, a.y + 0.6 + max(0, b) * 0.35), smooth(0, 6, quad(u, v, [-61, -29, 12, 12]))); }
const ORC_ROAD = [[20, -210], [19, -170], [16, -130], [15, -103], [14, -76], [14, -52], [17, -30], [20, 0], [22, 30], [30, 52]], ORC_CROSS = [[-76, -101], [-54, -103], [-20, -103], [15, -103], [44, -92], [74, -84], [92, -72], [98, -54]], orcRoad = lineAt(ORC_ROAD), orcCross = lineAt(ORC_CROSS), ORC_FIELDS = [[-34, 4, 42, 30, 10, 'maze'], [2, 12, 22, 28, 0, 'wheat'], [40, 14, 28, 30, -4, 'wheat'], [68, 8, 22, 28, -8, 'ploughed'], [-74, 28, 34, 26, 24, 'ploughed'], [-46, 34, 26, 20, 14, 'greens'], [98, -124, 40, 32, -10, 'ploughed'], [-46, -120, 26, 26, 0, 'ploughed']];
const orcRow = (u, v) => { if (orcRoad(u, v) < 7 || orcCross(u, v) < 6) return 0; const a = orcArm(u, v); if (a.d - a.w < 7) return 0; if (u > -52 && u < 5 && v > -99 && v < -44) return 1; if (u > -33 && u < 7 && v > -148 && v < -108) return 1; return u > -98 && u < -74 && v > -90 && v < -40 && orcRiver(u, v).d > 26 ? 1 : 0; };
const ORC_TREES = []; for (let i = 0; i < 16; i++) for (let j = 0; j < 22; j++) { const u = -99 + i * 6.8, v = -148 + j * 5.2; if (orcRow(u, v)) ORC_TREES.push(['tree_apple', u + ((i * 7 + j * 3) % 5) * 0.12, v + ((i * 3 + j * 7) % 5) * 0.12, 0.96 + 0.05 * ((i * 5 + j * 3) % 5), (i * 61 + j * 97) % 360]); }
const ORCHARD = { id: 'orchard', pic: 'na-farm-orchard', name: 'the apple orchard', at: [44.518, -73.697], bearing: 70, rim: [[0, 0, 165]], fade: 36, wob: 6, top: orcLand, drain: true,
  look(u, v, o) { green(o, [0.53, 0.71, 0.27]); for (const f of ORC_FIELDS) if (quad(u, v, f) < 0) return paint(o, f[5]); if (orcRow(u, v)) return paint(o, 'orchard', 0.42); if (v > 46 || u > 76 && v > -30 || orcRiver(u, v).d - orcRiver(u, v).w > 0 && u < -110) paint(o, 'leaves', 0.7); },
  falls: [{ steam: [44.6, -108], h: 17, size: 0.8, w: 0.5 }],
  paths: [{ p: ORC_ROAD, w: 5, kind: 'dirt', bridge: { kind: 'stone', tone: 'grey', rise: 0.06 } }, { p: ORC_CROSS, w: 4.6, kind: 'dirt' }],
  things: [
    ['ver_mill', -61, -28.5, -90, { h: 0.7, sink: 0, tint: '#a8826a' }], ['sugar_shack', 46, -108, -24, { size: 1.12 }], ['stand_farm', 8, -110, 78], ['ver_house_b', 114, -64, -30, { tint: '#ffffff' }], ['barn_red', 104, -34, -16, { size: 0.9 }], ['silo', 120, -40, 0], ['silo', 128, -42, 0, { size: 0.9 }], ['veg_house_b', 84, -40, -8, { size: 0.9, tint: '#c65a48' }], ['windpump', 78, -58, 0],
    ...[[-52, -126], [-40, -126], [-52, -114], [-40, -114], [-64, -60], [-64, -72], [-64, -84]].map(([u, v]) => ['crop_pumpkin', u, v, 0, { room: 0 }]),
    ...fences([[-74, -97.6], [-54, -99.6], [-20, -99.6], [9, -99]], [[-70, -105.4], [-50, -106.4], [10, -106.6]], [[10.5, -96], [10, -70]], [[18.4, -98], [18, -68]], [[10.4, -110], [11.6, -150]], [[19.6, -110], [22, -150]], [[22, -96.6], [43, -88.4], [73, -80.4]], [[60, -92], [76, -87.6]], [[24, -36], [48, -44], [80, -50]], [[24, 0], [24, 28]], [[54, -8], [56, 22]], [[-52, -56], [-53, -98]], [[-72, -52], [-72, -92]]),
    ...[[2, -114], [4, -92], [26, -110], [40, -106]].map(([u, v], i) => ['market_stall', u, v, i * 90, { size: 0.36, room: 1 }]), ['hay', 62, -30, 20], ['hay', 70, -28, 80], ['hay', 66, -38, 130], ['yacht', -128, -30, 80, { h: 'water', size: 0.8 }],
  ],
  trees: [...ORC_TREES, ...spot(['tree_maple'], [[30, -116, 1.2], [33, -101, 1.0], [62, -100, 1.1], [64, -120, 1.3], [48, -128, 1.0], [36, -72, 1.1], [24, 8, 0.8], [52, 4, 0.9], [44, -140, 1.1], [82, -138, 1.1]]), ...spot(['tree_oak'], [[96, -84], [90, -30], [5, -66], [72, -22], [94, -66]], 0.7, 0.95)],
  plant: [[3600, (u, v, h, rise, w) => { const r = orcRiver(u, v), a = orcArm(u, v); if (r.d - r.w < 6 || a.d - a.w < 6 || orcRow(u, v) || orcRoad(u, v) < 6 || orcCross(u, v) < 6 || rise > 0.95) return null; for (const f of ORC_FIELDS) if (quad(u, v, f) < 2) return null; if (hypot(u - 46, v + 108) < 16 || quad(u, v, [102, -48, 62, 46]) < 0 || quad(u, v, [-64, -70, 16, 30]) < 0 || Math.abs(u + 60) < 14 && v > -46 && v < 0) return null; if (u < -110 || v > 44) return sow(w, 0.42, AUTUMN, 1.18); if (u > 70 && v > -20) return sow(w, 0.36); if (u < -52 && v < -108) return sow(w, 0.4, GREENER); return sow(w, 0.07, GREENER); }]],
  fly: [{ name: 'Over the apple rows to the big river', kind: 'over', room: 9, way: [[126, -200, 34], [82, -154, 22], [36, -112, 19], [-2, -76, 15], [-34, -42, 18], [-62, -4, 17], [-88, 34, 14], [-112, 74, 15], [-134, 116, 22], [-158, 160, 34]] }], rivers: [{ n: 'the Saint Lawrence River', p: ORC_RIVER }, { n: 'the mill creek', p: ORC_ARM }, { n: 'the Ottawa River', p: [[-156, -24, 14, -0.5], [-138, -14, 17, -0.55]] }, { n: 'the Hudson River', p: [[112, -90, 8, 4.3], [122, -82, 8, 4.2], [153, -67, 8, 4.0]] }], lakes: [{ n: 'a duck pond', level: 4.3, ring: [[100, -98], [110, -102], [120, -96], [118, -86], [106, -84], [98, -90]] }] };

// ==================== Peggy's Cove: round granite by the open sea, a white lighthouse with a red top, a narrow harbour, a rock arch ====================
const PEG_A = [[-300, -300], [-60, -300], [-10, -214], [14, -168], [36, -136], [58, -110], [72, -90], [66, -72], [46, -60], [22, -54], [-4, -52], [-24, -52], [-42, -48], [-62, -46], [-74, -34], [-82, -18], [-94, -4], [-112, 4], [-140, 8], [-180, 18], [-240, 30], [-300, 30]], PEG_B = [[-88, 14], [-74, 4], [-56, -4], [-34, -10], [4, -16], [38, -16], [62, -10], [72, 2], [60, 20], [38, 34], [14, 52], [-12, 70], [-30, 92], [-22, 114], [12, 124], [52, 128], [66, 138], [30, 152], [-10, 180], [-30, 230], [-40, 330], [-300, 330], [-300, 86], [-220, 74], [-170, 62], [-128, 50], [-104, 34]];
const pegA = ringAt(PEG_A), pegB = ringAt(PEG_B), pegHills = hills([[-190, 190, 110, 12], [-90, 230, 90, 9], [-220, 110, 70, 7], [-230, -110, 80, 5]], 53), pegRocks = (u, v) => (2.6 * Math.abs(noise((u + v) / 17, (v - u) / 10, 55)) + 2.8 * Math.abs(noise((u + v) / 30, (v - u) / 15, 54)) + 0.7 * Math.abs(noise(u / 5, v / 4, 56))) * smooth(4, 13, hypot(u - 18, v + 85));
function pegLand(u, v, h) {
  const a = -pegA(u, v) + 1.3 * noise(u / 9, v / 9, 57), b = -pegB(u, v) + 1.2 * noise(u / 9, v / 9, 58), sand = smooth(24, 10, hypot(u + 24, v - 90) - 14);
  const head = dome(u, v, 18, -86, 62, 6.6, 1.2) + dome(u, v, 44, -96, 34, 2.4) + dome(u, v, -10, -116, 60, 3.6) + dome(u, v, -40, -170, 90, 5), rough = pegRocks(u, v), rockA = smooth(-70, -30, u) * smooth(-30, -60, v), rockB = smooth(26, 50, u);
  let q = a > -30 ? (a < 0 ? coast(a, 0, 1, 1, 4) : mix(SEA - 0.2, 2.4 + head + rockA * (rough - 0.6) + 0.5 * noise(u / 16, v / 16, 59), smooth(-0.5, mix(6, 10, rockA), a))) : -99;
  if (b > -30) q = max(q, b < 0 ? coast(b, 0, 1, 1, 4) : mix(mix(SEA - 0.2, 2.6 + pegHills(u, v) * smooth(10, 60, b) + rockB * (1.2 + 0.8 * rough) + 0.4 * noise(u / 16, v / 16, 60), smooth(-0.5, 7, b)), coast(b, 2.6, 13, 10), sand));
  return q < -50 ? SEA - 6 : q;
}
const PEG_WAY = [[-290, -120], [-240, -112], [-190, -100], [-140, -84], [-108, -64], [-70, -60], [-34, -62], [-8, -72], [8, -80]], PEG_WAY2 = [[-108, -64], [-108, -40], [-101, -14], [-97, 10], [-93, 36], [-76, 28], [-44, 24], [-8, 22], [26, 14], [40, 8]], pegWay = lineAt(PEG_WAY), pegWay2 = lineAt(PEG_WAY2), pegBare = (u, v) => max(smooth(-64, -20, u + 0.5 * (v + 90)) * smooth(-40, -56, v) + 0.35 * smooth(-90, -60, u) * smooth(-90, -120, v), smooth(34, 54, u) * smooth(-30, -20, v));
const PEGGY = { id: 'peggyscove', pic: 'na-geo-peggys-cove', name: "Peggy's Cove", at: [44.302, -65.685], bearing: 40, rim: [[0, 0, 232], [-60, -40, 200]], fade: 50, wob: 10, top: pegLand, drain: true,
  look(u, v, o) {
    green(o, [0.52, 0.62, 0.30]); o.wild = v > 150 ? 0.4 : 0; const b = pegBare(u, v), n = noise(u / 17, v / 13, 67); if (b > 0.2) { o.wood = 0; paint(o, 'slabs', min(1, 0.45 + 0.55 * b)); return; }
    if (hypot(u + 24, v - 90) < 26) return; if (n > 0.22) land(o, [0.56, 0.33, 0.28], 0.85); else if (n < -0.3) land(o, [0.62, 0.58, 0.32], 0.8); const a = -pegA(u, v), c = -pegB(u, v); if (a > -2 && a < 9 || c > -2 && c < 8) paint(o, 'slabs', 0.62);
  },
  paths: [{ p: PEG_WAY, w: 4.4, kind: 'dirt' }, { p: PEG_WAY2, w: 4.4, kind: 'dirt', bridge: { kind: 'timber' } }],
  things: [
    ['peg_light', 18, -85, -14, { size: 1.75, sink: 0.5 }], ['sea_arch', 106, 4, 6, { size: [1.25, 1.1, 1], h: SEA, sink: 0 }],
    ['peg_shed_c', -12, -46.5, 170, { h: 'water', sink: 0, size: 1.1 }], ['pier', -26, -44, 176, { h: 'water', sink: 0, size: [1, 1, 0.34], room: 0 }], ['pier', 2, -46, 200, { h: 'water', sink: 0, size: [0.9, 1, 0.24], room: 0 }],
    ['peg_shed_a', -47, -40.5, 158, { h: 'water', sink: 0, size: 1.4 }], ['peg_shed_b', -35, -45.5, 168, { h: 'water', sink: 0, size: 1.15 }], ['pier', -56, -34, 146, { h: 'water', sink: 0, size: [0.9, 1, 0.4], room: 0 }],
    ['peg_shed_a', -31, -14, 8, { h: 'water', sink: 0, size: 1.35 }], ['peg_shed_b', -11, -17, 2, { h: 'water', sink: 0, size: 1.45 }], ['peg_shed_c', 10, -20, -4, { h: 'water', sink: 0, size: 1.2 }], ['pier', -21, -17, 4, { h: 'water', sink: 0, size: [1, 1, 0.3], room: 0 }],
    ['peg_house_a', -84, -45, 14, { tint: '#ffffff', size: 1.6 }], ['peg_house_b', -125, -44, 30, { tint: '#ffffff', size: 1.5 }], ['peg_house_b', -122, -19, 40, { tint: '#e0a35c', size: 1.4 }], ['peg_house_a', -78, 47, 10, { tint: '#ffffff', size: 1.5 }], ['peg_house_b', -50, 40, 0, { tint: '#ffffff', size: 1.45 }], ['peg_house_a', -14, 37, -6, { tint: '#ffffff', size: 1.5 }], ['peg_house_b', 21, 31, -14, { tint: '#f0e2cc', size: 1.45 }], ['peg_house_a', -120, 60, 30, { tint: '#c9dbe6', size: 1.2 }],
    ['boat_lobster', -50, -24, 200, { h: 'water' }], ['boat_lobster', -4, -32, 20, { h: 'water' }], ['boat_lobster', -38, -30, 150, { h: 'water', size: 0.9 }], ['boat_lobster', 24, -34, 10, { h: 'water', size: 0.9 }], ['boat_lobster', 92, -56, 200, { h: 'water' }], ['ship_schooner', 152, -34, 160, { h: 'water', size: 1.15 }],
    ...[[-10, -150, 1.0], [32, -72, 0.7], [-46, -110, 0.8], [-62, -122, 0.6], [6, -100, 0.6], [50, -104, 0.6], [-74, -98, 0.55], [68, 14, 0.7], [84, -14, 0.5], [130, 8, 0.6], [138, 2, 0.4], [-30, -132, 0.7], [40, -91, 0.85], [51, -89, 0.75], [58, -83, 0.7], [44, -108, 0.95], [28, -120, 0.9], [12, -118, 0.75], [-6, -112, 0.85], [2, -134, 0.9], [22, -138, 0.8], [-24, -112, 0.7], [58, -76, 0.6], [-16, -92, 0.6], [36, -76, 0.6], [67, -98, 1.0], [71, -86, 1.2], [59, -111, 1.3], [49, -126, 1.0], [35, -140, 1.2], [19, -162, 1.3], [68, -74, 0.9], [70, 4, 1.0], [60, 21, 1.1], [73, -92, 0.9], [54, -119, 0.9]].map(([u, v, s], i) => [i % 3 ? 'rock_granite_b' : 'rock_granite_a', u, v, i * 67, { size: s, room: 0, sink: i > 11 ? 1.5 : 0.6 }]),
  ],
  trees: spot(['tree_fir', 'tree_pine', 'tree_fir'], [[-88, -124, 0.9], [-80, -130, 1], [-96, -128, 0.85], [-104, -118, 0.8], [-54, -92, 0.5], [-24, -96, 0.55], [-128, -72], [-134, -66], [-126, -62], [-140, -74], [-62, 58], [-56, 62], [-66, 66], [-70, 56], [-104, 70], [-98, 76]], 0.6, 0.85),
  plant: [[2600, (u, v, h, rise, w) => { if (pegWay(u, v) < 6 || pegWay2(u, v) < 6 || h < 0.4) return null; const b = pegBare(u, v); if (b > 0.2) return w < 0.035 ? ['tree_boulders', 1.3] : w < 0.06 ? 'tree_tussock' : null; if (hypot(u + 24, v - 90) < 24 || u > -40 && v < 60 && v > -10) return w < 0.03 ? 'tree_shrub' : null; if (u < -136 || v > 120) return sow(w, 0.42, [[0.55, 'tree_fir'], [0.45, 'tree_pine']], 0.72); return w < 0.05 ? 'tree_shrub' : w < 0.085 ? ['tree_boulders', 1.1] : w < 0.14 ? ['tree_fir', 0.6] : w < 0.2 ? 'tree_tussock' : null; }]],
  fly: [
    { name: 'Round the lighthouse and through the rock arch', kind: 'through', room: 8.5, way: [[-40, -230, 26], [30, -196, 17], [80, -144, 13], [102, -90, 11], [107, -40, 9], [106, 4, 8.6], [103, 50, 11], [84, 96, 22], [40, 140, 36]] },
    { name: 'In over the little harbour', kind: 'between', room: 8.5, way: [[196, -46, 26], [140, -44, 16], [84, -36, 13], [30, -33, 13], [-22, -30, 14], [-66, -16, 17], [-104, 16, 21], [-150, 50, 32]] },
  ], lakes: [{ n: 'a rock pool', level: 2.6, ring: [[-92, -72], [-84, -76], [-74, -74], [-74, -68], [-84, -65], [-92, -67]] }] };

// ==================== Niagara: the Horseshoe in the middle, an island, the American Falls, the green gorge under its arch bridge ====================
const NIA_UP = 21, NIA_LOW = 1.4, NIA_HORSE = [[-27, -40], [-25, -22], [-19, -2], [-8, 14], [8, 21], [24, 15], [35, -2], [41, -20], [44, -34]], NIA_AMER = [[62, -48], [72, -58], [82, -72], [90, -88], [95, -100]], NIA_EDGE = [[-100, -300], [-90, -160], [-80, -122], [-74, -94], [-68, -74], [-56, -56], [-40, -46], ...NIA_HORSE, [50, -42], [57, -46], ...NIA_AMER, [104, -108], [108, -122], [100, -136], [84, -140], [70, -132], [62, -116], [54, -102], [42, -93], [28, -91], [16, -95], [7, -105], [2, -120], [0, -140], [4, -170], [10, -300]], niaEdge = ringAt(NIA_EDGE);
const NIA_GORGE = [[-60, -196], [-72, -160], [-66, -122], [-60, -94], [-55, -74], [-46, -60], [-32, -51], [-21, -38], [-19, -20], [-13, -3], [-5, 9], [8, 15], [20, 10], [30, -4], [36, -20], [38, -36], [46, -50], [56, -56], [64, -62], [74, -76], [82, -92], [88, -104], [97, -112], [99, -124], [92, -131], [82, -131], [74, -122], [68, -108], [58, -93], [44, -84], [28, -82], [12, -86], [-2, -98], [-9, -112], [-13, -134], [-14, -160], [-24, -196]], niaGorge = ringAt(curve(NIA_GORGE, 4, true)), NIA_BR = [-32, -92, -17], NIA_ROAD = 26;
const NIA_MAIN = [[-31.5, -40], [-29.5, -21], [-23, 1], [-10.5, 18], [8, 25.5], [27, 19], [39, 0], [45.5, -19], [49, -30], [57, -12], [62, 10], [64, 32], [60, 54], [50, 74], [36, 94], [8, 110], [-40, 118], [-100, 120], [-150, 108], [-176, 84], [-176, 58], [-150, 52], [-110, 58], [-80, 48], [-58, 28], [-45, 6], [-39, -16], [-37, -34]], NIA_RIGHT = [[66, -45.5], [76, -55.5], [86, -69.5], [94, -86], [99.5, -98.5], [110, -96], [118, -80], [126, -60], [138, -46], [150, -34], [152, -20], [138, -20], [120, -28], [104, -33], [88, -34], [74, -38]];
function niaLand(u, v, h) {
  const e = niaEdge(u, v) + 1.4 * noise(u / 9, v / 9, 61) * smooth(-40, -60, v) * (u < 50 || v < -104 ? 1 : 0), high = NIA_UP + 1.3 + 0.5 * fbm(u / 40, v / 40, 63) + 3.6 * smooth(-58, -84, v) * smooth(64, 48, u) + 1.5 * smooth(-60, -110, u);
  const g = niaGorge(u, v), low = NIA_LOW + 0.6 + 7 * smooth(1, 15, g) + 0.8 * noise(u / 6, v / 6, 64) * smooth(1, 5, g); return mix(low, high, smooth(-3.6, 0.6, e));
}
const niaMain = ringAt(curve(NIA_MAIN, 4, true)), niaRight = ringAt(curve(NIA_RIGHT, 4, true)), NIA_W1 = [at(NIA_BR, -51), [-110, -64], [-150, -46], [-196, -34], [-252, -22]], NIA_W2 = [[-100, -68], [-86, -44], [-72, -24], [-62, -14]], NIA_W3 = [at(NIA_BR, 51), [34, -111], [50, -121], [56, -138], [48, -153], [32, -158]], NIA_W4 = [[70, -8], [84, 20], [116, 30], [160, 32], [224, 40]], niaWays = [NIA_W1, NIA_W2, NIA_W3, NIA_W4].map(q => lineAt(q)), niaWay = (u, v) => { let q = 99; for (const f of niaWays) q = min(q, f(u, v)); return q; };
const NIA_FIELDS = [[-134, -84, 40, 30, 22, 'vines'], [-104, -6, 34, 26, -20, 'vines'], [-176, -70, 34, 30, 14, 'greens'], [-176, 8, 44, 30, 10, 'wheat'], [110, 66, 40, 26, 6, 'vines'], [150, 72, 30, 30, 10, 'greens'], [60, 128, 50, 26, -10, 'vines'], [0, 144, 44, 24, 4, 'greens']], niaTown = (u, v) => quad(u, v, [-116, -50, 74, 34, -20]) < 0 || quad(u, v, [118, 24, 84, 36, 6]) < 0;
const NIAGARA = {
  id: 'niagara', pic: 'na-geo-niagara', name: 'Niagara Falls', at: [42.95, -77.603], bearing: 165, rim: [[-24, 5, 183], [-110, 40, 130], [70, 14, 134]], fade: 42, wob: 7, top: niaLand, drain: true, water: 'green',
  look(u, v, o) {
    green(o, [0.50, 0.66, 0.29]); const e = niaEdge(u, v); if (e > 0) { o.water = 'deep'; o.w = 0.55; } else o.w = 0.7; if (e < 7) { if (e > -5.5) { paint(o, 'moss', 0.9); o.wood = 0; } else if (niaGorge(u, v) > 0) paint(o, 'leaves', 0.5); return; }
    for (const f of NIA_FIELDS) if (quad(u, v, f) < 0) return paint(o, f[5]); if (u > 0 && u < 72 && v < -94) return paint(o, 'beds'); if (niaTown(u, v)) return; if (niaMain(u, v) > 5 && niaRight(u, v) > 5) paint(o, 'leaves', 0.75);
  },
  falls: [{ lip: NIA_HORSE, back: 5.5, ahead: 9, mist: 1 }, { lip: NIA_AMER, back: 5.5, ahead: 8, mist: 0.7 }, { steam: [8, -4], h: 46, size: 2.6, w: 1.2 }],
  paths: [{ p: NIA_W1, w: 7, kind: 'road' }, { p: NIA_W2, w: 5, kind: 'road' }, { p: NIA_W3, w: 7, kind: 'road' }, { p: NIA_W4, w: 6, kind: 'road' }],
  paving: [...[[[22, -100], [16, -112], [14, -128], [20, -142]], [[14, -128], [26, -122], [34, -111]], [[40, -114], [44, -132], [38, -146], [20, -142]], [[52, -124], [56, -112]]].map(line => ({ line, from: -1.2, to: 1.2, color: '#e0cfa8', lift: 0.2 })), { ring: oval(30, -128, 8.5, 8.5), color: '#d9cdb8', lift: 0.22 }, { ring: oval(-60, -12, 6, 6), color: '#d9cdb8' }, { ring: oval(25, -158, 9, 7), color: '#c9c2b4' }],
  things: [
    ['hoo_bridge', NIA_BR[0], NIA_BR[1], NIA_BR[2], { size: [0.7, 0.82, 0.95], h: NIA_ROAD, sink: 0, room: 1 }], ['nia_tower', 30, -128, 0], ['bandstand', 20, -100, 0, { size: 0.8 }], ['ferry', -26, -120, 60, { h: 'water', size: 0.66 }],
    ...[['ver_house_a', -92, -58, -20, '#ffffff'], ['ver_house_c', -106, -52, -20, '#d9886c'], ['home_h', -120, -46, -20, '#cfe0ea'], ['ver_house_b', -134, -41, -20, '#ffffff'], ['home_b', -148, -36, -18, '#f0dcb8'], ['home_l', -104, -76, 160, '#e8b89a'], ['ver_house_d', -90, -86, 150, '#ffffff'], ['home_e', -118, -70, 160, '#f4e6cc'], ['ver_store', -98, -34, -24, undefined], ['home_h', -112, -30, -20, '#e9c9a8']].map(([k, u, v, t, tint]) => [k, u, v, t, { size: 0.86, tint }]),
    ...[['flats_b', 78, 40, 20, '#f2d9b0'], ['flats_e', 98, 15, 6, '#e6a288'], ['mvd_deco_b', 100, 44, 6, '#f4ead6'], ['flats_c', 118, 17, 4, '#efe3cf'], ['flats_a', 120, 44, 2, '#d98f78'], ['flats_d', 138, 18, 0, '#e8d2b0'], ['flats_e', 142, 45, 0, '#dce6ea'], ['flats_f', 160, 18, -4, '#e6a288']].map(([k, u, v, t, tint]) => [k, u, v, t, { tint, size: 0.95 }]), ['was_lincoln', 74, -20, 60, { size: 0.5 }],
    ...[[74, -70], [80, -80], [70, -66], [86, -94], [78, -88], [66, -62], [90, -102]].map(([u, v], i) => [i % 2 ? 'rock_granite_a' : 'rock_granite_b', u, v, i * 63, { size: 0.5 + 0.1 * (i % 3), h: 0.6, sink: 0, room: 0 }]),
  ],
  trees: [...spot(['tree_maple', 'tree_oak'], [[-24, 60], [-12, 66], [-44, 40], [30, 60], [-70, 76], [112, -50], [122, -44], [104, -62], [109, -47], [-66, 78]], 0.7, 0.9), ...treesAlong(['tree_maple', 'tree_oak', 'tree_maple'], [[-86, -70], [-114, -57], [-150, -40]], 11, 0.6, 0.8), ...spot(['tree_oak', 'tree_maple', 'tree_oak'], [[10, -112], [10, -124], [8, -136], [24, -112], [42, -122], [46, -140], [26, -146], [58, -130], [52, -108], [38, -104]], 0.5, 0.8)],
  plant: [[4600, (u, v, h, rise, w) => { const e = niaEdge(u, v); if (e < 3) return niaGorge(u, v) > 4 && rise < 0.7 ? sow(w, 0.35, AUTUMN, 0.8) : null; if (niaMain(u, v) < 5 || niaRight(u, v) < 5 || niaWay(u, v) < 6 || niaTown(u, v) || rise > 0.8 || u > 0 && u < 72 && v < -94) return null; for (const f of NIA_FIELDS) if (quad(u, v, f) < 2) return null; if (u < -40 && v < 30 || u > 66) return sow(w, 0.24, AUTUMN, 1.0); return sow(w, v > 124 ? 0.32 : 0.46, AUTUMN, 1.1); }]],
  fly: [
    { name: 'Up the gorge, under the bridge and out over the Horseshoe', kind: 'under', room: 8, way: [[-44, -236, 40], [-42, -190, 20], [-40, -146, 11], [-34, -100, 9], [-28, -80, 9], [-10, -46, 11], [2, -14, 23], [9, 24, 13], [14, 70, 20], [20, 130, 30]] },
    { name: 'Along the American Falls', kind: 'round', room: 10, way: [[-34, 124, 30], [-10, 70, 20], [6, 22, 16], [20, -22, 24], [42, -58, 17], [67, -89, 16], [90, -122, 29], [110, -160, 17], [126, -200, 30]] },
  ],
  lakes: [{ n: 'the Niagara River', level: NIA_UP, ring: NIA_MAIN, isles: [[-24, 60, 6], [-12, 66, 5], [-44, 40, 5], [-2, 88, 5], [30, 60, 6], [-70, 76, 6], [44, 40, 4]] }, { n: 'the Niagara River', level: NIA_UP, ring: NIA_RIGHT, isles: [[112, -50, 6], [122, -44, 5], [104, -62, 5]] }, { n: 'the gorge of the Niagara', level: NIA_LOW, ring: NIA_GORGE }, { n: 'a pond', level: 8.4, ring: [[170, 84], [182, 84], [186, 94], [176, 100], [166, 94]] }],
  rivers: [{ n: 'the Niagara River', p: [[-160, 74, 34, NIA_UP, 0.8], [-110, 88, 44, NIA_UP, 0.9], [-54, 90, 50, NIA_UP, 1], [-10, 80, 50, NIA_UP, 1], [6, 52, 48, NIA_UP, 1], [8, 28, 44, NIA_UP, 1]].slice(3).map((q, i) => [[0, 7, 8][i], [66, 48, 27][i], 40, NIA_UP, [0.6, 1, 1][i]]) }, { n: 'the Niagara River', p: [[142, -28, 12, NIA_UP, 0.8], [124, -40, 22, NIA_UP, 0.9], [108, -64, 28, NIA_UP, 1], [94, -78, 24, NIA_UP, 1]] }, { n: 'the Allegheny River', p: [[176, 92, 8, 8.4], [189, 95, 8, 8.3], [196, 96, 8, 8.25]] }],
};

export default [NEWYORK, BOSTON, WASHINGTON, CHICAGO, TORONTO, QUEBEC, VERMONT, COVERED, ORCHARD, PEGGY, NIAGARA];
