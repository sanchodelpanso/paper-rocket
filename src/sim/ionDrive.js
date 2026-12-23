// The ion thruster and the race against a chemical puck. Real formulas in real units (kg, m, s, volts, watts); only the
// race runs fast: 1 second on the desk is 1 day out there.
//
// An ion thruster spends electricity to throw very little gas very fast. The voltage between its two grids sets the
// speed of the gas, v = √(2qV/m). Its push is gas per second × that speed, which is the same as
// 2 · efficiency · power / speed: so a faster gas needs more light on the panel for the same push, but far less gas.
const D2R = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const Q = 1.602e-19, XENON = 2.18e-25, G = 9.81, DAY = 86400;   // charge of one ion, mass of one xenon atom (131 u)
export const SHEET = 0.005;       // kg: one sheet of A4 paper
export const PULL = 450;          // volts: from here on the grids draw out every ion the chamber makes

// P: watts of electricity when the panel faces the lamp · eta: the share of it that ends up in the stream
// flow: kg of xenon per second while the valve is open
export const BIG = { P: 2000, eta: 0.65, flow: 1.35e-6 };        // the one on the desk, real size: as much power as a kettle
const copy = k => ({ P: BIG.P * k, eta: BIG.eta, flow: BIG.flow * k });

// The race. Both pucks carry one gram of fuel; the ion puck is heavier, it has a panel and electronics on board.
export const RACE = { fuel: 0.001, days: 31, ion: 0.14, chem: 0.0217, ve: 2650, burst: 0.7, D: 3.62e8, dark: [0.41, 0.59], lit: 0.8 };
export const MINI = copy(RACE.fuel / (RACE.days * DAY) / BIG.flow);   // the small copy on the puck: its gram lasts `days` days

export const exhaust = volts => Math.sqrt(2 * Q * Math.max(0, volts) / XENON);        // speed of the ions, m/s
export const faceOn = deg => Math.max(0, Math.cos(deg * D2R));                        // share of the light a tilted panel catches
export const rocketEq = (ve, before, after) => ve * Math.log(before / after);         // speed gained by throwing mass away
export const drawn = volts => clamp((volts / PULL) ** 1.5, 0, 1);                     // Child's law: weak grids can't pull all the ions out

// What the engine does at a voltage and a share of light (0..1). need > have: the grids ask for more than there is.
export function thruster(E, volts, light) {
  const have = E.P * light, share = drawn(volts), ve = exhaust(volts), need = 0.5 * share * E.flow * ve * ve / E.eta;
  const V = have * E.eta * XENON / (E.flow * Q), limit = V >= PULL ? V : (V * PULL ** 1.5) ** 0.4;   // the voltage this light can feed
  return { have, need, ve, share, limit, F: ve > 0 ? 2 * E.eta * Math.min(need, have) / ve : 0 };
}

// The grids with their fuse. Ask for more power than the panel gives and after a moment they spark and switch off for a
// while, with the valve shut. In full darkness nothing sparks: the gas just leaks out unused.
export const TRIP = { after: 0.35, off: 1.7 };
export const newGrids = () => ({ off: 0, over: 0, trips: 0 });
export function runGrids(g, E, { volts, light, on, shade = 1 }, dt) {
  const th = thruster(E, volts, light); let spark = false, F = 0, used = 0;
  if (g.off > 0) g.off = Math.max(0, g.off - dt);
  else if (on) {
    used = E.flow;
    if (th.need <= th.have) { g.over = 0; F = th.F; }
    else if (shade > 0.99 && th.have > 0.04 * E.P) { F = th.F * 0.5; if ((g.over += dt) > TRIP.after) { g.over = 0; g.off = TRIP.off; g.trips++; spark = true; F = 0; } }
    else g.over = 0;
  } else g.over = 0;
  return { ...th, F, used, spark, run: F > 0, waste: used > 0 && !F };
}

// ---------- The race ----------
export const shadeAt = f => 1 - smooth(RACE.dark[0] - 0.006, RACE.dark[0] + 0.006, f) * (1 - smooth(RACE.dark[1] - 0.006, RACE.dark[1] + 0.006, f));
export const inDark = f => f > RACE.dark[0] && f < RACE.dark[1];
export const newRace = () => ({ t: 0, x: 0, v: 0, xe: RACE.fuel, cx: 0, cv: 0, cf: RACE.fuel, g: newGrids(), dim: 0, idle: 0, leak: 0, faster: 0, passed: 0, done: 0, lost: 0 });

// One step of dt days. volts · miss: degrees between the panel and the lamp · on: is the xenon valve open?
export function raceStep(r, dt, { volts, miss, on }) {
  const s = dt * DAY, f = r.x / RACE.D, shade = shadeAt(f), aim = faceOn(miss), dark = inDark(f);
  if (r.cf > 0) { const m = RACE.chem + r.cf, b = Math.min(r.cf, RACE.fuel * dt / RACE.burst); r.cv += rocketEq(RACE.ve, m, m - b); r.cf -= b; }   // one short burst
  r.cx += r.cv * s;                                                                      // and then it can only coast
  const e = runGrids(r.g, MINI, { volts, light: aim * shade, on: on && r.xe > 0, shade }, dt);
  r.xe = Math.max(0, r.xe - e.used * s); r.v += e.F / (RACE.ion + r.xe) * s; r.x += r.v * s; r.t += dt;
  if (shade > 0.99 && aim < RACE.lit) r.dim += dt;                                       // badly aimed, outside the shadow
  r.idle = shade > 0.99 && on && r.xe > 0 && e.need > e.have && aim < 0.85 ? r.idle + dt : 0;   // the engine is dead because the panel looks away
  if (dark && e.used) r.leak += e.used * s / RACE.fuel;
  if (!r.faster && r.v > r.cv && r.cf <= 0) r.faster = r.t;
  if (!r.passed && r.faster && r.x > r.cx && r.cx < RACE.D) r.passed = r.t;
  if (!r.done && r.x >= RACE.D) r.done = r.t;
  if (!r.lost && !r.done && r.cx >= RACE.D) r.lost = r.t;
  return { ...e, shade, dark, aim };
}
// Stamps of a finished race: clean = the panel was lit all the way, ace = coasted through the dark and has xenon left.
export const SPARE = 0.05;
export const judge = r => ({ won: !!r.done && !r.lost, clean: r.dim < 0.8, ace: r.leak < 0.05 && r.xe / RACE.fuel >= SPARE });
