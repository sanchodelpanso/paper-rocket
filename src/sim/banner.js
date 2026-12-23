// A banner on a rope behind a plane: a chain of small weights, each pulled by the one before it, held back by the air and drawn down by its weight.
// So it hangs lower the slower the plane flies, cuts the corner in a turn, and whips after a jerk. Pure numbers, also for Node; drawn by view/bannerCloth.js.
import { R } from './planet.js';

export const TOW = { rope: 9, cloth: 22, high: 4.4, ropeParts: 3, clothParts: 11 };   // metres; how many links
export const LINKS = TOW.ropeParts + TOW.clothParts, FIRST = TOW.ropeParts;            // the node where the cloth begins
const LEN = Array.from({ length: LINKS }, (_, i) => (i < TOW.ropeParts ? TOW.rope / TOW.ropeParts : TOW.cloth / TOW.clothParts));
const AIR = 1.25;       // how fast the air takes a node's speed away (1/s): with 42 m/s it hangs about 11° below the plane's path
const HALF = TOW.high / 2;

export class TowedBanner {
  constructor() { this.x = new Float64Array((LINKS + 1) * 3); this.o = this.x.slice(); this.floor = new Float64Array(LINKS + 1).fill(-1e9); this.held = false; this.slack = 0; this.t = 0; this.rub = 0; this.stand = 0; }
  copy() { const b = new TowedBanner(); b.x.set(this.x); b.o.set(this.o); b.held = this.held; b.stand = this.stand; b.t = this.t; return b; }
  // Laid out on the ground: pts [[x, y, z], …], the first one is where the rope hangs ready for the hook.
  lay(pts) { pts.forEach((p, i) => { for (let k = 0; k < 3; k++) this.x[i * 3 + k] = this.o[i * 3 + k] = p[k]; }); this.held = false; this.stand = 0; this.slack = 0; return this; }
  // Straight behind a plane that is already flying (after a checkpoint).
  trail(p, back, up, v, h) {
    let d = 0; for (let i = 0; i <= LINKS; i++) { if (i) d += LEN[i - 1]; const a = [p.x + (back.x - up.x * 0.18) * d, p.y + (back.y - up.y * 0.18) * d, p.z + (back.z - up.z * 0.18) * d]; for (let k = 0; k < 3; k++) { this.x[i * 3 + k] = a[k]; this.o[i * 3 + k] = a[k] - [v.x, v.y, v.z][k] * h; } }
    this.held = true; this.stand = 1; this.slack = 0; return this;
  }
  hook(p) { const x = this.x; this.held = true; this.slack = Math.max(0, Math.hypot(x[3] - p.x, x[4] - p.y, x[5] - p.z) - LEN[0]); this.t = 0; }
  drop() { this.held = false; }
  // One step of h seconds. p: the hook (if it hangs on one), up: straight up here, side: across the flight.
  step(h, p, up, side, speed = 40) {
    const x = this.x, o = this.o, keep = Math.exp(-AIR * h), g = 9.81 * h * h; this.t += h; this.slack *= Math.exp(-5 * h);
    if (this.held) this.stand += (1 - this.stand) * (1 - Math.exp(-3 * h));   // it stands up as it peels off the ground
    const flap = this.held ? 26 * Math.min(1.3, speed / 40) * h * h : 5 * h * h;
    for (let i = 0; i <= LINKS; i++) {
      const j = i * 3; if (i === 0 && this.held) { o[0] = x[0]; o[1] = x[1]; o[2] = x[2]; x[0] = p.x; x[1] = p.y; x[2] = p.z; continue; }
      const w = Math.sin(this.t * 9 - i * 1.05) * flap * (i / LINKS), u = [up.x, up.y, up.z], s = [side.x, side.y, side.z];
      for (let k = 0; k < 3; k++) { const v = (x[j + k] - o[j + k]) * keep; o[j + k] = x[j + k]; x[j + k] += v - u[k] * g + s[k] * w; }
    }
    for (let n = 0; n < 5; n++) for (let i = 1; i <= LINKS; i++) {
      const a = (i - 1) * 3, b = i * 3, L = LEN[i - 1] + (i === 1 ? this.slack : 0), dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.hypot(dx, dy, dz) || 1e-6, last = n === 4;
      if (!this.held && d < L) continue; const e = (d - L) / d, ka = last || (i === 1 && this.held) ? 0 : 0.5, kb = 1 - ka;   // the last pass goes from the hook to the tail, so no link is ever too long
      x[a] += dx * e * ka; x[a + 1] += dy * e * ka; x[a + 2] += dz * e * ka; x[b] -= dx * e * kb; x[b + 1] -= dy * e * kb; x[b + 2] -= dz * e * kb;
    }
    // The ground (or the sea) under it: nothing sinks in, and what lies there is held back.
    this.rub = 0; for (let i = this.held ? 1 : 0; i <= LINKS; i++) {
      const j = i * 3, r = Math.hypot(x[j], x[j + 1], x[j + 2]), low = R + this.floor[i] + (i >= FIRST ? 0.15 + HALF * 0.9 * this.stand * (this.held ? 1 : 0) : 0.05); if (r >= low) continue;
      const k = low / r; if (i >= FIRST) this.rub++; for (let c = 0; c < 3; c++) { x[j + c] *= k; const v = x[j + c] - o[j + c]; o[j + c] = x[j + c] - v * (this.held ? 0.97 : 0.86); }
    }
    if (!this.held) this.stand *= Math.exp(-0.7 * h);
  }
  node(i) { const j = i * 3; return { x: this.x[j], y: this.x[j + 1], z: this.x[j + 2] }; }
}
