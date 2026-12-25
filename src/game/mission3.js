// Mission 3: Jet Leap. Off with the jet, up through four paper gates between 700 and 1,160 m, over Antarctica and close by
// the South Pole; a dive for speed, then a pull-up into a leap. At 1,300 m there is too little air for the fire: the engine
// goes out, and the jet coasts in silence over the top. Falling back, below 1,040 m the wind in the engine and one spark
// light it again. Then home over Africa, the Atlantic and Brazil.
// Rules only, no drawing: it also runs in Node (tools/m3.mjs). `Flight` (mission2.js) has what all plane missions share.
import { R, clamp, smooth, geoOfDir } from '../sim/planet.js';
import { AIR, GROWN } from '../sim/size.js';
import { lasts } from '../story/lines.js';
import { tr } from '../story/lang.js';
import { Flight, HOME, laneOf, AIR_JET, CATCH, dot, cross, unit, list, at, ahead, toward, metres, minutes, steerTo, roll, glideIn } from './mission2.js';

const D2R = Math.PI / 180;

// ---------- The way ----------
// One big circle to the left, back to the strip from the other side: `ROUND` metres long. on(l): the place l metres from
// home along it. So nobody ever has to turn hard, and the strip lies straight ahead at the end.
const TILT_ = 45 * D2R, HUB = [0, Math.cos(TILT_), -Math.sin(TILT_)], RAD = R * Math.sin(TILT_);
export const ROUND = 2 * Math.PI * RAD;
export function on(l) {
  const a = l / RAD, c = Math.cos(a), s = Math.sin(a), Y = [0, 1, 0], k = dot(HUB, Y) * (1 - c), x = cross(HUB, Y);
  return unit([Y[0] * c + x[0] * s + HUB[0] * k, Y[1] * c + x[1] * s + HUB[1] * k, Y[2] * c + x[2] * s + HUB[2] * k]);
}
export const alongRound = u => { const x = cross(HUB, [0, 1, 0]), y = cross(x, HUB); let a = Math.atan2(dot(u, unit(x)), dot(u, unit(y))); if (a < 0) a += 2 * Math.PI; return a * RAD; };

// The gates: big paper hoops (the sheet in them tears when the jet flies through).
export const GATE_R = 26;
// Places along the way were chosen on the 6 km planet; `far` puts them over the same lands on this one.
const far = l => l * GROWN, LAST = far(8700);
export const GATES = [[3300, 350, 'Antarctic Peninsula'], [5100, 430, 'Antarctica'], [6900, 510, 'Past the South Pole'], [8700, 580, 'Antarctic coast']].map(([l6, high, name], i) => {
  const alt = high * AIR, l = far(l6), dir = on(l), way = toward(dir, on(l + 400)), [lat, lon] = geoOfDir(...dir);
  return { i, l, alt, name, dir, way, lat, lon, c: at(dir, alt) };
});
// Jet streams between the gates: rivers of wind that rise or sink. up: how fast the air moves (m/s); from, to: metres along
// the way; the wind eases in and out, and fades 60 m above and below the middle and 90 m to the side.
export const STREAMS = [{ from: far(3750), to: far(4650), up: 9 }, { from: far(5500), to: far(6500), up: -9 }, { from: far(7300), to: far(8300), up: 10 }].map((s, i) => {
  const g = GATES[i], n = GATES[i + 1]; return { ...s, i, alt: l => g.alt + (n.alt - g.alt) * clamp((l - g.l) / (n.l - g.l), 0, 1) };
});
export const DIVE = { l: LAST + 3300, alt: 440 * AIR };     // where the dive should end

// How fast the air itself moves at a place (m/s, straight up or down).
export function streamAt(p, out) {
  const r = Math.hypot(p.x, p.y, p.z), u = [p.x / r, p.y / r, p.z / r], alt = r - R; let w = 0;
  if (alt > 200 * AIR && alt < 760 * AIR) {
    const l = alongRound(u); for (const s of STREAMS) if (l > s.from && l < s.to) {
      const side = metres(u, on(l)), dh = Math.abs(alt - s.alt(l));
      w += s.up * smooth(s.from, s.from + 220, l) * (1 - smooth(s.to - 220, s.to, l)) * (1 - smooth(60, 130, side)) * (1 - smooth(60, 120, dh));
    }
  }
  out.x = u[0] * w; out.y = u[1] * w; out.z = u[2] * w; return out;
}

export const SPARKS = 3, HOP = 9500, HOP_ALT = 700, SKY = 800 * AIR;   // HOP: so many metres before the strip the flight home goes on after the leap, HOP_ALT m high. SKY: a leap this high is an Ace
const TEXTS = {
  BREATH: { stamp: { es: 'SIN AIRE PARA EL FUEGO', en: 'NOTHING TO BREATHE' }, why: { es: 'El fuego necesita aire. Dejate caer hasta que el botón se ponga verde, y recién ahí encendelo.', en: 'A fire needs air. Fall until the button turns green, and only then light it.' } },
  LEAF: { stamp: { es: 'HOJA DE PAPEL', en: 'PAPER LEAF' }, why: { es: 'Las alas soltaron el aire y caíste girando. Soltá la palanca: la nariz baja sola, y las alas agarran de nuevo.', en: 'The wings let go, and you tumbled down like a leaf. Let go of the stick: the nose drops by itself, and the wings grip again.' } },
};
const kmh = P => P.speed * 3.6, turning = P => Math.hypot(P.om.x, P.om.y, P.om.z);

// tell: Beto says it over the radio (story/trips/fire.js); note: what the hands have to do.
const BEATS = [
  { id: 'air', gap: 1, tell: 'lpgates', when: (m, P) => m.phase === 'air' && m.next === 0 && P.agl > 15 },
  { id: 'thin', tell: 'lpthin', when: m => m.next === 2 && m.way > far(5650) && m.way < far(6600) },
  { id: 'dive', gap: 0, tell: 'lpdive', when: m => m.stage === 'dive' },
  { id: 'out', gap: 0, tell: 'lpout', when: m => m.stage === 'coast' },
  { id: 'top', gap: 0.5, note: m => { const h = Math.round(m.peak), en = h.toLocaleString('en-US'), es = h.toLocaleString('de-DE'); return h >= 1000 * AIR ? { es: `¡${es} metros! ¡Tocaste el espacio!`, en: `${en} metres! You touched space!` } : { es: `¡${es} metros!`, en: `${en} metres!` }; }, when: (m, P) => m.stage === 'coast' && P.vRad < 0.5 && m.peak > 700 * AIR },
  { id: 'home', tell: 'lphome', when: m => m.stage === 'home' && m.hopped },
];

const NOSE = { es: '¡En picada!', en: 'Dive!' }, LEAP = { es: '¡Ahora, arriba con todo!', en: 'Now up, all the way!' };
export class Mission3 extends Flight {
  constructor() {
    super({ title: { es: 'El salto del jet', en: 'Jet Leap' }, vehicle: 'jet', startHour: 8, beats: BEATS, spawn: -45, soft: 3.6, final: { s: -10, deg: 4.5, join: 1500 }, fails: TEXTS });
    this.route = [{ name: 'Home', kind: 'home', x: 0 }, ...GATES.map(g => ({ name: g.name, kind: 'gate', x: g.l / ROUND, ring: g.i })), { name: 'The leap', kind: 'leap', x: (LAST + 3600) / ROUND, state: m => m.leapt || (m.stage === 'coast' && m.peak > 700 * AIR) ? 'hit' : 'open' }, { name: 'Relight below 1,000 m', kind: 'spark', x: (LAST + 6800) / ROUND, state: m => m.lights > 0 ? 'hit' : 'open' }, { name: 'Home', kind: 'home', x: 1 }];
    this.things = 'Gates'; this.air = AIR_JET; this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null;
    super.reset(keep);
    this.next = cp ? cp.next : 0; this.rings = cp ? cp.rings.slice() : GATES.map(() => 'open');
    // stage: gates → dive → pull → coast (fire out) → home. tries: sparks used since the fire went out; wasted: all that did nothing.
    this.stage = cp ? cp.stage : 'gates'; this.leapt = cp ? cp.leapt : false; this.best = cp ? cp.best : 0; this.wasted = cp ? cp.wasted : 0; this.lights = cp ? cp.lights : 0;
    this.peak = 0; this.tries = 0; this.dark = cp ? cp.dark : 0; this.spinT = 0; this.hopped = cp ? cp.hopped : undefined; this.hopT = 0; this.way = cp ? cp.way : 0; this.left = 9999; this.wasLit = !!cp;
  }
  start(P) { super.start(P); P.wind = streamAt; }
  remember(P, alt = 0) { this.save(P, { next: this.next, rings: this.rings.slice(), stage: this.stage, leapt: this.leapt, best: this.best, wasted: this.wasted, lights: this.lights, dark: this.dark, way: this.way, hopped: this.hopped }, alt); }
  get along() { return this.phase === 'ground' && !this.flown ? 0 : clamp(this.way / ROUND, 0, 1); }
  get sparks() { return SPARKS - this.tries; }
  // The big paper button: shown while the fire is out. ready: there is air enough for it here.
  get relight() { const P = this.P; return !this.over && this.phase === 'air' && P && !P.lit ? { ready: P.rho >= CATCH && P.speed >= 60, slow: P.speed < 60, sparks: this.sparks } : null; }

  fly(h, P) {
    // The fire: out, tried, lit again.
    if (!P.lit) {
      if (this.wasLit) { this.wasLit = false; this.peak = P.alt; this.tries = 0; this.before = this.stage; this.stage = 'coast'; for (const k of ['out', 'turning', 'top', 'wait', 'now']) this.said.delete(k); this.emit('flameout'); }
      this.peak = Math.max(this.peak, P.alt); this.dark += h;
      if (P.relight && P.relight !== 'ok') {
        this.tries++; this.wasted++; this.emit('spark', { why: P.relight, left: this.sparks });
        if (this.sparks <= 0) return this.failWith('BREATH', P);
        this.say({ note: P.relight === 'slow' ? { es: 'Nada. ¡Nariz abajo, más rápido!', en: 'Only a click. Nose down, faster!' } : { es: 'Nada: todavía falta aire. Esperá el verde.', en: 'Only a click: still too little air. Wait for the green.' } });
      }
      if (P.agl < 45) return this.failWith(this.spinT > 1.5 ? 'LEAF' : 'BREATH', P);
    } else if (!this.wasLit) {
      this.wasLit = true;
      if (this.phase === 'air' && this.flown && this.stage === 'coast') {
        this.lights++; this.best = Math.max(this.best, this.peak);
        // A leap counts once the gates are behind (or when it went high enough anyway). A fire lost by accident is just lit again.
        if (this.next >= GATES.length || this.peak > SKY) this.leapt = true;
        this.stage = this.leapt ? 'home' : this.before === 'coast' ? 'gates' : this.before; this.emit('relit', { peak: this.peak });
        if (this.leapt) { this.tell('lplit'); this.hopT = this.t + lasts('lplit') + 1.2; this.hopped = false; this.remember(P); }
        else this.remember(P);
      }
    }
    // A spin: the wings have let go and the jet tumbles round and round. It counts below ~1,400 m only: rolling over the
    // top of the leap is fun, and up there no pilot could stop it, for want of air.
    this.spinT = P.stalled && P.rho > 0.23 && turning(P) > 0.8 ? this.spinT + h : Math.max(0, this.spinT - h * 0.7);
    if (this.spinT > 8) return this.failWith('LEAF', P);

    if (this.stage === 'home' && this.hopped === false && this.t > (this.hopT || 0)) { this.hopped = true; if (this.left > HOP * 1.4) { const go = () => this.nearHome(P); if (this.view) this.emit('jump', go); else go(); } }
    // The gates: through the paper, or past it.
    const G = GATES[this.next];
    if (G) {
      const p = list(P.p), d = [p[0] - G.c[0], p[1] - G.c[1], p[2] - G.c[2]], side = dot(d, G.way), off = Math.sqrt(Math.max(0, dot(d, d) - side * side));
      if (this.prevSide != null && this.prevSide < 0 && side >= 0 && off < 700) this.gate(P, G, off < GATE_R - 1, off);
      else { this.prevSide = side; if (side > 60 && side < 3000 && off < 3000) this.gate(P, G, false, off); }
    } else if (this.stage === 'dive' && (P.alt < DIVE.alt + 40 || (P.speed > 196 && P.vRad < -8))) this.stage = 'pull';
    else if (this.stage === 'pull' && P.lit && P.alt < 330 * AIR) this.stage = 'dive';
  }
  // What there was to find out has been found out: the long way home melts over to its last few kilometres.
  nearHome(P) { const l = ROUND - HOP, u = on(l), way = toward(u, on(l + 400)); const xyz = a => ({ x: a[0], y: a[1], z: a[2] }); P.placeAt(xyz(at(u, HOP_ALT)), xyz(way), 150, 0.5); for (const k in P.contact) P.contact[k] = false; this.watch(P); this.aimAlt = null; this.saidAt = this.t - 5; this.remember(P); }
  gate(P, G, ok, off) {
    this.rings[G.i] = ok ? 'hit' : 'miss'; this.next = G.i + 1; this.prevSide = null; this.aimAlt = null;
    this.emit('ring', { i: G.i, ok, off, hoop: { lat: G.lat, lon: G.lon, alt: G.alt } });
    if (G.i < GATES.length - 1) return;
    this.stage = 'dive'; this.said.delete('dive'); this.said.delete('pull'); this.remember(P);
  }
  watch(P) {
    const u = list(P.up); this.way = this.phase === 'ground' && !this.flown ? 0 : alongRound(u);
    this.left = metres(u, [0, 1, 0]);
    // Late on the way home the circle closes: count it as the end, not as the start.
    if (this.stage === 'home' && this.way < ROUND * 0.2 && this.left < 1500) this.way = ROUND - 1;
  }
  crash(P, plain) {
    if (this.spinT > 1.5) return 'LEAF';
    if (!P.lit && P.fuel > 0 && this.flown && this.phase === 'air') return 'BREATH';
    return super.crash(P, plain);
  }
  ready() { return this.lights > 0; }
  landed(st, P) { this.say({ note: { es: '¿Ya volviste? Primero el salto: subí hasta que se apague el motor.', en: 'Home already? First the leap: climb until the engine goes out.' } }); }

  // ---------- The way in the sky ----------
  goalNow() {
    if (this.phase !== 'air' || this.stage === 'coast' || this.stage === 'dive' || this.stage === 'pull') return null; const G = GATES[this.next]; if (G) return this.gateOf(G);
    if (this.stage !== 'home') return null; const L = laneOf(HOME); L.cruise = 900; return L;
  }
  goalAfter() { const G = this.stage === 'gates' && this.phase === 'air' && GATES[this.next + 1]; return G ? this.gateOf(G) : null; }
  gateOf(G) { return (this.doors ||= [])[G.i] ||= { c: G.dir, n: G.way, alt: G.alt, r: GATE_R, line: 0.35, easier: 1, bare: true, lead: true }; }
  // In the leap the player only pushes and pulls; the fire is full on. Up where it has gone out nothing steers any more: she flies like a thrown ball.
  get helps() { return this.stage === 'dive' ? { cruise: 900, top: 900 * AIR, down: 16 } : this.stage === 'pull' ? { cruise: 900, top: 3000 * AIR, up: 36, climb: [120, 200] } : this.stage === 'coast' && this.P && this.P.rho < CATCH * 1.04 ? { float: true } : this.stage === 'coast' ? { top: 900 * AIR } : null; }
  asks(P) {
    if (this.stage === 'dive') return { act: 'down', text: NOSE, now: true }; if (this.stage === 'pull') return { act: 'up', text: LEAP, now: true };
    return this.stage === 'coast' ? null : undefined;
  }
  kid(P, now, C) {
    if (this.stage === 'dive') now.y = -1; else if (this.stage === 'pull') now.y = 1; else if (this.stage === 'coast') { now.y = 0; const R = this.relight; if (R?.ready && P.vRad < 0) { this.kidT ??= this.t; if (this.t - this.kidT > C.late) { this.kidT = null; P.askRelight(); } } }
  }

  target(P = this.P) {
    if (this.phase !== 'air' || !P) return null;
    const G = GATES[this.next]; if (G && this.stage !== 'coast') return this.leadTo(P, G.dir, G.alt, { reach: 900 });
    const u = list(P.up), f = list(P.fwd), k = dot(f, u), flat = unit([f[0] - u[0] * k, f[1] - u[1] * k, f[2] - u[2] * k]);
    // Diving and leaping, the marker is a point ahead in the air: low for the dive, high for the leap.
    if (this.stage === 'dive') return at(on(this.way + 800), Math.max(400 * AIR, P.alt - 150));
    if (this.stage === 'pull') return at(ahead(u, flat, 420), P.alt + 290);
    if (this.stage === 'coast') return null;
    if (this.stage === 'home') { if (this.left < 2600 || (P.s > -this.final.join && this.left < 5000)) return this.homeward(P); return this.leadTo(P, on(Math.min(this.way + 1500, ROUND - 1500)), clamp((this.left - 1500) * 0.1 + 118, 118, 900), { reach: 1100 }); }
    return this.homeward(P);
  }

  finish(P) {
    const hits = this.rings.filter(r => r === 'hit').length, best = Math.round(this.best);
    this.result = { done: true, clean: this.wasted === 0, ace: this.best > SKY, gates: hits, total: GATES.length, height: best, dark: this.dark, wasted: this.wasted, fuel: P.fuel,
      descent: this.touch ? this.touch.descent : 0, time: this.t, best: { height: best }, rule: { height: 'max' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const s = Math.round(d.dark), t = minutes(d.time); return tr({ es: `Salto hasta ${d.height.toLocaleString('de-DE')} m · ${s} s sin motor · ${d.gates} de ${d.total} aros · ${t}`, en: `Top of the leap ${d.height.toLocaleString('en-US')} m · ${s} s without engine · ${d.gates} of ${d.total} gates · ${t}` }); }

  // The test pilot. `m.how`: { angle: how steep the leap is, early: tries the spark too high }.
  autopilot(P, m) {
    if (m.phase === 'ground' || m.phase === 'rollout') return roll(P, m);
    const how = m.how || {}, T = m.target(P), gamma = Math.asin(clamp(P.vRad / Math.max(P.speed, 20), -1, 1)) / D2R, level = clamp(P.bank * 0.05 - (P.rollRate || 0) * 0.02, -1, 1);
    if (m.stage === 'dive') return { throttle: 1, pitch: clamp((-13 - gamma) * 0.05, -0.5, 0.5), roll: steerTo(P, T).roll };
    if (m.stage === 'pull') return { throttle: 1, pitch: clamp(((how.angle ?? 34) - gamma) * 0.05, 0, 0.5), roll: level };
    if (m.stage === 'coast') {
      if (how.early ? P.vRad < 0 && P.alt < (760 - m.tries * 60) * AIR : P.rho >= CATCH && P.alt < 512 * AIR && P.vRad < 0) P.askRelight();
      return { throttle: 0.7, pitch: 0, roll: 0 };
    }
    if (m.stage === 'home' && m.joined) { P.flapCmd = 1; return glideIn(P, T, 168); }
    const a = steerTo(P, T, { bank: 45, up: clamp((P.speed - 60) * 0.8, 2, 24), down: 14 });   // climbs only as steeply as its speed allows
    const v = m.stage !== 'home' ? 999 : m.left > 6500 ? 520 : m.left > 5000 ? 420 : m.left > 3400 ? 330 : 230;
    return { ...a, throttle: m.stage === 'home' ? clamp((v - kmh(P)) * 0.02 + 0.3, 0, 1) : 1 };
  }
}
