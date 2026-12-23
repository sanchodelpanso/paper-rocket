// Coming home. `brake`: turn round and burn until the path falls into the air over the right piece of sea. `fire`: keep the
// shield in the flames, then the small parachute and the big ones. Missions 10 and 11 end with these.
import { R, D2R, clampN, m0, len, dot, mul, unit, sub, cross, worldOfSpace, spaceOfWorld } from '../flight.js';
import { comeDown, pickSea } from '../../sim/entry.js';
import { CHUTES } from '../../sim/rocket.js';
import { ring, height, kmh, magnet, AIR } from './orbit.js';

export const ZONE = 230;   // radius of the ring of buoys (m)
const turnedBack = k => Math.abs(Math.abs(k.tilt + 90)) < 16;
// How far beyond the ring (metres, along the way it flies) the ship would come down.
export function overshoot(f, d = f.fallAt?.dir) { const z = f.m.zone; if (!z || !d) return null; const w = sub(d, z.dir), along = unit(cross(worldOfSpace(f.k.s.n, f.k.s.t), z.dir)); return { x: dot(w, along) * R, d: Math.acos(clampN(dot(unit(d), z.dir), -1, 1)) * R }; }
export function foresee(f, h) { const s = f.k.s; f.seeT = (f.seeT || 0) - h; if (f.seeT > 0) return; f.seeT = s.on ? 0.05 : 0.5; f.fallAt = f.k.orbitNow.rp < R + 990 ? comeDown(s.r, s.v, s.t) : null; }
const zonePlan = f => { const s = f.k.s, z = pickSea(s.r, s.v, s.t, { from: f.m.laps ? 60 : f.def.wait || 34 }); f.m.zone = z && { at: z.at, dv: z.dv, dir: z.dir, mark: z.r }; };
export const landMap = f => (f.m.zone && f.fallAt?.hit ? { kind: 'land', dir: f.m.zone.dir, r: ZONE, cross: f.fallAt.dir } : null);

export const brake = {
  name: 'orbit', quiet: true,
  enter(f) { const s = f.k.s; s.mode = 'tilt'; s.hold = f.k.tilt; f.throttle = 0.25; f.k.tune.min = 0.04; f.m.laps = 0; f.m.burned = 0; zonePlan(f); f.fallAt = null; },
  resume(f) { f.fallAt = null; f.k.tune.min = 0.04; },
  pace(f) { return f.k.s.on ? 0.6 : 1; },
  top: f => f.m.zone && spaceOfWorld(f.m.zone.dir, f.m.zone.at + 105),
  tick(f, h) {
    const k = f.k, s = k.s, z = f.m.zone; foresee(f, h); if (!s.on && f.ctl.tilt) f.m.turned = true; if (f.m.turned) magnet(f, h, -90, 22, 30); if (s.on) { f.m.burned += h; const o = overshoot(f); if (f.assist) f.throttle = !o || o.x > 3200 ? 0.25 : o.x > 1100 ? 0.12 : 0.045; }
    if (z && s.t > z.at + 26 && !s.on && !f.fallAt?.hit && k.alt > AIR) { f.m.laps++; zonePlan(f); f.say('Not to worry: an orbit gives you another try. One more lap!', 5); f.emit('lap'); }
    if (k.alt < 860 && s.parts.length > 1 && !s.dead) f.k.s.fiery = true;
  },
  path(f) { const c = f.fallAt, el = f.k.orbitNow; return c && (c.hit || c.out) ? { kind: 'fall', apex: el.ra - R, apexT: 0, apexR: f.k.s.r, pts: c.pts, ts: c.ts, hit: c.hit, el } : { kind: 'orbit', el, apex: el.ra - R }; },
  lost(f, why) { return why === 'burn' || why === 'crumple' ? ['TOASTED', 'The engine was still in front of the shield when the fire came. Drop it before you reach the air.', 1] : null; },
  action(f) {
    const k = f.k, s = k.s, z = f.m.zone, o = overshoot(f), left = z ? z.at - s.t : 0; if (s.on) return { id: 'cut', label: 'Engine off', sub: o ? Math.abs(o.x) < ZONE ? 'inside the ring!' : `${m0(Math.round(Math.abs(o.x) / 10) * 10)} m ${o.x > 0 ? 'too far' : 'too short'}` : `low side: ${height(ring(k).low)}`, hot: !!o && Math.abs(o.x) < ZONE * 0.75, run: () => k.cutoff() };
    if (f.fallAt?.hit && f.m.burned > 0.4) return { id: 'drop', label: 'Drop the engine', sub: 'free the shield', hot: true, run: () => { k.shed('capsule'); f.next(); } };
    if (!turnedBack(k)) return { id: 'burn', label: 'Brake!', sub: 'turn round first', off: true, why: 'Now the engine would push you forward. Turn the nose to the star first: there it points backward.' };
    if (left > 5) return { id: 'skip', label: 'To the marker', sub: `${m0(left)} s: fast-forward`, hot: true, run: () => f.skipTo(z.at - 2) }; return { id: 'burn', label: 'Brake!', sub: 'push against the way you fly', hot: left < 3, run: () => { f.throttle = 0.25; k.ignite(); } };
  },
  // A second way down for whoever burned far from the ring: brake some more.
  extra(f) { const k = f.k; return !k.s.on && f.fallAt && f.m.burned > 0.4 && (!f.fallAt.hit || overshoot(f)?.x > ZONE) && turnedBack(k) && k.alt > AIR + 40 ? { id: 'more', label: 'Brake more', sub: f.fallAt.hit ? 'you would land too far' : 'it only skims the air', run: () => { f.throttle = 0.12; k.ignite(); } } : null; },
  note(f) {
    const k = f.k, s = k.s, o = overshoot(f), z = f.m.zone; if (s.on) return !f.fallAt?.hit ? 'Slower means lower: the far side of your path sinks toward the air. Watch the chart!' : o && o.x > ZONE ? 'There is the ring on the sea! Brake until the cross slides into it.' : o && o.x < -ZONE ? 'A bit too much: you will land before the ring. Engine off!' : 'The cross is in the ring. Engine off!';
    if (f.fallAt?.hit && f.m.burned > 0.4) return o && Math.abs(o.x) < ZONE ? 'Perfect aim. Now drop the engine: the shield underneath must be free.' : 'Your path leads home. Drop the engine: the shield underneath must be free.'; if (f.fallAt && f.m.burned > 0.4) return 'The path only skims the air, and out you come again. Brake a little more.';
    if (!turnedBack(k)) return 'You fly at 780 km/h, and there is no brake pedal. Turn the ship round with {left} or {right}: nose to the star, engine to the front.'; return z && z.at - s.t > 5 ? 'See? Turning changes nothing about your path. Now wait for the marker.' : 'Here! Light the engine: it pushes against the way you fly.';
  },
  show(f) { const k = f.k, q = ring(k), z = f.m.zone, map = k.s.on || f.m.burned > 0.4 ? landMap(f) : null, o = overshoot(f); return { chart: 'path', dial: true, guide: -90, thr: true, map: map && o && Math.abs(o.x) < 5200 ? map : null, zone: z && { dir: z.dir, t: f.fallAt?.hit ? k.s.t + f.fallAt.hit : z.at + 105 }, inst: [['Altitude', m0(k.alt) + ' m', ''], ['Low side', height(q.low), q.low > AIR ? 'above the air' : q.low > 880 ? 'skims the air' : 'deep in the air'], ['Speed', kmh(len(k.s.v)), 'round the Earth']], markers: z && !f.m.burned && z.at > k.s.t ? [{ r: z.mark, label: 'Brake here' }] : null }; },
  shot() { return { az: 28, el: 16, d: 17, up: 0.5, ahead: 0, fov: 48, tau: 1.5 }; },
  auto(f) { const k = f.k, a = f.action, o = overshoot(f); f.ctl.tilt = turnedBack(k) ? 0 : -1; if (!a || a.off) return; if (a.id === 'cut') { if (o && o.x < 60) f.act(); } else if (a.id === 'burn') { if (a.hot) f.act(); } else f.act(); },
};

// ---------- Through the fire ----------
// Lumps of thicker air on the way: [seconds after the air begins, how far it knocks the ship over in full fire (degrees; + it comes from below and lifts the nose, − from above)].
// Each one is seen coming (view/hazards.js) and is all that pushes the ship, besides a small tremble.
export const LUMPS = [[2.6, 11], [4.6, 12], [6.5, -10], [8.1, 13], [9.5, 12], [10.9, -11], [12.5, 12]];
const BLOW = 0.45, SEEN = 1.7;   // how long one pushes, and how long before that it is announced (s)
const knock = t => { let w = 0; for (const [at, k] of LUMPS) { const x = (t - at) / BLOW; if (x > 0 && x < 1) w += k * (1 - Math.cos(x * 2 * Math.PI)) / BLOW; } return w; };
const inAir = f => f.m.fireT == null ? -9 : f.k.s.t - f.m.fireT, shoveOf = k => clampN(k.glow * 1.5, 0, 1);
const toAir = f => { const c = f.fallAt; if (!c) return 0; for (let i = 0; i < c.pts.length; i++) if (len(c.pts[i]) - R < AIR + 30) return c.ts[i]; return 0; };
export const fire = {
  name: 'the fire', quiet: true,
  enter(f) { const s = f.k.s; s.mode = 'shield'; s.lean = 0; s.fiery = true; f.throttle = 0; f.seeT = 0; f.m.hot = 0; f.fallAt = comeDown(s.r, s.v, s.t); f.m.zone ||= f.fallAt.hit ? { dir: f.fallAt.dir, at: s.t } : null; },
  resume(f) { f.fallAt = null; f.seeT = 0; },
  pace(f) { const k = f.k; return k.s.landed ? 1 : k.s.chute && k.agl > 130 ? 1.6 : k.alt > AIR ? 1 : k.glow > 0.2 ? 0.55 : 0.9; }, top: f => f.m.zone && spaceOfWorld(f.m.zone.dir, f.k.s.t),
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m; if (f.over) return; foresee(f, h); m.hot = Math.max(m.hot, s.heat); m.vMax = Math.max(m.vMax || 0, len(s.v));
    if (!s.chute && !s.landed) { const shove = shoveOf(k), t = inAir(f), hit = LUMPS.find(([at]) => t >= at && t - h < at); if (hit) f.emit('lump', hit[1] * shove); s.lean += ((knock(t) + Math.sin(t * 2.3 + 2) * 2.6) * shove + (f.assist ? 0 : s.lean * 0.25 * shove)) * h; if (f.assist && !f.ctl.tilt) s.lean -= s.lean * 0.05 * h; }
    if (k.rho > 0) m.fireT ??= s.t; if (k.glow > 0.3) m.lit = true;
    if (s.landed) { m.rest = (m.rest || 0) + h; if (s.touch.down > 11) return f.lose('SPLAT', `It hit the water at ${m0(s.touch.down * 3.6)} km/h, and water is hard at that speed. Open the big parachutes at about 80 m.`, 0.8); if (m.rest > 1) f.def.home(f); return; }
    if (s.touch && s.touch.down > 14) return f.lose('SPLAT', s.chute?.kind === 'main' ? 'The big parachutes had no time to fill. Open them a little higher.' : `It hit the water at ${m0(s.touch.down * 3.6)} km/h, and water is hard at that speed. Open the big parachutes at about 80 m.`, 0.8);
    if (s.chute?.torn && s.chute.t > 2) return f.lose('SHREDDED', `The parachute opened at ${m0(m.chuteV * 3.6)} km/h, and the air tore it to ribbons. Wait until the needle is green.`, 0.6);
  },
  event(f, type, d) { if (type === 'chute') f.m.chuteV = d.speed; },
  // The lumps in sight: i, seconds until it hits, how hard, how big it looks.
  lumps(f) { const k = f.k, t = inAir(f), big = shoveOf(k); return f.over || k.s.chute || t < 0 || big < 0.2 && t > 4 ? [] : LUMPS.map(([at, w], i) => ({ i, left: at - t, k: w, big })).filter(l => l.left < SEEN && l.left > -0.16); },
  tags(f, g) { return this.lumps(f).filter(l => l.left > 0.1 && g.lumps.at.has(l.i)).map(l => ({ id: 'lump' + l.i, p: g.lumps.at.get(l.i), text: '!', lift: l.k > 0 ? 1.1 : -0.75, edge: true })); },
  path(f) { const c = f.fallAt; return c ? { kind: 'fall', apex: f.k.alt, apexT: 0, apexR: f.k.s.r, pts: c.pts, ts: c.ts, hit: c.hit, el: f.k.orbitNow } : null; },
  lost(f, why) { return why === 'burn' ? ['TOASTED', 'The flames got round the shield. Keep the needle on the star, within 15 degrees: then the hot air slides past.', 1] : null; },
  action(f) {
    const k = f.k, s = k.s; if (s.landed) return null; if (!s.chute && k.alt > AIR + 60) { const T = toAir(f); return T > 4 ? { id: 'skip', label: 'To the air', sub: `${m0(T)} s: fast-forward`, hot: true, run: () => f.skipTo(s.t + T) } : null; }
    if (!s.chute && k.alt < 900 && k.vUp < 0 && k.glow < 0.6) { const ok = k.speed < CHUTES.small.max; return { id: 'small', label: 'Small parachute', sub: ok ? 'slow enough now' : 'too fast!', hot: ok && k.alt < 270, run: () => k.open('small') }; }
    if (s.chute?.kind === 'small' && !s.chute.torn && k.agl < 200) { const ok = k.speed < CHUTES.main.max; return { id: 'main', label: 'Three big ones', sub: ok ? 'now they will hold' : 'too fast!', hot: ok && k.agl < 100, run: () => k.open('main') }; } return null;
  },
  note(f) {
    const k = f.k, s = k.s, off = Math.abs(s.lean || 0); if (s.landed) return s.landed === 'sea' ? 'Splashdown! Welcome home.' : 'Down on dry land. A bit bumpy, but home!'; if (s.chute?.kind === 'main') return 'Three parachutes, and a soft splash.'; if (s.chute) return k.agl > 110 ? 'The small one holds it steady and brakes. The big ones come at about 80 m.' : 'Now the big ones!';
    if (k.alt > AIR + 60 || !f.m.lit && k.alt > 700) return 'Shield first. In a moment the air begins, and you arrive at 800 km/h.'; if (off > 17) return `Too far over! The fire creeps round the edge. Back to the star with ${s.lean > 0 ? '{left}' : '{right}'}!`; if (k.glow > 0.2 && off > 9) return `Careful: bring the needle back to the star with ${s.lean > 0 ? '{left}' : '{right}'}.`; if (inAir(f) > 0.6 && inAir(f) < LUMPS[2][0]) return 'Lumps of thicker air ahead! Each one knocks the ship off the star: bring it back with {left} and {right}.'; if (k.glow > 0.3) return 'The air cannot get out of the way fast enough. It is squeezed until it glows, and the shield pushes it aside.';
    if (k.alt > 300) return k.speed > 90 ? 'The worst is over. The air brakes you now, and costs no fuel.' : 'Slow at last. Small parachute at about 250 m.'; return 'Wait for the green part of the needle, then the small parachute.';
  },
  show(f) {
    const k = f.k, s = k.s, u = k.upNow, a = mul(k.air, -1), ideal = len(a) > 3 ? Math.atan2(dot(a, k.fwd), dot(a, u)) / D2R : 0, chute = !s.chute || s.chute.kind === 'small', near = k.alt < 480; const heat = { label: 'Heat of the hull', v: s.heat, zones: [[0, 0.7, '#7cbf63'], [0.7, 0.88, '#f0c24a'], [0.88, 1, '#d9483b']], mark: 0.7, text: Math.round(s.heat * 100) + '%', sub: Math.abs(s.lean || 0) > 15 ? 'shield not in front!' : 'shield in front', warn: s.heat > 0.7 };
    return { chart: 'path', dial: !s.chute && !s.landed, guide: ideal, dialKind: 'capsule', gauges: near || s.chute || s.landed ? [] : [heat], chute: chute && (near || s.chute) && !s.landed ? { v: k.speed, max: s.chute ? CHUTES.main.max : CHUTES.small.max, open: false } : null, map: k.alt < 700 || s.landed ? landMap(f) || f.lastMap : null, zone: f.m.zone && { dir: f.m.zone.dir, t: s.t } };
  },
  shot(f, game) { const k = f.k, s = k.s; if (s.landed) return { az: 34 + Math.sin(game.real * 0.2) * 8, el: 14, d: 15, up: 0.4, ahead: 0, fov: 48, tau: 2.4 }; if (s.chute) return null; return k.alt > AIR + 40 ? { az: 34, el: 12, d: 13, up: 0, ahead: 0, fov: 48, tau: 1.6 } : k.glow > 0.12 ? { az: 27, el: -5, d: 13.5, up: 1.3, ahead: 3, aheadUp: 1.9, fov: 52, tau: 1.6 }   /* from the side, with room ahead of the shield: there the lumps come from */ : { az: 30, el: 10, d: 19, up: 0, ahead: 0, fov: 50, tau: 1.8 }; },
  auto(f) { const k = f.k, s = k.s, a = f.action; f.ctl.tilt = Math.abs(s.lean) > 2.5 ? -Math.sign(s.lean) : 0; if (!a || a.off) return; if (a.id === 'skip' || a.hot) f.act(); },
};
