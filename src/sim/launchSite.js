// The launch site: flat ground by the Atlantic, 130 m east of the home strip, with open sea to the east. Rockets lean out
// over the water. Towns, roads, fields and trees keep out of `clear` metres around it (nearLaunch).
import { dirOfGeo, heightDir, R } from './planet.js';
import { meshHeightCache } from './tiles.js';

export const LAUNCH = { lat: -35.777, lon: -57.793, clear: 62, bearing: 90, deck: 4 };   // deck: the rocket stands 4 m above the ground
LAUNCH.dir = dirOfGeo(LAUNCH.lat, LAUNCH.lon);
// Closer than `clear` + pad metres to the pad? d: unit vector [x, y, z] or { x, y, z }.
export function nearLaunch(d, pad = 0) { const x = d.x ?? d[0], y = d.y ?? d[1], z = d.z ?? d[2], u = LAUNCH.dir; return Math.acos(Math.min(1, x * u[0] + y * u[1] + z * u[2])) * R < LAUNCH.clear + pad; }
// The height of what a rocket can stand on: the ground as it is drawn, and the concrete mound of the pad (deck 3 m up, its
// flame trench counts as filled). d: unit vector [x, y, z].
let drawn = null, base = null;
export function standing(d) {
  drawn ||= meshHeightCache(); const h = drawn(d[0], d[1], d[2]), u = LAUNCH.dir, c = d[0] * u[0] + d[1] * u[1] + d[2] * u[2]; if (c < 0.999996) return h;
  base ??= heightDir(u[0], u[1], u[2]); const r = Math.acos(Math.min(1, c)) * R; return r > 15.4 ? h : Math.max(h, base + 3 - Math.max(0, r - 11.9) * 0.87);
}
// A light breeze round the buildings carries a rocket under its parachute past them, so nobody lands inside the hall.
// x: metres east of the pad, z: metres south → [east, south] in m/s
const BUILT = [[-7.5, 0, 15], [-43, -28, 30], [-38, 37, 17], [24, -27, 23], [41, -20, 16], [-56, 1, 17], [-23, 17, 9], [27, 15, 9], [-14, -25, 9], [40, -8, 9]];
export function breeze(x, z) { let a = 0, b = 0; for (const [X, Z, r] of BUILT) { const dx = x - X, dz = z - Z, d = Math.hypot(dx, dz) || 1; if (d < r) { const k = 7.5 * (1 - d / r) ** 0.6 / d; a += dx * k; b += dz * k; } } return [a, b]; }
