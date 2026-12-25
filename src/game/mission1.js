// Mission 1: To the Ice and Back. Take off near Buenos Aires with a parcel, fly the hoops south along Patagonia to Antarctica, land on the ice strip by
// Base Esperanza, hand the parcel to Alma, and fly home over the hoops. Who says what: story/lines.js; the strip on the ice: view/airfield.js.
// Who flies for the first time (and in easy flying) starts with a round over the home field: game/school.js.
// What the player is asked to do is never told in a sentence: `asking` names one thing to press (`act`) with a few words, and it is gone as soon as it is done (ui/quiet.js draws it).
import { M1, R, dirOf, dirOfGeo } from '../sim/planet.js';
import { Flight, HOME, ahead, dot, field, laneOf, list, metres, minutes, onStrip, toward, unit } from './planeFlight.js';
import { autopilot } from './autopilot.js';
import { School } from './school.js';
import { ASK, lane } from './guide.js';
import { tr } from '../story/lang.js';

export { FAILS } from './planeFlight.js';
const kmh = P => P.speed * 3.6, last = M1.hoops.length - 1, D = M1.hoops.map(h => dirOfGeo(h.lat, h.lon)), T = M1.turn;

// The strip on the sea ice: straight on behind the hoop of the base, rolled flat by its people. Wide, because it is the first landing of a new pilot.
const IN = metres(D[T - 1], D[T]), WAY0 = toward(D[T - 1], D[T]), ALONG = d => ahead(D[T - 1], WAY0, IN + d), MID = 790;
export const ICE = field({ id: 'ice', name: 'Base Esperanza', kind: 'ice', dir: ALONG(MID), way: toward(ALONG(MID), ALONG(MID + 200)), length: 460, width: 46, look: { a: '#ef6a1f', b: '#fff6e6', hut: 'station', size: 0.62, coat: '#f07a1d', hair: '#6b4630', signal: '#ff7a24', word: ['HOLA', 'TOMI!'], more: ['drums', 'crates'] } });

// Hoop centres and facing directions, along the path between their neighbours. (The view draws them from the same list: view/world3d.js.)
export const HOOPS = (() => {
  const home = [0, 1, 0], end = ahead(ICE.at, ICE.along, ICE.s1);
  return M1.hoops.map((h, i) => {
    const up = D[i], a = i === T + 1 ? end : D[i - 1] || home, b = i === T ? ICE.at : D[i + 1] || home;
    let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const k = dot(d, up), r = R + h.alt; d = unit([d[0] - up[0] * k, d[1] - up[1] * k, d[2] - up[2] * k]);
    return { c: [up[0] * r, up[1] * r, up[2] * r], n: d, up };
  });
})();

const GATES = {}, gate = (i, easy) => GATES[i + (easy ? 'e' : '')] ||= { c: HOOPS[i].up, n: HOOPS[i].n, alt: M1.hoops[i].alt, r: M1.ringR, i, ...(easy ? { line: 0.4, easier: 1 } : {}) };   // always the same object: the arrows in the sky know it by that
const HOMEWARD = m => m.next > last;
const BEATS = [
  { id: 'once', gap: 0, tell: 'once', when: m => m.school && !m.flown },
  { id: 'box', gap: 0, tell: 'box1', when: m => m.mode && !m.school && !m.flown && !m.given && !m.again && m.phase === 'ground' && !m.said.has('once') },
  { id: 'air', gap: 0, tell: 'up1', when: (m, P) => !m.school && !m.given && m.next === 0 && m.phase === 'air' && P.agl > 6 },
  { id: 'ahoy', gap: 1, tell: 'ahoy', when: (m, P) => m.next === T && m.phase === 'air' && metres(list(P.up), D[T]) < 430 },
  { id: 'proud', gap: 0.5, tell: 'proud', when: (m, P) => m.given && m.phase === 'air' && P.over > 12 },
  { id: 'home', gap: 0.5, tell: 'homeward', when: m => HOMEWARD(m) && m.phase === 'air' },
];
// The home strip as one lands on it here: from the south, so that following the arrows ends in the gold box.
const LANDS = {};
export const homeLane = () => LANDS.home ||= lane({ at: dirOf(TOUCH, 0), way: [-1, 0, 0], half: M1.stripHalf, slope: 0.12, join: 620, room: TOUCH - M1.home.s0 - 60 });   // steeper than on the ice: a rise of 6 m lies right before the grass
const iceLane = () => LANDS.ice ||= laneOf(ICE, { touch: 80, room: ICE.s1 - ICE.s0 - 170 }), TOUCH = 256;
// What is told when a hoop is behind us: by voice, or on the note.
const AFTER = ['valdes', 'andes', 'fuego', 'drake', 'flat', 'bergs'];
const LOAD = 'load', UNLOAD = 'unload';

export class Mission1 extends Flight {
  constructor() {
    super({ title: { es: 'Al hielo y de vuelta', en: 'To the Ice and Back' }, vehicle: 'racer', startHour: 13, spawn: M1.spawnS, soft: 3.2, beats: BEATS, strips: [HOME, ICE], final: { s: 10, deg: 4.2, join: 800, in: 70 } });
    this.things = 'Hoops'; this.route = [{ name: 'Home', kind: 'home', x: 0 }, ...M1.hoops.map((h, i) => ({ name: h.name, kind: 'gate', x: (i + 1 + (i > T ? 1 : 0)) / (last + 3), ring: i })), { name: 'Base Esperanza', kind: 'box', x: (T + 2) / (last + 3), state: m => m.given ? 'hit' : 'open' }, { name: 'Home', kind: 'home', x: 1 }];
    this.autopilot = (P, m) => autopilot(P, m); this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null; super.reset(keep);
    this.rings = cp ? cp.rings.slice() : M1.hoops.map(() => 'open'); this.next = cp ? cp.next : 0; this.given = !!cp?.given; this.iceT = this.t; this.day = cp?.day ?? 0; this.prevSide = null; this.missed = 0; this.crate = this.gift = this.cloth = null;
    this.fastT = cp ? 99 : 0; this.school = !cp && this.mode === 'easy' && !this.again && !this.skip ? new School(this) : null;
  }
  // The gate or the runway that comes next (way.js): the arrows, easy flying and its test pilot go there.
  goalNow() {
    if (this.phase !== 'air') return null; if (this.school) return this.school.goal; if (this.toIce) return iceLane(); if (this.next > last) return homeLane();
    return gate(this.next, this.mode === 'easy');
  }
  // … and the one after it, which is shown faintly.
  goalAfter() { if (this.phase !== 'air' || this.school || this.toIce || this.next > last) return null; return this.next === T ? iceLane() : this.next === last ? homeLane() : gate(this.next + 1, this.mode === 'easy'); }
  // Somebody who would rather fly her as a pilot does not finish the practice round first.
  dropSchool() { if (!this.school) return; this.school = null; this.rested = this.t; this.strayT = 0; this.said.add('box'); this.tell('box1'); }
  // What this flight asks for by itself (the rest: Flight.asking).
  asks(P, W, easy) {
    if (this.school) return this.school.asking(P, W);
    if (easy && this.next === 1 && this.fastT < 7) return { act: 'go', text: ASK.fast };
  }
  watch(P) { this.school?.watch(P, 0.1); if (this.next === 1 && this.phase === 'air' && !this.talking) this.fastT += this.wish?.go ? 0.5 : 0.1; }
  // On the way from the hoop of the base to the ice: nothing goes on before the parcel is delivered.
  get toIce() { return this.next === T + 1 && !this.given; }
  get along() { return this.phase === 'ground' && !this.flown && !this.given && this.next === 0 ? 0 : (this.next + 0.5 + (this.next > T + 1 || this.given ? 1 : 0)) / (last + 3); }
  // Between the hoops a little faster than elsewhere: the way is long, and there is much to see at the ends of it.
  get helps() { return this.phase === 'air' && !this.school && !this.toIce && this.next <= last ? { cruise: 190 } : null; }
  // The day at home. A real minute is an hour here, so the clock goes slowly during the practice round and in the evening: everybody comes home in golden light, nobody in the dark.
  get hour() { return this.startHour + (this.day || 0) / 60; }
  pace() { const h = this.hour; return this.school ? 0.25 : h < 17.6 ? 1 : h < 18.5 ? 0.4 : 0.02; }
  tick(h, P) { super.tick(h, P); if (!this.over) this.day += h * this.pace(); }
  mark(P, more = {}) { this.save(P, { next: this.next, day: this.day, rings: this.rings.slice(), given: this.given, ...more }, more.on ? 0 : 38); }

  fly(h, P) {
    if (this.school) return this.school.fly(h, P); if (this.toIce) return this.pastIce(P); if (this.next > last) return;
    const H = HOOPS[this.next], dx = P.p.x - H.c[0], dy = P.p.y - H.c[1], dz = P.p.z - H.c[2], side = dx * H.n[0] + dy * H.n[1] + dz * H.n[2], dist = Math.hypot(dx, dy, dz);
    if (this.prevSide != null && this.prevSide < 0 && side >= 0 && dist < 60) {   // through the hoop's plane, close to its middle
      const off = Math.sqrt(Math.max(0, dist * dist - side * side)); return this.passed(off < M1.ringR - 0.8, P, { off: Math.round(off), up: Math.round(P.alt - M1.hoops[this.next].alt) });
    }
    if (this.prevSide != null && this.prevSide < 0 && side >= 0 && dist < 400) return this.passed(false, P);   // past it on the outside: nobody turns round for it
    // Flown past a hoop and on toward the next one: it counts as missed, and the way goes on.
    const to = this.next === T ? ICE.at.map(v => v * R) : this.next < last ? HOOPS[this.next + 1].c : [0, R, 0], dn = Math.hypot(P.p.x - to[0], P.p.y - to[1], P.p.z - to[2]);
    if (side > 20 && dist > 120 && dn < dist) return this.passed(false, P);
    this.prevSide = side;
  }
  passed(ok, P, more = {}) {
    const i = this.next; this.rings[i] = ok ? 'hit' : 'miss'; this.emit('ring', { i, ok, hoop: M1.hoops[i], ...more }); this.next++; this.prevSide = null; if (i === T) { this.iceT = this.t; this.joined = false; this.aimAlt = null; this.mark(P); } else if (this.mode === 'easy' && i < last) this.mark(P, { quiet: true });   // a crash costs one hoop, not the whole flight
    if (AFTER[i]) this.tell(AFTER[i]);
  }
  // Flown over the strip with the parcel still on board: the marker leads round again.
  pastIce(P) { const x = onStrip(P, ICE).x; if (x > ICE.s1 + 60 && metres(list(P.up), ICE.at) < 700 && this.t - this.missed > 40) { this.missed = this.t; this.tell('around'); } }

  // ---------- On the ice ----------
  landed() {}
  parked(P) {
    if (this.school?.goal?.lane && this.strip === HOME) return this.school.over(P);
    if (this.strip !== ICE || this.given) return this.fill(P);
    this.visit([
      { wait: 0.5 }, { jump: () => this.stand(P, ICE, P.fuel) }, { tell: 'down' }, { button: { text: tr({ es: '¡Abrila!', en: 'Open!' }), icon: 'box' }, then: () => { this.crate = this.t; this.emit(UNLOAD); }, for: 2.4 }, { tell: 'mate' }, { papers: 'ice', tell: 'cold' },
      { run: () => { this.gift = this.t; } }, { tell: 'banner' }, { button: { text: tr({ es: '¡Cargala!', en: 'Load it!' }), icon: 'flag' }, then: () => { this.cloth = this.t; this.emit(LOAD); }, for: 1.8 }, { run: () => { P.refuel(1); this.given = true; this.mark(P, { on: 'ice' }); } }, { tell: 'bye' },
    ], () => { this.flown = false; this.phase = 'ground'; this.saidAt = -99; });
  }
  onGround(h, P) { super.onGround(h, P); if (this.phase === 'air') this.flown = true; }

  // ---------- Home ----------
  ready() { return this.next > last && this.given; }
  arrive(P) { if (this.again) return this.finish(P); this.visit([{ wait: 0.6 }, { papers: 'prop', tell: 'book' }], () => this.finish(P)); }
  target(P = this.P) {
    if (this.phase !== 'air') return null; if (this.school) return this.school.target(); if (this.toIce) return P ? this.approach(P, ICE) : null;
    return this.next <= last ? HOOPS[this.next].c : [0, R + 2, 0];
  }
  finish(P) {
    const hits = this.rings.filter(r => r === 'hit').length, stop = P.s, w = P.w;
    this.result = { done: true, clean: hits === M1.hoops.length, ace: stop >= M1.ace.s0 && stop <= M1.ace.s1 && Math.abs(w) <= M1.stripHalf, hits, total: M1.hoops.length, descent: this.touch ? this.touch.descent : 0, stopS: stop, time: this.t - this.rested, best: { time: Math.round(this.t - this.rested) }, rule: { time: 'min' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const n = Math.abs(Math.round(d.stopS - (M1.ace.s0 + M1.ace.s1) / 2)); return tr({ es: `${d.hits} de ${d.total} aros · ${d.ace ? 'paraste en el cuadro dorado' : `paraste a ${n} m del cuadro dorado`} · ${minutes(d.time)}`, en: `${d.hits} of ${d.total} hoops · ${d.ace ? 'stopped in the gold box' : `stopped ${n} m from the gold box`} · ${minutes(d.time)}` }); }
}
