// Mission 9: park beside a stray satellite (Arthur's Kettle). Two walls of old junk stand in the way, each with one gap (a ring of lamps marks it), and no
// straight line leads through both. Hold the button to push, turn with the keys, "turn round" points the engine to the front. Turning the nose does not
// turn the way you glide: only a push does. A dashed line shows that way, and a ghost ship the place where you would stand still if you braked now. It has
// to float in the lit frame beside the satellite. Only the motion between the two counts (sim/drift.js); drawn by view/driftSet.js and ui/closeMaps.js.
import { clampN, m0, D2R } from '../flight.js';
import { meeting, step, put, bump, dist, pace, closing, spot, wrap } from '../../sim/drift.js';

export const SLOW = 1, HOLD = 4, HARD = 3.5, ACE = 0.25;
// The gaps (metres ahead of the satellite, metres above it) and the parking place: its middle, half its length and half its height.
export const GAPS = [{ x: -98, y: 11 }, { x: -52, y: -11 }], FREE = 5.5, BAY = { x: -13, y: 0, l: 5.2, h: 3.8 };
const KINDS = ['junk_panel', 'junk_tank', 'junk_frame'], HIT = 4.2, SAT = 5.4, STEP = 7.6, TURN = 1.6;   // STEP: from piece to piece, too little for the ship · TURN: how fast "turn round" turns, on average (radians a second)
// A wall: pieces above and below its gap, close enough that nothing fits between them. They hang there and sway a little.
const wall = (g, low, high, n) => [...Array.from({ length: low }, (_, i) => -11 - i * STEP), ...Array.from({ length: high }, (_, i) => 11 + i * STEP)].map((y, i) => ({ kind: KINDS[(i * 2 + n) % 3], x: g.x + Math.sin(i * 2.7 + n) * 1.3, y: g.y + y, a: 0.45, T: 15 + (i * 5 + n) % 7, f: i * 1.9 + n, w: (i % 2 ? -1 : 1) * (0.2 + (i % 3) * 0.07) }));
const JUNK = [...wall(GAPS[0], 6, 3, 0), ...wall(GAPS[1], 3, 6, 1)];
// Where a piece of junk is at time t, and how fast it moves up or down.
export const junkAt = (j, t) => { const q = 2 * Math.PI * t / j.T + j.f; return { x: j.x, y: j.y + j.a * Math.sin(q), v: j.a * 2 * Math.PI / j.T * Math.cos(q) }; };
// Would the ship, gliding on like this, run into something? → { j, t, x, y } or null
export function ahead(D, junk, T, more = 1) { let best = null; const v = pace(D); if (v < 0.15) return null; for (let t = 0; t < 90; t += 0.5) { const x = D.x + D.vx * t, y = D.y + D.vy * t; for (const j of junk) { if (Math.abs(x - j.x) > 6) continue; const p = junkAt(j, T + t); if (Math.hypot(x - p.x, y - p.y) < HIT + more) { best = { j, t, x, y }; break; } } if (best || x > 30) break; } return best; }
const parked = (x, y) => Math.abs(x - BAY.x) < BAY.l && Math.abs(y - BAY.y) < BAY.h;

// Everything the player can see of what will happen. One look serves the picture, the map, the dial, the notes and the test pilot.
//   goal: the next gap, or the frame · last: it is the frame · far: how far the line is drawn (m) · hit: what it runs into before the goal · ok: it leads through the goal
//   stop: the ghost { x, y, a, d: metres from here } or null · on: the ghost stands in the frame · past: it is beyond it · star: where the nose should point, or null
export function outlook(f) {
  const D = f.drift, m = f.m, t = f.k.s.t; if (f.look9?.t === t && f.look9.a === D.a) return f.look9; const v = pace(D), last = m.passed >= GAPS.length, goal = last ? BAY : GAPS[m.passed || 0], gx = goal.x - D.x, gy = goal.y - D.y, to = Math.atan2(gy, gx);
  const g = m.green ? 0.5 : 0;   // a line that is green stays green a little longer, or it would flicker
  let hit = ahead(D, m.junk, t - D.t0, 1 - g); if (hit && hit.j.x > goal.x + 8) hit = null; const cross = D.vx > 0.2 && gx > 0 ? D.y + D.vy * gx / D.vx : null, ok = v > 0.2 && !hit && (cross !== null ? Math.abs(cross - goal.y) < (last ? BAY.h - 0.8 : FREE - 0.6) + g : last && parked(D.x, D.y)), back = Math.atan2(-D.vy, -D.vx);
  let stop = null; if (v > 0.15) { const d = v * Math.abs(wrap(back - D.a)) / TURN + v * v / (2 * D.acc); stop = { x: D.x + D.vx / v * d, y: D.y + D.vy / v * d, a: back, d }; } const on = last && !!stop && parked(stop.x, stop.y), past = last && !!stop && !on && stop.x > BAY.x && D.x < BAY.x + BAY.l;
  // The star: a push along it bends the line toward the goal and wastes nothing. Speed sideways has to go, speed toward the goal may stay.
  const along = D.vx * Math.cos(to) + D.vy * Math.sin(to), side = D.vy * Math.cos(to) - D.vx * Math.sin(to), near = last && Math.hypot(gx, gy) < 20, want = near ? 0.9 : 2.4; let star = to + Math.atan2(-side, Math.max(0.05, want - along)); if (ok && v > (near ? 0.4 : m.pushed && m.passed ? 1 : 2)) star = last ? back : null; if (past || m.face === 'back' && v > 0.15 && last) star = back; if (m.woke || last && parked(D.x, D.y) && v < 0.3) star = null;
  return f.look9 = { t, a: D.a, v, last, goal, hit, ok, cross, stop, on, past, star, far: hit ? hit.t * v : ok ? (last ? stop.d : gx * v / D.vx) : 60 };
}
// A camera (az, el, d, fov) that shows the ship at a certain place in the picture: sx, sy from −1 (left, bottom) to 1. Gives what flightCam.js wants: how far up and ahead of the ship to look.
function stand(o, sx, sy, asp) {
  const r = Math.PI / 180, t = Math.tan(o.fov * r / 2), X = sx * t * asp, Y = (sy - (asp < 1 ? 0.2 : 0)) * t, c = Math.cos(o.az * r), sa = Math.sin(o.az * r), se = Math.sin(o.el * r), ce = Math.cos(o.el * r), a = c + X * ce * sa, b = X * se, e = Y * ce * sa - se * sa, g = ce + Y * se, q = a * g - b * e, ahead = (-X * o.d * g + Y * o.d * b) / q, up = (-Y * o.d * a + X * o.d * e) / q;
  const k = asp < 1 ? 1.35 : 1; return { ...o, d: o.d / k, mix: 0, up, ahead, aheadUp: ahead };   // (on an upright screen rocketGame.js steps back by 1.35, and flightCam.js lifts the picture by 0.2)
}
const aimed = (D, q, by = 0.14) => q !== null && Math.abs(wrap(q - D.a)) < by;

export const meet = {
  name: 'space', quiet: true,
  enter(f) { const s = f.k.s; f.drift = meeting(s.r, s.v, s.t, { x: -145, y: -5, a: 1.75, dv: 50, acc: 0.7 }); f.m.junk = JUNK; f.m.passed = f.m.kept = f.m.hold = f.m.bumps = f.m.woke = f.m.time = f.m.through = 0; f.m.face = null; f.throttle = 0; put(f.k, f.drift, s.t); },
  resume(f) { f.ctl.fire = 0; f.look9 = null; f.rate9 = 1; put(f.k, f.drift, f.k.s.t); },
  // Time runs faster while there is nothing to do but to glide.
  pace(f) { const D = f.drift, w = outlook(f), idle = !f.m.woke && !D.push && !f.ctl.tilt && w.ok && w.v > 1.2 && (w.last ? D.x < -42 : w.goal.x - D.x > 9); return f.rate9 = clampN((f.rate9 ?? 1) + (idle ? 0.02 : -0.08), 1, 1.8); },
  // One step of the close-up world.
  fly(f, h) {
    const D = f.drift, m = f.m, s = f.k.s; if (f.ctl.tilt) m.face = null; const v = pace(D), w = m.face === 'star' || f.assist && !m.face ? outlook(f) : null, caught = w && w.star !== null && (m.face === 'star' || aimed(D, w.star, 0.35)) /* helper: let go near the star, and the nose settles on it */, want = m.face === 'back' ? (v > 0.05 ? Math.atan2(-D.vy, -D.vx) : D.a) : caught ? w.star : null, push = !m.woke && !f.over && (f.ctl.fire || f.ctl.push > 0);
    if (m.face === 'back' && push && v < 0.12) { D.vx = D.vy = 0; f.ctl.fire = 0; m.stopped = true; } else step(D, h, { push: push && !m.stopped, turn: f.ctl.tilt, want, assist: f.assist }); if (!push) m.stopped = false; if (D.push) { m.pushed = true; m.since = (m.since || 0) + h; m.lately = 1.3; } else m.lately = Math.max(0, (m.lately || 0) - h); if (m.face === 'star' && (!w || w.star === null || aimed(D, w.star, 0.03))) m.face = null; put(f.k, D, s.t + h);
  },
  tick(f, h) {
    const D = f.drift, m = f.m, v = pace(D), t = f.k.s.t - D.t0; if (f.over) return; m.time += h; m.fast = Math.max(m.fast || 0, v);
    for (const j of m.junk) { if (Math.abs(D.x - j.x) > 6) continue; const p = junkAt(j, t), hit = bump(D, p.x, p.y, HIT, 0, p.v); if (hit) f.leg.bang(f, hit, 'an old piece of junk'); } const hit = bump(D, 0, 0, SAT); if (hit) f.leg.bang(f, hit, 'the Kettle'); if (f.over) return;
    // Through a gap: the next one lights up. Whoever flies round a wall may do that, too. Knocked back out of a gap: it counts again.
    const g = GAPS[m.passed]; if (g && D.x > g.x) { m.passed++; m.since = 0; const good = Math.abs(D.y - g.y) < FREE + 1; if (good) m.through |= m.passed; if (m.passed > m.kept) { m.kept = m.passed; f.emit('gap', { i: m.passed - 1, good }); m.due = m.passed; } } else if (m.passed && D.x < GAPS[m.passed - 1].x - 5) m.passed--;
    if (m.due && D.x > GAPS[m.due - 1].x + 6.5) { m.due = 0; if (v < 5) f.save(true); }   // the checkpoint: only once the wall is behind, or every new try would start with the same bump
    if (m.woke) { m.woke += h; if (m.woke > 3.4) f.win({ clean: !m.bumps, ace: D.used < ACE && m.through === 3 }, { shout: 'It whistles!', wait: 2.2, tell: 'ar9sing', papers: { id: 'kettle', tell: 'ar9stamp' }, best: Math.round(D.used * 100) + '% fuel', stats: [['Fuel used', Math.round(D.used * 100) + '%'], ['Bumps', m.bumps || 'none'], ['Fastest', m.fast.toFixed(1) + ' m/s'], ['Time', `${Math.floor(Math.round(m.time) / 60)} min ${Math.round(m.time) % 60} s`]] }); return; }
    const still = parked(D.x, D.y) && v < SLOW; if (still) { m.hold += h; if (m.hold >= HOLD) { m.woke = 0.01; f.emit('woke'); } } else m.hold = Math.max(0, m.hold - h * 2);
    // The line turns green, the ghost floats into the frame: both can be heard.
    if ((m.n = (m.n || 0) + 1) % 10 === 0) { const w = outlook(f), green = w.ok && v > 0.8; if (green && !m.green && D.push) f.emit('green'); m.green = green; if (w.on && !m.inside && v > 0.4) f.emit('ghost'); m.inside = w.on; }
    if (D.push || v < 0.7) m.glide = 0; else if ((m.glide = (m.glide || 0) + h) > 3.2 && !m.asked && D.x < -105) { m.asked = true; f.emit('glide'); }
    if (D.fuel <= 0 && !still) { m.dry = (m.dry || 0) + h; if (m.dry > 2.5) f.lose('DRIFTING', 'The tank is empty, and you glide on and on. Every push costs fuel twice: once to get going, and once to stop. Slower is cheaper.', 0.8); }
    if (D.x > 75 || D.x < -215 || Math.abs(D.y) > 80) f.lose('DRIFTING', 'You glide away from it, and nothing out here will stop you. Turn round and push, before you get too far.', 0.8);
  },
  bang(f, v, what) { const m = f.m, t = f.k.s.t, same = t - (m.bumpT ?? -9) < 0.8; m.bumpT = t; if (v > HARD) { f.k.s.dead = 'bump'; f.k.emit('dead', 'bump'); f.lose('BUMPER CARS', `You hit ${what} at ${v.toFixed(1)} m/s. ${m.passed < GAPS.length ? 'A nose that points at the lamps is not enough: your old speed is still there. Push until the line is green.' : 'There are no brakes in space: turn round early, and push the other way.'}`, 1.2); } else if (!same) { m.bumps++; f.emit('bump', v); f.say('Bump! That was soft enough. But keep your distance.', 3); } },
  action(f) { const m = f.m, w = outlook(f), back = m.face === 'back' || w.last && w.stop && aimed(f.drift, w.stop.a, 0.3), still = parked(f.drift.x, f.drift.y) && w.v < 0.4; return m.woke ? null : { id: 'push', label: 'Push', sub: still ? 'parked: hands off!' : back && w.last ? w.on || w.past ? 'hold until you stop' : 'wait for the ghost' : back ? 'hold: slows you down' : 'hold: a short burst', hold: true, hot: still ? false : back && w.last ? w.on || w.past : !m.pushed && aimed(f.drift, w.star, 0.3), run: () => {} }; },
  extra(f) { const m = f.m, w = outlook(f); return m.woke || parked(f.drift.x, f.drift.y) && w.v < 0.4 ? null : m.face === 'back' ? { id: 'front', label: 'To the star', sub: 'it turns by itself', run: () => { m.face = 'star'; } } : { id: 'back', label: 'Turn round', sub: 'engine to the front', hot: w.last && w.v > 0.5 && (w.ok || w.past) && !aimed(f.drift, w.stop?.a ?? null, 0.4), run: () => { m.face = 'back'; } }; },
  note(f) {
    const m = f.m, D = f.drift, w = outlook(f), v = w.v, turned = v > 0.8 && Math.abs(wrap(Math.atan2(D.vy, D.vx) - D.a)) > 0.45, back = w.stop && aimed(D, w.stop.a, 0.35); if (m.woke) return 'Its lamp is on again, and it whistles!'; if (D.fuel <= 0) return 'The tank is empty…';
    if (parked(D.x, D.y) && v < SLOW) return 'Parked! Hold still: your radio is knocking at its door.';
    if (!m.pushed) return aimed(D, w.star, 0.2) ? 'Now hold {act}! The dashed line shows where you will glide.' : 'Old junk floats in the way, and rings of lamps mark the gaps. Turn the nose to the star with {left} and {right}.';
    if (v > 6) return `${v.toFixed(0)} m/s is a lot. You pay for speed twice: once to get it, and once to lose it.`; if (closing(D) < -0.4 && D.x < -20) return 'You are gliding away from it. Turn the nose to the star and push.';
    if (w.last && w.past) return back ? 'The ghost is past the frame: push now, as long as you can!' : 'The ghost is past the frame already! Turn round with {act2} and push.';
    if (w.last && w.ok && v > 0.4) return back ? w.on ? 'Now! Hold {act} until you stand still.' : 'Wait… The ghost ship shows where you would stop. Push when it floats in the lit frame.' : 'There is no brake pedal out here. Turn round with {act2}: then the engine can stop you.';
    if (v < 0.4 && !m.lately) return w.last ? 'You stand still, but not in the frame yet. Nose to the star, and a tiny push!' : 'You are almost standing still. Nose to the star, and push!';
    if (w.ok) return m.lately ? 'Green! The line leads through the lamps. Let go when you are fast enough.' : 'Engine off, and still you glide: nothing out here slows you down. The line is green, so just wait.';
    if (m.lately) return 'The line swings toward your nose. Push until it is green!'; return m.passed && turned && !m.since ? 'See? The nose turns, but the line does not: your old speed stays with you. Only a push moves the line.' : m.passed ? 'The next gap is somewhere else! Turn the nose to the star, then push until the line is green.' : 'The line must lead through the lamps. Turn the nose to the star, and push until it is green.';
  },
  show(f) {
    const D = f.drift, m = f.m, d = dist(D), w = outlook(f), v = w.v, need = w.stop?.d || 0, G = '#7cbf63', still = parked(D.x, D.y) && v < SLOW, left = Math.round(ACE * 100);
    return { chart: 'path', map: { kind: 'near', bay: BAY, gaps: GAPS, free: FREE, look: w, name: 'Park here' }, card: false, dial: true, guide: w.star === null ? null : 90 - w.star / D2R,
      inst: [['Distance', d < 99.5 ? d.toFixed(0) + ' m' : m0(d) + ' m', 'to the Kettle'], ['Glide speed', v.toFixed(1) + ' m/s', v > 0.3 ? `you stop in ${Math.max(1, Math.round(need))} m` : 'standing still'], ['Fuel', Math.round(D.fuel * 100) + '%', D.used < ACE ? `gold: use less than ${left}%` : 'left in the tank']],
      gauges: [still || m.hold > 0 || m.woke ? { label: 'Hold still', v: m.woke ? 1 : m.hold / HOLD, zones: [[0, 1, G]], text: m.woke ? 'Awake!' : `${Math.ceil(HOLD - m.hold)} s`, sub: 'wake-up call' } : { label: 'Glide speed', v: v / 8, zones: [[0, 0.125, G], [0.125, 0.45, '#b9d98a'], [0.45, 0.7, '#f0c24a'], [0.7, 1, '#d9483b']], text: v.toFixed(1) + ' m/s', sub: v > 0.3 ? `stops in ${Math.max(1, Math.round(need))} m` : 'standing still', warn: w.past }] };
  },
  other: f => spot(f.drift, f.k.s.t, 0, 0),
  // From the side and a little from behind. The ship stands on the side away from its next goal, clear of the note and the chart, and the goal has the room in
  // the middle. An upright screen is narrow: there it looks more along the way.
  shot(f, _, W = innerWidth, H = innerHeight) {
    const D = f.drift, tall = H > W, last = f.m.passed >= GAPS.length, g = last ? BAY : GAPS[f.m.passed], gx = clampN(g.x - D.x, 0, 50), gy = clampN((g.y - D.y) / 20, -1, 1), n = clampN(Math.hypot(gx, g.y - D.y) / 36, 0, 1);
    if (f.m.woke) return tall ? { az: -48, el: 16, d: 27, mix: 0.55, up: -1.5, ahead: 0, fov: 50, tau: 2.4 } : { az: 24, el: 24, d: 24, mix: 0.62, up: 0.4, ahead: 0, fov: 46, tau: 2.4 };
    return tall ? stand({ az: -50 - n * 25, el: 9, d: 36 + n * 14, fov: 52, tau: 1.5 }, -0.12 - n * 0.36 - (last ? (1 - n) * 0.24 : 0), (last ? -0.18 : -0.1) - gy * (gy > 0 ? 0.32 : 0.42), W / H) : stand({ az: -26 - n * 27, el: 8, d: (30 + n * 13) * (H < 520 ? 1.12 + n * 0.22 : 1), fov: 50, tau: 1.5 }, -0.16 - n * 0.34, (H < 520 ? (last ? -0.1 : 0) : -0.1) - gy * (H < 520 ? 0.3 : 0.38), W / H);   // (a phone held sideways: cards above and below, so everything stands closer together)
  },
  tags(f, game) {
    const s = game.set; if (!s?.sat?.visible) return []; const m = f.m, w = outlook(f), out = [{ id: 'sat', p: s.sat.position, text: m.woke ? 'Awake again!' : 'The Kettle', lift: 4, minor: !m.woke }]; if (m.woke) return out; if (!w.last && (innerHeight > innerWidth || innerHeight < 520)) out.length = 0;
    if (!w.last) out.unshift({ id: 'gap', p: s.rings[m.passed].g.position, text: w.ok ? 'Right through!' : 'Through here', lift: 7.6, edge: true }); if (w.hit && w.v > 0.5) out.unshift({ id: 'hit', p: s.junk[m.junk.indexOf(w.hit.j)].position, text: `Bump in ${Math.max(1, Math.round(w.hit.t))} s`, lift: 3.6 });
    if (w.last && w.stop && w.v > 0.5) out.unshift({ id: 'ghost', p: s.ghost.position, text: w.on ? 'You would stop here' : w.past ? 'Too far!' : 'You would stop here', lift: 3 }); return out;
  },
  // Test pilot: nose to the star, push until the line is green, glide. In the last part it turns round and pushes when the ghost stands in the frame.
  auto(f) {
    const D = f.drift, m = f.m, w = outlook(f); f.ctl.tilt = 0; f.ctl.fire = 0; if (m.woke) return; if (m.plan === 'brake' && w.v > 0.12) { m.face = 'back'; f.ctl.fire = aimed(D, w.stop?.a ?? null, 0.12) ? 1 : 0; return; } m.plan = null;
    if (w.last && w.v > 0.5 && (w.ok || w.past)) { m.face = 'back'; if (aimed(D, w.stop.a, 0.12) && (w.past || w.on && w.stop.x > BAY.x - 1.5)) m.plan = 'brake'; return; }
    if (m.go && w.ok && w.v >= (w.last && D.x > -33 ? 0.8 : 2.8)) m.go = false; if (w.star !== null) { m.face = aimed(D, w.star, 0.04) ? null : 'star'; if (aimed(D, w.star, 0.1)) { m.go = true; } } if (m.go && (w.star === null || aimed(D, w.star, 0.15))) f.ctl.fire = w.ok && w.v > 2.8 ? 0 : 1;
  },
};
