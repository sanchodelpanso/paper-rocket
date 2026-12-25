// The bonus "Hello, Mum!" (its id is still that of the older flight to Barcelona). By chance Tomi's mother is in London on the day he lands there, and Arthur lends him his little propeller plane: a show for her over the Thames.
//   hello: along the river front to where she stands, before the Tower, and rock the wings, so that she looks up · call: she rings · roll, loop: passing in front of her, over the water, to and fro · bridge: up the river, through the open Tower Bridge · home: past Big Ben, round and onto Arthur's strip, where she has run to
// Easy flying: from the call to the end of the loops the flight itself flies to and fro along the river front, as at a real air show, and then out and round onto the line of the bridge, while Arthur tells of it (`auto`, `steer`); the last 500 m are the player's. Time runs slowly until the key goes down, and then holding it is all: the plane goes round as long as it is held. Who lets go too soon comes out level, and may try again.
// Pilot and ace fly every trick with their own stick, from a calm circle in front of her. What counts is the same for all: has the plane really gone round? (stunts.js)
import { LONDON, R, Trip, WATER, ahead, at, clamp, cross, dot, glideIn, kmh, list, metres, minutes, onStrip, placeOn, roll, smooth, steerTo, unit } from './trip.js';
import { lane } from '../guide.js';
import { laneOf } from '../planeFlight.js';
import { Stunt } from '../stunts.js';
import { byId, dirAt } from '../../sim/places.js';
import { tr } from '../../story/lang.js';

const CITY = byId('london'), inCity = (u, v) => dirAt(CITY, u, v), own = d => onStrip({ up: { x: d[0], y: d[1], z: d[2] } }, LONDON);
// Where she stands: on the quay before the Tower, looking out over the water (u, v: metres in London as it is built, sim/places/euwest.js).
export const spotIn = inCity, MUM = { u: -75.6, v: -52, dir: inCity(-75.6, -52) }, AT = own(MUM.dir);
export const RING = { x: AT.x, w: AT.w + 75 + 170, r: 170, alt: 100 };   // the circle of the show, in the strip's own metres: past her at 75 m, out over the sea and back, whichever way round she is flying already (`side1`)
const PASS = AT.w + 88, passes = s => lane({ at: placeOn(LONDON, AT.x + s * 170, PASS), way: LONDON.along.map(v => v * s), air: true, half: 8, room: 60, join: 340, slope: 0.001, top: RING.alt - 1.6, cruise: RING.alt, rad: 88 });   // the show line of easy flying: 88 m before her, to the east (1) and back (-1), with tight turns
const FRONT = { c: placeOn(LONDON, AT.x, AT.w + 75), n: LONDON.along, alt: 44 };
export const BRIDGE = { c: inCity(22, -83), n: unit([0, 1, 2].map(i => inCity(16.6, -59)[i] - inCity(27.4, -107)[i])), alt: 13.8, side: 15, top: 32 };   // between the towers, under the footbridge, over the two halves of the road that stand open
const EAST = { x: AT.x + 340, w: AT.w + 195 }, OUT = { c: placeOn(LONDON, EAST.x, EAST.w), n: LONDON.along, alt: 84 };   // out to the east first and away from the bank, so that one wide turn to the left leads onto the line of the bridge
// Out to the left again, between the Tower and the Houses of Parliament. In easy flying she pulls up and round there by herself, steeper than a child can: nobody ends up inside a tower.
const west = (u, v, alt) => ({ c: inCity(u, v), n: unit([0, 1, 2].map(i => inCity(u - 40, v + 24)[i] - inCity(u + 40, v - 24)[i])), alt }), BEN = west(-84, 42, 40), PULL = west(-68, 12, 52);
export const TRICKS = ['hello', 'roll', 'loop', 'bridge'], MOST = { roll: 3, loop: 2 }, TWO = 2;   // how often she may go round in one go
const SHOW = ['call', 'roll', 'loop'], NEAR = 560, SEEN = 1300;   // m from her: where a trick may begin, and how far off she still sees it

const BEATS = [
  { id: 'up', gap: 0, tell: 'bcup', when: m => m.phase === 'ground' && !m.flown },
  { id: 'where', gap: 1, tell: 'bcgo', when: m => m.stage === 'hello' && m.t > 3 },
  { id: 'bridge', gap: 0.6, tell: 'bcgate', when: m => m.stage === 'bridge' && m.phase === 'air' && !m.auto },
];
const HELLO = { cruise: 140 }, ROCKS = { rock: true, cruise: 150 }, ROUND = { cruise: 162 }, LOW = { cruise: 126, low: 4 };
const T = {
  rock: { es: 'Saludá con las alas', en: 'Rock your wings' }, roll: { es: 'Mantené: ¡tirabuzón!', en: 'Hold: a roll!' }, loop: { es: 'Mantené: ¡looping!', en: 'Hold: a loop!' }, hold: { es: '¡No sueltes!', en: 'Keep holding!' }, more: { es: '¡Otra más! No sueltes', en: 'One more! Keep holding' }, free: { es: '¡Soltá!', en: 'Let go!' },
  yours: { es: '¡Ahora vos! Por el medio', en: 'Now you! Through the middle' }, back: { es: 'Damos la vuelta, ¡otra pasada!', en: 'Turning round for the next pass' },
  fast: { es: '¡Más rápido!', en: 'Faster first!' }, high: { es: 'Más alto primero', en: 'Higher first' },
};

export class Hello extends Trip {
  constructor() {
    super({ title: { es: '¡Hola, mamá!', en: 'Hello, Mum!' }, vehicle: 'racer', tune: null, who: 'arthur', soft: 3, startHour: 6.6, from: LONDON, goal: LONDON, cruise: 60, sink: 1e9, final: { s: -10, deg: 5, join: 560, in: 10 }, beats: BEATS });
    this.things = 'Tricks'; this.how = {}; this.nameless = true;
    this.route = [{ name: 'The airfield', kind: 'home', x: 0 }, ...['Mum', 'A roll', 'A loop', 'Tower Bridge'].map((name, i) => ({ name, kind: 'gate', x: 0.2 + i * 0.18, ring: i })), { name: 'The airfield', kind: 'home', x: 1 }]; this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null; super.reset(keep); this.stage = cp?.stage || 'hello'; this.done = { ...cp?.done || {} }; this.tries = { ...cp?.tries || {} }; this.stunt = new Stunt(); this.ask2(this.stage);
    this.swings = []; this.rocking = false; this.calling = 0; this.side1 = 0; this.auto = this.going = false; this.cameT = this.hugT = null; this.sideB = null; this.waitT = this.passes = 0; this.cheerAt = -99; this.run = 1; this.outT = this.askedT = 0; this.yoursT = null; this.day = cp?.day ?? 0;
  }
  start(P) { super.start(P); if (this.stage === 'rock') this.stage = 'hello'; }
  // The hour at home: four hours later in London. A real minute is an hour here, and December days are short there: the clock waits, or Mum would stand in the dark.
  get hour() { return this.startHour + (this.day || 0) / 60; }
  pace() { const h = this.hour; return h < 9.6 ? 1 : h < 10.2 ? 0.3 : 0.02; }
  tick(h, P) { super.tick(h, P); if (!this.over) this.day += h * this.pace(); }
  mark(P) { this.save(P, { stage: this.stage, day: this.day, done: { ...this.done }, tries: { ...this.tries } }, 60); }
  get rings() { return this.done ? TRICKS.map(k => (this.done[k] == null ? 'open' : this.done[k] ? 'hit' : 'miss')) : []; } set rings(_) {}   // filled in by what he has shown
  get count() { return this.rings.filter(r => r === 'hit').length; }
  get led() { return this.mode === 'easy' || this.testLed; }   // the flight itself flies between the tricks
  get along() { return this.phase === 'ground' && !this.flown ? 0 : this.over && this.result ? 1 : this.stage === 'home' ? 0.8 + 0.18 * clamp(1 - this.left / 1500, 0, 1) : 0.08 + 0.18 * this.rings.filter(r => r !== 'open').length; }
  watch(P) { super.watch(P); this.homing = this.stage === 'home' && this.flown; }
  ready() { return this.stage === 'home'; }
  ask2(kind) { this.stunt.reset(kind === 'roll' || kind === 'loop' ? kind : null); }

  // ---------- The show ----------
  // How far he is through what is asked for now (0 … 1), for the ring round its sign.
  get part() { return this.stage === 'hello' ? this.swings.length / 4 : this.stage === 'roll' || this.stage === 'loop' ? this.stunt.k : 0; }
  onto(stage, P) { this.stage = stage; this.askedT = this.t; this.ask2(stage); this.auto = this.going = false; this.waitT = 0; this.aimAlt = null; this.joined = false; this.out = stage === 'bridge'; this.run = -Math.sign(dot(list(P.fwd), LONDON.along)) || 1; this.mark(P); this.emit('stage', stage); }
  trick(kind, n, P) { this.done[kind] = n; if (n) { this.cheerAt = this.t; this.help(-0.2); } this.emit('trick', { kind, n }); }
  fly(h, P) {
    if (this.stage === 'hello') this.greet(h, P);
    if (SHOW.includes(this.stage)) { if (this.led) this.auto = true; this.clear2 = this.stage !== 'call' && this.freeAhead(P) && metres(list(P.up), MUM.dir) < NEAR; this.waitT = this.clear2 || this.going ? this.waitT + h : 0; }
    if (this.stage === 'call' && this.calling && this.t > this.calling) this.hungUp(P);
    if (this.stage === 'roll' || this.stage === 'loop') this.turn(h, P);
    if (this.stage === 'bridge') { if (this.out) { const q = onStrip(P, LONDON); this.out = !(q.x > EAST.x - 20 && dot(list(P.fwd), LONDON.along) > (this.auto ? 0.9 : 0.2)); if (this.led) this.auto = true; } else if (this.auto) { const W = this.skyWay; if (W?.on && W.total < 500 && Math.abs(P.bank) < 20 || !W || this.t - this.outT > 40) this.auto = false; } if (this.out) this.outT = this.t; else if (!this.auto) this.yoursT ??= this.t; this.through(P); }
  }
  // Near her, and flying level: now the wings. Four times over, left and right.
  greet(h, P) {
    const far = metres(list(P.up), MUM.dir); if (this.rocking && far > 460) { this.rocking = false; this.swings = []; this.emit('rock', -1); }   // flown past her: once more round
    if (!this.rocking) { if (far < 300 && Math.abs(P.bank) < 26 && P.over > 18 && Math.abs(dot(list(P.fwd), LONDON.along)) > 0.5) { this.rocking = true; this.swings = []; this.rockT = this.t; this.tell('bcsee'); this.emit('rock', 0); } return; }
    const s = P.bank > 20 ? 1 : P.bank < -20 ? -1 : 0, L = this.swings; if (L.length && this.t - this.rockT > 5) { L.length = 0; this.emit('rock', 0); }
    if (s && s !== L.at(-1)) { L.push(s); this.rockT = this.t; this.emit('rock', L.length); if (L.length >= 4) { this.rocking = false; this.trick('hello', 1, P); this.onto('call', P); this.calling = this.view ? 0 : this.t + 10; if (this.view) this.emit('call', { id: 'bcair', done: () => this.stage === 'call' && !this.over && this.hungUp(this.P) }); } }
  }
  hungUp(P) { this.calling = 0; this.onto('roll', P); }
  // Which way round the circle: as she comes. A trick begins while she flies along the river front, not straight at the towers and not away from Mum: so everybody sees it from the side, and the camera has the city behind it.
  round(P) { const q = onStrip(P, LONDON), f = list(P.fwd), x = q.x - RING.x, w = q.w - RING.w; return this.side1 ||= x * dot(f, LONDON.right) - w * dot(f, LONDON.along) > 0 ? 1 : -1; }
  freeAhead(P) { const f = list(P.fwd), q = onStrip(P, LONDON); if (this.auto) { const s = this.run, x = (q.x - AT.x) * s; return x > -230 && x < 90 && Math.abs(q.w - PASS) < 45 && dot(f, LONDON.along) * s > 0.97 && Math.abs(P.bank) < 34; } return dot(f, LONDON.right) > -0.3 || q.x > 400; }
  // A roll or a loop: as often as he likes to go on (up to MOST), and it is over when she flies straight again.
  turn(h, P) {
    const S = this.stunt, kind = this.stage, near = metres(list(P.up), MUM.dir) < SEEN; if (!near && !this.going && !S.rounds) return void this.ask2(kind); if (this.auto && !this.going && !S.rounds) { if (this.peak > 0.12) this.tooSoon(kind); this.peak = 0; return void this.ask2(kind); }   /* the turns she flies between the tricks are none */ const was = S.rounds, k0 = S.k; S.feel(h, P);
    if (S.rounds > was) { this.cheerAt = this.t; this.emit('round', { kind, n: S.rounds }); }
    this.peak = S.k ? Math.max(this.peak || 0, S.k) : this.peak || 0;
    if (S.rounds && S.still > 0.35 && !this.going) { const n = S.rounds; this.trick(kind, n, P); this.tell(kind === 'roll' ? 'bcroll' : 'bcloop'); this.onto(kind === 'roll' ? 'loop' : 'bridge', P); this.peak = 0; }
    else if (!S.rounds && k0 && !S.k) { if (this.peak > 0.12) this.tooSoon(kind); this.peak = 0; }
  }
  tooSoon(kind) { this.tries[kind] = (this.tries[kind] || 0) + 1; this.emit('early', kind); if (!this.said.has('try')) { this.said.add('try'); this.tell('bctry'); } }
  // The stick while she is flown by the flight. wish: what the keys say. First the wings come level (and before a roll the nose a little up: she loses height while she lies on her side), then round she goes.
  steer(P, wish) {
    const kind = this.stage, S = this.stunt, tricks = kind === 'roll' || kind === 'loop', down = tricks && (kind === 'roll' ? Math.abs(wish.x) > 0.4 : wish.y > 0.4), full = { throttle: 1, boost: P.fuel > 0.3, yaw: 0 }, gamma = Math.asin(clamp(P.vRad / Math.max(P.speed, 20), -1, 1)) * 57.3;
    if (!this.going && down && !S.rounds && this.clear2 && this.waitT > 0.3) { this.going = true; this.set = 0; this.side = Math.sign(wish.x) || 1; this.from = { p: list(P.p), f: list(P.fwd), up: list(P.up), t: this.t }; this.emit('go', kind); }
    if (this.going && this.set != null) {
      const climb = kind === 'roll' ? 13 : 2; if (down && this.t - this.from.t < 1.6 && (Math.abs(P.bank) > 12 || gamma < climb - 2)) return { ...full, pitch: clamp((climb + 3 - gamma) * 0.09, -0.2, 0.8), roll: clamp(P.bank * 0.07 - (P.rollRate || 0) * 0.02, -1, 1) };
      this.set = null; this.from.p = list(P.p); this.from.f = list(P.fwd); if (!down) this.going = false;
    }
    if (this.going) {
      const last = S.rounds >= MOST[kind] || S.rounds > 0 && S.k < 0.1 && P.alt < 52, on = down && !last;
      if (kind === 'roll' ? on || S.k > (S.rounds ? 0.18 : 0.42) && S.k < 0.93 : on || S.k > (S.rounds ? 0.1 : 0.24)) return kind === 'roll' ? { ...full, pitch: clamp((1 - gamma) * 0.07 * Math.cos(P.roll360 / 57.3), -0.6, 0.6), roll: this.side } : { ...full, pitch: 1, roll: 0 };
      if (S.k < 0.06 || Math.abs(P.roll360) < 14 && Math.abs(P.pitchDeg) < 20) this.going = false; return { ...full, pitch: 0, roll: 0 };
    }
    const { x } = onStrip(P, LONDON), show = SHOW.includes(kind); if (show && (x - AT.x) * this.run > 170) this.run = -this.run;   // past her: round, and back again
    const pts = this.skyWay?.pts, q = pts?.find(p => p.d >= P.speed * 1.45) || pts?.at(-1), v = show ? this.skyWay?.on ? 172 : 152 : 134, pull = kind === 'home'; if (!q) return { throttle: 0.7, boost: false, yaw: 0, pitch: 0, roll: clamp(P.bank * 0.05, -1, 1) };
    return { throttle: pull ? 1 : clamp((v - kmh(P)) * 0.04 + 0.7, 0, 1), boost: pull, yaw: 0, ...steerTo(P, at(q.u, pull ? PULL.alt : q.alt), { bank: show || pull ? 64 : 56, up: pull ? 11 : 9, down: 7 }) };
  }
  // While the key is waited for, time runs slowly: enough to read three words and find the key.
  get slow() { return this.auto && this.clear2 && !this.going && !this.stunt.rounds ? 1 - 0.68 * smooth(0, 0.35, this.waitT) * (1 - smooth(4, 5, this.waitT)) : 1; } set slow(_) {}
  // Up the river: through between the towers, or past them?
  through(P) {
    const p = list(P.p), c = at(BRIDGE.c, BRIDGE.alt), d = p.map((v, i) => v - c[i]), s = dot(d, BRIDGE.n), was = this.sideB; this.sideB = s; if (was == null || was >= 0 || s < 0) return;
    const side = dot(d, unit(cross(BRIDGE.n, BRIDGE.c))), ok = Math.abs(side) < BRIDGE.side && P.alt < BRIDGE.top, wide = Math.abs(side); if (wide > 330 || wide > 90 && ++this.passes < 3) return;   /* far off: that was no try yet, the arrows lead round once more */ this.off = Math.hypot(side, P.alt - BRIDGE.alt); this.trick('bridge', ok ? 1 : 0, P); this.tell(ok ? 'bcthru' : 'bcover'); this.onto('home', P); this.ben = true;
  }

  // ---------- The way in the sky ----------
  goalNow(P) {
    if (this.phase !== 'air' || this.rocking || this.stage === 'done') return null; const G = this.ways ||= {};
    if (this.stage === 'home') { const B = this.led ? PULL : BEN; if (this.ben && (dot(list(P.p).map((v, i) => v - at(B.c, B.alt)[i]), B.n) > 0 || metres(list(P.up), B.c) > 420)) this.ben = false; this.auto = this.led && this.ben; return this.ben ? this.sights.ben : this.runway; }
    if (this.stage === 'bridge') return this.out ? this.sights.out : this.led && this.passes < 1 ? this.sights.line : this.sights.bridge;
    if (this.stage === 'hello') return this.sights.front; if (this.auto) return G['pass' + this.run] ||= passes(this.run);
    const B = RING.r, s = this.round(P); return G['ring' + s] ||= { path: d => [placeOn(LONDON, RING.x + Math.cos(d / B) * B, RING.w + Math.sin(d / B) * B * s), RING.alt], pos: P => { const q = onStrip(P, LONDON); return s * Math.atan2(q.w - RING.w, q.x - RING.x) * B; }, end: 1e6 };   // the calm circle in front of her
  }
  goalAfter() { return this.stage === 'bridge' ? (this.out ? this.sights.bridge : this.sights.ben) : null; }
  get sights() { return (this.sights2 ||= {})[this.led] ||= { front: { ...FRONT, r: 26, line: 0.3, easier: 1 }, bridge: { ...lane({ at: BRIDGE.c, way: BRIDGE.n, air: true, half: 8, room: 70, join: 340, slope: 0.11, top: BRIDGE.alt - 1.6 }), cruise: 80, dive: 0.12, low: 11 }, line: { ...lane({ at: BRIDGE.c, way: BRIDGE.n, air: true, half: 8, room: 70, join: 500, slope: 0.11, top: BRIDGE.alt - 1.6 }), cruise: 72, dive: 0.12, low: 11, rad: 112 }, out: { ...OUT, r: 34, line: 0.2, easier: 1, rad: 100 }, ben: { ...(this.led ? PULL : BEN), r: 26, line: 0.3, easier: 1, low: 26, ...this.led && { rad: 80 } } }; }
  get runway() { return laneOf(LONDON, { join: 560 }); }
  get helps() { return this.rocking ? ROCKS : this.stage === 'hello' ? HELLO : SHOW.includes(this.stage) ? ROUND : this.stage === 'bridge' ? LOW : this.ben ? { cruise: 136 } : null; }
  get plain() { return this.auto || this.rocking; }   // no arrows while she goes round
  asks(P, W, easy) {
    if (this.rocking) return { act: 'rock', text: T.rock, now: true }; const kind = this.stage, S = this.stunt; if (kind === 'bridge' && this.yoursT != null && this.t - this.yoursT < 2.6) return { act: 'path', text: T.yours, now: true }; if (kind !== 'roll' && kind !== 'loop') return; const act = kind === 'roll' ? (this.side < 0 && this.going ? 'left' : 'right') : 'up';
    if (easy) { if (this.going || S.rounds) return S.rounds >= MOST[kind] || S.rounds && !this.going ? { act: 'free', text: T.free, now: true } : { act, text: S.rounds ? T.more : T.hold, now: true }; if (!this.clear2 || this.waitT < 0.15) return this.t - (this.askedT || 0) > 3 ? { act: 'wait', text: T.back } : null; return { act, text: T[kind], now: true }; }
    if (!this.clear2 && !S.k) return; if (S.k > 0.05 && !S.rounds) return { act, text: T.hold, now: true };
    return P.alt < 62 ? { act: 'up', text: T.high } : kmh(P) < 165 ? { act: 'go', text: T.fast, now: true } : { act, text: S.rounds ? T.more : T[kind], now: true };
  }
  // The test child: rocks, holds until it reads "let go", or lets go too soon (how.early times).
  kid(P, now) {
    if (this.button?.ready) this.press(); if (this.rocking) { now.x = this.swings.length ? this.swings.at(-1) : 1; now.y = 0; } if (!this.auto || this.stage === 'call') { if (this.auto) now.x = now.y = 0; return; } const kind = this.stage, S = this.stunt, few = (this.how.early || 0) > (this.tries[kind] || 0) && S.k > 0.1, hold = this.ask?.act !== 'free' && !few && !(S.rounds >= (this.how.once ? 1 : TWO)); now.x = kind === 'roll' && hold ? 1 : 0; now.y = kind === 'loop' && hold ? 1 : 0;
  }

  // ---------- The marker ----------
  // The same way the arrows show, a second and a half ahead.
  target(P = this.P) {
    if (this.phase !== 'air' || !P || this.rocking || this.auto) return null; const W = this.skyWay; if (this.stage === 'home' && (this.joined || W?.on && !this.ben)) { this.joined = true; return this.approach(P, LONDON); }
    const L = clamp(P.speed * 1.7, 60, 130), q = W?.pts?.find(p => p.d >= L) || W?.pts?.at(-1); if (!q) return null; const k = at(q.u, q.alt); k.dist = W.total; return k;
  }

  // ---------- On the ground ----------
  landed() { this.aimAlt = null; this.rocking = false; this.auto = this.going = false; }
  parked(P) { this.fill(P); const again = () => { this.stand(P, LONDON, 1); this.flown = false; this.phase = 'ground'; }; if (this.view) this.emit('jump', again); else again(); if (this.stage === 'call') this.onto('roll', P); this.say({ who: 'arthur', note: { es: '¿Ya volviste? ¡Tu mamá sigue mirando para arriba!', en: 'Back already? Your mum is still looking up!' } }); }
  arrive(P) {
    this.tank = P.fuel; const hug = { button: { text: { es: '¡Abrazala!', en: 'Hug her!' }, icon: 'heart' }, then: () => { this.hugT = this.t; this.emit('hug'); }, for: 2.6 };
    this.visit([{ wait: 0.4 }, { jump: () => { this.stand(P, LONDON, P.fuel); this.cameT = this.t; this.say({ who: 'emi', note: { es: '¡Tomi! ¡Mi Tomi!', en: 'Tomi! My Tomi!' } }); } }, { wait: 2.2 }, hug, { tell: 'bchug' }, ...this.again ? [] : [{ tell: 'bcall' }, { papers: 'bcn', tell: 'bcstamp' }, { tell: 'bcbye' }]], () => this.finish(P));
  }
  best() { return this.hugT != null && this.t - this.hugT > 1.2; }   // the picture for the album
  finish(P) {
    const time = this.t - this.rested, D = this.done, rolls = D.roll || 0, loops = D.loop || 0; this.result = { done: true, clean: !!D.bridge, ace: !!D.bridge && rolls >= TWO && loops >= TWO, rolls, loops, bridge: !!D.bridge, fuel: this.tank, descent: this.touch?.descent || 0, time, best: { rolls, time: Math.round(time) }, rule: { rolls: 'max', time: 'min' } }; this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const t = minutes(d.time); return tr({ es: `Tirabuzones: ${d.rolls} · Loopings: ${d.loops} · ${d.bridge ? '¡Por el medio del puente!' : 'Por afuera del puente'} · ${t}`, en: `Rolls: ${d.rolls} · Loops: ${d.loops} · ${d.bridge ? 'Right through the bridge!' : 'Past the bridge'} · ${t}` }); }

  // The test pilot flies it as a pilot would, with the stick. how: { once: goes round only once, wide: flies past the bridge, hand: does the tricks with his own stick, too }
  autopilot(P, m) {
    if (m.phase === 'ground' || m.phase === 'rollout') return roll(P, m); const H = m.how || {}, kv = v => clamp((v - kmh(P)) * 0.04 + 0.62, 0, 1), S = m.stunt, kind = m.stage; if (m.button?.ready) m.press(); m.testLed = !H.hand;
    const more = S.rounds < (H.once ? 1 : TWO), tricks = kind === 'roll' || kind === 'loop'; if (m.auto || SHOW.includes(kind) && !H.hand) { return m.steer(P, { x: more ? 1 : 0, y: more ? 1 : 0 }); }
    if (m.rocking) { const want = m.swings.length ? -30 * m.swings.at(-1) : 30; return { pitch: steerTo(P, at(ahead(list(P.up), unit(list(P.fwd)), 200), 50)).pitch, roll: clamp((P.bank - want) * 0.06 - (P.rollRate || 0) * 0.012, -1, 1), throttle: kv(155) }; }
    if (tricks && H.hand && more && (m.tricking || m.t > (m.restT ??= m.t + 3) && kmh(P) > 165 && P.alt > 84)) {   // the same with his own stick: wings level, nose a little up, and round
      if (!m.tricking) { m.tricking = true; m.levels = true; } if (m.levels && (Math.abs(P.bank) > 8 || P.vRad < (kind === 'roll' ? 5 : 0))) return { pitch: P.vRad < 6 ? 0.35 : 0, roll: clamp(P.bank * 0.07 - (P.rollRate || 0) * 0.02, -1, 1), throttle: 1 };
      m.levels = false; m.tricking = more; if (!more) m.restT = null; return { roll: more && kind === 'roll' ? 1 : 0, pitch: more && kind === 'loop' ? 1 : 0, throttle: 1 };
    }
    m.tricking = false; const T = m.target(P); if (!T) return { throttle: 0.7, pitch: 0, roll: clamp(P.bank * 0.05, -1, 1) };
    if (kind === 'home' && m.joined) { P.flapCmd = 0; return glideIn(P, T, 108, m.goal); } if (H.wide && kind === 'bridge' && m.skyWay.total < 420) { const q = at(ahead(BRIDGE.c, unit(cross(BRIDGE.n, BRIDGE.c)), -60), 90); T.splice(0, 3, ...q); }
    return { ...steerTo(P, T, { bank: 48, up: 9, down: 8 }), throttle: kv(tricks ? 172 : kind === 'bridge' ? 130 : 145) };
  }
}
export const mission = () => new Hello();
export { R, WATER };
