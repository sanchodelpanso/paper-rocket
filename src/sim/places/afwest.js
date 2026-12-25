// Ten places in West and central Africa: Lagos, Dakar with Gorée, Djenné, Ganvié on its lake, the Dogon's cliff, Elmina, a cocoa village, the Congo, the arch of Ennedi, the eye of the Richat.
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
// Sand dunes: long crests about `gap` metres apart, across the wind that blows towards `a` (degrees, 0: right), soft in front, steep behind.
const dunes = (u, v, seed, gap = 46, h = 11, a = 20) => { const c = Math.cos(a * RAD), s = Math.sin(a * RAD), x = u * c + v * s, y = v * c - u * s, p = x / gap + 0.55 * noise(x / 90, y / 70, seed) + 0.18 * noise(x / 30, y / 26, seed + 1), f = p - Math.floor(p), k = f < 0.72 ? (f / 0.72) ** 1.5 : 1 - smooth(0.72, 1, f); return h * k * (0.55 + 0.45 * noise(x / 70, y / 55, seed + 2)) * smooth(-0.75, -0.1, noise(y / 60, x / 160, seed + 3)); };
// A cliff `d` metres in from its foot line: rubble, a wall in two steps, a level top H.
const cliff = (d, H, o = {}) => { const { foot = 14, scree = 0.28, step: st = 0.62 } = o; if (d < -foot) return 0; if (d < 0) return H * scree * (1 - smooth(0, foot, -d)) ** 1.5; return H * (scree + (st - scree) * smooth(0, 3.6, d) + (1 - st) * smooth(6.5, 10.5, d)); };
const inside = P => { const f = outline(P); return (u, v) => -f(u, v); };   // metres to the edge, counted inwards
const G = (u, v, s, k = 1) => k * (noise(u / 44, v / 44, s) + 0.5 * noise(u / 19, v / 19, s + 1));
const dirt = (...L) => L.map(p => ({ p, w: 5, kind: 'dirt', lay: true })), sandy = L => L.map(q => ({ line: q.p || q, from: -3.3, to: 3.3, color: '#dcc49c', lift: 0.3 })), DESERT = [0.90, 0.74, 0.46];
// A height or place read off a line [[x, y]…] with rising x.
const read = P => x => { let i = 1; while (i < P.length - 1 && P[i][0] < x) i++; const [a, b] = [P[i - 1], P[i]]; return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0]), 0, 1); };
const smoothed = P => read(curve(P, 6).map(q => [q[0], q[1]]));
const tidy = L => L.map(q => q.map(x => Math.round(x * 10) / 10));
const TOWN = [0.80, 0.77, 0.70], LAWN = [0.50, 0.70, 0.30], BUSH = [0.40, 0.60, 0.26], GOLD = [0.91, 0.76, 0.46];
// Things on a jittered grid inside a shape: step du × dv, turned by t; keep says where.
const scatter = (r, a, b, t, du, dv, n, m, jit, keep, put) => { for (let j = -m; j <= m; j++) for (let i = -n; i <= n; i++) { const [u, v] = at([a, b, t], (i + (j & 1) * 0.5) * du + jit * (2 * r() - 1), j * dv + jit * (2 * r() - 1)); if (keep(u, v)) put(u, v, i, j); } };

// ==================== Lagos: the strip by the surf, the bridge like a needle's eye, the island with its towers, the long low bridge, the theatre, the harbour ====================
const LG_COAST = [[-460, 60], [-330, 22], [-260, 0], [-200, -20], [-140, -46], [-80, -70], [-20, -88], [30, -101], [70, -116], [110, -140], [160, -176], [240, -236], [330, -300]], lgCoast = smoothed(LG_COAST), lgLine = lineAt(curve(LG_COAST, 6).map(q => q.slice(0, 2))), lgSea = (u, v) => (v < lgCoast(u) ? -1 : 1) * lgLine(u, v);   // metres in from the ocean's edge
const LG_LAGOON = [[-460, 150], [-330, 104], [-250, 66], [-200, 34], [-150, 10], [-100, -2], [-50, -14], [0, -30], [36, -38], [62, -34], [76, -14], [84, 14], [112, 26], [140, 22], [152, 4], [160, -20], [176, -34], [205, -26], [240, -6], [300, 20], [400, 60]], lgFront = inside([...curve(LG_COAST, 4).map(q => q.slice(0, 2)), ...LG_LAGOON.slice().reverse()]);
const lgIsle = inside([[-172, 104], [-150, 82], [-112, 70], [-70, 72], [-30, 84], [8, 96], [40, 88], [72, 78], [98, 84], [112, 104], [98, 128], [58, 138], [10, 142], [-50, 146], [-110, 146], [-154, 134]]);
const LG_BACK = [[-470, 130], [-330, 128], [-262, 124], [-226, 132], [-206, 160], [-190, 188], [-140, 202], [-80, 206], [-40, 212], [4, 228], [34, 254], [30, 286], [-2, 304], [-26, 326], [-14, 352], [30, 366], [64, 392], [70, 470], [-470, 470]], lgBack = inside(LG_BACK);
const lgMang = [[[98, 176], [130, 164], [176, 168], [214, 184], [196, 200], [140, 196]], [[150, 92], [186, 72], [236, 66], [300, 84], [290, 118], [226, 122], [176, 114]], [[64, 238], [110, 226], [170, 232], [232, 246], [262, 262], [196, 268], [130, 260], [86, 256]], [[70, 306], [120, 288], [190, 292], [268, 312], [206, 326], [140, 330], [92, 326]], [[118, 372], [180, 354], [260, 360], [330, 384], [380, 400], [380, 480], [120, 480]], [[262, 152], [310, 146], [420, 170], [420, 230], [340, 222], [292, 190]], [[-392, 66], [-340, 70], [-300, 84], [-286, 100], [-330, 108], [-396, 100]]].map(inside);
const LG_CANAL = lineAt([[76, -30, 4.5], [84, -58, 4.5], [112, -76, 4.5], [150, -92, 4.5], [200, -116, 5], [262, -140, 5]]);
const lgAny = (u, v) => max(lgFront(u, v), lgIsle(u, v), lgBack(u, v), ...lgMang.map(f => f(u, v))), lgDry = (u, v) => min(lgAny(u, v), LG_CANAL(u, v));
const LG_BR = [-14, 20, 62], LG_E0 = at(LG_BR, -90), LG_E1 = at(LG_BR, 90);   // the cable-stayed bridge: middle, heading; its two ends
const LG_LONG = curve([[214, -34], [186, 8], [160, 50], [134, 92], [98, 146], [44, 184], [-20, 208], [-60, 226]], 6).map(q => q.slice(0, 2)), LG_TH = [68, 107];
const LG_S = { a: beside(curve(LG_COAST, 3).map(q => q.slice(0, 2)).filter(q => q[0] > -270 && q[0] < 84), 25), b: beside(curve(LG_COAST, 3).map(q => q.slice(0, 2)).filter(q => q[0] > -220 && q[0] < 40), 46) };
const lgX = u => { const v = lgCoast(u), s = Math.sin(0.38), c = Math.cos(0.38); return [[u + 18 * s, v + 18 * c], [u + 50 * s, v + 50 * c]]; };
const LG_FRONT = [{ p: LG_S.a, cls: 'main', open: true }, { p: LG_S.b, cls: 'minor', open: true }, ...[-236, -204, -172, -140, -108, -62, -30, 2, 34].map(u => ({ p: lgX(u), cls: 'minor' })), { p: [[-86, -46], [-74, -34], LG_E0], cls: 'main', open: true }];
const LG_ISLE = [{ p: [LG_E1, [32, 106], [30, 124]], cls: 'main', open: true }, { p: [[-150, 112], [-110, 104], [-60, 106], [-10, 118], [30, 116], [44, 112]], cls: 'major', open: true }, ...[-130, -104, -78, -50, -22, 6].map(u => ({ p: [[u - 4, 84 + max(0, u + 60) * 0.18], [u, 108], [u + 2, 138]], cls: 'minor' })), { p: [[-142, 128], [-100, 128], [-50, 130], [10, 130]], cls: 'minor' }];
const LG_EAST = [...lines('minor', [[96, -98], [124, -110], [160, -134]], [[104, -118], [122, -100], [136, -84]], [[92, -46], [120, -58], [156, -72], [204, -88]], [[88, -28], [108, -14], [150, -44], [170, -62]], [[118, -4], [126, -30], [132, -66]], [[150, -40], [186, -60], [210, -92]]), { p: [[206, -40], [214, -34], [196, -46], [160, -58]], cls: 'major', open: true }];
const LG_H = [['lag_house_a', 9.4, 8.4], ['lag_house_b', 9.2, 9], ['lag_house_c', 11, 7.6], ['lag_house_d', 10.8, 9.6], ['lag_house_a', 9.4, 8.4]], LG_T = ['#fff6e2', '#f6e3b4', '#cfe3e6', '#f3cfb8', '#ffffff', '#f0d9a0'];
const LG_TOWERS = [['a', -214, 26, 14, 0.72], ['f', -198, 34, 14, 0.66], ['e', -186, 14, 16, 0.64], ['b', -196, 2, 16, 0.8], ['d', -172, 28, 14, 0.74], ['a', -166, 4, 18, 0.62], ['b', -150, 18, 16, 0.6], ['f', -150, -14, 20, 0.62], ['e', -174, -16, 20, 0.54], ['c', -86, -10, 14, 0.86], ['f', -104, 2, 14, 0.6], ['e', -122, -30, 18, 0.56], ['b', -106, -34, 18, 0.62], ['a', -124, -4, 16, 0.5], ['a', 24, -58, 14, 0.74], ['b', 47, -66, 14, 0.78],
  ['d', -92, 116, 6, 1.12], ['c', -106, 98, 8, 0.98], ['b', -124, 104, 10, 0.92], ['b', -88, 96, 6, 0.8], ['a', -108, 118, 6, 0.84], ['e', -142, 98, 10, 0.62], ['f', -140, 116, 6, 0.8], ['f', -70, 92, 0, 0.9], ['b', -72, 122, 0, 0.72], ['a', -56, 112, 4, 0.62], ['e', -40, 126, 4, 0.56]];
const LG_ROWS = [['lag_row_a', 23.4, 6.8], ['lag_row_c', 29.2, 6.8], ['lag_row_b', 17.4, 6.8], ['lag_row_d', 11.7, 6.8]], lgStreets = [...LG_FRONT, ...LG_ISLE, ...LG_EAST].map(q => [lineAt(q.p.map(a => [a[0], a[1]])), HALF[q.cls] || 3.1]), lgFree = (u, v) => lgStreets.every(([f, h]) => f(u, v) > h);
const LG_RIM = [[0, 0, 200], [-90, 50, 155], [110, 40, 150], [0, 150, 170], [155, 215, 185], [-30, 275, 165]], lgIn = (u, v) => max(...LG_RIM.map(([a, b, R]) => R - near(u, v, a, b)));
const lgLanes = (a, b, t, gap, wide, deep) => Array.from({ length: Math.floor(deep / gap) }, (_, j) => [at([a, b, t], -wide / 2, (j - deep / gap / 2) * gap), at([a, b, t], wide / 2, (j - deep / gap / 2) * gap)]);   // rows without a street: straight lines `gap` metres apart
const LAGOS = {
  id: 'lagos', pic: 'af-lagos', name: 'Lagos', at: [6.3, 4.3], bearing: 350, rim: LG_RIM, fade: 40, wob: 8, drain: true, noLake: true, instead: 330, clear: [[0, 60, 300], [40, 260, 240]], kind: 0.5, wild: 0.08, thin: [0.4, 700],
  top(u, v, h) {
    const o = lgSea(u, v), d = lgDry(u, v); if (o < 0 && v < lgCoast(u)) return clear(-o, 26, 7);
    if (d < 0) return SEA - 0.5 - min(4.6, -d * 0.32); const F = v > 170 ? 2.6 + 0.12 * smooth(200, 320, v) * max(0, h - 2) : 2.6, b = mix(SEA + 0.3, F, smooth(0, 5, d)); return min(b, beach(o, F, 11, 7));
  },
  look(u, v, o) {
    bare(o); const s = lgSea(u, v), d = lgDry(u, v); o.biome = 'meadow'; if (s < 0) return void (o.w = 0); if (d < 1) { calm(o); o.wild = 0; return; }
    if (s < 15) { o.col = SAND; return; } if (lgMang.some(f => f(u, v) > 0) || LG_CANAL(u, v) < 9 && u > 90) { o.col = [0.30, 0.50, 0.22]; o.wood = 0.8; o.biome = 'rain'; return; }
    if (near(u, v, ...LG_TH) < 42 && lgIsle(u, v) > 0) { o.col = LAWN; return; } const n = noise(u / 22, v / 22, 1201); if (near(u, v, 118, 8) < 34 && v > -14) { o.col = [0.74, 0.74, 0.72]; return; }
    o.col = v > 190 ? (n > 0.3 ? [0.44, 0.62, 0.30] : TOWN) : n > 0.1 ? [0.55, 0.68, 0.36] : [0.78, 0.74, 0.60]; if (s < 24) o.col = [0.60, 0.70, 0.36];
  },
  city: { at: [-60, 10], size: 2, style: 'dm', square: null, door: false, roads: () => false, streets: [...LG_FRONT, ...LG_ISLE, ...LG_EAST], exact: true, houses: false },
  paths: [{ p: [[-60, 226], [-70, 250], [-84, 300], [-90, 360], [-80, 420], [-76, 470]], w: 8, kind: 'road' }, { p: [[-268, 26], [-300, 38], [-360, 70]], w: 7, kind: 'road' }],
  things: [['lag_bridge', ...LG_BR, { size: [0.833, 1, 0.9], h: 0.35, sink: 0, room: 0 }], ['lag_theatre', ...LG_TH, 30, { size: 0.76, h: 2.6 }], ...LG_TOWERS.map(([k, u, v, t, s = 1]) => ['lag_tower_' + k, u, v, t, { size: s, sink: 0.3 }]),
    ...along(LG_LONG, 30, 15).map(([u, v, t], i) => ['lag_long_' + 'ab'[i % 2], u, v, t, { h: -3.2, sink: 0, room: 0 }]),
    ['crane_port', 104, 28, 180, { size: 0.8, h: 2.4 }], ['crane_red', 122, 30, 178, { size: 0.8, h: 2.4 }], ['crane_port', 138, 24, 172, { size: 0.8, h: 2.4 }], ['containers', 104, 8, 0, { size: 0.7 }], ['containers', 124, 10, 90, { size: 0.7 }], ['containers', 138, 0, 10, { size: 0.6 }], ['containers', 112, -8, 20, { size: 0.55 }],
    ...boats(['ship_container'], [112, 46, 6, 0.8]), ...boats(['ferry'], [44, 34, 160, 0.6]), ...boats(['lag_sail_a', 'lag_sail_b', 'lag_sail_c'], [28, -4, 20], [48, 16, -30], [70, 42, 40], [-96, 36, 10], [-150, 58, 30], [-60, 46, -20], [84, 62, 60], [-206, 78, 0], [6, 172, 20], [-60, 176, -30], [140, 142, 10], [-130, 172, 40]),
    ...boats('yacht', ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => [-124 + 9 * i, 60 + 0.4 * i, 84 + 4 * (i % 3), 0.42]), ...[0, 1, 2, 3, 4, 5].map(i => [-116 + 10 * i, 50 + i, -92, 0.42])), ['pier', -112, -76, -22, { h: SEA, sink: 0, size: 0.8 }]],
  build({ set, r, up }) {
    const V = LG_TOWERS.map(([, u, v, t, s = 1]) => [u, v, 17 * s, 15 * s, t]).concat([[LG_BR[0], LG_BR[1], 200, 16, LG_BR[2]]]), ok = (u, v) => lgIn(u, v) > 12 && lgDry(u, v) > 3 && lgSea(u, v) > 17 && near(u, v, ...LG_TH) > 32 && !(near(u, v, 120, 10) < 36 && v > -12) && lgSea(u, v) > 0;
    const B = fill(set, r, up, [...LG_FRONT, ...LG_ISLE, ...LG_EAST], [...LG_ROWS, ['lag_house_b', 9.2, 9], ['lag_house_d', 10.8, 9.6]], { keep: ok, voids: V, tints: LG_T, sizes: [0.8, 0.92], gap: [0.4, 2.4] }), o = { half: 0.2, back: [0, 0.2], keep: (u, v) => ok(u, v) && lgFree(u, v) && lgDry(u, v) > 4, voids: V, sizes: [0.78, 0.92], gap: [0.5, 3], sides: [1], B };
    fill(set, r, up, lgLanes(-120, -6, 158, 8.4, 330, 90), LG_ROWS, o); fill(set, r, up, lgLanes(150, -70, 148, 8.6, 260, 190), LG_ROWS, o); fill(set, r, up, lgLanes(-60, 106, 2, 8.4, 230, 76), LG_ROWS, o);
    // the far shore: rows of houses, blocks of flats and three clusters of towers
    const hub = [[-150, 236, 30], [-60, 250, 34], [-236, 176, 34], [-24, 268, 20], [-196, 262, 24]], F = []; for (const [a, b, R] of hub) scatter(r, a, b, 8, 17, 15, 2, 2, 2.5, (u, v) => lgIn(u, v) > 14 && lgBack(u, v) > 8 && near(u, v, a, b) < R, (u, v) => { const k = Math.floor(r() * 6), q = 0.62 + 0.5 * r() * (1 - near(u, v, a, b) / R / 1.4); F.push([u, v, 16, 14, 8]); set(['lag_tower_a', 'lag_tower_e', 'dkr_block_a', 'lag_tower_f', 'dkr_block_b', 'lag_tower_b'][k], u, v, 8 + 180 * Math.round(r()), { size: q + 0.14, sink: 0.4 }); });
    const L = { ...o, B: [], voids: [...F, [-75, 262, 14, 80, -8]], keep: (u, v) => lgIn(u, v) > 12 && lgBack(u, v) > 5 && v < 350 && near(u, v, -60, 226) > 12, share: 0.88, fall: 3.5 }; fill(set, r, up, lgLanes(-150, 262, 6, 11, 420, 130), [...LG_ROWS, ['dkr_row_a', 26, 10], ['dkr_row_b', 19.6, 10]], L); fill(set, r, up, lgLanes(-300, 180, -16, 11, 200, 110), [...LG_ROWS, ['dkr_row_b', 19.6, 10]], L);
  },
  trees: [...rowOf(['tree_palm'], beside(LG_S.a, -8.5), 12, 0.7, 1.0, 4), ...spot(['tree_palm', 'tree_oak'], [[40, 84], [52, 82], [90, 88], [102, 100], [96, 118], [74, 132], [54, 132], [42, 126], [38, 98], [104, 110], [84, 126]], 0.8, 1.1)],
  plant: [[5600, (u, v, h, rise, w) => { const d = lgDry(u, v), s = lgSea(u, v); if (d < 2 || s < 19) return null; if (v > 200 && lgBack(u, v) > 0) return sow(w, 0.3, [[0.5, 'tree_oak'], [0.5, 'tree_palm']], 0.9); if (lgMang.some(f => f(u, v) > 1)) return sow(w, 0.62, [[0.55, 'tree_mangrove'], [0.45, 'tree_oak']]); if (u > 88 && LG_CANAL(u, v) < 15) return sow(w, 0.6, [[0.6, 'tree_mangrove'], [0.4, 'tree_palm']]); if (near(u, v, ...LG_TH) < 30 || v > -14 && near(u, v, 120, 10) < 36) return null; return sow(w, 0.16, [[0.45, 'tree_palm'], [0.35, 'tree_oak'], [0.2, 'tree_shrub']], 0.9); }]],
  fly: [
    { name: 'under the cable-stayed bridge', kind: 'under', room: 9, sea: true, way: [[228.6, -85.2, 61.3], [166.8, -52.3, 47], [113.9, -24.1, 43], [65.4, -2.9, 18], [33.2, 16, 10.8], [-4.3, 31.7, 7.8], [-37.4, 53.6, 11], [-83.8, 78.7, 30.2]] },
    { name: 'along the long bridge over the lagoon', kind: 'round', room: 12, sea: true, way: [[191, -137.9, 66.7], [162.4, -75.7, 53], [153.6, -27.2, 53.9], [128.8, 35, 33.2], [92.9, 61.5, 21.4], [54.4, 69.5, 24.7], [18.1, 69.8, 43.2], [-40, 67.1, 60.2], [-105.8, 47.8, 72.8]] },
  ],
};

// ==================== Dakar: the dark cape with its arch, the white mosque by the beach, rows of striped boats, the round market, the lighthouse on its hill, and the island of Gorée ====================
const DK_LAND = inside([[-190, 330], [-214, 250], [-206, 190], [-190, 140], [-172, 104], [-186, 74], [-182, 44], [-160, 28], [-136, 40], [-112, 40], [-92, 22], [-90, 2], [-96, -20], [-92, -44], [-74, -58], [-48, -56], [-34, -52], [-28, -70], [-18, -78], [16, -78], [28, -64], [48, -50], [68, -38], [88, -22], [98, -4], [92, 14], [104, 32], [132, 42], [158, 60], [184, 80], [206, 112], [220, 160], [214, 210], [190, 260], [170, 330]]);
const DK_BEACH = inside([[-26, -92], [20, -96], [60, -66], [104, -26], [96, 2], [78, 2], [58, -14], [34, -26], [16, -30], [-20, -30], [-30, -50]]), DK_BAY = inside([[-150, 14], [-104, 4], [-92, 26], [-108, 46], [-140, 46], [-156, 34]]);
const DK_LH = [-54, 146], DK_PK = [56, 150], dkHill = (u, v) => max(lump(u, v, ...DK_LH, 56, 50, 36, 1.25), lump(u, v, ...DK_PK, 66, 52, 30, 1.05)), DK_ARCH = [-82, -74, 28], DK_MOS = [-4, -54, 0];
const DK_ISLE = inside([[97.3, -91.2], [130, -87.7], [152.4, -65.4], [162.7, -34.4], [162.7, -1.7], [140.3, 12], [116.2, -1.7], [109.4, -18.9], [118, -31], [123.1, -44.7], [112.8, -56.8], [93.9, -65.4], [88.7, -79.1]]), DK_PIERS = lineAt([[80, -30, 3.4], [86, -42, 3.2], [87, -52, 3]]), DK_ARM = min2(lineAt([[111, -17, 3], [99, -22, 2.8], [92, -32, 2.8]]), lineAt([[103, -64, 3], [99, -55, 2.8], [100, -46, 2.8]])), DK_FORT = [142, -5];
function min2(a, b) { return (u, v) => min(a(u, v), b(u, v)); }
const dkBeach = (u, v) => max(DK_BEACH(u, v), DK_BAY(u, v)), dkFlat = (u, v) => 13.4 + 3 * smooth(60, 150, v) + 0.3 * noise(u / 30, v / 30, 1211);
const DK_ROAD = [[-168, 96], [-166, 74], [-150, 56], [-124, 56], [-98, 44], [-78, 22], [-62, 2], [-44, -14], [-18, -18], [14, -16], [40, -6], [62, 8], [80, 24], [100, 46], [128, 58], [152, 76], [174, 100], [186, 130]];
const DK_RIM = [[0, 0, 200], [-90, 90, 150], [100, 40, 150], [0, 170, 170]], dkIn = (u, v) => max(...DK_RIM.map(([a, b, R]) => R - near(u, v, a, b))), dkOn = (u, v) => DK_LAND(u, v) > 7.5 && dkIn(u, v) > 12 && dkBeach(u, v) < -8 && !(u < -44 && v < -8) && dkHill(u, v) < 1.5, DK_MARKET = [22, 34];
const DK_IN = lineAt(curve(DK_ROAD, 4).map(q => q.slice(0, 2)));
const DK_STREETS = [{ p: DK_ROAD, cls: 'main', open: true }, { p: [[-160, 86], [-120, 82], [-80, 76], [-40, 74], [0, 76], [40, 78], [80, 78], [124, 84], [166, 96]], cls: 'major', open: true }, { p: [[-106, 52], [-70, 50], [-34, 46], [-4, 44], [2, 24], [22, 12], [42, 24], [46, 44], [80, 50], [112, 54]], cls: 'minor', open: true }, { p: [[-162, 112], [-124, 110], [-98, 108], [-4, 104], [4, 104], [112, 112], [150, 116], [180, 122]].slice(0, 3), cls: 'minor', open: true }, { p: [[-14, 104], [0, 100], [14, 104]], cls: 'minor', open: true }, { p: [[104, 112], [140, 114], [178, 122]], cls: 'minor', open: true },
  ...[[-140, 58, 116], [-114, 54, 116], [-88, 34, 112], [-62, 4, 80], [-36, -14, 78], [-8, 42, 80], [62, 8, 80], [90, 34, 84], [122, 56, 118], [152, 76, 120]].map(([u, a, b]) => ({ p: [[u + 2, a - 2], [u, (a + b) / 2], [u - 1, b]], cls: 'minor', open: true })), { p: [[0, 78], [1, 110], [4, 150], [0, 196]], cls: 'major', open: true }, { p: [[-150, 196], [-90, 206], [0, 196], [80, 208], [160, 196]], cls: 'major', open: true }, { p: [[-166, 100], [-164, 150], [-150, 196]], cls: 'minor', open: true }, { p: [[170, 98], [172, 150], [160, 196]], cls: 'minor', open: true }, { p: [[-150, 196], [-158, 240], [-120, 262], [-40, 254], [40, 256], [128, 262]], cls: 'minor', open: true }, { p: [[0, 196], [2, 226], [0, 256]], cls: 'minor', open: true }];
const DK_ROWS = [['dkr_row_a', 26, 10], ['dkr_row_b', 19.6, 10], ['dkr_row_c', 32.6, 10.4], ['dkr_row_d', 13, 10]], dkStreets = DK_STREETS.map(q => [lineAt(q.p.map(a => [a[0], a[1]])), HALF[q.cls]]), dkRoad2 = lineAt([[160, 196], [176, 226], [202, 262], [222, 306]]), dkFree = (u, v) => dkStreets.every(([f, h]) => f(u, v) > h) && dkRoad2(u, v) > 5;
const DK_H = [['dkr_house_a', 13, 9.8], ['dkr_house_b', 11, 11.4], ['dkr_house_d', 14.8, 11.4], ['dkr_house_e', 9, 8], ['dkr_house_c', 12, 12]], DK_FAR = [['dkr_block_a', 17.6, 13], ['dkr_house_c', 12, 12], ['dkr_house_b', 11, 11.4], ['dkr_block_b', 14.6, 14], ['dkr_house_a', 13, 9.8]], DK_T = ['#ffffff', '#fff8ea', '#f2dcb8', '#ffffff', '#e8c79c', '#fbf0de', '#ffffff'], GO_T = ['#f2c06a', '#e79a86', '#f4d27c', '#e8a274', '#f6e0b0', '#dd8a7a'];
const GO_H = [['a', 100.8, -80.8, 20], ['b', 114.5, -77.4, 10], ['c', 130, -74, -10], ['a', 142, -60.2, -40], ['d', 128.3, -60.2, 0], ['b', 135.2, -46.4, -60], ['a', 147.2, -44.7, -70], ['c', 138.6, -32.7, -84], ['d', 150.6, -31, -80], ['b', 126.6, -25.8, -100], ['d', 105.9, -68.8, 30], ['a', 123.1, -11.2, -130]];
const DAKAR = {
  id: 'dakar', pic: 'af-dakar', name: 'Dakar', at: [14.7, -17.2], bearing: 80, rim: DK_RIM, fade: 40, wob: 8, drain: true, noLake: true, instead: 330, clear: [[0, 60, 300]], kind: 0.2, wild: 0.3,
  top(u, v) {
    const d = DK_LAND(u, v), i = DK_ISLE(u, v), pr = DK_PIERS(u, v), arm = DK_ARM(u, v), m = max(d, i, -pr, -arm); let h;
    if (m < 0) return SEA - 0.5 - min(dkBeach(u, v) > -30 ? 3.6 : 7, -m * 0.24);
    if (i > 0) { h = mix(SEA + 0.6, 2.6 + lump(u, v, ...DK_FORT, 34, 30, 9, 0.9) + 2.2 * smooth(8, 26, i), smooth(0, 5, i)); const f = near(u, v, ...DK_FORT); if (f < 24) h = mix(9.6, h, smooth(15, 24, f)); return h; }
    if (pr < 0 && d < 6 || arm < 0 && i < 6) return SEA + 2.4 * smooth(0, 2.4, max(-pr, -arm));
    const b = dkBeach(u, v), s = beach(d, 1.6 + 0.02 * d, 12, 8), H = dkFlat(u, v) + dkHill(u, v); h = mix(s, mix(SEA + 0.6, H, smooth(0, 7, d)), smooth(0, 8, -b)); if (near(u, v, DK_MOS[0], DK_MOS[1]) < 25) h = mix(1.7, h, smooth(17, 25, near(u, v, DK_MOS[0], DK_MOS[1]))); return h;
  },
  look(u, v, o) {
    bare(o); o.biome = 'steppe'; const d = DK_LAND(u, v), i = DK_ISLE(u, v), b = dkBeach(u, v), hl = dkHill(u, v), n = noise(u / 20, v / 20, 1212);
    if (i > -1) { o.col = i < 9 ? [0.44, 0.36, 0.30] : n > 0.1 ? [0.62, 0.68, 0.38] : [0.84, 0.74, 0.52]; if (i < 10) paint(o, 'basalt', 1); return; } if (DK_PIERS(u, v) < 1 && d < 4 || DK_ARM(u, v) < 1) { o.col = [0.46, 0.39, 0.34]; paint(o, 'basalt', 1); return; }
    if (d < 0) { if (b > -34) calm(o); return; } if (b > 0) { o.col = SAND; return; }
    paint(o, 'basalt', 1); if (hl > 1.5) { o.col = n > -0.25 ? [0.48, 0.64, 0.30] : [0.56, 0.60, 0.34]; return; } if (d < 14 && b < -8) { o.col = n > 0 ? [0.60, 0.68, 0.36] : [0.80, 0.72, 0.48]; return; } if (b > -12) { o.col = [0.66, 0.68, 0.40]; return; }
    o.style = 'town'; o.s = 0.4; o.col = n > 0.3 ? [0.62, 0.68, 0.40] : [0.86, 0.79, 0.64];
  },
  city: { at: [0, 60], size: 2, style: 'dm', square: null, door: false, roads: () => false, streets: DK_STREETS, exact: true, houses: false },
  roads: [[222, 306, 'road']],
  paths: [{ p: [[160, 196], [176, 226], [202, 262], [222, 306]], w: 7, kind: 'road' }, { p: [[-30, 100], [-60, 104], [-90, 128], [-84, 160], [-58, 168]], w: 4, kind: 'dirt', lay: true }],
  things: [['dkr_arch', ...DK_ARCH, { h: SEA, sink: 0.2, room: 0 }], ['dkr_mosque', ...DK_MOS, { h: 1.7, sink: 0, size: 0.84 }], ['dkr_market', ...DK_MARKET, 0, { size: 0.86 }], ['dkr_light', ...DK_LH, 6, { size: 1.1, sink: 0.8 }], ['dkr_block_c', -122, 96, 10, { sink: 0.4 }], ['gor_fort', ...DK_FORT, 200, { h: 9.4, sink: 0, size: 0.9 }],
    ...GO_H.map(([k, u, v, t], i) => ['gor_house_' + k, u, v, t, { tint: GO_T[i % 6], size: 0.84 }]),
    ...along(beside([[26, -58], [48, -44], [68, -32], [86, -16]], 6), 5, 2).map(([u, v, t], i) => ['dkr_boat_' + 'abcd'[i % 4], u, v, t - 90 + 6 * noise(i, 0, 5), { size: [0.95, 1.2, 1.15], sink: 0.1, room: 0 }]),
    ...boats(['dkr_boat_a', 'dkr_boat_c', 'dkr_boat_b', 'dkr_boat_d'], [58, -66, 30], [84, -56, 60], [96, -20, 100], [106, -36, 80, 0.7], [104, -44, 110, 0.7], [70, -90, 10], [-120, 6, 40]),
    ...[[-52, -96], [-20, -92], [-96, -40, 1.2], [-130, 14], [-190, 36], [-200, 90, 1.3], [104, 22], [78, -96], [164, -62], [172, -20], [130, 14], [222, 60], [-140, -36], [30, -98, 0.8], [214, 96, 1.4]].map(([u, v, s = 1], i) => ['dkr_rock', u, v, i * 47, { h: SEA, sink: 0, size: s, room: 0 }])
  ],
  build({ set, r, up }) {
    const V = [[...DK_MARKET, 34, 34, 0], [-122, 96, 17, 17, 10]], ok = (u, v) => dkOn(u, v) && near(u, v, ...DK_MARKET) > 19, B = [], low = (u, v) => ok(u, v) && v < 104, high = (u, v) => ok(u, v) && v >= 104, o = { voids: V, B, tints: DK_T, fall: 3.4 };
    fill(set, r, up, DK_STREETS, [...DK_H, ...DK_ROWS.slice(0, 2), DK_ROWS[3]], { ...o, keep: low, sizes: [0.84, 0.98], gap: [0.2, 1.2] }); fill(set, r, up, DK_STREETS, [...DK_ROWS, ...DK_FAR], { ...o, keep: high, sizes: [0.86, 1.02], gap: [0.3, 1.6] });
    const L = (a, b, t, gap, wide, deep) => Array.from({ length: Math.floor(deep / gap) }, (_, j) => [at([a, b, t], -wide / 2, (j - deep / gap / 2) * gap), at([a, b, t], wide / 2, (j - deep / gap / 2) * gap)]), free = f => ({ ...o, half: 0.2, back: [0, 0.2], sides: [1], sizes: [0.84, 1], gap: [0.3, 2.2], keep: (u, v) => f(u, v) && dkFree(u, v) });
    fill(set, r, up, L(0, 40, 2, 5.4, 380, 160), [...DK_ROWS, ['dkr_house_e', 9, 8], ['dkr_house_b', 11, 11.4]], free(low)); fill(set, r, up, L(0, 215, 0, 6.6, 420, 230), [...DK_ROWS, ['dkr_block_a', 17.6, 13]], free(high));
    // dark broken cliffs all round the cape, wherever there is no beach, and rubble in the surf before them
    const E = curve([[-206, 190], [-190, 140], [-172, 104], [-186, 74], [-182, 44], [-160, 28], [-136, 40], [-112, 40], [-92, 22], [-90, 2], [-96, -20], [-92, -44], [-74, -58], [-48, -56], [-34, -52], [-28, -70], [-18, -78], [16, -78], [28, -64], [48, -50], [68, -38], [88, -22], [98, -4], [92, 14], [104, 32], [132, 42], [158, 60], [184, 80], [206, 112], [220, 160], [214, 210], [190, 260]], 6).map(q => q.slice(0, 2));
    for (const [u, v, t] of along(E, 21, 8)) { const n = [Math.sin(t * RAD), -Math.cos(t * RAD)], s = 0.72 + 0.34 * r(), k = 'abcacb'[Math.floor(r() * 6)], q = 1.5 - 3.5 * r(); if (dkBeach(u, v) > -11 || dkIn(u, v) < 6) continue; set('dkr_cliff_' + k, u + n[0] * q, v + n[1] * q, face(...n) + 24 * (r() - 0.5), { h: SEA, sink: 0.6 + 1.4 * r(), size: [s * (0.8 + 0.3 * r()), s * (0.86 + 0.25 * r()), s], room: 0 }); if (r() < 0.75 && near(u + n[0] * 13, v + n[1] * 13, ...at(DK_ARCH, -14, 0)) > 34) set('dkr_rubble_' + 'ab'[Math.floor(r() * 2)], u + n[0] * (11 + 5 * r()), v + n[1] * (11 + 5 * r()), 360 * r(), { h: SEA, sink: 0.7, size: 0.8 + 0.7 * r(), room: 0 }); }
    for (const [x, y, s] of [[-52, 4, 1.2], [-46, -18, 1], [6, -22, 1.2], [12, 20, 1.1], [42, -19, 1.4], [50, 12, 1.2], [20, -22, 0.9], [-30, 20, 0.8]]) set('dkr_rubble_' + 'ab'[Math.floor(r() * 2)], ...at(DK_ARCH, x, y), 360 * r(), { h: SEA, sink: 0.6, size: s, room: 0 });
  },
  trees: [...rowOf(['tree_palm'], beside(DK_ROAD, -5.6), 12, 0.95, 1.25, 3), ...spot(['tree_baobab'], [[-36, -32, 0.9], [62, 22, 0.8], [96, 58, 0.8], [-20, 88, 0.9], [-12, 6, 0.8]]), ...spot(['tree_palm'], [[-22, -42], [18, -40], [24, -36], [116, -70], [122, -50], [139, -74], [123, -36], [145, -17], [130, -5]], 0.7, 1), ...spot(['tree_oak', 'tree_oak', 'tree_shrub'], [[44, 158], [60, 160], [74, 152], [52, 140], [68, 138], [36, 148], [84, 146], [-70, 134], [-36, 136], [-44, 122], [-76, 150]], 0.8, 1.1)],
  plant: [[2600, (u, v, h, rise, w) => { const d = DK_LAND(u, v), hl = dkHill(u, v); if (DK_ISLE(u, v) > 8) return sow(w, 0.25, [[1, 'tree_shrub']]); if (d < 6 || dkBeach(u, v) > -7) return null; if (hl > 2) return rise > 0.8 ? null : sow(w, 0.3, [[0.6, 'tree_shrub'], [0.4, 'tree_oak']], 0.8); if (d < 15) return sow(w, 0.12, [[1, 'tree_shrub']]); return sow(w, 0.2, [[0.45, 'tree_palm'], [0.35, 'tree_oak'], [0.2, 'tree_shrub']], 0.8); }]],
  fly: [
    { name: 'under the rock arch of the cape', kind: 'under', room: 8, way: tidy([-200, -140, -90, -50, -18, 0, 18, 50, 84, 120].map((y, i) => [...at(DK_ARCH, -14 + [0, 0, 0, 0, 0, 0, 0, -4, -16, -36][i], y), [60, 44, 28, 14, 10, 10, 10.5, 14, 26, 44][i]])) },
    { name: 'round the island fort', kind: 'round', room: 12, way: orbit(...DK_FORT, 70, -150, 60, [30, 26, 30, 44]) },
    { name: 'between the lighthouse hill and the green hill', kind: 'between', room: 12, way: [[-10, -200, 90], [-4, -120, 74], [0, -40, 60], [2, 40, 46], [2, 100, 38], [2, 150, 36], [2, 210, 44], [0, 280, 60]] },
  ],
};

// ==================== Djenné: the round island town of earth in the bend of the river, the great mosque over its market, the arched bridge, black boats, squares of rice ====================
const DJ_MAIN = [[-258, 149, 14, 1.2], [-220, 150, 14, 1.2], [-176, 146, 15, 1.2], [-144, 128, 18, 1.2], [-127, 98, 26, 1.2], [-128, 60, 28, 1.2], [-130, 24, 27, 1.2], [-116, -20, 26, 1.2], [-86, -52, 25, 1.2], [-46, -68, 25, 1.2], [0, -74, 26, 1.2], [44, -71, 26, 1.2], [84, -58, 27, 1.2], [114, -32, 28, 1.2], [130, 0, 29, 1.2], [140, 28, 30, 1.2], [160, 44, 24, 1.2], [190, 50, 19, 1.2], [231, 60, 17, 1.2]];
const DJ_BACK = [[-126, 92, 20, 1.2], [-100, 108, 24, 1.2], [-60, 112, 26, 1.2], [-10, 108, 26, 1.2], [40, 104, 26, 1.2], [84, 92, 26, 1.2], [116, 72, 24, 1.2], [140, 48, 22, 1.2]], DJ_ARM = [[-60, 112, 14, 1.2], [-40, 150, 18, 1.2], [6, 176, 20, 1.2], [70, 186, 18, 1.2]].reverse().map((q, i) => [q[0], q[1], q[2], 1.2]);
const djw = P => lineAt(curve(P, 6).map(q => [q[0], q[1], q[2] / 2])), djMain = djw(DJ_MAIN), djBack = djw(DJ_BACK), djArm = djw(DJ_ARM), djWet = (u, v) => min(djMain(u, v), djBack(u, v), djArm(u, v));
const djTown = inside(oval(-2, 16, 105, 76, 30, 4)), DJ_MOSQUE = [-14, 32, -8], DJ_MARKET = [22, -26], DJ_BRIDGE = [66, -66, -62];
const DJ_RICE = [[-20, -99, 17, 11, 4], [-1, -98, 17, 11, 4], [18, -96, 16, 11, 4], [-19, -112, 17, 11, 4], [0, -111, 17, 11, 4], [92, -96, 20, 13, -28], [112, -106, 20, 13, -28], [84, -112, 20, 13, -28], [104, -122, 20, 13, -28], [130, -84, 20, 14, -28], [150, -94, 20, 14, -28], [-150, -46, 24, 16, 60], [-140, -68, 24, 16, 60], [-164, -72, 24, 16, 60], [-120, -84, 22, 15, 40], [176, 6, 24, 18, -70], [96, 128, 28, 20, 16], [66, 134, 28, 20, 16], [84, 152, 28, 20, 16], [114, 148, 28, 20, 16], [-176, 90, 24, 18, 0]];
const DJ_T = ['#dddde4', '#d0d0d8', '#e6e2e6', '#c6c4ca', '#dcd2d2'], DJ_H = [['djn_house_a', 10.4, 9.8], ['djn_house_b', 10.8, 9.2], ['djn_house_d', 13.4, 9.4], ['djn_house_c', 11.4, 11], ['djn_house_e', 7, 7]];
const djFree = (u, v) => quad(u, v, [DJ_MOSQUE[0], DJ_MOSQUE[1] - 2, 88, 74, DJ_MOSQUE[2]]) > 0 && quad(u, v, [DJ_MARKET[0], DJ_MARKET[1], 56, 28, -6]) > 0 && quad(u, v, [46, -38, 13, 36, 28]) > 0;
const DJENNE = {
  id: 'djenne', pic: 'af-town-djenne', name: 'Djenné', at: [13.7, -4.85], bearing: 320, rim: [[0, 0, 205], [-20, 100, 172], [-120, 60, 170], [70, 60, 150]], fade: 44, wob: 8, drain: true, meet: false, noLake: true, instead: 330, alone: 260, clear: [[0, 60, 300]], kind: 0.5, wild: 0.12, thin: [0.35, 420],
  top(u, v, h) { const w = djWet(u, v), t = djTown(u, v); if (w < 0) return h; const f = 3.0 + 0.35 * G(u, v, 1221) + 2 * smooth(150, 260, v); let H = t > -14 ? mix(f, 4.2, smooth(-10, 8, t)) : f; H = mix(1.35, H, smooth(0, 7, w)); return min(H, w < 12 ? 6 : 99); },
  look(u, v, o) {
    bare(o); o.biome = 'steppe'; const w = djWet(u, v), t = djTown(u, v), n = noise(u / 34, v / 28, 1222), m = noise(u / 13, v / 13, 1223);
    if (t > -3) { o.col = [0.86, 0.68, 0.45]; if (w < 6) o.col = [0.80, 0.68, 0.44]; return; } for (const q of DJ_RICE) { const d = quad(u, v, q); if (d < 0) { o.col = [0.62, 0.70, 0.32]; return; } if (d < 2.6) { o.col = [0.74, 0.66, 0.40]; return; } }
    if (w < 9) { o.col = m > -0.1 ? [0.60, 0.68, 0.32] : [0.86, 0.74, 0.48]; return; } o.col = n > 0.28 ? [0.72, 0.70, 0.36] : m > 0.35 ? [0.84, 0.68, 0.40] : GOLD;
  },
  water: 'still', rivers: [{ n: 'the Niger', p: DJ_MAIN }, { n: 'the Niger', p: DJ_BACK }, { n: 'a pool of the Niger', p: DJ_ARM }, { n: 'the Bani', p: [[-262, -58, 9, 5.4], [-234, -50, 9, 5.3], [-200, -32, 10, 3.8, 0.4], [-164, -18, 11, 2.2, 0.4], [-132, -8, 14, 1.2]] }],
  things: [...DJ_RICE.map(([u, v, w, d, t]) => ['djn_paddy', u, v, t, { size: [w / 20, 1, d / 13], sink: 0, room: 0 }]), ['djn_mosque', ...DJ_MOSQUE, { tint: '#e6d6c8', sink: 0.6, size: [1.06, 1.14, 1] }], ['djn_bridge', ...DJ_BRIDGE, { h: 1.0, sink: 0, room: 0, size: [0.68, 0.8, 0.85] }], ...[['a', 4, -24, -4], ['b', 20, -21, 4], ['a', 37, -20, -8], ['b', 11, -34, 2], ['a', 28, -33, 6]].map(([k, u, v, t]) => ['djn_market_' + k, u, v, t, { size: 0.94, sink: 0 }]),
    ...boats('djn_boat', [-92, -30, 128], [-76, -44, 140], [-46, -56, 164], [-18, -62, 176], [14, -63, 4], [96, -32, 50], [108, -16, 58], [-112, 6, 100], [118, 14, 78], [-112, 44, 92], [30, 90, -10], [-60, -52, 154]),
    ['djn_house_c', 90, -78, -30, { size: 0.9 }], ['djn_house_e', -140, -52, 40], ['djn_house_c', -20, 146, 180], ['djn_house_e', 160, 118, 200], ['djn_house_b', 176, 40, 100]],
  build({ set, r, up }) {
    const rings = [0.92, 0.72, 0.52, 0.34].map((f, j) => oval(-2, 16, 105 * f, 76 * f, 40, 4 + j)); const B = [];
    fill(set, r, up, [{ p: [...rings[0], rings[0][0]] }, { p: [...rings[1], rings[1][0]] }, { p: [[-100, 10], [-70, 14], [-62, 20]] }, { p: [[-58, -42], [-40, -26], [-24, -10]] }, { p: [[-14, -60], [-10, -40], [0, -28]] }, { p: [[90, 20], [60, 14], [40, 10]] }, { p: [[70, 58], [50, 40], [38, 30]] }, { p: [[-60, 62], [-52, 44]] }], DJ_H, { half: 1.7, keep: (u, v) => djTown(u, v) > -1.5 && djFree(u, v), tints: DJ_T, sizes: [0.86, 1.06], gap: [0, 0.5], back: [0, 0.3], fall: 3, B });
    scatter(r, 0, 14, 12, 9, 9, 13, 10, 1.4, (u, v) => djTown(u, v) > 2 && djFree(u, v), (u, v) => { const q = { P: null }; if (B.every(b => near(u, v, b.u, b.v) > b.R + 3.1)) set('djn_house_e', u, v, 90 * Math.floor(r() * 4) + 8, { size: 0.8, tint: DJ_T[Math.floor(r() * 5)] }); });
  },
  paths: [{ p: [[80, -92], [70, -112], [62, -140], [60, -180], [64, -240]], w: 6, kind: 'dirt' }, { p: [[52, -40], [46, -32], [38, -26]], w: 6, kind: 'dirt', lay: true }],
  trees: [...spot(['tree_baobab'], [[-92, -88, 1.2], [-160, 30, 0.9], [66, 158, 0.9], [-90, 142, 0.8], [140, 104, 0.8]]), ...spot(['tree_fan_palm'], [[-60, -100], [-52, -106], [-46, -100], [106, -62], [112, -68], [116, -60], [148, 4], [152, 12], [-150, 6], [-146, -2], [-108, 58], [-50, 92], [-44, 95], [98, 62], [104, 56], [-108, 30]], 0.7, 0.95), ...spot(['tree_oak'], [[38, -98, 0.9], [168, 28], [-168, 20], [-154, 74], [172, -40], [40, 138], [0, 136], [-120, 146], [130, 176], [-60, 186], [30, 210], [-150, -40]], 0.8, 1.05)],
  plant: [[4200, (u, v, h, rise, w) => { const d = djWet(u, v), t = djTown(u, v); if (d < 0.6 || t > 4 || DJ_RICE.some(q => quad(u, v, q) < 1.5) || quad(u, v, [70, -90, 16, 70, 10]) < 0) return null; if (d < 5) return noise(u / 15, v / 15, 1224) > -0.05 ? sow(w, 0.75, [[0.75, 'tree_reeds'], [0.25, 'tree_tuft']], 1.0) : null; if (t > -4) return null; return sow(w, 0.09, [[0.4, 'tree_tuft'], [0.3, 'tree_shrub'], [0.18, 'tree_thorn'], [0.12, 'tree_scrub']], 0.9); }]],
  fly: [
    { name: 'along the river round the town and over the bridge', kind: 'round', room: 9, way: [[-230, 60, 56], [-170, 10, 38], [-116, -34, 26], [-60, -66, 22], [0, -76, 21], [66, -66, 25], [112, -34, 25], [134, 14, 26], [120, 70, 32], [70, 116, 40], [0, 140, 52]] },
    { name: 'round the great mosque', kind: 'round', room: 12, way: orbit(DJ_MOSQUE[0], DJ_MOSQUE[1] - 4, 80, 200, 420, [34, 30, 28, 30, 44]) },
  ],
};

// ==================== Ganvié: ninety houses on stilts in a quiet lake, the high footbridge, the sandy place with its hall, fish rings, palms, and the ocean behind a strip of sand ====================
const GV_LAKE = [[-268, 8], [-256, -48], [-206, -78], [-152, -76], [-112, -73], [-93, -82], [-82, -98], [-64, -103], [-40, -99], [-15, -97], [5, -100], [28, -105], [50, -115], [92, -124], [150, -120], [208, -96], [248, -50], [262, 0], [244, 46], [192, 64], [140, 68], [100, 82], [50, 92], [0, 94], [-50, 92], [-100, 97], [-150, 102], [-214, 80]];
const GV_COAST = [[-460, 300], [-330, 236], [-220, 188], [-140, 164], [-60, 150], [0, 143], [60, 138], [130, 124], [200, 118], [280, 116], [420, 110]], gvCoast = smoothed(GV_COAST), gvLine = lineAt(curve(GV_COAST, 6).map(q => q.slice(0, 2))), gvSea = (u, v) => (v < gvCoast(u) ? 1 : -1) * gvLine(u, v), gvLake = outline(GV_LAKE);
const gvLeft = inside([[-122, -62], [-60, -84], [-4, -86], [6, -58], [-4, -8], [0, 24], [-4, 52], [-60, 70], [-150, 64], [-196, 30], [-182, -8], [-152, -40]]), gvRight = inside([[42, -52], [56, -84], [104, -88], [140, -62], [176, -34], [194, 6], [180, 44], [120, 56], [56, 48], [38, 0]]);
const GV_HALL = [-40, -26], GV_BR = [20, -30, 4], GV_K = 'abcdef', GV_T = { b: ['#8fd0b4', '#f4d27a', '#f2b9b0', '#a7d4e0'], c: ['#f2c063', '#9fd6c0', '#f6e6c4', '#f0a9a0'], d: ['#d86a5c', '#7fb8d0', '#f4dfa0'], f: ['#f6b6ae', '#8ecfc2', '#f7da88'] };
const GANVIE = {
  id: 'ganvie', pic: 'af-town-ganvie', name: 'Ganvié', at: [6.65, 1.65], bearing: 165, rim: [[0, 0, 200], [-100, 20, 170], [120, 10, 165], [0, 90, 160]], fade: 40, wob: 8, drain: true, noLake: true, instead: 300, clear: [[0, 60, 300]], kind: 0.5, water: 'still',
  land(u, v) { const s = gvSea(u, v); return s < 0 ? clear(-s, 24, 6) : min(beach(s, 2.7 + 0.25 * G(u, v, 1231), 15, 9), 9); },
  lakes: [{ n: 'Lake Nokoué', ring: GV_LAKE, level: 0.9 }],
  rivers: [{ n: 'the Ouémé', p: [[-208, -152, 9, 3.0], [-200, -118, 9, 2.7], [-196, -92, 10, 1.6], [-190, -62, 12, 0.9]] }],
  look(u, v, o) {
    bare(o); const s = gvSea(u, v), d = gvLake(u, v), n = noise(u / 16, v / 16, 1232); if (s < 0) { o.w = 0; return; } if (d < 0) { o.col = [0.36, 0.46, 0.30]; return; }
    if (s < 17 + 4 * n) { o.col = SAND; return; } if (v > 40 && d < 16 && n > -0.4 || v > 40 && s < 26 || n > 0.62) { o.col = [0.86, 0.80, 0.55]; return; } o.col = v < 0 ? (n > 0.1 ? [0.46, 0.66, 0.26] : [0.55, 0.72, 0.32]) : [0.52, 0.70, 0.34];
  },
  things: [['gnv_hall', ...GV_HALL, 0, { h: 'water', sink: 0 }], ['gnv_church', -62, 16, 0, { h: 'water', sink: 0 }], ['gnv_school', -12, 24, 0, { h: 'water', sink: 0 }], ['gnv_bridge', ...GV_BR, { size: [0.9, 1, 0.92], h: 'water', sink: 0, room: 0 }],
    ...[['a', -196, -14, 10], ['c', -164, -50, 30], ['b', -212, 24, 0], ['a', -228, 58, 40], ['c', -196, 70, 0], ['b', -170, 74, 20], ['a', 206, 6, 0], ['b', 224, 28, 10], ['c', 212, -24, 14], ['a', 172, -62, 0], ['c', 146, -92, 20], ['a', 96, -106, 30]].map(([k, u, v, t]) => ['gnv_ring_' + k, u, v, t, { h: 'water', sink: 0, room: 0 }]),
    ['gnv_jetty', -86, -89, 40, { h: 'water', sink: 0, room: 0 }], ['gnv_jetty', -37, -95, 80, { h: 'water', sink: 0, room: 0 }], ['gnv_jetty', 24, -99, 100, { h: 'water', sink: 0, room: 0 }],
    ...boats(['gnv_canoe_a', 'gnv_canoe_b', 'gnv_canoe_c'], [-100, -60, 150], [-84, -72, 170], [-58, -79, 20], [-38, -82, 60], [-14, -83, 160], [8, -66, 80], [34, -44, 95], [32, -8, 85], [44, -68, 10], [60, -82, 175], [84, -87, 8], [122, -78, 140], [140, -62, 130], [158, -48, 150], [36, -92, 25], [-150, -20, 100], [-192, 4, 60], [10, 50, 90], [30, 70, 20], [100, 56, 170], [-110, 74, 10], [180, 40, 60], [26, 16, 90], [-124, -48, 40]),
    ...[[-74, -91], [-68, -95], [-62, -92], [0, -92], [5, -95], [48, -101], [56, -105], [54, -96], [63, -100], [70, -108], [-150, -64], [130, -108], [-215, -52]].map(([u, v], i) => ['del_lilies', u, v, i * 50, { h: 'water', sink: 0, room: 0, size: 0.8 }])],
  build({ set, r }) {
    const V = [[...GV_HALL, 44, 44, 0], [-62, 16, 17, 26, 0], [-12, 24, 36, 28, 0], [20, -30, 90, 11, 4]], one = (R, a, b, t) => scatter(r, a, b, t, 16.4, 14.6, 9, 6, 1.6, (u, v) => R(u, v) > 3.5 && V.every(q => quad(u, v, q) > 5.5), (u, v, i, j) => {
      const k = GV_K[Math.floor(r() * 6)], T = GV_T[k], q = t + 90 * Math.floor(r() * 2) * (r() < 0.3 ? 1 : 0) + 8 * (r() - 0.5); set('gnv_house_' + k, u, v, q, { h: 'water', sink: 0, size: 1.18 + 0.2 * r(), room: 0, tint: T && T[Math.floor(r() * T.length)] }); if ((i + 2 * j) % 3 === 0) set('gnv_jetty', ...at([u, v, t], 8.2, 0), t, { h: 'water', sink: 0, room: 0, size: [0.42, 1, 1] });
    }); one(gvLeft, -84, -4, 9); one(gvRight, 116, -12, -8);
  },
  trees: [...spot(['tree_palm'], [[-122, -84], [-110, -80], [-132, -94], [-104, -90], [-59, -109], [-48, -106], [-30, -104], [-24, -110], [10, -106], [20, -109], [-150, -96], [-166, -90], [60, -124], [-88, -106], [-6, -114]], 0.9, 1.2), ...rowOf(['tree_palm'], [[-190, 128], [-140, 122], [-90, 116], [-30, 114], [30, 112], [90, 100], [150, 88], [210, 86], [270, 88]], 15, 0.8, 1.2), ...spot(['tree_palm'], [[-60, 128], [-52, 134], [4, 122], [66, 118], [72, 112], [120, 100], [128, 104], [176, 94], [-120, 140], [-112, 134], [230, 98]], 0.8, 1.15)],
  plant: [[3600, (u, v, h, rise, w) => { const d = gvLake(u, v), s = gvSea(u, v); if (d < 0.5 || s < 22) return null; if (d < 4) return noise(u / 13, v / 13, 1233) > 0 ? sow(w, 0.7, [[0.7, 'tree_reeds'], [0.3, 'tree_tuft']]) : null; if (v < -60) return sow(w, 0.30, [[0.4, 'tree_tuft'], [0.35, 'tree_shrub'], [0.15, 'tree_fern'], [0.1, 'tree_palm']], 0.9); if (abs(u) > 200) return sow(w, 0.4, [[0.6, 'tree_oak'], [0.3, 'tree_palm'], [0.1, 'tree_shrub']]); return sow(w, 0.14, [[0.5, 'tree_shrub'], [0.3, 'tree_tuft'], [0.2, 'tree_palm']], 0.9); }]],
  fly: [
    { name: 'under the high footbridge', kind: 'under', room: 8, way: tidy([[-30, -250, 60], [0, -170, 40], [14, -110, 22], [18, -70, 11], [20, -30, 9.6], [21, 10, 11], [24, 50, 18], [40, 110, 30], [70, 180, 44]]) },
    { name: 'along the water street in front of the village', kind: 'round', room: 10, way: tidy([[-260, 10, 50], [-190, -44, 30], [-120, -86, 22], [-60, -100, 20], [0, -100, 20], [70, -98, 20], [130, -88, 20], [186, -44, 22], [206, 20, 26], [180, 90, 34], [110, 150, 46]]) },
  ],
};

// ==================== The Dogon's cliff: a wall of sandstone right across the country, clay rooms under its overhang, a village on the scree, a waterfall in its notch, green garden squares ====================
const DG_EDGE = [[-440, -96], [-262, -34], [-212, -14], [-163, 4], [-118, 19], [-62, 31], [-6, 38], [24, 45], [36, 62], [40, 100], [72, 112], [104, 100], [108, 66], [130, 60], [180, 62], [232, 68], [300, 80], [440, 92], [440, 440], [-440, 440]], dgUp = inside(DG_EDGE), DG_FOOT = 9, DG_TOP = 64;
const DG_WALL = [['b', -266, -36, 26], ['a', -213, -19, 17], ['c', -152, 6, 19], ['d', 8, 39, 6], ['b', 35, 72, 82], ['a', 70, 108, 0], ['d', 109, 76, -84], ['c', 149, 57, 4], ['a', 210, 67, -1], ['b', 263, 71, 9], ['d', 306, 80, 6]], DG_OVER = [-66, 30, 7], DG_BACK = [70, 108, 0];
const DG_BEDS = [[-50, -92, 10, 3, 2, 11, 7], [-2, -100, 14, 2, 3, 11, 7], [24, -96, 14, 2, 3, 11, 7], [130, -76, -10, 4, 2, 11, 7], [-138, -92, 24, 2, 2, 11, 7]].flatMap(([a, b, t, n, m, w, d]) => Array.from({ length: n * m }, (_, i) => [...at([a, b, t], (i % n - (n - 1) / 2) * (w + 2.4), (Math.floor(i / n) - (m - 1) / 2) * (d + 2.4)), w, d, t])), DG_MILLET = [[96, -62, 54, 18, 6], [200, -84, 40, 22, 6], [-190, -110, 44, 26, 30]];
const DG_TRACK = [[-120, -190], [-88, -140], [-70, -112], [-40, -80], [-2, -74], [40, -72], [70, -48], [96, -34], [150, -30], [240, -44]], dgTrack = way(DG_TRACK), DG_TOGU = [-8, -50];
const dgVill = inside([[-112, -36], [-104, -70], [-72, -76], [-30, -70], [20, -66], [48, -46], [44, -20], [20, 2], [-12, 6], [-60, -4], [-102, -12]]);
const DG_T = ['#dddde4', '#cfd0d8', '#e6e2e6', '#d8cfd0'];
const DOGON = {
  id: 'dogon', pic: 'af-town-dogon', name: 'the cliff of the Dogon', at: [14.8, -2.6], bearing: 325, rim: [[0, 0, 205], [-120, 50, 150], [150, 60, 160], [0, 110, 175]], fade: 50, wob: 8, dry: true, instead: 340, alone: 240, clear: [[0, 40, 320]], kind: 0.5, wild: 0.1, thin: [0.3, 420], cap: 90,
  top(u, v, h) {
    const d = dgUp(u, v), base = 3.4 + 0.4 * G(u, v, 1241) + 0.03 * max(0, u - 60); if (d > 0) return mix(DG_FOOT, DG_TOP + 1.2 * G(u, v, 1242) + 5 * smooth(60, 220, d), smooth(3, 12, d));
    const bay = near(u, v, 72, 66) < 40 ? 0.5 : 1, s = (1 - smooth(0, 92, -d)) ** 1.35; let H = base + (DG_FOOT - base) * s * bay; if (v > -40 && dgVill(u, v) < -6 && d < -10 && bay === 1) H += 1.6 * abs(noise(u / 11, v / 11, 1243)) * smooth(-70, -20, d); return H;
  },
  look(u, v, o) {
    bare(o); o.biome = 'steppe'; const d = dgUp(u, v), n = noise(u / 26, v / 26, 1244), m = noise(u / 10, v / 10, 1245); if (d > 0) { paint(o, 'sandstone', 0.6); o.col = n > 0.25 ? [0.70, 0.64, 0.36] : [0.88, 0.70, 0.44]; if (d > 26 && n > 0) { o.style = null; o.s = 0; } return; }
    if (dgVill(u, v) > -5) { o.col = [0.84, 0.63, 0.40]; return; } for (const q of DG_BEDS) { const e = quad(u, v, q); if (e < 2.5) { o.col = [0.72, 0.52, 0.34]; o.cover = 0; return; } } for (const q of DG_MILLET) if (quad(u, v, q) < 0) { paint(o, 'wheat', 0.9); o.col = [0.72, 0.72, 0.34]; return; }
    if (near(u, v, 72, 70) < 44) { o.col = [0.40, 0.54, 0.26]; o.wood = 0.3; return; } if (d > -62 && v > -52) { paint(o, 'redearth', 0.16); o.col = m > 0.1 ? [0.88, 0.67, 0.42] : [0.82, 0.59, 0.36]; return; }
    if (max(lump(u, v, 70, -72, 34, 14, 1), lump(u, v, 104, -112, 40, 15, 1), lump(u, v, -92, -104, 36, 15, 1), lump(u, v, 180, -110, 50, 20, 1)) > 0.12) { o.col = [0.93, 0.70, 0.56]; return; } o.col = n > 0.3 ? [0.76, 0.70, 0.36] : GOLD;
  },
  lakes: [{ n: 'the pool under the waterfall', ring: oval(74, 78, 12, 8, 14), level: DG_FOOT - 4.6 }],
  falls: [{ p: [at(DG_BACK, 6, -8), at(DG_BACK, 6, -13), at(DG_BACK, 6, -18)], w: 5, mist: 0.6, over: [50, 5] }],
  things: [...DG_WALL.map(([k, u, v, t]) => ['dgn_wall_' + k, u, v, t, { h: DG_FOOT, sink: 0, room: 0 }]), ['dgn_overhang', ...DG_OVER, { h: DG_FOOT, sink: 0, room: 0 }],
    ...[['c', -183, -26, 22, 1], ['a', -196, -46, 40, 1.15], ['b', -166, -34, -20, 1.2], ['c', -126, -6, 12, 0.85], ['a', -134, -34, 150, 1], ['b', -240, -58, 60, 1.3], ['c', 26, 20, 10, 0.9], ['b', 40, 10, 80, 1.1], ['c', 121, 40, -8, 1.05], ['a', 130, 22, 20, 1], ['b', 160, 26, -50, 1.2], ['c', 184, 45, 14, 0.8], ['a', 200, 30, 190, 1.15], ['b', 232, 40, 30, 1.2], ['a', 262, 44, 10, 1.1]].map(([k, u, v, t, s]) => ['dgn_slab_' + k, u, v, t, { size: s, sink: 0.6, room: 0 }]), ['dgn_toguna', ...DG_TOGU, 6], ...DG_BEDS.map(([u, v, , , t]) => ['dgn_bed', u, v, t, { sink: 0, room: 0 }]),
    ...[[-128, -20, 1.0], [-140, -34, 0.8], [-156, -26, 1.2], [-120, -46, 0.7], [-176, -44, 0.9], [-134, -8, 0.7], [-196, -58, 1.1], [52, 12, 0.8], [46, 26, 1], [118, 32, 0.9], [140, 24, 0.7], [160, 34, 1.1], [196, 28, 0.8], [220, 38, 1], [128, 12, 0.6], [176, 10, 0.6], [60, -6, 0.6], [-108, -52, 0.6], [-150, -60, 0.7], [-126, -30, 0.7], [-148, -16, 1], [-166, -40, 0.8], [-186, -28, 1], [-210, -44, 1.1], [-118, -14, 0.6], [150, 40, 0.9], [130, 34, 0.7], [170, 24, 0.7], [206, 44, 0.9], [184, 40, 0.7], [104, 24, 0.6], [44, 14, 0.7], [36, 22, 0.6]].map(([u, v, s], i) => ['dgn_rocks_' + 'ab'[i % 2], u, v, i * 67, { size: 1.45 * s, sink: 0.4, room: 0 }])],
  build({ set, r, up }) {
    const V = [[...DG_TOGU, 18, 15, 6], [16, -40, 16, 12, 0]], L = [-64, -50, -36, -22, -8].map((v, i) => ({ p: [[-108, v - 2 + i], [-60, v], [-10, v + 3], [44, v + 8]] })), B = [];
    fill(set, r, up, L, [['dgn_house_a', 10, 9], ['dgn_house_b', 9, 8], ['dgn_house_c', 8, 8]], { half: 1.5, keep: (u, v) => dgVill(u, v) > 2 && dgUp(u, v) < -22, voids: V, tints: DG_T, sizes: [0.72, 0.92], gap: [0.3, 4.4], back: [0, 0.4], fall: 4, B, sides: [1] });
    scatter(r, -34, -34, 6, 5.6, 5.6, 16, 9, 1.6, (u, v) => dgVill(u, v) > 0 && dgUp(u, v) < -18 && V.every(q => quad(u, v, q) > 1.5) && B.every(b => near(u, v, b.u, b.v) > b.R + 0.9), (u, v) => r() < 0.8 && set('dgn_granary_' + 'abc'[Math.floor(r() * 3)], u, v, 30 * Math.floor(r() * 12), { size: 0.9 + 0.3 * r(), room: 0 }));
  },
  paths: [{ p: DG_TRACK, w: 5, kind: 'dirt' }, { p: [[-20, -76], [-10, -64], [-2, -58]], w: 4, kind: 'dirt', lay: true }, { p: [[74, -44], [84, -10], [80, 20], [76, 44]], w: 3.4, kind: 'dirt', lay: true }],
  trees: [...spot(['tree_baobab'], [[74, -98, 1.25], [112, -20, 1.1], [-150, -130, 1]]), ...spot(['tree_thorn'], [[-96, -84, 0.8], [-112, -100, 0.6], [-78, -100, 0.5], [56, -52, 0.7], [104, -104, 0.7], [136, -34, 0.6], [160, -50, 0.6], [78, -26, 0.7], [30, -60, 0.6], [180, -30, 0.7], [-60, -84, 0.6]]), ...spot(['tree_oak', 'tree_oak', 'tree_shrub'], [[56, 60], [62, 48], [88, 50], [92, 64], [58, 74], [90, 82], [76, 40], [66, 32], [84, 32], [54, 40], [98, 40], [72, 24], [46, 122], [60, 128], [82, 130], [96, 124], [70, 140], [104, 28], [92, 20]], 0.7, 1.05)],
  plant: [[3600, (u, v, h, rise, w) => { const d = dgUp(u, v); if (dgVill(u, v) > -2 || [...DG_BEDS, ...DG_MILLET].some(q => quad(u, v, q) < 2) || dgTrack(u, v) < 4 || d > -14 && d < 20) return null; if (d > 0) return sow(w, 0.13, [[0.6, 'tree_shrub'], [0.4, 'tree_tuft']], 0.9); if (near(u, v, 72, 66) < 42) return sow(w, 0.5, [[0.4, 'tree_shrub'], [0.4, 'tree_oak'], [0.2, 'tree_fern']], 0.8); if (d > -66) return sow(w, 0.10, [[1, 'tree_shrub']], 0.9); return sow(w, 0.10, [[0.5, 'tree_tuft'], [0.35, 'tree_shrub'], [0.15, 'tree_thorn']], 0.7); }]],
  fly: [
    { name: 'under the overhang of the old dwellings', kind: 'under', room: 8, sea: true, way: [[-221.3, -122.2, 78.3], [-179.8, -85.2, 49.6], [-141.4, -39.4, 41.1], [-110.4, -10.6, 49.5], [-91.9, -0.6, 28.8], [-54.5, 10.1, 41], [-24.4, 8.3, 27.9], [-3.4, 0.5, 43.2], [63.7, -29.9, 38.4], [108.4, -61.4, 64.1]] },
    { name: 'past the waterfall', kind: 'past', room: 12, sea: true, way: [[-77.2, -154.8, 51.9], [-20.2, -99.5, 44.2], [9, -28.6, 47.8], [48.9, 1.5, 47.7], [80.9, 8.6, 43.8], [111.3, 0.8, 57.8], [168.5, -31.6, 68], [232.6, -72.1, 75.7]] },
  ],
};

// ==================== Elmina: the white castle on its rocks, the lagoon's mouth full of painted canoes, the bridge, coloured houses on both banks, the little fort on its green hill, salt ponds ====================
const EL_LEFT = [[-460, 70], [-330, 42], [-250, 14], [-200, -4], [-160, -20], [-128, -34], [-116, -52], [-114, -76], [-92, -94], [-60, -104], [-30, -106], [-8, -98], [2, -82], [0, -62], [-10, -40], [-16, -20], [-22, 0], [-24, 16], [-20, 34], [-8, 56], [10, 76], [36, 96], [66, 116], [92, 142], [116, 176], [140, 216], [166, 270], [170, 420], [-460, 420]];
const EL_RIGHT = [[420, -20], [330, -34], [250, -40], [200, -46], [160, -54], [120, -66], [88, -78], [66, -76], [54, -58], [44, -34], [36, -12], [32, 6], [32, 22], [38, 40], [52, 58], [76, 78], [104, 100], [130, 130], [154, 168], [178, 210], [204, 262], [214, 420], [420, 420]];
const elL = inside(EL_LEFT), elR = inside(EL_RIGHT), elD = (u, v) => max(elL(u, v), elR(u, v)), EL_CASTLE = [-56, -62, -14], EL_FORT = [-74, 146, -12], EL_BR = [5, 14, 2];
const EL_SAND = inside([[-460, -60], [-330, -40], [-200, -60], [-128, -40], [-116, -26], [-150, 2], [-220, 26], [-330, 70], [-460, 100]]), EL_BEACH = inside([[52, -90], [100, -100], [220, -80], [420, -60], [420, 0], [300, -12], [220, -14], [150, -20], [96, -34], [62, -36], [50, -50]]), elRock = (u, v) => quad(u, v, [-58, -64, 104, 78, -14]);
const elHill = (u, v) => max(lump(u, v, -74, 150, 140, 122, 31, 1.2), lump(u, v, -190, 170, 120, 90, 15, 1.2), lump(u, v, 210, 150, 90, 90, 9, 1.2), lump(u, v, 30, 300, 190, 90, 24, 1.1));
const EL_PONDS = [[22, 122, 26, 18, 38], [44, 140, 26, 18, 38], [66, 158, 26, 18, 38], [8, 140, 26, 18, 38], [30, 158, 26, 18, 38], [52, 176, 26, 18, 38], [16, 176, 26, 18, 38]], elPond = (u, v) => EL_PONDS.reduce((m, q) => min(m, quad(u, v, q)), 999);
const EL_Q1 = [[-14, -34], [-26, -10], [-32, 14], [-32, 34], [-18, 62], [4, 88], [30, 106]], EL_Q2 = [[66, -46], [54, -22], [46, 4], [46, 26], [56, 46], [80, 68], [108, 92], [134, 126], [156, 166]];
const EL_ST = [{ p: EL_Q1, cls: 'major', open: true }, { p: [[-32, 14], [-60, 14], [-96, 10], [-130, 14], [-170, 30], [-216, 44]], cls: 'major', open: true }, { p: [[-24, 50], [-60, 46], [-100, 42], [-150, 54], [-200, 72]], cls: 'minor', open: true }, { p: [[-6, 76], [-50, 78], [-100, 74], [-150, 86], [-190, 100]], cls: 'minor', open: true }, { p: [[14, 96], [-26, 106], [-70, 104], [-120, 108], [-164, 122]], cls: 'minor', open: true }, { p: [[-8, 128], [-34, 118], [-70, 116], [-116, 124], [-140, 140]], cls: 'minor', open: true }, ...[[-64, 14, 104], [-98, 10, 106], [-132, 14, 110], [-168, 30, 122]].map(([u, a, b]) => ({ p: [[u, a - 2], [u + 2, (a + b) / 2], [u + 6, b]], cls: 'minor', open: true })),
  { p: EL_Q2, cls: 'major', open: true }, { p: [[46, 14], [80, 8], [120, 4], [160, 4], [210, 8]], cls: 'major', open: true }, { p: [[56, 46], [92, 34], [130, 30], [170, 32], [214, 38]], cls: 'minor', open: true }, { p: [[86, 72], [124, 60], [166, 60], [210, 68]], cls: 'minor', open: true }, { p: [[118, 104], [150, 92], [200, 98]], cls: 'minor', open: true }, ...[[92, 6, 70], [126, 4, 102], [162, 4, 92], [196, 8, 96]].map(([u, a, b]) => ({ p: [[u - 2, a], [u, (a + b) / 2], [u + 4, b]], cls: 'minor', open: true })), { p: [EL_Q1[2], [-22, 14], [40, 14], EL_Q2[2]], cls: 'major', open: true }];
const EL_H = [['elm_house_a', 12.8, 11], ['elm_house_b', 10, 10], ['elm_house_c', 14.6, 11.2], ['elm_house_d', 8.6, 8], ['elm_house_e', 13.4, 9.4]], EL_T = ['#f4d79a', '#f0b7a0', '#f7ecd2', '#e9c06c', '#d7a48a', '#c9d8d2', '#f2c9b8', '#ffffff'], EL_CH = [84, 54], EL_SH = [[132, 46], [168, 18]];
const ELMINA = {
  id: 'elmina', pic: 'af-town-elmina', name: 'Elmina', at: [5.15, -1.35], bearing: 340, rim: [[0, 0, 205], [-130, 50, 150], [130, 50, 160], [0, 130, 170]], fade: 44, wob: 8, drain: true, noLake: true, instead: 330, clear: [[0, 60, 300]], kind: 1, wild: 0.5,
  top(u, v) {
    const d = elD(u, v), rk = elRock(u, v) < 0 && v < 0 ? 1 : 0; if (d < 0) { const open = EL_BEACH(u, v) > -30 || EL_SAND(u, v) > -30; return open && v < 20 ? clear(-d, 26, 6) : SEA - 0.5 - min(4.4, -d * 0.4); }
    const sb = max(EL_SAND(u, v), EL_BEACH(u, v)), flat = 3.0 + (elHill(u, v) + 0.012 * max(0, v)) * (v > 60 ? smooth(4, 44, elPond(u, v)) : 1), s = beach(d, flat, 16, 9), q = mix(SEA + 0.6, flat, smooth(0, 5, d)); let h = mix(q, s, smooth(-4, 6, sb));
    if (elRock(u, v) < 6 && u < 4) h = max(h, mix(SEA + 0.8, 5.2, smooth(2, 13, d)) * (1 - smooth(0, 8, elRock(u, v)))); const f = near(u, v, EL_FORT[0], EL_FORT[1]); if (f < 50) h = mix(42, h, smooth(24, 50, f)); for (const p of EL_PONDS) if (quad(u, v, p) < 0) return 2.2; return h;
  },
  look(u, v, o) {
    bare(o); const d = elD(u, v), n = noise(u / 18, v / 18, 1251), hl = elHill(u, v); if (d < 0) { calm(o); return; }
    for (const p of EL_PONDS) { const e = quad(u, v, p); if (e < 0) { paint(o, 'lawn', 0); o.style = null; o.s = 0; o.col = [0.88, 0.93, 0.94]; return; } if (e < 2.4) { o.col = [0.72, 0.64, 0.48]; return; } }
    if (elRock(u, v) < 4 && u < 2 && v < -22) { if (d < 15 && u < -2) { paint(o, 'basalt', 1); o.rock = 0; o.col = [0.62, 0.50, 0.38]; return; } o.col = [0.82, 0.73, 0.57]; return; } if (max(EL_SAND(u, v), EL_BEACH(u, v)) > 0) { o.col = [0.94, 0.82, 0.56]; return; }
    if (near(u, v, EL_FORT[0], EL_FORT[1]) < 56) { o.col = n > 0.2 ? [0.55, 0.68, 0.30] : LAWN; return; } if ((v > 126 || abs(u) > 214) && !(u > -34 && u < 100 && v < 200)) { o.wood = 0.8; o.col = [0.30, 0.50, 0.20]; return; } o.col = d < 14 ? [0.82, 0.73, 0.56] : n > 0.3 ? [0.52, 0.66, 0.32] : [0.80, 0.70, 0.52];
  },
  city: { at: [0, 40], size: 2, style: 'dm', square: null, door: false, roads: () => false, streets: EL_ST.slice(0, -1), exact: true, houses: false },
  paths: [{ p: [[156, 166], [180, 200], [206, 250], [224, 330]], w: 7, kind: 'road' }],
  things: [['elm_castle', ...EL_CASTLE, { h: 4.6, sink: 0, size: 1.12 }], ['elm_fort', ...EL_FORT, { h: 41.9, sink: 0, size: 1.35 }], ['elm_bridge', ...EL_BR, { size: [1.24, 1.1, 1], h: 0, sink: 0, room: 0 }], ['elm_church', ...EL_CH, 24], ['elm_posuban_a', ...EL_SH[0], 0], ['elm_posuban_b', ...EL_SH[1], 0],
    ['elm_shed', -14, -18, 104, { size: 0.9 }], ['elm_shed', -26, 4, 98, { size: 0.8 }], ['elm_shed', 40, -4, 80, { size: 0.9 }], ['elm_shed', 47, -26, 64, { size: 0.9 }], ['elm_shed', 38, 26, 92, { size: 0.8 }], ['elm_yard', 96, -46, -10], ['elm_yard', 122, -42, 8, { size: 0.9 }],
    ...along([[-20, -34], [0, -62], [-2, -88], [-14, -103], [-40, -110], [-70, -106], [-98, -96], [-116, -74], [-116, -50]].slice(2), 11, 1).map(([u, v, t], i) => ['elm_rocks_' + 'ab'[i % 2], u + 3 * noise(i, 1, 1291), v + 2 * noise(i, 4, 1291), t + 180 * (i % 2) + 14 * noise(i, 9, 1291), { size: [1.15, 1.7, 1.25 + 0.3 * noise(i, 3, 1291)], h: SEA + 0.3, sink: 0, room: 0 }]),
    ...[[-104, -92, 1.0], [-86, -106, 1.1], [-64, -112, 0.9], [-40, -114, 1.2], [-20, -108, 0.9], [-120, -72, 1], [-122, -54, 0.7], [-10, -118, 0.5], [-132, -92, 0.5], [-54, -122, 0.5]].map(([u, v, s], i) => ['elm_rocks_b', u * 1.06 + 4, v * 1.08, i * 57, { size: 0.8 * s, h: SEA - 0.4, sink: 0, room: 0 }]),
    ...along([[-6, -78], [-8, -60], [-16, -38], [-20, -22]], 4.4).map(([u, v], i) => ['elm_canoe_' + 'abcd'[i % 4], u + 11.5, v, 176 - 0.8 * i + 8 * noise(i, 2, 3), { h: 'water', sink: 0, size: 0.92, room: 0 }]),
    ...along([[82, -88], [62, -84], [47, -66], [38, -44], [30, -20], [25, 0]], 4.6, 3).map(([u, v, t], i) => ['elm_canoe_' + 'dbca'[i % 4], u, v, t + 90 + 7 * noise(i, 5, 3), { h: 'water', sink: 0, size: 0.92, room: 0 }]),
    ...boats(['elm_canoe_b', 'elm_canoe_a', 'elm_canoe_c', 'elm_canoe_d'], [4, -104, 122], [70, -106, 146], [12, -52, 100], [14, -20, 92], [2, 42, 60], [-8, 34, 74], [24, 66, 48], [40, 78, 44], [-160, -52, 30], [150, -88, 150]), ...[[92, -62, 60], [98, -64, 74], [104, -62, 84], [112, -60, 96], [120, -58, 100], [84, -40, 30]].map(([u, v, t], i) => ['elm_canoe_' + 'cadb'[i % 4], u, v, t, { sink: 0.2, size: 0.8, room: 0 }])],
  build({ set, r, up }) {
    const V = [[...EL_CH, 14, 24, 24], [...EL_SH[0], 9, 9, 0], [...EL_SH[1], 9, 9, 0], [-20, -8, 14, 44, 10], [43, -4, 14, 66, -10]], ok = (u, v) => elD(u, v) > 5 && max(EL_SAND(u, v), EL_BEACH(u, v)) < -3 && elRock(u, v) > 5 && near(u, v, EL_FORT[0], EL_FORT[1]) > 44 && EL_PONDS.every(p => quad(u, v, p) > 4) && abs(u) < 214;
    fill(set, r, up, EL_ST, EL_H, { keep: ok, voids: V, tints: EL_T, sizes: [0.78, 0.96], gap: [0.2, 1.4], fall: 4.8 });
  },
  trees: [...spot(['tree_palm'], [[-140, -8], [-150, -2], [-160, -4], [-170, 6], [-184, 8], [-200, 20], [-214, 18], [-120, -12], [-104, -8], [-96, -14], [140, -22], [150, -16], [164, -18], [176, -10], [190, -14], [206, -10], [222, -12], [112, -22], [100, -18], [-30, -44], [-240, 30], [240, -16]], 0.85, 1.2), ...spot(['tree_oak'], [[-70, 62], [-120, 30], [-90, 60], [100, 20], [148, 48], [112, 82], [180, 46], [-150, 70], [-40, 62]], 0.75, 1)],
  plant: [[3600, (u, v, h, rise, w) => { const d = elD(u, v); if (d < 4 || EL_PONDS.some(p => quad(u, v, p) < 4) || near(u, v, EL_FORT[0], EL_FORT[1]) < 50 || max(EL_SAND(u, v), EL_BEACH(u, v)) > -2 || elRock(u, v) < 4) return null; if (near(u, v, EL_FORT[0], EL_FORT[1]) < 60) return sow(w, 0.2, [[1, 'tree_shrub']]); if (u > -36 && u < 90 && v > 96 && v < 200) return sow(w, 0.08, [[0.6, 'tree_shrub'], [0.4, 'tree_tuft']]); if (v > 122 || abs(u) > 212) if (abs(u + 74) < 70 && v < 240) return sow(w, 0.12, [[0.6, 'tree_oak'], [0.4, 'tree_shrub']], 0.7); return sow(w, 0.34, [[0.7, 'tree_oak'], [0.1, 'tree_rainforest'], [0.2, 'tree_palm']]); return sow(w, 0.1, [[0.4, 'tree_palm'], [0.4, 'tree_oak'], [0.2, 'tree_shrub']], 0.8); }]],
  fly: [
    { name: 'into the lagoon mouth and over the bridge', kind: 'through', room: 12, sea: true, way: [[57, -264.2, 62], [37, -184.2, 42], [21, -114.2, 28], [11, -64.2, 23], [8, -28.6, 26.7], [3.6, 5.5, 23], [10, 41.4, 29.7], [37, 85.8, 30], [87, 125.8, 36], [137, 185.8, 51.9]] },
    { name: 'round the white castle', kind: 'round', room: 12, way: orbit(-58, -60, 72, -250, -20, [40, 26, 18, 20, 30, 40]) },
  ],
};

// ==================== A cocoa village: four silk-cotton giants over a clearing of red earth, beans drying on long tables, the lorry, the log bridge over the stream, the chief's house ====================
const CO_STREAM = [[-26, 156, 7, 5.4], [-8, 134, 9, 5.0], [14, 108, 11, 4.6], [34, 84, 12, 4.2], [42, 58, 12, 3.8], [40, 28, 12, 3.4], [44, 2, 13, 3.0], [54, -20, 14, 2.6], [70, -34, 15, 2.2], [90, -46, 16, 2.0], [116, -58, 17, 1.8], [146, -66, 18, 1.6], [178, -74, 18, 1.5], [206, -84, 18, 1.4]], coStream = lineAt(curve(CO_STREAM, 6).map(q => [q[0], q[1], q[2] / 2]));
const CO_ROAD = [[-60, -236], [-54, -190], [-44, -154], [-36, -128], [-34, -108], [-28, -94], [-12, -82], [8, -70], [26, -56], [42, -40], [52, -31]], CO_ROAD2 = [[76, -17], [90, -4], [106, 14], [126, 30], [150, 38]], CO_BR = [64, -24, 30], coRoad = way([...CO_ROAD, ...CO_ROAD2]);
const coRed = inside([[-118, -82], [-100, -110], [-66, -108], [-44, -116], [-20, -94], [6, -76], [20, -60], [4, -46], [-26, -38], [-56, -34], [-92, -46], [-118, -56]]), CO_GIANTS = [[-106, -66, 1.2, 20], [-134, 4, 1.15, 80], [-84, -14, 1.24, 150], [-36, -10, 1.16, 230]], coVill = inside([[92, 26], [112, 10], [150, 14], [186, 26], [194, 52], [172, 76], [128, 82], [98, 66]]);
const CO_H = [['coc_house_a', -66, -64, 24, '#e9b276'], ['coc_house_a', -48, -46, 18], ['coc_house_b', -20, -50, -4], ['coc_house_c', 2, -52, -10], ['coc_house_c', 104, 58, 10], ['coc_house_b', 116, 30, 14], ['coc_house_a', 176, 54, -30, '#f0c890'], ['coc_house_b', 168, 26, -24], ['coc_house_c', 80, 36, 30]], CO_CHIEF = [142, 58, -8], CO_YAMS = [[-90, -98, 12, 8, 24], [-80, -94, 11, 8, 24], [-86, -107, 12, 8, 24], [-75, -103, 11, 8, 24]], CO_BEDS = [[172, -10, 14, 9, -14], [187, -14, 14, 9, -14], [170, -20, 14, 9, -14], [184, -24, 14, 9, -14]];
const coFree = (u, v) => CO_H.every(([, a, b]) => near(u, v, a, b) > 10) && near(u, v, CO_CHIEF[0], CO_CHIEF[1]) > 15 && coRoad(u, v) > 4.4 && CO_GIANTS.every(g => near(u, v, g[0], g[1]) > 11) && [...CO_YAMS, ...CO_BEDS].every(q => quad(u, v, q) > 1);
const COCOA = {
  id: 'cocoa', pic: 'af-farm-cocoa', name: 'the cocoa village', at: [7.3, -2.6], bearing: 20, rim: [[0, 0, 200], [110, 20, 150], [-110, 0, 150]], fade: 56, wob: 10, drain: true, noLake: true, instead: 320, clear: [[0, 20, 260]], kind: 0.8, wild: 0.3, thin: [0.65, 420], water: 'green',
  land(u, v, h) {
    const far = smooth(80, 220, v) + 0.6 * smooth(150, 230, abs(u)), d = coStream(u, v); let f = 6.4 + 0.5 * G(u, v, 1261) + 0.02 * max(0, v) + (h - 6) * 0.7 * min(1, far) + 3 * smooth(20, 120, v) * (0.6 + 0.4 * noise(u / 60, v / 60, 1262)); f = mix(6.2, f, smooth(0, 14, -coRed(u, v))); f = mix(6.0, f, smooth(0, 16, -coVill(u, v)));
    const L = mix(6.0, 2.2, smooth(0, 200, u + 0.3 * (-v))) ; return mix(min(f, L + 1.6 + 0.6), f, smooth(3, 22, d));
  },
  rivers: [{ n: 'a forest stream', p: CO_STREAM }], lakes: [{ n: 'a forest pond', ring: oval(210, -90, 22, 15, 14, -10), level: 1.4 }],
  look(u, v, o) {
    bare(o); o.biome = 'rain'; const d = coStream(u, v), n = noise(u / 15, v / 15, 1263), rd = coRed(u, v); for (const q of [...CO_YAMS, ...CO_BEDS]) if (quad(u, v, q) < 0) { o.col = [0.66, 0.44, 0.26]; return; }
    if (rd > 2 * n) { paint(o, 'redearth', 0.35); o.col = [0.76, 0.42, 0.24]; return; } if (d < 7) { o.col = n > 0 ? [0.46, 0.62, 0.26] : [0.72, 0.60, 0.40]; return; } if (coVill(u, v) > 0) { o.col = n > 0.05 ? [0.50, 0.68, 0.28] : [0.80, 0.58, 0.36]; return; }
    if (rd > -34 && v < 40 || u > -30 && u < 60 && v < -62) { o.col = n > -0.1 ? [0.56, 0.42, 0.24] : [0.40, 0.56, 0.22]; return; } o.wood = 0.7; o.col = n > 0 ? [0.36, 0.56, 0.20] : [0.44, 0.63, 0.25];
  },
  things: [...[...CO_YAMS, ...CO_BEDS].map(([u, v, w, d, t]) => ['dgn_bed', u, v, t, { size: [w / 11, 1, d / 7], sink: 0, room: 0 }]), ...CO_H.map(([k, u, v, t, c]) => [k, u, v, t, { tint: c, size: 1.34 }]), ['coc_chief', ...CO_CHIEF, { size: 1.3 }], ['coc_store', -88, -76, 20, { size: 1.3 }], ['coc_store', 14, -58, -10, { size: 1.3 }], ['coc_store', 94, 50, 0, { size: 0.8 }], ['coc_table', -76, -82, 156, { size: 1.3 }], ['coc_table', -72, -89, 156, { size: 1.3 }], ['coc_table', -58, -76, 156, { size: 1.3 }], ['coc_table', -54, -83, 156, { size: 1.3 }], ['coc_table', -40, -82, 170, { size: [0.65, 1.3, 1.3] }], ['coc_pods', -44, -94, 0, { size: 1.4 }], ['coc_pods', -14, -66, 40], ['coc_lorry', -4, -77, 204, { size: 1.35 }], ['coc_bridge', ...CO_BR, { size: [1.12, 1, 1], h: 3.0, sink: 0, room: 0 }]],
  paths: [{ p: CO_ROAD, w: 6, kind: 'red' }, { p: CO_ROAD2, w: 5, kind: 'red', lay: true }, { p: [[106, 14], [104, 34], [100, 48]], w: 3.4, kind: 'red', lay: true }],
  trees: [...CO_GIANTS.map(([u, v, s, t]) => ['tree_silkcotton', u, v, s, t]), ...rowOf(['tree_cocoa'], [[-150, -44], [-128, -34], [-104, -30], [-72, -20], [-48, -22], [-14, -28]], 8.5, 1.2, 1.6), ...rowOf(['tree_cocoa'], [[-150, 26], [-110, 22], [-66, 20], [-20, 22]], 9, 1.1, 1.5), ...rowOf(['tree_cocoa'], [[-150, -10], [-110, -6], [-66, 0], [-14, -8]], 9, 1.1, 1.5), ...rowOf(['tree_cocoa'], [[-14, -110], [10, -98], [34, -78], [50, -58]], 9, 1.35, 1.75), ...rowOf(['tree_cocoa'], [[8, -116], [28, -102], [50, -82], [66, -62]], 9, 1.35, 1.75), ...rowOf(['tree_cocoa'], [[30, -120], [50, -106], [70, -88]], 10, 1.35, 1.75),
    ...spot(['tree_banana'], [[-112, -98], [-118, -92], [-106, -106], [-124, -104], [22, -34], [16, -28], [26, -26], [8, -26], [20, -20], [84, -70], [92, -78], [100, 4], [120, 10], [-134, -84], [-30, -42], [-10, -40], [-60, -34], [-84, -44], [-96, -52], [18, -44], [-62, -120], [-48, -126], [-104, -116], [98, -100], [106, -92]], 1, 1.3), ...spot(['tree_oilpalm'], [[-80, -122], [-116, -108], [-100, -124], [6, -30], [30, -30], [-100, -30], [102, -86], [128, -98], [84, -96], [140, 4], [186, 10], [116, 88], [-10, -8]], 0.95, 1.25), ...spot(['tree_oak'], [[-110, -84], [-68, -112], [-54, -122], [0, -92], [14, -84], [-6, -100], [66, -66], [82, -58], [30, 2], [24, -8], [124, -30], [138, -40], [104, -18], [126, -10], [160, -44], [56, 20], [60, 44], [22, 40], [120, 100], [96, 84], [66, 66], [-150, -70], [150, -96]], 1.0, 1.4)],
  plant: [[3300, (u, v, h, rise, w) => { const d = coStream(u, v), rd = coRed(u, v); if (d < 1.5 || rd > -3 || !coFree(u, v) || coVill(u, v) > -2) return null; if (d < 6) return sow(w, 0.4, [[0.6, 'tree_fern'], [0.4, 'tree_shrub']]); if (u < 0 && v < 44) return sow(w, 0.44, [[0.66, 'tree_cocoa'], [0.2, 'tree_oak'], [0.14, 'tree_banana']]); if (v > 60) return sow(w, 0.5, [[0.72, 'tree_oak'], [0.18, 'tree_rainforest'], [0.1, 'tree_oilpalm']], 1.05); return sow(w, 0.5, [[0.45, 'tree_oak'], [0.25, 'tree_fern'], [0.15, 'tree_banana'], [0.15, 'tree_shrub']]); }]],
  fly: [{ name: 'between the giant trunks under their crowns', kind: 'between', room: 8, way: tidy([[-30, -210, 50], [-52, -140, 32], [-66, -90, 21], [-74, -52, 17], [-68, -20, 16], [-62, 10, 17], [-60, 46, 24], [-66, 100, 38], [-80, 170, 56]]) }, { name: 'along the stream and over the log bridge', kind: 'along', room: 10, way: tidy([[230, -100, 40], [170, -74, 24], [118, -58, 18], [84, -40, 17], [58, -16, 18], [44, 20, 20], [40, 60, 23], [24, 104, 28], [-10, 150, 38]]) }],
};

// ==================== The Congo: a broad river the colour of silver and earth, long wooded islands, black side streams, rapids between dark rocks, a white steamer, the village on stilts ====================
const CG_L = 0.6, CG_A = [[34, -196, 24], [46, -168, 30], [24, -136, 74], [-6, -108, 106], [10, -76, 100], [24, -40, 88], [22, -8, 84], [-14, 26, 66], [-68, 52, 48], [-108, 100, 46], [-110, 154, 50], [-68, 210, 84], [-14, 262, 92], [42, 318, 86], [90, 376, 72], [116, 434, 46], [121, 478, 25], [118, 505, 24]].map(q => [...q, CG_L, q[1] < -90 && q[1] > -130 ? 1 : q[1] <= -130 && q[1] > -160 || q[1] >= -90 && q[1] < -70 ? 0.35 : 0]);
const CG_B = [[28, -20, 74], [42, 14, 54], [36, 58, 46], [4, 104, 46], [-28, 152, 48], [-50, 200, 70]].map(q => [...q, CG_L]), CG_C = [[-196, 2, 9, 2.4], [-150, -14, 10, 1.9], [-110, -20, 12, 1.5], [-76, -34, 14, 1.1], [-52, -48, 16, 0.8], [-22, -60, 22, CG_L]], CG_D = [[192, 104, 8, 2.5], [178, 74, 9, 2.0], [148, 54, 10, 1.6], [120, 36, 12, 1.2], [98, 12, 14, 0.8], [62, -12, 24, CG_L]];
const cgw = P => lineAt(curve(P, 6).map(q => [q[0], q[1], q[2] / 2])), cgA = cgw(CG_A), cgB = cgw(CG_B), cgC = cgw(CG_C), cgD = cgw(CG_D), cgMain = (u, v) => min(cgA(u, v), cgB(u, v)), cgWet = (u, v) => min(cgMain(u, v), cgC(u, v), cgD(u, v));
const cgIsle = inside([[14, 34], [6, 68], [-28, 116], [-60, 166], [-82, 160], [-84, 118], [-66, 78], [-20, 42]]), cgVeil = (u, v) => { const l = hypot(u, v + 180), a = u / l, b = (v + 180) / l; return l < 620 && [10, 22, 36, 52].some(s => cgMain(u + a * s, v + b * s) < -3); };   // cgVeil: a tall tree here would hide the river from where the picture is taken
const CG_POOL = oval(-100, -46, 19, 12, 16), cgPool = outline(CG_POOL), cgVill = inside([[62, -92], [84, -98], [122, -78], [128, -46], [106, -22], [82, -28], [72, -50]]), cgSand = (u, v) => max(lump(u, v, -28, -16, 26, 34, 1, 1), lump(u, v, 14, 212, 30, 52, 1, 1), lump(u, v, 14, 34, 20, 18, 1, 1), lump(u, v, -74, 166, 24, 20, 1, 1), lump(u, v, -64, -84, 22, 20, 1, 1), lump(u, v, -132, 118, 20, 34, 1, 1), lump(u, v, 74, -60, 16, 40, 1, 1), lump(u, v, 20, 372, 30, 40, 1, 1), lump(u, v, -20, 92, 9, 26, 0.8, 1));
const CG_HUTS = [[90, -74, 78, 1], [100, -58, 70, 0.92], [82, -60, 84, 0.86], [112, -76, 60, 0.9], [118, -56, 88, 0.95], [104, -40, 74, 0.9], [90, -40, 80, 0.85], [122, -40, 70, 0.8], [98, -92, 80, 0.85]];
const CONGO = {
  id: 'congo', pic: 'af-nat-congo', name: 'the Congo', at: [1.6, 22], bearing: 260, rim: [[0, 0, 200], [-10, 170, 185], [50, 335, 165]], fade: 50, wob: 8, drain: true, noLake: true, instead: 330, alone: 260, clear: [[0, 40, 240], [40, 300, 220]], kind: 0.7, wild: 0.3, thin: [0.22, 760], water: 'congo',
  land(u, v, h) { const d = cgWet(u, v), m = cgMain(u, v), f = 2.7 + 0.5 * G(u, v, 1271) + 1.2 * smooth(20, 90, d) + max(0, h - 6) * 0.14 * smooth(60, 130, d); return mix(min(f, 1.6 + (cgSand(u, v) > 0 ? 0 : 0.7)), f, smooth(4, 26, m)); },
  rivers: [{ n: 'the Congo', p: CG_A }, { n: 'the Congo', p: CG_B }, { n: 'a black forest river', p: CG_C }, { n: 'a black forest river', p: CG_D }], lakes: [{ n: 'a forest pool', ring: CG_POOL, level: 2.4 }],
  look(u, v, o) {
    bare(o); o.biome = 'rain'; const m = cgMain(u, v), n = noise(u / 16, v / 16, 1272);
    if (cgPool(u, v) < 4) { o.water = 'mirror'; o.w = 0.8; }
    if (cgSand(u, v) > 0.06 && m < 26 && m > -3) { o.col = [0.90, 0.80, 0.58]; return; } if (cgVill(u, v) > 0) { o.col = n > 0 ? [0.76, 0.62, 0.42] : [0.52, 0.62, 0.32]; return; } if (cgPool(u, v) < 12) { o.col = [0.52, 0.70, 0.32]; return; } o.wood = 1; o.col = n > 0 ? [0.17, 0.38, 0.20] : [0.22, 0.45, 0.20];
  },
  things: [...boats('cng_steamer', [26, -62, 238, 0.9]), ...boats('cng_barge', [43, -35, 238, 0.9]), ...CG_HUTS.map(([u, v, t, s], i) => ['cng_hut', u, v, t - 90, { size: 1.3 * s, sink: 0.4, room: 0 }]), ...[['gnv_house_b', 70, -84, 60, '#9db8c8'], ['gnv_house_d', 68, -40, 90, '#8fb2cc'], ['gnv_house_f', 84, -96, 40, '#a8bcc4']].map(([k, u, v, t, c]) => [k, u, v, t, { tint: c, h: 'water', size: 1.2, sink: 0, room: 0 }]), ['gnv_jetty', 66, -72, 180, { h: 'water', sink: 0, room: 0, size: [1.2, 1, 1] }], ['gnv_jetty', 72, -46, 170, { h: 'water', sink: 0, room: 0 }], ['gnv_jetty', 64, -54, 90, { h: 'water', sink: 0, room: 0, size: [0.8, 1, 1] }],
    ...boats(['gnv_canoe_a', 'gnv_canoe_c'], [58, -84, 30], [62, -92, 40], [60, -62, 80], [66, -36, 110], [50, -100, 20], [22, 60, 120], [-92, 80, 130], [-46, 214, 40]),
    ...[['a', -52, -94, 20, 1.1], ['b', -66, -100, 90, 1], ['b', -44, -104, 10, 0.9], ['a', -22, -102, 160, 1.1], ['b', -12, -108, 40, 0.8], ['a', 18, -106, 10, 1.15], ['b', 4, -104, 70, 0.7], ['b', 34, -110, 120, 0.9], ['a', 46, -112, 200, 1.2], ['a', 58, -106, 60, 1], ['b', -34, -98, 200, 0.6], ['b', 44, -98, 0, 0.7], ['a', -74, -112, 0, 1], ['b', 28, -122, 60, 1], ['a', -8, -126, 100, 1]].map(([k, u, v, t, s]) => ['cng_rocks_' + k, u, v, t, { size: 1.55 * s, h: CG_L - 1.3, sink: 0, room: 0 }])],
  falls: [{ steam: [-165, 90], h: 16, size: 5, w: 0.3 }, { steam: [120, 150], h: 16, size: 5, w: 0.3 }],
  trees: [...spot(['tree_kapok'], [[-62, 104, 0.5], [-122, -80, 0.95], [-108, -8, 0.8], [130, 20, 0.85], [-168, 30, 0.9], [156, -14, 0.9], [-56, 122, 0.55], [90, 150, 0.8], [-170, -70, 0.9], [60, 230, 0.8], [-150, 200, 0.8]]), ...spot(['tree_flamboyant'], [[-84, -84, 0.9], [-130, -40, 1.3], [136, -52, 1.5], [-120, 34, 1.3], [104, 70, 1.3], [166, 40, 1.4], [70, 190, 1.3]]), ...spot(['tree_ipe_yellow'], [[-140, -14, 1.4], [92, 96, 1.4], [-160, 70, 1.3], [146, 120, 1.5]]), ...spot(['tree_palm', 'tree_oilpalm'], [[-70, -92], [-76, -78], [-92, -100], [80, -112], [106, -114], [138, -70], [86, -14], [-46, -28], [-42, 2], [136, -56], [-86, -92], [-6, 52], [-16, 60], [-40, 92], [-66, 128], [-50, 144]], 0.95, 1.3)],
  plant: [[9000, (u, v, h, rise, w) => {
    const d = cgWet(u, v), p = cgPool(u, v); if (d < 2.5 || p < 5 || abs(u + 88 - 0.3 * (v + 70)) < 15 && v > -84 && v < -40 || cgVill(u, v) > -3 || u > 56 && u < 124 && v < -84 && noise(u / 9, v / 9, 1277) < 0.35 || cgSand(u, v) > 0.08 && cgMain(u, v) < 24) return null;
    if (cgIsle(u, v) > -2) return sow(w, 0.9, [[0.62, 'tree_oak'], [0.24, 'tree_palm'], [0.14, 'tree_fern']], 0.85);
    return cgVeil(u, v) ? sow(w, 0.62, [[0.16, 'tree_oilpalm'], [0.6, 'tree_fern'], [0.24, 'tree_oak']], 0.62) : sow(w, near(u, v, 0, 40) < 160 ? 0.62 : 0.44, d < 8 ? [[0.4, 'tree_palm'], [0.3, 'tree_oak'], [0.3, 'tree_fern']] : [[0.52, 'tree_oak'], [0.34, 'tree_rainforest'], [0.14, 'tree_palm']], 1.1);
  }]],
  fly: [
    { name: 'over the rapids and up the river past the long island', kind: 'between', room: 10, sea: true, way: [[-49.2, -228.3, 57.8], [-25.3, -161.8, 28.1], [1.6, -101.6, 25.6], [14.9, -61.8, 37.4], [17.9, -13.9, 30.6], [-8.1, 27.6, 13.1], [-62.8, 55.3, 17], [-103.6, 98.7, 15.3], [-108.8, 155.3, 19], [-69.4, 214.9, 15.3], [-20.1, 264.1, 35.6], [40.3, 316.9, 51.6]] },
    { name: 'round the steamer', kind: 'round', room: 10, sea: true, way: [[38, 112.8, 47.4], [64.6, 41.8, 37.7], [93.1, -35.1, 32.3], [95.4, -73.2, 30.2], [79.1, -105, 25.9], [48.6, -123.6, 21.3], [12.7, -123.5, 20.8], [-17.7, -105, 23], [-34, -73.2, 28.5], [-32.6, -35.1, 36.7], [-4, 37.6, 41.4], [23.3, 113.6, 49.1]] },
  ],
};

// ==================== Ennedi: the giant arch between two towers of red rock, needles, the double arch, terraces of sandstone, a pool with palms, pale pink dunes ====================
const EN_L = inside([[-460, -260], [-190, -210], [-128, -160], [-96, -122], [-92, -84], [-108, -44], [-128, -12], [-190, 10], [-300, 22], [-460, 14]]), EN_R = inside([[460, -270], [200, -220], [128, -170], [88, -128], [80, -88], [94, -52], [116, -22], [160, 4], [230, 20], [330, 30], [460, 24]]), enIn = (u, v) => max(EN_L(u, v), EN_R(u, v));
const EN_ARCH = [2, -18, 0], EN_DBL = [-88, 10, 12], EN_POOL = oval(-72, -38, 9, 5.4, 14, 10), enPool = outline(EN_POOL), EN_TRACK = [[-30, -210], [-6, -150], [10, -112], [-6, -80], [2, -50], [2, -18], [6, 20], [-16, 60], [-46, 110], [-40, 200]], enTrack = way(EN_TRACK);
const EN_M = [['c', -204, 96, 8, 1.4], ['a', -112, 128, -14, 0.9], ['b', 10, 150, 20, 1.0], ['c', 172, 120, -10, 1.3], ['d', 104, 66, 30, 0.7], ['d', -228, 50, 0, 1]];
const ENNEDI = {
  id: 'ennedi', pic: 'af-nat-ennedi', name: 'the arches of Ennedi', at: [17.1, 22.2], bearing: 30, rim: [[0, 0, 220], [-110, 20, 180], [110, 20, 180], [0, 130, 200]], fade: 60, wob: 10, dry: true, noLake: true, instead: 360, alone: 320, clear: [[0, 60, 380]], kind: 1, wild: 0, thin: [0.04, 1000], cap: 90,
  top(u, v) {
    const s = 3.2 + 0.5 * G(u, v, 1281), d = enIn(u, v), far = smooth(70, 150, v), jit = 6 * noise(u / 17, v / 17, 1282) + 3 * noise(u / 8, v / 8, 1283); let h = s + 1.8 * dunes(u, v, 1284, 40, 2, 35) + far * (10 + dunes(u, v, 1285, 78, 26, 60));
    h += lump(u, v, 34, -30, 40, 26, 6, 1.2) + lump(u, v, -26, -26, 34, 24, 5, 1.2) + lump(u, v, EN_DBL[0], EN_DBL[1], 60, 26, 3, 1); for (const [, a, b, , z] of EN_M) h += lump(u, v, a, b, 52 * z, 40 * z, 5, 1);
    if (d > -16) { const e = d + jit; h += cliff(e, 26, { foot: 14, scree: 0.2 }) + cliff(e - 20, 17, { foot: 7, scree: 0.12 }) + cliff(e - 44 - 4 * noise(u / 30, v / 30, 1286), 13, { foot: 6, scree: 0.1 }); } return h;
  },
  lakes: [{ n: 'a guelta', ring: EN_POOL, level: 2.4 }], water: 'green',
  look(u, v, o) {
    bare(o); o.biome = 'desert'; const d = enIn(u, v), n = noise(u / 30, v / 22, 1287); if (enPool(u, v) < 6) { o.col = enPool(u, v) < 3 ? [0.52, 0.58, 0.32] : [0.90, 0.66, 0.46]; return; }
    if (d > -5 || EN_M.some(([, a, b, , z]) => near(u, v, a, b) < 20 * z)) { paint(o, 'sandstone', 1); o.col = [0.80, 0.42, 0.24]; return; } o.col = v > 90 ? [0.95, 0.74, 0.65] : n > 0.2 ? [0.92, 0.62, 0.50] : [0.94, 0.71, 0.56]; if (enTrack(u, v) < 3) o.col = [0.82, 0.50, 0.38];
  },
  things: [['end_arch', ...EN_ARCH, { h: 4, sink: 0, room: 0, size: [0.86, 0.81, 0.96] }], ['end_double', ...EN_DBL, { sink: 0.5, room: 0 }], ['end_spire_a', -140, 44, 0, { size: 1.05, sink: 0.5, room: 0 }], ['end_spire_b', -56, 4, 180, { size: 1.15, sink: 0.5, room: 0 }], ['end_spire_a', 68, 16, 60, { size: 1, sink: 0.5, room: 0 }],
    ...EN_M.map(([k, u, v, t, s]) => ['end_mesa_' + k, u, v, t, { size: s, sink: 0.6, room: 0 }]), ['end_mesa_d', 46, -44, 10, { size: 0.62, sink: 1, room: 0 }], ['end_mesa_b', -38, -40, -14, { size: 0.5, sink: 1, room: 0 }],
    ['end_mesa_a', -104, -104, 68, { size: 1.05, sink: 1, room: 0 }], ['end_mesa_b', -112, -62, 40, { size: 1.1, sink: 1, room: 0 }], ['end_mesa_c', -160, -24, 14, { size: 1.1, sink: 1, room: 0 }], ['end_mesa_a', 94, -112, -74, { size: 1.05, sink: 1, room: 0 }], ['end_mesa_c', 104, -62, -44, { size: 1, sink: 1, room: 0 }], ['end_mesa_b', 144, -34, -26, { size: 1.2, sink: 1, room: 0 }], ['end_mesa_c', 208, -8, -14, { size: 1.2, sink: 1, room: 0 }],
    ...[[-40, -58, 0.5], [28, -54, 0.6], [16, -46, 0.3], [-14, -48, 0.35], [72, -10, 0.6], [-116, 6, 0.5], [40, 6, 0.4], [-60, 40, 0.4], [56, 50, 0.5]].map(([u, v, s], i) => ['dgn_rocks_' + 'ab'[i % 2], u, v, i * 71, { size: 1.5 * s + 0.2, sink: 0.6, room: 0 }])],
  paths: [{ p: EN_TRACK.slice(0, 8), w: 3.6, kind: 'dirt', lay: true }],
  trees: [...spot(['tree_date_palm'], [[-84, -40], [-83, -33], [-76, -29], [-66, -30], [-60, -36], [-64, -46], [-78, -47], [76, -28], [80, -22]], 0.7, 1), ...spot(['tree_thorn'], [[-48, -92, 0.95], [20, -76, 0.6], [46, -104, 1.05], [68, -84, 0.75], [4, 24, 0.7], [-20, 24, 0.6], [40, 40, 0.6], [-120, 40, 0.7], [110, 10, 0.6]]), ...spot(['tree_tuft', 'tree_shrub'], [[-32, -100], [-26, -96], [34, -110], [40, -98], [-52, -106], [14, -104], [-22, -70], [-84, -60]], 0.8, 1.2)],
  plant: [[900, (u, v, h, rise, w) => { const d = enIn(u, v); if (d > 30) return sow(w, 0.05, [[1, 'tree_shrub']]); return d < -10 && v < 90 ? sow(w, 0.06, [[0.7, 'tree_tuft'], [0.3, 'tree_scrub']], 0.8) : null; }]],
  fly: [
    { name: 'through the giant arch', kind: 'through', room: 8, way: tidy([[2, -260, 74], [2, -180, 58], [2, -100, 36], [2, -18, 30], [2, 50, 46], [4, 110, 60], [20, 180, 72], [40, 250, 84]]) },
    { name: 'slalom between the towers', kind: 'between', room: 10, sea: true, way: [[197.1, -150.4, 91.9], [142.4, -63.4, 104.8], [99.1, 8.4, 64.6], [58.3, 49.1, 55.8], [9.9, 70, 46.1], [-54.6, 57.8, 49], [-108, 55.2, 62.8], [-161.2, 81.6, 70.5], [-216, 135.2, 81.5]] },
  ],
};
// ==================== The eye of the Richat: clean rings of blue-grey and violet stone standing in the sand like steps, a brown wall round them, a brown cone in the middle with a pale eye, dunes on one side, a small oasis on the other ====================
const RI_C = [8, 74], RI_Z = 7, RI_GAP = -103, riP = (u, v) => hypot(u - RI_C[0], v - RI_C[1]), riG = (u, v) => { let a = Math.atan2(v - RI_C[1], u - RI_C[0]) - RI_GAP * RAD; a = Math.atan2(Math.sin(a), Math.cos(a)); return abs(a) * riP(u, v); };   // metres from the middle, metres from the line through the gaps
const RI_RINGS = [['a', 163, 12.5, 28], ['b', 131, 14.5, 24], ['c', 97, 21.5, 16], ['d', 38, 30, 12]];   // the models rch_ring_*: metres from the middle to the crest, degrees a piece takes, how many: what is left of the circle is the gap
const riWalls = read([[0, 3], [30, 3], [34, 4], [39, 7], [43, 7], [57, 0], [84, 0], [92.5, 6], [99, 6], [106, 3], [119, 3], [127, 8], [135, 8], [141.5, 1.6], [151, 1.6], [160, 7.5], [165, 8], [170, 14.6], [180, 14.6], [246, 0]]), riFloor = read([[0, 3], [30, 3], [34, 4], [39, 7], [43, 7], [57, 0], [84, 0], [119, 2.4], [150, 1.6], [180, 6], [246, 0]]);   // the ground under the models (always lower than they are), and where the gaps are
const RI_POOL = oval(-104, -84, 13, 9, 14, 14), riPool = outline(RI_POOL);
const RICHAT = {
  id: 'richat', pic: 'af-nat-richat', name: 'the Eye of the Sahara', at: [21.1, -11.4], bearing: 250, rim: [[6, 72, 238], [0, -20, 200]], fade: 60, wob: 10, dry: true, noLake: true, instead: 360, alone: 340, clear: [[0, 60, 360]], kind: 0.5, wild: 0, thin: [0.05, 460], water: 'turquoise',
  top(u, v) {
    const p = riP(u, v), out = smooth(176, 212, p); let H = RI_Z + mix(riFloor(p), riWalls(p), smooth(15, p > 168 ? 48 : 19, riG(u, v))); const s = smooth(10, 90, u + 0.35 * (-v)) * out; H += 0.25 * G(u, v, 1294) * out + s * dunes(u, v, 1295, 24, 2.6, -18) + (1 - s) * out * dunes(u, v, 1296, 60, 3.5, 30);
    const ax = near(u, v, -104, -84); return p > 173 && ax < 62 ? mix(7, H, smooth(34, 62, ax)) : H;
  },
  lakes: [{ n: 'the pool of the oasis', ring: RI_POOL, level: 6.3 }],
  look(u, v, o) { bare(o); o.biome = 'desert'; const pd = riPool(u, v); if (pd < 6) { o.col = pd < 2.5 ? [0.56, 0.62, 0.34] : [0.90, 0.76, 0.48]; return; } o.col = [0.93, 0.79, 0.50]; paint(o, 'richat', 1); },
  things: [['rch_minaret', -122, -66, 10, { size: 1.1 }], ['rch_hut', -78, -100, 0], ['rch_hut', -70, -94, 40], ['rch_hut', -80, -90, 80], ['rch_hut', -70, -104, 120, { size: 0.9 }], ['rch_house_a', -56, -104, 24], ['rch_house_b', -122, -104, -16], ['rch_house_c', -146, -56, 14]],
  build({ set, r }) {
    for (const [k, R, A, n] of RI_RINGS) for (let j = 0; j < n; j++) { const a = (RI_GAP + (360 - A * n) / 2 + A * (j + 0.5)) * RAD, c = Math.cos(a), s = Math.sin(a), w = r(); set(`rch_ring_${k}${k === 'd' ? 'ac'[j % 2] : w < 0.6 ? 'a' : w < 0.72 ? 'b' : 'c'}`, RI_C[0] + R * c, RI_C[1] + R * s, face(c, s), { h: RI_Z, sink: 0, room: 0 }); }
    for (let j = 0; j < 34; j++) { const a = (j + 0.8 * r()) / 34 * 2 * Math.PI, R = 173 + 4 * r(), u = RI_C[0] + R * Math.cos(a), v = RI_C[1] + R * Math.sin(a), s = 0.3 + 0.32 * r(); if (r() < 0.35 || riG(u, v) < 24 || near(u, v, -104, -84) < 34) continue; set('rch_crag_c', u, v, a / RAD + 90 + 30 * (r() - 0.5), { size: [s * (0.8 + 0.6 * r()), s * 0.75, s * 0.9], sink: 0.8, room: 0 }); }
  },
  paths: [{ p: [[-64, -134], [-62, -118], [-92, -104], [-124, -84], [-158, -44], [-184, 0], [-206, 44]], w: 3.4, kind: 'dirt', lay: true }],
  trees: spot(['tree_date_palm'], [[-116, -76], [-120, -88], [-108, -98], [-94, -96], [-88, -86], [-90, -76], [-98, -72], [-126, -80], [-112, -106], [-64, -90], [-60, -108], [-84, -108], [-132, -72], [-100, -112], [-146, -66], [-88, -66], [-128, -96]], 0.8, 1.15),
  plant: [[700, (u, v, h, rise, w) => (near(u, v, -104, -86) < 40 && riPool(u, v) > 1 ? sow(w, 0.3, [[0.6, 'tree_tuft'], [0.4, 'tree_shrub']], 0.8) : riP(u, v) < 148 && riWalls(riP(u, v)) < 3.2 ? sow(w, 0.04, [[1, 'tree_tuft']], 0.7) : null)]],
  fly: [
    { name: 'round the outer ring', kind: 'round', room: 8, sea: true, way: orbit(8, 74, 146, -150, 120, [46, 38, 36, 36, 38, 52]) },
    { name: 'through the gaps to the middle', kind: 'through', room: 8, sea: true, way: [[-62, -232, 66], [-52, -184, 40], [-41, -138, 25], [-29, -85, 22], [-21, -54, 21], [-14, -20, 21], [-4, 24, 28], [8, 74, 32], [26, 130, 38], [56, 200, 50], [94, 270, 66]] },
  ],
};

export default [LAGOS,DAKAR,DJENNE,GANVIE,DOGON,ELMINA,COCOA,CONGO,ENNEDI,RICHAT];
