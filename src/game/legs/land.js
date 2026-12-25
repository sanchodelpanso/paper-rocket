// Down to the Moon (Mission 12). `drop`: brake out of orbit along a path that ends 200 m above the gold ring; the star shows
// where to point, the helper sets the throttle. `land`: the last 200 m by hand. `roll`: Tomi, a hammer, a paper plane, and the rover with the flag.
import { D2R, clampN, m0, len, dot, mul, sub, unit, cross, PARTS } from '../flight.js';
import { RM, SITE, moonDir, moonHeight, moonState, toMoon, ofMoon } from '../../sim/moon.js';
import { rk4 } from '../../sim/orbit.js';
import { empties, relight, height, kmh, magnet } from './orbit.js';
import { caught, facing, moonOrbit, power } from './moon.js';

const S = moonDir(SITE.lat, SITE.lon), GM = 1.62 * RM * RM, GATE = { x: -34, h: 200, vx: 4, vz: -8 };   // the gate over the ring where you take over
export const SAFE = h => 2.5 + 0.075 * Math.max(0, h), LEGS = 3.2;   // how fast you may fall at this height, and what the legs really hold (m/s)
// Where the ring is, seen from the ship: x along the way it flies (negative: still ahead), z to the side, h above the ground, and how fast each changes.
export function toRing(k, M = k.M, r = k.s.r, v = k.s.v, n = k.s.n) {
  const rel = sub(r, M.p), up = unit(rel), f = unit(cross(n, up)), side = cross(f, up), d = toMoon(M, up), c = clampN(dot(d, S), -1, 1), a = Math.acos(c), t = ofMoon(M, unit(sub(S, mul(d, c)))), l = len(rel), vel = sub(sub(v, M.v), cross(M.w, rel)), g = RM / l;
  return { x: -a * RM * dot(t, f), z: -a * RM * dot(t, side), h: l - RM - moonHeight(d), vx: dot(vel, f) * g, vz: dot(vel, side) * g, vh: dot(vel, up), r: l, up, f, side, a, d };
}
// Braking hard at first and softer later. Long enough that the ship can also fall from h to the gate: no engine can pull it down.
const share = v => (v + GATE.vx) / 2 - 0.075 * (v - GATE.vx), spanOf = (v, h) => share(v) * clampN(Math.sqrt(Math.max(0, h - GATE.h) / 0.15), 24, 95);   // how far the braking takes from v m/s at height h
// When to start braking: the next pass over the ring that is not too far to the side.
function plan(f) {
  const k = f.k, s = k.s; let { r, v, t } = s, best = null; const T = moonOrbit(k).el.T, end = t + T * 6, first = t + 7; let last = null, go = null;
  while (t < end) { [r, v] = rk4(r, v, t, 1); t += 1; const q = toRing(k, moonState(t), r, v); if (q.a > 1.9) { go = null; last = null; continue; } const need = spanOf(q.vx, q.h) - GATE.x; if (!go && -q.x < need && q.x < 0 && t > first) go = { at: t, r: [...r] }; if (last && last.x < 0 && q.x >= 0 && go) { const c = { ...go, off: Math.abs(q.z), pass: t }; if (!best || c.off < best.off - 40) best = c; if (c.off < 240) break; go = null; } last = q; }
  f.m.down = best ? { ...best, T: 0 } : null;
}
// The push that leads to the gate (or to a gentle fall): { a: m/s², tilt: degrees, yaw }
export function lead(f) {
  const k = f.k, q = toRing(k), T = Math.max(2.2, f.m.down.end - k.s.t), to = (x, v, xf, vf) => 6 * (xf - x) / (T * T) - (4 * v + 2 * vf) / T, g = GM / (q.r * q.r) - (q.vx * q.r / RM) ** 2 / q.r, l = q.r / RM, ax = to(q.x, q.vx, GATE.x, GATE.vx) * l + 2 * q.vh * q.vx / RM, az = to(q.z, q.vz, 0, 0) * l, ah = to(q.h, q.vh, f.m.down.h, GATE.vz) + g;
  const up = Math.max(ah, -0.12 * Math.abs(ax)), a = Math.hypot(ax, up, az); return { q, T, a, tilt: Math.atan2(ax, up) / D2R, yaw: -Math.asin(clampN(az / a, -0.6, 0.6)) / D2R };
}
const back = k => Math.abs(k.tilt + 82) < 18;
export const drop = {
  name: 'the way down', quiet: true, path: caught.path,
  enter(f) { const s = f.k.s; s.mode = 'tilt'; s.hold = f.k.tilt; f.k.tune.min = 0.02; f.m.stageAt = null; plan(f); }, resume(f) { f.k.tune.min = 0.02; },
  pace: f => (f.k.s.on ? 0.75 : 1),
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m, g = m.down; if (!g || g.end) relight(f); else m.stageAt = null; if (!g) return f.lose('DRIFTING', 'Your path does not come near the landing ring any more.', 0.6); if (f.ctl.tilt) m.turnedD = true;
    if (g.end) { const L = m.lead = lead(f); s.yaw = L.yaw; if (m.turnedD || m.braking) magnet(f, h, L.tilt, 24, 38); if (f.assist && s.on) f.throttle = clampN(L.a / power(f), 0.02, 1); if (L.T <= 2.4 || (L.q.h < g.h + 4 && Math.abs(L.q.vx) < 12)) return f.next(); }
    else { if (m.turnedD) magnet(f, h, -82, 26, 34); if (s.t > g.at + 7) { plan(f); f.say('That was too late to stop above the ring. One more lap, then the marker comes again.', 5); f.emit('lap'); } } if (k.agl < 4 && !f.over) f.lose('NEW CRATER', 'Too low, and still much too fast. Start braking at the marker, and keep the nose on the star.', 1);
    if (k.stageProp <= 0 && k.low.length === s.parts.length && !f.over) f.lose('NEW CRATER', 'The tank ran dry before you had slowed down.', 1.2);
  },
  event(f, type) { if (type === 'stage') f.m.stageAt = f.k.s.t; if (type === 'ignite' && !f.m.down.end) { const q = toRing(f.k); const T = f.m.down.T = clampN((GATE.x - q.x) / share(q.vx), 14, 100); f.m.down.end = f.k.s.t + T; f.m.down.h = clampN(q.h - 0.15 * T * T, clampN(q.h - 20, 60, GATE.h), 420); f.m.braking = true; } },
  lost: () => ['NEW CRATER', 'Too low, too fast. The Moon has a new crater now.', 1],
  action(f) {
    const k = f.k, s = k.s, g = f.m.down, e = empties(f); if (e) return e; if (!g) return null; if (s.on) return null; if (g.end) return { id: 'burn', label: 'Engine on!', sub: 'you fall!', hot: true, run: () => k.ignite() }; if (!back(k)) return { id: 'burn', label: 'Brake!', sub: 'turn round first', off: true, why: 'The engine must point the way you fly. Turn the nose to the star.' };
    const w = g.at - s.t; return w > 6 ? { id: 'skip', label: 'To the marker', sub: `${m0(w)} s: fast-forward`, hot: true, run: () => f.skipTo(g.at - 2.5) } : { id: 'burn', label: 'Brake!', sub: 'down to the ring', hot: w < 0.4, run: () => { f.throttle = 0.2; k.ignite(); } };
  },
  note(f) { const k = f.k, g = f.m.down; if (!g) return ''; if (g.end) { const L = f.m.lead; return !L || L.T > g.T * 0.55 ? 'No air here: only the engine can slow you down. Keep the needle on the star.' : 'The slower you get, the more the Moon pulls you down. Follow the star up!'; } return !back(k) ? 'The gold ring lies on a dark plain. Turn round first: {left} or {right}, nose to the star.' : g.at - k.s.t > 6 ? 'Wait for the marker. There you start to brake.' : '!Now! Brake!'; },
  show(f) { const k = f.k, s = k.s, g = f.m.down, L = f.m.lead, on = g?.end && L; return { chart: 'path', dial: true, guide: on ? L.tilt : -82, thr: true, map: { kind: 'moon', spots: [{ d: S, label: 'Landing ring', got: true }], mark: g && !g.end ? { r: sub(g.r, moonState(g.at).p), label: 'Brake here' } : null }, inst: [['Above the Moon', height(Math.max(0, k.moonAlt - k.mGround)), k.vDown > 1 ? `falling ${m0(k.vDown)} m/s` : ''], ['Speed', kmh(len(k.mV)), on ? 'must go down to almost 0' : ''], ['To the ring', on ? height(Math.max(0, -L.q.x)) : g ? `${m0(Math.max(0, g.at - s.t))} s` : '', on ? '' : 'to the marker']] }; },
  shot(f) { const s = f.k.s; return { az: s.on ? 30 : 22, el: s.on ? 24 : 20, d: 25, up: -1, ahead: s.on ? 4 : 0, fov: 54, tau: 2 }; },
  auto(f) { const k = f.k, a = f.action; f.ctl.tilt = f.m.down?.end || back(k) ? 0 : k.tilt > -82 && k.tilt < 98 ? -1 : 1; if (a && !a.off && a.hot) f.act(); },
};

// ---------- The last 200 metres ----------
export const hoverOf = k => k.W.m * GM / ((RM + k.moonAlt) ** 2) / (PARTS[k.engine?.id]?.engine.F || 1), MOST = 2.4;   // the throttle that just carries the ship · the lever's top, in Moon weights
export const land = {
  name: 'the last 200 metres', quiet: true,
  enter(f) { const s = f.k.s; s.mode = 'tilt'; s.hold = f.k.tilt; f.m.hand = s.t; f.throttle = 1 / MOST; f.k.tune.min = 0.004; f.k.tune.tiltRate = 60; }, resume(f) { f.k.tune.min = 0.004; f.k.tune.tiltRate = 60; },
  // The lever goes from 0 to 2.4 Moon weights: the green mark holds the ship still. Low down the helper adds a little when it falls too fast.
  lever: f => (f.k.s.touch ? 0 : (f.throttle * MOST + (f.assist && f.k.agl < 30 ? clampN((f.k.vDown - SAFE(f.k.agl)) * 0.35, 0, 0.5) : 0)) * hoverOf(f.k)), pace: () => 0.85, path: () => null,
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m, c = f.ctl.tilt, q = m.at = toRing(k); if (s.touch) return; if (!s.on && k.stageProp > 0) k.ignite(); s.hold = clampN(s.hold, -34, 34);
    if (f.assist && !c) { s.hold *= Math.exp(-h * 2.6); if (Math.abs(q.vx) < 0.6) s.hold += clampN(-q.vx * 3 - s.hold, -8, 8) * h * 1.5; }   // let go: it stands up again, and a slow drift dies away
    s.yaw = clampN((q.z * 0.05 + q.vz * 0.42) / 1.62, -0.3, 0.3) / D2R; if (k.stageProp <= 0 && !m.dry) { m.dry = 1; f.say('The tank is empty!', 3); } if (k.agl > (m.from ??= k.agl) + 160) f.lose('DRIFTING', 'You climbed away from the Moon again. Less throttle!', 0.6);
  },
  event(f, type, d) {
    if (type === 'landed' && !f.over) return f.next(); if (type !== 'touch') return; const q = toRing(f.k), off = Math.hypot(q.x, q.z), m = f.m; f.k.s.on = false; f.throttle = 0; m.touch = { down: d.down, side: d.side, off, fuel: f.k.stageProp / (f.k.stageCap || 1), t: f.k.s.t - m.hand };
    if (d.down > LEGS) return f.lose('NEW CRATER', `You came down at ${d.down.toFixed(1)} m/s. The legs hold 3. Slow down earlier: keep the needle in the green all the way.`, 1.4); if (f.k.s.legs < 0.9) return f.lose('BELLY FLOP', 'The legs were still folded! Unfold them below 50 m.', 1.4);
    if (d.side > 1.05) return f.lose('TIPPED OVER', `You slid sideways at ${d.side.toFixed(1)} m/s, and the feet caught. Lean against the slide until it stops, then land.`, 1.8); if (off > SITE.ring) return f.lose('ALMOST', `A soft landing! But ${m0(off)} m from the middle of the ring. The rover needs the flat ground inside it.`, 1.6); f.emit('contact');
  },
  lost: () => ['NEW CRATER', 'That was much too fast. The Moon has a new crater now.', 1.2],
  action(f) { const s = f.k.s; if (s.touch) return null; return s.legsTo ? null : { id: 'legs', label: 'Legs out!', sub: f.k.agl > 60 ? 'below 50 m' : 'now!', hot: f.k.agl < 60, run: () => f.k.legs(true) }; },
  note(f) {
    const k = f.k, s = k.s, q = f.m.at; if (s.touch || !q) return 'Contact! Engine off.'; const v = k.vDown, safe = SAFE(k.agl); if (k.agl < 55 && !s.legsTo) return '!Legs out! {act}'; if (v > safe * 1.25) return '!Too fast! More push: {more}'; if (v < -0.6) return 'You climb. Less push: {less}'; if (Math.abs(q.vx) > 3.2 && k.agl < 120) return q.vx > 0 ? 'You slide to the right. Lean against it: {left}' : 'You slide to the left. Lean against it: {right}';
    if (k.agl > 130) return 'At the green mark on the lever, the engine just carries you. {more} slows the fall, {less} lets it grow.'; if (Math.abs(q.x + q.vx * 6) > 22 && k.agl > 25) return q.x < 0 ? 'The ring is on the right: lean with {right}, then let go.' : 'The ring is on the left: lean with {left}, then let go.'; if (k.agl > 12) return v < safe * 0.4 && k.agl > 30 ? 'You may fall faster up here: hovering costs fuel.' : 'Keep the needle in the green: slower and slower.'; return 'Gently… gently… let it settle.';
  },
  show(f) {
    const k = f.k, s = k.s, q = f.m.at || toRing(k), v = k.vDown, safe = SAFE(k.agl), G = '#7cbf63', Y = '#f0c24a', R0 = '#d9483b', d = Math.hypot(q.vx, q.vz);
    return { chart: 'path', dial: true, guide: null, thr: true, hover: 1 / MOST, map: { kind: 'site', q, hit: Math.max(0, k.agl) / Math.max(1.6, v), ring: SITE.ring, inner: SITE.inner }, inst: [['Above the ground', m0(Math.max(0, k.agl)) + ' m', ''], ['You fall', `${Math.max(0, v).toFixed(1)} m/s`, k.agl < 25 ? 'the legs hold 3' : v < -0.4 ? 'climbing!' : ''], ['You slide', `${d.toFixed(1)} m/s`, d < 1 ? 'good' : q.vx > 0 ? 'to the right' : 'to the left']],
      gauges: [{ label: 'Falling', v: v / (safe * 2), zones: [[0, 0.5, G], [0.5, 0.65, Y], [0.65, 1, R0]], mark: 0.5, text: `${Math.max(0, v).toFixed(1)} m/s`, sub: `now: up to ${safe.toFixed(1)}`, warn: v > safe * 1.3 }] };
  },
  shot(f) { const k = f.k, h = Math.max(0, k.agl), w = Math.sqrt(clampN(h / 190, 0, 1)); return k.s.touch ? { az: 24, el: 9, d: 21, up: 0.4, ahead: 0, fov: 50, tau: 2 } : { az: -10 + 22 * (1 - w), el: 9 + 69 * Math.pow(clampN(h / 66, 0, 1), 0.9), d: 22 + 10 * w, up: -2.5 * w, ahead: 5 * w, fov: 54 + 6 * w, tau: 1.6 }; },
  auto(f) {
    const k = f.k, q = f.m.at; if (!q || k.s.touch) return; const h = k.agl, want = Math.min(SAFE(h) * 0.72, 0.9 + h * 0.075), T = Math.max(3, h / Math.max(1, want)), vm = 0.25 + h * 0.055, vx = clampN(-q.x / Math.min(T, 7) * 0.9, -Math.min(5, vm), Math.min(5, vm)); f.throttle = clampN((1 + (k.vDown - want) * 0.55) / MOST / Math.max(0.6, Math.cos(k.tilt * D2R)), 0, 1); const lean = clampN((vx - q.vx) * 9, -24, 24), e = lean - k.s.hold; f.ctl.tilt = Math.abs(e) < 0.8 ? (Math.abs(lean) > 0.8 ? 1e-3 : 0) : clampN(e / 5, -1, 1); if (h < 48 && !k.s.legsTo) f.act();
  },
};

// ---------- On the Moon ----------
// Tomi hops down the ramp and lets go of a hammer and a paper plane at the same moment (view/moonWalk.js). Then the rover rolls out and plants the flag.
export const roll = {
  name: 'the ring', quiet: true, path: () => null, enter(f) { f.m.roll = 0; f.m.letT = null; },
  tick(f, h) {
    const m = f.m, a = m.roll; m.roll += h; for (const [t, e] of [[1.3, 'ramp'], [3.0, 'walk']]) if (a < t && m.roll >= t) f.emit(e); if (m.letT === null) { if (m.roll > 34) this.let(f); return; }   // whoever only looks sees it all the same
    const b = m.letT; m.letT += h; for (const [t, e] of [[4.2, 'rover'], [9.4, 'flag']]) if (b < t && m.letT >= t) f.emit(e); if (m.letT >= 11.6 && !f.telling && !m.homeT0) { m.homeT0 = 1; f.def.home(f); }
  },
  let(f) { f.m.letT = 0; f.hush(); f.emit('letgo'); },
  action(f) { const m = f.m; if (m.letT === null) return m.roll < 5.2 ? null : { id: 'let', label: 'Let go!', sub: 'both at once', hot: true, run: () => this.let(f) }; return m.letT > 2.2 && m.letT < 9 && !m.atHome ? { id: 'home', label: 'And at home?', sub: 'the same, on Earth', run: () => { m.atHome = 1; f.emit('athome'); } } : null; },
  note(f) { const m = f.m, r = m.roll; if (m.letT === null) return r < 1.3 ? 'You are on the Moon!' : r < 5 ? 'Every step is a long, slow hop. Here you weigh six times less.' : 'Which one lands first? {act}'; return m.letT < 2.6 ? 'Look closely…' : m.letT < 4.6 ? 'Both at the same moment!' : m.letT < 9.4 ? 'Out rolls the rover: the first wheels in this dust.' : 'And the flag stands. No wind up here, so a wire holds it open.'; },
  show(f) { return { chart: null, bare: true, dial: false, thr: false, lean: false, inst: [['Touchdown', `${f.m.touch.down.toFixed(1)} m/s`, 'soft'], ['From the middle', `${f.m.touch.off.toFixed(0)} m`, ''], ['Fuel left', Math.round(f.m.touch.fuel * 100) + '%', '']] }; },
  shot(f) { const r = f.m.roll, b = f.m.letT; return r < 2.8 ? { az: 28, el: 8, d: 19, up: 0.3, ahead: 1.5, fov: 48, tau: 2 } : b === null || b < 4.4 ? { az: 30, el: 5, d: 8.5, up: -1.1, ahead: 5, fov: 42, tau: 1.4 } : b < 9 ? { az: 38, el: 11, d: 18, up: -0.4, ahead: 6, fov: 46, tau: 2.2 } : { az: 30, el: 3, d: 17, up: 1.6, ahead: 7.4, fov: 48, tau: 2.4 }; },
  tags(f, G) { const w = G.set?.land?.walk; return w?.homeT !== null && w?.g2.visible ? [{ id: 'athome', p: w.g2.getWorldPosition(new w.g2.position.constructor()), text: 'At home: the air carries it', lift: 0.5 }] : []; },
  auto(f) { if (f.action?.id === 'let' && f.m.roll > 12) f.act(); },
};
void kmh; void facing;
