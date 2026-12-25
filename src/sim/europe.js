// Europe: its own fine map of the coast, the shape of its shores, Iceland's glaciers, its climate and its farm land. Pure maths, no three.js (also
// runs in Node). Mountains are in ranges.js, rivers and lakes in inlandEurope.js (made by tools/inlandeurope.mjs).
import { GROWN } from './size.js';
import { smooth, clamp, noise } from './ridges.js';

// The coast map (in assets/earth.json, made by tools/earth.mjs; Asia has one like it, asia.js): signed metres to the sea every 10 m. The map of the whole Earth has one pixel
// per 35 m, too coarse for Greece's islands, Denmark or a fjord. A byte holds the root of the distance, so it is fine at the shore and coarse far
// from it: value = 128 ± 127 √(metres / FAR).
export const mapOf = C => ({ ...C, W: Math.round((C.lon1 - C.lon0) / C.dlon), H: Math.round((C.lat1 - C.lat0) / C.dlat), metres: Float32Array.from({ length: 256 }, (_, b) => Math.sign(b - 128) * ((b - 128) / 127) ** 2 * C.far) });
export const COAST = mapOf({ lat0: 33, lat1: 72.5, lon0: -26, lon1: 56, dlat: 0.1 / GROWN, dlon: 0.15 / GROWN, far: 400 });
export const coastByte = (m, C = COAST) => Math.max(1, Math.min(255, Math.round(128 + Math.sign(m) * 127 * Math.sqrt(Math.min(1, Math.abs(m) / C.far)))));
export function mapCoast(C, A, lat, lon) {   // metres to the coast from such a map, + on land
  const { W, H, metres } = C, fx = clamp((lon - C.lon0) / C.dlon - 0.5, 0, W - 1.001), fy = clamp((C.lat1 - lat) / C.dlat - 0.5, 0, H - 1.001), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * W + i;
  return (metres[A[k]] * (1 - u) + metres[A[k + 1]] * u) * (1 - v) + (metres[A[k + W]] * (1 - u) + metres[A[k + W + 1]] * u) * v;
}
// How much of the coast comes from this map (0..1): all of it inside, handing over to the others at its edges, and to the pole's map near Greenland.
export function euroShare(lat, lon) {
  if (lat < 33 || lat > 72.4 || lon < -26 || lon > 56) return 0;
  return smooth(33, 34.5, lat) * (1 - smooth(71.6, 72.4, lat)) * smooth(-26, -25, lon) * (1 - smooth(54.5, 56, lon)) * (1 - smooth(67, 68.5, lat) * (1 - smooth(-14, -11, lon)));
}
export const euroCoast = (A, lat, lon) => mapCoast(COAST, A, lat, lon);

// ---------- The shape of the shores ----------
export const soft = (v, a, b, e) => smooth(a - e, a + e, v) * (1 - smooth(b - e, b + e, v));
// The boxes of a list that can reach the 2° cell a place lies in, found once for each cell (`pad`: how far a box reaches beyond its edges): most places lie in none.
const NONE = [];
export function boxesNear(list, lat, lon, pad) {
  const G = list.near ||= new Array(91 * 200), j = (lat + 90) >> 1, i = (lon + 200) >> 1, c = j * 200 + i; if (G[c]) return G[c];
  const la = j * 2 - 90, lo = i * 2 - 200, near = list.filter(b => la + 2 > b[0] - pad && la < b[1] + pad && lo + 2 > b[2] - pad * 2 && lo < b[3] + pad * 2); return (G[c] = near.length ? near : NONE);
}
export function most(list, lat, lon, e) {
  let m = 0;
  for (const B of boxesNear(list, lat, lon, 2.5)) { const a = B[0], b = B[1], c = B[2], d = B[3], k = B[4] ?? 1; if (k > m && lat > a - e && lat < b + e && lon > c - e && lon < d + e) m = Math.max(m, k * soft(lat, a, b, Math.min(e, (b - a) * 0.3)) * soft(lon, c, d, Math.min(e, (d - c) * 0.3))); }
  return m;
}
// How many times steeper than elsewhere on Earth the land climbs out of the sea, how many times faster the sea gets deep, and how high (m) the ground rises
// right behind the shore: broad sandy beaches where they are in life, rocky islands that stand up at once, fjords as deep as their walls are high.
// Boxes: lat a, b, lon a, b, land, bed, rise.
const SHORE0 = [2.2, 1.5, 0], SHORES = [
  [58.4, 65.4, 4, 12.6, 5, 7, 4], [64.6, 71.9, 10.6, 20, 5, 7, 7], [69, 71.9, 19, 31.6, 4.5, 6, 5],   // Norway
  [34.7, 40.7, 19, 28.6, 6, 2.6, 10], [42, 45.6, 13.4, 18.8, 6, 2.6, 7], [39.4, 41, 13.8, 16, 4, 2.6, 5],   // Greece and its islands, Dalmatia, Amalfi
  [38, 43.2, 7.9, 10.1, 4, 2.4, 5], [38.4, 40.3, 1, 4.6, 4.5, 2.4, 6], [42.9, 44.7, 6.2, 10, 4, 3, 5],     // Corsica and Sardinia, the Balearics, the Riviera
  [55, 58.9, -8.2, -4.8, 5, 3, 7], [58.6, 62.8, -8.2, 0, 7, 3, 9], [51.2, 55.6, -11, -8.2, 4, 2.4, 6],     // the Hebrides, Faroe, Orkney and Shetland, the west of Ireland
  [49.8, 52.2, -6, -2.8, 3.4, 1.8, 5], [47.4, 49.3, -5.4, -1.4, 3, 1.6, 3], [42.8, 44, -9.6, -1.8, 3, 2, 4], [50.4, 51.3, 0.2, 1.8, 4, 1.4, 5],   // Cornwall, Brittany, the north of Spain, the white cliffs of Dover
  [58.7, 60.9, 17.4, 23.8, 5, 1.5, 3], [54.4, 56.6, 9.3, 12.9, 3, 1.2, 1.5], [56.5, 59.3, 18, 23.6, 3, 1.2, 1],   // the islands of the Baltic Sea
  [63, 66.9, -25, -13, 2.4, 2, 1], [65, 66.9, -24.8, -21, 5, 5, 5], [65.3, 66.6, -19.8, -17.6, 4, 4, 4], [64.2, 65.9, -15.2, -13.1, 4.5, 4.5, 4],   // Iceland
  [35.4, 37.4, 27, 36.2, 4, 2.4, 4], [40.9, 42.5, 31, 41.8, 3.4, 2.6, 4], [44.1, 44.9, 33.4, 35.4, 4, 2.6, 4],     // the south and north of Turkey, Crimea
  [51.1, 53.9, 3.1, 8.6, 1.3, 0.9, 0], [43.3, 45.7, -2, -1, 1.2, 1.1, 0], [53.7, 55, 13, 21.4, 1.4, 1.1, 0], [42.4, 43.6, 3, 4.9, 1.3, 1.1, 0], [43.6, 45.7, 12, 13.3, 1.3, 0.9, 0],   // the beaches of Holland, the Landes, the Baltic, Languedoc and the Adriatic
];
const _shore = [1, 1, 0];
export function shoreShape(lat, lon) {   // [land, bed, rise]; the answer is reused
  let a = SHORE0[0], b = SHORE0[1], c = 0; const e = 0.45;
  for (const [la0, la1, lo0, lo1, l, w, r] of SHORES) if (lat > la0 - e && lat < la1 + e && lon > lo0 - e && lon < lo1 + e) { const k = soft(lat, la0, la1, e) * soft(lon, lo0, lo1, e); a += (l - a) * k; b += (w - b) * k; c += (r - c) * k; }
  const s = euroShare(lat, lon); _shore[0] = 1 + (a - 1) * s; _shore[1] = 1 + (b - 1) * s; _shore[2] = c <= 0 ? 0 : c * s * Math.max(0.25, 0.72 + 0.75 * noise(lat * 2.7, lon * 2.1, 81)); return _shore;   // no two islands equally high
}

// ---------- Iceland ----------
export const inIceland = (lat, lon) => lat > 62.8 && lat < 67.2 && lon > -25.6 && lon < -12.4;
// Its glaciers, shallow domes of ice on the highland with tongues reaching down from them: lat, lon, half as long north–south and east–west (degrees), how high (m).
const GLACIERS = [[64.5, -16.9, 0.56, 1.75, 13], [64.72, -20.3, 0.32, 0.62, 8.5], [64.88, -18.85, 0.27, 0.56, 8.5], [63.72, -19.1, 0.2, 0.55, 7.5]];   // Vatnajökull, Langjökull, Hofsjökull, Mýrdalsjökull
export function glacierIce(lat, lon) {   // how much ice stands on the ground there (m), 0 where none
  if (lat < 63.2 || lat > 65.6 || lon < -21.6 || lon > -14.6) return 0; let h = 0;
  for (const [a, b, p, q, top] of GLACIERS) {
    const w = 0.3 * noise(lat * 5.5, lon * 2.4, 71) + 0.16 * noise(lat * 13, lon * 5.6, 72), q0 = Math.hypot((lat - a) / p, (lon - b) / q), r = q0 + w * smooth(0.35, 0.9, q0);
    if (r < 1) h = Math.max(h, 1.3 * smooth(1, 0.94, r) + top * (1 - Math.max(0, r) ** 1.7));
  }
  return h;
}

// ---------- Climate, farms and woods ----------
// Callers hand in latitude and longitude nudged by noise (zoneLL), so that borders wander, unless a coast or a mountain decides.
// Europe with the south of Turkey, the Caucasus and Russia up to the Urals; the African shore opposite and the Levant are not part of it.
export const inEurope = (lat, lon) => lon > -27 && lon < 62 && lat < 73 && lat > (lon < -1.6 ? 35.95 : lon < 11.6 ? 37.7 : lon < 35.6 ? 34.4 : lon < 45 ? 36.6 : 38.4) && !(lon > 49 && lat < 45);
// The Gulf Stream keeps it warm: pine forest and tundra begin farther north than elsewhere, by so many degrees.
export const mild = (lat, lon) => (lat < 40 || lon < -13 || lon > 72 ? 0 : smooth(40, 48, lat) * (8.5 - 5.5 * smooth(28, 52, lon)) * (1 - smooth(60, 72, lon)));
// Dry golden grass: Spain's high plain and its south, the Mediterranean in summer, Anatolia, the steppes by the Black Sea and the Caspian Sea.
const SUNNY = [
  [38.6, 42.3, -6.4, -1.4, 0.8], [36.9, 39.8, -7.6, -3, 0.62], [36.6, 38.9, -3.4, -0.2, 1], [41.1, 42.1, -1.8, 0.7, 0.7],     // the Meseta, Andalusia and Extremadura, Almería and Murcia, the Ebro
  [36.6, 38.3, 12.4, 15.5, 0.75], [39.9, 41.6, 15.6, 18.6, 0.55], [38.9, 41, 8.2, 9.8, 0.5], [34.8, 39.4, 21.2, 28.6, 0.8],     // Sicily, Apulia, Sardinia, Greece and its islands
  [37.3, 40.5, 30.4, 40.5, 0.85], [34.4, 35.8, 32, 34.7, 0.85], [44, 48.8, 42.4, 54, 0.9], [45.3, 47.4, 31, 40, 0.4],          // Anatolia, Cyprus, the Caspian and the Black Sea steppe
];
export const sunny = (lat, lon) => (lon > -10 && lon < 56 && lat > 33 && lat < 50.5 ? most(SUNNY, lat, lon, 0.7) : 0);

export const FARMS_EU = [
  [46.4, 50.3, -1.2, 5.4], [43.4, 45.6, -0.7, 1.8], [51, 53.9, -2.9, 1.3], [52.1, 54, -8.6, -6.4],                       // France, the southwest, England, Ireland
  [51.6, 53.4, 4.3, 7], [51.4, 53.9, 8, 15], [47.9, 49.4, 10.2, 13.2], [54.8, 57.2, 8.3, 10.8], [55.3, 56.3, 12.8, 14.4],      // Holland, the north of Germany, Bavaria, Denmark, Scania
  [50.6, 53.9, 15, 23.6], [54.6, 57, 21.8, 26.5, 0.85], [46.8, 51.6, 25.5, 40.5], [47.4, 53.4, 38, 47.5], [44.9, 46.9, 37.8, 41.6],  // Poland, the Baltic, Ukraine, Russia's black earth, the Kuban
  [45.8, 48.1, 17, 22.4], [43.5, 45.1, 22.8, 28.6], [44.6, 45.8, 7.6, 12.4], [42.8, 44, 10.4, 12.2],                         // Hungary, Wallachia, the Po valley, Tuscany
  [36.9, 38.3, -6.4, -3.6], [38.6, 40.1, -4.2, -1.4], [41, 42.4, -6, -3.4], [41.2, 42.2, -1.9, 0.9], [37.8, 39.4, -8.7, -7],     // Andalusia, La Mancha, Castile, the Ebro, Alentejo
  [40.7, 41.9, 14.8, 17.4], [39.2, 41.3, 21.4, 23.6], [41.2, 42.6, 24.6, 28], [37.6, 39.8, 27, 30], [37.4, 39.4, 32, 35], [36.6, 37.4, 34.8, 36.2],   // Apulia, Thessaly and Macedonia, Thrace, Turkey
  [58, 60.1, 14, 18], [60.2, 62.4, 21.6, 25, 0.8], [56, 57.7, -3.6, -1.8], [43.4, 44.4, 3.9, 6.6],                          // Sweden's Mälaren, Finland's coast, the east of Scotland, Provence
];
export const farmEurope = (lat, lon) => most(FARMS_EU, lat, lon, 0.6);
const WOODS_EU = [
  [58, 68.3, 12, 33], [59, 66.5, 33, 64], [60.4, 62.5, 8.5, 13], [54.5, 61, 27, 64, 0.95],                                   // the pine forests of Scandinavia, Finland and Russia
  [56.3, 58.8, 12.6, 17], [56.6, 59.4, 21.5, 28], [51.2, 53.8, 23.4, 31.5, 0.9],                                         // Småland, Estonia and Latvia, Polesia and Białowieża
  [47.4, 49.2, 6.6, 8.8], [49.6, 50.8, 4.6, 7.6], [50.2, 52, 9, 11.6], [47.3, 48, 9.6, 15], [48.3, 50.9, 12.2, 16.6, 0.9],         // the Black Forest and the Vosges, the Ardennes, the Harz, the foot of the Alps, Bohemia
  [45.2, 49.9, 18.4, 26.4], [43.6, 46.4, 14, 19.4], [41.3, 42.8, 22.8, 25.6], [41.8, 44.4, 10.2, 14.6, 0.75],                      // the Carpathians, the Dinaric Alps, the Rhodope, the Apennines
  [43.6, 45.4, -1.5, -0.3], [44, 46.6, 1.8, 4.6, 0.8], [42.6, 43.5, -2.2, 2.8], [42, 43.7, -9.2, -4.4], [41.7, 43, 8.4, 9.6, 0.8],     // the Landes, the Massif Central, the Pyrenees' foot, Galicia and Asturias, Corsica
  [56.4, 58, -6, -3.4, 0.7], [51.8, 53.3, -4.2, -3, 0.6], [40.5, 41.8, 30, 42.5], [42.4, 44.4, 38.4, 46], [53, 63, 55, 62],             // Scotland, Wales, the Pontic coast, the Caucasus, the Urals
];
export const woodsEurope = (lat, lon) => most(WOODS_EU, lat, lon, 0.7);

// Open moorland with heather: the Highlands and Islands, the hills between Scotland and England, Dartmoor, the west of Ireland.
const MOORS = [[56.2, 58.8, -7.8, -3], [54.2, 55.8, -4.6, -1.8, 0.85], [58.6, 62.6, -7.8, -0.4, 0.7], [50.3, 51.3, -5, -3.2, 0.7], [51.6, 55.4, -10.8, -8.8, 0.7], [52, 53.3, -4.4, -3.2, 0.6]];
export const moors = (lat, lon) => most(MOORS, lat, lon, 0.5);

// Which plants a place has: 'taiga' pines and birches, 'alps' spruce, 'leaf' oaks, beeches and birches, 'south' cypresses, umbrella pines and olives, 'moor' heather and few trees, 'bare'.
export function plantsEurope(lat, lon, alpine = 0) {
  if (inIceland(lat, lon) || (lat > 58.4 && lat < 63 && lon < 0)) return 'bare';
  if (lat > 55.3 && lon < -1.5) return 'moor';
  if (lat > (lon < 12 ? 58.5 : lon < 24 ? 57.6 : 56)) return 'taiga';
  if (lat < (lon < -5.5 ? 41 : lon < 3.5 ? 42.5 : lon < 8.5 ? 44.1 : lon < 13 ? 44.4 : lon < 19 ? 43.6 : lon < 30 ? 41.2 : 39)) return 'south';
  return alpine > 0.3 ? 'alps' : 'leaf';
}
