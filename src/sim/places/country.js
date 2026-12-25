// Bridges, roads, farms and a river village of South America. (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { Net, Relief } from '../ridges.js';
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, smooth, table } from './shape.js';

// ---- Tools
// Sharp mountains: tops [u, v, height, { g: how steep, n: edges, a0: how it is turned }], ranges [[[u, v, height]…], { face, gap … }]. Gives the height at (u, v), −99 where none stands.
const massif = (seed, floor, tops, ranges = []) => {
  const net = new Net(seed, () => floor); for (const [u, v, h, o] of tops) net.pyramid(u, v, h, { g: 1.4, ...o }); for (const [P, o] of ranges) net.chain(P.map(([x, y, z]) => ({ x, y, z })), { face: 1.1, ...o });
  const R = new Relief(net.segs, () => floor - 2, 20, net.tris); return (u, v) => R.at(u, v);
};
const steps = (h, s, edge = 0.34) => { const q = h / s, i = Math.floor(q); return s * (i + smooth(1 - edge, 1, q - i)); };   // a slope cut into terraces, each s metres high
// A river's middle line [[u, v, width, level]…]: metres to it, its level there and how far along (0 … 1).
const course = p => { const P = curve(p), f = lineAt(P.map(q => [q[0], q[1]])), o = { d: 0, y: 0, t: 0 }; return (u, v) => { o.d = f(u, v); o.y = P[f.i][3] + (P[f.i + 1][3] - P[f.i][3]) * f.k; o.t = f.t; return o; }; };
// A road that lies on a shelf of its own: line [[u, v, height]…]. (u, v, h, half, soft) gives the ground: the road's height half a road from its middle, h from half + soft on.
const shelf = P => { const f = lineAt(P.map(q => [q[0], q[1]])), g = (u, v, h, half = 4.5, soft = 5) => { const d = f(u, v); g.d = d; return d > half + soft ? h : mix(P[f.i][2] + (P[f.i + 1][2] - P[f.i][2]) * f.k, h, smooth(half, half + soft, d)); }; g.d = 0; return g; };
// The outline of a strip w metres to each side of a line: for a lake that lies in the bed of a river of the world.
const tube = (P, w) => { const L = curve(P, 14), n = L.length, side = (i, s) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [L[i][0] - (b[1] - a[1]) / l * w * s, L[i][1] + (b[0] - a[0]) / l * w * s]; }; return [...L.map((_, i) => side(i, 1)), ...L.map((_, i) => side(n - 1 - i, -1))]; };
const quad = (u, v, [a, b, w, d, turn = 0]) => { const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), x = u - a, y = v - b, p = Math.abs(x * c + y * s) - w / 2, q = Math.abs(-x * s + y * c) - d / 2; return Math.max(p, q); };   // metres to a field: middle, width, depth, turned
const paint = (o, style, s = 1) => { o.style = style; o.s = s; };
const land = (o, col, c = 1) => { o.col = col; o.c = c; };
const GOLD = [0.79, 0.63, 0.32], GREEN = [0.50, 0.66, 0.27], MEADOW = [0.55, 0.70, 0.30], RED = [0.70, 0.36, 0.21];
const rad = Math.PI / 180, row = (kind, P, gap, o, turn = 0) => along(P, gap).map(([u, v, t]) => [kind, u, v, t + turn, o]);   // a row of models along a line
const ends = (kind, ...P) => P.flatMap(p => [[...p[0], kind], [...p[p.length - 1], kind]].map(q => [q[0], q[1], kind]));   // both ends of a road want a way on
const fences = (...lines) => lines.flatMap(P => row('fence', P, 5.05, { sink: 0.1, room: 0 }));
const grove = (kinds, pts, lo = 0.8, hi = 1.15) => pts.map(([u, v], i) => [kinds[i % kinds.length], u, v, lo + (hi - lo) * ((i * 0.618 + 0.3) % 1), (i * 137) % 360]);   // single trees at these spots
const grid = (kind, [a, b, w, d, turn = 0], gapU, gapV, scale = 1) => { const c = Math.cos(turn * rad), s = Math.sin(turn * rad), out = [], n = Math.round(w / gapU), m = Math.round(d / gapV); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * w / n - w / 2, y = (j + 0.5) * d / m - d / 2, k = (i * 7 + j * 13) % 10 / 10; out.push([kind, a + x * c - y * s + k - 0.5, b + x * s + y * c + ((k * 3) % 1) - 0.5, scale * (0.88 + 0.24 * k), k * 360]); } return out; };   // an orchard
const pick = (w, list) => { for (const [p, k] of list) { if (w < p) return k; w -= p; } return null; };   // w 0 … 1: which plant, by its share
const JUNGLE = [[0.34, ['tree_jungle', 1.35]], [0.16, ['tree_jungle_tall', 1.2]], [0.20, ['tree_palm', 1.15]], [0.14, ['tree_fern', 1.8]], [0.05, 'tree_banyan']];

// ---- The rope bridge of the Incas over its gorge
const R_B = 54, R_RIVER = [[18, 104, 11, 33, 0.5], [24, 64, 12, 32.4, 0.5], [20, 25, 12, 31.4, 0.7], [10, -15, 13, 28, 1], [0, -50, 14, 24.4, 1], [-2, -80, 15, 22.4, 0.6], [2, -115, 15, 21, 0.5], [20, -155, 14, 18, 0.8], [62, -190, 14, 12.6, 0.9], [115, -214, 14, 6, 0.9], [165, -228, 15, 1, 0.6], [208, -240, 16, -1.6, 0]];
const rWide = v => mix(20.5, 34, smooth(4, -66, v)), rGorge = course(R_RIVER), rPeaks = massif(5, 50, [[-20, 132, 172, { g: 1.5, n: 5, a0: 0.5 }], [-92, 92, 138, { g: 1.5, n: 4 }], [102, 70, 154, { g: 1.75, n: 5, a0: 0.2 }], [94, 134, 158, { g: 1.7, n: 5 }], [-60, 150, 146, { g: 1.4, n: 5 }], [-4, 98, 90, { g: 1.7, n: 4 }]]);
const rPass = lineAt(curve([[22, 60], [33, 92], [46, 122], [58, 164], [64, 200]]));   // a gap between the peaks, the way out for a plane
// Two bowls of terraces that open to the gorge, one on each side.
const rBowl = (u, v, c, r) => { const d = Math.hypot(u - c[0], v - c[1]) - r; return d < 0 ? 0 : Math.min(33, d * 0.52); };
const rTerr = (u, v) => { const l = u < 0 ? rBowl(u, v, [-30, -44], 32) * smooth(-88, -66, v) * smooth(62, 30, v) : 0, r = u > 0 ? rBowl(u, v, [38, -36], 32) * smooth(-84, -60, v) * smooth(66, 34, v) : 0; return Math.max(l, r); };
const ROPE = {
  id: 'rope', pic: 'sa-bridge-rope', name: 'the rope bridge of the Incas', at: [-15.501, -71.813], bearing: 60, rim: [[-8, 40, 150], [0, -110, 135], [130, -205, 80]], fade: 45, clear: [[-8, 30, 125], [0, -110, 125], [130, -200, 70]], wild: 0,
  rivers: [{ n: 'the gorge of the rope bridge', p: R_RIVER }], water: 'milky',
  top(u, v) {
    const g = rGorge(u, v), w = rWide(v); let h = R_B + 1.3 * fbm(u / 34, v / 34, 5) * smooth(34, 50, g.d) + steps(rTerr(u, v), 4.1, 0.28) * smooth(26, 40, g.d); h = Math.max(h, rPeaks(u, v)); if (v > 50) h = Math.min(h, 57 + 1.5 * Math.max(0, rPass(u, v) - 13));
    if (g.d < w) h = Math.min(h, mix(g.y, h, clamp((g.d - 7) / (w - 7), 0, 1) ** 0.8)); return h;
  },
  look(u, v, o) {
    const g = rGorge(u, v).d, w = rWide(v), t = rTerr(u, v), m = rPeaks(u, v) > R_B + t + 1; o.biome = 'steppe'; o.farm = o.wood = 0; o.floor = R_B - 20; o.snow = 136;
    if (m) { o.rock = 1; o.tone = 0.35; land(o, [0.62, 0.60, 0.30]); return; }
    if (g < w + 3) { o.rock = 0.9; o.tone = 0.55; paint(o, 'greywall'); land(o, GOLD); return; }
    o.rock = 0; if (t > 1.5) { paint(o, 'terraces'); land(o, Math.floor(t / 4.1) % 2 ? [0.56, 0.68, 0.28] : [0.86, 0.67, 0.26]); } else { paint(o, 'gold', 0.9); land(o, GOLD); }
  },
  things: [['bridge_rope', -2, -72, 0, { size: 2, h: R_B + 0.1, sink: 0 }], ['bridge_inca', 20, 25, 0, { size: 1.9, h: R_B, sink: 0 }], ['cairn', 96, -103, 20, { size: 2.6 }], ['ter_house_a', -166, -140, 30, { size: 1.3, tint: '#c98a5c' }], ['ter_house_b', -150, -148, -10, { size: 1.3, tint: '#bb7a50' }]],
  paths: [{ p: curve([[-158, -136], [-120, -124], [-84, -100], [-60, -78], [-45.5, -72]], 6), w: 4, lay: true }, { p: curve([[-60, -78], [-58, -48], [-56, -20], [-40, 6], [-22, 21], [-8.5, 25]], 6), w: 3.6, lay: true }, { p: curve([[41.5, -72], [54, -64], [60, -46], [56, -20], [54, 6], [48.5, 25]], 6), w: 3.6, lay: true }, { p: curve([[54, -64], [68, -78], [82, -90], [92, -99]], 6), w: 3.6, lay: true }],
  trees: [...grove(['tree_cardon'], [[-36, -22], [50, -104], [44, -118], [84, -72], [-92, -88], [-104, -30], [92, -60], [-62, -112], [50, -30]], 0.9, 1.5), ...grove(['tree_rock_big', 'tree_rock_flat', 'tree_boulders', 'tree_rock_heap'], [[-44, -92], [-50, -104], [44, -94], [52, -88], [42, -110], [-34, 0], [-38, -40], [48, 8], [44, 48], [-70, -90], [66, -100], [-74, -116], [84, -96], [-28, 44], [56, -120], [-54, -122]], 0.8, 1.6)],
  plant: [[2600, (u, v, h, rise, w) => (h > 76 || rise > 0.5 || h < R_B - 3 ? null : pick(w, [[0.20, ['tree_tussock', 1.1]], [0.05, 'tree_scrub'], [0.02, 'tree_boulders'], [0.012, 'tree_opuntia']]))]],
  fly: [
    { name: 'up the gorge under the rope bridge', kind: 'under', way: [[170, -232, 27.6], [116, -216, 21.1], [62, -190, 14.2], [22, -156, 11.9], [2, -115, 11], [-2, -72, 9.6], [4, -44, 15.4], [14, -14, 27.4], [25, 18, 44], [36, 60, 43.8], [46, 110, 31], [58, 164, 41.7]], room: 9 },
    { name: 'through the stone arch', kind: 'through', way: [[-30, -220, 65.6], [-14, -150, 37.5], [-2, -90, 45.9], [6, -40, 25.6], [14, -6, 16.2], [20, 25, 12.7], [25, 56, 21.1], [34, 92, 21.8], [46, 122, 18.1], [58, 164, 33.7]], room: 9 },
  ],
};

// ---- The long white bridge over the Paraná
const P_E = [Math.cos(40 * rad), Math.sin(40 * rad)], P_K = 1.3, pOn = t => [t * P_E[0], -10 + t * P_E[1]], P_DECK = 3.4 + 16 * P_K - 0.2, P_L = -195, P_R = 357.5;   // along the bridge: metres from its middle
const pBank = (u, v) => { const t = u * P_E[0] + (v + 10) * P_E[1], s = Math.abs(-u * P_E[1] + (v + 10) * P_E[0]), out = Math.max(P_L - t, t - P_R); return out < -7 ? -99 : P_DECK - 0.17 * Math.max(0, out - 5) - 0.55 * Math.max(0, s - 6.5) - 0.5 * smooth(0, -1.5, out); };   // the earth banks at both ends; they run on for 7 m just under the deck, or the ground's triangles pull the road down where it meets the bridge
const PARANA = {
  id: 'paranabridge', pic: 'sa-bridge-river', name: 'the bridge over the Paraná', at: [-30.704, -60.428], bearing: 40, rim: [[0, 0, 235], [250, 200, 180], [-150, -140, 140]], fade: 60, clear: [], wild: 0, water: 'brown',
  lakes: [{ n: 'the Paraná', level: 3.4, ring: [[20, -232], [24, -190], [30, -160], [24, -132], [6, -112], [-18, -98], [-48, -86], [-74, -64], [-86, -25], [-90, 20], [-98, 65], [-122, 115], [-146, 170], [-150, 226], [-118, 262], [-84, 240], [-58, 190], [-26, 148], [18, 120], [60, 96], [92, 66], [122, 32], [152, -8], [176, -52], [186, -104], [178, -160], [150, -222], [90, -250]] }],
  land: (u, v, h) => mix(4.9 + 0.9 * fbm(u / 40, v / 40, 9), h, 0.12),
  top: (u, v, h) => Math.max(h, pBank(u, v)),
  look(u, v, o) { o.biome = 'meadow'; o.farm = 0; o.wood = 0; o.rock = 0; land(o, [0.47, 0.64, 0.28], 0.9); o.w = smooth(290, 190, Math.hypot(u, v)); },
  build({ set }) {
    const o = { size: P_K, h: 3.4, sink: 0 }; set('bridge_parana', ...pOn(0), 40, o); for (const t of [-178.75, -146.25, 146.25, 178.75, 211.25, 243.75, 276.25, 308.75, 341.25]) set('bridge_ramp', ...pOn(t), 40, o);
  },
  paths: [{ p: [[-191, 0], [-240, 0], [-282, 0], [-310, 0], [-330, 0]].map(q => pOn(q[0])), w: 7, kind: 'road' }, { p: [353.5, 390, 430, 470, 505].map(pOn), w: 7, kind: 'road' }], roads: [pOn(-330), pOn(505)],
  trees: [...grove(['tree_ceibo'], [[-36, -104], [-26, -112], [-14, -106], [-6, -116], [4, -122], [-20, -122], [-46, -110], [10, -134], [-110, -52], [-118, -40], [-108, -34], [-126, -58], [-122, 4], [-134, 14], [-128, 26], [-144, 34], [-152, 60], [-142, 72], [-168, 108], [-176, 130], [88, 84], [98, 78], [108, 86], [118, 72], [128, 64], [140, 58], [150, 44], [60, 118], [72, 112], [40, 138], [24, 146], [8, 160], [176, 22], [188, 8], [196, 20], [206, -16], [214, -40], [222, -28], [160, 84], [172, 92]], 1.0, 1.7), ...grove(['tree_oak', 'tree_oak', 'tree_shrub'], [[-44, -98], [-60, -96], [-70, -104], [-100, -44], [-98, -20], [-110, 14], [-116, 48], [-134, 92], [100, 92], [114, 94], [130, 76], [52, 128], [30, 150], [184, 32], [200, -4], [208, 4], [152, 64], [-84, -120], [-120, -70], [-140, -20]], 0.8, 1.2)],
  plant: [[1500, (u, v, h, rise, w) => (h < 4.4 || Math.abs(-u * P_E[1] + (v + 10) * P_E[0]) < 15 ? null : noise(u / 48, v / 48, 8) > 0.12 ? pick(w, [[0.16, 'tree_oak'], [0.08, 'tree_ceibo'], [0.14, 'tree_shrub']]) : pick(w, [[0.02, 'tree_oak'], [0.05, 'tree_shrub']]))]],
  fly: [
    { name: 'between the towers under the long bridge', kind: 'under', way: [[130, -220, 20.6], [90, -150, 10.6], [46, -84, 9.5], [0, -10, 9.5], [-46, 66, 9.5], [-96, 150, 12.6], [-120, 230, 22.6]], room: 9 },
  ],
};

// ---- The trestle and the rope bridge between the giant trees of the Amazon
const AB_LAKE = [[-38, -232], [-52, -170], [-56, -130], [-52, -98], [-46, -78], [-56, -48], [-84, -30], [-120, -20], [-126, 2], [-95, 14], [-55, 12], [-22, 18], [2, 32], [17, 60], [18, 98], [44, 98], [46, 60], [50, 30], [46, 5], [34, -18], [24, -38], [26, -62], [42, -80], [76, -92], [106, -112], [112, -146], [96, -192], [66, -232]], abShore = ringAt(AB_LAKE);
const AB_ROAD = curve([[-205, -205], [-140, -158], [-92, -118], [-52, -84], [-6, 26], [2, 54], [-6, 90], [-22, 126], [-32, 170], [-30, 222]], 8), abRoad = lineAt(AB_ROAD);
const AMAZONBRIDGE = {
  id: 'amazonbridge', pic: 'sa-bridge-amazon', name: 'the bridges of the forest people', at: [-5.417, -60.985], bearing: 42, r: 215, fade: 60, clear: [], water: 'black',
  lakes: [{ n: 'the dark lagoon', level: 0.9, ring: AB_LAKE }],
  land: (u, v, h) => mix(2.9 + 0.7 * fbm(u / 30, v / 30, 13), h, smooth(110, 210, Math.hypot(u, v))),
  look(u, v, o) { const d = abShore(u, v); o.biome = 'rain'; o.farm = 0; o.rock = 0; o.wood = smooth(6, 24, Math.min(d, abRoad(u, v) - 4)); land(o, [0.33, 0.50, 0.22], 0.9); o.wild = smooth(100, 140, Math.hypot(u, v + 20)); },
  things: [
    ['bridge_tree', 0.4, -49.6, 2, { size: [2.44, 1.7, 1.9], h: -8.2, sink: 0 }], ['hut_thatch_a', -88, -78, 24, { h: 2.6, sink: 0, size: 1.7 }], ['hut_thatch_b', -42, -108, 10, { h: 2.4, sink: 0, size: 1.6 }], ['hut_thatch_a', 72, -70, -24, { h: 2.5, sink: 0, size: 1.7 }], ['hut_thatch_b', 98, -86, -34, { h: 2.4, sink: 0, size: 1.7 }],
    ...[['b', -98, 30, 14], ['a', -78, 28, 8], ['a', -60, 26, 0], ['b', -40, 30, -4], ['a', -22, 36, -12], ['a', -84, 52, 4], ['b', -30, 60, -20], ['a', -52, 48, 10], ['a', -20, 88, -60], ['b', -46, 84, 6], ['a', 10, 78, 40], ['a', -40, 112, 30], ['b', 58, 48, 30], ['a', 66, 24, 40], ['a', 60, 74, 20], ['a', -112, 44, 20]].map(([k, u, v, t]) => ['hut_thatch_' + k, u, v, t, { size: 1.35 }]), ['maloca', -70, 76, 0, { size: 1.2 }],
    ...[[-26, -96, 0.95], [-14, -104, 1], [-4, -92, 0.8], [6, -106, 1.05], [-20, -112, 0.9], [16, -96, 0.75], [44, -104, 1], [56, -110, 1.05], [66, -100, 0.9], [52, -98, 0.8], [36, -112, 0.9], [78, -112, 1], [18, -66, 0.8], [10, -72, 0.7], [20, -78, 0.9], [2, -66, 0.6], [30, 2, 0.7], [34, 10, 0.8], [-88, -8, 0.8], [-100, -4, 0.9], [-74, -12, 0.7]].map(([u, v, k], i) => ['lily_giant', u, v, i * 77, { size: k, h: 'water', sink: 0, room: 0 }]),
    ...[[-29, -98, 30], [-33, -88, 65], [56, -80, 160], [-62, 8, 8], [-46, 9, -6], [-84, 9, 4], [-6, 14, 60], [-26, 12, 170], [22, -20, 100]].map(([u, v, t]) => ['canoe', u, v, t, { size: 1.25, h: 'water', sink: 0.1, room: 0 }]),
  ],
  trees: [['tree_kapok', -78, -50, 1.7, 20], ['tree_kapok', 44, -44, 1.6, 200], ...grove(['tree_kapok'], [[-120, 110], [30, 160], [110, 60], [96, 170], [-60, 176]], 0.7, 0.95), ...grove(['tree_palm'], [[-104, -84], [-98, -98], [-66, -94], [-72, -112], [-92, -64], [84, -58], [104, -70], [60, -56], [-34, 46], [-70, 42], [22, 70], [54, 58], [-12, 104], [78, 10], [-60, -108]], 0.9, 1.3)],
  free: [[-5, 60, 26], [-50, 50, 30], [-60, -92, 20], [80, -84, 20]],
  plant: [[900, (u, v, h, rise, w) => { const d = abShore(u, v), r = abRoad(u, v); if (d < 3 || r < 8) return null; const vil = v > 14 && v < 118 && u < 26 && u > -120; return vil && d > 6 ? pick(w, [[0.09, 'tree_palm'], [0.05, 'tree_jungle'], [0.12, ['tree_fern', 1.3]]]) : pick(w, JUNGLE); }]],
  paths: [{ p: AB_ROAD, w: 6, kind: 'red' }], roads: ends('red', AB_ROAD),
  fly: [
    { name: 'between the two giant trees', kind: 'between', way: [[60, -220, 35.1], [20, -140, 23.1], [-10, -60, 21.1], [-2, 10, 22.1], [16, 70, 22.3], [24, 140, 27.2], [20, 220, 38]], room: 9 },
  ],
};

// ---- The steel viaduct of the train to the clouds
// The track on the viaduct is a piece of a circle (the model's own, 1.3 times as big), turned so that the train comes from the lower left and bends to the right.
const V_K = 1.3, V_R = 160 * V_K, V_TOP = 72, V_MID = [62, 4], V_A = 17, vOn = a => { const f = (V_A - a) * rad, m = V_A * rad; return [V_MID[0] - V_R * (Math.sin(f) - Math.sin(m)), V_MID[1] + V_R * (Math.cos(f) - Math.cos(m)), V_A - a]; };   // a: degrees from its middle, −23.2 … 23.2; the last number: which way the track runs
const [V0, V1] = [vOn(-23.18), vOn(23.18)];
const V_RAILS = [curve([[-118, -232, 40], [-106, -190, 49], [-86, -140, 60], [-56, -90, 69], [V0[0] - 30.5, V0[1] - 25.8, 71.6], [V0[0], V0[1], 71.6]], 6), curve([[V1[0], V1[1], 71.6], [V1[0] + 26, V1[1] - 3, 71.6], [V1[0] + 58, V1[1] - 14, 71], [V1[0] + 86, V1[1] - 42, 69], [V1[0] + 98, V1[1] - 78, 67]], 6)];
const vShelf = V_RAILS.map(shelf), V_BED = [[186, 204, 40], [152, 170, 52], [120, 140, 56], [90, 104, 51], [68, 46, 42], [58, 2, 34], [70, -40, 32], [92, -90, 32], [104, -150, 31], [98, -232, 30]], vBed = lineAt(curve(V_BED).map(q => [q[0], q[1]])), V_BEDY = curve(V_BED);
const vHills = massif(23, 60, [[10, 74, 124, { g: 1.05, n: 6 }], [-28, 104, 112, { g: 1.1, n: 5 }], [46, 112, 136, { g: 1.0, n: 6 }], [116, 60, 120, { g: 1.0, n: 6 }], [154, 98, 126, { g: 1.0, n: 5 }], [176, 62, 116, { g: 1.0, n: 6 }], [200, 8, 104, { g: 0.95, n: 5 }]]);
const vFar = massif(29, 50, [[28, 172, 166, { g: 1.15, n: 6 }], [74, 196, 172, { g: 1.1, n: 6 }], [118, 226, 150, { g: 1.15, n: 6 }], [-116, 128, 104, { g: 1.35, n: 5 }], [-150, 92, 82, { g: 1.3, n: 5 }], [-72, 162, 98, { g: 1.3, n: 5 }]]);
const VIADUCT = {
  id: 'viaduct', pic: 'sa-bridge-viaduct', name: 'the viaduct of the train to the clouds', at: [-24.0, -66.4], bearing: 320, rim: [[20, 10, 215], [40, 140, 130], [0, -130, 150], [190, -20, 110], [-105, -200, 105]], fade: 50, clear: [[20, 0, 200], [40, 130, 110], [0, -130, 120], [190, -20, 100]], wild: 0, kind: 0.62,
  top(u, v) {
    let h = 71.2 - 0.17 * Math.max(0, -u - 40) - 0.0009 * Math.max(0, -u - 40) ** 2 + 1.6 * fbm(u / 40, v / 40, 23); h = Math.max(h, 44);   // the golden slope falls away to the left
    if (u > 100) h += 0.10 * (u - 100); h = Math.max(h, vHills(u, v), vFar(u, v));
    const d = vBed(u, v), y = V_BEDY[vBed.i][2], w = 58 + 9 * noise(u / 26, v / 26, 24), cut = y + (h - y) * clamp((d - 10) / (w - 10), 0, 1) ** 1.15; h = Math.min(h, cut + (d > 12 ? 2.2 * noise(u / 13, v / 13, 25) * smooth(12, 30, d) * smooth(w, 40, d) : 0));
    for (const f of vShelf) h = f(u, v, h, 3.4, 6); return h;
  },
  look(u, v, o) {
    const d = vBed(u, v), a = vHills(u, v), b = vFar(u, v), g = Math.max(a, b) > 72; o.biome = 'desert'; o.farm = o.wood = 0; o.floor = 20; o.snow = 400;
    if (g && b > a) { o.rock = 1; o.tone = 0.5; o.snow = v > 140 && u > 0 ? 136 : 400; land(o, [0.62, 0.52, 0.40]); } else if (g) { o.rock = 1; o.tone = 0; paint(o, 'stripes', 0.58); land(o, [0.72, 0.42, 0.30]); }
    else if (d < 10) { o.rock = 0; paint(o, 'gravel'); land(o, [0.72, 0.66, 0.56]); } else if (d < 60) { o.rock = 0.6; o.tone = 0; paint(o, 'clay'); land(o, [0.74, 0.44, 0.28]); } else { o.rock = 0; paint(o, 'gold', 0.9); land(o, GOLD); }
  },
  things: [
    ['viaduct', V_MID[0] + 2.46, V_MID[1] - 8.03, 180 + V_A, { size: V_K, h: V_TOP, sink: 0, room: 0 }], ...[-17.6, -13.3, -9.05, -4.8, -0.55].map((a, i) => { const [u, v, t] = vOn(a); return [i ? 'train_car' : 'train_loco', u, v, t + 180, { size: V_K, h: V_TOP, sink: 0, room: 0 }]; }),
    ['puna_chapel', -70, 6, 14, { size: 2.1 }], ['pam_station', -138, -236, 70], ['est_barn', V1[0] + 112, V1[1] - 84, 100],
  ],
  paths: [...V_RAILS.map(P => ({ p: P.map(q => [q[0], q[1]]), w: 4.4, kind: 'rail', lay: true })), { p: curve([[-70, -2], [-64, -22], [-76, -40], [-62, -58], [-50, -72], [-34, -84], [-30, -110], [-44, -160], [-60, -230]], 6), w: 3.4, lay: true }],
  trees: [...grove(['tree_cardon', 'tree_cardon', 'tree_candelabra'], [[-104, -84], [-52, 28], [-96, 26], [-40, 6], [-112, -20], [-26, 34], [-58, -36], [-120, 40], [-10, 40], [-84, -108], [122, -60], [-34, -22], [-90, 58], [132, -96], [-130, -60]], 0.9, 1.5), ...grove(['tree_rock_big', 'tree_boulders', 'tree_rock_heap'], [[40, -76], [52, -104], [30, -92], [88, -44], [100, -70], [112, -100], [80, 30], [46, -50], [120, -30], [72, -120], [130, 8], [20, -60], [96, -6], [84, -78], [48, 34]], 0.8, 1.7), ...grove(['tree_rock_crag'], [[108, -58], [122, -84], [134, -44], [116, -36], [138, -112], [126, -128], [104, -92], [30, -64], [24, -104]], 1.6, 3)],
  plant: [[2400, (u, v, h, rise, w) => (rise > 0.5 || h > 82 ? null : vBed(u, v) > 56 ? pick(w, [[0.13, ['tree_tussock', 1]], [0.05, 'tree_scrub'], [0.012, 'tree_boulders'], [0.012, 'tree_cardon']]) : pick(w, [[0.03, 'tree_boulders'], [0.02, 'tree_scrub'], [0.02, 'tree_rock_heap']]))]],
  fly: [
    { name: 'under the viaduct', kind: 'through', way: [[110, -250, 22.1], [104, -160, 19.4], [92, -90, 18], [80, -40, 18.5], [75.5, 3, 14], [78, 50, 14.5], [92, 104, 14.8], [120, 140, 15.2], [152, 170, 30.6], [196, 214, 27.5]], room: 9 },
  ],
};

// ---- Ruta 40 through Patagonia
const F_ROAD = v => -50 + (v + 185) * 0.4444, F_TURN = Math.atan2(1, 0.4444) / rad;   // the road runs dead straight: right of the middle at v, and the way it points
const F_RIVER = [[16, 236, 8, 35.2], [-12, 206, 9, 35.1], [-46, 166, 10, 35], [-84, 132, 12, 34.9], [-62, 96, 13, 34.8], [-84, 60, 14, 34.7], [-128, 36, 15, 34.6], [-162, 2, 16, 34.4], [-200, -24, 17, 28, 0.8], [-236, -46, 17, 15, 1], [-262, -58, 17, 13, 0.4]];
const fMesas = [[[[66, -66], [98, -72], [134, -50], [172, -8], [166, 42], [120, 50], [92, 20], [76, -18]], 17], [[[2, 142], [44, 132], [76, 144], [80, 174], [40, 190], [0, 176]], 20], [[[140, 118], [182, 104], [232, 130], [236, 182], [180, 196], [146, 162]], 19], [[[-206, 62], [-156, 78], [-146, 104], [-194, 122], [-236, 92]], 12]].map(([P, H]) => [ringAt(curve(P, 6, true)), H]);
const fSide = { d: 99 }, fMesa = (u, v) => { let h = 0; fSide.d = 99; for (const [f, H] of fMesas) { const d = f(u, v) + 3.5 * noise(u / 9, v / 9, 31) + 2 * noise(u / 4.5, v / 4.5, 32); if (Math.abs(d) < Math.abs(fSide.d) || d < fSide.d) fSide.d = d; if (d < 26) h = Math.max(h, table(d, H, 5, 0.3, 24)); } return h; };
const fRange = massif(37, 38, [], [[[[-232, 236, 92], [-186, 246, 106], [-140, 240, 112], [-96, 250, 116], [-52, 252, 122], [-8, 256, 116], [40, 262, 100], [92, 258, 92], [146, 262, 88], [204, 252, 80]], { face: 0.95, gap: [24, 40], saddle: [0.55, 0.8] }]]);
const fTooth = massif(38, 60, [[-46, 246, 186, { g: 3.0, n: 5, a0: 0.4, crystals: 1.6 }], [-66, 248, 150, { g: 3.2, n: 5 }], [-26, 250, 146, { g: 3.0, n: 4 }], [-136, 238, 138, { g: 3.0, n: 5 }], [-152, 242, 124, { g: 3.0, n: 4 }], [-10, 254, 130, { g: 2.8, n: 5 }]]);
const RUTA40 = {
  id: 'ruta40', pic: 'sa-road-ruta40', name: 'Ruta 40', at: [-44.586, -71.559], bearing: 300, rim: [[0, 0, 225], [-60, -120, 160], [-190, -30, 95], [-110, 230, 130], [40, 245, 125], [160, 215, 125]], fade: 45, clear: [[0, 0, 210], [-60, -120, 140], [-190, -30, 80], [-100, 230, 110], [40, 240, 110], [160, 210, 110]], wild: 0, water: 'turquoise',
  rivers: [{ n: 'the river beside Ruta 40', p: F_RIVER }],
  top(u, v) { const h = 36.4 + 1.1 * fbm(u / 50, v / 50, 30) * smooth(6, 22, Math.abs(u - F_ROAD(v))); return Math.max(h + fMesa(u, v), v > 170 ? Math.max(fRange(u, v), fTooth(u, v)) : 0); },
  look(u, v, o) {
    o.biome = 'steppe'; o.farm = o.wood = 0; o.floor = 30; const r = v > 170 ? fRange(u, v) : -99, t = v > 170 ? fTooth(u, v) : -99; o.snow = 400;
    if (Math.max(r, t) > 42) { o.rock = 1; o.tone = 0.7; o.snow = t > r ? 230 : 84; if (t > r) paint(o, 'granite'); land(o, [0.50, 0.52, 0.34]); return; }
    o.rock = 0; const m = fMesa(u, v); if (m > 0.6 && fSide.d > -7) { paint(o, 'tepui'); land(o, [0.80, 0.62, 0.36]); } else { paint(o, 'gold', 0.9); land(o, GOLD); }
  },
  things: [
    ['pier', 209, 385, 0, { h: 'water', sink: 0 }], ['boat_fish_b', 217, 392, 100, { h: 'water', sink: 0 }], ['ush_house_b', 198, 349, -80, { tint: '#e8b54a' }], ['ush_house_a', 219, 352, 75, { tint: '#6f9fb8' }],   // behind the range the road comes down to a small harbour
    ['ruta_house', -18, -34, F_TURN, { size: 1.6 }], ...fences(...[-1, 1].map(s => [[F_ROAD(-176) + s * 9.6, -176], [F_ROAD(s < 0 ? -52 : 96) + s * 9.6, s < 0 ? -52 : 96]]), [[F_ROAD(-14) - 9.6, -14], [F_ROAD(96) - 9.6, 96]], [[F_ROAD(-80) - 18, -80], [-150, -58]], [[F_ROAD(-90) + 19, -90], [150, -104]], [[F_ROAD(-14) - 9.6, -14], [-24, -4]], [[-24, -4], [-36, -28]]),
    ['gate_wood', F_ROAD(-80) - 14, -80, -8, { sink: 0.1 }], ['gate_wood', F_ROAD(-90) + 14.5, -90, -4, { sink: 0.1 }],
  ],
  trees: [...grove(['tree_poplar'], [[-36, -50], [-40, -44], [-44, -38], [-43, -31], [-40, -24], [-35, -18], [-29, -13], [-23, -9], [-47, -46], [-50, -34]], 1.3, 1.8), ...grove(['tree_rock_big', 'tree_boulders'], [[70, -76], [88, -80], [62, -52], [104, -78], [66, -30], [58, -66], [126, -64]], 0.7, 1.3), ...grove(['tree_shrub', 'tree_scrub'], [[-70, -84], [-46, -98], [20, -100], [44, -108], [-90, -50], [-60, -20], [-100, 0], [-20, 40], [40, 40], [-60, 20], [30, -60], [-120, -90], [80, -110], [-84, 90], [-104, 70]], 0.9, 1.6)],
  plant: [[2600, (u, v, h, rise, w) => (rise > 0.4 || h > 70 || Math.abs(u - F_ROAD(v)) < 11 ? null : pick(w, [[0.12, ['tree_tussock', 1.1]], [0.03, 'tree_shrub'], [0.03, 'tree_scrub'], [0.006, 'tree_boulders']]))]],
  paths: [{ p: [...curve([[47, -404], [34, -372], [6, -332], [-24, -296], [-50, -262], [-62, -230], [F_ROAD(-196), -196], [F_ROAD(-170), -170]], 6), [F_ROAD(-100), -100], [F_ROAD(40), 40], [F_ROAD(180), 180], [F_ROAD(262), 262], [168, 300], [193, 330], [206, 346], [209, 361]], w: 7, kind: 'road' }], 
  fly: [
    { name: 'low over Ruta 40', kind: 'over', way: [[-54, -200, 17.6], [-24, -120, 11.6], [10, -40, 10.6], [46, 40, 12.6], [86, 110, 21.5], [116, 170, 41.6], [132, 216, 42.9], [140, 262, 26.5]], room: 9 },
    { name: 'between the needles of rock', kind: 'between', way: [[-20, -150, 33.5], [-50, 0, 48.1], [-88, 120, 75.8], [-101, 243, 34.9], [-108, 320, 87.6]], room: 12 },
  ],
};

// ---- The red road through the Amazon
const T_MID = [[-32, 286], [-26, 262], [-6, 206], [0, 176], [0, 60], [-1, 20], [-8, -18], [-30, -60], [-56, -90], [-82, -124], [-90, -160], [-90, -232]], T_LAKE = tube(T_MID, 12), tRiver = lineAt(curve(T_MID, 14)), T_ROAD = curve([[196, -240], [150, -176], [104, -112], [62, -60], [30, -8], [0, 16], [-30, 36], [-72, 66], [-112, 104], [-148, 152], [-176, 214]], 8), tRoad = lineAt(T_ROAD);
const TRANSAMAZON = {
  id: 'transamazon', pic: 'sa-road-amazon', name: 'the Trans-Amazonian Highway', at: [-7.65, -65.6], bearing: 60, r: 235, fade: 60, clear: [], water: 'deep',
  lakes: [{ n: 'the Purus', level: 0.9, ring: T_LAKE }],
  land: (u, v, h) => { const d = Math.abs(tRiver(u, v)); return mix(4.2 + 0.03 * d + 0.9 * fbm(u / 40, v / 40, 41), h, 0.35 * smooth(60, 200, d)); },
  top: (u, v, h) => { const d = tRiver(u, v); return d < 26 && d > 12 ? Math.max(h, 0.9 + 3.2 * smooth(12, 17, d)) : h; },
  look(u, v, o) { const d = tRiver(u, v), e = tRoad(u, v); o.biome = 'rain'; o.farm = 0; o.rock = 0; o.wood = smooth(18, 26, d) * smooth(5, 12, e); land(o, d < 18 ? RED : [0.30, 0.50, 0.20], 1); if (d < 19 || e < 9 || Math.hypot(u - 52, v - 6) < 17) paint(o, 'redearth', d < 19 ? 1 : e < 9 ? smooth(10, 4, e) : 0.95); o.wild = smooth(90, 130, Math.hypot(u, v + 30)); },
  things: [['hut_thatch_a', 56, 6, 10, { size: 1.9 }], ['canoe', -10, -34, 66, { size: 1.2, h: 'water', sink: 0.1, room: 0 }]],
  trees: [['tree_kapok', -62, -30, 1.7, 10], ['tree_kapok', 88, 26, 1.6, 160], ...grove(['tree_kapok'], [[-130, 60], [-60, 150], [40, 180], [130, 130], [-10, 240], [150, 40], [-150, -40]], 0.75, 1.05), ...grove(['tree_palm'], [[40, 26], [70, 24], [80, -4], [-24, -28], [-40, -50], [10, -60], [22, -86], [-34, 4], [-16, 46], [-44, -76], [96, -30], [88, -18], [-28, -8]], 1.0, 1.5), ...grove(['tree_oak', 'tree_banyan'], [[20, -92], [30, -104], [6, -84], [-24, -96]], 1.3, 1.7)],
  plant: [[1000, (u, v, h, rise, w) => { const d = tRiver(u, v), e = Math.min(tRoad(u, v), tRoad(u, v + 9)); if (d < 18 || e < 9 || Math.hypot(u - 54, v + 2) < 25) return null; return d < 24 ? pick(w, [[0.3, ['tree_fern', 1.4]], [0.06, 'tree_palm']]) : pick(w, JUNGLE); }]],
  paths: [{ p: T_ROAD, w: 7, kind: 'red' }], roads: ends('red', T_ROAD),
  fly: [
    { name: 'down the river over the wooden bridge', kind: 'over', way: [[-90, -230, 33.1], [-86, -150, 23.1], [-54, -90, 20.1], [-20, -40, 19.1], [-2, 14, 19.1], [0, 90, 20.1], [-4, 190, 23.1], [-28, 270, 35.1]], room: 9 },
  ],
};

// ---- The hairpins over the Andes
// The road: a stretch on the flat, ten legs up the ravine, the gallery, the saddle and down behind. Its height grows with the way.
const H_LEGS = 9, H_GAP = 13.5, hLeg = [], H0 = 40, H1 = 98, H2 = 40;
for (let i = 0; i < H_LEGS; i++) { const s = i % 2 ? 1 : -1, w = 27 - i * 0.9, y = 2 + i * H_GAP; hLeg.push([s * -w * 0.98, y - 1.5], [0, y], [s * w, y + 1.5], [s * (w + 6.2), y + H_GAP * 0.5]); }
const H_P = curve([[-52, -262], [-50, -215], [-50, -172], [-46, -138], [-34, -112], [-12, -98], [6, -86], [4, -70], [-14, -58], [-28, -46], [-22, -32], [2, -28], [28, -22], [33, -10], ...hLeg.slice(1), [-26, 124], [-6, 129], [22, 131], [40, 134], [46, 146], [32, 158], [6, 166], [-6, 177], [8, 187], [38, 190], [64, 196], [71, 207], [58, 217], [30, 221], [19, 231], [34, 241], [66, 239], [100, 231], [132, 234], [160, 226]], 4);
const hSum = [0]; for (let i = 1; i < H_P.length; i++) hSum.push(hSum[i - 1] + Math.hypot(H_P[i][0] - H_P[i - 1][0], H_P[i][1] - H_P[i - 1][1]));
const hAt = v0 => hSum[H_P.findIndex(q => q[1] > v0)], hA = hAt(-10), hB = hAt(150), hEnd = hSum[hSum.length - 1], H_ROAD = H_P.map((q, i) => [q[0], q[1], hSum[i] < hA ? H0 : hSum[i] < hB ? H0 + (H1 - H0) * (hSum[i] - hA) / (hB - hA) : mix(H1, H2, clamp((hSum[i] - hB - 6) / (hEnd - hB - 14), 0, 1))]), hShelf = shelf(H_ROAD);
const hWalls = massif(47, 40, [[-104, 52, 186, { g: 1.35, n: 5, a0: 0.3 }], [-70, 104, 158, { g: 1.4, n: 5 }], [-150, 84, 168, { g: 1.35, n: 5 }], [-140, -12, 140, { g: 1.4, n: 5 }], [-66, -2, 92, { g: 1.6, n: 4 }], [-66, -80, 72, { g: 1.3, n: 4 }], [108, 62, 184, { g: 1.35, n: 5, a0: 0.1 }], [82, 120, 150, { g: 1.35, n: 5 }], [148, 0, 150, { g: 1.35, n: 5 }], [64, 34, 104, { g: 1.7, n: 4 }], [76, -14, 86, { g: 1.6, n: 5 }], [-34, 176, 116, { g: 1.4, n: 5 }]]);
const hY = (u, v) => hShelf(u, v, 0);
const HAIRPINS = {
  id: 'hairpins', pic: 'sa-road-andes', name: 'the hairpin bends', at: [-27.0, -66.5], bearing: 300, rim: [[-10, 0, 200], [0, 170, 130], [-20, -140, 140], [82, 215, 108]], fade: 45, clear: [[-10, 0, 185], [0, 160, 115], [-20, -140, 120], [82, 215, 96]], wild: 0,
  top(u, v) {
    let h = v < -12 ? H0 : v < 142 ? H0 + (H1 - H0) * (v + 12) / 154 : mix(H1, H2, smooth(148, 246, v)); h += 1.5 * fbm(u / 26, v / 26, 48);
    if (v < -20) h -= 5 * smooth(-22, -70, v) * smooth(-10, 30, u) * smooth(120, 60, u);   // the front falls away a little on the right
    const free = 31 + 3 * noise(v / 17, 2.5, 49), side = Math.abs(u) - free; if (side > 0 && v > -15 && v < 150) h += 0.5 * side;   // the ravine's foot
    const m = hWalls(u, v); if (m > h) h = mix(h, m, smooth(-4, 10, Math.abs(u) - (v > 128 && u > 0 ? 24 : 36) + (v < -20 ? 30 : 0) + (v > 150 ? 20 : 0))); return hShelf(u, v, h, 4.4, 5);
  },
  look(u, v, o) {
    const m = hWalls(u, v); o.biome = 'desert'; o.farm = o.wood = 0; o.floor = 20; o.rock = 1; o.tone = 0.22; o.snow = u < -30 ? 84 + 10 * noise(u / 24, v / 24, 50) : 138; land(o, [0.66, 0.46, 0.33]);
    if (u > -30 && m < 140) { const y = noise(u / 30, v / 30, 51) > 0.25; paint(o, y ? 'cliff' : 'clay', y ? 0.85 : 0.6); } if (m < 50 && v < 0) { o.rock = 0.2; paint(o, 'gold', 0.8); land(o, [0.80, 0.60, 0.34]); }
  },
  things: [['road_gallery', 20, 131.2, 7, { h: hY(20, 131) + 0.2, sink: 0, room: 0 }], ['shrine', -56, -98, 30, { size: 3.6 }], ['cairn', 6, -106, 0, { size: 4.4 }]],
  trees: [...grove(['tree_candelabra', 'tree_cardon'], [[-66, -100], [-74, -92], [18, -100], [24, -94], [58, -82], [-30, -84], [70, -60], [44, -96], [-70, -112]], 1.1, 1.8), ...grove(['tree_rock_big', 'tree_boulders', 'tree_rock_heap'], [[-56, -108], [-64, -92], [-26, -104], [30, -104], [16, -92], [40, -72], [52, -50], [-40, -68], [-44, -30], [44, -30], [-38, 10], [40, 30], [-34, 60], [34, 74], [30, 112], [62, -96], [-10, -114]], 0.7, 1.5)],
  plant: [[2200, (u, v, h, rise, w) => (rise > 0.6 || h > 100 || hShelf(u, v, 0, 7, 0.1) > 0 ? null : pick(w, [[0.07, 'tree_scrub'], [0.05, ['tree_tussock', 0.9]], [0.03, 'tree_boulders'], [0.012, 'tree_cardon']]))]],
  paths: [{ p: H_P, w: 6.4, kind: 'road' }, { p: curve([[160, 226], [178, 208], [184, 184], [177, 154], [174, 124], [184, 96], [194, 78], [198, 62]], 6), w: 6.4, kind: 'road', lay: true }], roads: [[...H_P[0], 'road']],
  fly: [
    { name: 'up the hairpins and over the pass', kind: 'over', way: [[-50, -240, 24.8], [-42, -140, 22.2], [-10, -60, 26.4], [0, 0, 31.1], [0, 60, 31.3], [2, 110, 32.8], [8, 150, 32.2], [26, 205, 57.1], [70, 275, 63.7]], room: 12 },
  ],
};

// ---- The coffee hills of Colombia
const cLeft = (u, v) => 44 * smooth(-22, -128, u - 0.14 * v + 9 * noise(v / 40, 1.5, 61)), cMound = (u, v) => 13 * Math.max(0, 1 - Math.abs((u - 20 + 0.16 * (v + 90)) / 46) ** 1.8) * smooth(-150, -112, v) * smooth(-30, -62, v), cRight = (u, v) => 36 * smooth(96, 188, u + 0.10 * v + 7 * noise(v / 36, 2.5, 62));
const cFar = (u, v) => Math.max(26 * Math.max(0, 1 - Math.hypot((u + 40) / 78, (v - 176) / 52) ** 1.8), 24 * Math.max(0, 1 - Math.hypot((u - 52) / 74, (v - 206) / 54) ** 1.8), 15 * Math.max(0, 1 - Math.hypot((u - 128) / 60, (v - 128) / 44) ** 1.8));
const cPeaks = massif(63, 44, [[-128, 140, 156, { g: 1.35, n: 5 }], [-92, 176, 140, { g: 1.4, n: 5 }], [-168, 100, 128, { g: 1.4, n: 5 }], [174, 118, 132, { g: 1.4, n: 5 }], [206, 72, 112, { g: 1.4, n: 4 }]]);
const COFFEE_FIELDS = (u, v) => { const l = cLeft(u, v), m = cMound(u, v), r = cRight(u, v); return Math.max(l > 2 && l < 42 && v < 96 && Math.abs(l - 17 - 3 * noise(v / 30, 4.5, 66)) > 2.2 ? 1 : 0, m > 1.2 ? 1 : 0, r > 4 && r < 34 && v < 60 ? 1 : 0); };
const COFFEE = {
  id: 'coffee', pic: 'sa-farm-coffee', name: 'the coffee hills', at: [4.82, -76.304], bearing: 80, rim: [[0, 10, 205], [0, -120, 150], [-110, 120, 125], [150, 80, 120], [10, 200, 120]], fade: 50, clear: [[0, 10, 200], [0, -120, 140], [-110, 120, 115], [150, 80, 110], [10, 200, 110]], wild: 0,
  land(u, v) { const f = smooth(62, 82, Math.hypot(u - 10, (v - 46) * 1.1)); return Math.max(46 + (1.4 * fbm(u / 34, v / 34, 64) + 4 * smooth(40, 110, u) * smooth(60, -40, v)) * f + Math.max(cLeft(u, v), cMound(u, v), cRight(u, v), cFar(u, v)), cPeaks(u, v)); },
  look(u, v, o) {
    const m = cPeaks(u, v) > 47 + Math.max(cLeft(u, v), cRight(u, v), cFar(u, v)); o.biome = 'meadow'; o.farm = 0; o.wood = 0; o.floor = 60; o.snow = 400; if (m) { o.rock = 1; o.tone = 0.5; o.snow = u < 0 ? 120 : 400; paint(o, 'moss', 0.75); land(o, [0.36, 0.52, 0.24]); return; }
    o.rock = 0; land(o, [0.50, 0.70, 0.27]); if (cMound(u, v) > 1.2) paint(o, 'coffeelines'); else if (COFFEE_FIELDS(u, v)) paint(o, 'coffee'); else if (cFar(u, v) > 3 && v < 215) paint(o, 'coffee', 0.8);
  },
  things: [
    ...[['cof_house_a', -24, 6, 14], ['cof_house_b', 0, 2, 0], ['cof_house_a', 36, 12, -16], ['ctg_house_a', -18, 30, 90], ['ctg_house_b', -18, 45, 90], ['ctg_house_c', -17, 61, 70], ['church', 12, 80, 0], ['ctg_house_b', 42, 36, -90], ['ctg_house_a', 42, 52, -90], ['sp_home_b', -39, 26, 90], ['sp_home_d', -39, 40, 90], ['sp_home_a', -37, 54, 80], ['sp_home_c', 35, 69, -40], ['sp_home_b', 58, 32, -80], ['sp_home_e', 58, 47, -90], ['ctg_house_c', -12, 90, 20], ['sp_home_d', 35, 90, 0], ['sp_home_a', 55, 64, -60], ['sp_home_c', -33, 72, 40]].map(q => [...q, { size: 1.3 }]),
    ['fountain', 13, 48, 0, { size: 0.7 }], ['cof_house_a', -78, -42, 40, { size: 1.2 }], ['cof_house_b', 118, -34, -60, { size: 1.3 }], ['cof_house_a', 40, 224, 10, { size: 1.2 }],
    ...[[-30, -96, 80], [-40, -100, 84], [-29, -108, 80]].map(([u, v, t]) => ['crop_coffee', u, v, t, { sink: 0.4, room: 0 }]),
  ],
  trees: [
    ...grove(['tree_wax_palm'], [[-62, -72], [-46, -62], [-88, -40], [-74, -10], [-100, -6], [-58, 16], [-112, 30], [-86, 44], [52, -62], [72, -36], [64, 4], [88, 24], [100, -4], [-34, -86], [40, -98], [76, 60], [60, 88], [-46, 78], [140, 30], [128, 56], [-60, 168], [-40, 182], [-20, 176], [36, 196], [54, 204], [72, 200], [-28, 190], [-66, 184], [90, 186]], 1.0, 1.6),
    ...grove(['tree_bamboo'], [[78, -58], [86, -50], [94, -62], [70, -50], [-26, -40], [-32, -28], [-22, -30], [104, -48], [64, -20], [-40, 10]], 0.8, 1.15), ...grove(['tree_oak'], [[-10, -44], [-24, -4], [62, 30], [70, 44], [84, 48], [66, 62], [-42, 26], [-42, 44], [4, 94], [24, 96], [48, 84], [96, 40], [80, 10], [56, -8], [44, -6], [96, 74], [110, 88], [62, -92], [-20, 98], [20, 26], [58, 4]], 0.9, 1.35),
    ...grove(['tree_palm'], [[-56, -98], [-64, -90], [-50, -88], [-70, -102], [92, -84], [-44, -44], [84, -96]], 0.7, 1.0),
  ],
  plant: [[1700, (u, v, h, rise, w) => (Math.hypot(u - 10, (v - 46) * 1.1) < 68 || COFFEE_FIELDS(u, v) ? null : h > 70 && cPeaks(u, v) > 60 ? (h > 100 ? null : pick(w, [[0.06, 'tree_oak'], [0.25, 'tree_shrub']])) : v > 90 ? pick(w, [[0.18, 'tree_oak'], [0.03, 'tree_palm'], [0.1, 'tree_shrub']]) : u > 40 && v < 30 ? pick(w, [[0.02, 'tree_oak'], [0.03, 'tree_shrub']]) : pick(w, [[0.05, 'tree_oak'], [0.08, 'tree_shrub'], [0.05, ['tree_fern', 1.3]]]))]],
  paths: [{ p: curve([[-10, -212], [-16, -180], [-28, -140], [-36, -96], [-32, -62], [-24, -36], [-14, -16], [10, -10], [16, 14], [14, 36]], 6), w: 4.5, lay: true }, { p: curve([[14, 60], [28, 62], [24, 96], [10, 122], [4, 154], [18, 186], [32, 214]], 6), w: 4.5, lay: true }, { p: curve([[16, 14], [48, 22], [70, 8], [96, -20], [112, -46]], 6), w: 4, lay: true }],
  fly: [
    { name: 'over the village and through the pass', kind: 'over', way: [[-10, -210, 40], [-16, -110, 25.2], [6, -20, 30], [24, 50, 36], [20, 110, 37.9], [16, 170, 28.7], [34, 230, 23], [44, 300, 38.9]], room: 9 },
  ],
};

// ---- The circles of Moray and the terraces of the Sacred Valley
const M_RIVER = [[118, -196, 9, 32.6, 0.4], [84, -150, 9, 32.4, 0.4], [44, -104, 10, 32, 0.5], [26, -62, 10, 31.6, 0.4], [40, -22, 10, 31, 0.5], [44, 16, 10, 30.4, 0.4], [24, 56, 10, 29.6, 0.5], [30, 98, 10, 27, 0.8], [14, 140, 11, 17, 1], [2, 182, 12, 6, 1], [-6, 222, 13, -1, 0.4], [-8, 262, 14, -1.6, 0]];
const mRiver = course(M_RIVER), M_C = [-28, -12], M_R = 42, mRing = (u, v) => Math.hypot(u - M_C[0], (v - M_C[1]) * 1.04);
const mSlope = (u, v) => 46 * smooth(-44, -150, u + 0.30 * v - 6), mFront = (u, v) => 26 * smooth(58, 122, u - 0.35 * (v + 90)) * smooth(-24, -52, v);
const mPeaks = massif(71, 34, [[-148, 64, 176, { g: 1.15, n: 5, a0: 0.2 }], [-100, 118, 128, { g: 1.3, n: 5 }], [-196, 10, 150, { g: 1.2, n: 5 }], [76, 26, 118, { g: 2.3, n: 5, a0: 0.4 }], [98, 2, 92, { g: 2.5, n: 4 }], [70, 2, 86, { g: 2.6, n: 5 }], [150, 78, 176, { g: 1.2, n: 5 }], [176, 14, 138, { g: 1.3, n: 5 }], [100, 128, 110, { g: 1.4, n: 5 }]]);
const TERRACES = {
  id: 'terraces', pic: 'sa-farm-terraces', name: 'the circles of Moray', at: [-15.009, -73.817], bearing: 200, rim: [[0, -10, 210], [0, -130, 140], [-10, 130, 140], [-6, 215, 80]], fade: 50, clear: [[0, -10, 200], [0, -130, 130], [-10, 130, 130]], wild: 0, water: 'teal',
  rivers: [{ n: 'the river of the Sacred Valley', p: M_RIVER }],
  top(u, v) {
    const g = mRiver(u, v), base = v < 60 ? 36 : mix(36, 1.5, smooth(70, 215, v)); let h = base + 0.8 * fbm(u / 30, v / 30, 72);
    const s = mSlope(u, v); if (s > 0.2) h += steps(s, 3.2, 0.36); const f = mFront(u, v); if (f > 0.2) h += steps(f, 3.2, 0.36);
    const r = mRing(u, v); if (r < M_R + 14) { const y = r > M_R ? 0 : -steps(Math.max(0, Math.min(6, (M_R - r) / 5.6)) * 2.5, 2.5, 0.42); h = mix(36, h, smooth(M_R, M_R + 14, r)) + y; }
    const m = mPeaks(u, v); if (m > h) h = mix(h, m, smooth(M_R + 4, M_R + 18, r)); const w = 13; return g.d < w ? Math.min(h, mix(g.y + 0.6, h, smooth(5, w, g.d))) : h;
  },
  look(u, v, o) {
    const g = mRiver(u, v).d, r = mRing(u, v), s = mSlope(u, v), f = mFront(u, v), h0 = 38 + Math.max(s, f), m = mPeaks(u, v) > h0 && r > M_R + 6; o.biome = 'meadow'; o.farm = o.wood = 0; o.floor = 20; o.snow = 400;
    if (m) { o.rock = 1; o.tone = 0.55; o.snow = Math.abs(u - 80) < 46 && v < 60 ? 400 : 118; if (o.snow > 200) paint(o, 'greywall'); land(o, [0.52, 0.60, 0.28]); return; }
    o.rock = 0; land(o, [0.56, 0.70, 0.30]); if (r < M_R + 1) { paint(o, 'terraces'); land(o, [0.62, 0.72, 0.32]); return; }
    if (g < 9) return; if (s > 24 || f > 12) { paint(o, 'terraces'); land(o, Math.floor((s + f) / 3.2) % 3 ? [0.62, 0.70, 0.32] : [0.84, 0.68, 0.32]); } else if (v < 40 && v > -150 && u < 118 && (r > M_R + 5) && Math.hypot(u + 66, v + 74) > 26) paint(o, 'quinoa', smooth(9, 13, g)); else if (s > 1) paint(o, 'terraces');
  },
  things: [
    ...[['ter_house_a', -82, -68, 20, '#d9935f'], ['ter_house_b', -64, -58, -6, '#cd8452'], ['ter_house_a', -58, -78, 8, '#e0a06c'], ['ter_house_b', -80, -90, 30, '#d48c5a'], ['ter_house_a', -44, -64, -30, '#d9935f'], ['ter_house_b', -8, 108, 20, '#c77a4c'], ['ter_house_a', -16, 116, 0, '#d08a58'], ['ter_house_a', 2, 118, -10, '#b96b42'], ['ter_house_b', -4, 128, 10, '#cb8052']].map(([k, u, v, t, tint], i) => [k, u, v, t, { tint, size: i < 5 ? 1.8 : 1.4 }]),
  ],
  trees: [...grove(['tree_eucalyptus'], [[48, -52], [54, -46], [44, -44], [58, -56], [-4, 46], [2, 40], [-12, 54], [8, 52], [-20, 50], [-50, 42], [-56, 36], [-62, 44], [104, -64], [110, -58], [98, -74], [122, -80], [14, -30], [58, -30]], 0.9, 1.35), ...grove(['tree_rock_big', 'tree_boulders'], [[18, -80], [38, -84], [36, -100], [20, -58], [46, -8], [36, 30], [-96, -98], [-88, -104], [60, -108], [14, 74]], 0.7, 1.3), ...grove(['tree_quaresma', 'tree_shrub'], [[-104, -94], [-98, -88], [-94, -108], [-112, -100], [-86, -92]], 0.45, 0.6)],
  plant: [[2400, (u, v, h, rise, w) => { const g = mRiver(u, v).d; if (g < 7 || rise > 0.7 || mRing(u, v) < M_R + 4) return null; if (g < 16) return pick(w, [[0.22, 'tree_shrub'], [0.05, 'tree_boulders'], [0.05, 'tree_eucalyptus']]); if (h > 84 || mPeaks(u, v) > h - 0.5) return h > 70 ? null : pick(w, [[0.05, 'tree_shrub'], [0.08, 'tree_tussock']]); return v > 60 ? pick(w, [[0.08, 'tree_shrub'], [0.03, 'tree_eucalyptus'], [0.03, 'tree_oak']]) : pick(w, [[0.012, 'tree_shrub']]); }]],
  paths: [{ p: curve([[-60, -262], [-66, -200], [-84, -140], [-88, -104], [-70, -92], [-70, -76], [-66, -52], [-62, -40]], 6), w: 3.4, lay: true }], roads: [[-60, -262, 'dirt']],
  fly: [
    { name: 'down the river past the grey crags', kind: 'over', way: [[130, -262, 53.9], [110, -196, 34.6], [84, -150, 24.6], [58, -114, 18.8], [38, -66, 14.7], [37, -20, 19.1], [38, 20, 18.8], [29, 64, 22.2], [24, 102, 23], [13, 144, 22.3], [2, 186, 22.7], [-8, 236, 19.1]], room: 9 },
  ],
};

// ---- The vineyards of Mendoza below the Andes
const N_X = v => -112 + (v + 190) * 0.261;   // the road
const N_FIELDS = [['vines', 16, -78, 122, 74], ['vines', 14, -2, 118, 62], ['vines', 24, 62, 112, 52], ['vines', 40, 106, 70, 28], ['vines', 160, -38, 44, 80], ['vines', 126, 62, 76, 62], ['vines', -150, -76, 80, 56], ['vines', -118, 40, 90, 66], ['vines', -116, 94, 90, 38], ['yard', 106, -60, 60, 48]];
const N_LOW = 17;   // the shapes below are written for a plain 34 m up; this much lower it lies level with the land round it
const nHills = massif(81, 32, [[-176, 128, 74, { g: 0.8, n: 6 }], [-120, 168, 68, { g: 0.8, n: 6 }], [96, 176, 66, { g: 0.8, n: 6 }], [138, 128, 62, { g: 0.8, n: 6 }]], [[[[-196, 214, 92], [-140, 224, 104], [-92, 222, 116], [-34, 230, 136], [18, 232, 120], [64, 226, 108], [112, 220, 112], [156, 208, 92]], { face: 1.05, gap: [26, 44], flare: 0.25 }]]);
const N_RIVER = [[172, -95, 5, 15], [170, -130, 7, 13], [150, -180, 9, 10], [104, -226, 10, 7.4], [40, -246, 11, 5.6], [-40, -250, 11, 4.6], [-122, -246, 12, 4], [-164, -214, 13, 3.6], [-180, -160, 14, 3.2], [-184, -110, 14, 3], [-184, -72, 15, 2.8]];
const VINEYARD = {
  id: 'vineyard', pic: 'sa-farm-vineyard', name: 'the vineyards of Mendoza', at: [-35.8, -67.4], bearing: 270, rim: [[0, -10, 190], [0, -130, 150], [-90, 160, 150], [40, 175, 150]], fade: 45, clear: [[0, -10, 180], [0, -130, 140], [-90, 150, 135], [40, 168, 140]], wild: 0, drain: true,
  rivers: [{ n: 'the Desaguadero River', p: N_RIVER }],
  land(u, v, h) { const m = nHills(u, v), r = Math.hypot(u, v * 0.9 + 10); return Math.max(34 + 0.5 * fbm(u / 40, v / 40, 82) * smooth(60, 140, r) + 2.5 * smooth(130, 190, r) * smooth(-150, -100, v), m) - N_LOW; },
  look(u, v, o) {
    const m = nHills(u, v) > 36.5; o.biome = m ? 'desert' : 'steppe'; o.farm = o.wood = 0; o.floor = 30 - N_LOW; o.snow = 76 - N_LOW; if (m) { const y = nHills(u, v); o.rock = 1; o.tone = 0.25; land(o, [0.70, 0.56, 0.38]); if (y < 78) paint(o, 'cliff', 0.92); return; }
    o.rock = 0; land(o, [0.80, 0.66, 0.44]); for (const [s, ...q] of N_FIELDS) if (quad(u, v, q) < 0 && Math.abs(u - N_X(v)) > 8) paint(o, s); if (!o.style && Math.max(Math.abs(u + 106), Math.abs(v + 34) * 1.2) < 30 || Math.max(Math.abs(u - 112), Math.abs(v - 6)) < 28) paint(o, 'yard');
  },
  things: [
    ['men_bodega', -108, -34, 12, { size: 1.55 }], ['men_pyramid', 112, 4, -8, { size: 1.55 }],
    ...[[-54, 90, 75], [-49, 103, 75], [-46, 116, 60], [-22, 92, -75], [-20, 104, -75], [-17, 117, -60], [-64, 101, 60], [-60, 115, 50], [-4, 126, -30], [12, 126, -10], [-74, 120, 20]].map(([u, v, t], i) => [['pam_house_a', 'sp_home_b', 'pam_house_c', 'sp_home_d'][i % 4], u, v, t, {}]), ['pam_church', -31, 125, 0, { size: 0.9 }],
    ...[[[82, -116], [82, 92]], [[-48, -37.5], [82, -37.5]], [[88, -87], [184, -87]], [[-190, -106], [-104, -106]], [[-190, -45], [-124, -45]], [[-44, 32], [82, 32]]].flatMap(P => row('men_channel', P, 12, { sink: 0.05, room: 0 })),
  ],
  trees: [
    ...grove(['tree_poplar'], [[-44, -34], [-39, -34], [-34, -34], [-29, -34], [-24, -34], [-19, -34], [48, -34], [53, -34], [58, -34], [63, -34], [68, -34], [73, -34], ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => [92 + i * 6, 36]), ...[0, 1, 2, 3, 4, 5, 6].map(i => [-150 + i * 6, 74]), ...[0, 1, 2, 3, 4, 5].map(i => [44 + i * 6, 90]), ...[0, 1, 2, 3, 4].map(i => [-184 + i * 6, -40]), [-62, 86], [-70, 90], [-8, 90]], 0.9, 1.25), ...grove(['tree_cypress', 'tree_oak'], [[-124, -28], [-120, -44], [-80, -20], [-124, -20], [-84, -54], [96, 26], [130, 22]], 0.8, 1.1),
    ...grid('tree_olive', [106, -60, 58, 46], 8, 8, 1.0), ...grove(['tree_cardon', 'tree_candelabra'], [[104, -104], [120, -98], [138, -104], [92, -110], [-96, -96], [-88, -112], [150, -94]], 0.8, 1.3), ...grove(['tree_scrub', 'tree_tussock', 'tree_shrub'], [[98, -96], [110, -110], [116, -92], [128, -108], [134, -94], [144, -110], [90, -100], [106, -96], [-84, -100], [-100, -108], [122, -112], [96, -116]], 1.0, 1.7),
  ],
  plant: [[2400, (u, v, h, rise, w) => { if (Math.abs(u - N_X(v)) < 9 || N_FIELDS.some(([, ...q]) => quad(u, v, q) < 2) || Math.max(Math.abs(u + 101), Math.abs(v + 34)) < 26 || h > 60 - N_LOW) return null; return Math.hypot(u, v) > 150 || v < -90 ? pick(w, [[0.08, 'tree_scrub'], [0.06, 'tree_tussock'], [0.012, 'tree_cardon'], [0.02, 'tree_boulders']]) : pick(w, [[0.02, 'tree_shrub'], [0.02, 'tree_tussock']]); }]],
  paths: [{ p: [[N_X(-323), -323], [N_X(-260), -260], [N_X(-200), -200], [N_X(-60), -60], [N_X(60), 60], [N_X(108), 108]], w: 6.6, kind: 'road' }, { p: curve([[N_X(-34) - 2, -34], [-74, -34], [-84, -34]], 5), w: 4, lay: true }, { p: curve([[N_X(-36), -36], [20, -35.5], [84, -35], [104, -34], [112, -28], [112, -18]], 6), w: 4, lay: true }], roads: [[N_X(-323), -323, 'road']],
  fly: [
    { name: 'round the winery with the glass roof', kind: 'round', way: [[30, -170, 23.7], [30, -110, 21], [30, -52, 20], [30, 4, 20], [34.8, 31.4, 20.8], [48.7, 55.4, 21.6], [70, 73.3, 27], [96.1, 82.8, 32], [123.9, 82.8, 33], [150, 73.3, 33], [171.3, 55.4, 22], [185.2, 31.4, 20], [190, 4, 20], [189, -58, 20], [182, -126, 30]], room: 9 },
  ],
};

// ---- A fazenda on the red earth of Brazil
const Z_ROADS = [curve([[-52, -262], [-50, -190], [-49, -120], [-54, -62], [-66, 0], [-84, 70], [-92, 130], [-84, 190], [-60, 262]], 8), curve([[-262, -96], [-190, -84], [-120, -72], [-54, -62], [10, -48], [60, -40], [108, -47], [122, -84], [120, -136], [113, -200], [105, -250]], 8), curve([[60, -40], [66, -14], [62, 6]], 8), curve([[-54, -62], [-26, -20], [-8, 30], [10, 84], [40, 128]], 8)], zRoad = Z_ROADS.map(lineAt), zAt = (u, v) => Math.min(...zRoad.map(f => f(u, v)));
const Z_FIELDS = [['ploughed', -108, -108, 96, 56, 4], ['cane', -140, -14, 130, 78, 8], ['cane', -160, 82, 110, 70, 10], ['coffeerows', -22, 24, 60, 96, 14], ['coffeerows', -26, -34, 34, 30], ['orchard', 34, -76, 146, 40, 4], ['cane', 66, -124, 210, 42, -4], ['coffeerows', 152, -34, 62, 46, 0], ['wheat', -36, 104, 70, 36, 10], ['cane', 66, 132, 90, 46, -10], ['cane', 168, 60, 70, 60, 6]];
const FAZENDA = {
  id: 'fazenda', pic: 'sa-farm-fazenda', name: 'a fazenda on the red earth', at: [-21.6, -48.8], bearing: 40, rim: [[0, 0, 235], [0, -140, 140]], fade: 60, clear: [], wild: 0,
  land(u, v, h) { const r = Math.hypot(u - 40, v + 10), f = 9 + 1.6 * fbm(u / 70, v / 70, 91) * smooth(60, 120, r); return mix(f + 13 * smooth(120, 220, v + 0.2 * Math.abs(u)) * (0.6 + 0.4 * noise(u / 55, 1.5, 92)), h, 0.35 * smooth(120, 230, r)); },
  look(u, v, o) {
    o.biome = 'meadow'; o.farm = 0; o.rock = 0; o.wood = 0; land(o, [0.48, 0.68, 0.27]); const d = zAt(u, v); if (Math.max(Math.abs(u - 86) / 52, Math.abs(v + 4) / 26) < 1) { paint(o, 'redearth', 0.9); return; }
    if (d < 3) { paint(o, 'redearth', 0.7); return; } for (const [s, ...q] of Z_FIELDS) if (quad(u, v, q) < 0 && d > 7) { paint(o, s); return; }
  },
  things: [
    ['faz_house', 64, 20, 6, { size: 1.4 }], ['faz_mill', 114, 22, -4, { size: 1.35 }], ['faz_chapel', 165, 2, -14, { size: 1.7 }], ...fences([[36, -29], [60, -30]], [[74, -31], [134, -33]], [[134, -33], [136, -8]]), ['hac_house', 168, 146, 20, { size: 0.55 }], ['farmhouse', 176, 36, 0, { size: 0.8 }], ['sp_home_a', 186, 24, -10, {}],
    ...[[-10, -118], [4, -118], [18, -118.5], [46, -120], [60, -121], [74, -121.5], [88, -122]].map(([u, v]) => ['crop_cane', u, v, -4, { sink: 0.2, room: 0 }]),
  ],
  trees: [
    ...[-1, 1].flatMap(q => along([[6, -34], [42, 40]], 9).map(([u, v], i) => ['tree_royal_palm', u + 5.8 * q, v - 2.8 * q, 1.5 + 0.14 * ((i * 0.6) % 1), i * 50])), ...grid('tree_orange', [34, -76, 142, 38, 4], 8.4, 8.8, 1.5),
    ['tree_ipe_yellow', 24, -106, 1.5, 0], ['tree_oak', -2, -100, 1.6, 90], ['tree_ipe_pink', -8, -16, 1.25, 0], ['tree_ipe_pink', 62, -52, 1.0, 40], ['tree_ipe_yellow', 178, 16, 1.4, 0], ['tree_ipe_pink', 184, -8, 1.2, 0], ['tree_ipe_yellow', -44, 82, 1.4, 0], ['tree_ipe_pink', -88, 108, 1.2, 0],
    ...grove(['tree_oak', 'tree_banyan', 'tree_oak'], [[-128, -58], [28, -44], [8, -40], [40, 60], [-60, 92], [56, 52], [84, 56], [120, 50], [172, 34], [-104, 58], [-150, 40], [150, -58], [-70, 34], [-46, -36], [92, -36], [128, -60], [-168, 30], [70, 66], [104, 62], [116, 74], [-120, 124], [-148, 134], [-40, 130], [-20, 126], [20, 118], [16, 106], [120, 100]], 0.9, 1.35), ...grove(['tree_royal_palm'], [[-140, 176], [-132, 180], [-124, 176], [-116, 182], [-108, 178], [-100, 184], [-20, 196], [-12, 192], [-4, 198], [4, 194]], 1.0, 1.3),
  ],
  plant: [[2600, (u, v, h, rise, w) => { if (zAt(u, v) < 6 || Z_FIELDS.some(([, ...q]) => quad(u, v, q) < 2) || Math.max(Math.abs(u - 88) / 60, Math.abs(v - 4) / 40) < 1) return null; const n = noise(u / 44, v / 44, 93); return v > 110 ? pick(w, n > -0.1 ? [[0.32, 'tree_oak'], [0.03, 'tree_palm'], [0.1, 'tree_shrub']] : [[0.04, 'tree_oak']]) : pick(w, [[0.045, 'tree_oak'], [0.05, 'tree_shrub']]); }]],
  paths: Z_ROADS.map((p, i) => ({ p, w: i > 1 ? 4.6 : 6.4, kind: 'red', lay: true })), roads: ends('red', Z_ROADS[0], Z_ROADS[1]),
  fly: [
    { name: 'between the sugar mill and the chapel', kind: 'between', way: [[110, -190, 36.6], [130, -90, 18.7], [144, -20, 11.3], [146, 20, 11.5], [150, 80, 25.5], [150, 160, 46.9]], room: 9 },
  ],
};

// ---- An estancia in the Pampas
const E_FIELDS = [['wheat', -124, -56, 104, 66, 0], ['sunflowers', -112, 32, 96, 46, 0], ['greens', -160, -8, 60, 24, 0], ['greens', -88, 78, 130, 34, 0], ['lawn', 22, -86, 104, 62, 0], ['wheat', 44, 78, 84, 50, 0], ['sunflowers', 118, 44, 54, 50, 0], ['greens', 176, 30, 52, 60, 0], ['wheat', 166, -38, 104, 62, 0], ['greens', 150, -108, 100, 48, 0], ['wheat', -20, 128, 96, 40, 0], ['greens', 80, 138, 90, 44, 0], ['wheat', -132, 138, 110, 54, 0], ['ploughed', 186, 104, 80, 54, 0], ['wheat', 24, 184, 120, 46, 0], ['greens', -106, 196, 120, 40, 0], ['sunflowers', 140, 170, 90, 44, 0]];
const E_ROADS = [curve([[-170, -224], [-138, -205], [-104, -176], [-78, -134], [-54, -76], [-32, -34], [-8, -20], [30, -34], [62, -46], [104, -66], [160, -76], [262, -80]], 8), curve([[72, -48], [82, -10], [88, 60], [94, 150], [98, 262]], 8)], eRoad = E_ROADS.map(lineAt), eAt = (u, v) => Math.min(...eRoad.map(f => f(u, v)));
const ESTANCIA = {
  id: 'estancia', pic: 'sa-farm-estancia', name: 'an estancia in the Pampas', at: [-33.976, -64.51], bearing: 100, rim: [[0, 10, 245], [0, -130, 150]], fade: 60, clear: [[0, 10, 200], [0, -130, 120]], wild: 0,
  land: (u, v, h) => { const r = Math.hypot(u, v); return mix(8.5 + 0.7 * fbm(u / 60, v / 60, 95) * smooth(60, 120, r), h, 0.3 * smooth(140, 240, r)); },
  look(u, v, o) { o.biome = 'meadow'; o.farm = 0; o.rock = 0; o.wood = 0; land(o, [0.52, 0.68, 0.29]); const d = eAt(u, v); if (Math.max(Math.abs(u - 78) / 26, Math.abs(v + 16) / 22) < 1) { paint(o, 'yard', 0.8); return; } if (d < 6) return; for (const [s, ...q] of E_FIELDS) if (quad(u, v, q) < 0 && d > 7) { paint(o, s); return; } },
  things: [
    ['est_manor', -36, 0, 14, { size: 1.4 }], ['est_barn', 10, 22, 14, { size: 1.35 }], ['est_barn', 26, -10, 70, { size: 1.15 }], ['windpump', 42, -4, 0, { size: 1.55 }], ['est_tank', 56, -8, 0, { size: 0.75 }], ['est_gate', -121, -191, 40, {}],
    ...fences([[64, -34], [100, -40]], [[100, -40], [104, -2]], [[104, -2], [68, 4]], [[68, 4], [64, -34]], [[84, -37], [86, 1]], [[66, -16], [102, -22]], [[-66, -118], [-42, -54]], [[-42, -54], [-28, -46]], [[-28, -46], [66, -56]], [[66, -56], [82, -118]], [[106, -60], [220, -66]], [[-176, -20], [-72, -20]], [[-72, -92], [-60, -62]], [[92, 14], [150, 14]], [[86, 16], [88, 104]], [[-4, 50], [84, 50]], [[-160, 60], [-24, 60]]),
    ['farmhouse', -176, 168, 10, { size: 0.8 }], ['barn', -150, 176, 0, { size: 0.8 }], ['pam_house_a', 60, 214, 0, {}], ['pam_house_b', 150, 200, -10, {}], ['silo', 72, 214, 0, {}], ['pam_house_c', -60, 222, 10, {}],
  ],
  trees: [
    ['tree_ombu', -84, 8, 2.2, 30], ...along([[-86, -122], [-50, -36]], 7).map(([u, v], i) => ['tree_poplar', u - 9, v + 2, 1.15 + 0.25 * ((i * 0.6) % 1), i * 70]), ...along([[-60, -122], [-34, -52]], 7).map(([u, v], i) => ['tree_poplar', u + 1, v, 1.05 + 0.25 * ((i * 0.4) % 1), i * 50]), ...along([[8, 104], [76, 108]], 6).map(([u, v], i) => ['tree_poplar', u, v, 1.3, i * 40]),
    ...grove(['tree_pine', 'tree_cypress', 'tree_pine'], [[50, -92], [58, -104], [70, -84], [76, -100], [64, -72], [88, -110], [42, -108], [84, -76], [150, -50], [164, -46], [178, -54], [104, 104], [112, 110]], 1.0, 1.5), ...grove(['tree_oak'], [[66, -112], [30, 28], [-14, 24], [-62, 30], [-100, 4], [92, -96], [-22, -30], [120, 78], [-140, 4]], 0.9, 1.4),
  ],
  plant: [[1500, (u, v, h, rise, w) => (eAt(u, v) < 6 || Math.max(Math.abs(u - 24) / 84, Math.abs(v + 4) / 34) < 1 || E_FIELDS.some(([, ...q]) => quad(u, v, q) < 2) ? null : v > 120 ? pick(w, [[0.10, 'tree_oak'], [0.04, 'tree_poplar'], [0.05, 'tree_shrub']]) : pick(w, [[0.02, 'tree_oak'], [0.05, 'tree_shrub']]))]],
  paths: E_ROADS.map((p, i) => ({ p, w: i ? 4 : 4.6, lay: true })), roads: [...ends('dirt', E_ROADS[0]), [98, 262, 'dirt']],
  fly: [
    { name: 'past the tower of the manor', kind: 'between', way: [[40, -210, 22.5], [20, -110, 11.7], [4, -20, 12.5], [-2, 22, 21.5], [-8, 90, 33.5], [-10, 180, 45.8]], room: 9 },
  ],
};

// ---- A sheep farm in Patagonia
const G_LOW = 28.5;   // the mountains below are written for a plain 36 m up; this much lower it lies level with the land round it
const G_LAKE = [[-112, -30], [-74, -50], [-34, -46], [-10, -30], [-12, -6], [-34, 12], [-70, 14], [-106, 2]];
// The Negro River of the world runs right through here: it is taken up at the rim, comes round behind the white dome, out between the mountains, through the lake, and is handed back in front.
const G_IN = [[146, 183, 8, 11.2], [128, 208, 9, 10.8], [100, 226, 11, 10.3], [62, 238, 11, 9.6], [24, 232, 11, 9], [4, 212, 11, 8.4], [-5, 188, 11, 8], [-3, 160, 11, 7.6], [-30, 124, 11, 7.1], [-14, 88, 12, 6.6], [-46, 60, 12, 6.1], [-58, 34, 13, 5.7], [-54, 6, 13, 5.3]], G_OUT = [[-98, -14, 13, 5.3], [-126, -30, 13, 5], [-156, -56, 13, 4.5], [-164, -95, 13, 4], [-148, -135, 13, 3.4], [-122, -172, 13, 2.9], [-98, -205, 13, 2.4], [-82, -240, 13, 2], [-77, -272, 14, 1.9]];
const G_COL = [[204, 41, 9, 4.3], [182, 23, 11, 4.2], [163, -18, 12, 3.8], [146, -27, 12, 3.5], [139, -40, 12, 3.3], [135, -89, 13, 2.9], [131, -111, 13, 2.6], [124, -134, 13, 2.4], [126, -158, 13, 2.2], [120, -176, 13, 2], [122, -215, 14, 1.8]];   // the Colorado, just where it runs anyway
const gNegro = course(G_IN);
const gWalls = massif(101, 36, [], [[[[-214, 168, 104], [-170, 176, 118], [-122, 186, 126], [-76, 196, 116], [-42, 204, 106]], { face: 0.95, gap: [24, 40], saddle: [0.6, 0.84] }], [[[-190, 118, 62], [-140, 128, 70], [-88, 142, 66]], { face: 0.6, gap: [30, 44] }]]);
const gTeeth = massif(102, 70, [[-126, 188, 190, { g: 3.0, n: 5, a0: 0.3, crystals: 1.5 }], [-156, 182, 156, { g: 3.0, n: 5 }], [-104, 194, 144, { g: 3.0, n: 4 }], [-184, 174, 134, { g: 2.8, n: 4 }], [-52, 206, 150, { g: 3.4, n: 5 }], [-38, 212, 132, { g: 3.2, n: 4 }], [-66, 202, 126, { g: 3.2, n: 4 }]]), gDome = massif(103, 36, [[68, 166, 134, { g: 0.95, n: 7 }], [36, 148, 86, { g: 1.0, n: 6 }], [100, 140, 96, { g: 1.0, n: 6 }]]);
const PATAGONIAFARM = {
  id: 'patagoniafarm', pic: 'sa-farm-patagonia', name: 'a sheep farm in Patagonia', at: [-39.6, -66.8], bearing: 270, rim: [[0, -20, 200], [0, -140, 140], [-120, 150, 145], [-10, 170, 120], [50, 130, 110]], fade: 45, clear: [[0, -20, 190], [0, -140, 130], [-120, 150, 130], [-10, 170, 110], [50, 130, 100]], wild: 0, water: 'turquoise',
  drain: true,
  lakes: [{ n: 'the lake of the sheep farm', level: 5.3, ring: G_LAKE }], rivers: [{ n: 'the Negro River', p: G_IN }, { n: 'the Negro River', p: G_OUT }, { n: 'the Colorado River', p: G_COL }],
  land: (u, v, h) => 36 - G_LOW,
  top(u, v) { const f = Math.hypot(u - 34, v + 56), h = 36 + (2.6 * fbm(u / 60, v / 60, 104) + 5 * smooth(20, 90, v) * smooth(60, 160, Math.abs(u + 40)) * (0.6 + 0.4 * noise(u / 40, v / 40, 105))) * smooth(48, 78, f); let y = Math.max(h, gWalls(u, v), gTeeth(u, v), gDome(u, v)) - G_LOW; if (v > 90) { const g = gNegro(u, v); y = Math.min(y, g.y + 2 + 2.1 * Math.max(0, g.d - 11)); } return y; },
  look(u, v, o) {
    const w = gWalls(u, v), t = gTeeth(u, v), d = gDome(u, v), m = Math.max(w, t, d); o.biome = 'steppe'; o.farm = o.wood = 0; o.floor = 30 - G_LOW; o.snow = 400;
    if (m > 43) { o.rock = 1; o.tone = 0.65; o.snow = t >= m ? 240 : (d >= m ? 80 : 88) - G_LOW; if (t >= m) paint(o, 'granite'); land(o, [0.46, 0.54, 0.30]); return; } o.rock = 0; paint(o, 'gold', 0.9); land(o, GOLD);
  },
  things: [
    ['pfg_house', 18, -56, 10, { size: 1.5 }], ['pfg_house', 4, -82, 30, { size: 1.05 }], ['pat_shed', 68, -48, -4, { size: 1.3 }], ['pat_corral', 52, -80, 0, {}], ['windpump', 40, -48, 0, { size: 1.6 }], ['est_tank', 46, -60, 0, { size: 0.35 }], ['pier', -14, -18, -80, { size: 0.45, h: 'water', sink: 0, room: 0 }], ['gate_wood', 18, -101, 4, { sink: 0.1, size: 1.1 }],
    ...fences([[-10, -96], [13, -100.5]], [[23, -101], [78, -104]], [[78, -104], [96, -32]], [[96, -32], [4, -28]], [[4, -28], [-10, -96]], [[42, -96], [72, -96]], [[72, -96], [72, -66]]),
  ],
  trees: [
    ...[[[-13, -92], [0, -30]], [[4, -25], [40, -25]], [[62, -25], [98, -29]], [[99, -36], [82, -100]], [[-7, -99], [8, -102]]].flatMap(P => along(P, 6.2).map(([u, v], i) => ['tree_poplar', u, v, 1.1 + 0.35 * ((i * 0.618) % 1), i * 63])), ...grove(['tree_oak'], [[34, -84], [30, -94], [-2, -72], [26, -44], [0, -52]], 0.6, 0.8),
    ...grove(['tree_rock_flat', 'tree_rock_big', 'tree_boulders'], [[-46, -92], [-54, -88], [-38, -98], [-62, -96], [-70, -100], [60, -112], [104, -90], [-100, -60], [-28, 60], [40, 50]], 0.9, 1.5), ...grove(['tree_shrub', 'tree_scrub'], [[-88, -84], [-50, -110], [-94, -98], [84, -110], [104, -104], [-40, -80], [116, -84], [-120, -60], [30, 20], [-30, 40], [70, 10], [120, -20]], 1.1, 1.8),
  ],
  plant: [[2600, (u, v, h, rise, w) => (rise > 0.5 || h > 80 - G_LOW || u > -14 && u < 100 && v > -106 && v < -24 ? null : h > 44 - G_LOW && v > 90 ? pick(w, [[0.10, 'tree_shrub'], [0.10, 'tree_lenga'], [0.05, 'tree_tussock']]) : pick(w, [[0.13, ['tree_tussock', 1.1]], [0.03, 'tree_shrub'], [0.03, 'tree_scrub'], [0.008, 'tree_boulders']]))]],
  paths: [{ p: curve([[-2, -306], [4, -262], [-2, -200], [-4, -160], [10, -132], [22, -116], [18, -100], [22, -84], [36, -72], [54, -66]], 6), w: 4, lay: true }], roads: [[-2, -306, 'dirt']],
  fly: [
    { name: 'between the needles', kind: 'between', way: [[10, -160, 36.5], [-24, -20, 50.1], [-60, 104, 77.9], [-74, 196, 28.4], [-88, 280, 81]], room: 12 },
    { name: 'over the lake and the farm', kind: 'over', way: [[-220, -20, 24.7], [-130, -20, 9.7], [-50, -20, 11.1], [20, -6, 14], [90, 10, 19], [170, 0, 27.6]], room: 9 },
  ],
};

// ---- A village on stilts on the Amazon
const L_LAKE = [[-262, -66], [-200, -70], [-150, -70], [-104, -62], [-66, -46], [-28, -41], [20, -43], [58, -32], [88, -10], [122, 8], [160, 14], [214, 22], [250, 6], [256, -30], [236, -62], [190, -72], [140, -76], [106, -92], [64, -114], [10, -120], [-50, -126], [-110, -146], [-170, -140], [-226, -118], [-262, -112]], lShore = ringAt(L_LAKE);
const AMAZONVILLAGE = {
  id: 'amazonvillage', pic: 'sa-amazon-village', name: 'a village on stilts', at: [-3.359, -63.031], bearing: 20, rim: [[0, -20, 225], [120, -20, 150]], fade: 65, clear: [], water: 'brown',
  lakes: [{ n: 'the Amazon', level: 0.9, ring: L_LAKE }],
  land: (u, v, h) => { const r = Math.hypot(u - 6, (v - 8) * 1.1); return mix(v > -90 ? 2.5 + 0.35 * fbm(u / 30, v / 30, 111) : 3.4 + 0.6 * fbm(u / 30, v / 30, 111), Math.min(h, 12), 0.6 * smooth(104, 190, r)); },
  look(u, v, o) { const r = Math.hypot(u - 6, (v - 8) * 1.1), d = lShore(u, v); o.biome = 'rain'; o.farm = 0; o.rock = 0; o.wood = smooth(96, 118, r) * smooth(4, 14, d); land(o, d < 5 ? [0.62, 0.48, 0.30] : [0.40, 0.58, 0.24], 0.95); o.wild = v < -100 ? 0 : smooth(100, 124, r); },
  build({ set, r }) {
    const H = 1.7, K = 1.5, W = P => { for (const [u, v, t] of along(curve(P, 10), 9.8, 4.9)) set('amz_walk', u, v, t, { h: H, sink: 0, size: [1.02, K, K], room: 0 }); };
    const bridge = P => { for (const [u, v, t] of along(P, 9.9, 4.9)) set('walk_deck', u, v, t, { h: 1.6, sink: 0, size: [1, 2, 2.2], room: 0 }); };
    bridge([[-56, -138], [-16, -48]]); bridge([[86, -22], [138, -84]]);
    const lanes = [[[-104, -54], [-60, -46], [-16, -48], [30, -46], [86, -22]], [[-16, -48], [-6, -10], [2, 34], [-4, 78]], [[-98, -10], [-50, -10], [-6, -10], [40, -6], [94, 8]], [[-84, 34], [-40, 28], [2, 34], [46, 36], [88, 44]], [[-60, -46], [-50, -10], [-40, 28]], [[30, -46], [40, -6], [46, 36]]]; for (const l of lanes) W(l);
    const near = lanes.map(l => lineAt(curve(l, 8))), placed = [[17, 14, 19]];
    set('amz_church', 17, 14, 0, { h: H, sink: 0, size: 1.6 });
    // The houses stand along the lanes, their porches to the river; the floors are level with the planks.
    const spots = [[-92, -64, 8], [-72, -58, 5], [-38, -58, -4], [10, -58, 0], [46, -52, -8], [66, -44, -14]]; for (let v = -36; v < 92; v += 12.8) for (let u = -112; u < 120; u += 13.2) spots.push([u + 3 * (r() - 0.5) + (v * 7 % 9), v + 2 * (r() - 0.5), 14 * (r() - 0.5)]);
    let i = 0; for (const [u, v, t] of spots) { const d = Math.min(...near.map(f => f(u, v))); if (d < 8 || d > 24 || lShore(u, v) < -24 || Math.hypot(u - 4, (v - 18) * 1.15) > 108 || placed.some(([a, b, q]) => Math.hypot(u - a, v - b) < q)) continue; placed.push([u, v, 12.4]); set('palafito_' + 'aebfdgcebfag'[i % 12], u, v, t, { h: H, sink: 0, size: K * 0.94 }); i++; }
    // Floating houses, boats, canoes, lilies.
    for (const [u, v, t, k] of [[-2, -86, 8, 'e'], [20, -80, 4, 'b'], [118, -18, 0, 'g']]) set('palafito_' + k, u, v, t, { h: -2, sink: 0, size: K }); set('boat_river', 58, -76, 12, { h: 'water', sink: 0, size: 1.6 }); set('boat_river', 160, -30, 160, { h: 'water', sink: 0, size: 0.9 });
    for (const [u, v, t] of [[-78, -66, 20], [-66, -70, 34], [-58, -62, 70], [-46, -58, -10], [-92, -72, 160], [72, -48, 60], [78, -44, 74], [-34, -56, 100], [96, -20, 30]]) set('canoe', u, v, t, { h: 'water', sink: 0.1, size: 1.3, room: 0 });
    for (const [u, v, k] of [[-72, -112, 0.8], [-84, -118, 0.9], [-66, -120, 0.7], [104, -72, 0.9], [96, -82, 0.8], [112, -80, 0.7], [-112, -64, 0.7]]) set('lily_giant', u, v, u * 7, { h: 'water', sink: 0, size: k, room: 0 });
  },
  trees: [['tree_kapok', -34, 78, 1.5, 0], ['tree_kapok', 74, 82, 1.4, 90], ['tree_kapok', 22, 104, 1.4, 200], ...grove(['tree_palm'], [[-90, -20], [-76, 0], [-60, 26], [-20, 56], [20, 60], [58, 34], [92, 44], [-44, 60], [54, -8], [66, 72], [-14, 14], [-100, 20], [22, -10], [-40, 24], [100, 14]], 0.9, 1.3), ...grove(['tree_jungle', 'tree_palm'], [[-70, -130], [-86, -136], [-30, -138], [-14, -132], [6, -132], [22, -128], [40, -132], [128, -98], [144, -94], [150, -104], [118, -104], [-100, -152]], 0.9, 1.3)],
  plant: [[1100, (u, v, h, rise, w) => { const d = lShore(u, v); if (d < 3) return null; const k = Math.hypot(u - 6, (v - 8) * 1.1); if (v < -100) return pick(w, [[0.16, 'tree_jungle'], [0.08, 'tree_palm'], [0.2, ['tree_fern', 1.4]]]); return k < 98 ? pick(w, [[0.07, 'tree_jungle'], [0.05, 'tree_palm'], [0.16, ['tree_fern', 1.6]]]) : pick(w, JUNGLE); }]],
  paths: [{ p: curve([[-104, -262], [-90, -210], [-68, -164], [-57, -141]], 6), w: 4.4, kind: 'red', lay: true }, { p: curve([[139.5, -86], [152, -110], [170, -150], [188, -200]], 6), w: 4.4, kind: 'red', lay: true }], roads: [[-104, -262, 'red'], [188, -200, 'red']],
  fly: [
    { name: 'along the river past the village', kind: 'over', way: [[-250, -90, 25.1], [-150, -104, 18.1], [-60, -94, 17.6], [6, -102, 16.6], [62, -93, 16.6], [114, -66, 16.1], [170, -42, 17.1], [260, -24, 27.1]], room: 9 },
  ],
};
export default [ROPE, PARANA, AMAZONBRIDGE, VIADUCT, RUTA40, TRANSAMAZON, HAIRPINS, COFFEE, TERRACES, VINEYARD, FAZENDA, ESTANCIA, PATAGONIAFARM, AMAZONVILLAGE];
