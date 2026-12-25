// What the parts do when you look inside (inside.js). An act: { box: [half width, lowest, highest] round the part's zero, scale, label (its button), hold,
// models, make(I, …models) }. make gives { core (the cut-open thing that shows after the half turn), begin, press(on), drag(m), drop, update(dt), end }.
import * as THREE from 'three';
import { Flecks } from '../garage/air.js';
import { EdgeFire } from '../garage/solidAir.js';
import { BoreBlock, fuelMaterial } from '../garage/solidFuel.js';
import { CONTOUR, G0, G1, LEN } from '../garage/solidMotorView.js';
import { Burner } from '../garage/liquidRig.js';
import { MEDIUM, WIDE } from '../garage/liquidShape.js';
import { SEP, SHAKE, airAt } from '../garage/vacuumRace.js';
import { AIR } from '../sim/size.js';
import { Flutter, shell, spread as fan } from '../garage/vacuumRig.js';
import { HOT, Stream } from '../garage/stream.js';
import { Arrow, matte, mesh, paint } from '../garage/things.js';
import { Duct, rocketFlow } from '../sim/duct.js';
import { canopy } from './pieces.js';
import { SZ } from './inside.js';

const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, V = new THREE.Vector3(), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), S3 = new THREE.Vector3(), phone = () => Math.min(innerWidth, innerHeight) < 520;
// Turns a hinged piece of a rocket part (its axis is in the model).
export function hinge(o, deg) { if (!o) return; if (!o.userData.q0) { o.userData.q0 = o.quaternion.clone(); o.userData.ax = o.userData.axis ? new THREE.Vector3(...o.userData.axis).normalize() : new THREE.Vector3(1, 0, 0); } o.quaternion.copy(o.userData.q0).multiply(Q.setFromAxisAngle(o.userData.ax, deg * PI / 180)); }
// The same, and then turned about its own long axis: a sun panel that looks for the sun.
const X = new THREE.Vector3(1, 0, 0), panel = (o, deg, sun) => { if (!o) return; hinge(o, deg); if (sun) o.quaternion.premultiply(Q.setFromAxisAngle(X, sun)); };
const drop = g => { g.removeFromParent(); g.traverse(o => { if (o.isMesh && !o.userData.shared) { o.geometry.dispose(); for (const m of [].concat(o.material)) if (!m.userData.shared) m.dispose(); } }); };
// A post in front of the pad to stand things on, with its top y metres over the part's zero.
function post(I, y, r = 0.55) { const g = new THREE.Group(); mesh(new THREE.CylinderGeometry(r, r * 0.8, 0.16, 40), paint('#6d7a8a'), g).position.y = -0.08; mesh(new THREE.CylinderGeometry(0.14, 0.19, 14, 18), paint('#8b96a5'), g).position.y = -7.1; g.position.set(0, I.y + y, SZ); I.yard.root.add(g); return g; }
const extra = (I, id) => { const it = I.yard.view.make(id); it.g.traverse(o => { if (o.isMesh) o.userData.shared = true; }); I.turn.add(it.g); return it; };

// ---------- Tanks: two liquids that slosh ----------
class Drink {
  constructor(parent, col, lit, y0, full, max, R = 0.9) {
    Object.assign(this, { y0, full, max, R, a: 0, v: 0, b: 0, w: 0 }); const N = this.N = 48, K = this.K = 7, geo = (rows, n) => { const g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rows * (N + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rows * (N + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage)); for (let r = 0; r < rows - 1; r++) for (let i = 0; i < N; i++) { const p = r * (N + 1) + i, q = p + N + 1; ix.push(p, p + 1, q, p + 1, q + 1, q); } g.setIndex(ix); void n; return g; };
    this.side = mesh(geo(2), matte(col, { side: THREE.DoubleSide, emissive: col, emissiveIntensity: 0.16 }), parent); this.cap = mesh(geo(K), matte(lit, { side: THREE.DoubleSide, emissive: lit, emissiveIntensity: 0.2 }), parent); this.side.frustumCulled = this.cap.frustumCulled = false; this.put();
  }
  level(x, z) { return clamp(this.y0 + this.full + x * this.a + this.b * Math.sin(x * 5.2 / this.R) * 0.5 + this.b * 0.35 * Math.cos(z * 4 + x * 3), this.y0 + 0.06, this.max); }
  // push: how hard the tank is being pulled aside (m/s²) · w0: the wave's own speed · z: how soon it calms down
  step(push, dt, w0, z) { const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-w0 * w0 * (this.a + clamp(push / 9.81, -2.6, 2.6)) - 2 * z * w0 * this.v) * h; this.a = clamp(this.a + this.v * h, -1.15, 1.15); this.w += (-this.b * 90 - this.w * 2.6 - this.v * 1.9) * h; this.b = clamp(this.b + this.w * h, -0.2, 0.2); } }
  put() {
    const { N, K, R, y0 } = this, p = this.side.geometry.attributes.position, n = this.side.geometry.attributes.normal, c = this.cap.geometry.attributes.position, m = this.cap.geometry.attributes.normal; for (let i = 0; i <= N; i++) { const a = i / N * 2 * PI, s = Math.sin(a), k = Math.cos(a), top = this.level(s * R, k * R); p.setXYZ(i, s * R, y0, k * R); p.setXYZ(N + 1 + i, s * R, top, k * R); n.setXYZ(i, s, 0, k); n.setXYZ(N + 1 + i, s, 0, k); for (let r = 0; r < K; r++) { const q = R * (1 - r / (K - 1)), j = r * (N + 1) + i; c.setXYZ(j, s * q, this.level(s * q, k * q), k * q); V.set(-this.a, 1, 0).normalize(); m.setXYZ(j, V.x, V.y, V.z); } } for (const a of [p, n, c, m]) a.needsUpdate = true;
  }
}
class Drops {   // what splashes up at the wall
  constructor(parent, n = 34) { this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 10, 8), matte('#ffffff'), n); this.m.frustumCulled = false; this.m.castShadow = false; this.n = n; this.p = []; parent.add(this.m); this.c = new THREE.Color(); for (let i = 0; i < n; i++) { this.m.setMatrixAt(i, M4.makeScale(0, 0, 0)); this.m.setColorAt(i, this.c); } }
  add(D, side, v, col) { if (this.p.length >= this.n) return; const z = (Math.random() - 0.2) * 0.8, x = side * Math.sqrt(Math.max(0.05, 0.74 - z * z)); this.p.push({ D, x, y: D.level(x, z), z, vx: -side * (0.3 + Math.random() * 1.3), vy: v * (0.6 + 0.7 * Math.random()), t: 0, r: 0.6 + Math.random() * 0.9, col }); }
  step(dt) { this.p = this.p.filter(q => { q.t += dt; q.vy -= 9.81 * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.y > q.D.max - 0.05) { q.y = q.D.max - 0.05; q.vy = -0.2; } const l = Math.hypot(q.x, q.z); if (l > 0.86) { q.x *= 0.86 / l; q.vx *= -0.3; } return q.t < 1.6 && (q.vy > 0 || q.y > q.D.level(q.x, q.z)); }); for (let i = 0; i < this.n; i++) { const q = this.p[i]; this.m.setMatrixAt(i, q ? M4.makeScale(q.r, q.r, q.r).setPosition(q.x, q.y, q.z) : M4.makeScale(0, 0, 0)); if (q) this.m.setColorAt(i, this.c.set(q.col)); } this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; }
}
function tank(I, big) {
  const L = I.L, core = new THREE.Group(), h = big ? 7 : 2.8, mid = h * 0.485, steel = paint('#b4bec8', { metalness: 0.3, roughness: 0.4 }), cream = paint('#f4ead6', { side: THREE.DoubleSide }), wall = shell([[0, 0.93, 1], [h, 0.93, 1]], { inside: matte('#dbe6ec', { side: THREE.DoubleSide }), skin: cream, cut: matte('#d5402e', { side: THREE.DoubleSide }) }); wall.rotation.z = PI / 2; core.add(wall);
  const disc = (y, t, r = 0.985) => { mesh(new THREE.CylinderGeometry(r, r, t, 48), steel, core).position.y = y; }; disc(0.11, 0.22); disc(h - 0.11, 0.22); disc(mid, 0.18); const O = new Drink(core, '#4aa8f2', '#a8dcff', mid + 0.09, (h - 0.22 - mid - 0.09) * 0.66, h - 0.26), F = new Drink(core, '#ff8f1f', '#ffc46b', 0.22, (mid - 0.31) * 0.70, mid - 0.13), drops = new Drops(core);
  if (big) for (const [a, b] of [[0.22, mid - 0.09], [mid + 0.09, h - 0.22]]) for (let i = 1; i < 4; i++) mesh(new THREE.TorusGeometry(0.925, 0.042, 8, 52).rotateX(PI / 2), steel, core).position.y = lerp(a, b, i / 4);
  const g = new THREE.Mesh(new THREE.CylinderGeometry(0.985, 0.985, h - 0.4, 48, 1, true, -PI / 2, PI), new THREE.MeshLambertMaterial({ color: '#dff3ff', transparent: true, opacity: 0.13, depthWrite: false })); g.position.y = h / 2; g.renderOrder = 3; core.add(g); const shine = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }); for (const [a, w, y0, y1] of [[-0.78, 0.13, 0.30, h - 0.36], [-0.56, 0.045, 0.30, h - 0.36], [0.92, 0.05, h * 0.55, h - 0.36]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.992, 0.992, y1 - y0, 6, 1, true, a, w), shine); m.position.y = (y0 + y1) / 2; m.renderOrder = 4; core.add(m); }
  const st = { v: 0, to: 0, quiet: 0 }, max = innerWidth < innerHeight ? 0.95 : big ? 1.5 : 1.7; let last = 0; const A = {
    core, begin() { st.v = 5; L.grip('act', () => I.point(0, h * 0.5, 1.05), { start: () => { I.held = true; }, move: dx => A.drag(dx * I.per), end: () => { I.held = false; } }, 'h'); },
    drag(m) { st.to = clamp(st.to + m, -max, max); A.moved = true; },
    update(dt) {
      if (!I.held) st.to *= Math.exp(-dt * 5); const w = 11, a0 = st.v, pull = (st.to - I.x) * w * w - 2 * 0.55 * w * st.v - (O.a + F.a) * 5.5; st.v += pull * dt; I.x += st.v * dt; const acc = (st.v - a0) / Math.max(dt, 1e-3), W = 4.5; for (const D of [O, F]) { const s0 = Math.sign(D.v); D.step(acc * 0.85, dt, D === O ? W : W * 1.04, big ? 0.24 : 0.05); if (s0 && Math.sign(D.v) !== s0 && Math.abs(D.a) > 0.30) { const k = Math.min(1, Math.abs(D.a)); L.play('splash', 0.10 + 0.22 * k, 1.5 - 0.3 * k); for (let i = 0; i < Math.round(9 * k); i++) drops.add(D, Math.sign(D.a), 1.2 + 2.2 * k, D === O ? '#a8dcff' : '#ffb04d'); } D.put(); }
      drops.step(dt); last = Math.max(last * Math.exp(-dt), Math.abs(F.a)); if (A.moved && last > 0.42) { I.learn(0.9); L.untag('act'); }
    }, end() { drop(core); } };
  return A;
}

// ---------- The cut-open liquid engine ----------
function burner(I, M, wide) {
  const L = I.L, s = wide ? 1.0 : 1.28, core = new THREE.Group(), e = new THREE.Group(), N = M?.nodes || {}, top = wide ? 2.6 : 2.0, yt = top - 0.2 - 2.02 * s; e.rotation.z = -PI / 2; e.scale.setScalar(s); e.position.y = yt; core.add(e); for (const n of ['chamber', 'injector', 'bell_m', ...(wide ? ['bell_l'] : [])]) if (N[n]) e.add(N[n].clone(true));
  mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.2, 48), paint('#cf3a2c'), core).position.y = top - 0.1; for (const [q, c] of [[-1, '#ff8f1f'], [1, '#4aa8f2']]) mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.82, top - 0.15], [0.82, top - 0.62], [0.74, top - 0.86], [0.42 * s, top - 0.92]].map(p => new THREE.Vector3(p[0] * q, p[1], -0.1))), 30, 0.085, 12), paint(c), core);
  const spray = N.injector?.userData.spray, B = new Burner(L, { at: I.point(0, yt), scale: s, turn: -PI / 2, bell: wide ? WIDE : MEDIUM, after: wide ? 4.6 : 3.4, holes: spray?.length ? spray.map(q => [q[1], q[2], q[6]]) : null, ...(wide ? { sep: SEP, shake: SHAKE } : {}) }); B.wet = false; const flap = wide ? new Flutter(B.S) : null; if (wide) { B.shape = (D, info) => fan(D, info, B.pa); B.sway = (m, x) => flap.sway(m, x); } const st = { v: 0, h: 0, was: false, on: 0 }; const light = on => { B.open(on, on); if (on) { B.spark(); L.play('spark', 0.5); } };
  return {
    core, top, B, begin() { if (wide) light(true); }, press(on) { st.hold = on; if (!wide) light(on); else if (on) L.play('servo', 0.2, 0.8); },
    update(dt) {
      if (wide) { st.h = clamp(st.h + (st.hold && B.lit ? 340 : -300) * AIR * dt, 0, 1300 * AIR); B.pa = Math.max(0.004, airAt(st.h)); I.space = soft(260 * AIR, 950 * AIR, st.h); L.tag('act', st.h > 990 * AIR ? 'space' : `${Math.round(st.h / 50) * 50} m up`, () => I.point(-1.15, top - 1.1, 0.4), { side: 'l', col: '#9fdcff' }); if (st.h > 1150 * AIR && !I.told) { L.shout('It fits!', 'good small', 1.6); L.play('checkpoint', 0.45); I.learn(0.5); } }
      if (B.lit && !st.was) { L.play('ignition', 0.5, 1.1); L.rig.shake = 0.5; } st.was = B.lit; st.on = B.lit ? st.on + dt : 0; if (!wide && st.on > 0.9) I.learn(0.1); if (B.wantF && !B.lit && B.pile > 0.35) B.spark(); const up = 0.5 * B.push * (1 - 0.35 * +wide); st.v += ((up - I.lift) * 120 - st.v * 9) * dt; I.lift += st.v * dt; I.x = 0.012 * B.k * Math.sin(L.t * 53); B.S.at.copy(I.point(0, yt)); flap?.step(dt, !!B.info?.off && B.k > 0.4, B.info?.xs || 0); B.step(dt); L.loop('rocket', 0.5 * Math.min(1, B.k * 1.2) * (wide ? 0.25 + 0.75 * B.pa : 1), 0.95, 0.08); if (B.k > 0.4) L.rig.shake = Math.max(L.rig.shake, 0.08);
    }, end() { for (const x of [B.S.g, B.S.body, B.S.blaze]) L.fx.remove(x); L.loop('rocket', 0, 1, 0.2); drop(core); } };
}

// ---------- The cut-open solid motor ----------
function motor(I, M) {
  const L = I.L, s = I.id === 'booster' ? 1.62 : 1.5, core = new THREE.Group(), e = new THREE.Group(), N = M?.nodes || {}, yt = I.item.size.top - 3.26 * s, R0 = 0.24, R1 = 0.515; e.rotation.z = -PI / 2; e.scale.setScalar(s); e.position.y = yt; core.add(e); for (const n of ['case', 'cap', 'nozzle', 'ring_a', 'ring_b', 'igniter']) if (N[n]) e.add(N[n].clone(true)); const mat = fuelMaterial({ cell: 0.062 }), blocks = [0, 1, 2, 3].map(i => { const b = new BoreBlock(e, mat, { len: LEN, R: R1 }); b.home = G0 + i * (LEN + 0.012); b.mesh.position.set(b.home, 0, 0); b.set(() => [R0, 0]); return b; });
  const D = new Duct(CONTOUR, { after: 3 }), at = I.point(0, yt), S = new Stream(L.fx, D, { at, scale: s, max: phone() ? 2200 : 3400, size: 0.0115, pace: 7.5, bend: 0.62, hot: [2.0, 6.6], blot: 0.10, fire: 0.13, cover: 1 }); S.turn = -PI / 2; S.taper = true; const bore = []; for (let i = 0; i < D.n; i++) { const x = D.x0 + i * D.h; if (x >= G0 && x <= G1) bore.push(i); } rocketFlow(D, { pc: 24, pa: 1 }); S.tune(); const st = { lit: false, out: false, r: R0, front: G0, flow: 0, k: 0, v: 0, t: 0 }; S.source({ kind: HOT, T: 9, place: () => [G0 + (st.front - G0) * Math.random(), 0.93 + 0.06 * Math.random()] }); D.still(); const edges = [1, -1].map(() => L.fx.add(new EdgeFire(L.fx, 41, { freq: 26, order: 1 })));
  return {
    core, press() { if (st.lit && !st.out) return; Object.assign(st, { lit: true, out: false, r: R0, front: G0, t: 0 }); I.go?.enable(false); L.play('ignition', 0.6, 0.95); L.play('whoomph', 0.5, 0.8); L.rig.shake = 0.9; S.burst(G0 + 0.02, 0, 60, { speed: 4.5, life: 0.35, r: 0.014, spread: 1.2 }); },
    update(dt) {
      if (st.lit && !st.out) { st.t += dt; st.front = Math.min(G1, st.front + dt * (1.6 + 2.2 * (st.front - G0))); st.r += dt * (R1 - R0) / 8.5; if (st.t > 1.3) I.learn(0.1); if (st.r >= R1) { st.out = true; L.play('puff', 0.6, 0.6); I.go?.enable(true); I.go?.label('Once more!'); } } const burn = st.lit && !st.out, rr = x => st.lit ? st.out ? R1 : Math.min(R1, R0 + Math.max(0, st.r - R0 - 0.004 * (x - G0))) : R0, on = x => burn && x <= st.front ? 1 : 0; st.k += ((burn ? 1 : 0) - st.k) * Math.min(1, dt * (burn ? 16 : 5)); for (const b of blocks) b.set(x => [rr(b.home + x), on(b.home + x)]);
      for (const i of bore) D.wall[i] = st.out ? 0.52 : rr(D.x0 + i * D.h); const long = clamp((st.front - G0) / (G1 - G0), 0, 1), f = burn ? st.r / R1 * long : 0; st.flow += (f - st.flow) * Math.min(1, dt * (burn ? 14 : 3.2)); const fl = st.flow; rocketFlow(D, { pc: 1 + 24 * fl, pa: 1, Tc: 1 + 9.5 * Math.min(1, fl * 4) }); for (let i = 0; i < D.n; i++) { const x = D.x0 + i * D.h; if (x > G1 && x < 0.4) D.out[i] = D.wall[i] * 0.95 - 0.018; } if (fl > 0.01) for (const i of bore) D.u[i] *= clamp((D.x0 + i * D.h - G0) / Math.max(0.05, st.front - G0), 0.05, 1);
      st.v += ((0.6 * fl - I.lift) * 110 - st.v * 9) * dt; I.lift += st.v * dt; I.x = 0.012 * fl * Math.sin(L.t * 53); at.copy(I.point(0, yt)); S.sources[0].on = f > 0; S.step(dt, Math.max(0.001, fl)); edges.forEach((w, j) => { const q = j ? -1 : 1, n = 41, h = 0.10 * st.k; w.on = st.k > 0.02 && !st.out; if (!w.on) return; for (let i = 0; i < n; i++) { const x = G0 + (G1 - G0) * i / (n - 1), y = rr(x), b = on(x) && y < R1 - 0.003 ? h * (0.7 + 0.5 * soft(0, 0.25, st.front - x)) : 0; w.put(i, at.x + q * y * s, at.y - x * s, at.z + 0.004, -q, -0.45, 0, b * s, i / (n - 1)); } w.sync(); }); L.loop('rocket', 0.6 * Math.min(1, fl * 1.3), 0.72 + 0.35 * fl, 0.08); if (burn) L.rig.shake = Math.max(L.rig.shake, 0.12);
    }, end() { for (const x of [...edges, S.g, S.body, S.blaze]) L.fx.remove(x); L.loop('rocket', 0, 1, 0.2); drop(core); } };
}

// ---------- Three bells that swivel ----------
function triple(I) {
  const L = I.L, it = I.item, bells = ['bell_a', 'bell_b', 'bell_c'].map(n => it.kids[n]), st = { k: 0, g: 0, to: 0, w: 0, t: 0, hand: 0, far: 0 }; return {
    drag(m) { st.to = clamp(st.to + m * 1.3, -1, 1); st.hand = 1.2; }, press(on) { st.on = on; if (on) { L.play('ignition', 0.5, 1.15); L.rig.shake = 0.5; } },
    update(dt) { st.t += dt; st.k += ((st.on ? 1 : 0) - st.k) * Math.min(1, dt * 9); if (!I.held) st.hand -= dt; const auto = st.k > 0.4 ? Math.sin(st.t * 1.9) : 0; if (st.hand < 0) st.to += (auto - st.to) * Math.min(1, dt * 5); st.g += (st.to - st.g) * Math.min(1, dt * 9); bells.forEach(b => { if (b) b.rotation.z = st.g * 0.34; }); for (const f of it.flames) f.set(st.k, 1, L.t); st.w += (-I.lean * 9 - st.w * 1.1 - st.g * st.k * 5.2) * dt; I.lean += st.w * dt; I.lift += (0.35 * st.k - I.lift) * Math.min(1, dt * 6); st.far = Math.max(st.far, Math.abs(I.lean)); if (st.far > 0.22) I.learn(0.2); L.loop('rocket', 0.5 * st.k, 1.05, 0.08); if (st.k > 0.4) L.rig.shake = Math.max(L.rig.shake, 0.08); },
    end() { for (const f of it.flames) f.set(0, 1, 0); bells.forEach(b => { if (b) b.rotation.z = 0; }); L.loop('rocket', 0, 1, 0.2); } };
}

// ---------- The ring that lets go ----------
function decoupler(I) {
  const L = I.L, s = I.scale, g = new THREE.Group(), one = () => { const h = new THREE.Group(), q = I.yard.view.make('decoupler', false).g; q.traverse(o => { if (o.isMesh) o.userData.shared = true; }); q.scale.set(s, s * 0.5, s); h.add(q); g.add(h); return h; }, lo = one(), hi = one(), P = Array.from({ length: 70 }, (_, i) => new THREE.Vector3(Math.cos(i / 69 * PI * 12) * 0.11, i / 69, Math.sin(i / 69 * PI * 12) * 0.11)), coil = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 150, 0.026, 6), gold = paint('#ffc93c', { metalness: 0.3 }), springs = Array.from({ length: 8 }, (_, i) => { const m = mesh(coil, gold, g), a = (i + 0.5) / 8 * PI * 2; m.position.set(Math.cos(a) * 0.86 * s, 0, Math.sin(a) * 0.86 * s); return m; }); I.turn.add(g); g.visible = false; const st = { k: 0, v: 0, to: 0, t: 0 };
  return {
    press() { if (st.to) return; st.to = 1; st.t = 0; st.v = 6; I.item.g.visible = false; g.visible = true; L.play('decouple', 0.6, 1); L.play('puff', 0.4, 1.4); L.rig.shake = 0.35; for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; I.yard.puff(I.point(Math.cos(a) * s, 0.17 * s, Math.sin(a) * s), Math.cos(a) * 4, 0.3, Math.sin(a) * 4, 0.2, 0.7, '#ffffff', 2.2); } I.learn(0.5); },
    update(dt) { st.t += dt; if (st.to && st.t > 2.3) { st.to = 0; } st.v += ((st.to - st.k) * (st.to ? 90 : 60) - st.v * (st.to ? 5 : 14)) * dt; st.k = Math.max(0, st.k + st.v * dt); if (!st.to && st.k < 0.02 && g.visible) { g.visible = false; I.item.g.visible = true; L.play('click', 0.6, 0.7); } const d = st.k * 0.72; lo.position.y = -d * 1.1; hi.position.y = 0.175 * s; I.lift = 0.05 * Math.sin(st.t * 30) * Math.exp(-st.t * 6) * st.to; const y0 = lo.position.y + 0.15 * s, y1 = hi.position.y + 0.02 * s; for (const m of springs) { m.position.y = y0; m.scale.y = Math.max(0.02, y1 - y0); } },
    end() { drop(g); I.item.g.visible = true; } };
}

// ---------- Shells that open like a flower ----------
function flower(I) {
  const L = I.L, own = I.id === 'fairing', S = own ? I.item : extra(I, 'fairing'), base = own ? extra(I, 'fairing_base') : I.item, sat = extra(I, 'glasssat'), y = own ? 0 : 0.5; base.g.position.y = own ? -0.5 : 0; S.g.position.y = y; sat.g.position.y = y + 0.02; const foot = post(I, own ? -0.5 : 0, 0.8); const st = { k: own ? 0 : 1, to: own ? 0 : 1, w: 0, rot: 0, in: own ? 1 : 0 }; for (const it of [S, sat]) if (!own) it.g.visible = false; return {
    begin() { if (own) return; S.g.visible = sat.g.visible = I.loose = true; st.rot = PI / 2; }, press() { if (st.in < 1) return; I.loose = true; st.to = st.to ? 0 : 1; L.play(st.to ? 'decouple' : 'servo', 0.45, st.to ? 0.9 : 1.2); I.go?.label(st.to ? 'Close them' : 'Open them!'); if (st.to) { L.chime(1320, 0.10, 1.2); I.learn(1.1); } },
    update(dt) { st.rot += (PI / 2 - st.rot) * Math.min(1, dt * 7); for (const it of [S, base, sat]) it.g.rotation.y = st.rot; st.k += clamp(st.to - st.k, -dt * 1.3, dt * 0.95); const e = soft(0, 1, st.k); hinge(S.kids.shell_a, 50 * e); hinge(S.kids.shell_b, 50 * e); st.w += clamp((st.k > 0.8 && st.to ? 1 : 0) - st.w, -dt * 2.5, dt * 1.4); panel(sat.kids.panel_l, 90 * soft(0, 0.7, st.w), 1.0 * soft(0.6, 1, st.w)); panel(sat.kids.panel_r, 90 * soft(0, 0.7, st.w), 1.0 * soft(0.6, 1, st.w)); sat.g.rotation.y = lerp(st.rot, 0, soft(0, 1, st.w)); if (st.in < 1 && S.g.visible) { st.in = Math.min(1, st.in + dt * 1.25); const a = soft(0, 0.6, st.in), b = soft(0.4, 1, st.in); sat.g.position.y = y + 0.02 + 9 * (1 - a); S.g.position.y = y + 9 * (1 - b); if (st.in >= 1) { st.to = 0; L.play('touchdown', 0.35, 1.2); } } },
    end() { drop(foot); hinge(S.kids.shell_a, 0); hinge(S.kids.shell_b, 0); for (const it of [S, base, sat]) if (it !== I.item) it.g.removeFromParent(); I.item.g.position.y = 0; I.loose = false; } };
}

// ---------- The parachute ----------
// On the Moon (I.moon) it falls through nothing: the springs throw the cloth out, and there it stays, a bundle. The next try is at home, in the air. The speed is that of a real fall.
function chute(I) {
  const L = I.L, c = canopy(I.yard.view), g = c.g; I.turn.add(g); g.visible = false; const Z = 0.40, st = { on: 0, t: 0, f: 0, v: 0, step: 0, home: !I.moon, fall: 0, told: false }, out = p => { st.on = 1; st.t = 0; st.told = false; g.visible = true; I.loose = true; L.play('chute', 0.6, p); }, air = L.fx.add(new Flecks(L.fx, { glsl: 'uniform float uUp; vec4 wind(vec3 p) { return vec4(0.25 * sin(p.y * 0.7 + p.x), uUp, 0.0, 0.0); }', uniforms: { uUp: { value: 0 } }, size: [16, 12], life: 4, len: 0.06, width: 0.04, alpha: 0.4, tint: '#dff1ff', px: 1.2, born: `return vec3((r.x - 0.5) * 13.0, ${(I.y - 3).toFixed(1)} + (first ? r.y * 13.0 : r.y * 2.0), ${SZ.toFixed(1)} + (r.z - 0.5) * 4.0);`, gone: `p.y > ${(I.y + 11).toFixed(1)}` })); air.mesh.visible = false;
  return {
    press() { if (I.moon) return this.jump(); st.on = st.on ? 0 : 1; st.t = 0; I.loose = !!st.on; if (st.on) { g.visible = true; st.v = -4.2; L.play('chute', 0.6, 1); I.go?.label('Pack it again'); I.learn(1.8); } else { L.play('servo', 0.3, 1.3); I.go?.label('Pull the cord!'); } },
    // The Moon: packed, thrown out, then the same at home, and round again
    jump() {
      if (st.step && st.t < 1.8) return; st.step = (st.step + 1) % 3; st.home = st.step === 2; if (st.step === 1) { out(1.25); I.go?.label('Now at home'); I.learn(2.6); return; }
      st.on = st.t = st.f = st.v = st.fall = 0; g.visible = false; g.rotation.z = 0; L.untag('act'); I.loose = st.home; I.go?.label(st.home ? 'Back to the Moon' : 'Pull the cord!'); L.play(st.home ? 'whoomph' : 'servo', 0.3, 1.3);
    },
    void(dt) {
      const s = st.t, up = st.on * soft(0, 0.35, s), limp = st.on * soft(0.8, 2.8, s); g.position.y = I.item.size.top * I.scale - 0.05; g.scale.set(Z, Z * Math.max(0.02, up) * (1 - 0.35 * limp), Z); g.rotation.z = (innerWidth < innerHeight ? -0.5 : -1.0) * limp + 0.04 * Math.sin(s * 0.9) * limp; c.set(0.10, s * 0.15); I.lift += (-0.4 * st.on - I.lift) * Math.min(1, dt * 1.6); I.lean += (0.07 * limp - I.lean) * Math.min(1, dt * 2); air.mesh.visible = false;
      if (st.on && s > 1.5 && !st.told) { st.told = true; L.play('puff', 0.4, 0.7); L.shout('Flop!', 'bad small', 1.5); }
    },
    update(dt) {
      st.t += dt; if (I.moon) {
        I.space += (+!st.home - I.space) * Math.min(1, dt * 4); if (st.home && !st.on && st.t > 0.9) { out(1); st.v = -4.2; } if (st.home && st.on && st.t > 2.2 && !st.told) { st.told = true; L.play('checkpoint', 0.45); L.say(I.words[2]); }
        if (st.step) { const most = st.f > 0.3 ? 5 : 40; st.fall = Math.min(100, st.fall + (st.home ? 9.81 * (1 - (st.fall / most) ** 2) : 1.62) * dt); L.tag('act', `${Math.round(st.fall * 3.6)} km/h`, () => I.point(-1.35, 0.5, 0.4), { side: 'l', col: st.home ? '#a6e88f' : '#ffb39c' }); } if (!st.home) return this.void(dt);
      }
      const goal = !st.on ? 0 : st.t < 0.75 ? 0.3 * soft(0, 0.5, st.t) : 0.3 + 0.7 * soft(0.75, 1.6, st.t); st.f += (goal - st.f) * Math.min(1, dt * (st.on ? 12 : 7)); const f = st.f; if (!st.on && f < 0.015) g.visible = false; st.v += ((st.on && f < 0.2 ? -6 : 0) - I.lift * (20 + 40 * f) - st.v * (2.5 + 5 * f)) * dt; I.lift += st.v * dt; I.lean += ((st.on ? 0.075 * Math.sin(st.t * 1.5) * f : 0) - I.lean) * Math.min(1, dt * 3); g.position.y = I.item.size.top * I.scale - 0.05; g.scale.set(Z, Z, Z); c.set(f, st.t); air.u.uUp.value = 3 + 5 * soft(0.05, 0.4, f) - 3 * soft(0.5, 1, f); air.mesh.visible = !!st.on || I.moon;
    },
    end() { L.fx.remove(air); g.removeFromParent(); } };
}

// ---------- Panels, legs ----------
function unfold(I) {
  const L = I.L, it = I.item, k = it.kids, st = { k: 0, to: 0 }, legs = I.id === 'lander', words = legs ? ['Wake it up!', 'Fold it up'] : ['Unfold them!', 'Fold them up']; return {
    press() { st.to = st.to ? 0 : 1; L.play('servo', 0.45, legs ? 0.8 : 1.1); I.go?.label(words[st.to]); if (I.id === 'glasssat') for (const [i, f] of [1047, 1319, 1568].entries()) setTimeout(() => !L.dead && L.chime(f, 0.08, 1.3), i * 130); if (st.to) I.learn(1.1); },
    update(dt) { const was = st.k; st.k += clamp(st.to - st.k, -dt * 1.1, dt * 0.95); const e = soft(0, 1, st.k), back = 1 + 0.05 * Math.sin(st.k * PI); if (legs) { for (let i = 0; i < 4; i++) hinge(k[`leg_${i}`], (k[`leg_${i}`]?.userData.open || 137) * soft(0, 0.8, st.k)); hinge(k.ramp, (k.ramp?.userData.open || 128) * soft(0.6, 1, st.k)); if (was < 0.8 && st.k >= 0.8) L.play('click', 0.5, 0.7); } else { const o = soft(0, 0.65, st.k), sun = 1.05 * soft(0.55, 1, st.k); panel(k.panel_l, 90 * o * back, sun); panel(k.panel_r, 90 * o * back, sun); if (was < 1 && st.k >= 1) L.play('click', 0.4, 1.2); void e; } if (I.id === 'service') for (const f of it.flames) f.set(0.55 * soft(0.8, 1, st.k), 0.45, L.t); },
    end() { for (const n of ['leg_0', 'leg_1', 'leg_2', 'leg_3', 'ramp', 'panel_l', 'panel_r']) if (k[n]) hinge(k[n], 0); for (const f of it.flames) f.set(0, 1, 0); } };
}

// ---------- Blunt end first ----------
// The capsule falls, so the air comes from below. It cannot get out of the way of the flat shield: it piles up there, gets white-hot and flows off round the edge.
const FALL = `uniform float uV; uniform vec3 uC;
  float hull(float y) { return y < 0.0 ? 0.0 : y < 0.3 ? 1.22 : max(0.0, 1.22 - (y - 0.3) * 0.52); }
  vec4 wind(vec3 p) { vec3 d = p - uC; float r = max(length(d.xz), 0.02), h = -d.y; vec2 o = d.xz / r; vec3 v = vec3(0.0, 1.0, 0.0);
    if (h > 0.0) { float near = exp(-h / 0.6), in1 = 1.0 - smoothstep(0.95, 1.75, r); v.y -= 0.96 * near * in1; v.xz += o * near * (r < 1.4 ? 1.35 * r : 1.9 * exp(-(r - 1.4) / 0.5)); }
    else { float w = 1.0 - smoothstep(0.8, 1.7, r); v.xz += o * 0.6 * exp(h / 0.7) * step(1.0, r) - o * 0.16 * smoothstep(-0.5, -3.0, h); v.y *= 1.0 - 0.55 * w * exp(h / 2.6); v.x += 0.4 * w * sin(p.y * 5.0 + p.x * 4.0); }
    return vec4(v * uV, 0.0); }
  vec3 keep(vec3 p) { vec3 d = p - uC; float r = max(length(d.xz), 0.001), R = hull(d.y) + 0.06; if (d.y > 0.0 && d.y < 2.2 && r < R) p.xz = uC.xz + d.xz / r * R; return p; }`;
const BOW = [[0, -0.72], [0.45, -0.69], [0.9, -0.56], [1.28, -0.3], [1.55, 0.08], [1.74, 0.6], [1.86, 1.3], [1.9, 2.3], [1.82, 3.6], [1.6, 5.2], [1.3, 7]];
function bow() {   // the pile of glowing air in front, painted like the other fires
  const u = { uK: { value: 0 }, uT: { value: 0 } }, m = new THREE.Mesh(new THREE.LatheGeometry(BOW.map(p => new THREE.Vector2(...p)), 48), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `varying vec3 vN, vE; varying float vY; varying vec2 vU; uniform float uT; void main() { vec3 transformed = position; vY = position.y; vU = uv; transformed.xz *= 1.0 + 0.05 * smoothstep(0.5, 4.0, vY) * sin(uT * 19.0 + vY * 2.0); vN = normalize(normalMatrix * normal);
      #include <project_vertex>
      vE = -mvPosition.xyz; }`, fragmentShader: `varying vec3 vN, vE; varying float vY; varying vec2 vU; uniform float uK, uT; float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p, float k) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = mod(i.x, k), b = mod(i.x + 1.0, k); return mix(mix(h(vec2(a, i.y)), h(vec2(b, i.y)), f.x), mix(h(vec2(a, i.y + 1.0)), h(vec2(b, i.y + 1.0)), f.x), f.y); }
      void main() { float f = abs(dot(normalize(vN), normalize(vE))), rim = pow(1.0 - f, 1.3), low = 1.0 - smoothstep(-0.6, 1.0, vY), q = n(vec2(vU.x * 16.0, vY * 1.1 - uT * 7.0), 16.0) * 0.6 + n(vec2(vU.x * 34.0, vY * 2.6 - uT * 15.0), 34.0) * 0.4;
        float heat = (0.30 + 0.95 * rim) * mix(1.0, 1.35, low) - 0.86 * smoothstep(-0.2, 6.4, vY) + (q - 0.5) * mix(0.30, 1.15, smoothstep(-0.3, 2.0, vY)) - (1.0 - min(1.0, uK)) * 0.9, w = fwidth(heat) * 0.9 + 0.005; if (heat < 0.0) discard;
        vec3 c = vec3(0.87, 0.13, 0.035); c = mix(c, vec3(1.0, 0.32, 0.04), smoothstep(0.22 - w, 0.22 + w, heat)); c = mix(c, vec3(1.0, 0.64, 0.12), smoothstep(0.52 - w, 0.52 + w, heat)); c = mix(c, vec3(1.0, 0.93, 0.70), smoothstep(0.86 - w, 0.86 + w, heat));
        gl_FragColor = vec4(c, smoothstep(0.0, 0.25, heat) * mix(0.62, 0.94, smoothstep(0.2, 0.9, heat)));
        #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.renderOrder = 6; m.castShadow = m.receiveShadow = false; m.visible = false; return { m, u };
}
function shield(I) {
  const L = I.L, foot = I.item.size.foot * I.scale, B = bow(), st = { k: 0, on: 0, t: 0 }, C = new THREE.Vector3(); I.turn.add(B.m); B.m.position.y = foot; B.m.scale.setScalar(I.scale); const u = { uV: { value: 11 }, uC: { value: C.copy(I.point(0, foot)) } }, air = L.fx.add(new Flecks(L.fx, { glsl: FALL, uniforms: u, size: phone() ? [20, 20] : [28, 24], life: 5, len: 0.02, width: 0.03, alpha: 0.8, tint: '#ffd9a0', px: 1.2, keep: true, born: 'float a = r.x * 6.283, q = sqrt(r.y) * 2.6; return uC + vec3(cos(a) * q, first ? 6.0 - r.z * 9.0 : -3.4 + r.z * 0.9, sin(a) * q * 0.7 + 0.2);', gone: 'p.y > uC.y + 6.5' })); air.mesh.visible = false;
  return {
    press(on) { st.on = on; if (on) { L.play('whoomph', 0.35, 0.7); I.loose = true; I.learn(1.5); } },
    update(dt) { st.t += dt; st.k += ((st.on ? 1 : 0) - st.k) * Math.min(1, dt * (st.on ? 2.2 : 3)); const k = st.k; I.space = 0.93 * soft(0.05, 0.7, k); B.m.visible = k > 0.08; B.u.uK.value = k * 1.05; B.u.uT.value = st.t % 100; air.mesh.visible = k > 0.15; air.d.uAlpha.value = 0.8 * soft(0.15, 0.6, k); u.uV.value = 5 + 8 * k; I.x = 0.03 * k * Math.sin(st.t * 47); I.lift = 0.03 * k * Math.sin(st.t * 39); I.lean = 0.05 * k * Math.sin(st.t * 3.1); C.copy(I.point(0, foot)); L.loop('plasma', 0.5 * k, 0.9, 0.1); if (k > 0.3) L.rig.shake = Math.max(L.rig.shake, 0.14 * k); },
    end() { L.fx.remove(air); drop(B.m); I.loose = false; L.loop('plasma', 0, 1, 0.2); } };
}

// ---------- A whisper of blue ----------
function whisper(I) {
  const L = I.L, it = I.item, st = { k: 0, on: 0 }; return {
    press() { st.on = st.on ? 0 : 1; L.play('click', 0.5, 1.2); I.go?.label(st.on ? 'Switch it off' : 'Switch it on!'); if (st.on) I.learn(1.4); },
    update(dt) { st.k += ((st.on ? 1 : 0) - st.k) * Math.min(1, dt * 2.5); for (const f of it.flames) f.set(0.7 * st.k, 0, L.t); I.lift = 0.06 * st.k; I.space += ((st.on ? 1 : 0) - I.space) * Math.min(1, dt * 2); L.loop('ion', 0.35 * st.k, 1, 0.1); }, end() { for (const f of it.flames) f.set(0, 1, 0); L.loop('ion', 0, 1, 0.2); } };
}

// ---------- A point, and a flat top ----------
const WINDS = `uniform float uFlat, uV, uTop; uniform vec3 uC;
  float hull(float y) { float h = y - uTop; return h < 0.0 ? 1.0 : h > 2.4 ? 0.0 : pow(max(0.0, 1.0 - pow(h / 2.4, 1.7)), 0.8); }
  vec4 wind(vec3 p) { vec3 d = p - uC; float r = max(length(d.xz), 0.02), y = d.y; vec2 o = d.xz / r; vec3 v = vec3(0.0, -1.0, 0.0); float s = 0.0;
    float R = hull(y), near = exp(-max(0.0, r - R) / 0.55), rise = (hull(y - 0.15) - hull(y + 0.15)) / 0.3; vec3 a = vec3(o.x * rise * near, -1.0 + 0.12 * near, o.y * rise * near); if (y < uTop) a = vec3(0.0, -1.0, 0.0);
    float h = y - uTop, up = h > 0.0 ? exp(-h / 0.75) : 0.0, in1 = 1.0 - smoothstep(0.7, 1.5, r); vec3 b = vec3(0.0, -1.0 + 0.93 * up * in1, 0.0); b.xz += o * up * (r < 1.25 ? 1.35 * r : 1.7 * exp(-(r - 1.25) / 0.45)); if (h <= 0.0) { float lee = exp(h / 1.5), w = 1.0 - smoothstep(1.0, 1.9, r); b = vec3(o.x * 0.75 * exp(h / 0.8) * step(1.0, r), -1.0 + 0.75 * w * lee, o.y * 0.75 * exp(h / 0.8) * step(1.0, r)); b.x += 1.1 * w * sin(p.y * 4.0 + p.x * 3.0); }
    v = mix(a, b, uFlat); return vec4(v * uV, 0.0); }
  vec3 keep(vec3 p) { vec3 d = p - uC; float r = max(length(d.xz), 0.001), R = (d.y < uTop ? 1.0 : hull(d.y) * (1.0 - uFlat)) + 0.05; if (r < R) p.xz = uC.xz + d.xz / r * R; return p; }`;
function point(I) {
  const L = I.L, it = I.item, g = new THREE.Group(), tube = mesh(new THREE.CylinderGeometry(1, 1, 1.9, 48), paint('#f4ead6'), g), st = { k: 0, on: 0, a: 1 }; tube.position.y = -0.96; mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.05, 48), paint('#c9cdd2'), g).position.y = 0; mesh(new THREE.CylinderGeometry(1.012, 1.012, 0.22, 48), paint('#d93a2b'), g).position.y = -1.5; mesh(new THREE.CylinderGeometry(0.13, 0.17, 12, 16), paint('#8b96a5'), g).position.y = -7.9; g.position.set(0, I.y, SZ); I.yard.root.add(g); const arrow = new Arrow(g, '#4aa8f2', { r: 0.13 }); const u = { uFlat: { value: 0 }, uV: { value: 7 }, uTop: { value: 0 }, uC: { value: new THREE.Vector3(0, I.y, SZ) } }, air = L.fx.add(new Flecks(L.fx, { glsl: WINDS, uniforms: u, size: phone() ? [26, 26] : [36, 32], life: 5, len: 0.035, width: 0.032, alpha: 0.6, tint: '#e6f5ff', px: 1.2, keep: true, born: 'float a = r.x * 6.283, q = sqrt(r.y) * 2.7; return uC + vec3(cos(a) * q, first ? 6.4 - r.z * 8.5 : 5.6 + r.z * 0.8, sin(a) * q * 0.55 + 0.25);', gone: 'p.y < uC.y - 2.4' }));
  return {
    press(on) { st.on = on; L.play('servo', 0.3, on ? 1.2 : 0.9); if (on) I.learn(1.2); }, update(dt) { st.k += clamp((st.on ? 1 : 0) - st.k, -dt * 2, dt * 2); const e = soft(0, 1, st.k); I.lift = 0.03 + 4.6 * e; u.uFlat.value = soft(0.25, 0.75, st.k); st.a += ((1 + 2.7 * u.uFlat.value) - st.a) * Math.min(1, dt * 7); const n = 0.62 * st.a; arrow.set(V.set(1.75, 0.6 + n * 0.5, 0.9), 0, -n, 0); L.loop('wind', 0.16 + 0.2 * e, 0.8 - 0.1 * e, 0.2); },
    end() { L.fx.remove(air); drop(g); L.loop('wind', 0, 1, 0.2); } };
}
// Nothing inside a fin. But they can turn.
function flaps(I) { const L = I.L, k = I.item.kids, st = { to: 0, a: 0, t: 0 }; return { drag(m) { st.to = clamp(st.to + m * 14, -18, 18); st.t = 0; }, press() { st.kick = 1; }, update(dt) { st.t += dt; if (!I.held && st.t > 0.6) st.to = 15 * Math.sin((st.t - 0.6) * 2.2) * soft(0.6, 1.4, st.t); st.a += (st.to - st.a) * Math.min(1, dt * 8); for (let i = 0; i < 4; i++) hinge(k[`fin_${i}`], st.a * (i < 2 ? 1 : -1)); I.yaw += dt * (0.25 + st.a * 0.02); I.turn.rotation.y = I.yaw; if (st.t > 2.4) I.learn(0.1); }, end() { for (let i = 0; i < 4; i++) hinge(k[`fin_${i}`], 0); void L; } }; }

export const ACTS = {
  tank_s: { box: [2.9, -0.5, 3.5, 2.2], make: I => tank(I, false) }, tank_l: { box: [3.1, -0.5, 7.7, 2.3], make: I => tank(I, true) },
  engine_l: { box: [2.3, -5.1, 2.3], label: 'Light it!', hold: true, models: ['engine_liquid'], make: (I, M) => burner(I, M, false) }, engine_v: { box: [3.1, -6.2, 3.7], label: 'Climb!', hold: true, models: ['engine_liquid'], make: (I, M) => burner(I, M, true) }, engine_3: { box: [2.7, -4.7, 1.9], scale: 1.15, label: 'Light it!', hold: true, make: triple },
  solid: { box: [2.2, -2.9, 6.2], label: 'Light it!', models: ['motor_solid'], make: motor }, booster: { box: [2.2, -2.6, 7.1], label: 'Light it!', models: ['motor_solid'], make: motor },
  decoupler: { box: [2.7, -1.7, 1.7, 2.1], scale: 1.6, label: 'Let go!', make: decoupler }, fairing: { box: [4.4, -0.9, 5.3], label: 'Open them!', make: flower }, fairing_base: { box: [4.4, -0.4, 5.8], label: 'Open them!', make: flower }, chutepack: { box: [2.8, -1.2, 6.9], scale: 1.25, label: 'Pull the cord!', make: chute },
  glasssat: { box: [2.9, -0.6, 3.1, 3], scale: 1.3, label: 'Unfold them!', make: unfold }, service: { box: [2.7, -2, 2.6], scale: 1.1, label: 'Unfold them!', make: unfold }, lander: { box: [3.1, -1.8, 3], label: 'Wake it up!', make: unfold }, capsule: { box: [2.6, -1.6, 4.4], scale: 1.15, label: 'Let it fall!', hold: true, make: shield }, probe: { box: [4.9, -2.4, 2.5, 5.2], label: 'Switch it on!', make: whisper },
  nose: { box: [2.9, -1.9, 5.4], label: 'Point off!', hold: true, make: point }, fins: { box: [2, -0.4, 2.4, 2.35], make: flaps },
};
