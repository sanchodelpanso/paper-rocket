// Waterfalls: Iguazú. (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
import { along, fbm, lineAt, mix, noise, ringAt, smooth } from './shape.js';

// ---- Iguazú: a wide river breaks over a horseshoe of cliffs into a gorge, on the left first onto a shelf with a pool, on the right in steps.
const UP = 28.4, SHELF = 15.9, LOW = 8.9;   // the water: upper river, the pool on the shelf, the gorge
const EDGE = [[-118, -4], [-104, 6], [-92, 17], [-76, 20], [-58, 23], [-40, 30], [-26, 33], [-17, 42], [-15, 60], [-14, 80], [-5, 99], [12, 111], [32, 112], [48, 103], [57, 88], [60, 70], [68, 58], [80, 50], [92, 47], [106, 43], [122, 34], [138, 20], [154, 0], [170, -26], [184, -60], [196, -110], [206, -190], [150, -320], [-190, -320], [-190, -40]];
const RUN = [[22, 90, 27], [24, 70, 24], [34, 42, 18], [47, 10, 17], [60, -30, 17], [68, -78, 18], [66, -130, 17], [50, -190, 17], [24, -246, 17]], ARM = [[-16, -56, 9], [12, -67, 10], [42, -76, 11], [66, -84, 14]], NOOK = [[52, 58, 12], [70, 42, 8]];   // the gorge's floor, with half its width
const edge = ringAt(EDGE), run = lineAt(RUN), arm = lineAt(ARM), nook = lineAt(NOOK), pool = ringAt([[-94, 14], [-60, 20], [-36, 28], [-20, 31], [-9, 34], [12, 44], [30, 10], [44, -28], [30, -30], [16, -28], [8, -44], [-30, -40], [-46, -32], [-66, -18], [-90, -4]]);
const PATH = [[-150, 26], [-132, 6], [-118, -14], [-104, -28], [-92, -30], [-80, -42], [-76, -60], [-84, -84], [-96, -112]], SPUR = [[-92, -30], [-78, -26], [-64, -22]], path = lineAt(PATH), spur = lineAt(SPUR);
const gorge = (u, v) => Math.min(run(u, v), arm(u, v), nook(u, v));
function iguazu(u, v) {
  const e = edge(u, v) + 1.6 * noise(u / 9, v / 9, 3), left = smooth(-88, -128, u);
  const high = 29.6 + 1.2 * fbm(u / 40, v / 40, 5, 3) + 1.5 * smooth(120, 260, v);
  let low = 18.2 + 1.8 * fbm(u / 26, v / 26, 8, 3) + 3 * smooth(60, 160, u) * smooth(-80, 10, v);   // the second step on the right, the bank in front on the left
  low = mix(low, 17.0, (1 - smooth(6, 20, pool(u, v))));
  const g = gorge(u, v) + 1.3 * noise(u / 7, v / 7, 11), front = smooth(-150, -230, v);
  low = mix(LOW - 0.4, low, smooth(0.6, 5.2 + 26 * front, g) * 0.86 + 0.14 * smooth(0.5, 16, g));
  return mix(low, high, smooth(-3.0 - 60 * left, 0.8, e));
}
// A fall over the gorge's right bank near (u, v), w metres wide: its lip lies 4.5 m from the water, along the bank.
const SIDE = [[76, 18, 8], [82, 2, 6], [88, -17, 5], [95, -36, 4], [98, -62, 6], [94, -98, 4]];
function lipOf(u, v, w) {
  const e = 1, gu = (gorge(u + e, v) - gorge(u - e, v)) / 2, gv = (gorge(u, v + e) - gorge(u, v - e)) / 2, l = Math.hypot(gu, gv) || 1, k = gorge(u, v) - 5.2, a = u - gu / l * k, b = v - gv / l * k; return [[a + gv / l * w / 2, b - gu / l * w / 2], [a, b], [a - gv / l * w / 2, b + gu / l * w / 2]].sort((p, q) => q[1] - p[1]);
}
export const IGUAZU = {
  id: 'iguazu', pic: 'sa-geo-iguazu', name: 'the Iguazú Falls', at: [-25.521, -53.525], bearing: 60, rim: [[20, 20, 205], [-60, 210, 110], [40, -130, 130]], fade: 75, cap: 22,
  top: iguazu, water: 'green',
  lakes: [
    { n: 'the Iguazú', level: UP, ring: [[-92, 21], [-76, 24.5], [-58, 27.5], [-41, 34], [-28, 37.5], [-21.5, 46], [-19.5, 60], [-18, 82], [-8.5, 103], [11, 115.5], [33, 116.5], [51, 107], [61.5, 90], [64.5, 73], [71, 62.5], [81, 55], [92, 52], [106, 48.5], [124, 58], [118, 82], [92, 104], [76, 128], [60, 158], [30, 178], [-10, 196], [-48, 222], [-82, 262], [-104, 274], [-112, 258], [-104, 214], [-112, 170], [-122, 120], [-124, 76], [-112, 44]],
      isles: [[-92, 78, 8], [-83, 82, 6], [-66, 60, 6.5], [-56, 64, 7], [-47, 50, 8], [-38, 58, 6], [-30, 74, 9], [-34, 88, 7], [-52, 104, 6], [-72, 118, 7], [-24, 122, 8], [-14, 134, 7], [4, 142, 7], [-40, 150, 8], [66, 88, 8], [74, 80, 9], [86, 74, 7], [58, 122, 7], [96, 66, 6], [-86, 160, 8], [-70, 190, 7], [106, 62, 7]] },
    { n: 'the Iguazú', level: SHELF, ring: [[-90, 13], [-74, 16], [-58, 18.5], [-40, 25], [-24, 28], [-14, 34], [-6, 38], [4, 36], [13, 26], [19, 12], [24, -4], [25, -16], [17, -22], [8, -26], [3, -36], [-10, -33.5], [-26, -33], [-42, -26], [-58, -15], [-74, -4], [-86, 4]], isles: [[-20, 24, 5], [-10, 27, 7], [2, 26, 6], [-30, 8, 4], [-22, 4, 3.4], [-52, 4, 3.4], [14, -14, 4], [-40, 12, 2.6]] },
  ],
  rivers: [
    { n: 'the Iguazú', p: [[22, 92, 40, LOW, 0.9], [25, 68, 36, LOW, 0.8], [35, 41, 25, LOW, 0.6], [47.5, 9, 24, LOW, 0.45], [60, -31, 24, LOW - 0.1, 0.5], [68, -78, 25, LOW - 0.2, 0.35], [66, -130, 24, LOW - 0.5, 0.3], [50, -190, 23, 8.1, 0.2], [24, -246, 22, 7.7, 0]] },
    { n: 'the Iguazú', p: [[-15, -56, 11, LOW, 0.8], [12, -67, 12, LOW, 0.5], [42, -76, 13, LOW, 0.4], [66, -84, 14, LOW, 0.3]] },
    { n: 'the Iguazú', p: [[50, 58, 14, LOW, 0.9], [66, 46, 9, LOW, 0.9]] },
  ],
  falls: [
    { lip: [[-91, 17], [-76, 20], [-58, 23], [-40, 30], [-26, 33]], back: 6, ahead: 9 },               // the long curtain on the left, onto the shelf
    { lip: [[-19, 40], [-15, 60], [-14, 80]], back: 6, ahead: 10 },
    { lip: [[-13, 83], [-5, 99], [12, 111], [32, 112], [48, 103], [57, 88]], back: 6, ahead: 11, mist: 3 },   // the throat
    { lip: [[68.5, 58], [80, 50.5]], back: 5, ahead: 10, mist: 0.6 },
    { lip: [[91, 47.5], [106, 43]], back: 5, ahead: 9, mist: 0.6 }, { lip: [[126, 31.5], [135, 23.5]], back: 5, ahead: 9, mist: 0.6 }, { lip: [[152, 2.5], [157, -5]], back: 5, ahead: 9, mist: 0.6 },
...SIDE.map(([u, v, w]) => ({ lip: lipOf(u, v, w), back: 3, ahead: 9, mist: 0.6 })),   // from the step on the right into the gorge
    { lip: [[23, 17], [28, 2], [31, -10]], back: 5, ahead: 9 }, { lip: [[-28, -38], [-12, -38.5], [3, -42.5]], back: 5, ahead: 9 },   // from the shelf into the gorge
  ],
  fly: [
    { name: 'up the gorge and out over the throat', kind: 'between', way: [[40, -230, 24], [58, -170, 16], [68, -105, 13], [64, -50, 13], [50, 5, 14], [36, 45, 20], [22, 90, 34], [8, 150, 24], [-10, 220, 26]] },
    { name: 'along the long curtain', kind: 'over', way: [[-190, -40, 34], [-120, -14, 24], [-60, 4, 20], [-10, 10, 22], [50, 0, 26], [120, -30, 24], [190, -80, 30]] },
  ],
  look(u, v, o) {
    const e = edge(u, v), g = gorge(u, v), on = Math.min(path(u, v), spur(u, v)); o.style = 'wetrock'; o.s = 1; o.biome = 'rain'; o.wood = 0.95; o.farm = 0; o.rock = 0;
    if (on < 6) { o.style = 'redearth'; o.s = smooth(5.5, 1.5, on); o.wild = 0; }
    if (e > 1 && v > 0 || pool(u, v) < 3 && g > 5) o.w = 0;   // the upper river and the pool keep the game's blue
    if (e < -2 && g < 34) o.wild = 0.35;   // open ground on the banks, so the cliffs show
    o.wild = Math.min(o.wild, smooth(1, 5, g) * smooth(1, 4, pool(u, v)));
    o.col = [0.30, 0.50, 0.17]; o.c = 0.35;
  },
  build({ set, r }) {
    const deck = SHELF + 0.5, W1 = [[-64, -21], [-46, -15], [-26, -11], [-12, -13]], W2 = [[-12, -13], [-4, -4], [6, 8]];
    for (const [u, v, a] of [...along(W1, 10), ...along(W2, 10)]) set('walk_deck', u, v, a, { h: deck, sink: 0, room: 0 }); set('walk_view', -10, -17, 90, { h: deck, sink: 0, room: 0 }); set('walk_view', 10, 14, 60, { h: deck, sink: 0, room: 0 });
  },
  trees: [
    ['tree_kapok', -118, 34, 0.95], ['tree_kapok', -96, -4, 1.05], ['tree_kapok', 148, 60, 0.9], ['tree_kapok', 168, 40, 0.85], ['tree_kapok', -140, 70, 0.8], ['tree_kapok', 96, 150, 0.9], ['tree_kapok', 20, -48, 0.42], ['tree_ipe_yellow', -80, -14, 1.1], ['tree_ipe_yellow', 132, 58, 1.1], ['tree_ipe_yellow', 118, -20, 0.9], ['tree_ipe_pink', 110, -8, 0.8], ['tree_ipe_yellow', -108, -52, 0.8],
    ...[[-112, 4], [-100, -14], [-88, -22], [-84, -34], [-70, -30], [-68, -44], [-84, -56], [-92, -44], [-64, -34], [-104, -40], [-70, -62], [-90, -74], [-120, 12], [-128, 22], [-112, -30], [-54, -40], [-46, -44], [30, -36], [90, -90], [-92, 78], [-66, 60], [-56, 64], [-72, 118], [-52, 104]].map(([u, v], i) => ['tree_palm', u, v, 0.8 + 0.3 * ((i * 0.37) % 1)]),
    ...[[-10, 27], [2, 26], [-20, 24], [-47, 50], [-30, 74], [-34, 88], [-24, 122], [-14, 134], [4, 142], [-40, 150], [66, 88], [74, 80], [86, 74], [58, 122], [106, 62], [-86, 160], [14, -40], [26, -42], [34, -48], [16, -32]].flatMap(([u, v], i) => [['tree_jungle', u, v, 0.62 + 0.25 * ((i * 0.61) % 1)], ['tree_fern', u + 3, v - 2, 1.1], ['tree_jungle', u - 3.5, v + 1.5, 0.5]]),
    ...[[-34, 2], [-28, -4], [-44, 8], [-60, 6], [-36, -20], [-22, -22], [-8, -24], [4, -20], [-16, 10], [-2, 12], [-48, -6], [-66, 0], [-12, -30], [10, -8], [40, 30], [52, 40], [30, 52], [46, -4], [74, -50], [80, -70], [84, -88], [82, -104], [50, -60], [46, -100], [-24, -44], [-8, -46], [28, 60]].map(([u, v], i) => [i % 3 ? 'tree_rock_big' : 'tree_boulders', u, v, 0.45 + 0.6 * ((i * 0.43) % 1)]),
  ],
  plant: [
    [2600, (u, v, h, rise, w) => (gorge(u, v) > 2 && gorge(u, v) < 14 && h < 20 ? (rise < 1.3 && w < 0.5 ? 'tree_fern' : w > 0.93 ? ['tree_rock_big', 0.5] : w > 0.86 ? ['tree_jungle', 0.5] : null) : edge(u, v) > -2 && edge(u, v) < 6 && w < 0.5 && rise < 1.5 ? (w < 0.2 ? ['tree_jungle', 0.55] : 'tree_fern') : null)],
    [900, (u, v, h, rise, w) => (gorge(u, v) > 5 && u > 60 && v < 60 && edge(u, v) < -4 && rise < 0.9 ? (w < 0.55 ? ['tree_jungle', 0.75] : w < 0.7 ? ['tree_palm', 0.8] : w < 0.9 ? 'tree_fern' : null) : null)],
  ],
};
export default [IGUAZU];
