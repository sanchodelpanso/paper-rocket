// "Roads in the Sky": New York → London, into the night. Over the ocean no radar sees a plane, so all of them fly on roads, side by side, which are laid anew every night to where the jet stream blows.
// Here: three rows of lanterns, which climb out of the evening over New York, high over the clouds, and lead down again towards London. Up there a river of wind wanders from one road to the next and carries whoever flies in it; slower planes are in the way. Clean: never too near to one of them. Ace: in the river for most of the way.
import { LANDING, LONDON, NY, START, Trip, ahead, at, clamp, dot, list, metres, minutes, smooth, steerTo, unit } from './trip.js';
import { R } from '../../sim/planet.js';
import { tr } from '../../story/lang.js';

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], STEP = 40;
// ---------- The road ----------
// One bow to the right, so wide that a jet hardly has to lean. It leaves London on the left: there has to be room for a long curve down from 900 m. Points every 40 m with the way (t) and what lies to the right (n).
const BOW = 23000, LONG = 9400;
export const ROAD = (() => {
  const out = []; let p = unit(ahead(NY.at, NY.along, 40)), t = NY.along; for (let x = 0; x <= LONG; x += STEP) {
    t = unit(t.map((v, k) => v - p[k] * dot(t, p))); const n = cross(t, p); out.push({ p, t, n }); const a = STEP / R, turn = STEP / BOW, q = p;   // on along the sphere, and a touch to the right
    p = unit(q.map((v, k) => v * Math.cos(a) + t[k] * Math.sin(a))); t = t.map((v, k) => v * Math.cos(a) - q[k] * Math.sin(a) + n[k] * turn);
  } return out;
})();
export const SPACE = 104, LEN = 7000, HIGH = 900;   // metres between two roads; how long they are; how high they lead
// Up as steeply as the jet climbs by herself, over the top before the first bend of the river, and down in good time for the runway. Every change of slope is long: at 150 m/s a short one would
// lift her off her wings, and a wing that carries nothing cannot turn.
const RISE = (() => { const out = [58]; for (let x = 0; x < 10400; x += STEP) out.push(out.at(-1) + STEP * (0.31 * smooth(-300, 900, x + STEP / 2) * (1 - smooth(2300, 3900, x + STEP / 2)) - 0.2 * smooth(4000, 5800, x + STEP / 2))); return out; })();
export const high = x => { const f = clamp(x / STEP, 0, RISE.length - 1.001), i = Math.floor(f); return RISE[i] + (RISE[i + 1] - RISE[i]) * (f - i); };
// Where a place on the roads is: x metres along, w metres to the right of the middle road.
export const place = (x, w = 0) => { const i = clamp(Math.floor(x / STEP), 0, ROAD.length - 2), o = ROAD[i], u = unit(ahead(o.p, o.t, x - i * STEP)); return unit(ahead(u, o.n, w)); };
export const wayAt = x => ROAD[clamp(Math.round(x / STEP), 0, ROAD.length - 1)].t;
export function locate(u, from = null) {   // from: the last one, so that only its neighbours are searched
  let a = 0, b = ROAD.length - 1; if (from != null) { a = Math.max(0, from - 5); b = Math.min(b, from + 5); } let i = a, m = -2; for (let k = a; k <= b; k++) { const d = dot(ROAD[k].p, u); if (d > m) { m = d; i = k; } }
  const o = ROAD[i]; return { i, x: i * STEP + Math.asin(clamp(dot(u, o.t), -1, 1)) * R, w: Math.asin(clamp(dot(u, o.n), -1, 1)) * R };
}
// ---------- The river of wind ----------
// To the right first, where the road bends anyway and the turning Earth helps, which carries a fast plane to the right in the north. Then the long way over to the left.
export const BLOW = 2900, OVERTO = 3200, BACK = 4800;   // it only blows high up: from here on it carries one · where it leaves the middle road for the right one · and for the left one
const BED = [[0, 0], [OVERTO, 0], [OVERTO + 1500, 1], [BACK, 1], [BACK + 2200, -1], [99999, -1]];   // [metres along, road: -1 left, 0 middle, 1 right]
export const PUSH = 38, WIDE = 64;
export const bed = x => { const i = Math.max(1, BED.findIndex(b => b[0] > x)), [a, p] = BED[i - 1], [b, q] = BED[i]; return SPACE * (p + (q - p) * smooth(a, b, x)); };
export const river = (x, w, alt) => (1 - smooth(48, WIDE + 12, Math.abs(w - bed(x)))) * (1 - smooth(80, 150, Math.abs(alt - high(x)))) * smooth(BLOW - 700, BLOW + 600, x) * (1 - smooth(LEN - 100, LEN + 700, x));
// ---------- The others ----------
export const PLANES = [{ x: 1500, k: 0, v: 58 }, { x: 1900, k: 1, v: 56 }, { x: 3330, k: -1, v: 54 }, { x: 3760, k: 0, v: 55 }, { x: 800, k: -1, v: 60 }].map((o, i) => ({ ...o, i }));
export const NEAR = 42, soon = (P, o) => Math.max(180, (P.speed - o.v) * 7);   // metres: too near · how far off a slower plane matters: she will be there in seven seconds

const EDGE = SPACE + 70, QUICK = { cruise: 470, rises: 0.32, sinks: 0.18, up: 17 }, OVER = { es: '¡Pasá por arriba!', en: 'Go over it!' }, STREAM = { es: 'Al río de viento', en: 'Into the river of wind' };
const BEATS = [
  ...START('atup'),
  { id: 'hello', gap: 1, tell: 'athello', when: (m, P) => m.phase === 'air' && P.alt > 14 },
  { id: 'river', gap: 0.5, tell: 'atriver', when: m => m.x > BLOW - 750 && m.said.has('hello') },
  { id: 'near', gap: 0, tell: 'atnear', when: m => m.near > 0 },
  { id: 'slow', gap: 0.3, tell: 'atslow', when: m => m.ahead < 900 },
  { id: 'turn', gap: 0.5, tell: 'atturn', when: m => m.x > OVERTO + 100 && m.x < OVERTO + 1100 },
  { id: 'back', gap: 0.5, tell: 'atback', when: m => m.x > BACK + 100 && m.x < BACK + 1200 },
  { id: 'out', gap: 3, tell: 'atout', when: m => m.dry > 5 && m.x < LEN - 500 },
  { id: 'west', gap: 1.5, tell: 'atwest', when: m => m.x > BACK + 1200 && m.x < LEN - 200 && m.dry < 1 },
  { id: 'bye', gap: 0.5, tell: 'atbye', when: m => m.x >= LEN },
  ...LANDING('atdown'),
];

export class Atlantic extends Trip {
  constructor() {
    super({ title: { es: 'Caminos en el cielo', en: 'Roads in the Sky' }, startHour: 16, from: NY, goal: LONDON, cruise: HIGH, beats: BEATS, fails: { GLIDER: { why: { es: 'Se acabó la nafta. En el río de viento gastás mucho menos.', en: 'The tank ran dry. In the river of wind you need much less.' } } } });
    this.things = null; this.rest = metres(place(LEN), LONDON.at); this.length = LEN + this.rest + 640; this.route = [{ name: 'New York', kind: 'home', x: 0 }, { name: 'London', kind: 'home', x: 1 }]; this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null; super.reset(keep); this.rings = []; this.x = cp?.x ?? -300; this.w = cp?.w ?? 0; this.i = null; this.lane = cp?.lane ?? 0; this.t0 = cp?.t0 ?? null; this.close = new Set(cp?.close || []); this.near = this.close.size; this.ridden = cp?.ridden || 0; this.ahead = 9e9; this.dry = 0; this.share = 0; this.marked = cp?.marked || 0; this.over_ = 0; this.keepW = cp?.w ?? null; this.other_ = null; this.box = null; this.carry = this.tail = this.slide = 0; this.kept = null; this.homing = this.x >= LEN;
  }
  mark(P, more = {}) { this.save(P, { x: this.x, w: this.w, lane: this.lane, t0: this.t0, close: [...this.close], ridden: this.ridden, marked: this.marked, ...more }, 200); }
  get onRoad() { return this.phase === 'air' && this.x < LEN; }
  get along() { return this.phase === 'ground' && !this.flown ? 0 : this.over && this.result ? 1 : clamp(1 - this.togo / this.length, 0, 1); }

  // Where another plane is now: they set out so that he meets them on the way.
  other(o) { return { x: o.x + o.v * (this.t0 == null ? -9 : this.t - this.t0), w: o.k * SPACE }; }
  watch(P) {
    super.watch(P); const u = list(P.up), old = this.x; let L = locate(u, this.i); if (this.i == null || metres(u, ROAD[L.i].p) > 900) L = locate(u); this.i = L.i; if (this.phase === 'air' && this.x < LEN) this.x = L.i === 0 ? Math.min(L.x, 40) : L.x; this.w = L.w; if (this.keepW == null || !this.onRoad || this.x < 60) this.keepW = clamp(L.w, -EDGE, EDGE); if (this.phase === 'air' && this.t0 == null) this.t0 = this.t + 5;
    this.homing = this.flown && this.x >= LEN; if (this.x < LEN) this.togo = LEN - Math.max(-640, this.x) + this.rest;
    if (Math.abs(this.w - this.lane * SPACE) > SPACE * 0.62) this.lane = clamp(Math.round(this.w / SPACE), -1, 1);
    this.share = river(L.x, L.w, P.alt); this.tail = this.phase === 'air' ? this.carry * PUSH : 0; if (this.onRoad && this.x > BLOW) { if (Math.abs(L.w - bed(L.x)) < WIDE && this.share > 0.12) { this.ridden += Math.max(0, this.x - old); this.dry = 0; } else this.dry += 0.1; }
    this.ahead = 9e9; this.other_ = null; let up = 0; if (this.phase === 'air') for (const o of PLANES) { const q = this.other(o), dx = q.x - L.x; if (q.x < 0 || q.x > LEN + 900) continue; if (dx > 0 && dx < soon(P, o) && Math.abs(q.w - L.w) < 70 && Math.abs(high(q.x) - P.alt) < 95) { if (dx < this.ahead) this.other_ = o.i; this.ahead = Math.min(this.ahead, dx); } if (dx > -130 && dx < soon(P, o) && Math.abs(q.w - L.w) < 70 && P.alt > high(L.x) + 42) up = 56; const d = Math.hypot(dx, q.w - L.w, high(q.x) - P.alt); if (d < NEAR && L.x < LEN + 60 && !this.close.has(o.i)) { this.close.add(o.i); this.near = this.close.size; this.emit('near', o); } } this.over_ += clamp(up - this.over_, -2.5, 2.5);
    if (this.phase === 'air') for (const [n, x] of [[1, BLOW - 300], [2, BACK], [3, LEN]]) if (this.marked < n && this.x >= x) { this.marked = n; this.mark(P); }
  }
  // The wind comes up over a few seconds and takes the plane along (a real one meets a jet stream over many kilometres, and has time to be carried): four fifths of it straight away, the rest is for the engine.
  fly(h, P) {
    this.slide += ((this.keepW - (this.kept ?? this.keepW)) / h - this.slide) * Math.min(1, h * 5); this.kept = this.keepW;
    if (!P.wind) P.wind = (p, out) => { const k = this.phase === 'air' ? this.carry * PUSH : 0, t = this.i == null ? [0, 0, 0] : ROAD[this.i].t; out.x = t[0] * k; out.y = t[1] * k; out.z = t[2] * k; return out; };
    if (this.i == null) return; const u = list(P.up), L = locate(u, this.i), d = clamp(river(L.x, L.w, P.alt) - this.carry, -h / 3.5, h / 4.5); if (!d) return; this.carry += d; const v = P.body.linvel(), t = ROAD[L.i].t, k = d * PUSH * 0.8; P.body.setLinvel({ x: v.x + t[0] * k, y: v.y + t[1] * k, z: v.z + t[2] * k }, true);
  }
  // The lanterns show the road, so there are no arrows over it. In easy flying the plane goes along beside the lanterns wherever the player has put her (left and right move her over: into the river and after it), and stays above a slow plane until it is passed.
  goalNow(P) { return this.phase !== 'air' ? null : !this.onRoad ? this.runway : this.road ||= { path: x => [place(x, this.keepW + this.lead), high(x) + this.over_], pos: () => this.x, end: LEN + 200, shift: (x, h) => { const w = this.keepW + x * 46 * h; if (Math.abs(w) > EDGE) return false; this.keepW = w; return true; } }; }
  // At 600 km/h a plane swings from side to side when she only heads for the place where she ought to be. So the way leads her by how fast that place moves (slide), and holds her back by how fast she moves over herself (16 m: the road bends to the left, and the turning Earth carries her to the right).
  get lead() { const P = this.P, o = ROAD[this.i ?? 0], v = P ? dot(list(P.v), o.n) : 0; return clamp(this.slide * 4 - v * 3 - 14, -150, 150); }
  goalAfter() { return null; }
  get plain() { return this.onRoad && this.x > 60 && Math.abs(this.w) < 420; }
  get helps() { return this.onRoad ? { ...QUICK, cruise: QUICK.cruise - 70 * smooth(BLOW, BLOW + 900, this.x) + 45 * this.carry - 50 * smooth(BACK + 200, LEN, this.x), ...(this.x > BLOW ? { up: 7, down: this.x > BACK ? 13 : 7 } : null) } : null; }   // in the river of wind she is faster over the sea, and one sees it; up there only soft moves, or she floats over the top and cannot turn
  asks(P, W, easy) {
    if (!this.onRoad || this.x < 60) return undefined; if (P.alt < high(this.x) + 46 && this.other_ != null) return { act: 'up', text: OVER, now: true };
    const b = bed(this.x + 400) - this.w; if (this.x > BLOW && this.x < LEN - 500 && Math.abs(b) > WIDE * 0.86) return { act: b > 0 ? 'right' : 'left', text: STREAM, now: this.dry > 2 }; return Math.abs(this.w) > 420 ? undefined : null;
  }
  // A child that follows the ribbons of the wind with its eyes.
  kid(P, now, C) { if (!this.onRoad) return; const b = bed(this.x + 420) - (this.keepW ?? this.w); now.x = this.x > BLOW - 300 && Math.abs(b) > 14 + C.dead ? Math.sign(b) : 0; if (this.asks(P)?.act === 'up') now.y = 1; }
  target(P = this.P) {
    if (!P || !this.onRoad) return super.target(P); const x = Math.max(this.x, -200) + 760, k = at(place(x, this.lane * SPACE), high(x)); k.dist = this.togo; return k;   // along the road he has chosen; to change it is up to him
  }
  best(P) { return this.x > OVERTO + 900 && this.x < BACK + 100 && this.share > 0.5; }

  // ---------- With Arthur ----------
  arrive(P) {
    this.tank = P.fuel; if (this.again) return this.finish(P);
    this.visit([{ wait: 0.4 }, { jump: () => this.stand(P, LONDON, P.fuel) }, { tell: 'athi' }, { button: { text: { es: '¡Servilo!', en: 'Pour it!' }, icon: 'box' }, then: () => { this.box = this.t; this.emit('unload'); }, for: 2.4 }, { tell: 'attea' }, { papers: 'lon', tell: 'atstamp' }, { call: 'atbcn' }], () => this.finish(P));
  }
  finish(P) {
    const time = this.t - this.rested, part = clamp(this.ridden / (LEN - BLOW), 0, 1); this.result = { done: true, clean: this.near === 0, ace: part >= 0.8, fuel: this.tank ?? P.fuel, part, near: this.near, descent: this.touch?.descent || 0, time, best: { time: Math.round(time), river: Math.round(part * 100) }, rule: { time: 'min', river: 'max' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const n = d.near, p = Math.round(d.part * 100), t = minutes(d.time); return tr({ es: `En el río de viento el ${p}% del camino · ${n ? `muy cerca de ${n} ${n > 1 ? 'aviones' : 'avión'}` : 'lugar de sobra para todos'} · ${t}`, en: `In the river of wind for ${p}% of the way · ${n ? `too near to ${n} plane${n > 1 ? 's' : ''}` : 'plenty of room for everybody'} · ${t}` }); }

  how = {};   // straight: never leaves the middle road, never makes room · slow: sees the river late
  autopilot(P, m) {
    if (!this.onRoad || this.phase !== 'air') return super.autopilot(P, m); const x = Math.max(this.x, -200) + 640; let side = 0, over = 0;
    if (!this.how.straight) for (const o of PLANES) { const q = this.other(o), dx = q.x - this.x; if (dx > -90 && dx < soon(P, o) + 60 && Math.abs(q.w - bed(q.x)) < 100) { const b = bed(q.x + 40); side = q.w + (b >= q.w ? 1 : -1) * 48 - bed(x); over = 52; } }
    const w = this.how.straight ? 0 : bed(x - (this.how.slow || 0)); side += clamp((w + side - this.w) * 0.7, -70, 70) + this.lead * 0.5; return { ...steerTo(P, at(place(x, w + side), high(this.x + P.speed * 2.2) + over), { bank: 55, up: clamp(((P.airV || P.speed) - 66) * 1.2, 1, 34), down: 30 }), throttle: 1 };
  }
}
export const mission = () => new Atlantic();
