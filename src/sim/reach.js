// How far one tank takes a plane when it flies at this or that height: the racer and the jet as a moving point, with the pushes and the drag of the real flight model (physics3d.js):
// off the runway, up, and on until the tank is empty. For the globe in the garage (garage/lessons/globe.js). Two things pull against each other: high up there is less air in the
// way, but also less air for the fire.
//
//   new Hop('jet')          stands on the runway with a full tank · step(dt, want): dt seconds on, heading for a height of `want` metres
//                           s: metres on its way (below 0: it is still turning round over the field) · h: height · v: speed · fuel: 0 … 1 · lit: does the fire burn · drag, push: newtons · event: 'out', 'lit', 'empty', 'down'
//   reach('jet', h)         metres on one tank at that height, from the runway
//   left(hop, want)         how much farther this one gets
//   cruise('jet', h)        level flight there: its speed, its drag, and what it drinks for a kilometre
//   glide('jet', h)         metres it still sails from there without fire
//   way(a, b)               the shortest way between two places of the globe, in metres · a, b: [lat, lon]
import { R } from './size.js';
import { PLANE, JET, SURFACES, JET_SURFACES, airDensity, pistonFactor, STARVE } from './physics3d.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), D2R = Math.PI / 180, G0 = 9.81, RHO0 = 1.225;
export const HUNGER = 5.6;                       // the journey's tanks are small, as the planet is: they last less than a fifth of the time (TANK in game/trips/trip.js). At 5 San Francisco was in reach from 330 m on, just over the clouds: now it takes 660 m, at 6 it is out of reach
export const OUT = JET.outAlt, LIGHT = JET.catchAlt;
export const airAt = h => airDensity(h) / RHO0;  // share of the air down at the sea
const kind = (c, all, lift, climb, turn) => { const w = all.filter(s => s.wing), S = w.reduce((a, s) => a + s.area, 0); return { c, S, w: w[0], skin: all.reduce((a, s) => a + s.area * s.cd0, 0), lift, climb, turn }; };
const K = { racer: kind(PLANE, SURFACES, 32, 42, 600), jet: kind(JET, JET_SURFACES, 45, 80, 2400) };   // lift: the speed at which it leaves the ground · climb: the one it climbs with (m/s) · turn: the home strip points south, so it flies so many metres before it is back over the field and on its way

// The engine at speed v in air of thickness rho: { T: push in newtons, use: share of the tank a second }. n: how fast the jet's heavy fan turns. The racer's engine misses in thin air, now and then: here that is spread evenly.
function engine({ c }, rho, v, lit, n) {
  if (!lit) return { T: 0, use: 0 }; const air = rho / RHO0; if (c.jet) { const p = n ** c.curve * air ** c.lapse * (1 - c.ram * Math.min(v, 200)); return { T: c.Tstatic * p, use: c.burn * HUNGER * (0.1 + 0.9 * p) }; }
  const miss = air < STARVE ? 6 * (1.15 - air / STARVE) * 0.19 : 0, p = pistonFactor(rho) * (1 + 0.25 * miss) / (1 + miss); return { T: p * Math.min(c.Tstatic, c.eta * c.power / Math.max(v, 1)), use: (c.burn * p + 0.0002) * HUNGER };
}
// What holds it back: the body and the wings' skin, and what carrying the weight costs. The little planet falls away under a fast plane, so it weighs less.
function dragAt({ c, S, w, skin }, rho, v, flying) {
  const q = 0.5 * rho * v * v, hard = c.jet ? 1 + clamp((v - c.soundV) / c.soundW, 0, 4) ** 2 : 1, body = q * (c.f * (c.jet ? 1 : 1 - c.gearF) * hard + skin); if (!flying) return body + c.mass * 0.3;
  const cl = Math.min(1.3, c.mass * Math.max(0, G0 - v * v / R) / (q * S)), a = Math.sin(cl / w.slope * D2R); return body + q * S * (w.k * cl * cl + 0.15 * a * a);
}

export class Hop {
  constructor(id = 'jet') { this.id = id; this.K = K[id]; this.reset(); }
  reset() { return Object.assign(this, { s: -this.K.turn, h: 0, v: 0, vh: 0, fuel: 1, lit: true, n: 0.45, push: 0, drag: 0, event: null, t: 0 }); }
  like(o) { for (const k of ['s', 'h', 'v', 'vh', 'fuel', 'lit', 'n']) this[k] = o[k]; return this; }
  get down() { return this.fuel <= 0; }
  step(dt, want) {
    const { K: P } = this, { c } = P, rho = airDensity(this.h); this.event = null; this.t += dt; if (this.fuel <= 0) return this;
    if (c.jet) { if (this.lit && this.h > OUT) { this.lit = false; this.event = 'out'; } else if (!this.lit && this.h < LIGHT) { this.lit = true; this.event = 'lit'; } }
    if (c.jet) this.n = this.lit ? Math.min(1, this.n + (c.spin[0] + c.spin[1] * clamp((this.n - c.idle) / (1 - c.idle), 0, 1)) * dt) : Math.max(c.idle, this.n - 0.1 * dt);
    const fly = this.h > 0.5 || this.v >= P.lift, { T, use } = engine(P, rho, this.v, this.lit, this.n), D = dragAt(P, rho, Math.max(this.v, 1), fly); this.push = T; this.drag = D; const W = c.mass * G0, spare = (T - D) / W * this.v;   // how fast it could climb with what is left over
    // It climbs with what the engine has to spare, but never slower than its climbing speed. Where the engine cannot hold it, it sinks.
    let vh = 0; if (fly) { const to = clamp((want - this.h) * 0.5, -45, 60); vh = to > 0 ? (this.v > P.climb ? Math.min(to, Math.max(0, spare) + (this.v - P.climb) * 0.6) : Math.min(0, spare)) : this.v < P.climb && spare < 0 ? Math.min(to, spare) : to; }
    this.vh += (vh - this.vh) * Math.min(1, dt * 3); this.v = Math.max(0, this.v + ((T - D) / c.mass - G0 * this.vh / Math.max(this.v, 5) * (fly ? 1 : 0)) * dt); this.h = Math.max(0, this.h + this.vh * dt); this.s += Math.sqrt(Math.max(0, this.v ** 2 - this.vh ** 2)) * dt;
    this.fuel -= use * dt; if (this.fuel <= 0) { this.fuel = 0; this.event = 'empty'; } return this;
  }
}
const probe = { racer: new Hop('racer'), jet: new Hop('jet') }, memo = new Map(), H = 0.5;
export function left(o, want, most = 700) { const p = probe[o.id].like(o); for (let i = 0; i < most && p.fuel > 0; i++) p.step(H, want); return p.s - o.s; }
export function reach(id, h) { const k = `${id}${Math.round(h / 5)}`; if (!memo.has(k)) { const p = probe[id].reset(); let top = 0; for (let i = 0; i < 1200 && p.fuel > 0; i++) { p.step(H, Math.round(h / 5) * 5); top = Math.max(top, p.h); } memo.set(k, { s: p.s, top }); } return memo.get(k); }   // top: how high it got
const calm = new Map();
// Level flight at that height, as fast as the engine can: { v, drag, km: share of the tank it drinks for one kilometre }, or null where it cannot stay up.
export function cruise(id, h) {
  const k = `${id}${Math.round(h / 5)}`; if (calm.has(k)) return calm.get(k); const P = K[id], rho = airDensity(Math.round(h / 5) * 5), lit = !P.c.jet || h <= OUT; let v = 220, out = null;
  for (; v > 25; v -= 0.5) { const e = engine(P, rho, v, lit, 1), D = dragAt(P, rho, v, true); if (e.T >= D) { out = { v, drag: D, km: e.use * 1000 / v }; break; } } calm.set(k, out); return out;
}
// Without fire: how far it gets from that height, sailing down as flat as it can.
export function glide(id, h) { const P = K[id]; let d = 0; for (let y = h; y > 0; y -= 20) { let D = Infinity; for (let v = 40; v < 200; v += 5) D = Math.min(D, dragAt(P, airDensity(y), v, true)); d += Math.min(20, y) * P.c.mass * G0 / D; } return d; }
export function way([la, lo], [lb, lp]) { const a = la * D2R, b = lb * D2R; return R * Math.acos(clamp(Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos((lp - lo) * D2R), -1, 1)); }
