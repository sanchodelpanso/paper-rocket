// The race to space in the vacuum lesson (lessons/vacuum.js): rockets with the same engine, only their bells differ. Pure numbers, no three.js.
//
//   airAt(h)         the pressure of the air outside, 1 on the ground, 0 from the edge of space up (the game's own air: sim/size.js, sim/physics3d.js)
//   push(xe, pa)     what the engine does with a bell of length xe: { F, off, pe }: the push, whether the flame has come off the wall, the pressure at the lip. The same sums as sim/duct.js
//   bestBell(pa)     the bell that pushes hardest in this air · longest(pa): the longest one that the flame still fills
//   Flyer            a rocket on its way straight up. Its bell: 'hand' (hold: it grows, let go: the gas pushes it back in), 'fixed', or 'computer' (sets it now and then)
import { FIRE } from '../sim/duct.js';
import { AIR } from '../sim/size.js';
import { PC, SHORT, WIDE, radiusAt, whereWide } from './liquidShape.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, AT = 0.18 ** 2, wide = xe => radiusAt(xe) ** 2 / AT;
export const SEP = 0.6, SHAKE = 0.10;   // the flame lets go of the wall where its pressure falls to this share of the air's; how much push the fluttering costs
export const airAt = h => Math.exp(-Math.max(0, h) / (420 * AIR)) * (1 - soft(800 * AIR, 1000 * AIR, h));
export function push(xe, pa) {
  const e = wide(xe); let es = e, m = FIRE.fast(e), p = FIRE.pressAt(m); const off = p * PC < SEP * pa; if (off) { p = SEP * pa / PC; m = FIRE.machOfPress(p); es = FIRE.areaAt(m); }
  return { F: (p * (1 + FIRE.g * m * m) * es - pa / PC * (off ? es + (e - es) * 0.08 : e)) * (off ? 1 - SHAKE : 1), off, pe: p * PC };
}
const reach = p => { if (p < 1e-5) return WIDE; const r = Math.sqrt(FIRE.areaAt(FIRE.machOfPress(p)) * AT); return r >= radiusAt(WIDE) ? WIDE : clamp(whereWide(r), SHORT, WIDE); };   // how far along the bell the gas has thinned out to the share p of the chamber's pressure
export const longest = pa => reach(SEP * pa / PC);
export const bestBell = pa => reach(pa / PC);   // there the gas leaves with just the pressure of the air: the flame runs on straight
export const F0 = push(SHORT, 1).F;

// stop: the bell stops by itself before it gets too long (help after two defeats)
// twr: how much stronger than its weight at the start · burn: the share of its weight that it burns on the way, sec: how long that takes · out, back: how fast the bell grows and shrinks (share of its length a second)
export const ROCKET = { twr: 1.7, burn: 0.66, sec: 31, g: 9.81, out: 0.55, back: 0.38, bell: 'hand', xe: SHORT, light: 1, every: 2, pace: 1.6 }, TOP = 5000;
export class Flyer {
  constructor(o = {}) { this.S = { ...ROCKET, ...o }; this.reset(); }
  reset() { const S = this.S; this.h = this.v = this.t = this.a = 0; this.xe = this.want = S.xe; this.on = this.hold = this.off = false; this.power = 0; this.c = 0; this.fluttered = 0; this.sense(); return this; }
  get air() { return airAt(this.h); }
  sense() { const q = push(this.xe, this.air); this.off = q.off; this.pe = q.pe; this.F = q.F / F0; this.fit = Math.log(Math.max(q.pe, 1e-3) / Math.max(this.air, 0.02)); }   // fit: 0 the flame runs on straight, above 0 it fans out (the bell is too short), below 0 the air squeezes it (too long)
  step(dt) {
    const S = this.S; this.power += ((this.on ? 1 : 0) - this.power) * Math.min(1, dt * 5);
    if (S.bell === 'hand') this.xe = clamp(this.xe * Math.exp((this.hold ? S.out : -S.back) * dt), SHORT, S.stop ? Math.max(SHORT, longest(this.air) * 0.95) : WIDE);
    if (S.bell === 'computer') { this.c -= dt; if (this.c <= 0) { this.c = S.every; const w = bestBell(this.air); this.moved = Math.abs(w - this.want) > 0.02; this.want = w; } this.xe += clamp(this.want - this.xe, -S.pace * dt, S.pace * dt); }
    this.sense(); if (this.on) this.t += dt; if (this.off && this.on) this.fluttered += dt; const m = 1 - S.burn * Math.min(1, this.t / S.sec); this.a = S.g * (S.twr * S.light * this.F * this.power / m - 1); if (this.h <= 0 && this.a < 0) this.a = this.v = 0;
    this.v += this.a * dt; this.h += this.v * dt; if (this.h < 0) this.h = this.v = 0;
  }
}
// The rivals of the two races. A short bell is light, a wide one heavy.
export const RIVALS = { short: { bell: 'fixed', xe: SHORT, light: 1.022 }, wide: { bell: 'fixed', xe: WIDE, light: 1 }, computer: { bell: 'computer', every: 2 } };
