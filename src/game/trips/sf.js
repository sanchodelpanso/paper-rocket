// "The High Road": home → San Francisco, 19.5 km on one tank. Two things to play with on the way:
//   the green line on the route ribbon shows how far the tank would take him (Trip.reach): too short low down, long enough up high, and
//   over the equator warm wet air stands in towers of thunder. Four rows of them, each with a gap; inside one the wind throws the plane about.
// Who says what: story/trips/sf.js; what it looks like: view/trips/sf.js.
import { AIR, R } from '../../sim/size.js';
import { tr } from '../../story/lang.js';
import { ASK } from '../guide.js';
import { LANDING, LANE, SF, START, Trip, ahead, dot, list, metres, minutes, smooth, toward, unit, cross } from './trip.js';

// ---------- The towers ----------
// The way as the crow flies, and places beside it: `d` metres from home, `w` metres to the right.
const WAY = toward([0, 1, 0], SF.at), SIDE = cross(WAY, [0, 1, 0]);
export const beside = (d, w) => unit(ahead(ahead([0, 1, 0], WAY, d), SIDE, w));
// Each row: where it stands, where its gap is, and what stands left and right of it (metres from the gap's middle, radius).
// They grow as high as the air lets them: AIR times as high as on a planet with half the air, and so much broader that the way between them stays a pass.
export const ROWS = [[8400, 0, [-300, 182], [312, 198], [-690, 186]], [9800, 85, [-330, 208], [300, 174], [700, 200]], [11200, -20, [-306, 186], [326, 208], [-730, 214]], [12600, 50, [-310, 188], [310, 182], [690, 170]]];
export const ROW = ROWS.map(([d, w, ...t], i) => ({ i, d, at: beside(d, w), towers: t.map(([x, r]) => ({ row: i, at: beside(d + ((x * 7) % 90), w + x), r, out: Math.sign(x), outer: Math.abs(x) > 500, top: (Math.abs(x) > 500 ? 1220 : 1290) + (Math.abs(x * 13) % 80) })) }));
export const TOWERS = ROW.flatMap(r => r.towers);   // out: the side of the gap a tower stands on, −1 left, +1 right · outer: another one stands between it and the gap
export const WAY_ON = at => { const f = toward(at, SF.at); return [f, cross(f, at)]; };   // straight on and to the right, from a place on the way

const BEATS = [
  ...START('sfup'),
  { id: 'climb', gap: 3, tell: 'sfclimb', when: (m, P) => m.phase === 'air' && P.agl > 40 },
  { id: 'high', gap: 1, tell: 'sfhigh', when: (m, P) => m.phase === 'air' && P.alt > LOW && m.enough },
  { id: 'towers', gap: 0.5, tell: 'sftowers', when: m => m.leg === 0 && m.nextRow < 2300 },
  { id: 'hit', gap: 0, tell: 'sfhit', when: m => m.hits > 0 },
  { id: 'through', gap: 1, tell: 'sfthrough', when: m => m.leg >= ROWS.length },
  ...LANDING('sfdown'),
], LOW = 380 * AIR, CRUISE = 1060, UP = { es: 'Subí hasta que se ponga verde', en: 'Climb until it turns green' };

export class ToSF extends Trip {
  constructor() {
    super({ title: { es: 'El camino alto', en: 'The High Road' }, startHour: 10.5, goal: SF, cruise: CRUISE, way: ROW.map(r => [r.at, null, 90]), beats: BEATS, hoops: true, fails: { GLIDER: { why: { es: 'Se acabó la nafta. Abajo el aire es espeso y te frena: subí temprano.', en: 'The tank ran dry. Low down the thick air holds you back: climb early.' } } } });
    this.things = 'Gaps'; this.line = true; this.route = [{ name: 'Home', kind: 'home', x: 0 }, ...ROW.map((r, i) => ({ name: 'Between the thunderclouds', kind: 'cloud', x: r.d / this.length, ring: i })), { name: 'San Francisco', kind: 'home', x: 1 }]; this.reset();
  }
  reset(keep = false) { const cp = keep ? this.checkpoint : null; super.reset(keep); this.rings = cp?.rings?.slice() || ROW.map(() => 'open'); this.hits = cp?.hits || 0; this.inside = null; this.nextRow = 9e3; this.open = null; this.range = null; this.enough = false; }
  mark(P, more = {}) { this.save(P, { rings: this.rings.slice(), hits: this.hits, ...more }, more.on ? 0 : 380); }

  watch(P) {
    super.watch(P); const u = list(P.up); this.nextRow = this.leg < ROWS.length ? metres(u, ROW[this.leg].at) : 9e9;
    if (this.phase === 'air') { const r = this.reach(P); this.range = this.range == null ? r : this.range + (r - this.range) * 0.05; this.enough = this.range > this.togo * 1.02 || this.homing; }
  }
  passed(W, i, P) { if (this.rings[i] === 'open') this.rings[i] = 'hit'; this.emit('ring', { i, ok: this.rings[i] === 'hit', hoop: { ...ROW[i], lat: 0, lon: 0, alt: P.alt, dir: ROW[i].at }, quiet: true }); if (i === 0 || i === ROWS.length - 1) this.mark(P); }

  // Inside a tower: the air shoots up and shakes. The wind is what pushes the plane, and what the picture shows.
  fly(h, P) {
    if (!P.wind) P.wind = (p, out) => this.storm(p, out);
    const u = list(P.up); let t = null; if (this.leg <= ROWS.length) for (const T of TOWERS) if (Math.abs(T.row - this.leg) <= 1 && P.alt < T.top && metres(u, T.at) < T.r * 0.84) t = T;   // (what is seen of them reaches about that far: view/standing.js)
    if (t && t !== this.inside) { this.hits++; this.rings[t.row] = 'miss'; this.emit('storm', t); } this.inside = t;
  }
  storm(p, out) {
    out.x = out.y = out.z = 0; const l = Math.hypot(p.x, p.y, p.z), u = [p.x / l, p.y / l, p.z / l]; if (dot(u, ROW[1].at) < 0.7) return out;
    for (const T of TOWERS) { const d = metres(u, T.at); if (d > T.r || l > R + T.top + 20) continue; const k = 1 - smooth(T.r * 0.55, T.r, d), up = k * (16 + 9 * Math.sin(this.t * 5.1 + T.r)), s = k * 9 * Math.sin(this.t * 3.7 + T.r * 2); out.x += u[0] * up + SIDE[0] * s; out.y += u[1] * up + SIDE[1] * s; out.z += u[2] * up + SIDE[2] * s; }
    return out;
  }
  // Too low, the tank does not reach: the line at the top shows it, and that is the one thing to do.
  asks(P, W) { if (this.leg === 0 && !this.enough && P.alt < LOW && P.agl > 25) return { act: 'up', text: UP, now: this.t - this.saidAt > 3 }; if (P.alt > LANE.high + 20) return { act: 'down', text: ASK.dive, now: true }; }
  best(P) { return this.leg === 2 && this.nextRow < 420; }   // the picture for the album
  autopilot(P, m) { const a = super.autopilot(P, m); if (this.how.low && this.phase === 'air' && this.leg < 9) { this.cruise = 70; } return a; }
  how = {};

  // ---------- With June ----------
  arrive(P) {
    this.tank = P.fuel;
    if (this.again) return this.finish(P); this.box = null;
    this.visit([{ wait: 0.4 }, { jump: () => this.stand(P, SF, P.fuel) }, { tell: 'sfhello' }, { button: { text: { es: '¡Abrila!', en: 'Open!' }, icon: 'box' }, then: () => { this.box = this.t; this.emit('unload'); }, for: 2.6 }, { tell: 'sftea' }, { papers: 'sf', tell: 'sfstamp' }, { papers: 'jet', tell: 'sfjets' }, { tell: 'sfgran' }], () => this.finish(P));
  }
  finish(P) {
    const time = this.t - this.rested; this.result = { done: true, clean: this.hits === 0, ace: this.tank >= 0.1, fuel: this.tank, hits: this.hits, descent: this.touch?.descent || 0, time, best: { time: Math.round(time), fuel: Math.round(this.tank * 100) }, rule: { time: 'min', fuel: 'max' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { const km = (this.length / 1000).toFixed(1), f = Math.round(d.fuel * 100), n = d.hits; return tr({ es: `${km.replace('.', ',')} km con un tanque, sobró el ${f}% · ${n ? `${n} ${n > 1 ? 'nubes de tormenta tocadas' : 'nube de tormenta tocada'}` : 'ninguna tormenta tocada'} · ${minutes(d.time)}`, en: `${km} km on one tank, ${f}% left · ${n ? `${n} thundercloud${n > 1 ? 's' : ''} touched` : 'past all the thunder'} · ${minutes(d.time)}` }); }
}
export const mission = () => new ToSF();
