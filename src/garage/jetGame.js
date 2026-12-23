// The two games of the jet lesson as pure rules, without a picture, so that a tool can play them a thousand times: the chase along the dial and the dive
// from the balloon. Everything in them comes from the one engine of sim/jetEngine.js.
//
//   Lever    where the red handle stands on the dial, and the throttle that belongs to it: the pointer comes to rest right under the handle
//   Swing    the engine on its two chains: how far its push swings it, in radians
//   Chase    a golden field wanders along the dial; lamps light up while the pointer is inside it
//   Dive     the engine falls nose first; the wind turns the fan, and lower down there is air enough for a fire
import { JetEngine, JET } from '../sim/jetEngine.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = t => t * t * (3 - 2 * t), PI = Math.PI;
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

export class Chase {
  // half: half the field's width · need: seconds inside for each lamp · sec: how long the fuel lasts · pace: how briskly the field moves
  constructor(lever, { half = 0.075, need = 1.7, lamps = 10, sec = 42, pace = 1, say = 0.85, wide = 1, rnd = Math.random } = {}) {
    Object.assign(this, { lever, half, need, lamps, sec, pace, say, wide, rnd }); this.left = sec; this.got = 0; this.t = 0; this.out = 0; this.in = false; this.k = 0.36; this.moves = 0; this.phase = 'rest'; this.p = 0; this.dir = 0; this.from = this.to = this.k; this.time = 2.6; this.at = lever.at(this.k); this.won = this.over = false; this.event = null;
  }
  // The field rests, says where it is going to go (dir: 1 more push, -1 less), and goes there.
  plan() {
    const r = this.rnd, up = this.k < 0.42 ? 1 : this.k > 0.72 ? -1 : r() < 0.5 ? 1 : -1, far = this.wide * (0.20 + 0.26 * r() + Math.min(0.12, this.moves * 0.02)); this.from = this.k; this.to = clamp(this.k + up * far, 0.12, 0.94); this.dir = Math.sign(this.to - this.from); this.moves++;
    this.glide = (0.35 + Math.abs(this.to - this.from) * (this.moves % 3 === 0 ? 1.0 : 2.6)) / this.pace;
  }
  step(dt, angle) {
    this.event = null; if (this.won || this.over) return this; this.t += dt; this.p += dt;
    if (this.phase === 'rest' && this.p >= this.time) { this.plan(); this.phase = 'say'; this.p = 0; this.event = 'say'; this.time = this.say; }
    else if (this.phase === 'say' && this.p >= this.time) { this.phase = 'go'; this.p = 0; }
    else if (this.phase === 'go') { const u = Math.min(1, this.p / this.glide); this.k = this.from + (this.to - this.from) * ease(u); if (u >= 1) { this.phase = 'rest'; this.p = 0; this.dir = 0; this.time = (0.55 + 0.9 * this.rnd()) / this.pace; } }
    this.at = this.lever.at(this.k); this.in = Math.abs(angle - this.at) < this.half; const was = Math.floor(this.got);
    if (this.in) { this.out = 0; this.got = Math.min(this.lamps, this.got + dt / this.need); } else { this.out += dt; if (this.out > 1.1) this.got = Math.max(0, this.got - dt / 2.6); }
    const now = Math.floor(this.got + 1e-6); if (now > was) this.event = 'lamp'; else if (now < was) this.event = 'dark'; this.left = Math.max(0, this.left - dt); if (this.got >= this.lamps - 1e-6) { this.won = true; this.event = 'won'; } else if (this.left <= 0) { this.over = true; this.event = 'empty'; } return this;
  }
}

export const AIR = h => Math.exp(-Math.max(0, h) / 420);
export class Dive {
  // from: where the balloon lets go · floor: where the parachute opens
  constructor({ from = 850, floor = 95, n = 0.05 } = {}) { this.e = new JetEngine(n, false); Object.assign(this, { h: from, v: 0, floor, t: 0, wait: 0, first: null, lit: null, event: null, low: false }); }
  get air() { return AIR(this.h); } get thick() { return this.air >= JET.catch; } get fast() { return this.e.n >= JET.light[0]; } get ready() { return this.thick && this.fast; }
  step(dt, { fuel = false, spark = false, slope = 1 } = {}) {
    this.event = null; this.t += dt; const e = this.e, air = this.air, vt = 74; this.v += (9.81 * slope - 9.81 * air * (this.v / vt) ** 2) * dt; this.h -= this.v * slope * dt; this.wait = Math.max(0, this.wait - dt); if (this.first == null && this.ready) this.first = this.t;
    const go = spark && fuel && !this.wait && !e.lit; e.step(dt, { throttle: 0, ignite: go, density: air, speed: this.v }); if (spark && !fuel && !e.lit) this.event = 'dry'; else if (e.event) this.event = e.event; if (go && !e.lit) this.wait = 2; if (e.event === 'lit') this.lit = this.t; if (this.h <= this.floor && !e.lit) this.low = true; return this;
  }
}
