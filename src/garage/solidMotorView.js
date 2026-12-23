// The big solid motor of the lesson, cut open: four blocks of fuel in a steel tube, the fire that runs along their hole, the gas it makes, the spring it pushes, and
// the STOP button. The motor itself is assets/models/motor_solid.glb; without the file a simpler one is turned here from the same contour.
import * as THREE from 'three';
import { Duct, rocketFlow } from '../sim/duct.js';
import { Stream, HOT } from './stream.js';
import { lathe, matte, mesh, paint } from './things.js';
import { EdgeFire } from './solidAir.js';
import { BoreBlock, fuelMaterial } from './solidFuel.js';
import { V3, PI, clamp, mix, soft, rbox, cyl, away, BRASS, IRON, RED, CREAM, WOOD } from './solidProps.js';

const st = t => t * t * (3 - 2 * t);
// The inside of the motor: [x, 0, radius]. Chamber −2.90 … −0.80, throat at 0, bell to 0.35 (docs/plan/9 Garage and lessons.md, model 6).
export const CONTOUR = (() => { const P = []; for (let x = -2.9; x < -0.81; x += 0.15) P.push([x, 0, 0.52]); for (let i = 0; i <= 12; i++) { const x = -0.8 + i * 0.8 / 12; P.push([x, 0, 0.18 + 0.34 * st(clamp(-x / 0.8, 0, 1))]); } for (let i = 1; i <= 8; i++) { const x = 0.35 * i / 8; P.push([x, 0, 0.18 + 0.70 * x / (1 + 0.55 * x)]); } return P; })();
const G0 = -2.86, G1 = -0.84, GAP = 0.012, N = 4, LEN = (G1 - G0 - GAP * (N - 1)) / N, R0 = 0.24, R1 = 0.515;   // where the fuel lies, and how wide its hole is before and after

// ---------- A motor turned in code ----------
function half(P, wall, mat, cut, parent, fin = 0) {   // the back half of a tube with this inner contour, and its red cut faces
  const Q = P.map(p => [p[0], p[2]]), O = Q.map(([x, r]) => [x, r + wall + (typeof fin === 'function' ? fin(x) : 0)]), prof = [...Q, ...O.slice().reverse()], ring = prof.concat([prof[0]]).map(p => new THREE.Vector2(p[1], p[0])), back = mesh(new THREE.LatheGeometry(ring, 44, PI / 2, PI), mat, parent); back.rotation.z = -PI / 2; mat.side = THREE.DoubleSide;
  for (const s of [1, -1]) { const f = mesh(new THREE.ExtrudeGeometry(new THREE.Shape(prof.map(p => new THREE.Vector2(p[0], p[1] * s))), { depth: 0.012, bevelEnabled: false }), cut, parent); f.position.z = -0.006; }
}
function standIn() {
  const root = new THREE.Group(), nodes = {}, part = n => { const g = new THREE.Group(); g.name = n; root.add(g); nodes[n] = g; return g; }, cut = matte('#d5402e', { side: THREE.DoubleSide }), steel = () => paint('#b9c0c7', { metalness: 0.45, roughness: 0.32 }), black = paint('#34373d', { roughness: 0.6 });
  half([[-2.9, 0, 0.52], [-0.8, 0, 0.52]], 0.06, steel(), cut, part('case')); const cap = part('cap'), P = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * PI / 2; P.push([-2.9 - 0.26 * Math.cos(a), 0, Math.max(0.03, 0.52 * Math.sin(a))]); } half(P, 0.06, steel(), cut, cap); cap.userData.pull = [-0.9, 0, 0];
  const noz = part('nozzle'); half(CONTOUR.filter(p => p[0] >= -0.801), 0.075, black, cut, noz, x => 0.07 * Math.exp(-(((x + 0.02) / 0.20) ** 2))); noz.userData.pull = [1.1, 0, 0]; for (const [n, x] of [['ring_a', -2.9], ['ring_b', -0.8]]) { const g = part(n); half([[x - 0.05, 0, 0.585], [x + 0.05, 0, 0.585]], 0.05, paint(RED), cut, g); }
  const ig = part('igniter'), b = cyl(0.045, 0.045, 0.24, paint(BRASS, { metalness: 0.6 }), ig, -2.98, 0, -0.02, 16); b.rotation.z = PI / 2; ig.userData.tip = [-2.84, 0, 0]; const s = part('stand'), red = paint('#c8442f'); for (const x of [-2.45, -1.15]) { rbox(0.16, 0.14, 0.9, 0.03, red, s, x, -0.70, -0.15); for (const z of [-0.5, 0.2]) rbox(0.12, 0.66, 0.12, 0.02, red, s, x, -1.05, z); } for (const z of [-0.5, 0.2]) rbox(1.9, 0.12, 0.12, 0.03, red, s, -1.8, -1.34, z); return { root, nodes };
}

export class BigMotor {
  // at: the motor's throat in the garage · s: scale
  constructor(L, { at, s = 1.15, phone = false } = {}) {
    this.L = L; this.s = s; this.home = at.clone(); this.at = at; const g = this.g = new THREE.Group(); L.add(g); const fixed = this.fixed = new THREE.Group(); L.add(fixed); const M = this.M = L.models.motor_solid || standIn(); this.own = !L.models.motor_solid; this.sled = !this.own && M.nodes.stand && M.nodes.spring && M.nodes.cradle ? { travel: M.nodes.cradle.userData.travel || 0.34, len: M.nodes.spring.userData.length || 0.56, stand: M.nodes.stand, spring: M.nodes.spring, x0: M.nodes.stand.position.x, x1: M.nodes.spring.position.x } : null; g.add(M.root); M.root.visible = true; M.root.position.set(0, 0, 0); M.root.rotation.set(0, 0, 0); g.scale.setScalar(s);
    this.hidden = ['little', 'egg', 'scale', 'needle'].map(n => M.nodes[n]).filter(Boolean); for (const o of this.hidden) o.visible = false; this.rest = {}; for (const n of ['cap', 'nozzle', 'igniter']) if (M.nodes[n]) this.rest[n] = M.nodes[n].position.clone(); this.ring0 = M.nodes.ring_b?.position.x || 0;
    const mat = fuelMaterial({ cell: 0.062 }); this.blocks = Array.from({ length: N }, (_, i) => { const b = new BoreBlock(g, mat, { len: LEN, R: R1 }); b.home = G0 + i * (LEN + GAP); b.mesh.position.set(b.home, 0, 0); b.set(() => [R0, 0]); return b; });
    // The trolley and its rails; without the model also a post and a spring
    const iron = paint(IRON, { roughness: 0.5 }), red = paint('#c8442f'), t = this.trolley = new THREE.Group(), sled = this.sled; (sled ? fixed : g).add(t); if (sled) { t.position.copy(this.home); t.scale.setScalar(s); } const y = -1.4, tw = sled ? 3.5 : 2.3, tx = sled ? -2.06 : -1.8; rbox(tw, 0.10, 1.10, 0.03, iron, t, tx, y - 0.06, -0.03); for (const x of [tx - tw * 0.36, tx + tw * 0.36]) for (const z of [-0.50, 0.44]) { const w = cyl(0.10, 0.10, 0.07, red, t, x, y - 0.12, z, 22); w.rotation.x = PI / 2; const h = cyl(0.03, 0.03, 0.085, paint(BRASS, { metalness: 0.7 }), t, x, y - 0.12, z, 12); h.rotation.x = PI / 2; }
    const X = v => at.x + v * s, Yf = at.y + (y - 0.22) * s; for (const z of [-0.50, 0.44]) rbox(5.2 * s, 0.05, 0.09, 0.012, paint('#8d959e', { metalness: 0.6, roughness: 0.35 }), fixed, X(-2.06), Yf + 0.02, at.z + z * s);
    if (!sled) {
      const px = this.post = X(-4.05); rbox(0.20, at.y + 0.34, 0.26, 0.04, red, fixed, px, (at.y + 0.34) / 2, at.z); const br = rbox(0.12, 1.55, 0.16, 0.03, red, fixed, px - 0.36, 0.72, at.z); br.rotation.z = -0.50; rbox(1.3, 0.09, 0.7, 0.03, iron, fixed, px - 0.22, 0.05, at.z); cyl(0.26, 0.26, 0.06, iron, fixed, px + 0.13, at.y, at.z, 30).rotation.z = PI / 2;
      const helix = Array.from({ length: 180 }, (_, i) => { const u = i / 179, a = u * PI * 2 * 7; return V3(u, Math.cos(a) * 0.17, Math.sin(a) * 0.17); }); this.spring = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 420, 0.024, 8), paint('#e0ad3c', { metalness: 0.5, roughness: 0.3 }), fixed); this.plate = cyl(0.24, 0.24, 0.06, iron, g, -3.30, 0, 0, 30); this.plate.rotation.z = PI / 2; const rod = cyl(0.05, 0.05, 0.16, iron, g, -3.2, 0, 0, 14); rod.rotation.z = PI / 2;
    }
    // The wooden tray the blocks wait in, before they are pushed over into the tube
    const tray = this.tray = new THREE.Group(), wood = paint(WOOD, { roughness: 0.75 }), ro = 0.580, ri = 0.522, a0 = -PI / 2 - 0.16, a1 = -PI / 2 + 1.02, sh = new THREE.Shape(); fixed.add(tray); tray.position.copy(this.home); tray.scale.setScalar(s); this.tray0 = this.home.x; sh.absarc(0, 0, ro, a0, a1, false); sh.absarc(0, 0, ri, a1, a0, true); const gut = mesh(new THREE.ExtrudeGeometry(sh, { depth: 2.26, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 14 }), wood, tray); gut.rotation.y = PI / 2; gut.position.x = -0.70;
    const deep = -this.home.y / s; for (const x of [-0.36, 1.22]) { rbox(0.13, 0.13, 0.66, 0.02, wood, tray, x, -0.635, -0.20); for (const [z, a] of [[-0.44, 0.10], [0.04, -0.10]]) { const l = rbox(0.11, -deep - 0.66, 0.11, 0.02, wood, tray, x, (deep - 0.68) / 2, z); l.rotation.x = a; } rbox(0.13, 0.07, 0.78, 0.02, wood, tray, x, deep + 0.045, -0.20); } rbox(1.64, 0.09, 0.07, 0.02, wood, tray, 0.43, -1.16, -0.20);
    // The board that shows how hard it pushes
    const B = this.board = new THREE.Group(); fixed.add(B); B.position.set(X(-1.75), 0.44, at.z + 0.62 * s); B.rotation.x = -0.34; rbox(1.50, 0.34, 0.05, 0.03, matte(CREAM), B); ['#a9d08a', '#d8d36a', '#f3b23c', '#ee7a35', '#d93a2b'].forEach((c, i) => rbox(0.262, 0.15, 0.03, 0.012, matte(c), B, 0.548 - i * 0.274, 0.045, 0.022)); for (const x of [-0.6, 0.6]) rbox(0.06, 0.5, 0.06, 0.015, matte(WOOD), B, x, -0.28, -0.05); const pt = this.point = new THREE.Group(); B.add(pt); const tri = mesh(new THREE.ConeGeometry(0.055, 0.13, 3), paint('#2f3238'), pt); tri.position.set(0, -0.085, 0.055); tri.rotation.y = PI / 6; rbox(0.02, 0.18, 0.02, 0.006, paint('#2f3238'), pt, 0, 0.04, 0.052);
    this.D = new Duct(CONTOUR, { after: 3.4 }); this.bore = []; for (let i = 0; i < this.D.n; i++) { const x = this.D.x0 + i * this.D.h; if (x >= G0 && x <= G1) this.bore.push(i); } this.S = new Stream(L.fx, this.D, { at: this.gas = at.clone(), scale: s, max: phone ? 2300 : 3900, size: 0.0115, pace: 7.5, bend: 0.62, hot: [2.0, 6.6], blot: 0.10, fire: 0.13 });
    rocketFlow(this.D, { pc: 24, pa: 1 }); this.S.tune(); this.S.source({ kind: HOT, T: 9, place: () => [G0 + (this.front - G0) * Math.random(), 0.93 + 0.06 * Math.random()] }); this.D.still(); this.edges = [1, -1].map(() => L.fx.add(new EdgeFire(L.fx, 41, { freq: 26, order: 1 })));
    this.lit = false; this.out = false; this.t = 0; this.front = G0; this.pace = 1; this.r = R0; this.push = 0; this.x = 0; this.v = 0; this.load = 1; this.close = 1; this.k = 0; this.shift = 0; this.aside = 0; this.pose(0);
  }
  // load: 0 the blocks wait outside on the right … 1 all in · aside: 1 their tray has rolled away · close: 0 the nozzle hangs aside … 1 bolted on
  pose(dt) {
    const { M, s, g, at } = this; at.copy(this.home); at.x -= this.x; g.position.copy(at); this.gas.copy(at); g.position.x += this.shift; this.fixed.position.x = this.shift; this.tray.position.x = this.tray0 + this.aside * 7; this.tray.visible = this.aside < 1; const far = (1 - this.load) * (G1 - G0 + 0.30); this.blocks.forEach(b => { b.mesh.position.x = b.home + far; }); const n = M.nodes.nozzle, p = n?.userData.pull || [1.1, 0, 0], c = 1 - this.close; if (n) { n.position.set(this.rest.nozzle.x + p[0] * c, this.rest.nozzle.y + p[1] * c + 1.9 * st(clamp(c, 0, 1)), this.rest.nozzle.z + p[2] * c); n.visible = c < 0.97; } const rb = M.nodes.ring_b, rp = rb?.userData.pull; if (rp && this.sled) { rb.position.x = this.ring0 + rp[0] * c * 0.7; rb.position.y = 1.9 * st(clamp(c, 0, 1)); rb.visible = c < 0.97; }
    const q = this.x / s; if (this.sled) { const k = this.sled; k.stand.position.x = k.x0 + q; k.spring.position.x = k.x1 + q; k.spring.scale.x = Math.max(0.2, (k.len - q) / k.len); } else { const a = this.post + 0.16, b = at.x - 3.33 * s; this.spring.position.set(a, at.y, at.z); this.spring.scale.x = Math.max(0.05, b - a); } this.point.position.x = 0.66 - 1.34 * clamp(this.push, 0, 1.05);
  }
  ignite() { if (this.lit) return; this.lit = true; const L = this.L; L.play('ignition', 0.6, 0.95); L.play('whoomph', 0.6, 0.8); L.rig.shake = 0.9; this.S.burst(G0 + 0.02, 0, 60, { speed: 4.5, life: 0.35, r: 0.014, spread: 1.2 }); }
  // How far along it is: 0 just lit … 1 burnt out
  get done() { return clamp((this.r - R0) / (R1 - R0), 0, 1); }
  update(dt) {
    const { D, S, L } = this;
    if (this.lit && !this.out) { this.t += dt; this.front = Math.min(G1, this.front + dt * (1.6 + 2.2 * (this.front - G0))); this.r += dt * this.pace * (R1 - R0) / 15; if (this.done >= 1) { this.out = true; L.play('puff', 0.6, 0.6); this.onOut?.(); } }
    // Every place of the wall burns as deep as the time since the fire came by.
    const rr = x => this.lit ? Math.min(R1, R0 + Math.max(0, this.r - R0 - 0.004 * (x - G0) * (this.done < 0.9 ? 1 : 0))) : R0, on = x => this.lit && !this.out && x <= this.front ? 1 : 0; this.k += ((this.lit && !this.out ? 1 : 0) - this.k) * Math.min(1, dt * (this.out ? 5 : 16));
    if (this.lit && !this.gone) { const last = this.blocks[N - 1]; for (const b of this.blocks) b.set(x => { const X = b.home + x; return [this.out ? R1 : rr(X), on(X)]; }); if (this.out) this.gone = true; void last; }
    for (const i of this.bore) D.wall[i] = this.load < 1 ? 0.52 : this.out ? 0.52 : rr(D.x0 + i * D.h); const long = clamp((this.front - G0) / (G1 - G0), 0, 1), f = this.lit && !this.out ? this.r / R1 * long : 0; this.flow = (this.flow || 0) + (f - (this.flow || 0)) * Math.min(1, dt * (this.out ? 3.2 : 14)); const fl = this.flow, info = rocketFlow(D, { pc: 1 + 24 * fl, pa: 1, Tc: 1 + 9.5 * Math.min(1, fl * 4) }); for (let i = 0; i < D.n; i++) { const x = D.x0 + i * D.h; if (x > G1 && x < 0.40) D.out[i] = D.wall[i] * 0.95 - 0.018; }
    if (fl > 0.01) for (const i of this.bore) D.u[i] *= clamp((D.x0 + i * D.h - G0) / Math.max(0.05, this.front - G0), 0.05, 1); const p = info.F * (1 + 24 * fl) / 25; this.F1 ??= 1.32; this.push += ((fl > 0.02 ? p / this.F1 : 0) - this.push) * Math.min(1, dt * 12); const trem = this.push * 0.012 * Math.sin(this.t * 61); this.v += ((this.push * (this.sled ? this.sled.travel * this.s : 0.46) - this.x) * 190 - this.v * 13) * dt; this.x += this.v * dt; void trem;
    S.sources[0].on = f > 0; S.step(dt, Math.max(0.001, fl)); this.pose(dt);
    this.edges.forEach((e, j) => { const q = j ? -1 : 1, n = 41, s = this.s, h = 0.10 * this.k; e.on = this.k > 0.02 && !this.out; if (!e.on) return; for (let i = 0; i < n; i++) { const x = G0 + (G1 - G0) * i / (n - 1), y = rr(x), b = on(x) && y < R1 - 0.003 ? h * (0.7 + 0.5 * soft(0, 0.25, this.front - x)) : 0; e.put(i, this.at.x + x * s, this.at.y + q * y * s, this.at.z + 0.004, 0.45, -q, 0, b * s, i / (n - 1)); } e.sync(); });
    L.loop('rocket', 0.62 * Math.min(1, this.flow * 1.3), 0.72 + 0.35 * this.flow, 0.08); if (this.lit && !this.out) L.rig.shake = Math.max(L.rig.shake, 0.10 + 0.12 * this.push);
  }
  remove() { const { L } = this; for (const e of this.edges) L.fx.remove(e); for (const i of [this.S.g, this.S.body, this.S.blaze]) L.fx.remove(i); this.restore(); away(this.g); away(this.fixed); L.loop('rocket', 0, 1, 0.2); }
  restore() { const { M, sled } = this; for (const o of this.hidden) o.visible = true; if (sled) { sled.stand.position.x = sled.x0; sled.spring.position.x = sled.x1; sled.spring.scale.x = 1; } for (const n in this.rest) { M.nodes[n].position.copy(this.rest[n]); M.nodes[n].visible = true; } const rb = M.nodes.ring_b; if (rb) { rb.position.set(this.ring0, 0, 0); rb.visible = true; } if (!this.own) M.root.removeFromParent(); }
}
export { G0, G1, LEN };
