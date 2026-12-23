// The glass satellite and all that the wind can break on it, the two halves of its shell and the silo it comes out of, for "Why does the satellite wear a shell?".
// Round the real parts of Mission 7 (tools/build_rockets.py: glasssat, fairing). Metres; the frame is that of the satellite: origin in the middle of its foot, where the shell begins, too.
// Push: how hard the wind presses, in units of what the satellite can just bear (1: the first feeler is about to snap).
import * as THREE from 'three';
import { Grains } from '../../garage/air.js';
import { lathe, matte, mesh } from '../../garage/things.js';
import { clamp, smooth } from '../../sim/planet.js';

const PI = Math.PI, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), ease = k => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
const u1 = V(), u2 = V(), u3 = V(), q1 = Q(), m1 = new THREE.Matrix4(), one = V(1, 1, 1), up = V(0, 1, 0), tint = new THREE.Color();

// The outline of the shell and of its foot: radius at height y. Then the cushion of air round the bare satellite: over the ball, and out along the plate it stands on.
const TOP = 4.4, SLIM = 2.3, WIDE = 1.25, RHO = (WIDE * WIDE + (TOP - SLIM) ** 2) / (2 * WIDE), foot = y => 1.27 - 0.25 * smooth(-0.1, -0.45, y);
export const shellR = y => y >= TOP ? 0 : y > SLIM ? Math.sqrt(RHO * RHO - (y - SLIM) ** 2) + WIDE - RHO : y > 0 ? WIDE : foot(y);
export const bareR = y => y > 1.6 ? 0 : y > 0.96 ? Math.sqrt(Math.max(0, 0.41 - (y - 0.96) ** 2)) : y > 0 ? 0.64 + 0.7 * smooth(0.66, 0.02, y) : foot(y) + 0.07 * smooth(-0.3, 0, y);

// Something that can come off: it is at home, flies with the wind, lies in the grass, or is on its way back. mid: its middle in its own frame, thin: the axis that points up when it lies flat.
class Loose {
  constructor(home, turn, { mid = V(), thin = V(0, 0, 1), drag = 1.2, r = 0.05 } = {}) { this.hq = turn.clone(); this.mid = mid; this.thin = thin; this.drag = drag; this.r = r; this.home = home.clone().add(u1.copy(mid).applyQuaternion(turn)); this.p = this.home.clone(); this.q = turn.clone(); this.v = V(); this.w = V(); this.p0 = V(); this.q0 = Q(); this.mode = 'home'; this.t = 0; }
  free(vx, vy, vz, spin) { this.mode = 'free'; this.t = 0; this.v.set(vx, vy, vz); this.w.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2).normalize().multiplyScalar(spin); }
  back(wait, sec) { if (this.mode === 'home') return; this.mode = 'back'; this.t = -wait; this.sec = sec; if (this.p.y < -5) this.p.set(this.home.x * 2.5, -5, this.home.z * 2.5); this.p0.copy(this.p); this.q0.copy(this.q); }
  // air(p, out): the wind there, metres a second; floor: how deep the grass lies, or null; pull: what draws it down, m/s². Gives true when it has come home.
  step(dt, push, air, floor, pull) {
    this.t += dt; if (this.mode === 'back') { const k = clamp(this.t / this.sec, 0, 1), e = ease(k); this.p.lerpVectors(this.p0, this.home, e); this.p.y += 0.7 * Math.sin(PI * e); this.q.slerpQuaternions(this.q0, this.hq, Math.min(1, e * 1.15)); if (k < 1) return false; this.mode = 'home'; this.p.copy(this.home); this.q.copy(this.hq); return true; }
    if (this.mode !== 'free') return false; const { p, v, w, q } = this; air(p, u1); v.lerp(u1, 1 - Math.exp(-dt * this.drag * push)); v.y -= pull * dt; p.addScaledVector(v, dt); const l = w.length();
    if (floor !== null && p.y < floor + this.r) { p.y = floor + this.r; v.y = Math.max(0, -0.3 * v.y - 0.5); const s = Math.exp(-dt * 3.2); v.x *= s; v.z *= s; w.multiplyScalar(Math.exp(-dt * 9)); u2.copy(this.thin).applyQuaternion(q); q.premultiply(q1.setFromUnitVectors(u2, u3.set(0, u2.y < 0 ? -1 : 1, 0)).slerp(ID, Math.exp(-dt * 8))); }
    if (l > 0.01) q.premultiply(q1.setFromAxisAngle(u2.copy(w).divideScalar(l), l * dt)); return false;
  }
  // Where the thing itself stands: its own origin, not its middle.
  at(out) { return out.copy(this.mid).applyQuaternion(this.q).multiplyScalar(-1).add(this.p); }
}
const ID = Q();

// Thin springy rods with a ball at the end. In its own frame a rod stands at the origin and leans in the plane of x (outward) and y (up); the wind bends it like a fishing rod. lean: its lean when nothing
// pushes (0: straight up, PI/2: straight out), wind: where the wind goes, as such an angle.
const PARTS = 8;
export class Rods {
  constructor(parent, list) {
    this.all = list.map((o, j) => { const a = o.turn, q = Q().setFromAxisAngle(up, a), it = { ...o, j, x: 0, v: 0, s: 0, sv: 0, loose: new Loose(V(...o.at), q, { mid: V(Math.sin(o.lean) * o.len / 2, Math.cos(o.lean) * o.len / 2, 0), drag: 1.5, r: 0.06 }), P: Array.from({ length: PARTS + 1 }, () => V()) }; return it; }); const n = list.length;
    this.rod = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 7, 1, true).translate(0, 0.5, 0), matte('#ffffff'), n * PARTS); this.ball = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), matte('#ffffff'), n); for (const m of [this.rod, this.ball]) { m.frustumCulled = false; m.castShadow = true; parent.add(m); }
    this.all.forEach((r, j) => { for (let i = 0; i < PARTS; i++) this.rod.setColorAt(j * PARTS + i, tint.set(r.wire || '#e9edf0')); this.ball.setColorAt(j, tint.set(r.color)); }); this.draw();
  }
  bend(r, dt, push, t) {   // two springs: over in its own plane, and a little to the side
    const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n, gust = 1 + 0.16 * Math.sin(t * 31 + r.j * 2) * Math.sin(t * 13 + r.j); for (let i = 0; i < n; i++) { const m = r.lean + 0.75 * r.x; r.v += (push * 300 * gust * Math.sin(r.wind - m) - 350 * r.x - 11 * r.v) * h; r.x += r.v * h; r.sv += (push * 26 * Math.sin(t * 37 + r.j * 3) - 420 * r.s - 9 * r.sv) * h; r.s += r.sv * h; }
  }
  draw() {
    for (const r of this.all) { const l = r.len / PARTS, o = r.loose, P = r.P; P[0].set(0, 0, 0); for (let i = 0; i < PARTS; i++) { const f = 1 - (1 - (i + 0.5) / PARTS) ** 2, a = r.lean + r.x * f; u1.set(Math.sin(a), Math.cos(a), r.s * f).normalize(); P[i + 1].copy(P[i]).addScaledVector(u1, l); }
      o.at(u3); for (let i = 0; i <= PARTS; i++) P[i].applyQuaternion(o.q).add(u3); for (let i = 0; i < PARTS; i++) { u1.subVectors(P[i + 1], P[i]); const d = u1.length() || 1e-4; q1.setFromUnitVectors(up, u1.divideScalar(d)); const w = r.r * (1 - 0.45 * i / PARTS); this.rod.setMatrixAt(r.j * PARTS + i, m1.compose(P[i], q1, u2.set(w, d * 1.03, w))); } this.ball.setMatrixAt(r.j, m1.compose(P[PARTS], ID, u2.setScalar(r.ball))); }
    this.rod.instanceMatrix.needsUpdate = this.ball.instanceMatrix.needsUpdate = true;
  }
}

// ---------- The satellite ----------
// Its ball is an icosahedron: twenty panes, each of four small facets, between golden tubes. Fifteen of them can pop out (five sit in its foot).
const pol = (r, a, y) => V(r * Math.sin(a * PI / 180), y, r * Math.cos(a * PI / 180)), K5 = 2 / Math.sqrt(5), KNOBS = [V(0, 1, 0), ...[0, 1, 2, 3, 4].map(k => pol(K5, 72 * k, K5 / 2)), ...[0, 1, 2, 3, 4].map(k => pol(K5, 72 * k + 36, -K5 / 2)), V(0, -1, 0)];
const FACES = [0, 1, 2, 3, 4].flatMap(k => { const n = (k + 1) % 5; return [[0, 1 + k, 1 + n], [1 + k, 6 + k, 1 + n], [6 + k, 6 + n, 1 + n]]; }), BALL = 0.6, MID = V(0, 0.96, 0);
function pane() {   // one pane in a frame of its own: origin in its middle, z outward; and its white edge
  const a = pol(1, 0, 0), f = FACES[0].map(i => KNOBS[i].clone().multiplyScalar(BALL)), c = V().add(f[0]).add(f[1]).add(f[2]).divideScalar(3), z = c.clone().normalize(), x = V().subVectors(f[1], f[0]).normalize(), y = V().crossVectors(z, x), loc = p => { a.subVectors(p, c); return [a.dot(x) * 0.95, a.dot(y) * 0.95, a.dot(z)]; }, mid = (i, j) => V().addVectors(f[i], f[j]).normalize().multiplyScalar(BALL), P = [f[0], f[1], f[2], mid(0, 1), mid(1, 2), mid(2, 0)].map(loc);
  const flat = V().crossVectors(V().subVectors(f[1], f[0]), V().subVectors(f[2], f[0])).dot(z) > 0, T = [[0, 3, 5], [1, 4, 3], [2, 5, 4], [3, 4, 5]].map(t => flat ? t : [t[0], t[2], t[1]]), geo = tri => { const g = new THREE.BufferGeometry(), p = []; for (const t of tri) for (const v of t) p.push(...v); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(p.length).fill(1), 3)); g.computeVertexNormals(); return g; };
  const ring = [0, 3, 1, 4, 2, 5].map(i => P[i]), inn = ring.map(p => { const l = Math.hypot(p[0], p[1]), k = 1 - 0.03 / l; return [p[0] * k, p[1] * k, p[2]]; }), E = []; for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, lift = p => [p[0], p[1], p[2] + 0.004]; E.push([ring[i], ring[j], inn[j]].map(lift), [ring[i], inn[j], inn[i]].map(lift)); }
  return { glass: geo(T.map(t => t.map(i => P[i]))), edge: geo(E) };
}
export class Satellite {
  // on(kind, i): called when something comes off ('rod', 'wing', 'pane') or is back in its place ('home')
  constructor(parent, view, on) {
    const g = this.g = new THREE.Group(), it = this.it = view.make('glasssat', false); this.on = on; parent.add(g); g.add(it.g); let glass = null; it.g.traverse(o => { if (o.isMesh) { o.userData.shared = true; if (o.userData.mat === 'glass') { glass = o; o.visible = false; } } });
    // The panes. The higher they sit, the harder the wind hits them.
    const geo = pane(), m = glass.material.clone(); m.side = THREE.DoubleSide; m.vertexColors = true; this.glass = new THREE.InstancedMesh(geo.glass, m, 15); this.edge = new THREE.InstancedMesh(geo.edge, matte('#f2fdff', { side: THREE.DoubleSide, emissive: '#cfeaf4', emissiveIntensity: 0.25 }), 15); for (const o of [this.glass, this.edge]) { o.frustumCulled = false; g.add(o); } this.edge.castShadow = true;
    this.panes = FACES.map((f, i) => { const c = V(), P = f.map(j => KNOBS[j]); for (const p of P) c.addScaledVector(p, BALL / 3); const z = c.clone().normalize(), x = V().subVectors(P[1], P[0]).normalize(), y = V().crossVectors(z, x), q = Q().setFromRotationMatrix(m1.makeBasis(x, y, z)), row = i % 3; return { i, n: z, y: c.y, front: z.z, bear: [1.3, 2.05, 2.75][row] + 0.17 * ((i * 7) % 5), hurt: 0, glow: 0, loose: new Loose(c.add(MID), q, { drag: 1.9, r: 0.02 }) }; });
    this.last = this.panes.reduce((a, b) => b.front - Math.abs(b.y) * 0.6 > a.front - Math.abs(a.y) * 0.6 ? b : a);   // the one right in front, for the pause before the last sound
    // Four long feelers, and the two wings with solar cells on their hinges.
    const C = ['#ff5a45', '#ffc22e', '#58c46a', '#ff8a2a']; this.rods = new Rods(g, [45, 135, 225, 315].map((a, i) => ({ at: [0.31 * Math.sin(a * PI / 180), 0.27, 0.31 * Math.cos(a * PI / 180)], turn: (a - 90) * PI / 180, lean: 0.24, wind: 2.6, len: 1.62, r: 0.014, ball: 0.062, color: C[i], bear: [1, 1.12, 1.18, 1.06][i], hurt: 0 })));
    this.wings = [-1, 1].map((s, i) => { const o = it.kids[s < 0 ? 'panel_l' : 'panel_r']; return { s, o, a: 0, v: 0, bear: [1.55, 2.1][i], loose: new Loose(o.position, o.quaternion, { mid: V(0.015 * s, 0.67, 0), thin: V(1, 0, 0), drag: 1.7, r: 0.05 }), hinge: o.position.clone() }; }); this.open = this.spread = 0; this.wait = 0; this.joke = false; this.total = 15 + 4 + 2; this.t = 0; this.paint(); this.place();
  }
  get gone() { let n = 0; for (const p of this.panes) if (p.loose.mode === 'free') n++; for (const r of this.rods.all) if (r.loose.mode === 'free') n++; for (const w of this.wings) if (w.loose.mode === 'free') n++; return n; }
  get whole() { return this.panes.every(p => p.loose.mode === 'home') && this.rods.all.every(r => r.loose.mode === 'home') && this.wings.every(w => w.loose.mode === 'home'); }
  tired(o, push, dt) { o.hurt = push > o.bear ? o.hurt + dt / (0.24 + 1.25 * o.bear / push) : Math.max(0, o.hurt - 2 * dt); return o.hurt >= 1 && this.wait <= 0; }   // what is pressed too hard holds on for a moment; the weak things go first
  pop(p) { const n = p.n; p.loose.free(n.x * 3.4 + (Math.random() - 0.5), n.y * 1.5 + 1.8, n.z * 3.4 + (Math.random() - 0.5), 5 + Math.random() * 6); p.hurt = 0; this.wait = 0.075; this.on('pane', p.i); }
  // All that is missing comes back, one after the other, the last one first.
  mend(sec = 0.55, gap = 0.06) { let i = 0; const go = l => { if (l.mode === 'free') l.back(gap * i++, sec); }; for (const w of this.wings) { go(w.loose); w.a = w.v = 0; } for (const r of this.rods.all) { go(r.loose); r.hurt = 0; } for (const p of [...this.panes].sort((a, b) => a.y - b.y)) go(p.loose); this.open = 0; return gap * i + sec; }
  light(i, k = 1) { this.panes[i].glow = k; }
  // push: of the wind on it (0 under its shell) · air, floor, pull: see Loose
  step(dt, push, air, floor, pull, t) {
    this.t = t; this.wait -= dt; this.spread = this.open ? Math.min(1, this.spread + dt / 1.3) : Math.max(0, this.spread - dt / 0.5); const all = this.rods.all;
    for (const r of all) { const l = r.loose; if (l.mode === 'home') { this.rods.bend(r, dt, push, t); if (this.tired(r, push, dt)) { l.free(Math.sin(r.turn + PI / 2) * 2, 1.5, Math.cos(r.turn + PI / 2) * 2, 4); this.wait = 0.1; r.hurt = 0; this.on('rod', r.j); } } else { if (l.mode === 'free') this.rods.bend(r, dt, 0.35 * Math.sin(t * 11 + r.j), t); else { r.x *= Math.exp(-dt * 9); r.s *= Math.exp(-dt * 9); } if (l.step(dt, push, air, floor, pull)) this.on('home', 15 + r.j); } }
    for (const w of this.wings) { const l = w.loose; if (l.mode === 'home') {
      // Upright they stand edge on to the wind, like a flag held at the wrong end: as soon as they tip a little, it throws them over. Spread out it presses on their whole face.
      const rest = ease(this.spread) * PI / 2, k = lerp(60 * w.bear, 270, this.spread), n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n; for (let i = 0; i < n; i++) { w.v += (push * 60 * Math.sin(Math.min(w.a, 3) + 0.05 + 0.04 * Math.sin(t * 43 + w.s)) - k * (w.a - rest) - lerp(9, 26, this.spread) * w.v) * h; w.a += w.v * h; } if (w.a - rest > lerp(1.6, 0.45, this.spread)) { this.swing(w); l.p.copy(l.mid).applyQuaternion(w.o.quaternion).add(w.hinge); l.q.copy(w.o.quaternion); l.free(w.s * 3, -1, (Math.random() - 0.5) * 2, 7); w.a = w.v = 0; this.on('wing', w.s); } }
    else if (l.step(dt, push, air, floor, pull)) { w.a = w.v = 0; this.on('home', 19 + (w.s + 1) / 2); } }
    let lit = false; for (const p of this.panes) { const l = p.loose; if (l.mode === 'home') { if (!(this.joke && p === this.last) && this.tired(p, push, dt)) this.pop(p); } else if (l.step(dt, push, air, floor, pull)) this.on('home', p.i); if (p.glow > 0) { p.glow = Math.max(0, p.glow - dt * 1.7); lit = true; } } if (lit || this.lit) this.paint(); this.lit = lit;
    const j = 0.012 * Math.min(2.2, push); this.g.position.set(j * Math.sin(t * 91), j * 0.6 * Math.sin(t * 77 + 1), j * Math.sin(t * 83 + 2)); this.place();
  }
  swing(w) { w.o.quaternion.copy(w.loose.hq).multiply(q1.setFromAxisAngle(u1.set(0, 0, -w.s), w.a)); }
  paint() { for (const p of this.panes) { const k = p.glow; tint.setRGB(1 + 1.5 * k, 1 + 1.35 * k, 1 + 0.7 * k); this.glass.setColorAt(p.i, tint); tint.setRGB(1, 1 - 0.06 * k, 1 - 0.4 * k); this.edge.setColorAt(p.i, tint); } this.glass.instanceColor.needsUpdate = this.edge.instanceColor.needsUpdate = true; }
  place() {
    for (const p of this.panes) { const l = p.loose, r = l.mode === 'home' ? 0.05 * p.hurt : 0; q1.setFromAxisAngle(u1.set(1, 0, 0), r * Math.sin(this.t * 67 + p.i * 2)).premultiply(l.q); m1.compose(l.p, q1, one); this.glass.setMatrixAt(p.i, m1); this.edge.setMatrixAt(p.i, m1); } this.glass.instanceMatrix.needsUpdate = this.edge.instanceMatrix.needsUpdate = true;
    for (const w of this.wings) { if (w.loose.mode === 'home') { w.o.position.copy(w.hinge); this.swing(w); } else { w.o.quaternion.copy(w.loose.q); w.loose.at(w.o.position); } } this.rods.draw();
  }
}

// ---------- The shell ----------
// Two halves, one to the right (side 1) and one to the left. They stand in the grass, come and clap together round the satellite, open like a flower, or are torn off.
export class Shell {
  constructor(parent, view, { x = 3, z = -1.3, y = -1.05 } = {}) {
    const it = view.make('fairing', false), k = it.kids; it.g.traverse(o => { if (o.isMesh) o.userData.shared = true; }); this.halves = [1, -1].map(s => { const name = s > 0 ? 'a' : 'b', body = k['fairing_' + name], g = new THREE.Group(), mid = V(0, 2, 0.62 * s), dock = Q().setFromAxisAngle(up, PI / 2), turn = Q().setFromAxisAngle(up, s > 0 ? PI - 0.5 : 0.5); g.add(body); body.position.copy(mid).multiplyScalar(-1); parent.add(g); const at = q => mid.clone().applyQuaternion(q);
      return { s, g, hinge: k['shell_' + name], dock, turn, home: at(dock), gate: at(dock).add(V(2 * s, 0.12, 0)), lawn: at(turn).add(V(x * s, y, z)), p0: V(), q0: Q(), v: V(), w: 0, w2: 0 }; }); this.mode = 'lawn'; this.t = 0; this.k = 0; this.a = 0; for (const h of this.halves) { h.g.position.copy(h.lawn); h.g.quaternion.copy(h.turn); }
  }
  show(on) { for (const h of this.halves) h.g.visible = on; }
  get on() { return this.mode === 'on'; } get off() { return this.mode === 'free' || this.mode === 'away' || this.mode === 'lawn'; }
  close(sec = 1.05) { this.mode = 'closing'; this.t = 0; this.sec = sec; this.a0 = this.a; for (const h of this.halves) { if (!h.g.visible) h.g.position.set(4.2 * h.s, -6.5, 0.4); h.g.visible = true; h.p0.copy(h.g.position); h.q0.copy(h.g.quaternion); } }
  drop(hard) { this.mode = 'open'; this.hard = hard; this.t = 0; }
  // Gives true in the moment in which it claps shut.
  step(dt, push, air, floor, pull) {
    this.t += dt; const { t } = this;
    if (this.mode === 'closing') { const k = clamp(t / this.sec, 0, 1), a = ease(clamp(k / 0.68, 0, 1)), b = clamp((k - 0.66) / 0.34, 0, 1), c = b * b; this.a = this.a0 * (1 - a); for (const h of this.halves) { h.g.position.lerpVectors(h.p0, h.gate, a).lerp(h.home, c); h.g.position.y += 1.1 * Math.sin(PI * a) * (1 - b); h.g.quaternion.slerpQuaternions(h.q0, h.dock, a); } this.turn(); if (k >= 1) { this.mode = 'on'; this.a = 0; this.turn(); return true; } }
    else if (this.mode === 'open') {   // four small bolts let go: like a flower in thin air, in thick air the wind tears it open
      this.a = this.hard ? Math.min(1.45, t * 13) : 1.25 * (1 - Math.exp(-2.6 * t * t)); this.turn(); if (this.a > (this.hard ? 1.3 : 1.12)) { this.mode = 'free'; this.t = 0; for (const h of this.halves) { h.v.set(h.s * (this.hard ? 5 : 1.5), this.hard ? 1 : 0.7, this.hard ? -1.5 : -0.5); h.w = -h.s * (this.hard ? 3.5 : 0.42); h.w2 = this.hard ? 1.5 * h.s : 0.22; } } }
    else if (this.mode === 'free') { let seen = false; for (const h of this.halves) { const p = h.g.position; air(p, u1); h.v.lerp(u1, 1 - Math.exp(-dt * 0.9 * push)); h.v.y -= (this.hard ? pull : 1.9) * dt; p.addScaledVector(h.v, dt); h.g.quaternion.premultiply(q1.setFromAxisAngle(u2.set(0, 0, 1), h.w * dt)).premultiply(q1.setFromAxisAngle(u2.set(1, 0, 0), h.w2 * dt)); if (floor !== null && p.y < floor + 0.8) { p.y = floor + 0.8; h.v.set(h.v.x * 0.5, 0, h.v.z * 0.5); h.w *= 0.5; } if (p.y > -13) seen = true; else h.g.visible = false; } if (!seen) this.mode = 'away'; }
    return false;
  }
  turn() { for (const h of this.halves) h.hinge.rotation.x = h.s * this.a; }
}

// The shell as if one could look through it: hardly there where one looks straight at it, a clear line round its outline. fill 1: painted all over, for the moment in which the real one steps aside.
export class Ghost {
  constructor(fx) {
    const P = []; for (let i = 0; i <= 34; i++) { const y = TOP * (1 - (1 - i / 34) ** 1.35); P.push([Math.max(0.001, shellR(Math.min(y, TOP - 0.001)) + 0.004), y]); } this.u = { uA: { value: 0 }, uFill: { value: 0 } };
    this.mesh = new THREE.Mesh(lathe(P, 56), fx.material(`out vec3 vN, vE; out float vY;
      void main() { vec3 transformed = position;
        #include <project_vertex>
        vN = (modelViewMatrix * vec4(normal, 0.0)).xyz; vE = -mvPosition.xyz; vY = position.y; }`, `in vec3 vN, vE; in float vY; uniform float uA, uFill;
      void main() { float e = 1.0 - abs(dot(normalize(vN), normalize(vE))), rim = pow(e, 1.9); vec3 c = vY > 3.58 || (vY > 1.87 && vY < 1.99) ? vec3(0.93, 0.30, 0.20) : vec3(1.0, 0.975, 0.91); c = mix(c, vec3(0.27, 0.31, 0.37), smoothstep(0.80, 0.93, e) * (1.0 - uFill)); float a = uA * mix(0.08 + 0.80 * rim, 1.0, uFill) * seen(); if (a < 0.004) discard; col = shown(c, a); }`, this.u)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false; this.k = 0; this.goal = 0; fx.add(this);
  }
  // go(1): look through it, go(0): the real one again. real(on): shows or hides the real shell.
  go(k) { this.goal = k; }
  step(dt, at, real) { const was = this.k; if (this.k === this.goal) { if (this.k) this.mesh.position.copy(at); return; } this.k = clamp(this.k + Math.sign(this.goal - this.k) * dt / 0.7, 0, 1); const k = this.k; this.mesh.visible = k > 0; this.mesh.position.copy(at); this.u.uA.value = clamp(k / 0.25, 0, 1); this.u.uFill.value = 1 - smooth(0.3, 1, k); if ((was < 0.28) !== (k < 0.28)) real(k < 0.28); }
  update() {} dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// Grass and bits of straw that the wind sweeps away over the lawn, out from under the machine.
export class Sweep {
  constructor(fx, max = 90) { this.g = fx.add(new Grains(fx, { max, stretch: 0.035, px: 1.2, order: 2, shine: 0, soft: 0.3 })); this.p = Array.from({ length: max }, () => ({ t: 9, l: 1 })); }
  step(dt, wind, x0, y0) { const C = [[0.62, 0.75, 0.26], [0.95, 0.84, 0.45], [0.45, 0.62, 0.22]]; let n = 0; for (let i = 0; i < this.p.length; i++) { const p = this.p[i]; p.t += dt; if (p.t > p.l) { if (Math.random() > wind * dt * 9) continue; p.t = 0; p.l = 0.5 + Math.random() * 0.5; p.a = Math.random() * TAU; p.r = 2.1 + Math.random() * 0.7; p.v = (7 + 6 * Math.random()) * wind; p.y = 0.05 + Math.random() * 0.12; p.u = 0.4 + Math.random() * 1.3; p.c = C[i % 3]; p.s = 0.022 + Math.random() * 0.025; } p.r += p.v * dt; p.v *= Math.exp(-dt * 0.8); p.y += p.u * dt; const c = Math.cos(p.a), s = Math.sin(p.a), k = p.t / p.l; this.g.set(n++, x0 + c * p.r, y0 + p.y, s * p.r, p.s, c * p.v, p.u, s * p.v, p.c[0], p.c[1], p.c[2], Math.min(1, k * 6) * (1 - k * k), 0); } this.g.count = n; this.g.sync(); }
}

// The silo: a ring of concrete with yellow and black stripes round a dark hole, out of which the rocket comes. Origin on the grass.
export function silo(r = 1.44) {
  const g = new THREE.Group(); mesh(lathe([[r + 0.66, -0.3], [r + 0.62, 0.22], [r + 0.5, 0.34], [r + 0.07, 0.34], [r, 0.26], [r, -0.3]], 64), matte('#ece6d8'), g); const hole = mesh(new THREE.CircleGeometry(r + 0.02, 48).rotateX(-PI / 2), matte('#161c25'), g, false); hole.position.y = 0.045; hole.receiveShadow = false;
  const P = [], C = [], n = 26, a = r + 0.1, b = r + 0.47, y = 0.346, cs = ['#ffc22e', '#232b35'].map(c => new THREE.Color(c)), at = (q, w) => [Math.sin(w) * q, y, Math.cos(w) * q]; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const w = (i + j / 4) / n * TAU, e = w + TAU / n / 4, s = 0.12, c = cs[i % 2]; for (const p of [at(a, w), at(b, w + s), at(b, e + s), at(a, w), at(b, e + s), at(a, e)]) { P.push(...p); C.push(c.r, c.g, c.b); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals(); const s = mesh(geo, matte('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), g); s.castShadow = false; return g;
}
