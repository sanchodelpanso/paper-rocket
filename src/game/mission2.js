// Mission 2: Around the World. One lap of the tiny Earth, flying east: five weather kites, the night side with a floating
// lamp strip exactly opposite home, the thin air over the Andes, and home again from the other side. And free flight.
// Rules only, no drawing: it also runs in Node (tools/m2.mjs). `Flight` (planeFlight.js) has what all plane missions share; its helpers are passed on from here.
import { M1, R, WATER, clamp, smooth, dirOfGeo, geoOfDir, heightDir } from '../sim/planet.js';
import { AIR as THICK, GROWN } from '../sim/size.js';
import { tr } from '../story/lang.js';
import { tOfClock, sunElevation, solarHours } from '../sim/celestial.js';
import { airDensity, JET as JETPLANE } from '../sim/physics3d.js';
import { Flight, HOME, ahead, at, cross, dot, glideIn, list, metres, minutes, roll, steerTo, toward, unit, within } from './planeFlight.js';
export * from './planeFlight.js';
import { homeLane } from './mission1.js';

// ---------- Mission 2 ----------
// The floating strip: on the other side of the Earth from the garage. The exact spot (34.75° N, 120.6° E) is a beach in
// China, so it floats 200 m off that shore, along the way in from India. If the coast changes, `node tools/m2.mjs` says so.
const ANTI = (o => unit(ahead(o, toward(o, dirOfGeo(8, 78)), -200)))([0, -1, 0]);
const STOPS_ = [
  { kind: 'kite', name: 'South Atlantic', lat: -36, lon: -43.5, alt: 60 },
  { kind: 'kite', name: 'Cape Town', lat: -33.9, lon: 18.4, alt: 110 },
  { kind: 'kite', name: 'India', lat: 8, lon: 78, alt: 80, cruise: 125 },   // over the Drakensberg (88 m)
  { kind: 'lamps', name: 'Halfway strip', dir: ANTI, alt: 19, cruise: 130 },   // over the mountains of Yunnan (95 m): in the jet stream nobody can dodge a hill
  { kind: 'kite', name: 'Hawaii', lat: 21.3, lon: -157.9, alt: 90, cruise: 155 },   // over the top of Mount Fuji (111 m), which stands on the way
  { kind: 'kite', name: 'Galápagos', lat: -0.5, lon: -90.5, alt: 200, cruise: 110 },
  { kind: 'balloon', name: 'Highest point', lat: -14.5, lon: -73.5, alt: 340 },
];
// Each stop with its direction, the way the lap passes it, and how far round (degrees east of home).
export const STOPS = STOPS_.map((s, i) => {
  const dir = s.dir || dirOfGeo(s.lat, s.lon), [lat, lon] = geoOfDir(...dir), q = STOPS_[i - 1], from = !q ? [0, 1, 0] : q.dir || dirOfGeo(q.lat, q.lon);
  const back = toward(dir, from), way = back.map(x => -x);
  return { ...s, i, dir, lat, lon, way, east: (((lon - geoOfDir(0, 1, 0)[1]) % 360) + 360) % 360, c: at(dir, s.alt) };
});
export const KITES = STOPS.filter(s => s.kind === 'kite');
const HOME_ = geoOfDir(0, 1, 0);
const L = STOPS[3];
export const DECK_TOP = WATER + 1.9;
export const LAMPS = { id: 'lamps', at: L.dir, along: L.way, right: cross(L.way, L.dir), s0: -170, s1: 170, half: 13, top: DECK_TOP };
export const POP = 3.4;   // seconds from reaching the balloon to its pop
export const LAP_SECONDS = 780;   // Ace: the whole lap in under 13 minutes

// What Beto says over the radio (words: story/lines.js). All else is seen, or asked for by the prompt.
const GOT = { 1: 'rwcape', 2: 'rwlamps', 3: 'rwhalf', 6: 'rwswell' };
const BEATS = [
  { id: 'up', gap: 0, tell: 'rwup', when: m => m.phase === 'ground' && !m.flown },
  { id: 'air', gap: 1, tell: 'rweast', when: (m, P) => m.phase === 'air' && P.agl > 12 && m.next === 0 },
  { id: 'jetstream', gap: 3, tell: 'rwriver', when: m => m.breeze > 9 },
  { id: 'dusk', gap: 3, tell: 'rwdusk', when: (m, P) => m.next >= 1 && m.next <= 3 && m.turned > 90 && m.sun < 1.5 },
  { id: 'dateline', gap: 3, tell: 'rwdate', when: m => m.turned > 240.5 && m.turned < 262 },
  { id: 'dawn', gap: 3, tell: 'rwdawn', when: m => m.turned > 215 && m.turned < 320 && m.sun > -0.5 },
  { id: 'gasp', gap: 3, tell: 'rwgasp', when: (m, P) => m.next === 6 && P.alt > 300 },
  { id: 'round', gap: 3, tell: 'rwround', when: (m, P) => m.next > 6 && m.phase === 'air' && metres(list(P.up), [0, 1, 0]) < 1500 },
];
const CLIMB = { es: 'Subí hasta el globo', en: 'Climb to the balloon' };
// Half-way across the Pacific, a ship.
export const SHIP = ahead(STOPS[4].dir, toward(STOPS[4].dir, STOPS[5].dir), 3500 * GROWN);

// The jet stream: after the first kite a river of air blows toward the next stop and carries the plane along, up to `max` m/s
// faster over the ground (on this planet the lap would take 20 minutes without it). It swells in twenty seconds and is gone again before
// the stop, so kites, lamps and the home strip are met at the plane's own speed. None on the last climb to the balloon.
// What is drawn (view/missionStage.js: TailWind) reads the same two numbers: `breeze` (m/s) and `blow` (which way).
export const JET = { max: 106, swell: 5.4, fade: 2800, calm: { kite: 300, lamps: 700, balloon: 2300, home: 3200 } };

export class Mission2 extends Flight {
  constructor() {
    // A bigger tank for the long way, good for 1.3 laps (boost drinks more than twice as much). Off at seven in the
    // morning: that puts the night over China and Japan and the sunrise over Hawaii.
    super({ title: { es: 'La vuelta al mundo', en: 'Around the World' }, vehicle: 'racer', startHour: 7, beats: BEATS, strips: [HOME, LAMPS], tune: { fuelKg: 105, burn: 0.00115 } });
    this.route = [{ name: 'Home', kind: 'home', x: 0 }, ...STOPS.map(s => ({ name: s.name, kind: s.kind, x: s.east / 360, ring: KITES.indexOf(s), state: m => m.stops[s.i] })), { name: 'Home', kind: 'home', x: 1 }];
    this.things = 'Kites'; this.clocks = true;
    this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null;
    super.reset(keep);
    this.next = cp ? cp.next : 0; this.stops = cp ? cp.stops.slice() : STOPS.map(() => 'open');
    this.turned = cp ? cp.turned : 0; this.prevLon = null; this.sun = 20; this.left = 9999; this.popAt = 0;
    this.breeze = 0; this.blow = [0, 0, 0];
  }
  start(P) { super.start(P); P.wind = (p, out) => { const b = this.blow, k = this.breeze; out.x = b[0] * k; out.y = b[1] * k; out.z = b[2] * k; return out; }; }
  // The jet stream, a step on: how strong it is here, and which way it blows.
  waft(h, P, S) {
    const up = list(P.up), to = S ? S.dir : [0, 1, 0], D = metres(up, to), off = !S && this.t < this.popAt || !this.next || this.phase !== 'air';
    const want = off ? 0 : JET.max * Math.sqrt(clamp((D - JET.calm[S ? S.kind : 'home']) / JET.fade, 0, 1));
    const fast = P.over > 35 && (P.airV || P.speed) > 52, k = this.breeze, b = this.blow;   // never under a plane that is still slow or low
    this.breeze += clamp(want - k, -h * 6, fast ? h * JET.swell : 0); if (this.breeze > 0) this.blow = toward(up, to);
    // The river takes her along at once: with a wind that only blows from behind, her wings would lose their speed for half a minute first.
    const d = this.blow.map((x, i) => (x * this.breeze - b[i] * k) * 0.92); if (d[0] || d[1] || d[2]) { const v = P.body.linvel(); P.body.setLinvel({ x: v.x + d[0], y: v.y + d[1], z: v.z + d[2] }, true); }
  }
  onGround(h, P) { this.breeze = 0; super.onGround(h, P); }
  get rings() { return this.stops ? KITES.map(k => this.stops[k.i]) : KITES.map(() => 'open'); }
  set rings(v) {}
  get along() { return clamp(this.turned / 360, 0, 1); }   // share of the lap flown
  // The sun's height (degrees) where a good lap is after a share x of the way, for the ribbon's day and night.
  sunAlong(x) {
    const e = x * 360, i = STOPS.findIndex(s => s.east > e), b = i < 0 ? { east: 360, lat: HOME_[0] } : STOPS[i], a = i === 0 ? { east: 0, lat: HOME_[0] } : STOPS[(i < 0 ? STOPS.length : i) - 1];
    return sunElevation(a.lat + (b.lat - a.lat) * (e - a.east) / (b.east - a.east), HOME_[1] + e, tOfClock(355, this.startHour) + x * 645);
  }
  // The air gauge for the climb: this engine gasps at 250 m and coughs at 350 m.
  get air() { return this.phase === 'air' && (this.next === 6 || this.t < this.popAt + 3) ? AIR : null; }

  // From the climb on, the notes speak about the thin air themselves (main.js holds back its own warning).
  get talksThin() { return this.next >= 6 && this.phase === 'air'; }

  remember(P, alt) { this.save(P, { next: this.next, stops: this.stops.slice(), turned: this.turned }, alt); }

  // The next stop: a kite is caught by flying into it, the lamps by passing low, the balloon by getting up there.
  fly(h, P) {
    const S = STOPS[this.next]; this.waft(h, P, S); if (!S) return;
    const p = list(P.p), dx = [p[0] - S.c[0], p[1] - S.c[1], p[2] - S.c[2]], dist = Math.hypot(...dx);
    if (S.kind === 'kite') { if (dist < 17) return this.reach(P, S, true); }
    else if (S.kind === 'balloon') { if (dist < 34 || (P.alt > S.alt - 14 && metres(list(P.up), S.dir) < 300)) { this.popAt = this.t + POP + 0.7; return this.reach(P, S, true); } }   // seen from the front, before it bursts
    else if (within(P, LAMPS, 25) && P.alt - DECK_TOP < 48) return this.reach(P, S, true);
    // Flown past it and well on the way: it stays behind.
    if (dist > 160 && dist < 2500) { const on = dot(dx, S.way); if (on > (S.kind === 'kite' ? 520 : 260) && dot(list(P.v), S.way) > 0) this.reach(P, S, false); }
  }
  reach(P, S, ok) {
    this.stops[S.i] = ok ? 'hit' : 'miss'; this.next = S.i + 1; this.aimAlt = null;
    if (S.kind !== 'lamps') this.emit('ring', { i: S.kind === 'kite' ? KITES.indexOf(S) : 5, stop: S.i, ok, hoop: { lat: S.lat, lon: S.lon, alt: S.alt } });
    if (ok && GOT[S.i]) this.tell(GOT[S.i]);
    if (S.kind === 'lamps' ? ok : S.i === 1 || S.i === 4 || S.i === 5) this.remember(P, Math.max(30, heightDir(...list(P.up)) + 30));
  }
  // How far round the Earth (degrees, east is +; not near the poles, where a small circle would count as a lap), and the sun.
  watch(P) {
    const [lat, lon] = geoOfDir(P.up.x, P.up.y, P.up.z);
    if (this.prevLon != null && Math.abs(lat) < 62) { let d = lon - this.prevLon; if (d > 180) d -= 360; if (d < -180) d += 360; this.turned += d; }
    this.prevLon = lon; this.timeAt(lat, lon);
    const S = STOPS[this.next]; this.left = S ? metres(list(P.up), S.dir) : metres(list(P.up), [0, 1, 0]);
  }
  ready() { return Math.abs(this.turned) > 300; }
  landed(st, P) {
    if (st === LAMPS) { if (STOPS[this.next]?.kind === 'lamps') this.reach(P, STOPS[3], true); }
    else this.say({ note: { es: '¿Ya en casa? La vuelta es entera: despegá y seguí al este.', en: 'Home already? A lap goes all the way round: take off, and on to the east.' } });
  }
  parked(P) { this.fill(P); }

  // The way in the sky (way.js): from stop to stop, and home. Between them easy flying goes fast: there is a whole Earth to get round.
  goalNow(P) {
    // Home over the Andes first (cruise), then down.
    if (this.phase !== 'air') return null; const S = STOPS[this.next]; if (!S) return this.homeLn ||= { ...homeLane(), cruise: 215 }; const g = this.gateOf(S), D = this.left; g.alt = S.cruise ? S.alt + (S.cruise - S.alt) * smooth(330, S.kind === 'lamps' ? 1500 : 3000, D) : S.alt; return g;
  }
  goalAfter() { return null; }
  gateOf(S) { return (this.gates ||= [])[S.i] ||= { c: S.dir, n: S.way, alt: S.alt, r: S.kind === 'lamps' ? 22 : S.kind === 'kite' ? 15 : 30, line: 0.3, easier: 1, bare: true, lead: true }; }
  get helps() { const S = STOPS[this.next], far = this.left > (S ? 560 : 2100); return S?.kind === 'balloon' ? { top: 352, cruise: 200 } : far ? { cruise: 262 } : null; }
  asks(P, W, easy) { if (this.next === 6 && this.left < 2600 && P.alt < 300 && !(this.wish?.y > 0.3)) return easy && this.left > 1300 ? undefined : { act: 'up', text: CLIMB }; }

  target(P = this.P) {
    if (this.phase !== 'air' || !P) return null;
    const S = STOPS[this.next];
    if (!S) {   // home; but until the balloon bursts the marker stays on it, as long as it is still ahead
      if (this.t >= this.popAt) return this.homeward(P);
      const B = STOPS[6], b = B.c.map((c, i) => c - list(P.p)[i]);
      return this.leadTo(P, dot(b, list(P.v)) > 0 && Math.hypot(...b) > 60 ? B.dir : [0, 1, 0], B.alt);
    }
    const D = this.left, alt = S.cruise ? S.alt + (S.cruise - S.alt) * smooth(330, S.kind === 'lamps' ? 1500 : 3000, D) : S.alt;
    return this.leadTo(P, S.dir, alt, { clear: S.kind === 'lamps' && D < 500 ? 12 : 45, look: 900 + this.breeze * 14 });
  }

  finish(P) {
    const kites = this.rings.filter(r => r === 'hit').length;
    this.result = { done: true, clean: kites === KITES.length && this.stalls === 0, ace: this.t < LAP_SECONDS, kites, total: KITES.length, stalls: this.stalls, top: Math.round(this.top), fuel: P.fuel,
      descent: this.touch ? this.touch.descent : 0, time: this.t, best: { time: Math.round(this.t) }, rule: { time: 'min' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const t = minutes(d.time); return tr({ es: `${d.kites} de ${d.total} barriletes · la vuelta a la Tierra en ${t} · lo más alto: ${d.top} m`, en: `Kites ${d.kites} of ${d.total} · once round the Earth in ${t} · highest ${d.top} m` }); }

  // The test pilot: follows the marker, slows down for the strip, flares and stops.
  autopilot(P, m) {
    if (m.phase === 'ground' || m.phase === 'rollout') return roll(P, m);
    const T = m.target(P), home = m.next >= STOPS.length;
    if (home && m.joined) return glideIn(P, T, 116);
    const a = steerTo(P, T, { bank: 55, down: 9 }), climb = Math.hypot(...T) - R - P.alt > 15;
    return { ...a, throttle: home && P.alt < 200 ? 0.6 : climb ? 1 : 0.9 };
  }
}
export const AIR = { max: 500, marks: [{ alt: 250, es: 'jadea', en: 'gasps', cls: 'warn' }, { alt: 350, es: 'tose', en: 'coughs', cls: 'bad' }] };

// ---------- Free flight ----------
// No goals and no stamps: any gentle landing on dry land is fine. Now and then an idea.
const IDEAS = [
  { es: '¿Podés aterrizar en el hielo de la Antártida?', en: 'Can you land on the ice of Antarctica?' },
  { es: 'Probá un rulo: bajá para tomar velocidad, y tirá para arriba sin soltar.', en: 'Try a loop: dive for speed, then pull up and keep pulling.', ace: true },
  { es: '¿Encontrás el río más largo? Seguilo hasta el mar.', en: 'Can you find the longest river? Follow it to the sea.' },
  { es: 'Volá al oeste, detrás del sol. ¿Lo alcanzás?', en: 'Fly west, after the sun. Can you catch it?' },
  { es: 'Justo del otro lado de la Tierra flota una pista con luces. ¿Llegás?', en: 'Right on the other side of the Earth floats a strip with lamps. Can you get there?' },
].map(note => ({ note }));
const JET_IDEAS = [
  { es: 'El jet es todo tuyo. ¿Qué tan rápido va, bajito sobre el mar?', en: 'The jet is all yours. How fast can she go, low over the sea?' },
  { es: 'Subí hasta que se apague el fuego, y encendelo de nuevo más abajo.', en: 'Climb until the fire goes out, and light it again further down.' },
  { es: 'Seguí los Andes hacia el norte. ¿Dónde empieza la nieve?', en: 'Follow the Andes north. Where does the snow begin?' },
  { es: '¿Das la vuelta a la Tierra con un solo tanque?', en: 'Can you fly round the whole Earth on one tank?' },
  { es: 'Volá al oeste, detrás del sol: ¡en un jet lo hacés salir de nuevo!', en: 'Fly west, after the sun: in a jet you can make it rise again!' },
].map(note => ({ note }));
export class FreeFlight extends Flight {
  constructor(vehicle) {
    const jet = vehicle === 'jet';
    super({ title: jet ? { es: 'Vuelo libre · el jet', en: 'Free flight · the jet' } : { es: 'Vuelo libre · la hélice', en: 'Free flight · the racer' }, vehicle, startHour: 9, free: true, strips: [HOME, LAMPS], spawn: jet ? -45 : M1.spawnS, soft: 3.5 });
    this.ideas = jet ? JET_IDEAS : IDEAS; this.things = null; this.route = null; this.clocks = true; this.air = jet ? AIR_JET : null; this.reset();
  }
  reset(keep) { super.reset(keep); this.idea = 0; this.ideaT = -99; this.burning = null; }
  watch(P) {
    this.timeAt(...geoOfDir(P.up.x, P.up.y, P.up.z));
    if (this.t - this.ideaT > (this.idea ? 75 : 0) && this.idea < this.ideas.length) { this.ideaT = this.t; const I = this.ideas[this.idea++]; if (!I.note.ace || this.mode !== 'easy') this.say(I); }
  }
  landed() {}
  parked(P) { this.fill(P); }
  goalNow() { return null; }   // nobody says where to: that is the point of it
  asks() { return null; }
  get helps() { return this.P?.cfg.jet ? { top: JETPLANE.outAlt + 300 } : { top: 440 }; }
  // The jet's fire goes out up high here too, and lights again further down, as often as you like.
  fly(h, P) {
    if (!P.cfg.jet) return;
    if (P.lit !== this.burning) {
      const first = this.burning == null; this.burning = P.lit; if (first) return; this.emit(P.lit ? 'relit' : 'flameout', { peak: P.alt });
    }
    if (P.relight && P.relight !== 'ok') { this.emit('spark', { why: P.relight }); }
  }
  get relight() { const P = this.P; return !this.over && this.phase === 'air' && P?.cfg.jet && !P.lit && !P.starter && P.fuel > 0 ? { ready: P.rho >= CATCH && P.speed >= 60, slow: P.speed < 60 } : null; }
}
export const CATCH = airDensity(JETPLANE.catchAlt);   // thinner air than this does not take a spark
export const AIR_JET = { max: 1000 * THICK, marks: [{ alt: JETPLANE.outAlt, es: 'se apaga', en: 'fire goes out', cls: 'bad' }, { alt: JETPLANE.catchAlt, es: 'vuelve a encender', en: 'lights again below', cls: 'good' }], space: true };
