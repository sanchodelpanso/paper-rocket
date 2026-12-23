// What the two rocket lessons share (lessons/liquid.js, lessons/vacuum.js): the fire of a liquid rocket engine and the cut-open engine on its sled.
//
//   contour(xe)   the inside of every rocket nozzle here (liquidShape.js)
//   Burner        two valves, a spark, a chamber and its flame: sim/duct.js says how the gas flows, garage/stream.js shows it, `push` is what it does to the engine
//   Bench         the model engine_liquid on its rail: levers, tanks, spring and needle, the sliding bell, the cooled wall that can glow and melt
//   Puffs         painted fog, steam and dust
//
// Lengths are the model's own (metres at scale 1): the gas flows along +x, the axis is y 0, z 0, the viewer stands at +z.
import * as THREE from 'three';
import { Duct, rocketFlow } from '../sim/duct.js';
import { Stream, FUEL, OX, HOT } from './stream.js';
import { Grains, Wash } from './air.js';
import { mesh, paint } from './things.js';
import { BACK, MEDIUM, PC, SHORT, WIDE, contour, radiusAt } from './liquidShape.js';
export { BACK, MEDIUM, PC, SHORT, WIDE, contour, radiusAt };

const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, s3 = t => t * t * (3 - 2 * t), soft = (a, b, x) => s3(clamp((x - a) / (b - a), 0, 1));
export const BEST = 1 / 3;   // the share of fuel at which nothing is left over: one part of fuel eats two of oxygen
export const phone = () => Math.min(innerWidth, innerHeight) < 520;

// ---------- The fire ----------
// at: where the throat is (a Vector3 you may move) · turn: -π/2 under a flying rocket · after: how long the jet is · holes: the injector's [[y, z, kind]]
// sep: the flame lets go of the wall where its pressure falls to this share of the air's · shake: how much push it loses then · shape(D, info, dt): may redraw the free flame · sway(M, x): may move its grains
export class Burner {
  constructor(L, { at, scale = 1, turn = 0, bell = SHORT, after = 5, max = phone() ? 2500 : 4400, pc = PC, pa = 1, pace = 9, holes = null, order = 3, sep = 0.36, shake = 0 } = {}) {
    Object.assign(this, { L, pc, pa, after, sep, shake, xe: bell, shape: null, sway: null, wantF: 0, wantO: 0, f: 0, o: 0, phi: BEST, thr: 1, k: 0, share: 0, heat: 0, push: 0, pile: 0, sparking: 0, lit: false, sag: 0, wet: true, floorY: -9, on: null }); this.D = new Duct(contour(bell), { after });
    const S = this.S = new Stream(L.fx, this.D, { cover: 1, at, scale, max, pace, order }); S.turn = turn; S.taper = true; this.ref = rocketFlow(this.D, { pc, pa: 1 }).F * pc; S.tune(); S.fireGrid(BACK, 0.05, 13, 7, 0.46); this.D.still();
    // The injector's holes: fuel and oxygen come through their own, in pairs that aim at each other.
    const H = holes || Array.from({ length: 24 }, (_, i) => { const out = i % 2, a = Math.floor(i / 2) / 12 * PI * 2 + out * 0.26, r = out ? 0.31 : 0.16; return [Math.cos(a) * r, Math.sin(a) * r, (i + Math.floor(i / 2)) % 2]; }), of = k => H.filter(h => h[2] === k).map(h => ({ q: (h[0] ** 2 + h[1] ** 2) / 0.42 ** 2, f: Math.acos(clamp(h[0] / (Math.hypot(h[0], h[1]) || 1), -1, 1)) })), F = of(0), O = of(1);
    const from = A => () => { const h = A[Math.random() * A.length | 0], j = Math.random() - 0.5; return [BACK + 0.04, clamp((Math.sqrt(h.q) + j * 0.07) ** 2, 0, 1), clamp(h.f + (Math.random() - 0.5) * 0.10, 0, PI)]; };
    S.source({ kind: FUEL, share: () => this.f * this.phi * this.thr, place: from(F), w: -0.45 }); S.source({ kind: OX, share: () => this.o * (1 - this.phi) * this.thr, place: from(O), w: 0.45 });
    // Cold liquid falls in a bow once it is out of the bell, and splashes on the floor.
    S.map = (M, x) => { this.sway?.(M, x); if (this.sag <= 0.01 || x <= this.xe) return; const d = (x - this.xe) * S.s, t = d / 4.6, dy = 4.9 * t * t * this.sag / S.s; M[0] -= dy; M[2] -= 2 * dy / Math.max(0.05, x - this.xe); const low = this.floorY + 0.012; if (M[0] < low) { M[0] = low + Math.abs(Math.sin(x * 9 + M[1] * 40)) * 0.06; M[2] = 0; } };
  }
  get at() { return this.S.at; }
  setBell(xe) { if (Math.abs(xe - this.xe) < 0.003) return; this.xe = xe; this.D = this.S.D = new Duct(contour(xe), { after: this.after }); }
  // The same fire in another engine: where, how big, which way.
  put({ at, scale = this.S.s, turn = this.S.turn, pace = this.S.pace, sag = true, thick = 1 }) { const S = this.S, k = scale / S.s * thick; this.clear(); S.at.copy(at); S.s = scale; S.turn = turn; S.pace = pace; for (const w of [S.body, S.blaze]) w.d.uBlot.value *= k; this.wet = sag; rocketFlow(this.D, { pc: this.pc, pa: 1 }); S.tune(); this.D.still(); }
  // How the fire does: which part of what comes in finds a partner (0 … 1), and what is left over.
  get match() { const F = this.f * this.phi, O = this.o * (1 - this.phi), T = F + O; return T < 1e-3 ? 0 : 3 * Math.min(F, O / 2) / T; }
  get flowing() { return this.f + this.o > 0.04; }
  open(f = 1, o = 1) { this.wantF = +f; this.wantO = +o; } close() { this.open(0, 0); }
  spark(x = -1.27, y = 0.30, sec = 0.4) { this.sparking = sec; this.sx = x; this.sy = y; }
  tick(dt) {   // the valves and the chamber
    const kv = 1 - Math.exp(-dt / 0.10), S = this.S, G = S.grid; this.f += (this.wantF - this.f) * kv; this.o += (this.wantO - this.o) * kv;
    const F = this.f * this.phi, O = this.o * (1 - this.phi), T = F + O, burnt = this.match; S.left[FUEL] = F > 0.01 ? 1 - Math.min(F, O / 2) / F : 0; S.left[OX] = O > 0.01 ? 1 - Math.min(O, 2 * F) / O : 0;
    if (this.sparking > 0) { this.sparking -= dt; S.sparkAt(this.sx, this.sy, 0.13); }
    this.share += (Math.min(1, G.share * 1.35) - this.share) * Math.min(1, dt * 14); const fire = this.share * Math.min(1, burnt * 1.02), was = this.lit; this.heat = fire; this.lit = this.share > 0.22 && T > 0.15 && burnt > 0.05;
    const want = T * this.thr * (0.085 + 0.915 * fire * (0.35 + 0.65 * burnt)); this.k += (want - this.k) * (1 - Math.exp(-dt / (want > this.k ? 0.09 : 0.06))); if (this.f > 0.5 && this.o > 0.5 && !this.lit) this.pile += dt; else if (this.lit || !this.flowing) this.pile = 0;
    if (this.lit !== was) this.on?.(this.lit ? 'lit' : 'out');
  }
  // cold: how much of a liquid it still is (it sags and splashes)
  step(dt) {
    const S = this.S; this.tick(dt); const T = this.f * this.phi + this.o * (1 - this.phi), pc = this.pa + (this.pc - this.pa) * this.k; this.sag += ((this.heat > 0.15 || !this.wet ? 0 : 1) - this.sag) * Math.min(1, dt * 6);
    this.info = rocketFlow(this.D, { pc, pa: this.pa, Tc: 1 + 9.5 * Math.min(1, this.heat * 1.1), sep: this.sep }); this.shape?.(this.D, this.info, dt); this.F = this.info.F * pc / this.ref * (this.info.off ? 1 - this.shake : 1); this.push += (this.F - this.push) * (1 - Math.exp(-dt / 0.05));
    if (!this.flowing) { for (let i = 0; i < S.max; i++) if (S.live[i] && Math.random() < dt * 5) S.drop(i); if (this.k < 0.03) this.D.u.fill(0.012); }
    S.step(dt, T > 0.01 ? 0.35 + 0.65 * Math.min(1, this.k) : 0);
  }
  clear() { this.S.clear(); this.S.grid.heat.fill(0); this.S.grid.share = 0; this.share = this.heat = this.k = this.f = this.o = this.push = this.F = this.pile = 0; this.wantF = this.wantO = 0; this.lit = false; }
}

// ---------- Fog, steam, dust ----------
// Soft puffs that flow together into painted clouds in two flat tones. add(place, {...}) as often as you like; floor: they spread out over it.
const CLOUD = 'float w = s.a * (1.0 + 0.35 * wob(uv * 46.0)); vec3 c = mix(s.rgb * vec3(0.80, 0.87, 0.97), s.rgb, smoothstep(0.62, 0.78, w)); return vec4(c, smoothstep(0.26, 0.36, w) * uDense);';
export class Puffs {
  constructor(fx, { max = 240, blot = 0.17, order = 1, dense = 0.72 } = {}) {
    this.fx = fx; this.max = max; this.p = []; this.g = fx.add(new Grains(fx, { max, stretch: 0, px: 1.2, order: order + 1, shine: 0, soft: 1 })); this.dense = { value: dense };
    this.w = fx.add(new Wash(fx, this.g, { blot, order, weight: 'vG', tone: CLOUD.replace('uDense', dense.toFixed(2)), scale: 0.5 }));
  }
  add(x, y, z, { vx = 0, vy = 0, vz = 0, life = 1.6, c = [1, 1, 1], a = 0.5, rise = 0, drag = 1.6, floor = -9, r = 0.09 } = {}) { if (this.p.length >= this.max) return; this.p.push({ x, y, z, vx, vy, vz, t: 0, life: life * (0.7 + Math.random() * 0.6), c, a, rise, drag, floor, r: r * (0.7 + 0.6 * Math.random()) }); }
  step(dt) {
    let n = 0; const over = this.fx.u.uOver.value > 0; for (const p of this.p) { p.t += dt; const d = Math.exp(-dt * p.drag); p.vx *= d; p.vz *= d; p.vy = p.vy * d + p.rise * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor) { p.y = p.floor; const s = Math.hypot(p.vx, p.vz) || 1; p.vx += p.vx / s * -p.vy * 0.4; p.vz += p.vz / s * -p.vy * 0.4; p.vy = 0; } const u = p.t / p.life; if (u < 1) this.g.set(n++, p.x, p.y, p.z, p.r * (1 + u), 0, 0, 0, ...p.c, over ? 0.5 : 0.4 * (1 - u), Math.min(over ? 9 : 0.49, p.a * Math.min(1, p.t * 7) * (1 - u * u))); }
    this.p = this.p.filter(p => p.t < p.life); this.g.count = n; this.g.sync(); this.g.mesh.visible = !over;
  }
}

// ---------- The wall of the chamber ----------
// The fire heats it, most of all in the throat, where the gas is thickest and fast; the cold fuel in its channels carries the heat away.
// T: 0.12 cool … 0.42 it begins to glow … 1 it melts. Drawn as glowing metal in flat tones: the cut wall from the inside out, and what you see of the inner side.
const NT = 48;
export class HotWall {
  constructor(L, { x0 = -1.0, x1 = SHORT, thick = 0.074, z = 0.007 } = {}) {
    this.T = new Float32Array(NT).fill(0.12); this.x0 = x0; this.x1 = x1; this.max = 0.12; this.hot = 1;
    this.h = Float32Array.from({ length: NT }, (_, i) => { const x = this.x(i); return (0.18 / radiusAt(x)) ** 1.25 * (x > 0 ? 0.92 : 1); }); this.u = { uT: { value: this.T }, uX: { value: new THREE.Vector2(x0, x1) }, uHole: { value: new THREE.Vector4(-0.03, 1, 0.055, 0) } };
    const pos = [], at = [], ix = [], put = (x, y, zz, e, s) => { pos.push(x, y, zz); at.push(x, e, s); return pos.length / 3 - 1; };
    for (const s of [1, -1]) for (let i = 0; i < NT * 2; i++) { const x = mix(x0, x1, i / (NT * 2 - 1)), r = radiusAt(x), k = (radiusAt(x + 0.004) - radiusAt(x - 0.004)) / 0.008, q = 1 / Math.hypot(1, k), a = put(x, s * (r - 0.014), z, 0, s), b = put(x - thick * k * q * 0.6, s * (r + thick * q), z, 1, s); at[b * 3] = x; if (i) ix.push(a - 2, a, b - 2, a, b, b - 2); }
    for (let i = 0; i < NT * 2; i++) { const x = mix(x0, x1, i / (NT * 2 - 1)), a = put(x, 0.8, -0.03, 0.8, 9), b = put(x, -0.8, -0.03, -0.8, 9); if (i) ix.push(a - 2, a, b - 2, a, b, b - 2); }   // the glow in the air around it
    const M = 30, first = pos.length / 3; for (let i = 0; i < NT; i++) { const x = this.x(i), r = radiusAt(x) - 0.012; for (let j = 0; j <= M; j++) { const f = j / M * PI; put(x, Math.cos(f) * r, -Math.sin(f) * r, 0, 0); if (i && j) { const a = first + i * (M + 1) + j; ix.push(a - M - 2, a - 1, a - M - 1, a - 1, a, a - M - 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, L.fx.material(`in vec3 aAt; uniform float uT[${NT}]; uniform vec2 uX; out float vT; out vec3 vAt; void main() { float f = clamp((aAt.x - uX.x) / (uX.y - uX.x), 0.0, 0.9999) * ${NT - 1}.0; int i = int(f); vT = mix(uT[i], uT[i + 1], fract(f)); vAt = aAt; vec3 transformed = position;
      #include <project_vertex>
      }`, `in float vT; in vec3 vAt; uniform vec4 uHole;
      vec3 hot(float t) { const float e = 0.006; vec3 c = mix(vec3(0.66, 0.08, 0.07), vec3(0.95, 0.25, 0.08), smoothstep(0.50 - e, 0.50 + e, t)); c = mix(c, vec3(1.0, 0.50, 0.12), smoothstep(0.62 - e, 0.62 + e, t)); c = mix(c, vec3(1.0, 0.74, 0.22), smoothstep(0.74 - e, 0.74 + e, t)); c = mix(c, vec3(1.0, 0.92, 0.50), smoothstep(0.85 - e, 0.85 + e, t)); return mix(c, vec3(1.0, 1.0, 0.94), smoothstep(0.94 - e, 0.94 + e, t)); }
      void main() { float cut = min(1.0, abs(vAt.z)), w = 0.008 * sin(vAt.x * 41.0 + vAt.y * 3.0) + 0.006 * sin(vAt.x * 97.0 - vAt.y * 4.0), t = vT + w * cut - 0.20 * min(vAt.y, 1.0) * cut; vec3 c = hot(t); float a = step(0.42, t) * mix(0.9, 1.0, cut) * seen();
        if (vAt.z > 5.0) { float q = clamp(-vAt.x / 0.62, 0.0, 1.0), r = vAt.x < 0.0 ? 0.18 + 0.24 * q * q * (3.0 - 2.0 * q) : 0.18 + 0.70 * vAt.x / (1.0 + 0.55 * vAt.x), d = abs(vAt.y) - r - 0.06, h = (vT - 0.56) * 0.62 + 0.012 * sin(vAt.x * 23.0 + vAt.y * 9.0) + 0.006 * sin(vAt.x * 57.0 - vAt.y * 31.0) - d; if (d < 0.0) discard; c = vec3(1.0, 0.52, 0.14); a = (0.16 * smoothstep(0.0, 0.006, h) + 0.20 * smoothstep(0.07, 0.076, h)) * seen(); }
        if (uHole.w > 0.5 && vAt.z < 5.0 && vAt.z * uHole.y > 0.5) { float d = abs(vAt.x - uHole.x) / uHole.z + 0.12 * sin(vAt.y * 9.0) + 0.10 * sin(vAt.y * 23.0 + vAt.x * 60.0); if (d < 1.5) { c = d < 1.0 ? vec3(1.0, 0.98, 0.88) : vec3(1.0, 0.72, 0.22); a = 1.0; } }
        if (a < 0.004) discard; col = shown(c, a); }`, this.u)); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; this.mesh.matrixAutoUpdate = false;
    L.fx.add(this);
  }
  x(i) { return this.x0 + (this.x1 - this.x0) * i / (NT - 1); }
  at(x) { const f = clamp((x - this.x0) / (this.x1 - this.x0), 0, 0.9999) * (NT - 1), i = f | 0; return mix(this.T[i], this.T[i + 1], f - i); }
  hole(on) { this.u.uHole.value.w = on ? 1 : 0; }
  // fire: 0 … 1, cool: how much cold fuel runs through the channels
  step(dt, fire, cool) { this.max = 0; for (let i = 0; i < NT; i++) { const T = this.T[i], a = this.h[i] * fire * 0.19 * this.hot, b = 0.03 + 3.4 * cool; this.T[i] = clamp(T + (a * (1.62 - T) - b * (T - 0.12)) * dt, 0.12, 1.02); this.max = Math.max(this.max, this.T[i]); } }
  update() {} dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// Cold fuel on its way through the wall: beads in the little channels at the cut, from the ring at the throat back to the injector. They take the heat along.
export class Beads {
  constructor(L, B, { n = 58, r = 0.0105 } = {}) {
    this.B = B; this.n = n; this.r = r; const C = B.n.chamber?.userData.channel || Array.from({ length: 40 }, (_, i) => { const x = 0.13 - i / 39 * 1.6; return [x, radiusAt(x) + 0.03]; }); this.P = C; this.S = [0]; for (let i = 1; i < C.length; i++) this.S.push(this.S[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]));
    this.len = this.S.at(-1); this.t = 0; this.k = 0; this.flow = 1; this.on = true; this.g = L.fx.add(new Grains(L.fx, { max: n * 2, stretch: 0.02, px: 1.2, order: 5, shine: 1, soft: 0.2 }));
  }
  step(dt, run = 1) {
    const { B, P, S, n, len } = this; this.flow += ((this.on ? run : 0) - this.flow) * Math.min(1, dt * 9); this.k += ((this.on && run > 0.1 ? 1 : 0) - this.k) * Math.min(1, dt * 5); this.t += dt * 0.62 * this.flow; let c = 0;
    if (this.k > 0.02) for (const s of [1, -1]) for (let i = 0; i < n; i++) { const d = (i / n * len + this.t) % len; let j = 0; while (j < S.length - 2 && S[j + 1] < d) j++; const u = (d - S[j]) / (S[j + 1] - S[j] || 1), x = P[j][0] + (P[j + 1][0] - P[j][0]) * u, y = P[j][1] + (P[j + 1][1] - P[j][1]) * u, h = d / len, q = B.place(x, s * y, 0.012, this.q ||= new THREE.Vector3()); this.g.set(c++, q.x, q.y, q.z, this.r * B.s, -0.6 * this.flow, 0, 0, 1, mix(0.74, 0.42, h), mix(0.22, 0.10, h), this.k * Math.min(1, d * 14), 0.1); }
    this.g.count = c; this.g.sync();
  }
}

// ---------- The engine on its rail ----------
// load(push): how far the spring gives way (else: push × stretch) · still(dt): runs instead of the fire while the engine is shut
export class Bench {
  constructor(L, { at = [0, 1.40, 5.2], scale = 1, bell = SHORT, sleeves = false, burner = {} } = {}) {
    this.L = L; this.home = new THREE.Vector3(...at); this.s = scale; const M = this.M = L.models.engine_liquid || standIn(); this.root = M.root; this.n = M.nodes; L.add(this.root); this.root.visible = true; this.root.position.copy(this.home); this.root.scale.setScalar(scale); this.keep = new Map();
    this.x = 0; this.v = 0; this.stretch = 0.40; this.linked = true; const n = this.n; for (const k in n) this.keep.set(n[k], [n[k].position.clone(), n[k].quaternion.clone(), n[k].scale.clone(), n[k].visible]);
    const fixed = new Set(['rail', 'spring']); this.riders = Object.values(n).filter(o => n.rail && o.parent === n.rail.parent && !fixed.has(o.name)); this.wheels = this.riders.filter(o => o.userData.radius);
    const spray = n.injector?.userData.spray, holes = spray?.length ? spray.map(q => [q[1], q[2], q[6]]) : null; this.tip = n.igniter?.userData.tip || [-1.34, 0.42, 0];
    this.fire = new Burner(L, { at: this.home.clone(), scale, bell, holes, ...burner }); this.fire.floorY = -this.home.y / scale; this.levers = {}; for (const k of ['fuel', 'ox']) if (n[`lever_${k}`]) this.levers[k] = new Lever(this, n[`lever_${k}`]);
    this.level = { fuel: 0.92, ox: 0.92 }; this.sleeves(sleeves ? bell : null);
  }
  // A point of the engine (its own metres) in the garage.
  place(x, y, z = 0, out = new THREE.Vector3()) { return out.set(this.home.x + (x - this.x) * this.s, this.home.y + y * this.s, this.home.z + z * this.s); }
  // How far the sliding bell is pulled out: its end (0.35 … 2.2); null: without the sleeves
  sleeves(xe) { const { bell_m: m, bell_l: l } = this.n; this.bell = xe; for (const o of [m, l]) if (o) o.visible = xe != null; this.slide = xe == null ? [0, 0] : [Math.min(0, xe - MEDIUM), xe - WIDE]; }
  step(dt) {
    const f = this.fire; if (this.still) this.still(dt); else f.step(dt); const w = 2 * PI * 1.5, F = this.load ? this.load(f.push) : f.push * this.stretch; if (!this.held) { this.v += (w * w * (F - this.x) - 2 * 0.20 * w * this.v) * dt; this.x += this.v * dt; } if (this.x < -0.02) { this.x = -0.02; this.v = Math.abs(this.v) * 0.2; }
    for (const k in this.levers) this.levers[k].step(dt); if (this.linked) f.open(this.levers.fuel.k, this.levers.ox.k); this.level.fuel = Math.max(0.12, this.level.fuel - dt * f.f * 0.006); this.level.ox = Math.max(0.12, this.level.ox - dt * f.o * 0.007); this.draw();
  }
  draw() {
    const n = this.n, [m, l] = this.slide; for (const o of this.riders) o.position.x = this.keep.get(o)[0].x - this.x + (o === n.bell_m ? m : o === n.bell_l ? l : 0);
    if (n.spring) { const L0 = n.spring.userData.length || 0.7; n.spring.scale.x = this.keep.get(n.spring)[2].x * Math.max(0.15, (L0 - this.x) / L0); } for (const o of this.wheels) o.rotation.z = this.x / o.userData.radius; if (n.level_fuel) n.level_fuel.scale.y = this.level.fuel; if (n.level_ox) n.level_ox.scale.y = this.level.ox;
    this.fire.S.at.set(this.home.x - this.x * this.s, this.home.y, this.home.z);
  }
  dispose() { for (const [o, k] of this.keep) { o.position.copy(k[0]); o.quaternion.copy(k[1]); o.scale.copy(k[2]); o.visible = k[3]; } this.root.scale.setScalar(1); this.root.position.set(0, 0, 0); this.root.removeFromParent(); }
}

// A valve's lever: closed across the pipe, open along it. pull(v) turns it (0 … 1), at() is the end you hold.
class Lever {
  constructor(B, node) { this.B = B; this.o = node; this.q = node.quaternion.clone(); this.axis = new THREE.Vector3(...(node.userData.axis || [0, 0, 1])).normalize(); this.k = 0; this.to = 0; this.dq = new THREE.Quaternion(); this.turn = (node.userData.turn ?? 90) * PI / 180; let far = 0; this.end = new THREE.Vector3(); const v = new THREE.Vector3(); node.updateWorldMatrix(true, true); const inv = node.matrixWorld.clone().invert(); node.traverse(m => { if (!m.isMesh) return; const a = m.geometry.attributes.position, T = inv.clone().multiply(m.matrixWorld); for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(T); if (v.length() > far) { far = v.length(); this.end.copy(v); } } }); this.end.multiplyScalar(0.86); }
  step(dt) { if (!this.held) this.k += clamp(this.to - this.k, -dt * 5, dt * 5); this.o.quaternion.copy(this.q).multiply(this.dq.setFromAxisAngle(this.axis, this.k * this.turn)); }
  at(out = new THREE.Vector3()) { this.o.updateWorldMatrix(true, false); return out.copy(this.end).applyMatrix4(this.o.matrixWorld).applyMatrix4(this.B.L.G.inv); }
}

// ---------- If the model is missing ----------
// Simple shapes with the same names and measures as assets/models/engine_liquid.glb.
function standIn() {
  const root = new THREE.Group(), nodes = {}, red = paint('#d5402e', { side: THREE.DoubleSide }), steel = paint('#c9cdd2', { side: THREE.DoubleSide, metalness: 0.4 }), copper = paint('#c9764a', { side: THREE.DoubleSide, metalness: 0.4 }), dark = paint('#6d747d'), node = (name, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); root.add(g); return nodes[name] = g; };
  const half = (g, a, b, off, thick, mat, dx = 0) => { const n = 26, X = Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n)), P = [...X.map(x => new THREE.Vector2(radiusAt(x) + off, x - dx)), ...X.reverse().map(x => new THREE.Vector2(radiusAt(x) + off + thick, x - dx))]; P.push(P[0].clone()); mesh(new THREE.LatheGeometry(P, 40, PI / 2, PI).rotateZ(-PI / 2), mat, g); for (const s of [1, -1]) { const m = mesh(new THREE.ShapeGeometry(new THREE.Shape(P.map(p => new THREE.Vector2(p.y, p.x * s)))), red, g, false); m.position.z = 0.002; } };
  const c = node('chamber'); half(c, BACK, SHORT, 0, 0.02, copper); half(c, BACK, SHORT, 0.05, 0.03, steel); half(node('bell_m', SHORT), SHORT, MEDIUM, 0.0, 0.03, copper, SHORT); half(node('bell_l', MEDIUM), MEDIUM, WIDE, 0.0, 0.03, copper, MEDIUM);
  const inj = node('injector'); mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.10, 32, 1, false, PI, PI).rotateZ(-PI / 2), dark, inj).position.x = -1.55; mesh(new THREE.SphereGeometry(0.46, 24, 12, 0, PI * 2, 0, PI / 2).rotateZ(PI / 2).scale(0.6, 1, 1), steel, inj).position.set(-1.6, 0, -0.05);
  for (const [k, x, y, col] of [['fuel', -2.3, 0.9, '#d93a2b'], ['ox', -1.75, 1.15, '#3b8fe0']]) { const g = node(`lever_${k}`, x, y, 0.12); g.userData.axis = [0, 0, 1]; g.userData.turn = -90; const a = mesh(new THREE.CapsuleGeometry(0.035, 0.40, 6, 12).rotateZ(PI / 2).translate(0.22, 0, 0), paint(col), g); a.castShadow = true; mesh(new THREE.SphereGeometry(0.07, 16, 12).translate(0.46, 0, 0), paint(col), g); mesh(new THREE.SphereGeometry(0.13, 20, 14), paint('#d9a441', { metalness: 0.5 }), node(`valve_${k}`, x, y, 0)); mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3 - y + 0.2, 14), steel, node(`pipe_${k}`, x, (1.5 + y) / 2, -0.02)); }
  for (const [k, x, z, col] of [['fuel', -2.9, -0.4, '#f0a02c'], ['ox', -1.95, -0.4, '#cfe7f5']]) { mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.0, 28).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#cfe7f5', transparent: true, opacity: 0.28, roughness: 0.1, depthWrite: false }), node(`tank_${k}`, x, 1.42, z)); const l = node(`level_${k}`, x, 1.44, z); mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.94, 28).translate(0, 0.47, 0), paint(col, { roughness: 0.2 }), l); mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 28), dark, nodes[`tank_${k}`]).position.y = 1.03; mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 28), dark, nodes[`tank_${k}`]).position.y = -0.02; }
  const sl = node('sled'); mesh(new THREE.BoxGeometry(1.5, 0.10, 0.6), dark, sl).position.set(-0.9, -1.16, 0); for (const x of [-1.45, -0.35]) mesh(new THREE.BoxGeometry(0.10, 0.62, 0.5), dark, sl).position.set(x, -0.82, -0.1); mesh(new THREE.BoxGeometry(3.0, 0.07, 0.9), paint('#8a5a34'), node('rail', -1.1, -1.36, 0));
  const P = Array.from({ length: 90 }, (_, i) => new THREE.Vector3(i / 89 * 0.75, Math.cos(i / 89 * PI * 2 * 7) * 0.13, Math.sin(i / 89 * PI * 2 * 7) * 0.13)), sp = node('spring', -2.5, -1.15, 0); sp.userData.length = 0.75; mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 160, 0.022, 7), paint('#3b8fe0'), sp); mesh(new THREE.ConeGeometry(0.05, 0.22, 14).rotateX(PI), red, node('needle', -0.9, -1.24, 0.34)); return { root, nodes };
}
