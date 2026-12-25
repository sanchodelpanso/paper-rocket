// Every town and village on the Earth, and the roads between them, worked out as plain data in one go:
//   1. listTowns(): where they are (by hand round the home field and along Mission 1, the famous cities, the highway
//      hubs, and a few hundred more spread over the land), moved to ground that can be built on, none overlapping;
//   2. the ground under each is levelled (setTownFlats in planet.js);
//   3. the highway network between them (highways.js), one per landmass;
//   4. each town's plan (townplan.js), joined to the highways and farm tracks that reach it.
// No three.js. It takes a second or more, so the game runs it in a worker while the models load (townWorker.js,
// settle.js); Node tools run it directly. Same input, same towns: each place draws from its own random source, so
// moving one hill does not reshuffle the rest of the world.
import { R, WATER, M1, LAID, ROADS, dirOf, dirOfGeo, geoOfDir, sOfDir, wOfDir, heightDir, biome, inlandDir, rockAround, setTownFlats } from './planet.js';
import { clearTileGrids, meshHeightCache } from './tiles.js';
import { planTown, fitTownFlat, townRadius, rngOf, frameAt } from './townplan.js';
import { buildNetwork, densify, joinRest, WORLD } from './highways.js';
import { RoadLine, RoadNet, profileOf } from './roadline.js';
import { PLACES, dirAt, geoAt, hold, inPlace, townOf, uvOf } from './places.js';
import { HUBS_SA } from './hubs.js';
import { styleAt } from './townstyles.js';
import { LAUNCH, nearLaunch } from './launchSite.js';
import { onLane } from './airstrips.js';
import { CITIES_SA, geoIn, hillAt, shoreLine, inland } from './southamerica.js';
import { STADIUM } from './stadium.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const D2R = Math.PI / 180, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hAt = d => heightDir(d[0], d[1], d[2]);
const metres = (a, b) => Math.acos(Math.min(1, dot(a, b))) * R;
// Step `east` and `north` metres over the surface from a unit direction.
function step(d, east, north) {
  const [lat, lon] = geoOfDir(d[0], d[1], d[2]), deg = 180 / Math.PI / R;
  return dirOfGeo(lat + north * deg, lon + east * deg / Math.max(0.2, Math.cos(lat * D2R)));
}
// In a lake or river, or closer than `gap` metres to its edge.
const wetAt = (d, gap) => { const iw = inlandDir(d[0], d[1], d[2]); return !!iw && iw.d < gap; };
function seek(d, min = 0.3) {
  for (let r = 0; r < 420; r += 12) for (let a = 0; a < 6.28; a += r ? 12 / r : 7) {
    const p = step(d, Math.cos(a) * r, Math.sin(a) * r), h = hAt(p);
    if (h > WATER + min && h < 55 && !wetAt(p, 6)) return p;
  }
  return null;
}
// The home strip with its approach and climb-out, the launch pad and the hoops stay clear of buildings and scenery
// (decor.js uses this too).
const HOOPS = LAID.map(h => ({ d: dirOfGeo(h.lat, h.lon), alt: h.alt }));
export function blockedAt(d, height, radius, own) {
  const s = sOfDir(d[0], d[1], d[2]), w = wOfDir(d[0], d[1], d[2]);
  if (s > -420 && s < 950 && Math.abs(w) < 30 + radius) return true;
  if (nearLaunch(d, radius) || onLane(d, radius, height) || inPlace(d, ...geoOfDir(d[0], d[1], d[2]), radius, own)) return true;   // the launch pad, and the places built by hand (places.js), but for the town of its `own`
  return HOOPS.some(h => metres(d, h.d) < 24 + radius && hAt(d) + height > h.alt - M1.ringR - 4);
}
// How much of the ground round a place can be built on (0..1): dry land, not too high, off the flight path.
function roomAt(d, rad) {
  let n = 0, ok = 0;
  for (const k of [0, 0.35, 0.7, 1]) for (let i = 0, m = k ? 8 : 1; i < m; i++) {
    const a = (i + k) / m * 6.283, p = step(d, Math.cos(a) * rad * k, Math.sin(a) * rad * k), h = hAt(p); n++;
    if (h > WATER + 0.8 && h < 58 && !wetAt(p, 4) && !blockedAt(p, 12, 3)) ok++;
  }
  return ok / n;
}
// A town's middle, moved to the nearest place with room for it and no mountain rock standing within it.
function settle(d, rad) {
  if (roomAt(d, rad) >= 0.4 && !rockAround(d, rad * 1.1)) return d;
  for (let r = 30; r < 420; r += 30) for (let a = 0; a < 6.28; a += 45 / r) {
    const p = step(d, Math.cos(a) * r, Math.sin(a) * r), h = hAt(p);
    if (h > WATER + 0.8 && h < 60 && !wetAt(p, 25) && roomAt(p, rad) >= 0.55 && !rockAround(p, rad * 1.1)) return p;
  }
  return null;
}

// The famous cities, each with its region's architecture. [lat, lon, big?, style, towers?]
const CITIES = [
  // South and Latin America: Rio de Janeiro, São Paulo, Santiago, Lima, Mexico City
  [-22.9, -43.2, 2, 'sa', true], [-23.5, -46.6, 2, 'sa', true], [-33.4, -70.6, 1, 'sa', true], [-12.0, -77.0, 1, 'sa', true], [19.4, -99.1, 2, 'sa', true],
  // North America and Oceania: New York, San Francisco, Chicago, Toronto, Sydney, Melbourne
  [40.7, -74.0, 2, 'mod', true], [37.8, -122.4, 2, 'mod', true], [41.9, -87.6, 2, 'mod', true], [43.7, -79.4, 1, 'mod', true], [-33.9, 151.2, 2, 'mod', true], [-37.8, 145.0, 1, 'mod', true],
  // Europe: Paris, London, Amsterdam, Rome, Prague, Moscow
  [48.8, 2.3, 2, 'eu', true], [51.5, -0.1, 2, 'eu', true], [52.4, 4.9, 1, 'eu', false], [41.9, 12.5, 2, 'eu', true], [50.1, 14.4, 1, 'eu', false], [55.7, 37.6, 2, 'eu', true],
  // The Mediterranean and the desert lands: Athens, Madrid, Cairo, Marrakech, Dubai; and Cape Town
  [38.0, 23.7, 1, 'med', false], [40.4, -3.7, 1, 'med', true], [30.0, 31.2, 2, 'dm', true], [31.6, -8.0, 1, 'dm', false], [25.2, 55.3, 2, 'dm', true], [-33.9, 18.4, 1, 'med', true],
  // Asia: Tokyo, Kyoto, Beijing, Seoul, Shanghai, Singapore, Delhi
  [35.7, 139.7, 2, 'ea', true], [35.0, 135.7, 1, 'ea', false], [39.9, 116.4, 2, 'ea', true], [37.6, 127.0, 2, 'ea', true], [31.2, 121.5, 2, 'ea', true], [1.3, 103.8, 1, 'mod', true], [28.6, 77.2, 2, 'in', true],
  // More of Asia: Mumbai, Kolkata, Chennai, Dhaka, Kathmandu, Colombo, Karachi; Bangkok, Hanoi, Saigon, Yangon, Kuala Lumpur, Jakarta, Manila
  [19.2, 73.2, 2, 'in', true], [22.7, 88.4, 2, 'in', true], [13.1, 80.0, 1, 'in', true], [24.1, 90.2, 1, 'in', true], [27.7, 85.3, 1, 'in', false], [7.0, 80.2, 1, 'in', false], [25.0, 67.3, 1, 'dm', true],
  [13.9, 100.5, 2, 'se', true], [21.1, 105.7, 1, 'ea', true], [10.9, 106.7, 1, 'se', true], [17.0, 96.0, 1, 'se', false], [3.2, 101.7, 1, 'se', true], [-6.4, 106.9, 2, 'se', true], [14.7, 121.0, 1, 'se', true],
  // Hong Kong, Chengdu, Xi'an, Harbin, Taipei, Osaka, Sapporo, Busan, Lhasa; Ulan Bator, Vladivostok, Irkutsk, Novosibirsk, Yakutsk
  [22.6, 114.1, 2, 'ea', true], [30.6, 104.1, 1, 'ea', true], [34.3, 108.9, 1, 'ea', false], [45.7, 126.6, 1, 'ea', true], [24.9, 121.4, 1, 'ea', true], [34.7, 135.4, 1, 'ea', true], [43.0, 141.4, 1, 'ea', false], [35.4, 129.0, 1, 'ea', true], [29.7, 91.2, 1, 'ti', false],
  [47.9, 106.9, 1, 'mn', false], [43.4, 132.1, 1, 'si', false], [52.4, 104.2, 1, 'si', false], [55.0, 82.9, 1, 'si', true], [62.0, 129.6, 1, 'si', false],
  // Tashkent and Samarkand, Almaty, Tehran, Isfahan, Baghdad, Riyadh, Mecca, Jerusalem, Istanbul's neighbour Ankara
  [41.3, 69.2, 1, 'dm', true], [39.6, 66.9, 1, 'dm', false], [43.4, 76.9, 1, 'si', false], [35.4, 51.4, 2, 'dm', true], [32.6, 51.7, 1, 'dm', false], [33.3, 44.3, 1, 'dm', true], [24.7, 46.7, 1, 'dm', true], [21.5, 39.9, 1, 'dm', false], [31.9, 35.1, 1, 'dm', false], [39.9, 32.8, 1, 'med', true],
];

// Africa's: lat, lon, big?, towers?
const CITIES_AF = [
  [6.6, 3.5, 2, true], [-1.3, 36.8, 2, true], [9.0, 38.7, 1, true], [-26.1, 28.0, 2, true], [15.6, 32.6, 1, true], [33.5, -7.5, 1, true], [36.6, 3.0, 1, true], [36.7, 10.1, 1, false], [31.1, 30.0, 1, true], [34.0, -5.0, 1, false],   // Lagos, Nairobi, Addis Ababa, Johannesburg, Khartoum, Casablanca, Algiers, Tunis, Alexandria, Fes
  [14.8, -17.2, 1, true], [5.7, -0.2, 1, true], [5.5, -4.0, 1, true], [12.7, -8.0, 1, false], [16.8, -3.0, 1, false], [12.0, 8.5, 1, false], [-4.4, 15.4, 1, true], [-8.9, 13.4, 1, true], [-6.8, 39.1, 1, true], [-4.0, 39.6, 1, false],   // Dakar, Accra, Abidjan, Bamako, Timbuktu, Kano, Kinshasa, Luanda, Dar es Salaam, Mombasa
  [0.4, 32.5, 1, true], [-1.95, 30.1, 1, false], [-15.4, 28.3, 1, true], [-17.8, 31.0, 1, true], [-25.8, 32.4, 1, true], [-29.8, 30.8, 1, true], [-22.5, 17.1, 1, false], [-18.9, 47.5, 1, false], [32.8, 13.2, 1, false], [25.7, 32.6, 1, false],   // Kampala, Kigali, Lusaka, Harare, Maputo, Durban, Windhoek, Antananarivo, Tripoli, Luxor
];

// Every settlement: { dir, pattern, size, style?, metro?, yaw?, slots?, seed, rad }. fits: stays exactly where it is put.
export function listTowns() {
  const out = [], r = rngOf(903);
  const town = (dir, pattern, size, o = {}) => { const seed = Math.floor(r() * 1e9); if (dir) out.push({ dir, pattern, size, seed, ...o }); };
  const village = (dir, homes, o) => town(dir, 'village', Math.min(2, homes / 7), o), home = (s, w) => dirOf(s, w);
  // Round the home field: the riverside city and its hamlets.
  town(home(335, -190), 'city', 2, { style: 'sa', metro: true, yaw: 0.35 });
  village(home(-330, 180), 9); village(home(560, 140), 8); village(home(170, 235), 7, { slots: [] }); village(home(-230, -175), 8); village(home(-620, -20), 9);
  // Along the Mission 1 route, each beside a hoop so it passes under a wing.
  const near = (lat, lon, e = 0, n = 0) => seek(step(dirOfGeo(lat, lon), e, n));
  village(near(-42.6, -64.4), 8); village(near(-46.2, -67.0, 30), 9); village(near(-50.3, -69.0), 7);
  town(near(-54.2, -68.3), 'city', 1, { style: 'sa' });       // Ushuaia
  village(near(-54.2, -67.6, 20, -10), 8);
  town(dirOfGeo(-51.55, -58.7), 'village', 0.8, { style: 'eu', seed: 2, fits: true });   // the Falklands: a small island, so the place is picked by hand
  village(near(-50.0, -68.2), 8); village(near(-45.9, -67.4, -20), 8); village(near(-39.0, -62.2, -30), 9);
  town(near(-38.0, -57.8, -15), 'city', 1, { style: 'sa', metro: true });     // Mar del Plata
  for (const [lat, lon, size, style, metro] of CITIES) town(seek(dirOfGeo(lat, lon), 0.5), 'city', size, { style, metro });
  for (const [, lat, lon, size] of HUBS_SA) if (size) town(seek(dirOfGeo(lat, lon), 0.5), 'city', size, { style: 'sa', metro: size === 2 });
  // The rest of the planet, so every continent feels alive.
  for (let i = 0, made = 0; i < 3600 && made < 310; i++) {
    const q = rngOf(i * 7919 + 17), z = q() * 2 - 1, t = q() * Math.PI * 2, k = Math.sqrt(1 - z * z), d = [k * Math.cos(t), z, k * Math.sin(t)];
    const h = hAt(d); if (h < WATER + 1 || h > 42 || wetAt(d, 30)) continue;
    const b = biome(d[0], d[1], d[2], h, 0); if (b === 'snow' || b === 'rock') continue;
    if (Math.abs(sOfDir(d[0], d[1], d[2])) < 900 && Math.abs(wOfDir(d[0], d[1], d[2])) < 900) continue;   // home is placed by hand
    made++;
    const seed = Math.floor(q() * 1e9);
    if (q() < 0.2) out.push({ dir: d, pattern: 'city', size: 1, seed }); else out.push({ dir: d, pattern: 'village', size: Math.min(2, (5 + Math.floor(q() * 6)) / 7), seed });
  }
  // Central America: none of the random ones fell there, and the road from Mexico to Panama needs them.
  for (const [lat, lon, homes, seed] of [[14.5, -89.4, 9, 41], [14.0, -86.2, 0, 42], [12.6, -84.6, 9, 43], [9.75, -83.2, 10, 44]]) out.push({ dir: seek(dirOfGeo(lat, lon), 0.5), pattern: homes ? 'village' : 'city', size: homes ? homes / 7 : 1, style: 'sa', seed });
  // Africa's cities (Cairo, Marrakech and Cape Town are in the list above).
  CITIES_AF.forEach(([lat, lon, size, metro], i) => out.push({ dir: seek(dirOfGeo(lat, lon), 0.5), pattern: 'city', size, style: styleAt(lat, lon), metro, seed: 77003 + i * 7919 }));
  // The big cities laid out by hand (southamerica.js) take the place of the planned ones near them.
  for (const c of CITIES_SA) {
    const dir = dirOfGeo(...c.at), rad = townRadius('city', c.size), old = out.filter(q => q.dir && metres(q.dir, dir) < (c.stadium ? 190 : 260) && (q.pattern === 'city' || c.stadium)).sort((a, b) => metres(a.dir, dir) - metres(b.dir, dir))[0];
    const q = { dir, pattern: 'city', size: c.size, seed: c.seed, style: c.style, metro: c.metro, yaw: c.yaw, slots: c.slots, plan: c, fits: true, rad };
    if (old) out[out.indexOf(old)] = q; else out.push(q);
  }
  // And the towns of the places built by hand (places.js): the planned city they stand for goes.
  for (const p of PLACES) {
    const c = townOf(p), dir = dirAt(p, ...(p.city?.at || [0, 0])); if (p.city || p.instead || p.alone) for (let i = out.length - 1; i >= 0; i--) if (out[i].dir && !out[i].plan && metres(out[i].dir, dir) < (out[i].pattern === 'city' ? Math.max(p.instead || 330, p.alone || 0) : p.alone || 0)) out.splice(i, 1);   // alone: no villages either
    if (c) out.push({ dir, pattern: c.pattern, size: c.size, seed: c.seed, style: c.style, metro: c.metro, yaw: c.yaw, slots: c.slots, plan: c, fits: true });
  }
  // Room to build, then no overlaps (a hub can land on a route village): the biggest stays, then the first listed.
  for (const q of out) { q.rad = townRadius(q.pattern, q.size); if (!q.fits) q.dir = settle(q.dir, q.rad); }
  const rank = q => (q.pattern === 'city' ? 10 : 0) + (q.metro ? 5 : 0) + (q.plan ? 4 : 0) + q.size, kept = [];
  for (const q of out.map((q, i) => ({ q, i })).filter(x => x.q.dir).sort((a, b) => rank(b.q) - rank(a.q) || a.i - b.i).map(x => x.q))
    if (kept.every(k => metres(k.dir, q.dir) > 0.9 * (k.rad + q.rad))) kept.push(q);
  for (const q of kept) { [q.lat, q.lon] = geoOfDir(q.dir[0], q.dir[1], q.dir[2]); q.style ||= styleAt(q.lat, q.lon); }
  return kept;
}

// Level the ground under the towns. Returns the flats, for setTownFlats in another thread.
export function levelTowns(list) {
  setTownFlats([]);
  const flats = list.map(q => { if (q.plan?.place) return null;   // a place levels its own ground
    const f = fitTownFlat(q.dir, q.pattern, q.size, d => !wetAt(d, 3) && !(q.plan?.hills && onHill(d)), q.plan ? (q.plan.level ? 0 : 0.018) : undefined); if (f && q.plan) f.firm = q.plan.firm || 3.4; return f; }).filter(Boolean);
  for (const f of flats) if (nearLaunch(f.c, f.r1 + 70)) f.keep = { c: LAUNCH.dir, r: LAUNCH.clear + 8 };
  setTownFlats(flats); clearTileGrids();
  return flats;
}

// What the planner needs for a city laid out by hand: its street along the shore, and where nothing may be built.
const onHill = d => { const [la, lo] = geoOfDir(d[0], d[1], d[2]), h = hillAt(la, lo).h; return h > WATER + 2.5; };
export function byHand(c) {
  const at = (x, y) => hAt(dirOfGeo(...geoIn(c, x, y))), line = c.guide && shoreLine(c.guide, at), F = frameAt(dirOfGeo(...c.at)), local = ([x, y]) => F.local(dirOfGeo(...geoIn(c, x, y)));
  const p = c.place, own = p?.city; const extra = own ? { houses: own.houses, exact: own.exact, ...(own.streets ? { streets: own.streets.map(q => ({ cls: q.cls, open: q.open, pts: q.p.map(([u, v]) => F.local(dirAt(p, u, v))) })) } : {}), ...(own.zone ? { zoneOf: (x, y, cls) => own.zone(...uvOf(p, F.dir(x, y)), cls) } : {}) } : {};   // streets and zones a place draws itself
  return { whole: true, ...extra, avenue: line && c.avenue ? inland(line, c.avenue).filter((_, i, A) => i % 3 === 0 || i === A.length - 1).map(local) : null, square: c.square, monument: c.monument, areas: c.areas, voids: [...(c.voids || []), ...(c.stadium ? [STADIUM.ground(c)] : [])] };
}

// A road of a place that runs out over its rim and meets nobody there (the sea or a cliff begins) goes back to the last dry and gentle spot and ends in a turning loop.
function turnBack(highways, own) {
  const cells = new Map(), key = (x, y, z) => ((x + 1024) * 2048 + y + 1024) * 2048 + z + 1024, cell = p => p.map(v => Math.floor(v * R / 16)); highways.forEach((h, i) => { for (const p of h.pts) { const k = key(...cell(p)); (cells.get(k) || cells.set(k, []).get(k)).push([i, p]); } });
  const met = (p, i) => { const c = cell(p); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const [j, q] of cells.get(key(c[0] + x, c[1] + y, c[2] + z)) || []) if (j !== i && metres(p, q) < 9) return true; return false; };
  for (const { i, ends } of own) for (const e of [0, 1]) {
    const h = highways[i]; if (!ends[e]) continue; const P = e ? h.pts.slice() : h.pts.slice().reverse(); if (P.length < 8 || met(P.at(-1), i)) continue;
    const H = P.map(hAt), fine = k => H[k] > WATER + 0.8 && Math.abs(H[k] - H[k - 1]) < 0.16 * metres(P[k], P[k - 1]) + 0.1; let dry = P.length - 1; while (dry > 3 && H[dry] <= WATER + 0.8) dry--;   // whatever stands in the water goes, however long it is
    let n = dry; while (n > 3 && dry - n < 22 && !(fine(n) && fine(n - 1) && fine(n - 2))) n--;
    if (n < 4 || dry - n >= 22) { if (dry < 4 || dry === P.length - 1) continue; n = dry; } P.length = n + 1; const whole = P.slice(); let round = false;
    if (h.kind !== 'rail' && h.kind !== 'foot') for (let back = 0; back < 5 && P.length > 6 && !round; back++) {   // the loop needs room: a little farther back if there is none
      const a = P.at(-2), b = P.at(-1), l = metres(a, b), X = b.map((v, k) => (v - a[k]) * R / l), Y = [b[1] * X[2] - b[2] * X[1], b[2] * X[0] - b[0] * X[2], b[0] * X[1] - b[1] * X[0]], r = 7.5, L = [];
      for (let k = 1; k <= 14; k++) { const t = k * 2 * Math.PI / 14, x = r * (1 - Math.cos(t)), y = r * Math.sin(t), q = b.map((v, m) => v + (X[m] * x + Y[m] * y) / R), s = Math.hypot(...q); L.push(q.map(v => v / s)); }
      const h0 = hAt(b); if (L.every(q => { const g = hAt(q); return g > WATER + 0.6 && Math.abs(g - h0) < 1.8; })) { P.push(...L); round = true; } else P.length--;
    }
    const Q = round ? P : whole; h.pts = e ? Q : Q.reverse();
  }
}

// Everything. catalog: { model: { w, d, h } }. Returns { flats, highways: [{ id, w, kind, pts }], plans, parts (ms) };
// `plans` are planTown's, without their functions (towns.js puts the local frame back).
export function planSettlements({ catalog }) {
  const t0 = now(), list = listTowns(), t1 = now(), flats = levelTowns(list), t2 = now();
  const stop = (id, lat, lon, kind = 'road') => ({ id, lat, lon, kind, w: kind === 'road' ? 7 : 6 });
  const stops = PLACES.flatMap(p => [...(p.road?.length ? [stop(p.id, ...p.road)] : []), ...(p.roads || []).map(([u, v, kind]) => stop(p.id, ...geoAt(p, u, v), kind))]);   // roads: the same in the place's own metres, and there may be several
  for (const q of stops) if (!Number.isFinite(q.lat + q.lon)) throw new Error(`${q.id}: road or roads is not a place on the Earth`);   // one bad end would quietly cancel everybody's
  // A path of a place that runs out over its rim wants to go on, listed or not; one that ends on another path of a place is there already.
  const meets = (p, l, e) => { const d = dirAt(p, e[0], e[1]); return PLACES.some(q => dot(q.c, p.c) > 0.99 && (q.paths || []).some(m => { if (m === l || m.kind === 'rail') return false; const [u, v] = uvOf(q, d); return m.p.some((a, i) => i && Math.hypot(a[0] - u, a[1] - v) < 6); })); };
  for (const p of PLACES) for (const l of p.paths || []) { if (l.kind === 'rail' || l.p.length < 2) continue; for (const e of [l.p[0], l.p.at(-1)]) {
    if (hold(p, e[0], e[1]) > 0.45 || meets(p, l, e)) continue; const [lat, lon] = geoAt(p, e[0], e[1]), d = dirAt(p, e[0], e[1]), apart = q => { const c = dirOfGeo(q.lat, q.lon); return Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]) * R; };
    if (stops.every(q => apart(q) > 12) && !(p.city?.door && Math.hypot(p.city.door[0] - e[0], p.city.door[1] - e[1]) < 12)) stops.push(stop(p.id, lat, lon, l.kind || 'dirt')); } }
  const doors = list.filter(q => q.plan?.place?.city.door !== false && (!q.plan?.place?.road || q.plan.place.city.door)).map(q => { const p = q.plan?.place, e = p?.city.door; if (!e) return q; const [lat, lon] = geoOfDir(...dirAt(p, ...e)); return { ...q, lat, lon }; }), net = buildNetwork(doors, WORLD, { stops }), t3 = now();
  const highways = net.roads.map((e, id) => ({ id, w: e.w || 7, kind: e.kind || 'road', pts: e.dirs }));
  const inPlaces = []; for (const p of PLACES) for (const l of p.paths || []) { if (l.p.length > 1) inPlaces.push({ i: highways.length, ends: [l.p[0], l.p.at(-1)].map(e => hold(p, e[0], e[1]) <= 0.65) }); highways.push({ id: highways.length, w: l.w || 6, kind: l.kind || 'dirt', lay: l.lay, pts: densify(l.p.map(([u, v]) => dirAt(p, u, v)), 8), ...(l.bridge ? { bridge: l.bridge } : {}) }); }   // the places' own roads (lay: it lies on the ground the place made for it, nothing is filled or cut)
  const free = PLACES.flatMap(p => (p.paths || []).filter(l => l.kind !== 'rail' && l.kind !== 'foot' && l.p.length > 1).flatMap(l => [l.p[0], l.p.at(-1)].filter(e => hold(p, e[0], e[1]) <= 0.45).map(e => ({ d: dirAt(p, e[0], e[1]), kind: l.kind || 'dirt', w: l.w || 6 }))));
  for (const l of joinRest(highways, doors.map(q => ({ d: dirOfGeo(q.lat, q.lon), r: q.plan?.place?.city.door ? 20 : 34 })), free, WORLD)) highways.push({ id: highways.length, ...l });
  turnBack(highways, inPlaces);
  // Which roads come near which town: a box round each road first, then its points.
  const span = pts => { const lo = [2, 2, 2], hi = [-2, -2, -2]; for (const p of pts) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } return { lo, hi }; };
  for (const h of highways) h.box = span(h.pts);
  const farm = ROADS.map(l => { const pts = l.map(([s, w]) => dirOf(s, w)); return { pts, box: span(pts) }; });
  const comesNear = (l, c, rad) => {
    const e = rad / R; for (let k = 0; k < 3; k++) if (l.box.lo[k] > c[k] + e || l.box.hi[k] < c[k] - e) return false;
    const k = Math.cos(e); return l.pts.some(p => dot(p, c) > k);
  };
  const plans = [], streets = [], homeward = dirOf(0, 0);
  for (const q of list) {
    const rad = q.rad * 2.2, roads = [...farm.filter(l => comesNear(l, q.dir, rad)).map(l => l.pts), ...highways.filter(h => comesNear(h, q.dir, rad))];
    const plan = planTown({ center: q.dir, seed: q.seed, pattern: q.pattern, size: q.size, style: q.style, metro: q.metro, yaw: q.yaw, slots: q.slots, catalog, blocked: d => blockedAt(d, 12, 3, q.plan?.place) || (q.plan?.hills && onHill(d)) || !!q.plan?.place?.city.keep && !q.plan.place.city.keep(...uvOf(q.plan.place, d)), wet: d => wetAt(d, 3), roads, ...(q.plan ? byHand(q.plan) : {}) });
    // A highway that ends in town is cut back to the street it meets.
    for (const cut of plan.cutEnds) {
      const h = highways[cut.id]; if (!h || h.lay) continue;   // a place's own roads end where the place says
      const nearest = p => { let bi = 0, bd = -2; h.pts.forEach((q2, i) => { const k = dot(q2, p); if (k > bd) { bd = k; bi = i; } }); return bi; };
      if (cut.start) h.pts = [cut.start, ...h.pts.slice(nearest(cut.start) + 1)];
      if (cut.end) h.pts = [...h.pts.slice(0, nearest(cut.end)), cut.end];
    }
    const { F, ground, ...data } = plan;
    plans.push({ c: F.c, ...data });
    if (metres(q.dir, homeward) < 2500) for (const l of plan.roads) for (let i = 0; i < l.pts.length; i += 2) streets.push(F.dir(l.pts[i][0], l.pts[i][1]));
  }
  const t4 = now();
  // Farm tracks that end in a field run on to a road (a highway or a town street) that lies more or less ahead, and stop at the first one
  // they come to.
  const targets = [...highways.flatMap(h => h.pts).filter(p => metres(p, homeward) < 2500), ...streets];
  ROADS.forEach((l, i) => [[l[0], l[1]], [l[l.length - 1], l[l.length - 2]]].forEach(([[s0, w0], [s1, w1]]) => {
    if (ROADS.some((m, j) => j !== i && m.some(([s, w]) => Math.hypot(s - s0, w - w0) < 12))) return;
    // The nearest one it can reach over land (bridging a river is fine, the sea and the launch pad are not); a sharp turn counts as a longer way.
    const e = dirOf(s0, w0), back = dirOf(s1, w1), ahead = e.map((v, k) => v - back[k]), la = Math.hypot(...ahead);
    const near = targets.map(p => { const to = p.map((v, k) => v - e[k]), m = Math.hypot(...to), turn = m > 1e-9 ? dot(to, ahead) / m / la : 1; return [m * (1 + 1.6 * Math.max(0, 0.6 - turn)), p]; }).filter(q => q[0] < 1300 / R).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < near.length; i += 1 + (i >> 3)) {
      let pts = densify([e, near[i][1]], 8);
      if (pts.some(p => nearLaunch(p, 6) || onLane(p, 3, 4) || (hAt(p) < WATER + 0.2 && !wetAt(p, 2)))) continue;
      const stop = pts.findIndex((p, k) => k > 2 && k < pts.length - 1 && targets.some(q => metres(p, q) < 5.5)); if (stop > 0) pts = pts.slice(0, stop + 1);
      highways.push({ id: highways.length, w: 6, kind: 'dirt', pts }); break;
    }
  }));
  // Roads through rough land: banks, bridges and tunnels, but on the ground wherever another road meets them (roadline.js).
  const t5 = now(), kept = highways.filter(h => h.pts.length > 1), ground = meshHeightCache(), roadNet = new RoadNet(), lines = kept.map(h => roadNet.add(new RoadLine(h.pts, h.w / 2, ground))), pins = lines.map(() => []);
  lines.forEach(l => [0, l.pts.length - 1].forEach(i => { const seen = new Map(); roadNet.near(l.pts[i], (k, j) => { if (lines[k] !== l && metres(lines[k].pts[j], l.pts[i]) < 14) seen.set(k, lines[k].cum[j]); }); for (const [k, s] of seen) pins[k].push([s - 14, s + 14]); }));
  lines.forEach((l, i) => { if (kept[i].lay) return; const prof = profileOf(l, pins[i]); if (prof) kept[i].prof = prof; });
  const t6 = now();
  const ms = v => Math.round(v);
  return { flats, plans, highways: kept.map(({ id, w, kind, pts, prof, bridge }) => ({ id, w, kind, pts, ...(prof ? { prof } : {}), ...(bridge ? { bridge } : {}) })),
    parts: { list: ms(t1 - t0), level: ms(t2 - t1), network: ms(t3 - t2), first: net.ms1, towns: ms(t4 - t3), profiles: ms(t6 - t5), total: ms(now() - t0) } };
}
