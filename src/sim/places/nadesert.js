// The red rock country and the West of North America: Grand Canyon, Horseshoe Bend, Monument Valley, the arches, Bryce, Route 66, a town of the old West, the Sonora desert,
// a timber trestle in the Rockies, Devils Tower, Yellowstone, Las Vegas and the Hoover Dam. (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, smooth } from './shape.js';
import { Net, Relief } from '../ridges.js';
import { R } from '../size.js';

// ---- Tools.
const RAD = Math.PI / 180;
// From one place's metres to another's: the Colorado runs through three of them.
const frame = ([lat, lon], bearing) => { const a = lat * RAD, b = lon * RAD, k = bearing * RAD, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), E = [-sb, cb, 0], N = [-sa * cb, -sa * sb, ca]; return { c: [ca * cb, ca * sb, sa], X: E.map((e, i) => e * Math.cos(k) - N[i] * Math.sin(k)), Y: E.map((e, i) => e * Math.sin(k) + N[i] * Math.cos(k)) }; };
const over = (F, G) => ([u, v, ...more]) => { const a = u / R, b = v / R, k = Math.sqrt(1 - a * a - b * b), q = [0, 1, 2].map(i => F.c[i] * k + F.X[i] * a + F.Y[i] * b), d = A => R * (q[0] * A[0] + q[1] * A[1] + q[2] * A[2]); return [d(G.X), d(G.Y), ...more]; };
const arc = ([a, b], r, from, to, more, step = 22) => { const n = Math.max(2, Math.round(Math.abs(to - from) / step)); return Array.from({ length: n + 1 }, (_, i) => { const t = (from + (to - from) * i / n) * RAD; return [a + r * Math.cos(t), b + r * Math.sin(t), ...more]; }); };

const GC = { at: [36.2, -113], bearing: 60 }, HS = { at: [36.814, -111.431], bearing: 330 }, HD = { at: [35.7, -114.9], bearing: 85 };
const fGC = frame(GC.at, GC.bearing), fHS = frame(HS.at, HS.bearing), hs2gc = over(fHS, fGC), gc2hs = over(fGC, fHS);

// The layers of the canyon country (sim/canyon.js) lie at the same heights everywhere: these are its walls, [metres in from the foot, height]. What is shaped with them here goes on in the land around, and
// takes the same paint (layer(o)): dark rock, brown shale, brick red, dark red, a cream cliff on top.
const CUT = [[0, 0], [2.5, 1], [9, 15], [18, 17.5], [20.2, 28.5], [27, 31.5], [29.2, 41], [33.5, 42.5], [35.2, 49], [74, 51]], EDGE = [[0, 0], [11, 15], [16, 17.5], [18.2, 28.5], [24, 31.5], [26.2, 41], [30, 42.5], [31.6, 49], [72, 51]];
const stair = (P, d) => { if (d <= 0) return 0; let i = 1; while (i < P.length - 1 && P[i][0] < d) i++; const [a, h] = P[i - 1], [b, k] = P[i]; return h + (k - h) * clamp((d - a) / (b - a), 0, 1); };
const crumb = (u, v, s, k = 1) => k * (5 * noise(u / 31, v / 31, s) + 2.4 * noise(u / 12, v / 12, s + 1) + noise(u / 5.5, v / 5.5, s + 2));   // no wall runs straight
const oval = (u, v, [a, b, r, q = r, turn = 0]) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD), x = u - a, y = v - b; return (1 - Math.hypot((x * c + y * s) / r, (y * c - x * s) / q)) * Math.min(r, q); };   // metres inside an oval, about
const butte = (u, v, o, H, s = 1) => Math.min(H, stair(EDGE, oval(u, v, o) + crumb(u, v, s, 0.55)));
// A butte: [u, v, half length, half width, turned, top], its foot [height, how far it reaches]; upright folds in the walls, steps in the rubble.
const tower = ([a, b, r, q, turn, top], [f, reach], seed) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD), k = Math.min(r, q); return (u, v) => {
  const x = u - a, y = v - b, X = (x * c + y * s) / r, Y = (y * c - x * s) / q, p = (Math.abs(X) ** 3 + Math.abs(Y) ** 3) ** (1 / 3), d = (p - 1) * k - 1.5 * noise(x / 6, y / 6, seed) - 0.8 * noise(x / 3, y / 3, seed + 1); if (d > reach * 1.3) return -99;
  if (d < 0) return top - 5 * smooth(-3.2, 0, d) - (top - f - 5) * smooth(-2.2, 0.4, d) + 0.9 * noise(x / 7, y / 7, seed + 2);
  const t = clamp(1 - d / reach, 0, 1), g = 1.3 * noise(Math.atan2(y, x) * 4, 3, seed + 3), z = f * t ** 1.3, i = Math.floor(z / 7 + 0.1 * g), w = z / 7 + 0.1 * g - i; return 7 * (i + mix(w, smooth(0.5, 1, w), 0.3)); }; };
const layer = o => { o.rock = 1; o.tone = 0; o.snow = 1000; o.floor = 0; };
const paint = (o, style, s = 1) => { o.style = style; o.s = s; }, land = (o, col, c = 1) => { o.col = col; o.c = c; };
// Mountains: tops [u, v, height, { g: how steep, n: edges, a0: how it is turned }], ranges [[[u, v, height]…], { face, gap … }].
const massif = (seed, floor, tops, ranges = [], cell = 18) => {
  const net = new Net(seed, () => floor); for (const [u, v, h, o] of tops) net.pyramid(u, v, h, { g: 1.4, n: 5, ...o }); net.seg([tops[0][0], tops[0][1], floor - 3], [tops[0][0] + 2, tops[0][1], floor - 3], 2, 2);   // (a net of low hills alone has no crest at all, and Relief wants one)
  for (const [P, o] of ranges) net.ridge(P, { face: 1.1, gap: [18, 30], tip: 3, flare: 0.2, ...o });
  const S = new Relief(net.segs, () => floor - 4, cell, net.tris); return (u, v) => S.at(u, v);
};
const dome = (u, v, [a, b, r, q, H], p = 2) => { const k = Math.hypot((u - a) / r, (v - b) / q); return k < 1 ? H * (1 - k ** p) : 0; };
const flat = (u, v, P) => { let k = 0; for (const [a, b, r, s] of P) k = Math.max(k, smooth(r + s, r, Math.hypot(u - a, v - b))); return k; };   // 1 on these discs [u, v, radius, soft edge]

const grove = (kinds, pts, lo = 0.8, hi = 1.15) => pts.map(([u, v], i) => [kinds[i % kinds.length], u, v, lo + (hi - lo) * ((i * 0.618 + 0.3) % 1), (i * 137) % 360]);   // single plants at these spots
const pick = (w, list) => { for (const [p, k] of list) { if (w < p) return k; w -= p; } return null; };   // w 0 … 1: which plant, by its share
const spin = ([a, b], turn, x, y) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD); return [a + x * c - y * s, b + x * s + y * c]; };   // a spot x to the right and y behind the middle of something turned so
const DRY = (thick = 1) => [[0.10 * thick, 'tree_scrub'], [0.10 * thick, ['tree_sage', 1.5]], [0.06 * thick, ['tree_tussock', 1]], [0.012 * thick, 'tree_boulders'], [0.008 * thick, 'tree_rock_heap']];

// ---- The Colorado, laid by hand from where it leaves the red plain, round the Horseshoe Bend and through the Grand Canyon.
const COLO_HS = [[196, 58, 12, 1.6, 0], [180, 66, 12, 1.5, 0], ...arc([136, 7], 60, 90, 190, [13, 1.4, 0]), ...arc([16, -14], 62, -12, -168, [14, 1.4, 0]), ...arc([-104, 7], 60, -10, 90, [14, 1.4, 0])];
const COLO_GC = [[-67, 72, 14, 1.4, 0], [-66, 28, 14, 1.4, 0], ...arc([-4, -24], 62, 180, 360, [14, 1.4, 0]), ...arc([118, -24], 60, 158, 90, [14, 1.4, 0]), ...arc([130, -24], 60, 80, 0, [15, 1.4, 0]), [192, -80, 15, 1.4, 0], [197, -160, 16, 1.4, 0], [198, -220, 16, 1.4, 0], [193, -262, 17, 1.4, 0], [189, -283, 17, 1.4, 0]];


// ---- The Grand Canyon: the canyon country's own walls along the river's new course; a red nose and a stepped temple inside its loop.
const gcRun = lineAt(curve([...COLO_HS.slice(-6).map(hs2gc), ...COLO_GC]).map(q => [q[0], q[1], q[2] / 2])), gcGap = lineAt(curve([[-66, 56, 0], [-30, 50, 3], [10, 54, 3], [50, 50, 3], [86, 36, 0]]));
const GRANDCANYON = {
  id: 'grandcanyon', pic: 'na-1-grand-canyon', name: 'the Grand Canyon', ...GC, rim: [[0, 0, 148], [95, 0, 135], [-90, 0, 125]], fade: 60, canyon: true, water: 'turquoise',
  meet: false, dry: [[-8, 235, 45], [7, 188, 45], [40, 145, 45], [86, 115, 45], [55, 78, 45], [20, 60, 50], [-3, 19, 45], [0, -40, 45], [35, -72, 45], [9, -100, 45], [-40, -105, 45], [-68, -125, 45], [-80, -165, 45], [-110, -190, 60], [-95, -200, 45], [-50, -220, 45], [0, -240, 45], [50, -270, 45], [95, -285, 38], [-150, -120, 50], [-175, -90, 50]],
  rivers: [{ n: 'the Colorado River', p: [...COLO_HS.slice(-2).map(hs2gc), ...COLO_GC] }],
  top(u, v, h) {
    const d = gcRun(u, v) - 6 + crumb(u, v, 501, 0.5), low = 2.2 + 0.05 * Math.max(0, d + 6); h = Math.min(h, Math.max(low, stair(CUT, d) + 0.6));   // sand banks on both sides of the river
    h = Math.min(h, Math.max(low, 9 + stair(EDGE, -oval(u, v, [-14, -136, 76, 44]) + crumb(u, v, 505, 0.6))));   // open towards the viewer
    const g = gcGap(u, v) - 5 + crumb(u, v, 508, 0.5); if (g < 40) h = Math.min(h, 17.5 + stair(EDGE, g));   // the saddle behind the temple
    return Math.max(h, butte(u, v, [2, 8, 50, 40], 50.5, 513), Math.min(24 + 1.5 * noise(u / 9, v / 9, 519), stair(CUT, 1.25 * oval(u, v, [-4, -52, 26, 22]) + crumb(u, v, 511, 0.45))));
  },
  look(u, v, o) { layer(o); o.farm = o.wood = 0; o.biome = 'desert'; land(o, [0.72, 0.64, 0.30], 0.75); if (oval(u, v, [-4, -50, 34, 30]) > 0) paint(o, 'slick', 0.9); },
  things: [['tower_stone', 110, -66, -30, { size: 1.5 }]],
  trees: [...grove(['tree_olive', 'tree_olive', 'tree_live_oak'], [[-92, -70], [-100, -84], [-86, -96], [-104, -60], [-98, -104], [-114, -78], [-90, -112], [118, -60], [112, -76], [128, -48], [122, -88], [134, -70], [108, -92], [118, -20], [130, -4], [142, -30], [84, -86], [92, -96], [100, -104], [80, -100], [-80, -84], [-108, -92], [-84, -108]], 0.7, 1)],
  plant: [[3000, (u, v, h, rise, w) => (rise > 0.35 ? null : h > 46 ? pick(w, [[0.62 * smooth(-0.3, 0.1, noise(u / 28, v / 28, 517)), [w < 0.1 ? 'tree_live_oak' : 'tree_olive', 0.6 + 0.9 * w]], [0.05, 'tree_scrub'], [0.07, ['tree_sage', 1.4]]]) : h < 6 && gcRun(u, v) < 9 ? pick(w, [[0.5, ['tree_shrub', 0.7 + 0.5 * w]]]) : pick(w, [[0.06, 'tree_scrub'], [0.03, 'tree_boulders'], [0.02, 'tree_rock_heap']]))]],
  fly: [
    { name: 'down the Grand Canyon', kind: 'through', way: [[-54, 172, 27], [-55, 152, 18], [-57, 128, 20], [-73, 60, 25], [-92, -9, 20], [-79, -54, 23], [-47, -82, 20], [-10, -89, 23], [24, -78, 19], [46, -57, 13], [57, -36, 28], [67, -4, 27], [86, 21, 18], [114, 35, 17], [145, 35, 20], [174, 23, 19], [196, -2, 18], [204, -35, 24], [203, -85, 23], [197, -151, 22], [200, -222, 25]], room: 14 },
    { name: 'round the great temple', kind: 'round', way: [[-9, -227, 60], [-50, -116, 49], [-86, -44, 47], [-86, 19, 42], [-52, 70, 42], [6, 91, 37], [67, 67, 39], [95, 8, 44], [75, -58, 35], [19, -100, 54], [-49, -124, 53]], room: 12 },
  ],
};

// ---- The Horseshoe Bend: the green Colorado goes round a tower of smooth rock, under a stone bridge.
const hsRun = lineAt(curve([...COLO_HS, ...COLO_GC.slice(0, 5).map(gc2hs)]).map(q => [q[0], q[1], q[2] / 2])), HSC = [16, -14];
const hsDomes = [[-42, -112, 30, 17, 9], [4, -124, 34, 16, 7], [58, -112, 30, 18, 9], [-78, -98, 20, 16, 8], [96, -86, 22, 20, 8], [30, -150, 30, 18, 6]];
const h50 = (u, v) => hsRun(u, v) > 34 && v > -40;   // up on the plateau
const HORSESHOE = {
  id: 'horseshoe', pic: 'na-geo-horseshoe-bend', name: 'the Horseshoe Bend', ...HS, rim: [[0, 0, 140], [55, 38, 106]], fade: 55, canyon: true, dry: [[0, 0, 159], [55, 38, 125], [134, 36, 46]],
  rivers: [{ n: 'the Colorado River', p: COLO_HS }],
  top(u, v, h) {
    const w = hsRun(u, v), d = w - 7 + crumb(u, v, 521, 0.5), low = 2.2 + 0.06 * Math.max(0, w), x = u - HSC[0], y = v - HSC[1], r = Math.hypot(x, y) + 1.6 * noise(u / 14, v / 14, 523); h = Math.min(h, Math.max(low, stair(CUT, d) + 0.6));
    const front = smooth(-66, -84, v + 0.35 * Math.max(0, u - 40)) * smooth(-92, -70, u - 0.2 * v); h = Math.min(h, mix(60, Math.max(low, 8 + 2 * fbm(u / 30, v / 30, 524, 3)), front)); if (w > 9) for (const D of hsDomes) h = Math.max(h, 7 + dome(u, v, D, 2.2) * smooth(9, 18, w));
    if (r < 90 && y > -70 && y < 84 && Math.abs(x) < 80) { const neck = 15 + 38 * smooth(48, 72, y + 3 * noise(u / 9, 1, 525)) + 0.012 * x * x; if (y > 0 || r < 58) h = Math.min(h, Math.max(low, neck)); }
    if (r < 47) { const q = Math.hypot(x, y - 8) + 2.6 * noise(u / 10, v / 10, 526); const t = r + 2.2 * noise(u / 13, v / 13, 527); h = Math.max(h, 2.5 + 11 * smooth(47.5, 41.5, r) + 8 * smooth(42, 25, t), 2.5 + 15 + 9 * smooth(37, 30, q) + 3 * smooth(31, 25, q) + 11 * smooth(25.5, 18, q) + 3 * smooth(18, 5, q)); }
    const k = Math.hypot(u - 106, v + 38); return k < 44 ? Math.min(h, mix(9, 60, smooth(24, 44, k))) : h;   // (a lone knob of the canyon country stood there)
  },
  look(u, v, o) { layer(o); o.farm = o.wood = 0; o.biome = 'desert'; land(o, h50(u, v) ? [0.80, 0.72, 0.32] : [0.82, 0.60, 0.32], 0.85); o.water = 'green'; o.w = 0.55; let k = Math.hypot(u - HSC[0], v - HSC[1]) < 49 ? 1 : 0; for (const D of hsDomes) if (dome(u, v, D) > 0.12 * D[4]) k = 1; if (k) paint(o, 'slick'); },
  things: [['arch_rainbow', -61, 49, 45, { h: 15, size: 1.05, room: 0 }], ['boat_fish_a', 62, -52, 40, { h: 'water', sink: 0.1, size: 0.8 }]],
  trees: [...grove(['tree_rock_big', 'tree_boulders', 'tree_rock_heap'], [[112, -108], [124, -96], [104, -120], [-88, -70], [-100, -88], [-96, -60], [34, -92], [130, -70]], 0.7, 1.3), ...grove(['tree_tussock'], [[70, -92], [78, -98], [84, -90], [-66, -82], [-72, -90], [-60, -92], [12, -98], [20, -102], [92, -104], [118, -84]], 1.2, 1.8)],
  plant: [[2400, (u, v, h, rise, w) => { const d = hsRun(u, v), r = Math.hypot(u - HSC[0], v - HSC[1]); return rise > 0.4 || r < 44 && h > 8 ? null : d < 11 ? pick(w, [[0.42, ['tree_shrub', 0.5 + 0.5 * w]], [0.1, 'tree_sage']]) : h > 45 ? pick(w, [[0.10, 'tree_scrub'], [0.12, ['tree_tussock', 1.2]], [0.02, 'tree_boulders'], [0.05, ['tree_shrub', 0.8]]]) : pick(w, DRY(0.9)); }]],
  fly: [
    { name: 'round the Horseshoe Bend and under the stone bridge', kind: 'through', way: [[298, 101, 28], [232, 72, 22], [196, 70, 21], [177, 75, 13], [143, 73, 27], [115, 59, 13], [97, 38, 18], [88, 14, 22], [83, -25, 25], [64, -56, 23], [32, -74, 25], [-4, -74, 22], [-35, -56, 15], [-54, -26, 21], [-59, 16, 22], [-66, 40, 29], [-85, 65, 16], [-120, 84, 22], [-176, 84, 30], [-216, 63, 22]], room: 13 },
  ],
};

// ---- The Hoover Dam: a white bow of concrete between dark walls, the blue lake behind it, the green river and a high arch in front. The Colorado itself runs round it farther south (see above): water does not climb into a lake.
const D_AT = 18, HD_RIVER = [[0, D_AT - 27, 20, 1.4, 0.4], [0, D_AT - 50, 18, 1.4, 0.2], [0, -50, 16, 1.4, 0], [0, -78, 15, 1.4, 0], ...arc([62, -84], 62, 186, 268, [15, 1.4, 0]), [84, -146, 15, 1.4, 0], ...arc([112, -86], 60, 278, 358, [16, 1.4, 0]), [176, -36, 16, 1.4, 0], [184, 14, 17, 1.4, 0], [195, 52, 17, 1.4, 0], [224, 81, 17, 1.4, 0]];
const hdRun = lineAt(curve(HD_RIVER).map(q => [q[0], q[1], q[2] / 2])), damRho = (u, v) => Math.hypot(u, v - (D_AT - 50.75)) - 50.75, HD_LAKE = 36.5;
const hdShore = [...Array.from({ length: 13 }, (_, i) => { const t = (-42 + 7 * i) * RAD; return [51.6 * Math.sin(t), D_AT - 50.75 + 51.6 * Math.cos(t)]; }), [46, 12], [58, 24], [74, 32], [82, 42], [78, 52], [64, 54], [50, 54], [40, 64], [28, 78], [12, 85], [-8, 83], [-26, 86], [-44, 80], [-55, 69], [-52, 56], [-46, 44], [-50, 32], [-46, 14]];
const hdLake = ringAt(hdShore), hdMesa = ringAt(curve([[-120, -30], [-112, -78], [-92, -106], [-58, -126], [-30, -118], [-10, -118], [14, -108], [50, -108], [98, -108], [134, -78], [142, -24], [136, 34], [150, 96], [120, 150], [40, 190], [-50, 150], [-96, 118], [-114, 40]], 6, true));
const HD_ROADS = [curve([[75, -78], [90, -76], [100, -64], [97, -44], [82, -24], [64, -6], [48, 2], [35, 4]], 6), curve([[-75, -78], [-85, -73], [-88, -60], [-81, -42], [-70, -24], [-56, -8], [-45, 1], [-35, 4]], 6)], hdRoad = HD_ROADS.map(lineAt);
// The way down from the bridge: a ramp cut into the western wall of the mesa, [u, v, height].
const HD_DOWN = curve([[-85, -73, 42.5], [-96, -58, 42], [-105, -34, 38], [-108, -4, 31.6], [-105, 28, 24.8], [-101, 60, 18], [-106, 84, 13.4], [-126, 90, 12.8], [-156, 84, 13], [-186, 74, 14], [-204, 66, 15]], 6), hdDown = lineAt(HD_DOWN.map(q => [q[0], q[1]]));
const HOOVERDAM = {
  id: 'hooverdam', pic: 'na-geo-hoover-dam', name: 'the Hoover Dam', ...HD, rim: [[0, 0, 142], [72, -52, 138], [-44, -56, 100], [-76, -18, 92], [-70, -70, 84]], fade: 46, wild: 0, drain: true, water: 'green',
  lakes: [{ n: 'Lake Mead', ring: hdShore, level: HD_LAKE, round: false }], rivers: [{ n: 'the Colorado River', p: HD_RIVER }],
  top(u, v, h) {
    const e = -hdMesa(u, v) + crumb(u, v, 541, 0.8), up = 42.5 + 6.9 * smooth(40, 84, v + 0.3 * Math.abs(u) + crumb(u, v, 544, 0.8)), base = mix(h, 8.2 + 1.2 * fbm(u / 40, v / 40, 545, 3), 0.7), w = hdRun(u, v);
    let q = Math.max(base, Math.min(up, stair(EDGE, e))); if (v < D_AT - 12) { const steep = smooth(-62, -44, v), near = Math.abs(u) - 31, c1 = near < 0 ? 0 : near * 9, c2 = stair(CUT, w - 8 + crumb(u, v, 547, 0.45)); q = Math.min(q, 2.1 + mix(c2, c1, steep)); }
    else if (v < 60 && Math.abs(u) < 36.5) { const p = damRho(u, v); if (p < 1.5) q = Math.min(q, p > -6 ? mix(12, HD_LAKE - 0.2, (p + 6) / 7.5) : mix(2, 12, clamp((p + 18) / 12, 0, 1))); }
    if (v > D_AT + 2 || Math.abs(u) > 40) { const e = hdLake(u, v); if (e < 40 && e > -2) q = Math.min(q, HD_LAKE + 0.5 + 1.6 * Math.max(0, e - 7)); }   // a level shore, or the lake's edge climbs its wall
    if (u < -76) { const d = hdDown(u, v) - 5; if (d < 24) { const i = hdDown.i, H = mix(HD_DOWN[i][2], HD_DOWN[i + 1][2], hdDown.k), o = Math.max(0, d); q = Math.max(H - 1.3 * o - (d > 18 ? 99 : 0), Math.min(H + 2.6 * o, q)); } }
    return q;
  },
  look(u, v, o) { layer(o); o.farm = o.wood = 0; o.biome = 'desert'; if (v > 2) { o.water = 'deep'; o.w = 1; } land(o, [0.80, 0.66, 0.36], 0.8); },
  things: [
    ['hoo_dam', 0, D_AT, 0, { h: 42.4, sink: 0, room: 0 }], ['hoo_bridge', 0, -78, 0, { h: 42.4, sink: 0, room: 0 }],
    ...[[-62, -50], [66, -50], [112, -66], [112, -20]].map(([u, v]) => ['pylon', u, v, u < 0 ? 70 : 110]), ['r66_station', -66, 6, 40],
  ],
  paths: [{ p: HD_ROADS[0], w: 6, kind: 'road', lay: true }, { p: HD_ROADS[1], w: 6, kind: 'road', lay: true }, { p: HD_DOWN.map(q => [q[0], q[1]]), w: 6, kind: 'road', lay: true }],
  trees: [...grove(['tree_saguaro'], [[-52, -114], [106, -86], [118, -78], [122, -96], [-112, -70], [96, 4], [130, 2], [-126, 24]], 0.8, 1.1), ...grove(['tree_rock_big', 'tree_boulders'], [[-40, -112], [-70, -104], [88, -96], [114, -60], [-90, -96], [70, 14], [-84, 10]], 0.7, 1.2)],
  plant: [[2000, (u, v, h, rise, w) => (rise > 0.35 || u > 40 && u < 70 && v < -60 || Math.abs(v + 78) < 12 && Math.abs(u) < 92 || Math.min(hdRoad[0](u, v), hdRoad[1](u, v), hdDown(u, v)) < 6 ? null : pick(w, h > 46 ? [[0.10, ['tree_shrub', 0.8]], [0.08, ['tree_sage', 1.3]], [0.01, 'tree_rock_heap']] : [...DRY(0.8), [0.02, ['tree_shrub', 0.8]], [0.012, 'tree_saguaro']]))]],
  fly: [
    { name: 'up the canyon, under the bridge and over the Hoover Dam', kind: 'under', way: [[210, 60, 26], [184, 10, 20], [175, -55, 19], [156, -110, 19], [121, -141, 21], [72, -149, 15], [29, -132, 17], [5, -103, 18], [-3, -73, 23], [0, -41, 38], [-2, -5, 56], [1, 17, 32], [0, 58, 22], [4, 134, 39], [6, 199, 50]], room: 12 },
  ],
};

// ---- Monument Valley: two mittens with their thumbs on wide feet of rubble, Merrick Butte, a stone window and long mesas far behind.
const mvT = [tower([-64, 6, 18, 13, 8, 66], [30, 50], 551), tower([-26, 8, 6.4, 5.4, 0, 54], [25, 32], 554), tower([66, 10, 17, 14, -6, 68], [31, 50], 557), tower([28, 6, 6.4, 5.4, 0, 56], [25, 32], 560), tower([118, 98, 20, 17, 10, 50], [24, 40], 563), tower([-84, 172, 42, 14, 14, 44], [17, 30], 566), tower([-126, 118, 20, 13, -20, 40], [16, 28], 569), tower([104, 178, 24, 13, -4, 37], [14, 26], 572)];
const mvLoop = curve([[-4, -44], [-13, -74], [-18, -102], [-8, -122], [14, -126], [32, -112], [33, -88], [20, -64], [-1, -30]], 5), mvRoad = curve([[-4, -44], [-1, -20], [1, 6], [12, 50], [34, 100], [52, 160], [62, 250]], 7), mvWay0 = lineAt(mvRoad), mvWay1 = lineAt(mvLoop), mvWay = (u, v) => Math.min(mvWay0(u, v), mvWay1(u, v)), mvDune = (u, v) => { const q = (u * 0.5 + v * 0.86 + 9 * noise(u / 40, v / 40, 575)) / 26, f = q - Math.floor(q); return 2.2 * (f < 0.7 ? f / 0.7 : (1 - f) / 0.3) * smooth(0.05, 0.5, noise(u / 45, v / 34, 576)); };
const MONUMENT = {
  id: 'monument', pic: 'na-geo-monument-valley', name: 'Monument Valley', at: [36.953, -109.755], bearing: 100, rim: [[0, 10, 148], [-20, 120, 130]], fade: 60, wild: 0,
  top(u, v, h) {
    const base = mix(h, 8.5 + 1.4 * fbm(u / 44, v / 44, 577, 3) + 0.02 * Math.max(0, -u), 0.8 + 0.2 * smooth(44, 26, Math.hypot(u + 5, v + 112))) + mvDune(u, v) * smooth(8, 26, mvWay(u, v)); let q = base; for (const T of mvT) q = Math.max(q, 6.5 + T(u, v)); return q;
  },
  look(u, v, o) { let T = 0; for (const t of mvT) T = Math.max(T, t(u, v)); o.rock = T > 2 ? 1 : 0; o.tone = 0; o.snow = 400; o.farm = o.wood = 0; o.biome = 'desert'; land(o, T > 2 ? [0.74, 0.40, 0.24] : [0.85, 0.47, 0.25]); if (T > 2) paint(o, 'mitten', mix(0.8, 1, smooth(2, 6, T))); },
  things: [
    ...[[5, -84, 20], [15, -81, -10], [8, -96, 40], [18, -91, 0]].map(([u, v, t]) => ['hogan', u, v, t]), ['spire_totem', -112, -12, 15, { size: 1.05 }], ['butte_window', -24, 122, 6, { size: 1.3, sink: 1 }],
  ],
  paths: [{ p: mvRoad, w: 7, lay: true }, { p: mvLoop, w: 5, lay: true }],   // from the back round the hogans and out again
  trees: [...grove(['tree_sage', 'tree_shrub', 'tree_sage'], [[-70, -98], [-76, -92], [-62, -104], [-54, -96], [-46, -88], [-66, -84], [-34, -98], [26, -104], [34, -98], [40, -104], [22, -112], [66, -88], [70, -96], [84, -92], [90, -84], [-88, -74], [-94, -66], [-84, -60], [50, -74]], 1, 1.7)],
  plant: [[2200, (u, v, h, rise, w) => (rise > 0.6 || mvWay(u, v) < 6 ? null : pick(w, h > 12 ? [[0.05, 'tree_boulders'], [0.04, 'tree_rock_heap'], [0.03, 'tree_scrub']] : [[0.06, ['tree_sage', 1.6]], [0.05, 'tree_scrub'], [0.03, ['tree_shrub', 0.6]], [0.02, ['tree_tussock', 1]]]))]],
  fly: [
    { name: 'between the mittens and through the stone window', kind: 'through', way: [[-29, -225, 35], [-14, -130, 36], [3, -60, 22], [6, 9, 30], [-9, 54, 22], [-25, 132, 19], [-41, 181, 34], [-78, 234, 48]], room: 11 },
    { name: 'round the right mitten', kind: 'round', way: [[-10, -205, 61], [12, -109, 44], [2, -48, 45], [-9, 27, 43], [19, 75, 34], [72, 90, 47], [125, 62, 48], [146, 3, 55], [120, -54, 59], [64, -83, 53], [7, -104, 54]], room: 12 },
  ],
};

// ---- The arches: Delicate Arch on a slab of smooth rock, two windows, fins in rows; the young Colorado in its trench and the snowy La Sal mountains far behind.
const AR_RIVER = [[-162, 117, 10, 17, 0], [-140, 116, 10, 16.4, 0], [-122, 106, 10, 15.6, 0], [-116, 88, 10, 14.6, 0.2], [-114, 60, 10, 13.2, 0.2], [-96, 34, 10, 11.6, 0.2], [-62, 22, 11, 10.2, 0], [-29, 18, 11, 9.2, 0], [4, 2, 11, 8.2, 0], [34, -6, 11, 7.2, 0], [76, -14, 12, 5.6, 0.2], [117, -27, 12, 3, 0.2], [138, -48, 12, 1.5, 0]];   // here it runs into the bend's own river
const arRun = lineAt(curve(AR_RIVER).map(q => [q[0], q[1], q[2] / 2])), arPeaks = massif(41, 20, [[8, 176, 122, { n: 6, g: 1.3, a0: 0.4 }], [38, 184, 104, { n: 5, g: 1.3 }], [-14, 156, 92, { g: 1.2, a0: 1 }], [66, 176, 84, { g: 1.25, a0: 0.3 }], [16, 148, 74, { g: 1.15, a0: 0.8 }], [44, 152, 66, { g: 1.15 }], [-36, 148, 60, { g: 1.15 }]]);
const arMesas = [[76, 52, 14, 10, 20, 27], [110, 58, 11, 9, -10, 30], [-6, 92, 19, 10, 8, 24], [150, 32, 10, 8, 40, 26], [94, 96, 13, 10, 0, 35], [138, 76, 16, 9, 24, 29]].map((M, i) => tower(M, [0.38 * M[5], 0.52 * M[5]], 585 + 4 * i));
const arMax = (u, v) => { let h = 20; for (const T of arMesas) h = Math.max(h, 12 + T(u, v)); return h; };
const arSlab = (u, v) => dome(u, v, [-8, -118, 74, 42, 11], 2) + 3 * smooth(0.2, 0.9, noise(u / 18, v / 12, 581)) * smooth(-70, -96, v);
const arGreen = (u, v) => smooth(-74, -96, u + 0.14 * v + 10 * noise(u / 30, v / 30, 598)) + smooth(78, 96, v) * smooth(60, 30, u);
const ARCHES = {
  id: 'arches', pic: 'na-geo-arches', name: 'the stone arches', at: [38.6, -109.6], bearing: 110, rim: [[0, -10, 155], [0, 60, 120], [-90, -30, 115], [60, -40, 118], [8, 118, 92], [26, 160, 78]], fade: 48, clear: [[0, 0, 150], [16, 140, 80]], wild: 0, drain: true,
  rivers: [{ n: 'the Colorado River', p: AR_RIVER }],
  top(u, v, h) {
    const w = arRun(u, v), level = mix(17, 1.4, clamp(arRun.t, 0, 1)), base = mix(h, 15.5 - 6 * smooth(10, 170, u) - 5 * smooth(-60, -160, v) * smooth(-40, 60, u) + 1.6 * fbm(u / 40, v / 40, 582, 3), 0.75) + arSlab(u, v); let q = Math.min(base, level + 1.6 + stair(EDGE, w - 2 + crumb(u, v, 583, 0.35)));
    if (w > 5) for (const T of arMesas) q = Math.max(q, 12 + T(u, v)); q = Math.max(q, 13 + dome(u, v, [48, -52, 52, 24, 8], 2) * smooth(6, 16, w)); return Math.max(q, arPeaks(u, v));
  },
  look(u, v, o) {
    o.farm = o.wood = 0; o.biome = 'desert'; const p = arPeaks(u, v), g = arGreen(u, v); if (p > 22 && p > arMax(u, v)) { o.rock = 1; o.tone = 0.9; o.snow = 60; o.floor = 20; paint(o, 'greywall', 0.6); land(o, [0.42, 0.56, 0.26], 1); return; }
    layer(o); if (g > 0.4) { land(o, [0.46, 0.62, 0.25], 1); o.biome = 'meadow'; } else land(o, [0.82, 0.55, 0.29], 0.9);
    if (g < 0.4 && (arSlab(u, v) > 1.5 || dome(u, v, [-8, -118, 74, 42, 11], 2) > 1 || dome(u, v, [48, -52, 52, 24, 8]) > 2)) paint(o, 'slick');
  },
  things: [
    ['arch_delicate', -13, -92, 6, { size: 1.2, sink: 0.6 }], ['arch_windows', 50, -53, -8, { size: [1.25, 1.4, 1.2], sink: 0.6 }], ['butte_window', -2, 56, -4, { size: 0.95, sink: 0.6 }], ['rock_balanced', -76, -38, 10, { size: 1.25 }],
    ['spire_totem', 108, 24, 20, { size: [0.62, 0.72, 0.6], sink: 1 }], ['spire_totem', 130, 32, 200, { size: [0.6, 0.62, 0.6], sink: 1 }], ['hoodoo_d', -46, 44, 0, { size: 1.1 }],
  ],
  trees: [...grove(['tree_oak', 'tree_shrub', 'tree_oak'], [[66, -96], [84, -90], [74, -76], [104, -74], [26, -70], [40, -84], [56, -108], [30, -34]], 0.45, 0.62), ...grove(['tree_tussock'], [[-46, -64], [-40, -70], [-52, -70], [92, -86], [98, -80], [104, -88], [110, -58], [116, -64], [-36, -44], [-28, -40], [88, -72]], 1.2, 1.8), ...grove(['tree_sage'], [[-44, -80], [-36, -82], [-50, -92], [82, -104], [62, -112], [90, -98]], 1.6, 2.2)],
  plant: [[2600, (u, v, h, rise, w) => { const p = arPeaks(u, v); if (rise > 0.7 || arRun(u, v) < 6) return null; if (p > 22 && p > arMax(u, v)) return h < 58 ? pick(w, [[0.26, 'tree_oak'], [0.16, ['tree_fir', 0.8]]]) : null; if (arSlab(u, v) > 3) return pick(w, [[0.03, 'tree_boulders']]); return arGreen(u, v) > 0.4 ? pick(w, [[0.24, ['tree_oak', 0.5 + 1.6 * w]], [0.1, ['tree_shrub', 1.2]]]) : pick(w, [...DRY(0.8), [0.04, ['tree_shrub', 0.8]]]); }]],
  fly: [
    { name: 'through the Delicate Arch', kind: 'through', way: [[-34, -248, 50], [-20, -153, 28], [-13, -124, 16], [-13, -92, 13], [-14, -44, 13], [16, 15, 30], [55, 55, 41], [93, 126, 66]], room: 9 },
    { name: 'through the great window and over the red wall', kind: 'through', way: [[87, -189, 43], [46, -120, 14], [30, -46, 9], [20, 5, 27], [-11, 52, 51], [-36, 115, 45], [-91, 162, 57]], room: 9 },
  ],
};

// ---- Bryce: a wooded plateau breaks off into rows of striped stone figures; a blue river winds through the red land below.
const BR_RIVER = [[-128, -22, 9, 9.5, 0.3], [-104, -28, 9, 9, 0.2], [-78, -36, 10, 8.4, 0], [-56, -50, 10, 8, 0], [-38, -74, 11, 7.6, 0.2], [-18, -84, 11, 7.2, 0], [8, -78, 11, 6.8, 0], [32, -86, 12, 6.4, 0], [54, -100, 12, 5.8, 0.2], [72, -120, 12, 5, 0.3], [76, -146, 12, 4.2, 0.3], [60, -172, 12, 3.4, 0.3], [28, -188, 12, 2.6, 0], [4, -196, 12, 1.9, 0], [-17, -203, 12, 1.5, 0]];
const brRun = lineAt(curve(BR_RIVER).map(q => [q[0], q[1], q[2] / 2])), brRim = ringAt(curve([[-250, -70], [-190, -62], [-140, -52], [-112, -8], [-84, 18], [-54, 22], [-34, 4], [-6, -6], [16, 6], [28, 34], [36, 66], [40, 110], [34, 160], [16, 210], [-20, 250], [-120, 240], [-260, 200], [-300, 60]], 6, true));
const brCones = [[126, 40, 50, 52, 46], [168, 6, 50, 48, 42], [134, -50, 40, 34, 33], [116, 112, 42, 44, 40]];
const BRYCE = {
  id: 'bryce', pic: 'na-geo-bryce', name: 'Bryce Canyon', at: [38.129, -112.072], bearing: 290, rim: [[0, 10, 152], [20, 70, 160], [60, -20, 140]], fade: 55, clear: [[20, 20, 165]], wild: 0, water: 'turquoise', 
  rivers: [{ n: 'the Paria River', p: BR_RIVER }],
  top(u, v, h) {
    const w = brRun(u, v), level = mix(9.5, 1.4, clamp(brRun.t, 0, 1)), e = -brRim(u, v) + crumb(u, v, 601, 0.9) + 3.4 * Math.abs(noise(u / 8, v / 8, 604)) - 1.5, base = mix(h, 17 + 3 * smooth(40, 140, u) + 5 * smooth(-90, -130, v) * smooth(70, 20, Math.abs(u + 20)) + 2 * fbm(u / 38, v / 38, 605, 3) + 6 * smooth(-28, 2, e), 0.8);
    let q = Math.max(base, 6 + stair(EDGE, e) + 5 * smooth(36, 90, e)); for (const [a, b, r, s, H] of brCones) { const k = 1 - Math.hypot((u - a) / r, (v - b) / s) + 0.06 * noise(u / 9, v / 9, 607); if (k > 0) q = Math.max(q, 12 + H * k ** 0.85 * (1 - 0.1 * Math.abs(noise(Math.atan2(v - b, u - a) * 5, 2, 608)))); }
    return Math.min(q, level + 1.2 + stair(EDGE, w - 2 + crumb(u, v, 610, 0.4)) * 1.15);
  },
  look(u, v, o) { layer(o); o.farm = 0; const e = -brRim(u, v); o.biome = 'desert'; if (e > 30) { o.biome = 'forest'; land(o, noise(u / 26, v / 26, 611) > 0.1 ? [0.70, 0.66, 0.28] : [0.34, 0.46, 0.20]); } else land(o, [0.86, 0.60, 0.33], 0.9); if (e > -16 && e < 24) paint(o, 'redwall', 0.5); },
  things: [
    ['hoodoo_bridge', 50, 26, 12, { size: 1.5, sink: 0.6 }], ['hoodoo_row', 88, 8, -32, { size: 1.5 }], ['hoodoo_row', 74, -12, -60, { size: 1.1 }],
    ...along([[-92, 2], [-76, 8], [-52, 10], [-38, -4], [-22, -14], [-4, -18], [14, -8], [26, 10]], 25, 10).map(([u, v, t], i) => ['hoodoo_row', u, v, t, { size: [1.1, 1.35 + 0.22 * (i % 3), 1.25] }]),
    ['hoodoo_hammer', -34, -112, 20, { size: 1.05 }], ['hoodoo_c', -11, -114, 0, { size: 1.15 }], ['hoodoo_e', 1, -118, 30], ['hoodoo_d', 9, -115, 80], ['hoodoo_a', 20, -112, -10], ['hoodoo_e', 30, -112, 60, { size: 0.9 }], ['hoodoo_a', 42, -118, 20, { size: 1.1 }],
    ['hoodoo_row', -63, -84, 66, { size: [0.9, 1.15, 1] }], ['hoodoo_row', -60, -110, 84, { size: [0.9, 1.3, 1] }], ['hoodoo_c', -70, -66, 0], ['hoodoo_b', -50, -94, 40], ['hoodoo_e', -48, -108, 10, { size: 0.95 }], ['hoodoo_b', 30, -56, 0, { size: 0.9 }], ['hoodoo_c', 38, -54, 60, { size: 0.95 }],
    ['walk_view', -30, -30, 170, { size: 0.8 }],
  ],
  paths: [{ p: curve([[44, 6], [40, -14], [26, -34], [8, -44], [-10, -40], [-20, -44], [-30, -36]], 5), w: 3.4, kind: 'foot', lay: true }],
  trees: [...grove(['tree_fir', 'tree_pine'], [[-116, -86], [-52, -68], [-46, -98], [-26, -98], [58, -84], [70, -92], [96, -70], [104, -86], [60, -52], [66, -44], [18, -52], [-12, -58], [48, -40], [36, -28], [90, -40], [-72, -20], [-56, -26], [22, -98], [-130, -76], [-124, -60]], 0.6, 0.95), ...grove(['tree_tussock'], [[-52, -92], [-56, -98], [-4, -98], [4, -100], [78, -72], [84, -66], [90, -76], [-120, -92], [56, -112], [62, -108]], 1.1, 1.7)],
  plant: [[3200, (u, v, h, rise, w) => { const e = -brRim(u, v); if (rise > 0.5 || brRun(u, v) < 7) return null; if (e > 36) return pick(w, [[0.6 * smooth(0.25, 0.05, noise(u / 26, v / 26, 611)), [w < 0.2 ? 'tree_pine' : 'tree_fir', 0.6 + 0.6 * w]], [0.03, 'tree_shrub']]); return pick(w, [...DRY(0.8), [0.03, ['tree_shrub', 0.8]], [0.012, ['tree_pine', 0.7]]]); }]],
  fly: [
    { name: 'under the natural bridge', kind: 'under', way: [[-33, -234, 52], [11, -153, 43], [18, -73, 35], [41, -15, 14], [51, 28, 10], [57, 79, 17], [59, 125, 35], [63, 201, 61]], room: 9 },
    { name: 'down the Paria past the stone figures', kind: 'between', way: [[-195, 13, 38], [-135, -25, 40], [-104, -35, 27], [-63, -55, 21], [-21, -77, 22], [24, -84, 19], [62, -108, 19], [84, -150, 22], [80, -210, 34]], room: 12 },
  ],
};

// ---- Route 66: a straight road over the red plain beside the railway, a stone arch at its side, buttes and tan mountains.
const R66 = curve([[-72, -135], [-66, -108], [-56, -66], [-46, -24], [-37, 16], [-30, 56], [-30, 92], [-44, 126], [-72, 156], [-112, 178], [-160, 196]], 7), R66_RAIL = curve([[-118, -122], [-112, -100], [-101, -56], [-91, -14], [-82, 28], [-78, 62], [-86, 92], [-104, 114], [-120, 126]], 6), fWT = frame([34.1, -107.75], 300), fR6 = frame([35.3, -109.3], 280), r62wt = over(fR6, fWT), R66_TRACK = R66_RAIL.filter(q => q[1] > -57 || q[0] > -91), R66_TOWN = curve([...[[73, 60], [73, 82], [64, 102], [46, 114], [22, 118], [0, 121], [-17, 131], [-24, 148], [-20, 166]].map(over(fWT, fR6)), R66_TRACK[0]], 6);   // the railway comes from the town of the old West
const r6Way = lineAt(R66), r6Rail = lineAt(R66_RAIL), r6Tan = massif(66, 8, [[-150, 44, 62, { g: 1.3 }], [-134, 84, 52, { g: 1.2, a0: 0.6 }], [-156, 4, 50, { g: 1.3, a0: 1 }], [-126, 20, 36, { g: 1.2 }], [-136, 142, 40, { g: 1.1, n: 6 }], [-164, 104, 56, { g: 1.2 }], [-166, -36, 40, { g: 1.2 }]]);
const r6Buttes = [[84, 14, 13, 10, 24, 32], [62, 78, 18, 10, 10, 29], [106, -32, 7, 6.5, 0, 30], [-2, 128, 17, 10, -8, 28], [94, 62, 9, 8, 30, 34], [126, 38, 12, 9, 60, 29], [-134, -164, 15, 10, 20, 24]].map((M, i) => tower(M, [0.38 * (M[5] - 4), 14], 623 + 4 * i));
const ROUTE66 = {
  id: 'route66', pic: 'na-road-route66', name: 'Route 66', at: [35.3, -109.3], bearing: 280, rim: [[0, 0, 156], [-62, 55, 150], [-60, -30, 112]], fade: 50, wild: 0, alone: 230, kind: 1,
  top(u, v, h) {
    const w = Math.min(r6Way(u, v), r6Rail(u, v)), base = mix(h, 9 + 0.012 * v + 1.6 * fbm(u / 46, v / 46, 621, 3) * smooth(8, 40, w), 0.85); let q = Math.max(base, r6Tan(u, v)); for (const T of r6Buttes) q = Math.max(q, 8 + T(u, v));
    return mix(base, q, smooth(5, 13, w));
  },
  look(u, v, o) { layer(o); o.farm = o.wood = 0; o.biome = 'desert'; if (r6Tan(u, v) > 6) { o.snow = 400; o.tone = 0.2; paint(o, 'mitten'); land(o, [0.80, 0.64, 0.38], 1); return; } const n = noise(u / 40, v / 26, 629) + 0.4 * noise(u / 15, v / 11, 630) + 0.5 * smooth(-20, -110, v); land(o, n > 0.42 ? [0.80, 0.70, 0.32] : [0.82, 0.56, 0.29], 0.95); },
  things: [
    ['r66_station', -78, -78, 76], ['r66_arrow', -49, -84, 20], ['car_old_a', -72, -90, 60], ['car_old_b', -62, -84, 254], ['r66_diner', -62, -12, 76], ['arch_delicate', -4, -24, 4, { size: 1.1, sink: 0.6 }],
    ...[[-82, -56, 0], [-76, -46, 40], [-72, -36, 80], [-68, -26, 120], [-80, -34, 20], [-86, -44, 200], [-70, -56, 60]].map(([u, v, t]) => ['r66_wigwam', u, v, t]),
    ...along(R66_RAIL, 11.5, 74).slice(0, 12).map(([u, v, t], i, A) => [i === A.length - 1 ? 'loco_diesel' : 'car_freight_a', ...(i === A.length - 1 ? spin([u, v], t, 2.2, 0) : [u, v]), t, { sink: -0.35, tint: '#e07b30', room: 0 }]),
    ...along(R66_TRACK, 27, 4).slice(0, -3).map(([u, v, t]) => ['pole', ...spin([u, v], t, 0, 9), t - 90, { room: 0 }]), ['tunnel_mouth', -120, 126, 52, { size: 1, sink: 0.4 }],
  ],
  paths: [{ p: R66, w: 7.5, kind: 'road' }, { p: R66_TRACK, w: 4.4, kind: 'rail', lay: true }, { p: R66_TOWN, w: 4.4, kind: 'rail', lay: true }],
  trees: [...grove(['tree_tussock'], [[-32, -90], [-24, -96], [-18, -88], [-28, -78], [-12, -92], [22, -96], [30, -90], [36, -100], [42, -92], [-98, -74], [-90, -68], [-52, -112], [-44, -116], [-40, -108], [-20, -60], [-14, -66], [2, -70], [60, -70], [66, -62], [72, -72]], 1.2, 2), ...grove(['tree_saguaro'], [[-28, -12], [-30, -44], [16, -26], [-66, 40], [-58, 58], [-70, 74], [-22, 10], [-94, -84], [-40, 84]], 0.7, 1), ...grove(['tree_shrub', 'tree_boulders', 'tree_rock_big'], [[-60, -118], [-30, -104], [26, -84], [44, -82], [-6, -48], [30, -60], [50, -44], [70, -40], [-96, -62]], 0.6, 1.1)],
  plant: [[2000, (u, v, h, rise, w) => (rise > 0.4 || Math.min(r6Way(u, v), r6Rail(u, v)) < 9 ? null : pick(w, DRY(1)))]],
  fly: [
    { name: 'low along Route 66', kind: 'between', way: [[-93, -241, 43], [-72, -157, 21], [-68, -102, 13], [-56, -67, 17], [-43, -28, 17], [-33, 13, 14], [-25, 51, 18], [-28, 109, 21], [-20, 190, 44]], room: 9 },
    { name: 'through the arch and between the red buttes', kind: 'through', way: [[-61, -208, 40], [-40, -129, 30], [-8, -68, 16], [-4, -24, 12], [1, 19, 15], [26, 66, 26], [32, 116, 27], [28, 188, 51]], room: 9 },
  ],
};

// ---- A town of the old West: one wide street of wooden fronts, a railway over a small bridge, a mine in a tan hill, a window in the red rock.
const WT_RIVER = [[191, -49, 11, 17, 0], [160, -61, 11, 15.4, 0], [130, -72, 11, 13.6, 0], [104, -86, 12, 12, 0], [70, -100, 12, 11, 0], [38, -114, 12, 10.6, 0], [6, -122, 12, 10.4, 0], [-28, -124, 12, 10.3, 0], [-62, -126, 13, 10.2, 0], [-100, -132, 13, 10.1, 0], [-131, -146, 13, 10, 0], [-151, -165, 13, 10, 0]];
const WT_RAIL = curve([[146, -134], [128, -106], [110, -76], [92, -48], [79, -18], [74, 20], [73, 60]], 6), wtRail = lineAt(WT_RAIL), wtRun = lineAt(curve(WT_RIVER).map(q => [q[0], q[1], q[2] / 2]));
const wtTan = massif(71, 13, [[-112, -72, 36, { g: 1.0, n: 6 }], [-138, -52, 32, { g: 0.95, n: 6, a0: 0.5 }], [-96, 64, 38, { g: 1.0, n: 6 }], [-122, 44, 32, { g: 1.0 }], [-134, 84, 42, { g: 1.05, a0: 0.8 }], [152, 4, 32, { g: 0.95, n: 6 }], [158, -150, 36, { g: 1.1, n: 6 }], [150, -142, 30, { g: 1.2 }]]), wtMitten = [tower([118, 70, 13, 11, 10, 40], [16, 27], 641), tower([97, 78, 4.8, 4.6, 0, 29], [14, 15], 644), tower([-128, 142, 24, 12, 20, 30], [13, 24], 647)];
const WT_MAIN = curve([[20, -200], [16, -160], [10, -124], [6, -90], [4, -50], [0, -10], [-8, 26], [-10, 50], [-2, 76], [16, 98], [34, 114], r62wt([-72, -135]).slice(0, 2)], 6), wtStreet = v => { let i = 1; while (i < WT_MAIN.length - 1 && WT_MAIN[i][1] < v) i++; const [a, b] = [WT_MAIN[i - 1], WT_MAIN[i]]; return mix(a[0], b[0], clamp((v - a[1]) / (b[1] - a[1]), 0, 1)); };
const WESTERNTOWN = {
  id: 'westerntown', pic: 'na-town-western', name: 'the town of the old West', at: [34.1, -107.75], bearing: 300, rim: [[0, 0, 162], [44, 10, 140], [-40, 20, 148], [0, 70, 96], [90, 58, 88], [112, -108, 104]], fade: 50, wild: 0, drain: true, alone: 270, water: 'turquoise', kind: 1,
  rivers: [{ n: 'the Rio Grande', p: WT_RIVER }],
  top(u, v, h) {
    const w = wtRun(u, v), rail = wtRail(u, v), town = flat(u, v, [[-2, -34, 78, 40], [60, 0, 50, 34]]), base = mix(mix(h, 14 + 3.2 * fbm(u / 48, v / 48, 651, 3), 0.75), 13.6, town); let q = Math.max(base, wtTan(u, v)); for (const T of wtMitten) q = Math.max(q, 12.5 + T(u, v));
    return mix(Math.min(base, 15), q, smooth(4, 12, rail)) + 2.6 * Math.max(0, 1 - Math.hypot((u + 40) / 60, (v - 118) / 30) ** 2);
  },
  look(u, v, o) { o.rock = 1; o.tone = 0.1; o.snow = 400; o.farm = o.wood = 0; o.biome = 'desert'; let T = 0; for (const t of wtMitten) T = Math.max(T, t(u, v)); if (T > 2) { layer(o); land(o, [0.80, 0.58, 0.32], 1); return; } paint(o, 'mitten'); land(o, [0.84, 0.70, 0.36], 1); },
  build({ set }) {
    const F = ['a', 'b', 'c', 'd', 'e', 'f'].map(q => 'wes_front_' + q), front = (side, out, from, to, seed, gap = 9.7) => { let i = seed; for (let y = from; y <= to; y += gap, i++) { const x = wtStreet(y); set(F[(i * 5 + 2) % 6], x + side * out, y, side * -90 - 3 * side, { room: 1 }); } };   // rows of false fronts along the main street
    front(-1, 13.6, -57, 12, 0); front(1, 13.6, -66, 14, 3); front(-1, 30, -50, 4, 2, 10.6); front(1, 30, -44, 6, 1, 11); front(-1, 47, -40, 0, 4, 11.2); set('wes_saloon', -9.5, -76, 90); set('wes_front_e', -40, -66, 0, { room: 1 }); set('wes_front_b', -24, -72, 0, { room: 1 });
  },
  things: [
    ['wes_corral', 44, -62, 0], ['barn_red', 58, -50, -40, { size: 0.75 }], ['wes_church', 50, -26, 10], ['windpump', 52, 12, 0], ['wes_station', 70.5, -26, 98], ...along(WT_RAIL, 11.8, 110).slice(0, 3).map(([u, v, t], i) => [i === 2 ? 'loco_steam' : 'coach_yellow', u, v, t, { sink: -0.35, room: 0 }]), ['tank_wood', 90, -22, 0], ['stagecoach', 22, -92, 60], ['wagon', -30, -88, 20],
    ['mine_head', -84, -78, -60], ['butte_window', -78, 110, 34, { size: 1.35, sink: 1 }], ['tunnel_mouth', 146, -134, 124, { sink: 0.4 }],
  ],
  paths: [
    { p: WT_MAIN, w: 9, lay: false }, { p: curve([[-1, -92], [-22, -86], [-46, -80], [-60, -64], [-66, -40], [-62, -14], [-46, 14], [-22, 24], [-9, 26]], 6), w: 5, lay: true }, { p: curve([[-56, -72], [-66, -76], [-74, -76]], 5), w: 4, lay: true }, { p: curve([[6, -56], [24, -56], [36, -46], [42, -36], [60, -38], [68, -34]], 5), w: 4.4, lay: true }, { p: WT_RAIL, w: 4.4, kind: 'rail' },
  ],
  trees: [...grove(['tree_saguaro'], [[-28, -90], [70, -78], [-56, 20], [-64, 40], [-96, 20], [-30, 60], [30, 40], [100, -4], [110, -30], [44, 60], [-100, -30]], 0.7, 1.05), ...grove(['tree_opuntia', 'tree_yucca', 'tree_agave_blue'], [[-86, -108], [-92, -102], [-80, -112], [92, -112], [98, -106], [100, -50], [-110, -96]], 0.9, 1.3), ...grove(['tree_tussock'], [[30, -86], [36, -80], [42, -86], [48, -80], [34, -94], [-14, -106], [-20, -100], [-8, -110], [-88, -96], [-96, -90], [-4, -102]], 1.2, 1.9)],
  plant: [[2200, (u, v, h, rise, w) => (rise > 0.5 || wtRun(u, v) < 6 || wtRail(u, v) < 7 || Math.abs(u - wtStreet(v)) < 9 || Math.abs(u + 6) < 72 && v > -96 && v < 26 ? null : pick(w, [...DRY(0.9), [0.015, ['tree_saguaro', 0.8]], [0.012, ['tree_opuntia', 0.8]], [0.02, ['tree_shrub', 0.7]]]))]],
  fly: [
    { name: 'down the main street and through the window in the rock', kind: 'through', way: [[30, -250, 44], [19, -165, 23], [11, -113, 17], [5, -79, 18], [3, -44, 19], [-1, -3, 19], [-18, 44, 19], [-46, 73, 22], [-76, 105, 17], [-121, 151, 22], [-160, 188, 39]], room: 9 },
  ],
};

// ---- The Sonora desert in spring: saguaros, carpets of flowers, a dry wash, and a brown mountain with a window in its crest.
const soPeaks = massif(81, 14, [[58, 75, 62, { g: 1.25, n: 5, a0: 0.4 }], [132, 82, 66, { g: 1.3, n: 5, a0: 1.1 }], [34, 92, 42, { g: 1.1, a0: 0.2 }], [152, 66, 48, { g: 1.15 }], [-132, 92, 60, { g: 1.25, n: 5 }], [-104, 112, 50, { g: 1.2, a0: 0.7 }], [-156, 72, 50, { g: 1.2, a0: 0.4 }], [-76, 128, 42, { g: 1.15 }], [168, 24, 40, { g: 1.1, a0: 0.8 }]], [[[[58, 74, 60], [95, 77, 26], [132, 82, 64]], { face: 1.2 }]]);
const SO_WASH = curve([[-150, -120], [-96, -92], [-46, -62], [-14, -42], [14, -30], [36, -8], [40, 26], [26, 62], [2, 98], [-10, 140]], 7), SO_WASH2 = curve([[120, -120], [84, -90], [58, -62], [36, -42], [14, -30]], 7), soWash = [lineAt(SO_WASH), lineAt(SO_WASH2)];
const SONORA = {
  id: 'sonora', pic: 'na-nat-sonora', name: 'the Sonora desert', at: [31.7, -111.5], bearing: 60, rim: [[0, 0, 170], [60, 40, 150], [-60, 40, 150]], fade: 55, wild: 0, kind: 0.28,
  top(u, v, h) {
    const w = Math.min(soWash[0](u, v), soWash[1](u, v)), base = mix(h, 15 + 0.03 * v + 3 * fbm(u / 42, v / 42, 661, 3), 0.75) - 1.1 * smooth(8, 3, w), yard = smooth(38, 23, Math.hypot(u + 58, (v - 64) * 1.2)); return Math.max(mix(base, 17.5, yard), soPeaks(u, v), Math.min(26, 33 - 1.1 * Math.max(0, Math.hypot((u - 95) / 1.5, v - 77) - 9)));
  },
  look(u, v, o) { o.rock = 1; o.tone = 0; o.snow = 400; o.farm = o.wood = 0; o.biome = 'desert'; land(o, Math.min(soWash[0](u, v), soWash[1](u, v)) < 4.5 ? [0.96, 0.85, 0.62] : [0.86, 0.68, 0.36], 1); if (soPeaks(u, v) > 15 || Math.hypot((u - 95) / 1.5, v - 77) < 30) paint(o, 'mitten'); else if (Math.min(soWash[0](u, v), soWash[1](u, v)) > 5) paint(o, 'poppies'); },
  things: [['butte_window', 95, 78, -4, { size: 1, h: 19, sink: 0, room: 0 }], ['cal_mission', -58, 64, 8, { sink: 0.15 }]],
  trees: [
    ...grove(['tree_saguaro'], [[-51, -106], [62, -106], [-38, -40], [-28, 6], [28, 2], [46, 6], [-112, -20], [-120, 6], [-92, -34], [84, -10], [104, -30], [-66, -4], [-14, 30], [70, 30], [-84, -58], [120, -54], [-96, 30], [10, 60], [-50, 40]], 0.95, 1.5), ...grove(['tree_organ_pipe'], [[-36, -78], [6, -26], [112, -44], [-74, -36]], 1.3, 1.9), ...grove(['tree_palo_verde'], [[-128, -34], [-44, 18], [48, -23], [96, 34], [-10, 74]], 0.9, 1.3), ...grove(['tree_ocotillo'], [[56, -62], [-84, 6], [96, 6], [64, 14], [-60, -58]], 1.1, 1.7),
    ...grove(['tree_barrel'], [[-48, -112], [-42, -110], [-38, -112], [-46, -106], [62, -112], [68, -110], [74, -22]], 1.2, 1.8), ...grove(['tree_opuntia'], [[-66, -90], [16, -112], [22, -108], [70, -98], [76, -104], [46, -96], [-16, -70], [-104, -60]], 0.8, 1.2), ...grove(['tree_joshua'], [[-70, -102], [-28, -86], [32, -66], [-90, -20]], 0.6, 0.9), ...grove(['tree_rock_big', 'tree_boulders', 'tree_rock_flat'], [[-86, -96], [-34, -90], [-26, -92], [50, -112], [100, -78], [108, -80], [36, -70], [40, -74], [-124, -62], [-116, -40], [18, -40], [-40, -118]], 0.9, 1.5), ...grove(['tree_tussock'], [[-2, -56], [6, -60], [14, -54], [22, -60], [10, -48], [28, -54], [-8, -50], [34, -48], [64, -70], [72, -66], [60, -62]], 1.2, 1.9)],
  plant: [[3200, (u, v, h, rise, w) => (rise > 0.6 || Math.min(soWash[0](u, v), soWash[1](u, v)) < 6 ? null : pick(w, h > 24 && soPeaks(u, v) > 20 ? [[0.03, 'tree_scrub'], [0.02, 'tree_boulders']] : [[0.05, ['tree_saguaro', 0.8 + 6 * w]], [0.02, 'tree_opuntia'], [0.014, ['tree_ocotillo', 1.2]], [0.012, ['tree_palo_verde', 0.8]], [0.012, ['tree_organ_pipe', 1.2]], [0.05, ['tree_sage', 1.5]], [0.06, 'tree_scrub'], [0.05, 'tree_tussock'], [0.03, 'tree_boulders'], [0.02, ['tree_shrub', 0.6]]]))]],
  fly: [
    { name: 'between the saguaros and through the window in the mountain', kind: 'through', way: [[-60, -230, 40], [-30, -160, 20], [3, -107, 16], [21, -58, 15], [45, -6, 16], [71, 28, 34], [88, 77, 37], [110, 137, 39], [120, 194, 47]], room: 9 },
  ],
};

// ---- The timber trestle: a steam train on its high wooden bridge over a gorge of the young Colorado, among golden aspens.
const TR_C = [-2, -12], TR_A = 35, TR_H = 48.4, trOn = (x, dy = 0) => { const y = 153.539 - Math.sqrt(25600 - x * x) + dy, c = Math.cos(TR_A * RAD), s = Math.sin(TR_A * RAD); return [TR_C[0] + x * c - y * s, TR_C[1] + x * s + y * c, TR_A + Math.asin(x / 160) / RAD]; };   // a spot on its bent track, x metres along from its middle, and which way it runs there
const [TR0, TR1] = [trOn(-63.5), trOn(63.5)], TR_LEFT = curve([[TR0[0], TR0[1]], [TR0[0] - 24, TR0[1] - 5], [TR0[0] - 50, TR0[1] - 6], [TR0[0] - 76, TR0[1] - 2]], 5), TR_RIGHT = curve([[TR1[0], TR1[1]], [TR1[0] + 7, TR1[1] + 11], [TR1[0] + 14, TR1[1] + 22]], 5);
const TR_RIVER = [[-125, 200, 7, 20.9, 0.2], [-109, 167, 7, 20.7, 0.3], [-92, 140, 8, 20.4, 0.5], [-74, 110, 8, 20, 0.7], [-54, 76, 9, 18.6, 1], [-34, 40, 10, 16.6, 1], [-14, 8, 11, 15, 1], [2, -18, 12, 14.4, 0.5], [18, -50, 12, 14, 0.35], [28, -86, 12, 13.6, 0.35], [32, -124, 11, 13, 0.35], [30, -164, 11, 12, 0.3]];
const trRun = lineAt(curve(TR_RIVER).map(q => [q[0], q[1]])), trLay = [lineAt(TR_LEFT), lineAt(TR_RIGHT)], trPeaks = massif(91, 48, [[96, 104, 136, { g: 1.35, n: 6, a0: 0.3 }], [62, 136, 112, { g: 1.3, a0: 0.9 }], [138, 70, 112, { g: 1.35, a0: 0.2 }], [122, 128, 116, { g: 1.3 }], [150, 16, 92, { g: 1.3, a0: 0.7 }], [30, 158, 96, { g: 1.25, a0: 0.5 }], [-126, 96, 116, { g: 1.35, n: 6 }], [-100, 134, 124, { g: 1.35, a0: 0.6 }], [-154, 62, 96, { g: 1.3, a0: 0.3 }], [-60, 166, 104, { g: 1.3, a0: 0.8 }], [-158, -46, 78, { g: 1.15 }], [128, -78, 74, { g: 1.1, a0: 0.4 }], [74, 74, 82, { g: 1.5, a0: 1 }]]);
const TRESTLE = {
  id: 'trestle', pic: 'na-bridge-trestle', name: 'the timber trestle', at: [39.4, -107.6], bearing: 90, rim: [[0, 0, 165], [0, 90, 170], [-50, 30, 165], [55, 40, 165]], fade: 60, wild: 0, drain: true, water: 'milky',
  rivers: [{ n: 'the Colorado River', p: TR_RIVER }],
  top(u, v, h) {
    const d = trRun(u, v), y = mix(20.7, 12, clamp(trRun.t, 0, 1)), near = 1 - smooth(20, 62, Math.abs(((u - TR_C[0]) * Math.sin(-TR_A * RAD) + (v - TR_C[1]) * Math.cos(TR_A * RAD)))), wide = mix(32 + 5 * noise(u / 21, v / 21, 701) + 14 * smooth(40, 110, v), 60, near), n = 2.6 * noise(u / 8, v / 8, 702), ground = 47.6 + 2.2 * fbm(u / 36, v / 36, 703, 3) * smooth(6, 26, Math.min(trLay[0](u, v), trLay[1](u, v)) + (d < 60 ? 0 : 6)) - 9 * smooth(-70, -150, v);
    let q = Math.max(ground, trPeaks(u, v)); for (const l of trLay) q = mix(TR_H - 0.35, q, smooth(4, 11, l(u, v))); if (d < 90) q = Math.min(q, y + 1.6 + 1.5 * clamp((d - 7) / 10, 0, 1) + 40 * clamp((d - 15 + n) / (wide - 15), 0, 1) ** mix(1.05, 1.7, near) + 40 * smooth(wide, wide + 8, d)); return q;
  },
  look(u, v, o) { const d = trRun(u, v), p = trPeaks(u, v); o.rock = 1; o.tone = 0.9; o.snow = p > 60 ? 88 : 400; o.farm = o.wood = 0; o.biome = 'forest'; o.floor = 44; if (p < 50 && d > 60) o.rock = 0; paint(o, 'greywall'); const n = noise(u / 18, v / 18, 704); land(o, n > -0.12 ? [0.82, 0.64, 0.25] : [0.60, 0.62, 0.25], 1); if (d < 16) land(o, [0.60, 0.55, 0.47], 1); },
  falls: [{ p: [[-32, 36], [-29, 32]], w: 5, mist: 0.4 }],
  things: [
    ['trestle', ...TR_C, TR_A, { h: TR_H, sink: 0, room: 0 }], ...[-41, -29.2, -17.6, -6, 5.6, 17.2].map((x, i) => { const [u, v, t] = trOn(x); return [i ? 'coach_yellow' : 'loco_steam', u, v, t + 180, { h: TR_H, sink: 0, room: 0 }]; }),
    ['tunnel_mouth', TR1[0] + 13, TR1[1] + 21, -30, { h: TR_H, sink: 0.1, size: 1.1 }], ['tunnel_mouth', TR0[0] - 78, TR0[1] - 2, 86, { h: TR_H, sink: 0.1 }], ['tank_wood', TR0[0] - 20, TR0[1] + 7, 0], ['mine_head', 100, -18, 20],
  ],
  paths: [{ p: TR_LEFT, w: 4.4, kind: 'rail', lay: true }, { p: TR_RIGHT, w: 4.4, kind: 'rail', lay: true }, { p: curve([[96, -25], [88, -30], [80, -20], [77, 2], [74, 22], [67, 33], [TR1[0] + 5, TR1[1] + 2]], 6), w: 4, lay: true }, { p: curve([[-86, -200], [-70, -150], [-60, -116], [-66, -92], [-60, -74], [-72, -62]], 6), w: 4 }],
  trees: [
    ...grove(['tree_aspen'], [[-42, -86], [-50, -108], [84, -76], [92, -84], [98, -74], [106, -92], [112, -80], [118, -98], [104, -104], [96, -96], [60, -44], [66, -50], [-68, 0], [-74, 6], [-80, -2], [-62, 10], [-88, 10], [34, 34], [40, 40], [28, 42], [22, 48], [-56, 30], [-46, 50]], 0.85, 1.25), ...grove(['tree_oak', 'tree_oak'], [[-56, -84], [70, -70], [76, -60], [82, -88], [70, -96], [78, -108], [90, -112], [58, -60], [-90, -20], [-100, -6], [-84, 24], [48, -16], [56, -30], [70, -20], [14, 60], [-30, 74]], 0.6, 0.9), ...grove(['tree_fir'], [[-84, -78], [-90, -84], [-96, -76], [-78, -88], [-46, -122], [70, 0], [76, 6], [64, 8], [88, -118], [112, -40], [118, -34]], 0.7, 1.05), ...grove(['tree_rock_big', 'tree_boulders'], [[-94, -44], [-88, -38], [-100, -48], [-76, -108], [-82, -112], [22, -76], [8, -70], [48, -62], [34, -100]], 0.8, 1.6)],
  plant: [[4000, (u, v, h, rise, w) => { if (rise > 0.75 || trRun(u, v) < 24 && h < 44 || Math.min(trLay[0](u, v), trLay[1](u, v)) < 8) return null; const p = trPeaks(u, v), n = noise(u / 24, v / 24, 707); if (p > 74) return null; return pick(w, [[0.24 * smooth(-0.25, 0.2, n), ['tree_aspen', 0.8 + 1.6 * w]], [0.09 * smooth(0.2, -0.2, n), ['tree_oak', 0.6 + 1.2 * w]], [0.07, ['tree_fir', 0.8]], [0.05, 'tree_shrub'], [0.012, 'tree_boulders']]); }]],
  fly: [
    { name: 'through the gorge and under the trestle', kind: 'under', way: [[-147, 230, 63], [-115, 172, 36], [-71, 108, 27], [-44, 53, 22], [-2, -13, 10], [17, -48, 14], [23, -85, 14], [33, -143, 20], [33, -207, 42]], room: 9 },
  ],
};

// ---- Devils Tower: a giant stump of stone columns over the golden prairie; tents, a small river with trees along it.
const DT = [34, 16], DT_RIVER = [[-150, 96, 8, 7.4, 0], [-118, 66, 8, 7.2, 0], [-84, 44, 9, 7, 0], [-58, 20, 9, 6.8, 0], [-52, -8, 9, 6.6, 0], [-68, -32, 9, 6.4, 0], [-62, -56, 10, 6.2, 0], [-34, -66, 10, 6, 0], [-4, -66, 10, 5.8, 0], [28, -74, 10, 5.6, 0], [62, -88, 10, 5.4, 0], [98, -90, 10, 5.2, 0], [128, -72, 10, 5, 0]];
const dtRun = lineAt(curve(DT_RIVER).map(q => [q[0], q[1], q[2] / 2])), dtLake = [[[-158, 116], [-140, 122], [-126, 108], [-116, 104], [-112, 92], [-126, 84], [-140, 70], [-152, 62], [-164, 72], [-160, 92]], [[118, -86], [132, -98], [148, -94], [156, -78], [170, -66], [162, -48], [146, -52], [136, -62], [120, -66]]];
const DEVILSTOWER = {
  id: 'devilstower', pic: 'na-geo-devils-tower', name: 'the Devils Tower', at: [44.7, -105.1], bearing: 330, rim: [[0, 0, 175], [30, 40, 150]], fade: 60, wild: 0, drain: true,
  rivers: [{ n: 'the Belle Fourche River', p: DT_RIVER }], lakes: [{ n: 'a pond by the Devils Tower', ring: dtLake[0], level: 7.4 }, { n: 'a pond by the Devils Tower', ring: dtLake[1], level: 5 }],
  top(u, v, h) {
    const w = dtRun(u, v), r = Math.hypot(u - DT[0], v - DT[1]); let q = mix(h, 10 + 3 * fbm(u / 50, v / 50, 713, 3), 0.75); q = mix(Math.min(q, 7.6 + 0.10 * Math.max(0, w)), q, smooth(20, 60, w)); q = Math.max(q, 9 + 8 * smooth(84, 40, r));
    return q + 4.6 * smooth(30, 48, w) * smooth(62, 86, r) * smooth(0.10, 0.15, fbm(u / 60 + 3, v / 52, 711, 3) + 0.05 * noise(u / 11, v / 11, 712));
  },
  look(u, v, o) { const r = Math.hypot(u - DT[0], v - DT[1]); o.rock = 0; o.farm = 0; o.wood = r < 74 ? 0.8 : 0; o.biome = 'steppe'; if (r < 50) { o.rock = 0.6; o.tone = 0.8; paint(o, 'greywall'); land(o, [0.45, 0.50, 0.28], 1); } else { paint(o, 'redwall', r > 60 ? 1 : 0); land(o, noise(u / 34, v / 34, 714) > 0.25 ? [0.60, 0.68, 0.28] : [0.84, 0.72, 0.34], 1); } },
  things: [['tower_devil', ...DT, 0, { size: [1, 0.8, 1], h: 16, sink: 0, room: 0 }], ...[[-6, -47, 0], [2, -51, 40], [10, -46, 100], [2, -42, 200], [15, -53, 20]].map(([u, v, t]) => ['tipi', u, v, t])],
  paths: [{ p: curve([[-84, -210], [-60, -160], [-39, -114], [-22, -74], [-12, -50], [-22, -30], [-36, -14], [-38, 6], [-30, 30], [-34, 60], [-54, 92], [-80, 130], [-96, 190]], 6), w: 6, kind: 'road', bridge: { kind: 'timber', tone: 'hardwood' } }],
  trees: [...grove(['tree_oak'], [[-70, 32], [-62, 16], [-44, 4], [-44, -14], [-78, -26], [-58, -42], [-70, -50], [-50, -72], [-38, -58], [10, -62], [18, -80], [26, -66], [44, -90], [50, -76], [60, -80], [70, -98], [78, -84], [88, -100], [96, -82], [108, -98], [116, -76], [-92, 60], [-104, 48], [40, -108], [28, -118]], 0.6, 0.95), ...grove(['tree_fir', 'tree_pine'], [[-98, -70], [-104, -78], [-92, -80], [-110, -66], [-96, -88], [-106, -92], [-62, -92], [-76, -100], [70, -118], [78, -112], [86, -120], [64, -126], [92, -110], [-84, 6], [-90, -4], [-76, 0], [-112, -40]], 0.7, 1)],
  plant: [[3600, (u, v, h, rise, w) => { const r = Math.hypot(u - DT[0], v - DT[1]), d = dtRun(u, v); if (d < 6 || rise > 0.7) return null; if (r > 38 && r < 80) return u < 12 && v < -30 ? null : pick(w, [[0.62 * smooth(80, 58, r), [w < 0.2 ? 'tree_pine' : 'tree_fir', 0.6 + 0.6 * w]], [0.05, 'tree_boulders']]); if (r < 38) return null; const n = noise(u / 40, v / 40, 716); return pick(w, [[0.42 * smooth(0.28, 0.42, n) * smooth(80, 100, r), ['tree_fir', 0.6 + 0.8 * w]], [d < 14 ? 0.10 : 0, ['tree_oak', 0.6]], [0.012, ['tree_shrub', 0.8]], [0.01, 'tree_scrub'], [0.01, ['tree_oak', 0.5]], [0.004, 'tree_boulders']]); }]],
  fly: [
    { name: 'up round the Devils Tower', kind: 'round', way: [[-119, -201, 27], [-54, -107, 20], [30, -71, 30], [71, -53, 34], [97, -24, 35], [106, 17, 30], [94, 53, 37], [67, 77, 47], [33, 85, 35], [-2, 76, 50], [-28, 51, 54], [-38, 14, 54], [-29, -24, 66], [1, -55, 70], [47, -64, 73], [106, -40, 65], [163, 53, 69]], room: 12 },
    { name: 'over the flat top of the Devils Tower', kind: 'over', way: [[-60, -260, 66], [-30, -170, 78], [4, -70, 90], [34, 16, 90], [64, 100, 90], [90, 200, 76]], room: 12 },
  ],
};

// ---- Yellowstone: a round spring in all colours, a geyser, white terraces, and a yellow canyon with a waterfall between dark woods.
const YE_LAKE = [[-34, 98], [-20, 82], [0, 74], [22, 70], [46, 74], [66, 86], [64, 102], [40, 112], [10, 116], [-18, 112]], YE_RIVER = [[44, 78, 9, 37, 0], [46, 60, 9, 36.6, 0.1], [47, 42, 9, 36.2, 0.3], [47, 30, 9, 35.8, 0.4], [46, 20, 10, 20.8, 1], [44, 4, 10, 20.4, 0.8], [40, -16, 10, 20.2, 0.6], [30, -34, 10, 20, 0.3], [12, -36, 10, 19.8, 0], [-12, -24, 10, 19.6, 0], [-44, -14, 10, 19.4, 0], [-76, -24, 10, 19.2, 0], [-112, -40, 10, 19.1, 0], [-160, -40, 9, 18.9, 0], [-200, -30, 9, 18.8, 0], [-227, -22, 9, 18.6, 0]];
const yeRun = lineAt(curve(YE_RIVER).map(q => [q[0], q[1], q[2] / 2])), YE_FALL = [47, 24], yePeaks = massif(101, 24, [[-120, 118, 98, { g: 1.2, a0: 0.3 }], [-84, 146, 106, { g: 1.25, a0: 0.8 }], [-44, 164, 100, { g: 1.25 }], [-6, 172, 92, { g: 1.25, a0: 0.5 }], [34, 170, 100, { g: 1.25, a0: 1 }], [76, 158, 108, { g: 1.25, a0: 0.2 }], [112, 132, 112, { g: 1.25, a0: 0.7 }], [140, 96, 98, { g: 1.2 }], [-150, 84, 84, { g: 1.2, a0: 0.4 }], [152, 56, 78, { g: 1.15, a0: 0.9 }]]);
const YE_SPRING = [-28, -84], yeR = (u, v) => Math.hypot((u - YE_SPRING[0]) / 1.12, v - YE_SPRING[1]);
const yeWhite = (u, v) => Math.max(1 - Math.max(Math.abs(u + 26) / 82, Math.abs(v + 78) / 48), 1 - Math.hypot((u - 92) / 46, (v + 74) / 34)) + 0.12 * noise(u / 13, v / 13, 728), yeBare = (u, v) => yeWhite(u, v) > 0;   // the white ground round the springs
const YELLOWSTONE = {
  id: 'yellowstone', pic: 'na-geo-yellowstone', name: 'Yellowstone', at: [44.5, -110.9], bearing: 80, rim: [[0, 0, 175], [0, 70, 160]], fade: 60, wild: 0, drain: true, instead: 0,
  lakes: [{ n: 'Yellowstone Lake', ring: YE_LAKE, level: 37 }, { n: 'the Grand Prismatic Spring', ring: Array.from({ length: 16 }, (_, i) => [YE_SPRING[0] + 17 * 1.12 * Math.cos(i * 0.3927), YE_SPRING[1] + 17 * Math.sin(i * 0.3927)]), level: 23.8 }],
  rivers: [{ n: 'the Yellowstone River', p: YE_RIVER }],
  top(u, v, h) {
    const w = yeRun(u, v), high = smooth(-24, 22, v + 0.55 * (u - 30) * (u < 30 ? 1 : 0.0) + 6 * noise(u / 17, v / 17, 721)) * smooth(-40, 6, u + 0.2 * v), base = mix(mix(h, 24 + 1.2 * fbm(u / 40, v / 40, 722, 3), 0.8), 38.6 + 1.5 * noise(u / 20, v / 20, 723), high);
    let q = Math.max(base, yePeaks(u, v), 24 + dome(u, v, [86, -52, 36, 20, 11], 3), 24 + dome(u, v, [110, -48, 26, 18, 9], 3)); if (v < YE_FALL[1] && w < 40 && u > -4) { const y = 20.4 + 0.7 * Math.max(0, w - 1) * (w < 5 ? 0.3 : 0) + 24 * clamp((w - 5 + 2.6 * noise(u / 7, v / 7, 724)) / 19, 0, 1); q = Math.min(q, y + 30 * (1 - smooth(-60, -30, v))); }
    return q;
  },
  look(u, v, o) { const p = yePeaks(u, v), r = yeR(u, v); o.rock = 1; o.tone = 0.8; o.snow = p > 40 ? 70 : 400; o.farm = 0; o.wood = 0.5; o.biome = 'forest'; paint(o, 'greywall'); land(o, [0.44, 0.52, 0.25], 0.9); const k = yeWhite(u, v); if (k > -0.05) { o.rock = 0; o.wood = 0; land(o, [0.80, 0.70, 0.52], 1); paint(o, 'spring', smooth(-0.05, 0.12, k)); if (r < 24) { o.water = 'spring'; o.w = 1; } } else if (yeRun(u, v) < 40 && v < 34 && v > -44 && u > 8) { o.rock = 1; o.tone = 0; o.snow = 400; paint(o, 'cliff'); land(o, [0.78, 0.66, 0.34], 0.8); } else if (p < 26 && noise(u / 34, v / 34, 727) < -0.3) land(o, [0.80, 0.70, 0.34], 1); },
  falls: [{ lip: [[42.5, 27], [47, 26.4], [51.5, 27]], back: 5, ahead: 9, mist: 0.8 }, { steam: [-34, -50], h: 42, size: 2.6, w: 1.2 }, { steam: [-34, -50], h: 28, size: 1.8, w: 0.8 }, { steam: [-28, -84], h: 10, size: 1.4, w: 9 }],
  things: [['geyser_cone', -34, -50, 0], ['lodge_old', 16, -62, -14, { size: 0.85 }], ['terrace_white', 82, -78, 8, { size: 1.15, sink: 0.4 }], ['terrace_white', 104, -66, -16, { size: 0.8, sink: 0.4 }], ...along(curve([[-58, -52], [-52, -36], [-34, -32], [-16, -38], [-10, -52], [-20, -62], [-40, -63]], 3, true), 9.8, 4).map(([u, v, t]) => ['walk_deck', u, v, t, { size: [1, 0.7, 1.1], sink: -0.5, room: 0 }])],
  trees: [...grove(['tree_fir', 'tree_fir', 'tree_pine'], [[-82, -100], [-88, -94], [-76, -106], [-92, -104], [-70, -112], [-96, -88], [28, -112], [36, -108], [44, -114], [52, -108], [58, -116], [34, -92], [40, -84], [46, -92], [64, -108], [102, -106], [110, -100], [96, -112], [20, -42], [26, -48], [60, -56], [-100, -76], [118, -92], [-60, -114]], 0.7, 1.1)],
  plant: [[3000, (u, v, h, rise, w) => { if (rise > 0.8 || yeRun(u, v) < 7 || yeBare(u, v)) return null; const p = yePeaks(u, v); if (p > 62) return null; const n = noise(u / 34, v / 34, 727); return pick(w, [[0.62 * smooth(-0.30, 0.02, n), [w < 0.12 ? 'tree_pine' : 'tree_fir', 0.6 + 0.7 * w]], [0.02, 'tree_shrub']]); }]],
  fly: [
    { name: 'over the coloured spring and up the yellow canyon over the waterfall', kind: 'over', way: [[-90, -230, 50], [-57, -159, 24], [-12, -110, 26], [29, -71, 28], [44, -35, 18], [44, 1, 25], [47, 34, 17], [39, 84, 27], [22, 128, 39], [6, 195, 60]], room: 10 },
    { name: 'round the geyser', kind: 'round', way: [[82, -222, 45], [67, -152, 20], [22, -118, 32], [-58, -119, 31], [-103, -86, 34], [-111, -31, 26], [-73, 18, 23], [-10, 24, 22], [48, -28, 25], [58, -107, 34], [64, -189, 50]], room: 12 },
  ],
};

// ---- Las Vegas: one bright boulevard of palaces in the desert.
const gridOf = ([u0, v0], turn) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD), a = (u, v) => (u - u0) * c + (v - v0) * s, b = (u, v) => -(u - u0) * s + (v - v0) * c; return { a, b, to: (x, y) => [u0 + x * c - y * s, v0 + x * s + y * c], in: (u, v) => Math.abs(a(u, v) + 14) < 78 && b(u, v) > -98 && b(u, v) < 108 }; };
const LV = gridOf([-10, -13], 45), LV_STREETS = [['main', -14, -110, -14, 112], ['major', -74, -84, -74, 106], ['major', 46, -84, 46, 106], ['major', -78, -80, 50, -80], ['minor', -78, -20, -10, -20], ['minor', -18, -30, 50, -30], ['major', -78, 55, 50, 55], ['major', -78, 104, 50, 104]].map(([cls, a, b, c, d], i) => ({ cls, p: [LV.to(a, b), LV.to(c, d)], open: i === 0 }));   // a: towards the back right, b: along the boulevard to the back left
const LV_PALMS = [...Array.from({ length: 22 }, (_, i) => -76 + 8.2 * i).flatMap(b => [-1, 1].map((s, k) => ['tree_fan_palm', ...LV.to(-14 + s * 7.6, b + 3 * k), 0.55 + 0.12 * ((b * 7 + k) % 3)])), ...[[-20, 12], [-20, 26], [-20, 40], [-62, 20], [-60, 46], [-30, -26], [-52, -26], [-24, -72], [-60, -72], [-10, -44], [-8, -70], [24, -40], [38, -72], [16, 8], [16, -26], [-8, 8], [22, 56 - 6], [-4, 50], [38, 48], [-26, 62], [-54, 62], [14, 62], [-50, -92], [-10, -92], [26, -92], [58, -54], [58, 0], [-76, -92]].map(([a, b], i) => ['tree_fan_palm', ...LV.to(a, b), 0.5 + 0.08 * (i % 4)])];
const LASVEGAS = {
  id: 'lasvegas', pic: 'na-las-vegas', name: 'Las Vegas', at: [36.7, -116.2], bearing: 50, rim: [[-28, 0, 146], [-42, 40, 158]], fade: 60, wild: 0, instead: 300,
  land(u, v, h) { return mix(h, 8.6, flat(u, v, [[-10, -13, 96, 46], [-60, 34, 66, 44]])); },
  look(u, v, o) { o.farm = o.wood = 0; o.biome = 'desert'; land(o, [0.86, 0.71, 0.40], 1); },
  city: { at: LV.to(-14, 10), size: 1.6, pattern: 'city', style: 'veg', seed: 21, turn: 45, streets: LV_STREETS, houses: false, door: LV.to(-14, -110), areas: [], slots: [] },
  build({ set, r }) {
    const at = (kind, a, b, turn = 0, o) => set(kind, ...LV.to(a, b), 45 + turn, o), T = ['#e8a58c', '#8fcabb', '#e9c98f', '#d98f7c', '#a9d0cf', '#efd9b4'], H = ['veg_house_a', 'veg_house_b', 'veg_house_c']; let n = 0;
    at('veg_pyramid', -46, 34); at('veg_eiffel', -31, 2); at('veg_castle', -44, -50, -45); at('veg_ball', 10, -55); at('ferris', 34, -58, 90, { room: 0 }); at('veg_fountain', 3, -10, 90, { sink: 0.1 }); at('ba_hotel', 30, -10, 90, { size: 1 }); at('hav_hotel', 32, 18, 90);
    at('veg_gold', 14, 40, 90); at('veg_copper', 6, 20, 90, { size: 0.9 }); at('veg_needle', 4, 70); at('scl_tower_a', 28, 70); at('lax_tower_d', 8, 92); at('mia_tower_c', 32, 92, 0, { size: 0.9 }); at('hav_hotel', -44, 72, 180); at('ba_hotel', -34, 93, 180, { size: 1.1 }); at('ba_hotel', -58, 93, 180, { size: 1.1 });
    const row = (a0, b0, a1, b1, turn) => { const l = Math.hypot(a1 - a0, b1 - b0), k = Math.max(1, Math.floor(l / 12.4)); for (let i = 0; i <= k; i++, n++) at(H[n % 3], a0 + (a1 - a0) * i / k, b0 + (b1 - b0) * i / k, turn, { tint: T[(n * 5) % 6], room: 1 }); };
    row(-66, -88, -24, -88, 0); row(-4, -88, 40, -88, 0); row(-82, -72, -82, -28, -90); row(-66, -70, -66, -30, 90); row(-82, -10, -82, 48, -90); row(-66, -12, -52, -12, 180); row(54, -72, 54, -36, 90); row(54, -20, 54, 40, 90); row(-66, 62, -66, 74, 90); row(-82, 64, -82, 96, -90);
  },
  trees: LV_PALMS,
  plant: [[1500, (u, v, h, rise, w) => (rise > 0.5 || LV.in(u, v) ? null : pick(w, [...DRY(0.9), [0.016, ['tree_saguaro', 0.8]], [0.02, ['tree_shrub', 0.7]]]))]],
  fly: [
    { name: 'over the fountains and between the palaces', kind: 'between', way: [[135, -137, 55], [80, -114, 34], [33, -78, 29], [6, -49, 26], [-22, -20, 29], [-49, 6, 27], [-73, 31, 30], [-109, 66, 40], [-145, 118, 61]], room: 11 },
    { name: 'round the needle and the golden tower', kind: 'round', way: [[8, -157, 63], [-23, -99, 51], [-72, -53, 41], [-111, 0, 52], [-109, 56, 54], [-74, 94, 46], [-24, 100, 55], [21, 71, 56], [47, 13, 51], [91, -52, 49], [131, -117, 54]], room: 12 },
  ],
};
const RAW = [GRANDCANYON, HORSESHOE, MONUMENT, ARCHES, BRYCE, ROUTE66, WESTERNTOWN, SONORA, TRESTLE, DEVILSTOWER, YELLOWSTONE, LASVEGAS, HOOVERDAM];
export default RAW;
