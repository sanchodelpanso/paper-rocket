// The mini Earth: a 9 km toy planet with the real continents (Natural Earth).
// World frame: the home field near Buenos Aires sits at the top (+Y); +X points along the home
// strip (heading SSW, toward Patagonia); +Z is to the right of it. Mission coordinates: s = metres
// along +X from the field, w = metres to the right (+Z) of that line. 1° of latitude ≈ 157 m here.
import { beltAt, buildAndes, packAndes, takeAndes, andesAt, andesReady, heroRise, heroSnow, heroPlain, heroDark, HERO_PATHS, HERO_MID, LIFT } from './andes.js';
import { REGIONS, drawRegion, openInland, packRegion, takeRegion, inlandAt, lakeRings, riverLines } from './inland.js';
import { rangeAt, RANGE_NAMES, buildRanges, packRange, takeRange, rangesReady, rangeRock, rangeLumps, volcanoLook, volcanoTop, seaCone, burns } from './ranges.js';
import { buildIce, sheetAt, sheetWaves, shelfAt, capAt, capTop, polarCoast, POLAR } from './ice.js';
import { inNorth, dryWest, rainSide, prairie, farmNorth, woodsNorth } from './north.js';
import { canyonAt, isNeck } from './canyon.js';
import { COAST, euroShare, euroCoast, shoreShape, glacierIce, inIceland, inEurope, mild, sunny, farmEurope, woodsEurope, plantsEurope, moors } from './europe.js';
import { hillAt, inCitySA, cloudForest } from './southamerica.js';
import { COAST_AS, asiaShare, asiaCoast, shoreAsia, inAsia, karstAt, dryAsia, duneAt, mildAsia, steppeAsia, highPlain, farmAsia, woodsAsia, plantsAsia, plainAsia, riceSteps } from './asia.js';
import { COAST_AF, africaShare, africaCoast, shoreAfrica, inAfrica, dryAfrica, sandAt, duneAfrica, isNamib, savanna, rainAfrica, ribbonAt, plainAfrica, farmAfrica, woodsAfrica } from './africa.js';

import { placeLand, placeLook, placeOwn, turnPlaces, inPlace } from './places.js';

import { R } from './size.js'; export { R };
export const G0 = 9.81;
export const C = 2 * Math.PI * R;
export const WATER = -1.6;
export const D2R = Math.PI / 180;
export const HOME = { lat: -34.75, lon: -59.4, heading: 202 };   // strip bearing, degrees from north

export const M1 = {
  home: { s0: -60, s1: 300 },
  spawnS: 20,
  stripHalf: 14,
  ace: { s0: 120, s1: 200 },
  garage: [-34, -32],                 // wooden garage at the north end, doors facing the strip
  pump: [62, -46],                    // pampas wind pump and water tank
  barns: [[-150, 70], [240, 95], [420, -80], [-260, -110]],
  ringR: 11,
  // The loop: south along Patagonia to Antarctica, then home. Heights in metres above the sea.
  hoops: [
    { lat: -42.6, lon: -63.6, alt: 30, name: 'Península Valdés', note: 'Next hoop: Península Valdés, where whales come to rest.' },
    { lat: -48.5, lon: -66.0, alt: 45, name: 'Patagonia', note: 'Patagonia! The Andes rise on your right.' },
    { lat: -54.5, lon: -66.0, alt: 60, name: 'Tierra del Fuego', note: 'Tierra del Fuego, the tip of the Americas. Mind the hills.' },
    { lat: -59.5, lon: -62.0, alt: 35, name: 'Drake Passage', note: 'The Drake Passage: the stormiest sea on Earth. Keep going!' },
    { lat: -63.4, lon: -57.0, alt: 40, name: 'Base Esperanza', note: 'Antarctica! Fly through the hoop over Base Esperanza.' },
    { lat: -61.0, lon: -52.0, alt: 36, name: 'Weddell Sea', note: 'Icebergs! Turn left over the Weddell Sea and head for home.' },
    { lat: -57.0, lon: -55.0, alt: 38, name: 'South Atlantic', note: 'North across the South Atlantic.' },
    { lat: -53.2, lon: -57.6, alt: 40, name: 'South Atlantic', note: 'Past the islands, back toward Patagonia.' },
    { lat: -49.6, lon: -60.8, alt: 40, name: 'Open sea', note: 'The coast of Patagonia lies ahead on the left.' },
    { lat: -45.9, lon: -63.0, alt: 34, name: 'Lining up', note: 'Lined up! Home is straight ahead.' },
    { lat: -42.12, lon: -63.44, alt: 22, name: 'Approach gate', note: 'Through the gate, then throttle down and glide onto the strip.' },
  ],
  turn: 4,
};

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

// Geographic axes at the home field (Earth-centred: z = north pole).
const la0 = HOME.lat * D2R, lo0 = HOME.lon * D2R;
const UP = [Math.cos(la0) * Math.cos(lo0), Math.cos(la0) * Math.sin(lo0), Math.sin(la0)];
const EAST = [-Math.sin(lo0), Math.cos(lo0), 0];
const NORTH = [-Math.sin(la0) * Math.cos(lo0), -Math.sin(la0) * Math.sin(lo0), Math.cos(la0)];
// World axes: X = along the strip, Y = up at home, Z = right of the strip.
const hd = HOME.heading * D2R;
const FWD = NORTH.map((n, i) => n * Math.cos(hd) + EAST[i] * Math.sin(hd));
const RIGHT = [FWD[1] * UP[2] - FWD[2] * UP[1], FWD[2] * UP[0] - FWD[0] * UP[2], FWD[0] * UP[1] - FWD[1] * UP[0]];
// Row-major matrix taking a world direction to Earth axes.
export const GEO_BASIS = [0, 1, 2].flatMap(i => [FWD[i], UP[i], RIGHT[i]]);
export function geoOfDir(x, y, z) {
  const gx = x * FWD[0] + y * UP[0] + z * RIGHT[0], gy = x * FWD[1] + y * UP[1] + z * RIGHT[1], gz = x * FWD[2] + y * UP[2] + z * RIGHT[2];
  const l = Math.hypot(gx, gy, gz);
  return [Math.asin(clamp(gz / l, -1, 1)) / D2R, Math.atan2(gy, gx) / D2R];
}
export function dirOfGeo(lat, lon, out = [0, 0, 0]) {
  const a = lat * D2R, b = lon * D2R, g = [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  out[0] = dot(g, FWD); out[1] = dot(g, UP); out[2] = dot(g, RIGHT); return out;
}

turnPlaces(g => [0, 1, 2].map(i => { const A = [FWD, UP, RIGHT][i]; return g[0] * A[0] + g[1] * A[1] + g[2] * A[2]; }));   // the places built by hand (places.js) learn how the world lies

export const dirOf = (s, w, out = [0, 0, 0]) => {
  const th = s / R, ph = w / R, c = Math.cos(ph);
  out[0] = Math.sin(th) * c; out[1] = Math.cos(th) * c; out[2] = Math.sin(ph); return out;
};
export const sOfDir = (x, y, z) => { let s = Math.atan2(x, y) * R; if (s < -C / 2 + 2500) s += C; return s; };
export const wOfDir = (x, y, z) => Math.asin(clamp(z / Math.hypot(x, y, z), -1, 1)) * R;

// ---------- Land: coast distance map (1024×512, 128 + signed pixels, + = land) ----------
let EARTH = null, POLES = null, EURO = null, ASIA = null, AFRICA = null, noAfrica = false; const EW = 1024, EH = 512, PN = POLAR.n * POLAR.n;
// The coast maps as they lie in assets/earth.json: seven million bytes in letters, so the quick way counts (and the plain one is quick enough where the browser has none).
export const coastsOf = earth => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(earth.data); const s = atob(earth.data), out = new Uint8Array(s.length); for (let i = 0; i < out.length; i++) out[i] = s.charCodeAt(i); return out; };
export const setEarth = bytes => { openEarth(bytes); if (!EARTH) return; for (const n of [...GROWN_PARTS, ...WATER_PARTS]) growPart(n); closeEarth(); };
// The same in steps, so that several threads can share the work (view/crew.js, view/tileWorker.js): first the coasts, everywhere; then the parts, first all of the mountains, then all of the waters
// (their levels follow the ground); each part is grown once, in any thread and any order, and handed to the others as plain numbers (packPart, takePart); at the end closeEarth, everywhere.
export const openEarth = bytes => {
  EARTH = bytes.length >= EW * EH ? bytes.subarray(0, EW * EH) : null;
  POLES = bytes.length >= EW * EH + 2 * PN ? [bytes.subarray(EW * EH, EW * EH + PN), bytes.subarray(EW * EH + PN, EW * EH + 2 * PN)] : null;   // maps of their own round the poles
  const e0 = EW * EH + 2 * PN, e1 = e0 + COAST.W * COAST.H, e2 = e1 + COAST_AS.W * COAST_AS.H, fine = bytes.length === e2 + COAST_AF.W * COAST_AF.H;   // and of Europe (europe.js), Asia (asia.js) and Africa (africa.js)
  EURO = fine ? bytes.subarray(e0, e1) : null; ASIA = fine ? bytes.subarray(e1, e2) : null; AFRICA = fine ? bytes.subarray(e2) : null;
  if (EARTH) buildIce(coast);
};
// Lakes and rivers (inland.js) take their levels from the ground around them, so they are drawn once the coast is in.
// The mountains (andes.js, ranges.js) grow on the plain land first, clear of the big lakes, since rivers start at their foot.
export const GROWN_PARTS = ['andes', ...RANGE_NAMES], WATER_PARTS = REGIONS.map((_, i) => i);
const floorAt = (lat, lon) => { const d = dirOfGeo(lat, lon); return landHeight(d[0], d[1], d[2], lat, lon, true); }, bareAt = (lat, lon) => { const d = dirOfGeo(lat, lon); return landHeight(d[0], d[1], d[2], lat, lon); };
let _env = null; const env = () => _env ||= { floor: floorAt, shore, lakes: lakeRings(), rivers: riverLines(), without: off => { noAfrica = off; } };   // without: the land as it was before Africa had a map of its own
export const growPart = n => (typeof n === 'number' ? drawRegion(n, bareAt, WATER, R, floorAt) : n === 'andes' ? buildAndes(env()) : buildRanges(env(), [n]));
export const packPart = n => (typeof n === 'number' ? packRegion(n) : n === 'andes' ? packAndes() : packRange(n));
export const takePart = (n, d) => (typeof n === 'number' ? takeRegion(n, d) : n === 'andes' ? takeAndes(d, env()) : takeRange(n, d, env()));
export const closeEarth = () => { _env = null; openInland(WATER, R); };
export const coastMap = () => EARTH || new Uint8Array(EW * EH).fill(108);
export const earthLoaded = () => !!EARTH;
const PX = 0.3164 * R * D2R;   // about how many metres a pixel of the coast map stands for
export function coast(lat, lon) {
  if (!EARTH) return -20;
  const e = EURO && lat > 33 && lon > -26 && lon < 56 ? euroShare(lat, lon) : 0, c = e > 0 ? euroCoast(EURO, lat, lon) / PX : 0; if (e >= 1) return c;
  const a = ASIA && lon > 32 ? asiaShare(lat, lon) : 0; let o = a > 0 ? asiaCoast(ASIA, lat, lon) / PX : 0; if (a < 1) { const f = AFRICA && !noAfrica && lon < 58.4 && lon > -26 && lat < 36 ? africaShare(lat, lon) : 0; let w = f < 1 ? worldCoast(lat, lon) : 0; if (f > 0) w += (africaCoast(AFRICA, lat, lon) / PX - w) * f; o = w + (o - w) * a; }
  return o + (c - o) * e;
}
function worldCoast(lat, lon) {
  const w = !POLES ? 0 : lat < 0 ? smooth(59.5, 60.5, -lat) : smooth(64, 68, lat), pole = w > 0 ? polarCoast(POLES[lat < 0 ? 1 : 0], lat < 0 ? -1 : 1, lat, lon) / PX : 0;
  if (w >= 1) return pole;
  const fx = ((lon + 180) / 360) * EW - 0.5, fy = ((90 - lat) / 180) * EH - 0.5;
  const x0 = Math.floor(fx), y0 = clamp(Math.floor(fy), 0, EH - 2), tx = fx - x0, ty = clamp(fy - y0, 0, 1);
  const X = c => ((c % EW) + EW) % EW, at = (c, r) => EARTH[r * EW + X(c)] - 128;
  const px = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  return px + (pole - px) * w;
}

export const shore = (lat, lon) => coast(lat, lon) * PX;   // about how far the sea is, in metres (negative at sea)

// Mountain country grown summit by summit: the Andes (andes.js), and North America, the Arctic and Antarctica (ranges.js).
// { belt: how much a place belongs to it (0..1), lift: how far its valley floors stand above the plains (m), high: how high its
// mountains count (m; 0 for wooded hills, which are painted as plain green land), tone: warm brown stone 0 … 1 grey, andes }.
// The answer is reused: copy what you keep.
const ANDES = 128, _land = { belt: 0, lift: 0, high: 0, tone: 0, hill: 0, andes: false };
function mountainLand(lat, lon) {
  const b = beltAt(lat, lon), L = _land;
  if (b > 0) { L.belt = b; L.lift = b * LIFT; L.high = ANDES * b; L.tone = smooth(40, 50, Math.abs(lat)); L.hill = 0; L.andes = true; return L; }
  const q = rangeAt(lat, lon); L.belt = q.belt; L.lift = q.lift; L.high = q.high; L.tone = q.tone; L.hill = q.hill; L.andes = false; return L;
}
// Low wooded mountains, like the Appalachians: trees climb their slopes.
export const oldHills = (lat, lon) => { const L = mountainLand(lat, lon); return L.belt > 0.2 && L.high < 1; };
// The other mountain ranges (Australia's) as lines of (lat, lon), with height in metres and width in degrees.
const RANGES = [
  { h: 40, w: 1.5, p: [[-37, 146], [-30, 151], [-20, 147]] },
];
for (const R of RANGES) { const la = R.p.map(q => q[0]), lo = R.p.map(q => q[1]); R.box = [Math.min(...la) - 5 * R.w, Math.max(...la) + 5 * R.w, Math.min(...lo), Math.max(...lo)]; }   // beyond 5 widths a range is nothing: skip it
function rangeHeight(lat, lon) {   // how much mountain a place is, as metres
  let h = mountainLand(lat, lon).high; const k = Math.cos(lat * D2R);
  for (const R of RANGES) {
    if (lat < R.box[0] || lat > R.box[1] || (R.box[2] - lon) * k > 5 * R.w || (lon - R.box[3]) * k > 5 * R.w) continue;
    let best = 1e9;
    for (let i = 0; i < R.p.length - 1; i++) {
      const [a1, b1] = R.p[i], [a2, b2] = R.p[i + 1];
      const dx = (b2 - b1) * k, dy = a2 - a1, px = (lon - b1) * k, py = lat - a1;
      const t = clamp((px * dx + py * dy) / (dx * dx + dy * dy || 1), 0, 1);
      best = Math.min(best, (px - t * dx) ** 2 + (py - t * dy) ** 2);
    }
    if (best < 25 * R.w * R.w) { const e = Math.exp(-0.5 * best / (R.w * R.w)); h = Math.max(h, R.h * e * smooth(0.08, 0.6, e)); }   // a clear foot, not a long rise
  }
  return h;
}

// Fixed random waves for gentle hills (sum of sines on the sphere).
function waves(seed, n, lmin, lmax, amp) {
  let a = seed; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const out = [];
  for (let i = 0; i < n; i++) {
    const z = rnd() * 2 - 1, t = rnd() * Math.PI * 2, q = Math.sqrt(1 - z * z), l = lmin + (lmax - lmin) * rnd();
    out.push([q * Math.cos(t) * R * 2 * Math.PI / l, q * Math.sin(t) * R * 2 * Math.PI / l, z * R * 2 * Math.PI / l, rnd() * 6.283, amp * (0.6 + 0.4 * rnd())]);
  }
  return out;
}
const MEADOW = waves(11, 5, 140, 420, 1.6), HILLS = waves(29, 5, 500, 1400, 1), FIELDS = waves(71, 4, 250, 700, 1), RIDGES = waves(53, 5, 260, 560, 1);
const KNOLLS = waves(131, 5, 130, 300, 1);
const PEAKS = waves(173, 6, 170, 360, 1), MESA = waves(211, 5, 160, 420, 1), SNOWN = waves(239, 4, 90, 260, 1);
// Ridged noise: 1 on the sharp crest lines where the wave sum crosses zero, falling to 0 away from them.
const ridged = (W, x, y, z) => 1 - Math.min(1, Math.abs(sum(W, x, y, z)) / 2.2);
// Mountain relief, as a share of the range's height: crest lines with steep, hollowed flanks, and pointed summits
// where crests cross. The crests are warped by broad noise so they curve instead of running in straight lines.
// The walls are carved by ribs (below) and small spurs, drawn by the ~12 m grid of rough tiles (tiles.js).
// Kept in code (not the look panel): changing it moves the ground under the physics too.
const WARP = waves(263, 4, 600, 1500, 1), SPUR = waves(293, 5, 30, 60, 1);
// The shape of a mountain, as shares of the range's height: a flat valley floor, a cliffy foot, a wall rising to the
// crest, and summits (where PEAKS crosses the crest) joined by lower saddles. `floor` is how far from a crest line the
// valley floor starts (0..1 of crest()). Ribs are buttresses that run straight down the walls.
export const MT = { base: 0.24, floor: 0.38, foot: 0.17, saddle: 0.36, peak: 0.66, rib: 0.32, spur: 0.06 };
function warped(x, y, z, out) { const o = sum(WARP, x, y, z) * (45 / R); out[0] = x + o; out[1] = y - 0.6 * o; out[2] = z + 0.8 * o; return out; }
const _w = [0, 0, 0];
export function crest(x, y, z) { warped(x, y, z, _w); return ridged(RIDGES, _w[0], _w[1], _w[2]); }   // 1 on a ridge line, 0 in a valley
// The same question in grown mountains: 0 on a valley floor, 1 on the walls above it.
const wallAt = (x, y, z, lat, lon, h) => (mountainLand(lat, lon).belt > 0.3 && rangesReady() ? smooth(1, 16, h - landHeight(x, y, z, lat, lon, true)) : crest(x, y, z));
const POLE = dirOfGeo(90, 0);
const RIB = { cell: 88, wave: 82 };   // m: the patches the rib direction is kept over, and twice the gap between ribs
const cellHash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Buttresses (0..1: 1 on the edge of a rib, 0 down the gully beside it). The crest lines are where the RIDGES waves
// sum to zero, so the slope of that sum points straight down the wall; waves laid across it make ribs down the
// slope, as erosion does. Four neighbouring cells, each with its own phase, are blended, so ribs start, fork and end.
export function ribs(x, y, z) {
  warped(x, y, z, _w);
  let gx = 0, gy = 0, gz = 0;
  for (const [a, b, c, p, k] of RIDGES) { const q = k * Math.cos(a * _w[0] + b * _w[1] + c * _w[2] + p); gx += q * a; gy += q * b; gz += q * c; }
  // East and north at this point, and the wall's direction in them (along the crest = slope turned a quarter).
  let ex = POLE[1] * z - POLE[2] * y, ey = POLE[2] * x - POLE[0] * z, ez = POLE[0] * y - POLE[1] * x; const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el;
  const nx = y * ez - z * ey, ny = z * ex - x * ez, nz = x * ey - y * ex;
  let ge = gx * ex + gy * ey + gz * ez, gn = gx * nx + gy * ny + gz * nz; const gl = Math.hypot(ge, gn) || 1; ge /= gl; gn /= gl;
  const [lat, lon] = geoOfDir(x, y, z), M = R * D2R, u = lon * M / RIB.cell, v = lat * M / RIB.cell, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv;
  const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv), k = 2 * Math.PI / RIB.wave * RIB.cell, cl = Math.cos(lat * D2R);
  let q = 0;
  for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
    const across = (fu - a) * cl * -gn + (fv - b) * ge;
    q += (a ? su : 1 - su) * (b ? sv : 1 - sv) * Math.cos(across * k + cellHash(iu + a, iv + b) * 6.283);
  }
  return 1 - Math.min(1, Math.abs(q) * 1.25);
}
function mountain(x, y, z) {
  warped(x, y, z, _w);
  const c = ridged(RIDGES, _w[0], _w[1], _w[2]), r2 = ridged(PEAKS, _w[0], _w[1], _w[2]);
  const t = Math.max(0, (c - MT.floor) / (1 - MT.floor));   // 0 on the valley floor … 1 on the crest line
  if (t <= 0) return MT.base;
  const wall = smooth(0, 0.16, t), rb = ribs(x, y, z);
  return MT.base + MT.foot * wall + Math.pow(t, 1.15) * (MT.saddle + MT.peak * r2 * r2)
    + MT.rib * (rb - 0.6) * wall * (0.4 + 0.6 * Math.max(r2, t)) + MT.spur * (ridged(SPUR, x, y, z) - 0.5) * wall;
}
// How the ground shader (toy.js) paints a mountain, for a point: [how much it is one (0..1), grey granite (1) or warm
// rock (0), the snow line there (m), the height of the valley floor (m, where the red lower layers start)].
// Ice land (Antarctica, Greenland) has a snow line under the sea, −90, and sea ice −120: the shaders tell them by it. Rock stands
// out of the ice only where it rises over the ice's own surface (the fourth number). The canyon country has one far up in the sky, 1000.
const _vl = [0, 0];
const snowOn = (lat, lon, rh) => snowLine(lat, lon) + (beltAt(lat, lon) > 0 ? 12 : -10 * (1 - highSnow(lat, lon))) * smooth(70, 120, rh) - heroSnow(lat, lon) - (burns(lat, lon) && (lon < 50 || lat > 30) ? volcanoLook(lat, lon, _vl)[1] : 0);   // the snow line in a range
export function rockLook(x, y, z, lat, lon, out = [0, 0, 0, 0]) {
  rockWild(x, y, z, lat, lon, out); const q = placeLook(x, y, z, lat, lon);   // a place built by hand says itself where its rock and snow are
  if (q && q.rock >= 0) { const k = q.k; out[0] += (q.rock - out[0]) * k; if (k > 0.5 || out[0] < 0.02) { out[1] = q.tone; out[2] = q.snow; out[3] = q.floor; } }
  return out;
}
function rockWild(x, y, z, lat, lon, out) {
  if (seaIce(lat, lon)) { out[0] = out[1] = 1; out[2] = -120; out[3] = WATER; return out; }
  const rh = rangeHeight(lat, lon), { belt, tone } = mountainLand(lat, lon);
  if (iceLand(lat, lon)) { out[0] = 1; out[1] = belt > 0 ? tone : 1; out[2] = -90; out[3] = landHeight(x, y, z, lat, lon, true); return out; }
  const al = altiplano(lat, lon);
  out[0] = smooth(14, 34, rh);
  out[1] = (belt > 0 ? tone : smooth(40, 50, Math.abs(lat))) - heroPlain(lat, lon) - heroDark(lat, lon);   // below 0: plain stone, below −1: darker stone
  out[2] = snowOn(lat, lon, rh);
  out[3] = belt > 0.02 ? landHeight(x, y, z, lat, lon, true) : (4 + rh * MT.base) * (1 - al) + 48 * al;
  if (out[0] < 1 && lon > -30 && (lat > 7 || lon < 60)) {   // rock that reaches out of its mountain country is still rock
    const r = rangeRock(lat, lon, 4, 99); if (r > 7) { const base = landHeight(x, y, z, lat, lon, true), k = smooth(1, 4, r - base); if (k > out[0]) { out[0] = k; if (belt < 0.2) { out[1] = 0.6; out[3] = base; } } }
  }
  const c = canyonAt(lat, lon, 0, null).k;
  if (lon < -34 && lon > -80 && lat < 13 && lat > -27) {   // bare granite over the bays of Rio; the wooded hills are plain green land
    const q = hillAt(lat, lon); if (q.wood > 0) { out[0] *= 1 - q.wood; out[2] += (300 - out[2]) * q.wood; } if (q.rock > 0) { out[0] = Math.max(out[0], q.rock); out[1] += (0.8 - out[1]) * q.rock; out[2] += (300 - out[2]) * q.rock; out[3] = WATER; }
    const f = cloudForest(lat, lon); if (f > 0) { out[0] *= 1 - f; out[2] += (300 - out[2]) * f; }   // no rock and no snow round Bogotá
  }
  if (burns(lat, lon)) {   // bare volcanoes are plain dark stone, the limestone towers grey with green tops
    const v = volcanoLook(lat, lon, _vl)[0]; if (v > 0) out[1] += (-1.35 - out[1]) * v;
    const q = lon > 50 ? karstAt(lat, lon, 0, null).k : 0; if (q > 0) { out[0] = Math.max(out[0], q); out[1] += (1 - out[1]) * q; out[2] += (300 - out[2]) * q; out[3] = landHeight(x, y, z, lat, lon, true); }
  }
  if (c > 0) { out[0] = Math.max(out[0], smooth(0, 0.4, c)); out[1] *= 1 - c; out[2] += (1000 - out[2]) * smooth(0, 0.5, c); if (belt <= 0.02) out[3] = landHeight(x, y, z, lat, lon, true); }
  return out;
}
// Footpaths on the mountain valley floors: the line where the RIDGES waves reach a set level, which runs along the
// foot of the walls. The shader draws the same line from the same waves (trailWaves). Metres from the path's middle.
export const TRAIL = 1.75;
export const trailWaves = () => ({ ridges: RIDGES, warp: WARP, warpK: 45 / R });
// The composed valley of the Andes has its own two paths (andes.js): lines in metres around the valley's middle.
let _hp = null;
export function heroPaths() {
  if (!_hp) { const mid = dirOfGeo(...HERO_MID).map(v => v * R); _hp = { mid, reach: 260, lines: HERO_PATHS.map(l => l.map(g => dirOfGeo(...g).map((v, i) => v * R - mid[i]))) }; }
  return _hp;
}
export function trailDist(x, y, z) {
  const { mid, reach, lines } = heroPaths(), px = x * R - mid[0], py = y * R - mid[1], pz = z * R - mid[2];
  if (px * px + py * py + pz * pz < reach * reach) {
    let m = 1e9;
    for (const l of lines) for (let i = 0; i + 1 < l.length; i++) {
      const a = l[i], b = l[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], qx = px - a[0], qy = py - a[1], qz = pz - a[2];
      const t = Math.min(1, Math.max(0, (qx * bx + qy * by + qz * bz) / (bx * bx + by * by + bz * bz))); m = Math.min(m, (qx - bx * t) ** 2 + (qy - by * t) ** 2 + (qz - bz * t) ** 2);
    }
    return Math.sqrt(m);
  }
  warped(x, y, z, _w);
  let f = 0, gx = 0, gy = 0, gz = 0;
  for (const [a, b, c, p, k] of RIDGES) { const h = a * _w[0] + b * _w[1] + c * _w[2] + p, q = k * Math.cos(h); f += k * Math.sin(h); gx += q * a; gy += q * b; gz += q * c; }
  const gr = gx * x + gy * y + gz * z;
  return Math.abs(f - TRAIL) / (Math.hypot(gx - gr * x, gy - gr * y, gz - gr * z) / R + 1e-4);
}
// Soft boxes in latitude and longitude, so dry land and mesas fade in instead of stopping at a straight line.
const soft = (v, a, b, e) => smooth(a - e, a + e, v) * (1 - smooth(b - e, b + e, v));
const DRY = [[-31, -19, 118, 143], [-31, -18, -71, -64.5], [23.4, 35.7, -117.2, -110.6], [25.4, 33, -107.2, -102.4]];   // Australia, the 2nd: Atacama, Puna and Monte; then Sonora with the Mojave, and Chihuahua
// edge widens the fade (colours use a wider one than the relief); wa, wb (−1..1, from zoneLL) make the borders
// wander. Fade and wander both scale with each box's size, so a narrow box still reaches full dryness.
const DRYF = Float64Array.from(DRY.flatMap(([a, b, c, e]) => [a, b, c, e, Math.min(5, (b - a) * 0.3), Math.min(6, (e - c) * 0.18), (b - a) * 0.2, (e - c) * 0.2]));   // each box, how far its borders wander, its widest fade
// Sinai, the Levant and Arabia's Red Sea side dry out toward the Sahara. Its old plain box still says how much there: the mountains of the Near East grow from one chain of chances,
// and any other value would reshuffle them as far as Afghanistan.
const levant = (lat, lon, edge, wa, wb) => (lon > 48 ? 0 : soft(lat + wa * 5, 15, 32, Math.min(1.8 * edge, 3.4)) * soft(lon + wb * 6, -16, 39.5, Math.min(2.2 * edge, 11.1)));
export function dryness(lat, lon, edge = 1, wa = 0, wb = 0) {
  let d = lon > 32 ? dryAsia(lat, lon, edge, wa, wb) : 0;
  if (lon > -19 && lon < 53) d = Math.max(d, (lon > 32 && inAsia(lat, lon)) || noAfrica ? levant(lat, lon, edge, wa, wb) : dryAfrica(lat, lon, edge, wa, wb));
  for (let i = 0; i < DRYF.length; i += 8) {
    const a = DRYF[i], b = DRYF[i + 1], v = lat + wa * DRYF[i + 4], ea = Math.min(1.8 * edge, DRYF[i + 6]); if (v <= a - ea || v >= b + ea) continue;
    const c = DRYF[i + 2], e = DRYF[i + 3], u = lon + wb * DRYF[i + 5], eb = Math.min(2.2 * edge, DRYF[i + 7]); if (u <= c - eb || u >= e + eb) continue;
    d = Math.max(d, soft(v, a, b, ea) * soft(u, c, e, eb));
  }
  return d;
}
export const steppeness = (lat, lon) => soft(lat, -52, -38, 1.5) * soft(lon, -70.5, -62, 1.2);
// Dry grass for the colours and biomes: the Patagonian steppe (its wandering border stops at the Andes, so the wet
// Chilean side stays green) and the Puna of the Altiplano. la, lo: the wandering lat and lon; lon: the real one.
// The Andes' valleys, golden ichu grass (0..1). rh = rangeHeight there.
const andesGold = (lat, lon, rh) => smooth(25, 70, rh) * (lon > -27 && lon < 58 && inAfrica(lat, lon) ? savanna(lat, lon) * 0.85 : lat > 14 ? Math.max(dryWest(lat, lon) * 0.85, sunny(lat, lon) * 0.9, highPlain(lat, lon), steppeAsia(lat, lon) * 0.9) : soft(lat, -41, -7, 2.5) * soft(lon, -81, -62, 1.5));   // and the dry ranges of the American West
const dryGrass = (lat, lon, la, lo) => (lon > -27 && lon < 58 && inAfrica(lat, lon) ? savanna(lat * 0.7 + la * 0.3, lon * 0.7 + lo * 0.3) : lat > 14 ? (lon > -30 ? Math.max(sunny(lat * 0.7 + la * 0.3, lon * 0.7 + lo * 0.3), steppeAsia(lat * 0.6 + la * 0.4, lon * 0.6 + lo * 0.4), highPlain(lat, lon)) : dryWest(la, lo) * rainSide(lat, lon)) : Math.max(steppeness(la, lo) * smooth(-72.4, -71.4, lon), altiplano(lat, lon)));
// Snow line in metres: high in the tropics, down to the sea near the poles; the islands of the high Arctic are white all over. Over
// North America and Europe it is summer, so the snow keeps to the summits (highSnow).
const highSnow = (lat, lon) => (lat < 20 ? 0 : lon < -50 ? smooth(20, 34, lat) * (1 - smooth(67, 73.5, lat)) * smooth(-174, -168, lon) * (1 - smooth(-56, -50, lon))
  : lon > -27 && lon < 72 && lat > 31 ? 0.9 * smooth(31, 34.5, lat) * (1 - smooth(68.5, 74, lat)) * smooth(-27, -25, lon) * (1 - smooth(62, 72, lon)) : 0) + (lat > 40 && lon > 62 ? 0.9 * smooth(40, 50, lat) * (1 - smooth(68.5, 74, lat)) * smooth(62, 72, lon) : 0);
export const snowLine = (lat, lon = 0) => clamp(97 - Math.max(0, Math.abs(lat) - 25) * 1.6, 12, 97) + LOOK.snow - 24 * smooth(70.5, 75.5, lat) + 27 * highSnow(lat, lon);
// Climate borders wander: latitude and longitude nudged by broad noise (wavelengths 4–16°), so rainforest, pine
// forest, tundra, steppe and desert meet along natural curves instead of straight lines. Returns the nudged
// [lat, lon] for the climate bands and the steppe (typically ±2–3°), then the raw nudges (−1..1) that dryness()
// scales to each desert's size. Colours and trees only; the relief keeps the plain values.
const ZONE1 = waves(307, 5, 450, 1700, 1), ZONE2 = waves(331, 5, 450, 1700, 1);
export function zoneLL(x, y, z, lat, lon) {
  const a = sum(ZONE1, x, y, z) / 2.2, b = sum(ZONE2, x, y, z) / 2.2;
  return [lat + a * 3 - mild(lat, lon) - mildAsia(lat, lon), lon + b * 3.5, a, b];   // (Europe lies in the warm, and so does Siberia in summer: europe.js, asia.js)
}
const DRY_EDGE = 1.8;
// How much of each climate zone a place has (0..1), from its wandering latitude. The 0.5 points are the old lines.
const zones = la => ({ rain: 1 - smooth(9, 15, Math.abs(la)), boreal: smooth(47, 54, la), tundra: Math.max(smooth(60, 66, la), smooth(53, 58.5, -la)) });

// The hoop route: new relief must never block it. Heights are capped near each hoop and along each leg.
// The hoops as they lay when the land was made: the ground under their way is lowered (`routeCap`) and no town stands in it. The way home was moved out to sea later, on the 12 km planet; the land stays as it is, or everything would have to be baked again.
export const LAID = [[-42.6, -63.6, 30], [-48.5, -66, 45], [-54.5, -66, 60], [-59.5, -62, 35], [-63.4, -57, 40], [-61, -48, 36], [-55, -50.5, 38], [-51.5, -57.5, 40], [-50, -64, 40], [-45.92, -65.95, 34], [-42.12, -63.44, 22]].map(([lat, lon, alt]) => ({ lat, lon, alt }));
const ROUTE = LAID.map(h => ({ d: dirOfGeo(h.lat, h.lon), alt: h.alt }));
function routeCap(x, y, z, h) {
  let cap = 1e9;
  for (let i = 0; i < ROUTE.length; i++) {
    const A = ROUTE[i], B = ROUTE[i + 1] || A, a = A.d, b = B.d;
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], L = ex * ex + ey * ey + ez * ez;
    const t = L ? clamp(((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / L, 0, 1) : 0;
    const dist = Math.hypot(x - a[0] - t * ex, y - a[1] - t * ey, z - a[2] - t * ez) * R;
    if (dist > 260) continue;
    const top = Math.min(A.alt, B.alt) - 20, k = 1 - smooth(130, 260, dist);
    cap = Math.min(cap, top + (1 - k) * Math.max(0, h - top));
  }
  return Math.min(h, cap);
}
const sum = (W, x, y, z) => { let h = 0; for (let i = 0; i < W.length; i++) { const w = W[i]; h += w[4] * Math.sin(w[0] * x + w[1] * y + w[2] * z + w[3]); } return h; };
const stripMask = (s, w, a) => smooth(a.s0 - 130, a.s0 - 45, s) * (1 - smooth(a.s1, a.s1 + 45, s)) * (1 - smooth(28, 70, Math.abs(w)));
// Ice caps: Antarctica, and Greenland (its north-west reaches 74° W; Iceland, east of 26° W, stays green).
// The frozen sea round the North Pole, white like the ice caps.
export const seaIce = (lat, lon) => lat > 66 && coast(lat, lon) <= 0 && capAt(lat, lon) > 0.3;
const isIce = (lat, lon) => lat < -60 || (lat > 59.5 && lat < 84 && lon < -17 && lon > (lat < 71 ? -56 : -74) && !(lat < 67 && lon > -26));
const iceLand = (lat, lon) => isIce(lat, lon) || glacierIce(lat, lon) > 0.6;   // painted as ice: Iceland's glaciers too

// Height above the radius R for a unit direction (x, y, z): the land, carved by lakes and rivers (inland.js), kept
// clear of the hoop route and flattened on the home strip.
export function heightDir(x, y, z) {
  const [lat, lon] = geoOfDir(x, y, z);
  let h = landHeight(x, y, z, lat, lon);
  const iw = inlandAt(lat, lon), cy = canyonAt(lat, lon, h, iw);
  if (cy.h > h) h += (cy.h - h) * (1 - placeOwn(x, y, z, lat, lon));
  if (lon > 98 && lon < 120.2 && lat > -7 && lat < 30) { const q = lat < 0 ? seaCone(lat, lon) + WATER : karstAt(lat, lon, h, iw).h; if (q > h) h = q; }   // towers of limestone, and Krakatoa in its strait (asia.js, ranges.js)
  if (iw) h = carveInland(h, iw.d, iw.level, cy.high > 0 ? cy.high * (1 - placeOwn(x, y, z, lat, lon)) : 0);
  if (FLATS.size) {
    const flat = townFlat(x, y, z, h, iw, lat, lon);
    // Levelling a town moves the valley floor, never the mountain walls beside it.
    if (flat !== h && mountainLand(lat, lon).belt > 0) h = flat + (h - flat) * smooth(1, 8, h - landHeight(x, y, z, lat, lon, true)); else h = flat;
  }
  if (lon < -34 && lon > -80 && lat < 13 && lat > -27) { const q = hillAt(lat, lon, h, iw).h; if (q > h) h = q; }   // Sugarloaf, Corcovado, the Ávila... (southamerica.js)
  h = placeLand(x, y, z, lat, lon, h, 'top');
  if (h > 12) h = routeCap(x, y, z, h);
  const s = sOfDir(x, y, z), w = wOfDir(x, y, z);
  const m = stripMask(s, w, M1.home);
  return m > 0 ? h * (1 - m) : h;
}
// Town ground (setTownFlats, from decor.js before anything samples the ground for drawing or physics): inside a
// town the land is eased onto a gentle plane fitted to it (at most a few % of slope), fully within r0 and blending
// back to the natural ground by r1 with a smoothstep, so there are no terraces and no walls at the rim. The shore
// and the sea are left alone, and so are the home strip's approach and climb-out.
const FLATS = new Map(), FK = 20;
const flatKey = (i, j, k) => ((i + 64) * 128 + (j + 64)) * 128 + (k + 64);
export function setTownFlats(list) {
  FLATS.clear();
  for (const f of list) {
    const s = sOfDir(f.c[0], f.c[1], f.c[2]), w = wOfDir(f.c[0], f.c[1], f.c[2]);
    f.strip = s > -520 - f.r1 && s < 1100 + f.r1 && Math.abs(w) < 130 + f.r1;     // can it reach the home strip?
    const e = f.r1 / R;
    for (let i = Math.floor((f.c[0] - e) * FK); i <= Math.floor((f.c[0] + e) * FK); i++)
      for (let j = Math.floor((f.c[1] - e) * FK); j <= Math.floor((f.c[1] + e) * FK); j++)
        for (let k = Math.floor((f.c[2] - e) * FK); k <= Math.floor((f.c[2] + e) * FK); k++) {
          const key = flatKey(i, j, k), l = FLATS.get(key); if (l) l.push(f); else FLATS.set(key, [f]);
        }
  }
}
function townFlat(x, y, z, h, iw, lat, lon) {
  const l = FLATS.get(flatKey(Math.floor(x * FK), Math.floor(y * FK), Math.floor(z * FK)));
  if (!l || h < WATER + 0.2) return h;
  const own = 1 - placeOwn(x, y, z, lat, lon); if (own <= 0) return h;   // places built by hand level their own ground: the towns beside them stop at their rim
  for (const f of l) {
    const e = (x * f.E[0] + y * f.E[1] + z * f.E[2]) * R, n = (x * f.N[0] + y * f.N[1] + z * f.N[2]) * R;
    const r = Math.hypot(e, n); if (r >= f.r1) continue;
    let w = (1 - smooth(f.r0, f.r1, r)) * own;
    if (f.keep) w *= smooth(f.keep.r, f.keep.r + 70, Math.hypot(x - f.keep.c[0], y - f.keep.c[1], z - f.keep.c[2]) * R);   // the launch pad's ground stays as it is
    if (f.strip) {
      const hs = sOfDir(x, y, z), hw = Math.abs(wOfDir(x, y, z));
      w *= 1 - smooth(-520, -400, hs) * (1 - smooth(950, 1100, hs)) * (1 - smooth(45, 130, hw));
    }
    // Low land by the water is raised at most by its own height over the shore line, and by a 10% slope from a lake
    // or river's edge, so the town ground slopes down to the water instead of standing on a little cliff.
    const target = Math.max(WATER + 0.9, f.h0 + f.gx * e + f.gy * n);
    let up = (f.firm || 1.2) * (h - WATER - 0.2);   // firm: steeper, for a big city built right up to its beach
    if (iw) up = Math.min(up, 0.1 * iw.d);
    h += Math.min(target - h, Math.max(0, up)) * w;
  }
  return h;
}

// Lakes and rivers in the ground: a flat bed just under the water's surface (the shader paints the water on it),
// banks a little above the water beside it, and valley walls where the river cuts through higher ground. d is the
// signed distance to the water's edge (m), L the water's level. The sea and its shore are left alone.
function carveInland(h, d, L, gorge = 0) {
  if (d < 0) return Math.min(h, L - 0.3);
  if (h < WATER + 0.2) return h;
  const lb = L + 0.4 - d * 0.35, ub = L + 0.4 + d * (0.95 + gorge);   // a gorge has steeper walls (canyon.js)
  const hc = h < lb ? lb : h > ub ? ub : h;
  return h + (hc - h) * (1 - smooth(60, 84, d));
}
// The water of a lake or river at a direction, if any: { d, level, who } (see inland.js).
export const inlandDir = (x, y, z) => { const [lat, lon] = geoOfDir(x, y, z); return inlandAt(lat, lon); };
// In a lake or river, or right on its bank: nothing is built or planted there.
export const wetDir = (x, y, z) => { const iw = inlandDir(x, y, z); return !!iw && iw.d < 2.5; };
// The Altiplano: a high plain between the ranges of the central Andes, where Lake Titicaca lies.
const altiplano = (lat, lon) => soft(lat, -22.6, -14.2, 0.9) * soft(lon, -70.4, -66.3, 0.8);

const SCREE = 5;   // m
// The land's own height, before lakes and rivers.
// bare: without the rock of the grown mountains, i.e. their valley floors.
function landHeight(x, y, z, lat, lon, bare = false) {
  const far = coast(lat, lon); let h, sd = far, bed = 1.7, rise = 0;
  if (far > -12 && far < 6 && lon > -26 && lon < 164 && (lon < 58.4 ? lat > -37 : lat > -12)) {   // Europe's, Asia's and Africa's rocky coasts and fjords rise faster (europe.js, asia.js, africa.js)
    let up = 1, down = 1; if (lon < 56 && lat > 33) { const q = shoreShape(lat, lon); up = q[0]; down = q[1]; rise = q[2]; } if (lon > 32) { const q = shoreAsia(lat, lon); up += q[0] - 1; down += q[1] - 1; rise += q[2]; } if (lat < 36 && lon < 58.4 && !noAfrica) { const q = shoreAfrica(lat, lon); up += q[0] - 1; down += q[1] - 1; rise += q[2]; }
    if (far > 0) sd *= up; else { bed *= down; rise = 0; }
  }
  // Heights are continuous across the coast (water level exactly at sd = 0), so the drawn shoreline, the water
  // mesh's depth and the surf all agree.
  const ice = isIce(lat, lon);
  if (sd <= 0) h = Math.max(-20, WATER + sd * bed);                       // sea floor
  else {
    const { belt, lift, hill, andes } = mountainLand(lat, lon), south = lat < -60, shelf = south ? shelfAt(lat, lon) : 0;
    const calm = (1 - 0.8 * belt) * (south ? 0.16 * (1 - shelf) : lon > 42 && !(lat < 11 && lon < 52) ? 1 - 0.8 * plainAsia(lat, lon) : lat < 32 && lat > -26 && lon > -18 && lon < 47 && !noAfrica && !(lon > 32 && inAsia(lat, lon)) ? 1 - 0.8 * plainAfrica(lat, lon) : 1), inland = smooth(0, 6, sd);   // valley floors between mountains are nearly level, ice shelves are flat
    h = ice ? WATER + (south ? 9 * smooth(0, 0.16, sd) : 6.5 * smooth(0, 0.7, sd)) + Math.min(sd, 3) * 0.6 * (1 - shelf)       // the ice ends in a cliff at the water (Antarctica's coast is baked, so there it is a wall)
      : WATER + Math.min(sd, 3) * 1.35 + (rise > 0 ? rise * smooth(0, 2.2, sd) * (1 - smooth(1.2, 3.4, far)) : 0);   // rocky shores and small islands stand up out of the sea
    h += inland * (sum(MEADOW, x, y, z) * 0.6 + 1.2) * (1 - 0.75 * shelf);
    h += inland * calm * 16 * Math.max(0, sum(HILLS, x, y, z) / 3) * (1 - 0.85 * soft(lat, -40, -30, 1.5) * soft(lon, -65, -56, 1.5));   // flat pampas, fading in
    // Rolling knolls, kept off the home strip, its approach and climb-out.
    const hs = sOfDir(x, y, z), hw = Math.abs(wOfDir(x, y, z));
    const open = 1 - smooth(-520, -400, hs) * (1 - smooth(950, 1100, hs)) * (1 - smooth(45, 130, hw));
    h += inland * open * calm * 7.5 * smooth(-0.3, 2.4, sum(KNOLLS, x, y, z));
    const rng = belt > 0 ? 0 : rangeHeight(lat, lon);
    if (rng > 0.5) h += rng * smooth(0, 4, sd) * mountain(x, y, z);   // sharp ridges and peaks instead of a smooth wall
    if (belt > 0) h += lift * smooth(0.8, 5.7, sd) + belt * (andes ? heroRise(lat, lon) : rangeLumps(x, y, z) * (ice ? 0.5 : 1) * smooth(0, 2, sd)) + hill * smooth(0.1, 1.7, far);
    const alti = altiplano(lat, lon);
    if (alti > 0.001) {   // a plain at ~48 m between the ranges
      const hp = 48 + sum(KNOLLS, x, y, z) * 0.7 + sum(MEADOW, x, y, z) * 0.5;
      h += (hp - h) * alti * smooth(0, 4, sd);
    }
    // Mesas: stepped plateaus with cliffs in the deserts and the dry west of Patagonia.
    const mesa = Math.max(dryness(lat, lon), steppeness(lat, lon) * (1 - smooth(-68.5, -67, lon)));
    if (mesa > 0.01) {
      const m = sum(MESA, x, y, z) / 2.2;
      const sand = sandAt(lat, lon); if (sand > 0) h += (1 - belt) * (lon > 36 ? smooth(2, 8, sd) * duneAt(lat, lon, sand) : smooth(0.8, 4, sd) * duneAfrica(lat, lon, sand));   // the Namib's stand right behind the beach
      h += (1 - belt) * (1 - sand) * mesa * smooth(1, 6, sd) * (11 * smooth(0.05, 0.17, m) + 9 * smooth(0.55, 0.66, m));
    }
    if (south) h += sheetAt(lat, lon) + sheetWaves(lat, lon) * inland * (1 - 0.8 * shelf); else if (ice) h += 34 * smooth(0, 8, sd);        // the ice sheets of Antarctica and Greenland
    else if (lon < -15 && lat > 63) h += glacierIce(lat, lon);
    if (!bare) {   // the rock of the mountains stands on the floor, with a little scree (or drifted snow) in the angle between them
      const r = rockOf(lat, lon, h - SCREE, far * PX);
      if (r > -99) { const w = SCREE * (1 - 0.8 * heroPlain(lat, lon)), d = Math.abs(r - h); h = Math.max(h, r) + (d < w ? (w - d) ** 2 / (4 * w) : 0); }
    }
  }
  if (lat > 66 && h < WATER + 3) { const c = capAt(lat, lon); if (c > 0) h = Math.max(h, WATER - 4 + (4 + capTop(lat, lon)) * c); }   // the sea ice round the North Pole
  return bare ? h : placeLand(x, y, z, lat, lon, h);   // and the places built by hand (places.js)
}
const rockOf = (lat, lon, floor, far) => (lon < -62 && lon > -83 && lat < 7 && lat > -57 ? andesAt(lat, lon, floor, far) : Math.max(andesAt(lat, lon, floor, far), rangeRock(lat, lon, floor, far)));
export const floorDir = (x, y, z, lat, lon) => landHeight(x, y, z, lat, lon, true);   // the ground without the mountains' rock
// Does the rock of grown mountains stand within `radius` metres of a place? Towns and roads keep to the valley floors.
export function rockAround(d, radius, ring = 14) {
  const [lat, lon] = geoOfDir(d[0], d[1], d[2]); if (!andesReady()) return false;
  const M = R * D2R, k = M * Math.cos(lat * D2R), q = [0, 0, 0];
  for (let r = 0; r <= radius + 0.1; r += ring) for (let i = 0, n = r ? Math.ceil(6.283 * r / ring) : 1; i < n; i++) {
    const la = lat + Math.sin(i / n * 6.283) * r / M, lo = lon + Math.cos(i / n * 6.283) * r / k, c = canyonAt(la, lo, 8, null); if (c.high > 0.02 || c.h > 10 || karstAt(la, lo, 8, null).h > 9 || hillAt(la, lo, 0).h > 9 || volcanoTop(la, lo)) return true;   // the canyon plateau and the buttes count as well
    const h = rockOf(la, lo, -50, 999); if (h < 0) continue;
    dirOfGeo(la, lo, q); if (h > landHeight(q[0], q[1], q[2], la, lo, true) + 2) return true;
  }
  return false;
}
export const heightSW = (s, w) => { const d = dirOf(s, w); return heightDir(d[0], d[1], d[2]); };
export const inStrip = (s, w, a) => s >= a.s0 && s <= a.s1 && Math.abs(w) <= M1.stripHalf;

// Ground colours: bright toy-planet biomes. Returns sRGB 0..1 into out.
const HEX = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
// Land palette (sRGB 0..1). Exported for the look panel (landPanel.js), which can change it and recolour the tiles.
export const COL = Object.fromEntries(Object.entries({
  shallow: '#7fd8c8', deep: '#2b7cc0', beach: '#f1d99b',
  snow: '#f8fbfd', snow2: '#e2edf6', iceCliff: '#b9d6ec',
  rock: '#bf8f69', rock2: '#93613f', rockHigh: '#a99a90', granite: '#a7a6aa', granite2: '#7c808c',
  glacier: '#e6f2fa', glacier2: '#b3d4ea',
  desert: '#eab766', desert2: '#dea254', tibet: '#c4b672', tibet2: '#a3a55f', gobi: '#d8caa4', gobi2: '#c4b28c', dune: '#f0c680', dune2: '#e7b468', duneShade: '#c88d50', canyon: '#c56c40', canyon2: '#a9573a',
  steppe: '#dbbd6e', steppe2: '#c9a45a', steppe3: '#bcb76c', puna: '#e8ae48', puna2: '#cf923a',
  tundra: '#bdb98a', tundra2: '#9fad74', rust: '#b0794a', moss: '#7f9450', prairie: '#cdc268', salt: '#f3efe6', redsand: '#d98d5a', redsand2: '#c57a4d', sage: '#a9a272', juniper: '#8c9a5c', boreal: '#5f945a', boreal2: '#76a463', rain: '#5a9647', rain2: '#70a854',
  savanna: '#d9ad5e', savanna2: '#cb9c4e', savanna3: '#b9a858', laterite: '#c07a4c', reg: '#d9c096', reg2: '#c9a878', namib: '#dd8f58', namib2: '#cc7a48', delta: '#8fb552', delta2: '#76a548',
  steep: '#93ad5c', wheat: '#e0ca78', meadow: '#bdcc5c', meadow2: '#9fba4f', meadow3: '#d6d870',
  forest: '#3f7d40', forest2: '#569150', heather: '#a87c98', lava: '#5b5a55', lava2: '#46464a', moor: '#93a350', lime: '#d8cba6', lime2: '#c4b189', blacksand: '#54545a',
}).map(([k, v]) => [k, HEX(v)]));
// Land look settings the panel can change: how high above the water the beach sand reaches (m), the snow line
// (m up or down from its usual height) and how far the Patagonian glaciers reach (0 none … 1 down to the sea).
export const LOOK = { sand: 1.3, snow: -6, glacier: 1 };
// Ice fields where glaciers flow down to the sea: Patagonia's two ice fields, and the Darwin range in Tierra del Fuego.
const ICEFIELDS = [[-51.6, -46.3, -74.6, -70.9], [-55.4, -54.2, -71.5, -67.8]];
const icefield = (lat, lon) => { let g = 0; for (const [a, b, c, d] of ICEFIELDS) g = Math.max(g, soft(lat, a, b, 0.7) * soft(lon, c, d, 0.7)); return g; };
// Glacier ice (0..1): over the high ground of an ice field (the steepest spires stay bare rock), and in tongues
// down the valleys to the sea.
export function glacierAt(x, y, z, lat, lon, h, slope) {
  const gz = icefield(lat, lon) * LOOK.glacier;
  if (gz <= 0 || h < WATER) return 0;
  const rg = rangeHeight(lat, lon), valley = 1 - smooth(0.1, 0.28, wallAt(x, y, z, lat, lon, h));
  return gz * Math.max(smooth(48, 60, h - slope * 40), valley * smooth(80, 100, rg) * smooth(WATER + 0.2, WATER + 0.8, h)) * (1 - smooth(0.45, 0.8, slope));
}
// Biome name for a point: sea, lake (lakes and rivers), beach, snow, rock, desert, steppe, tundra, boreal, rain,
// forest (dense temperate forest), steep, wheat, meadow.
export function biome(x, y, z, h, slope) {
  const [lat, lon] = geoOfDir(x, y, z);
  if (h < WATER - 0.2) return 'sea';
  const iw = inlandAt(lat, lon);
  if (iw && iw.d < 0.5) return 'lake';
  const own = placeLook(x, y, z, lat, lon); if (own && own.biome && own.k > 0.5) return own.biome;
  const ice = iceLand(lat, lon) || seaIce(lat, lon), line = snowOn(lat, lon, rangeHeight(lat, lon));
  const sh = h - Math.min(slope, 0.7) * 14;   // snow and glaciers as groundRGB paints them (the crests hold snow lower down)
  if (ice || sh > line + 7 || (sh > line - 7 && sh + (wallAt(x, y, z, lat, lon, h) - 0.5) * 14 > line) || glacierAt(x, y, z, lat, lon, h, slope) > 0.5) return 'snow';
  if (h < WATER + Math.max(0.7, LOOK.sand * 0.85)) return 'beach';   // no trees or flowers on the sand
  if (lon < -34 && lon > -80 && lat < 13 && lat > -27 && (hillAt(lat, lon).wood > 0.4 || cloudForest(lat, lon) * smooth(8, 22, rangeHeight(lat, lon)) > 0.4)) return cloudForest(lat, lon) > 0.3 ? 'forest' : 'rain';   // the wooded hills over Rio, Caracas and Bogotá
  if (h > (lat > 0 ? Math.max(line - 22, 34) : line - 22) || slope > 0.55) return 'rock';
  const [la, lo, wa, wb] = zoneLL(x, y, z, lat, lon);   // wandering climate borders, as in groundRGB
  const cy = canyonAt(lat, lon, h, null); if (cy.k > 0.5) return cy.high > 0.5 ? 'steppe' : 'desert';
  if (landUse(x, y, z, lat, lon, h, slope, _lu)[1] > 0.45 && (lat < -33 || lat > 21.5)) return lat > 47.5 && (!inEurope(lat, lon) || plantsEurope(lat, lon) === 'taiga') ? 'boreal' : 'forest';   // dense temperate forest, and the pine forests of the north
  if (lon > -27 && lon < 58.5 && inAfrica(lat, lon)) {   // Africa (africa.js): sand, golden savanna, rainforest, gardens along the rivers
    if (_lu[1] > 0.45) return 'rain'; const r = ribbonAt(lat, lon); if (r > 0.45) return 'meadow';
    return dryness(lat, lon, DRY_EDGE, wa, wb) > 0.5 ? 'desert' : rainAfrica(lat, lon) > 0.5 ? 'rain' : savanna(lat, lon) > 0.4 ? 'steppe' : slope > 0.3 ? 'steep' : 'meadow';
  }
  if (andesGold(lat, lon, rangeHeight(lat, lon)) > 0.5) return 'steppe';
  if (dryGrass(lat, lon, la, lo) > 0.5) return 'steppe';   // Patagonian steppe, the Puna: dry grass
  if (dryness(lat, lon, DRY_EDGE, wa, wb) > 0.5) return 'desert';
  if (la > 63 || la < -56) return 'tundra';
  if (la > 50) return 'boreal';
  if (Math.abs(la) < 12) return 'rain';
  if (_lu[1] > 0.45) return 'rain';   // dense subtropical forest (Atlantic forest, Yungas)
  if (slope > 0.3) return 'steep';
  if (sum(FIELDS, x, y, z) > 2.0) return 'wheat';
  return 'meadow';
}
const mix3 = (a, b, t, out) => { for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; };
const _t = [0, 0, 0], _t2 = [0, 0, 0], HEATH = waves(401, 5, 60, 190, 1);
const SALT = [[40.78, -113.75, 0.42, 0.62], [32.85, -106.4, 0.2, 0.22]];   // the Bonneville salt flats, White Sands: lat, lon, half sizes in degrees
// What the land is made of right at the water: sand, grey shingle in the cold (as the shaders paint it), snow where it lies down to the sea.
const _sh = [0, 0, 0], SHINGLE = (0.3 * COL.beach[0] + 0.55 * COL.beach[1] + 0.15 * COL.beach[2]) * 0.66;
function shoreCol(lat, lon) {
  const a = Math.abs(lat); if (a < 40) return COL.beach; if (inIceland(lat, lon)) return COL.blacksand;
  const [c0, c1] = lat > 0 && lon > -12.5 && lon < 58 ? [54, 61] : [40, 50];   // Europe's beaches are golden much farther north (view/shoreGround.js)
  mix3(COL.beach, [SHINGLE, SHINGLE, SHINGLE * 0.985], smooth(c0, c1, a) * 0.85, _sh);
  return a < 60 ? _sh : mix3(_sh, COL.snow2, smooth(4, -8, snowLine(lat, lon)), _sh);
}
export function groundRGB(x, y, z, h, slope, out = [0, 0, 0], far = false) {
  wildRGB(x, y, z, h, slope, out, far); if (h < WATER) return out;
  const [lat, lon] = geoOfDir(x, y, z), q = placeLook(x, y, z, lat, lon); return q && q.col ? mix3(out, q.col, q.c * q.k, out) : out;   // the places built by hand
}
function wildRGB(x, y, z, h, slope, out, far) {
  // Under water (rarely seen now that the sea is opaque): wet sand turning turquoise, then deep blue.
  if (h < WATER) {
    mix3(COL.shallow, COL.deep, smooth(WATER - 0.5, -12, h), out); if (h <= WATER - 1) return out;
    const [la, lo] = geoOfDir(x, y, z); return mix3(shoreCol(la, lo), out, smooth(WATER, WATER - 1.0, h), [0, 0, 0]).map((v, i) => (out[i] = v));
  }
  const [lat, lon] = geoOfDir(x, y, z), ice = iceLand(lat, lon) || seaIce(lat, lon), line = snowLine(lat, lon);
  const v = far ? 0.5 : 0.5 + 0.5 * Math.sin(sum(MEADOW, x, y, z) * 1.3);   // gentle patches of tone (too fine for far tiles)
  if (ice) return slope > 0.55 ? mix3(COL.snow2, COL.iceCliff, smooth(0.55, 1.0, slope), out) : mix3(COL.snow, COL.snow2, smooth(0.15, 0.6, slope) * 0.8 + v * 0.2, out);   // the ice caps
  // Living ground first: meadow, blended into wheat, pine forest, tundra and rainforest along wandering borders.
  const [la, lo, wa, wb] = zoneLL(x, y, z, lat, lon), Z = zones(la), af = lon > -27 && lon < 58.5 && inAfrica(lat, lon), rib = af ? ribbonAt(lat, lon) : 0; if (af) { Z.rain = rainAfrica(lat, lon); Z.boreal = Z.tundra = 0; }
  const wild = Math.max(Z.rain, Z.boreal, Z.tundra);
  if (v < 0.5) mix3(COL.meadow2, COL.meadow, v * 2, out); else mix3(COL.meadow, COL.meadow3, v * 2 - 1, out);
  const wheat = wild >= 1 || inNorth(lat, lon) || inEurope(lat, lon) || inAsia(lat, lon) || af ? 0 : smooth(1.8, 2.25, sum(FIELDS, x, y, z)) * (1 - wild);   // North America, Europe, Asia and Africa have real fields instead (landUse)
  if (wheat > 0) mix3(out, COL.wheat, wheat, out);
  if (Z.boreal > 0) mix3(out, mix3(COL.boreal, COL.boreal2, v, _t), Z.boreal, out);
  if (Z.tundra > 0) {   // tundra: straw and green, in the north with rusty heath and dark moss between (too fine for far tiles)
    mix3(COL.tundra, COL.tundra2, v, _t);
    if (lat > 0) { const q = far ? 0 : (sum(HEATH, x, y, z) + sum(KNOLLS, y, z, x)) / 3; mix3(_t, COL.rust, far ? 0.16 : smooth(0.2, 1, q) * 0.7, _t); mix3(_t, COL.moss, far ? 0.25 : smooth(0, 0.8, -q) * 0.75, _t); }
    mix3(out, _t, Z.tundra, out);
  }
  if (lat > 50 && lon > -26 && lon < 9.5) {   // Iceland: moss, straw and dark lava; heather on the moors of Britain, Ireland and the Faroes
    const q = far ? 0 : (sum(HEATH, x, y, z) + sum(KNOLLS, y, z, x)) / 3;
    if (inIceland(lat, lon)) { mix3(COL.meadow2, COL.moor, v, out); mix3(out, COL.tundra2, smooth(0.1, 0.9, -q) * 0.7, out); mix3(out, mix3(COL.lava, COL.lava2, v, _t), (far ? 0.35 : smooth(0.0, 0.55, q)) * 0.85, out); }
    else { const w = moors(lat, lon); if (w > 0) { mix3(out, COL.moor, w * 0.5, out); mix3(out, COL.heather, w * (far ? 0.3 : smooth(0.05, 0.7, q) * 0.85), out); } }
  }
  const plain = prairie(la, lo); if (plain > 0) mix3(out, COL.prairie, plain * (0.35 + 0.4 * v), out);   // tall grass of the Great Plains
  if (Z.rain > 0) mix3(out, mix3(COL.rain, COL.rain2, v, _t), Z.rain, out);
  const forest = landUse(x, y, z, lat, lon, h, slope, _lu)[1];   // dense forest: dark green under the canopy
  if (forest > 0) mix3(out, mix3(COL.forest, COL.forest2, v, _t), forest * 0.8, out);
  const tower = lon > 98 && lon < 120.2 ? karstAt(lat, lon, 0, null).k : 0, vol = burns(lat, lon) ? volcanoTop(lat, lon) : 0;
  if (tower > 0) mix3(out, mix3(COL.forest2, COL.meadow, 0.25 + 0.5 * v, _t), tower * 0.8 * smooth(0.12, 0.4, slope), out);   // bushes and moss cling to the limestone
  const sa = lon < -34 && lon > -80 && lat < 13 && lat > -27 ? hillAt(lat, lon) : null, mist = sa ? cloudForest(lat, lon) * Math.max(smooth(8, 22, rangeHeight(lat, lon)), smooth(0.35, 0.6, slope)) : 0, wood = sa ? Math.max(sa.wood, mist) : 0;   // the green hills of the South American cities
  if (sa && (wood > 0 || sa.rock > 0)) mix3(out, mix3(COL.forest2, COL.meadow, (lat < 0 ? 0.3 : 0.42 - 0.4 * cloudForest(lat, lon)) + 0.3 * v, _t), Math.max(wood, sa.rock) * 0.85, out);
  const steep = smooth(0.3, 0.5, slope) * 0.6 * (1 - Math.max(Z.rain, Z.boreal, forest, tower, wood, Math.abs(vol)));
  if (steep > 0) mix3(out, COL.steep, steep, out);
  // Dry land: Patagonian steppe and the deserts, with red canyon walls on their cliffs. In the mountains (mtn) the
  // dry valley floors are golden grass instead of desert sand, and the slopes are rock (below), not canyon red.
  const rh = rangeHeight(lat, lon), mtn = smooth(25, 70, rh);
  const st = dryGrass(lat, lon, la, lo) * (1 - forest) * (1 - wood), dry = dryness(lat, lon, DRY_EDGE, wa, wb);
  if (st > 0 && af) {   // savanna: straw and gold with a breath of green, red earth showing through here and there
    const q = far ? 0.2 : smooth(0.25, 1.1, sum(HEATH, x, y, z) / 2); mix3(COL.savanna, COL.savanna2, v, _t); mix3(_t, COL.savanna3, far ? 0.3 : smooth(-0.2, 0.9, sum(KNOLLS, y, z, x) / 2) * 0.6, _t); mix3(_t, COL.laterite, q * 0.5, _t); mix3(out, _t, st, out);
  } else if (st > 0) mix3(out, v < 0.5 ? mix3(COL.steppe3, COL.steppe, v * 2, _t) : mix3(COL.steppe, COL.steppe2, v * 2 - 1, _t), st, out);
  const gold = andesGold(lat, lon, rh) * (1 - wood);
  if (gold > 0) mix3(out, v < 0.5 ? mix3(COL.puna2, COL.puna, v * 2, _t) : mix3(COL.puna, COL.steppe3, (v * 2 - 1) * 0.35, _t), gold * 0.95, out);
  const tib = lon > 70 && lon < 106 ? highPlain(lat, lon) : 0; if (tib > 0) mix3(out, v < 0.5 ? mix3(COL.tibet2, COL.tibet, v * 2, _t) : mix3(COL.tibet, COL.steppe3, (v * 2 - 1) * 0.4, _t), tib * 0.85, out);   // the short grass of Tibet: straw with a breath of green
  if (dry > 0) {
    mix3(COL.desert, COL.desert2, v, _t); if (lon > 70 && lat > 35 && lon < 120) mix3(_t, mix3(COL.gobi, COL.gobi2, v, _t2), smooth(70, 80, lon), _t);   // the stone deserts north of Tibet are pale and grey
    if (af) { if (isNamib(lat, lon)) mix3(_t, COL.namib, 0.55, _t); else mix3(_t, mix3(COL.reg, COL.reg2, v, _t2), smooth(-0.15, 0.75, sum(LANDN, x, y, z) / 2) * 0.75, _t); }   // the Sahara: gold, with wide plains of pale gravel; the Namib is red
    if (mtn > 0) mix3(_t, v < 0.5 ? mix3(COL.puna2, COL.puna, v * 2, _t2) : mix3(COL.puna, COL.steppe3, v * 2 - 1, _t2), mtn * 0.85, _t);
    mix3(out, _t, dry, out);
  }
  if (rib > 0 && lat > -31) mix3(out, mix3(COL.delta, COL.delta2, v, _t), rib * 0.85 * Math.max(dry > 0 ? 1 : 0, smooth(12, 16, lat)), out);   // the gardens along the Nile
  const cy = canyonAt(lat, lon, 0, null), ck = cy.k;   // the canyon country: red sand below, pale stone with juniper on top (the walls: view/canyonGround.js)
  if (ck > 0) {
    const g = far ? 0.3 : smooth(-0.2, 0.9, sum(HEATH, x, y, z) / 2), top = cy.high * smooth(30, 44, h);
    mix3(COL.redsand, COL.redsand2, v, _t); mix3(_t, COL.sage, g * 0.55, _t); mix3(_t, mix3(COL.steppe, COL.juniper, 0.25 + 0.6 * g, _t2), top, _t); mix3(out, _t, ck, out);
  }
  for (const [a, b, p, q] of SALT) { const e = Math.hypot((lat - a) / p, (lon - b) / q) + 0.12 * (v - 0.5); if (e < 1.25) mix3(out, COL.salt, 1 - smooth(0.85, 1.25, e), out); }
  const arid = Math.max(st, dry) * (1 - ck);
  const dune = arid > 0.2 ? sandAt(lat, lon) : 0; if (dune > 0) mix3(out, af && isNamib(lat, lon) ? mix3(COL.namib, COL.namib2, v, _t) : mix3(COL.dune, COL.dune2, v, _t), dune, out);
  if (arid > 0.2 && slope > 0.25) mix3(out, dune > 0.4 ? COL.duneShade : inEurope(lat, lon) ? mix3(COL.lime, COL.lime2, v, _t) : mix3(COL.canyon, COL.canyon2, v, _t), smooth(0.25, 0.6, slope) * arid * (1 - mtn), out);
  // Bare rock above the tree line and on steep slopes: warm brown in the dry and warm ranges (the Andes, the
  // Himalaya), grey granite toward the poles (Patagonia, the Rockies, the Alps); paler and greyer up high.
  // In the mountain ranges (rockLook) the shader paints the rock and the snow per pixel instead, on the grass here.
  const shaded = ice ? 0 : smooth(14, 34, rh);
  const tree = lat > 0 ? Math.max(line - 34, 24) : line - 34;   // in the north the open tundra climbs higher than the snow line would have it
  if (vol > 0) mix3(out, mix3(COL.lava, COL.lava2, v, _t), vol * (1 - shaded), out);   // the bare summits of the green volcanoes
  const rock = Math.max(smooth(tree, tree + 18, h), smooth(0.5, 0.85, slope) * (1 - arid)) * (1 - shaded) * (1 - Math.max(Math.abs(vol), tower, wood));
  if (rock > 0) {
    const gr = smooth(38, 48, Math.abs(la)), rv = 0.5 + 0.5 * Math.sin(sum(SNOWN, x, y, z) * 2.1);   // finer streaks than v
    mix3(mix3(COL.rock, COL.rock2, rv, _t), mix3(COL.granite, COL.granite2, rv, _t2), gr, _t);
    mix3(_t, COL.rockHigh, smooth(line - 20, line + 10, h) * 0.6, _t);
    mix3(out, _t, rock, out);
  }
  // Snow: above the snow line (ragged, thinner on steep faces, reaching lower along the crests), and all over the
  // ice caps.
  const cr = rock > 0 ? crest(x, y, z) : 0;
  // High ranges (the Andes, the Himalaya) hold snow a little lower, and steep faces keep some of it: snow caps.
  const sline = snowOn(lat, lon, rh);
  const snow = ice ? 1 : (1 - shaded) * (1 - wood) * smooth(sline - 3, sline + 3, h - Math.min(slope, 0.7) * 14 + sum(SNOWN, x, y, z) * 3 + (cr - 0.5) * 14);
  if (snow > 0) mix3(out, ice && slope > 0.55 ? mix3(COL.snow2, COL.iceCliff, smooth(0.55, 1.0, slope), _t) : mix3(COL.snow, COL.snow2, smooth(0.15, 0.6, slope) * 0.8 + v * 0.2, _t), snow, out);
  // Patagonian ice fields: ice over the high ground (the steepest spires stay bare rock), and glacier tongues down
  // the valleys to the sea, with blue crevasse streaks.
  const glac = ice ? 0 : glacierAt(x, y, z, lat, lon, h, slope);
  if (glac > 0) mix3(out, mix3(COL.glacier, COL.glacier2, smooth(0.45, 0.95, 0.5 + 0.5 * Math.sin(sum(SNOWN, x, y, z) * 3.2)) * 0.7, _t), glac, out);
  // The beach sand is painted per pixel in the ground shader (toy.js), with a wandering edge; here only a hint of it
  // just at the water, so the vertex colour under the shoreline is not green.
  const sand = ice ? 0 : (1 - glac) * (1 - smooth(WATER + 0.1, WATER + 0.5, h));
  return sand > 0 ? mix3(out, shoreCol(lat, lon), sand, out) : out;
}
// Farmland and dense forest, in the Americas, Europe and Asia: 0..1 each. Where farm > 0 the ground shader (fields.js) draws a
// patchwork of fields (yellow wheat, green crops, ploughed earth, hedges); where forest > 0 the ground turns dark
// green under a canopy of crowns, and the trees grow closer together (terrain.js). Boxes are lat a..b, lon c..d.
const FARMS = [
  [-38.6, -28.6, -64.6, -57.3],   // the Pampas: Buenos Aires, Santa Fe, Córdoba, Entre Ríos
  [-34.6, -30.2, -58.1, -53.4],   // Uruguay
  [-31.2, -19.8, -56.2, -46.8],   // southern Brazil: Rio Grande do Sul to São Paulo
  [-18.4, -11.6, -58.4, -46.6],   // the soy fields of Mato Grosso and Goiás
  [-38.2, -32.6, -72.1, -70.9],   // Chile's Central Valley
  [-27.4, -22.6, -57.1, -54.7],   // eastern Paraguay
];
const FORESTS = [
  [-30.5, -4.5, -55, -34],        // the Atlantic forest, along the coast only
  [-45.5, -37.2, -75, -71.0],     // the Valdivian rainforest of southern Chile
  [-24.5, -12.6, -66.2, -62.9],   // the Yungas: cloud forest on the eastern slopes of the Andes
  [-15, 8.5, -80, -46],           // the Amazon (with the rainforest zone below)
];
const box = (lat, lon, [a, b, c, d], e) => soft(lat, a, b, e) * soft(lon, c, d, e);
const LANDN = waves(353, 4, 900, 2200, 1);
export function landUse(x, y, z, lat, lon, h, slope, out = [0, 0]) {
  wildUse(x, y, z, lat, lon, h, slope, out); const q = placeLook(x, y, z, lat, lon);
  if (q) { if (q.farm >= 0) out[0] += (q.farm - out[0]) * q.k; if (q.wood >= 0) out[1] += (q.wood - out[1]) * q.k; }
  return out;
}
function wildUse(x, y, z, lat, lon, h, slope, out) {
  out[0] = out[1] = 0;
  const north = inNorth(lat, lon), east = !north && inEurope(lat, lon);
  if (h >= WATER + 0.8 && !north && !east && inAsia(lat, lon)) {   // Asia (asia.js)
    const [la, lo, wa, wb] = zoneLL(x, y, z, lat, lon), n = sum(LANDN, x, y, z) / 2, line = snowLine(lat, lon), bare = Math.max(smooth(line - 38, line - 26, h), oldHills(lat, lon) ? smooth(0.6, 0.85, slope) : smooth(0.26, 0.44, slope));
    const dry = Math.max(steppeAsia(lat, lon) * 0.7, dryness(lat, lon, DRY_EDGE, wa, wb), highPlain(lat, lon)), steps = riceSteps(lat, lon);
    let f = farmAsia(lat + wa * 0.7, lon + wb * 0.9); f *= (1 - smooth(0.18, 0.32, slope)) * (1 - smooth(30, 44, h)) * smooth(WATER + LOOK.sand, WATER + LOOK.sand + 0.8, h) * smooth(-0.95, -0.55, n + 0.25 * sum(KNOLLS, y, z, x)) * (1 - 0.45 * smooth(0.75, 1, dry));
    if (steps > 0) f = Math.max(f, steps * (1 - smooth(0.62, 0.8, slope)) * smooth(WATER + LOOK.sand, WATER + LOOK.sand + 0.8, h) * smooth(-0.55, -0.1, n + 0.45 * sum(KNOLLS, y, z, x) - 0.02 * Math.max(0, h - 34)));   // rice climbs the hills in steps
    out[0] = f; out[1] = woodsAsia(lat + wa * 1.1, lon + wb * 1.3) * (1 - bare) * smooth(-0.85, -0.4, n + 0.3) * (1 - f) * (1 - smooth(0.4, 0.8, dry)) * (1 - smooth(0.6, 0.95, zones(la).tundra)); return out;
  }
  if (h >= WATER + 0.8 && !north && !east && lon > -27 && lon < 58.5 && inAfrica(lat, lon)) {   // Africa (africa.js)
    const [, , wa, wb] = zoneLL(x, y, z, lat, lon), n = sum(LANDN, x, y, z) / 2, line = snowLine(lat, lon), bare = Math.max(smooth(line - 38, line - 26, h), oldHills(lat, lon) ? smooth(0.6, 0.85, slope) : smooth(0.26, 0.44, slope)), low = (1 - smooth(0.2, 0.34, slope)) * smooth(WATER + LOOK.sand, WATER + LOOK.sand + 0.8, h);
    const dry = Math.max(savanna(lat, lon) * 0.6, dryness(lat, lon, DRY_EDGE, wa, wb)), rib = ribbonAt(lat, lon);
    const f = Math.max(farmAfrica(lat + wa * 0.5, lon + wb * 0.6) * (1 - smooth(34, 50, h)) * smooth(-0.9, -0.45, n + 0.25 * sum(KNOLLS, y, z, x)) * (1 - 0.5 * smooth(0.75, 1, dry)), lat > 0 || lon > 40 ? smooth(0.3, 0.75, rib) * 0.96 : 0) * low;   // the ribbons along the desert rivers are all fields
    out[0] = f; out[1] = woodsAfrica(lat + wa * 0.7, lon + wb * 0.8) * (1 - bare) * smooth(-0.9, -0.45, n + 0.3) * (1 - f) * (1 - smooth(0.55, 0.95, dry)) * (1 - rib); return out;
  }
  if (h < WATER + 0.8 || (!east && lon > -30) || (!north && !east && (lon < -85 || lat > 14 || lat < -57))) return out;
  const [la, lo, wa, wb] = zoneLL(x, y, z, lat, lon), n = sum(LANDN, x, y, z) / 2;
  if (east) {   // Europe (europe.js): small countries, so the patches between the fields are small too
    if (inIceland(lat, lon)) return out;
    const line = snowLine(lat, lon), bare = Math.max(smooth(line - 38, line - 26, h), oldHills(lat, lon) ? smooth(0.5, 0.75, slope) : smooth(0.24, 0.42, slope)), dry = Math.max(sunny(lat, lon), dryness(lat, lon, DRY_EDGE, wa, wb));
    let f = farmEurope(lat + wa * 0.8, lon + wb); f *= (1 - smooth(0.18, 0.32, slope)) * (1 - smooth(26, 40, h)) * smooth(WATER + LOOK.sand, WATER + LOOK.sand + 0.8, h) * smooth(-0.95, -0.55, n + 0.25 * sum(KNOLLS, y, z, x)) * (1 - 0.35 * smooth(0.6, 1, dry));
    out[0] = f; out[1] = woodsEurope(lat + wa * 0.8, lon + wb) * (1 - bare) * smooth(-0.75, -0.3, n + 0.3) * (1 - f) * (1 - smooth(0.45, 0.85, dry)) * (1 - smooth(0.6, 0.95, zones(la).tundra)); return out;
  }
  if (north) {   // North America (north.js)
    const line = snowLine(lat, lon), bare = Math.max(smooth(line - 38, line - 26, h), oldHills(lat, lon) ? smooth(0.5, 0.75, slope) : smooth(0.2, 0.36, slope)), dry = Math.max(dryWest(la, lo) * rainSide(lat, lon), dryness(lat, lon, DRY_EDGE, wa, wb), canyonAt(lat, lon, h, null).k);
    let f = farmNorth(lat + wa * 1.1, lon + wb * 1.3); f *= (1 - smooth(0.18, 0.32, slope)) * (1 - smooth(26, 40, h)) * smooth(WATER + LOOK.sand, WATER + LOOK.sand + 0.8, h) * smooth(-0.85, -0.45, n) * (1 - 0.8 * smooth(0.6, 1, dry));
    out[0] = f; out[1] = woodsNorth(lat + wa * 1.5, lon + wb * 1.5) * (1 - bare) * smooth(-0.75, -0.3, n + 0.3) * (1 - f) * (1 - smooth(0.3, 0.7, dry)) * (1 - smooth(0.6, 0.95, zones(la).tundra)); return out;
  }
  const line = snowLine(lat), bare = Math.max(smooth(line - 38, line - 26, h), smooth(0.2, 0.36, slope));   // as the trees (terrain.js)
  // Farms: on gentle low ground, with patches of wild land left between them.
  let farm = 0;
  for (const B of FARMS) farm = Math.max(farm, box(lat + wa * 1.2, lon + wb * 1.2, B, 1.0));
  farm *= (1 - smooth(0.18, 0.32, slope)) * (1 - smooth(26, 40, h)) * smooth(WATER + LOOK.sand, WATER + LOOK.sand + 0.8, h) * smooth(-0.75, -0.35, n);
  farm *= 1 - Math.max(dryGrass(lat, lon, la, lo), dryness(lat, lon, DRY_EDGE, wa, wb));
  if (farm > 0) {   // not on the home strip and the grass around it
    const st = M1.home, s = sOfDir(x, y, z), w = wOfDir(x, y, z);
    const ds = Math.max(0, st.s0 - 60 - s, s - st.s1 - 60), dw = Math.max(0, Math.abs(w) - 70);
    farm *= smooth(0, 50, Math.hypot(ds, dw));
  }
  // Forests: the Atlantic forest keeps near the coast (about 3°); the Amazon follows the rainforest zone.
  let forest = 0;
  for (let i = 0; i < FORESTS.length; i++) {
    let f = box(lat + wa * 1.5, lon + wb * (i === 1 ? 0.4 : 1.5), FORESTS[i], i === 1 ? 0.6 : 1.2);   // Chile's strip is narrow
    if (i === 0) f *= 1 - smooth(6, 10, coast(lat, lon));
    if (i === 3) f *= zones(la).rain;
    forest = Math.max(forest, f);
  }
  forest *= (1 - bare) * smooth(-0.6, -0.2, n + 0.3) * (1 - farm);
  if (lon > -80 && lat < 13 && lat > -27) { const w = Math.max(hillAt(lat, lon).wood, cloudForest(lat, lon) * Math.max(smooth(8, 22, rangeHeight(lat, lon)), smooth(0.35, 0.6, slope))); if (w > 0) { forest = Math.max(forest, 0.96 * w * (1 - smooth(1.2, 1.7, slope) * (1 - cloudForest(lat, lon)))); farm *= 1 - w; } }   // the hills over the big cities are woods
  if (lon > -80 && lat < 13 && lat > -42) { const w = inCitySA(lat, lon); if (w > 0) { farm *= 1 - w; const k = lat > -27 ? Math.max(hillAt(lat, lon).wood, cloudForest(lat, lon) * Math.max(smooth(8, 22, rangeHeight(lat, lon)), smooth(0.35, 0.6, slope))) : 0; forest *= 1 - w * (1 - k); } }
  out[0] = farm; out[1] = forest;
  return out;
}
const _lu = [0, 0];
// Groves: where trees grow in clumps (−1..1, high = trees).
const GROVES = waves(97, 6, 120, 380, 1);
export const grove = (x, y, z) => sum(GROVES, x, y, z) / 4.8;

// Dirt farm roads around the home field, as (s, w) polylines. Visual only.
const TRACKS = [
  [[-40, -44], [-80, -66], [-150, -92], [-250, -104], [-340, -86], [-450, -30]],
  [[-150, 56], [-60, 92], [60, 120], [180, 112], [240, 82]],
  [[240, 82], [360, 70], [430, 0], [420, -64]],
  [[-150, 56], [-270, 120]],   // these two stop short of the bridge over the Paraná (places/country.js)
  [[-40, -44], [60, -68], [180, -105], [260, -135], [340, -105], [420, -64]],   // meets the one above by the beach
  [[640, 20], [580, 120], [430, 190], [200, 228]],
];
// Each track wanders a little either side of its straight legs.
export const ROADS = TRACKS.map((track, n) => {
  const out = [track[0]];
  for (let i = 0; i < track.length - 1; i++) {
    const [a1, b1] = track[i], [a2, b2] = track[i + 1], len = Math.hypot(a2 - a1, b2 - b1), k = Math.max(2, Math.round(len / 45));
    for (let j = 1; j <= k; j++) {
      const t = j / k, off = j === k ? 0 : Math.sin(j * 2.2 + i * 1.7 + n) * 11;
      out.push([a1 + (a2 - a1) * t - (b2 - b1) / len * off, b1 + (b2 - b1) * t + (a2 - a1) / len * off]);
    }
  }
  return out;
});
export function roadDist(s, w) {
  let best = 1e9;
  for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) {
    const [a1, b1] = r[i], [a2, b2] = r[i + 1], dx = a2 - a1, dy = b2 - b1;
    const t = clamp(((s - a1) * dx + (w - b1) * dy) / (dx * dx + dy * dy), 0, 1);
    best = Math.min(best, Math.hypot(s - a1 - t * dx, w - b1 - t * dy));
  }
  return best;
}
