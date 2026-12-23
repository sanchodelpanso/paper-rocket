// Free camera: a drone that flies anywhere, from just above the grass out into space, to the Moon and down to its craters.
//
// The mouse points the way: it turns the view, and W flies to the dot in the middle of it. The dot on the horizon means level
// flight, above it climbs, below it goes down to the place under the dot (way()). Near the Earth or the Moon the horizon stays
// level and the view turns with the round ground below; both fade out with height (BODIES), and open space has no up or down.
// Speed grows with the distance to the nearer body, so a few seconds cross a valley low down or half the way to the Moon.
//
// The game world turns with the Earth, so the stars and the Moon (about 135 m/s) move through it. The camera rides along:
// with the Earth near the Earth, with the Moon near the Moon, with the stars between them (ride()).
//
// The mouse is captured while exploring (pointer lock): Esc lets it go, a click on the view takes it again. Where the browser does
// not allow that, holding a button down and moving does the same.
// Keys: W/S or ↑/↓ forward and back along the view · A/D or ←/→ sideways · Q/E or PageDown/PageUp down and up · the wheel a bit
// closer or farther · Shift faster · M flies to the Moon, or back to the Earth, by itself (go()). Touch: drag to look (grab the
// world) · thumb stick to move · pinch closer or farther · ▲▼ buttons for height.
import * as THREE from 'three';
import { R, WATER, clamp, dirOfGeo, heightDir, smooth } from '../sim/planet.js';
import { AXIS, OMEGA, space, sunDir } from '../sim/celestial.js';
import { RM, moonHeight, moonInWorld } from '../sim/moon.js';
import { horizonRadius } from './bend.js';

const MIN_AGL = 2, MAX_DIST = 110000;   // lowest height above ground; farthest from the Earth's centre
const MOUSE = 0.0022;                    // how far the view turns, in radians per pixel the mouse moves
// Heights (m) over which each habit fades out: round = the view turns with the round ground below and the horizon means level flight, level = the horizon stays
// level and Q/E go straight down and up, ride = the camera moves along with the body.
const BODIES = {
  earth: { round: [700, 2500], level: [2000, 8000], ride: [22000, 36000] },
  moon: { round: [300, 1100], level: [700, 3000], ride: [6000, 16000] },
};
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), ONE = Q(), M4 = new THREE.Matrix4(), O = V();
const less = ([a, b], h) => 1 - smooth(a, b, h);
const ease = x => { x = clamp(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };
const part = (q, k) => Q().slerpQuaternions(ONE, q, k);                          // a share of a turn
const facing = (dir, up) => Q().setFromRotationMatrix(M4.lookAt(O, dir, up));    // a camera looking along dir
function moonPose(t) { const m = moonInWorld(t), v = a => V().set(a[0], a[1], a[2]); return { t, p: v(m.p), q: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(m.x), v(m.y), v(m.z))) }; }
// Between two points round a centre: the direction turns by share u, the distance goes by share v. b may move from call to
// call; `way` keeps the turn between them, so that the path does not flip to the other side when they stand opposite.
function round(a, b, u, v, way = Q()) {
  const A = a.clone().normalize(), B = b.clone().normalize(); way.premultiply(Q().setFromUnitVectors(A.clone().applyQuaternion(way), B)).normalize();
  const s = Math.hypot(way.x, way.y, way.z); if (s > 1e-9) A.applyAxisAngle(V().set(way.x / s, way.y / s, way.z / s), 2 * Math.atan2(s, way.w) * u); return A.multiplyScalar(a.length() + (b.length() - a.length()) * v);
}
// The share of what is left to do in this step so that, over all steps, `left` (1 → 0) is followed exactly.
const next = (left, x0, x1) => { const a = left(x0); return a > 1e-6 ? 1 - left(x1) / a : 1; };

export class FreeCam {
  constructor(camera, canvas, input) {
    this.cam = camera; this.input = input; this.active = false;
    this.canvas = canvas; this.lockable = !!canvas.requestPointerLock; this.freed = -1e9;   // can the mouse be captured; when it was last let go
    this.pos = V().set(0, R + 60, 0); this.q = Q(); this.moon = moonPose(space.t);
    this.vel = V(); this.hold = 0;   // speeds: x sideways, y up, z forward (m/s) · hold: −1 / +1 while a ▼▲ button is pressed
    // The view in Earth terms: up (away from the Earth), heading, height above the 6 km sphere, pitch. For readouts; dev tools
    // also set these to put the camera somewhere (adopt()).
    this.up = V().set(0, 1, 0); this.fwd = V().set(1, 0, 0); this.alt = 60; this.pitch = 0; this.was = '';
    this.trip = null; this.last = null;   // a flight by itself; the last place near the Earth's ground, to come back to
    const pts = new Map(); let pinch = 0;
    canvas.addEventListener('pointerdown', e => {
      if (!this.active || e.pointerType === 'mouse') return;   // fingers and pens; the mouse has its own way, below
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId); } catch {}
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!this.active || !p) return;
      if (pts.size === 1) this.look((e.clientX - p.x) / canvas.clientHeight, (e.clientY - p.y) / canvas.clientHeight);
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {   // pinch out to go closer, in to go away
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) this.zoom(pinch / d);
        pinch = d;
      }
    });
    const end = e => { pts.delete(e.pointerId); pinch = 0; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', e => { if (!this.active) return; this.zoom(Math.exp(e.deltaY * 0.0015)); e.preventDefault(); }, { passive: false });
    if (typeof document === 'undefined') return;   // the Node test
    let held = false; const most = v => clamp(v, -250, 250);   // some browsers report a wild jump now and then
    canvas.addEventListener('mousedown', e => { if (!this.active) return; held = true; this.grab(); e.preventDefault(); });
    addEventListener('mouseup', () => { held = false; });
    addEventListener('mousemove', e => { if (this.active && !this.trip && (this.locked || (held && e.buttons))) this.turn(-most(e.movementX) * MOUSE, -most(e.movementY) * MOUSE); });   // a flight by itself is not disturbed
    document.addEventListener('pointerlockchange', () => { if (!this.locked) this.freed = performance.now(); else if (!this.active) this.release(); });
  }

  // ---------- The mouse ----------
  get locked() { return typeof document !== 'undefined' && document.pointerLockElement === this.canvas; }
  grab() {   // works only right after a click or a key; a page inside another one may not be allowed to at all
    if (!this.lockable || this.locked) return; const no = e => { if (e?.name === 'SecurityError' || e?.name === 'NotSupportedError') this.lockable = false; };
    try { this.canvas.requestPointerLock()?.catch?.(no); } catch (e) { no(e); }
  }
  release() { if (this.locked) document.exitPointerLock(); }
  // Esc: true if it was for the mouse. Browsers let the mouse go by themselves, before or after the key gets here, or keep the key.
  escape() { if (this.locked) { this.release(); return true; } return performance.now() - this.freed < 300; }

  // Start from wherever the camera is now, looking the same way.
  enter() {
    this.pos.copy(this.cam.position); this.cam.updateMatrixWorld(); this.q.setFromRotationMatrix(this.cam.matrixWorld); this.moon = moonPose(space.t);
    this.vel.set(0, 0, 0); this.trip = null; this.active = true; const b = this.body(); if (less(BODIES[b.name].level, b.alt) > 0.5) this.level(b, 1); this.sync();
  }

  // ---------- Where it is ----------
  // The nearer body: up (unit, world), alt above its sphere, agl above its ground, d the direction in the Moon's own axes.
  body() {
    const m = V().subVectors(this.pos, this.moon.p), e = this.pos.length() - R, h = m.length() - RM;
    if (h < e) { const up = m.normalize(), o = up.clone().applyQuaternion(this.moon.q.clone().invert()), d = [o.x, o.y, o.z]; return { name: 'moon', up, alt: h, agl: h - moonHeight(d), d }; }
    const up = this.pos.clone().normalize(); return { name: 'earth', up, alt: e, agl: e - Math.max(heightDir(up.x, up.y, up.z), WATER) };
  }
  centre(b) { return b.name === 'moon' ? this.moon.p : O; }
  get dir() { return V().set(0, 0, -1).applyQuaternion(this.q); }   // where it looks
  get distMoon() { return this.pos.distanceTo(this.moon.p) - RM; }   // metres above the Moon's sphere
  ground() { const u = this.up; return Math.max(heightDir(u.x, u.y, u.z), WATER); }   // the Earth's, below the camera
  // Keep out of the ground and within reach.
  keep() {
    const b = this.body(); if (b.agl < MIN_AGL) this.pos.addScaledVector(b.up, MIN_AGL - b.agl);
    if (this.pos.length() > MAX_DIST) this.pos.setLength(MAX_DIST);
  }

  // ---------- Looking ----------
  // A finger grabs the world: drag right to turn left, drag down to look up (like a street-view photo). dx, dy in screen heights.
  look(dx, dy) { this.trip = null; this.turn(dx * 1.6, dy * 1.4); }
  // Turn the view left and up, in radians.
  turn(left, a) {
    const b = this.body(), k = less(BODIES[b.name].level, b.alt), top = V().set(0, 1, 0).applyQuaternion(this.q);
    const axis = top.clone().lerp(b.up, k); if (axis.lengthSq() < 0.01) axis.copy(top);
    this.q.premultiply(Q().setFromAxisAngle(axis.normalize(), left));
    if (k > 0.5) { const p = Math.asin(clamp(this.dir.dot(b.up), -1, 1)); a = clamp(a, Math.min(0, -1.53 - p), Math.max(0, 1.5 - p)); }   // near the ground: not past straight up or down
    this.q.multiply(Q().setFromAxisAngle(V().set(1, 0, 0), a)).normalize();
  }
  // Roll until the horizon is level; k: how much of it now. Looking straight up or down there is no horizon.
  level(b, k) {
    const d = this.dir, want = b.up.clone().addScaledVector(d, -b.up.dot(d)), s = want.length(); if (s < 0.04) return;
    want.divideScalar(s); const top = V().set(0, 1, 0).applyQuaternion(this.q), a = Math.atan2(V().crossVectors(top, want).dot(d), top.dot(want));
    this.q.premultiply(Q().setFromAxisAngle(d, a * Math.min(1, k * (k < 1 ? s : 1)))).normalize();
  }

  // ---------- Moving ----------
  // The way W flies: along the view, except near the horizon. These worlds are so small that the horizon lies far below eye
  // level (19° at 150 m up), so flying straight at it would always end in the grass. So there the way is lifted: level at the
  // horizon itself, back to the view's own line about 30° above and below it.
  way(b) {
    const d = this.dir, near = less(BODIES[b.name].round, b.alt); if (near === 0) return d;
    const dip = Math.atan(Math.sqrt(2 * Math.max(0, b.alt) / (b.name === 'moon' ? RM : horizonRadius(b.alt)))), p = Math.asin(clamp(d.dot(b.up), -1, 1));
    const lift = near * dip * (1 - smooth(0, Math.max(0.5, 2 * dip), Math.abs(p + dip))); return lift > 1e-6 ? d.applyAxisAngle(d.clone().cross(b.up).normalize(), lift) : d;
  }
  // Closer (k < 1) or farther, the way W flies.
  zoom(k) { this.trip = null; const b = this.body(); this.step(b, this.way(b).multiplyScalar(-Math.log(k) * Math.max(b.agl, 12))); this.keep(); }
  // One step by v. Near the ground it goes round the body: the view turns with the ground below, and the height changes only by
  // as much as v climbs. Higher up it is a straight line.
  step(b, v) {
    const turn = less(BODIES[b.name].round, b.alt), c = this.centre(b), rel = this.pos.clone().sub(c), r = rel.length(), want = r + v.dot(b.up); rel.add(v); const r1 = rel.length() || 1, up = rel.clone().divideScalar(r1);
    if (turn > 0) this.q.premultiply(part(Q().setFromUnitVectors(b.up, up), turn)).normalize();
    this.pos.copy(c).addScaledVector(up, r1 + (want - r1) * turn); b.up.copy(up);
  }
  // The world moved on to time t: ride along (see above).
  ride(t) {
    const A = this.moon; if (t === A.t) return; const B = this.moon = moonPose(t), w = less(BODIES.moon.ride, this.pos.distanceTo(A.p) - RM), e = Math.min(1 - w, less(BODIES.earth.ride, this.pos.length() - R)), s = 1 - w - e;
    const turn = B.q.clone().multiply(A.q.clone().invert()), sky = Q().setFromAxisAngle(V().set(...AXIS), -OMEGA * (t - A.t));
    const m = this.pos.clone().sub(A.p).applyQuaternion(turn).add(B.p), i = this.pos.clone().applyQuaternion(sky);
    if (w < 1) this.pos.multiplyScalar(e).addScaledVector(m, w).addScaledVector(i, s); else this.pos.copy(m);
    if (w > 0) this.q.premultiply(part(turn, w)); if (s > 0) this.q.premultiply(part(sky, s)); this.q.normalize();
  }

  update(dt) {
    this.adopt(); this.ride(space.t);
    const k = this.input.keys, has = c => k.has(c), fast = has('ShiftLeft') || has('ShiftRight') ? 4 : 1;
    let f = this.input.padY, s = this.input.padX, c = this.hold;
    if (has('KeyW') || has('ArrowUp')) f = 1;
    if (has('KeyS') || has('ArrowDown')) f = -1;
    if (has('KeyD') || has('ArrowRight')) s = 1;
    if (has('KeyA') || has('ArrowLeft')) s = -1;
    if (has('KeyE') || has('PageUp')) c = 1;
    if (has('KeyQ') || has('PageDown')) c = -1;
    if (this.trip && (f || s || c)) this.trip = null;   // take over
    if (this.trip) { this.travel(dt); return this.sync(); }

    const b = this.body(), Z = BODIES[b.name], from = b.alt, agl = Math.max(1, b.agl), e = 1 - Math.exp(-dt * 5), speed = Math.min(10 + agl * 0.7, 3500) * fast;   // ~24 m/s at 20 m up, ~220 m/s at 300 m, 3.5 km/s in space
    this.vel.x += (s * speed - this.vel.x) * e; this.vel.z += (f * speed - this.vel.z) * e; this.vel.y += (c * Math.min(agl * 1.1, 6000) * fast - this.vel.y) * e;
    const go = this.way(b).multiplyScalar(this.vel.z * dt).addScaledVector(V().set(1, 0, 0).applyQuaternion(this.q), this.vel.x * dt); if (go.lengthSq() > 1e-10) this.step(b, go);
    if (Math.abs(this.vel.y) > 1e-3) this.pos.addScaledVector(V().set(0, 1, 0).applyQuaternion(this.q).lerp(b.up, less(Z.level, b.alt)).normalize(), this.vel.y * dt);
    this.keep(); this.level(b, 1 - Math.exp(-dt * 6 * less(Z.level, b.alt)));
    this.sync();
    if (b.name === 'earth' && b.agl < 3000 && this.pitch < 0.4 && this.alt - from < agl * 0.25 * dt) this.last = { p: this.pos.clone(), q: this.q.clone() };   // not on the way out
  }
  // Show it, and note the view in Earth terms.
  sync() {
    this.cam.position.copy(this.pos); this.cam.quaternion.copy(this.q); const d = this.dir;
    this.up.copy(this.pos).normalize(); this.alt = this.pos.length() - R; this.pitch = Math.asin(clamp(d.dot(this.up), -1, 1));
    this.fwd.copy(d).addScaledVector(this.up, -d.dot(this.up)); if (this.fwd.lengthSq() < 1e-6) this.fwd.set(0, 1, 0).applyQuaternion(this.q).addScaledVector(this.up, -this.up.dot(this.fwd)); this.fwd.normalize(); this.was = this.mark();
  }
  mark() { return [...this.up, ...this.fwd, this.alt, this.pitch].join(); }
  // A dev tool set up, fwd, alt or pitch: go there.
  adopt() {
    if (this.was === '' || this.mark() === this.was) return; this.up.normalize(); this.trip = null;
    this.pos.copy(this.up).multiplyScalar(R + this.alt); const f = this.fwd.clone().addScaledVector(this.up, -this.fwd.dot(this.up)).normalize();
    this.q.copy(facing(f.clone().multiplyScalar(Math.cos(this.pitch)).addScaledVector(this.up, Math.sin(this.pitch)), this.up.clone().multiplyScalar(Math.cos(this.pitch)).addScaledVector(f, -Math.sin(this.pitch)))); this.keep();
  }

  // ---------- Flying there by itself ----------
  // to: 'moon' or 'earth'. The Moon end is kept in the Moon's own axes, since it moves; the Earth end in the world.
  go(to) {
    const b = this.body(), inv = this.moon.q.clone().invert(), own = p => p.clone().sub(this.moon.p).applyQuaternion(inv), here = this.pos.clone(), T = { to, t: 0, way: Q() };
    if (to === 'moon') { T.end = this.moonSpot(); if (b.name === 'moon') { T.kind = 'moon'; T.a = own(here); } else { T.kind = 'link'; T.earth = here; T.moon = T.end.p; } }
    else { T.end = this.last || this.homeSpot(); if (b.name === 'earth') { T.kind = 'earth'; T.a = here; } else { T.kind = 'link'; T.earth = T.end.p; T.moon = own(here); } }
    T.long = T.kind === 'link' ? 12 : 6; this.vel.set(0, 0, 0); this.trip = T;
  }
  travel(dt) {
    const T = this.trip, W = this.moon, world = p => p.clone().applyQuaternion(W.q).add(W.p); const x0 = T.t / T.long; T.t += dt; const x = clamp(T.t / T.long, 0, 1), s = ease(x);
    if (T.kind === 'link') {
      // Out from the Earth, round it to the Moon's side, to a gate above the Moon's near side, and round the Moon to the
      // place itself. k runs from the Earth end to the Moon end.
      const k = T.to === 'moon' ? s : 1 - s, gate = V().set(RM + 5000, 0, 0), a = round(T.earth, world(gate), smooth(0.05, 0.6, k), clamp(k / 0.9, 0, 1), T.way), u = smooth(0.5, 1, k);
      this.pos.copy(a).lerp(world(round(gate, T.moon, u, u)), smooth(0.5, 0.9, k));
    } else {
      const a = T.a, z = T.end.p, turn = a.angleTo(z), p = round(a, z, s, s), r = T.kind === 'moon' ? RM : R; p.setLength(p.length() + Math.sin(Math.PI * s) * r * 0.35 * smooth(0.02, 1.2, turn));   // a hop, clear of the hills
      this.pos.copy(T.kind === 'moon' ? world(p) : p);
    }
    // First turn to where it is going, by the shortest way; at the end swing into the final view.
    const end = T.to === 'moon' ? W.q.clone().multiply(T.end.q) : T.end.q, link = T.kind === 'link';
    if (link) {
      const d = this.dir, aim = (T.to === 'moon' ? W.p : O).clone().sub(this.pos).normalize(), a = d.angleTo(aim), axis = d.clone().cross(aim); if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0).applyQuaternion(this.q);
      this.q.premultiply(Q().setFromAxisAngle(axis.normalize(), a * next(v => 1 - smooth(0, 0.24, v), x0, x) * (1 - smooth(0.6, 0.75, x)))).normalize();
    }
    this.q.slerp(end, next(v => 1 - (link ? smooth(0.6, 1, v) : ease(v)), x0, x));
    this.keep(); if (x >= 1) this.trip = null;
  }
  // A good place to arrive on the Moon, in its own axes: the Earth low over the horizon in front, craters on the way there, the
  // sun a hand high (long shadows) and not in the eyes. Around new Moon the near side is dark; then a sunny place farther round.
  moonSpot() {
    const s = V().set(...sunDir(space.t)).applyQuaternion(this.moon.q.clone().invert()); let best = null, low = 1e9;
    const rough = (u, f) => { let lo = 1e9, hi = -1e9; for (let i = 1; i < 9; i++) { const p = u.clone().addScaledVector(f, i * 45 / RM).normalize(), z = moonHeight([p.x, p.y, p.z]); lo = Math.min(lo, z); hi = Math.max(hi, z); } return Math.min(26, hi - lo); };
    for (const from of [85, 89, 105, 130]) for (let a = 0; a < 360; a += 10) {
      const c = Math.cos(from * Math.PI / 180), n = Math.sin(from * Math.PI / 180), u = V().set(c, n * Math.sin(a * Math.PI / 180), n * Math.cos(a * Math.PI / 180)), h = Math.asin(clamp(u.dot(s), -1, 1)) * 57.3;
      const f = V().set(1, 0, 0).addScaledVector(u, -u.x).normalize(), into = s.clone().addScaledVector(u, -u.dot(s)).normalize().dot(f), cost = Math.abs(h - 19) + (h < 7 ? 40 : 0) + (from - 85) * 0.7 - rough(u, f) * 0.9 + 30 * smooth(0.3, 1, into) + 8 * Math.abs(u.y);
      if (cost < low) { low = cost; best = { u, f }; }
    }
    const { u, f } = best, d = f.clone().multiplyScalar(Math.cos(0.15)).addScaledVector(u, -Math.sin(0.15)); return { p: u.clone().multiplyScalar(RM + moonHeight([u.x, u.y, u.z]) + 70), q: facing(d, u) };
  }
  homeSpot() {   // over the pampas, looking to the Andes
    const at = (la, lo) => V().set(...dirOfGeo(la, lo)), u = at(-34.75, -59.4), f = at(-34, -66).addScaledVector(u, -at(-34, -66).dot(u)).normalize();
    return { p: u.clone().multiplyScalar(R + 1500), q: facing(f.multiplyScalar(Math.cos(0.42)).addScaledVector(u, -Math.sin(0.42)), u) };
  }
}
