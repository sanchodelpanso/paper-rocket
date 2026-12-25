// The salt flat of Uyuni. (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { fbm, mix, noise, rng, smooth } from './shape.js';

const FLAT = 48, ISLE = [-52, 62], VOLCANO = [34, 292];
// A volcano or a mountain: a cone that steepens toward its top, with gullies running down it.
const cone = (u, v, [a, b], r, H, n, seed, flat = 0) => {
  const x = u - a, y = v - b, d = Math.hypot(x, y) / r; if (d > 1.25) return 0; const t = Math.atan2(y, x), g = Math.abs(((t / 6.283 * n + 0.35 * noise(d * 3, t * 1.4, seed) + 100) % 1) * 2 - 1), k = Math.max(0, 1 - d);
  return H * Math.min(1 - flat, k ** 1.25 * (1 + 0.1 * noise(x / 40, y / 40, seed))) * (1 - 0.20 * g * smooth(0, 0.3, k) * smooth(1, 0.7, k)) + 5 * fbm(x / 24, y / 24, seed + 3, 3) * smooth(0, 0.16, k);
};
const hills = (u, v) => Math.max(cone(u, v, VOLCANO, 205, 96, 9, 21, 0.12), cone(u, v, [150, 262], 96, 38, 5, 22), cone(u, v, [-72, 276], 100, 38, 6, 23), cone(u, v, [84, 214], 62, 18, 4, 29), cone(u, v, [2, 214], 54, 15, 5, 30));
const far = (u, v) => Math.max(cone(u, v, [-196, 262], 110, 62, 7, 24), cone(u, v, [-262, 214], 80, 40, 6, 25), cone(u, v, [236, 236], 100, 66, 7, 26), cone(u, v, [290, 170], 76, 40, 6, 27));
const isleAt = (u, v) => Math.hypot((u - ISLE[0]) / 47, (v - ISLE[1]) / 33) + 0.10 * noise(u / 14, v / 14, 31);
const isle = (u, v) => { const d = isleAt(u, v); return d > 1 ? 0 : 23 * (1 - d) ** 0.8 * (0.8 + 0.35 * noise(u / 9, v / 9, 32)) + 2.2 * smooth(1, 0.9, d) + 1.6 * noise(u / 4, v / 4, 33) * smooth(1, 0.8, d); };
export const UYUNI = {
  id: 'uyuni', pic: 'sa-geo-uyuni', name: 'the Salar de Uyuni', at: [-20.413, -68.164], bearing: 270, rim: [[0, 30, 235], [34, 290, 200], [-215, 240, 125], [245, 215, 120]], fade: 55, clear: [[0, 30, 235], [34, 290, 200], [-215, 240, 125], [245, 215, 120]], cap: 100, kind: 0.08, wild: 0,
  top: (u, v) => FLAT + 0.08 * noise(u / 30, v / 30, 40) + Math.max(isle(u, v), hills(u, v), far(u, v)),
  look(u, v, o) {
    const m = hills(u, v), f = far(u, v), i = isle(u, v), h = Math.max(m, f, i); o.biome = 'steppe'; o.farm = 0; o.wood = 0; o.floor = FLAT - 20; o.snow = 400;
    if (isleAt(u, v) < 1.1) { o.rock = 0; o.style = 'redearth'; o.s = 0.75; o.col = [0.50, 0.38, 0.20]; o.c = 1; } else if (m > 0.7 && m >= f) { o.rock = 1; o.tone = 0; o.snow = 132; o.style = 'stripes'; o.s = 1; o.col = [0.78, 0.60, 0.36]; o.c = 1; } else if (f > 0.7) { o.rock = 1; o.tone = 1; o.snow = 82; o.style = 'greywall'; o.s = 1; o.col = [0.46, 0.46, 0.46]; o.c = 1; } else {
      o.rock = 0; o.style = 'salt'; o.s = 1; o.water = 'mirror'; o.col = [0.93, 0.93, 0.90]; o.c = 1;
      // wet: two long pools across the flat, one in front of the island, one from the hotel to the volcano's foot
      const wave = 9 * noise(u / 45, 1.5, 44) + 5 * noise(u / 17, 3.5, 45); o.w = Math.max(smooth(20, 30, v + wave) * smooth(118, 100, v + wave * 0.6), smooth(140, 150, v + wave) * smooth(205, 190, v - wave)) * (1 - smooth(-60, -100, u) * smooth(60, 40, v)); if (v < 60 && u > 34) o.w *= smooth(26, 44, v);
    }
  },
  fly: [
    { name: 'low over the mirror, between the hotel and the salt cones', kind: 'between', way: [[-20, -160, 14], [-12, -120, 11], [-6, -75, 10], [4, -20, 10], [10, 50, 12], [30, 120, 22]] },
  ],
  things: [['salt_hotel', 58, -18, 18, { sink: 0.05 }], ...[[-98, -34], [-80, -46], [-60, -58], [-92, -62], [-70, -78], [-112, -52]].map(([u, v]) => ['salt_cones', u, v, 0, { sink: 0.02 }])],
  trees: [
    ...[[-78, 52], [-72, 66], [-66, 58], [-64, 74], [-60, 48], [-56, 78], [-54, 62], [-50, 50], [-46, 66], [-44, 54], [-40, 74], [-36, 60], [-32, 66], [-30, 54], [-70, 48], [-48, 80], [-58, 70], [-26, 60]].map(([u, v], i) => ['tree_cardon', ISLE[0] + (u - ISLE[0]) * 1.3, ISLE[1] + (v - ISLE[1]) * 1.3, 1.1 + 0.7 * ((i * 0.618) % 1)]),
    ...[[-84, 50], [-76, 42], [-62, 39], [-50, 38], [-40, 42], [-30, 46], [-22, 54], [-20, 64], [-88, 62], [-56, 58], [-44, 70], [-68, 70]].map(([u, v], i) => [i % 2 ? 'tree_rock_big' : 'tree_boulders', ISLE[0] + (u - ISLE[0]) * 1.3, ISLE[1] + (v - ISLE[1]) * 1.3, 0.6 + 0.8 * ((i * 0.41) % 1)]),
  ],
  plant: [[900, (u, v, h, rise, w) => (isle(u, v) > 0.8 && w < 0.5 ? (w < 0.35 ? ['tree_tussock', 0.9] : ['tree_scrub', 0.8]) : hills(u, v) > 2 && h < 70 && w < 0.10 ? 'tree_tussock' : null)]],
};
export default [UYUNI];
