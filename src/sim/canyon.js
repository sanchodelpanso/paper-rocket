// The canyon country of the American Southwest: a high red plateau with the Grand Canyon cut through it by the Colorado and its side
// rivers, and east of it a low red plain with the buttes and mesas of Monument Valley. The rock lies in level layers, so every wall
// steps back at the same heights: that is what makes the terraces. Heights are metres above R. The mesh is baked with the mountains
// (tools/terrain/bake.mjs): bake again after changing anything here. How it is painted: view/canyonGround.js.
import { PER_DEG } from './size.js';
import { smooth, clamp, noise } from './ridges.js';

const M = PER_DEG, LA = 36.7, LO = -111.4, CL = Math.cos(LA * Math.PI / 180);
const X = lon => (lon - LO) * M * CL, Y = lat => (lat - LA) * M;
const BOX = [34.2, 39.9, -114.8, -107.6];
export const RIM = 49;

// The high plateau (lat, lon), and the red plain east and north of it.
const poly = l => l.map(([a, b]) => [X(b), Y(a)]);
const PLATEAU = poly([[38.0, -113.1], [38.05, -111.75], [37.65, -110.85], [36.9, -110.85], [36.2, -110.85], [35.4, -110.8], [34.65, -111.5], [34.6, -112.9], [35.1, -114.0], [36.4, -114.35], [37.4, -114.0]]);
const PLAIN = poly([[39.2, -111.0], [39.4, -109.4], [38.6, -108.6], [36.4, -108.4], [35.0, -109.2], [34.9, -110.8], [36.6, -111.4], [38.0, -111.6]]);
function inside(P, x, y) {   // metres inside a polygon, negative outside
  let d = 1e9, c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[j], [bx, by] = P[i], ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1), qx = x - ax - t * ex, qy = y - ay - t * ey;
    d = Math.min(d, qx * qx + qy * qy); if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) c = !c;
  }
  return (c ? 1 : -1) * Math.sqrt(d);
}

// Walls, as [metres in from the foot, height]: cliffs with a sloping bench on top of each. The same heights everywhere.
const GORGE = [[0, 0], [2.5, 1], [9, 15], [18, 17.5], [20.2, 28.5], [27, 31.5], [29.2, 41], [33.5, 42.5], [35.2, RIM], [74, RIM + 2]];   // up from the river
const EDGE = [[0, 0], [11, 15], [16, 17.5], [18.2, 28.5], [24, 31.5], [26.2, 41], [30, 42.5], [31.6, RIM], [72, RIM + 2]];            // up from the plain
function wall(P, d, low) {
  if (d <= 0) return low; let i = 1; while (i < P.length - 1 && P[i][0] < d) i++;
  const [a, h] = P[i - 1], [b, k] = P[i], lo = i === 1 ? low : Math.max(low, h), hi = Math.max(low, i === 1 && P === GORGE ? low + k : k); return lo + (hi - lo) * clamp((d - a) / (b - a), 0, 1);
}

// Buttes: lat, lon, half length and half width (m), height, turned by (degrees), and spires beside them [along, across, radius, share of the height].
const BUTTES = [
  [37.06, -110.46, 9, 6, 31, 20, [[13.5, 1.5, 1.9, 0.86]]],     // West Mitten
  [37.12, -109.72, 9, 6, 30, 165, [[13, -1.5, 1.9, 0.84]]],     // East Mitten
  [36.54, -110.06, 10, 8.5, 28, 40, []],                        // Merrick Butte
  [35.98, -110.4, 22, 12, 27, 70, []],                          // Mitchell Mesa
  [36.5, -109.36, 2.6, 2.2, 31, 0, [[6, 1, 1.7, 0.7], [-5, 2, 1.5, 0.55]]],   // the Totem Pole
  [37.62, -109.2, 15, 10, 25, 110, []],
  [35.95, -109.7, 17, 9, 24, 15, [[23, 0, 2.2, 0.8]]],
  [35.42, -110.3, 11, 8, 20, 60, []],
  [35.3, -109.5, 20, 9, 21, 100, []],
  [36.0, -109.1, 8, 6.5, 26, 0, []],
  [38.5, -110.42, 26, 15, 27, 35, []],                          // Island in the Sky
  [38.72, -109.2, 3.4, 2.6, 30, 0, [[6.5, 0, 1.8, 0.8]]],       // Castleton Tower
  [38.05, -109.55, 12, 7, 24, 140, [[16, 2, 1.8, 0.75]]],
  [37.85, -109.0, 18, 10, 22, 20, []],
  [38.95, -110.55, 13, 8, 23, 80, []],
].map(([la, lo, a, b, h, turn, spires]) => { const t = turn * Math.PI / 180; return { x: X(lo), y: Y(la), a, b, h, c: Math.cos(t), s: Math.sin(t), spires, reach: Math.max(a, b) + h * 0.5 + 5, seed: Math.round(-lo * 100) }; });
const NECK = { x: X(-108.78), y: Y(36.72), h: 34 };             // Shiprock, the dark neck of a dead volcano

const _o = { k: 0, high: 0, h: -99 };
// The canyon country at a place: { k: how much it belongs to it (0..1), high: how much it is the high plateau, h: the height of its rock, −99
// for none }. ground: the plain land there, iw: the river or lake near it (inland.js: d, level) or null. The answer is reused.
export function canyonAt(lat, lon, ground, iw) {
  _o.k = _o.high = 0; _o.h = -99; if (lat < BOX[0] || lat > BOX[1] || lon < BOX[2] || lon > BOX[3]) return _o;
  const x = X(lon), y = Y(lat), n1 = noise(x / 62, y / 62, 5), n2 = noise(x / 21, y / 21, 6), n3 = noise(x / 8, y / 8, 7);
  const e = inside(PLATEAU, x, y) + 20 * n1 + 7 * n2 + 1.2 * n3, p = inside(PLAIN, x, y) + 26 * n1 + 9 * n2;
  _o.high = smooth(-6, 8, e); _o.k = Math.max(_o.high, smooth(-34, 18, e), smooth(-40, 16, p)); if (_o.k <= 0) return _o;
  if (e > 0) {
    let h = wall(EDGE, e, ground), d = iw ? iw.d : 84;
    if (d < 84) {
      const far = smooth(3, 22, d), side = Math.abs(noise(x / 92, y / 92, 9)) * 62 + 10 + 0.42 * d;    // side canyons run in along the zero lines of a noise, their floors rising away from the river
      d += far * (13 * noise(x / 40, y / 40, 15) + 6 * noise(x / 16, y / 16, 16) + 1.2 * n3); if (d > 11) d = Math.min(d, Math.max(11, side));
      h = Math.min(h, wall(GORGE, d, iw.level + 0.4));
    }
    _o.h = h + (h > 14 ? 0.5 * n3 + 0.5 * n2 : 0);
  }
  if (p > -40 && e < 30) for (const B of BUTTES) {
    const dx = x - B.x, dy = y - B.y; if (dx * dx + dy * dy > B.reach * B.reach) continue;
    const u = dx * B.c + dy * B.s, v = dy * B.c - dx * B.s, w = 1.6 * noise(x / 6.5, y / 6.5, B.seed) + 1.1 * noise(x / 3.2, y / 3.2, B.seed + 1);
    let r = (Math.hypot(u / B.a, v / B.b) - 1) * Math.min(B.a, B.b) * (B.a > 1.5 * B.b ? 1.25 : 1) + w * Math.min(1, B.b / 5), top = B.h, foot = 0.38 * B.h, h = r < 0 ? foot + (top - foot) * clamp(-r / 1.7, 0, 1) : foot * Math.pow(Math.max(0, 1 - r / (foot * 1.35)), 1.3);
    for (const [a, b, q, k] of B.spires) { const s = Math.hypot(u - a, v - b) - q + w * 0.25, t = top * k; h = Math.max(h, s < 0 ? foot + (t - foot) * clamp(-s / 1.3, 0, 1) : foot - s * 0.95); }
    if (h > 0) _o.h = Math.max(_o.h, ground + h + (r < -1.7 ? 0.6 * n3 : 0));
  }
  const q = Math.hypot(x - NECK.x, y - NECK.y); if (q < 40) {   // sharp fins round a dark spike
    const a = Math.atan2(y - NECK.y, x - NECK.x), f = Math.abs(noise(a * 2.2 + 9, q / 14, 44)), h = NECK.h * Math.max(0, 1 - q / (9 + 8 * f)) + 9 * Math.max(0, 1 - q / 30) + 3 * n3; if (h > 0.5) _o.h = Math.max(_o.h, ground + h);
  }
  return _o;
}
export const isNeck = (lat, lon) => Math.hypot(X(lon) - NECK.x, Y(lat) - NECK.y) < 24;
