// The stage of the jet lesson: a test stand like a fairground machine. The engine hangs from it on two chains, so its push swings it forward, to the left; a long
// red pointer swings along and shows on a curved dial how hard it pushes. On the dial's lower rail runs an orange handle, the fuel tap: the pointer always creeps to where the
// handle stands. Ten lamps and a bell belong to the game. Everything hangs together, so that a balloon can carry the whole thing into the sky.
//
//   new Stand(parent)   .y: how high it is lifted · place(a): the engine's place at a swing of a radians · pose({ a, handle, … }) every frame
//   new Cart(parent)    the low trolley on which the engine's parts wait
//   new Rush(fx)        streaks of wind that shoot past something fast
//   new Glint(fx)       the golden light that runs along the shaft
// Angles on the dial: 0 straight down, more to the left. Metres, the garage's frame.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Grains } from './air.js';
import { bell, lathe, matte, mesh, paint } from './things.js';

const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = (x, y, z) => new THREE.Vector3(x, y, z);
export const Z = 10.9, BACK = 9.82, TOP = 5.35, CHAIN = 1.45, AXIS = TOP - CHAIN - 0.82, REACH = 4.08, LUG = 1.3;   // the engine's plane, the frame's plane, the height of the hinges, chain length, height of the resting engine, the pointer's length, where the chains hold
const box = (w, h, d, x, y, z, { r = 0.03, rz = 0, rx = 0 } = {}) => { const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2)); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
const join = L => { const g = mergeGeometries(L.map(g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal'].includes(k)) q.deleteAttribute(k); return q; })); for (const x of L) x.dispose(); return g; };
const onDial = (r, a, z = 0) => V(-Math.sin(a) * r, -Math.cos(a) * r, z);
// A piece of a ring, from angle a0 to a1, between two radii.
export function sector(r0, r1, a0, a1, depth = 0.05, bevel = 0.012) {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * 26)), P = []; for (let i = 0; i <= n; i++) { const p = onDial(r1, a0 + (a1 - a0) * i / n); P.push(new THREE.Vector2(p.x, p.y)); } for (let i = n; i >= 0; i--) { const p = onDial(r0, a0 + (a1 - a0) * i / n); P.push(new THREE.Vector2(p.x, p.y)); }
  return new THREE.ExtrudeGeometry(new THREE.Shape(P), { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1 });
}
const COL = { wood: '#2f6b70', edge: '#24525a', cream: '#f6e9cb', iron: '#3b4550', brass: '#dba63c', red: '#e23b2e', gold: '#ffc93c', dark: '#22414b', handle: '#ff8a24' };
const A0 = -0.03, A1 = 0.79, BAND = [REACH + 0.03, REACH + 0.33], STRIP = [REACH + 0.365, REACH + 0.545], RAIL = REACH + 0.67, EM = 9;   // EM: by day only a tenth of a glow comes through in the painted look, so out here everything that shines is told to shine more

export class Stand {
  constructor(parent, lever) {
    this.lever = lever; const g = this.g = new THREE.Group(); parent.add(g); this.t = 0; const wood = paint(COL.wood, { roughness: 0.6 }), iron = paint(COL.iron, { roughness: 0.55 }), brass = paint(COL.brass, { roughness: 0.3, metalness: 0.4 });
    // ---- the frame ----
    const W = 3.55, bx = [box(2 * W + 0.7, 0.30, 0.26, 0, TOP + 0.14, BACK, { r: 0.05 })]; for (const s of [-1, 1]) bx.push(box(0.26, TOP + 0.1, 0.26, s * W, (TOP + 0.1) / 2, BACK, { r: 0.05 }), box(0.17, 1.35, 0.14, s * (W - 0.46), TOP - 0.42, BACK, { rz: -s * 0.79 }), box(0.26, 0.2, 2.7, s * W, 0.02, BACK + 0.45, { r: 0.05 }), box(0.15, 1.5, 0.13, s * W, 0.62, BACK + 0.62, { rx: -0.80 }));
    mesh(join(bx), wood, g); const ir = [], br = [];
    for (const s of [-1, 1]) { ir.push(box(0.13, 0.13, Z - BACK + 0.34, s * LUG, TOP + 0.02, (Z + BACK) / 2 + 0.05, { r: 0.03 }), box(0.10, 0.55, 0.10, s * LUG, TOP + 0.36, BACK + 0.32, { rx: 0.95 }), new THREE.CylinderGeometry(0.085, 0.085, 0.10, 18).rotateZ(PI / 2).translate(s * LUG, TOP - 0.02, Z), box(0.34, 0.42, 0.30, s * W, 0.16, BACK, { r: 0.04 })); br.push(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 12).rotateZ(PI / 2).translate(s * LUG, TOP - 0.02, Z), new THREE.SphereGeometry(0.15, 18, 12).translate(s * (W + 0.40), TOP + 0.14, BACK), new THREE.SphereGeometry(0.12, 18, 12).translate(s * W, TOP + 0.38, BACK)); }
    br.push(new THREE.TorusGeometry(0.17, 0.045, 10, 26).translate(0, TOP + 0.44, BACK)); this.ring = V(0, TOP + 0.6, BACK); mesh(join(ir), iron, g); mesh(join(br), brass, g);
    // ---- the dial, turned about the hinge in the middle of the beam ----
    const d = this.dial = new THREE.Group(); d.position.set(0, TOP, BACK + 0.15); g.add(d); const lo = lever.lo, hi = lever.hi;
    mesh(sector(BAND[0] - 0.05, STRIP[1] + 0.05, A0 - 0.02, A1 + 0.02, 0.05), paint(COL.edge, { roughness: 0.6 }), d).position.z = 0; mesh(sector(BAND[0], BAND[1], A0, A1, 0.02, 0.006), matte(COL.cream), d).position.z = 0.05; mesh(sector(STRIP[0], STRIP[1], A0, A1, 0.012, 0.005), matte(COL.dark), d).position.z = 0.05;
    const tk = []; for (let i = 0; i <= 10; i++) { const a = lever.at(i / 10), L = i % 5 ? 0.09 : 0.17; tk.push(sector(BAND[1] - L, BAND[1] - 0.01, a - 0.0028 * (i % 5 ? 1 : 1.7), a + 0.0028 * (i % 5 ? 1 : 1.7), 0.006, 0)); } mesh(join(tk), matte('#6f6350'), d, false).position.z = 0.075;
    const rail = Array.from({ length: 24 }, (_, i) => onDial(RAIL, lo - 0.02 + (hi - lo + 0.04) * i / 23, 0.06)); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), 40, 0.022, 8), brass, d); for (const a of [lo - 0.03, hi + 0.03]) { const b = mesh(sector(STRIP[1], RAIL + 0.05, a - 0.012, a + 0.012, 0.04, 0.006), iron, d); b.position.z = 0.03; }
    // the board's two legs, and the bell at the far end
    this.legs = mesh(join([box(0.11, 1.16, 0.08, -0.22, -4.86, -0.02), box(0.11, 1.9, 0.08, -2.4, -4.5, -0.02), box(0.5, 0.09, 0.5, -0.22, -5.40, 0), box(0.5, 0.09, 0.5, -2.4, -5.40, 0)]), wood, d);
    this.bell = new THREE.Group(); this.bell.position.copy(onDial(BAND[0] - 0.06, hi + 0.085, 0.14)); d.add(this.bell); const b = bell(0.17, '#f0b93a'); b.position.y = -0.24; this.bell.add(b); mesh(sector(BAND[0] - 0.35, BAND[0] + 0.05, hi + 0.115, hi + 0.14, 0.05, 0.008), iron, d).position.z = 0.05; this.bellV = this.bellA = 0;
    // ---- the golden field ----
    const f = this.field = new THREE.Group(); f.position.z = 0.078; d.add(f); this.fieldM = matte(COL.gold, { emissive: '#ffb21a', emissiveIntensity: 0.4 * EM }); this.fieldG = mesh(new THREE.BufferGeometry(), this.fieldM, f, false); this.half = 0; 
    this.chev = [-1, 1].map(s => { const q = new THREE.Group(); f.add(q); for (let i = 0; i < 3; i++) { const sh = new THREE.Shape([[0, 0.085], [0.055, 0.085], [0.13, 0], [0.055, -0.085], [0, -0.085], [0.075, 0]].map(p => new THREE.Vector2(p[0], p[1]))), m = mesh(new THREE.ShapeGeometry(sh), matte(i ? '#ffd968' : '#fff2c4', { emissive: '#ffcf4a', emissiveIntensity: 0.5 * EM, side: THREE.DoubleSide }), q, false); m.position.x = i * 0.12; } q.userData.s = s; q.visible = false; return q; }); this.setField(0);
    // ---- lamps ----
    this.lampOff = matte('#8c8672'); this.lampOn = matte('#ffe27a', { emissive: '#ffcb3a', emissiveIntensity: 0.6 * EM }); this.halo = matte('#ffd95c', { emissive: '#ffbf2a', emissiveIntensity: 0.5 * EM, transparent: true, opacity: 0.45, depthWrite: false }); const lg = new THREE.SphereGeometry(0.066, 16, 12), hg = new THREE.SphereGeometry(0.15, 16, 12), cg = new THREE.TorusGeometry(0.074, 0.016, 8, 20);
    this.lamps = Array.from({ length: 10 }, (_, i) => { const a = lo + (hi - lo) * (i + 0.5) / 10, p = onDial((STRIP[0] + STRIP[1]) / 2, a, 0.085), m = mesh(lg, this.lampOff, d, false), h = mesh(hg, this.halo, d, false), c = mesh(cg, brass, d, false); m.position.copy(p); h.position.copy(p); c.position.copy(p); h.visible = false; return { m, h, k: 0 }; }); this.lit = 0;
    // ---- the pointer ----
    const p = this.pointer = new THREE.Group(); p.position.set(0, TOP, BACK + 0.26); g.add(p); mesh(join([box(0.075, REACH - 0.42, 0.05, 0, -(REACH - 0.42) / 2, 0, { r: 0.012 })]), paint('#e9eef0', { roughness: 0.35 }), p);
    const tip = new THREE.Shape([[-0.055, 0.02], [0.055, 0.02], [0.055, -0.10], [0.185, -0.10], [0, -0.50], [-0.185, -0.10], [-0.055, -0.10]].map(q => new THREE.Vector2(q[0], q[1]))); const tm = mesh(new THREE.ExtrudeGeometry(tip, { depth: 0.045, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.012, bevelSegments: 2 }), matte(COL.red), p); tm.position.set(0, -REACH + 0.44, -0.02);
    mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.10, 28).rotateX(PI / 2), brass, p).position.z = 0.02; mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 16).rotateX(PI / 2), iron, p).position.z = 0.04;
    // ---- the handle: a ball on a stem below the rail, with a finger that points at the scale ----
    const h = this.handle = new THREE.Group(); d.add(h); this.handleM = paint(COL.handle, { roughness: 0.25, emissive: COL.handle, emissiveIntensity: 0.25 }); mesh(new THREE.SphereGeometry(0.115, 22, 16), this.handleM, h).position.set(0, -RAIL - 0.17, 0.09); mesh(join([box(0.05, 0.30, 0.05, 0, -RAIL - 0.02, 0.09, { r: 0.015 }), box(0.17, 0.09, 0.10, 0, -RAIL, 0.07, { r: 0.02 })]), iron, h);
    const fg = new THREE.Shape([[-0.07, 0], [0.07, 0], [0, 0.12]].map(q => new THREE.Vector2(q[0], q[1]))); mesh(new THREE.ShapeGeometry(fg), this.handleM, h, false).position.set(0, -RAIL + 0.045, 0.125);
    // ---- the chains ----
    const N = 17, link = new THREE.TorusGeometry(0.042, 0.0125, 6, 12).scale(0.72, 1.18, 1); this.chains = [-1, 1].map(s => { const c = new THREE.Group(), I = new THREE.InstancedMesh(link, iron, N), M = new THREE.Matrix4(), Q = new THREE.Matrix4(); for (let i = 0; i < N; i++) { M.makeRotationY(i % 2 ? PI / 2 : 0); M.premultiply(Q.makeTranslation(0, -0.05 - i * (CHAIN - 0.08) / (N - 1), 0)); I.setMatrixAt(i, M); } I.castShadow = true; I.frustumCulled = false; c.add(I); c.position.set(s * LUG, TOP - 0.02, Z); g.add(c); return c; });
    this.stow = 0; this.a = 0;
  }
  get y() { return this.g.position.y; } set y(v) { this.g.position.y = v; }
  // Where the engine's middle hangs when the chains lean by a.
  place(a, out = V(0, 0, 0)) { return out.set(-Math.sin(a) * CHAIN, TOP - Math.cos(a) * CHAIN - 0.82, Z).add(this.g.position); }
  on(r, a, z = 0.1, out = V(0, 0, 0)) { return out.set(-Math.sin(a) * r, TOP - Math.cos(a) * r, BACK + 0.15 + z).add(this.g.position); }     // a place on the dial, in the garage's frame
  tip(out) { return this.on(REACH, this.a, 0.12, out); } knob(a, out) { return this.on(RAIL + 0.17, a, 0.1, out); }
  setField(half) { if (half === this.half) return; this.half = half; this.field.visible = half > 0; if (!half) return; this.fieldG.geometry.dispose(); this.fieldG.geometry = sector(BAND[0] + 0.012, BAND[1] - 0.012, -half, half, 0.012, 0.006); for (const q of this.chev) { const s = q.userData.s, m = (BAND[0] + BAND[1]) / 2; q.position.copy(onDial(m, s * (half + 0.012), 0.03)); q.rotation.z = -s * half; q.scale.x = -s; } }
  ding(v = 5) { this.bellV += v; }
  // a: swing · handle: where the handle stands · field: { at, dir, in } or null · lit: lamps that are on (with a fraction) · stow 0…1: dial and pointer turned away over the top
  pose({ a = 0, handle = null, field = null, lit = 0, free = false }, dt) {
    this.t += dt; this.a = a; const st = this.stow; this.dial.rotation.z = st * 2.9; this.pointer.rotation.z = -a + st * 2.9; this.dial.visible = this.pointer.visible = st < 0.98; for (const c of this.chains) { c.rotation.z += ((free ? 0.05 * Math.sin(this.t * 2.2) : -a) - c.rotation.z) * (free ? Math.min(1, dt * 5) : 1); }
    if (handle != null) this.handle.rotation.z = -handle; this.bellV += (-this.bellA * 90 - this.bellV * 2.4) * dt; this.bellA += this.bellV * dt; this.bell.rotation.z = clamp(this.bellA, -0.7, 0.7);
    if (field) { this.setField(field.half); this.field.rotation.z = -field.at; const pu = 0.5 + 0.5 * Math.sin(this.t * 9); this.fieldM.emissiveIntensity = EM * (field.in ? 0.42 + 0.12 * pu : 0.08); this.fieldM.color.set(field.in ? '#ffe066' : '#f2b53a'); for (const q of this.chev) { const on = field.dir === q.userData.s; q.visible = on; if (on) q.children.forEach((c, i) => { c.visible = (this.t * 7 - i) % 3 > 0.8 || field.phase === 'go'; }); } } else if (this.half) this.setField(0);
    for (let i = 0; i < 10; i++) { const L = this.lamps[i], on = clamp(lit - i, 0, 1) >= 1 ? 1 : 0; if (on !== L.on) { L.on = on; L.m.material = on ? this.lampOn : this.lampOff; L.k = on ? 1 : 0; } L.k = Math.max(0, L.k - dt * 1.6); L.h.visible = on > 0; L.m.scale.setScalar(1 + 0.8 * L.k); L.h.scale.setScalar(1 + 0.9 * L.k); }
  }
}

// ---------- The trolley ----------
export class Cart {
  constructor(parent, w = 5.9) {
    const g = this.g = new THREE.Group(); parent.add(g); mesh(join([box(w, 0.09, 1.05, 0, 0.24, 0, { r: 0.03 })]), matte('#c98f52'), g); mesh(join([box(w + 0.12, 0.13, 0.07, 0, 0.25, 0.55), box(w + 0.12, 0.13, 0.07, 0, 0.25, -0.55), box(0.07, 0.13, 1.1, w / 2 + 0.03, 0.25, 0), box(0.07, 0.13, 1.1, -w / 2 - 0.03, 0.25, 0)]), paint('#d8402f', { roughness: 0.5 }), g);
    const wh = []; for (const x of [-1, 1]) for (const z of [-1, 1]) wh.push(new THREE.CylinderGeometry(0.15, 0.15, 0.10, 20).rotateX(PI / 2).translate(x * (w / 2 - 0.5), 0.04, z * 0.5)); mesh(join(wh), paint('#3b4550', { roughness: 0.7 }), g); this.w = w;
  }
}

// ---------- Wind past something fast ----------
export class Rush {
  constructor(fx, { max = 170, r = 4.6, order = 2 } = {}) { this.g = fx.add(new Grains(fx, { max, stretch: 0.02, px: 0.9, order, shine: 0.2, soft: 0.6 })); this.max = max; this.r = r; this.p = Array.from({ length: max }, () => [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1, 0.5 + Math.random()]); this.k = 0; }
  // at: the middle of what moves · vx, vy: its own speed (m/s) · want: how strong · air: how thick the air is
  update(dt, at, vx, vy, want = 1) {
    this.k += (want - this.k) * Math.min(1, dt * 3); const v = Math.hypot(vx, vy); if (this.k < 0.01 || v < 2) { if (this.g.count) { this.g.count = 0; this.g.sync(); } return; } let n = 0; const s = Math.min(24, 4 + v * 0.22), ux = -vx / v * s, uy = -vy / v * s, R = this.r;
    for (const p of this.p) { p[0] += ux * dt * p[3] / R; p[1] += uy * dt * p[3] / R; for (let i = 0; i < 2; i++) if (p[i] > 1.25) { p[i] -= 2.5; p[1 - i] = Math.random() * 2.5 - 1.25; } else if (p[i] < -1.25) { p[i] += 2.5; p[1 - i] = Math.random() * 2.5 - 1.25; } const e = Math.min(1, (1.25 - Math.max(Math.abs(p[0]), Math.abs(p[1]))) * 3); this.g.set(n++, at.x + p[0] * R, at.y + p[1] * R, at.z + p[2] * 2.2 - 0.3, 0.009 + 0.008 * p[3], ux * p[3] * 3.4, uy * p[3] * 3.4, 0, 0.97, 0.99, 1, 0.75 * this.k * e, 0); } this.g.count = n; this.g.sync();
  }
}

// ---------- The golden light along the shaft ----------
export class Glint {
  constructor(fx, max = 420) { this.g = fx.add(new Grains(fx, { max, stretch: 0.012, px: 1.6, order: 8, shine: 0.15, soft: 0.5 })); this.max = max; this.runs = []; }
  // From one place of the engine to another (its own x), in `sec` seconds.
  run(x0, x1, sec = 0.9) { this.runs.push({ x0, x1, sec, t: 0 }); }
  // put(x, y, z) → a place in the garage's frame, for places of the engine
  update(dt, put, p = V(0, 0, 0)) {
    let n = 0; for (const r of this.runs) { r.t += dt; const u = r.t / r.sec; for (let i = 0; i < 140 && n < this.max; i++) { const b = i / 140, k = u - b * 0.62; if (k < 0 || k > 1) continue; const x = r.x0 + (r.x1 - r.x0) * k, a = x * 5.5 + (i % 2) * PI, q = 0.05 + 0.13 * b; put(x, Math.cos(a) * q, 0.90 + Math.sin(a) * q * 0.4, p); const e = (1 - b) * Math.min(1, (1 - k) * 8 + 0.2); this.g.set(n++, p.x, p.y, p.z, b < 0.03 ? 0.075 : 0.044 * (1 - b * 0.7), 0, 0, 0, 1, b < 0.03 ? 0.96 : 0.80 - 0.12 * b, b < 0.03 ? 0.70 : 0.16, e, 0.25); } } this.runs = this.runs.filter(r => r.t < r.sec * 1.4); this.g.count = n; this.g.sync();
  }
}
