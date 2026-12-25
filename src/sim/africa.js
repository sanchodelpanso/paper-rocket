// Africa: its own fine map of the coast, the shape of its shores, its sand seas, its climate (desert, golden savanna, rainforest), the green ribbons along its
// rivers, farm land, woods and plants. Pure maths, no three.js (also runs in Node). Africa here is everything south of Europe's border (europe.js, inEurope) and west of
// the Red Sea (asia.js, inAsia), with Madagascar, the Canary Islands and Cape Verde. Mountains and volcanoes are in ranges.js, rivers and lakes in inlandAfrica.js (made by
// tools/inlandafrica.mjs).
import { PER_DEG, GROWN } from './size.js';
import { smooth, noise } from './ridges.js';
import { mapOf, mapCoast, most, soft, euroShare, inEurope } from './europe.js';
import { asiaShare, inAsia, roam, sandSea } from './asia.js';
import RIVERS from './inlandAfrica.js';

const M = PER_DEG, D2R = Math.PI / 180;   // metres per degree

// The coast map (last in assets/earth.json, made by tools/earth.mjs), like Europe's: signed metres to the sea, 11.5 m a cell.
export const COAST_AF = mapOf({ lat0: -37, lat1: 36.04, lon0: -26, lon1: 58.48, dlat: 0.11 / GROWN, dlon: 0.11 / GROWN, far: 400 });
export const africaShare = (lat, lon) => (lat < -37 || lat > 36 || lon < -26 || lon > 58.4 ? 0 : smooth(-37, -36, lat) * (1 - smooth(35, 36, lat)) * smooth(-26, -25.4, lon) * (1 - smooth(57.8, 58.4, lon)) * (1 - smooth(31.8, 32.6, lat) * smooth(28, 30, lon)));   // the sea off Egypt ends it: Cyprus and the Levant are Asia's
export const africaCoast = (A, lat, lon) => mapCoast(COAST_AF, A, lat, lon);

// ---------- The shape of the shores ----------
// As in europe.js: how many times steeper the land climbs out of the sea, how many times faster the sea gets deep, how high (m) the ground rises right behind the shore.
// Most of Africa's coast is one long beach, so few boxes stand out. Boxes: lat a, b, lon a, b, land, bed, rise.
const SHORE0 = [1.7, 1.2, 0], SHORES = [
  [27.5, 29.5, -18.4, -13.2, 5, 4, 6], [32.3, 33.3, -17.6, -16, 6, 4, 8], [14.6, 17.4, -25.6, -22.4, 5, 3.4, 6],                // the Canary Islands, Madeira, Cape Verde
  [-34.9, -33.3, 18, 19.2, 4, 2.6, 4], [-34.4, -33.4, 21.6, 26, 3.4, 2, 4], [-33.2, -30, 27.4, 30.6, 3.6, 2.2, 5],                 // the Cape, the Garden Route, the Wild Coast
  [35, 37.6, -6.4, 11.4, 3.2, 2.2, 3.6], [32.4, 33.2, 20.6, 23.4, 3, 2, 3], [30.4, 32.2, -10, -8.8, 2.6, 1.6, 2.4],               // the Rif and the Tell, the Green Mountain of Libya, the south of Morocco
  [-17.2, -11.8, 47.4, 50.6, 3, 1.8, 3], [-26, -20, 55, 58.2, 5, 3.6, 5], [-13.2, -11, 43, 45.6, 5, 3.6, 5],                      // the north of Madagascar, Réunion and Mauritius, the Comoros
  [3.2, 4.8, 8.4, 9.6, 3.6, 2.4, 4], [-1, 2.2, 6.2, 7.7, 5, 4, 5], [6.8, 9, -13.8, -12.6, 2.6, 1.8, 2.6],                        // Mount Cameroon and Bioko, São Tomé and Príncipe, Sierra Leone
  [30.8, 31.9, 29.6, 32.6, 1, 0.6, 0], [3.9, 6.4, 4.8, 8.2, 1, 0.65, 0], [-19.6, -17.4, 35.4, 37.4, 1, 0.65, 0], [15.6, 17, -17, -15.8, 1, 0.75, 0],   // the great deltas: the Nile, the Niger, the Zambezi, the Senegal
];
const _shore = [1, 1, 0];
export function shoreAfrica(lat, lon) {   // [land, bed, rise]; the answer is reused
  let a = SHORE0[0], b = SHORE0[1], c = 0; const e = 0.35;
  for (const [la0, la1, lo0, lo1, l, w, r] of SHORES) if (lat > la0 - e && lat < la1 + e && lon > lo0 - e && lon < lo1 + e) { const k = soft(lat, la0, la1, e) * soft(lon, lo0, lo1, e); a += (l - a) * k; b += (w - b) * k; c += (r - c) * k; }
  const s = africaShare(lat, lon) * (1 - euroShare(lat, lon)) * (1 - asiaShare(lat, lon)); _shore[0] = 1 + (a - 1) * s; _shore[1] = 1 + (b - 1) * s; _shore[2] = c <= 0 ? 0 : c * s * Math.max(0.25, 0.72 + 0.75 * noise(lat * 2.7, lon * 2.1, 87)); return _shore;
}
// Shores that stand up out of the sea need triangles that follow the water's edge (tools/terrain/bake.mjs); the long beaches do not.
export const rockyShore = (lat, lon) => africaShare(lat, lon) > 0.5 && asiaShare(lat, lon) < 0.5 && euroShare(lat, lon) < 0.5 && SHORES.some(b => b[6] > 2 && lat > b[0] && lat < b[1] && lon > b[2] && lon < b[3]);

// ---------- Where Africa is ----------
export const inAfrica = (lat, lon) => lon > -26 && lon < 58.4 && lat > -37 && lat < 37.7 && !inEurope(lat, lon) && !inAsia(lat, lon);

// ---------- The green ribbons ----------
// In dry country a river is a garden: fields and palms as far as its water reaches, then sand. [name in inlandAfrica.js, half the ribbon's width (m), from lat, to lat]
const RIBBONS = [['the Nile River', 58, 21.4, 31.6], ['the Nile River', 34, 15.4, 21.4], ['the White Nile', 36, 11.5, 16], ['the Blue Nile', 38, 12.4, 16], ['the Senegal River', 40, 14.4, 17], ['the Niger River', 44, 12.6, 17.6], ['the Draa River', 34, 28, 32], ['the Jubba River', 34, -1, 3.4], ['the Shebelle River', 34, -1, 6], ['the Orange River', 26, -30, -27.8], ['the Limpopo River', 22, -26, -21]];
const G0 = -36, L0 = -18, STEP = 0.12, GW = Math.ceil(70 / STEP), GH = Math.ceil(73 / STEP); let _ribbon = null;
function ribbons() {   // drawn once: 0 … 1 in cells of 19 m
  _ribbon = new Float32Array(GW * GH);
  for (const rv of RIVERS.rivers) for (const [name, half, from, to] of RIBBONS) {
    if (rv.n !== name) continue;
    for (let q = 1; q < rv.p.length; q++) {
      const [a0, o0] = rv.p[q - 1], [a1, o1] = rv.p[q]; if (Math.max(a0, a1) < from || Math.min(a0, a1) > to) continue; const c = Math.cos(a0 * D2R), ex = (o1 - o0) * c * M, ey = (a1 - a0) * M, L2 = ex * ex + ey * ey || 1, pad = half * 1.3 / M + STEP;
      for (let j = Math.max(0, Math.floor((Math.min(a0, a1) - pad - G0) / STEP)); j <= Math.min(GH - 1, (Math.max(a0, a1) + pad - G0) / STEP); j++) for (let i = Math.max(0, Math.floor((Math.min(o0, o1) - pad / c - L0) / STEP)); i <= Math.min(GW - 1, (Math.max(o0, o1) + pad / c - L0) / STEP); i++) {
        const px = (L0 + i * STEP - o0) * c * M, py = (G0 + j * STEP - a0) * M, t = Math.max(0, Math.min(1, (px * ex + py * ey) / L2)), d = Math.hypot(px - t * ex, py - t * ey) / half, k = j * GW + i;
        _ribbon[k] = Math.max(_ribbon[k], 1 - smooth(0.72, 1.28, d));
      }
    }
  }
}
export function ribbonAt(lat, lon) {
  if (lat < -30 || lat > 32 || lon < -17 || lon > 47) return 0; if (!_ribbon) ribbons();
  const delta = lat > 29.9 && lat < 31.9 ? 1 - smooth(0.85, 1.15, Math.abs(lon - 31.15) / (0.12 + 0.72 * (lat - 29.9))) : 0;   // the Nile's delta, a green fan
  const fx = (lon - L0) / STEP, fy = (lat - G0) / STEP, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * GW + i, A = _ribbon;
  return Math.max(delta, (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + GW] * (1 - u) + A[k + GW + 1] * u) * v);
}

// ---------- Deserts and sand seas ----------
const DRY_AF = [
  [18.4, 31.4, -13.6, 38.6], [16.6, 26, -17.6, -8], [17.4, 24, 26, 38.4, 0.9], [28.4, 33.6, 9.6, 34, 0.9],                        // the Sahara, its Atlantic side, Nubia, Libya and Egypt up to the sea
  [-28.8, -15.4, 11.4, 15.9], [-30.4, -26, 15, 18.6, 0.8], [10.4, 15.8, 40.2, 43.2], [5.8, 11.8, 46, 51.6, 0.85], [2.2, 5.4, 35.6, 38.8, 0.72],   // the Namib, Namaqualand, Danakil, the Horn, Turkana
];
export const dryAfrica = (lat, lon, edge = 1, wa = 0, wb = 0) => (lat < -32 || lat > 36 || lon > 53 ? 0 : Math.max(smooth(0.05, 0.4, erg(lat, lon)), roam(DRY_AF, lat + wa * 0.5, lon + wb * (lat < -14 ? 0.12 : 0.6), 1.4 * edge, lat < -14 ? 0.3 : 0.9) * (1 - ribbonAt(lat, lon))));   // a sand sea is always desert, or trees grow on its far side
// Dunes: the Great Sand Sea, the ergs of Algeria and Libya, the Ténéré, Mauritania, Erg Chebbi, and the red ones of the Namib.
export const ERGS = [
  [24.6, 29.2, 23.6, 27.6], [30, 33.2, 6, 9.6], [29.4, 31.6, -1.6, 2.8, 0.9], [24.2, 27.4, 10.8, 15], [22.2, 25, 20, 23.2, 0.9], [23.4, 28.4, -7.6, -1.4], [16.6, 21.6, 10, 15.4],
  [17.4, 21.6, -13, -7.2, 0.9], [30.4, 31.6, -4.8, -3.4, 0.95], [19.6, 23.4, -16.2, -13.2, 0.7], [18, 20.4, 27, 30, 0.6], [-26.6, -22.6, 14.4, 16.4],
];
let ergLa = NaN, ergLo = NaN, ergK = 0;   // asked for several times at each place
export const erg = (lat, lon) => { if (lon < -17 || lon > 31 || lat < -27 || lat > 34) return 0; if (lat === ergLa && lon === ergLo) return ergK; ergLa = lat; ergLo = lon; return ergK = roam(ERGS, lat, lon, 0.9, lat < 0 ? 0.15 : 0.8) * (1 - ribbonAt(lat, lon)); };
export const sandAt = (lat, lon) => (lon > 36 ? sandSea(lat, lon) : erg(lat, lon));   // how much of a sand sea a place is, in Africa or Asia
// The dunes of Africa (m over the plain): long ridges across the wind, their crests winding, a gentle back and a steep front, small ones riding on the big; twice as high in the Namib.
export function duneAfrica(lat, lon, s) {
  if (s <= 0) return 0;
  const M = PER_DEG, x = lon * M * Math.cos(lat * D2R), y = lat * M, u = 0.88 * x + 0.47 * y + 30 * noise(x / 260, y / 260, 71), v = 0.88 * y - 0.47 * x;
  const saw = (p, k) => { const f = p - Math.floor(p); return f < k ? 0.6 * smooth(0, 1, f / k) + 0.4 * f / k : 1 - Math.pow((f - k) / (1 - k), 0.85); };
  const big = saw(u / 128 + 0.55 * noise(u / 260, v / 105, 72), 0.72), small = saw(u / 52 + 0.5 * noise(u / 90, v / 50, 74), 0.7), tall = 17 + 6 * noise(u / 420, v / 300, 75);
  return s * (isNamib(lat, lon) ? 1.6 : 1) * (big * tall * (0.6 + 0.4 * smooth(-0.5, 0.2, noise(u / 170, v / 80, 77))) + 1.7 * small * (0.4 + 0.6 * big));
}
export const isNamib = (lat, lon) => lat < -15 && lon < 20 && lon > 10;                 // there the sand is red, and the dunes are the tallest on Earth

// ---------- Climate, farms and woods ----------
// Golden grass with single trees: the Sahel and the Sudan, East Africa, the Kalahari and the Highveld, the west of Madagascar, the dry side of the Atlas.
const SAVANNA = [
  [9.6, 17.8, -17, 36, 0.95], [7.4, 10.4, -9, 32, 0.55], [-8.8, 4.6, 34, 41.6, 0.95], [4, 9.4, 34.4, 47, 0.8], [8.4, 11.6, 42.4, 48, 0.8],
  [-28.4, -17, 13.4, 27.6, 0.95], [-25.6, -15, 26.6, 34.6, 0.8], [-33.4, -27, 18.4, 26.4, 0.9], [-29.6, -25.4, 25.4, 30.4, 0.55], [-17.6, -12.6, 13, 20, 0.6],
  [-25.6, -15.4, 43.4, 46.6, 0.8], [30.4, 35.2, -9.6, 10, 0.75], [27.5, 28.8, -17, -13.4, 0.8], [14.6, 17.4, -25.6, -22.4, 0.9], [-14.6, -8.6, 28, 36, 0.45],
];
export const savanna = (lat, lon) => (lat < -34 || lat > 36.5 || lon > 48.5 ? 0 : roam(SAVANNA, lat, lon, 1.4, -0.9) * (1 - 0.75 * ribbonAt(lat, lon)));
// Rainforest: the Congo, the coast of Guinea, Cameroon and Gabon, the east of Madagascar, the wet side of the Rift.
const RAIN = [[-4.6, 4.2, 9.4, 29.4], [1.6, 7, 8.6, 15], [4.2, 7.9, -13.4, -2.4], [4.2, 7, 2.6, 9.4], [-7.4, -2, 11.4, 21, 0.6], [-25, -13.4, 47.4, 50.6, 1], [-2.6, 1.4, 28.6, 30.4, 0.9], [-1, 2, 6, 8, 1], [6.6, 9.4, -13.4, -10.4, 0.8], [-13, -11, 43, 45.6, 0.9], [-21.4, -19.8, 55, 58.2, 0.7]];
export const rainAfrica = (lat, lon) => (lat < -26 || lat > 10.5 || lon < -14.5 ? 0 : roam(RAIN, lat, lon, 1.1, 0.7, true));

// Land as flat as a table: the Sudd, the Nile's delta, the basin of Chad, the Kalahari, the Congo's middle, the Serengeti, the low land of Mozambique.
const PLAINS = [[5.6, 10.4, 28, 33.4], [29.8, 31.6, 30, 32.6], [11.4, 15.6, 12.6, 19], [-23.4, -17.4, 20.4, 26, 0.9], [-3.4, 2.6, 16, 23.4, 0.8], [-3, -1.4, 34.2, 35.5, 0.85], [-25.4, -15.6, 33.4, 37, 0.7], [20, 28, -9.6, -2, 0.7], [13.2, 16.6, -6, -1.6, 0.85], [13.4, 16.6, -16.8, -13, 0.8], [12.6, 16, 31.6, 34.4, 0.85], [-15.6, -13.4, 22, 24, 0.9], [1, 4.4, 41, 46, 0.7]];
export const plainAfrica = (lat, lon) => Math.max(most(PLAINS, lat, lon, 0.9), lat > 15 ? ribbonAt(lat, lon) : 0);

export const FARMS_AF = [
  [30.4, 31.5, 30.3, 32.1], [13.6, 15.4, 32.5, 33.8, 0.95], [32.4, 34.9, -8.6, -5.2, 0.9], [34.6, 36.9, -1.4, 10.8, 0.8],              // the Nile's delta, the Gezira, Morocco, the Tell of Algeria and Tunisia
  [6.6, 8.8, 2, 8.6, 0.6], [10.6, 13.2, 3.6, 13.4, 0.75], [13.2, 15.4, -16.8, -13.8, 0.8], [10.6, 13, -8.4, 0, 0.6], [13.4, 16, -5.6, -3.6, 0.75], [5.6, 7.6, -7.4, -0.4, 0.5],   // Nigeria, Senegal, Mali and Burkina, the Niger's inland delta, cocoa in Ivory Coast and Ghana
  [7.2, 13.2, 36.8, 40, 0.8], [-1.4, 1.2, 34.6, 37.8, 0.9], [-2.8, 1.8, 29.6, 33.6, 0.8], [-4.4, -2.4, 36, 38, 0.6], [-9.6, -7.6, 32.8, 35.8, 0.6], [-16.4, -12.6, 33.6, 35.6, 0.75],   // Ethiopia, Kenya, Uganda and Rwanda, the foot of Kilimanjaro, the south of Tanzania, Malawi
  [-19.4, -16.6, 29.2, 32.2, 0.7], [-15.8, -13, 27, 29.6, 0.6], [-29, -25.6, 25.6, 30.6, 0.95], [-34.4, -32.4, 18.2, 21, 0.95], [-30.6, -27.6, 30.2, 32.4, 0.8], [-13.4, -11.4, 14.8, 17, 0.6],   // Zimbabwe, Zambia, the Highveld, the wheat and the vines of the Cape, Natal, Angola
  [-21.6, -17.8, 46.2, 47.9, 0.85], [-20.6, -19.9, 57.2, 57.9, 0.9], [4.6, 6.4, 9.6, 11, 0.6],                                      // the rice of Madagascar, Mauritius, the hills of Cameroon
];
export const farmAfrica = (lat, lon) => roam(FARMS_AF, lat, lon, 0.6, 0.45, true);
const WOODS_AF = [
  [-5.4, 4.8, 8.8, 30], [1.6, 7.4, 8.6, 15.6], [4.2, 8.6, -13.4, -2], [4.2, 7.2, 2.6, 9.4], [-8, -4.6, 11.6, 22, 0.6],                  // the Congo, Cameroon, the coast of Guinea
  [-25.2, -13, 47.6, 50.6, 0.95], [-2.8, 1.6, 28.6, 30.6, 0.95], [-14, -8.6, 19.6, 33, 0.62], [-12.4, -8.4, 35.6, 40, 0.6], [6, 9, 34.8, 36.8, 0.85],   // the east of Madagascar, the gorillas' mountains, the miombo, the south of Ethiopia
  [-1, 0.6, 36.4, 37.7, 0.6], [-8.4, -4.4, 36.6, 38.8, 0.6], [-34.3, -33.5, 21.8, 25, 0.9], [-26.2, -23.4, 30.2, 31.2, 0.7], [-20.4, -17.8, 32.4, 33.4, 0.75],   // Mount Kenya, the Eastern Arc, Knysna, the edge of the Drakensberg, Chimanimani
  [35, 36.9, -5.8, -3.8, 0.7], [32.8, 34, -5.8, -4.4, 0.75], [36, 37.3, 4, 9.4, 0.75], [4.4, 7.4, 9.4, 11.6, 0.9], [9.4, 12.6, -13.6, -10.6, 0.55], [28, 28.9, -17.4, -16, 0.6],   // the Rif, the cedars of the Middle Atlas, Kabylia, the hills of Cameroon, Guinea, the laurels of the Canaries
];
export const woodsAfrica = (lat, lon) => roam(WOODS_AF, lat, lon, 0.9, 0.8, true);

export const inMadagascar = (lat, lon) => lat < -11.6 && lat > -26 && lon > 43 && lon < 51;
// Which plants a place has: 'jungle', 'savanna' acacias and baobabs, 'dry' few thorn trees, 'maghreb' cedars, olives, cypresses and date palms, 'cape' proteas, aloes and umbrella pines,
// 'miombo' light woods of broad trees, 'high' junipers and candelabra trees, 'afroalp' giant groundsels, 'madagascar' (its west: baobabs), 'island'.
export function plantsAfrica(lat, lon, alpine = 0, h = 0) {
  if (lat > 30.6 && lon < 12) return 'maghreb'; if (lat > 26 && lon < -13) return 'island'; if (lat > 31.4 && lon > 19 && lon < 24) return 'maghreb';
  if (lat < -31.6 && lon < 25.8) return 'cape'; if (lat < -11 && lon > 43) return lon < 46.6 + 0.12 * (lat + 25) && lon < 51 ? 'madagascar' : 'jungle';
  if (alpine > 0.4 && Math.abs(lat) < 9 && lon > 28 && h > 44) return 'afroalp'; if (rainAfrica(lat, lon) > 0.5) return 'jungle';
  if (lat > 6 && lat < 15 && lon > 36 && lon < 41 && h > 14) return 'high'; if (lat < 9.5 && savanna(lat, lon) < 0.3 && !(lat < -15 && lon < 18.5) && lat > -26) return 'miombo';
  return lat > 16 || (lat < -15 && lon < 18) ? 'dry' : 'savanna';
}
