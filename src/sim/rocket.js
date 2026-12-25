// A rocket as a rigid body in the inertial Earth-centred frame ("space" in celestial.js), in double precision: thrust,
// real gravity of Earth and Moon, air that turns with the Earth, fins, steering, stages, fairing, parachutes, heat, legs.
// Body axes: y toward the nose, z toward the usual camera side, x downrange. All state lives in this.s (plain data), so a
// checkpoint is a copy of it.
import { OMEGA, GM_EARTH, MOON, moonSpace, spaceOfWorld, worldOfSpace } from './celestial.js';
import { R, WATER, heightDir, clamp, smooth } from './planet.js';
import { AIR } from './size.js';
import { PARTS, makeStack, layout, weigh, lowest, hasNext, finY, covered, pointed } from './parts.js';
import { standing } from './launchSite.js';
import { gravity, bulge, rk4, stepAt, elements, density, SPACE, GM_MOON } from './orbit.js';
import { moonState, toMoon, ofMoon, moonHeight, RM } from './moon.js';
import { add, sub, mul, mad, dot, cross, len, unit, flat, qMul, qRot, qInv, qNorm, qBasis, qAxis, turnAbout } from './vec.js';

export const D2R = Math.PI / 180, G0 = 9.81, AIR_P = 101325;
export { density, SPACE };   // the air: orbit.js
// Parachutes: area × drag (m²), fastest safe opening (m/s), seconds to fill.
export const CHUTES = { single: { cda: 210, max: 42, t: 1.6, n: 1 }, small: { cda: 34, max: 95, t: 0.9, n: 1 }, main: { cda: 260, max: 40, t: 2.2, n: 3 } };
// What bare glass or foil stands (Pa): in the thick air, and above it.
export const BARE = { low: 400, high: 2600 * AIR };
const NORTH = [0, 0, 1];
export const spin = r => cross([0, 0, OMEGA], r);   // how fast the ground and the air move at r

export class Rocket {
  constructor(ids, { fill = {}, qMax = 2600 * AIR, assist = true, tune = {} } = {}) {
    const { parts } = makeStack(ids, fill); this.tune = tune; this.listeners = [];
    this.s = { t: 0, r: [R + 5, 0, 0], v: [0, 0, 0], q: [0, 0, 0, 1], w: [0, 0, 0], n: [0, 0, 1], parts, qMax, assist, fuel0: 0,
      on: false, thr: 0, burnT: 0, starts: 0, clamp: true, mode: 'tilt', hold: 0, yaw: 0, chute: null, legs: 0, legsTo: 0, hull: 1, heat: 0, landed: null, dead: null, touch: null, still: 0, drogue: 0, stages: 0,
      maxQ: 0, maxG: 0, apex: 0, dry: 0, body: 'earth', hot: 0, gE: 1, broken: false, sun: 1 };
    this.debris = []; this.ctl = { tilt: 0, side: 0, throttle: 1 }; this.point = null; this.gE = 1; this.glow = this.flame = this.flux = this.thrust = this.boostF = this.contact = 0; this.refresh();
  }
  on(fn) { this.listeners.push(fn); return this; }
  emit(type, d) { for (const f of this.listeners) f(type, d); }
  save() { return JSON.parse(JSON.stringify(this.s)); }
  load(s) { this.s = JSON.parse(JSON.stringify(s)); this.debris = []; this.hop = 0; this.refresh(); this.derive(); }

  // ---------- What the stack is now ----------
  refresh() { const s = this.s; this.W = weigh(s.parts); this.low = lowest(s.parts); this.engine = this.low.find(p => PARTS[p.id].engine && !PARTS[p.id].side) || null; this.boost = this.low.find(p => p.id === 'booster') || null; this.has = id => s.parts.some(p => p.id === id);
    const e = this.engine, kind = e && PARTS[e.id].engine.kind; this.tanks = !e ? [] : kind === 'liquid' ? this.low.filter(p => p.cap && !PARTS[p.id].side && !['solid', 'ion'].includes(PARTS[p.id].engine?.kind)) : [e];   // what the main engine drinks from: a solid motor only burns itself
    this.pointy = pointed(this.s.parts); this.roast = !!e && !PARTS[e.id].rcs && this.low.slice(0, this.low.indexOf(e)).some(p => !PARTS[p.id].side);   // its flame would hit something
    this.bare = s.parts.find((p, i) => (p.id === 'glasssat' || p.id === 'lander') && !covered(s.parts, i)) || null; }   // delicate cargo with no shells round it
  get stageProp() { return this.tanks.reduce((a, p) => a + p.prop, 0); }
  get stageCap() { return this.tanks.reduce((a, p) => a + p.cap, 0); }
  get canPush() { return !!this.engine && this.stageProp > 0; }
  get fuel() { let p = 0, c = 0; for (const x of this.s.parts) { p += x.prop; c += x.cap; } return c ? p / c : 0; }
  get up() { return unit(this.s.r); }
  get nose() { return qRot(this.s.q, [0, 1, 0]); }
  get base() { return mad(this.s.r, this.nose, -this.W.cm); }   // where the bottom of the stack is
  at(y) { return mad(this.s.r, this.nose, y - this.W.cm); }

  // ---------- Placing it ----------
  // On the pad: world direction of the pad, its height, and the bearing (degrees from north) it will lean toward.
  pad(dir, h, bearing, t) {
    const s = this.s; s.t = t; s.clamp = true; s.landed = null; this.padAt = { dir: [...dir], h, bearing }; s.padAt = this.padAt; this.hug(); const u = this.up, n0 = unit(flat(NORTH, u)), e = cross(NORTH, u), a = bearing * D2R, f = unit(add(mul(n0, Math.cos(a)), mul(unit(e), Math.sin(a))));
    s.n = cross(u, f); s.hold = 0; s.q = this.want(u); s.w = [0, 0, 0]; this.derive(); this.lift0 = len(s.r); return this;
  }
  hug() { const s = this.s, p = this.padAt || s.padAt, d = spaceOfWorld(p.dir, s.t); s.r = mul(d, R + p.h + this.W.cm); s.v = spin(s.r); }
  // In orbit: from inertial place and speed.
  orbit(r, v, t) { const s = this.s; s.t = t; s.r = [...r]; s.v = [...v]; s.clamp = false; s.n = unit(cross(r, v)); s.mode = 'pro'; s.q = this.want(unit(v)); s.w = [0, 0, 0]; this.derive(); return this; }
  // The attitude with the nose along d and the camera side facing the camera.
  want(d) { const z = unit(flat(mul(this.s.n, -1), d)); return qBasis(cross(d, z), d, z); }

  // ---------- Commands ----------
  ignite() {
    const s = this.s; if (s.on || !this.canPush || s.dead) return false;
    if (PARTS[this.engine.id].engine.kind === 'solid' && s.starts) return false;
    s.on = true; s.starts++; s.burnT = 0; s.thr = PARTS[this.engine.id].engine.kind === 'solid' ? 1 : 0.2; s.firstT ??= s.t; s.landed = null; s.still = 0; this.emit('ignite', this.engine.id); return true;
  }
  cutoff() { const s = this.s; if (!s.on || PARTS[this.engine.id].engine.kind === 'solid') return false; s.on = false; this.emit('cutoff'); return true; }
  drop(parts, push = 3, kind = 'stage', spinUp = 0.35) {
    const s = this.s, nose = this.nose, w = weigh(parts), c = this.at(w.cm), lift = cross(qRot(s.q, s.w), sub(c, s.r));
    this.debris.push({ kind, ids: parts.map(p => ({ id: p.id, y: p.y - w.cm })), m: w.m, r: c, v: add(mad(s.v, nose, -push), lift), q: [...s.q], w: [spinUp * (Math.random() - 0.3), 0, spinUp], t: 0, h: w.top - w.bottom, low: w.bottom - w.cm });
  }
  // Drop what is lowest: boosters first, then the stage under the decoupler.
  stage() {
    const s = this.s; if (s.dead) return null;
    if (this.boost) { const b = this.boost, side = qRot(s.q, [1, 0, 0]), left = this.boost.prop; s.parts = s.parts.filter(p => p !== b); for (const k of [1, -1]) { const w = weigh([{ ...b, n: 1, prop: 0, cap: 0 }]); this.debris.push({ kind: 'booster', side: k, ids: [{ id: 'booster', y: b.y - w.cm }], m: 120, r: mad(this.at(w.cm), side, k * 1.6), v: mad(s.v, side, k * 4.5), q: [...s.q], w: [0, 0, -k * 0.5], t: 0, h: 6.6, low: -3.3 }); } this.keep(() => {}); this.emit('boosters', { left }); return 'boosters'; }
    if (!hasNext(s.parts)) return null;
    const gone = this.low, left = this.stageProp / (this.stageCap || 1), dry = s.dry; this.drop(gone, 3.2); const nose = this.nose, y0 = Math.max(...gone.map(p => p.y + (PARTS[p.id].side ? 0 : PARTS[p.id].h)));
    this.keep(() => { s.parts = layout(s.parts.slice(gone.length)).parts; }, y0); s.v = mad(s.v, nose, 0.8); s.on = false; s.thr = 0; s.starts = 0; s.dry = 0; s.stages++; this.emit('stage', { left, dry }); return 'stage';
  }
  // Change the parts while every part that stays keeps its place in space. y0: where the new bottom was in the old stack.
  // hop: how far its middle (the balance point) moved along the nose by that. The camera takes it in slowly (rocketGame.js), or the picture jumps whenever a stage is dropped.
  keep(change, y0 = 0) { const s = this.s, b = this.at(y0), nose = this.nose, was = s.r; change(); this.refresh(); s.r = mad(b, nose, this.W.cm); this.hop = (this.hop || 0) + dot(sub(s.r, was), nose); }
  // Let go of everything under the part `id`: the service module before the way down, the empty stage under the lander.
  shed(id, push = 2.2) {
    const s = this.s, i = s.parts.findIndex(p => p.id === id); if (i <= 0 || s.dead) return false; const gone = s.parts.slice(0, i), y0 = s.parts[i].y; this.drop(gone, push, 'stage', 0.25);
    this.keep(() => { s.parts = layout(s.parts.slice(i)).parts; }, y0); s.on = false; s.thr = 0; s.starts = 0; s.dry = 0; s.stages++; this.emit('shed', id); return true;
  }
  openFairing() {
    const s = this.s, f = s.parts.find(p => p.id === 'fairing'); if (!f || s.dead) return false; const side = qRot(s.q, [0, 0, 1]);
    for (const k of [1, -1]) this.debris.push({ kind: k > 0 ? 'fairing_a' : 'fairing_b', side: k, ids: [{ id: 'fairing', y: -2.2 }], m: 35, r: mad(this.at(f.y + 2.2), side, k * 0.6), v: mad(mad(s.v, side, k * 5), this.nose, 1.5), q: [...s.q], w: [k * 1.5, 0, 0], t: 0, h: 4.4, low: -2.2 });
    this.keep(() => { s.parts = s.parts.filter(p => p !== f); layout(s.parts); }); this.emit('fairing', { alt: this.alt, q: this.q }); return true;
  }
  // Let the payload go: it becomes debris of its own (the view shows its panels opening).
  release(id = 'glasssat') { const s = this.s, k = s.parts.findIndex(p => p.id === id); if (k < 0) return false; const p = s.parts[k], w = weigh([p]); this.debris.push({ kind: 'payload', ids: [{ id, y: p.y - w.cm }], m: 150, r: this.at(w.cm), v: mad(s.v, this.nose, 1.6), q: [...s.q], w: [0, 0.25, 0], t: 0, h: 1.9, low: -1, keep: true }); this.keep(() => { s.parts = s.parts.filter(x => x !== p); }); this.emit('payload', { alt: this.alt }); return true; }
  open(kind) {
    const s = this.s, C = CHUTES[kind]; if (s.dead || (s.chute && s.chute.kind === kind) || s.chute?.torn) return false; if (!s.parts.some(p => PARTS[p.id].chute)) return false;
    const moon = s.body === 'moon'; s.on = false; s.chute = { kind, open: 0, t: 0, torn: false, flop: moon }; this.emit('chute', { kind, speed: this.speed, moon });
    if (!moon && this.speed > C.max && this.q > 60) { s.chute.torn = true; this.emit('torn', { kind, speed: this.speed }); } const n = s.parts.find(p => p.id === 'nose'); if (n) { this.debris.push({ kind: 'nose', ids: [{ id: 'nose', y: -1 }], m: 50, r: this.at(n.y + 1), v: mad(mad(s.v, this.nose, 7), qRot(s.q, [1, 0, 0]), 3), q: [...s.q], w: [1, 0, 2], t: 0, h: 2.4, low: -1 }); this.keep(() => { s.parts = s.parts.filter(p => p !== n); }); }
    return true;
  }
  legs(out = true) { const s = this.s; if (!this.has('lander')) return false; s.legsTo = out ? 1 : 0; this.emit('legs', out); return true; }

  // ---------- Where it is and how it moves ----------
  derive() {
    const s = this.s, r = len(s.r), u = mul(s.r, 1 / r); this.rl = r; this.alt = r - R; this.rho = density(this.alt); this.pa = AIR_P * this.rho / 1.225;
    const mp = moonSpace(s.t), md = len(sub(s.r, mp)); this.moonD = md; const was = s.body; s.body = md < MOON.hill * (was === 'moon' ? 1.58 : 1.41) ? 'moon' : 'earth'; if (was !== s.body) this.emit('body', s.body);
    if (md < 6000) { const M = this.M = moonState(s.t), rel = sub(s.r, M.p), q = toMoon(M, rel), d = unit(q); this.moonAlt = md - RM; this.mUp = unit(rel); this.mGround = moonHeight(d); this.mDir = d; this.mV = sub(sub(s.v, M.v), cross(M.w, rel)); this.mVi = sub(s.v, M.v); this.mRel = rel; } else { const M = md < 30000 ? moonState(s.t) : null; if (M) { this.M = M; this.mRel = sub(s.r, M.p); this.mVi = sub(s.v, M.v); this.mUp = unit(this.mRel); this.moonAlt = md - RM; } this.mGround = 0; }
    this.va = sub(s.v, spin(s.r)); this.air = this.wind ? sub(this.va, this.wind(this.alt, u)) : this.va; this.speed = len(this.va); this.q = 0.5 * this.rho * dot(this.air, this.air); this.vUp = dot(s.v, u);
    const near = s.body === 'moon' && md < 6000; this.vRel = near ? this.mV : this.va; this.vDown = near ? -dot(this.mV, this.mUp) : -this.vUp; this.vSide = near ? len(flat(this.mV, this.mUp)) : len(flat(this.va, u)); this.upNow = near || s.body === 'moon' ? this.mUp : u;
    // ground under the lowest point
    if (near) { this.ground = this.mGround; this.agl = this.moonAlt - this.mGround - this.W.cm; } else if (this.alt < 600) { const d = worldOfSpace(u, s.t), h = standing(d); this.wdir = d; this.ground = h; this.sea = h < WATER; this.agl = this.alt - Math.max(h, WATER) - this.W.cm; } else { this.agl = this.alt - this.W.cm; this.ground = 0; this.sea = false; }
    if (this.alt > s.apex && s.body === 'earth') s.apex = this.alt;
  }
  // The flight plane: forward is where we lean to (downrange).
  get fwd() { return unit(cross(this.s.n, this.upNow)); }
  get tilt() { const d = this.nose, u = this.upNow, f = this.fwd; return Math.atan2(dot(d, f), dot(d, u)) / D2R; }
  get orbitNow() { const s = this.s; return s.body === 'moon' ? elements(this.mRel, this.mVi, GM_MOON) : elements(s.r, s.v); }

  // Where the nose should point.
  aim() {
    const s = this.s, u = this.upNow, f = this.fwd, near = s.body === 'moon' && this.moonD < 6000, vel = s.body === 'moon' ? (near && this.moonAlt < 60 ? this.mV : this.mVi) : this.alt < SPACE ? this.va : s.v;
    switch (s.mode) {
      case 'pro': return len(vel) > 1 ? unit(vel) : u; case 'retro': return len(vel) > 0.4 ? mul(unit(vel), -1) : u; case 'out': return u; case 'in': return mul(u, -1); case 'side': return f; case 'back': return mul(f, -1);
      case 'target': return this.point ? unit(this.point) : null; case 'shield': return len(this.air) > 3 ? turnAbout(mul(unit(this.air), -1), s.n, (s.lean || 0) * D2R) : u;   // s.lean: how far off the ideal, degrees
      case 'free': return null; default: {
        const a = s.hold * D2R, y = s.yaw * D2R, d = unit(add(mul(add(mul(u, Math.cos(a)), mul(f, Math.sin(a))), Math.cos(y)), mul(s.n, Math.sin(y)))); this.guard = 0; if (!s.assist || this.q < 200 * AIR || this.vUp < 0) return d;
        const w = unit(this.va), c = clamp(dot(d, w), -1, 1), off = Math.acos(c), wide = Math.max(5, 13000 * AIR / this.q), most = (this.gust ? wide : Math.max(3, Math.min(this.safe ?? 90, wide))) * D2R; if (off <= most) return d; this.guard = 1; const k = unit(cross(w, d)); return qRot(qAxis(k, most), w);   // helper: in thick, fast air the nose may not turn across the wind
      }
    }
  }
  steer(dt) {
    const s = this.s, c = this.ctl; if (s.mode === 'shield') { s.lean = clamp((s.lean || 0) + c.tilt * 24 * dt, -70, 70); return; } if (c.tilt && s.mode !== 'tilt' && s.mode !== 'free') { s.mode = 'tilt'; s.hold = this.tilt; }
    if (s.mode === 'tilt') { const k = this.tune.tiltRate || 32; s.hold += c.tilt * k * dt; if (!c.tilt) s.hold += 0; if (s.hold > 190) s.hold -= 360; if (s.hold < -190) s.hold += 360; s.yaw = c.side ? clamp(s.yaw + c.side * 20 * dt, -40, 40) : s.yaw * (s.assist ? Math.exp(-dt * 1.2) : 1); }
  }

  // ---------- One step of the real thing ----------
  step(dt) {
    const s = this.s, W = this.W; this.derive(); if (s.clamp) { this.steer(dt); return this.padStep(dt); } if (s.landed && !s.on) { this.rest(dt); return; }
    this.steer(dt); const nose = this.nose, F = [0, 0, 0], T = [0, 0, 0], u = this.up, m = W.m; let felt = [0, 0, 0];   // F in space axes, T in body axes
    const push = this.burn(dt); if (push) felt = mad(felt, nose, push);
    // Air: drag along the wind, a sideways push at the nose, at the fins and on the flank.
    const V = len(this.air); if (this.rho > 1e-6 && V > 0.5 && !s.landed) {
      const q = this.q, w = mul(this.air, 1 / V), b = qRot(qInv(s.q), w), ca = b[1], side = Math.hypot(b[0], b[2]), pointy = this.pointy, A = Math.PI, len0 = W.top, capsule = s.parts.length === 1 && this.has('capsule');
      let cda = A * (ca > 0 ? (pointy ? 0.2 : 0.75) : 0.8) * Math.abs(ca) + side * side * len0 * 1.7; if (capsule) cda = 3.46 * (ca < 0 ? 1.35 : 0.9); felt = mad(felt, w, -q * cda);
      const sideDir = side > 1e-4 ? [b[0] / side, 0, b[2] / side] : [0, 0, 0], sa = side;
      if (capsule) { const k = q * 3.46 * 0.5 * sa * (ca < 0 ? 1 : 1); T[0] += sideDir[2] * k * 0.55 * 1; T[2] += -sideDir[0] * k * 0.55; T[0] -= s.w[0] * q * 0.9; T[2] -= s.w[2] * q * 0.9; }
      else {
        const N = (cn, y) => { const f = -q * cn * sa, lv = y - W.cm; felt = add(felt, qRot(s.q, mul(sideDir, f))); T[0] += lv * sideDir[2] * f; T[2] += -lv * sideDir[0] * f; };   // torque = lever (0, y, 0) × force
        N(5.2, W.top - 1.2); N(side * len0 * 0.9, len0 * 0.5 + W.bottom); for (const y of W.fins) N(17, y + 0.9);
        const damp = q * (W.fins.length ? 17 : 5) * W.cm * W.cm / Math.max(V, 8); T[0] -= s.w[0] * damp; T[2] -= s.w[2] * damp;
      }
      if (q > s.maxQ) s.maxQ = q;
    }
    // The small ribbon chute comes out by itself past the top, once there is air to pull it: it keeps the rocket upright and holds its speed down. Beto cuts it to the rocket's weight, or a heavy one would come down too fast for the big parachute.
    if (!s.drogue && this.has('chutepack') && !s.on && this.vUp < -4 && this.q > 12 && s.starts && !s.landed && this.low.length === s.parts.length) { s.drogue = 0.01; this.emit('drogue'); }
    if (s.drogue) { s.drogue = Math.min(1, s.drogue + dt / 1.2); if (V > 0.5 && !s.landed && !(s.chute && s.chute.open > 0.3)) { const w = mul(this.air, 1 / V), f = this.q * 8 * Math.max(1, W.m / 700) * s.drogue, b = qRot(qInv(s.q), w), lv = W.top - W.cm; felt = mad(felt, w, -f); T[0] += -lv * b[2] * f; T[2] += lv * b[0] * f; for (let i = 0; i < 3; i++) T[i] -= s.w[i] * W.It * 1.6 * s.drogue; } }
    // Parachute: pulls at the top, so the rest swings under it.
    const ch = s.chute; if (ch) { ch.t += dt; const C = CHUTES[ch.kind]; ch.open = clamp(ch.t / C.t, 0, 1) ** 2 * (ch.torn ? 0.02 : 1); if (V > 0.05 && !ch.flop && !s.landed) { const w = mul(this.air, 1 / V), f = Math.min(this.q * C.cda * ch.open, m * 60), b = qRot(qInv(s.q), w), lv = W.top - W.cm; felt = mad(felt, w, -f); T[0] += -lv * b[2] * f; T[2] += lv * b[0] * f; for (let i = 0; i < 3; i++) T[i] -= s.w[i] * W.It * 1.4 * ch.open; } }
    this.turnTo(dt, T, push, felt); this.touchDown(dt, F, T, m);
    // Weight is not felt; everything else is.
    this.gE += (len(add(felt, F)) / m / G0 - this.gE) * Math.min(1, dt * 9); if (this.gE > s.maxG && s.t - (s.firstT ?? s.t) > 0.5 && !s.landed && !this.contact) s.maxG = this.gE;
    const g = bulge(s.r, gravity(s.r, s.t)), a = add(g, mul(add(felt, F), 1 / m)); s.v = mad(s.v, a, dt); s.r = mad(s.r, s.v, dt); s.t += dt;
    const I = [W.It, W.Ia, W.It], Iw = [I[0] * s.w[0], I[1] * s.w[1], I[2] * s.w[2]], gy = cross(s.w, Iw); for (let i = 0; i < 3; i++) s.w[i] = clamp(s.w[i] + (T[i] - gy[i]) / I[i] * dt, -5, 5);
    const wl = len(s.w); if (wl > 1e-7) s.q = qNorm(qMul(s.q, qAxis(mul(s.w, 1 / wl), wl * dt)));
    this.harm(dt); this.moveDebris(dt); if (s.legs !== s.legsTo) s.legs = clamp(s.legs + Math.sign(s.legsTo - s.legs) * dt / 1.4, 0, 1);
    if (s.assist && s.body === 'earth' && !s.landed && this.alt > 120) { const h = cross(s.r, s.v), l = len(h) / this.rl; if (l > 60) { const n = unit(h); if (dot(n, s.n) > 0.5) s.n = unit(add(mul(s.n, 1 - dt * 0.4), mul(n, dt * 0.4))); } } else if (s.body === 'moon' && this.moonD < 5000 && len(this.mVi) > 12) { const n = unit(cross(this.mRel, this.mVi)); s.n = unit(add(mul(s.n, 1 - dt * 0.6), mul(dot(n, s.n) < 0 ? mul(n, -1) : n, dt * 0.6))); }
  }
  // Thrust now (N), and the fuel it takes.
  burn(dt) {
    const s = this.s; let F = 0; this.thrust = 0; this.flame = 0; this.boostF = 0;
    if (this.boost && s.starts && this.boost.prop > 0) { const e = PARTS.booster.engine, x = 1 - this.boost.prop / this.boost.cap, k = x < 0.75 ? 1 : 1 - (x - 0.75) * 1.6; F += this.boostF = Math.max(0, e.F * k * 2 - this.pa * e.ae * 2); this.boost.prop = Math.max(0, this.boost.prop - e.F * k * 2 / e.ve * dt); if (!this.boost.prop) this.emit('boostersEmpty'); }
    if (s.on && this.engine) {
      const e = PARTS[this.engine.id].engine, tanks = this.tanks, have = tanks.reduce((a, p) => a + p.prop, 0), cap = tanks.reduce((a, p) => a + p.cap, 0); let k; s.burnT += dt; if (this.roast && s.burnT > 0.6) { this.die('roast'); return F; }
      if (e.kind === 'solid') { const x = 1 - have / cap; k = Math.min(1, s.burnT / 0.25) * (x < 0.12 ? 0.9 + x * 0.8 : x < 0.55 ? 1 : 1 - (x - 0.55) * 1.15); } else if (e.kind === 'ion') k = s.sun > 0.5 ? 1 : 0;
      else { const want = clamp(this.ctl.throttle, this.tune.min ?? e.min, 1); s.thr += clamp(want - s.thr, -dt * 1.8, dt * 1.8); k = s.thr; }
      if (e.kind !== 'liquid') s.thr = k; const use = e.F * k / e.ve * dt; if (have <= use) { for (const p of tanks) p.prop = 0; s.on = false; s.thr = 0; s.dry = s.t; this.emit('burnout', { stage: this.low.length }); } else for (const p of tanks) p.prop -= use * p.prop / have;
      const f = Math.max(0, e.F * k - this.pa * e.ae * Math.min(1, k * 1.5)); this.thrust = f; this.flame = k; F += f;
    }
    if (F || dt) this.W = weigh(s.parts); return F;
  }
  // Turn toward the aim with whatever can turn us: the swivelling engine, the fins in the wind, the little jets.
  turnTo(dt, T, push) {
    const s = this.s, W = this.W, e = this.engine && PARTS[this.engine.id].engine, gim = e && s.on ? this.thrust * Math.sin(e.gimbal * D2R) * W.cm : 0, fin = W.fins.reduce((a, y) => a + Math.max(0, W.cm - y), 0) * this.q * 5.5 * 0.36;
    const twist = this.q * (5.2 * (W.top - 1.2 - W.cm) + W.fins.reduce((a, y) => a + 17 * (y + 0.9 - W.cm), 0));   // how hard the air turns the nose away from the wind (per radian across it)
    let jets = W.It * (s.parts.some(p => PARTS[p.id].rcs) ? 1.1 : this.has('capsule') ? 1.4 : s.stages ? 1.1 : s.starts ? 0.3 : 0.12); if (s.assist && s.stages && !this.gust) jets = Math.max(jets, twist * 0.3);   // helper: an upper stage has no fins, but its little jets win against the last thin air
    const most = gim + fin + jets; this.grip = most / W.It; this.safe = twist > 0 ? Math.asin(Math.min(1, 0.6 * most / twist)) / D2R : 90;   // safe: how far across the wind the steering can still hold it (degrees)
    if ((s.chute && s.chute.open > 0.02 && !s.chute.flop) || s.drogue) { return; } if (s.landed || this.contact) return;
    const d = this.aim(), wmax = (this.tune.turn || 40) * D2R; let wd;
    if (d) { const e2 = qMul(qInv(s.q), this.want(d)), k = e2[3] < 0 ? -2 : 2, er = [e2[0] * k, e2[1] * k, e2[2] * k], l = len(er), sp = Math.min(wmax, Math.sqrt(2 * Math.max(0.02, most / W.It) * l * 0.55), l * 3.2); wd = l > 1e-6 ? mul(er, sp / l) : [0, 0, 0]; } else wd = [this.ctl.side * 0.7, 0, -this.ctl.tilt * 0.7];
    for (let i = 0; i < 3; i++) { const lim = i === 1 ? W.Ia * 1.5 : most, t = clamp((wd[i] - s.w[i]) * (i === 1 ? W.Ia : W.It) * 9 - (s.assist || i === 1 ? T[i] : 0), -lim, lim); T[i] += t; }
    this.gimbalX = e ? clamp(T[2] / (W.It + 1), -1, 1) : 0;
  }
  // Heat, squeeze and breakage.
  harm(dt) {
    const s = this.s, V = len(this.air), over = this.q / (s.parts.length === 1 && this.has('capsule') ? 9000 * AIR : s.qMax);   // a capsule alone is much stronger
    if (over > 1) { s.hull = Math.max(0, s.hull - (over - 1) * dt * 1.1 - dt * 0.012); this.emit('squeeze', over); }
    const flank = V > 5 ? 1 - Math.abs(dot(this.nose, this.air) / V) : 0; this.flank = flank; if (s.parts.length > 1 && this.q * flank > s.qMax * 0.4 && !s.chute) s.hull = Math.max(0, s.hull - dt * 1.6);
    const flux = Math.sqrt(this.rho / 1.225) * (V / 200) ** 2.2, faces = this.has('capsule') && s.parts.length === 1 ? clamp((-dot(this.nose, this.air) / (V || 1) - 0.86) / 0.1, 0, 1) : 0; this.flux = flux; this.shielded = faces; this.glow = clamp(flux * 1.6 * (this.tune.glow || 1), 0, 1.5);
    s.heat = clamp(s.heat + (flux * (faces ? 0.2 + 0.9 * (1 - faces) : 1.1) * (s.fiery ? this.tune.heat ?? 1 : 0) - s.heat * 0.1) * dt, 0, 1.2); if (s.hull <= 0 && !s.dead) this.die('crumple'); if (s.heat >= 1 && !s.dead) this.die('burn');
    if (this.bare && (this.q > BARE.high || (this.alt < 790 * AIR && this.q > BARE.low)) && !s.dead) this.die(this.bare.id === 'lander' ? 'foil' : 'glass');
  }
  die(why) { const s = this.s; if (s.dead) return; s.dead = why; s.on = false; this.emit('dead', why); }

  // The points that can touch the ground: feet or bell, fin tips, the shoulder and the nose.
  feet() {
    const s = this.s, W = this.W, four = (r, y) => [[r, y, r], [-r, y, r], [r, y, -r], [-r, y, -r]]; if (this.has('lander')) return [...four((1.0 + 1.7 * s.legs) * 0.72, W.bottom - 1.4 * s.legs - 0.1), [0, W.top, 0]];
    const pts = four(0.6, W.bottom), nose = s.parts[s.parts.length - 1]?.id === 'nose'; for (const p of this.low) if (p.id === 'fins') pts.push(...four(1.36, finY(s.parts, p) + 0.94)); pts.push(...four(0.62, W.top - (nose ? 2.3 : 0.1))); if (nose) pts.push([0, W.top, 0]); return pts;
  }
  // Ground, sea and Moon under the feet.
  touchDown(dt, F, T, m) {
    const s = this.s, moon = s.body === 'moon' && this.moonD < 6000, W = this.W; this.contact = 0; if (this.agl > 6) return; const pts = this.feet();
    const k = m * 260, c = m * 24, om = qRot(s.q, s.w); let deep = 0; const M = moon ? moonState(s.t) : null;
    for (const p of pts) {
      const o = qRot(s.q, [p[0], p[1] - W.cm, p[2]]), x = add(s.r, o); let h, up, v = add(s.v, cross(om, o));
      if (moon) { const rel = sub(x, M.p); up = unit(rel); h = len(rel) - RM - moonHeight(toMoon(M, up)); v = sub(sub(v, M.v), cross(M.w, rel)); } else { up = unit(x); const d = worldOfSpace(up, s.t); h = len(x) - R - Math.max(WATER - 0.9, standing(d)); v = sub(v, spin(x)); }
      if (h >= 0) continue; const wet = !moon && this.sea, vn = dot(v, up), vt = flat(v, up);
      if (!this.contact && !s.touch) { s.touch = { down: this.vDown, side: this.vSide, t: s.t, tilt: Math.acos(clamp(dot(this.nose, this.upNow), -1, 1)) / D2R, wet, legs: s.legs, moon, v: len(this.vRel) }; this.emit('touch', s.touch); if (s.chute) s.chute.flop = true; }
      this.contact++; deep = Math.max(deep, -h); const fn = wet ? m * 9.8 * 0.34 * Math.min(3, -h * 1.4) - vn * m * 0.9 : Math.max(0, -h * k / 4 - vn * c / 4), ft = mul(vt, -(wet ? m * 0.5 : Math.min(c / 4, 0.9 * fn / (len(vt) + 1e-3)))), f = add(mul(up, fn), ft); F[0] += f[0]; F[1] += f[1]; F[2] += f[2]; const tb = qRot(qInv(s.q), cross(o, f)); T[0] += tb[0]; T[1] += tb[1]; T[2] += tb[2];
    }
    if (this.contact) { for (let i = 0; i < 3; i++) T[i] -= s.w[i] * W.It * (this.sea ? 1.6 : 2.2); const v = len(this.vRel); s.still = v < (this.sea ? 1.6 : 0.5) && len(s.w) < 0.35 ? s.still + dt : 0; if (s.still > 0.9 && !s.on) { s.landed = moon ? 'moon' : this.sea ? 'sea' : 'land'; this.fix(); this.emit('landed', { on: s.landed, tilt: Math.acos(clamp(dot(this.nose, this.upNow), -1, 1)) / D2R, ...s.touch }); } } else if (s.touch && this.agl > 2 && s.on) s.touch = null;
  }
  // Standing still: ride along with the ground.
  fix() { const s = this.s; if (s.landed === 'moon') { const M = moonState(s.t); s.rest = { d: toMoon(M, sub(s.r, M.p)), x: toMoon(M, qRot(s.q, [1, 0, 0])), y: toMoon(M, this.nose) }; } else s.rest = { d: worldOfSpace(s.r, s.t), x: worldOfSpace(qRot(s.q, [1, 0, 0]), s.t), y: worldOfSpace(this.nose, s.t) }; }
  rest(dt) {
    const s = this.s, b = s.rest; s.t += dt; let x, y; if (s.landed === 'moon') { const M = moonState(s.t); s.r = add(M.p, ofMoon(M, b.d)); s.v = add(M.v, cross(M.w, sub(s.r, M.p))); x = ofMoon(M, b.x); y = ofMoon(M, b.y); } else { s.r = spaceOfWorld(b.d, s.t); s.v = spin(s.r); x = spaceOfWorld(b.x, s.t); y = spaceOfWorld(b.y, s.t); }
    s.q = qBasis(x, y, cross(x, y)); s.w = [0, 0, 0]; this.gE = s.landed === 'moon' ? 0.165 : 1; this.thrust = this.flame = 0; this.moveDebris(dt); if (s.chute && s.chute.open > 0) s.chute.open = Math.max(0.03, s.chute.open - dt * 0.5);
  }
  padStep(dt) {
    const s = this.s; if (s.on || !this.tune.holds) s.t += dt;   // holds: the countdown clock waits for the player, so the Moon stays where the flight needs it
    const F = this.burn(dt); this.hug(); s.q = this.want(this.up); s.hold = 0; s.yaw = 0; this.gE = 1; const need = this.W.m * G0;
    if (s.on && s.burnT > 0.7) { if (F > need * 1.02) { s.clamp = false; s.firstT = s.t; this.emit('liftoff', { twr: F / need }); } else if (s.burnT > 2.4 && !this.heavy) { this.heavy = true; this.emit('heavy', { twr: F / need }); } }
  }

  // ---------- Time warp: long steps of free fall, or of a gentle steady push ----------
  canWarp() { const s = this.s, e = this.engine && PARTS[this.engine.id].engine; return !s.clamp && !s.landed && !s.dead && this.rho < 1e-6 && (!s.on || e.kind === 'ion') && this.agl > 25; }
  warp(dt) {
    const s = this.s, e = this.engine && PARTS[this.engine.id].engine; let left = dt; this.steer(Math.min(dt, 0.05)); this.gE = 0;
    while (left > 1e-6) {
      const h = Math.min(left, stepAt(s.r, s.t, 0.012), 4); let push = null; if (s.on && e?.kind === 'ion' && s.sun > 0.5) { const a = e.F / this.W.m, d = this.aim() || this.nose; push = () => mul(d, a); const p = this.engine; p.prop = Math.max(0, p.prop - e.F / e.ve * h); if (!p.prop) { s.on = false; this.emit('burnout', {}); } this.W = weigh(s.parts); }
      [s.r, s.v] = rk4(s.r, s.v, s.t, h, push); s.t += h; left -= h; this.derive(); if (this.rho > 0 || this.agl < 25) break;
    }
    const d = this.aim(); if (d) { const w = this.want(d); s.q = qNorm(w); s.w = [0, 0, 0]; } this.flame = s.on ? 1 : 0; this.thrust = s.on ? e.F : 0; this.moveDebris(dt); return dt - left;
  }
  moveDebris(dt) {
    for (const d of this.debris) { d.t += dt; if (d.stop) { continue; } const n = Math.max(1, Math.ceil(dt / 0.05)), h = dt / n; for (let i = 0; i < n && !d.stop; i++) { const a = bulge(d.r, gravity(d.r, this.s.t)), alt = len(d.r) - R, rho = density(alt); if (rho > 0) { const v = sub(d.v, spin(d.r)), l = len(v), k = Math.min(0.5 * rho * l * (d.kind === 'payload' ? 1 : 3.4) / d.m, 4); a[0] -= v[0] * k; a[1] -= v[1] * k; a[2] -= v[2] * k; } d.v = mad(d.v, a, h); d.r = mad(d.r, d.v, h); const wl = len(d.w); if (wl > 1e-5) d.q = qNorm(qMul(d.q, qAxis(mul(d.w, 1 / wl), wl * h))); if (alt < 80) { const u = unit(d.r), w = worldOfSpace(u, this.s.t); if (alt < Math.max(WATER, heightDir(w[0], w[1], w[2]))) d.stop = true; } } }
    this.debris = this.debris.filter(d => d.keep || (d.t < 90 && !(d.stop && d.t > 1)));
  }
}
