// The cut-open radial engine (engine_radial.glb): puts every moving part where the crank says, and shows the gas that sim/cylinder.js computes
// inside the top cylinder. The model's x axis is the crankshaft; it stands turned by 90°, so that the cut faces the door and the exhaust is on the right.
import * as THREE from 'three';
import { CYL, crownAt, liftIn, liftEx, wrap } from '../sim/cylinder.js';
import { Grains, Wash } from './air.js';

const D = Math.PI / 180, TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const FIRING = [1, 3, 5, 7, 2, 4, 6];   // every second cylinder round the star, so that the pushes come evenly
export class EngineRig {
  // model: { root, nodes } · at: Vector3 of the crank's axis in the garage's frame · scale: metres of one bore
  constructor(model, at, scale) {
    this.m = model; this.at = at; this.s = scale; const N = this.N = model.nodes, E = model.root.userData.crank_radius ? model.root.userData : model.root.children[0].userData; this.E = E; model.root.position.copy(at); model.root.rotation.y = Math.PI / 2; model.root.scale.setScalar(scale);
    // Where the valve gear stands with the valves shut. Kept with the model: the garage uses the same one for every visit, and the last visit may have left a valve open.
    this.rest = model.rest ||= Object.fromEntries(['valve_in', 'valve_ex', 'rocker_in', 'rocker_ex', 'pushrod_in', 'pushrod_ex', 'spring_in', 'spring_ex'].filter(k => N[k]).map(k => [k, { p: N[k].position.clone(), q: N[k].quaternion.clone(), u: N[k].userData }])); this.q = new THREE.Quaternion(); this.X = new THREE.Vector3(1, 0, 0); this.v = new THREE.Vector3();
  }
  // A place in the engine's picture plane (u right, v up, d: behind the cut) in the garage's frame.
  place(u, v, d = 0, out = new THREE.Vector3()) { return out.set(this.at.x + u * this.s, this.at.y + v * this.s, this.at.z - d * this.s); }
  // deg: where the first cylinder is in its four strokes (0 … 720)
  set(deg, { throttle = 1, spin = deg } = {}) {
    const N = this.N, a = deg * D, R = CYL.crank, py = R * Math.cos(a), pz = R * Math.sin(a), yp = crownAt(deg) - CYL.crown, phi = Math.atan2(-pz, yp - py); N.crank.rotation.x = a; if (N.prop) N.prop.rotation.x = spin * D; N.master.position.set(0, py, pz); N.master.rotation.x = phi; N.piston_1.position.set(0, yp, 0);
    for (let i = 2; i <= 7; i++) { const k = this.E.knuckle_angles[i - 2] * D + phi, ky = py + this.E.knuckle_radius * Math.cos(k), kz = pz + this.E.knuckle_radius * Math.sin(k), g = (i - 1) * TAU / 7, ey = Math.cos(g), ez = Math.sin(g), along = ky * ey + kz * ez, r = along + Math.sqrt(this.E.link_length ** 2 - (ky * ky + kz * kz - along * along)); N[`rod_${i}`].position.set(0, ky, kz); N[`rod_${i}`].rotation.set(Math.atan2(r * ez - kz, r * ey - ky), 0, 0); N[`piston_${i}`].position.set(0, r * ey, r * ez); }
    for (const [k, l] of [['in', liftIn(deg)], ['ex', liftEx(deg)]]) { const V = this.rest[`valve_${k}`], o = N[`valve_${k}`]; o.position.copy(V.p).addScaledVector(this.v.fromArray(V.u.slide), -V.u.lift * l); const r = this.rest[`rocker_${k}`]; if (r) N[`rocker_${k}`].quaternion.copy(r.q).multiply(this.q.setFromAxisAngle(this.X, (r.u.turn || 0) * D * l)); const p = this.rest[`pushrod_${k}`]; if (p?.u.slide) N[`pushrod_${k}`].position.copy(p.p).addScaledVector(this.v.fromArray(p.u.slide), p.u.travel * l); const s = this.rest[`spring_${k}`]; if (s) N[`spring_${k}`].scale.y = 1 - V.u.lift * l / (s.u.length || 0.19) * 0.98; }
    if (N.throttle) N.throttle.rotation.x = (12 + 78 * throttle) * D;   // 90° lies along the pipe: open. The same plate as in sim/cylinder.js (shape)
  }
}

// ---------- The gas, painted ----------
const mix = (a, b, k) => a + (b - a) * k;
export class GasView {
  constructor(fx, rig, C) {
    this.C = C; this.rig = rig; const s = rig.s; this.g = fx.add(new Grains(fx, { max: C.max + 700, stretch: 0.016, px: 1.1, order: 3, shine: 0.55, soft: 0.45 })); this.t = 0; this.seed = new Float32Array(C.max); for (let i = 0; i < C.max; i++) this.seed[i] = (i * 0.61803) % 1;
    // The body of the gas, and the fire in three flat tones over it.
    this.body = fx.add(new Wash(fx, this.g, { blot: C.gap * s * 2.4, order: 0, weight: 'vC.a * step(vG, 0.5)', tone: 'float w = s.a + 0.22 * wob(uv * 90.0) * min(1.0, s.a), a = smoothstep(0.55, 0.80, w); vec3 c = s.rgb; float edge = 1.0 - smoothstep(0.80, 1.7, w); return vec4(mix(c, c * vec3(0.72, 0.80, 0.92), edge * 0.5), a * 0.62);' }));
    this.fire = fx.add(new Wash(fx, this.g, { blot: C.gap * s * 3.4, order: 2, weight: 'max(0.0, vG - 0.5) * 2.0', tone: 'float w = s.a * (1.0 + 0.30 * wob(uv * 70.0)); vec3 red = vec3(0.93, 0.28, 0.12), orange = vec3(1.0, 0.56, 0.14), gold = vec3(1.0, 0.83, 0.32), white = vec3(1.0, 0.98, 0.86); vec3 c = mix(red, orange, smoothstep(0.55, 0.66, w)); c = mix(c, gold, smoothstep(1.25, 1.42, w)); c = mix(c, white, smoothstep(2.4, 2.7, w)); return vec4(c, smoothstep(0.22, 0.30, w) * 0.92);' }));
    this.extra = [];   // sparks and the like: { x, y, d, vx, vy, t, life, r, c }
  }
  burst(u, v, n, { speed = 3, life = 0.35, r = 0.012, c = [1, 0.95, 0.7], spread = Math.PI * 2, dir = -Math.PI / 2, d = 0 } = {}) { for (let i = 0; i < n; i++) { const a = dir + (Math.random() - 0.5) * spread, q = speed * (0.4 + Math.random() * 0.9); this.extra.push({ x: u, y: v, d: d + 0.02 + Math.random() * 0.06, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: 0, life: life * (0.6 + 0.8 * Math.random()), r, c }); } }
  sync(dt) {
    const { C, g, rig } = this, s = rig.s, ax = rig.at.x, ay = rig.at.y, az = rig.at.z, { x, y, d, vx, vy, heat, fuel, burn, live, zone, fade, soot } = C; this.t += dt; let n = 0; const t = this.t, pk = C.press ** ((1.35 - 1) / 1.35);
    for (let i = 0; i < C.max; i++) {
      if (!live[i]) continue; const T = heat[i] * (zone[i] === 1 ? pk : 1), q = this.seed[i], j = 0.0075 * Math.sqrt(T), a = t * (17 + 15 * q) + q * 60, X = x[i] + Math.sin(a) * j, Y = y[i] + Math.sin(a * 1.27 + 2) * j, dep = 0.012 + d[i] * 0.93 * C.depth(x[i], y[i]);
      let r, G, b, al = fade[i], glow = 0, size = 0.0125, hot = 0; const B = burn[i];
      if (B > 0 && B < 1) { glow = 0.5 + 0.5 * Math.min(1, (1 - Math.abs(B - 0.35) * 0.9)); r = 1; G = 0.92; b = 0.6; size = 0.016; }
      else if (B >= 1) { const k = clamp((T - 2.2) / 4, 0, 1); hot = k; glow = k > 0.02 ? 0.5 + 0.42 * k : 0; r = mix(0.70, 1, Math.min(1, k * 2)); G = mix(0.66, 0.86, k); b = mix(0.77, 0.42, k); size = 0.0145 - 0.004 * k; al *= 1 - 0.55 * k; }
      else { const f = Math.min(1, fuel[i] / 1.0), o = clamp((fuel[i] - 1) / 0.9, 0, 1), w = clamp((T - 1.05) / 1.1, 0, 1) * 0.55; r = mix(mix(0.66, 1.0, f), 0.86, o); G = mix(mix(0.88, 0.76, f), 0.50, o); b = mix(mix(0.99, 0.30, f), 0.14, o); r = mix(r, 1, w); G = mix(G, 0.50, w); b = mix(b, 0.34, w); }
      if (soot[i] > 0) { const k = soot[i] * (B >= 1 ? 0.85 : 0.4) * (1 - 0.8 * hot); r = mix(r, 0.20, k); G = mix(G, 0.18, k); b = mix(b, 0.21, k); if (B >= 1) glow *= 1 - 0.55 * k; size *= 1 + k * 0.6; }
      const back = glow ? 1 : 1 - 0.28 * d[i]; r *= back; G *= back; b *= back * 0.99 + 0.01; if (zone[i] === 3) { size *= 1 + (1 - al) * 3; glow = 0; al *= 0.8; }
      g.set(n++, ax + X * s, ay + Y * s, az - dep * s, size * s, vx[i] * s, vy[i] * s, 0, r, G, b, al, glow);
    }
    for (const e of C.drops) if (e.on && n < g.max) { const k = Math.cbrt(e.m / e.m0), dep = (0.05 + 0.6 * e.d) * C.depth(e.x, e.y); g.set(n++, ax + e.x * s, ay + e.y * s, az - dep * s, (0.010 + 0.021 * k) * s, e.vx * s, e.vy * s, 0, 1, 0.60, 0.10, 1, 0.02); }
    for (const e of this.extra) { e.t += dt; e.vx *= Math.exp(-dt * 4); e.vy *= Math.exp(-dt * 4); e.x += e.vx * dt; e.y += e.vy * dt; if (e.t < e.life && n < g.max) g.set(n++, ax + e.x * s, ay + e.y * s, az - e.d * s, e.r * s, e.vx * s, e.vy * s, 0, e.c[0], e.c[1], e.c[2], 1 - e.t / e.life, 0.49); } if (this.extra.length) this.extra = this.extra.filter(e => e.t < e.life);
    g.count = n; g.sync();
  }
}
