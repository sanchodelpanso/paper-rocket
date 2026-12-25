// The jet engine breathed by hand, gulp by gulp, before it can do it alone: the rules of the jet lesson, without a picture. A gulp of air is pushed through the squeezer for as long as the player holds on.
//   too short    nothing holds the air back, and it runs out at the front again
//   in the gate  let go: it is lit, and kicks the wheel. The harder it was squeezed, the harder the kick (kickOf in sim/jetEngine.js)
//   too long     it pushes back stronger than the blades can hold it, and bursts out at the front. In a real engine that is called a surge
// The kicks turn the shaft, the shaft runs down by itself, and the faster it turns, the faster the next gulp is in. From JET.idle on it squeezes well enough alone, and nobody has to help any more.
//   const B = new Breath(); each frame B.step(dt, { hold, air }) → B.event: 'in' | 'row' | 'gate' | 'kick' | 'back' | 'burp' | null
//   easy: 0 … 1, more time in the gate for somebody who keeps holding on too long · calm: 0 … 1, the shaft keeps its speed longer, for somebody who needs long pauses · joined: false: the wheel is loose, its kicks don't reach the fan
//   B.n: shaft speed · B.k: how far the gulp is (1: the middle of the gate) · B.p: its pressure · B.hit: how strong the last kick was (1: a good one) · B.air: how full the gulp is (1: at the ground)
import { JET, kickOf } from './jetEngine.js';

export const GATE = [0.72, 1.18], BURST = 1.42, ROWS = 7, SELF = JET.idle;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), press = k => 1 + 2.4 * k, GOOD = kickOf(press(1)), KICK = 0.074, TIME = [1.15, 0.52], REST = 0.16;   // how much a good kick gives · seconds to the middle of the gate, at rest and when it nearly runs alone
export class Breath {
  constructor(n = 0) { this.k = 0; this.n = n; this.free = true; this.rest = 0; this.row = 0; this.hit = 0; this.air = 1; this.wait = false; this.on = false; this.event = null; this.kicks = this.burps = 0; }
  get p() { return press(this.k); } get inGate() { return this.on && this.k >= GATE[0]; }
  // How long a gulp takes to the middle of the gate.
  time(easy = 0) { return (TIME[0] + (TIME[1] - TIME[0]) * clamp(this.n / SELF, 0, 1)) * (1 + 0.5 * easy); }
  step(dt, { hold = false, air = 1, easy = 0, calm = 0, joined = true } = {}) {
    this.event = null; if (!(dt > 0)) return this; this.rest = Math.max(0, this.rest - dt); if (!hold) this.free = true; this.n = Math.max(0, this.n - (0.008 + 0.075 * this.n) * (1 - 0.75 * calm) * dt);
    if (!this.on) { if (hold && this.free && !this.rest) { this.on = true; this.free = false; this.k = 0; this.row = 0; this.air = air; this.event = 'in'; } return this; }
    if (hold) {
      const was = this.k; this.k += dt / this.time(easy); const r = Math.min(ROWS, Math.floor(this.k / GATE[0] * ROWS)); if (r > this.row) { this.row = r; this.event = 'row'; } if (was < GATE[0] && this.k >= GATE[0]) this.event = 'gate';
      if (this.k >= BURST) { this.end('burp', 0.55); this.burps++; this.n *= 0.8; }
    } else if (this.k < GATE[0]) this.end('back', 0.1); else { this.hit = kickOf(this.p) / GOOD; this.end('kick', REST); this.kicks++; if (joined) this.n = Math.min(1, this.n + KICK * this.hit * this.air); }
    return this;
  }
  end(event, rest) { this.on = false; this.event = event; this.rest = rest; }
}
