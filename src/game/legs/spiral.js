// Mission 13: sail to asteroid Pebble with an engine that pushes no harder than a sheet of paper. `spiral`: point along the
// way you fly, switch on, and wake the engine at the first two sunrises; then it has learned it. `sunny`: from 8 km up; switch off when the
// path touches Pebble's ring. `pebble`: Pebble comes up from behind, a little faster; push until you are equally fast.
// `gentle`: the little jets by hand, an arm, a touch as soft as a snowflake (`sample`: the same by itself, for the free flight). The sun stands 30° beside the orbit, so above one Earth radius (12 km) there is no night any more.
import { R, D2R, clampN, m0, tripTime, len, dot, mul, add, sub, unit, cross, elements } from '../flight.js';
import { sunlight } from '../../sim/transfer.js';
import { sunSpace } from '../../sim/celestial.js';
import { GM_EARTH, LOW_ORBIT } from '../../sim/orbit.js';
import { meeting, step, put, bump, dist, pace, stopIn, spot } from '../../sim/drift.js';
import { height, kmh, magnet } from './orbit.js';

export const UP = 16000, RING = R + UP, LAPS = 12, CLOSE = 200, SLOW = 2, DASH = 5, BODY = 36;   // how high Pebble's ring lies · its radius · gold · how near, how slow, how hard is a crash · its size (m)
const TILT = 30 * D2R, VE = 1120, DRY = 260, CAP = 36, FORCE = 7;
// The orbit: nearly over the equator, with the sun 30° to the side the camera looks from. e1 points to the sun, e2 along the flight there.
export function plane(t) { const s = unit(sunSpace(t)), z = [0, 0, 1], p = unit(sub(z, mul(s, dot(z, s)))), n = unit(add(mul(s, -Math.sin(TILT)), mul(p, Math.cos(TILT)))), e1 = unit(sub(s, mul(n, dot(s, n)))); return { n, e1, e2: cross(n, e1) }; }
export function sunOrbit(f, t, from, h = LOW_ORBIT) { const { e1, e2 } = plane(t), a = from * D2R, r = R + h, v = Math.sqrt(GM_EARTH / r), c = Math.cos(a), s = Math.sin(a); f.k.orbit(add(mul(e1, r * c), mul(e2, r * s)), add(mul(e1, -v * s), mul(e2, v * c)), t); }

const xenon = f => (f.m.xe !== undefined ? f.m.xe : f.drift ? f.drift.fuel : f.k.stageProp / CAP), pushed = f => VE * Math.log((DRY + CAP) / (DRY + CAP * xenon(f)));   // all pushes together, m/s
const path = f => { const el = f.k.orbitNow; return { el, low: el.rp - R, high: el.ra - R }; };
const pct = x => Math.round(x * 100) + '%', laps = f => f.m.ang / (2 * Math.PI);
const eclipse = [[0, 0.5, '#8f86b8'], [0.5, 1, '#f6c445']];
const gauges = f => [{ label: 'Sunlight', v: f.k.s.sun, zones: eclipse, text: f.k.s.sun > 0.5 ? 'full power' : 'night', sub: f.k.s.on ? 'the engine whispers' : f.k.s.sun > 0.5 ? 'the engine is off' : 'the engine sleeps' }, { label: 'All pushes', v: pushed(f) / 100, zones: [[0, 1, '#5fb8f0']], text: '+' + kmh(pushed(f)), sub: 'whisper by whisper' }];
const readings = f => [['Height', height(f.k.alt), `Pebble: ${UP / 1000} km`], ['Laps', laps(f).toFixed(1), `gold: ${LAPS} or fewer`], ['Xenon', pct(xenon(f)), 'silver: 30% left']];

// What every step of the sail has in common: light, laps, the line behind the probe, and how fast time runs.
function sail(f, h, want) {
  const k = f.k, s = k.s, m = f.m, real = h / Math.max(1, f.speedUp), was = s.sun > 0.5; s.sun = sunlight(s.r, s.t); const lit = s.sun > 0.5, u = unit(s.r);
  if (m.u) m.ang += Math.atan2(len(cross(m.u, u)), dot(m.u, u)); m.u = u; if (s.on) m.onT = (m.onT || 0) + real;
  if (was && !lit) { m.nights++; m.asleep = s.on || m.asleep; if (s.on) k.cutoff(); f.emit('sunset'); } if (!was && lit) { m.dawn = 0; f.emit('sunrise'); } if (lit && !s.on && m.nights) m.dawn += real; m.light = lit ? (m.light || 0) + h : 0;
  const T = f.trail ||= [], last = T[T.length - 1], state = s.on ? 2 : lit ? 1 : 0; if (!last || last[3] !== state || dot(unit(last), u) < 0.9992) T.push([...s.r, state]);
  f.speedUp += (want - f.speedUp) * Math.min(1, real * 1.5); if (want === 1 && f.speedUp < 1.06) f.speedUp = 1;
  if (k.stageProp <= 0 && !f.over) f.lose('SO CLOSE', 'The xenon is all gone, and Pebble is still out there. Push only along the way you fly, and stop when your path touches the ring.', 0.8);
}
const lapT = f => 2 * Math.PI * Math.sqrt(len(f.k.s.r) ** 3 / GM_EARTH);
const wake = f => { const m = f.m, x = m.dawn || 0; f.k.ignite(); f.pathT = 0; if (m.asleep && m.nights && m.nights < 3) { f.say(x < 1.2 ? `Awake after ${x.toFixed(1)} s. Hardly a sunbeam lost!` : `Awake after ${x.toFixed(1)} s. At the next sunrise a bit quicker!`, 2.6); f.emit('awake', x); } m.asleep = false; };
const away = (f, more = {}) => ({ az: 26, el: 13, d: 15.5, up: 0.4, ahead: -0.9, fov: 46, tau: 1.9, globe: f.m.fast && !f.m.near ? 1 : 0, ...more });
const look = f => (f.m.fast ? { id: 'look', label: f.m.near ? 'See the whole path' : 'Look at the probe', sub: '', run: () => { f.m.near = f.m.near ? 0 : 1; } } : null);
const resume = f => { f.trail = (f.trail || []).slice(0, f.m.trailN || 0); f.k.s.mode = f.m.aim ? 'pro' : 'tilt'; f.speedUp = 1; f.m.u = null; };
const keep = f => { f.m.trailN = (f.trail || []).length; };
// Labels in the far view: Pebble's ring, and the two sides of the path.
function tags(f, g) {
  const set = g.set, m = f.m; if (!set?.far) return []; const { el, low, high } = path(f), P = plane(f.k.s.t), out = []; const q = set.onRing(P); if (q) out.push({ id: 'ring', p: q, text: 'Pebble’s path' }); if (m.nights < 2 && !m.meet) out.push({ id: 'sun', p: set.at(add(mul(P.e1, set.out * 1.33), mul(P.e2, -set.out * 0.25))), text: 'Sunlight' }); if (!f.k.s.on && f.k.s.sun < 0.5) out.push({ id: 'me', p: g.fr.pos, text: 'asleep' });
  if (m.meet) out.push({ id: 'peb', p: set.pebbleAt(), text: 'Pebble', lift: set.far * 0.03 }); if (el.e > 0.025 && f.k.alt > LOW_ORBIT + 200) { out.push({ id: 'hi', p: set.at(mul(el.px, -el.ra)), text: `high side ${height(high)}` }); if (!m.meet) out.push({ id: 'lo', p: set.at(mul(el.px, el.rp)), text: `low side ${height(low)}` }); }
  if (m.nights < 2 && (f.k.s.on || f.k.s.sun > 0.5) && !m.meet) out.push({ id: 'night', p: set.at(mul(P.e1, -R * 1.62)), text: 'Night: no light, no push' }); return out;
}

export const spiral = {
  name: 'the start', quiet: true,
  enter(f) { const s = f.k.s; f.m.ang = 0; f.m.nights = 0; f.m.dawn = 0; s.mode = 'tilt'; s.hold = 0; s.q = f.k.want(unit(s.r)); f.k.derive(); f.trail = []; f.throttle = 1; }, resume, path: f => ({ kind: 'orbit', el: f.k.orbitNow, apex: f.k.orbitNow.ra - R }),
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m; if (f.over) return; k.ctl.tilt = m.aim ? 0 : k.ctl.tilt; if (m.aim) s.mode = 'pro'; else { magnet(f, h, 90, 24, 40); if (Math.abs(k.tilt - 90) < 5 && !f.ctl.tilt) { m.aim = 1; f.emit('aimed'); } }
    const doze = s.sun > 0.5 && !s.on && m.nights && f.assist; sail(f, h, !m.fast ? 1 : doze ? 10 : clampN(lapT(f) / (m.learned ? 8 : 13), 14, m.learned ? 60 : 40)); if (m.nights > 2 && m.asleep && s.sun > 0.5 && !s.on && !f.over) { m.asleep = false; k.ignite(); f.pathT = 0; if (!m.learned) { m.learned = 1; f.say('Did you see? Now it wakes up by itself!', 3.4); } } if (!m.asked && !m.fast && m.onT > 5.4) { m.asked = true; f.emit('whisper'); } if (k.alt > UP / 2 && s.on) { keep(f); f.next(); }
  },
  action(f) {
    const s = f.k.s, m = f.m; if (!m.aim) return { id: 'on', label: 'Thruster on', sub: 'nose to the star first', off: true, why: 'First turn the nose to the star: along the way you fly.' };
    if (s.sun < 0.5) return { id: 'night', label: 'Night', sub: 'wait for the sunrise', off: true, why: 'No sunlight on the wings, no push. Wait for the sunrise!' }; if (!s.on) return { id: 'on', label: m.nights ? 'Wake up!' : 'Thruster on', sub: m.nights ? 'the sun is back' : 'a whisper of blue', hot: true, run: () => wake(f) };
    return m.fast ? { id: 'run', label: 'It pushes…', sub: 'all day long', off: true, why: 'It pushes already, all by itself. Get ready for the next sunrise!' } : { id: 'fast', label: 'Make time fly', sub: 'and look from far away', hot: m.onT > 4, run: () => { m.fast = 1; f.emit('globe'); } };
  },
  extra: look,
  note(f) {
    const s = f.k.s, m = f.m; if (!m.aim) return 'Do not point at Pebble. To climb, push <b>along the way you fly</b>: turn to the star with {right}.'; if (!m.onT) return 'It pushes no harder than a sheet of paper. All it needs is sunlight, and a breath of xenon. {act}';
    if (!m.fast) return m.onT < 5 ? 'Is it on? Oh yes! In one second it made you faster by the pace of a snail…' : 'But this engine never gets tired. Make time fly!';
    if (s.sun < 0.5) return m.nights < 2 ? 'Night! No light, no push. Get ready: wake it at sunrise!' : m.nights < 3 ? 'Night again. Ready?' : 'Good night, little engine.'; if (!s.on) return '!Sunrise! Wake it up! {act}'; const n = laps(f); return n < 2 ? 'Gold: here the engine pushes. Every lap ends a little higher than it began!' : n < 4 ? 'Whisper after whisper. A big rocket would be empty after ten seconds.' : 'Higher up you fly slower, and the way round is longer.';
  },
  show(f) { const m = f.m; return { chart: 'path', map: { kind: 'spiral' }, dial: !m.aim, lean: !m.aim, guide: 90, bare: !!m.fast && !m.near, inst: readings(f), gauges: m.onT ? gauges(f) : [] }; },
  shot: f => away(f), tags,
  auto(f) { const a = f.action, m = f.m; f.ctl.tilt = m.aim || f.k.tilt > 84 ? 0 : 1; if (a && !a.off && a.hot) { if (a.label === 'Wake up!' && (m.dawn < (m.slowness || 0.5))) return; f.act(); } },
};

// ---------- No more night ----------
const TOUCH = UP - 150;
// When Pebble and the probe meet: at the top of the path, or where the path crosses the ring.
function meetingTime(k) { const el = k.orbitNow, M = nu => { const E = 2 * Math.atan2(Math.sqrt(1 - el.e) * Math.sin(nu / 2), Math.sqrt(1 + el.e) * Math.cos(nu / 2)); return E - el.e * Math.sin(E); }; if (el.rp > RING - 60 || el.e < 0.004) return k.s.t + 70; const nu = el.ra <= RING + 250 ? Math.PI : Math.acos(clampN((el.p / RING - 1) / el.e, -1, 1)), a = ((M(nu) - M(el.nu)) / (2 * Math.PI) % 1 + 1) % 1; return k.s.t + Math.max(40, a * el.T); }
export const sunny = {
  name: 'the long day', quiet: true, resume, path: spiral.path, extra: look, tags, enter(f) { f.m.up = f.k.s.t; f.m.trailN = (f.trail || []).length; },
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m; if (f.over) return; k.ctl.tilt = 0; s.mode = 'pro'; const { high } = path(f); if (m.asleep && s.sun > 0.5 && !s.on && !m.meet) { m.asleep = false; k.ignite(); }
    sail(f, h, m.meet || !m.fast ? 1 : high > UP - 900 && s.on ? 18 : clampN(lapT(f) / 11, 26, 60)); if (f.assist && s.on && high > UP + 260) { k.cutoff(); f.say('Far enough! Your path crosses the ring.', 3); }
    if (!s.on && !m.meet && s.sun > 0.5 && high > TOUCH) { m.meet = { at: meetingTime(k) }; f.emit('found'); } if (m.meet && s.t >= m.meet.at - 0.05) { keep(f); f.next(); }
  },
  action(f) {
    const s = f.k.s, m = f.m, { high } = path(f); if (m.meet) return { id: 'skip', label: 'Meet Pebble', sub: `in ${m0(m.meet.at - s.t)} s: fast-forward`, hot: true, run: () => f.skipTo(m.meet.at) }; if (!m.fast) return { id: 'fast', label: 'Make time fly', sub: '', hot: true, run: () => { m.fast = 1; f.emit('globe'); } };
    if (!s.on) return s.sun < 0.5 ? { id: 'night', label: 'A short night', sub: 'it wakes up by itself', off: true, why: 'It has learned to wake up by itself now.' } : { id: 'on', label: 'Thruster on', sub: `${height(UP - high)} to go`, hot: true, run: () => wake(f) };
    return { id: 'off', label: 'Thruster off', sub: high < UP - 800 ? 'not yet!' : `high side ${height(high)}`, off: high < UP - 800, hot: high > UP - 60, why: 'Not yet! First your path must reach the green ring.', run: () => { f.k.cutoff(); f.pathT = 0; } };
  },
  note(f) {
    const s = f.k.s, m = f.m, { high } = path(f), up = f.k.alt; if (m.meet) return 'Your path touches the ring, and Pebble comes by just then!'; if (!s.on && s.sun > 0.5) return 'The path does not reach the ring yet. A little more push!';
    if (high > UP - 60) return '!It touches! Thruster off! {act}'; if (high > UP - 1300) return 'Nearly… Switch off when your path touches the green ring.'; return up < R + 400 ? 'Halfway! And look at the shadow of the Earth: soon you fly past it.' : 'The engine never sleeps now. Your dashed path grows toward the green ring.';
  },
  show(f) { return { chart: 'path', map: { kind: 'spiral' }, dial: false, lean: false, bare: !!f.m.fast && !f.m.near, inst: readings(f), gauges: gauges(f) }; },
  shot: f => away(f),
  auto(f) { const a = f.action; if (!a || a.off) return; if (a.id === 'off') { if (path(f).high > UP - 40) f.act(); } else if (a.hot) f.act(); },
};

// ---------- Side by side with Pebble ----------
export const pebble = {
  name: 'Pebble', quiet: true,
  enter(f) {
    const k = f.k, s = k.s, m = f.m, w = Math.sqrt(GM_EARTH / RING ** 3), u = unit(s.r), n = unit(cross(s.r, s.v)), e = cross(n, u), slow = clampN(w * RING - dot(s.v, e), 5.6, 8), a = FORCE / k.W.m, x = slow * slow / 2 / a * 1.3 + 640, q = -x / RING, c = Math.cos(q), d = Math.sin(q);
    const p = mul(add(mul(u, c), mul(e, d)), RING), v = mul(add(mul(u, -d), mul(e, c)), w * RING), y = clampN(len(s.r) - RING, -50, 50); m.laps = laps(f); m.trailN = (f.trail || []).length; f.speedUp = 1; s.on = false; m.back = 0; m.hold = 0; m.bumps = 0; m.far0 = x;
    f.drift = meeting(p, v, s.t, { x, y, vx: -slow, vy: -y / x * slow, a: 0, acc: a, dv: VE * Math.log((DRY + CAP) / DRY), fuel: k.stageProp / CAP }); m.time = 0; put(k, f.drift, s.t);
  },
  resume(f) { f.speedUp = 1; f.trail = (f.trail || []).slice(0, f.m.trailN || 0); put(f.k, f.drift, f.k.s.t); },
  // Out here everything is slow: time runs up to 14 times faster, and gently again close to Pebble.
  pace(f) { const D = f.drift, d = dist(D), m = f.m; return m.time < 25 ? 5 : D.push ? (d < 330 ? 7 : 10) : d < 330 ? 6 : 14; },
  fly(f, h) {
    const D = f.drift, m = f.m, s = f.k.s; m.time += h; if (m.push && f.assist && m.was && D.vx * m.was <= 0) { D.vx = D.vy = 0; m.push = 0; if (dist(D) > CLOSE) f.say('Equally fast now, but still too far from Pebble. Turn round, push a little toward it, and stop again.', 5); }
    step(D, h, { push: !!m.push && !f.over, want: m.back ? Math.PI : 0, assist: true, rate: 0.16 }); D.vy -= D.vy * Math.min(1, h * 0.004); put(f.k, D, s.t + h); s.sun = 1;
  },
  tick(f, h) {
    const D = f.drift, m = f.m, d = dist(D), v = pace(D); if (f.over) return; const hit = bump(D, 0, 0, BODY + 2.4); if (hit > DASH) { f.k.s.dead = 'bump'; f.k.emit('dead', 'bump'); return f.lose('PEBBLE DASH', `You met Pebble at ${hit.toFixed(1)} m/s, and that was no meeting, that was a crash. A weak engine must start early: switch on as soon as the cross lies in the green ring.`, 1.2); } if (hit) { m.bumps++; f.emit('bump', hit); f.say('Boing! That was soft enough. Pebble did not mind.', 3); }
    if (d < CLOSE && v < SLOW) { m.hold += h; if (m.hold > 7) { m.push = 0; keep(f); f.next(); } } else m.hold = 0;
    if (D.fuel <= 0) { m.dry = (m.dry || 0) + h; if (m.dry > 20) f.lose('SO CLOSE', `The xenon is gone, ${m0(d)} m from Pebble. So close! Every push needs a second push to stop it again.`, 0.8); } if (D.x > m.far0 + 1500 || D.x < -1500) f.lose('SO CLOSE', 'You sail away from Pebble, and it will be a long time before you meet again. Switch off as soon as you are equally fast.', 0.8);
  },
  // Where the probe would come to rest if it pushed from now on.
  rest: f => { const D = f.drift; return D.x + Math.sign(D.vx) * stopIn(D); },
  action(f) { const D = f.drift, m = f.m, end = this.rest(f), d = dist(D); if (m.push) return { id: 'off', label: 'Thruster off', sub: `${Math.abs(D.vx).toFixed(1)} m/s ${D.vx < 0 ? 'to lose' : 'too fast'}`, hot: Math.abs(D.vx) < 0.5 || (m.back ? D.vx > 0 : D.vx < 0) === false, run: () => { m.push = 0; } }; const right = m.back ? D.vx > -2.2 && d > CLOSE : end < CLOSE - 15 && D.vx < 0; return { id: 'on', label: 'Thruster on', sub: m.back ? 'push toward Pebble' : right ? 'now!' : 'wait for the cross', hot: right, run: () => { m.push = 1; m.was = Math.abs(D.vx) < 0.05 ? 0 : Math.sign(D.vx); f.emit('whisper'); } }; },
  extra(f) { const m = f.m, D = f.drift; return m.push ? null : { id: 'turn', label: m.back ? 'Turn ahead' : 'Turn round', sub: m.back ? 'to slow Pebble down' : 'to push toward Pebble', hot: !m.back && Math.abs(D.vx) < 0.6 && dist(D) > CLOSE, run: () => { m.back = m.back ? 0 : 1; } }; },
  note(f) {
    const D = f.drift, m = f.m, d = dist(D), end = this.rest(f); if (d < CLOSE && pace(D) < SLOW) return 'Close, and hardly moving. Hold it there…'; if (D.vx > 0.4 && !m.back) return 'Now you are the faster one. Thruster off, then turn round!'; if (m.push) return m.back ? 'A little push toward Pebble. Not too much: you must stop again!' : end > CLOSE ? 'You would stop too far ahead of it. Switch off, and let Pebble come closer.' : 'Slower, slower… Pebble still catches up, but less and less.';
    if (m.back) return D.vx < -1.2 ? 'That is enough. Turn ahead again, and stop when you are close.' : 'Push a little toward Pebble. Then turn ahead again, to stop.'; if (D.vx > -0.5) return 'You fly side by side, but too far apart. Turn round, and push a little toward it.'; return end > CLOSE ? 'Pebble catches up with you! The cross on the map shows where you would stop, if you pushed from now on.' : '!The cross lies in the green ring. Thruster on!';
  },
  show(f) { const D = f.drift, d = dist(D), v = Math.abs(D.vx), G = '#7cbf63'; return { chart: 'path', map: { kind: 'near', r: CLOSE, body: BODY, name: 'Pebble', far: 420, rest: { x: this.rest(f), ok: Math.abs(this.rest(f)) < CLOSE } }, dial: false, lean: false, inst: [['Distance', (d < 995 ? d.toFixed(0) : m0(d)) + ' m', d < CLOSE ? 'close enough' : 'goal: under 200 m'], [D.vx <= 0.05 ? 'Pebble catches up' : 'You sail away', v.toFixed(1) + ' m/s', 'goal: under 2 m/s'], ['Xenon', pct(D.fuel), 'silver: 30% left']], gauges: [{ label: 'Closing speed', v: v / 10, zones: [[0, 0.2, G], [0.2, 0.5, '#f0c24a'], [0.5, 1, '#d9483b']], text: v.toFixed(1) + ' m/s', sub: `needs ${m0(stopIn(D))} m to stop`, warn: d < 260 && v > DASH }] }; },
  other: f => spot(f.drift, f.k.s.t, 0, 0),
  shot(f) { const n = clampN((dist(f.drift) - 90) / 900, 0, 1); return { az: 52 + 14 * n, el: 8 + 6 * (1 - n), d: 15 + 9 * (1 - n), up: 0, ahead: -3.4 - 3 * (1 - n), fov: 48, tau: 1.5, globe: 0 }; },
  tags(f, g) { const s = g.set, d = dist(f.drift); return s?.rock?.visible ? [{ id: 'peb', p: s.rock.position, text: d > 260 ? `Pebble · ${m0(d)} m` : 'Pebble', lift: BODY + 4 }] : []; },
  auto(f) { const D = f.drift, m = f.m, a = f.action, d = dist(D); if (!a) return; if (m.push) { if (m.back ? D.vx < -1.5 : D.vx > -0.4) f.act(); } else if (a.hot && !m.back && this.rest(f) < (m.aimAt ?? 120)) f.act(); else if (Math.abs(D.vx) < 0.6 && d > CLOSE && !m.back) f.second(); else if (m.back && D.vx > -1.6) f.act(); else if (m.back && D.vx < -1.4) f.second(); },
};

// ---------- Touch and go ----------
function score(f) { const m = f.m, x = xenon(f), t = f.k.s.t - m.t0, h = t / 60; f.win({ clean: x >= 0.3, ace: m.laps <= LAPS }, { shout: 'A handful of Pebble!', wait: 4.4, tell: 'al13dust', papers: { id: 'pebble', tell: 'al13stamp' }, best: `${m.laps.toFixed(1)} laps, ${pct(x)} xenon`, stats: [['Laps', m.laps.toFixed(1)], ['Xenon left', pct(x)], ...(m.hit !== undefined ? [['You touched it at', m.hit.toFixed(2) + ' m/s']] : []), ['All pushes together', '+' + kmh(pushed(f))], ['The trip took', tripTime(h)]].slice(0, 4) }); }
const GO = { near: 4.2, touch: 7.4, off: 8.5, end: 11 };
const ease = x => { x = clampN(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };
// By hand: the little jets push toward Pebble or away from it. Nothing brakes by itself out here, so every push needs a second one. Touch it slower than SOFT.
const ARM = BODY + 3.35, SOFT = 0.9, JET = 0.6, calm = g => 0.6 + 0.055 * Math.max(0, g);   // calm: a good speed at this distance (m/s)
export const gentle = {
  name: 'the sample', quiet: true, pace(f) { const g = Math.abs(f.drift.x) - ARM; return f.m.got ? 1 : g > 70 ? 3 : g > 30 ? 2 : 1; },
  enter(f) { const D = f.drift, m = f.m; m.xe ??= D.fuel; m.from = [D.x, D.y, D.a]; m.side = D.x < 0 ? -1 : 1; m.v = clampN(-D.vx * m.side, -1.5, 1.5); m.gT = m.arm = m.got = m.gotT = m.pushT = 0; m.pushed = 0; D.push = 0; m.push = 0; f.speedUp = 1; }, resume(f) { this.enter(f); put(f.k, f.drift, f.k.s.t); },
  fly(f, h) {
    const D = f.drift, m = f.m, e = m.side, t = m.gT += h, was = [D.x, D.y]; let x = Math.abs(D.x); const c = f.over || m.got ? 0 : clampN(-e * f.ctl.tilt + (f.ctl.fire ? 1 : 0) + (f.ctl.push || 0), -1, 1); if (c) { m.v = clampN(m.v + c * JET * h, -3, 4.5); m.pushed = 1; m.pushT -= h; if (m.pushT <= 0) { m.pushT = 0.3 * this.pace(f); f.emit('puff'); } } else m.pushT = 0;
    if (!m.got) { x -= m.v * h; if (x > 330 && m.v < 0) { m.v = 0.8; f.say('Pebble gets small. A little push back toward it…', 3); } if (x <= ARM) { x = ARM; if (m.v <= SOFT) { m.hit = Math.max(0, m.v); m.got = 1; m.v = 0; f.emit('sample'); } else { f.emit('bump', m.v); m.v *= -0.5; f.say('Boing! That was too fast for the arm. Try again, softer!', 3); } } } else { m.gotT += h; if (m.gotT > 0.9) x = ARM + 13 * ease((m.gotT - 0.9) / 4.5) ** 0.8; }
    D.x = e * x; D.y = m.from[1] * (1 - ease(t / 6)); const to = e > 0 ? Math.PI : 0; D.a = m.from[2] + (to - m.from[2]) * ease(t / 2.4); D.vx = (D.x - was[0]) / h; D.vy = (D.y - was[1]) / h; const out = m.got ? 1 - ease((m.gotT - 0.9) / 1.6) : ease((26 - (x - ARM)) / 14); m.arm += (out - m.arm) * Math.min(1, h * 5); put(f.k, D, f.k.s.t + h); f.k.s.sun = 1;
  },
  tick(f) { if (f.m.gotT > 1.5 && !f.over) score(f); },
  keys(f) { return f.m.side > 0 ? ['{left}', '{right}'] : ['{right}', '{left}']; },
  action: f => (f.m.got ? null : { id: 'push', label: 'Push', sub: 'hold: toward Pebble', hold: true, hot: !f.m.pushed, run: () => {} }),
  note(f) {
    const m = f.m, g = Math.abs(f.drift.x) - ARM, v = m.v, [to, off] = this.keys(f); if (m.got) return 'Touch… and go!'; if (v > calm(g) * 1.35) return `!Too fast! Push away from it: ${off}`; if (g < 16) return v <= SOFT && v > 0.05 ? 'The arm is out. Soft as a snowflake…' : v <= 0.05 ? `So close! One tiny tap: ${to}` : `!Softer! ${off}`;
    if (!m.pushed || v < 0.15) return `Nothing brakes you out here. ${to} pushes you toward Pebble, ${off} slows you down.`; return 'Good. You need no more push: just glide, and slow down in time.';
  },
  show(f) { const m = f.m, g = Math.max(0, Math.abs(f.drift.x) - ARM), v = Math.max(0, m.v), G = '#7cbf63'; return { chart: 'path', bare: true, dial: false, lean: !m.got, inst: [['To the ground', g.toFixed(0) + ' m', ''], ['You glide', v.toFixed(1) + ' m/s', `touch it under ${SOFT}`], ['Xenon', pct(m.xe), 'silver: 30% left']], gauges: m.got ? [] : [{ label: 'Glide speed', v: v / (calm(g) * 2), zones: [[0, 0.5, G], [0.5, 0.68, '#f0c24a'], [0.68, 1, '#d9483b']], text: v.toFixed(1) + ' m/s', sub: `now: up to ${calm(g).toFixed(1)}`, warn: v > calm(g) * 1.35 }] }; },
  other: pebble.other, shot(f) { const m = f.m, g = Math.abs(f.drift.x) - ARM, n = clampN((g - 6) / 130, 0, 1), e = m.side; return m.got ? { az: e * 14, el: 17, d: 12.5, up: -0.4, ahead: -1.6 * e, fov: 46, tau: 1.5, globe: 0 } : { az: e * (24 - 14 * n), el: 11 + 5 * n, d: 25 + 135 * n, mix: 0.14 + 0.36 * n, up: 0, ahead: -3 * e * (1 - n), fov: 50, tau: 1.6, globe: 0 }; },
  tags(f, g) { const s = g.set, d = dist(f.drift); return s?.rock?.visible && d > 60 ? [{ id: 'peb', p: s.rock.position, text: `Pebble · ${m0(d - BODY)} m`, lift: BODY + 4 }] : []; },
  auto(f) { const m = f.m, g = Math.abs(f.drift.x) - ARM, want = Math.min(3, calm(g) * 0.8); f.ctl.tilt = m.got ? 0 : Math.abs(want - m.v) < 0.06 ? 0 : -m.side * Math.sign(want - m.v); },
};
export const sample = {
  name: 'the sample', quiet: true, pace: () => 1,
  enter(f) { const D = f.drift; f.m.sT = 0; f.m.from = [D.x, D.y, D.a]; f.m.arm = 0; D.push = 0; f.m.push = 0; f.emit('jets', 1); }, resume(f) { this.enter(f); put(f.k, f.drift, f.k.s.t); },
  // The rest of the way flies by itself: nose to Pebble, glide in, arm out, touch, back off. All in seconds since the start.
  fly(f, h) {
    const D = f.drift, m = f.m, t = m.sT += h, [x0, y0, a0] = m.from, side = x0 < 0 ? -1 : 1, hold = side * (BODY + 9.5), stand = side * (BODY + 3.35), k = ease(t / GO.near), was = [D.x, D.y];
    D.x = t < GO.near ? x0 + (hold - x0) * k : t < GO.touch ? hold + (stand - hold) * ease((t - GO.near) / (GO.touch - GO.near)) : t < GO.off ? stand : stand + side * 13 * ease((t - GO.off) / 4.5) ** 0.8; D.y = y0 * (1 - k); const to = side > 0 ? Math.PI : 0; D.a = a0 + (to - a0) * ease(t / 2.4); D.vx = (D.x - was[0]) / h; D.vy = (D.y - was[1]) / h; m.arm = ease((t - GO.near + 1.4) / 1.6) * (1 - ease((t - GO.off - 1.4) / 1.6));
    if (t > GO.touch && !m.got) { m.got = 1; f.emit('sample'); } put(f.k, D, f.k.s.t + h); f.k.s.sun = 1;
  },
  tick(f) { const m = f.m; if (m.sT > GO.off + 0.6 && !f.over) this.done(f); },
  done(f) { score(f); },
  note(f) { const t = f.m.sT; return t < GO.near ? 'You both fly the same way, equally fast. Now the little steering jets do the rest. Gently…' : t < GO.touch ? 'The arm goes out. Hardly any weight here: you could jump off Pebble and never come back!' : 'Touch… and go! A handful of Pebble is on board. A real probe did just this at the asteroid Bennu in 2020.'; },
  show(f) { return { chart: 'path', bare: true, dial: false, lean: false, inst: [['Distance', Math.max(0, dist(f.drift) - BODY).toFixed(0) + ' m', 'to the ground'], ['Laps', f.m.laps.toFixed(1), `gold: ${LAPS} or fewer`], ['Xenon', pct(f.drift.fuel), 'silver: 30% left']] }; },
  other: pebble.other, shot(f) { const t = f.m.sT; return t < GO.near - 0.8 ? { az: 34, el: 16, d: 27, up: 0, ahead: -4, fov: 48, tau: 1.6, globe: 0 } : { az: 14, el: 17, d: 12.5, up: -0.4, ahead: -1.6, fov: 46, tau: 1.5, globe: 0 }; }, auto() {},
};
