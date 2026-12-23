// Draws the inside of the ion thruster (sim/ions.js) with brushes: pale lazy atoms, violet ions with a little plus on them, electrons as
// sparks with a corkscrew trail, and the violet light of it all. `at` is where the model's origin stands in the garage.
import * as THREE from 'three';
import { Grains, Wash } from './air.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), PALE = [0.66, 0.75, 0.90], VIOLET = [0.70, 0.46, 1.0], LILAC = [0.84, 0.78, 1.0];
// Light in flat, soft tones by how many ions are about: blue violet at the rim, violet, a paler heart. It is added to what lies behind.
export const GLOW_TONE = 'float w = s.a * (1.0 + 0.14 * wob(uv * 30.0)); vec3 c = mix(vec3(0.05, 0.02, 0.22), vec3(0.14, 0.055, 0.46), smoothstep(0.25, 0.85, w)); c = mix(c, vec3(0.25, 0.12, 0.66), smoothstep(1.3, 2.2, w)); c = mix(c, vec3(0.36, 0.22, 0.78), smoothstep(3.4, 5.2, w)); return vec4(c * uPower, smoothstep(0.02, 0.40, w));';
// Light painted from grains: soft blots as big as each grain says, added up, then toned.
export class Glow {
  constructor(fx, max, order = 1, tone = GLOW_TONE) {
    this.power = { value: 1 }; this.fog = fx.add(new Grains(fx, { max, add: true, soft: 1, shine: 0, stretch: 0, px: 1, order })); this.n = 0; this.max = max;   // the classic look shows the grains as they are
    const w = this.wash = fx.add(new Wash(fx, this.fog, { blot: 0.15, weight: 'vC.a * 14.0', order, scale: 0.34, uniforms: { uPower: this.power }, tone })), m = w.mesh.material, b = w.blots.material;
    m.blending = THREE.AdditiveBlending; m.fragmentShader = m.fragmentShader.replace('uniform float uT;', 'uniform float uT, uPower;'); b.vertexShader = b.vertexShader.replace('position.xy * uBlot', 'position.xy * aP.w');
  }
  start(painted) { this.n = 0; this.fog.mesh.visible = !painted; }
  add(x, y, z, r, w) { if (this.n < this.max) this.fog.set(this.n++, x, y, z, r, 0, 0, 0, 0.36, 0.18, 1.0, w / 14, 1); }
  end() { this.fog.count = this.n; this.fog.sync(); }
}
const front = z => clamp(1 - z / 0.12, 0, 1);   // in front of the cut there is no chamber any more: what gets there fades
export class IonView {
  constructor(fx, sim, at, { looks = null } = {}) {
    Object.assign(this, { sim, at, plus: 1, big: 1, rings: [], looks, o: [0, 0, 0], q: [0, 0, 0] });
    this.glow = new Glow(fx, 1100);
    this.halo = fx.add(new Grains(fx, { max: 200, add: true, soft: 1, shine: 0, stretch: 0, px: 1, order: 2 }));        // flashes
    this.balls = fx.add(new Grains(fx, { max: 1100, stretch: 0.018, px: 1.3, order: 3, soft: 0.3 }));                   // atoms and ions
    this.signs = fx.add(new Grains(fx, { max: 700, stretch: 1, px: 0.9, order: 4, soft: 0.3, shine: 0 }));              // the little pluses
    this.sparks = fx.add(new Grains(fx, { max: 3000, add: true, stretch: 0.0075, px: 1.1, order: 5, soft: 0.7, shine: 1 }));
    this.all = [this.halo, this.balls, this.signs, this.sparks];
  }
  ring(b, col = [0.8, 0.7, 1], size = 1) { this.rings.push({ b, x: b.x, y: b.y, z: b.z, t: 0, col, size }); }           // a flash that opens like a ring
  flash(x, y, z, col = [0.8, 0.62, 1], size = 0.6) { this.rings.push({ b: null, x, y, z, t: 0, col, size }); }
  sync(dt) {
    const { sim, glow, halo, balls, signs, sparks, o, q } = this, { x: X, y: Y, z: Z } = this.at, big = this.big, few = clamp(1.15 - sim.charged / 30, 0, 1); let h = 0, n = 0, s = 0, k = 0; glow.start(!this.looks || this.looks.name === 'anime');
    for (const b of sim.bits) {
      const x = X + b.x, y = Y + b.y, z = Z + b.z, ion = b.q, beam = b.past && !b.lazy, c = ion ? VIOLET : beam ? LILAC : PALE; let a = 1, r = 0.0155 * big; const lit = b.own ? b.lit : 0.25 * b.lit;
      if (b.life) { a = 1 - b.age / b.life; r *= 0.62; } else if (b.lazy) a = clamp(1.6 - b.x * 1.5, 0, 0.9); else if (beam) { r *= 0.8; a = 0.95 * clamp((sim.end - b.x) * 4, 0, 1); } else if (ion) r = (0.0185 + 0.005 * few + 0.014 * lit) * big;
      if (n < balls.max) balls.set(n++, x, y, z, r, b.vx, b.vy, b.vz, c[0], c[1], c[2], a, ion || beam ? (b.life ? 0.5 : 0.7) : 0);
      if (ion && !beam && this.plus > 0 && s + 2 < signs.max) { const l = 1.1 * r, w = 0.2 * r; signs.set(s++, x, y, z + 0.004, w, l, 0, 0, 1, 0.97, 0.86, this.plus, 1); signs.set(s++, x, y, z + 0.004, w, 0, l, 0, 1, 0.97, 0.86, this.plus, 1); }
      if (beam) { if (b.life) glow.add(x, y, z, 0.10, 0.5 * a); else for (let i = 0; i < 3; i++) { const g = i * 0.09 * Math.sign(b.vx); if (i && b.x - g < sim.xb) break; glow.add(x - g, y, z, 0.17, 0.5 * a); } } else if (ion) glow.add(x, y, z, 0.15, 0.7 + 2.2 * few + 2 * lit);
      // The player's own ions fly out like comets.
      if (b.own && beam && !b.life && !b.back) { const w = 1 / (Math.hypot(b.vx, b.vy, b.vz) || 1), ux = b.vx * w, uy = b.vy * w, uz = b.vz * w; for (let i = 1; i < 18 && k < sparks.max; i++) { const g = i * 0.034, f = 1 - i / 18; if (b.x - ux * g < sim.xb) break; sparks.set(k++, x - ux * g, y - uy * g, z - uz * g, 0.003 + 0.011 * f, ux * 9, uy * 9, uz * 9, 0.78, 0.58, 1, 0.8 * f * a, 0.5); if (i % 3 === 0) glow.add(x - ux * g, y - uy * g, z - uz * g, 0.08 + 0.12 * f, 0.8 * f * a); } }
      if (b.own && b.lit > 0 && h < halo.max) halo.set(h++, x, y, z, 0.05 + 0.20 * b.lit, 0, 0, 0, 0.72, 0.5, 1, 0.8 * b.lit, 1);
    }
    for (const e of sim.els) {
      const own = e.own, m = e.free ? 5 : own ? 84 : 7, gap = own ? 0.0062 : 0.009, past = own ? Math.max(0, e.t - e.T) : 0, life = e.free ? 1 - e.t / e.T : own ? 1 - past / 0.25 : clamp((e.T - e.t) * 6, 0, 1); if (life <= 0) continue; const t0 = Math.min(e.t, own ? e.T : 9); sim.way(e, t0, o);
      for (let i = 0; i < m && k < sparks.max; i++) {
        const t = t0 - (i + 1) * gap; if (t < 0) break; sim.way(e, t, q); const f = 1 - i / m, r = (own ? 0.0115 * (0.35 + 0.65 * f) : e.free ? 0.008 * f : 0.0055 * (0.4 + 0.6 * f)) * big, v = 1 / gap; if (!(past && i * gap < past)) sparks.set(k++, X + (o[0] + q[0]) / 2, Y + (o[1] + q[1]) / 2, Z + (o[2] + q[2]) / 2, r, (o[0] - q[0]) * v, (o[1] - q[1]) * v, (o[2] - q[2]) * v, own ? 0.38 : 0.36, own ? 0.78 : 0.66, 1, life * f * (own ? 0.85 : 0.42) * front(q[2]), 0.4);
        o[0] = q[0]; o[1] = q[1]; o[2] = q[2];
      }
      if (!past && h < halo.max && !e.free) { sim.way(e, t0, o); if (own) halo.set(h++, X + o[0], Y + o[1], Z + o[2], 0.085, 0, 0, 0, 0.35, 0.7, 1, 0.7, 1); if (k < sparks.max) sparks.set(k++, X + o[0], Y + o[1], Z + o[2], (own ? 0.018 : 0.0085) * big, 0, 0, 0, 0.8, 0.95, 1, life * front(o[2]), 1); }
    }
    for (const m of sim.mist) if (k < sparks.max) sparks.set(k++, X + m.x, Y + m.y, Z + m.z, 0.008 * big, 0, 0, 0, 0.55, 0.85, 1, 0.9, 1);
    for (const r of this.rings) { r.t += dt / 0.5; if (r.b && !r.b.dead && !r.b.past) { r.x = r.b.x; r.y = r.b.y; r.z = r.b.z; } const R = (0.02 + 0.12 * Math.sqrt(Math.min(1, r.t))) * r.size, a = Math.max(0, 1 - r.t) ** 1.5; if (r.t < 1) for (let i = 0; i < 40 && k < sparks.max; i++) { const w = i / 40 * Math.PI * 2, c = Math.cos(w), d = Math.sin(w), v = R * 0.157 / 0.0075; sparks.set(k++, X + r.x + c * R, Y + r.y + d * R, Z + r.z + 0.01, 0.006 * r.size, -d * v, c * v, 0, ...r.col, a, 0.4); } } this.rings = this.rings.filter(r => r.t < 1);
    glow.end(); halo.count = h; balls.count = n; signs.count = s; sparks.count = k; for (const g of this.all) g.sync();
  }
}
