// A banner on a rope behind a plane, as real cloth: a sheet of small weights woven together with threads. Nothing about its shape is painted on, all of it follows from
//   the air:     where the cloth stands across the wind it is pushed out of the way, along the cloth the air only rubs. The cloth has weight, so it always answers a little late,
//                and that is what makes it flutter, more and more toward the tail. The propeller leaves eddies in the air that set it off.
//   the threads: they do not stretch, but they give way at once when they are pushed together. That makes the folds.
//   the rod:     the front edge hangs on two ropes, with a lead weight at its lower end. That keeps the words upright, as on real banner planes.
// So it hangs lower the slower the plane flies, cuts the corner in a turn, leans with it, peels off the sand and crumples when it is dropped.
// Pure numbers, also for Node (tools/banner.mjs measures it); drawn by view/bannerCloth.js. The rules only look at a chain of LINKS + 1 places along its middle: node(i), floor[i], rub.
import { R, WATER } from './planet.js';

export const TOW = { rope: 9, cloth: 22, high: 4.4, ropeParts: 3, clothParts: 11 };   // metres; how many links the chain has
export const LINKS = TOW.ropeParts + TOW.clothParts, FIRST = TOW.ropeParts;            // the node where the cloth begins
const PER = 4;                                                                         // columns of cloth for each link of the chain
export const COLS = TOW.clothParts * PER + 1, ROWS = 9, KNOT = FIRST - 1;              // the knot where the rope splits into the two that hold the rod
export const at = (c, r) => FIRST + c * ROWS + r;                                      // the point of column c (0 = at the rod) and row r (0 = lower edge)
export const POINTS = FIRST + COLS * ROWS;
const DX = TOW.cloth / (COLS - 1), DY = TOW.high / (ROWS - 1), HALF = TOW.high / 2, MID = (ROWS - 1) / 2, LINK = TOW.rope / TOW.ropeParts, ARM = Math.hypot(LINK, HALF);

export const CLOTH = {
  rubs: 1.25,        // how fast the air takes the speed along the cloth away (1/s): with 42 m/s it hangs about 11° below the plane's path
  push: 0.62,        // how hard the air pushes on cloth that stands across it (1/m): more = lighter cloth, quicker and smaller waves
  rustle: 0.35,      // friction inside the cloth when it is bent to and fro: it calms the small, quick waves
  eddy: 0.14,        // the propeller's eddies, as a share of the speed
  breeze: 1.1,       // and a little wind of its own (m/s)
  lead: 55, rod: 3, line: 30,   // how heavy the rod's lower end, the rest of the rod and a knot of the rope are, beside a piece of cloth
  lies: 0.3,         // how high it lies over the ground the rules know (the drawn one is up to that much higher)
  give: 70, reel: 9, // the rope is elastic: with this many m/s² it takes the banner along when it is hooked, and then it shortens again by so many m/s
};

// What each point weighs. Whatever pulls two points together moves the light one more than the heavy one, in exactly this ratio: any other share would push the banner along out of nothing.
const mass = Float64Array.from({ length: POINTS }, (_, i) => (i < FIRST ? CLOTH.line : i === FIRST ? CLOTH.lead : i < FIRST + ROWS ? CLOTH.rod : 1)), share = (a, b) => mass[b] / (mass[a] + mass[b]);
// How much the wind can do to it: lead hardly feels it, and that is why it hangs down and keeps the rod upright. (With the same share of wind as the cloth it would just trail along.)
const light = Float64Array.from(mass, (m, i) => (i < FIRST ? 1 : 1 / m)), keeps = new Float64Array(POINTS);
// Every thread: from point a to point b, length, how hard it pulls and how hard it pushes, and how much of the way point a goes.
const threads = (() => {
  const A = [], B = [], L = [], T = [], P = [], K = [], add = (c, r, d, e, pull, push) => { if (c + d >= COLS || r + e >= ROWS || r + e < 0) return; A.push(at(c, r)); B.push(at(c + d, r + e)); L.push(Math.hypot(d * DX, e * DY)); T.push(pull); P.push(push); K.push(share(at(c, r), at(c + d, r + e))); };
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (c) add(c, r, 0, 1, 0.9, 0.22); add(c, r, 1, 0, 1, 0.16);                        // the weave
    add(c, r, 1, 1, 0.22, 0.07); add(c, r, 1, -1, 0.22, 0.07);                          // slanting: cloth gives there
    add(c, r, 2, 0, 0, 0.05); if (c) add(c, r, 0, 2, 0, 0.09);                          // two apart: it does not like to be bent sharply
  }
  return { n: A.length, a: Int32Array.from(A, i => i * 3), b: Int32Array.from(B, i => i * 3), l: Float64Array.from(L), t: Float64Array.from(T), p: Float64Array.from(P), k: Float64Array.from(K) };
})();
const heavy = mass.slice(FIRST, FIRST + ROWS), ALL = heavy.reduce((a, b) => a + b), LOW = heavy.reduce((a, w, r) => a + w * (r - MID) * DY, 0) / ALL;   // the rod's middle of weight, from the middle of the cloth
const bump = Float64Array.from({ length: COLS * ROWS }, (_, i) => { const c = Math.floor(i / ROWS), r = i % ROWS; return 0.13 * Math.sin(c * 0.42 + r * 0.35) * Math.sin(c * 0.17 - r * 0.6 + 1) + 0.05 * Math.sin(c * 1.1 - r * 0.9); });   // it never lies quite flat on sand

export class TowedBanner {
  constructor() {
    this.x = new Float64Array(POINTS * 3); this.o = this.x.slice(); this.p = this.x.slice(); this.v = this.x.slice(); this.n = this.x.slice();   // where each point is, was at the last step, was at the last half step; its speed; which way the cloth faces there
    this.es = new Float64Array(POINTS); this.eu = new Float64Array(POINTS); this.floor = new Float64Array(LINKS + 1).fill(-1e9); this.held = false; this.slack = 0; this.reel = 0; this.t = 0; this.run = 0; this.rub = 0;
  }
  // Laid out on the ground: pts [[x, y, z], …] are the nodes of the chain, the first one is where the rope hangs ready for the hook. The words can be read from above.
  lay(pts) {
    const x = this.x, set = (i, a) => { x[i * 3] = a[0]; x[i * 3 + 1] = a[1]; x[i * 3 + 2] = a[2]; }; for (let i = 0; i < FIRST; i++) set(i, pts[i]);
    const a = pts[FIRST], b = pts[LINKS], d = unit([a[0] - b[0], a[1] - b[1], a[2] - b[2]]), u = unit(a), s = unit(cross(d, u));
    for (let c = 0; c < COLS; c++) { const f = c / PER, k = Math.min(TOW.clothParts - 1, Math.floor(f)), q = f - k, g = pts[FIRST + k], e = pts[FIRST + k + 1]; for (let r = 0; r < ROWS; r++) { const w = (r - MID) * DY, h = bump[c * ROWS + r]; set(at(c, r), [0, 1, 2].map(j => g[j] + (e[j] - g[j]) * q + s[j] * w + u[j] * h)); } }
    this.v.fill(0); this.still(); this.held = false; this.slack = this.reel = 0; return this;
  }
  // Straight behind a plane that is already flying (after a checkpoint).
  trail(p, back, up, v) {
    const x = this.x, d = unit([back.x - up.x * 0.18, back.y - up.y * 0.18, back.z - up.z * 0.18]), u = [up.x, up.y, up.z], e = d[0] * u[0] + d[1] * u[1] + d[2] * u[2], h = unit(u.map((q, i) => q - d[i] * e)), o = [p.x, p.y, p.z];
    const set = (i, along, over) => { for (let j = 0; j < 3; j++) x[i * 3 + j] = o[j] + d[j] * along + h[j] * over; }; for (let i = 0; i < FIRST; i++) set(i, i * LINK, 0); for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) set(at(c, r), TOW.rope + c * DX, (r - MID) * DY);
    for (let i = 0; i < x.length; i += 3) { this.v[i] = v.x; this.v[i + 1] = v.y; this.v[i + 2] = v.z; }
    this.still(); this.held = true; this.slack = this.reel = 0; return this;
  }
  still() { this.o.set(this.x); this.p.set(this.x); }
  // The hook takes the rope at p, at this speed.
  hook(p, speed = 0) { const x = this.x; this.held = true; this.slack = Math.max(0, Math.hypot(x[3] - p.x, x[4] - p.y, x[5] - p.z) - LINK); this.reel = speed; this.t = 0; }
  drop() { this.held = false; }

  // One step of h seconds. p: the hook (if it hangs on one), up: straight up here, side: across the flight, speed: of the plane.
  step(h, p, up, side, speed = 40) {
    this.o.set(this.x); this.t += h; if (this.held) this.run += speed * h;
    if (this.slack > 0 || this.reel > 0) { this.reel = Math.max(this.reel - CLOTH.give * h, Math.max(-CLOTH.reel, -2.5 * this.slack - 0.2)); this.slack = Math.max(0, this.slack + this.reel * h); if (!this.slack) this.reel = 0; }
    this.faces(); this.eddies(speed); this.rub = 0; const a = this.o, hx = a[0], hy = a[1], hz = a[2];
    for (let k = 1; k <= 2; k++) this.half(h / 2, hx + (p.x - hx) * k / 2, hy + (p.y - hy) * k / 2, hz + (p.z - hz) * k / 2, up, side, k === 2);
  }
  // The eddies in the air, sideways and upward (m/s). They stay where the propeller left them, and the cloth is drawn through them: so they run along it from the rod to the tail.
  eddies(speed) {
    const { es, eu, t } = this, gust = (this.held ? CLOTH.eddy * Math.min(speed, 45) : 0) + CLOTH.breeze;
    for (let c = 0; c < COLS; c++) { const q = this.run - c * DX, a = q * 0.41 + t * 0.7, b = q * 0.73 - t * 1.1 + 2, d = q * 1.27 + t * 1.9 + 4, e = q * 0.57 - t * 0.9 + 1; for (let r = 0; r < ROWS; r++) { const w = (r - MID) * DY, i = at(c, r); es[i] = gust * (0.62 * Math.sin(a + w * 0.22) + 0.5 * Math.sin(b - w * 0.35) + 0.34 * Math.sin(d + w * 0.6)); eu[i] = gust * 0.35 * Math.sin(e + w * 0.3); } }
  }
  // Which way the cloth faces at each point, from its four neighbours.
  faces() {
    const x = this.x, n = this.n; for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const a = at(c ? c - 1 : c, r) * 3, b = at(c < COLS - 1 ? c + 1 : c, r) * 3, d = at(c, r ? r - 1 : r) * 3, e = at(c, r < ROWS - 1 ? r + 1 : r) * 3, i = at(c, r) * 3;
      const ax = x[b] - x[a], ay = x[b + 1] - x[a + 1], az = x[b + 2] - x[a + 2], bx = x[e] - x[d], by = x[e + 1] - x[d + 1], bz = x[e + 2] - x[d + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; n[i] = nx / l; n[i + 1] = ny / l; n[i + 2] = nz / l;
    }
  }
  half(h, hx, hy, hz, up, side, last) {
    const { x, p, v, n, held } = this, g = 9.81 * h, first = held ? 1 : 0; p.set(x); if (this.h !== h) { this.h = h; for (let i = 0; i < POINTS; i++) keeps[i] = Math.exp(-CLOTH.rubs * h * light[i]); }
    for (let i = first; i < POINTS; i++) {
      const j = i * 3, es = this.es[i], eu = this.eu[i];
      const ax = side.x * es + up.x * eu, ay = side.y * es + up.y * eu, az = side.z * es + up.z * eu; let wx = v[j] - ax, wy = v[j + 1] - ay, wz = v[j + 2] - az;
      const rubs = keeps[i]; if (i >= FIRST) { const nx = n[j], ny = n[j + 1], nz = n[j + 2], vn = wx * nx + wy * ny + wz * nz, V = Math.sqrt(wx * wx + wy * wy + wz * wz), k = vn * (1 / (1 + CLOTH.push * V * h * light[i]) - rubs); wx = wx * rubs + nx * k; wy = wy * rubs + ny * k; wz = wz * rubs + nz * k; } else { wx *= rubs; wy *= rubs; wz *= rubs; }
      v[j] = wx + ax - up.x * g; v[j + 1] = wy + ay - up.y * g; v[j + 2] = wz + az - up.z * g; x[j] += v[j] * h; x[j + 1] += v[j + 1] * h; x[j + 2] += v[j + 2] * h;
    }
    if (held) { x[0] = hx; x[1] = hy; x[2] = hz; }
    // The ropes and the threads, from the hook to the tail, the way the pull runs.
    for (let k = 0; k < 2; k++) {
      for (let q = 0; q < 3; q++) { this.pull(0, 1, LINK + this.slack, held ? 0 : 0.5); for (let i = 1; i < KNOT; i++) this.pull(i, i + 1, LINK); this.pull(KNOT, at(0, 0), ARM); this.pull(KNOT, at(0, ROWS - 1), ARM); this.rod(); }
      const { n: N, a: A, b: B, l: L, t: T, p: P, k: K } = threads; for (let i = 0; i < N; i++) {
        const a = A[i], b = B[i], dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, s = d > L[i] ? T[i] : P[i]; if (!s) continue; const e = (d - L[i]) / d * s, ka = e * K[i], kb = e - ka;
        x[a] += dx * ka; x[a + 1] += dy * ka; x[a + 2] += dz * ka; x[b] -= dx * kb; x[b + 1] -= dy * kb; x[b + 2] -= dz * kb;
      }
    }
    this.rod();
    this.ground(last);
    const i1 = 1 / h; for (let j = 0; j < x.length; j++) v[j] = (x[j] - p[j]) * i1;
    const f = CLOTH.rustle; for (let c = 1; c < COLS - 1; c++) for (let r = 0; r < ROWS; r++) { const a = at(c, r) * 3, b = a + ROWS * 3; for (let k = 0; k < 3; k++) { const d = (v[b + k] - v[a + k]) * f; v[a + k] += d; v[b + k] -= d; } }
  }
  // A rope from a to b: it only pulls. ka: how much of the way a goes.
  pull(a, b, L, ka = share(a, b)) {
    const kb = 1 - ka;
    const x = this.x; a *= 3; b *= 3; const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; if (d <= L) return; const e = (d - L) / d;
    x[a] += dx * e * ka; x[a + 1] += dy * e * ka; x[a + 2] += dz * e * ka; x[b] -= dx * e * kb; x[b + 1] -= dy * e * kb; x[b + 2] -= dz * e * kb;
  }
  // The points of the front edge sit on a stiff rod: the straight line that fits them best, by weight.
  rod() {
    const x = this.x; let mx = 0, my = 0, mz = 0, dx = 0, dy = 0, dz = 0; for (let r = 0; r < ROWS; r++) { const j = at(0, r) * 3, w = heavy[r] / ALL; mx += x[j] * w; my += x[j + 1] * w; mz += x[j + 2] * w; }
    for (let r = 0; r < ROWS; r++) { const j = at(0, r) * 3, w = heavy[r] * ((r - MID) * DY - LOW); dx += (x[j] - mx) * w; dy += (x[j + 1] - my) * w; dz += (x[j + 2] - mz) * w; }
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; for (let r = 0; r < ROWS; r++) { const j = at(0, r) * 3, w = (r - MID) * DY - LOW; x[j] = mx + dx * w; x[j + 1] = my + dy * w; x[j + 2] = mz + dz * w; }
  }
  // The ground (or the sea) under it: nothing sinks in, and what lies there is held back. rub: how many links of the chain touch.
  ground(last) {
    const { x, p, floor, held } = this, drag = held ? 0.015 : 0.075; let rub = 0;
    for (let i = held ? 1 : 0; i < FIRST; i++) if (floor[i] > -900) this.lift(i * 3, floor[i] + 0.05, drag);
    for (let c = 0; c < COLS; c++) {
      const f = c / PER, k = Math.min(LINKS - 1, FIRST + Math.floor(f)), q = f - (k - FIRST), F = floor[k] + (floor[k + 1] - floor[k]) * q; if (F < -900) continue; const sea = !held && F <= WATER + 0.01; let touch = false;
      for (let r = 0; r < ROWS; r++) { const wave = sea ? 0.14 * Math.sin(this.t * 1.5 + c * 0.24 + r * 0.3) - 0.1 : 0; if (this.lift(at(c, r) * 3, F + CLOTH.lies + bump[c * ROWS + r] * (held ? 0.3 : 1) + wave, drag)) touch = true; }
      if (touch && c % PER === 0) rub++;
    }
    if (last) this.rub = rub;
  }
  lift(j, h, drag) {
    const { x, p } = this, r2 = x[j] * x[j] + x[j + 1] * x[j + 1] + x[j + 2] * x[j + 2], low = R + h; if (r2 >= low * low) return false;
    const k = low / Math.sqrt(r2), q = low / (Math.hypot(p[j], p[j + 1], p[j + 2]) || 1); x[j] *= k; x[j + 1] *= k; x[j + 2] *= k; p[j] *= q; p[j + 1] *= q; p[j + 2] *= q;   // the ground stops it, but never throws it up
    x[j] += (p[j] - x[j]) * drag; x[j + 1] += (p[j + 1] - x[j + 1]) * drag; x[j + 2] += (p[j + 2] - x[j + 2]) * drag; return true;
  }
  // Which way the cloth faces as a whole.
  face() { const n = this.n, f = [0, 0, 0]; for (let i = FIRST * 3; i < n.length; i += 3) { f[0] += n[i]; f[1] += n[i + 1]; f[2] += n[i + 2]; } return unit(f); }
  // The chain the rules look at: the hook, the rope, then the middle of the cloth from the rod to the tail.
  node(i) { const j = nodeAt(i) * 3; return { x: this.x[j], y: this.x[j + 1], z: this.x[j + 2] }; }
}
export const nodeAt = i => (i < FIRST ? i : at((i - FIRST) * PER, MID));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(q => q / l); };
