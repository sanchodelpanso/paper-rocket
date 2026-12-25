// "The Long Way Home": Sydney → New Zealand → out over the Pacific, where the marker goes out → Easter Island → over the Andes at sunrise → home. Once round the Earth.
// The game in the middle: finding a tiny island as the people of the Pacific did. Birds fly home in the evening, and a cloud stands still over land. The way he comes leads past it, so he has to read them.
// False islands are the shadows of clouds. Nobody can get lost for good: wherever he is, the birds know the way (view/trips/home.js draws them from `to`, the way home).
import { DROP, EASTER, LANDING, START, SYDNEY, Trip, HOME, ahead, clamp, cross, dot, geoOfDir, list, metres, minutes, steerTo, toward, unit, kmh } from './trip.js';
import { dirOfGeo } from '../../sim/planet.js';
import { tr } from '../../story/lang.js';

const A = SYDNEY.at, B = EASTER.at, OUT = toward(A, B), SEA = metres(A, B), ANDES = dirOfGeo(-33.6, -71.5);
const on = (d, w) => { const u = ahead(A, OUT, d), t = toward(u, B); return unit(ahead(u, cross(t, u), w)); };   // d metres from Sydney on the straight way, w to the right of it
// High up to New Zealand, then down to where one can see birds and the shadows on the sea, and in the morning high up again, until the Andes come.
const HIGH = 1100, LOW = 600, SUMMITS = 620;
export const LOST = on(6400, 860), STRAIT = dirOfGeo(-40.2, 174.2);
// Clouds with nothing but a shadow under them: where one gets to by flying straight on, and beside the right way.
export const FALSE = [[8400, 1920], [8650, 40], [9450, 480], [10000, -380], [10500, 1240], [11200, -900]].map(([d, w], i) => ({ i, at: on(d, w), r: 150 + 14 * (i % 3) }));
export const SEEN = 7000, FOOLED = 210;   // from how far the island shows; how near one has to come to be fooled

const BIRDS = { es: 'Seguí a los pájaros', en: 'Follow the birds' }, seek = m => m.searching, BEATS = [
  ...START(),
  { id: 'nz', gap: 1, tell: 'honz', when: m => m.part === 1 && m.leg === 0 && m.togo < SEA - 1500 },
  { id: 'date', gap: 1, tell: 'hodate', when: m => m.part === 1 && m.leg === 1 && m.lon < -178 && m.lon > -190 },
  { id: 'lost', gap: 0.5, tell: 'holost', when: seek },
  { id: 'birds', gap: 1.2, tell: 'hobirds', when: seek },
  { id: 'false', gap: 1, tell: 'hofalse', when: m => m.searching && m.shade < 900 && m.said.has('birds') },
  { id: 'fooled', gap: 0, tell: 'hofooled', when: m => m.fooled > 0 },
  { id: 'found', gap: 0, tell: 'hofound', when: m => m.found },
  { id: 'andes', gap: 1, tell: 'hoandes', when: m => m.part === 2 && m.phase === 'air' && m.lon > -82 && m.lon < -60 },
  ...LANDING(),
];

const B_ = EASTER, WAY1 = [[STRAIT, null, 420], [LOST, LOW, 380]], WAY2 = [[ANDES, SUMMITS, 700]];

export class Homeward extends Trip {
  constructor() {
    super({ title: { es: 'El largo camino a casa', en: 'The Long Way Home' }, startHour: 18.8, from: SYDNEY, goal: EASTER, way: WAY1, cruise: HIGH, strips: [SYDNEY, EASTER], beats: BEATS, tune: { burn: 0.0092, sip: 0.02 }, glide: 0.085,
      fails: { GLIDER: { why: { es: 'Se acabó la nafta sobre el mar más grande. Seguí a los pájaros, y volá alto.', en: 'The tank ran dry over the biggest sea. Follow the birds, and stay up high.' } } } });
    const x = d => d / this.whole; this.whole = SEA + metres(B, [0, 1, 0]); this.route = [{ name: 'Sydney', kind: 'home', x: 0 }, { name: 'New Zealand', kind: 'home', x: x(metres(A, STRAIT)) }, { name: 'Rapa Nui', kind: 'home', x: x(SEA), state: m => m.part === 2 ? 'hit' : 'open' }, { name: 'Home', kind: 'home', x: 1 }]; this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null; this.part = cp?.part || 1; this.place2(); super.reset(keep); this.startHour = cp?.hour0 ?? 18.8; this.found = !!cp?.found; this.fooled = cp?.fooled || 0; this.seenFalse = new Set(cp?.seenFalse || []); this.tank = cp?.tank ?? 1; this.helped = !!cp?.helped;
    this.lon = 152; this.shade = 9e9; this.off = 0; this.offT = 0; this.sinceTurn = 0; this.rings = [];
  }
  place2() { this.level(0); this.goal = this.part === 1 ? B_ : HOME; this.way = this.part === 1 ? WAY1 : WAY2; }
  // How high it goes now, and from where on down: out on the empty sea low, everywhere else up where the tank lasts.
  level(leg) { this.cruise = this.part === 1 && leg >= 2 ? LOW : HIGH; this.sink = 1900 + (this.cruise - 110) / DROP; }
  mark(P, more = {}) { const least = this.part === 2 ? 0.5 : this.found ? 0.3 : this.leg >= 2 ? 0.55 : 0; this.save(P, { fuel: Math.max(P.fuel, least), helped: this.helped || P.fuel < least, part: this.part, found: this.found, fooled: this.fooled, seenFalse: [...this.seenFalse], tank: this.tank, hour0: this.startHour, ...more }, more.on ? 0 : 420); }
  pace() { return 1; }   // the sky follows this flight's own clock (a night passes on the island)

  get searching() { return this.part === 1 && this.leg >= 2 && !this.found && this.phase === 'air'; }
  get along() { const done = this.part === 1 ? SEA - Math.min(SEA, this.togo) : SEA + Math.max(0, this.whole - SEA - this.togo); return this.over && this.result ? 1 : this.phase === 'ground' && !this.flown ? (this.part === 1 ? 0 : SEA / this.whole) : clamp(done / this.whole, 0, 1); }
  watch(P) {
    super.watch(P); this.level(this.leg); const u = list(P.up); this.lon = geoOfDir(...u)[1]; if (!this.searching) { if (this.part === 1 && this.leg >= 2) this.to = toward(u, B); return; }
    this.homing = false; this.to = toward(u, B); const f = list(P.fwd), flat = unit(f.map((x, i) => x - u[i] * dot(f, u))), a = Math.acos(clamp(dot(flat, this.to), -1, 1)); this.offT = a > 0.5 ? this.offT + 0.1 : 0; this.off = this.offT > 6 ? a : 0;
    let near = 9e9; for (const c of FALSE) { const d = metres(u, c.at); near = Math.min(near, d); if (d < FOOLED && !this.seenFalse.has(c.i)) { this.seenFalse.add(c.i); this.fooled++; this.said.delete('fooled'); this.emit('fooled', c); } } this.shade = near;
    if (this.left < SEEN) { this.found = true; this.homing = true; this.emit('found'); this.mark(P); }
  }
  passed(W, i, P) { if (this.part === 1) this.mark(P); }
  // Out on the Pacific there is no way in the sky: that is the game. Who has flown the wrong way for a while is told to look at the birds.
  goalNow(P) { return this.searching ? null : super.goalNow(P); }
  goalAfter() { return this.searching || this.part === 1 && this.leg >= 1 && !this.found ? null : super.goalAfter(); }
  asks(P) { if (this.searching) return this.off > 0.55 && this.said.has('birds') ? { act: dot(cross(list(P.fwd), this.to), list(P.up)) > 0 ? 'left' : 'right', text: BIRDS } : null; }
  kid(P, now, C) {   // a child that has seen the birds, after a while
    if (!this.searching) return; this.kidT ??= this.t; if (this.t - this.kidT < 6 + C.late * 6) return; const u = list(P.up), f = list(P.v), a = Math.atan2(dot(cross(f, this.to), u), dot(f, this.to)) * 57.3; now.x = Math.abs(a) > 9 ? -Math.sign(a) : 0;
  }
  target(P = this.P) { return this.searching ? null : super.target(P); }
  best(P) { return this.part === 1 && this.found && this.left < 1100 && this.left > 700; }

  // ---------- The island, the night, the morning ----------
  arrive(P) {
    if (this.part === 2) return this.visit([{ wait: 0.5 }, ...this.again ? [] : [{ tell: 'hohome' }, { tell: 'houp' }]], () => this.finish(P));
    this.tank = P.fuel; const night = { jump: () => { this.setHour(1.4); this.stand(P, EASTER, 1); } }, morning = { jump: () => { this.setHour(4.25); this.stand(P, EASTER, 1); } };
    this.visit(this.again ? [morning] : [{ wait: 0.4 }, { jump: () => this.stand(P, EASTER, P.fuel) }, { tell: 'hogiants' }, { papers: 'ei', tell: 'hostamp' }, night, { wait: 1.2 }, { call: 'night' }, { wait: 0.6 }, morning, { tell: 'homorning' }], () => this.second(P));
  }
  setHour(h) { this.startHour = (h - this.t / 60 % 24 + 48) % 24; }
  second(P) {
    this.part = 2; this.place2(); this.leg = 0; this.joined = false; this.flown = false; this.stopped = false; this.phase = 'ground'; this.strip = EASTER; this.aimAlt = null; this.mark(P, { on: 'ei', fuel: 1, leg: 0 }); this.watch(P);
  }
  start(P) { super.start(P); if (!this.checkpoint && !this.again) this.visit([{ wait: 0.3 }, { papers: 'syd', tell: 'hosyd' }], () => {}); }
  finish(P) {
    const time = this.t - this.rested; this.result = { done: true, clean: this.fooled === 0, ace: this.tank >= 0.25 && !this.helped, fuel: this.tank, fooled: this.fooled, descent: this.touch?.descent || 0, time, best: { time: Math.round(time), fuel: Math.round(this.tank * 100) }, rule: { time: 'min', fuel: 'max' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const n = d.fooled, f = Math.round(d.fuel * 100), t = minutes(d.time); return tr({ es: `Una vuelta a la Tierra · ${n ? `${n} ${n > 1 ? 'islas falsas' : 'isla falsa'}` : 'ninguna isla falsa'} · ${f}% de nafta en Rapa Nui · ${t}`, en: `Once round the Earth · ${n ? `${n} false island${n > 1 ? 's' : ''}` : 'no false island'} · ${f}% left on Rapa Nui · ${t}` }); }

  how = {};   // straight: does not see the birds for so many seconds · fooled: has a look at the first false island
  autopilot(P, m) {
    if (!this.searching) return super.autopilot(P, m); this.t0 ??= this.t; const late = this.t - this.t0 < (this.how.straight || 2.5); if (late) return { throttle: 1, pitch: clamp(-P.vRad * 0.02, -0.3, 0.3), roll: clamp(P.bank * 0.05, -1, 1) };
    const goal = this.how.fooled && !this.fooled ? FALSE[0].at : EASTER.at; return { ...steerTo(P, this.leadTo(P, goal, this.climb(P), { reach: 900 }), { bank: 40, up: clamp((P.speed - 60) * 0.8, 2, 24), down: 14 }), throttle: 1 };
  }
}
export const mission = () => new Homeward();
