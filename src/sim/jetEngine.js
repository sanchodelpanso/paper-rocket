// A small turbojet: a compressor and a turbine on one shaft, with a fire between them. Pure physics, no drawing, so the
// jet lab and a flying jet can run the same engine. Speeds, flows and thrust are shares of full power (1 = 100%).
//
// Nothing here is scripted; it all follows from the work balance on the shaft. Squeezing air costs work and warms it. Hot
// gas gives work back in the turbine. When that is more than the squeezing needs, the shaft speeds up. Fuel answers at
// once but the heavy shaft does not, so a slammed throttle meets too little air: the gas gets far too hot long before
// the fan catches up. Take the air away and the fire dies, while the shaft keeps coasting for a few seconds.
const T0 = 288, K = 273, POW = 2 / 7;                      // air outside (kelvin), 0 °C, and how air warms when squeezed
export const JET = {
  light: [0.2, 0.32],         // shaft speed where the burner lights cleanly; the lab's starter gives up above it
  idle: 0.45,                 // shaft speed with the throttle closed
  warn: 900, melt: 1050,      // °C at the turbine blades: too hot, and melting
  meltTime: 0.55,             // seconds above `melt` that the blades survive
  starve: 0.213, catch: 0.29, // share of sea-level air at the intake: below the first the fire dies (1300 m up), above the second it can be lit again (1040 m)
  squeeze: 3.5,               // full speed presses the air to 1 + squeeze times the pressure outside
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const pressureAt = n => 1 + JET.squeeze * n * n;     // behind the compressor, in intake pressures
const xOf = n => pressureAt(n) ** POW, X1 = xOf(1), FULL = 850 + K;
export const squeezeHeat = n => T0 * (xOf(n) - 1) / 0.85;    // how much warmer the squeezed air is (K); the turbine gives the same amount back
const BURN = FULL - T0 - squeezeHeat(1), OUT = FULL - squeezeHeat(1);      // warmth from full fuel in full air flow (K); gas in the jet pipe at full power (K)
const steady = n => (FULL / X1 * xOf(n) - T0 - squeezeHeat(n)) / BURN * n;  // the fuel that keeps the shaft at n
const IDLE_FUEL = steady(JET.idle), START_MIX = 1.12;
// One gulp of air, squeezed to p times the pressure outside and then lit: what it gives to the wheel, 1 = as much as at full power. Squeezed air packs more into the same room, and it pushes the wheel through a greater drop.
const punch = p => { const x = p ** POW, warm = 1 + (x - 1) / 0.85; return p / warm * (T0 * warm + BURN) / FULL * (1 - 1 / x); };
export const kickOf = p => p <= 1 ? 0 : punch(p) / punch(1 + JET.squeeze);

export class JetEngine {
  constructor(n = 0, lit = false) { this.reset(n, lit); }
  // Stopped and cold, or already running at shaft speed n.
  reset(n = 0, lit = false) {
    Object.assign(this, { n, lit, breath: 1, air: n, thrust: 0, jet: 0, over: 0, starving: 0, flare: 0, melted: false, event: null, out: Infinity });
    this.pump = this.fuel = lit ? steady(Math.max(n, JET.idle)) : 0; this.mix = lit ? this.fuel / n : 0; this.gas = this.temp = lit ? FULL / X1 * xOf(n) - K : T0 - K; this.pipe = T0; return this;
  }
  // One time step. throttle 0..1 (0 = idle) · shutter: how far the intake is open, 0..1 · starter: the electric motor turns the shaft ·
  // ignite: spark now · density: air outside, 1 = sea level · speed: flight speed in m/s (the wind keeps a dead engine turning).
  // Afterwards read n, air, temp, thrust, lit ... and `event`: 'lit', 'flameout', 'hotstart', 'no-air', 'no-wind' or 'melted'.
  step(dt, { throttle = 0, shutter = 1, starter = false, ignite = false, density = 1, speed = 0 } = {}) {
    this.event = null; if (!(dt > 0)) return this;
    const n = this.n, open = clamp(shutter, 0.025, 1), b = this.breath = density * open, air = this.air = n * b, rise = squeezeHeat(n), x = xOf(n);
    if (ignite && !this.lit) this.spark(b);

    // Fuel: the pump answers in a tenth of a second. It feels the pressure of the air (less air, less fuel), but not how fast
    // the shaft turns. Only the start is metered, or the first flame would cook the blades.
    this.pump += ((this.lit ? Math.min(IDLE_FUEL, START_MIX * n) + (1 - IDLE_FUEL) * 1.03 * clamp(throttle, 0, 1) : 0) - this.pump) * Math.min(1, dt * 9); this.fuel = this.pump * b;

    // Fire: how hot the gas gets depends on the fuel for each breath of air. The blades and the gauge follow a moment later.
    this.mix = this.fuel / Math.max(air, 1e-4); this.gas = T0 - K + rise + (this.lit ? BURN * Math.min(this.mix, 2.4) : 0) + 1150 * this.flare; this.flare = Math.max(0, this.flare - dt / 1.1);
    this.temp += (this.gas - this.temp) * Math.min(1, dt / (this.gas > this.temp ? 0.38 : 0.6));
    if (this.lit) {
      this.out = 0; this.starving = b < JET.starve ? this.starving + dt : Math.max(0, this.starving - dt * 2); this.over = this.temp > JET.melt ? this.over + dt : Math.max(0, this.over - dt);
      if (this.over > JET.meltTime) { this.melted = true; this.quench('melted'); } else if (this.starving > 0.3 || n < 0.1) this.quench('flameout');
    } else this.out += dt;   // seconds since the fire went out

    // Shaft: work out of the turbine minus work into the compressor, plus the starter and the wind of flight. It coasts down
    // more gently than it should for its size, so there is time to light it again.
    const net = (this.gas + K) * X1 / FULL * (1 - 1 / x) - (x - 1), mill = Math.min(0.42, speed / 300); let a = b * net * (net > 0 ? 2 : 1.25) - 0.004;
    if (starter) a += Math.max(0, 0.21 * (1 - n / 0.56)); if (this.melted) a -= 0.7; else if (n < mill) a += (mill - n) * 0.9; this.n = clamp(n + a * dt, 0, 1.08);

    // Push: kilos of gas a second times how fast it leaves. Hot gas is thin, so the same kilos must leave faster.
    this.pipe = Math.max(T0, this.gas + K - rise); this.jet = n * open * this.pipe / OUT; this.thrust = air * this.jet; return this;
  }
  spark(b) {
    if (this.melted) return; const n = this.n;
    if (b < JET.catch) this.event = 'no-air'; else if (n < 0.035) this.event = 'no-wind';
    else if (n < JET.light[0]) { this.event = 'hotstart'; this.flare = 1; }   // more fuel than air: the rest burns behind the engine
    else { this.event = 'lit'; this.lit = true; this.starving = this.over = 0; this.pump = START_MIX * n * 0.6; }
  }
  quench(why) { this.lit = false; this.event = why; this.out = this.starving = this.over = 0; }
}
