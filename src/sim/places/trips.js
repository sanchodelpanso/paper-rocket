// Places on the way of the jet journey: Kilimanjaro over its landing strip, a wooden village by Tromsø, Barcelona. (u: metres to the right, v: ahead, as the viewer sees it; see README.md)
import { along, fbm, lineAt, mix, noise, smooth } from './shape.js';

// ---- Kilimanjaro, seen from the landing strip in the south: one broad old volcano on the golden plain, woods round its middle, bare ash above, ice on its flat top; Mawenzi, the older broken peak, on the right.
const TOP = 112, PLAIN = 14;
const kibo = (u, v) => {
  const d = Math.hypot(u, (v - 60) * 1.06), a = Math.atan2(v - 60, u), g = noise(a * 2.6, d / 60, 71) * 0.6 + noise(a * 7, d / 34, 72) * 0.4, q = Math.min(1, d / 148);
  let h = TOP * (0.5 * (1 - q) ** 2.1 + 0.5 * (1 - smooth(0, 1, q))) * (1 + 0.07 * g * smooth(0, 0.3, q)); const rim = TOP * 0.86 + 2.5 * noise(a * 1.7, 3, 73);
  if (h > rim) h = rim - 5 * smooth(16, 9, d);   // the crater
  return h;
};
const SPIRES = [[84, 66, 54, 88], [96, 58, 30, 80], [74, 78, 32, 76], [104, 72, 34, 66], [82, 50, 26, 58]];   // Mawenzi: what is left of an older crater, all points and notches
const mawenzi = (u, v) => { let h = 0; for (const [a, b, r, H] of SPIRES) { const d = Math.hypot(u - a, v - b) / r; if (d < 1) h = Math.max(h, H * (1 - d) ** 0.85); } return h * (1 + 0.13 * noise(u / 9, v / 9, 75)); };
const kili = (u, v) => Math.max(kibo(u, v), mawenzi(u, v), 0);
const kilimanjaro = {
  id: 'kilimanjaro', name: 'Kilimanjaro', at: [-3.213, 37.565], bearing: 0, rim: [[0, 30, 232]], fade: 60, wob: 12,
  land(u, v, h) { const m = kili(u, v); return PLAIN + 1.2 * fbm(u / 55, v / 55, 77, 2) + m; },
  look(u, v, o) {
    const m = kili(u, v) + 4 * noise(u / 22, v / 22, 78), a = Math.atan2(v - 60, u);
    o.rock = smooth(48, 62, m); o.tone = -0.25; o.floor = PLAIN; o.snow = PLAIN + 74 + 10 * noise(a * 3, 1, 79) - 16 * smooth(0.2, 0.8, Math.cos(a - 1.1)) + (u > 45 ? 60 : 0);   // ice tongues of different length, longer on the side of the savanna railway, none on Mawenzi
    const g = 0.5 + 0.5 * noise(u / 34, v / 34, 74); o.col = m > 40 ? [0.52, 0.46, 0.26] : m > 13 ? [0.26, 0.42, 0.16] : [0.80 - 0.10 * g, 0.66 - 0.05 * g, 0.30 - 0.04 * g]; o.c = 1; o.wood = smooth(9, 16, m) * smooth(46, 36, m) * 0.9; o.farm = 0; o.biome = m > 12 && m < 42 ? 'forest' : 'steppe';
    o.wild = m > 14 && m < 38 ? 0.6 : 0;
  },
  plant: [
    [560, (u, v, h, rise, w) => (h < PLAIN + 7 && rise < 0.14 && noise(u / 40, v / 40, 80) > -0.25 ? ['tree_acacia', 0.8 + 0.5 * w] : null)],
    [900, (u, v, h, rise, w) => (h > PLAIN + 11 && h < PLAIN + 42 && rise < 0.75 ? ['tree_jungle', 0.55 + 0.35 * w] : null)],
    [900, (u, v, h, rise, w) => (h < PLAIN + 8 && rise < 0.2 ? ['tree_tuft', 0.9 + 0.7 * w] : null)],
    [60, (u, v, h, rise) => (h < PLAIN + 9 && rise < 0.3 ? ['tree_boulders', 1] : null)],
  ],
  fly: [
    { name: 'round the mountain below the ice', kind: 'round', way: [[-150, -150, 40], [-165, -20, 45], [-150, 120, 45], [-60, 215, 45], [70, 210, 45], [165, 110, 45], [160, -20, 45], [70, -140, 40], [-60, -190, 40]] },
    { name: 'between the two peaks', kind: 'between', way: [[-10, -190, 40], [15, -90, 45], [40, 0, 38], [48, 62, 26], [44, 130, 38], [20, 220, 45]] },
  ],
};

// ---- Barcelona from the sea: a grid of warm houses behind a palm promenade, a hill with a church behind the town. A mission flies a banner over it.
const coast = (u, v) => v + 58 + 7 * noise(u / 70, 3, 81) + 3 * noise(u / 24, 5, 82), hill = (u, v) => 46 * Math.exp(-(((u + 60) / 62) ** 2 + ((v - 172) / 38) ** 2)) + 34 * Math.exp(-(((u - 70) / 70) ** 2 + ((v - 190) / 34) ** 2)) + 26 * Math.exp(-(((u + 128) / 26) ** 2 + ((v + 12) / 34) ** 2));   // Tibidabo and its neighbours; Montjuïc on the left by the harbour
const barcelona = {
  id: 'barcelona', name: 'Barcelona', at: [41.297, 1.365], bearing: 315, rim: [[0, 30, 165], [0, 130, 130], [95, 60, 125]], fade: 45, wob: 12,
  land(u, v, h) {
    const s = coast(u, v); if (s < 0) return Math.max(-9, -1.6 + 0.12 * s); const flat = -1.6 + 0.085 * Math.min(s, 18) + 1.5 * smooth(15, 23, s) + 0.02 * s;   // a wide flat beach, then a low step up to the town
    return flat + hill(u, v) * smooth(4, 30, s) + 1.4 * fbm(u / 30, v / 30, 83, 2) * smooth(2, 12, hill(u, v));
  },
  look(u, v, o) {
    const m = hill(u, v), s = coast(u, v); o.rock = 0; o.col = m > 5 ? [0.36, 0.48, 0.20] : [0.55, 0.62, 0.28]; o.c = 0.55; o.farm = 0; o.wood = smooth(7, 14, m) * 0.7; o.biome = 'meadow'; if (s < 18) { o.wild = 0; o.biome = 'desert'; o.col = [0.86, 0.74, 0.50]; o.c = 1; } else o.wild = m > 6 ? 0.8 : 0.1;
  },
  city: {
    at: [4, 20], size: 2, pattern: 'city', style: 'bcn', seed: 5411, turn: 0, square: [0, 18], monument: ['fountain', 1.2],
    guide: [[-150, -58], [-100, -60], [-50, -62], [0, -60], [50, -58], [100, -56], [150, -58]].map(([u, v]) => [u, v - coast(u, v) + 1]), avenue: 34, sets: { promenade: { from: 0.1, to: 0.92, at: 24, plain: true } },
    slots: [{ at: 'head', kind: 'cor_capuchin' }, { at: 'left', kind: 'cor_cabildo' }, { at: 'right', kind: 'city_eu_clock' }], keep: (u, v) => coast(u, v) > 24 && hill(u, v) < 5,
  },
  things: [['mvd_fort', -128, -12, 0, { sink: 0.6 }], ['ssa_church', -60, 172, 0, { sink: 1 }], ['ship_schooner', 62, -104, 25, { h: 'water' }], ['ship_schooner', -40, -128, 160, { h: 'water' }], ['pier', -84, -78, 0, { h: 'water', sink: 0 }]],
  plant: [[220, (u, v, h, rise, w) => (hill(u, v) > 5 && rise < 0.6 ? ['tree_umbrella', 0.7 + 0.4 * w] : null)], [90, (u, v, h, rise, w) => (hill(u, v) > 3 && rise < 0.5 ? ['tree_cypress', 0.8 + 0.4 * w] : null)]],
  fly: [
    { name: 'along the beach, past the balconies', kind: 'over', way: [[-190, -95, 34], [-120, -78, 24], [-60, -62, 18], [0, -56, 17], [60, -56, 17], [120, -62, 22], [190, -90, 34]] },
    { name: 'over the square and up past the church on the hill', kind: 'over', way: [[0, -190, 40], [0, -100, 38], [0, 0, 48], [-8, 90, 45], [-20, 170, 36], [-30, 240, 40]] },
  ],
};

// ---- A fishing village by Tromsø, seen from the strip in the fjord: red, yellow and white houses of wood round a small harbour, a white church, steep snowy mountains close behind.
const bay = (u, v) => v + 6 + 20 * Math.exp(-(((u + 4) / 30) ** 2)) * -1 + 8 * noise(u / 48, 7, 91) + 2.5 * noise(u / 17, 9, 92);
const alps = (u, v) => { const r = (a, b, w, H) => H * Math.max(0, 1 - Math.hypot((u - a) / w, (v - b) / (w * 0.72))) ** 1.12; return Math.max(r(-58, 92, 62, 84), r(18, 108, 70, 104), r(84, 78, 54, 72), r(-8, 70, 34, 30)) * (1 + 0.16 * noise(u / 13, v / 13, 93)) + 3.5 * Math.abs(noise(u / 7, v / 7, 94)) * smooth(10, 30, r(18, 108, 70, 104) + r(-58, 92, 62, 84)); };
const VILLAGE = [[-62, 24], [-44, 21], [-46, 38], [-28, 34], [-30, 50], [-10, 38], [8, 37], [-8, 53], [26, 30], [24, 47], [42, 24], [44, 40], [60, 19], [62, 36]];
const tromso = {
  id: 'tromso', name: 'a fishing village near Tromsø', at: [69.672, 20.487], bearing: 150, rim: [[0, 20, 96], [10, 80, 100]], fade: 40, wob: 9,
  land(u, v, h) { const s = bay(u, v); if (s < 0) return Math.max(-10, -1.6 + 0.28 * s); const base = -1.6 + Math.min(2.4, 0.5 * s) + 0.035 * s, m = alps(u, v); return base + m * smooth(30, 62, s) + 0.5 * noise(u / 18, v / 18, 95) * smooth(0, 10, s); },
  look(u, v, o) {
    const s = bay(u, v), m = alps(u, v) * smooth(30, 62, s); o.rock = Math.max(smooth(8, 16, m), s < 7 ? 0.8 * smooth(0.1, 0.5, noise(u / 14, v / 14, 96)) : 0); o.tone = 0.9; o.floor = 2; o.snow = 34 + 7 * noise(u / 20, v / 20, 97); o.col = [0.36, 0.50, 0.24]; o.c = 0.6; o.farm = 0; o.wood = 0; o.biome = 'boreal'; o.wild = 0;
  },
  things: [['pat_church', 0, 66, 0, { sink: 0.5, tint: '#ffffff' }], ['pier', -4, -6, 0, { h: 'water', sink: 0 }], ['ship_schooner', 24, -26, 200, { h: 'water', size: 0.8 }], ['ush_light', -84, -22, 0, { h: 'water', sink: 0 }]],
  build({ set, r }) {
    const kinds = ['cabin_red', 'ush_house_b', 'pat_house_a', 'cabin_red', 'ush_house_d', 'pat_house_c'], tints = ['#c8442f', '#e9b23c', '#ffffff', '#b93a2c', '#f3efe2', '#4f7d95'];
    VILLAGE.forEach(([u, v], i) => set(kinds[i % 6], u, v, r() * 32 - 16, { tint: tints[(i * 5 + 1) % 6], sink: 0.35 }));
    [[-24, 14, 6], [-15, 17, 2], [8, 17, -4], [17, 13, -10], [-34, 9, 14]].forEach(([u, v, t], i) => set(['chi_house_a', 'chi_house_b', 'chi_house_c'][i % 3], u, v - 6, t, { h: 'water', sink: 0 }));   // boat houses on stilts
  },
  paths: [{ p: [[-78, 26], [-54, 29], [-20, 43], [10, 45], [34, 38], [70, 27]], w: 4, kind: 'dirt' }],
  plant: [[200, (u, v, h, rise, w) => (bay(u, v) > 40 && h < 26 && rise < 0.5 ? ['tree_birch', 0.6 + 0.3 * w] : null)], [90, (u, v, h, rise, w) => (bay(u, v) > 34 && h < 30 && rise < 0.6 ? ['tree_pine', 0.55 + 0.3 * w] : null)], [60, (u, v, h, rise) => (bay(u, v) > 3 && rise < 0.5 ? ['tree_boulders', 0.8] : null)]],
  fly: [{ name: 'low over the harbour, between the lighthouse and the pier', kind: 'between', way: [[-170, -130, 38], [-110, -84, 28], [-50, -52, 19], [10, -46, 18], [70, -66, 24], [130, -110, 35]] }],
};

export default [kilimanjaro, barcelona, tromso];
