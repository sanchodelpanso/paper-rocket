// Two things falling round the Earth side by side. Seen from the one in front, the big fall cancels out and only the small
// speeds between them are left: no air, no weight, nothing slows down by itself. Used for the last few hundred metres of a
// meeting (Mission 9: the stray satellite, Mission 13: the asteroid).
//   D = { t0, u0, e0, rad, w } the round orbit of the target · x (m ahead of it), y (m above it), vx, vy
//       a: where the nose points, radians from "ahead" toward "up" · wa: how fast it turns · fuel 0..1 · dv: speed in a full tank (m/s) · acc (m/s²)
import { add, cross, mul, unit } from './vec.js';
import { clamp } from './planet.js';

export const wrap = a => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
// Start a meeting: the target's place and speed in space at time t.
export function meeting(r, v, t, more = {}) { const u0 = unit(r), n = unit(cross(r, v)), e0 = cross(n, u0), rad = Math.hypot(...r); return { t0: t, u0, e0, rad, w: Math.hypot(...v) / rad, x: 0, y: 0, vx: 0, vy: 0, a: 0, wa: 0, fuel: 1, dv: 50, acc: 1.6, push: 0, used: 0, ...more }; }
// Which way is up and which way is ahead at time t (space axes).
export function axes(D, t) { const q = D.w * (t - D.t0), c = Math.cos(q), s = Math.sin(q); return { up: add(mul(D.u0, c), mul(D.e0, s)), ahead: add(mul(D.u0, -s), mul(D.e0, c)) }; }
// The place of something x ahead, y above and z to the camera's side of the target.
export function spot(D, t, x, y, z = 0) { const { up, ahead } = axes(D, t), side = cross(ahead, up); return add(add(mul(up, D.rad + y), mul(ahead, x)), mul(side, z)); }
export const dist = D => Math.hypot(D.x, D.y);
export const pace = D => Math.hypot(D.vx, D.vy);
export const closing = D => { const d = dist(D); return d > 0.01 ? -(D.x * D.vx + D.y * D.vy) / d : 0; };   // + is coming closer
export const stopIn = D => pace(D) ** 2 / (2 * D.acc);   // metres it takes to stop

// One step. turn: -1 (left) … 1 (right) from the keys · want: angle the helper turns to, or null · push: engine on?
export function step(D, h, { push = false, turn = 0, want = null, assist = true, rate = 1.5 }) {
  let w; if (turn) w = -turn * rate; else if (want !== null) { const e = wrap(want - D.a); w = clamp(e * 3.2, -rate * 1.15, rate * 1.15); } else w = assist ? 0 : D.wa;
  D.wa += clamp(w - D.wa, -h * 5, h * 5); D.a = wrap(D.a + D.wa * h); D.push = push && D.fuel > 0 ? 1 : 0;
  if (D.push) { D.vx += Math.cos(D.a) * D.acc * h; D.vy += Math.sin(D.a) * D.acc * h; const f = Math.min(D.fuel, D.acc * h / D.dv); D.fuel -= f; D.used += f; } D.x += D.vx * h; D.y += D.vy * h; return D;
}
// Bounce off something at (x, y) that moves with (vx, vy); r: how close the middles may come. Returns how hard it was (m/s), or 0.
export function bump(D, x, y, r, vx = 0, vy = 0) {
  const dx = D.x - x, dy = D.y - y, d = Math.hypot(dx, dy) || 1e-6; if (d >= r) return 0; const nx = dx / d, ny = dy / d, vn = (D.vx - vx) * nx + (D.vy - vy) * ny; D.x = x + nx * r; D.y = y + ny * r; if (vn >= 0) return 0; const hit = Math.hypot(D.vx - vx, D.vy - vy); D.vx -= nx * vn * 1.35; D.vy -= ny * vn * 1.35; return Math.max(hit, 0.01);
}
// Put the ship into the rocket's own state (space axes), so that pictures, sounds and gauges work as in any flight.
export function put(k, D, t) {
  const s = k.s, { up, ahead } = axes(D, t); s.t = t; s.r = add(mul(up, D.rad + D.y), mul(ahead, D.x)); s.v = add(mul(ahead, D.w * D.rad + D.vx), mul(up, D.vy)); s.n = unit(cross(up, ahead)); s.q = k.want(add(mul(ahead, Math.cos(D.a)), mul(up, Math.sin(D.a)))); s.w = [0, 0, 0]; s.on = !!D.push; k.flame = D.push ? 0.5 : 0; k.thrust = 0; k.boostF = 0; k.gE = D.push ? D.acc / 9.81 : 0; const p = s.parts.find(x => x.cap); if (p) p.prop = p.cap * D.fuel; k.derive();
}
