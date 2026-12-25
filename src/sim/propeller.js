// A small propeller, worked out blade by blade (blade elements in the air they themselves pull along), and the paper plane that carries it.
// A blade is a wing that flies in circles. Flat, it meets the air edge on: it spins like mad and pulls nothing. Twisted, it lifts, and its lift points forward. Twisted too far, the air lets go of it: it is hard to turn and only stirs.
// The rubber band turns it with a steady torque, so how fast it spins comes out by itself, too.
import { Paper, STEP } from './paper.js';

export const PROP = { R: 0.115, hub: 0.016, c: 0.030, n: 2, rho: 1.225, torque: 0.0034 };   // metres, the number of blades, kg/m³, what the rubber band gives (Nm)
const D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, N = 8;
// Lift and drag of such a thin small blade by the angle it meets the air at (radians).
const lets = a => soft(0.20, 0.34, Math.abs(a)), cl = a => { const k = lets(a); return (1 - k) * 4.6 * a + k * 0.75 * Math.sin(2 * a); }, cd = a => 0.035 + 0.5 * a * a * (1 - lets(a)) + lets(a) * 1.5 * Math.sin(a) ** 2;
// One look: twist (degrees, at 0.7 of the radius), w: how fast it turns (rad/s), V: how fast the plane flies. → pull (N), torque (Nm), how fast it throws the air back (m/s), how much of the blade the air has let go of (0 … 1)
export function blade(twist, w, V = 0) {
  const P = PROP, dr = (P.R - P.hub) / N, t7 = Math.tan(twist * D); let T = 0, Q = 0, flow = 0, area = 0, loose = 0;
  for (let i = 0; i < N; i++) {
    const r = P.hub + (i + 0.5) * dr, b = Math.atan(0.7 * P.R / r * t7), at = v => { const x = V + v, y = w * r, f = Math.atan2(x, y), W = x * x + y * y, a = b - f, q = 0.5 * P.rho * W * P.c * P.n; return { a, t: q * (cl(a) * Math.cos(f) - cd(a) * Math.sin(f)), q: q * (cl(a) * Math.sin(f) + cd(a) * Math.cos(f)) }; };
    // The air it takes along: as much as its own pull can speed up.
    let lo = 0, hi = 14; for (let k = 0; k < 22; k++) { const v = (lo + hi) / 2; if (at(v).t > 4 * Math.PI * r * P.rho * (V + v) * v) lo = v; else hi = v; } const v = (lo + hi) / 2, e = at(v); T += e.t * dr; Q += e.q * r * dr; flow += v * r; area += r; loose += lets(e.a) * r;
  }
  return { pull: T, torque: Q, flow: flow / area, loose: loose / area };
}
// How it runs by itself with that rubber band.
export function run(twist, V = 0, torque = PROP.torque) { let lo = 0, hi = 420; for (let k = 0; k < 20; k++) { const w = (lo + hi) / 2; if (blade(twist, w, V).torque < torque) lo = w; else hi = w; } const w = (lo + hi) / 2; return { w, ...blade(twist, w, V) }; }

// ---------- The thread that holds it ----------
// Three strands. Each one holds a little more than the one before (in weights of the plane) and gives way after HOLDS seconds of too much pull.
export const STRANDS = [0.9, 1.3, 1.5], HOLDS = 0.9;

// ---------- Out of the door and up ----------
// x: metres from the stand on, y: metres over the floor. Held, the nose goes up and it climbs; let go, it flies level, a little downhill.
export const MASS = 0.012, OUT = { x: 0, y: 1.62, v: 2.8, dir: 0.05 }, BAND = 10, BALLOONS = [[6, 2.6], [11, 5.4], [16, 6.7], [21, 9.6], [26, 10.8], [31, 13.6]], NEAR = 0.85, GRASS = 0.35;   // BAND: seconds the rubber band lasts · NEAR: this close it pops a balloon
const STEEP = 0.62, LEVEL = -0.06;
export class Climb {
  constructor(twist = 17)   /* a little steeper than what pulls best at the stand: the plane now runs away from the air in front of it, as a car needs a higher gear */ { this.p = new Paper(OUT); this.t = 0; this.band = 1; this.next = 0; this.hits = 0; this.over = false; this.news = []; this.table = Array.from({ length: 13 }, (_, i) => run(twist, i).pull); }
  pullAt(v) { const i = clamp(v, 0, 11.99), k = Math.floor(i); return this.table[k] + (this.table[k + 1] - this.table[k]) * (i - k); }
  step(dt, hold) {
    const p = this.p, x = p.x; this.t += dt; if (this.band > 0 && (this.band -= dt / BAND) <= 0) { this.band = 0; this.news.push(['empty']); }
    const T = this.pull = this.band > 0 ? this.pullAt(p.v) * Math.min(1, this.band * 9) : 0; p.vx += T * Math.cos(p.th) / MASS * dt; p.vy += T * Math.sin(p.th) / MASS * dt;
    // The tail feathers look for the way that is wanted, as a hand on the stick would. Without the pull it just glides.
    const way = Math.atan2(p.vy, p.vx), want = this.band > 0 ? clamp(((hold ? STEEP : LEVEL) - way) * 3.2 - p.q * 0.5, -1, 1) : 0; p.step(dt, want);
    if (p.x < 4.4 && p.y > 3.9) p.vy = Math.min(p.vy, 0);   // under the edge of the roof
    const b = BALLOONS[this.next]; if (b) { const d = b[0] - p.x, e = b[1] - p.y; if (d > 0 && d < 2.4 && Math.abs(e) < 1.5) p.y += clamp(e * 1.6, -0.8, 0.8) * dt; if (x < b[0] && p.x >= b[0]) { const ok = Math.abs(e) < NEAR; if (ok) this.hits++; this.news.push(['balloon', this.next++, ok]); } }
    if (p.y < GRASS && this.band > 0) { p.set({ x: p.x, y: GRASS, v: 5, dir: 0.5 }); this.news.push(['gust']); } if (!this.band && this.next >= BALLOONS.length) this.over = true; return this;
  }
}
export { STEP };
