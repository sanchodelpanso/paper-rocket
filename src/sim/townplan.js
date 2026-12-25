// Town planner: lays out one settlement as plain data.
//   1. streets: MapGenerator's tensor-field streamlines (sim/mapgen, LGPL), in three tiers: main roads through the
//      town (and on out into the country, joined to any farm road passing by), major streets, minor streets. The
//      field is a grid lined up with the coast, a second grid at an angle for another district, a radial field
//      round the centre in old towns, and a little noise. Streets join each other instead of ending in a field.
//   2. blocks: the closed faces of the street graph, pushed in from every street by its half width (the pavement
//      ring is drawn between the road edge and the lots), then split along their longest side into lots.
//   3. the square: the block nearest the centre is paved; landmark slots take the best lots facing it.
//   4. buildings: each lot faces its best street edge; the model that fits (from the zone's pool) stands on a
//      shared setback line; roads on the edge of town are lined with houses by walking along them.
//   5. dressing: fences with a gate gap, yard trees, lamps, the square's fountain, benches and stalls; an audit.
// Pure simulation (no three.js), seeded: the same place and seed give the same town in the game and in Node
// (tools/town.mjs draws plans as SVGs). Local frame: metres east (x) and north (y) of the centre; plan.F.dir(x, y)
// gives a unit direction, plan.F.vec(fx, fy) a world vector.
import { R, WATER, heightDir, geoOfDir, dirOfGeo } from './planet.js';
import { TOWN_STYLES, treesAt } from './townstyles.js';
import { meshHeightCache } from './tiles.js';
import { TensorField, Streamlines, buildGraph, trimToCrossings, findBlocks, clean, inset, inside, area } from './mapgen/mapgen.js';

const D2R = Math.PI / 180;
export const ROAD_W = { main: 8, major: 6.5, minor: 5, lane: 4.5 };
export const WALK = 1.4;                  // pavement between the road edge and the lots

export function rngOf(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- the local frame --------------------------------------------------------------------------------------------
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export function frameAt(c) {
  const [lat, lon] = geoOfDir(c[0], c[1], c[2]);
  const tangent = p => { const v = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], k = dot3(v, c); return unit([v[0] - k * c[0], v[1] - k * c[1], v[2] - k * c[2]]); };
  const N = tangent(dirOfGeo(Math.min(89.9, lat + 0.02), lon));
  let E = tangent(dirOfGeo(lat, lon + 0.02 / Math.max(0.05, Math.cos(lat * D2R))));
  const k = dot3(E, N); E = unit([E[0] - k * N[0], E[1] - k * N[1], E[2] - k * N[2]]);
  return {
    c, E, N, lat, lon,
    dir: (x, y) => unit([c[0] + (E[0] * x + N[0] * y) / R, c[1] + (E[1] * x + N[1] * y) / R, c[2] + (E[2] * x + N[2] * y) / R]),
    vec: (fx, fy) => [E[0] * fx + N[0] * fy, E[1] * fx + N[1] * fy, E[2] * fx + N[2] * fy],
    local: d => { const k2 = dot3(d, c) || 1; return [dot3(d, E) / k2 * R, dot3(d, N) / k2 * R]; },
  };
}

// How far a town reaches (its planner radius), from its pattern and size.
export function townRadius(pattern, size) {
  const city = pattern === 'city' || pattern === 'grid', s = Math.max(0.6, Math.min(2, size || 1));
  return city ? 75 + 45 * s : 45 + 30 * s;
}
// The town's ground (planet.js setTownFlats): a plane fitted by least squares to the land under the town, its slope
// held to `maxGrade`, eased in fully out to r0 and blended back to the natural ground by r1. Call it before any town
// ground is registered (it reads the natural heights). ok(dir) can rule points out (rivers).
export function fitTownFlat(center, pattern, size, ok, maxGrade = 0.035) {
  const F = frameAt(center), rad = townRadius(pattern, size), r0 = rad * 1.15, r1 = r0 + Math.max(60, rad * 0.55);
  let n = 0, se = 0, sn = 0, sh = 0, see = 0, snn = 0, sen = 0, seh = 0, snh = 0;
  for (let x = -r0; x <= r0; x += 20) for (let y = -r0; y <= r0; y += 20) {
    if (x * x + y * y > r0 * r0) continue;
    const d = F.dir(x, y), h = heightDir(d[0], d[1], d[2]);
    if (h < WATER + 0.6 || (ok && !ok(d))) continue;
    n++; se += x; sn += y; sh += h; see += x * x; snn += y * y; sen += x * y; seh += x * h; snh += y * h;
  }
  if (n < 6) return null;
  // Centred normal equations for h = h0 + gx * e + gy * n.
  const me = se / n, mn = sn / n, mh = sh / n;
  const a = see / n - me * me, b = sen / n - me * mn, c = snn / n - mn * mn, u = seh / n - me * mh, v = snh / n - mn * mh;
  const det = a * c - b * b;
  let gx = Math.abs(det) > 1e-6 ? (u * c - v * b) / det : 0, gy = Math.abs(det) > 1e-6 ? (v * a - u * b) / det : 0;
  const g = Math.hypot(gx, gy); if (g > maxGrade) { gx *= maxGrade / g; gy *= maxGrade / g; }
  const h0 = mh - gx * me - gy * mn;
  return { c: F.c, E: F.E, N: F.N, r0, r1, h0, gx, gy };
}

// ---- oriented boxes (u along the street, v away from it), a spatial hash, polylines ---------------------------------
const box = (x, y, ux, uy, hw, hd, tag) => ({ x, y, ux, uy, vx: -uy, vy: ux, hw, hd, tag });
function boxesMeet(a, b) {
  for (const [ax, ay] of [[a.ux, a.uy], [a.vx, a.vy], [b.ux, b.uy], [b.vx, b.vy]]) {
    const ra = a.hw * Math.abs(a.ux * ax + a.uy * ay) + a.hd * Math.abs(a.vx * ax + a.vy * ay);
    const rb = b.hw * Math.abs(b.ux * ax + b.uy * ay) + b.hd * Math.abs(b.vx * ax + b.vy * ay);
    if (Math.abs((b.x - a.x) * ax + (b.y - a.y) * ay) > ra + rb) return false;
  }
  return true;
}
const inBox = (o, x, y, pad = 0) => { const dx = x - o.x, dy = y - o.y; return Math.abs(dx * o.ux + dy * o.uy) < o.hw + pad && Math.abs(dx * o.vx + dy * o.vy) < o.hd + pad; };
export const corners = o => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [o.x + o.ux * o.hw * a + o.vx * o.hd * b, o.y + o.uy * o.hw * a + o.vy * o.hd * b]);
const extent = o => { const ex = o.hw * Math.abs(o.ux) + o.hd * Math.abs(o.vx), ey = o.hw * Math.abs(o.uy) + o.hd * Math.abs(o.vy); return [o.x - ex, o.y - ey, o.x + ex, o.y + ey]; };
class Hash {
  constructor(cell = 12) { this.c = cell; this.m = new Map(); }
  each(x0, y0, x1, y1, f) { const c = this.c; for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(y0 / c); j <= Math.floor(y1 / c); j++) f((i + 32768) * 65536 + j + 32768); }
  add(item, x0, y0, x1, y1) { this.each(x0, y0, x1, y1, k => { const l = this.m.get(k); if (l) l.push(item); else this.m.set(k, [item]); }); }
  // Items in the cells over a box, each once (a stamp on the item instead of a Set: this is the planner's hottest loop).
  near(x0, y0, x1, y1) {
    const out = [], st = this.stamp = (this.stamp || 0) + 1, c = this.c;
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(y0 / c); j <= Math.floor(y1 / c); j++) {
      const l = this.m.get((i + 32768) * 65536 + j + 32768); if (l) for (const it of l) if (it._hs !== st) { it._hs = st; out.push(it); }
    }
    return out;
  }
}
function resample(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
  }
  return out;
}
function measure(pts) { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return L; }
function along(road, t) {
  const { pts, L } = road; let i = 1;
  while (i < pts.length - 1 && L[i] < t) i++;
  const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = (L[i] - L[i - 1]) || 1, k = Math.min(1, Math.max(0, (t - L[i - 1]) / l));
  return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, tx: (bx - ax) / l, ty: (by - ay) / l };
}
// A block outline without its shortest edge: its neighbours are drawn out until they meet, so the other edges stay on their streets. (A tiny edge at a corner makes
// `inset` fold, and a whole block would be lost.)
function shorter({ pts, cls }) {
  const n = pts.length, P = k => pts[(k + n) % n]; let i = 0, best = Infinity;
  for (let k = 0; k < n; k++) { const l = Math.hypot(P(k + 1).x - P(k).x, P(k + 1).y - P(k).y); if (l < best) { best = l; i = k; } }
  const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), ux = b.x - a.x, uy = b.y - a.y, vx = c.x - d.x, vy = c.y - d.y, den = ux * vy - uy * vx, mid = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
  let m = mid; if (Math.abs(den) > 1e-6) { const t = ((d.x - a.x) * vy - (d.y - a.y) * vx) / den, q = { x: a.x + ux * t, y: a.y + uy * t }; if (Math.hypot(q.x - mid.x, q.y - mid.y) < 4 + 1.5 * best) m = q; }
  const out = pts.map((p, k) => (k === i ? m : p)), j = (i + 1) % n; return { pts: out.filter((_, k) => k !== j), cls: cls.filter((_, k) => k !== i) };
}
const centroid = P => { let x = 0, y = 0; for (const p of P) { x += p.x; y += p.y; } return { x: x / P.length, y: y / P.length }; };

// ---- the planner -----------------------------------------------------------------------------------------------
// opts: center (unit direction), seed, pattern ('city' | 'village'; the old 'grid' / 'street' are read the same),
// size (village 0.6–2, city 1–2), style (key of TOWN_STYLES), metro, yaw (street direction, radians from east;
// else the coast or chance), catalog ({ kind: { w, d, h } }), slots (override the style's), blocked(dir), wet(dir),
// roads (polylines of unit directions that pass by: farm roads the town joins).
// For cities laid out by hand (southamerica.js), all in metres in the town's frame: avenue (points of a street along the shore, the sea on its right: no streets
// beyond it), voids ([x, y, w, d, turn]: no streets, no houses), areas ({ x, y, r | w, d, zone }), square ([x, y]), monument ([model, size]) on the square; a slot may say `near`.
// streets ([{ pts: [[x, y]…], cls: 'main' | 'major' | 'minor', open }]): every street of the town, drawn by hand; none is grown then. open: its ends may stay loose. zoneOf(x, y, class): the zone at a spot, or null.
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function planTown(opts) {
  const S = TOWN_STYLES[opts.style] || TOWN_STYLES.sa, cat = opts.catalog || {};
  const rng = rngOf(opts.seed ?? 1), F = frameAt(opts.center);
  const pick = a => a[Math.floor(rng() * a.length)], span = ([a, b]) => a + (b - a) * rng();
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const has = k => !!cat[k];
  // A pool lists models, or whole families by prefix ('home_*' = every home_ variant loaded).
  const poolCache = new Map();
  const poolOf = pool => poolCache.get(pool) || poolCache.set(pool, [...new Set(pool.flatMap(k => k.endsWith('*')
    ? Object.keys(cat).filter(n => n.startsWith(k.slice(0, -1))) : [k]).filter(has))]).get(pool);
  // Neighbours differ: the last few models placed along a street go to the back of the queue.
  const recent = [];
  // At most four tries per spot: with families of a dozen variants, trying them all was most of the planning time.
  const order = pool => shuffle([...poolOf(pool)]).sort((a, b) => recent.includes(a) - recent.includes(b)).slice(0, 4);
  const used = kind => { recent.push(kind); if (recent.length > 3) recent.shift(); };
  const city = opts.pattern === 'city' || opts.pattern === 'grid';
  const size = Math.max(0.6, Math.min(2, opts.size || 1));
  const radius = townRadius(opts.pattern, size);

  // The ground: heights on an 8 m lattice (cached), read between its points by bilinear interpolation, and whether
  // a point may be built on (rivers, the flight path) from the nearest lattice point. Height lookups are most of the
  // planning time; this needs a quarter of the lookups a 4 m lattice did, and reads slopes more smoothly.
  // Heights are read from the drawn ground (flat triangles on the tile grid), which can differ from the smooth
  // heights by a metre on banks and slopes: what is checked here is what the houses will stand on.
  const lattice = new Map(), G = 8, ground = opts.ground || meshHeightCache();
  const node = (i, j) => {
    const key = i * 4099 + j;
    let v = lattice.get(key);
    if (!v) {
      const d = F.dir(i * G, j * G), h = ground(d[0], d[1], d[2]);
      v = { h, bad: !!((opts.wet && opts.wet(d)) || (opts.blocked && opts.blocked(d))) };
      lattice.set(key, v);
    }
    return v;
  };
  const site = (x, y) => {
    const fx = x / G, fy = y / G, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, w = fy - j;
    const a = node(i, j), b = node(i + 1, j), c = node(i, j + 1), e = node(i + 1, j + 1);
    const h = (a.h * (1 - u) + b.h * u) * (1 - w) + (c.h * (1 - u) + e.h * u) * w;
    const near = u < 0.5 ? (w < 0.5 ? a : c) : (w < 0.5 ? b : e);
    return { h, ok: h > WATER + 0.6 && h < 60 && !near.bad && !(shut && shut(x, y)) };
  };
  const front = opts.avenue || null, holes = opts.voids || [];
  const shut = !front && !holes.length ? null : (x, y) => {
    for (const [a, b, w, d, t = 0] of holes) { const c = Math.cos(t), s = Math.sin(t), u = (x - a) * c + (y - b) * s, v = (y - b) * c - (x - a) * s; if (Math.abs(u) < w / 2 && Math.abs(v) < d / 2) return true; }
    if (!front) return false;
    let best = 1e9, side = 0;   // how far on the sea's side of the avenue
    for (let i = 1; i < front.length; i++) {
      const [ax, ay] = front[i - 1], [bx, by] = front[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), q = Math.hypot(x - ax - dx * t, y - ay - dy * t);
      if (q < best) { best = q; side = ((x - ax) * dy - (y - ay) * dx) / Math.sqrt(l2); }
    }
    return side > 5 && best < 90;
  };
  // Which way is the sea?
  let wx = 0, wy = 0;
  for (let k = 0; k < 16; k++) for (const rad of [radius * 0.7, radius * 1.3]) {
    const a = k / 16 * Math.PI * 2, x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    if (site(x, y).h < WATER + 0.3) { wx += x; wy += y; }
  }
  const coastal = Math.hypot(wx, wy) > 1;
  // Roads that pass by or come in (highways, farm roads): { pts: [dirs], w, id } or a bare list of dirs. An end that
  // stops inside the town (a highway that ends here) is cut back to the town's last cross street, like the streets.
  const passing = [];
  for (const [k, line0] of (opts.roads || []).entries()) {
    const line = Array.isArray(line0) ? { pts: line0 } : line0;
    const all = line.pts.map(d => { const [x, y] = F.local(d); return { x, y }; });
    const near = all.map(p => Math.hypot(p.x, p.y) < radius * 2.2);
    const i0 = near.indexOf(true), i1 = near.lastIndexOf(true);
    if (i0 < 0 || i1 - i0 < 1) continue;
    const pts = all.slice(i0, i1 + 1), endsIn = q => Math.hypot(q.x, q.y) < radius;
    const farm = !line.w;     // farm tracks are drawn whole by world3d.js: never cut (decor.js joins their loose ends)
    passing.push({ pts, w: line.w || 6, id: line.id ?? k, farm,
      startsIn: !farm && i0 === 0 && endsIn(all[0]), endsIn: !farm && i1 === all.length - 1 && endsIn(all[all.length - 1]) });
  }
  // The streets line up with the road through town when there is one, else with the shore.
  let yaw = opts.yaw;
  if (yaw === undefined && passing.length) {
    let best = Infinity;
    for (const p of passing) for (let i = 0; i < p.pts.length - 1; i++) {
      const a = p.pts[i], b = p.pts[i + 1], m = Math.hypot((a.x + b.x) / 2, (a.y + b.y) / 2) - (p.farm ? 0 : radius);
      if (m < best && Math.hypot(b.x - a.x, b.y - a.y) > 0.5) { best = m; yaw = Math.atan2(b.y - a.y, b.x - a.x); }
    }
  }
  if (yaw === undefined) yaw = coastal ? Math.atan2(wy, wx) + Math.PI / 2 : rng() * Math.PI;   // main streets run along the shore

  const t0 = now();
  // ---- 1. streets ------------------------------------------------------------------------------------------------
  let lim2 = radius * radius;
  const field = new TensorField(rng, (x, y) => x * x + y * y < lim2 && site(x, y).ok);
  field.addGrid(0, 0, radius * 3, 0, yaw);
  { const a = rng() * Math.PI * 2, r0 = radius * (0.7 + rng() * 0.4);
    field.addGrid(Math.cos(a) * r0, Math.sin(a) * r0, radius * 1.1, 1.5, yaw + (rng() < 0.5 ? -1 : 1) * (0.25 + rng() * 0.35)); }
  if (['eu', 'med', 'dm'].includes(opts.style) || (city && rng() < 0.3)) field.addRadial(rng() * 10 - 5, rng() * 10 - 5, radius * 0.55, 2.5);
  field.globalNoise(radius * 0.9, city ? 6 : 14);

  const origin = { x: -radius * 2, y: -radius * 2 }, dom = radius * 4;
  const tier = (p, existing) => { const s = new Streamlines(field, origin, dom, { dstep: 3, dcirclejoin: 6, joinangle: 0.35, seedTries: 160, seedRadius: radius, simplifyTolerance: 0.6, collideEarly: 0, pathIterations: Math.ceil(radius * 5 / 3), ...p }, rng); for (const e of existing) s.addExisting(e); return s; };
  const hand = opts.streets && opts.streets.map(q => ({ pts: q.pts.map(([x, y]) => ({ x, y })), cls: q.cls || 'major', open: !!q.open })), grown = [], shoreStreet = front && front.map(([x, y]) => ({ x, y }));   // streets drawn by hand: none is grown
  if (!hand) {
  // Roads that pass by (farm roads near home) become main roads; the town's own main roads start at the centre and
  // run on out of town.
  lim2 = (radius * 1.5) ** 2;
  const main = tier({ dsep: radius * 1.1, dtest: radius * 0.35, dlookahead: radius * 0.6 }, []);
  for (const p of passing) main.major.addPolyline(p.pts);
  if (shoreStreet) main.major.addPolyline(shoreStreet);
  // The main roads start at the centre, or, where the centre is unbuildable or the road from it soon runs into the
  // sea, at the buildable points nearest to it, until there is enough main road.
  const starts = [];
  for (let r = 0; r < radius * 1.2; r += 6) for (let k = 0, n = r ? 12 : 1; k < n; k++) {
    const a = k / n * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r; if (site(x, y).ok) starts.push({ x, y });
  }
  const mainLen = () => main.all.reduce((a, l) => a + l.length * 3, 0);
  for (const p of starts.slice(0, 40)) {
    main.seedAt([p], true);
    if (city || size > 1.2 || mainLen() < radius) main.seedAt([{ x: p.x + 0.5, y: p.y + 0.5 }], false);
    if (mainLen() > radius * (city ? 3 : 1.6)) break;
  }
  main.joinDangling();
  lim2 = radius * radius;
  // Spacing: a minor street seeds only where it is dsep from every street of its own direction, so the major spacing
  // must be well over twice the minor one (the original uses about five times) or the minor tier finds no room.
  const major = tier({ dsep: city ? 72 : 38, dtest: city ? 22 : 14, dlookahead: 50 }, [main]);
  for (const p of passing) major.major.addPolyline(p.pts);
  if (shoreStreet) major.major.addPolyline(shoreStreet);
  major.createAll();
  const minor = city ? tier({ dsep: 30, dtest: 12, dlookahead: 32 }, [main, major]) : null;
  if (minor) { if (shoreStreet) minor.major.addPolyline(shoreStreet); for (const p of passing) minor.major.addPolyline(p.pts); minor.createAll(); }
  grown.push(...main.simple.map(pts => ({ pts, cls: 'main' })), ...major.simple.map(pts => ({ pts, cls: 'major' })), ...(minor ? minor.simple.map(pts => ({ pts, cls: 'minor' })) : []));
  if (opts.debug) opts.debug.pre = { main: main.simple.length, major: major.simple.length, minor: minor ? minor.simple.length : 0 };
  }

  const fixed = !!hand && (opts.exact || opts.houses === false);   // the streets stay just as they were drawn, loose ends and all
  const roadsIn = [
    ...passing.map(p => ({ pts: p.pts, cls: 'main', passing: p })), ...(shoreStreet ? [{ pts: shoreStreet, cls: 'main' }] : []),
    ...(hand || grown),
  ].filter(r => r.pts.length > 1);
  // No dead ends: every street is cut back to its outermost crossings (dropping those that cross fewer than two),
  // three times, since cutting one can leave another hanging. Roads passing by keep their ends outside town; an end
  // that stops in town is cut back too, if any street crosses it. A town that nothing passes through keeps its longest main road (as its high
  // street), ending at the edge of town.
  const polyLen = pts => pts.reduce((a, p, i) => i ? a + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0, 0);
  let roadsCut = [...roadsIn];
  for (let pass = fixed ? 4 : 0; pass < 4; pass++) {
    const g0 = buildGraph(roadsCut);
    roadsCut = roadsCut.map((r, i) => {
      if (r.passing && (pass < 3 || (!r.passing.startsIn && !r.passing.endsIn))) return r;     // highway ends last: the streets they meet have settled
      if (r.open || (!r.passing && pass === 3)) return r;
      const pts = trimToCrossings(r.pts, g0.along[i], !!r.passing && !r.passing.startsIn, !!r.passing && !r.passing.endsIn);
      const left = r.passing && pts && [r.passing.startsIn && pts[0], r.passing.endsIn && pts[pts.length - 1]].some(q => q && Math.hypot(q.x, q.y) > radius);   // cut off outside the town, where it only meets another highway
      return pts && pts.length > 1 && !left ? { ...r, pts } : r.passing ? r : null;             // no street to end at: a highway runs on to the middle
    }).filter(Boolean);
  }
  const passed = passing.some(p => p.pts.some(q => Math.hypot(q.x, q.y) < radius * 0.6));
  if (!fixed && !passed && !roadsCut.some(r => r.cls === 'main' && !r.passing)) {
    const mains = roadsIn.filter(r => r.cls === 'main').sort((a, b) => polyLen(b.pts) - polyLen(a.pts));
    if (mains[0]) {
      const pts = mains[0].pts.filter(p => Math.hypot(p.x, p.y) < radius * 1.05);
      if (pts.length > 1) roadsCut.push({ ...mains[0], pts });
    }
  }
  // The town is its biggest joined-up piece of streets; pieces cut off from it (across a river, say) go. When the roads
  // that pass by miss it, the nearest of them gets a link road.
  const pieces = () => {
    const g = buildGraph(roadsCut), byKey = new Map(), comp = new Map(), key = p => Math.round(p.x * 100) + ',' + Math.round(p.y * 100);
    for (const n of g.nodes) byKey.set(key(n.value), n);
    let c = 0;
    for (const n of g.nodes) if (!comp.has(n)) { const st = [n]; comp.set(n, c); while (st.length) for (const m of st.pop().nb.keys()) if (!comp.has(m)) { comp.set(m, c); st.push(m); } c++; }
    return r => comp.get(byKey.get(key(r.pts[0])));
  };
  {
    let of = pieces(); const len = new Map();
    for (const r of roadsCut) if (!r.passing) len.set(of(r), (len.get(of(r)) || 0) + polyLen(r.pts));
    if (len.size && !fixed) {
      const best = [...len].sort((x, y) => y[1] - x[1])[0][0], by = roadsCut.filter(r => r.passing);
      if (by.length && !by.some(r => of(r) === best)) {
        // The closest pair of points (one on a street, one on a passing road) with buildable ground between them.
        let link = null;
        const spots = r => { const o = []; for (let i = 0; i < r.pts.length - 1; i++) { const p = r.pts[i], q = r.pts[i + 1], n = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / 6)); for (let k = 0; k < n; k++) o.push({ r, i, x: p.x + (q.x - p.x) * k / n, y: p.y + (q.y - p.y) * k / n }); } o.push({ r, i: r.pts.length - 1, x: r.pts[r.pts.length - 1].x, y: r.pts[r.pts.length - 1].y }); return o; };
        const A = roadsCut.filter(r => !r.passing && of(r) === best).flatMap(spots), B = by.flatMap(spots), pairs = [];
        for (const p of A) for (const q of B) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < radius * 2) pairs.push([d, p, q]); }
        pairs.sort((x, y) => x[0] - y[0]);
        for (const [d, p, q] of pairs.slice(0, 400)) {
          let ok = true; for (let t = 4; t < d && ok; t += 4) ok = site(p.x + (q.x - p.x) * t / d, p.y + (q.y - p.y) * t / d).ok;
          if (ok) { link = [p, q]; break; }
        }
        if (link) {
          for (const p of link) { const v = p.r.pts[p.i]; if (Math.hypot(v.x - p.x, v.y - p.y) > 0.01) { p.r.pts = [...p.r.pts]; p.r.pts.splice(p.i + 1, 0, { x: p.x, y: p.y }); } }
          roadsCut.push({ cls: 'major', pts: link.map(p => ({ x: p.x, y: p.y })) });
          of = pieces();
        }
      }
      const total = new Map();
      for (const r of roadsCut) if (!r.passing) total.set(of(r), (total.get(of(r)) || 0) + polyLen(r.pts));
      const keep = [...total].sort((x, y) => y[1] - x[1])[0][0];
      roadsCut = roadsCut.filter(r => r.passing || of(r) === keep);
      // The pieces that went may have been what a street ended at: cut those back as well.
      for (let q = 0; opts.whole && q < 2; q++) { const g = buildGraph(roadsCut); roadsCut = roadsCut.map((r, i) => { if (r.passing || r.open) return r; const pts = trimToCrossings(r.pts, g.along[i], false, false); return pts && pts.length > 1 ? { ...r, pts } : null; }).filter(Boolean); }
    }
  }
  roadsIn.length = 0; roadsIn.push(...roadsCut);
  // A road end that is still loose (a high street with no cross streets, a highway that ends in a hamlet) gets a small
  // turning loop round a tree; where there is no room for it the road is taken back a little.
  const greens = [];
  {
    const count = new Map(), key = p => Math.round(p.x * 100) + ',' + Math.round(p.y * 100), g = buildGraph(roadsIn), LOOP = 8.5;
    for (const n of g.nodes) count.set(key(n.value), n.nb.size);
    const room = (e, tx, ty) => { for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; if (!site(e.x + tx * LOOP + Math.cos(a) * (LOOP + 4), e.y + ty * LOOP + Math.sin(a) * (LOOP + 4)).ok) return false; } return true; };
    for (const r of fixed ? [] : [...roadsIn]) for (const last of [false, true]) {
      if (r.open || (r.passing && !(last ? r.passing.endsIn : r.passing.startsIn))) continue;
      const E = last ? r.pts[r.pts.length - 1] : r.pts[0]; if (count.get(key(E)) !== 1) continue;
      let pts = last ? [...r.pts] : [...r.pts].reverse();
      for (let k = 0; k < 14 && pts.length > 1; k++) {
        const e = pts[pts.length - 1], b = pts[pts.length - 2], l = Math.hypot(e.x - b.x, e.y - b.y);
        if (l < 0.5) { pts.pop(); continue; }
        const tx = (e.x - b.x) / l, ty = (e.y - b.y) / l;
        if (room(e, tx, ty)) {
          const c = { x: e.x + tx * LOOP, y: e.y + ty * LOOP }, a0 = Math.atan2(-ty, -tx);
          roadsIn.push({ cls: 'minor', pts: Array.from({ length: 17 }, (_, i) => (i % 16 ? { x: c.x + Math.cos(a0 + i / 16 * 2 * Math.PI) * LOOP, y: c.y + Math.sin(a0 + i / 16 * 2 * Math.PI) * LOOP } : { x: e.x, y: e.y })) });
          greens.push(c); r.pts = last ? pts : pts.reverse(); break;
        }
        if (l > 7) pts[pts.length - 1] = { x: e.x - tx * 6, y: e.y - ty * 6 }; else pts.pop();
      }
    }
  }
  const graph = buildGraph(roadsIn);
  if (opts.debug) opts.debug.graph = graph, opts.debug.roadsIn = roadsIn;

  const roads = [], roadPts = new Hash(12);
  for (const r of roadsIn) {
    if (r.passing) continue;                         // drawn already (world3d.js)
    const pts = r.pts.map(p => [p.x, p.y]), fine = resample(pts, 3), w = ROAD_W[r.cls];
    const road = { pts: fine, L: measure(fine), w, cls: r.cls, id: roads.length };
    road.len = road.L[road.L.length - 1];
    if (road.len < 6) continue;
    roads.push(road);
    for (const p of resample(fine, 1.5)) roadPts.add([p[0], p[1], w / 2 + 0.3], p[0], p[1], p[0], p[1]);
  }
  // The stretch of a highway inside the town is one of its streets: houses and lamps stand along it (drawn elsewhere).
  const through = [];
  for (const r of roadsIn) {
    if (!r.passing || r.passing.farm) continue;
    const fine = resample(r.pts.map(p => [p.x, p.y]), 3), here = p => Math.hypot(p[0], p[1]) < radius * 1.05;
    for (let i = 0; i < fine.length; i++) {
      if (!here(fine[i])) continue;
      let j = i; while (j + 1 < fine.length && here(fine[j + 1])) j++;
      const pts = fine.slice(i, j + 1), L = measure(pts); i = j;
      if (L[L.length - 1] > 12) through.push({ pts, L, len: L[L.length - 1], w: r.passing.w, cls: 'main', id: 1000 + through.length });
    }
  }
  for (const r of roadsIn.filter(r => r.passing)) for (const p of resample(r.pts.map(p => [p.x, p.y]), 1.5)) roadPts.add([p[0], p[1], r.passing.w / 2 + 0.3], p[0], p[1], p[0], p[1]);
  // Where the roads that end in town were cut (decor.js trims the highways to match): world directions.
  const cutEnds = roadsIn.filter(r => r.passing && (r.passing.startsIn || r.passing.endsIn)).map(r => ({
    id: r.passing.id, start: r.passing.startsIn ? F.dir(r.pts[0].x, r.pts[0].y) : null,
    end: r.passing.endsIn ? F.dir(r.pts[r.pts.length - 1].x, r.pts[r.pts.length - 1].y) : null,
  }));

  const t1 = now();
  // ---- 2. blocks, pavements and lots -------------------------------------------------------------------------------
  const blocks = [], lost = { faces: 0, clean: 0, size: 0, far: 0, inset: 0, ground: 0 };
  for (const b of findBlocks(graph)) {
    lost.faces++;
    const c = clean(b.pts, b.cls); if (!c || c.pts.length < 3) { lost.clean++; continue; }
    const A = area(c.pts), m = centroid(c.pts);
    if (A < 120 || A > 9000) { lost.size++; continue; }
    if (Math.hypot(m.x, m.y) > radius * 1.05) { lost.far++; continue; }
    let half, kerb, lots;
    for (let q = c; ;) {
      half = q.cls.map(k => (ROAD_W[k] || ROAD_W.minor) / 2); kerb = inset(q.pts, half); lots = kerb && inset(q.pts, half.map(h => h + WALK));
      if ((kerb && lots) || !opts.whole || q.pts.length < 5) { c.pts = q.pts; c.cls = q.cls; break; }
      q = shorter(q);
    }
    if (!kerb || !lots || area(lots) < 60) { lost.inset++; continue; }
    const ground = [...lots, m].filter(p => site(p.x, p.y).ok).length / (lots.length + 1);
    if (ground < 0.75) { lost.ground++; continue; }
    blocks.push({ pts: c.pts, cls: c.cls, kerb, lots, c: m, A });
  }
  // Occupied ground (blocks), on a 2 m raster, so the roadside walker leaves them alone.
  const taken = new Set(), cellKey = (x, y) => Math.round(x / 2) * 4099 + Math.round(y / 2);
  for (const b of blocks) {
    const xs = b.kerb.map(p => p.x), ys = b.kerb.map(p => p.y);
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 2) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 2) if (inside({ x, y }, b.kerb)) taken.add(cellKey(x, y));
  }

  const pads = [], sidewalks = [], slots = [], buildings = [], props = [], solids = new Hash(12);
  const stats = { tries: 0, refused: 0, repeats: 0 };
  const trees = treesAt(F.lat, opts.style).filter(has); if (!trees.length) trees.push('tree_oak');
  const addSolid = o => { const [x0, y0, x1, y1] = extent(o); solids.add(o, x0, y0, x1, y1); };
  const free = o => {
    const [x0, y0, x1, y1] = extent(o);
    for (const s of solids.near(x0, y0, x1, y1)) if (boxesMeet(o, s)) return false;
    for (const p of roadPts.near(x0 - 6, y0 - 6, x1 + 6, y1 + 6)) if (inBox(o, p[0], p[1], p[2])) return false;
    for (const [x, y] of [...corners(o), [o.x, o.y]]) if (taken.has(cellKey(x, y))) return false;
    return true;
  };
  const groundOk = o => {
    let lo = 1e9, hi = -1e9;
    for (const [x, y] of [[o.x, o.y], ...corners(o)]) { const s = site(x, y); if (!s.ok) return false; lo = Math.min(lo, s.h); hi = Math.max(hi, s.h); }
    return hi - lo < (opts.whole ? 0.8 : 0.45) + 0.025 * Math.max(o.hw, o.hd) * 2;     // town ground is levelled (fitTownFlat): little fall left
  };
  const inArea = (A, x, y) => (A.r ? Math.hypot(x - A.x, y - A.y) < A.r : Math.abs(x - A.x) < A.w / 2 && Math.abs(y - A.y) < A.d / 2);
  const zoneAt = (x, y, cls) => {
    const own = opts.zoneOf && opts.zoneOf(x, y, cls); if (own) return own;
    for (const A of opts.areas || []) if (inArea(A, x, y)) return A.zone;
    const r = Math.hypot(x, y) / radius;
    if (city && opts.metro && r < 0.38) return 'core';
    if (r < 0.28 || (cls === 'main' && r < (city ? 0.7 : 0.45))) return 'high';
    return r < (city ? 0.9 : 0.75) ? 'res' : 'edge';
  };
  const rank = { main: 3, major: 2, minor: 1 };

  // The square: the block nearest the centre (not too small, not too big); paved, with its pavement.
  let plaza = null;
  { const [sx, sy] = opts.square || [0, 0], off = b => Math.hypot(b.c.x - sx, b.c.y - sy), cands = blocks.filter(b => b.A > 350 && b.A < 4200).sort((a, b) => off(a) - off(b));
    if (cands[0] && off(cands[0]) < radius * 0.45) plaza = cands[0]; }

  let lastTint = null;
  const dress = (P, f, zone) => {
    const Zn = S.zones[zone] || S.zones.res, { ux, uy, vx, vy, w, d, s } = P;
    if (rng() < Zn.fence && has('fence')) {
      const fo = 0.25;
      for (const [a0, a1] of [[0.4, s - 1.3], [s + 1.3, f.l - 0.4]]) {
        const l = a1 - a0; if (l < 1.2) continue;
        const n = Math.ceil(l / 5.1), pl = l / n;
        for (let k = 0; k < n; k++) { const a = a0 + pl * (k + 0.5); props.push({ kind: 'fence', x: f.a.x + ux * a + vx * fo, y: f.a.y + uy * a + vy * fo, fx: -vx, fy: -vy, sc: [pl / 5.1, 1, 1] }); }
      }
    }
    if (rng() < Zn.tree) {
      const o = P.setback + d + 3 + rng() * 2, a = s + (rng() - 0.5) * w * 0.6, x = f.a.x + ux * a + vx * o, y = f.a.y + uy * a + vy * o;
      if (site(x, y).ok) props.push({ kind: pick(trees), x, y, fx: 0, fy: 1, sc: 0.75 + rng() * 0.35 });
    }
  };

  // Landmark slots: a stretch of block edge facing the square (or the centre), wide and deep enough for the model
  // (shrunk to 70% at most), chosen before the houses so they fill in round it.
  const slotSpecs = opts.slots || (city ? S.slots : S.villageSlots) || [];
  for (const spec of slotSpecs) {
    const kind = spec.kind && has(spec.kind) ? spec.kind : null, sc = spec.scale ?? 1;
    const w = (kind ? cat[kind].w : spec.w ?? 16) * sc, d = (kind ? cat[kind].d : spec.d ?? 12) * sc;
    const target = spec.near ? { x: spec.near[0], y: spec.near[1] } : plaza ? plaza.c : { x: 0, y: 0 }, look = plaza ? plaza.c : target;
    let best = null;
    for (const b of blocks) {
      if (b === plaza) continue;
      const poly = b.lots;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], c = poly[(i + 1) % poly.length], l = Math.hypot(c.x - a.x, c.y - a.y);
        if (l < w * 0.7 + 1) continue;
        const ux = (c.x - a.x) / l, uy = (c.y - a.y) / l, vx = -uy, vy = ux, mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2;
        const toT = Math.hypot(target.x - mx, target.y - my), toL = Math.hypot(look.x - mx, look.y - my), facing = -((look.x - mx) * vx + (look.y - my) * vy) / (toL || 1);
        for (const k of [1, 0.85, 0.7]) {
          const ww = w * k, dd = d * k; if (ww > l - 1) continue;
          const x = mx + vx * (1 + dd / 2), y = my + vy * (1 + dd / 2), o = box(x, y, ux, uy, ww / 2, dd / 2);
          if (!corners(o).every(([px, py]) => inside({ x: px, y: py }, poly)) || !groundOk(o)) continue;
          if (solids.near(...extent(o)).some(s => boxesMeet(o, s))) continue;
          const score = facing * (spec.near ? 14 : 40) - toT + k * 30 + (rank[b.cls[i]] || 1) * 3;
          if (!best || score > best.score) best = { score, x, y, ux, uy, vx, vy, k, ww, dd };
          break;
        }
      }
    }
    // No block for it (a village along one road): beside the road, as near the centre as it fits.
    if (!best) for (const road of [...roads, ...through]) for (let t = 4; t < road.len - 4; t += 3) for (const side of [1, -1]) {
      const c = along(road, t), ux = c.tx * side, uy = c.ty * side, vx = -c.ty * side, vy = c.tx * side;
      for (const k of [1, 0.85, 0.7]) {
        const ww = w * k, dd = d * k, off = road.w / 2 + WALK + 1.5 + dd / 2, x = c.x + vx * off, y = c.y + vy * off;
        const o = box(x, y, ux, uy, ww / 2, dd / 2);
        if (!groundOk(o) || !free(o)) continue;
        const score = -Math.hypot(x - target.x, y - target.y) + k * 30 + rank[road.cls] * 3 - 1000;
        if (!best || score > best.score) best = { score, x, y, ux, uy, vx, vy, k, ww, dd };
        break;
      }
    }
    if (!best) continue;
    const { x, y, ux, uy, vx, vy, k, ww, dd } = best;
    slots.push({ id: spec.at, kind, x, y, fx: -vx, fy: -vy, w: ww, d: dd, sc: k * sc });
    addSolid(box(x, y, ux, uy, ww / 2 + 1, dd / 2 + 1));
    if (!kind) for (let i = 0; i < 3; i++) props.push({ kind: pick(trees), x: x + (rng() - 0.5) * ww * 0.7, y: y + (rng() - 0.5) * dd * 0.7, fx: 0, fy: 1, sc: 0.8 + rng() * 0.3 });
  }

  const t2 = now();
  // ---- 3. buildings round the blocks --------------------------------------------------------------------------------
  // Our buildings are fixed models, not extruded lots, so each block is filled from its street edges inwards: walk
  // every edge (biggest street first, then the longest), set models side by side facing the street with the zone's
  // gap and one setback per edge, each kept inside the block and clear of the ones already placed (corners sort
  // themselves out: the second edge skips ahead until it clears the first edge's corner house). What is left in the
  // middle becomes back gardens.
  const clearOf = o => {
    const [x0, y0, x1, y1] = extent(o);
    for (const s of solids.near(x0, y0, x1, y1)) if (boxesMeet(o, s)) return false;
    for (const p of roadPts.near(x0 - 6, y0 - 6, x1 + 6, y1 + 6)) if (inBox(o, p[0], p[1], p[2])) return false;
    return true;
  };
  const bare = opts.houses === false;   // the houses are set by hand: only streets, pavements, square and landmarks here
  for (const b of blocks) {
    if (b === plaza || bare) continue;
    const poly = b.lots, n = poly.length, before = buildings.length;
    const edges = poly.map((a, k) => { const c = poly[(k + 1) % n]; return { a, c, cls: b.cls[k] || 'minor', l: Math.hypot(c.x - a.x, c.y - a.y) }; })
      .filter(e => e.l >= 6).sort((x, y) => rank[y.cls] - rank[x.cls] || y.l - x.l);
    for (const e of edges) {
      const ux = (e.c.x - e.a.x) / e.l, uy = (e.c.y - e.a.y) / e.l, vx = -uy, vy = ux;
      const zone = zoneAt((e.a.x + e.c.x) / 2, (e.a.y + e.c.y) / 2, e.cls), Zn = S.zones[zone] || S.zones.res;
      const setback = span(Zn.setback);
      let t = 0.4, prev = null;
      while (t < e.l - 4) {
        const gap = span(Zn.gap);
        const cands = order(Zn.pool);
        let placed = false;
        for (const kind of cands) {
          for (const sc of [span(Zn.scale), Zn.scale[0] * 0.9]) {
            stats.tries++;
            const w = cat[kind].w * sc, d = cat[kind].d * sc;
            if (t + w > e.l - 0.2) continue;
            const s = t + w / 2, bx = e.a.x + ux * s + vx * (setback + d / 2), by = e.a.y + uy * s + vy * (setback + d / 2);
            const o = box(bx, by, ux, uy, w / 2, d / 2);
            if (!corners(box(bx, by, ux, uy, w / 2 - 0.2, d / 2 - 0.2)).every(([x, y]) => inside({ x, y }, poly))) continue;
            if (!clearOf(box(bx, by, ux, uy, w / 2 + 0.4, d / 2 + 0.4))) continue;
            if (!groundOk(o)) { stats.refused++; continue; }
            if (kind === prev) stats.repeats++;
            const tint = pick((Zn.tints || S.tints).filter(c => c !== lastTint));
            used(kind); buildings.push({ kind, x: bx, y: by, fx: -vx, fy: -vy, sc, tint, zone, w, d });
            addSolid(o); lastTint = tint; prev = kind;
            const f = { a: { x: e.a.x + ux * (t - gap / 2), y: e.a.y + uy * (t - gap / 2) }, l: w + gap };
            dress({ ux, uy, vx, vy, w, d, s: (w + gap) / 2, setback }, f, zone);
            t += w + gap; placed = true; break;
          }
          if (placed) break;
        }
        if (!placed) { t += 2; prev = null; }
      }
    }
    // Back gardens: a few trees in the middle, where nothing was built. A block no house fitted in becomes a park.
    const park = buildings.length === before, mid = inset(poly, park ? 2.5 : 9);
    if (mid && area(mid) > 40) {
      const xs = mid.map(p => p.x), ys = mid.map(p => p.y), want = park ? Math.max(1, Math.min(12, Math.round(area(mid) / 55))) : Math.min(6, Math.round(area(mid) / 120));
      for (let k = 0, got = 0; k < want * 4 && got < want; k++) {
        const x = Math.min(...xs) + rng() * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + rng() * (Math.max(...ys) - Math.min(...ys));
        if (!inside({ x, y }, mid) || !site(x, y).ok || !clearOf(box(x, y, 1, 0, 2, 2))) continue;
        props.push({ kind: pick(trees), x, y, fx: 0, fy: 1, sc: 0.7 + rng() * 0.4 }); got++;
      }
    }
  }
  for (const b of blocks) {
    if (b === plaza) pads.push({ poly: b.kerb.map(p => [p.x, p.y]), cls: 'plaza' });
    else sidewalks.push({ outer: b.kerb.map(p => [p.x, p.y]), inner: b.lots.map(p => [p.x, p.y]) });
  }

  const t3 = now();
  // Roads at the edge of town (no block beside them): houses along them, facing the road.
  const queue = [...roads, ...through].map(r => ({ r, m: along(r, r.len / 2) })).sort((a, b) => rank[b.r.cls] - rank[a.r.cls] || Math.hypot(a.m.x, a.m.y) - Math.hypot(b.m.x, b.m.y));
  const setbacks = new Map();
  for (const { r: road } of queue) for (const side of bare ? [] : rng() < 0.5 ? [1, -1] : [-1, 1]) {
    let t = 2, prev = null;
    while (t < road.len - 3) {
      const m0 = along(road, t);
      if (Math.hypot(m0.x, m0.y) > radius * 1.25) { t += 4; continue; }
      { const px = m0.x - m0.ty * side * (road.w / 2 + WALK + 3), py = m0.y + m0.tx * side * (road.w / 2 + WALK + 3);
        if (taken.has(cellKey(px, py))) { t += 3; prev = null; continue; } }   // a block on this side: built already
      const zone = zoneAt(m0.x, m0.y, road.cls), Zn = S.zones[zone] || S.zones.res, key = road.id * 2 + (side > 0) + zone;
      if (!setbacks.has(key)) setbacks.set(key, span(Zn.setback));
      const setback = setbacks.get(key), gap = span(Zn.gap);
      const cands = order(Zn.pool);
      let placed = false;
      for (const kind of cands) {
        stats.tries++;
        const sc = span(Zn.scale), w = cat[kind].w * sc, d = cat[kind].d * sc;
        if (t + w + gap > road.len - 1) continue;
        const c = along(road, t + (w + gap) / 2), vx = -c.ty * side, vy = c.tx * side, ux = c.tx * side, uy = c.ty * side;
        const front = road.w / 2 + WALK, lotD = setback + d + 1.2;
        const lot = box(c.x + vx * (front + lotD / 2), c.y + vy * (front + lotD / 2), ux, uy, (w + gap) / 2, lotD / 2);
        const bOff = front + setback + d / 2, bx = c.x + vx * bOff, by = c.y + vy * bOff;
        if (!free(lot) || !groundOk(box(bx, by, ux, uy, w / 2, d / 2))) { stats.refused++; continue; }
        addSolid(lot);
        const tint = pick(Zn.tints || S.tints);
        used(kind); buildings.push({ kind, x: bx, y: by, fx: -vx, fy: -vy, sc, tint, zone, w, d });
        const f = { a: { x: c.x - ux * (w + gap) / 2 + vx * front, y: c.y - uy * (w + gap) / 2 + vy * front }, l: w + gap };
        dress({ ux, uy, vx, vy, w, d, s: (w + gap) / 2, setback }, f, zone);
        prev = kind; t += w + gap; placed = true; break;
      }
      if (!placed) { t += 3; prev = null; }
    }
  }

  const t4 = now();
  // ---- 4. the square and the lamps ----------------------------------------------------------------------------------
  if (plaza) {
    const P = plaza.kerb, m = plaza.c, big = plaza.A > 900;
    const [mon, size] = opts.monument || []; if (mon && has(mon)) props.push({ kind: mon, x: m.x, y: m.y, fx: 0, fy: 1, sc: size });
    else if (has('fountain')) props.push({ kind: 'fountain', x: m.x, y: m.y, fx: 0, fy: 1, sc: big ? 0.9 : 0.6 });
    const ins = inset(P, 3.5) || P;
    for (const p of ins) { props.push({ kind: pick(trees), x: p.x, y: p.y, fx: 0, fy: 1, sc: 0.75 + rng() * 0.2 }); }
    if (has('lamp')) for (const p of inset(P, 1.2) || P) props.push({ kind: 'lamp', x: p.x, y: p.y, fx: m.x - p.x, fy: m.y - p.y, sc: 1 });
    if (has('bench')) for (let k = 0; k < (big ? 4 : 2); k++) {
      const a = k / (big ? 4 : 2) * Math.PI * 2 + 0.4, r0 = big ? 9 : 6.5, x = m.x + Math.cos(a) * r0, y = m.y + Math.sin(a) * r0;
      if (inside({ x, y }, P)) props.push({ kind: 'bench', x, y, fx: -Math.cos(a), fy: -Math.sin(a), sc: 1 });
    }
    if (big && opts.metro && has('market_stall')) for (const k of [0, 2]) {
      const p = ins[k % ins.length], x = p.x + (m.x - p.x) * 0.3, y = p.y + (m.y - p.y) * 0.3;
      props.push({ kind: 'market_stall', x, y, fx: m.x - x, fy: m.y - y, sc: 1 });
    }
  }
  for (const c of greens) props.push({ kind: pick(trees), x: c.x, y: c.y, fx: 0, fy: 1, sc: 0.8 });
  if (has('lamp')) for (const road of [...roads, ...through]) {
    if (road.cls === 'minor') continue;
    const step = road.cls === 'main' ? 22 : 30;
    for (let t = step / 2, k = 0; t < road.len - 2; t += step, k++) {
      const c = along(road, t); if (Math.hypot(c.x, c.y) > radius) continue;
      const side = k % 2 ? 1 : -1, vx = -c.ty * side, vy = c.tx * side, o = road.w / 2 + 0.5, x = c.x + vx * o, y = c.y + vy * o;
      if (graph.crossings.some(q => Math.hypot(q.x - x, q.y - y) < road.w + 2)) continue;
      props.push({ kind: 'lamp', x, y, fx: -vx, fy: -vy, sc: 1 });
    }
  }

  // Rows of trees along the streets of a city laid out by hand, on the pavement.
  if (opts.whole) for (const road of [...roads, ...through]) {
    const step = road.cls === 'minor' ? 15 : 11.5, kind = pick(trees);
    for (const side of [1, -1]) for (let t = step / 2, k = 0; t < road.len - 3; t += step, k++) {
      const c = along(road, t), o = road.w / 2 + 1.1, x = c.x - c.ty * side * o, y = c.y + c.tx * side * o; if (Math.hypot(c.x, c.y) > radius || rng() < (road.cls === 'minor' ? 0.45 : 0.15) || S.rows !== undefined && rng() > S.rows || !site(x, y).ok) continue;
      if (graph.crossings.some(q => Math.hypot(q.x - x, q.y - y) < road.w + 2.5) || buildings.some(b => Math.hypot(b.x - x, b.y - y) < 0.36 * Math.min(b.w, b.d) + 1.5) || props.some(p => p.kind === 'lamp' && Math.hypot(p.x - x, p.y - y) < 2)) continue;
      props.push({ kind: rng() < 0.75 ? kind : pick(trees), x, y, fx: 0, fy: 1, sc: 0.55 + rng() * 0.17 });
    }
  }

  const t5 = now();
  // ---- 5. audit ------------------------------------------------------------------------------------------------
  const zoneCount = {}; for (const b of buildings) zoneCount[b.zone] = (zoneCount[b.zone] || 0) + 1;
  Object.assign(stats, {
    buildings: buildings.length, blocks: blocks.length, 
    slots: slots.map(s => `${s.id}:${s.kind || 'reserved'}`), zones: zoneCount, roadM: Math.round(roads.reduce((a, r) => a + r.len, 0)),
    props: props.length, radius: Math.round(radius), coastal, plaza: !!plaza, lost,
    ms: { streets: +(t1 - t0).toFixed(1), blocks: +(t2 - t1).toFixed(1), packing: +(t3 - t2).toFixed(1), roadside: +(t4 - t3).toFixed(1), square: +(t5 - t4).toFixed(1) },
    deadEnds: graph.nodes.filter(n => n.nb.size === 1 && Math.hypot(n.value.x, n.value.y) < radius * 0.9).length,
  });
  return { F, ground, whole: !!opts.whole, style: opts.style, pattern: city ? 'city' : 'village', radius, roads, cutEnds, crossings: graph.crossings.map(p => [p.x, p.y]), pads, sidewalks, slots, buildings, props, stats };
}
