// Mission 2: Around the World. One lap of the tiny Earth, flying east: five weather kites, the night side with a floating
// lamp strip exactly opposite home, the thin air over the Andes, and home again from the other side.
// The first half of this file is what every plane mission after the first shares (`Flight`): taking off, landing, what
// can go wrong, the notes, and a simple test pilot. Rules only, no drawing: it also runs in Node (tools/m2.mjs).
import { M1, R, WATER, clamp, smooth, dirOf, dirOfGeo, geoOfDir, heightDir } from '../sim/planet.js';
import { tOfClock, sunElevation, solarHours, clockText } from '../sim/celestial.js';
import { airDensity } from '../sim/physics3d.js';
import { FAILS as FAILS1 } from './mission1.js';

// ---------- Small maths on unit directions [x, y, z] ----------
const D2R = Math.PI / 180;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const list = v => [v.x, v.y, v.z];
// Metres over the ground between two places, and the level direction at `a` that leads to `b`.
export const metres = (a, b) => R * Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));
export const toward = (a, b) => { const k = dot(a, b); return unit([b[0] - a[0] * k, b[1] - a[1] * k, b[2] - a[2] * k]); };
// The place `d` metres from `a` along the level direction `way`.
export const ahead = (a, way, d) => { const c = Math.cos(d / R), s = Math.sin(d / R); return [a[0] * c + way[0] * s, a[1] * c + way[1] * s, a[2] * c + way[2] * s]; };
export const at = (dir, alt) => [dir[0] * (R + alt), dir[1] * (R + alt), dir[2] * (R + alt)];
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

export const FAILS = {
  ...FAILS1,
  BELLY: { ...FAILS1.BELLY, touch: 'Landed with the wheels tucked away! Tap Gear before you land, or turn the helpers on.' },
  GLIDER: { stamp: 'GLIDER NOW', why: 'The tank ran dry, and without fuel the engine is only a weight. Boost drinks more than twice as much: use it for a climb, not for the whole lap.' },
  THIN: { stamp: 'TOO THIN TO GRIP', why: 'Up high there is less air for the wings to push on, so they let go sooner. Nose down early: lower, the thick air catches you again.' },
};

// ---------- What all the later plane missions share ----------
export class Flight {
  constructor(o) {
    Object.assign(this, { vehicle: 'racer', title: '', startHour: 15, spawn: M1.spawnS, soft: 3, beats: [], strips: [HOME], tune: null, final: { s: 10, deg: 5, join: 900 } }, o);
    this.listeners = []; this.checkpoint = null; this.rings = []; this.next = 0;
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, data) { for (const f of this.listeners) f(type, data); }
  // Its things in the world, shown and hidden with the mission (planeMissions.js sets `view`).
  enter() { this.view?.show(this); }
  leave() { if (this.P) this.P.wind = null; if (this.deck) this.P.phys.removeDeck(this.deck); this.deck = null; this.view?.hide(this); }
  animate(...a) { this.view?.animate(this, ...a); }

  // The time of day at home (hours). It runs on with the mission, and after a checkpoint it is the checkpoint's.
  get hour() { return (this.startHour + this.t / 60) % 24; }
  get clock() { return tOfClock(355, this.startHour) + this.t; }   // the same in game seconds, for the sun
  timeAt(lat, lon) { this.sun = sunElevation(lat, lon, this.clock); this.here = solarHours(lon, this.clock); }   // the sun's height and the hour below the plane, for the two clocks

  reset(keep = false) {
    const cp = keep ? this.checkpoint : null;
    this.checkpoint = cp; this.result = this.fail = null;
    this.phase = cp ? 'air' : 'ground'; this.flown = !!cp; this.t = cp ? cp.t : 0; this.ticks = 0;
    this.said = new Set(cp ? cp.said : []); this.saidAt = -99; this.strip = HOME; this.stopped = false;
    this.stalls = cp ? cp.stalls : 0; this.stallT = 0; this.lastStall = -9; this.highStall = false;
    this.stopT = 0; this.touch = null; this.top = cp ? cp.top : 0; this.joined = false; this.aimAlt = null; this.prevSide = null;
  }
  // Remember where to start again. more: what the mission itself must remember.
  save(P, more = {}, alt = 0) {
    const r = Math.max(P.r, R + alt), k = r / P.r;
    this.checkpoint = { pos: { x: P.p.x * k, y: P.p.y * k, z: P.p.z * k }, dir: { ...P.fwd }, speed: Math.max(P.cfg?.jet ? 95 : 48, P.speed), t: this.t, fuel: P.fuel, stalls: this.stalls, top: this.top, said: [...this.said], ...more };
    this.emit('checkpoint');
  }
  start(P) {
    this.P = P; P.setKind(this.vehicle, this.tune);
    if (!this.deck && this.strips.includes(LAMPS)) this.deck = P.phys.addDeck({ at: LAMPS.at, along: LAMPS.along, length: LAMPS.s1 - LAMPS.s0, width: LAMPS.half * 2, top: DECK_TOP });
    const cp = this.checkpoint;
    if (cp) {
      P.fuel = cp.fuel; P.placeAt(cp.pos, cp.dir, cp.speed, 0.8);
      for (const k in P.contact) P.contact[k] = false;   // still set from the crash: the gear would think it stands on the ground and come out
    } else P.place(this.spawn, { ground: true });
    this.emit('start');
    if (cp?.note) this.say(cp.note); else this.speak(P);
  }

  get over() { return !!(this.result || this.fail); }
  failWith(key, P) {
    if (this.over) return;
    const f = this.fail = { key, ...FAILS[key], ...(this.fails?.[key] || {}) }; if (this.byTouch && f.touch) f.why = f.touch;   // byTouch: a text without keys (set in planeMissions.js)
    this.phase = 'failed'; this.emit('fail', f);
  }

  // ---- Notes ----
  say(b) { const n = typeof b === 'string' ? { note: b } : { ...b, note: typeof b.note === 'function' ? b.note(this) : b.note }; this.lastSaid = n.note; this.saidAt = this.t; this.emit('note', n); }
  // Each beat is said once, when its moment has come, and not on the heels of the last one.
  speak(P) {
    for (const b of this.beats) if (!this.said.has(b.id) && this.t - this.saidAt >= (b.gap ?? 5) && b.when(this, P)) { this.said.add(b.id); this.say(b); return; }
  }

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
    if (this.phase === 'ground' || this.phase === 'rollout') this.onGround(h, P);
    if (this.over) return;
    if (this.phase === 'air') { if (P.touchdown) this.land(P); else this.fly(h, P); }
    if (this.over) return;
    if (this.ticks++ % 12 === 0) { this.watch(P); this.speak(P); }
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
    if (this.stopT > 0.7 && this.flown) { if (this.phase === 'rollout') this.finish(P); else if (!this.stopped) { this.stopped = true; this.parked(P); } }
  }
  land(P) {
    const d = P.touchdown.descent, st = this.strips.find(s => within(P, s, 3)); this.touch = { descent: d, s: P.s };
    if (d > this.soft) return this.failWith(P.fuel <= 0 ? 'GLIDER' : 'CRUMPLED', P);
    if (!st && !this.free) return this.failWith(P.fuel <= 0 ? 'GLIDER' : P.ground > 6 ? 'RIDGE' : 'WRONG_FIELD', P);
    this.strip = st || null; this.stopT = 0; this.stopped = false; this.joined = false;
    if (st === HOME && this.ready(P)) { this.phase = 'rollout'; this.emit('touchdown', d); } else { this.phase = 'ground'; this.landed(st, P, d); }
  }
  // For each mission to fill in: may a landing at home end it; flying; ten times a second; landed too early or elsewhere; stopped there.
  ready() { return false; }
  fly() {}
  watch() {}
  landed() {}
  parked(P) { this.fill(P); }
  fill(P) { P.refuel(1); if (P.cfg.jet && !P.lit) P.starter = true; }   // a jet whose fire is out gets the electric starter too

  // ---- Where the aim marker points ----
  target() { return null; }
  // A far target lies below the horizon, so the marker leads the way instead: a point ahead along the shortest way round,
  // at a safe height. It carries the real distance (`dist`).
  leadTo(P, dir, alt, { reach = 650, clear = 45 } = {}) {
    const up = list(P.up), D = metres(up, dir), way = toward(up, dir), L = Math.min(D, reach), want = D > 250 ? Math.max(alt, ridge(up, way, Math.min(D, 900)) + clear) : alt;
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
  const bankT = clamp(err * (line ? 1.6 : jet ? 4.5 : 3), -bank, bank), alt = Math.hypot(...T) - R, V = Math.max(P.speed, 20), vz = clamp(line ? (alt - P.alt) * V / Math.max(Math.hypot(...tf), 30) : (alt - P.alt) * 0.45, -down, up);
  const gamma = Math.asin(clamp(P.vRad / V, -1, 1)) / D2R, want = Math.asin(clamp(vz / V, -0.7, 0.7)) / D2R, nose = dot(list(P.om), list(P.right)) / D2R;   // nose: how fast the nose is rising (degrees a second)
  const pitch = jet ? clamp((want - gamma) * 0.09, -0.6, 0.6) : clamp((want - gamma) * 0.07 - nose * 0.018, -0.7, 0.7);
  let roll = clamp((P.bank - bankT) * (jet || line ? 0.05 : 0.08) - (P.rollRate || 0) * 0.02, -1, 1); if (Math.abs(roll) < 0.015) roll = 0;
  return { pitch, roll, err };
}

// ---------- Mission 2 ----------
// The floating strip: on the other side of the Earth from the garage. The exact spot (34.75° N, 120.6° E) is a beach in
// China, so it floats 200 m off that shore, along the way in from India. If the coast changes, `node tools/m2.mjs` says so.
const ANTI = (o => unit(ahead(o, toward(o, dirOfGeo(8, 78)), -200)))([0, -1, 0]);
const STOPS_ = [
  { kind: 'kite', name: 'South Atlantic', lat: -36, lon: -43.5, alt: 60 },
  { kind: 'kite', name: 'Cape Town', lat: -33.9, lon: 18.4, alt: 110 },
  { kind: 'kite', name: 'India', lat: 8, lon: 78, alt: 80 },
  { kind: 'lamps', name: 'Halfway strip', dir: ANTI, alt: 19, cruise: 85 },
  { kind: 'kite', name: 'Hawaii', lat: 21.3, lon: -157.9, alt: 90 },
  { kind: 'kite', name: 'Galápagos', lat: -0.5, lon: -90.5, alt: 200, cruise: 100 },
  { kind: 'balloon', name: 'Highest point', lat: -14.5, lon: -73.5, alt: 340 },
];
// Each stop with its direction, the way the lap passes it, and how far round (degrees east of home).
export const STOPS = STOPS_.map((s, i) => {
  const dir = s.dir || dirOfGeo(s.lat, s.lon), [lat, lon] = geoOfDir(...dir), q = STOPS_[i - 1], from = !q ? [0, 1, 0] : q.dir || dirOfGeo(q.lat, q.lon);
  const back = toward(dir, from), way = back.map(x => -x);
  return { ...s, i, dir, lat, lon, way, east: (((lon - geoOfDir(0, 1, 0)[1]) % 360) + 360) % 360, c: at(dir, s.alt) };
});
export const KITES = STOPS.filter(s => s.kind === 'kite');
const HOME_ = geoOfDir(0, 1, 0);
const L = STOPS[3];
export const DECK_TOP = WATER + 1.9;
export const LAMPS = { id: 'lamps', at: L.dir, along: L.way, right: cross(L.way, L.dir), s0: -170, s1: 170, half: 13 };
export const POP = 3.4;   // seconds from reaching the balloon to its pop
export const LAP_SECONDS = 720;   // Ace: the whole lap in under 12 minutes

const kmh = P => P.speed * 3.6;
const local = (m, lon) => clockText(solarHours(lon, m.clock));
const homeTime = m => clockText(m.hour);

// Said when a stop is reached (or missed).
const GOT = {
  0: 'Got it! Weather stations flew box kites like this, with a little box that measures the air. Four to go.',
  1: m => `Cape Town, and it’s ${local(m, 18.4)} here! At home it’s only ${homeTime(m)}. Now north-east, across Africa.`,
  2: 'Three! It’s dark now, so follow the marker: the lamps of the halfway strip are ahead.',
  3: 'Halfway! Dig a hole straight down from your garage and you come out right here, on the other side of the Earth.',
  4: 'Four! Good morning, Hawaii. Now the widest ocean of all, the Pacific.',
  5: 'All the way to the equator! Now climb to the balloon, 340 m up. The engine will gasp: up there the air is thin.',
  6: 'As high as this engine can breathe! Watch the balloon: up here less air presses on it, so it swells and swells…',
};
const MISSED = {
  kite: 'The kite got away! No matter: the next one is ahead.',
  lamps: 'Too high for the lamps to greet you. No matter: on into the night, east!',
  balloon: 'The balloon stays up there. No matter: home is ahead.',
};
const START = [
  { id: 'start', gap: 0, note: 'A full tank! Today we fly all the way round the Earth. Throttle up (hold Shift).', touch: 'A full tank! Today we fly all the way round the Earth. Slide the throttle lever up.', when: m => m.phase === 'ground' && !m.flown },
  { id: 'green', gap: 1, note: 'Green! Lift the nose gently: pull back with {up}.', touch: 'Green! Drag the stick up gently to lift the nose.', when: (m, P) => m.phase === 'ground' && !m.flown && kmh(P) >= 88 },
];
const BEATS = [
  ...START,
  { id: 'air', gap: 1, note: 'Turn left, toward the morning sun. That’s east! A weather kite is waiting over the sea: fly right into it.', when: (m, P) => m.phase === 'air' && P.agl > 12 && m.next === 0 },
  { id: 'clocks', note: 'See the two clocks? Every 15° to the east it’s one hour later. You are flying toward the evening!', when: m => m.next === 1 && m.turned > 34 },
  { id: 'dusk', note: 'Sunset already! You fly to meet the night, so today the day is short.', when: (m, P) => m.next >= 1 && m.next <= 3 && m.turned > 90 && m.sun < 1.5 },
  { id: 'lamps', note: 'Lamps on the sea! Come down low and fly along them, 20 m high. You may land there and fill the tank.', when: (m, P) => m.next === 3 && m.left < 1300 },
  { id: 'tokyo', note: m => `Those lights are Japan: it’s ${local(m, 139)} at night here. At home they are having lunch.`, when: m => m.next === 4 && m.turned > 194 && m.turned < 215 },
  { id: 'dateline', note: 'You just crossed the date line. A moment ago it was already tomorrow; now it’s today again!', when: m => m.turned > 240.5 && m.turned < 262 },
  { id: 'dawn', note: 'Sunrise! That was the whole night, and it took you four minutes: you flew to meet the morning.', when: m => m.turned > 215 && m.turned < 320 && m.sun > -0.5 },
  { id: 'ship', note: 'A ship ahead! It needs two weeks to cross this ocean. You need three minutes.', when: (m, P) => m.next === 5 && metres(list(P.up), SHIP) < 700 },
  { id: 'gasp', note: 'Hear it gasp? Only half the air is left up here, so only half the fuel burns. Keep climbing gently!', when: (m, P) => m.next === 6 && P.alt > 262 },
  { id: 'pop', gap: 3, note: 'Pop! Its little box floats down on a parachute, with all it measured. Down with you too, and home!', when: m => m.popAt && m.t > m.popAt },
  { id: 'round', note: 'Look ahead! You flew east all the way, and home comes up in front of you. That only works on a ball.', when: (m, P) => m.next > 6 && m.phase === 'air' && metres(list(P.up), [0, 1, 0]) < 1500 },
  { id: 'glide', note: 'The strip is ahead. Throttle down, and glide along the slope to its near end.', when: (m, P) => m.next > 6 && m.phase === 'air' && m.joined && P.s > -700 },
  { id: 'brake', gap: 0, note: 'Touchdown, all the way round! Throttle to zero (or hold B) to brake.', touch: 'Touchdown, all the way round! Slide the throttle to zero to brake.', when: m => m.phase === 'rollout' },
];
// Half-way across the Pacific, a ship.
export const SHIP = ahead(STOPS[4].dir, toward(STOPS[4].dir, STOPS[5].dir), 3500);

export class Mission2 extends Flight {
  constructor() {
    // A bigger tank for the long way, good for 1.3 laps (boost drinks more than twice as much). Off at seven in the
    // morning: that puts the night over China and Japan and the sunrise over Hawaii.
    super({ title: 'Around the World', vehicle: 'racer', startHour: 7, beats: BEATS, strips: [HOME, LAMPS], tune: { fuelKg: 105, burn: 0.00125 } });
    this.route = [{ name: 'Home', kind: 'home', x: 0 }, ...STOPS.map(s => ({ name: s.name, kind: s.kind, x: s.east / 360, ring: KITES.indexOf(s), state: m => m.stops[s.i] })), { name: 'Home', kind: 'home', x: 1 }];
    this.things = 'Kites'; this.clocks = true;
    this.reset();
  }
  reset(keep = false) {
    const cp = keep ? this.checkpoint : null;
    super.reset(keep);
    this.next = cp ? cp.next : 0; this.stops = cp ? cp.stops.slice() : STOPS.map(() => 'open');
    this.turned = cp ? cp.turned : 0; this.prevLon = null; this.sun = 20; this.left = 9999; this.popAt = 0;
  }
  get rings() { return this.stops ? KITES.map(k => this.stops[k.i]) : KITES.map(() => 'open'); }
  set rings(v) {}
  get along() { return clamp(this.turned / 360, 0, 1); }   // share of the lap flown
  // The sun's height (degrees) where a good lap is after a share x of the way, for the ribbon's day and night.
  sunAlong(x) {
    const e = x * 360, i = STOPS.findIndex(s => s.east > e), b = i < 0 ? { east: 360, lat: HOME_[0] } : STOPS[i], a = i === 0 ? { east: 0, lat: HOME_[0] } : STOPS[(i < 0 ? STOPS.length : i) - 1];
    return sunElevation(a.lat + (b.lat - a.lat) * (e - a.east) / (b.east - a.east), HOME_[1] + e, tOfClock(355, this.startHour) + x * 645);
  }
  // The air gauge for the climb: this engine gasps at 250 m and coughs at 350 m.
  get air() { return this.phase === 'air' && (this.next === 6 || this.t < this.popAt + 3) ? AIR : null; }

  // From the climb on, the notes speak about the thin air themselves (main.js holds back its own warning).
  get talksThin() { return this.next >= 6 && this.phase === 'air'; }

  remember(P, alt, note) { this.save(P, { next: this.next, stops: this.stops.slice(), turned: this.turned, note }, alt); }

  // The next stop: a kite is caught by flying into it, the lamps by passing low, the balloon by getting up there.
  fly(h, P) {
    const S = STOPS[this.next]; if (!S) return;
    const p = list(P.p), dx = [p[0] - S.c[0], p[1] - S.c[1], p[2] - S.c[2]], dist = Math.hypot(...dx);
    if (S.kind === 'kite') { if (dist < 17) return this.reach(P, S, true); }
    else if (S.kind === 'balloon') { if (dist < 34 || (P.alt > S.alt - 14 && metres(list(P.up), S.dir) < 300)) { this.popAt = this.t + POP + 0.7; return this.reach(P, S, true); } }   // seen from the front, before it bursts
    else if (within(P, LAMPS, 25) && P.alt - DECK_TOP < 48) return this.reach(P, S, true);
    // Flown past it and well on the way: it stays behind.
    if (dist > 160 && dist < 2500) { const on = dot(dx, S.way); if (on > (S.kind === 'kite' ? 520 : 260) && dot(list(P.v), S.way) > 0) this.reach(P, S, false); }
  }
  reach(P, S, ok) {
    this.stops[S.i] = ok ? 'hit' : 'miss'; this.next = S.i + 1; this.aimAlt = null;
    if (S.kind !== 'lamps') this.emit('ring', { i: S.kind === 'kite' ? KITES.indexOf(S) : 5, stop: S.i, ok, hoop: { lat: S.lat, lon: S.lon, alt: S.alt } });
    const got = GOT[S.i], note = ok ? (typeof got === 'function' ? got(this) : got) : MISSED[S.kind];
    this.say(note);
    if (S.kind === 'lamps' ? ok : S.i === 1 || S.i === 4 || S.i === 5) this.remember(P, Math.max(30, heightDir(...list(P.up)) + 30), note);
  }
  // How far round the Earth (degrees, east is +; not near the poles, where a small circle would count as a lap), and the sun.
  watch(P) {
    const [lat, lon] = geoOfDir(P.up.x, P.up.y, P.up.z);
    if (this.prevLon != null && Math.abs(lat) < 62) { let d = lon - this.prevLon; if (d > 180) d -= 360; if (d < -180) d += 360; this.turned += d; }
    this.prevLon = lon; this.timeAt(lat, lon);
    const S = STOPS[this.next]; this.left = S ? metres(list(P.up), S.dir) : metres(list(P.up), [0, 1, 0]);
  }
  ready() { return Math.abs(this.turned) > 300; }
  landed(st, P) {
    if (st === LAMPS) { if (STOPS[this.next]?.kind === 'lamps') this.reach(P, STOPS[3], true); this.say('You landed on the other side of the world! Roll to a stop and the lamp keepers fill your tank.'); }
    else this.say('Home already? A lap goes all the way round. Fill up, take off again and head east.');
  }
  parked(P) { this.fill(P); this.say(this.strip === LAMPS ? 'Tank full! Throttle up and take off along the lamps. East again!' : 'Tank full. Throttle up, take off, and head east!'); }

  target(P = this.P) {
    if (this.phase !== 'air' || !P) return null;
    const S = STOPS[this.next];
    if (!S) {   // home; but until the balloon bursts the marker stays on it, as long as it is still ahead
      if (this.t >= this.popAt) return this.homeward(P);
      const B = STOPS[6], b = B.c.map((c, i) => c - list(P.p)[i]);
      return this.leadTo(P, dot(b, list(P.v)) > 0 && Math.hypot(...b) > 60 ? B.dir : [0, 1, 0], B.alt);
    }
    const D = this.left, alt = S.cruise ? S.alt + (S.cruise - S.alt) * smooth(330, 1500, D) : S.alt;
    return this.leadTo(P, S.dir, alt, { clear: S.kind === 'lamps' && D < 500 ? 12 : 45 });
  }

  finish(P) {
    const kites = this.rings.filter(r => r === 'hit').length;
    this.result = { done: true, clean: kites === KITES.length && this.stalls === 0, ace: this.t < LAP_SECONDS, kites, total: KITES.length, stalls: this.stalls, top: Math.round(this.top), fuel: P.fuel,
      descent: this.touch ? this.touch.descent : 0, time: this.t, best: { time: Math.round(this.t) }, rule: { time: 'min' } };
    this.phase = 'done'; this.emit('done', this.result);
  }
  stats(d) { return `Kites ${d.kites} of ${d.total} · once round the Earth in ${minutes(d.time)} · highest ${d.top} m · ${Math.round(d.fuel * 100)}% fuel left`; }

  // The test pilot: follows the marker, slows down for the strip, flares and stops.
  autopilot(P, m) {
    if (m.phase === 'ground' || m.phase === 'rollout') return roll(P, m);
    const T = m.target(P), home = m.next >= STOPS.length;
    if (home && m.joined) return glideIn(P, T, 116);
    const a = steerTo(P, T, { bank: 55, down: 9 }), climb = Math.hypot(...T) - R - P.alt > 15;
    return { ...a, throttle: home && P.alt < 200 ? 0.6 : climb ? 1 : 0.9 };
  }
}
export const AIR = { max: 500, marks: [{ alt: 250, text: 'gasps', cls: 'warn' }, { alt: 350, text: 'coughs', cls: 'bad' }] };

// Test pilot, on the wheels: hold the line, pull gently when the dial turns green; after landing stop on the strip.
export function roll(P, m) {
  const lift = P.cfg.jet ? 145 : 88, off = !m.flown || m.strip !== HOME || m.phase === 'ground', p = onStrip(P, m.strip || HOME), along = m.strip && m.strip !== HOME ? dot(list(P.fwd), m.strip.along) : dot(list(P.fwd), [1, 0, 0]);
  const side = clamp(-(along < 0 ? -1 : 1) * p.w * 0.08, -0.6, 0.6);
  if (m.phase === 'rollout' || (m.flown && !m.stopped)) return { throttle: 0, pitch: 0, roll: Math.abs(side) < 0.02 ? 0 : side };
  return { throttle: off ? 1 : 0, pitch: P.speed * 3.6 > lift ? clamp((11 - P.pitchDeg) * 0.12, -1, 1) : 0, roll: Math.abs(side) < 0.02 ? 0 : side };
}
// Test pilot, last kilometre: down the slope at about v km/h, then raise the nose and let it settle.
export function glideIn(P, T, v) {
  const jet = !!P.cfg.jet, a = steerTo(P, T, { bank: 25, up: 3, down: jet ? 8 : 6, line: true }), k = P.speed * 3.6;
  if (P.agl < 4 && P.s > -60) return jet ? { throttle: 0, pitch: 0, roll: a.roll * 0.4 } : { throttle: 0, pitch: clamp((6 - P.pitchDeg) * 0.12, -1, 1), roll: clamp(P.bank * 0.08, -1, 1) };
  return { ...a, throttle: clamp((v - k) * 0.05 + (Math.hypot(...T) - R - P.alt) * 0.03, 0, 0.9) };
}

// ---------- Free flight ----------
// No goals and no stamps: any gentle landing on dry land is fine. Now and then an idea.
const IDEAS = [
  'Free flight! Go wherever you like. Can you land on the ice of Antarctica?',
  'Try a loop: dive for speed, then pull back and keep pulling.',
  'Which countries can you name from above? The label under the dials tells you.',
  'Fly west, after the sun, and watch the two clocks. Can you make the left one stand still, or even run backwards?',
  'Can you find the longest river? Follow it to the sea.',
  'Straight down through the Earth from your garage, a strip floats off the coast of China. Its lamps burn all night. Can you land on it?',
  { note: 'Turn the helpers off (H) and feel what they do for you.', touch: 'Tap Helpers to turn them off, and feel what they do for you.' },
];
const JET_IDEAS = [
  'The jet is all yours. How fast can you go, low over the sea?',
  'Climb until the fire goes out, coast, and light it again below 520 m.',
  'Follow the Andes north. Watch the snow line!',
  'Can you fly round the whole Earth on one tank?',
  'Fly west, after the sun, and watch the two clocks. In a jet you can make the sun come back up!',
  'Straight down through the Earth from your garage, a strip floats off the coast of China. It is short for a jet. Dare to land on it?',
];
export class FreeFlight extends Flight {
  constructor(vehicle) {
    const jet = vehicle === 'jet';
    super({ title: jet ? 'Free flight · the jet' : 'Free flight · the racer', vehicle, startHour: 9, free: true, strips: [HOME, LAMPS], spawn: jet ? -45 : M1.spawnS, soft: 3.5 });
    this.ideas = jet ? JET_IDEAS : IDEAS; this.things = null; this.route = null; this.clocks = true; this.air = jet ? AIR_JET : null; this.reset();
  }
  reset(keep) { super.reset(keep); this.idea = 0; this.ideaT = -99; this.burning = null; }
  watch(P) {
    this.timeAt(...geoOfDir(P.up.x, P.up.y, P.up.z));
    if (this.t - this.ideaT > (this.idea ? 75 : 0) && this.idea < this.ideas.length) { this.ideaT = this.t; this.say(this.ideas[this.idea++]); }
  }
  landed() { this.say('A soft landing! Stop here and the tank gets filled again.'); }
  parked(P) { this.fill(P); this.say('Tank full. Throttle up and off you go!'); }
  // The jet's fire goes out up high here too, and lights again further down, as often as you like.
  fly(h, P) {
    if (!P.cfg.jet) return;
    if (P.lit !== this.burning) {
      const first = this.burning == null; this.burning = P.lit; if (first) return; this.emit(P.lit ? 'relit' : 'flameout', { peak: P.alt });
      this.say(P.lit ? 'Whoomph! It breathes again.' : P.fuel <= 0 ? 'Out of fuel: the fire is out. Glide down and land gently.' : { note: 'Too little air: the fire is out. Glide down below 520 m, then press Space.', touch: 'Too little air: the fire is out. Glide down below 520 m, then tap the big button.' });
    }
    if (P.relight && P.relight !== 'ok') { this.emit('spark', { why: P.relight }); this.say(P.relight === 'slow' ? 'Only a click: the wind must turn the fan first. Nose down, faster than 220 km/h!' : P.relight === 'dry' ? 'Only a click: the tank is empty.' : 'Only a click: still too little air. Wait until you are under 520 m.'); }
  }
  get relight() { const P = this.P; return !this.over && this.phase === 'air' && P?.cfg.jet && !P.lit && !P.starter && P.fuel > 0 ? { ready: P.rho >= CATCH && P.speed >= 60, slow: P.speed < 60 } : null; }
}
export const CATCH = airDensity(520);   // thinner air than this does not take a spark
export const AIR_JET = { max: 1000, marks: [{ alt: 650, text: 'fire goes out', cls: 'bad' }, { alt: 520, text: 'lights again below', cls: 'good' }], space: true };
