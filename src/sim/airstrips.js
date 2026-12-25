// The jet journey's landing strips, for everything that is put into the world: towns, highways, farms, trees and ships keep off them and out of the way of a plane that comes down or climbs away (4° slope).
// The strips themselves are in game/trips/places.js (STOPS), and `npm run settle` says so when a line here differs from them: then change it here and settle again.
// [name in STOPS, lat, lon, bearing, length, width, land]: a strip on land keeps the whole 700 m before and behind it free of towns and roads, the floating ones only of what is too tall.
import { R, dirOfGeo } from './planet.js';

export const AIRSTRIPS = [
  ['sf', 36.43, -123.8, 330, 420, 34], ['ny', 40.2, -69.87, 80, 420, 34], ['lon', 50.07, -2, 100, 420, 34], ['bcn', 41, 3.4, 240, 340, 30], ['tos', 70.55, 19.66, 60, 420, 34],
  ['kili', -5.2, 36.6, 60, 440, 30, true], ['syd', -33.9, 152.9, 207, 420, 34], ['ei', -25.6, -110.3, 60, 420, 34],
];
const APRON = 26, REACH = 700, RISE = Math.tan(4 * Math.PI / 180), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
export const LANES = AIRSTRIPS.map(([id, lat, lon, to, length, width, land]) => {
  const c = dirOfGeo(lat, lon), flat = q => norm(q.map((x, i) => x - c[i] * dot(q, c))), n = flat(dirOfGeo(lat + 0.5, lon)), e = flat(dirOfGeo(lat, lon + 0.5)), a = to * Math.PI / 180;
  return { id, c, along: n.map((x, i) => x * Math.cos(a) + e[i] * Math.sin(a)), across: n.map((x, i) => -x * Math.sin(a) + e[i] * Math.cos(a)), half: length / 2, wide: width / 2 + APRON, land: !!land };
});
const FAR = Math.cos((440 / 2 + REACH + 120) / R);
// Would something `height` metres tall and `radius` metres round stand in the way of a strip? d: unit vector [x, y, z] or { x, y, z }.
export function onLane(d, radius = 0, height = 12) {
  const p = [d.x ?? d[0], d.y ?? d[1], d.z ?? d[2]];
  for (const L of LANES) {
    if (dot(p, L.c) < FAR) continue; const s = Math.max(0, Math.abs(dot(p, L.along)) * R - L.half - radius), w = Math.abs(dot(p, L.across)) * R - radius;
    if (s < REACH && w < L.wide + 0.03 * s && (L.land || s < 40 || height > s * RISE - 3)) return true;
  }
  return false;
}
// Circles [direction, radius] in which no tree grows: along each strip, and as far out as a tall tree (15 m) would reach into the slope; on land all the way.
export const laneCircles = () => LANES.flatMap(L => { const out = [], end = L.half + (L.land ? REACH : 260); for (let s = -end; s <= end; s += 24) out.push([norm(L.c.map((x, i) => x + L.along[i] * s / R)), L.wide + 2]); return out; });
