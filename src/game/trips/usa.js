// "Four Postcards": San Francisco → New York, with the camera of June's grandmother. Seventy years ago she took four pictures from her plane; the player flies to the same four
// places in the sky and takes them again. Getting there is flying; the picture is photography (the user's wish, 25 Dec 2026: one cannot do both at once): near each place the autopilot takes the plane
// (`auto`, `steer`), time runs slowly, and the keys, the stick or a finger turn the camera (`aim`). The old picture hangs in the air where it was taken (view/trips/usa.js), small from afar, and grows as she comes nearer:
// he turns the camera to it, and presses when it fills the finder. How well the two pictures fit is measured, not guessed: `compare` looks at eight places on the ground, through his camera and through hers.
// Who says what: story/trips/usa.js. The old pictures are photographs of the game itself: `node tools/postcards.mjs` takes them again when the land has changed.
import { dirOfGeo } from '../../sim/planet.js';
import { LANDING, NY, R, SF, START, Trip, ahead, at, clamp, cross, dot, heading, heightDir, list, metres, minutes, onStrip, placeOn, toward, unit, smooth, steerTo } from './trip.js';
import { WAYS, ontoLine } from './curve.js';
import { lane } from '../guide.js';
import { tr } from '../../story/lang.js';

// lat, lon: the place in the air · to: which way she flew (0 north, 90 east) · up: how high over the ground below (m) · turn: which way her camera looked, degrees to the right of that · from: where his looks first
export const CARDS = [
  { id: 'rock', turn: 0, from: 28, name: 'Rocky Mountains', called: { es: 'Montañas Rocosas', en: 'Rocky Mountains' }, lat: 46.6, lon: -117.6, to: 150, up: 140, fact: 'usrock' },
  { id: 'canyon', turn: 0, from: -30, name: 'Grand Canyon', called: { es: 'Gran Cañón', en: 'Grand Canyon' }, lat: 38.2, lon: -112, to: 150, up: 120, join: -600, fact: 'uscanyon' },
  { id: 'river', turn: 0, from: 32, name: 'Missouri', called: { es: 'Río Misuri', en: 'Missouri' }, lat: 38.74, lon: -96.24, to: 45, up: 130, join: -620, fact: 'usriver' },
  { id: 'lake', turn: 0, from: -30, name: 'Lake Michigan', called: { es: 'Lago Míchigan', en: 'Lake Michigan' }, lat: 42.19, lon: -89.45, to: 62, up: 130, join: -460, fact: 'uslake' },
].map((c, i) => { const dir = dirOfGeo(c.lat, c.lon), along = heading(dir, c.to); return { ...c, i, at: [...dir], along, right: cross(along, dir), get alt() { return this.h ??= heightDir(...dir) + c.up; } }; });
export const FILM = 10, CLICK = 25, GOOD = 50, SHARP = 88, SEE = 560, GONE = 170;   // pictures on the film · how much must fit before the camera clicks (%) · the same place · a sharp one · from how far before the place he looks through the camera (m), and how far behind it
export const FRAME = { h: 0.64, wide: 1.5, fov: 44 }, DIP = -17;   // the finder in the middle of the picture: how high it is (a share of the window's height), its width to its height, and how much the whole picture sees from top to bottom (degrees) · how far down she looked (degrees)
const TURNS = [8, 27], REACH = { az: 62, up: 6, down: -44 };   // how fast the camera turns, at first and when one holds on (degrees a second), and how far (degrees)
const JOIN = -700;   // where the straight way in begins (m)
// The pictures are taken low down. But the first way is a long one: there she climbs over the clouds, and comes down again in good time (metres of height for every metre of way).
const OVER = [720, 0, 0, 0], DOWN = 0.19;
// In easy flying the climb has a goal of its own: far out over the ocean and as high as that, with the Rocky Mountains to the right. From there it is one long curve down to her first picture. (metres before that place, to the right of her line there, height)
const DAY = 0.2;
const PEAK = [2200, 1500, 720], UPWARD = { cruise: 430, rises: 0.32, sinks: 0.2, up: 17 }, AWAY = { rises: 0.32, sinks: 0.18, up: 17 }, ONWARD = { cruise: 380, rises: 0.3, sinks: 0.21 };
const HOME_WAYS = [[1, 0, 0], [1, -200, 60], [0.86, 0, 90], [0.86, -200, 150], [0.75, -200, 250], [1, 300, 0]];   // the curves onto the last line: slower by then, so they may be tighter

// Eight places on the ground that stood in her picture: straight lines of sight from her camera, down to the land.
const D2R = Math.PI / 180, wrap = a => a - Math.round(a / 360) * 360;
// The way a camera looks at her place: az degrees to the right of the way she flew, el degrees up.
export const lookOf = (c, az, el) => c.along.map((x, i) => (x * Math.cos(az * D2R) + c.right[i] * Math.sin(az * D2R)) * Math.cos(el * D2R) + c.at[i] * Math.sin(el * D2R));
const RAYS = [4, -5].flatMap(el => [-16, -5, 5, 16].map(az => [az, el]));
function marks(c) {
  if (c.marks) return c.marks; const eye = at(c.at, c.alt), out = [];
  for (const [az, el] of RAYS) {
    const w = lookOf(c, c.turn + az, DIP + el); let p = eye;
    for (let d = 40; d < 1100; d += 8) { p = eye.map((x, i) => x + w[i] * d); const r = Math.hypot(...p); if (r - R < heightDir(...p.map(x => x / r))) break; } out.push(p);
  } return c.marks = out;
}
// How far off his picture is from hers: by how many degrees the eight places stand elsewhere in it. x: how far past her place he is (m), aim: { az, el } where his camera looks.
export function compare(c, x, aim) {
  const eye = at(placeOn(c, x, 0), c.alt); let s = 0, az = 0, el = 0;
  marks(c).forEach((m, i) => { const to = m.map((v, k) => v - eye[k]), l = Math.hypot(...to), da = wrap(Math.atan2(dot(to, c.right), dot(to, c.along)) / D2R - aim.az) - RAYS[i][0], de = Math.asin(dot(to, c.at) / l) / D2R - aim.el - RAYS[i][1]; s += da * da + de * de; az += da / 8; el += de / 8; });
  const off = Math.sqrt(s / 8); return { off, az, el, fit: Math.round(100 * clamp(1.04 - off / 15, 0, 1)) };
}

const flying = m => m.phase === 'air', BEATS = [
  ...START('usup'),
  { id: 'coast', gap: 2, tell: 'uscoast', when: (m, P) => flying(m) && P.agl > 45 },
  { id: 'find', gap: 0.3, tell: 'usfind', when: m => m.finder || flying(m) && !m.leg && m.x > -SEE - 680 && m.x < 0 && Math.abs(m.w) < 500 },   // just before the first finder opens: once it is open, the prompts have the word
  ...LANDING('usdown'),
];

const SLOW = { cruise: 315, rises: 0.3, sinks: 0.2 }, FIND = { es: 'Girá la cámara hasta su foto', en: 'Turn the camera to her picture' }, WAIT = { es: 'Esperá a que llene el visor', en: 'Wait until it fills the finder' }, SHOOT = { es: '¡Ahora, la foto!', en: 'Now, the picture!' }, YOURS = { es: '¡El avión es tuyo!', en: 'You have the plane!' };
export class Postcards extends Trip {
  constructor() {   // tune: with two more tanks under the wings, because pictures are taken low down, where the air is thick
    super({ title: { es: 'Cuatro postales', en: 'Four Postcards' }, startHour: 15.6, from: SF, goal: NY, way: CARDS.map(c => [c.at]), beats: BEATS, cruise: 420, own: true, final: { s: -10, deg: 4.5, join: 1000, in: 40 }, tune: { burn: 0.0078 }, fails: { GLIDER: { why: { es: 'Se acabó la nafta. Volando rápido, el jet toma muchísimo.', en: 'The tank ran dry. At full speed she drinks a lot.' } } } });
    this.x = -1e6; this.things = 'Postcards'; this.route = [{ name: 'San Francisco', kind: 'home', x: 0 }, ...CARDS.map((c, i) => ({ name: c.name, kind: 'camera', x: this.lengthTo(i) / this.length, ring: i })), { name: 'New York', kind: 'home', x: 1 }]; this.reset();
  }
  lengthTo(n) { let s = 0, a = SF.at; for (const c of CARDS.slice(0, n + 1)) { s += metres(a, c.at); a = c.at; } return s; }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null; super.reset(keep); this.rings = cp?.rings?.slice() || CARDS.map(() => 'open'); this.pics = cp?.pics?.slice() || CARDS.map(() => 0); this.film = cp?.film ?? FILM;
    this.aim = null; this.turning = 0; this.handT = -9; this.still = null;
    this.climbed = false; this.finder = false; this.seen = false; this.tries = 0; this.back = false; this.path = this.lost = null; this.fit = 0; this.look = null; this.shotAt = -9; this.album = this.filling = null; this.sinceNo = -99;
  }
  get card() { return this.leg < CARDS.length && this.film > 0 ? CARDS[this.leg] : null; }
  get nth() { return this.pics.filter(p => p >= GOOD).length; }

  watch(P) {
    super.watch(P); if (!this.climbed && this.phase === 'air') { const u = list(P.up), G = this.outpost; this.climbed = this.leg > 0 || this.finder || dot(u.map((x, i) => x - G.c[i]), G.n) > 0 || this.t > 110; } if (this.leg === 0) this.far0 = metres(list(P.up), CARDS[0].at);
    const c = this.card; if (!c || this.phase !== 'air') { this.finder = false; if (this.leg < CARDS.length && !this.film) { while (this.leg < CARDS.length) this.goOn('miss'); this.tell('usfilm'); } return; }
    const { x, w } = onStrip(P, c), far = metres(list(P.up), c.at), head = dot(list(P.fwd), c.along); this.x = x; this.w = w;
    const was = this.finder; this.finder = was ? x < (this.pics[c.i] >= GOOD ? 60 : GONE) && x > -1500 : far < 1100 && x > -SEE && x < -90 && Math.abs(w) < 420 && head > 0.5;   // once he looks through the camera, the autopilot brings him past the place
    if (this.finder) { this.seen = true; if (!was) { this.aim = { az: c.from, el: -5 }; this.turning = 0; this.emit('camera', true); } } else if (was) this.handOver();
    if (this.seen && !this.finder && x > 0) {   // past it
      this.seen = false; if (this.pics[c.i] >= GOOD) this.goOn('hit'); else if (this.tries++ || P.fuel < 0.35) this.goOn('miss', true); else { this.lost = this.t; this.path = null; this.tell('usmiss'); }
    } else if (this.lost != null) { const W = this.path, away = W?.i != null && this.t - this.lost > 3 && Math.hypot(W.pts[W.i][0] - onStrip(P, W.c).x, W.pts[W.i][1] - onStrip(P, W.c).w) > 200, back = dot(list(P.v), toward(list(P.up), c.at)); if (back > 0.4 * P.speed || away) { this.lost = null; this.path = null; this.back = true; } else { const n = CARDS[this.leg + 1], q = n && onStrip(P, n); if (this.t - this.lost > 16 || !n || q.x > -SEE - 40 && metres(list(P.up), n.at) < 1100) this.goOn('miss'); } }   // turned round? Then her picture waits for him. Else on to the next one
    else if (this.back && far > 2600 && dot(list(P.v), toward(list(P.up), c.at)) < 0) this.goOn('miss', true);
  }
  // ---------- The autopilot flies while he takes pictures ----------
  get auto() { return this.phase === 'air' && !this.busy && (this.finder || this.t < this.handT); }
  handOver() { this.finder = false; this.handT = this.t + 0.7; this.emit('camera', false); }
  // Always onward: toward her line and along it, never in a circle, and over what stands in the way. After the picture straight on, until his hands have the stick again.
  steer(P) {
    const c = this.finder && this.card; if (!c) return { throttle: 0.55, pitch: clamp(-P.vRad / 60, -0.3, 0.3), roll: clamp(P.bank * 0.05, -1, 1) };
    const { x, w } = onStrip(P, c), T = placeOn(c, x + 330, w * 0.25), low = Math.max(...[80, 190, 330].map(d => heightDir(...placeOn(c, x + d, w * (1 - 0.75 * d / 330))))) + 45;
    const a = steerTo(P, at(T, Math.max(c.alt, low)), { bank: this.lean, up: 26, down: 16 }); return { ...a, throttle: clamp((330 - P.speed * 3.6) * 0.02 + 0.3, 0, 1) };
  }
  // Time runs slowly for him who looks through the camera, slowest where her place is. The view may hold it nearly still (two pictures side by side).
  get slow() { return this.still ?? (this.finder ? this.x < -260 ? 0.6 : this.x < -110 || this.x > 45 ? 0.4 : 0.2 : 1); }
  set slow(v) { this.still = v === 1 ? null : v; }
  // Keys or stick turn the camera, slowly at first and then faster. Up is up: a camera is no control stick. A finger or the mouse drags the picture (`drag`, view/trips/usa.js).
  turn(h, w) {
    const A = this.aim, real = h / this.slow, up = (w?.y || 0) * (this.nose || 1), push = Math.max(Math.abs(w?.x || 0), Math.abs(up)); this.turning = push > 0.1 ? Math.min(1, this.turning + real / 0.8) : 0;
    const L = this.look, near = L ? smooth(3, 15, Math.hypot(L.az, L.el)) : 1;   // close to her picture the camera turns slowly, or small hands swing past it
    if (push > 0.1) { const v = (TURNS[0] + (TURNS[1] - TURNS[0]) * this.turning) * (0.38 + 0.62 * near) * real; this.look2(A.az + (w.x || 0) * v, A.el + up * v); }
    else if (L && L.off < 9) { const v = (1 + (this.aid || 0) * 4) * real; this.look2(A.az + clamp(this.look.az, -v, v), A.el + clamp(this.look.el, -v, v)); }   // let go close to it, it slides into place; faster for who has missed a few
  }
  look2(az, el) { this.aim.az = clamp(az, -REACH.az, REACH.az); this.aim.el = clamp(el, REACH.down, REACH.up); }
  drag(az, el) { if (this.finder && this.aim) { this.look2(this.aim.az + az, this.aim.el + el); this.moved = this.t; } }
  get aimAtCard() { return this.lost != null ? CARDS[this.leg + 1] : this.card; }
  goOn(how, say) {
    const i = this.leg; this.rings[i] = how; this.help(how === 'hit' ? -0.1 : 0.17); if (this.finder) this.handOver(); this.leg++; this.tries = 0; this.seen = this.finder = this.back = false; if (this.lost == null) this.aimAlt = this.path = null; this.lost = null; this.emit('next', i); if (say) this.say({ es: 'No importa. ¡Vamos a la próxima!', en: 'Never mind. On to the next one!' });
    if (how === 'hit') this.save(this.P, { rings: this.rings.slice(), pics: this.pics.slice(), film: this.film }, 220);
  }
  fly(h, P) { const c = this.card; if (this.finder && c) { this.turn(h, this.wish); this.x = onStrip(P, c).x; this.look = compare(c, this.x, this.aim); this.fit = this.look.fit; } else this.fit = 0; }

  // ---------- The camera ----------
  get button() {
    if (this.busy) return super.button; if (!this.finder || this.winding) return null; const near = this.fit >= CLICK;
    return { ready: this.fit >= GOOD, small: tr({ es: `quedan ${this.film}`, en: `${this.film} left` }), text: tr(!near ? { es: 'Buscá', en: 'Look' } : { es: '¡Foto!', en: 'Click!' }), icon: 'camera' };
  }
  get winding() { return this.t - this.shotAt < 0.9; }   // an old camera: after each picture the film has to be wound on
  press() {
    if (this.busy) return super.press(); const c = this.card; if (!this.finder || !c || this.winding || this.fit < CLICK) return false;
    const fit = this.fit, had = this.pics[c.i], first = had < GOOD && fit >= GOOD; this.film--; this.shotAt = this.t; if (fit > had) this.pics[c.i] = fit; this.emit('shot', { i: c.i, fit, best: fit > had, id: c.id });
    if (first) this.tell(c.fact); if (fit >= SHARP) this.goOn('hit'); else if (fit < GOOD && !had && this.t - this.sinceNo > 9) { this.sinceNo = this.t; this.tell('usnot'); } return true;
  }
  best(P) { return this.rings[1] === 'hit' && this.leg === 2 && this.t - this.shotAt > 0.12 && this.t - this.shotAt < 2; }   // the picture for the album

  // ---------- Where the marker points ----------
  get speedWanted() { return this.leg < CARDS.length ? this.phase === 'air' && this.P?.agl < 60 ? 520 : 330 : this.homing && this.left > 1500 ? 262 : super.speedWanted; }
  // Easy flying and the arrows: through her place in the air, along the line on which she flew. While the finder is open, her picture shows the way.
  get outpost() { if (this.outpost_) return this.outpost_; const c = CARDS[0], at2 = ahead(c.at, unit(c.along.map((x, i) => c.right[i] * PEAK[1] - x * PEAK[0])), Math.hypot(PEAK[0], PEAK[1])), a = SF.at, k = dot(a, at2); return this.outpost_ = { c: at2, n: unit(at2.map((x, i) => x * k - a[i])), alt: PEAK[2], r: 60, line: 0, easier: 1, bare: true }; }
  goalNow(P) { if (this.phase !== 'air') return null; if (this.leg === 0 && !this.climbed && !this.finder) return this.outpost; const c = this.aimAtCard; return c ? this.lineOf(c) : this.runway; }
  // The sun goes at a fifth of its pace: day in San Francisco, and still day in New York, or the land lies dark when she is high over it.
  pace() { return DAY; }
  get hour() { return (this.startHour + this.t / 60 * DAY) % 24; }
  get clock() { return super.clock - this.t * (1 - DAY); }
  // On the last leg she climbs just as high as there is room to come down again, for one look back over the lake.
  get runway() { const L = super.runway, P = this.P; if (!P) return L; const x = Math.max(0, this.left - 1500); L.dive = 0.17; L.cruise = Math.max(140, Math.min(420, (P.alt / 0.26 + 110 / 0.17 + x) / (1 / 0.26 + 1 / 0.17))); return L; }
  goalAfter() { if (this.leg === 0 && !this.climbed && this.phase === 'air') return this.lineOf(CARDS[0]); return this.phase === 'air' && this.lost == null && CARDS[this.leg + 1] && this.card ? this.lineOf(CARDS[this.leg + 1]) : null; }
  lineOf(c) { return (this.lines ||= [])[c.i] ||= lane({ at: c.at, way: c.along, air: true, jet: true, join: -(c.join || JOIN), slope: 1e-4, half: 14, room: GONE, cruise: OVER[c.i], dive: DOWN, top: c.alt }); }
  get plain() { return this.finder || !!this.still; }
  get helps() { return this.homing ? this.left > 1800 ? AWAY : null : this.leg === 0 && !this.finder ? !this.climbed ? UPWARD : this.far0 > 2600 ? ONWARD : SLOW : SLOW; }   // her places lie close together: fast, one turns past them in ever wider circles
  asks() {
    if (this.finder) return this.winding || this.still ? null : this.fit >= SHARP ? { act: 'shoot', text: SHOOT, now: true } : this.look && Math.hypot(this.aim.az - CARDS[this.leg].turn, this.aim.el - DIP) > 6 ? { act: 'aim', text: FIND, now: true } : { act: 'wait', text: WAIT, now: true };
    if (this.phase === 'air' && this.handT > 0 && !this.still && this.t < this.handT + 2.2) return { act: 'path', text: YOURS, now: true };
  }
  target(P = this.P) { return this.finder ? null : this.lead(P); }   // in the finder the old picture shows the way
  // Along a curve a jet can fly, onto the line on which she flew, and through her place in the air. Who strays gets a new one.
  lead(P) {
    const c = this.aimAtCard; if (this.phase !== 'air' || !P || !c) return super.target(P); const low = c.alt < 170 && !this.finder ? 170 : c.alt, W = this.path, left = W?.c === c ? (W.pts.length - W.i) * 20 - GONE - 900 : 0, up = clamp(c.alt + (left - 500) * DOWN, low, Math.max(low, Math.min(OVER[c.i], P.alt + 220))), u = list(P.up), f = list(P.fwd);
    if (P.over < 40 && this.leg === 0 && !this.path) return this.leadTo(P, ahead(u, unit(f.map((v, i) => v - u[i] * dot(f, u))), 600), 120);
    const k = this.leadTo(P, this.along2(P, c, c.join || JOIN), up, { reach: 1000, clear: 30, look: 500 }), Q = this.path;
    k.dist = Math.max(0, (Q.pts.length - 1 - Q.i) * 20 - 900); return k;   // how far her place really is along the curve (it runs on for 900 m): without it the movie camera waits behind the plane for a goal that never comes
  }
  along2(P, c, join) {
    const { x, w } = onStrip(P, c); let W = this.path?.c === c ? this.path : null; const off = i => Math.hypot(W.pts[i][0] - x, W.pts[i][1] - w); if (W) while (W.i < W.pts.length - 1 && off(W.i + 1) <= off(W.i)) W.i++;
    if (!W || off(W.i) > 240 && !this.finder && this.lost == null) {
      this.path = W = { c, i: 0, ...ontoLine(x, w, this.flat(c, P), join, 900, c === this.goal ? 560 : clamp(P.speed ** 2 / 8, 900, 1600), c === this.goal ? HOME_WAYS : c.i ? WAYS : WAYS.slice(0, 10)) };
    }
    return this.spot(c, ...W.pts[Math.min(W.i + Math.round(Math.max(240, P.speed * 3.1) / 20), W.pts.length - 1)]);
  }
  toStrip(P, st) {   // the same for the strip at the end, on a shorter last line than the high flights have
    const f = this.final, J = st.s0 + f.in - f.join, { x, w } = onStrip(P, st), slope = Math.tan(f.deg * D2R); if (!this.joined && x > J - 700 && x < st.s0 - 260 && Math.abs(w) < 45 + (st.s0 - x) * 0.1 && dot(list(P.fwd), st.along) > 0.94) this.joined = true;
    if (this.joined) return this.approach(P, st, f); return this.leadTo(P, this.along2(P, st, J), Math.max(st.top + f.join * slope, Math.min(170, (this.left - 1500) * 0.1 + 110)), { reach: 1000 });
  }
  // Where the nose points on the flat map round her place: 0 = the way she looked.
  flat(c, P) { const u = list(P.up), f = list(P.fwd), a = onStrip({ up: P.up }, c), q = ahead(u, unit(f.map((v, i) => v - u[i] * dot(f, u))), 50), b = onStrip({ up: { x: q[0], y: q[1], z: q[2] } }, c); return Math.atan2(b.w - a.w, b.x - a.x); }
  spot(c, x, w = 0) { return placeOn(c, x, w); }

  // The test pilot turns the camera like a hand would, and presses when the two pictures begin to part again. how: typical mistakes (tools/trip.mjs)
  autopilot(P, m) {
    if (this.busy || this.phase !== 'air' || !this.card) return super.autopilot(P, m); const h = this.how, late = h.late || 0, a = this.finder ? this.steer(P) : super.autopilot(P, m); this.wish = null;
    if (this.finder && !h.idle) { if (!h.lost) this.wish = this.hand(h.off || 0); if (this.fit > (this.peak || 0)) { this.peak = this.fit; this.peakT = this.t; } const go = h.early ? this.fit > 30 : this.fit >= 96 && !late || this.peak > 40 && this.fit < this.peak - 2 && this.t - this.peakT >= late || h.mash; if (go && this.t - this.shotAt > 1) { this.peak = 0; this.press(); } } else this.peak = 0;
    if (h.wobble) { a.roll = clamp(a.roll + h.wobble * Math.sin(this.t * 0.9), -1, 1); a.pitch = clamp(a.pitch + 0.4 * h.wobble * Math.sin(this.t * 0.63), -1, 1); } if (h.fast) a.throttle = 1; return a;
  }
  // Which keys bring the camera to her picture. off: how many degrees beside it this hand is content
  hand(off = 0, dead = 0.7) { const c = CARDS[this.leg], A = this.aim, e = [c.turn + off - A.az, DIP - A.el], k = e.map(v => Math.abs(v) < dead ? 0 : clamp(v / 4, -1, 1)); return { x: k[0], y: k[1] * (this.nose || 1), go: false }; }
  how = {}; lean = 52;
  // Easy flying's test child: turns the camera there with whole keys, and takes the picture when it is sharp, or when it begins to part again.
  kid(P, now, C) {
    if (!this.finder || this.winding) { this.greenT = 0; return; } const f = this.fit, c = CARDS[this.leg], A = this.aim, h = 1 / 120 / this.slow, F = this.fingers ||= [{ on: 0, tap: 0, wait: 0 }, { on: 0, tap: 0, wait: 0 }], ok = 1 + (C?.dead || 7) / 7, lead = 4 + 8 * (C?.late || 0.35);
    now.x = C.finger(h, F[0], c.turn - A.az, ok, 9, 0.11, lead); now.y = C.finger(h, F[1], DIP - A.el, ok, 9, 0.11, lead) * (this.nose || 1);
    this.greenT = f >= SHARP ? this.greenT + 1 / 120 / this.slow : 0; if (this.greenT > (C?.late || 0.35) || f >= GOOD && f < SHARP && this.x > 25) this.press();   // when it turns green and says so, or when it has grown too big
  }

  // ---------- New York ----------
  staying(h, P) { super.staying(h, P); if (this.filling != null && P.fuel < 1) P.refuel(Math.min(1, P.fuel + h / 2.4)); }
  arrive(P) {
    this.tank = P.fuel; const show = { run: () => { this.album = this.t; this.emit('album'); } }, fill = { button: { text: { es: '¡Llenalo!', en: 'Fill her up!' }, icon: 'drum' }, then: () => { this.album = null; this.filling = this.t; this.emit('fuel'); }, for: 2.6 };
    if (this.again) return this.visit([{ wait: 0.4 }, { jump: () => this.stand(P, NY, this.tank) }, show, fill], () => this.finish(P));   // she has said it all before; but the album is new
    this.visit([{ wait: 0.4 }, { jump: () => this.stand(P, NY, this.tank) }, { tell: 'ushello' }, show, { tell: this.nth === 4 ? 'usall' : this.nth ? 'ussome' : 'usnone' }, fill, { papers: 'ny', tell: 'usstamp' }], () => this.finish(P));
  }
  finish(P) {
    const time = this.t - this.rested, sum = this.pics.reduce((a, b) => a + b, 0) / 4, all = this.pics.every(p => p >= GOOD); this.album = null;
    this.result = { done: true, clean: all, ace: this.pics.every(p => p >= SHARP), fuel: this.tank, descent: this.touch?.descent || 0, time, pics: this.pics.slice(), best: { fit: Math.round(sum), time: Math.round(time) }, rule: { fit: 'max', time: 'min' } }; this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const n = d.pics.filter(p => p >= GOOD).length, all = n ? d.pics.map(p => p >= GOOD ? `${p}%` : '–').join(' · ') : ''; return tr({ es: `${n} de 4 postales${n ? `, como las vio ella: ${all}` : ''} · ${minutes(d.time)}`, en: `${n} of 4 postcards${n ? `, as she saw them: ${all}` : ''} · ${minutes(d.time)}` }); }
}
export const mission = () => new Postcards();
