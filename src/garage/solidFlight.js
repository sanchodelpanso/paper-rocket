// How the little test rocket flies: the burn law of sim/solidMotor.js (its grains, its burning edge), with this rocket's own size. No drawing here; it runs in Node too.
//
// Star: a strong start that fades. Round hole: starts soft, pushes hardest at the end. No hole: only the flat end burns, gentle and long.
// One more block: more edge on fire, so more push and more height.
import { GRAINS, RHO, G, R } from '../sim/solidMotor.js';

export const SEG = 1.55, RATE = 2.9, VE = 99, DRY = 2.8, CD = 0.05, LAG = 0.08, MOST = 5;   // a block's height (cm), how fast the fire eats (cm/s), the gas (m/s), rocket without fuel (kg), air drag, build-up of the gas (s), most blocks
export const RAW = 2.1;         // how many times its own weight a raw egg can carry in its basket
export const SHAPES = ['tube', 'star', 'none'];
export const web = (core, n) => GRAINS[core] ? GRAINS[core].web : n * SEG;                                                  // cm to burn through
export const surface = (core, n, b) => GRAINS[core] ? GRAINS[core].edge(b) * n * SEG : b < n * SEG ? Math.PI * R * R : 0;   // cm² on fire
export const fuel = (core, n) => (Math.PI * R * R - (GRAINS[core]?.hole || 0)) * n * SEG * RHO;                             // kg
export const thrust = (core, n, b) => surface(core, n, b) * RHO * RATE * VE;                                                // N

const STEP = 1 / 240;
export class Flight {
  constructor(core, n) { this.core = core; this.n = n; this.web = web(core, n); this.full = this.prop = fuel(core, n); this.b = 0; this.push = 0; this.h = 0; this.v = 0; this.t = 0; this.a = 0; this.load = 1; this.peak = 0; this.when = 0; this.top = 0; this.left = false; this.dud = false; this.over = false; }
  get left01() { return this.full ? this.prop / this.full : 0; }
  get burnt() { return Math.min(1, this.b / this.web); }
  get burning() { return this.b < this.web; }
  tick(dt) {
    const s = surface(this.core, this.n, this.b), flow = s * RHO * RATE; this.push += (flow * VE - this.push) * (1 - Math.exp(-dt / LAG)); if (s > 0) { this.b += RATE * dt; this.prop = Math.max(0, this.prop - flow * dt); } else { this.b = this.web; this.prop = 0; }
    const m = DRY + this.prop, drag = CD * this.v * Math.abs(this.v); let a = (this.push - drag) / m - G; if (this.h <= 0 && a <= 0) { a = 0; this.v = 0; } else this.left = true;
    this.load = this.h > 0 ? Math.max(0, (this.push - drag) / m / G) : Math.max(1, this.push / m / G); if (this.left && this.load > this.peak) { this.peak = this.load; this.when = this.burnt; } this.a = a; this.v += a * dt; this.h += this.v * dt; this.t += dt; if (this.h < 0) { this.h = 0; this.v = 0; }
    this.top = Math.max(this.top, this.h); if (this.left && this.v < 0 && this.h > 0.01) this.over = true; if (!this.burning && this.h <= 0 && this.push < 0.3) { this.over = true; this.dud = this.top < 0.3; }
  }
  // Moves on by dt; stops at the highest point (over) or when a rocket that never left the pad has burned out (over and dud).
  step(dt) { const n = dt > 0 ? Math.max(1, Math.ceil(dt / STEP - 0.05)) : 0; for (let i = 0; i < n && !this.over; i++) this.tick(dt / n); return this; }   // up to the very moment of the picture, or it trembles
}
const memo = {};
// Where a rocket gets to: { top (m), peak (times its weight), when: 'start' | 'end' | 'even' of the burn, t (s to the top), dud }
export function reach(core, n) { const k = core + n; if (memo[k]) return memo[k]; const f = new Flight(core, n); for (let i = 0; i < 240 * 20 && !f.over; i++) f.tick(STEP); return memo[k] = { top: f.top, peak: f.peak, when: core === 'none' ? 'even' : f.when < 0.45 ? 'start' : 'end', t: f.t, dud: f.dud }; }

// The three rings of a game: how much higher than on the pad the egg has to turn round (m), and half the room it has. The last egg is raw.
export const ROOM = 1.12;
export const SETS = [[6.7, 11.75, 5.5], [4.75, 12.7, 6.75], [11.5, 6.6, 3.8], [2.0, 18.0, 5.6]];
// Flags that hang there already: three blocks of each shape.
export const TESTS = SHAPES.map(core => ({ core, n: 3 }));
export const fits = (core, n, at, raw = false) => { const r = reach(core, n); return !r.dud && Math.abs(r.top - at) <= ROOM && !(raw && r.peak > RAW); };
