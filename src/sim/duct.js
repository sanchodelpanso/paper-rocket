// Gas on its way through a machine: a jet engine from the intake to the pipe, or a rocket's chamber, throat, bell and flame. At every place along
// the way it knows how fast, how hot, how thick and how hard-pressed the gas is. One-dimensional, steady, a perfect gas: speed × thickness × width is
// the same everywhere (nothing gets lost on the way), and the rest follows. Pure numbers, no three.js; garage/stream.js sends particles through it.
//
//   const D = new Duct(path, { before, after })      path: [[x, hub radius, outer radius], …] along the gas's way
//   rocketFlow(D, { pc, pa })                         a chamber at pc atmospheres, blowing into air of pa atmospheres
//   jetFlow(D, engine, { comp, burn, turb })          a running sim/jetEngine.js
//   D.at(D.u, x)                                      any of u (speed, 1 = the reference), T (heat, 1 = the air outside), p (pressure, 1 = the air outside), rho, M
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Duct {
  constructor(path, { n = 240, before = 0, after = 3 } = {}) {
    this.path = path; this.n = n; this.xa = path[0][0]; this.xe = path.at(-1)[0]; this.x0 = this.xa - before; this.x1 = this.xe + after; this.h = (this.x1 - this.x0) / (n - 1);
    for (const k of ['hub', 'wall', 'out', 'u', 'T', 'p', 'rho', 'M']) this[k] = new Float32Array(n);   // wall: the metal's radius · out: how far the gas reaches (less where it lets go of the wall, more in free air)
    const s = this.sampler(), Re = this.wallAt(this.xe), Ra = this.wallAt(this.xa); this.Re = Re; this.Ra = Ra;
    for (let i = 0; i < n; i++) {
      const x = this.x0 + i * this.h, inside = x >= this.xa - 1e-6 && x <= this.xe + 1e-6;
      if (x < this.xa) { const q = (this.xa - x) / Ra; this.hub[i] = 0; this.wall[i] = Ra * (1 + 0.62 * q ** 1.6); } else if (inside) [this.hub[i], this.wall[i]] = s(x); else { this.hub[i] = 0; this.wall[i] = Re; }
      this.out[i] = this.wall[i]; this.T[i] = this.p[i] = this.rho[i] = 1;
    }
    this.ia = Math.max(0, Math.ceil((this.xa - this.x0) / this.h - 1e-6)); this.ie = Math.min(n - 1, Math.floor((this.xe - this.x0) / this.h + 1e-6)); let m = 1e9; this.it = this.ia; for (let i = this.ia; i <= this.ie; i++) { const A = this.area(i); if (A < m) { m = A; this.it = i; } } this.At = m; this.xt = this.x0 + this.it * this.h;
  }
  sampler() { const P = this.path; return x => { let i = 0; while (i < P.length - 2 && x > P[i + 1][0]) i++; const a = P[i], b = P[i + 1], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }; }
  wallAt(x) { return this.sampler()(clamp(x, this.xa, this.xe))[1]; }
  area(i) { return Math.max(1e-5, this.wall[i] ** 2 - this.hub[i] ** 2); }        // in units of π
  gasArea(i) { return Math.max(1e-5, this.out[i] ** 2 - this.hub[i] ** 2); }
  at(a, x) { const f = clamp((x - this.x0) / this.h, 0, this.n - 1.001), i = f | 0; return a[i] + (a[i + 1] - a[i]) * (f - i); }
  still() { this.u.fill(0); this.T.fill(1); this.p.fill(1); this.rho.fill(1); this.M.fill(0); this.out.set(this.wall); return this; }
}

// ---------- The laws of a fast gas ----------
export class Gas {   // g: gamma, how the gas shares its warmth (1.2 for a rocket's fire, 1.4 for air)
  constructor(g = 1.2) {
    this.g = g; this.k = (g - 1) / 2; this.ex = (g + 1) / (2 * (g - 1)); const N = this.N = 400, L = this.L = Math.log(400); this.sub = new Float32Array(N + 1); this.sup = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) { const eps = Math.exp(L * (i / N) ** 2); for (const [T, a0, b0, up] of [[this.sub, 1e-4, 1, false], [this.sup, 1, 14, true]]) { let a = a0, b = b0; for (let k = 0; k < 44; k++) { const m = (a + b) / 2; if (this.areaAt(m) > eps === up) b = m; else a = m; } T[i] = (a + b) / 2; } }
  }
  areaAt(M) { return (1 / M) * (2 / (this.g + 1) * (1 + this.k * M * M)) ** this.ex; }                 // how much wider than the throat
  pressAt(M) { return (1 + this.k * M * M) ** (-this.g / (this.g - 1)); }                              // share of the chamber's pressure
  heatAt(M) { return 1 / (1 + this.k * M * M); }                                                      // share of the chamber's heat
  machOfPress(p) { return Math.sqrt(Math.max(0, (Math.max(p, 1e-9) ** (-(this.g - 1) / this.g) - 1) / this.k)); }
  look(T, eps) { const f = Math.sqrt(clamp(Math.log(Math.max(1, eps)) / this.L, 0, 1)) * this.N, i = Math.min(this.N - 1, f | 0); return T[i] + (T[i + 1] - T[i]) * (f - i); }
  slow(eps) { return this.look(this.sub, eps); } fast(eps) { return this.look(this.sup, eps); }       // the speed (Mach) where the channel is eps throats wide
}
export const FIRE = new Gas(1.2);

// ---------- A rocket ----------
// pc: chamber pressure · pa: the air outside (atmospheres, 0 = space) · Tc: heat of the fire (1 = the air outside) · sep: the flame lets go of the wall where its
// pressure falls to this share of the air's. u is given in exhaust speeds: 1 = as fast as this gas could ever go into nothing.
// Returns { M, pe, off, xs, Rs, choked, F, L, Rj }: F: push over pc·throat area · off: the flame has let go, at xs · L: length of one shock diamond (0: none)
export function rocketFlow(D, { pc = 20, pa = 1, Tc = 10.5, sep = 0.36, gas = FIRE } = {}) {
  const { n, ia, ie, it, u, T, p, rho, M, out, wall } = D, g = gas.g, run = pc > pa * 1.02 + 1e-4, ratio = pa / Math.max(pc, 1e-6), choked = run && (ratio < 0.4 || D.area(ie) / gas.areaAt(Math.max(1e-3, gas.machOfPress(ratio))) >= D.At), top = Math.sqrt(1 / gas.k), info = { choked, off: false, xs: D.xe, Rs: D.Re, L: 0, Rj: D.Re, pe: pa, M: 0, F: 0 };
  if (!run) { D.still(); return info; }
  const put = (i, m, press) => { M[i] = m; T[i] = Tc * gas.heatAt(m); p[i] = press; u[i] = m * Math.sqrt(gas.heatAt(m)) / top; rho[i] = p[i] / T[i]; };
  const Me0 = choked ? 1 : gas.machOfPress(ratio), Av = choked ? D.At : D.area(ie) / gas.areaAt(Math.max(1e-3, Me0));   // the throat this flow would need
  let ls = ie;
  for (let i = ia; i <= ie; i++) { const eps = D.area(i) / Av, m = choked && i > it ? gas.fast(eps) : gas.slow(eps), q = pc * gas.pressAt(m); if (choked && i > it && q < sep * pa) { ls = i - 1; info.off = true; break; } put(i, m, q); out[i] = wall[i]; }
  // From here on it is a free jet: it swells or is squeezed until its pressure fits the air, overshoots, and does so again and again: the diamonds.
  const xs = info.xs = D.x0 + ls * D.h, Rs = info.Rs = wall[ls], m = M[ls], pe = info.pe = p[ls]; info.M = m; info.F = Math.max(0, pe / pc * (1 + g * m * m) * (Rs * Rs / D.At) - ratio * (info.off ? Rs * Rs + (D.Re * D.Re - Rs * Rs) * 0.08 : D.Re * D.Re) / D.At);
  if (m > 1.02) {
    const space = pa < 0.004 * pe, mj = gas.machOfPress(Math.max(pa, 0.0004 * pe) / pc), rj = Rs * Math.sqrt(gas.areaAt(mj) / gas.areaAt(m)), L = info.L = 2.2 * Math.min(rj, Rs * 2.4) * Math.sqrt(Math.max(0.2, mj * mj - 1)) * 0.82; info.Rj = rj; const open = Math.tan(clamp(0.16 + 0.17 * Math.log(Math.max(1, pe / Math.max(pa, 0.0004 * pe))), 0.05, 0.60));
    for (let i = ls + 1; i < n; i++) {
      const s = D.x0 + i * D.h - xs, dec = Math.exp(-s / (4.2 * L)); let r;
      if (space || rj > Rs * 1.9) { const far = rj * 0.92; r = Rs + (far - Rs) * (1 - Math.exp(-s * open / Math.max(0.05, far - Rs))); if (!space) r += (r - Rs) * 0.10 * Math.sin(s / L * Math.PI * 2) * dec; } else r = rj - (rj - Rs) * 1.0 * Math.cos(s / L * Math.PI * 2) * dec;
      r += s * (space ? 0 : 0.045); out[i] = r; const c = (rj / Math.max(r - s * (space ? 0 : 0.045), 0.05)) ** 2.4, q = Math.max(pa, 0.0004 * pe) * c; put(i, clamp(gas.machOfPress(clamp(q / pc, 1e-7, 0.9)), 0.4, 9), q);
      const mix = 1 - Math.exp(-s / (space ? 60 : 16 * Rs + 4 * L)); T[i] += (1.6 - T[i]) * mix * (space ? 0.2 : 0.9); u[i] *= 1 - 0.55 * mix; rho[i] = p[i] / T[i];
    }
  } else for (let i = ls + 1; i < n; i++) { const s = D.x0 + i * D.h - xs, mix = 1 - Math.exp(-s / (7 * Rs)); out[i] = Rs + s * 0.13; put(i, m, pa); T[i] += (1.4 - T[i]) * mix; u[i] *= 1 - 0.7 * mix; rho[i] = p[i] / T[i]; }
  return info;
}

// ---------- A jet engine ----------
// e: a sim/jetEngine.js (n: shaft speed, air: flow, lit, mix …) · places along x: comp [first, last row], burn [front, end of the cans], turb [first, last row].
// u: 1 = the jet at full power. Pressure and heat rise row by row in the compressor, the fire adds heat at the same pressure, the turbine takes its share, the pipe turns the rest into speed.
export function jetFlow(D, e, { comp, burn, turb, squeeze, rise, full = 1, top = 8.3 }) {
  const { n, u, T, p, rho, out, wall, M } = D, P3 = squeeze(e.n), up = rise(e.n) / 288, hot = Math.max(0, (e.gas + 273) / 288 - 1 - up), T4 = 1 + up + hot, T5 = Math.max(1, T4 - up), pt = P3 * 0.96 * Math.max(0.05, 1 - up / T4 / 0.88) ** 3.5, Pe = Math.max(1, pt), Tj = T5 / Pe ** 0.2857, flow = e.air / full;
  for (let i = 0; i < n; i++) {
    const x = D.x0 + i * D.h, c = clamp((x - comp[0]) / (comp[1] - comp[0]), 0, 1), b = soft(burn[0], burn[1], x), t = clamp((x - turb[0]) / (turb[1] - turb[0]), 0, 1), z = soft(turb[1] + 0.25, D.xe, x);
    p[i] = x < burn[0] ? P3 ** c : t < 1 ? P3 * 0.96 * (Pe / (P3 * 0.96)) ** t : Pe * (1 / Pe) ** z; T[i] = x < burn[0] ? (1 + up * ((P3 ** c) ** 0.2857 - 1) / Math.max(1e-6, P3 ** 0.2857 - 1)) : t <= 0 ? 1 + up + hot * b : t < 1 ? T4 + (T5 - T4) * t : T5 + (Tj - T5) * z;
    if (x > D.xe) { const s = x - D.xe, mix = 1 - Math.exp(-s / (9 * D.Re)); out[i] = D.Re + s * 0.10; p[i] = 1; T[i] = Tj + (1.15 - Tj) * mix; }
    rho[i] = p[i] / T[i]; const v = flow / top / (rho[i] * (x > D.xe ? D.Re * D.Re : D.gasArea(i))); u[i] = v; if (x > D.xe) u[i] *= 1 - 0.6 * (1 - Math.exp(-(x - D.xe) / (9 * D.Re))); M[i] = 0;
  }
  return { P3, T4, T5, Tj, Pe };
}
