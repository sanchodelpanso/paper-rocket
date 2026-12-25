// The way to orbit, in three legs: `climb` up through the air on a curve, `circle` push sideways at the top until the path
// closes, `letgo` set the satellite free and watch it go round. Missions 11 and 12 start with the first two as well.
//   def.climb: { G: how the curve bends (guide.js), H: height of the orbit, pace, first: the note on the pad }
import { PARTS, R, D2R, clampN, m0, len } from '../flight.js';
import { AIR } from '../../sim/size.js';
import { LOW_ORBIT, SPACE } from '../../sim/orbit.js';
import { climbTilt, circular } from '../../sim/guide.js';
import { GM_EARTH } from '../../sim/celestial.js';
import { heardOn } from './hear.js';

export { SPACE };   // where the air ends (m)
export const kmh = v => m0(v * 3.6) + ' km/h';
export const height = h => (h < 0 ? 'in the ground' : h >= 9950 ? (h / 1000).toFixed(1) + ' km' : m0(h) + ' m');
export const staged = k => k.low.length < k.s.parts.length;   // is there another stage above this one?
const upper = k => k.s.stages > 0;
const star = f => climbTilt(f.k, { ...f.def.climb.G, H: f.def.climb.H || LOW_ORBIT, first: !upper(f.k) });

// Helper: when the nose is close to the star and nobody touches the keys, it follows the star by itself.
export function magnet(f, h, to, reach = 7, rate = 9) { const s = f.k.s; if (!f.assist || s.mode !== 'tilt' || f.ctl.tilt) return; const e = to - s.hold; if (Math.abs(e) < reach) s.hold += clampN(e * 3, -rate, rate) * h; }
// Space drops whatever is empty.
export function empties(f) {
  const k = f.k; if (k.boost) return k.boost.prop <= 0 ? { id: 'boost', label: 'Drop the boosters!', sub: 'empty: only weight now', hot: true, run: () => k.stage() } : null;
  return staged(k) && k.stageProp <= 0 ? { id: 'stage', label: 'Stage!', sub: 'empty: only weight now', hot: true, run: () => k.stage() } : null;
}
// The next stage lights by itself, a moment after the empty one let go.
export function relight(f) { const s = f.k.s, m = f.m; if (s.on) m.stageAt = null; else if (m.stageAt && !s.starts && s.t - m.stageAt > 0.55) { m.stageAt = null; f.k.ignite(); } }
// Nothing left to burn, here or in a stage above.
export const dry = k => k.stageProp <= 0 && !staged(k) && !k.s.on;
// Nothing to deliver: the cargo (def.cargo) stayed on the tray, or fell away with an empty stage.
const CARGO = { glasssat: 'lantern', capsule: 'capsule', lander: 'lander' };
export const missing = f => { const c = f.def.cargo; if (!c || f.k.has(c)) return null; return f.ids.includes(c) ? `The ${CARGO[c]} fell away with an empty stage. It must sit above the last decoupler.` : `The ${CARGO[c]} still lies on the tray in the workshop.`; };
// Why nothing pushes any more.
const silent = k => !k.engine ? 'The last stage has no engine.' : k.stageCap <= 0 ? 'The last engine has no tank to drink from.' : 'The tanks are empty.';
// Thin enough for the shells: high up, and not so fast that even thin air breaks the cargo (see `harm` in rocket.js).
export const THIN = 800 * AIR;
export const thin = k => k.alt >= THIN && k.q < 2000 * AIR;
const shells = f => { const k = f.k; return k.has('fairing') && k.alt > THIN - 60 * AIR && upper(k) ? { id: 'shells', label: 'Open the shells', sub: thin(k) ? 'thin air: only weight now' : k.alt < THIN ? 'the air is still thick!' : 'too fast for this air!', hot: thin(k), run: () => k.openFairing() } : null; };
// How far the path is from closed: speed still missing (m/s), and the low and high side above the ground.
export const ring = k => { const el = k.orbitNow; return { el, low: el.rp - R, high: el.ra - R, need: circular(k.rl) - len(k.s.v) }; };

export const climb = {
  name: 'pad',
  enter(f) { f.m.stageAt = null; },
  pace(f) { const k = f.k, s = k.s; return s.clamp ? 1 : s.on || !s.starts ? (k.alt < SPACE ? f.def.climb.pace || 0.85 : 1.1) : k.vUp > 0 && k.alt < SPACE ? 3 : 1; },
  tick(f, h) {
    const k = f.k, s = k.s, m = f.m; if (s.clamp) return; m.vMax = Math.max(m.vMax || 0, k.speed); m.m0 ??= k.W.m; relight(f); if (f.ctl.tilt) m.steered = true; if (m.steered) magnet(f, h, star(f), upper(k) ? 14 : 5, upper(k) ? 26 : 6);
    if (k.vUp > 0 && k.alt < 650 * AIR && Math.abs(k.tilt) > 105 && s.t - m.lift > 2) return f.lose('CARTWHEEL', 'The nose swung round too far. Lean a little at a time, and keep the needle on the star.', 1.2);
    if (s.landed && s.t - m.lift > 1) return f.lose('WHAT GOES UP', `…must come down, and this time at once. ${dry(k) ? silent(k) + ' Every stage needs both: an engine, and a tank above it.' : 'Keep the engine on until the path reaches high enough.'}`, 0.8);
    if (k.vUp < -3 && s.t - m.lift > 4) { const t = m.top, H = f.def.climb.H || LOW_ORBIT; if (s.on && k.alt > 300 * AIR && t < H - 100) return; return f.lose('WHAT GOES UP', t < SPACE ? `…must come down. The top was ${m0(t)} m, still inside the air. Keep the needle on the star, and the engine on until the top reaches ${m0(H)} m.` : `…must come down. You reached ${m0(t)} m, but almost straight up, so it falls straight back. To stay up you need speed sideways: lean with the star.`, 1); }
    if (dry(k) && s.t - m.lift > 1) { m.dryC = (m.dryC || 0) + h; if (m.dryC > 4 && (f.path?.apex || 0) > SPACE + 1400) return f.lose('RAN OUT OF PUSH', `${silent(k)} From here you only coast: ${height(f.path.apex)} up, and then all the way down again.`, 0.8); }
    if (!s.on && s.starts && upper(k) && k.alt > SPACE + 5 && !k.has('fairing') && f.path && f.path.apex > SPACE + 180) f.next();
  },
  event(f, type) { if (type === 'stage') f.m.stageAt = f.k.s.t; },
  lost(f, why) { return why === 'crumple' && f.k.flank > 0.35 ? ['CARTWHEEL', 'The nose swung across the wind and the air broke the rocket. In thick air, lean only a little at a time.', 1.2] : null; },
  action(f) {
    const k = f.k, s = k.s; if (s.clamp) return s.on ? { id: 'wait', label: 'Fire!', off: true } : { id: 'go', label: 'Ignition!', sub: 'three, two, one', hot: true, run: () => f.launch() }; const e = empties(f); if (e) return e;
    const apex = f.path?.apex || 0, H = f.def.climb.H || LOW_ORBIT, sh = shells(f); if (sh && !(s.on && apex >= H - 20)) return sh;
    if (s.on && upper(k)) return { id: 'cut', label: 'Engine off', sub: `the top would be ${m0(apex)} m`, hot: apex >= H - 20, off: apex < SPACE, why: 'Not yet! The path does not even leave the air.', run: () => k.cutoff() };
    if (s.on) return { id: 'stage', label: 'Stage', sub: `stage 1: ${Math.round(k.stageProp / k.stageCap * 100)}% left`, off: true, why: 'Not yet! Stage 1 still has fuel. Drop it the moment it is empty.' };
    if (s.starts && k.vUp > 0 && k.stageProp > 0 && apex < H - 100) return { id: 'light', label: 'Engine on', sub: `the top is only ${m0(apex)} m`, hot: true, run: () => k.ignite() }; return null;
  },
  extra(f) { const k = f.k; if (f.known && k.s.clamp && !k.s.on && !f.count) return { id: 'from', label: 'Start at the Moon', sub: 'you know the way', run: () => f.jump(f.known) }; const sh = shells(f); return sh && k.s.on && (f.path?.apex || 0) >= (f.def.climb.H || LOW_ORBIT) - 20 ? sh : null; },
  note(f) {
    const k = f.k, s = k.s, m = f.m, apex = f.path?.apex || 0, H = f.def.climb.H || LOW_ORBIT, e = star(f) - k.tilt; if (s.clamp) return s.on ? 'Fire!' : f.def.climb.first; if (k.boost && k.boost.prop <= 0) return 'The boosters are burnt out. Drop them!'; if (staged(k) && k.stageProp <= 0) return 'This stage is empty. Drop it!';
    if (k.q > s.qMax * 0.85 && s.on) return 'The air pushes hard. Ease off with {less}.'; if (s.on && apex >= H - 20) return 'The path reaches high enough. Engine off! The rest is speed, and that comes at the top.'; if (k.has('fairing') && thin(k) && upper(k)) return 'Thin air. Open the shells!';
    if (dry(k)) return `${silent(k)} From here you only coast, like a thrown ball.`; if (!s.on && s.starts) return k.alt < SPACE ? 'Coasting up, out of the air.' : 'Out of the air. Now to the top!'; if (k.alt < 60) return 'Up it goes! In a moment, lean right with {right} and follow the gold star on the dial.';
    if (Math.abs(e) > 9 && !upper(k)) return e > 0 ? 'Lean right with {right}: bring the needle to the gold star. Up is not enough, you need speed sideways!' : 'Too far over! Back to the star with {left}.'; if (upper(k)) return Math.abs(e) > 14 ? (e > 0 ? 'Lean over more with {right}: follow the star.' : 'A little higher with {left}: follow the star.') : `Look at the chart: the dashed path shows where you would coast. Bring its top to ${m0(H)} m.`;
    return 'Beautiful curve! It starts straight up to leave the thick air, then leans over to gain speed sideways.';
  },
  show(f) { const k = f.k, s = k.s; return { chart: 'path', dial: true, guide: s.clamp ? null : star(f), push: k.alt < 900 * AIR, thr: true, ghost: s.clamp && !s.on ? 'Straight up? It falls straight back' : null, marks: [{ h: SPACE, label: 'The air ends here', dim: true }, { h: f.def.climb.H || LOW_ORBIT, label: 'Height of the orbit' }] }; },
  auto(f) { const k = f.k, s = k.s, a = f.action; f.ctl.tilt = 0; if (!s.clamp) { const e = star(f) - s.hold; f.ctl.tilt = Math.abs(e) > 1 ? Math.sign(e) : 0; f.throttle = k.q > s.qMax * 0.85 ? 0.5 : 1; } if (a && !a.off && (a.hot || a.id === 'go')) f.act(); },
};

// Which way the push should point (degrees from straight up). Level is best; but a weak engine takes long, and until the ship
// is fast enough it sinks. So the nose goes just so far above or below level that the strong part of the push ends neither climbing nor
// sinking. The pull that is left over at speed x (share of the final speed): g·(1 − x²), over the rest of the push on average
// g·(1 − (1 + x + x²)/3).
const accel = k => k.engine ? PARTS[k.engine.id].engine.F / k.W.m : 10;   // m/s² at full throttle
const last = k => Math.min(13, accel(k));   // the last bit of the push is done gently (m/s)
function aimRing(f) { const k = f.k, s = k.s; if (!s.on) return 90; const v = len(s.v), c = circular(k.rl), a = accel(k) * Math.max(0.2, f.throttle), left = c - v, T = left > last(k) ? Math.max(1.2, (left - last(k)) / a) : Math.max(1, left / a), x = Math.min(1, v / c), g = GM_EARTH / k.rl ** 2 * (1 - (1 + x + x * x) / 3); return 90 - Math.asin(clampN((g - k.vUp / T) / a, -0.25, 0.7)) / D2R; }
export const circle = {
  name: 'space', quiet: true,
  enter(f) { f.k.s.mode = 'tilt'; f.throttle = 1; f.m.pushed = false; },
  pace(f) { const k = f.k; return !k.s.on ? (dry(k) && f.m.pushed ? 2.5 : 1) : f.assist && ring(k).need < last(k) ? 0.38 : 0.8; },
  tick(f, h) {
    const k = f.k, s = k.s, q = ring(k); relight(f); magnet(f, h, aimRing(f), 95, 24); f.m.vMax = Math.max(f.m.vMax || 0, k.speed); if (s.on) { f.m.pushed = true; if (f.assist) f.throttle = q.need < last(k) ? 0.28 : Math.max(f.throttle, 0.6); }
    if (!s.on && q.low >= SPACE) { f.m.ring = { low: q.low, high: q.high, T: q.el.T, fuel: k.fuel, stage: k.stageProp / (k.stageCap || 1) }; return f.next(); }
    if (dry(k) && q.high > SPACE + 2000) { f.m.dryC = (f.m.dryC || 0) + h; if (f.m.dryC > 8) return f.lose('RAN OUT OF PUSH', `${silent(k)} The path climbs to ${height(q.high)}, but its low side is ${q.low < 0 ? 'in the ground' : 'still in the air'}. Follow the star on the way up, and save fuel for the top.`, 0.8); }
    if (k.alt < SPACE - 12 && q.low < SPACE && k.vUp < 0) f.lose(...(dry(k) ? ['RAN OUT OF PUSH', `The tanks were empty before the ring closed: ${m0(q.need)} m/s were missing. Follow the star on the way up, and carry nothing you do not need.`] : q.low > 250 * AIR ? ['SKIMMED THE SKY', `The low side of your path is ${m0(q.low)} m up, still inside the air. The air brakes you, lap after lap. Push a little longer: the low side must clear ${m0(SPACE)} m.`] : ['WHAT GOES UP', f.m.pushed ? 'Not enough speed sideways, so the path still leads back to the ground. Push until the low side comes out of the air.' : 'You were high enough, but nobody pushed at the top. Up there, light the engine and push sideways.']), 1);
  },
  event(f, type) { if (type === 'stage') f.m.stageAt = f.k.s.t; },
  action(f) {
    const k = f.k, s = k.s, { el, low, high, need } = ring(k), e = empties(f); if (e) return e; if (s.on) return { id: 'cut', label: 'Engine off', sub: `low side: ${height(low)}`, hot: low > SPACE && (high - low < 150 || need < 0.8), run: () => k.cutoff() }; if (dry(k)) return null;
    const a = accel(k), lead = clampN(need / a / 2, 0.3, 14) + 0.8, before = el.toAp < el.T / 2; if (before && el.toAp > lead + 2.5) return { id: 'skip', label: 'To the top', sub: `${m0(el.toAp)} s of coasting: fast-forward`, hot: true, run: () => f.skipTo(s.t + el.toAp - lead) };
    const level = Math.abs(k.tilt - 90) < 14; return { id: 'burn', label: 'Engine on!', sub: level ? 'push sideways' : 'point the nose level first', hot: level, off: !level, why: 'Turn the nose level first: bring the needle to the star.', run: () => k.ignite() };
  },
  note(f) {
    const k = f.k, s = k.s, { el, low, high } = ring(k); if (s.on) return low < 0 ? 'Watch the chart! Every bit of speed lifts the far side of your path out of the ground…' : low < SPACE ? 'The far side is out of the ground, but still in the air. A bit more!' : high - low > 400 && k.vUp >= -1 && high > SPACE + 900 ? 'Too much! Now the far side climbs away. Engine off!' : 'It closes! Engine off when both sides are the same height.';
    if (dry(k) && low < SPACE) return low < 0 ? `${silent(k)} And the path still ends in the ground. Down you go…` : `${silent(k)} And the low side is still in the air, which will brake you.`; if (f.m.pushed) return low >= SPACE ? 'It closes!' : `The low side is ${height(low)}${low < 0 ? '' : ' up, still in the air'}. Push again, quickly!`; if (el.toAp < el.T / 2 && el.toAp > 6) return 'It coasts to the top all by itself. Up there you are slow, and a push sideways counts the most.'; return 'The top! Now push sideways, nose level, until the path closes into a ring.';
  },
  show(f) { const k = f.k, { el, low, high } = ring(k); return { chart: 'path', dial: true, guide: aimRing(f), thr: true, inst: [['High side', height(high), ''], ['Low side', height(low), low < 0 ? 'you would fall back' : low < SPACE ? 'still in the air' : 'clear of the air!'], ['Speed', kmh(len(k.s.v)), 'round the Earth']], markers: !k.s.on && el.toAp < el.T / 2 && el.toAp > 4 && f.path?.el ? [{ r: el.px.map(x => -x * el.ra), label: 'Push here' }] : null }; },
  auto(f) { const k = f.k, a = f.action, q = ring(k); f.ctl.tilt = 0; if (!a || a.off || a.id === 'stop') return; if (a.id === 'cut') { if (q.low > SPACE && q.high - q.low < 90 || q.need < 0.3) f.act(); } else f.act(); },
};

// Mission 8: the Lantern goes free, and one lap round the world passes in a few seconds. Maya counts whom it hears on the way.
export const letgo = {
  name: 'orbit', quiet: true, enter(f) { f.k.s.mode = 'pro'; }, pace: () => 1,
  tick(f, h) { const m = f.m; if (m.freeT) { const n = heardOn(f.k.alt, (f.k.s.t - m.freeT) / m.ring.T); if (n !== m.voices) { if (m.voices && !f.over) f.emit('voice', Math.min(20, n / 5)); m.voices = n; } } const no = !m.freeT && missing(f); if (no) { m.none = (m.none || 0) + h; if (m.none > 2.5) return f.lose('EMPTY HANDED', `A perfect ring round the Earth, but there is nothing to let go! ${no}`, 0.6); } if (m.freeT && !f.over) { m.waitT = (m.waitT || 0) + h / f.speedUp; if (m.waitT > 1.6) f.speedUp = 20; if (m.waitT > 2.6 && !f.telling && (f.free || f.k.s.t - m.freeT > m.ring.T) || m.waitT > 26) { f.def.score(f); f.speedUp = 20; } } },
  event(f, type) { if (type === 'payload') f.m.freeT = f.k.s.t; },
  action(f) { return f.k.has('glasssat') ? { id: 'go', label: 'Let it go', sub: 'here she can stay', hot: true, run: () => f.k.release('glasssat') } : null; },
  note(f) { return f.k.has('glasssat') ? 'You are in orbit! The engine is off and you fall for ever, but the round Earth curves away just as fast. Now let the Lantern go.' : 'Round and round she goes, without a drop of fuel.'; },
  show(f) { const { low, high } = ring(f.k); return { chart: 'path', dial: false, inst: [['High side', height(high), ''], ['Low side', height(low), 'clear of the air!'], ['One lap', `${Math.floor(f.m.ring.T / 60)} min ${m0(f.m.ring.T % 60)} s`, 'round the world']] }; },
  auto(f) { const a = f.action; if (a && !a.off) f.act(); },
};
