// Air round a wing, worked out from the wing's real shape: a panel method (Hess and Smith). The section's outline is cut into
// short straight panels; each blows a little air out or in, and all share one swirl. Their strengths are solved so that no air
// passes through the skin and the air leaves the back edge cleanly. That gives the speed of the air at any point, and from the
// speed the pressure. When the wing stalls, swirls (vortices) peel off its nose and its back edge, drift downstream and push
// each other and the smooth flow around: the messy wake of a real stalled wing.
//
// Units: the wing's chord is 1 and the wind is 1, so the same solution serves every wind speed and every slice of a tapering
// wing. x downstream, y up, origin at the pivot (a quarter of the way back). Angles in radians, nose up positive.
// Pure numbers, no three.js: garage/airflow.js runs the same formulas on the graphics chip for thousands of particles.
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ramp = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- Sections: a list of points clockwise from the back edge, along the underside to the nose and back over the top ----------
const halfT = (u, t) => 5 * t * (0.2969 * Math.sqrt(Math.max(u, 0)) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
// t: thickness, k: how much it is curved, belly: how much of the thickness lies below, flap: [where the hinge is, angle down]
export function section({ t = 0.145, k = 0.025, belly = 0.72, flat = 0, flap = null } = {}, n = 24, pivot = 0.25) {
  const at = (u, s) => {   // s: 1 top, -1 underside
    let h = flat ? flat * Math.sqrt(Math.max(0, 1 - (2 * clamp(u, 0, 1) - 1) ** 12)) / 2 : halfT(u, t) * (s > 0 ? 1 : belly);
    let x = u, y = k * 4 * u * (1 - u) + s * h;
    if (flap && u > flap[0]) { const hx = flap[0], hy = k * 4 * hx * (1 - hx), c = Math.cos(flap[1]), q = Math.sin(flap[1]), dx = x - hx, dy = y - hy; x = hx + dx * c + dy * q; y = hy - dx * q + dy * c; }
    return [x - pivot, y];
  };
  const us = Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos(Math.PI * i / n)) / 2), pts = [];
  if (flap) { let b = 1; us.forEach((u, i) => { if (Math.abs(u - flap[0]) < Math.abs(us[b] - flap[0])) b = i; }); us[b] = flap[0]; }
  for (let i = n; i >= 0; i--) pts.push(at(us[i], -1));
  for (let i = 1; i <= n; i++) pts.push(at(us[i], 1));
  return pts;   // first and last point are the back edge
}

export class PanelWing {
  constructor(shape) { this.vort = []; this.sep = 0; this.acc = 0; this.beat = 0; this.seed = 11; this.angle = 0; this.cl = null; this.shape(shape); }

  // A new outline (points as section() gives them, in the wing's own frame, nose to the left).
  shape(pts) {
    const n = this.n = pts.length - 1; this.pts = pts;
    this.ax = new Float64Array(n); this.ay = new Float64Array(n); this.bx = new Float64Array(n); this.by = new Float64Array(n); this.tx = new Float64Array(n); this.ty = new Float64Array(n); this.len = new Float64Array(n); this.src = new Float64Array(n); this.gam = 0;
    this.cx = new Float64Array(n); this.cy = new Float64Array(n); this.rhs = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay); this.len[i] = l; }
    this.edge = this.len.reduce((a, b) => a + b, 0); this.place(0); this.factor(); this.place(this.angle);
  }
  // Turn the outline to an angle. The panels are kept in the tunnel's frame, so the wind is always (1, 0).
  place(angle) {
    this.angle = angle; const c = Math.cos(angle), s = Math.sin(angle), P = this.pts;
    for (let i = 0; i < this.n; i++) {
      const [x0, y0] = P[i], [x1, y1] = P[i + 1]; this.ax[i] = x0 * c + y0 * s; this.ay[i] = y0 * c - x0 * s; this.bx[i] = x1 * c + y1 * s; this.by[i] = y1 * c - x1 * s;
      this.tx[i] = (this.bx[i] - this.ax[i]) / this.len[i]; this.ty[i] = (this.by[i] - this.ay[i]) / this.len[i]; this.cx[i] = (this.ax[i] + this.bx[i]) / 2; this.cy[i] = (this.ay[i] + this.by[i]) / 2;
    }
  }
  // What panel j does at a point, per unit of strength: L along its own direction, B across it, for a panel that blows;
  // a panel that swirls does the same, turned by a quarter.
  unit(j, x, y) {
    const x1 = x - this.ax[j], y1 = y - this.ay[j], x2 = x - this.bx[j], y2 = y - this.by[j], tx = this.tx[j], ty = this.ty[j];
    this.L = Math.log((x1 * x1 + y1 * y1 + 1e-12) / (x2 * x2 + y2 * y2 + 1e-12)) / (2 * TAU);
    this.B = Math.atan2((y1 * tx - x1 * ty) * this.len[j], x1 * x2 + y1 * y2) / TAU;
  }
  // The equations do not depend on the angle, so they are solved once per shape (the inverse matrix is kept).
  factor() {
    const n = this.n, m = n + 1, A = Array.from({ length: m }, () => new Float64Array(2 * m));
    for (let i = 0; i < n; i++) {
      const nx = -this.ty[i], ny = this.tx[i]; let g = 0;
      for (let j = 0; j < n; j++) { if (i === j) { A[i][j] = 0.5; continue; } this.unit(j, this.cx[i], this.cy[i]); const t = this.tx[j] * nx + this.ty[j] * ny, q = -this.ty[j] * nx + this.tx[j] * ny; A[i][j] = this.L * t + this.B * q; g += -this.B * t + this.L * q; }
      A[i][n] = g;
    }
    for (const i of [0, n - 1]) for (let j = 0; j < n; j++) {   // the same speed on both sides of the back edge
      const tx = this.tx[i], ty = this.ty[i]; let L = 0, B = 0.5; if (i !== j) { this.unit(j, this.cx[i], this.cy[i]); L = this.L; B = this.B; }
      const t = this.tx[j] * tx + this.ty[j] * ty, q = -this.ty[j] * tx + this.tx[j] * ty; A[n][j] += L * t + B * q; A[n][n] += -B * t + L * q;
    }
    for (let i = 0; i < m; i++) A[i][m + i] = 1;
    for (let c = 0; c < m; c++) {   // Gauss and Jordan
      let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; if (p !== c) { const h = A[p]; A[p] = A[c]; A[c] = h; }
      const d = 1 / A[c][c]; for (let k = c; k < 2 * m; k++) A[c][k] *= d;
      for (let r = 0; r < m; r++) if (r !== c && A[r][c]) { const f = A[r][c]; for (let k = c; k < 2 * m; k++) A[r][k] -= f * A[c][k]; }
    }
    this.inv = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) this.inv[i * m + j] = A[i][m + j];
  }
  // Strengths for a wind (ux, uy) and the swirls that float about.
  solve(ux = 1, uy = 0) {
    const n = this.n, m = n + 1, R = this.rhs, V = this.vort, o = [0, 0]; this.ux = ux; this.uy = uy; let kut = 0;
    for (let i = 0; i < n; i++) { let u = ux, v = uy; if (V.length) { this.swirls(this.cx[i], this.cy[i], o); u += o[0]; v += o[1]; } R[i] = u * this.ty[i] - v * this.tx[i]; if (i === 0 || i === n - 1) kut -= u * this.tx[i] + v * this.ty[i]; }
    R[n] = kut; for (let i = 0; i < m; i++) { let s = 0; const q = i * m; for (let j = 0; j < m; j++) s += this.inv[q + j] * R[j]; if (i < n) this.src[i] = s; else this.gam = s; }
    // Stalled: the wing and the swirls that still hang over it hold as much together as the lift says (cl), no more.
    if (this.sep > 0 && this.cl != null) { let near = this.cl / 2; for (const p of V) near += p.g * (1 - ramp(0.7, 1.7, p.x)); const d = (-near / this.edge - this.gam) * Math.min(1, this.sep * 1.2) / this.inv[m * m - 1]; this.gam += this.inv[m * m - 1] * d; for (let i = 0; i < n; i++) this.src[i] += this.inv[i * m + n] * d; }
    return this;
  }
  get circulation() { return -this.gam * this.edge; }   // clockwise, that is: lifting. Lift coefficient = 2 × this.
  swirls(x, y, out, skip = -1) { let u = 0, v = 0; const V = this.vort; for (let i = 0; i < V.length; i++) if (i !== skip) { const p = V[i], dx = x - p.x, dy = y - p.y, g = p.g / (TAU * (dx * dx + dy * dy + p.c)); u -= g * dy; v += g * dx; } out[0] = u; out[1] = v; return out; }
  // The air's velocity at a point (1 = the wind). this.in tells whether the point lies inside the wing.
  vel(x, y, out = [0, 0], skip = -1) {
    let u = this.ux, v = this.uy, turn = 0; if (this.vort.length) { this.swirls(x, y, out, skip); u += out[0]; v += out[1]; }
    for (let j = 0; j < this.n; j++) { this.unit(j, x, y); const s = this.src[j], g = this.gam, t = s * this.L - g * this.B, q = s * this.B + g * this.L; u += t * this.tx[j] - q * this.ty[j]; v += t * this.ty[j] + q * this.tx[j]; turn += this.B; }
    this.in = Math.abs(turn) > 0.5; out[0] = u; out[1] = v; return out;
  }
  // Nearest point of the skin: { d: distance (negative inside), x, y, nx, ny, i }.
  near(x, y) {
    let d2 = 1e9, bx = 0, by = 0, bi = 0, turn = 0;
    for (let j = 0; j < this.n; j++) { const rx = x - this.ax[j], ry = y - this.ay[j], s = clamp(rx * this.tx[j] + ry * this.ty[j], 0, this.len[j]), px = this.ax[j] + this.tx[j] * s, py = this.ay[j] + this.ty[j] * s, e = (x - px) ** 2 + (y - py) ** 2; if (e < d2) { d2 = e; bx = px; by = py; bi = j; } this.unit(j, x, y); turn += this.B; }
    const inside = Math.abs(turn) > 0.5; return { d: (inside ? -1 : 1) * Math.sqrt(d2), x: bx, y: by, nx: -this.ty[bi], ny: this.tx[bi], i: bi };
  }
  // Pressure at the middle of panel i: 1 where the air stops, 0 as in the free wind, negative where it hurries.
  cp(i) { const nx = -this.ty[i], ny = this.tx[i], e = 0.004, o = this.vel(this.cx[i] + nx * e, this.cy[i] + ny * e, [0, 0]); return 1 - (o[0] * o[0] + o[1] * o[1]); }
  // A point on the skin, u from the nose (0) to the back edge (1): { x, y, nx, ny, i }
  skin(u, top = true) {
    const h = this.n / 2, f = Math.acos(1 - 2 * clamp(u, 0, 1)) / Math.PI * h, i = clamp(Math.floor(f), 0, h - 1), w = f - i, j = top ? h + i : h - 1 - i, k = top ? w : 1 - w;
    return { x: this.ax[j] + (this.bx[j] - this.ax[j]) * k, y: this.ay[j] + (this.by[j] - this.ay[j]) * k, nx: -this.ty[j], ny: this.tx[j], i: j };
  }

  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  // Let the time pass (in chords travelled by the wind). sep: how much of the top has let go (0..1): the air first lets go at
  // the back edge, then further and further forward, up to `nose`. From there and from the back edge two layers of small swirls
  // roll up behind the wing, turning against each other. Between them the air hangs about, slow and muddled: that is a stall.
  // cl: the lift coefficient the flow has to add up to when it is stalled.
  step(dt, { sep = 0, nose = 0.05, onset = [1, 0], reach = 3.2, cl = null } = {}) {
    const V = this.vort, o = [0, 0], every = 0.07; this.sep = sep; this.cl = cl;
    this.beat = (this.beat + dt * 0.52) % 1; const sway = 0.34 * sep * Math.sin(TAU * this.beat);   // the two layers take turns: big swirls form one after the other
    if (sep > 0.03) {
      this.acc += dt; let guard = 0;
      while (this.acc > every && guard++ < 4) {
        this.acc -= every; const at = clamp(1 - 1.2 * sep, nose, 0.93), U = 1.06 + 0.24 * sep, g = 0.5 * U * U * every, lift = 0.035 + 0.02 * sep;
        const s = this.skin(at + 0.02 * this.rnd(), true), e = this.skin(1, false), r = 0.88 + 0.24 * this.rnd();
        V.push({ x: s.x + s.nx * lift, y: s.y + s.ny * lift, g0: -g * r * (1 + sway), g: 0, c: 0.0026, t: 0 }, { x: e.x + 0.03, y: e.y - 0.012, g0: g * r * (1 - sway), g: 0, c: 0.0026, t: 0 });
      }
    } else this.acc = 0;
    this.solve(onset[0], onset[1]);
    if (!V.length) return;
    for (let i = 0; i < V.length; i++) { const p = V[i]; this.vel(p.x, p.y, o, i); const m = Math.hypot(o[0], o[1]), k = m > 2.4 ? 2.4 / m : 1; p.nx = p.x + o[0] * k * dt; p.ny = p.y + o[1] * k * dt; }
    for (const p of V) {
      p.x = p.nx; p.y = p.ny; p.t += dt; p.c = 0.0026 + 0.0045 * p.t; p.g = p.g0 * Math.min(1, p.t / 0.06) * Math.exp(-p.t / 5) * clamp((reach - p.x) / 0.8, 0, 1);
      if (p.x < 1.1 && Math.abs(p.y) < 0.7) { const q = this.near(p.x, p.y); if (q.d < 0.022) { p.x = q.x + q.nx * 0.022; p.y = q.y + q.ny * 0.022; p.g0 *= Math.exp(-dt * 2); } }   // on the skin friction eats them up
    }
    this.vort = V.filter(p => p.x < reach && Math.abs(p.y) < 2 && p.t < 9);
  }
}

// ---------- The three wings of the lesson, with the numbers they lift by ----------
// zero: angle with no lift · stall: where the air lets go of the top · cl(a): lift, from the curve the racer flies on
import { liftCoef } from './physics3d.js';
const D2R = Math.PI / 180;
export const WINGS = {
  racer: { name: 'The racer’s wing', shape: { t: 0.145, k: 0.025 }, zero: -2.5, stall: 15.5, k: 1, cd0: 0.012, nose: 0.05, sag: 0.34 },
  board: { name: 'A flat board', shape: { flat: 0.034, k: 0 }, zero: 0, stall: 10.5, k: 0.84, cd0: 0.022, nose: 0.015, sag: 0.4 },
  thick: { name: 'A thick wing', shape: { t: 0.24, k: 0.05, belly: 0.6 }, zero: -5, stall: 18, k: 1.04, cd0: 0.028, nose: 0.12, sag: 0.3 },
};
export const letGo = (w, a) => ramp(w.stall - 1.2, w.stall + 2.6, Math.abs(a));   // how much of the top has let go
export function liftAt(w, a) { const s = 17.5 / (w.stall - w.zero), cl = w.k * liftCoef((a - w.zero) * s - 2.5) / s, g = letGo(w, a); return cl * (1 - w.sag * g * g); }
export function dragAt(w, a, cl = liftAt(w, a)) { return w.cd0 + 0.045 * cl * cl + letGo(w, a) * (0.12 + 1.1 * Math.sin(Math.abs(a) * D2R) ** 2); }

// The flow that belongs to a lift: behind a wing of finite span all air sinks a little, so the wing meets a slightly
// falling wind. Returns the wind's direction for step().
export function onsetFor(P, w, a, cl = liftAt(w, a)) {
  const V = P.vort, k = P.sep, s = a * D2R; if (P.angle !== s) P.place(s); P.vort = []; P.sep = 0; P.solve(1, 0); const c0 = 2 * P.circulation; P.solve(0, 1); const c1 = 2 * P.circulation; P.vort = V; P.sep = k;   // lift at this angle, and per unit of rising wind
  return [1, clamp((cl - c0) / c1, -0.09 - 0.05 * letGo(w, a), 0.05)];
}
