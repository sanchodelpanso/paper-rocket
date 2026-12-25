// Twelve places along the Nile and in the desert beside it: Cairo, Alexandria, the farms on the Nile, the oasis of Siwa, the White Desert, the Pyramids, Abu Simbel, Karnak, Meroe, the Suez Canal, the Red Sea, the lakes of the Sahara.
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

const NILE = -0.4, LIMES = [0.93, 0.87, 0.74], OCHRE = [0.88, 0.74, 0.50];
// A straight stretch with its own metres: s along (towards `t` degrees, 90: ahead), x to the right of it. on(s, x) → [u, v]; of(u, v) → [s, x].
const axis = (u0, v0, t) => { const c = Math.cos(t * RAD), s = Math.sin(t * RAD); return { on: (a, x) => [u0 + a * c + x * s, v0 + a * s - x * c], of: (u, v) => [(u - u0) * c + (v - v0) * s, (u - u0) * s - (v - v0) * c], turn: t - 90 }; };
const flat = (u, v, h, s, k = 0.5) => h + k * noise(u / 42, v / 42, s), turned = P => [...P].reverse(), river = P => way(P.map(([u, v, w]) => [u, v, w / 2]));
// Fields: a patchwork of strips `w` metres wide and `d` deep, turned by t. Returns [which, metres to the edge].
const plots = (u, v, t, w, d, seed = 1) => { const c = Math.cos(t * RAD), s = Math.sin(t * RAD), x = u * c + v * s, y = v * c - u * s, j = Math.floor(y / d), o = 0.37 * w * j, i = Math.floor((x + o) / w), fx = (x + o) / w - i, fy = y / d - j; return [abs(Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453) % 1, min(min(fx, 1 - fx) * w, min(fy, 1 - fy) * d), x, y]; };
const crops = (o, q, list) => { if (q[1] < 0.9) { o.col = [0.62, 0.56, 0.34]; return; } let w = q[0]; for (const [p, k] of list) { if (w < p) { if (typeof k === 'string') paint(o, k, 0.9); else o.col = k; return; } w -= p; } };
// ==================== Cairo: the Nile with its long garden island, the lotus tower, two bridges, the sand-coloured old town with its minarets and round gate towers, the citadel on its rock ====================
const CA = axis(-34, -44, 73.7), CA_N = [[22, 236, 35, NILE], [20, 200, 38, NILE], [20, 170, 46, NILE], [CA.on(158, 0)[0], CA.on(158, 0)[1], 60, NILE]];
const CA_L = [CA.on(166, -4), CA.on(140, -30), CA.on(114, -41), CA.on(70, -43), CA.on(20, -43), CA.on(-30, -40), CA.on(-62, -24), CA.on(-84, -2)].map((q, i) => [...q, [44, 34, 36, 38, 39, 40, 46, 56][i], NILE]);
const CA_R = [CA.on(166, 4), CA.on(140, 30), CA.on(114, 41), CA.on(70, 42), CA.on(20, 42), CA.on(-30, 39), CA.on(-62, 22), CA.on(-84, 2)].map((q, i) => [...q, [44, 34, 36, 37, 37, 38, 44, 56][i], NILE]);
const CA_S = [[...CA.on(-76, 0), 74, NILE], [-60, -138, 60, NILE], [-44, -164, 46, NILE], [-6, -188, 38, NILE], [50, -194, 36, NILE], [104, -176, 35, NILE], [136, -150, 35, NILE]];
const caWet = lazy(() => { const F = [CA_N, CA_L, CA_R, CA_S].map(river); return (u, v) => min(...F.map(f => f(u, v))); });
const CA_HILL = [188, 78], caRock = (u, v) => near(u / 1.12, v, CA_HILL[0] / 1.12, CA_HILL[1]) + 6 * noise(u / 24, v / 24, 1201), CA_B1 = CA.on(0, 0), CA_B2 = CA.on(94, 0), CA_TOWER = CA.on(40, 0);
const caSt = (u, v) => CA.of(u, v), caIsle = (u, v) => { const [s, x] = caSt(u, v); return s > -80 && s < 160 && abs(x) < 42 ? caWet(u, v) : -1; };
// The old town: quarters of six blocks between the streets, narrow lanes between the blocks; everything lies along the river (s along it, x away from it).
const CA_RIM = [[0, 0, 180], [-110, 50, 125], [120, 60, 145], [0, 90, 145], [50, -110, 108], [-40, -110, 80]], caIn = (u, v) => max(...CA_RIM.map(([a, b, q]) => q - near(u, v, a, b))), CA_MOSQUE = [47, 151], CA_GATE = [16, 151], CA_PLAZA = [-17.5, 151], CA_Z = 0.74;
const CA_STREETS = [
  { p: [CA.on(-100, 74), CA.on(-40, 75), CA.on(0, 73), CA.on(48, 73), CA.on(94, 73), CA.on(150, 74), CA.on(196, 60)], cls: 'major' },
  ...grid(...CA.on(0, 170.5), CA.turn, 91, 94, 330, 400, (u, v) => { const [s, x] = caSt(u, v); return x > 82 && caIn(u, v) > 8 && caWet(u, v) > 13 && caRock(u, v) > 63 && !(x < 134 && (abs(s) < 13 || abs(s - 94) < 13)); }, { seed: 1203, least: 24, cls: ['minor', 'minor'], wob: 0 }),
];
const CA_BLOCKS = [-188, -94, 0, 94, 188].flatMap(q => [17.4, 37.2, 57, 76.8].flatMap(d => [94.6, 122.8, 151, 189.8, 218, 246.2].map(x => [q + d, x]))), CA_SLIM = [[-57, 94.6], [57, 94.6], [37.2, 122.8], [-37, 218], [111.4, 122.8], [131.2, 94.6], [170.8, 122.8], [17.4, 189.8], [-76.6, 151]];
const CA_WEST = [...grid(-160, 40, -16.3, 24, 30, 220, 260, (u, v) => { const [s, x] = caSt(u, v); return x < -78 && x > -128 && s > -80 && s < 175 && !(abs(s) < 12 || abs(s - 94) < 12); }, { seed: 1207, least: 24, cls: ['minor', 'minor'], wob: 2 })];
const CA_H = [['cai_house_a', 9.6, 9], ['cai_house_b', 12, 12], ['cai_house_c', 11, 10], ['cai_house_d', 9, 8], ['cai_house_e', 11.8, 9.6], ['cai_house_a', 9.6, 9]], CA_T = ['#ffffff', '#fff6e6', '#ffefd4', '#fff9ee', '#ffffff', '#fdebcc'];
const CA_BR = c => { const o = n => at([...c, CA.turn], n), h = NILE, W = { h, sink: 0, room: 0 }; return [['cai_viaduct', ...o(0), CA.turn, W], ['cai_bridge', ...o(-42), CA.turn, W], ['cai_bridge', ...o(42), CA.turn, W], ['cai_ramp', ...o(100), CA.turn, W], ['cai_ramp', ...o(-100), CA.turn + 180, W]]; };
const CA_OFF = [[CA.on(0, 126), CA.on(0, 150)], [CA.on(94, 126), CA.on(92, 148)], [CA.on(0, -126), CA.on(-2, -150), CA.on(-8, -215)], [CA.on(94, -126), CA.on(94, -150), CA.on(90, -215)]];
const CAIRO = {
  id: 'cairo', pic: 'af-cairo', name: 'Cairo', at: [29.918, 31.202], bearing: 205, rim: CA_RIM, fade: 34, wob: 6, drain: true, instead: 330, clear: [[0, 0, 280], [0, 220, 260]],
  land(u, v, h) { const w = caWet(u, v), [s, x] = caSt(u, v); let g = caIsle(u, v) > 0 ? 3.6 : flat(u, v, 5.2, 1200, 0.3); g += 2.5 * smooth(120, 180, x) * smooth(120, 200, v); if (x < -150) g += smooth(-150, -200, x) * (3 + 4 * noise(u / 40, v / 40, 1202)); return mix(1.6, g, smooth(1, 9, w)); },
  top(u, v, h) { const d = caRock(u, v); return d < 62 ? max(h, 5.2 + cliff(52 - d, 21, { foot: 12, scree: 0.34, step: 0.7 })) : h; },
  look(u, v, o) {
    bare(o); o.biome = 'desert'; const w = caWet(u, v), [s, x] = caSt(u, v), d = caRock(u, v); if (d < 66) { paint(o, 'sandstone', d < 58 ? 0.45 : 0.15); o.col = [0.96, 0.74, 0.47]; return; }
    if (caIsle(u, v) > 0) { if (near(u, v, ...CA_TOWER) < 19) o.col = [0.86, 0.79, 0.64]; else { paint(o, 'lawn', 0.75); o.col = GRASS; } return; } if (w < 9) { paint(o, 'lawn', 0.6); o.col = GRASS; return; }
    if (x > 60) { o.col = [0.90, 0.74, 0.50]; return; } if (x > -132) { o.col = [0.82, 0.74, 0.56]; return; }
    if (x > -182 && s > -120) { crops(o, plots(u, v, -16, 26, 9, 3), [[0.34, 'greens'], [0.2, 'wheat'], [0.2, 'cane'], [0.12, 'ploughed'], [1, [0.55, 0.70, 0.30]]]); return; } o.col = [0.92, 0.78, 0.52];
  },
  rivers: [{ n: 'the Nile', p: CA_N }, { n: 'the Nile', p: CA_L }, { n: 'the Nile', p: CA_R }, { n: 'the Nile', p: CA_S }, { n: 'an arm of the Nile', p: [[68, -190, 11, NILE], [74, -206, 9, NILE], [78, -224, 8, NILE]] }], water: 'calm', kind: 0.55,
  city: { at: [150, -70], size: 2, style: 'dm', square: [150, -70], door: false, roads: () => false, streets: CA_STREETS, exact: true, houses: false },
  paths: [...CA_OFF.map(p => ({ p, w: 8, kind: 'road' })), { p: [CA.on(0, 186), CA.on(0, 215), CA.on(-3, 262)], w: 7, kind: 'road' }, { p: [CA.on(-70, -76), CA.on(-20, -74), CA.on(48, -73), CA.on(120, -74), CA.on(166, -76), CA.on(182, -96), CA.on(172, -128), CA.on(130, -148), CA.on(94, -160)], w: 7, kind: 'road', lay: true }],
  paving: [{ ring: oval(...CA_TOWER, 16, 16, 24), color: '#e6d7b4' }, { line: [CA.on(-44, 0), CA.on(-20, 3), CA.on(-13, 6)], from: -1.4, to: 1.4, color: '#e8d9b8' }, { line: [CA.on(56, 0), CA.on(80, -2), CA.on(84, 6)], from: -1.4, to: 1.4, color: '#e8d9b8' }, { line: [CA.on(106, 2), CA.on(130, 0)], from: -1.4, to: 1.4, color: '#e8d9b8' }, { ring: oval(...CA.on(-40, 0), 6, 6, 18), color: '#e8d9b8' }, { ring: quadRing([...CA.on(...CA_PLAZA), 28, 21, CA.turn]), color: '#ecd09a', lift: 0.32 }, { ring: quadRing([...CA.on(...CA_PLAZA), 21, 14, CA.turn]), color: '#f5e0b4', lift: 0.36 }, { ring: quadRing([...CA.on(26, 151), 27, 14, CA.turn]), color: '#ecd09a', lift: 0.32 }],
  things: [
    ['cai_lotus', ...CA_TOWER, 0, { sink: 0 }], ...CA_BR(CA_B1), ...CA_BR(CA_B2), ['cai_mosque', ...CA.on(...CA_MOSQUE), CA.turn, { sink: 0.2, size: 1.05 }], ['cai_gate', ...CA.on(...CA_GATE), CA.turn, { sink: 0.2, size: 0.9 }], ['cai_silver', CA_HILL[0] + 6, CA_HILL[1] + 2, 20, { sink: 0.4 }],
    ...along(oval(...CA_HILL, 50, 41, 40), 15.4).map(([u, v, t], i) => [i % 4 ? 'cai_wall' : 'cai_bastion', u, v, t + 180, { h: 24.5, sink: 0, room: 0 }]),
    ['fountain', ...CA.on(-40, 0), 0, { size: 0.8 }], ['fountain', ...CA.on(...CA_PLAZA), 0, { size: 0.9 }], ...[[-7, 4], [-7, -5], [7, 5], [7, -4]].map(([x, y], i) => ['market_stall', ...CA.on(CA_PLAZA[0] + y, CA_PLAZA[1] + x), i * 60, { sink: 0.05, room: 0 }]),
    ...[['a', -26, -88, 1], ['b', 22, -89, 0.95], ['b', 60, -90, 0.8], ['a', 128, -90, 0.85], ['c', 74, -104, 1], ['c', 150, -92, 0.9], ['c', 112, -106, 1]].map(([k, s, x, z], i) => ['cai_tower_' + k, ...CA.on(s, x), 66 + [0, 6, -5][i % 3], { size: z }]),
    ...boats('nil_felucca', [...CA.on(-66, -14), 60], [...CA.on(-56, 10), 200], [...CA.on(-18, -52), 110], [...CA.on(64, -51), 80], [...CA.on(150, 6), 40], [-26, -128, 20], [28, 196, 100]), ...boats('nil_ferry', [...CA.on(44, -29), 74], [...CA.on(-26, 53), 74], [...CA.on(70, -28), 74, 0.9], [...CA.on(-40, -54), 74]), ['nil_cruiser', ...CA.on(-60, 52), 70, { h: 'water', sink: 0, room: 0, size: 0.8 }],
  ],
  build({ set, r, up }) {
    const on = (s, x) => { const [u, v] = CA.on(s, x); return x > 80 && caIn(u, v) > 12 && caRock(u, v) > 61 && caWet(u, v) > 11 && max(abs(s - 36) - 30.6, abs(x - 151) - 14) > 0 && max(abs(s - CA_PLAZA[0]) - 10, abs(x - CA_PLAZA[1]) - 14) > 0; };
    const free = (s, x, a, b) => [-1, 0, 1].every(i => [-1, 0, 1].every(j => on(s + i * b, x + j * a)));
    CA_BLOCKS.forEach(([s, x], i) => {
      const slim = CA_SLIM.findIndex(q => q[0] === s && q[1] === x), turn = CA.turn + (r() < 0.5 ? 180 : 0);
      if (slim < 0 && free(s, x, 18 * CA_Z, 12.5 * CA_Z)) { set('cai_block_' + 'abdadbacbdab'[i % 12], ...CA.on(s, x), turn, { sink: 0, room: 0, size: CA_Z, tint: CA_T[Math.floor(r() * 6)] }); return; }
      for (const a of [-8.9, 0, 8.9]) for (const b of [-4.7, 4.7]) if (free(s + b, x + a, 4, 4)) { if (slim >= 0 && a === 0 && b < 0) set(slim % 3 === 1 ? 'cai_minaret_b' : 'cai_minaret_a', ...CA.on(s + b, x + a - 2), CA.turn, { sink: 0.2, room: 0, size: 0.95 }); else set(['cai_house_a', 'cai_house_d', 'cai_house_c', 'cai_house_b'][Math.floor(r() * 3.4)], ...CA.on(s + b, x + a), CA.turn + (b > 0 ? 180 : 0), { sink: 0.3, room: 0, size: CA_Z * 1.03, tint: CA_T[Math.floor(r() * 6)] }); }
    });
    const T = [[-26, -88], [22, -89], [60, -90], [128, -90], [74, -104], [150, -92], [112, -106]].map(([s, x]) => [...CA.on(s, x), 21, 21, CA.turn]);
    fill(set, r, up, CA_WEST, CA_H, { keep: (u, v) => { const [s, x] = caSt(u, v); return x < -78 && x > -130 && !(abs(s) < 9 || abs(s - 94) < 9); }, voids: T, tints: CA_T, sizes: [0.9, 1.04], half: 2.8, trees: ['tree_date'] });
  },
  trees: [...[[-9, 7], [-9, -7], [9, 7], [9, -7]].map(([x, y], i) => ['tree_date', ...CA.on(CA_PLAZA[0] + y, CA_PLAZA[1] + x), 0.9, i * 70]), ...rowOf(['tree_date', 'tree_orange', 'tree_date'], [CA.on(-88, 166), CA.on(-30, 166)], 15, 0.7, 0.95), ...rowOf(['tree_date', 'tree_orange'], [CA.on(100, 166), CA.on(180, 166)], 19, 0.7, 0.95), ...rowOf(['tree_orange', 'tree_date'], [CA.on(-89, 84), CA.on(-89, 150)], 17, 0.7, 0.95), ...rowOf(['tree_date'], [CA.on(-90, 79.5), CA.on(-14, 79.5)], 13, 0.75, 1), ...rowOf(['tree_date'], beside(CA_L.slice(2, 7), 25), 8, 0.8, 1.05), ...rowOf(['tree_date'], beside(CA_L.slice(2, 7), -23), 8, 0.7, 1), ...rowOf(['tree_date'], beside(CA_R.slice(2, 7), 22), 8, 0.7, 1), ...rowOf(['tree_date'], beside(CA_R.slice(2, 7), -25), 8, 0.8, 1.05)],
  plant: [[3200, (u, v, h, rise, w) => { const q = caIsle(u, v), [s, x] = caSt(u, v); if (q > 3) return near(u, v, ...CA_TOWER) < 20 || abs(s) < 9 || abs(s - 94) < 9 ? null : sow(w, 0.5, [[0.42, 'tree_date'], [0.33, 'tree_orange'], [0.25, 'tree_shrub']], 0.85); if (x < -132 && s > -120) return sow(w, 0.05, [[0.7, 'tree_date'], [0.3, 'tree_shrub']]); if (caRock(u, v) < 76 && caRock(u, v) > 58) return sow(w, 0.12, [[1, 'tree_shrub']]); return null; }]],
  fly: [
    { name: 'under the two Nile bridges', kind: 'under', room: 8, way: [[...CA.on(-190, 44), 46], [...CA.on(-130, 43), 26], [...CA.on(-80, 42), 12], [...CA.on(-40, 42), 8.3], [...CA.on(0, 42), 8.2], [...CA.on(47, 42), 8.3], [...CA.on(94, 42), 8.2], [...CA.on(130, 40), 11], [...CA.on(170, 32), 24], [...CA.on(220, 24), 44]] },
    { name: 'round the lotus tower', kind: 'round', room: 14, way: orbit(...CA_TOWER, 72, -110, 170, [58, 56, 56, 60]) },
  ],
};

// ==================== Alexandria: the sea fort on its rocks, the round bay with its stone road and fishing boats, the library like a silver sun disc, the palace and its arched bridge, the column on its hill, the pale lake behind ====================
const AL_BAY = [[-36, -62], [-58, -50], [-73, -32], [-79, -10], [-70, 10], [-50, 24], [-22, 31], [6, 31], [30, 22], [44, 4], [49, -16], [46, -36], [30, -52], [12, -62], [-12, -84]], AL_BAYF = outline(AL_BAY);
const AL_COAST = [[-460, -6], [-300, -4], [-210, -6], [-160, -16], [-128, -34], [-110, -52], [-104, -78], [-92, -98], [-70, -100], [-52, -90], [-34, -84], [-24, -74], [-30, -60], [-60, -30], [-40, 0], [0, 10], [34, 0], [36, -30], [14, -50], [4, -66], [12, -78], [34, -72], [60, -68], [84, -70], [104, -64], [114, -46], [134, -32], [168, -26], [214, -24], [300, -20], [460, -20], [460, 460], [-460, 460]], AL_OUT = outline(AL_COAST);
const alS = (u, v) => min(-AL_OUT(u, v), AL_BAYF(u, v)), AL_FAR = [176, -122], alFar = (u, v) => near(u / 1.2, v, AL_FAR[0] / 1.2, AL_FAR[1]) - 25 + 4 * noise(u / 14, v / 14, 1221), AL_FORT = [-80, -72, -14], AL_BR = [136, -92, -40], AL_PAL = [182, 18, 0], AL_LIB = [80, -20, 0], AL_COL = [38, 92];
const AL_ROAD = curve([[-152, 14], [-140, 9], [-128, 3], [-112, -6], [-96, -26], [-88, -20], [-86, 0], [-76, 20], [-54, 36], [-22, 43], [8, 43], [36, 33], [55, 12], [56, -14], [54, -36], [66, -52], [82, -55]], 6).map(q => q.slice(0, 2)), AL_NILE = [[-187, 86, 55, -1.0], [-188, 44, 56, -1.2], [-190, 0, 60, -1.5], [-192, -34, 64, -1.55]], alNile = river(AL_NILE), alRoad = lineAt(AL_ROAD.map(q => [...q, 0]));
const AL_UP = [[82, -55, 1.6], [90, -53, 2.6], [98, -57, 6.6], [103, -63, 8.0], [106, -67, 8.0]], alUp = shelf(AL_UP);
const AL_STREETS = [{ p: [[-152, 14], [-128, 3], [-112, -6]], cls: 'major' }, { p: curve([[-112, -6], [-100, 18], [-84, 42], [-56, 58], [-22, 66], [12, 66], [48, 56], [74, 36], [90, 14], [118, 6]], 5).map(q => q.slice(0, 2)), cls: 'minor' }, { p: curve([[-150, 42], [-132, 44], [-112, 50], [-76, 76], [-30, 90], [2, 88]], 5).map(q => q.slice(0, 2)), cls: 'minor' }, { p: [[66, 74], [92, 58], [120, 40], [146, 40]], cls: 'minor' }, { p: [[-150, 12], [-150, 42], [-152, 74]], cls: 'minor' }, { p: [[-100, 18], [-112, 50], [-122, 82]], cls: 'minor' }, { p: [[-56, 58], [-76, 76], [-86, 104]], cls: 'minor' }, { p: [[48, 56], [66, 74], [78, 96]], cls: 'minor' }, { p: [[90, 14], [92, 58]], cls: 'minor' }];
const AL_LAKE = oval(20, 152, 104, 27, 26, -4), alLake = outline(AL_LAKE), AL_H = [['alx_house_a', 13, 11], ['alx_house_b', 9, 10], ['alx_house_c', 11.5, 10], ['alx_house_d', 8.5, 8.5], ['alx_house_c', 11.5, 10], ['alx_house_b', 9, 10]], AL_T = ['#fff6e0', '#ffe9b8', '#f6dcae', '#ffd9c4', '#fff', '#f3e2c4', '#ffe0a0'];
const alPark = (u, v) => smooth(126, 138, u) * smooth(-24, -14, v) * smooth(76, 62, v);
const ALEXANDRIA = {
  id: 'alexandria', pic: 'af-alexandria', name: 'Alexandria', at: [31.33, 29.42], bearing: 165, rim: [[0, 0, 180], [-80, 40, 112], [100, 40, 140], [0, 80, 130], [128, -84, 84]], fade: 34, wob: 6, drain: true, instead: 330, clear: [[0, 0, 280], [0, 200, 240]],
  top(u, v) {
    if (alFar(u, v) < 26) { const d = -alFar(u, v); return d < -2 ? max(SEA - 7.5, SEA - 0.5 + d * 0.42) : mix(SEA + 0.2, 8.0, smooth(-2, 9, d)); }
    const s = alS(u, v), b = AL_BAYF(u, v), out = -AL_OUT(u, v), hill = lump(u, v, ...AL_COL, 34, 28, 11, 1.2); let h;
    if (b < 0 && b < -out) h = b > -1.5 ? SEA - 1.2 : SEA - 1.6 - min(2.6, -b * 0.16); else if (s < 0) h = u > -104 && u < 104 ? rocky(s, 2.4, 5, 7.5) : clear(-s, 20, 7);
    else if (b < 14 && b < out + 40) h = quay(b, 2.0); else if (u > -106 && u < 104 && v < 0) h = rocky(out, 2.2, 7); else h = beach(out, 2.6, 13, 12);
    { const w = alNile(u, v); if (w < 12) h = w < 0 ? -1.9 - min(2, -w * 0.2) : mix(-0.6, h, smooth(0, 12, w)); } if (s > 0) { h += hill + 3.2 * smooth(188, 240, v) + dunes(u, v, 1224, 60, 13, 40) * smooth(196, 236, v); h = alUp(u, v, h, 5, 7); } return h;
  },
  look(u, v, o) {
    bare(o); o.biome = 'meadow'; if (alFar(u, v) < 6) { crag(o); return; } const s = alS(u, v), b = AL_BAYF(u, v), out = -AL_OUT(u, v); if (s < 0) return calm(o);
    if (near(u, v, ...AL_FORT.slice(0, 2)) < 36 || (out < 9 && u > -106 && u < 104)) { crag(o); return; } if (b < 6) { stone(o); return; } if (out < 16) { o.col = [0.97, 0.86, 0.62]; return; }
    if (near(u, v, AL_LIB[0], AL_LIB[1]) < 32) { o.col = [0.85, 0.80, 0.68]; return; } if (near(u, v, ...AL_COL) < 27) { o.col = [0.90, 0.76, 0.50]; return; }
    if (alPark(u, v) > 0.4) { paint(o, 'lawn', 0.8); o.col = GRASS; return; } if (alLake(u, v) < 6) { o.col = [0.58, 0.68, 0.38]; return; }
    if (v > 118 && v < 206) { crops(o, plots(u, v, 24, 40, 13, 5), [[0.35, 'greens'], [0.2, 'wheat'], [0.25, [0.55, 0.72, 0.32]], [1, [0.66, 0.75, 0.38]]]); return; } if (v >= 206) { o.col = [0.92, 0.77, 0.50]; return; } o.col = [0.84, 0.76, 0.60];
  },
  rivers: [{ n: 'the Nile', p: AL_NILE }], lakes: [{ n: 'Lake Mariout', ring: AL_LAKE, level: 1.0 }], water: 'pale',
  city: { at: [20, 10], size: 1, style: 'dm', square: [-20, 78], door: false, roads: () => false, streets: AL_STREETS, exact: true, houses: false },
  paths: [{ p: AL_ROAD, w: 8.5, kind: 'road', lay: true }, { p: AL_UP.map(q => q.slice(0, 2)), w: 8, kind: 'road', lay: true }, { p: [[118, 6], [140, -4], [168, -10], [240, -8]], w: 7, kind: 'road', lay: true }, { p: [[35, 32], [41, 44], [47, 57]], w: 6, kind: 'road', lay: true }],
  paving: [{ line: [...curve(AL_BAY.slice(0, 14), 6).map(q => q.slice(0, 2))].reverse(), wall: [-4, 0.7], at: -0.5, wide: 1.6, color: '#d8c8a4', cap: '#eadfc4' }, { line: AL_ROAD.slice(36, 84), from: -9, to: -4.6, color: '#e6dabd', lift: 0.3 }, { ring: quadRing([182, 0, 40, 18, 0]), color: '#e8dcbc' }, { ring: oval(...AL_COL, 7, 7, 18), color: '#e2cb9a' }],
  things: [
    ['alx_fort', ...AL_FORT, { h: 1.2, sink: 0, room: 0 }], ['alx_library', ...AL_LIB, { sink: 0.1 }], ['alx_mosque', -20, 58, 0, { sink: 0.2 }], ['alx_column', ...AL_COL, 0, { sink: 0.4 }], ['alx_palace', ...AL_PAL, { sink: 0.2 }], ['alx_bridge', ...AL_BR, { h: SEA, sink: 0, room: 0 }], ['alx_house_e', 63, 22, -62, { sink: 0.2, room: 0 }],
    ['light_stripes', -30, -78, 0, { size: 0.36, sink: 0.2, room: 0 }], ['light_stripes', 10, -70, 0, { size: 0.32, sink: 0.2, room: 0 }], ['tram', -88, 4, 80, { sink: 0, room: 0 }], ['tram', -80, 17, 52, { sink: 0, room: 0 }],
    ...boats(['boat_fish_a', 'boat_fish_b', 'boat_fish_c'], ...along(curve([[-58, -34], [-64, -14], [-56, 6], [-36, 17], [-10, 21]], 6), 9.5).map(([u, v, t], i) => [u, v, t + 90 + (i % 3) * 8, 0.8]), ...along(curve([[14, 18], [30, 6], [36, -12], [34, -30], [22, -42]], 6), 10).map(([u, v, t], i) => [u, v, t + 90 + (i % 3) * 8, 0.8]), [-44, -22, 30], [-38, -40, 70, 0.9], [-26, -52, 50], [4, -4, 20, 0.8], [-20, 2, 140, 0.8], [18, -26, 160, 0.9], [-30, -14, 200, 0.8]), ...boats('yacht', [-8, -20, 40, 0.8], [90, -120, 160]),
    ...spot(['lava_rock'], [[-116, -76, 0.8], [-106, -98, 1.1], [-60, -106, 0.9], [-46, -96, 0.7], [22, -80, 0.8], [44, -76, 0.9], [70, -74, 0.8]]).map(([k, u, v, z, t]) => [k, u, v, t, { size: z, h: SEA - 0.8, sink: 0, tint: '#e8d4b0', room: 0 }]),
  ],
  build({ set, r, up }) {
    const V = [[-20, 58, 27, 22, 0], [...AL_COL, 34, 28], [AL_LIB[0], AL_LIB[1], 54, 52], [63, 22, 14, 14, -62], [182, 14, 60, 50], [41.5, 45, 8, 28, -24.6]];
    const B = fill(set, r, up, [{ p: AL_ROAD.filter((_, i) => i % 3 === 0 && i > 5 && i < 79), cls: 'major' }], AL_H, { keep: (u, v) => alS(u, v) > 13 && alNile(u, v) > 10 && AL_BAYF(u, v) > 13, voids: V, tints: AL_T, sizes: [0.95, 1.05], half: 5.6, sides: [1], gap: [0.1, 0.4] });
    fill(set, r, up, AL_STREETS, AL_H, { keep: (u, v) => alS(u, v) > 14 && alNile(u, v) > 10 && alRoad(u, v) > 6 && alLake(u, v) > 8 && u < 126 && v < 118, voids: V, tints: AL_T, sizes: [0.85, 1], half: 2.8, trees: ['tree_date', 'tree_orange'], B });
  },
  trees: [...rowOf(['tree_palm'], beside(AL_ROAD.slice(30), -5.4), 9, 0.6, 0.8), ...rowOf(['tree_palm'], oval(...AL_LIB.slice(0, 2), 27, 25, 26), 9, 0.6, 0.8), ...rowOf(['tree_date'], [[136, -8], [160, -12], [204, -12], [226, -8]], 7, 0.8, 1), ...rowOf(['tree_date'], [[160, 40], [160, 4]], 8, 0.8, 1), ...rowOf(['tree_date'], [[204, 4], [206, 44]], 8, 0.8, 1)],
  plant: [[2600, (u, v, h, rise, w) => { if (alS(u, v) < 12 || alNile(u, v) < 4 || alRoad(u, v) < 7) return null; if (alPark(u, v) > 0.5) return quad(u, v, [182, 10, 42, 40]) < 0 ? null : sow(w, 0.42, [[0.6, 'tree_date'], [0.25, 'tree_orange'], [0.15, 'tree_shrub']]); if (v > 116 && alLake(u, v) > 3 && v < 206) return sow(w, 0.10, [[0.5, 'tree_date'], [0.3, 'tree_oak'], [0.2, 'tree_shrub']]); return v > 206 ? sow(w, 0.01, [[1, 'tree_scrub']]) : null; }]],
  fly: [
    { name: 'round the sea fort', kind: 'round', room: 14, way: orbit(-80, -74, 73, 200, -80, [34, 34, 36, 34]) },
    { name: 'through the arches of the palace bridge', kind: 'under', room: 8, way: [[20, -230, 40], [66, -176, 20], [102, -132, 9], [136, -92, 6.6], [160, -63, 9], [186, -44, 18], [222, -34, 34], [270, -36, 52]] },
  ],
};

// ==================== The farms on the Nile: the river with its long island, the arched barrage, fields of clover, cane, wheat and cotton between thin canals, the village with its white dovecotes, the pale cliff, the first dunes ====================
const NI = axis(-95, 0, 71), NI_N = [[92, 214, 34, NILE], [62, 200, 34, NILE], [22, 178, 36, NILE], [-22, 146, 42, NILE], [...NI.on(116, 4), 56, NILE]], NI_L = [NI.on(122, 2), NI.on(98, -22), NI.on(56, -34), NI.on(0, -32), NI.on(-34, -31), NI.on(-62, -16), NI.on(-82, 4)].map((q, i) => [...q, [44, 26, 27, 27, 29, 34, 54][i], NILE]), NI_R = [NI.on(122, 6), NI.on(98, 28), NI.on(56, 46), NI.on(0, 49), NI.on(-34, 45), NI.on(-62, 28), NI.on(-82, 8)].map((q, i) => [...q, [44, 38, 46, 56, 54, 54, 58][i], NILE]);
const NI_S = [[...NI.on(-78, 6), 78, NILE], [-116, -112, 66, NILE], [-106, -142, 50, NILE], [-78, -166, 40, NILE], [-50, -184, 35, NILE]], niWet = lazy(() => { const F = [NI_N, NI_L, NI_R, NI_S].map(river); return (u, v) => min(...F.map(f => f(u, v))); }), niIsle = (u, v) => { const [s, x] = NI.of(u, v); return s > -72 && s < 118 && x > -32 && x < 46 ? niWet(u, v) : -1; };
const NI_CLIFF = outline([[36, 178], [54, 138], [72, 96], [96, 62], [124, 42], [160, 36], [214, 44], [330, 40], [340, 330], [60, 330]]), niRock = (u, v) => -NI_CLIFF(u, v) + 7 * noise(u / 21, v / 21, 1231) + 3 * noise(u / 8, v / 8, 1232), niDune = (u, v) => smooth(92, 116, u + 14 * noise(v / 30, 3, 1233)) * smooth(44, 20, v);
const NI_ST = [[[24, -126], [34, -100], [46, -76], [52, -48], [52, -18], [46, 10], [36, 34]], [[12, -88], [28, -82], [46, -76], [70, -70], [92, -76]], [[22, -46], [52, -46], [84, -38]], [[26, -12], [52, -16], [82, -8]], [[70, -98], [70, -70], [72, -42], [74, -10], [66, 16]], [[30, 16], [46, 10], [66, 16]], [[32, -112], [52, -106], [70, -98]]], niSt = lazy(() => { const F = NI_ST.map(p => lineAt(p.map(q => [...q, 0]))); return (u, v) => min(...F.map(f => f(u, v))); });
const NI_H = [['nil_house_a', 9, 7.4], ['nil_house_f', 11, 8], ['nil_house_b', 7.4, 7.4], ['nil_house_c', 11, 8], ['nil_house_e', 9, 7.4], ['nil_house_d', 7.6, 7.2], ['nil_house_g', 7.6, 7.2], ['nil_house_a', 9, 7.4], ['nil_house_c', 11, 8]], NI_T = ['#ffffff', '#fff4e0', '#ffffff', '#ffedd2', '#fffaf0'], NI_DOVE = [['nil_dovecote_a', 19, -98, 1.05], ['nil_dovecote_b', 58, -90, 1.0], ['nil_dovecote_b', 86, -24, 1.05], ['nil_dovecote_a', 58, 24, 1.1], ['nil_dovecote_a', 92, -60, 0.9]];
const niField = (u, v) => { const w = niWet(u, v), [, x] = NI.of(u, v); return x > 60 && w > 8 && u < 20 + 10 * smooth(20, 60, v) + 14 * smooth(60, 130, v) - 6 * smooth(-90, -120, v) && niRock(u, v) < -10; }, NI_CAN = [[[-52, -122], [-26, -86], [2, -54], [16, -30], [20, 0], [20, 40], [28, 90], [34, 130]], [[-26, -86], [6, -106], [20, -118]], [[-38, -104], [-12, -122]], [[2, -54], [-10, -44]], [[20, 40], [0, 46]], [[28, 90], [2, 96]]];
const niCan = lazy(() => { const F = NI_CAN.map(p => lineAt(p.map(q => [...q, 0]))); return (u, v) => min(...F.map(f => f(u, v))); }), NI_DAM = [[NI.on(0, 86), NI.on(0, 98), NI.on(-2, 124)], [NI.on(0, -14), NI.on(0, 0), NI.on(0, 14)], [NI.on(0, -48), NI.on(0, -62), NI.on(2, -96), NI.on(4, -140)]], niDam = NI_DAM.map((p, i) => shelf(p.map((q, j) => [...q, i === 1 ? 6.8 : [6.9, 6.6, 4][j] ?? 4])));
const NILEFARMS = {
  id: 'nile', pic: 'af-farm-nile', name: 'the farms on the Nile', at: [26.986, 31.513], bearing: 300, rim: [[0, 0, 180], [-90, 50, 130], [110, 40, 150], [20, 110, 130], [-84, -92, 84]], fade: 34, wob: 6, drain: true, instead: 330, clear: [[0, 0, 280], [0, 200, 240]],
  land(u, v, h) { const w = niWet(u, v), [, x] = NI.of(u, v); let g = niIsle(u, v) > 0 ? 3 : flat(u, v, 3.6, 1230, 0.25); g += 1.6 * smooth(20, 40, u) * smooth(60, 30, v); if (x < -80) g += smooth(-88, -130, x) * (3 + dunes(u, v, 1236, 60, 12, 200)); return mix(1.2, g, smooth(1, 10, w)); },
  top(u, v, h) { const d = niRock(u, v), k = niDune(u, v); if (d > -18) h = max(h, 5 + cliff(d, 32 + 5 * noise(u / 50, v / 50, 1234), { foot: 18, scree: 0.30, step: 0.62 })); if (k > 0) h += k * (1.5 + 0.9 * dunes(u, v, 1235, 62, 20, 160) + 8 * smooth(130, 210, u)); if (niWet(u, v) > 0.5) for (const f of niDam) h = f(u, v, h, 5, 8); return h; },
  look(u, v, o) {
    bare(o); o.biome = 'meadow'; const w = niWet(u, v), d = niRock(u, v), k = niDune(u, v), [s, x] = NI.of(u, v); if (d > -16) { paint(o, 'limestone', d > -8 ? 0.28 : 0.2); o.col = [0.95, 0.76, 0.50]; o.biome = 'desert'; return; }
    if (k > 0.25) { paint(o, 'golddune', 1); o.col = DESERT; o.biome = 'desert'; return; } if (niDam.some(f => f(u, v, 0) > 1)) { o.col = [0.86, 0.75, 0.53]; return; }
    if (w < 7) { paint(o, 'lawn', 0.7); o.col = GRASS; return; } if (niIsle(u, v) > 0 || x < -52 && x > -92) { crops(o, plots(u, v, -19, 19, 13, 2), [[0.45, 'greens'], [0.15, 'wheat'], [0.15, 'ploughed'], [1, [0.55, 0.72, 0.30]]]); return; } if (x < 0) { paint(o, 'golddune', x < -104 ? 1 : 0.6); o.col = DESERT; o.biome = 'desert'; return; }
    if (niField(u, v)) { if (niCan(u, v) < 2.4) { o.col = [0.66, 0.60, 0.36]; return; } crops(o, plots(u, v, 55 - 40 * smooth(-40, 30, v), 21, 15, 9), [[0.2, 'greens'], [0.17, 'wheat'], [0.17, 'cane'], [0.12, 'cotton'], [0.12, 'ploughed'], [0.1, 'corn'], [1, [0.50, 0.70, 0.27]]]); return; }
    o.col = u > 14 ? [0.87, 0.74, 0.51] : [0.55, 0.69, 0.32];
  },
  rivers: [NI_S, NI_L, NI_R, NI_N].map(P => ({ n: 'the Nile', p: turned(P) })), water: 'calm', kind: 0,
  paths: [{ p: NI_DAM[0], w: 7, kind: 'dirt', lay: true }, { p: NI_DAM[1], w: 7, kind: 'dirt', lay: true }, { p: NI_DAM[2], w: 7, kind: 'dirt', lay: true }, ...NI_ST.map((p, i) => ({ p, w: i ? 4.4 : 5.4, kind: 'dirt', lay: true })), { p: [NI.on(-2, 124), [28, -30], [52, -30]], w: 5, kind: 'dirt', lay: true }, { p: [[-40, -118], [-16, -78], [10, -44], [24, -46]], w: 4, kind: 'dirt', lay: true }, { p: [[24, -126], [22, -170], [30, -240]], w: 5.4, kind: 'dirt' }],
  paving: NI_CAN.map((line, i) => ({ line, from: i ? -0.8 : -1.3, to: i ? 0.8 : 1.3, color: '#5aa9c9', lift: 0.34 })),
  things: [
    ['nil_gate', ...NI.on(0, 34), NI.turn, { h: NILE, sink: 0, room: 0 }], ['nil_barrage', ...NI.on(0, 70), NI.turn, { h: NILE, sink: 0, room: 0 }], ['nil_barrage', ...NI.on(0, -32), NI.turn, { h: NILE, sink: 0, room: 0 }], ...NI_DOVE.map(([k, u, v, z]) => [k, u, v, 0, { size: z, sink: 0.2 }]),
    ['nil_sakia', 0, -62, 20, { sink: 0.1, room: 0 }], ['nil_solar', -28, -100, 0, { sink: 0, room: 0 }], ['nil_solar', -20, -103, 0, { sink: 0, room: 0 }], ...[[-52, -96], [-42, -80], [-30, -62]].map(([u, v]) => ['nil_shaduf', u, v, 36, { sink: 0.1, room: 0 }]),
    ...boats('nil_felucca', [...NI.on(-44, 16), 30], [...NI.on(-46, 55), 200], [...NI.on(48, 60), 70], [...NI.on(92, 14), 60], [...NI.on(-52, -34), 50, 0.9], [-24, 146, 40], [30, 184, 20]), ...boats('nil_ferry', [-96, -92, 40]),
  ],
  build({ set, r, up }) {
    const V = NI_DOVE.map(([, u, v]) => [u, v, 13, 13]); fill(set, r, up, NI_ST, NI_H, { keep: (u, v) => niWet(u, v) > 10 && niRock(u, v) < -12 && u > 13 && niCan(u, v) > 3.5 && v < 34, voids: V, tints: NI_T, sizes: [0.92, 1.12], half: 2.6, trees: ['tree_date'], gap: [0.2, 1.4], share: 0.94 });
    for (const [u, v] of [[-150, 24], [-142, 36], [-146, 8]]) set('nil_house_a', u, v, 40, { tint: '#ffedd2', room: 0 });
  },
  trees: [['tree_ombu', 3, -56, 1.15, 20], ['tree_ombu', 62, 44, 0.8, 80], ['tree_ombu', ...NI.on(42, 6), 0.9, 10], ['tree_ombu', -146, 46, 0.8, 0], ...rowOf(['tree_date'], [[-58, -108], [-40, -80], [-22, -54]], 6, 0.85, 1.15), ...[-1, 1].flatMap(g => rowOf(['tree_date'], beside(NI_R.slice(0, 6), g * 31), 7, 0.85, 1.15)), ...[-1, 1].flatMap(g => rowOf(['tree_date'], beside(NI_L.slice(0, 6), g * 18.5), 7, 0.85, 1.15)), ...[-1, 1].flatMap(g => rowOf(['tree_date'], beside(NI_N.slice(0, 4), g * 24), 8, 0.85, 1.1)),  ...rowOf(['tree_date'], [NI.on(-56, 0), NI.on(-20, -10), NI.on(-12, 6), NI.on(-48, 6)], 9, 0.75, 1), ...spot(['tree_date'], [[44, -112], [52, -114], [66, -110], [92, -92], [96, -84], [100, -92], [98, -44], [100, -36], [24, -72], [40, -58]])],
  plant: [[3000, (u, v, h, rise, w) => { const q = niIsle(u, v), g = niWet(u, v), [s, x] = NI.of(u, v); if (niRock(u, v) > -14 || niSt(u, v) < 4) return null; if (q > 2) return abs(s) < 9 ? null : sow(w, g < 10 ? 0.62 : 0.2, [[0.82, 'tree_date'], [0.18, 'tree_shrub']]); if (g < 2) return null; if (g < 9) return sow(w, 0.42, [[0.66, 'tree_date'], [0.24, 'tree_shrub'], [0.1, 'tree_reeds']]); if (niDune(u, v) > 0.3) return sow(w, 0.012, [[1, 'tree_scrub']]); if (x < -92) return sow(w, 0.02, [[0.5, 'tree_date'], [0.5, 'tree_scrub']]); return x < 0 ? sow(w, 0.10, [[1, 'tree_date']]) : null; }]],
  fly: [
    { name: 'under the lifted gate of the barrage, between the sails', kind: 'under', room: 8, way: [[...NI.on(-200, 30), 46], [...NI.on(-140, 34), 24], [...NI.on(-86, 35), 11], [...NI.on(-44, 34.5), 8.2], [...NI.on(0, 34), 8], [...NI.on(40, 34), 10], [...NI.on(84, 30), 22], [...NI.on(130, 24), 40]] },
    { name: 'round the village of dovecotes', kind: 'round', room: 10, way: orbit(40, -40, 80, 220, -10, [36, 40, 52, 40]) },
  ],
};

// ==================== Siwa: the melted mud fortress on its hill, the town round it, salt lakes with white and rose rims, the causeway, palm and olive gardens, round springs, table mountains and dunes ====================
const SW_A = [[-44, -26], [-24, -18], [-6, -34], [10, -62], [6, -86], [-14, -108], [-46, -112], [-56, -92], [-52, -70], [-56, -48]], SW_B = [[-206, 6], [-168, 0], [-122, -20], [-84, -22], [-62, -12], [-40, 6], [-36, 26], [-26, 60], [-34, 96], [-52, 96], [-54, 62], [-72, 34], [-112, 24], [-156, 24], [-206, 34]], SW_C = [[-62, 116], [-24, 112], [16, 122], [30, 142], [0, 158], [-44, 152], [-72, 136]], SW_D = [[138, 112], [172, 96], [214, 98], [226, 116], [196, 134], [156, 134]], SW_E = [[78, -104], [90, -76], [118, -64], [152, -72], [166, -100], [150, -132], [108, -134], [84, -122]];
const SW_LAKES = [SW_A, SW_B, SW_C, SW_D, SW_E], SW_L = 6.2, swLake = lazy(() => { const F = SW_LAKES.map(outline); return (u, v) => min(...F.map(f => f(u, v))); }), SW_SPR = [[-84, -92], [164, 6]], swSpr = (u, v) => min(...SW_SPR.map(([a, b]) => near(u, v, a, b) - 9));
const SW_DAM = [[-120, -76, 8.6], [-96, -62, 8.4], [-76, -40, 8.0], [-58, -26, 8.0], [-36, -8, 8.0], [-16, 6, 8.4], [4, 14, 9]], swDam = shelf(SW_DAM), SW_FORT = [54, 38], SW_HILL = (u, v) => lump(u, v, SW_FORT[0], SW_FORT[1] + 4, 70, 58, 18.6, 0.98), SW_ST = [{ p: [[46, -190], [46, -112], [44, -78], [46, -40], [52, -6]], cls: 'minor' }];
const swTable = (u, v) => max(cliff(52 - near(u / 1.1, v, 24 / 1.1, 222) + 7 * noise(u / 18, v / 18, 1241), 38, { foot: 34, scree: 0.42, step: 0.7 }), 0), SW_TOMB = [-122, 128, -14];
const SW_RINGS = [[69, 212, 332], [85, 203, 340], [101, 212, 330]].map(([r, a, b]) => Array.from({ length: 15 }, (_, i) => { const t = (a + (b - a) * i / 14) * RAD; return [SW_FORT[0] + r * 1.05 * Math.cos(t), SW_FORT[1] + r * Math.sin(t)]; })), swRing = lazy(() => { const F = [...SW_RINGS, SW_ST[0].p].map(p => lineAt(p.map(q => [q[0], q[1], 0]))); return (u, v) => min(...F.map(f => f(u, v))); });
const SW_H = [['nil_house_a', 9, 7.4], ['nil_house_c', 11, 8], ['nil_house_d', 7.6, 7.2], ['nil_house_a', 9, 7.4]], SW_T = ['#ffffff', '#fbeed8', '#ffffff', '#f6e6c8', '#fff6e6'], SW_PLOTS = [[18, -98, 30, 20, 4], [72, -96, 26, 20, -4], [70, -66, 26, 18, -4], [18, -72, 26, 16, 4], [-104, -46, 26, 15, 32], [-128, -62, 26, 15, 32], [-110, -112, 26, 16, 20], [112, -30, 24, 16, 20], [140, 34, 24, 16, -20], [96, -48, 20, 12, 20]];
const swPlot = (u, v) => min(...SW_PLOTS.map(q => quad(u, v, q))), swGreen = (u, v) => smooth(-140, -118, u) * smooth(196, 176, u) * smooth(96, 70, v) * smooth(118, 92, near(u, v * 0.9, 20, -26));
const SIWA = {
  id: 'siwa', pic: 'af-farm-oasis', name: 'Siwa', at: [29.2, 25.5], bearing: 330, rim: [[0, 0, 190], [-90, 70, 170], [90, 70, 170], [0, 140, 150]], fade: 44, wob: 8, drain: true, instead: 340, clear: [[0, 0, 300], [0, 220, 260]],
  land(u, v, h) { const g = 8.6 + 0.6 * noise(u / 40, v / 40, 1240), far = max(smooth(120, 190, v), smooth(-150, -200, u) * smooth(40, 70, v), smooth(150, 210, u) * smooth(30, 80, v)); return g + SW_HILL(u, v) + far * (3 + dunes(u, v, 1243, 74, 20, 30)); },
  top(u, v, h) { h = max(h, 8.4 + swTable(u, v)); return swDam(u, v, h, 4, 5); },
  look(u, v, o) {
    bare(o); o.biome = 'desert'; const l = swLake(u, v), g = swGreen(u, v); if (swTable(u, v) > 2.5) { paint(o, 'limestone', 0.9); o.col = [0.88, 0.76, 0.55]; return; } if (swDam(u, v, 0) > 0 && swDam.d < 5) { o.col = [0.87, 0.75, 0.53]; return; }
    if (l < 13) { paint(o, 'crust', l < 6 ? 1 : 0.62); o.col = [0.93, 0.84, 0.70]; return; } if (swSpr(u, v) < 5) { o.col = [0.80, 0.68, 0.47]; return; } if (near(u, v, ...SW_FORT) < 58) { o.col = [0.84, 0.69, 0.46]; return; } if (swRing(u, v) < 9 && v > -56) { o.col = [0.85, 0.71, 0.48]; return; }
    if (swPlot(u, v) < 0) { o.col = [0.55, 0.62, 0.32]; if (swPlot(u, v) < -2) paint(o, 'greens', 0.55); return; } if (g > 0.3) { o.col = [mix(0.80, 0.56, g), mix(0.68, 0.62, g), mix(0.43, 0.33, g)]; return; } paint(o, 'golddune', 1); o.col = DESERT;
  },
  lakes: [...SW_LAKES.map(ring => ({ n: 'a salt lake of Siwa', ring, level: SW_L })), ...SW_SPR.map(([u, v]) => ({ n: "Cleopatra's Spring", ring: oval(u, v, 8.6, 8.6, 18), level: 7.4 }))], water: 'saltlake', kind: 0.45,
  paths: [{ p: SW_DAM.map(q => q.slice(0, 2)), w: 6.5, kind: 'dirt', lay: true }, { p: [[4, 14], [6, -6], [16, -26], [46, -40]], w: 5, kind: 'dirt', lay: true }, { p: [[-120, -76], [-150, -96], [-210, -112]], w: 6, kind: 'dirt' }, { p: SW_ST[0].p, w: 6, kind: 'dirt', lay: true }, ...SW_RINGS.map(p => ({ p, w: 4, kind: 'dirt', lay: true })), { p: [[125, -14], [150, -10], [190, -20]], w: 4, kind: 'dirt', lay: true }],
  things: [
    ['siw_fort', SW_FORT[0], SW_FORT[1], 6, { h: 26, sink: 0, room: 0, size: 1.3 }], ['siw_tombs', ...SW_TOMB, { sink: 0.5, room: 0 }], ...SW_SPR.map(([u, v]) => ['siw_spring', u, v, 20, { h: 7.4, sink: 0, room: 0, size: 1.12 }]), ['siw_dates', 34, -106, 0, { sink: 0, room: 0 }], ['siw_dates', 92, -58, 24, { sink: 0, room: 0, size: 0.8 }], ['nil_house_c', 30, -88, 0, { sink: 0.1, tint: '#fbeed8', room: 0 }],
    ...SW_PLOTS.flatMap(([u, v, w, d, t]) => [['siw_garden', ...at([u, v, t], 0, -d / 2), t, { size: w / 25, sink: 0.1, room: 0 }], ['siw_garden', ...at([u, v, t], 0, d / 2), t + 180, { size: w / 25, sink: 0.1, room: 0 }]]),
  ],
  build({ set, r, up }) { fill(set, r, up, [...SW_RINGS.map(p => ({ p })), { p: [[46, -40], [52, -6]] }], SW_H, { keep: (u, v) => near(u, v, ...SW_FORT) > 50 && swLake(u, v) > 13 && swPlot(u, v) > 2, tints: SW_T, sizes: [0.9, 1.08], half: 2.2, trees: ['tree_date'], gap: [0.1, 0.8], fall: 3.4, share: 0.95 }); },
  trees: [...SW_PLOTS.flatMap(q => along(quadRing(q).concat([quadRing(q)[0]]), 12).map(([u, v], i) => ['tree_date', u, v, 0.78 + 0.3 * step(i), i * 137 % 360])), ...SW_PLOTS.flatMap(([a, b, w, d, t], k) => [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => [k % 3 ? 'tree_olive' : 'tree_orange', ...at([a, b, t], i * w * 0.27, j * d * 0.27), 0.72, (i * 50 + j * 90 + 360) % 360]))), ...SW_SPR.flatMap(([u, v]) => rowOf(['tree_date'], oval(u, v, 14, 14, 16), 8, 0.85, 1.1)), ...rowOf(['tree_date'], [[-150, 38], [-126, 40], [-100, 46]], 7, 0.8, 1), ...rowOf(['tree_date'], [[40, -118], [40, -60]], 14, 0.8, 1), ...rowOf(['tree_date'], [[52, -118], [51, -50]], 14, 0.8, 1)],
  plant: [[3600, (u, v, h, rise, w) => { if (swLake(u, v) < 14 || swPlot(u, v) < 3 || swSpr(u, v) < 5 || swRing(u, v) < 8 && v > -50 || near(u, v, ...SW_FORT) < 58 || rise > 0.3 || swTable(u, v) > 1) return null; const g = swGreen(u, v); return g > 0.3 ? sow(w, 0.17 * g, [[0.72, 'tree_date'], [0.12, 'tree_olive'], [0.16, 'tree_shrub']]) : swLake(u, v) < 24 && v > 20 ? sow(w, 0.22, [[0.8, 'tree_date'], [0.2, 'tree_shrub']]) : sow(w, 0.012, [[1, 'tree_scrub']]); }]],
  fly: [
    { name: 'along the causeway and round the mud fortress', kind: 'round', room: 12, way: [[-250, -190, 60], [-180, -136, 40], [-120, -84, 26], [-72, -44, 25], [-40, -8, 31], [-24, 38, 38], [-13, 77, 43], [15, 106, 45], [54, 116, 45], [93, 106, 45], [121, 77, 45], [132, 38, 45], [121, -1, 45], [92, -32, 45], [44, -58, 45], [-20, -92, 48], [-90, -140, 58]] },
  ],
};

// ==================== The White Desert: the giant mushroom, the natural bridge with two smooth towers behind it, small mushrooms, eggs and tents of chalk on white sheets in golden sand, a tent camp, the white cliff, black cones ====================
const WD_BIG = [-34, -30, 1.65], WD_ARCH = [44, 16, 1.62], WD_TOWER = [70, 66, 1.45], WD_HOLES = [['a', -72, -84, 20, 1.35], ['b', 26, -88, -10, 1.5]], WD_SHEETS = [[-34, -30, 30, 22], [4, 16, 24, 14], [84, 16, 26, 14], [-74, -88, 40, 18], [28, -88, 36, 17], [70, 66, 26, 20], [-150, -40, 30, 10], [122, -86, 24, 12], [150, -24, 34, 12], [-140, 12, 26, 9], [100, -52, 22, 13], [-10, 70, 20, 8], [140, 70, 40, 12], [-60, 40, 18, 9], [-126, -92, 30, 14], [70, -128, 24, 12]];
const wdCliff = lazy(() => { const f = outline([[-6, 236], [20, 196], [60, 172], [108, 158], [160, 140], [210, 112], [270, 96], [360, 80], [380, 380], [0, 380]]); return (u, v) => -f(u, v) + 7 * noise(u / 17, v / 17, 1251) + 3 * noise(u / 7, v / 7, 1252); }), WD_CONES = [[-232, 176, 46, 26], [-196, 200, 40, 20], [-150, 214, 58, 30], [-100, 232, 44, 22], [-270, 140, 40, 18], [-46, 250, 40, 18]];
const wdSheet = (u, v) => { let k = 0; for (const [a, b, x, y] of WD_SHEETS) k = max(k, 1 - hypot((u - a) / x, (v - b) / y)); return k; }, wdCone = (u, v) => { let h = 0; for (const [a, b, r, H] of WD_CONES) { const d = near(u, v, a, b) / r; if (d < 1) h = max(h, H * min(0.9, 1 - d) ** 1.15); } return h; };
const WD_ROCKS = [['wht_mushroom_b', -52, 86, 1.3], ['wht_mushroom_c', -24, 62, 1.25], ['wht_mushroom_b', -136, 96, 1.1], ['wht_mushroom_c', -112, 84, 1], ['wht_mushroom_c', -176, 76, 1.2], ['wht_mushroom_b', 104, -46, 1.75], ['wht_mushroom_b', 152, 66, 1.35], ['wht_mushroom_c', 122, 58, 1.2], ['wht_mushroom_b', 196, 60, 1.1], ['wht_mushroom_c', 176, 20, 1], ['wht_egg', 70, -46, 1.5], ['wht_egg', 72, -112, 2.3], ['wht_egg', -34, 48, 1.3], ['wht_egg', -92, 52, 1.1], ['wht_egg', 160, 34, 1.2], ['wht_egg', 18, 46, 1.4], ['wht_egg', -150, 60, 1], ['wht_tent', -92, 40, 1.35], ['wht_tent', 176, 92, 0.8], ['wht_mushroom_a', -196, 20, 1], ['wht_mushroom_c', 8, 116, 1.2], ['wht_mushroom_c', 70, 126, 1], ['wht_mushroom_b', -186, -46, 1.2]];
const WHITEDESERT = {
  id: 'whitedesert', pic: 'af-nat-whitedesert', name: 'the White Desert', at: [27.18, 27.71], bearing: 300, rim: [[0, 0, 190], [-90, 70, 170], [90, 70, 170], [0, 140, 150]], fade: 44, wob: 8, drain: true, instead: 340, clear: [[0, 0, 300], [0, 220, 260]],
  top(u, v) { const d = wdCliff(u, v); let h = 11 + 0.7 * noise(u / 46, v / 46, 1250) + 0.5 * noise(u / 17, v / 17, 1253) + 1.1 * lump(u, v, -118, 74, 26, 12, 3.4, 0.8); h += wdCone(u, v); if (d > -16) h = max(h, 11 + cliff(d, 34 + 4 * noise(u / 40, v / 40, 1254), { foot: 16, scree: 0.30, step: 0.74 })); return h; },
  look(u, v, o) { bare(o); o.biome = 'desert'; if (wdCone(u, v) > 1.2) { paint(o, 'cinder', 1); o.col = [0.30, 0.28, 0.30]; return; } const d = wdCliff(u, v); paint(o, 'chalkfloor', d > -9 && d < 9 ? 0.95 : d >= 9 ? 0.4 : mix(0.24, 0.98, smooth(0.0, 0.62, wdSheet(u, v)))); o.col = [0.94, 0.76, 0.45]; },
  kind: 1,
  things: [
    ['wht_mushroom_a', WD_BIG[0], WD_BIG[1], 10, { size: WD_BIG[2], sink: 0.4, room: 0 }], ['wht_arch', WD_ARCH[0], WD_ARCH[1], -4, { size: WD_ARCH[2], sink: 0.5, room: 0 }], ['wht_towers', WD_TOWER[0], WD_TOWER[1], 0, { size: WD_TOWER[2], sink: 0.5, room: 0 }], ...WD_HOLES.map(([k, u, v, t, z]) => ['wht_hole_' + k, u, v, t, { size: z, sink: 0.3, room: 0 }]),
    ...WD_ROCKS.map(([k, u, v, z], i) => [k, u, v, i * 67 % 360, { size: z, sink: 0.3, room: 0 }]), ['wht_camp', -104, -28, 14, { size: 1.75, sink: 0.05, room: 0 }],
  ],
  trees: spot(['tree_date'], [[-122, -24, 1.35], [-116, -14, 1.2], [-88, -16, 1.4], [-84, -26, 1.1]]),
  plant: [[700, (u, v, h, rise, w) => (rise > 0.2 || wdCliff(u, v) > -10 ? null : sow(w, 0.05, [[0.6, 'tree_scrub'], [0.4, 'tree_tuft']], 0.8))]],
  fly: [
    { name: 'under the natural bridge', kind: 'under', room: 12, way: [[92, -250, 60], [76, -176, 45], [60, -104, 33], [51, -44, 27], [43, 16, 25.5], [31, 64, 33], [15, 114, 46], [-4, 166, 66]] },
    { name: 'round the giant mushroom', kind: 'round', room: 10, way: orbit(-48, -46, 70, -100, 190, [42, 40, 40, 46]) },
  ],
};

// ==================== The Pyramids: the great one with its pale cap, its two sisters, five little ones, the Sphinx in its court, rows of tombs, the long museum, the Nile with palms and the houses of Cairo behind ====================
const GZ_A = [-2, 62, -4], GZ_B = [-92, 78, -4], GZ_C = [62, 44, -4], GZ_SX = [0, -72, -34], GZ_RIV = [[242, -30, 35, NILE], [222, 10, 35, NILE], [206, 50, 36, NILE], [188, 100, 36, NILE], [170, 150, 36, NILE], [164, 206, 35, NILE]], gzRiv = river(GZ_RIV);
const GZ_WAY = [[[-160, -128], [-104, -88], [-56, -42], [-20, -14], [2, 0], [14, 12]], [[-190, -10], [-120, -26], [-56, -42]], [[-152, 40], [-108, 6], [-76, -28]], [[14, 12], [40, 6], [84, 8], [92, 26]], [[-20, -14], [-42, 8], [-62, 22]]], gzWay = lazy(() => { const F = GZ_WAY.map(p => lineAt(p.map(q => [...q, 0]))); return (u, v) => min(...F.map(f => f(u, v))); });
const GZ_BANK = [[166, 214], [184, 160], [204, 104], [224, 54], [240, 14]].map(([u, v]) => [u + 34, v + 8]);
const PYRAMIDS = {
  id: 'pyramids', pic: 'af-geo-pyramids', name: 'the Pyramids', at: [28.255, 29.439], bearing: 20, rim: [[0, 0, 180], [-90, 60, 140], [100, 60, 150], [20, 90, 130]], fade: 34, wob: 6, drain: true, instead: 330, clear: [[0, 0, 280], [0, 200, 240]],
  land(u, v, h) { const w = gzRiv(u, v), g = 9.5 + 0.5 * noise(u / 50, v / 50, 1260) + smooth(-130, -200, u) * 4 * noise(u / 40, v / 40, 1261); return mix(1.4, mix(4.2, g, smooth(12, 44, w)), smooth(1, 10, w)); },
  look(u, v, o) { bare(o); o.biome = 'desert'; const w = gzRiv(u, v); if (w < 13) { paint(o, 'lawn', 0.7); o.col = GRASS; return; } if (u > 176 && w > 0) { o.col = [0.84, 0.73, 0.54]; return; } if (gzWay(u, v) < 4.5) { o.col = [0.93, 0.84, 0.66]; return; } paint(o, 'golddune', 0.18); o.col = [0.93, 0.78, 0.55]; },
  rivers: [{ n: 'the Nile', p: GZ_RIV }], water: 'calm', kind: 0,
  paths: [{ p: [[150, -230], [176, -120], [186, -30], [170, 34], [148, 96], [134, 150], [130, 230]], w: 7, kind: 'road' }],
  paving: [...GZ_WAY.map((line, i) => ({ line, from: i ? -2 : -3.6, to: i ? 2 : 3.6, color: '#fbf0d2', lift: 0.3 })), ...[[...GZ_A.slice(0, 2), 96, 92, -4], [...GZ_B.slice(0, 2), 74, 70, -4], [...GZ_C.slice(0, 2), 60, 56, -4]].map(q => ({ ring: quadRing(q), color: '#f0dcaa', lift: 0.2 }))],
  things: [
    ['giz_pyramid_a', ...GZ_A, { sink: 0.3, room: 0 }], ['giz_pyramid_b', ...GZ_B, { sink: 0.3, room: 0 }], ['giz_pyramid_c', ...GZ_C, { sink: 0.3, room: 0 }], ['giz_queen', -120, 40, -4, { sink: 0.2, room: 0 }], ['giz_queen', -98, 34, -4, { sink: 0.2, room: 0, size: 0.9 }], ['giz_queen', 90, 22, -4, { sink: 0.2, room: 0, size: 0.95 }], ['giz_queen', 104, 34, -4, { sink: 0.2, room: 0, size: 0.75 }], ['giz_queen', 72, 14, -4, { sink: 0.2, room: 0, size: 0.6 }],
    ['giz_court', ...GZ_SX, { sink: 0, room: 0, size: 1.42 }], ['giz_sphinx', ...at(GZ_SX, 0, 2), GZ_SX[2], { sink: 0, room: 0, size: 1.62 }], ['giz_temple', -12, 10, 10, { sink: 0.1, room: 0 }], ['giz_temple', 44, 10, -4, { sink: 0.1, room: 0, size: 0.8 }], ['giz_museum', 138, 14, -14, { sink: 0.3 }], ['giz_pit', -78, -46, 24, { sink: 0, room: 0 }],
    ['giz_tombs_a', 74, -38, 4, { sink: 0.1, room: 0 }], ['giz_tombs_a', 122, -40, 4, { sink: 0.1, room: 0 }], ['giz_tombs_b', 62, -14, 4, { sink: 0.1, room: 0 }], ['giz_tombs_b', 100, -14, 4, { sink: 0.1, room: 0 }], ['giz_tombs_b', 72, -62, 4, { sink: 0.1, room: 0 }], ['giz_tombs_b', 110, -64, 4, { sink: 0.1, room: 0 }],
    ...boats('nil_felucca', [212, 36, 110], [180, 122, 100], [168, 176, 90]), ['cai_minaret_a', 226, 116, 0, { sink: 0.2 }], ['cai_minaret_b', 204, 168, 0, { sink: 0.2 }], ['cai_minaret_a', 248, 66, 0, { sink: 0.2 }],
  ],
  build({ set, r, up }) { fill(set, r, up, [GZ_BANK, GZ_BANK.map(([u, v]) => [u + 22, v + 4]), [[196, 200], [224, 208]], [[212, 150], [246, 160]], [[232, 96], [260, 104]]].map(p => ({ p })), CA_H, { keep: (u, v) => gzRiv(u, v) > 8 && u > 176, voids: [[226, 116, 12, 12], [204, 168, 12, 12], [248, 66, 12, 12]], tints: ['#fff0e2', '#fff8ec', '#ffe9d6', '#ffffff'], sizes: [0.85, 1], half: 2.6, trees: ['tree_date'], fall: 3 }); },
  trees: [...rowOf(['tree_date'], beside(GZ_RIV, 26), 7, 0.8, 1.1), ...rowOf(['tree_date'], beside(GZ_RIV, 33), 9, 0.8, 1.1), ...rowOf(['tree_date'], beside(GZ_RIV, -24), 8, 0.8, 1.05)],
  plant: [[900, (u, v, h, rise, w) => (gzRiv(u, v) < 24 && gzRiv(u, v) > 3 ? sow(w, 0.3, [[0.6, 'tree_date'], [0.4, 'tree_orange']]) : u < 130 && gzWay(u, v) > 6 && hypot(u, v) > 60 ? sow(w, 0.0025, [[1, 'tree_boulders']], 0.6) : null)]],
  fly: [
    { name: 'slalom between the three pyramids', kind: 'between', room: 12, way: [[196, 156, 66], [140, 126, 56], [92, 90, 50], [49, 51, 48], [19, 31, 47], [-10, 25, 47], [-39, 33, 47], [-67, 56, 53], [-104, 94, 62], [-150, 130, 68], [-200, 160, 74]] },
  ],
};

// ==================== Abu Simbel: the four sitting giants in their rose cliff, the small temple beside it, the walled terrace with palms, the deep blue lake with islands and dark table mountains ====================
const AB_T = 26, AB_G = [-68, -20, AB_T], AB_Z = 1.7, AB_S = [62, 44, 0], AB_L = NILE, AB_SHORE = [[-50, -172], [-96, -154], [-106, -130], [-126, -114], [-130, -98], [-116, -90], [-102, -96], [-92, -108], [-76, -104], [-60, -97], [-46, -92], [-30, -84], [-16, -74], [-4, -70], [8, -62], [20, -54], [36, -50], [50, -40], [58, -24], [50, -14], [40, -6], [42, 4], [56, 10], [80, 12], [104, 22], [120, 42], [128, 70], [128, 100], [134, 124], [150, 140], [200, 150], [252, 138], [280, 90], [286, 20], [262, -60], [212, -128], [140, -164], [40, -174]];
const abLakeAll = outline(AB_SHORE), AB_ISLES = [[176, 24, 24, 9], [152, 176, 30, 14], [236, 96, 22, 10]], abIsle = (u, v) => min(...AB_ISLES.map(([a, b, r]) => near(u / 1.35, v, a / 1.35, b) - r + 3 * noise(u / 12, v / 12, 1271))), abS = (u, v) => min(abLakeAll(u, v), abIsle(u, v) < 9 ? -abIsle(u, v) * -1 : 99);
const abOut = (u, v) => -min(-abLakeAll(u, v), abIsle(u, v)), abLand = (u, v) => max(abLakeAll(u, v), -abIsle(u, v)), abMesa = lazy(() => { const F = [[150, 178, 17, 15], [174, 26, 11, 7], [238, 98, 12, 9], [222, 206, 24, 16], [300, 176, 22, 14]].map(([a, b, r, H]) => (u, v) => cliff(r - near(u / 1.3, v, a / 1.3, b) + 2.5 * noise(u / 8, v / 8, 1272), H, { foot: 8, scree: 0.4, step: 0.75 })); return (u, v) => max(...F.map(f => f(u, v))); });
const abIn = (P, u, v) => { const [a, b, t] = P, c = Math.cos(t * RAD), s = Math.sin(t * RAD), x = u - a, y = v - b; return [x * c + y * s, y * c - x * s]; };
const ABUSIMBEL = {
  id: 'abusimbel', pic: 'af-geo-abusimbel', name: 'Abu Simbel', at: [22.35, 31.6], bearing: 20, rim: [[0, 0, 190], [-90, 70, 170], [90, 70, 170], [0, 140, 150], [150, 60, 150]], fade: 44, wob: 6, drain: true, instead: 340, clear: [[0, 0, 300], [0, 220, 260]],
  top(u, v) {
    const s = abLand(u, v), [x, y] = abIn(AB_G, u, v), [p, q] = abIn(AB_S, u, v); if (s < 0) return AB_L + 0.05 - min(8, -s * 0.3);
    let h = AB_L + 0.05 + 0.9 * smooth(0, 20, s) + 2.0 * smooth(18, 52, s) + 0.4 * noise(u / 24, v / 24, 1273); h += (3 + dunes(u, v, 1274, 70, 22, 30)) * smooth(60, 130, s) + abMesa(u, v);
    if (abs(x) < 60 && y < 70 && y > -61) h = min(h, 5.2) + (5.2 - min(h, 5.2)) * smooth(-61, -55, y) * smooth(60, 56, abs(x)); if (abs(p) < 60 && q > -16 && q < 40) h = mix(h, 5, smooth(60, 50, abs(p)) * smooth(-16, -11, q) * smooth(40, 30, q)); return h;
  },
  look(u, v, o) {
    bare(o); o.biome = 'desert'; const s = abLand(u, v), [x, y] = abIn(AB_G, u, v), [p, q] = abIn(AB_S, u, v); if (abMesa(u, v) > 1.5) { paint(o, 'basalt', 1); o.col = [0.42, 0.34, 0.31]; return; }
    if (s < 4) { o.col = [0.93, 0.78, 0.53]; return; } if (abs(x) < 57 && y < 4 && y > -57) { paint(o, 'golddune', 0.45); o.col = [0.96, 0.80, 0.55]; return; } paint(o, 'golddune', 1); o.col = [0.93, 0.78, 0.52];
  },
  rivers: [{ n: 'the Nile', p: [[-40, -196, 33, NILE], [-34, -150, 36, NILE]] }, { n: 'the Nile', p: [[170, 138, 36, NILE], [158, 180, 34, NILE], [160, 234, 34, NILE]] }], lakes: [{ n: 'Lake Nasser', ring: AB_SHORE, level: AB_L, isles: AB_ISLES.map(([u, v, r]) => [u, v, r]) }], water: 'deep', kind: 0.45,
  things: [
    ['abu_great', ...AB_G, { h: 5, sink: 0, room: 0, size: AB_Z }], ['abu_small', ...AB_S, { h: 5, sink: 0, room: 0, size: 1.42 }], ['abu_fallen', ...at(AB_G, 24, -41), AB_T + 10, { h: 5.2, sink: 0.1, room: 0, size: 1.4 }],
    ...[-43, -19, 5].map(x => ['abu_terrace', ...at(AB_G, x, -57), AB_T, { h: 5.2, sink: 0, room: 0 }]), ...[0, 1].map(i => ['abu_terrace', ...at(AB_G, -55, -45 + i * 24), AB_T - 90, { h: 5.2, sink: 0, room: 0 }]), ...[0, 1].map(i => ['abu_terrace', ...at(AB_G, 55, -45 + i * 24), AB_T + 90, { h: 5.2, sink: 0, room: 0 }]),
    ['pier', 9, -72, -34, { h: AB_L, sink: 0, room: 0, size: 0.6 }], ['nil_cruiser', 40, -80, 14, { h: 'water', sink: 0, room: 0, size: 0.8 }], ...boats('nil_felucca', [120, -30, 60], [96, 40, 20, 0.8]), ...spot(['lava_rock'], [[-62, -103, 0.5], [-28, -89, 0.6], [6, -70, 0.5], [-112, -100, 0.6]]).map(([k, u, v, z, t]) => [k, u, v, t, { size: z, sink: 0.4, tint: '#e8c49c', room: 0 }]),
  ],
  trees: [...[[-51, -50], [-46, -43], [-38, -52], [-15, -52], [14, -52], [50, -52], [51, -42], [50, -33], [44, -40], [61, -34], [64, -22], [69, -29]].map(([x, y], i) => ['tree_date', ...at(AB_G, x, y), 0.9 + 0.2 * step(i), i * 77]), ...[[-28, -53], [-6, -53], [22, -52], [51, -47], [-51, -37]].map(([x, y], i) => ['tree_bougain', ...at(AB_G, x, y), 0.9, i * 60]), ...spot(['tree_oak', 'tree_orange'], [[-146, -84, 0.8], [-140, -62, 0.9], [-134, -92, 0.8], [-156, -100, 0.8]]), ...spot(['tree_date', 'tree_shrub'], [[118, 52], [122, 60], [120, 70], [38, 18], [32, 12], [28, 22], [-110, -112], [-118, -122]])],
  plant: [[1500, (u, v, h, rise, w) => { const s = abLand(u, v); return s < 2 || rise > 0.3 || abMesa(u, v) > 1 ? null : s < 14 ? sow(w, 0.26, [[0.7, 'tree_shrub'], [0.15, 'tree_date'], [0.15, 'tree_reeds']], 0.8) : sow(w, 0.012, [[1, 'tree_scrub']]); }]],
  fly: [
    { name: 'over the lake to the giants and up over their cliff', kind: 'over', room: 9, way: [[110, -270, 50], [70, -212, 44], [36, -164, 44], [8, -126, 52], [-16, -92, 67], [-41, -56, 84], [-64, -20, 101], [-86, 18, 109], [-110, 60, 107], [-132, 104, 98]] },
    { name: 'round the island in the lake', kind: 'round', room: 10, way: orbit(176, 24, 72, -90, 50, [24, 23, 24, 28], 60) },
  ],
};

// ==================== Karnak: the two great gate towers with their flags, the hall of painted columns, two rose obelisks, the avenue to the white temple under the rose cliffs, the Nile with its sails, green fields and the houses of Luxor ====================
const KA = axis(-38, -58, 57), KA_RIV = [[56, 246, 34, NILE], [26, 220, 34, NILE], [-30, 192, 38, NILE], [-92, 150, 44, NILE], [-140, 92, 48, NILE], [-162, 24, 50, NILE], [-152, -40, 52, NILE], [-122, -92, 50, NILE], [-86, -132, 44, NILE], [-60, -168, 36, NILE], [-44, -194, 34, NILE]], kaRiv = river(KA_RIV);
const KA_CLIFF = outline([[-6, 250], [26, 206], [66, 188], [110, 184], [152, 166], [186, 134], [222, 104], [270, 84], [360, 70], [380, 400], [-20, 400]]), kaRock = (u, v) => -KA_CLIFF(u, v) + 6 * noise(u / 17, v / 17, 1281) + 3 * noise(u / 7, v / 7, 1282), KA_TEMPLE = [112, 146, -14], KA_LAKE = quadRing([128, 78, 50, 30, -8]), kaLake = (u, v) => quad(u, v, [128, 78, 50, 30, -8]);
const kaMid = lineAt(KA_RIV.map(q => [q[0], q[1], 0])), kaLeft = (u, v) => { kaMid(u, v); const a = KA_RIV[kaMid.i], b = KA_RIV[kaMid.i + 1]; return (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]) < 0; };   // the desert side of the river
const KA_K = 1.32, ka = (s, x) => KA.on(40 + (s - 40) * KA_K, x * KA_K), kaBig = (z = 1) => ({ h: 5.5, sink: 0, room: 0, size: z * KA_K });   // the temple itself: a third larger than its plan, grown from its middle
const kaYard = (u, v) => { const [s, x] = KA.of(u, v); return max(abs(s - 40) - 86, abs(x - 9) - 84); }, KA_AVE = [KA.on(142, 0), KA.on(160, 0), KA.on(190, 4), KA.on(214, 12), [104, 124]], kaAve = lineAt(KA_AVE.map(q => [...q, 0]));
const KA_T = [[[66, -136], [84, -104], [112, -74], [150, -52], [222, -36]], [[112, -74], [130, -104], [134, -138]], [[150, -52], [172, -84], [178, -112]]];
const KARNAK = {
  id: 'karnak', pic: 'af-geo-karnak', name: 'Karnak', at: [25.041, 32.728], bearing: 322, rim: [[0, 0, 180], [-90, 50, 140], [100, 60, 150], [10, 110, 140], [60, 130, 130], [150, 110, 140]], fade: 34, wob: 6, drain: true, instead: 330, clear: [[0, 0, 280], [0, 200, 240]],
  land(u, v, h) { const w = kaRiv(u, v), left = smooth(-150, -210, u + (v - 20) * 0.3); let g = flat(u, v, 5.2, 1280, 0.3) + left * (4 + 5 * noise(u / 40, v / 40, 1283)); g += 2.4 * smooth(110, 160, v) * smooth(40, 90, u); if (kaYard(u, v) < 6) g = 5.6; return mix(1.4, g, smooth(1, 12, w)); },
  top(u, v, h) { const d = kaRock(u, v); return d > -20 ? max(h, 7 + cliff(d, 42 + 6 * noise(u / 40, v / 40, 1284), { foot: 20, scree: 0.40, step: 0.72 })) : h; },
  look(u, v, o) {
    bare(o); o.biome = 'meadow'; const w = kaRiv(u, v), d = kaRock(u, v), [s, x] = KA.of(u, v); if (d > -22) { paint(o, 'limestone', d > -4 ? 0.26 : 0.18); o.col = [0.93, 0.66, 0.47]; o.biome = 'desert'; return; } if (kaLeft(u, v) && w > 0) { if (w < 16) { paint(o, 'lawn', 0.6); o.col = GRASS; return; } paint(o, 'golddune', 0.9); o.col = [0.88, 0.68, 0.45]; return; }
    if (w < 5) { o.col = [0.92, 0.82, 0.58]; return; } if (kaAve(u, v) < 9 || near(u, v, KA_TEMPLE[0], KA_TEMPLE[1]) < 40) { o.col = [0.90, 0.79, 0.57]; return; } const y = kaYard(u, v); if (y < 6 && y > 0) { paint(o, 'golddune', 0.5 * (1 - y / 6)); o.col = [0.93, 0.79, 0.54].map((c, i) => mix(c, [0.53, 0.71, 0.30][i], y / 6)); return; } if (y < 0 || s > 124 && s < 156 && abs(x) < 34) { paint(o, 'golddune', 0.5); o.col = [0.93, 0.79, 0.54]; return; } if (kaLake(u, v) < 5) { o.col = [0.86, 0.76, 0.56]; return; }
    if (u > 60 && v > 20 && w > 12 || v > 70 && w > 12) { const q = plots(u, v, -24, 32, 26, 4); if (q[1] < 1.5) { o.col = [0.86, 0.80, 0.54]; return; } q[0] < 0.75 ? paint(o, 'lawn', 0.8) : paint(o, 'greens', 0.8); o.col = [0.53, 0.72, 0.30]; return; } paint(o, 'lawn', 0.75); o.col = [0.53, 0.71, 0.30];
  },
  rivers: [{ n: 'the Nile', p: turned(KA_RIV) }], lakes: [{ n: 'the Sacred Lake', ring: KA_LAKE, round: false, level: 4.6 }], water: 'calm', kind: 0,
  paving: [{ line: KA_AVE, from: -3.4, to: 3.4, color: '#ecd6a2' }, { line: [KA.on(-20, 0), KA.on(-42, -2), KA.on(-60, -4)], from: -3.4, to: 3.4, color: '#ecd6a2' }, ...[[144, 32, 84, 60, -14, 4, 3], [16, 116, 96, 56, -20, 5, 3], [196, 20, 44, 70, -14, 2, 4]].flatMap(([u, v, w, d, t, n, m]) => { const p = (x, y) => at([u, v, t], (x - 0.5) * w, (y - 0.5) * d); return [...Array.from({ length: n + 1 }, (_, i) => [p(i / n, 0), p(i / n, 0.5), p(i / n, 1)]), ...Array.from({ length: m + 1 }, (_, i) => [p(0, i / m), p(0.5, i / m), p(1, i / m)])].map(line => ({ line, from: -0.9, to: 0.9, color: '#dbe0a2', lift: 0.34 })); })],
  paths: [{ p: [KA.on(84, 90), KA.on(70, 108), [112, -74]], w: 6, kind: 'dirt', lay: true }, ...KA_T.map((p, i) => ({ p, w: i ? 4 : 5.5, kind: 'dirt', lay: true })), { p: [[-108, 176], [-160, 126]].map(([u, v]) => [u, v]), w: 6, kind: 'dirt', bridge: { kind: 'timber' } }],
  things: [
    ...[-25.5, 25.5].map(x => ['krn_tower', ...ka(0, x), KA.turn, kaBig()]), ...[-25, 25].map(x => ['krn_flags', ...ka(-11, x), KA.turn, kaBig(0.86)]), ['krn_hall', ...ka(42, 34), KA.turn, kaBig(0.98)],
    ['krn_wall', ...ka(2, 52), KA.turn, kaBig()], ...[14, 38, 62, 86].map(s => ['krn_wall', ...ka(s, 63), KA.turn + 90, kaBig()]), ...[51, 27].map(x => ['krn_wall', ...ka(98, x), KA.turn + 180, kaBig()]), ...[14, 38, 62, 86].map(s => ['krn_wall', ...ka(s, -45), KA.turn - 90, kaBig()]),
    ['krn_colonnade', ...ka(92, 34), KA.turn, kaBig()], ['krn_colonnade', ...ka(40, -39), KA.turn - 90, kaBig()], ['krn_colonnade', ...ka(72, -39), KA.turn - 90, kaBig()],
    ...[-13.5, 13.5].map(x => ['krn_obelisk', ...ka(114, x), KA.turn, kaBig(1.2)]), ['krn_terraces', ...KA_TEMPLE, { sink: 0.3, room: 0 }], ...[158, 178, 198, 218].flatMap(s => [-1, 1].map(g => { const x = s > 180 ? (s - 180) * 0.3 : 0; return ['krn_sphinxes', ...KA.on(s, x + g * 7.5), KA.turn + g * 90, { sink: 0.1, room: 0, size: 0.95 }]; })), ...[-42, -56].flatMap(s => [-1, 1].map(g => ['krn_sphinxes', ...KA.on(s, g * 7), KA.turn + g * 90, { sink: 0.1, room: 0, size: 0.8 }])),
    ['pier', -96, -104, 62, { h: NILE + 0.6, sink: 0, room: 0, size: 0.7 }], ...boats('nil_felucca', [-112, -84, 60], [-108, -116, 80, 0.95], [-142, -58, 40], [-160, 0, 70], [-150, -20, 200], [-158, 50, 80], [-130, 100, 50]), ['nil_cruiser', -128, -84, 118, { h: 'water', sink: 0, room: 0, size: 0.85 }],
  ],
  build({ set, r, up }) { fill(set, r, up, KA_T, [['nil_house_e', 9, 7.4], ['nil_house_a', 9, 7.4], ['nil_house_g', 7.6, 7.2], ['nil_house_c', 11, 8]], { keep: (u, v) => kaYard(u, v) > 3 && kaRiv(u, v) > 12 && v < -30, tints: ['#ffeccc', '#fff0d6', '#ffe6c0', '#fff4e2'], sizes: [0.78, 0.92], half: 4.5, gap: [9, 20], trees: ['tree_oak', 'tree_orange', 'tree_date'] }); set('krn_colonnade', -14, 126, 10, { size: 0.6, room: 0, sink: 0.1 }); },
  trees: [...rowOf(['tree_oak', 'tree_oak', 'tree_date'], beside(KA_RIV.slice(3, 9), 34), 9, 0.8, 1.05), ...rowOf(['tree_oak', 'tree_date'], beside(KA_RIV.slice(2, 8), -36), 9, 0.8, 1.05), ...rowOf(['tree_oak'], [KA.on(-50, 74), KA.on(-50, 28)], 10, 0.8, 1), ...spot(['tree_oak', 'tree_date'], [[-62, -96], [-48, -104], [-38, -112], [-24, -116], [36, -124], [48, -116], [54, -100], [66, -84], [76, -66], [88, -54]], 0.8, 1.05)],
  plant: [[2400, (u, v, h, rise, w) => { const g = kaRiv(u, v), [s, x] = KA.of(u, v); if (g < 6 || kaYard(u, v) < 4 || kaRock(u, v) > -24 || kaAve(u, v) < 13 || kaLake(u, v) < 6 || near(u, v, KA_TEMPLE[0], KA_TEMPLE[1]) < 44 || s > 122 && s < 160 && abs(x) < 38) return null; if (g < 22) return sow(w, 0.30, [[0.7, 'tree_oak'], [0.2, 'tree_date'], [0.1, 'tree_shrub']]); if (u < -110) return sow(w, 0.02, [[1, 'tree_scrub']]); return v < -30 ? sow(w, 0.17, [[0.7, 'tree_oak'], [0.3, 'tree_orange']]) : sow(w, 0.045, [[0.7, 'tree_oak'], [0.3, 'tree_date']]); }]],
  fly: [
    { name: 'through the great gate and between the obelisks', kind: 'through', room: 9, way: [[...KA.on(-180, 0), 60], [...KA.on(-120, 0), 45], [...KA.on(-64, 0), 34], [...KA.on(-13, 0), 31], [...KA.on(62, 0), 32], [...KA.on(138, 0), 38], [...KA.on(180, 1), 51], [104, 140, 68], [116, 178, 86]] },
  ],
};

// ==================== Meroe: two bent rows of steep brown pyramids with their little chapels, one of them white, orange sand blown between them, black hills with red feet, a ruined temple, the Nile with palms far behind ====================
const ME_RIV = [[70, -196, 30, 0.3], [20, -204, 30, 0.3], [-60, -198, 30, 0.2], [-128, -166, 30, 0.1], [-184, -104, 31, 0], [-214, -26, 32, -0.1], [-216, 52, 32, -0.2], [-186, 122, 32, -0.2], [-130, 178, 32, -0.3], [-66, 226, 31, -0.4], [-10, 276, 31, -0.4]], ME_AT = [[240, 0, 14, 2.4], [214, -64, 15, 1.8], [186, -118, 16, 1.2], [132, -158, 17, 0.7], [92, -182, 18, 0.3]], meRiv = river(ME_RIV), meAt = river(ME_AT), meW = (u, v) => min(meRiv(u, v), meAt(u, v));
const ME_P = [['b', -74, 32, 1.05], ['b', -50, 18, 1.12], ['a', -22, 0, 1.06], ['a', 10, -22, 1.16], ['a', 46, -46, 1.24], ['a', 86, -66, 1.2], ['a', 124, -80, 1.12], ['b', 14, 46, 1.1], ['a', 44, 32, 1.06], ['a', 73, 12, 1.02], ['d', 102, -10, 1.12], ['c', 146, -34, 1.15], ['b', -20, 68, 0.95], ['c', 80, 60, 1], ['b', 112, 40, 0.9]];
const meHill = lazy(() => { const F = [[-10, 142, 34, 17, 13], [34, 154, 34, 20, 20], [76, 146, 38, 20, 16], [122, 128, 36, 18, 18], [160, 100, 34, 17, 15], [196, 72, 32, 16, 13], [100, 172, 40, 18, 15]].map(([a, b, x, y, H], i) => (u, v) => lump(u + 5 * noise(u / 13, v / 13, 1291), v + 5 * noise(u / 13, v / 13, 1292), a, b, x, y, H, 0.62)); return (u, v) => max(...F.map(f => f(u, v))); });
const ME_TEMPLE = [-94, 34, 16], ME_KIOSK = [-90, 8, 20], ME_ROAD = [[-246, 84], [-190, 74], [-150, 66], [-110, 66], [-76, 60], [-44, 60], [-10, 88], [20, 112]];
const MEROE = {
  id: 'meroe', pic: 'af-geo-meroe', name: 'Meroe', at: [17.6, 33.3], bearing: 10, rim: [[0, 0, 185], [-90, 60, 160], [90, 70, 160], [0, 130, 150], [30, -110, 110]], fade: 40, wob: 8, drain: true, instead: 330, clear: [[0, 0, 280], [0, 200, 240]],
  land(u, v, h) { const w = meW(u, v), row = 1.6 * lump(u, v, 40, 0, 130, 70, 1); let g = 7.4 + 0.8 * noise(u / 44, v / 44, 1290) + row; for (const [, a, b] of ME_P) g += lump(u, v, a - 13, b - 17, 24, 15, 1.7, 1) * 0.9; g += smooth(150, 210, v) * 5 * noise(u / 50, v / 50, 1293); return mix(1.6, g, smooth(1, 26, w)); },
  top(u, v, h) { return h + meHill(u, v); },
  look(u, v, o) { bare(o); o.biome = 'desert'; const w = meW(u, v), k = meHill(u, v); if (k > 0.8) { if (k > 5.5) paint(o, 'cinder', 1); else paint(o, 'redwall', 0); o.col = k > 5.5 ? [0.25, 0.22, 0.24] : [0.60, 0.27, 0.19]; return; } if (w < 10) { paint(o, 'lawn', 0.6); o.col = GRASS; return; } if (w < 26) { o.col = [0.72, 0.70, 0.40]; return; } paint(o, 'nubia', 1); o.col = [0.92, 0.68, 0.38]; },
  rivers: [{ n: 'the Nile', p: ME_RIV }, { n: 'the Atbara', p: ME_AT }], water: 'calm', kind: 0.1,
  kind: 1,
  paths: [{ p: ME_ROAD, w: 5, kind: 'dirt', lay: true }],
  things: [...ME_P.map(([k, u, v, z], i) => ['mer_pyramid_' + k, u, v, -14 + (i * 37 % 5), { size: z, sink: 0.3, room: 0 }]), ['mer_temple', ...ME_TEMPLE, { sink: 0.2, room: 0 }], ['mer_kiosk', ...ME_KIOSK, { sink: 0.2, room: 0 }], ['nil_house_a', -134, 6, 20, { sink: 0.2, tint: '#fff0da', room: 0 }], ...boats('nil_felucca', [-214, 40, 90], [-160, 150, 40]), ...spot(['lava_rock'], [[-60, -30, 0.7], [-72, -92, 0.6], [10, -96, 0.5], [-110, -70, 0.6], [-20, -70, 0.4]]).map(([k, u, v, z, t]) => [k, u, v, t, { size: z, sink: 0.5, tint: '#c98a5c', room: 0 }])],
  trees: [...spot(['tree_thorn'], [[-138, -14, 0.9], [-76, -66, 1.05], [-130, -48, 0.8], [-22, 104, 0.8], [136, 40, 0.8], [176, 10, 0.8], [-150, 40, 0.8], [66, 92, 0.7], [180, -40, 0.7]]), ...rowOf(['tree_date'], beside(ME_RIV.slice(4), -24), 7, 0.8, 1.1), ...rowOf(['tree_date'], beside(ME_RIV.slice(4), 24), 8, 0.8, 1.1)],
  plant: [[1600, (u, v, h, rise, w) => { const g = meW(u, v); return g < 3 || meHill(u, v) > 0.6 || ME_P.some(([, a, b]) => near(u, v, a, b) < 15) || near(u, v, ME_TEMPLE[0], ME_TEMPLE[1]) < 22 ? null : g < 22 ? sow(w, 0.34, [[0.62, 'tree_date'], [0.14, 'tree_thorn'], [0.24, 'tree_shrub']]) : sow(w, 0.05, [[0.55, 'tree_tuft'], [0.3, 'tree_scrub'], [0.15, 'tree_boulders']], 0.7); }]],
  fly: [
    { name: 'between the two rows of steep pyramids', kind: 'between', room: 9, way: [[-200, 34, 58], [-140, 52, 42], [-86, 54, 31], [-42, 42, 26], [-4, 23, 25], [28, 5, 25.5], [60, -16, 26], [94, -38, 26], [135, -60, 28], [180, -80, 40], [230, -102, 58]] },
  ],
};

// ==================== The Suez Canal: the dead-straight canal with its stone banks and great ships, the white bridge high over it, the open swing bridge, a lake and villas in the green on one side, dunes and a narrow channel on the other ====================
const SZ_L = -1.0, SZ_CAN = [[2, 330, 64, SZ_L], [0, 200, 64, SZ_L], [0, 100, 64, SZ_L], [0, 0, 64, SZ_L], [0, -100, 64, SZ_L], [0, -148, 60, SZ_L], [-10, -180, 40, SZ_L], [-44, -200, 24, SZ_L], [-88, -196, 14, SZ_L], [-116, -176, 10, SZ_L], [-130, -154, 7, SZ_L]], SZ_SIDE = [[70, 330, 13, SZ_L], [70, 200, 13, SZ_L], [70, 0, 13, SZ_L], [70, -110, 13, SZ_L], [58, -152, 13, SZ_L], [30, -176, 13, SZ_L], [0, -178, 13, SZ_L]], szCan = river(SZ_CAN), szSide = river(SZ_SIDE);
const SZ_LAKE = [[-150, -30], [-134, -12], [-112, -10], [-94, -18], [-76, -14], [-62, -26], [-62, -42], [-78, -50], [-96, -46], [-116, -54], [-140, -50]], szLake = outline(SZ_LAKE), SZ_V = [];
for (const [j, v] of [-70, -88, -106, -124, -142].entries()) for (const [i, u] of [-62, -82, -102, -122, -142, -162].entries()) if (!(j === 0 && i === 5) && !(j > 2 && i === 0)) SZ_V.push([u - j * 1.5, v, (i + j) % 2 ? 'sue_villa_a' : 'sue_villa_b']);
const szDune = (u, v) => smooth(84, 104, u) * (1.5 + dunes(u, v, 1301, 72, 19, 200) + 3.5 * smooth(110, 200, u)), szIn = (u, v) => smooth(-86, -78, -abs(u) - 30 + 0 * v);
const SZ_ROADS = [[[-52, -62], [-56, -78], [-60, -160]], [[-52, -62], [-110, -62], [-180, -58]], ...[-79, -97, -115, -133].map(v => [[-54, v], [-110, v], [-176, v]]), [[-42, -20], [-70, -2], [-120, 4], [-200, -8], [-228, 0], [-250, 15]]];
const SUEZ = {
  id: 'suez', pic: 'af-geo-suez', name: 'the Suez Canal', at: [30.661, 33.309], bearing: 350, rim: [[0, 0, 180], [0, 130, 160], [-90, 40, 140], [90, 40, 140], [0, -80, 120]], fade: 34, wob: 6, drain: true, instead: 330, clear: [[0, 0, 280], [0, 200, 240]],
  top(u, v) {
    const c = szCan(u, v), s = szSide(u, v); if (c < 0) return SZ_L - 0.5 - min(7, -c * 0.8); let h = c < 14 && v > -150 ? 1.6 : 3 + 0.4 * noise(u / 40, v / 40, 1300); if (u > 0) h += szDune(u, v); else h += 1.2 * smooth(60, 200, v) + 2 * noise(u / 60, v / 60, 1302) * smooth(-150, -200, u);
    if (s < 9 && c > 9) h = s < 0 ? SZ_L - 0.5 - min(2, -s * 0.4) : min(h, mix(SZ_L + 0.6, h, smooth(0, 7, s))); const l = szLake(u, v); if (l < 8) h = l < 0 ? 0.6 - min(2.4, -l * 0.25) : mix(1.5, h, smooth(0, 8, l)); return h;
  },
  look(u, v, o) {
    const c = szCan(u, v), l = szLake(u, v); bare(o); if (c < 0) return; if (c < 13 && v > -160) { o.col = [0.87, 0.80, 0.68]; o.biome = 'desert'; return; } if (u > 0) { o.biome = 'desert'; if (u > 82) paint(o, 'golddune', 0.45); o.col = [0.95, 0.82, 0.56]; return; } o.biome = 'meadow'; if (l < 4) { o.col = [0.92, 0.83, 0.62]; return; }
    if (v < -60 && u < -50 && u > -180) { paint(o, 'lawn', 0.9); o.col = [0.52, 0.70, 0.30]; return; } paint(o, 'lawn', 0.5); o.col = [0.56, 0.72, 0.33];
  },
  rivers: [{ n: 'the Suez Canal', p: SZ_CAN }, { n: 'the side channel', p: SZ_SIDE }], lakes: [{ n: 'Crocodile Lake', ring: SZ_LAKE, level: 1.1 }], water: 'deep', kind: 0.5,
  paths: [{ p: [[-222, 14], [-300, 16]], w: 9, kind: 'road' }, { p: [[222, 14], [300, 16]], w: 9, kind: 'road' }, ...SZ_ROADS.map(p => ({ p, w: 4.6, kind: 'dirt', lay: true }))],
  paving: [-1, 1].flatMap(g => [{ line: g < 0 ? [[-32.4, -146], [-32.4, 60], [-32.4, 270]] : [[32.4, 270], [32.4, 60], [32.4, -146]], wall: [-4, 1.75], at: 0, wide: 1.8, color: '#cfc3ab', cap: '#ece2cc' }, { line: g < 0 ? [[-33.4, -146], [-33.4, 270]] : [[33.4, 270], [33.4, -146]], from: 0, to: 11.5, color: '#dfd2b8', h: 1.7, lift: 0.1 }]),
  things: [
    ['sue_bridge', 0, 14, 0, { h: SZ_L, sink: 0, room: 0 }], ...[-1, 1].flatMap(g => [['sue_viaduct_b', g * 135, 14, g > 0 ? 0 : 180, { h: SZ_L, sink: 0, room: 0 }], ['sue_viaduct_c', g * 195, 14, g > 0 ? 0 : 180, { h: SZ_L, sink: 0, room: 0 }]]), ['sue_swing', -40, -30, 97, { h: SZ_L, sink: 0, room: 0 }], ['sue_swing', 40, -30, 83, { h: SZ_L, sink: 0, room: 0 }],
    ['ship_container', -17.5, -66, 271, { h: 'water', sink: 0, room: 0, size: 0.98 }], ['sue_carrier', 18.5, -62, 271, { h: 'water', sink: 0, room: 0, size: 0.92 }], ['ship_container', -17, 74, 270, { h: 'water', sink: 0, room: 0, size: 0.9 }], ['sue_carrier', 18, 92, 270, { h: 'water', sink: 0, room: 0, size: 0.9 }], ['ship_container', -14, 168, 270, { h: 'water', sink: 0, room: 0, size: 0.8 }], ['ship_old', 14, 196, 90, { h: 'water', sink: 0, room: 0 }],
    ['sue_mast', -48, -58, 0, { sink: 0.2, room: 0 }], ['sue_mast', 48, -44, 0, { sink: 0.2, room: 0 }], ['sue_mast', 48, -96, 0, { sink: 0.2, room: 0 }], ['sue_mast', -48, 60, 0, { sink: 0.2, room: 0 }], ['sue_mast', 48, 70, 0, { sink: 0.2, room: 0 }],
    ...SZ_V.map(([u, v, k], i) => [k, u, v, i % 3 ? 0 : 180, { sink: 0.1, room: 0, size: 0.96 }]), ...boats(['boat_fish_a', 'boat_fish_b', 'boat_fish_c'], [-126, -34, 30, 0.8], [-104, -26, 110, 0.8], [-82, -34, 60, 0.8], [-72, -28, 150, 0.7]),
  ],
  trees: [...rowOf(['tree_oak', 'tree_orange', 'tree_date'], oval(-106, -31, 58, 32, 30), 6, 0.75, 1), ...rowOf(['tree_oak', 'tree_date'], [[-52, -70], [-52, -150]], 8, 0.7, 0.95), ...rowOf(['tree_oak'], [[-50, 250], [-51, 40]], 11, 0.8, 1)],
  plant: [[4200, (u, v, h, rise, w) => { if (u > 0) return u > 90 ? sow(w, 0.008, [[1, 'tree_scrub']]) : null; if (u > -49 || szLake(u, v) < 4 || v < -58 && v > -152 && u > -174 || abs(v - 14) < 7 || SZ_ROADS.slice(6).some(p => near(u, v, ...p[1]) < 5) || abs(v + 62) < 4) return null; return sow(w, v > 30 ? 0.34 : 0.42, [[0.56, 'tree_oak'], [0.18, 'tree_date'], [0.16, 'tree_orange'], [0.10, 'tree_shrub']]); }]],
  fly: [
    { name: 'between the great ships and under the high bridge', kind: 'under', room: 9, way: [[0, -270, 44], [0, -190, 24], [0.5, -130, 13], [0.5, -62, 9.8], [0, 14, 9.6], [0, 70, 11], [0, 124, 24], [0, 180, 46], [0, 230, 64]] },
  ],
};

// ==================== The Red Sea: rose mountains, the rock gate in its valley, white houses with blue doors, the striped lighthouse on its pier, a ring island, a palm island, a red rock and a coral garden in clear water ====================
const RS_COAST = [[-460, -300], [-190, -190], [-140, -136], [-108, -96], [-92, -66], [-70, -44], [-50, -24], [-38, 0], [-24, 36], [0, 80], [36, 116], [86, 142], [150, 160], [220, 178], [290, 196], [350, 232], [460, 300], [460, 460], [-460, 460]], RS_LAND = outline(RS_COAST), RS_RING = [56, 30], RS_PALM = [20, -66, 16], RS_ROCK = [110, -28, 11];
const rsRing = (u, v) => { const x = u - RS_RING[0], y = (v - RS_RING[1]) * 1.25, d = hypot(x, y), t = Math.atan2(y, x) / RAD, gap = smooth(17, 9, abs(t + 38)); return 6.5 + 1.4 * noise(u / 12, v / 12, 1311) - abs(d - 35) - 14 * gap; };
const rsS = (u, v) => max(-RS_LAND(u, v), rsRing(u, v), (RS_PALM[2] + 2 * noise(u / 10, v / 10, 1312) - near(u / 1.25, v, RS_PALM[0] / 1.25, RS_PALM[1])), RS_ROCK[2] - 5 - near(u, v, RS_ROCK[0], RS_ROCK[1])), RS_GATE = [-60, 132, 14], RS_LH = [-26, -16, -30];
const rsPeaks = range(1313, 5, [[[-250, -110, 26], [-206, -66, 44], [-172, -30, 38], [-146, 6, 50], [-128, 36, 34]], [[-250, 10, 60], [-214, 48, 78], [-176, 74, 62], [-150, 108, 74], [-122, 140, 54], [-104, 176, 44]], [[-240, 130, 66], [-190, 160, 72], [-150, 200, 58], [-110, 230, 48]], [[-16, 214, 44], [16, 176, 40], [46, 196, 58], [84, 186, 44], [116, 208, 62], [156, 206, 44], [200, 222, 34], [250, 232, 22]], [[-30, 262, 50], [20, 250, 58], [70, 254, 48], [130, 256, 40]]], [], { step: 25 }, 3);
const RS_TRACK = [[-62, 4], [-56, 40], [-52, 78], [-58, 116], [-66, 156], [-62, 200], [-64, 250], [-62, 310]], rsTrack = lineAt(curve(RS_TRACK, 5).map(q => [q[0], q[1], 0])), RS_REEF = [[-28, -92], [-8, -100], [-44, -104], [-14, -82], [-58, -98], [150, 46], [182, 60], [206, 40]];
const REDSEA = {
  id: 'redsea', pic: 'af-nat-redsea', name: 'the Red Sea', at: [24.81, 35.14], bearing: 305, rim: [[0, 0, 185], [-90, 70, 160], [90, 50, 150], [0, 130, 150]], fade: 36, wob: 8, drain: true, instead: 340, clear: [[0, 0, 300], [0, 220, 260]],
  top(u, v) {
    const s = rsS(u, v), l = -RS_LAND(u, v); if (s < 0) { const reef = min(...RS_REEF.map(([a, b]) => near(u, v, a, b))), lag = near(u, (v - RS_RING[1]) * 1.25 + RS_RING[1], ...RS_RING) < 30; return max(clear(-s, lag ? 60 : 26, 8, 1.5), reef < 16 ? SEA - 1.5 - 0.1 * reef : -20); } if (l < 0) return SEA + 0.1 + 1.9 * smooth(0, 7, s);
    const g = beach(s, 4.6 + 0.8 * noise(u / 30, v / 30, 1310) + 3 * smooth(40, 160, s), 12, 14), p = rsPeaks(u, v), k = smooth(13, 34, s) * smooth(13, 40, rsTrack(u, v)) * smooth(0.86, 1.25, max(abs(u + 90) / 40, abs(v - 2) / 56)); return max(g, mix(g, p, k));
  },
  look(u, v, o) { bare(o); o.biome = 'desert'; const s = rsS(u, v); if (s < 0) { const reef = min(...RS_REEF.map(([a, b]) => near(u, v, a, b))); if (reef < 15) { o.style = 'reef'; o.s = 0.9 * smooth(15, 8, reef); o.w = 0; } else calm(o); return; } if (s < 14 || -RS_LAND(u, v) < 0) { o.col = [0.97, 0.86, 0.62]; return; } paint(o, 'rosepeaks', 1); o.col = rsTrack(u, v) < 5 ? [0.84, 0.66, 0.46] : [0.93, 0.76, 0.52]; },
  paths: [{ p: RS_TRACK, w: 4.6, kind: 'dirt', lay: true }],
  things: [
    ['rds_gate', ...RS_GATE, { sink: 0.6, room: 0, size: 1.3 }], ['rds_pier', ...at(RS_LH, -15.5, 0), RS_LH[2], { h: SEA, sink: 0, room: 0 }], ['light_stripes', RS_LH[0], RS_LH[1], 0, { h: SEA + 2, sink: 0, room: 0, size: 0.95 }], ['yacht', -4, -20, 100, { h: 'water', sink: 0, room: 0, size: 0.9 }], ['rds_rock', RS_ROCK[0], RS_ROCK[1], 20, { h: SEA - 0.6, sink: 0, room: 0 }], ['boat_fish_a', 6, -34, 30, { h: 'water', sink: 0, room: 0, size: 0.8 }],
    ...[['c', -80, 8, -20], ['a', -90, -8, -20], ['b', -72, 20, -20], ['b', -96, 6, 10], ['a', -88, 22, 0], ['c', -100, -24, -36], ['a', -108, -10, 0], ['a', -70, 36, -30], ['b', -114, -36, -30], ['c', -84, 38, 0]].map(([k, u, v, t]) => ['rds_house_' + k, u, v, t, { sink: 0.2, room: 0 }]), ...RS_REEF.map(([u, v], i) => ['rds_coral', u, v, i * 50, { h: SEA - 0.9, sink: 0, room: 0, size: 1 + 0.1 * (i % 3) }]),
    ...along(beside(RS_COAST.slice(3, 7), 9), 21).map(([u, v, t]) => ['rds_shades', u, v, t, { sink: 0.1, room: 0, size: 0.9 }]), ...[70, 110, 150, 190, 230, 275].map(t => ['rds_shades', RS_RING[0] + 35 * Math.cos(t * RAD), RS_RING[1] + 28 * Math.sin(t * RAD), t + 90, { sink: 0.1, room: 0, size: 0.75 }]),
  ],
  trees: [...spot(['tree_palm'], [[14, -64, 0.8], [24, -68, 0.9], [18, -58, 0.7]]), ...spot(['tree_mangrove', 'tree_orange', 'tree_shrub'], [[-126, -52], [-120, -44], [-114, -54], [-108, -44], [-132, -40], [-104, -36], [-122, -34], [-50, 34], [-46, 42], [-54, 46], [-44, 52], [-50, 56], [-98, -28], [-112, -36]], 0.7, 1)],
  plant: [[900, (u, v, h, rise, w) => { const s = -RS_LAND(u, v); return s < 9 || rise > 0.22 || rsTrack(u, v) < 6 || quad(u, v, [-88, 10, 60, 64]) < 0 ? null : sow(w, 0.05, [[0.5, 'tree_shrub'], [0.3, 'tree_scrub'], [0.2, 'tree_boulders']], 0.8); }]],
  fly: [
    { name: 'round the lighthouse', kind: 'round', room: 12, way: orbit(-18, -36, 70, 70, 280, [34, 36, 34, 32]) },
    { name: 'up the valley and through the rock gate', kind: 'through', room: 10, way: [[70, -110, 50], [34, -44, 34], [2, 20, 25], [-28, 72, 20], [-51, 110, 18.5], [-63, 142, 19], [-65, 180, 26], [-62, 226, 44], [-60, 280, 66]] },
  ],
};

// ==================== The lakes of the Sahara: three lakes with palms and reeds between giant golden dunes with sharp crests, one of them red, a stony flat with black broken edges, two dark tents and a white well house ====================
// Dunes with sharp winding crests. One across the picture: [u, where its crest is, height, where its front ends, where its back ends]…; one that runs away from the viewer: [v, crest, height, left foot, right foot]….
// Where a crest across the picture goes away to the right its front lies in the shade, where it comes nearer in the light.
const SH_ACROSS = [
  [[-470, 330, 26, 200, 420], [-420, 334, 46, 190, 430], [-370, 310, 60, 170, 420], [-320, 272, 62, 150, 400], [-270, 226, 54, 130, 350], [-226, 200, 44, 120, 320], [-184, 200, 42, 124, 316], [-140, 226, 48, 134, 330], [-92, 284, 64, 146, 380], [-40, 306, 78, 150, 410], [6, 274, 80, 140, 390], [48, 218, 64, 126, 340], [92, 200, 52, 122, 310], [136, 236, 56, 124, 340], [178, 282, 66, 130, 380], [222, 266, 62, 126, 370], [268, 206, 46, 100, 310], [318, 180, 34, 84, 290], [370, 210, 30, 90, 300], [430, 240, 10, 130, 310]],
  [[-150, 50, 2, 30, 70], [-112, 42, 8, 14, 72], [-72, 56, 9, 18, 76], [-24, 34, 10, 8, 68], [24, 66, 16, 26, 100], [58, 60, 12, 24, 84], [90, 32, 8, 10, 62], [132, 46, 9, 16, 64], [180, 80, 18, 22, 124], [222, 72, 26, 14, 140], [262, 24, 20, -24, 100], [320, 0, 8, -50, 60]],
  [[-280, -122, 10, -190, -70], [-170, -106, 13, -180, -62], [-80, -116, 11, -174, -66], [10, -92, 12, -160, -58], [90, -112, 12, -172, -66], [170, -98, 15, -170, -60], [280, -120, 12, -190, -70]],
], SH_AWAY = [
  [[-140, -196, 4, -260, -160], [-100, -172, 11, -250, -132], [-60, -166, 17, -240, -124], [-20, -186, 21, -260, -134], [20, -190, 24, -270, -138], [56, -164, 27, -250, -122], [90, -132, 31, -230, -104], [126, -130, 36, -220, -98], [160, -156, 40, -240, -100], [200, -184, 44, -270, -100], [240, -190, 40, -280, -110]],
  [[104, 10, 2, -30, 34], [126, 16, 8, -50, 44], [150, 2, 18, -70, 42], [176, -20, 32, -100, 34], [204, -16, 47, -110, 52], [234, 6, 64, -110, 84], [272, 8, 78, -110, 96]],
  [[56, 262, 5, 210, 290], [86, 244, 14, 180, 284], [116, 224, 25, 160, 272], [146, 228, 36, 160, 284], [180, 250, 47, 170, 316], [226, 252, 56, 170, 330], [262, 226, 60, 150, 320]],
];
const shRidge = K => { const lo = K[0][0], hi = K.at(-1)[0], n = Math.round((hi - lo) / 3), T = []; let i = 0; for (let j = 0; j <= n; j++) { const s = lo + (hi - lo) * j / n; while (i < K.length - 2 && s > K[i + 1][0]) i++; const a = K[max(0, i - 1)], b = K[i], c = K[i + 1], d = K[min(K.length - 1, i + 2)], t = (s - b[0]) / (c[0] - b[0]); T.push([1, 2, 3, 4].map(m => { const x = (c[m] - a[m]) / (c[0] - a[0]) * (c[0] - b[0]), y = (d[m] - b[m]) / (d[0] - b[0]) * (c[0] - b[0]); return b[m] + t * x + t * t * (3 * (c[m] - b[m]) - 2 * x - y) + t ** 3 * (2 * (b[m] - c[m]) + x + y); })); }
  return (s, x) => { const q = clamp((s - lo) / (hi - lo), 0, 1) * n, j = min(n - 1, Math.floor(q)), f = q - j, A = T[j], B = T[j + 1], g = m => A[m] + (B[m] - A[m]) * f, c = g(0), t = x < c ? (x - g(2)) / (c - g(2)) : (g(3) - x) / (g(3) - c); return t <= 0 ? 0 : g(1) * t ** 1.22 * smooth(-26, 0, min(s - lo, hi - s)); }; };
const shDune = lazy(() => { const F = [...SH_ACROSS.map(shRidge).map(f => (u, v) => f(u, v)), ...SH_AWAY.map(shRidge).map(f => (u, v) => f(v, u))]; return (u, v) => { const a = u + 2.5 * noise(u / 30, v / 30, 1321), b = v + 2.5 * noise(u / 30, v / 30, 1322); let h = 0; for (const f of F) h = max(h, f(a, b)); return h; }; });
const SH_LAKES = [[-54, -24, 47, 25, 4], [-58, 96, 40, 17, -4], [118, 86, 46, 19, 8]], SH_RINGS = SH_LAKES.map(([u, v, a, b, t], i) => oval(u, v, a, b, 22, t).map(([x, y], j) => [x + 3 * Math.sin(j * 1.9 + i), y + 2 * Math.cos(j * 2.3 + i)])), shLake = lazy(() => { const F = SH_RINGS.map(outline); return (u, v) => min(...F.map(f => f(u, v))); });
const SH_FLAT = outline([[52, -34], [66, -14], [92, 0], [128, 8], [164, 4], [186, -14], [182, -36], [160, -52], [126, -58], [88, -56], [64, -50]]), shFlat = (u, v) => -SH_FLAT(u, v) + 3.5 * noise(u / 10, v / 10, 1322) + 1.5 * noise(u / 4.5, v / 4.5, 1323);
const SAHARA = {
  id: 'sahara', pic: 'af-nat-sahara', name: 'the lakes of the Sahara', at: [26.5, 12.6], bearing: 310, rim: [[0, 0, 190], [-90, 70, 170], [90, 70, 170], [0, 140, 150], [0, 210, 160], [-170, 150, 170], [170, 150, 170], [-250, 250, 130], [250, 230, 130]], fade: 44, wob: 8, drain: true, instead: 340, clear: [[0, 0, 300], [0, 220, 300]],
  top(u, v) { const l = shLake(u, v), k = smooth(3, 34, l), d = shFlat(u, v), base = 7.4 + 0.5 * noise(u / 40, v / 40, 1320); let h = base + shDune(u, v) * k; if (d > -9) { const q = smooth(-9, 0, d); h = mix(h, 7.6 + 0.4 * noise(u / 9, v / 9, 1324) + (d > 0 ? 6.5 * smooth(0, 3.2, d) : 0), q); } return h; },
  look(u, v, o) { bare(o); o.biome = 'desert'; const l = shLake(u, v), d = shFlat(u, v); if (d > -1.5 && d < 5.5) { paint(o, 'basalt', 1); o.col = [0.33, 0.25, 0.23]; return; } if (d >= 5.5) { o.col = [0.88, 0.72, 0.46]; return; } if (l < 5 && near(u, v, ...SH_LAKES[2].slice(0, 2)) < 64) { o.water = 'saltlake'; o.w = 1; if (l < -2) return; } if (l < 11) { o.col = [0.36, 0.52, 0.24]; paint(o, 'lawn', 0.45); return; } const g = (shDune(u + 3, v) - shDune(u - 3, v)) / 6, q = (shDune(u, v + 3) - shDune(u, v - 3)) / 6, k = smooth(0.06, 0.24, q * 0.20 - g * 0.94); paint(o, 'erg', 1); o.w = k * smooth(11, 30, l); o.col = [0.94, 0.77, 0.45].map((c, i) => mix(c, [0.76, 0.52, 0.36][i], k)); },
  lakes: SH_RINGS.map((ring, i) => ({ n: ['Umm al-Maa', 'Gabraoun', 'the red lake'][i], ring, level: 6.2 })), water: 'deep', kind: 0.8,
  things: [['sah_tent_a', 104, -14, 10, { sink: 0.2, room: 0 }], ['sah_tent_b', 126, -10, -14, { sink: 0.2, room: 0 }], ['sah_well', 148, -16, 0, { sink: 0.2, room: 0, size: 1.1 }], ...spot(['lava_rock'], [[52, -52, 1.2], [44, -40, 0.8], [70, -62, 1], [96, -68, 1.3], [124, -70, 1], [150, -64, 1.5], [178, -50, 1.1], [40, -28, 0.6], [110, -78, 0.7], [-120, -70, 0.8], [58, 0, 0.7]]).map(([k, u, v, z, t]) => [k, u, v, t, { size: z, sink: 0.5, tint: '#7a5a50', room: 0 }])],
  // two rings of palms close round each lake: tall ones at the back and at the sides, few and small ones in front, so that the water shows
  build({ set, r }) { SH_LAKES.forEach(([a, b, x, y, t], n) => { for (const [o, gap, z] of [[4.5, 5.2, 1], [10, 6.4, 1.12]]) along([...oval(a, b, x + o, y + o, 40, t), at([a, b, t], x + o)], gap).forEach(([u, v]) => { const front = v < b - y * 0.25; if (front && r() < (n ? (o > 6 ? 0.95 : 0.72) : o > 6 ? 0.72 : 0.45)) return; set('tree_date', u + 2 * r() - 1, v + 2 * r() - 1, 360 * r(), { size: z * (front ? 0.6 : 0.84) + 0.28 * r(), sink: 0.1, room: 0, tint: ['#a8bf86', '#94b07c', '#bccb8e'][Math.floor(r() * 3)] }); }); }); },
  trees: [],
  plant: [[5200, (u, v, h, rise, w) => { const l = shLake(u, v); return l > 0.5 && l < 12 ? sow(w, 0.95, [[0.46, 'tree_reeds'], [0.46, 'tree_shrub'], [0.08, 'tree_date']], 0.9) : l > 16 && shFlat(u, v) < -6 && rise < 0.3 ? sow(w, 0.012, [[1, 'tree_scrub']], 0.7) : null; }]],
  fly: [
    { name: 'from lake to lake between the dunes', kind: 'between', room: 12, way: [[-190, -150, 60], [-130, -86, 46], [-84, -40, 30], [-50, -6, 27], [-26, 38, 36], [14, 74, 45], [62, 90, 40], [110, 84, 31], [156, 58, 36], [196, 14, 48], [230, -44, 62]] },
  ],
};

// Heights of the flying lines are counted from the sea's zero here.
const dryTrees = p => { const W = [...(p.rivers || []).map(r => river(r.p)), ...(p.lakes || []).map(l => ringAt(l.ring))]; return p.trees.filter(([, u, v]) => W.every(f => f(u, v) > 1.5)); };   // no tree of a row stands in the place's own water
export default [CAIRO, ALEXANDRIA, NILEFARMS, SIWA, WHITEDESERT, PYRAMIDS, ABUSIMBEL, KARNAK, MEROE, SUEZ, REDSEA, SAHARA].map(p => ({ ...p, trees: dryTrees(p), fly: p.fly.map(l => ({ sea: true, ...l })) }));
