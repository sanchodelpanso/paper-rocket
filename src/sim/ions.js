// The inside of an ion thruster, slowed down until you can watch it. Lazy xenon atoms bounce about in a round chamber. Fast electrons whirl
// through it on a corkscrew, because magnets bend their way. One that hits an atom knocks an electron off it: what is left is a little plus, an ion.
// Two grids with a voltage between them pull the ions out through their holes (½mv² = qU: four times the voltage, twice the speed). A helper
// outside, the neutraliser, throws the electrons after them: without it the thruster keeps all the minuses and pulls its own ions back.
//
// Frame: the model's (metres). x: along the beam, 0 at the inner grid; the chamber is cut open at z = 0, only its back half (z < 0) is used.
// True to life: the shape of an electron's way in the field, the speed behind the grids, the push = ions a second × speed. Not true: how fast it
// all goes. 30 km a second is TOP here, so one second is about a 20 000th of a real one, and the atoms are hurried up a bit (else they would stand still).
import { R } from './size.js';
export const TOP = 6.4;                                                                  // m/s on the stage at the full pull (4)
export const kmps = pull => 15 * Math.sqrt(Math.max(0, pull));                           // the real speed for a pull of 1 … 4 (153 … 612 volts)
const RAD = 0.016, LAZY = 0.2, FAST = 5.2, WIDE = 0.6, HIT = 0.036, PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Ions {
  constructor(o = {}) {
    // holes: [[y, z]] of both grids · feed: places where the gas comes in · tip: the hot cathode · helper: the neutraliser · dish: [x, y, radius] of the plate the beam blows on · spread: how wide the beam is there (1: as wide as the grids)
    Object.assign(this, { x0: -0.95, R: 0.62, xa: 0, xb: 0.14, dome: [0.036, 0.6], hole: 0.0275, holes: rows(), feed: [[-0.815, 0, -0.46]], tip: [-0.68, 0, 0], helper: [0.35, 0.755, 0], dish: [1.93, 0, 0.17], end: 3.05, spread: 0.26, max: 320, rnd: Math.random }, o);
    Object.assign(this, { bits: [], els: [], mist: [], flow: 0, heat: 0, pull: 0, help: true, Q: 0, push: 0, sum: 0, out: 0, t: 0, on: {} });
    // bits: atoms and ions { x, y, z, vx, vy, vz, q: 1 is an ion, past: it has left the grids } · els: electrons in the chamber · mist: electrons of the helper
    // flow: atoms let in a second · heat: electrons a second from the cathode by itself · pull: 0 (grids off) … 4 · help: the neutraliser runs · Q: minuses left behind
  }
  get inside() { let n = 0; for (const b of this.bits) if (!b.past) n++; return n; }
  get charged() { let n = 0; for (const b of this.bits) if (b.q && !b.past) n++; return n; }
  skin(y, z) { return this.dome[0] * (1 - 2 * (y * y + z * z) / this.dome[1] ** 2); }    // the grids bulge a little
  nearest(y, z) { let b = null, d = 9; for (const h of this.holes) { const q = (h[0] - y) ** 2 + (h[1] - z) ** 2; if (q < d) { d = q; b = h; } } return [b, Math.sqrt(d)]; }
  dir(v) { const c = 2 * this.rnd() - 1, s = Math.sqrt(1 - c * c), a = this.rnd() * 2 * PI; return [v * c, v * s * Math.cos(a), v * s * Math.sin(a)]; }

  // One more lazy atom, from a hole of the feed pipe (or anywhere in the chamber).
  let(any = false) {
    const f = this.feed[Math.floor(this.rnd() * this.feed.length)], v = LAZY * (0.6 + 0.9 * this.rnd()); let p = f, d = this.dir(v);
    if (any) { const r = this.R * 0.95 * Math.sqrt(this.rnd()), a = -PI * this.rnd(); p = [this.x0 + 0.03 + (this.xa - this.x0 - 0.1) * this.rnd(), r * Math.cos(a), r * Math.sin(a)]; } else d = [v * 1.3 + 0.1, d[1] * 1.2, d[2] * 1.2];
    const b = { x: p[0], y: p[1], z: Math.min(-RAD, p[2]), vx: d[0], vy: d[1], vz: d[2], q: 0, past: false, h: null, age: 0, lit: 0, aim: null }; this.bits.push(b); return b;
  }
  // An electron from the hot tip that will hit just this atom. In the field its way is a corkscrew on one circle through the axis: after the time t it is
  // 2ρ·sin(ωt/2) away from the axis and v∥·t along. With s = ωt/2 the two speeds fit together when (X/s)² + (R/sin s)² = W². There are two such ways,
  // one on either side: the one is taken that lies in the back half, which is still there.
  zap(b, turns = 2) {
    if (!b || b.q || b.aim || b.past) return null; b.vx *= 0.3; b.vy *= 0.3; b.vz *= 0.3; let t = 0.8, e;
    for (let i = 0; i < 4; i++) {
      const X = b.x + b.vx * t - this.tip[0], Y = b.y + b.vy * t - this.tip[1], Z = b.z + b.vz * t - this.tip[2], r = Math.max(0.012, Math.hypot(Y, Z)), W = Math.max(WIDE, Math.sqrt(r * r + (X / (turns * PI + 1.5)) ** 2) + 0.004), w = 2 * FAST / W, up = Y > 0; let lo = (turns + 0.5) * PI, hi = up ? (turns + 1) * PI - 1e-3 : turns * PI + 1e-3;
      for (let k = 0; k < 40; k++) { const s = (lo + hi) / 2; if ((X / s) ** 2 + (r / Math.sin(s)) ** 2 > W * W) hi = s; else lo = s; }
      const s = lo; t = 2 * s / w; e = { al: X / t, c: r / Math.sin(s), w, a: Math.atan2(Z, Y) - s, t: 0, T: t, b, hits: 0, own: true, fade: 1 };
    }
    b.aim = e; this.els.push(e); return e;
  }
  // Where an electron is, t seconds after it left (also for its trail).
  way(e, t, o = [0, 0, 0]) {
    if (e.free) { const k = 1 - Math.exp(-3 * t); o[0] = e.x + e.vx * k; o[1] = e.y + e.vy * k; o[2] = e.z + e.vz * k; return o; }
    const s = e.w * t / 2, d = e.c * Math.sin(s), f = e.a + s; let x = e.al * t; const lo = this.x0 + 0.05 - this.tip[0], hi = this.xa - 0.08 - this.tip[0];
    if (!e.own) { const L = hi - lo; let u = (x - lo) % (2 * L); if (u < 0) u += 2 * L; x = lo + (u > L ? 2 * L - u : u); }                      // both ends of the chamber turn it back
    o[0] = this.tip[0] + x; o[1] = this.tip[1] + d * Math.cos(f); o[2] = this.tip[2] + d * Math.sin(f); return o;
  }
  knock(b, e) {
    b.q = 1; b.aim = null; b.own = !!e.own; b.lit = 1; b.age = 0; b.h = null; const d = this.dir(0.55); this.els.push({ free: true, x: b.x, y: b.y, z: b.z, vx: d[0], vy: d[1], vz: -Math.abs(d[2]), t: 0, T: 0.5, fade: 1 }); this.on.hit?.(b, e);
  }

  step(dt) {
    if (dt <= 0) return; const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n; for (let i = 0; i < n; i++) this.tick(h);
    this.push += (this.sum / dt - this.push) * (1 - Math.exp(-dt / 0.25)); this.sum = 0;
  }
  tick(dt) {
    this.t += dt; const { bits, els, mist, rnd } = this;
    // The tap and the cathode.
    this.f = (this.f || 0) + (this.flow > 0 && this.inside < this.max ? this.flow * dt : 0); while (this.f >= 1) { this.f--; this.let(); }
    this.e = (this.e || 0) + this.heat * dt; while (this.e >= 1) { this.e--; const up = 0.55 + 0.45 * rnd(), w = 2 * FAST / WIDE; els.push({ al: FAST * Math.sqrt(1 - up * up) * (rnd() < 0.5 ? -1 : 1), c: WIDE * up, w, a: PI * (1 + 0.7 * (rnd() - 0.5)), t: 0, T: 0.9 + 0.7 * rnd(), hits: 0, fade: 1 }); }
    // Electrons. One of the crowd hits what it meets, an aimed one waits for its atom.
    const o = this.o || (this.o = [0, 0, 0]);
    for (let i = els.length - 1; i >= 0; i--) {
      const e = els[i]; e.t += dt; if (e.free) { if (e.t > e.T) drop(els, i); continue; }
      if (e.own && e.b) { if (e.t >= e.T) { const b = e.b; e.b = null; e.end = e.T + 0.25; this.way(e, e.T, o); b.x = o[0]; b.y = o[1]; b.z = Math.min(-RAD, o[2]); if (!b.q) this.knock(b, e); } continue; }
      if (e.t > (e.end ?? e.T) || e.hits > 3) { drop(els, i); continue; } if (e.own) continue;
      this.way(e, e.t, o); if (o[2] < 0.02) for (const b of bits) if (!b.q && !b.past && !b.aim && Math.abs(b.x - o[0]) < HIT && Math.abs(b.y - o[1]) < HIT && Math.abs(b.z - o[2]) < HIT) { e.hits++; this.knock(b, e); break; }
    }
    // Atoms and ions.
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.age += dt; if (b.lit > 0) b.lit = Math.max(0, b.lit - dt * 2.2); if (b.q && this.pull > 0 || b.past) this.fly(b, dt); else this.drift(b, dt); if (b.dead) drop(bits, i); }
    // The helper: an electron for every ion that has left.
    if (this.help) for (const b of bits) if (b.past && b.q && !b.mate && b.x > this.xb + 0.12) { b.mate = true; mist.push({ b, t: 0, T: 0.13 + 0.1 * rnd(), x: this.helper[0], y: this.helper[1], z: this.helper[2] }); }
    if (this.help && this.Q > 0) this.Q = Math.max(0, this.Q - 900 * dt);
    for (let i = mist.length - 1; i >= 0; i--) { const m = mist[i], b = m.b; m.t += dt; const k = Math.min(1, m.t / m.T), s = k * k; m.x = this.helper[0] + (b.x - this.helper[0]) * s; m.y = this.helper[1] + (b.y - this.helper[1]) * s; m.z = this.helper[2] + (b.z - this.helper[2]) * s; if (k >= 1 || b.dead) { if (!b.dead) b.q = 0; drop(mist, i); } }
  }
  // Lazy ones: straight on until a wall. One that comes to a hole of the grid slips out: it hardly pushes at all.
  drift(b, dt) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const R = this.R - RAD, r = Math.hypot(b.y, b.z);
    if (r > R) { const y = b.y / r, z = b.z / r, v = b.vy * y + b.vz * z; if (v > 0) { b.vy -= 2 * v * y; b.vz -= 2 * v * z; } b.y = y * R; b.z = z * R; }
    if (b.z > -RAD) { b.z = -RAD; b.vz = -Math.abs(b.vz); } if (b.x < this.x0 + RAD) { b.x = this.x0 + RAD; b.vx = Math.abs(b.vx); }
    const g = this.xa + this.skin(b.y, b.z) - RAD; if (b.x > g) { if (!b.q && this.nearest(b.y, b.z)[1] < this.hole - RAD * 0.7) { b.past = true; b.lazy = true; b.vy *= 0.4; b.vz *= 0.4; } else { b.x = g; b.vx = -Math.abs(b.vx); } }
  }
  // Pulled ones: a gentle slope inside the chamber, a funnel in front of every hole, the plunge between the grids, then straight on for ever.
  fly(b, dt) {
    const g = this.xa + this.skin(b.y, b.z), gap = this.xb - this.xa, V = TOP * Math.sqrt(this.pull / 4);
    if (b.lazy) { b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.x > g + 1.1 || b.age > 60) b.dead = true; return; }
    if (!b.past) {
      if (!b.h && b.x > g - 0.2) { const t = 0.12, [h] = this.nearest(b.y + b.vy * t, b.z + b.vz * t); b.h = this.rnd() < 0.06 ? [h[0] + 0.0375, h[1]] : h; b.miss = b.h !== h; }                  // a few run into the metal
      const near = clamp((b.x - g + 0.2) / 0.2, 0, 1); b.vx += (1.7 + 9 * near * near) * dt; if (b.vx < 0) b.vx += 2.5 * dt;
      if (b.h) { const w = 16 + 16 * near; b.vy += ((b.h[0] - b.y) * w * w - 2 * w * b.vy) * dt; b.vz += ((b.h[1] - b.z) * w * w - 2 * w * b.vz) * dt; } else { b.vy *= 1 - 0.8 * dt; b.vz *= 1 - 0.8 * dt; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z = Math.min(b.h ? 0.004 : -RAD, b.z + b.vz * dt); const r = Math.hypot(b.y, b.z), R = this.R - RAD; if (r > R) { b.y *= R / r; b.z *= R / r; } if (b.x < this.x0 + RAD) { b.x = this.x0 + RAD; b.vx = 0; }
      if (b.x > g) { if (b.miss) { b.q = 0; b.h = null; b.miss = false; b.x = g - RAD; const d = this.dir(LAZY); b.vx = -Math.abs(d[0]) - 0.05; b.vy = d[1]; b.vz = d[2]; this.on.metal?.(b); } else { b.past = true; b.v0 = b.vx; b.age = 0; } }
      return;
    }
    const s = (b.x - g) / gap;
    if (!b.free) {   // between the grids: the speed follows from how far it has fallen
      const k = clamp(s, 0.01, 1), v = Math.sqrt(b.v0 * b.v0 * (1 - k) + V * V * k); b.x += v * dt; b.vx = v; b.y += (b.h[0] - b.y) * Math.min(1, dt * 40); b.z += (b.h[1] - b.z) * Math.min(1, dt * 40);
      if (b.x > g + gap) { b.free = true; const t = (this.dish[0] - b.x) / V, w = this.spread; b.vx = V; b.vy = (b.y * w - b.y + (this.rnd() - 0.5) * 0.05) / t; b.vz = (b.z * w - b.z + (this.rnd() - 0.5) * 0.05) / t; this.out++; this.sum += V; this.Q++; this.on.out?.(b); }
      return;
    }
    if (b.q && !this.help && this.Q > 0) { const F = this.Q * 0.085; b.vx -= F * dt; b.vy += (b.y > 0 ? 1 : -1) * 0.35 * dt; if (b.vx < 0) { b.turned = true; b.vx = Math.max(b.vx, -3.2); } }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.turned && b.x < this.xb + this.skin(b.y, b.z) + 0.02) { b.dead = true; this.Q = Math.max(0, this.Q - 1); this.on.back?.(b); return; }
    const D = this.dish; if (D && b.x > D[0] - 0.02 && !b.bounced && !b.turned && Math.hypot(b.y - D[1], b.z) < D[2] + 0.02) { b.bounced = true; b.q = 0; const d = this.dir(0.9 + 0.8 * this.rnd()); b.vx = -Math.abs(d[0]) * 0.7; b.vy = d[1]; b.vz = d[2]; b.age = 0; b.life = 0.35 + 0.3 * this.rnd(); this.on.dish?.(b); }
    if (b.x > this.end || (b.life && b.age > b.life) || Math.hypot(b.y, b.z) > 0.95) b.dead = true;
  }
}
function drop(a, i) { const b = a.pop(); if (i < a.length) a[i] = b; }
// The hexagon of holes, for a run without the model.
export function rows(pitch = 0.075, r = 0.566, hole = 0.0275) { const H = []; for (let j = 0; j < 9; j++) for (let k = -8; k <= 8; k++) { const y = pitch * (k + 0.5 * (j % 2)), z = -0.065 * j; if (Math.hypot(y, z) + hole < r) H.push([y, z]); } return H; }

// ---------- The race ----------
// Two pucks on a row of rings, a good kilometre above the Earth, in time-lapse. The other one has a rocket: one bang, all its speed at once, then it coasts. Yours has
// this thruster: as much push as sunlight falls on its panel, for as long as the xenon lasts. A push now counts for the whole rest of the way.
// All angles in the plane of the flight, in degrees: 0 forward, 90 away from the Earth, 180 back. Flying on, the sun sinks behind you, the Earth hides it, and it
// comes up in front (that is what every satellite sees). sun: where it is, never jumping back (360 more means the same place again).
export const LANE = { high: 1100, push: 0.8, bang: 1.4, rival: 13.4, time: 54, xenon: 33, from: 132, pace: [4.0, 11.4, 4.6], turn: 200, loose: 40, grace: 1.1 };
const RADE = R, near = d => d - Math.round(d / 360) * 360;
export class RaceSim {
  constructor(o = {}) { this.k = { ...LANE, ...o }; this.dip = Math.acos(RADE / (RADE + this.k.high)) * 180 / PI; this.dusk = 180 + this.dip; this.dawn = 360 - this.dip; this.reset(); }
  // ease: how much slower the other one is (after a lost race it takes it easy)
  reset(ease = 0) { const k = this.k; Object.assign(this, { t: 0, sun: k.from, panel: 90, want: 90, on: false, xe: 1, v: 0, x: 0, xr: 0, vr: 0, light: 1, power: 0, off: 0, miss: 0, clean: true, passed: 0, over: null, even: false, wasted: 0, top: k.rival * (1 - ease), phase: 0 }); this.len = this.top * (k.time - k.bang / 2); this.last = 0; return this; }
  get gap() { return this.xr - this.x; }                                                          // metres the other one is ahead
  get full() { return this.k.push * this.power; }
  step(dt) {
    if (this.over || dt <= 0) return; const k = this.k; this.t += dt; const { dusk, dawn } = this; this.phase = this.sun < dusk ? 0 : this.sun < dawn ? 1 : 2;
    this.sun += k.pace[this.phase] * dt; this.light = clamp((dusk - this.sun) / 2.5 + 0.5, 0, 1) + clamp((this.sun - dawn) / 2.5 + 0.5, 0, 1);   // the Earth's edge is a little soft
    const d = near(this.want - this.panel), m = k.turn * dt; this.panel += clamp(d, -m, m); this.off = Math.abs(near(this.panel - this.sun)); this.power = this.light * Math.max(0, Math.cos(this.off * PI / 180));
    // Clean: whenever the sun shines, the panel looks at it.
    if (this.light > 0.9 && this.off > k.loose && this.t > 1.5) { this.miss += dt; if (this.miss > k.grace) this.clean = false; } else this.miss = Math.max(0, this.miss - dt * 2);
    const run = this.on && this.xe > 0; this.a = run ? k.push * this.power : 0; if (run) { this.xe = Math.max(0, this.xe - dt / k.xenon); this.wasted += dt * (1 - this.power); }
    this.x += this.v * dt + 0.5 * this.a * dt * dt; this.v += this.a * dt; const b = Math.min(this.t, k.bang); this.vr = this.top * b / k.bang; this.xr = this.t < k.bang ? 0.5 * this.top / k.bang * this.t ** 2 : this.top * (this.t - k.bang / 2);
    if (!this.even && this.v > this.vr) this.even = true; if (!this.passed && this.x > this.xr && this.t > 3) this.passed = this.t; if (this.x < this.xr) this.passed = 0;
    if (this.x >= this.len) this.over = 'won'; else if (this.xr >= this.len) this.over = 'lost';
  }
}
