// What stands beside the path of two flights: the golden hoop at the edge of space (Mission 5), and Ingrid's twin rocket (Mission 6).
// Both are drawn by view/skySet.js from the same numbers.
import { Rocket } from '../../sim/rocket.js';
import { BUILDS, PARTS } from '../../sim/parts.js';
import { standing } from '../../sim/launchSite.js';
import { len, unit } from '../../sim/vec.js';
import { AIR } from '../../sim/size.js';
import { SPACE } from '../../sim/orbit.js';

// ---------- Mission 5 ----------
export const HOOP = { x: 230, z: 0, h: SPACE + 100, r: 38 }, OVER = 135 * AIR;   // metres downrange of the pad and above the sea · OVER: so much higher the top may be
// Where the path leads that the rocket follows if nothing pushes any more: does it go through the hoop? dx: how much farther to the right it has to go. low: its top lies under the hoop.
export function aimOf(f) {
  if (f.aimP === f.path && f.aimed) return f.aimed; const p = f.path, out = { ok: false, low: true, high: false, near: false, dx: HOOP.x, dz: 0, pts: [] }; f.aimP = p; f.aimed = out; if (!p?.pts || f.k.vUp < 0) return out;
  const t = f.k.s.t; let was = null, top = null; for (let i = 0; i < p.pts.length; i++) { const q = f.spot(p.pts[i], t + p.ts[i]); if (was && q.h < was.h) break; out.pts.push(q); if (was && was.h < HOOP.h && q.h >= HOOP.h) { const a = (HOOP.h - was.h) / (q.h - was.h); top = { x: was.x + (q.x - was.x) * a, z: was.z + (q.z - was.z) * a }; } was = q; }
  const at = top || was; if (!at) return out; out.low = !top; out.dx = HOOP.x - at.x; out.dz = HOOP.z - at.z; out.high = p.apex > HOOP.h + OVER; out.near = p.apex > HOOP.h; out.ok = !!top && Math.hypot(out.dx, out.dz) < HOOP.r * 0.8 && !out.high; return out;
}

// ---------- Mission 6 ----------
// The same rocket, with the same fuel: but when her lower tank is empty, Ingrid lets the fuel of the upper one run down into it and keeps everything on board. x: metres to the right of the pad.
const SIDE = 21, STACK = BUILDS.m6.stack;
export function twinFor(f) { const k = new Rocket(STACK, { qMax: BUILDS.m6.qMax, assist: true }), d = unit(f.place(SIDE, 7, 0)); k.pad(d, standing(d) + 0.3, f.def.bearing ?? 90, f.k.s.t); return k; }
export function twinStep(f, h) {
  const t = f.twin, k = f.k; if (!t || t.s.landed || t.s.dead) return; if (!t.s.on && !t.s.starts && k.s.on) t.ignite(); t.ctl.throttle = t.q > t.s.qMax * 0.85 ? 0.5 : f.m.staged ? 1 : f.throttle; const e = (f.m.staged ? 0 : k.s.hold) - t.s.hold; t.ctl.tilt = Math.abs(e) > 0.6 ? Math.sign(e) * Math.min(1, Math.abs(e) / 3) : 0;
  const low = t.tanks[0], high = t.s.parts.filter(p => PARTS[p.id].prop && p !== low && p.prop > 0)[0]; if (t.s.on && low && low.prop < 6 && high) { t.keep(() => { low.prop += high.prop; high.prop = 0; }); }
  if (t.s.starts && !t.s.on && t.vUp < -4) { if (!t.s.chute && t.agl < 230 && t.speed < 40) t.open('single'); } t.step(h); f.m.gap = f.over ? f.m.gap : k.alt - t.alt; f.m.away = len([k.s.r[0] - t.s.r[0], k.s.r[1] - t.s.r[1], k.s.r[2] - t.s.r[2]]);
}
