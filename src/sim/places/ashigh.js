// The high lands of Asia and Siberia: Bhaktapur, a gorge in the Himalaya, Everest, the Potala, the Tiger's Nest, the Karakoram road, Mongolia, the Transsiberian railway, Lake Baikal, the Kazakh steppe, Baikonur, Kamchatka.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md. The models: tools/world/as_high.py)
import { PER_DEG } from '../size.js';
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
// A river's course: o.d metres to its middle, o.w half its width, o.y its level, o.t how far along.
const course = P => { const C = curve(P, 6), f = near(C), o = { d: 0, y: 0, t: 0, w: 0 }, g = (u, v) => { o.d = f(u, v); const a = C[f.i], b = C[f.i + 1]; o.y = a[3] + (b[3] - a[3]) * f.k; g.w = o.w = (a[2] + (b[2] - a[2]) * f.k) / 2; o.t = f.t; return o; }; g.w = 0; return g; };
// The ground beside water: neither under it nor steeper up from it than `slope`.
const bank = (h, d, y, { slope = 0.45, flat = 3, up = 0.9 } = {}) => { const x = max(0, d - flat); return x > 90 ? h : clamp(h, y + up - 0.25 * x, y + up + slope * x); };
// A road on its own shelf [[u, v, height]…]: `half` wide on each side of its middle, `soft` more until the ground is as it was.
const shelfAt = P => { const f = near(P), g = (u, v, h, half = 4, soft = 6) => { const d = f(u, v); g.d = d; g.y = P[f.i][2] + (P[f.i + 1][2] - P[f.i][2]) * f.k; return d > half + soft ? h : mix(g.y, h, smooth(half, half + soft, d)); }; g.d = 0; g.y = 0; return g; };
// Mountains from crest lines (ridges.js); floor: the height of the ground they stand on.
function range(seed, floor_, draw, cell = 13) { const net = new Net(seed, () => floor_); draw(net); if (!net.segs.length) { const [a, b] = net.tris[0][0]; net.seg([a, b, floor_ - 5], [a + 1, b, floor_ - 5], 3, 3); } const r = new Relief(net.segs, () => floor_ - 6, cell, net.tris); return (u, v) => r.at(u, v); }
// A slope in steps 2 m high, level at every even height: the paint `steps` counts on it.
const tread = h => { const q = h / 2, i = floor(q); return 2 * (i + smooth(0.60, 1, q - i)); };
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

// Where these places lie, and how far each may reach: circles, cut back to a little over the middle between it and its neighbours.
const AT = { bhaktapur: [27.5, 84.6, 20], himalaya: [28.6, 82.4, 40], everest: [28, 87.2, 10], potala: [29.75, 91.1, 20], tigersnest: [27.5, 89.5, 330], karakoram: [36.3, 75.2, 355], mongolia: [47.3, 103, 340], transsib: [51.7, 105, 35], baikal: [53.2, 107.6, 40], kazakhsteppe: [51.5, 69.5, 340], baikonur: [46.68, 63.7, 258], kamchatka: [54.3, 160, 0] };
const base = id => ({ id, at: AT[id].slice(0, 2), bearing: AT[id][2] });
const rims = (id, ...C) => { const [a, b, t] = AT[id], c = cos(t * D), s = sin(t * D), N = Object.keys(AT).filter(k => k !== id).map(k => { const n = (AT[k][0] - a) * PER_DEG, e = (AT[k][1] - b) * PER_DEG * cos(a * D); return [e * c - n * s, n * c + e * s]; }).filter(q => hypot(...q) < 900); return C.map(([u, v, r]) => [u, v, min(r, ...N.map(([x, y]) => { const l = hypot(x, y); return l / 2 - 1 - (u * x + v * y) / l; }))]).filter(q => q[2] > 30); };

// Snow and rock of the high mountains: grey walls, snow from about `line` metres up, in ragged tongues.
const giant = (o, u, v, line, { tone = 0.8, floor: f = 30, wild = 14, style = 'greywall' } = {}) => { o.rock = 1; o.tone = tone; o.floor = f; o.snow = line + wild * noise(u / 13, v / 30, 881) + 0.5 * wild * noise(u / 6, v / 11, 882); o.biome = 'steppe'; land(o, [0.52, 0.52, 0.40]); if (style) paint(o, style); };
const circle = (a, b, r, from, to, n, z) => Array.from({ length: n + 1 }, (_, i) => { const w = (from + (to - from) * i / n) * D; return [a + r * cos(w), b + r * sin(w), typeof z === 'function' ? z(w) : z]; });   // part of a circle to fly, angles in degrees, 0 = to the right
const inside = (u, v, [a, b, w, d, t = 0]) => quad(u, v, [a, b, w, d, t]) < 0;

// ---- Bhaktapur: two squares of red brick between tall tiled houses, the temple with five roofs, the potters' wheels, the great white stupa on its hill, mustard in steps, brick kilns, a river, giants of snow on both sides.
const BHAKTAPUR = (() => {
  const B = 30, TOWN = [[-66, -126], [-60, -86], [-44, -62], [-8, -52], [30, -58], [84, -52], [112, -64], [116, -92], [104, -126], [30, -132], [-30, -131]], town = ringAt(curve(TOWN, 5, true));
  const RIVER = [[-4, 262, 7, 31.2, 0.2], [8, 200, 8, 30.4, 0.1], [12, 140, 9, 29.7, 0.1], [0, 92, 9, 29.3, 0.1], [-6, 58, 9, 28.9, 0.1], [8, 32, 10, 28.6, 0.1], [36, 18, 10, 28.3, 0.1], [68, 6, 10, 28, 0.1], [86, -18, 10, 27.7, 0.1], [102, -38, 10, 27.3, 0.2], [122, -58, 10, 26.4, 0.4], [146, -88, 9, 21.5, 0.8], [156, -124, 9, 14, 0.8], [150, -160, 8, 8.5, 0.6], [122, -196, 7, 4.6, 0.3], [79, -216, 6, 2.4, 0]], river = course(RIVER);
  const BROOK = [[-92, -116, 4, 26, 0.6], [-88, -150, 4, 18, 0.8], [-70, -186, 4, 10, 0.7], [-20, -212, 5, 5, 0.4], [40, -222, 5, 3, 0.1], [79, -216, 5, 2.4, 0]];
  const mount = range(1101, B - 2, n => {
    n.peak([-168, 76, 158], [[-240, 30, B], [-214, -22, B], [-160, -14, B], [-120, 10, B], [-92, 48, B], [-80, 96, B], [-110, 146, B], [-170, 160, B], [-240, 130, B]], { fold: 0.08, horn: 0.10, strip: 17 });
    n.peak([158, 112, 160], [[78, 84, B], [98, 30, B], [146, 8, B], [204, 20, B], [240, 80, B], [220, 156, B], [160, 190, B], [92, 158, B]], { fold: 0.08, horn: 0.02, strip: 17 });
    n.peak([124, 100, 116], [[82, 70, B], [104, 28, B], [150, 24, B], [170, 100, B], [104, 146, B]], { fold: 0.08, horn: 0.04, strip: 14 });
    n.ridge([[-150, 236, 84], [-122, 240, 108], [-96, 244, 98], [-70, 246, 122], [-40, 250, 148], [-14, 250, 124], [16, 250, 118], [44, 248, 134], [70, 242, 114], [96, 232, 98], [116, 220, 72]], { face: 1.5, gap: [15, 26], tip: 4, flare: 0.3, slabs: 0.8 });
    for (const [u, v, z, g] of [[-58, 206, 56, 1.1], [-30, 214, 62, 1.1], [44, 210, 60, 1.1], [72, 200, 58, 1.1], [98, 186, 54, 1.0], [-86, 196, 54, 1]]) n.pyramid(u, v, z, { n: 5, g });
    n.ridge([[-176, -86, 58], [-154, -64, 70], [-142, -30, 64], [-128, -2, 72], [-112, 16, 80], [-96, 26, 62], [-80, 36, 44]], { face: 1.05, gap: [14, 24], tip: 3, flare: 0.5, slabs: 0.9 });
  }, 11);
  const KNOLL = [36, -30], knoll = (u, v) => 9 * smooth(43, 26, hypot(u - KNOLL[0], (v - KNOLL[1]) * 1.05));
  const steps = hills([[-68, -50, 46, 12], [-42, 8, 42, 8], [112, 34, 48, 9], [150, -34, 54, 12], [178, 6, 42, 12], [66, 62, 34, 6], [-86, 60, 34, 7]], 1102);
  const ground = (u, v) => {
    const t = town(u, v), r = river(u, v), y = B - 22 * smooth(-138, -215, v) - 10 * smooth(120, 200, u) * smooth(-30, -110, v), s = steps(u, v) * smooth(-2, 16, t); let h = y + max(knoll(u, v), s) + 1.2 * fbm(u / 34, v / 34, 1103, 3) * smooth(0, 20, t); if (s > 0.6) h = mix(h, tread(h), smooth(0.6, 1.6, s));
    h = mix(B, h, smooth(0, 12, t)); return bank(h, r.d - r.w, r.y, { slope: 0.5, flat: 2, up: 0.8 });
  };
  const FIELDS = [[-64, -50, 46, 42, 20], [-40, 6, 52, 38, 0], [112, 34, 64, 42, 0], [148, -32, 60, 52, 20], [180, 4, 46, 40, 0], [66, 62, 40, 30, 0], [-86, 60, 40, 36, 0]], KILN = [[24, 64, 20], [126, -20, -30]];
  const VILLAGE = [[-64, 118], [-52, 124], [-40, 116], [-30, 92], [-24, 98], [-36, 84], [58, 120], [70, 128], [92, 40], [-6, 214], [8, 220], [20, 216], [-46, 128], [84, 66], [52, 86], [120, -4], [44, 134]];
  return {
    ...base('bhaktapur'), kind: 0.1, pic: 'as-town-bhaktapur', name: 'Bhaktapur', rim: rims('bhaktapur', [0, 0, 200], [0, -60, 175], [-120, 40, 120], [0, 160, 140], [90, 120, 130]), fade: 30, wob: 6, drain: true, noLake: true, alone: 260, wild: 0, water: 'milky',
    rivers: [{ n: 'the Hanumante River', p: RIVER }, { n: 'a brook', p: BROOK }], falls: [{ p: [[-108, -100], [-104, -103], [-99, -108], [-94, -113]], w: 5, mist: 0.6 }],
    top(u, v) { return max(ground(u, v), mount(u, v)); },
    look(u, v, o) {
      const g = ground(u, v), m = mount(u, v), n = noise(u / 9, v / 9, 1104), k = noise(u / 26, v / 26, 1105), t = town(u, v); reset(o, k > 0.1 ? [0.50, 0.66, 0.28] : MEADOW); o.floor = B;
      if (m > g + 0.5) { const near_ = v < 40 && u < -60 && m < 90 && dist(u, v, -168, 76) > 84; giant(o, u, v, near_ ? 400 : v > 190 ? 66 : 74, { floor: B }); if (m < (near_ ? 64 : 48) + 10 * n + 8 * k) { o.style = 0; o.s = 0; o.rock = 0.3; o.wood = 0.8; land(o, [0.27, 0.45, 0.20]); } return; }
      if (t < -1.5) { paint(o, 'brick'); land(o, [0.64, 0.34, 0.24]); return; }
      if (t < 10) land(o, [0.66, 0.58, 0.40], 0.7);
      for (const q of FIELDS) if (inside(u, v, q) && quad(u, v, q) < -2 + 4 * n && g > B + 0.8) { paint(o, 'steps'); return; }
      if (dist(u, v, ...KNOLL) < 25) land(o, [0.70, 0.62, 0.46]); else if (dist(u, v, ...KNOLL) < 46) land(o, [0.34, 0.52, 0.22]);
      for (const [a, b] of KILN) if (dist(u, v, a, b) < 13 + 3 * n) { land(o, [0.60, 0.33, 0.22]); return; }
      if (v > -40 && t > 20 && max(abs(u), 0) < 130) { o.farm = 0.75; o.style = 'taro'; o.style = 0; }
    },
    things: [
      ['bhk_nyatapola', -6, -80, 0, { sink: 0.1 }], ['bhk_shikhara', -20, -107, 0, { sink: 0.1 }], ['bhk_shrine', 0, -110, 0, { sink: 0.1 }], ['bhk_palace', 60, -72, 0, { sink: 0.1, size: 0.94 }], ['bhk_pagoda', 76, -96, 0, { sink: 0.1, size: 0.94 }], ['bhk_pagoda_b', -16, -33, 0, { sink: 0.3 }],
      ['bhk_row', 14.5, -106, 90, { sink: 0.1 }], ['bhk_row', 15, -77, 90, { sink: 0.1, size: [0.7, 1, 1] }], ['bhk_house_b', 25, -99, 90, { sink: 0.1, size: 0.8 }], ['bhk_row', 29, -73, 0, { sink: 0.1, size: [0.62, 1.05, 1.2] }],
      ['bhk_basin', 34, -117, 0, { sink: 0, h: B + 0.05 }], ['bhk_basin', -24, -122, 0, { h: B + 0.05, sink: 0, size: 0.72 }], ['bhk_pots', 43, -96, 0, { h: B + 0.1, sink: 0 }], ['bhk_shed', 41, -87, 0, { sink: 0.1 }], ['bhk_shed', 57, -95, 70, { sink: 0.1 }], ['bhk_shed', 57, -105, 75, { sink: 0.1 }],
      ['bhk_stupa', KNOLL[0], KNOLL[1], 0, { size: 0.98, h: B + 9.6, sink: 0 }],
      ...KILN.map(([u, v, t]) => ['bhk_kiln', u, v, t, { sink: 0.3 }]),
    ],
    build({ set, r }) {
      const RED = [['bhk_house_a', 8.6, 8.2], ['bhk_house_b', 10.5, 8.4], ['bhk_house_c', 7.8, 8], ['bhk_row', 28, 10.4]], FLAT = [['bhk_house_d', 9, 8.4], ['bhk_house_e', 8, 8], ['bhk_house_f', 8.4, 8.8]], BOTH = [...RED.slice(0, 3), ...FLAT], T = ['#ecc24a', '#7fc4bb', '#dd8f64', '#f2e6c6', '#e0a08f'];
      row(set, [[-35, -128], [-34, -84], [-30, -72]], RED, { r, sink: 0.1 }); row(set, [[-46, -130], [-45, -86], [-39, -70], [-30, -62]], FLAT, { r, sink: 0.1, tints: T, gap: 0.3 }); row(set, [[-57, -126], [-56, -92]], FLAT, { r, sink: 0.1, tints: T, gap: 1.5 });
      row(set, [[-28, -63], [16, -60]], BOTH, { r, sink: 0.1, tints: T, gap: 0.2 }); row(set, [[-16, -52], [4, -50]], FLAT, { r, sink: 0.1, tints: T, gap: 1 });
      row(set, [[92, -62], [90, -84]], RED, { r, sink: 0.1, tints: T }); row(set, [[90, -86], [93, -128]], FLAT, { r, sink: 0.1, tints: T, gap: 0.4 }); row(set, [[104, -66], [101, -86], [104, -122]], FLAT, { r, sink: 0.1, tints: T, gap: 0.5 });
      row(set, [[88, -127], [58, -127]], FLAT, { r, sink: 0.1, tints: T, gap: 0.3 });
      VILLAGE.forEach(([u, v], i) => set(i % 3 ? 'bhk_house_d' : 'bhk_house_f', u, v, (i * 47) % 90 - 45, { size: 0.8, sink: 0.3, tint: T[i % 5] }));
    },
    trees: [['tree_oak', -30, -104, 0.95, 0], ...spot(['tree_oak', 'tree_chestnut'], [[-48, -62], [-70, 96], [-50, 104], [-18, 84], [-12, 70], [-28, -44], [92, 34], [76, 46], [128, 10], [0, 198], [-14, 206], [30, 208], [62, 104], [84, 100], [-28, 30], [104, -44], [68, -40]], 0.8, 1.2), ...spot(['tree_palm'], [[-66, -112], [-70, -124], [116, -96], [114, -112], [-54, -80]], 0.7, 0.9)],
    plant: [[7000, (u, v, h, rise, w) => {
      const t = town(u, v), m = mount(u, v), g = ground(u, v); if (t < 6 || river(u, v).d < river.w + 6 || rise > (u < -60 && v < 40 ? 1.9 : 1.1)) return null; const q = noise(u / 22, v / 22, 1106);
      if (m > g + 0.5) { const n = v < 40 && u < -60; return m < (n ? 66 : 40) + 10 * q ? sow(w, n ? 0.95 : 0.4, [[0.6, 'tree_oak'], [0.25, 'tree_chestnut'], [0.15, 'tree_spruce_b']], 0.9) : null; }
      const k = dist(u, v, ...KNOLL); if (k > 24 && k < 42) return sow(w, 0.6, [[0.7, 'tree_oak'], [0.3, 'tree_scrub']], 0.55); if (FIELDS.some(f => quad(u, v, f) < 3) || KILN.some(([a, b]) => dist(u, v, a, b) < 16)) return null;
      return u < -70 && v < -30 ? sow(w, 0.95, [[0.8, 'tree_oak'], [0.2, 'tree_chestnut']], 0.9) : q > 0.35 ? sow(w, 0.10, [[1, 'tree_oak']], 0.7) : null;
    }]],
    paths: [{ p: [[-6, 214], [-14, 150], [-26, 100], [-34, 62], [-24, 36], [8, 33], [16, 8], [2, -22], [2, -52]], w: 5 }, { p: [[84, -52], [98, -47], [116, -28], [150, 6], [196, 10], [244, -20]], w: 5 }],
    fly: [{ name: 'Round the great stupa', kind: 'round', way: [[24, -132, 58], [6, -106, 54], ...circle(KNOLL[0], KNOLL[1], 68, 212, -40, 11, w => 41 - 9 * sin(w)), [58, -110, 50], [28, -146, 56]], room: 9 }],
  };
})();

// ---- A gorge in the Himalaya: a long bridge hung with flags from the white stupa to the monastery on its crag, waterfalls on both walls, milky water far below, terraces of barley, stone houses, three white peaks in a row and the Fish Tail.
const HIMALAYA = (() => {
  const L = 28, H = 58;   // the river's level in front, the height of the shoulders
  const RIVER = [[14, 268, 8, 33.4, 0.3], [6, 200, 9, 32.4, 0.4], [18, 140, 9, 31.6, 0.5], [40, 84, 9, 31, 0.5], [30, 40, 9, 30.4, 0.6], [8, 0, 10, 29.8, 0.7], [-4, -44, 11, 29, 0.8], [-3, -88, 12, 28.4, 0.8], [5, -130, 12, 27.4, 0.8], [6, -176, 11, 24, 0.9], [22, -214, 9, 17, 0.9], [66, -246, 7, 10, 0.8], [130, -268, 6, 5, 0.6], [187, -281, 6, 3.4, 0]], river = course(RIVER);
  const mount = range(1201, L, n => {
    n.peak([-206, 84, 148], [[-262, 20, L], [-226, -14, L], [-190, -16, L], [-162, 10, L], [-160, 90, 60], [-190, 150, L], [-262, 150, L]], { fold: 0.09, horn: 0.10, strip: 15 });
    n.peak([-146, 108, 156], [[-190, 70, 60], [-166, 14, L], [-130, 2, L], [-98, 30, L], [-92, 100, 60], [-120, 170, L], [-190, 160, L]], { fold: 0.09, horn: 0.10, strip: 15 });
    n.peak([-66, 112, 132], [[-112, 80, 50], [-90, 28, L], [-56, 14, L], [-20, 40, L], [-4, 100, L], [-20, 160, L], [-90, 170, L]], { fold: 0.09, horn: 0.12, strip: 14 });
    n.ridge([[-206, 84, 128], [-176, 100, 112], [-146, 108, 132], [-106, 114, 104], [-66, 112, 116]], { face: 1.4, gap: [14, 22], tip: 3, flare: 0.2, slabs: 0.7 });
    n.peak([88, 148, 176], [[22, 128, L], [34, 90, L], [80, 60, L], [128, 72, 40], [166, 116, L], [174, 172, L], [122, 222, L], [46, 208, L]], { fold: 0.10, horn: 0.02, strip: 15 });
    n.peak([102, 142, 166], [[60, 130, 90], [84, 104, 80], [122, 110, 80], [130, 160, 90], [100, 184, 90]], { fold: 0.06, horn: 0.02, strip: 12 });
    n.peak([98, 92, 100], [[56, 66, 34], [92, 44, 40], [138, 70, 44], [124, 120, 60], [76, 124, 60]], { fold: 0.09, horn: 0.06, strip: 12 }); n.peak([58, 116, 104], [[24, 110, L], [40, 84, 40], [72, 84, 60], [84, 124, 80], [54, 150, 60]], { fold: 0.09, horn: 0.06, strip: 12 });
    n.peak([186, 96, 116], [[150, 84, 44], [168, 56, 40], [206, 52, 34], [226, 90, L], [210, 140, L], [166, 136, L]], { fold: 0.08, horn: 0.10, strip: 13 }); n.peak([164, 116, 100], [[132, 100, 40], [156, 78, 44], [190, 90, 50], [184, 146, L], [144, 146, L]], { fold: 0.08, horn: 0.10, strip: 12 });
    n.ridge([[-40, 226, 88], [-14, 234, 98], [16, 232, 92], [44, 236, 106], [80, 236, 96]], { face: 1.4, gap: [14, 24], tip: 3, flare: 0.3 });
  }, 11);
  const LEFT = ringAt(curve([[-124, -190], [-128, -110], [-112, -64], [-72, -38], [-36, -48], [-22, -66], [-22, -100], [-19, -140], [-16, -196]], 5, true)), RIGHT = ringAt(curve([[24, -196], [20, -140], [21, -104], [25, -76], [31, -58], [30, -34], [44, -18], [66, -20], [82, -40], [120, -56], [136, -110], [126, -190]], 5, true));
  const FIELDS = [[-90, -92, 50, 34, 24], [-60, -90, 34, 26, 0], [-98, -128, 34, 40, 0], [-52, -138, 40, 30, 0], [-34, -156, 26, 34, 0], [42, -104, 22, 44, 8], [62, -130, 40, 34, 0], [92, -130, 34, 34, 0], [66, -156, 56, 26, 0]];
  const crag = (u, v) => 13 * smooth(27, 14, hypot((u - 52) / 1.15, v + 38)) + 3 * smooth(16, 8, hypot(u - 37, v + 40));
  const green = hills([[128, -6, 70, 22], [176, 22, 56, 18], [104, 40, 46, 16], [210, -30, 60, 24], [160, 70, 44, 8]], 1202), pond = (u, v) => hypot((u - 158) / 1.5, v - 48);
  const ground = (u, v) => {
    const r = river(u, v), d = r.d - r.w, f = fbm(u / 26, v / 26, 1203, 3), l = LEFT(u, v), q = RIGHT(u, v); let h = r.y + 2 + 0.10 * clamp(d, 0, 90) + 9 * smooth(16, 46, d) * smooth(-60, 20, v) + 3 * f;   // the valley floor and its slopes
    if (u > 40) h = max(h, 32 + green(u, v)); if (hypot(u - 158, v - 48) < 40) h = mix(41, h, smooth(16, 34, pond(u, v)));
    const top = u < 0 ? H + 11 - 0.17 * max(0, hypot(u + 64, (v + 66) * 0.9) - 10) + 1.5 * f : H + 3 - 0.13 * max(0, hypot(u - 92, v + 62) - 24) + 1.2 * f + crag(u, v);
    const e = u < 0 ? l : q, back = u < 0 ? smooth(-60, -44, v) * smooth(-40, -80, u) : smooth(60, 90, u) * smooth(-70, -40, v); h = mix(h, max(h, top), smooth(mix(4.5, 34, back), -mix(4, 6, back), e + 2.6 * noise(u / 8, v / 8, 1204)));
    h = max(h, max(0, crag(u, v) > 6 ? H + crag(u, v) - 1 : 0)); if (e < -4) { let q = 99; for (const f of FIELDS) q = min(q, quad(u, v, f)); if (q < 4) h = mix(tread(h), h, smooth(0, 4, q)); } return bank(h, d, r.y, { slope: 2.4, flat: 1, up: 0.8 });
  };
  const flat = [[-46, -109, 11], [-63, -120, 10], [-32, -112, 8], [-74, -104, 8], [60, -87, 11], [66, -104, 10], [82, -100, 10], [86, -78, 10], [-64, -64, 9]].map(([u, v, r]) => [u, v, r, 0]), LEVELS = new Map();
  const level = (u, v) => { let h = ground(u, v); for (const q of flat) { const d = hypot(u - q[0], v - q[1]); if (d < q[2] + 5) { let y = LEVELS.get(q); if (y === undefined) LEVELS.set(q, y = ground(q[0], q[1])); h = mix(y, h, smooth(q[2] - 3, q[2] + 5, d)); } } return h; };

  const HOUSES = [['b', -46, -109, 0], ['a', -63, -118, -24], ['b', -33, -110, -18], ['a', -74, -104, 10], ['a', 60, -87, -14], ['c', 66, -105, 16], ['b', 82, -100, 10], ['a', 88, -78, 6], ['b', 104, -94, 0]];
  return {
    ...base('himalaya'), kind: 0.3, pic: 'as-bridge-himalaya', name: 'a gorge in the Himalaya', rim: rims('himalaya', [0, 0, 200], [0, -60, 175], [-150, 60, 130], [90, 110, 130], [0, 160, 120]), fade: 32, wob: 6, drain: true, noLake: true, alone: 240, wild: 0.05, water: 'milky',
    rivers: [{ n: 'the Modi River', p: RIVER }], lakes: [{ n: 'a pond', level: 41, ring: [[142, 44], [146, 54], [160, 57], [174, 52], [174, 43], [158, 38]] }],
    falls: [{ p: [[-30, -84], [-24, -83], [-18, -82], [-11, -81]], w: 3, mist: 0.7 }, { p: [[29, -80], [22, -80], [14, -81], [9, -82]], w: 3, mist: 0.7 }],
    top(u, v) { return max(level(u, v), mount(u, v)); },
    look(u, v, o) {
      const g = ground(u, v), m = mount(u, v), n = noise(u / 9, v / 9, 1205), k = noise(u / 24, v / 24, 1206), r = river(u, v); reset(o, k > 0 ? [0.48, 0.64, 0.27] : [0.42, 0.59, 0.24]); o.floor = L;
      if (m > g + 0.5) { giant(o, u, v, u > 20 ? 58 : 62, { floor: L }); if (m < 46 + 10 * n + 6 * k) { o.style = 0; o.s = 0; o.rock = 0.4; o.wood = 0.6; land(o, [0.33, 0.47, 0.22]); } return; }
      o.rock = 0.9; o.tone = 0.8; paint(o, 'greywall'); if (r.d < r.w + 8) { land(o, [0.60, 0.58, 0.54]); return; }
      const w = min(LEFT(u, v), RIGHT(u, v)); if (w < -4) for (const q of FIELDS) if (quad(u, v, q) < -1.5 + 2.5 * n) { paint(o, 'steps'); o.rock = 0; return; }
      if (w < -3) for (const q of flat) if (hypot(u - q[0], v - q[1]) < q[2] + 1.5 * n) { land(o, [0.70, 0.62, 0.48]); o.rock = 0; o.style = 0; return; }
      if (w > 4 && v < 60) o.wood = 0.4;
    },
    things: [
      ['him_flagbridge', 0.5, -56, 25.5, { size: [0.80, 1.35, 1.25], h: 68.4, sink: 0, room: 2 }], ['him_stupa', -64, -64, 0, { sink: 0.4 }], ['him_monastery', 56, -36, -8, { h: 70.6, sink: 0, size: 0.95 }], ['him_oldbridge', 5, -8, 8, { h: 40, sink: 0, room: 0 }],
      ...HOUSES.map(([k, u, v, t]) => [`him_house_${k}`, u, v, t, { sink: 0.2 }]),
      ...line('him_wall', [[-86, -124], [-60, -128], [-38, -121]], 9.4, { sink: 0.3, room: 0 }), ...line('him_wall', [[50, -114], [72, -114], [96, -108]], 9.4, { sink: 0.3, room: 0 }),
      ['him_wood', -39, -116, 0, { sink: 0.1, room: 0 }], ['him_wood', 76, -111, 10, { sink: 0.1, room: 0 }], ['him_house_b', 140, 34, 20, { sink: 0.4 }], ['him_house_a', 180, 44, -20, { sink: 0.4 }], ['him_house_b', 152, 64, -10, { sink: 0.4 }], ['him_house_b', 24, 22, -40, { sink: 0.4, size: 0.8 }], ['him_house_b', 30, 4, -20, { sink: 0.4, size: 0.8 }],
    ],
    trees: [...spot(['tree_rhodo_red', 'tree_rhodo_pink', 'tree_rhodo_white'], [[-32, -96], [-26, -92], [-25, -100], [-94, -92], [-88, -78], [-100, -104], [-28, -124], [-22, -122], [36, -86], [40, -80], [46, -76], [34, -92], [58, -72], [26, -126], [30, -134], [98, -66], [104, -74], [120, -30], [92, -112]], 0.9, 1.25),
      ...spot(['tree_fir', 'tree_spruce_a'], [[-96, -72], [-104, -80], [-88, -66], [-108, -92], [28, -106], [33, -70], [38, -66], [70, -30], [76, -46], [82, -54], [100, -118], [96, -128], [106, -122], [70, -128]], 0.75, 1.1), ...spot(['tree_oak'], [[-54, -92], [-100, -122], [-80, -132], [94, -58], [108, -96], [90, -64], [72, -70]], 0.7, 1)],
    plant: [[4600, (u, v, h, rise, w) => {
      const r = river(u, v), m = mount(u, v), g = ground(u, v), l = min(LEFT(u, v), RIGHT(u, v)); if (r.d < r.w + 5 || rise > 1.15 || pond(u, v) < 18) return null; const q = noise(u / 20, v / 20, 1207);
      if (m > g + 0.5) return m < 52 + 10 * q ? sow(w, 0.5, [[0.7, 'tree_fir'], [0.3, 'tree_spruce_a']], 0.8) : null; if (dist(u, v, 0, -50) < 46) return null; if (l < 0) return l > -9 && rise < 0.8 && !FIELDS.some(f => quad(u, v, f) < 1) ? sow(w, 0.10, [[0.5, 'tree_scrub'], [0.25, 'tree_rhodo_red'], [0.25, 'tree_oak']], 0.7) : null;
      return sow(w, u > 60 ? 0.22 + 0.3 * q : 0.34 + 0.3 * q, [[0.6, 'tree_fir'], [0.25, 'tree_oak'], [0.15, 'tree_scrub']], 0.8);
    }]],
    paths: [{ p: [[-34, -72], [-54, -80], [-58, -98], [-54, -122], [-80, -140]], w: 3, kind: 'foot', lay: true }, { p: [[40, -48], [52, -66], [72, -92], [94, -108]], w: 3, kind: 'foot', lay: true }],
    fly: [{ name: 'Under the flag bridge', kind: 'under', way: [[10, -190, 36], [4, -140, 21], [-2, -90, 19], [-1, -52, 20], [4, -20, 27], [14, 14, 31], [32, 60, 32], [38, 110, 40]], room: 9 }],
  };
})();

// ---- Everest: one great wall of snow and dark rock: the pyramid with its yellow band and a plume of snow, high ridges to its neighbours on both sides, buttresses down to the valley; a glacier winds out between their feet; turquoise ponds, orange tents, a monastery among rhododendrons, a stupa with flags.
const EVEREST = (() => {
  const B = 31, SUMMIT = [4, 192];
  const ICE = curve([[52, 142, 13, 98], [42, 122, 14, 84], [30, 100, 16, 71], [14, 78, 17, 61], [-4, 56, 18, 53], [-24, 34, 18, 47], [-44, 12, 18, 43], [-57, -10, 18, 40.5], [-54, -32, 17, 38.6], [-34, -47, 15, 37], [-10, -54, 13, 35.4], [10, -58, 9, 33]], 7), ICE2 = curve([[158, 84, 8, 112], [150, 62, 9, 92], [138, 38, 10, 70], [126, 14, 11, 52], [116, -8, 11, 41], [108, -26, 7, 34]], 7);
  const mount = range(1311, B - 2, n => {
    const big = { face: 1.32, gap: [13, 22], tip: 5, flare: 0.34, slabs: 1.1, sway: [-0.4, 0.4] }, low = { ...big, face: 1.2, gap: [11, 18], tip: 4 };
    n.ridge([[-250, 160, 70], [-214, 156, 92], [-176, 150, 128], [-150, 160, 108], [-125, 170, 91], [-95, 176, 106], [-68, 181, 125], [-30, 188, 150], [4, 192, 181], [24, 191, 167], [42, 190, 151], [68, 187, 131], [92, 185, 142], [116, 182, 151], [134, 172, 136], [142, 152, 140], [154, 130, 152], [172, 121, 122], [188, 108, 98], [204, 92, 84], [226, 72, 66], [252, 48, 48]], big);
    n.ridge([[-256, 34, 66], [-231, 40, 74], [-217, 50, 80], [-201, 60, 90], [-183, 70, 93], [-168, 74, 80], [-150, 66, 72], [-137, 52, 60], [-124, 34, 48]], low); n.ridge([[-183, 70, 90], [-184, 104, 90], [-180, 128, 104], [-176, 150, 122]], low);
    n.ridge([[4, 192, 168], [-12, 162, 134], [-20, 136, 122], [-22, 112, 128], [-38, 100, 108], [-56, 88, 92], [-80, 74, 76], [-101, 60, 62], [-118, 44, 46]], big); n.ridge([[-22, 112, 126], [-8, 106, 104], [6, 104, 92]], low); n.ridge([[-22, 112, 124], [-26, 88, 98], [-34, 66, 74]], low);
    n.ridge([[154, 130, 150], [134, 118, 124], [112, 104, 106], [90, 90, 92], [66, 74, 82], [44, 58, 74], [24, 44, 62], [8, 28, 46]], big); n.ridge([[60, 70, 78], [62, 44, 70], [68, 20, 62], [78, -2, 50], [84, -22, 38]], low); n.ridge([[154, 130, 148], [152, 104, 116], [160, 78, 96], [172, 50, 76], [178, 22, 56], [180, 0, 42]], big); n.ridge([[112, 104, 104], [110, 76, 84], [106, 48, 66], [104, 22, 50]], low); n.ridge([[188, 108, 96], [196, 82, 78], [199, 54, 60], [196, 24, 42]], low); n.ridge([[226, 72, 66], [230, 48, 54], [228, 20, 40]], low);
  }, 10);
  const tongue = (P, k = 1) => { const f = near(P); return (u, v) => { f(u, v); const a = P[f.i], b = P[f.i + 1], w = a[2] + (b[2] - a[2]) * f.k, d = hypot(u - a[0] - (b[0] - a[0]) * f.k, v - a[1] - (b[1] - a[1]) * f.k) + 2.2 * noise(u / 11, v / 11, 1303); return d > w ? -99 : a[3] + (b[3] - a[3]) * f.k + k * (2.4 * (1 - (d / w) ** 2) + 1.2 * noise(u / 9, v / 9, 1304)); }; };
  const ice = near(ICE), t1 = tongue(ICE), t2 = tongue(ICE2, 0.6), glacier = (u, v) => { const b = t2(u, v); return max(t1(u, v), b < 0 ? -99 : min(b, mount(u, v) + 2.6)); };
  const HILL = ringAt(curve([[-260, -56], [-170, -58], [-104, -62], [-60, -70], [-34, -80], [-17, -96], [-10, -118], [-9, -150], [-14, -250], [-260, -250]], 6, true)), KNOLL = ringAt(curve([[13, -104], [20, -91], [34, -85], [50, -89], [60, -102], [66, -128], [70, -250], [4, -250], [6, -140]], 6, true));
  const hill = (u, v) => 23 * smooth(15, -9, HILL(u, v)), knoll = (u, v) => 25 * smooth(14, -12, KNOLL(u, v));
  const PONDS = [[[11, -64], [16, -56], [32, -53], [46, -57], [45, -66], [27, -70]], [[-86, -42], [-80, -30], [-72, -28], [-72, -40], [-78, -48]], [[-92, -18], [-88, -11], [-82, -14], [-86, -21]], [[84, -78], [90, -70], [104, -68], [114, -75], [100, -82]]], pond = PONDS.map(P => ringAt(curve(P, 4, true)));
  const ground = (u, v) => {
    const f = fbm(u / 18, v / 18, 1305, 3), q = ice(u, v), P = min(...pond.map(f => f(u, v))); let h = B + 1.2 + 1.6 * f + 5 * smooth(28, 15, abs(q - 7)) * smooth(-70, -20, v) * (0.7 + 0.5 * noise(u / 8, v / 8, 1306)) + max(hill(u, v), knoll(u, v)) * (1 + 0.05 * f) + 9 * smooth(80, 190, abs(u)) + 24 * smooth(10, 110, v);
    return P < 20 ? bank(h, P, B, { slope: 0.4, flat: 2, up: 0.6 }) : h;
  };
  const MON = [-58, -96], monk = ground(...MON) - 0.4, STU = [34, -100], green = (u, v) => hill(u, v) > 9;
  const top = (u, v) => { const g = mix(monk, max(ground(u, v), mount(u, v)), smooth(12, 20, hypot((u - MON[0]) / 1.1, v - MON[1]))); return max(g, glacier(u, v)); };
  const clean = (u, v, z) => { const a = dist(u, v, ...SUMMIT); let s = 0.40 + 0.34 * smooth(48, 92, z); s = mix(0.16, s, max(smooth(40, 92, a), smooth(116, 98, z))); if (u < -60 && v < 100) s -= 0.16; if (u < -120 && v >= 100) s = min(s, 0.62); s = mix(0.24, s, smooth(12, 30, abs(u - 74 + 0.1 * v)) + smooth(66, 84, z) + smooth(48, 66, v)); return clamp(s + 0.16 * noise(u / 26, v / 26, 1312), 0.21, 0.95); };   // how much snow lies there
  return {
    ...base('everest'), kind: 0.9, cap: 170, pic: 'as-nat-everest', name: 'Mount Everest', rim: rims('everest', [0, 0, 200], [0, -50, 180], [-120, 90, 150], [0, 170, 120], [130, 110, 150]), fade: 30, wob: 6, drain: true, noLake: true, alone: 240, wild: 0, water: 'teal',
    lakes: PONDS.map((ring, i) => ({ n: ['the ice pond', 'the blue pond', 'a pond', 'a pond'][i], level: B, ring })), top,
    look(u, v, o) {
      const g = ground(u, v), m = mount(u, v), i = glacier(u, v), n = noise(u / 9, v / 9, 1307), k = noise(u / 22, v / 22, 1308); reset(o, [0.58, 0.56, 0.52], 'steppe'); o.floor = B;
      if (i > max(g, m) - 0.5) { o.rock = 1; o.tone = 1; land(o, [0.86, 0.93, 0.97]); paint(o, 'icefall'); return; }
      if (m > g + 0.5) { o.rock = 1; o.tone = 1; land(o, [0.56, 0.54, 0.51], 1); paint(o, 'himal', clean(u, v, m)); return; }
      if (green(u, v)) { land(o, n > 0.3 ? [0.52, 0.58, 0.30] : [0.42, 0.56, 0.25]); o.biome = 'meadow'; if (dist(u, v, ...MON) < 17) land(o, [0.68, 0.62, 0.50]); return; }
      if (knoll(u, v) > 5) { land(o, k > 0 ? [0.50, 0.46, 0.38] : [0.47, 0.48, 0.33]); return; } paint(o, 'himal', 0.1);
    },
    things: [
      ['evr_monastery', MON[0], MON[1], 14, { h: monk + 0.1, sink: 0, size: 0.72 }], ['evr_stupa', STU[0], STU[1], 0, { h: ground(...STU) - 0.4, sink: 0, size: 1.1 }], ['evr_tents', -16, -72, 6, { sink: 0.05, size: 0.8 }], ['evr_tents', 0, -76, 160, { sink: 0.05, size: 0.72 }], ['evr_tents', 6, -84, 24, { sink: 0.05, size: 0.7 }],
      ...along(ICE.map(q => [q[0], q[1]]), 17).slice(1, -1).map(([u, v, t], i) => [i % 2 ? 'evr_icefield_a' : 'evr_icefield_b', u, v, t + 90, { h: t1(u, v) - 0.7, sink: 0, room: 0 }]),
    ],
    falls: [{ steam: [7, 191.5], h: 10, size: 1.6, w: 1.2, drift: 7 }, { steam: [9, 191.5], h: 15, size: 2.6, w: 1.6, drift: 11 }, { steam: [11, 191], h: 20, size: 3.4, w: 2.4, drift: 12 }],
    trees: [...spot(['tree_rhodo_red'], [[-88, -92], [-84, -95], [-40, -112], [-36, -109], [-33, -113], [-80, -112], [-92, -97], [-44, -115]], 0.7, 1.0), ...spot(['tree_bush_rock', 'tree_scrub'], [[-84, -82], [-90, -84], [-36, -92], [-30, -94], [-60, -122], [-54, -120], [-24, -106], [-98, -88], [-44, -80]], 0.9, 1.3), ...spot(['tree_rock_big', 'tree_boulders', 'tree_rock_flat'], [[-28, -98], [-20, -104], [58, -96], [48, -86], [56, -118], [20, -112], [-30, -66], [-94, -48], [62, -78], [70, -60], [76, -50]], 0.5, 0.9)],
    plant: [[2600, (u, v, h, rise, w) => { if (rise > 0.7 || h > 62 || glacier(u, v) > 0 || pond.some(f => f(u, v) < 3)) return null; if (green(u, v)) return dist(u, v, ...MON) > 19 ? sow(w, 0.2, [[0.4, 'tree_scrub'], [0.4, 'tree_cushion'], [0.2, 'tree_bush_rock']], 0.7) : null; return mount(u, v) > ground(u, v) ? null : sow(w, 0.16, [[0.5, 'tree_boulders'], [0.3, 'tree_rock_heap'], [0.2, 'tree_rock_flat']], 0.6); }]],
    fly: [{ name: 'Up the glacier and through the saddle', kind: 'over', sea: true, way: [[8, -196, 82], [3, -124, 68], [-2, -62, 62], [6, -10, 72], [24, 32, 89], [46, 72, 107], [72, 140, 136], [97, 185, 152], [110, 232, 154], [116, 285, 148]], room: 11 }],
  };
})();

// ---- Lhasa: the Potala on its red hill, white stairs in zigzag, a golden temple at the foot, a lake among willows with a pavilion, the old town of white houses, two stupas with flags between them, barley, brown mountains with snow on their tips.
const POTALA = (() => {
  const B = 41, P = [0, 58], S = [1.35, 1, 1.2], TOP = B + 40;
  const RIVER = [[-226, 214, 7, 41.2, 0.1], [-190, 170, 8, 40.6, 0], [-152, 128, 9, 40.3, 0], [-186, 96, 9, 40, 0], [-228, 66, 10, 39.8, 0], [-206, 30, 10, 39.6, 0], [-146, 6, 10, 39.4, 0], [-118, -12, 10, 39.2, 0], [-140, -34, 10, 39, 0], [-172, -52, 10, 38.8, 0], [-176, -76, 10, 38.8, 0]], river = course(RIVER);
  const LAKE = [[-68, -34], [-56, -20], [-30, -15], [2, -16], [24, -26], [32, -42], [20, -56], [-8, -62], [-38, -58], [-60, -48]], lake = ringAt(curve(LAKE, 5, true)), MARSH = [[-196, -78], [-184, -70], [-164, -74], [-156, -90], [-168, -104], [-190, -98]], marsh = ringAt(curve(MARSH, 5, true));
  const TOWN = [[50, 6], [52, -62], [66, -74], [116, -72], [150, -44], [184, -14], [178, 12], [140, 16], [96, 10]], town = ringAt(TOWN);
  const mount = range(1401, B - 2, n => {
    const pk = (u, v, z, r, s) => n.peak([u, v, z], Array.from({ length: 7 }, (_, i) => { const a = 0.5 + i * 0.8976, q = r * (0.85 + 0.25 * ((i * 0.618 + s) % 1)); return [u + q * cos(a), v + q * sin(a) * 0.8, B]; }), { fold: 0.07, horn: 0.12, strip: 17 });
    pk(-206, 168, 104, 84, 0.1); pk(-128, 214, 100, 76, 0.4); pk(-62, 238, 108, 70, 0.7); pk(20, 244, 100, 74, 0.2); pk(90, 230, 106, 78, 0.5); pk(164, 196, 108, 84, 0.9); pk(226, 140, 92, 66, 0.3); pk(-240, 108, 86, 56, 0.6);
    pk(-160, 170, 80, 62, 0.3); pk(126, 186, 78, 60, 0.8); pk(-20, 222, 78, 54, 0.1); pk(206, 108, 64, 46, 0.4);
  }, 12);
  const hill = (u, v) => { const x = max(0, abs(u) - 84), y = v - P[1], side = smooth(74, 128, abs(u)), f = y < 0 ? (y > -20 ? 40 + 0.7 * y : 26 + 0.87 * (y + 20)) - 6 * side : 40 - 1.05 * max(0, y - 26 + 22 * side), n = 3.6 * fbm(u / 12, v / 12, 1402, 3) * smooth(58, 80, abs(u) + 24 * smooth(22, 36, y)), s = 39 - 0.78 * x * (1 + 0.22 * noise(v / 14, 3, 1403)); return clamp(min(f, s, 40) + n, 0, 41); };
  const ground = (u, v) => { const w = lake(u, v), t = town(u, v), r = river(u, v), m = marsh(u, v), f = 0.8 * fbm(u / 40, v / 40, 1404, 2) * smooth(0, 20, min(t, w)); let h = B + f; h = max(h, hill(u, v) > 0.4 ? B + hill(u, v) : 0); h = bank(h, w, 40.2, { slope: 0.3, flat: 5, up: 0.6 }); h = bank(h, m, 38.8, { slope: 0.3, flat: 3, up: 0.6 }); return bank(h, r.d - r.w, r.y, { slope: 0.3, flat: 3, up: 0.7 }); };
  const FIELDS = [[-122, -92, 34, 40, -8], [-78, -106, 44, 38, -8], [-28, -112, 44, 34, -6], [-206, 128, 60, 9, 0], [-176, 146, 50, 8, 0], [-232, 142, 40, 8, 4], [-176, 60, 40, 10, -4], [168, 66, 70, 11, 0], [150, 88, 60, 10, 0], [204, 84, 50, 10, 0], [186, 108, 60, 9, 0], [216, 52, 40, 12, 0], [130, 108, 50, 8, 0]];
  const Q = quarter({ at: [122, -22], turn: 8, w: 40, d: 20, lane: 5.5, n: 4, inside: town, sway: 2, seed: 1405 }), willows = along([...curve(LAKE, 5, true), curve(LAKE, 5, true)[0]].map(([u, v]) => { const l = hypot(u + 18, v + 38) || 1; return [u + (u + 18) / l * 7, v + (v + 38) / l * 6]; }), 8.2);
  return {
    ...base('potala'), pic: 'as-geo-potala', name: 'the Potala in Lhasa', rim: rims('potala', [0, 0, 210], [0, -40, 200], [0, 110, 190], [110, 120, 150], [-110, 120, 150]), fade: 34, wob: 7, drain: true, noLake: true, alone: 260, wild: 0.05, water: 'still', kind: 0.5,
    rivers: [{ n: 'the Lhasa River', p: RIVER }], lakes: [{ n: 'the Lake of the Dragon King', level: 40.2, ring: LAKE, isles: [[-20, -38, 9]] }, { n: 'the Lhalu Marsh', level: 38.8, ring: MARSH }],
    land(u, v, h) { return mix(ground(u, v), h, smooth(150, 200, hypot(u, v))); }, top(u, v) { return max(ground(u, v), mount(u, v)); },
    look(u, v, o) {
      const g = ground(u, v), m = mount(u, v), n = noise(u / 9, v / 9, 1406), k = noise(u / 26, v / 26, 1407), y = hill(u, v); reset(o, k > 0.1 ? [0.60, 0.68, 0.36] : [0.55, 0.66, 0.33]); o.floor = B;
      if (m > g + 0.5) { o.rock = 0.55; o.tone = 0.15; o.snow = 87 + 6 * n; land(o, m < 56 + 8 * k ? [0.56, 0.52, 0.36] : k > 0 ? [0.58, 0.48, 0.42] : [0.52, 0.43, 0.40]); return; }
      if (y > 1.5) { o.rock = 1; o.tone = 0; land(o, n + 0.7 * k > (abs(u) < 88 && v < P[1] ? 0.95 : 0.36) ? [0.42, 0.52, 0.26] : k > 0 ? [0.50, 0.26, 0.20] : [0.42, 0.21, 0.17], 1); o.rock = 0.35; if (n + 0.7 * k <= (abs(u) < 88 && v < P[1] ? 0.95 : 0.36)) o.rock = 0.12; return; }
      for (const q of FIELDS) if (quad(u, v, q) < -0.8 + 1.2 * n) { paint(o, 'wheat'); return; }
      const w = lake(u, v); if (w < 14 && w > 0) land(o, [0.68, 0.66, 0.44]); if (town(u, v) < -0.5) { land(o, [0.70, 0.64, 0.52]); return; } if (inside(u, v, [22, 0, 44, 30])) land(o, [0.74, 0.67, 0.54]);
    },
    things: [
      ['pot_palace', P[0], P[1], 0, { h: TOP, sink: 0, size: S }], ['pot_stairs', P[0], P[1], 0, { h: TOP, sink: 0, size: S, room: 0 }], ['pot_temple', 28, -4, 0, { sink: 0.1, size: 0.82 }], ['pot_pavilion', -20, -38, 0, { h: 40.3, sink: 0, size: 0.8 }], ['pot_flaggate', 30, -82, 0, { sink: 0.1 }],
    ],
    build({ set, r }) {
      for (const s of [-1, 1]) { set('pot_turret', s * 107, P[1] - 8, 0, { sink: 0.6, size: 1.15 }); for (const L of [[[s * 82, P[1] - 4], [s * 101, P[1] - 7]], [[s * 112, P[1] - 10], [s * 131, P[1] - 18]]]) for (const [u, v, t] of along(L, 5)) set('pot_step', u, v, t, { sink: 0.6, room: 0 }); }
      const K = [['pot_house_a', 9, 8], ['pot_house_b', 14, 8.8], ['pot_house_c', 11, 8]];
      Q.fill(set, [...K, ['pot_row', 26, 9]], { r, sink: 0.1 }); row(set, [[-86, -2], [-40, 0], [-14, -1]], K, { r, sink: 0.1, gap: 2.2 }); row(set, [[46, 4], [92, 14]], K, { r, sink: 0.1, gap: 1.5 });
      row(set, [[62, -78], [116, -77]], [['pot_row', 26, 9]], { r, sink: 0.1, gap: 0.6 });
    },
    trees: [...willows.map(([u, v], i) => ['tree_willow', u + 1.5 * rnd(i, 7), v + 1.5 * rnd(i, 8), 0.72 + 0.16 * ((i * 0.618) % 1), i * 71]), ...spot(['tree_scrub', 'tree_oak'], [[-26, -44], [-13, -43], [-28, -34]], 0.5, 0.7), ...spot(['tree_willow', 'tree_poplar'], [[-104, -20], [-96, 2], [120, 30], [150, 34], [-150, 30], [48, 14]], 0.7, 0.9)],
    plant: [[1500, (u, v, h, rise, w) => { const y = hill(u, v); return rise < 1 && mount(u, v) < ground(u, v) && lake(u, v) > 16 && town(u, v) > 5 && (y > 2 && abs(u) > 66 && w < 0.4) && FIELDS.every(q => quad(u, v, q) > 2) ? ['tree_scrub', 0.6 + w] : null; }]],
    paths: [{ p: [[30, -82], [42, -62], [44, -36], [44, 0]], w: 4 }, { p: [[30, -82], [14, -104], [0, -140], [10, -190], [16, -250]], w: 5 }],
    fly: [{ name: 'Over the lake and round the palace hill', kind: 'round', way: [[60, -200, 44], [0, -130, 38], [-70, -76, 38], [-134, -16, 44], [-158, 50, 44], [-140, 116, 42], [-86, 162, 40], [0, 176, 40], [86, 162, 40], [142, 116, 40], [160, 50, 40], [140, -20, 42], [96, -90, 44]], room: 9 }],
  };
})();

// ---- The Tiger's Nest: a monastery that clings to a gigantic dark cliff, a waterfall beside it, a bow of a footbridge with flags, golden rice on the green spur, a valley with a white fortress and a covered bridge, snow far behind.
const TIGER = (() => {
  const L = 27, E = L + 38;   // the river's level in the gorge, the monastery's ledge
  const RIVER = [[-96, 214, 9, 32.6, 0.2], [-128, 160, 10, 31.6, 0.1], [-158, 104, 11, 30.8, 0.1], [-150, 58, 12, 30.2, 0.1], [-122, 24, 12, 29.7, 0], [-88, 2, 12, 29.3, 0], [-50, -12, 12, 28.9, 0.1], [-14, -26, 12, 28.5, 0.2], [2, -48, 11, 28, 0.4], [-12, -76, 10, 27.4, 0.5], [-6, -104, 11, 27, 0.3], [0, -150, 11, 25, 0.6], [-6, -200, 11, 16, 0.8], [-6, -250, 12, 9, 0.6], [1, -322, 12, 3.9, 0.1]], river = course(RIVER);
  const poly = P => ringAt(curve(P, 5, true)), CLIFF = poly([[30, 30], [26, -14], [27, -38], [40, -46], [50, -58], [62, -68], [86, -66], [116, -74], [150, -82], [196, -70], [220, 0], [200, 90], [150, 130], [90, 120], [46, 80]]), LEDGE = poly([[-1, -88], [-1, -72], [4, -54], [16, -44], [40, -42], [62, -54], [64, -72], [56, -82], [40, -83], [18, -83], [8, -90]]);
  const SPUR = poly([[-22, -86], [-28, -106], [-36, -134], [-40, -196], [-140, -200], [-150, -90], [-108, -66], [-66, -46], [-34, -40], [-22, -54], [-19, -72]]), SIDE = poly([[70, -62], [68, -90], [62, -116], [58, -146], [62, -200], [210, -200], [210, -60], [110, -58]]);
  const wall = (e, z, g, u, v, s) => min(z, (-e + 3.6 * noise(u / 8, v / 8, s) + 2.6 * noise(u / 19, v / 19, s + 1)) * g);
  const mount = range(1501, L, n => {
    n.peak([-116, 150, 126], [[-196, 130, 34], [-170, 90, L], [-116, 76, L], [-60, 100, L], [-34, 160, L], [-70, 214, L], [-160, 210, L]], { fold: 0.08, horn: 0.16, strip: 17 }); n.peak([-196, 60, 112], [[-250, 20, L], [-214, -10, 40], [-176, 6, 40], [-158, 60, L], [-180, 120, L], [-250, 110, L]], { fold: 0.08, horn: 0.16, strip: 15 });
    n.peak([-22, 226, 112], [[-84, 200, L], [-40, 160, L], [10, 170, L], [44, 220, L], [10, 270, L], [-60, 270, L]], { fold: 0.08, horn: 0.16, strip: 15 }); n.peak([34, 206, 118], [[-14, 190, L], [16, 150, L], [60, 146, 40], [96, 200, L], [60, 260, L], [0, 250, L]], { fold: 0.08, horn: 0.14, strip: 15 }); n.peak([92, 200, 124], [[44, 190, 40], [80, 140, 40], [130, 150, 40], [150, 210, L], [100, 260, L]], { fold: 0.08, horn: 0.14, strip: 15 });
  }, 12);
  const wood = hills([[-196, -40, 90, 58], [-150, -66, 60, 30], [-222, -110, 80, 60]], 1502), dale = hills([[-6, 62, 96, 15], [30, 20, 60, 12], [-60, 130, 60, 10]], 1503);
  let hz = 0; const HZ = () => hz ||= round(parts(-44, -101).spur);
  const parts = (u, v) => {
    const r = river(u, v), f = fbm(u / 26, v / 26, 1504, 3); let g = L + 3.6 + 1.2 * f + dale(u, v) + 0.02 * max(0, v); g = max(g, L + 3 + wood(u, v) * smooth(-20, -60, u)); g = bank(g, r.d - r.w, r.y, { slope: 0.42, flat: 2, up: 0.8 });
    const sp = SPUR(u, v), si = SIDE(u, v), le = LEDGE(u, v), cl = CLIFF(u, v), back = smooth(-70, -46, v);
    const zs = L + 21 - 0.15 * max(0, -34 - u) - 0.10 * max(0, -92 - v) + 1.2 * f, spur = L + min(zs - L, (-sp + 2.4 * noise(u / 7, v / 7, 1505)) * mix(3.2, 0.9, max(back, smooth(-60, -90, u)))), side = L + wall(si, 23 + 1.5 * f + 0.10 * max(0, u - 70), 3.4, u, v, 1506);
    const step = 1 - smooth(8, 3, u) * smooth(-76, -80, v), ledge = L + wall(le, 21 + (E - L - 21) * step, 4.6, u, v, 1508), cliff = L + wall(cl, 142 + 9 * f, 5.2, u, v, 1510);
    return { g, spur, side, ledge, cliff };
  };
  const DZONG = [-108, 76], HOUSE = [-44, -101];
  const top = (u, v) => { const q = parts(u, v); for (const f of FIELDS) { const e = quad(u, v, f); if (e < 4) { const k = smooth(4, 0, e); if (f[1] > 0) q.g = mix(q.g, tread(q.g), k * smooth(L + 5, L + 7, q.g)); else if (SPUR(u, v) < -5) q.spur = mix(q.spur, tread(q.spur), k); } } let h = max(q.g, q.spur, q.side, q.ledge, q.cliff, mount(u, v)); { const d = dist(u, v, ...HOUSE); if (d < 11) h = mix(HZ(), h, smooth(6, 11, d)); } const d = quad(u, v, [DZONG[0], DZONG[1], 72, 46]); if (d < 14) h = mix(L + 8, h, smooth(0, 14, d)); const m = quad(u, v, [16, -60, 42, 13]); if (m < 4 && q.cliff < E + 6) h = mix(E, h, smooth(-1, 4, m)); return h; };
  const FIELDS = [[-44, 40, 90, 46, -8], [-6, 78, 64, 40, 0], [14, 22, 44, 44, 0], [-84, 40, 36, 20, 0], [-54, -126, 52, 34, 10], [-76, -104, 40, 34, 0], [-46, -72, 36, 24, 20], [-92, -134, 40, 40, 0]];
  return {
    ...base('tigersnest'), pic: 'as-geo-tigersnest', name: "the Tiger's Nest", rim: rims('tigersnest', [0, 0, 205], [0, -60, 180], [-120, 60, 140], [0, 150, 130], [90, 60, 150]), fade: 32, wob: 6, drain: true, noLake: true, alone: 240, wild: 0.05, water: 'milky', kind: 0.7,
    rivers: [{ n: 'the Paro River', p: RIVER }], lakes: [{ n: 'the pool under the falls', level: 27, ring: [[-4, -98], [14, -93], [34, -88], [50, -87], [60, -90], [58, -100], [44, -106], [20, -109], [0, -110]] }],
    falls: [{ p: [[53, -68], [54, -74], [55, -80], [55, -88]], w: 3.4, mist: 0.8 }], top,
    look(u, v, o) {
      const q = parts(u, v), m = mount(u, v), h = max(q.g, q.spur, q.side, q.ledge, q.cliff, m), n = noise(u / 9, v / 9, 1512), k = noise(u / 24, v / 24, 1513); reset(o, k > 0 ? [0.47, 0.64, 0.27] : [0.41, 0.59, 0.24]); o.floor = L;
      if (q.cliff >= h - 0.1 || q.ledge >= h - 0.1 && q.ledge < E - 2) { o.rock = 1; o.tone = 1; paint(o, 'slate'); land(o, [0.26, 0.36, 0.20]); return; }
      if (m >= h - 0.1) { giant(o, u, v, 82, { floor: L, tone: 0.7, wild: 18 }); if (m < 74 + 12 * k) { o.style = 0; o.s = 0; o.rock = 0.2; land(o, m < 48 ? [0.42, 0.58, 0.28] : [0.46, 0.55, 0.36]); } return; }
      for (const f of FIELDS) if (quad(u, v, f) < -2 + 4 * n && river(u, v).d > river.w + 5) { if (f[1] < -50 && SPUR(u, v) > -5) continue; paint(o, 'steps'); return; }
      if (q.spur >= h - 0.1 || q.side >= h - 0.1) { o.rock = 0.9; o.tone = 0.9; if (q.spur >= h - 0.1 && SPUR(u, v) > -7 || q.side >= h - 0.1 && SIDE(u, v) > -8) paint(o, 'slate'); else o.rock = 0; land(o, [0.40, 0.57, 0.24]); return; }
      if (wood(u, v) > 5) { o.wood = 1; land(o, [0.22, 0.38, 0.26]); return; } if (u > -8 && u < 70 && v < -60 && v > -150 && h < L + 14) { const c = min(LEDGE(u, v), CLIFF(u, v), SIDE(u, v)); if (c < 9 + 3 * n) paint(o, 'slate'); else if (h < L + 4.6 + n) paint(o, 'gravel', 0.8); land(o, [0.38, 0.42, 0.34]); }
    },
    things: [
      ['tig_monastery', 18, -61, 0, { h: E, sink: 0 }], ['tig_footbridge', -11.5, -82, 0, { h: L + 20.6, sink: 0, size: [0.55, 1, 1], room: 0 }], ['tig_dzong', DZONG[0], DZONG[1], 14, { size: 1.3, sink: 0.2 }], ['tig_bridge', -122, 23, 50, { h: 'water', sink: 0, room: 0, size: 1.05 }],
      ['tig_farm', HOUSE[0], HOUSE[1], 24, { sink: 0.3 }], ['tig_farm_b', 82, -118, -24, { sink: 0.3, size: 1.1 }], ['tig_farm', 98, -92, -10, { sink: 0.3, size: 0.9 }], ['tig_shrine', 79, -90, 0, { sink: 0.3 }],
      ['tig_banners', -34, -76, 0, { sink: 0.4, size: [0.5, 1.4, 1] }], ['tig_banners', -72, -88, 30, { sink: 0.4, size: [0.5, 1.3, 1] }], ['tig_banners', -88, -118, 0, { sink: 0.4, size: [0.5, 1.4, 1] }],
      ['tig_flagline', -1, -72, 200, { h: E + 5.5, sink: 0, room: 0, size: [0.72, 1, 0.92] }], ['tig_farm_b', -60, 104, 20, { sink: 0.3 }], ['tig_farm_b', -42, 4, 0, { sink: 0.3, size: 0.9 }],
    ],
    trees: [...spot(['tree_rhodo_red', 'tree_rhodo_white'], [[-34, -104], [-62, -106], [-30, -88], [-64, -62], [-52, -130], [-54, -56], [-76, -110], [104, -110], [-70, -70], [-40, -86], [76, -130], [-58, -92], [-84, -96], [92, -132]], 1.1, 1.6), ...spot(['tree_oak'], [[-26, -96], [-38, -52], [-82, -76], [-46, -138], [110, -96], [96, -124], [84, -78], [74, -106], [-98, -96], [-30, -120]], 0.6, 0.9), ...spot(['tree_rhodo_red', 'tree_oak'], [[-30, 30], [-22, 34], [-8, 50], [-60, 66], [10, 60], [-150, 100], [-140, 110], [-76, 26]], 0.8, 1.1)],
    plant: [[5200, (u, v, h, rise, w) => {
      const q = parts(u, v), r = river(u, v), k = noise(u / 20, v / 20, 1514); if (r.d < r.w + 5 || rise > 1.1 || quad(u, v, [DZONG[0], DZONG[1], 80, 54]) < 0) return null;
      if (wood(u, v) > 4 && q.g >= h - 1.5) return sow(w, 1, [[0.6, 'tree_spruce_a'], [0.4, 'tree_fir']], 1.05); if (q.cliff > q.g + 1 || q.ledge > q.g + 1) return h > 150 && w < 0.2 ? ['tree_spruce_b', 0.8] : null;
      if (FIELDS.some(f => quad(u, v, f) < 3)) return null; if (mount(u, v) > q.g + 1) return h < 62 + 12 * k ? sow(w, 0.24, [[0.7, 'tree_spruce_a'], [0.3, 'tree_oak']], 0.8) : null; return SPUR(u, v) < 3 && u > -64 ? null : k > 0.2 ? sow(w, 0.2, [[0.6, 'tree_oak'], [0.4, 'tree_scrub']], 0.7) : null;
    }]],
    paths: [{ p: [[-24, -83], [-32, -91], [-36, -106], [-46, -114], [-62, -134], [-66, -170]], w: 3, kind: 'foot', lay: true }, { p: [[-100, 48], [-84, 44], [-40, 20], [-20, 60], [-40, 120]], w: 4, kind: 'dirt', lay: true }],
    fly: [{ name: 'Along the cliff and past the monastery', kind: 'over', way: [[-4, -190, 40], [-34, -130, 40], [-46, -80, 38], [-36, -20, 50], [-10, 40, 40], [0, 110, 40]], room: 9 }],
  };
})();

// ---- The road through the Karakoram: a hanging bridge over a deep gorge, painted lorries on ledges in the rock, half tunnels, a green oasis with golden poplars and pink apricots, an old fort, a turquoise lake, stone needles between two glaciers.
const KARAKORAM = (() => {
  const L = 34, H = 64, LAKE_ = 68;
  const RIVER = [[52, -8, 8, 36, 0.6], [30, -16, 10, 35.7, 0.7], [10, -26, 12, 35.4, 0.7], [5, -44, 14, 35.1, 0.5], [9, -66, 15, 34.8, 0.5], [6, -90, 16, 34.5, 0.5], [0, -112, 16, 34.2, 0.5], [5, -148, 15, 33.8, 0.4], [0, -190, 13, 33.4, 0.4], [-6, -236, 9, 33, 0.2]], river = course(RIVER);
  const LAKE = [[4, 88], [22, 72], [52, 62], [88, 62], [122, 84], [142, 112], [138, 138], [104, 146], [64, 140], [24, 118]], lake = ringAt(curve(LAKE, 5, true));
  const mount = range(1601, L, n => {
    n.ridge([[-196, -196, 150], [-176, -150, 176], [-164, -100, 196], [-150, -52, 184], [-148, -8, 192], [-142, 30, 160], [-132, 62, 122], [-118, 88, 92]], { face: 1.45, gap: [16, 28], tip: 4, flare: 0.3, slabs: 0.8 }); n.ridge([[198, -196, 150], [182, -150, 172], [168, -100, 192], [156, -52, 186], [160, -8, 194], [160, 30, 160], [156, 60, 122], [150, 84, 92]], { face: 1.45, gap: [16, 28], tip: 4, flare: 0.3, slabs: 0.8 });
    n.ridge([[-150, -52, 160], [-116, -66, 130], [-86, -76, 104], [-62, -84, 84]], { face: 1.5, gap: [13, 20], tip: 3, flare: 0.3 }); n.ridge([[156, -52, 160], [120, -62, 128], [92, -70, 104], [70, -76, 84]], { face: 1.5, gap: [13, 20], tip: 3, flare: 0.3 }); n.ridge([[-148, -8, 170], [-122, -10, 128], [-100, -12, 98], [-82, -14, 74]], { face: 1.1, gap: [13, 20], tip: 3, flare: 0.3 }); n.ridge([[160, -8, 170], [134, -4, 128], [112, 0, 98], [98, 4, 74]], { face: 1.1, gap: [13, 20], tip: 3, flare: 0.3 }); n.ridge([[-164, -100, 176], [-134, -120, 140], [-106, -132, 112], [-84, -140, 88]], { face: 1.5, gap: [13, 20], tip: 3, flare: 0.3 }); n.ridge([[168, -100, 172], [140, -118, 140], [112, -130, 112], [90, -138, 88]], { face: 1.5, gap: [13, 20], tip: 3, flare: 0.3 });
    const high = { face: 1.2, gap: [13, 22], tip: 5, flare: 0.36, slabs: 1.1, sway: [-0.4, 0.4] };
    n.ridge([[-206, 96, 128], [-196, 122, 140], [-184, 150, 168], [-168, 160, 160], [-141, 172, 186], [-128, 176, 158], [-117, 178, 150], [-97, 182, 156], [-77, 184, 147], [-62, 188, 131], [-42, 191, 112], [-20, 194, 92]], high); n.ridge([[-141, 172, 180], [-128, 146, 138], [-116, 122, 104], [-106, 104, 80]], high);
    n.ridge([[46, 194, 104], [62, 192, 114], [76, 190, 126], [100, 188, 136], [123, 186, 152], [138, 183, 138], [152, 180, 138], [170, 172, 150], [187, 165, 168], [203, 150, 158], [214, 135, 174], [214, 106, 140], [206, 88, 110]], high); n.ridge([[187, 165, 162], [172, 140, 122], [158, 118, 92], [148, 102, 74]], high);
    n.ridge([[-62, 160, 84], [-44, 168, 100], [-24, 172, 108], [-4, 176, 116], [16, 176, 110], [36, 174, 104], [56, 168, 94], [74, 162, 80]], { face: 1.5, gap: [9, 15], tip: 6, flare: 0.4, slabs: 1.2 });
  }, 11);
  const LEFT = ringAt([[-26, -98], [-24, -72], [-30, -40], [-46, -20], [-60, -10], [-240, 0], [-240, -240], [-26, -240], [-22, -150], [-30, -122]]), RIGHT = ringAt([[33, -98], [31, -72], [30, -50], [44, -34], [62, -26], [240, -20], [240, -240], [26, -240], [28, -150], [34, -122]]), BACK = ringAt([[-240, -16], [-60, -14], [-40, -20], [-14, -12], [20, 2], [50, 8], [62, -18], [240, -20], [240, 260], [-240, 260]]);
  const ROADL = tidy([[-128, -206, H + 2], [-96, -164, H + 1], [-68, -130, H], [-50, -108, H], [-38, -94, H], [-33, -84, H]]), ROADR = tidy([[42, -84, H], [47, -94, H], [60, -108, H], [78, -132, H], [104, -166, H + 1], [136, -206, H + 2]]), sl = shelfAt(ROADL), sr = shelfAt(ROADR);
  const crag = (u, v) => 15 * smooth(26, 13, hypot((u + 30) / 1.15, v - 46));
  const rock = (u, v) => { const m = mount(u, v), x = 1.6 * max(0, v - 76) + abs(u - 5) - (v < -70 ? 38 + 0.72 * max(0, -84 - v) : 38 + 44 * smooth(-60, 10, v) + 6 * smooth(20, 70, v)) + 4 * noise(u / 15, v / 15, 1608); if (x < 0) return -99; const rib = 1 - 2 * abs(noise((v + 0.25 * abs(u)) / 13, x / 90, 1609)) + 0.5 * (1 - 2 * abs(noise((v - 0.15 * abs(u)) / 6.5, x / 50, 1610))); return min(m + 7 * (rib - 0.4) * smooth(2, 26, x) * smooth(100, 70, v), H - 2 + (2.6 + 0.5 * rib) * x); };
  const ground = (u, v) => {
    const r = river(u, v), d = r.d - r.w, e = min(LEFT(u, v), RIGHT(u, v), BACK(u, v)), f = fbm(u / 24, v / 24, 1602, 3); const z = v > -24 ? H + 0.4 + 1.3 * f + 4 * smooth(20, 70, v) + crag(u, v) : H + 0.8 * f;
    let h = min(z, r.y + 1.5 + max(0, -e + 5 + 2.8 * noise(u / 7, v / 7, 1603) + 2 * noise(u / 17, v / 17, 1604)) * 3.1 + 0.62 * max(0, d - 1.5)); h = bank(h, d, r.y, { slope: 3.4, flat: 1, up: 0.8 }); return bank(h, lake(u, v), LAKE_, { slope: 0.25, flat: 4, up: 0.7 });
  };
  const GAL = [[-46, -98, 48], [57, -100, -47]];   // the two half tunnels: the wall comes down over their roofs
  const top = (u, v) => { let h = max(ground(u, v), rock(u, v)); h = sl(u, v, h, 7, 5); h = sr(u, v, h, 7, 5); for (const [a, b, t] of GAL) { const c = cos(t * D), s = sin(t * D), x = abs((u - a) * c + (v - b) * s), y = -(u - a) * s + (v - b) * c; if (x < 26 && y > 4.6 && y < 40) h = max(h, H + 10.5 + 1.15 * (y - 4.6) - 2.2 * max(0, x - 8) + 1.6 * noise(u / 6, v / 6, 1612)); } return h; };
  const GLAC = [[[-98, 154, 13, 122], [-74, 132, 13, 98], [-46, 114, 12, 81], [-18, 104, 9, 71]], [[142, 164, 13, 122], [124, 152, 13, 101], [104, 144, 12, 83], [78, 140, 10, 71]]].map(P => { const C = curve(P, 7), f = near(C); return (u, v) => { f(u, v); const a = C[f.i], b = C[f.i + 1], w = a[2] + (b[2] - a[2]) * f.k, d = hypot(u - a[0] - (b[0] - a[0]) * f.k, v - a[1] - (b[1] - a[1]) * f.k) + 2 * noise(u / 10, v / 10, 1605); return d > w ? -99 : a[3] + (b[3] - a[3]) * f.k + 3 * (1 - (d / w) ** 2); }; });
  const ice = (u, v) => max(GLAC[0](u, v), GLAC[1](u, v)), bridgeAt = [4.5, -84];
  return {
    ...base('karakoram'), kind: 0.1, pic: 'as-road-karakoram', name: 'the road through the Karakoram', rim: rims('karakoram', [0, 0, 220], [0, -40, 215], [0, 100, 190]), fade: 36, wob: 7, drain: true, noLake: true, alone: 260, wild: 0, water: 'teal',
    rivers: [{ n: 'the Hunza River', p: RIVER }], lakes: [{ n: 'Lake Attabad', level: LAKE_, ring: LAKE }], top(u, v) { return max(top(u, v), ice(u, v)); },
    look(u, v, o) {
      const g = ground(u, v), m = rock(u, v), n = noise(u / 9, v / 9, 1606), k = noise(u / 24, v / 24, 1607); reset(o, k > 0 ? [0.50, 0.64, 0.28] : [0.45, 0.60, 0.25]); o.floor = H;
      if (ice(u, v) > max(g, m) - 0.5) { o.rock = 1; o.tone = 1; land(o, [0.88, 0.94, 0.97]); paint(o, 'icefall'); return; }
      const road = min(sl(u, v, 0) * 0 + sl.d, sr(u, v, 0) * 0 + sr.d); if (road < 9) { o.rock = 0.3; o.tone = 0; land(o, [0.62, 0.54, 0.40]); return; }
      if (m > g + 0.5) { const pins = v > 130 && u > -70 && u < 82 && abs(v - 170) < 40; if (v > 86 + 16 * k && !pins) { o.rock = 1; o.tone = 1; land(o, [0.62, 0.56, 0.48]); paint(o, 'himal', clamp(0.24 + 0.56 * smooth(88, 128, m + 12 * noise(u / 16, v / 16, 1611)), 0.2, 0.9)); } else { o.rock = 1; o.tone = pins ? 1 : 0; paint(o, pins ? 'greywall' : 'walls'); land(o, n > 0.5 ? [0.42, 0.48, 0.24] : [0.62, 0.50, 0.36]); } return; }
      const w = river(u, v); if (g < H - 3) { o.rock = 1; o.tone = 0; paint(o, 'walls'); land(o, [0.56, 0.45, 0.33]); return; }
      o.rock = 0.8; o.tone = 0; if (v < -20) { land(o, k > 0.3 ? [0.52, 0.57, 0.30] : [0.64, 0.54, 0.36]); if (k <= 0.3) o.rock = 0.2; return; } if (crag(u, v) > 2) { paint(o, 'walls'); return; }
      if (lake(u, v) < 6) land(o, [0.72, 0.66, 0.50]); else if (abs(u) < 90 && v < 70) { o.farm = 0.6; land(o, floor((u * 0.94 + v * 0.34 + 200) / 13) % 3 === 0 && floor((v * 0.94 - u * 0.34 + 200) / 9) % 2 ? [0.80, 0.70, 0.34] : [0.50, 0.63, 0.28]); }
    },
    things: [
      ['kar_bridge', bridgeAt[0], bridgeAt[1], 0, { h: H, sink: 0, size: [0.8, 0.9, 0.95], room: 0 }], ['kar_fort', -30, 46, 0, { sink: 0.6, h: H + 19, size: [1.3, 0.8, 1.15] }], ['kar_needles_a', -4, 174, 0, { h: 108, sink: 0, room: 0 }], ['kar_needles_b', -44, 160, 20, { h: 98, sink: 0, room: 0 }], ['kar_needles_b', 44, 162, -14, { h: 96, sink: 0, room: 0, size: 0.94 }], ['kar_needles_b', 14, 150, 24, { h: 86, sink: 0, room: 0, size: 0.8 }], ['kar_needles_b', -22, 148, -20, { h: 86, sink: 0, room: 0, size: 0.8 }],
      ['kar_lorry_a', -55, -113, 50, { h: H + 0.4, sink: 0, room: 0 }], ['kar_lorry_b', -80, -146, 46, { h: H + 0.6, sink: 0, room: 0 }], ['kar_lorry_a', 66, -116, 124, { h: H + 0.4, sink: 0, room: 0 }], ['kar_gallery', -46, -98, 48, { h: H, sink: 0, room: 0, size: [0.8, 0.9, 1] }], ['kar_gallery', 57, -100, -47, { h: H, sink: 0, room: 0, size: [0.72, 0.9, 0.95] }],
    ],
    build({ set, r }) {
      for (const [P, o] of [[ROADL, 5.2], [ROADR, 5.2]]) for (const [u, v, t] of along(beside(P.map(q => [q[0], q[1]]), P === ROADL ? o : -o), 13)) set('kar_stones', u, v, t, { sink: 0.1, room: 0 });
      const A = 'kar_house_a', C = 'kar_house_b'; for (const [k, u, v, t] of [[C, -46, 10, 10], [A, -34, 14, -5], [A, -60, 26, 20], [A, -52, 34, 0], [C, -4, 40, -10], [A, 8, 44, 10], [A, 14, 36, -14], [A, -2, 52, 4], [C, 58, 12, 10], [A, 76, 22, -10], [A, -70, 44, 10], [A, 20, 54, 0]]) set(k, u, v, t, { sink: 0.2 });
    },
    trees: [...spot(['tree_poplar_gold'], [[-62, 14], [-58, 40], [-64, 54], [-50, 58], [-44, 62], [-14, 30], [-10, 26], [-6, 62], [0, 64], [8, 62], [14, 64], [22, 60], [28, 58], [36, 54], [44, 50], [52, 50], [-20, 66], [-28, 70], [-36, 72], [18, 10], [66, 44], [80, 46], [92, 50], [100, 54], [-76, 34]], 0.8, 1.15), ...spot(['tree_sakura'], [[-52, 18], [-22, 20], [0, 14], [20, 26], [28, 34], [36, 30], [42, 38], [10, 24], [58, 34], [-40, 28], [30, 14]], 0.55, 0.85), ...spot(['tree_scrub', 'tree_bush_rock'], [[-36, -106], [-32, -118], [44, -106], [50, -120], [-54, -134], [66, -136], [40, -72], [-28, -66]], 0.8, 1.2)],
    plant: [[2600, (u, v, h, rise, w) => { if (rise > 0.9 || h > 150 || lake(u, v) < 3 || ice(u, v) > 0 || h < H - 4) return null; const m = rock(u, v) > ground(u, v) + 0.5; if (sl(u, v, 0) * 0 + sl.d < 9 || sr(u, v, 0) * 0 + sr.d < 9) return null; if (m) return sow(w, 0.05, [[0.6, 'tree_scrub'], [0.4, 'tree_boulders']], 0.8); const l = lake(u, v); return l > 3 && l < 13 && v > 50 ? sow(w, 0.5, [[1, 'tree_poplar_gold']], 0.7) : null; }]],
    paths: [{ p: ROADL.map(q => [q[0], q[1]]), w: 7, kind: 'road', lay: true }, { p: ROADR.map(q => [q[0], q[1]]), w: 7, kind: 'road', lay: true }],
    fly: [{ name: 'Through the gorge under the bridge', kind: 'under', way: [[4, -196, 30], [-1, -130, 16], [5, -88, 15], [10, -62, 24], [12, -26, 38], [30, 28, 24], [70, 98, 16], [92, 132, 24]], room: 9 }],
  };
})();

// ---- Mongolia: white yurts on velvet hills, a river in loops, the monastery behind its white wall with a hundred little stupas, a rock with a window, a cairn with blue scarves.
const MONGOLIA = (() => {
  const B = 9, SQ = [-26, 33, 36];   // the monastery's middle and turn
  const RIVER = [[262, 58, 7, 6.8, 0.1], [226, 52, 9, 6.4, 0], [189, 46, 10, 6.1, 0], [156, 24, 10, 5.9, 0], [128, 24, 11, 5.8, 0], [112, 48, 11, 5.6, 0], [134, 72, 11, 5.5, 0], [172, 82, 11, 5.4, 0], [190, 106, 11, 5.3, 0], [166, 134, 11, 5.2, 0], [122, 118, 11, 5.1, 0], [84, 98, 11, 5, 0], [46, 116, 11, 4.9, 0], [58, 150, 11, 4.8, 0], [84, 176, 10, 4.7, 0], [58, 202, 10, 4.6, 0], [14, 206, 10, 4.5, 0], [-34, 234, 10, 4.4, 0], [-50, 286, 10, 4.2, 0], [-66, 360, 10, 3.9, 0], [-78, 430, 10, 3.6, 0], [-85, 500, 10, 3.4, 0]], river = course(RIVER);
  const WZ = 17;   // the level of the ground round the window in the rock
  const swell = hills([[-214, 176, 96, 50], [-150, 214, 70, 30], [-70, 262, 80, 48], [36, 266, 84, 60], [132, 230, 78, 62], [196, 190, 60, 44], [226, 120, 66, 22], [232, -10, 70, 14], [-236, 40, 90, 24], [186, -110, 90, 12]], 1701), knoll = hills([[-80, -100, 62, 13, 1.1], [-140, -140, 90, 15], [-20, -178, 80, 6]], 1702);
  const ground = (u, v) => { const r = river(u, v), q = quad(u, v, [SQ[0], SQ[1], 86, 86, SQ[2]]), f = 1.3 * fbm(u / 46, v / 46, 1703, 2); let h = B + f + swell(u, v) + knoll(u, v) + 0.012 * max(0, u - 40) * 0; h = mix(B + 0.4, h, smooth(1, 22, q)); h = mix(WZ, h, smooth(30, 54, dist(u, v, -164, 100))); return bank(h, r.d - r.w, r.y, { slope: 0.22 + 0.7 * smooth(130, 200, v), flat: 3, up: 0.6 }); };
  const woods = (u, v) => smooth(0.05, 0.35, noise(u / 34, v / 34, 1704) + 0.9 * smooth(26, 8, dist(u, v, 118, 214)) + 1.1 * smooth(64, 30, hypot((u + 232) / 1.2, v - 150)) + 0.9 * smooth(34, 16, hypot((u - 220) / 1.4, v - 126)) + 1.2 * smooth(50, 24, dist(u, v, -182, 10)) - 0.60 - 2 * smooth(100, 76, dist(u, v, 50, -48)) - 2 * smooth(70, 50, dist(u, v, SQ[0], SQ[1])));
  const GERS = [[41, -21], [55, -5], [64, -17], [80, -10], [71, -33], [88, -34], [100, -45], [37, -60], [26, -71], [49, -69], [55, -84], [41, -90], [8, -36], [-6, -52], [9, -58], [-8, -70]], PENS = [[-26, -46], [77, -55]], WINDOW = [-164, 100];
  const side = k => { const a = (SQ[2] + 90 * k) * D, n = [sin(a), -cos(a)], t = [cos(a), sin(a)]; return { n, t, turn: SQ[2] + 90 * k, at: (x, y) => [SQ[0] + n[0] * y + t[0] * x, SQ[1] + n[1] * y + t[1] * x] }; };
  return {
    ...base('mongolia'), pic: 'as-town-mongolia', name: 'the grassland of Mongolia', rim: rims('mongolia', [0, 0, 215], [0, -40, 200], [0, 110, 190], [-120, 90, 150], [130, 90, 140]), fade: 45, wob: 8, drain: true, noLake: true, alone: 260, wild: 0.05, water: 'calm', kind: 0.1,
    rivers: [{ n: 'the Orkhon River', p: RIVER }], land(u, v, h) { return mix(ground(u, v), h, smooth(150, 205, hypot(u, v - 40))); }, top: (u, v) => ground(u, v),
    look(u, v, o) {
      const n = noise(u / 9, v / 9, 1705), k = noise(u / 30, v / 30, 1706), q = quad(u, v, [SQ[0], SQ[1], 82, 82, SQ[2]]); reset(o, k > 0.1 ? [0.53, 0.70, 0.30] : [0.47, 0.65, 0.27], 'steppe'); o.floor = B;
      if (q < 0) { land(o, n + k > 0.1 ? [0.58, 0.66, 0.34] : [0.76, 0.69, 0.52]); return; } if (woods(u, v) > 0.5) { o.wood = 0.8; land(o, [0.30, 0.46, 0.24]); return; }
      for (const [a, b] of PENS) if (dist(u, v, a, b) < 7) { land(o, [0.72, 0.66, 0.44]); return; } if (dist(u, v, -68, -97) < 11 + 4 * n) land(o, [0.66, 0.66, 0.40]); if (dist(u, v, WINDOW[0], WINDOW[1] - 14) < 34 + 8 * n && n > 0.1) land(o, [0.70, 0.67, 0.50]);
      if (dist(u, v, 50, -48) < 60 && n > 0.62) land(o, [0.70, 0.67, 0.46]);
    },
    things: [
      ['mgl_hall_a', SQ[0] - 8, SQ[1] + 8, SQ[2], { sink: 0.1 }], ['mgl_hall_b', -6, 34, SQ[2], { sink: 0.1 }], ['mgl_hall_b', -44, 12, SQ[2] - 90, { sink: 0.1 }], ['mgl_hall_c', -18, 14, SQ[2], { sink: 0.1 }], ['mgl_hall_c', -2, 50, SQ[2] - 90, { sink: 0.1 }], ['mgl_hall_b', -16, 62, SQ[2], { sink: 0.1, size: 0.9 }], ['mgl_hall_c', -62, 30, SQ[2] - 90, { sink: 0.1 }], ['mgl_stupa', -30, -2, 0, { sink: 0.1, size: 0.6 }], ['mgl_stupa', 16, 26, 0, { sink: 0.1, size: 0.6 }],
      ['mgl_window', WINDOW[0], WINDOW[1], 0, { size: [1.2, 1.2, 1.5], h: WZ - 0.4, sink: 0 }], ['mgl_boulders', -202, 92, 20, { sink: 0.8, size: 2.1, room: 0 }], ['mgl_boulders', -126, 94, 200, { sink: 0.8, size: 2.3, room: 0 }], ['mgl_boulders', -194, 76, 80, { sink: 0.6, size: 1.3, room: 0 }], ['mgl_boulders', -136, 78, 120, { sink: 0.6, size: 1.4, room: 0 }], ['mgl_boulders', -106, 84, 0, { sink: 0.6, size: 1.1 }], ['mgl_boulders', -54, -86, 30, { sink: 0.5, size: 0.7 }], ['mgl_boulders', -30, -98, 120, { sink: 0.5, size: 0.6 }], ['mgl_boulders', -66, -58, 60, { sink: 0.5, size: 0.5 }],
      ['mgl_ovoo', -68, -97, 0, { sink: 0.2, size: 2 }], ['mgl_lorry', 60, -45, 200, { sink: 0.05 }], ['mgl_cart', 28, -36, 120, { sink: 0.05 }], ['mgl_cart', 12, -78, 60, { sink: 0.05 }], ['mgl_cart', 34, -4, 150, { sink: 0.05 }], ['mgl_fuel', 26, -88, 30, { sink: 0.05 }], ['mgl_fuel', 0, -46, 80, { sink: 0.05 }], ['mgl_fuel', 90, -26, 10, { sink: 0.05 }], ['mgl_rack', 66, 2, -10, { sink: 0.1, size: 0.6 }], ['mgl_rack', 64, -76, 20, { sink: 0.1, size: 0.6 }], ['mgl_rack', 70, -84, 50, { sink: 0.1, size: 0.6 }],
      ...PENS.flatMap(([a, b]) => Array.from({ length: 10 }, (_, i) => ['fence', a + 8 * cos(i * 0.628), b + 8 * sin(i * 0.628), i * 36 + 90, { sink: 0.1, room: 0 }])),
    ],
    build({ set }) {
      for (let k = 0; k < 4; k++) { const f = side(k); for (const x of [-30.5, -14.5, 14.5, 30.5]) set('mgl_wall', ...f.at(x, 40), f.turn, { h: B + 0.4, sink: 0.1, room: 0 }); set('mgl_gate', ...f.at(0, 40), f.turn, { h: B + 0.4, sink: 0.1, room: 0 }); set('mgl_corner', ...f.at(40.5, 40.5), f.turn, { h: B + 0.4, sink: 0.1, room: 0 }); }
      GERS.forEach(([u, v], i) => set(i % 4 === 1 ? 'mgl_ger_b' : 'mgl_ger', u, v, 20 + ((i * 53) % 60) - 20, { size: i % 4 === 1 ? 1 : 1.18, sink: 0.05, room: 1 }));
    },
    trees: [...spot(['tree_spruce_a', 'tree_fir'], [[-122, -84], [-128, -92], [-134, -80], [-112, -78], [-92, -130], [-84, -134], [-76, -128], [-70, -138], [-100, -122], [-62, -142], [-116, -100], [-140, -96], [-82, -126], [-88, -138], [-78, -142], [-96, -136], [-150, 20], [-144, 28], [-104, 44]], 0.8, 1.15), ...spot(['tree_rock_flat', 'tree_boulders'], [[-64, -92], [-50, -72], [-78, -52], [-38, -112], [-22, -122], [-60, -108], [-96, -48], [-100, 66], [-120, 76], [-90, 90]], 0.8, 1.2), ['tree_scrub', -40, -124, 1.5, 0]],
    plant: [[5200, (u, v, h, rise, w) => { const r = river(u, v); if (r.d < r.w + 7 || quad(u, v, [SQ[0], SQ[1], 94, 94, SQ[2]]) < 0 || dist(u, v, WINDOW[0], WINDOW[1]) < 48) return null; const q = woods(u, v); if (q > 0.5) return sow(w, 0.8, [[0.12, 'tree_larch'], [0.5, 'tree_fir'], [0.38, 'tree_spruce_a']], 0.8); return w > 0.985 ? ['tree_scrub', 1] : null; }]],
    paths: [{ p: tidy([[8, -4], [20, -18], [26, -36], [18, -64], [12, -110], [24, -170], [30, -250]]), w: 2.2, kind: 'dirt' }, { p: tidy([[8, -4], [22, -2], [44, 12], [78, 12], [112, -4], [156, -18], [240, -44]]), w: 2.2, kind: 'dirt' }, { p: tidy([[-56, -10], [-76, 0], [-100, 22], [-128, 58]]), w: 1.6, kind: 'foot', lay: true }, { p: tidy([[-54, -12], [-60, -36], [-54, -60], [-62, -86]]), w: 1.6, kind: 'foot', lay: true }],
    fly: [{ name: 'Through the window in the rock', kind: 'through', way: [[-96, -90, 22], [-140, -20, 17], [-161, 44, 14], [-164, 100, 14], [-160, 128, 13], [-146, 160, 13], [-120, 196, 22]], room: 9 }, { name: 'Low over the yurts and the river', kind: 'over', way: [[36, -170, 18], [44, -100, 18], [60, -30, 18], [84, 34, 16], [104, 96, 16], [102, 160, 20], [84, 220, 26]], room: 9 }],
  };
})();

// ---- The Transsiberian railway: a red locomotive and its long train on a stone viaduct over a cove of Lake Baikal, tunnels, a wooden church on its hill, log houses, rosebay in flower, snowy mountains beyond the lake.
const TRANSSIB = (() => {
  const L = 0.4, H = 20.4;   // the lake, the ground under the rails
  const LAKE = [[-26, -170], [-26, -130], [-25, -104], [-28, -84], [-35, -69], [-42, -50], [-60, -31], [-96, -18], [-150, -22], [-196, -8], [-208, 40], [-208, 90], [-192, 124], [-140, 152], [-46, 168], [40, 171], [112, 166], [152, 150], [160, 128], [136, 112], [108, 92], [76, 74], [44, 58], [24, 34], [20, 4], [24, -36], [31, -60], [37, -80], [39, -100], [39, -128], [30, -160], [4, -184]], lake = ringAt(curve(LAKE, 5, true));
  const mount = range(1801, 4, n => {
    n.ridge([[-262, 92, 22], [-242, 116, 34], [-226, 136, 46], [-208, 152, 34], [-186, 168, 54], [-162, 182, 38], [-136, 194, 58], [-116, 200, 42], [-94, 206, 50], [-70, 210, 62], [-50, 213, 42], [-30, 214, 48], [-8, 216, 60], [14, 216, 42], [34, 216, 16], [64, 214, 42], [86, 211, 60], [108, 206, 42], [134, 197, 58], [162, 184, 42], [186, 168, 50]], { face: 0.95, gap: [12, 20], tip: 3, flare: 0.5, slabs: 0.8 });
  }, 11);
  const RAIL = tidy([[-250, -108, H], [-190, -98, H], [-130, -84, H], [-80, -72, H], [-39, -66.3, H], [-4.5, -56, H], [30, -45.7, H], [56, -36, H], [90, -14, H], [128, 18, H], [160, 50, H], [182, 82, H], [192, 104, H], [198, 124, H]]), rail = shelfAt(RAIL);
  const back = hills([[62, 12, 58, 23], [-110, -38, 32, 7], [208, 30, 100, 44], [150, -40, 80, 20], [214, 110, 70, 40], [184, 152, 40, 22], [110, -130, 60, 10], [-150, -150, 90, 12], [-61, -97, 19, 11]], 1802);
  const glade = (u, v) => max(noise(u / 24, v / 24, 1809) - 0.52, smooth(26, 14, dist(u, v, -98, -52)), smooth(20, 10, dist(u, v, -62, -92)), smooth(18, 8, dist(u, v, -44, -88)), smooth(24, 12, hypot((u - 52) / 1.6, v + 52)), smooth(22, 10, dist(u, v, 78, -10)), smooth(24, 12, dist(u, v, 128, -4)));
  const CH = [62, 14, 39];   // the church on its headland
  const HOUSES = [['a', 60, -91, -30, 25], ['b', -39, -103, -14, 18], ['c', 88, -124, 20, 26], ['c', 128, -70, -10, 34], ['a', -148, -50, 10, 21]];
  const PORTAL = [-56, -110, 14], PB = 15.6;   // the old tunnel's mouth, in the foot of a hill
  const ground = (u, v) => {
    const l = lake(u, v), f = fbm(u / 24, v / 24, 1803, 3), west = u < 0; let h = (west ? 17.4 - 3 * smooth(-90, -130, v) : 19 + 6 * smooth(20, 70, u) * smooth(-40, -90, v)) + 1.6 * f + back(u, v);
    if (dist(u, v, PORTAL[0], PORTAL[1]) < 50) { const c = cos(PORTAL[2] * D), s = sin(PORTAL[2] * D), x = (u - PORTAL[0]) * c + (v - PORTAL[1]) * s, y = -(u - PORTAL[0]) * s + (v - PORTAL[1]) * c; if (y > 2) h = max(h, PB + 14 - 0.55 * max(0, -x - 9) - 1.3 * max(0, x - 7) - 0.6 * max(0, y - 10) + 0.8 * f); else h = mix(PB, h, max(smooth(5, 13, abs(x)), smooth(-12, -22, y))); }
    for (const [, a, b, , z] of HOUSES) h = mix(z, h, smooth(8, 17, dist(u, v, a, b))); h = mix(25, h, smooth(-2, 8, quad(u, v, [78, -100, 34, 16, -8])));
    h = mix(CH[2], h, smooth(11, 24, dist(u, v, CH[0], CH[1]))); h = bank(h, l, L, { slope: 0.95 + 0.45 * noise(u / 13, v / 13, 1804), flat: 3 + 2 * noise(u / 9, v / 9, 1805), up: 0.5 }); return l > 0 ? rail(u, v, h, 5, 6) : -4;
  };
  const top = (u, v) => { const l = lake(u, v); return max(ground(u, v), l > 0 ? min(mount(u, v), L + 0.8 + (0.55 + 0.028 * l) * l) : -9); };
  const C = along(RAIL.map(q => [q[0], q[1]]), 1), at = m => C[clamp(round(m), 0, C.length - 1)], start = C.findIndex(q => q[0] > -52);
  return {
    ...base('transsib'), pic: 'as-road-transsib', name: 'the Transsiberian railway on Lake Baikal', rim: rims('transsib', [0, 0, 220], [0, -40, 200], [0, 60, 200], [-110, 60, 130], [130, 40, 130], [-130, 130, 125], [60, 150, 110]), fade: 30, wob: 6, drain: true, noLake: true, alone: 240, wild: 0, thin: [0.25, 900], water: 'hole', kind: 0.9,
    lakes: [{ n: 'Lake Baikal', level: L, ring: LAKE }], rivers: [{ n: 'the Selenga River', p: [[56, 222, 16, 0.4, 0], [48, 196, 16, 0.4, 0], [44, 142, 16, 0.4, 0]] }, { n: 'the Angara River', p: [[-196, 66, 17, 0.4, 0], [-226, 82, 17, 0.35, 0], [-253, 91, 17, 0.3, 0]] }], top,
    look(u, v, o) {
      const g = ground(u, v), n = noise(u / 9, v / 9, 1806), k = noise(u / 26, v / 26, 1807), l = lake(u, v); reset(o, k > 0 ? [0.48, 0.62, 0.27] : [0.41, 0.56, 0.24], 'forest'); o.floor = L;
      if (mount(u, v) > g + 0.4) { const m = mount(u, v); o.rock = 1; o.tone = 1; land(o, [0.52, 0.55, 0.56]); paint(o, 'himal', clamp(0.30 + 0.52 * smooth(20, 44, m + 7 * n), 0.25, 0.85)); return; }
      o.rock = 0; o.tone = 0.2; if (l < 4) { land(o, [0.72, 0.64, 0.48]); return; } if (l < 12 + 6 * n && v < 0 && k > -0.2) { paint(o, 'cliff', 0.7); land(o, [0.50, 0.52, 0.28]); return; }
      const g0 = glade(u, v); if (g0 > 0.3 && n > 0.1) paint(o, 'rosebay'); if (g0 < 0.1) { o.wood = 0.9; land(o, [0.27, 0.38, 0.19]); }
    },
    things: [
      ['tsb_viaduct', -4.5, -56, 16.7, { h: L, sink: 0, room: 0 }], ['tsb_church', CH[0], CH[1], -10, { h: CH[2], sink: 0.2 }], ['tsb_chapel', -112, -50, 0, { sink: 0.3 }], ['tsb_portal', PORTAL[0], PORTAL[1], PORTAL[2], { h: PB, sink: 0 }], ['tsb_portal_two', 199, 122, 16, { h: H, sink: 0 }], ...HOUSES.map(([k, u, v, t, h]) => [`tsb_house_${k}`, u, v, t, { h, sink: 0.1 }]),
      ['tsb_garden', 71, -100, -8, { h: 25, sink: 0 }], ['tsb_garden', 86, -103, -8, { h: 25, sink: 0 }], ['tsb_logs', 94, -92, 20, { sink: 0.1 }], ['tsb_logs', -122, -58, 10, { sink: 0.1 }],
      ['boat_reed', -18, -98, 40, { h: 'water', sink: 0.05, room: 0, size: 0.01 }], ['canoe', -19, -100, -20, { h: 'water', sink: 0.05, room: 0, size: 1.3 }], ['canoe', -17, -92, -30, { h: 'water', sink: 0.05, room: 0, size: 1.3 }], ['canoe', 25, -78, 30, { h: 'water', sink: 0.05, room: 0, size: 1.3 }], ['canoe', 31, -82, 70, { h: 'water', sink: 0.05, room: 0, size: 1.3 }], ['canoe', 6, -24, 10, { h: 'water', sink: 0.05, room: 0, size: 1.3 }],
    ].filter(t => t[0] !== 'boat_reed'),
    build({ set, r }) {
      let m = start; const on = (kind, len, o) => { const q = at(m + len / 2); set(kind, q[0], q[1], q[2] + 180, { h: H + 0.25, sink: 0, room: 0, ...o }); m += len + 0.7; }; on('tsb_loco', 17); for (let i = 0; i < 9; i++) on('tsb_coach', 19.4);
      for (let i = 8; i < C.length - 20; i += 25) { const q = at(i); if (q[0] < -44 || q[0] > 36) set('tsb_mast', q[0] - sin(q[2] * D) * 3.4, q[1] + cos(q[2] * D) * 3.4, q[2], { h: H, sink: 0.2, room: 0 }); }
      for (let i = 0; i < 130; i++) { const e = LAKE.length, a = LAKE[(i * 7) % e], b = LAKE[((i * 7) % e + 1) % e], t = r(); if (a[1] > 30 || b[1] > 30) continue; set(i % 2 ? 'tree_rock_big' : 'tree_rock_flat', a[0] + (b[0] - a[0]) * t + 5 * (r() - 0.5), a[1] + (b[1] - a[1]) * t + 5 * (r() - 0.5), r() * 360, { h: L - 0.5, sink: 0, room: 0, size: 0.4 + 0.5 * r() }); }
      for (const P of [[[-50, -118], [-40, -114], [-26, -112]], [[52, -96], [62, -104]]]) for (const [u, v, t] of along(P, 5)) set('fence', u, v, t, { sink: 0.1, room: 0 });
    },
    trees: [...spot(['tree_birch', 'tree_birch', 'tree_birch', 'tree_aspen'], [[-78, -120], [-90, -104], [-98, -110], [-104, -104], [-124, -70], [-130, -64], [50, -68], [102, -98], [112, -112], [118, -106], [98, -82], [-134, -48], [104, -118]], 0.8, 1.05), ...spot(['tree_fir'], [[-76, -132], [-70, -138], [-84, -140], [-62, -134], [-96, -128], [-90, -136], [-104, -122], [-110, -130], [-56, -140], [48, -112], [56, -118], [64, -122], [44, -122], [72, -128], [60, -130], [52, -136], [78, -136], [66, -140], [40, -96], [44, -88]], 0.85, 1.15)],
    plant: [[11500, (u, v, h, rise, w) => {
      const l = lake(u, v); if (l < 5 || rise > 1.35 || h > 74 || mount(u, v) > ground(u, v) + 0.4) return null; rail(u, v, 0); if (rail.d < 10 || HOUSES.some(q => dist(u, v, q[1], q[2]) < 11) || quad(u, v, [78, -100, 44, 26, -8]) < 0 || dist(u, v, CH[0], CH[1]) < 16 || dist(u, v, -112, -50) < 9 || inside(u, v, [-54, -118, 13, 26, 14]) || dist(u, v, PORTAL[0] - 2, PORTAL[1] + 5) < 9) return null; const q = noise(u / 18, v / 18, 1808), g0 = glade(u, v);
      if (hypot(u + 40, v + 96) < 24 && w > 0.08) return null; if (g0 > 0.12) return sow(w, 0.42 * smooth(0.12, 0.4, g0), [[0.9, 'tree_rhodo_pink'], [0.1, 'tree_birch']], 0.42); return sow(w, 0.76 + 0.35 * q + 0.2 * smooth(90, 160, abs(u)) + (u < -58 ? 0.15 : 0), hypot(u, v + 180) > 190 ? [[0.45, 'tree_fir'], [0.50, 'tree_spruce_a'], [0.05, 'tree_birch']] : [[0.93, 'tree_fir'], [0.06, 'tree_birch'], [0.01, 'tree_larch']], 0.85);
    }]],
    paths: [{ p: RAIL.map(q => [q[0], q[1]]).filter(q => q[0] < -42), w: 4.4, kind: 'rail', lay: true }, { p: RAIL.map(q => [q[0], q[1]]).filter(q => q[0] > 33), w: 4.4, kind: 'rail', lay: true }, { p: [[-55, -114], [-64, -130], [-84, -160], [-104, -220], [-110, -260]], w: 3, kind: 'dirt', lay: true }, { p: [[54, -82], [70, -78], [100, -78], [150, -88], [240, -96]], w: 3, kind: 'dirt', lay: true }],
    fly: [{ name: 'Through the middle arch of the viaduct', kind: 'under', way: [[14, -190, 30], [10, -130, 10], [0.5, -73, 8.2], [-4.5, -56, 8.2], [-10, -38, 8.6], [-20, 10, 14], [-20, 80, 24]], room: 8.5 }, { name: 'Beside the train', kind: 'over', way: [[-150, -110, 24], [-80, -92, 22], [-20, -84, 34], [40, -68, 24], [90, -46, 26], [140, -6, 26], [150, 60, 30], [110, 120, 34]], room: 9 }],
  };
})();

// ---- Lake Baikal in winter: turquoise ice with white cracks between golden shores, the Shaman Rock, an arch hung with icicles, posts with ribbons, a strip of open dark water, white mountains.
const BAIKAL = (() => {
  const L = 0.4;
  const WEST = [[-60, -240], [-50, -160], [-44, -105], [-39, -70], [-44, -42], [-48, -20], [-42, -2], [-36, 14], [-46, 40], [-56, 90], [-62, 147], [-66, 200], [-54, 232], [-20, 246]], EAST = [[20, 248], [60, 236], [84, 200], [87, 150], [76, 90], [73, 49], [71, 11], [62, -38], [45, -76], [47, -98], [70, -103], [98, -112], [122, -146], [132, -190], [130, -240]];
  const ice = ringAt([...WEST, ...EAST]), LEAD = [[65, 2], [54, -24], [38, -54], [27, -82], [26, -112], [34, -152], [54, -196], [90, -212], [118, -190], [116, -150], [94, -118], [68, -108], [44, -102], [40, -76], [57, -38], [68, -6]], lead = ringAt(curve(LEAD, 5, true));
  const mount = range(1901, 4, n => { n.ridge([[-232, 150, 40], [-206, 176, 58], [-180, 196, 50], [-152, 214, 66], [-122, 230, 56], [-92, 242, 72], [-60, 252, 58], [-28, 260, 74], [6, 264, 62], [40, 262, 78], [72, 254, 60], [104, 244, 70], [134, 228, 54], [162, 208, 62], [188, 184, 44], [210, 160, 36]], { face: 0.95, gap: [18, 30], tip: 3, flare: 0.4, slabs: 0.5 }); }, 12);
  const ground = (u, v) => {
    const e = ice(u, v), l = lead(u, v), f = fbm(u / 30, v / 30, 1902, 3); if (l < 0) return -4; if (e < 0) { const isl = 9 * smooth(13, 3, dist(u, v, 38, 188)); return L + 0.35 + isl; }
    const z = (u < 0 ? 14.5 : 13.5) + 2.4 * f + 0.012 * max(0, abs(u) - 60) * 4; return min(z, L + 0.4 + mix(1.7, 0.4, smooth(150, 225, v)) * max(0, e - 1.5 + 2.2 * noise(u / 8, v / 8, 1903)));
  };
  const HOUSES = [['a', -106, 14, 20], ['a', -80, -24, 10], ['b', -82, 2, -14], ['b', -99, 26, 6], ['c', -70, -10, 24], ['a', 88, 20, -10], ['c', -122, 122, 10], ['b', -112, 134, -20], ['a', -168, 138, 30], ['c', -124, 148, 0]], VILLAGE = ['#c98a7a', '#d8b060', '#a8b8c8'];
  return {
    ...base('baikal'), pic: 'as-nat-baikal', name: 'Lake Baikal under its ice', rim: rims('baikal', [0, 0, 215], [0, -30, 210], [0, 90, 190], [-110, 80, 140], [110, 80, 140]), fade: 34, wob: 6, drain: true, noLake: true, alone: 260, wild: 0, water: 'hole',
    lakes: [{ n: 'Lake Baikal', level: L, ring: LEAD }], rivers: [{ n: 'the Selenga River', p: [[42, -229, 16, 0.4, 0], [54, -206, 16, 0.4, 0], [66, -186, 16, 0.4, 0]] }, { n: 'the Angara River', p: [[46, -164, 16, 0.4, 0], [16, -200, 16, 0.4, 0], [-23, -247, 16, 0.3, 0]] }], top(u, v) { const e = ice(u, v); return max(ground(u, v), e > 0 ? min(mount(u, v), L + 1.5 * e) : -9); },
    look(u, v, o) {
      const g = ground(u, v), n = noise(u / 9, v / 9, 1904), k = noise(u / 26, v / 26, 1905), e = ice(u, v), l = lead(u, v); reset(o, k > 0 ? [0.84, 0.66, 0.34] : [0.78, 0.60, 0.30], 'steppe'); o.floor = L;
      if (e > 1.5 && min(mount(u, v), L + 1.5 * e) > g - 0.2) { o.rock = 1; o.tone = 1; o.snow = 26 + 10 * n; land(o, [0.80, 0.84, 0.88]); return; }
      if (e < 1.5) { if (dist(u, v, 38, 188) < 9) { land(o, [0.62, 0.42, 0.30]); return; } paint(o, 'lakeice', clamp(0.55 + 0.028 * min(-e, l > 0 ? l * 1.6 : 40, 16), 0.5, 1)); land(o, [0.60, 0.84, 0.88]); return; }
      o.rock = 0.8; o.tone = 0.2; if (e < 13 && v < 190) { paint(o, 'cliff', 0.9); land(o, n > 0 ? [0.90, 0.93, 0.95] : [0.76, 0.62, 0.40]); return; } if (n * 0.6 + k > 0.42) land(o, [0.93, 0.95, 0.97]);
    },
    things: [
      ['bai_rock', 17, 36, 0, { h: L + 0.2, sink: 0, size: 0.9, room: 0 }], ['bai_arch', -23, -20, 0, { h: L + 0.3, sink: 0, room: 0, size: [1, 1, 1.32] }], ['bai_church', -84, 18, 0, { sink: 0.2 }], ['bai_posts', -60, 20, 10, { sink: 0.2, size: 1.2 }], ...HOUSES.map(([k, u, v, t]) => [`bai_house_${k}`, u, v, t, { sink: 0.2 }]),
      ...along([[-24, -130], [-20, -108], [-8, -80], [6, -50], [20, -26], [40, -8], [56, 18], [60, 56]], 20).map(([u, v, t], i) => [i % 2 ? 'bai_ridge_b' : 'bai_ridge_a', u, v, t, { h: L + 0.3, sink: 0.1, room: 0 }]),
    ],
    trees: [...spot(['tree_spruce_b', 'tree_larch_bare'], [[-54, -52], [-60, -58], [-52, -66], [-58, -36], [-66, -64], [-80, -84], [-92, -100], [-86, -96], [-74, -92], [-62, -104], [58, -86], [66, -76], [72, -92], [78, -70], [88, -84], [64, -60], [84, -50], [96, -66], [104, -46], [82, 0], [92, 40], [100, 26], [-60, -112], [-70, -124]], 0.7, 1.05)],
    plant: [[5600, (u, v, h, rise, w) => { const e = ice(u, v); if (e < 9 || rise > 0.9 || HOUSES.some(q => dist(u, v, q[1], q[2]) < 10) || h > 44) return null; const q = noise(u / 26, v / 26, 1906) + 0.7 * smooth(110, 190, abs(u)) + 0.4 * smooth(80, 180, v); return sow(w, 0.03 + 0.45 * smooth(0.1, 0.8, q), [[0.5, 'tree_spruce_b'], [0.35, 'tree_larch_bare'], [0.15, 'tree_scrub']], 0.85); }]],
    paths: [{ p: [[-150, -230], [-120, -150], [-112, -52], [-116, 30], [-134, 110], [-154, 190], [-190, 260]], w: 6 }, { p: [[-112, -52], [-88, -46], [-72, -66], [-78, -112], [-96, -160]], w: 4, kind: 'dirt' }, { p: [[-114, -4], [-96, 6], [-90, -12], [-94, -34]], w: 3, kind: 'foot', lay: true }],
    fly: [{ name: 'Through the arch of ice and past the Shaman Rock', kind: 'through', way: [[2, -170, 18], [-12, -110, 11], [-22, -60, 9], [-23, -20, 8.8], [-27, 14, 10], [-26, 50, 14], [-8, 100, 20], [16, 150, 26]], room: 8.5 }],
  };
})();

// ---- The Kazakh steppe: wheat to the horizon with dark ploughed strips, red combines side by side, a grain elevator on the railway, wind turbines, a white village with blue roofs and a yurt, salt lakes with pink rims.
const STEPPE = (() => {
  const B = 9, T = 29, frame = (x, y) => [-54 + x * cos(T * D) - y * sin(T * D), -20 + x * sin(T * D) + y * cos(T * D)], back = (u, v) => { const x = u + 54, y = v + 20; return [x * cos(T * D) + y * sin(T * D), -x * sin(T * D) + y * cos(T * D)]; };
  const oval = (a, b, r, s, t) => Array.from({ length: 28 }, (_, i) => { const w = i / 28 * 6.283, k = 1 + 0.035 * sin(3 * w + a), x = r * k * cos(w), y = s * k * sin(w); return [a + x * cos(t * D) - y * sin(t * D), b + x * sin(t * D) + y * cos(t * D)]; });
  const LAKES = [oval(-46, -128, 21, 15, 10), oval(29, -112, 21, 11, -34), oval(122, -92, 19, 13, -14)], lakes = LAKES.map(P => ringAt(curve(P, 4, true))), wet = (u, v) => min(...lakes.map(f => f(u, v)));
  const hill = hills([[-226, 20, 70, 20], [104, 232, 84, 18], [210, 176, 66, 18], [170, 216, 60, 12], [-30, 275, 90, 10]], 2001);
  const ground = (u, v) => { const w = wet(u, v); let h = B + 0.7 * fbm(u / 50, v / 50, 2002, 2) + hill(u, v) + 1.6 * smooth(40, 240, v); return bank(h, w, 7.8, { slope: 0.18, flat: 5, up: 0.4 }); };
  const RAIL = [[12, -62], [34, -48], [62, -30], [100, -4], [140, 24], [190, 58], [240, 92], [290, 126]], rail = near(RAIL), EL = [66, 3, 34];
  // The big fields lie in strips across the frame: beyond the hedge others (the paint `goldrows` ploughs some strips by itself).
  const VILLAGE = [44, -84, 64, 44, -44];
  const field = (u, v) => { const [x, y] = back(u, v); if (hill(u, v) > 9 || wet(u, v) < 9 || v < -150) return 0; if (inside(u, v, VILLAGE) || inside(u, v, [70, -62, 60, 34, -30]) || inside(u, v, [EL[0], EL[1], 108, 30, EL[2]]) || rail(u, v) < 7) return 0; if (y < -58 && x > -100 && x < 200) return 0; if (y > 62 && y < 68 || abs(x + 97) < 4 || abs(x - 92) < 5 && y > 62) return 0; return y < 62 && x > 70 && y > -30 ? 0 : 1; };
  const ROWS = [[frame(-97, -86), frame(-97, 64)], [frame(-170, 65), frame(90, 65)], [frame(92, 65), frame(92, 210)], [frame(-97, 65), frame(-97, 190)], [frame(-60, 150), frame(92, 150)], [frame(92, 118), frame(220, 118)], [[120, -30], [180, 6], [240, 40]]];
  return {
    ...base('kazakhsteppe'), pic: 'as-farm-steppe', name: 'the wheat steppe of Kazakhstan', rim: rims('kazakhsteppe', [0, 0, 225], [0, -40, 210], [0, 110, 190], [-120, 90, 150], [120, 90, 150]), fade: 45, wob: 8, drain: true, noLake: true, alone: 270, wild: 0, water: 'deep', kind: 0.5, cap: T,
    lakes: LAKES.map(ring => ({ n: 'a salt lake', level: 7.8, ring })), land(u, v, h) { return mix(ground(u, v), h, smooth(150, 215, hypot(u, v - 30))); }, top: (u, v) => ground(u, v),
    look(u, v, o) {
      const n = noise(u / 9, v / 9, 2003), k = noise(u / 26, v / 26, 2004), w = wet(u, v), f = field(u, v); reset(o, k > 0 ? [0.80, 0.68, 0.36] : [0.76, 0.63, 0.32], 'steppe'); o.floor = B;
      if (w < 3) { paint(o, 'crust', 0.8); return; } if (f === 1) { paint(o, 'goldrows'); return; }
      if (hill(u, v) > 2.5) { land(o, [0.62, 0.64, 0.36]); return; } if (inside(u, v, VILLAGE)) { land(o, [0.50, 0.65, 0.28]); return; } if (v < -40 && noise(u / 4, v / 4, 2005) > 0.52 && k > -0.1) land(o, [0.84, 0.36, 0.22]); else if (v < -40 && n < -0.4) land(o, [0.90, 0.84, 0.62]);
    },
    things: [
      ['stp_elevator', EL[0], EL[1], EL[2], { sink: 0.2, size: [0.9, 0.95, 0.9] }], ['stp_hall', 86, -56, -30, { sink: 0.1 }], ['stp_yurt', 64, -104, -20, { sink: 0.05 }],
      ...[[25, -67, 'b'], [44, -82, 'a'], [55, -92, 'a'], [56, -62, 'b'], [70, -74, 'b']].map(([u, v, k]) => [`stp_house_${k}`, u, v, -44, { sink: 0.1 }]),
      ...[[0, 15], [17, 15], [34, 15], [51, 15]].map(([x, y]) => [...['stp_combine'], ...frame(x - 12, y - 14), 28, { sink: 0.05, size: 1.25 }]),
      ...[[-206, 85], [-175, 121], [-138, 158], [-96, 196], [-53, 226]].map(([u, v], i) => ['turbine', u, v, -10 + 7 * i, { size: 2, sink: 0.4 }]),
      ...along(RAIL.slice(3), 14.3).slice(0, 14).map(([u, v, t]) => ['stp_wagon', u, v, t, { sink: 0, room: 0 }]), ...along([[78, -19], [100, -4]], 14.3).slice(0, 1).map(([u, v, t]) => ['stp_wagon', u, v, t, { sink: 0, room: 0 }]),
      ...[[[8, -62], [56, -110]], [[56, -110], [74, -92]], [[22, -76], [34, -64]], [[36, -90], [48, -78]], [[46, -100], [60, -86]], [[8, -62], [22, -50]]].flatMap(P => line('stp_fence', P, 9.1, { sink: 0.1, room: 0 })),
    ],
    trees: ROWS.flatMap((P, j) => along(P, 8.5).filter(([u, v]) => hypot(u, v - 30) < 230 && rail(u, v) > 9 && quad(u, v, [EL[0], EL[1], 110, 34, EL[2]]) > 0).map(([u, v], i) => [(i + j) % 3 ? 'tree_oak' : 'tree_chestnut', u, v, 0.62 + 0.2 * ((i * 0.618) % 1), i * 77])),
    plant: [[1800, (u, v, h, rise, w) => { if (wet(u, v) < 8 || field(u, v) || rail(u, v) < 5 || inside(u, v, [VILLAGE[0], VILLAGE[1], 70, 50, -44])) return null; if (hill(u, v) > 3) return sow(w, 0.12, [[0.5, 'tree_boulders'], [0.3, 'tree_scrub'], [0.2, 'tree_rock_flat']], 0.9); return v < -30 ? sow(w, 0.45, [[1, 'tree_tussock']], 0.8) : null; }]],
    paths: [{ p: RAIL, w: 4.4, kind: 'rail' }, { p: [[24, -54], [52, -76], [84, -100], [120, -124], [170, -150], [240, -170]], w: 5 }, { p: [[24, -54], [48, -42], [80, -26], [100, -36], [150, -20], [250, 36]], w: 5 }],
    fly: [{ name: 'Through the grain elevator and over the wheat', kind: 'under', way: [[150, -130, 26], [120, -76, 16], [92, -26, 13], [81.5, 8, 13], [66, 40, 14], [30, 90, 14], [-30, 130, 16], [-90, 150, 24]], room: 9 }, { name: 'Between the wind turbines', kind: 'between', way: [[-50, 30, 16], [-104, 85, 18], [-157, 138, 20], [-186, 168, 24], [-208, 192, 28]], room: 9 }],
  };
})();

// ---- Baikonur: the rocket between its green arms over the flame pit, floodlight masts, the great white hall one can look through, a second rocket lying on its railway wagon, dishes, a shuttle, a small town by the river.
const BAIKONUR = (() => {
  const B = 19.5, T = -21, P = [1, -23], to = (x, y) => from([...P, T], x, y), PIT = [...to(0, -42), 48, 48, T];   // the platform (its middle under the rocket) and the pit before it
  const RIVER = [[-148, 214, 9, 2.1, 0], [-170, 186, 13, 2.1, 0], [-206, 140, 18, 2.1, 0], [-232, 86, 20, 2.1, 0], [-246, 36, 16, 2.1, 0], [-279, -16, 10, 2.1, 0]], river = course(RIVER);
  const ground = (u, v) => { const r = river(u, v), n = 0.7 * fbm(u / 50, v / 50, 2101, 2); let h = B + n * smooth(60, 110, hypot(u - 20, v)); h = mix(h, 14, smooth(170, 250, v) * 0.6 + 0.4 * smooth(130, 220, abs(u))); return bank(h, r.d - r.w, r.y, { slope: 0.42, flat: 5, up: 0.6 }); };
  const top = (u, v) => { const q = quad(u, v, PIT), h = quad(u, v, [...to(0, 4), 40, 34, T]); return min(mix(1.2, ground(u, v), smooth(1.4, 5.4, q)), h < 0 ? B - 2.6 : 99); };
  const RAIL = tidy([[-250, 150], [-160, 106], [-110, 66], [-66, 28], [-28, 4], ...[-30, -8, 22, 60].map(x => to(x, 12)), [96, -32], [146, -50], [250, -84]]);
  const TOWN = [[-192, 8], [-186, 22], [-170, 36], [-186, 44], [-176, 8], [-150, 28], [-152, 52], [-168, 66], [-130, 60], [-142, 76], [-112, 74], [-122, 90], [-158, 14], [-104, 102], [-160, 84], [-140, 98]];
  return {
    ...base('baikonur'), pic: 'as-geo-baikonur', name: 'the cosmodrome of Baikonur', rim: rims('baikonur', [0, 0, 225], [0, -40, 205], [0, 90, 190], [-130, 60, 160], [120, 40, 150]), fade: 60, wob: 8, drain: true, noLake: true, alone: 270, wild: 0, water: 'calm', kind: 0.1,
    rivers: [{ n: 'the Syr Darya', p: RIVER }], land(u, v, h) { return mix(ground(u, v), h, smooth(170, 240, hypot(u, v - 20))); }, top,
    look(u, v, o) {
      const n = noise(u / 9, v / 9, 2102), k = noise(u / 26, v / 26, 2103), r = river(u, v); reset(o, k > 0 ? [0.84, 0.70, 0.37] : [0.79, 0.65, 0.33], 'steppe'); o.floor = B;
      if (quad(u, v, PIT) < 5 || quad(u, v, [...P, 52, 46, T]) < 0) { land(o, [0.74, 0.72, 0.66]); return; } if (r.d < r.w + 16) { land(o, [0.60, 0.66, 0.34]); return; } if (dist(u, v, -160, 60) < 62) { land(o, [0.62, 0.66, 0.34]); return; }
      if (v < 0 && noise(u / 6, v / 6, 2104) > 0.74 && k > 0) land(o, [0.82, 0.36, 0.22]); else if (n > 0.55) land(o, [0.68, 0.66, 0.36]);
    },
    paving: [
      { ring: [to(-27, 24), to(27, 24), to(27, -18), to(-27, -18)].map(q => q.map(x => round(x * 10) / 10)), kind: 'plain', col: '#cbc6ba' }, { p: [to(8, 22), [24, 40], [42, 64]], w: 17, kind: 'plain', col: '#d2cdc0' },
    ],
    things: [
      ['bkn_deck', ...P, T, { h: B + 1.4, sink: 0, room: 0 }], ['bkn_pit', ...P, T, { h: B + 1.4, sink: 0, room: 0 }], ['bkn_rocket', ...P, T, { h: B + 1.4, sink: 0, room: 0 }], ['bkn_arms', ...P, T, { h: B + 1.4, sink: 0, room: 0 }], ['bkn_mast', -43, -19, -10, { sink: 0.2 }], ['bkn_mast', 37, -56, 20, { sink: 0.2 }],
      ['bkn_hall', 57, 88, -27, { h: B, sink: 0.2 }], ['bkn_wagon', 66, -28, T + 1, { h: B + 0.3, sink: 0, room: 0 }], ['bkn_diesel', 104, -38, -19, { h: B + 0.3, sink: 0, room: 0 }], ['bkn_shuttle', 128, 36, 14, { sink: 0.1 }], ['bkn_tanks', 160, 26, -6, { sink: 0.1 }],
      ...[[118, 76], [142, 78], [166, 74]].map(([u, v], i) => ['radio_dish', u, v, 14 - 8 * i, { size: 1.6, sink: 0.2 }]), ['bkn_shed', -48, 122, -10, { sink: 0.1 }], ['bkn_shed', -26, 118, -10, { sink: 0.1, size: 0.8 }], ['bkn_shed', -6, 104, -10, { sink: 0.1, size: 0.8 }],
      ...TOWN.map(([u, v], i) => [i % 2 ? 'bkn_house_a' : 'bkn_house_b', u, v, (i * 47) % 50 - 30, { sink: 0.1 }]),
    ],
    trees: TOWN.flatMap(([u, v], i) => [[10, 5], [-9, 7], [3, 11], [-7, -9]].map(([a, b], j) => [(i + j) % 3 ? 'tree_oak' : 'tree_chestnut', u + a + 2 * rnd(i, j), v + b + 2 * rnd(j, i + 9), 0.55 + 0.12 * (1 + rnd(i * 4 + j, 3)), i * 60])),
    plant: [[1200, (u, v, h, rise, w) => { const r = river(u, v); if (r.d < r.w + 5) return null; if (r.d < r.w + 26) return sow(w, 0.3, [[0.6, 'tree_willow'], [0.4, 'tree_scrub']], 0.7); return quad(u, v, PIT) > 12 && quad(u, v, [57, 50, 130, 130, 0]) > 0 ? sow(w, 0.22, [[0.8, 'tree_tussock'], [0.2, 'tree_scrub']], 0.8) : null; }]],
    paths: [{ p: RAIL, w: 4.4, kind: 'rail', lay: true }, { p: [[-24, 24], [-60, 64], [-96, 92], [-66, 136], [14, 134], [20, 60]], w: 5, kind: 'road' }, { p: [[84, 14], [96, 60], [112, 100], [180, 92], [186, 10], [92, 6]], w: 5, kind: 'road' }, { p: [[92, 6], [40, 14], [20, 6]], w: 5, kind: 'road' }, { p: [[-96, 92], [-126, 70], [-160, 50], [-196, 26], [-206, -10], [-196, -60], [-160, -180], [-150, -280]], w: 5, kind: 'road' }],
    fly: [{ name: 'Through the open hall', kind: 'through', way: [[-120, -100, 34], [-84, -40, 28], [-48, 0, 22], [-8, 16, 17], [28, 41, 13], [57, 88, 11.5], [76, 126, 13], [104, 176, 24]], room: 10 }, { name: 'Round the rocket', kind: 'round', way: [[-94, -16, 46], ...circle(P[0], P[1], 74, 215, 470, 10, 50), [-85, 24, 50]], room: 10 }],
  };
})();

// ---- Kamchatka: three great cones (one with a river of fire, one under a cloud of steam), a crater with an acid blue lake, geysers on coloured terraces above a black beach, three pillars of rock in the bay, birches and fireweed.
const KAMCHATKA = (() => {
  const B = 9, C1 = [-126, 138, 78, 116, 11], C2 = [0, 250, 122, 146, 7], C3 = [140, 172, 88, 112, 9], CL = [-170, 62], SEA = -1.6;
  const COAST = [[-60, -270], [-34, -226], [-8, -200], [18, -182], [34, -152], [38, -118], [36, -88], [35, -62], [42, -32], [56, -2], [70, 22], [86, 38], [104, 43], [124, 44], [146, 54], [164, 64], [176, 78], [168, 92], [160, 108], [172, 124], [194, 134], [218, 142], [240, 162], [252, 200], [262, 260], [440, 260], [440, -270]], sea = ringAt(curve(COAST, 6, true));
  const cone = (u, v, [a, b, H, R, c], seed, bowl = 7) => { const x = u - a, y = v - b, r = hypot(x, y), t = atan2(y, x), g = abs(((t / 6.283 * 17 + 0.35 * noise(r / 24, t * 1.4, seed) + 100) % 1) * 2 - 1), q = r / (R * (1 + 0.08 * noise(cos(t) * 1.6, sin(t) * 1.6, seed + 1))); if (q >= 1) return -99; const k = 1 - max(0, (q - c / R) / (1 - c / R)); return (r < c ? H - bowl * smooth(c, c * 0.3, r) : B + (H - B) * (0.42 * k + 0.58 * k ** 2)) * 1 - 4.6 * g * smooth(0.04, 0.3, 1 - k) * smooth(0, 0.35, k) + 1.2 * noise(u / 8, v / 8, seed + 2) * smooth(0, 0.2, k); };
  const bowl = (u, v) => { const x = u - CL[0], y = (v - CL[1]) * 1.12, r = hypot(x, y), t = atan2(y, x), rim = 23.4 + 2 * noise(cos(t) * 2.2, sin(t) * 2.2, 2203) + 13 * smooth(-0.3, 0.9, sin(t)), g = abs(((t / 6.283 * 15 + 0.3 * noise(r / 20, t, 2204) + 100) % 1) * 2 - 1); if (r > 100) return -99; if (r < 45) return mix(15, rim, smooth(34, 45, r)); const k = 1 - (r - 45) / 55; return B - 1 + (rim - B + 1) * (0.5 * k + 0.5 * k * k) - 3 * g * smooth(0, 0.3, 1 - k) * smooth(0, 0.4, k); };
  const RIVER = [[54, 196, 8, 8.6, 0.1], [54, 168, 8, 8, 0], [22, 146, 9, 7.4, 0], [-14, 130, 9, 6.8, 0], [10, 112, 9, 6.2, 0], [52, 104, 10, 5.4, 0], [84, 88, 10, 4.4, 0], [72, 68, 10, 3, 0], [76, 52, 11, 1.2, 0.2], [88, 30, 13, -1.2, 0]], BROOK = [[4, 60, 9, 7.4, 0], [-18, 78, 9, 7.1, 0], [-44, 92, 9, 6.8, 0], [-64, 76, 9, 6.5, 0], [-62, 50, 9, 6.2, 0], [-78, 26, 9, 5.9, 0], [-70, 2, 10, 5.6, 0], [-92, -18, 10, 5.2, 0], [-108, -36, 10, 4.8, 0], [-126, -28, 10, 4.3, 0], [-142, -54, 10, 3.6, 0], [-160, -96, 10, 2.4, 0.1], [-172, -140, 9, 0.6, 0.2], [-186, -190, 10, -1.2, 0]], rivers = [RIVER, BROOK].map(course);
  const STREAM = [[8, -46, 3, 9.2, 1], [18, -54, 3.4, 6, 1], [28, -58, 4, 2.4, 1], [42, -62, 6, -1.2, 0.4]], stream = course(STREAM), POOLS = [[-40, -70, 8], [-58, -30, 5], [-24, -14, 5]];
  const ground = (u, v) => {
    const s = sea(u, v), f = fbm(u / 34, v / 34, 2205, 3); let h = B + 1.6 * f + 7 * smooth(32, 10, dist(u, v, 18, 24)) + 4 * smooth(-60, -120, u) * smooth(0, -60, v);
    h = mix(h, B - 1, smooth(30, 16, hypot((u + 34) / 1.5, v + 40))); let c = max(cone(u, v, C1, 2210), cone(u, v, C2, 2220), cone(u, v, C3, 2230), bowl(u, v)); for (const f2 of rivers) { const r = f2(u, v), d = r.d - r.w; h = bank(h, d, r.y, { slope: 0.34, flat: 2, up: 0.5 }); c = min(c, r.y + 0.5 + 1.3 * max(0, d - 2)); } h = max(h, c); h = mix(17, h, smooth(11, 21, dist(u, v, 18, 24)));
    if (s < 0) return SEA - 0.8 - min(10, -s * 0.30); const cliff = smooth(92, 106, u); return mix(min(h, SEA + 0.4 + 0.14 * s + 0.5 * max(0, s - 13)), mix(SEA + 0.3, max(h, 11 + 2 * f), smooth(0, 5, s + 1.5 * noise(u / 7, v / 7, 2206))), cliff);
  };
  const FIRE = [[-124, 134], [-116, 124], [-104, 104], [-100, 88], [-84, 72], [-74, 56]], fire = near(FIRE), fire2 = near([[-128, 134], [-134, 122], [-136, 110]]);
  return {
    ...base('kamchatka'), pic: 'as-nat-kamchatka', name: 'the fire mountains of Kamchatka', rim: rims('kamchatka', [0, -30, 200], [-60, -60, 190], [0, 160, 200], [-130, 90, 150], [150, 40, 150], [100, 170, 140]), fade: 40, wob: 6, drain: true, noLake: true, alone: 300, wild: 0, kind: 1, cap: 9, water: 'teal',
    rivers: [{ n: 'the Kamchatka coast river', p: RIVER }, { n: 'a clear brook', p: BROOK }, { n: 'the hot stream', p: STREAM }], lakes: [{ n: 'a crater lake', level: 20, ring: Array.from({ length: 24 }, (_, i) => [CL[0] + 38 * cos(i * 0.2618), CL[1] + 34 * sin(i * 0.2618)]) }, { n: 'a warm spring', level: 7.4, ring: Array.from({ length: 8 }, (_, i) => [10 + 8 * cos(i * 0.785), 58 + 6 * sin(i * 0.785)]) }, ...POOLS.map(([a, b, r]) => ({ n: 'a hot pool', level: B - 0.7, ring: Array.from({ length: 8 }, (_, i) => [a + r * cos(i * 0.785), b + 0.8 * r * sin(i * 0.785)]) }))],
    top: (u, v) => ground(u, v),
    look(u, v, o) {
      const n = noise(u / 9, v / 9, 2207), k = noise(u / 26, v / 26, 2208), s = sea(u, v), h = ground(u, v); reset(o, k > 0 ? [0.60, 0.64, 0.29] : [0.48, 0.57, 0.26], 'meadow'); o.floor = B; if (dist(u, v, CL[0], CL[1]) < 43) { o.water = 'turquoise'; o.w = 1; } else if (dist(u, v, -34, -42) < 40) { o.water = 'teal'; o.w = 1; }
      if (s < 0) return; const c1 = cone(u, v, C1, 2210), c2 = cone(u, v, C2, 2220), c3 = cone(u, v, C3, 2230), b0 = bowl(u, v);
      if (c1 >= h - 1 && c1 > B + 8) { const d = fire(u, v), e = fire2(u, v), w = 5 + 3 * smooth(100, 70, v), l = max(1 - d / w, 1 - e / 4, 1 - dist(u, v, C1[0], C1[1]) / 9); if (l > 0) { paint(o, 'lavaflow', clamp(0.36 + 0.5 * l, 0, 1)); return; } o.rock = 1; o.tone = 1; paint(o, 'ash'); land(o, [0.40, 0.42, 0.30]); return; }
      if (c2 >= h - 1 && c2 > B + 6) { o.rock = 1; o.tone = 1; o.snow = 58 + 24 * noise(atan2(v - C2[1], u - C2[0]) * 5, 1, 2211) + 6 * n; if (h < o.snow) paint(o, 'greywall'); land(o, [0.44, 0.48, 0.34]); return; }
      if (c3 >= h - 1 && c3 > B + 9) { o.rock = 1; o.tone = 1; o.snow = 62 + 32 * noise(atan2(v - C3[1], u - C3[0]) * 5, 4, 2212) + 6 * n; if (h < o.snow) paint(o, 'ash'); land(o, [0.44, 0.52, 0.30]); return; }
      if (b0 >= h - 1 && b0 > B + 4) { o.rock = 1; o.tone = 0.9; o.snow = 27 + 9 * n; if (h < o.snow) paint(o, 'greywall'); land(o, [0.50, 0.56, 0.34]); return; }
      if (u > 90 && s < 9) { paint(o, 'basalt'); return; } if (u < 92 && s < 18 + 4 * n) { paint(o, 'blacksand'); return; }
      const g = hypot((u + 26) / 1.5, v + 40); if (g < 27 + 8 * n) { paint(o, 'crust', clamp(1.15 - g / 60, 0.55, 1)); return; } if (k + 0.5 * n > 0.42 || n > 0.72) paint(o, 'rosebay');
    },
    falls: [{ steam: [-12, -36], h: 34, size: 0.9, w: 0.9 }, { steam: [-46, -42], h: 20, size: 0.6, w: 0.8 }, { steam: [-38, -12], h: 20, size: 0.6, w: 0.8 }, { steam: [-52, -60], h: 9, size: 0.7, w: 0.5 }, { steam: [-34, -72], h: 9, size: 0.8, w: 0.5 }, { steam: [10, -34], h: 10, size: 0.8, w: 0.5 }, { steam: [C2[0], C2[1]], h: 74, size: 5.4, w: 1 }, { steam: [C2[0] + 9, C2[1]], h: 56, size: 4, w: 1 }, { steam: [C1[0], C1[1]], h: 16, size: 1.6, w: 0.5 }],
    things: [
      ['kam_terrace', -12, -38, 14, { h: B - 0.9, sink: 0, room: 0 }], ['kam_jet', -12, -38, 0, { h: B + 3.6, sink: 0, room: 0 }], ['kam_jet', -46, -42, 40, { h: B - 0.8, sink: 0, room: 0, size: 0.62 }], ['kam_jet', -38, -12, 90, { h: B - 0.8, sink: 0, room: 0, size: 0.6 }], ['kam_pots', -56, -58, 10, { sink: 0.2, room: 0 }], ['kam_pots', -46, -36, 80, { sink: 0.2, room: 0, size: 0.6 }],
      ['kam_hut', 18, 24, 8, { sink: 0, size: 1.15 }], ['kam_stack_b', 164, 34, 0, { h: 'water', sink: 0, size: 0.62 }], ['kam_stack_a', 198, 54, 40, { h: 'water', sink: 0, size: 0.72 }], ['kam_stack_c', 214, 30, 100, { h: 'water', sink: 0, size: 0.74 }],
      ...[[150, 48], [156, 26], [190, 66], [140, 44], [112, 38], [172, 26], [206, 46], [40, -118], [44, -124], [36, -130], [196, 128], [176, 118]].map(([u, v], i) => [i % 2 ? 'tree_rock_big' : 'tree_rock_flat', u, v, i * 50, { h: SEA - 0.4, sink: 0, room: 0, size: 0.6 + 0.1 * (i % 4) }]),
    ],
    trees: [...spot(['tree_birch_stone'], [[-62, -92], [-70, -98], [-56, -100], [-78, -88], [-64, -108], [-50, -108], [-84, -100], [-44, -96], [-90, -92], [14, -104], [-60, -62], [-68, -72], [36, 30], [-20, 24]], 0.95, 1.35), ...spot(['tree_rock_flat', 'tree_boulders'], [[-46, -112], [-38, -110], [30, -122], [-94, -84]], 0.7, 1)],
    plant: [[5200, (u, v, h, rise, w) => {
      const s = sea(u, v); if (s < 16 || rise > 0.62 || h > 34 || hypot((u + 26) / 1.5, v + 40) < 40 || dist(u, v, 18, 24) < 15) return null; for (const f of rivers) { const r = f(u, v); if (r.d < r.w + 4) return null; } if (dist(u, v, CL[0], CL[1]) < 62) return null;
      const q = noise(u / 20, v / 20, 2209); return sow(w, (v > 40 ? 0.26 : 0.10) + 0.5 * smooth(0.1, 0.6, q), [[0.3, 'tree_birch_stone'], [0.7, 'tree_bush_rock']], 0.75);
    }]],
    paths: [{ p: [[16, 14], [8, -4], [-6, -14], [-26, -26]], w: 1.8, kind: 'foot', lay: true }],
    fly: [{ name: 'Between the pillars in the sea', kind: 'between', way: [[120, -130, 16], [150, -70, 13], [172, -12, 12], [181, 44, 13], [190, 86, 20], [200, 126, 34]], room: 9, sea: true }, { name: 'Past the geysers and up to the steaming cone', kind: 'round', way: [[-70, -170, 30], [-30, -110, 28], [8, -60, 27], [16, -14, 26], [6, 36, 26], [12, 84, 26], [36, 130, 32]], room: 10 }],
  };
})();

const LIST = [BHAKTAPUR, HIMALAYA, EVEREST, POTALA, TIGER, KARAKORAM, MONGOLIA, TRANSSIB, BAIKAL, STEPPE, BAIKONUR, KAMCHATKA];
export default LIST;
