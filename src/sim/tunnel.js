// The wind tunnel: how hard three paper wings lift, and how the air moves around them.
//
// Forces use the lift curve the plane flies on (liftCoef in physics3d.js), stretched for each wing. The picture of the
// air is worked out, not drawn: each wing is a Joukowski shape, so the smooth flow around it is exact (a circle mapped
// into a wing, with just enough circulation for the air to leave the back edge cleanly). When the wing stalls, the air
// lets go of the top: swirls (vortices) peel off the front and the back edge, drift downstream and push each other
// around, which makes the messy wake real stalled wings have.
import { liftCoef } from './physics3d.js';

const D2R = Math.PI / 180, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// zero: angle with no lift · stall: where the lift peaks and the air lets go · k: how steeply lift grows
// mx, my: the circle's centre (thickness and curve of the wing) · sepAt: where on the top the air lets go (0 front, 1 back)
export const WINGS = {
  flat: { name: 'Flat card', zero: 0, stall: 11, k: 0.84, cd0: 0.022, mx: -0.022, my: 0, sepAt: 0.0 },
  curved: { name: 'Curved wing', zero: -4, stall: 15.5, k: 1, cd0: 0.024, mx: -0.075, my: 0.17, sepAt: 0.05 },
  thick: { name: 'Thick wing', zero: -1.5, stall: 19, k: 0.84, cd0: 0.05, mx: -0.17, my: 0.06, sepAt: 0.12 },
};
export const AREA = 0.1, RHO = 1.225, G = 9.81;   // a paper wing 25 cm × 40 cm

export function liftOf(wing, a) { const w = WINGS[wing], s = 17.5 / (w.stall - w.zero); return w.k * liftCoef((a - w.zero) * s - 2.5) / s; }
export const breakUp = (wing, a) => smooth(WINGS[wing].stall - 1.2, WINGS[wing].stall + 2.6, a);   // how much of the top has let go (0..1)
// Lift and drag in newtons at wind v (m/s) and wing angle a (degrees).
export function wingForces(wing, v, a) {
  const s = breakUp(wing, Math.abs(a)), cl = liftOf(wing, a) * (1 - 0.34 * s * s), cd = WINGS[wing].cd0 + 0.045 * cl * cl + s * (0.12 + 1.1 * Math.sin(Math.abs(a) * D2R) ** 2), q = 0.5 * RHO * v * v * AREA;
  return { L: q * cl, D: q * cd, cl, cd, stalled: a > WINGS[wing].stall + 0.4 };
}

// The flow, in units where the wing is about 4 long and the wind is 1. Positions are measured from the pivot (a quarter
// of the way back), x downstream, y up.
export class WingFlow {
  constructor(wing) { this.wing(wing); this.vort = []; this.sep = 0; this.a = 0; this.gb = 0; this.acc = 0; this.k = 0; this.seed = 7; this.set(0, 0); }
  wing(id) {
    const w = WINGS[id]; this.id = id; this.mx = w.mx; this.my = w.my; this.rho = Math.hypot(1 - w.mx, w.my); this.vort = [];
    const o = this.outline(200); this.x0 = Math.min(...o.map(p => p[0])); this.x1 = 2; this.chord = 2 - this.x0;
    this.px = this.x0 + this.chord * 0.27; const near = o.filter(p => Math.abs(p[0] - this.px) < 0.08); this.py = near.reduce((s, p) => s + p[1], 0) / near.length;
  }
  // The wing's outline in its own frame (before tilting), n points from the back edge over the top to the front and back.
  outline(n = 120) { const p = [], a0 = Math.atan2(-this.my, 1 - this.mx); for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, zx = this.mx + this.rho * Math.cos(a), zy = this.my + this.rho * Math.sin(a), d = zx * zx + zy * zy; p.push([zx + zx / d, zy - zy / d]); } return p; }
  // The same outline measured from the pivot.
  shape(n = 120) { return this.outline(n).map(([x, y]) => [x - this.px, y - this.py]); }
  set(aDeg, sep) { this.a = aDeg * D2R; this.ca = Math.cos(this.a); this.sa = Math.sin(this.a); this.sep = sep; }
  // Tunnel point (from the pivot) → the circle plane. Leaves the result in this.zx, zy (and the body point in bx, by).
  toCircle(x, y) {
    const bx = this.ca * x - this.sa * y + this.px, by = this.sa * x + this.ca * y + this.py;   // turn into the wing's frame
    // ζ = (z ± √(z² − 4)) / 2, the root outside the circle
    const a = bx * bx - by * by - 4, b = 2 * bx * by, m = Math.hypot(a, b); let sx = Math.sqrt(Math.max(0, (m + a) / 2)), sy = Math.sqrt(Math.max(0, (m - a) / 2)); if (b < 0) sy = -sy;
    const x1 = (bx + sx) / 2, y1 = (by + sy) / 2, x2 = (bx - sx) / 2, y2 = (by - sy) / 2, d1 = (x1 - this.mx) ** 2 + (y1 - this.my) ** 2, d2 = (x2 - this.mx) ** 2 + (y2 - this.my) ** 2;
    if (d1 >= d2) { this.zx = x1; this.zy = y1; } else { this.zx = x2; this.zy = y2; }
    this.in = Math.max(d1, d2) < this.rho * this.rho * 0.998; this.bx = bx; this.by = by;
  }
  // dF/dζ of the smooth flow without circulation, plus the swirls and their mirror images.
  wOf(zx, zy, skip = -1) {
    const dx = zx - this.mx, dy = zy - this.my, r2 = dx * dx + dy * dy, r4 = r2 * r2, q = this.rho * this.rho;
    // e^{−iα} − ρ² e^{iα} / ζ'²,   1/ζ'² = conj(ζ')² / |ζ'|⁴
    const ix = (dx * dx - dy * dy) / r4, iy = -2 * dx * dy / r4; let u = this.ca - q * (this.ca * ix - this.sa * iy), v = -this.sa - q * (this.ca * iy + this.sa * ix);
    for (let i = 0; i < this.vort.length; i++) {
      const p = this.vort[i], g = p.g / TAU; if (i !== skip) { const ax = zx - p.zx, ay = zy - p.zy, d = ax * ax + ay * ay + p.c2; u += g * ay / d; v += g * ax / d; }   // i·g/(ζ−ζk) = g (ay + i ax)/d
      const cx = zx - p.ix, cy = zy - p.iy, e = cx * cx + cy * cy + 0.004; u -= g * cy / e; v -= g * cx / e;
    }
    this.u = u; this.v = v;
  }
  // The circulation that lets the air leave the back edge cleanly.
  kutta() { this.wOf(1, 0); const dx = 1 - this.mx, dy = -this.my; /* i·Γ/(2πζ') = −W → Γ = Re(i·2πζ'·W) */ this.gb = TAU * -(dx * this.v + dy * this.u); this.gb *= 1 - 0.42 * this.sep; }
  // Air velocity (1 = the wind) at a point measured from the pivot.
  vel(x, y, out, skip = -1) {
    this.toCircle(x, y); let zx = this.zx, zy = this.zy; const dx0 = zx - this.mx, dy0 = zy - this.my, r = Math.hypot(dx0, dy0) || 1; if (r < this.rho * 1.0005) { zx = this.mx + dx0 / r * this.rho * 1.0005; zy = this.my + dy0 / r * this.rho * 1.0005; }
    this.wOf(zx, zy, skip); const dx = zx - this.mx, dy = zy - this.my, d = dx * dx + dy * dy, g = this.gb / TAU; let u = this.u + g * dy / d, v = this.v + g * dx / d;
    // divide by dz/dζ = 1 − 1/ζ²
    const s = (zx * zx + zy * zy) ** 2, jx = 1 - (zx * zx - zy * zy) / s, jy = 2 * zx * zy / s, j = jx * jx + jy * jy + 0.0025; const wu = (u * jx + v * jy) / j, wv = (v * jx - u * jy) / j;
    // w = u − iv in the wing's frame → turn back into the tunnel's
    const bu = wu, bv = -wv; let ox = this.ca * bu + this.sa * bv, oy = -this.sa * bu + this.ca * bv; const m = Math.hypot(ox, oy); if (m > 3) { ox *= 3 / m; oy *= 3 / m; }
    out[0] = ox; out[1] = oy; return out;
  }
  // Surface point at share t of the top (or bottom) from front to back: [x, y, nx, ny] in the tunnel's frame.
  surface(t, top = true) {
    const aT = Math.atan2(-this.my, 1 - this.mx), aL = Math.PI - aT * 0.2, th = top ? aL + (aT - aL) * Math.acos(1 - 2 * t) / Math.PI : -aL + (aT + aL) * Math.acos(1 - 2 * t) / Math.PI;
    const f = a => { const zx = this.mx + this.rho * Math.cos(a), zy = this.my + this.rho * Math.sin(a), d = zx * zx + zy * zy; return [zx + zx / d - this.px, zy - zy / d - this.py]; };
    const p = f(th), q = f(th + 0.01), dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; const nx = dy / l, ny = -dx / l;
    return [this.ca * p[0] + this.sa * p[1], -this.sa * p[0] + this.ca * p[1], this.ca * nx + this.sa * ny, -this.sa * nx + this.ca * ny];
  }
  // Pressure there: 0 = still air's, negative = less (sucks), 1 = the full stop at the nose.
  cp(t, top) { const s = this.surface(t, top), v = this.vel(s[0] + s[2] * 0.03, s[1] + s[3] * 0.03, [0, 0]); return 1 - (v[0] * v[0] + v[1] * v[1]); }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  // Let time pass: shed swirls when stalled and carry them along.
  step(dt, max = 150) {
    const V = this.vort, o = [0, 0];
    if (this.sep > 0.03) {
      this.acc += dt; const every = 0.16;
      while (this.acc > every) {
        this.acc -= every; const w = WINGS[this.id], s = this.surface(w.sepAt + 0.03 * this.rnd(), true), e = this.surface(0.995, false), k = this.sep;
        const v = this.vel(s[0] + s[2] * 0.12, s[1] + s[3] * 0.12, o), us = clamp(Math.hypot(v[0], v[1]), 1, 1.75), gs = 0.62 * us * us * every * k * (0.9 + 0.2 * this.rnd());
        V.push({ x: s[0] + s[2] * 0.22 - 0.05, y: s[1] + s[3] * 0.22, g: gs, t: 0, c2: 0.03 }, { x: e[0] + 0.1, y: e[1] - 0.02, g: -gs * (0.9 + 0.2 * this.rnd()), t: 0, c2: 0.03 });
      }
    }
    while (V.length > max) V.shift();
    for (const p of V) { this.toCircle(p.x, p.y); const dx = this.zx - this.mx, dy = this.zy - this.my, r = Math.max(this.rho * 1.02, Math.hypot(dx, dy)), l = Math.hypot(dx, dy) || 1; p.zx = this.mx + dx / l * r; p.zy = this.my + dy / l * r; p.ix = this.mx + dx / l * this.rho * this.rho / r; p.iy = this.my + dy / l * this.rho * this.rho / r; }
    this.kutta();
    for (let i = 0; i < V.length; i++) { const p = V[i]; this.vel(p.x, p.y, o, i); p.nx = p.x + o[0] * dt; p.ny = p.y + o[1] * dt; }
    for (const p of V) { p.x = p.nx; p.y = p.ny; p.t += dt; p.g *= Math.exp(-dt / 16); p.c2 = 0.03 + p.t * 0.012; this.pushOut(p, 0.05); }
    this.vort = V.filter(p => p.x < 13 && Math.abs(p.y) < 7);
  }
  // Keep a point out of the wing. d: how far off the surface at least. Returns true if it was moved.
  pushOut(p, d = 0.03) { this.toCircle(p.x, p.y); const dx = this.zx - this.mx, dy = this.zy - this.my, r = Math.hypot(dx, dy) || 1, R = this.rho * (1 + d); if (r >= R && !this.in) return false;
    const zx = this.mx + dx / r * R, zy = this.my + dy / r * R, m = zx * zx + zy * zy, bx = zx + zx / m - this.px, by = zy - zy / m - this.py; p.x = this.ca * bx + this.sa * by; p.y = -this.sa * bx + this.ca * by; return true; }
}
