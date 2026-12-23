// The movie camera (key M): films the flight like a film, from changing places, while the player goes on flying.
//
// It cuts from shot to shot by itself (SHOTS). Three kinds:
//   steer    behind the plane: you see where you are going
//   close    fixed to the plane or flying along with it
//   still    a tripod on the ground, over the sea or in the air, waiting on the plane's way (it works out where the plane will be)
// When it matters where you go (a hoop, a hill or the ground ahead, the landing) only steer shots are used, so a mission can be flown to
// its end this way. It shows a hoop from behind as the plane shoots through, and waits outside a cloud where the plane will burst out.
// The plane is given with `at`: where it is drawn, a hair ahead of the last physics step, so it does not tremble in a long lens.
import * as THREE from 'three';
import { R, WATER, heightDir, clamp, smooth } from '../sim/planet.js';
import { bendPoint, horizonRadius } from './bend.js';

const V3 = THREE.Vector3, D = Math.PI / 180, rnd = (a, b) => a + (b - a) * Math.random(), side = () => (Math.random() < 0.5 ? -1 : 1), ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const ground = p => { const l = p.length(); return Math.max(heightDir(p.x / l, p.y / l, p.z / l), WATER); };   // the surface below a place: land or sea
const over = p => p.length() - R - ground(p);
const SPAN = 9.2;   // both planes, metres

// A shot. secs: how long · kind · want(c): how much it suits the moment (0: not at all) · start(c, s): choose its numbers in s, false: does not work here ·
// run(c, s, k): where the camera stands (c.pos), looks (c.aim), which way is up (c.up), its lens (c.fov, degrees); false: spoiled, cut. s.t: seconds into it, k: 0 … 1 through it.
const SHOTS = {
  // Behind the plane, low and close, drifting from one side to the other.
  follow: { kind: 'steer', secs: [7, 9], want: c => (c.wheels ? 1 : 0.6),
    start: (c, s) => { s.a = side() * rnd(9, 15); },
    run: (c, s, k) => { c.round(s.a * (1 - 2 * ease(k)), 7 + c.dip * 0.35, 11.5); c.aim.copy(c.p).addScaledVector(c.H, 9).addScaledVector(c.U, 0.6); c.lean(0.4); c.fov = 60; } },
  // Over the canopy, fixed to the plane: the world rolls.
  shoulder: { kind: 'steer', secs: [6, 9], want: c => (c.wheels ? 0.4 : 1),
    start: (c, s) => { s.z = side() * rnd(0.2, 0.7); },
    run: (c, s, k) => { c.on(c.jet ? -2.6 : -3.1, c.jet ? 2.5 : 1.95, s.z * (1 - k), 12); c.see(16, 0.2, 0); c.up.copy(c.B); c.fov = 66; } },
  // From beyond the wing tip, along the wing to the cockpit.
  wing: { kind: 'close', secs: [5, 7], want: c => (c.wheels ? 0.5 : 2),
    start: (c, s) => { s.z = side(); s.x = rnd(-3.4, -1.6); },
    run: (c, s, k) => { c.on(s.x + 1.8 * ease(k), 1.25, s.z * 6.1, 15); c.see(0.7, 0.15, 0); c.up.copy(c.B); c.fov = 62; } },
  // Ahead of the plane, looking back at its nose.
  front: { kind: 'close', secs: [5, 7], want: c => (c.V > 2 ? 2 : 1),
    start: (c, s) => { s.z = side(); s.a = rnd(22, 40); },
    run: (c, s, k) => { c.round(180 - s.z * (s.a - 30 * ease(k)), 4 + c.dip * 0.5, 13 - 3 * ease(k)); c.aim.copy(c.p); c.lean(0.25); c.fov = 46; } },
  // Slowly round the plane.
  circle: { kind: 'close', secs: [7, 9], want: c => (c.V < 3 ? 3 : 1.3),
    start: (c, s) => { s.a = rnd(0, 360); s.w = side() * rnd(15, 21); },
    run: (c, s) => { c.round(s.a + s.w * s.t, 6 + c.dip * 0.6, 15); c.aim.copy(c.p); c.lean(0.12); c.fov = 50; } },
  // From high above, with the land sliding by below.
  above: { kind: 'close', secs: [6, 8], want: c => (c.over > 25 ? 1.8 : 0),
    start: (c, s) => { s.a = side() * rnd(20, 45); },
    run: (c, s, k) => { c.round(s.a * (1 - 1.6 * k), 64 - 16 * ease(k), 36); c.aim.copy(c.p).addScaledVector(c.H, 4); c.up.copy(c.U); c.fov = 46; } },
  // From far to the side through a long lens: the land glides by behind the plane, big and near.
  lens: { kind: 'close', secs: [5, 7], want: c => (c.over > 20 && c.V > 20 ? 1.7 : 0),
    start: (c, s) => { s.z = side(); s.a = rnd(64, 104); s.el = Math.min(c.dip + 2.5, 30); s.d = 105; c.round(s.z * s.a, s.el, s.d); return c.clear(c.pos); },
    run: (c, s, k) => { c.round(s.z * (s.a + 14 * (k - 0.5)), s.el, s.d); c.aim.copy(c.p).addScaledVector(c.H, 2.5); c.up.copy(c.U); c.fov = 13.5; c.shaky = 0.35; return c.sees(s); } },
  // A tripod in the air beside the plane's way: it comes from far off, shoots past and is gone.
  pass: { kind: 'still', secs: [7, 9], want: c => (c.V > 18 && c.over > 9 ? 3 : 0),
    start: (c, s) => c.wait(s, rnd(2.1, 2.7), side() * rnd(9, 15), rnd(-5, 6), c.sea ? 2 : 12), run: (c, s) => c.watch(s) },
  // The same from the ground: the plane roars overhead.
  roar: { kind: 'still', secs: [7, 9], want: c => (c.V > 18 && c.over > 6 && c.over < 120 ? (c.sea || c.strip ? 2.6 : 1.4) : 0),
    start: (c, s) => c.wait(s, rnd(2.2, 2.8), side() * rnd(7, 16), -1e4, c.sea ? 1.4 : c.strip ? 1.3 : 11), run: (c, s) => c.watch(s) },
  // Beside the strip while the plane rolls.
  strip: { kind: 'still', secs: [6, 8], want: c => (c.wheels && c.V > 9 ? 3 : 0),
    start: (c, s) => c.wait(s, rnd(1.6, 2.2), side() * rnd(9, 13), -1e4, 1.1), run: (c, s) => c.watch(s) },
  // Low beside a wheel, on the ground.
  wheel: { kind: 'close', secs: [4, 6], want: c => (c.wheels ? 2 : 0),
    start: (c, s) => { s.z = side(); },
    run: (c, s, k) => { c.low = 0.5; c.on(-3.4 + 0.8 * k, -0.95, s.z * 3.1, 20); c.see(3, -0.55, s.z * 0.9); c.up.copy(c.U); c.fov = 58; return c.wheels || s.t < 3; } },
  // Behind the hoop as the plane shoots through, and outside a cloud as it bursts out: only chosen when one is coming (Cinema.event).
  hoop: { kind: 'still', secs: [4, 5], want: () => 0,
    start: (c, s, e) => { s.lens = 38; c.pos.copy(e.at).addScaledVector(c.way, 30).addScaledVector(c.S, side() * rnd(8, 10)).addScaledVector(c.U, rnd(-3, 2)); return c.stand(s, 3); }, run: (c, s) => c.watch(s) },
  burst: { kind: 'still', secs: [5, 6], want: () => 0, start: (c, s, e) => c.wait(s, e.secs, side() * rnd(11, 16), rnd(-3, 4), 5), run: (c, s) => c.watch(s) },
};

// What a shot sees of the flight, and what it sets.
class Scene {
  constructor(fog) {
    for (const k of ['p', 'v', 'U', 'N', 'B', 'W', 'H', 'S', 'way', 'acc', 'vWas', 'pos', 'aim', 'up', 'q', 'n', 'b']) this[k] = new V3();
    this.fogAt = fog; this.fresh = true;
  }
  // The flight now. U up, N nose, B the plane's up, W its right wing; H where it goes, level, S the right of that (both follow softly, so the plane swings in the picture).
  read(P, at, dt) {
    const f = this.fresh || this.p.distanceToSquared(at) > 3600; this.fresh = false; this.P = P; this.p.copy(at);   // over 60 m in one frame: put somewhere else
    this.v.set(P.v.x, P.v.y, P.v.z); this.V = this.v.length(); this.jet = !!P.cfg?.jet;
    this.U.copy(this.p).normalize(); this.N.set(P.fwd.x, P.fwd.y, P.fwd.z); this.B.set(P.bup.x, P.bup.y, P.bup.z); this.W.crossVectors(this.N, this.B).normalize();
    this.way.copy(this.V > 3 ? this.v : this.N).normalize();
    this.q.copy(this.way).addScaledVector(this.U, -this.way.dot(this.U)); if (this.q.lengthSq() < 0.02) this.q.copy(this.H); this.q.normalize();
    if (f) this.H.copy(this.q); else this.H.lerp(this.q, 1 - Math.exp(-dt * 1.7)); this.H.addScaledVector(this.U, -this.H.dot(this.U)).normalize(); this.S.crossVectors(this.H, this.U).normalize();
    if (f) { this.acc.set(0, 0, 0); this.n.copy(this.N); this.b.copy(this.B); } else if (dt > 0) this.acc.lerp(this.q.copy(this.v).sub(this.vWas).divideScalar(dt), 1 - Math.exp(-dt * 4)); this.vWas.copy(this.v); this.dt = dt;
    this.alt = this.p.length() - R; this.over = over(this.p) - 1.8; this.sea = heightDir(this.U.x, this.U.y, this.U.z) < WATER; this.wheels = P.contact.wheel; this.strip = Math.abs(P.w) < 40 && P.s > -120 && P.s < 700;
    const r = horizonRadius(this.alt); this.dip = Math.acos(clamp(r / (r + Math.max(this.alt, 0)), 0, 1)) / D;   // how far below eye level the horizon lies, degrees
  }
  // Where the plane will be in t seconds if it goes on turning as it does now. Goes into q (or o).
  later(t, o = this.q) { const l = this.p.length() + this.P.vRad * t; return o.copy(this.p).addScaledVector(this.v, t).addScaledVector(this.acc, 0.5 * t * t).setLength(l); }
  // Camera at angle az round the plane (0 behind, 90 on its right, 180 ahead), el degrees up, d metres off.
  round(az, el, d) {
    d *= this.wide; const a = az * D, e = el * D, c = Math.cos(e); this.pos.copy(this.p).addScaledVector(this.H, -Math.cos(a) * c * d).addScaledVector(this.S, Math.sin(a) * c * d).addScaledVector(this.U, Math.sin(e) * d);
  }
  // Camera fixed to the plane, x metres ahead, y up, z to the right, following its turns with a little give (k: how firmly).
  on(x, y, z, k) {
    const g = 1 - Math.exp(-this.dt * k); this.n.lerp(this.N, this.s.t ? g : 1).normalize(); this.b.lerp(this.B, this.s.t ? g : 1).addScaledVector(this.n, -this.b.dot(this.n)).normalize(); this.q.crossVectors(this.n, this.b);
    this.pos.copy(this.p).addScaledVector(this.n, x).addScaledVector(this.b, y).addScaledVector(this.q, z);
  }
  see(x, y, z) { this.aim.copy(this.p).addScaledVector(this.N, x).addScaledVector(this.B, y).addScaledVector(this.W, z); }
  lean(k) { this.up.copy(this.U).lerp(this.B, this.B.dot(this.U) > 0 ? k : 0).normalize(); }   // banks a little with the plane
  // A tripod where the plane will be in t seconds, off metres to the side and dy above its way, at least `low` above the ground.
  wait(s, t, off, dy, low) {
    this.later(t); const l = this.q.length(), g = ground(this.q); off += Math.sign(off) * this.V * 0.05;
    this.pos.copy(this.q).addScaledVector(this.S, off).setLength(Math.max(l + dy, R + g + low)); return this.stand(s, low);
  }
  stand(s, low) { const h = over(this.pos); if (h < low) this.pos.setLength(this.pos.length() + low - h); s.pos = this.pos.clone(); s.aim = this.p.clone(); s.near = 1e9; return this.clear(this.pos); }
  watch(s) {
    // The plane turned, and would now fly through the camera: step aside in time.
    const t = this.q.copy(s.pos).sub(this.p).dot(this.v) / Math.max(this.V * this.V, 1); if (t > 0) { this.later(t).sub(s.pos); const m = this.q.length(); if (m < 9) s.pos.addScaledVector(this.q, -(9 - m) / Math.max(m, 0.1) * Math.min(1, this.dt * (2 + 3 / Math.max(t, 0.1)))); }
    this.pos.copy(s.pos); s.aim.addScaledVector(this.v, this.dt).lerp(this.p, 1 - Math.exp(-this.dt * 6)); this.aim.copy(s.aim); this.up.copy(this.U);
    const d = this.pos.distanceTo(this.p), gone = d > s.near + 1; s.near = Math.min(s.near, d); if (gone) s.gone = (s.gone || 0) + this.dt;
    this.fov = clamp(2 * Math.atan(SPAN / d) / D, s.lens && !gone ? s.lens : 13, 62); this.shaky = 0.5; if (d < 60) this.aim.addScaledVector(this.H, d * 0.05);
    return !(gone && (d > 210 || s.gone > 2.6) || s.near > 60 && gone) && this.sees(s);
  }
  // Is nothing between the plane and a place: no hill and no cloud? (Only the shot that waits for the plane to burst out of a cloud may look at one.)
  clear(p) {
    if (this.fogAt(p) > 0.02) return false; for (let i = 1; i < 6; i++) { this.q.lerpVectors(this.p, p, i / 6); if (over(this.q) < 0.5 || (i > 1 && this.s.id !== 'burst' && this.fogAt(this.q) > 0.3)) return false; }
    return over(p) > 0.4;
  }
  sees(s) { s.look = (s.look || 0) + this.dt; if (s.look > 0.25) { s.look = 0; s.lost = this.clear(this.pos) ? 0 : (s.lost || 0) + 1; } return !(s.lost > 1); }
}

export class Cinema {
  // fog(p): how deep in a cloud a place in the world lies, 0 … 1.
  constructor(camera, { fog = () => 0 } = {}) { this.cam = camera; this.c = new Scene(fog); this.live = false; this.shot = null; this.past = []; this.cuts = 0; this.sound = { pitch: 1, loud: 1, wind: 1 }; this.probe = 0; this.ahead = { danger: false, exit: 0 }; this.calm = 9; this.T = 0; }
  start() { this.live = true; this.shot = null; this.past = []; this.c.fresh = true; this.skip = false; this.calm = 9; this.probe = 0; }
  stop() { this.live = false; this.shot = null; }
  next() { this.skip = true; }
  get steering() { return this.shot?.def.kind === 'steer'; }

  // Must the player see the way? Looks a few seconds ahead, a few times a second.
  scout(P, target) {
    const c = this.c, A = this.ahead, air = !c.wheels; A.danger = false; A.exit = 0; A.hoop = null;
    if (air && c.V > 12) for (const t of [1, 2, 3, 4, 5.5]) { const h = over(c.later(t)); if (h < 16 && h < c.over - 1) { A.danger = true; break; } }
    A.landing = air && P.gear > 0.5 && c.over < 70 && P.vRad < 0.5;
    A.far = 0;
    if (target) {   // a far hoop comes as a point on the way to it, with its real distance (mission2.js, leadTo)
      const g = this.g ||= new V3(); g.set(target[0], target[1], target[2]); const d = g.distanceTo(c.p), t = d / Math.max(c.V, 10), miss = c.later(t).distanceTo(g); A.far = target.dist > d + 2 ? 0 : t;
      if (g.length() > R + 5 && A.far && t < 1.9 && t > 0.7 && miss < 10 && air) A.hoop = { at: g };
    }
    const f = c.fogAt(c.p); A.fog = f; if (f > 0.4) for (let t = 0.8; t < 3.6; t += 0.4) if (c.fogAt(c.later(t)) <= 0) { A.exit = t; break; }
  }

  pick(id, e) {
    const c = this.c, def = SHOTS[id], s = { id, def, t: 0, len: rnd(...def.secs), seed: rnd(0, 99) }; c.s = s; c.low = 1.8; c.shaky = 0;
    if (def.start(c, s, e) === false) return false;
    this.shot = s; this.past.unshift(id); this.past.length = Math.min(this.past.length, 5); this.cuts++; this.dist = 0; return true;
  }
  choose(steer) {
    const c = this.c, last = this.shot?.def.kind, list = Object.keys(SHOTS).filter(id => !steer || SHOTS[id].kind === 'steer')
      .map(id => { const i = this.past.indexOf(id); return [id, SHOTS[id].want(c) * (steer ? (i === 0 ? 0.1 : 1) : (i < 0 ? 1 : i < 3 ? 0 : 0.5) * (SHOTS[id].kind === last ? 0.6 : 1) * (this.ahead.fog > 0.2 && SHOTS[id].kind === 'still' ? 0 : 1))]; }).filter(x => x[1] > 0);
    while (list.length) {
      let r = Math.random() * list.reduce((a, x) => a + x[1], 0), i = 0; while (i < list.length - 1 && (r -= list[i][1]) > 0) i++;
      if (this.pick(list[i][0])) return; list.splice(i, 1);
    }
    this.pick('follow');
  }

  // One frame. target(): the next hoop, if there is one. dt 0: the picture stands still (pause).
  update(dt, P, at, target) {
    const c = this.c, cam = this.cam; if (!(dt > 0) && this.shot) return; this.T += dt;
    c.wide = cam.aspect < 1 ? 1.45 : 1; c.read(P, at, dt);
    if ((this.probe -= dt) <= 0) { this.probe = 0.18; this.scout(P, target?.()); }
    const A = this.ahead, view = c.jet ? 6.5 : 5, soon = A.far > 1.9 && A.far < view, must = A.danger || A.landing || soon, s = this.shot, S = s?.def; this.calm = must ? 0 : this.calm + dt;
    const steer = this.calm < 1.2 && !c.wheels;
    const wait = steer || (A.far > 0 && A.far < view + 2.6);   // no new shot that would have to end after a moment
    if (!s) this.choose(wait);
    else if (A.hoop && s.id !== 'hoop' && this.pick('hoop', A.hoop)) A.hoop = null;
    else if (A.exit && s.id !== 'burst' && !steer && s.t > 1.5 && this.pick('burst', { secs: A.exit + 0.8 })) A.exit = 0;
    else if (this.skip || (s.t > s.len && !(soon && S.kind === 'steer')) || (steer && S.kind !== 'steer' && !(s.id === 'hoop' && !A.danger) && s.t > 0.5)) this.choose(this.skip ? steer : wait);
    this.skip = false;
    for (let i = 0; i < 3; i++) { const s = this.shot; c.s = s; c.low = 1.8; c.shaky = 0; c.fov = 50; if (s.def.run(c, s, s.t / s.len) !== false || i === 2) break; if (s.t < 1.2 && s.def.kind === 'steer') break; this.choose(wait); }
    const n = this.shot, h = over(c.pos); if (h < c.low) c.pos.setLength(c.pos.length() + c.low - h); n.t += dt;
    // Held by hand: the long lens and the tripod sway a little.
    if (c.shaky) { const d = c.pos.distanceTo(c.aim) * c.fov * D * 0.012 * c.shaky, t = this.T + n.seed; c.aim.addScaledVector(c.U, d * (Math.sin(t * 1.7) + 0.5 * Math.sin(t * 3.9 + 1))).addScaledVector(c.S, d * (Math.sin(t * 1.3 + 2) + 0.5 * Math.sin(t * 3.1))); }
    const near = c.pos.distanceTo(c.p); cam.position.copy(c.pos); cam.up.copy(c.up); cam.lookAt(bendPoint(c.q.copy(c.aim), cam));
    const fov = cam.aspect < 1 ? Math.min(82, c.fov * 1.3) : c.fov; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    // What the camera hears: higher while the plane comes nearer, lower when it is gone, quieter from far off.
    const O = this.sound, v = this.dist && dt ? (this.dist - near) / dt : 0; this.dist = near; const k = 1 - Math.exp(-dt * 9), still = n.def.kind === 'still';
    O.pitch += (clamp(1 / (1 - clamp(v, -160, 160) / 340), 0.7, 1.5) - O.pitch) * k; O.loud = clamp((20 / (near + 6)) ** 0.75, 0.1, 1.1); O.wind = still ? O.loud * 0.6 : 1;
  }
}
export { SHOTS };
