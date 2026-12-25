// Orbits: what an ellipse the ship is on, and where its path leads with the Earth and the Moon both pulling.
// Everything here is in the inertial, Earth-centred "space" frame of celestial.js.
import { GM_EARTH, MOON, OMEGA, moonSpace } from './celestial.js';
import { R, smooth } from './planet.js';
import { AIR } from './size.js';
import { add, sub, mul, mad, dot, cross, len, unit } from './vec.js';

export { GM_EARTH };
export const GM_MOON = MOON.gm;
// Where the air ends, how high a ship circles low round the Earth, just above it, and the air itself: the same as in
// physics3d.js (which brings the whole physics engine along, so nobody here loads it).
export const SPACE = 1000 * AIR, LOW_ORBIT = SPACE + 500;
export const density = alt => 1.225 * Math.exp(-Math.max(alt, 0) / (420 * AIR)) * (1 - smooth(800 * AIR, SPACE, alt));

// Gravity at r: the Earth, plus the Moon (its pull minus the pull it gives the Earth's centre, which our frame rides on).
const _m = [0, 0, 0]; let _mt = NaN;
export function gravity(r, t, out = [0, 0, 0]) {
  if (t !== _mt) { moonSpace(t, _m); _mt = t; }
  const d = len(r), k = -GM_EARTH / (d * d * d), x = _m[0] - r[0], y = _m[1] - r[1], z = _m[2] - r[2], l = Math.hypot(x, y, z), a = GM_MOON / (l * l * l), ml = Math.hypot(_m[0], _m[1], _m[2]), b = GM_MOON / (ml * ml * ml);
  out[0] = r[0] * k + x * a - _m[0] * b; out[1] = r[1] * k + y * a - _m[1] * b; out[2] = r[2] * k + z * a - _m[2] * b; return out;
}

// The Earth's bulge: on the real, slightly flattened Earth a plumb line hangs straight although the planet turns. This adds
// the same small sideways pull near the ground (as frameAccel in celestial.js does for the plane), gone where the air ends.
export function bulge(r, g) {
  const d = len(r), h = d - R; if (h > SPACE) return g; const k = Math.min(1, (SPACE - h) / (400 * AIR)), w = OMEGA * OMEGA * R / d * k * k * (3 - 2 * k), x = r[0], y = r[1], z = r[2], c = (x * x + y * y) / (d * d);   // minus the level part of ω²·(x, y, 0)
  g[0] -= w * (x - c * x); g[1] -= w * (y - c * y); g[2] += w * c * z; return g;
}

// The ellipse (or hyperbola) through r with velocity v around a body of strength gm.
//   rp, ra: lowest and highest distance from the centre · T: one lap · toPe, toAp: seconds until the next low / high point
export function elements(r, v, gm = GM_EARTH) {
  const R = len(r), V2 = dot(v, v), h = cross(r, v), H = len(h), E = V2 / 2 - gm / R, a = -gm / (2 * E);
  const ev = sub(mul(cross(v, h), 1 / gm), mul(r, 1 / R)), e = len(ev), rp = H * H / gm / (1 + e), ra = e < 1 ? a * (1 + e) : Infinity;
  const n = H > 1e-9 ? mul(h, 1 / H) : [0, 0, 1], px = e > 1e-6 ? mul(ev, 1 / e) : unit(r), py = cross(n, px), nu = Math.atan2(dot(r, py), dot(r, px));
  let T = Infinity, toPe = Infinity, toAp = Infinity;
  if (e < 1) {
    const N = Math.sqrt(gm / (a * a * a)), EA = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2)), M = EA - e * Math.sin(EA); T = 2 * Math.PI / N;
    toPe = ((-M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / N; toAp = ((Math.PI - M) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) / N;
  } else if (nu < 0) { const A = -a, N = Math.sqrt(gm / (A * A * A)), F = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2)); toPe = -(e * Math.sinh(F) - F) / N; }
  return { a, e, rp, ra, T, nu, toPe, toAp, n, px, py, H, E, p: H * H / gm };
}
// Point on the ellipse at true anomaly nu.
export const pointAt = (el, nu) => { const r = el.p / (1 + el.e * Math.cos(nu)); return add(mul(el.px, r * Math.cos(nu)), mul(el.py, r * Math.sin(nu))); };

// One RK4 step of free fall; push: extra acceleration (fn of r, v, t) or null.
const A = [0, 0, 0];
export function rk4(r, v, t, h, push = null) {
  const f = (p, q, s) => { gravity(p, s, A); const o = [A[0], A[1], A[2]]; if (push) { const u = push(p, q, s); o[0] += u[0]; o[1] += u[1]; o[2] += u[2]; } return o; };
  const a1 = f(r, v, t), v2 = mad(v, a1, h / 2), a2 = f(mad(r, v, h / 2), v2, t + h / 2), v3 = mad(v, a2, h / 2), a3 = f(mad(r, v2, h / 2), v3, t + h / 2), v4 = mad(v, a3, h), a4 = f(mad(r, v3, h), v4, t + h);
  return [[0, 1, 2].map(i => r[i] + h / 6 * (v[i] + 2 * v2[i] + 2 * v3[i] + v4[i])), [0, 1, 2].map(i => v[i] + h / 6 * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i]))];
}
// A time step that suits the place: fine near a world, coarse out in the empty space between them.
export const stepAt = (r, t, k = 0.02) => { moonSpace(t, _m); _mt = t; const d = len(r), m = Math.hypot(r[0] - _m[0], r[1] - _m[1], r[2] - _m[2]); return Math.max(0.05, k * Math.min(Math.sqrt(d * d * d / GM_EARTH), Math.sqrt(m * m * m / GM_MOON) || 1e9)); };

// Fly the path ahead with both worlds pulling. Stops at the ground, at the Moon, or after dur seconds.
// Returns { pts: [[x, y, z, t]…], hit: 'earth' | 'moon' | null, moon: { d, t, r, v } (closest pass), low: lowest distance to
// the Earth after leaving, near: where it comes within 4.5 km of the Moon, end: { r, v, t } }
export function predict(r, v, t, dur, { every = 1, k = 0.03, ground = R, moonGround = 1600, stopMoon = true, max = 1400 } = {}) {
  const pts = [[...r, t]], end = t + dur; let moon = { d: Infinity, t, r: null, v: null }, low = { d: Infinity, t }, hit = null, i = 0, near = null; const mp = [0, 0, 0], mv = [0, 0, 0];
  while (t < end && i++ < max) {
    const h = Math.min(stepAt(r, t, k), end - t + 1e-6); [r, v] = rk4(r, v, t, h); t += h; if (i % every === 0) pts.push([...r, t]);
    moonSpace(t, mp, mv); const q = sub(r, mp), d = len(q), e = len(r); if (d < moon.d) moon = { d, t, r: q, v: sub(v, mv) }; if (e < low.d) low = { d: e, t }; if (!near && d < 0.75 * MOON.hill) near = { d, t, r: q, v: sub(v, mv) };
    if (e < ground) { hit = 'earth'; break; } if (d < moonGround && stopMoon) { hit = 'moon'; break; }
  }
  pts.push([...r, t]); return { pts, hit, moon, low, near, end: { r, v, t } };
}
