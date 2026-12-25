// The Sun, the Earth and the Moon: one clock, real orbital mechanics, scaled to the toy planet.
//
// Scale (decided Dec 2026): the Earth is 12 km in radius and spins once every 24 minutes (1 real minute = 1 game
// hour). The Moon is 1.6 km in radius, 50 km away, with 1/6 of the Earth's surface gravity, and goes round in ~31 min.
// A year is 365.25 days (146 real hours), with the real 23.44° tilt, so the seasons are set by the date.
//
// Frames. The game world is fixed to the Earth (home field at +Y, see planet.js), so it turns with the planet:
// the Sun and the Moon move across it, and anything moving in it feels the Coriolis force. Inertial ("space")
// coordinates are Earth-centred with z along the spin axis (north) and x toward the March equinox.
//
// Bodies are on rails: the Earth's spin and orbit and the Moon's Kepler orbit are closed-form functions of time, so
// they never drift and time warp is exact. Vehicles are integrated with the forces from frameAccel(): the Earth's
// gravity is applied by the vehicle (radial, G0·(R/r)²); this adds the Moon's pull, the Sun's tide and the
// spin's centrifugal and Coriolis forces.
import { R, G0, D2R, HOME, GEO_BASIS } from './planet.js';

// ---------- Constants ----------
export const DAY = 24 * 60;                        // solar day, s (noon to noon)
export const YEAR = 365.25 * DAY;                  // s
export const SIDEREAL_DAY = 1 / (1 / DAY + 1 / YEAR);
export const OMEGA = 2 * Math.PI / SIDEREAL_DAY;   // Earth's spin, rad/s (4.375e-3)
export const TILT = 23.44 * D2R;
export const GM_EARTH = G0 * R * R;                // 1.41e9 m³/s²

export const MOON = {
  radius: 1600,
  a: 50000,                         // semi-major axis, m
  e: 0.0549,
  i: 5.145 * D2R,                   // to the ecliptic
  node: 125 * D2R,                  // ascending node (fixed: the real 18.6-year regression is far too slow to see)
  peri: 318 * D2R,                  // argument of perigee
  gm: 1.62 * 1600 * 1600,           // surface gravity 1.62 m/s² → 4.15e6 m³/s² (Earth/192)
};
MOON.n = Math.sqrt((GM_EARTH + MOON.gm) / MOON.a ** 3);   // mean motion, rad/s
MOON.period = 2 * Math.PI / MOON.n;                       // ~1870 s

MOON.hill = MOON.a * Math.cbrt(MOON.gm / (3 * GM_EARTH));  // ~4960 m: farther from its middle than this the Earth pulls a ship away. How near counts as "at the Moon" hangs on it

export const SUN = { angularRadius: 1.7 * D2R };          // drawn size; a little smaller than the Moon's 1.75–1.95°
const N_SUN = 2 * Math.PI / YEAR;                         // the Earth's orbital rate (sets the Sun's tide)

// ---------- Clock ----------
// t = 0 is local midnight at the home field on day 355 (21 December, the southern summer solstice).
const EPOCH_DAY = 355;
const LAMBDA0 = 270 * D2R;          // Sun's ecliptic longitude at the epoch (December solstice)
const raOf = lambda => Math.atan2(Math.sin(lambda) * Math.cos(TILT), Math.cos(lambda));
// Earth rotation angle at t = 0, chosen so the Sun's hour angle at home is 180° (local midnight).
const THETA0 = Math.PI - HOME.lon * D2R + raOf(LAMBDA0);

export const space = {
  t: 15 / 24 * DAY,                 // game seconds since the epoch; starts at 15:00 at home
  advance(dt) { this.t += dt; },
};

const wrap24 = h => ((h % 24) + 24) % 24;
export const tOfClock = (day, hours) => ((((day - EPOCH_DAY) % 365) + 365) % 365 + hours / 24) * DAY;
export const dayOfYear = t => ((Math.floor(t / DAY) + EPOCH_DAY - 1) % 365 + 365) % 365 + 1;
export const clockText = h => { const m = Math.round(wrap24(h) * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

// ---------- Frames ----------
export const earthAngle = t => THETA0 + OMEGA * t;   // angle of longitude 0 from the equinox direction

// Earth-fixed geographic axes (x: lon 0, z: north) → game world, and back (GEO_BASIS rows: world → geo).
export function worldOfGeo(g, out = [0, 0, 0]) {
  const B = GEO_BASIS;
  out[0] = B[0] * g[0] + B[3] * g[1] + B[6] * g[2];
  out[1] = B[1] * g[0] + B[4] * g[1] + B[7] * g[2];
  out[2] = B[2] * g[0] + B[5] * g[1] + B[8] * g[2];
  return out;
}
export function geoOfWorld(w, out = [0, 0, 0]) {
  const B = GEO_BASIS;
  out[0] = B[0] * w[0] + B[1] * w[1] + B[2] * w[2];
  out[1] = B[3] * w[0] + B[4] * w[1] + B[5] * w[2];
  out[2] = B[6] * w[0] + B[7] * w[1] + B[8] * w[2];
  return out;
}
// Inertial → world at time t (rotate by −θ about the spin axis, then into the game's axes).
export function worldOfSpace(v, t, out = [0, 0, 0]) {
  const th = earthAngle(t), c = Math.cos(th), s = Math.sin(th);
  return worldOfGeo([c * v[0] + s * v[1], -s * v[0] + c * v[1], v[2]], out);
}
export function spaceOfWorld(w, t, out = [0, 0, 0]) {
  const g = geoOfWorld(w), th = earthAngle(t), c = Math.cos(th), s = Math.sin(th);
  out[0] = c * g[0] - s * g[1]; out[1] = s * g[0] + c * g[1]; out[2] = g[2];
  return out;
}
// The spin axis in world coordinates (north), and the spin vector ω.
export const AXIS = worldOfGeo([0, 0, 1]);
export const OMEGA_VEC = AXIS.map(x => x * OMEGA);

// ---------- The Sun ----------
export const sunLongitude = t => LAMBDA0 + N_SUN * t;
export function sunSpace(t, out = [0, 0, 0]) {
  const l = sunLongitude(t);
  out[0] = Math.cos(l); out[1] = Math.sin(l) * Math.cos(TILT); out[2] = Math.sin(l) * Math.sin(TILT);
  return out;
}
export const sunDir = (t, out = [0, 0, 0]) => worldOfSpace(sunSpace(t), t, out);   // unit, toward the Sun

// Solar time at a longitude (hours, 12 = the Sun highest there), from the real geometry.
export function solarHours(lon, t) {
  const l = sunLongitude(t), ha = earthAngle(t) + lon * D2R - raOf(l);
  return wrap24(12 + ha / (2 * Math.PI) * 24);
}
export const homeHours = t => solarHours(HOME.lon, t);

// Height of the Sun above the horizon at a place, degrees.
export function sunElevation(lat, lon, t) {
  const s = sunSpace(t), dec = Math.asin(s[2]), ha = (solarHours(lon, t) - 12) / 24 * 2 * Math.PI, a = lat * D2R;
  return Math.asin(Math.sin(a) * Math.sin(dec) + Math.cos(a) * Math.cos(dec) * Math.cos(ha)) / D2R;
}

// ---------- The Moon ----------
// Mean anomaly at the epoch: chosen so that on the first afternoon a fat crescent Moon (~90° from the Sun, first
// quarter) hangs in the eastern sky.
const M0 = (() => {
  const tShow = 15 / 24 * DAY, lambdaWant = sunLongitude(tShow) + 90 * D2R;
  return lambdaWant - MOON.node - MOON.peri - MOON.n * tShow;
})();

function kepler(M, e) {
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 6; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}
// Position (and velocity) in the orbital plane → ecliptic → equatorial (inertial).
function orbitToSpace(x, y, out) {
  const cO = Math.cos(MOON.node), sO = Math.sin(MOON.node), ci = Math.cos(MOON.i), si = Math.sin(MOON.i);
  const cw = Math.cos(MOON.peri), sw = Math.sin(MOON.peri);
  const x1 = cw * x - sw * y, y1 = sw * x + cw * y;          // argument of perigee
  const x2 = x1, y2 = ci * y1, z2 = si * y1;                  // inclination
  const ex = cO * x2 - sO * y2, ey = sO * x2 + cO * y2, ez = z2;   // node → ecliptic
  out[0] = ex; out[1] = Math.cos(TILT) * ey - Math.sin(TILT) * ez; out[2] = Math.sin(TILT) * ey + Math.cos(TILT) * ez;
  return out;
}
export function moonSpace(t, pos = [0, 0, 0], vel = null) {
  const { a, e, n } = MOON, E = kepler(M0 + n * t, e), cE = Math.cos(E), sE = Math.sin(E), b = a * Math.sqrt(1 - e * e);
  orbitToSpace(a * (cE - e), b * sE, pos);
  if (vel) { const Ed = n / (1 - e * cE); orbitToSpace(-a * sE * Ed, b * cE * Ed, vel); }
  return pos;
}
export const moonPos = (t, out = [0, 0, 0]) => worldOfSpace(moonSpace(t), t, out);   // world position, m

// Moon's own axes in the world (it always shows the Earth the same face): f toward the Earth, n the orbit normal.
export function moonFrame(t) {
  const p = [0, 0, 0], v = [0, 0, 0]; moonSpace(t, p, v);
  const nrm = [p[1] * v[2] - p[2] * v[1], p[2] * v[0] - p[0] * v[2], p[0] * v[1] - p[1] * v[0]];
  const unit = q => { const l = Math.hypot(q[0], q[1], q[2]); return q.map(x => x / l); };
  const f = unit(p.map(x => -x)), nn = unit(nrm), side = [nn[1] * f[2] - nn[2] * f[1], nn[2] * f[0] - nn[0] * f[2], nn[0] * f[1] - nn[1] * f[0]];
  return { toEarth: worldOfSpace(f, t), north: worldOfSpace(nn, t), side: worldOfSpace(side, t) };
}

// ---------- Forces on a vehicle (world frame, which spins with the Earth) ----------
// Everything except the Earth's central pull (the vehicle applies that itself), as an acceleration:
//  - the Moon: its pull minus the pull it gives the Earth's centre (the frame rides with the Earth);
//  - the Sun's tide: n²·(3(s·p)s − p) (its pull on the Earth's centre cancels; n is the Earth's orbital rate);
//  - centrifugal −ω×(ω×p) and Coriolis −2ω×v;
//  - the equilibrium shape: a real spinning planet bulges until the ground is level for gravity + spin together.
//    Ours is a sphere, so the matching field correction cancels the sideways part of the centrifugal force at the
//    surface and fades as (R/r)⁴ above it, like the real J2 term. Without it parked planes would roll toward
//    the equator.
const _m = [0, 0, 0], _s = [0, 0, 0];
let _mt = NaN;
export function frameAccel(p, v, t = space.t, out = [0, 0, 0]) {
  if (t !== _mt) { moonPos(t, _m); sunDir(t, _s); _mt = t; }
  const px = p.x ?? p[0], py = p.y ?? p[1], pz = p.z ?? p[2];
  const vx = v.x ?? v[0], vy = v.y ?? v[1], vz = v.z ?? v[2];
  let ax = 0, ay = 0, az = 0;

  // Moon (direct + indirect)
  const dx = _m[0] - px, dy = _m[1] - py, dz = _m[2] - pz, d3 = Math.hypot(dx, dy, dz) ** 3, m3 = Math.hypot(_m[0], _m[1], _m[2]) ** 3;
  ax += MOON.gm * (dx / d3 - _m[0] / m3); ay += MOON.gm * (dy / d3 - _m[1] / m3); az += MOON.gm * (dz / d3 - _m[2] / m3);

  // Sun's tide
  const sp = _s[0] * px + _s[1] * py + _s[2] * pz, n2 = N_SUN * N_SUN;
  ax += n2 * (3 * sp * _s[0] - px); ay += n2 * (3 * sp * _s[1] - py); az += n2 * (3 * sp * _s[2] - pz);

  // Centrifugal: ω²·(p − (p·k)k), k the spin axis
  const k = AXIS, w2 = OMEGA * OMEGA, pk = px * k[0] + py * k[1] + pz * k[2];
  const cx = w2 * (px - pk * k[0]), cy = w2 * (py - pk * k[1]), cz = w2 * (pz - pk * k[2]);
  ax += cx; ay += cy; az += cz;

  // Equilibrium-shape correction: minus the sideways (horizontal) part of the centrifugal force at the surface
  // below p, fading as (R/r)⁴.
  const r = Math.hypot(px, py, pz) || 1, ux = px / r, uy = py / r, uz = pz / r;
  const sx = cx * R / r, sy = cy * R / r, sz = cz * R / r, su = sx * ux + sy * uy + sz * uz, f4 = (R / r) ** 4;
  ax -= (sx - su * ux) * f4; ay -= (sy - su * uy) * f4; az -= (sz - su * uz) * f4;

  // Coriolis: −2 ω×v
  const W = OMEGA_VEC;
  ax -= 2 * (W[1] * vz - W[2] * vy); ay -= 2 * (W[2] * vx - W[0] * vz); az -= 2 * (W[0] * vy - W[1] * vx);

  out[0] = ax; out[1] = ay; out[2] = az;
  return out;
}

// Fraction of the Sun's disc hidden by the Moon, seen from a world position (0 none, up to 1 total).
export function eclipseAt(p, t = space.t) {
  const m = moonPos(t), s = sunDir(t);
  const d = [m[0] - p[0], m[1] - p[1], m[2] - p[2]], dl = Math.hypot(d[0], d[1], d[2]);
  const rm = Math.asin(Math.min(1, MOON.radius / dl)), rs = SUN.angularRadius;
  const g = Math.acos(Math.max(-1, Math.min(1, (d[0] * s[0] + d[1] * s[1] + d[2] * s[2]) / dl)));
  if (g >= rs + rm) return 0;
  const k = Math.min(1, (rs + rm - g) / (2 * rs));
  return Math.min(k * k * (3 - 2 * k), (rm / rs) ** 2);
}
