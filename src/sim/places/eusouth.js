// Eleven places round the central and eastern Mediterranean: Rome, Athens, Istanbul, Santorini, a hill town in Tuscany, Dubrovnik, Vesuvius with its bay, Stromboli, Meteora, Venice, Pisa.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, smooth } from './shape.js';
import { houseFits } from './houses.js';
import { Net, Relief, shards } from '../ridges.js';

const SEA = -1.6, RAD = Math.PI / 180, { min, max, abs, hypot } = Math;
// ---- Tools (most of them as in nasouth.js and naeast.js)
const lazy = make => { let f = null; return (u, v) => (f ||= make())(u, v); };
const near = (u, v, a, b) => hypot(u - a, v - b);
const lump = (u, v, a, b, ra, rb, h, p = 1.5) => { const d = ((u - a) / ra) ** 2 + ((v - b) / rb) ** 2; return d >= 1 ? 0 : h * (1 - d) ** p; };   // a soft hill
const outline = P => ringAt(curve(P, 6, true).map(q => [q[0], q[1]]));
const way = (P, w = 0) => lineAt(curve(P, 6).map(q => [q[0], q[1], q[2] ?? w]));
// Hills and peaks from their summits [[u, v, height]…] in chains, and peaks that stand alone. −40 where there is none.
const range = (seed, floor, chains, lone = [], o = {}, chip = 4) => lazy(() => {
  const n = new Net(seed, () => floor); for (const c of chains) n.chain(c.map(([x, y, z]) => ({ x, y, z })), o); for (const [x, y, z, q] of lone) n.pyramid(x, y, z, q); const r = new Relief(n.segs, () => floor, 20, n.tris);
  return (u, v) => { const h = r.at(u, v); return h <= floor ? -40 : h + chip * shards(u, v, 13.5) * min(1, (h - floor) / 40); };
});
const clear = (d, wide = 22, deep = 6, pale = 1.1) => SEA - 0.1 - pale * (1 - Math.exp(-max(0, d) / 4)) - max(0, deep - pale) * smooth(wide, wide + 2.4 * (deep - pale) + 6, d);   // clear southern water, d metres out from a shore
const beach = (s, flat, wide = 9, rise = 10) => (s < wide ? SEA + 0.05 + s / wide * 1.5 : mix(SEA + 1.55, flat, smooth(wide, wide + rise, s)));   // the land behind a shore, s metres in
const coast = (s, flat, wide = 9, rise = 10, deep = 7) => (s < 0 ? clear(-s, 14, deep) : beach(s, flat, wide, rise));
const quay = (s, flat, deep = 6) => (s < -1 ? SEA - 1.8 - min(deep, -s * 0.3) : mix(SEA - 1.8, flat, smooth(-1, 0.8, s)));   // a wall right at the water
const rocky = (s, flat, wall = 6, deep = 9) => (s < 0 ? SEA - 0.5 - min(deep, -s * 0.5) : mix(SEA + 0.4, flat, smooth(0, wall, s)));   // a cliff right at the water
const face = (fu, fv) => Math.atan2(fu, -fv) / RAD;   // the turn for a model whose front should look along (fu, fv)
const at = (P, x, y = 0) => { const [u, v, t] = P, c = Math.cos(t * RAD), s = Math.sin(t * RAD); return [u + x * c - y * s, v + x * s + y * c]; };   // x metres along and y metres behind something that stands at [u, v] and is turned by t
const beside = (L, o) => L.map((q, i) => { const a = L[max(0, i - 1)], b = L[min(L.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y); return [q[0] - y / l * o, q[1] + x / l * o]; });   // the same line `o` metres to its left
const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], oval = (u, v, a, b, n = 28, t = 0) => Array.from({ length: n }, (_, i) => at([u, v, t], a * Math.cos(i / n * 2 * Math.PI), b * Math.sin(i / n * 2 * Math.PI)));
const longer = (P, k = 4) => { const e = (a, b) => { const l = hypot(a[0] - b[0], a[1] - b[1]); return [a[0] + (a[0] - b[0]) / l * k, a[1] + (a[1] - b[1]) / l * k]; }; return [e(P[0], P[1]), ...P.slice(1, -1), e(P.at(-1), P.at(-2))]; };
const lines = (cls, ...L) => L.map(p => ({ p: longer(p), cls })), door = p => ({ p, cls: 'major', open: true });   // door: the street a highway comes in by
const quadRing = ([a, b, w, d, t = 0]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => at([a, b, t], x * w / 2, y * d / 2));
const quad = (u, v, [a, b, w, d, turn = 0]) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD), x = u - a, y = v - b; return max(abs(x * c + y * s) - w / 2, abs(-x * s + y * c) - d / 2); };   // metres to a field: middle, width, depth, turned
const step = (i, k = 0.618) => (i * k) % 1;
const pick = (w, list) => { for (const [p, k] of list) { if (w < p) return k; w -= p; } return null; };   // w 0 … 1: which plant, by its share
const sow = (w, share, list, size = 1) => { if (w >= share) return null; const k = pick(w / share, list); return k && [k, size]; };
const spot = (kinds, pts, lo = 0.85, hi = 1.15) => pts.map(([u, v, s], i) => [kinds[i % kinds.length], u, v, s || lo + (hi - lo) * step(i), (i * 137) % 360]);   // single trees at these spots
const rowOf = (kinds, P, gap, lo = 0.85, hi = 1.1, from) => along(P, gap, from).map(([u, v], i) => [kinds[i % kinds.length], u, v, lo + (hi - lo) * step(i), (i * 137) % 360]);
const boats = (kind, ...L) => L.map(([u, v, t, s = 1], i) => [Array.isArray(kind) ? kind[i % kind.length] : kind, u, v, t, { h: 'water', sink: 0, size: s, room: 0 }]);
const calm = o => { o.style = 'sandbar'; o.s = 0.12; o.w = 0; };   // clear, quiet water: waves break only at the very edge
const bare = o => { o.farm = 0; o.wood = 0; o.rock = 0; o.biome = 'meadow'; o.wild = 0; o.c = 1; };
const paint = (o, style, s = 1) => { o.style = style; o.s = s; }, stone = o => { paint(o, 'quay', 1); o.rock = 0; o.col = STONE; }, crag = o => { paint(o, 'shorerock', 0.5); o.rock = 0; o.col = [0.74, 0.68, 0.57]; };   // stone: a quay or the foot of a town wall at the water; crag: pale broken rock at the water, no beach on either
const shelf = P => { const f = lineAt(P.map(q => [q[0], q[1]])), g = (u, v, h, half = 4.5, soft = 6) => { const d = f(u, v); g.d = d; return d > half + soft ? h : mix(P[f.i][2] + (P[f.i + 1][2] - P[f.i][2]) * f.k, h, smooth(half, half + soft, d)); }; g.d = 0; return g; };   // a road on ground of its own [[u, v, height]…]
// Houses in a row, side by side; the line is where their fronts stand, and they look to its right. kinds: [[name, width, depth]…]; skip: [[u, v, radius]…]
function row(set, P, kinds, { gap = 0.15, r, sizes = [0.95, 1.05], tints, skip = [], sink = 0.3, room = 0.5, h } = {}) {
  let last = ''; for (let i = 1; i < P.length; i++) {
    const [a, b] = [P[i - 1], P[i]], l = hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l;
    for (let t = i > 1 ? 0.8 : 0; ;) {
      let k = Math.floor(r() * kinds.length); if (kinds.length > 1 && kinds[k][0] === last) k = (k + 1) % kinds.length; const [kind, w, d] = kinds[k], s = sizes[0] + (sizes[1] - sizes[0]) * r(); if (t + w * s > l + 1.2) break;
      const m = t + w * s / 2, u = a[0] + x * m - y * d * s / 2, v = a[1] + y * m + x * d * s / 2; t += w * s + (typeof gap === 'number' ? gap : gap[0] + (gap[1] - gap[0]) * r()); last = kind;
      if (!skip.some(q => near(u, v, q[0], q[1]) < q[2])) set(kind, u, v, face(y, -x), { size: s, sink, room, h, tint: tints && tints[Math.floor(r() * tints.length)] });
    }
  }
}
// Houses along both sides of streets [{ p, cls } or a plain line], as many as find room: they look at their street and keep off all streets, voids [[u, v, wide, deep, turn]…], each other, and wherever keep says no.
// kinds: [[name, width, depth]…]; half: from the middle of a street to its walls; fall: how much the ground may drop under a house; trees: [kind…] for what stays free behind them; h: one height for all; B: houses that stand already.
const HALF = { main: 4.6, major: 3.9, minor: 3.1 };
function fill(set, r, up, streets, kinds, { keep = () => true, voids = [], tints, sizes = [0.9, 1.02], gap = [0, 0.5], back = [0.1, 0.5], half, fall = 2.4, sink = 0.3, trees, share = 1, sides = [1, -1], h: level, B = [] } = {}) {
  const S = streets.map(q => ({ p: q.p || q, h: half ?? HALF[q.cls] ?? 3.1 })).map(q => ({ ...q, f: lineAt(q.p.map(a => [a[0], a[1]])) })); let last = '';
  const fits = houseFits({ streets: S, keep, up, voids, B, fall });
  for (const { p, h } of S) for (const side of sides) for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]], l = hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l;
    for (let t = 0; t < l;) {
      let k = Math.floor(r() * kinds.length), ok = 0; for (let n = 0; n < min(4, kinds.length) && !ok; n++, k = (k + 1) % kinds.length) {
        const [kind, W, D] = kinds[k]; if (kind === last && kinds.length > 1 && n < 3) continue; const z = sizes[0] + (sizes[1] - sizes[0]) * r(), w = W * z, d = D * z, m = t + w / 2, o = side * (h + back[0] + (back[1] - back[0]) * r() + d / 2), u = a[0] + x * m - y * o, v = a[1] + y * m + x * o, T = face(side * y, -side * x), q = fits(u, v, T, w, d); if (!q) continue;
        last = kind; ok = w + gap[0] + (gap[1] - gap[0]) * r(); if (r() > share) break; B.push(q); set(kind, u, v, T, { size: z, sink, room: 0.4, h: level, tint: tints && tints[Math.floor(r() * tints.length)] });
      }
      t += ok || 1.6;
    }
  }
  if (trees) for (const { p, h } of S) for (const [u, v, t] of along(p, 5)) for (const g of [1, -1]) { const o = g * (h + 11 + 5 * r()), x = u - Math.sin(t * RAD) * o, y = v + Math.cos(t * RAD) * o; if (r() < 0.6 && keep(x, y) && !S.some(k => k.f(x, y) < k.h + 1.5) && !voids.some(q => quad(x, y, q) < 1) && !B.some(b => near(x, y, b.u, b.v) < b.R + 1.6)) { B.push({ u: x, v: y, R: 3, P: [[x, y]], c: 1, s: 0 }); set(trees[Math.floor(r() * trees.length)], x, y, 360 * r(), { size: 0.7 + 0.35 * r(), room: 0 }); } }
  return B;
}
// A flying line round something: a circle of radius R about (u, v) from angle a to angle b (0: right, 90: ahead), H the heights on the way, straight in and out.
const orbit = (u, v, R, a, b, H, far = 80) => {
  const n = Math.round(abs(b - a) / 30), P = [], g = Math.sign(b - a), on = t => { const q = t * RAD; return [u + R * Math.cos(q), v + R * Math.sin(q), -g * Math.sin(q), g * Math.cos(q)]; }, hh = k => { const x = k * (H.length - 1), i = min(H.length - 2, Math.floor(x)); return mix(H[i], H[i + 1], x - i); };
  const A = on(a), B = on(b); P.push([A[0] - A[2] * 2 * far, A[1] - A[3] * 2 * far, H[0] + 16], [A[0] - A[2] * far, A[1] - A[3] * far, H[0] + 6]); for (let i = 0; i <= n; i++) { const q = on(a + (b - a) * i / n); P.push([q[0], q[1], hh(i / n)]); }
  P.push([B[0] + B[2] * far, B[1] + B[3] * far, H.at(-1) + 6], [B[0] + B[2] * 2 * far, B[1] + B[3] * 2 * far, H.at(-1) + 16]); return P.map(q => q.map(x => Math.round(x * 10) / 10));
};
// A grid of streets round (a, b), turned by t and bent a little: lines `du` and `dv` metres apart, only where keep says yes.
function grid(a, b, t, du, dv, wide, deep, keep, { wob = 5, seed = 1, cls = ['major', 'minor'], least = 34 } = {}) {
  const out = [], c = Math.cos(t * RAD), s = Math.sin(t * RAD), on = (x, y) => { const u = a + x * c - y * s, v = b + x * s + y * c; return [u + wob * noise(u / 60, v / 60, seed), v + wob * noise(u / 60, v / 60, seed + 1)]; };
  const run = (P, k) => { let q = []; const end = () => { let l = 0; for (let i = 1; i < q.length; i++) l += hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (l >= least) out.push({ p: q, cls: k }); q = []; }; for (const e of P) keep(...e) ? q.push(e) : end(); end(); };
  const N = (w, d) => Array.from({ length: 2 * Math.floor(w / d / 2) + 1 }, (_, i) => (i - Math.floor(w / d / 2)) * d);
  N(deep, dv).forEach((y, i) => run(N(wide + 8, 8).map(x => on(x, y)), cls[i % 2 ? 1 : 0])); N(wide, du).forEach((x, i) => run(N(deep + 8, 8).map(y => on(x, y)), cls[i % 3 ? 1 : 0]));
  return out;
}
const STONE = [0.80, 0.75, 0.66], GRASS = [0.52, 0.69, 0.30], DRY = [0.80, 0.70, 0.42], SAND = [0.93, 0.84, 0.62];
const PINES = [[0.62, 'tree_umbrella'], [0.38, 'tree_cypress']];

// ==================== Rome: the Colosseum, the Forum, the river with its castle, the great dome and its round square, the red aqueduct that walks off into the fields ====================
const RO_LAND = outline([[-420, 420], [-330, 180], [-262, 76], [-206, 34], [-164, 18], [-140, -8], [-122, -28], [-98, -34], [-78, -26], [-66, -34], [-74, -50], [-79, -64], [-68, -78], [-46, -94], [-26, -106], [-10, -122], [8, -142], [30, -176], [64, -230], [150, -330], [420, -420], [420, 420]]), roS = (u, v) => -RO_LAND(u, v);
const RO_TIBER = [[210, 158, 7, 1.8], [168, 146, 9, 1.0], [124, 146, 12, 0.6], [84, 148, 15, 0.3], [46, 142, 18, 0], [22, 122, 20, -0.4], [15, 96, 21, -0.7], [12, 68, 22, -0.9], [-4, 44, 23, -1.1], [-24, 24, 24, -1.3], [-42, 2, 25, -1.5], [-60, -18, 28, -1.6], [-72, -30, 33, -1.6], [-84, -40, 38, -1.6]], roRiver = way(RO_TIBER.map(([u, v, w]) => [u, v, w / 2]));
const RO_COL = [72, -16, -6], RO_CASTEL = [-92, 8, -14], RO_BAS = [-62, 100, -14], RO_COLON = at(RO_BAS, 0, -42);
const RO_B1 = [-43, 3, -40], RO_B2 = [13, 80, 8];
const RO_AQ = [[232, 104], [186, 82], [140, 58], [164, 16], [188, -26], [212, -68]];   // the red aqueduct's corner stands at (140, 58)
const RO_RING = [[24, -40], [40, -62], [70, -70], [102, -62], [124, -38], [128, -12], [118, 14], [96, 30], [64, 34], [36, 24], [22, 2], [18, -20]];
const roHills = (u, v) => max(lump(u, v, 210, 160, 130, 90, 26), lump(u, v, 110, 190, 90, 60, 17), lump(u, v, -150, 170, 110, 80, 17), lump(u, v, 250, 20, 80, 110, 15), lump(u, v, -40, 210, 70, 50, 14)) + 1.2 * noise(u / 30, v / 30, 901) * smooth(110, 170, max(v, abs(u) - 40));
const roLand = (u, v) => 3.2 + 1.6 * smooth(20, 100, v) * smooth(40, -30, u) + 0.6 * noise(u / 40, v / 40, 900) + roHills(u, v);
const RO_H = [['rom_house_a', 9.6, 9.2], ['rom_house_b', 12, 9.2], ['rom_house_c', 11, 9.4], ['rom_house_d', 12.2, 10.8]], RO_T = ['#ffffff', '#fbeacb', '#f3d3b8', '#fff3dc', '#efc6ae', '#fff8ea'];
const roPark = (u, v) => hypot((u - 8) / 58, (v + 74) / 42) < 1;
const RO_STREETS = [
  ...lines('major', [[66, -132], [76, -116], [88, -100], [108, -70], [128, -36], [135, 0], [130, 36], [96, 45], [60, 48], [30, 46]]),
  ...lines('minor', [[76, -116], [118, -114], [160, -108]], [[110, -132], [114, -114], [118, -88]], [[148, -110], [144, -88]], [[100, -84], [140, -88], [184, -84]], [[114, -58], [152, -60], [186, -58]], [[128, -34], [156, -34], [178, -30]], [[135, -6], [154, -8], [164, -6]], [[142, -88], [147, -60], [151, -34], [153, -8]], [[180, -84], [180, -58], [173, -30], [160, -6], [132, 20]]),
  ...lines('minor', [[34, 46], [33, 80], [34, 122]], [[82, 46], [82, 84], [84, 124]], [[126, 38], [122, 80], [120, 122]], [[34, 122], [84, 124], [120, 122]], [[82, 82], [122, 78]]),
  ...lines('minor', [[-140, 50], [-108, 48], [-86, 46]], [[-140, 80], [-118, 80], [-92, 78]], [[-136, 116], [-110, 114], [-88, 122]], [[-138, 48], [-134, 82], [-134, 116]], [[-112, 48], [-112, 80], [-110, 116]], [[-88, 46], [-92, 80], [-88, 120]]),
  door([[134, 14], [168, 30], [200, 38], [232, 42]]),
];
const RO_LANE = [167, 12, 116, 26, 30], RO_VOIDS = [RO_LANE, [72, -16, 98, 86, -6], [58, 86, 30, 40, -20], [103, 102, 20, 27], [164, -72, 20, 27], [...RO_BAS.slice(0, 2), 40, 50, -14], [...RO_COLON, 62, 46, -14], [...RO_CASTEL.slice(0, 2), 50, 50, -14], [186, 82, 110, 9, 26], [176, -5, 9, 150, 30]], roKeep = (u, v) => roS(u, v) > 18 && roRiver(u, v) > 5 && !roPark(u, v) && v < 136 && v > (u > 56 ? -132 : -104);
const ROME = {
  id: 'rome', pic: 'eu-rome', name: 'Rome', at: [41.747, 12.961], bearing: 340, rim: [[0, -10, 146], [-110, -10, 130], [160, 30, 120], [120, -44, 92], [-20, -110, 106]], fade: 34, wob: 7, drain: true,
  clear: [[0, 0, 200], [150, 60, 170], [120, 200, 120], [150, -120, 120], [250, -60, 120], [-60, 200, 110]],
  top: (u, v) => coast(roS(u, v), roLand(u, v), near(u, v, -92, 8) < 46 ? 2 : 16, 10, 8),
  look(u, v, o) {
    bare(o); const s = roS(u, v); const c = near(u, v, ...RO_CASTEL); if (s < 0) return calm(o); if (s < (c < 60 ? 3 : 15)) { o.col = SAND; return; } if (c > 27 && c < 60 || quad(u, v, RO_LANE) < 0 && u > 122) { paint(o, 'lawn'); return; } if (hypot((u - 72) / 54, (v + 17) / 47) < 1) { o.col = [0.88, 0.77, 0.56]; return; }
    const n = noise(u / 30, v / 30, 903), h = roHills(u, v), q = roRiver(u, v); o.col = [0.50 + 0.05 * n, 0.69, 0.30];
    if (h > 5 || u > 172) { if (n > -0.32 && q > 14) { o.farm = 1; } else { o.wood = 0.6; o.col = [0.40, 0.58, 0.26]; } return; }
    if (near(u, v, ...RO_CASTEL) < 38 || near(u, v, ...RO_COLON) < 38 || near(u, v, ...RO_BAS) < 32) { o.col = STONE; return; }
    if (roPark(u, v)) { paint(o, 'lawn'); return; }
    if (q > 6 && (u < 20 && v > 36 && u > -138 && v < 128 || u > 26 && u < 146 && v > 38 && v < 130 || u > 92 && v < 40 && v > -104 || u > 62 && v < -96)) { o.col = [0.80, 0.72, 0.60]; return; }
    paint(o, 'lawn', 0.8);
  },
  rivers: [{ n: 'the Tiber', p: RO_TIBER }],
  city: {
    at: [90, 60], size: 2, style: 'eus_rom', square: [58, 84], door: [228, 40], roads: (u, v) => u > 170 && v > 0,
    streets: RO_STREETS, exact: true, houses: false,
  },
  paving: [{ line: oval(72, -17, 44, 37, 36, -6).concat([oval(72, -17, 44, 37, 36, -6)[0]]), from: -12, to: 1, color: '#dccba6' }, { line: beside(curve([[-30, 38], [-10, 58], [-1, 80], [2, 100], [4, 124]], 5).map(q => q.slice(0, 2)), 0), from: -1.5, to: 3, color: '#d9ccb0', free: false },
    { line: [[84, -104], [40, -84], [4, -62], [-22, -38], [-30, -14]], from: -2, to: 2, color: '#d9cdb4' }, { line: [[4, -62], [16, -44], [26, -30]], from: -2, to: 2, color: '#d9cdb4' }, { line: [[-22, -38], [2, -24], [20, -20]], from: -2.5, to: 2.5, color: '#d2c7b0' }, { ring: oval(...RO_COLON, 27, 22, 26, -14), color: '#ddd3be' },
    { line: curve([[-116, -20], [-98, -27], [-80, -22], [-64, -4], [-52, 12]], 4).map(q => q.slice(0, 2)), wall: [-4, 3.8], at: 0, wide: 1.2, color: '#cdbb98', cap: '#e4d8bd' }],
  things: [
    ['rom_colosseum', ...RO_COL, { sink: 0.1, room: 6 }], ['rom_arch', 6, -20, -38, { size: 1.05 }], ['rom_castel', ...RO_CASTEL, { size: 0.92 }], ['rom_basilica', ...RO_BAS, { size: 0.9 }], ['rom_colonnade', ...RO_COLON, -14, { size: 0.86 }], ['rom_pantheon', 58, 86, -20, { size: 0.92 }],
    ['rom_church', 103, 102, 0, { size: 0.95, tint: '#fff1d6' }], ['rom_church', 164, -72, 0, { size: 0.95, tint: '#fbeacb' }], ['rom_columns', -6, -46, 16], ['rom_columns', 14, -58, -20, { size: 0.9 }], ['rom_temple', -28, -50, 24, { size: 0.86 }], ['rom_ruins', -6, -66, 14], ['rom_ruins', 24, -84, -24, { size: 0.8 }],
    ['rom_bridge', ...RO_B1, { h: SEA - 0.2, sink: 0, size: [0.86, 0.94, 0.9], room: 0 }], ['rom_bridge', ...RO_B2, { h: -1.2, sink: 0, size: [0.72, 0.92, 0.86], room: 0 }],
    ...boats(['yacht', 'boat_fish_a', 'yacht'], [-150, -92, 60], [-96, -84, 20], [-190, -40, 110, 1.1]),
  ],
  build({ set, r, up }) {
    fill(set, r, up, RO_STREETS, RO_H, { keep: roKeep, voids: RO_VOIDS, tints: RO_T, sizes: [0.8, 0.96], trees: ['tree_umbrella', 'tree_oak', 'tree_cypress'] });
    // the aqueduct: pieces 36 m long on one level
    const put = (a, b, kinds) => { const l = hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD; let x = 0; for (const [k, w, flip] of kinds) { const m = (x + w / 2) / l; set(k, a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, t + (flip ? 180 : 0), { h: 3.4, sink: 0, room: 0.5, size: [1, 1.16, 1] }); x += w; } };
    const d = [0.5, -0.866], C = [140, 58], on = (t, e = d) => [C[0] + e[0] * t, C[1] + e[1] * t], e = [0.9, 0.436];
    put(on(-1), on(143), [['rom_aqueduct', 36], ['rom_aqueduct_gate', 36], ['rom_aqueduct', 36], ['rom_aqueduct', 36]]);
    put(on(0, e), on(126, e), [['rom_aqueduct', 36], ['rom_aqueduct', 36], ['rom_aqueduct', 36], ['rom_aqueduct_end', 18]]);
  },
  trees: [...spot(['tree_umbrella'], [[-44, -58], [-52, -74], [-30, -78], [-16, -92], [4, -104], [26, -112], [44, -92], [60, -84], [-52, -46], [-38, -34], [10, 6], [34, 40], [138, 28], [150, 44], [-20, 14], [-112, 34], [-70, 36], [70, -112]], 0.95, 1.35),
    ...spot(['tree_cypress'], [[44, -104], [50, -110], [74, -98], [80, -92], [-60, -62], [8, -38], [-4, -28], [112, -52], [128, 14], [134, 20], [152, 30], [-132, 24], [-130, 12], [22, 60], [24, 70], [-20, 60], [-12, 78], [160, 60], [170, 66], [180, 58]], 0.85, 1.25)],
  plant: [[4200, (u, v, h, rise, w) => { const s = roS(u, v), q = roRiver(u, v), hh = roHills(u, v); if (s < 18 || q < 6 || near(u, v, 72, -16) < 58 || near(u, v, ...RO_COLON) < 40) return null;
    if (hh > 5 || u > 176) { const n = noise(u / 30, v / 30, 903); return n > -0.32 && q > 14 ? sow(w, 0.05, [[0.5, 'tree_cypress'], [0.5, 'tree_poplar']]) : sow(w, 0.24, [[0.45, 'tree_oak'], [0.25, 'tree_umbrella'], [0.12, 'tree_cypress'], [0.18, 'tree_olive']], 1.08); }
    if (u < -138 || v > 128 || v < -110) return sow(w, 0.11, [[0.5, 'tree_oak'], [0.3, 'tree_umbrella'], [0.2, 'tree_cypress']]); return u > 134 && u < 174 && v > -10 ? sow(w, 0.12, PINES) : sow(w, 0.05, [[0.6, 'tree_oak'], [0.4, 'tree_shrub']]); }]],
  fly: [
    { name: 'through the Colosseum', kind: 'through', room: 9, way: [[-120, -6, 40], [-60, -10, 32], [0, -10, 27], [36, -12, 21], [72, -16, 15], [108, -20, 20], [150, -26, 34], [220, -40, 52]] },
    { name: 'through the gate of the aqueduct', kind: 'through', room: 8, way: [[20, -73, 48], [76, -41, 38], [124, -13, 24], [146, 0, 12.6], [167, 12, 8.6], [188, 24, 9.4], [214, 39, 15], [254, 62, 32]] },
  ],
};

// ==================== Athens: the Acropolis on its rock over white cubes of houses, the marble stadium, a green cone with a chapel, a round harbour; golden, dry land in front ====================
const AT_LAND = outline([[-360, -420], [130, -420], [168, -270], [186, -160], [188, -60], [200, 30], [204, 110], [196, 180], [226, 230], [222, 290], [180, 330], [150, 300], [112, 236], [60, 210], [0, 200], [-50, 190], [-92, 168], [-112, 140], [-122, 118], [-134, 126], [-148, 156], [-156, 160], [-158, 140], [-182, 138], [-206, 128], [-228, 100], [-238, 60], [-250, 10], [-290, -60], [-330, -160]]), atPort = ringAt(oval(-164, 86, 37, 34, 24, 10)), atGate = lineAt([[-164, 86, 13], [-140, 130, 11], [-126, 176, 16]]), atS = (u, v) => min(-AT_LAND(u, v), atPort(u, v), atGate(u, v));
const AT_ROCK = [[-20, 14], [-4, 4], [22, 6], [52, 14], [82, 28], [90, 46], [78, 60], [44, 62], [12, 56], [-12, 44], [-24, 30]], atR = outline(AT_ROCK), AT_TOP = 36, AT_LYK = [146, 116];
const atLawn = (u, v) => min(quad(u, v, [72, -64, 66, 52, 8]), quad(u, v, [-6, -26, 52, 34, 6]), quad(u, v, [42, -18, 54, 18, 14]));
const atGold = lineAt([[-420, -10], [-196, 0], [-150, 8], [-100, 6], [-68, -16], [-54, -48], [-38, -82], [-8, -104], [32, -112], [66, -114], [92, -126], [108, -152], [122, -204], [130, -420]]), atWild = (u, v) => { const d = atGold(u, v), P = AT_GOLD, i = atGold.i, a = P[i], b = P[i + 1]; return ((b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]) < 0 ? 1 : -1) * d; }, AT_GOLD = [[-420, -10], [-196, 0], [-150, 8], [-100, 6], [-68, -16], [-54, -48], [-38, -82], [-8, -104], [32, -112], [66, -114], [92, -126], [108, -152], [122, -204], [130, -420]];   // atWild > 0: the golden land in front of the town
const atPeaks = range(911, 4, [[[20, 304, 28], [70, 292, 46], [120, 280, 62], [170, 262, 52], [222, 232, 44], [262, 190, 30]], [[-170, -190, 20], [-210, -130, 26], [-236, -60, 18]], [[-182, -106, 30], [-152, -64, 55], [-138, -34, 24]], [[-44, -146, 20], [-38, -118, 33], [-31, -104, 16]], [[-112, -146, 16], [-103, -124, 25], [-99, -110, 12]]], [], { step: 26 }, 2);
const atHills = (u, v) => { const g = smooth(-6, 26, atWild(u, v)); return g * (3 + 5 * noise(u / 46, v / 46, 912) + 3 * noise(u / 21, v / 21, 913) + lump(u, v, -120, -60, 70, 50, 9) + lump(u, v, -40, -140, 90, 50, 7) + lump(u, v, -200, -100, 90, 80, 10)); };
const AT_H = [['ath_house_a', 9, 9], ['ath_house_b', 10.6, 9], ['ath_house_c', 10.8, 8.6], ['ath_house_d', 8.8, 8.6], ['ath_house_e', 11.8, 11.4]], AT_T = ['#ffffff', '#fdfcfa', '#fff6ea', '#ffffff', '#f8f4ec', '#faeadd'];
const atTown = (u, v) => atS(u, v) > 13 && atR(u, v) > 13 && atLawn(u, v) > 3 && atWild(u, v) < -7 && near(u, v, ...AT_LYK) > 45 && quad(u, v, [138, -50, 50, 82, -22]) > 2 && atPeaks(u, v) < 8 && quad(u, v, [-6, -8, 60, 60, 6]) > 0;
const AT_STREETS = [...grid(20, 20, 24, 17, 41, 480, 440, (u, v) => atTown(u, v) && v < 206 && v > -170 && u < 215, { seed: 914, least: 40, cls: ['minor', 'minor'], wob: 4 })];
const ATHENS = {
  id: 'athens', pic: 'eu-athens', name: 'Athens', at: [38.284, 23.866], bearing: 60, rim: [[0, 10, 196], [-80, 40, 140], [60, -60, 160], [-60, -110, 112], [40, 150, 150], [128, 236, 98]], fade: 34, wob: 9, drain: true, clear: [[0, 0, 260], [-160, -120, 200], [60, -180, 180], [120, 240, 150]],
  top(u, v) {
    const s = atS(u, v), flat = 3.4 + 0.012 * max(0, v) + atHills(u, v); let q = atPort(u, v) < 9 || atGate(u, v) < 9 || v > 100 && u < -86 ? quay(s, 2.4, 5) : coast(s, flat, 11, 12, 9); if (s < 0) return q;
    if (s > 8 && s < 30) q = mix(q, flat, smooth(8, 30, s)); const d = atR(u, v); if (d < 26) q = max(q, d < 0 ? AT_TOP + 0.4 * noise(u / 12, v / 12, 915) : d < 4.5 ? mix(AT_TOP, 17, smooth(0, 4.5, d)) : mix(17, flat, smooth(4.5, 24, d) ** 0.62));
    const l = near(u, v, ...AT_LYK) / 47; if (l < 1) q = max(q, 4 + 41 * (1 - l ** 1.35) ** 1.25 + 3.4 * noise(u / 8, v / 8, 916) * smooth(1, 0.7, l)); return max(q, atPeaks(u, v));
  },
  look(u, v, o) {
    bare(o); const s = atS(u, v); if (s < 0) return calm(o); const n = noise(u / 28, v / 28, 917), m = noise(u / 11, v / 11, 918), d = atR(u, v), l = near(u, v, ...AT_LYK), p = atPeaks(u, v), w = atWild(u, v);
    if (p > 6) { o.rock = p > 10 ? 1 : 0.5; o.tone = 0; o.floor = 4; o.biome = 'steppe'; o.col = p > 10 ? [0.66, 0.65, 0.63] : [0.74, 0.66, 0.44]; if (v < 0) paint(o, 'pillar', 0.6); return; }
    if (d < 9) { if (d < -1) o.col = [0.86, 0.80, 0.68]; else { o.rock = 1; o.tone = 0.35; o.floor = 6; paint(o, 'cliff', 0.9); o.col = [0.78, 0.68, 0.54]; } return; }
    if (d < 26 && w < 0) { o.col = m > 0 ? [0.52, 0.64, 0.32] : [0.72, 0.64, 0.42]; return; }
    if (l < 47) { if (l < 15 + 6 * m) { o.rock = 1; o.tone = 0.3; o.floor = 10; paint(o, 'shorerock', 0.5); o.col = [0.80, 0.72, 0.56]; } else { o.wood = 0.7; o.col = [0.40, 0.56, 0.26]; } return; }
    if (w > -11) { o.biome = 'steppe'; o.col = n > 0.36 ? [0.70, 0.67, 0.38] : m > 0.1 ? [0.86, 0.74, 0.40] : [0.80, 0.68, 0.36]; paint(o, 'gold', n > 0.30 ? 0 : 0.35); return; }
    if (atLawn(u, v) < 3) { o.col = m > 0.1 ? [0.80, 0.74, 0.46] : [0.62, 0.70, 0.36]; return; }
    if (s < 7 && (v > 60 || atPort(u, v) < 9)) return stone(o); if (s < 11) { o.col = SAND; return; } o.col = [0.84, 0.79, 0.69];
  },
  city: { at: [20, 60], size: 3, style: 'eus_ath', square: null, door: [150, -186], roads: (u, v) => u > 100 && v < -100, streets: [...AT_STREETS, door([[96, -74], [104, -100], [126, -142], [150, -186]])], exact: true, houses: false },
  paving: [{ line: oval(-164, 86, 37, 34, 30, 10).slice(20).concat(oval(-164, 86, 37, 34, 30, 10).slice(0, 5)).reverse(), from: 0.8, to: 6, color: '#d8cfbe', free: false }, { ring: quadRing([138, -84, 34, 16, -22]), color: '#e6dccb' }, { line: [[92, -98], [104, -78], [110, -62]], from: -2.4, to: 2.4, color: '#d9d0bf' }],
  paths: [...[[[-176, -156], [-128, -117], [-103, -97], [-82, -82], [-66, -72], [-49, -70], [-37, -88], [-18, -101], [17, -110], [46, -119], [66, -123], [94, -138]], [[-66, -72], [-84, -50], [-93, -27], [-108, -4], [-140, 14], [-180, 24], [-232, 10]]].map(p => ({ p, w: 4.4, kind: 'dirt', lay: true }))],
  things: [
    ['ath_parthenon', 40, 39, 14, { h: AT_TOP + 0.3, sink: 0 }], ['ath_porch', 6, 40, 14, { h: AT_TOP + 0.3, sink: 0 }], ['ath_gate', -13, 27, -70, { h: AT_TOP - 1.4, sink: 0, size: 0.86 }], ['ath_odeon', -7, -23, 10, { size: 1.02 }], ['ven_arcade', 44, -12, 16, { size: [1, 0.62, 0.8] }], ['ath_temple', 58, -50, 14, { size: 1.1 }], ['ath_columns', 74, -78, 8], ['ath_stadium', 138, -46, -22],
    ['chapel_greek', AT_LYK[0], AT_LYK[1], 20, { size: 1.1 }], ['chapel_greek', -100, -18, 24, { size: 1.05 }], ['chapel_greek', -124, -4, -16], ['chapel_greek', 44, -138, 10, { size: 1.1 }],
    ...boats(['ferry', 'ist_ferry', 'ferry', 'ist_ferry', 'yacht'], [-178, 74, 100, 0.8], [-168, 70, 96, 0.9], [-154, 72, 84, 0.8], [-148, 92, 20, 0.9], [-178, 96, 150, 0.9], [-190, 176, 40, 1], [-120, 226, 60, 1], [40, 262, 30, 0.9]), ['light_stripes', -148, 157, 0, { size: 0.5 }],
  ],
  build({ set, r, up }) {
    const keep = (u, v) => atS(u, v) > 8 && atR(u, v) > 18 && atLawn(u, v) > 0 && atWild(u, v) < -3 && near(u, v, ...AT_LYK) > 40 && quad(u, v, [138, -50, 48, 84, -22]) > 0;
    const B = fill(set, r, up, AT_STREETS, 'abcde'.split('').map(q => ['ath_row_' + q, 20.1, 6.5]), { keep, tints: AT_T, sizes: [0.8, 0.88], gap: [0, 0.4], back: [0, 0.2], half: 2.5, fall: 2.8 });
    fill(set, r, up, AT_STREETS, AT_H.slice(0, 4), { keep, tints: AT_T, trees: ['tree_cypress', 'tree_orange', 'tree_olive'], sizes: [0.56, 0.7], half: 2.5, B });
    along(curve(AT_ROCK, 5, true).map(q => q.slice(0, 2)).concat([AT_ROCK[0]]), 14.6).forEach(([u, v, t]) => near(u, v, -20, 26) > 11 && set('ath_wall', u, v, t, { h: AT_TOP + 0.5, sink: 0, room: 0, size: [0.98, 1, 1] }));
  },
  trees: [...rowOf(['tree_cypress'], [[34, -36], [58, -30], [96, -36]], 7, 0.8, 1.2), ...rowOf(['tree_cypress', 'tree_olive', 'tree_cypress'], [[-30, 2], [8, -6], [44, 2], [84, 16], [102, 34]], 7.5, 0.8, 1.25), ...rowOf(['tree_cypress', 'tree_orange'], [[164, -90], [166, -40], [158, -8]], 8, 0.8, 1.1), ...spot(['tree_cypress'], [[64, 52], [68, 47], [-108, -20], [-92, -22], [-130, -8], [52, -142], [36, -144]], 0.8, 1.1)],
  plant: [[4200, (u, v, h, rise, w) => { const s = atS(u, v), g = atWild(u, v); if (s < 12 || rise > 0.8) return null; const l = near(u, v, ...AT_LYK); if (l < 45 && l > 15) return w < 0.75 ? ['tree_oak', 0.55] : w < 0.85 ? ['tree_cypress', 0.7] : null; if (atPeaks(u, v) > 7) return w < 0.06 ? ['tree_shrub', 1.4] : null; if (g > 4) return sow(w, 0.13, [[0.6, 'tree_olive'], [0.1, 'tree_cypress'], [0.12, 'tree_agave_blue'], [0.18, 'tree_shrub']], 1); const d = atR(u, v); return d > 8 && d < 22 ? sow(w, 0.5, [[0.5, 'tree_olive'], [0.3, 'tree_cypress'], [0.2, 'tree_shrub']], 0.85) : null; }]],
  fly: [
    { name: 'round the rock of the Acropolis', kind: 'round', room: 10, way: orbit(34, 34, 82, -150, 170, [30, 30]) },
    { name: 'between the giant columns', kind: 'between', room: 10, way: [[20, -230, 34], [48, -164, 20], [66, -114, 11.6], [76.5, -78, 9.8], [87, -42, 15], [98, 10, 30], [116, 60, 46]] },
    { name: 'over the marble stadium', kind: 'over', room: 10, way: [[64, -236, 44], [92, -166, 36], [118, -98, 26], [136, -52, 14], [154, -8, 20], [172, 40, 36]] },
  ],
};

// ==================== Istanbul: the Bosphorus between two shores, the great bridge, old domes and minarets behind the Golden Horn, a palace among cypresses, a Roman aqueduct, a tower in the water ====================
const IS_G = outline([[-420, -420], [-250, -330], [-170, -220], [-120, -152], [-84, -122], [-52, -104], [-28, -88], [-12, -66], [-8, -44], [-18, -22], [-34, -6], [-58, 8], [-96, 18], [-140, 24], [-200, 34], [-270, 44], [-420, 60]]), IS_O = outline([[-420, 118], [-280, 100], [-214, 86], [-160, 88], [-116, 92], [-78, 92], [-44, 98], [-22, 118], [-12, 150], [-18, 200], [-44, 270], [-90, 340], [-160, 420], [-420, 420]]), IS_R = outline([[96, 62], [88, 40], [90, 14], [100, -14], [108, -40], [116, -72], [126, -98], [140, -124], [164, -160], [190, -210], [230, -300], [300, -420], [420, -420], [420, 420], [250, 420], [200, 330], [160, 240], [130, 150], [112, 100]]);
const isG = (u, v) => -IS_G(u, v), isO = (u, v) => -IS_O(u, v), isR = (u, v) => -IS_R(u, v), IS_BR = [44, 94, -12], isEnd = x => at(IS_BR, x), IS_DECK = 24 + SEA;
const isHillR = (u, v) => max(lump(u, v, 226, 60, 110, 120, 42, 1.1), lump(u, v, 210, -50, 74, 80, 20), lump(u, v, 230, 200, 120, 110, 34), lump(u, v, 250, -160, 90, 110, 20)), isHillO = (u, v) => max(lump(u, v, -120, 172, 92, 74, 22, 0.9), lump(u, v, -216, 150, 90, 60, 13, 0.9), lump(u, v, -160, 280, 120, 90, 22));
const isShelf = shelf([[...isEnd(-131), IS_DECK], [...isEnd(-152), IS_DECK], [-124, 146, 20.5], [-146, 170, 17], [-172, 200, 13], [-206, 236, 9]]), isShelf2 = shelf([[...isEnd(131), IS_DECK], [...isEnd(152), IS_DECK], [222, 62, 24], [252, 84, 25], [290, 96, 22]]);
const isPark = (u, v) => quad(u, v, [-58, -36, 92, 58, 14]), isAq = [-186, -44, -16];
const IS_ST = [
  ...grid(-196, -30, 20, 30, 36, 250, 220, (u, v) => isG(u, v) > 12 && u < -104 && u > -330 && v > -190 && abs(quad(u, v, [-186, -44, 150, 0, -16])) > 9 && !(near(u, v, -156, 2) < 13) && abs((u + 180) * 0.96 - (v + 40) * 0.27) > 15, { seed: 921 }),
  ...grid(-150, 130, 10, 33, 38, 420, 150, (u, v) => isO(u, v) > 12 && quad(u, v, [-196, 134, 62, 60, -14]) > 2 && quad(u, v, [-134, 176, 58, 80, -12]) > 2 && isShelf(u, v, 0) === 0 && v < 270, { seed: 923 }),
  ...lines('major', [[126, -20], [122, -40], [130, -70], [142, -96], [158, -124], [184, -164]], [[104, 40], [108, 14], [118, -8]]), ...lines('minor', [[140, -34], [176, -36], [196, -60]], [[148, -92], [180, -88], [204, -104]], [[176, -36], [180, -88]]),
];
const IS_H = [['ist_house_a', 8.6, 9], ['ist_house_b', 10.2, 8.6], ['ist_house_c', 9.8, 9.2], ['ist_house_d', 10, 8]], IS_T = ['#ffffff', '#ffe0b4', '#ffc9a8', '#f6e6d2', '#ffd98c', '#e9a88c', '#fff4e2'];
const ISTANBUL = {
  id: 'istanbul', pic: 'eu-istanbul', name: 'Istanbul', at: [40.932, 28.435], bearing: 30, kind: 1, rim: [[0, 0, 230], [-170, 40, 170], [160, 20, 160], [0, 150, 190], [-110, -110, 150]], fade: 46, wob: 9, drain: true,
  top(u, v) {
    const g = isG(u, v), o = isO(u, v), r = isR(u, v), n = noise(u / 40, v / 40, 925); let q = clear(-max(g, o, r), 8, 11, 1.4);
    if (g > -30) q = max(q, quay(g, 2.6 + 3 * smooth(6, 40, -isPark(u, v) + 10) + 0.02 * max(0, -u - 100) + 0.8 * n)); if (o > -30) q = max(q, isShelf(u, v, quay(o, 2.4 + isHillO(u, v) * smooth(4, 40, o) + 0.7 * n), 5, 9)); if (r > -30) q = max(q, isShelf2(u, v, quay(r, 2.4 + isHillR(u, v) * smooth(10, 60, r) + 0.7 * n), 5, 9));
    return q;
  },
  look(u, v, o) {
    bare(o); const g = isG(u, v), d = isO(u, v), r = isR(u, v), n = noise(u / 24, v / 24, 926); if (max(g, d, r) < 0) return max(g, d, r) > -4 ? stone(o) : calm(o); if (max(g, d, r) < 6.5 && !(g > 0 && isPark(u, v) < -4)) return stone(o);
    if (d > 0 && near(u, v, ...isEnd(-140)) < 46 && quad(u, v, [-134, 176, 58, 80, -12]) > 0) { o.col = [0.46, 0.64, 0.29]; o.wood = 0.4; return; }
    if (r > 0) { if (r > 34 || v < -110 && r > 20) { o.wood = 0.9; o.col = n > 0.2 ? [0.52, 0.72, 0.28] : [0.42, 0.64, 0.24]; o.biome = 'forest'; } else { o.col = [0.55, 0.70, 0.34]; } return; }
    if (g > 0 && isPark(u, v) < 0) { paint(o, 'lawn', 0.9); return; } if (d > 0 && (isHillO(u, v) > 9 && quad(u, v, [-196, 134, 60, 58, -14]) > 0 && quad(u, v, [-134, 176, 56, 78, -12]) > 0 && n > -0.1 || v > 262)) { o.wood = 0.7; o.col = [0.44, 0.62, 0.27]; return; }
    o.col = g > 0 && (u > -112 || n > -0.05 || abs((u + 186) * -0.276 + (v + 44) * 0.961) < 15) ? [0.52, 0.67, 0.33] : n > 0.3 ? [0.58, 0.68, 0.38] : [0.77, 0.71, 0.60];
  },
  city: { at: [-150, 60], size: 3, style: 'eus_ist', square: null, door: false, streets: IS_ST, exact: true, houses: false },
  paths: [{ p: [[-178, 4], [-170, 28], [-158, 62], [-146, 94], [-140, 110]], w: 7, kind: 'road', lay: true, bridge: { kind: 'stone', rise: 1.6 } }, { p: [isEnd(-134), isEnd(-152), [-124, 146], [-146, 170], [-172, 200], [-206, 236], [-250, 280]], w: 8, kind: 'road', lay: true }, { p: [isEnd(134), isEnd(152), [222, 62], [252, 84], [290, 96], [340, 100]], w: 8, kind: 'road', lay: true }],
  paving: [{ line: beside(curve([[-52, -104], [-28, -88], [-12, -66], [-8, -44], [-18, -22], [-34, -6], [-58, 8], [-96, 18], [-140, 24], [-200, 34]], 5).map(q => q.slice(0, 2)), 0), from: 1, to: 5.5, color: '#d9cfbb', free: false }, { line: curve([[96, 62], [88, 40], [90, 14], [100, -14], [108, -40], [116, -72], [126, -98], [140, -124], [164, -160]], 5).map(q => q.slice(0, 2)), from: 1, to: 6, color: '#d9cfbb', free: false }, { line: curve([[-214, 86], [-160, 88], [-116, 92], [-78, 92], [-44, 98], [-22, 118]], 5).map(q => q.slice(0, 2)), from: 1, to: 5, color: '#d9cfbb', free: false }],
  things: [
    ['ist_bridge', ...IS_BR, { h: SEA, sink: 0, room: 0 }], ['ist_sofia', -196, 134, -14, { size: 1.04 }], ['ist_blue', -134, 176, -12, { size: 0.92 }], ['ist_galata', -156, 2, 0], ['ist_palace', -78, -96, 32, { size: 0.92 }], ['ist_yali_a', -31, -74, 58, { size: 0.95, sink: 0.5 }], ['ist_yali_b', -21, -58, 70, { size: 0.9, sink: 0.5 }],
    ['ist_maiden', 62, -98, 14, { h: 'water', sink: 0, size: 1.08 }], ['ist_villa', 134, -52, -72, { size: 1.02 }], ['ist_mosque', 158, -76, -70, { size: 0.95 }], ['ist_mosque', 168, -20, -60, { size: 0.95 }],
    ['ist_aqueduct_gate', ...isAq, { h: 2.8, sink: 0, size: [1, 1.24, 1] }], ['ist_aqueduct', ...at(isAq, 36), -16, { h: 2.8, sink: 0, size: [1, 1.24, 1] }], ['ist_aqueduct', ...at(isAq, -36), -16, { h: 2.8, sink: 0, size: [1, 1.24, 1] }], ['ist_aqueduct', ...at(isAq, -72), -16, { h: 2.8, sink: 0, size: [1, 1.24, 1] }],
    ...boats('ist_ferry', [-6, -112, 40, 1.15], [-4, 20, 150, 1], [-70, 60, 10, 0.7], [96, -20, 100, 0.8]), ...boats(['ship_container'], [104, 210, 60, 0.62]), ...boats(['yacht', 'boat_fish_a', 'yacht', 'boat_fish_b'], [-30, 66, 160, 0.9], [16, 150, 80], [92, -70, 100, 0.8], [118, -108, 120, 0.9], [-176, 74, 6, 0.8], [-200, 76, 0, 0.8], [-110, 78, 4, 0.8]),
    ['van_tower_a', -300, 214, 10, { size: 0.8 }], ['van_tower_b', -278, 236, 0, { size: 0.9 }], ['van_tower_c', -256, 222, 14, { size: 0.8 }], ['van_tower_a', -232, 262, 0, { size: 0.86 }],
  ],
  build({ set, r, up }) {
    const V = [[-196, 134, 52, 52, -14], [-188, 102, 44, 20, -14], [-134, 176, 48, 70, -12], [-125, 134, 40, 18, -12], [-186, -44, 152, 9, -16], [-156, 2, 16, 16], [134, -52, 20, 28, -72], [158, -76, 22, 20], [168, -20, 22, 20]];
    fill(set, r, up, IS_ST, IS_H, { keep: (u, v) => max(isG(u, v), isO(u, v), isR(u, v)) > 8 && isPark(u, v) > 2 && isShelf(u, v, 0) === 0 && isShelf2(u, v, 0) === 0 && !(u > -330 && u < -100 && v < 34 && abs((u + 186) * 0.96 + (v + 44) * -0.27) < 12), voids: V, tints: IS_T, trees: ['tree_oak', 'tree_cypress'], sizes: [0.78, 0.96], fall: 3.4 });
    // the old palace on its point: walls round courts, a gate with two pointed towers, low halls with grey domes
    const P = [-58, -36, 14], w = (x0, y0, x1, y1) => { const n = Math.round(hypot(x1 - x0, y1 - y0) / 18), t = Math.atan2(y1 - y0, x1 - x0) / RAD; for (let i = 0; i < n; i++) set('ist_wall', ...at(P, x0 + (x1 - x0) * (i + 0.5) / n, y0 + (y1 - y0) * (i + 0.5) / n), 14 + t, { size: [hypot(x1 - x0, y1 - y0) / n / 18, 0.72, 1], room: 0 }); };
    w(-38, -22, -12, -22); w(10, -22, 38, -22); w(38, -22, 38, 22); w(38, 22, -38, 22); w(-38, 22, -38, -22); set('ist_gate', ...at(P, -1, -22), 14, { size: 0.92, sink: 0.2 }); for (const [x, y] of [[-38, -22], [38, -22], [38, 22], [-38, 22]]) set('ist_tower', ...at(P, x, y), 14, { size: 0.8 });
    set('ist_hall', ...at(P, 10, 12), 14, { size: 0.86 }); set('ist_hall', ...at(P, 27, -2), 104, { size: [0.7, 0.8, 0.8] }); set('ist_hall', ...at(P, -26, 8), 104, { size: [0.7, 0.8, 0.8] });
  },
  trees: [...spot(['tree_sakura'], [[-20, -44], [-24, -36], [-15, -34], [-28, -53], [-36, -59], [-20, -24], [-90, -66], [-83, -73], [-40, -4]], 0.6, 0.8), ...spot(['tree_cypress'], [[-66, -40], [-60, -46], [-54, -40], [-48, -34], [-70, -30], [-64, -24], [-90, -46], [-84, -24], [-34, -20], [-30, -28], [-52, -62], [-60, -66]], 0.95, 1.35)],
  plant: [[7200, (u, v, h, rise, w) => {
    const g = isG(u, v), d = isO(u, v), q = isR(u, v); if (max(g, d, q) < 7 || isShelf(u, v, 0) !== 0 || isShelf2(u, v, 0) !== 0) return null; if (q > 0) return q > 30 ? sow(w, 0.95, [[0.86, 'tree_oak'], [0.08, 'tree_poplar'], [0.06, 'tree_cypress']], 1.15) : w < 0.10 ? ['tree_oak', 0.8] : null;
    if (g > 0) return u > -108 && isPark(u, v) > 3 ? sow(w, 0.55, [[0.8, 'tree_oak'], [0.2, 'tree_cypress']], 0.85) : isPark(u, v) < -4 ? (w < 0.12 ? ['tree_oak', 0.6] : null) : null; return isHillO(u, v) > 9 && quad(u, v, [-196, 120, 64, 84, -14]) > 0 && quad(u, v, [-130, 162, 60, 104, -12]) > 0 || v > 262 ? sow(w, 0.5, [[0.85, 'tree_oak'], [0.15, 'tree_cypress']], 0.95) : null;
  }]],
  fly: [
    { name: 'under the bridge between two continents', kind: 'under', room: 9, way: [[-10, -200, 34], [6, -120, 18], [22, -30, 10], [38, 60, 9.4], [50, 124, 9.6], [66, 190, 16], [86, 260, 34]] },
    { name: 'through the Roman aqueduct', kind: 'through', room: 8, way: [[-236, -200, 40], [-216, -140, 24], [-198, -84, 12], [-186, -44, 8.8], [-174, -2, 13], [-160, 48, 28], [-136, 104, 40]] },
    { name: 'round the minarets', kind: 'round', room: 10, way: orbit(-165, 152, 104, 60, 270, [46, 44]) },
  ],
};

// ==================== Santorini: a broken ring of an island round a flooded crater, white houses along the edge of its striped wall, a black lava island in the middle, a red gate of rock ====================
const SA_IN = [[-30, -62, 22], [-48, -52, 32], [-62, -38, 35], [-66, -16, 36], [-60, 4, 36], [-50, 22, 36], [-29, 48, 36], [0, 68, 36], [32, 80, 35], [56, 80, 33], [76, 70, 29], [88, 78, 13], [104, 92, 8], [122, 82, 11], [132, 62, 24], [152, 50, 23], [172, 32, 21], [174, 6, 18], [166, -20, 11]];   // the foot of the inner wall, and how high its edge stands
const SA_OUT = [[178, -34], [198, -20], [214, 4], [222, 30], [212, 62], [190, 98], [154, 132], [106, 154], [50, 162], [-4, 152], [-50, 130], [-92, 96], [-124, 56], [-150, 16], [-168, -20], [-172, -52], [-160, -80], [-140, -97], [-112, -106], [-84, -104], [-62, -97], [-44, -88], [-29, -79]];
const saEdge = curve(SA_IN, 6), saIsle = lazy(() => ringAt(saEdge.map(q => q.slice(0, 2)).concat(curve(SA_OUT, 6)))), saInAt = lineAt(saEdge.map(q => q.slice(0, 2))), saOutAt = lineAt(curve(SA_OUT, 6)), saHigh = f => saEdge[f.i][2] + (saEdge[min(saEdge.length - 1, f.i + 1)][2] - saEdge[f.i][2]) * f.k;
const SA_STAIR = [-61, 8, 78], SA_PORT = [-55, -22, 12, 48, 4], saPort = (u, v) => quad(u, v, SA_PORT), SA_MOLE = way([[-52, -44, 2.6], [-40, -46, 2.6], [-30, -40, 2.4]]);
const saLava = (u, v) => { const x = u - 54, y = v + 12, t = Math.atan2(y / 0.8, x), d = hypot(x, y / 0.8); return d - 31 * (1 + 0.16 * noise(Math.cos(t) * 2.4, Math.sin(t) * 2.4, 931) + 0.06 * noise(Math.cos(t) * 7, Math.sin(t) * 7, 932)); };
const SA_FIELDS = [[-106, -70, 40, 26, 10, 'vines'], [-78, -80, 16, 20, 24, 'wheat'], [-116, -38, 18, 14, 6, 'greens'], [-102, -14, 14, 20, 10, 'wheat'], [-140, -72, 34, 26, -18, 'vines'], [-146, -36, 26, 34, 8, 'wheat'], [-118, -56, 24, 24, 4, 'ploughed'], [-122, -24, 22, 28, 12, 'wheat'], [-136, 6, 30, 22, 26, 'vines'], [-112, 14, 24, 26, 30, 'ploughed'], [-98, 46, 26, 22, 40, 'vines'], [-114, 36, 16, 20, 40, 'wheat'], [-72, 82, 34, 20, 42, 'wheat'], [-40, 104, 34, 18, 28, 'vines'], [6, 122, 40, 18, 10, 'wheat'], [54, 126, 36, 18, -4, 'vines'], [100, 122, 30, 18, -18, 'wheat']];
const saInner = saEdge.map(q => q.slice(0, 2)), saLane = (o, a, b) => beside(saInner, o).filter((q, i) => { const e = saInner[i]; return i >= a && i <= b; }), saI = (u, v) => saInner.reduce((b, q, i) => (near(...q, u, v) < near(...saInner[b], u, v) ? i : b), 0);
const SA_A = saI(-40, -57), SA_B = saI(60, 79), SA_LANES = [16.6, 24.8, 33, 41.2, 49.4, 57.6].map((o, i) => saLane(o, saI(...[[-54, -48], [-46, -53], [-42, -56], [-42, -56], [-66, -26], [-66, -12]][i]), i < 4 ? SA_B : saI(...[[34, 80], [6, 70]][i - 4]))), SA_H = [['san_house_a', 11.4, 9], ['san_house_b', 11.6, 10.4], ['san_house_c', 11.8, 9.4], ['san_house_d', 10.8, 8.6], ['san_house_e', 10.6, 9.6]];
const saMain = (u, v) => { const d = saInAt(u, v); return saInAt.i >= SA_A - 1 && saInAt.i <= SA_B + 1 ? d : 99; };
const SANTORINI = {
  id: 'santorini', pic: 'eu-town-santorini', name: 'Santorini', at: [35.908, 25.361], bearing: 60, rim: [[20, 10, 180], [-50, -20, 146], [-100, -74, 92], [110, 20, 150], [40, -120, 120], [130, -100, 120]], fade: 36, wob: 9, drain: true, clear: [[0, 0, 300], [150, -130, 160]],
  top(u, v) {
    const s = -saIsle(u, v); if (s < 0) {
      const l = saLava(u, v); if (l < 26) { const r = near(u, v, 54, -12), H = 13 * (1 - max(0, r / 32) ** 1.3) + 2.6 * abs(noise(u / 7, v / 7, 933)), crater = r < 13 ? -7 * smooth(13, 5, r) : 0; return l < 0 ? max(SEA + 0.8, H + crater - 1) * smooth(0, 1, 1) : SEA - 0.6 - l * 0.7; }
      let q = -s; const inn = saInAt(u, v) < saOutAt(u, v); q = inn ? SEA - 1.4 - min(20, -s * 0.8) : clear(-s, 12, 11, 1.2); if (saPort(u, v) < 0.8 || SA_MOLE(u, v) < 0.6) q = max(q, SEA + 2.4); return q;
    }
    const d = saInAt(u, v), H = saHigh(saInAt), o = saOutAt(u, v), w = d + o, n = noise(u / 15, v / 15, 934), m = noise(u / 6, v / 6, 935), e = max(0, d + 2.6 * n + 1.1 * m);
    const wall = SEA + 0.4 + (H - SEA) * (0.80 * smooth(0, 11, e) + 0.20 * smooth(9, 30, e)), t = clamp((o - 17) / max(mix(20, 13, smooth(-30, -58, v)), mix(0.60, 0.42, smooth(-30, -58, v)) * w - 17), 0, 1), back = o < 11 ? SEA + 0.1 + o / 11 * 1.6 : mix(SEA + 1.7, 7, smooth(11, 18, o + 2 * n)) + (H - 7) * (t * 0.92 + 0.08 * smooth(0, 1, t)) + 0.7 * n; let q = min(wall, max(back, SEA + 0.1));
    const c = Math.cos(SA_STAIR[2] * RAD), z = Math.sin(SA_STAIR[2] * RAD), x = u - SA_STAIR[0], y = v - SA_STAIR[1], a = x * c + y * z, b = -x * z + y * c; if (abs(a) < 16 && b > -4 && b < 30) q = min(q, mix(SEA + 0.6 + 34.5 * clamp((b - 1) / 20, 0, 1), q, smooth(12, 16, abs(a)))); return q;
  },
  look(u, v, o) {
    bare(o); const s = -saIsle(u, v), n = noise(u / 22, v / 22, 936); if (s < 0) { calm(o); if (saLava(u, v) < 3) { paint(o, 'lava', 1); o.col = [0.24, 0.21, 0.21]; } else if (saPort(u, v) < 1 || SA_MOLE(u, v) < 1) stone(o); else if (s > -5) { paint(o, 'ash', 0.95); o.col = [0.3, 0.26, 0.26]; } return; }
    const d = saInAt(u, v), i = saInAt.i, H = saHigh(saInAt), O = saOutAt(u, v); if (d < 13) { o.rock = 1; o.tone = 0.2; o.floor = 0; const red = i < saI(-48, -52) || i > saI(56, 80) && i < saI(86, 76) || i > saI(128, 66) && i < saI(160, 44) || i > saI(172, 20); paint(o, 'crater', red ? 0.4 : 1); o.col = red ? [0.60, 0.26, 0.18] : [0.62, 0.50, 0.36]; return; }
    if (u > 172 && v < 12 || near(u, v, -32, -66) < 25 + 7 * noise(u / 9, v / 9, 937) && v > -86) { o.rock = 1; o.tone = 0.1; paint(o, 'crater', 0.4); o.col = [0.56, 0.44, 0.32]; return; }
    if (O < 24) { o.col = [0.80, 0.68, 0.46]; paint(o, 'ash', clamp(0.44 + (12.5 - O) / 20, 0, 0.95)); return; }
    if (i >= SA_A - 1 && i <= SA_B && d < (v < -34 ? 42 : v < -14 ? 50 : 64) && O > 24) { o.col = n > 0.25 ? [0.66, 0.68, 0.42] : [0.80, 0.75, 0.65]; return; }
    for (const f of SA_FIELDS) if (quad(u, v, f) < 0) return paint(o, f[5]); o.col = n > 0.1 ? [0.55, 0.62, 0.32] : [0.60, 0.60, 0.34];
  },
  paving: [...SA_LANES.map(p => p.filter(q => saOutAt(...q) > 25)).filter(p => p.length > 1).map(p => ({ line: p, from: -0.6, to: 0.75, color: '#f4efe4' })), { line: [[-55, -44], [-55, 0]], from: -4, to: 4, color: '#cfc5b4' }],
  paths: [{ p: [[-101, -50], [-120, -66], [-128, -78], [-120, -90]], w: 3.4, kind: 'dirt', lay: true }, { p: [[66, 106], [90, 116], [116, 112], [142, 96], [166, 72]], w: 4, kind: 'dirt', lay: true }],
  things: [
    ['san_arch', -13, -69, 4, { h: SEA, sink: 0.4, size: [1.08, 1.32, 1.05] }], ['san_stairs', ...SA_STAIR, { h: SEA + 1.2, sink: 0 }], ['san_port', -59.5, -26, 90, { h: SEA + 2.4, sink: 0.2, size: 0.95 }], ['light_red', -30, -40, 0, { size: 0.42, h: SEA + 2.4, sink: 0 }],
    ['san_church', -86, -38, 60, { size: 1.05 }], ['san_church', -52, 66, 45, { size: 0.9 }], ['san_church', 26, 112, 10, { size: 0.9 }], ['san_church', -102, 6, 80, { size: 0.86 }], ['san_church', -12, 92, 20, { size: 0.86 }],
    ...[[88, 126, 10], [108, 124, -10], [130, 116, -24], [150, 100, -40], [168, 82, -50]].map(([u, v, t], i) => ['san_mill', u, v, t, { size: 0.95 + 0.1 * step(i) }]),
    ...boats('yacht', [-10, 18, 40, 1.05], [40, 58, 120, 0.9], [70, -78, 60, 1.05], [-60, -160, 30, 1]), ...boats(['boat_fish_a', 'boat_fish_b', 'boat_fish_c'], [-44, -30, 90, 0.8], [-44, -18, 80, 0.8], [96, 78, 20, 0.8], [112, 74, -10, 0.8], [-120, -122, 40, 0.9]), ['sea_stack_a', 6, -66, 40, { h: SEA - 1, size: 0.22 }], ['sea_stack_b', 206, -44, 10, { h: SEA - 1, size: 0.3 }],
  ],
  build({ set, r, up }) {
    // rows of white cubes on terraces behind the rim, and heaps of them that hang over its edge
    const V = [[-86, -38, 15.4, 16.6, 60], [-52, 66, 13.4, 14.4, 45], [26, 112, 13.4, 14.4, 10], [-80, 11, 15, 11, 78], [-102, 6, 13, 14, 80], [-12, 92, 13, 14, 20]], ok = (u, v, lo = 22) => { const d = saMain(u, v); return d > 9 && d < (v < -34 ? 50 : v < -14 ? 58 : 70) && !(u > -60 && v < -56) && saOutAt(u, v) > lo; }; const B = []; let n = 0;
    SA_LANES.forEach((L, i) => along(L, 22, 10 + 7 * step(i)).forEach(([u, v, t]) => { const c = Math.cos(t * RAD), s = Math.sin(t * RAD), z = 1.04 + 0.06 * r(), a = u - s * 4, b = v + c * 4, P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [a + x * 10 * z * c - y * 3 * z * s, b + x * 10 * z * s + y * 3 * z * c]); const y = [-10, 0, 10].map(x => up(a + x * c, b + x * s)); if (max(...y) - min(...y) < 5.5 && [-10, 0, 10].every(x => ok(a + x * c, b + x * s)) && !V.some(q => [-10, -5, 0, 5, 10].some(x => quad(a + x * c, b + x * s, q) < 3))) { set('san_row_' + 'abcd'[n++ % 4], a, b, t + 180 + 4 * (r() - 0.5), { size: [z, z * (0.94 + 0.16 * r()), z], sink: 0.2, room: 0 }); B.push({ u: a, v: b, c, s, P, R: 10.6 * z }); } }));
    fill(set, r, up, SA_LANES, ['e', 'f', 'g'].map(q => ['san_row_' + q, 8.4, 6]), { keep: ok, voids: V, half: 0.7, fall: 6.5, sink: 0.2, sizes: [0.96, 1.06], gap: [0, 0.5], back: [0, 0.05], sides: [1], B });
    along(saLane(11.6, saI(-54, -48), SA_B), 15.5, 10).forEach(([u, v, t], i) => { if (i % 5 !== 3 && near(u, v, -74, 10) > 20) set('san_cliff_' + 'abc'[i % 3], u, v, t + 180, { h: up(u - Math.sin(t * RAD) * 3, v + Math.cos(t * RAD) * 3) + 0.2 - 1.6 * step(i), size: 0.96, room: 0 }); });
    fill(set, r, up, [[[84, 92], [96, 104], [110, 106], [126, 94]], [[90, 86], [104, 98], [120, 89]]], [['san_port', 25.8, 7.9], ['san_house_a', 11.4, 9], ['san_house_d', 10.8, 8.6], ['san_house_e', 10.6, 9.6]], { keep: (u, v) => saInAt(u, v) > 3 && saIsle(u, v) < -2, half: 1.8, fall: 5, sink: 0.2, sizes: [0.78, 0.92] });
  },
  trees: spot(['tree_cypress', 'tree_olive', 'tree_oak'], [[-96, -12], [-100, 2], [-92, 26], [-78, 50], [-64, 74], [-120, -44], [-134, -52], [-90, -72], [-128, -4], [-30, 92], [-8, 104], [44, 112], [74, 112]], 0.6, 0.9),
  plant: [[2600, (u, v, h, rise, w) => { const s = -saIsle(u, v); if (s < 22 || rise > 0.9 || saInAt(u, v) < 15 || saMain(u, v) < 62) return null; for (const f of SA_FIELDS) if (quad(u, v, f) < 1) return null; return sow(w, 0.2, [[0.6, 'tree_shrub'], [0.25, 'tree_olive'], [0.15, 'tree_opuntia']], 0.8); }]],
  fly: [
    { name: 'through the red gate of rock', kind: 'through', room: 8, way: [[-52, -236, 38], [-34, -180, 24], [-17, -120, 11], [-7.6, -69, 9], [6, -18, 18], [14, 26, 34], [22, 74, 58], [32, 130, 48]] },
    { name: 'round the inside of the crater', kind: 'round', room: 12, way: orbit(52, 2, 70, -40, 210, [18, 16, 36]) },
  ],
};

// ==================== Tuscany: a walled town with its many towers on a hill, the white road between cypresses, a farmhouse, vines, wheat and olives, a bay ====================
const TU_LAND = outline([[-420, 420], [-420, 150], [-330, 104], [-270, 72], [-222, 52], [-190, 34], [-168, 8], [-152, -20], [-138, -46], [-120, -68], [-104, -86], [-92, -106], [-82, -132], [-78, -170], [-90, -230], [-110, -420], [420, -420], [420, 420]]), tuS = (u, v) => -TU_LAND(u, v);
const TU_WALL = [[24, 20], [42, 6], [70, -4], [100, -2], [126, 10], [140, 32], [142, 58], [128, 82], [100, 96], [68, 94], [40, 78], [24, 52]], tuW = ringAt(curve(TU_WALL, 5, true).map(q => q.slice(0, 2))), TU_H = 21, TU_G1 = [27, 14], TU_G2 = [99, -3];
const TU_RIVER = [[190, -30, 9, 1.4], [150, -48, 9, 1.0], [118, -66, 10, 0.6], [92, -78, 10, 0.3], [66, -86, 11, 0.1], [42, -96, 11, 0], [29, -106, 12, -0.1], [27, -118, 12, -0.25], [37, -131, 13, -0.45]], tuRiver = way(TU_RIVER.map(([u, v, w]) => [u, v, w / 2]));
const TU_ROAD = [[150, -90], [118, -92], [92, -98], [70, -106], [56, -110], [47, -105], [34, -90], [18, -80], [0, -74], [-18, -64], [-32, -48], [-38, -30], [-32, -14], [-16, -4], [2, 0], [16, 6], [27, 14]], tuRoad = lineAt(TU_ROAD), TU_R2 = [[99, -4], [102, -16], [94, -30], [70, -34], [46, -32], [28, -28], [14, -30]], TU_R3 = [[102, -16], [122, -34], [150, -44], [186, -46], [230, -60]];
const TU_FARM = [18, -46, 8], TU_FIELDS = [[-58, -78, 44, 40, 24, 'vines'], [-72, -12, 40, 30, 28, 'vines'], [84, -52, 46, 26, -14, 'vines'], [-100, -26, 40, 34, 30, 'wheat'], [-114, 34, 48, 30, 14, 'wheat'], [152, -14, 46, 34, -18, 'wheat'], [122, -110, 56, 22, 4, 'ploughed'], [-52, 24, 30, 24, 26, 'ploughed'], [-150, 74, 44, 26, 6, 'ploughed'], [-108, 78, 36, 28, 4, 'greens'], [-190, 100, 40, 26, 0, 'wheat'], [176, 40, 40, 34, 10, 'ploughed'], [170, 84, 44, 34, -8, 'wheat'], [120, 128, 50, 30, 6, 'vines'], [40, 136, 48, 30, -4, 'wheat'], [-20, 128, 40, 30, 8, 'greens']], TU_POPPIES = [[-52, -46, 20, 7, 24], [40, -66, 28, 8, -6], [-4, -100, 16, 8, 0], [84, -98, 26, 10, -10], [58, -14, 14, 5, 0], [-12, -118, 18, 6, 4]];
const tuHills = (u, v) => max(TU_H * smooth(62, 4, max(0, tuW(u, v))) ** 1.1, 23 * smooth(62, 6, near(u, v, -62, 76)), lump(u, v, -120, 60, 80, 60, 12), lump(u, v, 170, 40, 80, 90, 13), lump(u, v, -170, 130, 100, 70, 17), lump(u, v, 120, 160, 120, 60, 22), lump(u, v, 0, 170, 90, 50, 20)) + 1.2 * noise(u / 26, v / 26, 941);
const tuLand = (u, v) => { const e = tuRiver(u, v), h = 3 + 5 * lump(u, v, 14, -44, 70, 40, 1, 1) + tuHills(u, v) + 0.8 * noise(u / 40, v / 40, 942); return mix(0.9 + max(0, 0.6 * (u + 20) / 100), h, smooth(4, 34, e)); };
const TU_STREETS = [...lines('minor', [[30, 18], [48, 28], [70, 38], [96, 46], [126, 54]], [[99, 4], [96, 24], [94, 46], [86, 66], [76, 84]], [[48, 28], [50, 48], [62, 66], [84, 68], [110, 66]], [[96, 24], [116, 26], [128, 38]]), ...lines('minor', [[64, 8], [70, 38]])], tuTown = (u, v) => tuW(u, v) < -3.4;
const TUSCANY = {
  id: 'tuscany', pic: 'eu-town-tuscany', name: 'Tuscany', at: [43.002, 11.282], bearing: 330, rim: [[0, -4, 142], [-80, 0, 118], [90, -10, 118], [104, 42, 82], [-130, 34, 82], [40, 60, 108]], fade: 34, wob: 8, drain: true, clear: [[0, 0, 200], [180, 0, 130], [-140, 60, 130], [60, 130, 110], [60, -150, 90]],
  top: (u, v) => { const s = tuS(u, v), h = tuLand(u, v); return coast(s, h, 13, 16, 8); },
  look(u, v, o) {
    bare(o); const s = tuS(u, v); if (s < 0) return calm(o); if (s < 14) { o.col = SAND; return; } const n = noise(u / 26, v / 26, 943), m = noise(u / 9, v / 9, 944); if (tuW(u, v) < 0) { o.col = [0.80, 0.72, 0.58]; return; } o.col = n > 0.2 ? [0.60, 0.72, 0.32] : m > 0.2 ? [0.52, 0.68, 0.28] : [0.56, 0.70, 0.30];
    if (tuRiver(u, v) < 3) { o.col = [0.72, 0.66, 0.50]; return; } for (const f of TU_FIELDS) if (quad(u, v, f) < 0 && tuRoad(u, v) > 6) return paint(o, f[5]); for (const f of TU_POPPIES) if (quad(u, v, f) + 2 * m < 0) return paint(o, 'poppies', 0.8);
  },
  rivers: [{ n: 'the Elsa', p: TU_RIVER }],
  city: { at: [84, 46], size: 1, style: 'eus_tus', square: null, door: false, roads: () => false, streets: [], exact: true, houses: false },
  paths: [{ p: TU_ROAD, w: 4.6, kind: 'dirt', lay: true, bridge: { kind: 'none' } }, { p: TU_R2, w: 3.6, kind: 'dirt', lay: true }, { p: TU_R3, w: 4, kind: 'dirt', lay: true }, { p: [[-40, 60], [-52, 66], [-60, 70]], w: 2.6, kind: 'foot' }, { p: [[-38, -8], [-46, 20], [-40, 46], [-40, 60]], w: 2.8, kind: 'foot' }],
  paving: [...TU_STREETS.map(q => ({ line: q.p, from: -1.8, to: 1.8, color: '#d8c9aa' })), { ring: [[74, 26], [92, 28], [90, 44], [72, 40]], color: '#dccfb4', lift: 0.3 }],
  things: [['tus_hall', 74, 58, 14], ['tus_church', 84, 36, 6, { size: 1.05 }], ['tus_farm', ...TU_FARM, { size: 1.12 }], ['tus_chapel', -62, 76, 14, { size: 1.15 }], ['tus_bridge', 41, -97.5, -46 + 180, { h: -0.2, sink: 0, size: [1, 1.05, 0.9] }], ...boats(['yacht', 'boat_fish_b'], [-190, -50, 40, 1], [-150, -110, 80, 1])],
  build({ set, r, up }) {
    const W = curve(TU_WALL, 5, true).map(q => q.slice(0, 2)); W.push(W[0]); let i = 0; for (const [u, v, t] of along(W, 14.2)) { const g = min(near(u, v, ...TU_G1), near(u, v, ...TU_G2)); if (g > 8) set('tus_wall', u, v, t, { size: [1, 1, 1], sink: 0, room: 0 }); if (i++ % 3 === 0 && g > 14) set('tus_bastion', ...at([u, v, t], 7), t, { sink: 0, room: 0 }); }
    set('tus_gate', ...TU_G1, face(-0.8, -0.6), { sink: 0.3, room: 0 }); set('tus_gate', ...TU_G2, 0, { sink: 0.3, room: 0 });
    const T = [[40, 30, 'a'], [52, 14, 'c'], [58, 40, 'd'], [46, 62, 'b'], [68, 80, 'c'], [90, 82, 'a'], [104, 74, 'b'], [118, 62, 'd'], [130, 46, 'a'], [122, 20, 'c'], [106, 14, 'e'], [104, 36, 'b'], [78, 10, 'a']], V = [[74, 58, 24, 17, 14], [84, 35, 13, 26, 6], [82, 34, 20, 18, 0], ...T.map(([u, v]) => [u, v, 7.4, 7.4])]; T.forEach(([u, v, k], j) => set('tus_tower_' + k, u, v, 6, { sink: 0, room: 0, size: [0.92, 0.92, 0.62 + 0.16 * step(j)] }));
    fill(set, r, up, [...TU_STREETS, { p: W, cls: 'minor' }], [['tus_house_a', 8.2, 8], ['tus_house_b', 10.4, 8.8], ['tus_house_c', 10.6, 9.2]], { keep: (u, v) => tuW(u, v) < -3.2, voids: V, half: 2, sizes: [0.7, 0.9], fall: 4, sink: 0, trees: ['tree_cypress', 'tree_olive'] });
  },
  trees: [...rowOf(['tree_cypress'], beside(TU_ROAD, 6).slice(7), 8.5, 1.05, 1.4), ...rowOf(['tree_cypress'], beside(TU_ROAD, -6).slice(7), 8.5, 1.05, 1.4), ...spot(['tree_cypress'], [[-71, 74], [-53, 78], [38, -36], [42, -44], [-90, -48], [-86, -46], [112, -70], [118, -68], [66, -22], [-30, 42], [-26, 46]], 1.1, 1.4),
    ...[[-26, -100, 34, 22, 6], [96, -18, 40, 14, -8], [134, -10, 26, 24, -20], [-10, 40, 36, 22, 20]].flatMap(q => { const L = []; for (let x = -q[2] / 2; x <= q[2] / 2; x += 8) for (let y = -q[3] / 2; y <= q[3] / 2; y += 7.5) L.push(at([q[0], q[1], q[4]], x, y)); return spot(['tree_olive'], L.filter(([u, v]) => tuRoad(u, v) > 5 && tuRiver(u, v) > 5), 0.85, 1.1); })],
  plant: [[3000, (u, v, h, rise, w) => { const s = tuS(u, v); if (s < 16 || tuW(u, v) < 5 || tuRoad(u, v) < 8 || quad(u, v, [...TU_FARM.slice(0, 2), 36, 28, 8]) < 0 || near(u, v, -62, 76) < 14) return null; for (const f of TU_FIELDS) { const q = quad(u, v, f); if (q < 1) return null; if (q < 6) return sow(w, 0.4, [[0.6, 'tree_shrub'], [0.3, 'tree_oak'], [0.1, 'tree_cypress']], 0.75); } if (tuRiver(u, v) < 14) return tuRiver(u, v) > 2 ? sow(w, 0.45, [[0.6, 'tree_oak'], [0.4, 'tree_shrub']], 0.8) : null; return sow(w, s < 34 ? 0.15 : 0.07, [[0.6, 'tree_oak'], [0.25, 'tree_shrub'], [0.15, 'tree_cypress']], 1); }]],
  fly: [
    { name: 'slalom between the stone towers', kind: 'between', room: 8, way: [[-40, -80, 46], [0, -30, 42], [32, 22, 44], [62, 59, 52], [84, 96, 50], [108, 140, 60]] },
    { name: 'along the cypress road', kind: 'over', room: 9, way: [[110, -190, 36], [76, -140, 26], [36, -96, 21], [-6, -70, 16], [-36, -36, 18], [-48, 10, 28], [-36, 62, 32]] },
  ],
};

// ==================== Dubrovnik: the walled town on its rock in the sea, orange roofs, the old harbour, two fortress rocks, a grey mountain and green islands ====================
const DU_WALL = [[14, -70], [-16, -66], [-38, -50], [-54, -27], [-58, 2], [-54, 32], [-46, 62], [-34, 90], [-12, 106], [24, 108], [66, 102], [110, 98], [144, 90], [152, 64], [148, 36], [142, 8], [132, -14], [108, -14], [84, -22], [60, -22], [55, -42], [50, -60]], duW = ringAt(DU_WALL);
const DU_LAND = outline([[8, -78], [-20, -75], [-46, -57], [-63, -30], [-67, 2], [-62, 34], [-54, 66], [-44, 94], [-36, 112], [-44, 128], [-46, 144], [-34, 158], [-14, 164], [2, 178], [16, 210], [14, 250], [40, 300], [60, 420], [420, 420], [420, -420], [250, -420], [214, -300], [186, -210], [160, -150], [146, -112], [142, -88], [150, -66], [152, -48], [142, -32], [122, -25], [100, -25], [84, -31], [66, -31], [62, -48], [58, -66], [44, -86], [26, -88]]), duS = (u, v) => -DU_LAND(u, v);
const DU_LOK = [-156, 28, 52, 31, 8], DU_ISL = [[-206, 128, 30, 16, 10, 9], [-196, 220, 36, 17, 6, 12], [-128, 236, 24, 12, -8, 7]], DU_ROCK = [-104, 128], DU_LOV = [-24, 140];
const duIsle = (u, v, [a, b, x, y, t], H, seed) => { const c = Math.cos(t * RAD), z = Math.sin(t * RAD), p = u - a, q = v - b, X = (p * c + q * z) / x, Y = (q * c - p * z) / y, d = hypot(X, Y) * (1 + 0.14 * noise(X * 1.6, Y * 1.6, seed)) + 0.05 * noise(u / 8, v / 8, seed); return d > 1.6 ? -40 : d < 1 ? SEA + 0.4 + (H - 0.4) * (0.34 * smooth(1, 0.9, d) + 0.66 * (1 - d * d) ** 0.8) : SEA - 0.5 - (d - 1) * min(x, y) * 0.5; };
const duPeaks = range(951, 8, [[[330, -140, 78], [312, -60, 104], [296, 20, 118], [286, 100, 108], [270, 180, 92], [262, 260, 74], [250, 340, 60]]], [], { step: 26 }, 3);
const DU_MAIN = [[74, -12], [62, 16], [50, 56], [42, 104]], duMain = lineAt(DU_MAIN), DU_COAST = [[196, -190], [180, -140], [168, -98], [170, -64], [176, -30], [174, 10], [180, 50], [176, 92], [150, 122], [110, 134], [70, 146], [48, 180], [46, 230], [66, 290]], duCoast = lineAt(DU_COAST);
const duGround = (u, v) => { const q = duW(u, v), town = 5 + 9 * smooth(16, 66, duMain(u, v)) * smooth(10, -50, u) + 7 * smooth(30, 100, v) * smooth(70, 150, u); const out = 6 + 0.20 * max(0, u - 146) + 0.13 * max(0, v - 112) + 2 * noise(u / 34, v / 34, 952) + lump(u, v, 60, 210, 90, 70, 20) + lump(u, v, 150, 260, 100, 90, 20); return q < 0 ? town : mix(town, max(out, duPeaks(u, v)), smooth(0, 16, q)); };
const DU_ST = [{ p: longer(DU_MAIN, 2), cls: 'major' }, ...lines('minor', [[104, -6], [98, 26], [88, 62], [82, 98]], [[34, -52], [28, -18], [14, 20], [4, 60], [2, 98]], [[4, -58], [-10, -20], [-24, 20], [-24, 58], [-14, 92]], [[-30, -42], [-42, -10], [-44, 24], [-38, 60]], [[130, 0], [124, 36], [118, 90]]), ...lines('minor', [[34, -40], [-2, -40], [-32, -36]], [[72, -8], [26, -10], [-14, -8], [-44, -4]], [[62, 16], [16, 16], [-24, 18], [-44, 20]], [[138, 12], [100, 14], [62, 16]], [[54, 42], [8, 42], [-26, 42], [-42, 42]], [[136, 38], [94, 42], [54, 42]], [[46, 72], [2, 72], [-22, 72], [-38, 70]], [[136, 66], [88, 66], [46, 72]])];
const DU_HILL = [[[160, 100], [186, 94], [196, 56], [196, 10], [194, -40], [188, -90], [190, -140]], [[84, 144], [90, 180], [96, 220]], [[48, 190], [92, 196], [134, 190], [176, 160]], [[140, 126], [140, 160], [134, 200]]], DU_H = [['dub_house_a', 8, 8.6], ['dub_house_b', 10.6, 8.8], ['dub_house_c', 10.8, 8.4], ['dub_house_d', 7.2, 9.4]], DU_T = ['#ffffff', '#fff4e0', '#f7ead2', '#fffaf0'];
const DU_MOLE = way([[74, -76, 4], [96, -72, 4.4], [118, -66, 4]]), DU_MOLE2 = way([[46, -84, 3], [50, -98, 3], [44, -108, 3.4]]), DU_PIER = way([[76, -28, 3], [82, -48, 3]]);
const DUBROVNIK = {
  id: 'dubrovnik', pic: 'eu-town-dubrovnik', name: 'Dubrovnik', at: [42.476, 18.424], bearing: 320, rim: [[30, 10, 220], [-120, 60, 150], [150, 60, 180], [80, 160, 170], [-130, 170, 130]], fade: 40, wob: 9, drain: true, clear: [[0, 0, 280], [-120, 140, 180], [160, -100, 200]],
  top(u, v) {
    const s = duS(u, v), n = noise(u / 9, v / 9, 953); let q;
    if (s < 0) { q = u > 40 && v < -20 ? SEA - 0.7 - min(5, -s * 0.12) : clear(-s, 9, 13, 1.6); if (u < 60 || v > 0) q = max(q, SEA - 0.4 - 0.45 * -s + 1.6 * n * smooth(-9, -1, s)); q = max(q, duIsle(u, v, DU_LOK, 15, 954), ...DU_ISL.map((I, i) => (abs(u - I[0]) < 70 && abs(v - I[1]) < 50 ? duIsle(u, v, I, I[5], 955 + i) : -40)));
      const r = near(u, v, ...DU_ROCK) + 3 * n; if (r < 40) q = max(q, r < 14 ? 13 : r < 24 ? mix(13, SEA + 1.5, smooth(14, 24, r)) : SEA + 0.6 - (r - 24) * 0.5); if (DU_MOLE(u, v) < 0.4) q = SEA + 1.9; if (DU_MOLE2(u, v) < 0.4 || DU_PIER(u, v) < 0.4) q = SEA + 1.6; return q; }
    const g = duGround(u, v), harbour = u > 58 && u < 136 && v < -10 || u > 118 && u < 160 && v > -70 && v < -20, l = near(u, v, ...DU_LOV) + 2.5 * n; q = harbour ? quay(s, SEA + 2.4 + max(0, s - 6) * 0.34 * smooth(4, 10, s), 4) : rocky(s + 1.5 * n, g, 8); if (harbour) q = min(q, g);
    if (duW(u, v) > 0 && v < 118 && u < 60 && !harbour) q = min(q, SEA + 0.5 + s * 0.95 + 1.3 * n); if (l < 34) q = max(q, l < 13 ? 15 : mix(15, SEA + 0.5, smooth(13, 27, l))); return q;
  },
  look(u, v, o) {
    bare(o); const s = duS(u, v), n = noise(u / 22, v / 22, 956), w = duW(u, v), p = duPeaks(u, v), c = duCoast(u, v); if (DU_MOLE(u, v) < 1 || DU_MOLE2(u, v) < 1 || DU_PIER(u, v) < 1) return stone(o);
    if (s < 0) { calm(o); if (near(u, v, ...DU_ROCK) < 36 || s > -5) return crag(o); if (!(abs(u) > 90)) return; if (duIsle(u, v, DU_LOK, 15, 954) > 3 || DU_ISL.some((I, i) => duIsle(u, v, I, I[5], 955 + i) > 2.4)) { o.style = null; o.s = 0; o.wood = 0.9; o.col = [0.36, 0.55, 0.26]; o.biome = 'forest'; } else if (max(duIsle(u, v, DU_LOK, 15, 954), ...DU_ISL.map((I, i) => duIsle(u, v, I, I[5], 955 + i))) > -5) crag(o); return; }
    if (w < 1.5) { o.col = [0.86, 0.81, 0.71]; return; } if (s < 9 && (u > 58 && u < 136 && v < -10 || u > 118 && u < 162 && v > -70 && v < -20)) return stone(o); if (s < 11 || near(u, v, ...DU_LOV) < 28) return crag(o);
    if (p > 22) { const q = p + 26 * n; if (q > 52) { o.rock = 1; o.tone = 0.8; o.floor = 40; paint(o, 'greywall', 1); } else o.wood = 0.6; o.col = n > 0.1 ? [0.46, 0.61, 0.31] : [0.58, 0.65, 0.40]; return; } if (n > 0.05 && c > 7) { o.wood = 0.7; o.col = [0.40, 0.57, 0.27]; return; } o.col = [0.60, 0.67, 0.38];
  },
  city: { at: [40, 30], size: 2, style: 'eus_dub', square: null, door: false, roads: () => false, streets: [], exact: true, houses: false },
  paths: [{ p: DU_COAST, w: 6, kind: 'road', lay: true }, ...DU_HILL.map(p => ({ p, w: 4.2, kind: 'road', lay: true }))],
  paving: [...DU_ST.map(q => ({ line: q.p, from: q.cls === 'major' ? -3.4 : -1.7, to: q.cls === 'major' ? 3.4 : 1.7, color: q.cls === 'major' ? '#efe7d6' : '#ddd2bd', lift: q.cls === 'major' ? 0.3 : 0.24 })), { line: curve([[58, -66], [62, -48], [66, -31], [84, -31], [100, -25], [122, -25], [142, -32], [152, -48]], 5).map(q => q.slice(0, 2)), from: 0.6, to: 6, color: '#e4dcc8', h: SEA + 2.5 }],
  things: [
    ['dub_fort', 34, -74, 24, { sink: 0, h: 5 }], ['dub_minceta', 148, 92, 0, { sink: 0, h: 14, size: 1.1 }], ['dub_lovrijenac', ...DU_LOV, 30, { h: 14.6, sink: 0 }], ['dub_lovrijenac', ...DU_ROCK, -14, { h: 12.6, sink: 0, size: 0.94 }], ['dub_church', 24, -34, 16, { size: 1.05 }], ['dub_church', -22, 4, 80, { size: 0.86 }], ['dub_belfry', 82, -9, 0, { size: 1.1 }], ['dub_arsenal', 71, -27.5, 0, { h: SEA + 2.4, sink: 0, size: 0.8 }],
    ['light_red', 74, -76, 0, { h: SEA + 1.9, sink: 0, size: 0.4 }], ['light_iron', 44, -108, 0, { h: SEA + 1.6, sink: 0, size: 0.4 }], ['ship_old', -72, -82, 200, { h: 'water', sink: 0, size: 1, room: 0 }],
    ...boats(['boat_fish_a', 'yacht', 'boat_fish_b', 'boat_fish_c'], ...Array.from({ length: 26 }, (_, i) => [90 + (i % 7) * 8 + 3 * step(i), -62 + Math.floor(i / 7) * 8.5 + 2 * step(i, 0.37), 80 + 20 * step(i, 0.7), 0.5 + 0.2 * step(i)])), ...boats(['yacht', 'ferry'], [-110, -40, 40, 1], [-60, 190, 80, 0.9]),
  ],
  build({ set, r, up }) {
    const W = DU_WALL.concat([DU_WALL[0]]); for (let i = 1; i < W.length; i++) { const [a, b] = [W[i - 1], W[i]], l = hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 18) || 1, t = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD; for (let k = 0; k < n; k++) { const u = a[0] + (b[0] - a[0]) * (k + 0.5) / n, v = a[1] + (b[1] - a[1]) * (k + 0.5) / n; if (near(u, v, 34, -70) < 16) continue; set('dub_wall', u, v, t + 180, { size: [l / n / 17.4, 1, 1], h: min(up(u, v), 16), sink: 0, room: 0 }); } if (i % 2 === 0 && near(...b, 34, -70) > 24 && near(...b, 148, 92) > 16) set('dub_tower', b[0], b[1], t, { h: min(up(...b), 16), sink: 0, room: 0, size: 0.86 }); }
    const V = [[24, -34, 18, 24, 16], [-22, 4, 15, 21, 80], [82, -9, 7, 7], [34, -74, 40, 34, 24], [71, -20, 24, 16]]; fill(set, r, up, DU_ST, DU_H, { keep: (u, v) => duW(u, v) < -3.4, voids: V, half: 2.5, tints: DU_T, sizes: [0.86, 1.04], fall: 4, sink: 0.2, trees: ['tree_cypress', 'tree_orange'] });
    fill(set, r, up, [...DU_HILL, DU_COAST], DU_H, { keep: (u, v) => duS(u, v) > 9 && duW(u, v) > 12 && duPeaks(u, v) < 44 && near(u, v, ...DU_LOV) > 34 && v < 270, half: 4, tints: DU_T, sizes: [0.86, 1.06], gap: [2, 8], fall: 4.5, sink: 0.2 });
  },
  plant: [[7000, (u, v, h, rise, w) => { const s = duS(u, v); if (s < 0) return h > 4 && (duIsle(u, v, DU_LOK, 15, 954) > 3 || u < -100 && v > 100) ? sow(w, 0.95, [[0.6, 'tree_umbrella'], [0.3, 'tree_oak'], [0.1, 'tree_cypress']], 0.85) : null; if (s < 10 || duW(u, v) < 9 || rise > 0.9 || duCoast(u, v) < 6) return null; { const q = duPeaks(u, v) + 26 * noise(u / 22, v / 22, 956); if (q > 52) return w < 0.05 ? ['tree_shrub', 1.3] : null; } return sow(w, noise(u / 22, v / 22, 956) > 0.05 ? 0.6 : 0.16, [[0.45, 'tree_oak'], [0.3, 'tree_cypress'], [0.25, 'tree_umbrella']], 0.9); }]],
  fly: [
    { name: 'between the walls and the fortress rock', kind: 'between', room: 10, way: [[-150, -120, 40], [-112, -60, 24], [-84, 4, 16], [-74, 62, 14], [-66, 122, 15], [-66, 180, 24], [-60, 240, 40]] },
    { name: 'round the old harbour', kind: 'round', room: 10, way: [[-50, -200, 38], [16, -156, 20], [74, -128, 14], [130, -130, 18], [184, -154, 26], [240, -190, 40]] },
  ],
};

// ==================== Vesuvius: the broad double mountain, the buried town at its foot, a pastel town round its bay, a castle in the water, a steep coast with stacked houses and rocks in the sea ====================
const VE_BAY = [[-92, -180], [-88, -134], [-80, -108], [-66, -90], [-52, -72], [-40, -48], [-12, -26], [32, -10], [70, -12]], VE_LAND = outline([[-420, -420], [-100, -420], ...VE_BAY, [82, -34], [112, -46], [144, -50], [160, -36], [164, 0], [156, 40], [160, 84], [152, 130], [164, 200], [190, 420], [-420, 420]]), veS = (u, v) => -VE_LAND(u, v), veBay = curve(VE_BAY, 6).map(q => q.slice(0, 2));
const volcano = (u, v, a, b, R, H, seed, cut, bowl, p) => { const x = u - a, y = v - b, d = hypot(x, y) / R; if (d >= 1) return 0; const t = Math.atan2(y, x), g = abs(((t / 6.283 * 15 + 0.4 * noise(d * 3, t * 1.4, seed) + 100) % 1) * 2 - 1), k = 1 - d, raw = p ? 0.42 * k + 0.72 * k ** p : 0.55 * k ** 1.9 + 0.62 * k ** 1.15, top = cut; return H * (raw > top ? top - bowl * smooth(top, top + 0.12, raw) : raw) * (1 - 0.13 * g * smooth(0, 0.35, k) * smooth(0.92, 0.6, k)); };
// A broad fire mountain: summit at (a, b), H high, its foot L, R, F, K metres away to the left, to the right, in front and behind; the crater's rim c metres from the middle, its bowl `bowl` deep
const broad = (u, v, a, b, H, L, R, F, K, c, bowl, seed) => { const x = u - a, y = v - b, r = max(0.1, hypot(x, y)), d = hypot(x / (x < 0 ? L : R), y / (y < 0 ? F : K)); if (d >= 1) return 0; const e = c * d / r, k = 1 - max(0, (d - e) / (1 - e)), t = Math.atan2(y, x), g = abs(((t / 6.283 * 13 + 0.5 * noise(d * 3, t * 1.4, seed) + 100) % 1) * 2 - 1); return r < c ? H - bowl * smooth(c, c * 0.45, r) : H * (0.78 * k + 0.22 * k * k) * (1 - 0.15 * g * smooth(0, 0.3, k) * smooth(0.97, 0.7, k)); };
const VE_TOP = [-62, 182], veMount = (u, v) => { const a = broad(u, v, ...VE_TOP, 87, 200, 215, 104, 110, 14, 9, 961), b = broad(u, v, -138, 176, 76, 150, 140, 98, 106, 8, 4, 962); return max(a, b) + 0.10 * min(a, b); };
const veHead = (u, v) => { const s = veS(u, v), k = smooth(62, 104, u + 0.14 * v + 6 * noise(u / 26, v / 26, 963)); return k * (12 + 26 * smooth(0, 52, s) + lump(u, v, 134, 60, 50, 70, 14) + 3 * noise(u / 18, v / 18, 964)); };
const VE_POMP = [-150, 16, 36], VE_ARENA = [-62, 62, 20], VE_CASTLE = [-6, -88], VE_TER = [-184, -64, 24], VE_GAP = way([[-52, -74, 1.8], [-26, -84, 1.8]]);
const vePomp = (u, v) => quad(u, v, [VE_POMP[0], VE_POMP[1], 126, 68, VE_POMP[2]]), veTer = (u, v) => quad(u, v, [VE_TER[0], VE_TER[1], 78, 46, VE_TER[2]]);
const veLand = (u, v) => { const x = (u - VE_TER[0]) * Math.sin(-VE_TER[2] * RAD) + (v - VE_TER[1]) * Math.cos(VE_TER[2] * RAD), ter = smooth(16, 0, veTer(u, v)) * (3.2 * Math.floor((x + 27) / 11) + 1.5); return 3.2 + 1.2 * noise(u / 60, v / 60, 965) + max(veMount(u, v), 0) * smooth(4, 40, vePomp(u, v)) * smooth(34, 66, near(u, v, ...VE_ARENA.slice(0, 2))) + max(0, ter) + lump(u, v, -230, -20, 80, 70, 12); };
const veLane = o => beside(veBay, o).filter(([u, v]) => v > -150), VE_ST = [{ p: veLane(15), cls: 'major' }, { p: veLane(35).filter(([u]) => u < 74), cls: 'minor' }, { p: veLane(54).filter(([u]) => u < 68), cls: 'minor' }, ...lines('minor', [[-130, -140], [-128, -118], [-122, -96]], [[-150, -122], [-126, -118], [-104, -122]], [[-140, -98], [-122, -96], [-108, -98]]), ...[[-88, -120], [-74, -100], [-54, -76], [-41, -50], [-14, -28], [14, -17], [44, -10]].map(([a, b]) => { const i = veBay.reduce((m, q, k) => (near(...q, a, b) < near(...veBay[m], a, b) ? k : m), 0), f = o => beside(veBay, o)[i]; return { p: longer([f(13), f(40), f(53)], 1), cls: 'minor' }; })];
const VE_STACK = [[[84, -20], [96, -30], [116, -34], [146, -38]], [[92, 6], [104, -12], [124, -20], [150, -22]], [[98, 30], [112, 8], [132, -4], [154, -6]]], VE_H = [['ves_house_a', 10, 8.6], ['ves_house_b', 9.2, 9.4], ['ves_house_c', 12.6, 9], ['ves_house_a', 10, 8.6], ['ves_house_b', 9.2, 9.4], ['ves_house_c', 12.6, 9], ['ves_house_d', 19, 17.8]], VE_T = ['#fdeedd', '#f9d6d0', '#fff6e4', '#fbece8', '#f3c8c2', '#ffffff', '#fae2bd', '#f8e0e0', '#e6efe8', '#ffd9cc'];
const VESUVIUS = {
  id: 'vesuvius', pic: 'eu-geo-vesuvius', name: 'Mount Vesuvius', at: [40.786, 14.745], bearing: 90, kind: 0.2, rim: [[0, 0, 152], [-150, 20, 90], [-104, -60, 74], [-200, 60, 98], [-100, 150, 146], [82, -10, 100], [60, 100, 100], [140, -40, 58]], fade: 32, wob: 7, drain: true, clear: [[0, 0, 200], [-100, 160, 190], [120, 0, 130]],
  top(u, v) {
    const s = veS(u, v), n = noise(u / 9, v / 9, 966), steep = smooth(64, 84, u); const land = veLand(u, v), H = max(land, veHead(u, v)); let q; if (s < 0) q = steep > 0.5 ? SEA - 0.6 - min(11, -s * 0.5) : clear(-s, 16, 12, 1.4); else q = mix(beach(s, land, 9, 6), rocky(s + 2.2 * n, H, 9), steep);
    if (s < 0) { const c = hypot((u - VE_CASTLE[0]) / 25, (v - VE_CASTLE[1]) / 19) + 0.10 * n; if (c < 2) q = max(q, c < 1 ? SEA + 5.4 * smooth(1, 0.82, c) + 0.3 : SEA - 0.3 - (c - 1) * 10); if (VE_GAP(u, v) < 0.6) q = max(q, SEA + 2.2); } return q;
  },
  look(u, v, o) {
    bare(o); const s = veS(u, v), n = noise(u / 24, v / 24, 967), m = noise(u / 9, v / 9, 968), h = veMount(u, v), hd = veHead(u, v); if (s < 0) { calm(o); if (near(u, v, ...VE_CASTLE) < 32) { crag(o); o.col = [0.72, 0.62, 0.47]; } else if (VE_GAP(u, v) < 1) stone(o); else if (u > 78 && s > -5) crag(o); return; }
    if (u > 78 && s < 6) return crag(o); if (hd > 9 && u > 70) { o.rock = 1; o.tone = 0.4; o.floor = 2; paint(o, 'cliff', 0.95); o.col = m > -0.1 ? [0.44, 0.60, 0.28] : [0.56, 0.66, 0.34]; o.wood = 0.3; return; } if (s < 9.5) { o.col = SAND; return; }
    if (vePomp(u, v) < 0) { o.col = [0.87, 0.80, 0.66]; return; } if (near(u, v, ...VE_ARENA.slice(0, 2)) < 40) { o.col = [0.72, 0.70, 0.42]; return; } if (veTer(u, v) < 3) return paint(o, 'terraces', 0.9);
    if (h > 14 + 7 * n) { paint(o, 'cinder', smooth(14, 32, h + 7 * n)); o.col = h > 26 ? [0.47, 0.36, 0.36] : [0.50, 0.62, 0.30]; return; } if (h > 6) { o.wood = 0.3; o.col = n > 0.1 ? [0.44, 0.60, 0.27] : [0.56, 0.68, 0.32]; return; }
    if ((veBayD(u, v) < 70 || v < -90 && u > -158) && u < 78 && v > -152) { o.col = [0.82, 0.76, 0.65]; return; } o.col = n > 0.12 ? [0.54, 0.68, 0.30] : [0.62, 0.70, 0.36]; if (m > 0.25 && v > 40) paint(o, 'gold', 0.5);
  },
  city: { at: [-60, -20], size: 2, style: 'eus_ves', square: null, door: false, streets: VE_ST, exact: true, houses: false },
  paths: [{ p: [[-88, -34], [-100, -20], [-112, -6]], w: 4.5, kind: 'dirt', lay: true }, { p: [[78, 2], [86, -20], [98, -27], [122, -30], [152, -34]], w: 4, kind: 'road', lay: true }],
  falls: [{ steam: VE_TOP, h: 56, size: 1.7, w: 5 }],
  paving: [{ line: veLane(0), from: 9.5, to: 12, color: '#e0d6c4', free: false }],
  things: [
    ['ves_arena', ...VE_ARENA, { size: 1.02 }], ['ves_castel', ...VE_CASTLE, -12, { h: SEA + 5.2, sink: 0, size: 1.04 }], ['ves_faraglione', 166, -84, -14, { h: SEA - 1, sink: 0, size: [1.06, 1.14, 1] }], ['ves_rock_a', 138, -64, 20, { h: SEA - 1.5, sink: 0, size: 0.86 }], ['ves_rock_b', 118, -72, 0, { h: SEA - 1.5, sink: 0, size: 0.8 }],
    ['pier', 28, -20, 100, { h: 'water', size: 0.7 }], ['pier', -72, -112, 200, { h: 'water', size: 0.7 }], ...boats(['ferry', 'ist_ferry'], [44, -110, 20, 1.1], [60, -44, 140, 0.8]), ...boats(['boat_fish_a', 'boat_fish_b', 'boat_fish_c', 'yacht'], [-40, -96, 60, 0.8], [-46, -106, 80, 0.8], [-28, -58, 40, 0.8], [-18, -50, 50, 0.8], [-34, -66, 30, 0.8], [100, -120, 160, 1.2], [50, -28, 90, 0.8]),
  ],
  build({ set, r, up }) {
    const V = [[-104, -92, 19, 25, 60], [-96, -66, 21, 20, 50], ...[]]; set('ves_church', -104, -92, 60, { size: 1.05 });
    fill(set, r, up, VE_ST, VE_H, { keep: (u, v) => { const s = veS(u, v); return s > 17 && (s < 71 || v < -90 && u > -156) && u < 80 && v > -148 && vePomp(u, v) > 6 && near(u, v, ...VE_ARENA.slice(0, 2)) > 40 && veTer(u, v) > 4; }, voids: V.slice(0, 1), tints: VE_T, sizes: [0.7, 0.88], fall: 3, trees: ['tree_orange', 'tree_umbrella'] });
    fill(set, r, up, VE_STACK, [['ves_house_e', 9.2, 9.6], ['ves_house_a', 10, 8.6], ['ves_house_e', 9.2, 9.6], ['ves_house_b', 9.2, 9.4]], { keep: (u, v) => veS(u, v) > 8, half: 2.4, tints: VE_T, sizes: [0.74, 0.92], gap: [0.4, 3], fall: 7, sink: 0.2 });
    // the buried town: blocks with streets between them, turned as the whole
    for (let x = 0; x < 4; x++) for (let y = 0; y < 3; y++) { if (x === 2 && y === 1) continue; set('ves_ruins_' + 'abcd'[(x * 3 + y * 2) % 4], ...at(VE_POMP, (x - 1.5) * 30 + (x > 1 ? 2 : -2), (y - 1) * 22), VE_POMP[2] + (y === 1 ? 180 : 0), { size: [1.02, 1, 1.05], sink: 0.1, room: 0 }); } set('ves_forum', ...at(VE_POMP, 17, 0), VE_POMP[2], { size: [0.62, 1, 1], sink: 0.1, room: 0 });
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const [u, v] = at(VE_TER, x * 15.2 + (y % 2 ? 2 : 0), y * 11 + 1); if (r() < 0.86) set('ves_pergola', u, v, VE_TER[2], { sink: 0.1, room: 0 }); } for (const [x, y] of [[-46, 10], [-44, -6], [46, 2]]) set('ves_house_a', ...at(VE_TER, x, y), VE_TER[2], { size: 0.8, tint: '#fff7ea' });
  },
  trees: [...rowOf(['tree_umbrella'], veLane(11), 13, 0.55, 0.7), ...spot(['tree_umbrella'], [...[[-70, 26], [-72, 8], [-69, -18], [70, 22], [72, 4], [70, -20], [-40, 43], [-6, 45], [30, 42]].map(([x, y]) => at(VE_POMP, x, y)), [-30, 92], [-22, 76]], 0.9, 1.2)],
  plant: [[6400, (u, v, h, rise, w) => { const s = veS(u, v), m = veMount(u, v); if (s < 12 || rise > 0.95 || vePomp(u, v) < 10 || veTer(u, v) < 4 || near(u, v, ...VE_ARENA.slice(0, 2)) < 38 || m > 34) return null; if (u > 70 && veHead(u, v) > 9) return sow(w, 0.5, [[0.6, 'tree_oak'], [0.25, 'tree_umbrella'], [0.15, 'tree_shrub']], 0.8); if ((veBayD(u, v) < 74 || v < -90 && u > -158 && v > -152) && u < 78) return null; if (m > 12) return sow(w, 0.10, [[0.8, 'tree_shrub'], [0.2, 'tree_oak']], 0.8); if (v < 60 && vePomp(u, v) < 40) return null; return sow(w, 0.15, [[0.55, 'tree_oak'], [0.25, 'tree_umbrella'], [0.1, 'tree_cypress'], [0.1, 'tree_shrub']], 0.95); }]],
  fly: [
    { name: 'through the rock gate in the sea', kind: 'through', room: 8, way: [[130, -260, 40], [146, -200, 26], [159, -140, 12], [167.6, -84, 9.2], [170, -40, 14], [166, 0, 22], [160, 44, 28], [156, 92, 28], [154, 150, 44]] },
    { name: 'low over the buried town', kind: 'over', room: 10, way: [[-60, -150, 40], [-104, -80, 36], [-126, -20, 22], [-146, 22, 18], [-180, 52, 24], [-226, 66, 34], [-280, 70, 46]] },
    { name: 'over the crater', kind: 'over', room: 14, way: [[40, -40, 60], [0, 40, 74], [-34, 112, 56], [-62, 182, 34], [-92, 250, 66], [-122, 316, 88]] },
  ],
};
const veBayD = lineAt(veBay);

// ==================== Stromboli: a black cone out of the sea with fire in its top, a white village at its foot, a rock with a lighthouse and a gate ====================
const ST_LAND = outline([[-20, -112], [-48, -106], [-64, -98], [-86, -80], [-104, -66], [-126, -58], [-148, -44], [-160, -16], [-160, 26], [-148, 72], [-120, 112], [-80, 144], [-28, 158], [28, 152], [78, 130], [118, 96], [142, 54], [148, 14], [140, -24], [120, -52], [100, -72], [76, -84], [44, -92], [14, -102]]), stS = (u, v) => -ST_LAND(u, v);
const ST_TOP = [-2, 44], ST_LAVA = [[-16, 40, 92], [-34, 28, 78], [-58, 14, 58], [-84, -4, 36], [-110, -22, 18], [-136, -40, 5], [-154, -52, -2]], stLava = lineAt(ST_LAVA.map(q => q.slice(0, 2))), stSciara = way([[-14, 40, 12], [-60, 12, 22], [-112, -18, 30], [-160, -46, 36]]), stVill = (u, v) => quad(u, v, [-4, -78, 104, 40, 4]);
const stCone = (u, v) => volcano(u, v, ...ST_TOP, 166, 122, 971, 0.76, 0.085);
const ST_TER = [[-50, -44, 50, 30, 18], [68, -46, 56, 30, -16], [104, -34, 34, 34, -34]], stTer = (u, v) => min(...ST_TER.map(q => quad(u, v, q)));
const ST_ST = [...lines('minor', [[-52, -88], [-24, -90], [8, -84], [44, -76]], [[-50, -72], [-20, -73], [10, -66], [46, -60]], [[-24, -96], [-20, -73]], [[10, -90], [10, -68]], [[-54, -102], [-30, -104]])], ST_P1 = way([[-26, -100, 3], [-32, -124, 3]]), ST_P2 = way([[42, -86, 3], [58, -106, 3]]);
const STROMBOLI = {
  id: 'stromboli', pic: 'eu-geo-stromboli', name: 'Stromboli', at: [38.593, 15.69], bearing: 290, kind: 1, rim: [[0, 10, 180], [-50, -20, 156], [70, -60, 126], [0, -80, 130]], fade: 34, wob: 9, drain: true, clear: [[0, 0, 330], [-160, 0, 150], [240, 60, 120], [260, 160, 110]],
  top(u, v) {
    const s = stS(u, v), n = noise(u / 9, v / 9, 972), c = stCone(u, v), sl = stSciara(u, v); if (s < 0) { let q = SEA - 0.7 - min(16, -s * 0.42); if (v < -80 && abs(u) < 60) q = clear(-s, 8, 14, 1.3); q = max(q, SEA - 1.6 - 0.5 * -s + 3.4 * n * smooth(-12, -2, s) * (sl < 8 || v < -86 && abs(u) < 54 ? 0 : 1)); if (ST_P1(u, v) < 0.4 || ST_P2(u, v) < 0.4) q = SEA + 1.8; return q; }
    const bay = quad(u, v, [-6, -96, 92, 40, 6]); let cliff = 9 + 3 * noise(u / 24, v / 24, 973); let h = c + 3; const t = stTer(u, v); if (t < 5) { const z = 2.6 * Math.round(h / 2.6); h = mix(z + clamp((h - z) * 0.25, -0.4, 0.4), h, smooth(0, 5, t)); }
    let q = min(max(h, sl > 0 && bay > 0 ? cliff : 0), SEA + 0.4 + s * (sl < 0 ? 0.62 : 1.7) + 2 * n * smooth(0, 6, s)); const w = stVill(u, v); if (w < 16) q = mix(min(beach(s, 3.2 + 0.24 * max(0, s - 12), 10, 8), max(h, 2)), q, smooth(0, 16, w)); return max(q, SEA + 0.1);
  },
  look(u, v, o) {
    bare(o); const s = stS(u, v), n = noise(u / 22, v / 22, 974), m = noise(u / 8, v / 8, 975), c = stCone(u, v), sl = stSciara(u, v), l = stLava(u, v); if (s < 0) { calm(o); if (ST_P1(u, v) < 1 || ST_P2(u, v) < 1) stone(o); else if (s > -14) { if (stVill(u, v) < 12 || sl < 6) { paint(o, 'cinder', 0.8); o.col = [0.36, 0.32, 0.31]; } else { paint(o, 'pillar', 1); o.col = [0.42, 0.38, 0.34]; } } return; }
    const up = near(u, v, ...ST_TOP), bowl = up < 25; if (bowl && c < 90 || l < 7) { const k = bowl ? smooth(25, 10, up) : smooth(6.5, 1.5, l + 2.2 * m); if (k > 0.12) { o.rock = 0; paint(o, 'lavaflow', bowl ? 0.35 + 0.5 * k : 0.3 + 0.41 * k); o.col = [0.22, 0.17, 0.16]; return; } }
    if (sl < 3 + 4 * n || c > 52 + 16 * n + 0.10 * abs(u)) { paint(o, 'cinder', 1); o.rock = 0.5; o.tone = 0.1; o.floor = 20; o.col = [0.30, 0.27, 0.27]; return; } if (s < 11.5 && stVill(u, v) < 8) { paint(o, 'cinder', 1); o.col = [0.30, 0.28, 0.29]; return; }
    if (stVill(u, v) < 0) { o.col = [0.82, 0.78, 0.68]; return; } if (s < 9) { paint(o, 'pillar', 1); o.rock = 1; o.col = [0.50, 0.44, 0.38]; return; } if (stTer(u, v) < 0) { return paint(o, 'terraces', 0.9); }
    o.rock = 0.2; o.tone = 0.1; o.floor = 14; o.wood = 0.35; o.col = m > 0.36 ? [0.70, 0.73, 0.32] : n > 0 ? [0.46, 0.66, 0.26] : [0.56, 0.70, 0.30];
  },
  falls: [{ steam: [8, 58], h: 74, size: 2.8, w: 7 }, { steam: [-152, -54], h: 26, size: 1.6, w: 6 }, { steam: [-62, 18], h: 18, size: 0.9, w: 3 }],
  city: { at: [-4, -76], size: 1, style: 'eus_dub', square: null, door: false, streets: [], exact: true, houses: false },
  paving: ST_ST.map(q => ({ line: q.p, from: -1.5, to: 1.5, color: '#e6dcc8' })),
  things: [
    ['str_fire', ...ST_TOP, 0, { h: 87, sink: 0, size: [1.5, 1.5, 1.9], room: 0 }], ['str_church', 34, -70, -10, { size: 1.15 }], ['str_rock', 158, -92, 8, { h: SEA - 0.6, sink: 0, size: [1.06, 1.16, 1.06] }], ['str_house_a', 74, -38, -16], ['str_house_c', 104, -26, -30],
    ...boats(['boat_flower', 'boat_fish_a', 'boat_fish_b', 'boat_fish_c'], [-46, -112, 60, 0.8], [10, -112, 100, 0.8], [26, -108, 80, 0.8], [70, -100, 90, 0.8], [-10, -118, 70, 0.8]), ...boats(['yacht'], [-150, -100, 60, 1.1], [-86, -126, 30, 1.2], [190, 60, 80, 1]), ...boats(['ferry'], [74, -134, 200, 0.9]), ['sea_stack_a', 120, -76, 0, { h: SEA - 1.4, size: 0.2 }], ['sea_stack_b', 148, -48, 40, { h: SEA - 1.4, size: 0.2 }], ['sea_stack_a', -78, -100, 90, { h: SEA - 1.4, size: 0.2 }],
  ],
  build({ set, r, up }) { fill(set, r, up, ST_ST, [['str_house_a', 10.6, 9.4], ['str_house_b', 9.2, 9.4], ['str_house_c', 11.4, 7.6]], { keep: (u, v) => stVill(u, v) < 6 && stS(u, v) > 11, voids: [[34, -70, 15, 21, -10]], half: 1.7, sizes: [0.84, 1.04], gap: [0, 0.8], fall: 5.5, trees: ['tree_opuntia', 'tree_palm', 'tree_cypress'] }); },
  trees: [...ST_TER.flatMap((q, i) => { const L = []; for (let x = -q[2] / 2 + 3; x < q[2] / 2; x += 7) for (let y = -q[3] / 2 + 3; y < q[3] / 2; y += 7) L.push(at([q[0], q[1], q[4]], x + 1.4 * step(L.length), y)); return spot(i === 0 ? ['tree_olive'] : ['tree_olive', 'tree_orange', 'tree_shrub'], L, 0.7, 0.95); })],
  plant: [[5200, (u, v, h, rise, w) => { const s = stS(u, v), c = stCone(u, v); if (s < 13 || stVill(u, v) < 5 || stTer(u, v) < 3 || stSciara(u, v) < 6 || c > 50 || rise > 1.05) return null; return sow(w, 0.42 * smooth(54, 30, c) + 0.05, [[0.45, 'tree_shrub'], [0.3, 'tree_oak'], [0.15, 'tree_olive'], [0.1, 'tree_opuntia']], 0.8); }]],
  fly: [
    { name: 'round the smoking cone', kind: 'round', room: 14, way: orbit(-2, 44, 118, -150, 100, [54, 50, 54]) },
    { name: 'through the gate under the lighthouse', kind: 'through', room: 8, way: [[120, -270, 38], [140, -210, 24], [156, -150, 12], [164.4, -92, 9], [168, -44, 14], [160, 0, 22], [148, 50, 30], [138, 104, 36]] },
  ],
};

// ==================== Meteora: monasteries on pillars of rock, bridges from top to top, a village between them, a silver river ====================
// The pillars: [u, v, radius across, radius ahead, turn, height of the top, seed]
const ME_P = [[-118, -66, 19, 15, 6, 52, 1], [-64, -70, 21, 17, -6, 56, 2], [2, -44, 20, 17, 8, 68, 3], [-22, -130, 16, 15, 0, 48, 4], [58, -88, 15, 14, 0, 50, 5], [92, -120, 19, 16, -20, 50, 6], [12, 62, 15, 14, 0, 66, 7], [64, 50, 17, 15, 20, 58, 8], [-96, -158, 21, 26, 10, 66, 9], [32, 84, 9, 9, 0, 48, 11], [-52, 8, 18, 12, 30, 48, 12], [106, -30, 11, 10, 0, 36, 13]];
const mePillar = (u, v, [a, b, x, y, t, H, k]) => { const p = u - a, q = v - b; if (abs(p) > 48 || abs(q) > 48) return -40; const c = Math.cos(t * RAD), s = Math.sin(t * RAD), X = p * c + q * s, Y = q * c - p * s, g = Math.atan2(Y, X), R = (1 + 0.10 * noise(Math.cos(g) * 1.7, Math.sin(g) * 1.7, 980 + k) + 0.07 * noise(Math.cos(g) * 5, Math.sin(g) * 5, 990 + k)), d = (hypot(X / x, Y / y) / R - 1) * min(x, y); return d < 0 ? H : d < 6.5 ? H - (H - 12) * smooth(0, 6.5, d) ** 0.8 : 12 - 8 * smooth(6.5, 20, d) - (d > 20 ? (d - 20) * 2 : 0); };
const mePeaks = range(985, 10, [[[-150, 176, 56], [-92, 140, 74], [-34, 128, 116], [16, 160, 80], [60, 178, 74], [112, 122, 114], [138, 180, 76]], [[-34, 128, 116], [-70, 60, 54], [-96, 30, 26]], [[112, 122, 114], [124, 66, 46]], [[250, 150, 62], [300, 120, 74], [340, 60, 50]]], [], { step: 24 }, 3);
const ME_RIVER = [[150, 262, 10, 6.4], [168, 214, 13, 5.6], [196, 176, 16, 4.8], [206, 120, 18, 4.0], [190, 70, 18, 3.4], [196, 20, 19, 2.8], [188, -36, 20, 2.2], [200, -92, 22, 1.6], [222, -150, 24, 1.0], [232, -214, 26, 0.6]], meRiver = way(ME_RIVER.map(([u, v, w]) => [u, v, w / 2]));
const meGround = (u, v) => 7 + 2.2 * noise(u / 40, v / 40, 986) + lump(u, v, -40, -70, 120, 80, 5) + max(0, v - 60) * 0.05 * smooth(180, 60, abs(u)) - 2.4 * smooth(90, 30, meRiver(u, v)), ME_VILL = [44, -8, 58, 60, 10], meVill = (u, v) => quad(u, v, ME_VILL);
const ME_ROAD = [[60, -250], [36, -196], [14, -160], [22, -134], [30, -112], [22, -92], [28, -70], [38, -48], [42, -26], [44, 0], [40, 26], [34, 50]], meRoad = lineAt(ME_ROAD), ME_RB = [[44, 0], [70, 8], [104, 4], [140, -6], [170, -4], [214, 0], [250, 10]], ME_RL = [[22, -92], [-4, -92], [-30, -100], [-56, -104], [-84, -98], [-96, -112], [-124, -106], [-160, -90], [-210, -80]];
const ME_ST = [{ p: [[38, -44], [42, -26], [44, 0], [42, 24]], cls: 'minor' }, ...lines('minor', [[20, -20], [43, -18], [68, -22]], [[20, 4], [44, 2], [70, 6]], [[24, 18], [43, 18], [64, 20]])];
const ME_F = [[-176, -24, 48, 40, 10, 'wheat'], [-178, 26, 50, 44, 4, 'greens'], [-128, -14, 40, 34, 12, 'vines'], [-132, 28, 40, 36, 6, 'wheat'], [-226, -10, 42, 48, 8, 'ploughed'], [-222, 44, 40, 46, 0, 'wheat'], [-190, 78, 60, 40, -6, 'greens'], [-190, -72, 54, 36, 14, 'greens'], [146, -34, 34, 36, 8, 'orchard'], [148, 26, 40, 36, 4, 'vines'], [146, -78, 36, 34, 12, 'greens'], [240, 50, 44, 46, 0, 'wheat'], [240, -40, 42, 50, 6, 'ploughed'], [250, 100, 44, 40, 0, 'greens'], [160, 72, 32, 36, 0, 'ploughed']];
const METEORA = {
  id: 'meteora', pic: 'eu-geo-meteora', name: 'Meteora', at: [39.413, 21.785], bearing: 330, rim: [[0, -30, 170], [104, -72, 104], [-90, -20, 160], [40, 90, 160], [160, 80, 130]], fade: 30, wob: 10, drain: true, clear: [[0, 0, 280], [200, 40, 140], [-190, 20, 120], [60, -230, 90]],
  top(u, v) { const g = meGround(u, v); let q = max(g, mePeaks(u, v)); const w = smooth(6, 20, meRiver(u, v)); q = mix(min(q, g), q, w); for (const P of ME_P) q = max(q, mePillar(u, v, P)); return q; },
  look(u, v, o) {
    bare(o); const n = noise(u / 24, v / 24, 987), m = noise(u / 9, v / 9, 988), e = meRiver(u, v); let k = -40; for (const P of ME_P) k = max(k, mePillar(u, v, P)); if (e < 9) { paint(o, 'gravel', 1); o.col = [0.80, 0.78, 0.72]; return; }
    if (k > 11) { o.rock = 1; o.tone = 0.5; o.floor = 8; paint(o, 'pillar', 1); o.col = m > 0 ? [0.52, 0.64, 0.30] : [0.64, 0.66, 0.40]; return; } const p = mePeaks(u, v); if (p > meGround(u, v) + 1) { o.wood = 0.4; o.col = n > 0 ? [0.42, 0.62, 0.26] : [0.50, 0.66, 0.28]; if (m + 0.6 * n > 0.34) { o.rock = 1; o.tone = 0.8; o.floor = 14; paint(o, 'pillar', 0.8); } return; }
    if (meVill(u, v) < 0) { o.col = [0.70, 0.68, 0.48]; return; } for (const f of ME_F) if (quad(u, v, f) < 0) return paint(o, f[5]); o.col = n > 0.15 ? [0.46, 0.66, 0.26] : [0.56, 0.72, 0.32];
  },
  rivers: [{ n: 'the Pineios', p: ME_RIVER }],
  city: { at: [44, -8], size: 1, style: 'eus_tus', square: null, door: false, streets: [], exact: true, houses: false },
  paths: [{ p: ME_ROAD, w: 5, kind: 'dirt', lay: true }, { p: ME_RB, w: 4.6, kind: 'dirt', lay: true }, { p: ME_RL, w: 3.6, kind: 'dirt', lay: true }, ...ME_ST.slice(1).map(q => ({ p: q.p, w: 3, kind: 'dirt', lay: true }))],
  things: [
    ['met_monastery_d', -118, -66, 6, { h: 52, sink: 0, size: 0.98 }], ['met_monastery_a', -64, -70, -6, { h: 56, sink: 0, size: 1.08 }], ['met_monastery_b', 2, -44, 8, { h: 68, sink: 0, size: 1.15 }], ['met_monastery_c', -22, -130, 0, { h: 48, sink: 0, size: 1.05 }], ['met_monastery_e', 58, -88, 0, { h: 50, sink: 0, size: 1.08 }], ['met_monastery_d', 92, -120, -20, { h: 50, sink: 0, size: 1.0 }],
    ['met_bridge', -91, -68, -3, { h: 52.6, sink: 0, size: [0.86, 1, 1], room: 0 }], ['met_wood', 75, -103, -42, { h: 49.6, sink: 0, size: [0.9, 1, 1], room: 0 }], ['met_winch', -7, -141, 40, { h: 47.6, sink: 0, room: 0 }],
  ],
  build({ set, r, up }) { fill(set, r, up, ME_ST, [['met_house_a', 8.8, 7.6], ['met_house_b', 7.8, 8.8]], { keep: (u, v) => meVill(u, v) < 4 && !ME_P.some(P => mePillar(u, v, P) > 7), half: 2.6, gap: [0.4, 2.4], sizes: [0.86, 1.06], fall: 4, sink: 0.3, trees: ['tree_oak', 'tree_cypress'] }); fill(set, r, up, [[[-186, -108], [-160, -112], [-138, -122]]], [['met_house_a', 8.8, 7.6], ['met_house_b', 7.8, 8.8]], { half: 3, gap: [0.6, 3], fall: 4, sink: 0.3 }); },
  trees: [...spot(['tree_cypress'], [[-134, -62], [-80, -60], [-48, -62], [-50, -80], [-34, -122], [-10, -121], [46, -78], [69, -79], [106, -110], [104, -126], [14, -32], [-12, -34]], 0.7, 0.95), ...rowOf(['tree_oak', 'tree_poplar'], [[-150, 0], [-152, 60], [-150, 100]], 9, 0.8, 1.1), ...rowOf(['tree_oak', 'tree_shrub'], [[-206, -40], [-150, -44], [-108, -36]], 9, 0.8, 1.1)],
  plant: [[7600, (u, v, h, rise, w) => { if (rise > 1 || meRiver(u, v) < 10 || meRoad(u, v) < 6 || meVill(u, v) < 6) return null; let k = -40; for (const P of ME_P) k = max(k, mePillar(u, v, P)); if (k > 20) return w < 0.10 ? ['tree_shrub', 0.8] : null; for (const f of ME_F) { const q = quad(u, v, f); if (q < 1.5) return null; if (q < 5) return sow(w, 0.2, [[0.6, 'tree_oak'], [0.4, 'tree_shrub']], 0.8); } const p = mePeaks(u, v); if (p > 62) return null; return sow(w, p > 10 ? 0.26 : k > 4 ? 0.34 : 0.13, [[0.7, 'tree_oak'], [0.15, 'tree_shrub'], [0.15, 'tree_cypress']], 0.95); }]],
  fly: [
    { name: 'slalom between the pillars', kind: 'between', room: 10, way: [[154, -215, 40], [102, -185, 31], [67.5, -165, 27], [47.5, -148, 24], [34.5, -125.6, 21.5], [30, -100, 20], [36, -58, 22], [58, -20, 24], [90, 6, 27], [130, 14, 36], [180, 18, 46], [236, 24, 54]] },
    { name: 'past the hanging basket', kind: 'round', room: 10, way: [[-240, -44, 50], [-170, -34, 36], [-112, -26, 26], [-64, -32, 24], [-31, -56, 23], [-6, -92, 22], [10, -130, 21], [20, -172, 30], [24, -240, 46]] },
  ],
};

// ==================== Venice: a city in its lagoon, canals for streets, the Grand Canal in its bends under the white bridge, the great square with its tower, coloured houses on an island ====================
const vnRing = P => P.concat([P[0]]), VN_SHORE = [
  [[-140, -57], [-84, -70], [-28, -84], [-14, -42], [-8, -8], [-15, 16], [-40, 42], [-58, 64], [-62, 86], [-84, 110], [-118, 120], [-150, 104], [-164, 66], [-152, 28], [-134, -4], [-136, -34]],
  [[32, -78], [54, -90], [76, -80], [84, -60], [84, -40], [102, -14], [122, 22], [133, 62], [130, 96], [112, 110], [90, 102], [74, 86], [56, 76], [30, 74], [6, 66], [-8, 54], [4, 32], [28, 6], [38, -22], [34, -52]],
  [[-42, 92], [-16, 100], [14, 98], [44, 98], [62, 110], [50, 132], [14, 148], [-34, 150], [-68, 138], [-64, 114]],
  [[106, -46], [118, -62], [140, -63], [156, -49], [154, -31], [136, -21], [115, -27]]], VN_ISLE = VN_SHORE.map(outline), VN_EDGE = VN_SHORE.map(P => vnRing(curve(P, 6, true).map(q => [q[0], q[1]])));   // the four islands, their edges anticlockwise: land lies to the left
const vnCity = (u, v) => min(...VN_ISLE.map(f => f(u, v))), VN_LAG = outline([[-60, -162], [-120, -138], [-168, -96], [-196, -44], [-206, 10], [-204, 60], [-198, 110], [-194, 180], [-190, 420], [240, 420], [210, 200], [188, 120], [181, 50], [180, -20], [170, -76], [140, -122], [90, -150], [20, -164]]);
// the salt marshes round the city: flat olive islets with pale edges [u, v, half wide, half deep, turn], the last one wooded
const VN_MARSH = [[-178, 22, 15, 9, 60], [-168, -18, 19, 10, 40], [-186, 62, 14, 9, 80], [116, -92, 23, 12, 24], [158, 14, 14, 9, 70], [156, 62, 14, 9, 80], [-148, 146, 24, 11, 32]], VN_OVAL = VN_MARSH.map(([a, b, w, d, t], i) => [0, 40, 85, 130, 180, 220, 265, 310].map((q, j) => at([a, b, t], w * (0.9 + 0.2 * step(i * 8 + j)) * Math.cos(q * RAD), d * (0.9 + 0.2 * step(i * 8 + j + 3)) * Math.sin(q * RAD)))), VN_OV = VN_OVAL.map(outline), vnMarsh = (u, v) => { let m = 99; for (let i = 0; i < VN_OV.length; i++) if (near(u, v, VN_MARSH[i][0], VN_MARSH[i][1]) < 40) m = min(m, VN_OV[i](u, v)); return m; };
const VN_SQ = [-101, -45, 62, 36, -13], vnPiazza = (u, v) => quad(u, v, VN_SQ), VN_Y = 0.5, VN_RAIL = [[212, 199], [164, 187], [110, 178], [50, 173], [-10, 169], [-62, 160], [-96, 142], [-112, 114]], vnIn = (i, o) => beside(VN_EDGE[i], o).filter(q => VN_ISLE[i](...q) < 1 - o);   // vnIn: a street `o` metres inside an island's edge
const VN_PAL = [['ven_palace_a', 13.2, 13], ['ven_palace_b', 15.8, 14], ['ven_palace_c', 11.2, 12.6], ['ven_palace_d', 12.2, 13]], VN_H = [['ven_house_a', 8.4, 8.6], ['ven_house_b', 10.4, 9.2], ['ven_house_c', 10.2, 8.2], ['ven_burano_a', 6.6, 7.2], ['ven_burano_b', 7.6, 6.8]], VN_T = ['#f4c95f', '#ee9aa2', '#d5695a', '#8ac3e2', '#f8e6c4', '#eaad6c', '#f6d98c', '#a9cf9a', '#f2b3a4'], VN_ROWS = ['a', 'b', 'c', 'd'].map(q => ['ven_row_' + q, 24.2, 7.8]);
const VENICE = {
  id: 'venice', pic: 'eu-venice', kind: 1, name: 'Venice', at: [45.195, 12.008], bearing: 130, rim: [[0, 0, 178], [-90, 0, 150], [-70, 60, 146], [70, -40, 136], [92, 10, 108], [40, 100, 142], [-40, 110, 136]], fade: 28, wob: 5, drain: true, clear: [[0, 0, 210], [0, -110, 110], [60, 100, 170], [-120, 20, 140]],
  top(u, v) {
    const d = vnCity(u, v), m = vnMarsh(u, v), l = VN_LAG(u, v); let q = l > 0 ? SEA + 0.05 + min(1.6, l * 0.16) + 1.2 * smooth(10, 34, l) + 0.5 * noise(u / 24, v / 24, 991) * smooth(8, 24, l) : SEA - 0.4 - 2.3 * smooth(0, 13, -l); if (d < 2) q = max(q, quay(-d, VN_Y, 2)); if (m < 7) q = max(q, m < 0 ? SEA + 0.1 + min(0.8, -m * 0.25) : SEA - 0.1 - m * 0.3); return q;
  },
  look(u, v, o) {
    bare(o); const d = vnCity(u, v), m = vnMarsh(u, v), l = VN_LAG(u, v), n = noise(u / 12, v / 12, 993); if (m < 0) { if (m < -1.6) paint(o, 'sawgrass', 1); o.col = m < -1.6 ? [0.50, 0.58, 0.29] : SAND; return; }
    if (d < 0) { if (d < -8 && n > 0.45 && vnPiazza(u, v) > 4) { o.col = [0.52, 0.68, 0.32]; return; } return stone(o); }
    if (l < 0) { o.water = 'lagoon'; o.w = 1; if (d < 4) paint(o, 'quay', 1); return; } if (l < 7) { o.col = SAND; return; } o.col = n > 0.1 ? [0.52, 0.70, 0.30] : [0.58, 0.74, 0.34];
  },
  city: { at: [0, 0], size: 1, style: 'eus_ven', square: null, door: false, streets: [], exact: true, houses: false },
  paths: [{ p: VN_RAIL, w: 4.4, kind: 'rail', bridge: { kind: 'stone', tone: 'white', rise: 0 } }],
  paving: [...VN_EDGE.flatMap(P => [{ line: P, from: 0.2, to: 4.4, color: '#ecdcb8', h: VN_Y + 0.12 }, { line: P, wall: [SEA - 1.2, VN_Y + 0.16], at: 0, wide: 0.5, color: '#cfc2a6' }]),
    { ring: quadRing(VN_SQ), color: '#ecd9b0', h: VN_Y + 0.28 }, { ring: quadRing([-46, -58, 48, 36, -13]), color: '#ecd9b0', h: VN_Y + 0.26 }, { ring: quadRing([58, -58, 40, 48, 0]), color: '#ecd9b0', h: VN_Y + 0.26 }, ...[1, 0.66, 0.3].map(k => ({ line: vnRing(quadRing([-96, -46, 42 * k, 26 * k, -13])), from: -0.45, to: 0.45, color: '#fbf3dd', h: VN_Y + 0.36 })), ...[[-21, 0], [21, 0], [0, -13], [0, 13]].map(([x, y]) => ({ line: [at([-96, -46, -13], x * 0.3, y * 0.3), at([-96, -46, -13], x, y)], from: -0.45, to: 0.45, color: '#fbf3dd', h: VN_Y + 0.37 }))],
  things: [
    ['ven_rialto', 13, -14, 0, { h: SEA, sink: 0, size: [1, 1.28, 1], room: 0 }], ['ven_campanile', -127, -36, -13, { h: VN_Y, sink: 0 }], ['ven_marco', -102, -6, -10, { h: VN_Y, sink: 0.1 }], ['ven_doge', -47, -57, -13, { h: VN_Y, sink: 0.1, size: 1.04 }], ['ven_salute', 58, -58, 0, { h: VN_Y, sink: 0.1, size: 0.98 }],
    ['ven_campanile', 96, 84, 0, { size: 0.46, h: VN_Y, sink: 0 }], ['ven_campanile', -112, 84, 0, { size: 0.5, h: VN_Y, sink: 0 }], ['ven_bridge', 95, -38, -16, { h: SEA, sink: 0, size: [1.7, 1.5, 1.2], room: 0 }], ['ven_bridge', -52, 89, 25, { h: SEA, sink: 0, size: [1.6, 1.5, 1.2], room: 0 }],
    ...boats('ven_gondola', [-106, -74, 60], [-94, -77, 58], [-66, -84, 62], [-50, -89, 64], [-14, -78, 30], [-10, -68, 28], [-6, -58, 26], [6, -108, 4], [-122, -84, 12], [-168, -56, 160], [20, -56, 84], [6, 10, 120], [-14, 40, 128], [-28, 62, 118], [20, 87, 4], [66, 96, 20], [92, -22, 58], [108, -6, 62], [117, 11, 66], [122, 26, 70], [150, 36, 0], [146, -78, 20], [-180, 100, 100]), ...boats(['yacht'], [172, 84, 70, 0.7]),
    ...[[-152, -64], [-160, -40], [-196, -10], [-198, 40], [-176, 84], [-160, 128], [98, -78], [92, -104], [132, -108], [146, -88], [170, -10], [172, 40], [168, 84], [100, -66], [160, -60], [150, 104], [84, -98], [-90, 172], [-122, 168]].map(([u, v], i) => ['ven_posts', u, v, i * 50, { h: 'water', sink: 0, room: 0 }]),
    ...[[-128, -63, -13], [-106, -68, -13], [-86, -72.5, -13], [-58, -79, -13], [-38, -84, -13], [-17, -66, 70], [-9, -34, 78], [27, -66, 96], [29, -40, 92], [44, -90, -26], [70, -87, 22], [130, -66, 4]].map(([u, v, t]) => ['ven_poles', u, v, t, { h: 'water', sink: 0, room: 0 }]),
  ],
  build({ set, r, up }) {
    const V = [VN_SQ, [-127, -36, 12, 12], [-102, -6, 38, 40, -10], [-47, -58, 58, 48, -13], [-17, -14, 18, 12], [44, -14, 20, 12], [58, -60, 34, 46], [96, 84, 7, 7], [-112, 84, 7, 7]], ok = (u, v) => vnCity(u, v) < -0.6, B = [], o = { keep: ok, voids: V, B, h: VN_Y - 0.1, fall: 99, sink: 0 }, out = { ...o, half: 0.2, sides: [1], gap: [0, 1.0], back: [0, 0.3] }, mid = { ...o, half: 1.7, gap: [0, 0.8] };
    fill(set, r, up, [vnIn(3, 4.2)], VN_H, { ...out, tints: VN_T, sizes: [0.78, 0.9], gap: [0, 0.2] }); fill(set, r, up, [[[112, -42], [150, -42]]], VN_H, { ...o, half: 1.2, tints: VN_T, sizes: [0.74, 0.86], gap: [0, 0.2] });
    for (const i of [0, 1, 2]) { i || fill(set, r, up, [vnIn(0, 4.6)], VN_PAL, { ...out, share: 0.16, tints: ['#f6d2b8', '#f3b9a8', '#f8e2b4', '#ffffff'] }); fill(set, r, up, [vnIn(i, 4.6)], VN_ROWS, { ...out, sizes: [0.9, 1] }); fill(set, r, up, [vnIn(i, 4.6)], VN_H, { ...out, tints: VN_T, sizes: [0.84, 1] }); }
    const L = [[0, 23], [0, 41], [0, 59], [1, 23], [1, 41], [2, 23]].map(q => vnIn(...q)).filter(q => q.length > 2); fill(set, r, up, L, VN_ROWS, { ...mid, sizes: [0.9, 1] }); fill(set, r, up, L, VN_H, { ...mid, tints: VN_T, sizes: [0.78, 1], trees: ['tree_oak', 'tree_cypress'] });
  },
  trees: [...spot(['tree_oak', 'tree_shrub', 'tree_oak'], [[-162, 139], [-158, 137], [-156, 144], [-150, 141], [-148, 148], [-142, 147], [-140, 153], [-134, 152], [-133, 157], [-152, 146], [-145, 144], [-138, 149]], 0.5, 0.75)],
  plant: [[2400, (u, v, h, rise, w) => (VN_LAG(u, v) > 12 ? sow(w, 0.28, [[0.7, 'tree_oak'], [0.2, 'tree_poplar'], [0.1, 'tree_shrub']], 0.8) : null)]],
  fly: [
    { name: 'up the Grand Canal under the white bridge', kind: 'under', room: 8, way: [[62, -206, 26], [38, -160, 22], [20, -110, 13], [14, -60, 8.8], [13, -14, 8.4], [6, 8, 11], [-6, 32, 18], [-20, 60, 28], [-32, 96, 38], [-42, 150, 50]] },
    { name: 'round the bell tower', kind: 'round', room: 10, way: orbit(-127, -36, 66, -30, -230, [42, 42, 42], 60) },
  ],
};

// ==================== Pisa: the leaning tower, the striped cathedral and the round baptistery on their lawn, the Arno in its bend between coloured houses, pines and a sandy coast ====================
const PI_LAND = outline([[-420, 420], [-300, 160], [-232, 76], [-202, 14], [-188, -30], [-176, -66], [-150, -86], [-108, -84], [-68, -64], [-32, -52], [5, -48], [36, -49], [64, -56], [92, -70], [112, -92], [118, -118], [100, -142], [50, -156], [-20, -160], [-90, -166], [-136, -176], [-150, -420], [420, -420], [420, 420]]), piS = (u, v) => -PI_LAND(u, v);
const PI_ARNO = [[154, 62, 2.4, -0.4], [148, 78, 5, -0.45], [138, 92, 9, -0.5], [120, 103, 13, -0.6], [92, 106, 16, -0.7], [58, 98, 18, -0.8], [24, 98, 18, -0.9], [-10, 108, 19, -1.0], [-44, 112, 20, -1.1], [-80, 103, 21, -1.2], [-112, 100, 22, -1.3], [-142, 94, 24, -1.4], [-166, 72, 27, -1.5], [-184, 44, 32, -1.6], [-204, 22, 38, -1.6]], piArno = way(PI_ARNO.map(([u, v, w]) => [u, v, w / 2]));
const PI_Y = 2.9, PI_LAWN = outline([[-150, -46], [-110, -52], [-72, -42], [-34, -33], [5, -30], [36, -31], [66, -37], [96, -50], [124, -66], [146, -40], [142, 4], [112, 26], [84, 48], [40, 65], [-10, 66], [-52, 62], [-86, 34], [-122, 14], [-160, -8]]), piLawn = (u, v) => PI_LAWN(u, v);
const PI_B1 = [-80, 103, 84], PI_WALL = [[-172, -20], [-140, 0], [-106, 19]], PI_WALL2 = [[-89, 34], [-73, 57], [-46, 68], [-6, 70], [34, 69], [68, 60]];
const PI_ST = [[[-168, 6], [-138, 22], [-110, 42]], [[-162, 26], [-134, 44], [-108, 62]], [[-146, 58], [-116, 76]], [[-62, 86], [-32, 93], [-8, 90], [24, 85], [56, 85], [84, 86]], [[-97, 25], [-104, 44], [-90, 62], [-82, 74]], [[86, 62], [116, 44], [142, 26]], [[92, 82], [122, 64], [140, 50]]], PI_ROW = ['a', 'b', 'c'].map(q => ['pis_row_' + q, 21.4, 8.8]), PI_H = [['pis_house_a', 11.6, 10.2], ['pis_house_b', 13, 10], ['pis_house_c', 14, 10.6]], PI_T = ['#fbe2ae', '#f6cbb6', '#fff0c8', '#f2d0c6', '#faead2', '#f1cda0', '#fff6e2'];
const PI_F = [[4, 142, 54, 30, 8, 'greens'], [-116, 134, 44, 30, 12, 'vines'], [66, 140, 40, 28, -6, 'wheat']];
const PISA = {
  id: 'pisa', pic: 'eu-geo-pisa', name: 'Pisa', at: [44.172, 9.837], bearing: 60, rim: [[0, 0, 150], [-70, -20, 122], [-20, -60, 134], [-112, 6, 108], [60, -40, 108], [88, 34, 60], [-10, 80, 118], [-60, 90, 90]], fade: 32, wob: 7, drain: true, clear: [[0, 0, 200], [-60, 60, 130], [0, -150, 100], [-120, 0, 110]],
  land(u, v) { return PI_Y + (0.8 + 0.7 * noise(u / 40, v / 40, 996)) * smooth(6, 40, v - 112); },
  top(u, v, h) { const s = piS(u, v); return s < 26 ? coast(s, min(h, PI_Y), 13, 12, 7) : h; },
  look(u, v, o) {
    bare(o); const s = piS(u, v), n = noise(u / 24, v / 24, 997), e = piArno(u, v); if (s < 0) return; if (s < 15) { o.col = SAND; return; } if (piLawn(u, v) < 0) return paint(o, 'lawn', 1); for (const f of PI_F) if (quad(u, v, f) < 0) return paint(o, f[5]);
    if (e > 4 && (v < 92 && v > -10 && piLawn(u, v) > 0 && u > -176 && u < 150)) { o.col = [0.80, 0.74, 0.60]; return; } if (v > 122 && n > 0.25) { o.wood = 0.6; o.col = [0.42, 0.58, 0.28]; return; } o.col = n > 0.1 ? [0.50, 0.68, 0.29] : [0.56, 0.72, 0.32];
  },
  rivers: [{ n: 'the Arno', p: PI_ARNO }],
  city: { at: [0, 40], size: 2, style: 'eus_pis', square: null, door: false, roads: () => false, streets: [], exact: true, houses: false },
  paths: [{ p: [[-97, 25], [-104, 44], [-90, 62], [-82, 74]], w: 4, kind: 'dirt', lay: true }, { p: [[-78, 142], [-60, 149], [-10, 151], [50, 150], [92, 138], [104, 122], [106, 100], [100, 74]], w: 4.4, kind: 'dirt', lay: true, bridge: { kind: 'stone', tone: 'sand', rise: 0.07 } }],
  paving: [{ line: curve([[-95, 20], [-88, 9], [-78, 3], [-64, 3]], 4).map(q => [q[0], q[1]]), from: -1.5, to: 1.5, color: '#e7ddca' }],
  things: [
    ['pis_cathedral', -34, 26, -52, { h: PI_Y, sink: 0.1, size: 1.3 }], ['pis_baptistery', 24, 38, 0, { h: PI_Y, sink: 0.1, size: 1.12 }], ['pis_tower', 62, 22, 0, { h: PI_Y, sink: 0.1, size: 1.5 }], ['pis_cloister', 112, 23, -30, { h: PI_Y, sink: 0.1, size: [1.14, 1.05, 1.1] }], ['pis_gate', -97, 24, face(0.5, -0.86), { sink: 0.3, room: 0, size: 1.15 }], ['pis_oaks', -84, 48, 4, { sink: 0.3, size: 0.82 }], ['pis_spina', -132, 66, -30, { sink: 0.2, size: 1.2 }],
    ['pis_bridge', ...PI_B1, { h: -1.4, sink: 0, size: [0.98, 1.36, 1], room: 0 }], ...boats(['boat_fish_a', 'yacht', 'boat_fish_b'], [-214, -40, 60, 1], [-60, -118, 20, 1], [70, -100, 170, 0.8], [-206, -110, 90, 1], [-152, 86, 40, 0.6]),
  ],
  build({ set, r, up }) {
    for (const P of [PI_WALL, PI_WALL2]) for (const [u, v, t] of along(P, 17.2, 8.6)) set('pis_wall', u, v, t, { sink: 0.2, room: 0 });
    const V = [[-34, 26, 46, 76, -52], [-97, 24, 14, 12, 30], [-82, 48, 18, 10, 4], [-132, 66, 21, 11, -30], [112, 23, 78, 20, -30], [-80, 103, 12, 84, 84 - 90], [104, 100, 9, 60]], B = [], o = { keep: (u, v) => piArno(u, v) > 3 && piLawn(u, v) > 5 && piS(u, v) > 20 && u < 150, voids: V, B, half: 2.2, fall: 2.6 };
    fill(set, r, up, PI_ST, PI_ROW, { ...o, sizes: [0.86, 1], gap: [0, 0.6] }); fill(set, r, up, PI_ST, PI_H, { ...o, tints: PI_T, sizes: [0.7, 0.86], trees: ['tree_umbrella', 'tree_cypress', 'tree_oak'] });
  },
  trees: [...spot(['tree_boulders', 'tree_shrub', 'tree_boulders', 'tree_oak'], [[147, 78, 2.0], [141, 80, 1.2], [151, 80, 1.8], [157, 76, 0.9], [150, 75, 1.7], [154, 83, 1.1], [144, 76, 1.5], [141, 72, 0.8], [153, 87, 1.3], [147, 72, 1.2], [139, 84, 1.3]]), ...rowOf(['tree_cypress'], [[-60, 128], [-20, 126], [30, 118]], 9, 0.7, 0.95), ...rowOf(['tree_oak'], [[-176, 96], [-150, 116], [-120, 118]], 12, 0.8, 1), ...rowOf(['tree_poplar'], [[60, 120], [90, 126]], 9, 0.8, 1)],
  plant: [[4600, (u, v, h, rise, w) => { const s = piS(u, v), e = piArno(u, v); if (s < 18 || e < 5 || rise > 0.9 || piLawn(u, v) < 6 || v < 0 && u > -200 && s < 60 || v < 92 && v > -10 && u > -176 && u < 150) return null; for (const f of PI_F) if (quad(u, v, f) < 2) return null; return sow(w, noise(u / 24, v / 24, 997) > 0.25 ? 0.6 : 0.08, [[0.5, 'tree_oak'], [0.25, 'tree_cypress'], [0.25, 'tree_umbrella']], 0.95); }]],
  fly: [
    { name: 'round the leaning tower', kind: 'round', room: 10, way: orbit(62, 22, 70, -140, 110, [40, 58, 46]) },
    { name: 'under the bridge over the Arno', kind: 'under', room: 7, way: [[110, 60, 48], [70, 92, 34], [30, 104, 20], [-8, 108, 11.5], [-44, 109, 8.6], [-80, 103, 8], [-114, 99, 11], [-150, 86, 22], [-190, 60, 36]] },
    { name: 'low over the lawn of miracles', kind: 'over', room: 8, way: [[-240, -76, 34], [-180, -56, 20], [-120, -36, 12.5], [-60, -24, 11.5], [0, -20, 11.5], [50, -26, 13], [100, -48, 24], [150, -90, 40]] },
  ],
};

export default [ROME, ATHENS, ISTANBUL, SANTORINI, TUSCANY, DUBROVNIK, VESUVIUS, STROMBOLI, METEORA, VENICE, PISA];
