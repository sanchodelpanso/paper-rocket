// Missions 4 to 7: up through the air and back. One leg, set up by the mission (def.up).
import { PARTS, clampN, m0, D2R, dot } from '../flight.js';
import { CHUTES } from '../../sim/rocket.js';
import { breeze } from '../../sim/launchSite.js';
import { AIR } from '../../sim/size.js';
import { SPACE } from '../../sim/orbit.js';

const solid = k => k.engine && PARTS[k.engine.id].engine.kind === 'solid';
const falling = k => k.vUp < -1 && !k.s.on && !k.s.clamp && (k.s.starts > 0 || !k.canPush);
const MAX = CHUTES.single.max, LOW = 320, LAG = 0.8;   // the parachute's highest speed, and the height (m) from which on it is time
export const noChute = k => !k.s.parts.some(p => PARTS[p.id].chute);
const HARD = k => noChute(k) ? 'There was no parachute on board to slow it down.' : 'Open the parachute before the ground arrives.';

// Ingrid's blanket on the meadow beside the pad (Mission 4): metres east and south of it, and how far it reaches.
export const BLANKET = { x: -40, z: 2, r: 8 };
// Where the rocket would come down if its parachute opened now: the wind carries it all the way, and near the ground the breeze round the buildings does, too.
export function landing(f) {
  const p = f.local, wind = f.def.wind || (() => 0), track = [[p.x, p.z, p.h]]; let { x, z } = p, h = p.h, left = f.k.agl, v = f.k.s.chute ? Math.max(6, f.k.speed) : f.k.speed, a = 0, b = 0; if (f.k.s.landed) return { x, z, track };
  for (let i = 0; i < 900 && left > 0; i++) { const dt = h > 52 && h - v * 0.15 < 52 ? Math.max(1e-3, (h - 52) / v + 1e-3) : 0.15 /* a step ends where the breeze begins, or the cross hops */, to = h < 52 ? breeze(x, z) : [0, 0]; a += (to[0] - a) * dt / LAG; b += (to[1] - b) * dt / LAG; x += (wind(h) + a) * dt; z += b * dt; v += (6.2 - v) * (1 - Math.exp(-dt / 0.75)); h -= v * dt; left -= v * dt; if (i % 10 === 9) track.push([x, z, h]); if (left < 0) { const over = Math.min(dt, -left / v); x -= (wind(h) + a) * over; z -= b * over; } }   /* it stops on the ground, not a step below it: or the cross hops */ track.push([x, z, h - left]); return { x, z, track };
}
// What the hand sees and does in Mission 4: the cross on the ground, a few times a second.
export const crossOf = f => { const m = f.m; if (f.crossT !== undefined && Math.abs(f.k.s.t - f.crossT) < 0.05) return f.cross; f.crossT = f.k.s.t; const c = landing(f); c.off = Math.hypot(c.x - BLANKET.x, c.z - BLANKET.z); c.on = c.off < BLANKET.r; return f.cross = c; };

export const up = {
  name: 'pad',
  enter(f) { f.m.stageAt = null; f.m.dryAt = null; f.m.hits = 0; f.m.hitT = -9; f.m.low = 0; f.def.up.enter?.(f); },
  shot(f, G) { return f.def.up.shot?.(f, G) || null; },
  pace(f) { const s = f.k.s, own = f.def.up.paceOf?.(f); return own ? own : s.clamp || s.landed ? 1 : s.on && f.k.alt < SPACE + 100 ? f.def.up.pace || 0.9 : s.chute && f.k.agl > 25 ? f.k.agl > 60 ? 4 : 2 : falling(f.k) && !s.chute ? 1.1 : 1; },
  tick(f, h) {
    const k = f.k, s = k.s, u = f.def.up, m = f.m; u.side?.(f, h); if (f.over) { if (f.over === 'done') u.after?.(f, h); return; } if (s.clamp) return; m.vMax = Math.max(m.vMax || 0, k.speed); m.m0 ??= k.W.m;
    // helper: hold the lean the player left, and light the next stage by itself
    if (m.stageAt && !s.on && !s.starts && s.t - m.stageAt > 0.55) k.ignite();
    // storm clouds
    if (u.clouds && !s.landed && f.k.vUp > -1) {   // only on the way up: nobody can steer a parachute
      const p = f.local; for (const c of u.clouds) { const d = Math.hypot(p.x - c.x, (p.h - c.h) / 0.72, p.z); if (d < c.r + 2 && s.t - m.hitT > 3) { m.hitT = s.t; m.hits++; f.emit('zap', c); f.say('Zap! The storm cloud gave you a shake. Steer around the next one.', 3); s.w[2] += (Math.random() - 0.5) * 0.7; } } }
    const lean = Math.abs(k.tilt); if (k.vUp > 0 && k.alt < 750 * AIR && s.starts && !s.touch && !s.drogue && !s.chute && lean > 82 && s.t - m.lift > 1) return f.lose(...(u.flip || ['CARTWHEEL', 'The nose swung round and the rocket tumbled. Fins at the bottom act like the feathers of an arrow: they keep the point in front.']), 1.4);
    if (u.finish?.(f, h)) return;
    if (s.landed) { const t = s.touch, ok = t.down < 9; if (!ok) return f.lose('SPLAT', `It hit the ground at ${m0(t.down * 3.6)} km/h. ${HARD(k)}`, 0.8); m.rest = (m.rest || 0) + h; if (m.rest > 0.6) u.score(f); return; }
    if (s.touch && s.touch.down > 14) return f.lose('SPLAT', s.chute ? 'The parachute had no time to fill. Open it a little higher.' : `It hit the ground at ${m0(s.touch.down * 3.6)} km/h. ${HARD(k)}`, 0.8);
    if (s.chute?.torn && s.chute.t > 2.4) return f.lose('SHREDDED', `The parachute opened at ${m0(m.chuteV * 3.6)} km/h and the air tore it to ribbons. Wait until the speed needle is green.`, 0.6);
  },
  event(f, type, d) {
    const m = f.m, k = f.k; if (type === 'burnout') { m.dryAt = k.s.t; if (d.stage === k.s.parts.length) m.empty = true; } if (type === 'stage') { m.stageAt = k.s.t; m.left = d.left; m.late = m.dryAt ? k.s.t - m.dryAt : 0; m.dryAt = null; if (d.left > 0.05) f.lose('LITTERBUG', `Stage 1 still had ${Math.round(d.left * 100)}% of its fuel. That was good push, thrown away. Wait until it runs dry.`, 2.2); } if (type === 'chute') { m.chuteV = d.speed; m.chuteH = k.alt; }
    f.def.up.event?.(f, type, d);
  },
  lost(f, why) { if (why === 'crumple' && f.k.flank > 0.35) return f.def.up.flip || ['CARTWHEEL', 'The nose swung across the wind and the air broke the rocket. Fins and small corrections keep the point in front.', 1.2]; return null; },
  action(f) {
    const k = f.k, s = k.s, u = f.def.up; if (s.landed) return null; if (s.clamp) return s.on ? { id: 'wait', label: 'Fire!', off: true } : { id: 'go', label: 'Ignition!', sub: 'three, two, one', hot: true, run: () => f.launch() };
    if (k.low.length < s.parts.length) { const dry = k.stageProp <= 0; return { id: 'stage', label: dry ? 'Stage!' : 'Stage', sub: dry ? 'stage 1 is empty' : `stage 1: ${Math.round(k.stageProp / k.stageCap * 100)}% left`, hot: dry, run: () => k.stage() }; }
    const more = u.action?.(f); if (more) return more;
    if (u.cross && falling(k) && !s.chute && !noChute(k)) { const c = crossOf(f), ok = k.speed < MAX || k.q < 60; return { id: 'chute', label: 'Parachute', sub: !ok ? 'too fast!' : k.agl < 120 ? 'now!' : c.on ? 'the cross is on the blanket!' : c.x < BLANKET.x ? 'wait for the cross' : 'quickly!', hot: ok && (c.on || c.x > BLANKET.x || k.agl < 120), run: () => k.open('single') }; }
    if (falling(k) && !s.chute && k.s.parts.some(p => PARTS[p.id].chute)) { const ok = k.speed < MAX || k.q < 60; return { id: 'chute', label: 'Parachute', sub: !ok ? 'too fast!' : k.agl < LOW ? 'now it is safe' : 'too early: wait', hot: ok && k.agl < LOW, run: () => k.open('single') }; }
    if (s.on && solid(k)) return { id: 'none', label: 'No off-switch', sub: 'solid fuel burns to the end', off: true, why: 'Solid fuel burns until it is gone. That is why you plan before you light it.' };
    if (!solid(k) && s.on) return { id: 'cut', label: 'Engine off', sub: f.path ? `top would be ${m0(f.path.apex)} m` : '', hot: u.cut?.(f), run: () => k.cutoff() };
    if (!solid(k) && !s.on && k.vUp > 0 && k.stageProp > 0 && s.starts && !s.touch && !s.drogue && !s.chute) return { id: 'relight', label: 'Engine on', sub: 'light it again', run: () => k.ignite() };
    return null;
  },
  note(f) { const n = f.def.up.note(f); return n; },
  show(f) { const k = f.k, s = k.s, u = f.def.up; return { chart: 'path', dial: !s.landed && !s.chute, guide: s.clamp ? null : 0, push: !!u.push && k.alt < 900 * AIR && !s.chute, thr: !solid(k) && !s.landed && k.engine, chute: falling(k) && k.low.length === s.parts.length && s.parts.some(p => PARTS[p.id].chute) ? { v: s.chute ? 0 : k.speed, max: MAX, open: !!s.chute, early: k.agl >= LOW } : null, marks: u.marks, g: u.g }; },
  // Test pilot: lean toward a point ahead (def.up.way), ease off in thick air, act when it is time.
  auto(f, h) {
    const k = f.k, s = k.s, u = f.def.up, a = f.action; f.ctl.tilt = 0; if (s.clamp) { if (a && !a.off) f.act(); return; }
    if (k.vUp > 5 && u.way) { const p = f.local, g = u.way(p), to = Math.atan2(g[0] - p.x, Math.max(40, g[1] - p.h)) / D2R, going = Math.atan2(dot(k.va, k.fwd), k.vUp) / D2R, want = clampN(to * 3 - going * 0.5, -28, 28), e = want - s.hold; f.ctl.tilt = Math.abs(e) > 1.2 ? Math.sign(e) : 0; }
    u.auto?.(f, h); if (!a || a.off) return; if (a.id === 'stage' && k.stageProp <= 0 && s.t - (f.m.dryAt || s.t) > 0.25) f.act(); if (a.id === 'chute' && k.speed < MAX - 2 && (f.openAt || !u.cross ? k.agl < (f.openAt ?? 230) : crossOf(f).x > BLANKET.x - 3 || k.agl < 110)) f.act();
  },
};
