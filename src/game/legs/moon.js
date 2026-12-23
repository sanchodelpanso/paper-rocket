// To the Moon and round it. `away`: burn until the path reaches the Moon, then coast. `caught`: brake at the lowest point, so
// the Moon keeps you. `photos`: one lap over the far side with a camera. `homeward`: burn for home. Missions 11 and 12.
//   def.moon: { over: the place on the Moon the path should pass (its own axes), side, low: height of the pass (m) }
import { PARTS, R, D2R, clampN, m0, len, dot, mul, add, sub, mad, unit, cross, elements, predict, GM_MOON } from '../flight.js';
import { moonBurn, moonTrim, homeBurn, homeTrim, drift } from '../../sim/transfer.js';
import { RM, PLACES, moonDir, moonState, toMoon } from '../../sim/moon.js';
import { moonSpace } from '../../sim/celestial.js';
import { rk4 } from '../../sim/orbit.js';
import { empties, relight, staged, dry, missing, height, kmh, magnet, AIR } from './orbit.js';

export const HOLD_ON = 1500;   // the Moon has you when the high side of your path is below this (m)
const goalOf = f => { const g = f.def.moon; return { over: g.over, side: g.side, low: RM + (g.low || 350) }; };
// How hard to push (share of full throttle) for a burn of about a m/s²; fine: the last bit of it.
const soft = (f, a = 5) => Math.min(0.6, a / power(f)), ease = (f, left, a = 5) => soft(f, a) * (left > 16 ? 1 : left > 5 ? 0.5 : 0.17);
export const power = f => { const k = f.k, e = k.engine && PARTS[k.engine.id].engine; return e ? e.F / k.W.m : 1; };   // m/s² at full throttle
export const moonOrbit = k => { const el = elements(k.mRel, k.mVi, GM_MOON); return { el, low: el.rp - RM, high: el.e < 1 ? el.ra - RM : Infinity }; };
const back = k => Math.abs(k.tilt + 90) < 16;
// Camera angles that show a far thing (dir: space axes) behind the ship, `right` and `above` degrees from the middle of the picture.
export function facing(k, dir, right, above) { const u = k.upNow, w = k.fwd, d = unit(dir), el = Math.asin(clampN(dot(d, u), -1, 1)) / D2R, az = Math.atan2(dot(d, w), dot(d, cross(w, u))) / D2R; return { az: az + right + 180, el: above - el }; }
const toMoonDir = k => sub(moonSpace(k.s.t), k.s.r), toEarth = k => mul(k.s.r, -1);
// The little steering jets push the ship by dv (a vector) in about two seconds.
function nudge(f, dv) { const l = len(dv); if (l < 0.05) return; f.m.nudge = { dv: [...dv], left: 2.2, size: l }; f.emit('jets', l); }
function jets(f, h) { const n = f.m.nudge; if (!n) return; const s = f.k.s, x = Math.min(h, n.left); s.v = mad(s.v, n.dv, x / 2.2); n.left -= x; const tank = f.k.low.filter(p => p.cap), have = tank.reduce((a, p) => a + p.prop, 0), use = Math.min(have, f.k.W.m * n.size / 420 * x / 2.2); for (const p of tank) p.prop -= use * p.prop / (have || 1); if (n.left <= 1e-6) { f.m.nudge = null; f.pathT = 0; } }
// Hardly anything left in this stage: let it go before the path is trimmed, or the kick of letting go spoils the aim.
const JETS = 24;   // the most the little jets can add in one go (m/s)
const spent = k => staged(k) && k.stageProp / k.W.m * 420 < 14;
// Where the path leads with both worlds pulling: { pts: [x, y, z, t], pass: closest to the Moon, low: closest to the Earth }
export function trip(f, dur = 1700, k = 0.045) { const s = f.k.s, p = predict(s.r, s.v, s.t, dur, { k, stopMoon: false, moonGround: 0, ground: 60 }), q = p.moon.d > 1000 || !p.near ? p.moon : { ...p.near, d: p.moon.d }; return { kind: 'trip', pts: p.pts, pass: q, low: p.low, hit: p.hit, apex: 0 }; }
const passing = p => p.d < RM + 20 ? 'straight into the Moon' : `passes the Moon at ${height(p.d - RM)}`;
// The space time when the path comes within d metres of the Moon's middle.
const reach = (p, d) => { for (const q of p.pts) { const m = moonSpace(q[3]); if (Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]) < d) return q[3]; } return null; };

// ---------- Off to the Moon ----------
// How far (degrees) the Moon stands beside the plane of the orbit when a ship that leaves at t gets there. The missions start at a
// good moment; in free flight somebody may have gone round for hours, and then the helper waits until the Moon comes back into the plane.
const beside = (n, t) => Math.abs(Math.asin(clampN(dot(unit(moonSpace(t + 990)), n), -1, 1))) / D2R;
function crossing(f, b) {
  const { r, v, t } = f.k.s, n = unit(cross(r, v)); if (b.miss < 60 && beside(n, t) < 14.5) return b; const T = elements(r, v).T, laps = Array.from({ length: 12 }, (_, i) => ({ i: i + 1, x: beside(n, t + T * (i + 1)) })).filter(q => q.x < 14.5).slice(0, 5); let best = b;
  for (const { i } of laps) { const [r1, v1, t1] = drift(r, v, t, T * i), c = moonBurn(r1, v1, t1, goalOf(f)); if (c.miss < best.miss) best = { ...c, wait: c.wait + T * i, laps: i }; if (best.miss < 60) break; } return best;
}
const plan = f => { const s = f.k.s; let b = moonBurn(s.r, s.v, s.t, goalOf(f)); if (f.def.free) b = crossing(f, b); const dur = b.dv / (power(f) * soft(f)); f.m.go = { at: s.t + b.wait, from: s.t + b.wait - dur / 2, dv: b.dv, done: 0, dur, laps: b.laps || 0 }; };
export const away = {
  name: 'orbit', quiet: true,
  enter(f) { const s = f.k.s; s.mode = 'pro'; f.throttle = soft(f); f.k.tune.min = 0.02; plan(f); f.m.set = 0; f.m.flown = 0; },
  resume(f) { f.k.tune.min = 0.02; },
  pace(f) { return f.k.s.on ? 0.8 : 1; }, path: f => trip(f),
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m, g = m.go; relight(f); jets(f, h); m.far = Math.max(m.far || 0, k.alt); if (s.on) { g.done += k.thrust / k.W.m * h; const left = g.dv - g.done; if (f.assist) f.throttle = ease(f, left); if (left < -7) { k.cutoff(); f.say('That is plenty! Engine off, before you shoot past the Moon.', 4); } }
    if (!s.on && !m.set && g.done > g.dv - 7 && !m.stageAt && !spent(k)) { m.wait = (m.wait || 0) + h; if (m.wait > 1.4) { const t = moonTrim(s.r, s.v, s.t, goalOf(f), 9); if (t) nudge(f, t.size > JETS ? mul(t.dv, JETS / t.size) : t.dv); m.set = 1; m.setAt = s.t; } }
    const q = f.path?.pass; if (m.set && !m.nudge && s.body === 'earth' && q && q.d > 8400 && s.t - m.setAt > 5) { m.offT = (m.offT || 0) + h; if (m.offT > 3) return f.lose('DRIFTING', `Your path misses the Moon by ${height(q.d - RM)}, too far for the little jets. The push must come at the marker, short and strong.${power(f) < 4.5 ? ' This engine is too weak for that.' : ''}`, 0.6); }
    const no = g.done < 1 && missing(f); if (no) { m.none = (m.none || 0) + h; if (m.none > 2.5) return f.lose('EMPTY HANDED', `You are in orbit, ready for the Moon! But why go there now? ${no}`, 0.6); }
    if (!s.on && !m.set && g.done < 1 && s.t > g.from + 9) { plan(f); f.say('Not to worry: you are in orbit, so the right moment comes round again. One more lap!', 5); f.emit('lap'); }
    if (dry(k) && !m.set && g.dv - g.done > 7) { m.dryT = (m.dryT || 0) + h; if (m.dryT > 1.5) return f.lose('RAN OUT OF PUSH', g.done < 1 ? 'You are in orbit, but the tanks are empty. The Moon needs one more long push. Bring more fuel, or carry less.' : `The tanks are empty, and the path ends ${height(Math.max(0, (f.path?.pass?.d || 5e4) - RM))} from the Moon. Bring more fuel, or carry less.`, 0.6); }
    if (s.body === 'moon') f.next();
  },
  event(f, type) { const g = f.m.go; if (type === 'stage') { f.m.wait = 0; if (g.done > 0.5 && g.dv - g.done > 7) f.m.stageAt = f.k.s.t; } },
  action(f) {
    const k = f.k, s = k.s, m = f.m, g = m.go, left = g.dv - g.done, p = f.path?.pass, e = empties(f); if (e && (s.on || g.done > 0.5 || k.stageProp <= 0)) return e; if (!s.on && left < 7 && !m.set && spent(k)) return { id: 'stage', label: 'Let the stage go', sub: 'almost empty: only weight now', hot: true, run: () => k.stage() };
    if (s.on) return { id: 'cut', label: 'Engine off', sub: left < 3 ? 'now!' : p ? passing(p) : '', hot: left < 3, run: () => k.cutoff() };
    if (m.set) { if (m.nudge) return null; const T = f.path && reach(f.path, 8400); return T && T - s.t > 6 ? { id: 'skip', label: 'To the Moon', sub: 'fast-forward', hot: s.t - m.setAt > 5, run: () => f.skipTo(T + 3) } : null; }
    if (g.done > 1) return left > 7 ? { id: 'burn', label: 'Engine on!', sub: 'the path is still too short', hot: true, run: () => k.ignite() } : null;
    if (g.from - s.t > 5) return { id: 'skip', label: 'To the marker', sub: `${m0(g.from - s.t)} s: fast-forward`, hot: true, run: () => f.skipTo(g.from - 2, null, 300) }; return { id: 'burn', label: 'Engine on!', sub: 'off to the Moon', hot: g.from - s.t < 2, run: () => { f.throttle = soft(f); k.ignite(); } };
  },
  note(f) {
    const k = f.k, s = k.s, m = f.m, g = m.go, left = g.dv - g.done, p = f.path?.pass; if (m.nudge) return 'The little jets push the path into place. A tiny push now saves a big one later.'; if (m.set) return k.alt < 9000 ? 'You are on your way! Engine off, and you coast for the rest of the trip. Look back: the Earth shrinks behind you.' : 'The Earth still pulls at you, a little less with every kilometre. So you get slower and slower. Watch the speed!';
    if (s.on) return left < 3 ? 'It reaches the Moon. Engine off!' : p && p.d - RM < 9000 ? 'Nearly! The path almost touches the Moon…' : 'Every bit of speed stretches the far end of your path. Watch the chart: it reaches out toward the Moon!';
    if (g.done > 1) return left > 7 ? 'The path does not reach the Moon yet. A little more!' : 'Engine off. Let the ship settle…'; if (g.laps && g.from - s.t > 60) return `Your orbit lies flat, like a plate, and just now the Moon stands beside the plate. In ${g.laps} lap${g.laps > 1 ? 's' : ''} it crosses it again. Wait for the marker!`; return g.from - s.t > 5 ? 'The Moon is a moving target. Aim where it <b>will be</b> when you arrive! The marker shows the right moment.' : 'Now! Push along the way you fly.';
  },
  show(f) { const k = f.k, s = k.s, m = f.m, g = m.go, p = f.path?.pass; return { chart: 'path', dial: !m.set, guide: 90, thr: !m.set, map: s.on || m.set || g.done > 1 ? { kind: 'trip' } : null, inst: m.set ? [['From the Earth', height(k.alt), ''], ['To the Moon', height(Math.max(0, k.moonD - RM)), ''], ['Speed', kmh(len(s.v)), 'the Earth pulls back']] : [['Altitude', height(k.alt), 'round the Earth'], ['Speed', kmh(len(s.v)), s.on ? `${Math.max(0, g.dv - g.done).toFixed(0)} m/s to go` : ''], ['Passes the Moon', p && (s.on || g.done > 1) ? p.d < RM + 20 ? 'a hit' : height(p.d - RM) : '…', p && p.d < RM + 9000 ? 'close!' : 'far away']], markers: !s.on && g.done < 1 && g.at > s.t ? [{ r: spot(f, g.at), label: 'Push here' }] : null }; },
  shot(f) { const k = f.k, s = k.s, m = f.m, n = clampN((k.alt - 1500) / 5000, 0, 1); return m.set ? k.alt > 10500 ? { ...facing(k, toMoonDir(k), -9, 9), d: 21, up: 0, ahead: 0, fov: 46, tau: 1.5 } : { az: 40, el: 24 + n * 42, d: 21, up: 0, ahead: 0, fov: 52, tau: 2.2 } : { az: s.on ? -34 : 24, el: s.on ? 12 : 20, d: 26, up: 0, ahead: s.on ? 5 : 0, fov: 50, tau: 1.8 }; },
  auto(f) { const a = f.action, g = f.m.go; if (!a || a.off) return; if (a.id === 'cut') { if (g.dv - g.done < 0.4) f.act(); } else if (a.hot || a.id === 'skip') f.act(); },
};
// Where on its present orbit the ship is at space time t.
function spot(f, t) { let { r, v, t: a } = f.k.s; while (a < t - 1e-6) { const h = Math.min(3, t - a); [r, v] = rk4(r, v, a, h); a += h; } return r; }

const hold = f => f.def.moon.hold || HOLD_ON;
// ---------- Let the Moon catch you ----------
const need = k => { const q = len(k.mRel); return len(k.mVi) - Math.sqrt(GM_MOON / q); };   // speed above a round orbit here
export const caught = {
  name: 'the Moon', quiet: true,
  enter(f) { const k = f.k, s = k.s; k.derive(); s.n = unit(cross(k.mRel, k.mVi)); k.tune.min = 0.02; s.mode = 'tilt'; s.hold = k.tilt; f.throttle = soft(f, 3.4); f.m.stageAt = null; f.m.braked = 0; const t = moonTrim(s.r, s.v, s.t, { ...goalOf(f), dur: 900 }); if (t && t.size > 0.3) nudge(f, t.size > 12 ? mul(t.dv, 12 / t.size) : t.dv); },
  resume(f) { f.k.tune.min = 0.02; },
  pace(f) { return f.k.s.on ? 0.75 : 1; }, path(f) { const { el } = moonOrbit(f.k); return { kind: 'moon', el, apex: 0 }; },
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m, { el, low, high } = moonOrbit(k); jets(f, h); relight(f); if (!s.on && f.ctl.tilt) m.turnedM = true; if (m.turnedM) magnet(f, h, -90, 26, 34); else if (!f.ctl.tilt) s.hold = k.tilt;
    if (s.on) { m.braked += k.thrust / k.W.m * h; if (low < -300) m.deep = 1; const x = need(k); if (f.assist) f.throttle = ease(f, x, 3.4); if (f.assist && low < 110 && high < hold(f)) k.cutoff(); }
    if (!s.on && high < hold(f) && low > 60 && !m.nudge) { m.moon = { low, high, T: el.T }; return f.next(); } if (k.agl < 8 && !f.over) return f.lose('NEW CRATER', m.braked > 2 ? `You braked too long, and your path bent down into the Moon. Stop as soon as the top of the loop is under ${m0(hold(f))} m.` : 'Straight into the Moon! Let the little jets lift your path before you get close.', 1);
    if (dry(k) && !m.nudge && high < Infinity && high > hold(f)) { m.dryM = (m.dryM || 0) + h; if (m.dryM > 3) return f.lose(...(m.deep ? ['DRIFTING', 'You braked so long that you flew backward, and now the tanks are empty. Stop as soon as the Moon holds you.'] : ['RAN OUT OF PUSH', `The Moon holds you, but the top of the loop is still ${height(high)} up, and the tanks are empty. Bring more fuel, or carry less.`]), 0.8); }
    if (dot(k.mVi, k.mUp) > 0 && k.moonAlt > 3300 && high > hold(f)) f.lose(m.deep ? 'DRIFTING' : 'SLINGSHOT', m.deep ? 'You braked so long that you flew backward, away from the Moon again. Stop as soon as it holds you.' : dry(k) ? 'The tanks ran dry before the Moon could hold you, and it threw you away again. Bring more fuel, or carry less.' : m.braked > 2 ? 'The Moon almost had you, but the loop is still too big. Brake longer at the lowest point.' : 'Too fast! The Moon only bent your path and threw you away again. Turn round, and brake at the lowest point.', 1);
  },
  event(f, type) { if (type === 'stage') f.m.stageAt = f.k.s.t; },
  lost: () => ['NEW CRATER', 'Too low, too fast. The Moon has a new crater now.', 1],
  action(f) {
    const k = f.k, s = k.s, { el, low, high } = moonOrbit(k), e = empties(f); if (e) return e; const dur = need(k) / (power(f) * soft(f, 3.4)), wait = el.toPe - Math.max(2, dur * 0.5) - 0.5; if (s.on) return { id: 'cut', label: 'Engine off', sub: high === Infinity ? 'still too fast to stay' : `top of the loop: ${height(high)}`, hot: high < hold(f), run: () => k.cutoff() };
    if (!back(k)) return { id: 'burn', label: 'Brake!', sub: 'turn round first', off: true, why: 'The engine must point the way you fly. Turn the nose to the star.' }; if (wait > 5) return { id: 'skip', label: 'To the low point', sub: `${m0(wait)} s: fast-forward`, hot: true, run: () => f.skipTo(s.t + wait - 2) }; return { id: 'burn', label: 'Brake!', sub: 'at the lowest point', hot: wait < 1.5, run: () => { f.throttle = soft(f, 3.4); k.ignite(); } };
  },
  note(f) {
    const k = f.k, s = k.s, { el, low, high } = moonOrbit(k); if (f.m.nudge) return 'The Moon pulls now! The little jets set the height at which you pass.'; if (s.on) return high === Infinity ? 'Slower, slower… you are still fast enough to escape. Watch the chart: the path begins to bend round the Moon.' : high > hold(f) ? `It has you! The path closes into a loop. Keep braking until the top of the loop is under ${m0(hold(f))} m.` : 'Caught! Engine off.';
    if (high < Infinity && f.m.braked > 1) return high < hold(f) ? 'Caught!' : 'The Moon holds you, but the loop is still too big. Brake a little more.'; if (!back(k)) return 'You fall toward the Moon, too fast to stay! Turn round with {left} or {right}: nose to the star, engine to the front.'; return el.toPe > 8 ? 'Now wait for the lowest point. That is where braking counts the most.' : 'Here! Brake, or the Moon throws you away again.';
  },
  show(f) { const k = f.k, { el, low, high } = moonOrbit(k); return { chart: 'path', dial: true, guide: -90, thr: true, map: { kind: 'moon', ring: hold(f), mark: el.toPe > 0 && !f.m.braked ? { r: mul(el.px, el.rp), label: 'Brake here' } : null }, inst: [['Above the Moon', height(k.moonAlt - (k.mGround || 0)), dot(k.mVi, k.mUp) < -1 ? `falling ${m0(-dot(k.mVi, k.mUp))} m/s` : ''], ['Top of the loop', high === Infinity ? 'no loop yet' : height(high), high < hold(f) ? 'it holds you!' : `goal: under ${m0(hold(f))} m`], ['Speed', kmh(len(k.mVi)), 'round the Moon']] }; },
  shot(f) { const k = f.k, s = k.s, h = clampN((k.moonAlt - 500) / 3200, 0, 1); return { az: s.on ? 34 : 24, el: 19 + 45 * h, d: 24, up: 0, ahead: 0, fov: 52, tau: 2.2 }; },
  auto(f) { const k = f.k, a = f.action; f.ctl.tilt = back(k) ? 0 : k.tilt > -90 && k.tilt < 90 ? -1 : 1; if (!a || a.off) return; const o = moonOrbit(k); if (a.id === 'cut') { if ((need(k) < 1.2 && o.high < hold(f)) || o.high < hold(f) * 0.42 || o.low < 130) f.act(); } else if (a.hot) f.act(); },
};

// ---------- Pictures of the far side ----------
export const SHOTS = PLACES.slice(0, 3).map(p => ({ ...p, d: moonDir(p.lat, p.lon) })), REACH = 330;   // how far (m, on the ground) the ship may be from the middle of a crater for a picture
const nadir = k => toMoon(k.M, k.mUp), off = (d, p) => Math.acos(clampN(dot(d, p.d), -1, 1)) * RM;
// When the ship next passes over each crater, at most a few laps ahead (the Moon turns under the orbit): { id: { at, off } }
function passes(f, laps = 5) { const k = f.k; let { r, v, t } = k.s; const T = moonOrbit(k).el.T, out = {}, end = t + T * laps, live = {}; while (t < end) { [r, v] = rk4(r, v, t, 2); t += 2; const M = moonState(t), d = unit(toMoon(M, sub(r, M.p))); let all = true; for (const p of SHOTS) { if (out[p.id] || f.m.shots[p.id] !== undefined) continue; all = false; const x = off(d, p), o = live[p.id]; if (o && x > o.off) { if (o.off < REACH * 0.94) out[p.id] = o; live[p.id] = null; } else if (x < REACH) live[p.id] = { at: t, off: x }; } if (all) break; } return out; }
const nextShot = f => SHOTS.filter(p => f.m.shots[p.id] === undefined && f.m.passes[p.id]).map(p => ({ p, ...f.m.passes[p.id] })).filter(x => x.at > f.k.s.t - 9).sort((a, b) => a.at - b.at)[0] || null;
export const photos = {
  name: 'Moon orbit', quiet: true,
  enter(f) { f.k.s.mode = 'in'; f.m.shots = {}; f.m.passes = passes(f); f.m.since = f.k.s.t; }, path: caught.path,
  pace(f) { const x = nextShot(f), t = f.k.s.t; return this.over(f) || (x && Math.abs(x.at - t) < 4) ? 0.6 : 1; },
  tick(f, h) { const m = f.m, s = f.k.s; jets(f, h); const n = Object.keys(m.shots).length; if (n < 3 && !this.over(f) && Object.entries(m.passes).some(([id, x]) => m.shots[id] === undefined && x.at < s.t - 9)) m.passes = passes(f); if (n === 3) { m.allT = (m.allT || 0) + h; if (m.allT > 4.5 && !f.goal) f.next(); } if (f.k.agl < 8) f.lose('NEW CRATER', 'Too low! Stop braking a little earlier, so that your orbit stays above the mountains.', 1); },
  over(f) { const d = nadir(f.k); return SHOTS.filter(p => f.m.shots[p.id] === undefined && off(d, p) < REACH).sort((a, b) => off(d, a) - off(d, b))[0] || null; },
  action(f) {
    const s = f.k.s, m = f.m, p = this.over(f), x = nextShot(f), n = Object.keys(m.shots).length; if (n === 3) return { id: 'home', label: 'Fly home', sub: 'three pictures!', hot: m.allT > 3, run: () => f.next() };
    if (p) return { id: 'photo', label: 'Photo!', sub: p.name, hot: true, run: () => { const o = off(nadir(f.k), p); m.shots[p.id] = Math.round(o); f.emit('photo', { p, off: o }); } }; if (x && x.at - s.t > 12) return { id: 'skip', label: 'To the next crater', sub: x.p.name, hot: true, run: () => f.skipTo(x.at - 8.5) }; if (!x && n) return { id: 'home', label: 'Fly home', sub: `with ${n} picture${n > 1 ? 's' : ''}`, hot: true, run: () => f.next() }; return { id: 'photo', label: 'Photo!', sub: 'wait for a gold ring', off: true, why: 'No crater of ours below. Wait until one of the gold rings is under you.' };
  },
  extra(f) { const n = Object.keys(f.m.shots).length; return n && n < 3 && f.action?.id !== 'home' ? { id: 'home', label: 'Fly home', sub: `with ${n} picture${n > 1 ? 's' : ''}`, run: () => f.next() } : null; },
  note(f) { const m = f.m, n = Object.keys(m.shots).length, p = this.over(f); if (n === 3) return 'All three! Until 1959 nobody had ever seen this side of the Moon: it always turns its back to the Earth.'; if (p) return `There is the crater ${p.name}! Take a picture when it is right below you.`; if (n && !nextShot(f)) return 'The Moon has turned, and the other craters are out of reach. Time to fly home!'; return n ? 'Got it! The next crater comes round the curve.' : 'You orbit the Moon! Three craters lie on its far side, the one nobody on Earth can ever see. Photograph them.'; },
  show(f) { const k = f.k, { low, high } = moonOrbit(k), n = Object.keys(f.m.shots).length; return { chart: 'path', dial: false, map: { kind: 'moon', spots: SHOTS.map(p => ({ d: p.d, label: (this.over(f) || nextShot(f)?.p)?.id === p.id ? p.name : '', got: f.m.shots[p.id] !== undefined })) }, inst: [['Above the Moon', height(k.moonAlt - (k.mGround || 0)), ''], ['Speed', kmh(len(k.mVi)), 'round the Moon'], ['Pictures', `${n} of 3`, n === 3 ? 'all of them!' : 'gold rings']] }; },
  // Craters come over the horizon; close to one the camera looks straight down, and the ground slides through the frame.
  shot(f) { const d = nadir(f.k), n = nextShot(f), near = this.over(f) || (n && off(d, n.p) < 780); return near ? { az: -88, el: 83, d: 27, up: 0, ahead: -7.5, fov: 66, tau: 1.5 } : { az: -62, el: 42, d: 27, up: -5, ahead: 8, fov: 58, tau: 2 }; },
  tags(f, g) { const k = f.k, d = nadir(k); return g.set?.near ? SHOTS.filter(p => off(d, p) < 900).map(p => ({ id: p.id, p: g.moonAt(p.d, p.r * 0.1), text: f.m.shots[p.id] !== undefined ? `${p.name} ✓` : p.name })) : []; },
  auto(f) { const a = f.action, p = this.over(f); if (!a || a.off) return; if (a.id === 'photo') { if (off(nadir(f.k), p) < 160 || (f.pOff !== undefined && off(nadir(f.k), p) > f.pOff + 0.01)) { f.pOff = undefined; f.act(); } else f.pOff = off(nadir(f.k), p); } else if (a.hot) f.act(); },
};

// ---------- The Earth comes up ----------
const EARTH = { id: 'earth', name: 'Earthrise', text: 'Everyone you know lives on that little blue ball.' };
const clear = (rel, r) => { const e = unit(mul(r, -1)), a = dot(rel, e); return a > 0 || len(mad(rel, e, -a)) > RM + 8; };   // nothing of the Moon between the ship and the middle of the Earth
function risesAt(f) { let { r, v, t } = f.k.s, was = clear(f.k.mRel, r); const t0 = t; while (t < t0 + 420) { [r, v] = rk4(r, v, t, 2); t += 2; const now = clear(sub(r, moonState(t).p), r); if (now && !was) return t; was = now; } return null; }
export const rise = {
  name: 'the far side', quiet: true, path: caught.path,
  enter(f) { f.k.s.mode = 'pro'; f.m.riseAt = risesAt(f); f.m.riseT = 0; },
  tick(f, h) { const m = f.m, t = f.k.s.t; jets(f, h); if (m.riseAt === null) return f.next(); if (m.shots.earth !== undefined) m.riseT += h; if (m.riseT > 5 || t > m.riseAt + 24) f.next(); },
  action(f) { const m = f.m, t = f.k.s.t, w = m.riseAt - t; if (m.shots.earth !== undefined) return { id: 'home', label: 'Fly home', sub: '', run: () => f.next() }; if (w > 8) return { id: 'skip', label: 'Look ahead', sub: 'round the edge of the Moon', hot: true, run: () => f.skipTo(m.riseAt - 5) }; return w < 1 ? { id: 'photo', label: 'Photo!', sub: 'the Earth comes up', hot: true, run: () => { m.shots.earth = 0; f.emit('photo', { p: EARTH, off: 0 }); } } : { id: 'photo', label: 'Photo!', sub: 'wait…', off: true, why: 'Wait: something is about to come up.' }; },
  note(f) { const m = f.m, w = m.riseAt - f.k.s.t; return m.shots.earth !== undefined ? 'In 1968 three astronauts were the first people to see this. They forgot their plan and grabbed the camera, just like you.' : w > 8 ? 'All alone behind the Moon. No radio, no Earth, nobody. Fly on round the edge…' : w > 1 ? 'Watch the edge of the Moon…' : 'There! The Earth comes up! Quick, a picture!'; },
  show(f) { const k = f.k; return { chart: 'path', dial: false, map: { kind: 'moon' }, inst: [['Above the Moon', height(k.moonAlt - (k.mGround || 0)), ''], ['Speed', kmh(len(k.mVi)), 'round the Moon'], ['To the Earth', height(k.alt), '']] }; },
  shot(f) { const k = f.k, e = unit(toEarth(k)), low = -Math.acos(RM / len(k.mRel)), a = Math.asin(clampN(dot(e, k.mUp), -1, 1)), side = unit(mad(e, k.mUp, -dot(e, k.mUp))), dir = a < low ? add(mul(side, Math.cos(low)), mul(k.mUp, Math.sin(low))) : e; return { ...facing(k, dir, -6, 4), d: 25, up: 3.4, ahead: 0, fov: 44, tau: 1.6 }; },
  auto(f) { const a = f.action; if (a && !a.off && (a.id === 'skip' || (a.id === 'photo' && f.k.s.t > f.m.riseAt + 5))) f.act(); },
};

// ---------- Home ----------
const LOW = R + 600;
// In free flight the laps round the Moon may lie across its track, and then no push leads home. The track turns once a month: wait for it.
function homeLater(f) {
  const { r, v, t } = f.k.s, M = moonState(t), n = unit(cross(sub(r, M.p), sub(v, M.v))), T = moonOrbit(f.k).el.T; let best = null;
  for (let i = 1; i < 12; i++) { const x = Math.abs(dot(unit(moonState(t + T * i).v), n)); if (best && x > best.x) { if (best.x < 0.2) break; continue; } best = { i, x }; }
  const [r1, v1, t1] = drift(r, v, t, T * best.i), c = homeBurn(r1, v1, t1, { low: LOW, laps: 1.1, from: 6 }); return c && { ...c, wait: c.wait + T * best.i, laps: best.i };
}
const planHome = f => { const s = f.k.s; let b = homeBurn(s.r, s.v, s.t, { low: LOW, laps: 1.1, from: 6 }); if (f.def.free && (!b || b.dv > 62)) { const c = homeLater(f); if (c && (!b || c.dv < b.dv - 6)) b = c; } f.m.go = b ? { at: s.t + b.wait, dv: b.dv, dur: b.dv / (power(f) * soft(f)), done: 0, laps: b.laps || 0 } : null; if (f.m.go) f.m.go.from = f.m.go.at - f.m.go.dur / 2; };
export const homeward = {
  name: 'the way home', quiet: true,
  enter(f) { const s = f.k.s; s.mode = 'pro'; f.throttle = soft(f); f.k.tune.min = 0.02; f.m.set = 0; f.m.wait = 0; planHome(f); }, resume(f) { f.k.tune.min = 0.02; },
  pace(f) { return f.k.s.on ? 0.8 : 1; }, path(f) { return f.k.s.body === 'moon' && !f.k.s.on && !f.m.set && f.m.go?.done < 1 ? caught.path(f) : trip(f, 2100); },
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m, g = m.go; jets(f, h); if (!g) return f.lose('DRIFTING', 'There is not enough fuel left to leave the Moon.', 0.6); if (s.on) { g.done += k.thrust / k.W.m * h; const left = g.dv - g.done; if (f.assist) f.throttle = ease(f, left); if (left < -5) k.cutoff(); }
    if (!s.on && !m.set && g.done > g.dv - 6) { m.wait += h; if (m.wait > 1.4) { const t = homeTrim(s.r, s.v, s.t, { low: LOW }); if (t) nudge(f, t.dv); m.set = 1; m.setAt = s.t; } } if (!s.on && !m.set && g.done < 1 && s.t > g.from + 9) { planHome(f); f.say('One more lap, then the right moment comes again.', 4); f.emit('lap'); }
    if (m.set === 1 && s.body === 'earth' && k.alt < 26000 && !m.nudge) { const t = homeTrim(s.r, s.v, s.t, { low: LOW, dur: 1400 }); if (t && t.size > 0.1) nudge(f, t.size > 6 ? mul(t.dv, 6 / t.size) : t.dv); m.set = 2; } if (s.body === 'earth' && s.earthN !== 1) { s.earthN = 1; s.n = unit(cross(s.r, s.v)); }
    if (k.stageProp <= 0 && !m.set && !s.on) { m.dryT = (m.dryT || 0) + h; if (m.dryT > 3) f.lose('DRIFTING', g.done > 1 ? 'The tank ran dry before your path reached the Earth. Bring more fuel, carry less, or brake less when you arrive at the Moon.' : 'The tank is empty, and you still circle the Moon. Brake less on arrival, and save fuel for the way home.', 0.6); } if (k.alt < AIR && s.parts.length > 1) s.fiery = true;
  },
  lost(f, why) { return why === 'burn' || why === 'crumple' ? ['TOASTED', 'The engine was still in front of the shield when the fire came. Drop it before you reach the air.', 1] : null; },
  action(f) {
    const k = f.k, s = k.s, m = f.m, g = m.go; if (!g) return null; const left = g.dv - g.done, low = f.path?.low; if (s.on) return { id: 'cut', label: 'Engine off', sub: left < 3 ? 'now!' : low ? `passes the Earth at ${height(Math.max(0, low.d - R))}` : '', hot: left < 3, run: () => k.cutoff() };
    if (m.set) { if (m.nudge) return null; if (k.alt < 5200 && s.body === 'earth') return { id: 'drop', label: 'Drop the engine', sub: 'free the shield', hot: true, run: () => { m.fuelLeft = k.stageProp / (k.stageCap || 1); k.shed('capsule'); f.next(); } }; const T = timeTo(f, 4600); return T ? { id: 'skip', label: 'Home!', sub: 'fast-forward', hot: s.t - m.setAt > 5, run: () => f.skipTo(T) } : null; }
    if (g.done > 1) return left > 6 ? { id: 'burn', label: 'Engine on!', sub: 'not enough yet', hot: true, run: () => k.ignite() } : null; if (g.from - s.t > 5) return { id: 'skip', label: 'To the marker', sub: `${m0(g.from - s.t)} s: fast-forward`, hot: true, run: () => f.skipTo(g.from - 2, null, 300) }; return { id: 'burn', label: 'Engine on!', sub: 'homeward', hot: g.from - s.t < 2, run: () => { f.throttle = soft(f); k.ignite(); } };
  },
  note(f) {
    const k = f.k, s = k.s, m = f.m, g = m.go, left = g ? g.dv - g.done : 0, low = f.path?.low; if (m.nudge) return 'The little jets aim at the air, exactly 600 m up. Higher, and you skip off. Lower, and it gets too hot.'; if (m.set) return s.body === 'moon' ? 'Goodbye, Moon! From here you simply fall home.' : k.alt > 12000 ? 'Now the Earth pulls you in, faster and faster. No engine needed.' : k.alt > 5200 ? 'The Earth fills the window. In a moment: drop the engine, shield first!' : 'Drop the engine! The shield underneath must be free.';
    if (s.on) return left < 3 ? 'The path touches the air of the Earth. Engine off!' : low && low.d - R < 20000 ? 'Nearly! The path bends home…' : 'Push ahead, and break free of the Moon.'; if (g?.done > 1) return 'Engine off. Let the ship settle…'; if (g?.laps && g.from - s.t > 60) return `The way home starts backward along the Moon’s track, and just now that track runs across your laps. In ${g.laps} lap${g.laps > 1 ? 's' : ''} they line up. Wait for the marker!`; return g && g.from - s.t > 5 ? 'Time to go home. Leave the Moon backward along its track: then you lose its speed and fall to the Earth. Wait for the marker.' : 'Now! Full ahead.';
  },
  show(f) { const k = f.k, s = k.s, m = f.m, g = m.go, low = f.path?.low, moony = s.body === 'moon' && !s.on && !m.set && g?.done < 1; return { chart: 'path', dial: !m.set, guide: 90, thr: !m.set, map: moony ? { kind: 'moon', mark: g && g.at > s.t ? { r: sub(spot(f, g.at), moonState(g.at).p), label: 'Push here' } : null } : { kind: 'trip', home: true }, inst: [['From the Earth', height(k.alt), ''], ['Passes the Earth', low && !moony ? height(Math.max(0, low.d - R)) : '…', 'goal: 600 m, in the air'], ['Speed', kmh(len(s.body === 'moon' ? k.mVi : s.v)), s.body === 'moon' ? 'round the Moon' : 'falling home']] }; },
  shot(f) { const k = f.k, s = k.s, m = f.m, n = clampN((k.alt - 3500) / 9000, 0, 1); return m.set ? s.body === 'moon' ? { az: 34, el: 58, d: 22, up: 0, ahead: 0, fov: 52, tau: 2 } : { az: 44, el: 24 + 42 * n, d: 21, up: 0, ahead: 0, fov: 50, tau: 2.2 } : { az: s.on ? -30 : 20, el: 18, d: 25, up: 0, ahead: 0, fov: 50, tau: 2 }; },
  auto(f) { const a = f.action, g = f.m.go; if (!a || a.off) return; if (a.id === 'cut') { if (g.dv - g.done < 0.3) f.act(); } else if (a.hot) f.act(); },
};
// The space time when the path home comes down to h metres above the Earth.
function timeTo(f, h) { const p = f.path; if (p?.kind !== 'trip') return null; for (const q of p.pts) if (Math.hypot(q[0], q[1], q[2]) < R + h && q[3] > f.k.s.t + 2) return q[3]; return null; }
void D2R; void add;
