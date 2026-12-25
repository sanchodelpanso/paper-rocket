// Coming home through the air: where a capsule lands if it goes on like this, and where to brake so that it lands in the sea.
import { R, WATER, heightDir } from './planet.js';
import { AIR } from './size.js';
import { SPACE, bulge, elements, gravity, rk4 } from './orbit.js';
import { density, spin, CHUTES } from './rocket.js';
import { worldOfSpace } from './celestial.js';
import { drift } from './transfer.js';
import { add, cross, dot, len, mad, mul, sub, unit } from './vec.js';

export const CAPSULE = { m: 420, cda: 4.67 };
// Falls through the air with its parachutes. Returns { pts, ts (path, space frame), hit: seconds until it is down (null: it skips out
// again), dir: where, as a world direction, sea, low: lowest height (m), out: it left the air again }
export function comeDown(r, v, t, { m = CAPSULE.m, cda = CAPSULE.cda, dur = 700 } = {}) {
  let T = 0, low = Infinity, n = 0, been = false, small = 0, main = 0; const pts = [r], ts = [0];
  while (T < dur) {
    const alt = len(r) - R; if (alt > SPACE + 120) { [r, v] = rk4(r, v, t + T, 1); T += 1; low = Math.min(low, len(r) - R); if (++n % 3 === 0) { pts.push(r); ts.push(T); } if (been && dot(v, r) > 0) return { pts, ts, hit: null, low, out: true, r, v, T }; continue; }
    const rho = density(alt), h = alt > SPACE ? 0.1 : 0.05, a = bulge(r, gravity(r, t + T)); if (rho > 0) { been = true; const w = sub(v, spin(r)), l = len(w); if (alt < 250 && l < CHUTES.small.max) small = Math.min(1, small + h / 0.9); if (alt < 85 && l < CHUTES.main.max) main = Math.min(1, main + h / 2.2); const k = Math.min(0.5 * rho * l * (cda + CHUTES.small.cda * small * small + CHUTES.main.cda * main * main) / m, 6); for (let i = 0; i < 3; i++) a[i] -= w[i] * k; }
    r = mad(mad(r, v, h), a, h * h / 2); v = mad(v, a, h); T += h; low = Math.min(low, alt); if (++n % 14 === 0) { pts.push(r); ts.push(T); }
    if (alt < 260) { const d = worldOfSpace(unit(r), t + T), g = Math.max(WATER, heightDir(...d)); if (alt < g + 1) { pts.push(r); ts.push(T); return { pts, ts, hit: T, dir: d, sea: heightDir(...d) < WATER, low: 0, v: len(sub(v, spin(r))) }; } } else if (alt < 0) break;
  }
  return { pts, ts, hit: null, low, out: false, r, v, T };
}
// Speed to take away (m/s) so that the lowest point of the path comes down to `low` metres above the ground.
export function brakeTo(r, v, low = 600 * AIR) { let a = 0, b = 40; for (let i = 0; i < 30; i++) { const d = (a + b) / 2; if (elements(r, mad(v, unit(v), -d)).rp - R > low) a = d; else b = d; } return (a + b) / 2; }
// Is this place open sea, with water all around it for `away` metres?
export function openSea(d, away = 260) { const e = unit(cross([0.13, 0.2, 0.97], d)), n = cross(d, e); for (const q of [0, 0.5, 1]) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, p = unit(add(d, add(mul(e, Math.cos(a) * away * q / R), mul(n, Math.sin(a) * away * q / R)))); if (heightDir(...p) > WATER - 1.2) return false; } return true; }
// From an orbit: the next moment (seconds from now, at least `from`) where braking leads to a splash in the open sea.
export function pickSea(r, v, t, { from = 40, lap = 300, low = 600 * AIR, step = 5 } = {}) {
  let q = drift(r, v, t, from), w = from; for (; w < from + lap; w += step) { const dv = brakeTo(q[0], q[1], low), c = comeDown(q[0], mad(q[1], unit(q[1]), -dv), q[2]); if (c.hit && openSea(c.dir)) return { wait: w, at: t + w, dv, dir: c.dir, fall: c.hit, r: q[0] }; q = drift(q[0], q[1], q[2], step); } return null;
}
