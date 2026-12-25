// Free flight, after the last mission: nobody sets a goal any more. `wander`: your own rocket, wherever it goes. `hop`: the
// lander, up and down over the Moon as often as you like. `loiter`: the probe beside Pebble, flown by hand. A flight ends when
// the ship is down for good, or with "Finish the flight" in the pause menu; then the record card comes (ui/cards.js, free).
// The definitions (FREE in rocketMissions.js) say which of the mission legs come after `wander`: a rocket with a capsule or a
// lander can still take the whole trip to the Moon, with the same helpers as in Missions 11 and 12.
import { PARTS, R, D2R, clampN, m0, len, dot, mul, add, unit, cross } from '../flight.js';
import { CHUTES } from '../../sim/rocket.js';
import { speedGain } from '../../sim/parts.js';
import { flyToOrbit } from '../../sim/guide.js';
import { sunlight } from '../../sim/transfer.js';
import { GM_EARTH, LOW_ORBIT } from '../../sim/orbit.js';
import { RM, SITE, moonDir, moonHeight, toMoon } from '../../sim/moon.js';
import { qAxis, qRot } from '../../sim/vec.js';
import { meeting, step, put, bump, dist, pace, stopIn, spot } from '../../sim/drift.js';
import { SPACE, empties, relight, ring, height, kmh, staged, thin, THIN } from './orbit.js';
import { AIR } from '../../sim/size.js';
import { moonOrbit, trip } from './moon.js';
import { toRing, land, SAFE, LEGS, MOST, hoverOf } from './land.js';
import { RING, BODY, DASH, plane, sample as grab } from './spiral.js';

const G = '#7cbf63', Y = '#f0c24a', RED = '#d9483b', pct = x => Math.round(x * 100) + '%', S = moonDir(SITE.lat, SITE.lon);
const kindOf = k => (k.engine ? PARTS[k.engine.id].engine.kind : null), chuteOf = k => k.s.parts.find(p => PARTS[p.id].chute)?.id || null;
const legAt = (f, name, from = 0) => f.def.legs.findIndex((l, i) => i >= from && l.name === name);
const jump = (f, i) => { f.m.leg = i - 1; f.next(); };
// The flight is over because the player says so, or because the ship is home. line: what to say about it on the card.
export function finish(f, line = '', shout = 'What a flight!') { if (f.over) return; f.win({}, { free: true, line, shout, stats: f.def.stats(f), wait: 1.7 }); }
// The small buttons over the big ones: how fast time runs, and whatever else there is to choose.
const times = (f, L) => (L.length > 1 && !f.goal && !f.over ? L.map(x => ({ id: 'x' + x, label: '×' + x, on: Math.round(f.speedUp) === x, run: () => { f.speedUp = x; } })) : []);
const enough = f => ({ id: 'end', label: 'Finish the flight', sub: 'and see your records', run: () => f.def.home(f) });

// ---------- Your own rocket ----------
const speedLeft = k => speedGain(k.s.parts).reduce((a, s) => a + s.dv, 0);
const FAR = 9000, MOON = { capsule: 165, lander: 235 };   // the speed (m/s) a trip to the Moon still needs from a low orbit
const LEAN = { pro: 'ahead: the far side climbs', retro: 'back: the far side sinks', out: 'away from the Earth', in: 'toward the Earth' };
const cargoOf = f => (f.k.has('lander') ? 'lander' : f.k.has('capsule') ? 'capsule' : null);
// Is it on a path that leads down into the air?
const coming = (k, q = ring(k)) => k.s.body === 'earth' && !k.s.on && q.low < SPACE - 60 && (k.vUp < -1 || k.alt < SPACE && !k.canPush && k.vUp < 2);
// The capsule alone, with its shield free: from here on it is a homecoming like in Mission 10. Coming from far away it is faster, and it glows by itself.
function shield(f) { const k = f.k, fast = len(k.s.v) > 265; if (k.s.parts.length > 1) k.shed('capsule'); k.tune.heat = fast ? 0.9 : 3; k.tune.glow = fast ? 1.6 : 3; f.m.zone = null; jump(f, legAt(f, 'the fire')); }
const goHome = f => { f.k.tune.heat = f.k.tune.glow = 3; jump(f, legAt(f, 'orbit', legAt(f, 'the fire'))); };   // the leg `brake` comes after the first `fire`

export const wander = {
  name: 'free', enter(f) { const m = f.m; m.stageAt = null; m.dryAt = null; m.ang = 0; m.u = null; m.lap = 0; m.orbit = 0; m.vMax = 0; },
  pace(f) { const k = f.k, s = k.s; return s.clamp || s.landed ? 1 : s.on && k.alt < SPACE + 100 && kindOf(k) !== 'ion' ? 0.65 : s.chute && k.agl > 130 ? 2 : 1; },
  chips(f) { const list = times(f, this.warp(f)); if (this.extra(f)?.id === 'moon' && this.canHome(f)) list.push({ id: 'home', label: 'Fly home', key: 'B', run: () => goHome(f) }); return list; },
  canHome: f => f.k.has('capsule') && f.k.s.parts.length > 1 && f.k.canPush,
  // How fast time may run just now.
  warp(f) { const k = f.k, s = k.s; return k.canWarp() ? [1, 4, 16, 60] : s.clamp || s.landed || s.on || (k.alt < SPACE && k.vUp > 0) ? [1] : [1, 4]; },
  points: f => (f.k.s.clamp || f.k.s.landed || f.k.alt < SPACE || f.goal ? null : ['pro', 'retro', 'out', 'in']),
  path(f) { const k = f.k; if (k.s.body === 'moon') return { kind: 'moon', el: moonOrbit(k).el, apex: 0 }; const q = ring(k); return !k.s.clamp && !k.s.landed && (k.alt > FAR || q.high > FAR + 4000 || q.el.e >= 1) ? { ...trip(f), el: q.el } : f.ahead(); },
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m, moon = s.body === 'moon'; if (s.clamp) return; if (f.speedUp > 1 && !this.warp(f).includes(f.speedUp)) f.speedUp = 1; if (f.over) return;
    m.vMax = Math.max(m.vMax, moon ? 0 : k.alt > SPACE ? len(s.v) : k.speed); m.top = Math.max(m.top, s.apex); if (kindOf(k) === 'ion') s.sun = sunlight(s.r, s.t); relight(f); const q = ring(k);
    // down, on wheels of cloth or on the flame
    if (s.landed) {
      const t = s.touch, down = t?.down || 0, most = s.landed === 'moon' ? LEGS : s.landed === 'sea' ? 11 : 9; m.rest = (m.rest || 0) + h; if (down > most) return f.lose(...this.hard(f, down)); if (!m.down) { m.down = { v: down, on: s.landed }; if (!s.chute && s.starts) f.emit('cheer', s.landed === 'moon' ? 'On the Moon!' : 'Landed!'); }
      if (m.rest > 1.3 && !(k.canPush && kindOf(k) === 'liquid' && !s.chute)) this.home(f); return;
    }
    m.rest = 0; if (!s.touch) m.down = null; if (s.touch && s.touch.down > 14) return f.lose(...this.hard(f, s.touch.down)); if (k.contact) { m.lying = (m.lying || 0) + h; if (m.lying > 25) return this.home(f); }
    if (s.chute?.torn && s.chute.t > 2.4) return f.lose('SHREDDED', `The parachute opened at ${m0(m.chuteV * 3.6)} km/h and the air tore it to ribbons. Wait until the speed needle is green.`, 0.6);
    if (moon) { const i = legAt(f, 'the Moon'); if (i > 0 && cargoOf(f) && !k.has('fairing')) jump(f, i); return; }   // near the Moon the helpers of the missions take over
    // falling fast into the air: it glows
    if (k.alt < 900 * AIR && k.vUp < 0 && len(s.v) > 220) s.fiery = true; if (s.parts.length === 1 && k.has('capsule') && coming(k, q) && !s.touch) return shield(f);
    if (k.alt < SPACE) { m.u = null; return; } const u = unit(s.r); if (m.u) m.ang += Math.atan2(len(cross(m.u, u)), dot(m.u, u)); m.u = u;
    if (q.low >= SPACE && !s.on && q.el.e < 1) { if (!m.orbit) { m.orbit = s.t; m.ang = 0; m.safe = 'Back to the orbit'; f.save(true); f.emit('cheer', 'In orbit!'); } } else if (q.low < SPACE) m.ang = 0;
    const n = m.orbit ? Math.floor(m.ang / (2 * Math.PI)) : 0; if (n > m.lap) { if (!m.lap) f.emit('cheer', 'Once round the world!'); m.lap = n; }
    if (q.el.e >= 1 && k.alt > 75000) { m.gone = 1; this.home(f); }
  },
  hard(f, v) { const k = f.k, at = `${m0(v * 3.6)} km/h`; return k.s.body === 'moon' ? ['NEW CRATER', `You hit the Moon at ${at}. There is no air to slow you down: only an engine can do that.`, 1.2] : ['SPLAT', k.s.chute ? `The parachute was still too small: you came down at ${at}. Open it a little higher.` : `It came down at ${at}. ${chuteOf(k) ? 'Open the parachute before the ground arrives.' : 'A parachute would bring it home in one piece.'}`, 0.8]; },
  // Home, or as far as it goes: the record card.
  home(f) {
    const s = f.k.s, m = f.m; if (m.gone) return finish(f, 'It is so fast now that the Earth can never pull it back. It flies on round the Sun, like a tiny planet.', 'Off into space!'); if (s.landed === 'moon') return finish(f, 'It stands on the Moon, and nothing up there will ever knock it over.', 'On the Moon!');
    if (s.landed) return finish(f, s.chute ? 'Up, around and safely down again. The oldest trick of all: come home in one piece.' : s.touch?.tilt < 25 ? 'You came down on the flame, like the newest rockets do. They fly again the next week!' : 'Down again. Not very elegant, but in one piece!', s.landed === 'sea' ? 'Splashdown!' : 'Home again!');
    finish(f, m.orbit ? 'It keeps going round, lap after lap, without a drop of fuel.' : '');
  },
  event(f, type, d) {
    const m = f.m, s = f.k.s; if (type === 'burnout') m.dryAt = s.t; if (type === 'chute') m.chuteV = d.speed; if (type === 'stage') { if (m.dryAt && s.t - m.dryAt < 9 && f.k.vUp > -8 && !(m.orbit && ring(f.k).low >= SPACE)) m.stageAt = s.t; m.dryAt = null; } if (type === 'payload') { m.sat = ring(f.k).low >= SPACE; if (m.sat) f.emit('cheer', 'It stays up here!'); }
  },
  lost(f, why) {
    const k = f.k; if (why === 'burn' || (why === 'crumple' && k.vUp < 0 && len(k.s.v) > 170)) return ['TOASTED', `Fast as a comet into the air, and it hit like a wall of fire. ${f.ids.some(p => (p.id || p) === 'capsule') ? 'Drop everything under the capsule first, so that its shield is free.' : 'Only a capsule with a shield can come home from up here.'}`, 1];
    return why === 'crumple' && k.flank > 0.35 ? ['CARTWHEEL', 'The nose swung across the wind and the air broke the rocket. In thick air, lean only a little at a time.', 1.2] : null;
  },
  action(f) {
    const k = f.k, s = k.s, m = f.m, kind = kindOf(k); if (s.clamp) return s.on ? { id: 'wait', label: 'Fire!', off: true } : { id: 'go', label: 'Ignition!', sub: 'three, two, one', hot: true, run: () => f.launch() };
    if (s.landed) return k.canPush && kind === 'liquid' && !s.chute ? { id: 'again', label: 'Take off again', sub: `${pct(k.stageProp / k.stageCap)} fuel left`, run: () => { f.throttle = 1; k.ignite(); } } : null; const e = empties(f); if (e) return e; const q = ring(k), down = coming(k, q), low = k.alt < SPACE + 40;
    if (k.has('fairing') && k.alt > 740 * AIR && !down) return { id: 'shells', label: 'Open the shells', sub: thin(k) ? 'thin air: only weight now' : k.alt < THIN ? 'the air is still thick!' : 'too fast for this air!', hot: thin(k), run: () => k.openFairing() };
    if (down && low && k.has('capsule') && s.parts.length > 1) return { id: 'drop', label: 'Free the capsule', sub: 'the shield must be in front', hot: true, run: () => shield(f) };
    if (down && low && !s.chute && chuteOf(k)) { if (staged(k)) return { id: 'stage', label: 'Drop this stage', sub: 'too heavy for the cloth', hot: true, run: () => k.stage() }; const ok = k.speed < CHUTES.single.max || k.q < 60; return { id: 'chute', label: 'Parachute', sub: ok ? 'now it is safe' : 'too fast!', hot: ok && k.agl < 320, run: () => k.open('single') }; }
    if (s.chute) return null; if (s.on && kind === 'solid') return { id: 'none', label: 'No off-switch', sub: 'solid fuel burns to the end', off: true, why: 'Solid fuel burns until it is gone. That is why you plan before you light it.' };
    if (s.on) return { id: 'cut', label: 'Engine off', sub: k.alt < SPACE || q.low < 0 ? (f.path?.apex ? `the top would be ${height(f.path.apex)}` : '') : `low side: ${height(q.low)}`, run: () => k.cutoff() };
    if (k.canPush && !(kind === 'solid' && s.starts)) return { id: 'light', label: 'Engine on', sub: k.alt > SPACE ? LEAN[s.mode] || 'push where the nose points' : s.starts ? 'light it again' : 'now', run: () => { if (k.alt > SPACE) f.throttle = Math.min(f.throttle, 0.6); k.ignite(); } }; return null;
  },
  extra(f) {
    const k = f.k, s = k.s, m = f.m, free = !s.on && k.alt > SPACE; if (s.clamp || f.goal) return null; if (s.landed) return enough(f); if (s.chute) return null;
    if (k.has('glasssat') && !k.has('fairing') && k.alt > 820 * AIR && !s.on) { const up = ring(k).low >= SPACE; return { id: 'free', label: 'Let it go', sub: up ? 'it will stay up here' : 'it will fall back', hot: up, run: () => k.release('glasssat') }; }
    if (s.body === 'moon' || !free) return null; const q = ring(k), up = q.low >= SPACE, has = cargoOf(f), v = speedLeft(k);
    if (up && has && !k.has('fairing') && q.high < 6000 && legAt(f, 'the Moon') > 0) { const need = MOON[has], go = v >= need; if (go || has === 'lander') return { id: 'moon', label: 'To the Moon', sub: go ? 'the helpers know the way' : 'not enough fuel', off: !go, why: `The trip to the Moon needs ${need} m/s more speed, and your tanks hold only ${m0(v)}. Bring more fuel, or carry less!`, run: () => jump(f, legAt(f, 'orbit')) }; }
    if (up && this.canHome(f) && q.high < 6000) return { id: 'home', label: 'Fly home', sub: 'the helpers know the way', run: () => goHome(f) };
    if (!up && k.has('capsule') && s.parts.length > 1 && q.low < SPACE - 60 && k.vUp < 0) return { id: 'drop', label: 'Free the capsule', sub: 'before the air begins', hot: k.alt < SPACE + 700, run: () => shield(f) };
    if (!up && k.vUp > 0 && q.el.e < 1 && q.el.toAp > 9 && q.el.toAp < q.el.T / 2) return { id: 'top', label: 'To the top', sub: `${m0(q.el.toAp)} s: fast-forward`, run: () => f.skipTo(s.t + q.el.toAp - 5) }; return up && !k.canPush ? { ...enough(f), hot: m.lap > 0 } : null;
  },
  note(f) {
    const k = f.k, s = k.s, m = f.m, q = ring(k), what = cargoOf(f); if (s.clamp) return s.on ? 'Fire!' : what ? `No goal and no stamps: this one is yours. Reach orbit, and {act2} takes your ${what} to the Moon.` : 'No goal and no stamps: this one is yours. How high will it go? And will it come down again in one piece?';
    if (s.landed) return k.canPush && !s.chute ? 'It stands! Take off again, or call it a day with {act2}.' : 'Down in one piece!'; if (s.chute) return s.chute.torn ? 'The parachute is in ribbons!' : 'Gently down.'; if (k.boost && k.boost.prop <= 0) return 'The boosters are burnt out. Drop them!'; if (staged(k) && k.stageProp <= 0) return 'This stage is empty. Drop it!';
    if (s.body === 'moon') return 'The Moon pulls you now, and there is no air to slow you down. Only an engine helps!'; if (k.q > s.qMax * 0.85 && s.on) return 'The air pushes hard. Ease off with {less}.'; if (k.has('fairing') && thin(k) && !coming(k, q)) return 'Thin air. Open the shells!';
    if (coming(k, q) && k.alt < SPACE + 40) return k.has('capsule') ? 'The air is coming. Free the capsule, so that the shield is in front!' : chuteOf(k) ? k.speed > CHUTES.single.max ? 'Falling fast! Wait for the green part of the speed needle before you open the parachute.' : 'Below 300 m, open the parachute.' : k.canPush ? 'No parachute? Then land on the flame: feet down, and push just before the ground!' : 'Nothing left to slow it down. Oh dear.';
    if (k.alt < SPACE) return !s.on ? 'Coasting, like a thrown ball.' : k.alt < 90 ? 'Up it goes! {left} and {right} lean it, and the dashed path shows where you would coast.' : Math.abs(k.tilt) < 8 && k.alt > 300 ? 'Straight up falls straight back. Lean over to gain speed sideways, if you want to stay up there.' : 'The dashed path shows where you would coast if the engine stopped now.';
    if (q.low >= SPACE) return s.on ? 'Every push changes the <b>other side</b> of your path. Watch the chart!' : !k.canPush ? 'In orbit, with empty tanks. You go round and round, for ever.' : m.lap > 0 && what === null ? 'You can go anywhere from here. Push ahead again and again: how far out can you get?' : 'In orbit! Point the nose with the small buttons. A push <b>ahead</b> lifts the far side of your path, a push <b>back</b> lowers it.';
    if (s.on) return q.low < 0 ? 'Out of the air! To stay up you need speed sideways: turn the nose level and watch the far side of your path climb out of the ground.' : 'The far side is out of the ground, but still in the air. A bit more!'; return k.vUp > 0 ? 'Out of the air, and still climbing. At the top, a push sideways counts the most.' : k.canPush ? 'You are falling back. Push sideways, or enjoy the ride down!' : 'Falling back. Enjoy the view!';
  },
  show(f) {
    const k = f.k, s = k.s, moon = s.body === 'moon', q = ring(k), air = k.alt < SPACE, down = coming(k, q), kind = f.path?.kind, cloth = chuteOf(k) && !k.has('capsule') && !staged(k), rec = f.record?.high;
    const inst = moon ? [['Above the Moon', height(Math.max(0, k.moonAlt - (k.mGround || 0))), k.vDown > 1 ? `falling ${m0(k.vDown)} m/s` : ''], ['Speed', kmh(len(k.mVi)), 'round the Moon'], ['Speed left', m0(speedLeft(k)) + ' m/s', 'in the tanks']] : air || s.landed ? undefined : [['High side', q.el.e >= 1 ? 'no end' : height(q.high), k.alt > 9950 ? `now: ${height(k.alt)}` : ''], ['Low side', height(q.low), q.low < 0 ? 'you would fall back' : q.low < SPACE ? 'still in the air' : 'clear of the air!'], ['Speed', kmh(len(s.v)), 'round the Earth']];
    return { chart: 'path', dial: !s.landed && !s.chute, guide: null, push: air && !s.chute && !down && !s.landed, thr: kindOf(k) === 'liquid' && !s.landed && !s.chute, chute: down && air && cloth && !s.landed ? { v: s.chute ? 0 : k.speed, max: CHUTES.single.max, open: !!s.chute } : null, inst, map: kind === 'trip' ? { kind: 'trip' } : kind === 'moon' ? { kind: 'moon' } : null,
      marks: [{ h: SPACE, label: 'The air ends here', dim: true }, ...(rec > 250 && rec < 2600 * AIR && Math.abs(rec - SPACE) > 90 * AIR ? [{ h: rec, label: 'Your record' }] : [])] };
  },
  shot(f) { const k = f.k, s = k.s; return s.clamp || s.landed || s.chute || k.alt < SPACE + 60 ? null : { az: s.on ? -34 : 24, el: s.on ? 13 : 19, d: 14 + k.W.top * 1.25, up: 0, ahead: s.on ? 4 : 0, fov: 50, tau: 2 }; },
  // Test pilot: up to an orbit if the rocket can, then whatever the white button offers.
  auto(f) {
    const k = f.k, s = k.s, m = f.m, a = f.action, b = this.extra(f); f.ctl.tilt = 0; if (f.goal || f.count) return; if (a && a.hot && !a.off) return void f.act(); if (s.clamp || s.chute) return; if (s.landed) return void (b && f.second());
    const P = f.pilot ||= { G: { top: cargoOf(f) === 'lander' ? 92 : 75, soft: cargoOf(f) === 'capsule' ? 320 * AIR : 200 * AIR, kick: 40 }, H: LOW_ORBIT, dt: 1 / 60 }; if (s.stages && !P.second) { P.second = true; P.stageT = s.t; } if (P.st !== 'done' && !m.orbit && kindOf(k) !== 'solid' && s.body === 'earth' && k.canPush && !(coming(k) && k.alt < SPACE)) { flyToOrbit(k, P); f.throttle = k.q > s.qMax * 0.85 && s.on ? 0.5 : k.ctl.throttle; return; }
    if (b && !b.off && ['free', 'moon', 'home', 'drop'].includes(b.id)) return void f.second(); if (m.orbit && !s.on) { f.speedUp = this.warp(f).at(-1); if (m.lap >= 1) this.home(f); }
  },
};

// ---------- The lander: up and down over the Moon ----------
const wayTo = (f, d) => Math.acos(clampN(dot(d, S), -1, 1)) * RM, under = k => toMoon(k.M, k.mUp);
// Is there flat ground for the rover: a strip ahead of the ship, twelve metres long?
function flatAhead(k) { const d = under(k), x = toMoon(k.M, k.fwd), h0 = moonHeight(d); for (let i = 1; i <= 6; i++) { const h = moonHeight(unit(add(d, mul(x, i * 2.1 / RM)))) - h0; if (Math.abs(h) > 0.3) return false; } return true; }
export const hop = {
  name: 'the last 200 metres', quiet: true, path: () => null, pace: () => 0.9,
  enter(f) { const s = f.k.s, m = f.m; s.mode = 'tilt'; s.hold = f.k.tilt; f.throttle = 1 / MOST; m.sit = 0; m.sitT = 0; m.lands = 0; m.turn = 0; m.upT = s.t; m.hand = s.t; m.highest = 0; this.resume(f); }, resume(f) { f.k.tune.min = 0.004; f.k.tune.tiltRate = 60; },
  lever: f => (f.m.sit ? 0 : (f.throttle * MOST + (f.assist && f.k.agl < 30 && f.k.s.t - f.m.upT > 3 ? clampN((f.k.vDown - SAFE(f.k.agl)) * 0.35, 0, 0.5) : 0)) * hoverOf(f.k)),
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m, c = f.ctl.tilt, q = m.at = toRing(k); if (f.over) return; if (m.sit) { m.sitT += h; if (!m.stand && m.sitT > 5) this.stand(f, s.touch?.tilt || 0); return; }
    m.highest = Math.max(m.highest, k.agl); if (!s.on && k.stageProp > 0) k.ignite(); if (s.touch && k.contact && s.t - m.upT > 1.8) return this.down(f, { down: Math.max(0, k.vDown), side: k.vSide });   // a hop so low that the feet hardly left the ground
    s.hold = clampN(s.hold, -48, 48); if (f.assist && !c) { s.hold *= Math.exp(-h * 2.6); if (Math.abs(q.vx) < 0.6) s.hold += clampN(-q.vx * 3 - s.hold, -8, 8) * h * 1.5; }
    if (m.turn) { const a = Math.sign(m.turn) * Math.min(Math.abs(m.turn), 55 * h); s.n = unit(qRot(qAxis(k.mUp, -a * D2R), s.n)); m.turn = Math.abs(m.turn) < 1e-3 ? 0 : m.turn - a; }   // the whole ship turns, and the way ahead with it
    const near = Math.abs(q.z) < 60 && Math.abs(q.x) < 130 && !m.turn; s.yaw = clampN(((near ? q.z * 0.05 : 0) + q.vz * 0.42) / 1.62, -0.3, 0.3) / D2R; if (k.stageProp <= 0 && !m.dry) { m.dry = 1; f.say('The tank is empty!', 3); }
    if (k.moonAlt > 9000) f.lose('DRIFTING', 'So high up the Moon hardly holds you any more, and the tank is nearly empty. Hops work better!', 0.6);
  },
  // Feet on the ground.
  down(f, d) {
    const k = f.k, s = k.s, m = f.m, q = toRing(k), off = Math.hypot(q.x, q.z); s.on = false; f.throttle = 0; m.sit = 1; m.sitT = 0; m.stand = 0; m.turn = 0; m.touch = { down: d.down, side: d.side, off, fuel: k.stageProp / (k.stageCap || 1), t: s.t - m.hand };
    if (d.down > LEGS) return f.lose('NEW CRATER', `You came down at ${d.down.toFixed(1)} m/s. The legs hold 3. Slow down earlier: keep the needle in the green all the way.`, 1.4); if (s.legs < 0.9) return f.lose('BELLY FLOP', 'The legs were still folded! Unfold them below 50 m.', 1.4); if (d.side > 1.05) return f.lose('TIPPED OVER', `You slid sideways at ${d.side.toFixed(1)} m/s, and the feet caught. Lean against the slide until it stops, then land.`, 1.8);
    m.lands++; m.soft = Math.min(m.soft ?? 99, d.down); if (off < (m.close ?? 1e9)) m.close = off; f.emit('contact');
  },
  // And it stands still: the tank is filled on the ring, and from here you can always start again.
  stand(f, tilt) {
    const k = f.k, s = k.s, m = f.m, d = under(k); m.stand = 1; if (tilt > 32) return f.lose('TIPPED OVER', 'The ground was too steep here, and over it went. Look for a flat place: the ground on the map shows the slope.', 1.6); if (m.last) m.hop = Math.max(m.hop || 0, Math.acos(clampN(dot(d, m.last), -1, 1)) * RM); m.last = d;
    if (m.touch.off < SITE.ring && k.stageProp < k.stageCap * 0.985) { k.keep(() => { for (const p of k.tanks) p.prop = p.cap; }); if (s.landed) k.fix(); m.dry = 0; f.emit('fuel'); } m.safe = 'Back to the last landing'; f.save(true);
  },
  takeOff(f) { const k = f.k, s = k.s, m = f.m; m.sit = 0; m.stand = 0; m.upT = s.t; m.highest = 0; f.throttle = 1.55 / MOST; s.mode = 'tilt'; s.hold = 0; k.ignite(); f.emit('cheer', 'Lift-off!'); },
  event(f, type, d) { if (f.over || f.leg !== this) return; if (type === 'touch' && !f.m.sit) this.down(f, d); if (type === 'landed' && !f.m.stand) this.stand(f, d.tilt || 0); },
  lost: () => ['NEW CRATER', 'That was much too fast. The Moon has a new crater now.', 1.2],
  action(f) { const k = f.k, s = k.s, m = f.m; if (m.sit) return m.stand && k.stageProp > 0 ? { id: 'up', label: 'Take off', sub: `${pct(k.stageProp / k.stageCap)} fuel`, hot: m.sitT > 2.5, run: () => this.takeOff(f) } : null; return s.legsTo ? null : { id: 'legs', label: 'Legs out!', sub: k.agl > 60 ? 'below 50 m' : 'now!', hot: k.agl < 60, run: () => k.legs(true) }; },
  extra(f) { const k = f.k, m = f.m; if (m.sit) return !m.stand ? null : flatAhead(k) ? { id: 'rover', label: 'Rover out!', sub: 'and end the flight', run: () => f.next() } : k.stageProp <= 0 ? enough(f) : null; return { id: 'turn', label: 'Turn', sub: 'look another way', run: () => { m.turn += 45; } }; },
  points: f => (!f.m.sit && Math.hypot(f.m.at?.x || 0, f.m.at?.z || 0) > 60 ? ['ring'] : null),
  // "To the ring": the ship turns until the gold ring lies straight ahead.
  aim(f) { const k = f.k, t = toMoon(k.M, k.fwd), s = toMoon(k.M, cross(k.fwd, k.mUp)), d = under(k), to = unit(add(S, mul(d, -dot(S, d)))); f.m.turn = Math.atan2(dot(to, s), dot(to, t)) / D2R; },
  note(f) {
    const k = f.k, s = k.s, m = f.m, q = m.at || toRing(k), off = Math.hypot(q.x, q.z), v = k.vDown, safe = SAFE(k.agl);
    if (m.sit) return !m.stand ? 'Contact! Engine off.' : k.stageProp <= 0 ? 'Down safely, but the tank is empty. This is where you stay.' : off < SITE.ring ? 'Tank full! You weigh six times less than at home, so a small push is enough. Where to next?' : `Down safely, ${height(off)} from the ring. ${flatAhead(k) ? 'Flat ground, too: the rover could roll out here.' : 'On the gold ring your tank gets filled again.'}`;
    if (k.agl < 55 && !s.legsTo) return 'Legs out! {act}'; if (v > safe * 1.25 && k.agl < 260) return 'Too fast! More push: {more}'; if (k.stageProp < k.stageCap * 0.14) return 'Hardly any fuel left. Land now!'; if (Math.abs(q.vx) > 3.2 && k.agl < 60) return q.vx > 0 ? 'You slide to the right. Lean left against it: {left}' : 'You slide to the left. Lean right against it: {right}';
    if (!m.lands) return k.agl > 90 ? 'The lander is all yours. At the green mark on the lever the engine just carries it. Land wherever you like: on the gold ring your tank gets filled.' : 'Keep the fall needle in the green, and let it settle.'; if (v < -0.6 || s.t - m.upT < 2.5) return k.agl < 40 ? 'Up again! Lean where you want to go, then let go of the keys.' : 'The higher you climb, the more fuel it takes to come down softly.';
    return off > 400 ? 'Far from the ring now. Keep some fuel for the way back!' : k.agl > 12 ? 'No air, no wind: what you started keeps going. Lean against it early.' : 'Gently… let it settle.';
  },
  show(f) {
    const k = f.k, s = k.s, m = f.m, q = m.at || toRing(k), v = k.vDown, safe = SAFE(k.agl), slide = Math.hypot(q.vx, q.vz), off = Math.hypot(q.x, q.z), secs = k.stageProp / Math.max(0.2, hoverOf(k) * PARTS[k.engine.id].engine.F / PARTS[k.engine.id].engine.ve);
    return { chart: 'path', dial: !m.sit, guide: null, thr: !m.sit, hover: 1 / MOST, map: { kind: 'site', q, hit: Math.max(0, k.agl) / Math.max(1.6, v), ring: SITE.ring, inner: SITE.inner, free: true, landed: !!m.sit }, inst: [['Above the ground', m0(Math.max(0, k.agl)) + ' m', m.sit ? '' : v < -0.4 ? `climbing ${(-v).toFixed(1)} m/s` : `falling ${Math.max(0, v).toFixed(1)} m/s`], ['Gold ring', off < SITE.ring ? 'right here' : height(off), m.lands ? `${m.lands} landing${m.lands > 1 ? 's' : ''}` : 'fuel for you'], ['Fuel', pct(k.stageProp / k.stageCap), `${m0(secs)} s of hovering`]],
      gauges: m.sit ? [] : [{ label: 'Falling', v: v / (safe * 2), zones: [[0, 0.5, G], [0.5, 0.65, Y], [0.65, 1, RED]], mark: 0.5, text: `${Math.max(0, v).toFixed(1)} m/s`, sub: `now: up to ${safe.toFixed(1)}`, warn: v > safe * 1.3 && k.agl < 260 }, ...(k.agl < 70 ? [{ label: 'Sliding', v: slide / 4, zones: [[0, 0.22, G], [0.22, 0.4, Y], [0.4, 1, RED]], mark: 0.26, text: `${slide.toFixed(1)} m/s`, sub: 'land under 1.0' }] : [])] };
  },
  tags(f, g) { const q = f.m.at, off = q ? Math.hypot(q.x, q.z) : 0; return g.moonAt && off > 45 ? [{ id: 'ring', p: g.moonAt(S, 3), text: `Gold ring · ${height(off)}` }] : []; },
  shot(f) { const k = f.k; if (!f.m.sit) return land.shot({ k: { agl: k.agl, s: { touch: null } } }); return { az: 24, el: 10, d: 23, up: 0.4, ahead: 0, fov: 50, tau: 2 }; },
  // Test pilot: down on the ring, two hops away and back, then the rover.
  auto(f) {
    const k = f.k, m = f.m, q = m.at, P = f.pilot2 ||= { to: [0, -70, 0] }; if (!q) return; if (m.sit) { f.ctl.tilt = 0; if (m.stand && m.sitT > 2) { if (m.lands >= P.to.length) f.second(); else f.act(); } return; }
    if (k.s.t - m.upT < 9 && m.lands) { f.throttle = (k.agl < 22 ? 1.5 : 1) / MOST; f.ctl.tilt = 0; return; } const to = P.to[Math.min(m.lands, P.to.length - 1)], x = q.x; q.x -= to; land.auto({ k, m: { at: q }, ctl: f.ctl, set throttle(v) { f.throttle = v; }, act: () => f.act() }); q.x = x;
  },
};

// ---------- The probe: round Pebble by hand ----------
const REACH = 118, CALM = 1.6;   // from how near, and how slowly, the arm may go for a sample
const beside = D => Math.abs(D.y) < Math.abs(D.x) * 0.55 + 4;
export const loiter = {
  name: 'beside Pebble', quiet: true, pace: () => 1, warp: f => (f.m.sT ? [1] : [1, 2, 4]),
  begin(f, t) { const { e1, e2 } = plane(t), a = 24 * D2R, c = Math.cos(a), d = Math.sin(a), w = Math.sqrt(GM_EARTH / RING ** 3), p = mul(add(mul(e1, c), mul(e2, d)), RING), v = mul(add(mul(e1, -d), mul(e2, c)), w * RING); f.k.orbit(p, v, t); f.drift = meeting(p, v, t, { x: -150, y: 26, vx: 0.9, vy: -0.1, a: 0, acc: 0.7, dv: 190 }); },
  enter(f) { const m = f.m; m.arm = 0; m.got = 0; m.ang = 0; m.round = 0; m.took = 0; m.bumps = 0; m.pushT = 0; m.q = null; f.k.s.mode = 'target'; put(f.k, f.drift, f.k.s.t); }, resume(f) { f.ctl.fire = 0; put(f.k, f.drift, f.k.s.t); },
  points: () => ['target', 'retro'], chips(f) { return times(f, this.warp(f)); },
  // The little steering jets do the pushing here: the ion engine is too gentle for parking.
  fly(f, h) {
    const D = f.drift, m = f.m, s = f.k.s; if (f.ctl.tilt) s.mode = 'free'; const v = pace(D), back = s.mode === 'retro', want = s.mode === 'target' ? Math.atan2(-D.y, -D.x) : back && v > 0.05 ? Math.atan2(-D.vy, -D.vx) : back ? D.a : null, push = !f.over && (f.ctl.fire || f.ctl.push > 0);
    if (back && push && v < 0.1) { D.vx = D.vy = 0; f.ctl.fire = 0; m.stopped = 1; } else step(D, h, { push: push && !m.stopped, turn: f.ctl.tilt, want, assist: f.assist }); if (!push) m.stopped = 0; if (D.push) { m.pushed = 1; m.pushT -= h; if (m.pushT <= 0) { m.pushT = 0.3; f.emit('puff'); } } else m.pushT = 0; D.push = 0; put(f.k, D, s.t + h); s.sun = 1;
  },
  tick(f, h) {
    const D = f.drift, m = f.m, d = dist(D); if (f.over) return; m.time = (m.time || 0) + h; const hit = bump(D, 0, 0, BODY + 2.4); if (hit > DASH) { f.k.s.dead = 'bump'; f.k.emit('dead', 'bump'); return f.lose('PEBBLE DASH', `You met Pebble at ${hit.toFixed(1)} m/s, and Pebble did not even notice. Nothing slows you down out here: turn round early, and push the other way.`, 1.2); } if (hit) { m.bumps++; f.emit('bump', hit); f.say('Boing! Pebble hardly pulls at all, so off you bounce again.', 3); }
    const q = Math.atan2(D.y, D.x); if (m.q !== null && d < 260) { let e = q - m.q; e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI; m.ang += e; } m.q = q; const n = Math.floor(Math.abs(m.ang) / (2 * Math.PI)); if (n > m.round) { m.round = n; f.emit('cheer', n > 1 ? `${n} times round Pebble!` : 'Once round Pebble!'); }
    m.near = Math.min(m.near ?? 1e9, d - BODY); if (d > 900) { m.lostT = (m.lostT || 0) + h; if (m.lostT > 1 && !m.warned) { m.warned = 1; f.say('Pebble is getting small. Turn the nose to it, and push!', 5); } } else m.warned = 0; if (d > 3000) f.def.home(f);
  },
  action: f => (f.drift.fuel > 0 ? { id: 'push', label: 'Push', sub: f.k.s.mode === 'retro' ? 'hold: slows you down' : 'hold: the little jets', hold: true, hot: !f.m.pushed, run: () => {} } : null),
  extra(f) { const D = f.drift, d = dist(D), v = pace(D), far = d > REACH, fast = v > CALM, side = !beside(D); return { id: 'take', label: 'Take a sample', sub: far ? `come within ${REACH} m` : fast ? 'slow down first' : side ? 'fly to its left or right' : 'the arm is ready', hot: !far && !fast && !side, off: far || fast || side, why: far ? 'Too far away for the arm. Come closer first.' : fast ? `You still glide at ${v.toFixed(1)} m/s. Point back, and push until you hardly move.` : 'Pebble turns under you up here. Fly to its left or right side: there the ground holds still for the arm.', run: () => f.next() }; },
  note(f) {
    const m = f.m, D = f.drift, d = dist(D), v = pace(D); if (D.fuel <= 0) return 'The jets are empty. You glide on, with Pebble beside you.'; if (!m.pushed) return 'Pebble, all for yourself! Hold {act} for a push with the little jets. The ion engine is much too gentle for parking.'; if (v > 3.2 && d < 190) return 'That is fast! Point <b>back</b>, against the way you glide, and push until you slow down.';
    if (d < REACH && v < CALM && beside(D)) return m.took ? 'Another handful? The arm is ready: {act2}.' : 'Close, and hardly moving. The arm is ready: {act2}!'; if (m.round < 1 && Math.abs(m.ang) > 1.2) return `You are on your way round! Pebble hardly pulls, so nothing bends your path but your own pushes. ${Math.round(Math.abs(m.ang) / (2 * Math.PI) * 100)}% done.`;
    return m.took ? 'Can you fly once all the way round Pebble? You must keep pushing toward it, or you sail straight on.' : 'Turn with {left} and {right}. Come close to the left or right side, slowly, and take a sample.';
  },
  show(f) {
    const D = f.drift, m = f.m, d = dist(D), v = pace(D), need = stopIn(D); return { chart: 'path', map: { kind: 'near', r: REACH, body: BODY, name: 'Pebble', far: 230 }, dial: true, guide: 90 - Math.atan2(-D.y, -D.x) / D2R, inst: [['To the ground', height(Math.max(0, d - BODY)), d < REACH ? 'close enough' : `the arm works under ${REACH - BODY} m`], ['Samples', String(m.took), m.round ? `${m.round}× round Pebble` : 'a handful each'], ['Jets', pct(D.fuel), 'left']],
      gauges: [{ label: 'Glide speed', v: v / 8, zones: [[0, 0.2, G], [0.2, 0.5, Y], [0.5, 1, RED]], text: v.toFixed(1) + ' m/s', sub: `stops in ${m0(need)} m`, warn: d < 130 && v > DASH }] };
  },
  other: f => spot(f.drift, f.k.s.t, 0, 0),
  shot(f) { const D = f.drift, d = dist(D), n = clampN((d - 45) / 150, 0, 1), side = D.x < 0 ? -1 : 1; return { az: side * (38 - 26 * n), el: 13 + 6 * n, d: 30 + 160 * n + Math.max(0, d - 195) * 0.8, mix: 0.18 + 0.42 * n, up: 0, ahead: 0, fov: 52, tau: 1.8, globe: 0 }; },
  tags(f, g) { const s = g.set, d = dist(f.drift); return s?.rock?.visible ? [{ id: 'peb', p: s.rock.position, text: d > 130 ? `Pebble · ${m0(d - BODY)} m` : 'Pebble', lift: BODY + 4 }] : []; },
  // Test pilot: in, stop, take one, and then once all the way round it.
  auto(f) {
    const D = f.drift, m = f.m, s = f.k.s, d = dist(D), v = pace(D); f.ctl.fire = 0; f.ctl.tilt = 0; const point = a => Math.abs(((a - D.a + 9 * Math.PI) % (2 * Math.PI)) - Math.PI) < 0.12;
    if (!m.took) { if (d > REACH - 14) { s.mode = 'target'; if (v < 2.4 && point(Math.atan2(-D.y, -D.x))) f.ctl.fire = 1; } else { s.mode = 'retro'; if (v > CALM - 0.7) { if (point(Math.atan2(-D.vy, -D.vx))) f.ctl.fire = 1; } else f.second(); } return; }
    if (m.round >= 1) { this.end = 1; return f.def.home(f); } const q = Math.atan2(D.y, D.x), r = 84, to = [-Math.sin(q), Math.cos(q)], V = 3, wx = to[0] * V - D.x / d * (d - r) * 0.12, wy = to[1] * V - D.y / d * (d - r) * 0.12, ax = wx - D.vx - D.x / d * V * V / r * 1.4, ay = wy - D.vy - D.y / d * V * V / r * 1.4, a = Math.atan2(ay, ax), e = ((a - D.a + 9 * Math.PI) % (2 * Math.PI)) - Math.PI; s.mode = 'free'; f.ctl.tilt = Math.abs(e) < 0.04 ? 0 : clampN(-e * 3, -1, 1); if (Math.hypot(ax, ay) > 0.25 && Math.abs(e) < 0.4) f.ctl.fire = 1;
  },
};
// The arm, as at the end of Mission 13, as often as you like: afterwards the probe is yours again.
export const again = {
  ...grab, enter(f) { f.m.got = 0; f.speedUp = 1; f.k.s.mode = 'free'; grab.enter.call(this, f); }, resume(f) { this.enter(f); put(f.k, f.drift, f.k.s.t); },
  done(f) { const D = f.drift, m = f.m; m.took++; m.arm = 0; m.sT = 0; D.vx = Math.sign(D.x) * 0.5; D.vy = 0; m.leg--; f.k.s.mode = 'free'; m.safe = 'Back to the last sample'; f.save(true); f.emit('cheer', m.took > 1 ? `${m.took} handfuls of Pebble!` : 'A handful of Pebble!'); },
  shot(f) { const c = grab.shot(f), s = f.drift.x < 0 ? -1 : 1; return { ...c, az: s * c.az, ahead: s * c.ahead }; },
  note(f) { const t = f.m.sT; return t < 4.2 ? 'The probe flies the last bit by itself: nose to Pebble, slowly…' : t < 7.4 ? 'The arm goes out. Gently!' : 'Touch… and go!'; },
  show(f) { return { chart: 'path', bare: true, dial: false, lean: false, inst: [['To the ground', Math.max(0, dist(f.drift) - BODY).toFixed(0) + ' m', ''], ['Samples', String(f.m.took + (f.m.got || 0)), 'a handful each'], ['Jets', pct(f.drift.fuel), 'left']] }; },
};
void R;
