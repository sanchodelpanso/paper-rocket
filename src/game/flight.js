// One rocket flight: the rocket, the legs of the mission one after the other, checkpoints, warp, fails and results.
// Pure rules, no drawing, so tools/rocket.mjs can fly every mission in Node. A leg is an object of functions:
//   enter(f) · tick(f, h) about every 1/120 s · event(f, type, d) from the rocket · action(f) → what Space does now ·
//   note(f) → the sticky note (a "!" in front: it cannot wait, whoever is speaking is cut short) · radio: whose face stands beside the notes, or a function of f · show(f) → which gauges are out · pace(f) → how fast time runs · auto(f, h) → test pilot
import { Rocket, D2R } from '../sim/rocket.js';
import { BUILDS, PARTS } from '../sim/parts.js';
import { LAUNCH, breeze } from '../sim/launchSite.js';
import { R, heightDir, WATER, dirOfGeo } from '../sim/planet.js';
import { spaceOfWorld, worldOfSpace } from '../sim/celestial.js';
import { coast } from '../sim/guide.js';
import { elements, predict, pointAt, GM_MOON, SPACE } from '../sim/orbit.js';
import { cross, dot, len, unit, flat, mul, add, mad, sub } from '../sim/vec.js';
import { AIR } from '../sim/size.js';
import { LINES, WHO, lasts } from '../story/lines.js';

export const H = 1 / 120;
const up0 = LAUNCH.dir, east = unit(sub(dirOfGeo(LAUNCH.lat, LAUNCH.lon + 0.05), dirOfGeo(LAUNCH.lat, LAUNCH.lon - 0.05))), north = cross(up0, east);   // world axes at the pad
export const clampN = (x, a, b) => Math.min(b, Math.max(a, x));
export const m0 = x => Math.round(x).toLocaleString('en');
// How long a trip took, in words: "3 days and 1 hour".
export const tripTime = h => { const d = Math.floor(h / 24), k = Math.floor(h % 24), n = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`; return !d ? n(k, 'hour') : k ? `${n(d, 'day')} and ${n(k, 'hour')}` : n(d, 'day'); };

export class Flight {
  // def: a mission of rocketMissions.js · ids: the stack built in the workshop, bottom first
  constructor(def, ids, { from = null, free = false, known = null } = {}) {
    this.def = def; this.id = def.id; this.ids = ids; this.free = free; this.known = known; this.fns = []; this.assist = true;
    this.ctl = { tilt: 0, side: 0, push: 0 }; this.throttle = 1; this.real = 0; this.heard = new Set(); this.telling = null; this.hushT = 0; this.reset(from);
  }
  on(fn) { this.fns.push(fn); return this; }
  emit(type, d) { for (const f of this.fns) f(type, d); }

  reset(from = null) {
    const d = this.def, b = BUILDS[this.id]; this.over = false; this.fail = null; this.result = null; this.saved = null; this.count = 0; this.speedUp = 1; this.goal = null; this.said = ''; this.sayT = 0; this.path = null; this.pathT = 0; this.throttle = 1; this.drift = null; this.finale = 0;
    this.m = { leg: 0, lift: null, top: 0, shots: {}, laps: 0, maxHeat: 0, used: 0, flags: {} };   // plain data: goes into the checkpoint
    this.k = new Rocket(d.vehicle || this.ids, { qMax: b?.qMax || 3600 * AIR, assist: true, tune: { ...d.tune } }); this.k.on((t, x) => this.event(t, x));
    const brg = (d.bearing ?? 90) * D2R; this.east = add(mul(north, Math.cos(brg)), mul(east, Math.sin(brg)));   // downrange, world axes
    d.start(this, from); this.leg.enter?.(this); this.save(true);
  }
  // On the pad at space time t.
  onPad(t) { const h = heightDir(...up0); this.k.pad(up0, h + LAUNCH.deck, this.def.bearing ?? 90, t); this.k.wind = (alt, u) => this.windAt(alt, u); }
  // Wind in the space frame (m/s): the mission's own, and the breeze round the buildings for whoever hangs under a parachute.
  windAt(alt, u) {
    let w = mul(this.east, this.def.wind?.(alt) || 0); const c = this.k.s.chute; if (c && !c.flop && alt < 52) { const d = worldOfSpace(u, this.k.s.t), [a, b] = breeze(dot(d, east) * R, -dot(d, north) * R); w = add(w, add(mul(east, a), mul(north, -b))); } return spaceOfWorld(w, this.k.s.t);
  }
  get leg() { return this.def.legs[this.m.leg]; }
  next() { this.m.leg++; this.goal = null; this.speedUp = 1; this.path = null; this.pathT = 0; if (!this.leg) return; this.leg.enter?.(this); this.save(); }
  save(quiet) { this.saved = JSON.stringify({ m: this.m, k: this.k.save(), thr: this.throttle, drift: this.drift }); if (!quiet) this.emit('checkpoint', this.leg.name); }
  retry() { const s = JSON.parse(this.saved); this.m = s.m; this.k.load(s.k); this.k.ctl.throttle = 1; this.throttle = s.thr; this.drift = s.drift; this.over = false; this.fail = null; this.result = null; this.count = 0; this.goal = null; this.speedUp = 1; this.path = null; this.pathT = 0; this.finale = 0; this.leg.resume?.(this); this.emit('retry'); }

  // Go on from a state saved in an earlier flight (Mission 12 again, from the Moon). Anything wrong with it: stay where we are.
  jump(s) { const was = this.saved; try { this.saved = s; this.retry(); if (!this.leg) throw 0; this.known = null; } catch { this.saved = was; this.known = null; this.retry(); } }

  // ---------- Time ----------
  // dt real seconds → space seconds that went by.
  advance(dt) {
    this.real += dt; this.talk(dt); if (this.sayT > 0) this.sayT -= dt; if (this.over === 'fail') return this.fail.after > (this.failT = (this.failT || 0) + dt) ? this.run(dt) : 0;
    const k = this.k; if (this.count > 0) { const a = Math.ceil(this.count / 0.7); this.count -= dt; const b = Math.ceil(Math.max(0, this.count) / 0.7); if (a !== b) this.emit('count', b); if (this.count <= 0) { this.count = 0; k.ignite(); } }
    if (this.goal) return this.skip(dt); if (this.speedUp > 1 && k.canWarp() && !this.drift) { const w = k.warp(Math.min(dt * this.speedUp, 40)); this.leg.tick?.(this, w); this.look(dt); return w; }
    return this.run(dt * (this.speedUp > 1 ? Math.min(this.speedUp, 4) : 1));
  }
  // In steps of about H that end exactly at the moment of the picture. With steps of a fixed length the ship was drawn up to 8 ms behind its picture, each time by another bit, and the whole world trembled round it.
  run(dt) { const all = dt * (this.leg.pace?.(this) ?? 1), n = all > 0 ? Math.max(1, Math.ceil(all / H - 0.05)) : 0, h = all / n; let spent = 0; for (let i = 0; i < n; i++) { this.step(h); spent += h; if (this.over === 'fail' && !this.fail.after) break; } this.look(dt); return spent; }
  step(h) {
    const k = this.k, s = k.s; k.ctl.tilt = this.ctl.tilt; k.ctl.side = 0; k.ctl.throttle = this.leg.lever ? this.leg.lever(this) : this.throttle; if (this.drift) { this.leg.fly(this, h); this.leg.tick?.(this, h); return; }
    k.step(h); this.m.top = Math.max(this.m.top, s.apex); this.leg.tick?.(this, h);
  }
  // Fast-forward to a moment: eases in and out, stops there. goal: { t: space time, done }
  skipTo(t, done, most = 96) { this.goal = { t, t0: this.k.s.t, done, v: 1, most }; this.emit('warp', true); }
  stopSkip() { if (!this.goal) return; this.goal = null; this.emit('warp', false); }
  skip(dt) {
    const g = this.goal, k = this.k, left = g.t - k.s.t, span = g.t - g.t0; const air = !k.canWarp() && !this.drift, free = !k.s.on && !k.s.clamp && !k.s.landed && !k.s.dead && !this.over; if (left <= 0.02 || (air && !free)) { this.goal = null; this.emit('warp', false); g.done?.(); return 0; }
    const most = Math.max(6, Math.min(g.most, span / 7)), v = g.v = Math.min(g.v + (most / 1.6) * dt, most, Math.max(1.5, left * 1.1)), w = Math.min(left, v * dt), did = this.drift ? (this.leg.fly(this, w), w) : air ? this.run(Math.min(w, dt * 6) / (this.leg.pace?.(this) ?? 1)) : k.warp(w); this.speedNow = air ? Math.min(v, 6) : v; if (air) return did; this.leg.tick?.(this, did); this.look(dt); return did;
  }
  // The path ahead, a few times a second: { pts, apex, apexT, hit, el, moon }
  look(dt) { this.pathT -= dt; if (this.pathT > 0 || this.drift) return; this.pathT = this.k.s.on ? 0.12 : 0.4; this.path = this.leg.path ? this.leg.path(this) : this.ahead(); }
  ahead() { const k = this.k, s = k.s; if (s.clamp || s.landed) return null; const el = k.orbitNow; if (s.body === 'earth' && (el.rp < R + SPACE - 40 || k.alt < SPACE)) { const c = coast(k, { dur: 420, past: true }); return { kind: 'fall', ...c, el }; } return { kind: 'orbit', el, apex: el.ra - R }; }

  // ---------- What happens ----------
  event(type, d) { if (type === 'liftoff') this.m.lift = this.k.s.t; this.leg?.event?.(this, type, d); if (!this.over || type !== 'dead') this.emit(type, d); if (type === 'dead') this.broke(d); if (type === 'heavy') this.lose('STILL HERE', `This rocket weighs more than its engine can push. It needs to be lighter, or the engine stronger.`, 1.2); }
  broke(why) { const L = this.leg.lost?.(this, why); if (L) return this.lose(...L); if (why === 'crumple') this.lose('CRUMPLED', 'Fast and low, the air pushed harder than the skin could take. Throttle down while the push needle is in the red.', 1); if (why === 'burn') this.lose('TOASTED', 'The flames got round the shield. Keep the blunt end facing the glow, within 15 degrees.', 1); if (why === 'glass') this.lose('SHATTERED', this.ids.includes('fairing') ? 'Down here the air is thick, and it hit the glass like a wall. Wait until you are above ' + m0(800 * AIR) + ' m.' : 'The glass stood out in the wind, and down here the air hits like a wall. It needs a fairing around it, all the way up to ' + m0(800 * AIR) + ' m.', 1); if (why === 'foil') this.lose('TORN FOIL', 'The rushing air tore the thin gold foil to shreds. The lander needs its shells until the air is thin, above ' + m0(800 * AIR) + ' m.', 1); if (why === 'roast') this.lose('HOT SEAT', 'The flame came out right on top of the part below it. An engine belongs at the very bottom of its stage, under its tank.', 1); }
  lose(stamp, why, after = 1.6) { if (this.over) return; this.hush(); if (this.free) { this.over = 'fail'; } this.over = 'fail'; this.failT = 0; this.goal = null; this.fail = { stamp, why, after }; this.k.s.on = false; this.emit('fail', this.fail); }
  // extra.tell: the line that ends the flight; the card waits until it has been said. extra.papers: the stamp for the pilot's book
  win(got, extra = {}) { if (this.over) return; this.over = 'done'; this.goal = null; this.speedUp = 1; this.result = { done: true, ...got, ...extra }; if (extra.tell && !this.free) { this.tell(extra.tell); this.result.wait = Math.max(this.result.wait ?? 2.8, lasts(extra.tell) + 0.9); } this.emit('done', this.result); }
  say(text, secs = 4) { this.said = text; this.sayT = secs; this.hush(); }
  get note() { if (this.sayT > 0) return this.said; const n = this.over ? '' : this.leg?.note?.(this) || ''; if (n[0] === '!') { this.hush(); return n.slice(1); } return this.telling ? LINES[this.telling.id] : n; }

  // ---------- The story ----------
  // def.tale: spoken lines (story/lines.js), each once in a flight, in a quiet moment: [{ id, when: f => true, gap: seconds of silence before it }]. Nobody talks over somebody else.
  get who() { if (this.telling && !(this.sayT > 0)) return this.telling.who; const r = this.leg?.radio ?? this.def.radio; return (typeof r === 'function' ? r(this) : r) || 'beto'; }
  tell(id) { if (!LINES[id]) return; this.heard.add(id); this.telling = { id, who: WHO[id], left: lasts(id) + 0.35 }; this.sayT = 0; this.emit('tell', id); }
  hush() { if (!this.telling) return; this.telling = null; this.hushT = 0; this.emit('hush'); }
  talk(dt) {
    if (this.telling) { if ((this.telling.left -= dt) <= 0) { this.telling = null; this.hushT = 0; } return; } this.hushT += dt; if (this.free || this.over || this.sayT > 0 || !this.def.tale) return;
    for (const b of this.def.tale) if (!this.heard.has(b.id) && this.hushT >= (b.gap ?? 1) && b.when(this)) return this.tell(b.id);
  }
  get action() { if (this.over) return null; if (this.goal) return { id: 'stop', label: 'Stop here', sub: 'back to normal time', run: () => this.stopSkip() }; if (this.count > 0) return { id: 'count', label: String(Math.ceil(this.count / 0.7)), off: true }; return this.leg.action?.(this) || null; }
  act() { const a = this.action; if (!a) return false; if (a.off) { if (a.why) this.say(a.why, 3); this.emit('refuse'); return false; } a.run(); this.emit('act', a.id); return true; }
  second() { const a = !this.over && this.leg.extra?.(this); if (!a || a.off) return false; a.run(); this.emit('act', a.id); return true; }
  point(mode) { const k = this.k; if (this.over) return; if (this.leg.points && this.leg.points(this)?.includes(mode)) { if (this.leg.aim) this.leg.aim(this, mode); else k.s.mode = mode; this.emit('point', mode); } }
  launch() { if (!this.k.s.clamp || this.k.s.on || this.count) return; this.count = 2.1; this.emit('count', 3); }

  // ---------- Where it is, seen from the pad ----------
  // x metres downrange, z metres to the side (south), h height above the sea
  get local() { return this.spot(this.k.s.r, this.k.s.t); }
  // The same of any place r in space at time t.
  spot(r, t) { const d = worldOfSpace(unit(r), t), x = Math.atan2(dot(d, this.east), dot(d, up0)) * R, z = Math.asin(clampN(dot(d, cross(this.east, up0)), -1, 1)) * R; return { x, z, h: len(r) - R, d: Math.acos(clampN(dot(d, up0), -1, 1)) * R }; }
  // A place downrange of the pad, in world axes: { x, z, h } → [x, y, z]
  place(x, z, h) { const a = x / R, s = cross(this.east, up0); return mul(unit(add(add(mul(up0, Math.cos(a)), mul(this.east, Math.sin(a))), mul(s, z / R))), R + h); }
  get T() { return this.m.lift === null ? 0 : this.k.s.t - this.m.lift; }
}
export { elements, predict, pointAt, GM_MOON, PARTS, R, WATER, heightDir, D2R, spaceOfWorld, worldOfSpace, cross, dot, len, unit, flat, mul, add, mad, sub };
