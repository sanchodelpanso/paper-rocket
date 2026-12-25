// The Andes, laid out by hand and by rule and grown with the ridge generator (ridges.js): chains of summits along the real
// range with passes between them, side ranges reaching out over the valleys, volcanoes along the Altiplano, lone peaks on
// the valley floors. One stretch near 30° S is composed after docs/reference/art-target-andes.webp (HERO, heroPlaces).
// Everything is worked out at start from fixed seeds; planet.js asks for heights with andesAt(lat, lon).
import { placeClears } from './places.js';
import { PER_DEG, GROWN } from './size.js';
import { Net, Relief, rng, noise, shards, smooth, clamp } from './ridges.js';
import { EYE, LEFT, RIGHT, FAR, SPUR, EDGE, LONE, LONE_FEET, LONE_SLABS, CRYSTALS, PATHS, PROPS } from './andesPlace.js';

const D2R = Math.PI / 180, M = PER_DEG, LON0 = -71;   // metres per degree; a flat map (sinusoidal) true to scale along the range
export const beltXY = (lat, lon, out = [0, 0]) => { out[0] = (lon - LON0) * Math.cos(lat * D2R) * M; out[1] = lat * M; return out; };
export const beltGeo = (x, y) => { const lat = y / M; return [lat, LON0 + x / (M * Math.cos(lat * D2R))]; };
export const LIFT = 31;                                  // m: how far the valley floors stand above the plains

// The picture's place: where the camera stands (its foot on the ground), how high above R, which way it looks: over the valley to the Pacific.
export const HERO = { lat: -31.36, lon: -66.24, bearing: 308, ...EYE };
const hb = HERO.bearing * D2R, hf = [Math.sin(hb), Math.cos(hb)], hr = [Math.cos(hb), -Math.sin(hb)], h0 = beltXY(HERO.lat, HERO.lon);
export const heroXY = (r, d) => [h0[0] + d * hf[0] + r * hr[0], h0[1] + d * hf[1] + r * hr[1]];       // (right, ahead) in metres → map
export const heroRD = (x, y) => [(x - h0[0]) * hr[0] + (y - h0[1]) * hr[1], (x - h0[0]) * hf[0] + (y - h0[1]) * hf[1]];

// The broad snowy slab on the right of the picture: a plate tilted away from the camera, with a broken front edge.
const SLAB_AT = [[138, 102, 38], [153, 86, 42], [173, 77, 45], [195, 73, 47], [220, 68, 49], [252, 69, 51], [289, 76, 51], [284, 109, 45], [244, 119, 42], [205, 119, 40], [171, 114, 39], [193, 96, 46], [232, 93, 49], [265, 92, 50],
  [140, 93, 34], [151, 78, 34], [167, 68, 34], [188, 64, 34], [212, 60, 34], [242, 59, 34], [280, 60, 34], [314, 84, 33], [303, 125, 34], [244, 135, 34], [198, 133, 34], [157, 126, 34], [163, 77, 41], [205, 65, 43], [237, 63, 43]];
const SLAB = [[0, 1, 11], [1, 2, 11], [2, 3, 11], [3, 4, 12], [3, 12, 11], [4, 5, 12], [5, 13, 12], [5, 6, 13], [6, 7, 13], [7, 8, 13], [8, 12, 13], [8, 9, 12], [9, 11, 12], [9, 10, 11], [10, 0, 11],
  [0, 14, 1], [14, 15, 1], [1, 15, 26], [1, 26, 2], [26, 15, 16], [26, 16, 2], [2, 16, 3], [3, 16, 17], [3, 17, 27], [3, 27, 4], [27, 17, 18], [27, 18, 28], [27, 28, 4], [4, 28, 5], [28, 18, 19], [28, 19, 5], [5, 19, 6], [6, 19, 20], [6, 20, 21], [6, 21, 7], [7, 21, 22], [7, 22, 8], [8, 22, 23], [8, 23, 9], [9, 23, 24], [9, 24, 10], [10, 24, 25], [10, 25, 0], [0, 25, 14]];

// The picture's mountains, on the map.
function heroPlaces() {
  const P = ([r, d, z]) => [...heroXY(r, d), z];
  return {
    ridges: [
      [LEFT, { face: 1.2, gap: [15, 25], tip: 3, spur: false, sway: [0.2, 0.48], rib: [0.88, 1.0], slabs: 0.45 }], [RIGHT, { face: 1.3, gap: [20, 32], tip: 5, spur: [0.86, 0.98] }],
      [FAR[0], { face: 1.15, gap: [22, 38], tip: 4 }], [FAR[1], { face: 1.3, gap: [22, 38], tip: 4 }], [FAR[2], { face: 1.2, gap: [22, 38], tip: 4 }],
      [EDGE, { face: 1.15, gap: [22, 38], tip: 4 }],
    ].map(([n, o]) => ({ n: n.map(P), o })),
    spurs: [{ p: SPUR.map(P), m: [1.3, 1.5] }],
    lone: { top: P(LONE), feet: LONE_FEET.map(P), slabs: LONE_SLABS.map(P) },
    peaks: CRYSTALS.map(([r, d, z, h], i) => { const [x, y] = heroXY(r, d); return { x, y, z, n: 4 + i % 2, g: i < 9 ? 1.12 : 1.5, crystals: 0, full: true }; }),
    slab: SLAB.map(t => t.map(k => P(SLAB_AT[k]))),
  };
}
// Open ground that no buttress of the picture's walls may run across: between the lone peak and the cliffs. The second
// one stops a buttress on the back of the cliffs whose gentle side would spill over the crest into the valley. [right, ahead, radius]
const NO_RIBS = [[88, 140, 32], [87, 233, 10]];
// The long wall on the left has broad smooth faces: less chiselling there (a factor, 1 elsewhere).
function heroCalm(x, y) {
  if (y > -28 * M || y < -35 * M) return 1; const [r, d] = heroRD(x, y);
  return 1 - 0.62 * smooth(-330, -300, r) * (1 - smooth(-20, 10, r)) * smooth(128, 146, d) * (1 - smooth(262, 282, d));
}
// The two footpaths of the picture, as [lat, lon] lines (corners cut once), and the middle of the valley.
const smoothLine = l => { const q = [l[0]]; for (let i = 0; i < l.length - 1; i++) { const [a, b] = [l[i], l[i + 1]]; if (i) q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]); if (i < l.length - 2) q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } q.push(l[l.length - 1]); return q; };
export const HERO_PATHS = PATHS.map(l => smoothLine(l).map(([r, d]) => beltGeo(...heroXY(r, d))));
export const HERO_MID = beltGeo(...heroXY(0, 120));
// Boulders, cacti and scrub where the picture has them: [kind, right, ahead, scale, turn].
export const HERO_PROPS = PROPS.map(([kind, r, d, s, yaw]) => { const [lat, lon] = beltGeo(...heroXY(r, d)); return { kind, lat, lon, s, yaw }; });
// Snow lies lower at a few spots of the picture: [right, ahead, radius, metres].
const HERO_SNOW = [[30, 152, 60, 34], [-27, 105, 15, 48], [-7, 118, 12, 54], [-262, 178, 96, 24], [-206, 188, 30, 44], [-128, 198, 22, 20], [-51, 247, 44, 14], [-120, 312, 140, 20], [0, 338, 84, 28], [-20, 292, 52, 36], [190, 310, 110, 30], [147, 224, 108, 25], [77, 180, 17, 46], [156, 198, 17, 46], [180, 197, 17, 46], [250, 208, 50, 34], [216, 90, 62, 66], [380, 304, 74, 24], [92, 176, 15, 120], [183, 184, 12, 120], [202, 184, 14, 120], [620, 580, 190, 50]];
export function heroSnow(lat, lon) {
  if (lat < -34 || lat > -25 || lon < -73 || lon > -63) return 0; let v = 0;
  const [r, d] = heroRD(...beltXY(lat, lon)); for (const [a, b, rad, m] of HERO_SNOW) v = Math.max(v, m * (1 - smooth(rad * 0.5, rad, Math.hypot(r - a, d - b)))); return v;
}
// Plain stone without the red foot and with faint layers (0..1): the lone peak, the crystals in front and the slab.
// Fourth number: how much darker the stone is (0..1).
const PLAIN = [[30, 145, 72, 0], [-28, 112, 30, 0.5], [-54, 87, 33, 0.8], [-78, 67, 34, 0.9], [-101, 52, 36, 0.9], [182, 92, 66, 1.4], [262, 90, 68, 1.4], [120, 62, 34, 1.3], [122, 158, 18, 0.5], [221, 134, 14, 1.5]];
export function heroPlain(lat, lon) {
  if (lat < -34 || lat > -28 || lon < -70 || lon > -65) return 0; let v = 0;
  const [r, d] = heroRD(...beltXY(lat, lon)); for (const [a, b, rad] of PLAIN) v = Math.max(v, 1 - smooth(rad * 0.75, rad, Math.hypot(r - a, d - b))); return v;
}
export function heroDark(lat, lon) {
  if (lat < -34 || lat > -28 || lon < -70 || lon > -65) return 0; let v = 0;
  const [r, d] = heroRD(...beltXY(lat, lon)); for (const [a, b, rad, k] of PLAIN) v = Math.max(v, k * (1 - smooth(rad * 0.75, rad, Math.hypot(r - a, d - b)))); return v;
}
// A plain down to a bay on the right, behind the summits: the mountains there sink away. [right, ahead, radius]
const OPEN = [[250, 440, 50], [310, 480, 70], [380, 520, 70], [440, 470, 60], [450, 560, 55], [500, 510, 45], [400, 410, 35], [-238, 250, 26]];   // the last one: flat land behind the snowy block on the left
const inHero = (x, y) => { const [r, d] = heroRD(x, y); return d > -90 && d < 740 && r > -170 - 1.08 * Math.max(d, 60) && r < 90 + 1.08 * Math.max(d, 60) && r < 420 && !(d > 400 && r > 310); };   // what the camera sees, and the way to the sea behind the summits
// The lines the chains follow, [lat, lon]. amp: height of the summits; k: how much of the line is filled.
const SPINES = [
  { p: [[10.2, -72.9], [7.6, -73.6], [5, -75.6], [2.4, -76.6], [0, -78], [-2.6, -78.8], [-5, -79.3], [-7.6, -78.3], [-10, -76.9], [-12.4, -74.8], [-14.2, -73]], amp: 100 },
  { p: [[7.2, -72.4], [4.6, -73.0], [2, -75.0]], amp: 74 },                                                       // Colombia's eastern range
  { p: [[-14.2, -73], [-16.2, -71.4], [-18, -69.9], [-20, -69.0], [-22.6, -68.3]], amp: 88, cones: true },       // the volcanoes west of the Altiplano
  { p: [[-13.4, -71.6], [-14.8, -68.6], [-16.8, -66.7], [-19.6, -65.3], [-22.6, -65.6]], amp: 96 },              // the eastern range beside it
  { p: [[-22.6, -67], [-26.4, -68.2]], amp: 98 },
  { p: [[-30.6, -69.6], [-33.6, -69.4], [-36, -70.0], [-38, -70.7], [-40, -71.4], [-42, -71.9], [-44, -72.2], [-46, -72.6], [-48, -73.1], [-50, -73.2], [-52, -72.4], [-54, -70.9], [-54.7, -68.4]], amp: 100 },
];
// Lines [lat, lon] with half widths (degrees): inside, the valley floors stand LIFT above the plains and the ground is mountain land.
const BELT = [
  { p: [[10.6, -72.8], [5, -75.4], [0, -78], [-5, -79.3], [-10, -76.9], [-14, -73], [-18, -68.6], [-22.6, -67.2], [-26, -68], [-30, -68], [-34, -69.2], [-38, -70.7], [-42, -71.8], [-46, -72.5], [-50, -73.2], [-54, -71], [-54.8, -68]],
    w: [1.9, 2.6, 2.1, 2.1, 2.2, 2.4, 3.5, 3.0, 2.8, 2.7, 2.0, 2.0, 1.9, 2.0, 2.0, 1.9, 1.4] },
];
for (const B of BELT) B.reach = B.p.slice(1).map((q, i) => { const w = Math.max(B.w[i], B.w[i + 1]) + 0.45; return [Math.min(B.p[i][0], q[0]) - w, Math.max(B.p[i][0], q[0]) + w]; });   // the latitudes each piece can reach
// How much a place is Andes: 1 inside the belt, falling to 0 over its last ~0.9 degrees.
export function beltAt(lat, lon) {
  if (lat > 13 || lat < -57 || lon < -83 || lon > -62) return 0;
  let v = 0; const k = Math.cos(lat * D2R);
  for (const B of BELT) for (let i = 0; i < B.p.length - 1; i++) {
    if (lat < B.reach[i][0] || lat > B.reach[i][1]) continue;
    const [a1, b1] = B.p[i], [a2, b2] = B.p[i + 1], dx = (b2 - b1) * k, dy = a2 - a1, px = (lon - b1) * k, py = lat - a1, t = clamp((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1);
    const w = B.w[i] + (B.w[i + 1] - B.w[i]) * t, d = Math.hypot(px - t * dx, py - t * dy); v = Math.max(v, 1 - smooth(w - 0.45, w + 0.45, d));
  }
  // Chile's Central Valley: the Andes stop short of the coast there, so its towns lie low and slope down to the sea.
  if (lon < -69.8 && lat < -32 && lat > -39) v *= 1 - smooth(-32.2, -33.6, lat) * (1 - smooth(-38.2, -37, -(-lat))) * (1 - smooth(-71.2, -70.3, lon));
  return v;
}

// Places the walls keep away from: cities (hubs.js, decor.js) and big lakes. [lat, lon, clear radius (m)]
const CLEAR = [[4.6, -74.1, 105], [-2.2, -79.9, 80], [-33.4, -70.6, 110], [-41.1, -71.3, 80], [-23.65, -70.4, 80], [-12, -77, 100], [-54.2, -68.3, 90], [-27.6, -64, 85]];

let relief = null, floorOf = null, clears = [];
export const andesReady = () => !!relief;
export const andesNet = () => net; let net = null;
// Grow the range. floor(lat, lon): height of the valley floors; shore(lat, lon): metres from the sea; lakes: rings [[lat, lon]…].
export function buildAndes({ floor, shore, lakes = [] }) {
  relief = null; floorOf = floor;
  const fl = (x, y) => { const [la, lo] = beltGeo(x, y); return floor(la, lo); }, sh = (x, y) => { const [la, lo] = beltGeo(x, y); return shore(la, lo); }, belt = (x, y) => { const [la, lo] = beltGeo(x, y); return beltAt(la, lo); };
  clears = CLEAR.map(([la, lo, r]) => { const [x, y] = beltXY(la, lo); return { x, y, r }; });
  for (const ring of lakes) {   // a lake: a few discs along its ring are enough to keep walls out of it
    const pts = ring.map(([la, lo]) => beltXY(la, lo)); if (!pts.some(([x, y]) => belt(x, y) > 0)) continue;
    let cx = 0, cy = 0; for (const [x, y] of pts) { cx += x / pts.length; cy += y / pts.length; }
    clears.push({ x: cx, y: cy, r: 22 }); for (const [x, y] of pts) clears.push({ x: (x + cx) / 2, y: (y + cy) / 2, r: 0.55 * Math.hypot(x - cx, y - cy) + 14 });
  }
  net = new Net(11, fl); const used = new Map(), r = rng(2026);   // crest points already placed, in 60 m squares
  const use = (x, y, w) => { const k = Math.floor(y / 60) * 4096 + Math.floor(x / 60); used.has(k) ? used.get(k).push([x, y, w]) : used.set(k, [[x, y, w]]); };
  const note = (pts, w) => { for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[i + 1] || p, n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 25)); for (let k = 0; k < n; k++) use(p.x + (q.x - p.x) * k / n, p.y + (q.y - p.y) * k / n, w); } };
  const free = (x, y, d) => {
    const i0 = Math.floor((x - d - 10) / 60), i1 = Math.floor((x + d + 10) / 60), j0 = Math.floor((y - d - 10) / 60), j1 = Math.floor((y + d + 10) / 60);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const [a, b, w] of used.get(j * 4096 + i) || []) if ((a - x) ** 2 + (b - y) ** 2 < (d + w) ** 2) return false; for (const c of clears) if (Math.hypot(c.x - x, c.y - y) < c.r + d * 0.55) return false; return true; };
  const H = heroPlaces(), dice = net.r; net.r = rng(31); net.bar = (x, y) => { const [a, b] = heroRD(x, y); return NO_RIBS.some(([p, q, w]) => Math.hypot(a - p, b - q) < w); };   // its own dice: changing the picture's valley leaves the rest of the range alone
  for (const c of H.ridges) { net.ridge(c.n, c.o); note(c.n.map(([x, y]) => ({ x, y })), 0); }
  for (const { p: q, m } of H.spurs) for (let i = 0; i + 1 < q.length; i++) net.seg(q[i], q[i + 1], ...m);
  for (const p of H.peaks) { net.pyramid(p.x, p.y, p.z, p); note([p], 0); }
  net.tris.push(...H.slab);
  net.peak(H.lone.top, H.lone.feet, { slabs: H.lone.slabs, horn: 0.42, strip: 12, fold: 0.055 }); net.r = dice; net.bar = null;
  const ok = (x, y, d) => !inHero(x, y) && belt(x, y) > 0.45 && sh(x, y) > 44 && free(x, y, d);
  const style = () => ({ face: r.in(1.1, 1.5), gap: [22, 44], saddle: [0.56, 0.84], tip: 6, wander: 0.08, lean: r.in(-0.28, 0.28) });
  const run = (pts, o) => { if (pts.length > 1) net.chain(pts, o); else if (pts.length) net.pyramid(pts[0].x, pts[0].y, pts[0].z, { g: r.in(1.5, 2.0) }); note(pts, 0); };
  const mains = [];
  for (const S of SPINES) {   // the main chains: runs of summits with a pass after each
    const line = S.p.map(([la, lo]) => beltXY(la, lo)); let L = 0; const acc = [0]; for (let i = 1; i < line.length; i++) acc.push(L += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const at = s => { let i = 1; while (i < line.length - 1 && acc[i] < s) i++; const t = (s - acc[i - 1]) / (acc[i] - acc[i - 1]), a = line[i - 1], b = line[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), o = 62 * noise(s / 260, S.amp, 3) + 26 * noise(s / 90, S.amp, 5); return [a[0] + dx * t - dy / l * o, a[1] + dy * t + dx / l * o, dx / l, dy / l]; };
    let pts = [], left = 3 + Math.floor(r() * 3), king = Math.floor(r() * left);
    for (let s = r.in(10, 40); s < L; s += r.in(58, 92)) {
      const [x, y, tx, ty] = at(s);
      if (ok(x, y, 74)) { const z = fl(x, y) + S.amp * (S.cones ? r.in(0.55, 0.85) : pts.length === king ? r.in(1.14, 1.42) : r.in(0.66, 1.02)) * clamp(belt(x, y) + 0.1, 0, 1); pts.push({ x, y, z, tx, ty }); }
      if (pts.length && (pts.length >= left || !ok(x, y, 74) || S.cones)) { if (S.cones) { net.pyramid(pts[0].x, pts[0].y, pts[0].z, { n: 5 + Math.floor(r() * 2), g: r.in(1.7, 2.1), crystals: 1 }); note(pts, 10); s += r.in(10, 60); } else { run(pts, style()); mains.push(pts); s += r.in(34, 70); } pts = []; left = 3 + Math.floor(r() * 4); king = Math.floor(r() * left); }
    }
    if (pts.length) { run(pts, style()); mains.push(pts); }
  }
  for (const pts of mains) for (const side of [1, -1]) for (let i = r() < 0.5 ? 0 : 1; i < pts.length; i += 1 + Math.floor(r() * 2)) {   // side ranges
    const p = pts[i], a = Math.atan2(p.tx * side, -p.ty * side) + r.in(-0.6, 0.6), out = [{ x: p.x, y: p.y, z: p.z }]; let ang = a, z = p.z, { x, y } = p;
    for (let k = 0; k < 4; k++) { const l = r.in(52, 78); ang += r.in(-0.3, 0.3); x += Math.cos(ang) * l; y += Math.sin(ang) * l; const f = fl(x, y); z = f + (z - f) * r.in(0.66, 0.96); if (z - f < 24 || !ok(x, y, k ? 82 : 54)) break; out.push({ x, y, z }); }
    if (out.length > 1) { net.chain(out, style()); note(out.slice(1), 0); }
  }
  const [bx0, by0, bx1, by1] = [-900 * GROWN, -57 * M, 900 * GROWN, 12 * M];
  for (let i = 0; i < 6000 * GROWN ** 2; i++) {   // free-standing ridges fill the widest valleys, leaving floors ~100 m wide between the walls
    let x = r.in(bx0, bx1), y = r.in(by0, by1), a = r.in(0, 6.283); if (belt(x, y) < 0.7 || !ok(x, y, 118)) continue;
    const pts = [], top = r.in(44, 92), n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n && ok(x, y, 96); k++) { pts.push({ x, y, z: fl(x, y) + top * r.in(0.62, 1) }); const l = r.in(50, 74); a += r.in(-0.5, 0.5); x += Math.cos(a) * l; y += Math.sin(a) * l; }
    run(pts, style());
  }
  for (let i = 0; i < 9000 * GROWN ** 2; i++) {   // lone peaks and small pyramids on what is left of the valley floors
    const x = r.in(bx0, bx1), y = r.in(by0, by1), big = i < 2600 * GROWN ** 2; if (belt(x, y) < 0.75 || !ok(x, y, big ? 84 : 58)) continue;
    const z = fl(x, y) + (big ? r.in(34, 78) : r.in(9, 22)); net.pyramid(x, y, z, { n: 4 + Math.floor(r() * 2), g: big ? r.in(1.4, 2) : r.in(1.1, 1.5), crystals: 1 }); use(x, y, big ? 0 : -14);
  }
  for (const [a, b, q] of OPEN) { const [x, y] = heroXY(a, b); clears.push({ x, y, r: q }); }   // after everything is placed, so the rest of the range stays as it is
  for (const [la, lo, r] of placeClears()) { const [x, y] = beltXY(la, lo); if (belt(x, y) > 0) clears.push({ x, y, r }); }   // places built by hand bring their own mountains (places.js)
  relief = new Relief(net.segs, (x, y) => fl(x, y) - 3, 20, net.tris);
}
// The grown range as plain numbers, and the same put in place in another thread (land.js).
export const packAndes = () => ({ relief: relief.pack(), clears });
export function takeAndes(d, { floor }) { floorOf = floor; net = null; clears = d.clears; relief = Relief.from(d.relief, (x, y) => { const [la, lo] = beltGeo(x, y); return floor(la, lo) - 3; }); }
const _p = [0, 0];
// Height of the rock at a place (m above R), or -99 where there is none: near towns, lakes and the sea it sinks away.
export function andesAt(lat, lon, floor, shore) {
  if (!relief || lat > 13 || lat < -57 || lon < -83 || lon > -62) return -99;
  const [x, y] = beltXY(lat, lon, _p); let h = relief.at(x, y);
  if (h <= floor) return h;
  const up = h - floor; h += shards(x, y, 13.5) * Math.min(1, up / 44) * (3.6 + 2.0 * noise(x / 70, y / 70, 21)) * heroCalm(x, y);   // chiselled walls, clean ones here and there
  let k = smooth(8, 60, shore);
  for (const c of clears) { const dx = c.x - x, dy = c.y - y, q = dx * dx + dy * dy; if (q < (c.r + 46) ** 2) k = Math.min(k, smooth(c.r, c.r + 46, Math.sqrt(q))); }
  return k >= 1 ? h : floor + (h - floor) * k;
}
// The valley floors are never quite flat: soft lumps and hollows everywhere (m over the plain floor), and in the composed
// valley a low step the path climbs, with hills in front.
export function heroRise(lat, lon) {
  if (lat > 13 || lat < -57 || lon < -83 || lon > -62) return 0;
  const [x, y] = beltXY(lat, lon, _p), low = 1.9 * noise(x / 27, y / 27, 12) + 0.8 * noise(x / 12, y / 12, 13);
  if (lat < -34 || lat > -26 || lon < -70) return low;
  const [r, d] = heroRD(x, y), w = smooth(-60, 10, d) * (1 - smooth(240, 300, d)) * smooth(-290, -220, r) * (1 - smooth(220, 290, r));
  if (w <= 0) return low;
  // The path on the left climbs a step 8 m high; beside the lone peak the step is steep and broken into red buttresses.
  const bank = smooth(-80, -66, r) * (1 - smooth(-14, -4, r)), wd = 16 - 11 * bank, q = d - 131 + 5 * noise(x / 52, y / 52, 8) + 6 * bank * shards(x, y, 9.5, 91);
  const step = 8 * (smooth(-wd, wd, q) * (1 - bank) + clamp((q + wd) / (2 * wd), 0, 1) * bank) * (1 - smooth(20, 60, r)) * (1 - smooth(200, 260, d));
  return low + w * (step + 3 * (1 + noise(x / 40, y / 40, 9)));
}
