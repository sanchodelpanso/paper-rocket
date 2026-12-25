// Navigation between the two worlds: when to burn for the Moon, the small trims on the way, and when to burn for home.
// The ship's helper uses this to put markers on the map; the player does the burning. All in the space frame of celestial.js.
import { GM_EARTH, GM_MOON, LOW_ORBIT, elements, predict, rk4 } from './orbit.js';
import { MOON, moonSpace, sunSpace } from './celestial.js';
import { RM, moonState, ofMoon } from './moon.js';
import { R } from './planet.js';
import { AIR } from './size.js';
import { add, sub, mul, mad, dot, cross, len, unit, flat } from './vec.js';

// How long the trip from a low orbit to the Moon takes (s): half an ellipse that reaches a little past it, and a bit more
// because the Moon moves on. ~540 s. How far ahead the helpers look is counted in trips, too.
export const TRIP = 1.07 * Math.PI * Math.sqrt(((R + LOW_ORBIT + MOON.a * 1.04) / 2) ** 3 / GM_EARTH);

// Fall freely for T seconds.
export function drift(r, v, t, T) { while (T > 1e-6) { const h = Math.min(T, 2); [r, v] = rk4(r, v, t, h); t += h; T -= h; } return [r, v, t]; }
// The smallest of f over [a, b]: a scan, then golden section round the best place.
function least(f, a, b, n = 12, it = 14) {
  let bx = a, by = Infinity; for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n, y = f(x); if (y < by) { by = y; bx = x; } }
  let lo = Math.max(a, bx - (b - a) / n), hi = Math.min(b, bx + (b - a) / n); const g = 0.618034; let c = hi - g * (hi - lo), d = lo + g * (hi - lo), fc = f(c), fd = f(d);
  for (let i = 0; i < it; i++) { if (fc < fd) { hi = d; d = c; fd = fc; c = hi - g * (hi - lo); fc = f(c); } else { lo = c; c = d; fc = fd; d = lo + g * (hi - lo); fd = f(d); } } return [(lo + hi) / 2, Math.min(fc, fd)];
}

// ---------- To the Moon ----------
// How a path passes the Moon: S the direction it comes in along, B the aim vector (at right angles to S, from the Moon's
// centre to the line it would fly without the Moon's pull), low: closest distance to the centre.
export function flyby(q, v) {
  const el = elements(q, v, GM_MOON), V2 = dot(v, v) - 2 * GM_MOON / len(q); if (V2 <= 1) return null; const vi = Math.sqrt(V2), h = cross(q, v), nu = Math.acos(-1 / el.e), c = Math.cos(-nu), s = Math.sin(-nu);
  const S = unit(add(mul(el.px, -s), mul(el.py, el.e + c))), B = mul(cross(S, h), 1 / vi); return { S, B, vi, low: el.rp, el };
}
const bOf = (low, vi) => Math.sqrt(low * low + 2 * low * GM_MOON / (vi * vi));
// Where the path from here passes the Moon, and how far (as a vector, m) that is from the wanted pass: `low` metres from the
// centre, over the place `over` (unit vector in the Moon's axes) on this pass (side 1) or half a lap later (side −1).
export function aimAt(r, v, t, { low = RM + 350, over = [-1, 0, 0], side = 1, dur = 1.85 * TRIP } = {}) {
  const p = predict(r, v, t, dur, { k: 0.03, stopMoon: false, moonGround: 0 }), m = p.moon.d > 1000 || !p.near ? p.moon : p.near; if (!m.r) return null; const f = flyby(m.r, m.v); if (!f) return null;
  const T = ofMoon(moonState(p.moon.t + 60), over), e1 = unit(mul(flat(T, f.S), side)); return { ...f, e1, e2: cross(f.S, e1), err: sub(mul(e1, bOf(low, f.vi)), f.B), t: p.moon.t, d: p.moon.d, p };
}
// From a low orbit: when (seconds from now, within one lap) and how hard (m/s, along the path) to burn for that pass. A first
// guess from geometry (the far end of the new ellipse must point at where the Moon will be), then Newton steps on the real path.
export function moonBurn(r, v, t, goal = {}) {
  const el = elements(r, v), T = el.T, rm = MOON.a; let dv = Math.sqrt(2 * GM_EARTH * (1 / el.a - 1 / (el.a + rm * 1.04))) - Math.sqrt(GM_EARTH / el.a);
  const at = w => { const q = moonSpace(t + w + TRIP), a = Math.atan2(-dot(q, el.py), -dot(q, el.px)), b = Math.atan2(dot(r, el.py), dot(r, el.px)); return ((a - b) % (2 * Math.PI) + 4 * Math.PI) % (2 * Math.PI) / (2 * Math.PI) * T; };
  let w = 60; for (let i = 0; i < 8; i++) w = at(w); if (w > T - 14) w -= T;
  const shot = (x, y) => { const [a, b, c] = drift(r, v, t, Math.max(0, x)); return aimAt(a, mad(b, unit(b), y), c, goal); };
  const miss = (x, y) => { const [a, b, c] = drift(r, v, t, Math.max(0, x)); return predict(a, mad(b, unit(b), y), c, 1.65 * TRIP, { k: 0.05, stopMoon: false, moonGround: 0 }).moon.d; };
  [dv] = least(y => miss(w, y), dv - 5, dv + 5, 8, 6); [w] = least(x => miss(x, dv), Math.max(0, w - 14), w + 14, 8, 6); let best = null;
  for (let i = 0; i < 6; i++) {
    const f = shot(w, dv); if (!f) break; const e = len(f.err); if (!best || e < best.miss) best = { wait: Math.max(0, w), dv, miss: e }; if (e < 60) break;
    const fw = shot(w + 0.4, dv), fd = shot(w, dv + 0.15); if (!fw || !fd) break; const jw = mul(sub(fw.B, f.B), 1 / 0.4), jd = mul(sub(fd.B, f.B), 1 / 0.15), a = dot(jw, jw), b = dot(jw, jd), c = dot(jd, jd), g = dot(jw, f.err), h = dot(jd, f.err), det = a * c - b * b; if (Math.abs(det) < 1e-6) break;
    w += Math.max(-4, Math.min(4, (c * g - b * h) / det)); dv += Math.max(-1.5, Math.min(1.5, (a * h - b * g) / det));
  }
  return best || { wait: Math.max(0, w), dv, miss: miss(w, dv) };
}
// A small push (m/s, a vector) that puts the path on the wanted pass.
export function moonTrim(r, v, t, goal = {}, rounds = 6) {
  let d = [0, 0, 0], best = null; const h = 0.2;
  for (let i = 0; i < rounds; i++) {
    const f = aimAt(r, add(v, d), t, goal); if (!f) break; const e = len(f.err); if (!best || e < best.miss) best = { dv: d, size: len(d), miss: e, t: f.t }; if (e < 25) break;
    const J = [0, 1, 2].map(k => { const x = add(v, d); x[k] += h; const g = aimAt(r, x, t, goal); return g ? mul(sub(g.B, f.B), 1 / h) : [0, 0, 0]; });   // how the aim moves with a push along each axis
    const A = [J.map(j => dot(j, f.e1)), J.map(j => dot(j, f.e2))], b = [dot(f.err, f.e1), dot(f.err, f.e2)], a = dot(A[0], A[0]), c = dot(A[0], A[1]), g = dot(A[1], A[1]), det = a * g - c * c; if (!(Math.abs(det) > 1e-9)) break;
    const x = [(b[0] * g - b[1] * c) / det, (b[1] * a - b[0] * c) / det], s = add(mul(A[0], x[0]), mul(A[1], x[1]));   // two equations, three unknowns: the shortest push
    d = add(d, mul(s, Math.min(1, 6 / Math.max(6, len(s)))));
  }
  return best;
}

// ---------- Home again ----------
// From an orbit round the Moon: when to burn (within `laps` laps) and how hard, along the path, so that the path falls to
// `low` metres from the Earth's centre. Leaves backward along the Moon's track, so the ship loses the Moon's speed.
export function homeBurn(r, v, t, { low = R + 420 * AIR, laps = 1.05, from = 4 } = {}) {
  const M = moonState(t), T = elements(sub(r, M.p), sub(v, M.v), GM_MOON).T; let best = null;
  const fall = (x, dv) => { const [a, b, c] = drift(r, v, t, x), N = moonState(c), u = unit(sub(b, N.v)), p = predict(a, mad(b, u, dv), c, 2.3 * TRIP, { k: 0.05, stopMoon: true, moonGround: RM - 60, ground: 100 }); return p.hit === 'moon' ? 9e4 : p.low.d; };
  let lo = 26, hi = 60, w = null; for (const dv of [32, 40, 48, 56, 64, 72, 84, 96]) { const [x, d] = least(y => fall(y, dv), from, from + T * laps, 32, 7); if (d < low) { hi = dv; w = x; best = { wait: x, dv, d }; break; } lo = dv; }
  if (!best) return null; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2, [x, d] = least(y => fall(y, m), Math.max(1, w - 14), w + 14, 6, 6); if (d < low) { hi = m; w = x; best = { wait: x, dv: m, d }; } else lo = m; }
  return { ...best, T };
}
// A small push that moves the lowest point of the way home to `low`.
export function homeTrim(r, v, t, { low = R + 420 * AIR, dur = 2.4 * TRIP, rounds = 6 } = {}) {
  let d = [0, 0, 0]; const f = x => predict(r, add(v, x), t, dur, { k: 0.03, ground: 100 }).low.d; for (let i = 0; i < rounds; i++) { const y = f(d), err = low - y; if (Math.abs(err) < 12) break; const h = 0.05, g = [0, 1, 2].map(k => { const x = [...d]; x[k] += h; return (f(x) - y) / h; }), gg = dot(g, g); if (gg < 1e-9) return null; const s = mul(g, err / gg), l = len(s); d = add(d, mul(s, Math.min(1, 5 / l))); }
  return { dv: d, size: len(d) };
}

// ---------- Light ----------
// How much of the Sun a ship at r sees: 1 in the open, 0 in the shadow of the Earth (or the Moon).
export function sunlight(r, t) {
  const s = sunSpace(t), dark = (q, rad) => { const a = dot(q, s); if (a > 0) return 1; const d = len(mad(q, s, -a)), soft = Math.max(8, -a * 0.03); return Math.min(1, Math.max(0, (d - rad + soft) / (2 * soft))); };
  const m = sub(r, moonSpace(t)); return dark(r, R) * dark(m, RM);
}
