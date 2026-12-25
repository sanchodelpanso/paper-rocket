// What the jet flights of the journey share: from one strip to the next along the shortest way round the Earth, high up where the air is thin, then down in good time and onto the line of the strip.
// Each flight (sf.js, usa.js, atl.js, …) adds its own game on the way. Rules only, no drawing: `node tools/trip.mjs sf -v` flies them.
import { R, WATER, clamp, smooth, geoOfDir, heightDir } from '../../sim/planet.js';
import { AIR } from '../../sim/size.js';
import { WHO } from '../../story/lines.js';
import { Flight, HOME, ahead, at, dot, glideIn, laneOf, list, metres, minutes, onStrip, placeOn, roll, steerTo, topOf, toward, unit } from '../planeFlight.js';
export * from '../planeFlight.js';
export * from './places.js';

const D2R = Math.PI / 180;
export const kmh = P => P.speed * 3.6;
// The tank of the journey. The planet is small, so the tank is, too: low down it takes the jet 16 km, high up 27 km (sim/reach.js).
export const TANK = { burn: 0.0105 };
export const LANE = { low: 430 * AIR, high: 620 * AIR, aim: 560 * AIR };   // the thin blue lane, far above the clouds: little drag, and still air enough for the fire (it goes out at 650 m × AIR)
export const DROP = 0.17;   // how steeply the test pilot comes down from there (metres a metre). In easy flying: `sinks` in easy.js and `dive` in way.js, or a flight's own `dive`

// The first words of every flight, on the runway, and the last ones, when it is time to come down: lines of the story. What to do with throttle, flaps and stick is asked for by Flight.asking (guide.js has the words).
export const START = up => up ? [{ id: 'up', gap: 0, tell: up, when: m => m.phase === 'ground' && !m.flown }] : [];
export const LANDING = down => down ? [{ id: 'down', gap: 1, tell: down, when: m => m.homing && m.left < m.sink + 500 }] : [];

export class Trip extends Flight {
  // to: where it goes (goal) · from: where it stands at the start · way: places it flies by before the goal, [unit vector, height] or [unit vector] · cruise: how high the marker leads
  constructor(o) {
    super({ who: WHO[o.beats?.find(b => b.id === 'up')?.tell] || 'beto', vehicle: 'jet', spawn: -45, soft: 3.6, tune: TANK, final: { s: -10, deg: 4.5, join: 1350, in: 40 }, cruise: LANE.aim, way: [], ...o, strips: [...new Set([HOME, o.from || HOME, o.goal || HOME, ...o.strips || []])] }); this.sink ??= 1900 + (this.cruise - 110) / DROP;
    this.length = this.lengthOf(); const f = this.autopilot; this.autopilot = P => f.call(this, P, this);   // main.js and the tools call it bare
  }
  lengthOf() { const L = [this.from === HOME ? [0, 1, 0] : this.from.at, ...this.way.map(w => w[0]), this.goal === HOME ? [0, 1, 0] : this.goal.at]; let s = 0; for (let i = 1; i < L.length; i++) s += metres(L[i - 1], L[i]); return s; }
  reset(keep = false) { const cp = keep ? this.checkpoint : null; super.reset(keep); this.leg = cp ? cp.leg || 0 : 0; this.left = cp ? cp.left ?? 9999 : 9999; this.homing = this.leg >= this.way.length; this.sun = 20; }
  save(P, more = {}, alt = 0) { super.save(P, { leg: this.leg, left: this.left, ...more }, alt); }
  get along() { return this.phase === 'ground' && !this.flown ? 0 : this.over && this.result ? 1 : clamp(1 - this.togo / this.length, 0, 1); }

  // How far it still is, by all the places on the way.
  watch(P) {
    const u = list(P.up), end = this.goal === HOME ? [0, 1, 0] : this.goal.at; let W = this.way[this.leg];
    if (W && this.phase === 'air' && !this.own) { const to = metres(u, W[0]); if (to < (W[2] || 420) || (to < 1500 && dot(list(P.v), toward(u, W[0])) < 0)) { this.leg++; this.aimAlt = null; this.passed?.(W, this.leg - 1, P); W = this.way[this.leg]; } }
    let s = 0, a = u; for (const w of this.way.slice(this.leg)) { s += metres(a, w[0]); a = w[0]; } this.togo = s + metres(a, end); this.homing = this.leg >= this.way.length && this.flown; this.left = metres(u, end);
    const [lat, lon] = geoOfDir(...u); this.timeAt(lat, lon);
  }
  ready() { return true; }

  // ---------- The way in the sky ----------
  // From place to place, then onto the runway (way.js). A flight with a game of its own on the way leads through that instead.
  goalNow() { return this.phase !== 'air' ? null : this.way[this.leg] && !this.homing ? this.gateOf(this.leg) : this.runway; }
  goalAfter() { return this.phase !== 'air' || !this.way[this.leg] ? null : this.way[this.leg + 1] ? this.gateOf(this.leg + 1) : this.runway; }
  get runway() { const L = laneOf(this.goal, { jet: true }); L.cruise = this.cruise; L.dive = this.dive; return L; }
  // A place on the way as a gate. Always the same object: the arrows know it by that. W: [place, height, how near one has to come]
  gateOf(i) {
    const W = this.way[i], all = this.gates ||= new Map(); let g = all.get(W); if (g) return g; const c = W[0], end = s => s === HOME ? [0, 1, 0] : s.at, a = toward(c, this.way[i + 1]?.[0] || end(this.goal)), b = toward(c, i ? this.way[i - 1][0] : end(this.from));
    all.set(W, g = { c, n: unit(a.map((x, k) => x - b[k])), alt: W[1] || this.cruise, r: 34, line: 0.35, easier: 1, bare: !this.hoops }); return g;
  }

  // ---------- Fuel ----------
  // How far the tank would take it from here, at this height and with this much throttle, in metres. What the ribbon shows as a green line, and what the notes speak about.
  reach(P = this.P) {
    if (!P) return 0; const C = P.cfg, use = C.burn * ((C.sip ?? 0.1) + 0.9 * Math.max(P.push || 0, 0.05)); return P.fuel / use * Math.max(P.speed, 60);
  }

  // ---------- Where the marker points ----------
  // High on the way; `sink` metres before the strip it starts to lead down, and slower and slower (`want`), onto the line of the strip.
  target(P = this.P) {
    if (this.phase !== 'air' || !P) return null; const W = this.way[this.leg];
    if (W && !this.homing) return this.leadTo(P, W[0], W[1] ?? this.climb(P), { reach: 900 });
    if (this.left > this.sink) return this.leadTo(P, this.goal === HOME ? [0, 1, 0] : this.goal.at, this.climb(P), { reach: 900 });
    return this.toStrip(P, this.goal);
  }
  climb(P) { return Math.min(this.cruise, P.alt + 220); }   // up in good time, but never steeper than the marker can be followed
  // The strip may lie across the way: then the marker leads round in a wide curve, so that nobody has to turn hard.
  toStrip(P, st) {
    if (this.joined) return this.approach(P, st);
    const f = this.final, slope = Math.tan(f.deg * D2R), top = st === HOME ? heightDir(0, 1, 0) : topOf(st), { x, w } = onStrip(P, st), s0 = st === HOME ? f.s : st.s0 + f.in, J = s0 - f.join, along = st === HOME ? [1, 0, 0] : st.along, near = dot(list(P.up), st === HOME ? [0, 1, 0] : st.at) > 0.5, head = dot(list(P.fwd), along);
    if (near && x < s0 - 260 && x > J - 700 && Math.abs(w) < 45 + (s0 - x) * 0.1 && head > 0.94) { this.joined = true; return this.approach(P, st); }
    const J3 = this.place(st, J, 0), round = Math.acos(clamp(dot(toward(list(P.up), J3), along), -1, 1)) * 420;   // the way that is left, with the curve onto the line
    const high = top + Math.max(f.join * slope, this.glide ? Math.min(this.cruise, (metres(list(P.up), J3) + round + f.join) * this.glide) : Math.min(this.cruise, (this.left - 1500) * DROP + 110));   // glide: how steeply it may come down without the engine
    if (near && x > J - 500 && x < s0 - 420 && Math.abs(w) < 800 && head > 0.1) return this.leadTo(P, this.place(st, Math.min(x + 480, s0), 0), top + Math.max(60, (s0 - x - 400) * slope), { reach: 1000 });   // beside the line: turn in
    const past = near && x > J - 100 && x < 2600 && Math.abs(w) < 1500;   // too near already: out again on the side it is on, and round
    return this.leadTo(P, past ? this.place(st, J - 500, (w < 0 ? -1 : 1) * 620) : this.place(st, J, near ? clamp(w, -430, 430) * smooth(0, 700, Math.abs(x - J) + Math.abs(w)) : 0), high, { reach: 1000 });
  }
  place(st, x, w) { if (st !== HOME) return placeOn(st, x, w); const p = ahead([0, 1, 0], [1, 0, 0], x); return w ? unit(ahead(p, [0, 0, 1], w)) : p; }
  lean = 45;   // how far the test pilot leans into a turn
  get speedWanted() { return !this.homing || this.left > Math.max(this.sink, 6600) ? 520 : this.left > 5200 ? 470 : this.left > 3600 ? 360 : this.left > 2700 ? 300 : 225; }

  // The test pilot flies as the marker says.
  autopilot(P, m) {
    if (m.phase === 'ground' || m.phase === 'rollout') return roll(P, m);
    if (!P.lit) { P.askRelight(); return { throttle: 0.6, pitch: -0.1, roll: 0 }; }
    const T = m.target(P); if (!T) return { throttle: 0.7, pitch: 0, roll: clamp(P.bank * 0.05, -1, 1) };
    if (m.homing && m.joined) { P.flapCmd = 1; return glideIn(P, T, 168, m.goal); }
    const a = steerTo(P, T, { bank: this.lean, up: clamp((P.speed - 60) * 0.8, 2, 36), down: this.homing ? 32 : 16 }), v = m.speedWanted;
    return { ...a, throttle: v > 500 ? m.power?.(P) ?? 1 : clamp((v - kmh(P)) * 0.02 + 0.3, 0, 1) };
  }
  stats(d) { return `${(this.length / 1000).toFixed(1)} km in ${minutes(d.time)} · ${Math.round(d.fuel * 100)}% fuel left · touchdown ${d.descent.toFixed(1)} m/s down`; }
}
export const highest = (a, b) => { const w = toward(a, b), D = metres(a, b); let h = WATER; for (let d = 0; d < D; d += 60) h = Math.max(h, heightDir(...ahead(a, w, d))); return h; };
export { R, WATER, clamp, smooth, geoOfDir, heightDir };
