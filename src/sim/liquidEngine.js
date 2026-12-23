// The liquid rocket on its test sled: two tanks, two valves, two pumps, one fire, and the ride up and down two rails.
// Pure numbers in SI units, no three.js: garage/lessons/liquid.js shows them, Node can run them.
//
// A valve lets liquid run from its tank through the pump into the chamber. There oxygen and fuel burn 2.3 to 1 (by mass),
// and push = flow × exhaust speed. The push follows the throttle about a quarter of a second late: the valves need time to
// turn and the chamber has to fill. Fuel that comes in with no fire waiting piles up in the chamber; light a pile and it
// all burns at once: a hard start. The sled gets lighter as the tanks empty, so the same push lifts it more and more.
export const G = 9.81;
export const SLED = {
  dry: 280, ox: 154, fuel: 66,           // kg: sled and engine; oxygen and fuel in full tanks
  push: 7650, speed: 1330, bar: 20,      // full throttle: newtons, exhaust speed (m/s), chamber pressure
  min: 25, start: 45,                    // throttle %: the lowest the fire can live on, and where a start sets it
  valve: 0.11, fill: 0.15,               // seconds for a valve to follow the throttle, and for the chamber to fill
  rub: 0.95,                             // the brushes on the rails brake the sled: m/s² for every m/s
  top: 21, spring: 2300,                 // metres of rail up to the soft spring, and its strength (N per m)
  pile: 0.5, soak: 0.9,                  // kg of unburnt fuel that makes a hard start; kg/s that stay in the chamber
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class LiquidRocket {
  // own: other numbers than SLED's, for another rocket of the same kind
  constructor(own = null) { this.S = own ? { ...SLED, ...own } : SLED; this.h = 0; this.v = 0; this.thr = this.S.start; this.o = this.f = 0; this.F = 0; this.spin = 0; this.lit = false; this.pile = 0; this.events = []; this.refill(); this.close(); }
  refill() { this.ox = this.S.ox; this.fuel = this.S.fuel; }
  get mass() { return this.S.dry + this.ox + this.fuel; }
  get weight() { return this.mass * G; }
  get bar() { return this.F / this.S.push * this.S.bar; }
  get onPad() { return this.h <= 0; }
  get hoverThr() { return this.weight / this.S.push * 100; }       // the throttle that just carries it
  say(type, x) { this.events.push({ type, x }); }

  // ---------- The switches ----------
  close() { this.wantO = this.wantF = this.lit = false; this.auto = -1; this.wait = 0; }
  oxygen() { if (this.wantO) return; this.wantO = true; this.say('valve', 'ox'); if (this.pile > 0.02) this.fuse = 0.4; }
  fuelOn() { if (this.wantF) return; this.wantF = true; this.say('valve', 'fuel'); }
  // A spark finds fuel and oxygen just arriving: it runs. Anything else goes wrong, and says why.
  spark() {
    if (this.lit) return; this.say('spark');
    if (!this.wantF && !this.wantO) return this.bang('empty'); if (!this.wantF) return this.bang('oxygen');
    if (!this.wantO) return this.bang('fuel'); if (this.pile > this.S.pile) return this.bang('late');
    this.fuse = 0; this.pile = 0; this.lit = true; this.say('lit');
  }
  bang(why) { this.close(); this.fuse = 0; this.say('bang', why); if (this.pile > 0.02 && this.onPad) { this.v = 3.2; this.h = 0.001; } this.pile = 0; this.o = this.f = 0; }
  stop() { if (this.lit) this.say('stop'); this.close(); }
  restart() { if (this.lit || this.auto >= 0) return; this.pile = 0; this.auto = 0; }   // oxygen, fuel, spark, in half a second

  // ---------- Time ----------
  step(dt) { for (let n = Math.max(1, Math.ceil(dt * 240)), i = 0; i < n; i++) this.tick(dt / n); }
  tick(dt) {
    if (this.auto >= 0) { const a = this.auto, b = this.auto += dt; if (a === 0) this.oxygen(); if (a < 0.16 && b >= 0.16) this.fuelOn(); if (a < 0.34 && b >= 0.34) { this.auto = -1; this.spark(); } }
    const t = this.lit ? this.thr / 100 : 0.3, k = 1 - Math.exp(-dt / this.S.valve), full = this.S.push / this.S.speed, mix = this.S.ox / (this.S.ox + this.S.fuel);
    this.o += ((this.wantO ? t : 0) - this.o) * k; this.f += ((this.wantF ? t : 0) - this.f) * k;
    const qo = this.o * full * mix, qf = this.f * full * (1 - mix); this.ox = Math.max(0, this.ox - qo * dt); this.fuel = Math.max(0, this.fuel - qf * dt); this.used = (this.used || 0) + (qo + qf) * dt;
    this.spin += (Math.max(this.wantO ? this.o : 0, this.wantF ? this.f : 0) - this.spin) * (1 - Math.exp(-dt / 0.35));
    // no fire: the fuel collects; oxygen blowing through carries most of it out of the bell again
    if (!this.lit) { if (this.wantF) this.pile += this.S.soak * (this.f / 0.3) * (this.wantO ? 0.13 : 1) * dt; else this.pile = Math.max(0, this.pile - dt * 0.5); }
    if (this.fuse > 0 && (this.fuse -= dt) <= 0) return this.bang('fuel');
    if (this.wantF && !this.wantO && this.pile > this.S.pile * 4.4) return this.bang('fuel');
    if (this.wantF && this.wantO && !this.lit && this.auto < 0 && this.pile > this.S.pile * 1.9) return this.bang('late');
    if (this.lit && (this.ox <= 0 || this.fuel <= 0)) { this.close(); this.say('dry'); }
    this.F += ((this.lit ? (qo + qf) * this.S.speed : 0) - this.F) * (1 - Math.exp(-dt / (this.lit ? this.S.fill : 0.07)));
    // the ride: push against weight, brushes on the rails, a soft spring at the top, a cushion on the pad
    let N = this.F - this.weight - this.S.rub * this.mass * this.v; if (this.h > this.S.top) N -= (this.h - this.S.top) * this.S.spring + this.v * 260;
    if (this.h <= 0 && N <= 0 && this.v <= 0) { this.h = 0; this.v = 0; return; }
    this.v += N / this.mass * dt; const h0 = this.h; this.h += this.v * dt; if (h0 <= this.S.top && this.h > this.S.top) this.say('top');
    if (this.h <= 0 && this.v < 0) { const hit = -this.v; this.h = 0; this.v = hit > 2.5 ? hit * 0.22 : 0; if (this.v) this.h = 1e-4; if (hit > 0.02) this.say('land', hit); }
  }
}
