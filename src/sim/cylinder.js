// The gas in the top cylinder of the radial engine, in the plane of its cut (tools/build_engine.py): from the air in front of the horn, through
// throat, throttle and inlet valve, into the cylinder and out through the exhaust pipe. Pure code, no three.js.
//
//   The flow     a grid of cells; the walls, the valves, the throttle plate and the piston cut through them. Each step the wind is carried along by
//                itself and then corrected (one equation for every cell) so that just as much gas leaves a cell as enters it, or a bit more where
//                gas swells (burning, passing the throttle) and less where it is squeezed. So jets, eddies and the tumble in the cylinder come by themselves.
//   The gas      a few thousand particles, each the same amount of gas, with its own heat and its own share of petrol. They ride the wind, push each other
//                apart, and what they take up of room follows from heat and pressure. Their number and heat give the pressure that turns the crank.
//   The petrol   drops torn off the jet by the wind in the throat; they shrink, and the gas around them takes up what they lose
//   The flame    starts at the plug and jumps from particle to particle, fastest in the right mixture
//
// Units: 1 = one bore. u to the right (exhaust side), v up; crank axis at 0, 0. Pressure and heat: 1 = calm air outside. Angles of the four strokes in
// degrees: 0 top, sucking … 180 … squeezing … 360 top, burning … 540 … blowing out … 720. Time is what is shown (slow motion), and sound is slowed
// down with it, a little more than it should be, so that the exhaust rushes out over 40 degrees of the crank and not 10.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), D2R = Math.PI / 180;
export const CYL = { crank: 0.55, rod: 2.2, crown: 0.36, r: 0.5, deck: 3.2, cap: 3.033, capR: 0.527, seat: [0.25, 3.47], ax: [0.574, 0.819], disc: 0.2, lift: 0.14, plug: [0, 3.5], throat: -2.35, throttle: [-2.0, 3.87], jet: [-2.35, 3.93], pipeV: 3.87 };
const PIPE_IN = [[-0.222, 3.43, 0.17], [-0.25, 3.47, 0.17], [-0.42, 3.72, 0.17], [-0.75, 3.85, 0.19], [-1.2, 3.87, 0.2], [-2.1, 3.87, 0.2], [-2.35, 3.87, 0.14], [-2.62, 3.87, 0.2], [-3.3, 3.87, 0.32]];
const PIPE_EX = [[0.222, 3.43, 0.17], [0.25, 3.47, 0.17], [0.42, 3.72, 0.17], [0.75, 3.85, 0.19], [1.2, 3.87, 0.2], [2.0, 3.97, 0.2], [2.9, 4.1, 0.2]];
export const PIPES = { in: PIPE_IN, ex: PIPE_EX };

// The crown of the piston and how fast it moves with the crank (deg from the top; per radian).
export const crownAt = deg => { const a = deg * D2R, s = Math.sin(a); return CYL.crank * Math.cos(a) + Math.sqrt(CYL.rod ** 2 - (CYL.crank * s) ** 2) + CYL.crown; };
export const crownRate = deg => { const a = deg * D2R, s = Math.sin(a), c = Math.cos(a), k = CYL.crank; return -k * s - k * k * s * c / Math.sqrt(CYL.rod ** 2 - k * k * s * s); };
const CAP_AREA = (() => { let a = 0; for (let i = 0; i < 200; i++) { const v = CYL.deck + (CYL.cap + CYL.capR - CYL.deck) * (i + 0.5) / 200; a += 2 * Math.sqrt(Math.max(0, CYL.capR ** 2 - (v - CYL.cap) ** 2)) * (CYL.cap + CYL.capR - CYL.deck) / 200; } return a; })();
export const roomAt = deg => 2 * CYL.r * (CYL.deck - crownAt(deg)) + CAP_AREA;   // the room above the piston
export const wrap = deg => ((deg % 720) + 720) % 720;
const hump = (deg, open, close) => { let x = wrap(deg - open), w = wrap(close - open); return x < w ? Math.min(1, 1.35 * Math.sin(Math.PI * x / w)) : 0; };
const soft = x => x * x * (3 - 2 * x);
export const liftIn = deg => soft(hump(deg, 706, 222)), liftEx = deg => soft(hump(deg, 498, 14));   // 0 … 1
// How thick the air is behind the throttle (1 = as outside), for a flap that is open so far.
export const behind = open => 0.24 + 0.74 * open ** 0.8, openFor = share => clamp((share * behind(1) - 0.24) / 0.74, 0, 1) ** 1.25;   // openFor: how far to open it for a share of a full gulp
export const strokeAt = deg => Math.floor(wrap(deg) / 180);   // 0 suck, 1 squeeze, 2 bang, 3 blow

const G = 1.35, K = (G - 1) / G, HOT = 6.4;   // how gas heats up when squeezed; how much hotter burning the right mixture makes it
// How fast a flame runs through a mixture (1 = just right): nothing under 0.55 or over 1.9.
export const flameSpeed = m => Math.max(0, m < 1.08 ? 1 - ((1.08 - m) / 0.53) ** 2 : 1 - ((m - 1.08) / 0.82) ** 2);

function distSeg(u, v, a, b) { const du = b[0] - a[0], dv = b[1] - a[1], k = clamp(((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv), 0, 1); return a[2] + (b[2] - a[2]) * k - Math.hypot(u - a[0] - du * k, v - a[1] - dv * k); }
// How far inside the hollow space a point is (metres of bore; negative: in the metal), valves, plate and piston left out.
export function hollow(u, v) {
  let d = -9; d = Math.max(d, Math.min(CYL.r - Math.abs(u), v - 1.6, 3.24 - v));
  const c = CYL.capR - Math.hypot(u, v - CYL.cap); d = Math.max(d, v >= CYL.deck ? c : Math.min(c, CYL.r - Math.abs(u)));
  for (const P of [PIPE_IN, PIPE_EX]) for (let i = 0; i < P.length - 1; i++) d = Math.max(d, distSeg(u, v, P[i], P[i + 1]));
  d = Math.max(d, Math.min(-3.29 - u, 0.72 - Math.abs(v - 3.87)), Math.min(u - 2.89, 0.62 - Math.abs(v - 4.02)));
  return d;
}
// Half the depth of the hollow at a place: how far the gas reaches back behind the cut.
export function depthAt(u, v) {
  if (v < CYL.deck && Math.abs(u) < CYL.r) return Math.sqrt(CYL.r * CYL.r - u * u);
  const c = CYL.capR ** 2 - u * u - (v - CYL.cap) ** 2; if (c > 0) return Math.sqrt(c);
  let best = -9, w = 0.17; for (const P of [PIPE_IN, PIPE_EX]) for (let i = 0; i < P.length - 1; i++) { const d = distSeg(u, v, P[i], P[i + 1]); if (d > best) { best = d; const a = P[i], b = P[i + 1], k = clamp(((u - a[0]) * (b[0] - a[0]) + (v - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), 0, 1); w = a[2] + (b[2] - a[2]) * k; } }
  const off = w - best; return best > 0 ? Math.sqrt(Math.max(0, w * w - off * off)) : 0.15;
}

export class Cylinder {
  // h: cell size (0.05, or 0.0625 for phones) · gap: distance between particles of calm air
  constructor({ h = 0.05, gap = 0.04, max = 4200, seed = 7 } = {}) {
    Object.assign(this, { h, gap, max }); const x0 = this.x0 = -CYL.r - Math.ceil(3.4 / h) * h, y0 = this.y0 = CYL.deck - (Math.ceil(1.19 / h - 1e-6) + 2) * h, nx = this.nx = Math.ceil((3.55 - x0) / h), ny = this.ny = Math.ceil((4.62 - y0) / h), n = nx * ny, m = this.m = nx + 1, nn = m * (ny + 1); this.n = n;
    const F = k => new Float32Array(k); this.still = F(nn); this.phi = F(nn); this.U = F(nn); this.V = F(nn); this.U1 = F(nn); this.V1 = F(nn); this.au = F(nn); this.av = F(nn);   // all on the same (nx + 1) wide lattice: node (i, j), face u left of cell (i, j), face v below it
    this.p = F(nn); this.b = F(nn); this.ad = F(nn); this.pre = F(nn); this.r = F(nn); this.z = F(nn); this.s = F(nn); this.q = F(nn); this.swell = F(nn); this.area = F(nn); this.type = new Uint8Array(nn); this.comp = new Int16Array(nn); this.act = new Int32Array(n); this.na = 0; this.inCyl = new Uint8Array(nn); this.okU = new Uint8Array(nn); this.okV = new Uint8Array(nn);
    this.deep = F(nn); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { this.still[j * m + i] = hollow(x0 + i * h, y0 + j * h); this.deep[j * m + i] = depthAt(x0 + i * h, y0 + j * h); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const u = x0 + (i + 0.5) * h, v = y0 + (j + 0.5) * h; this.inCyl[j * m + i] = (Math.abs(u) < CYL.r && v < CYL.deck) || (v >= CYL.deck && Math.hypot(u, v - CYL.cap) < CYL.capR) ? 1 : 0; }
    // Particles: place, depth behind the cut (share), heat (as if at outside pressure), petrol in it (1 = just right), burnt (0 … 1), about to catch fire, fade
    this.x = F(max); this.y = F(max); this.d = F(max); this.heat = F(max); this.fuel = F(max); this.burn = F(max); this.warm = F(max); this.fade = F(max); this.vx = F(max); this.vy = F(max); this.zone = new Uint8Array(max); this.live = new Uint8Array(max); this.free = []; this.count = 0; this.soot = F(max);
    this.drops = Array.from({ length: 260 }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, r: 0, d: 0 })); this.dripT = 0;
    this.deg = 0; this.press = 1; this.air = 1; this.throttle = 1; this.mix = 1; this.fire = 0; this.seed = seed; this.a0 = gap * gap; this.time = 0; this.peak = 1; this.sparkT = -1; this.sound = 42; this.flowIn = 0; this.lean = 0; this.man = 1;
    this.hs = 0.075; this.hw = Math.ceil((3.55 - x0) / this.hs) + 2; this.hh = Math.ceil((4.62 - y0) / this.hs) + 2; this.head = new Int32Array(this.hw * this.hh); this.next = new Int32Array(max);
    this.shape(); this.fill();
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  // Where the walls, the piston, the valves and the plate are now, and how open each side of each cell is.
  shape() {
    const { m, nx, ny, h, x0, y0, phi, still, au, av, type, area, inCyl } = this, yp = this.crown = crownAt(this.deg), li = this.li = liftIn(this.deg), le = this.le = liftEx(this.deg);
    phi.set(still);
    for (let j = 0; j <= ny; j++) { const v = y0 + j * h; if (v > CYL.deck) break; const d = v - yp; for (let i = 0; i <= nx; i++) { const k = j * m + i, u = x0 + i * h; if (Math.abs(u) <= CYL.r + 0.01 && phi[k] > d) phi[k] = d; } }
    const cut = (ax, ay, bx, by, w) => {   // a solid bar from a to b, half as thick as w
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - w - 0.1 - x0) / h)), i1 = Math.min(nx, Math.ceil((Math.max(ax, bx) + w + 0.1 - x0) / h)), j0 = Math.max(0, Math.floor((Math.min(ay, by) - w - 0.1 - y0) / h)), j1 = Math.min(ny, Math.ceil((Math.max(ay, by) + w + 0.1 - y0) / h)), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = x0 + i * h - ax, v = y0 + j * h - ay, t = clamp((u * dx + v * dy) / l2, 0, 1), d = Math.hypot(u - dx * t, v - dy * t) - w, k = j * m + i; if (d < phi[k]) phi[k] = d; }
    };
    for (const [side, l] of [[-1, li], [1, le]]) { const [ax, ay] = CYL.ax, cx = side * (CYL.seat[0] - ax * CYL.lift * l), cy = CYL.seat[1] - ay * CYL.lift * l; const R = CYL.disc - (l < 0.02 ? -0.03 : 0.012); cut(cx - side * ay * R * -1, cy + ax * R * -1, cx + side * ay * R * -1, cy - ax * R * -1, 0.034); if (l < 0.02) cut(cx - side * -ay * R + side * ax * 0.05, cy - ax * R + ay * 0.05, cx + side * -ay * R + side * ax * 0.05, cy + ax * R + ay * 0.05, 0.034); }
    { const a = (1 - this.throttle) * 78 * D2R, c = Math.cos(a) * 0.18, s = Math.sin(a) * 0.18, [tu, tv] = CYL.throttle; cut(tu - c, tv - s, tu + c, tv + s, 0.022); }
    const fr = (a, b) => a > 0 ? b > 0 ? 1 : a / (a - b) : b > 0 ? b / (b - a) : 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = j * m + i; au[k] = j < ny ? fr(phi[k], phi[k + m]) : 0; av[k] = i < nx ? fr(phi[k], phi[k + 1]) : 0; if (au[k] < 0.04) au[k] = 0; if (av[k] < 0.04) av[k] = 0; }
    // Cells: 0 metal, 1 gas, 2 the open air outside (calm)
    this.na = 0; let cyl = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * m + i, a = (au[k] + au[k + 1] + av[k] + av[k + m]) / 4; if (a <= 0) { type[k] = 0; area[k] = 0; continue; } const u = x0 + (i + 0.5) * h; area[k] = a * h * h; const edge = i < 2 || i >= nx - 2 || ((u < -3.32 || u > 2.95) && (j < 2 || j >= ny - 2 || still[k - 2 * m] < 0 || still[k + 3 * m] < 0)); type[k] = edge ? 2 : 1; if (!edge) this.act[this.na++] = k; if (inCyl[k]) cyl += area[k]; }
    this.cylArea = cyl;
  }

  // The wind at a place (a mean of the four faces round it).
  windU(x, y) { const { h, m, nx, ny, U } = this, a = clamp((x - this.x0) / h, 0, nx - 0.001), b = clamp((y - this.y0) / h - 0.5, 0, ny - 1.001), i = a | 0, j = b | 0, s = a - i, t = b - j, k = j * m + i; return (U[k] * (1 - s) + U[k + 1] * s) * (1 - t) + (U[k + m] * (1 - s) + U[k + m + 1] * s) * t; }
  windV(x, y) { const { h, m, nx, ny, V } = this, a = clamp((x - this.x0) / h - 0.5, 0, nx - 1.001), b = clamp((y - this.y0) / h, 0, ny - 0.001), i = a | 0, j = b | 0, s = a - i, t = b - j, k = j * m + i; return (V[k] * (1 - s) + V[k + 1] * s) * (1 - t) + (V[k + m] * (1 - s) + V[k + m + 1] * s) * t; }
  inside(x, y) { const { h, m, nx, ny, phi } = this, a = clamp((x - this.x0) / h, 0, nx - 0.001), b = clamp((y - this.y0) / h, 0, ny - 0.001), i = a | 0, j = b | 0, s = a - i, t = b - j, k = j * m + i; return (phi[k] * (1 - s) + phi[k + 1] * s) * (1 - t) + (phi[k + m] * (1 - s) + phi[k + m + 1] * s) * t; }

  // How far the gas reaches back behind the cut at a place.
  depth(x, y) { const { h, m, nx, ny, deep } = this, a = clamp((x - this.x0) / h, 0, nx - 0.001), b = clamp((y - this.y0) / h, 0, ny - 0.001), i = a | 0, j = b | 0, s = a - i, t = b - j, k = j * m + i; return (deep[k] * (1 - s) + deep[k + 1] * s) * (1 - t) + (deep[k + m] * (1 - s) + deep[k + m + 1] * s) * t; }

  // One step of the wind. vp: the piston's speed.
  blow(dt, vp) {
    const { m, nx, ny, h, x0, y0, U, V, U1, V1, au, av, type, area, act, na, p, b, ad, pre, r, z, s, q, swell, comp, okU, okV } = this;
    // Carried along by itself.
    const half = dt / 2, drag = u => 1 / (1 + dt * (0.9 + 0.09 * Math.abs(u)));   // eddies die away, wild ones sooner
    for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) { const k = j * m + i; if (au[k] <= 0) { U1[k] = 0; continue; } const x = x0 + i * h, y = y0 + (j + 0.5) * h, u = U[k], v = (V[k] + V[k - 1] + V[k + m] + V[k + m - 1]) / 4, xm = x - u * half, ym = y - v * half; U1[k] = this.windU(x - this.windU(xm, ym) * dt, y - this.windV(xm, ym) * dt) * drag(u); }
    for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * m + i; if (av[k] <= 0) { V1[k] = 0; continue; } const x = x0 + (i + 0.5) * h, y = y0 + j * h, v = V[k], u = (U[k] + U[k + 1] + U[k - m] + U[k - m + 1]) / 4, xm = x - u * half, ym = y - v * half; V1[k] = this.windV(x - this.windU(xm, ym) * dt, y - this.windV(xm, ym) * dt) * drag(v); }
    // Eddies that the grid would smear out get a little of their spin back.
    { const curl = q, eps = 0.35 * h * dt; for (let a = 0; a < na; a++) { const k = act[a]; curl[k] = ((V1[k + 1] + V1[k + 1 + m] - V1[k - 1] - V1[k - 1 + m]) - (U1[k + m] + U1[k + m + 1] - U1[k - m] - U1[k - m + 1])) / (4 * h); }
      for (let a = 0; a < na; a++) { const k = act[a]; if (type[k - 1] !== 1 || type[k + 1] !== 1 || type[k - m] !== 1 || type[k + m] !== 1) continue; let gx = Math.abs(curl[k + 1]) - Math.abs(curl[k - 1]), gy = Math.abs(curl[k + m]) - Math.abs(curl[k - m]); const l = Math.hypot(gx, gy) + 1e-5; gx /= l; gy /= l; const w = clamp(curl[k], -160, 160) * eps * 0.5, fx = gy * w, fy = -gx * w; if (au[k] > 0) U1[k] += fx; if (au[k + 1] > 0) U1[k + 1] += fx; if (av[k] > 0) V1[k] += fy; if (av[k + m] > 0) V1[k + m] += fy; } }
    // What flows out of each cell too much or too little.
    const yp = this.crown; for (let a = 0; a < na; a++) {
      const k = act[a], i = k % m, j = (k / m) | 0, al = au[k], ar = au[k + 1], ab = av[k], at = av[k + m]; let out = ar * U1[k + 1] - al * U1[k] + at * V1[k + m] - ab * V1[k], d = 0;
      if (this.inCyl[k] && y0 + j * h < yp + 1e-6 && ab === 0) out -= vp;   // the crown pushes
      if (type[k - 1]) d += al; if (type[k + 1]) d += ar; if (type[k - m]) d += ab; if (type[k + m]) d += at; ad[k] = d; b[k] = swell[k] / h - out; comp[k] = 0;
    }
    // Spaces that nothing leads out of (the cylinder with both valves shut): what comes in must be squeezed evenly.
    const stack = this.stack ||= new Int32Array(this.n); let label = 0; for (let a = 0; a < na; a++) {
      const k0 = act[a]; if (comp[k0]) continue; label++; let top = 0, sum = 0, ar = 0, open = false; const from = this.cellsOf ||= new Int32Array(this.n); let c = 0; stack[top++] = k0; comp[k0] = label;
      while (top) { const k = stack[--top]; from[c++] = k; sum += b[k]; ar += area[k]; if (au[k] > 0) { const t = type[k - 1]; if (t === 2) open = true; else if (t === 1 && !comp[k - 1]) { comp[k - 1] = label; stack[top++] = k - 1; } } if (au[k + 1] > 0) { const t = type[k + 1]; if (t === 2) open = true; else if (t === 1 && !comp[k + 1]) { comp[k + 1] = label; stack[top++] = k + 1; } } if (av[k] > 0) { const t = type[k - m]; if (t === 2) open = true; else if (t === 1 && !comp[k - m]) { comp[k - m] = label; stack[top++] = k - m; } } if (av[k + m] > 0) { const t = type[k + m]; if (t === 2) open = true; else if (t === 1 && !comp[k + m]) { comp[k + m] = label; stack[top++] = k + m; } } }
      if (!open) for (let e = 0; e < c; e++) b[from[e]] -= sum * area[from[e]] / ar;
    }
    // Solve for the push between the cells (conjugate gradients with an incomplete Cholesky factor).
    const sideL = this.sideL ||= new Float32Array(type.length), sideB = this.sideB ||= new Float32Array(type.length); for (let k = m; k < type.length; k++) { const on = type[k] === 1; sideL[k] = on && type[k - 1] === 1 ? au[k] : 0; sideB[k] = on && type[k - m] === 1 ? av[k] : 0; }   // how open the side to the left and the one below are, 0 where one of the two cells is no gas: asked for dozens of times below
    let rr = 0, bb = 0; for (let a = 0; a < na; a++) { const k = act[a]; if (ad[k] < 1e-6) { p[k] = 0; pre[k] = 0; r[k] = 0; continue; } const L = type[k - 1] === 1 ? au[k] : 0, B = type[k - m] === 1 ? av[k] : 0; const pl = pre[k - 1], pb = pre[k - m]; let e = ad[k] - (L * pl) ** 2 - (B * pb) ** 2 - 0.97 * (L * (type[k - 1 + m] === 1 ? av[k - 1 + m] : 0) * pl * pl + B * (type[k - m + 1] === 1 ? au[k - m + 1] : 0) * pb * pb); if (e < 0.25 * ad[k]) e = ad[k]; pre[k] = 1 / Math.sqrt(e); }
    const mul = (o, v) => { for (let a = 0; a < na; a++) { const k = act[a]; o[k] = ad[k] * v[k] - sideL[k] * v[k - 1] - sideL[k + 1] * v[k + 1] - sideB[k] * v[k - m] - sideB[k + m] * v[k + m]; } };
    const solve = () => { for (let a = 0; a < na; a++) { const k = act[a]; z[k] = (r[k] + sideL[k] * pre[k - 1] * z[k - 1] + sideB[k] * pre[k - m] * z[k - m]) * pre[k]; } for (let a = na - 1; a >= 0; a--) { const k = act[a], e = pre[k]; z[k] = (z[k] + sideL[k + 1] * e * z[k + 1] + sideB[k + m] * e * z[k + m]) * e; } };
    for (let k = 0; k < p.length; k++) if (type[k] !== 1) { p[k] = 0; z[k] = 0; s[k] = 0; }
    mul(q, p); for (let a = 0; a < na; a++) { const k = act[a]; r[k] = ad[k] < 1e-6 ? 0 : b[k] - q[k]; rr += r[k] * r[k]; bb += b[k] * b[k]; } const tol = Math.max(bb, 1e-7) * 2e-5; let it = 0, sig = 0;
    if (rr > tol) { solve(); for (let a = 0; a < na; a++) { const k = act[a]; s[k] = z[k]; sig += z[k] * r[k]; }
      for (it = 1; it <= 60; it++) { mul(q, s); let sq = 0; for (let a = 0; a < na; a++) { const k = act[a]; sq += s[k] * q[k]; } if (!(Math.abs(sq) > 1e-20)) break; const al = sig / sq; rr = 0; for (let a = 0; a < na; a++) { const k = act[a]; p[k] += al * s[k]; r[k] -= al * q[k]; rr += r[k] * r[k]; } if (rr <= tol) break; solve(); let s2 = 0; for (let a = 0; a < na; a++) { const k = act[a]; s2 += z[k] * r[k]; } const be = s2 / sig; sig = s2; for (let a = 0; a < na; a++) { const k = act[a]; s[k] = z[k] + be * s[k]; } } }
    this.iter = it;
    // Correct the wind, and spread it a little way into the walls so that it can be read there.
    for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) { const k = j * m + i; okU[k] = 0; if (i > 0 && i < nx && au[k] > 0 && type[k] && type[k - 1]) { U[k] = U1[k] - (p[k] - p[k - 1]); okU[k] = 1; } else U[k] = 0; }
    for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) { const k = j * m + i; okV[k] = 0; if (j > 0 && j < ny && av[k] > 0 && type[k] && type[k - m]) { V[k] = V1[k] - (p[k] - p[k - m]); okV[k] = 1; } else V[k] = 0; }
    for (const [A, ok] of [[U, okU], [V, okV]]) for (let pass = 1; pass <= 2; pass++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) { const k = j * m + i; if (ok[k]) continue; const a = ok[k - 1], b = ok[k + 1], d = ok[k - m], e = ok[k + m]; if (!(a | b | d | e)) continue; let t = 0, c = 0; if (a && a <= pass) { t += A[k - 1]; c++; } if (b && b <= pass) { t += A[k + 1]; c++; } if (d && d <= pass) { t += A[k - m]; c++; } if (e && e <= pass) { t += A[k + m]; c++; } if (c) { A[k] = t / c; ok[k] = pass + 1; } }
  }

  // ---------- Pressure ----------
  // The room above the piston changes by dA while the valves let gas through: the new pressure (found by halving, it can be stiff).
  breathe(dt, dA, A) {
    const gi = this.li * CYL.lift * 1.6, ge = this.le * CYL.lift * 1.6, c = this.sound, T = this.meanHeat * this.press ** K, man = this.man;
    const w = (up, down) => { const r = Math.max(0.53, down / up); return Math.sqrt(Math.max(0, 2 / (G - 1) * (r ** (2 / G) - r ** ((G + 1) / G)))); };
    const flow = (g, out, Tout, p) => p > out ? -0.7 * g * c * Math.sqrt(T) * w(p, out) : 0.7 * g * c * Math.sqrt(Tout) * w(out, p) * out / p * T / Tout;   // room of gas in the cylinder's own state that comes in each second
    const f = lp => { const p = Math.exp(lp); return lp - Math.log(this.press) - G * ((flow(gi, man, 1, p) + flow(ge, this.air, 3, p)) * dt - dA) / A; };
    let a = Math.log(0.05), b = Math.log(90); for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (f(m) > 0) b = m; else a = m; } return Math.exp((a + b) / 2);
  }
  // Pressure at a place: in the cylinder, behind the throttle, or outside.
  pressAt(x, zone) { return zone === 1 ? this.press : zone === 0 && x > CYL.throttle[0] ? this.man : this.air; }

  // Fill everything with calm air to start with.
  fill() {
    this.live.fill(0); this.free.length = 0; for (let i = this.max - 1; i >= 0; i--) this.free.push(i); this.press = this.man = this.air; this.meanHeat = 1; this.U.fill(0); this.V.fill(0); this.p.fill(0);
    const g = this.gap / Math.sqrt(this.air); let row = 0; for (let y = this.y0; y < 4.62; y += g * 0.88, row++) for (let x = this.x0 + (row % 2) * g / 2; x < 3.5; x += g) if (this.inside(x, y) > 0.012) this.add(x + (this.rnd() - 0.5) * g * 0.4, y + (this.rnd() - 0.5) * g * 0.4, 1);
    for (const d of this.drops) d.on = false;
  }
  zoneOf(x, y) { return (Math.abs(x) < CYL.r + 0.02 && y < CYL.deck) || (y >= CYL.deck && x * x + (y - CYL.cap) ** 2 < CYL.capR ** 2) ? 1 : x < 0 ? 0 : 2; }
  add(x, y, fade = 0) { const i = this.free.pop(); if (i === undefined) return -1; this.live[i] = 1; this.x[i] = x; this.y[i] = y; this.d[i] = this.rnd(); this.heat[i] = 1; this.fuel[i] = 0; this.burn[i] = 0; this.warm[i] = 0; this.soot[i] = 0; this.fade[i] = fade; this.vx[i] = this.vy[i] = 0; this.zone[i] = this.zoneOf(x, y); return i; }
  kill(i) { this.live[i] = 0; this.free.push(i); }

  spark() { this.sparkT = this.time; this.kernel = 0.05; }
  // Petrol that drips into the resting pipe dries up there: the gas between the neck and the valve slowly fills with it.
  prime(k, to = 1.1) { for (let i = 0; i < this.max; i++) if (this.live[i] && this.zone[i] === 0 && this.x[i] > -2.35 && this.fuel[i] < to) this.fuel[i] = Math.min(to, this.fuel[i] + k * (0.5 + (i * 0.618) % 1)); }
  // Squeezed air is warm: the last drops dry up in it and spread, until the mixture is right everywhere. For the first bang in the lesson, which must light however fast the piston was pulled.
  dry(dt, to = 1, tau = 0.5) { const k = 1 - Math.exp(-dt / tau), { live, zone, burn, fuel, max } = this; for (let i = 0; i < max; i++) if (live[i] && zone[i] === 1 && burn[i] === 0) fuel[i] += (to - fuel[i]) * k; }

  // ---------- One step ----------
  // deg: how far the crank turns in it (either way), dt: seconds shown
  step(dt, ddeg) {
    this.time += dt; const n = this.max, { x, y, heat, fuel, burn, warm, live, zone, fade, vx, vy, swell, a0, h, m } = this, A0 = roomAt(this.deg), yp0 = crownAt(this.deg); this.deg = wrap(this.deg + ddeg); const A = roomAt(this.deg), dA = A - A0, vp = (crownAt(this.deg) - yp0) / Math.max(dt, 1e-5); this.shape();
    const open = this.throttle, spd = Math.abs(ddeg) / 360 / Math.max(dt, 1e-5); this.man += ((behind(open) + (1 - open) * 0.3 * Math.exp(-spd * 6)) * this.air - this.man) * Math.min(1, dt * 5);
    // Who is in the cylinder.
    let sum = 0, inC = 0, burning = 0, mixS = 0, un = 0; for (let i = 0; i < n; i++) if (live[i] && zone[i] === 1) { sum += heat[i]; inC++; if (burn[i] < 1) { mixS += fuel[i]; un++; } } this.meanHeat = inC ? sum / inC : 1; this.inC = inC; this.mixC = un ? mixS / un : 0;
    // The flame: what burns in this step swells.
    swell.fill(0); const pK = this.press ** K, perDeg = Math.abs(ddeg); let dQ = 0; const rate = perDeg / 16 + dt * 2.2;   // a particle's own fire lasts ~16° of the crank
    for (let i = 0; i < n; i++) if (live[i] && burn[i] > 0 && burn[i] < 1) { burning++; const db = Math.min(rate, 1 - burn[i]); burn[i] += db; const fit = Math.min(fuel[i], 1), e = HOT * fit * db; if (fuel[i] > 1.12) this.soot[i] = Math.min(1, this.soot[i] + (fuel[i] - 1.12) * 2.2 * db); if (zone[i] === 1) { dQ += e; const k = this.cell(x[i], y[i]); if (k >= 0) swell[k] += a0 * e / G / this.press; } heat[i] += e / G / (zone[i] === 1 ? pK : 1); if (burn[i] >= 1) { burn[i] = 1; fuel[i] = Math.max(0, fuel[i] - 1); } }
    this.burning = burning;
    const p1 = this.press; let lp = Math.log(this.press) + a0 * dQ / (this.press * A); this.press = Math.exp(lp); this.press = this.breathe(dt, dA, A); this.press = clamp(this.press, 0.05, 90); if (this.press > this.peak) this.peak = this.press;
    // Heat lost to the walls; stronger the hotter.
    const cool = Math.exp(-(perDeg / 900 + dt * 0.10) * (0.5 + this.press / 9)); let lost = 0; for (let i = 0; i < n; i++) if (live[i]) { const c = zone[i] === 2 ? Math.exp(-dt * 0.5) : zone[i] === 1 ? cool : 1; if (c < 1) { const t = 1 + (heat[i] - 1) * c; if (zone[i] === 1) lost += heat[i] - t; heat[i] = t; } } if (inC) this.press *= 1 - clamp(lost / Math.max(sum, 1) * 0.9, 0, 0.2);
    // Swelling and squeezing: everywhere in the cylinder alike, at the throttle and behind the exhaust valve where the pressure falls.
    const D = -Math.log(this.press / p1) / G; for (let a = 0; a < this.na; a++) { const k = this.act[a]; if (this.inCyl[k]) swell[k] += D * this.area[k]; }
    const Qin = (dA - (D * A + a0 * dQ / G / p1)), src = (cx, cy, r, q) => { let s = 0; const L = []; const i0 = Math.floor((cx - r - this.x0) / h), j0 = Math.floor((cy - r - this.y0) / h), c = Math.ceil(2 * r / h) + 1; for (let j = j0; j <= j0 + c; j++) for (let i = i0; i <= i0 + c; i++) { const k = j * m + i; if (i > 1 && j > 1 && i < this.nx - 2 && j < this.ny - 2 && this.type[k] === 1 && !this.inCyl[k]) { L.push(k); s += this.area[k]; } } if (s > 0) for (const k of L) swell[k] += q * this.area[k] / s; };
    this.flowIn = this.li > 0.02 ? Qin / Math.max(dt, 1e-5) : 0; if (this.li > 0.02 && this.le < 0.02) src(CYL.throttle[0] + 0.12, CYL.throttle[1], 0.2, Qin * (1 - this.man / this.air)); if (this.le > 0.02 && Qin < 0) src(0.42, 3.7, 0.2, -Qin * ((this.press / this.air) ** (1 / G) - 1));
    for (let k = 0; k < swell.length; k++) swell[k] /= Math.max(dt, 1e-5);
    this.blow(dt, vp);

    // ---------- The particles ride along ----------
    const sub = clamp(Math.ceil(this.fastest() * dt / (h * 1.2)), 1, 8), hs = dt / sub; for (let i = 0; i < n; i++) {
      if (!live[i]) continue; let px = x[i], py = y[i];
      if (zone[i] === 3) { vx[i] *= Math.exp(-dt * 1.6); vy[i] = vy[i] * Math.exp(-dt * 1.6) + dt * 0.5; x[i] += vx[i] * dt; y[i] += vy[i] * dt; fade[i] -= dt * 0.75; heat[i] = 1 + (heat[i] - 1) * Math.exp(-dt * 1.4); if (fade[i] <= 0) this.kill(i); continue; }   // out in the open
      for (let s = 0; s < sub; s++) { const u = this.windU(px, py), v = this.windV(px, py), um = this.windU(px + u * hs / 2, py + v * hs / 2), vm = this.windV(px + u * hs / 2, py + v * hs / 2); px += um * hs; py += vm * hs; if (this.inside(px, py) < 0.02) { const o = this.push(px, py, 0.02); px = o[0]; py = o[1]; } if (s === sub - 1) { vx[i] += (um - vx[i]) * 0.6; vy[i] += (vm - vy[i]) * 0.6; } }
      x[i] = px; y[i] = py; fade[i] = Math.min(1, fade[i] + dt * 4); const z = this.zoneOf(px, py); if (z === 2 && px > 3.2) { zone[i] = 3; const q = Math.min(1, 5 / (Math.hypot(vx[i], vy[i]) + 1e-3)); vx[i] = vx[i] * q + (this.rnd() - 0.4) * 1.2; vy[i] = vy[i] * q + (this.rnd() - 0.5) * 1.6; } else if (px < this.x0 + 0.02 || px > 3.5 || py > 4.6) this.kill(i); else zone[i] = z;
    }
    this.apart(dt, perDeg); this.supply(); this.petrol(dt, Math.max(0, this.flowIn) * this.man);
    if (this.sparkT >= 0 && this.time - this.sparkT < 0.25 && zone) this.catch(CYL.plug[0], CYL.plug[1] - 0.03, 0.075);
  }
  fastest() { let q = 0; const { U, V, act, na } = this; for (let a = 0; a < na; a += 2) { const k = act[a], u = U[k], v = V[k], s = u * u + v * v; if (s > q) q = s; } return Math.sqrt(q); }
  cell(px, py) { const i = Math.floor((px - this.x0) / this.h), j = Math.floor((py - this.y0) / this.h), k = j * this.m + i; return i > 0 && j > 0 && i < this.nx && j < this.ny && this.type[k] === 1 ? k : -1; }
  // Out of the metal, along the shortest way.
  push(px, py, r) { for (let t = 0; t < 4; t++) { const d = this.inside(px, py); if (d >= r) break; const e = 0.02; let gx = this.inside(px + e, py) - this.inside(px - e, py), gy = this.inside(px, py + e) - this.inside(px, py - e); const l = Math.hypot(gx, gy); if (l < 1e-6) { py += 0.02; continue; } px += gx / l * (r - d + 0.002); py += gy / l * (r - d + 0.002); } return [px, py]; }
  catch(cx, cy, r) { const { x, y, live, zone, burn, fuel, max } = this; for (let i = 0; i < max; i++) if (live[i] && zone[i] === 1 && burn[i] === 0 && (x[i] - cx) ** 2 + (y[i] - cy) ** 2 < r * r && flameSpeed(fuel[i]) > 0.05) burn[i] = 0.01; }

  // Neighbours: they keep apart as far as their heat and the pressure ask, share their petrol, and hand on the flame.
  apart(dt, perDeg) {
    const { x, y, live, zone, heat, fuel, burn, warm, head, next, hs, hw, hh, max, gap } = this, x0 = this.x0, y0 = this.y0; head.fill(-1); const size = this.size ||= new Float32Array(max), pc = this.press ** (-1 / G / 2), pm = this.man ** (-1 / G / 2), po = this.air ** (-1 / G / 2);
    for (let i = 0; i < max; i++) { if (!live[i] || zone[i] === 3) continue; const c = clamp(((y[i] - y0) / hs | 0) + 1, 0, hh - 1) * hw + clamp(((x[i] - x0) / hs | 0) + 1, 0, hw - 1); next[i] = head[c]; head[c] = i; size[i] = Math.min(hs * 1.3, gap * 1.02 * Math.sqrt(heat[i]) * (zone[i] === 1 ? pc : zone[i] === 0 && x[i] > CYL.throttle[0] ? pm : po)); }
    const mixK = Math.min(0.22, dt * 5.5 + perDeg * 0.004), run = (perDeg * 0.034 + dt * 0.75);   // run: how far the flame gets in this step
    for (let cy = 1; cy < hh - 1; cy++) for (let cx = 1; cx < hw - 1; cx++) for (let i = head[cy * hw + cx]; i >= 0; i = next[i]) for (let o = 0; o < 5; o++) {
      const c = o === 0 ? -1 : (cy + (o > 1 ? 1 : 0)) * hw + cx + (o === 1 ? 1 : o - 3); for (let j = o === 0 ? next[i] : head[c]; j >= 0; j = next[j]) {
        const dx = x[j] - x[i], dy = y[j] - y[i], d2 = dx * dx + dy * dy, w = (size[i] + size[j]) * 0.5; if (zone[i] === 1 !== (zone[j] === 1)) { if (this.li < 0.02 && this.le < 0.02) continue; }
        const near = Math.max(w * 1.9, 0.034); if (d2 > near * near) continue; const d = Math.sqrt(d2) + 1e-6;
        const bi = burn[i], bj = burn[j]; if ((bi > 0.25 && bi < 1 && bj === 0) || (bj > 0.25 && bj < 1 && bi === 0)) { const k = bi === 0 ? i : j, f = flameSpeed(fuel[k]); if (f > 0) { warm[k] += run * f * f / Math.max(d, 0.02) * 0.42; if (warm[k] >= 1) burn[k] = 0.01; } }
        if (bi === 0 && bj === 0) { const e = (fuel[j] - fuel[i]) * mixK * 0.5; fuel[i] += e; fuel[j] -= e; }
        if (d < w) { const k = (w - d) / d * 0.22; x[i] -= dx * k; y[i] -= dy * k; x[j] += dx * k; y[j] += dy * k; }
      }
    }
  }
  // New air in front of the horn as the engine takes it.
  supply() {
    const { x, live, zone, max } = this, want = 0.52 * 1.4 / this.a0 * this.air; let c = 0; for (let i = 0; i < max; i++) if (live[i] && zone[i] === 0 && x[i] < -3.3) c++;
    for (let k = Math.min(40, Math.floor(want - c)); k > 0; k--) { const e = this.rnd(), py = 3.87 + (this.rnd() - 0.5) * 1.36, px = e < 0.6 ? this.x0 + 0.03 + this.rnd() * 0.2 : this.x0 + 0.03 + this.rnd() * 0.5; if (this.inside(px, py) > 0.02) this.add(px, e < 0.6 ? py : 3.87 + (this.rnd() < 0.5 ? -1 : 1) * (0.5 + 0.18 * this.rnd()), 0); }
  }
  // Drops: torn off at the jet by the wind in the throat; they lag behind it, shrink, and make the gas near them richer.
  // Thin air drags less petrol along, but not as much less as it is thinner: up high the mixture gets too rich, as in a real plane.
  petrol(dt, flow) {
    const { x, y, live, fuel, zone, burn, max } = this, U = Math.abs(this.windU(CYL.throat, CYL.pipeV)); this.throatU = U; const each = 11 * this.a0;   // petrol in a full-size drop: enough for so much room of air
    this.dripT += flow * dt / Math.sqrt(this.air) * this.mix * 0.84; let born = 0; while (this.dripT > each && born < 8) { this.dripT -= each; born++; const d = this.drops.find(d => !d.on); if (!d) break; d.on = true; d.x = CYL.jet[0] + (this.rnd() - 0.5) * 0.03; d.y = CYL.jet[1] - 0.03; d.vx = U * 0.15; d.vy = -0.2 - this.rnd() * 1.6; d.m = each; d.m0 = each; d.k = 0.6 + this.rnd() * 0.9; d.d = 0.25 + 0.5 * this.rnd(); d.t = 0; }
    const give = this.give ||= []; for (const d of this.drops) {
      if (!d.on) continue; d.t += dt; const wu = this.windU(d.x, d.y), wv = this.windV(d.x, d.y), k = 1 - Math.exp(-dt * 9 * d.k); d.vx += (wu - d.vx) * k; d.vy += (wv - d.vy) * k - dt * 0.25; let px = d.x + d.vx * dt, py = d.y + d.vy * dt; if (this.inside(px, py) < 0.015) { const o = this.push(px, py, 0.015); px = o[0]; py = o[1]; d.vx *= 0.5; d.vy *= 0.5; } d.x = px; d.y = py; const z = this.zoneOf(px, py); d.zone = z; if (px > 3 || px < -3.6) { d.on = false; continue; }
      const T = z === 1 ? this.press ** K : 1, lose = Math.min(d.m, d.m0 * dt * d.k * (0.55 + Math.max(0, T - 1) * 9 + 0.05 * Math.abs(wu - d.vx) + (this.burning && z === 1 ? 6 : 0))); let left = lose; d.m -= lose;
      // to the few nearest particles
      const R = 0.075; let c = 0; for (let e = this.head[clamp(((py - this.y0) / this.hs | 0) + 1, 1, this.hh - 2) * this.hw + clamp(((px - this.x0) / this.hs | 0) + 1, 1, this.hw - 2)]; e >= 0; e = this.next[e]) if (live[e] && burn[e] === 0 && (x[e] - px) ** 2 + (y[e] - py) ** 2 < R * R) give[c++] = e; if (c) for (let i = 0; i < c; i++) fuel[give[i]] += left / c / this.a0; else d.m += left; if (d.m <= d.m0 * 0.03) d.on = false;
    }
  }
  // One squirt of petrol by hand, `share` of what a full gulp of calm air needs.
  squirt(share = 1 / 6) { const each = 11 * this.a0, n = Math.max(3, Math.round(1.02 * share / each)); for (let i = 0; i < n; i++) { const d = this.drops.find(d => !d.on); if (!d) return; Object.assign(d, { on: true, x: CYL.jet[0] + (this.rnd() - 0.5) * 0.06, y: CYL.jet[1] - 0.03 - this.rnd() * 0.05, vx: 0.4, vy: -0.4 - this.rnd() * 1.8, m: each, m0: each, k: 0.6 + this.rnd() * 0.9, d: 0.25 + 0.5 * this.rnd(), t: 0 }); } }
  // How hard the gas turns the crank (the crankcase holds outside pressure): for a turn of one radian.
  get torque() { return -(this.press - this.air) * 2 * CYL.r * crownRate(this.deg); }
}
