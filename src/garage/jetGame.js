// Rules of the jet lesson without a picture, so that a tool can play them a thousand times: the handle and its dial, the swing, and the dive from the balloon.
// Everything in them comes from the one engine of sim/jetEngine.js. (The squeezing by hand: sim/jetBreath.js.)
//
//   Lever    where the red handle stands on the dial, and the throttle that belongs to it: the pointer comes to rest right under the handle
//   Swing    the engine on its two chains: how far its push swings it, in radians
//   Dive     the engine falls nose first; the wind turns the fan, and lower down there is air enough for a fire
import { AIR as DEEP } from '../sim/size.js';
import { JetEngine, JET } from '../sim/jetEngine.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const PUSH = 0.8, HOT = 950;                       // tan(angle) for full push · °C at the turbine where somebody pulls the plug
export const lean = thrust => Math.atan(PUSH * thrust);

export class Lever {
  // Runs an engine up in small steps and notes where the pointer comes to rest at each throttle.
  constructor(n = 25) { const e = new JetEngine(JET.idle, true); this.T = Array.from({ length: n + 1 }, (_, i) => { for (let k = 0; k < 150; k++) e.step(1 / 40, { throttle: i / n }); return lean(e.thrust); }); this.lo = this.T[0]; this.hi = this.T[n]; this.n = n; }
  angle(t) { const f = clamp(t, 0, 1) * this.n, i = Math.min(this.n - 1, f | 0); return this.T[i] + (this.T[i + 1] - this.T[i]) * (f - i); }
  throttle(a) { const T = this.T; if (a <= this.lo) return 0; if (a >= this.hi) return 1; let i = 0; while (T[i + 1] < a) i++; return (i + (a - T[i]) / (T[i + 1] - T[i])) / this.n; }
  at(k) { return this.lo + (this.hi - this.lo) * k; }     // k: 0 idle … 1 full
}

export class Swing {
  constructor() { this.a = this.w = 0; }
  step(dt, thrust, pull = 1) { const to = Math.atan(PUSH * thrust * pull), n = Math.ceil(dt / 0.02), h = dt / n; for (let i = 0; i < n; i++) { this.w += ((to - this.a) * 20 - this.w * 6.6) * h; this.a += this.w * h; } return this.a; }
}

const HS = 420 * DEEP;   // the game's air, as deep as sim/size.js says
export const AIR = h => Math.exp(-Math.max(0, h) / HS), THICK = HS * Math.log(1 / JET.catch), THIN = HS * Math.log(1 / JET.starve);   // THICK: below it a fire can be lit again · THIN: above it one goes out
export class Dive {
  // from: where the balloon lets go · floor: where the parachute opens
  constructor({ from = THIN + 300, floor = 95 * DEEP, n = 0.05 } = {}) { this.e = new JetEngine(n, false); Object.assign(this, { h: from, v: 0, floor, t: 0, wait: 0, first: null, lit: null, event: null, low: false }); }
  get air() { return AIR(this.h); } get thick() { return this.air >= JET.catch; } get fast() { return this.e.n >= JET.light[0]; } get ready() { return this.thick && this.fast; }
  step(dt, { fuel = false, spark = false, slope = 1 } = {}) {
    this.event = null; this.t += dt; const e = this.e, air = this.air, vt = 74; this.v += (9.81 * slope - 9.81 * air * (this.v / vt) ** 2) * dt; this.h -= this.v * slope * dt; this.wait = Math.max(0, this.wait - dt); if (this.first == null && this.ready) this.first = this.t;
    const go = spark && fuel && !this.wait && !e.lit; e.step(dt, { throttle: 0, ignite: go, density: air, speed: this.v }); if (spark && !fuel && !e.lit) this.event = 'dry'; else if (e.event) this.event = e.event; if (go && !e.lit) this.wait = 2; if (e.event === 'lit') this.lit = this.t; if (this.h <= this.floor && !e.lit) this.low = true; return this;
  }
}
