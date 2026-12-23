// Match Day: a mission beside the journey, for everyone who loves Boca. Hook a banner on the beach, fly it once round the stadium so that all four stands can
// read it, then along the pitch with a rain of paper, and home in the last light. Why the stadium stands where it stands: docs/plan/11 Cities and match day.md.
// Rules only, no drawing (view/matchStage.js draws): it also runs in Node (tools/match.mjs). `Flight` (mission2.js) has what all plane missions share.
//
// Field frame, metres: X along the pitch away from the sea, Y across it away from the flat stand (sim/stadium.js). Every plane takes off along -X, 103 m beside it.
import { R, WATER, clamp, smooth, dirOf, dirOfGeo, sOfDir, wOfDir, heightDir } from '../sim/planet.js';
import { STADIUM, topAt } from '../sim/stadium.js';
import { TowedBanner, LINKS, FIRST } from '../sim/banner.js';
import { Flight, HOME, dot, list, at, metres, minutes, steerTo, roll, glideIn } from './mission2.js';

const C = dirOfGeo(...STADIUM.at), S0 = sOfDir(...C), W0 = wOfDir(...C), MIDY = STADIUM.PITCH[1];
export const fieldOf = P => [S0 - P.s, P.w - W0];
export const fieldDir = (X, Y) => dirOf(S0 - X, W0 + Y);
export const FIELD_UP = heightDir(...C);            // read again in reset(): the town's level ground is set after this file has loaded
// The two poles on the beach, straight ahead after take-off. The rope hangs `rope` metres up between them; the hook under the tail takes it.
export const GATE = { s: 428, w: 0, half: 12, rope: 7.5, max: 17 };
// The four stands in the order in which a right turn from the beach passes them. dir: where each one lies, seen from the pitch.
export const STANDS = [{ name: 'the sea end', dir: [-1, 0] }, { name: 'the long curve', dir: [0, 1] }, { name: 'the city end', dir: [1, 0] }, { name: 'the straight stand', dir: [0, -1] }];
export const ROUND = 150, HIGH = 92;                // a good circle, and how high the letters can still be read
export const RAIN = 1.0, THROWN = 21;               // seconds until a tube of paper is empty; how far ahead of the plane the paper comes down
const PASS = [-430, 70];                            // between these the pitch lies ahead
export const ENOUGH = 0.3;                          // this much of a tube on the pitch, and the teams come out
export const BANNER = 'DALE BOCA';

const kmh = P => P.speed * 3.6;
const START = [
  { id: 'start', gap: 0, note: 'Match day in La Boca! Fifty thousand fans are waiting for your banner. Throttle all the way up (hold Shift)!', touch: 'Match day in La Boca! Fifty thousand fans are waiting for your banner. Slide the throttle lever all the way up!', when: m => m.phase === 'ground' && !m.flown },
  { id: 'green', gap: 1, note: 'Green! Lift the nose gently: pull back with {up}.', touch: 'Green! Drag the stick up gently to lift the nose.', when: (m, P) => m.phase === 'ground' && !m.flown && kmh(P) >= 88 },
];
const BEATS = [
  ...START,
  { id: 'low', gap: 1.2, note: 'Now stay low! Fly between the two striped poles on the beach. Your hook takes the rope.', when: (m, P) => m.stage === 'hook' && m.phase === 'air' && P.agl > 3 && P.s < GATE.s - 60 },
  { id: 'heavy', gap: 4.5, note: 'Feel it? All that cloth drags through the air, so the engine has to work harder. Keep the throttle up!', when: m => m.stage === 'stands' && m.count === 1 },
  { id: 'look', gap: 4, note: 'The tail hangs lower than you do. At 50 to 60 m everyone can read it.', when: (m, P) => m.stage === 'stands' && m.count === 2 && P.agl > 25 },
  { id: 'flat', gap: 3, note: 'That steep straight stand is why they call it La Bombonera, the chocolate box.', when: m => m.stage === 'stands' && m.count === 3 },
  { id: 'tube', gap: 7, note: 'You have a tube of paper on board! Over the pitch a big button counts down. Press Space at “Now!”.', touch: 'You have a tube of paper on board! Over the pitch a big button counts down. Tap it at “Now!”.', when: m => m.stage === 'run' && !m.wide && !m.tubes },
  { id: 'line', gap: 5, note: 'There it is! Fly straight along the pitch, over the stands.', when: m => m.stage === 'run' && m.wide && m.joined },
  { id: 'glide', gap: 6, note: 'The lamps of home! First let the banner go over the field, then land.', when: m => m.stage === 'home' && m.held && m.joined },
  { id: 'final', gap: 5, note: 'Throttle down, and glide along the marker to the near end of the strip.', when: m => m.stage === 'home' && !m.held && m.joined },
  { id: 'brake', gap: 0, note: 'Down! Throttle to zero (or hold B) to brake. Hear them? They are still singing.', touch: 'Down! Slide the throttle to zero to brake. Hear them? They are still singing.', when: m => m.phase === 'rollout' },
];
const WOKEN = ['The sea end jumps up! ¡Dale, Boca! Three more stands: keep turning right.', 'The whole long curve is singing! Two more.', 'Blue and gold smoke from the city end! One more: the straight stand.', 'All of them!'];

export class MatchDay extends Flight {
  constructor() {
    super({ title: 'Match Day', vehicle: 'racer', startHour: 17.95, beats: BEATS, soft: 3.3, final: { s: 10, deg: 5, join: 900 } });
    this.music = 'match'; this.things = 'Stands'; this.words = BANNER; this.paint = { id: 'boca', hex: '#1f57b4', trim: '#ffc21a' };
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
  get along() { return this.phase === 'ground' && !this.flown ? 0 : this.stage === 'hook' ? 0.06 : this.stage === 'stands' ? 0.18 + 0.11 * this.count : this.stage === 'run' ? 0.68 : this.stage === 'tv' ? 0.78 : 0.8 + 0.18 * clamp(1 - metres(list(this.P.up), [0, 1, 0]) / 1300, 0, 1); }

  // The day at home. A real minute is an hour here, so the clock waits for a slow flyer: the paper always rains at sunset, and nobody lands in the dark.
  get hour() { return this.startHour + (this.day || 0) / 60; }
  pace() { const h = this.hour; return this.stage === 'tv' || this.stage === 'home' ? (h < 19.2 ? 1 : h < 19.42 ? 0.45 : 0.03) : h < 18.9 ? 1 : h < 19.05 ? 0.4 : 0.02; }

  start(P) {
    super.start(P); P.tow = 0;
    if (this.checkpoint) { const u = P.up, f = P.fwd; this.cloth.trail(this.hookOf(P), { x: -f.x, y: -f.y, z: -f.z }, u, P.v, 1 / 120); this.held = true; this.hung = 9; }
  }
  leave() { if (this.P) this.P.tow = 0; super.leave(); }
  remember(P, note) { this.save(P, { stage: this.stage, awake: this.awake.slice(), tries: this.tries, dragged: this.dragged, share: this.share, tubes: this.tubes, day: this.day, note }, 45); }

  // ---------- The banner ----------
  hookOf(P) { const f = P.fwd, u = P.bup; return { x: P.p.x - f.x * 4.2 - u.x * 0.5, y: P.p.y - f.y * 4.2 - u.y * 0.5, z: P.p.z - f.z * 4.2 - u.z * 0.5 }; }
  // On the sand, stretched out from the poles toward the plane that will come.
  layOut() {
    const pts = []; for (let i = 0; i <= LINKS; i++) { const s = GATE.s - (i ? 5 + i * 2.1 : 0), d = dirOf(s, GATE.w), g = i ? heightDir(...d) + 0.35 : this.gateUp + GATE.rope; pts.push(at(d, g)); }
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
        this.rubT = (this.rubT || 0) + h; if (this.stage === 'home' && this.rubT > 0.12) this.letGo(P, 'The tail touched the grass, so the banner let go by itself. Now land!');
        else if (this.stage !== 'home') { this.dragged += h; if (this.t - this.sayT > 5) { this.sayT = this.t; this.say('Higher! The tail of the banner drags along the ground.'); this.emit('drag'); } }
      } else this.rubT = 0;
    } else P.tow = 0;
    if (this.stage === 'run' || this.stage === 'tv') this.record(P);
    if (this.tv) this.playTv(h);
  }
  floors(P) {
    const B = this.cloth; if (this.held && P.agl > 45) { B.floor.fill(-1e3); return; }
    for (let i = 1; i <= LINKS; i++) { const n = B.node(i), r = Math.hypot(n.x, n.y, n.z); B.floor[i] = Math.max(WATER, heightDir(n.x / r, n.y / r, n.z / r)); }
  }
  letGo(P, note) { this.held = false; P.tow = 0; this.cloth.drop(); this.dropT = this.t; this.aimAlt = null; this.joined = false; this.emit('letgo'); if (note) this.say(note); }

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
    if (!this.warm) { this.warm = true; this.say('Whoa! Fifty thousand singing fans breathe warm air up at you, and it lifts the plane.'); }
  }
  // The way over the ground in the field's frame, as a unit vector.
  track(P) {
    const d = 4 / Math.max(P.speed, 8), a = [P.p.x + P.v.x * d, P.p.y + P.v.y * d, P.p.z + P.v.z * d], r = Math.hypot(...a), u = a.map(v => v / r), x = -(sOfDir(...u) - P.s), y = wOfDir(...u) - P.w, l = Math.hypot(x, y) || 1; return [x / l, y / l];
  }
  toHook(h, P) {
    const d = P.s - GATE.s; if (this.was != null && this.was < 0 && d >= 0 && d < 40 && Math.abs(P.w) < 160) {
      const up = P.alt - this.gateUp, side = Math.abs(P.w - GATE.w); this.tries++;
      if (side < GATE.half + 1 && up < GATE.max) {
        this.held = true; this.hung = 0; this.cloth.hook(this.hookOf(P)); this.stage = this.count === 4 ? 'run' : 'stands'; this.aimAlt = null; this.joined = false; this.emit('hooked', { first: this.tries === 1 });
        const note = this.tries === 1 ? 'Hooked, at the first try! Pull up gently, and turn right round the stadium.' : 'Hooked! Pull up gently, and turn right round the stadium.'; this.say(note);
      } else { this.emit('missed'); this.joined = false; this.say(side >= GATE.half + 1 ? 'Past the poles! Come round again: right turn, and in over the strip.' : 'Too high for the hook! Come round again: right turn, and in low over the strip.'); }
    }
    this.was = d;
    if (this.held && this.stage !== 'hook') this.was = null;
  }
  toStands(h, P, X, Y) {
    const D = Math.hypot(X, Y), i = STANDS.findIndex(s => (X * s.dir[0] + Y * s.dir[1]) / (D || 1) > 0.88); if (this.hung < 4.5) return;   // first the banner has to fly
    if (i >= 0 && !this.awake[i] && D > 45 && D < 330) {
      const ok = P.agl < HIGH && D < 235; this.seen = ok ? this.seen + h : 0; this.wrong = ok ? 0 : this.wrong + h;
      if (this.seen > 0.3) { this.seen = 0; this.wake(i, P); }
      else if (this.wrong > 0.5 && this.t - this.sayT > 6) { this.sayT = this.t; this.say(P.agl >= HIGH ? 'Too high to read! Come down to about 55 m.' : 'Too far away to read! Fly closer round the stadium.'); }
    } else this.seen = this.wrong = 0;
  }
  wake(i, P) {
    this.awake[i] = true; this.wokeAt[i] = this.t; this.emit('stand', { i, n: this.count }); this.aimAlt = null;
    if (this.count < 4) { this.say(this.count === i + 1 ? WOKEN[i] : `They can read it! ${4 - this.count === 1 ? 'One more stand' : `${4 - this.count} more stands`}: keep going round.`); return; }
    this.stage = 'run'; this.wide = false; this.joined = false; this.emit('allup');
    const note = 'All four stands are singing! Now out over the sea, then turn right, back to the pitch.'; this.say(note); this.remember(P, note);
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
    const r = this.rain; if (r && !r.done) {   // the tube is open: every tenth of a second one tenth of the paper
      r.t += h; while (r.n < 10 && r.t >= RAIN * (r.n + 0.5) / 10) { const [lx, ly] = this.track(P), x = X + lx * THROWN, y = Y + ly * THROWN - MIDY; r.n++; if (Math.abs(x) < STADIUM.HX + 1) r.on += 1 - smooth(STADIUM.HY - 1, STADIUM.HY + 9, Math.abs(y)); }
      if (r.n === 10) { r.done = true; r.share = r.on / 10; }
    }
    if (X > PASS[1] && this.passX != null && this.passX <= PASS[1]) {
      if (r?.done && r.share >= ENOUGH) { this.share = Math.max(this.share, r.share); return this.goal(P); }
      if (this.wide && this.track(P)[0] > 0.6) { this.say(r ? 'So close! Most of it fell beside the pitch. There is another tube: round again, and wait for “Now!”.' : { note: 'You flew past! Round again: press Space when the button says “Now!”.', touch: 'You flew past! Round again: tap the big button when it says “Now!”.' }); this.wide = false; this.joined = false; this.aimAlt = null; this.said.delete('line'); }
      this.rain = null;
    }
    this.passX = X;
  }
  // The big round button: the paper over the pitch, the banner over the field at home (ui/hud.js). press(): Space, the button or a gamepad's A.
  get button() {
    const P = this.P; if (!P || this.over || this.phase !== 'air') return null;
    if (this.stage === 'run' && this.lined) { const t = this.until(P), off = this.aside(P); if (Math.abs(off) > STADIUM.HY + 3 && t < 3.4) return { text: off > 0 ? 'Right!' : 'Left!', small: 'over the pitch', icon: 'paper' }; return t > 3.4 ? { text: 'Wait', small: 'for the count', icon: 'paper' } : t > 0.42 ? { text: String(Math.min(3, Math.ceil((t - 0.2) / 0.75))), small: 'ready …', icon: 'paper', beat: true } : { text: 'Now!', small: this.byTouch ? 'tap' : 'press Space', icon: 'paper', ready: true }; }
    if (this.stage === 'home' && this.held && (this.overField(P) || P.v.y > 4 && metres(list(P.up), [0, 1, 0]) < 620)) { const over = this.overField(P); return { text: over ? 'Let go!' : 'Wait', small: over ? (this.byTouch ? 'tap' : 'press Space') : 'for the field', icon: 'flag', ready: over }; }
    return null;
  }
  // (home is where +y points, so v.y > 0 above means: on the way there)
  overField(P) { return P.s > -330 && P.s < 330 && Math.abs(P.w) < 90; }
  press() {
    const P = this.P; if (!P || this.over) return false; if (this.tv) { this.tv.t = 1e3; return true; } if (this.phase !== 'air') return false;
    if (this.stage === 'run' && this.lined) { this.tubes++; this.rain = { t: 0, n: 0, on: 0, done: false, at: this.t, guess: this.shareAt(P) }; this.emit('rain'); return true; }
    if (this.stage === 'home' && this.held) { const ok = this.overField(P); this.letGo(P, ok ? 'Off it goes! The crew will pick it up. Now turn in and land.' : 'There it goes! Someone will find a fine banner today. Now home, and land.'); return true; }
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
  goal(P) {
    const L = this.log, from = x => { const i = Math.max(0, L.findIndex(e => e.X > x && this.t - e.t < 9)); return { i, t0: L[i].t }; }; this.stage = 'tv';
    this.tv = { t: -0.35, shot: 0, shots: [{ ...from(-120), t1: L[from(-4).i].t, rate: 0.62 }, { ...from(-66), t1: L.at(-1).t, rate: 0.58 }] };   // from the grass as it comes, then from the side as it passes over the crowd this.hands = true; this.emit('goal', { share: this.share });
    this.say(`${Math.round(this.share * 100)}% of the paper on the pitch! Look, they show it again on the big screens.`);
  }
  playTv(h) {
    const V = this.tv, L = this.log; V.t += h; let S = V.shots[V.shot], t = S.t0 + Math.max(0, V.t - (V.from || 0)) * S.rate; if (t >= S.t1 && V.t < 900 && V.shot + 1 < V.shots.length) { V.from = V.t; S = V.shots[++V.shot]; t = S.t0; }
    if (t >= S.t1) { this.tv = null; this.past = null; this.hands = false; this.stage = 'home'; this.joined = false; this.aimAlt = null; this.emit('tvoff'); const note = 'What a party! Your plane again. Now home: the strip lies on your right. Fly past it, turn round and land.'; this.say(note); this.remember(this.P, note); return; }
    while (S.i < L.length - 2 && L[S.i + 1].t <= t) S.i++; const a = L[S.i], b = L[S.i + 1], k = clamp((t - a.t) / (b.t - a.t), 0, 1); this.past = V.t < 0 ? null : { a, b, k, t };
  }

  watch(P) {}
  ready() { return this.stage === 'home'; }
  landed(st, P) {
    if (this.held) this.letGo(P); this.stage = 'hook'; this.tv = null; this.hands = false; this.was = null; this.layOut(); this.rain = null;
    this.say('Back already? The fans are still waiting! There is a fresh banner on the beach: take off and hook it.');
  }
  parked(P) { this.fill(P); this.say('Tank full. Throttle up, stay low, and hook the banner on the beach!'); }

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

  finish(P) {
    const share = Math.round(this.share * 100);
    this.result = { done: true, clean: this.tries === 1 && this.dragged < 0.25, ace: this.share >= 0.8, share, tries: this.tries, tubes: this.tubes, dragged: this.dragged, fuel: P.fuel, descent: this.touch ? this.touch.descent : 0, time: this.t, best: { paper: share, time: Math.round(this.t) }, rule: { paper: 'max', time: 'min' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { return `Paper on the pitch ${d.share}% · banner hooked at try ${d.tries} · ${d.dragged < 0.25 ? 'never dragged' : `dragged for ${d.dragged.toFixed(1)} s`} · ${minutes(d.time)}`; }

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
