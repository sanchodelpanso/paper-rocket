// Asia: its own fine map of the coast, the shape of its shores, its limestone towers and sand seas, its climate, farm land, woods and plants. Pure
// maths, no three.js (also runs in Node). Asia here is everything east of Europe's border (europe.js, inEurope), from the Red Sea to New Guinea and the
// Bering Strait. Mountains and volcanoes are in ranges.js, rivers and lakes in inlandAsia.js and inlandSiberia.js (made by tools/inlandasia.mjs).
import { PER_DEG, GROWN } from './size.js';
import { smooth, clamp, noise } from './ridges.js';
import { mapOf, mapCoast, most, boxesNear, soft, euroShare, inEurope } from './europe.js';

const M = PER_DEG, D2R = Math.PI / 180;   // metres per degree

// The coast map (last in assets/earth.json, made by tools/earth.mjs), like Europe's: signed metres to the sea, 10 m a cell from north to south.
export const COAST_AS = mapOf({ lat0: -12, lat1: 66, lon0: 32, lon1: 164.02, dlat: 0.1 / GROWN, dlon: 0.14 / GROWN, far: 400 });
export const asiaShare = (lat, lon) => (lat < -12 || lat > 66 || lon < 32 || lon > 164 ? 0 : smooth(-12, -10.8, lat) * (1 - smooth(64, 66, lat)) * smooth(32, 33.2, lon) * (1 - smooth(162.4, 164, lon)));
export const asiaCoast = (A, lat, lon) => mapCoast(COAST_AS, A, lat, lon);

// ---------- The shape of the shores ----------
// As in europe.js: how many times steeper the land climbs out of the sea, how many times faster the sea gets deep, and how high (m) the ground rises
// right behind the shore. Boxes: lat a, b, lon a, b, land, bed, rise.
const SHORE0 = [1.9, 1.35, 0], SHORES = [
  [30.4, 45.8, 128.6, 146, 3.8, 2.3, 4.5], [34, 42.6, 127.4, 130.4, 3.8, 2.2, 4], [33.9, 35.4, 125.6, 128, 3.8, 1.5, 4],          // Japan, Korea and its southern islands
  [35.2, 36, 139.6, 140.9, 1.6, 1.2, 0], [37.4, 38.6, 138.4, 139.6, 1.7, 1.3, 0], [42.6, 43.6, 141, 142, 1.8, 1.3, 0],             // the beaches of Kanto, Niigata and Ishikari
  [43.4, 51, 145, 157, 6, 4, 8], [51, 60.4, 157.6, 164, 4.4, 3, 5], [42, 54.4, 130.4, 143.8, 3.4, 2.3, 4], [58.6, 62.4, 139, 157, 3.8, 2.4, 4],   // the Kuril Islands, Kamchatka, Primorye and Sakhalin, the north of the Sea of Okhotsk
  [21.4, 27.6, 111, 120.4, 3, 1.6, 3], [21.8, 25.4, 121, 122.2, 5, 3.4, 6], [20.5, 21.4, 106.6, 108.2, 5, 1.2, 5],                // the south of China, Taiwan's steep east, Ha Long Bay
  [11, 16.4, 108.2, 109.8, 3, 1.9, 3.4], [6.4, 10.4, 97.6, 99.4, 3.6, 1.8, 4], [6.4, 14, 92, 94.4, 3.4, 2, 4],                    // the south of Vietnam, Phuket and Krabi, the Andaman and Nicobar Islands
  [5.4, 19, 116.8, 127, 3.8, 2.3, 4.5], [-6, 2, 118.6, 125.4, 4.4, 2.6, 5], [-9, 3, 125.4, 135, 4.2, 2.6, 5], [-10.8, -7.6, 114.2, 128, 4.4, 2.6, 5.5],   // the Philippines, Celebes, the Spice Islands, Bali to Timor
  [-9, -7.4, 105, 114.4, 3.4, 2.4, 3.4], [-6.2, 6, 94.8, 100.8, 2.8, 2.2, 2], [5, 7.4, 115, 119, 3, 1.8, 3], [-6, -0.4, 140.8, 152, 3.4, 2.4, 4],   // the south of Java, the west of Sumatra, Sabah, the north of New Guinea
  [25.2, 26.6, 55.9, 56.8, 7, 3, 9], [22.4, 25.2, 56.2, 60, 3, 2, 3], [16.4, 17.6, 53, 56, 3.4, 2, 4], [27.6, 29.6, 33.4, 35.2, 4, 3, 5],   // Musandam, Oman, Dhofar, Sinai
  [32.6, 36.4, 35, 36.4, 2.8, 2, 2.4], [15.4, 20.6, 72.4, 74.4, 2.6, 1.5, 2.4], [25, 25.6, 60.4, 66.6, 3, 1.8, 3],                // Lebanon, the Konkan, Makran
  [21, 23.2, 86.4, 92.2, 1, 0.65, 0], [8.4, 10.9, 104.6, 107.2, 1, 0.8, 0], [31.6, 41, 117.4, 122, 1.1, 0.7, 0], [15.4, 17.6, 94.2, 97.2, 1, 0.75, 0],   // the great deltas: Bengal, the Mekong, the Yellow River, the Irrawaddy
  [23.4, 30.6, 47.4, 55, 1.2, 0.8, 0], [-4.4, 3, 100.6, 106.8, 1, 0.8, 0], [-4.4, -2.4, 110, 117, 1, 0.8, 0], [-9, -5, 137.4, 143.8, 1, 0.8, 0], [19.9, 20.9, 105.8, 107, 1.1, 0.8, 0],   // the Persian Gulf, the swamps of Sumatra, Borneo and New Guinea, the Red River
];
const _shore = [1, 1, 0];
export function shoreAsia(lat, lon) {   // [land, bed, rise]; the answer is reused
  let a = SHORE0[0], b = SHORE0[1], c = 0; const e = 0.45;
  for (const [la0, la1, lo0, lo1, l, w, r] of SHORES) if (lat > la0 - e && lat < la1 + e && lon > lo0 - e && lon < lo1 + e) { const k = soft(lat, la0, la1, e) * soft(lon, lo0, lo1, e); a += (l - a) * k; b += (w - b) * k; c += (r - c) * k; }
  const s = asiaShare(lat, lon) * (1 - euroShare(lat, lon)); _shore[0] = 1 + (a - 1) * s; _shore[1] = 1 + (b - 1) * s; _shore[2] = c <= 0 ? 0 : c * s * Math.max(0.25, 0.72 + 0.75 * noise(lat * 2.7, lon * 2.1, 83)); return _shore;
}

// ---------- Where Asia is ----------
// The middle of the Red Sea and the Gulf of Aden, as lat → lon: Africa lies west of it.
const RIFT = [[-12, 56], [11.4, 54], [11.9, 51.6], [12.1, 45], [12.6, 43.35], [14.5, 42.2], [18, 39.9], [22, 37.6], [25, 35.9], [27.6, 34.1], [29.9, 32.55], [31.6, 32.4], [40, 32.4]];
function rift(lat) { let i = 1; while (i < RIFT.length - 1 && RIFT[i][0] < lat) i++; const [a, x] = RIFT[i - 1], [b, y] = RIFT[i]; return x + (y - x) * clamp((lat - a) / (b - a), 0, 1); }
export const inAsia = (lat, lon) => lat > -11.6 && lat < 82 && ((lon > 32 && lon <= 180 && lon < (lat < -9 ? 154 : lat < 0 ? 156 : 180) && lon > (lat < 40 ? rift(lat) : 32) && !inEurope(lat, lon)) || (lon < -168.5 && lat > 60));

// ---------- Towers of limestone ----------
// Steep towers with round green tops, standing in a plain, in rows along a river or in the sea: Guilin, Ha Long Bay, Ninh Binh, Phang Nga and Krabi, El Nido,
// and the thin sandstone pillars of Zhangjiajie. lat a, b, lon a, b, cell (m, one tower at most in each), how many of them have one, half width (m), height (m), slim.
const KARST = [
  [24.3, 25.75, 109.7, 111.3, 31, 0.8, [7, 13], [22, 44], 0], [20.3, 21.05, 106.9, 108.2, 28, 0.72, [5, 11], [14, 32], 0], [19.95, 20.4, 105.55, 106.1, 26, 0.8, [6, 10], [16, 28], 0],
  [7.75, 8.75, 98.25, 99.15, 29, 0.6, [5, 10], [16, 34], 0], [11, 11.6, 119.2, 119.75, 27, 0.6, [6, 10], [15, 30], 0], [28.95, 29.6, 110.05, 111, 15.5, 0.86, [3, 4.8], [30, 54], 1],
  [18.6, 19.2, 102.2, 102.7, 28, 0.7, [6, 10], [18, 34], 0],   // Vang Vieng in Laos
];
const cell = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const _k = { k: 0, h: -99 };
// { k: how much a place belongs to such a country (0..1), h: the rock's height over R, −99 for none }. ground: the land there, iw: the river or lake near it or null. The answer is reused.
export function karstAt(lat, lon, ground, iw = null) {
  _k.k = 0; _k.h = -99; if (lon < 98 || lon > 120.2 || lat < 7.5 || lat > 29.9) return _k;
  for (let q = 0; q < KARST.length; q++) {
    const [a, b, c, d, C, many, wide, tall, slim] = KARST[q]; if (lat < a - 0.2 || lat > b + 0.2 || lon < c - 0.2 || lon > d + 0.2) continue;
    const cl = Math.cos((a + b) / 2 * D2R), x = (lon - c) * M * cl, y = (lat - a) * M, share = soft(lat, a, b, 0.14) * soft(lon, c, d, 0.14); if (share <= 0) continue;
    _k.k = Math.max(_k.k, smooth(0, 0.5, share)); const wx = x + 2.6 * noise(x / 9, y / 9, 3) + 0.9 * noise(x / 3.6, y / 3.6, 4), wy = y + 2.6 * noise(x / 9, y / 9, 5) + 0.9 * noise(x / 3.6, y / 3.6, 6), i0 = Math.floor(x / C), j0 = Math.floor(y / C);
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
      const s = 7 + q * 5, px = (i + 0.24 + 0.52 * cell(i, j, s)) * C, py = (j + 0.24 + 0.52 * cell(i, j, s + 1)) * C, here = soft(a + py / M, a, b, 0.14) * soft(c + px / (M * cl), c, d, 0.14); if (cell(i, j, s + 2) > many * smooth(0.05, 0.6, here)) continue;
      const size = cell(i, j, s + 3), r = wide[0] + (wide[1] - wide[0]) * size, turn = cell(i, j, s + 4) * 3.14, long = 1 + 0.55 * cell(i, j, s + 5) * (1 - slim), dx = wx - px, dy = wy - py, ct = Math.cos(turn), st = Math.sin(turn), e = Math.hypot((dx * ct + dy * st) / long, dy * ct - dx * st) / r; if (e > 1.75) continue;
      const top = (tall[0] + (tall[1] - tall[0]) * (0.35 * size + 0.65 * cell(i, j, s + 6))) * (0.55 + 0.45 * smooth(0.2, 0.9, here)), base = Math.max(ground, -1.6);
      // A round head, walls that fall straight, and a skirt of fallen rock and bushes at their foot.
      const h = e < 1 ? top * (slim ? 0.22 + 0.78 * Math.pow(1 - Math.pow(e, 7), 0.6) : 0.2 + 0.8 * Math.pow(1 - Math.pow(e, 3.4), 0.55)) : top * (slim ? 0.22 : 0.2) * Math.pow(1 - (e - 1) / 0.75, 1.6);
      let t = base + h * share ** 0.3; if (ground < -1.6 && e >= 1) t = ground + (t - ground) * (1 - (e - 1) / 0.75); if (iw && iw.d < 13) t = ground + (t - ground) * smooth(3, 13, iw.d); _k.h = Math.max(_k.h, t);
    }
  }
  if (_k.h <= ground + 0.05) _k.h = -99; return _k;
}

// Borders between deserts, steppes and woods wander by up to ~2.5 degrees, so the boxes below never show, not even from space. [degrees of latitude, of longitude], reused.
const _w = [0, 0]; let _wla = NaN, _wlo = NaN;
function wander(lat, lon) {
  if (lat === _wla && lon === _wlo) return _w; _wla = lat; _wlo = lon; const c = Math.cos(lat * D2R), x = lon * M * c, y = lat * M;
  _w[0] = 2.3 * noise(x / 330, y / 330, 81) + 1.0 * noise(x / 118, y / 118, 82); _w[1] = (2.3 * noise(x / 330, y / 330, 83) + 1.0 * noise(x / 118, y / 118, 84)) / Math.max(0.4, c); return _w;
}

// The largest box a place lies in, as `most` gives it, but with wandering edges: up to `k` of the way for boxes over 7 degrees wide, less for small ones, or Bali's rice would slide into the sea.
export function roam(list, lat, lon, e, k, turn = false) {   // (Africa uses it, too)
  const near = boxesNear(list, lat, lon, 6); if (!near.length) return 0; const w = wander(lat, lon), wa = turn ? w[1] : w[0], wb = turn ? -w[0] : w[1]; let m = 0;
  for (const [a, b, c, d, q = 1] of near) {
    if (q <= m) continue; const s = k * Math.min(1, Math.min(b - a, d - c) / 7), x = lat + wa * s, y = lon + wb * s;
    m = Math.max(m, q * soft(x, a, b, Math.min(e, (b - a) * 0.3)) * soft(y, c, d, Math.min(e, (d - c) * 0.3)));
  }
  return m;
}

// ---------- Deserts ----------
// Dry land, as boxes [lat a, b, lon a, b, how dry]. Its borders wander with the climate's (zoneLL).
const DRY_AS = [
  [14.6, 31.6, 36.4, 56.6], [29.6, 35, 37.6, 45], [27.4, 31.4, 34.6, 38], [28.8, 35.4, 52, 61], [26.4, 31.2, 60, 66.6], [24.4, 29.4, 68.6, 74],            // Arabia, the Syrian desert, the Kavir and the Lut, Baluchistan, the Thar
  [37.4, 45.6, 53, 67.6], [36.8, 41.4, 76.6, 91], [38.4, 46.4, 92, 114], [43.8, 46, 82.6, 90, 0.8],                              // Karakum and Kyzylkum, the Taklamakan, the Gobi, Dzungaria
];
export const dryAsia = (lat, lon, edge = 1, wa = 0, wb = 0) => (lon < 33 || lon > 118 || lat < 11 || lat > 49 ? 0 : roam(DRY_AS, lat + wa * 0.6, lon + wb * 0.8, 1.5 * edge, 1));
// Seas of sand among them: dunes as tall as a house, with a long back and a steep, sharp-edged front.
export const DUNES = [[17, 23.4, 45.2, 56], [26.4, 29.6, 38.4, 43.6, 0.8], [36.9, 40.6, 77.6, 88.6], [37.7, 41.4, 56, 62.4, 0.8], [41.6, 44.4, 60.6, 66.4, 0.7], [25.2, 28.6, 69.2, 73, 0.75], [38.8, 41.6, 99.4, 105.6, 0.9], [29.4, 31.6, 57.6, 60, 0.8]];
export const sandSea = (lat, lon) => (lon < 37 || lon > 107 || lat < 16 || lat > 45.5 ? 0 : roam(DUNES, lat, lon, 0.9, 0.9));
export function duneAt(lat, lon, s = sandSea(lat, lon)) {   // m over the plain; s: how much of a sand sea the place is
  if (s <= 0) return 0;
  const x = lon * M * Math.cos(lat * D2R), y = lat * M, u = 0.88 * x + 0.47 * y + 26 * noise(x / 210, y / 210, 61), v = 0.88 * y - 0.47 * x;
  const saw = (p, k) => { const f = p - Math.floor(p); return f < k ? smooth(0, 1, f / k) * 0.55 + 0.45 * f / k : 1 - Math.pow((f - k) / (1 - k), 0.8); };   // up the long back, over a sharp crest, down the front
  const big = saw(u / 92 + 0.5 * noise(u / 150, v / 88, 62) + 0.2 * noise(u / 70, v / 40, 63), 0.7), small = saw(u / 41 + 0.5 * noise(u / 74, v / 42, 64) + 0.3, 0.68);
  return s * (big * (8 + 5 * noise(u / 330, v / 210, 65)) * (0.35 + 0.65 * smooth(-0.55, 0.3, noise(u / 95, v / 62, 67))) + 1.3 * small * (0.6 + 0.4 * big));
}

// ---------- Climate, farms and woods ----------
// It is summer in Siberia: the pine forest reaches the 68th parallel, so tundra begins farther north than elsewhere, by so many degrees.
export const mildAsia = (lat, lon) => (lat < 50 || (lon < 60 && lon > -168) ? 0 : 6.5 * smooth(52, 63, lat) * (lon < 0 ? 1 : smooth(60, 72, lon)) * (1 - 0.5 * smooth(150, 172, Math.abs(lon))));
// Dry golden grass: the steppes from the Volga to Mongolia, the highlands of Iran and Afghanistan, the Levant, the Deccan and the plains of the Indus before the rain.
const STEPPE_AS = [
  [46, 51.4, 49, 84, 0.95], [44.4, 50.4, 88, 120], [30, 38.4, 45.5, 61.4, 0.9], [30, 37.4, 61, 70, 0.9], [31, 37, 35.8, 44, 0.75],     // Kazakhstan, Mongolia, Iran, Afghanistan, Syria and Jordan
  [24.6, 33, 61, 72.6, 0.85], [23, 28.8, 71, 76.4, 0.7], [14.4, 21, 74.6, 79, 0.62], [35.4, 40.4, 104, 111.6, 0.7], [36, 39.6, 96, 103, 0.8],   // the Indus, Rajasthan, the Deccan, the loess land, Gansu
  [42.6, 45.6, 68, 82, 0.8], [13, 17.4, 43.4, 45.6, 0.6], [19, 24.4, 92.2, 97],                                             // the Seven Rivers, Yemen, the dry middle of Burma
];
export const steppeAsia = (lat, lon) => (lon < 34 || lon > 122 || lat < 12 || lat > 53 ? 0 : roam(STEPPE_AS, lat, lon, 1.3, -1));
// The high plain of Tibet and the bare valleys round it: short golden grass.
export function highPlain(lat, lon) {
  if (lat < 27.6 || lat > 42 || lon < 68 || lon > 108) return 0; const w = wander(lat, lon), x = lon + 1.3 * w[1], n = lat + 1.1 * w[0];
  return smooth(28.4, 29.6, lat + 0.25 * w[0] - 0.42 * Math.max(0, 80 - lon) + 0.9 * smooth(94, 99, lon)) * (1 - smooth(36.8, 39.4, n)) * smooth(72, 75, x) * (1 - smooth(99.6, 103, x));
}

// Land as flat as a table: the plains of the great rivers, and Western Siberia.
const PLAINS = [[23.6, 30, 76, 91.6], [32, 40.2, 113.6, 121.4], [28.6, 32.6, 111.4, 122], [9, 14, 104.2, 107.4], [13.4, 17, 99.6, 101.4], [30, 34.8, 43.4, 48.6], [51.6, 68, 62, 85], [24, 32, 67.6, 74.6], [42.6, 48, 122.4, 127.6], [15.6, 19.6, 94.4, 96.8], [19.8, 21.4, 105.4, 106.9], [-4, 1.4, 102, 106], [28.8, 31.4, 103.8, 106.6, 0.7]];
export const plainAsia = (lat, lon) => (lat < -5 ? 0 : most(PLAINS, lat, lon, 1));

export const FARMS_AS = [
  [32.4, 39.7, 113.6, 120.6], [28.4, 32.6, 111.6, 122], [28.7, 31.8, 103.5, 107.4], [42.2, 48, 122.2, 128.4], [33.9, 35, 107.2, 110.4], [21.9, 23.9, 111.8, 114.6, 0.9],   // the North China Plain, the Yangtze, Sichuan, Manchuria, Xi'an, the Pearl River
  [23.9, 30.2, 75.6, 88.6], [28.6, 32.8, 70.6, 76.8], [21.8, 25.6, 87, 91.4], [25.9, 27.8, 90, 95.6], [15, 21.6, 74.8, 80.6, 0.85], [9.9, 17.4, 78.4, 82.2, 0.9], [21.4, 24, 70, 73.4, 0.85], [24.6, 28.4, 67.4, 69.4],   // the Ganges, Punjab, Bengal, Assam, the Deccan, the Coromandel Coast, Gujarat, the lower Indus
  [16, 22.6, 94.5, 96.6], [13.7, 17.4, 99.6, 101.2], [14.5, 17.8, 101.8, 104.9, 0.9], [9.2, 13.4, 104.2, 106.9], [19.9, 21.6, 105.1, 106.8], [-8.4, -6.2, 105.9, 114.6, 0.95], [-8.8, -8.1, 114.8, 115.8], [14.7, 16.4, 120.3, 121.1],   // Burma, Siam, the Khorat, the Mekong, the Red River, Java, Bali, Luzon
  [35.3, 36.8, 139, 140.8], [37.3, 38.4, 138.6, 139.6], [34.9, 35.6, 136.2, 137.2], [37.8, 39.6, 140.6, 141.4], [42.6, 44.1, 141.2, 143.8, 0.9], [34.6, 37.8, 126.3, 127.7], [22.6, 24.9, 120.1, 120.8],   // Kanto, Niigata, Nobi, Sendai, Hokkaido, Korea, Taiwan
  [50.6, 54.8, 63.6, 79.4], [53, 56.2, 66, 86.4, 0.8], [50.8, 52.6, 126.6, 129.4, 0.8],                                              // the new lands of Kazakhstan, Western Siberia, the Amur
  [40.2, 41.2, 70.4, 72.9], [39.3, 41.8, 66.3, 69.8, 0.9], [30.8, 35.2, 43.4, 47.6, 0.9], [36.4, 37.5, 49.2, 54.4], [29.2, 30.2, 52, 53.4, 0.8], [33.7, 34.5, 74.3, 75.3], [31.4, 33.2, 34.6, 35.8, 0.8], [34.6, 37.2, 36.4, 41, 0.6],   // Fergana, Samarkand, Mesopotamia, the Caspian shore, Shiraz, Kashmir, Galilee, the north of Syria
  [7.4, 9, 79.9, 81.4, 0.9], [2.8, 4.4, 98.1, 99.4, 0.7], [22.6, 25.8, 102, 105, 0.8], [25.4, 27.6, 105.2, 108.6, 0.75], [26.5, 28.6, 80.6, 88.4, 0.85], [36.2, 38.4, 100.4, 102.4, 0.7],   // Ceylon, Sumatra, Yunnan, Guizhou, the foot of Nepal, Xining
];
export const farmAsia = (lat, lon) => roam(FARMS_AS, lat, lon, 0.7, 0.55, true);
const WOODS_AS = [
  [53.6, 68.6, 50, 146], [49.6, 58, 83, 142], [52, 60.4, 155.6, 163.4, 0.8], [58, 67, 144, 172, 0.7], [41, 54, 126.4, 143.6, 0.95], [44.6, 53, 118.6, 126, 0.8],   // the taiga, Kamchatka, the north-east, Manchuria and Primorye, the Khingan
  [36.4, 42, 125.8, 129.8, 0.85], [31, 45.7, 129.4, 146, 0.9], [23.4, 31.2, 107.8, 121, 0.85], [31.4, 34.6, 105.4, 111.6, 0.9], [27.4, 33.6, 100.8, 104.2, 0.9], [22, 27, 98, 106.6, 0.8],   // Korea, Japan, the hills of the south of China, the Qinling, the edge of Tibet, Yunnan
  [26.4, 28.2, 80.4, 97.4, 0.9], [28, 33.4, 75.2, 81.4, 0.75], [7.8, 19.8, 73.2, 77.6, 0.92], [17.2, 24, 80, 86.8, 0.75], [19.4, 28.2, 91.8, 98.6, 0.95], [21.8, 24, 77, 81, 0.7],       // the foot of the Himalaya, the Ghats, the east of India, Burma's hills, the Satpura
  [14, 23.4, 97, 108.6, 0.85], [10.4, 15.4, 98.4, 99.8, 0.9], [11, 14.6, 102.4, 109, 0.9], [18.2, 20.2, 108.6, 111, 0.85], [5.8, 7.6, 80, 81.6, 0.9], [36.2, 37.8, 48.6, 55.4, 0.85], [11.6, 19, 119.8, 125, 0.85],   // Laos and Siam, Tenasserim, Cambodia, Hainan, Ceylon, the Caspian woods, Luzon
  [-11, 11.6, 94.6, 156],                                                                                                      // the rainforests from Sumatra to New Guinea
];
export const woodsAsia = (lat, lon) => roam(WOODS_AS, lat, lon, 0.9, 0.9, true);

// Hills cut into steps for rice: how much a place is such a country (0..1). Yunnan, Guizhou and Longsheng, Banaue, Bali and Java, Nepal, Sa Pa, Kandy, Shikoku and Noto.
export const STEPS = [[22.6, 24.4, 101.6, 104, 1], [25, 27, 107.4, 110.4, 0.9], [16.4, 17.6, 120.5, 121.4, 1], [-8.7, -8.15, 114.9, 115.75, 1], [-7.9, -6.6, 106.8, 113.4, 0.75], [26.9, 28.3, 82.6, 88.4, 0.9], [21.7, 22.8, 103.3, 105, 1], [6.8, 7.6, 80.4, 81, 0.7], [33.5, 34.1, 132.6, 134, 0.8], [24.8, 26.2, 116, 118, 0.7], [23, 24.6, 97.6, 99.4, 0.5]];
export const riceSteps = (lat, lon) => (lat < -9 || lat > 35 || lon < 79 || lon > 135 ? 0 : most(STEPS, lat, lon, 0.35));

export const inJapan = (lat, lon) => lat > 30 && lat < 45.7 && lon > 129.3 && lon < 146.2 && !(lat > 42 && lon < 139.2) && !(lat > 38.4 && lon < 136);
// Which plants a place has: 'taiga' pines, larches and birches, 'japan' cherries, maples and pines, 'china' pines, bamboo and broad trees, 'jungle', 'monsoon' banyans, palms and broad trees,
// 'south' cypresses, olives and date palms, 'himal' cedars and pines, 'dry' few shrubs.
export function plantsAsia(lat, lon, alpine = 0) {
  if (lat > 49.5 || (lon > 118 && lat > 45.7)) return 'taiga';
  if (inJapan(lat, lon)) return 'japan'; if (lat > 33 && lon > 124.6 && lon < 131) return lat > 41.5 ? 'taiga' : 'japan';
  if (lon < 60 && lat > 28) return lat > 36 && lon > 48 ? 'china' : 'south'; if (lat > 26.5 && lat < 40 && lon > 66 && lon < 104 && alpine > 0.2) return 'himal';
  if (lat < 12 + (lon > 118 ? 7 : lon > 99 ? -1.5 : -4) || (lon < 78 && lon > 72.5 && lat < 16 && lon < 77)) return 'jungle';
  if (lat < 24.4 && lon > 66 || (lon < 92 && lat < 31 && lon > 66) || (lon > 92 && lon < 98.5 && lat < 28)) return 'monsoon';
  return lon > 97 && lat > 22 && lat < 45 ? 'china' : 'dry';
}
