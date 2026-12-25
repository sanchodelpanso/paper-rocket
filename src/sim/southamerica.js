// Five big cities of South America built after the pictures in docs/reference/world/sa-*.jpg, and La Boca with its stadium: where they stand, the hills they are
// known for, and what the town planner has to know about each (settlements.js, townplan.js). What is set by hand on top of that (the statue, cable cars, quay,
// promenade, houses on the hillsides) is drawn by view/citySets.js from the same list. All places are [metres east, metres north] of the city's middle.
//   hills   dome: bare granite, steep all round (Sugarloaf) · peak: a granite cone with a green foot (Corcovado) · ridge: a long green mountain with ribs (Ávila) · wood: a round wooded hill
//   guide   a rough line along the shore with the sea on its right; `shoreLine` finds the water's edge beside it. avenue: a street that many metres inland of it
//   areas   parts of town with houses of their own (zones in townstyles.js) · voids: no streets, no houses [x, y, width, depth, turn]
//   square  where the main square should be · slots: landmarks between the houses, near a wished place · sets: things at an exact place, see citySets.js
import { PER_DEG, GROWN } from './size.js';
import { smooth, clamp, noise } from './ridges.js';

const D2R = Math.PI / 180, M = PER_DEG, WATER = -1.6;   // the Earth's radius and the sea's level, as in planet.js

export const CITIES_SA = [
  { id: 'ba', name: 'Buenos Aires', at: [-38.317, -58.457], size: 1.75, seed: 4102, style: 'ba', metro: true, yaw: 0.26,
    guide: [[-117, -97], [-18, -98], [25, -85], [50, -46], [107, -34], [157, 32]], avenue: 33, square: [8, -14], monument: ['ba_obelisk', 1],
    areas: [{ x: -78, y: -72, r: 34, zone: 'boca' }],
    slots: [{ at: 'head', kind: 'ba_casa_rosada', near: [40, 14] }, { at: 'left', kind: 'ba_hotel', near: [62, -18] }, { at: 'right', kind: 'church', near: [-40, 40] }],
    sets: { quay: { from: 0.04, to: 0.93, wide: 26, boca: 0.36, cranes: [0.46, 0.6, 0.77] } } },
  { id: 'boca', name: 'La Boca', at: [-36.281, -61.282], size: 1.1, seed: 77, style: 'boca', metro: false, yaw: 1.18, level: true, stadium: true, slots: [{ at: 'left', kind: 'church', near: [-20, 30] }] },
  { id: 'rio', name: 'Rio de Janeiro', at: [-22.661, -42.84], size: 1.8, seed: 2207, style: 'rio', metro: true, yaw: 0.02, firm: 1.5,
    guide: [[-150, -80], [0, -80], [105, -81]], avenue: 32, square: [0, 26],
    areas: [{ x: 0, y: -28, w: 330, d: 56, zone: 'beach' }],
    hills: [['peak', -72, 150, 80, 94], ['wood', -146, 58, 58, 44], ['wood', -170, 150, 70, 62], ['wood', 8, 178, 58, 50], ['wood', 84, 158, 62, 64], ['wood', 156, 104, 52, 40], ['dome', 134, -60, 36, 36], ['dome', 190, -88, 33, 70, 1.25, 0.3]],
    voids: [[118, 36, 92, 14, -0.35]],
    slots: [{ at: 'head', kind: 'church', near: [44, 48] }],
    sets: { promenade: { from: 0.06, to: 0.9, at: 21 }, arches: { x: 118, y: 36, n: 5, turn: -0.35 }, statue: { kind: 'rio_christ', hill: 0, face: 160 }, cable: [[[102, -44], [134, -60], 'rio'], [[134, -60], [190, -88], 'rio']], favela: [1, 5] } },
  { id: 'sp', name: 'São Paulo', at: [-23.684, -46.278], size: 2, seed: 1554, style: 'sp', metro: true, yaw: 0.42,
    guide: [[-117, -190], [-80, -148], [5, -119], [36, -82], [107, -91], [177, -39]], avenue: 30, square: [6, 20],
    voids: [[-24, -64, 140, 34, 0.42]],
    slots: [{ at: 'head', kind: 'sp_altino', near: [-30, 22] }, { at: 'left', kind: 'sp_copan', near: [52, 26] }, { at: 'right', kind: 'sp_masp', near: [22, -8] }, { at: 'foot', kind: 'sp_pavilion', near: [-88, -30] }, { at: 'gate', kind: 'church', near: [10, 90] }],
    sets: { things: [['sp_bridge', -24, -64, 0.42, 1]] } },
  { id: 'ccs', name: 'Caracas', at: [9.564, -66.755], size: 1.9, seed: 1567, style: 'ccs', metro: true, yaw: 0.05, square: [-14, 6],
    areas: [{ x: -28, y: 0, r: 62, zone: 'colonial' }],
    hills: [['ridge', [[-330, 150], [-150, 176], [0, 172], [130, 164], [330, 132]], 68, 118], ['wood', -176, 22, 50, 34], ['wood', 172, 30, 50, 36], ['wood', -168, -78, 44, 26], ['wood', 176, -70, 46, 28]],
    slots: [{ at: 'head', kind: 'ccs_pantheon', near: [-20, 50] }, { at: 'left', kind: 'ccs_podium', near: [62, 2] }, { at: 'gate', kind: 'church', near: [-50, 0] }],
    voids: [[70, 34, 62, 28, 0.05]],
    sets: { things: [['ccs_tower', 55, 34, 0.05, 1], ['ccs_tower', 85, 34, 0.05, 1]], statue: { kind: 'ccs_humboldt', ridge: 0.6, face: 180 }, cable: [[[-52, 84], [-20, 168], 'ccs']], favela: [1, 2, 3, 4] } },
  { id: 'bog', name: 'Bogotá', at: [4.0, -71.9], size: 2, seed: 1538, style: 'bog', metro: true, yaw: 0.36, square: [-22, 14],
    areas: [{ x: -78, y: -44, r: 66, zone: 'colonial' }],
    hills: [['wood', -160, 112, 82, 100, 1.4], ['wood', -236, 30, 88, 78, 1.2], ['wood', -214, -72, 80, 70], ['wood', -196, -160, 74, 58], ['wood', -118, 206, 82, 74], ['wood', -246, 134, 96, 104], ['wood', -40, 246, 70, 52]],
    slots: [{ at: 'head', kind: 'bog_cathedral', near: [-48, 18] }, { at: 'left', kind: 'bog_capitol', near: [-24, -16] }, { at: 'right', kind: 'bog_patio', near: [-70, 0] }, { at: 'foot', kind: 'bog_torre_a', near: [40, 66] }, { at: 'gate', kind: 'bog_torre_b', near: [58, 58] }, { at: 'east', kind: 'bog_torre_a', near: [84, 62] }],
    sets: { statue: { kind: 'bog_monserrate', hill: 0, face: 110 }, funicular: [[-94, 74], [-152, 108]], cable: [[[-100, 96], [-160, 118], 'bog']] } },
];
for (const c of CITIES_SA) c.k = M * Math.cos(c.at[0] * D2R);
export const cityOf = id => CITIES_SA.find(c => c.id === id);
export const geoIn = (c, x, y) => [c.at[0] + y / M, c.at[1] + x / c.k];
export const xyIn = (c, lat, lon) => [(lon - c.at[1]) * c.k, (lat - c.at[0]) * M];

// ---------- Hills ----------
const HILLY = CITIES_SA.filter(c => c.hills).map(c => { const xs = [], ys = []; for (const [kind, a, b, r] of c.hills) { const P = kind === 'ridge' ? a : [[a, b]], q = (kind === 'ridge' ? b : r) * 1.5 + 12; for (const [x, y] of P) { xs.push(x - q, x + q); ys.push(y - q, y + q); } } return { c, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; });
const _h = { h: -99, rock: 0, wood: 0 };
// The hills at a place: { h: their height over R (−99 for none), rock, wood: how much it is granite or wooded hill country (0..1) }. ground: the land there without
// them, iw: the river or lake near it or null. The answer is reused.
export function hillAt(lat, lon, ground = 0, iw = null) {
  _h.h = -99; _h.rock = _h.wood = 0; if (lon > -34 || lon < -80 || lat > 13 || lat < -27) return _h;
  for (const { c, x0, x1, y0, y1 } of HILLY) {
    const x = (lon - c.at[1]) * c.k, y = (lat - c.at[0]) * M; if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const base = Math.max(ground, WATER - 0.5), wob = noise(x / 26, y / 26, 3) * 0.6 + noise(x / 11, y / 11, 5) * 0.4;
    for (let n = 0; n < c.hills.length; n++) {
      const H = c.hills[n], kind = H[0]; let e, top, h, crest = 0;
      if (kind === 'ridge') {
        const P = H[1], r = H[2]; let best = 1e9, run = 0, s = 0;
        for (let i = 1; i < P.length; i++) {
          const [ax, ay] = P[i - 1], [bx, by] = P[i], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), t = clamp(((x - ax) * dx + (y - ay) * dy) / (l * l), 0, 1), d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
          if (d < best) { best = d; s = run + t * l; } run += l;
        }
        if (best > r * 1.3) continue;
        // Ribs run straight down from the crest on both sides, with gullies between them.
        const rib = 1 - Math.abs(noise(s / 19 + 0.35 * noise(x / 30, y / 30, 9), 0.5, 21)) * 1.7, end = Math.min(s, run - s); e = best / r + 0.1 * wob - 0.3 * rib * smooth(0.1, 0.5, best / r); top = H[3] * (0.84 + 0.16 * noise(s / 46, 0.5, 23) + 0.05 * noise(s / 15, 0.5, 25)) * (0.3 + 0.7 * smooth(0, 0.47, end / run) ** 0.8);   // highest in the middle
        e = clamp(e, 0, 2); h = e < 1 ? top * Math.pow(1 - e, 1.12) * (1 + 0.1 * (1 - e)) / 1.1 : 0; crest = e;
      } else {
        const [, hx, hy, r, tall, long = 1, turn = 0] = H, dx = x - hx, dy = y - hy, ct = Math.cos(turn), st = Math.sin(turn), d = Math.hypot((dx * ct + dy * st) / long, dy * ct - dx * st);
        if (d > r * 1.45) continue; top = tall; const a = Math.atan2(dy, dx);
        if (kind === 'dome') { e = d / r + 0.07 * wob; h = e < 1 ? top * (0.12 + 0.88 * Math.pow(1 - Math.pow(Math.max(0, e), 2.7), 0.72)) : top * 0.12 * Math.pow(clamp(1 - (e - 1) / 0.35, 0, 1), 1.6); }
        else if (kind === 'peak') { e = d / r + 0.1 * wob + 0.06 * Math.sin(a * 5 + 1); h = top * (0.44 * Math.pow(clamp(1 - e, 0, 1), 1.15) + 0.56 * (1 - smooth(0.05, 0.46, e))); }
        else { const spur = 1 - Math.abs(noise(a * 2.3 + n * 7, d / 90, 31 + n)) * 1.7; e = d / r + 0.12 * wob - 0.15 * spur * smooth(0.12, 0.5, d / r); e = clamp(e, 0, 2); h = e < 1 ? top * Math.pow(1 - e * e, 1.45) * (1 + 0.05 * wob) : 0; }
      }
      if (iw && iw.d < 15) h *= smooth(3, 15, iw.d);
      if (kind === 'peak') {   // Corcovado: bare granite on its steep faces only, forest round its foot and up the ridges between them
        const face = smooth(-0.10, 0.10, noise(Math.atan2(y - H[2], x - H[1]) * 1.5 + 4, e * 1.2, 57) + 0.25 * wob), bare = (1 - smooth(0.27, 0.38, e + 0.06 * wob)) * Math.max(face, 1 - smooth(0.06, 0.14, e));
        _h.rock = Math.max(_h.rock, bare); _h.wood = Math.max(_h.wood, (1 - bare) * (1 - smooth(0.95, 1.12, e)));
      } else if (kind === 'dome') _h.rock = Math.max(_h.rock, 1 - smooth(0.95, 1.12, e)); else _h.wood = Math.max(_h.wood, 1 - smooth(0.9, 1.1, e));
      if (h > 0.05) _h.h = Math.max(_h.h, kind === 'dome' || kind === 'peak' ? Math.max(base, WATER + h) : base * Math.exp(-h / 14) + h);
    }
  }
  if (_h.h <= ground + 0.05) _h.h = -99; return _h;
}

// How much a place lies in one of these cities (0..1): no fields and no forest floor there.
export function inCitySA(lat, lon) {
  if (lon > -34 || lon < -80 || lat > 13 || lat < -42) return 0; let w = 0;
  for (const c of CITIES_SA) { const y = (lat - c.at[0]) * M, x = (lon - c.at[1]) * c.k, r = 75 + 45 * c.size; if (Math.abs(x) < 260 && Math.abs(y) < 260) w = Math.max(w, 1 - smooth(r * 1.0, r * 1.2, Math.hypot(x, y))); }
  return w;
}

// The mountains behind Bogotá are wooded to their tops, without rock or snow: 1 near the city … 0 from 1100 m on. (Their colour: deepWoods in view/shoreGround.js.)
const BOG = CITIES_SA.find(c => c.id === 'bog');
export function cloudForest(lat, lon) {
  if (lat < -7 || lat > 15 || lon > -61 || lon < -83) return 0;
  return 1 - smooth(700 * GROWN, 1100 * GROWN, Math.hypot((lon - BOG.at[1]) * BOG.k, (lat - BOG.at[0]) * M));
}

// The trees on the hills, one at a time: tree(lat, lon, kind, size). Small ones close together, so a hill reads as a wood and not as a lawn with a few giants on it.
const HILL_TREES = { rio: ['tree_rainforest', 'tree_oak', 'tree_rainforest', 'tree_palm', 'tree_oak', 'tree_jungle'], ccs: ['tree_oak', 'tree_rainforest', 'tree_oak', 'tree_palm'], bog: ['tree_oak', 'tree_pine', 'tree_oak', 'tree_eucalyptus', 'tree_pine', 'tree_oak'] };
export function* hillTrees(lat0, lat1, lon0, lon1, random) {
  for (const { c, x0, x1, y0, y1 } of HILLY) {
    const [ax, ay] = xyIn(c, lat0, lon0), [bx, by] = xyIn(c, lat1, lon1), step = 6.5, kinds = HILL_TREES[c.id], X0 = Math.max(x0, ax), X1 = Math.min(x1, bx), Y0 = Math.max(y0, ay), Y1 = Math.min(y1, by);
    for (let x = X0; x < X1; x += step) for (let y = Y0; y < Y1; y += step) {
      const px = x + (random() - 0.5) * step * 1.1, py = y + (random() - 0.5) * step * 1.1, u = random(), v = random(), [la, lo] = geoIn(c, px, py), q = hillAt(la, lo); if (Math.max(q.wood, q.rock) < 0.35) continue;
      const kind = kinds[Math.floor(v * kinds.length)]; yield [la, lo, kind, (kind === 'tree_palm' ? 0.62 : 0.44) + 0.24 * u, q.rock > q.wood ? (q.h < 36 && c.hills[0][0] === 'peak' && Math.hypot(px - c.hills[0][1], py - c.hills[0][2]) < c.hills[0][3] * 1.1 ? 'wood' : 'rock') : c.id === 'ccs' && Math.abs(py) > 60 ? 'ribs' : 'wood', q.h];
    }
  }
}

// ---------- The shore ----------
// The water's edge along a city's guide line, as [x, y, nx, ny] every ~5 m; n points out to sea. height(x, y): the ground.
export function shoreLine(guide, height, step = 5) {
  const P = [];
  for (let i = 1; i < guide.length; i++) { const [ax, ay] = guide[i - 1], [bx, by] = guide[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step)); for (let k = i > 1 ? 1 : 0; k <= n; k++) P.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]); }
  const round = (V, w, times) => { for (let q = 0; q < times; q++) V = V.map((_, i) => { let s = 0, m = 0; for (let j = -w; j <= w; j++) { const v = V[clamp(i + j, 0, V.length - 1)]; s += v; m++; } return s / m; }); return V; };
  const normals = Q => { const a = round(Q.map((_, i) => Q[Math.min(Q.length - 1, i + 1)][1] - Q[Math.max(0, i - 1)][1]), 3, 2), b = round(Q.map((_, i) => Q[Math.max(0, i - 1)][0] - Q[Math.min(Q.length - 1, i + 1)][0]), 3, 2); return a.map((u, i) => { const l = Math.hypot(u, b[i]) || 1; return [u / l, b[i] / l]; }); };
  let N = normals(P);
  const t = round(P.map(([x, y], i) => { const [u, v] = N[i]; for (let s = -52; s <= 60; s += 1.5) if (height(x + u * s, y + v * s) < WATER) return s; return 0; }), 4, 3);
  const E = P.map(([x, y], i) => [x + N[i][0] * t[i], y + N[i][1] * t[i]]); N = normals(E);
  return E.map(([x, y], i) => [x, y, N[i][0], N[i][1]]);
}
// The same line moved `d` metres inland (or out to sea, below 0), without the loops a tight bend would make.
export const inland = (line, d) => line.map(([x, y, u, v]) => [x - u * d, y - v * d]).filter((q, i, A) => !i || (q[0] - A[i - 1][0]) * -line[i][3] + (q[1] - A[i - 1][1]) * line[i][2] > 0.8);
