// Countries and seas: what is below a point of the mini Earth, and which way is north.
// The country map is assets/countries.json (tools/countries.mjs, from Natural Earth 1:50m): a 2048×1024 grid of
// country indices.
// Optional: with no file the game simply does not name countries. Pure data, no three.js (also runs in Node).
import { dirOfGeo, geoOfDir, heightDir, WATER, inlandDir, seaIce } from './planet.js';
import { inlandName } from './inland.js';

export const countries = { ready: false, width: 0, height: 0, names: [], index: null };

function unrle(b64, n) {
  const bin = atob(b64), out = new Uint8Array(n);
  for (let i = 0, o = 0; i + 1 < bin.length; i += 2) { const v = bin.charCodeAt(i), k = bin.charCodeAt(i + 1); out.fill(v, o, o + k); o += k; }
  return out;
}

export async function loadCountries(url = 'assets/countries.json') {
  try {
    const j = await fetch(url).then(r => r.json()), n = j.width * j.height;
    Object.assign(countries, { width: j.width, height: j.height, names: j.names, index: unrle(j.index, n), ready: true });
  } catch (e) { console.warn('no country map', e.message); }
  return countries;
}

// The country at a place, or '' at sea. Our coastline is drawn from a coarser map, so on land just off the
// country map, look a few pixels around for the nearest country.
export function countryAt(lat, lon, reach = 0) {
  const c = countries; if (!c.ready) return '';
  const W = c.width, H = c.height, x = Math.floor((lon + 180) / 360 * W), y = Math.min(H - 1, Math.max(0, Math.floor((90 - lat) / 180 * H)));
  const at = (dx, dy) => { const yy = y + dy; if (yy < 0 || yy >= H) return 0; return c.index[yy * W + (((x + dx) % W) + W) % W]; };
  let id = at(0, 0);
  for (let r = 1; !id && r <= reach; r++) for (let dy = -r; dy <= r && !id; dy++) for (let dx = -r; dx <= r && !id; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) id = at(dx, dy);
  return c.names[id] || '';
}

// Oceans and the best-known seas, by simple boxes (good enough to say where you are).
export function seaAt(lat, lon) {
  const box = (a, b, c, d) => lat > a && lat < b && lon > c && lon < d;
  if (lat < -60) return box(-80, -60.5, -57, -22) ? 'the Weddell Sea' : lat < -69.5 && (lon > 164 || lon < -155) ? 'the Ross Sea' : 'the Southern Ocean';
  if (box(66.5, 78, -80, -52)) return 'Baffin Bay';
  if (lat > 33 && lon > -24 && lon < 56) {   // round Europe, the small seas before the big ones
    if (box(63.5, 67.4, 32, 45)) return 'the White Sea';
    if (box(66, 78, 17, 56)) return 'the Barents Sea';
    if (box(62, 74, -10, 17) && !(lat < 66 && lon > 14.6)) return 'the Norwegian Sea';
    if (box(40.25, 41.15, 26.6, 29.9)) return 'the Sea of Marmara';
    if (box(45.2, 47.5, 34.7, 39.5)) return 'the Sea of Azov';
    if (box(40.9, 47, 27.4, 42)) return 'the Black Sea';
    if (box(60.4, 66, 16.8, 25.6)) return 'the Gulf of Bothnia';
    if (box(56, 57.8, 10.2, 13)) return 'the Kattegat';
    if (box(51.9, 55.2, -6.9, -2.6)) return 'the Irish Sea';
    if (box(48.5, 51.05, -5.3, 1.75)) return 'the English Channel';
    if (box(43, 48.5, -9, -0.8)) return 'the Bay of Biscay';
    if (lat < 46 && lat > 40 && lon < 20 && lon > 12 + Math.max(0, 44 - lat) * 1.1 && (lat > 40.4 || lon > 18.3)) return 'the Adriatic Sea';
    if (box(35.2, 41.1, 22.6, 28.4) && (lat > 36.4 || lon > 23.4)) return 'the Aegean Sea';
    if (box(36.4, 40.4, 16, 22.6)) return 'the Ionian Sea';
    if (box(38, 42.9, 9.4, 16.2)) return 'the Tyrrhenian Sea';
  }
  if (lat > 68 && lat < 81 && lon > 56) {   // north of Siberia
    if (lat < 77.5 && lon < 100) return 'the Kara Sea';
    if (lat < 78 && lon >= 100 && lon < 140) return 'the Laptev Sea';
    if (lat < 76 && lon >= 140) return 'the East Siberian Sea';
  }
  if (box(65.9, 72, -180, -157)) return 'the Chukchi Sea';
  if (lat > 66) return 'the Arctic Ocean';
  if (box(51, 64.8, -95.5, -76)) return 'Hudson Bay';
  if (box(52, 66, -62, -44)) return 'the Labrador Sea';
  if (box(53, 66, -180, -160) || box(53, 66, 162, 180.1)) return 'the Bering Sea';
  if (box(54, 61.5, -160, -134)) return 'the Gulf of Alaska';
  if (box(22.8, 32, -115, -107) && lon > -115.2 + (31.5 - lat) * 0.6) return 'the Gulf of California';
  if (box(30, 46, -6, 37)) return 'the Mediterranean Sea';
  if (box(40, 47.5, 27, 42)) return 'the Black Sea';
  if (box(12, 30, 32, 44)) return 'the Red Sea';
  if (box(-5, 6.4, -8, 12)) return 'the Gulf of Guinea';
  if (box(-26, -11.6, 34, 48)) return 'the Mozambique Channel';
  if (box(51, 62, -4, 10) || box(57.5, 59.6, 9, 11.6)) return 'the North Sea';
  if (box(53, 66, 10, 31)) return 'the Baltic Sea';
  if (box(18, 31, -98, -80)) return 'the Gulf of Mexico';
  if (box(9, 22, -89, -59)) return 'the Caribbean Sea';
  if (box(36.5, 47.5, 46.5, 55)) return 'the Caspian Sea';
  if (lat > -13 && lat < 63 && lon > 41 && lon < 164) {   // round Asia
    if (lat < 30.6 && lat > 23.6 && lon < 56.4 && lon > 47 && !(lat > 26.6 && lon > 56)) return 'the Persian Gulf';
    if (box(22.2, 27, 56.3, 61.6)) return 'the Gulf of Oman';
    if (box(10.4, 15.4, 43.4, 51.4)) return 'the Gulf of Aden';
    if (lat > 7 && lat < 25.6 && lon > 51 && lon < 77.8 && !(lat < 9 && lon > 76)) return 'the Arabian Sea';
    if (lat > 5 && lat < 17.4 && lon > 92.8 && lon < 99.2 + Math.max(0, 9 - lat) * 0.4) return 'the Andaman Sea';
    if (box(6, 23.4, 79.4, 94.8)) return 'the Bay of Bengal';
    if (box(6, 13.7, 99, 104.9) && lat > 6 + (lon - 102) * 0.9) return 'the Gulf of Thailand';
    if (box(17.2, 22, 105.4, 110)) return 'the Gulf of Tonkin';
    if (lat > -2 && lat < 6.4 && lon > 97 && lon < 104 && lat < 6.4 - (lon - 98) * 0.75) return 'the Strait of Malacca';
    if (box(-8.4, -2.8, 105.6, 116.2)) return 'the Java Sea';
    if (box(-11, -8.2, 114, 124)) return 'the Flores Sea';
    if (box(0.6, 6, 118.4, 125.2)) return 'the Celebes Sea';
    if (box(6, 11.4, 117.6, 122.8) && lat > 6 + (119.4 - lon) * 2) return 'the Sulu Sea';
    if (box(-8.2, -3, 122.8, 133)) return 'the Banda Sea';
    if (box(-13, -5.4, 129.6, 141.4)) return 'the Arafura Sea';
    if (box(-2.8, 23.4, 103.4, 120.9)) return 'the South China Sea';
    if (box(37, 41, 117.4, 121.6)) return 'the Bohai Sea';
    if (box(33, 41, 118, 126.6)) return 'the Yellow Sea';
    if (box(23.4, 33.2, 116.6, 130.2) && lon < 124 + (lat - 24) * 0.85) return 'the East China Sea';
    if (box(33.6, 34.75, 131.4, 135.4)) return 'the Inland Sea of Japan';
    if (lat > 34.2 && lat < 52 && lon > 127.4 && lon < (lat > 45.5 ? 142.2 : lat > 41.4 ? 141.4 : lat > 37.5 ? 140 : lat > 35.6 ? 137.4 : 132.6)) return 'the Sea of Japan (East Sea)';
    if (lat > 44 && lat < 62.8 && lon > 135 && lon < 163.6 && lon < 145.6 + Math.max(0, lat - 44) * 1.55) return 'the Sea of Okhotsk';
    if (box(8, 24, 122, 146)) return 'the Philippine Sea';
  }
  if (lon >= 20 && lon < 147 && lat < 31 && !(lon > 100 && lat > -6)) return 'the Indian Ocean';
  // Where the Atlantic ends in the west: Cape Horn's meridian in the Drake Passage, then the Andes (water east of
  // them is Atlantic), then Central America and Mexico.
  const west = lat < -56 ? -67.3 : lat < -18 ? -71.5 : lat < 10 ? -75 : lat < 18 ? -86 : -100;
  if (lon > west && lon < (lat < 31 ? 20 : 30)) return 'the Atlantic Ocean';
  return 'the Pacific Ocean';
}

// What is below a direction from the Earth's centre: a country on land, an ocean or sea on water.
export function placeOfDir(x, y, z) {
  const [lat, lon] = geoOfDir(x, y, z);
  if (heightDir(x, y, z) < WATER || seaIce(lat, lon)) return seaAt(lat, lon);   // the frozen sea round the North Pole is sea too
  const iw = inlandDir(x, y, z);
  if (iw && iw.d < 0) return inlandName(iw.who);   // "Over Lake Titicaca", "Over the Amazon River"
  return countryAt(lat, lon, 4);
}

// Compass bearing (degrees clockwise from true north) of a direction `dir` seen from the point `up` (unit vector).
const NP = dirOfGeo(90, 0);
export function bearingOf(up, dir) {
  const k = NP[0] * up.x + NP[1] * up.y + NP[2] * up.z;
  const nx = NP[0] - k * up.x, ny = NP[1] - k * up.y, nz = NP[2] - k * up.z;   // north along the ground
  const ex = ny * up.z - nz * up.y, ey = nz * up.x - nx * up.z, ez = nx * up.y - ny * up.x;   // east = north × up
  const b = Math.atan2(dir.x * ex + dir.y * ey + dir.z * ez, dir.x * nx + dir.y * ny + dir.z * nz) * 180 / Math.PI;
  return (b + 360) % 360;
}
// The way to go from a to b along the shortest route over the sphere (a great circle), as a direction at a.
export function wayTo(a, b) {
  const nx = a.y * b.z - a.z * b.y, ny = a.z * b.x - a.x * b.z, nz = a.x * b.y - a.y * b.x;   // normal of the great circle
  return { x: ny * a.z - nz * a.y, y: nz * a.x - nx * a.z, z: nx * a.y - ny * a.x };           // (a × b) × a
}
const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const pointOf = deg => POINTS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
