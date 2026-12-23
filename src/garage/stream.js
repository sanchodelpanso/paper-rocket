// Gas you can see on its way through an engine: a few thousand grains that travel with the flow of sim/duct.js. Where the gas is fast they shoot, where it is
// squeezed they crowd, where it burns they glow; together they make a painted body of colour, with fire in flat tones (air.js, Wash).
//
// map(m, x, q, f): may move a grain elsewhere: m = [height, depth behind the cut, slope of its way], as where the air has to pass through a jet's flame cans.
// floor: how far along the way something flat stands in the jet's path (the ground under a rocket): there it runs out sideways.
//
// left: [0, share of the fuel, share of the oxygen] that finds no partner and flies out unburnt.
//
//   const S = new Stream(L.fx, duct, { at, scale, … }); S.source({ … }); every frame: set the flow (rocketFlow / jetFlow), then S.step(dt)
//
// A grain lives in the channel's own terms: x along the way, q how far out (share of the area, 0 at the hub or axis … 1 at the wall), f round the axis (0 up, π down;
// half of the machine is cut away, so all of it lies behind the cut). Kinds: AIR, FUEL (amber), OX (icy white), HOT (burnt gas, glows by its heat).
// Distances in the machine's own units; `at` (a Vector3 you may move) and `scale` put them into the garage, `turn` turns the machine in the picture's plane (radians about z;
// 0: gas flows to the right, -π/2: down, as under a rocket).
import { Grains, Wash } from './air.js';

export const AIR = 0, FUEL = 1, OX = 2, HOT = 3;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, PI = Math.PI;
// Fire in flat tones by how much of it there is, and the pale body of cool gas. The piston engine paints with the same two.
export const FIRE_TONE = 'float w = s.a * (1.0 + 0.30 * wob(uv * 70.0)); vec3 red = vec3(0.93, 0.28, 0.12), orange = vec3(1.0, 0.56, 0.14), gold = vec3(1.0, 0.83, 0.32), white = vec3(1.0, 0.98, 0.86); vec3 c = mix(red, orange, smoothstep(0.55, 0.66, w)); c = mix(c, gold, smoothstep(1.25, 1.42, w)); c = mix(c, white, smoothstep(2.4, 2.7, w)); return vec4(c, smoothstep(0.22, 0.30, w) * 0.92);';
export const GAS_TONE = 'float w = s.a + 0.22 * wob(uv * 90.0) * min(1.0, s.a), a = smoothstep(0.55, 0.80, w); vec3 c = s.rgb; float edge = 1.0 - smoothstep(0.80, 1.7, w); return vec4(mix(c, c * vec3(0.72, 0.80, 0.92), edge * 0.5), a * 0.62);';

export class Stream {
  // max: grains at full power · size: a grain's radius · pace: how far a grain goes in a second at speed 1 · bend: draws slow and fast gas closer together (1: as it is) ·
  // turb: how much it swirls about · behind: how far behind the cut it starts · fade: share of the free jet after which it fades · hot: [heat where gas starts to glow, heat where it is white]
  constructor(fx, D, { at, scale = 1, max = 4000, size = 0.0105, pace = 7, bend = 0.6, turb = 1, behind = 0.012, fade = 0.45, hot = [2.0, 7.5], blot = 0.10, fire = 0.12, order = 3, smoke = true, map = null, cover = 0.92 } = {}) {   // cover: how well the fire hides what is behind it (1: a flame that leaves a bright bell for the dark keeps its colour)
    Object.assign(this, { fx, D, at, s: scale, max, size, pace, bend, turb, behind, fade, hot, smoke, map }); this.t = 0; this.turn = 0; this.m = [0, 0, 0]; this.floor = Infinity; this.taper = false; this.n = 0; this.owe = 0; this.sources = []; this.flow = 1; this.left = [0, 0, 0]; this.taps = new Set();
    for (const k of ['x', 'q', 'f', 'w', 'wf', 'T', 'age', 'seed', 'a', 'burn', 'vx']) this[k] = new Float32Array(max); this.kind = new Uint8Array(max); this.live = new Uint8Array(max); this.free = Array.from({ length: max }, (_, i) => max - 1 - i); this.extra = [];
    this.g = fx.add(new Grains(fx, { max: max + 500, stretch: 0.013, px: 1.1, order, shine: 0.5, soft: 0.45 }));
    this.body = fx.add(new Wash(fx, this.g, { blot: blot * scale, order: order - 3, weight: 'vC.a * step(vG, 0.5)', tone: GAS_TONE })); this.blaze = fx.add(new Wash(fx, this.g, { blot: fire * scale, order: order - 1, weight: 'max(0.0, vG - 0.5) * 2.0', tone: FIRE_TONE.replace('* 0.92', `* ${cover.toFixed(2)}`) }));
    this.grid = null; this.rate = max / 1.5;
  }
  // Where new gas comes from. share: part of the whole flow (or a function of time) · kind · T: its heat · place(): [x, q, f] · on: false shuts it
  source(o) { const s = { share: 1, kind: AIR, T: 1, on: true, owe: 0, ...o }; this.sources.push(s); return s; }
  born(kind, x, q, f, T = 1) { const i = this.free.pop(); if (i === undefined) return -1; this.live[i] = 1; this.kind[i] = kind; this.x[i] = x; this.q[i] = q; this.f[i] = f; this.w[i] = this.wf[i] = 0; this.T[i] = T; this.age[i] = 0; this.seed[i] = Math.random(); this.a[i] = 0; this.burn[i] = 0; this.n++; return i; }
  drop(i) { if (!this.live[i]) return; this.live[i] = 0; this.free.push(i); this.n--; }
  clear() { for (let i = 0; i < this.max; i++) this.drop(i); this.extra.length = 0; }
  // How many grains a second at full flow, so that `max` of them are on their way. Call it once with the flow at full power.
  tune(share = 0.92) { const { D } = this; let t = 0; for (let i = 0; i < D.n; i++) if (D.u[i] > 1e-4) t += D.h / this.speed(D.u[i]); this.rate = this.max * share / Math.max(0.2, t); return this; }
  speed(u) { return u <= 0 ? 0 : this.pace * u ** this.bend; }
  // Fills the machine with resting gas.
  fill(kind = AIR, x0 = this.D.x0, x1 = this.D.xe, n = this.max * 0.5) { const { D } = this; let A = 0; const c = []; for (let i = 0; i < D.n; i++) { const x = D.x0 + i * D.h; if (x >= x0 && x <= x1) A += D.gasArea(i); c.push(A); } for (let k = 0; k < n; k++) { const r = Math.random() * A; let i = c.findIndex(v => v >= r); if (i < 0) i = 0; const j = this.born(kind, D.x0 + (i + Math.random()) * D.h, Math.random(), this.turnTo()); if (j < 0) return; this.a[j] = 1; } }
  turnTo() { const r = Math.random(), a = PI / 2 * r ** 1.5; return Math.random() < 0.5 ? a : PI - a; }   // more of them near the cut, where you look
  // Fuel and oxygen that meet: a coarse grid over the chamber counts who is where; a flame jumps from cell to cell. box: [x from, x to]
  fireGrid(x0, x1, nx = 13, ny = 7, R = 0.5) { this.grid = { x0, x1, nx, ny, R, ox: new Float32Array(nx * ny), fuel: new Float32Array(nx * ny), heat: new Float32Array(nx * ny), h2: new Float32Array(nx * ny), eat: new Float32Array(nx * ny), share: 0, spark: 0, quench: 1 }; return this.grid; }
  cell(x, y) { const g = this.grid; if (x < g.x0 || x >= g.x1) return -1; const i = Math.floor((x - g.x0) / (g.x1 - g.x0) * g.nx), j = clamp(Math.floor((y / g.R + 1) / 2 * g.ny), 0, g.ny - 1); return j * g.nx + i; }
  sparkAt(x, y, r = 0.12) { const g = this.grid, k = [(g.x1 - g.x0) / g.nx, 2 * g.R / g.ny]; for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const d = Math.hypot(g.x0 + (i + 0.5) * k[0] - x, -g.R + (j + 0.5) * k[1] - y); if (d < r) g.heat[j * g.nx + i] = 1.6; } }
  // Loose sparks and splinters, in the machine's units.
  burst(x, y, n, { speed = 3, life = 0.4, r = 0.012, c = [1, 0.95, 0.7], spread = PI * 2, dir = 0, glow = 0.49, drag = 4, z = 0 } = {}) { for (let i = 0; i < n; i++) { const a = dir + (Math.random() - 0.5) * spread, q = speed * (0.4 + Math.random() * 0.9); this.extra.push({ x, y, z: z + 0.02 + Math.random() * 0.05, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: 0, life: life * (0.6 + 0.8 * Math.random()), r: r * (0.7 + 0.6 * Math.random()), c, glow, drag }); } }

  // flow: how much gas comes in, 1 = full power
  step(dt, flow = this.flow) {
    if (dt <= 0) { this.draw(); return; } this.flow = flow; dt = Math.min(dt, 0.05); this.t += dt; const { D, x, q, f, w, wf, T, age, kind, live, burn, a, seed, vx } = this, n = D.n, G = this.grid, back = D.x0, sq = Math.sqrt(dt), end = D.x1 - 0.02;
    for (const s of this.sources) { const share = typeof s.share === 'function' ? s.share(this.t) : s.share; if (!s.on || share <= 0 || flow <= 0) { s.owe = 0; continue; } s.owe += this.rate * flow * share * dt; while (s.owe >= 1) { s.owe--; const p = s.place(), i = this.born(s.kind, p[0], p[1], p[2] ?? this.turnTo(), s.T); if (i < 0) { s.owe = 0; break; } x[i] += Math.random() * dt * this.speed(D.at(D.u, x[i])); if (s.w) w[i] = s.w; } }
    if (G) { G.ox.fill(0); G.fuel.fill(0); }
    let hotN = 0;
    for (let i = 0; i < this.max; i++) {
      if (!live[i]) continue; age[i] += dt; const g = clamp((x[i] - back) / D.h, 0, n - 1.001), k = g | 0, r = g - k, u = D.u[k] + (D.u[k + 1] - D.u[k]) * r, free = x[i] > D.xe, Q = q[i], prof = free ? 1 - 0.55 * Q * Q : 1.06 - 0.30 * Q ** 5, v = this.speed(u) * prof * (0.93 + 0.14 * seed[i]);
      vx[i] = v; x[i] += v * dt; const st = this.turb * (0.10 + (free ? 0.55 : 0.32) * Math.min(1.6, v)); w[i] += -w[i] * Math.min(1, dt * 5) + (Math.random() + Math.random() - 1) * st * sq * 2.4; wf[i] += -wf[i] * Math.min(1, dt * 4) + (Math.random() - 0.5) * st * sq * 2; q[i] += w[i] * dt; f[i] += wf[i] * dt;
      if (q[i] < 0) { q[i] = -q[i]; w[i] = Math.abs(w[i]); } if (q[i] > 1) { q[i] = 2 - q[i]; w[i] = -Math.abs(w[i]) * 0.5; q[i] = Math.max(0, q[i]); } if (f[i] < 0) { f[i] = -f[i]; wf[i] = Math.abs(wf[i]); } if (f[i] > PI) { f[i] = 2 * PI - f[i]; wf[i] = -Math.abs(wf[i]); }
      if (x[i] > end) { this.drop(i); continue; }
      const Tx = D.T[k] + (D.T[k + 1] - D.T[k]) * r; if (kind[i] === AIR || kind[i] === HOT) T[i] += (Tx * (0.94 + 0.12 * seed[i]) - T[i]) * Math.min(1, dt * (kind[i] === HOT ? 30 : 14)); if (kind[i] === HOT) { burn[i] = Math.max(0, burn[i] - dt * 5); hotN++; }
      const life = free ? 1 - soft(this.fade, 1, (x[i] - D.xe) / (D.x1 - D.xe)) : 1; a[i] += (Math.min(1, age[i] * 9) * life - a[i]) * Math.min(1, dt * 20);
      if (G && G.share > 0.2 && (kind[i] === FUEL || kind[i] === OX) && x[i] > D.xt - 0.22 && seed[i] > this.left[kind[i]] && Math.random() < dt * 30) { kind[i] = HOT; burn[i] = 1; T[i] = 9; }
      if (G && (kind[i] === FUEL || kind[i] === OX || burn[i] > 0.4)) { const R = Math.sqrt(q[i]) * this.radius(k, r), c = this.cell(x[i], R * Math.cos(f[i])); if (c >= 0) { if (kind[i] === FUEL) G.fuel[c]++; else if (kind[i] === OX) G.ox[c]++; } }
    }
    if (G) this.react(dt);
    this.hotN = hotN; this.draw(dt);
  }
  radius(k, r) { const { D } = this; return D.out[k] + (D.out[k + 1] - D.out[k]) * r; }
  react(dt) {
    const G = this.grid, { nx, ny, heat, h2, ox, fuel, eat } = G, { x, q, f, kind, live, T, burn, D } = this, kd = Math.min(1.5, dt * 60); let lit = 0;   // kd: the flame runs as fast in slow motion as time does
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; let s = heat[c] * 4, m = 4; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < nx && b < ny) { s += heat[b * nx + a]; m++; } } h2[c] = heat[c] + (s / m - heat[c]) * kd; }
    const cool = Math.exp(-dt * 5.5 * G.quench); for (let c = 0; c < nx * ny; c++) { heat[c] = h2[c] * cool; eat[c] = 0; }
    for (const pass of [FUEL, OX]) for (let i = 0; i < this.max; i++) {
      if (!live[i] || kind[i] !== pass) continue; const g = clamp((x[i] - D.x0) / D.h, 0, D.n - 1.001), k = g | 0, R = Math.sqrt(q[i]) * this.radius(k, g - k), c = this.cell(x[i], R * Math.cos(f[i])); if (c < 0 || heat[c] < 0.22) continue;
      if (pass === FUEL ? ox[c] > 0 && Math.random() < 1 - Math.exp(-dt * 26 * Math.min(1, heat[c])) : eat[c] > 0) { if (pass === FUEL) { eat[c] += 2; heat[c] = Math.min(1.5, heat[c] + 0.32); ox[c] = Math.max(0, ox[c] - 1); lit++; } else eat[c]--; kind[i] = HOT; burn[i] = 1; T[i] = 9; }
    }
    G.share = mix(G.share, Math.min(1, lit / Math.max(1, dt * this.rate * 0.3)), Math.min(1, dt * 6));   // how much of it is really burning
  }
  draw(dt = 0) {
    const { g, D, x, q, f, T, kind, live, burn, a, seed, vx, at, s, t, size } = this, [h0, h1] = this.hot, co = Math.cos(this.turn), si = Math.sin(this.turn); let n = 0;
    for (let i = 0; i < this.max; i++) {
      if (!live[i]) continue; const k0 = clamp((x[i] - D.x0) / D.h, 0, D.n - 1.001), k = k0 | 0, r = k0 - k, hub = D.hub[k] + (D.hub[k + 1] - D.hub[k]) * r, out = D.out[k] + (D.out[k + 1] - D.out[k]) * r, R = Math.sqrt(hub * hub + q[i] * (out * out - hub * hub)) * 0.985, sd = seed[i], jt = (0.0055 + 0.0035 * Math.min(3, T[i])) * (0.6 + sd), an = t * (15 + 13 * sd) + sd * 60;
      const c = Math.cos(f[i]), M = this.m; M[0] = R * c; M[1] = R * Math.sin(f[i]) + this.behind; M[2] = (D.out[k + 1] - D.out[k]) / D.h * Math.sqrt(q[i]) * c; if (this.map) this.map(M, x[i], q[i], f[i]);
      let along = x[i], ux = 1, al = a[i]; if (along > this.floor) { const o = along - this.floor, e = sd < 0.5 ? 1 : -1; along = this.floor - 0.015 - o * 0.10 * sd; M[0] += c * o * 0.9; M[1] = e * (M[1] + Math.sin(f[i]) * o * 0.9); M[2] = c < 0 ? -1 : 1; ux = 0; al *= Math.max(0, 1 - o / 2.4); }
      const V = M[0] + Math.sin(an) * jt, Z = M[1], U = along + Math.cos(an * 1.21 + 2) * jt, X = U * co - V * si, Y = U * si + V * co, slope = M[2], K = kind[i], heat = T[i]; let cr, cg, cb, glow = 0, sz = size;
      if (K === FUEL) { cr = 1; cg = 0.62; cb = 0.12; sz *= 1.15; glow = 0.02; } else if (K === OX) { cr = 0.80; cg = 0.95; cb = 1; sz *= 1.1; glow = 0.04; }
      else { const h = Math.max(burn[i], clamp((heat - h0) / (h1 - h0), 0, 1)); if (h > 0.02) { glow = 0.5 + 0.48 * h; cr = mix(0.95, 1, h); cg = mix(0.52, 0.93, h); cb = mix(0.34, 0.66, h); sz *= 1.15 - 0.3 * h; al *= 1 - 0.35 * h; } else { const e = clamp((heat - 1.05) / (h0 - 1.05), 0, 1) * (K === HOT ? 1 : 0.85); if (K === HOT) { cr = mix(0.80, 0.93, e); cg = mix(0.77, 0.66, e); cb = mix(0.85, 0.60, e); } else { const l = Math.min(1, e * 2), m = Math.max(0, e * 2 - 1); cr = mix(mix(0.66, 0.97, l), 1, m); cg = mix(mix(0.88, 0.92, l), 0.66, m); cb = mix(mix(0.99, 0.80, l), 0.46, m); } if (x[i] > D.xe && this.smoke) { sz *= 1.25; al *= 0.75; } } }
      if (this.taper && glow > 0.5) glow = 0.5 + (glow - 0.5) * a[i];   // a free flame ends in tongues
      const back = glow > 0.4 ? 1 : 1 - 0.30 * Math.sin(f[i]); g.set(n++, at.x + X * s, at.y + Y * s, at.z - Z * s, sz * s, vx[i] * (ux * co - slope * si) * s, vx[i] * (ux * si + slope * co) * s, 0, cr * back, cg * back, cb * back, al, glow);
    }
    for (const e of this.extra) { e.t += dt; const d = Math.exp(-dt * e.drag); e.vx *= d; e.vy *= d; e.x += e.vx * dt; e.y += e.vy * dt; if (e.t < e.life && n < g.max) g.set(n++, at.x + (e.x * co - e.y * si) * s, at.y + (e.x * si + e.y * co) * s, at.z - e.z * s, e.r * s, (e.vx * co - e.vy * si) * s, (e.vx * si + e.vy * co) * s, 0, e.c[0], e.c[1], e.c[2], 1 - e.t / e.life, e.glow); } if (this.extra.length) this.extra = this.extra.filter(e => e.t < e.life);
    g.count = n; g.sync();
  }
}
