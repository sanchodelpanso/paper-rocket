// Ten places in Southern Africa: Cape Town, Johannesburg, a Ndebele village, the Bloukrans arch, the bridge of Maputo, Chapman's Peak, Sani Pass, the wine lands, the Drakensberg amphitheatre, the Cape of Good Hope.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, smooth } from './shape.js';
import { houseFits } from './houses.js';
import { Net, Relief, shards } from '../ridges.js';

const SEA = -1.6, RAD = Math.PI / 180, { min, max, abs, hypot } = Math;
// ---- Tools (most of them as in nasouth.js and naeast.js)
const lazy = make => { let f = null; return (u, v) => (f ||= make())(u, v); };
const near = (u, v, a, b) => hypot(u - a, v - b);
const every = (s, f) => { const M = new Map(); return (u, v) => { const a = Math.round(u / s), b = Math.round(v / s), k = a * 8192 + b; let x = M.get(k); if (x === undefined) M.set(k, x = f(a * s, b * s)); return x; }; };   // f remembered on a lattice of s metres, for slow questions that are asked often
const lump = (u, v, a, b, ra, rb, h, p = 1.5) => { const d = ((u - a) / ra) ** 2 + ((v - b) / rb) ** 2; return d >= 1 ? 0 : h * (1 - d) ** p; };   // a soft hill
const outline = P => ringAt(curve(P.flatMap((a, i) => { const b = P[(i + 1) % P.length], n = max(1, Math.round(hypot(b[0] - a[0], b[1] - a[1]) / 44)); return Array.from({ length: n }, (_, k) => [mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]); }), 6, true).map(q => [q[0], q[1]]));   // long sides are cut up first, or the curve swings out beside them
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
const HALF = { main: 4.6, major: 3.9, minor: 3.1, lane: 0.6 };   // lane: only a gap between two rows of houses, no street is drawn there
function fill(set, r, up, streets, kinds, { keep = () => true, voids = [], tints, sizes = [0.9, 1.02], gap = [0, 0.5], back = [0.1, 0.5], half, fall = 2.4, sink = 0.3, trees, share = 1, sides = [1, -1], h: level, B = [] } = {}) {
  const S = streets.map(q => ({ p: q.p || q, h: half ?? HALF[q.cls] ?? 3.1 })).map(q => ({ ...q, f: lineAt(q.p.map(a => [a[0], a[1]])), u0: min(...q.p.map(a => a[0])) - q.h, u1: max(...q.p.map(a => a[0])) + q.h, v0: min(...q.p.map(a => a[1])) - q.h, v1: max(...q.p.map(a => a[1])) + q.h })); let last = '';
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
function grid(a, b, t, du, dv, wide, deep, keep, { wob = 5, seed = 1, cls = ['major', 'minor'], least = 34, lanes = false } = {}) {   // lanes: instead of the streets the lines halfway between them
  const out = [], c = Math.cos(t * RAD), s = Math.sin(t * RAD), on = (x, y) => { const u = a + x * c - y * s, v = b + x * s + y * c; return [u + wob * noise(u / 60, v / 60, seed), v + wob * noise(u / 60, v / 60, seed + 1)]; };
  const run = (P, k) => { let q = []; const end = () => { let l = 0; for (let i = 1; i < q.length; i++) l += hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (l >= least) out.push({ p: q, cls: k }); q = []; }; for (const e of P) keep(...e) ? q.push(e) : end(); end(); };
  const N = (w, d) => Array.from({ length: 2 * Math.floor(w / d / 2) + 1 }, (_, i) => (i - Math.floor(w / d / 2)) * d);
  if (lanes) { N(deep, dv).forEach(y => run(N(wide + 8, 8).map(x => on(x, y + dv / 2)), 'lane')); return out; }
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
const mix3 = (a, b, t) => a.map((x, i) => mix(x, b[i], clamp(t, 0, 1)));
function xy2(L) { return L.map(q => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]); }
function nearLine(L) { const F = L.map(p => lineAt(p)); return (u, v) => { let d = 1e9; for (const f of F) d = min(d, f(u, v)); return d; }; }   // metres to the nearest of several lines

// ==================================================================== Cape Town
// Seen from the north-west over Table Bay, as in the picture: the bowl of the city, the harbour, on the right the stadium and the flats by the sea, behind it all Table Mountain with its two guards.
// Mission 2 catches its second kite at (6, 45), 110 m up, and flies on to the left at v 45 … 70: nothing there is higher than 60 m.
const ctLand = outline([[-470, -90], [-330, -84], [-250, -76], [-190, -73], [-150, -76], [-112, -70], [-78, -58], [-52, -45], [-36, -28], [-22, -17], [8, -8], [46, -5], [66, -10], [92, -13], [116, 4], [146, 30], [182, 58], [206, 88], [204, 120], [212, 156], [230, 200], [250, 260], [262, 430], [-470, 430]]);
const ctDock = outline([[-34, -34], [-18, -22], [-11, -4], [-9, 10], [2, 20], [4, 36], [-12, 42], [-24, 40], [-34, 52], [-44, 66], [-74, 76], [-112, 74], [-114, 62], [-84, 50], [-66, 36], [-57, 14], [-50, -10], [-42, -26]]), ctMole = quadRing([-37, 24, 34, 13, 10]), ctMoleAt = ringAt(ctMole);
const ctMarina = outline([[58, -14], [94, -17], [98, 0], [84, 9], [64, 8], [56, -2]]);
const ctShore = (u, v) => { const a = -ctLand(u, v), b = Math.min(ctDock(u, v), ctMarina(u, v)); return max(min(a, b), -ctMoleAt(u, v)); };   // metres inland
const ctWall = (u, v) => min(ctDock(u, v), ctMarina(u, v)) < 9;                                         // quays instead of beaches
const ctTable = inside([[-250, 264], [-236, 244], [-196, 238], [-150, 243], [-104, 236], [-60, 241], [-18, 236], [24, 239], [50, 243], [70, 257], [80, 284], [78, 330], [62, 392], [0, 402], [-90, 404], [-200, 398], [-238, 340], [-250, 300]]);
const ctApos = range(73, 12, [[[78, 292, 92], [112, 298, 80], [146, 300, 70], [184, 302, 52], [216, 300, 36]]], [], { face: 1.1, flare: 0.5 }, 2);   // the lower mountains that go on behind it to the right
const ctRib = (u, v) => 1 - abs(2 * step(u / 21 + 0.35 * noise(u / 30, v / 40, 5) + 0.012 * v, 1) - 1);   // gullies that run down the slopes
function capetown(u, v) {
  const s = ctShore(u, v), q = ctWall(u, v);
  if (s < 0) return q ? quay(s, 1.4) : clear(-s, 26, 8, 1.6);
  const bowl = 1.6 + 5 * smooth(20, 90, v) + 12 * smooth(80, 170, v) + 16 * smooth(150, 215, v) - 0.03 * max(0, u - 60) * smooth(90, 160, v);
  let h = q ? quay(s, max(1.4, min(bowl, 1.4 + 0.2 * max(0, s - 6)))) : beach(s, max(1.8, min(bowl, 1.8 + 0.22 * s)), 7, 10);
  h += lump(u, v, -150, -18, 92, 56, 21, 1.3) * smooth(0, 26, s) + lump(u, v, -62, -30, 26, 24, 4.5) * smooth(0, 10, s) + lump(u, v, -240, 0, 100, 90, 22, 1.4) * smooth(0, 26, s);
  // Signal Hill, a long green back, and the Lion's Head with its cap of rock
  const c = near(u, v, 112, 178), lion = 95 - 1.05 * c - 14 * smooth(5, 15, c) + 6 * smooth(20, 90, c) * ctRib(v, u), sig = way([[60, 92], [84, 98], [106, 118], [114, 150]], 0), sd = ctSignal(u, v);
  h = max(h, lion, sd < 58 ? 8 + 46 * (1 - smooth(0, 58, sd)) ** 1.25 - 10 * smooth(-10, 34, 60 - u + (100 - v) * 0.2) + 2.2 * ctRib(v, u) * smooth(4, 24, sd) : 0);
  // Table Mountain: a green skirt with ribs, a grey wall in two steps with folds in it, and one long level top (the back falls away as a green slope)
  const g = 0.5 + (ctRib(u, v) - 0.5) * smooth(-236, -206, u) * smooth(66, 40, u), d = ctTable(u, v) + 4 * g - 2;
  if (d > -95) h = max(h, d < 0 ? 14 + 40 * (1 - smooth(0, 95, -d)) ** 1.35 + 5 * ctRib(u + 6, v) * smooth(-50, -12, d) * smooth(0, -8, d) : min(54 + 38 * smooth(0, 5, d) + 4 * smooth(5, 10, d) + 22 * smooth(10, 15, d), 118 - 0.95 * max(0, v - 277)));
  return max(h, ctDevil(u, v), ctApos(u, v));
}
// Devil's Peak: a broad green mountain with ribs and a blunt head of rock
const ctDev = [-262, 184], ctDevil = (u, v) => { const x = (u - ctDev[0]) / (u > ctDev[0] ? 1.12 : 0.92), y = v - ctDev[1], c = hypot(x, y); if (c > 130) return -40; const a = Math.atan2(y, x), rib = 1 - abs(2 * step(a / (2 * Math.PI) * 9 + 0.5 * noise(u / 30, v / 30, 74), 1) - 1); return max(94 - 0.74 * c + 16 * (1 - smooth(8, 16, c)) - 5 * smooth(16, 26, c), min(83, 96 - 0.92 * near(u, v, -224, 200))) + 10 * (rib - 0.4) * smooth(12, 44, c) * smooth(130, 70, c); };
const ctSignal = lineAt(curve([[58, 96], [82, 100], [104, 118], [114, 152]], 6));
const ctKeep = every(1.5, (u, v) => ctShore(u, v) > 5 && capetown(u, v) < 50), CT_STAD = [92, 34, 62, 54, 0], ctMid = [-37, 24];
const CT_COAST = curve([[-46, 12], [-38, 34], [-46, 50], [-30, 62], [2, 56], [22, 42], [40, 18], [58, 14], [84, 14], [112, 12], [134, 32], [170, 62], [194, 92], [192, 124], [200, 158]], 7).map(q => [q[0], q[1]]);
const CT_HILL = [[[-196, -44], [-172, -30], [-146, -28], [-120, -36], [-96, -42], [-76, -34], [-70, -14], [-62, 4], [-46, 12]], [[-196, -10], [-172, -8], [-146, -10], [-122, -14], [-96, -20], [-70, -14]], [[-146, -28], [-146, -10], [-150, 14], [-128, 34], [-96, 34]], [[-196, -44], [-196, -10], [-190, 20], [-150, 14]], [[-121, -35], [-122, -14], [-126, 8], [-128, 34]], [[-172, -30], [-172, -8], [-170, 17]], [[-190, 20], [-176, 34], [-152, 40], [-128, 34]]].map(L => curve(L, 7).map(q => [q[0], q[1]]));
const ctBowl = (u, v) => u > -152 && u < 60 && v > 66 && ctKeep(u, v) && ctSignal(u, v) > 26, ctSea = (u, v) => u > 56 && v > 46 && ctKeep(u, v) && ctSignal(u, v) > 22 && near(u, v, 112, 178) > 44 && !(u > 116 && v < 110 && ctShore(u, v) < 70), ctFoot = (u, v) => u < -152 && v > 52 && ctKeep(u, v) && ctDevil(u, v) < 30;
const CT_GRIDS = [[-46, 134, -4, 56, 31.5, 216, 190, ctBowl, 71], [128, 96, 40, 50, 31.5, 260, 190, ctSea, 75], [-190, 100, 10, 52, 31.5, 110, 130, ctFoot, 77]], ctGrid = lanes => CT_GRIDS.flatMap(([a, b, t, du, dv, w, d, keep, seed]) => grid(a, b, t, du, dv, w, d, keep, { seed, wob: 6, lanes, least: lanes ? 14 : 34 })), CT_GRID = ctGrid(false), CT_LANES = ctGrid(true);   // four rows of houses from street to street
const CT_STREETS = [{ p: CT_COAST, cls: 'main' }, { p: curve([[-30, 62], [-34, 90], [-40, 130], [-46, 176], [-60, 196]], 8).map(q => [q[0], q[1]]), cls: 'main', open: true }, { p: curve([[40, 18], [44, 46], [48, 76], [56, 88], [84, 78], [118, 82], [150, 108], [172, 130], [192, 124]], 8).map(q => [q[0], q[1]]), cls: 'major' }, { p: curve([[-196, 60], [-160, 62], [-120, 86], [-80, 84], [-34, 90], [10, 78], [48, 76]], 8).map(q => [q[0], q[1]]), cls: 'major', open: true }, ...CT_HILL.map(p => ({ p, cls: 'minor' })), ...CT_GRID];
const CAPETOWN = {
  id: 'capetown', pic: 'af-capetown', name: 'Cape Town', at: [-33.7, 18.3], bearing: 150, rim: [[0, 70, 226], [-120, 70, 190], [60, 90, 186], [-170, 150, 215], [60, 150, 220], [-130, -60, 160], [40, -60, 170]], fade: 60, wild: 0, dry: true, clear: [], cap: 0, kind: 0.5,
  top: capetown,
  look(u, v, o) {
    const s = ctShore(u, v), h = s > 0 ? capetown(u, v) : 0; bare(o); o.tone = 1; o.snow = 400; o.floor = 20;
    if (s < 0) { if (ctWall(u, v)) { calm(o); o.water = 'still'; o.w = 0.7; } else if (u < -30 && s > -50) { o.water = 'turquoise'; o.w = 0.7; } return; }
    if (ctWall(u, v) && s < 5) { stone(o); return; }
    const r = min(4, abs(capetown(u + 4, v) - h) + abs(capetown(u, v + 4) - h)); o.col = GRASS;
    if (s < 13 && u < -58) { o.col = SAND; paint(o, 'sand', 0.8); return; }
    if ((h > 46 || ctSignal(u, v) < 26 || near(u, v, 112, 178) < 46 || (u < -152 && ctDevil(u, v) > 14)) && v > 90) { o.col = mix3([0.46, 0.62, 0.27], [0.62, 0.64, 0.34], 0.5 + noise(u / 24, v / 24, 3)); if (h > (ctDevil(u, v) > h - 0.5 ? 66 : v > 284 ? 104 : 50)) paint(o, 'cape'); return; }
    if (quad(u, v, [136, 52, 84, 44, 42]) < 0 || quad(u, v, CT_STAD) < 8) { paint(o, 'lawn'); o.col = [0.55, 0.74, 0.32]; return; }
    if (v < 40 && u < -44) { o.col = [0.50, 0.68, 0.30]; return; }
    paint(o, 'town', 0.55); o.col = [0.66, 0.70, 0.52];
  },
  city: { at: [-10, 100], size: 230, pattern: 'city', style: 'asw_town', streets: CT_STREETS, exact: true, houses: false, keep: ctKeep, door: false },
  things: [
    ...[[-64, -44, 1.5], [-56, -47, 1.1], [-48, -46, 1.3], [-42, -40, 1.2], [-40, -32, 1], [-70, -50, 1.2], [-46, -54, 0.9], [-60, -56, 0.8], [-34, -36, 0.8], [-112, -66, 2], [-103, -68, 1.2], [-118, -72, 1], [-134, -68, 0.9], [-126, -84, 1.3], [-108, -80, 1.1], [-38, -48, 0.7]].map(([u, v, z], i) => [i % 3 ? 'rock_granite_b' : 'rock_granite_a', u, v, i * 67, { size: z * (i % 3 ? 1.3 : 0.9), sink: 0.9, room: 0 }]),
    ['cpt_stadium', CT_STAD[0], CT_STAD[1], 10, { sink: 0.3, room: 0 }], ['cpt_light', -54, -36, 20, { sink: 0.2, room: 0 }], ['cpt_clock', -60, 6, -30, { sink: 0.2 }], ['cpt_warehouse', -38, 24, 10, { sink: 0.2, size: 0.9 }], ['cpt_warehouse', -80, 38, 38, { sink: 0.2, size: 0.95 }],
    ['cpt_mall', 22, 8, 12, { sink: 0.2, size: 0.95 }], ['crane_port', -92, 80, 190, { size: 0.8, room: 0 }], ['crane_port', -116, 80, 178, { size: 0.8, room: 0 }], ['containers', -100, 92, 6, {}], ['containers', -126, 90, 0, {}],
    ...boats('ship_container', [-92, 65, 174, 0.62]), ...boats('ship_schooner', [-30, -2, 60, 0.8]), ...boats('yacht', [-16, 28, 60, 0.7], [66, -6, 80, 0.55], [74, -7, 82, 0.55], [82, -8, 84, 0.55], [90, -8, 80, 0.5], [70, 2, 84, 0.5], [80, 2, 86, 0.5]), ...boats(['boat_fish_a', 'boat_fish_b'], [-48, 2, 70, 0.9], [-54, 44, 150, 0.9], [-20, 14, 20, 0.8], [-70, 60, 165, 1]),
    ['pier', 78, -3, 90, { h: 'water', sink: 0, size: 0.7, room: 0 }], ['yacht', 40, -60, 30, { h: 'water', sink: 0, size: 0.8, room: 0 }], ['ship_schooner', -4, -88, 160, { h: 'water', sink: 0, size: 0.9, room: 0 }],
  ],
  build({ set, up, r }) {
    const V = [[-60, 6, 9, 9], [...ctMid, 40, 18, 10], [-80, 38, 32, 14, 38], [22, 8, 46, 24, 12], CT_STAD, [136, 52, 84, 44, 42], [-54, -36, 26, 24], [-108, 90, 50, 18]], B = [];
    const put = (kind, u, v, t, z = 1) => { set(kind, u, v, t, { sink: 0.3, size: z, room: 0.5 }); V.push([u, v, 16 * z, 14 * z, t]); };
    for (const q of [['cpt_tower_a', -14, 104, 4, 1], ['cpt_tower_b', -52, 100, -4, 0.95], ['cpt_tower_c', 4, 118, -4, 1], ['cpt_tower_d', -74, 102, -4, 0.95], ['cpt_tower_c', -28, 126, -4, 1.1], ['cpt_tower_b', 14, 98, 6, 0.8], ['cpt_tower_d', -60, 126, 86, 0.8], ['jhb_tower_e', -86, 124, -4, 0.9], ['jhb_tower_f', -4, 142, -4, 0.8], ['jhb_tower_e', 28, 114, 0, 0.8]]) put(...q);
    const C = { voids: V, B, tints: ['#ffffff', '#fbf3e4', '#f6ecd8', '#f3e2cf', '#ffffff'] }, inland = every(1.5, (u, v) => ctShore(u, v) > 9), keep = (u, v) => ctKeep(u, v) && inland(u, v);
    row(set, beside(CT_COAST.slice(-24), -9).filter((_, i) => i % 2 === 0), [['cpt_flats_a', 15, 10], ['cpt_flats_b', 12, 11]], { gap: [4, 9], r, sizes: [0.62, 0.8], sink: 0.4, skip: [[112, 178, 30]] });
    fill(set, r, up, CT_HILL, [['cpt_bokaap_a', 7.8, 10.3], ['cpt_bokaap_b', 7.8, 10.3], ['cpt_bokaap_c', 14.6, 10.1]], { ...C, tints: ['#f07fae', '#f5c93f', '#58c6d2', '#7cc65a', '#f08a4a', '#e8674e', '#9a86dc', '#ffe08a', '#6fb0ea'], gap: [0.4, 1.6], fall: 4, sink: 0.4, keep, sizes: [0.86, 1.0] });
    fill(set, r, up, CT_HILL, [['cpt_bokaap_a', 7.8, 10.3], ['cpt_bokaap_b', 7.8, 10.3]], { ...C, tints: ['#f07fae', '#f5c93f', '#58c6d2', '#7cc65a', '#f08a4a', '#e8674e', '#9a86dc', '#ffe08a', '#6fb0ea'], gap: [0.3, 1], fall: 4, sink: 0.4, keep, sizes: [0.62, 0.76], trees: ['tree_oak', 'tree_cypress'] });
    const inner = (u, v) => keep(u, v) && v < 128 && u > -110 && u < 50;
    fill(set, r, up, CT_STREETS, [['cpt_tower_c', 13.4, 11.4], ['jhb_tower_e', 15.4, 12.4], ['cpt_flats_b', 12, 11.5], ['cpt_warehouse', 31, 11.4], ['mpt_house_b', 14.4, 11.5], ['cpt_house_c', 21.2, 8.2]], { ...C, keep: inner, sizes: [0.6, 0.74], gap: [0.5, 2.5], fall: 3 });
    const slope = (u, v) => keep(u, v) && !(u < -44 && u > -152 && v < 62), H = [['cpt_house_a', 10.2, 9.1], ['cpt_house_b', 9.2, 7.8], ['cpt_house_a', 10.2, 9.1], ['cpt_house_b', 9.2, 7.8], ['cpt_house_c', 21.2, 8]];
    const all = [...CT_STREETS, ...CT_LANES]; fill(set, r, up, all, H, { ...C, keep: slope, sizes: [0.6, 0.7], gap: [0.1, 0.7], back: [0, 0.2], fall: 6, sink: 0.4 });
    fill(set, r, up, all, H.slice(0, 2), { ...C, keep: slope, sizes: [0.46, 0.56], gap: [0.1, 0.6], back: [0, 0.2], fall: 5, sink: 0.4 });
    for (const { p } of all) for (const o of [5, -5]) for (const [u, v] of along(beside(p, o), 13, 6)) if (r() < 0.5 && slope(u, v) && !B.some(b => near(u, v, b.u, b.v) < b.R + 1) && !V.some(q => quad(u, v, q) < 1)) set(r() < 0.6 ? 'tree_oak' : 'tree_umbrella', u, v, 360 * r(), { size: 0.5 + 0.2 * r(), room: 0 });
  },
  trees: [...spot(['tree_cypress', 'tree_oak', 'tree_shrub', 'tree_umbrella'], [[-160, -58], [-140, -56], [-128, -58], [-104, -52], [-90, -50], [-86, -46], [-70, -46], [-66, -28], [-178, -56], [-206, -58], [-210, -30], [-184, 6], [-168, 24], [-110, 14], [-90, 10], [-84, 22]], 0.7, 1.1), ...rowOf(['tree_palm'], beside(CT_COAST.slice(12, 60), -6), 15, 0.7, 0.9)],
  plant: [[1500, (u, v, h, rise, w) => { const s = ctShore(u, v); if (s < 14 || rise > 0.9 || h > 84) return null; if (h > 28 && v > 90) return sow(w, h < 62 ? 0.2 : 0.05, [[0.45, 'tree_shrub'], [0.2, 'tree_umbrella'], [0.2, 'tree_heather'], [0.15, 'tree_boulders']], 0.8); if (u < -44 && v < 50) return sow(w, 0.12, [[0.5, 'tree_shrub'], [0.3, 'tree_oak'], [0.2, 'tree_cypress']], 0.8); return quad(u, v, [136, 52, 84, 44, 42]) < -3 ? sow(w, 0.12, [[0.6, 'tree_oak'], [0.4, 'tree_shrub']], 0.7) : null; }]],
fly: [{ name: 'Round the Lion’s Head, close under Table Mountain', kind: 'round', sea: true, room: 9, way: [[-6, -150, 58], [10, -80, 56], [30, -10, 60], [42, 60, 68], [47, 114, 72], [54, 164, 72], [74, 208, 72], [110, 236, 71], [156, 240, 66], [200, 222, 58], [238, 184, 48]] }],
};

// ==================================================================== Johannesburg
// The skyline round the hollow tower, the wide yard of rails with the white bridge across it, the painted cooling towers, mine dumps, and everywhere streets under violet jacarandas.
const JB = 8.4, JB_LOW = 1.2, JB_T = 60, jbRail = lineAt(curve([[-300, 168, 13], [-230, 120, 14], [-160, 74, 17], [-110, 44, 23], [-60, 18, 30], [5, -13, 33], [60, -42, 29], [110, -66, 22], [160, -92, 16], [230, -126, 13], [300, -160, 12]], 7));
const JB_BR = [5, -12, JB_T], jbEnd = x => at(JB_BR, x), jbDumpA = outline([[92, 152], [114, 138], [146, 134], [170, 146], [166, 168], [130, 180], [98, 172]]), jbDumpB = outline([[158, 96], [180, 86], [204, 90], [218, 108], [204, 126], [174, 128], [156, 114]]);
const jbRamps = [shelf([[...jbEnd(82), 13], [...jbEnd(96), 12.7], [...jbEnd(118), 10.6], [...jbEnd(142), JB]]), shelf([[...jbEnd(-82), 13], [...jbEnd(-96), 12.7], [...jbEnd(-118), 10.6], [...jbEnd(-142), JB]])];
function johannesburg(u, v) {
  const r = hypot(u, v * 0.95), d = jbRail(u, v), f = (D, H) => (D < -9 ? H : D < 0 ? H * smooth(1, -9, D) : 0);
  let h = JB + 0.3 * noise(u / 40, v / 40, 3) + (9 + 7 * noise(u / 70, v / 70, 21)) * smooth(196, 262, r) * smooth(-60, 90, v); h = mix(JB_LOW, h, smooth(0, 7, d));
  for (const g of jbRamps) h = max(h, g(u, v, 0, 5.4, 7));
  const w = 1.4 * noise(u / 9, v / 16, 5), a = jbDumpA(u, v) + w, b = jbDumpB(u, v) + w; return h + f(a, 24 + 0.03 * (u - 128)) + f(b, 19) ;
}
const JB_POND = oval(-184, -50, 16, 11, 16, 14), JB_DAM = oval(107, -207, 18, 9, 16, 0);   // the dam: a brook of the world comes to the rim there
const jbDump = (u, v) => min(jbDumpA(u, v), jbDumpB(u, v)), jbFree = (u, v) => jbRail(u, v) > 5 && jbDump(u, v) > 10 && near(u, v, -128, -12) > 42 && near(u, v, -190, -51) > 26 && near(u, v, 107, -207) > 25;
const jbSide = (u, v) => jbRamps.every(g => (g(u, v, 0), g.d > 9 || (g(u, v, 0) < JB + 0.5)));   // streets end beside the ramps of the bridge, not under them
const jbCore = (u, v) => u > -140 && u < 142 && v > 52 - 0.42 * u && v < 184 && !(u > 60 && v < 74);
const JB_GRID = [...grid(-10, -96, -28, 52, 26, 440, 208, (u, v) => v < 60 && jbFree(u, v) && jbRail(u, v) > 5 && v < -0.46 * u - 26 && jbSide(u, v) && hypot(u, v) < 222, { seed: 81, wob: 3, least: 34 }),
  ...grid(0, 118, 0, 36, 36, 300, 160, (u, v) => jbCore(u, v) && jbFree(u, v), { seed: 83, wob: 2 }), ...grid(130, 40, -28, 52, 26, 420, 240, (u, v) => u > -84 && !jbCore(u, v) && jbFree(u, v) && v > -0.46 * u + 14 && jbSide(u, v) && v < 118 && hypot(u, v) < 228, { seed: 85, wob: 3, least: 34 })];
const JB_MAIN = [curve([jbEnd(-142), [-70, -148], [-88, -174], [-126, -196], [-190, -216], [-270, -236], [-340, -250]], 8), curve([jbEnd(142), [88, 128], [94, 150], [80, 180], [72, 226]], 8), curve([[62, 74], [104, 62], [150, 44], [196, 24], [216, 15]], 8), curve([[-70, -148], [-20, -160], [40, -168], [96, -184]], 8)].map(xy2);
const JB_STREETS = [...JB_MAIN.map((p, i) => ({ p, cls: i < 2 ? 'main' : 'major', open: true })), ...JB_GRID];
const JB_TOWERS = [['jhb_ponte', 42, 88, 0, 1.24], ['jhb_mast', -34, 158, 0, 1], ['jhb_tower_b', -74, 118, 6, 1.02], ['jhb_tower_a', 6, 132, 0, 1], ['jhb_tower_d', 94, 118, 0, 1], ['jhb_tower_a', -18, 100, 0, 0.8], ['jhb_tower_c', 118, 92, 0, 0.8], ['cpt_tower_b', -118, 132, 0, 0.95], ['jhb_tower_f', -52, 80, 0, 0.9], ['jhb_tower_f', 68, 140, 0, 0.9], ['jhb_tower_e', -92, 92, 0, 1], ['cpt_tower_c', -52, 136, 0, 1.05], ['jhb_tower_e', 20, 166, 0, 1.2]];
const JOBURG = {
  id: 'johannesburg', pic: 'af-johannesburg', name: 'Johannesburg', at: [-26.3, 27.9], bearing: 340, r: 236, fade: 60, wild: 0, drain: true, cap: 0, kind: 0.5, land: johannesburg, plain: true,
  lakes: [{ n: 'the pond where the Vaal River begins', ring: JB_POND, level: 7.6 }, { n: 'a farm dam', ring: JB_DAM, level: 1.4 }], rivers: [{ n: 'the Vaal River', p: [[-198, -52, 7, 7.6, 0], [-211, -55, 7, 7.6, 0], [-226, -59, 7, 7.5, 0]] }],
  look(u, v, o) {
    bare(o); const d = jbRail(u, v), q = jbDump(u, v), n = noise(u / 30, v / 30, 9); o.floor = 60;
    if (q < 3) { o.col = [0.93, 0.82, 0.55]; paint(o, 'sand', 0.5); return; }
    if (d < 7) { o.col = [0.72, 0.64, 0.50]; paint(o, 'gravel', d < -1 ? 0.7 : 0); if (d > -1) o.col = [0.60, 0.68, 0.34]; return; }
    if (jbCore(u, v)) { paint(o, 'town', 0.8); o.col = [0.62, 0.68, 0.46]; return; }
    if (hypot(u, v) > 196) { o.col = n > 0.1 ? [0.80, 0.74, 0.38] : [0.62, 0.70, 0.32]; return; }
    o.col = q < 30 ? [0.74, 0.70, 0.38] : [0.50, 0.66, 0.30];
  },
  city: { at: [0, 0], size: 250, pattern: 'city', style: 'asw_town', streets: JB_STREETS, exact: true, houses: false, keep: jbFree, door: false },
  things: [['jhb_bridge', JB_BR[0], JB_BR[1], JB_T, { h: 5, sink: 0, room: 0 }], ['jhb_cool_a', -150, -28, 10, { sink: 0.3, room: 0 }], ['jhb_cool_b', -112, 4, -20, { sink: 0.3, room: 0 }], ['jhb_mine', 146, 116, 8, { sink: 0.2, room: 0 }], ['jhb_shed', -52, -6, -28, { tint: '#d8604a' }], ['jhb_shed', -36, 34, 152, { tint: '#7ea6b8', size: 0.9 }]],
  build({ set, up, r }) {
    const V = JB_TOWERS.map(([k, u, v, t, z]) => [u, v, (k === 'jhb_ponte' ? 26 : 16) * z, (k === 'jhb_ponte' ? 26 : 15) * z, t]), B = []; for (const [k, u, v, t, z] of JB_TOWERS) set(k, u, v, t, { sink: 0.4, size: z, room: 0.5 });
    V.push([146, 116, 28, 16, 8], [...jbEnd(108), 78, 14, JB_T], [...jbEnd(-108), 78, 14, JB_T]);
    const T = [-20, -12, -4, 4, 12, 20]; T.forEach((o, i) => { const L = beside(xy2(curve([[-150, 69], [-110, 44], [-60, 18], [5, -13], [60, -42], [110, -66]], 7)), o * 0.92); if (i < 2 || i === 4) for (const [u, v, t] of along(L, 12.2, 8 + 17 * i).filter((_, k) => (k + 2 * i) % 8 < 3 && k < 22)) if (jbRail(u, v) < -3) set(i === 0 ? 'train_car' : ['car_freight_a', 'car_freight_b'][i % 2], u, v, t, { sink: -0.3, room: 0 }); });
    const core = (u, v) => jbCore(u, v) && jbFree(u, v), C = { voids: V, B };
    fill(set, r, up, JB_STREETS, [['jhb_tower_e', 15.4, 12.4], ['jhb_tower_f', 18.4, 13.4], ['cpt_flats_b', 12.2, 11.5], ['jhb_tower_e', 15.4, 12.4], ['mpt_house_b', 14.4, 11.5], ['cpt_tower_b', 13.4, 13.4]], { ...C, keep: core, sizes: [0.62, 0.86], gap: [0.6, 2.4], tints: ['#ffffff', '#f3dcc8', '#e9c4a8', '#f6efe2'] });
    fill(set, r, up, JB_STREETS, [['jhb_home_a', 9.9, 8.6], ['jhb_home_b', 9.9, 8.8], ['jhb_home_c', 9.9, 8.6], ['jhb_home_d', 9.9, 9.6], ['jhb_home_e', 9.9, 8.8]], { ...C, keep: (u, v) => jbFree(u, v) && !jbCore(u, v) && hypot(u, v) < 230, sizes: [0.86, 0.96], gap: [0.8, 2.2], back: [0.7, 1.1], sink: 0.2 });
    for (const { p } of JB_STREETS) for (const o of [4.4, -4.4]) for (const [u, v] of along(beside(p, o), 7.6, 4)) { if (r() < 0.9 && jbRail(u, v) > 4 && hypot(u, v) < 224 && jbDump(u, v) > 6 && (!jbCore(u, v) || r() < 0.25) && jbRamps.every(g => (g(u, v, 0), g.d > 7)) && !JB_STREETS.some(q => q.p !== p && q.p.some(e => near(u, v, e[0], e[1]) < 3.6)) && !B.some(b => near(u, v, b.u, b.v) < 3.6)) set('tree_jaca_blue', u, v, 360 * r(), { size: 0.5 + 0.16 * r(), room: 0, sink: 0.2 }); }
  },
  trees: spot(['tree_oak', 'tree_jaca_blue', 'tree_eucalyptus', 'tree_oak'], [[-172, -4], [-168, -56], [-88, 34], [-96, -26], [-132, 34], [-140, -62], [-70, 48], [92, -76], [120, -92], [44, -52], [16, 34], [60, 14], [-20, 48], [84, 190], [190, 176], [228, 134], [240, 82], [176, 200]], 0.8, 1.2),
  plant: [[1600, (u, v, h, rise, w) => { if (hypot(u, v) > 190 && jbDump(u, v) > 5) return sow(w, 0.3, [[0.45, 'tree_shrub'], [0.25, 'tree_oak'], [0.2, 'tree_acacia'], [0.1, 'tree_jaca_blue']], 0.8); return jbFree(u, v) && !jbCore(u, v) && jbRail(u, v) > 8 ? sow(w, 0.12, [[0.6, 'tree_oak'], [0.4, 'tree_shrub']], 0.62) : null; }]],
  paths: [...[-20, -12, -4, 4, 12, 20].map((o, i) => ({ p: beside(xy2(curve([[-196, 98], [-150, 69], [-110, 44], [-60, 18], [5, -13], [60, -42], [110, -66], [172, -98]], 9)), o * 0.92 * 1).map(([u, v]) => { const d = jbRail(u, v); return d > -4 ? [u, v, d] : [u, v, -9]; }).filter(q => q[2] < -4).map(q => [q[0], q[1]]), w: 4, kind: 'rail', lay: true })), { p: xy2(curve([[-330, 184], [-260, 141], [-196, 98], [-150, 69]], 9)), w: 4.4, kind: 'rail', lay: true }, { p: xy2(curve([[110, -66], [172, -98], [240, -131], [330, -176]], 9)), w: 4.4, kind: 'rail', lay: true },
    ...[-1, 1].map(s => ({ p: [jbEnd(84 * s), jbEnd(96 * s), jbEnd(118 * s), jbEnd(142 * s)], w: 8, kind: 'road', lay: true })), { p: JB_MAIN[0].slice(-34), w: 8, kind: 'road', lay: true }],
  fly: [{ name: 'Between the painted cooling towers', kind: 'between', sea: true, way: [[-222, 128, 50], [-190, 74, 40], [-160, 24, 33], [-131, -12, 30], [-102, -52, 32], [-66, -100, 40], [-30, -150, 50]], room: 9 }, { name: 'Under the white bridge', kind: 'under', sea: true, way: [[-190, 90, 40], [-140, 64, 26], [-90, 34, 13], [-44, 10, 9.9], [5, -13, 9.8], [56, -40, 9.9], [104, -64, 14], [150, -86, 27], [200, -110, 40]], room: 8 }],
};

// ==================================================================== The painted village of the Ndebele
const ND = 9, ndHomes = [['a', -20, -52, 12, 2.3], ['c', 34, -80, 16, 2.55], ['b', -72, -20, 8, 2.15], ['c', -40, 16, 6, 2.05], ['a', 98, -32, 14, 2.15], ['c', 104, 18, 10, 2.05], ['b', -56, 60, 0, 1.95], ['a', -6, 58, 4, 1.85], ['b', 54, 70, 2, 1.85], ['c', 106, 66, 6, 1.9]], ndSchool = [42, 8, 8], ndGate = at(ndSchool, 0, -28), ndTank = at(ndSchool, -14, 27);
const ndYards = [...ndHomes.map(([k, u, v, t, z]) => [u, v, (k === 'c' ? 18 : 21) * z, (k === 'c' ? 15 : 18) * z, t]), [...at(ndSchool, 0, -8), 44, 48, 8]], ndYard = (u, v) => { let d = 1e9; for (const q of ndYards) d = min(d, quad(u, v, q)); return d; };
const ND_BEDS = [[92, -96, 30, 16, 14], [100, -72, 28, 16, 14], [142, 44, 28, 16, 8], [34, 104, 26, 14, 0], [150, -40, 24, 18, 14]];
const ND_ROADS = [curve([[-330, -34], [-250, -20], [-190, -14], [-140, -22], [-100, -34], [-74, -60], [-46, -82], [-14, -100], [20, -116], [54, -126], [84, -156], [100, -200], [120, -270], [130, -330]], 8), curve([[-100, -34], [-94, 6], [-94, 40], [-72, 76], [-30, 96], [16, 92], [50, 150], [40, 210], [60, 280], [70, 330]], 8), curve([[-74, -60], [-50, -48], [-38, -30], [-28, -14], [-6, -16], [12, -34], [34, -42], [ndGate[0], ndGate[1] - 8]], 7), curve([[54, -126], [70, -100], [68, -72], [62, -50], [54, -40], [ndGate[0] + 2, ndGate[1] - 9]], 7), curve([[62, -50], [68, -26], [69, 0], [72, 28], [78, 48], [82, 88], [56, 96], [16, 92]], 7), curve([[-94, 6], [-74, 10], [-60, 26], [-42, 34], [-18, 34], [2, 28], [18, 32], [22, 44], [16, 92]], 7)].map(xy2), ndRoad = nearLine(ND_ROADS);
const ndKop = (u, v) => max(lump(u, v, -92, 134, 90, 66, 8, 1.2), lump(u, v, 176, 92, 80, 66, 7, 1.2), lump(u, v, 96, 226, 110, 70, 16, 1.3), lump(u, v, -156, 60, 56, 44, 5, 1.2), lump(u, v, -70, -116, 50, 34, 5, 1.2), lump(u, v, 170, -110, 44, 40, 6, 1.2));
function ndebele(u, v) { const y = ndYard(u, v), k = min(ndRoad(u, v) - 4, y - 5); return ND + (1.6 * fbm(u / 52, v / 52, 91) + ndKop(u, v)) * smooth(0, 26, k) + 10 * smooth(180, 250, hypot(u, v)) * smooth(0, 100, v) * (0.6 + 0.5 * noise(u / 80, v / 80, 92)); }
const NDEBELE = {
  id: 'ndebele', pic: 'af-town-ndebele', name: 'a painted village of the Ndebele', at: [-24.8, 29.6], bearing: 40, r: 216, fade: 66, wild: 0.05, thin: [0.12, 560], drain: true, alone: 330, cap: 14, kind: 0.5, land: ndebele, plain: true,
  look(u, v, o) {
    bare(o); o.biome = 'steppe'; const n = noise(u / 26, v / 26, 7), m = noise(u / 60, v / 60, 8); o.col = mix3([0.86, 0.72, 0.38], [0.80, 0.66, 0.34], 0.5 + n) ; if (m > 0.35) o.col = [0.74, 0.70, 0.38];
    if (ndYard(u, v) < 3 || ndRoad(u, v) < 4) { o.col = [0.80, 0.50, 0.32]; if (ndRoad(u, v) > 3) paint(o, 'redearth', 0.7); return; }
    for (const [i, q] of ND_BEDS.entries()) if (quad(u, v, q) < 0) { o.col = [0.62, 0.34, 0.22]; paint(o, i === 0 || i === 4 ? 'greens' : 'redearth', 0.9); return; }
    if (ndKop(u, v) > 5) o.col = [0.74, 0.62, 0.38];
  },
  things: [...ndHomes.map(([k, u, v, t, size]) => ['ndb_home_' + k, u, v, t, { h: ND, sink: 0, room: 0.5, size }]), ['ndb_school', ...ndSchool, { sink: 0.1, size: 1.45 }], ['ndb_gate', ...ndGate, 8, { h: ND, sink: 0, size: 1.15, room: 0 }], ['ndb_tank', ...ndTank, 8, { sink: 0.2, size: 1.2 }],
    ['ndb_koppie_a', -92, 134, 10, { h: ND + 5, sink: 0, size: 1.9 }], ['ndb_koppie_b', 172, 92, -20, { h: ND + 4, sink: 0, size: 1.9 }], ['ndb_koppie_c', -156, 60, 20, { sink: 0.6, size: 1.9 }], ['ndb_koppie_b', 96, 226, 160, { h: ND + 10, sink: 0, size: 1.9 }], ['ndb_koppie_c', -44, -108, -10, { sink: 1.6, size: 0.8 }], ['rock_granite_a', 82, -108, 40, { sink: 0.8, size: 1.6, room: 0 }], ['rock_granite_b', 92, -112, 100, { sink: 0.8, size: 1.5, room: 0 }], ['ndb_koppie_c', 170, -112, 40, { sink: 1, size: 0.8 }], ['ndb_koppie_c', -190, 176, 50, { sink: 1 }],
    ...ND_BEDS.slice(1, 4).flatMap(([a, b, w, d, t]) => [-0.25, 0.25].map(x => ['crop_corn', ...at([a, b, t], x * w), t, { size: [w / 27, 1, d / 12.5], room: 0 }])),
    ...ND_BEDS.slice(0, 2).flatMap(([a, b, w, d, t]) => along([at([a, b, t], -w / 2 - 1, d / 2 + 1), at([a, b, t], w / 2 + 1, d / 2 + 1), at([a, b, t], w / 2 + 1, -d / 2 - 1)], 5.1).map(([u, v, q]) => ['fence', u, v, q, { sink: 0.1, room: 0 }]))],
  trees: [['tree_thorn_wide', -86, -80, 2, 0], ['tree_thorn_wide', 146, -14, 1.0, 200], ...spot(['tree_thorn'], [[-122, 4, 0.9], [-66, 118, 0.8], [36, 98, 0.9], [84, 92, 0.85], [-10, 134, 0.8], [118, 132, 0.8], [140, 74, 0.9], [-150, 110, 0.9], [-60, 176, 0.8], [30, 190, 0.8], [146, 170, 0.8], [-176, -6, 0.9], [190, 30, 0.9], [-30, 100, 0.8], [160, -60, 0.9], [-150, -70, 1], [70, 170, 0.8], [186, 150, 0.8]]),
    ...spot(['tree_aloe'], [[-62, -86], [-58, -92], [-40, -98], [-88, -52], [-84, -46], [70, -82], [74, -90], [110, -88], [116, -58], [68, 34], [-110, 134], [-84, 134], [160, 92], [188, 92], [-140, 52], [-70, -98], [-34, -104], [-66, 26], [8, -30], [122, 8], [130, -80], [-92, -78]], 2.6, 3.8),
    ...spot(['tree_shrub', 'tree_boulders', 'tree_shrub'], [[-96, -110], [-40, -128], [-20, -118], [-8, -112], [92, -108], [106, -112], [-124, 142], [-76, 160], [-100, 128], [150, 100], [196, 116], [170, 84], [-170, 52], [-142, 66], [-90, -60], [-62, -80], [30, -46], [120, -40]], 0.8, 1.4)],
  plant: [[3000, (u, v, h, rise, w) => { if (ndYard(u, v) < 4 || ndRoad(u, v) < 5 || ND_BEDS.some(q => quad(u, v, q) < 3)) return null; if (near(u, v, -88, -92) < 34) return sow(w, 0.3, [[1, 'tree_tuft']], 1); return sow(w, 0.34, [[0.78, 'tree_tuft'], [0.09, 'tree_shrub'], [0.05, 'tree_boulders'], [0.03, 'tree_thorn'], [0.05, 'tree_aloe']], 1); }]],
  paths: ND_ROADS.map((p, i) => ({ p, w: i < 2 ? 7 : 5, kind: 'dirt', lay: true })), paving: ND_ROADS.map((p, i) => ({ line: p, from: i < 2 ? -3.6 : -2.6, to: i < 2 ? 3.6 : 2.6, color: '#d08c60', lift: 0.3 })),
  fly: [{ name: 'Through the painted gate and round the water tower', kind: 'through', way: [...[[44, -150, 48], [34, -108, 34], [21, -70, 20], [7, -32, 11]].map(([x, y, z]) => [...at([...ndGate, 8], x, y), z]), [...ndGate, 9], [...at([...ndGate, 8], 0, 12), 13], [...at([...ndGate, 8], 1, 34), 23], [...at([...ndGate, 8], 7, 66), 32], [...at([...ndGate, 8], 27, 104), 34], [...at([...ndGate, 8], 64, 132), 34], [...at([...ndGate, 8], 110, 138), 36], [...at([...ndGate, 8], 156, 120), 42]], room: 8 }],
};

// ==================================================================== Bloukrans: the great arch over a gorge that opens to the sea
const BL_W = SEA, blSea = outline([[-420, -40], [-300, -48], [-222, -44], [-186, -60], [-150, -58], [-122, -76], [-96, -70], [-74, -88], [-46, -92], [-26, -82], [-16, -60], [-2, -58], [8, -80], [26, -98], [52, -92], [72, -104], [98, -88], [124, -96], [150, -74], [190, -72], [230, -52], [310, -50], [420, -40], [420, 460], [-420, 460]]);
const BL_RIV = [[-2, 262, 6, 9, 0.4], [-16, 226, 6.5, 6.4, 0.5], [-20, 190, 8, 4.2, 0.2], [-8, 150, 9, 2.4, 0.2], [6, 112, 9.5, 1, 0.1], [10, 76, 10, -0.2, 0.1], [6, 40, 10.5, -1.3, 0], [4, 4, 11.5, -1.6, 0], [-4, -30, 11, -1.6, 0], [-5, -52, 12, -1.6, 0]];
const blC = curve(BL_RIV), blGorge = lineAt(blC.map(q => [q[0], q[1], q[2] / 2])), BL_BR = [4, 4, 0];
const blPeaks = range(94, 40, [[[-250, 356, 60], [-190, 368, 96], [-130, 360, 86], [-80, 372, 116], [-30, 362, 88]], [[40, 364, 84], [100, 374, 112], [170, 362, 92], [230, 370, 104], [290, 354, 60]]], [], { face: 0.9, flare: 0.6 }, 3);
const BL_ROADS = [[[-94, 4], [-116, 4], [-140, 10], [-158, 28], [-160, 54], [-178, 76], [-206, 88], [-232, 92]], [[102, 4], [124, 5], [148, 14], [164, 34], [160, 60], [176, 82], [212, 92], [262, 90], [330, 104], [420, 112]]].map(p => xy2(curve(p, 8))), blRoad = nearLine(BL_ROADS);
function blTop(u, v) { return 33 + 11.6 * smooth(-90, -6, v) + 3 * smooth(40, 200, v) + (1.8 * fbm(u / 60, v / 60, 95) + lump(u, v, -210, 200, 120, 90, 14, 1.4) + lump(u, v, 220, 210, 130, 90, 16, 1.4)) * smooth(5, 30, blRoad(u, v)) * smooth(-70, -20, v); }
function bloukrans(u, v) {
  const s = -blSea(u, v); if (s < 0) return SEA - 0.5 - min(11, -s * 0.34);
  const T = blTop(u, v), cr = 3.6 * (1 - 2 * abs(2 * step(u / 26 + 0.4 * noise(u / 24, v / 24, 96), 1) - 1)) + 1.8 * noise(u / 9, v / 9, 97), e = s + cr * smooth(1, 8, s); let h = s < 2.5 ? SEA + 0.8 + 0.6 * s : cliff(e - 3, T, { foot: 3, scree: 0.2, step: 0.66 }) ;
  if (h <= 0) h = SEA + 1;
  const c = blGorge(u, v), f = blC[blGorge.i][3], w = mix(80, 62, smooth(20, 110, abs(v - 10))), k = clamp((c - 3) / w, 0, 1.4), wall = f + 1 + (T - f) * (0.94 * k ** 1.12 + 0.05 * smooth(0.72, 0.8, k) + 0.02 * smooth(0.86, 0.9, k)) + (2.4 * noise(u / 13, v / 13, 98)) * smooth(0.06, 0.3, k) * smooth(1.05, 0.7, k) * smooth(6, 22, abs(v - 4)); h = min(h, c < 0 ? f - 2 : wall);
  return max(h, blPeaks(u, v));
}
const BLOUKRANS = {
  id: 'bloukrans', pic: 'af-bridge-bloukrans', name: 'the Bloukrans gorge', at: [-33.8, 24.2], bearing: 22, rim: [[0, 0, 216], [0, 210, 200], [-130, 270, 150], [150, 260, 170], [-110, 0, 170], [110, 0, 170]], fade: 60, wild: 0, dry: true, cap: 0, kind: 0.8, top: bloukrans,
  rivers: [{ n: 'the Bloukrans River', p: BL_RIV }],
  look(u, v, o) {
    const s = -blSea(u, v), c = blGorge(u, v); bare(o); o.tone = 1; o.snow = 400; o.floor = 60; if (c < 1 && v > -90) { o.water = 'black'; o.w = 0.72; }
    if (s < 0) { o.col = [0.62, 0.58, 0.48]; if (s > -30) crag(o); return; }
    const h = bloukrans(u, v), r = max(abs(bloukrans(u + 4, v) - h), abs(bloukrans(u, v + 4) - h));
    if (h > 56 && v > 280) { o.col = [0.42, 0.58, 0.42]; if (h > 70) paint(o, 'cape', 0.8); return; }
    if (s < 20 && r > 1.6 && c > 10) { paint(o, 'cape'); o.col = [0.50, 0.62, 0.32]; return; }
    if (c < 78 && h < blTop(u, v) - 3) { o.col = r > 5.2 ? [0.56, 0.54, 0.42] : [0.24, 0.42, 0.18]; o.wood = 0.8; o.biome = 'forest'; if (r > 4.6 && h > 24) paint(o, 'cape'); return; }
    const n = noise(u / 24, v / 13, 99), m = noise(u / 60, v / 60, 100); o.col = m > 0 ? [0.54, 0.70, 0.31] : [0.48, 0.66, 0.29]; if (s > 14 && blRoad(u, v) > 6 && v < 170 && n > 0.08) paint(o, 'moor', 0.95);
  },
  things: [['blk_bridge', ...BL_BR, { h: 'water', sink: 0, room: 0 }], ...[[-150, -10, 20, 1], [-186, 40, 60, 0.9], [156, -12, -20, 1], [196, 60, -50, 0.9], [-120, 120, 10, 0.9], [120, 130, 0, 0.9], [-236, 60, 30, 0.9], [250, 56, 10, 0.9]].map(([u, v, t, z], i) => [i % 3 === 2 ? 'wnl_cellar' : 'cpt_house_a', u, v, t, { size: z * (i % 3 === 2 ? 0.7 : 1), sink: 0.3, tint: '#ffffff' }]),
    ...[[[-168, -24], [-132, -30], [-124, 0]], [[-206, 24], [-172, 22], [-168, 44]], [[138, -30], [174, -30], [178, 0]], [[176, 46], [212, 42], [220, 66]], [[-200, 110], [-140, 104], [-90, 108]], [[92, 112], [140, 114], [190, 120]]].flatMap(L => along(L, 5.1).map(([u, v, t]) => ['fence', u, v, t, { sink: 0.15, room: 0 }])),
    ...[[-30, -98, 0.55], [-58, -100, 0.5], [16, -104, 0.5], [46, -106, 0.6], [84, -108, 0.55], [112, -106, 0.5], [-104, -86, 0.5], [-90, -98, 0.4], [142, -98, 0.55], [170, -86, 0.5], [-140, -78, 0.55], [-170, -72, 0.5], [2, -100, 0.35], [-24, -112, 0.35], [70, -118, 0.4]].map(([u, v, z], i) => [i % 3 ? 'rock_granite_a' : 'sea_stack_b', u, v, i * 71, { h: 'water', sink: i % 3 ? 1.6 : 0, size: i % 3 ? z * 2 : z, room: 0 }])],
  trees: [...spot(['tree_protea'], [[-70, -62], [-64, -58], [-76, -56], [-58, -66], [-52, -60], [36, -76], [44, -72], [52, -78], [60, -70], [30, -70], [72, -82], [84, -76], [100, -72], [110, -64], [94, -66], [-90, -58], [-100, -52], [-46, -72], [122, -70], [-112, -60], [24, -66], [66, -62], [-84, -66], [80, -64]], 2.6, 4), ...spot(['tree_oak', 'tree_shrub'], [[-136, 14], [-166, -8], [-140, -24], [138, 24], [170, 0], [172, -20], [-196, 58], [206, 78], [-106, 40], [118, 40], [-116, -20], [118, -24]], 0.8, 1.2)],
  plant: [[7000, (u, v, h, rise, w) => { const s = -blSea(u, v), c = blGorge(u, v), T = blTop(u, v); if (s < 4 || c < 4 || blRoad(u, v) < 7) return null; if (c < 84 && h < T - 3 && h < 60) { if (rise > 1.7) return null; if (abs(v - 4) < 9 && c > 26) return sow(w, 0.4, [[0.6, 'tree_shrub'], [0.4, 'tree_fern_tall']], 0.8); return sow(w, 0.86, [[0.3, 'tree_oak'], [0.36, 'tree_jungle'], [0.14, 'tree_fern_tall'], [0.2, 'tree_shrub']], abs(v - 4) < 24 ? 0.55 : 0.6); }
    if (s < 30) return rise < 0.8 && s > 12 ? sow(w, 0.2, [[0.6, 'tree_shrub'], [0.4, 'tree_heather']], 0.8) : null; if (h > 62) return sow(w, 0.25, [[0.6, 'tree_oak'], [0.4, 'tree_shrub']], 0.9);
    const m = noise(u / 34, v / 34, 101); return m > 0.42 && v > 30 ? sow(w, 0.6, [[0.8, 'tree_oak'], [0.2, 'tree_shrub']], 0.85) : sow(w, 0.05, [[0.5, 'tree_shrub'], [0.3, 'tree_heather'], [0.2, 'tree_oak']], 0.8); }]],
  paths: BL_ROADS.map(p => ({ p, w: 8, kind: 'road', lay: true })),
  fly: [{ name: 'Up the gorge and under the great arch', kind: 'under', sea: true, room: 9, way: [[-30, -260, 56], [-20, -190, 34], [-10, -130, 22], [-6, -80, 18], [-4, -36, 21], [4, 4, 25], [6, 44, 28], [9, 84, 33], [5, 124, 42], [-6, 170, 56], [-14, 230, 70]] }],
};

// ==================================================================== Maputo: the hanging bridge across the bay
const MP_BR = [-10, 8, -28], mpX = x => at(MP_BR, x), mpWest = outline([[-420, -150], [-240, -122], [-170, -104], [-128, -88], [-100, -68], [-82, -44], [-73, -16], [-70, 16], [-66, 46], [-56, 78], [-46, 112], [-41, 150], [-42, 196], [-50, 240], [-66, 276], [-96, 306], [-150, 330], [-250, 340], [-420, 340]]);
const mpEast = outline([[420, -240], [120, -240], [92, -170], [78, -124], [68, -98], [56, -72], [46, -46], [44, -22], [54, 0], [74, 16], [98, 24], [128, 26], [150, 40], [152, 58], [128, 66], [108, 80], [96, 104], [102, 126], [126, 136], [160, 130], [196, 136], [206, 160], [184, 180], [150, 186], [140, 210], [160, 232], [210, 240], [420, 250]]);
const MP_BARS = [[-20, -92, 34, 7, 24], [14, 62, 46, 10, 80], [80, 60, 30, 9, 30], [30, 130, 50, 10, 70], [64, 190, 40, 10, 20], [-22, -46, 24, 5, 66]];
const mpRampE = shelf([[...mpX(190), 15.3], [...mpX(212), 14.2], [...mpX(250), 9], [...mpX(292), 4.4], [...mpX(340), 3.4]]), mpRampW = shelf([[...mpX(-128), 15.1], [...mpX(-150), 14.7], [...mpX(-176), 12.8]]);
const mpCity = (u, v) => 2.6 + 9.4 * smooth(24, 64, -mpWest(u, v)) * (1 - 0.55 * smooth(110, 200, v));
function maputo(u, v) {
  const a = -mpWest(u, v), b = -mpEast(u, v); let h = max(a > -60 ? coast(a, mpCity(u, v), v < 30 ? 15 : 7, 9, 8) : -9, b > -60 ? coast(b, 2.4, v < 40 ? 12 : 8, 9, 8) : -9);
  if (a < 0 && b < 0) for (const [x, y, rx, ry, t] of MP_BARS) { const c = Math.cos(t * RAD), s = Math.sin(t * RAD), p = ((u - x) * c + (v - y) * s) / rx, q = (-(u - x) * s + (v - y) * c) / ry, d = p * p + q * q; if (d < 1) h = max(h, mix(h, SEA - 0.75, smooth(1, 0.4, d))); }
  if (b > 20) h += lump(u, v, 230, 60, 90, 60, 9, 1.3) + lump(u, v, 300, 160, 110, 90, 12, 1.3) + 0.8 * fbm(u / 40, v / 40, 110) * smooth(20, 50, b);
  if (a > 0 && v < 40) h += lump(u, v, -190, -20, 90, 60, 8, 1.3) * smooth(20, 60, a);
  if (b > 0) h = max(h, mpRampE(u, v, h, 6, 12)); if (a > 10) h = mpRampW(u, v, h, 7, 14); return h;
}
const mpSh = (u, v) => max(-mpWest(u, v), -mpEast(u, v)), MP_ST = [-150, 106, 16], MP_CORN = xy2(curve([[-330, -58], [-250, -58], [-180, -58], [-136, -46], [-108, -24], [-95, 4], [-90, 34], [-82, 64], [-71, 94], [-62, 122], [-57, 154], [-58, 194], [-66, 232], [-82, 262], [-110, 286], [-160, 304]], 8));
const mpKeep = (u, v) => -mpWest(u, v) > 11 && quad(u, v, [...at(MP_ST, 0, -4), 62, 44, 16]) > 0 && v > 62 && v < 300, MP_UP = xy2(curve([mpX(-176), [-196, 92], [-206, 130], [-200, 170], [-190, 220], [-200, 280], [-230, 340]], 8));
const MP_STREETS = [{ p: MP_CORN, cls: 'main', open: true }, { p: MP_UP, cls: 'major', open: true }, ...grid(-140, 190, -8, 32, 28, 210, 240, (u, v) => mpKeep(u, v) && u > -262 && -mpWest(u, v) > 17 && v > 92, { seed: 111, wob: 4 })];
const MAPUTO = {
  id: 'maputo', pic: 'af-bridge-maputo', name: 'Maputo and its bridge', at: [-25.7, 33], bearing: 285, rim: [[0, 20, 216], [-90, 140, 180], [60, 130, 180], [120, -40, 170], [-120, -40, 160], [-20, 230, 160]], fade: 60, wild: 0.05, drain: true, cap: 0, kind: 0.5, top: maputo, rivers: [{ n: 'the Limpopo River', p: [[262, 68, 14, 0.8, 0], [247, 64, 14, 0.8, 0], [222, 60, 14, -0.2, 0], [196, 54, 15, -1.2, 0], [170, 50, 17, -1.6, 0], [142, 50, 20, -1.6, 0]] }],
  look(u, v, o) {
    const a = -mpWest(u, v), b = -mpEast(u, v), s = max(a, b); bare(o); if (s < 0) { o.water = 'turquoise'; o.w = 0.85 * smooth(-90, -14, s) * smooth(-150, -60, v) + 0.25; paint(o, 'sandbar', 0.7); return; }
    if (s < (v < 40 ? 16 : 8)) { o.col = SAND; paint(o, 'sand', 0.8); return; }
    if (a > 0) { if (v > 60) { paint(o, 'town', 0.7); o.col = [0.66, 0.70, 0.48]; return; } o.col = [0.52, 0.68, 0.30]; const h = maputo(u, v); if (a > 22 && a < 62 && noise(u / 12, v / 12, 112) > 0.1) o.col = [0.80, 0.66, 0.42]; if (h < 0) o.col = SAND; return; }
    o.col = mix3([0.50, 0.67, 0.30], [0.62, 0.70, 0.36], 0.5 + noise(u / 30, v / 30, 113)); if (b < 40 && v > 20) { o.col = [0.42, 0.60, 0.28]; o.biome = 'rain'; }
  },
  city: { at: [-140, 180], size: 210, pattern: 'city', style: 'asw_town', streets: MP_STREETS, exact: true, houses: false, keep: (u, v) => -mpWest(u, v) > 9, door: false },
  things: [['mpt_bridge', ...MP_BR, { h: 'water', sink: 0, size: [1, 1.05, 1], room: 0 }], ['mpt_approach', ...mpX(150), MP_BR[2], { h: 'water', sink: 0, size: [1, 1.05, 1], room: 0 }], ['mpt_approach', ...mpX(180), MP_BR[2], { h: 'water', sink: 0, size: [1, 1.05, 1], room: 0 }], ['mpt_station', ...MP_ST, { sink: 0.2, room: 0, size: 1.2 }], ['mpt_church', -112, 176, 24, { sink: 0.3 }], ['mpt_church', -84, 250, 40, { sink: 0.3, size: 0.9 }],
    ...boats('mpt_dhow', [-22, -58, 30], [40, -88, -10, 1.1], [16, -28, 60], [28, 62, 20, 0.9], [36, 110, 80, 0.8], [8, 180, 30, 0.8], [84, 90, 150, 0.7], [20, 260, 40, 0.8]), ...boats('ship', [-16, 128, 82, 0.7], [2, 214, 60, 0.6]), ...boats(['boat_fish_a', 'boat_fish_b', 'boat_fish_c'], [-58, 6, 80, 0.9], [-56, 40, 70, 0.8], [-50, 66, 60, 0.9], [50, -92, 40, 0.8], [58, -104, 30, 0.8], [-40, 88, 75, 0.9]),
    ['pier', 46, -84, 76, { h: 'water', sink: 0, size: [0.8, 0.9, 0.62], room: 0 }], ['pier', -50, 104, -78, { h: 'water', sink: 0, size: 0.6, room: 0 }]],
  build({ set, up, r }) {
    [[-122, 58, 12], [-138, 52, 12], [-155, 50, 8], [-172, 50, 4], [-190, 52, 0], [-208, 54, 0], [-116, 30, 100], [-120, 12, 100], [-138, 24, 8], [-156, 20, 6], [-176, 22, 2], [-196, 24, 0], [-216, 28, 0]].forEach(([u, v, t], i) => set(['mpt_house_b', 'mpt_house_a', 'mpt_house_c', 'mpt_house_a'][i % 4], u, v, t, { sink: 0.6, size: 1, tint: ['#fbe9d2', '#f6cfc0', '#ffffff', '#d9e8ee', '#f8e6b0'][i % 5] }));
    const B = [], V = [[...at(MP_ST, 0, -6), 60, 46, 16], [-112, 176, 18, 30, 24], [-84, 250, 16, 28, 40], [...mpX(-150), 60, 14, MP_BR[2]]], C = { voids: V, B, tints: ['#ffffff', '#ffe6cf', '#f6d2b4', '#fff3dc', '#f2c9b2', '#e6eef0'] }, k = (u, v) => mpKeep(u, v) && -mpWest(u, v) > 12;
    for (const [n, u, v, t, z] of [['cpt_tower_a', -98, 204, 10, 0.85], ['jhb_tower_d', -118, 216, 0, 0.8], ['cpt_tower_c', -84, 172, 10, 0.9], ['cpt_tower_a', -134, 238, -10, 0.8], ['jhb_tower_c', -92, 284, 20, 0.8], ['cpt_flats_b', -152, 160, 0, 1.1], ['jhb_tower_a', -172, 206, 0, 0.72], ['cpt_tower_c', -196, 250, 0, 0.9], ['jhb_tower_c', -140, 268, 0, 0.9], ['cpt_tower_b', -106, 232, 0, 0.9], ['jhb_tower_e', -226, 214, 0, 1.2], ['cpt_tower_c', -240, 160, 0, 0.8], ['cpt_flats_a', -206, 180, 0, 1.3]]) { set(n, u, v, t, { size: z, sink: 0.4, room: 0.5 }); V.push([u, v, 16 * z, 15 * z, t]); }
    fill(set, r, up, MP_STREETS, [['mpt_house_b', 14.4, 11.6], ['mpt_house_a', 12.8, 10.3], ['cpt_flats_a', 15.2, 10.5], ['mpt_house_b', 14.4, 11.6], ['cpt_flats_b', 12.2, 11.5], ['mpt_house_c', 10.9, 9.9]], { ...C, keep: k, sizes: [0.78, 0.95], gap: [0.3, 1.6], fall: 3.5, sink: 0.4, trees: ['tree_flamboyant', 'tree_oak', 'tree_palm'] });
    const e = (u, v) => -mpEast(u, v) > 15 && quad(u, v, [...mpX(170), 90, 16, MP_BR[2]]) > 2;
    fill(set, r, up, [[[78, -84], [92, -104], [108, -132], [128, -158]], [[92, -104], [118, -92], [142, -86]], [[108, -132], [136, -122], [160, -118]], [[78, -84], [70, -62]]], [['mpt_hut_a', 7.9, 7.2], ['mpt_hut_b', 6.5, 5.6]], { B, half: 3, keep: e, sizes: [0.95, 1.15], gap: [0.8, 4], tints: ['#ffffff', '#e08a6a', '#8fc4d8', '#f0d9a0', '#c8d8b0', '#e8b0a0'], trees: ['tree_palm', 'tree_banana'] });
  },
  trees: [...rowOf(['tree_palm'], beside(MP_CORN, -6), 11, 0.75, 1), ...rowOf(['tree_palm'], beside(MP_CORN.slice(0, 18), 6), 13, 0.7, 0.95), ...spot(['tree_flamboyant'], [[-184, 82], [-170, 76], [-124, 82], [-114, 90], [-108, 102], [-192, 92], [-112, 124], [-104, 94], [-98, 106], [-200, 120], [-120, 74], [-134, 70]], 0.7, 0.95), ...spot(['tree_jacaranda'], [[-190, 78], [-200, 88], [-208, 100], [-186, 88], [-214, 84], [-178, 74]], 0.9, 1.1),
    ...spot(['tree_mangrove'], [[64, 6], [84, 14], [110, 20], [140, 30], [146, 60], [120, 72], [106, 92], [112, 122], [140, 128], [176, 128], [190, 168], [160, 176], [148, 196], [160, 222], [62, -6], [96, 20], [128, 20], [200, 148]], 0.7, 1), ...spot(['tree_reeds'], [[56, -28], [60, -20], [64, -12], [58, -38], [70, 0], [80, 6], [92, 14], [134, 52], [112, 84], [108, 108]], 0.9, 1.2), ...spot(['tree_palm'], [[82, -70], [100, -84], [116, -108], [96, -118], [122, -140], [136, -100], [74, -98], [88, -58], [104, -60]], 0.7, 1)],
  plant: [[3600, (u, v, h, rise, w) => { const a = -mpWest(u, v), b = -mpEast(u, v); if (a > 18 && v < 60) return mpRampW(u, v, 0) > 1 ? null : v > 8 && u > -226 ? sow(w, 0.1, [[0.7, 'tree_shrub'], [0.3, 'tree_palm']], 0.7) : sow(w, a > 24 ? 0.3 : 0.1, [[0.4, 'tree_oak'], [0.3, 'tree_shrub'], [0.15, 'tree_palm'], [0.15, 'tree_flamboyant']], 0.72); if (b > 15) { if (mpRampE(u, v, 0) > 1 || quad(u, v, [...mpX(170), 90, 14, MP_BR[2]]) < 0 || (v < -50 && u < 170)) return null; return sow(w, 0.34, [[0.4, 'tree_oak'], [0.3, 'tree_shrub'], [0.15, 'tree_palm'], [0.15, 'tree_mangrove']], 0.7); } return null; }]],
  paths: [{ p: [mpX(-132), mpX(-150), mpX(-176), MP_UP[2]], w: 8, kind: 'road', lay: true }, { p: [mpX(194), mpX(212), mpX(250), mpX(292), mpX(340), mpX(400)], w: 8, kind: 'road', lay: true }, { p: MP_CORN.slice(0, 5), w: 8, kind: 'road', lay: true }, { p: [[70, -60], [78, -84], [92, -104], [108, -132], [128, -158], mpX(212)], w: 4, kind: 'dirt', lay: true }],
  fly: [{ name: 'Under the hanging bridge', kind: 'under', sea: true, room: 9, way: [[60, -290, 60], [40, -210, 36], [16, -130, 16], [2, -70, 9], [-4, -20, 6.7], [-9, 9, 6.7], [-6, 50, 6.8], [2, 100, 12], [14, 170, 26], [24, 240, 44]] }],
};

// ==================================================================== Chapman's Peak: a coast road on a shelf of pale granite, red cliffs with two gates of rock above it
const CP_ROAD = [[-150, -190, 20], [-124, -146, 22], [-104, -108, 23], [-84, -84, 24], [-68, -64, 24.5], [-59, -42, 25], [-60, -20, 25], [-57, 2, 25], [-44, 20, 25], [-24, 32, 25], [-2, 42, 24.5], [18, 60, 24], [26, 86, 23], [20, 116, 20], [6, 146, 16], [-2, 180, 11], [4, 214, 6.5], [24, 246, 4.6], [60, 276, 3.6]], cpC = curve(CP_ROAD, 7), cpShelf = shelf(cpC), cpRoad = lineAt(cpC.map(q => [q[0], q[1]]));
const cpLand = outline([[-120, -330], [-104, -230], [-84, -170], [-52, -132], [-22, -106], [-14, -84], [-24, -66], [-20, -50], [-6, -46], [4, -34], [-10, -20], [-28, -10], [-24, 4], [4, 6], [30, 12], [50, 26], [54, 46], [48, 66], [56, 86], [50, 112], [34, 140], [28, 170], [32, 200], [46, 226], [74, 246], [104, 250], [128, 236], [146, 214], [172, 196], [206, 194], [232, 214], [240, 246], [226, 290], [220, 420], [-420, 420], [-420, -330]]);
const cpFoot = outline([[-420, -330], [-190, -330], [-164, -210], [-146, -150], [-128, -112], [-114, -78], [-100, -50], [-106, -20], [-120, 6], [-126, 32], [-126, 66], [-112, 96], [-78, 108], [-46, 104], [-22, 96], [-8, 108], [-18, 140], [-36, 180], [-44, 220], [-60, 260], [-110, 330], [-420, 330]]);   // where the red cliffs begin
const cpHills = range(121, 10, [[[-220, 270, 96], [-160, 296, 114], [-104, 310, 96], [-50, 318, 108], [0, 322, 80], [44, 326, 76], [90, 330, 44]]], [], { face: 0.95, flare: 0.6 }, 3), cpGate = [-82, 34, -6], cpGate2 = [-30, 66, -20], CP_BR = [-59, -8, 88];
function chapman(u, v) {
  const s = -cpLand(u, v); if (s < 0) return v > 150 ? clear(-s, 24, 8, 1.6) : SEA - 0.4 - min(12, -s * 0.36);
  const low = smooth(120, 200, v), n = 2.2 * noise(u / 14, v / 14, 122) + 1.2 * noise(u / 6, v / 6, 123), T = mix(24.5 + 1.5 * noise(u / 40, v / 40, 124), 3 + 3 * noise(u / 40, v / 40, 124) ** 2, low);
  let h = low > 0.8 ? coast(s, T, 10, 14) : mix(SEA + 0.4 + (T - SEA) * (0.24 * smooth(0, 5, s + n * 0.5) + 0.46 * smooth(5, 15, s + n) + 0.3 * smooth(15, 27, s + n)), coast(s, T, 10, 14), low);
  const f = -cpFoot(u, v), w = f + 2.4 * noise(u / 16, v / 16, 125); if (w > -12) { const k = 1 - 0.8 * smooth(170, 280, v); h = max(h, T + k * (5 * smooth(-12, 0, w) + 27 * smooth(0, 7, w) + 20 * smooth(8, 44, w) + 22 * smooth(46, 53, w) + 14 * smooth(56, 110, w) + 1.6 * noise(u / 18, v / 18, 126) * smooth(8, 20, w))); }
  const g = hypot((u + 24 + 0.55 * v) * 0.4, v + 8) - 7; if (u < -20 && u > -84) h = min(h, max(SEA + 2, 8 + 1.1 * max(0, g) + 0.18 * max(0, -u - 34)));   // the gully under the stone bridge
  h = max(h, cpHills(u, v), 74 - 1.45 * near(u, v, 196, 246) - 7 * noise(u / 13, v / 13, 127) * smooth(4, 20, near(u, v, 196, 246)), s > 8 ? lump(u, v, 150, 262, 70, 44, 30, 1.2) : -9);
  const q = cpShelf(u, v, h, 5, 5); return cpShelf.d < 10 && Math.abs((u - CP_BR[0]) * 0.035 + (v - CP_BR[1])) > 14 ? q : h;
}
const CHAPMAN = {
  id: 'chapmanspeak', pic: 'af-road-chapmanspeak', name: 'Chapman’s Peak', at: [-31.0, 17.8], bearing: 150, rim: [[-30, -20, 190], [-30, 160, 186], [130, 215, 130], [-100, 260, 130], [60, 20, 150], [-90, -120, 130]], fade: 56, wild: 0, dry: true, cap: 0, kind: 0.8, top: chapman,
  look(u, v, o) {
    const s = -cpLand(u, v), f = -cpFoot(u, v); bare(o); o.tone = 0.3; o.snow = 400; o.floor = 200;
    if (s < 0) { if (v > 130 && u < 160 && s > -70) { o.water = 'turquoise'; o.w = 0.85 * smooth(-70, -30, s); return; } o.water = s > -34 ? 'turquoise' : 'deep'; o.w = s > -34 ? 0.35 : 0.4; if (s > -18) crag(o); return; }
    const h = chapman(u, v), r = max(abs(chapman(u + 4, v) - h), abs(chapman(u, v + 4) - h)), n = noise(u / 20, v / 20, 128);
    if (v > 150 && s < 15 && u < 150) { o.col = SAND; paint(o, 'sand', 0.8); return; } o.col = mix3([0.52, 0.62, 0.30], [0.66, 0.63, 0.34], 0.5 + n);
    if (near(u, v, 196, 246) < 62 && h > 22) { o.col = [0.50, 0.62, 0.34]; if (r > 3) paint(o, 'cape'); return; } if (cpHills(u, v) > h - 1) { o.col = [0.46, 0.60, 0.38]; if (h > 56) paint(o, 'cape', 0.9); return; }
    if (f > -3 && r > 2.6 && v < 250) { paint(o, 'chapman'); o.col = [0.52, 0.62, 0.30]; return; }
    if (f < -3 && r > 1.8 && v < 160 && s < 60) { paint(o, 'slabs'); o.col = [0.84, 0.80, 0.70]; return; } if (cpRoad(u, v) > 5 && n > 0.36 && f < 40) paint(o, 'lupindrift', 0.8);
  },
  things: [['cpk_arch', ...cpGate, { h: 24, sink: 0, room: 0 }], ['cpk_arch', ...cpGate2, { h: 24, sink: 0, size: 0.72, room: 0 }], ['cpk_bridge', ...CP_BR, { h: 25, sink: 0, room: 0 }], ['cpk_tunnel', -88, -89, 50, { h: 24, sink: 0, room: 0 }],
    ['cpk_cliff_a', -102, -46, 100, { sink: 1, room: 0 }], ['cpk_cliff_b', -122, -84, 118, { sink: 1, room: 0 }], ['cpk_cliff_b', -118, 2, 70, { sink: 1, room: 0 }], ['cpk_cliff_a', -2, 122, 78, { sink: 1, size: 0.8, room: 0 }], ['cpk_cliff_a', -140, -30, 98, { h: 70, sink: 0, size: 0.8, room: 0 }], ['cpk_cliff_b', -92, 112, 20, { sink: 2, room: 0 }],
    ['cpk_granite_a', -36, -70, 62, { h: 6, sink: 0, room: 0 }], ['cpk_granite_b', -42, -98, 40, { h: 5, sink: 0, room: 0 }], ['cpk_granite_a', -34, -36, 92, { h: 5, sink: 0, size: 0.9, room: 0 }], ['cpk_granite_a', 8, 20, 14, { h: 3, sink: 0, size: 0.95, room: 0 }], ['cpk_granite_b', 40, 44, 80, { h: 5, sink: 0, room: 0 }], ['cpk_granite_b', 40, 84, 90, { h: 5, sink: 0, room: 0 }], ['cpk_granite_b', -66, -122, 40, { h: 5, sink: 0, room: 0 }], ['cpk_granite_b', -84, -104, 40, { sink: 5, size: 0.8, room: 0 }], ['cpk_granite_a', -58, -110, 64, { h: 7, sink: 0, size: 0.9, room: 0 }], ['cpk_granite_b', -44, -84, 100, { sink: 5, size: 0.9, room: 0 }], ['cpk_granite_b', -70, -100, 150, { sink: 7, size: 0.8, room: 0 }],
    ...[[-10, -96, 1], [-6, -76, 0.8], [2, -52, 0.9], [14, -30, 1], [-18, -118, 0.9], [36, 2, 1], [60, 24, 0.9], [66, 48, 0.8], [62, 70, 0.9], [70, 92, 0.8], [8, -16, 0.7], [-40, -136, 1], [22, -44, 0.5], [70, 12, 0.5]].flatMap(([u, v, z], i) => [['lava_rock', u, v, i * 63, { h: 'water', sink: 0.8, size: z * 2.4, room: 0 }], ['lava_rock', u - 6, v + 4, i * 63 + 90, { h: 'water', sink: 0.6, size: z * 1.6, room: 0 }]]),
    ['pier', 134, 224, 130, { h: 'water', sink: 0, size: 0.7, room: 0 }], ['pier', 118, 240, 160, { h: 'water', sink: 0, size: 0.7, room: 0 }], ...boats(['boat_fish_a', 'boat_fish_b', 'boat_fish_c'], [108, 230, 60, 0.9], [122, 222, 120, 0.9], [130, 208, 100, 0.8], [98, 236, 40, 0.8], [140, 196, 60, 0.9]), ['yacht', 90, 130, 40, { h: 'water', sink: 0, size: 0.8, room: 0 }]],
  build({ set, up, r }) {
    for (const o of [5.4]) for (const [u, v, t] of along(beside(xy2(curve(CP_ROAD.slice(1, 15), 5)), -o), 4.9)) if (hypot(u - CP_BR[0], v - CP_BR[1]) > 18 && near(u, v, -88, -89) > 18) set('ire_wall', u, v, t, { sink: 0.1, room: 0 });
    fill(set, r, up, [xy2(curve([[24, 246], [60, 270], [100, 276], [140, 268]], 7)), xy2(curve([[40, 262], [30, 290], [40, 320]], 7))], [['cpt_house_a', 10.2, 9.1], ['cpt_house_b', 9.2, 7.8]], { keep: (u, v) => -cpLand(u, v) > 14 && chapman(u, v) < 16, half: 4, sizes: [0.7, 0.85], gap: [2, 6], tints: ['#ffffff', '#fbf3e4'], fall: 4, trees: ['tree_oak', 'tree_olive'] });
  },
  trees: [...spot(['tree_protea'], [[-100, -124], [-94, -116], [-112, -128], [-66, -104], [-60, -96], [-72, -112], [-108, -60], [-104, -72], [-78, -56], [-48, -58], [-46, -44], [-84, -36], [-90, -20]], 1.8, 2.8), ...spot(['tree_gorse', 'tree_shrub'], [[-104, -104], [-90, -62], [-88, -48], [-82, -28], [-76, -16], [-74, 12], [-62, 24], [-70, -96], [-54, -78], [-50, -92], [-110, 10], [-98, 24], [-44, 48], [-4, 60], [6, 72], [34, 100], [-60, 60], [10, 98], [14, 34]], 1.1, 1.9)],
  plant: [[4200, (u, v, h, rise, w) => { const s = -cpLand(u, v); if (s < 14 || rise > 1 || cpRoad(u, v) < 7) return null; if (h > 78 && v > 270) return sow(w, 0.2, [[1, 'tree_shrub']], 0.9); return sow(w, 0.24, [[0.42, 'tree_shrub'], [0.24, 'tree_heather'], [0.14, 'tree_gorse'], [0.12, 'tree_boulders'], [0.08, 'tree_protea']], 1.1); }]],
  paths: [{ p: xy2(cpC).filter(q => q[1] < CP_BR[1] - 16), w: 7, kind: 'road', lay: true }, { p: xy2(cpC).filter(q => q[1] > CP_BR[1] + 16 && q[1] < 262).concat([[60, 276], [96, 290], [120, 330], [120, 400]]), w: 7, kind: 'road', lay: true }],
  fly: [{ name: 'Along the cliff road and through the gate of rock', kind: 'through', sea: true, room: 9, way: [[-40, -260, 60], [-46, -190, 46], [-56, -130, 39], [-68, -76, 36], [-78, -30, 35], [-81, 0, 34.6], [-82, 34, 34.8], [-79, 58, 39], [-67, 88, 54], [-43, 116, 69], [-6, 134, 82], [44, 150, 86], [100, 160, 86]] }],
};

// ==================================================================== Sani Pass: a sandy road in many bends up to the edge of the high land
const SN_ST = [[-34, 104, 5, 36, 0.7], [-30, 80, 5.5, 30.5, 0.7], [-24, 56, 6, 25, 0.7], [-18, 32, 6.5, 20.4, 0.6], [-10, 6, 7, 16.4, 0.6], [-6, -18, 7.5, 13.6, 0.5], [-6, -42, 8.5, 11.6, 0.4], [-12, -66, 9, 10.2, 0.7], [-8, -88, 9.5, 8.6, 0.7], [0, -112, 9.5, 7, 0.7], [-12, -138, 9.5, 4.4, 0.6], [-40, -170, 9.5, 1.8, 0.5], [-70, -206, 10, -1, 0.3], [-92, -236, 11, -1.6, 0], [-110, -262, 12, -1.6, 0]], snC = curve(SN_ST), snStream = lineAt(snC.map(q => [q[0], q[1], q[2] / 2])), SN_TOP = 104;
const snMid = v => 16 - 16 * smooth(30, 200, v), snUp = v => 19 + 82 * clamp((v - 24) / 176, 0, 1);   // the middle of the green back the road winds up, and how high it is there
const SN_ROAD = [[66, -196, 11], [54, -160, 12.4], [44, -128, 13.6], [36, -100, 14.6], [30, -72, 15.4], [24, -44, 16.4], [18, -16, 17.6], [14, 8, 18.6], ...Array.from({ length: 21 }, (_, i) => { const v = 26 + i * 8.25, a = (i / 4) * 2 * Math.PI; return [snMid(v) + (23 - 9 * i / 20) * Math.sin(a), v, snUp(v)]; }), [0, 206, 101], [-4, 226, 104], [-12, 252, 105], [-14, 290, 104], [-10, 340, 96]];
const snRC = curve(SN_ROAD, 5), snShelf = shelf(snRC), snRoadAt = lineAt(snRC.map(q => [q[0], q[1]])), snEdge = outline([[-420, 150], [-330, 152], [-250, 146], [-190, 126], [-160, 140], [-130, 130], [-100, 150], [-66, 140], [-38, 150], [-24, 172], [-16, 206], [0, 226], [16, 206], [26, 172], [44, 148], [76, 156], [104, 136], [140, 146], [170, 124], [210, 142], [300, 148], [420, 150], [420, 420], [-420, 420]]);
const snTow = [[-70, -12, 8], [76, -18, -10]];
function sani(u, v) {
  const c = snStream(u, v), q = snC[snStream.i][3], n = 2 * noise(u / 28, v / 28, 131) + 0.8 * noise(u / 10, v / 10, 132), a = abs(u - 4);
  let h = q + 1.4 + 0.10 * max(0, c - 4) + 0.0009 * clamp(c - 10, 0, 130) ** 2 + n * smooth(6, 40, c);
  h += lump(u, v, -92, -6, 96, 44, 13, 1.3) + lump(u, v, 104, -10, 100, 46, 12, 1.3) + lump(u, v, -170, -90, 90, 60, 20, 1.3) + lump(u, v, 176, -90, 90, 60, 20, 1.3);
  if (v > 0) h = max(h, 14 + 26 * smooth(10, 130, v) + 0.05 * min(a, 200) + n);
  if (v > 14) h = max(h, snUp(v) + 0.7 - 0.62 * max(0, abs(u - snMid(v)) - 27 + 9 * smooth(60, 190, v)) + 0.5 * n);
  const d = -snEdge(u, v) + 2.4 * noise(u / 13, v / 13, 133) + 2.4 * abs(noise(u / 7, v / 7, 134)); if (d > -70) h = max(h, d < 0 ? 47 - 26 * smooth(0, 70, -d) ** 0.8 + n : 48 + 34 * smooth(0, 5, d) + 3 * smooth(5, 11, d) + (SN_TOP - 85) * smooth(11, 16, d) + 1.5 * noise(u / 40, v / 40, 135) + lump(u, v, -120, 270, 110, 80, 18, 1.4) + lump(u, v, 130, 280, 120, 90, 16, 1.4));
  if (c < 3) return h; const w = v > 200 ? 5 : 3.6; return snShelf(u, v, h, w, v > 20 && v < 196 ? 4.4 : 9);
}
const SANI = {
  id: 'sanipass', pic: 'af-road-sanipass', name: 'the Sani Pass', at: [-30.7, 29.4], bearing: 250, rim: [[0, 0, 206], [0, 180, 200], [-120, 160, 160], [120, 160, 160], [40, -110, 150]], fade: 62, wild: 0, drain: true, cap: 0, kind: 1, top: sani,
  rivers: [{ n: 'the Mkhomazana River', p: SN_ST }],
  look(u, v, o) {
    const h = sani(u, v), r = max(abs(sani(u + 4, v) - h), abs(sani(u, v + 4) - h)), n = noise(u / 26, v / 26, 136); bare(o); o.tone = 0.25; o.snow = 400; o.floor = 200; o.col = mix3([0.50, 0.68, 0.28], [0.62, 0.72, 0.33], 0.5 + n);
    if (h > 94 && -snEdge(u, v) > 16) { o.col = [0.56, 0.66, 0.34]; if (noise(u / 15, v / 11, 137) > 0.5) { paint(o, 'snowfield', 1); o.col = [0.95, 0.97, 1]; } return; }
    if (r > 2.9) { paint(o, 'basalt'); o.col = [0.46, 0.60, 0.28]; return; } if (snStream(u, v) < 5) { o.col = [0.72, 0.70, 0.58]; paint(o, 'gravel', 0.7); }
  },
  things: [['sni_towers_a', ...snTow[0], { sink: 2, size: 1.32, room: 0 }], ['sni_towers_b', ...snTow[1], { sink: 2, size: 1.32, room: 0 }], ['cpt_house_a', 47, -82, 200, { size: 1.25, sink: 0.3, tint: '#ffffff' }], ['af_hut_a', 70, -78, 10, { size: 1.4 }], ['af_hut_b', 82, -92, 0, { size: 1.4 }], ['af_hut_b', 66, -98, 30, { size: 1.5 }],
    ['sni_inn', -50, 206, 10, { sink: 0.4, size: 1.2 }], ...[[-62, 186], [-102, 204], [-76, 192], [-66, 204], [-90, 188], [-82, 208], [-54, 218]].map(([u, v], i) => ['sni_hut', u, v, i * 40, { size: 1.2 + 0.1 * (i % 3), sink: 0.3 }]),
    ...along([[43, -102], [39, -72], [56, -66]], 5.1).map(([u, v, t]) => ['fence', u, v, t, { sink: 0.15, room: 0 }]), ...along([[50, -106], [64, -112], [84, -106], [92, -92]], 5.1).map(([u, v, t]) => ['fence', u, v, t, { sink: 0.15, room: 0 }]),
    ...[[-20, -56, 1], [-18, -80, 1.2], [6, -96, 0.9], [-6, -104, 1.1], [16, -118, 1], [-4, -30, 0.9], [-34, -112, 1.6], [-60, -96, 1.3], [-96, -60, 1.5], [96, -70, 1.4], [120, -50, 1.2], [-40, -66, 1]].map(([u, v, z], i) => ['tree_rock_big', u, v, i * 57, { size: z, sink: 0.7, room: 0 }])],
  trees: [...spot(['tree_oak'], [[-84, -94], [-92, -82], [-74, -100], [-104, -74], [98, -92], [106, -80], [94, -58], [10, -76], [54, -60], [-54, -54], [88, -108], [-120, -96], [124, -96], [70, -72], [-30, -44], [40, -28]], 0.9, 1.35), ...spot(['tree_aloe'], [[-40, -98], [-32, -104], [98, -98], [106, -90], [92, -108], [-46, -90], [104, -104], [-28, -96]], 3.4, 4.6), ...spot(['tree_protea'], [[-66, -100], [-58, -106], [-74, -94], [-50, -110], [-20, -84], [-80, -104], [116, -96], [-62, -88], [-54, -96]], 4, 5.4), ...spot(['tree_pine', 'tree_shrub'], [[60, -54], [66, -50], [-20, 206], [-24, 220], [-90, 214], [-44, 192]], 0.6, 0.9)],
  plant: [[5200, (u, v, h, rise, w) => { if (rise > 1.1 || (abs(u - snMid(v)) < 34 && v > 10 && w > 0.1) || snStream(u, v) < 5 || snRoadAt(u, v) < 5.5) return null; if (h > 90) return sow(w, 0.05, [[0.6, 'tree_shrub'], [0.4, 'tree_boulders']], 0.7); const m = noise(u / 22, v / 22, 138); return sow(w, m > 0.2 ? 0.4 : 0.1, [[0.52, 'tree_shrub'], [0.28, 'tree_oak'], [0.12, 'tree_boulders'], [0.08, 'tree_aloe']], 0.8); }]],
  paths: [{ p: [[96, -330], [90, -270], [80, -230], ...xy2(snRC)].concat([[0, 420]]), w: 5.4, kind: 'dirt', lay: true }],
  fly: [{ name: 'Between the rock towers and up the pass', kind: 'between', sea: true, room: 9, way: [[30, -230, 60], [22, -160, 50], [12, -90, 46], [2, -20, 50], [4, 40, 62], [6, 90, 78], [4, 140, 100], [0, 200, 122], [-4, 270, 128]] }],
};

// ==================================================================== The wine lands: a white manor among vines, a jagged wall of grey and rosy sandstone behind
// Mission 2 flies over it lengthwise at u 0 … 25, about 85 m up: there is a saddle in the mountains there.
const WN = 9, wnFields = [['vines', -6, -114, 112, 60, 0, 4], ['vines', -132, -58, 84, 92, 18, 4], ['vines', 104, -44, 84, 62, 0, 4], ['vines', -128, 74, 100, 56, -10, 4], ['vines', 20, 92, 120, 50, 4, 4], ['vines', 138, 74, 84, 60, 10, 4], ['vines', -40, 152, 90, 40, 0, 4], ['lavender', -106, 4, 50, 26, 6, 0]];
const WN_OAKS = [[-96, -122], [-86, -112], [-76, -102], [-66, -92], [-56, -82], [-104, -112], [-94, -102], [-84, -92], [-74, -82], [-64, -72], [-112, -102], [-102, -92], [-92, -82], [-82, -72], [-72, -62]], WN_POND = oval(20, -58, 32, 12, 20, 2);
const wnHills = (u, v) => lump(u, v, -170, 130, 110, 70, 14, 1.3) + lump(u, v, 170, 130, 110, 66, 12, 1.3) + lump(u, v, -40, 170, 90, 50, 10, 1.3) + lump(u, v, 70, 160, 70, 46, 7, 1.3), wnFlat = (u, v) => smooth(0, 44, max(abs(u - 4) - 92, abs(v + 22) - 62));
// One broad range right across the back: a green skirt, then a wall of folded rock in two steps. Its height goes from block to block; at u 14 … 24 a saddle, 50 m high, because Mission 2 flies over it at about 85.
const wnTop = curve([[-420, 50], [-360, 74], [-330, 84], [-296, 86], [-280, 78], [-262, 80], [-250, 94], [-206, 98], [-194, 92], [-180, 98], [-168, 120], [-140, 126], [-112, 127], [-88, 122], [-76, 106], [-50, 102], [-38, 84], [-24, 68], [-6, 48], [14, 43], [36, 45], [50, 64], [62, 94], [76, 102], [112, 105], [126, 100], [136, 90], [148, 92], [158, 99], [186, 98], [198, 86], [212, 80], [242, 82], [256, 72], [292, 70], [330, 54], [390, 30]], 4);
const wnCrest = u => { let i = 1; while (i < wnTop.length - 1 && wnTop[i][0] < u) i++; const [a, b] = [wnTop[i - 1], wnTop[i]]; return mix(a[1], b[1], clamp((u - a[0]) / (b[0] - a[0]), 0, 1)); };
const wnFold = (u, v) => { const x = u / 27 + 0.45 * noise(u / 44, v / 60, 145), a = 1 - abs(2 * step(x, 1) - 1); return 0.72 * a + 0.28 * (1 - abs(2 * step(x * 2.6 + 0.3, 1) - 1)); };   // buttresses that stand out of the wall, small folds on them
const wnFront = u => 238 + 9 * noise(u / 58, 0.5, 147) - 12 * smooth(60, 0, abs(u + 116)) - 6 * smooth(50, 0, abs(u - 108));
const wnRange = (u, v) => {
  const g = wnFold(u, v), d = v - wnFront(u) + 17 * g - 8, e = v - wnFront(u) + 7 * g - 5; if (d < -84) return -9; const T = wnCrest(u) + 2.5 * noise(u / 24, v / 30, 144) * smooth(56, 80, wnCrest(u)), B = min(46, 0.62 * T);
  if (d < 0) return 12 + (B - 12) * (1 - smooth(0, 84, -d)) ** 1.4 + 6 * g * smooth(-72, -18, d) * smooth(0, -7, d);
  return min(B + (T - B) * (0.6 * smooth(0, 9, d) + 0.06 * smooth(9, 15, d) + 0.34 * smooth(13, 22, e)), T - 0.95 * max(0, v - 286));
};
function winelands(u, v) { const h = WN + (wnHills(u, v) + 1.4 * fbm(u / 60, v / 60, 141)) * wnFlat(u, v) + 14 * smooth(170, 250, v) * smooth(30, 70, abs(u - 14)); return max(h, wnRange(u, v)); }
const wnWalls = [[[-34, -18], [0, -26], [34, -24]], [[34, -24], [40, -10]], [[-84, 22], [-84, 44], [-44, 46]], [[70, 22], [84, 14], [82, -14], [62, -20]]], WN_ROADS = [[[-10, -330], [-22, -240], [-60, -170], [-64, -146]], [[-64, -146], [48, -146], [56, -96], [58, -50], [50, -30]], [[50, -30], [10, -34], [-30, -30], [-46, -24], [-62, -44], [-64, -146]], [[56, -96], [130, -92], [158, -60], [158, -10], [150, 30], [90, 34], [60, 50], [-54, 56], [-78, 30], [-80, -8], [-62, -44]], [[158, -60], [220, -80], [330, -90]]].map((p, i) => xy2(curve(p, 6))), wnRoad = nearLine(WN_ROADS);
const WINELANDS = {
  id: 'winelands', pic: 'af-farm-winelands', name: 'the wine lands of the Cape', at: [-32.79, 21.06], bearing: 60, rim: [[0, 0, 196], [0, 180, 190], [-160, 200, 222], [150, 190, 184]], fade: 62, wild: 0, dry: true, cap: 0, kind: 0.2, top: winelands,
  lakes: [{ n: 'the farm pond', ring: WN_POND, level: WN - 0.9 }],
  look(u, v, o) {
    bare(o); o.floor = 24; o.snow = 400; o.tone = 0.55; const h = winelands(u, v), n = noise(u / 30, v / 30, 142); o.water = 'calm'; o.w = 0.8;
    if (h > 22 && wnRange(u, v) > h - 0.3) { o.col = [0.38, 0.56, 0.24]; if (h > min(42, 0.6 * wnCrest(u))) paint(o, 'chapman'); return; }
    if (v > 166 + 60 * n) { o.col = mix3([0.42, 0.60, 0.26], [0.62, 0.68, 0.32], 0.5 + n); return; }
    for (const [s, a, b, w, d, t, m] of wnFields) if (quad(u, v, [a, b, w, d, t]) < 0) { paint(o, s); o.col = s === 'vines' ? [0.52, 0.66, 0.28] : [0.56, 0.46, 0.72]; return; }
    if (wnRoad(u, v) < 3 || quad(u, v, [4, -14, 74, 14]) < 0) { o.col = [0.86, 0.74, 0.50]; return; } o.col = mix3([0.50, 0.70, 0.28], [0.58, 0.72, 0.32], 0.5 + n); if (v > -84 && v < -20 && u > -50 && u < 52) paint(o, 'lawn', 0.7);
  },
  things: [['wnl_manor', 8, 8, 2, { sink: 0.1, size: 1.55 }], ['wnl_cellar', -62, 30, 24, { sink: 0.1, size: 1.3 }], ['wnl_cellar', -38, 24, 90, { sink: 0.1, size: 1.1 }], ['wnl_cellar', 60, 4, 72, { sink: 0.1, size: 1.25 }], ['wnl_bell', -46, -16, 8, { sink: 0.1, size: 1.5 }], ...wnWalls.flatMap(L => along(L, 6.2).map(([u, v, t]) => ['wnl_wall', u, v, t, { sink: 0.1, room: 0 }]))],
  trees: [...spot(['tree_oak_cape'], WN_OAKS, 1.25, 1.6), ...spot(['tree_oak_cape'], [[34, -14], [-22, 26], [-26, 34], [40, 30], [30, 34], [20, 36], [84, 24]], 1.1, 1.5), ['tree_willow', 62, -58, 1.4, 40], ...spot(['tree_umbrella'], [[-108, 34], [-100, 38], [-92, 36], [-84, 40], [-114, 40], [-96, 44], [-76, 44], [-104, 46], [110, 18], [118, 16], [126, 20], [134, 16], [142, 20], [122, 24], [114, 26], [132, 26]], 0.9, 1.2), ...spot(['tree_cypress'], [[-146, -8], [-140, -8], [-134, -8], [70, 34], [76, 32], [66, 38]], 0.9, 1.2),
    ...[-8, 0, 8, 16, 24, 32].flatMap(x => [0, 1, 2, 3, 4, 5, 6].map(i => ['tree_olive', 76 + x * 0.95, -146 + i * 7.6, 0.8 + 0.1 * step(x + i), (x * 31 + i * 77) % 360])), ...[0, 1, 2, 3, 4].flatMap(x => [0, 1, 2].map(i => ['tree_olive', 82 + x * 7, 40 + i * 7, 0.7, x * 60 + i * 40])), ...spot(['tree_shrub', 'tree_reeds'], [[-14, -60], [-6, -70], [10, -73], [30, -73], [48, -72], [54, -62], [-14, -58], [2, -52], [44, -54]], 0.7, 1)],
  plant: [[4200, (u, v, h, rise, w) => { if (rise > 1 || h > 58 || wnRoad(u, v) < 5 || wnFields.some(q => quad(u, v, q.slice(1, 6)) < 2) || (u > -110 && u < 124 && v > -150 && v < 52)) return null; const m = noise(u / 26, v / 26, 143); return sow(w, m > 0.18 || v > 190 ? 0.27 : 0.05, [[0.55, 'tree_oak_cape'], [0.3, 'tree_shrub'], [0.15, 'tree_umbrella']], 0.9); }]],
  paths: WN_ROADS.map((p, i) => ({ p, w: i === 0 || i === 4 ? 6 : 4.4, kind: 'dirt', lay: true })),
  fly: [{ name: 'Over the manor and over the saddle in the mountains', kind: 'between', sea: true, room: 9, way: [[-10, -240, 50], [-4, -160, 40], [0, -90, 36], [6, 0, 40], [10, 80, 47], [14, 160, 58], [15, 240, 67], [16, 320, 74]] }, { name: 'Low along the vines', kind: 'over', sea: true, room: 8, way: [[-60, -210, 40], [-86, -150, 29], [-104, -100, 21], [-122, -40, 22], [-132, 30, 34], [-124, 96, 52], [-96, 160, 72]] }],
};

// ==================================================================== The Drakensberg amphitheatre: a half circle of dark basalt with the thin Tugela Falls
const DK = 24, DK_TOP = 116, dkWall = inside([[-96, 420], [-112, 330], [-126, 250], [-134, 180], [-140, 120], [-146, 70], [-144, 40], [-120, 52], [-92, 76], [-58, 96], [-20, 106], [18, 106], [54, 96], [84, 78], [104, 60], [118, 72], [126, 60], [146, 64], [168, 76], [190, 116], [300, 260], [420, 420]]), dkTower = inside([[-172, 14], [-160, -4], [-142, -6], [-128, 8], [-128, 30], [-142, 42], [-164, 38]]), dkDome = inside([[106, 12], [118, -8], [142, -16], [166, -4], [174, 20], [162, 42], [138, 44], [116, 34]]);
const DK_FALL = [[-1, 120], [-1, 114], [-1, 109], [-1, 104], [-1, 97]], DK_RIV = [[-1, 90, 12, 25.6, 0.2], [2, 62, 10, 24.6, 0.2], [12, 34, 11, 23.6, 0.2], [28, 6, 12, 22.8, 0.2], [30, -22, 13, 22, 0.2], [12, -46, 14, 21.2, 0.2], [-14, -66, 14.5, 20.4, 0.2], [-34, -90, 15, 19.6, 0.1], [-48, -122, 15, 18.8, 0.1], [-62, -158, 15, 18.2, 0], [-90, -196, 15, 17.8, 0], [-104, -212, 15, 17.7, 0]], dkC = curve(DK_RIV), dkRiv = lineAt(dkC.map(q => [q[0], q[1], q[2] / 2])), DK_LAKE = oval(-120, -224, 34, 20, 20, 30);
const DK_KNOLL = outline([[40, -150], [34, -118], [36, -92], [50, -72], [76, -62], [110, -60], [140, -70], [156, -96], [150, -130], [120, -160], [76, -166]]);
const dkFlute = (x, s) => 3.2 * abs(2 * step(x / 15 + 0.3 * noise(x / 40, s, 151), 1) - 1) + 1.6 * abs(noise(x / 6, s, 152));
function dkMass(u, v) {   // [metres inside the nearest wall, its top]
  const a = Math.atan2(v + 20, u) * 118, w = dkWall(u, v) - dkFlute(a, 1) * smooth(4, 12, abs(u + 1)) + 2 - 2.4 * smooth(9, 3, abs(u + 1)), t = dkTower(u, v) - dkFlute(a * 0.8, 2) * 0.7 + 1.4, d = dkDome(u, v) - dkFlute(a * 0.8, 3) * 0.7 + 1.4; return t > w && t > d ? [t, DK_TOP + 10] : d > w ? [d, DK_TOP + 2 + 9 * smooth(4, 22, d)] : [w, DK_TOP - 6 + 1.6 * noise(u / 50, v / 50, 153)];
}
function drakens(u, v) {
  const [d, T] = dkMass(u, v), c = dkRiv(u, v), q = dkC[dkRiv.i][3], n = 1.6 * noise(u / 30, v / 30, 154) + 0.7 * noise(u / 11, v / 11, 155);
  let h = q + 1.2 + 0.055 * max(0, c - 5) + n * smooth(6, 40, c) + lump(u, v, -130, -110, 80, 60, 12, 1.3) + lump(u, v, -70, -30, 50, 40, 5, 1.3);
  if (d > -75 && v > -90) { const e = -d, f = mix(48, 30, smooth(26, 10, near(u, v, -1, 92))); h = max(h, d < 0 ? f - (f - 24) * smooth(0, 74, e) ** 0.8 - 5.5 * smooth(33, 37, e) + 4 * abs(noise(u / 12, v / 12, 156)) * smooth(30, 6, e) : f + (T - f) * smooth(0, 9, d) ); }
  const k = -DK_KNOLL(u, v) + 1.6 * noise(u / 10, v / 10, 157); if (k > -3) h = max(h, 22 + 12 * smooth(-1, 3.4, k) + 2.5 * smooth(6, 40, k)); return c < 4 ? min(h, q + 1.2) : h;
}
const DRAKENS = {
  id: 'drakensberg', pic: 'af-nat-drakensberg', name: 'the amphitheatre of the Drakensberg', at: [-28.1, 28.4], bearing: 230, rim: [[0, 0, 196], [0, 180, 200], [-110, 110, 160], [130, 110, 160], [-60, -140, 150]], fade: 60, wild: 0, drain: true, cap: 0, kind: 0.7, top: drakens,
  lakes: [{ n: 'a mountain lake', ring: DK_LAKE, level: 17.7 }], rivers: [{ n: 'the Tugela River', p: DK_RIV }], falls: [{ p: DK_FALL, w: 3.4 }, { p: [[108, 78], [105, 71], [102, 64], [98, 56]], w: 2, mist: 0.3 }],
  look(u, v, o) {
    const [d] = dkMass(u, v), h = drakens(u, v), r = max(abs(drakens(u + 4, v) - h), abs(drakens(u, v + 4) - h)), n = noise(u / 28, v / 28, 158); bare(o); o.tone = 1; o.snow = 400; o.floor = 300; o.water = 'turquoise'; o.w = 0.8; o.col = mix3([0.46, 0.68, 0.26], [0.58, 0.74, 0.30], 0.5 + n);
    if (d > -1.5) { if (d > 10) { o.col = [0.44, 0.66, 0.26]; return; } o.rock = 1; o.floor = 0; paint(o, 'walls'); o.col = [0.32, 0.36, 0.42]; return; }
    if ((d > -40 && d < -30 && r > 1.7) || (abs(DK_KNOLL(u, v)) < 5 && r > 2)) { o.rock = 1; o.floor = 0; paint(o, 'limestone'); o.col = [0.86, 0.76, 0.58]; return; }
    if (dkRiv(u, v) < 4.5 && v < 70) { o.col = [0.86, 0.76, 0.62]; paint(o, 'gravel', 0.7); return; } if (d > -28 && r > 2.6) o.col = [0.36, 0.56, 0.22];
  },
  things: [['dkb_lodge', 84, -92, 20, { sink: 0.2 }], ['dkb_lodge', 100, -78, -20, { sink: 0.2, size: 0.7 }], ['dkb_lodge', 76, -76, 40, { sink: 0.2, size: 0.62 }], ['dkb_arch', 50, -104, 14, { sink: 0.6 }],
    ...[[-8, -72, 1.4], [-24, -78, 1.1], [-40, -104, 1.5], [-34, -112, 0.9], [-56, -130, 1.3], [-60, -146, 1.1], [20, -40, 1], [34, -8, 0.9], [14, 24, 0.9], [-20, -58, 1], [8, -54, 0.8], [-10, 88, 1.2], [8, 82, 1], [-14, 78, 0.8], [-46, -120, 0.8]].map(([u, v, z], i) => ['rock_granite_b', u, v, i * 61, { size: z, sink: 0.9, room: 0 }])],
  trees: [...spot(['tree_aloe'], [[62, -118], [66, -122], [58, -124], [112, -118], [118, -122], [114, -128], [136, -106], [140, -110], [106, -88], [110, -92], [66, -92], [62, -88], [72, -128], [130, -118]], 1.7, 2.4), ...spot(['tree_oak', 'tree_shrub'], [[96, -96], [104, -94], [70, -84], [90, -72], [112, -78], [52, -88], [128, -90], [80, -150], [120, -146], [46, -130], [60, -140]], 0.8, 1.1)],
  plant: [[5600, (u, v, h, rise, w) => { const [d] = dkMass(u, v); if (d > -1) return d > 12 && h > 96 ? sow(w, 0.12, [[0.7, 'tree_shrub'], [0.3, 'tree_boulders']], 0.7) : null; if (rise > 1.1 || dkRiv(u, v) < 6) return null; if (DK_KNOLL(u, v) < 3) return sow(w, 0.03, [[1, 'tree_shrub']], 0.7); const m = noise(u / 24, v / 24, 159); return sow(w, d > -34 ? 0.34 : m > 0.2 ? 0.42 : 0.05, [[0.5, 'tree_oak'], [0.42, 'tree_shrub'], [0.08, 'tree_boulders']], 0.85); }]],
  paths: [{ p: xy2(curve([[230, -330], [200, -260], [160, -210], [146, -176], [132, -140], [112, -108], [94, -100]], 7)), w: 4.4, kind: 'dirt', lay: true }, { p: xy2(curve([[94, -100], [70, -106], [54, -112], [58, -138]], 6)), w: 2.6, kind: 'foot', lay: true }, { p: xy2(curve([[-150, -80], [-110, -64], [-70, -58], [-40, -30], [-24, 6], [-20, 44], [-18, 74]], 6)), w: 2.6, kind: 'foot', lay: true }, { p: xy2(curve([[-110, -64], [-90, -110], [-70, -150]], 6)), w: 2.6, kind: 'foot', lay: true }],
  fly: [{ name: 'Along the wall and through the notch beside the dome', kind: 'round', sea: true, room: 9, way: [[-150, -190, 90], [-120, -110, 84], [-100, -46, 80], [-76, 12, 78], [-34, 44, 78], [18, 46, 80], [66, 32, 86], [100, 36, 100], [140, 54, 118], [196, 70, 128], [260, 80, 130]] }],
};

// ==================================================================== The Cape of Good Hope: the point with its two lights, caves in the front, a gate of rock at the end
const ghLand = outline([[-86, 78], [-82, 50], [-78, 26], [-64, 8], [-52, -4], [-58, -20], [-54, -42], [-40, -50], [-10, -50], [18, -52], [32, -42], [30, -26], [34, -12], [40, 0], [46, 12], [44, 30], [52, 54], [64, 84], [78, 112], [96, 132], [128, 140], [166, 138], [196, 152], [240, 158], [330, 150], [420, 160], [420, 460], [-420, 460], [-420, 262], [-300, 250], [-220, 240], [-150, 226], [-108, 196], [-90, 160], [-94, 116]]);
const GH_RIDGE = [[-60, 82, 84], [-55, 60, 81], [-44, 34, 60], [-32, 12, 40], [-20, -8, 25], [-8, -28, 18]], ghR = lineAt(GH_RIDGE.map(q => [q[0], q[1]]));
const GH_HILLS = [[-250, 330, 110, 60, 46], [-170, 318, 90, 56, 38], [-30, 300, 84, 62, 70], [36, 322, 80, 60, 58], [96, 298, 86, 60, 78], [160, 318, 84, 60, 62], [226, 304, 96, 60, 66], [310, 330, 110, 60, 42]], GH_FAR = (u, v) => { let h = -40; for (const [a, b, ra, rb, z] of GH_HILLS) { const d = hypot((u - a) / ra, (v - b) / rb); if (d < 1.25) h = max(h, 4 + z * (1 - 0.8 * d) - 10 * (ctRib(v + 0.6 * u, u) - 0.5) * smooth(0.1, 0.5, d) * smooth(1.25, 0.8, d)); } return h; };   // long green ridges with gullies
const GH_STAIR = [[-52, 58], [-40, 50], [-46, 38], [-32, 32], [-37, 20], [-23, 14], [-27, 3], [-12, -3], [-16, -13], [-2, -22]], ghStair = lineAt(GH_STAIR), GH_ARCH = [68, 4, -10];
function goodhope(u, v) {
  const s = -ghLand(u, v); if (s < 0) return v > 112 && u > 40 ? clear(-s, 26, 9, 1.6) : SEA - 0.5 - min(12, -s * 0.4);
  const far = smooth(120, 190, v), n = 2.6 * abs(2 * step((u + v) / 17 + 0.3 * noise(u / 20, v / 20, 162), 1) - 1) + 1.2 * noise(u / 7, v / 7, 163), d = ghR(u, v), i = ghR.i, H = mix(GH_RIDGE[i][2], GH_RIDGE[i + 1][2], ghR.k), left = (u + 60) * 0.68 - (v - 60) * -0.42 < 0;
  const back = v > 78 ? 86 - 0.92 * (v - 78) : 1e9; let T = max(17.6, min(H - 0.8 * max(0, d - 7), back)); T = mix(T, 5 + 5 * noise(u / 50, v / 50, 164) ** 2 + 0.05 * s, far);
  const cl = SEA + 0.5 + (T - SEA) * smooth(0, 5 + 0.11 * T, s + n * smooth(0, 3, s) - 1.6), h = far > 0.9 || (u > 60 && v > 100) ? coast(s, T, 11, 16) : cl; return max(mix(h, coast(s, T, 11, 16), far), GH_FAR(u, v));
}
const GOODHOPE = {
  id: 'goodhope', pic: 'af-geo-goodhope', name: 'the Cape of Good Hope', at: [-36.01, 20.78], bearing: 10, rim: [[0, 0, 190], [10, 190, 176], [-90, 205, 122], [150, 220, 140], [-40, 60, 160]], fade: 56, wild: 0, dry: true, cap: 0, kind: 0.8, top: goodhope,
  look(u, v, o) {
    const s = -ghLand(u, v), n = noise(u / 22, v / 22, 165), m = noise(u / 13, v / 13, 166); bare(o); o.tone = 0.8; o.snow = 400; o.floor = 200; if (s < 0) { if (v > 100 && u > 30 && s > -60) { o.water = 'turquoise'; o.w = 0.9 * smooth(-60, -20, s); } else if (u < -50) { o.water = 'green'; o.w = 0.55; } else { o.water = 'deep'; o.w = 0.3; } if (s > -14 && v < 110) crag(o); return; }
    if (v < -28 && abs(u + 10) < 36 && s < 15) { paint(o, 'basalt'); o.col = [0.30, 0.28, 0.26]; if (s > 11) o.col = [0.88, 0.76, 0.52]; return; }
    const h = goodhope(u, v), r = max(abs(goodhope(u + 4, v) - h), abs(goodhope(u, v + 4) - h)); if (v > 110 && s < 16 && h < 4) { o.col = SAND; paint(o, 'sand', 0.8); return; }
    if (GH_FAR(u, v) > h - 0.3) { o.col = mix3([0.44, 0.58, 0.36], [0.54, 0.62, 0.40], 0.5 + n); return; } if (v < 130 && (r > 5 || (r > 2.4 && s < 18))) { paint(o, 'cape'); o.col = [0.62, 0.64, 0.38]; return; }
    if (v < 130 && s < 13) { o.col = [0.88, 0.76, 0.52]; return; } o.col = mix3([0.56, 0.66, 0.34], [0.64, 0.70, 0.38], 0.5 + n); if (ghStair(u, v) > 4 && (v < 130 ? u > -30 && m > 0.3 && h < 34 : n > 0.4)) paint(o, 'moor', 0.6);
  },
  things: [['ghp_light_a', -56, 66, 20, { sink: 0.3, size: 1.35 }], ['ghp_caves', -10, -50, 0, { h: 'water', sink: 0, size: [1.24, 1, 1.05], room: 0 }], ['ghp_arch', ...GH_ARCH, { h: 'water', sink: 0, size: 1.12, room: 0 }], ['ghp_light_b', 86, 1, -14, { h: SEA + 27.4, sink: 0, size: 0.9, room: 0 }],
    ...[[-62, -40, 0.9], [-70, -30, 0.6], [-46, -62, 0.8], [-16, -70, 0.7], [12, -72, 0.6], [38, -58, 0.9], [44, -40, 0.7], [-88, 12, 1], [-96, 34, 0.8], [-100, 60, 0.9], [100, -10, 0.7], [106, 2, 0.5], [52, -14, 0.6]].map(([u, v, z], i) => ['lava_rock', u, v, i * 63, { h: 'water', sink: 0.8, size: z * 2.6, room: 0 }]),
    ...along(GH_STAIR, 4.8).map(([u, v, t]) => ['ghp_step', u, v, t, { sink: 0.2, size: 1.15, room: 0 }])],
  trees: spot(['tree_heather', 'tree_gorse', 'tree_shrub'], [[-2, 6], [6, 0], [12, -6], [18, 4], [8, 12], [22, 14], [0, 18], [14, 24], [28, 22], [4, 30], [-8, 34], [20, 36], [34, 40], [-16, 28], [30, -4], [-34, 52], [-20, 46], [36, 56], [10, 48], [24, 60], [44, 70], [-26, 64], [-4, -34], [18, -28]], 1.3, 2.2),
  plant: [[3400, (u, v, h, rise, w) => { const s = -ghLand(u, v); if (s < 14 || rise > 0.9 || ghStair(u, v) < 3.5 || near(u, v, -56, 66) < 14) return null; return sow(w, v > 140 ? 0.24 : 0.2, [[0.4, 'tree_heather'], [0.28, 'tree_shrub'], [0.2, 'tree_gorse'], [0.06, 'tree_protea'], [0.06, 'tree_boulders']], 1); }]],
  paving: [{ line: xy2(curve(GH_STAIR, 3)), from: -1.5, to: 1.5, color: '#e6decb', lift: 0.45 }],
  paths: [{ p: xy2(curve([[-50, 66], [-30, 92], [-10, 130], [20, 170], [40, 210], [30, 260], [20, 330], [10, 420]], 7)), w: 5, kind: 'dirt', lay: true }, { p: xy2(curve([[-2, -24], [10, -20], [24, -8], [34, 0], [44, 4]], 5)), w: 2.6, kind: 'foot', lay: true }],
  fly: [{ name: 'Through the sea arch and round the point', kind: 'through', sea: true, room: 8, way: [[20, -250, 54], [34, -170, 34], [48, -100, 15], [60, -46, 7.6], [68, 4, 7.4], [76, 50, 10], [92, 100, 24], [128, 150, 42], [180, 190, 60]] }],
};

export default [CAPETOWN, JOBURG, NDEBELE, BLOUKRANS, MAPUTO, CHAPMAN, SANI, WINELANDS, DRAKENS, GOODHOPE];
