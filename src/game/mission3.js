// Mission 3: Jet Leap. Off with the jet, up through four paper gates between 350 and 580 m, over Antarctica and close by
// the South Pole; a dive for speed, then a pull-up into a leap. At 650 m there is too little air for the fire: the engine
// goes out, and the jet coasts in silence over the top. Falling back, below 520 m the wind in the engine and one spark
// light it again. Then home over Africa, the Atlantic and Brazil.
// Rules only, no drawing: it also runs in Node (tools/m3.mjs). `Flight` (mission2.js) has what all plane missions share.
import { R, clamp, smooth, geoOfDir } from '../sim/planet.js';
import { Flight, AIR_JET, CATCH, dot, cross, unit, list, at, ahead, toward, metres, minutes, steerTo, roll, glideIn } from './mission2.js';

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
export const GATES = [[3300, 350, 'Antarctic Peninsula'], [5100, 430, 'Antarctica'], [6900, 510, 'Past the South Pole'], [8700, 580, 'Antarctic coast']].map(([l, alt, name], i) => {
  const dir = on(l), way = toward(dir, on(l + 400)), [lat, lon] = geoOfDir(...dir);
  return { i, l, alt, name, dir, way, lat, lon, c: at(dir, alt) };
});
// Jet streams between the gates: rivers of wind that rise or sink. up: how fast the air moves (m/s); from, to: metres along
// the way; the wind eases in and out, and fades 60 m above and below the middle and 90 m to the side.
export const STREAMS = [{ from: 3750, to: 4650, up: 9 }, { from: 5500, to: 6500, up: -9 }, { from: 7300, to: 8300, up: 10 }].map((s, i) => {
  const g = GATES[i], n = GATES[i + 1]; return { ...s, i, alt: l => g.alt + (n.alt - g.alt) * clamp((l - g.l) / (n.l - g.l), 0, 1) };
});
export const DIVE = { l: 8700 + 2500, alt: 440 };     // where the dive should end

// How fast the air itself moves at a place (m/s, straight up or down).
export function streamAt(p, out) {
  const r = Math.hypot(p.x, p.y, p.z), u = [p.x / r, p.y / r, p.z / r], alt = r - R; let w = 0;
  if (alt > 200 && alt < 760) {
    const l = alongRound(u); for (const s of STREAMS) if (l > s.from && l < s.to) {
      const side = metres(u, on(l)), dh = Math.abs(alt - s.alt(l));
      w += s.up * smooth(s.from, s.from + 220, l) * (1 - smooth(s.to - 220, s.to, l)) * (1 - smooth(60, 130, side)) * (1 - smooth(60, 120, dh));
    }
  }
  out.x = u[0] * w; out.y = u[1] * w; out.z = u[2] * w; return out;
}

export const SPARKS = 3;
const TEXTS = {
  BREATH: { stamp: 'NOTHING TO BREATHE', why: 'A fire needs air. Above 520 m there is too little of it, so every spark there is wasted. Fall below the green line first, then light the engine.' },
  LEAF: { stamp: 'PAPER LEAF', why: 'The wings let go and the jet tumbled down like a falling leaf. Let go of the stick, push the rudder (Q/E) against the spin, then nose down: that brings the wind back over the wings.',
    touch: 'The wings let go and the jet tumbled down like a falling leaf. Let go of the stick: the nose drops by itself and brings the wind back over the wings. Then pull up gently.' },
};
const kmh = P => P.speed * 3.6, turning = P => Math.hypot(P.om.x, P.om.y, P.om.z);

const BEATS = [
  { id: 'start', gap: 0, note: 'A jet! No propeller: it swallows air, sets it on fire and throws it out the back. Throttle all the way up!', when: m => m.phase === 'ground' && !m.flown },
  { id: 'spool', gap: 3, note: 'Hear it whine? The heavy fan inside needs a few seconds to get up to speed. Then hold on!', when: (m, P) => m.phase === 'ground' && !m.flown && P.lit && P.throttle > 0.5 && P.speed < 25 },
  { id: 'green', gap: 1, note: 'Green! Lift the nose gently: pull back with {up}.', touch: 'Green! Drag the stick up gently to lift the nose.', when: (m, P) => m.phase === 'ground' && !m.flown && kmh(P) >= 145 },
  { id: 'air', gap: 1, note: 'It flies! Leave the throttle up and climb to the first paper gate, 350 m high.', when: (m, P) => m.phase === 'air' && m.next === 0 && P.agl > 15 },
  { id: 'streams', note: 'See the ribbons? They are rivers of wind. Blue ones lift you, orange ones push you down. Hold your line!', when: (m, P) => m.next === 1 && m.way > 3560 },
  { id: 'pole', note: 'All white: Antarctica! The South Pole is close on your right. From there, every way is north.', when: m => m.next === 2 && m.way > 5650 && m.way < 6600 },
  { id: 'dive', gap: 0, note: 'Now nose down! Dive to 450 m and gather speed.', when: m => m.stage === 'dive' },
  { id: 'pull', gap: 0, note: 'Fast enough! Pull up into a steep climb and hold it. The engine will go out: that’s the plan.', when: m => m.stage === 'pull' },
  { id: 'out', gap: 0, note: 'Click. Too little air up here: the fire is out. Let go of the stick and coast. Listen…', when: m => m.stage === 'coast' },
  { id: 'turning', gap: 4, note: 'You turn and turn! Up here there is no air to push on, so the stick can’t stop you.', when: (m, P) => m.stage === 'coast' && P.alt > 880 && turning(P) > 1 },
  { id: 'top', gap: 4, note: m => m.peak >= 1000 ? `${Math.round(m.peak).toLocaleString('en-US')} m: you touched space! No air, no wind, no sound. You float, because you and the jet fall together.` : `The top: ${Math.round(m.peak)} m! You float, because you and the jet fall together. Space begins at 1,000 m.`, when: (m, P) => m.stage === 'coast' && P.vRad < 0.5 && m.peak > 700 },
  { id: 'wait', gap: 5.5, note: 'Falling back into the air. Wait until you are under the green line, 520 m. Then press Space.', touch: 'Falling back into the air. Wait until you are under the green line, 520 m. Then tap the big button.', when: (m, P) => m.stage === 'coast' && P.vRad < -4 && P.alt < 800 },
  { id: 'now', gap: 0, note: 'Now! Press Space to light the engine.', touch: 'Now! Tap the button to light the engine.', when: (m, P) => m.stage === 'coast' && P.vRad < 0 && P.rho >= CATCH && P.alt < 520 },
  { id: 'africa', note: 'Africa’s rainforest below, then the Atlantic, Brazil, and home. Enjoy the ride!', when: m => m.stage === 'home' && m.way > 16500 && m.way < 21000 },
  { id: 'slow', note: 'Throttle all the way back now. A jet is slippery: it needs a long way to slow down.', when: (m, P) => m.stage === 'home' && m.left < 5200 && m.left > 1200 && P.throttle > 0.05 },
  { id: 'final', gap: 4, note: 'The strip! Flaps full (F), about 170 km/h, and follow the marker down the slope.', touch: 'The strip! Tap Flaps twice, about 170 km/h, and follow the marker down the slope.', when: m => m.stage === 'home' && m.joined },
  { id: 'flare', gap: 1.5, note: 'Throttle to zero and let go of the stick: the helper sets it down softly.', when: (m, P) => m.stage === 'home' && m.joined && P.agl < 24 && P.s > -420 },
  { id: 'brake', gap: 0, note: 'Down! Throttle to zero: the little parachute and the brakes do the rest.', when: m => m.phase === 'rollout' },
];

export class Mission3 extends Flight {
  constructor() {
    super({ title: 'Jet Leap', vehicle: 'jet', startHour: 8, beats: BEATS, spawn: -45, soft: 3.6, final: { s: -10, deg: 4.5, join: 1500 }, fails: TEXTS });
    this.route = [{ name: 'Home', kind: 'home', x: 0 }, ...GATES.map(g => ({ name: g.name, kind: 'gate', x: g.l / ROUND, ring: g.i })), { name: 'The leap', kind: 'leap', x: 11400 / ROUND, state: m => m.leapt || (m.stage === 'coast' && m.peak > 700) ? 'hit' : 'open' }, { name: 'Relight below 520 m', kind: 'spark', x: 13100 / ROUND, state: m => m.lights > 0 ? 'hit' : 'open' }, { name: 'Home', kind: 'home', x: 1 }];
    this.things = 'Gates'; this.air = AIR_JET; this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null;
    super.reset(keep);
    this.next = cp ? cp.next : 0; this.rings = cp ? cp.rings.slice() : GATES.map(() => 'open');
    // stage: gates → dive → pull → coast (fire out) → home. tries: sparks used since the fire went out; wasted: all that did nothing.
    this.stage = cp ? cp.stage : 'gates'; this.leapt = cp ? cp.leapt : false; this.best = cp ? cp.best : 0; this.wasted = cp ? cp.wasted : 0; this.lights = cp ? cp.lights : 0;
    this.peak = 0; this.tries = 0; this.dark = cp ? cp.dark : 0; this.spinT = 0; this.way = cp ? cp.way : 0; this.left = 9999; this.wasLit = !!cp;
  }
  start(P) { super.start(P); P.wind = streamAt; }
  remember(P, note, alt = 0) { this.save(P, { next: this.next, rings: this.rings.slice(), stage: this.stage, leapt: this.leapt, best: this.best, wasted: this.wasted, lights: this.lights, dark: this.dark, way: this.way, note }, alt); }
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
        const left = this.sparks === 1 ? 'One spark left.' : `${this.sparks} sparks left.`;
        this.say(P.relight === 'slow' ? `Only a click: the wind must turn the fan first. Nose down, faster than 220 km/h! ${left}` : `Only a click: still too little air. Wait until you are under 520 m. ${left}`);
      }
      if (P.agl < 45) return this.failWith(this.spinT > 1.5 ? 'LEAF' : 'BREATH', P);
    } else if (!this.wasLit) {
      this.wasLit = true;
      if (this.phase === 'air' && this.flown && this.stage === 'coast') {
        this.lights++; this.best = Math.max(this.best, this.peak);
        // A leap counts once the gates are behind (or when it went high enough anyway). A fire lost by accident is just lit again.
        if (this.next >= GATES.length || this.peak > 800) this.leapt = true;
        this.stage = this.leapt ? 'home' : this.before === 'coast' ? 'gates' : this.before; this.emit('relit', { peak: this.peak });
        const note = this.leapt ? 'Whoomph! It breathes again. Your place is saved. Now home: keep turning gently left.' : 'Whoomph! It breathes again. Stay under 650 m until the last gate, then comes the big leap.';
        this.say(note); this.remember(P, note);
      }
    }
    // A spin: the wings have let go and the jet tumbles round and round. It counts below ~700 m only: rolling over the
    // top of the leap is fun, and up there no pilot could stop it, for want of air.
    this.spinT = P.stalled && P.rho > 0.23 && turning(P) > 0.8 ? this.spinT + h : Math.max(0, this.spinT - h * 0.7);
    if (this.spinT > 8) return this.failWith('LEAF', P);

    // The gates: through the paper, or past it.
    const G = GATES[this.next];
    if (G) {
      const p = list(P.p), d = [p[0] - G.c[0], p[1] - G.c[1], p[2] - G.c[2]], side = dot(d, G.way), off = Math.sqrt(Math.max(0, dot(d, d) - side * side));
      if (this.prevSide != null && this.prevSide < 0 && side >= 0 && off < 700) this.gate(P, G, off < GATE_R - 1, off);
      else { this.prevSide = side; if (side > 60 && side < 3000 && off < 3000) this.gate(P, G, false, off); }
    } else if (this.stage === 'dive' && (P.alt < 470 || (P.speed > 142 && P.vRad < -5))) this.stage = 'pull';
    else if (this.stage === 'pull' && P.lit && P.alt < 330) this.stage = 'dive';
  }
  gate(P, G, ok, off) {
    this.rings[G.i] = ok ? 'hit' : 'miss'; this.next = G.i + 1; this.prevSide = null; this.aimAlt = null;
    this.emit('ring', { i: G.i, ok, off, hoop: { lat: G.lat, lon: G.lon, alt: G.alt } });
    if (G.i < GATES.length - 1) { this.say(ok ? ['Through the paper! The next gate is higher, 430 m.', 'Another one! Next: 510 m. The air is already half gone.', 'Three! The last gate is 580 m up. Stay under 650 m!'][G.i] : `Past the gate! No matter. The next one is ${GATES[G.i + 1].alt} m up.`); return; }
    this.stage = 'dive'; this.said.delete('dive'); this.said.delete('pull'); this.remember(P, 'Now nose down! Dive to 450 m and gather speed.');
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
  landed(st, P) { this.say('Home already? First the leap: take off again and climb until the engine goes out.'); }

  target(P = this.P) {
    if (this.phase !== 'air' || !P) return null;
    const G = GATES[this.next]; if (G && this.stage !== 'coast') return this.leadTo(P, G.dir, G.alt, { reach: 900 });
    const u = list(P.up), f = list(P.fwd), k = dot(f, u), flat = unit([f[0] - u[0] * k, f[1] - u[1] * k, f[2] - u[2] * k]);
    // Diving and leaping, the marker is a point ahead in the air: low for the dive, high for the leap.
    if (this.stage === 'dive') return at(on(this.way + 800), Math.max(400, P.alt - 150));
    if (this.stage === 'pull') return at(ahead(u, flat, 420), P.alt + 290);
    if (this.stage === 'coast') return null;
    if (this.stage === 'home') { if (this.left < 2600 || P.s > -this.final.join) return this.homeward(P); return this.leadTo(P, on(Math.min(this.way + 1500, ROUND - 1500)), clamp((this.left - 1500) * 0.085 + 118, 118, 330), { reach: 1100 }); }
    return this.homeward(P);
  }

  finish(P) {
    const hits = this.rings.filter(r => r === 'hit').length, best = Math.round(this.best);
    this.result = { done: true, clean: this.wasted === 0, ace: this.best > 800, gates: hits, total: GATES.length, height: best, dark: this.dark, wasted: this.wasted, fuel: P.fuel,
      descent: this.touch ? this.touch.descent : 0, time: this.t, best: { height: best }, rule: { height: 'max' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { return `Top of the leap ${d.height.toLocaleString('en-US')} m · ${Math.round(d.dark)} s without engine · gates ${d.gates} of ${d.total} · touchdown ${d.descent.toFixed(1)} m/s down · ${minutes(d.time)}`; }

  // The test pilot. `m.how`: { angle: how steep the leap is, early: tries the spark too high }.
  autopilot(P, m) {
    if (m.phase === 'ground' || m.phase === 'rollout') return roll(P, m);
    const how = m.how || {}, T = m.target(P), gamma = Math.asin(clamp(P.vRad / Math.max(P.speed, 20), -1, 1)) / D2R, level = clamp(P.bank * 0.05 - (P.rollRate || 0) * 0.02, -1, 1);
    if (m.stage === 'dive') return { throttle: 1, pitch: clamp((-13 - gamma) * 0.05, -0.5, 0.5), roll: steerTo(P, T).roll };
    if (m.stage === 'pull') return { throttle: 1, pitch: clamp(((how.angle ?? 34) - gamma) * 0.05, 0, 0.5), roll: level };
    if (m.stage === 'coast') {
      if (how.early ? P.vRad < 0 && P.alt < 760 - m.tries * 60 : P.rho >= CATCH && P.alt < 512 && P.vRad < 0) P.askRelight();
      return { throttle: 0.7, pitch: 0, roll: 0 };
    }
    if (m.stage === 'home' && m.joined) { P.flapCmd = 1; return glideIn(P, T, 168); }
    const a = steerTo(P, T, { bank: 45, up: clamp((P.speed - 60) * 0.8, 2, 24), down: 14 });   // climbs only as steeply as its speed allows
    const v = m.stage !== 'home' ? 999 : m.left > 5000 ? 460 : m.left > 3400 ? 330 : 230;
    return { ...a, throttle: m.stage === 'home' ? clamp((v - kmh(P)) * 0.02 + 0.3, 0, 1) : 1 };
  }
}
