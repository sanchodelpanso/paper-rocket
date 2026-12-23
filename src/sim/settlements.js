// Every town and village on the Earth, and the roads between them, worked out as plain data in one go:
//   1. listTowns(): where they are (by hand round the home field and along Mission 1, the famous cities, the highway
//      hubs, and a few hundred more spread over the land), moved to ground that can be built on, none overlapping;
//   2. the ground under each is levelled (setTownFlats in planet.js);
//   3. the highway network between them (highways.js), one per landmass;
//   4. each town's plan (townplan.js), joined to the highways and farm tracks that reach it.
// No three.js. It takes a second or more, so the game runs it in a worker while the models load (townWorker.js,
// settle.js); Node tools run it directly. Same input, same towns: each place draws from its own random source, so
// moving one hill does not reshuffle the rest of the world.
import { R, WATER, M1, ROADS, dirOf, dirOfGeo, geoOfDir, sOfDir, wOfDir, heightDir, biome, inlandDir, rockAround, setTownFlats } from './planet.js';
import { clearTileGrids } from './tiles.js';
import { planTown, fitTownFlat, townRadius, rngOf, frameAt } from './townplan.js';
import { buildNetwork, WORLD } from './highways.js';
import { HUBS_SA } from './hubs.js';
import { styleAt } from './townstyles.js';
import { LAUNCH, nearLaunch } from './launchSite.js';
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
const HOOPS = M1.hoops.map(h => ({ d: dirOfGeo(h.lat, h.lon), alt: h.alt }));
export function blockedAt(d, height, radius) {
  const s = sOfDir(d[0], d[1], d[2]), w = wOfDir(d[0], d[1], d[2]);
  if (s > -420 && s < 950 && Math.abs(w) < 30 + radius) return true;
  if (nearLaunch(d, radius)) return true;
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
  [38.0, 23.7, 1, 'med', false], [40.4, -3.7, 1, 'med', true], [30.0, 31.2, 2, 'dm', true], [31.6, -8.0, 1, 'dm', false], [25.2, 55.3, 2, 'dm', true], [-33.9, 18.4, 1, 'sa', true],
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
  // The big cities laid out by hand (southamerica.js) take the place of the planned ones near them.
  for (const c of CITIES_SA) {
    const dir = dirOfGeo(...c.at), rad = townRadius('city', c.size), old = out.filter(q => q.dir && metres(q.dir, dir) < (c.stadium ? 190 : 260) && (q.pattern === 'city' || c.stadium)).sort((a, b) => metres(a.dir, dir) - metres(b.dir, dir))[0];
    const q = { dir, pattern: 'city', size: c.size, seed: c.seed, style: c.style, metro: c.metro, yaw: c.yaw, slots: c.slots, plan: c, fits: true, rad };
    if (old) out[out.indexOf(old)] = q; else out.push(q);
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
  const flats = list.map(q => { const f = fitTownFlat(q.dir, q.pattern, q.size, d => !wetAt(d, 3) && !(q.plan?.hills && onHill(d)), q.plan ? (q.plan.level ? 0 : 0.018) : undefined); if (f && q.plan) f.firm = q.plan.firm || 3.4; return f; }).filter(Boolean);
  for (const f of flats) if (nearLaunch(f.c, f.r1 + 70)) f.keep = { c: LAUNCH.dir, r: LAUNCH.clear + 8 };
  setTownFlats(flats); clearTileGrids();
  return flats;
}

// A polyline of unit directions with a point at least every `gap` metres.
function densify(pts, gap) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(metres(a, b) / gap));
    for (let k = 1; k <= n; k++) {
      const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, l = Math.hypot(x, y, z);
      out.push([x / l, y / l, z / l]);
    }
  }
  return out;
}

// What the planner needs for a city laid out by hand: its street along the shore, and where nothing may be built.
const onHill = d => { const [la, lo] = geoOfDir(d[0], d[1], d[2]), h = hillAt(la, lo).h; return h > WATER + 2.5; };
export function byHand(c) {
  const at = (x, y) => hAt(dirOfGeo(...geoIn(c, x, y))), line = c.guide && shoreLine(c.guide, at), F = frameAt(dirOfGeo(...c.at)), local = ([x, y]) => F.local(dirOfGeo(...geoIn(c, x, y)));
  return { whole: true, avenue: line && c.avenue ? inland(line, c.avenue).filter((_, i, A) => i % 3 === 0 || i === A.length - 1).map(local) : null, square: c.square, monument: c.monument, areas: c.areas, voids: [...(c.voids || []), ...(c.stadium ? [STADIUM.ground(c)] : [])] };
}

// Everything. catalog: { model: { w, d, h } }. Returns { flats, highways: [{ id, w, kind, pts }], plans, parts (ms) };
// `plans` are planTown's, without their functions (towns.js puts the local frame back).
export function planSettlements({ catalog }) {
  const t0 = now(), list = listTowns(), t1 = now(), flats = levelTowns(list), t2 = now();
  const net = buildNetwork(list, WORLD), t3 = now();
  const highways = net.edges.map((e, id) => ({ id, w: 7, kind: 'road', pts: densify(e.pts.map(([la, lo]) => dirOfGeo(la, lo)), 8) }));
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
    const plan = planTown({ center: q.dir, seed: q.seed, pattern: q.pattern, size: q.size, style: q.style, metro: q.metro, yaw: q.yaw, slots: q.slots, catalog, blocked: d => blockedAt(d, 12, 3) || (q.plan?.hills && onHill(d)), wet: d => wetAt(d, 3), roads, ...(q.plan ? byHand(q.plan) : {}) });
    // A highway that ends in town is cut back to the street it meets.
    for (const cut of plan.cutEnds) {
      const h = highways[cut.id]; if (!h) continue;
      const nearest = p => { let bi = 0, bd = -2; h.pts.forEach((q2, i) => { const k = dot(q2, p); if (k > bd) { bd = k; bi = i; } }); return bi; };
      if (cut.start) h.pts = [cut.start, ...h.pts.slice(nearest(cut.start) + 1)];
      if (cut.end) h.pts = [...h.pts.slice(0, nearest(cut.end)), cut.end];
    }
    const { F, ground, ...data } = plan;
    plans.push({ c: F.c, ...data });
    if (metres(q.dir, homeward) < 2500) for (const l of plan.roads) for (let i = 0; i < l.pts.length; i += 2) streets.push(F.dir(l.pts[i][0], l.pts[i][1]));
  }
  const t4 = now();
  // Farm tracks that end in a field run on to the nearest road (a highway or a town street).
  const targets = [...highways.flatMap(h => h.pts).filter(p => metres(p, homeward) < 2500), ...streets];
  ROADS.forEach((l, i) => [l[0], l[l.length - 1]].forEach(([s0, w0]) => {
    if (ROADS.some((m, j) => j !== i && m.some(([s1, w1]) => Math.hypot(s1 - s0, w1 - w0) < 12))) return;
    // The nearest one it can reach over land (bridging a river is fine, the sea and the launch pad are not).
    const e = dirOf(s0, w0), near = targets.map(p => [dot(p, e), p]).filter(q => q[0] > Math.cos(900 / R)).sort((a, b) => b[0] - a[0]);
    for (let i = 0; i < near.length; i += 1 + (i >> 3)) {
      const pts = densify([e, near[i][1]], 8);
      if (pts.some(p => nearLaunch(p, 6) || (hAt(p) < WATER + 0.2 && !wetAt(p, 2)))) continue;
      highways.push({ id: highways.length, w: 6, kind: 'dirt', pts }); break;
    }
  }));
  const ms = v => Math.round(v);
  return { flats, plans, highways: highways.filter(h => h.pts.length > 1).map(({ id, w, kind, pts }) => ({ id, w, kind, pts })),
    parts: { list: ms(t1 - t0), level: ms(t2 - t1), network: ms(t3 - t2), towns: ms(t4 - t3), total: ms(now() - t0) } };
}
