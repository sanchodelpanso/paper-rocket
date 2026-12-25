// A small solid rocket motor on a launch rail: how its grain burns back, how hard it pushes, how high it lifts a weight.
//
// The grain is packed fuel with its own oxygen mixed in. The fire eats into every burning face at the same speed, so
// after burning b cm deep the hole is everything within b of the core's outline. That comes from a distance field on a
// small grid: the length of its contour line at depth b is the burning edge. Then
//   push = burning edge × length × density × burn speed × exhaust speed.
// A round tube grows, so its push rises. A star starts with a long edge whose points burn away, so its push falls. With
// no hole only the flat bottom burns: long, steady and weak. Centimetres for the grain; metres, kilograms, seconds and
// newtons for the flight. Exhaust is slow (about a tenth of a real rocket's), as everywhere on this small planet.
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const G = 9.81, R = 5, SEG = 3.7, RATE = 0.8, RHO = 0.00175, VE = 157, DRY = 5, MOST = 5;   // R: grain radius, SEG: one block's height, DRY: test weight and case
const LAG = 0.08, STEP = 1 / 240, K = 220, DAMP = 26;   // seconds the gas needs to build up · the paper springs under the motor (N/m, N·s/m)
export const BAND = [15, 20], TARGET = { core: 'star', n: 4 }, NEAR = 0.9;   // the mark and the band above it (m) · the curve to match, and how well

const star = (n, out, dip) => Array.from({ length: n * 2 }, (_, i) => { const a = TAU / 4 + i * Math.PI / n, r = i % 2 ? dip : out; return [Math.cos(a) * r, Math.sin(a) * r]; });
export const CORES = {
  tube: { name: 'Tube', outline: Array.from({ length: 72 }, (_, i) => [Math.cos(i / 72 * TAU) * 1.75, Math.sin(i / 72 * TAU) * 1.75]) },
  star: { name: 'Star', outline: star(5, 4.7, 1.2) },
  none: { name: 'No hole', outline: null },
};

// One core shape: its distance field (cm to the outline, negative inside the hole) and the burning edge at every depth.
class Grain {
  constructor(outline, N = 129) {
    const L = this.half = R * 1.04, h = this.h = 2 * L / (N - 1), d = this.d = new Float32Array(N * N); this.N = N; this.web = 0; this.hole = 0;
    for (let k = 0, l = outline.length - 1; k < outline.length; l = k++) this.hole += (outline[l][0] * outline[k][1] - outline[k][0] * outline[l][1]) / 2;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * h - L, y = j * h - L; let m = 1e9, inside = false;
      for (let k = 0, l = outline.length - 1; k < outline.length; l = k++) {
        const [ax, ay] = outline[l], [bx, by] = outline[k], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
        m = Math.min(m, Math.hypot(x - ax - dx * t, y - ay - dy * t)); if ((ay > y) !== (by > y) && x < ax + (y - ay) / (by - ay) * dx) inside = !inside;
      }
      d[j * N + i] = inside ? -m : m; if (x * x + y * y <= R * R) this.web = Math.max(this.web, d[j * N + i]);   // web: the deepest grain, the last to burn
    }
    this.edges = Array.from({ length: 81 }, (_, k) => this.contour(this.web * k / 80));
  }
  // Length of the line where the field is b, inside the case (marching squares).
  contour(b) {
    const { d, N, h, half: L } = this; let sum = 0; const c = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const v = [d[j * N + i] - b, d[j * N + i + 1] - b, d[(j + 1) * N + i + 1] - b, d[(j + 1) * N + i] - b], s = (v[0] < 0) + (v[1] < 0) + (v[2] < 0) + (v[3] < 0); if (!s || s === 4) continue;
      const p = []; for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; if ((v[k] < 0) !== (v[l] < 0)) { const t = v[k] / (v[k] - v[l]); p.push([(i + c[k][0] + (c[l][0] - c[k][0]) * t) * h - L, (j + c[k][1] + (c[l][1] - c[k][1]) * t) * h - L]); } }
      for (let q = 0; q + 1 < p.length; q += 2) { const r0 = Math.hypot(...p[q]), r1 = Math.hypot(...p[q + 1]), l = Math.hypot(p[q][0] - p[q + 1][0], p[q][1] - p[q + 1][1]); sum += r0 <= R && r1 <= R ? l : r0 > R && r1 > R ? 0 : l * (R - Math.min(r0, r1)) / Math.abs(r1 - r0); }
    }
    return sum;
  }
  edge(b) { if (b < 0 || b >= this.web) return 0; const x = b / this.web * 80, i = Math.floor(x); return this.edges[i] + (this.edges[i + 1] - this.edges[i]) * (x - i); }
  dist(x, y) { const { d, N, h, half: L } = this, u = clamp((x + L) / h, 0, N - 1.001), v = clamp((y + L) / h, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * N + i; return (d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + N] * (1 - a) + d[o + N + 1] * a) * b; }
  // How far from the middle the fire is in direction a (radians) after burning b deep; R once it has reached the case.
  front(a, b) { const c = Math.cos(a), s = Math.sin(a); let lo = 0, hi = R; if (this.dist(c * R, s * R) <= b) return R; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; this.dist(c * m, s * m) <= b ? lo = m : hi = m; } return lo; }
}
export const GRAINS = { tube: new Grain(CORES.tube.outline), star: new Grain(CORES.star.outline), none: null };

export const depth = (core, n) => GRAINS[core] ? GRAINS[core].web : n * SEG;                                       // cm to burn through
export const surface = (core, n, b) => GRAINS[core] ? GRAINS[core].edge(b) * n * SEG : b < n * SEG ? Math.PI * R * R : 0;   // cm² on fire
export const grainMass = (core, n) => (Math.PI * R * R - (GRAINS[core]?.hole || 0)) * n * SEG * RHO;               // kg
export const kg = N => N / G;
export const sag = (core, n) => (DRY + grainMass(core, n)) * G / K;                                                // m the paper springs give under a motor at rest

// The motor standing on its paper springs with the test weight on top. light() it, then step(dt).
export class Motor {
  constructor(core, n) { this.core = core; this.n = n; this.t = 0; this.b = 0; this.push = 0; this.prop = grainMass(core, n); this.h = 0; this.v = 0; this.top = 0; this.lit = this.out = this.landed = this.done = false; this.still = 0; this.left = -1; this.w0 = this.weight; }
  get weight() { return (DRY + this.prop) * G; }   // N
  get high() { return this.h - this.w0 / K; }      // m above the springs at their full length; the ruler starts there
  light() { this.lit = true; }
  step(dt) { const n = dt > 0 ? Math.max(1, Math.ceil(dt / STEP - 0.05)) : 0; for (let i = 0; i < n; i++) this.tick(dt / n); }   // up to the very moment of the picture, or it trembles
  tick(dt) {
    if (this.lit) {
      const s = surface(this.core, this.n, this.b), flow = s * RHO * RATE; this.t += dt;
      this.push += (flow * VE - this.push) * (1 - Math.exp(-dt / LAG));   // the gas needs a moment to build up
      if (s) { this.b += RATE * dt; this.prop = Math.max(0, this.prop - flow * dt); } else if (!this.out) { this.out = true; this.prop = 0; }
    }
    const m = DRY + this.prop, free = this.w0 / K, stand = this.h < free ? Math.max(0, this.w0 - K * this.h - DAMP * this.v) : 0;
    this.v += (this.push - m * G + stand) / m * dt; this.h += this.v * dt;
    if (this.left < 0) { if (this.h > free + 0.02) this.left = this.t; } else if (!this.landed && this.v < 0 && this.h < free) this.landed = true;
    if (!this.landed) this.top = Math.max(this.top, this.high);
    this.still = this.out && this.push < 1 && Math.abs(this.v) < 0.25 && this.h < free ? this.still + dt : 0; this.done = this.still > 0.12;
  }
}

// Fly a plan in one go: how high, how long it burns, when it leaves the stand, and its curve [[s, kg of push, kg of weight]].
const plans = {};
export function plan(core, n) {
  return plans[core + n] ??= (() => { const m = new Motor(core, n), curve = []; m.light(); let peak = 0; while (m.t < 60 && !(m.out && (m.landed || (m.left < 0 && m.push < 0.5)))) { m.tick(STEP); peak = Math.max(peak, m.push); if (m.t >= curve.length / 40) curve.push([m.t, kg(m.push), kg(m.weight)]); } return { core, n, top: m.top, burn: depth(core, n) / RATE, left: m.left, peak: kg(peak), curve }; })();
}
// The dashed curve to match: strong start, gentle finish. Smoothed, as if drawn by hand.
export const target = (() => { const c = plan(TARGET.core, TARGET.n).curve, end = c.findIndex(p => p[0] > 0.6 && p[1] < 0.15), w = 6; return c.slice(0, end).map(([t], i) => { let s = 0, k = 0; for (let j = Math.max(0, i - w); j <= Math.min(end, i + w); j++) if (i < 8 ? j <= i : true) { s += c[j][1]; k++; } return [t, i < 8 ? c[i][1] : s / k]; }); })();
const at = (c, t) => { if (!c.length || t > c[c.length - 1][0]) return 0; let i = c.findIndex(p => p[0] >= t); if (i <= 0) return c[0][1]; const a = c[i - 1], b = c[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0] || 1); };
// How well a push curve fits the dashed one: 1 = on top of it, 0 = nothing in common.
export function match(curve) { let off = 0, all = 0; const end = Math.max(target[target.length - 1][0], curve.length ? curve[curve.length - 1][0] : 0); for (let t = 0; t < end; t += 0.02) { const a = at(target, t); off += Math.abs(at(curve, t) - a); all += a; } return clamp(1 - off / all, 0, 1); }
