// "Coffee from Kilimanjaro": Tromsø → the Alps → the Sahara → a strip of earth at the foot of Kilimanjaro. Two things to play with:
//   the tank is only part full, and the green line ends in the desert. With the throttle back it grows, but the plane sinks: columns of hot air lift it up again, as they lift the storks.
//   on the strip he loads as many sacks as he dares. The line on the ground shows where she will lift off (RUN, measured with the flight model: node tools/trip.mjs kilirun), then it is flown.
// Who says what: story/trips/kili.js; what it looks like: view/trips/kili.js.
import { KILI, LANDING, START, TROMSO, STAND, Trip, ahead, clamp, dot, geoOfDir, heightDir, kmh, list, metres, minutes, onStrip, smooth, steerTo, toward, unit, cross, glideIn, roll, TANK } from './trip.js';
import { R, dirOfGeo } from '../../sim/planet.js';
import { tr } from '../../story/lang.js';
import { ASK } from '../guide.js';

const ALPS = dirOfGeo(46.4, 9.4), SAHARA = dirOfGeo(33.5, 13), SOUTH = dirOfGeo(2, 28.5), INTO = toward(SAHARA, SOUTH), WIDE = cross(INTO, SAHARA);
export const FUEL = 0.63, SACK = 120, HOT = 0.86, MOST = 9;   // how full the tank is at the start; one sack (kg); how thin the hot air at the strip is; sacks that fit in
// ---------- Columns of hot air ----------
// [metres from the Sahara's edge, to the side, how high the warm air rises]: high over the hot sand, and less and less towards Kilimanjaro, so that he comes in at the right height.
export const COLUMNS = [[200, 0, 1000], [1120, 80, 1000], [2040, -60, 1000], [2960, 70, 970], [3880, -70, 920], [4800, 60, 850], [5720, 0, 780]].map(([d, w, top], i) => ({ i, at: unit(ahead(ahead(SAHARA, INTO, d), WIDE, w)), r: 200, top, up: 26 }));
const LAST = COLUMNS.length - 1;
export const lift = (C, d, alt) => C.up * (1 - smooth(C.r * 0.35, C.r, d)) * (1 - smooth(C.top - 70, C.top + 40, alt)) * smooth(0, 60, alt);

// ---------- The run ----------
// Metres from standing still to lift-off, by flaps (up, half, full) and sacks, flown by the test pilot in the hot air of the strip.
export const RUN = [[263, 291, 319, 349, 382, 418, 453, 491, 532, 573], [221, 244, 269, 294, 322, 350, 381, 415, 449, 483], [192, 212, 234, 257, 281, 306, 334, 362, 393, 426]];
export const runOf = (n, flaps) => RUN[Math.round(flaps * 2)][n] || 999, ROOM = KILI.s1 - KILI.s0 - STAND;

const gliding = m => m.leg >= 2 && m.leg < 2 + COLUMNS.length;
const BEATS = [
  ...START('kifuel'),
  { id: 'sun', gap: 3, tell: 'kisun', when: (m, P) => m.phase === 'air' && !m.loaded && P.alt > 300 },
  { id: 'alps', gap: 1, tell: 'kialps', when: m => m.leg === 0 && m.to < 900 && !m.loaded },
  { id: 'line', gap: 1, tell: 'kiline', when: m => m.leg === 1 && m.to < 1500 },
  { id: 'glide', gap: 0.5, tell: 'kiglide', when: (m, P) => gliding(m) && P.throttle < 0.2 },
  { id: 'storks', gap: 0.6, tell: 'kistorks', when: m => m.leg >= 2 && gliding(m) && m.said.has('glide') },
  { id: 'lift', gap: 0.2, tell: 'kilift', when: m => m.lifts > 0 },
  ...LANDING('kiland'),
];

const GLIDE = { glide: true, cruise: 262 }, HEAVY = { cruise: 330 }, LOW = { es: 'Un poco de motor', en: 'A little throttle' }, MIDDLE = { es: 'Al medio de la columna', en: 'Into the middle of the column' };

export class ToKili extends Trip {
  constructor() {
    super({ title: { es: 'Café del Kilimanjaro', en: 'Coffee from Kilimanjaro' }, startHour: 3.6, from: TROMSO, goal: KILI, way: [[ALPS, null, 420], [SAHARA, null, 420], ...COLUMNS.map(c => [c.at, 0, 170])], beats: BEATS, tune: { ...TANK, sip: 0.02 }, cruise: 1060, sink: 12000, glide: 0.085, final: { s: -10, deg: 4.5, join: 1200, in: 40 },
      fails: { GLIDER: { why: { es: 'Se acabó la nafta. Sin motor casi no gastás: planeá de columna en columna.', en: 'The tank ran dry. With the engine back you use hardly any: glide from column to column.' } } } });
    this.things = 'Lifts'; this.line = true; const x = d => d / this.length, D = i => metres(TROMSO.at, ALPS) + (i > 0 ? metres(ALPS, SAHARA) : 0); this.route = [{ name: 'Tromsø', kind: 'home', x: 0 }, ...COLUMNS.map((c, i) => ({ name: 'Hot air', kind: 'hot', x: x(D(1) + metres(SAHARA, c.at)), ring: i })), { name: 'Kilimanjaro', kind: 'coffee', x: 1, state: m => m.loaded ? 'hit' : 'open' }]; this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null; super.reset(keep); this.rings = cp?.rings?.slice() || COLUMNS.map(() => 'open'); this.lifts = this.rings.filter(r => r === 'hit').length; this.loaded = !!cp?.loaded; this.sacks = cp?.sacks || 0; this.flap = cp?.flap || 0; this.tries = cp?.tries || 0;
    this.col = null; this.gain = 0; this.range = null; this.to = 9e9; this.off = null; this.picking = false; if (this.loaded) this.tries++;
  }
  mark(P, more = {}) { this.save(P, { rings: this.rings.slice(), loaded: this.loaded, sacks: this.sacks, flap: this.flap, tries: this.tries, ...more }, more.on ? 0 : 330); }
  start(P) { super.start(P); if (!this.checkpoint) P.fuel = FUEL; P.wind = (p, out) => this.rising(p, out); if (this.loaded) { this.phase = 'ground'; this.flown = false; this.load(P); this.again2(P); } }
  load(P) { P.thin = HOT; P.cargo = this.sacks * SACK; P._massSet = false; P.setMass(); P.flapCmd = this.flap; }

  rising(p, out) {
    out.x = out.y = out.z = 0; const l = Math.hypot(p.x, p.y, p.z), u = [p.x / l, p.y / l, p.z / l], C = COLUMNS[clamp(this.leg - 2, 0, LAST)], B = COLUMNS[clamp(this.leg - 3, 0, LAST)]; if (this.loaded || this.leg < 1) return out;
    for (const c of C === B ? [C] : [C, B]) { const w = lift(c, metres(u, c.at), l - R); out.x += u[0] * w; out.y += u[1] * w; out.z += u[2] * w; } return out;
  }
  watch(P) {
    if (this.loaded) { P.ride = 0; const [lat, lon] = geoOfDir(...list(P.up)); this.timeAt(lat, lon); this.togo = 0; this.homing = false; return; }
    super.watch(P); const u = list(P.up); P.ride = this.phase === 'air' ? COLUMNS.reduce((a, c) => a + (Math.abs(c.i + 2 - this.leg) <= 1 ? lift(c, metres(u, c.at), P.alt) : 0), 0) : 0; this.to = this.leg < this.way.length ? metres(u, this.way[this.leg][0]) : 9e9;
    if (this.phase !== 'air') return; const r = this.reach(P); this.range = this.range == null ? r : this.range + (r - this.range) * 0.07;
    let c = null; for (const k of COLUMNS) if (Math.abs(k.i + 2 - this.leg) <= 1 && metres(u, k.at) < k.r) c = k;
    this.col = c; if (c && this.rings[c.i] === 'open' && P.throttle < 0.3 && metres(u, c.at) < c.r * 0.6) { this.rings[c.i] = 'hit'; this.lifts++; this.emit('lift', c); }
  }
  passed(W, i, P) { if (i === 1) this.mark(P); const k = i - 2; if (k >= 0 && this.rings[k] === 'open' && !this.col) this.rings[k] = 'miss'; }
  // From the Sahara on she flies without the engine, from one column of hot air to the next: the arrows lead through their middles, as high as she just is.
  goalNow(P) { if (this.phase !== 'air' || this.loaded) return null; const g = super.goalNow(P); if (gliding(this) && g?.c) { g.alt = Math.max(P.alt - 10, 100); g.r = 60; } return g; }
  get helps() { return this.loaded ? { ...HEAVY, lift: this.vr(this.P) } : gliding(this) || this.homing && this.left > 1900 ? GLIDE : null; }
  asksDown(P, easy) { if (!this.loaded) return undefined; const x = onStrip(P, KILI).x - KILI.s0 - STAND; return x > runOf(this.sacks, this.flap) - 45 ? { act: 'up', text: ASK.now, now: true } : { act: 'go', text: easy ? ASK.go : ASK.full, now: true }; }
  asks(P, W, easy) {
    if (this.loaded) return null; if (!gliding(this)) return undefined; if (!easy && P.throttle > 0.2 && P.alt > 150) return { act: 'slow', text: ASK.shut }; if (!easy && P.alt < 130 && P.throttle < 0.3) return { act: 'go', text: LOW, now: true };
    return !this.col && this.leg >= 4 && !this.lifts ? { act: 'path', text: MIDDLE } : undefined;
  }
  kid(P, now) { if (this.loaded || gliding(this)) now.y = 0; }
  // While he glides the marker shows the way to the next column, and never asks for more height than he has.
  target(P = this.P) { if (this.loaded || this.phase !== 'air' || !P) return null; const W = this.way[this.leg]; return gliding(this) ? this.leadTo(P, W[0], Math.max(P.alt - 14, 90), { reach: 700, clear: 60 }) : super.target(P); }
  best(P) { return this.homing && this.left < 2300 && this.left > 1500; }

  // ---------- With Juma ----------
  landed() {}
  arrive(P) {
    this.tank = P.fuel; const load = [{ hold: go => this.choose(P, go) }];
    this.visit(this.again ? [{ jump: () => this.stand(P, KILI, P.fuel) }, ...load] : [{ wait: 0.4 }, { jump: () => this.stand(P, KILI, P.fuel) }, { tell: 'kihello' }, { papers: 'kili', tell: 'kistamp' }, ...load], () => this.ready2(P));
  }
  again2(P) { this.visit([{ hold: go => this.choose(P, go) }], () => this.ready2(P)); }
  // How many sacks, and how the flaps stand: a card in the view (view/trips/kili.js), or the test pilot's answer.
  choose(P, go) { this.stand(P, KILI, 0.6); this.picking = true; this.tell('kiload'); const done = () => { if (!this.picking) return; this.picking = false; go(); }, set = (n, flap) => { this.sacks = clamp(n, 0, MOST); this.flap = flap; this.load(P); }; set(this.sacks || (this.view ? 2 : this.how.sacks ?? 6), this.view ? this.flap : this.how.flap ?? 0.5); if (this.view) this.emit('load', { set, done }); else done(); }
  ready2(P) { this.loaded = true; this.load(P); this.flown = false; this.phase = 'ground'; this.saidAt = -99; this.said.delete('full'); this.said.delete('nose'); this.joined = false; this.stopped = false; this.mark(P, { on: 'kili' }); this.x0 = null; this.tell('kigo'); }
  onGround(h, P) {
    if (!this.loaded) return super.onGround(h, P); this.flap = P.flapCmd; this.x0 ??= onStrip(P, KILI).x; const x = onStrip(P, KILI).x;
    if (P.airTime > 0.4 && P.over > 1.2) { this.off = x - this.x0; this.phase = 'air'; this.emit('takeoff'); return; }
    if (P.contact.wheel && P.speed > 3 && x > KILI.s1 + 2) { { const n = this.sacks, run = Math.round(runOf(n, this.flap)), all = run > 900; this.fails.MOWED = { stamp: { es: 'MUY PESADO', en: 'TOO HEAVY' }, why: { es: `${n} bolsas necesitan ${all ? 'más que toda la pista' : `${run} m`}. Bajá una, o probá los flaps a la mitad.`, en: `${n} sacks need ${all ? 'more than the whole strip' : `${run} m`}. Take one off, or try the flaps halfway.` } }; } return this.failWith('MOWED', P); }
  }
  fly(h, P) { if (this.loaded && P.over > 45 && !this.stay) this.done2(P); }
  land(P) { if (this.loaded) { this.phase = 'ground'; return; } super.land(P); }
  done2(P) { this.phase = 'done'; this.finish(P); }
  finish(P) {
    const time = this.t - this.rested, clean = this.rings.filter(r => r === 'hit').length >= 3; this.result = { done: true, clean, ace: this.sacks >= 6, lifts: this.lifts, sacks: this.sacks, run: this.off, fuel: this.tank, descent: this.touch?.descent || 0, time, best: { sacks: this.sacks, time: Math.round(time) }, rule: { sacks: 'max', time: 'min' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const n = d.sacks, l = d.lifts, m = Math.round(d.run), t = minutes(d.time); return tr({ es: `${n} bolsa${n === 1 ? '' : 's'} de café, en el aire a los ${m} m · ${l} columna${l === 1 ? '' : 's'} de aire caliente · ${t}`, en: `${n} sack${n === 1 ? '' : 's'} of coffee, off the ground after ${m} m · ${l} column${l === 1 ? '' : 's'} of hot air · ${t}` }); }

  how = {};
  autopilot(P, m) {
    if (this.loaded && this.phase === 'ground' && !this.busy) { const a = roll(P, m); return { ...a, throttle: 1, pitch: kmh(P) > 0.98 * this.vr(P) ? clamp((12 - P.pitchDeg) * 0.12, -1, 1) : 0 }; }
    if (this.loaded && this.phase === 'air') return { throttle: 1, pitch: clamp((8 - P.pitchDeg) * 0.08, -0.6, 0.6), roll: clamp(P.bank * 0.05, -1, 1) };
    if (gliding(this) && !this.how.fast) { const T = this.target(P), a = steerTo(P, T, { bank: 40 }), v = kmh(P); return { throttle: P.alt < 120 ? 0.7 : 0, pitch: v > 285 ? 0 : clamp((v - 262) * 0.012 - (P.vRad - P.ride) * 0.004, -0.5, 0.5), roll: a.roll }; }
    const a = super.autopilot(P, m); if (this.homing && !this.joined && this.left > 900 && !this.how.fast) a.throttle = kmh(P) < 205 ? 0.7 : 0; return a;
  }
  vr(P) { return 3.6 * Math.sqrt(2 * P.mass * 9.8 / (P.rho * P.wingArea * (0.95 + 0.42 * this.flap))); }   // when she will fly
}
export const mission = () => new ToKili();
export { KILI, STAND };
