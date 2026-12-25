// What every plane mission shares (`Flight`): strips to land on, taking off, landing, what can go wrong, the notes, stops with
// people, and a simple test pilot. Rules only, no drawing: it also runs in Node (tools/loop3d.mjs, m2.mjs, trip.mjs).
import { M1, R, WATER, clamp, smooth, dirOf, dirOfGeo, geoOfDir, heightDir } from '../sim/planet.js';
import { tOfClock, sunElevation, solarHours } from '../sim/celestial.js';
import { WHO, lasts, words } from '../story/lines.js';
import { JET as JETPLANE } from '../sim/physics3d.js';
import { tr } from '../story/lang.js';
import { ASK, JET_LANE, PRESS, TAP, WHY, jetHome, lane } from './guide.js';
import { wayTo } from './way.js';
import { ahead, at, cross, dot, list, metres, toward, unit } from './onSphere.js';

const D2R = Math.PI / 180;
export * from './onSphere.js';
// The highest ground within `len` metres ahead.
const ridge = (up, way, len) => { let h = WATER; for (let d = 60; d <= len; d += 90) { const p = ahead(up, way, d); h = Math.max(h, heightDir(p[0], p[1], p[2])); } return h; };

// ---------- Strips ----------
// The home strip. The jet is allowed the whole flat meadow (its wheels need more room than the mown part).
export const HOME = { id: 'home', s0: -90, s1: 300, half: 14 };
// How far along a strip the plane is, and how far to its right (metres from the strip's middle; home counts like M1).
export function onStrip(P, st) {
  if (st === HOME) return { x: P.s, w: P.w };
  const u = list(P.up); return { x: Math.asin(clamp(dot(u, st.along), -1, 1)) * R, w: Math.asin(clamp(dot(u, st.right), -1, 1)) * R };
}
export const within = (P, st, more = 0) => { const p = onStrip(P, st); return p.x >= st.s0 - more && p.x <= st.s1 + more && Math.abs(p.w) <= st.half + more && (st === HOME || dot(list(P.up), st.at) > 0); };

// A strip away from home: a deck that floats on the sea, on ice or on low piles, or a bank of earth on dry land.
//   dir: its middle · way: the unit vector along which one lands · length, width in metres
//   kind: how it is drawn (view/airfield.js) · top: how high its surface lies; on land ('earth') just over the highest ground below it
export function field({ id, name, dir, way, length = 340, width = 30, kind = 'sea', top = null, ...more }) {
  const at = unit(dir), along = unit(way.map((x, i) => x - at[i] * dot(way, at)));
  return { id, name, kind, at, along, right: cross(along, at), s0: -length / 2, s1: length / 2, half: width / 2, top: top ?? (kind === 'earth' ? null : WATER + (kind === 'ice' ? 1.5 : 2)), ...more };
}
export const placeOn = (st, x, w = 0) => { const p = ahead(st.at, st.along, x); return w ? unit(ahead(p, unit(st.right), w)) : p; };
// Where a plane stands while it is unloaded: near the beginning, on the side of the huts (view/airfield.js builds them there).
export const STAND = 38, besides = st => clamp(st.half - 9, 0, 14);
// How high the surface of a strip on dry land has to lie. Known once the ground is there.
export function topOf(st) {
  if (st.top == null) { let h = WATER; for (let x = st.s0 - 6; x <= st.s1 + 6; x += 6) for (let w = -st.half - 2; w <= st.half + 2; w += 4) h = Math.max(h, heightDir(...placeOn(st, x, w))); st.top = h + 0.4; }
  return st.top;
}
// How long a line of the story lasts (seconds): as spoken, or as read.
export { lasts };

// A strip away from home as a goal for the way in the sky (way.js). touch: how far behind its beginning one touches down.
const LANES = new Map();
export function laneOf(st, { touch = 62, jet = false, ...o } = {}) {
  if (st === HOME) return jetHome(); const k = jet ? 'jet' : 'racer'; let L = LANES.get(st); if (!L) LANES.set(st, L = {});
  return L[k] ||= { ...lane({ at: placeOn(st, st.s0 + touch), way: st.along, half: st.half, room: st.s1 - st.s0 - touch - 40, ...(jet ? JET_LANE : {}), ...o }), top: topOf(st) };
}

export const FAILS = WHY;

// ---------- What all the later plane missions share ----------
export class Flight {
  constructor(o) {
    Object.assign(this, { vehicle: 'racer', title: '', startHour: 15, spawn: M1.spawnS, soft: 3, beats: [], strips: [HOME], from: HOME, goal: HOME, who: 'beto', tune: null, final: { s: 10, deg: 5, join: 900 } }, o);
    this.listeners = []; this.checkpoint = null; this.rings = []; this.next = 0;
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, data) { if (type === 'done' && this.dry) data.ace = false;   /* he ran dry, and the tank was filled up for him in the air: that costs the gold */
    if (type === 'ring' && !data.school) this.help(data.ok ? -0.1 : 0.17); for (const f of this.listeners) f(type, data); }
  // How much easy flying does by itself (0 … 1, easy.js). Nothing at first; more for somebody who is stuck, less again when it goes well. Nobody is told.
  help(d) { this.aid = this.mode === 'sim' ? 0 : clamp((this.aid || 0) + d, 0, 1); }
  // Its things in the world, shown and hidden with the mission (planeMissions.js sets `view`).
  enter() { this.view?.show(this); }
  leave() { if (this.P) this.P.wind = null; for (const d of this.decks || []) this.P.phys.removeDeck(d); this.decks = null; this.view?.hide(this); }
  animate(...a) { this.view?.animate(this, ...a); }

  // The time of day at home (hours). It runs on with the mission, and after a checkpoint it is the checkpoint's.
  get hour() { return (this.startHour + this.t / 60) % 24; }
  get clock() { return tOfClock(355, this.startHour) + this.t; }   // the same in game seconds, for the sun
  timeAt(lat, lon) { this.sun = sunElevation(lat, lon, this.clock); this.here = solarHours(lon, this.clock); }   // the sun's height and the hour below the plane, for the two clocks

  reset(keep = false) {
    const cp = keep ? this.checkpoint : null;
    if (this.fail) this.help(0.34); else if (!keep) this.aid = 0; this.dry = keep && this.fail?.key === 'GLIDER' ? (this.dry || 0) + 1 : keep ? this.dry || 0 : 0; this.wasOn = this.peril = false; this.perilT = 0;
    this.checkpoint = cp; this.result = this.fail = null;
    const down = cp?.on; this.phase = cp && !down ? 'air' : 'ground'; this.flown = !!cp && !down; this.stay = null; this.rested = cp ? cp.rested || 0 : 0; this.t = cp ? cp.t : 0; this.ticks = 0;
    this.said = new Set(cp ? cp.said : []); this.saidAt = -99; this.hushAt = 0; this.told = this.skyWay = this.goal2 = this.ask = this.wish = null; this.strayT = this.finalT = 0; this.strip = down ? this.strips.find(s => s.id === down) : this.from; this.stopped = false;
    this.stalls = cp ? cp.stalls : 0; this.stallT = 0; this.lastStall = -9; this.highStall = false;
    this.stopT = 0; this.touch = null; this.top = cp ? cp.top : 0; this.joined = false; this.aimAlt = null; this.prevSide = null;
  }
  // Remember where to start again. more: what the mission itself must remember.
  save(P, more = {}, alt = 0) {
    const r = Math.max(P.r, R + alt), k = r / P.r;
    this.checkpoint = { pos: { x: P.p.x * k, y: P.p.y * k, z: P.p.z * k }, dir: { ...P.fwd }, speed: Math.max(P.cfg?.jet ? 95 : 48, P.speed), t: this.t, fuel: P.fuel, stalls: this.stalls, top: this.top, said: [...this.said], rested: this.rested, ...more };
    this.emit('checkpoint', { quiet: !!more.quiet });
  }
  start(P) {
    this.P = P; P.setKind(this.vehicle, this.tune);
    this.decks ||= this.strips.filter(s => s !== HOME).map(s => P.phys.addDeck({ at: s.at, along: s.along, length: s.s1 - s.s0, width: s.half * 2, top: topOf(s) }));
    const cp = this.checkpoint;
    if (cp?.on || (!cp && this.from !== HOME)) this.stand(P, cp ? this.strip : this.from, cp ? cp.fuel : 1);
    else if (cp) {
      P.fuel = this.mode === 'easy' && this.dry ? Math.max(cp.fuel, Math.min(0.9, 0.2 + 0.2 * this.dry)) : cp.fuel; P.placeAt(cp.pos, cp.dir, cp.speed, 0.8);
      for (const k in P.contact) P.contact[k] = false;   // still set from the crash: the gear would think it stands on the ground and come out
    } else P.place(this.spawn, { ground: true });
    this.emit('start');
    if (cp?.note) this.say(cp.note); else this.speak(P);
  }

  // On its wheels at the near end of a strip, ready for take-off. back: facing the other way, from the far end.
  stand(P, st, fuel = 1, back = false) {
    if (st === HOME) P.place(this.spawn, { ground: true }); else { const x = back ? st.s1 - STAND : st.s0 + STAND, d = placeOn(st, x, back ? 0 : besides(st)); P.stand(d, back ? st.along.map(v => -v) : st.along, topOf(st)); }
    P.refuel(fuel); for (const k in P.contact) P.contact[k] = false; this.strip = st; this.away = back;
  }

  get over() { return !!(this.result || this.fail); }
  failWith(key, P) {
    if (this.over) return;
    const f = this.fail = { key, ...WHY[key], ...(this.fails?.[key] || {}) }; if (this.byTouch && f.touch) f.why = f.touch;   // byTouch: a text without keys (set in planeMissions.js)
    this.phase = 'failed'; this.emit('fail', f);
  }

  // ---- Notes ----
  say(b) { if (b.tell) return this.tell(b.tell); const w = typeof b === 'string' ? b : typeof b.note === 'function' ? b.note(this) : b.note ?? b; if (this.mode && this.mode !== 'sim' && !w?.es) return;   /* the quiet screen shows what to do and does not explain it; the simulation has its notes back */ const n = { ...(typeof b === 'string' ? {} : b), note: tr(w) }; this.lastSaid = n.note; this.saidAt = this.t; this.emit('note', n); }
  // Each beat is said once, when its moment has come, and not on the heels of the last one.
  speak(P) {
    for (const b of this.beats) if (!this.said.has(b.id) && !(this.ask?.now && b.tell) && this.t - this.saidAt >= (b.gap ?? 5) && !(b.tell && this.t < this.hushAt) && b.when(this, P)) { this.said.add(b.id); this.say(b); return; }
  }

  get talking() { return this.t < this.saidAt + 2.2 && !!this.told; }   // is somebody speaking? (tell sets the clock two seconds back, so that notes may follow at once)
  // Somebody of the story speaks: the voice, the words on the note and the face belong together (main.js). Beats can do the same with `tell`.
  tell(id) { this.told = id; this.lastSaid = words(id); this.saidAt = this.t + lasts(id) - 2; this.hushAt = this.t + lasts(id) + 0.4;   /* nobody cuts the end off somebody else's words */ this.emit('note', { note: words(id), tell: id, who: WHO[id] }); }

  // ---- A stop, with people ----
  // While the plane stands somewhere, a little scene runs, one thing after the other: { tell: id } · { button: { text, small, icon }, then: fn } (the player presses) ·
  // { papers: id, tell: id } (a stamp for the pilot's book, and what is said to it) · { call: id } · { wait: seconds } · { hold: go => … } (waits until go() is called) · { run: fn } · { jump: fn } (what it changes melts in: the crew has pushed the plane). Then `done`. Brakes on, throttle shut (`busy`), the clock of the stamps stands still.
  visit(list, done) { this.stay = { list, i: -1, t: 0, for: 0, done }; this.emit('visit', true); this.nextUp(); }
  nextUp() {
    const S = this.stay; if (!S) return; S.i++; S.t = 0; S.for = 0; S.open = false; const s = S.now = S.list[S.i]; if (!s) { this.stay = null; this.emit('visit', false); S.done?.(); return; }
    if (s.papers && this.have?.(s.papers)) return this.nextUp();   // the stamp is in the book already
    if (this.view && (s.papers || s.call)) { S.open = true; const my = S.i, go = () => { if (this.stay === S && S.i === my) S.open = false; }; this.emit(s.papers ? 'papers' : 'call', { id: s.papers || s.call, tell: s.tell, done: go }); }
    else if (s.tell) { this.tell(s.tell); S.for = lasts(s.tell) + 0.35; } else if (s.run) s.run(); else if (s.jump) { S.for = 0.5; if (this.view) this.emit('jump', s.jump); else s.jump(); } else if (s.hold) { S.open = true; const my = S.i; s.hold(() => { if (this.stay === S && S.i === my) S.open = false; }); } else if (s.wait) S.for = s.wait; else if (s.button) { S.open = true; if (s.note) this.say(s.note); }
  }
  // The tank waits as well, however long somebody reads or leaves the book open: what the engine sips from step to step is given back (a visit that sets the fuel itself changes it by more than that).
  staying(h, P) { const S = this.stay, sip = (S.tank ?? P.fuel) - P.fuel; if (sip > 0 && sip < 1e-3) P.fuel = S.tank; S.tank = P.fuel; S.t += h; this.rested += h; if (!S.open && S.t >= S.for) this.nextUp(); }
  get busy() { return !!this.stay; }
  get again() { return !!this.known?.(); }   // has it been flown to the end before? Then nobody says the big words twice (planeMissions.js)
  get button() { const s = this.stay?.now; return s?.button && this.stay.open ? { ready: true, small: tr(this.byTouch ? TAP : PRESS), ...s.button, text: tr(s.button.text) } : null; }
  press() { const S = this.stay; if (S?.now?.tell && !S.open && S.t > 0.8) { S.for = S.t; this.emit('hush'); return true; }   // who has read it already goes on
    if (!S?.now?.button || !S.open) return false; S.open = false; S.for = S.t + (S.now.for || 0.6); S.now.then?.(); return true; }

  // ---- Every step ----
  tick(h, P) {
    if (this.over) return;
    this.t += h; this.top = Math.max(this.top, P.alt);
    // Stalls. A twitch does not count; one that starts up high and is not flown out of explains the crash below.
    if (P.stalled && this.phase === 'air' && P.agl > 3) {
      this.stallT += h; this.lastStall = this.t;
      if (this.stallT > 0.25 && P.alt > 230) this.highStall = true;
      if (this.stallT > 0.6 && !this.counted) { this.counted = true; this.stalls++; this.emit('stall'); }
    } else if (this.t - this.lastStall > 2.5) { this.stallT = 0; this.counted = false; this.highStall = false; }

    const bad = this.trouble(h, P); if (bad) return this.failWith(bad, P);
    if (this.stay) this.staying(h, P);
    else if (this.phase === 'ground' || this.phase === 'rollout') this.onGround(h, P);
    if (this.over) return;
    if (this.phase === 'air') { if (P.touchdown) this.land(P); else this.fly(h, P); }
    if (this.over) return;
    if (this.goalNow && this.ticks % 6 === 0) { const g = this.goalNow(P); this.goal2 = g; this.skyWay = g ? wayTo(P, g) : null; }   // the way to the next goal, for the arrows and for easy flying (way.js)
    if (this.ticks++ % 12 === 0) { this.watch(P); this.guide(P); this.speak(P); }
  }

  // ---- What to do now ----
  // One thing: { act: 'go' | 'up' | 'down' | 'left' | 'right' | 'path' | 'slow' | 'brake' | …, text, bar: the speed bar goes with it, now: it cannot wait until somebody has finished talking }, or null. guide.js has the words, ui/quiet.js draws it.
  asking(P) {
    const easy = this.mode === 'easy', jet = !!P.cfg.jet, k = P.speed * 3.6, W = this.skyWay, lift = jet ? 145 : 88; if (this.busy || this.over) return null;
    if (this.mode === 'sim') return (this.phase === 'air' ? this.asks?.(P, W, false) : this.phase === 'ground' && (!this.flown || this.stopped) ? this.asksDown?.(P, false) : null) || null;   // a simulation: only what is special to this flight; how to fly is the pilot's business
    if (easy && this.phase === 'air' && this.perilT > 0.25) return { act: 'up', text: ASK.hill, now: true };
    if (this.phase === 'ground' && (!this.flown || this.stopped)) { const own = this.asksDown?.(P, easy); if (own !== undefined) return own; return k >= lift ? { act: 'up', text: ASK.now, bar: true, now: true } : { act: 'go', text: easy ? ASK.go : ASK.full, bar: true, now: k > 4 }; }
    if (this.phase !== 'air') return easy || k < 4 || jet && P.throttle < 0.03 ? null : jet ? { act: 'slow', text: ASK.shut, now: true } : { act: 'brake', text: ASK.brake, now: true };
    if (jet && !P.lit && P.fuel > 0 && !this.relight) return P.alt > JETPLANE.catchAlt - 10 ? { act: 'down', text: ASK.dive, now: true } : easy ? null : { act: 'light', text: ASK.light, now: true };
    const own = this.asks?.(P, W, easy); if (own !== undefined) return own;
    if (this.goal2?.lane && !this.goal2.air && W) {
      if (easy) { if (this.finalT > 0 && this.finalT < 3) return { act: 'path', text: ASK.land }; if (W.on && this.slopeT > 0.4) return { act: 'down', text: ASK.sink }; }
      else if (jet) { if (!P.lit) return null; if (P.over < 24 && W.on) return P.throttle > 0.03 ? { act: 'slow', text: ASK.shut, now: true } : { act: 'free', text: ASK.let }; if (W.on && P.flapCmd < 1 && k < 300) return { act: 'flaps', text: ASK.flaps }; return k > (W.on ? 200 : 330) && W.total < 3400 && P.throttle > 0.1 ? { act: 'slow', text: ASK.slow, bar: true } : null; }
      else return W.on && P.over < 9 && W.total < 90 ? { act: 'up', text: ASK.flare, now: true } : k > 135 && W.total < 900 ? { act: 'slow', text: ASK.slow, bar: true } : null;
    }
    return this.astray(W);
  }
  // Somebody who has been flying the wrong way for some seconds is shown the key once more.
  astray(W, after = 3.5) { const side = W && Math.abs(W.aim) > 24, h = W && this.offBy(W); return this.strayT > after && W ? { act: side ? (W.aim > 0 ? 'left' : 'right') : h > 0 ? 'up' : 'down', text: side || !this.longLeg(W) ? ASK.follow : ASK.mark } : null; }
  // On a long leg the height that counts is the one marked on the dial, not that of a goal many kilometres away.
  longLeg(W) { const g = this.goal2; return this.vehicle !== 'jet' && !!(g?.lead || g?.cruise) && !W.on && W.total > 900; }
  offBy(W) { return this.vehicle === 'jet' ? W.climb : this.longLeg(W) ? W.want - this.P.alt : W.rise; }
  guide(P) {
    const W = this.skyWay, H = this.wish, d = 0.1, jet = !!P.cfg.jet;
    this.perilT = this.peril ? (this.perilT || 0) + d : 0; const on = !!W?.on && this.goal2?.lane && !this.goal2.air && this.phase === 'air'; if (this.wasOn && !on && this.phase === 'air') this.help(0.3); this.wasOn = on;   // flown past the runway: the next time she helps
    this.slopeT = on && P.alt - W.want > (jet ? 12 : 4) && !(H?.y < -0.3) ? (this.slopeT || 0) + d : 0; if (this.strayT > 6) this.help(0.03 * d);
    const near = this.near2 ||= {}; if (near.g !== this.goal2 || !W || W.total < near.to - 25) { near.g = this.goal2; near.to = W?.total ?? 0; near.t = 0; } else if (W.total < 9e4 && (near.t += d) > 14 && this.phase === 'air') this.help(0.05 * d);   // going round and round without getting nearer
    if (this.phase === 'air' && W) {   // who is already turning or climbing the right way needs no telling
      const rise = this.offBy(W), leg = this.longLeg(W), turns = H && Math.abs(H.x) > 0.3 ? H.x * W.aim < 0 : P.bank * W.aim > 0 && Math.abs(P.bank) > 12, climbs = H && Math.abs(H.y) > 0.3 ? H.y * rise > 0 : P.vRad * rise > 0 && Math.abs(P.vRad) > 2;
      const off = Math.abs(W.aim) > 24 && !turns || !W.on && (jet ? Math.abs(rise) > 45 : leg ? Math.abs(rise) > 25 : (W.total < Math.max(330, P.speed * 9) || W.total > 9e4) && Math.abs(rise) > 13) && !climbs; this.strayT = off ? this.strayT + d : Math.max(0, this.strayT - 6 * d);
    } else this.strayT = 0;
    if (W && this.goal2?.lane && !this.goal2.air && !this.school) this.finalT += W.total < (jet ? 3000 : 1100) ? d : 0; else this.finalT = 0;
    const a = this.mode ? this.asking(P) : null; this.ask = a && (a.now || !this.talking) ? { ...a, text: tr(a.text) } : null;
  }
  // Contacts and structure: the same rules as Mission 1. Returns the key of what went wrong.
  trouble(h, P) {
    const c = P.contact;
    if (!P.assist && Math.abs(P.wingG ?? 0) > 9 && this.phase === 'air') return 'OVERSTRESS';
    if (c.hull && P.gear < 0.85 && P.agl < 1.5 && Math.abs(P.roll360 ?? 0) < 30 && P.vRad > -4) return P.fuel <= 0 ? this.crash(P) : 'BELLY';
    if (c.hull || c.wing) return this.crash(P);
    if (this.phase !== 'ground' && P.r < R - 1.0) return this.crash(P, 'SPLASH');
    if (this.phase === 'ground' && P.r < R - 1.0 && P.ground < WATER) return 'SPLASH';   // rolled off the floating strip
    return null;
  }
  // What to call a crash: whatever went wrong before it explains it best.
  crash(P, plain) {
    if (P.fuel <= 0) return 'GLIDER';
    if (this.highStall) return 'THIN';
    if (this.t - this.lastStall < 1.6) return 'FLUTTERED';
    return plain || (P.ground > 6 ? 'RIDGE' : 'CRUMPLED');
  }
  onGround(h, P) {
    const c = P.contact;
    if (P.airTime > 0.5 && P.agl > 2.5) { const first = !this.flown; this.phase = 'air'; this.flown = true; this.stopped = false; if (first) this.emit('takeoff'); return; }
    if (c.wheel && P.speed > 3 && !this.free && !this.strips.some(s => within(P, s))) return this.failWith('MOWED', P);
    if (P.speed < 0.4) this.stopT += h; else this.stopT = 0;
    if (this.stopT > 0.7 && this.flown) { if (this.phase === 'rollout') this.arrive(P); else if (!this.stopped) { this.stopped = true; this.parked(P); } }
  }
  land(P) {
    const d = P.touchdown.descent, st = this.strips.find(s => within(P, s, 3)); this.touch = { descent: d, s: P.s };
    if (d > this.soft) return this.failWith(P.fuel <= 0 ? 'GLIDER' : 'CRUMPLED', P);
    if (!st && !this.free) return this.failWith(P.fuel <= 0 ? 'GLIDER' : P.ground > 6 ? 'RIDGE' : 'WRONG_FIELD', P);
    this.strip = st || null; this.stopT = 0; this.stopped = false; this.joined = false;
    if (st === this.goal && this.ready(P)) { this.phase = 'rollout'; this.emit('touchdown', d); } else { this.phase = 'ground'; this.landed(st, P, d); }
  }
  // For each mission to fill in: may a landing at home end it; flying; ten times a second; landed too early or elsewhere; stopped there.
  ready() { return false; }
  arrive(P) { this.finish(P); }   // stopped at the goal: a scene may come first
  fly() {}
  watch() {}
  landed() {}
  parked(P) { this.fill(P); }
  fill(P) { P.refuel(1); if (P.cfg.jet && !P.lit) P.starter = true; }   // a jet whose fire is out gets the electric starter too

  // ---- Where the aim marker points ----
  target() { return null; }
  // A far target lies below the horizon, so the marker leads the way instead: a point ahead along the shortest way round,
  // at a safe height. It carries the real distance (`dist`).
  leadTo(P, dir, alt, { reach = 650, clear = 45, look = 900 } = {}) {
    const up = list(P.up), D = metres(up, dir), way = toward(up, dir), L = Math.min(D, reach), want = D > 250 ? Math.max(alt, ridge(up, way, Math.min(D, look)) + clear) : alt;
    if (this.aimAlt == null || Math.abs(this.aimAlt - want) > 400) this.aimAlt = want;
    this.aimAlt += clamp(want - this.aimAlt, -0.6, 0.9);   // glides instead of jumping (called about once a frame)
    const k = at(L < D ? ahead(up, way, L) : dir, this.aimAlt); k.dist = Math.hypot(k[0] - P.p.x, k[1] - P.p.y, k[2] - P.p.z) + (D - L);
    return k;
  }
  // Home: first a point on the line of the strip, then down a gentle slope to its near end (rolling south, like the take-off).
  homeward(P) {
    const f = this.final, slope = Math.tan(f.deg * D2R), up = list(P.up), line = P.s < f.s - 40 && P.s > -f.join * 1.25 && Math.abs(P.w) < 60 + (f.s - P.s) * 0.16 && dot(list(P.fwd), [1, 0, 0]) > 0.6;
    const J = dirOf(-f.join, 0);
    if (!this.joined && (line || metres(up, J) < f.join * 0.3)) this.joined = true;
    if (this.joined && P.s > f.s + 330 && P.agl > 6) this.joined = false;   // flown past: come round again
    if (!this.joined) return this.leadTo(P, J, f.join * slope);
    const s = Math.max(Math.min(P.s + Math.max(160, P.speed * 3.2), f.s + 60), P.s + 80), d = dirOf(s, 0), k = at(d, Math.max(1.6, (f.s - s) * slope));
    k.dist = Math.max(0, f.s - P.s); return k;
  }

  // The same for any strip: a point on its line, then down the slope to its near end. Lands along `along` only.
  approach(P, st, f = this.final) {
    if (st === HOME) return this.homeward(P);
    const slope = Math.tan(f.deg * D2R), top = topOf(st), up = list(P.up), { x, w } = onStrip(P, st), near = dot(up, st.at) > 0.5, s = st.s0 + (f.in ?? 55);
    const line = near && x < s - 40 && x > s - f.join * 1.25 && Math.abs(w) < 60 + (s - x) * 0.16 && dot(list(P.fwd), st.along) > 0.6, J = placeOn(st, s - f.join);
    if (!this.joined && (line || metres(up, J) < f.join * 0.3)) this.joined = true;
    if (this.joined && (x > s + 0.55 * (st.s1 - st.s0) && P.over > 6 || !near)) this.joined = false;
    if (!this.joined) return this.leadTo(P, J, top + f.join * slope);
    const q = Math.max(Math.min(x + Math.max(160, P.speed * 3.2), s + 60), x + 80), k = at(placeOn(st, q), top + Math.max(1.6, (s - q) * slope)); k.dist = Math.max(0, s - x); return k;
  }

  // One line of numbers for the result card.
  stats() { return ''; }
}

export const minutes = t => { const s = Math.round(t); return `${Math.floor(s / 60)} min ${s % 60} s`; };

// ---------- Test pilot ----------
// Turns toward a point and flies at its height. Used by ?auto and the Node tools, so what the marker shows is flyable.
export function steerTo(P, T, { bank = 55, up = 7, down = 8, line = false } = {}) {
  const jet = !!P.cfg.jet, u = list(P.up), f = list(P.fwd), p = list(P.p), to = [T[0] - p[0], T[1] - p[1], T[2] - p[2]], k = dot(to, u), kf = dot(f, u);
  const tf = [to[0] - u[0] * k, to[1] - u[1] * k, to[2] - u[2] * k], ff = [f[0] - u[0] * kf, f[1] - u[1] * kf, f[2] - u[2] * kf];
  const err = Math.atan2(dot(cross(ff, tf), u), dot(ff, tf)) / D2R;   // + = the target is to the left
  const V = Math.max(P.speed, 20), bankT = clamp(err * (line ? 1.6 : jet ? clamp(4.5 * (V / 130) ** 2, 4.5, 9) : 3), -bank, bank), alt = Math.hypot(...T) - R, vz = clamp(line ? (alt - P.alt) * V / Math.max(Math.hypot(...tf), 30) : (alt - P.alt) * 0.45, -down, up);
  const gamma = Math.asin(clamp(P.vRad / V, -1, 1)) / D2R, want = Math.asin(clamp(vz / V, -0.7, 0.7)) / D2R, nose = dot(list(P.om), list(P.right)) / D2R;   // nose: how fast the nose is rising (degrees a second)
  const pitch = jet ? clamp((want - gamma) * 0.09, -0.6, 0.6) : clamp((want - gamma) * 0.07 - nose * 0.018, -0.7, 0.7);
  let roll = clamp((P.bank - bankT) * (jet || line ? 0.05 : 0.08) - (P.rollRate || 0) * 0.02, -1, 1); if (Math.abs(roll) < 0.015) roll = 0;
  return { pitch, roll, err };
}

// Test pilot, on the wheels: hold the line, pull gently when the dial turns green; after landing stop on the strip.
export function roll(P, m) {
  const lift = P.cfg.jet ? 145 : 88, off = !m.flown || m.strip !== HOME || m.phase === 'ground', p = onStrip(P, m.strip || HOME), along = m.strip && m.strip !== HOME ? dot(list(P.fwd), m.strip.along) : dot(list(P.fwd), [1, 0, 0]);
  const away = m.strip && m.strip !== HOME, turn = along < 0 ? -1 : 1, side = away ? clamp((clamp(-turn * p.w * 0.025, -0.16, 0.16) - turn * dot(list(P.fwd), m.strip.right)) * 3.5, -0.6, 0.6) : clamp(-turn * p.w * 0.08, -0.6, 0.6);   // from beside the middle back to it, without swinging over
  if (m.busy) { if (m.button?.ready && m.stay?.t > (m.view ? 1.4 : 0.1)) m.press(); return { throttle: 0, pitch: 0, roll: 0 }; }
  if (m.phase === 'rollout' || (m.flown && !m.stopped)) return { throttle: 0, pitch: 0, roll: Math.abs(side) < 0.02 ? 0 : side };
  return { throttle: off ? 1 : 0, pitch: P.speed * 3.6 > lift ? clamp((11 - P.pitchDeg) * 0.12, -1, 1) : 0, roll: Math.abs(side) < 0.02 ? 0 : side };
}
// Test pilot, last kilometre: down the slope at about v km/h, then raise the nose and let it settle.
export function glideIn(P, T, v, st = HOME) {
  const jet = !!P.cfg.jet, a = steerTo(P, T, { bank: 25, up: 3, down: jet ? 8 : 6, line: true }), k = P.speed * 3.6;
  if (P.agl < 4 && (st === HOME ? P.s > -60 : onStrip(P, st).x > st.s0 + 24)) return jet ? { throttle: 0, pitch: 0, roll: a.roll * 0.4 } : { throttle: 0, pitch: clamp((6 - P.pitchDeg) * 0.12, -1, 1), roll: clamp(P.bank * 0.08, -1, 1) };
  return { ...a, throttle: clamp((v - k) * 0.05 + (Math.hypot(...T) - R - P.alt) * 0.03, 0, 0.9) };
}
