// Match Day: a mission beside the journey, for everyone who loves Boca. Hook a banner on the beach, fly it once round the stadium so that all four stands can
// read it, then along the pitch with a rain of paper, and home in the last light. Why the stadium stands where it stands: docs/plan/11 Cities and match day.md.
// Rules only, no drawing (view/matchStage.js draws): it also runs in Node (tools/match.mjs). `Flight` (mission2.js) has what all plane missions share.
//
// Field frame, metres: X along the pitch away from the sea, Y across it away from the flat stand (sim/stadium.js). Every plane takes off along -X, 103 m beside it.
import { R, WATER, clamp, smooth, dirOf, dirOfGeo, sOfDir, wOfDir, heightDir } from '../sim/planet.js';
import { STADIUM, topAt } from '../sim/stadium.js';
import { tr } from '../story/lang.js';
import { PRESS, TAP, lane } from './guide.js';
import { homeLane } from './mission1.js';
import { CLOTH, TowedBanner, LINKS, FIRST, TOW } from '../sim/banner.js';
import { Flight, HOME, dot, list, at, metres, minutes, steerTo, roll, toward, glideIn } from './mission2.js';

const C = dirOfGeo(...STADIUM.at), S0 = sOfDir(...C), W0 = wOfDir(...C), MIDY = STADIUM.PITCH[1];
export const fieldOf = P => [S0 - P.s, P.w - W0];
export const fieldDir = (X, Y) => dirOf(S0 - X, W0 + Y);
export const FIELD_UP = heightDir(...C);            // read again in reset(): the town's level ground is set after this file has loaded
// The two poles on the beach, straight ahead after take-off. The rope hangs `rope` metres up between them; the hook under the tail takes it.
export const GATE = { s: 428, w: 0, half: 12, rope: 7.5, max: 17 };
// The four stands in the order in which a right turn from the beach passes them. dir: where each one lies, seen from the pitch.
export const STANDS = [{ name: 'the sea end', dir: [-1, 0] }, { name: 'the long curve', dir: [0, 1] }, { name: 'the city end', dir: [1, 0] }, { name: 'the straight stand', dir: [0, -1] }];
const WIDER = 172;   // the circle the arrows show: wide enough for easy flying, which leans less than the test pilot
export const ROUND = 150, HIGH = 92;                // a good circle, and how high the letters can still be read
export const RAIN = 1.0, THROWN = 21;               // seconds until a tube of paper is empty; how far ahead of the plane the paper comes down
const PASS = [-430, 70];                            // between these the pitch lies ahead
export const ENOUGH = 0.3;                          // this much of a tube on the pitch, and the teams come out
export const BANNER = 'DALE BOCA';

const kmh = P => P.speed * 3.6;
const LOW = { es: 'Bajo, entre los postes', en: 'Low, between the poles' }, READ = { es: 'Más bajo: así lo leen', en: 'Lower, so they can read it' }, DRAG = { es: '¡La cola toca el piso!', en: 'The tail is touching!' }, LIFT = { es: '¡Arriba, con la bandera!', en: 'Up, with the banner!' }, NEARER = { es: 'Más cerca del estadio', en: 'Closer round the stadium' };
const BEATS = [
  { id: 'match', gap: 0, tell: 'match', when: m => m.phase === 'ground' && !m.flown },
  { id: 'low', gap: 1.2, tell: 'rope', when: (m, P) => m.stage === 'hook' && m.phase === 'air' && P.agl > 3 && P.s < GATE.s - 60 },
  { id: 'tube', gap: 1, tell: 'tube', when: m => m.stage === 'run' && !m.wide && !m.tubes },
];
const SLOWER = { cruise: 126 }, GRASS = { rise: 11, low: 7, cruise: 130 }, CALM = { cruise: 142 };   // easy flying (km/h, metres): round the stadium · to the poles on the beach · over the pitch and home

export class MatchDay extends Flight {
  constructor() {
    super({ title: { es: 'Día de partido', en: 'Match Day' }, vehicle: 'racer', startHour: 17.95, beats: BEATS, soft: 3.3, final: { s: 10, deg: 5, join: 900 } });
    this.music = 'match'; this.things = 'Stands'; this.counts = true; this.words = BANNER; this.paint = { id: 'boca', hex: '#1f57b4', trim: '#ffc21a' };
    this.route = [{ name: 'Home', kind: 'home', x: 0 }, { name: 'The banner', kind: 'flag', x: 0.12, state: m => m.stage === 'hook' ? 'open' : 'hit' }, ...STANDS.map((s, i) => ({ name: s.name, kind: 'stand', x: 0.26 + i * 0.11, ring: i })), { name: 'Paper rain', kind: 'paper', x: 0.76, state: m => m.share >= ENOUGH ? 'hit' : 'open' }, { name: 'Home', kind: 'home', x: 1 }];
    this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null; super.reset(keep);
    this.stage = cp ? cp.stage : 'hook';                                  // hook → stands → run → tv (the replay) → home
    this.awake = cp ? cp.awake.slice() : STANDS.map(() => false); this.wokeAt = STANDS.map(() => -99);
    this.tries = cp ? cp.tries : 0; this.dragged = cp ? cp.dragged : 0; this.share = cp ? cp.share : 0; this.tubes = cp ? cp.tubes : 0;
    this.held = false; this.hung = 0; this.wide = false; this.seen = 0; this.wrong = 0; this.sayT = -99; this.log = []; this.rain = null; this.tv = null; this.past = null; this.day = cp ? cp.day : 0; this.late = 0; this.dropT = 0; this.warm = false;
    this.cloth = new TowedBanner(); this.up = heightDir(...C); this.gateUp = heightDir(...dirOf(GATE.s, GATE.w));
    if (this.stage === 'hook') this.layOut();
  }
  get rings() { return (this.awake || STANDS).map(a => a === true ? 'hit' : 'open'); }
  set rings(v) {}
  get count() { return this.awake.filter(Boolean).length; }
  get noTrail() { return this.held; }   // no puffs of smoke in front of the words
  get along() { return this.phase === 'ground' && !this.flown ? 0 : this.stage === 'hook' ? 0.06 : this.stage === 'stands' ? 0.18 + 0.11 * this.count : this.stage === 'run' ? 0.68 : this.stage === 'tv' ? 0.78 : 0.8 + 0.18 * clamp(1 - metres(list(this.P.up), [0, 1, 0]) / 1300, 0, 1); }

  // The day at home. A real minute is an hour here, so the clock waits for a slow flyer: the paper always rains at sunset, and nobody lands in the dark.
  get hour() { return this.startHour + (this.day || 0) / 60; }
  pace() { const h = this.hour; return this.stage === 'tv' || this.stage === 'home' ? (h < 19.2 ? 1 : h < 19.42 ? 0.45 : 0.03) : h < 18.9 ? 1 : h < 19.05 ? 0.4 : 0.02; }

  start(P) {
    super.start(P); P.tow = 0;
    if (this.checkpoint) { const u = P.up, f = P.fwd; this.cloth.trail(this.hookOf(P), { x: -f.x, y: -f.y, z: -f.z }, u, P.v); this.held = true; this.hung = 9; }
  }
  leave() { if (this.P) this.P.tow = 0; super.leave(); }
  remember(P, note) { this.save(P, { stage: this.stage, awake: this.awake.slice(), tries: this.tries, dragged: this.dragged, share: this.share, tubes: this.tubes, day: this.day, note }, 45); }

  // ---------- The banner ----------
  hookOf(P) { const f = P.fwd, u = P.bup; return { x: P.p.x - f.x * 4.2 - u.x * 0.5, y: P.p.y - f.y * 4.2 - u.y * 0.5, z: P.p.z - f.z * 4.2 - u.z * 0.5 }; }
  // On the sand, stretched out from the poles toward the plane that will come.
  layOut() {
    const pts = [], hang = [[0, GATE.rope], [1.3, 5], [2.8, 2.4]];   // the rope hangs down from the poles: metres back, metres over the sand
    for (let i = 0; i <= LINKS; i++) { const [back, over] = hang[i] || [5.2 + (i - FIRST) * TOW.cloth / TOW.clothParts, 0], d = dirOf(GATE.s - back, GATE.w); pts.push(at(d, i < FIRST ? this.gateUp + over : heightDir(...d) + CLOTH.lies)); }
    this.cloth.lay(pts); this.held = false;
  }
  tick(h, P) {
    if (this.over) return; super.tick(h, P); if (this.over && !this.result) return;
    this.day += h * this.pace(); this.late += h * (1 - this.pace());
    const B = this.cloth; if (this.stage !== 'hook') {
      if (this.ticks % 10 === 0) this.floors(P);
      B.step(h, this.hookOf(P), P.up, P.right, P.speed);
    }
    if (this.held) {
      this.hung += h; P.tow = 0.95 * smooth(0, 0.8, this.hung) + 0.25 * B.rub;
      if (B.rub && this.hung > 4.5) {
        this.rubT = (this.rubT || 0) + h; if (this.stage === 'home' && this.rubT > 0.12) this.letGo(P);
        else if (this.stage !== 'home') { this.dragged += h; if (this.t - this.sayT > 5) { this.sayT = this.t; this.emit('drag'); } }
      } else this.rubT = 0;
    } else P.tow = 0;
    if (this.stage === 'run' || this.stage === 'tv') this.record(P);
    if (this.tv) this.playTv(h);
  }
  floors(P) {
    const B = this.cloth; if (this.held && P.agl > 45) { B.floor.fill(-1e3); return; }
    for (let i = 1; i <= LINKS; i++) { const n = B.node(i), r = Math.hypot(n.x, n.y, n.z); B.floor[i] = Math.max(WATER, heightDir(n.x / r, n.y / r, n.z / r)); }
  }
  letGo(P) { this.held = false; P.tow = 0; this.cloth.drop(); this.dropT = this.t; this.aimAlt = null; this.joined = false; this.emit('letgo'); }

  // ---------- Flying ----------
  fly(h, P) {
    const [X, Y] = fieldOf(P); this.cushion(h, P, X, Y);
    if (this.stage === 'hook') this.toHook(h, P); else if (this.stage === 'stands') this.toStands(h, P, X, Y); else if (this.stage === 'run') this.toRain(h, P, X, Y);
  }
  // Nobody flies into the stands: over them the plane rides on a cushion of warm air.
  cushion(h, P, X, Y) {
    if (Math.abs(X) > 110 || Math.abs(Y) > 95) return; let need = -99;
    const [lx, ly] = this.track(P); for (let d = 0; d <= 44; d += 11) need = Math.max(need, topAt(X + lx * d, Y + ly * d)); if (need <= 0.4) return;
    const gap = P.alt - (this.up + need + 6); if (gap > 0) return;
    const a = Math.min(45, -gap * 7) + Math.max(0, -P.vRad) * 2.2, j = P.mass * a * h; P.body.applyImpulse({ x: P.up.x * j, y: P.up.y * j, z: P.up.z * j }, true);
    this.warm = true;
  }
  // The way over the ground in the field's frame, as a unit vector.
  track(P) {
    const d = 4 / Math.max(P.speed, 8), a = [P.p.x + P.v.x * d, P.p.y + P.v.y * d, P.p.z + P.v.z * d], r = Math.hypot(...a), u = a.map(v => v / r), x = -(sOfDir(...u) - P.s), y = wOfDir(...u) - P.w, l = Math.hypot(x, y) || 1; return [x / l, y / l];
  }
  toHook(h, P) {
    const d = P.s - GATE.s; if (this.was != null && this.was < 0 && d >= 0 && d < 40 && Math.abs(P.w) < 160) {
      const up = P.alt - this.gateUp, side = Math.abs(P.w - GATE.w); this.tries++;
      if (side < GATE.half + 1 && up < GATE.max) {
        this.held = true; this.hung = 0; this.cloth.hook(this.hookOf(P), P.speed); this.stage = this.count === 4 ? 'run' : 'stands'; this.aimAlt = null; this.joined = false; this.emit('hooked', { first: this.tries === 1 });
        this.tell('got');
      } else { this.emit('missed'); this.joined = false; this.say(side >= GATE.half + 1 ? { note: { es: '¡Por afuera de los postes! Dale otra vuelta.', en: 'Past the poles! Come round again.' } } : { note: { es: '¡Muy alto para el gancho! Dale otra vuelta.', en: 'Too high for the hook! Come round again.' } }); }
    }
    this.was = d;
    if (this.held && this.stage !== 'hook') this.was = null;
  }
  toStands(h, P, X, Y) {
    const D = Math.hypot(X, Y), i = STANDS.findIndex(s => (X * s.dir[0] + Y * s.dir[1]) / (D || 1) > 0.88); if (this.hung < 4.5) return;   // first the banner has to fly
    if (i >= 0 && !this.awake[i] && D > 45 && D < 330) {
      const ok = P.agl < HIGH && D < 235; this.seen = ok ? this.seen + h : 0; this.wrong = ok ? 0 : this.wrong + h;
      if (this.seen > 0.3) { this.seen = 0; this.wake(i, P); }
    } else this.seen = this.wrong = 0;
  }
  wake(i, P) {
    this.awake[i] = true; this.wokeAt[i] = this.t; this.emit('stand', { i, n: this.count }); this.aimAlt = null;
    if (this.count < 4) { if (this.count === i + 1) this.tell(`stand${i + 1}`); return; }
    this.stage = 'run'; this.wide = false; this.joined = false; this.emit('allup');
    this.tell('all4'); this.remember(P);
  }
  // How much of the tube would land on the pitch if it were opened now (0 … 1).
  shareAt(P) {
    const [X, Y] = fieldOf(P), [lx, ly] = this.track(P), v = Math.sqrt(Math.max(1, P.speed * P.speed - P.vRad * P.vRad)); let n = 0;
    for (let k = 0; k < 10; k++) { const d = THROWN + v * RAIN * (k + 0.5) / 10, x = X + lx * d, y = Y + ly * d - MIDY; n += Math.abs(x) < STADIUM.HX + 1 ? 1 - smooth(STADIUM.HY - 1, STADIUM.HY + 9, Math.abs(y)) : 0; }
    return n / 10;
  }
  // Seconds until the best moment to open it.
  until(P) { const [X] = fieldOf(P), [lx] = this.track(P), v = Math.max(20, P.speed * lx); return (-(THROWN + v * RAIN / 2) - X) / v; }
  get lined() { const P = this.P; if (!P || this.stage !== 'run' || !this.held || this.rain) return false; const [X, Y] = fieldOf(P), [lx] = this.track(P); return X > PASS[0] && X < 10 && lx > 0.8 && Math.abs(Y - MIDY) < 70; }
  // How far left (+) or right (−) of the pitch's middle this way leads, in metres.
  aside(P) { const [X, Y] = fieldOf(P), [lx, ly] = this.track(P); return Y - ly / Math.max(0.3, lx) * X - MIDY; }
  toRain(h, P, X, Y) {
    if (this.mode && !this.wide && X < -400) { this.wide = true; this.joined = false; }
    const r = this.rain; if (r && !r.done) {   // the tube is open: every tenth of a second one tenth of the paper
      r.t += h; while (r.n < 10 && r.t >= RAIN * (r.n + 0.5) / 10) { const [lx, ly] = this.track(P), x = X + lx * THROWN, y = Y + ly * THROWN - MIDY; r.n++; if (Math.abs(x) < STADIUM.HX + 1) r.on += 1 - smooth(STADIUM.HY - 1, STADIUM.HY + 9, Math.abs(y)); }
      if (r.n === 10) { r.done = true; r.share = r.on / 10; }
    }
    if (X > PASS[1] && this.passX != null && this.passX <= PASS[1]) {
      if (r?.done && r.share >= ENOUGH) { this.share = Math.max(this.share, r.share); return this.scored(P); }
      if (this.wide && this.track(P)[0] > 0.6) { this.say({ note: r ? { es: '¡Casi! Cayó al lado. Tenés otro tubo: otra vuelta.', en: 'So close! It fell beside the pitch. There is another tube: round again.' } : { es: '¡Te pasaste! Otra vuelta.', en: 'You flew past! Round again.' } }); this.wide = false; this.joined = false; this.aimAlt = null; }
      this.rain = null;
    }
    this.passX = X;
  }
  // The big round button: the paper over the pitch, the banner over the field at home (ui/hud.js). press(): Space, the button or a gamepad's A.
  get button() {
    const P = this.P; if (!P || this.over || this.phase !== 'air') return null;
    if (this.stage === 'run' && this.lined) { const t = this.until(P), off = this.aside(P); if (Math.abs(off) > STADIUM.HY + 3 && t < 3.4) return { text: tr(off > 0 ? { es: '¡Derecha!', en: 'Right!' } : { es: '¡Izquierda!', en: 'Left!' }), small: tr({ es: 'sobre la cancha', en: 'over the pitch' }), icon: 'paper' }; return t > 3.4 ? { text: tr({ es: 'Esperá', en: 'Wait' }), small: tr({ es: 'ya viene la cuenta', en: 'for the count' }), icon: 'paper' } : t > 0.42 ? { text: String(Math.min(3, Math.ceil((t - 0.2) / 0.75))), small: tr({ es: 'atención …', en: 'ready …' }), icon: 'paper', beat: true } : { text: tr({ es: '¡Ahora!', en: 'Now!' }), small: tr(this.byTouch ? TAP : PRESS), icon: 'paper', ready: true }; }
    if (this.stage === 'home' && this.held && (this.overField(P) || P.v.y > 4 && metres(list(P.up), [0, 1, 0]) < 620)) { const over = this.overField(P); return { text: tr(over ? { es: '¡Soltala!', en: 'Let go!' } : { es: 'Esperá', en: 'Wait' }), small: over ? tr(this.byTouch ? TAP : PRESS) : tr({ es: 'hasta el campo', en: 'for the field' }), icon: 'flag', ready: over }; }
    return null;
  }
  // (home is where +y points, so v.y > 0 above means: on the way there)
  overField(P) { return P.s > -330 && P.s < 330 && Math.abs(P.w) < 90; }
  press() {
    const P = this.P; if (!P || this.over) return false; if (this.tv) { this.tv.t = 1e3; return true; } if (this.phase !== 'air') return false;
    if (this.stage === 'run' && this.lined) { this.tubes++; this.rain = { t: 0, n: 0, on: 0, done: false, at: this.t, guess: this.shareAt(P) }; this.emit('rain'); return true; }
    if (this.stage === 'home' && this.held) { this.letGo(P); return true; }
    return this.stage === 'run' || this.stage === 'home';   // Space does not brake in the air here
  }

  // Where the camera stands while the banner is out: behind and to the outside, so that the stadium, the cloth and the plane are in one picture (view/chase.js). aspect: of the picture.
  towCam(aspect) {
    const P = this.P; if (!P || !this.held || this.hung < 0.3 || P.contact?.wheel) return null; const [X, Y] = fieldOf(P), [lx, ly] = this.track(P), to = Y * lx - X * ly, tall = aspect < 1; if (Math.abs(to) > 45) this.sideOf = to > 0 ? 1 : -1; const s = this.sideOf || 1;
    if (this.stage === 'stands' || this.stage === 'run' && !this.wide) return { yaw: s * (tall ? 0.3 : 0.64), dist: tall ? 74 : 55, lift: 18 };
    if (this.stage === 'run') return { yaw: 0.2, dist: tall ? 70 : 52, lift: 17 };
    return { yaw: 0.26, dist: tall ? 66 : 50, lift: 12 };
  }

  // ---------- The replay ----------
  // The last seconds are written down 40 times a second; after a good pass they are shown again from the stadium, slower, while the plane flies on by itself.
  record(P) {
    if (this.stage === 'tv' || this.ticks % 3) return; const L = this.log, r = this.rain;
    L.push({ t: this.t, X: fieldOf(P)[0], p: { ...P.p }, q: { ...P.q }, v: { ...P.v }, up: { ...P.up }, fwd: { ...P.fwd }, bup: { ...P.bup }, right: { ...P.right }, speed: P.speed, cloth: this.cloth.x.slice(), rain: r && !r.done && r.t < RAIN ? r.t : -1 }); if (L.length > 420) L.splice(0, 60);
  }
  scored(P) {
    const L = this.log, from = x => { const i = Math.max(0, L.findIndex(e => e.X > x && this.t - e.t < 9)); return { i, t0: L[i].t }; }; this.stage = 'tv';
    // Two shots: from the grass as it comes, then from the side as it passes over the crowd.
    this.tv = { t: -0.35, shot: 0, shots: [{ ...from(-120), t1: L[from(-4).i].t, rate: 0.62 }, { ...from(-66), t1: L.at(-1).t, rate: 0.58 }] };
    this.hands = true; this.emit('goal', { share: this.share });
    this.tell('goal');
  }
  playTv(h) {
    const V = this.tv, L = this.log; V.t += h; let S = V.shots[V.shot], t = S.t0 + Math.max(0, V.t - (V.from || 0)) * S.rate; if (t >= S.t1 && V.t < 900 && V.shot + 1 < V.shots.length) { V.from = V.t; S = V.shots[++V.shot]; t = S.t0; }
    if (t >= S.t1) { this.tv = null; this.past = null; this.hands = false; this.stage = 'home'; this.joined = false; this.aimAlt = null; this.emit('tvoff'); this.tell('dusk'); this.remember(this.P); return; }
    while (S.i < L.length - 2 && L[S.i + 1].t <= t) S.i++; const a = L[S.i], b = L[S.i + 1], k = clamp((t - a.t) / (b.t - a.t), 0, 1); this.past = V.t < 0 ? null : { a, b, k, t };
  }

  watch(P) {}
  ready() { return this.stage === 'home'; }
  landed(st, P) {
    if (this.held) this.letGo(P); this.stage = 'hook'; this.tv = null; this.hands = false; this.was = null; this.layOut(); this.rain = null;
    this.say({ note: { es: '¿Ya volviste? ¡La hinchada espera! Hay otra bandera en la playa.', en: 'Back already? The fans are waiting! There is a fresh banner on the beach.' } });
  }
  parked(P) { this.fill(P); }

  // ---------- The way in the sky ----------
  // Between the poles, round the stadium, along the pitch, over the field at home, and down (way.js).
  goalNow(P) {
    if (this.phase !== 'air' || this.tv) return null; const G = this.ways ||= {}, up = this.up;
    if (this.stage === 'hook') return G.hook ||= lane({ at: dirOf(GATE.s, GATE.w), way: [1, 0, 0], air: true, half: GATE.half, room: 30, join: 620, slope: 0.05, low: 8, top: this.gateUp + 7.4 });
    if (this.stage === 'stands') return G.round ||= { path: x => [fieldDir(Math.cos(-x / WIDER) * WIDER, Math.sin(-x / WIDER) * WIDER), up + 52], pos: P => { const [X, Y] = fieldOf(P); return -Math.atan2(Y, X) * WIDER; }, end: 1e6 };
    if (this.stage === 'run') return G.run ||= lane({ at: fieldDir(0, MIDY), way: [-1, 0, 0], air: true, half: 14, room: 70, join: 440, slope: 1e-4, top: up + 42 });
    if (this.held) return G.drop ||= { c: dirOf(120, 0), n: toward(dirOf(120, 0), dirOf(-400, -40)), alt: 52, r: 34, line: 0.3, easier: 1, bare: true };
    return homeLane();
  }
  goalAfter() { return null; }
  get helps() { return this.stage === 'hook' ? GRASS : this.stage === 'stands' ? SLOWER : this.stage === 'run' || this.held ? CALM : null; }
  asks(P, W, easy) {
    if (this.stage === 'hook') { const d = GATE.s - P.s; return d > 0 && d < 330 && P.alt - this.gateUp > GATE.max + 5 && W && Math.abs(W.err) < 30 ? { act: 'down', text: LOW, now: true } : undefined; }
    if (!this.held) return undefined; if (this.cloth.rub && this.hung > 4.5 && this.stage !== 'home') return { act: 'up', text: DRAG, now: true };
    if (this.stage === 'stands' && P.agl < (this.hung < 9 ? 26 : 19)) return { act: 'up', text: LIFT, now: true };   // it hangs far down behind her until it flies
    if (this.stage === 'stands' && this.wrong > 0.4) return P.agl >= HIGH ? { act: 'down', text: READ } : { act: 'path', text: NEARER };
  }
  kid(P, now, C) {
    if (this.button?.ready && (this.stage === 'home' || this.until(P) < 0.3 - C.late * 0.7)) this.press();
    if (this.stage === 'hook') now.y = this.ask?.act === 'down' ? -1 : 0; else if (this.stage !== 'home' && (this.ask?.act === 'down' || this.ask?.act === 'up')) now.y = this.ask.act === 'down' ? -1 : 1;
  }

  // ---------- Where the aim marker points ----------
  // A straight way in over the ground: along s in the direction `sign`, over w, from `join` metres before `s`. alt(D): how high at D metres before it.
  lineUp(P, { s, w, sign, join, alt }) {
    const D = (s - P.s) * sign, off = Math.abs(P.w - w), head = dot(list(P.fwd), [1, 0, 0]) * sign;
    if (!this.joined && D > 60 && (D < join * 1.3 && off < 30 + D * 0.12 && head > 0.75 || metres(list(P.up), dirOf(s - sign * join, w)) < 90)) { this.joined = true; this.joinT = this.t; }
    if (this.joined && this.t - this.joinT > 15 && (off > 90 + Math.max(0, D) * 0.3 || head < 0.2)) this.joined = false;   // first it gets the time to turn in
    if (!this.joined) return this.leadTo(P, dirOf(s - sign * join, w), alt(join));
    const q = P.s + sign * Math.max(110, P.speed * 2.6), k = at(dirOf(q, w), alt(Math.max(0, (s - q) * sign))); k.dist = Math.abs(D); return k;
  }
  target(P = this.P) {
    if (this.phase !== 'air' || !P || this.tv) return null; const [X, Y] = fieldOf(P), up = this.up;
    if (this.stage === 'hook') return this.lineUp(P, { s: GATE.s, w: GATE.w, sign: 1, join: 760, alt: D => this.gateUp + 9.5 + Math.max(0, D - 150) * 0.055 });
    if (this.stage === 'stands') {   // a point ahead on the circle round the stadium
      if (this.hung < 3 && X > -40) return at(fieldDir(X - 160, Math.min(Y, -100)), Math.max(up + 34, P.alt));
      const a = Math.atan2(Y, X) - 0.62, k = at(fieldDir(Math.cos(a) * ROUND, Math.sin(a) * ROUND), up + 52); return k;
    }
    if (this.stage === 'run') {
      if (!this.wide && (X < -430 || metres(list(P.up), fieldDir(-420, -270)) < 110)) { this.wide = true; this.joined = false; }
      if (!this.wide) return this.leadTo(P, fieldDir(-420, -270), up + 50, { clear: 30 });
      return this.lineUp(P, { s: S0 + 0, w: W0 + MIDY, sign: -1, join: 440, alt: () => up + 44 });
    }
    return this.homeward(P);
  }

  arrive(P) { if (this.again) return this.finish(P); this.visit([{ wait: 0.6 }, { papers: 'boca', tell: 'thanks' }, { tell: 'yours' }], () => this.finish(P)); }
  finish(P) {
    const share = Math.round(this.share * 100);
    this.result = { done: true, clean: this.tries === 1 && this.dragged < 0.25, ace: this.share >= 0.8, share, tries: this.tries, tubes: this.tubes, dragged: this.dragged, fuel: P.fuel, descent: this.touch ? this.touch.descent : 0, time: this.t, best: { paper: share, time: Math.round(this.t) }, rule: { paper: 'max', time: 'min' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const s = d.dragged.toFixed(1), t = minutes(d.time); return tr({ es: `${d.share}% de los papelitos en la cancha · bandera enganchada al intento ${d.tries} · ${d.dragged < 0.25 ? 'nunca tocó el piso' : `arrastrada ${s} s`} · ${t}`, en: `Paper on the pitch ${d.share}% · banner hooked at try ${d.tries} · ${d.dragged < 0.25 ? 'never dragged' : `dragged for ${s} s`} · ${t}` }); }

  // The test pilot; it also flies while the replay is shown (`hands`). how: { early: seconds too early, miss: how often it flies past the poles too high }.
  autopilot(P, m) {
    if (m.phase === 'ground' || m.phase === 'rollout') return roll(P, m);
    const how = m.how || {}, T = m.target(P), kv = v => clamp((v - kmh(P)) * 0.04 + 0.62, 0, 1);
    if (m.tv) return { throttle: 0.85, pitch: steerTo(P, at(list(P.up), m.up + 60)).pitch, roll: clamp(P.bank * 0.05 - (P.rollRate || 0) * 0.02, -1, 1) };
    if (m.stage === 'hook') {
      if (how.miss > m.tries && T) T.splice(0, 3, ...T.map(v => v * (1 + 18 / Math.hypot(...T))));
      const a = steerTo(P, T, { bank: 45, up: 6, down: 6, line: m.joined }); return { ...a, throttle: kv(m.joined ? 128 : 140) };
    }
    if (m.stage === 'home' && m.joined && !m.held) return glideIn(P, T, 116);
    if (m.stage === 'run' && m.lined && m.until(P) < (how.early || 0)) m.press();
    if (m.stage === 'home' && m.held && m.overField(P)) m.press();
    return { ...steerTo(P, T, { bank: 50, up: 6, down: 7, line: m.stage === 'run' && m.wide && m.joined }), throttle: kv(m.stage === 'home' ? 135 : 150) };
  }
}
