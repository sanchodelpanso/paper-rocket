// Guidance: which way to lean on the way to orbit, and where the path leads if the engine stops now. The tilt dial's guide
// needle, the dashed path and the test pilot all use this.
import { GM_EARTH, LOW_ORBIT, SPACE, gravity, bulge, elements } from './orbit.js';
import { R, clamp } from './planet.js';
import { AIR } from './size.js';
import { PARTS } from './parts.js';
import { density, spin, D2R } from './rocket.js';
import { dot, len, mad, sub, unit, cross } from './vec.js';

// Where it would coast to with the engine off now, air drag included. Stops at the ground, or a while after the top.
// Returns { apex, apexT (seconds from now), apexR, pts: [[x, y, z]…] in the space frame, ts: when it gets there (s), hit: seconds until the ground or null, low }
export function coast(k, { dur = 120, dt = 0.4, past = false } = {}) {
  let r = [...k.s.r], v = [...k.s.v], t = 0; const pts = [r], ts = [0], a = [0, 0, 0], cd = 0.5 * Math.PI * 0.3 / k.W.m; let apex = -1, apexT = 0, apexR = r, hit = null, down = 0;
  while (t < dur) {
    const alt = len(r) - R, h = alt < SPACE ? dt * 0.5 : dt * 1.5, rho = density(alt); bulge(r, gravity(r, k.s.t + t, a)); if (rho > 0) { const w = sub(v, spin(r)), l = len(w) * rho * cd; a[0] -= w[0] * l; a[1] -= w[1] * l; a[2] -= w[2] * l; }
    v = mad(v, a, h); r = mad(r, v, h); t += h; pts.push(r); ts.push(t); const al = len(r) - R; if (al > apex) { apex = al; apexT = t; apexR = r; down = 0; } else if (++down > 2 && !past) break; if (al < 0) { hit = t; break; }
  }
  return { apex, apexT, apexR, pts, ts, hit };
}

// The lean (degrees from straight up, toward downrange) that leads to a round orbit at height H.
//   G: { kick: height where the turn starts, k: how gently, top: how far while the first stage burns, H }
export function climbTilt(k, G = {}) {
  const { kick = 40, soft = 160 * AIR, top = 92, H = LOW_ORBIT, first = true } = G, h = k.alt; if (h < kick) return 0; const open = Math.min(86, top * (1 - Math.exp(-(h - kick) / soft)));
  if (first) return open;
  const e = k.engine && PARTS[k.engine.id].engine, a = e ? Math.max(2, (e.F - k.pa * e.ae) / k.W.m) : 10, u = k.up, vh = len(sub(k.s.v, [u[0] * k.vUp, u[1] * k.vUp, u[2] * k.vUp])), g = Math.max(0.2, GM_EARTH / (k.rl * k.rl) - vh * vh / k.rl), c = 0.5, vs = h < H ? Math.sqrt(2 * c * g * (H - h)) : -(h - H) * 0.05;
  return Math.acos(clamp(((1 - c) * g + (vs - k.vUp) / 1.6) / a, h > H * 0.8 ? -0.35 : 0.06, 0.96)) / D2R;
}

// Speed of a round orbit at this height.
export const circular = r => Math.sqrt(GM_EARTH / r);

// The test pilot for climbs to orbit: also what "show me" does in the game. Returns what it is doing.
//   P: { st, G, H }. Call every step before k.step.
export function flyToOrbit(k, P) {
  const s = k.s, G = P.G || {}, H = P.H || LOW_ORBIT; P.st ??= 'up'; k.ctl.tilt = 0;
  if (k.boost && k.boost.prop <= 0) k.stage();
  if (s.dry && s.t - s.dry > 0.35 && k.low.length < s.parts.length && P.st === 'up') { k.stage(); P.second = true; P.stageT = s.t; }
  if (P.second && !s.on && !s.starts && P.st === 'up' && s.t - P.stageT > 0.6) k.ignite();
  if (k.alt > 850 * AIR && k.has('fairing')) k.openFairing();
  const want = climbTilt(k, { ...G, H, first: !P.second });
  if (P.st === 'up') { s.mode = 'tilt'; s.hold += clamp((want - s.hold) * 4, -32, 32) / 120 * (P.dt ? P.dt * 120 : 1); k.ctl.throttle = 1; if (P.second && s.on) { const el = elements(s.r, s.v); if (el.rp > R + SPACE && el.ra - R > H - 120) { k.cutoff(); P.st = 'done'; } else if ((P.n = (P.n || 0) + 1) % 12 === 0 && k.alt > 500 * AIR) { const c = coast(k); if (c.apex > H + 5) { k.cutoff(); P.st = 'coast'; } } } }
  else if (P.st === 'coast') { s.mode = k.alt < SPACE ? 'pro' : 'side'; const el = elements(s.r, s.v), a = PARTS[k.engine.id].engine.F / k.W.m, need = (circular(R + H) - len(s.v)) / a / 2; if (el.toAp < Math.max(0.3, need) || el.toAp > el.T / 2) { k.ignite(); P.st = 'round'; } }
  else if (P.st === 'round') { s.mode = 'tilt'; const el = elements(s.r, s.v), vc = circular(k.rl); s.hold = 90 - clamp(-k.vUp * 2.4, -40, 40); k.ctl.throttle = vc - len(s.v) < 12 ? 0.3 : 1; if (len(s.v) >= vc - 0.4 || el.ra - el.rp < 24) { k.cutoff(); P.st = 'done'; } }
  return P.st;
}
