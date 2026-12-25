// Ten wild places of Africa: Victoria Falls, the Kariba dam, Great Zimbabwe, Lake Malawi, the Tsingy, the Avenue of the Baobabs, the Skeleton Coast, Sossusvlei, the Okavango, the highlands of Madagascar.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md). Models: tools/world/af_wild.py.
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, smooth } from './shape.js';

const SEA = -1.6, RAD = Math.PI / 180, { min, max, abs, hypot } = Math;
// ---- Tools (most of them as in aswest.js and nasouth.js)
const near = (u, v, a, b) => hypot(u - a, v - b);
const lump = (u, v, a, b, ra, rb, h, p = 1.5) => { const d = ((u - a) / ra) ** 2 + ((v - b) / rb) ** 2; return d >= 1 ? 0 : h * (1 - d) ** p; };   // a soft hill
const outline = P => ringAt(curve(P, 6, true).map(q => [q[0], q[1]]));
const way = (P, w = 0) => lineAt(curve(P, 6).map(q => [q[0], q[1], q[2] ?? w]));
const face = (fu, fv) => Math.atan2(fu, -fv) / RAD;   // the turn for a model whose front should look along (fu, fv)
const step = (i, k = 0.618) => (i * k) % 1;
const pick = (w, list) => { for (const [p, k] of list) { if (w < p) return k; w -= p; } return null; };   // w 0 … 1: which plant, by its share
// A wood that covers a round island up to its shore: trees on a sunflower spiral, d metres apart; none where not(u, v) says so.
const wood = (isles, kinds, d, lo, hi, not = () => false) => isles.flatMap(([a, b, r], q) => Array.from({ length: Math.floor((r - 1.5) ** 2 / (d * d) * 3.1) }, (_, i) => { const k = d * 0.57 * Math.sqrt(i + 0.4), t = i * 2.39996 + q; return [kinds[(i * 7 + q) % kinds.length], a + k * Math.cos(t), b + k * Math.sin(t), lo + (hi - lo) * step(i * 5 + q), i * 137 % 360]; })).filter(t => !not(t[1], t[2]));
// A belt of trees along a closed shore, m metres outside of it.
const belt = (P, kinds, d, m, lo, hi, not = () => false) => { const out = []; let k = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = hypot(b[0] - a[0], b[1] - a[1]); for (let x = 0; x < L; x += d) { k++; const t = x / L, z = m + 7 * step(k * 3), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; for (const s of [1, -1]) out.push([kinds[k % kinds.length], a[0] + (b[0] - a[0]) * t + s * n[0] * z, a[1] + (b[1] - a[1]) * t + s * n[1] * z, lo + (hi - lo) * step(k * 11), k * 137 % 360]); } } const f = ringAt(P); return out.filter(q => f(q[1], q[2]) > 1.5 && !not(q[1], q[2])); };
const spot = (kinds, pts, lo = 0.85, hi = 1.15) => pts.map(([u, v, s], i) => [kinds[i % kinds.length], u, v, s || lo + (hi - lo) * step(i), (i * 137) % 360]);   // single trees at these spots
const calm = o => { o.style = 'sandbar'; o.s = 0.12; o.w = 0; };   // clear, quiet water: waves break only at the very edge
const bare = o => { o.farm = 0; o.wood = 0; o.rock = 0; o.biome = 'steppe'; o.wild = 0; o.c = 1; };
const paint = (o, style, s = 1) => { o.style = style; o.s = s; };
const tone = (a, b, t) => a.map((x, i) => x + (b[i] - x) * clamp(t, 0, 1));
const G = (u, v, s, k = 1) => k * (noise(u / 44, v / 44, s) + 0.5 * noise(u / 19, v / 19, s + 1));
const GOLD = [0.86, 0.76, 0.42], STRAW = [0.91, 0.84, 0.55], OLIVE = [0.66, 0.68, 0.30], MEADOW = [0.52, 0.68, 0.28], RED = [0.78, 0.42, 0.24], SAND = [0.95, 0.86, 0.66];
// The world's rivers round a place that has high water of its own (water does not climb): whatever would cross the circle goes along its edge, from the side `a` to the side `b` (degrees, 0: right, 90: ahead; b over a: anticlockwise).
// (`C`: the circle's middle; `join`: rivers that flow into the one that goes round run beside it, outside, from angle to angle; the last two numbers say which part of their way through the circle that is; `edge`: by how much farther out it runs at an angle.)
const roundIt = (R, a, b, C = [0, 0], join = {}, edge = () => 0) => (u0, v0, n) => {
  const u = u0 - C[0], v = v0 - C[1]; if (hypot(u, v) > R) return [u0, v0]; const A = [Math.cos(a * RAD), Math.sin(a * RAD)], B = [Math.cos(b * RAD), Math.sin(b * RAD)], x = (B[0] - A[0]) * R, y = (B[1] - A[1]) * R;
  const t = clamp(((u - A[0] * R) * x + (v - A[1] * R) * y) / (x * x + y * y), 0, 1), J = join[n], k = J ? clamp((t - J[2]) / (J[3] - J[2]), 0, 1) : 0, q = (J ? J[0] + (J[1] - J[0]) * k : a + (b - a) * t) * RAD, r = J ? R + 26 - 22 * k : R + edge(q / RAD); return [C[0] + r * Math.cos(q), C[1] + r * Math.sin(q)];
};

// The Zambezi between Victoria Falls and Kariba: the two rims touch there, and it runs through between them. Along its line (a point and the way straight in, in each place's own metres) both places leave the ground, its bed and its banks to the world, and
// what they wipe out of the world's water (`dry`, a third of the fade less) keeps off it, too. (`noLake`: a piece of the map's own Lake Kariba, which lies under both places, showed there.)
const PASS = (u0, v0, x, y) => (u, v) => smooth(48, 20, (u - u0) * x + (v - v0) * y), VIC_PASS = PASS(302, 59, -0.998, -0.063), KAB_PASS = PASS(103, 372, -0.341, -0.94);
// ---- Victoria Falls: the broad calm river, two hundred and thirty metres of it, falls over one level lip into a dark cleft right across its bed; out of the middle of the cleft the gorge leads toward the viewer, under the steel arch.
// The falls' river is a lake of its own (42 m up); the world's Zambezi runs round the front, where the gorge flows into it. To the left and right lie green ledges halfway down, with streams that fall into the gorge.
const VU = 42, VL = 1.9, VT = 17, vLip = u => 52 - 0.0021 * (u - 3) ** 2, vicD = (u, v) => (vLip(u) - v) / hypot(1, 0.0042 * (u - 3));   // metres in front of the lip
const VIC_LIP = (a, b) => { const n = Math.ceil((b - a) / 6); return Array.from({ length: n + 1 }, (_, i) => { const u = a + (b - a) * i / n; return [u, vLip(u)]; }); };
const vicEdge = (d, a, b) => VIC_LIP(a, b).map(([u, v]) => [u, v - d]);
const vicCrack = outline([...vicEdge(2, -114, 120), [128, 12], [126, -3], [108, -14], [82, -14], [54, -12], [42, -20], [36, -44], [-12, -44], [-18, -20], [-30, -12], [-60, -13], [-90, -17], [-110, -13], [-122, -3], [-123, 12]]);
const VIC_RUN = [[12, 2, 44, VL, 0.5], [13, -32, 44, VL, 0.4], [13, -60, 40, VL, 0.4], [14, -88, 32, VL, 0.2], [12, -116, 27, VL, 0], [18, -152, 24, VL, 0], [38, -190, 22, VL, 0], [66, -222, 20, VL, 0], [92, -258, 18, VL, 0], [104, -296, 17, VL, 0], [113, -318, 18, VL, 0], [136, -314, 20, VL, 0], [162, -303, 22, VL, 0]], vicRun = way(VIC_RUN.map(q => [q[0], q[1], q[2] / 2]));
const vicTL = outline([[-40, -112], [-54, -104], [-78, -108], [-98, -80], [-126, -73], [-150, -86], [-178, -72], [-220, -74], [-260, -110], [-240, -220], [-120, -290], [40, -300], [30, -210], [-10, -150]]), vicTR = outline([[62, -94], [82, -84], [104, -86], [124, -64], [150, -70], [176, -88], [208, -66], [240, -70], [280, -110], [250, -220], [150, -270], [90, -210], [56, -150]]);
const VIC_SIDE = [[[-206, -110], [-170, -112], [-140, -116], [-118, -104], [-104, -94], [-86, -98], [-72, -114], [-56, -124], [-38, -122]], [[212, -112], [176, -120], [146, -126], [128, -104], [112, -92], [98, -100], [88, -118], [68, -122], [50, -128]]], vicSide = VIC_SIDE.map(P => way(P, 4.6));
const VIC_ISLES = [[-42, 148, 25], [-24, 138, 21], [-98, 96, 17], [-84, 88, 13], [64, 132, 22], [82, 124, 18], [118, 88, 17], [106, 78, 13], [6, 248, 17], [50, 214, 15], [-100, 192, 13], [-56, 250, 15], [18, 104, 8]];
const VIC_POOL = [[-122, 27], ...vicEdge(-4.5, -112, 118), [128, 27], [146, 50], [159, 94], [154, 150], [126, 200], [88, 248], [42, 286], [0, 294], [-44, 286], [-92, 248], [-132, 200], [-155, 150], [-158, 94], [-142, 50]], vicPool = ringAt(VIC_POOL);
const VIC_BRIDGE = [12, -54, 6];
const VIC_RAIL = [[[-38, -59], [-62, -58], [-92, -51], [-125, -44], [-160, -44], [-196, -46], [-240, -38], [-292, -30], [-360, -30]], [[62, -49], [86, -45], [112, -38], [140, -27], [176, -8], [222, 3], [254, -6], [274, -36], [282, -84], [278, -140]], [[146, -24], [171, 6], [181, 52], [186, 104], [178, 156], [146, 226], [120, 290], [114, 400]]], vicRail = VIC_RAIL.map(P => way(P)), vicDeck = way([[-42, -59.7], [66, -48.3]]);
const VIC_HOTEL = [-164, 10, 8], vicFront = (u, v) => smooth(-47, -22, v) * smooth(16, -4, v) * smooth(136, 118, abs(u - 3));   // the strip of land between the cleft and the ledges
const vicWood = (u, v) => { if (vicFront(u, v) > 0.2 && vicCrack(u, v) < 30) return 0; const e = vicPool(u, v); if (e > 1.5 && e < 13 + 5 * noise(u / 21, v / 21, 911)) return 1; const g = min(vicCrack(u, v), vicRun(u, v)); return g > 9 && g < 22 + 9 * noise(u / 17, v / 17, 912) ? 0.8 : 0; };
const VICTORIA = {
  id: 'victoriafalls', pic: 'af-geo-victoriafalls', name: 'Victoria Falls', at: [-17.9, 25.65], bearing: 345, rim: [[0, 40, 300], [0, -90, 250]], fade: 110, wob: 0.1, wild: 0, dry: [[-14, 39, 324.5], [0, -90, 288.5]], meet: false, alone: 700, kind: 0.08, bend: roundIt(352, 155, 360, [0, 0], {}, q => -42 * smooth(336, 355, q)),
  lakes: [{ n: 'the Zambezi River', ring: VIC_POOL, level: VU, isles: VIC_ISLES }, { n: 'the Zambezi River', ring: [...vicEdge(8, -108, 114), [120, 12], [119, 3], [106, -8], [82, -8], [52, -6], [36, -16], [30, -38], [-6, -38], [-12, -16], [-28, -6], [-60, -7], [-90, -11], [-108, -7], [-115, 3], [-116, 12]], level: VL }],
  rivers: [{ n: 'the Zambezi River', p: VIC_RUN }, ...VIC_SIDE.map(P => ({ n: 'a side stream', p: P.map(([u, v], i) => [u, v, 11, VT - 0.5 - 0.1 * i, i > 6 ? 0.4 : 0]) }))],
  top(u, v, h) {
    const d = vicD(u, v), side = min(vicTL(u, v), vicTR(u, v)) + 2.5 * noise(u / 14, v / 14, 901), up = VU + 1.7 + 0.9 * G(u, v, 902) + 3 * smooth(150, 300, hypot(u, v - 60)) * (0.6 + 0.5 * noise(u / 90, v / 90, 903)) - 10 * vicFront(u, v);
    let q = mix(up, VT + 0.8 + 0.8 * G(u, v, 904), smooth(0, 9, -side)); const e = vicPool(u, v); if (e < 14) q = min(q, VU + 0.5 + 1.2 * smooth(1, 12, e));
    if (vicDeck(u, v) < 7) q = min(q, VU + 1.4); if (abs(u - 3) < 116 && d > -9 && d < 4) q = min(q, VU + 0.12);   // the sill the water runs over
    const back = abs(u - 3) < 118 && d < 14, g = min(vicCrack(u, v), vicRun(u, v) - 1) + (back ? 0 : 1.8 * noise(u / 9, v / 9, 905)); if (g < 16) { const H = q - VL; q = min(q, g < 0 ? VL - 1 : VL + 0.4 + H * (back ? smooth(-0.8, 3.6, g) : 0.12 * smooth(-1, 1, g) + 0.56 * smooth(0, 5, g) + 0.32 * smooth(6.5, 11.5, g))); }
    for (const [a, b, r] of VIC_ISLES) { const k = near(u, v, a, b); if (k < r) q = max(q, VU + 0.3 + (r > 7 ? 1.6 : 0.8) * smooth(r, r - 5, k)); }
    return mix(q, h, VIC_PASS(u, v));
  },
  look(u, v, o) {
    bare(o); const e = vicPool(u, v), g = min(vicCrack(u, v), vicRun(u, v)), t = min(vicTL(u, v), vicTR(u, v)); o.rock = 0.0; o.tone = 0.5; o.water = 'deep'; o.w = e < 4 ? 0.35 : 0; if (e > 6 && (g < 60 || t < 6)) { o.water = 'green'; o.w = 0.85; }
    const wet = max(smooth(26, 4, abs(e)), smooth(34, 8, g), smooth(10, 0, t)); o.col = tone(tone(STRAW, GOLD, 0.5 + 0.7 * noise(u / 52, v / 52, 906)), MEADOW, wet * (0.7 + 0.3 * noise(u / 15, v / 15, 907)));
    if (e < 7 && e > -30) o.col = tone(SAND, MEADOW, 0.55); for (const [a, b, r] of VIC_ISLES) if (near(u, v, a, b) < r + 1) o.col = near(u, v, a, b) > r - 0.5 ? SAND : tone([0.38, 0.52, 0.24], [0.56, 0.58, 0.28], 0.5 + 0.9 * noise(u / 19, v / 19, 915));
    if (t < 0) { o.col = tone([0.42, 0.50, 0.26], [0.62, 0.60, 0.34], 0.5 + 0.9 * noise(u / 19, v / 19, 915)); if (min(vicSide[0](u, v), vicSide[1](u, v)) < 9) { o.water = 'calm'; o.w = 1; } }
    if (g < 15 || t < 4 && t > -13 && e > 20) paint(o, 'basalt', 1); else if (near(u, v, VIC_HOTEL[0] + 5, VIC_HOTEL[1] - 18) < 25) paint(o, 'lawn', 0.9);
  },
  falls: [{ lip: VIC_LIP(-113, 119), back: 7.5, ahead: 12.5, mist: 1.5, full: true }, ...[[-84, 22, 13, 2.6, 12], [-46, 29, 18, 3.8, 16], [-14, 31, 25, 5.4, 18], [22, 31, 25, 5.4, 18], [54, 29, 18, 3.8, 16], [90, 22, 13, 2.6, 12], [12, 8, 15, 3.6, 14]].map(([u, v, h, size, w]) => ({ steam: [u, v], h, size, w })),
    { p: [[-39, -122], [-30, -122], [-18, -121], [-6, -120]], w: 3.2, mist: 0.5 }, { p: [[51, -128], [44, -128], [34, -127], [26, -126]], w: 3.2, mist: 0.5 }],
  build({ set, up, r }) {
    const [bu, bv, bt] = VIC_BRIDGE; set('vic_bridge', bu, bv, bt, { h: VU + 2.0 - 34, sink: 0, size: 1, room: 0 }); const c = Math.cos(bt * RAD), s = Math.sin(bt * RAD); set('vic_loco', bu + 6 * c, bv + 6 * s, bt + 180, { h: VU + 2.05, sink: 0, size: 1, room: 0 });
    for (const [u, k, z, t] of [[-120, 'vic_head_a', 1.12, 30], [126, 'vic_head_a', 1.12, 150]]) set(k, u, vLip(u) - 0.5, t, { h: VU + 2.4 - 34.4 * z, sink: 0, size: z, room: 0 });   // rock stands only at both ends of the lip
    set('vic_hotel', ...VIC_HOTEL, { sink: 0.3, size: 1.25 }); for (let i = 0; i < 9; i++) set('tree_bush_rock', VIC_HOTEL[0] - 24 + 6.6 * i, VIC_HOTEL[1] - 34 - 2.6 * i, 40 * i, { size: 0.55 });
    set('mlw_steamer', 14, 186, 20, { h: 'water', sink: 0, size: 0.55 }); set('canoe', -58, 120, 60, { h: 'water', sink: 0, size: 1.3 });
  },
  paths: VIC_RAIL.map(p => ({ p, w: 4.4, kind: 'rail', lay: true })),
  trees: [...wood(VIC_ISLES, ['tree_oak', 'tree_rainforest', 'tree_oak', 'tree_bush_rock', 'tree_palm'], 6.5, 0.5, 0.85), ...belt(VIC_POOL, ['tree_oak', 'tree_rainforest', 'tree_bush_rock'], 9, 3, 0.5, 0.85, (u, v) => vicD(u, v) > -14 && abs(u - 3) < 124 || vicRail.some(f => f(u, v) < 6)), ...spot(['tree_baobab_tall', 'tree_baobab'], [[-222, 8, 1.35], [-228, -20, 1.5], [-208, 48, 1.2], [-190, 66, 1.0], [206, 34, 1.3], [222, 62, 1.7], [238, 46, 1.2], [236, -24, 1.6], [208, 98, 1.0], [-250, 60, 1.2], [260, 90, 1.2]]), ...spot(['tree_thorn'], [[-206, 24], [204, 14], [250, 30], [-182, 88], [-216, 100], [202, 140], [214, 160], [-140, 0], [226, 110], [270, -40], [-262, 10], [-240, 130]], 1.1, 1.7)],
  plant: [
    [9500, (u, v, h, rise, w) => {
      if (rise > 0.6 || vicPool(u, v) < 12 || vicDeck(u, v) < 8 || vicRail.some(f => f(u, v) < 5) || near(u, v, VIC_HOTEL[0], VIC_HOTEL[1] - 8) < 34) return null; if (vicFront(u, v) > 0.2 && vicCrack(u, v) > 5 && vicCrack(u, v) < 30 && vicRun(u, v) > 10) return w < 0.5 ? ['tree_bush_rock', 0.45 + 0.4 * step(w * 97)] : w < 0.62 && vicCrack(u, v) > 17 ? ['tree_oak', 0.4] : null; const k = vicWood(u, v); if (k) return w < 0.85 * k ? [w < 0.30 ? 'tree_oak' : w < 0.55 ? 'tree_bush_rock' : 'tree_rainforest', 0.45 + 0.5 * step(w * 97)] : null;
      if (min(vicTL(u, v), vicTR(u, v)) < -4) return vicSide[0](u, v) < 3 || vicSide[1](u, v) < 3 ? null : pick(w, [[0.12 + 0.40 * smooth(-0.25, 0.25, noise(u / 26, v / 26, 913)), ['tree_oak', 0.5 + 0.4 * step(w * 31)]], [0.22, ['tree_bush_rock', 1.0]], [0.10, 'tree_tussock']]);
      return pick(w, [[0.012, ['tree_thorn', 1]], [0.02, ['tree_bush_rock', 0.8]], [0.06, 'tree_tussock']]);
    }],
  ],
  fly: [
    { name: 'up the gorge and under the railway bridge', kind: 'under', sea: true, way: [[120, -400, 60], [104, -330, 47], [92, -262, 32], [62, -222, 22], [34, -184, 17], [18, -140, 16], [13, -96, 17], [12, -54, 20], [11, -18, 32], [6, 30, 54], [0, 84, 66], [-6, 160, 70]], room: 12 },
    { name: 'along the falls', kind: 'through', sea: true, way: [[-250, -76, 88], [-190, -56, 76], [-142, -27, 62], [-100, 0, 45], [-60, 12, 33], [-20, 16, 27], [22, 16, 27], [64, 12, 33], [104, 0, 45], [146, -27, 62], [196, -60, 76], [256, -94, 88]], room: 12 },
  ],
};

// ---- Kariba: a bowed white dam between red rocks, five arcs of water, the great lake behind. The lake lies 28 m up and ends inside; the world's Zambezi runs round it on the right.
const KU = 28, KL = 0.9, KD = [10, -76.5], kabAt = (g, r) => [KD[0] + r * Math.sin(g * RAD), KD[1] + r * Math.cos(g * RAD)], kabRho = (u, v) => hypot(u - KD[0], v - KD[1]);
const KAB_LAKE = [...Array.from({ length: 13 }, (_, i) => kabAt(-60 + 10 * i, 111)), [112, 2], [116, 20], [134, 34], [150, 60], [146, 84], [176, 96], [204, 126], [196, 158], [214, 196], [188, 240], [140, 262], [104, 252], [66, 284], [10, 296], [-40, 280], [-86, 290], [-136, 262], [-168, 222], [-160, 180], [-190, 150], [-176, 112], [-138, 100], [-132, 72], [-106, 58], [-100, 32], [-96, 8]], kabLake = ringAt(KAB_LAKE);
const KAB_ISLES = [[-4, 74, 30, 13], [22, 66, 22, 7], [-62, 142, 19, 7], [-40, 134, 12, 4], [30, 160, 24, 9], [54, 150, 17, 5], [4, 172, 15, 5], [92, 190, 16, 7], [70, 214, 20, 9], [-14, 230, 18, 7]];
const KAB_POOL = [[-46, -44], [-50, -20], kabAt(-38, 98), kabAt(-25, 101), kabAt(-12, 101), kabAt(0, 101), kabAt(12, 101), kabAt(25, 101), kabAt(38, 98), [70, -20], [66, -44], [66, -62], [74, -96], [70, -128], [50, -154], [30, -172], [18, -186], [-2, -186], [-14, -170], [-34, -152], [-52, -128], [-56, -96], [-48, -62]], kabPool = outline(KAB_POOL);
const KAB_RUN = [[8, -160, 40, KL, 0.6], [8, -188, 30, KL, 0.3], [2, -218, 24, KL, 0], [6, -250, 22, KL, 0], [22, -290, 22, KL, 0], [22, -322, 22, KL, 0], [6, -346, 24, KL, 0], [-20, -366, 24, KL, 0], [-46, -384, 22, KL, 0]], kabRun = way(KAB_RUN.map(q => [q[0], q[1], q[2] / 2]));
const KAB_ROADS = [[[-84, -28], [-104, -36], [-132, -42], [-160, -40], [-196, -30], [-240, -36], [-300, -60], [-380, -80]], [[104, -28], [124, -36], [152, -40], [184, -30], [222, -32], [270, -56], [320, -70], [390, -80]]], kabRoads = KAB_ROADS.map(P => way(P)), KAB_REDS = [[-128, -64, 42, 14], [-104, -106, 26, 14], [-190, -86, 32, 15], [134, -76, 44, 17], [178, -108, 36, 16], [112, -120, 24, 13], [-150, 12, 26, 10], [190, 4, 30, 11], [-230, -40, 24, 10], [236, -50, 26, 12]];
const kabHills = (u, v) => max(0, lump(u, v, -206, 60, 80, 70, 24), lump(u, v, -160, 14, 46, 32, 9), lump(u, v, -230, 160, 70, 80, 26), lump(u, v, -200, 262, 80, 60, 24), lump(u, v, 210, 48, 64, 46, 20), lump(u, v, 258, 120, 60, 76, 26), lump(u, v, 254, 222, 70, 70, 26), lump(u, v, 176, 306, 80, 46, 24), lump(u, v, 60, 334, 90, 44, 24), lump(u, v, -70, 336, 90, 44, 25), lump(u, v, -246, -30, 60, 50, 14), lump(u, v, 262, 10, 60, 50, 16));
const KARIBA = {
  id: 'kariba', pic: 'af-geo-kariba', name: 'the Kariba dam', at: [-16.5, 28.8], bearing: 230, rim: [[0, 90, 300], [0, -70, 250]], fade: 95, wob: 0.1, wild: 0, dry: [[-5, 77, 319], [0, -70, 283]], noLake: [[5, 415, 90]], meet: false, alone: 600, kind: 1, bend: roundIt(352, 88, -78, [0, 46], { 'the Kafue River': [16, -30, 0.33, 0.81] }, q => 32 * smooth(-20, -60, q) - 7 * smooth(50, 60, q)),
  lakes: [{ n: 'Lake Kariba', ring: KAB_LAKE, level: KU, round: false, isles: KAB_ISLES.map(q => q.slice(0, 3)) }, { n: 'the Zambezi River', ring: KAB_POOL, level: KL }], rivers: [{ n: 'the Zambezi River', p: KAB_RUN }],
  top(u, v, h) {
    const e = kabLake(u, v), up = KU + 3.4 + 1.6 * G(u, v, 921) + kabHills(u, v) * (0.85 + 0.25 * noise(u / 24, v / 24, 922)) * smooth(0, 26, e); let q = e < 26 ? mix(KU + 0.5, up, smooth(2, 24, e)) : up;
    if (v < 40 && kabRho(u, v) < 122) { const p = kabRho(u, v), a = Math.atan2(u - KD[0], v - KD[1]) / RAD; if (abs(a) < 43) q = min(q, p < 106.5 ? KL + 0.6 : p < 112.5 ? mix(KL + 0.6, KU - 1, clamp((p - 106.5) / 4, 0, 1)) : q); else if (abs(a) < 63 && p > 104) q = min(q, KU - 1 - 0.9 * max(0, 112 - p)); }
    const g = min(kabPool(u, v), kabRun(u, v) - 1) + 2.4 * noise(u / 12, v / 12, 923) + 0.8 * noise(u / 6, v / 7, 924), H = q - KL; if (g < 18) q = min(q, g < 0 ? KL - 1 : KL + 0.3 + H * (0.55 * smooth(-1, 5.5, g) + 0.45 * smooth(6.5, 12.5, g)));
    for (const [a, b, r, H] of KAB_ISLES) { const k = near(u, v, a, b); if (k < r) q = max(q, KU + 0.25 + 0.8 * smooth(r, r - 3, k) + H * (1 - (k / r) ** 2) ** 1.3 * (1 + 0.25 * noise(u / 9, v / 9, 925)) * smooth(r - 1, r - 5, k)); }
    return mix(q, h, KAB_PASS(u, v));
  },
  look(u, v, o) {
    bare(o); const e = kabLake(u, v), g = min(kabPool(u, v), kabRun(u, v)); o.col = tone(GOLD, OLIVE, 0.45 + 0.8 * noise(u / 30, v / 30, 926)); o.water = e < 6 ? 'deep' : 'churn'; o.w = e < 6 ? 0.8 : 1;
    if (e < 5) o.col = [0.93, 0.70, 0.48]; else for (const [a, b, x, y] of KAB_REDS) { const k = hypot((u - a) / x, (v - b) / y) + 0.35 * noise(u / 8, v / 8, 927); if (k < 1) o.col = tone(o.col, [0.86, 0.24, 0.12], smooth(1, 0.86, k)); }
    for (const [a, b, r] of KAB_ISLES) { const k = near(u, v, a, b); if (k < r + 3) o.col = k > r - 3 ? [0.93, 0.70, 0.48] : [0.42, 0.58, 0.24]; } if (g < 15 && e > 0) { o.col = g < 9 ? [0.44, 0.29, 0.23] : [0.52, 0.50, 0.26]; if (g < 13) paint(o, 'basalt', 1); }
  },
  falls: [...[-30, -15, 0, 15, 30].map((a, i) => ({ p: [kabAt(a, 100), kabAt(a, 84), kabAt(a * 0.94, 68), kabAt(a * 0.9, 48)], w: 3.3, jet: [KU + 2.6 - 28 + 18.2, 19, 2], mist: 0.6 })), ...[[-22, -36, 7, 2.6, 9], [-6, -32, 8, 2.8, 9], [10, -30, 9, 3.0, 9], [26, -32, 8, 2.8, 9], [42, -36, 7, 2.6, 9]].map(([u, v, h, size, w]) => ({ steam: [u, v], h, size, w }))],
  things: [['kab_dam', KD[0], KD[1] + 79.5, 0, { h: KU + 2.6 - 28, sink: 0, room: 0 }], ['kab_power', -45, -58, 70, { h: 6.4, sink: 0, size: 0.85, room: 0 }], ['kab_power', 65, -58, -70, { h: 6.4, sink: 0, size: 0.85, room: 0 }],
    ...[[-122, -22], [-158, -62], [-206, -96], [142, -20], [178, -62], [226, -98]].map(([u, v], i) => ['pylon', u, v, u < 0 ? 55 : 125, { size: 1.15 }]), ['houseboat_b', 104, 58, 30, { h: 'water', sink: 0, tint: '#ffffff' }], ['yacht', 60, 110, 200, { h: 'water', sink: 0, size: 0.8 }], ['houseboat_a', 128, 150, 110, { h: 'water', sink: 0 }], ['yacht', -100, 200, 20, { h: 'water', sink: 0, size: 0.8 }]],
  build({ set }) { [[-86, 96], [-80, 104], [-92, 110], [-60, 100], [-52, 92], [-48, 104], [-56, 108], [-30, 112], [66, 84], [72, 92], [84, 86], [92, 96], [100, 90], [112, 100], [120, 92], [60, 76], [-70, 70], [-34, 60], [78, 60], [84, 120], [96, 126], [-110, 130], [-104, 138], [130, 130]].forEach(([u, v], i) => set('trunk_dead', u, v, i * 77, { h: 'water', sink: 0.5, size: 0.9 + 0.5 * step(i), tint: '#b9a48c', room: 0.3 })); },
  paths: KAB_ROADS.map(p => ({ p, w: 6, kind: 'road', lay: true })),
  trees: [...wood(KAB_ISLES.map(q => [q[0], q[1], q[2] - 3]), ['tree_oak', 'tree_bush_rock'], 7, 0.45, 0.75), ...spot(['tree_baobab', 'tree_baobab_tall'], [[-116, -84, 1.05], [-142, -54, 1.0], [126, -66, 1.1], [140, -104, 1.25], [108, -40, 0.9], [-104, -52, 0.9], [-188, -60, 1.1], [196, -72, 1.1], [-134, -120, 1.2], [90, -140, 1.1]])],
  plant: [[6200, (u, v, h, rise, w) => {
    if (rise > 0.75 || kabRoads.some(f => f(u, v) < 6.5) || kabLake(u, v) < 5 || min(kabPool(u, v), kabRun(u, v)) < 13) return null;
    if (KAB_REDS.some(([a, b, x, y]) => hypot((u - a) / x, (v - b) / y) < 0.8)) return w < 0.05 ? ['tree_bush_rock', 0.8] : null; const k = v > 60 || v < -190 ? 0.06 : 0.42; return pick(w, [[0.30 * k, ['tree_oak', 0.45 + 0.35 * step(w * 57)]], [0.42 * k, ['tree_acacia', 0.5 + 0.4 * step(w * 33)]], [0.28 * k, ['tree_bush_rock', 0.8]], [0.05, 'tree_tussock']]);
  }]],
  fly: [
    { name: 'over the dam, down between the jets of water and out of the gorge', kind: 'over', sea: true, way: [[37.3, 317.2, 69.9], [30.6, 248.5, 58.5], [25.7, 158.2, 60.8], [19.6, 89, 58.1], [11.6, 48.5, 47.5], [7.1, 25.1, 52.3], [8.6, -1.5, 35.5], [9, -45.6, 28.8], [7.8, -81.3, 17.5], [6.3, -134.5, 20.1], [0.5, -181.8, 31.3], [6.6, -241.5, 42.5], [30.6, -311.5, 58.5]], room: 10 },
    { name: 'over the dam and between the islands of the lake', kind: 'over', sea: true, way: [[14.2, -328.5, 67.1], [11.4, -241.6, 58.2], [7.7, -178.7, 46.9], [10.3, -108.3, 53.1], [3.2, -36.6, 50.2], [11.7, 31.3, 46.9], [42.8, 88.3, 52.6], [62.4, 116.6, 47.5], [82.9, 146.3, 46.9], [109.1, 200.1, 51.9], [167.4, 257, 63.1], [225.2, 294.4, 78.2]], room: 12 },
  ],
};

// ---- Great Zimbabwe: the great ring of grey stone in golden grass, its tower, low walls all round, the boulder gate, the ruin and the giant round boulders on the hill.
const ZH = 13, ZIM_RING = [24, -72], zimR = (u, v) => hypot((u - ZIM_RING[0]) / 60, (v - ZIM_RING[1]) / 45);
const ZIM_LAKE = [[-290, 40], [-250, 10], [-205, -4], [-168, -8], [-128, -4], [-112, 14], [-92, 34], [-72, 60], [-84, 84], [-124, 88], [-150, 106], [-196, 116], [-240, 104], [-280, 84]], zimLake = outline(ZIM_LAKE);
const ZIM_TREES = [[-70, -20], [-135, -38], [-130, -80, 1.15], [-36, 25], [-52, -88, 1.2], [-50, -62, 1.2], [-42, -121, 1.05], [-19, -133, 1.1], [-24, -10], [8, -6, 0.8], [96, -52], [101, -64], [46, -138, 1.35], [66, -130, 1.15], [129, -66], [-70, -140, 1.2], [-104, -110], [96, -111, 1.1], [149, -28], [128, -96], [-140, -100, 1.1], [104, -140, 1.2], [-166, -60], [-190, -110], [168, -70], [190, -30], [150, -120], [-60, 40], [-20, 60], [-150, 140, 0.9]];
const ZIM_GOLD = [[-3, -82, 0.8], [38, -69, 0.65], [74, -102, 0.95], [58, -20, 0.7], [66, -8, 0.8], [-150, -76], [120, -50, 0.8], [186, -90]];
const ZIM_ROCKS = [[70, 60, 'd', 1.5, 0], [54, 74, 'a', 2.2, 40], [88, 50, 'c', 1.5, 80], [104, 34, 'c', 1.7, 200], [120, 22, 'b', 1.8, 120], [134, 40, 'c', 1.4, 300], [98, 8, 'a', 2.6, 30], [112, 0, 'c', 1.15, 150], [126, 4, 'a', 2.0, 100], [142, 14, 'b', 1.5, 60], [156, 28, 'a', 1.8, 10], [40, 62, 'b', 1.3, 170], [24, 58, 'a', 1.6, 220], [10, 50, 'b', 1.0, 80], [-4, 46, 'a', 1.1, 20], [170, 4, 'b', 1.2, 200], [92, -12, 'a', 1.3, 70], [104, -22, 'b', 0.9, 160], [120, -20, 'a', 1.1, 240], [138, -10, 'b', 1.0, 280], [60, 40, 'b', 1.0, 90], [82, 26, 'a', 1.7, 130], [178, 40, 'c', 1.0, 90], [110, 62, 'b', 1.6, 20], [0, 16, 'a', 0.6, 0]];
ZIM_ROCKS.push([84, 40, 'c', 1.9, 30], [100, 58, 'c', 1.8, 130], [118, 48, 'c', 1.9, 220], [74, 34, 'b', 1.9, 10], [146, 30, 'c', 1.5, 60], [132, 56, 'b', 1.9, 0], [160, 8, 'c', 1.2, 0], [92, 70, 'd', 1.5, 40], [64, 66, 'c', 1.5, 100], [46, 72, 'a', 1.9, 0], [32, 66, 'b', 1.3, 60], [112, 14, 'a', 1.8, 10], [140, 0, 'b', 1.4, 90], [124, -6, 'a', 1.5, 0], [150, -14, 'a', 1.2, 0]);
for (const q of ZIM_ROCKS) if (q[1] > 6) q[3] *= 1.32;   // the great boulders behind and over the ruin
const zimHill = (u, v) => lump(u, v, 96, 40, 138, 84, 34, 1.25) + lump(u, v, 20, 24, 60, 44, 6) + lump(u, v, 118, 16, 50, 36, 5);
const ZIM_GROVE = ['tree_msasa', 'tree_msasa', 'tree_msasa'], ZIM_PATH = [[[-240, -170], [-180, -140], [-120, -128], [-92, -122], [-60, -146], [-10, -148], [30, -140], [54, -112], [96, -92], [128, -104], [180, -140], [240, -160]]];
const zimPath = ZIM_PATH.map(P => way(P));
const ZIMBABWE = {
  id: 'greatzimbabwe', pic: 'af-geo-greatzimbabwe', name: 'Great Zimbabwe', at: [-20.3, 30.9], bearing: 40, rim: [[0, 0, 250]], fade: 90, wob: 0.12, wild: 0, drain: true, alone: 420,
  lakes: [{ n: 'the lake', ring: ZIM_LAKE, level: 7 }],
  top(u, v, h) {
    const flat = smooth(1.55, 1.2, zimR(u, v)), e = zimLake(u, v); let q = ZH + (1.6 * G(u, v, 931) + 0.5 * noise(u / 12, v / 12, 932)) * (1 - flat) + zimHill(u, v) * (1 + 0.12 * noise(u / 16, v / 16, 933)); q -= 3.5 * smooth(-60, -150, u) + 2 * smooth(120, 220, -v);
    return e < 34 ? min(q, 7.4 + 7 * smooth(0, 34, e)) : q;
  },
  look(u, v, o) {
    bare(o); const n = noise(u / 34, v / 34, 934); o.col = tone([0.90, 0.73, 0.33], [0.84, 0.63, 0.27], 0.5 + 0.8 * n); if (n > 0.35) o.col = tone(o.col, [0.68, 0.66, 0.30], 0.6); if (zimLake(u, v) < 5) o.col = tone(STRAW, OLIVE, 0.4);
    if (zimR(u, v) < 0.98) o.col = [0.91, 0.80, 0.52]; if (near(u, v, 38, -124) < 17 + 3 * noise(u / 6, v / 6, 935)) o.col = [0.92, 0.78, 0.56];
  },
  things: [...['zim_ring', 'zim_ring_b', 'zim_core'].map(k => [k, ...ZIM_RING, 0, { h: ZH, sink: 0, size: 1.3, room: 0 }]), ['zim_long_a', -35, -107, 0, { sink: 0.3 }], ['zim_long_b', -36, -26, 0, { sink: 0.3 }], ['zim_long_c', -92, -40, 0, { sink: 0.3 }], ['zim_long_d', 88, -100, 0, { sink: 0.3 }], ['zim_wall_a', -20, 8, 170, { sink: 0.4 }], ['zim_wall_b', 118, -78, 70, { sink: 0.4 }],
    ['zim_hill', 34, 18, 4, { size: 1.75, h: 32, sink: 0 }], ['zim_wall_a', 74, 2, -14, { h: 32, sink: 0, size: 0.9 }], ['zim_wall_b', 60, 20, 10, { h: 38, sink: 0 }], ['zim_gate', -94, -64, 8, { h: 11.6, sink: 0, tint: '#f4f0f2', room: 0 }],
    ...[[27, -129, 'a'], [39, -122, 'b'], [50, -128, 'a'], [52, -115, 'b']].map(([u, v, k], i) => ['af_hut_' + k, u, v, 40 * i - 30, { size: 1.4 }]), ['afw_round_c', -72, -128, 30, { size: 0.62, tint: '#f4f0f2' }], ['afw_round_b', -120, -112, 200, { size: 0.55, tint: '#e4e2ea' }], ['afw_round_a', -122, -100, 0, { size: 0.6, tint: '#e4e2ea' }], ['afw_round_a', -60, 62, 0, { size: 0.9, tint: '#f4f0f2' }], ['afw_round_b', 140, -84, 0, { size: 0.6, tint: '#f4f0f2' }], ['afw_round_c', -170, -90, 100, { size: 0.8, tint: '#f4f0f2' }],
    ...ZIM_ROCKS.map(([u, v, k, s, t], i) => ['afw_round_' + k, u, v, t, { size: s, sink: 0.2 * s, tint: ['#f4f0f2', '#dcdae4', '#fff8f4'][i % 3], room: 1 }])],
  paths: ZIM_PATH.map(p => ({ p, w: 5, kind: 'dirt' })),
  trees: [...spot(['tree_msasa'], ZIM_TREES, 0.9, 1.15), ...spot(['tree_msasa_gold'], ZIM_GOLD, 0.9, 1.1), ...spot(['tree_aloe_b'], [[-77, -125, 3.0], [-39, -141, 2.2], [80, -121, 3.2], [98, -77, 2.8], [-124, -92, 2.4], [60, -140, 2.4], [-90, -140, 2.8], [112, -110, 2.8], [-20, -146, 2.0]]), ...spot(['tree_candelabra', 'tree_euphorbia'], [[-68, -28, 2.2], [100, -80, 1.9], [76, -112, 1.7], [-130, -56, 1.3], [150, -56, 1.3], [-84, -132, 1.2]])],
  plant: [[4600, (u, v, h, rise, w) => {
    if (zimLake(u, v) < 3 || zimR(u, v) < 1.08 || rise > 0.7 || zimPath[0](u, v) < 5 || near(u, v, 38, -124) < 17 || near(u, v, -94, -64) < 25) return null; const far = hypot(u, v + 60) > 150;
    return pick(w, [[far ? 0.022 : 0.003, ['tree_msasa', 0.8 + 0.4 * step(w * 997)]], [far ? 0.006 : 0.002, ['tree_msasa_gold', 0.85]], [0.02, 'tree_boulders'], [0.012, ['tree_bush_rock', 0.7]], [0.30, ['tree_tussock', 1.25]], [0.004, ['tree_aloe_b', 1.4]]]);
  }]],
  fly: [
    { name: 'round the great ring wall', sea: true, kind: 'round', way: [[20, -305.6, 51], [70.2, -228.1, 48], [110.3, -162.4, 43.4], [121.7, -94.7, 46.1], [95.3, -25.7, 52.9], [43.3, -0.7, 73.6], [-29.1, -19.5, 46.3], [-62.9, -62.1, 41.5], [-61.3, -110.9, 49.4], [-21.5, -158.9, 37.9], [43.9, -173.5, 43.2], [109.8, -173.1, 44.4], [187.3, -170, 52.8]], room: 12 },
    { name: 'through the boulder gate', kind: 'through', sea: true, way: [[-50, -300, 50], [-62, -230, 37], [-76, -166, 28], [-87.5, -110, 23], [-94, -64, 21.5], [-101, -18, 22.5], [-114, 40, 28], [-138, 100, 38], [-168, 160, 50]], room: 9 },
  ],
};

// ---- Lake Malawi: the deep blue lake between mountains, the stone chapel on its island, round boulders, a village on the beach.
const ML = 3, MLW_LAKE = [[-150, -14], [-122, -36], [-94, -54], [-57, -69], [-27, -78], [0, -81], [27, -80], [55, -75], [92, -60], [136, -34], [178, -4], [208, 44], [218, 104], [204, 166], [158, 226], [96, 270], [20, 312], [-60, 336], [-130, 344], [-196, 330], [-236, 300], [-258, 262], [-258, 220], [-236, 146], [-206, 84], [-182, 30]], mlwLake = outline(MLW_LAKE);
const MLW_ISLES = [[-10, 92, 27], [16, 96, 32], [44, 94, 32], [70, 96, 24], [-92, 126, 16], [-76, 122, 19], [-58, 124, 15]];
const MLW_PEAKS = [[-300, 50, 96, 52], [-330, 130, 110, 84], [-352, 230, 120, 96], [-318, 320, 116, 88], [-256, 380, 100, 70], [290, 60, 92, 62], [318, 140, 110, 92], [288, 226, 106, 86], [236, 304, 108, 84], [156, 356, 104, 76], [336, 10, 90, 52], [-340, -30, 90, 44], [66, 408, 100, 70], [-20, 400, 90, 84], [-120, 408, 96, 88], [40, 392, 80, 76]];
const peak = (u, v, [a, b, r, h], i) => { const x = u - a, y = v - b, d = hypot(x, y), q = Math.atan2(y, x); return d > r * 1.4 ? 0 : h * max(0, 1 - d / (r * (1 + 0.22 * Math.cos(5 * q + i * 1.7) + 0.10 * Math.cos(9 * q + i)))) ** 0.92; };
const mlwHills = (u, v) => { let q = 0; MLW_PEAKS.forEach((P, i) => { q = max(q, peak(u, v, P, i)); }); return q; };
const MLW_WAYS = [[[-330, -150], [-260, -132], [-190, -110], [-140, -92], [-100, -98], [-60, -101], [-20, -107], [20, -108], [60, -101], [104, -92], [150, -96], [210, -120], [300, -150]], [[2, -108], [-2, -130], [6, -160], [0, -200], [-20, -260], [-30, -350]]], mlwWays = MLW_WAYS.map(P => way(P));
const MLW_FIELDS = [[-46, -124, 28, 17, 6, 'soil'], [-14, -126, 17, 20, 4, 'greens'], [-78, -118, 24, 14, 12, 'greens'], [28, -124, 18, 16, -4, 'greens'], [58, -124, 22, 18, -10, 'soil'], [92, -120, 24, 16, -14, 'greens'], [-112, -124, 22, 18, 16, 'soil'], [-40, -150, 30, 18, 4, 'greens'], [34, -150, 28, 18, -3, 'soil']];
const mlwField = (u, v) => MLW_FIELDS.find(([a, b, w, d, t]) => { const c = Math.cos(t * RAD), s = Math.sin(t * RAD), x = u - a, y = v - b; return abs(x * c + y * s) < w / 2 && abs(-x * s + y * c) < d / 2; });
const MLW_HUTS = [[-53, -92, 10], [-39, -89, 200], [-68, -91, -8], [-84, -80, 30], [-92, -88, 60], [-16, -97, 4], [5, -98, 184], [-30, -99, 12], [35, -96, -6], [52, -93, 170], [66, -89, -20], [96, -82, 200], [106, -88, -30], [118, -84, 160], [82, -84, -14], [-74, -103, 100], [20, -118, 90], [74, -106, 12], [-104, -106, 20], [120, -100, 0], [-128, -84, 50], [138, -78, 140]];
const MALAWI = {
  id: 'malawi', pic: 'af-nat-malawi', name: 'Lake Malawi', at: [-12, 34.4], bearing: 15, rim: [[0, 60, 370], [0, 330, 280]], fade: 90, wob: 0.1, wild: 0, drain: true, noLake: true, alone: 520,
  lakes: [{ n: 'Lake Malawi', ring: MLW_LAKE, level: ML, isles: MLW_ISLES }],
  top(u, v, h) {
    const e = mlwLake(u, v); let q = e < 13 ? ML + 0.25 + 1.5 * smooth(0, 13, e) : ML + 1.75 + 2.2 * smooth(13, 60, e) + 1.2 * G(u, v, 941) * smooth(20, 60, e); q += mlwHills(u, v) * smooth(4, 70, e) * (1 + 0.10 * noise(u / 13, v / 13, 942)); q += 3 * smooth(140, 260, -v);
    q = max(q, ML + 14 * smooth(17, 9, hypot((u + 214) / 1.1, (v - 52) / 1.3)) * smooth(-1, 4, e)); for (const [a, b, r] of MLW_ISLES) { const k = near(u, v, a, b); if (k < r) q = max(q, ML + 0.25 + 2.6 * smooth(r, r - 13, k)); } return q;
  },
  look(u, v, o) {
    bare(o); o.biome = 'meadow'; const e = mlwLake(u, v), m = mlwHills(u, v) * smooth(4, 70, e), wet = 0.5 + 0.8 * noise(u / 26, v / 26, 943); o.col = tone([0.46, 0.62, 0.26], [0.60, 0.70, 0.32], wet); if (m > 5) { o.col = tone(o.col, tone([0.36, 0.50, 0.50], [0.44, 0.54, 0.56], 0.5 + noise(u / 16, v / 16, 946)), smooth(5, 20, m)); if (m > 16) paint(o, 'greywall', 0.25); } o.water = 'deep'; o.w = 0.75 * smooth(-14, -40, e);
    if (e < 11 + 2 * noise(u / 12, v / 12, 944) && !(u < -190 && v > 20)) o.col = SAND; else if (v < -40 && e < 62 && abs(u) < 160 && wet < 1.25) o.col = tone([0.80, 0.46, 0.28], [0.86, 0.60, 0.38], wet); const f = mlwField(u, v); if (f) paint(o, f[5], 1);
    for (const [a, b, r] of MLW_ISLES) { const k = near(u, v, a, b); if (k < r + 2 && e < 0) o.col = k > r - 4 ? SAND : [0.50, 0.68, 0.28]; }
  },
  falls: [{ p: [[-214, 50], [-206, 47], [-198, 44], [-188, 40]], w: 3.6, mist: 0.7 }],
  build({ set, r }) {
    set('mlw_chapel', 32, 84, -68, { size: 1.9 }); for (const [k, u, v, t, s, c] of [['d', 2, 104, 40, 1.9, '#cfdcc0'], ['c', -8, 100, 40, 2.0, '#cfdcc0'], ['b', -24, 88, 10, 1.3, '#c4d2ba'], ['a', -8, 78, 0, 1.1, '#dbe3cf'], ['a', 14, 72, 60, 0.9, '#c4d2ba'], ['b', 34, 68, 80, 0.7, '#dbe3cf'], ['c', -76, 124, 100, 1.5, '#cfdcc0'], ['c', -91, 126, 220, 1.1, '#c4d2ba'], ['b', -59, 124, 20, 1.1, '#dbe3cf'], ['a', -92, 118, 20, 0.7, '#dbe3cf'], ['c', 176, 14, 0, 0.85, '#cfdcc0'], ['b', 186, 28, 90, 0.9, '#c4d2ba'], ['a', 164, 2, 0, 0.8, '#dbe3cf'], ['c', -172, 24, 0, 1.0, '#cfdcc0'], ['b', -164, 10, 50, 1.0, '#c4d2ba'], ['a', -152, -2, 0, 0.9, '#dbe3cf'], ['c', -190, 62, 60, 1.2, '#c4d2ba']]) set('afw_round_' + k, u, v, t, { size: s, sink: 0.8 * s, tint: c, room: 0.5 });
    [[-16, -46, 1], [-30, -50, 0.7], [-44, -50, 0.8], [2, -44, 0.6], [17, -41, 1.1], [30, -44, 0.8], [42, -36, 0.7], [-6, -56, 0.7], [10, -54, 0.6], [24, -56, 0.8], [-24, -60, 0.8], [52, -48, 0.6], [-56, -44, 0.6], [36, -58, 0.5], [130, -8, 0.7], [150, 16, 0.6], [138, 22, 0.6]].forEach(([u, v, s], i) => set('afw_round_a', u, v, i * 67, { size: [0.95 * s, 0.11, 0.95 * s], h: ML - 0.5, sink: 0, tint: i % 2 ? '#8fe6f0' : '#74d2e4', room: 0 }));
    for (const [u, v, t] of MLW_HUTS) set(r() < 0.75 ? 'bao_hut' : 'af_hut_b', u, v, t, { size: 1.4 + 0.2 * r(), sink: 0.15 }); for (const [u, v, t] of [[-34, -84, 4], [-24, -86, 2], [-13, -88, 0], [-2, -89, 0], [9, -89, 0], [-22, -90, 2], [-10, -92, 0], [66, -80, -14], [76, -76, -18], [88, -73, -24], [98, -68, -28], [-62, -80, 18]]) set('mlw_rack', u, v, t, { size: 0.85, room: 0 });
    [[-61, -58, 40, 'a', 1.15], [-30, -66, 60, 'b', 1], [46, -64, -50, 'a', 1], [60, -60, 130, 'b', 0.95], [-36, -69, 55, 0, 1.3], [40, -70, 110, 0, 1.3], [66, -66, 130, 0, 1.3], [26, -76, 100, 0, 1.2], [120, 60, 20, 'b', 1.1], [-10, 20, 160, 'a', 1.1]].forEach(([u, v, t, k, s]) => set(k ? 'mlw_sail_' + k : 'canoe', u, v, t, { h: 'water', sink: 0, size: s, room: 0 }));
    set('mlw_steamer', -112, -14, 24, { h: 'water', sink: 0 }); set('walk_deck', -132, -22, 24, { h: ML + 0.9, sink: 0, room: 0 }); set('walk_deck', -140.6, -26, 24, { h: ML + 0.9, sink: 0, room: 0 }); for (const [u, v, s] of [[-170, 262, 1.7], [-138, 240, 1.9], [-112, 232, 1.8]]) set('mlw_flies', u, v, u, { h: 'water', sink: 0, size: s, room: 0 });
    for (const [a, b, w, d, t, k] of MLW_FIELDS) { const c = Math.cos(t * RAD), s = Math.sin(t * RAD); if (k === 'soil') for (let x = -w / 2 + 2; x < w / 2 - 1; x += 3.2) for (let y = -d / 2 + 1.6; y < d / 2 - 1; y += 3) set('tree_fern', a + x * c - y * s, b + x * s + y * c, 90 * r(), { size: 0.6 + 0.2 * r(), tint: '#8fc060', room: 0 }); for (let x = -w / 2; x < w / 2; x += 5.1) for (const y of [-d / 2 - 0.6, d / 2 + 0.6]) set('fence', a + (x + 2.5) * c - y * s, b + (x + 2.5) * s + y * c, t, { size: 0.9, room: 0 }); }
  },
  paths: MLW_WAYS.map(p => ({ p, w: 3.4, kind: 'dirt' })),
  trees: [...wood(MLW_ISLES, ['tree_oak', 'tree_rainforest', 'tree_bush_rock', 'tree_palm'], 7, 0.55, 0.9, (u, v) => near(u, v, 32, 80) < 14 || hypot(u + 2, v - 100) < 12), ...spot(['tree_rainforest', 'tree_oak', 'tree_rainforest'], [[-92, -104, 1.3], [-80, -112, 1.4], [-66, -110, 1.1], [-118, -88, 1.4], [-128, -72, 1.2], [70, -112, 1.4], [94, -104, 1.3], [106, -88, 1.2], [118, -76, 1.3], [44, -112, 1.0], [-34, -112, 0.9], [8, -114, 1.0], [130, -56, 1.2], [-138, -56, 1.2], [-52, -108, 1.0], [82, -118, 1.2]]), ...spot(['tree_baobab_tall', 'tree_baobab'], [[-104, -96, 2.2], [84, -97, 2.1], [132, -66, 1.4], [-148, -48, 1.4], [72, 92, 1.45], [62, 106, 1.2], [84, 98, 0.9], [150, -90, 1.4], [-176, -40, 1.2]]), ...spot(['tree_palm', 'tree_oka_palm_b'], [[-88, -56, 0.85], [-50, -114, 1.3], [-16, -118, 1.15], [14, -122, 1.4], [44, -106, 1.1], [106, -98, 1.2], [-74, -104, 0.9], [2, -104, 0.8], [62, -112, 0.9], [112, -56, 0.8], [-110, -58, 0.8], [-30, -140, 1.2], [70, -142, 1.3]])],
  plant: [
    [7200, (u, v, h, rise, w) => {
      if (v < -100 && v > -170 && abs(u) < 150 && !mlwWays.some(f => f(u, v) < 6) && !mlwField(u, v) && !MLW_HUTS.some(q => near(u, v, q[0], q[1]) < 9)) return w < 0.42 ? [w < 0.2 ? 'tree_rainforest' : w < 0.32 ? 'tree_oak' : 'tree_banana', 0.7 + 0.5 * step(w * 131)] : null;
      const e = mlwLake(u, v); if (e < 12 || rise > 0.9 || mlwWays.some(f => f(u, v) < 4.5) || mlwField(u, v)) return null; const near_ = v < -40 && e < 40 && abs(u) < 130, k = near_ ? 0.16 : 0.34 + 0.35 * noise(u / 30, v / 30, 945);
      if (mlwHills(u, v) > 12) return w < 0.05 ? ['tree_bush_rock', 0.8] : null; return w < k ? [w < 0.42 * k ? 'tree_rainforest' : w < 0.7 * k ? 'tree_oak' : w < 0.9 * k ? 'tree_bush_rock' : 'tree_palm', 0.6 + 0.45 * step(w * 131)] : null;
    }],
  ],
  fly: [
    { name: 'between the boulder islands, past the chapel', sea: true, kind: 'between', way: [[61.9, -324, 66.6], [39.8, -239, 59.4], [13.8, -151.4, 52.3], [-11.2, -82.9, 41.4], [-26.2, -9, 28], [-44.9, 54.7, 29.1], [-37.5, 120.6, 28.7], [-7.8, 177, 27], [47, 206.6, 36.7], [107, 190.6, 38.7], [140.7, 130.5, 34.2], [126.3, 57, 23.4], [107.4, -14.8, 38.6], [76.9, -94.6, 52.9], [73.4, -176, 68.1]], room: 12 },
  ],
};

// ---- The Tsingy: a round massif of silver needles in a loop of brown river, a pointed arch with a stream through its middle, a rope bridge, small trees on the tips, red dry land with baobabs outside.
const TZ = 12.5, TSY_ISLE = [[-150, 24], [-138, -28], [-108, -56], [-66, -74], [-22, -84], [20, -85], [62, -78], [100, -60], [134, -30], [152, 20], [148, 78], [116, 130], [56, 158], [-20, 162], [-92, 140], [-138, 88]], tsyIsle = outline(TSY_ISLE);
const TSY_RIVER = [[158, 176, 16, 5.2, 0.1], [186, 132, 22, 5.0, 0.1], [186, 70, 24, 4.8, 0], [178, 14, 24, 4.6, 0], [154, -40, 24, 4.4, 0], [113, -78, 24, 4.2, 0], [57, -101, 24, 4.0, 0], [-2, -107, 24, 3.8, 0], [-59, -99, 24, 3.6, 0], [-109, -78, 24, 3.4, 0], [-151, -42, 24, 3.2, 0], [-178, 12, 25, 2.8, 0], [-186, 76, 26, 2.0, 0.1], [-214, 128, 24, 0.6, 0.3], [-262, 160, 24, -1.2, 0.3], [-300, 176, 26, -1.6, 0]], tsyRiver = way(TSY_RIVER.map(q => [q[0], q[1], q[2] / 2]));
const TSY_STREAM = [[8, 146, 6, TZ - 0.4, 0], [2, 100, 7, TZ - 0.7, 0], [8, 56, 7.5, TZ - 0.9, 0], [6, 14, 8, TZ - 1.1, 0], [3, -24, 8, TZ - 1.3, 0], [12, -56, 8, TZ - 1.6, 0], [16, -76, 9, TZ - 2.4, 0.5], [18, -98, 11, 3.9, 0.6]], tsyStream = way(TSY_STREAM.map(q => [q[0], q[1], q[2] / 2]));
const TSY_ROCKS = [[-36, -50, 'c', 0, 1.0], [-64, -46, 'c', 12, 1.05], [-92, -32, 'c', 24, 1.05], [-114, -10, 'd', 40, 1.1], [44, -52, 'c', -4, 0.95], [70, -46, 'c', -14, 1.05], [96, -32, 'c', -26, 1.05], [118, -10, 'd', 0, 1.1], [-52, -24, 'a', 5, 0.95], [-78, -12, 'a', 20, 1.0], [-102, 8, 'a', 40, 1.0], [60, -24, 'a', -5, 0.95], [86, -12, 'a', -20, 1.0], [108, 10, 'a', -40, 1.0],
  [-36, 6, 'b', 0, 1.0], [-60, 8, 'b', 60, 1.0], [-84, 22, 'b', 130, 0.95], [-108, 36, 'c', 80, 1.1], [44, 6, 'b', 190, 1.0], [68, 8, 'b', 250, 1.0], [92, 22, 'b', 20, 0.95], [114, 38, 'c', 100, 1.1], [-26, 36, 'b', 80, 1.1], [-50, 36, 'b', 160, 1.2], [-74, 46, 'b', 220, 1.05], [-98, 62, 'a', 60, 1.0], [40, 36, 'b', 300, 1.12], [66, 36, 'b', 40, 1.2], [90, 48, 'b', 100, 1.05], [108, 66, 'a', 110, 1.0],
  [-24, 66, 'b', 20, 1.2], [-50, 68, 'a', 0, 1.2], [-76, 78, 'a', 30, 1.1], [-98, 92, 'c', 60, 1.0], [40, 66, 'b', 140, 1.2], [66, 68, 'a', 200, 1.2], [92, 80, 'a', -30, 1.05], [-28, 98, 'a', 90, 1.1], [-56, 104, 'a', 10, 1.05], [-82, 114, 'c', 20, 1.0], [40, 98, 'a', 80, 1.1], [66, 104, 'a', 190, 1.0], [90, 110, 'c', -40, 1.0], [-34, 128, 'c', 0, 1.0], [44, 126, 'c', 10, 1.0], [-120, 66, 'd', 60, 1.2], [128, 60, 'd', 80, 1.1]];
const TSY_ISLE_PLANTS = [['tree_jungle', 0.45], ['tree_fern', 1.0], ['tree_palm', 0.5], ['tree_bush_rock', 0.9], ['tree_banana', 0.8], ['tree_rainforest', 0.45]];
const TSINGY = {
  id: 'tsingy', pic: 'af-nat-tsingy', name: 'the Tsingy', at: [-18.3, 45.1], bearing: 30, rim: [[0, 20, 222]], fade: 60, wob: 0.1, wild: 0, drain: true, alone: 400, noLake: true, kind: 1,
  rivers: [{ n: 'a brown river', p: TSY_RIVER }, { n: 'a stream', p: TSY_STREAM }],
  top(u, v, h) {
    const e = tsyIsle(u, v), r = tsyRiver(u, v), l = abs(tsyStream(u, v)); let q = e < 0 ? TZ + 7 * smooth(-22, -90, e) * smooth(10, 34, l) : TZ + 0.6 + 1.2 * G(u, v, 951) + 2.5 * smooth(60, 160, r);
    if (e < 0 && tsyStream(u, v) < 8) q = min(q, TZ + 0.25); return r < 9 ? min(q, TZ - 7.6 + 8.2 * smooth(1.0, 6.0, r)) : q;
  },
  look(u, v, o) {
    bare(o); const e = tsyIsle(u, v), r = tsyRiver(u, v), n = noise(u / 22, v / 22, 952); if (e < 0) { o.col = e > -7 ? [0.86, 0.72, 0.46] : e > -26 ? [0.42, 0.60, 0.26] : tone([0.42, 0.58, 0.27], [0.60, 0.62, 0.62], smooth(-24, -44, e)); if (tsyStream(u, v) < 9) { o.col = [0.34, 0.50, 0.24]; o.water = 'calm'; o.w = 1; return; } }
    else o.col = tone([0.84, 0.47, 0.25], [0.88, 0.60, 0.34], 0.5 + 0.9 * n); if (r < 8.5 && r > -2) paint(o, 'clay', 0.9); o.water = 'silt'; o.w = 1;
  },
  build({ set }) {
    for (const [u, v, k, t, s] of TSY_ROCKS) { set('tsy_' + k, u, v, t, { size: [1.06 * s, s * (1 + 0.10 * step(u * 7 + v, 0.37)) * (1.02 + 0.42 * smooth(-10, 70, v) * smooth(110, 50, abs(u))), 1.06 * s], sink: 1.2, room: 0 }); }
    set('tsy_arch', 4, -20, 0, { size: [1.08, 1.12, 1.1], h: TZ - 1.4, sink: 0, room: 0 }); set('tsy_needle', -9, -92, 20, { size: [1.12, 1.08, 1.12], h: TZ - 5, sink: 0, room: 1 }); set('tsy_needle', -26, -86, 80, { size: 0.42, sink: 1 }); set('tsy_needle', 32, -74, 80, { size: 0.5, sink: 1 }); set('tsy_needle', 27, -98, 130, { size: 0.36, h: 2, sink: 0 }); set('tsy_d', 8, 154, 10, { size: 1.0, sink: 1 }); set('tree_bush_rock', 3, 147, 0, { size: 1.0 }); set('tree_bush_rock', 12, 146, 80, { size: 0.9 }); set('bridge_rope', 6, -47, 0, { h: TZ + 25, sink: 0, room: 0 });
    [[-61, -45, 1, 21], [-87, -31, 0, 21], [-94, 8, 1, 25], [-77, -12, 0, 30], [-50, -22, 1, 28], [-46, 6, 0, 31], [-24, 36, 0, 44], [-66, 47, 1, 38], [-97, 62, 0, 32], [-108, 36, 1, 24], [-51, 66, 1, 41], [66, -46, 1, 21], [98, -30, 0, 21], [60, -23, 0, 28], [84, -11, 1, 30], [110, 10, 0, 29], [48, 5, 1, 32], [68, 9, 0, 36], [92, 21, 1, 37], [42, 37, 0, 45], [88, 48, 0, 40], [110, 66, 0, 32], [66, 67, 1, 42], [-114, -10, 0, 14], [118, -10, 1, 14], [-36, -50, 0, 21], [44, -52, 1, 20], [24, -18, 0, 47], [-14, -18, 1, 45]].forEach(([u, v, k, y], i) => set(k ? 'tree_flamboyant' : 'tree_acacia', u, v, i * 83, { h: TZ + y * 1.12 * (1.0 + 0.42 * smooth(-10, 70, v) * smooth(110, 50, abs(u))), sink: 0, size: k ? 0.62 : 0.55 + 0.15 * step(i), tint: k ? undefined : '#ffffff', room: 0 }));
  },
  trees: [...spot(['tree_baobab', 'tree_baobab_tall'], [[-98, -101, 1.7], [-126, -83, 1.9], [-150, -66, 1.6], [-168, -44, 1.5], [96, -102, 1.6], [124, -86, 1.9], [148, -68, 1.6], [170, -46, 1.5], [-186, -20, 1.3], [190, -20, 1.3], [-214, -20, 1.0], [212, 0, 1.0], [-206, 60, 0.9], [216, 90, 0.9], [226, 40, 0.8], [-150, 190, 0.9], [120, 200, 0.9], [20, 206, 0.9], [-60, 210, 1], [208, -60, 1.1], [-196, -70, 1.1]]), ...spot(['tree_palm', 'tree_oka_palm_b'], [[-112, -44, 0.8], [-78, -64, 0.75], [-46, -72, 0.9], [-26, -70, 0.7], [44, -74, 0.95], [58, -66, 0.8], [84, -58, 0.8], [112, -42, 0.8], [30, -60, 0.6], [-130, 0, 0.8], [134, 4, 0.8], [-14, -66, 0.6]])],
  plant: [[5200, (u, v, h, rise, w) => {
    const e = tsyIsle(u, v), r = tsyRiver(u, v); if (e < -4) { if (tsyStream(u, v) < 3 || rise > 1.2) return null; const k = e > -34 || abs(tsyStream(u, v)) < 20 ? 0.75 : 0.12; if (w > k) return null; const [n, s] = TSY_ISLE_PLANTS[Math.floor(w / k * 5.99)]; return [n, s * (0.75 + 0.5 * step(w * 311))]; }
    if (r < 10 || e < 6) return null; return pick(w, [[0.012, ['tree_baobab', 0.7]], [0.05, ['tree_bush_rock', 0.8]], [0.05, ['tree_shrub', 1.4]], [0.12, 'tree_tussock']]);
  }]],
  fly: [
    { name: 'under the rope bridge and through the arch', kind: 'through', sea: true, way: [[61.1, -338.3, 65.2], [58.9, -257.3, 52.4], [26.2, -188.2, 37.5], [15.4, -134.1, 32.4], [11, -64, 21.5], [3.4, -27.7, 22.3], [5.1, 11.4, 25.8], [6.7, 54.7, 29], [2.3, 88.1, 29.9], [-4.5, 138.4, 38.6], [12, 197, 44.5]], room: 9 },
    { name: 'round the needles, over the brown river', kind: 'round', sea: true, way: [[-60, -300, 50], [10, -210, 34], [70, -142, 26], [124, -92, 21], [168, -40, 20], [188, 20, 20], [192, 80, 23], [176, 140, 30], [130, 190, 40]], room: 12 },
  ],
};

// ---- The Avenue of the Baobabs: a straight red road between two rows of giants, ponds with violet lilies, rice, a small fenced village, the sea as a thin line far ahead.
const BZ = 7, BAO_ROAD = [[2, -204], [2, -150], [2, -60], [2, 40], [2, 140], [2, 226]], BAO_PONDS = [[[-64, -84], [-50, -74], [-38, -69], [-20, -78], [-10, -88], [-20, -99], [-38, -101], [-54, -97]], [[-46, -112], [-38, -106], [-28, -108], [-24, -114], [-32, -121], [-44, -120]], [[-106, -4], [-88, 6], [-66, 2], [-54, -8], [-72, -16], [-94, -14]], [[46, -132], [56, -126], [68, -130], [64, -142], [50, -144]], [[-60, 66], [-44, 74], [-30, 68], [-40, 58]], [[84, 44], [102, 54], [118, 46], [100, 36]]], baoPonds = BAO_PONDS.map(outline);
const BAO_RICE = [[-86, -88, 20, 32, 4], [-108, -86, 20, 34, 4], [-68, -122, 26, 20, 2], [-96, -124, 26, 20, 2], [-124, -122, 24, 22, 2], [36, 4, 22, 16, 0], [36, -14, 22, 16, 0], [60, 4, 22, 16, 0], [60, -14, 22, 16, 0], [84, 4, 22, 16, 0], [84, -14, 22, 16, 0], [84, -126, 26, 22, -4], [112, -122, 26, 22, -4], [-70, 36, 24, 18, 0], [-96, 36, 24, 18, 0]];
const baoRice = (u, v) => BAO_RICE.some(([a, b, w, d, t]) => { const c = Math.cos(t * RAD), s = Math.sin(t * RAD), x = u - a, y = v - b; return abs(x * c + y * s) < w / 2 && abs(-x * s + y * c) < d / 2; });
const BAO_ROW = [[-128, 1.06, 0], [-52, 0.98, 1], [10, 1.0, 0], [58, 0.96, 2], [100, 1.0, 1], [140, 0.95, 0], [178, 1.0, 2], [214, 0.95, 1]], BAO_VIL = [30, 92, -110, -70];   // fence: left, right, front, back
const baoAt = (i, m) => [2 + m * (i ? 36 : 42) + 3 * (step(i * 3 + m + 1) - 0.5), BAO_ROW[i][0] + (m > 0 ? 3 : 0) + 6 * (step(i * 5 + m + 1) - 0.5) * (i ? 1 : 0)];
const BAOBABS = {
  id: 'baobabs', bend: roundIt(214, -78, 12, [0, 34]), pic: 'af-nat-baobabs', name: 'the Avenue of the Baobabs', at: [-20.2, 45.1], bearing: 262, rim: [[0, -30, 158], [0, 110, 158]], fade: 52, wob: 0.1, wild: 0, drain: true, alone: 420, kind: 0.5,
  lakes: BAO_PONDS.map((ring, i) => ({ n: 'a lily pond', ring, level: BZ - 1.1, round: true })),
  top(u, v, h) { let q = BZ + 0.5 * noise(u / 60, v / 60, 961) + 0.15 * noise(u / 14, v / 14, 962); if (v > 200) q = min(q, mix(BZ, -3, smooth(226, 292, v + 8 * noise(u / 30, 0, 963)))); return q; },
  look(u, v, o) {
    bare(o); const n = noise(u / 26, v / 26, 964); o.col = tone([0.90, 0.74, 0.34], [0.84, 0.66, 0.29], 0.5 + 0.9 * n); for (const f of baoPonds) if (f(u, v) < 4 + 2 * n) o.col = [0.66, 0.66, 0.32]; o.water = 'still'; o.w = 1;
    if (baoRice(u, v)) paint(o, 'greens', 1); else if (u > BAO_VIL[0] && u < BAO_VIL[1] && v > BAO_VIL[2] && v < BAO_VIL[3]) o.col = tone([0.62, 0.66, 0.32], [0.86, 0.70, 0.42], 0.5 + 0.9 * noise(u / 9, v / 9, 965)); if (v > 226) o.col = SAND;
  },
  build({ set, r }) {
    BAO_ROW.forEach(([v, s, k], i) => { for (const m of [-1, 1]) { const [U, V] = baoAt(i, m); set(['tree_renala', 'tree_renala_b', 'tree_renala_c'][(k + (m > 0 && i > 1 ? 1 : 0)) % 3], U, V, 70 * i + 40 * m, { size: 1.5 * s * [1, 1.14, 1.28][(k + (m > 0 && i > 1 ? 1 : 0)) % 3], sink: 0.5, room: 1 }); } });
    set('tree_renala_twin', -17, -44, 20, { sink: 0.4, size: 1.3 }); set('tree_renala_twin', 22, 38, 200, { sink: 0.4, size: 1.2 }); for (const [u, v, k, s] of [[112, 66, 'c', 1.1], [-104, 90, 'b', 0.95], [-120, -30, 'c', 1.0], [122, -40, 'b', 0.9], [100, 120, 'c', 1.0], [-70, 150, 'c', 1]]) set('tree_renala_' + k, u, v, u, { size: 1.4 * s, sink: 0.5 });
    const [a, b, c, d] = BAO_VIL; for (let u = a; u < b - 1; u += 5.1) for (const v of [c, d]) set('fence', u + 2.5, v, 0, { room: 0 }); for (let v = c; v < d - 1; v += 5.1) for (const u of [a, b]) set('fence', u, v + 2.5, 90, { room: 0 });
    for (const [u, v, t, s] of [[48, -96, 20, 1.3], [74, -98, -10, 1.35], [84, -92, 30, 1.2], [60, -82, 200, 1.2], [42, -80, 160, 1.1], [80, -78, 190, 1.15]]) set('bao_hut', u, v, t, { size: s, sink: 0.15 }); for (const [u, v, s] of [[40, -92, 0.95], [58, -92, 1.0], [56, -102, 0.9], [66, -88, 0.95], [88, -84, 1.0], [36, -76, 0.8], [70, -76, 0.8]]) set('tree_palm', u, v, u * 9, { size: s * 0.8, room: 0 });
    [[-48, -88], [-34, -80], [-24, -90], [-42, -94], [-56, -86], [-30, -95], [-36, -114], [-30, -116], [-42, -116], [-84, -4], [-70, -6], [56, -135], [62, -137]].forEach(([u, v], i) => set('bao_lilies', u, v, i * 50, { h: 'water', sink: 0, size: 0.95 + 0.3 * step(i), room: 0 }));
  },
  trees: BAO_ROW.slice(0, 5).flatMap(([v], i) => [-1, 1].flatMap(m => Array.from({ length: 9 }, (_, j) => { const a = j * 0.7 + i, d = 9.6 + 3 * step(j * 7 + i), q = baoAt(i, m); return ['tree_bush_rock', q[0] + d * Math.cos(a), q[1] + d * Math.sin(a), (i < 2 ? 1.0 : 0.8) * (0.75 + 0.5 * step(j + 3 * i)), 60 * j]; }))),
  paths: [{ p: BAO_ROAD, w: 9, kind: 'red' }],
  plant: [
    [6200, (u, v, h, rise, w) => {
      if (abs(u - 2) < 12 || v > 222 || baoRice(u, v) || baoPonds.some(f => f(u, v) < 1.5) || u > BAO_VIL[0] - 3 && u < BAO_VIL[1] + 3 && v > BAO_VIL[2] - 3 && v < BAO_VIL[3] + 3) return null; const far = smooth(60, 140, v) * smooth(20, 50, abs(u - 2));
      return pick(w, [[0.004 + 0.55 * far, ['tree_oak', 0.42 + 0.25 * step(w * 211)]], [0.10 * far, ['tree_palm', 0.75]], [0.02, ['tree_shrub', 1.9]], [0.012, ['tree_bush_rock', 0.7]], [0.13, 'tree_tussock']]);
    }],
    [900, (u, v, h, rise, w) => { let e = 99; for (const f of baoPonds) e = min(e, f(u, v)); return e > 0.8 && e < 4 ? w < 0.4 ? ['tree_reeds', 0.8] : w < 0.7 ? ['tree_shrub', 1.7] : null : null; }],
  ],
  fly: [
    { name: 'down the avenue', kind: 'between', way: [[2, -400, 46], [2, -300, 32], [2, -210, 20], [2, -120, 15], [2, -40, 15], [2, 40, 15], [2, 120, 15], [2, 190, 18], [2, 260, 28]], room: 14 },
    { name: 'round the great trees', kind: 'round', sea: true, way: [[-73.3, -270.1, 56.5], [-50.4, -207, 59.7], [-67.5, -101.9, 33], [-63.8, -46, 50.1], [-82, 24.7, 63.9], [-56.5, 103.4, 73.9], [-3.1, 131.1, 76.8], [54.2, 105.9, 74], [82.5, 28.7, 65.6], [68, -40.6, 53.2], [64.7, -112.6, 28.7], [65, -207.6, 51.6], [79.3, -286.8, 63.2]], room: 10 },
  ],
};

// ---- The Skeleton Coast: a pale dune with one sharp winding crest, violet on its shaded side; the wide beach with a broken ship, a rib cage and a dark arch of rock; cold green sea with fog.
const SKC_S = [[-420, -6], [-220, 0], [-160, 6], [-117, 12], [-98, 20], [-69, 22], [-28, 26], [34, 42], [90, 54], [144, 64], [220, 72], [300, 70], [420, 60]], skcShore = v => { let i = 1; while (i < SKC_S.length - 1 && SKC_S[i][0] < v) i++; const a = SKC_S[i - 1], b = SKC_S[i], t = clamp((v - a[0]) / (b[0] - a[0]), 0, 1); return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t); };
// A dune along its crest line P: [u, v, height]…; lee and wind: how many metres wide a side is for each metre of height (lee: the right side as one walks along P).
const dune = (P, lee, wind) => { const L = curve(P, 6); return (u, v) => { let B = 1e9, H = 0, S = 1; for (let i = 1; i < L.length; i++) { const [a, b, p] = L[i - 1], [c, d, q] = L[i], x = c - a, y = d - b, t = clamp(((u - a) * x + (v - b) * y) / (x * x + y * y), 0, 1), e = hypot(u - a - x * t, v - b - y * t); if (e < B) { B = e; H = p + (q - p) * t; S = x * (v - b) - y * (u - a); } }
  const w = S < 0 ? lee : wind, k = 1 - B / max(1, w * H); return k <= 0 ? 0 : H * (S < 0 ? k * (0.86 + 0.14 * k) : k ** 1.35 * 0.55 + k * 0.45); }; };
const skcDune = dune([[-60, -330, 11], [-52, -230, 13], [-58, -160, 14], [-66, -116, 15], [-64, -104, 15], [-82, -88, 16], [-86, -60, 17], [-82, -38, 17], [-58, -30, 16], [-46, -4, 15], [-32, 14, 14], [-38, 58, 14], [-16, 90, 14], [-6, 140, 14], [-14, 200, 13], [6, 260, 12], [0, 340, 9]].reverse(), 1.75, 3.6);   // walked toward the viewer, so its steep side is the inland one
const SKC_HILLS = [[-250, 100, 70, 34], [-206, 168, 74, 40], [-250, 236, 90, 52], [-176, 246, 70, 38], [-306, 170, 90, 48], [-130, 290, 60, 30], [-300, 30, 70, 26]], SKC_DARK = [[-171, -25, 34, 13], [-136, 32, 34, 12], [-104, -14, 16, 7], [-190, 40, 26, 9], [-126, -62, 26, 10], [-98, 70, 22, 9], [-150, 84, 30, 9], [-176, -84, 26, 11], [-110, -120, 22, 9]];
const skcHills = (u, v) => { let q = 0; SKC_HILLS.forEach((P, i) => { q = max(q, peak(u, v, P, i)); }); return q; };
const SKELETON = {
  id: 'skeletoncoast', pic: 'af-nat-skeletoncoast', name: 'the Skeleton Coast', at: [-20.03, 13.21], bearing: 155, rim: [[-60, 60, 280]], fade: 80, wob: 0.1, wild: 0, drain: true, alone: 480, kind: 0.9, cap: 180,
  top(u, v, h) {
    const s = skcShore(v) + 2.5 * noise(v / 26, 4, 971), d = u - s; if (d > 0) return SEA - 0.2 * smooth(0, 4, d) - 0.034 * d - 0.5 * smooth(0, 40, d); const b = -d;   // metres of beach
    let q = SEA + 2.0 * smooth(0, 16, b) + 1.8 * smooth(10, 60, b) + 1.6 * smooth(60, 160, b) + 0.5 * G(u, v, 972) * smooth(20, 60, b); q += skcDune(u, v) * smooth(4, 26, b); return q + skcHills(u, v) * (1 + 0.16 * noise(u / 12, v / 12, 973));
  },
  look(u, v, o) {
    bare(o); o.biome = 'desert'; const b = skcShore(v) - u; if (b < 12) { o.water = 'churn'; o.w = 1; } const H = skcHills(u, v), D = skcDune(u, v); if (b < -2) return; o.col = tone([0.92, 0.78, 0.58], [0.84, 0.68, 0.54], 0.5 + 0.9 * noise(u / 30, v / 30, 974)); if (H > 3) { o.col = tone([0.70, 0.56, 0.62], [0.60, 0.48, 0.60], 0.5 + noise(u / 20, v / 20, 975)); return paint(o, 'greywall', 0.35); }
    if (D > 0.8 || b < 60) { if (b > 9) paint(o, 'dunesides', 1); return; } let k = 9; for (const [a, c, x, y] of SKC_DARK) k = min(k, hypot((u - a) / x, (v - c) / y) + 0.45 * noise(u / 9, v / 7, 976)); if (k < 1.1) o.col = noise(u / 7, v / 5, 978) > 0.34 ? [0.56, 0.62, 0.28] : tone([0.42, 0.32, 0.35], [0.56, 0.44, 0.43], smooth(0.6, 1.1, k));
  },
  falls: [[130, 40, 5, 6, 46], [170, 110, 6, 8, 60], [130, 170, 6, 7, 56], [200, 20, 5, 7, 60], [90, 236, 5, 6, 50]].map(([u, v, h, size, w]) => ({ steam: [u, v], h, size, w })),
  things: [['skc_bow', -24, -82, 42, { sink: 0.4, size: 1.3 }], ['skc_stern', -1, -60, 44, { sink: 0.2, size: 1.38 }], ['skc_ribs', 10, 2, 82, { sink: 0.6 }], ['skc_arch', 20, 58, 8, { h: -1.4, sink: 0, size: 1.2 }], ['skc_bones', -8, -110, 20, {}], ['skc_bones', 24, 116, 100, { size: 0.9 }], ['skc_log', 1, -84, 30, {}], ['skc_log', 14, -40, 110, {}], ['skc_log', 6, 74, 60, { size: 1.2 }], ['light_stripes', 46, 196, 0, { size: 1.0 }], ['skc_ribs', 40, 150, 70, { sink: 3.5, size: 0.6 }],
    ...[[-55, -50, 0.5], [-52, -44, 0.35], [-53, -96, 0.45], [-46, -100, 0.3], [-49, -92, 0.3], [-124, -65, 1.0], [-116, -60, 0.6], [-109, -50, 0.6], [-100, -96, 0.6], [-86, 12, 0.9], [-80, 16, 0.6], [-128, -10, 0.8], [-156, 10, 1.0], [-148, 14, 0.7], [-114, -89, 0.5], [-171, -30, 1.1], [-136, 32, 0.9], [-94, 70, 0.8], [-150, 84, 1.0], [8, -66, 0.3], [12, -72, 0.25], [62, 72, 0.6], [68, 60, 0.5], [-14, 96, 0.5]].map(([u, v, s], i) => ['afw_round_' + 'ab'[i % 2], u, v, i * 71, { size: [s, 0.6 * s, s], sink: 0.5 * s, tint: ['#9c7e80', '#8d7278', '#a68984'][i % 3], room: 0 }])],
  paths: [{ p: [[-330, 40], [-270, -6], [-216, -50], [-190, -110], [-170, -180], [-190, -260], [-210, -340]], w: 4, kind: 'dirt' }],
  plant: [[2600, (u, v, h, rise, w) => { const b = skcShore(v) - u; if (b < 70 || skcDune(u, v) > 0.8 || skcHills(u, v) > 12) return null; let k = 9; for (const [a, c, x, y] of SKC_DARK) k = min(k, hypot((u - a) / x, (v - c) / y)); return k < 1.1 ? pick(w, [[0.30, ['tree_tuft', 0.7]], [0.10, ['tree_shrub', 0.9]], [0.10, 'tree_boulders']]) : w < 0.02 ? 'tree_boulders' : w < 0.05 ? ['tree_tuft', 0.7] : null; }]],
  fly: [
    { name: 'through the ribs and the arch of rock', kind: 'through', sea: true, way: [[-26.3, -326.5, 50.2], [2.3, -247.6, 29.6], [20.3, -180.6, 14.8], [35.1, -118, 22.6], [21.7, -46.2, 20.4], [12.4, 2.2, 31.7], [13, 22.1, 17.4], [19.1, 48.9, 10.8], [24.6, 79.9, 13.9], [40.1, 113.6, 32.7], [70.3, 195.4, 36.2]], room: 8.5 },
    { name: 'along the crest of the dune, round the wreck', kind: 'round', sea: true, way: [[43.3, -304.8, 47.8], [-3.4, -221.6, 37.9], [-58.6, -162.7, 42.9], [-105.7, -91.8, 36.9], [-102.9, -16, 39.8], [-45, 31.6, 40.8], [15.6, 22.7, 38.2], [51.4, -31.6, 21.7], [36.7, -98.4, 23.9], [-10.6, -139.8, 27.4], [-70.3, -189.7, 36.3]], room: 11 },
  ],
};

// ---- Sossusvlei: red dunes with knife-sharp crests, violet on the far side from the sun, round a bone-white pan with black dead trees; green thorn trees at its edge, a blue pool, violet mountains behind.
const SZ = 7, SOS_PAN = [[-20, -134], [-52, -117], [-78, -96], [-88, -70], [-74, -44], [-46, -34], [-24, -30], [-30, -14], [-44, 6], [-34, 32], [-10, 42], [18, 40], [22, 24], [10, 2], [8, -14], [24, -28], [48, -34], [74, -42], [94, -62], [100, -86], [88, -106], [58, -122], [20, -134]], sosPan = outline(SOS_PAN), SOS_PAN2 = [[44, 76], [62, 66], [92, 68], [118, 78], [108, 92], [82, 98], [56, 92]], sosPan2 = outline(SOS_PAN2);
const SOS_POOL = [[40, -52], [52, -42], [72, -43], [82, -54], [70, -65], [50, -62]], SOS_DUNES = [
  [[-250, 60, 26], [-210, 84, 36], [-172, 86, 44], [-138, 56, 42], [-112, 16, 44], [-95, -8, 40], [-78, -26, 30], [-58, -34, 20], [-34, -37, 9], [-10, -39, 3]],                       // the long one on the left, its tail between the two bays of the pan
  [[-95, -8, 38], [-106, -40, 40], [-112, -72, 42], [-104, -106, 42], [-90, -136, 38], [-72, -166, 28], [-50, -200, 16]],                                                        // round the pan's left side
  [[34, 6, 4], [56, -4, 12], [84, -12, 26], [112, -24, 40], [128, -46, 40], [140, -80, 38], [138, -116, 34], [116, -146, 28], [80, -172, 18]],                                      // the right side
  [[-110, 130, 22], [-76, 150, 36], [-46, 150, 38], [-18, 128, 30], [8, 100, 20], [36, 58, 8]], [[20, 190, 18], [60, 186, 32], [90, 172, 34], [120, 146, 26], [140, 118, 14]], [[128, 40, 16], [164, 62, 34], [190, 60, 40], [214, 34, 36], [230, -10, 26], [240, -60, 20]],
  [[-250, 170, 22], [-214, 190, 34], [-176, 186, 30], [-140, 160, 14]], [[150, 200, 18], [190, 200, 34], [224, 176, 32], [250, 140, 18]], [[190, -70, 14], [220, -110, 30], [210, -160, 26], [180, -200, 14]], [[-170, -90, 24], [-190, -130, 32], [-180, -180, 26], [-150, -220, 14]], [[-60, 230, 16], [-20, 240, 30], [30, 236, 22]]].map(P => dune(P, 1.7, 2.9));
const SOS_TRACK = way([[4, -20], [22, -36], [48, -23], [80, -31], [104, -54], [112, -86], [100, -116], [72, -138], [40, -160], [20, -200], [10, -260], [10, -340]]);
const sosDunes = (u, v) => { let q = 0; for (const f of SOS_DUNES) q = max(q, f(u, v)); return q; }, SOS_HILLS = [[-150, 330, 90, 58], [-70, 340, 96, 80], [10, 350, 80, 58], [80, 340, 90, 66], [160, 330, 80, 54], [-230, 310, 80, 44], [230, 300, 70, 40], [-20, 372, 90, 74]], sosHills = (u, v) => { let q = 0; if (v > 190) SOS_HILLS.forEach((P, i) => { q = max(q, peak(u, v, P, i)); }); return q; };
const SOSSUS = {
  id: 'sossusvlei', pic: 'af-nat-sossusvlei', name: 'Sossusvlei', at: [-24.6, 16.2], bearing: 80, rim: [[0, 0, 270], [0, 220, 220]], fade: 80, wob: 0.1, wild: 0, drain: true, alone: 520, kind: 0.1, cap: -8,
  lakes: [{ n: 'a pool', ring: SOS_POOL, level: SZ - 0.5 }],
  top(u, v, h) {
    const e = min(sosPan(u, v), sosPan2(u, v)); if (e < 0) return SZ; const s = smooth(0, 14, e); return SZ + (1.2 * s + 1.5 * smooth(14, 80, e)) + sosDunes(u, v) * smooth(1, 12, e) + sosHills(u, v) * (1 + 0.16 * noise(u / 12, v / 12, 981));
  },
  look(u, v, o) {
    bare(o); o.biome = 'desert'; const e = min(sosPan(u, v), sosPan2(u, v)), H = sosHills(u, v); o.water = 'turquoise'; o.w = 0.6; if (e < 0.5) return paint(o, u < -6 && !(e < -8) ? 'dunesides' : 'claypan', 1); if (v < 60 && abs(SOS_TRACK(u, v)) < 2.6 && e > 0.5) { o.col = [0.97, 0.82, 0.54]; return; } const gold = u > -4 && e < 15 + 5 * noise(u / 11, v / 11, 982) && !(v > 0 && u < 0);
    if (H > 4) { o.col = tone([0.62, 0.45, 0.52], [0.52, 0.38, 0.50], 0.5 + noise(u / 20, v / 20, 983)); return paint(o, 'greywall', 0.3); } o.col = gold ? tone([0.93, 0.68, 0.34], [0.90, 0.58, 0.28], 0.5 + noise(u / 9, v / 9, 984)) : [0.90, 0.42, 0.24]; paint(o, gold ? 'claypan' : 'dunesides', 1);
  },
  things: [['sos_arch', -30, -70, 10, { size: 1.0, sink: 0.6 }], ...[[-64, -80, 'c', 1.7], [30, -84, 'c', 1.5], [-70, -50, 'a', 1.1], [-80, -58, 'a', 1.05], [-35, -36, 'a', 1], [-29, -37, 'b', 1], [-76, -90, 'a', 1], [-52, -108, 'c', 0.8], [27, -44, 'a', 0.9], [86, -74, 'a', 1.1], [-30, 10, 'a', 1], [-20, 34, 'b', 1], [-12, 36, 'a', 0.9], [-3, -8, 'a', 1], [7, 22, 'b', 1], [54, -22, 'b', 1], [2, -70, 'b', 1], [74, 82, 'b', 1], [96, 84, 'a', 0.9], [-14, -112, 'b', 0.9]].map(([u, v, k, s], i) => ['sos_tree_' + k, u, v, i * 97, { size: 1.9 * s, sink: 0.3, room: 0 }])],
  falls: [[-190, 268], [-110, 272], [-30, 274], [50, 270], [130, 262], [200, 250]].map(([u, v]) => ({ steam: [u, v], h: 10, size: 9, w: 70 })),
  trees: spot(['tree_acacia', 'tree_thorn'], [[-62, -41, 0.8], [-88, -64, 0.75], [-84, -88, 0.8], [-66, -104, 0.95], [-6, -50, 0.6], [33, -10, 0.75], [48, -20, 0.6], [64, -28, 0.6], [90, -38, 0.75], [101, -47, 0.75], [104, -72, 0.75], [72, -104, 0.9], [32, -122, 0.9], [84, 74, 0.5], [100, -96, 0.8], [-82, -78, 0.7]]),
  plant: [[2600, (u, v, h, rise, w) => { const e = min(sosPan(u, v), sosPan2(u, v)); if (e < 0) return e > -4 && w < 0.12 ? ['tree_tuft', 0.7] : null; if (e < 15 && rise < 0.35) return w < 0.45 ? [w < 0.2 ? 'tree_tussock' : 'tree_tuft', 0.9] : w < 0.49 ? ['tree_shrub', 1.1] : null; return rise < 0.25 && w < 0.03 ? ['tree_tuft', 0.9] : null; }]],
  fly: [
    { name: 'between the dead trees', kind: 'between', sea: true, way: [[10.8, -339.4, 72.3], [13.2, -257.2, 51.4], [14.1, -191.7, 41.9], [17.4, -128.4, 27.5], [10.4, -92, 33.9], [12.9, -51.9, 25.6], [6.7, -16.8, 30.7], [-13.2, 24.1, 39.6], [-30.9, 72.9, 51.5], [-60.4, 123.4, 69.7]], room: 9.5 },
    { name: 'along the crests of the red dunes', kind: 'round', sea: true, way: [[10, -330, 62], [-50, -240, 50], [-106, -150, 58], [-124, -70, 62], [-90, 0, 62], [-30, 40, 48], [40, 34, 44], [104, 4, 60], [140, -50, 60], [150, -120, 56], [130, -200, 56]], room: 11 },
  ],
};

// ---- The Okavango: narrow dark blue channels winding between many small islands, reeds along every bank, a few open lagoons; islands with white salt in the middle, palms and red termite hills; a camp of tents on decks; two pairs of
// leaning palms as a gate. Channels: [u, v, width]; a branch begins (or ends) on the line of the one it belongs to.
const OW = 0.3, OKA_C = [[[41, -300, 14], [44, -230, 18], [44, -170, 25], [34, -124, 32], [22, -95, 27], [14, -74, 25], [0, -56, 22], [-16, -42, 17], [-40, -28, 14], [-70, -18, 12], [-92, 0, 12], [-102, 30, 11], [-112, 62, 10], [-138, 104, 9], [-168, 142, 9], [-176, 190, 8], [-150, 236, 8], [-160, 300, 8]],
  [[-2, -54, 15], [-3, -30, 14], [10, -6, 12], [24, 16, 11], [22, 44, 10], [28, 76, 10], [44, 104, 9], [40, 140, 9], [52, 180, 8], [44, 230, 8], [52, 300, 8]], [[34, -110, 15], [62, -84, 14], [86, -66, 13], [92, -42, 12], [82, -16, 11], [68, 2, 10], [50, 16, 9], [24, 18, 9]],
  [[87, -62, 10], [112, -66, 9], [140, -56, 9], [168, -64, 8], [204, -58, 8], [250, -74, 8], [310, -76, 8]], [[82, -16, 9], [104, -4, 9], [124, -18, 8], [150, -20, 8], [176, -4, 8], [206, -10, 8], [250, 6, 8], [310, 10, 8]], [[26, 62, 9], [52, 56, 9], [76, 44, 8], [98, 56, 8], [118, 48, 8], [142, 60, 8], [168, 48, 8], [196, 64, 7], [240, 56, 7], [310, 80, 7]],
  [[44, 116, 8], [74, 104, 8], [98, 116, 7], [126, 108, 7], [150, 126, 7], [182, 120, 7], [220, 144, 7], [300, 150, 7]], [[7, -11, 9], [-18, 4, 9], [-40, 2, 8], [-58, 18, 8], [-54, 44, 8], [-34, 62, 8], [-8, 64, 8], [8, 52, 8], [22, 48, 8]], [[-58, 30, 7], [-76, 40, 7], [-90, 52, 7], [-109, 56, 7]], [[28, 78, 8], [2, 92, 8], [-22, 88, 7], [-44, 104, 7], [-70, 98, 7], [-96, 112, 7], [-131, 95, 7]],
  [[-44, 104, 7], [-40, 134, 7], [-62, 158, 7], [-54, 190, 7], [-80, 220, 7], [-70, 300, 7]], [[41, 134, 7], [14, 146, 7], [-4, 170, 7], [10, 204, 7], [-10, 240, 7], [-4, 300, 7]], [[-310, -30, 8], [-250, -30, 8], [-200, -18, 9], [-166, -8, 9], [-150, 18, 8], [-126, 28, 8], [-102, 32, 8]], [[-20, -40, 10], [-40, -48, 10], [-58, -62, 10], [-72, -74, 10]],
  [[-108, -80, 9], [-138, -62, 8], [-160, -66, 8], [-184, -50, 8], [-198, -19, 8]], [[-106, -90, 8], [-140, -110, 8], [-170, -116, 8], [-210, -140, 8], [-300, -150, 8]], [[44, -160, 10], [72, -142, 9], [96, -132, 9], [118, -112, 8], [146, -106, 8], [176, -120, 8], [220, -112, 8], [310, -130, 8]], [[132, -109, 7], [126, -88, 7], [138, -74, 7], [140, -57, 7]]];
const okaC = OKA_C.map(P => way(P.map(([u, v, w]) => [u, v, w / 2])));
const OKA_LAGOONS = [[[-116, -86], [-104, -70], [-88, -58], [-70, -60], [-58, -68], [-62, -82], [-78, -94], [-100, -97]], [[82, 76], [92, 88], [114, 92], [134, 84], [130, 73], [108, 67], [90, 68]], [[-130, 150], [-116, 166], [-120, 188], [-140, 198], [-156, 184], [-152, 162]], [[82, 164], [98, 150], [128, 154], [138, 172], [116, 186], [92, 182]], [[130, 18], [146, 8], [166, 16], [168, 30], [148, 37], [132, 31]]], okaL = OKA_LAGOONS.map(outline);
const okaWet = (u, v) => { let d = 99; for (const f of okaL) d = min(d, f(u, v)); for (const f of okaC) d = min(d, f(u, v)); return d; };
const OKA_ISLES = [[-26, -112, 21, 1], [92, -100, 21, 2], [-20, 33, 18, 1], [58, 80, 15, 1], [3, 118, 16, 1], [-84, 82, 15, 1], [116, -40, 15, 1], [103, 24, 14, 1], [-76, 12, 13, 0], [196, 27, 15, 1], [-78, 130, 16, 1], [-24, 196, 15, 1], [66, 134, 15, 1], [-154, 56, 20, 2], [-150, -36, 15, 1], [-124, -2, 14, 1], [172, -92, 16, 1], [-206, 30, 20, 2], [-190, -86, 15, 1], [-112, 222, 16, 1], [100, 226, 18, 1], [174, 176, 18, 1], [214, 102, 16, 1], [150, 88, 13, 0], [-206, 120, 20, 1]];
// Reeds stand along both banks of every channel, and round the lagoons.
const OKA_REEDS = [...OKA_C.map(P => curve(P, 3.4)), ...OKA_LAGOONS.map(P => curve(P.map(q => [...q, 0]), 3.4, true))].flatMap((L, n) => L.flatMap((q, i) => { const a = L[max(0, i - 1)], b = L[min(L.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [1, -1].map(s => { const m = s * ((q[2] || 0) / 2 + 0.9 + 2.2 * step(i * 7 + n)); return [q[0] + (b[1] - a[1]) / l * m, q[1] - (b[0] - a[0]) / l * m]; }); }))
  .filter(([u, v], i) => { const d = okaWet(u, v); return d > 0.3 && d < 4.5 && hypot(u, v) < 235 && hypot((u - 34) / 20, (v + 60) / 12) > 1 && step(i, 0.271) < 0.64; }).map(([u, v], i) => ['tree_reeds', u, v, 0.85 + 0.55 * step(i * 3), i * 137 % 360]);
const OKA_WALK = [[[-190, -140], [-130, -98], [-122, -60], [-122, -30], [-108, -10]], [[-56, -170], [-55, -125], [-54, -113], [-60, -104], [-50, -92], [-46, -78]], [[-60, -104], [-90, -112], [-130, -98]], [[-54, -113], [-40, -106], [-30, -104]]];
const oIsle = (u, v) => { let k = 9; for (const [a, b, r] of OKA_ISLES) { const q = hypot(u - a, (v - b) * 1.25) / (r * (1 + 0.22 * noise(u / 13, v / 13, a))); if (q < k) k = q; } return k; };
const OKAVANGO = {
  id: 'okavango', pic: 'af-nat-okavango', name: 'the Okavango Delta', at: [-19, 22.6], bearing: 140, rim: [[0, 0, 250]], fade: 70, wob: 0.1, wild: 0, drain: true, noLake: true, alone: 460, kind: 0.2,
  rivers: OKA_C.map(P => ({ n: 'the Okavango', p: P.map(([u, v, w]) => [u, v, w, OW, 0]) })), lakes: OKA_LAGOONS.map(ring => ({ n: 'the Okavango', ring, level: OW })),
  top(u, v, h) { const d = okaWet(u, v), k = oIsle(u, v); return OW + 0.15 + 0.85 * smooth(0, 9, d) + 0.35 * G(u, v, 991) * smooth(4, 14, d) + 1.0 * smooth(1.2, 0.5, k) + 2.6 * smooth(150, 260, hypot(u, v)); },
  look(u, v, o) {
    bare(o); const d = okaWet(u, v), k = oIsle(u, v), far = smooth(170, 235, hypot(u, v) + 26 * noise(u / 40, v / 40, 992)); o.water = 'still'; o.w = 1; o.col = tone(tone([0.575, 0.57, 0.35], [0.81, 0.73, 0.47], 0.36 + 0.9 * noise(u / 24, v / 24, 993) + 0.25 * smooth(8, 20, d)), [0.90, 0.72, 0.43], far);
    if (k < 0.62) o.col = [0.95, 0.90, 0.80]; else if (k < 0.8) o.col = [0.82, 0.76, 0.52]; else if (k < 1.2) o.col = [0.575, 0.56, 0.34]; else if (d < 9 && far < 0.5) o.col = [0.50, 0.54, 0.32];
  },
  build({ set, r }) {
    for (const [a, b, R0, n] of OKA_ISLES) { for (let i = 0; i < n; i++) set('tree_termite', a + (i ? 6 : -3) + 2 * r(), b + (i ? -4 : 2), 90 * r(), { size: 1.7 + 0.8 * r(), sink: 0.2, tint: '#ffffff', room: 0 }); }
    for (const [u, v, t] of [[5, -112, 8], [-1, -99, -6]]) set('tree_oka_palm', u, v, t, { size: [1.5, 1.2, 1.2], sink: 0.3, room: 0 }); for (const [u, v, t] of [[57, -106, 174], [50, -92, 190]]) set('tree_oka_palm', u, v, t, { size: [1.5, 1.22, 1.2], sink: 0.3, room: 0 });
    for (const [u, v, t] of [[24, -44, 6], [40, -46, 14], [54, -34, 30], [34, -26, -8], [50, -18, 10]]) set('oka_tent', u, v, t, { sink: 0.2 }); set('oka_lodge', 34, -8, 0, { sink: 0.2, size: 0.9 }); set('walk_deck', 26, -57, 84, { h: OW + 1.0, sink: 0, room: 0 }); set('walk_deck', 32, -52, 20, { h: OW + 1.2, sink: 0, room: 0 }); set('walk_deck', 41, -36, 60, { h: OW + 1.5, sink: 0, room: 0 });
    for (const [u, v, t] of [[17, -62, 160], [20, -66, 175], [32, -66, 20], [36, -64, 35], [40, -60, 50]]) set('canoe', u, v, t, { h: 'water', sink: 0, room: 0, size: 1.15 });
    for (let i = 0; i < 170; i++) { const [f] = [OKA_C[i % 5 < 2 ? 0 : i % OKA_C.length]], q = f[1 + Math.floor(r() * (f.length - 2))], u = q[0] + 22 * (r() - 0.5), v = q[1] + 22 * (r() - 0.5), d = okaWet(u, v); if (d < -2 && d > -10 && hypot(u, v) < 190) set(r() < 0.6 ? 'bao_lilies' : 'del_lilies', u, v, 360 * r(), { h: 'water', sink: 0, size: 0.9 + 0.8 * r(), room: 0 }); }
    [[-18, -120], [-8, -122], [28, -132], [48, -128], [60, -88], [8, -86], [2, -80], [-60, -70], [-72, -74], [-96, -84], [-104, -88], [66, -64], [74, -60]].forEach(([u, v], i) => okaWet(u, v) < -3 && set('bao_lilies', u, v, i * 70, { h: 'water', sink: 0, size: 1.1, room: 0 }));
  },
  paths: OKA_WALK.map(p => ({ p, w: 1.8, kind: 'foot' })),
  trees: [...OKA_REEDS, ...spot(['tree_banyan', 'tree_oak'], [[56, -8, 0.75], [-72, -124, 0.8], [72, -108, 0.85], [104, -86, 0.7], [-6, -62 - 60, 0.4], [-158, -44, 0.7], [44, 88, 0.7], [112, 16, 0.6], [-30, 24, 0.6]]), ...spot(['tree_oka_palm_b'], [[-22, -100, 0.85], [-12, -104, 0.8], [-24, -128, 0.9], [-34, -126, 0.85], [-10, -124, 0.75], [-68, -99, 0.8], [-62, -102, 0.75], [-57, -99, 0.85], [84, -86, 0.85], [88, -90, 0.75], [97, -86, 0.9], [84, -110, 0.8], [96, -110, 0.85], [60, -46, 0.8], [62, -30, 0.85], [20, -30, 0.75], [24, -22, 0.85], [44, -4, 0.8], [64, -20, 0.75], [30, 2, 0.8]])],
  plant: [[9500, (u, v, h, rise, w) => {
    const d = okaWet(u, v), k = oIsle(u, v), far = hypot(u, v) > 205; if (d < 0.8 || hypot((u - 38) / 24, (v + 34) / 26) < 1) return null; if (k < 0.72) return null;
    if (k < 1.1 && d > 1.5) return pick(w, [[0.12, ['tree_oka_palm_b', 0.7 + 0.3 * step(w * 409)]], [0.10, ['tree_bush_rock', 0.8]], [0.07, ['tree_acacia', 0.6 + 0.3 * step(w * 97)]], [0.10, ['tree_shrub', 1.8]], [0.02, ['tree_fan_palm', 0.8]]]);
    if (d < 7) return w < 0.34 ? ['tree_reeds', 0.7 + 0.4 * step(w * 61)] : w < 0.5 ? 'tree_tussock' : null; if (far) return pick(w, [[0.02, ['tree_acacia', 0.6]], [0.03, 'tree_shrub'], [0.15, 'tree_tussock']]); return pick(w, [[0.008, ['tree_bush_rock', 0.8]], [0.01, ['tree_acacia', 0.6]], [0.02, ['tree_shrub', 1.5]], [0.03, ['tree_reeds', 0.6]], [0.15, 'tree_tussock']]);
  }]],
  fly: [
    { name: 'through the gate of leaning palms', sea: true, kind: 'between', way: [[40.7, -333.1, 42.4], [44.4, -253.4, 38], [43.7, -191.4, 27.9], [34, -126, 20.4], [29.6, -107.1, 12.4], [16.5, -77.2, 12.9], [-5.9, -55.9, 19.9], [-40.6, -37.9, 17.9], [-79.7, -11.9, 20.7], [-100.5, 24.8, 23.2], [-114.6, 78.2, 32.2], [-160.4, 133.7, 42.1]], room: 10 },
    { name: 'round the camp', sea: true, kind: 'round', way: [[98.7, -268.5, 93.9], [65.3, -198.6, 75.5], [67.6, -153.8, 72.3], [90.3, -109.6, 56.2], [113, -26, 44.4], [89.2, 24.3, 62.1], [36, 41, 65.4], [-13, 14.2, 62], [-30.5, -50.9, 60.2], [14.9, -135.5, 71.9], [31, -188.3, 86.1]], room: 12 },
  ],
};

// ---- The highlands of Madagascar: a village of tall red houses in front, the old hill village inside its ring wall, terraces of rice in every valley, hills of red-brown earth torn by gullies, granite domes far ahead.
const MD = 12, MDG_RIVER = [[36, 262, 16, 12.4, 0.3], [44, 200, 17, 12.0, 0.1], [58, 140, 18, 11.6, 0], [40, 92, 18, 11.3, 0], [29, 56, 18, 11.1, 0], [-8, 34, 18, 10.9, 0], [-40, 6, 18, 10.7, 0], [-42, -14, 18, 10.6, 0], [-24, -32, 18, 10.5, 0], [6, -48, 19, 10.4, 0], [34, -60, 20, 10.3, 0], [68, -66, 20, 10.1, 0], [98, -60, 20, 9.9, 0], [132, -46, 20, 9.4, 0.1], [170, -34, 20, 7.6, 0.3], [212, -26, 20, 3.0, 0.5], [252, -22, 22, -1.2, 0.4], [300, -20, 26, -1.6, 0]], mdgRiver = way(MDG_RIVER.map(q => [q[0], q[1], q[2] / 2]));
const MDG_HILLS = [[-150, -4, 66, 46, 19], [-92, 28, 60, 40, 25], [-150, 90, 80, 60, 28], [-52, 116, 70, 46, 26], [96, 96, 74, 44, 27], [94, -10, 44, 26, 12], [150, 20, 60, 44, 22], [-190, -80, 80, 50, 14], [190, 90, 60, 60, 16], [10, 190, 80, 44, 22], [-120, 190, 90, 50, 28], [128, 180, 80, 54, 24], [-226, 60, 70, 60, 20], [120, -128, 60, 34, 10]], MDG_RED = [[-126, -10, 16, 8], [-140, -20, 12, 5], [-96, 14, 18, 7], [-78, 20, 10, 6], [-60, 104, 14, 9], [84, 74, 20, 8], [110, 84, 14, 6], [76, -14, 26, 9], [104, -20, 14, 6], [142, -4, 14, 7], [156, 8, 10, 6], [40, -108, 13, 4], [100, -112, 14, 6], [120, -108, 12, 6], [20, 170, 20, 8], [-120, 62, 18, 8]];
const mdgHills = (u0, v0) => { const u = u0 + 9 * noise(u0 / 26, v0 / 26, 987), v = v0 + 9 * noise(u0 / 26, v0 / 26, 988); let q = 0; for (const [a, b, x, y, H] of MDG_HILLS) q = max(q, lump(u, v, a, b, x, y, H, 1.25)); return q; }, mdgRed = (u, v) => { let k = 9; for (const [a, b, x, y] of MDG_RED) k = min(k, hypot((u - a) / x, (v - b) / y) + 0.5 * noise(u / 7, v / 6, 995)); return k; };
const MDG_RING = [-38, -70], mdgTown = (u, v) => max(0, 1 - hypot((u + 24) / 80, (v + 114) / 38)), MDG_HOUSES = [];   // the village: rows close together round the foot of the hill village, every house looking down the hill; [u, v, form, turn]
for (const [R, a0, da, form] of [[37.5, 206, 19, 'babca-bc'], [50.5, 196, 14.6, 'cabacb-bwac'], [64.5, 214, 11.6, 'cbabca-babac'], [77.5, 296, 10.4, 'babcac']]) [...form].forEach((k, i) => { const a = (a0 + da * i) * RAD, c = Math.cos(a), s = Math.sin(a), m = R + 1.6 * (step(i * 3 + R) - 0.5); if (k !== '-') MDG_HOUSES.push([MDG_RING[0] + m * c, MDG_RING[1] + m * s, k, face(c, s) + 24 * (step(i * 7 + R) - 0.5)]); });
const MDG_ROADS = [[[-20, -340], [-14, -250], [-24, -180], [-22, -134], [-24, -116], [-14, -96], [4, -78], [14, -64], [22, -52], [28, -38], [44, -22], [50, -4], [46, 14], [62, 34], [70, 80], [82, 130], [78, 200], [90, 300]], [[-24, -125], [-46, -126.5], [-66, -119], [-82, -107], [-104, -112], [-150, -118], [-190, -128]]], mdgRoads = MDG_ROADS.map(P => way(P));
const MADAGASCAR = {
  id: 'madagascar', pic: 'af-farm-madagascar', name: 'the highlands of Madagascar', at: [-20, 47.25], bearing: 20, rim: [[0, 10, 238]], fade: 70, wob: 0.1, wild: 0, drain: true, alone: 460, kind: 0.85, cap: 38,
  rivers: [{ n: 'a red river', p: MDG_RIVER }],
  top(u, v, h) {
    const r = mdgRiver(u, v), lo = MD - 11 * smooth(140, 250, u); let q = lo + 9.5 * clamp((r - 5) / 62, 0, 1) ** 1.15 + 0.6 * G(u, v, 996) * smooth(10, 40, r) + mdgHills(u, v) * smooth(8, 34, r); const k = mdgRed(u, v); if (k < 1) q -= 2.6 * (1 - k); q = max(q, mix(q, MD + 12, smooth(0, 0.34, mdgTown(u, v))));
    const a = near(u, v, ...MDG_RING); if (a < 40) q = mix(q, MD + 18, smooth(38, 26, a)); return r < 9 ? min(q, lo + 0.4 + 1.2 * smooth(0, 9, r)) : q;
  },
  look(u, v, o) {
    bare(o); o.water = 'silt'; o.w = 1; const r = mdgRiver(u, v), H = mdgHills(u, v), k = mdgRed(u, v), t = mdgTown(u, v), a = near(u, v, ...MDG_RING); o.col = tone([0.72, 0.45, 0.29], [0.80, 0.61, 0.37], 0.42 + 0.95 * noise(u / 24, v / 24, 997)); if (k < 1.05) { o.col = [0.70, 0.36, 0.22]; return paint(o, 'redearth', 0.62 * smooth(1.05, 0.7, k)); }
    if (a < 40) { o.col = a < 24 ? [0.84, 0.60, 0.40] : [0.74, 0.55, 0.34]; return; } if (t > 0.18) { o.col = [0.82, 0.50, 0.33]; return; } if (r < 3) return; if (H < 10.5 && u < 176 && u > -200 && t < 0.05 && v > -150 && v < 190) paint(o, 'ricesteps', 1);
  },
  things: [['mdg_ring', ...MDG_RING, -14, { h: MD + 18, sink: 0.4, room: 0 }], ['mdg_house_a', -30, -62, 10, { size: 0.9 }], ['mdg_house_c', -28, -74, 60, { size: 0.9 }], ['mdg_house_c', -40, -58, -20, { size: 0.9 }], ['mdg_house_a', -24, -66, 40, { size: 0.8 }], ['mdg_house_c', -42, -80, 100, { size: 0.8 }], ...MDG_HOUSES.map(([u, v, k, t], i) => ['mdg_house_' + k, u, v, t, { sink: 0.3, size: 1.08, tint: k === 'w' ? undefined : ['#f0ded4', '#ffeee4', '#e6d2c8', '#f6e2d4'][i % 4] }]), ['mdg_church', 56, 22, 160, { size: 1.0, sink: 0.4 }], ['mdg_house_c', 36, 26, 10, {}], ['mdg_house_c', 42, 34, 40, {}], ['mdg_house_a', 30, 20, -20, { size: 0.8 }], ['mdg_house_c', 66, 36, 60, {}],
    ...[[78, -12, 0], [88, -8, 10], [96, -14, -10], [84, -20, 4], [94, -22, 20]].map(([u, v, t]) => ['mdg_tomb', u, v, t, { sink: 0.3 }]), ['mdg_kiln', 98, -42, 20, {}], ['mdg_kiln', 106, -40, 60, { size: 0.8 }], ['mdg_kiln', 8, -10, 10, {}], ['mdg_kiln', 14, -8, 60, { size: 0.8 }], ...[[72, -40], [78, -43], [68, -44], [84, -41], [-12, -8], [-8, -4], [-16, -14]].map(([u, v], i) => ['pli_stack', u, v, i * 40, { size: 0.8 }]), ['mdg_dome_a', -78, 246, 10, { sink: 5, size: 1.05 }], ['mdg_dome_b', 28, 244, -20, { sink: 4, size: 1.15 }], ['mdg_dome_b', -190, 176, 40, { sink: 4 }], ['mdg_dome_a', 150, 214, 70, { sink: 6, size: 0.9 }]],
  paths: MDG_ROADS.map((p, i) => i ? { p, w: 3, kind: 'foot' } : { p, w: 4.5, kind: 'dirt' }),
  trees: [...spot(['tree_ravenala'], [[-94, -124, 1.7], [44, -112, 1.6], [46, -96, 1.7], [38, -130, 1.6], [-100, -102, 1.5], [54, -104, 1.4], [-108, -126, 1.6], [24, -146, 1.7]]), ...spot(['tree_jacaranda'], [[-86, -80, 1.2], [36, -84, 1.0], [-100, -140, 1.1]]), ['tree_banyan', -48, -68, 1.15, 40], ...spot(['tree_eucalyptus'], [[-102, -84, 1.0], [-94, -80, 0.95], [-108, -78, 0.9], [100, -70 - 20, 0.9]]), ...spot(['tree_oak'], [[-6, -60, 0.6], [54, -116, 0.8], [62, 16, 0.7], [104, -4, 0.6], [88, 2, 0.7], [110, -20, 0.6], [26, 34, 0.6], [-84, -70, 0.6], [80, -110, 0.7]]), ...spot(['tree_palm', 'tree_banana'], [[-90, -132, 0.7], [48, -122, 0.7], [-20, -92, 0.5], [52, -92, 0.8], [32, -140, 0.7], [-84, -136, 0.9]])],
  plant: [[5600, (u, v, h, rise, w) => {
    const r = mdgRiver(u, v), H = mdgHills(u, v), t = mdgTown(u, v); if (r < 3 || t > 0.1 || near(u, v, ...MDG_RING) < 27 || mdgRoads.some(f => f(u, v) < 5) || mdgRed(u, v) < 1.1) return null; if (H < 10.5) { return H > 9 && w < 0.12 || u > 176 && w < 0.2 ? ['tree_oak', 0.4 + 0.3 * step(w * 71)] : w < 0.004 ? ['tree_ravenala', 0.8] : null; }
    const wood = H < 14 && noise(u / 22, v / 22, 998) > 0.12; return pick(w, [[wood ? 0.45 : 0.012, ['tree_oak', 0.4 + 0.3 * step(w * 71)]], [wood ? 0.1 : 0.02, ['tree_bush_rock', 0.7]], [0.02, ['tree_shrub', 1.3]], [0.12, 'tree_tussock']]);
  }]],
  fly: [
    { name: 'over the rice steps, between the granite domes', kind: 'between', sea: true, way: [[60, -340, 70], [62, -250, 54], [60, -170, 45], [48, -100, 39], [26, -40, 37], [8, 20, 38], [2, 80, 43], [-4, 130, 52], [-18, 190, 58], [-24, 246, 56], [-20, 320, 64]], room: 10 },
  ],
};

export default [VICTORIA, KARIBA, ZIMBABWE, MALAWI, TSINGY, BAOBABS, SKELETON, SOSSUS, OKAVANGO, MADAGASCAR];
