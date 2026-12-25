// Famous mountains: Fitz Roy, Torres del Paine, the Perito Moreno glacier, Aconcagua, Machu Picchu, the Angel Falls, Cotopaxi, Titicaca, the Atacama.
// (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { along, clamp, curve, fbm, lineAt, mix, noise, ringAt, smooth, table } from './shape.js';
import { Net, Relief } from '../ridges.js';

// ---- Tools for rock.
const RAD = Math.PI / 180, rnd = (i, s) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(s | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
const fold = (x, s) => { const i = Math.floor(x), f = x - i; return rnd(i, s) * (1 - f) + rnd(i + 1, s) * f; };   // −1 … 1 along a line, in straight pieces: folds with sharp edges
// A tower or tooth of rock, cut like a crystal: at every spot the lowest of its flat faces. faces: [which way it looks (degrees, 0 right, 90 ahead, 270 at the viewer), metres from the middle
// to its upper edge, metres it falls per metre]. crack: how deep the upright folds in its walls are (m), wide: how far apart; tip: how steep its point is.
function gem([a, b, top], faces, { crack = 1.6, wide = 7, tip = 1.3, seed = 1 } = {}) {
  const F = faces.map(([t, r, m], i) => [Math.cos(t * RAD), Math.sin(t * RAD), r, m, seed * 31 + i]), a0 = rnd(seed, 5) * 40;
  for (const [t, k] of [[a0, 0.8], [a0 + 95, 1.3], [a0 + 180, 1.1], [a0 + 265, 0.9]]) F.push([Math.cos(t * RAD), Math.sin(t * RAD), 0, tip * k, seed * 31 + F.length]);
  return (u, v) => { const x = u - a, y = v - b; let h = top; for (const [c, s, r, m, k] of F) { const q = top - (x * c + y * s - r + (crack ? crack * fold((y * c - x * s) / wide, k) : 0)) * m; if (q < h) h = q; } return h; };
}
const most = (...L) => (u, v) => { let h = -99; for (const f of L) { const q = f(u, v); if (q > h) h = q; } return h; };
// Mountains from crest lines (ridges.js): draw(net) puts them in, floor: the height of the ground they stand on.
function range(seed, floor, draw, cell = 14) { const net = new Net(seed, () => floor); draw(net); const r = new Relief(net.segs, () => floor - 6, cell, net.tris); return (u, v) => r.at(u, v); }
// A volcano: [u, v, radius, height], a cone that steepens toward its top, n gullies, flat: how much of its tip is missing (0 … 1), dent: how deep its crater is (m).
const cone = ([a, b, r, H], { n = 9, seed = 1, flat = 0.1, dent = 0, pow = 1.3, gully = 0.16 } = {}) => (u, v) => {
  const x = u - a, y = v - b, d = Math.hypot(x, y) / r; if (d > 1.2) return -99; const t = Math.atan2(y, x), g = Math.abs(((t / 6.283 * n + 0.3 * noise(d * 3, t * 1.4, seed) + 100) % 1) * 2 - 1), k = Math.max(0, 1 - d), e = 1 - flat, s = k ** pow;
  return H * (s < e ? s * (1 - gully * g * smooth(0, 0.25, k) * smooth(e, e * 0.72, s)) : e - dent / H * smooth(e, e + 0.35 * flat, s)) + 3.5 * fbm(x / 22, y / 22, seed + 3, 3) * smooth(0, 0.16, k) * smooth(e, e * 0.8, s);
};
const dist = (u, v, a, b) => Math.hypot(u - a, v - b);

// ---- Mount Fitz Roy: one golden tooth with needles beside it, the ice needle of Cerro Torre, a round blue lake under them, red beech woods, El Chaltén.
const FITZ = (() => {
  const towers = most(
    gem([4, 140, 168], [[262, 5, 5.2], [292, 12, 3.4], [328, 9, 3.0], [8, 11, 2.7], [55, 8, 3.2], [100, 8, 3.4], [168, 14, 3.6], [205, 14, 5.4], [238, 10, 4.4]], { crack: 2.4, wide: 9, tip: 0.9, seed: 3 }),
    gem([31, 140, 140], [[270, 5, 5], [0, 4, 4.4], [90, 6, 4], [180, 12, 2]], { seed: 4 }), gem([-24, 136, 128], [[262, 5, 4], [320, 6, 4], [90, 8, 3], [180, 5, 2.6], [220, 4, 4]], { seed: 24 }),
    gem([-66, 132, 141], [[262, 4, 4.4], [310, 3, 3.6], [5, 2, 3.6], [90, 6, 3.4], [180, 4, 4.6], [220, 4, 4.6]], { crack: 2, seed: 5 }),
    gem([-50, 138, 126], [[270, 3, 5], [0, 5, 4], [90, 6, 3], [180, 3, 5]], { seed: 6 }), gem([-38, 140, 121], [[270, 3, 5], [0, 5, 4], [90, 6, 3], [180, 3, 5]], { seed: 7 }),
    gem([60, 142, 116], [[270, 4, 4], [0, 4, 4], [90, 6, 3], [180, 4, 4]], { seed: 8 }), gem([78, 146, 132], [[262, 4, 4], [300, 6, 4], [0, 6, 4], [90, 6, 3], [180, 4, 4]], { seed: 9 }),
    gem([93, 146, 124], [[270, 3, 4], [0, 5, 4], [90, 6, 3], [180, 4, 4]], { seed: 10 }), gem([111, 148, 121], [[270, 4, 4], [0, 4, 3], [90, 6, 3], [180, 5, 4]], { seed: 11 }), gem([127, 150, 110], [[270, 4, 4], [350, 6, 2], [90, 6, 3], [180, 4, 4]], { seed: 12 }),
  ), torre = most(
    gem([-140, 140, 149], [[268, 3, 5], [320, 3, 4.6], [10, 3, 4.8], [90, 4, 4], [180, 4, 4.4], [225, 4, 4.8]], { crack: 1.6, wide: 7, tip: 2.4, seed: 13 }),
    gem([-118, 142, 126], [[270, 3, 4.4], [0, 3, 4.4], [90, 5, 4], [180, 4, 4.4]], { tip: 2, seed: 14 }), gem([-101, 140, 120], [[270, 3, 4.4], [0, 4, 4], [90, 5, 4], [180, 3, 4.4]], { tip: 2, seed: 15 }), gem([-86, 140, 112], [[270, 3, 4], [0, 3, 4], [90, 5, 3], [180, 4, 4]], { tip: 2, seed: 16 }),
  ), wall = range(21, 74, n => {   // the crest behind, and the grey shelf the towers stand on, with snow in its gullies
    n.ridge([[-250, 176, 104], [-226, 180, 126], [-204, 174, 136], [-184, 178, 128], [-162, 166, 114], [-128, 152, 104], [-100, 154, 98], [-66, 150, 104], [-30, 154, 108], [10, 160, 112], [50, 156, 104], [90, 160, 104], [128, 162, 96], [158, 170, 78]], { face: 1.5, gap: [16, 28], tip: 3, flare: 0 });
    for (const [a, b, z, c, d, y] of [[-134, 134, 106, -128, 96, 74], [-104, 134, 98, -96, 98, 72], [-64, 128, 108, -58, 92, 76], [-34, 130, 104, -40, 96, 74], [8, 128, 110, 14, 92, 78], [34, 132, 108, 42, 98, 76], [66, 136, 102, 72, 98, 72], [100, 140, 98, 104, 104, 70], [130, 146, 90, 138, 112, 66]]) n.seg([a, b, z], [c, d, y], 1.5, 1.5, 2.6);
  }, 12), stones = range(22, 34, n => {
    n.pyramid(-150, 26, 86, { n: 5, g: 1.8, a0: 0.4 }); n.pyramid(-128, 34, 70, { n: 4, g: 1.9, a0: 1.1 }); n.pyramid(-80, 58, 88, { n: 5, g: 1.6, a0: 0.2 }); n.pyramid(58, 66, 90, { n: 5, g: 1.5, a0: 0.7 });
    n.pyramid(140, 116, 112, { n: 6, g: 1.25, a0: 0.3 }); n.pyramid(196, 150, 88, { n: 5, g: 1.3, a0: 0.9 }); n.pyramid(204, 90, 82, { n: 5, g: 1.2, a0: 0.1 }); n.pyramid(90, 2, 66, { n: 4, g: 2.0, a0: 0.5 });
  });
  const LAKE = [-16, 32], lake = (u, v) => Math.hypot((u - LAKE[0]) / 1.35, v - LAKE[1]);
  const RUN = [[-10, 16, 5, 51.8, 1], [-6, 6, 6, 45, 1], [4, -8, 6, 37, 1], [18, -20, 7, 34.4, 0.3], [40, -28, 8, 34, 0.1], [66, -34, 8, 33.7, 0.1], [92, -46, 9, 33.4, 0.1], [116, -60, 9, 33.1, 0], [124, -66, 9, 32.9, 0]], run = lineAt(RUN.map(q => [q[0], q[1], q[2] / 2]));
  const ground = (u, v) => {
    const f = 1.4 * fbm(u / 34, v / 34, 61, 3), left = smooth(-22, -84, u) * smooth(-130, -40, v);
    let h = 35 + f + 24 * left * (1 - 0.3 * smooth(-60, -120, v)) + smooth(30, 110, u) * smooth(-20, 60, v) * (18 + 7 * noise(u / 38, v / 38, 62)) + 8 * smooth(-10, 50, v) * smooth(20, -20, u);
    h = mix(h, Math.max(h, 52), smooth(70, 40, Math.abs(u - LAKE[0]) * 0.9 + 14 * smooth(20, -30, v)) * smooth(-14, 8, v));
    h += 8 * (1 - smooth(0, 10, Math.abs(lake(u, v) - 31))) * smooth(-10, 30, v + 0.5 * Math.abs(u - LAKE[0])) * (0.8 + 0.5 * noise(u / 9, v / 9, 63));   // the moraine round the lake
    const w = smooth(50, 76, v) * smooth(190, 130, Math.abs(u + 40)); return mix(h, 55 + 14 * smooth(56, 104, v) + 14 * smooth(106, 124, v + 9 * noise(u / 13, 3, 65)) + 2.4 * fbm(u / 15, v / 15, 64, 2), w);
  };
  const parts = (u, v) => ({ g: ground(u, v), t: towers(u, v), c: torre(u, v), w: wall(u, v), s: stones(u, v) }), top = q => Math.max(q.g, q.t, q.c, q.w, q.s);
  // The red beech woods: thick on the ridge on the left and under the lake, in patches on the golden hills, none in the village or on the grey stone.
  const wood = (u, v) => { const n = noise(u / 26, v / 26, 66) + 0.5 * noise(u / 11, v / 11, 67); let k = smooth(-6, -60, u) * 0.75 + smooth(-44, -8, v) * smooth(80, 40, v) * 0.7 - 0.35 + 0.75 * n; k -= 1.2 * smooth(54, 42, lake(u, v)) + 1.3 * smooth(26, 10, run(u, v)) * smooth(-14, -30, v) + 1.4 * smooth(52, 36, Math.hypot((u - 56) / 1.25, v + 68)) + smooth(62, 78, v) * 2; return k; };
  const HOUSES = [[26, -58, 10], [36, -52, -20], [46, -56, 30], [30, -68, 0], [42, -68, 15], [54, -62, -10], [64, -58, 20], [56, -74, 5], [68, -70, -30], [76, -62, 10], [44, -80, 10], [32, -80, -15], [84, -72, 25], [70, -82, 0], [110, -84, 20], [18, -70, 30]];
  return {
    id: 'fitzroy', pic: 'sa-geo-fitzroy', name: 'Mount Fitz Roy', at: [-49.402, -74.742], bearing: 233, rim: [[0, -30, 190], [-70, 120, 132], [78, 110, 130]], fade: 52, fly: [{ name: 'Between Cerro Torre and Fitz Roy', kind: 'between', way: [[-50, -170, 38.5], [-72, -60, 38.3], [-92, 40, 51.3], [-93, 140, 37.3], [-90, 205, 65.9]], room: 10 }, { name: 'Over the Laguna de los Tres', kind: 'over', way: [[-70, -150, 33], [-64, -50, 31.6], [-56, 28, 37.2], [-28, 82, 43.9], [28, 106, 39.7], [88, 82, 45.1], [116, 26, 47], [112, -32, 38], [90, -84, 34], [50, -128, 32]], room: 10 }], wild: 0, water: 'deep',
    top(u, v) { return top(parts(u, v)); },
    paths: [{ p: [[22, -72], [34, -61], [54, -56], [74, -57], [90, -66], [84, -78], [62, -80], [40, -80], [26, -78], [22, -72]], w: 3.4, kind: 'dirt' }, { p: [[54, -56], [56, -42], [58, -22], [40, -8], [30, 2]], w: 3.4, kind: 'dirt' }],
    lakes: [{ n: 'Lago del Desierto', level: 32.8, ring: [[112, -62], [124, -55], [142, -58], [150, -70], [140, -84], [120, -84], [110, -74]] }, { n: 'Laguna de los Tres', level: 52, ring: [[-54, 34], [-46, 22], [-30, 15], [-10, 14], [10, 20], [20, 32], [12, 45], [-8, 51], [-30, 52], [-46, 46]] }],
    rivers: [{ n: 'the Río Fitz Roy', p: RUN }],
    look(u, v, o) {
      const q = parts(u, v), h = top(q), n = noise(u / 9, v / 9, 71); o.farm = 0; o.wood = 0; o.floor = 34; o.biome = 'steppe'; o.snow = 400; o.rock = 0; o.col = [0.80, 0.66, 0.32]; o.c = 0.9; o.wild = 0;
      if (q.t >= h) { o.rock = 1; o.style = 'granite'; o.s = 1; if (h < 104 + 10 * n) o.snow = 86; } else if (q.c >= h) { o.rock = 1; o.style = 'granite'; o.s = 1; o.snow = h > 138 ? 104 : 118; } else if (q.w >= h) { o.rock = 1; o.style = 'greywall'; o.s = 1; o.snow = 74 + 16 * n; }
      else if (q.s >= h) { o.rock = 1; o.tone = 1; o.style = 'greywall'; o.s = 1; o.col = [0.62, 0.42, 0.22]; } else if (v > 60 && h > 56 && Math.abs(u + 40) < 170) { o.rock = 1; o.snow = 56 + 26 * noise(u / 16, v / 11, 72); o.tone = 1; o.style = 'greywall'; o.s = 1; }
      else if (lake(u, v) < 44 && v > 0) { o.style = 'gravel'; o.s = 0.8; o.col = [0.62, 0.58, 0.52]; o.c = 1; } else { const k = smooth(0.05, 0.35, wood(u, v)); o.col = [mix(0.82, 0.60, k), mix(0.68, 0.33, k), mix(0.33, 0.15, k)]; o.c = 1; }
    },
    plant: [[9000, (u, v, h, rise, w) => { if (rise > 0.8 || v > 96 && h > 60) return null; const k = wood(u, v); return k > 0.25 ? [w < 0.90 ? 'tree_lenga_red' : w < 0.95 ? 'tree_lenga' : 'tree_pine', 0.75 + 0.5 * ((w * 97) % 1)] : k > 0.0 && w < 0.22 ? [w < 0.14 ? 'tree_lenga_red' : 'tree_pine', 0.9] : w > 0.86 && k < 0 && lake(u, v) > 46 ? ['tree_tussock', 0.9] : w > 0.835 && w < 0.85 ? 'tree_boulders' : null; }]],
    trees: [[-118, -92, 1.5], [-92, -112, 1.4], [-60, -84, 1.3], [-34, -100, 1.25], [96, -98, 1.3], [66, -108, 1.2], [128, -60, 1.1]].map(([u, v, s], i) => ['tree_lenga_red', u, v, s, i * 50]),
    things: HOUSES.map(([u, v, a], i) => [`pat_house_${'abcd'[i % 4]}`, u, v, a, { size: 0.74, tint: ['#e8e2d2', '#e0b060', '#f0ead8', '#8fb8a0', '#e8e2d2', '#c98a6a'][i % 6] }]),
  };
})();
// ---- Torres del Paine: three granite towers, the two-coloured horns (Cuernos) beside them, a glacier and a turquoise lake with the red-roofed hotel on its island.
const TORRES = (() => {
  const LAKE = 12.4, towers = most(
    gem([-157, 176, 140], [[270, 9, 7], [315, 9, 7], [0, 8, 3.2], [45, 8, 7], [90, 9, 6], [180, 7, 5.5], [225, 8, 6.5]], { crack: 1.8, wide: 8, tip: 1.2, seed: 41 }),
    gem([-108, 172, 156], [[270, 11, 10], [315, 12, 9], [0, 10, 9], [45, 11, 9], [90, 11, 8], [135, 11, 8], [180, 10, 8], [225, 11, 9]], { crack: 1.8, wide: 8, tip: 1.0, seed: 42 }),
    gem([-72, 178, 138], [[270, 10, 9], [315, 11, 9], [0, 10, 9], [90, 10, 8], [180, 10, 8], [225, 11, 9]], { crack: 1.8, wide: 8, tip: 0.9, seed: 43 }),
  ), snowy = range(44, 62, n => {   // the snowy shoulders the towers stand on
    n.ridge([[-262, 170, 104], [-236, 176, 112], [-212, 172, 100], [-186, 178, 104], [-150, 178, 106], [-108, 178, 104], [-72, 180, 102], [-36, 184, 100]], { face: 1.0, gap: [18, 34], tip: 3, flare: 0 });
    n.pyramid(-196, 138, 88, { n: 5, g: 1.4 }); n.pyramid(-104, 128, 86, { n: 5, g: 1.4 }); n.pyramid(-84, 134, 90, { n: 5, g: 1.5 });
  }), horns = most(
    gem([-36, 178, 134], [[270, 14, 7], [315, 13, 6], [0, 10, 5], [90, 12, 6], [180, 15, 7], [225, 14, 6]], { crack: 1.6, wide: 8, tip: 1.0, seed: 45 }),   // the square block on the left
    gem([4, 158, 148], [[262, 4, 2.0], [292, 9, 3.6], [326, 7, 3.2], [8, 5, 2.6], [90, 8, 3], [172, 8, 2.6], [208, 9, 3.2], [240, 8, 3.2]], { crack: 1.8, wide: 8, tip: 2.6, seed: 46 }),
    gem([62, 176, 140], [[262, 5, 2.2], [292, 9, 3.4], [330, 7, 3], [8, 7, 2.4], [90, 8, 3], [172, 8, 4], [215, 8, 4]], { crack: 1.6, wide: 8, tip: 1.8, seed: 47 }),
  ), paine = range(48, 14, n => {   // the wide dark foot of the horns, and the snowy mountain on the right
    n.peak([4, 156, 122], [[-96, 122, 12], [-52, 78, 12], [-14, 66, 12], [30, 68, 12], [62, 84, 12], [70, 130, 30], [30, 214, 30], [-40, 206, 40]], { fold: 0.05, horn: 0.34, strip: 18 });
    n.peak([62, 174, 108], [[30, 96, 12], [66, 88, 12], [98, 100, 12], [120, 150, 24], [80, 224, 30], [36, 214, 34]], { fold: 0.05, horn: 0.3, strip: 16 });
    n.ridge([[84, 182, 104], [100, 186, 118], [118, 184, 124], [138, 188, 122], [156, 184, 112], [180, 180, 86], [214, 172, 52], [246, 162, 24]], { face: 1.15, gap: [18, 30], tip: 3, flare: 0.35, slabs: 0.6 });
    n.pyramid(96, 128, 86, { n: 5, g: 1.35 }); n.pyramid(116, 140, 82, { n: 5, g: 1.3 });
  });
  const ICE = [[-250, 214, 26], [-216, 164, 30], [-190, 124, 30], [-166, 92, 28], [-142, 62, 28], [-120, 34, 27], [-112, 14, 26]], ice = lineAt(ICE), RING = [[-160, 34], [-152, 12], [-136, -22], [-112, -38], [-84, -40], [-58, -46], [-34, -58], [-12, -78], [14, -86], [42, -80], [66, -66], [88, -48], [104, -26], [120, -2], [128, 24], [122, 44], [112, 58], [92, 62], [66, 62], [40, 58], [10, 56], [-20, 54], [-48, 60], [-74, 66], [-88, 54], [-92, 36], [-104, 26], [-122, 22], [-142, 28]];
  const lake = ringAt(RING), ISLE = [64, -18], ISLE2 = [18, 38];
  const iceTop = (u, v) => { const d = ice(u, v) + 5 * noise(u / 21, v / 21, 81), k = ice.t; if (d > 4 || lake(u, v) < 0) return -99; const along0 = 27 + 50 * smooth(0.9, 0.1, k);
    return Math.min(along0 + 2.6 * fold(ice.t * 34 + 1.4 * noise(u / 17, v / 17, 82), 7) + 1.5 * fold((u + v) / 6, 8), along0 - 1.3 * Math.max(0, d + 5)); };
  const ground = (u, v) => {
    const l = lake(u, v), f = fbm(u / 36, v / 36, 83, 3), near = smooth(-30, -110, v);
    let h = LAKE + 0.6 + 0.30 * Math.max(0, Math.min(l, 60)) * (0.75 + 0.5 * f) + 3 * f * smooth(4, 30, l) + 10 * smooth(100, 190, u) * smooth(6, 60, l) + 9 * smooth(-60, -150, u) * smooth(20, -60, v) * smooth(4, 40, l);
    h = Math.max(h, LAKE + 0.5 + 9 * smooth(-150, -196, u) * smooth(90, 30, v)); return h + near * 2 * noise(u / 16, v / 16, 84);
  };
  const isle = (u, v) => Math.max(6.5 * (1 - (dist(u / 1.25, v, ISLE[0] / 1.25, ISLE[1]) / 17) ** 2), 13 * (1 - (dist(u / 2.2, v, ISLE2[0] / 2.2, ISLE2[1]) / 19) ** 2) * (0.8 + 0.3 * noise(u / 11, v / 11, 85)));
  const parts = (u, v) => ({ g: Math.max(ground(u, v), LAKE + isle(u, v)), t: towers(u, v), h: horns(u, v), s: snowy(u, v), p: paine(u, v), i: iceTop(u, v) }), top = q => Math.max(q.g, q.t, q.h, q.s, q.p, q.i);
  return {
    id: 'torres', pic: 'sa-geo-torres', name: 'Torres del Paine', at: [-52.534, -74.419], bearing: 228, rim: [[0, -30, 187], [-100, 110, 152], [84, 110, 132]], fade: 52, fly: [{ name: 'Between the towers', kind: 'between', way: [[-50, -140, 38.4], [-94, -30, 73.6], [-124, 70, 82.8], [-134, 176, 27.9], [-134, 250, 130]], room: 10 }, { name: 'Past the hotel island', kind: 'between', way: [[-70, -150, 35.3], [-28, -84, 19.5], [4, -36, 13.6], [46, 2, 12.6], [100, 14, 17.6], [156, 8, 43.1], [214, 0, 63.6]], room: 10 }], wild: 0, cap: 124, water: 'turquoise',
    top(u, v) { return top(parts(u, v)); },
    lakes: [{ n: 'Lake Nordenskjöld', level: LAKE, ring: RING, isles: [[ISLE[0], ISLE[1], 17], [ISLE[0] - 8, ISLE[1] + 1, 14], [ISLE[0] + 8, ISLE[1], 14], [ISLE2[0], ISLE2[1], 15], [ISLE2[0] - 20, ISLE2[1] - 3, 13], [ISLE2[0] + 22, ISLE2[1] + 2, 12]] }],
    look(u, v, o) {
      const q = parts(u, v), h = top(q), n = noise(u / 9, v / 9, 71); o.farm = 0; o.wood = 0; o.floor = LAKE; o.biome = 'steppe'; o.snow = 400; o.rock = 0; o.col = [0.74, 0.66, 0.34]; o.c = 0.85; o.wild = 0;
      if (q.i >= h || ice(u, v) < 9 && lake(u, v) > -9 && lake(u, v) < 6) { o.style = 'glacier'; o.s = 1; o.biome = 'snow'; o.col = [0.86, 0.93, 0.96]; o.c = 1; return; }
      if (q.t >= h) { o.rock = 1; o.style = 'rose'; o.s = 1; o.snow = 400; } else if (q.h >= h) { o.rock = 1; o.style = 'torres'; o.s = 1; o.snow = 150; } else if (q.s >= h) { o.rock = 1; o.style = 'rose'; o.s = 1; o.snow = 62 + 8 * n; }
      else if (q.p >= h) { o.rock = 1; o.style = 'greywall'; o.s = smooth(30, 46, h + 8 * n); o.tone = 1; o.snow = u > 74 ? 92 : 112; o.col = [0.32, 0.46, 0.22]; if (h < 44) { o.rock = 0.6; o.wood = 0.6; } }
    },
    plant: [[7500, (u, v, h, rise, w) => { const l = lake(u, v), q = noise(u / 24, v / 24, 87); if (rise > 0.75 || h > 60 || ice(u, v) < 8) return null; if (l < 0) return dist(u, v, ISLE[0], ISLE[1]) < 14 && dist(u, v, ISLE[0], ISLE[1]) > 9 && w < 0.5 ? ['tree_pine', 0.5] : w < 0.12 ? ['tree_scrub', 0.9] : null;
      const left = smooth(20, -60, u) * smooth(20, -40, v); if (l > 4 && q * 0.5 + 0.5 * left > 0.22 && w < 0.34) return ['tree_flag', 0.9 + 1.2 * w]; if (u > 60 && l > 5 && q > 0.25 && w < 0.16) return ['tree_pine', 0.7 + w * 2]; if (w > 0.72 && l > 3) return ['tree_tussock', 0.7 + 0.5 * w]; if (w > 0.7 && l > 5) return ['tree_scrub', 1]; return w > 0.69 && l > 2 ? 'tree_boulders' : null; }]],
    trees: [...[[50, -12, 0.55], [54, -24, 0.6], [59, -8, 0.5], [71, -7, 0.55], [78, -14, 0.5], [76, -25, 0.55], [66, -29, 0.5]].map(([u, v, s]) => ['tree_pine', u, v, s, u * 9]), ...[[-44, -112], [-37, -118], [-50, -119], [-10, -104], [-4, -109], [66, -112], [72, -117], [61, -118], [-86, -96], [-80, -101], [-20, -116], [-16, -121], [44, -108], [50, -113], [-62, -122], [30, -120]].map(([u, v], i) => ['tree_ceibo', u, v, 0.55 + 0.1 * (i % 3), i * 40]), ...[[-70, -104, 1.7], [-58, -94, 1.6], [-84, -84, 1.5], [-100, -100, 1.6], [-46, -86, 1.4]].map(([u, v, s]) => ['tree_flag', u, v, s, 0])],
    build({ set, r }) { for (const [u, v, s] of [[-124, 8, 0.7], [-110, -2, 0.5], [-134, -4, 0.45], [-98, 12, 0.4], [-118, -16, 0.35], [-84, -6, 0.3], [-140, 10, 0.4], [-104, -22, 0.25]]) set('ice', u, v, r() * 360, { size: [s, s * 0.7, s], h: LAKE - 0.6, sink: 0, room: 0 }); },
    things: [['hotel_island', ISLE[0], ISLE[1], 10, { size: 0.72, sink: 0.1 }], ['foot_bridge', ISLE[0] + 31, ISLE[1] - 8, -16, { h: LAKE - 0.1, sink: 0 }]],
  };
})();
// ---- The Perito Moreno glacier: a river of ice from the mountains that ends as a long blue wall in a turquoise lake; an ice arch reaches over to a green peninsula. Behind it the open sea.
const PERITO = (() => {
  const LAKE = 13.9, RING = [[-196, -44], [-172, -58], [-146, -64], [-120, -72], [-94, -78], [-70, -80], [-48, -74], [-30, -62], [-12, -48], [6, -38], [14, -30], [16, -12], [12, 8], [20, 22], [34, 16], [38, -4], [36, -28], [46, -44], [60, -60], [58, -76], [44, -88], [24, -98], [10, -112], [2, -132], [-10, -156], [-30, -176], [-80, -190], [-140, -182], [-186, -150], [-206, -100]];
  const lake = ringAt(RING), ICE = [[-150, 214, 30], [-122, 150, 34], [-88, 86, 40], [-64, 30, 52], [-54, -20, 64], [-52, -70, 74]], ice = lineAt(ICE), walk = lineAt([[96, -56], [80, -66], [66, -82], [50, -98], [34, -108], [20, -120]]);
  const iceTop = (u, v) => {
    if (lake(u, v) < 0 || u > 4 && v < -60) return -99; const d = ice(u, v) + 5 * noise(u / 24, v / 24, 91), k = ice.t; if (d > 12) return -99; const front = smooth(34, 0, lake(u, v)) * smooth(40, -20, v);
    return 37 + 34 * smooth(0.92, 0.1, k) - 1.0 * Math.max(0, d + 9) + 2.2 * fold(k * 40 + 1.2 * noise(u / 19, v / 19, 92), 7) + 1.3 * fold(d / 7 + 0.6 * noise(u / 15, v / 15, 94), 8) + front * 2.6 * fold(u / 5 + 0.3 * v, 9);
  };
  const rock = range(51, 12, n => {   // the pyramid on the left, the mountain on the right, the crests far back
    n.peak([-176, 26, 138], [[-250, -20, 12], [-206, -66, 12], [-150, -74, 12], [-112, -34, 14], [-98, 30, 20], [-110, 92, 30], [-176, 122, 20], [-250, 90, 12]], { fold: 0.06, horn: 0.16, strip: 24, slabs: [[-140, 0, 84], [-160, -24, 90], [-128, 40, 84]] });
    n.pyramid(-206, -34, 78, { n: 5, g: 1.5 });
    n.ridge([[-226, 150, 84], [-200, 190, 100], [-170, 214, 96], [-140, 236, 92], [-108, 232, 84], [-84, 220, 70]], { face: 1.0, gap: [20, 34], tip: 3, flare: 0.3 });
    n.peak([-22, 132, 96], [[-62, 96, 30], [-34, 84, 24], [6, 92, 16], [40, 116, 8], [66, 144, 2], [10, 168, 2], [-40, 184, 20], [-72, 150, 40]], { fold: 0.06, horn: 0.2, strip: 20 });
    n.peak([158, 40, 108], [[96, 14, 14], [112, -26, 18], [150, -34, 20], [196, -10, 14], [214, 40, 8], [190, 96, 6], [146, 104, 4], [104, 70, 6]], { fold: 0.06, horn: 0.2, strip: 22, slabs: [[140, 22, 78]] }); n.pyramid(196, 24, 82, { n: 5, g: 1.4 });
  });
  const hill = (u, v) => 40 * Math.max(0, 1 - (Math.hypot((u - 72) / 42, (v - 8) / 40)) ** 1.8) * (0.85 + 0.25 * noise(u / 17, v / 17, 95)) + 15 * Math.max(0, 1 - Math.hypot((u - 34) / 26, (v - 62) / 16) ** 2), knoll = (u, v) => LAKE + 36 * Math.max(0, 1 - Math.hypot((u - 58) / 22, (v + 15) / 21) ** 2.4);   // knoll: where the arm of ice lands
  const ground = (u, v) => {
    const l = lake(u, v), west = smooth(70, 140, v + 0.25 * Math.max(0, u)); let h = LAKE + 0.7 + 0.42 * Math.min(l, 78) * smooth(0, 40, u + 0.35 * (v + 180)) + 1.6 * fbm(u / 26, v / 26, 96, 3) * smooth(2, 20, l);
    h = Math.max(h * (1 - west) - 5 * west, LAKE - 14 + hill(u, v) * 1.1 + 12 * smooth(30, 8, Math.hypot(u - 72, v - 8) - 40) * (1 - west)); if (l > 0) h = Math.max(h, knoll(u, v)); const w = walk(u, v); if (w < 9) h = mix(h, 17 + 0.24 * Math.max(0, u - 20), smooth(9, 3, w)); return h;
  };
  const parts = (u, v) => ({ g: ground(u, v), i: iceTop(u, v), r: lake(u, v) > 0 ? rock(u, v) : -99 }), top = q => Math.max(q.g, q.i, q.r);
  const DECKS = [[20, -106], [40, -98], [58, -84], [74, -70], [92, -60]];
  return {
    id: 'perito', pic: 'sa-geo-perito', name: 'the Perito Moreno Glacier', at: [-50.98, -73.019], bearing: 182, rim: [[0, -35, 180], [-130, 60, 138], [-110, 150, 112], [112, 10, 113]], fade: 48, fly: [{ name: 'Under the ice arch', kind: 'under', way: [[-26, -196, 41.7], [-14, -150, 27.1], [3, -104, 16.1], [18, -68, 10.6], [25, -40, 9], [23.9, -19, 9.1], [20.2, 4, 14.6], [15.5, 40, 19.2], [15, 100, 38.5], [30, 170, 43.8]], room: 10 }, { name: 'Along the wall of ice', kind: 'round', way: [[90, -170, 18.1], [10, -100, 26.1], [-60, -96, 20.1], [-130, -100, 20.1], [-190, -140, 26.1]], room: 10 }], water: 'glacial', wild: 0, noLake: true,
    top(u, v) { return top(parts(u, v)); },
    lakes: [{ n: 'Lake Argentino', level: LAKE, ring: RING }],
    look(u, v, o) {
      const q = parts(u, v), h = top(q), n = noise(u / 9, v / 9, 71); o.farm = 0; o.wood = 0; o.floor = LAKE; o.biome = 'forest'; o.snow = 400; o.rock = 0; o.col = [0.36, 0.50, 0.20]; o.c = 0.8;
      if (q.i >= h || ice(u, v) < 12 && lake(u, v) > -9 && lake(u, v) < 6 && (u < 12 || v > -60) && v > -90) { o.style = 'glacier'; o.s = 1; o.biome = 'snow'; o.col = [0.86, 0.93, 0.96]; o.c = 1; return; }
      if (q.r >= h) { o.rock = 1; o.style = 'greywall'; o.s = 1; o.tone = 1; o.snow = u > 90 ? 78 + 8 * n : u > -90 ? 66 + 8 * n : v > 130 ? 52 : 70 + 12 * n; if (h < 40 && u > -60) { o.s = 0.4; o.wood = 0.7; } } else if (h > 8 && lake(u, v) > 5) o.wood = v > -40 ? 0.9 : 0.3;
    },
    plant: [[8000, (u, v, h, rise, w) => { const l = lake(u, v), q = noise(u / 22, v / 22, 98); if (rise > 0.85 || h > 62 || l < 4 || h < 3 || ice(u, v) < 14 || walk(u, v) < 7) return null; const thick = v > -36 ? 0.75 : 0.25 + 0.5 * smooth(-0.1, 0.4, q); if (w < thick * 0.8) return [w < thick * 0.62 ? 'tree_lenga' : 'tree_pine', 0.75 + 0.45 * ((w * 71) % 1)]; return w > 0.9 ? ['tree_scrub', 1.1] : w > 0.88 ? 'tree_tussock' : w > 0.872 ? 'tree_boulders' : null; }]],
    trees: [[44, -112], [50, -117], [74, -94], [80, -100], [100, -82], [106, -78], [60, -104], [30, -124], [36, -130], [112, -60], [92, -92], [66, -72], [84, -52]].map(([u, v], i) => ['tree_ceibo', u, v, 0.55 + 0.12 * (i % 3), i * 40]),
    build({ set, up }) {
      set('ice_arch', 22, -26, 14, { size: [2.4, 2.35, 1.9], h: LAKE - 0.4, sink: 0, room: 0 }); for (const [u, v, s] of [[-116, -118, 0.8], [-128, -112, 0.4], [-98, -124, 0.35], [-60, -110, 0.4], [-30, -96, 0.6], [-22, -104, 0.35], [-46, -88, 0.3], [0, -72, 0.45], [12, -84, 0.3], [-150, -104, 0.4], [-78, -98, 0.3], [18, -58, 0.35]]) set('ice', u, v, u * 7, { size: [s, s * 0.7, s], h: LAKE - 0.6, sink: 0, room: 0 });
      for (const [u, v, a] of along(DECKS, 10)) set('walk_deck', u, v, a, { h: up(u, v) + 0.2, sink: 0, room: 1 }); set('walk_view', 14, -110, 200, { h: up(20, -106) + 0.2, sink: 0 }); set('walk_view', 96, -56, 20, { h: up(92, -60) + 0.4, sink: 0 });
    },
  };
})();
// ---- Aconcagua: the highest mountain of the Americas with its white and grey south wall, striped hills in red, ochre and green, a green lagoon, and the Puente del Inca over its stream.
const ACON = (() => {
  const LAGOON = 47, wall = range(61, 44, n => {
    n.peak([44, 206, 194], [[-60, 176, 84], [-34, 134, 54], [4, 116, 48], [40, 122, 52], [70, 140, 96], [96, 250, 90], [30, 300, 50], [-50, 260, 50]], { fold: 0.09, horn: 0.10, strip: 15, slabs: [[14, 160, 118], [34, 152, 112], [-22, 172, 112], [58, 168, 140]] });
    n.peak([112, 206, 198], [[70, 144, 92], [100, 116, 52], [142, 112, 54], [184, 128, 60], [236, 176, 84], [220, 260, 60], [130, 300, 50], [70, 262, 80]], { fold: 0.09, horn: 0.10, strip: 15, slabs: [[96, 162, 124], [126, 154, 116], [156, 166, 118], [180, 184, 122]] });
    n.ridge([[44, 206, 184], [60, 210, 176], [80, 208, 180], [98, 208, 184], [112, 206, 188]], { face: 1.5, gap: [12, 20], tip: 3, flare: 0.1, slabs: 0.6 });
    n.ridge([[-96, 190, 92], [-72, 196, 112], [-48, 200, 132], [-22, 204, 148], [4, 208, 162], [28, 208, 176]], { face: 1.2, gap: [15, 26], tip: 3, flare: 0.3, slabs: 0.8 }); n.ridge([[126, 206, 180], [150, 204, 166], [176, 200, 152], [204, 196, 134], [234, 188, 112], [262, 180, 88]], { face: 1.2, gap: [15, 26], tip: 3, flare: 0.3, slabs: 0.8 });
  }), left = range(62, 40, n => {
    n.ridge([[-92, 66, 108], [-76, 78, 94], [-62, 90, 84], [-46, 104, 70], [-26, 116, 58]], { face: 1.25, gap: [16, 26], tip: 2, flare: 0.3, slabs: 0.6 }); n.pyramid(-96, 18, 82, { n: 5, g: 1.7, a0: 0.3 }); n.pyramid(-76, 26, 74, { n: 5, g: 1.7, a0: 0.9 }); n.pyramid(-110, -14, 58, { n: 4, g: 1.7 });
  }), right = range(63, 42, n => {
    n.ridge([[92, 72, 84], [112, 60, 92], [132, 50, 108], [156, 44, 118], [184, 40, 124]], { face: 1.05, gap: [18, 30], tip: 2, flare: 0.35, slabs: 0.7 }); n.pyramid(76, 92, 62, { n: 5, g: 1.2 });
  }), far = range(64, 36, n => { n.pyramid(-138, 214, 104, { n: 6, g: 1.15 }); n.pyramid(-176, 176, 88, { n: 5, g: 1.2 }); n.pyramid(-104, 236, 88, { n: 5, g: 1.2 }); });
  const RUN = [[28, 40, 6, LAGOON - 0.1, 0.3], [6, 30, 6, 44, 0.35], [-14, 14, 8, 38, 0.35], [-28, -8, 13, 34.4, 0.3], [-37, -30, 16, 32.6, 0.2], [-44, -56, 14, 31.8, 0.3], [-40, -84, 11, 31.2, 0.35], [-52, -112, 10, 30.7, 0.35], [-76, -138, 9, 30.2, 0.3], [-86, -150, 10, 30, 0.1]], run = lineAt(RUN.map(q => [q[0], q[1], q[2] / 2]));
  const POOL = [[24, 26], [36, 20], [54, 20], [72, 26], [82, 36], [74, 44], [56, 48], [38, 46], [26, 40]], pool = ringAt(POOL), RAIL = [[-150, -104], [-124, -92], [-98, -72], [-76, -46], [-62, -18], [-50, 10], [-40, 40], [-36, 70], [-30, 100]], rail = lineAt(RAIL);
  const ground = (u, v) => {
    const f = fbm(u / 36, v / 36, 97, 3); let h = 44 + 4 * f + 7 * smooth(-10, 70, u) * smooth(10, -70, v) + 8 * smooth(60, 150, v) + 3 * smooth(-60, -110, u);
    const p = pool(u, v); if (p < 26) h = mix(LAGOON + 0.5 + 0.18 * Math.max(0, p), h, smooth(4, 26, p)); const t = rail(u, v); if (t < 12) h = mix(43, h, smooth(4, 12, t)); const r = run(u, v), g = smooth(36, 12, v) * smooth(-150, -110, v); return Math.min(h, mix(99, 33.6 + 5.5 * smooth(-22, 14, v) + 1.1 * Math.max(0, r - 6.5), g));
  };
  const parts = (u, v) => ({ g: ground(u, v), w: wall(u, v), l: left(u, v), r: Math.min(right(u, v), LAGOON + 1.5 + 1.6 * Math.max(0, pool(u, v))), f: far(u, v) }), top = q => Math.max(q.g, q.w, q.l, q.r, q.f);
  return {
    id: 'aconcagua', pic: 'sa-geo-aconcagua', name: 'Aconcagua', at: [-34.0, -67.7], bearing: 270, rim: [[0, -50, 165], [20, 120, 165], [120, 180, 140], [-50, 130, 120], [125, 25, 100]], fade: 50, fly: [{ name: 'Under the Puente del Inca', kind: 'under', way: [[-60, -190, 44.6], [-51, -125, 12.2], [-41, -75, 15.1], [-36.6, -42, 10.9], [-35.4, -28, 9.1], [-35.2, -18, 8.9], [-32.5, 0, 11.4], [-28, 34, 15.8], [-29, 82, 31.9], [-52, 118, 29.1], [-100, 136, 42.7], [-160, 130, 55.2]], room: 10 }, { name: 'Over the green lagoon', kind: 'over', way: [[100, -170, 56.9], [74, -70, 25.5], [56, 16, 23.9], [28, 66, 24.8], [-20, 100, 38.6], [-84, 128, 46.9], [-160, 136, 56.5]], room: 10 }], clear: [[-10, -60, 60], [20, 60, 90], [40, 150, 130], [150, 170, 120], [-90, 150, 90], [125, 25, 90]], cap: 100, kind: 0.35, wild: 0.3,
    top(u, v, h) { let q = top(parts(u, v)); const k = smooth(34, 70, u) * smooth(20, -20, v); if (k > 0 && h > q) q += (h - q) * k; return q; },
    lakes: [{ n: 'Laguna de Horcones', level: LAGOON, ring: POOL }, { n: 'a pond', level: 30, ring: [[-100, -148], [-88, -141], [-76, -149], [-77, -162], [-91, -167], [-102, -159]] }],
    rivers: [{ n: 'the Cuevas River', p: RUN }],
    look(u, v, o) {
      const q = parts(u, v), h = top(q), n = noise(u / 9, v / 9, 71); o.farm = 0; o.wood = 0; o.floor = 40; o.biome = 'steppe'; o.snow = 400; o.rock = 0; o.col = [0.76, 0.62, 0.30]; o.c = 0.85; o.water = 'teal'; o.w = pool(u, v) < 12 ? 1 : 0;
      if (u > 74 && v < 26 && q.r < h && h > q.g + 3) { o.rock = 1; o.style = 'bands'; o.s = 0.5; o.snow = 400; o.col = [0.58, 0.40, 0.28]; o.c = 1; return; }
      if (q.w >= h) { o.rock = 1; o.style = h < 78 + 12 * n ? 'bands' : 'greywall'; o.s = h < 78 + 12 * n ? 0.8 : 1; o.col = [0.62, 0.48, 0.34]; o.tone = 0.9; o.snow = 118 + 44 * noise(u / 15, v / 30, 73) + 16 * n; } else if (q.l >= h) { o.rock = 1; o.style = 'bands'; o.s = 0.85; o.col = [0.62, 0.42, 0.30]; } else if (q.r >= h) { o.rock = 1; o.style = 'bands'; o.s = 0.8; o.col = [0.62, 0.46, 0.32]; o.snow = 122; } else if (q.f >= h) { o.rock = 1; o.style = 'greywall'; o.s = 1; o.snow = 72; }
      else if (Math.hypot(u + 34, v + 26) < 34 && run(u, v) > 2) { o.style = 'clay'; o.s = 0.8; } else if (rail(u, v) < 5 || run(u, v) < 4) { o.style = 'gravel'; o.s = 0.9; }
    },
    plant: [[6500, (u, v, h, rise, w) => { if (rise > 0.6 || run(u, v) < 7 || rail(u, v) < 6 || pool(u, v) < 3 || h > 84) return null; const q = noise(u / 20, v / 20, 99); return w < 0.30 + 0.2 * q ? ['tree_tussock', 0.7 + 1.2 * w] : w > 0.975 ? 'tree_boulders' : w > 0.955 ? ['tree_scrub', 0.9] : null; }]],
    trees: [['tree_cardon', 52, -104, 1.9, 0], ['tree_cardon', -2, -76, 1.0, 40], ['tree_cardon', 76, -72, 1.0, 90], ['tree_cardon', 30, -46, 0.9, 10], ['tree_cardon', 92, -110, 1.1, 70], ...[[18, -62, 'big', 1.3], [0, -90, 'crag', 0.8], [-22, -104, 'big', 0.9], [20, -118, 'crag', 0.9], [40, -122, 'big', 0.8], [64, -84, 'heap', 1.1], [70, -58, 'heap', 1], [84, -92, 'big', 0.8], [36, -84, 'heap', 1], [-8, -64, 'heap', 0.9], [10, -30, 'big', 0.7], [58, -28, 'crag', 0.8], [-70, -96, 'big', 0.8], [-76, -70, 'crag', 0.7], [30, 4, 'heap', 1.1]].map(([u, v, k, s]) => [`tree_rock_${k}`, u, v, s, u * 5])],
    build({ set }) { set('inca_arch', -40.6, -24.7, -17, { size: [2.05, 1.7, 1.45], h: 42.2, sink: 0, room: 0 }); for (const [u, v, a] of along(RAIL, 24)) set('rail_bridge', u, v, a, { h: 43, sink: 1.35, room: 0 }); },
  };
})();
// ---- Cotopaxi: a perfect snowy cone with a round crater, the broken volcano Rumiñahui, a mirror lake in the golden páramo, a white hacienda with its fields.
const COTO = (() => {
  const TARN = 38.4, main = cone([96, 200, 186, 152], { n: 13, seed: 101, flat: 0.12, dent: 9, pow: 1.32, gully: 0.10 }), old = range(66, 38, n => {
    n.ridge([[-214, 78, 58], [-188, 86, 76], [-168, 92, 92], [-152, 98, 108], [-138, 104, 122], [-122, 108, 112], [-108, 116, 98], [-92, 124, 88], [-74, 120, 98], [-60, 112, 106], [-44, 104, 90], [-26, 96, 72], [-4, 88, 58], [16, 84, 46]], { face: 1.15, gap: [12, 22], tip: 6, flare: 0.45, slabs: 1.3, rib: [0.8, 1.0] });
    n.seg([-138, 104, 118], [-134, 52, 52], 1.1, 1.3, 2); n.seg([-60, 112, 102], [-66, 60, 50], 1.2, 1.0, 2); n.seg([-92, 124, 86], [-98, 70, 48], 1.1, 1.1, 2);
  }), rest = most(cone([-120, 262, 84, 62], { n: 7, seed: 102, flat: 0.05 }), cone([-34, 284, 90, 70], { n: 7, seed: 103, flat: 0.08 }), cone([-214, 226, 70, 50], { n: 6, seed: 104, flat: 0.05 }));
  const POOL = [[4, -50], [16, -58], [36, -62], [58, -62], [76, -56], [84, -47], [72, -38], [50, -34], [34, -36], [18, -38], [8, -42]], pool = ringAt(POOL), PATH = [[-100, -118], [-84, -86], [-92, -62], [-112, -40], [-104, -14], [-84, 0], [-58, -8], [-30, -2], [2, -8]], TRACK = [[-84, -86], [-40, -84], [-8, -66], [-2, -34], [2, -8], [28, -2]], path = lineAt(PATH), track = lineAt(TRACK), YARD = [-56, -66];
  const ground = (u, v) => {
    const f = fbm(u / 44, v / 44, 105, 3); let h = 41 + 6 * f + 4 * smooth(0, 90, v) + 4 * smooth(-40, -130, u) * smooth(-90, -20, v) + 5 * smooth(70, 150, u) * smooth(-150, -60, v);
    const p = pool(u, v); if (p < 34) h = mix(TARN + 0.6 + 0.09 * Math.max(0, p), h, smooth(6, 34, p)); const y = Math.max(Math.abs(u - YARD[0] - 14) - 52, Math.abs(v + 86) - 36); return mix(39.4, h, smooth(-4, 22, y));
  };
  const parts = (u, v) => { const g = ground(u, v); return { g, m: 39 + main(u, v), o: old(u, v), r: 38 + rest(u, v) }; }, top = q => Math.max(q.g, q.m, q.o, q.r);
  return {
    id: 'cotopaxi', pic: 'sa-geo-cotopaxi', name: 'Cotopaxi', at: [-0.7, -78.4], bearing: 90, rim: [[0, -40, 215], [96, 200, 200], [-110, 130, 180], [-40, 260, 120]], fade: 55, fly: [{ name: 'Round the volcano', kind: 'round', way: [[60, -160, 31.6], [8, -50, 47], [-20, 60, 61.6], [-30, 190, 49.5], [14, 300, 55.1], [96, 336, 61.5], [186, 290, 56.3], [222, 200, 53.8], [190, 104, 41.8], [130, 20, 40.4]], room: 10 }, { name: 'Through the notch of Rumiñahui', kind: 'between', way: [[-40, -150, 33.7], [-74, -50, 44.3], [-94, 40, 56.7], [-96, 118, 32], [-92, 205, 63.5]], room: 10 }], wild: 0, water: 'mirror',
    paths: [{ p: PATH, w: 4, kind: 'dirt' }, { p: TRACK, w: 3.4, kind: 'dirt' }],
    falls: [{ steam: [96, 200], h: 46, size: 2.6, w: 6 }],
    top(u, v) { return top(parts(u, v)); },
    lakes: [{ n: 'Laguna de Limpiopungo', level: TARN, ring: POOL }],
    look(u, v, o) {
      const q = parts(u, v), h = top(q), n = noise(u / 9, v / 9, 71); o.farm = 0; o.wood = 0; o.floor = 40; o.biome = 'steppe'; o.snow = 400; o.rock = 0; o.col = [0.64, 0.56, 0.29]; o.c = 0.95;
      if (q.m > q.g + 2 && q.m >= h) { const a = Math.atan2(v - 200, u - 96); o.rock = smooth(82, 98, h); o.style = 'greywall'; o.s = mix(0.38, 0.8, smooth(82, 98, h)); o.tone = 0; o.snow = 106 + 30 * noise(a * 7, 1.5, 106) + 8 * n; { const k = smooth(46, 74, h + 10 * n); o.col = [mix(0.58, 0.47, k), mix(0.47, 0.27, k), mix(0.28, 0.20, k)]; o.c = 1; } } else if (q.o >= h) { const k = smooth(44, 62, h + 8 * n); o.rock = 0; o.tone = 1; o.style = 'greywall'; o.s = 0.6 * k; o.col = [mix(0.58, 0.27, k), mix(0.47, 0.21, k), mix(0.28, 0.18, k)]; o.c = 1; } else if (q.r >= h) { o.rock = 1; o.tone = 1; o.snow = 76; o.style = 'greywall'; o.s = 0.8; }
      else if (Math.max(Math.abs(u - YARD[0] - 14) - 50, Math.abs(v + 86) - 34) < 0) { o.farm = 1; o.col = [0.40, 0.56, 0.22]; }
    },
    plant: [[8000, (u, v, h, rise, w) => { if (rise > 0.7 || h > 66 || pool(u, v) < 3 || path(u, v) < 4 || track(u, v) < 4 || Math.max(Math.abs(u - YARD[0] - 14) - 52, Math.abs(v + 86) - 36) < 0) return null; const q = noise(u / 22, v / 22, 107); if (pool(u, v) < 14 && w < 0.6) return ['tree_tussock', 1.1]; return w < 0.26 + 0.25 * q ? ['tree_tussock', 0.8 + w] : w > 0.985 ? ['tree_rock_heap', 0.9] : w > 0.97 ? 'tree_boulders' : w > 0.955 ? ['tree_scrub', 1.1] : null; }]],
    trees: [...[[50, -92, 'big', 1.2], [66, -98, 'heap', 1.4], [82, -88, 'big', 1.5], [96, -78, 'big', 1.0], [104, -96, 'crag', 0.8], [40, -104, 'big', 0.9], [72, -116, 'heap', 1.2], [24, -112, 'heap', 1.2], [58, -124, 'big', 0.8], [-110, -60, 'heap', 1.2], [-126, -76, 'big', 0.9]].map(([u, v, k, s]) => [`tree_rock_${k}`, u, v, s, u * 5]), ...[[-78, -50], [-70, -46], [-84, -62], [-34, -56], [-30, -64], [-38, -50], [-36, -74], [-40, -80], [-30, -82]].map(([u, v], i) => ['tree_olive', u, v, 0.9 + 0.1 * (i % 3), i * 50])],
    things: [['hac_house', YARD[0], YARD[1], 24, { size: 0.72, sink: 0.1 }], ...[[-22, -78], [-19, -86], [-16, -94], [-4, -74], [-1, -82], [2, -90]].map(([u, v]) => ['greenhouse', u, v, 22, { size: 0.66, sink: 0.05 }])],
  };
})();
// ---- Lake Titicaca: deep blue water between golden shores, the terraced Isla del Sol, the reed islands of the Uros, a village with a white church, the snowy Cordillera Real.
const TITI = (() => {
  const LAKE = 44.4, ISLE = [48, 62], real = range(71, 47, n => {
    n.peak([-196, 84, 176], [[-250, 20, 46], [-196, 4, 46], [-152, 26, 46], [-132, 74, 46], [-128, 124, 46], [-170, 176, 46], [-250, 160, 46]], { fold: 0.07, horn: 0.12, strip: 22, slabs: [[-160, 60, 110], [-176, 40, 116]] });
    n.peak([-112, 214, 162], [[-184, 190, 46], [-150, 152, 46], [-112, 138, 46], [-72, 158, 46], [-52, 210, 70], [-90, 280, 46], [-160, 272, 46]], { fold: 0.07, horn: 0.14, strip: 24, slabs: [[-122, 180, 104]] });
    n.peak([-14, 218, 176], [[-72, 196, 60], [-50, 156, 46], [-14, 138, 46], [30, 150, 46], [62, 196, 46], [40, 276, 46], [-40, 286, 46]], { fold: 0.07, horn: 0.14, strip: 24, slabs: [[-26, 178, 108], [14, 184, 112]] });
    n.peak([136, 196, 180], [[60, 168, 46], [90, 134, 46], [132, 116, 46], [178, 126, 46], [214, 170, 60], [200, 250, 46], [120, 270, 46]], { fold: 0.07, horn: 0.14, strip: 24, slabs: [[118, 158, 112], [158, 160, 108]] });
    n.ridge([[136, 196, 150], [164, 204, 146], [190, 200, 138], [220, 196, 104]], { face: 1.1, gap: [18, 30], tip: 2, flare: 0.3 }); n.pyramid(72, 236, 134, { n: 5, g: 1.6 }); n.pyramid(-62, 250, 110, { n: 5, g: 1.4 });
    n.pyramid(196, 62, 90, { n: 5, g: 1.0, a0: 0.4 });
  });
  const RING = [[-126, -36], [-104, -48], [-76, -54], [-48, -58], [-20, -58], [4, -52], [22, -38], [40, -30], [66, -28], [92, -34], [114, -28], [124, -8], [116, 16], [106, 36], [122, 60], [140, 84], [118, 106], [84, 116], [40, 122], [-10, 122], [-60, 122], [-100, 112], [-116, 84], [-104, 56], [-120, 34], [-140, 14], [-142, -14]];
  const lake = ringAt(RING), isleAt = (u, v) => Math.hypot((u - ISLE[0]) / 56, (v - ISLE[1]) / 33) + 0.07 * noise(u / 17, v / 17, 111);
  const isle = (u, v) => { const d = isleAt(u, v); if (d > 1) return -99; const z = 31 * (1 - d), s = 4.4, i = Math.floor(z / s), f = z / s - i; return LAKE + 0.3 + 1.2 * smooth(1, 0.94, d) + (i + smooth(0.62, 0.95, f)) * s; };   // in steps
  const ground = (u, v) => { const l = lake(u, v), f = fbm(u / 38, v / 38, 112, 3), village = smooth(34, 18, Math.hypot((u - 34) / 1.5, v + 52)); return mix(LAKE + 0.6 + 0.16 * Math.min(l, 70) + 5 * f * smooth(3, 34, l) + 9 * smooth(20, 70, l) * smooth(70, 130, Math.abs(u)), Math.min(LAKE + 0.9 + 0.05 * l, LAKE + 3), village); };
  const FIELDS = [[-74, -104, -46, -84], [-34, -118, -4, -96], [82, -62, 108, -42], [110, -58, 134, -36]], field = (u, v) => FIELDS.some(([a, b, c, d]) => u > a && u < c && v > b && v < d);
  const parts = (u, v) => ({ g: lake(u, v) < 0 ? isle(u, v) : ground(u, v), r: lake(u, v) > 0 ? real(u, v) : -99 }), top = q => Math.max(q.g, q.r);
  return {
    id: 'titicaca', pic: 'sa-geo-titicaca', name: 'Lake Titicaca', at: [-15.72, -69.364], bearing: 218, fly: [{ name: 'Round the Island of the Sun', kind: 'round', way: [[0, -150, 30.7], [-30, -60, 22.9], [-46, 20, 19.6], [-32, 86, 27.6], [18, 126, 36.8], [74, 128, 30.3], [120, 92, 33.6], [130, 34, 23], [108, -40, 27.6], [64, -130, 29.4]], room: 10 }, { name: 'Over the reed islands and out between the peaks', kind: 'between', way: [[-130, -130, 21.7], [-100, -60, 16.6], [-74, 0, 15.6], [-56, 70, 23.6], [-58, 150, 40.4], [-66, 240, 30.7]], room: 10 }], rim: [[0, -45, 185], [-120, 110, 150], [0, 180, 140], [120, 130, 130]], fade: 50, water: 'deep', wild: 0, noLake: true,
    top(u, v) { return top(parts(u, v)); },
    lakes: [{ n: 'Lake Titicaca', level: LAKE, ring: RING, isles: [[48, 62, 31], [22, 60, 25], [74, 63, 25], [4, 61, 13], [92, 63, 13]] }],
    look(u, v, o) {
      const q = parts(u, v), h = top(q), n = noise(u / 9, v / 9, 71); o.farm = 0; o.wood = 0; o.floor = 46; o.biome = 'steppe'; o.snow = 400; o.rock = 0; o.col = [0.76, 0.62, 0.34]; o.c = 0.95;
      if (q.r >= h) { o.rock = 1; o.tone = 0; o.style = 'greywall'; o.s = 1; o.snow = 88 + 36 * noise(u / 13, v / 30, 113) + 12 * n; o.col = [0.58, 0.46, 0.34]; o.c = 1; } else if (isleAt(u, v) < 1.02) { o.style = 'terraces'; o.s = 1; o.col = [0.56, 0.60, 0.27]; } else if (field(u, v)) { o.farm = 1; o.col = [0.46, 0.50, 0.24]; o.biome = 'meadow'; }
    },
    plant: [[7500, (u, v, h, rise, w) => { const l = lake(u, v); if (rise > 0.7 || h > 78) return null; if (l < 0) return isleAt(u, v) < 0.9 && w < 0.16 ? ['tree_scrub', 0.9] : null; if (l < 6 && u < -20 && w < 0.7) return ['tree_tussock', 1.1]; if (field(u, v)) return null; const q = noise(u / 20, v / 20, 114); return w < 0.26 + 0.2 * q ? ['tree_tussock', 0.8 + w] : w > 0.985 ? ['tree_rock_heap', 0.8] : w > 0.965 ? ['tree_scrub', 1.1] : w > 0.955 ? 'tree_boulders' : null; }]],
    trees: [['tree_rock_big', 24, -122, 1.7, 20], ['tree_rock_big', -86, -92, 1.1, 60], ['tree_rock_crag', 86, -86, 0.8, 0], ['tree_olive', 50, -44, 1.3, 0], ['tree_eucalyptus', 58, -60, 0.8, 0], ['tree_olive', 20, -52, 1, 0], ['tree_olive', -14, -60, 0.9, 0]],
    build({ set, up, r }) {
      for (const [a, b, c, d] of FIELDS) for (const L of [[[a, b], [c, b]], [[a, d], [c, d]], [[a, b], [a, d]], [[c, b], [c, d]]]) for (const [u, v, t] of along(L, 9)) set('cus_wall', u, v, t, { size: [0.68, 0.24, 0.36], sink: 0.3, room: 0 });
      set('rio_arches', 48, 62, 0, { size: [0.42, 0.42, 1], h: up(48, 62) - 0.4, sink: 0 }); set('ruin_c', 62, 44, 0, { size: 0.9 });
      for (const [u, v, a] of [[-108, 0, 30], [-88, 18, 100], [-60, 20, 160], [-44, 0, 220], [-60, -22, 280], [-88, -24, -20]]) set('uros_island', u, v, a, { h: 'water', sink: 0.1, room: 0, size: 0.72 }); for (const [u, v, a] of [[-24, -10, 20], [-40, -40, 160], [-16, 24, 60]]) set('boat_reed', u, v, a, { h: 'water', sink: 0.05, room: 0 });
      set('titi_church', 32, -48, 20, { sink: 0.1 }); for (const [k, u, v, a] of [['b', 10, -58, -10], ['a', -4, -64, 20], ['a', 14, -72, 0], ['b', 30, -70, 15], ['a', 46, -64, -20], ['b', 54, -52, 30], ['a', 66, -48, 10], ['b', 44, -78, 0]]) set(`ter_house_${k}`, u, v, a, { tint: r() < 0.5 ? '#e9dfcb' : '#c98f62', sink: 0.1 });
      for (const [u, v, a] of [[-128, 40, 20], [-138, 32, -10], [-134, 52, 40]]) set('ter_house_a', u, v, a, { tint: '#c98f62', sink: 0.1 });
    },
  };
})();
// ---- The Atacama: red salt-crusted ridges, golden dunes, three pillars of clay, a white salt pan with a lagoon and geysers, the oasis San Pedro, the cone of Licancabur, telescopes on a hill.
const ATA = (() => {
  const LAG = 35.4, red = range(81, 35, n => {
    n.ridge([[-196, -30, 96], [-168, -38, 88], [-140, -46, 82], [-112, -54, 72], [-88, -62, 60], [-66, -74, 47], [-52, -84, 38]], { face: 1.1, gap: [11, 20], tip: 2, flare: 0.4, slabs: 0.7, lean: 0.1 });
    n.peak([-112, 62, 100], [[-160, 40, 35], [-126, 18, 35], [-92, 22, 35], [-58, 44, 35], [-66, 82, 35], [-112, 108, 35], [-152, 94, 35]], { fold: 0.08, horn: 0.2, strip: 12 }); n.peak([-78, 6, 66], [[-108, -4, 35], [-88, -20, 35], [-64, -18, 35], [-44, 2, 35], [-60, 24, 35], [-94, 24, 35]], { fold: 0.08, horn: 0.2, strip: 9 });
    n.pyramid(-46, 128, 62, { n: 5, g: 1.1 }); n.pyramid(-8, 126, 54, { n: 5, g: 1.1 }); n.pyramid(-24, 86, 47, { n: 5, g: 1.2 });
    n.ridge([[-10, 148, 56], [16, 140, 66], [40, 132, 76], [62, 138, 64], [84, 126, 78], [106, 118, 80], [130, 110, 70], [152, 98, 72], [176, 90, 62], [200, 78, 56]], { face: 1.2, gap: [9, 16], tip: 2, flare: 0.4, slabs: 0.6 });
    n.ridge([[60, -118, 40], [82, -104, 52], [106, -92, 62], [134, -84, 70], [164, -80, 74]], { face: 1.1, gap: [12, 20], tip: 2, flare: 0.4, slabs: 0.6 });
  }), cones = most(cone([66, 244, 128, 104], { n: 11, seed: 121, flat: 0.07, dent: 4, pow: 1.35, gully: 0.12 }), cone([-190, 196, 100, 78], { n: 7, seed: 122, flat: 0.02, pow: 1.1 }), cone([-74, 250, 96, 52], { n: 7, seed: 123, flat: 0.05 }));
  const tele = (u, v) => 32 * smooth(1, 0.18, Math.hypot((u - 172) / 78, (v - 134) / 44)), DUNE = [[-34, 52], [-20, 34], [-32, 16], [-52, 2], [-56, -16], [-40, -34], [-28, -52], [-36, -74], [-52, -96], [-60, -124]], dune = lineAt(DUNE);
  const POOL = [[36, -46], [48, -56], [68, -60], [90, -58], [104, -50], [98, -40], [84, -36], [72, -30], [56, -28], [44, -34]], pool = ringAt(POOL), VIL = [52, 66], pan = (u, v) => pool(u, v) + 7 * noise(u / 14, v / 14, 124) - 6 * smooth(20, 60, u) * smooth(-40, 0, v);
  // A dune: a sharp crest, a long slope to the wind (right), a short steep one behind it (left).
  const sand = (u, v) => { const d = dune(u, v), i = dune.i, a = DUNE[i], b = DUNE[i + 1], s = (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]), k = 19 * smooth(0, 0.12, dune.t) * smooth(1, 0.72, dune.t) * (0.8 + 0.25 * Math.cos(dune.t * 11)); sand.lee = s <= 0; return Math.max(0, k * (1 - d / (s > 0 ? 46 : 21))); };
  const ground = (u, v) => { const f = fbm(u / 44, v / 44, 125, 3), p = pool(u, v), flat = Math.min(smooth(16, 50, p), smooth(34, 60, Math.hypot(u - VIL[0], (v - VIL[1]) * 1.3))); return 36.2 + 3 * f * flat + 5 * smooth(60, 160, Math.abs(u - 20)) * flat + 5 * smooth(80, 200, v) + sand(u, v) * smooth(6, 26, p) + 3.2 * Math.max(0, 1 - Math.hypot(u + 6, v + 48) / 15); };
  const parts = (u, v) => { const g = ground(u, v); return { g, r: red(u, v), c: 38 + cones(u, v), t: g + tele(u, v) }; }, top = q => Math.max(q.g, q.r, q.c, q.t);
  return {
    id: 'atacama', pic: 'sa-geo-atacama', name: 'the Atacama Desert', at: [-23.521, -69.204], bearing: 197, fly: [{ name: 'Over the crest of the dunes', kind: 'between', way: [[-40, -160, 26.1], [-44, -60, 27.2], [-30, 40, 24], [-30, 110, 39], [-36, 190, 44.3]], room: 10 }, { name: 'Through the steam of the geysers', kind: 'through', way: [[10, -150, 25.5], [44, -80, 15.9], [66, -8, 13.7], [66, 60, 25.8], [60, 120, 28.5], [30, 190, 25.2], [-20, 250, 49]], room: 10 }], rim: [[0, -50, 190], [50, 170, 150], [-90, 110, 145], [130, 70, 120]], fade: 50, kind: 0.3, wild: 0, water: 'turquoise',
    top(u, v) { return top(parts(u, v)); },
    falls: [[70, -8, 26, 1.1], [58, -14, 15, 0.7], [92, -12, 20, 0.9], [106, -20, 12, 0.6], [82, -4, 13, 0.6]].map(([u, v, h, size]) => ({ steam: [u, v], h, size })),
    lakes: [{ n: 'Laguna Cejar', level: LAG, ring: POOL }],
    look(u, v, o) {
      const q = parts(u, v), h = top(q), n = noise(u / 9, v / 9, 71); o.farm = 0; o.wood = 0; o.floor = 36; o.biome = 'desert'; o.snow = 400; o.rock = 0; o.col = [0.86, 0.66, 0.36]; o.c = 0.95;
      if (q.r >= h) { o.style = 'clay'; o.s = 0.55; o.col = [0.84, 0.47, 0.30]; o.c = 1; } else if (q.c >= h && q.c > q.g + 1.5) { o.rock = 1; o.tone = 0; o.style = 'greywall'; o.s = 0.5 * smooth(50, 90, h); o.snow = u < 0 ? 78 + 6 * n : 108 + 8 * n; o.col = [0.60, 0.46, 0.34]; }
      else if (pan(u, v) >= 17 && sand(u, v) > 1.5) { o.col = sand.lee ? [0.60, 0.38, 0.20] : [0.93, 0.72, 0.41]; o.c = 1; } else if (pan(u, v) < 17) { o.style = 'salt'; o.s = 1; } else if (Math.hypot(u + 6, v + 48) < 15 || v < -104 + 0.5 * Math.max(0, u - 70) + 16 * noise(u / 24, v / 24, 126) && u > 30 + 14 * n) { o.style = 'clay'; o.s = 1; }
    },
    plant: [[6500, (u, v, h, rise, w) => { const p = pool(u, v), k = Math.hypot((u - VIL[0]) / 1.5, (v - VIL[1]) / 0.95); if (rise > 0.5 || p < 22 || h > 80) return null; if (k < 34) return k > 13 && w < 0.5 ? w < 0.2 ? ['tree_palm', 0.75] : ['tree_olive', 0.9] : null; if (sand(u, v) > 2.5) return null; const q = noise(u / 26, v / 26, 127); return w < 0.05 + 0.16 * q ? ['tree_tussock', 0.8] : w > 0.985 ? ['tree_cardon', 0.7 + 30 * (w - 0.985)] : w > 0.965 ? ['tree_scrub', 1.1] : w > 0.95 ? 'tree_boulders' : null; }]],
    trees: [['tree_cardon', 96, -78, 1.2, 0], ['tree_cardon', -66, 34, 1.2, 0], ['tree_cardon', -58, 58, 1.0, 50], ['tree_rock_big', -92, -112, 0.8, 0], ['tree_rock_heap', 100, -20, 1.2, 0], ['tree_scrub', -20, -112, 1.5, 0], ['tree_scrub', 6, -104, 1.2, 0]],
    build({ set, r }) {
      set('clay_pillar_b', -19, -52, 10, { size: 1.4 }); set('clay_pillar_a', -6, -48, 0, { size: 2.3 }); set('clay_pillar_b', 8, -49, 200, { size: 1.8 });
      set('ata_church', VIL[0], VIL[1] + 2, 12, { sink: 0.1 }); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, q = 17 + 11 * r(); set(`ata_house_${'abc'[i % 3]}`, VIL[0] + Math.cos(a) * q * 1.5, VIL[1] + Math.sin(a) * q * 0.8, Math.round(r() * 3) * 90 + 12, { size: 0.8, sink: 0.1, tint: ['#c98a5e', '#d6a274', '#b9774f'][i % 3] }); }
      set('observatory', 172, 134, 0, { size: 1.2 }); set('observatory', 146, 132, 10, { size: 0.7 }); set('observatory', 200, 136, -10, { size: 0.7 }); set('radio_dish', 130, 118, 40, {});
    },
  };
})();
// ---- Machu Picchu: the Inca town on its saddle high over a gorge, Huayna Picchu like a sugarloaf right behind it, terraces like an amphitheatre, green walls all round and a snowy pyramid.
const MACHU = (() => {
  const steps = (z, s) => { const i = Math.floor(z / s); return (i + smooth(0.55, 0.92, z / s - i)) * s; };   // a slope as terraces
  const TOWN = 72, CITY = [[-52, -60], [-38, -82], [-4, -92], [32, -84], [58, -58], [82, -6], [72, 32], [42, 54], [8, 58], [-20, 44], [-40, 14], [-52, -20]], city = ringAt(CITY), SEAT = [[46, -112], [58, -78], [78, -56], [120, -50], [196, -70], [230, -170], [120, -230], [-40, -230], [-36, -168], [18, -146]], seat = ringAt(SEAT);
  const URU = [[118, 214, 9, 35.2, 0.12], [70, 192, 9, 35, 0.12], [20, 176, 9, 34.8, 0.12], [-34, 164, 9, 34.6, 0.12], [-84, 128, 10, 34.4, 0.12], [-114, 84, 10, 34.2, 0.12], [-122, 36, 10, 34, 0.12], [-118, -12, 11, 33.8, 0.12], [-130, -56, 11, 33.6, 0.12], [-122, -104, 11, 33.4, 0.12], [-102, -150, 11, 33.1, 0.08], [-94, -168, 11, 33, 0]], uru = lineAt(URU.map(q => [q[0], q[1], q[2] / 2 + 2]));
  const teeth = most(
    gem([28, 108, 190], [[266, 5, 2.7], [300, 7, 2.5], [338, 5, 1.7], [15, 6, 2.2], [70, 6, 2.6], [120, 6, 2.6], [180, 5, 2.5], [225, 6, 2.3]], { crack: 2.6, wide: 10, tip: 1.3, seed: 131 }), gem([64, 106, 160], [[270, 6, 2.4], [320, 8, 2.2], [0, 9, 1.5], [90, 8, 2.4], [180, 9, 1.4]], { crack: 2.4, wide: 9, tip: 0.9, seed: 132 }),
    gem([98, 98, 138], [[266, 7, 2.3], [320, 8, 1.8], [0, 8, 1.6], [90, 8, 2.3], [180, 10, 1.2]], { crack: 2.4, wide: 9, tip: 0.9, seed: 133 }), gem([-42, 56, 122], [[262, 4, 2.3], [310, 3, 1.7], [0, 3, 1.5], [90, 6, 2.2], [180, 3, 2.7], [225, 4, 2.6]], { crack: 2, wide: 8, tip: 1.4, seed: 134 }),
    gem([-8, 74, 100], [[270, 5, 1.8], [0, 5, 1.6], [90, 6, 2], [180, 5, 1.6]], { crack: 1.6, tip: 1, seed: 135 }));
  const walls = range(136, 34, n => {
    n.ridge([[-262, -90, 142], [-246, -40, 150], [-236, 10, 160], [-222, 60, 146], [-196, 104, 128], [-160, 150, 118], [-116, 192, 116], [-70, 226, 122], [-24, 246, 130], [20, 256, 146], [66, 252, 158], [104, 250, 150], [150, 236, 164], [186, 206, 152]], { face: 1.12, gap: [18, 34], tip: 3, flare: 0.3, slabs: 0.4 });
    n.ridge([[196, 212, 140], [216, 150, 158], [224, 90, 166], [232, 40, 160], [236, -10, 138], [232, -60, 120]], { face: 1.12, gap: [18, 34], tip: 3, flare: 0.3, slabs: 0.4 });
    n.seg([-222, 60, 142], [-158, 40, 62], 1.2, 1.2, 2); n.seg([-160, 150, 114], [-118, 118, 52], 1.2, 1.2, 2); n.seg([66, 252, 152], [84, 204, 60], 1.2, 1.2, 2);
  }), snow = range(137, 60, n => { n.peak([-196, 236, 228], [[-290, 190, 110], [-250, 160, 120], [-196, 150, 130], [-140, 164, 120], [-100, 214, 110], [-150, 300, 60], [-250, 290, 60]], { fold: 0.07, horn: 0.1, strip: 18, slabs: [[-180, 180, 164], [-150, 200, 150], [-226, 196, 152]] }); n.pyramid(-132, 212, 176, { n: 5, g: 1.4 }); });
  const ground = (u, v) => {
    const r = uru(u, v), f = fbm(u / 30, v / 30, 138, 3); let h = 35.4 + 0.55 * Math.max(0, r - 3) * smooth(0, 40, r) + 3 * f * smooth(4, 24, r); h = Math.min(h, 56);
    const c = city(u, v), s = seat(u, v), out = Math.max(0, c), low = TOWN - (out < 26 ? steps(out * 0.62, 3.1) : 16.1 + (out - 26) * 1.45) + (c < 0 ? steps(4.6 * smooth(-4, -26, c) * smooth(10, -40, u) + 5 * smooth(30, 60, u), 2.4) : 0);   // the town with its terraces, then the walls of the gorge
    if (low > h) h = low;
    if (s < 60) { const a = Math.hypot(u - 34, (v + 84) * 1.05), z = 60 + steps(Math.max(0, a - 26) * 0.52, 3.2) * smooth(-30, 30, u + 0.35 * (v + 90)) + 14 * smooth(20, -40, u) + 10 * smooth(-150, -190, v), q = Math.min(z, 112) - (s < 0 ? 0 : s * 1.5); if (q > h) h = q; }
    return h;
  };
  const parts = (u, v) => ({ g: ground(u, v), t: teeth(u, v), w: walls(u, v), s: snow(u, v) }), top = q => Math.max(q.g, q.t, q.w, q.s);
  return {
    id: 'machu', pic: 'sa-geo-machu', name: 'Machu Picchu', at: [-10.95, -73.82], bearing: 9, fly: [{ name: 'Over the town and past Huayna Picchu', kind: 'between', way: [[20, -180, 58.2], [16, -90, 44], [0, -10, 40], [-19, 62, 39.3], [-44, 140, 99.7], [-60, 215, 41.6]], room: 10 }, { name: 'Down into the gorge', kind: 'round', way: [[-96, -190, 53.4], [-108, -110, 30.3], [-116, -20, 26.1], [-108, 70, 26.4], [-70, 128, 29.6], [-10, 164, 48.7], [40, 190, 69.1]], room: 10 }], rim: [[0, -45, 200], [-150, 90, 155], [110, 120, 165], [0, 190, 130], [-190, 210, 110]], fade: 55, wild: 0, water: 'green',
    top(u, v) { return top(parts(u, v)); },
    lakes: [{ n: 'a pool of the Urubamba', level: 33, ring: [[-108, -162], [-94, -156], [-79, -163], [-77, -180], [-92, -189], [-108, -180]] }],
    rivers: [{ n: 'the Urubamba River', p: URU }],
    falls: [[-112, 60, 12, 15], [-120, -20, 11, 15], [-104, -110, 10, 14], [-80, 118, 11, 16]].map(([u, v, h, w]) => ({ steam: [u, v], h, w, size: 4 })),
    plant: [[8600, (u, v, h, rise, w) => { const c = city(u, v), s = seat(u, v); if (rise > 1.6 || h > 172 || uru(u, v) < 5 || snow(u, v) > h - 2) return null; if (c < 26 || s < 3 && Math.hypot(u - 34, v + 84) < 96 && u + 0.35 * (v + 90) > -18) return null; const q = noise(u / 18, v / 18, 139), near = v < 60 ? 0.8 : 0.42; if (w > near * (0.62 + 0.4 * q) * (h > 112 ? 0.35 : 1)) return null; const k = (w * 53) % 1; return [k < 0.62 ? 'tree_jungle' : k < 0.8 ? 'tree_jungle_tall' : k < 0.92 ? 'tree_rainforest' : 'tree_fern', (k < 0.92 ? 0.55 : 1.4) + 0.3 * ((w * 191) % 1)]; }]],
    trees: [['tree_jungle', 6, 14, 0.5, 0], ['tree_jungle', 20, 22, 0.42, 0], ['tree_jungle', 28, 2, 0.42, 0], ['tree_jungle', -10, 24, 0.4, 0], ['tree_rock_heap', -26, -44, 1.6, 0], ['tree_rock_big', -30, -52, 0.8, 0], ['tree_rock_crag', -20, -54, 0.8, 0], ['tree_rock_heap', -36, -38, 1.4, 0], ['tree_rock_heap', -14, -48, 1.2, 0]],
    build({ set, up, r }) {   // the town: walls and gables in rows round the long lawn
      const T = (k, u, v, t, size = 1) => set(k, u, v, t, { size, sink: 0.4 }); let i = 0; const ruin = () => `ruin_${'abdc'[i++ % 4]}`;
      for (let row = 0; row < 4; row++) for (let n = 0; n < 10 - row; n++) { const u = 34 + row * 9 + (n > 6 ? -3 : 0), v = -46 + n * 10.4 + row * 5; if (city(u, v) < -5) T(ruin(), u, v, 84 + 8 * r(), 1.02); }
      for (let row = 0; row < 3; row++) for (let n = 0; n < 6; n++) { const u = -10 + n * 9.2 + row * 3, v = -52 - row * 9; if (city(u, v) < -4 && !(row === 0 && n === 1)) T(ruin(), u, v, 4 * r(), 1); }
      for (const [u, v, t] of [[-36, -32, 80], [-40, -18, 95], [-38, -4, 90], [-34, 10, 80], [-14, 46, 20], [38, 36, 40], [48, 40, 20], [-24, -60, 30], [-14, -72, 10], [2, -80, 0], [14, -82, 0], [26, -78, 0], [40, -66, 40], [50, -52, 60]]) if (city(u, v) < -3) T(ruin(), u, v, t, 0.9); T('ruin_temple', -26, -14, 90, 1); T('ruin_tower', 0, -64, 0, 1); T('ruin_a', -28, 4, 90); T('ruin_d', -22, 20, 90); T('ruin_b', -12, 34, 60); T('ruin_a', 2, 42, 0); T('ruin_c', 14, 44, 0); T('ruin_d', 26, 42, 0); T('hut_thatch_a', -20, 32, 0, 0.6);
    },
    look(u, v, o) {
      const q = parts(u, v), h = top(q), n = noise(u / 9, v / 9, 71), c = city(u, v), s = seat(u, v); o.farm = 0; o.wood = 0.9; o.floor = 34; o.biome = 'rain'; o.snow = 400; o.rock = 0; o.col = [0.24, 0.42, 0.16]; o.c = 0.8; o.style = 'moss'; o.s = 1;
      if (q.s >= h) { o.wood = 0; o.rock = 1; o.style = 'rose'; o.snow = 148 + 12 * n; o.col = [0.5, 0.5, 0.36]; return; }
      if (q.g >= h && (c < 25 || s < 2 && Math.hypot(u - 34, v + 84) < 96 && u + 0.35 * (v + 90) > -16)) { o.style = 'terraces'; o.wood = 0; o.wild = 0; o.col = [0.38, 0.52, 0.19]; o.c = 1; o.biome = 'meadow'; }
    },
  };
})();
// ---- The Angel Falls: water drops a very long way from a table mountain (Auyán-tepui) into the rain forest; a tea-red river, a lagoon with a white beach, more tables on the horizon.
const ANGEL = (() => {
  const LOW = 13.6, A = ringAt([[-218, 118], [-196, 100], [-160, 106], [-128, 90], [-108, 92], [-97, 99], [-84, 102], [-72, 97], [-62, 88], [-40, 82], [-12, 86], [14, 100], [30, 128], [26, 168], [0, 200], [-60, 212], [-130, 204], [-196, 180], [-226, 148]]);
  const B = ringAt([[66, 238], [98, 224], [138, 230], [152, 252], [130, 288], [80, 288], [58, 264]]), C = ringAt([[186, 108], [204, 88], [236, 84], [268, 102], [272, 140], [234, 164], [194, 144]]), E = ringAt([[-292, 160], [-262, 146], [-240, 176], [-258, 214], [-300, 208]]);
  const rough = (u, v) => 3.4 * fold((u * 0.8 + v * 0.6) / 9, 141) + 2.6 * fold((v * 0.8 - u * 0.6) / 8, 142) + 3 * noise(u / 30, v / 30, 143);
  const mesa = (d, H, foot, wide) => (d < -5 ? H : d < 0 ? foot + (H - foot) * smooth(0, -5, d) : foot * (1 - smooth(0, wide, d)) ** 1.35);
  const POOL = [[-94, 86], [-84, 91], [-75, 86], [-74, 77], [-82, 71], [-92, 75]], LAG = [[48, -44], [62, -54], [84, -56], [104, -48], [114, -32], [108, -14], [92, -4], [74, -6], [58, -16], [48, -30]], lag = ringAt(LAG);
  const STREAM = [[-83, 78, 4, 40, 1], [-80, 66, 4, 34, 1], [-88, 48, 5, 27, 1], [-76, 30, 5, 21, 1], [-82, 12, 6, 16.6, 0.8], [-72, -6, 8, LOW + 0.3, 0.2]], MAIN = [[-72, -6, 10, LOW + 0.3, 0], [-52, -20, 12, LOW + 0.25, 0], [-24, -28, 13, LOW + 0.2, 0], [4, -36, 13, LOW + 0.15, 0], [30, -40, 13, LOW + 0.1, 0], [58, -34, 13, LOW + 0.05, 0], [78, -30, 13, LOW, 0]];
  const UPPER = [[112, 210, 8, 18.4, 0], [84, 170, 9, 18.2, 0], [70, 130, 10, 18, 0], [96, 92, 11, 17.8, 0], [120, 70, 11, 17.6, 0], [116, 50, 12, 17.3, 0.3], [104, 34, 13, 14.2, 1], [94, 20, 13, LOW + 0.1, 0.3], [88, 8, 13, LOW + 0.05, 0], [84, -14, 13, LOW, 0]], OUT = [[82, -16, 11, LOW, 0], [104, -36, 11, LOW, 0], [130, -58, 11, LOW - 0.4, 0], [164, -72, 11, 12.4, 0], [204, -78, 11, 11, 0.1], [246, -66, 11, 8, 0.2], [290, -52, 11, 3.6, 0.1], [336, -52, 12, 2.2, 0]];
  const water = most(...[STREAM, MAIN, UPPER, OUT].map(L => { const l = lineAt(L.map(q => [q[0], q[1], q[2] / 2])); return (u, v) => -l(u, v); })), upper = lineAt(UPPER.map(q => [q[0], q[1]]));
  const ground = (u, v, h) => { const f = fbm(u / 40, v / 40, 144, 3), k = smooth(70, 130, Math.abs(u) * 0.3 + v) * smooth(60, 24, lag(u, v)); let g = 16.2 + 2.4 * f + 4 * smooth(-30, 30, v) * smooth(130, 40, Math.hypot(u - 70, v - 60)); const w = -water(u, v); g = mix(LOW + 0.8 + (upper(u, v) < 24 && v > 20 ? 4.2 : 0) * smooth(28, 44, v), g, smooth(2, 20, Math.min(w, lag(u, v)))); return g; };
  const parts = (u, v, h) => { const r = rough(u, v), a = A(u, v) + r, g = ground(u, v, h), H = 108 - 22 * smooth(-150, -176, u) - 8 * smooth(10, 30, u) + 4 * noise(u / 14, v / 14, 145) + 9 * smooth(1, 0, Math.abs(u + 40) / 30) * smooth(130, 100, v);
    const ledge = smooth(-10, 10, u + 40) * smooth(140, 100, v); return { g, t: g + Math.max(mesa(a, H, 34, 74), ledge * mesa(a - 13, 70, 34, 60), smooth(-120, -140, u) * mesa(a - 16, 62, 34, 60)), b: g + mesa(B(u, v) + r, 84, 30, 60), c: g + mesa(C(u, v) + r, 74, 28, 54), e: g + mesa(E(u, v) + r, 80, 28, 50) }; }, top = q => Math.max(q.t, q.b, q.c, q.e);
  const LIP = (u, v1) => { let v = 90; while (v < 160 && top(parts(u, v, 14)) < 104) v += 0.5; return [[u, v + 5], [u, v + 1], [u + 0.3, v - 3], [u + 0.8, v1]]; };   // from the edge of the table down to the pool
  const savanna = (u, v) => smooth(20, 60, u + 0.25 * v + 12 * noise(u / 30, v / 30, 146)) * smooth(-120, -70, v);
  return {
    id: 'angel', pic: 'sa-geo-angel', name: 'the Angel Falls', at: [5.6, -62.3], bearing: 200, rim: [[0, -40, 200], [-110, 140, 170], [100, 210, 130], [215, 100, 115], [-250, 180, 100]], fade: 50, fly: [{ name: 'Past the Angel Falls', kind: 'round', way: [[-250, 0, 61.1], [-170, 48, 65.9], [-86, 64, 54], [-4, 54, 41], [80, 10, 46.1], [130, -60, 33]], room: 10 }, { name: 'Between the table mountains', kind: 'between', way: [[60, -120, 30.2], [76, 0, 29.3], [100, 100, 33.7], [158, 200, 40], [200, 300, 60.4]], room: 10 }], water: 'tea', wild: 0,
    top(u, v, h) { return top(parts(u, v, h)); },
    lakes: [{ n: 'the pool of the Angel Falls', level: 40.2, ring: POOL }, { n: 'the Canaima Lagoon', level: LOW, ring: LAG }, { n: 'a lagoon', level: 2, ring: [[326, -40], [350, -34], [366, -50], [352, -66], [330, -62]] }],
    rivers: [{ n: 'the Kerepacupai Stream', p: STREAM }, { n: 'the Churún River', p: MAIN }, { n: 'the Carrao River', p: UPPER }, { n: 'the Carrao River', p: OUT }],
    falls: [{ p: LIP(-86, 84), w: 5 }, { p: LIP(-77, 82), w: 2.2, mist: 0.4 }],
    look(u, v, o) {
      const q = parts(u, v, 14), h = top(q), l = lag(u, v), s = savanna(u, v); o.farm = 0; o.floor = 14; o.biome = 'rain'; o.snow = 400; o.rock = 0; o.wood = 1 - s; o.col = [mix(0.24, 0.74, s), mix(0.46, 0.70, s), mix(0.15, 0.34, s)]; o.c = 0.8; o.style = 'tepui'; o.s = 1;
      if (l < 11 && l > 0.6 && u > 60 && v < 8) { o.style = 'dunes'; o.wood = 0; o.wild = 0; o.s = smooth(11, 7, l); }
    },
    plant: [[5400, (u, v, h, rise, w) => { if (rise > 0.9 || -water(u, v) < 4 || lag(u, v) < 12) return null; const s = savanna(u, v), q = noise(u / 20, v / 20, 147), k = (w * 53) % 1; if (h > 84) return w < 0.35 ? ['tree_jungle', 0.45] : null; if (w > (0.62 + 0.2 * q) * (1 - s) + s * (0.02 + 0.35 * q)) return null; if (-water(u, v) < 13 && v < 10 && k > 0.4) return null; if (s > 0.5) return [k < 0.7 ? 'tree_jungle' : 'tree_palm', 0.6 + 0.3 * k]; return [k < 0.66 ? 'tree_jungle' : k < 0.70 ? 'tree_rainforest' : k < 0.84 ? 'tree_jungle_tall' : k < 0.955 ? 'tree_palm' : 'tree_fern', (v < -84 ? 1.0 : 0.82) + 0.32 * ((w * 191) % 1)]; }]],
    trees: [[-96, -92, 0.62], [-60, -74, 0.55], [-30, -98, 0.6], [26, -86, 0.78], [6, -100, 0.55], [-120, -70, 0.55], [-140, -110, 0.6], [60, -120, 0.4], [112, -112, 0.45]].map(([u, v, s], i) => ['tree_kapok', u, v, s, i * 40]).concat([[100, -58], [108, -52], [90, -62], [116, -24], [120, -36]].map(([u, v], i) => ['tree_palm', u, v, 0.9, i * 70])),
    things: [['lodge', 122, 6, 30, { size: 0.55 }], ['lodge', 138, -4, 10, { size: 0.45 }], ['hut_thatch_a', 130, 22, 0, { size: 0.8 }], ['hut_thatch_b', 148, 14, 60, { size: 0.8 }]],
  };
})();

export default [FITZ, TORRES, PERITO, ACON, COTO, TITI, ATA, MACHU, ANGEL];
