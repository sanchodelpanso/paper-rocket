// A paper plane, folded from a big sheet (A3, 10 grams): it glides in the plane of its flight. x: metres along its way, y: up.
// Forces as on any wing: lift and drag from the angle at which it meets the air, and weight. The folded nose is heavy, so it always turns into the wind that meets it.
// Stop it in the air and there is no lift: it drops, turns its nose down, gets fast, and flies again. Nobody has to script that.
export const PAPER = {
  m: 0.010, S: 0.042, rho: 1.225, g: 9.81, len: 0.44, half: 0.12,   // kg, m², m: a slim dart, its weight on the wing 2.3 N/m², as on a real one
  slope: 2.6, stall: 0.36, cd0: 0.024, k: 0.24,                      // lift per radian (such a short wing needs a lot of angle), where the air lets go, drag
  stiff: 30, damp: 2.4, low: 0.01, glide: 0.13, high: 0.28,       // how hard the wind turns the nose, how soon that calms down, and the angles it settles at: nose down, hands off, nose up (radians)
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function lift(a) { const P = PAPER, m = Math.abs(a), s = Math.sign(a), k = soft(P.stall, P.stall + 0.3, m); return s * ((1 - k) * P.slope * Math.min(m, P.stall) + k * 0.8 * Math.sin(2 * Math.min(m, Math.PI / 2)) * (m < Math.PI / 2 ? 1 : 0)); }
export function drag(a) { const P = PAPER, c = lift(a), k = soft(P.stall, P.stall + 0.3, Math.abs(a)); return P.cd0 + P.k * c * c * (1 - k) + (0.08 + 1.05 * k) * Math.sin(a) ** 2; }

export class Paper {
  constructor(o) { this.set(o); }
  set({ x = 0, y = 10, v = 3.6, dir = -0.12 } = {}) { this.x = x; this.y = y; this.vx = Math.cos(dir) * v; this.vy = Math.sin(dir) * v; this.th = dir + 0.1; this.q = 0; this.L = this.D = 0; this.a = 0.1; this.load = 1; this.pull = 0; this.air = 0; return this; }   // air: how fast the air itself rises here (m/s)
  get v() { return Math.hypot(this.vx, this.vy - this.air); }   // speed through the air
  // want: -1 nose down, 0 hands off, 1 nose up
  step(dt, want = 0) {
    const P = PAPER; this.pull += clamp(want - this.pull, -7 * dt, 7 * dt); const trim = this.pull < 0 ? P.glide + (P.glide - P.low) * this.pull : P.glide + (P.high - P.glide) * this.pull;
    const v = Math.max(this.v, 1e-4), to = Math.atan2(this.vy - this.air, this.vx); let a = this.th - to; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI; const q = 0.5 * P.rho * v * v * P.S;
    this.a = a; this.L = q * lift(a); this.D = q * drag(a); this.load = this.L / (P.m * P.g); const c = Math.cos(to), s = Math.sin(to);
    this.vx += (-this.D * c - this.L * s) / P.m * dt; this.vy += ((-this.D * s + this.L * c) / P.m - P.g) * dt;
    this.q += (-P.stiff * Math.sin(a - trim) * clamp(v * v / 9, 0, 3) - P.damp * (0.6 + v) * this.q) * dt; this.th += this.q * dt; this.x += this.vx * dt; this.y += this.vy * dt; return this;
  }
  // Somebody holds it for a moment and lets go.
  stop() { this.vx = 0.12; this.vy = 0; this.q = 0; this.L = this.D = 0; this.load = 0; }
}
export const STEP = 1 / 240;
// The plane as it is drawn. It flies in whole steps, but a picture comes whenever the screen wants one: shown at its last step, it jumped back and forth by up to 2 cm against the camera (3 pixels), and in slow motion
// it stood still for some pictures. So it is shown between its last two steps, exactly as far along as the clock is (the same for the real planes: view/drawnPlane.js).
//   run(dt, p, step): dt seconds go by for the plane p, step(h) moves it on by h · at(p): where it is at this moment, { x, y, th }
export class Glide {
  constructor() { this.acc = 0; this.p = this.a = this.b = null; this.now = { x: 0, y: 0, th: 0 }; }
  run(dt, p, step) { if (this.p !== p) this.take(p); this.acc += dt; while (this.acc >= STEP) { this.acc -= STEP; this.a = { x: p.x, y: p.y, th: p.th }; step(STEP); this.b = { x: p.x, y: p.y, th: p.th }; } return this.at(p); }
  take(p) { this.p = p; this.acc = 0; this.a = this.b = { x: p.x, y: p.y, th: p.th }; }
  at(p) { if (this.p !== p) this.take(p); const k = this.acc / STEP, { a, b, now } = this; for (const n of ['x', 'y', 'th']) now[n] = a[n] + (b[n] - a[n]) * k; return now; }
}

// ---------- The way home: six rings ----------
// x: metres on the way, y: metres over the garage's floor. Low, high, low, high: a dive makes it fast, and the speed carries it up to the next one. The evening air rises a little (AIR), so a good flight keeps its height.
export const START = { x: 0, y: 6.4, v: 5, dir: -0.08 }, GOAL = 44, RING = 0.8, AIR = 0.5, GRASS = 0.3;   // GOAL: the garage's door · RING: a ring's radius · GRASS: lower than this it touches the ground
export const RINGS = [[7, 5.4], [13.5, 6.1], [20, 4.4], [26.3, 5.1], [32.6, 3.3], [38.4, 3.9]];
// One flight home. hold: is the nose pulled up? What happens is told in `news`: ['ring', i, ok] | ['gust'] | ['slow'] | ['home']
export class WayHome {
  constructor() { this.p = new Paper(START); this.p.air = AIR; this.t = 0; this.next = 0; this.hits = 0; this.gusts = 0; this.over = false; this.news = []; this.tired = 0; }
  step(dt, hold) {
    const p = this.p; if (this.over) return this; const x = p.x; p.step(dt, hold ? 1 : -1); this.t += dt; const r = RINGS[this.next];
    if (r) {   // the last bit is made easy: the air near a ring draws the plane towards its middle
      const d = r[0] - p.x, e = r[1] - p.y; if (d > 0 && d < 2.6 && Math.abs(e) < 1.7) p.y += clamp(e * 2, -0.9, 0.9) * dt;
      if (x < r[0] && p.x >= r[0]) { const ok = Math.abs(p.y - r[1]) < RING; if (ok) this.hits++; this.news.push(['ring', this.next++, ok]); }
    }
    if (p.y < GRASS) { this.gusts++; p.set({ x: p.x, y: GRASS, v: 6.2, dir: 0.62 }); p.air = AIR; this.news.push(['gust']); }   // no way to lose: a gust takes it up again
    if (p.x > GOAL - 7 && p.y > 4.1) p.vy -= 5 * dt * soft(4.1, 4.6, p.y) * 3;   // under the roof's edge, please
    this.tired = p.v < 2.1 && hold ? this.tired + dt : 0; if (this.tired > 0.35) { this.tired = -9; this.news.push(['slow']); }
    if (p.x >= GOAL) { this.over = true; this.news.push(['home']); } return this;
  }
}

// ---------- The last evening: out over the meadow, from lantern to lantern ----------
// Eight paper lanterns with a flame in each. The plane lights the one it flies past, and the warm air over a burning lantern rises and carries it on, higher and higher. x: metres along the way, y: over the grass.
export const LAMPS = [[9, 2.5], [17, 3.3], [25, 2.9], [33, 4.0], [41, 3.7], [49, 4.9], [57, 4.6], [65, 5.8]], REACH = 1.45, WARM = 2.1, THROW = { x: 0, y: 1.9, v: 6.4, dir: 0.16 }, OUT = 70;   // REACH: so near (up or down) it catches fire · WARM: how fast the air over a flame rises (m/s)
export class WayOut {
  constructor() { this.p = new Paper(THROW); this.t = 0; this.next = 0; this.hits = 0; this.lit = LAMPS.map(() => 0); this.over = false; this.news = []; }
  // How fast the air rises at x: the evening's own warmth, and that of the lanterns that burn.
  air(x) { let a = 0.72; LAMPS.forEach((l, i) => { if (this.lit[i]) { const d = (x - l[0] - 1.2) / 2.2; a += WARM * Math.exp(-d * d); } }); return a; }
  step(dt, hold) {
    const p = this.p; if (this.over) return this; const x = p.x; p.air = this.air(p.x); p.step(dt, hold ? 1 : -1); this.t += dt; const l = LAMPS[this.next];
    if (l) {
      const d = l[0] - p.x, e = l[1] - p.y; if (d > 0 && d < 3 && Math.abs(e) < 2) p.y += clamp(e * 2, -0.9, 0.9) * dt;
      if (x < l[0] && p.x >= l[0]) { const ok = Math.abs(p.y - l[1]) < REACH; if (ok) { this.hits++; this.lit[this.next] = 1; } this.news.push(['lamp', this.next++, ok]); }
    }
    if (p.y < GRASS + 0.3) { p.set({ x: p.x, y: GRASS + 0.3, v: 6.4, dir: 0.62 }); this.news.push(['gust']); } if (p.y > 9.2) p.vy -= 6 * dt * (p.y - 9.2);
    if (p.x >= OUT) { this.over = true; this.news.push(['out']); } return this;
  }
}
// Wind on a paper plane that lies on a crate, tied to a thread: blow, and it flies. v: the wind (m/s), y: metres over the crate.
export class Blow {
  constructor() { this.v = 0; this.y = 0; this.vy = 0; this.load = 0; this.up = 0; }
  step(dt, on) { this.v += ((on ? 4.7 : 0) - this.v) * dt * (on ? 2.4 : 2.2); this.load = (this.v / 3.9) ** 2; this.vy += ((this.load - 1) * 9.81 * 0.22 - this.vy * 1.6 - Math.max(0, this.y - 0.42) * 26) * dt; this.y += this.vy * dt; if (this.y < 0) { this.y = 0; this.vy = Math.max(0, this.vy); } if (this.y > 0.2) this.up += dt; return this; }
}
