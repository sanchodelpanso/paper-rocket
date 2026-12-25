// The Alps and Central Europe: Prague, Vienna, Budapest, Hallstatt, a walled town in Bavaria, the Landwasser viaduct, the Stelvio hairpins, the Rhine, the Matterhorn, the Dolomites, Plitvice, Neuschwanstein.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md. The models: tools/world/eu_alps.py)
import { GROWN } from '../size.js';
import { Net, Relief } from '../ridges.js';
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, smooth } from './shape.js';

// ---- Tools
const { hypot, max, min, abs, cos, sin, atan2, round, floor, PI } = Math, D = PI / 180;
const rnd = (i, s) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(s | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };   // −1 … 1
const paint = (o, style, s = 1) => { o.style = style; o.s = s; }, land = (o, col, c = 0.95) => { o.col = col; o.c = c; }, dist = (u, v, a, b) => hypot(u - a, v - b), near = P => lineAt(P.map(q => [q[0], q[1]]));
const reset = (o, col = MEADOW, biome = 'meadow') => { o.rock = 0; o.farm = 0; o.wood = 0; o.wild = 0; o.biome = biome; o.snow = 400; land(o, col); };
const MEADOW = [0.47, 0.64, 0.26], ALP = [0.52, 0.68, 0.28], WOODS = [0.28, 0.43, 0.20], STONE = [0.76, 0.73, 0.67], SCREE = [0.74, 0.70, 0.64];
const pick = (w, list) => { for (const [p, k] of list) { if (w < p) return k; w -= p; } return null; };   // w 0 … 1: which plant, by its share
const sow = (w, share, list, size = 1) => { if (w >= share) return null; const k = pick(w / share, list); return k && [k, size * (0.8 + 0.4 * ((w * 977) % 1))]; };   // a wood: `share` of the tries take
const spot = (kinds, P, lo = 0.85, hi = 1.2) => P.map(([u, v, s], i) => [kinds[i % kinds.length], u, v, s || lo + (hi - lo) * ((i * 0.618 + 0.3) % 1), (i * 137) % 360]);
const treesAlong = (kinds, P, gap, lo = 0.85, hi = 1.15) => spot(kinds, along(P, gap).map(q => [q[0], q[1]]), lo, hi);
const line = (kind, P, gap, o, turn = 0) => along(P, gap).map(([u, v, t]) => [kind, u, v, t + turn, o]), fences = (...L) => L.flatMap(P => line('fence', P, 5.05, { sink: 0.1, room: 0 }));
const tidy = (P, step = 7) => curve(P, step).map(q => q.map(x => round(x * 10) / 10)), rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
const beside = (L, o) => L.map((q, i) => { const a = L[max(0, i - 1)], b = L[min(L.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y) || 1; return [q[0] + y / l * o, q[1] - x / l * o]; });   // the same line `o` metres to its right
const pieces = (P, ok, gap = 14) => { const out = []; let L = []; for (const q of P) { const l = L[L.length - 1]; if (!ok(q) || l && hypot(q[0] - l[0], q[1] - l[1]) > gap) { if (L.length > 1) out.push(L); L = []; } if (ok(q)) L.push(q); } if (L.length > 1) out.push(L); return out; };   // the parts of a line that are `ok`, each by itself
const from = ([u, v, t], x, y = 0) => { const c = cos(t * D), s = sin(t * D); return [u + x * c - y * s, v + x * s + y * c]; };   // x metres along and y to the left of something that stands at [u, v] and is turned by t
const face = (fu, fv) => atan2(fu, -fv) / D;   // the turn for a model whose front should look along (fu, fv)
const quad = (u, v, [a, b, w, d, turn = 0]) => { const c = cos(turn * D), s = sin(turn * D), x = u - a, y = v - b; return max(abs(x * c + y * s) - w / 2, abs(-x * s + y * c) - d / 2); };   // metres to a box: middle, width, depth, turned
// How far a place may reach: circles, cut back to a little over the middle between it and its neighbours [[u, v]…]. N was measured on the 9 km planet; on a bigger one the neighbours lie farther off, and the places get more room by themselves.
const rims = (N, ...C) => C.map(([u, v, r]) => [u, v, min(r, ...N.map(q => { const a = q[0] * GROWN / 1.5, b = q[1] * GROWN / 1.5; const l = hypot(a, b); return l / 2 + 24 - (u * a + v * b) / l; }))]).filter(q => q[2] > 30);
// A river's course: o.d metres to its middle, o.w half its width, o.y its level, o.t how far along.
const course = P => { const C = curve(P, 6), f = near(C), o = { d: 0, y: 0, t: 0, w: 0 }; return (u, v) => { o.d = f(u, v); const a = C[f.i], b = C[f.i + 1]; o.y = a[3] + (b[3] - a[3]) * f.k; o.w = (a[2] + (b[2] - a[2]) * f.k) / 2; o.t = f.t; return o; }; };
// The ground beside water: neither under it nor steeper up from it than `slope`.
const bank = (h, d, y, { slope = 0.45, flat = 3, up = 0.9 } = {}) => { const x = max(0, d - flat); return x > 90 ? h : clamp(h, y + up - 0.25 * x, y + up + slope * x); };
// A road on its own shelf [[u, v, height]…]: `half` wide on each side of its middle, `soft` more until the ground is as it was.
const shelfAt = P => { const f = near(P), g = (u, v, h, half = 4, soft = 6) => { const d = f(u, v); g.d = d; g.y = P[f.i][2] + (P[f.i + 1][2] - P[f.i][2]) * f.k; return d > half + soft ? h : mix(g.y, h, smooth(half, half + soft, d)); }; g.d = 0; g.y = 0; return g; };
// Mountains from crest lines (ridges.js); floor: the height of the ground they stand on.
function range(seed, floor_, draw, cell = 13) { const net = new Net(seed, () => floor_); draw(net); const r = new Relief(net.segs, () => floor_ - 6, cell, net.tris); return (u, v) => r.at(u, v); }
// Round hills [u, v, radius, height, squeeze along v]: the highest wins, a little of the others stays.
const hills = (L, seed) => (u, v) => { let q = 0; for (const [a, b, r, H, k = 1] of L) { const x = u - a, y = (v - b) * k, e = hypot(x, y) / r; if (e < 1) { const z = H * (1 - e * e) ** 1.4 * (1 + 0.16 * noise(u / 22, v / 22, seed)); q = max(q, z) + 0.18 * min(q, z); } } return q; };
const dome = (u, v, a, b, r, H, p = 1.5) => { const e = hypot(u - a, v - b) / r; return e > 1 ? 0 : H * (1 - e * e) ** p; };
// A pointed mountain with flat faces: top [u, v, z], its foot as corners [[du, dv]…] in order round it (anticlockwise), pow > 1: steeper towards the top. Gives q too: 0 at the top … 1 at the foot.
const horn = (top, feet, floor_, pow = 1.4) => { const [tu, tv, tz] = top, n = feet.length, E = feet.map((a, i) => { const b = feet[(i + 1) % n]; return [a[0], a[1], b[0], b[1], a[0] * b[1] - a[1] * b[0]]; }); const g = (u, v) => { const x = u - tu, y = v - tv; let q = 0; for (const [a, b, c, d, k] of E) q = max(q, (x * (d - b) - y * (c - a)) / k); g.q = q; return q > 1.3 ? -99 : floor_ + (tz - floor_) * (q < 1 ? (1 - q) ** pow : -(q - 1) * 0.4); }; g.q = 0; return g; };
// Broad mountains with walls: L: [{ p: [[u, v, z]…] the crest, foot: metres from it to the foot, wall: [from, to] where between crest (0) and foot (1) the wall stands, drop: [height left at its top, at its foot] }…]. The highest wins; q as in horn, i: which one.
const massif = (seed, floor_, L) => { const M = L.map(o => ({ foot: 60, wall: [0.16, 0.46], drop: [0.88, 0.40], ...o, f: near(o.p) })), g = (u, v) => { let best = -99; const a = noise(u / 24, v / 24, seed), b = noise(u / 10, v / 10, seed + 1), c = 1 - 2 * abs(noise(u / 17, v / 17, seed + 2));
  M.forEach((m, i) => { const d = m.f(u, v); if (d > m.foot * 1.6) return; const z0 = m.p[m.f.i][2] + (m.p[m.f.i + 1][2] - m.p[m.f.i][2]) * m.f.k, z = floor_ + (z0 - floor_) * (1 + 0.03 * b), q = max(0, d / m.foot * (1 + 0.10 * a) + 0.06 * a + 0.025 * b + 0.10 * c * smooth(0.05, 0.3, d / m.foot)), [w0, w1] = m.wall, [d0, d1] = m.drop, k = q < w0 ? 1 - (1 - d0) * (q / w0) ** 1.3 : q < w1 ? d0 - (d0 - d1) * (q - w0) / (w1 - w0) : d1 * (1 - (q - w1) / (1 - w1)), h = floor_ + (z - floor_) * k; if (h > best) { best = h; g.q = q; g.i = i; g.w = q < w0 ? 0 : q < w1 ? 1 : 2; } }); return best; }; g.q = 9; g.i = 0; g.w = 2; return g; };
// Houses side by side; the line is where their fronts stand, and they look to its right. kinds: [[name, width, depth]…]; up: with it they stand on the ground in their middle (hillsides; their foundations are deep).
function row(set, P, kinds, { gap = 0.1, r, sizes = [0.98, 1.02], skip, sink = 0.3, tints = [undefined], up, miss = 0, sway = 0 } = {}) {   // miss: how many places stay empty; sway: degrees a house may stand askew
  let last = '', t = 0; const f = [0]; for (let i = 1; i < P.length; i++) f.push(f[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const on = m => { let i = 1; while (i < P.length - 1 && f[i] < m) i++; const a = P[i - 1], b = P[i], l = f[i] - f[i - 1], k = (m - f[i - 1]) / l; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  for (;;) { let k = floor(r() * kinds.length); if (kinds[k][0] === last) k = (k + 1) % kinds.length; const [kind, w, d] = kinds[k], s = sizes[0] + (sizes[1] - sizes[0]) * r(); if (t + w * s > f[f.length - 1]) return; const [a, b, x, y] = on(t + w * s / 2), u = a - y * d * s / 2, v = b + x * d * s / 2; t += w * s + gap; last = kind; if (!(miss && r() < miss) && !skip?.(u, v)) set(kind, u, v, face(y, -x) + (sway ? (r() * 2 - 1) * sway : 0), { size: s, sink, room: 0.5, tint: tints[floor(r() * tints.length)], ...(up ? { h: up(u, v) } : {}) }); }
}
const lines = (cls, ...L) => L.map(p => ({ p, cls }));
// An old quarter: blocks of houses back to back between narrow streets that sway a little. at, turn: its frame; w, d: a block; lane: a street; inside(u, v): metres to the quarter's edge (negative in it);
// free: boxes [u, v, wide, deep, turn] that stay open for landmarks. Gives the streets (for `city` with exact, houses: false) and fill(set, kinds, options), which sets the houses.
function quarter({ at: [a, b], turn = 0, w = 46, d = 23, lane = 6.5, n = 6, inside, free = [], sway = 3, seed = 1 }) {
  const c = cos(turn * D), s = sin(turn * D), to = (x, y) => { const u = a + x * c - y * s, v = b + x * s + y * c; return [u + sway * noise(u / 45, v / 45, seed), v + sway * noise(u / 45, v / 45, seed + 1)]; }, path = (x0, y0, x1, y1) => { const m = max(1, round(hypot(x1 - x0, y1 - y0) / 9)); return Array.from({ length: m + 1 }, (_, i) => to(x0 + (x1 - x0) * i / m, y0 + (y1 - y0) * i / m)); };
  const open = (u, v, m) => inside(u, v) < -m && !free.some(q => quad(u, v, q) < m - 3), streets = [], cut = (P, cls) => { let L = []; for (const q of [...P, null]) { if (q && open(q[0], q[1], 3)) L.push(q); else { if (L.length > 2) streets.push({ cls, p: L }); L = []; } } };
  const W = w + lane, H = d + lane; for (let j = -n; j <= n; j++) cut(path(-n * W, j * H, n * W, j * H), j ? 'minor' : 'major'); for (let i = -n; i <= n; i++) cut(path(i * W, -n * H, i * W, n * H), i ? 'minor' : 'major');
  const fill = (set, kinds, o) => { for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const x0 = i * W + lane / 2 + 0.7, x1 = (i + 1) * W - lane / 2 - 0.7, y0 = j * H + lane / 2 + 0.7, y1 = (j + 1) * H - lane / 2 - 0.7, skip = (u, v) => !open(u, v, 7) || o.skip?.(u, v); row(set, path(x0, y0, x1, y0), kinds, { gap: 0.05, ...o, skip }); row(set, path(x1, y1, x0, y1), kinds, { gap: 0.05, ...o, skip }); } };
  return { streets, fill };
}

// ---- Prague: a wide calm river in a bend, the old stone bridge between its two towers, a castle as long as its hill with the dark cathedral over it, red roofs, two black-spired towers.
const PRAGUE = (() => {
  const N = [[-176, -319], [256, 280], [-396, -131]], W = 14.6, UP = 21.5;   // the wide part of the river is a lake to the game (level W): so it lies calm
  const RIVER = [[-206, 46, 10, 15.4, 0.2], [-178, 62, 26, 14.9], [-138, 80, 46, W], [-94, 82, 62, W], [-50, 50, 74, W], [-8, -8, 82, W], [16, -40, 84, W], [50, -72, 82, W], [96, -90, 74, W], [146, -82, 52, W], [182, -46, 34, 14.5], [200, 20, 24, 14.35], [186, 104, 18, 14.2], [142, 160, 13, 14.1], [96, 192, 10, 14]], river = course(RIVER);
  const BR = [-8, -8, 25], B2 = [-72, 70, 52], up1 = from(BR, 63), dn1 = from(BR, -63), up2 = from(B2, 48), dn2 = from(B2, -48);
  const R1 = [[...up1, W + 11.4], [...from(BR, 78), W + 11.4], [70, 32, 24.5], [86, 42, 22], [92, 52, UP]], R2 = [[...dn1, W + 11.4], [...from(BR, -78), W + 11.4], [-78, -68, 24], [-60, -88, 21.8], [-45, -118, UP], [-34, -160, UP], [-28, -206, UP]], R3 = [[...up2, W + 8.3], [-30, 122, 24], [-8, 128, 24], [22, 118, 22.5], [44, 112, UP]], R4 = [[...dn2, W + 8.3], [-112, 20, 22.5], [-120, -20, 21.5], [-120, -52, 22], [-104, -66, 24], [-78, -68, 24]], shelves = [R1, R2, R3, R4].map(shelfAt);
  const HILL = curve([[-196, 116], [-160, 134], [-116, 152], [-66, 170], [-14, 184], [26, 188]], 6), hill = near(HILL), TOP = 54, back = hills([[-150, 220, 90, 40], [-60, 252, 90, 34], [40, 262, 90, 30], [140, 240, 80, 26], [-230, 160, 70, 44], [210, 150, 60, 18], [-190, -70, 60, 16], [-206, -10, 50, 18]], 971);
  const oldTown = (u, v) => { const r = river(u, v); return r.d - r.w; }, RIGHT = [[14, 22], [30, 2], [50, -16], [84, -36], [126, -40], [160, -26], [172, 20], [160, 88], [126, 138], [92, 160], [52, 150], [20, 134], [-4, 104], [0, 60]], right = ringAt(RIGHT);
  const top = (u, v, h0) => {
    const r = river(u, v), e = r.d - r.w, f = fbm(u / 40, v / 40, 972, 2); let h = UP + 0.5 * f + 4 * smooth(-150, -220, v); const d = hill(u, v); h += (TOP - UP) * (1 - smooth(20, 62, d + 4 * noise(u / 16, v / 16, 973))) + back(u, v) * smooth(70, 100, d) * smooth(0, 26, e); h = mix(h, h0, 0.7 * smooth(160, 215, hypot(u - 10, v - 20)) * smooth(190, 120, v));
    h = e < 1.5 ? min(h, r.y + 1 + 3 * max(0, e)) : min(h, r.y + 5.4 + 0.5 * e); for (const s of shelves) h = max(s(u, v, h, 4.2, 5) * (s.d < 9.2 ? 1 : 0), s.d < 14 ? min(h, s.y + 4) : h, s.d < 4.5 ? 0 : h - 40); return h;
  };
  const DANCE = [-26, -72];
  const OLD = quarter({ at: [84, 58], turn: 22, w: 44, d: 22, lane: 6, n: 4, inside: right, seed: 976, free: [[...from(BR, 80), 44, 18, 25], [104, 84, 46, 52, -8], [71, 82, 26, 18, 6], [46, 62, 28, 30, 10], [88, 62, 26, 22, 0]] });
  const LEFTQ = [[-110, 36], [-92, 36], [-78, 16], [-62, -12], [-62, -40], [-82, -62], [-100, -84], [-148, -96], [-172, -60], [-170, -10], [-152, 30]], leftBank = ringAt(LEFTQ), MALA = quarter({ at: [-88, -22], turn: 27, w: 31, d: 21.5, lane: 5.5, n: 5, inside: leftBank, seed: 977, free: [[...from(BR, -76), 40, 20, 25]] });
  const side = o => { const C = curve(RIVER, 5); return C.map((q, i) => { const a = C[max(0, i - 1)], b = C[min(C.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), k = (q[2] / 2 + abs(o)) * (o < 0 ? -1 : 1); return [q[0] + (b[1] - a[1]) / l * k, q[1] - (b[0] - a[0]) / l * k]; }); };   // the river's bank: o > 0 to its right (the near side), o < 0 to its left
  const WIDE = curve(RIVER.slice(2, 10), 6), edge = s => WIDE.map((q, i) => { const a = WIDE[max(0, i - 1)], b = WIDE[min(WIDE.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]); return [q[0] + s * (b[1] - a[1]) / l * q[2] / 2, q[1] - s * (b[0] - a[0]) / l * q[2] / 2]; }), RING = [...edge(1), ...edge(-1).reverse()], WEIR = curve([[0, -92], [10, -70], [26, -52], [46, -39], [66, -31]], 3);
  const NEAR = side(0.01).filter(q => q[0] > -112 && q[0] < 128 && q[1] < 60), FAR = side(-0.01).filter(q => q[0] > -20 && q[0] < 160 && q[1] < 96);
  return {
    id: 'prague', pic: 'eu-prague', name: 'Prague', at: [50.2, 14.6], bearing: 300, rim: rims(N, [0, 0, 205], [-70, 110, 165], [80, 70, 150]), fade: 48, clear: [], wild: 0, drain: true, noLake: true, water: 'still', kind: 0.5, lakes: [{ n: 'the Vltava', level: W, round: false, ring: RING }], rivers: [{ n: 'the Vltava', p: RIVER.slice(0, 3) }, { n: 'the Vltava', p: RIVER.slice(9) }], top,
    look(u, v, o) {
      const d = hill(u, v), k = noise(u / 26, v / 26, 974), e = oldTown(u, v); reset(o, k > 0 ? [0.44, 0.61, 0.26] : MEADOW, 'forest'); if (right(u, v) < 2 || leftBank(u, v) < 1 && noise(u / 13, v / 13, 979) < 0.12) return paint(o, 'town', 0.95); if (d < 24) return paint(o, 'town', 0.7); if (d < 60 && e > 6) { land(o, u < -84 ? [0.52, 0.68, 0.30] : [0.36, 0.53, 0.23]); if (u < -84) paint(o, 'lawn', 0.6); return; }
      if (back(u, v) > 5) { land(o, WOODS); o.wood = 0.8; return; } if (e > 0 && (e < 9 || quad(u, v, [-38, -62, 54, 26, -20]) < 0)) return paint(o, 'town', 0.8); if (k > 0.35 && v < -60) paint(o, 'lawn', 0.7);
    },
    city: { at: [84, 56], size: 1.15, style: 'prg', square: null, door: false, roads: () => false, houses: false, exact: true, streets: OLD.streets },
    paths: [R1, R2, R3, R4].map((p, i) => ({ p: p.map(q => [q[0], q[1]]), w: i ? 6 : 6.4, kind: 'road', lay: true })),
    paving: [{ line: NEAR, from: -9, to: -0.6, color: '#d6cbb6', free: false }, { line: NEAR, wall: [W - 3, W + 5], at: -1.2, wide: 3.6, color: '#a89c86', cap: '#d8cdb8' }, { line: FAR, from: 0.6, to: 9, color: '#d6cbb6', free: false }, { line: FAR, wall: [W - 3, W + 5], at: -2.4, wide: 3.6, color: '#a89c86', cap: '#d8cdb8' }, { line: WEIR, wall: [W - 2, W + 0.55], at: 0, wide: 1.6, color: '#e9f4f7', cap: '#ffffff', free: false }, { line: beside(WEIR, 2.6), wall: [W - 2, W + 0.14], at: 0, wide: 2.6, color: '#cfe9f0', cap: '#dff2f6', free: false }],
    build({ set, up, r }) {
      const K = [['prg_house_a', 9.2, 11], ['prg_house_b', 11.2, 10.6], ['prg_house_c', 8, 10.6], ['prg_house_d', 12, 11], ['prg_house_e', 9.7, 10]], T = ['#ffffff', '#ffe9c4', '#ffd2b4', '#d8ecd2', '#fff0a8', '#f8dcd0'], o = { r, tints: T, sink: 0.5 };
      const busy = (u, v) => dist(u, v, ...from(BR, -74)) < 22 || dist(u, v, ...DANCE) < 14 || dist(u, v, 0, -96) < 30 || [R2, R4].some((q, i) => shelves[[1, 3][i]](u, v, 0) !== 0 && shelves[[1, 3][i]].d < 9.5);
      row(set, beside(NEAR, 12.5).filter(q => q[1] > -30).reverse(), K, { ...o, skip: busy }); row(set, beside(FAR, -12).filter(q => right(...q) < 14), K, { ...o, skip: (u, v) => dist(u, v, ...from(BR, 74)) < 26 || dist(u, v, 46, 62) < 18 });
      row(set, [[-68, -63], [-54, -62], [-34, -70]], K, { ...o, sizes: [0.86, 0.94], skip: busy });   // the coloured row by the bridge
      for (const [u, v, t, s, c] of [[-66, -100, 40, 0.62, 1], [-78, -114, 30, 0.6, 3], [-60, -128, 60, 0.6, 4], [-33, -92, -60, 0.6, 2], [-28, -110, -70, 0.62, 5], [-24, -130, -80, 0.6, 0], [-92, -106, 10, 0.62, 2], [-52, -146, 70, 0.6, 5]]) if (!busy(u, v)) set('prg_house_e', u, v, t, { size: s, sink: 0.3, room: 1, tint: T[c] });   // small ones in their gardens along the road
      row(set, [[-168, -112], [-142, -104], [-108, -92]], K, { ...o, skip: busy });
      MALA.fill(set, K, { ...o, skip: (u, v) => busy(u, v) || river(u, v).d - river(u, v).w < 27 });
      OLD.fill(set, K, { ...o, skip: (u, v) => shelves[0](u, v, 0) !== 0 && shelves[0].d < 8 || shelves[2](u, v, 0) !== 0 && shelves[2].d < 8 || river(u, v).d - river(u, v).w < 28 });
    },
    things: [
      ['prg_bridge', ...BR, { h: W, sink: 0, room: 2 }], ['prg_gate', ...from(BR, 70), 25, { h: W + 11.3, sink: 0.1 }], ['prg_gate', ...from(BR, -70), 25, { h: W + 11.3, sink: 0.1, size: 0.92 }], ['prg_bridge_b', ...B2, { h: W, sink: 0, room: 2 }],
      ['prg_palace', -128, 138, 24, { h: TOP, sink: 0.5 }], ['prg_palace', -38, 169, 16, { h: TOP, sink: 0.5 }], ['prg_cathedral', -84, 172, 20, { h: TOP, sink: 0.4, size: 1.08 }], ['prg_tyn', 108, 90, -8, { sink: 0.4 }], ['prg_clock', 71, 82, 6, { sink: 0.4 }], ['prg_dome', 46, 62, 10, { sink: 0.4, size: 1.05 }], ['prg_dance', ...DANCE, 24, { sink: 0.4, size: 0.9 }], ['prg_block', 0, -96, 30, { sink: 0.5 }], ['fountain', 88, 62, 0, {}],
      ['ferry', 88, -76, -20, { h: 'water', size: 0.7 }], ['yacht', 124, -84, -10, { h: 'water', size: 0.8 }], ['yacht', -58, 30, 130, { h: 'water', size: 0.7 }], ['canoe', 4, -26, 60, { h: 'water', sink: 0.05, room: 0 }], ['canoe', -26, 24, 100, { h: 'water', sink: 0.05, room: 0 }], ['market_stall', 82, 70, 20, {}], ['market_stall', 96, 56, 80, {}],
    ],
    trees: [...treesAlong(['tree_oak'], beside(FAR, -5).filter(q => dist(...q, ...from(BR, 66)) > 12), 8, 0.5, 0.7), ...treesAlong(['tree_oak'], beside(NEAR, 6).filter(q => dist(...q, ...from(BR, -66)) > 14), 9, 0.5, 0.7)],
    plant: [[5600, (u, v, h, rise, w) => {
      const d = hill(u, v), e = oldTown(u, v); if (e < 4 || right(u, v) < 4 || leftBank(u, v) < 3 || rise > 0.9 || shelves.some(s => (s(u, v, 0), s.d < 6)) || d < 19) return null; if (u > -170 && u < 140 && v < -72 && d > 60) return noise(u / 30, v / 30, 978) > -0.12 ? pick(w, [[0.17, ['tree_oak', 0.8 + 0.5 * w]], [0.03, 'tree_birch'], [0.05, 'tree_shrub']]) : pick(w, [[0.03, 'tree_oak'], [0.03, 'tree_shrub']]);
      if (d < 60 && u < -78 && u > -230) return (round(u / 7) + round(v / 7)) % 2 ? null : pick(w, [[0.5, ['tree_almond', 0.9]]]); if (d < 62) return pick(w, [[0.34, ['tree_oak', 0.8 + 0.7 * w]], [0.05, 'tree_birch']]); if (back(u, v) > 4) return pick(w, [[0.36, ['tree_oak', 0.9 + 0.8 * w]], [0.08, ['tree_fir', 0.9]], [0.04, 'tree_birch']]); return noise(u / 26, v / 26, 975) > 0.1 ? pick(w, [[0.20, 'tree_oak'], [0.06, 'tree_shrub']]) : pick(w, [[0.03, 'tree_apple'], [0.02, 'tree_oak']]);
    }]],
    fly: [
      { name: 'along the river and under the old bridge', kind: 'under', sea: true, way: [[198, -196, 56], [118, -171, 54], [81, -142, 62], [59, -117, 66], [52, -104, 65], [9, -14, 23], [4, -2, 23], [-2, 9, 23], [-5, 16, 30], [-23, 44, 38], [-71, 95, 54], [-81, 111, 59]], room: 8 },
      { name: 'between the two black towers', kind: 'between', sea: true, way: [[80, -130, 81], [91, -70, 60], [97, -10, 60], [101, 57, 76], [108, 89, 60], [111, 136, 68], [120, 190, 76]], room: 9 },
      { name: 'round the castle hill', kind: 'round', sea: true, way: [[-220, 59, 81], [-171, 83, 76], [-117, 103, 73], [-15, 88, 87], [46, 126, 94], [61, 185, 77], [31, 235, 54], [-28, 251, 78], [-107, 215, 71], [-170, 189, 63], [-229, 170, 58]], room: 12 },
    ],
  };
})();

// ---- Vienna: the giant wheel in the middle of a green park, right behind it the cathedral with its zigzag roof and one tall tower; the Danube runs up past them, and over on its far side lies the golden palace round its flower garden.
const VIENNA = (() => {
  const N = [[-60, -283], [232, 191], [-364, 1]], W = 2.9, FLAT = 8, MID = curve([[-106, -96, 17], [-98, -84, 36], [-88, -62, 48], [-77, -36, 44], [-59, -6, 36], [-30, 28, 32], [6, 54, 28], [40, 72, 24], [64, 84, 20], [76, 92, 17]], 7);
  const bankOf = s => MID.map((q, i) => { const a = MID[max(0, i - 1)], b = MID[min(MID.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]); return [q[0] + s * (b[1] - a[1]) / l * q[2] / 2, q[1] - s * (b[0] - a[0]) / l * q[2] / 2]; }), CITYB = bankOf(1), PARKB = bankOf(-1), water = ringAt([...CITYB, ...PARKB.slice().reverse()]);   // CITYB: the bank on the city's side
  const IN = [[-131, -91, 13, W], [-118, -97, 14, W], [-106, -96, 17, W]], OUT = [[76, 92, 17, W], [81, 97, 16, W], [102, 112, 16, W], [122, 122, 16, W]], inn = course(IN), out = course(OUT), ISLE = curve([[-93, -68, 4.5], [-87, -54, 6.5], [-81, -40, 6], [-75, -27, 4]], 6), wet = (u, v) => min(water(u, v), inn(u, v).d - inn(u, v).w, out(u, v).d - out(u, v).w);
  const mid = near([[-131, -91], [-118, -97], ...MID, [122, 122]]), MLINE = [[-131, -91], [-118, -97], ...MID, [122, 122]], city = (u, v) => { mid(u, v); const a = MLINE[mid.i], b = MLINE[mid.i + 1]; return (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]) < 0; };   // on the city's side of the river?
  const GAR = [-114, 53.5, 82, 63], PAL = [-114, 105], WING = [-167, 54], GLO = [-12, 113, -9], TOP = FLAT + 5, WHEEL = [41, -44, 82], OPERA = [126, -20], DOM = [107, 39, 3], HOF = [169, 21, -34];
  const RINGR = tidy(Array.from({ length: 25 }, (_, i) => [128 + 43 * cos(i * 15 * D), -16 + 33 * sin(i * 15 * D)]), 6), inRing = ringAt(RINGR), ringRoad = near(RINGR), BLOCKS = [[8, -101, 3], [47, -103, -2], [86, -102, 2], [126, -97, 6]];
  const ROAD = [[-143, -49], [-138, -62], [-130, -74], [-117, -85], [-84, -107], [-72, -105], [-63, -92], [-56, -78], [-49, -66], [-37, -61], [-18, -63], [2, -73], [24, -81], [60, -82.5], [96, -81], [117, -70], [126, -58], [128, -49]], road = near(ROAD);
  const wood = hills([[-196, 150, 74, 24], [-128, 200, 84, 30], [-34, 212, 74, 24], [-212, 40, 50, 16]], 991), OLDT = ringAt([[-20, -16], [6, -20], [30, -12], [50, -8], [56, 8], [48, 26], [50, 58], [34, 58], [10, 36], [-14, 16], [-30, -2]]);
  const TOWN = quarter({ at: [18, 14], turn: 40, w: 24, d: 23, lane: 5, n: 4, inside: (u, v) => OLDT(u, v) - 1, seed: 996, sway: 1 });
  const top = (u, v, h0) => {
    const e = wet(u, v); let h = FLAT + 0.6 * fbm(u / 40, v / 40, 993, 2) * smooth(0, 14, min(inRing(u, v), quad(u, v, [40, -84, 230, 70])));
    if (!city(u, v)) { h += wood(u, v) * smooth(4, 26, e) + 1.6 * noise(u / 34, v / 30, 992) * smooth(8, -10, v); h = mix(FLAT + 5.5 * smooth(18, 84, v), h, smooth(4, 24, quad(u, v, [-117, 66, 122, 112]))); }
    h = mix(TOP, h, smooth(1, 16, quad(u, v, [...GLO.slice(0, 2), 104, 24, GLO[2]]))); h = mix(h, h0, 0.55 * smooth(150, 195, hypot(u - 10, v)) * (wood(u, v) > 3 ? 0.2 : 1)); return min(h, W + 0.35 + 0.62 * max(0, e - 2.5));
  };
  const TRACK = tidy([[-84, -107], [-93, -115], [-104, -121], [-118, -126]], 5), PARK1 = tidy([[-114, 20], [-115, 6], [-124, -8], [-140, -12], [-153, -4], [-162, 10], [-167, 19]], 6), PARK2 = tidy([[-115, 6], [-104, -6], [-107, -22], [-122, -30], [-136, -24], [-124, -8]], 5), PARK3 = tidy([[-122, -30], [-132, -40], [-143, -49]], 5), PARK4 = tidy([[-72, 48], [-56, 62], [-40, 80], [-18, 96], [-13, 104]], 6), ways = [PARK1, PARK2, PARK3, PARK4, TRACK].map(near);
  return {
    id: 'vienna', pic: 'eu-vienna', name: 'Vienna', at: [48.229, 16.646], bearing: 60, rim: rims(N, [0, 0, 168], [-90, 60, 130], [90, -10, 115], [85, -60, 118], [10, 90, 120]), fade: 42, clear: [], wild: 0, drain: true, noLake: true, water: 'still', kind: 0.5,
    lakes: [{ n: 'the Danube River', level: W, ring: [...CITYB, ...PARKB.slice().reverse()], round: false, isles: ISLE.map(q => [q[0], q[1], q[2]]) }], rivers: [{ n: 'the Danube River', p: IN }, { n: 'the Danube River', p: OUT }],
    top: (u, v, h) => { const i = min(...ISLE.map(q => dist(u, v, q[0], q[1]) - q[2])); return i < 2 ? W + 0.35 + 0.5 * min(3.4, max(0, -i)) : top(u, v, h); },
    look(u, v, o) {
      const k = noise(u / 26, v / 26, 994), w = wet(u, v), n = noise(u / 8, v / 8, 998); reset(o, k > 0 ? [0.44, 0.61, 0.26] : MEADOW, 'meadow'); if (w < 0) return paint(o, 'lawn', 0.9); if (w < 4.2 + 1.2 * n) return land(o, [0.87, 0.80, 0.62]);
      if (!city(u, v)) {
        if (quad(u, v, GAR) < 0) return paint(o, 'parterre'); if (quad(u, v, [-114, 88.5, 96, 9]) < 0 || quad(u, v, [-157, 54, 5, 64]) < 0) return land(o, [0.86, 0.80, 0.66]); if (quad(u, v, [GLO[0], GLO[1], 100, 22, GLO[2]]) < 0) return land(o, [0.85, 0.81, 0.70]);
        if (wood(u, v) > 5 && k > -0.15) { land(o, WOODS); o.wood = 0.8; return; } if (quad(u, v, [-117, 50, 130, 110]) < 0 || v < 10 && k > -0.2) return paint(o, 'lawn', 0.95); return;
      }
      if (quad(u, v, [WHEEL[0], WHEEL[1] - 2, 46, 34, 0]) < 0) return land(o, [0.80, 0.77, 0.71]); if (dist(u, v, 12, -56) < 10) return land(o, [0.85, 0.79, 0.65]); if (BLOCKS.some(b => quad(u, v, [b[0], b[1], 15, 11, b[2]]) < 0.5)) return paint(o, 'lawn', 0.95);
      if (inRing(u, v) < 6 || quad(u, v, [...DOM.slice(0, 2), 82, 54, DOM[2]]) < 0 || OLDT(u, v) < 3 || quad(u, v, [HOF[0], HOF[1], 74, 34, HOF[2]]) < 0) return paint(o, 'town', 0.95); if (v < -62 + 3 * n && u > -30) return paint(o, 'town', 0.95); if (min(quad(u, v, [-47, -87, 13, 13, -14]), quad(u, v, [-39, -75, 18, 12, -14]), dist(u, v, -39, -50) - 6) < 2) return land(o, [0.80, 0.77, 0.71]); paint(o, 'lawn', 0.95);
    },
    city: { at: [40, -6], size: 1.0, style: 'vie', square: null, door: false, roads: () => false, houses: false, exact: true, streets: TOWN.streets },
    paths: [{ p: tidy(ROAD, 6), w: 6, kind: 'road', bridge: { kind: 'girder', paint: 'cream' } }, { p: RINGR, w: 7, kind: 'road', lay: true }, { p: tidy([[171, -16], [184, -20], [198, -26]], 5), w: 6, kind: 'road', lay: true }, { p: tidy([[88, -33], [76, -30], [68, -12], [58, 2], [54, 24], [55, 50]], 5), w: 5, kind: 'road', lay: true }, { p: tidy([[12, -56], [4, -48], [10, -36], [24, -22], [40, -20], [62, -24], [74, -32]], 5), w: 3.2, kind: 'dirt', lay: true }, { p: TRACK, w: 3.2, kind: 'dirt', lay: true }, ...[PARK1, PARK2, PARK3, PARK4].map(p => ({ p, w: 2.8, kind: 'foot', lay: true }))],
    build({ set, up, r }) {
      const T = ['#ffffff', '#fff4dc', '#fbe8c0', '#f4efe4', '#f6e0c8'], RED = [['prg_house_d', 12, 11], ['prg_house_b', 11.2, 10.6], ['vie_house_b', 11.8, 11.8], ['prg_house_d', 12, 11], ['prg_house_e', 9.7, 10]], o = { r, sink: 0.4, tints: T };
      TOWN.fill(set, RED, o); row(set, [[-32, -110], [-27, -96], [-19, -71]].reverse(), RED, { ...o, gap: 0.5 }); row(set, [[150, -64], [164, -52], [176, -40]], RED, { ...o, gap: 2 }); row(set, [[146, -78], [168, -68]], RED, { ...o, gap: 1 });
      BLOCKS.forEach(([u, v, t], i) => set('vie_block', u, v, t, { sink: 0.4, tint: T[i % 5] }));
    },
    things: [
      ['vie_giant', ...WHEEL, { sink: 0.2, room: 1, size: 1.4 }], ['vie_dom', ...DOM, { sink: 0.4, size: 1.25 }], ['vie_opera', ...OPERA, -6, { sink: 0.4 }], ['vie_hofburg', ...HOF, { sink: 0.6, size: [0.82, 1, 0.82] }], ['vie_carousel', 12, -56, 0, { room: 2, size: 1.25 }], ['vie_coaster', -8, -38, -10, { sink: 0.2, size: [0.8, 1.35, 0.85] }],
      ['vie_palace', ...PAL, 0, { sink: 0.4, size: [0.88, 1.1, 0.88] }], ['vie_palace', ...WING, 90, { sink: 0.8, size: [0.56, 0.95, 0.7] }], ['vie_gloriette', ...GLO, { h: TOP, sink: 0.1, size: [1, 1.34, 1] }], ['vie_needle', -39, -50, 0, { size: 0.86 }], ['vie_glass', -47, -87, -14, { size: [0.85, 0.72, 0.85] }], ['vie_glass', -37.5, -75, -14, { size: [0.7, 0.8, 0.7] }], ['vie_glass', -46.5, -75.5, -14, { size: [0.55, 0.42, 0.55] }],
      ['vie_house_c', 66, -70, 0, { sink: 0.4, tint: '#ffe28a' }], ['vie_house_a', 53, -70, 0, { sink: 0.4, tint: '#ffe9a6' }], ['prg_block', 96, -64, 4, { sink: 0.4 }],
      ['chi_fountain', -114, 53.5, 0, { size: 1.1, sink: 0.1 }], ['fountain', 104, -2, 0, { size: 0.7 }], ['tram', 100, 9.5, 40, { sink: 0, room: 0 }], ['tram', 150, -44, 28, { sink: 0, room: 0 }], ['tram', 60, -82.5, 0, { sink: 0, room: 0 }],
      ['ferry', -64, -22, 62, { h: 'water', size: 0.65 }], ['yacht', -76, -78, 60, { h: 'water', size: 0.9 }], ['yacht', 14, 58, 30, { h: 'water', size: 0.8 }], ['boat_paddle', -26, 31, 40, { h: 'water', size: 0.7 }], ...line('lamp', beside(ROAD.slice(8), 4.6), 22, { room: 0 }), ...line('lamp', beside(RINGR, 5), 26, { room: 0 }), ['bench', 22, -58, 0, { room: 0 }], ['bench', 2, -52, 60, { room: 0 }],
    ],
    trees: [...treesAlong(['tree_oak'], beside(RINGR, 7), 8, 0.5, 0.68), ...treesAlong(['tree_oak'], beside(RINGR, -7), 8, 0.48, 0.62), ...treesAlong(['tree_oak'], beside(CITYB, 9).filter(q => road(...q) > 7 && dist(...q, -39, -50) > 8 && dist(...q, 10, 40) > 0), 6.5, 0.6, 0.85), ...treesAlong(['tree_oak'], beside(PARKB, -9).filter(q => road(...q) > 8 && dist(...q, -12, 100) > 20), 6.5, 0.65, 0.95),
      ...treesAlong(['tree_oak'], [[-69, 24], [-69, 84]], 6, 0.45, 0.55), ...treesAlong(['tree_oak'], [[-154, 18], [-74, 18]], 7, 0.45, 0.55).filter(q => abs(q[1] + 114) > 6), ...ISLE.map((q, i) => [['tree_oak', 'tree_oak', 'tree_birch'][i % 3], q[0] + 1.5 * rnd(i, 1), q[1], 0.65 + 0.1 * (i % 3), i * 77]), ...BLOCKS.flatMap(([u, v], i) => [['tree_oak', u - 5.5, v - 1, 0.6, 40 * i], ['tree_oak', u, v + 1.5, 0.7, 60 * i], ['tree_oak', u + 5.5, v, 0.62, 90 * i]]), ...treesAlong(['tree_oak'], [[30, -86.6], [104, -86.2]], 7, 0.4, 0.5), ...treesAlong(['tree_oak'], [[28, -78.6], [76, -79]], 6, 0.42, 0.52)],
    plant: [[5200, (u, v, h, rise, w) => {
      const e = wet(u, v), k = noise(u / 26, v / 26, 994); if (e < 7 || rise > 1.2 || road(u, v) < 7 || ringRoad(u, v) < 9 || ways.some(f => f(u, v) < 4)) return null;
      if (!city(u, v)) { if (quad(u, v, GAR) < 8 || quad(u, v, [...PAL, 106, 30, 0]) < 4 || quad(u, v, [...WING, 28, 70, 0]) < 3 || quad(u, v, [GLO[0], GLO[1], 104, 30, GLO[2]]) < 3 || abs(u + 12 - 0.15 * (v - 113)) < 16 && v > 60) return null; if (wood(u, v) > 5) return k > -0.15 ? pick(w, [[0.38, ['tree_oak', 0.9 + 0.7 * w]], [0.05, 'tree_birch']]) : pick(w, [[0.04, 'tree_oak']]); const c = noise(u / 13, v / 13, 1001); return c > 0.32 ? pick(w, [[0.45, ['tree_oak', 0.85]], [0.05, 'tree_birch']]) : pick(w, [[0.025, 'tree_oak'], [0.015, 'tree_shrub']]); }
      if (inRing(u, v) < 9 || OLDT(u, v) < 5 || quad(u, v, [...DOM.slice(0, 2), 80, 52, DOM[2]]) < 3 || quad(u, v, [HOF[0], HOF[1], 78, 38, HOF[2]]) < 3 || v < -58 && u > -32 || quad(u, v, [-44, -76, 24, 34, -14]) < 3 || dist(u, v, -39, -50) < 8 || quad(u, v, [WHEEL[0], WHEEL[1], 52, 40, 0]) < 0 || quad(u, v, [-8, -38, 54, 26, -10]) < 1) return null; return pick(w, [[0.22, ['tree_oak', 0.75]], [0.05, 'tree_birch'], [0.04, 'tree_shrub']]);
    }]],
    fly: [
      { name: 'up the Danube and through the white arcade', kind: 'through', sea: true, way: [[-120, -227, 74], [-98, -128, 50], [-70, -63, 34], [-51, -4, 24], [-20, 77, 34], [-14, 100, 22], [-12, 113, 22], [-10, 126, 22], [-5, 141, 31], [19, 217, 57]], room: 8 },
      { name: 'round the giant wheel', kind: 'round', sea: true, way: [[114, -228, 79], [106, -160, 70], [126, -98, 57], [118, -33, 56], [87, 3, 54], [44, 13, 60], [4, -4, 53], [-21, -42, 58], [-21, -104, 57], [-9, -160, 62], [-6, -230, 70]], room: 9 },
    ],
  };
})();
// ---- Budapest: the wide Danube between a flat city and a green hill; a parliament like a crown at the water, four bridges, a palace with a green dome, white bastions, steaming baths.
// (the river in the middle of the city is a lake to the game, so that there can be an island in it)
const BUDAPEST = (() => {
  const N = [[-221, 203]], W = 2.9, FLAT = 8, MID = curve([[-108, 134, 16], [-84, 156, 28], [-52, 160, 46], [-28, 136, 68], [-17, 96, 82], [-6, 50, 84], [13, 4, 84], [39, -42, 86], [66, -84, 88], [86, -122, 74], [80, -148, 50], [58, -164, 36]], 7);
  const bankOf = s => MID.map((q, i) => { const a = MID[max(0, i - 1)], b = MID[min(MID.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]); return [q[0] + s * (b[1] - a[1]) / l * q[2] / 2, q[1] - s * (b[0] - a[0]) / l * q[2] / 2]; }), BUDA = bankOf(1), PEST = bankOf(-1), RING = [...BUDA, ...PEST.slice().reverse()], water = ringAt(RING);
  const IN = [[-128, 136, 16, W], [-111, 135, 16, W], [-98, 143, 18, W], [-88, 150, 22, W]], OUT = [[60, -163, 36, W], [30, -175, 28, W], [-6, -181, 24, W], [-42, -179, 20, W], [-75, -166, 16, W]], inn = course(IN), out = course(OUT), ISLE = curve([[-30, 130, 4], [-36, 138, 7], [-46, 147, 7], [-56, 152, 4]], 4);
  const HILL = curve([[-98, -104], [-102, -76], [-100, -30], [-102, 6], [-106, 32]], 6), hill = near(HILL), wood = hills([[-164, 66, 58, 40], [-166, 0, 58, 36], [-168, -50, 46, 28], [-150, -110, 46, 20], [-60, 214, 60, 26], [-110, 190, 50, 26], [100, 240, 70, 20], [170, 180, 70, 22]], 981), ROCK = [-118, 92, 24], rock = (u, v) => 40 * smooth(1.25, 0.7, hypot((u - ROCK[0]) / 38, (v - ROCK[1]) / 26) + 0.10 * noise(u / 9, v / 9, 982));
  const B = (i, n) => { const a = MID[max(0, i - 1)], b = MID[min(MID.length - 1, i + 1)]; return [MID[i][0], MID[i][1], atan2(b[1] - a[1], b[0] - a[0]) / D + 90 + n]; }, atV = v => { let k = 0; MID.forEach((q, i) => { if (abs(q[1] - v) < abs(MID[k][1] - v) && q[0] > -30) k = i; }); return k; }, CHAIN = B(atV(-56), 0), WHITE = B(atV(80), 0), GREENB = B(atV(114), 0);
  const ramps = [[CHAIN, 52, 12.5, 46], [WHITE, 55, 8.9, 40], [GREENB, 54, 8.9, 40]].flatMap(([P, x, h, l]) => [1, -1].map(s => [[...from(P, s * (x - 2)), W + h], [...from(P, s * (x + 8)), W + h - 0.3], [...from(P, s * (x + l)), FLAT + 0.4]])), shelves = ramps.map(shelfAt);
  const pest = ringAt([...PEST.filter(q => q[1] < 150 && q[1] > -146), [122, -128], [166, -84], [178, 0], [170, 90], [120, 160], [30, 186], [-6, 164]]);
  const CITY = quarter({ at: [118, 40], turn: 29, w: 44, d: 25, lane: 7, n: 6, inside: (u, v) => max(pest(u, v), 22 - water(u, v)), seed: 986, sway: 1.5, free: [[76, 26, 42, 98, 28], [138, 58, 40, 44, 29], ...ramps.filter((_, i) => i % 2 === 0).map(q => [q[1][0], q[1][1], 40, 16, 0])] });
  const BATHS = [-24, -61, -61], PARLS = [74, 25, -62], PARL = (u, v) => quad(u, v, [PARLS[0], PARLS[1], 92, 28, PARLS[2]]), BATH = (u, v) => quad(u, v, [BATHS[0], BATHS[1], 58, 34, BATHS[2]]);
  const top = (u, v, h0) => {
    const e = min(water(u, v), (inn(u, v).d - inn(u, v).w), out(u, v).d - out(u, v).w), left = pest(u, v) > 0 && u < 40 + 0.0 * v; let h = FLAT + 0.6 * fbm(u / 40, v / 40, 983, 2) + wood(u, v) * smooth(4, 26, e);
    if (left) { const d = hill(u, v); h = max(h, FLAT + 17 * (1 - smooth(15, 34, d + 2.5 * noise(u / 12, v / 12, 984)))); h = max(h, FLAT + rock(u, v)); } h = mix(h, h0, 0.6 * smooth(150, 190, hypot(u, v)) * (wood(u, v) > 3 ? 0.2 : 1)); h = e < 1.5 ? min(h, W + 1 + 2.6 * max(0, e)) : min(h, W + 4.6 + 0.8 * e);
    for (const s of shelves) if (s.d !== undefined) { const q = s(u, v, h, 4.2, 8); h = s.d < 12.2 ? max(q, min(h, s.y + 6)) : h; if (s.d < 4.2) h = s.y; } return h;
  };
  return {
    id: 'budapest', pic: 'eu-budapest', name: 'Budapest', at: [47.482, 19.123], bearing: 340, rim: rims(N, [0, 0, 182], [20, 100, 140], [-60, 20, 140]), fade: 42, clear: [], wild: 0, drain: true, noLake: true, water: 'still', kind: 0.5,
    lakes: [{ n: 'the Danube River', level: W, ring: RING, round: false, isles: ISLE.map(q => [q[0], q[1], q[2]]) }], rivers: [{ n: 'the Danube River', p: IN }, { n: 'the Danube River', p: OUT }], top: (u, v, h) => { const i = min(...ISLE.map(q => dist(u, v, q[0], q[1]) - q[2])); return i < 0 ? W + 2.2 : top(u, v, h); },
    look(u, v, o) {
      const k = noise(u / 26, v / 26, 985); reset(o, k > 0 ? [0.44, 0.61, 0.26] : MEADOW, 'forest'); if (water(u, v) < 0) return paint(o, 'lawn', 0.9); if (pest(u, v) < 6) return paint(o, 'town', 0.95); if (rock(u, v) > 3 && u < 0 && rock(u, v) < 39) { o.rock = 1; o.tone = 0.5; land(o, [0.42, 0.56, 0.26]); return paint(o, 'granite', 0.9); }
      if (wood(u, v) > 5) { land(o, WOODS); o.wood = 0.8; return; } const d = hill(u, v); if (d < 13) return paint(o, 'town', 0.8); if (d < 38) return land(o, [0.40, 0.56, 0.24]); if (u < 60 && water(u, v) < 76 && BATH(u, v) > 16 && k < 0.45 && v > -84 || u < -20 && v < -98 && v > -150 && Math.abs(v + 100 - (u + 30) * 0.3) < 14) paint(o, 'town', 0.85);
    },
    city: { at: [102, 14], size: 1.45, style: 'bud', square: null, door: false, roads: () => false, houses: false, exact: true, streets: CITY.streets },
    paths: ramps.map((p, i) => ({ p: [...p.map(q => [q[0], q[1]]), ...(i === 1 ? [[-52, -107], [-84, -118], [-122, -128]] : [])], w: 6, kind: 'road', lay: true })),
    paving: [{ line: PEST, from: 0.6, to: 9, color: '#d8cfbd', free: false }, { line: PEST, wall: [W - 3, W + 4.2], at: -2.4, wide: 3.6, color: '#b3a994', cap: '#ddd3bf' }, { line: BUDA, from: -9, to: -0.6, color: '#d8cfbd', free: false }, { line: BUDA, wall: [W - 3, W + 4.2], at: -1.2, wide: 3.6, color: '#b3a994', cap: '#ddd3bf' }],
    build({ set, up, r }) {
      CITY.fill(set, [['bud_house_a', 13, 12], ['bud_house_b', 11.7, 11.6], ['bud_house_d', 10.2, 11.6], ['bud_house_b', 11.7, 11.6]], { r, sink: 0.4, tints: ['#ffffff', '#fff0cc', '#ffe2a6', '#f6d8b8', '#f2ecdc', '#ffd9a0'], skip: (u, v) => shelves.some(s => (s(u, v, 0), s.d < 9)) });
      const K = [['bud_house_a', 13, 12], ['bud_house_b', 11.7, 11.6], ['bud_house_d', 10.2, 11.6], ['bud_house_c', 15.3, 14], ['bud_house_b', 11.7, 11.6]], T = ['#ffffff', '#fff0cc', '#ffe2a6', '#f6d8b8', '#ffd9a0', '#f7e3dc'], BR = [CHAIN, WHITE, GREENB], out_ = (u, v) => shelves.some(s => (s(u, v, 0), s.d < 9.5)) || BR.some(q => quad(u, v, [q[0], q[1], 116, 20, q[2]]) < 0) || out(u, v).d < 22;
      const o = { r, tints: T, sink: 0.4 }, busy = (u, v) => out_(u, v) || hill(u, v) < 27 || BATH(u, v) < 9 || pest(u, v) < 8 || dist(u, v, ROCK[0], ROCK[1]) < 44;
      for (const [d, a] of [[12, 128], [38, 110], [64, 60]]) { for (const L of pieces(beside(BUDA, d), q => q[1] < a && q[1] > -96)) { row(set, L, K, { ...o, skip: busy }); if (d > 12) row(set, beside(L, -0.6).reverse(), K, { ...o, skip: busy }); } }   // rows along the green bank, back to back
      for (const P of [[[-118, -136], [-76, -128], [-34, -112]], [[-36, -96], [-76, -111], [-112, -118]]]) row(set, P, K, { ...o, sizes: [0.86, 0.94], skip: (u, v) => out_(u, v) || BATH(u, v) < 8 || hill(u, v) < 24 });
      for (const L of pieces(beside(PEST, -12), q => q[1] < 150)) row(set, L.reverse(), K, { ...o, skip: (u, v) => out_(u, v) || PARL(u, v) < 8 });
    },
    things: [
      ['bud_chain', ...CHAIN, { h: W, sink: 0, room: 2 }], ['bud_white', ...WHITE, { h: W, sink: 0, room: 2 }], ['bud_green', ...GREENB, { h: W, sink: 0, room: 2 }], ['bud_parliament', ...PARLS, { sink: 0.4, size: 0.86 }], ['bud_palace', -99, -56, 82, { h: FLAT + 17, sink: 0.4, size: 0.86 }], ['bud_bastion', -88, 12, 90, { h: FLAT + 17, sink: 0.5, size: 0.86 }], ['bud_matthias', -106, 14, 90, { h: FLAT + 17, sink: 0.4, size: 0.92 }], ['bud_citadel', ROCK[0], ROCK[1], 20, { h: FLAT + 39, sink: 0.6 }], ['bud_bath', ...BATHS, { sink: 0.3, size: 0.8 }], ['bud_basilica', 138, 58, 29, { sink: 0.4 }],
      ['ferry', -4, 0, 110, { h: 'water', size: 0.6 }], ['ferry', 70, -104, 118, { h: 'water', size: 0.7 }], ['barge_tow', 6, 26, 110, { h: 'water', size: 0.8 }], ['yacht', 34, -14, 60, { h: 'water', size: 0.8 }],
    ],
    falls: [{ steam: [...from(BATHS, 0, -6.5)], h: 12, size: 0.8, w: 0.6 }],
    trees: [...treesAlong(['tree_oak'], beside(PEST, -5), 9, 0.5, 0.7), ...treesAlong(['tree_oak'], beside(BUDA, 5), 9, 0.5, 0.7), ...ISLE.flatMap((q, i) => spot(['tree_oak', 'tree_birch', 'tree_maple'], [[q[0] - 4, q[1] + rnd(i, 1)], [q[0] + 4, q[1] + 2 * rnd(i, 2)]], 0.7, 1))],
    plant: [[5600, (u, v, h, rise, w) => {
      const e = water(u, v), d = hill(u, v); if (e < 6 || pest(u, v) < 4 || rise > 1.2 || inn(u, v).d < 11 || out(u, v).d < 20 || shelves.some(s => (s(u, v, 0), s.d < 6)) || BATH(u, v) < 3 || dist(u, v, ROCK[0], ROCK[1]) < 24 || d < 17) return null;
      if (d < 36 || rock(u, v) > 2 && u < 0) return pick(w, [[0.34, ['tree_oak', 0.7 + 0.8 * w]], [0.05, 'tree_birch']]); if (wood(u, v) > 3) return pick(w, [[0.38, ['tree_oak', 0.9 + 0.8 * w]], [0.05, 'tree_birch'], [0.03, 'tree_poplar']]); return pick(w, [[0.06, 'tree_oak'], [0.04, 'tree_shrub']]);
    }]],
    fly: [
      { name: 'under the chain bridge', kind: 'under', sea: true, way: [[128, -200, 50], [98, -146, 32], [72, -98, 17], [49, -58, 11], [28, -24, 18], [12, 12, 30], [-2, 52, 46], [-18, 100, 60], [-34, 150, 62]], room: 8 },
      { name: 'round the dome of the parliament', kind: 'round', sea: true, way: [[19, -209, 64], [24, -130, 51], [4, -70, 47], [-12, 12, 31], [12, 62, 47], [60, 82, 49], [108, 67, 46], [137, 21, 57], [129, -50, 52], [86, -110, 53]], room: 12 },
    ],
  };
})();

// ---- Hallstatt: a village stacked up the slope between a dark lake and a cliff, a church with a steeple like a needle on its point of land; grey limestone all round.
const HALLSTATT = (() => {
  const N = [[114, 223], [-222, -186], [323, 69], [64, -412], [10, 428]], L = 14;
  const LAKE = [[36, -146], [34, -114], [28, -96], [22, -80], [10, -70], [-6, -64], [-9, -56], [-2, -49], [-9, -38], [-16, -20], [-22, 4], [-30, 28], [-46, 50], [-72, 62], [-102, 64], [-126, 56], [-138, 38], [-128, 16], [-110, -2], [-98, -20], [-86, -36], [-72, -46], [-66, -54], [-68, -66], [-82, -76], [-98, -88], [-110, -106], [-112, -134], [-84, -154], [-26, -160], [14, -158]], lake = ringAt(curve(LAKE, 5, true));
  const LOOK = [112, -50, -62], TRACK = tidy([[62, -96], [76, -86], [92, -74], [108, -64], [124, -58]], 5);
  // The great wall with its snow behind the village, two more to the left of it with a valley between them, and the dark wooded slope over the little castle.
  const wall = massif(941, L, [
    { p: [[96, 74, 96], [72, 92, 128], [40, 106, 158], [10, 116, 150], [-10, 122, 112]], foot: 72, wall: [0.20, 0.52], drop: [0.90, 0.38] },
    { p: [[-36, 142, 118], [-46, 144, 136], [-58, 142, 112]], foot: 62, wall: [0.10, 0.52], drop: [0.86, 0.36] },
    { p: [[-160, 78, 90], [-136, 102, 118], [-108, 116, 134], [-84, 122, 104]], foot: 58, wall: [0.16, 0.52], drop: [0.90, 0.40] },
    { p: [[-176, -110, 62], [-172, -60, 82], [-166, -6, 94], [-164, 40, 78]], foot: 58, wall: [0.30, 0.50], drop: [0.74, 0.44] },
  ]);
  const RIM = [[86, -132], [82, -100], [96, -70], [92, -44], [76, -20], [62, 8], [66, 34], [96, 48], [150, 44], [172, 20], [170, -120]], crag = ringAt(RIM);   // the wooded wall behind the village
  const TER = [0, 12.5, 25, 37.5, 50], step = d => { if (d < 1) return 0; const i = min(3, floor(d / 12.5)), k = d / 12.5 - i; return 5.4 * (i + smooth(0.72, 1, k)); };   // steps of 12.5 m for the rows of houses
  const shore = (u, v) => lake(u, v), ntr = near(TRACK), village = (u, v) => smooth(-22, -8, u) * smooth(-146, -128, v) * smooth(14, -8, v);
  const ground = (u, v, h0) => {
    const w = lake(u, v), f = fbm(u / 30, v / 30, 943, 3), k = village(u, v), right = smooth(-52, -20, u + 0.45 * v + 10); let h = mix(L + 1.4 + 0.10 * max(0, w) + 2.4 * f * smooth(4, 20, w), L + 1.5 + 0.55 * max(0, w - 2) + 2 * f * smooth(4, 20, w), right);
    if (w > 0) h = mix(h, L + 1.5 + step(w - 1.5), k * smooth(70, 48, w)); h = mix(h, h0, 0.8 * smooth(108, 165, hypot(u, v + 10)) * smooth(-90, -130, v)); return h;
  };
  const wood = (u, v, h) => { const d = crag(u, v) + 3 * noise(u / 12, v / 12, 944), cl = smooth(52, 26, hypot(u - LOOK[0], (v - LOOK[1]) * 0.7)); if (d > 16) return h; const t = 66 + 14 * noise(u / 40, v / 40, 945) + 0.10 * clamp(-d, 0, 60) + 26 * smooth(-20, -44, d) * smooth(-110, -40, v) - 26 * smooth(-70, -130, v), c = mix(20, t, smooth(162, 122, hypot(u * 0.85, v + 10))); h = max(h, d > 0 ? mix(h + 7, h, d / 16) : mix(h + 7, c, smooth(mix(0, -13, cl), mix(-46, -27, cl), d)) + 7 * smooth(-4, -12, d) * smooth(0.05, 0.3, noise(u / 24, v / 24, 948))); const k = dist(u, v, LOOK[0] + 9, LOOK[1] + 4); return k < 22 ? max(h, mix(68, h, smooth(12, 18, k))) : h; };
  return {
    id: 'hallstatt', pic: 'eu-town-hallstatt', name: 'Hallstatt', at: [47.966, 14.092], bearing: 200, rim: rims(N, [0, 0, 160], [-60, 60, 130], [40, -70, 120], [-50, -80, 110]), fade: 38, clear: [], wild: 0, drain: true, noLake: true, water: 'still', kind: 0.2,
    bend: (u, v, n) => { const r = hypot(u, v + 20); return r < 186 && /Danube|Inn/.test(n || '') ? [u * 186 / (r || 1), (v + 20) * 186 / (r || 1) - 20] : [u, v]; },   // the great rivers run round the lake
    lakes: [{ n: 'Lake Hallstatt', level: L, ring: LAKE }],
    falls: [{ p: [[22, 84], [12, 68], [2, 52]], w: 2.4, mist: 0.4 }, { p: [[-112, 98], [-108, 84], [-104, 70]], w: 2.2, mist: 0.4 }],
    top(u, v, h0) { const g = ground(u, v, h0), w = lake(u, v); return max(g, w > 3 ? wall(u, v) : -99, w > 6 ? wood(u, v, g) : g); },
    look(u, v, o) {
      const g = ground(u, v, L), m = wall(u, v), z = wall.w, i = wall.i, d = crag(u, v), w = lake(u, v), n = noise(u / 9, v / 9, 946), k = noise(u / 26, v / 26, 947); reset(o, k > 0 ? ALP : MEADOW, 'forest'); o.floor = L; if (w < -1.5) return;
      if (m > g + 1 && m > (d < 0 ? 84 : 0)) {
        if (z === 2 || i === 3 && n < 0.5 || n + 0.5 * k > (z ? 0.42 : 0.75)) { land(o, k > 0.1 ? WOODS : [0.33, 0.48, 0.22]); o.wood = 0.8; return; }   // woods on the feet, and on ledges in the wall
        o.rock = 1; o.tone = 0.85; o.snow = i === 3 ? 400 : 112 + 14 * n + 8 * k; paint(o, 'greywall'); land(o, z ? [0.50, 0.55, 0.42] : [0.46, 0.55, 0.33]); return;
      }
      if (d < 4) { o.wood = 0.8; land(o, k > 0.2 ? [0.36, 0.52, 0.24] : WOODS); if (hypot(u - LOOK[0], (v - LOOK[1]) * 0.7) < 44 && d < -8 && d > -34 || d > -40 && n + 0.6 * k > 0.42) { o.rock = 1; o.tone = 0.8; paint(o, 'greywall', 0.9); } return; } if (w < 3 && village(u, v) < 0.5) return land(o, [0.60, 0.62, 0.46]); if (village(u, v) > 0.5 && w < 52) return land(o, k > 0.3 ? [0.66, 0.66, 0.52] : [0.44, 0.60, 0.27]);
    },
    things: [
      ['hal_church', 0, -57, -60, { size: 1.12, h: L + 1.2 }], ['hal_upper', 47, -58, -60, { size: 1, h: L + 12 }], ['hal_chapel', 66, -112, -80, { size: 1.05 }], ['hal_castle', -91, -62, 40, { size: 0.95 }], ['hal_skywalk', ...LOOK, { size: 1.15, h: 68.4, sink: 0, room: 3 }], ['hal_lift', 78, -84.5, 37, { sink: -0.4, room: 0 }], ['hal_lift', 104, -66, 34, { sink: -0.4, room: 0 }], ['yacht', -50, -14, 70, { h: 'water', size: 0.7 }], ['canoe', -30, -112, -30, { h: 'water', sink: 0.05, room: 0 }], ['canoe', 12, -84, 60, { h: 'water', sink: 0.05, room: 0 }], ['canoe', 20, -104, 80, { h: 'water', sink: 0.05, room: 0 }], ['canoe', -34, -52, 20, { h: 'water', sink: 0.05, room: 0 }],
      ['chalet', -112, -58, 60], ['hal_house_c', -118, -76, 80], ['dol_hay', -100, -44, 20], ['chalet', -92, 116, 0], ...fences([[-104, -52], [-114, -46], [-126, -50]]),
    ],
    build({ set, up, r }) {
      const K = [['hal_house_a', 9.6, 9.6], ['hal_house_b', 10, 9.6], ['hal_house_c', 8.6, 9.4], ['hal_house_d', 11.1, 9.8], ['hal_house_e', 9.6, 9.4], ['hal_house_f', 7.8, 8.6], ['hal_house_g', 11.4, 10]], S = curve([[34, -138], [33, -114], [28, -96], [22, -80], [10, -70]], 3), S2 = curve([[-2, -49], [-9, -38], [-16, -20], [-22, 4], [-29, 25]], 3);   // rows along the shore, their fronts to the water
      const skip = (u, v) => dist(u, v, 47, -58) < 14 || dist(u, v, 0, -57) < 15 || dist(u, v, 66, -112) < 9 || crag(u, v) < 6, o = { r, sink: 0.5, up, sizes: [0.8, 0.96], skip, sway: 5 };
      for (const [d, a, m] of [[3.5, 1.2, 0.04], [16, 1.8, 0.10], [28.5, 2.6, 0.16], [41, 3, 0.2]]) { row(set, beside(S, d).reverse(), K, { ...o, gap: a, miss: m }); row(set, beside(S2, d).reverse(), K, { ...o, gap: 1.4 * a, miss: m + 0.12 }); }
      for (const [u, v, t] of along(beside(S, -1.5), 12.5, 5).slice(0, 6)) set('hal_boathouse', u, v, t + 90 + 180, { h: L, sink: 0, room: 0, size: 0.85 });
    },
    trees: [...spot(['tree_fir', 'tree_oak', 'tree_fir'], [[-104, -58], [-98, -50], [-82, -52], [-84, -58], [-110, -66], [-120, -64], [-104, -40], [-122, -90], [-128, -80], [44, -140], [50, -132], [60, -138], [70, -126], [-108, 100], [-86, 106], [-70, 108]], 0.9, 1.4)],
    plant: [[8600, (u, v, h, rise, w) => {
      const l = lake(u, v), d = crag(u, v), m = wall(u, v), z = wall.w; if (l < 5 || rise > (m > L + 4 ? 2.4 : 1.7) || h > 128 || ntr(u, v) < 5 || dist(u, v, LOOK[0], LOOK[1]) < 10 ) return null; if (village(u, v) > 0.4 && l < 52 && d > 4) return pick(w, [[0.10, ['tree_shrub', 1.1]], [0.05, ['tree_oak', 0.5]], [0.03, ['tree_fir', 0.6]]]);
      if (d < 0 || m > L + 4) return h > 84 || m > L + 4 && z < 2 ? pick(w, [[0.12, ['tree_fir', 0.6]]]) : pick(w, [[0.40, ['tree_fir', 0.7 + 0.9 * w]], [0.10, ['tree_oak', 0.8]], [0.05, 'tree_birch']]); if (u < -60 && v < -30) return pick(w, [[0.05, 'tree_oak'], [0.05, ['tree_fir', 0.9]], [0.04, 'tree_shrub']]); return pick(w, [[0.32, ['tree_fir', 0.8 + w]], [0.07, 'tree_oak'], [0.03, 'tree_birch']]);
    }]],
    paths: [{ p: tidy([[36, -190], [44, -164], [40, -140], [38.5, -114], [33, -94], [26, -78], [14, -66], [6, -50], [-3, -38], [-13, -20], [-20, 0]], 6), w: 3.6, kind: 'dirt', lay: true }, { p: tidy([[-112, -68.5], [-104, -63], [-98, -60]], 6), w: 3.4, kind: 'dirt', lay: true }, { p: TRACK, w: 3, kind: 'rail', lay: true }],
    fly: [
      { name: 'low over the lake, round the steeple', kind: 'round', sea: true, way: [[-70, -240, 59], [-39, -174, 40], [-19, -119, 37], [-23, -75, 35], [-30, -45, 40], [-33, -13, 54], [-51, 39, 80], [-75, 66, 61], [-77, 68, 98]], room: 12 },
      { name: 'along the cliff over the roofs', kind: 'over', sea: true, way: [[70, -229, 82], [57, -171, 64], [51, -118, 56], [43, -84, 55], [22, -49, 72], [2, -10, 69], [-22, 26, 86], [-54, 70, 110], [-86, 139, 143]], room: 10 },
    ],
  };
})();

// ---- A walled town in Bavaria: a round wall with a wooden walk and many towers, crooked half-timbered houses, a maypole; a double stone bridge leads from its gate over the river.
const BAVARIA = (() => {
  // The town lies on a gentle slope that leans towards the viewer, so that one looks in over its wall.
  const N = [[158, -250], [-262, -16]], T = [-18, 20], H = 26, R = 82, ring = (a, r = R) => [T[0] + r * cos(a * D), T[1] + r * sin(a * D)], G1 = -131, G2 = -25, BRC = ring(G2, R + 63.5);
  const lean = (u, v) => 29.3 + 0.16 * (v - T[1]) + 0.03 * (u - T[0]);
  const RIVER = [[92, -159, 9, 2.9, 0.2], [84, -130, 12, 2.9, 0.4], [84, -100, 15, 2.9, 0.4], [95, -71, 17, 2.9, 0.4], [111, -41, 18, 2.9, 0.3], [131, -13, 16, 2.9, 0.4], [156, 0, 14, 2.9, 0.4], [178, -14, 12, 2.9, 0.4], [188, -46, 11, 2.9, 0.3], [180, -76, 10, 2.9, 0.3], [162, -98, 9, 2.9]], river = course(RIVER);
  const MAIN = [[76, 128, 6, 7.6, 0.2], [44, 134, 7, 7.0], [2, 133, 8, 6.2], [-46, 124, 8, 5.2], [-88, 102, 9, 4.4], [-112, 66, 9, 3.6], [-122, 32, 9, 2.9], [-134, 14, 9, 2.7], [-156, 11, 9, 2.6]], main = course(MAIN);
  const inTown = (u, v) => dist(u, v, T[0], T[1]), END = from([...BRC, G2], 54), OUTR = [[...END, H - 0.2], [...from([...BRC, G2], 64), H - 1], [164, -78, H - 2]], shelf = shelfAt(OUTR), OUT1 = [[...ring(G1, R + 5), lean(...ring(G1, R))], [...ring(G1, R + 17), 14.6], [-80, -76, 13.4], [-66, -110, 12.2], [-52, -176, 11]], shelf1 = shelfAt(OUT1);
  const back = hills([[-150, 80, 60, 18], [-90, 160, 70, 22], [0, 190, 90, 20], [90, 176, 70, 24], [150, 90, 70, 22], [-160, -80, 46, 10]], 991);
  const top = (u, v, h0) => {
    const d = inTown(u, v), f = fbm(u / 34, v / 34, 992, 3); const H0 = lean(...ring(atan2(v - T[1], u - T[0]) / D)); let h = mix(H0, min(H0, 15 + 3 * f), smooth(R + 8, R + 76, d)); h += 3.5 * dome(u, v, -40, -108, 60, 1.4, 1) * smooth(R + 10, R + 26, d); h = max(h, 9 + back(u, v)); h = mix(h, h0, 0.6 * smooth(140, 185, hypot(u - 10, v)));
    const far = dist(u, v, END[0] + 4, END[1] - 3); h = max(h, mix(H - 0.2, 8, smooth(9, 50, far))); const r = river(u, v), m = main(u, v); h = bank(h, r.d - r.w, r.y, { slope: 0.72, flat: 4, up: 0.8 }); if (m.d < 70) h = bank(h, m.d - m.w, m.y, { slope: 0.5, flat: 4, up: 0.8 }); if (d < R + 6) h = lean(u, v); if (dist(u, v, ...ring(G2, R + 6)) < 9) h = H; h = shelf(u, v, h, 4, 6); return d > R + 6 ? shelf1(u, v, h, 4, 8) : h;
  };
  const WAYS = [G1, G2, 62, 150], arcs = (r, a0, a1) => Array.from({ length: max(2, round(abs(a1 - a0) / 6)) + 1 }, (_, i, A) => ring(a0 + (a1 - a0) * i / max(2, round(abs(a1 - a0) / 6)), r)), LANE = arcs(60, 0, 366), LANE2 = arcs(32.5, 0, 366), FIELD = [[-34, -118, 34, 22, 8, 'hops'], [2, -112, 34, 26, -6, 'soil'], [-92, -104, 34, 28, 14, 'wheat'], [34, -98, 26, 30, -4, 'wheat'], [-112, -50, 34, 40, 10, 'wheat'], [36, -140, 40, 26, 0, 'greens'], [-20, -150, 44, 26, 6, 'wheat'], [118, 40, 36, 34, 20, 'wheat'], [96, 74, 40, 26, 30, 'greens'], [-108, -140, 40, 30, 0, 'greens']];
  const field = (u, v) => { for (const q of FIELD) if (quad(u, v, q) < 0) return q[5]; return null; };
  return {
    id: 'bavaria', pic: 'eu-town-bavaria', name: 'a walled town in Bavaria', at: [50.014, 10.182], bearing: 20, rim: rims(N, [0, 0, 170], [90, -10, 125], [-20, 60, 140]), fade: 36, clear: [], wild: 0, drain: true, noLake: true, water: 'turquoise', rivers: [{ n: 'the Danube River', p: RIVER }, { n: 'the Main River', p: MAIN }], top,
    look(u, v, o) {
      const k = noise(u / 26, v / 26, 993), d = inTown(u, v); reset(o, k > 0 ? ALP : MEADOW); if (d < R - 2) return paint(o, 'town', 0.95); const q = field(u, v); if (q && river(u, v).d > 20) return q === 'hops' ? land(o, [0.52, 0.42, 0.28]) : paint(o, q);
      const r = river(u, v), e = r.d - r.w; if (e < 4) { land(o, [0.78, 0.75, 0.66]); return paint(o, 'gravel', 0.6); } if (back(u, v) > 4) { land(o, WOODS); o.wood = 0.8; return; } if (e < 26 && d > R + 4) land(o, [0.40, 0.57, 0.24]);
    },
    city: { at: T, size: 0.94, style: 'bav', square: null, door: false, roads: () => false, houses: false, exact: true, streets: [...lines('major', ...WAYS.map(a => [ring(a, 76), ring(a, 60), ring(a, 46), ring(a, 32.5), ring(a, 14)])), ...lines('minor', LANE, LANE2)] },
    paths: [{ p: OUTR.map(q => [q[0], q[1]]), w: 5.4, kind: 'dirt', lay: true }, { p: OUT1.map(q => [q[0], q[1]]), w: 5.4, kind: 'dirt', lay: true }], paving: [{ ring: arcs(19, 0, 354), color: '#d9cdb6' }],
    build({ set, r }) {
      const K = [['bav_house_a', 9.8, 10.6], ['bav_house_b', 11.6, 10.2], ['bav_house_c', 8.8, 11], ['bav_house_d', 10.4, 10.2], ['bav_house_e', 9.3, 9.6]], o = { r, gap: 0.2, sink: 0.3, sizes: [0.86, 1], tints: ['#ffffff', '#ffe9bf', '#f5c98e', '#f4b7a2', '#cfe2bd', '#c4d8ea', '#fff3d2'] };
      const off = (u, v) => { const a = atan2(v - T[1], u - T[0]) / D, q = inTown(u, v); return WAYS.some(w => { const x = abs(((a - w) % 360 + 540) % 360 - 180); return x < 60 && q * sin(min(90, x) * D) < (q < 30 ? 6.4 : 7.8); }) || quad(u, v, [16, 58, 42, 22, 30]) < 5 || quad(u, v, [-19, 48, 24, 16, 0]) < 5 || dist(u, v, ...ring(-104, 41)) < 9 || dist(u, v, ...ring(-94, 51)) < 7; };
      row(set, arcs(63.4, 360, 0), K, { ...o, skip: off }); row(set, arcs(56.6, 0, 360), K, { ...o, gap: 2, skip: off }); row(set, arcs(35.6, 360, 0), K, { ...o, skip: off, sizes: [0.84, 0.94] }); row(set, arcs(19.6, 360, 0), K, { ...o, skip: off, sizes: [0.8, 0.9] });
      const put = (a, k, o) => { const [u, v] = ring(a); set(k, u, v, face(cos(a * D), sin(a * D)), { sink: 0.5, room: 0.5, ...o }); }; put(G1, 'bav_gate', { h: 18, sink: 0.1, room: 2 }); put(G2, 'bav_gate', { sink: 0.1, room: 2 });
      const run = (a0, a1, n) => { const d = (a1 - a0) / n, s = 2 * R * sin(d / 2 * D) / 14; for (let i = 0; i < n; i++) put(a0 + d * (i + 0.5), 'bav_wall', { size: [s * 1.02, 0.8, 1] }); return Array.from({ length: n - 1 }, (_, i) => a0 + d * (i + 1)); };
      const J = [...run(G1 + 13.5, G2 - 13.5, 6), ...run(G2 + 13.5, G1 + 346.5, 20)], TW = ['bav_round', 'bav_square', 'bav_timber', 'bav_round', 'bav_timber']; J.filter((_, i) => i % 2 === 1).forEach((a, i) => put(a, TW[i % 5], {}));
      for (let i = 0; i < 6; i++) set('crop_hops', -46 + 12 * (i % 3) * 1, -124 + 15 * floor(i / 3), 8, { sink: 0.2, room: 0, size: [0.5, 1, 1] });
    },
    things: [
      ['bav_bridge', ...BRC, G2, { h: 2.9, sink: 0, room: 2 }], ['bav_hall', -19, 48, 0, { sink: 0.3 }], ['bav_church', 16, 58, 30, { sink: 0.3, size: 0.86 }], ['bav_maypole', -10, 24, 0, { sink: 0.2, size: 1.1 }], ['bav_plon', ...ring(-104, 41), -14, { sink: 0.3 }], ['bav_square', ...ring(-94, 51), 0, { sink: 0.3, size: 0.9, room: 0 }], ['fountain', -24, 18, 0, { size: 0.7 }], ...[[-31, 25, 60], [-16, 8, 10], [-25, 32, 100]].map(([u, v, t]) => ['market_stall', u, v, t, {}]),
      ['bav_onion', -120, -82, 10, { size: 0.95 }], ...[[-106, -74, 20, 'a'], [-132, -92, 60, 'c'], [-108, -88, -20, 'e'], [-130, -72, 100, 'b'], [-96, -80, 0, 'd']].map(([u, v, t, k]) => ['bav_house_' + k, u, v, t, { size: 0.9, tint: ['#fff3d2', '#f5c98e', '#ffffff', '#f4b7a2', '#ffe9bf']['abcde'.indexOf(k)] }]), ['barn', 40, -118, 30, { size: 0.8 }], ...[[24, -90], [28, -86], [30, -92], [-70, -84], [-74, -80]].map(([u, v], i) => ['hay', u, v, i * 40, {}]), ['bav_house_b', 58, -112, -40, { size: 0.9 }], ...fences([[16, -98], [16, -124]], [[-14, -96], [-14, -122]]),
    ],
    trees: [...spot(['tree_apple', 'tree_apple', 'tree_oak'], [[-64, -70], [-58, -76], [-72, -72], [-80, -66], [-68, -62], [28, -72], [36, -76], [46, -70], [40, -84], [52, -80], [-112, -30], [-108, -20], [-114, -10], [-108, 4], [62, -90], [66, -76], [20, -72], [10, -76]], 0.9, 1.2)],
    plant: [[5200, (u, v, h, rise, w) => {
      const d = inTown(u, v), r = river(u, v), m = main(u, v), e = min(r.d - r.w, m.d - m.w); if (d < R + 10 || e < 3 || rise > 0.9 || field(u, v)) return null; shelf(u, v, 0); shelf1(u, v, 0); if (shelf.d < 6 || shelf1.d < 6 || quad(u, v, [...BRC, 112, 20, G2]) < 0 || dist(u, v, -116, -82) < 24) return null;
      if (e < 24) return pick(w, [[0.20, 'tree_oak'], [0.06, 'tree_shrub'], [0.04, 'tree_birch']]); if (back(u, v) > 3 || v > 90) return pick(w, [[0.24, ['tree_oak', 0.9 + 0.8 * w]], [0.16, ['tree_fir', 0.9]]]); return pick(w, [[0.03, 'tree_apple'], [0.03, 'tree_oak'], [0.03, 'tree_shrub']]);
    }]],
    fly: [
      { name: 'under the double bridge', kind: 'under', sea: true, way: [[62, -208, 38], [76, -144, 36], [93, -97, 19], [104, -64, 19], [108, -53, 12], [114, -42, 12], [119, -30, 12], [123, -24, 17], [143, 13, 24], [191, 57, 39]], room: 8 },
      { name: 'round the wall of the town', kind: 'round', sea: true, way: [[-62, -189, 52], [-7, -108, 45], [52, -76, 58], [92, -29, 45], [93, 40, 54], [54, 98, 45], [-14, 120, 38], [-78, 96, 36], [-114, 34, 41], [-108, -40, 45], [-90, -130, 42]], room: 12 },
      { name: 'in through the town gate', kind: 'through', sea: true, way: [[-167.6, -163, 73.3], [-80.8, -54.3, 29], [-80.3, -51.7, 24.8], [-71.8, -41.9, 26.2], [-63.3, -32.1, 27.9], [-43.6, -8.9, 41], [-19.6, 39.6, 64.4], [-24.1, 121.2, 101.9], [-22.2, 175.7, 93.8]], room: 8 },
    ],
  };
})();

// ---- The Landwasser viaduct: a curve of dark stone on very tall pillars that runs straight into the tunnel in a cliff; the red train, a chapel on its terrace, a glacier stream.
const LANDWASSER = (() => {
  const N = [[223, -60], [-212, 96], [88, 222], [-111, 335], [-395, -87]], C = [-38, 52], R = 122, H = 64, arc = (t, r = R) => [C[0] + r * sin(t * D), C[1] - r * cos(t * D), t], JOINTS = [47, 35.7, 24.4, 13.1, 1.8, -9.5, -20.8];
  const STREAM = [[-128, 34, 5, 31, 0.8], [-104, 14, 5, 28, 0.8], [-80, -8, 6, 25, 0.8], [-52, -32, 7, 21.5, 0.7], [-26, -50, 8, 18.5, 0.6], [0, -64, 9, 16.4, 0.6], [16, -86, 9, 15.2, 0.5], [14, -114, 10, 14.2, 0.4], [-6, -148, 10, 13, 0.4], [-34, -180, 10, 12, 0.3], [-76, -204, 10, 11.6, 0.2]], stream = course(STREAM);
  const RIDGE = [[126, -120], [104, -90], [80, -59], [51, -31], [38, -15], [42, 6], [62, 20], [100, 26], [140, 10], [160, -60]], cliff = ringAt(RIDGE), RAIL = [...[-20.8, -28, -36].map(t => [...arc(t).slice(0, 2), H - 0.45]), [-117.5, -41.9, H - 0.45]], shelf = shelfAt(RAIL);
  const V2 = [[52, 20], [35, 27.5], [19.5, 34.5], [4, 41.5]], RAIL2 = [[4, 41.5, 66], [-12, 47.5, 66], [-30, 52.5, 66], [-46, 58, 66], [-56, 66, 66], [-61, 78, 66]], shelf2 = shelfAt(RAIL2);
  const back = range(921, 58, n => { n.ridge([[-120, 96, 84], [-92, 104, 112], [-66, 112, 98], [-40, 116, 128], [-14, 112, 108], [12, 106, 134], [40, 98, 112], [66, 88, 126], [92, 72, 104], [116, 58, 112]], { face: 1.5, gap: [13, 22], tip: 4, flare: 0.36, slabs: 1 }); }, 12);
  const MOUNDS = [[-134, -32, 82], [-64, 96, 90]];   // the hills the two tunnels run into
  const ground = (u, v, h0) => {
    const o = stream(u, v), r = hypot(u, v), f = fbm(u / 36, v / 36, 922, 3); let h = 30 + 20 * smooth(-74, -26, v) + 2.2 * f + 0.45 * max(0, v - 14); h = max(h, mix(20, 63.6, smooth(-58, -80, u) * smooth(-112, -82, v)) + 0.3 * max(0, -u - 104)); h += 5 * smooth(20, 70, u) * smooth(-70, -120, v);
    h = mix(h, h0, smooth(120, 170, r) * 0.8 * smooth(-60, -140, v)); h = bank(h, o.d - o.w, o.y, { slope: v > -96 ? 1.0 : 0.55, flat: 5, up: 0.8 }); const g = min(dist(u, v, 27, 31), dist(u, v, 12, 38)); return MOUNDS.reduce((q, [a, b, t]) => max(q, mix(t + 2 * f, q, smooth(9, 25, dist(u, v, a, b)))), h) - 6 * smooth(17, 7, g);
  };
  const TRACK = along(curve(RAIL2.map(q => [q[0], q[1]]).reverse(), 2), 11.4);
  const MOUTH1 = [-117, -42.2], MOUTH2 = [-61, 78];
  const wall = (u, v, h) => { const d = cliff(u, v) + 2.2 * noise(u / 9, v / 9, 923); if (d > 14) return h; const t = mix(24, 100 + 0.14 * max(0, -d) + 4 * noise(u / 24, v / 24, 924), smooth(138, 98, 0.966 * u - 0.26 * v)); return max(h, d > 0 ? mix(h + 9, h, d / 14) : mix(h + 9, t, smooth(0, -7, d))); };
  const CHALETS = [[-42, -16, 24], [-24, 6, -10], [-52, 4, 60], [-8, 14, 10], [-64, 22, 30], [6, -4, -30]];
  return {
    id: 'landwasser', pic: 'eu-bridge-landwasser', name: 'the Landwasser viaduct', at: [47.238, 8.412], bearing: 120, rim: rims(N, [0, 0, 148], [-20, -72, 148], [-50, 50, 130]), fade: 38, clear: [], wild: 0, drain: true, noLake: true, water: 'glacial', rivers: [{ n: 'the Rhine River', p: STREAM }],
    top(u, v, h0) { let h = max(ground(u, v, h0), back(u, v)); h = shelf(u, v, h, 3.4, 7); h = shelf2(u, v, h, 3.4, 6); return wall(u, v, h); },
    look(u, v, o) {
      const g = ground(u, v, 30), d = cliff(u, v), b = back(u, v), s = stream(u, v), e = s.d - s.w, n = noise(u / 9, v / 9, 925), k = noise(u / 28, v / 28, 926); reset(o, k > 0 ? ALP : MEADOW); o.floor = 40;
      if (d < 3 && d > -9) { o.rock = 1; o.tone = 0.85; land(o, [0.60, 0.60, 0.58]); return paint(o, 'greywall'); } if (d <= -9) { land(o, WOODS); o.wood = 0.8; if (0.966 * u - 0.26 * v > 98 && n + k > 0.35) { o.rock = 1; o.tone = 0.8; paint(o, 'greywall'); } return; }
      if (b > g + 1) { o.rock = 1; o.tone = 0.8; o.snow = 102 + 8 * n; paint(o, 'greywall'); land(o, b < g + 10 ? [0.40, 0.52, 0.27] : [0.6, 0.6, 0.57]); return; }
      if (e < 6 + 3 * n) { land(o, [0.86, 0.85, 0.80], 1); return paint(o, 'gravel', 0.75); } if (e < 34 && v > -100 && g > s.y + 5 && g < 46) { o.rock = 0.8; o.tone = 0.8; land(o, [0.40, 0.54, 0.26]); }
    },
    things: [
      ...JOINTS.slice(1).map((t, i) => { const q = arc((t + JOINTS[i]) / 2, R * 0.9975); return ['lan_span', q[0], q[1], q[2], { h: H, sink: 0, room: 1 }]; }), ...JOINTS.slice(1, -1).map(t => { const q = arc(t); return ['lan_pier', q[0], q[1], q[2], { h: H - 12, sink: 0, room: 1 }]; }), ['lan_pier', ...arc(-20.8), { h: H - 12, sink: 0, size: [1.5, 1, 1.1], room: 1 }],
      ['tunnel_mouth', ...arc(48.4).slice(0, 2), 48.4 - 90, { h: H - 0.3, sink: 0, room: 0, size: 1.02 }], ['tunnel_mouth', ...MOUTH1, face(0.86, -0.51), { h: H - 0.6, sink: 0, room: 0 }], ['tunnel_mouth', ...MOUTH2, face(0.3, -0.95), { h: 65.8, sink: 0, room: 0 }],
      ...V2.slice(1).map((q, i) => { const p = V2[i]; return ['lan_span', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, atan2(q[1] - p[1], q[0] - p[0]) / D, { h: 66.4, sink: 0, size: 0.71, room: 1 }]; }), ...V2.slice(1, 3).map(q => ['lan_pier', q[0], q[1], -24, { h: 57.9, sink: 0, size: [0.71, 0.5, 0.71], room: 1 }]), ['tunnel_mouth', 52, 19, -115, { h: 65.6, sink: 0, room: 0, size: 0.8 }],
      ['lan_gallery', -19.5, 51, -15.5, { h: 66.2, sink: 0.2, room: 2 }],
      ['hal_chapel', -34, -8, 10, { size: 1.15 }], ...CHALETS.map(([u, v, t], i) => ['chalet', u, v, t, { size: 1.02, room: 2, ...(i % 2 ? { tint: '#e8d3b8' } : {}) }]), ['dol_hay', -14, -8, 40], ['dol_hay', -44, 24, 10], ['dol_hay', 16, 8, -20], ['hay', -18, -4, 0], ['hay', -8, -2, 30], ['hay', 2, 6, 60], ...fences([[-50, -14], [-46, -24], [-34, -24], [-24, -18]], [[-4, -10], [10, -14], [18, -6]]),
    ],
    build({ set }) { ['train_loco', 'train_car', 'train_car'].forEach((k, i) => { const q = arc(41 - i * 5.55); set(k, q[0], q[1], q[2], { h: H + 0.2, sink: 0, room: 0 }); }); ['train_car', 'train_car', 'train_loco'].forEach((k, i) => { const q = TRACK[i]; set(k, q[0], q[1], q[2], { h: 66.2, sink: 0, room: 0 }); }); },
    trees: [...spot(['tree_larch', 'tree_fir', 'tree_larch', 'tree_fir'], [[-34, -112], [-28, -118], [-20, -108], [-48, -108], [-56, -114], [-66, -104], [34, -106], [42, -100], [48, -110], [58, -100], [30, -92], [64, -84], [70, -92], [-76, -84], [-86, -90], [-96, -80], [-70, -96], [58, -26], [62, -34], [56, -18], [66, -40], [72, -48], [80, -54], [88, -62], [54, -8], [-30, 22], [-20, 26], [-56, -22]], 0.95, 1.6)],
    plant: [[5200, (u, v, h, rise, w) => {
      const s = stream(u, v), e = s.d - s.w, d = cliff(u, v), a = noise(u / 26, v / 26, 927), t = hypot(u - C[0], v - C[1]); if (e < 4 || rise > (d < -7 ? 2.2 : 1.2) || abs(t - R) < 9 && u > -90 && u < 62 && v < 0 || shelf(u, v, 0) !== 0 || shelf2(u, v, 0) !== 0 || h > 118) return null; if (d < 9 && d > -7) return null;
      if (d < -7) return pick(w, [[0.32, ['tree_fir', 0.8 + 1.4 * w]], [0.16, ['tree_larch', 1]]]); if (e < 11) return pick(w, [[0.10, 'tree_boulders'], [0.05, 'tree_rock_big'], [0.05, 'tree_shrub']]);
      if (v > -34 && v < 40 && u > -76 && u < 40 && rise < 0.4) return pick(w, [[0.012, 'tree_larch'], [0.02, 'tree_shrub']]); if (v > 60) return pick(w, [[0.3, ['tree_fir', 0.7 + w]], [0.05, 'tree_larch']]); return a > -0.25 ? pick(w, [[0.20, ['tree_fir', 0.8 + 2 * w]], [0.12, ['tree_larch', 1]], [0.03, 'tree_boulders']]) : pick(w, [[0.03, 'tree_larch'], [0.04, 'tree_shrub'], [0.03, 'tree_boulders']]);
    }]],
    paths: [{ p: RAIL.map(q => [q[0], q[1]]), w: 4.2, kind: 'rail', lay: true }, { p: RAIL2.map(q => [q[0], q[1]]), w: 4.2, kind: 'rail', lay: true }, { p: tidy([[-60, 30], [-50, 14], [-30, 0], [-16, 2], [2, 6], [22, -4]], 5), w: 2.8, kind: 'foot', lay: true }],
    fly: [
      { name: 'under the viaduct, between its pillars', kind: 'under', sea: true, way: [[-32, -238, 52], [-5, -190, 42], [14, -128, 44], [3, -70, 53], [3, -68, 40], [-13, -41, 55], [-59, 1, 81], [-80, 38, 100], [-99, 87, 78]], room: 9 },
      { name: 'beside the train to the cliff', kind: 'over', sea: true, way: [[-190, -120, 75], [-130, -110, 73], [-70, -98, 76], [-11, -94, 87], [40, -85, 90], [84, -100, 76], [130, -150, 74]], room: 12 },
    ],
  };
})();

// ---- The Stelvio: sixteen hairpin bends in one clear zigzag from the village up to the inn on the pass; a rock arch, a white pyramid of ice behind.
const STELVIO = (() => {
  const N = [[150, 174], [-201, 129], [263, -26], [83, -279], [-302, -79], [-66, 319]], H0 = 13, H1 = 79, V0 = -84, DV = 7.9, LEGS = 16;
  const rise = v => H0 + (H1 - H0) * clamp((v - V0) / 126, 0, 1), sunk = v => 1.4 * smooth(V0 - 7, V0, v) * smooth(43, 38, v), onRamp = v => v > V0 - 3 && v < 42;
  const mid = v => mix(-4, 14, clamp((v - V0) / 125, 0, 1)), Z = [[30, -172], [26, -140], [16, -114], [-2, -100]]; for (let i = 0; i < LEGS; i++) { const s = i % 2 ? -1 : 1, w = mix(29, 18, i / (LEGS - 1)), v = V0 + i * DV, c = mid(v); Z.push([c - s * (w + 0.6), v - 0.8], [c - s * w * 0.4, v], [c + s * w * 0.4, v + 0.3], [c + s * w, v + 0.8], [c + s * (w + 4.3), v + DV / 2 + 0.3]); }
  Z.pop(); Z.push([-8, 38], [-3, 46], [6, 55], [18, 67], [34, 84], [54, 104], [78, 122], [104, 136]);
  const ROAD = curve(Z, 2.4), up = (() => { let i0 = 0, i1 = 0, a = 1e9, b = 1e9; ROAD.forEach(([u, v], i) => { const d = dist(u, v, -2, -100), e = dist(u, v, -3, 46); if (d < a) { a = d; i0 = i; } if (e < b) { b = e; i1 = i; } }); const S = [0]; for (let i = 1; i < ROAD.length; i++) S.push(S[i - 1] + dist(...ROAD[i], ...ROAD[i - 1])); return ROAD.map((q, i) => (i < i0 ? mix(5, H0, S[i] / S[i0]) : i < i1 ? rise(q[1]) : max(40, H1 - 0.24 * (S[i] - S[i1])))); })();   // the bends themselves are a model (ste_bends in tools/world/eu_alps.py, the same line) on an even slope 1.4 m under it
  const WAY = ROAD.map((q, i) => [q[0], q[1], up[i]]), shelf = shelfAt(WAY), ARCH = [-64, -6, -30], ARCH_H = 54;
  const BROOK = [[51, -70, 5, 16.5, 1], [51, -84, 6, 12.6, 0.9], [56, -104, 7, 6.6, 0.6], [71, -112, 8, 3.8, 0.4], [87, -106, 10, 2.84]], brook = course(BROOK);
  const walls = range(931, 22, n => {
    n.ridge([[-158, -30, 64], [-138, -4, 88], [-122, 22, 110], [-104, 50, 136], [-82, 74, 118], [-58, 92, 124], [-40, 106, 100]], { face: 1.5, gap: [14, 24], tip: 4, flare: 0.4, slabs: 0.9 }); n.ridge([[78, -50, 40], [88, -22, 70], [102, 8, 104], [106, 38, 138], [92, 62, 116], [96, 84, 96]], { face: 1.55, gap: [13, 22], tip: 4, flare: 0.4, slabs: 0.9 });
  }, 12), ice = horn([-6, 138, 146], [[-20, -58], [40, -36], [52, 16], [6, 48], [-46, 24], [-56, -24]], 60, 1.25);
  const ramp = v => rise(v) - sunk(v);
  const ground = (u, v, h0) => {
    const r = ramp(v), c = mid(v), w = mix(36, 25, clamp((v - V0) / 125, 0, 1)), x = abs(u - c) - w, f = fbm(u / 26, v / 26, 932, 3); let h = r + 1.6 * f * smooth(-2, 12, x) * (v < 44 ? 1 : 0.6) + (v < V0 - 6 ? 1.2 * f : 0); const side = mix(4, 14, smooth(V0, 0, v)) * (u < c ? 1.15 : 1); h -= side * smooth(0, 22, x) * smooth(66, 40, v); if (v > 56) h = H1 - 0.24 * (v - 56) + 2 * f;
    h = mix(h, min(h, 8 + 3 * f), smooth(-112, -150, v)); h = mix(h, h0, 0.6 * smooth(110, 160, hypot(u, v + 10)) * smooth(-70, -130, v)); const a = dist(u, v, ARCH[0], ARCH[1]); h = mix(ARCH_H, h, smooth(26, 44, a)); const o = brook(u, v); return bank(h, o.d - o.w, o.y, { slope: 0.55, flat: 2, up: 0.6 });
  };
  const HOUSES = [['ste_house_a', -26, -101, 8], ['ste_house_b', -38, -95, 30], ['ste_house_a', -15, -118, -160], ['ste_house_b', 0, -114, -150], ['ste_house_a', 34, -103, -30], ['ste_house_b', 33, -120, 200], ['ste_house_a', -30, -116, 190], ['ste_house_b', -46, -108, 80], ['ste_house_a', 40, -134, 90], ['ste_house_b', 14, -132, -80], ['chalet', -58, -98, 40], ['chalet', 38, -90, -10]];
  return {
    id: 'stelvio', pic: 'eu-road-stelvio', name: 'the Stelvio Pass', at: [46.161, 10.089], bearing: 20, rim: rims(N, [0, 0, 155], [-50, 80, 140], [-20, -80, 140], [40, -110, 80], [0, -125, 85]), fade: 38, clear: [], wild: 0, drain: true, noLake: true, water: 'glacial', rivers: [{ n: 'the Po River', p: BROOK }], falls: [{ p: [[62, 34], [58, 12], [54, -10], [52, -30], [51.5, -50], [51, -68]], w: 4.5, mist: 0.4 }],
    top(u, v, h0) {
      const g = ground(u, v, h0), c = mid(v), w = mix(38, 25, clamp((v - V0) / 125, 0, 1)), free = smooth(-4, 14, abs(u - c) - w - (v > 40 ? 6 : 0)) * smooth(18, 40, dist(u, v, ARCH[0], ARCH[1])); let h = max(g, mix(g, walls(u, v), free)); const p = ice(u, v); if (p > h) h = mix(h, p, smooth(0, 12, v - 66)) + 1.4 * noise(u / 12, v / 12, 933); const o = brook(u, v); if (o.d < 40) h = bank(h, o.d - o.w, o.y, { slope: 1.2, flat: 2, up: 0.6 }); return onRamp(v) ? h : shelf(u, v, h, 2.8, 3);
    },
    look(u, v, o) {
      const g = ground(u, v, 10), m = walls(u, v), p = ice(u, v), n = noise(u / 8, v / 8, 934), k = noise(u / 24, v / 24, 935); reset(o, k > 0.1 ? ALP : MEADOW); o.floor = 14;
      if (p > g + 2 && p > m && v > 72) { o.rock = 1; o.tone = 1; o.snow = p > 74 + 6 * n ? -60 : 78; land(o, [0.62, 0.62, 0.60]); return paint(o, 'greywall'); }
      if (m > g + 1 && abs(u - mid(v)) > 28) { o.rock = 1; o.tone = 0.75; o.snow = 74 + 16 * n + 10 * k; land(o, m < g + 12 ? [0.42, 0.55, 0.27] : [0.60, 0.60, 0.57]); return paint(o, 'greywall'); }
      const d = shelf(u, v, 0, 2.7, 1.8); if (shelf.d < 9 && v > V0 - 8 && v < 46) land(o, k > 0 ? [0.44, 0.60, 0.26] : [0.52, 0.64, 0.30]); if (v > V0 && shelf.d > 5 && k > 0.30 && n > 0.25) { land(o, [0.72, 0.52, 0.50], 0.8); } if (dist(u, v, ARCH[0], ARCH[1]) < 30) { land(o, SCREE); o.rock = 0.5; o.tone = 0.8; paint(o, 'gravel', 0.6); }
    },
    things: [
      ['ste_bends', 0, V0, 0, { h: H0, sink: -0.1, room: 0 }], ['ste_church', 16, -97, 6, { size: 1.1 }], ['ste_inn', -14, 55, 14, { size: 1.05, h: H1 - 0.6 }], ['ste_arch', ...ARCH, { h: ARCH_H, sink: 0.6, room: 2 }], ...HOUSES.map(([k, u, v, t]) => [k, u, v, t, { size: 1.02 }]), ['shrine', -24, -78, 20, { size: 2.6 }], ...fences([[-50, -88], [-62, -84], [-74, -88]], [[46, -112], [44, -126]]),
    ],
    build({ set }) {
      const P = along(ROAD, 1);
      const T = ['#e2483a', '#f3c33c', '#3f7fc4', '#f6f2e8', '#58a05a', '#e98a3a']; [60, 118, 180, 236, 300, 352, 410, 470, 540, 610, 670, 740, 800].forEach((d, i) => { const q = P[min(P.length - 1, d + 40)], s = i % 2 ? 1 : -1; shelf(q[0], q[1], 0); set('ste_car', q[0] - sin(q[2] * D) * 1.1 * -s, q[1] + cos(q[2] * D) * 1.1 * -s, q[2] + (s > 0 ? 0 : 180), { h: shelf.y + 0.3, sink: 0, room: 0, size: 1, tint: T[i % 6] }); });
    },
    trees: [...spot(['tree_fir', 'tree_fir', 'tree_larch'], [[-54, -84], [-60, -78], [-66, -88], [-70, -74], [-62, -64], [-74, -60], [44, -78], [42, -66], [64, -90], [70, -80], [74, -96], [66, -72], [-52, -118], [-60, -112], [56, -122], [64, -128], [24, -90], [-10, -90], [-84, -80], [-90, -70], [78, -108]], 0.9, 1.4)],
    plant: [[4600, (u, v, h, rise, w) => {
      const o = brook(u, v), e = o.d - o.w; shelf(u, v, 0); if (e < 2 || shelf.d < 6 || h > 74 || rise > 1 || abs(u - 55) < 8 && v > -72 && v < 40 || dist(u, v, ARCH[0], ARCH[1]) < 30) return null; if (e < 7) return pick(w, [[0.2, 'tree_boulders'], [0.05, 'tree_rock_big']]);
      const x = abs(u - mid(v)) - 40, a = noise(u / 22, v / 22, 936); if (v < V0 - 4) return x > 6 || v < -128 ? pick(w, [[a > -0.1 ? 0.28 : 0.05, ['tree_fir', 0.8 + w]], [0.05, 'tree_larch']]) : null; if (x < -2) return pick(w, [[0.05, 'tree_boulders'], [0.05, 'tree_shrub'], [0.03, ['tree_rock_big', 0.7]]]); if (h > 58) return pick(w, [[0.06, 'tree_boulders'], [0.05, 'tree_rock_big']]); return pick(w, [[0.28, ['tree_fir', 0.75 + 1.2 * w]], [0.06, 'tree_larch'], [0.04, 'tree_boulders']]);
    }]],
    paths: [ROAD.slice(0, ROAD.findIndex(q => q[1] > V0 + 1)), ROAD.slice(ROAD.findIndex(q => q[1] > 37))].map(p => ({ p, w: 4.6, kind: 'road', lay: true })),
    fly: [
      { name: 'up the hairpins and over the pass', kind: 'over', sea: true, way: [[35, -231, 70], [21, -170, 41], [4, -110, 46], [-8, -60, 65], [-4, -10, 86], [0, 30, 99], [10, 59, 99], [36, 92, 100], [80, 140, 85]], room: 12 },
      { name: 'through the rock arch', kind: 'through', sea: true, way: [[-134, -126, 61], [-102, -74, 60], [-84, -34, 68], [-60, -3, 64], [-37, 19, 78], [7, 48, 102], [39, 99, 105], [66, 134, 89]], room: 10 },
    ],
  };
})();

// ---- The Rhine: a river in great bends between slopes of vines and dry walls, a castle on every rock, one like a white ship in the water, the dark rock of the Loreley.
const RHINE = (() => {
  const N = [[128, -245], [-42, 402]], W = 2.6;
  const RIVER = [[-99, -189, 12, 9, 0.3], [-80, -176, 14, 7.2, 0.9], [-60, -162, 20, 4.6, 0.9], [-38, -146, 30, 2.8, 0.4], [-8, -124, 42, 2.65], [20, -98, 50, 2.6], [31, -72, 56, 2.6], [20, -42, 46, 2.55], [-8, -14, 42, 2.5], [-30, 14, 40, 2.5], [-32, 44, 38, 2.45], [-10, 72, 38, 2.4], [22, 94, 36, 2.4], [40, 122, 32, 2.35], [30, 152, 28, 2.3], [28, 180, 22, 2.25], [64, 214, 17, 2.2]], river = course(RIVER);
  const MAIN = [[102, -118, 9, 2.75], [84, -130, 12, 2.7], [58, -132, 16, 2.68], [30, -120, 22, 2.66], [16, -108, 26, 2.65]], main = course(MAIN), MOSEL = [[-216, -28, 5, 6.5], [-184, -4, 6, 5.4], [-154, 26, 7, 4.2], [-118, 46, 9, 3.2], [-80, 46, 11, 2.7], [-46, 34, 14, 2.5]], mosel = course(MOSEL);
  const LOR = [27, 36], knob = [[-90, -26, 21, 46], [-44, -62, 15, 25], [90, -34, 24, 40]], lor = (u, v) => hypot((u - LOR[0]) * 0.66, (v - LOR[1]) * 0.74) + 3.4 * noise(u / 15, v / 15, 1008), WIND = [[-150, 120], [130, 110], [152, 60], [-170, 60]];
  const wetAt = (u, v) => { const r = river(u, v), a = r.d - r.w, m = main(u, v), b = m.d - m.w, q = mosel(u, v), c = q.d - q.w; return a < b && a < c ? [a, r.y] : b < c ? [b, m.y] : [c, q.y]; };
  const flat = (u, v) => 11 + 9 * smooth(-80, -120, v) + 8 * smooth(0, -20, u) * smooth(50, 20, v) + 7 * noise(u / 40, v / 40, 1001);   // the strip beside the water for road, rails and houses
  const top = (u, v, h0) => {
    const [e, y] = wetAt(u, v), f = fbm(u / 34, v / 34, 1002, 3), x = e - flat(u, v); let s = 0.92 * max(0, x); const st = 5.2; s = st * (floor(s / st) + smooth(0.45, 1, s / st - floor(s / st))) * 0.75 + s * 0.25; const plate = 56 + 5 * f + 5 * noise(u / 70, v / 70, 1007) - 14 * smooth(100, 190, hypot(u, v)); let h = y + 2 + 0.12 * clamp(e, 0, 14) + min(s, plate - 1.2 * max(0, 4 - 0.1 * s));
    { const d = dist(u, v, -98, -122); h = max(h, y + 2 + 26 * smooth(24, 9, d)); } for (const [a, b, r, H] of knob) { const d = dist(u, v, a, b) + 2.5 * noise(u / 9, v / 9, 1003); if (d < r + 16) h = max(h, d < r ? H : mix(H, h, smooth(r, r + 14, d))); if (d < r - 3) h = H; } const l = lor(u, v) + 2.2 * noise(u / 9, v / 9, 1004); if (l < 38 && e > 2) h = max(h, mix(62 + 3 * f, h, smooth(21, 32, l)) - 3 * max(0, noise(u / 7, v / 7, 1009)) * smooth(18, 24, l) * smooth(36, 30, l));
    h = mix(h, h0, 0.85 * smooth(130, 190, hypot(u, v))); h = min(h, y + 0.7 + (l < 38 ? 3 : 0.6) * max(0, e - 1.5)); return e < 1.5 ? min(h, y + 0.5 + max(0, e)) : h;
  };
  const LEFT = [[-150, -158], [-116, -152], [-88, -142], [-64, -122], [-50, -106], [-34, -92], [-14, -72], [-14, -52], [-34, -30], [-58, 0], [-66, 26]], RIGHT = [[74, -112], [72, -92], [70, -70], [58, -44], [36, -18], [8, 2], [-2, 16]], ROADL = tidy([...LEFT, [-92, 30], [-134, 12], [-172, -20], [-214, -46]], 6), lRail = tidy([[-84, -118], [-68, -112], [-50, -100], ...beside(curve(LEFT.slice(5, -1), 6), -7.5), [-74, 14], [-92, 13]], 5);
  return {
    id: 'rhine', pic: 'eu-farm-rhine', name: 'the Rhine at the Loreley', at: [50.161, 7.523], bearing: 320, rim: rims(N, [0, 0, 185], [0, 100, 118], [-60, -40, 150]), fade: 42, clear: [], wild: 0, drain: true, noLake: true, water: 'still', kind: 0.8, rivers: [{ n: 'the Rhine River', p: RIVER }, { n: 'the Main River', p: MAIN }, { n: 'the Mosel River', p: MOSEL }], top,
    look(u, v, o) {
      const [e] = wetAt(u, v), x = e - flat(u, v), k = noise(u / 26, v / 26, 1005), l = lor(u, v); reset(o, k > 0 ? ALP : MEADOW); o.floor = 4; if (l < 36 && e > 1) { if (l > 17) { o.rock = 1; o.tone = 0.95; land(o, [0.40, 0.48, 0.28]); return paint(o, 'greywall'); } land(o, WOODS); return; }
      for (const [a, b, r] of knob) if (dist(u, v, a, b) < r + 12 && dist(u, v, a, b) > r - 1) { o.rock = 1; o.tone = 0.6; land(o, [0.42, 0.52, 0.28]); return paint(o, 'granite', 0.8); } if (x < 0) return e < 3 ? land(o, [0.70, 0.68, 0.56]) : undefined; if (x < 60) { if (k < -0.25) { land(o, [0.36, 0.53, 0.24]); o.wood = 0.3; return; } return paint(o, 'vines'); }
      if (noise(u / 34, v / 34, 1006) > 0.15) { land(o, WOODS); o.wood = 0.8; return; } paint(o, k > 0.1 ? 'wheat' : k > -0.2 ? 'lawn' : 'soil');
    },
    things: [
      ['rhi_pfalz', 31, -72, 112, { h: W, sink: 0, room: 0, size: 1.05 }], ['rhi_red', -90, -26, -20, { h: 46, sink: 0.4, size: 1 }], ['rhi_ruin', -44, -62, -30, { h: 25, sink: 0.5, size: 0.95 }], ['rhi_yellow', 90, -34, 24, { h: 40, sink: 0.4, size: 1.05 }], ['rhi_tower', 73, -100, 0, { sink: 0.4, size: 1.05 }], ['rhi_church', 92, -108, 14, { sink: 0.4, size: 1.05 }],
      ['rhi_portal', -80, -116, face(0.94, 0.34), { sink: 1.2, room: 0 }], ['rhi_portal', -88, 13, face(1, 0), { sink: 1.2, room: 0 }], ['rhi_steamer', -12, -126, 216, { h: 'water', size: 1 }], ['rhi_barge', 12, -36, 128, { h: 'water' }], ['rhi_barge', -30, 30, 96, { h: 'water', size: 0.9 }], ['rhi_barge', 32, 104, 60, { h: 'water', size: 0.9 }], ['yacht', 44, -100, 30, { h: 'water', size: 0.7 }],
      ...WIND.map(([u, v], i) => ['turbine', u, v, 20 * i, { size: 0.8 }]), ['mill', -128, -78, 20, { size: 1 }], ['chapel_greek', 130, -30, 0, { size: 0.01, sink: 9, room: 0 }].slice(0, 0).length ? [] : ['rhi_hut', -112, -52, 20],
      ...[[-66, -80, 40], [-26, -36, 60], [-100, -92, 30], [-70, -46, 60], [-120, 62, 80], [-60, 72, 120], [104, -70, -40], [66, -14, -50], [112, -88, -30], [44, 60, -120], [70, 92, -100], [-24, 104, 160], [100, -4, -40]].map(([u, v, t]) => ['rhi_hut', u, v, t, { sink: 0.6 }]),
    ],
    build({ set, up, r }) {
      const K = [['rhi_house_a', 9.6, 10], ['rhi_house_b', 11.1, 10], ['rhi_house_c', 9.5, 9.6], ['rhi_house_d', 8.9, 10]], T = ['#ffffff', '#fff1d2', '#fbe3b4', '#f6d6c4', '#e8eef0'], skip = (u, v) => dist(u, v, 73, -100) < 11 || dist(u, v, 92, -108) < 16 || dist(u, v, -44, -62) < 20 || dist(u, v, -84, -118) < 24 || wetAt(u, v)[0] < 4.5, o = { r, tints: T, sink: 0.6, up, skip, gap: 0.5 };
      row(set, beside(curve(RIGHT, 5), -7).filter(q => q[1] < -40).reverse(), K, o); row(set, [[100, -84], [84, -84], [82, -72]], K, o); row(set, beside(curve(LEFT, 5), 2.8).filter(q => q[1] < -48 && q[1] > -122).reverse(), K, o); row(set, beside(curve(LEFT, 5), -4).filter(q => q[1] < -136), K, o); row(set, beside(curve(LEFT, 5), 2.8).filter(q => q[1] > -34 && q[1] < 20).reverse(), K, { ...o, gap: 1 });
      const C = along(lRail, 1), q0 = C.findIndex(q => q[0] > -46); for (let i = 0; i < 4; i++) { const p = C[clamp(q0 + round(11.6 * i), 0, C.length - 1)]; set(i ? 'train_car' : 'train_loco', p[0], p[1], p[2] + 180, { h: up(p[0], p[1]) + 0.35, sink: 0, room: 0 }); }
    },
    trees: [...spot(['tree_oak', 'tree_maple', 'tree_oak'], [[-84, -70], [-77, -67], [-70, -72], [-81, -78], [-73, -80], [-85, -86], [-78, -89], [-70, -88], [-75, -96], [-64, -76]], 0.8, 1.15), ...spot(['tree_poplar', 'tree_oak', 'tree_oak'], [[-6, -88], [-20, -100], [-36, -112], [56, -98], [60, -106], [64, -90], [-46, -120], [50, -60], [44, -40], [-26, -48], [-20, -66], [22, -4], [14, 4]], 0.7, 1)],
    plant: [[5200, (u, v, h, rise, w) => {
      const [e] = wetAt(u, v), x = e - flat(u, v); if (e < 3 || rise > 1.6) return null; for (const [a, b, r] of knob) { const d = dist(u, v, a, b); if (d < r) return null; if (d < r + 13) return pick(w, [[0.3, ['tree_oak', 0.8]], [0.08, 'tree_shrub']]); } const l = lor(u, v); if (l < 34) return l < 18 ? pick(w, [[0.24, ['tree_oak', 0.8]]]) : pick(w, [[0.05, 'tree_shrub']]);
      if (x < 0) return pick(w, [[0.05, 'tree_oak'], [0.05, 'tree_shrub'], [0.03, 'tree_poplar']]); const k = noise(u / 26, v / 26, 1005); if (x < 60) return k < -0.25 ? pick(w, [[0.36, ['tree_oak', 0.9]]]) : null; return noise(u / 34, v / 34, 1006) > 0.15 ? pick(w, [[0.34, ['tree_oak', 1]], [0.08, ['tree_fir', 0.9]]]) : pick(w, [[0.015, 'tree_oak']]);
    }]],
    paths: [{ p: ROADL, w: 4.6, kind: 'road' }, { p: lRail, w: 4, kind: 'rail', lay: true }, { p: tidy([[75, -104], ...RIGHT.slice(1, 4), [47, -31]], 6), w: 4.6, kind: 'road' }],
    fly: [
      { name: 'down the river, past the white castle and the Loreley', kind: 'over', sea: true, way: [[-69, -239, 64], [-37, -180, 44], [-6, -137, 24], [5, -100, 24], [0, -65, 33], [-19, -32, 26], [-34, 8, 30], [-31, 44, 17], [-13, 73, 20], [15, 96, 17], [33, 124, 21], [41, 169, 34], [50, 230, 61]], room: 10 },
      { name: 'round the castle in the river', kind: 'round', sea: true, way: [[-108, -210, 60], [-72, -144, 44], [-59, -63, 56], [-23, -23, 50], [28, -16, 66], [83, -46, 70], [104, -99, 76], [83, -153, 53], [18, -188, 44], [-63, -195, 56]], room: 10 },
    ],
  };
})();

// ---- The Matterhorn: one crooked tooth of rock over a mirror lake and a village of dark-brown wood; glaciers behind it, a cog railway up to a hotel with two silver domes.
const MATTERHORN = (() => {
  const L = 30, TOP = [40, 78, 138], N = [[-161, -166], [-312, 18], [79, 322], [305, 301]];
  const LAKE = [[-12, -66], [-6, -54], [10, -44], [30, -40], [48, -46], [58, -58], [52, -72], [34, -81], [12, -81], [-4, -76]], lake = ringAt(curve(LAKE, 5, true)), TARN = [[-92, -78], [-84, -68], [-72, -70], [-68, -82], [-76, -92], [-88, -90]], tarn = ringAt(curve(TARN, 5, true));
  const OUT = [[54, -68, 5, L, 0.3], [70, -84, 5, 28.4, 0.8], [88, -98, 6, 25, 0.8], [110, -98, 7, 21.5, 0.6], [132, -84, 7, 18, 0.6], [150, -58, 8, 14.5, 0.6], [162, -28, 8, 11.8, 0.4], [175, 6, 9, 9.3, 0.2]], out = course(OUT);
  const RAIL = tidy([[-28, -132, 30], [6, -124, 31], [40, -114, 33], [66, -102, 36.5], [84, -86, 40.5], [97, -66, 46], [106, -46, 52.5], [112, -32, 56]]), rail = shelfAt(RAIL), VIA = [74, -95.5, 52];
  const cone = horn(TOP, [[-16, -82], [74, -20], [22, 70], [-88, 22]], L + 9, 1.32), shoulder = horn([18, 36, 70], [[-10, -36], [30, -14], [26, 26], [-34, 18]], L + 8, 1.15);
  // The upper part is a model (mat_tip) from 60 m up; the ground inside it stays a little smaller.
  const peak = (u, v) => { const h = cone(u, v), p = (peak.q = cone.q) / 0.69; return p > 1.1 ? h : p < 0.74 ? 60 + 72 * (1 - (p / 0.74) ** 1.163) : mix(60, 54.6, (p - 0.74) / 0.36); };
  const chain = range(901, L + 6, n => {
    n.ridge([[-162, 26, 80], [-155, 40, 110], [-144, 56, 92], [-131, 76, 130], [-118, 90, 102], [-102, 106, 124], [-90, 116, 104], [-78, 126, 134], [-48, 140, 130], [-16, 146, 136], [22, 152, 118], [60, 152, 126], [98, 140, 132], [126, 116, 136], [148, 88, 118], [166, 54, 112]], { face: 1.35, gap: [16, 28], tip: 3, flare: 0.4, slabs: 0.7 });
    n.peak([-114, 42, 92], [[-150, 30, L], [-130, 8, L], [-104, 0, L], [-82, 20, L], [-80, 52, 40], [-110, 80, 40]], { fold: 0.06, horn: 0.16, strip: 12 });
    n.peak([130, 32, 90], [[158, 24, L], [146, -4, L], [122, -14, 40], [100, 8, L], [100, 44, 40], [130, 64, 40]], { fold: 0.06, horn: 0.16, strip: 12 });
  }), knoll = (u, v) => 26 * smooth(1, 0.35, hypot((u - 118) / 44, (v + 28) / 30)) + 4 * smooth(-60, -100, u) * smooth(-120, -60, v);
  const ICE = curve([[-60, 122, 34, 86], [-64, 94, 30, 71], [-58, 66, 24, 58], [-49, 42, 18, 49], [-43, 20, 11, 43]], 8), ice = near(ICE);
  const ground = (u, v, h0) => {
    const w = min(lake(u, v), tarn(u, v)), r = hypot(u, v); let h = L + 1 + 0.085 * clamp(w - 4, 0, 70) + 7 * smooth(-30, 14, v) + 2.4 * fbm(u / 38, v / 38, 902, 3) * smooth(4, 30, w) + knoll(u, v);
    h -= 6 * smooth(-122, -170, v); h = mix(h, h0, 0.7 * smooth(140, 185, r)); if (w < 30) h = bank(h, w, L, { slope: 0.3, flat: 5, up: 0.7 }); const o = out(u, v); if (o.d < 60) h = bank(h, o.d - o.w, o.y, { slope: 0.6, flat: 2, up: 0.6 }); return rail(u, v, h, 3, 6);
  };
  const glacier = (u, v) => { ice(u, v); const a = ICE[ice.i], b = ICE[ice.i + 1], w = a[2] + (b[2] - a[2]) * ice.k, d = hypot(u - a[0] - (b[0] - a[0]) * ice.k, v - a[1] - (b[1] - a[1]) * ice.k) + 3 * noise(u / 16, v / 16, 903); return d > w ? -99 : a[3] + (b[3] - a[3]) * ice.k + 2.4 * (1 - (d / w) ** 2) + 0.9 * noise(u / 30, ice.t * 24, 904); };
  const rough = (u, v) => 2.2 * fbm(u / 15, v / 15, 905, 3);
  const parts = (u, v, h0) => ({ g: ground(u, v, h0), p: max(peak(u, v) + rough(u, v) * smooth(0.03, 0.2, peak.q), shoulder(u, v)), c: chain(u, v), i: glacier(u, v) });
  const RAILS = RAIL.map(q => [q[0], q[1]]), VILLAGE = [[-62, -118], [-40, -112], [-14, -108], [14, -106], [36, -102]], LANE = [[-50, -99], [-34, -95], [-6, -91], [20, -90.5], [44, -91]], lane = near(LANE), lanes = tidy(LANE, 5);
  const cable = (u0, v0, h0, u1, v1, h1, n) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, h0 + (h1 - h0) * t]; });
  return {
    id: 'matterhorn', pic: 'eu-nat-matterhorn', name: 'the Matterhorn', at: [45.946, 7.064], bearing: 180, rim: rims(N, [0, 0, 180], [40, 80, 170], [70, -80, 130], [-40, -90, 110], [-20, -130, 85], [-100, 20, 130]), fade: 40, clear: [], wild: 0, drain: true, noLake: true, water: 'still', kind: 0.05,
    lakes: [{ n: 'the mirror lake', level: L, ring: LAKE }, { n: 'the little lake', level: L + 1.6, ring: TARN }], rivers: [{ n: 'the Rhône River', p: OUT }],
    top(u, v, h) { const q = parts(u, v, h); return rail(u, v, max(q.g, q.p, q.c, q.i), 3, 5); },
    look(u, v, o) {
      const q = parts(u, v, L + 4), n = noise(u / 9, v / 9, 906), m = noise(u / 26, v / 26, 907), t = max(q.p, q.c); reset(o, m > 0.1 ? ALP : MEADOW); o.floor = L;
      if (q.i > max(q.g, t)) { o.rock = 1; o.snow = -60; o.tone = 1; return paint(o, 'glacier'); }
      if (t > q.g + 1) { o.rock = 1; o.tone = 0.75; land(o, [0.52, 0.50, 0.36]); if (q.p > q.c) { peak(u, v); const s = noise((u + v * 0.4) / 7, (v - u * 0.3) / 26, 908); paint(o, 'greywall'); o.tone = 0.6; o.snow = 52 + 10 * s; } else { paint(o, 'greywall'); o.snow = 72 + 16 * n + 16 * m; o.tone = 0.55; } if (t < q.g + 9) land(o, [0.55, 0.57, 0.30]); return; }
      const f = smooth(-34, 10, v) + smooth(40, 70, knoll(u, v) + 40 * smooth(60, 90, u)); if (f > 0.4 && lake(u, v) > 8) { land(o, m > 0 ? [0.57, 0.57, 0.31] : [0.51, 0.52, 0.29]); if (n > 0.42) { paint(o, 'gravel', 0.7); o.rock = 0.3; } }
    },
    things: [
      ['mat_tip', TOP[0], TOP[1], 0, { h: 60, sink: 0, room: 0 }],
      ['mat_church', -13, -80, -8, { size: 1.1 }], ['mat_hotel', 122, -22, -18, { size: 1.05, h: 55.6, room: 4 }], ...[[-54, -92], [-46, -64], [-37, -36], [-28, -8]].map(([u, v], i) => ['cable_pylon', u, v, -18, { size: 1.05, sink: 0.4 }]),
      ['mat_barn', -46, -79, 200], ['mat_barn', 60, -88, 70], ['mat_barn', -98, -100, 40], ['mat_barn', -58, -80, 100], ['mat_barn', 76, -60, 60], ['mat_barn', -60, -40, 30], ['mat_barn', -18, -40, -30],
      ['pier', 2, -72, 40, { size: 0.24, h: 'water', sink: 0, room: 0 }], ['canoe', 0, -65, 70, { h: 'water', sink: 0.05, room: 0 }], ['bench', -2, -82, 160, { room: 0 }],
    ],
    build({ set, up, r }) {
      const A = 'mat_chalet_a', B = 'mat_chalet_b', C_ = 'mat_chalet_c', S = 'mat_barn';   // each stands as it likes, round the lane and the church
      for (const [k, u, v, t, z] of [[C_, -38, -106, 16, 0.86], [S, -23, -109, -12, 1.15], [A, 0, -107, 8, 0.9], [S, 15, -105, -16, 1.15], [C_, 30, -103, 22, 0.88], [A, 47, -100, -10, 0.88], [S, -49, -108, 34, 1.1], [S, -44, -89, 60, 1.1], [C_, -34, -86, 24, 0.8], [B, 4, -87, -8, 0.86], [A, 21, -86, 14, 0.82], [S, 35, -89, -20, 1.1], [A, -64, -100, 42, 0.84], [S, -26, -74, 30, 1.1], [S, -29, -96, 80, 1]]) set(k, u, v, t, { size: z, sink: 0.5, room: 0.6, h: up(u, v) });
      const C = along(RAILS, 1), at = d => C[clamp(round(d), 0, C.length - 1)]; for (let i = 0; i < 2; i++) { const p = at(66 + 11.7 * i); rail(p[0], p[1], 0); set('mat_train', p[0], p[1], p[2], { h: rail.y + 0.45, sink: 0, room: 0 }); }
      for (const [u, v, h] of cable(-58, -104, 46, -14, 34, 82, 7)) set('mat_cable', u, v, 72.3, { h, sink: 0, room: 0 });   // seven lengths of rope, one slope
      for (const i of [0.16, 0.44, 0.75]) set('cable_car', -58 + 44 * i + 0.9, -104 + 138 * i, 72, { h: 46 + 36 * i - 3.6, sink: 0, room: 0, size: 1.3 });
    },
    trees: [...spot(['tree_larch', 'tree_larch', 'tree_fir'], [[-20, -118], [-30, -124], [4, -122], [50, -108], [58, -112], [66, -82], [70, -74], [-54, -118], [-66, -100], [-70, -106], [-96, -92], [-100, -84], [-62, -72], [-58, -88], [-24, -78], [-30, -72], [-22, -66], [12, -36], [24, -33], [-8, -42], [63, -44], [67, -52], [90, -44], [92, -52], [-104, -106], [46, -122]], 0.9, 1.35)],
    plant: [[4200, (u, v, h, rise, w) => {
      const l = min(lake(u, v), tarn(u, v)); if (l < 4 || rail.d < 0 || rise > 0.8 || h > 64 || lane(u, v) < 16 && u > -90 && u < 50 || near2(u, v) || glacier(u, v) > 0) return null; const a = noise(u / 30, v / 30, 909);
      if (h < 54 && (a > 0.12 || u < -76 && v > -60 || rise > 0.38)) return pick(w, [[0.15, ['tree_fir', 0.75 + 2 * w]], [0.08, ['tree_larch', 0.8 + w]]]); return pick(w, [[0.02, 'tree_larch'], [0.05, ['tree_boulders', 0.8]], [0.03, 'tree_rock_big'], [0.05, 'tree_shrub']]);
    }]],
    paths: [{ p: RAILS, w: 3.6, kind: 'rail', lay: true }, { p: tidy([...LANE, [58, -98]], 6), w: 4.4, kind: 'dirt', lay: true }, { p: tidy([[-6, -91], [-22, -80], [-26, -60], [-14, -38], [16, -29], [48, -31], [67, -48]], 6), w: 2.6, kind: 'foot', lay: true }],
    fly: [
      { name: 'round the Matterhorn', kind: 'round', sea: true, way: [[-58, -180, 85], [-22, -110, 85], [39, -42, 90], [123, 19, 104], [138, 93, 94], [90, 155, 128], [20, 159, 128], [-40, 102, 120], [-56, 39, 102], [-39, -29, 85], [1, -89, 72], [30, -169, 77]], room: 12 },
      { name: 'over the glacier and down to the mirror lake', kind: 'over', sea: true, way: [[-59, 200, 141], [-60, 150, 136], [-66, 96, 109], [-58, 23, 71], [-22, -34, 52], [15, -61, 44], [40, -98, 56], [60, -160, 69]], room: 12 },
    ],
  };
  function near2(u, v) { return rail(u, v, 0) !== 0 && rail.d < 6 || out(u, v).d < 7 || quad(u, v, [122, -22, 44, 20, -18]) < 3; }
})();

// ---- The Dolomites: three pale towers side by side on their cone of rubble, a wall with a round window, a needle wall, soft green meadows with hay huts.
const DOLOMITES = (() => {
  const L = 25, N = [[-154, -170], [109, -203], [109, 226], [-212, 150], [-351, -37]];
  const LAKE = [[-76, -84], [-68, -72], [-54, -66], [-40, -70], [-34, -82], [-40, -94], [-54, -99], [-68, -96]], lake = ringAt(curve(LAKE, 5, true));
  const TOW = [['dol_tower_c', -56, 66, 8, [1.16, 0.90, 1.15], 14], ['dol_tower_a', 4, 72, 0, [1.12, 0.88, 1.15], 19], ['dol_tower_b', 66, 68, -6, [1.12, 0.90, 1.15], 17]], FOOT = L + 20, WIN = [-98, 6, 24], WIN_H = L + 9, NEED = [-22, -34, -8], HUT = [30, -66];
  const cone = (u, v) => { const x = max(0, abs(u - 4) - 64), y = v - 66, d = hypot(x, y * (y < 0 ? 0.92 : 1.2)); return d > 78 ? 0 : 21 * (1 - smooth(14, 78, d)) + 4 * smooth(30, 8, d); };
  const west = range(911, L, n => { n.ridge([[-150, -44, 58], [-142, -18, 84], [-138, 8, 72], [-140, 36, 92], [-132, 66, 78], [-112, 92, 88], [-86, 108, 70]], { face: 1.9, gap: [11, 19], tip: 3, flare: 0.36, slabs: 1 }); }, 12);
  const east = range(912, L, n => { n.ridge([[112, 44, 56], [128, 64, 78], [146, 82, 92], [160, 60, 84], [172, 34, 70], [178, 6, 56]], { face: 1.6, gap: [12, 20], tip: 3, flare: 0.4, slabs: 1 }); n.ridge([[60, 128, 52], [30, 138, 66], [-6, 134, 58], [-40, 130, 64]], { face: 1.4, gap: [12, 22], tip: 2, flare: 0.4, slabs: 0.8 }); }, 12);
  const soft = (u, v) => 7 * smooth(20, 110, u) * smooth(-120, -20, v) + 4 * noise(u / 46, v / 38, 913) + 5 * dome(u, v, 88, -36, 46, 1.4, 1.2) + 1.2 * fbm(u / 22, v / 22, 914, 2);
  const cliff = (u, v) => 10 * smooth(1.18, 0.86, hypot((u - HUT[0] - 4) / 21, (v - HUT[1] - 3) / (v < HUT[1] ? 11 : 26)) + 0.08 * noise(u / 7, v / 7, 915));
  const inWall = (u, v) => { const c = cos(WIN[2] * D), s = sin(WIN[2] * D), x = (u - WIN[0]) * c + (v - WIN[1]) * s, y = -(u - WIN[0]) * s + (v - WIN[1]) * c; return [x, y]; };
  const ground = (u, v, h0) => {
    const w = lake(u, v), r = hypot(u, v); let h = L + 1 + 2.5 * smooth(-60, 30, v) + soft(u, v) * smooth(3, 26, w) + cliff(u, v) + cone(u, v) + 5 * smooth(1, 0.4, hypot((u - NEED[0]) / 46, (v - NEED[1]) / 26));
    h = mix(h, min(h0, v < -60 ? L + 5 : 999), 0.5 * smooth(128, 168, r)); h = max(9, h - 1.5 * smooth(-100, -138, v) * max(0, h0 - 27)); const [x, y] = inWall(u, v), d = hypot(max(0, abs(x) - 36), y); h = mix(WIN_H, h, smooth(10, 30, d)); return w < 40 ? bank(h, w, L - 1, { slope: 0.34, flat: 4, up: 0.7 }) : h;
  };
  // Inside each model stands a core of ground: whoever flies into a tower hits it.
  const core = (u, v) => { let q = -99; for (const [, a, b, , , R] of TOW) { const d = hypot(u - a, (v - b) * 1.15); if (d < R * 0.62) q = max(q, FOOT + 50 - 1.2 * d); } const [x, y] = inWall(u, v), a = abs(x); if (abs(y) < 3.5 && a > 20 && a < 33) q = max(q, WIN_H + 26); const m = NEED, c = cos(m[2] * D), s = sin(m[2] * D), X = (u - m[0]) * c + (v - m[1]) * s, Y = -(u - m[0]) * s + (v - m[1]) * c; if (abs(Y) < 2.6 && X > -12 && X < 10) q = max(q, L + 27); return q; };
  const ROAD = tidy([[-21, -116], [-20, -106], [-24, -98], [-25, -82], [-29, -62], [-52, -50], [-74, -40], [-88, -30]], 6), UP = tidy([[-20, -106], [0, -100], [24, -92], [44, -82], [48, -68], [40, -56], [33, -58]], 5), road = near(ROAD), upWay = near(UP);
  return {
    id: 'dolomites', pic: 'eu-nat-dolomites', name: 'the Dolomites', at: [47.003, 11.988], bearing: 20, rim: rims(N, [0, 0, 160], [80, 20, 150], [-30, 60, 140], [0, -60, 100], [-10, -125, 85]), fade: 30, clear: [], wild: 0, drain: true, noLake: true, water: 'green',
    lakes: [{ n: 'the lake under the towers', level: L - 1, ring: LAKE }],
    top: (u, v, h) => max(ground(u, v, h), west(u, v), east(u, v), core(u, v)),
    look(u, v, o) {
      const g = ground(u, v, L + 3), m = max(west(u, v), east(u, v)), c = cone(u, v), n = noise(u / 9, v / 9, 916), k = noise(u / 30, v / 30, 917), w = lake(u, v); reset(o, k > 0 ? ALP : MEADOW); o.floor = L;
      if (m > g + 1) { o.rock = 1; o.tone = 0.1; paint(o, 'torres'); if (m < g + 12) { paint(o, 'gravel', 0.8); land(o, SCREE); } else land(o, [0.82, 0.72, 0.62]); return; }
      const [x, y] = inWall(u, v), q = hypot((u - NEED[0]) / 38, (v - NEED[1] + 3) / 20); if (c > 9 + 4 * n || abs(x) < 46 && abs(y) < 22 + 8 * n || q < 0.95 + 0.2 * n) { land(o, k + 0.5 * n > 0.1 ? [0.76, 0.74, 0.71] : [0.68, 0.66, 0.63], 1); if (n > 0.5) paint(o, 'gravel', 0.75); o.rock = 0.35; o.tone = 0.3; return; }
      if (c > 5) return land(o, [0.60, 0.66, 0.40]); if (cliff(u, v) > 1 && cliff(u, v) < 9) { o.rock = 1; o.tone = 0.2; paint(o, 'torres'); } if (w < 3.5 && w > 0) return land(o, [0.72, 0.70, 0.58]);
      if (u > 34 && v < 30 && k > 0.2) land(o, n > 0.2 ? [0.66, 0.71, 0.30] : [0.57, 0.70, 0.33]);
    },
    things: [
      ...TOW.map(([k, u, v, t, s]) => [k, u, v, t, { size: s, h: FOOT - 1, sink: 0, room: 2 }]), ['dol_window', WIN[0], WIN[1], WIN[2], { h: WIN_H, sink: 0.3, room: 2 }], ['dol_needles', NEED[0], NEED[1], NEED[2], { size: 1.05, h: L + 5, sink: 0, room: 2 }],
      ['dol_church', -14, -78, 14, { size: 1.05 }], ['dol_farm', 4, -86, -14, { size: 0.98 }], ['dol_hut', HUT[0], HUT[1], 8, { size: 1.05, h: L + 14, sink: 0 }], ['hal_boathouse', -37, -86, 80, { h: 'water', sink: 0, size: 0.9 }], ...[[-43, -80], [-45, -84]].map(([u, v], i) => ['canoe', u, v, 30 + 40 * i, { h: 'water', sink: 0.05, room: 0 }]),
      ...[[60, -84, 20], [78, -66, -30], [58, -48, 40], [92, -44, 10], [62, -30, 70], [104, -20, -20], [90, 2, 30], [54, -14, 100], [98, 8, 0], [102, -52, 60], [40, -20, 20]].map(([u, v, t]) => ['dol_hay', u, v, t, { size: 1.1 }]), ...fences([[-4, -72], [-14, -68.5], [-24, -70]], [[14, -78], [22, -74], [40, -76]], [[66, -58], [84, -56], [98, -54]]),
    ],
    trees: [...spot(['tree_larch', 'tree_fir', 'tree_larch', 'tree_fir', 'tree_fir'], [[10, -108], [16, -104], [24, -106], [36, -98], [-2, -72], [-26, -66], [6, -64], [-46, -106], [-54, -108], [-62, -104], [-82, -92], [-86, -80], [-80, -66], [-70, -58], [-60, -56], [52, -72], [56, -66], [96, -76], [102, -70], [68, -36], [46, -36], [84, -14], [126, -8], [20, -40], [28, -38], [36, -42], [14, -46]], 0.85, 1.4)],
    plant: [[4600, (u, v, h, rise, w) => {
      const l = lake(u, v), c = cone(u, v), a = noise(u / 24, v / 24, 918); if (l < 4 || road(u, v) < 5 || upWay(u, v) < 4 || rise > 0.75 || h > L + 40) return null; const [x, y] = inWall(u, v), q = hypot((u - NEED[0]) / 38, (v - NEED[1] + 3) / 20);
      if (c > 9 || abs(x) < 44 && abs(y) < 18 || q < 0.95) return pick(w, [[0.05, 'tree_rock_heap'], [0.05, ['tree_boulders', 0.8]], [0.02, ['tree_rock_big', 0.8]]]);
      const wood = u < 20 && v > -66 || u > 96 || v > 36 || a > 0.45 && v > -90; if (wood && a > -0.35 && dist(u, v, HUT[0], HUT[1]) > 24 && dist(u, v, -10, -82) > 26) return pick(w, [[0.26, ['tree_fir', 0.75 + 1.6 * w]], [0.07, 'tree_larch']]); return pick(w, [[0.03, ['tree_fir', 0.9]], [0.012, 'tree_larch'], [0.01, 'tree_boulders'], [0.02, 'tree_shrub']]);
    }]],
    paths: [{ p: ROAD, w: 3.6, kind: 'dirt', lay: true }, { p: UP, w: 3, kind: 'foot', lay: true }, { p: tidy([[44, -82], [62, -76], [74, -58], [70, -40], [82, -20], [98, -6], [104, 20]], 6), w: 2.6, kind: 'foot', lay: true }],
    fly: [
      { name: 'between the three towers', kind: 'between', sea: true, way: [[-30, -150, 108], [-24, -90, 92], [-26, -30, 97], [-26, 21, 96], [-29, 67, 94], [-27, 98, 111], [-10, 150, 108]], room: 12 },
      { name: 'between the two great towers', kind: 'between', sea: true, way: [[51, -152, 72], [45, -88, 101], [39, -31, 92], [32, 25, 94], [37, 63, 100], [34, 107, 119], [29, 150, 139]], room: 10 },
      { name: 'through the round window', kind: 'through', sea: true, way: [[-36, -132, 97], [-58, -83, 71], [-76, -39, 58], [-89, -12, 58], [-98, 6, 58], [-102, 31, 64], [-100, 62, 81]], room: 12 },
    ],
  };
})();

// ---- Plitvice: a staircase of turquoise lakes, one falling into the next over mossy sills, down to a grey gorge with a high waterfall and a bridge of natural rock, and out to the sea.
const PLITVICE = (() => {
  const N = [[-217, -298]], G = 1.4;
  const L5 = [[-34, 190], [-20, 174], [4, 168], [24, 172], [36, 186], [30, 204], [4, 212], [-22, 208]], L4 = [[-40, 146], [-26, 134], [0, 128], [26, 130], [48, 140], [50, 156], [30, 164], [4, 162], [-24, 166], [-38, 160]], L3 = [[-46, 104], [-30, 92], [-2, 86], [30, 88], [56, 96], [60, 114], [44, 124], [22, 122], [-2, 121], [-30, 126], [-44, 118]], L2 = [[-34, 60], [-14, 48], [16, 43], [46, 46], [70, 54], [76, 68], [62, 80], [30, 81], [0, 79], [-28, 84], [-38, 74]], L1 = [[-30, 14], [-22, -4], [-2, -14], [22, -19], [48, -20], [72, -14], [90, 0], [94, 18], [80, 32], [50, 38], [16, 36], [-14, 40], [-28, 30]], LOW = [[-118, -56], [-104, -42], [-84, -35], [-66, -37], [-59, -48], [-62, -63], [-78, -75], [-100, -78], [-114, -70]], MIDL = [[-86, 10], [-88, -8], [-76, -20], [-58, -21], [-44, -14], [-40, 2], [-46, 14], [-62, 20], [-76, 18]], ML = 17, LL = 8;
  const lev = [28, 33, 38, 43, 48], rings = [L1, L2, L3, L4, L5], R = rings.map(q => ringAt(curve(q, 5, true))), low = ringAt(curve(LOW, 5, true)), midl = ringAt(curve(MIDL, 5, true));
  const POOL = [[31, -40], [38, -32], [54, -30], [66, -35], [70, -47], [62, -57], [46, -59], [34, -52]], BAS = [[-54, -42], [-46, -32], [-32, -29], [-18, -34], [-13, -45], [-20, -56], [-36, -61], [-49, -54]], bas = ringAt(curve(BAS, 5, true)), pool = ringAt(curve(POOL, 5, true)), GORGE = [[48, -48, 24, G + 0.2, 0.3], [44, -66, 24, G, 0.4], [32, -90, 26, G - 0.3, 0.4], [20, -112, 28, 0.5, 0.4], [10, -136, 28, -0.4, 0.3], [8, -162, 30, -1.2, 0.2], [14, -196, 34, -1.6]], gorge = course(GORGE), SIDE = [[-34, -46, 20, G + 0.2, 0.3], [-24, -60, 24, G + 0.1, 0.3], [-13, -76, 26, G - 0.2, 0.3], [2, -95, 24, G - 0.5, 0.3], [20, -112, 24, 0.5]], side = course(SIDE), LIP = [[34, -21.5], [46, -23], [58, -21.5]];
  const hill = hills([[-134, 70, 78, 20], [-128, 128, 92, 27], [-90, 184, 78, 24], [150, 78, 76, 19], [124, 140, 88, 26], [88, 204, 72, 21], [-178, -20, 50, 18], [-10, 262, 80, 30]], 961);
  const BRIDGE = [-16, -72, 34], KNOLL = [-56, -98];
  const waterAt = (u, v) => { const g = gorge(u, v), a = g.d - g.w, y = g.y, s = side(u, v), b = s.d - s.w, p = min(pool(u, v), bas(u, v)); return p < a && p < b ? [p, G + 0.3] : a < b ? [a, y] : [b, s.y]; };   // metres to the edge of the water in the gorge, and its level
  const ground = (u, v, h0) => {
    // the staircase: the ground beside the lakes steps down with them
    let y = lev[4] + 3; const S = [[170, 4], [126, 3], [84, 2], [41, 1], [-22, 0]]; y = lev[4]; for (const [s, i] of S) if (i) y = mix(lev[i - 1], y, smooth(s - 5, s + 4, v + 0.0008 * u * u + 3 * noise(u / 20, 3, 962)));
    const f = fbm(u / 28, v / 28, 963, 3); let h = y + 1.5 + 1.8 * f + 0.5 * max(0, abs(u - 14) - 74) * smooth(0, 60, v) + hill(u, v); h = mix(h, mix(16, 30, smooth(-150, -56, v)) + 3 * f, smooth(-18, -34, v) * smooth(110, 80, abs(u - 10)));
    R.forEach((q, i) => { const w = q(u, v); if (w < 30) h = bank(h, w, lev[i], { slope: 0.4, flat: 3, up: 0.5 }); }); h = mix(h, h0, smooth(-120, -190, v) * 0.85); h = mix(h, min(h, mix(LL + 2, ML + 2.5, smooth(-34, -20, v)) + 2 * f), smooth(-30, -44, u) * smooth(36, 16, v)); h = max(h, 25 * smooth(36, 10, dist(u, v, ...KNOLL)) + f); const w = low(u, v), m = midl(u, v); if (m < 30 && u < -34) h = bank(h, m, ML, { slope: 0.4, flat: 3, up: 0.5 }); return w < 40 && dist(u, v, ...KNOLL) > 20 ? bank(h, w, LL, { slope: 0.35, flat: 3, up: 0.5 }) : h;
  };
  return {
    id: 'plitvice', pic: 'eu-nat-plitvice', name: 'the Plitvice Lakes', at: [44.85, 15.7], bearing: 60, rim: rims(N, [0, 0, 180], [0, 100, 150], [0, -70, 150]), fade: 45, clear: [], wild: 0, drain: true, noLake: true, water: 'turquoise',
    lakes: [...rings.map((ring, i) => ({ n: 'the Plitvice Lakes', level: lev[i], ring })), { n: 'the Plitvice Lakes', level: ML, ring: MIDL }, { n: 'the lake of sunken trees', level: LL, ring: LOW }, { n: 'the pool under the great fall', level: G + 0.3, ring: POOL }, { n: 'the pool behind the stone bridge', level: G + 0.3, ring: BAS }], rivers: [{ n: 'the Korana', p: GORGE }, { n: 'the Korana', p: SIDE }],
    falls: [{ lip: [[-26, 41], [-6, 39.5], [16, 38.5], [38, 39.5], [58, 39]], back: 5, ahead: 5, mist: 0.6 }, { lip: [[-22, 84.8], [2, 82.8], [26, 83.6], [48, 82.2]], back: 5, ahead: 5, mist: 0.6 }, { lip: [[-24, 128.5], [2, 124.4], [24, 125.4], [40, 126]], back: 5, ahead: 5, mist: 0.6 }, { lip: [[-16, 168.5], [4, 165.5], [22, 168]], back: 5, ahead: 5, mist: 0.6 }, { lip: LIP, back: 6, ahead: 12, mist: 1 }, { lip: [[-29.5, 16], [-27.5, 6], [-23, -3]], back: 5, ahead: 9, mist: 0.6 }, { lip: [[-78, -17], [-68, -20], [-57, -19.5]], back: 5, ahead: 9, mist: 0.6 }, { lip: [[-60.5, -60], [-60, -47]], back: 4, ahead: 6, mist: 0.6 }],
    top(u, v, h0) {
      let h = ground(u, v, h0); const [e0, y] = waterAt(u, v), e = e0 + 2.5 * noise(u / 10, v / 10, 964); if (e < 40 && R[0](u, v) > 0.5) { const wall = e < 3 ? y + 0.9 + 0.25 * max(0, e) : y + 1.6 + (e - 3) * mix(1.3, 4.5, smooth(-150, -110, v)); h = min(h, wall); } return h;
    },
    look(u, v, o) {
      const [e] = waterAt(u, v), n = noise(u / 9, v / 9, 965), k = noise(u / 26, v / 26, 966), H = hill(u, v), w = min(...R.map(q => q(u, v)), midl(u, v), low(u, v) + 1.5); reset(o, k > 0 ? ALP : MEADOW, 'forest'); o.floor = 0; if (low(u, v) < 3) { o.water = 'green'; o.w = 1; }
      if (e < 13 && v > -140) { o.rock = 1; o.tone = 0.75; land(o, e < 4 ? [0.80, 0.78, 0.70] : [0.52, 0.62, 0.32]); return paint(o, 'greywall'); } if (w < 5) { land(o, [0.42, 0.58, 0.24]); if (n > 0) paint(o, 'moss', 0.8); return; }
      if (H > 7) { land(o, k > 0.3 ? [0.40, 0.55, 0.24] : WOODS); o.wood = 0.75; return; } if (H > 2) return land(o, [0.42, 0.58, 0.25]); if (abs(u) > 84 && k > 0.1) return land(o, [0.64, 0.72, 0.32]);
    },
    things: [
      ['pli_arch', ...BRIDGE, { h: G - 0.5, sink: 0.4, room: 2, size: [1.2, 1.12, 1.15] }], ...[[-31, 'tree_oak'], [-17, 'tree_maple'], [-4, 'tree_birch'], [12, 'tree_oak'], [30, 'tree_maple']].map(([x, k], i) => [k, ...from(BRIDGE, 1.2 * x, 3 * (i % 2) - 1), i * 70, { h: G - 0.9 + 1.12 * (27.5 - 0.0035 * x * x), sink: 1, size: 0.75, room: 0 }]), ['pli_mill', -46, 42, -20, { size: 1.15 }], ['pli_boat', 40, 10, 20, { h: 'water', sink: 0 }], ['pli_boat', 0, 104, -14, { h: 'water', sink: 0, size: 0.9 }], ...[[-82, -50, 20], [-92, -62, 80], [-72, -46, 130], [-102, -54, 160], [-78, -64, 50], [-94, -48, 110]].map(([u, v, t]) => ['trunk_dead', u, v, t, { h: 'water', sink: 1.5, size: 0.9, room: 0 }]),
      ...[[-106, 6, 20, 'a'], [-120, 18, 60, 'b'], [-98, 34, -10, 'b'], [-134, 4, 90, 'a'], [122, 14, -30, 'a'], [136, 24, -60, 'b'], [112, 28, 10, 'b'], [-134, -40, 40, 'b'], [106, -46, -20, 'a']].map(([u, v, t, k]) => ['pli_house_' + k, u, v, t, { size: 1.05 }]), ...[[-104, -10], [-100, 16], [-116, -8], [-142, 18], [104, 10], [116, 0], [128, 10], [-126, -26], [92, -40], [118, -54], [-112, 30]].map(([u, v], i) => ['pli_stack', u, v, 0, { size: 1 + 0.12 * (i % 3) }]), ...fences([[-100, -14], [-112, -20], [-130, -20]], [[98, -6], [116, -10], [134, -2]]),
    ],
    build({ set, up, r }) {
      const inner = (R, I, k = 0.9) => { const c = R.reduce((s, q) => [s[0] + q[0] / R.length, s[1] + q[1] / R.length], [0, 0]); return curve(I.map(i => [c[0] + (R[i][0] - c[0]) * k, c[1] + (R[i][1] - c[1]) * k]), 3); }, walk = (P, h) => along(P, 9.6).forEach(([u, v, t]) => set('walk_deck', u, v, t, { h, sink: 0, room: 0.5, size: [1, 0.75, 1.8] }));   // wooden walks along the water's edge
      walk(inner(L1, [1, 2, 3], 0.9), lev[0] - 0.9); walk(inner(L1, [5, 6, 7, 8], 0.9), lev[0] - 0.9); [[4, 5, 6], [9, 10, 0]].forEach(I => walk(inner(L2, I, 0.92), lev[1] - 0.9)); [[10, 0, 1], [4, 5, 6]].forEach(I => walk(inner(L3, I, 0.92), lev[2] - 0.9)); walk(inner(L4, [9, 0, 1], 0.9), lev[3] - 0.9);
      walk(curve([[-88, 2], [-76, -4], [-64, -9], [-52, -11], [-43, -8]], 3), ML - 0.9); walk(inner(LOW, [8, 0, 1, 2, 3], 0.84), LL - 0.9);
      for (const [i, P] of [[0, [[-24, 36.5], [-8, 35.5]]], [1, [[-20, 80.5], [44, 79]]], [2, [[-20, 124], [38, 122.5]]], [3, [[-12, 164.5], [20, 164]]], [4, [[-29, 17], [-27, 6], [-23, -4]]], [5, [[-80, -16.5], [-68, -20], [-55, -19.5]]]].map((q, i) => [i, q[1]])) for (const [u, v, t] of along(P, i > 3 ? 8 : 13)) if (r() < 0.8) set('pli_sill', u - 1.8 * sin(t * D), v + 1.8 * cos(t * D), t + 8 * (r() - 0.5), { h: i > 3 ? [lev[0], ML][i - 4] : lev[i + 1], sink: 0.25, room: 0, size: 0.9 });
    },
    trees: [...spot(['tree_maple', 'tree_oak', 'tree_birch', 'tree_oak'], [[-40, 34], [-52, 48], [-40, 56], [74, 42], [84, 44], [70, 86], [64, 84], [-46, 90], [-48, 134], [54, 126], [-46, 168], [44, 168], [-36, -20], [-30, -24], [-14, -26], [2, -26], [14, -28], [24, -30], [76, -28], [82, -40], [80, -54], [66, -70], [70, -84], [-48, -110], [-40, -120], [-66, -100], [66, -98], [100, 34], [104, -8]], 0.9, 1.5)],
    plant: [[6000, (u, v, h, rise, w) => {
      const [e] = waterAt(u, v), l = min(...R.map(q => q(u, v)), low(u, v), midl(u, v)); if (l < 2.5 || e < 9 || rise > 1.3 || h < 0.6 || quad(u, v, [BRIDGE[0], BRIDGE[1], 98, 30, BRIDGE[2]]) < 0) return null; if (u < -44 && u > -128 && v < -68 && v > -150) return pick(w, [[0.06, 'tree_shrub'], [u < -96 || v < -125 ? 0.10 : 0, ['tree_fir', 0.8]]]); if (l < 6) return pick(w, [[0.12, 'tree_shrub'], [0.05, ['tree_birch', 0.8]], [0.04, 'tree_oak']]);
      if (hill(u, v) > 4 || abs(u - 10) < 90 && v > 40) return pick(w, [[0.34, ['tree_oak', 0.85 + 0.9 * w]], [0.07, 'tree_maple'], [0.07, ['tree_fir', 0.9]], [0.05, 'tree_birch']]); return noise(u / 22, v / 22, 967) > 0 ? pick(w, [[0.20, 'tree_oak'], [0.05, 'tree_maple'], [0.07, ['tree_fir', 1.1]], [0.05, 'tree_shrub']]) : pick(w, [[0.03, 'tree_oak'], [0.04, 'tree_shrub']]);
    }]],
    paths: [{ p: tidy([[-190, 0], [-150, -8], [-120, -4], [-100, 0], [-98, 24], [-80, 34], [-60, 36], [-52, 42]], 6), w: 3.6, kind: 'dirt', lay: true }, { p: tidy([[180, 0], [150, 8], [126, 6], [108, 18], [98, 34]], 6), w: 3.6, kind: 'dirt', lay: true }],
    fly: [
      { name: 'down past the lakes and under the stone bridge', kind: 'under', sea: true, way: [[-52, 216, 73], [-59, 124, 72], [-63, 49, 52], [-52, -10, 33], [-38, -43, 18], [-23, -61, 10], [-16, -72, 10], [-9, -83, 10], [4, -107, 20], [24, -149, 36], [30, -217, 45]], room: 9 },
      { name: 'over the lower lakes and the mill', kind: 'over', sea: true, way: [[-150, -170, 50], [-100, -100, 40], [-74, -50, 26], [-56, 0, 46], [-34, 50, 52], [-6, 104, 50], [20, 150, 61], [60, 220, 87]], room: 12 },
    ],
  };
})();

// ---- Neuschwanstein: the white castle on its crag, beside it a gorge with a waterfall and a thin iron footbridge high over it; lakes, a yellow castle, a church with a red onion in the fields.
const NEUSCHWANSTEIN = (() => {
  const N = [[213, 96], [17, -258], [-112, 234], [104, 308], [-318, 89]], L = 9, T = 49;
  const RIVER = [[125, -66, 8, 3.6, 0.3], [104, -72, 9, 3.55, 0.4], [70, -78, 10, 3.45, 0.5], [36, -90, 10, 3.3, 0.5], [4, -102, 10, 3.2, 0.5], [-28, -114, 10, 3.05, 0.5], [-58, -132, 9, 2.9, 0.3]], river = course(RIVER);
  const POND = [[-84, -74], [-74, -62], [-56, -58], [-40, -63], [-34, -74], [-42, -86], [-60, -92], [-78, -88]], pond = ringAt(curve(POND, 5, true)), ALPSEE = [[26, 62], [40, 78], [66, 84], [92, 76], [100, 58], [86, 42], [62, 36], [38, 42]], see = ringAt(curve(ALPSEE, 5, true));
  const GORGE = [[14, 48, 3, 44, 1], [13, 38, 4, 42.5, 1], [11, 28, 5, 17, 0.9], [8, 8, 6, 15, 0.8], [5, -14, 6, 13, 0.8], [2, -34, 6, 11, 0.7], [-10, -52, 6, 9.2, 0.5], [-24, -64, 6, 8, 0.3], [-36, -70, 6, 7.6]], brook = course(GORGE);
  const CASTLE = [-50, -18, 6], cragA = (u, v) => quad(u, v, [-47, -14, 60, 24, 8]) + 4 * noise(u / 10, v / 10, 951), cragB = (u, v) => quad(u, v, [34, 4, 26, 42, -12]) + 5 * noise(u / 11, v / 11, 952), BR = [4.5, -14, 0];
  const peaks = range(953, 16, n => {
    n.ridge([[-136, 40, 66], [-120, 66, 92], [-96, 88, 120], [-72, 98, 104], [-48, 106, 128], [-20, 112, 108], [6, 110, 122], [34, 116, 102], [62, 124, 114], [92, 118, 90], [118, 100, 80]], { face: 1.55, gap: [13, 22], tip: 4, flare: 0.36, slabs: 1 }); n.peak([-88, 34, 72], [[-122, 24, 16], [-104, 4, 16], [-76, 8, 30], [-58, 30, 40], [-66, 62, 40], [-104, 66, 40]], { fold: 0.06, horn: 0.14, strip: 11 });
  }, 12), knob = hills([[66, -34, 40, 20], [104, -8, 44, 26], [-128, -30, 44, 22], [-116, 4, 40, 26], [124, 40, 34, 14]], 954);
  const plate = (d, top_, h) => (d > 30 ? h : d > 5 ? h + (top_ - h) * 0.46 * (1 - (d - 5) / 25) ** 1.35 : mix(h + (top_ - h) * 0.46, top_, smooth(5, -4, d)));   // a rock on a wooded foot
  const ground = (u, v, h0) => {
    const f = fbm(u / 34, v / 34, 955, 3); let h = L - 0.8 + 1.4 * f + 9 * smooth(-44, 10, v) + 0.12 * max(0, v); h = mix(h, h0, 0.7 * smooth(120, 165, hypot(u, v + 10)) * smooth(40, -20, v)); h += knob(u, v); h = mix(27, h, smooth(15, 36, dist(u, v, 70, -34)));
    const p = pond(u, v), s = see(u, v), r = river(u, v); h = bank(h, p, 7.4, { slope: 0.3, flat: 5, up: 0.6 }); if (s < 40) h = bank(h, s, 17, { slope: 0.6, flat: 4, up: 0.8 }); h = bank(h, r.d - r.w, r.y, { slope: 0.4, flat: 6, up: 0.9 }); return h;
  };
  const top = (u, v, h0) => {
    let h = ground(u, v, h0); const m = see(u, v) > 6 ? peaks(u, v) : -99; h = max(h, m); h = max(h, plate(cragA(u, v), T - 0.6, h)); if (cragB(u, v) < 30) h = max(h, plate(cragB(u, v), T + 1 + 0.12 * max(0, v), h)); const back = smooth(20, 40, v) * smooth(44, 26, abs(u - 12)); h = max(h, mix(0, 47, back) * (v < 72 ? 1 : 0));
    const b = brook(u, v), d = b.d - b.w; if (v < 60) { const wide = 8 + 3 * noise(u / 14, v / 14, 956) + (v > 30 ? -6 : 0); h = min(h, d < wide ? b.y + 0.8 + 0.3 * max(0, d) : b.y + 3 + (d - wide) * (v < -34 ? 1.2 : 5)); } const w = quad(u, v, [CASTLE[0], CASTLE[1], 54, 18, CASTLE[2]]); return mix(T, h, smooth(1, 5, w));
  };
  const ROAD = tidy([[-150, -100], [-120, -92], [-96, -99], [-72, -104], [-46, -104], [-22, -97], [2, -84], [26, -74], [52, -66], [80, -58], [100, -54]], 6), road = near(ROAD), UP = tidy([[-96, -99], [-104, -76], [-106, -56], [-98, -40], [-88, -28], [-84, -20]], 5), upWay = near(UP);
  return {
    id: 'neuschwanstein', pic: 'eu-geo-neuschwanstein', name: 'Neuschwanstein Castle', at: [48.349, 10.137], bearing: 170, rim: rims(N, [0, 0, 160], [-70, 0, 140], [-20, 70, 130], [10, -80, 100]), fade: 38, clear: [], wild: 0, drain: true, noLake: true, water: 'turquoise',
    rivers: [{ n: 'the Danube River', p: RIVER }, { n: 'the brook in the gorge', p: GORGE }], lakes: [{ n: 'the swan lake', level: 7.4, ring: POND }, { n: 'the lake under the castle', level: 17, ring: ALPSEE }], falls: [{ p: [[13, 40], [12.4, 35], [11.6, 30]], w: 7, mist: 0.9 }],
    top,
    look(u, v, o) {
      const g = ground(u, v, L), m = peaks(u, v), a = cragA(u, v), c = cragB(u, v), n = noise(u / 9, v / 9, 957), k = noise(u / 26, v / 26, 958), b = brook(u, v), e = b.d - b.w; reset(o, k > 0 ? ALP : MEADOW); o.floor = 12;
      if (see(u, v) < 3) o.water = 'deep', o.w = 1; if (pond(u, v) < 3) o.water = 'green', o.w = 1; if (a > 6 && a < 30 && e > 12 || c > 8 && c < 30 && e > 12 && v < 40) { land(o, WOODS); o.wood = 0.7; return; } if (a < 12 || c < 12 || e < 22 && v > -36) { o.rock = 1; o.tone = 0.85; land(o, WOODS); o.wood = 0.6; if (e < 4) land(o, [0.80, 0.79, 0.74]); return paint(o, 'greywall', 0.9); }
      if (m > g + 1 && see(u, v) > 4) { o.rock = 1; o.tone = 0.9; o.snow = 84 + 14 * n; paint(o, 'greywall'); land(o, m < 56 ? WOODS : [0.60, 0.60, 0.57]); if (m < 56) o.wood = 0.5; return; }
      const r = river(u, v); if (r.d - r.w < 5) { land(o, [0.80, 0.78, 0.70]); return paint(o, 'gravel', 0.6); } if (knob(u, v) > 3) { land(o, WOODS); o.wood = 0.7; return; } if (v < -40 && k > 0.3) return land(o, [0.60, 0.72, 0.30]); if (v < -70 && u > 30 && k < -0.2) return paint(o, 'wheat', 0.9);
    },
    things: [
      ['neu_castle', CASTLE[0], CASTLE[1], CASTLE[2], { size: 0.92, h: T, sink: 0, room: 2 }], ['neu_bridge', BR[0], BR[1], BR[2], { h: T + 1.2, sink: 0, room: 2 }], ['neu_yellow', 70, -34, -14, { size: 1.05, h: 27, sink: 0.4 }], ['neu_pilgrim', 14, -58, 10, { size: 1.12 }], ['yacht', 60, 58, 20, { h: 'water', size: 0.7 }], ['canoe', -56, -72, 20, { h: 'water', sink: 0.05, room: 0 }], ['canoe', -64, -80, 60, { h: 'water', sink: 0.05, room: 0 }],
      ...[[40, -66, 170, 'a'], [58, -61, 190, 'b'], [108, -47, 220, 'a'], [58, -76, 10, 'b'], [88, -68, 20, 'a'], [104, -64, 14, 'b'], [-100, -108, 10, 'a'], [-84, -112, -6, 'b'], [-116, -104, 24, 'a'], [-110, -82, 100, 'b'], [-128, -84, 190, 'a'], [-22, -84, 200, 'b']].map(([u, v, t, k]) => ['neu_house_' + k, u, v, t, { size: 1.02 }]), ...[[30, -62, 30], [36, -46, -20], [-18, -100, 40], [-6, -72, 10], [28, -84, 80], [-94, -52, 30]].map(([u, v, t]) => ['dol_hay', u, v, t, {}]), ...fences([[30, -56], [24, -48], [8, -46], [0, -52]], [[-34, -104], [-52, -108], [-70, -108]], [[40, -80], [56, -84]]),
    ],
    trees: [...spot(['tree_maple', 'tree_oak', 'tree_fir', 'tree_birch', 'tree_maple'], [[-30, -88], [-88, -60], [-92, -66], [-26, -76], [-22, -70], [4, -66], [24, -54], [-2, -58], [-66, -50], [-54, -48], [-42, -50], [44, -68], [32, -72], [100, -54], [112, -60], [-74, -96], [-104, -98], [22, -66], [62, -84], [76, -88]], 0.9, 1.4)],
    plant: [[4900, (u, v, h, rise, w) => {
      const r = river(u, v), b = brook(u, v), e = r.d - r.w, a = cragA(u, v), c = cragB(u, v), k = noise(u / 26, v / 26, 959); if (e < 4 || pond(u, v) < 3 || see(u, v) < 3 || road(u, v) < 5 || upWay(u, v) < 4 || rise > 2 || h > 72 || quad(u, v, [CASTLE[0], CASTLE[1], 74, 34, CASTLE[2]]) < 0 || abs(v - BR[1]) < 6 && abs(u - 4) < 32 || b.d < 7) return null;
      if (dist(u, v, 70, -34) < 21 || dist(u, v, 14, -58) < 15) return null; if (a < 30 || c < 30 || knob(u, v) > 3 || v > 0) return h > 66 ? pick(w, [[0.16, ['tree_fir', 0.7]]]) : pick(w, [[0.26, ['tree_fir', 0.8 + w]], [0.08, ['tree_maple', 0.9]], [0.05, 'tree_oak'], [0.04, 'tree_larch']]);
      return k > 0.42 ? pick(w, [[0.10, 'tree_oak'], [0.06, 'tree_maple']]) : pick(w, [[0.012, 'tree_oak'], [0.012, ['tree_apple', 1]], [0.02, 'tree_shrub']]);
    }]],
    paths: [{ p: ROAD, w: 4.6, kind: 'dirt', lay: true }, { p: UP, w: 3.4, kind: 'dirt', lay: true }, { p: tidy([[2, -82], [8, -70], [14, -68]], 4), w: 2.6, kind: 'foot', lay: true }],
    fly: [
      { name: 'under the footbridge through the gorge', kind: 'under', sea: true, way: [[-70, -200, 53], [-38, -140, 48], [-16, -88, 32], [-1, -47, 36], [5, -14, 37], [3, -12, 37], [15, 38, 61], [41, 75, 82], [53, 106, 98]], room: 10 },
      { name: 'round the white castle', kind: 'round', sea: true, way: [[72, -174, 82], [32, -133, 71], [6, -118, 64], [-79, -83, 79], [-109, -32, 89], [-94, 21, 92], [-47, 51, 111], [15, 38, 100], [61, -24, 72], [56, -95, 73], [35, -154, 66]], room: 12 },
    ],
  };
})();

export default [PRAGUE, VIENNA, BUDAPEST, HALLSTATT, BAVARIA, LANDWASSER, STELVIO, RHINE, MATTERHORN, DOLOMITES, PLITVICE, NEUSCHWANSTEIN];
