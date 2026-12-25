// Japan and Seoul: Tokyo, Kyoto, the snow village Shirakawa, the great bridge of Akashi, the wooden arches of Kintai, Fuji with its lake, the gate in the sea of Itsukushima, the white castle of Himeji, Seoul.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md; models: tools/world/as_japan.py)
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
const rocky = (d, flat, wide = 7) => (d < 0 ? SEA - 0.2 - min(9, -d * 0.55) : mix(SEA + 0.1, flat, smooth(0, wide, d)));   // a cliff right out of the sea
const ringOf = (u, v, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * D; return [u + r * Math.cos(a), v + r * Math.sin(a)]; });
const quadRing = (u, v, w, d, t = 0) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(q => at([u, v, t], ...q));

// Houses close together along both sides of every street, each on ground of its own. streets: [[points, half the street's width, sides]…]; full: what stands there already [[u, v, turn, width, depth]…]
const quarter = (set, r, streets, { kinds, full = [], gap = 0.6, sizes = [0.9, 1], keep = () => true, sink = 0.4, tints = [undefined], front = 1 }) => {
  const book = full.map(q => q.slice()), far = streets.map(q => lineAt(q[0])), sides = ([, , t]) => [Math.cos(t * D), Math.sin(t * D)], ends = ([u, v, t, w, d]) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(q => at([u, v, t], ...q));
  const apart = (A, B) => { if (hypot(A[0] - B[0], A[1] - B[1]) > (hypot(A[3], A[4]) + hypot(B[3], B[4])) / 2) return true; const P = ends(A), Q = ends(B); for (const S of [A, B]) { const [c, q] = sides(S); for (const [x, y] of [[c, q], [-q, c]]) { const f = L => L.map(e => e[0] * x + e[1] * y), a = f(P), b = f(Q); if (max(...a) < min(...b) || max(...b) < min(...a)) return true; } } return false; };
  streets.forEach(([P, half, both = [1, -1]], n) => { for (const s of both) { const L = along(P, 0.5, 0.25); let t = 0.5 + r(), last = -1; while (t < L.length * 0.5 - 3) {
    let ok = false, k = Math.floor(r() * kinds.length); if (k === last) k = (k + 1) % kinds.length;
    for (let tries = 0; tries < 4 && !ok; tries++, k = (k + 1) % kinds.length) { const [kind, w, d] = kinds[k], z = sizes[0] + (sizes[1] - sizes[0]) * r(), W = w * z, E = d * z, i = Math.round((t + W / 2) / 0.5); if (i >= L.length) continue; const [u, v, a] = L[i], c = Math.cos(a * D), q = Math.sin(a * D), o = half + front + E / 2, x = u + q * o * s, y = v - c * o * s, me = [x, y, a + (s > 0 ? 180 : 0), W + gap, E + 0.3], C = ends(me);
      if (!keep(x, y) || !C.every(e => keep(...e)) || far.some((f, j) => j !== n && (C.some(e => f(...e) < streets[j][1] + 0.6) || f(x, y) < streets[j][1] + E / 2)) || book.some(b => !apart(me, b))) continue;
      book.push(me); set(kind, x, y, me[2], { size: z, sink, room: 0.4, tint: tints[Math.floor(r() * tints.length)] }); t += W + gap; last = k; ok = true; }
    if (!ok) t += 1.5; } } });
  return book;
};
const SLIM = [['tyo_slim_b', 7.8, 11.2], ['tyo_slim_d', 7.3, 11.2], ['tyo_slim_f', 8.3, 11.2], ['tyo_slim_g', 6.8, 10.7], ['tyo_slim_a', 8.8, 11.3], ['tyo_slim_h', 9.3, 12]], LOWS = [['tyo_slim_g', 6.8, 10.7], ['tyo_slim_d', 7.3, 11.2], ['jp_home_a', 10.7, 9.7], ['tyo_slim_g', 6.8, 10.7]], CITY = ['#ffffff', '#f6ead8', '#f3c9a4', '#ffffff', '#dfe6ea', '#f7dcb0'], OLDS = [['kyo_machi_a', 8.3, 12], ['kyo_house', 17.4, 13.8], ['kyo_machi_b', 9.3, 11.5], ['kyo_row_b', 18, 11.9], ['jp_home_d', 12.8, 10.3], ['kyo_machi_a', 8.3, 12]];
const quiet = o => { if (!o.style) { o.style = 'sandbar'; o.s = 0.12; } };   // sea without whitecaps
const JTREES = [[0.42, 'tree_oak'], [0.22, 'tree_maple'], [0.2, 'tree_red_pine'], [0.16, 'tree_birch']];
const zebra = (u, v, turn, wide = 9, deep = 4, gap = 1.3) => Array.from({ length: Math.floor(wide / gap) }, (_, i) => { const x = (i + 0.5) * gap - wide / 2; return { line: [at([u, v, turn], x, -deep / 2), at([u, v, turn], x, deep / 2)], from: -0.33, to: 0.33, color: '#f6f3ea', lift: 0.31, free: false }; });   // white bars across a street that runs along `turn` + 90
const rails = (kind, P, gap, o) => along(P, gap).map(([u, v, t]) => [kind, u, v, t, o]);   // pieces of a viaduct, a wall, a corridor along a line
const trainOn = (P, from, n, h, back = false) => { const L = along(P, 0.5, 0.25), k = m => L[clamp(Math.round(m / 0.5), 0, L.length - 1)]; return Array.from({ length: n }, (_, i) => { const [u, v, t] = k(from + 9 + i * 18.2); return [i === 0 || i === n - 1 ? 'jp_train_head' : 'jp_train_car', u, v, t + ((i === 0) !== back ? 180 : 0), { h, sink: 0, room: 0 }]; }); };

// ==================== Tokyo: the red tower, the bay with its white bridge, the big wheel, the canal under cherry trees ====================
const TYO_LAND = [[-46, -230], [-40, -150], [-35, -122], [-18, -96], [-26, -80], [-50, -71], [-72, -64], [-91, -55], [-93, -27], [-102, -10], [-128, 2], [-137, 26], [-124, 50], [-97, 64], [-77, 88], [-67, 124], [-76, 170], [-70, 300], [420, 300], [420, -122], [200, -114], [152, -106], [132, -117], [106, -112], [98, -94], [50, -91], [46, -120], [52, -230]];
const TYO_CANAL = curve([[57, -104, 7], [57, -86, 6.6], [54, -70, 6], [48.5, -52, 6], [51, -37, 6], [65, -23, 6], [84, -9, 6], [99, 11, 6], [110, 37, 6], [124, 70, 6], [142, 104, 5.5]], 6), TYO_FAR = [[-206, -70], [-198, -20], [-189, 14], [-198, 50], [-178, 82], [-186, 120], [-210, 150], [-420, 170], [-420, -70]];
const tyoL = ringAt(TYO_LAND), tyoC = lineAt(TYO_CANAL), tyoF = ringAt(TYO_FAR), TYO_T = [-7, -2], TYO_RAIL = curve([[-92, 172], [-54, 132], [-14, 104], [18, 72], [37, 30], [50, -6], [78, -30], [114, -42], [160, -49], [236, -57]], 6), tyoR = lineAt(TYO_RAIL);
const tyoIn = (u, v) => min(-tyoL(u, v), tyoC(u, v)), TYO_GARDEN = [[42, 2], [44, -10], [56, -12], [78, 2], [90, 20], [100, 44], [110, 74], [96, 80], [64, 78], [42, 64]], tyoG = ringAt(TYO_GARDEN), TYO_FLAT = 2.8;
const TYO_BR = [-140.6, -23.4, -9.8], tyoOff = m => TYO_CANAL.slice(3, -1).map((q, i, L) => { const a = L[max(0, i - 1)], b = L[min(L.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y), s = m + Math.sign(m) * q[2]; return [q[0] + y / l * s, q[1] - x / l * s]; });
const tyoFly = lineAt([[-40, -124], [-21, -54], [-7, -2]]);   // kept low for whoever flies under the tower
const TOKYO = {
  id: 'tokyo', pic: 'as-tokyo', name: 'Tokyo', at: [35.65, 140.3], bearing: 262, rim: [[0, -30, 165], [80, -10, 142], [170, 20, 104], [-150, 10, 112]], fade: 34, wob: 6, drain: true, kind: 0,
  top(u, v, h) { let q = quay(tyoIn(u, v), TYO_FLAT); const f = -tyoF(u, v); if (f > -30) q = max(q, quay(f, 2.4)); return q; },
  look(u, v, o) { green(o, [0.48, 0.64, 0.30]); const w = tyoIn(u, v); o.water = 'calm'; o.w = w < 2 ? 0.55 : 0; if (w < 1) { if (tyoF(u, v) < 0) paint(o, 'town'); else quiet(o); return; } if (tyoG(u, v) < 0) paint(o, 'lawn'); else paint(o, 'town'); },
  city: {
    at: [40, -10], size: 2, style: 'asj_tyo', exact: true, square: null, door: [236, -86], roads: (u) => u > 214,
    streets: [
      ...lines('main', [[13, -150], [10, -83], [19, -40], [29.5, 6], [32, 50], [27, 92], [14, 124]], [[2, -85], [-20, -68], [-41, -53], [-45, -26], [-50, 6], [-54, 32], [-36, 60], [0, 65], [36, 52]], [[4, -84], [57, -77], [88, -70], [130, -74], [192, -81]]),
      ...lines('major', [[122, -80], [122, -30], [126, 10], [139, 50], [160, 100]], [[188, -86], [189, -30], [195, 10], [208, 50], [214, 84]]),
      ...lines('minor', [[88, -74], [84, -46], [90, -26], [126, -29], [192, -30], [222, -30]], [[154, -82], [155, -30], [160, 10], [172, 50], [188, 94]], [[112, 12], [160, 10], [226, 8]], [[133, 52], [172, 50], [224, 48]], [[152, 88], [188, 88], [218, 82]], [[-58, 30], [-72, 42], [-104, 46]], [[-39, 57], [-32, 100], [-20, 126]], [[-1, 61], [0, 96], [-2, 126]], [[-62, 96], [-32, 98], [30, 92]], [[-60, 26], [-74, 42], [-66, 72], [-60, 100]], [[-36, -120], [12, -118], [46, -114]], [[84, -46], [122, -50], [155, -56], [190, -60]]),
      door([[186, -80], [236, -86]]),
    ],
    voids: [[TYO_T[0], TYO_T[1], 62, 66], [-100, 24, 70, 30], [-66, -20, 42, 42]],
    keep: (u, v) => tyoIn(u, v) > 5 && tyoG(u, v) > 1 && tyoR(u, v) > 6.5 && !(tyoC(u, v) < 10) && !(u < -60 && v < 40) && v < 128 && !(u > 50 && v < -24 && tyoR(u, v) > 0) && v > -84 && !(Math.abs(u - 2) < 16 && v > 34 && v < 92) && tyoFly(u, v) > 16,
    zone: (u, v) => (v < 40 && u < 60 ? 'slim' : v > 84 || (u > 150 && v > 20) || u < -40 ? 'high' : (u * 0.7 + v) % 46 < 12 ? 'high' : 'slim'),
  },
  instead: 200,
  build({ set, r }) {
    const k = (u, v) => tyoIn(u, v) > 5 && tyoG(u, v) > 2 && tyoR(u, v) > 6, main = [[57, -77], [88, -70], [130, -74], [192, -81], [228, -86]], o = { kinds: SLIM, tints: CITY, sizes: [0.86, 1] };
    quarter(set, r, [[main, 5], [[[88, -74], [84, -46], [90, -26], [126, -29], [192, -30], [222, -30]], 2.6], [[[84, -46], [122, -50], [155, -56], [190, -60], [226, -62]], 2.6], [[[122, -80], [122, -30]], 4], [[[188, -86], [189, -30]], 4], [[[154, -82], [155, -30]], 2.6], [[[59, -64], [68, -52], [82, -44]], 1.6], [[[62, -90], [96, -88], [132, -98], [190, -98], [226, -102]], 2]],
      { ...o, keep: (u, v) => k(u, v) && tyoC(u, v) > 13 && u > 52 && u < 232 && v < -20, full: [[107, -58, -4, 20, 18]] });
    quarter(set, r, [[[[12.6, -152], [10, -88]], 5], [[[-36, -120], [12, -118], [46, -114]], 2.6], [[[2, -85], [-20, -68], [-41, -53]], 5], [[[-30, -96], [-2, -98]], 1.6], [[[22, -98], [44, -100]], 1.6]], { ...o, kinds: LOWS, sizes: [0.86, 0.96], keep: (u, v) => k(u, v) && v < -83 && u < 47 && u > -36 && tyoFly(u, v) > 8, full: [[-26, -108, 60, 9, 18]] });
    const T = ['tyo_high_a', 'tyo_high_c', 'tyo_high_b', 'chi_tower_d', 'tyo_high_c'], far = [[-212, -42], [-216, -14], [-208, 8], [-226, 20], [-214, 44], [-200, 70], [-222, 66], [-204, 96], [-226, 100], [-196, 114], [-236, -4], [-238, 44]];
    far.forEach(([u, v], i) => set(T[i % 5], u, v, 20 * r() - 10 + 90 * (i % 2), { size: 0.62 + 0.16 * r(), sink: 1, room: 1 }));
  },
  paving: [{ ring: [[-39, -34], [-30, -46], [6, -46], [18, -30], [25, 4], [26, 28], [14, 36], [-30, 36], [-41, 18]], color: '#e6dfd0', lift: 0.2 }, { ring: [[52, 6], [58, -2], [70, 6], [84, 22], [90, 44], [78, 58], [58, 56], [50, 30]], color: '#e9dcbc', lift: 0.18, free: false },
    { ring: [[-126, 10], [-104, -2], [-88, 6], [-76, 12], [-78, 38], [-118, 40], [-128, 26]], color: '#ded8ca', lift: 0.16, free: false },
    ...[TYO_LAND.slice(1, 16), TYO_LAND.slice(20, 27)].flatMap(l => { const line = l.slice().reverse(); return [{ line, from: -3.4, to: -0.4, color: '#d9d2c4', free: false }, { line, wall: [-4.6, 3.1], at: -0.6, wide: 1.3, color: '#a9a294', cap: '#d8d1c2' }]; }),
    ...[1, -1].flatMap(s => { const line = tyoOff(s * 0.3); return [{ line, wall: [-4.4, 3.3], at: 0, wide: 0.9, color: '#a39c8c', cap: '#d8d1c2' }, { line: tyoOff(s * 3.4), from: -1.5, to: 1.5, color: '#e2d5bb', free: false }]; }),
    ...zebra(10.5, -96, -2, 10), ...zebra(12.2, -70, -14, 10), ...zebra(-3, -81, 58, 10), ...zebra(24, -81.5, -80, 10), ...zebra(1.5, -91, 40, 8), ...zebra(20, -91, -42, 8), ...zebra(1, -73.5, -42, 8), ...zebra(21, -72.5, 32, 8)],
  things: [
    ['tyo_tower', ...TYO_T, -15, { sink: 0.2, room: 0 }], ['tyo_ferris', -101, 25, 4, { sink: 0.2, room: 0 }], ['tyo_bay', ...TYO_BR, { h: SEA + 1.4, sink: 0, size: [0.85, 1, 0.85], room: 0 }], ['tyo_loop', -66.6, -36.2, -9.8, { h: SEA + 1.4, sink: 0, size: [0.85, 1, 0.85], room: 0 }], ['tyo_needle', 206, 100, 0, { sink: 0.3 }],
    ...rails('jp_viaduct', TYO_RAIL, 17.6, { sink: 0, h: TYO_FLAT, size: [1.03, 1, 1], room: 0 }), ...trainOn(TYO_RAIL, 262, 5, TYO_FLAT + 10),
    ['kyo_hall', 74, 40, 20, { size: 1.12 }], ['kyo_shrine', 56, 24, 40, { size: 1.05 }], ['kyo_shrine', 88, 24, -30, { size: 1.05 }], ['jp_pagoda_red', 95, 58, 10, { size: 0.82 }], ['torii', 56, 8, 24, { size: 0.8 }], ['jp_lantern', 62, 20, 20], ['jp_lantern', 68, 16, 20], ['kyo_shrine', -30, -39, 60, { size: 1.2 }], ['kyo_shrine', -9, -51, 28, { size: 1.15 }],
    ['jp_bow', 57, -86.6, 6, { h: TYO_FLAT, sink: 0.4, room: 0 }], ['jp_bow', 98, 11, -38, { h: TYO_FLAT, sink: 0.4, room: 0, size: 0.9 }], ['jp_bow', 116, 52, -24, { h: TYO_FLAT, sink: 0.4, room: 0, size: 0.9 }],
    ['tyo_glass', 107, -58, -4], ['tyo_crane', -26, -108, 60, { room: 0 }], ['tyo_neon_a', -3, -66, 24], ['tyo_neon_b', 25.5, -62, -20],
    ...outward('pier', [[-44, -74, -0.3, -1, [0.8, 1, 0.55], 8], [66, -91, 0, -1, [0.6, 1, 0.5], 8], [88, -93, 0.1, -1, [0.6, 1, 0.5], 8]], { h: 'water', sink: 0, room: 0 }),
    ['yacht', -52, -86, 20, { h: 'water', size: 0.7 }], ['yacht', -34, -88, 30, { h: 'water', size: 0.7 }], ['boat_fish_a', -40, -101, 50, { h: 'water' }], ['ferry', -84, -92, 100, { h: 'water', size: 0.62 }], ['ferry', -150, 60, 20, { h: 'water', size: 0.62 }], ['yacht', 76, -104, 90, { h: 'water', size: 0.7 }], ['boat_fish_b', 58, -112, 60, { h: 'water', size: 0.9 }], ['yacht', 94, -106, 80, { h: 'water', size: 0.7 }], ['boat_fish_c', -66, -118, 130, { h: 'water', size: 0.9 }],
  ],
  trees: [...[3.6, -3.6].flatMap(s => treesAlong(['tree_sakura'], tyoOff(s), 7.4, 0.62, 0.82)), ...treesAlong(['tree_oak', 'tree_oak', 'tree_birch'], [[-38, -30], [-41, 16], [-28, 37], [14, 37]], 6.5, 0.5, 0.7), ...treesAlong(['tree_oak'], [[-126, 0], [-104, -8], [-94, -14]], 6, 0.5, 0.62), ...spot(['tree_oak', 'tree_birch'], [[22, -20], [24, -8], [-24, -48], [12, -48], [-20, -34], [98, -62], [116, -64]], 0.5, 0.65)],
  plant: [[2600, (u, v, h, rise, w) => { if (tyoG(u, v) < -2.5) { if (quad(u, v, [70, 28, 38, 50, 10]) < 0) return sow(w, 0.07, JTREES, 0.7); return sow(w, 0.85, [[0.6, 'tree_oak'], [0.2, 'tree_birch'], [0.2, 'tree_red_pine']], 0.72); } if (u > -90 && u < -64 && v > -4 && v < 8) return sow(w, 0.4, LEAFY, 0.6); return null; }]],
  fly: [
    { name: 'Between the legs of the red tower', kind: 'under', room: 9, sea: true, way: [[-58, -250, 60], [-50, -170, 44], [-36, -110, 32], [-21, -54, 19], [-7, -2, 13.5], [1, 40, 19], [10, 90, 38], [26, 150, 60], [50, 210, 74]] },
    { name: 'Under the white bridge', kind: 'under', room: 8, sea: true, way: [[-136, -230, 46], [-146, -160, 24], [-146, -100, 9.4], [-142, -50, 6.8], [-139, 2, 7.6], [-140, 60, 18], [-150, 130, 40]] },
    { name: 'Through the big wheel', kind: 'through', room: 11, sea: true, way: [[-160, 250, 64], [-132, 160, 50], [-108, 86, 40.5], [-100, 25, 40], [-88, -28, 57], [-72, -90, 68], [-56, -180, 70]] },
  ],
};

// Houses along a line (fronts on it, looking to its right), only such as still fit: for short rows between two streets.
const pack = (set, P, kinds, { r, gap = 0.2, size = 1, tints = [undefined], sink = 0.3 } = {}) => { const long = P.slice(1).reduce((s, q, i) => s + hypot(q[0] - P[i][0], q[1] - P[i][1]), 0), L = along(P, 0.5, 0.25); let t = 0, last = ''; const list = []; for (;;) { const fit = kinds.filter(k => k[1] * size <= long - t + 0.05), f2 = fit.filter(k => k[0] !== last), k = (f2.length ? f2 : fit)[Math.floor(r() * (f2.length || fit.length))]; if (!k) break; list.push([k, t + k[1] * size / 2]); t += k[1] * size + gap; last = k[0]; } const off = max(0, (long - t + gap) / 2); for (const [[kind, , d], m] of list) { const [u, v, a] = L[clamp(Math.round((m + off) / 0.5), 0, L.length - 1)], c = Math.cos(a * D), s = Math.sin(a * D); set(kind, u - s * d * size / 2, v + c * d * size / 2, a, { size, sink, room: 0.3, tint: tints[Math.floor(r() * tints.length)] }); } };
const inF = (F, x0, y0, x1, y1) => [at(F, x0, y0), at(F, x1, y1)];   // a line given in the metres of a frame [u, v, turn]
const local = ([a, b, t], u, v) => { const c = Math.cos(t * D), s = Math.sin(t * D), x = u - a, y = v - b; return [x * c + y * s, -x * s + y * c]; };
const crags = (L, seed, pow = 1.12) => (u, v) => { let q = 0; for (const [a, b, r, H, k = 1, t = 0] of L) { const [x, y] = local([a, b, t], u, v), e = hypot(x, y / k) / r; if (e < 1) { const w = Math.atan2(y, x), n = noise(w * 1.9 + 7, e * 2.2, seed), z = H * (1 - e) ** pow * (0.82 + 0.36 * n) * (0.94 + 0.12 * noise(u / 9, v / 9, seed + 3)); q = max(q, z); } } return q; };   // pointed peaks [u, v, radius, height, squeeze, turn]
// Mountains as long crests with buttresses down their sides: [[[u, v, height]…], half the foot's width]…
const spines = (L, seed) => { const S = L.map(([P, w]) => ({ f: lineAt(P.map(q => [q[0], q[1]])), P, w, top: max(...P.map(q => q[2])) })); return (u, v) => { const x = u + 16 * (noise(u / 40, v / 40, seed) - 0.5), y = v + 16 * (noise(u / 40 + 7, v / 40, seed + 1) - 0.5); let q = 0; for (const s of S) { const d = s.f(x, y); if (d > s.w) continue; const f = s.f, H = s.P[f.i][2] + (s.P[f.i + 1][2] - s.P[f.i][2]) * f.k, w = s.w * (0.35 + 0.65 * H / s.top), e = d / w; if (e >= 1) continue; const r = 1 + (0.34 * (noise(f.t * f.long / 15, e * 1.3, seed + 2) - 0.5) + 0.12 * (noise(u / 8, v / 8, seed + 3) - 0.5)) * smooth(0, 0.3, e); q = max(q, H * (1 - e) ** 1.12 * r); } return q; }; };
const wallRing = (kind, P, piece, o) => P.flatMap((a, i) => { const b = P[(i + 1) % P.length], l = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.round(l / piece)), t = Math.atan2(b[1] - a[1], b[0] - a[0]) / D; return Array.from({ length: n }, (_, k) => [kind, a[0] + (b[0] - a[0]) * (k + 0.5) / n, a[1] + (b[1] - a[1]) * (k + 0.5) / n, t, { room: 0, ...o, size: [l / n / piece, 1, 1] }]); });

// ==================== Kyoto: rows of grey roofs, the pagoda, the golden pavilion, the temple on stilts, a thousand red gates ====================
const KF = [-36, -66, -24], K = (x, y) => at(KF, x, y), KYO = 7, KYO_RIVER = [[-206, -66, 8, 3.6], [-180, -58, 12, 3.5], [-153, -48, 14, 3.2], [-105, -28, 16, 2.7], [-73, 6, 16, 2], [-55, 40, 16, 1.2], [-52, 74, 16, 0.4], [-64, 108, 17, -0.8], [-78, 136, 19, -1.6], [-88, 168, 24, -1.6]];
const KYO_POND = [[-44, -8], [-39, 7], [-26, 15], [-8, 16], [7, 9], [9, -4], [-4, -16], [-20, -21], [-36, -19]], kyoP = ringAt(curve(KYO_POND, 5, true)), kyoR = lineAt(curve(KYO_RIVER.map(q => [q[0], q[1], q[2] / 2]), 6));
const KYO_GATES = curve([[56, -52, 7.4], [68, -40, 8.4], [86, -30, 11.5], [108, -19, 16.5], [127, -2, 22], [136, 20, 27.5], [130, 44, 33], [118, 60, 37]], 5), kyoShelf = shelf(KYO_GATES), kyoG = lineAt(KYO_GATES.map(q => [q[0], q[1]]));
const kyoHills = hills([[100, 92, 96, 40], [62, 104, 66, 34], [152, 34, 78, 30], [132, -2, 48, 17], [30, 132, 66, 25], [-168, 86, 56, 24], [-202, 26, 48, 15], [-132, 150, 54, 17], [176, 100, 70, 34]], 911), kyoCrags = spines([[[[40, 140, 24], [72, 140, 52], [100, 134, 82], [118, 127, 60], [136, 120, 72], [154, 108, 44], [174, 94, 28]], 86]], 77), KYO_STAGE = [66, 58, -12];
function kyoTop(u, v, h) {
  const rv = kyoR(u, v), west = v > -40 && u < -60 - 0.0 * v && rv < 60, w = smooth(6, 26, rv), base = KYO - (kyoR.t < 0.75 && west ? 0.6 : 0); let q = base + 0.9 * (fbm(u / 60, v / 60, 17, 3) - 0.5) * w;
  q += kyoHills(u, v) * smooth(6, 26, rv) * smooth(4, 22, kyoP(u, v)); q = max(q, kyoCrags(u, v));
  const [x, y] = local(KYO_STAGE, u, v), a = smooth(34, 21, Math.abs(x)) * smooth(34, 22, y) * smooth(-30, -18, y); if (a > 0) q = mix(q, y > 0 ? 31 : mix(31, 9, smooth(0, 17, -y)), a);
  q = kyoShelf(u, v, q, 3, 9); return q;
}
const kyoGrove = ringAt([[74, -44], [92, -36], [112, -28], [136, -22], [152, -34], [156, -58], [138, -84], [112, -96], [92, -92], [80, -74]]), kyoCells = [[[-69, -45], [-38, -14], [-7, 17], [25, 74]], [[-48, -27], [-19, 3]]], kyoW = [[[-124, -99], [-150, -128]], [[12, 34], [41, 63], [70, 92], [99, 121]]];
const KYOTO = {
  id: 'kyoto', pic: 'as-kyoto', name: 'Kyoto', at: [34.98, 136.3], bearing: 10, rim: [[0, -26, 142], [-70, 30, 116], [92, 0, 122], [102, 95, 87]], fade: 34, wob: 8, top: kyoTop, drain: true, kind: 0, wild: 0.2, thin: [0.4, 330],
  look(u, v, o) {
    green(o, [0.42, 0.60, 0.27]); const rv = kyoR(u, v); o.water = 'calm'; o.w = 0.5; if (rv < 4) { paint(o, 'gravel', 0.8); return; } const c = kyoCrags(u, v); if (c > 44 + 16 * noise(u / 16, v / 16, 31)) { o.rock = 0; paint(o, 'greywall', 0.95); }
    const [x, y] = local(KF, u, v); if ((x > -76 && x < 82 && y > -56 && y < 36 && !(x > 24 && y > 10)) || (x < -96 && y > -4 && rv > 6 && x > -156 && y < 124)) paint(o, 'town'); if (quad(u, v, [176, 4, 50, 56, 12]) < 0 || quad(u, v, [-150, 60, 50, 60, -10]) < 0) { paint(o, 'greens'); o.farm = 0; }
  },
  lakes: [{ n: 'the mirror pond', level: 6, ring: KYO_POND, isles: [[-24, -3, 4.5], [-12, -9, 3]] }],
  rivers: [{ n: 'the Kamo River', p: KYO_RIVER }],
  city: {
    at: [-20, -60], size: 2, style: 'asj_kyo', exact: true, square: null, houses: false, door: K(78, -84), roads: (u, v) => v < -150,
    streets: [...lines('minor', inF(KF, -76, -52, 82, -52), inF(KF, -76, -23, 82, -23), inF(KF, -72, -56, -72, 11), inF(KF, -41, -56, -41, 70), inF(KF, -10, -56, -10, 38), inF(KF, 21, -56, 21, 11), inF(KF, -45, 38, 22, 38), inF(KF, -129, 66, -72, 66), inF(KF, -156, 38, -95, 38), inF(KF, -156, 66, -95, 66), inF(KF, -154, 95, -92, 95), inF(KF, -126, 3, -126, 124), inF(KF, -152, 3, -152, 99)), ...lines('major', inF(KF, -52, 7, 84, 7), inF(KF, -156, 7, -105, 7)), door(inF(KF, 78, 30, 78, -84))],
  },
  instead: 190,
  build({ set, r }) {
    const A = [['kyo_row_a', 22.4, 9], ['kyo_row_b', 16.8, 9], ['kyo_machi_a', 7, 9.5], ['kyo_machi_b', 8, 9]], o = { r, gap: 0.15 }, cell = (F, [x0, x1], [y0, y1], k = A) => { pack(set, inF(F, x0, y0, x1, y0), k, o); pack(set, inF(F, x1, y1, x0, y1), k, o); };
    for (const x of kyoCells[0]) for (const y of kyoCells[1]) cell(KF, x, y, x[1] - x[0] > 30 ? [['kyo_row_c', 28, 9], ...A] : A);
    cell(KF, [-69, -45], [12, 34]); cell(KF, [-38, -14], [12, 34]); pack(set, inF(KF, 25, 12.5, 41, 12.5), A, o);
    for (const x of kyoW[0]) for (const y of kyoW[1]) if (kyoR(...K((x[0] + x[1]) / 2, y[0])) > 16) cell(KF, x, y);
    for (const [x, y] of [[-88, 78], [-88, 104]]) if (kyoR(...K(x, y)) > 14) set('kyo_machi_a', ...K(x, y), -24, { sink: 0.3 });
    const G = along(KYO_GATES.map(q => [q[0], q[1]]), 9.2, 14); for (const [u, v, t] of G) set('kyo_gates', u, v, t, { size: [0.6, 1.02, 1.02], sink: 0.5, room: 0 });
  },
  paving: [{ line: KYO_GATES.map(q => [q[0], q[1]]), from: -2.2, to: 2.2, color: '#d8c8a4', free: false }, { ring: [K(80, 8), K(92, 10), K(94, 42), K(70, 42), K(72, 34), K(80, 30)], color: '#d9cdb2', lift: 0.14 }, { ring: quadRing(62, -100, 34, 26, -24), color: '#dcd0ae', lift: 0.14, free: false },
    ...[-10, 10].map(s => ({ line: beside(curve(KYO_RIVER.slice(1, 8).map(q => [q[0], q[1]]), 6), s), from: -0.8, to: 0.8, color: '#b9b09c', free: false })), { line: beside(curve(KYO_RIVER.slice(1, 8).map(q => [q[0], q[1]]), 6), 15), from: -2, to: 2, color: '#c9c2b2' }],
  things: [
    ['kyo_pagoda', ...K(5, 23), -24, { sink: 0.2 }], ['kyo_gold', 5, 4, 12, { h: 6, sink: 0, room: 0 }], ['kyo_hall', -44, 27, 24, { size: 1.1 }], ['kyo_stage', ...KYO_STAGE, { h: 31, sink: 0.2, room: 0 }], ['kyo_shrine', 103, 66, -10, { size: 1.1 }], ['kyo_house', 88, 78, -10],
    ['kyo_torii', ...K(80, 33), -24, { sink: 0.2, room: 0 }], ['kyo_torii_b', 62, -46, -42, { sink: 0.2, room: 0, size: 0.9 }], ['kyo_shrine', 116, 63, -70, { size: 1.1 }],
    ['kyo_garden', ...K(56, 23), -24, { sink: 0.1, room: 0 }], ['kyo_hall', ...K(33, 27), -24 + 90, { size: 1, room: 0 }], ['kyo_house', ...K(50, 36), -24, { size: 0.8, room: 0 }],
    ['kyo_house', 62, -100, -24], ['jp_home_a', 78, -98, 66, { size: 0.7, tint: '#e6d6bc' }], ...wallRing('jp_wall', quadRing(62, -100, 34, 26, -24), 8, { sink: 0.1 }).filter((_, i) => i !== 2 && i !== 9),
    ['kyo_bridge', ...K(-78.5, 7), -24, { h: 'water', sink: 0, room: 0 }], ['kyo_bridge', ...K(-68, 66), -24, { h: 'water', sink: 0, room: 0, size: [0.9, 1, 1] }], ['jp_lantern', ...K(74, 26), -24], ['jp_lantern', ...K(86, 26), -24],
  ],
  trees: [...spot(['tree_sakura'], [[14, -34], [22, -30], [30, -34], [24, -40], [34, -26], [40, -34], [32, -42], [20, -24], [52, -88], [46, -96], [44, -84], [-92, -110], [-100, -104], [-84, -116], ...[[-3, 15], [-3, 31], [14, 16], [14, 31]].map(q => K(...q)), [-20, 40], [-150, 20]], 0.7, 0.95), ...spot(['tree_red_pine'], [[-46, 6], [-48, -8], [-40, 14], [-24, 21], [-8, 22], [12, -6], [6, -18], [-12, -24], [-30, -26], [-24, -3], [-12, -9], ...[[26, 18], [27, 34], [44, 14], [21.5, 28]].map(q => K(...q))], 0.45, 0.62), ...spot(['tree_momiji'], [[36, 30], [30, 36], [42, 36], [48, 32], [84, 34], [92, 36], [78, 30], [100, 42], [36, 8], [42, 14], [30, 14], [34, -104], [42, -112], [30, -114], [-102, -96], [-118, -60], [98, 30], [106, 36], [-36, 22]], 0.7, 1)],
  plant: [[6800, (u, v) => (kyoGrove(u, v) < 0 && kyoG(u, v) > 7 ? ['tree_bamboo_kyoto', 0.95] : null)], [4700, (u, v, h, rise, w) => { const [x, y] = local(KYO_STAGE, u, v); if (kyoCrags(u, v) > 62 || rise > 1.2 || kyoP(u, v) < 3 || kyoG(u, v) < 6 || (Math.abs(x) < 20 && y > -18 && y < 18) || kyoGrove(u, v) < 1) return null; if (hypot(u - 66, v - 44) < 46 && w < 0.5) return ['tree_momiji', 0.85]; if (kyoHills(u, v) > 1.5) return sow(w, 0.62, [[0.5, 'tree_oak'], [0.14, 'tree_momiji'], [0.08, 'tree_sakura'], [0.16, 'tree_red_pine'], [0.12, 'tree_birch']], 0.86); if (v < -112 || (u > 86 && v < -30)) return sow(w, 0.5, [[0.7, 'tree_oak'], [0.2, 'tree_momiji'], [0.1, 'tree_birch']], 0.85); return null; }], [900, (u, v, h, rise, w) => { const [x, y] = local(KF, u, v); return x > -70 && x < 74 && ((y > -39.5 && y < -35.5) || (y > -10 && y < -6)) ? sow(w, 0.5, [[0.7, 'tree_red_pine'], [0.3, 'tree_oak']], 0.42) : null; }]],
  fly: [
    { name: 'Through the giant red gate', kind: 'through', room: 9, sea: true, way: [[-28, -240, 70], [-6, -190, 50], [16, -140, 34], [34, -101, 24], [48.7, -68, 16.8], [62, -36, 30], [74, 8, 52], [74, 70, 82], [60, 140, 118]] },
    { name: 'Round the dark pagoda', kind: 'round', room: 9, sea: true, way: [[24, -214, 74], [40, -140, 60], [55, -61, 53], [49, -18, 51], [22, 15, 48], [-19, 28, 45], [-61, 18, 43], [-91, -13, 42], [-100, -55, 42], [-85, -96, 44], [-52, -148, 50], [-14, -206, 62]] },
  ],
};

// ==================== Shirakawa: steep thatched roofs under deep snow, a turquoise river, cedars ====================
const SHI_A = [[6, 226, 10, 14.4], [-8, 202, 11, 13.8], [-26, 172, 12, 13], [-28, 142, 13, 12], [-22, 112, 13.5, 11], [-6, 78, 14, 10], [22, 46, 14, 9], [40, 8, 14.5, 8], [32, -26, 14.5, 7.2], [16, -44, 14.5, 6.8], [5, -62, 14.5, 6.4], [-4, -82, 15, 6], [-9, -103, 15, 5.6], [-18, -126, 15.5, 5], [-38, -148, 16, 4], [-66, -164, 17, 2.4], [-94, -176, 19, 0.4], [-122, -186, 24, -1.6]], SHI_B = [[-148, 6, 10, 9.6], [-132, -14, 11.5, 9], [-108, -30, 13, 8.2], [-86, -46, 13.5, 7.4], [-70, -66, 14, 6.6], [-64, -92, 14, 5.8], [-57, -116, 14.5, 5], [-46, -137, 15, 4.4], [-37, -147, 15, 4.05]];   // under 13 m wide the river map (cells of 10 m) tears them into pools
const shiA = course(SHI_A), shiB = course(SHI_B), SHI_BR = [-9, -99, 22];
const shiNear = spines([[[[-120, -146, 20], [-140, -96, 44], [-160, -44, 60], [-176, 10, 66], [-182, 60, 62], [-172, 104, 70]], 78], [[[70, -142, 24], [120, -112, 44], [148, -60, 56], [156, 0, 60], [150, 56, 60]], 84]], 313);
const shiFar = spines([[[[-188, 108, 58], [-164, 122, 66], [-134, 138, 100], [-112, 142, 74], [-88, 138, 56], [-72, 130, 26]], 108], [[[-166, 188, 72], [-128, 206, 84], [-94, 216, 114], [-70, 224, 78], [-44, 232, 40]], 118], [[[-40, 282, 64], [6, 292, 84], [30, 286, 104], [62, 280, 78], [104, 262, 66]], 100], [[[30, 158, 14], [58, 146, 42], [92, 134, 90], [112, 126, 66], [134, 112, 62], [150, 88, 58]], 100], [[[84, 226, 66], [112, 212, 92], [136, 192, 112], [150, 166, 84]], 116]], 41);
const shiLevel = (P => (u, v) => { let a = 0, b = 0; for (const [x, y, , l] of P) { const q = (u - x) ** 2 + (v - y) ** 2 + 4, w = 1 / (q * Math.sqrt(q)); a += w * l; b += w; } return a / b; })([...curve(SHI_A, 14), ...curve(SHI_B, 14)]);   // the streams' level, carried smoothly over the whole valley
function shiTop(u, v) { const a = shiA(u, v), da = a.d - a.w, b = shiB(u, v), db = b.d - b.w, d = min(da, db), y = shiLevel(u, v), soft = smooth(6, 34, d), q = y + 1.3 + min(max(d, 0), 64) * 0.075 + 1.6 * (noise(u / 26, v / 26, 5) - 0.5) * smooth(4, 20, d); return q + (max(shiNear(u, v), shiFar(u, v)) + 1.6 * fbm(u / 30, v / 30, 8, 3) * smooth(20, 50, d)) * soft; }
const SHI_HOMES = [['shi_house_a', -20, -52, -38, 1.08], ['shi_house_a', -58, -32, -34, 1.02], ['shi_house_b', -92, -2, -30], ['shi_house_a', -6, 18, -48, 1.02], ['shi_house_b', 62, -4, 34, 0.96], ['shi_house_a', 88, -30, 32, 0.98], ['shi_house_a', 54, 50, -40, 0.98], ['shi_house_b', 74, 15, -36, 0.9], ['shi_house_b', -88, 40, -32, 0.94], ['shi_house_b', -46, 46, -40, 0.92], ['shi_house_c', -66, 64, -34], ['shi_house_b', -40, 106, -38], ['shi_house_c', -66, 92, -30], ['shi_house_a', -44, 88, -40, 0.84], ['shi_house_c', 2, 142, -34], ['shi_house_c', 34, 82, 30]];
const SHIRAKAWA = {
  id: 'shirakawa', pic: 'as-town-shirakawa', name: 'Shirakawa', at: [36.84, 136.59], bearing: 20, rim: [[0, 0, 130], [-108, 24, 126], [-76, -96, 104], [-84, 156, 128], [24, 226, 122], [90, 142, 110], [86, -10, 112], [66, -98, 94]], fade: 36, wob: 8, top: shiTop, drain: true, kind: 1, wild: 0, thin: [0.35, 260],
  look(u, v, o) { o.rock = 0; o.farm = 0; o.wood = 0; o.biome = 'snow'; o.col = [0.94, 0.965, 1]; o.c = 1; o.wild = 0; o.water = 'fujilake'; o.w = 1; paint(o, 'snowsteps'); },
  rivers: [{ n: 'the Shō River', p: SHI_A }, { n: 'the Shō River', p: SHI_B }],
  instead: 170, road: [],
  things: [
    ...SHI_HOMES.map(([k, u, v, t, s = 1]) => [k, u, v, t, { size: s, sink: 0.35 }]), ['shi_waterwheel', -6.5, -53, 52, { sink: 0.6, room: 0 }], ['shi_shed', -84, -30, -30], ['shi_shed', -44, -46, -34, { size: 0.7 }], ['shi_shed', 70, -26, 30, { size: 0.7 }], ['shi_shed', 42, 70, -34], ['shi_shed', -80, 72, 30], ['shi_shed', -30, 66, -30, { size: 0.8 }], ['shi_watch', -43, -66, 10, { sink: 0.2 }], ['shi_torii', -76, 48, 16, { sink: 0.2, room: 0 }],
    ['shi_hang', ...SHI_BR, { h: 7.4, sink: 0, room: 0 }], ['jp_bow', -112, -28, 56, { size: [0.62, 0.7, 0.7], h: 9.3, room: 0, sink: 0.2 }],
  ],
  trees: [...spot(['tree_snowbush'], [[-74, 6], [-110, -12], [-22, 42], [-30, 30], [2, -46], [24, 22], [28, -44], [70, -44], [98, -16], [48, 64], [104, -40], [76, 40], [-60, 78], [20, 70], [-78, 60], [-34, 6]], 0.75, 1), ...spot(['tree_snowfir_a', 'tree_snowfir_b'], [[54, -96], [62, -88], [70, -96], [48, -106], [60, -108], [76, -84], [84, -92], [-86, -88], [-78, -98], [-94, -78], [-84, -110], [-100, -92], [-76, -118], [98, 4], [108, -8]], 0.9, 1.15)],
  plant: [[11000, (u, v, h, rise, w) => {
    const near = shiNear(u, v), far = shiFar(u, v), g = max(near, far); if (rise > 1.6 || g < 2) return null; const [x, y] = local(SHI_BR, u, v); if (Math.abs(y) < 14 && Math.abs(x) < 50) return null;
    if (near > far) return sow(w, 0.95, [[0.62, 'tree_snowfir_a'], [0.38, 'tree_snowfir_b']], 0.96); return sow(w, 0.85 * (1 - smooth(30, 84, far)) * smooth(0.2, 0.55, noise(u / 26, v / 26, 77)), [[0.4, 'tree_snowfir_a'], [0.6, 'tree_snowfir_b']], 0.8);
  }]],
  fly: [
    { name: 'Under the hanging bridge', kind: 'under', room: 8, sea: true, way: [[-34, -270, 74], [-32, -210, 50], [-25, -156, 29], [-14, -114, 16], [-8, -95, 15.6], [2, -72, 19.5], [16, -38, 34], [25, 4, 48], [24, 54, 64], [12, 104, 88]] },
    { name: 'Between the steep roofs', kind: 'between', room: 10, sea: true, way: [[34, -240, 80], [56, -160, 60], [60, -84, 42], [44, -28, 22], [32, 20, 21], [14, 60, 25], [-8, 100, 38], [-20, 140, 60]] },
  ],
};

// Small houses on both sides of a lane, `off` metres from its middle, fronts to it.
const JHOME = [['jp_home_a', 10.7, 9.7], ['jp_home_b', 11.9, 9.7], ['jp_home_c', 10.3, 9.9], ['jp_home_d', 12.8, 10.3], ['jp_home_e', 9.9, 9.3], ['jp_home_f', 11.3, 10.3]], JTINT = ['#ffffff', '#fff0d8', '#f2dcc0', '#e8d0b0', '#f6e6d4'];
const hamlet = (set, r, P, { off = 5.2, kinds = JHOME, gap = 3, sizes = [0.82, 0.94], keep = () => true, sink = 0.5, sides = [1, -1] } = {}) => { for (const s of sides) { const L = along(P, 0.5, 0.25), n = L.length; let t = 2 + 3 * r(), last = ''; for (;;) { let k = kinds[Math.floor(r() * kinds.length)]; if (k[0] === last) k = kinds[(kinds.indexOf(k) + 1) % kinds.length]; const z = sizes[0] + (sizes[1] - sizes[0]) * r(), i = Math.round((t + k[1] * z / 2) / 0.5); if (t + k[1] * z > n * 0.5) break; const [u, v, a] = L[i], c = Math.cos(a * D), q = Math.sin(a * D), o = off + k[2] * z / 2, x = u + q * o * s, y = v - c * o * s; if (keep(x, y)) set(k[0], x, y, a + (s > 0 ? 180 : 0), { size: z, sink, room: 0.8, tint: JTINT[Math.floor(r() * 5)] }); t += k[1] * z + gap * (0.6 + 0.8 * r()); last = k[0]; } } };
const JWOOD = [[0.56, 'tree_oak'], [0.12, 'tree_maple'], [0.1, 'tree_sakura'], [0.12, 'tree_red_pine'], [0.1, 'tree_birch']], islet = (u, v, L) => { let q = -99, k = 0; for (const [a, b, r, H] of L) { const d = r - hypot(u - a, v - b) + 2.4 * (noise(u / 7, v / 7, 31) - 0.5); if (d > -24) q = max(q, coast(d, 0.8, 3, 4, 7) + (d > 0 ? H * smooth(1, r * 0.9, d) : 0)); if (d > 2) k = 1; } islet.on = k; return q; };

// ==================== Akashi: the longest bridge, the whirlpool between two shores ====================
const AKA_A = ringAt([[-280, -132], [-170, -120], [-128, -113], [-107, -103], [-97, -92], [-84, -82], [-66, -74], [-48, -67], [-30, -65], [-12, -73], [6, -77], [20, -75], [34, -64], [52, -60], [70, -65], [86, -78], [104, -91], [134, -103], [170, -113], [280, -126], [280, -270], [-280, -270]]);
const AKA_B = ringAt([[-300, -62], [-172, -54], [-150, -35], [-126, -16], [-111, 14], [-101, 50], [-76, 108], [-56, 146], [-52, 176], [-72, 215], [-110, 260], [-300, 260]]), AKA_C = ringAt([[300, -66], [174, -52], [150, -28], [128, -7], [113, 18], [101, 52], [84, 110], [62, 146], [58, 176], [80, 215], [120, 260], [300, 260]]);
const AKA_ISLES = [[42, -38, 9.5, 6], [61, -48, 8.5, 5.5], [112, -66, 10, 6], [-122, -66, 13, 7]], akaHills = hills([[-176, 16, 66, 27], [-132, 86, 58, 25], [-150, 150, 72, 34], [-98, 150, 40, 15], [-214, 80, 70, 36], [176, 16, 66, 27], [134, 86, 56, 26], [152, 150, 72, 32], [100, 152, 38, 15], [214, 80, 70, 36]], 57), akaNear = hills([[44, -118, 40, 12], [82, -104, 42, 15], [62, -110, 58, 7], [-38, -90, 30, 7], [-34, -140, 60, 12], [120, -160, 60, 14]], 58);
const akaRoads = [1, -1].map(s => shelf([[153 * s, 5, 28.3], [180 * s, 6, 27.4], [204 * s, 12, 22], [228 * s, 24, 13], [262 * s, 42, 6]])), akaA = (u, v) => -AKA_A(u, v), AKA_WAY = [[2, -205], [6, -150], [8, -112], [6, -84]], AKA_L1 = [[8, -118], [-26, -108], [-60, -104], [-92, -112], [-128, -128]], AKA_L2 = [[7, -138], [44, -146], [84, -128], [112, -112], [156, -126]];
function akaTop(u, v) {
  const a = akaA(u, v), b = -AKA_B(u, v), c = -AKA_C(u, v); let q = coast(a, 2.8, 7, 9) + akaNear(u, v) * smooth(5, 22, a) * smooth(3, 14, akaL(u, v));
  if (b > -60) q = max(q, coast(b, 3, 8, 9) + akaHills(u, v) * smooth(8, 34, b)); if (c > -60) q = max(q, coast(c, 3, 8, 9) + akaHills(u, v) * smooth(8, 34, c));
  q = max(q, islet(u, v, AKA_ISLES)); q = akaRoads[0](u, v, q, 5, 14); return akaRoads[1](u, v, q, 5, 14);
}
const akaL = (() => { const f = [AKA_WAY, AKA_L1, AKA_L2].map(p => lineAt(p)); return (u, v) => min(f[0](u, v), f[1](u, v), f[2](u, v)); })(), akaField = (u, v) => hypot((u - 58) / 1.06, v + 103) - 34;
const AKASHI = {
  id: 'akashi', pic: 'as-bridge-akashi', name: 'the Akashi Strait', at: [33.65, 134.8], bearing: 330, rim: [[0, -40, 160], [-130, 20, 112], [112, 4, 98], [0, 90, 76]], fade: 34, wob: 6, top: akaTop, drain: true, kind: 1, wild: 0.1,
  look(u, v, o) { green(o, [0.46, 0.63, 0.28]); const a = akaA(u, v), b = max(-AKA_B(u, v), -AKA_C(u, v)); if (a < 1 && b < 1) { if (hypot(u + 18, v + 42) < 52) paint(o, 'whirlpool'); else { o.water = 'deep'; o.w = 0.25; } return; } if (akaField(u, v) < 0) { paint(o, 'tearows'); o.farm = 0; } },
  instead: 210,
  paths: [{ p: AKA_WAY, w: 6, kind: 'road', lay: true }, { p: AKA_L1, w: 4.6, kind: 'road', lay: true }, { p: AKA_L2, w: 4.6, kind: 'road', lay: true }, ...[1, -1].map(s => ({ p: [[156 * s, 5], [180 * s, 6], [204 * s, 12], [228 * s, 24], [258 * s, 40]], w: 9, kind: 'road', lay: true })),
    { p: [[-196, -26], [-160, -18], [-134, 2], [-124, 26]], w: 4.4, kind: 'foot', lay: true }, { p: [[196, -24], [160, -14], [138, 6], [126, 28]], w: 4.4, kind: 'foot', lay: true }],
  build({ set, r }) {
    const k = (u, v) => akaA(u, v) > 11 && akaField(u, v) > 3 && hypot(u + 67, v + 88) > 10 && akaL(u, v) > 8, m = (u, v) => max(-AKA_B(u, v), -AKA_C(u, v)) > 13 && Math.abs(v - 5) > 13;
    hamlet(set, r, AKA_WAY.slice(1), { keep: k, sides: [-1] }); hamlet(set, r, AKA_L1, { keep: k }); hamlet(set, r, AKA_L2, { keep: k }); hamlet(set, r, [[0, -92], [-26, -86], [-52, -86], [-78, -98]], { keep: (u, v) => k(u, v), off: 3 }); hamlet(set, r, [[96, -124], [104, -104]], { keep: k });
    for (const s of [1, -1]) { hamlet(set, r, [[-196 * s, -26], [-160 * s, -18], [-134 * s, 2], [-124 * s, 26]], { keep: m, gap: 1.6 }); hamlet(set, r, [[-196 * s, -8], [-166 * s, -4], [-148 * s, 10]], { keep: m, gap: 1.6 }); }
  },
  things: [
    ['aka_bridge', 0, 5, 0, { h: 'water', sink: 0, room: 0 }], ['aka_mast', -67, -88, 0, { sink: 0.4 }], ['fuj_hut', 60, -104, 20, { size: 0.8 }], ['jp_wall_gate', -20, -124, 0],
    ...outward('pier', [[6, -78, 0, 1, [0.8, 1, 0.5], 7], [-84, -84, -0.7, 0.7, [0.9, 1, 0.5], 7], [-146, -30, 0.7, -0.7, [0.9, 1, 0.5], 8], [-128, -14, 0.8, -0.5, [0.8, 1, 0.5], 7], [148, -26, -0.7, -0.7, [0.9, 1, 0.5], 8], [130, -8, -0.8, -0.5, [0.8, 1, 0.5], 7]], { h: 'water', sink: 0, room: 0 }),
    ['ferry', 28, 34, 104, { h: 'water', size: 1.1 }], ['boat_fish_a', -8, -58, 10, { h: 'water', size: 1.1 }], ['boat_fish_b', 18, -60, 4, { h: 'water', size: 1.1 }], ['boat_fish_c', 94, -40, 20, { h: 'water', size: 1.1 }], ['boat_fish_a', 98, -14, -20, { h: 'water', size: 1.1 }], ['boat_fish_b', -112, -92, 60, { h: 'water' }], ['boat_fish_c', -98, -74, 200, { h: 'water' }], ['yacht', -40, 24, 30, { h: 'water' }], ['yacht', 28, 52, 70, { h: 'water' }], ['yacht', -14, 96, 0, { h: 'water' }], ['yacht', 40, 130, 40, { h: 'water' }], ['yacht', -30, 160, 10, { h: 'water' }], ['yacht', 10, 190, 60, { h: 'water' }], ['boat_fish_a', -136, -40, 30, { h: 'water' }], ['boat_fish_c', 140, -40, 140, { h: 'water' }], ['boat_fish_b', 128, -98, 10, { h: 'water' }],
  ],
  trees: [...spot(['tree_sakura'], [[-48, -90], [-40, -96], [-30, -92], [-52, -98], [-22, -98], [-36, -104], [-18, -92], [-60, -110], [-10, -106], [-30, -114], [-44, -112], [-2, -118], [-114, 8], [-118, 24], [-106, 40], [-130, -4], [-150, 34], [-110, 66], [-122, 84], [-94, 80], [116, 26], [126, 34], [110, 46], [134, 10], [150, 34], [112, 74], [98, 72], [92, 96], [-86, 104], [-74, 128], [76, 132]], 0.75, 1.05), ...spot(['tree_maple'], [[-140, 30], [-160, 44], [146, 48]], 0.8, 1)],
  plant: [[6300, (u, v, h, rise, w) => { const a = akaA(u, v), b = max(-AKA_B(u, v), -AKA_C(u, v)), l = akaL(u, v); if (rise > 0.9) return null; islet(u, v, AKA_ISLES); if (islet.on) return h > 0.8 ? sow(w, 0.9, [[0.7, 'tree_red_pine'], [0.3, 'tree_oak']], 0.62) : null; if (b > 14) return sow(w, akaHills(u, v) > 4 ? 0.5 : 0.1, JWOOD, 0.85); if (a > 9 && l > 6) { const f = akaField(u, v); return f < 1.5 ? null : f < 9 || (a < 24 && u < -4) ? sow(w, 0.6, LEAFY, 0.75) : sow(w, 0.12, JWOOD, 0.75); } return null; }]],
  fly: [
    { name: 'Under the great bridge', kind: 'under', room: 9, sea: true, way: [[40, -260, 80], [24, -190, 52], [8, -120, 28], [-6, -60, 13], [-8, 5, 9.6], [-4, 60, 11], [6, 130, 26], [20, 200, 50]] },
    { name: 'Low over the whirlpool', kind: 'over', room: 9, sea: true, way: [[-210, -100, 66], [-150, -84, 38], [-100, -66, 20], [-58, -50, 12], [-18, -37, 9], [24, -20, 9.4], [58, 8, 11], [74, 54, 18], [60, 106, 34], [18, 150, 54]] },
  ],
};

// ==================== Kintai: five wooden arches over a clear river mouth, a castle on the wooded hill ====================
const KIN_B = [5, -44, 19.5], KIN_R = [[300, -120], [220, -98], [178, -84], [138, -58], [104, -36], [77, -18], [48, 4], [18, 24], [-12, 42], [-40, 56], [-60, 64], [-50, 78], [-26, 88], [-6, 102], [-12, 130], [2, 190], [50, 250], [300, 250]], KIN_L = [[-30, -260], [-14, -150], [-28, -112], [-46, -92], [-60, -72], [-68, -46], [-76, -20], [-94, 2], [-122, 12], [-156, 2], [-200, -14], [-300, -20], [-300, -260]];
const kinR = ringAt(KIN_R), kinL = ringAt(KIN_L), KIN_TOP = [112, 138, 84], kinQ = beside(KIN_R.slice(2, 10), 14.4), kinQL = beside(KIN_L.slice(1, 9), -21.4), KIN_ISLES = [[-128, 74, 14, 9], [-54, 128, 12, 7], [-172, 116, 28, 17], [-100, 168, 20, 11]];
const pebble = (d, flat, wide) => (d < 0 ? SEA - 0.15 - min(8, min(-d, 16) * 0.10 + max(0, -d - 16) * 0.4) : d < wide ? SEA + 0.05 + d / wide * 2.3 : mix(SEA + 2.35, flat, smooth(wide, wide + 1.8, d)));
const kinHill = (u, v) => { const e = hypot((u - KIN_TOP[0]) / 118, (v - KIN_TOP[1]) / 108); if (e > 1) return 0; return KIN_TOP[2] * (1 - e * e) ** 1.4 * (1 + 0.10 * (noise(u / 24, v / 24, 4) - 0.5)); }, kinHill2 = hills([[236, 120, 70, 40], [30, 118, 44, 20], [-150, -120, 60, 16]], 71);
function kinTop(u, v) {
  const r = -kinR(u, v), l = -kinL(u, v); let q = r > l ? pebble(r, 6.6, 13) : pebble(l, 6.6, 20);
  if (r > 20) { q += (kinHill(u, v) + kinHill2(u, v)) * smooth(20, 40, r); const p = quad(u, v, [KIN_TOP[0], KIN_TOP[1], 34, 26, -12]); q = mix(KIN_TOP[2] + 4, q, smooth(0, 12, p)); } else if (l > 20) q += kinHill2(u, v) * smooth(34, 60, l);
  return max(q, islet(u, v, KIN_ISLES));
}
const KIN_S1 = [[204, -66], [168, -44], [132, -20], [103, -2], [74, 18], [44, 40], [16, 58], [-10, 70]], KIN_S2 = [[190, -34], [150, -8], [118, 14], [88, 34], [60, 52]], KIN_LS = [[-34, -190], [-44, -140], [-66, -112], [-91, -78], [-101, -44], [-114, -18]];
const KINTAI = {
  id: 'kintai', pic: 'as-bridge-kintai', name: 'the Kintai Bridge', at: [34.62, 130.79], bearing: 20, rim: [[0, -30, 158], [98, 88, 112], [-90, 40, 120], [104, -60, 98]], fade: 34, wob: 6, top: kinTop, drain: true, kind: 1, wild: 0.1, alone: 240,   /* the village that stood 195 m to the south found no ground beside this place: its street ran along the waterline without a house */
  look(u, v, o) { green(o, [0.42, 0.60, 0.27]); const r = -kinR(u, v), l = -kinL(u, v); if ((r > -14 && r < 14.5) || (l > -20 && l < 21.5)) { paint(o, 'gravel', r > 0 || l > 0 ? 1 : 0.6); land(o, [0.80, 0.77, 0.68]); } o.water = 'turquoise'; o.w = r < 1 && l < 1 && v < 60 ? 0.8 : 0; if (r < -10 && l < -10) quiet(o); if (r > 60 && u > 128 && v < 36 && v > 4) o.col = [0.48, 0.66, 0.30]; },
  city: {
    at: [110, 10], size: 1.6, style: 'asj_jp', exact: true, square: null, door: [226, -52], roads: (u, v) => u > 206 && v < 0,
    streets: [...lines('major', KIN_S1), ...lines('minor', KIN_S2, [[96, -8], [120, 18]], [[128, -23], [152, -4]], [[162, -48], [186, -28]], [[66, 14], [90, 36]], [[40, 36], [62, 55]], [[146, -8], [160, 14], [196, 18]], [[116, 12], [134, 34], [160, 40]], [[186, -36], [196, 20]]), door([[196, -62], [226, -52]])],
    voids: [[139, 26, 24, 20], [172, 4, 24, 20], [104, 24, 14, 14]], keep: () => false, zone: () => 'old', houses: false,
  },
  instead: 210,
  paths: [{ p: KIN_LS, w: 6.5, kind: 'road', lay: true }],
  build({ set, r }) {
    const ok = (u, v) => -kinR(u, v) > 23 && kinHill(u, v) + kinHill2(u, v) < 4, lanes = [[[96, -8], [120, 18]], [[128, -23], [152, -4]], [[162, -48], [186, -28]], [[66, 14], [90, 36]], [[40, 36], [62, 55]], [[146, -8], [160, 14], [196, 18]], [[116, 12], [134, 34], [160, 40]], [[186, -36], [196, 20]]];
    quarter(set, r, [[KIN_S1, 4], [KIN_S2, 2.4], ...lanes.map(p => [p, 2.4])], { kinds: OLDS, keep: ok, sizes: [0.86, 0.98], full: [[139, 26, 12, 24, 20], [172, 4, 14, 25, 20], [104, 26, 10, 17, 14], [84, 44, 20, 15, 14], [14, 74, 10, 14, 13], [104, 12, 24, 10, 4], [97, -4, 19, 18, 26]] });
    quarter(set, r, [[KIN_LS, 3.3, [-1]], [KIN_LS.map(([u, v]) => [u - 22, v - 8]), 1.4]], { kinds: JHOME, tints: JTINT, sizes: [0.86, 0.96], keep: (u, v) => -kinL(u, v) > 14 });
  },
  paving: [{ line: kinQ, wall: [-0.6, 7.3], at: -0.6, wide: 1.4, color: '#a7a092', cap: '#cfc8b8' }, { line: kinQL.slice().reverse(), wall: [-0.6, 7.3], at: -0.6, wide: 1.4, color: '#a7a092', cap: '#cfc8b8' }, { ring: quadRing(97, -4, 12, 12, 19.5), color: '#ddd0b2', lift: 0.18 }],
  things: [
    ['kin_bridge', ...KIN_B, { h: 'water', sink: 0, room: 0 }], ['kin_castle', KIN_TOP[0], KIN_TOP[1], -12, { size: 1.2, sink: 0.3 }], ['him_turret_b', KIN_TOP[0] + 24, KIN_TOP[1] + 2, -12, { size: 0.6, sink: 2 }], ['torii', 104, 12, 24, { size: 0.9, room: 0 }], ['kyo_hall', 139, 26, 12], ['kyo_hall', 172, 4, 14, { size: 1.05 }], ['kyo_house', 104, 26, 10, { size: 0.9 }], ['kyo_shrine', 84, 44, 20, { size: 1.1 }],
    ['kin_station', 14, 74, 10], ['cable_pylon', 58, 100, 50, { size: 0.8 }], ['jp_lantern', 88, 2, 0], ['jp_lantern', -96, -66, 0],
    ['jp_boat', -72, 14, 30, { h: 'water' }], ['jp_boat', -58, 2, 20, { h: 'water' }], ['jp_boat', -22, 24, 20, { h: 'water' }], ['jp_boat', -6, 18, 14, { h: 'water' }], ['jp_boat', 6, -106, 28, { h: 'water' }], ['jp_boat', 20, -112, 34, { h: 'water' }], ['jp_boat', 34, -118, 40, { h: 'water' }], ['jp_boat', 92, -58, 40, { h: 'water' }], ['jp_boat', 102, -66, 46, { h: 'water' }], ['jp_boat', 120, -70, 12, { h: 'water' }],
  ],
  trees: [...treesAlong(['tree_sakura'], beside(KIN_R.slice(3, 10), 19), 9.4, 0.72, 0.95).filter(q => hypot(q[1] - 96, q[2] + 6) > 14), ...treesAlong(['tree_sakura'], beside(KIN_L.slice(1, 9), -26), 8.6, 0.8, 1.05).filter(q => hypot(q[1] + 92, q[2] + 78) > 10), ...spot(['tree_red_pine'], [[-64, -100], [-72, -60], [-78, -52], [-82, -34], [-54, -110], [-96, -6], [-120, -4], [2, 66], [-20, 72], [108, -10]], 0.7, 0.9), ...spot(['tree_willow'], [[122, 30], [128, 36], [156, 12]], 0.6, 0.75), ...spot(['tree_maple'], [[118, 46], [168, 36], [190, 44]], 0.9, 1.15)],
  plant: [[5500, (u, v, h, rise, w) => { const r = -kinR(u, v), l = -kinL(u, v), H = kinHill(u, v) + kinHill2(u, v); islet(u, v, KIN_ISLES); if (islet.on) return h > 0.8 ? sow(w, 0.8, [[0.6, 'tree_oak'], [0.4, 'tree_red_pine']], 0.7) : null; if (quad(u, v, [KIN_TOP[0], KIN_TOP[1], 40, 30, -12]) < 2) return null; if (H > 3 && max(r, l) > 24) return sow(w, 0.72, [[0.62, 'tree_oak'], [0.14, 'tree_birch'], [0.12, 'tree_red_pine'], [0.06, 'tree_maple'], [0.06, 'tree_fir']], 0.95); if (r > 30 || l > 60) return sow(w, 0.1, LEAFY, 0.7); return null; }]],
  fly: [
    { name: 'Under the middle arch', kind: 'under', room: 8, sea: true, way: [[128, -230, 70], [96, -186, 46], [60, -134, 22], [24, -80, 9], [5, -44, 6.6], [-14, -8, 9], [-44, 44, 24], [-70, 100, 46], [-60, 170, 70]] },
    { name: 'Up to the white castle', kind: 'over', room: 10, sea: true, way: [[-60, -210, 60], [-10, -140, 46], [38, -70, 46], [72, 0, 64], [88, 70, 92], [94, 140, 122], [118, 210, 134], [170, 270, 130]] },
  ],
};

// ==================== Fuji: the snow cone behind its lake, the gate in the water, tea hills, the white train over the arches ====================
const FUJ_C = [-88, 205], FUJ_LAKE = [[-132, -20], [-122, 8], [-94, 30], [-58, 44], [-22, 46], [6, 34], [18, 14], [12, -4], [2, -18], [-16, -36], [-32, -56], [-54, -70], [-78, -68], [-98, -54], [-118, -38]], fujP = ringAt(curve(FUJ_LAKE, 5, true));
const FUJ_SEA = [[52, -260], [62, -170], [64, -130], [74, -100], [90, -78], [91, -60], [80, -44], [80, -22], [96, -4], [124, 6], [152, 8], [174, 18], [172, 36], [152, 48], [142, 74], [140, 110], [150, 160], [158, 240], [-300, 300], [-300, -260]], fujS = ringAt(FUJ_SEA);
const fujCone = (u, v) => { const e = hypot(u - FUJ_C[0], v - FUJ_C[1]) / 134; if (e > 1) return 0; const w = Math.atan2(v - FUJ_C[1], u - FUJ_C[0]), rib = 1 + 0.10 * (noise(w * 5.2 + 9, e * 1.4, 3) - 0.5) * smooth(0.10, 0.4, e); return min(116 * (1 - e) ** 1.28 * rib, 103 + 2.5 * noise(u / 6, v / 6, 9)); };
const FUJ_RAIL = curve([[-176, -190, 17], [-138, -158, 17], [-98, -126, 16.4], [-62, -100, 16], [-36, -81, 16], [8, -45, 16], [56, -5, 16], [78, 14, 16], [96, 34, 16], [108, 62, 15.5], [112, 96, 14.5], [108, 140, 13.5]], 5), fujRail = shelf(FUJ_RAIL), fujR = lineAt(FUJ_RAIL.map(q => [q[0], q[1]])), FUJ_ARCH = [[-36, -81], [56, -5]];
const fujHills = hills([[32, 16, 30, 15], [70, 40, 40, 15], [100, 76, 44, 12], [-168, 60, 74, 26], [-190, -30, 60, 24], [-150, 18, 34, 10], [70, 90, 60, 14]], 191), fujTea = hills([[-118, -112, 74, 17], [-62, -152, 74, 15], [-12, -120, 40, 8], [-34, -98, 24, 7], [-176, -96, 60, 18], [16, -156, 50, 10]], 192);
function fujTop(u, v) {
  const s = -fujS(u, v), p = fujP(u, v), away = smooth(3, 26, p); let q = coast(s, 6.6, 10, 9, 12);
  if (s > 0) { const e = quad(u, v, [32, 15, 17, 17, 14]); let g = fujCone(u, v) + max(fujHills(u, v), fujTea(u, v)); g = mix(15, g, smooth(0, 10, e)); q += g * away * smooth(10, 32, s) + 0.8 * (noise(u / 30, v / 30, 6) - 0.5) * away; const a = FUJ_ARCH, on = (u - a[0][0]) * 0.771 + (v - a[0][1]) * 0.637; if (on < 0 || on > 119) q = fujRail(u, v, q, 3.4, 8); }
  return q;
}
const FUJ_LANE = [[-10, -96], [8, -84], [26, -70], [40, -52], [58, -34]], fujV = lineAt(FUJ_LANE), fujField = (u, v) => v < -64 && u < 24 && fujP(u, v) > 9 && !(u > -20 && v > -104) && fujR(u, v) > 5, FUJ_TRACKS = [[[-190, -74], [-140, -86], [-104, -78], [-84, -96], [-50, -112], [-20, -108], [-10, -96]], [[-84, -96], [-104, -136], [-96, -190]], [[-50, -112], [-40, -150], [-50, -200]], [[-20, -108], [6, -130], [16, -180]]], fujT = (f => (u, v) => min(...f.map(g => g(u, v))))(FUJ_TRACKS.map(p => lineAt(p)));
const FUJI = {
  id: 'fuji', pic: 'as-nat-fuji', name: 'Mount Fuji', at: [35.58, 138.5], bearing: 25, rim: [[-20, -40, 146], [104, -58, 92], [-86, 196, 130], [40, 40, 116], [-90, 60, 116]], fade: 34, wob: 4, top: fujTop, dry: [[-20, -40, 158.4], [104, -58, 104.4], [-86, 196, 142.4], [40, 40, 128.4], [-90, 60, 128.4], [-101, 346, 50], [-114, 398, 58], [-126, 462, 60], [72, 186, 58]],   // the rim, and the last metres of the Shinano (to the sea) and of the Tone (to Tokyo's rim): both would begin on dry land here
  kind: 0, wild: 0, thin: [0.5, 260],
  look(u, v, o) {
    green(o, [0.40, 0.58, 0.27]); const s = -fujS(u, v), c = fujCone(u, v), p = fujP(u, v); o.water = p < 6 ? 'fujilake' : 'turquoise'; o.w = p < 6 ? 0.95 : 0.35; if (s < 12) return; if (c > 9) { paint(o, 'fujisan'); o.farm = 0; o.wood = 0; return; }
    if (fujField(u, v) && fujT(u, v) > 2.4) { paint(o, 'tearows'); o.farm = 0; } else if (fujField(u, v)) land(o, [0.80, 0.66, 0.45]); else if (quad(u, v, [118, 44, 40, 30, 20]) < 0) paint(o, 'greens');
  },
  lakes: [{ n: 'Lake Kawaguchi', level: 5.4, ring: FUJ_LAKE }],
  instead: 200,
  paths: [{ p: FUJ_RAIL.filter((_, i) => i % 3 === 0).map(q => [q[0], q[1]]).filter(q => (q[0] - 56) * 0.771 + (q[1] + 5) * 0.637 > -2), w: 4.4, kind: 'rail', lay: true }, { p: FUJ_RAIL.filter((_, i) => i % 3 === 0).map(q => [q[0], q[1]]).filter(q => (q[0] + 36) * 0.771 + (q[1] + 81) * 0.637 < 2), w: 4.4, kind: 'rail', lay: true }, { p: FUJ_LANE, w: 4, kind: 'foot', lay: true }, ...FUJ_TRACKS.map(p => ({ p, w: 3.6, kind: 'dirt', lay: true }))],
  build({ set, r }) {
    const k = (u, v) => fujR(u, v) > 10 && -fujS(u, v) > 20;
    quarter(set, r, [[FUJ_LANE, 2], [[[34, -92], [48, -74], [66, -50], [74, -34]], 1.4], [[[22, -10], [4, -27], [-16, -48]], 1.2, [1]], [[[8, -84], [24, -96], [34, -92]], 1.4]], { kinds: [['fuj_farm', 11.4, 13.5], ['kyo_machi_b', 9.3, 11.5], ['jp_home_d', 12.8, 10.3], ['fuj_farm_b', 9.8, 11], ['jp_home_a', 10.7, 9.7]], tints: JTINT, keep: (u, v) => k(u, v) && fujP(u, v) > 7, sizes: [0.8, 0.92], gap: 1.6 });
  },
  things: [
    ['its_gate', -54, -46, 0, { h: 5.4, sink: 0, size: 0.92, room: 0 }], ['jp_pagoda_red', 32, 15, 14, { sink: 0.2 }], ...rails('jp_arches', FUJ_ARCH, 29.85, { h: -4, sink: 0, room: 0 }), ...trainOn(FUJ_RAIL.map(q => [q[0], q[1]]), 214, 5, 16.2, true),
    ['fuj_hut', -104, -70, 20], ['fuj_hut', -36, -104, -30], ['fuj_hut', -128, -128, 40], ...[[-118, -84], [-90, -88], [-76, -94], [-34, -94], [-78, -122], [-94, -112], [-10, -118], [-136, -104]].map(([u, v], i) => ['fuj_fan', u, v, i * 40, { sink: 0.2, room: 0 }]),
    ['jp_lantern', 20, 2, 20], ['jp_lantern', 28, -2, 20], ['tree_boulders', 90, -66, 0, { size: 1.6, room: 0 }], ['tree_boulders', 96, -70, 60, { size: 1.8, h: SEA - 0.4, room: 0 }], ['tree_boulders', 100, -60, 120, { size: 1.4, h: SEA - 0.5, room: 0 }], ['tree_boulders', 86, -52, 200, { size: 1.3, room: 0 }],
  ],
  trees: [...spot(['tree_sakura'], [[12, 8], [16, -2], [24, -6], [36, -4], [46, 2], [50, 12], [48, 24], [14, 20], [20, 30], [44, 32], [54, 20], [6, 40], [-10, 52], [-40, 54], [-66, 50], [-92, 40], [-112, 24], [-126, 10], [-112, -54], [-94, -68], [-20, -52], [10, -72], [30, -84], [44, -60], [18, -56], [56, -20], [66, -20], [34, -40]], 0.7, 1), ...spot(['tree_maple'], [[-104, -62], [-134, 14], [-140, 6]], 0.7, 0.95), ...spot(['tree_red_pine'], [[-8, -40], [2, -28], [70, -34], [76, -90], [68, -104], [62, -120], [58, -140]], 0.8, 1)],
  plant: [[6900, (u, v, h, rise, w) => {
    const s = -fujS(u, v), c = fujCone(u, v), p = fujP(u, v); if (s < 12 || p < 4 || fujR(u, v) < 6 || rise > 0.9 || quad(u, v, [32, 15, 20, 20, 14]) < 1 || fujV(u, v) < 4) return null; if (c > 13) return null; if (s < 30 && u > 40 && v < 60) return sow(w, 0.6, [[1, 'tree_red_pine']], 0.9);
    if (c > 5) return sow(w, 0.5 * (1 - smooth(5, 13, c)), [[0.5, 'tree_fir'], [0.3, 'tree_oak'], [0.2, 'tree_birch']], 0.8); if (fujField(u, v)) return null; if (fujHills(u, v) > 1.5 || v > 40 || u < -130) return sow(w, 0.6, [[0.56, 'tree_oak'], [0.24, 'tree_fir'], [0.1, 'tree_birch'], [0.1, 'tree_maple']], 0.85); return p < 9 ? sow(w, 0.25, LEAFY, 0.6) : sow(w, 0.05, LEAFY, 0.65);
  }]],
  fly: [
    { name: 'Through the gate in the lake', kind: 'through', room: 9, sea: true, way: [[-60, -260, 76], [-58, -190, 58], [-56, -124, 39], [-54, -80, 22], [-54, -46, 15], [-50, 0, 17.5], [-30, 50, 32], [14, 90, 48], [70, 130, 64]] },
    { name: 'Round the snow cone', kind: 'round', room: 14, sea: true, way: [[60, 40, 80], [40, 110, 84], [30, 190, 88], [0, 270, 92], [-70, 316, 94], [-150, 300, 94], [-200, 230, 92], [-196, 140, 88], [-150, 70, 80], [-90, 30, 60]] },
  ],
};

// ==================== Itsukushima: the red gate in the sea, the shrine on stilts, the steep green island ====================
const ITS_RING = [[-116, 34], [-102, 18], [-74, 18], [-40, 26], [0, 27], [40, 25], [66, 18], [92, 8], [116, 8], [134, 16], [134, 34], [138, 60], [132, 104], [106, 154], [60, 192], [0, 206], [-56, 196], [-102, 156], [-130, 104], [-132, 62]], itsI = ringAt(curve(ITS_RING, 6, true)), itsQuay = ringAt([[70, 26], [74, 7], [92, 3], [122, 3], [134, 14], [128, 34], [92, 36]]);
const itsMount = (u, v) => { const e = Math.sqrt((hypot(u, (v - 120) * 1.16) / 118) ** 2 + 0.0016), a = e < 1 ? 106 * (1 - e) ** 1.08 : 0; return a * (1 + 0.16 * (noise(u / 22, v / 22, 14) - 0.5)); }, itsSide = hills([[-68, 106, 66, 40], [70, 106, 66, 38]], 61), ITS_FAR = [[-196, 96, 20, 15], [196, 120, 0, 0]];
function itsTop(u, v) { const d = -itsI(u, v), m = max(itsMount(u, v), itsSide(u, v)); let q = coast(d, 3, 7, 9) + m * smooth(6, 34, d); const p = quad(u, v, [62, 58, 26, 24, 0]); if (d > 8) q = mix(13, q, smooth(0, 12, p)); const k = -itsQuay(u, v); if (k > -6) q = max(q, quay(k, 2.4)); return max(q, islet(u, v, [ITS_FAR[0]])); }
const itsWalk = (u0, v0, u1, v1) => rails('its_walk', [[u0, v0], [u1, v1]], 11.9, { h: SEA, sink: 0, room: 0 });
const ITSUKUSHIMA = {
  id: 'itsukushima', pic: 'as-geo-itsukushima', name: 'Itsukushima', at: [34.1, 132.75], bearing: 350, rim: [[0, -20, 152], [0, 66, 138], [36, 118, 122], [0, 140, 116]], fade: 24, wob: 6, top: itsTop, drain: true, kind: 0, wild: 0,
  look(u, v, o) { green(o, [0.34, 0.52, 0.27]); const d = -itsI(u, v); if (d < 0) { o.water = 'deep'; o.w = 0.12; quiet(o); return; } if (-itsQuay(u, v) > 0) { paint(o, 'slabs'); return; } if (d > 26) { o.col = [0.24, 0.42, 0.26]; o.c = 1; } },
  instead: 190, road: [],
  things: [
    ['its_gate', 2, -82, 0, { h: 'water', sink: 0, room: 0 }], ['its_hall', 0, 9, 0, { h: SEA, sink: 0, room: 0 }], ['its_hall_b', -50, 8, 16, { h: SEA, sink: 0, room: 0 }], ['its_hall_b', 42, 10, -8, { h: SEA, sink: 0, room: 0, size: 0.84 }], ['its_stage', 0, -13, 0, { h: SEA, sink: 0, room: 0 }],
    ...itsWalk(-94, -12, -34, -12), ...itsWalk(-34, -12, -34, 0), ...itsWalk(22, -9, 82, -9), ...itsWalk(-94, -12, -94, 12), ...itsWalk(82, -9, 82, 3), ...itsWalk(-30, 2, -18, 2), ...itsWalk(16, 2, 28, 2), ['jp_pagoda_red', 62, 58, 0, { sink: 0.2 }],
    ['jp_bow', 96, -6, -52, { h: SEA + 2.4, sink: 0.4, room: 0, size: 0.8 }], ['jp_bow', 132, -4, 118, { h: SEA + 2.4, sink: 0.4, room: 0, size: 0.8 }], ['pier', 114, -14, 90, { h: 'water', sink: 0, size: [1, 1, 1], room: 0 }], ['kyo_shrine', 114, 24, 0], ['jp_home_d', 96, 26, 0, { size: 0.9 }], ['kyo_shrine', 80, 30, -10, { size: 0.9 }], ['jp_lantern', -20, 30, 0], ['jp_lantern', 20, 30, 0], ['jp_lantern', 104, 10, 0], ['jp_lantern', 124, 12, 0],
    ...[-1, 1].flatMap(s => [[88, -82], [86, -61], [84, -42]].flatMap(([u, v], i) => [-1, 0, 1].map(k => ['its_raft', s * u + k * 15.4, v + s * k * -1.6, s * -6, { h: 'water', sink: 0, room: 0 }]))),
    ['ferry', -126, -56, 24, { h: 'water', size: 0.8 }], ['ferry', 126, -58, -30, { h: 'water', size: 0.8 }], ['ferry', 48, -28, 112, { h: 'water', size: 0.6 }], ['jp_boat', -30, -30, 70, { h: 'water', size: 0.8 }], ['jp_boat', -42, -31, 66, { h: 'water', size: 0.8 }], ['yacht', -118, 6, 30, { h: 'water', size: 0.8 }], ['yacht', 160, 0, 50, { h: 'water', size: 0.8 }],
    ...[[-92, 74, 12], [-62, 70, 9], [-40, 62, 10], [-30, 84, 12], [-52, 100, 13], [-14, 74, 9], [16, 82, 12], [34, 70, 9], [24, 100, 13], [84, 74, 11], [104, 80, 12], [-12, 116, 12], [4, 119, 10], [-72, 96, 10], [44, 92, 11], [-24, 100, 9]].map(([u, v, s], i) => [i % 2 ? 'rock_granite_a' : 'rock_granite_b', u, v, i * 73, { size: s / 12, sink: 2, room: 0 }]),
  ],
  trees: [...spot(['tree_sakura'], [[-88, 30], [-80, 26], [-72, 32], [-64, 28], [-74, 38], [-100, 36], [-30, 34], [-22, 38], [28, 36], [46, 40], [78, 42], [88, 46], [98, 40], [106, 42], [116, 44], [126, 36], [134, 44]], 0.85, 1.1)],
  plant: [[6400, (u, v, h, rise, w) => { const d = -itsI(u, v); if (d < 13 || quad(u, v, [62, 58, 26, 24, 0]) < 1 || -itsQuay(u, v) > -3 || rise > 2.2) return null; return d < 34 ? sow(w, 0.8, [[0.7, 'tree_oak'], [0.3, 'tree_birch']], 0.8) : sow(w, 0.8, [[0.3, 'tree_oak'], [0.52, 'tree_fir'], [0.18, 'tree_red_pine']], 0.8); }]],
  fly: [
    { name: 'Through the gate in the sea', kind: 'through', room: 9, sea: true, way: [[0, -270, 66], [1, -200, 36], [2, -140, 17], [2, -82, 9.4], [6, -44, 16], [30, 0, 33], [80, 26, 50], [150, 30, 62], [220, 10, 70]] },
    { name: 'Round the island mountain', kind: 'round', room: 14, sea: true, way: [[-60, -160, 50], [40, -100, 46], [130, -30, 44], [176, 60, 46], [160, 150, 52], [100, 214, 62], [20, 244, 78]] },
  ],
};

// ==================== Himeji: the white castle on its hill, moats and gardens, the town before it, the long viaduct ====================
const band = (L, w) => [...beside(L, w / 2), ...beside(L, -w / 2).reverse()], HIM = 6, HIM_K = [-2, 90];   // a moat: the outline of a line w metres wide
const HIM_UP = [[-54, 52], [-30, 44], [34, 42], [54, 56], [58, 92], [46, 122], [8, 136], [-40, 130], [-62, 100]], HIM_LOW = [[-152, 22], [-112, 8], [-70, 16], [-56, 44], [-64, 92], [-104, 108], [-148, 78]], himU = ringAt(HIM_UP), himL = ringAt(HIM_LOW);
const HIM_M1 = curve([[-176, 84], [-180, 30], [-164, 2], [-128, -10], [-92, -10], [-58, 2], [-38, 24], [-14, 30]], 6), HIM_M2 = curve([[22, 28], [48, 26], [72, 40], [80, 76], [74, 116], [48, 148], [10, 160], [-40, 156]], 6), himM1 = lineAt(HIM_M1), himM2 = lineAt(HIM_M2), HIM_POND = [[104, 44], [122, 38], [138, 48], [140, 66], [126, 76], [108, 72], [98, 58]], himP = ringAt(curve(HIM_POND, 5, true));
const HIM_RAIL = curve([[-262, -118], [-190, -104], [-116, -86], [-54, -68], [0, -58], [48, -48], [92, -28], [130, 4], [154, 48], [162, 100], [158, 150], [150, 230]], 6), himR = lineAt(HIM_RAIL), himHills = hills([[-118, 146, 60, 20], [-60, 186, 60, 18], [20, 196, 70, 22], [92, 176, 50, 14], [-188, 120, 50, 16]], 88);
function himTop(u, v) {
  let q = HIM + 0.6 * (noise(u / 40, v / 40, 9) - 0.5); q += himHills(u, v) * smooth(12, 30, min(himM1(u, v), himM2(u, v))); const l = -himL(u, v), a = -himU(u, v), m = min(himM1(u, v), himM2(u, v));
  if (l > -12) q = max(q, mix(HIM, 12.5, smooth(-3, 1.5, l))); if (a > -30) q = max(q, HIM + (a < 0 ? 7 * smooth(-30, -3, a) * smooth(10, 22, m) : 0), mix(HIM, 22, smooth(-3, 1.5, a)));
  return q;
}
const himRing = (P, h) => wallRing('himeji_wall', P, 14, { h, sink: 0 }), HIM_AVE = [[4, -196], [4, -120], [4, -58], [4, 12]];
const HIMEJI = {
  id: 'himeji', pic: 'as-geo-himeji', name: 'Himeji', at: [35.35, 134.2], bearing: 350, rim: [[0, -20, 156], [-90, 40, 122], [60, 50, 124], [0, 90, 106]], fade: 34, wob: 6, top: himTop, drain: true, kind: 1, wild: 0.1,
  look(u, v, o) { green(o, [0.46, 0.63, 0.29]); o.water = 'calm'; o.w = 0.85; if (v < 22 && u > -96 && u < 134 && himR(u, v) > 0 && himM1(u, v) > 10 && himM2(u, v) > 10) { paint(o, 'town'); return; } if (himL(u, v) < 0 || himU(u, v) < 0) { paint(o, 'lawn'); return; } if (u > 84 && himP(u, v) < 30) paint(o, 'lawn'); },
  lakes: [{ n: 'the castle moat', level: 4, ring: band(HIM_M1, 14), round: false }, { n: 'the castle moat', level: 4, ring: band(HIM_M2, 14), round: false }, { n: 'the garden pond', level: 4.6, ring: HIM_POND, isles: [[120, 56, 4]] }],
  city: {
    at: [10, -60], size: 2, style: 'asj_him', exact: true, square: null, door: [4, -196], roads: (u, v) => v < -158,
    streets: [...lines('main', HIM_AVE.slice(1)), ...lines('minor', [[-86, -148], [-86, -20]], [[-54, -160], [-54, -16]], [[62, -160], [62, 10]], [[94, -150], [94, 8]], [[126, -140], [126, -30]], [[-90, -132], [130, -132]], [[-90, -104], [130, -104]], [[-90, -30], [98, -30]], [[-58, -8], [98, 2]], [[-90, -78], [130, -78]]), { p: HIM_AVE.slice(0, 2), cls: 'main', open: true }],
    keep: (u, v) => v > -166 && Math.abs(u - 4) > 12 && himR(u, v) > 9 && himM1(u, v) > 11 && himM2(u, v) > 11 && himL(u, v) > 6 && himU(u, v) > 14 && himP(u, v) > 8, zone: (u, v) => (u > 14 && u < 62 && v > -6 ? 'old' : Math.abs(u) < 66 ? 'mid' : 'homes'),
  },
  instead: 200,
  build({ set, up }) {
    for (const [u, v, t] of along(HIM_RAIL, 29.6, 6.6)) { const low = up(u, v) < HIM - 1.5, k = low ? 1.5 : 1.14; set('jp_arches', u, v, t, { h: HIM + 21 - 20 * k, sink: 0, room: 0, size: [1.03, k, 1] }); }   // an arch stands across the avenue; tall piers where the land falls away
  },
  paving: [{ ring: [[-12, 8], [20, 8], [22, 30], [-14, 30]], color: '#ddd3bd', lift: 0.16 }, ...[-9.4, 9.4].map(o => ({ line: [[4 + o, -130], [4 + o, 10]], from: -2.2, to: 2.2, color: '#dcd3c2', free: false }))],
  things: [
    ['him_keep', ...HIM_K, 0, { h: 22, sink: 0, size: 1.3, room: 0 }], ['him_turret_a', -37, 100, 0, { h: 22, sink: 0.3, room: 0 }], ['him_turret_b', -34, 74, 0, { h: 22, sink: 0.3, room: 0 }], ['him_turret_b', 36, 108, 0, { h: 22, sink: 0.3, room: 0 }],
    ...himRing(HIM_UP, 22), ...himRing(HIM_LOW, 12.5), ['him_turret_b', -148, 24, -20, { h: 12.5, sink: 0.5, room: 0 }], ['him_turret_b', -110, 12, -10, { h: 12.5, sink: 0.5, room: 0 }], ['him_turret_b', -72, 22, 10, { h: 12.5, sink: 0.5, room: 0, size: 0.8 }], ['him_gate', 4, 39, 0, { sink: 0.3, room: 0 }], ['him_gate', -46, 50, 40, { h: 12.5, sink: 0.4, room: 0 }], ['him_redgate', -112, 142, 14, { sink: 0.4, size: 1.1 }],
    ['kyo_bridge', -108, -10, 90, { size: [0.6, 1, 0.8], h: 2.6, sink: 0, room: 0 }], ['jp_bow', 78, 58, 14, { h: HIM, sink: 0.4, room: 0, size: 0.8 }], ['kyo_shrine', 120, 84, 10], ['kyo_house', 98, 36, -30], ...trainOn(HIM_RAIL, 168, 6, HIM + 21, true),
    ['jp_boat', -150, -8, 20, { h: 'water', size: 0.7 }], ['jp_boat', -176, 50, 80, { h: 'water', size: 0.7 }], ['jp_boat', 78, 84, 84, { h: 'water', size: 0.7 }],
  ],
  trees: [...treesAlong(['tree_sakura'], [...HIM_LOW, HIM_LOW[0]].map(([u, v]) => [mix(-104, u, 0.84), mix(56, v, 0.82)]), 11, 0.72, 0.95), ...treesAlong(['tree_sakura', 'tree_sakura', 'tree_oak'], HIM_UP.map(([u, v]) => [mix(0, u, 0.84), mix(88, v, 0.82)]), 10, 0.62, 0.82), ...treesAlong(['tree_sakura', 'tree_sakura', 'tree_oak'], beside(HIM_M1, -13).slice(3), 9, 0.7, 0.95), ...treesAlong(['tree_sakura', 'tree_oak', 'tree_sakura'], beside(HIM_M2, -13), 10, 0.7, 0.95), ...treesAlong(['tree_sakura', 'tree_oak'], [...HIM_POND, HIM_POND[0]].map(([u, v]) => [mix(119, u, 1.34), mix(57, v, 1.42)]), 10, 0.7, 0.95).filter(q => himR(q[1], q[2]) > 7), ...treesAlong(['tree_oak', 'tree_birch'], [[-5.4, -128], [-5.4, 6]], 14, 0.42, 0.5), ...treesAlong(['tree_birch', 'tree_oak'], [[13.4, -128], [13.4, 6]], 14, 0.42, 0.5)],
  plant: [[5200, (u, v, h, rise, w) => { const l = himL(u, v), a = himU(u, v), m = min(himM1(u, v), himM2(u, v)); if (himR(u, v) < 8 || himP(u, v) < 4 || m < 9.5 || rise > 0.8) return null; if (himHills(u, v) > 2) return sow(w, 0.6, JWOOD, 0.88); if (a > 4 && a < 22 && v > 40) return sow(w, 0.45, [[0.6, 'tree_oak'], [0.4, 'tree_sakura']], 0.7); if (l < -10) return sow(w, 0.12, [[0.5, 'tree_oak'], [0.5, 'tree_red_pine']], 0.7); if (l > 5 && u < -60 && v > 0) return sow(w, 0.18, JWOOD, 0.8); if (u > 84 && v > 10) return sow(w, 0.26, [[0.5, 'tree_oak'], [0.35, 'tree_sakura'], [0.15, 'tree_red_pine']], 0.75); return null; }]],
  fly: [
    { name: 'Under the railway viaduct', kind: 'under', room: 9, sea: true, way: [[4, -290, 74], [4, -210, 50], [4, -150, 27], [4, -100, 15.4], [4, -57, 13.9], [4, -34, 15.2], [6, -10, 22], [20, 18, 36], [58, 60, 54], [104, 110, 68], [140, 180, 80]] },
    { name: 'Round the white keep', kind: 'round', room: 10, sea: true, way: [[-170, -140, 72], [-88, -86, 64], [8, -26, 60], [84, 28, 58], [114, 104, 60], [70, 178, 62], [-14, 200, 64], [-94, 158, 64], [-126, 76, 66], [-116, -20, 70]] },
  ],
};

// ==================== Seoul: the palace, the wide river with its fountain bridge, the tower on the green hill, the roofs of the old quarter ====================
const SR = [[-46, -230], [-48, -150], [-52, -112], [-60, -84], [-71, -50], [-84, -14], [-106, 14], [-142, 34], [-200, 56], [-268, 66]], SL = [[-268, 44], [-226, 36], [-182, 22], [-152, 2], [-132, -22], [-118, -60], [-116, -90], [-120, -120], [-130, -160], [-140, -230]], seoW = ringAt([...SR, ...SL]);
const PF = [-10, -78, 40], Q = (x, y) => at(PF, x, y), seoP = (u, v) => { const [x, y] = local(PF, u, v); return max(Math.abs(x) - 44, y - 62, -33 - y); }, SEO = 6, SEO_BR = [-101, -44, 26.5], seoRamp = shelf([[...at(SEO_BR, 73), 18.2], [...at(SEO_BR, 92), 14.6], [...at(SEO_BR, 112), 11], [...at(SEO_BR, 134), 7.4], [...at(SEO_BR, 150), 6.2]]), seoRampL = shelf([[...at(SEO_BR, -73), 18.2], [...at(SEO_BR, -94), 13.5], [...at(SEO_BR, -120), 8], [...at(SEO_BR, -140), 6]]);
const SEO_ST = [[4, 0, 6, 4.6], [12, -16, 8, 4.2], [23, -32, 9.5, 3.8], [28, -52, 10, 3.4], [31, -70, 10, 3], [45, -87, 10, 2.6], [58, -106, 10, 2], [56, -128, 10, 1.4], [30, -146, 10, 0.6], [-10, -152, 10, -0.6], [-46, -150, 12, -1.6], [-70, -150, 14, -1.6]], seoS = lineAt(curve(SEO_ST.map(q => [q[0], q[1], q[2] / 2]), 6));
const seoHill = hills([[26, 76, 64, 38]], 23), seoBack = hills([[-120, 142, 90, 34], [-30, 176, 80, 28], [-196, 120, 70, 26], [44, 196, 80, 24]], 24), seoRock = crags([[-122, 142, 48, 80, 0.9], [-150, 130, 32, 56], [-96, 150, 30, 54], [-20, 192, 46, 66], [22, 200, 38, 56]], 25);
function seoTop(u, v) { const w = seoW(u, v); let q = coast(w, SEO, 6, 10, 8); if (w > 0) { q += (seoHill(u, v) + max(seoBack(u, v), 0)) * smooth(10, 40, w); q = max(q, seoRock(u, v)); q = seoRamp(u, v, q, 6, 7); q = seoRampL(u, v, q, 6, 7); q += 0.7 * (noise(u / 34, v / 34, 3) - 0.5) * smooth(14, 30, w) * smooth(2, 14, seoP(u, v)); } return q; }
const SEO_HANOK = ringAt([[12, -14], [24, 6], [50, 14], [82, 6], [97, 0], [97, -32], [88, -64], [70, -94], [54, -92], [40, -70], [33, -44]]), SEO_BANK = [[-34, -150], [-38, -112], [-46, -78], [-57, -44], [-66, -14], [-84, 22], [-116, 46], [-168, 70]], seoB = lineAt(SEO_BANK), SEO_WALL = [[-166, 92], [-140, 112], [-110, 116], [-84, 128], [-58, 152], [-24, 160], [10, 176]];
const WK = { sink: 0.2, room: 0, size: [1, 0.72, 0.72] };   // the palace's covered walks, low enough to look over them into the yards
const SEO_LOOP = [at(SEO_BR, -141), [-239, -90], [-241, -62], [-226, -32], [-200, -12], [-178, -18], [-168, -40], [-180, -60], [-206, -70], at(SEO_BR, -141)];   // the left bank's road: round its blocks and back to the bridge
const SEOUL = {
  id: 'seoul', pic: 'as-seoul', name: 'Seoul', at: [37.5, 127.1], bearing: 20, rim: [[0, -30, 165], [-90, 50, 132], [90, 20, 130], [-40, 120, 92], [-196, -56, 100], [-180, -112, 84]], fade: 34, wob: 6, top: seoTop, drain: true, kind: 0, wild: 0.1,
  look(u, v, o) {
    green(o, [0.45, 0.63, 0.29]); const w = seoW(u, v); o.water = 'deep'; o.w = 0.4; if (w < 2) return; if (seoRock(u, v) > 20) { paint(o, 'granite', 0.9); return; } if (seoP(u, v) < -0.5) { land(o, [0.87, 0.77, 0.56]); paint(o, 'yard', 0.55); return; }
    if (w < 20 || seoS(u, v) < 6 || seoHill(u, v) > 1 || seoBack(u, v) > 2) return; if (SEO_HANOK(u, v) < 2 || u > 30 || (v > 0 && u < 0)) paint(o, 'town');
  },
  rivers: [{ n: 'the Cheonggyecheon', p: SEO_ST }],
  city: {
    at: [40, -20], size: 2.2, style: 'asj_seo', exact: true, square: null, door: [226, -50], roads: u => u > 206,
    streets: [
      ...lines('main', SEO_BANK, [[24, 18], [44, 22], [70, 18], [98, 4], [104, -30], [96, -64], [78, -98], [62, -130]], [[92, -72], [130, -70], [170, -62], [206, -54]]),
      ...lines('major', [[100, -8], [150, 2], [206, 8]], [[70, 14], [84, 44], [92, 84], [88, 124]], [[-62, -24], [-40, 14], [-30, 42], [-40, 84]], [[66, -124], [104, -118], [150, -112], [196, -104]], [[186, -108], [184, -56], [188, 10], [180, 56]]),
      ...lines('minor', [[88, 60], [130, 62], [184, 54]], [[86, 100], [124, 98], [160, 88]], [[130, 0], [130, 62], [124, 100]], [[158, 0], [160, 58], [156, 90]], [[-80, 14], [-56, 36], [-34, 40]], [[-108, 40], [-80, 66], [-40, 74]], [[-62, 32], [-84, 70]], [[142, -72], [146, -30], [148, 4]], [[126, -72], [122, -96], [124, -120]], [[158, -66], [156, -90], [158, -114]], [[70, -118], [92, -96], [126, -94], [186, -84]], [[102, -36], [146, -32], [186, -28]]),
      door([[200, -55], [226, -50]]),
    ],
    voids: [[118, -10, 56, 32, -8], [142, 24, 30, 30], [26, 76, 90, 90]], keep: (u, v) => seoW(u, v) > 17 && seoP(u, v) > 8 && SEO_HANOK(u, v) > 2 && seoS(u, v) > 5 && seoHill(u, v) < 1.5 && seoBack(u, v) < 4 && (seoRamp(u, v, 0) === 0) && !(u > 84 && v < -26) && !(u < 60 && v < -60) && !(u < 34 && v < 18 && u > -30), zone: (u, v) => (u < 0 ? 'mid' : v < -40 && u < 150 ? 'low' : 'high'),
  },
  instead: 210,
  paths: [{ p: [at(SEO_BR, 76), at(SEO_BR, 92), at(SEO_BR, 112), at(SEO_BR, 134), at(SEO_BR, 152), [48, 24]], w: 9, kind: 'road', lay: true }, { p: [at(SEO_BR, -76), at(SEO_BR, -94), at(SEO_BR, -120), at(SEO_BR, -141)], w: 9, kind: 'road', lay: true }, { p: SEO_LOOP, w: 7, kind: 'road', lay: true }],
  build({ set, r }) {
    const H = [['seo_hanok_a', 15, 13], ['seo_hanok_b', 15, 13], ['seo_hanok_c', 15, 13]], F = [54, -40, -12];
    for (let j = -5; j <= 5; j++) for (let i = -4; i <= 4; i++) { const [u, v] = at(F, i * 13.9 + 2.4 * (j % 2), j * 12.6 + (j > 0 ? 3 : 0) * Math.floor(Math.abs(j + 1) / 2) * 0.9); if (SEO_HANOK(u, v) < -4.5 && seoS(u, v) > 10) set(H[Math.floor(r() * 3)][0], u, v, F[2] + (j % 2 ? 180 : 0) + 6 * (r() - 0.5), { size: 0.84 + 0.06 * r(), sink: 0.3, room: 0.4 }); }
    const ways = [[[[92, -72], [130, -70], [170, -62], [206, -54]], 5], [[[104, -30], [96, -64], [78, -98], [62, -130]], 5], [[[66, -124], [104, -118], [150, -112], [196, -104]], 4], [[[186, -108], [184, -56], [188, 10]], 4], [[[142, -72], [146, -30], [148, 4]], 2.6], [[[126, -72], [122, -96], [124, -120]], 2.6], [[[158, -66], [156, -90], [158, -114]], 2.6], [[[70, -118], [92, -96], [126, -94], [186, -84]], 2.6], [[[102, -36], [146, -32], [186, -28]], 2.6]], ok = (u, v) => u > 60 && u < 224 && v > -150 && SEO_HANOK(u, v) > 3 && seoS(u, v) > 9;
    quarter(set, r, ways, { kinds: [...LOWS, ['tyo_slim_b', 7.8, 11.2], ['jp_home_c', 10.3, 9.9]], tints: ['#ffffff', '#f1f4f4', '#f3d2b4', '#ffffff', '#eab996'], sizes: [0.88, 1], keep: (u, v) => ok(u, v) && v < -66 }); quarter(set, r, ways, { kinds: [['tyo_high_c', 24.2, 19.2], ['tyo_slim_e', 10.8, 12.3], ['tyo_high_a', 21.2, 20.2], ['tyo_slim_h', 9.3, 12], ['tyo_slim_c', 9.8, 12]], sizes: [0.66, 0.84], gap: 1.4, keep: (u, v) => ok(u, v) && v > -66 && v < -27, full: [[118, -10, -8, 58, 34]] });
    for (const [u, v, t] of along(SEO_WALL, 13.6)) set('seo_fort', u, v, t, { size: [1.02, 1.1, 1.1], sink: 1.4, room: 0 });
    const L = ['tyo_high_a', 'tyo_high_c', 'van_tower_a', 'tyo_high_a', 'chi_tower_d']; [[-152, -34], [-152, -58], [-160, -10], [-186, 6], [-150, -98], [-156, -124], [-188, -38], [-208, -46], [-176, -108], [-222, -58], [-196, -122], [-212, 4]].forEach(([u, v], i) => set(L[i % 5], u, v, 30 + 90 * (i % 2), { size: 0.62 + 0.1 * r(), sink: 0.4, room: 1 }));
  },
  paving: [{ ring: [Q(-24, -30), Q(24, -30), Q(24, 42), Q(-24, 42)], color: '#ecd9ae', lift: 0.16, free: false }, { ring: [Q(-27, -56), Q(27, -56), Q(27, -34), Q(-27, -34)], color: '#ecd9ae', lift: 0.16, free: false }, { line: [Q(0, -58), Q(0, 18)], from: -2.4, to: 2.4, color: '#d9d2c4', lift: 0.24 }, { line: beside(curve(SEO_BANK, 6), -8), from: -1.4, to: 1.4, color: '#e2cf9f', free: false },
    ...[8, -8].map(s => ({ line: beside(curve(SEO_ST.slice(1, 8).map(q => [q[0], q[1]]), 6), s), from: -1.2, to: 1.2, color: '#dcd4c2', free: false }))],
  things: [
    ['seo_gate', ...Q(0, -31), 40, { size: 0.6, sink: 0.2, room: 0 }], ['seo_throne', ...Q(0, 28), 40, { size: 0.66, sink: 0.2, room: 0 }], ['seo_innergate', ...Q(0, 5), 40, { size: 0.66, sink: 0.2, room: 0 }], ['seo_pavilion', ...Q(4, 52), 40, { h: 5, sink: 0, room: 0 }], ['seo_hall', ...Q(-34, 0), 40, { size: 0.66, room: 0 }], ['seo_hall_b', ...Q(-34, 28), 40, { size: 0.68, room: 0 }], ['seo_hall_b', ...Q(34, 30), 40, { size: 0.68, room: 0 }], ['seo_hall_b', ...Q(34, 4), 40, { size: 0.68, room: 0 }],
    ...rails('seo_walk', [Q(-24, 43), Q(24, 43)], 13.7, WK), ...[[-24, -24, -24, 42, 0], [24, 42, 24, -24, 0]].flatMap(([a, b, c, d]) => rails('seo_walk', [Q(a, b), Q(c, d)], 13.2, WK)), ...rails('seo_walk', [Q(-22, 5), Q(-6.5, 5)], 13.7, WK), ...rails('seo_walk', [Q(6.5, 5), Q(22, 5)], 13.7, WK),
    ...[[[-10.6, -31], [-43, -31]], [[-43, -31], [-43, 61]], [[-43, 61], [43, 61]], [[43, 61], [43, -31]], [[43, -31], [10.6, -31]]].flatMap(([a, b]) => rails('jp_wall', [Q(...a), Q(...b)], 8, { sink: 0.2, room: 0, size: [1.02, 1, 1] })),
    ['seo_tower', 26, 76, 0, { sink: 0.6, room: 0 }], ['seo_brush', 146, 28, 0, { size: [0.8, 0.7, 0.8], sink: 0.3 }], ['seo_silver', 122, -12, -8, { sink: 0.3 }], ['seo_bridge', ...SEO_BR, { h: SEA + 0.8, sink: 0, room: 0 }], ['seo_span', -150, 26, 42, { h: 'water', sink: 0, room: 0, size: [0.66, 0.8, 0.9] }], ['seo_step', 24, -38, 30, { h: 5.8, sink: 0.4, room: 0 }], ['seo_step', 36, -78, 46, { h: 5.8, sink: 0.4, room: 0 }], ['seo_step', 29, -60, 8, { h: 5.8, sink: 0.4, room: 0 }],
    ['seo_fortgate', -112, 117, 10, { sink: 1, room: 0 }], ['seo_fortgate', -52, 154, 10, { sink: 1, room: 0 }], ['seo_pavilion', -20, 92, 10, { size: 0.7, sink: 0.3 }], ['ferry', -72, -108, 75, { h: 'water', size: 0.7 }], ['yacht', -80, -78, 40, { h: 'water', size: 0.7 }],
  ],
  lakes: [{ n: 'the lotus pond', level: 5, ring: [Q(-10, 46), Q(18, 46), Q(19, 59), Q(-11, 59)], round: false }],
  trees: [...treesAlong(['tree_aspen', 'tree_aspen', 'tree_oak'], beside(curve(SEO_BANK, 6), -13), 8.5, 0.62, 0.85), ...treesAlong(['tree_oak', 'tree_aspen'], beside(curve(SEO_BANK, 6), 8).slice(0, 12), 9, 0.6, 0.8), ...spot(['tree_aspen'], [...[[-38, -25], [-38, -14], [37, -24], [38, -13], [37, 17], [38, 42], [30, 54]].map(q => Q(...q)), [48, -100], [52, -106], [40, -94], [60, 20], [52, 26], [36, 30], [-4, 30], [-20, 60], [92, -24], [86, -44], [30, -100], [36, -106], [-6, 14], [2, 20]], 0.72, 0.95), ...spot(['tree_sakura'], [...[[-38, 48], [-32, 54], [-26, 50], [-38, 38], [28, 58], [-20, 57]].map(q => Q(...q)), [10, 24], [-14, 22], [58, 34], [74, 40]], 0.65, 0.85), ...spot(['tree_oak'], [...[[-32, -26], [-39, 14], [-32, 44]].map(q => Q(...q)), [46, -108], [-12, -128]], 0.7, 0.9)],
  plant: [[5600, (u, v, h, rise, w) => { const W = seoW(u, v), H = seoHill(u, v); if (hypot(u - 26, v - 76) < 13 || rise > 1.25 || seoP(u, v) < 3) return null; if (H > 0.8) return sow(w, 0.88, [[0.62, 'tree_oak'], [0.2, 'tree_birch'], [0.1, 'tree_aspen'], [0.08, 'tree_red_pine']], 0.86); if (seoRock(u, v) > 30) return null; if (seoBack(u, v) > 3) return sow(w, 0.55, JWOOD, 0.85); if (W > 8 && W < 16) return sow(w, 0.22, [[0.6, 'tree_oak'], [0.4, 'tree_aspen']], 0.65); if (SEO_HANOK(u, v) < 0 && seoS(u, v) > 7) return sow(w, 0.05, LEAFY, 0.45); return null; }]],
  fly: [
    { name: 'Under the fountain bridge', kind: 'under', room: 8, sea: true, way: [[-70, -260, 70], [-78, -200, 46], [-88, -140, 23], [-96, -92, 9.8], [-101, -44, 6.6], [-107, -4, 9], [-128, 40, 28], [-164, 90, 54]] },
    { name: 'Round the hill tower', kind: 'round', room: 12, sea: true, way: [[52, -220, 92], [84, -120, 86], [104, -30, 84], [112, 60, 86], [90, 134, 88], [28, 168, 90], [-38, 148, 90], [-70, 80, 88], [-58, 0, 84], [-26, -80, 78]] },
  ],
};

export default [TOKYO, KYOTO, SHIRAKAWA, AKASHI, KINTAI, FUJI, ITSUKUSHIMA, HIMEJI, SEOUL];
