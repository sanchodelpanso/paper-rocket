// How air turns a rocket, for the page "What are the fins for?" (fins.js): in the stream of the wind machine, and in flight. Plain numbers, no three.js.
// Angles in radians, clockwise from straight up. The numbers, for a wind of V0: without fins the nose feels 420·sin a·cos a (it wants to lie across the
// wind), fins at the tail push back with 1370·sin a (degrees a second, every second). Here the fins can sit anywhere: f = 1 at the nose, 0 at the balance point, −1 at the tail, null: none.
import { G0 } from '../../sim/planet.js';

const D = Math.PI / 180, { sin, cos, abs, hypot, atan2, PI } = Math;
export const V0 = 10, STEP = 1 / 240, wrap = a => a - Math.round(a / (2 * PI)) * 2 * PI;
// What the air does when the nose points al away from where the wind comes from: the push on the nose and on the fins (across the rocket, in one measure), and how fast that makes it turn.
export const onNose = (al, V) => 420 * sin(al) * cos(al) * (V / V0) ** 2;
export const onFins = (al, V, f) => f === null ? 0 : 1370 * sin(al) * (V / V0) ** 2;
export const turning = (al, V, w, f) => (onNose(al, V) + onFins(al, V, f) * (f || 0)) * D - V / V0 * (0.2 + 2.5 * (f || 0) ** 2) * w;

// A flight: the fire burns for BURN seconds with PUSH (m/s²). Three gusts from the side come in every flight, the same ones: [m/s, when, how long].
export const PUSH = 21.2, BURN = 2.93, GUSTS = [[0.73, 0.44, 0.15], [5.73, 1.48, 0.15], [-7.3, 2.03, 0.15]];
export const gust = t => GUSTS.reduce((s, g) => s + g[0] * Math.exp(-(((t - g[1]) / g[2]) ** 2)), 0);
export const start = () => ({ x: 0, y: 0, vx: 0, vy: 0, a: 0, w: 0, t: 0, al: 0, V: 0, rot: 0 });
// One step. A rocket that lies across the wind is also pushed sideways and slowed down.
export function flyStep(s, f, h = STEP) {
  const push = s.t < BURN ? PUSH : 0, rx = s.vx - gust(s.t), V = hypot(rx, s.vy), k = (V / V0) ** 2, al = V > 0.2 ? wrap(s.a - atan2(rx, s.vy)) : 0, sa = sin(al), ca = cos(al), ux = sin(s.a), uy = cos(s.a), side = k * ((f === null ? 0 : 5 * sa) + 3 * sa * ca + 8 * sa * abs(sa)), fwd = push - k * ca * abs(ca) * (ca > 0 ? 0.45 : 1.35);
  s.vx += (fwd * ux + side * uy) * h; s.vy += (fwd * uy - side * ux - G0) * h; s.w += turning(al, V, s.w, f) * h; s.a += s.w * h; s.rot += abs(s.w) * h; s.x += s.vx * h; s.y += s.vy * h; s.t += h; s.al = al; s.V = V; return s;
}
// The whole flight at once: where and when it comes down to `floor` (over its start), how high it got, and whether it went straight up.
export function flight(f, floor = 0.2) { const s = start(); let top = 0, most = 0; while (s.t < 14 && !(s.vy < 0 && s.y < floor)) { flyStep(s, f); if (s.y > top) top = s.y; if (s.t < BURN) most = Math.max(most, abs(s.al)); } return { x: s.x, t: s.t, top, rot: s.rot / 2 / PI, good: most < 1, a: s.a }; }
