// "Northern Lights": London → Tromsø, 4 km up the coast into the polar night. Three things to play with:
//   lighthouses: at three places two or three of them blink, each in a rhythm of its own. Ingrid names one (the strip on the note shows it, and one hears it): fly to that one.
//   A wrong one costs the way back, never the flight.
//   the lamps of Tromsø: a landing in the dark, under the northern lights.
//   the long exposure: the camera collects light for as long as the button is held. Every move draws itself into the picture, and just then the phone rings.
// Who says what: story/trips/aurora.js; what it looks like: view/trips/aurora.js.
import { R, LONDON, LANDING, START, TROMSO, Trip, ahead, clamp, cross, dot, geoOfDir, kmh, lasts, list, metres, minutes, smooth, toward, unit } from './trip.js';
import { dirOfGeo } from '../../sim/planet.js';
import { tr } from '../../story/lang.js';

// ---------- The lighthouses ----------
// A rhythm: '.' a short light, '-' a long one, then a longer dark. How long each lasts, in seconds.
export const BEAT = { '.': 0.3, '-': 1.05, gap: 0.32, rest: 1.25 };
export const lengthOf = r => [...r].reduce((s, c) => s + BEAT[c], 0) + BEAT.gap * (r.length - 1) + BEAT.rest;
// Is it lit t seconds after the beginning? And which of its lights is it (−1: dark)?
export const lightAt = (r, t) => { t = ((t % lengthOf(r)) + lengthOf(r)) % lengthOf(r); for (let i = 0, s = 0; i < r.length; i++) { const e = s + BEAT[r[i]]; if (t >= s && t < e) return i; s = e + BEAT.gap; } return -1; };
// Each group: its middle, the rhythms from left to right, which one is Ingrid's, what she says.
const G = [[57.2, 4.4, ['..-', '-'], 0, 'aurule'], [61.8, 2.8, ['-..', '..-', '--'], 0, 'autwo'], [66.6, 6.5, ['..-', '.-.', '-.-'], 1, 'authree']];
export const NEAR = 96, APART = 200, HIGH = [115, 115, 90];   // metres: so near one has to fly by; so far apart they stand
const mids = G.map(([la, lo]) => dirOfGeo(la, lo)), way = i => toward(mids[i], i + 1 < G.length ? mids[i + 1] : TROMSO.at), came = i => toward(mids[i], i ? mids[i - 1] : LONDON.at);
export const GROUPS = G.map(([la, lo, rhythms, right, says], i) => {
  const at = mids[i], back = came(i), on = way(i), dir = unit([0, 1, 2].map(k => on[k] - back[k])), side = cross(dir, at), n = rhythms.length;
  const spot = j => unit(ahead(at, side, (j - (n - 1) / 2) * APART)); return { i, at, dir, right, says, aim: unit(ahead(at, side, (right + (right ? -0.5 : 0.5) - (n - 1) / 2) * APART)), lights: rhythms.map((rhythm, j) => ({ i, j, rhythm, at: spot(j), late: j * 1.37 + i * 0.6, good: j === right })) };
});
export const LIGHTS = GROUPS.flatMap(g => g.lights);
export const lit = (L, t) => lightAt(L.rhythm, t + L.late) >= 0;

// ---------- The long exposure ----------
export const NEED = 10, ENOUGH = 0.62, SHARP = 0.22, RING = [2.6, 8.4];   // seconds of light; the least that makes a picture; how much shaking a sharp one bears; when the phone rings
const again = m => m.again;

const BEATS = [
  ...START('auup'),
  { id: 'hello', gap: 0.6, tell: 'auhello', when: (m, P) => P.speed > 6 && !again(m) },
  { id: 'rule', gap: 0.6, tell: 'aurule', when: (m, P) => m.phase === 'air' && P.agl > 12 && m.leg === 0 },
  { id: 'why', gap: 1, tell: 'auwhy', when: m => m.leg === 3 && m.sky > 0.55 && !again(m) },
  { id: 'down', gap: 1, tell: 'audown', when: m => m.leg === 3 && m.left < 1500 },
];
const LOOK = { cruise: 255 }, SLOWLY = { es: 'Más despacio, y mirá', en: 'Slower, and look' };

export class Aurora extends Trip {
  constructor() {
    super({ title: { es: 'La aurora boreal', en: 'Northern Lights' }, startHour: 12.9, tune: { burn: 0.0065 }, from: LONDON, goal: TROMSO, cruise: 125, sink: 1500, final: { s: -10, deg: 4.5, join: 620, in: 40 }, way: GROUPS.map(g => [g.lights[g.right].at, 125, NEAR]), beats: BEATS,
      fails: { SPLASH: { why: { es: '¡Al mar oscuro! De noche no se ve qué cerca está el agua.', en: 'Into the dark sea! At night one cannot see how near the water is.' } } } });
    let s = 0, a = LONDON.at; const xs = GROUPS.map(g => { s += metres(a, g.at); a = g.at; return s / this.length; });
    this.things = 'Lights'; this.route = [{ name: 'London', kind: 'home', x: 0 }, ...xs.map((x, i) => ({ name: 'A lighthouse', kind: 'lamps', x: Math.min(x, 0.9), ring: i })), { name: 'Tromsø', kind: 'home', x: 1 }]; this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null; super.reset(keep); this.rings = cp?.rings?.slice() || GROUPS.map(() => 'open'); this.strays = cp?.strays || 0; this.sky = cp?.sky || 0; this.lost = false; this.wrong = null; this.shot = null; this.hand = false; this.named = null; this.photo = null;
    if (cp && this.leg < 3) this.name(this.leg);
  }
  mark(P) { this.save(P, { rings: this.rings.slice(), strays: this.strays, sky: this.sky }, 110); }

  // ---------- Finding the way ----------
  // The rhythm Ingrid has named: which one, and since when it is heard.
  name(i, line) { this.named = { rhythm: GROUPS[i].lights[GROUPS[i].right].rhythm, i, since: this.t + (line ? Math.max(0.3, lasts(line) - 0.5) : 0.3) }; this.emit('rhythm', this.named); }
  tell(id) { super.tell(id); if (id === 'aurule') this.name(0, id); }
  watch(P) {
    const u = list(P.up); if (this.phase === 'air' && this.leg < 3 && this.flown) this.seek(u, P);
    let s = 0, a = u; for (const w of this.way.slice(this.leg)) { s += metres(a, w[0]); a = w[0]; } this.togo = s + metres(a, this.goal.at); this.homing = this.leg >= 3 && this.flown; this.left = metres(u, this.goal.at); this.timeAt(...geoOfDir(...u));
  }
  seek(u, P) {
    const g = GROUPS[this.leg], d = g.lights.map(l => metres(u, l.at)), j = d.indexOf(Math.min(...d)), L = g.lights[j]; if (!this.named) { if (d[j] < 700) this.name(this.leg); else return; }
    if (this.lost && d[g.right] < NEAR * 1.7) return this.found(g, g.lights[g.right], P);   // on the way back it need not be so close
    if (d[j] < NEAR) {
      if (L.good) return this.found(g, L, P);
      if (this.wrong !== L) { this.wrong = L; this.strayed(g, 'auwrong'); this.emit('fjord', L); }
    } else if (d[j] > NEAR * 1.6 && this.wrong) this.wrong = null;
    if (!this.lost && dot(toward(g.at, u), g.dir) * metres(g.at, u) > 170 && metres(g.at, u) < 900) this.strayed(g, 'aupast');
  }
  strayed(g, line) { this.lost = true; if (this.rings[g.i] === 'open') { this.rings[g.i] = 'miss'; this.strays++; } this.aimAlt = null; this.tell(line); this.name(g.i, line); }
  found(g, L, P) {
    const ok = this.rings[g.i] === 'open'; if (ok) this.rings[g.i] = 'hit'; this.leg++; this.lost = false; this.wrong = null; this.aimAlt = null; this.emit('ring', { i: g.i, ok: true, hoop: { lat: 0, lon: 0, alt: 40, dir: L.at, r: 8 }, quiet: true }); this.emit('lamp', L);
    if (this.leg < 3) { this.tell(GROUPS[this.leg].says); this.name(this.leg, GROUPS[this.leg].says); } else { this.named = null; this.emit('rhythm', null); this.tell('ausky'); } this.mark(P);
  }
  // The marker leads to where the lights are, between the right one and a wrong one, and near them it goes away. After a wrong turn it shows the right one.
  target(P = this.P) {
    if (this.phase !== 'air' || !P) return null; if (this.leg >= 3) return super.target(P); const g = GROUPS[this.leg], u = list(P.up);
    if (this.lost || this.sure) {
      const L = g.lights[this.pick ?? g.right].at, d = metres(u, L), f = list(P.fwd), to = toward(u, L); if (this.lost) { if (d < 540 && dot(f, to) < 0.5) this.out ||= unit(ahead(u, unit(f.map((x, i) => x - u[i] * dot(f, u))), 900)); else if (d > 600 || dot(f, to) > 0.8) this.out = null; } else this.out = null;
      return this.leadTo(P, this.out || L, HIGH[g.i], { reach: 500 });   // a jet cannot turn on the spot: first on a little, then round
    }
    return metres(u, g.aim) > 430 ? this.leadTo(P, g.aim, HIGH[g.i], { reach: 900 }) : null;
  }
  // The arrows lead to where the lighthouses stand, and there they end: which one it is, the eyes have to find out. After a wrong turn they show the right one.
  goalNow(P) {
    if (this.phase !== 'air') return null; if (this.leg >= 3) return this.runway; const g = GROUPS[this.leg], u = list(P.up); if (this.lost) return g.back ||= this.spotOf(g.lights[g.right].at, g, NEAR * 0.5);
    return metres(u, g.aim) > (this.goal2 === g.gate ? 430 : 520) && dot(toward(g.at, u), g.dir) < 0.2 ? g.gate ||= this.spotOf(g.aim, g, 40) : null;
  }
  goalAfter() { return null; }
  spotOf(c, g, r) { return { c, n: g.dir, alt: HIGH[g.i], r, line: 0.3, easier: 1, bare: true }; }
  get helps() { return this.leg < 3 ? LOOK : null; }
  asks(P, W, easy) { if (this.leg < 3 && !easy && this.named && kmh(P) > 330) return { act: 'slow', text: SLOWLY }; if (this.leg < 3 && !W) return null; }
  kid(P, now) {   // a child that has found the right light with its eyes
    const g = GROUPS[this.leg]; if (!g || this.skyWay || this.phase !== 'air') return; const u = list(P.up), f = list(P.v), L = g.lights[this.how.wrong === this.leg && !this.wrong ? (g.right + 1) % g.lights.length : g.right].at, t = toward(u, L), a = Math.atan2(dot(cross(f, t), u), dot(f, t)) * 57.3; now.x = Math.abs(a) > 5 ? -Math.sign(a) : 0; now.y = 0;
  }
  get speedWanted() { return this.leg < 2 ? 260 : this.leg < 3 ? 235 : 190; }
  // how: { wrong: 1 } it takes a wrong light there · { past: 1 } it flies between them · { lets, shakes, answers } what it does with the camera
  how = {};
  autopilot(P, m) {
    if (this.shot) { this.pose(); return { throttle: 0, pitch: 0, roll: 0 }; }
    const g = GROUPS[this.leg]; this.sure = true; this.pick = null; if (g && !this.lost && this.how.wrong === this.leg) this.pick = (g.right + 1) % g.lights.length; if (g && !this.lost && this.how.past === this.leg) this.sure = false;
    const a = super.autopilot(P, m); this.sure = false; this.pick = null; return a;
  }

  // ---------- The sky ----------
  fly(h) { const want = this.leg < 2 ? 0 : this.leg < 3 ? 0.3 : 1; this.sky += clamp(want - this.sky, -h, h * (want === 1 ? 0.13 : 0.03)); }

  // ---------- The picture ----------
  // light: how much the film has drunk (0 … 1) · shake: how much it was moved · jolt: how far off the camera is just now (it swings back)
  aim() { this.shot = { go: null, open: false, light: 0, shake: 0, jolt: 0, t: 0, tries: 0, ring: false, shown: 0, keep: 0, free: false }; this.emit('tripod', true); }
  // Something moved the camera. k: how hard (1: a push).
  nudge(k) { const s = this.shot; if (!s?.open) return; s.shake += 0.25 * k; s.jolt = Math.min(1.6, s.jolt + k); this.emit('jolt', k); }
  // Who answers the phone lets go of the camera.
  pickUp() { const s = this.shot; if (!s?.open || !s.ring) return; this.nudge(1.4); s.answered = true; this.hand = false; }
  expose(h) {
    const s = this.shot; s.t += h; s.jolt *= Math.exp(-3.2 * h); if (!this.hand) s.free = true;
    if (!s.open) {
      if (s.shown) { s.shown += h; if (s.keep && s.shown > 1.2 && (s.keep -= h) <= 0) return this.keep(); }
      if (this.hand && s.free && (!s.shown || s.shown > 0.9) && !s.kept) { Object.assign(s, { open: true, light: 0, shake: 0, jolt: 0, t: 0, ring: false, shown: 0, keep: 0, free: false, answered: false }); s.tries++; this.emit('shutter', true); }
      return;
    }
    s.light = Math.min(1, s.light + h / NEED); const ring = s.t > RING[0] && s.t < RING[1]; if (ring !== s.ring) { s.ring = ring; this.emit('ringing', ring); if (ring && !this.said.has('auring')) { this.said.add('auring'); this.tell('auring'); } }
    if (s.light < 1 && this.hand) return;
    if (s.light < 1) s.shake += 0.1; if (s.ring) { s.ring = false; this.emit('ringing', false); }
    s.open = false; s.shown = 1e-6; s.free = false; this.emit('shutter', false);
    if (s.light < ENOUGH) return this.tell('audark');
    if (s.shake > SHARP) { s.keep = lasts('aushaky') + 4.5; return this.tell('aushaky'); }
    s.keep = 1.4;
  }
  keep() { const s = this.shot; s.kept = true; s.keep = 0; this.photo = { light: s.light, shake: s.shake, sharp: s.shake <= SHARP, tries: s.tries }; this.emit('picture', this.photo); s.go?.(); }
  staying(h, P) { super.staying(h, P); if (this.shot) this.expose(h); }
  get button() { const s = this.shot; if (!s || s.kept) return super.button; if (s.shown && s.light >= ENOUGH && s.shake <= SHARP) return null; return s.open ? { text: `${Math.max(1, Math.ceil(NEED * (1 - s.light)))}`, small: tr({ es: 'no te muevas', en: 'hold still' }), icon: 'camera', ready: true } : { text: tr(s.shown ? { es: '¿Otra vez?', en: 'Again?' } : { es: '¡Apretá!', en: 'Hold!' }), small: tr(this.byTouch ? { es: 'y no sueltes', en: 'press and hold' } : { es: 'espacio, sin soltar', en: 'hold Space' }), icon: 'camera', ready: !s.shown || s.light < ENOUGH }; }
  press() { return this.shot && !this.shot.kept ? true : super.press(); }
  best() { return !!this.shot?.kept; }   // the picture for the album
  // The test pilot at the camera.
  pose() {
    const s = this.shot, H = this.how; if (s.open) { const first = s.tries === 1; if (first && H.lets && s.t > H.lets) this.hand = false; if (first && H.shakes && s.t > 3 && !s.bumped) { s.bumped = true; this.nudge(H.shakes); } if (first && H.answers && s.ring && s.t > 4) this.pickUp(); return; }
    this.hand = s.kept ? false : !s.shown ? s.t > 1 : s.light < ENOUGH ? s.shown > 2.5 : s.shake > SHARP && !H.content ? s.shown > 2.5 : false;
  }

  // ---------- With Ingrid ----------
  arrive(P) {
    this.tank = P.fuel; const setUp = { jump: () => this.shot || this.aim() }, shoot = { hold: go => { if (!this.shot) this.aim(); if (this.shot.kept) go(); else this.shot.go = go; } }, over = { jump: () => { this.shot = null; this.hand = false; this.emit('tripod', false); } };
    this.visit(this.again ? [{ wait: 0.4 }, { jump: () => this.stand(P, TROMSO, P.fuel) }, setUp, { tell: 'auhold' }, shoot, { tell: 'augood' }, over] : [{ wait: 0.4 }, { jump: () => this.stand(P, TROMSO, P.fuel) }, { tell: 'auhi' }, setUp, { tell: 'auhold' }, shoot, { tell: 'augood' }, over, { papers: 'tos', tell: 'austamp' }, { call: 'aucoffee' }], () => this.finish(P));
  }
  finish(P) {
    const time = this.t - this.rested, p = this.photo || { light: 0, sharp: false, tries: 0 }; this.result = { done: true, clean: this.strays === 0, ace: p.sharp && p.light >= 0.98, strays: this.strays, photo: p, fuel: this.tank, descent: this.touch?.descent || 0, time, best: { time: Math.round(time) }, rule: { time: 'min' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const n = d.strays, l = Math.round(d.photo.light * NEED), t = minutes(d.time); return tr({ es: `${n ? `${n} ${n > 1 ? 'faros confundidos' : 'faro confundido'}` : 'Los tres faros encontrados'} · ${l} segundos de luz, ${d.photo.sharp ? 'sin temblar' : 'con un temblor'} · ${t}`, en: `${n ? `${n} lighthouse${n > 1 ? 's' : ''} mixed up` : 'All three lighthouses found'} · ${l} seconds of light, ${d.photo.sharp ? 'and not one shake' : 'with a wobble'} · ${t}` }); }
}
export const mission = () => new Aurora();
export { R, smooth };
