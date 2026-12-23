// Air that streams past a rocket, as movement for Flecks (garage/air.js), for "What are the fins for?", "Why slow down on the way up?" and "Why does the satellite wear a shell?".
// Colours as everywhere in the game: warm where the air is pressed, blue where it is thin and fast.
import * as THREE from 'three';
import { Grains } from '../../garage/air.js';
import { clamp, smooth } from '../../sim/planet.js';

// PUSH_GLSL of garage/air.js for things that are painted in JavaScript: p 0 calm … 1 pressed hard. Writes [r, g, b] into out.
const CALM = [0.92, 0.965, 0.97], WARM = [1, 0.50, 0.33];
export const pushCol = (p, out = [0, 0, 0]) => { const k = smooth(0.06, 0.72, p); for (let i = 0; i < 3; i++) out[i] = CALM[i] + (WARM[i] - CALM[i]) * k; return out; };

// The wind round the toy rocket (props.js) that stands at uC with its nose uA away from straight up; the wind comes from above with uV (m/s) and from the side with uSide.
// Along the hull: a source in the nose and a drain in the tail (Rankine's body). Across the hull: the flow round a post, wider where the fins are (uFin: metres from the middle, uHas 0: no
// fins); behind it the air tears off and tumbles. uJet 1: the stream of a wind machine, which twists and turns aside over the grass. w: how hard the air is pressed (Bernoulli), plus the push on the fins.
export const TURN = () => ({ uC: { value: new THREE.Vector3() }, uA: { value: 0 }, uV: { value: 0 }, uSide: { value: 0 }, uFin: { value: -1 }, uHas: { value: 0 }, uJet: { value: 1 }, uT: { value: 0 }, uTop: { value: 6 } });
export const TURN_GLSL = /* glsl */`
  uniform vec3 uC; uniform float uA, uV, uSide, uFin, uHas, uJet, uT, uTop;
  float hullR(float y) { return 0.47 * smoothstep(2.02, 0.72, y) * smoothstep(-1.80, -1.25, y); }
  void axes(vec3 d, out vec3 N, out float Y, out vec3 e, out float ro) { N = vec3(sin(uA), cos(uA), 0.0); Y = dot(d, N); vec3 q = d - N * Y; ro = length(q); e = q / max(ro, 1e-4); }
  vec4 wind(vec3 p) {
    vec3 u = vec3(uSide, -uV, 0.0); float V = max(uV, 0.5);
    if (uJet > 0.5) { float h = clamp(p.y / 1.7, 0.0, 1.0), r = length(p.xz), f = h * (2.0 - h); u.y *= f; u.xz += p.xz / max(r, 0.25) * uV * (1.0 - f) * min(1.0, r / 1.1) * 0.9; u.xz += vec2(-p.z, p.x) * 0.2 * uV * f; u += vec3(sin(p.y * 2.6 + p.z * 2.0 + uT * 6.0), 0.0, cos(p.y * 2.2 + p.x * 2.4 + uT * 5.0)) * 0.09 * uV; }   /* a fan's wind twists and is never quite even */
    vec3 N, e; float Y, ro; vec3 d = p - uC; axes(d, N, Y, e, ro); float Ua = dot(u, N), R = hullR(Y), fin = uHas * smoothstep(0.66, 0.34, abs(Y - uFin)), Rf = mix(R, 0.88, fin), sa = clamp(length(u - N * Ua) / V, 0.0, 1.0); vec3 Uc = u - N * Ua, cd = Uc / max(length(Uc), 1e-3);
    vec3 a = d - N * 1.25, b = d + N * 1.35; float m = -Ua * 0.055; u += m * (a / pow(dot(a, a) + 0.03, 1.5) - b / pow(dot(b, b) + 0.03, 1.5));
    float k = Rf * Rf / max(ro * ro, Rf * Rf * 0.75 + 1e-3); u -= k * (2.0 * dot(Uc, e) * e - Uc);
    float c = dot(e, cd), body = smoothstep(-2.0, -1.5, Y) * smoothstep(2.0, 1.5, Y), wake = body * smoothstep(0.1, 0.8, c) * smoothstep(Rf * 4.5 + 0.2, Rf, ro) * smoothstep(0.12, 0.5, sa);
    u *= 1.0 - 0.62 * wake; u += (N * sin(ro * 7.0 - uT * 11.0 + Y * 3.0) + cross(N, cd) * cos(ro * 6.0 - uT * 9.0 + Y * 4.0)) * 0.38 * length(Uc) * wake;
    float near = body * smoothstep(Rf * 2.2 + 0.15, Rf, ro), w = clamp(1.0 - dot(u, u) / (V * V), -1.0, 1.0) * 0.75 * near * smoothstep(0.08, 0.3, sa); w += fin * smoothstep(1.9, 0.6, ro) * (smoothstep(0.0, 0.7, -c) * 1.25 - smoothstep(0.0, 0.7, c) * 0.9) * min(1.0, sa * 1.7);
    vec3 tip = d - N * 1.95; w += 0.75 * smoothstep(0.42, 0.1, length(tip)) * smoothstep(0.4, 0.8, -Ua / V);
    return vec4(u, w * smoothstep(1.5, 6.0, uV));
  }
  vec3 keep(vec3 p) { vec3 N, e; float Y, ro; vec3 d = p - uC; axes(d, N, Y, e, ro); float R = hullR(Y) + 0.03; if (R > 0.05 && ro < R) p += e * (R - ro); return p; }`;

// The air that rushes down past something that stands upright, pointed end first (a rocket on its way up, a satellite under its shell), as a crowd of bubbles: how many there are shows how thick it is.
// Every bubble keeps to its own stream surface (Stokes' stream function V/2 (r² - R² e^(-(r² - R²)/L²)): what starts at the distance `far` from the middle, high above, passes the hull at r² = far² + R² e^(-(r² - R²)/L²)): the stream parts at the tip, closes round the hull and
// never runs through it. At the tip it is dammed up. Its colour is the push: warm at the tip and on the slope behind it, blue where it is thin and fast. hull(y): radius at height y over the middle, tip: how high its tip stands.
export class Crowd {
  constructor(fx, { max = 420, wide = 2.3, up = 5, down = 5.2, size = 0.075, hull, tip, L = 0.95, dam = 0.46, order = 2 }) {
    Object.assign(this, { max, wide, up, down, hull, tip, L2: L * L, dam, size, n: max }); const g = this.g = fx.add(new Grains(fx, { max, stretch: 0.012, px: 1.5, order })), old = g.mesh.material;
    g.mesh.material = fx.material(old.vertexShader, `in vec4 vC; in vec3 vS; in float vG;
      void main() { float d = length(vec2(max(abs(vS.x) - vS.z, 0.0), vS.y)), e = 1.0 - smoothstep(0.84, 1.0, d); if (e * vC.a < 0.004) discard; float rim = smoothstep(0.42, 0.82, d), spot = 1.0 - smoothstep(0.12, 0.24, length(vec2(vS.x + 0.30 + vS.z * 0.6, vS.y + 0.30)));
        col = shown(mix(vC.rgb, vec3(1.0), max(spot, 0.35 * rim * (1.0 - vG))), vC.a * e * seen() * clamp(mix(0.26, 0.72, vG) + 0.62 * rim + spot, 0.0, 1.0)); }`, g.d); old.dispose();
    this.p = Array.from({ length: max }, () => { const q = {}; this.born(q); q.y = up - Math.random() * (up + down); return q; }); this.a = 0; this.c = [0, 0, 0];
  }
  born(q) { q.f = Math.random() < 0.42 ? 0.8 * Math.random() ** 0.62 : this.wide * Math.random() ** 0.65; q.a = Math.random() * 6.2832; q.y = this.up + Math.random() * 0.8; q.s = this.size * (0.7 + 0.6 * Math.random()); q.w = Math.random() * 6.28; q.k = 0; }
  // c: the middle of the thing (Vector3), v: how fast the air comes from above, as drawn (m/s), push: how hard it presses (1: as much as the hull can bear), share: how thick the air is (0 … 1), alpha: how strongly it is drawn
  step(dt, c, v, push, share, alpha, t) {
    this.a += (alpha - this.a) * (1 - Math.exp(-dt * 5)); const g = this.g, { L2, c: col } = this; let n = 0; if (this.a > 0.01) for (let i = 0; i < this.max; i++) {
      const q = this.p[i], here = clamp((share * this.max - i) / 14 + 0.5, 0, 1); if (!here) { q.k = 0; continue; } const R = this.hull(q.y), R2 = R > 0.01 ? (R + q.s * 0.7) ** 2 : 0, f2 = q.f * q.f; let r2 = f2 + R2 * Math.exp(-f2 / L2); for (let j = 0; j < 3 && R2; j++) r2 = f2 + R2 * Math.exp(-Math.max(0, r2 - R2) / L2);
      const r = Math.sqrt(r2), E = R2 * Math.exp(-Math.max(0, r2 - R2) / L2) / L2, dy = q.y - this.tip - 0.08, s2 = (r2 + dy * dy) / (this.dam * this.dam), stop = Math.exp(-s2 * 3), vy = v * (1 + E) * (1 - 0.8 * stop); q.y -= vy * dt; q.k = Math.min(1, q.k + dt * 5);
      if (q.y < -this.down) { this.born(q); continue; } const slope = R ? clamp((this.hull(q.y - 0.06) - this.hull(q.y + 0.06)) / 0.12, 0, 1.2) : 0, close = R ? Math.exp(-Math.max(0, r - R - q.s) / 0.22) : 0, w = push * Math.min(1.3, 1.5 * Math.exp(-s2 * 0.42) + 2.6 * close * slope * slope / (1 + slope * slope));
      pushCol(w, col); const j = 0.035 + 0.05 * push, x = r * Math.cos(q.a) + j * Math.sin(t * 5.1 + q.w), z = r * Math.sin(q.a) + j * Math.cos(t * 4.3 + q.w * 3), edge = Math.min(1, (q.y + this.down) / 1.2) * (1 - 0.75 * (q.f / this.wide) ** 3);
      g.set(n++, c.x + x, c.y + q.y + j * Math.sin(t * 3.7 + q.w * 2), c.z + z, q.s * (1 + 0.15 * w), 0, -vy, 0, col[0], col[1], col[2], this.a * here * q.k * edge, clamp(w * 1.2, 0, 1)); }
    g.count = n; g.sync();
  }
}
