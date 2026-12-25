// Coasts and wild country of South America: dunes, capes, islands, rivers in the forest, wetlands, savanna, moor, steppe, lakes, a volcano, a fjord.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, rng, smooth, table } from './shape.js';
import { Net, Relief, shards } from '../ridges.js';

const SEA = -1.6;
const lazy = make => { let f = null; return (u, v) => (f ||= make())(u, v); };
const near = (u, v, a, b) => Math.hypot(u - a, v - b);
const lump = (u, v, a, b, ra, rb, h, p = 1.5) => { const d = ((u - a) / ra) ** 2 + ((v - b) / rb) ** 2; return d >= 1 ? 0 : h * (1 - d) ** p; };   // a soft hill
// A mountain range from its summits [[u, v, height]…] in chains, and peaks that stand alone. Rock above `floor`; −40 where there is none.
const range = (seed, floor, chains, lone = [], o = {}, chip = 4) => lazy(() => {
  const n = new Net(seed, () => floor); for (const c of chains) n.chain(c.map(([x, y, z]) => ({ x, y, z })), o); for (const [x, y, z, q] of lone) n.pyramid(x, y, z, q); const r = new Relief(n.segs, () => floor, 20, n.tris);
  return (u, v) => { const h = r.at(u, v); return h <= floor ? -40 : h + chip * shards(u, v, 13.5) * Math.min(1, (h - floor) / 40); };
});
// A volcano: steeper toward its top, gullies down its sides, cut off flat (a share `flat` of its height) with a bowl in it.
const cone = (u, v, a, b, r, H, n, seed, flat = 0, bowl = 0) => {
  const x = u - a, y = v - b, d = Math.hypot(x, y) / r; if (d > 1.2) return 0; const t = Math.atan2(y, x), g = Math.abs(((t / 6.283 * n + 0.35 * noise(d * 3, t * 1.4, seed) + 100) % 1) * 2 - 1), k = Math.max(0, 1 - d), raw = k ** 1.3 * (1 + 0.08 * noise(x / 40, y / 40, seed)), top = 1 - flat;
  return H * (raw > top ? top - bowl * smooth(top, top + 0.10, raw) : raw) * (1 - 0.16 * g * smooth(0, 0.3, k) * smooth(0.86, 0.6, k)) + 4 * fbm(x / 24, y / 24, seed + 3, 3) * smooth(0, 0.16, k) * smooth(1, 0.85, raw / top);
};
// A round-topped granite hill of the Brazilian coast: steep sides, a full crown.
const dome = (u, v, a, b, ra, rb, h, seed) => { const d = Math.hypot((u - a) / ra, (v - b) / rb) * (1 + 0.14 * noise(u / 26, v / 26, seed)); return d >= 1 ? 0 : h * (1 - d ** 2.6) ** 0.9; };
// The outline of a pond: an egg turned by `turn` degrees, a little uneven.
const pond = (a, b, ra, rb, turn = 0, seed = 1, wob = 0.16) => { const T = turn * Math.PI / 180, c = Math.cos(T), s = Math.sin(T); return Array.from({ length: 9 }, (_, i) => { const t = i / 9 * 6.283, k = 1 + wob * noise(seed * 3.7 + Math.cos(t) * 1.3, Math.sin(t) * 1.3, 5), x = Math.cos(t) * ra * k, y = Math.sin(t) * rb * k; return [a + x * c - y * s, b + x * s + y * c]; }); };
const outline = P => { const f = ringAt(curve(P, 6, true).map(q => [q[0], q[1]])); return f; };
const bay = (d, deep = 3.4, far = 0.03) => SEA - 0.15 - deep * (1 - Math.exp(-d / 5)) - Math.min(9, far * d);   // calm water: it drops away at the beach and then lies almost level, so no breakers roll in
const shelf = (d, k = 0.13, deep = 8) => SEA - 0.15 - Math.min(deep, k * d);   // the sea's bed, d metres out from the shore

// ---- Lençóis Maranhenses: white dunes with lagoons between them, down to the surf.
const LEN_COAST = [[-330, -80], [-240, -52], [-190, -52], [-150, -62], [-100, -61], [-75, -70], [-50, -75], [-25, -72], [0, -66], [25, -57], [50, -50], [75, -42], [100, -38], [125, -42], [150, -48], [200, -60], [270, -56], [330, -70]];
const onCoast = u => { let i = 0; while (i < LEN_COAST.length - 2 && LEN_COAST[i + 1][0] < u) i++; const [a, b] = [LEN_COAST[i], LEN_COAST[i + 1]], t = clamp((u - a[0]) / (b[0] - a[0]), 0, 1); return mix(a[1], b[1], t * t * (3 - 2 * t)); };
const LAGOONS = [[-70, -2, 41, 15, 8, 1.4], [-140, 34, 44, 21, -4, 1.4], [-20, 44, 36, 14, 14, 1.4], [116, 26, 34, 23, 6, 1.4], [188, 6, 30, 16, 10, 1.4], [-212, 6, 28, 15, -8, 1.4],
  ...(() => { const r = rng(417), o = []; [[92, 72], [134, 76], [178, 82], [224, 88], [270, 94], [312, 100]].forEach(([v, gap], j) => { for (let u = -330 + (j % 2) * gap / 2; u < 340; u += gap) o.push([u + r.in(-13, 13), v + r.in(-9, 9), r.in(26, 39), r.in(13, 19), r.in(-10, 22), 1.9 + 0.5 * Math.min(j, 4)]); }); return o; })()];
const LAG = LAGOONS.map(([a, b, ra, rb, turn, L]) => { const t = turn * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return [a, b, ra, rb, c, s, L]; });
const LENCOIS = {
  id: 'lencois', pic: 'sa-geo-lencois', name: 'the dunes of Lençóis Maranhenses', at: [-2.7, -43.2], bearing: 200, rim: [[0, 70, 290], [0, -130, 190], [-180, 130, 180], [180, 130, 180]], fade: 50, wild: 0, dry: true,
  fly: [{ name: 'low over the lagoons', kind: 'over', way: [[-30, -250, 14], [-36, -130, 14], [-44, -40, 15], [-30, 60, 15], [20, 150, 15], [80, 230, 18]], room: 12 }],
  top(u, v) {
    const d = v - onCoast(u) + 2.5 * noise(u / 14, 1.5, 61); if (d < 0) return shelf(-d, 0.08, 9);
    let h = 99; for (const [a, b, ra, rb, c, s, L] of LAG) {   // sand rises from every lagoon, gently before the wind and steeply behind the crest: the lowest of these slopes is the ground
      const x = (u - a) * c + (v - b) * s, y = -(u - a) * s + (v - b) * c, l = Math.hypot(x, y); if (l > 130) continue; const k = Math.hypot(x / ra, y / rb), e = l * (1 - 1 / Math.max(k, 0.05)); if (e < 0) { h = Math.min(h, L); continue; }
      const lee = l > 0 ? ((u - a) * 0.62 + (v - b) * 0.78) / l : 0, w = mix(48, 17, smooth(0.1, 0.8, lee)), t = Math.min(1, e / w); h = Math.min(h, L + 0.5 + (b < 60 ? 12 : 9) * t * (1.6 - 0.6 * t));
    }
    const beach = SEA + 0.07 * d, open = smooth(26, 62, d); if (h > 50) h = 12; h += 0.5 * noise(u / 21, v / 21, 62);
    h = mix(Math.min(beach, 1.6 + 0.02 * d + 0.8 * Math.max(0, noise(u / 17, v / 12, 63)) * smooth(20, 34, d)), h, open); const o = near(u, v, 42, 10) * (1 + 0.1 * noise(u / 12, v / 12, 64)); return mix(2.6, h, smooth(38, 56, o) * smooth(0, 1, open) + (1 - open));
  },
  lakes: LAGOONS.map(([a, b, ra, rb, turn, L], i) => ({ n: 'the lagoons of Lençóis', ring: pond(a, b, ra, rb, turn, i, 0.24), level: L })),
  rivers: [{ n: 'the lagoons of Lençóis', p: [[108, 14, 11, 1.4], [97, -6, 11, 1.4], [92, -22, 12, 0.4], [96, -36, 14, -0.6], [94, -54, 18, -1.6]] }],
  look(u, v, o) {
    o.farm = 0; o.wood = 0; o.rock = 0; o.biome = 'desert'; const d = v - onCoast(u), oasis = near(u, v, 42, 10) * (1 + 0.16 * noise(u / 12, v / 12, 64)); o.col = [0.97, 0.92, 0.80]; o.c = 1;
    if (oasis < 38) { o.col = oasis < 30 ? [0.34, 0.50, 0.20] : [0.62, 0.64, 0.36]; o.biome = 'rain'; } else if (d > 14) { o.style = 'dunes'; o.s = smooth(14, 34, d); }
    if (d > 26 && d < 52 && noise(u / 26, v / 9, 65) > 0.34) { o.col = [0.55, 0.62, 0.30]; o.c = 0.8; o.s = 0; }   // beach grass on the first ridge
    o.water = noise(u / 60, v / 60, 66) > 0 ? 'green' : 'teal'; o.w = 0.5;
  },
  things: [['hut_thatch_a', 34, 2, 14, { size: 0.95, h: 3.4 }], ['hut_thatch_b', 52, 0, -10, { size: 0.9, h: 3.4 }], ['hut_thatch_a', 56, 12, -30, { size: 0.85, h: 3.4 }]],
  trees: [...[[20, 8], [28, 16], [24, 24], [36, 26], [44, 20], [47, 30], [58, 26], [66, 16], [70, 6], [62, -4], [16, 0], [40, 36], [30, 33], [55, 34]].map(([u, v], i) => ['tree_palm', u, v, 1.15 + 0.35 * ((i * 0.618) % 1)]),
    ...[[18, -4], [24, -6], [30, 11], [44, -10], [62, 6], [68, -2], [26, 6], [48, 13], [38, 18], [60, 20], [34, -8], [52, -9], [16, 14], [72, 12]].map(([u, v], i) => ['tree_oak', u, v, 0.34 + 0.16 * ((i * 0.37) % 1)])],
  plant: [[700, (u, v, h, rise, w) => { const o = near(u, v, 42, 10); return o < 36 ? (w < 0.5 ? ['tree_fern', 1.3] : w < 0.7 ? ['tree_shrub', 1] : null) : null; }], [3000, (u, v, h, rise, w) => { const d = v - onCoast(u); return d > 26 && d < 54 && noise(u / 26, v / 9, 65) > 0.36 ? ['tree_tussock', 0.55] : null; }]],
};

// ---- The marble chapels: white and grey marble islands, eaten away by the water into arches, in the turquoise Lake General Carrera, with an ice front behind.
const MW = -1.1, M0 = 14;   // the shapes are written for a lake at 12.9 m
const MLAKE = [[-40, -230], [30, -230], [44, -160], [48, -128], [60, -112], [74, -98], [80, -84], [82, -66], [76, -46], [66, -30], [66, -6], [60, 22], [70, 60], [92, 104], [100, 150], [78, 196], [30, 214], [-8, 204], [-34, 160], [-52, 112], [-40, 66], [-16, 34], [-18, 14], [-42, -4], [-70, -18], [-63, -34], [-84, -50], [-62, -68], [-82, -82], [-72, -106], [-58, -128], [-52, -170]];
const mLake = outline(MLAKE), mTongue = lineAt([[-40, 14, 32], [-90, 48, 42], [-150, 88, 40], [-205, 124, 34]]), mFar = lineAt([[34, 206, 34], [44, 262, 40]]);
const mPeaks = range(31, 30, [[[-320, 96, 96], [-256, 124, 138], [-206, 158, 104], [-150, 178, 80], [-112, 214, 52]], [[-300, 40, 78], [-226, 58, 74], [-176, 40, 52]]], [], { face: 1.2 }), mBack = range(32, 26, [[[70, 270, 70], [122, 254, 96], [170, 252, 116], [214, 226, 88]], [[-120, 276, 66], [-62, 268, 80], [-18, 276, 58]], [[6, 306, 56], [60, 310, 60]]], [], { face: 1.05 });
const mRight = (u, v) => { const q = 28 + 0.50 * Math.max(0, u - 78 - 0.10 * Math.max(0, v)) + 5 * noise(u / 40, v / 40, 71) + 2 * noise(u / 13, v / 13, 72), k = q / 27, i = Math.floor(k), f = k - i; return (i + (f < 0.68 ? 0.62 * f / 0.68 : 0.62 + 0.38 * (f - 0.68) / 0.32)) * 27; };
const mIce = (u, v) => Math.min(mTongue(u, v), 0) < 0 ? 1 : 0;
const MARBLE = {
  id: 'marble', pic: 'sa-geo-marble', name: 'the marble chapels', at: [-46.534, -73.932], bearing: 258, rim: [[0, -20, 178], [-205, 110, 114], [170, 80, 108], [30, 230, 97], [-90, 190, 95]], fade: 55, wild: 0, dry: true,
  fly: [{ name: 'between the marble islands', kind: 'between', way: [[26, -250, 18], [18, -165, 15], [9, -88, 14], [1, -36, 14], [2, 10, 14], [10, 60, 14], [18, 120, 15], [20, 195, 18]], room: 10 }],
  top(u, v) {
    const d = mLake(u, v); if (d < 0) return MW - 0.3; let h = u > 40 && v < 230 ? mix(33, mRight(u, v), smooth(66, 90, u)) : 34 + 4 * noise(u / 42, v / 42, 73) + 1.6 * noise(u / 12, v / 12, 74); if (v > 150) h = mix(h, 24, smooth(150, 230, v) * smooth(210, 130, u));
    h = Math.max(h, mPeaks(u, v) - 1, mBack(u, v) - 1); const g = mTongue(u, v); if (g < 6) h = mix(27 + 58 * mTongue.t ** 1.15 + 3.5 * noise(u / 9, v / 9, 75), h, smooth(-5, 6, g)); const f = mFar(u, v); if (f < 6) h = mix(24 + 10 * mFar.t + 2 * noise(u / 9, v / 9, 76), h, smooth(-5, 6, f));
    return Math.max(MW + 0.6, h - M0);
  },
  lakes: [{ n: 'Lake General Carrera', ring: MLAKE, level: MW }], water: 'turquoise',
  look(u, v, o) {
    const d = mLake(u, v), g = mTongue(u, v), f = mFar(u, v), p = mPeaks(u, v), b = mBack(u, v); o.farm = 0; o.biome = 'meadow'; o.col = [0.40, 0.54, 0.24]; o.c = 0.85; o.wood = 0; o.water = 'teal'; o.w = 0.5;
    if (g < 1 || f < 1) { o.style = 'icefall'; o.s = 1; o.col = [0.88, 0.94, 0.97]; o.c = 1; o.biome = 'snow'; return; }
    if (p > 32 || b > 28) { o.rock = 1; o.tone = 0.8; o.floor = 12; o.snow = b > p ? 34 : 46; o.style = 'greywall'; o.s = 0.6; return; }
    o.rock = 0; o.style = 'greywall'; o.s = d < 16 || u > 80 ? 1 : 0; if (d > 14 && noise(u / 34, v / 34, 77) > 0.30) o.wood = 0.7;
  },
  things: [['marble_b', -28, -84, -6, { size: 2.8, h: MW, sink: 1.2 }], ['marble_a', 46, -88, 12, { size: 2.6, h: MW, sink: 3.4 }], ['marble_b', 32, -22, 6, { size: 2.5, h: MW, sink: 3 }], ['marble_a', 68, -14, -18, { size: [2.2, 2.0, 2.2], h: MW, sink: 2, room: 0 }],
    ['tree_rock_flat', -54, -46, 20, { size: 1.1, h: MW - 1.4 }], ['tree_rock_flat', -44, -112, 60, { size: 1, h: MW - 1.4 }], ['tree_rock_crag', 6, -96, 10, { size: 1.2, h: MW - 1 }], ['tree_rock_flat', 2, 26, 0, { size: 1, h: MW - 1.4 }]],
  trees: [['tree_rock_big', 86, -104, 1], ['tree_rock_flat', 72, -122, 0.9], ['tree_rock_big', 118, -30, 1.4]],
  plant: [[2600, (u, v, h, rise, w) => (mTongue(u, v) < 8 || mFar(u, v) < 8 || h > 70 || mLake(u, v) < 5 ? null : noise(u / 34, v / 34, 77) > 0.22 ? (w < 0.35 && rise < 0.7 ? ['tree_lenga', 0.6] : ['tree_shrub', 1.4]) : w < 0.05 ? ['tree_lenga', 0.6] : w < 0.15 ? ['tree_shrub', 1.2] : w < 0.20 ? ['tree_boulders', 1.2] : null)], [500, (u, v, h, rise, w) => (u > 90 && h > 30 && h < 82 && rise < 0.8 && w < 0.5 ? ['tree_pine', 0.9] : null)]],
};

// ---- Cape Horn: a dark headland with green tops, the albatross and the light on it, needles in the surf.
const HRING = [[18, -62], [34, -48], [46, -22], [62, 6], [76, 36], [62, 74], [26, 112], [-16, 132], [-60, 118], [-100, 84], [-120, 44], [-112, 14], [-80, 10], [-48, 11], [-26, -2], [-9, -28], [0, -54]], hLand = outline(HRING), hIsle = outline([[88, 96], [120, 84], [160, 94], [172, 116], [140, 134], [104, 128]]);
const hPeaks = range(41, 2, [[[-276, 150, 26], [-228, 172, 52], [-186, 184, 45], [-140, 178, 62], [-96, 190, 42], [-60, 196, 28]]], [], { face: 1.35, gap: [20, 34] }), hPath = lineAt([[-66, 74], [-40, 52], [-22, 34], [-6, 26], [6, 18]]);
const HORN = {
  id: 'horn', pic: 'sa-geo-horn', name: 'Cape Horn', at: [-56.324, -67.968], bearing: 340, rim: [[0, -10, 190], [-160, 165, 130], [120, 100, 90]], fade: 50, wild: 0, kind: 0.15,
  fly: [{ name: 'between the cape and the black needle', kind: 'between', way: [[-190, -10, 16], [-110, -30, 15], [-50, -42, 15], [-12, -60, 15], [13, -92, 15], [24, -150, 16], [26, -230, 18]], room: 10 }],
  top(u, v) {
    const w = 3.2 * noise(u / 13, v / 13, 81) + 1.6 * noise(u / 5, v / 5, 82), d = -hLand(u, v) + w, e = -hIsle(u, v) + w, p = hPeaks(u, v); let h = shelf(Math.max(0, Math.min(-d, -e)), 0.24, 14);
    if (d > 0) { const t = 41 - 0.22 * Math.max(0, 14 - u) - 0.16 * Math.max(0, v - 40) - 16 * smooth(0, -40, v) - 10 * smooth(48, 72, u) + 2.2 * noise(u / 24, v / 24, 85); h = SEA + (Math.max(9, t) - SEA) * (0.16 * smooth(0, 3, d) + 0.84 * smooth(3, 12, d + 2 * noise(u / 7, v / 7, 86))); }
    if (e > 0) h = SEA + (20 + 5 * noise(u / 26, v / 26, 87)) * smooth(0, 14, e); return p > 2.5 ? Math.max(h, p - 4) : h;
  },
  look(u, v, o) {
    o.farm = 0; o.wood = 0; o.biome = 'steppe'; if (hPeaks(u, v) > 5) { o.rock = 1; o.tone = 0.9; o.snow = 38; o.floor = -4; o.style = 'basalt'; o.s = 0.7; o.col = [0.36, 0.40, 0.24]; o.c = 0.8; return; }
    o.rock = 0; o.style = 'basalt'; o.s = 1; o.col = noise(u / 20, v / 20, 88) > -0.1 ? [0.60, 0.58, 0.29] : [0.44, 0.50, 0.23]; o.c = 1; const p = hPath(u, v); if (p < 2.2) { o.col = [0.66, 0.56, 0.40]; o.s = 0; } if (hLand(u, v) > -4 && hIsle(u, v) > -4) { o.style = 'lava'; o.s = 1; o.col = [0.20, 0.19, 0.20]; o.biome = 'desert'; }
  },
  build({ set }) {   // broken rock at the foot of the cliffs
    const r = rng(83); for (const [u, v] of along([...HRING, HRING[0]], 8.5)) { if (v > 70 && u > -90) continue; const a = r() * 6.28, k = r.in(1, 7); set(r() < 0.6 ? 'lava_rock' : 'tree_rock_crag', u + Math.cos(a) * k, v + Math.sin(a) * k, r() * 360, { size: r.in(0.55, 1.25), h: SEA - 0.6, sink: 0, room: 0 }); }
  },
  things: [['horn_bird', 0, 6, 0, { size: 5 }], ['horn_light', 30, 28, 0, { size: 1.8 }], ['rock_needle_a', -18, -82, 10, { size: 1.55, h: 'water' }], ['rock_needle_b', 46, -84, -20, { size: 1.5, h: 'water' }], ['rock_needle_b', 66, -70, 30, { size: 0.7, h: 'water' }], ['rock_needle_a', 88, 6, 40, { size: 1.45, h: 'water' }], ['rock_needle_b', 114, 2, 80, { size: 1, h: 'water' }],
    ['rock_needle_b', -98, -8, 0, { size: 0.9, h: 'water' }], ['rock_needle_b', -62, -34, 50, { size: 0.5, h: 'water' }], ['rock_needle_a', -128, 2, 0, { size: 0.8, h: 'water' }], ['rock_needle_a', -182, 78, 0, { size: 1.9, h: 'water' }], ['rock_needle_b', 72, -40, 100, { size: 0.55, h: 'water' }], ['ship_schooner', 196, 78, 160, { size: 1.5, h: 'water', sink: 0 }]],
  plant: [[2200, (u, v, h, rise, w) => (h < 6 || h > 46 || hPath(u, v) < 3 ? null : w < 0.55 ? ['tree_tussock', 0.8] : w < 0.62 ? ['tree_shrub', 0.8] : w < 0.68 ? ['tree_rock_flat', 0.6] : null)]],
};

// ---- Easter Island: a row of moai on their platform before the great crater, black lava in the surf, one white beach with palms.
const EI = outline([[-150, -8], [-128, -22], [-112, -50], [-92, -72], [-50, -78], [0, -70], [50, -80], [98, -72], [118, -52], [100, -36], [84, -26], [70, -6], [82, 14], [106, 23], [140, 18], [180, 28], [204, 44], [188, 60], [150, 72], [118, 100], [100, 150], [70, 196], [20, 220], [-40, 230], [-100, 228], [-150, 214], [-190, 180], [-212, 135], [-206, 88], [-182, 40]]);
const eCr = (u, v) => Math.hypot((u + 108) / 88, (v - 122) / 72) * (1 + 0.05 * noise(u / 30, v / 30, 91)), eRim = (u, v) => 17 + 31 * smooth(-0.35, 0.75, ((v - 122) * 0.9 - (u + 108) * 0.30) / (near(u, v, -108, 122) + 1)) + 2.5 * noise(u / 18, v / 18, 92);
const eBeach = (u, v) => near(u, v, 86, -2) - 32, eDirt = lineAt([[-150, 20], [-104, 2], [-66, 14], [-20, 20], [20, 6], [48, 22], [40, 60], [10, 90], [24, 130]]), eDirt2 = lineAt([[20, 6], [44, -40], [20, -56]]);
const EASTER = {   // a mission lands on a floating strip west of it (−25.6°, −110.3°; here u −267, v −202 … 218): nothing may stand out of the water left of u −207
  id: 'easter', pic: 'sa-geo-easter', name: 'Easter Island', at: [-27.1, -109.4], bearing: 60, rim: [[0, 20, 250]], fade: 34, wob: 6, wild: 0, kind: 0.35,
  fly: [{ name: 'past the row of moai', kind: 'over', way: [[-170, -110, 34], [-110, -62, 16], [-50, -48, 15], [10, -46, 15], [70, -36, 16], [130, 0, 24], [200, 60, 26]], room: 12 }, { name: 'over the crater lake', kind: 'over', way: [[-70, -110, 44], [-92, 20, 24], [-104, 110, 28], [-96, 200, 16], [-70, 290, 60]], room: 12 }],
  top(u, v) {
    const d = Math.min(-EI(u, v) + 2.6 * noise(u / 11, v / 11, 93) + 1.6 * noise(u / 5, v / 5, 94), (u + 205) * 0.8), b = eBeach(u, v); if (u < -206) return shelf(-u - 200, 0.34, 17); if (d < 0) return b < 60 ? bay(-d, 3, 0.05) : shelf(-d, 0.34, 17);
    let h = 6.5 + 4 * smooth(10, 90, d) + 1.1 * noise(u / 36, v / 36, 96); const q = eCr(u, v), H = eRim(u, v);
    if (q < 1.75) h = q > 1 ? Math.max(h, 9 + (H - 9) * (1 - smooth(0.98, 1.75, q)) ** 1.35) : q > 0.62 ? mix(15, H, smooth(0.62, 0.99, q) ** 1.2) : 14.2 + 0.5 * noise(u / 9, v / 9, 97);
    h += lump(u, v, -58, 30, 26, 20, 8.5, 1.2); { const x = near(u, v, 72, 166); if (x < 62) h += 22 * (1 - x / 62) ** 1.1 - 9 * smooth(15, 5, x); } h += lump(u, v, 20, 100, 60, 46, 7) + lump(u, v, 160, 44, 44, 20, 8);
    if (b > 14 && u > -140 && v < 36) h = Math.min(h, SEA + 1.6 + 0.40 * d + 1.5 * noise(u / 5, v / 5, 95) + 0.8 * noise(u / 2.6, v / 2.6, 90));   // the black lava apron
    const wall = b < 14 ? mix(26, 5, smooth(-4, 14, b)) : u < -140 ? 12 : 3; return SEA + (h - SEA) * smooth(-0.6, 1, d / wall) ** (b < 14 ? 1.3 : 0.8);
  },
  look(u, v, o) {
    const d = -EI(u, v), q = eCr(u, v); o.rock = 0; o.farm = 0; o.wood = 0; o.biome = 'meadow'; o.style = 'basalt'; o.s = 1; o.c = 1; o.col = noise(u / 30, v / 30, 98) > 0.05 ? [0.76, 0.71, 0.37] : [0.68, 0.69, 0.33];
    if (q < 0.64) { o.style = 'flooded'; o.s = 1; o.biome = 'lake'; o.col = [0.36, 0.50, 0.40]; } else if (eBeach(u, v) < 0) { o.col = [0.95, 0.86, 0.68]; o.s = 0; o.biome = 'beach'; } else if (d < 14 + 5 * noise(u / 8, v / 8, 99) && (v < 40 && u > -140 || d < 3)) { o.style = 'lava'; o.s = 1; o.col = [0.22, 0.20, 0.20]; }
    else if (near(u, v, -58, 30) < 19) { o.col = [0.60, 0.42, 0.24]; o.c = 1 - smooth(8, 19, near(u, v, -58, 30)) * 0.8; o.s = 0; } else if (eDirt(u, v) < 2.2 || eDirt2(u, v) < 2.2) { o.col = [0.72, 0.56, 0.36]; o.s = 0; }
  },
  build({ set, up }) {
    const q = rng(77); for (const [u, v] of along([[-138, -14], [-126, -26], [-112, -54], [-92, -77], [-50, -84], [0, -76], [50, -86], [100, -78], [124, -52], [104, -33]], 7)) if (q() < 0.8) set('lava_rock', u + q.in(-4, 5), v + q.in(-7, 5), q() * 360, { size: q.in(0.5, 1.3), h: SEA - 0.5, sink: 0, room: 0 });
    const T = -11, c = Math.cos(T * Math.PI / 180), s = Math.sin(T * Math.PI / 180), a = -28, b = -24, S = 1.5; let g = 99; for (const x of [-45, -20, 0, 20, 45]) for (const y of [-6, 6]) g = Math.min(g, up(a + x * c - y * s, b + x * s + y * c)); g += 1.2;
    set('ahu', a, b, T, { size: S, h: g }); for (let i = 0; i < 15; i++) { const x = (i - 7) * 5.9, y = 1.6; set(i === 13 ? 'moai_a' : i % 3 === 1 ? 'moai_c' : 'moai_b', a + x * c - y * s, b + x * s + y * c, T, { size: S * (0.92 + 0.16 * ((i * 0.618) % 1)), h: g + 2.4 * S, sink: 0.1, room: 0 }); }
    [[-24, 66], [-10, 86], [-2, 60], [18, 62], [30, 66], [36, 84], [12, 100], [44, 92], [52, 96], [22, 88]].forEach(([u, v], i) => set(i % 2 ? 'moai_b' : 'moai_c', u, v, -14 + (i * 37) % 30, { size: 1.15, sink: 2.2 })); set('moai_down', 2, 74, 30, { size: 1.1 }); set('moai_down', 36, 56, 200, { size: 1 });
  },
  trees: [...[[58, -14], [62, -4], [66, 6], [60, 12], [70, 16], [78, 24], [88, 30], [96, 34], [54, 0], [64, 24], [74, 34], [104, 32], [56, -24], [50, 12]].map(([u, v], i) => ['tree_palm', u, v, 1 + 0.35 * ((i * 0.618) % 1)]),
    ...[[-66, -92], [-104, -84], [-120, -66], [-30, -88], [14, -84], [30, -90], [74, -90], [112, -74], [130, -58], [-146, -30], [128, -30], [126, -46]].map(([u, v], i) => ['tree_rock_crag', u, v, 1.0 + 0.7 * ((i * 0.41) % 1)])],
  plant: [[1500, (u, v, h, rise, w) => (h < 6 || eCr(u, v) < 0.7 ? null : w < 0.30 ? ['tree_tussock', 0.6] : w < 0.36 ? ['tree_rock_flat', 0.5] : w < 0.42 ? ['tree_shrub', 0.8] : null)]],
};

// ---- Galápagos: rust-red volcanoes, two bays on both sides of a green neck of sand, and the Pinnacle Rock.
const GI = outline([[-112, -96], [-96, -122], [-60, -142], [-24, -142], [6, -130], [12, -112], [0, -98], [-4, -82], [6, -66], [28, -58], [50, -56], [78, -52], [94, -44], [88, -30], [62, -14], [42, 0], [22, 14], [12, 34], [16, 54], [4, 66], [-14, 74], [-46, 86], [-60, 112], [-74, 152], [-112, 184], [-170, 184], [-222, 146], [-240, 90], [-222, 34], [-186, 2], [-154, -10], [-128, -18], [-106, -14], [-88, -20], [-72, -38], [-69, -58], [-80, -80]]), G2 = outline([[92, 176], [120, 164], [160, 170], [182, 190], [160, 212], [120, 214], [96, 200]]);
const gCone = lineAt([[-134, 72], [-128, 40], [-118, 10], [-122, -14]]), gRidge = lineAt([[-104, 26, 4], [-72, 22, 6], [-40, 16, 4], [-6, 2, 2]]), gSpur = lineAt([[8, -38, 2], [36, -34, 6], [66, -38, 5], [86, -42, 2]]), gBeach = (u, v) => Math.min(near(u, v, -84, -50) - 34, near(u, v, 4, -84) - 26, near(u, v, -36, -56) - 34);
const GALAPAGOS = {
  id: 'galapagos', pic: 'sa-geo-galapagos', name: 'the Galápagos Islands', at: [-0.656, -90.663], bearing: 60, rim: [[0, 0, 235], [140, 190, 90]], fade: 45, wob: 8, wild: 0, kind: 0.85,
  fly: [{ name: 'through the lava arch', kind: 'through', way: [[8, 250, 18], [18, 170, 13], [27, 104, 9.5], [31, 62, 9.5], [39, 34, 10.5], [54, 9, 12], [78, -11, 14], [110, -21, 16], [200, -26, 22]], room: 8 }, { name: 'round the pinnacle', kind: 'round', way: [[-190, -96, 16], [-110, -70, 15], [-40, -66, 15], [30, -86, 14], [92, -112, 14], [156, -104, 14], [196, -50, 14], [198, 30, 16], [160, 120, 18]], room: 12 }],
  top(u, v) {
    const w = 2.4 * noise(u / 12, v / 12, 101) + 1.3 * noise(u / 5, v / 5, 102), d = -GI(u, v) + w, e = -G2(u, v) + w, b = gBeach(u, v); if (d < 0 && e < 0) return near(u, v, -120, -70) < 62 || near(u, v, 40, -90) < 62 ? bay(Math.min(-d, -e), 3.4, 0.05) : shelf(Math.min(-d, -e), 0.28, 15);
    if (e > 0) return SEA + (5 + 17 * (1 - Math.min(1, near(u, v, 140, 190) / 40)) ** 1.1 - 6 * smooth(9, 3, near(u, v, 140, 190))) * smooth(0, 7, e);
    let h = 4 + 1.4 * noise(u / 26, v / 26, 104); h = Math.max(h, 3 + cone(u, v, -138, 92, 104, 52, 7, 105, 0.24, 0.16)); { const g = gRidge(u, v); h = Math.max(h, 19 - 0.62 * Math.max(0, g) * (v < 22 - 0.2 * (u + 70) ? 1.9 : 0.8) + 2.4 * noise(u / 12, v / 12, 106) - 6 * gRidge.t); } { const g = gSpur(u, v); h = Math.max(h, 14.5 - Math.abs(g > 0 ? g : 0) * (v < -40 ? 1.5 : 0.62) + 2 * noise(u / 10, v / 10, 107) - 6 * (1 - gSpur.t) ** 2); }
    { const x = near(u, v, -40, -112); if (x < 46) h = Math.max(h, 3 + 15 * (1 - smooth(13, 46, x)) ** 1.1 - (x < 13 ? 7.5 * smooth(13, 4, x) : 0)); } h = Math.max(h, 3 + lump(u, v, -46, 62, 46, 30, 9)); if (b < 0) h = Math.min(h, 2.6 - 1.2 * smooth(0, -30, b) + 0.5 * noise(u / 14, v / 14, 108));
    return SEA + (h - SEA) * smooth(0, b < 0 ? 16 : h > 9 ? 9 : 4.5, d) ** (b < 0 ? 1 : 0.8);
  },
  look(u, v, o) {
    const d = -GI(u, v), b = gBeach(u, v), f = gCone(u, v); o.rock = 0; o.farm = 0; o.wood = 0; o.biome = 'desert'; o.c = 1; o.col = noise(u / 24, v / 24, 109) > 0.1 ? [0.55, 0.31, 0.19] : [0.47, 0.25, 0.16]; o.style = 'basalt'; o.s = near(u, v, -138, 92) < 86 && d > 14 ? 0 : 1;
    if (b < 0) { const green = near(u * 0.8, v, -24, -52) < 25 + 6 * noise(u / 9, v / 9, 110) || near(u, v, -52, -84) < 14; o.s = 0; o.col = green ? [0.36, 0.54, 0.20] : [0.94, 0.82, 0.60]; o.biome = green ? 'meadow' : 'beach'; }
    else if (f < 9 + 5 * noise(u / 12, v / 12, 111) || d < 7 + 3 * noise(u / 7, v / 7, 112) && d > -30 || noise(u / 19, v / 19, 113) > 0.6) { o.style = 'lava'; o.col = [0.20, 0.17, 0.17]; } else if (v > 40 && noise(u / 22, v / 22, 114) > 0.36) o.col = [0.52, 0.48, 0.26];
  },
  things: [['pinnacle', 98, -44, 0, { size: 1.5, h: 'water', sink: 1.6 }], ['lava_arch', 18, 80, 8, { size: [4.1, 3.4, 2.6], h: 'water', sink: 1.2 }], ['lava_rock', 112, -54, 20, { h: 'water', size: 1.2 }], ['lava_rock', 122, -36, 80, { h: 'water', size: 0.9 }], ['lava_rock', 52, 82, 40, { h: 'water', size: 1.3 }], ['lava_rock', -122, -78, 0, { h: 'water', size: 1.3 }], ['lava_rock', -134, -90, 50, { h: 'water', size: 0.8 }], ['lava_rock', 30, -112, 0, { h: 'water', size: 1.1 }], ['lava_rock', 24, -122, 70, { h: 'water', size: 0.8 }]],
  build({ set }) { const r = rng(103); for (const [u, v] of along([...[[94, -44], [88, -30], [62, -14], [42, 0], [22, 14]]], 8).concat(along([[-232, 84], [-216, 34], [-184, 4], [-154, -10], [-128, -18]], 9), along([[-112, -96], [-96, -122], [-60, -142]], 9), along([[28, -58], [50, -56], [78, -52], [94, -44]], 9))) set('lava_rock', u + r.in(-5, 5), v + r.in(-5, 5), r() * 360, { size: r.in(0.5, 1.3), h: SEA - 0.5, sink: 0, room: 0 }); },
  trees: [['tree_candelabra', -17, -110, 2.3], ['tree_candelabra', -8, -104, 1.5], ['tree_opuntia', -66, -108, 1.4], ['tree_candelabra', -170, 8, 1.6], ['tree_candelabra', -160, 14, 1.9], ['tree_candelabra', -150, 4, 1.5], ['tree_opuntia', -30, 46, 1.4], ['tree_opuntia', -18, 52, 1.2]],
  plant: [[2600, (u, v, h, rise, w) => { const b = gBeach(u, v); if (b < 0) return near(u * 0.8, v, -24, -52) < 25 || near(u, v, -52, -84) < 14 ? (w < 0.7 ? ['tree_oak', 0.26] : w < 0.9 ? ['tree_shrub', 1.2] : null) : null; return h < 3 ? null : w < 0.05 ? ['tree_opuntia', 1.1] : w < 0.075 ? ['tree_candelabra', 1] : w < 0.13 ? ['tree_scrub', 0.7] : w < 0.17 ? ['tree_boulders', 1.2] : null; }]],
};

// ---- The Amazon's bends: brown water winding through forest without end, sandbars, dark oxbow lakes.
const B_MAIN = [[-137, -157, 33, 1.7], [-152, -122, 33, 1.7], [-138, -84, 33, 1.7], [-118, -54, 33, 1.6], [-100, -20, 33, 1.5], [-78, 22, 33, 1.4], [-42, 74, 33, 1.3], [0, 106, 34, 1.2], [38, 122, 34, 1.1], [56, 146, 34, 1.0], [42, 172, 34, 1.0], [6, 182, 34, 1.0], [-36, 188, 34, 1.0], [-70, 208, 34, 1.0], [-94, 238, 34, 1.0], [-107, 262, 34, 1.0]];
const B_SIDE = [[196, -176, 8, 2.4], [166, -158, 10, 2.4], [128, -146, 20, 2.2], [90, -128, 22, 2.1], [50, -108, 23, 2.0], [12, -99, 24, 1.9], [-14, -82, 24, 1.9], [-6, -55, 24, 1.8], [-10, -33, 24, 1.7], [-40, -25, 25, 1.6], [-72, -22, 25, 1.5], [-98, -20, 27, 1.5]], bSide = lineAt(curve(B_SIDE).map(q => [q[0], q[1], q[2] / 2])), bMain = lineAt(curve(B_MAIN).map(q => [q[0], q[1], q[2] / 2]));
const B_BARS = [[-68, -4, 17], [-52, 2, 12], [8, -42, 17], [20, -36, 11], [-30, -64, 12], [8, -84, 13], [-2, -78, 10], [28, -92, 10], [-128, -104, 14], [-104, 14, 11], [-28, 104, 12], [70, 160, 12], [60, -92, 9], [-24, -50, 9]], bBar = (u, v) => { let d = 99; for (const [a, b, r] of B_BARS) d = Math.min(d, near(u, v, a, b) - r); return d + 2.5 * noise(u / 9, v / 9, 121); };
const BENDS = {
  id: 'bends', pic: 'sa-nat-amazon', name: 'the bends of the Amazon', at: [-3.8, -66.9], bearing: 70, rim: [[0, 0, 218], [10, 110, 122]], fade: 55, wild: 0.2, dry: [[-175, -20, 142], [-160, 140, 125]], water: 'brown',
  fly: [{ name: 'up the brown river', kind: 'over', way: [[-130, -230, 18], [-146, -130, 16], [-118, -54, 16], [-78, 22, 16], [-42, 74, 16], [10, 112, 17], [90, 150, 24]], room: 12 }],
  top(u, v) { const h = 6.3 + 1.6 * noise(u / 46, v / 46, 122) + 0.6 * noise(u / 15, v / 15, 123), d = Math.min(bMain(u, v), bSide(u, v)), b = bBar(u, v), k = b < 3 && d < 30 ? smooth(3, -4, b) : 0; return mix(mix(3.4, h, smooth(4, 26, d)), 2.35, k); },
  rivers: [{ n: 'the Amazon River', p: B_MAIN }, { n: 'the Amazon River', p: B_SIDE }],
  lakes: [{ n: 'an oxbow lake', ring: [[88, -16], [112, -18], [134, -30], [146, -52], [138, -70], [122, -68], [126, -50], [112, -36], [90, -32]], level: 2.4 }, { n: 'an oxbow lake', ring: pond(-52, -114, 26, 13, 18, 3), level: 2.4 }, { n: 'an oxbow lake', ring: pond(36, -12, 24, 8, -8, 4), level: 2.4 }],
  look(u, v, o) {
    o.farm = 0; o.wood = 1; o.biome = 'rain'; o.rock = 0; const b = bBar(u, v), d = Math.min(bMain(u, v), bSide(u, v)); if (b < 1.5 && d < 20) { o.wood = 0; o.col = [0.88, 0.75, 0.52]; o.c = 1; o.wild = 0; } o.water = u > 80 && v < 0 || near(u, v, -52, -114) < 40 || near(u, v, 36, -12) < 26 && bSide(u, v) > 3 ? 'black' : 'brown'; o.w = bSide(u, v) > 4 && u > 20 ? 0.85 : 1;
  },
  things: [['maloca', 44, 158 - 40, 160, { size: 0.9 }], ['hut_thatch_a', 26, 98, 190, {}], ['hut_thatch_b', 58, 108, 170, {}], ['hut_thatch_a', 70, 122, 140, {}], ['canoe', -22, -92, 60, { h: 'water', sink: 0, size: 1.2 }]],
  trees: [['tree_kapok', -98, 44, 1.05], ['tree_kapok', 104, 16, 1.1], ['tree_kapok', 46, -128, 1.0], ['tree_kapok', -48, -84, 0.9], ['tree_kapok', 70, -52, 0.85], ['tree_kapok', -150, -40, 1], ['tree_kapok', 160, 60, 1], ['tree_kapok', -60, 130, 1], ['tree_kapok', 120, 110, 0.9],
    ...[[-88, 46], [-16, 14], [2, -66], [128, 40], [-150, 90]].map(([u, v]) => ['tree_ipe_yellow', u, v, 1.05]), ...[[-128, -20], [-74, -56], [-88, -98], [64, -66], [78, -90], [-20, 44], [140, -10]].map(([u, v]) => ['tree_quaresma', u, v, 1.05]),
    ...along([[-60, -40], [-34, -44], [-30, -86], [-10, -108], [40, -122], [90, -142]], 11).map(([u, v], i) => ['tree_palm', u + 5 * Math.sin(i * 2.4), v, 0.9 + 0.3 * ((i * 0.618) % 1)]), ...along([[-60, 52], [-20, 88], [30, 110], [60, 130]], 12).map(([u, v], i) => ['tree_palm', u, v - 8, 0.9 + 0.3 * ((i * 0.618) % 1)])],
  plant: [[2300, (u, v, h, rise, w) => { const d = Math.min(bMain(u, v), bSide(u, v)); return bBar(u, v) < 4 || d < 3 ? null : d < 9 ? (w < 0.3 ? ['tree_palm', 0.6] : ['tree_fern', 1.5]) : w < 0.60 ? ['tree_jungle', 0.72] : w < 0.74 ? ['tree_jungle_tall', 0.72] : w < 0.80 ? ['tree_palm', 0.75] : ['tree_fern', 1.5]; }]],
};

// ---- The flooded forest: a dark mirror of a lake, trees standing in it on their roots, giant lilies.
const I_LAKE = [[-92, -150], [-70, -170], [-36, -168], [-8, -157], [6, -143], [17, -130], [34, -118], [52, -108], [68, -98], [78, -84], [64, -78], [40, -86], [10, -88], [-30, -84], [-62, -88], [-92, -98], [-106, -124]], iLake = outline(I_LAKE);
const IGAPO = {
  id: 'igapo', pic: 'sa-nat-igapo', name: 'the flooded forest', at: [-3.7, -64.5], bearing: 70, rim: [[0, -90, 125]], fade: 45, wild: 0.9, water: 'black',
  fly: [{ name: 'between the giant trees', kind: 'between', way: [[-140, -170, 16], [-60, -122, 14], [0, -112, 14], [34, -108, 14], [80, -116, 16], [150, -150, 20]], room: 9 }],
  top: (u, v, h) => (h < 1.4 ? h : 2.5 + 0.8 * noise(u / 24, v / 24, 131) + 1.6 * smooth(0, 40, iLake(u, v)) + lump(u, v, 44, -140, 34, 26, 1.8)),
  lakes: [{ n: 'the flooded forest', ring: I_LAKE, level: 1.0 }], rivers: [{ n: 'the flooded forest', p: [[66, -90, 13, 1.0], [84, -66, 13, 1.0], [83, -38, 13, 1.0], [62, -12, 13, 1.0], [36, 12, 14, 1.0], [14, 38, 16, 1.0]] }],
  look(u, v, o) { o.farm = 0; o.wood = 1; o.rock = 0; o.biome = 'rain'; o.water = 'black'; o.w = v < -20 ? 1 : 0.4; o.wild = iLake(u, v) < 26 && u < 90 ? 0 : 0.25; },
  things: [['tree_igapo', -46, -92, 0, { size: 2.6 }], ['tree_igapo', -76, -98, 80, { size: 1.9 }], ['tree_igapo', 20, -92, 160, { size: 2.2 }], ['tree_igapo', 38, -90, 40, { size: 1.5 }], ['tree_igapo', 30, -124, 200, { size: 3.1 }], ['tree_igapo', 74, -92, 120, { size: 1.6 }], ['tree_igapo', -94, -112, 10, { size: 1.8 }], ['tree_igapo', -18, -86, 300, { size: 1.5 }]].map(([k, u, v, t, o]) => [k, u, v, t, { ...o, h: 1.0, sink: 0.3, room: 0 }])
    .concat([[-62, -146, 1], [-48, -150, 1.1], [-50, -160, 1.1], [-36, -156, 0.9], [-14, -147, 1.05], [-4, -151, 1.1], [-8, -140, 0.8], [-24, -148, 0.7], [22, -120, 0.9], [15, -122, 0.8], [36, -112, 0.8], [-70, -104, 0.9], [-60, -100, 0.8], [-80, -108, 0.8], [-14, -96, 0.8], [-4, -97, 0.9], [8, -96, 0.7], [44, -100, 0.8], [52, -100, 0.7], [-34, -100, 0.7], [82, -72, 0.7], [-72, -152, 0.9]].map(([u, v, s], i) => ['lily_giant', u, v, i * 67, { size: s, h: 1.0, sink: 0.05, room: 0 }])),
  trees: [['tree_palm', -10, -158 + 4, 1.75], ['tree_rock_big', 13, -148, 0.6], ...[[12, -156, 0.55], [22, -146, 0.6], [28, -138, 0.5], [40, -146, 0.8], [52, -136, 0.75], [34, -156, 0.5], [62, -126, 0.8], [48, -122, 0.6], [70, -112, 0.7]].map(([u, v, s]) => ['tree_jungle', u, v, s]), ...[[18, -154], [24, -152], [30, -148], [36, -138], [42, -132], [16, -146], [48, -146], [56, -120], [26, -134]].map(([u, v]) => ['tree_fern', u, v, 1.7])],
  plant: [[900, (u, v, h, rise, w) => { const d = iLake(u, v); return d < 2 || d > 70 || v < -165 ? null : v > -92 || u < -90 ? (w < 0.34 ? ['tree_jungle', 1.25] : w < 0.5 ? ['tree_jungle_tall', 1.3] : w < 0.62 ? ['tree_palm', 1.15] : w < 0.68 ? ['tree_kapok', 0.7] : w < 0.9 ? ['tree_fern', 1.6] : null) : w < 0.25 ? ['tree_jungle', 0.8] : w < 0.7 ? ['tree_fern', 1.7] : null; }]],
};

// ---- The Pantanal: grass, a hundred ponds, one winding river and the old railway on its low bridges.
const P_RIVER = [[-38, 160, 11, 4.4], [-22, 128, 12, 4.4], [-22, 88, 12, 4.4], [-28, 48, 12, 4.4], [-24, 20, 13, 4.4], [-6, 0, 13, 4.4], [6, -26, 13, 4.4], [8, -50, 13, 4.4], [9, -74, 14, 4.4], [24, -92, 15, 4.4], [44, -92, 15, 4.4], [64, -82, 15, 4.4], [88, -83, 15, 4.4], [106, -100, 15, 4.4], [112, -132, 15, 4.4], [106, -168, 14, 4.4]], pRiver = lineAt(curve(P_RIVER).map(q => [q[0], q[1], q[2] / 2]));
const P_RAIL = curve([[-44, -196], [-46, -120], [-51, -50], [-51, 0], [-47, 60], [-38, 150], [-12, 216], [24, 262]], 4).map(q => [q[0], q[1]]), pRail = lineAt(P_RAIL.map(q => [q[0], q[1], 3]));
const PONDS = [[76, -42, 40, 17, -6], [-24, -62, 17, 11, 20], [-92, -38, 24, 13, 0], [-134, -78, 34, 20, 10], [124, -66, 24, 12, 0], [104, -28, 28, 9, -8], [134, 12, 26, 10, 0], [70, 28, 30, 10, 10], [-78, 20, 20, 10, 0], [-96, -84, 26, 11, 30], [-74, -112, 16, 12, 0], [-20, -112, 14, 10, 0], [150, -104, 20, 13, 0],
  ...(() => { const r = rng(733), o = []; for (let v = 60; v < 290; v += 38) for (let u = -270 + r.in(0, 50); u < 280; u += r.in(52, 78)) { const y = v + r.in(-10, 10); if (Math.abs(pRiver(u, y)) > 22) o.push([u, y, r.in(16, 30), r.in(8, 13), r.in(-12, 12)]); } for (const [u, v] of [[-190, 20], [-160, -24], [-210, -40], [-150, 26], [190, -30], [200, 30], [170, -66], [-196, -100], [-120, 14]]) o.push([u, v, r.in(18, 28), r.in(9, 13), r.in(-14, 14)]); return o; })()];
const PANTANAL = {
  id: 'pantanal', pic: 'sa-nat-pantanal', name: 'the Pantanal', at: [-18.2, -57.2], bearing: 40, rim: [[0, 0, 245], [0, 150, 190]], fade: 65, wild: 0, dry: [[15, -5, 195]],
  fly: [{ name: 'along the old railway', kind: 'over', way: [[-44, -250, 14], [-46, -120, 13], [-51, 0, 13], [-47, 60, 13], [-36, 150, 13], [-12, 230, 14], [30, 310, 16]], room: 12 }],
  top: (u, v) => { const d = pRiver(u, v); return 5.5 + 0.45 * noise(u / 24, v / 24, 141) + (d < 12 && noise(u / 30, v / 30, 142) > 0.12 ? -0.6 : 0); },
  rivers: [{ n: 'the Paraguay River', p: P_RIVER }], lakes: PONDS.map(([a, b, ra, rb, t], i) => ({ n: 'the Pantanal', ring: pond(a, b, ra, rb, t, i, 0.30), level: 4.4 })), water: 'deep',
  look(u, v, o) { o.farm = 0; o.wood = 0; o.rock = 0; o.biome = 'meadow'; o.col = noise(u / 34, v / 34, 143) > 0.15 ? [0.52, 0.66, 0.24] : [0.44, 0.60, 0.22]; o.c = 0.9; const d = pRiver(u, v); if (d > 0 && d < 5 && noise(u / 30, v / 30, 142) > 0.12) { o.col = [0.88, 0.76, 0.52]; o.c = 1; } if (noise(u / 40, v / 40, 144) > 0.32) { o.style = 'flooded'; o.s = 0.9; } o.water = 'deep'; o.w = d < 8 ? 0.45 : 0.30; },
  build({ set }) {
    for (const [u, v, t] of along(P_RAIL, 23.6)) set('rail_bridge', u, v, t, { h: 4.4, sink: 0, room: 1 });
    [[14, -58], [20, -66], [16, -78], [4, -92], [10, -98], [30, -100], [52, -100], [96, -92], [100, -108], [94, -112], [60, -40], [84, -48], [92, -38], [70, -34], [-90, -36], [-130, -70], [-140, -84], [-28, -60]].forEach(([u, v], i) => set('lily_giant', u, v, i * 71, { size: 0.55 + 0.25 * ((i * 0.618) % 1), h: 'water', sink: 0.05, room: 0 }));
  },
  trees: [...[[-24, -84, 1.35], [-104, -92, 1.4], [-30, -34, 1.1], [-22, -12, 1.1], [-84, -58, 0.9], [18, 12, 1], [20, -4, 1], [40, 8, 1], [58, 8, 1.2], [118, -20, 1.1], [-190, 40, 1.4], [-220, 10, 1.2], [-150, 60, 1], [-60, 24, 0.9], [2, 46, 0.9], [22, 74, 0.9], [90, 90, 1], [140, 130, 1.1], [-100, 120, 1], [30, 170, 1], [-170, 170, 1.1]].map(([u, v, s]) => ['tree_ipe_pink', u, v, 1.05 * s]),
    ...[[52, -66], [58, -62], [62, -70], [-14, -104], [-2, -108], [-80, -96], [-72, -78], [-126, -52], [150, -40], [156, -46], [-8, 26], [120, 40], [-104, -70]].map(([u, v], i) => ['tree_buriti', u, v, 0.8 + 0.35 * ((i * 0.618) % 1)])],
  plant: [[3400, (u, v, h, rise, w) => { if (pRail(u, v) < 6 || pRiver(u, v) < 4) return null; const g = noise(u / 26, v / 26, 145); return g > 0.24 ? (w < 0.42 ? ['tree_oak', 0.95] : w < 0.50 ? ['tree_buriti', 0.9] : w < 0.53 ? ['tree_ipe_pink', 1.1] : w < 0.75 ? ['tree_shrub', 1] : null) : w < 0.035 ? ['tree_oak', 0.8] : w < 0.05 ? ['tree_buriti', 0.8] : w < 0.10 ? ['tree_shrub', 1] : null; }]],
};

// ---- The Cerrado: golden grass and red earth between red table mountains, yellow ipês, buriti palms along a stream.
const C_STREAM = [[-27, -169, 14, 12.4], [-56, -150, 13, 12.4], [-86, -126, 12, 12.4], [-84, -100, 12, 12.4], [-62, -72, 11, 12.4], [-51, -46, 11, 12.4], [-45, -20, 11, 12.4], [-29, 24, 11, 12.4], [0, 62, 11, 12.4], [24, 100, 11, 12.4], [16, 146, 11, 12.4], [-26, 182, 12, 12.4], [-84, 200, 12, 12.4], [-130, 208, 13, 12.4], [-174, 208, 15, 12.4]], cStream = lineAt(curve(C_STREAM).map(q => [q[0], q[1], q[2] / 2]));
const C_ROAD = [[68, -226], [60, -170], [52, -120], [45, -75], [40, -25], [38, 25], [40, 75], [47, 150], [66, 210], [98, 262], [128, 330]], C_DIRT = [[45, -73], [0, -78], [-34, -98], [-42, -128], [-20, -164], [20, -190], [60, -196]], C_DIRT2 = [[45, -73], [90, -70], [134, -56], [160, -20], [152, 40], [112, 92], [47, 148]], cRoad = lineAt(C_ROAD.map(q => [q[0], q[1], 4])), cDirt = lineAt(C_DIRT.map(q => [q[0], q[1], 2])), cDirt2 = lineAt(C_DIRT2.map(q => [q[0], q[1], 2]));
const C_MESAS = [[[[-330, 118], [-262, 112], [-236, 124], [-206, 108], [-160, 112], [-136, 124], [-134, 152], [-160, 172], [-230, 176], [-330, 180]], 64], [[[-330, 226], [-262, 218], [-216, 224], [-206, 244], [-226, 276], [-330, 282]], 58], [[[-52, 292], [-10, 284], [14, 296], [8, 330], [-50, 330]], 38], [[[136, 262], [186, 250], [240, 258], [282, 250], [290, 290], [140, 300]], 40], [[[192, 142], [226, 132], [262, 140], [300, 130], [330, 136], [330, 214], [230, 208], [196, 184]], 55]].map(([P, H]) => [outline(P), H]);
const cMesa = (u, v) => { let h = 0; const w = 5 * noise(u / 17, v / 17, 151) + 2.2 * noise(u / 6, v / 6, 152); for (const [f, H] of C_MESAS) { const d = f(u, v); if (d < 60) h = Math.max(h, table(d + w, H + 2 * noise(u / 30, v / 30, 153), 7, 0.42, 48)); } return h; };
const CERRADO = {
  id: 'cerrado', pic: 'sa-nat-cerrado', name: 'the Cerrado', at: [-12.334, -42.761], bearing: 30, rim: [[0, -10, 225], [-200, 160, 130], [-230, 230, 90], [20, 230, 130], [225, 200, 130]], fade: 50, wild: 0, dry: [[-60, 30, 212]],
  fly: [{ name: 'down the red road', kind: 'over', way: [[64, -250, 22], [57, -175, 16], [50, -110, 14], [39, 0, 13], [44, 110, 13], [66, 210, 14], [105, 290, 18]], room: 12 }, { name: 'past the waterfall of the red mesa', kind: 'round', way: [[-30, -60, 16], [-100, 20, 18], [-180, 62, 20], [-270, 64, 24], [-360, 40, 30]], room: 12 }],
  top: (u, v) => { const m = cMesa(u, v), d = cStream(u, v); return mix(13.3, 15.4 + 1.1 * noise(u / 50, v / 50, 154) + 0.4 * noise(u / 14, v / 14, 155), smooth(0, 16, d)) + m; },
  rivers: [{ n: 'the São Francisco River', p: C_STREAM }], lakes: [{ n: 'a pool under the falls', ring: pond(-150, 92, 13, 9, 0, 2), level: 15.4 }],
  falls: [{ p: [[-152, 128], [-151, 119], [-151, 111], [-150, 104], [-150, 97]], w: 3.4, mist: 0.7 }, { p: [[240, 146], [239, 137], [238, 129], [237, 121], [236, 114]], w: 3, mist: 0.7 }],
  paths: [{ p: C_ROAD, w: 7, kind: 'road' }, { p: C_DIRT, w: 4, kind: 'dirt' }, { p: C_DIRT2, w: 4, kind: 'dirt' }],
  look(u, v, o) {
    const m = cMesa(u, v), d = cStream(u, v), red = noise(u / 26, v / 26, 156); o.farm = 0; o.wood = 0; o.rock = 0; o.biome = 'steppe'; o.style = 'gold'; o.s = 1; o.col = [0.86, 0.64, 0.30]; o.c = 1; o.w = 0.3; o.water = 'teal';
    if (m > 3) { o.style = 'redwall'; o.s = 1; o.wood = 0.9; o.col = [0.34, 0.46, 0.20]; o.biome = 'meadow'; } else if (d < 10 + 5 * noise(u / 14, v / 14, 157)) { o.s = 0; o.col = [0.40, 0.54, 0.22]; o.biome = 'meadow'; } else { const k = Math.max(smooth(0.20, 0.80, red), smooth(6, 0, Math.min(cRoad(u, v), cDirt(u, v), cDirt2(u, v))) * 0.7); if (k > 0.25) { o.style = 'redearth'; o.s = k; } }
  },
  things: [[-66, -92, 1.2], [-20, -62, 1.3], [96, -52, 1.2], [-118, 0, 1], [130, -20, 1], [-6, 30, 1], [90, 60, 1]].map(([u, v, s], i) => ['termite_mound', u, v, i * 50, { size: s, tint: '#b5522f' }]),
  trees: [...[[-54, -62, 1.5], [-32, 6, 1.35], [6, -14, 1.35], [36, -72, 1.4], [32, -46, 1.1], [62, -22, 1.2], [84, -34, 1.45], [104, -32, 1.1], [66, 4, 1], [76, 60, 1.1], [100, 60, 1.2], [-74, 62, 1.4], [-96, 32, 1.2], [-20, 110, 1.3], [0, 84, 1.2], [-150, 26, 1.3], [160, -36, 1.2], [150, 70, 1.2], [70, 110, 1.2], [-60, 150, 1.4], [-190, 40, 1.6], [120, 130, 1.2], [20, 200, 1.2], [180, 30, 1.2]].map(([u, v, s]) => ['tree_ipe_yellow', u, v, 0.85 * s]),
    ...[[-104, -78], [-98, -66], [-92, -84], [-76, -56], [-110, -92], [-68, -44], [-60, -30], [-64, -16], [-54, 2], [-50, 14], [-42, 30], [-30, 44], [-20, 56], [-8, 74], [8, 92], [36, 106], [-88, -72], [-116, -108], [-104, -122], [-66, -56], [-72, -118], [34, 126], [4, 150], [-30, 170]].map(([u, v], i) => ['tree_buriti', u, v, 1.0 + 0.45 * ((i * 0.618) % 1)]),
    ...[[2, -96, 1], [-22, -38, 0.85], [-8, -36, 0.7], [138, -66, 1.05], [120, -40, 0.8], [70, -84, 0.6]].map(([u, v, s]) => ['tree_olive', u, v, 1.3 * s])],
  plant: [[2600, (u, v, h, rise, w) => { if (Math.min(cRoad(u, v), cDirt(u, v), cDirt2(u, v)) < 4) return null; const m = cMesa(u, v); return m > 34 ? (w < 0.35 ? ['tree_oak', 0.55] : w < 0.7 ? ['tree_shrub', 1.4] : null) : m > 2 ? (rise < 0.9 ? (w < 0.6 ? ['tree_oak', 0.75] : ['tree_shrub', 1.4]) : null) : cStream(u, v) < 12 ? (w < 0.5 ? ['tree_shrub', 1.5] : w < 0.6 ? ['tree_palm', 0.6] : null) : w < 0.05 ? ['tree_olive', 0.8] : w < 0.14 ? ['tree_shrub', 1.1] : w < 0.165 ? ['tree_ipe_yellow', 0.9] : w < 0.40 ? ['tree_tussock', 0.8] : null; }]],
};

// ---- The Atlantic forest coast: granite domes over the jungle, a white town by the bay, islands and beaches.
const A_LAND = [[-50, -64], [-36, -58], [-18, -46], [0, -37], [28, -30], [55, -26], [85, -22], [108, -19], [150, -15], [205, -12], [280, -24], [340, 0], [340, 340], [-150, 340], [-196, 282], [-186, 230], [-164, 190], [-182, 140], [-172, 92], [-166, 52], [-148, 18], [-118, 7], [-92, 9], [-72, 2], [-57, -14], [-57, -32], [-70, -48]], aLand = outline(A_LAND), aIsle = outline([[-42, -84], [-34, -74], [-46, -56], [-70, -48], [-94, -52], [-108, -70], [-100, -88], [-76, -98], [-56, -94]]), aIsle2 = outline([[-204, -42], [-176, -50], [-150, -36], [-144, -18], [-166, -4], [-196, -10]]);
const aHead = outline([[16, -122], [36, -113], [58, -105], [72, -97], [84, -82], [108, -74], [150, -70], [200, -80], [240, -130], [200, -200], [90, -216], [30, -166]]);
const A_DOMES = [[-62, 196, 84, 72, 104, 161], [-24, 168, 66, 46, 58, 171], [4, 148, 54, 34, 42, 162], [56, 216, 92, 54, 64, 163], [150, 206, 82, 58, 62, 172], [214, 196, 98, 68, 92, 164], [118, 250, 80, 50, 72, 165], [270, 150, 66, 50, 56, 166], [-150, 236, 56, 62, 64, 167], [-112, 140, 66, 48, 38, 168], [-20, 258, 90, 40, 62, 169], [-122, 50, 46, 38, 16, 170], [40, 118, 60, 26, 14, 173], [150, 122, 80, 28, 18, 174]], aFace = (u, v) => near(u, v, -46, 158) < 36 || near(u, v, 8, 122) < 26 || near(u, v, 240, 150) < 24 || near(u, v, -156, 200) < 24;
const aHill = (u, v) => { let h = 0; for (const q of A_DOMES) h = Math.max(h, dome(u, v, ...q)); return h; };
const A_ROADS = [[[-52, -24], [-34, -16], [-10, -20], [16, -12], [42, -2], [62, 12]], [[-8, 86], [6, 52], [14, 20], [22, -10]], [[60, 13], [120, 14], [208, 10]], [[58, 36], [120, 38], [206, 34]], [[60, 59], [126, 61], [200, 58]], [[92, -8], [94, 40], [92, 84]], [[146, -8], [147, 40], [150, 84]]], aRoads = A_ROADS.map(P => lineAt(P.map(q => [q[0], q[1], 3]))), A_QUAY = [[74, -12], [110, -10], [150, -6], [214, -3], [252, 0], [272, 4]], aQuay = lineAt(A_QUAY.map(q => [q[0], q[1], 4]));
const ATLANTIC = {
  id: 'atlantic', pic: 'sa-nat-atlantic', name: 'the Atlantic forest coast', at: [-25.098, -48.229], bearing: 330, rim: [[0, 0, 235], [60, 190, 170], [-70, 200, 140], [180, 90, 130]], fade: 60, wild: 0.5, water: 'turquoise',
  fly: [{ name: 'along the quay', kind: 'over', way: [[-30, -230, 16], [-8, -140, 14], [20, -74, 14], [74, -44, 14], [140, -46, 14], [210, -58, 15], [280, -90, 18]], room: 12 }],
  top(u, v) {
    const w = 2.2 * noise(u / 13, v / 13, 171) + 1.2 * noise(u / 6, v / 6, 172), m = -aLand(u, v), i1 = -aIsle(u, v), i2 = -aIsle2(u, v), hd = -aHead(u, v), rocky = u < -75 && v < 60 && v > -20 ? 1 : 0, d = Math.max(m + (rocky ? w : 0.5 * w), i1 + (u < -52 ? w : 0), i2 + w, hd + 0.6 * w);
    if (d < 0) return bay(-d, 3.2, 0.055); const beach = SEA + 0.12 * Math.min(d, 22) + 1.3 * Math.max(0, d - 22); if (d === i1 + (u < -52 ? w : 0)) return Math.min(u > -56 ? beach + 0.4 : SEA + 0.8 * d, 3 + 13 * smooth(0, 34, i1 - 4) + noise(u / 9, v / 9, 173)); if (d === i2 + w) return Math.min(SEA + 0.9 * d, 9 + 5 * noise(u / 14, v / 14, 174));
    if (hd > m) return Math.min(near(u, v, 76, -90) < 17 ? beach : SEA + 0.55 * d, 9 + 5 * noise(u / 22, v / 22, 175)); const flat = 2.6 + 0.045 * Math.max(0, v + 10) + (u < 50 ? 2.2 * noise(u / 26, v / 26, 176) * smooth(-20, 20, v) : 0) + 14 * smooth(90, 190, v);
    return Math.min(rocky ? SEA + 0.8 * d : beach, flat + aHill(u, v));
  },
  falls: [{ p: [[62, 184], [60, 176], [58, 168], [57, 160], [56, 152]], w: 3.2 }, { p: [[-96, 118], [-93, 111], [-90, 104], [-88, 97]], w: 2.6, mist: 0.6 }],
  paths: [...A_ROADS.slice(0, 2).map(p => ({ p, w: 4, kind: 'dirt' })), ...A_ROADS.slice(2).map(p => ({ p, w: 5, kind: 'dirt' })), { p: A_QUAY, w: 7, kind: 'road' }],
  look(u, v, o) {
    const m = -aLand(u, v), i1 = -aIsle(u, v), hd = -aHead(u, v), d = Math.max(m, i1, hd), hill = aHill(u, v); let r = 99; for (const f of aRoads) r = Math.min(r, f(u, v)); o.farm = 0; o.rock = 0; o.biome = 'rain'; o.water = 'turquoise'; o.w = 0.85; o.wild = 0;
    const sandy = m > 0 && m < 15 && u > -76 && v < 20 || i1 > 0 && i1 < 14 && u > -58 || near(u, v, 76, -90) < 16; if (sandy) { o.wood = 0; o.col = [0.96, 0.88, 0.70]; o.c = 1; o.biome = 'beach'; return; }
    if (hill > 5) { o.wood = 1; o.style = aFace(u, v) ? 'granite' : 'moss'; o.s = v > 60 ? 1 : 0; o.col = [0.24, 0.42, 0.17]; o.c = 0.7; } else if (u > 52 && u < 215 && v > -12 && v < 84) { o.wood = 0; o.c = 1; o.col = r < 1 ? [0.80, 0.70, 0.54] : [0.70, 0.68, 0.46]; o.biome = 'meadow'; } else if (u > -40 && v < 70 && m > 0) { const g = noise(u / 22, v / 22, 177); o.wood = g > 0.2 ? 1 : 0; o.col = [0.52, 0.66, 0.28]; o.c = 0.9; } else o.wood = 1;
  },
  build({ set }) {
    const r = rng(511), K = ['ssa_house_a', 'ssa_house_b', 'ssa_house_c', 'ssa_house_d', 'ssa_house_e'], T = ['#f6efe0', '#f3e6c4', '#ffffff', '#f2c46a', '#e88f6a', '#8fc4d8', '#f6efe0', '#e9b8a0', '#cfe0b8', '#ffffff'];
    const row = (u0, u1, v, turn, skip = []) => { for (let u = u0; u < u1; u += r.in(8.2, 9.6)) { if (skip.some(([a, b]) => u > a && u < b)) continue; set(K[Math.floor(r() * 5)], u, v + r.in(-0.6, 0.6), turn + r.in(-3, 3), { size: r.in(0.72, 0.86), tint: T[Math.floor(r() * 10)] }); } };
    row(72, 206, 4, 0, [[88, 98], [112, 141], [142, 152]]); row(56, 206, 24, 180, [[88, 98], [114, 138], [142, 152]]); row(56, 204, 28 + 18, 0, [[88, 98], [142, 152]]); row(62, 200, 51 + 18, 0, [[87, 98], [143, 154]]); row(100, 190, 82, 10); set('ssa_church', 126, 10, 0, { size: 1.0 }); set('faz_chapel', 112, 50 - 20, 0, { size: 0.95 });
    [[20, 6, 20, '#f6efe0'], [32, 16, -20, '#d08a78'], [44, 4, 10, '#7fb8b0'], [52, -6, 0, '#8fb4dc'], [64, -4, 6, '#e07a5a'], [8, 62, 0, '#ffffff'], [-2, 68, 30, '#f6efe0'], [40, 62, 0, '#f3e6c4'], [48, 78, 20, '#ffffff']].forEach(([u, v, t, c], i) => set(K[i % 5], u, v, t, { size: 0.7, tint: c }));
    set('pier', 122, -24, 0, { size: 0.55, h: 'water', sink: 0 }); set('pier', 168, -20, 0, { size: 0.6, h: 'water', sink: 0 }); for (const [u, v, t] of [[108, -30, 30], [134, -32, 100], [156, -30, 60], [182, -28, 10], [52, -40, 80]]) set('canoe', u, v, t, { size: 1.3, h: 'water', sink: 0 });
    [[-98, -92, 1.3], [-88, -98, 1.5], [-76, -102, 1.7], [-66, -100, 1.3], [-106, -80, 1.2], [-110, -66, 1.1], [-42, -88, 1.5], [-34, -82, 1.4], [-28, -80, 0.9], [-112, -94, 0.8], [-104, -104, 0.8], [-124, -100, 0.6], [22, -126, 1.5], [70, -72, 0.8], [78, -74, 0.6], [-128, -2, 1.5], [-116, -2, 1.4], [-104, 0, 1.2], [-140, 8, 1.4], [-150, -36, 1.2], [-158, -46, 1], [-126, -40, 0.7], [-160, 20, 1.3], [-170, 44, 1.2]].forEach(([u, v, k], i) => set(i % 3 ? 'tree_rock_big' : 'tree_rock_heap', u, v, i * 77, { size: k, h: SEA - 0.7, sink: 0, room: 0 }));
  },
  trees: [...[[12, 34], [26, 30], [58, 32], [170, 70], [196, 64], [100, 92], [130, 96], [-40, 60], [74, 100], [160, 100], [-20, 100], [172, 18], [206, 20]].map(([u, v], i) => ['tree_quaresma', u, v, 1.5 + 0.4 * ((i * 0.618) % 1)]), ...[[150, 16], [-22, 92], [44, 92], [110, 100], [184, 82], [-60, 90], [210, 60]].map(([u, v], i) => ['tree_ipe_yellow', u, v, 1.3 + 0.3 * ((i * 0.618) % 1)]),
    ...[[12, -20], [22, -22], [84, -16], [114, -12], [-46, -32], [-42, -40], [-50, -22], [-34, -34], [-44, -72], [-60, -56], [-84, -60], [-92, -74], [34, -122], [64, -116], [92, -86], [104, -90], [112, -108], [128, -118], [92, -120], [50, -132], [48, 10], [56, 40], [-88, 18], [-160, -30], [36, -14]].map(([u, v], i) => ['tree_palm', u, v, 1.15 + 0.45 * ((i * 0.618) % 1)])],
  plant: [[3500, (u, v, h, rise, w) => { if (h < 1.6) return null; for (const f of aRoads) if (f(u, v) < 5) return null; const town = u > 50 && u < 215 && v > -14 && v < 90; if (town) return w < 0.10 ? ['tree_oak', 0.5] : w < 0.13 ? ['tree_palm', 0.9] : null; const open = u > -40 && u < 60 && v > -34 && v < 74 && aHill(u, v) < 2; if (open) return noise(u / 22, v / 22, 177) > 0.2 && w < 0.5 ? ['tree_oak', 0.75] : w < 0.03 ? ['tree_palm', 1] : null; return rise > (aFace(u, v) ? 0.7 : 2.0) ? null : w < 0.62 ? ['tree_jungle', 0.8] : w < 0.74 ? ['tree_jungle_tall', 0.75] : w < 0.82 ? ['tree_palm', 0.9] : ['tree_fern', 1.5]; }]],
};

// ---- The páramo: golden-green moor with hundreds of frailejones, black tarns, snow mountains behind.
const PB = 43.5, P_T1 = [[-46, -88], [-32, -93], [-14, -84], [0, -68], [12, -52], [4, -44], [-20, -45], [-36, -54], [-28, -64], [-38, -76]], P_T2 = pond(-104, 26, 26, 8, 6, 2), P_T3 = pond(16, 46, 30, 9, 0, 3), pTarn = outline(P_T1);
const pSnow = range(181, PB, [[[-270, 150, 92], [-214, 196, 116], [-150, 218, 160], [-92, 226, 146], [-56, 250, 108]], [[24, 250, 104], [70, 244, 126], [116, 256, 104]], [[-178, 176, 92], [-150, 186, 104], [-110, 190, 92]]], [], { face: 0.78, saddle: [0.66, 0.86] });
const pWall = range(182, PB, [[[330, 20, 150], [268, 92, 214], [226, 158, 150], [196, 196, 96]], [[268, 92, 190], [212, 60, 118]]], [[176, 238, 128, { g: 1.7 }]], { face: 1.25 });
const PARAMO = {
  id: 'paramo', pic: 'sa-nat-paramo', name: 'the páramo', at: [7.4, -72.9], bearing: 220, rim: [[0, 0, 225], [-170, 170, 165], [70, 200, 130], [250, 90, 195]], fade: 60, wild: 0, dry: true,
  fly: [{ name: 'over the tarn and through the pass', kind: 'through', way: [[-20, -230, 44], [-14, -165, 18], [-8, -80, 14], [0, 20, 14], [-6, 105, 18], [-16, 148, 17], [-28, 190, 18], [-34, 232, 17], [-38, 300, 26]], room: 10 }],
  top(u, v) {
    let h = PB + 1 + 2.4 * noise(u / 40, v / 40, 183) + 0.9 * noise(u / 14, v / 14, 184); h += 13 * Math.exp(-(((u + 46) / 30) ** 2 + ((v - 52) / 26) ** 2)) + lump(u, v, -150, 100, 80, 50, 16) + lump(u, v, -20, 150, 90, 44, 17) + lump(u, v, 90, 160, 80, 40, 14) + lump(u, v, -170, -20, 70, 50, 10);
    const s = Math.max(0, u - 34 + 0.10 * v); h += 0.40 * s * smooth(0, 60, s) * smooth(-230, -90, v + 0.4 * u) + 5 * noise(u / 24, v / 24, 185) * smooth(20, 90, s); { const c = -near(u * 0.75, v, 90, 96) + 26 + 4 * noise(u / 9, v / 9, 186); if (c > -4) h += 13 * smooth(-3, 5, c) * smooth(150, 96, u); }
    h = mix(PB - 0.6, h, smooth(-2, 26, pTarn(u, v))); h = Math.max(h, pSnow(u, v) - 1, pWall(u, v) - 1);
    const out = Math.max(0.757 * u + 0.653 * v - 268, Math.max(0, u - 250) + 0.25 * Math.max(0, 20 - v) * smooth(250, 300, u) - 80); return out > 0 ? Math.min(h, Math.max(9 + 4 * noise(u / 30, v / 30, 189), 236 - 2.4 * out + 16 * noise(u / 26, v / 26, 190))) : h;   // behind the wall the land falls to the sea (one sees it from Cartagena)
  },
  lakes: [{ n: 'a tarn', ring: P_T1, level: 41.9 }, { n: 'a tarn', ring: P_T2, level: 42.4 }, { n: 'a tarn', ring: P_T3, level: 42.4 }], water: 'black',
  look(u, v, o) {
    o.farm = 0; o.wood = 0; o.biome = 'steppe'; const a = pSnow(u, v), b = pWall(u, v), g = noise(u / 28, v / 28, 187); o.col = g > 0.12 ? [0.68, 0.60, 0.26] : [0.54, 0.55, 0.23]; o.c = 1; o.water = 'black'; o.w = 0.8; o.rock = 0; o.style = 'greywall'; o.s = near(u * 0.75, v, 90, 96) < 34 || near(u, v, -46, 40) < 34 ? 0.9 : 0;
    if (a > PB + 7 || b > PB + 22 && u + v > 190) { o.rock = 1; o.tone = 0.85; o.floor = PB; o.snow = a > PB + 7 ? 92 : 138; o.style = 'greywall'; o.s = 0.6; }
  },
  trees: [...[[34, -92, 3.6], [-54, -108, 2.3], [58, -76, 2.8], [-70, -96, 2.2], [-42, -108, 1.4], [-34, -102, 1.5], [-16, -84, 1.5], [6, -74, 1.4], [12, -78, 1.2], [24, -66, 1.5], [34, -46, 1.7], [22, -36, 1.2], [78, -54, 2.6], [104, -64, 2.4], [122, -58, 2.4], [128, -34, 2.2], [-94, -110, 1.6], [-74, -112, 1.4], [-108, -92, 1.4], [-88, -84, 1.2], [-66, -92, 1.3], [-120, -78, 1.2], [100, -96, 1.9], [36, -14, 1.3], [54, -14, 1.3], [90, 6, 1.4], [108, 14, 1.4]].map(([u, v, s]) => ['tree_frailejon', u, v, s]), ['tree_rock_flat', 14, -88, 2.2], ['tree_rock_flat', 2, -92, 1.6], ['tree_rock_flat', 120, -88, 2.4], ['tree_rock_flat', -108, -46, 2.2], ['tree_rock_flat', -92, -52, 1.6], ['tree_rock_big', 74, -112, 1], ['tree_rock_big', 92, -104, 0.8], ['tree_rock_crag', 60, 6, 1.6], ['tree_rock_crag', -40, 34, 2], ['tree_rock_crag', -28, 30, 1.6], ['tree_rock_flat', 150, -10, 2]],
  plant: [[5400, (u, v, h, rise, w) => { if (rise > 1.1 || h > 112 || pTarn(u, v) < 2) return null; const g = noise(u / 22, v / 22, 188); return g > -0.25 && w < 0.42 ? ['tree_frailejon', 1.55] : w < 0.46 ? ['tree_cushion', 1.2] : w < 0.72 ? ['tree_tussock', 0.75] : w < 0.75 ? ['tree_shrub', 1.1] : w < 0.77 ? ['tree_rock_flat', 1.1] : null; }]],
};

// ---- The Patagonian steppe: golden grass, black-walled tables, a salt lake with a white rim, trees bent by the wind, granite towers far off.
const S_LAKE = [[-112, -14], [-94, -26], [-66, -26], [-38, -20], [-20, -10], [-6, 0], [-20, 9], [-48, 14], [-78, 13], [-94, 6], [-104, 2]], sLake = outline(S_LAKE), S_TRACK = [[-60, -150], [-50, -132], [-26, -106], [4, -94], [32, -76], [58, -46], [72, -22], [58, 2], [46, 24], [62, 56], [58, 96], [84, 140]], sTrack = lineAt(S_TRACK.map(q => [q[0], q[1], 2]));
const S_MESAS = [[[[-330, 22], [-216, 20], [-162, 28], [-134, 44], [-138, 74], [-196, 104], [-330, 108]], 36], [[[-330, -92], [-210, -88], [-146, -78], [-112, -58], [-104, -34], [-124, -18], [-190, -26], [-330, -24]], 12], [[[-96, 156], [-58, 142], [-18, 148], [-6, 162], [-32, 184], [-84, 188]], 25], [[[-190, 160], [-140, 154], [-126, 168], [-160, 184], [-200, 180]], 17]].map(([P, H]) => [outline(P), H]);
const sMesa = (u, v) => { let h = 0; const w = 4 * noise(u / 14, v / 14, 191) + 2 * noise(u / 5, v / 5, 192); for (const [f, H] of S_MESAS) { const d = f(u, v); if (d < 60) h = Math.max(h, table(d + w, H + 2 * noise(u / 36, v / 36, 193), 6, 0.40, H * 0.8)); } return h; };
const sTops = range(194, 20, [[[-290, 170, 66], [-236, 210, 84], [-186, 236, 98], [-120, 240, 100], [-60, 246, 104], [-24, 250, 96]], [[16, 238, 82], [60, 236, 100], [104, 246, 112], [160, 246, 106], [206, 230, 98], [250, 210, 88], [300, 180, 66]], [[30, 214, 62], [92, 214, 70], [150, 216, 66]]], [], { face: 1.05 });
const sTowers = range(195, 20, [[[70, 252, 40], [120, 256, 44]]], [[108, 254, 148, { g: 3.6, n: 5, full: 1, crystals: 0 }], [86, 250, 134, { g: 4, n: 5, full: 1, crystals: 0 }], [98, 256, 128, { g: 3.6, n: 4, full: 1, crystals: 0 }], [124, 254, 126, { g: 3.4, n: 5, full: 1, crystals: 0 }], [138, 252, 118, { g: 3.4, n: 4, full: 1, crystals: 0 }], [-12, 252, 134, { g: 4.4, n: 5, full: 1, crystals: 0 }], [0, 254, 122, { g: 4, n: 4, full: 1, crystals: 0 }], [-24, 252, 114, { g: 3.6, n: 4, full: 1, crystals: 0 }], [62, 246, 114, { g: 3, n: 5, full: 1, crystals: 0 }]], {}, 1.5);
const STEPPE = {
  id: 'steppe', pic: 'sa-nat-steppe', name: 'the Patagonian steppe', at: [-42.423, -66.695], bearing: 242, rim: [[0, 0, 212], [-150, 150, 120], [0, 215, 115], [180, 180, 130], [0, -110, 160]], fade: 60, wild: 0, kind: 0.55, dry: true,
  fly: [{ name: 'round behind the great mesa', kind: 'between', way: [[30, -210, 14], [-10, -110, 14], [-56, -20, 14], [-92, 60, 14], [-140, 118, 14], [-210, 132, 18], [-300, 140, 30]], room: 9 }],
  top(u, v) { const base = 6.7 + 11 * smooth(30, 200, v) + (1.5 * noise(u / 44, v / 44, 196) + 0.7 * noise(u / 15, v / 15, 197)) * smooth(0, 24, sLake(u, v)) + lump(u, v, 214, 116, 96, 56, 30) + lump(u, v, 60, 170, 120, 40, 9) + lump(u, v, -20, 70, 90, 34, 5) + lump(u, v, 90, 60, 60, 40, 5) + 3 * smooth(-90, -170, v); return Math.max(base + sMesa(u, v), sTops(u, v) - 1, sTowers(u, v) - 1); },
  lakes: [{ n: 'a salt lake', ring: S_LAKE, level: 5.4 }, { n: 'a creek', ring: pond(-16, -74, 12, 8, 10, 3), level: 5.4 }], rivers: [{ n: 'a creek', p: [[98, -34, 7, 6.4], [76, -36, 7, 6.4], [54, -42, 8, 6.4], [36, -52, 8, 5.9], [14, -68, 8, 5.9], [-8, -74, 9, 5.4], [-16, -74, 9, 5.4]] }], paths: [{ p: S_TRACK, w: 5, kind: 'dirt' }], water: 'glacial',
  look(u, v, o) {
    const d = sLake(u, v), m = sMesa(u, v), a = Math.max(sTops(u, v), sTowers(u, v)); o.farm = 0; o.wood = 0; o.biome = 'steppe'; o.rock = 0; o.c = 1; o.water = 'glacial'; o.w = 0.9; o.col = noise(u / 34, v / 34, 198) > -0.1 ? [0.84, 0.68, 0.32] : [0.70, 0.62, 0.30]; o.style = 'gold'; o.s = 0.9;
    if (a > 27) { o.rock = 1; o.tone = 0.9; o.floor = 26; o.snow = sTowers(u, v) > sTops(u, v) + 4 ? 126 : 66; o.style = sTowers(u, v) > sTops(u, v) + 4 ? 'granite' : 'greywall'; o.s = 0.6; o.col = [0.46, 0.50, 0.28]; return; }
    if (d < 7 + 2 * noise(u / 8, v / 8, 199)) { o.style = 'salt'; o.s = 1; o.col = [0.95, 0.95, 0.92]; o.biome = 'desert'; } else if (m > 1.5) { o.style = 'basalt'; o.s = 1; } else if (sTrack(u, v) < 2.5 || noise(u / 20, v / 20, 200) > 0.40) { o.s = 0.3; o.col = [0.72, 0.50, 0.32]; }
  },
  trees: [...[[16, -62, 2.2], [36, -42, 1.7], [48, -42, 1.6], [78, -78, 1.6], [84, 0, 1.4], [104, 2, 1.3], [118, 20, 1.2]].map(([u, v, s]) => ['tree_flag', u, v, 1.25 * s]), ['tree_rock_big', 98, -108, 1.7], ['tree_rock_big', 62, -88, 1.3], ['tree_rock_big', -58, -84, 1.0], ['tree_rock_big', -70, -80, 1.0], ['tree_rock_big', 108, -34, 0.9], ['tree_rock_big', 146, -6, 1], ['tree_rock_heap', -100, -72, 1.1], ['tree_rock_heap', -92, -62, 0.9], ...[[-94, -112, 1.6], [-54, -98, 1.3], [-10, -128, 1.5], [80, -106, 1.3], [-92, -86, 1.1], [130, -56, 1.5], [142, -50, 1.4], [120, -60, 1.2]].map(([u, v, s]) => ['tree_shrub', u, v, 1.7 * s])],
  plant: [[4200, (u, v, h, rise, w) => { const m = sMesa(u, v); if (sLake(u, v) < 7 || sTrack(u, v) < 3 || h > 58 || m > 2 && rise > 0.7) return null; return v < -40 && noise(u / 18, v / 18, 201) > -0.2 ? (w < 0.62 ? ['tree_tuft', 1.1] : w < 0.66 ? ['tree_shrub', 1.2] : null) : w < 0.24 ? ['tree_tussock', 0.8] : w < 0.31 ? ['tree_shrub', 1.2] : w < 0.32 ? ['tree_rock_big', 0.5] : null; }]],
};

// ---- The Lake District: a wooden lodge on a peninsula, lupins along the beaches, rock needles and a white volcano over the lakes.
const LW = -1.1, L0 = 14, L_WEST = [[8, -240], [6, -160], [-2, -126], [-9, -104], [-28, -78], [-47, -58], [-44, -42], [-60, -31], [-78, -25], [-97, -28], [-92, -14], [-84, -6], [-104, -1], [-132, 5], [-160, 16], [-148, 36], [-122, 50], [-128, 76], [-160, 102], [-184, 98], [-202, 74], [-206, 36], [-210, -10], [-204, -100], [-130, -196], [-60, -236]], L_ARM = [[48, -18], [40, -36], [48, -54], [66, -66], [90, -80], [128, -94], [176, -108], [206, -96], [196, -62], [160, -44], [130, -22], [104, 6], [106, 26], [86, 42], [62, 40], [44, 58], [14, 68], [-14, 62], [-12, 50], [18, 48], [36, 28], [52, 6]];
const lWest = outline(L_WEST), lArm = outline(L_ARM), lPond = outline(pond(26, -74, 14, 10, 0, 4, 0.06)), lShore = (u, v) => Math.min(lWest(u, v), lArm(u, v)), LB = 14;
const lNeedles = range(211, LB, [[[-176, 196, 106], [-140, 214, 138], [-118, 218, 150]], [[-84, 224, 150], [-52, 226, 138], [-14, 222, 112], [18, 212, 88]]], [[-102, 220, 184, { g: 3.2, n: 5, full: 1 }], [-118, 218, 164, { g: 3.4, n: 5, full: 1 }], [-134, 216, 154, { g: 3.2, n: 4, full: 1 }], [-86, 222, 162, { g: 3.2, n: 5, full: 1 }], [-72, 226, 154, { g: 3.4, n: 4, full: 1 }], [-46, 224, 144, { g: 3, n: 4, full: 1 }], [-154, 208, 134, { g: 2.8, n: 4, full: 1 }], [-94, 214, 170, { g: 3.6, n: 5, full: 1 }], [-126, 212, 146, { g: 3, n: 4, full: 1 }], [-60, 220, 146, { g: 3.2, n: 5, full: 1 }], [-32, 222, 126, { g: 2.8, n: 4, full: 1 }], [88, 214, 104, { g: 2.2 }], [150, 220, 104, { g: 2.0 }]], { face: 1.35 }, 3);
const lSides = range(212, LB, [[[-262, 156, 86], [-222, 184, 122], [-196, 196, 98], [-176, 200, 128], [-146, 206, 96]], [[330, 60, 120], [292, 92, 150], [246, 126, 190], [232, 176, 130], [222, 214, 92]], [[270, 40, 96], [292, 92, 140]]], [], { face: 1.35 });
const LAKES = {
  id: 'lakes', pic: 'sa-nat-lakes', name: 'the Lake District', at: [-40.889, -72.797], bearing: 100, rim: [[0, 0, 215], [-120, 170, 100], [70, 226, 122], [205, 110, 122]], fade: 50, wild: 0, dry: true,
  fly: [{ name: 'round the lodge', kind: 'round', way: [[270, -130, 18], [180, -84, 15], [120, -40, 15], [76, 10, 15], [30, 52, 16], [-40, 66, 18], [-120, 60, 16], [-200, 40, 18]], room: 12 }],
  top(u, v) {
    const d = Math.min(lShore(u, v), lPond(u, v)); if (d < -1) return LW - 0.35; let h = LW + L0 + 0.4 + Math.min(1.7, 0.10 * Math.max(0, d)) + (1.2 * noise(u / 30, v / 30, 213) + 0.8) * smooth(8, 40, d) + 26 * smooth(70, 190, v) * smooth(-190, -90, u) + 5 * noise(u / 40, v / 40, 214) * smooth(70, 130, v) + 6 * smooth(110, 170, u) + lump(u, v, 60, -130, 60, 50, 3);
    { const x = near(u, v, 108, 240), k = Math.max(0, 1 - x / 118); if (k > 0) h = Math.max(h, LB + 164 * Math.min(0.80, k ** 0.92 * 1.12) + 8 * noise(u / 24, v / 24, 215) * smooth(0, 0.2, k)); } return Math.max(h, lNeedles(u, v) - 1, lSides(u, v) - 1) - L0;
  },
  lakes: [{ n: 'Lake Nahuel Huapi', ring: L_WEST, level: LW, isles: [] }, { n: 'Lake Nahuel Huapi', ring: L_ARM, level: LW }, { n: 'a pool', ring: pond(26, -74, 14, 10, 0, 4, 0.06), level: LW }], water: 'deep',
  look(u, v, o) {
    const d = Math.min(lShore(u, v), lPond(u, v)), a = lNeedles(u, v), b = lSides(u, v), x = near(u, v, 108, 240); o.farm = 0; o.biome = 'meadow'; o.rock = 0; o.wood = 0; o.water = 'deep'; o.w = 0.5; o.col = [0.42, 0.58, 0.24]; o.c = 0.9;
    if (a > 30 || b > 26 || x < 104) { o.rock = 1; o.tone = x < 104 ? 0.8 : 0.7; o.floor = b > a && x > 104 ? 48 : 20; o.snow = x < 104 ? 60 : b > 26 ? 114 : 98; o.style = 'greywall'; o.s = 0.6; if (x >= 104 && Math.max(a, b) < (b > a ? 92 : 62) + 12 * noise(u / 22, v / 22, 219)) { o.rock = 0; o.style = 'moss'; o.s = 0.9; o.wood = 0.9; o.col = [0.34, 0.50, 0.22]; } return; }
    const fl = noise(u / 24, v / 16, 216); if (d < 5.5) { o.col = [0.86, 0.78, 0.60]; o.c = 1; o.biome = 'beach'; } else if (d < 17 && fl > -0.12 || d < 26 && fl > 0.34) { o.style = 'lupins'; o.s = 1; } else if (v > 90) { o.wood = noise(u / 34, v / 34, 217) > 0.05 ? 1 : 0; if (noise(u / 26, v / 26, 218) > 0.34) o.col = [0.62, 0.36, 0.16]; } else if (u > 60 || u < -110) o.wood = 1;
  },
  things: [['lodge', -26, 20, 8, { size: 1.35 }], ['pier', -64, -40, -58, { size: 0.55, h: LW, sink: 0 }], ['tree_rock_heap', -118, -58, 0, { size: 1.5, h: LW - 1 }], ['tree_rock_flat', -128, -54, 60, { size: 1.6, h: LW - 0.6 }], ['tree_pine', -120, -57, 0, { size: 0.5, h: LW + 0.6 }], ['tree_pine', -126, -55, 0, { size: 0.4, h: LW + 0.4 }], ['canoe', -74, -46, 20, { size: 1.2, h: LW, sink: 0 }]],
  trees: [...[[-72, -6, 1.5], [-62, -4, 1.4], [16, -32, 1.4], [-2, -30, 1.1], [78, -84 + 0, 0.01], [58, -84, 1.9], [66, -88, 1.6], [96, -108, 1.3], [40, -14, 1.2]].filter(q => q[2] > 0.1).map(([u, v, s]) => ['tree_red_pine', u, v, s]), ...[[-24, -28, 1.7], [-14, -34, 1.5], [-8, -20, 1.5], [18, -10, 1.6], [28, -8, 1.8], [36, -4, 1.6], [42, 2, 1.4], [8, 0, 1.4], [2, 24, 1.6], [12, 30, 1.6], [8, 14, 1.4], [46, -88, 1.3], [38, -100, 1.2]].map(([u, v, s]) => ['tree_lenga', u, v, s]), ...[[8, -28, 0.8], [74, -92, 0.9], [30, -20, 0.7], [-46, 34, 0.9], [-10, 40, 0.9]].map(([u, v, s]) => ['tree_cypress', u, v, s]), ...[[-84, 60, 1.6], [16, 82, 1.5], [36, 86, 1.4], [150, 40, 1.7], [160, 48, 1.4], [60, 120, 1.4]].map(([u, v, s]) => ['tree_lenga_red', u, v, s])],
  plant: [[3400, (u, v, h, rise, w) => { const d = Math.min(lShore(u, v), lPond(u, v)); if (d < 6 || rise > 1.5 || h > 74 || rise > 0.9 && w > 0.4 || near(u, v, -36, -4) < 20 || near(u, v, -26, 20) < 26) return null; const g = noise(u / 34, v / 34, 217); return d < 17 ? (w < 0.12 ? ['tree_lenga', 0.8] : null) : v > 90 && u < 170 ? (g > -0.05 ? (w < 0.5 ? ['tree_lenga', 1] : w < 0.62 ? ['tree_lenga_red', 1] : w < 0.72 ? ['tree_pine', 0.8] : null) : w < 0.05 ? ['tree_lenga', 1.1] : null) : u > 52 || u < -86 || v > 40 ? (w < 0.62 ? ['tree_lenga', 0.95] : w < 0.68 ? ['tree_lenga_red', 1] : w < 0.80 ? ['tree_pine', 0.75] : null) : w < 0.40 ? ['tree_lenga', 0.9] : w < 0.48 ? ['tree_cypress', 0.6] : null; }]],
};

// ---- Araucarias under a snow volcano: an emerald lake dammed by black lava, autumn beeches.
const AW = 33.4, R_LAKE = [[-64, 2], [-72, -14], [-66, -36], [-50, -52], [-22, -58], [6, -52], [28, -36], [44, -16], [34, -8], [14, -6], [2, -2], [-14, 6], [-24, 10], [-44, 14]], rLake = outline(R_LAKE), rLava = lineAt([[-6, 2, 13], [10, 24, 17], [40, 44, 17], [84, 70, 18], [130, 110, 24]]), rSlope = lineAt([[40, -150, 26], [78, -112, 34], [108, -76, 34], [136, -40, 28], [170, 10, 26], [186, 60, 30]]);
const ARAUCARIA = {
  id: 'araucaria', pic: 'sa-nat-araucaria', name: 'the araucarias of the volcano', at: [-38.304, -71.146], bearing: 280, rim: [[0, -20, 185], [180, 130, 225], [-60, 80, 100]], fade: 60, wild: 0.3, kind: 0.5, dry: true, clear: [[0, -20, 185], [180, 130, 225], [-60, 80, 100], [-200, -10, 140]],
  fly: [{ name: 'over the lake to the foot of the volcano', kind: 'over', way: [[60, -240, 36], [16, -150, 20], [-14, -84, 18], [-30, -30, 15], [-30, 70, 18], [0, 150, 22], [40, 230, 26], [70, 310, 34]], room: 12 }],
  top(u, v) {
    const d = rLake(u, v); if (d < -1) return AW - 0.35; let h = AW + 0.5 + Math.min(1.5, 0.12 * Math.max(0, d)) + (1.6 * noise(u / 32, v / 32, 221) + 1) * smooth(6, 36, d) + 7 * smooth(-90, -180, v); { const s = rSlope(u, v); h += 15 * smooth(30, -14, s); } { const l = rLava(u, v); if (l < 6 && d > -2) h += (6 + 2.5 * noise(u / 9, v / 9, 222)) * smooth(5, -7, l); }
    return h + cone(u, v, 214, 172, 214, 218, 11, 223, 0.15, 0.05);
  },
  lakes: [{ n: 'an emerald lake', ring: R_LAKE, level: AW }], water: 'teal',
  look(u, v, o) {
    const d = rLake(u, v), x = near(u, v, 214, 172), l = rLava(u, v), s = rSlope(u, v), n = noise(u / 16, v / 16, 224); o.farm = 0; o.biome = 'meadow'; o.rock = 0; o.wood = 0.8; o.col = [0.40, 0.48, 0.20]; o.c = 0.7; o.water = 'teal'; o.w = 0.65;
    if (s < 8) o.wild = 0; if (x < 168) { o.rock = 1; o.tone = 0.35; o.floor = 62; o.snow = 104 + 10 * n; o.wood = 0; o.style = 'lava'; o.s = x > 118 ? 0.8 : 0.35; o.col = [0.30, 0.27, 0.26]; o.c = 0.8; if (x > 142 && n > 0.1) { o.s = 0; o.col = [0.42, 0.52, 0.22]; } }
    else if (l < 2 || s < -2 + 9 * n) { o.style = 'lava'; o.s = 1; o.col = [0.24, 0.22, 0.22]; o.c = 1; o.wood = 0; } else if (d < 5) { o.col = [0.74, 0.64, 0.48]; o.c = 1; o.wood = 0; }
  },
  things: [[-58, -22], [-55, -18], [-52, -20], [-60, -12], [-48, -28], [0, -42], [4, -46], [18, -38], [30, -24], [-20, -48], [-44, -6]].map(([u, v], i) => ['trunk_dead', u, v, i * 47, { size: 0.9 + 0.3 * ((i * 0.618) % 1), h: AW - 0.6, sink: 0, room: 0 }]),
  trees: [...[[-10, -66, 1], [16, -60, 1.1], [-46, -64, 1.0], [-62, -62, 1.2], [-74, -44, 1.1], [-32, -68, 0.8], [-20, -74, 0.7], [40, -46, 1.2], [56, -26, 1.6], [48, -20, 1.2], [78, -8, 1.5], [70, -62, 1.7], [104, -46, 2.0], [122, -62, 1.9], [150, -30, 2.0], [112, -18, 1.6], [136, 0, 1.7], [164, 4, 1.7], [172, -20, 1.9], [92, 8, 1.4], [-104, -76, 1.5], [-120, -66, 1.4], [-96, -50, 1.2], [-130, -44, 1.3], [-144, -20, 1.2], [-118, -26, 1.1], [-108, -90, 1.5], [-84, -84, 1.3], [30, -84, 1.1], [90, -84, 1.7], [146, -72, 2]].map(([u, v, s]) => ['tree_araucaria', u, v, 1.15 * s]),
    ...[[2, -66, 1], [28, -56, 1.3], [-80, -30, 1.3], [-76, -52, 1.6], [-92, -66, 1.8], [86, -74, 1.9], [80, -90, 1.6], [-56, -76, 1.3], [-98, -26, 1.4], [-106, -16, 1.5], [-90, 0, 1.3], [-94, 14, 1.4], [-38, 24, 1.4], [-24, 34, 1.4], [98, -20, 1.3], [66, -16, 1.1], [-128, -60, 1.6], [160, -60, 1.8]].map(([u, v, s]) => ['tree_lenga_red', u, v, s])],
  plant: [[3400, (u, v, h, rise, w) => { const d = rLake(u, v), bare = rLava(u, v) < 3 || rSlope(u, v) < 0; if (d < 4 || rise > 1.1 || near(u, v, 214, 172) < 150) return null; return bare ? (w < 0.06 ? ['tree_araucaria', 1.2] : w < 0.12 ? ['tree_shrub', 1.1] : w < 0.24 ? ['tree_rock_crag', 0.6] : null) : w < 0.20 ? ['tree_lenga_red', 1.1] : w < 0.42 ? ['tree_lenga', 0.95] : w < 0.58 ? ['tree_araucaria', 1.05] : w < 0.66 ? ['tree_pine', 0.7] : w < 0.78 ? ['tree_shrub', 1.3] : null; }]],
};

// ---- A Chilean fjord: a village on stilts and boardwalks between forest and water, waterfalls, hanging glaciers.
const F_LAND = [[-34, -230], [-30, -140], [-38, -114], [-50, -100], [-60, -84], [-70, -66], [-74, -46], [-68, -24], [-48, -4], [-24, 2], [-10, -12], [2, -34], [24, -38], [44, -32], [55, -16], [60, 10], [66, 50], [64, 96], [44, 140], [10, 152], [-34, 128], [-58, 92], [-84, 72], [-140, 76], [-190, 64], [-250, 60], [-260, -230]], F_RIGHT = [[94, -12], [102, 8], [112, 22], [98, 44], [88, 72], [84, 112], [92, 156], [120, 210], [150, 270], [330, 280], [330, -70], [210, -76], [162, -64], [122, -46], [104, -30]], F_BACK = [[-250, 214], [-200, 190], [-140, 182], [-80, 180], [-20, 178], [36, 184], [62, 200], [70, 240], [40, 300], [-250, 300]];
const fLand = outline(F_LAND), fRight = outline(F_RIGHT), fBack = outline(F_BACK), F_WALK = [[-56, -152], [-50, -126], [-60, -100], [-76, -76], [-84, -48], [-76, -22], [-52, 5], [-24, 11], [-4, -4], [4, -24], [22, -29], [42, -23], [54, -12]], fWalk = lineAt(curve(F_WALK).map(q => [q[0], q[1], 3]));
const fPeaks = range(231, SEA + 4, [[[-250, 236, 66], [-196, 222, 96], [-150, 236, 84], [-104, 226, 112], [-72, 214, 92], [-34, 232, 100], [6, 222, 114], [40, 236, 92], [78, 252, 80]]], [], { face: 1.2, saddle: [0.60, 0.82] }), fWall = range(232, 24, [[[158, 214, 96], [196, 190, 120], [226, 214, 104]], [[250, 236, 132], [292, 196, 150], [330, 150, 140]]], [], { face: 1.3 });
const fIce = lineAt([[186, 134, 20], [214, 164, 24], [244, 200, 26], [262, 226, 24]]);
const F_HOMES = [[-104, -88, 58, 'a', '#a5673f'], [-108, -62, 74, 'b', '#8e6a4a'], [-98, -36, 60, 'c', '#a85f38'], [-90, -8, 40, 'a', '#b07a4c'], [-70, 6, 30, 'b', '#8a7a64'], [-66, 22, 26, 'c', '#a5673f'], [-34, 25, 4, 'a', '#8e6a4a'], [-18, 24, -10, 'b', '#a85f38'], [0, 14, -30, 'c', '#b07a4c'], [6, -10, -10, 'a', '#8a7a64'], [20, -14, -4, 'c', '#a5673f'], [36, -8, 14, 'b', '#b07a4c'], [-84, 40, 20, 'b', '#a85f38'], [-60, 44, 0, 'a', '#8e6a4a'], [-36, 48, 10, 'c', '#a5673f'], [-22, 52, -10, 'a', '#b07a4c'], [-104, 34, 30, 'c', '#a5673f']];
const FJORD = {
  id: 'fjord', pic: 'sa-nat-fjord', name: 'the fjords of Chile', at: [-47.501, -76.546], bearing: 214, rim: [[0, -10, 205], [165, 100, 175], [-60, 195, 122], [55, 210, 115]], fade: 50, wild: 0.6,
  fly: [{ name: 'up the gorge past the waterfalls', kind: 'between', way: [[120, -230, 16], [84, -130, 15], [68, -40, 15], [76, 30, 15], [68, 100, 15], [62, 150, 15], [84, 210, 15], [104, 280, 16]], room: 9 }],
  top(u, v) {
    const w = 2.4 * noise(u / 12, v / 12, 233) + 1.3 * noise(u / 5, v / 5, 234), a = -fLand(u, v) + w * smooth(0, 14, Math.abs(fWalk(u, v)) - 4), b = -fRight(u, v) + w, c = -fBack(u, v) + w, d = Math.max(a, b, c); if (d < 0) return bay(-d, 5, 0.07);
    if (d === a) { const s = fWalk(u, v), left = 26 * smooth(-84, -170, u) * smooth(120, -20, v); let h = 5 + 1.5 * noise(u / 20, v / 20, 235) + left + 25 * Math.exp(-(((u - 26) / 30) ** 2 + ((v - 58) / 48) ** 2)) + 10 * Math.exp(-(((u - 18) / 30) ** 2 + ((v - 8) / 14) ** 2)); h = Math.min(h, SEA + 0.55 * d + (s < 6 ? 0 : 3 * smooth(0, 5, d))); return s < 9 ? Math.min(h, mix(0.4, h, smooth(3, 9, s))) : h; }
    if (d === c) return Math.max(Math.min(SEA + 0.6 * d, 14), Math.min(fPeaks(u, v) - 1, SEA + 1.7 * d + 3));
    const cl = SEA + (13 + 0.26 * Math.max(0, u - 95) + 6 * noise(u / 26, v / 26, 236) + 10 * smooth(60, 150, v)) * smooth(0, 7, d + noise(u / 5, v / 5, 237)); let h = Math.max(cl + 34 * smooth(150, 250, u) * smooth(-60, 60, v), Math.min(fWall(u, v) - 1, SEA + 2.2 * d)); const g = fIce(u, v); if (g < 5) h = mix(48 + 62 * fIce.t + 3 * noise(u / 7, v / 7, 238), h, smooth(-4, 5, g)); return h;
  },
  falls: [{ p: [[84 + 14, 62], [93, 61], [90, 60], [86, 59], [80, 58]], w: 2.4, mist: 0.6 }, { p: [[118, 40], [113, 38], [108, 36], [103, 35], [97, 34]], w: 2.6, mist: 0.6 }, { p: [[132, -30], [128, -36], [124, -42], [121, -47], [117, -53]], w: 2.6, mist: 0.7 }, { p: [[176, 122], [172, 114], [168, 106], [165, 98], [162, 90]], w: 3.4 }, { p: [[-52, 216], [-52, 208], [-52, 200], [-51, 192], [-50, 184]], w: 2.4, mist: 0.6 }],
  look(u, v, o) {
    o.farm = 0; o.rock = 0; o.biome = 'forest'; o.wood = 0.9; o.style = 'greywall'; o.s = 1; o.tone = 1; o.water = 'teal'; o.w = 0.8; const g = fIce(u, v), p = fPeaks(u, v), q = fWall(u, v), s = fWalk(u, v); if (g < 1) { o.style = 'icefall'; o.s = 1; o.col = [0.88, 0.94, 0.97]; o.c = 1; o.wood = 0; o.biome = 'snow'; return; }
    if (p > 14 && p < 40 + 12 * noise(u / 20, v / 20, 239)) { o.style = 'moss'; o.s = 1; return; } if (p > 14 || q > 40 && v > 120) { o.rock = 1; o.tone = 0.85; o.floor = p > 14 ? 34 : 60; o.snow = p > 14 ? 74 : 98; o.s = 0.75; o.wood = 0.9; return; } if (s < 9) { o.wood = 0; o.col = [0.46, 0.50, 0.28]; o.c = 0.9; } else if (near(u, v, -40, 34) < 26) { o.wood = 0; o.col = [0.52, 0.60, 0.30]; o.c = 0.8; } if (d2(u, v) < 5) { o.wood = 0; o.style = 'greywall'; }
  },
  build({ set }) {
    for (const [u, v, t] of along(curve(F_WALK), 9.6)) set('walk_deck', u, v, t, { h: 0.9, sink: 0, room: 2 });
    for (const [u, v, t, k, c] of F_HOMES) set('chi_house_' + k, u, v, t, { size: 1.25, tint: c });
    for (const [u, v, t, k] of [[-52, -62, -80, 0.6], [-58, -28, -60, 0.45], [-26, -8, 40, 0.4], [50, -42, -20, 0.55]]) set('pier', u, v, t, { size: k, h: 'water', sink: 0, room: 1 });
    for (const [u, v, t] of [[-46, -54, 20], [-62, -36, 60], [-34, -14, 80], [34, -50, 70], [58, -46, 30], [-40, -70, 10]]) set('canoe', u, v, t, { size: 1.5, h: 'water', sink: 0 });
    [[108, -76, 1.5], [96, -70, 0.7], [118, -84, 0.6], [128, -80, 0.7], [62, -14, 0.8], [70, -4, 0.5], [74, 20, 0.6], [80, 30, 0.4], [66, -30, 0.4], [110, -88, 0.4], [84, 6, 0.4]].forEach(([u, v, s], i) => set('ice_floe', u, v, i * 63, { size: s, h: 'water', sink: 0, room: 0 }));
    [[-26, -112, 1.4], [-18, -118, 1.2], [-8, -112, 0.8], [-34, -104, 1.3], [-28, -124, 1.6], [6, -44, 1.4], [18, -44, 1.5], [30, -44, 1.2], [44, -40, 1.1], [-2, -36, 1.2], [58, -28, 1.2], [118, -56, 1.4], [134, -66, 1.6], [104, -44, 1.2], [92, 0, 1.3], [98, 16, 1.2]].forEach(([u, v, s], i) => set(i % 3 ? 'tree_rock_big' : 'tree_rock_heap', u, v, i * 77, { size: s, h: SEA - 0.5, sink: 0, room: 0 }));
  },
  trees: [...[[-46, -138, 2.2], [-66, -124, 2.6], [-58, -134, 2.0], [-34, -128, 1.4], [-76, -112, 2.0], [-30, -140, 1.6], [-84, -126, 2.2]].map(([u, v, s]) => ['tree_nalca', u, v, s]), ...[[-120, -104, 2.0], [-132, -88, 1.8], [-128, -66, 1.7], [-112, -118, 1.9], [-140, -110, 2], [-120, -44, 1.5]].map(([u, v, s]) => ['tree_pine', u, v, s])],
  plant: [[4600, (u, v, h, rise, w) => { if (h < 0.6 || h > 66 || rise > 1.5 || fWalk(u, v) < 8 || fIce(u, v) < 6 || near(u, v, -45, 34) < 24) return null; for (const q of F_HOMES) if (near(u, v, q[0], q[1]) < 11) return null; return w < 0.14 ? ['tree_lenga', 0.8] : w < 0.44 ? ['tree_pine', 1.0] : w < 0.58 ? ['tree_cypress', 0.8] : w < 0.70 ? ['tree_oak', 0.8] : w < 0.92 ? ['tree_shrub', 1.5] : ['tree_fern', 1.7]; }]],
};
const d2 = (u, v) => Math.min(Math.abs(fLand(u, v)), Math.abs(fRight(u, v)));

// Sowings stay well inside their own rim, or they would stand on a neighbour's ground.
const within = p => ({ ...p, plant: p.plant?.map(([n, f]) => [n, (u, v, ...q) => { let k = -1; for (const [a, b, r] of p.rim) k = Math.max(k, r - near(u, v, a, b)); return k > 0.45 * p.fade ? f(u, v, ...q) : null; }]) });
export default [LENCOIS, MARBLE, HORN, EASTER, GALAPAGOS, BENDS, IGAPO, PANTANAL, CERRADO, ATLANTIC, PARAMO, STEPPE, LAKES, ARAUCARIA, FJORD].map(within);
