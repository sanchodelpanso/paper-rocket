// Three motors seen from behind, each with a "try your strength" pole from the fair above it: the fire's edge eats its way outward, and the longer that edge, the
// higher the push throws the puck. The grains are those of sim/solidMotor.js.
import * as THREE from 'three';
import { RHO, R as RCM } from '../sim/solidMotor.js';
import { surface, web } from './solidFlight.js';
import { lathe, matte, mesh, paint } from './things.js';
import { EdgeFire, Halo } from './solidAir.js';
import { EndGrain, fuelMaterial } from './solidFuel.js';
import { V3, PI, clamp, mix, soft, rbox, cyl, away, BRASS, IRON, RED, CREAM } from './solidProps.js';

export const KINDS = ['tube', 'star', 'none'], N = 3, TAU = PI * 2, COLOR = { tube: '#3f8fd6', star: '#f3b52e', none: '#e8604a' };
const BEST = surface('star', N, 0.02), BELL = 0.955, TALL = 1.62;   // the strongest push of all, where the bell hangs (share of it), how far a full push throws the puck (m)

// Looking into the fire: gas that streams toward you out of a hole. Flat tones, like all fire here.
class Furnace {
  constructor(fx, at, r, order = 1) {
    this.k = 0; this.t = Math.random() * 9; this.u = { uAt: { value: at }, uR: { value: r }, uK: { value: 0 }, uTm: { value: 0 }, uThin: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fx.material(`uniform vec3 uAt; uniform float uR; out vec2 vS; void main() { vec3 transformed = uAt + vec3(position.xy * uR, 0.0);
        #include <project_vertex>
        gl_Position = projectionMatrix * mvPosition; vS = position.xy; }`, `in vec2 vS; uniform float uK, uTm, uThin; float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      void main() { float r = length(vS); if (r > 1.0) discard; vec2 d = vS / (r + 1e-4); float z = log(r + 0.10) * 1.5 - uTm * 2.4, n = 0.6 * vn(d * 2.3 + vec2(z, z * 0.7)) + 0.4 * vn(d * 4.9 - vec2(z * 1.9, -z * 1.3) + 7.0), w = (0.40 + 1.25 * n) * uK - 0.25 * uThin;
        vec3 c = mix(vec3(0.90, 0.27, 0.10), vec3(1.0, 0.56, 0.13), smoothstep(0.42, 0.48, w)); c = mix(c, vec3(1.0, 0.83, 0.32), smoothstep(0.66, 0.72, w)); c = mix(c, vec3(1.0, 0.98, 0.86), smoothstep(0.94, 1.0, w)); float a = smoothstep(0.24, 0.32, w) * seen(); if (a < 0.004) discard; col = shown(c, a); }`, this.u)); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  update(dt) { this.t += dt; this.u.uTm.value = this.t; this.u.uK.value = this.k; this.mesh.visible = this.k > 0.02; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

export class Shapes {
  // at: the middle of the row, on the floor
  constructor(L, { at, gap = 1.42, r = 0.47 } = {}) {
    this.L = L; this.r = r; const g = this.g = new THREE.Group(); g.position.copy(at); L.add(g); this.at = at; this.b = 0; this.on = false; this.t = 0; this.rate = 0.62; const y = this.y = 0.98, steel = paint('#aeb6be', { metalness: 0.45, roughness: 0.32 }), dark = matte('#23262b', { side: THREE.DoubleSide }), red = paint(RED), wood = matte('#b98a55'), iron = paint(IRON, { roughness: 0.5 }); this.fuel = fuelMaterial({ cell: 0.062 });
    rbox(gap * 2 + 1.35, 0.16, 0.74, 0.05, wood, g, 0, 0.10, -0.26); for (const x of [-gap - 0.45, gap + 0.45]) rbox(0.18, 0.12, 0.92, 0.04, matte('#8a5f38'), g, x, 0.03, -0.26);
    this.m = KINDS.map((core, i) => {
      const m = { core, x: (i - 1) * gap, web: web(core, N), push: 0, best: 0, y: 0, v: 0, out: false, rung: 0 }, q = m.g = new THREE.Group(); q.position.set(m.x, 0, 0); g.add(q);
      const t = mesh(lathe([[r + 0.004, -0.70], [r + 0.075, -0.70], [r + 0.08, -0.66], [r + 0.08, -0.05], [r + 0.075, 0.0], [r + 0.004, 0.0]], 64), steel, q); t.rotation.x = PI / 2; t.position.set(0, y, 0); t.scale.y = 1; const f = mesh(lathe([[r + 0.006, -0.055], [r + 0.10, -0.055], [r + 0.125, -0.035], [r + 0.125, 0.02], [r + 0.10, 0.04], [r + 0.02, 0.04], [r + 0.006, 0.026]], 64), red, q); f.rotation.x = PI / 2; f.position.set(0, y, 0); for (let k = 0; k < 10; k++) { const a = (k + 0.5) / 10 * TAU, b = cyl(0.020, 0.020, 0.03, paint(BRASS, { metalness: 0.6 }), q, Math.cos(a) * (r + 0.066), y + Math.sin(a) * (r + 0.066), 0.048, 10); b.rotation.x = PI / 2; }
      const back = mesh(new THREE.CircleGeometry(r + 0.01, 40), dark, q); back.position.set(0, y, -0.66); const lin = mesh(new THREE.CylinderGeometry(r + 0.003, r + 0.003, 0.66, 48, 1, true), dark, q); lin.rotation.x = PI / 2; lin.position.set(0, y, -0.33);
      for (const s of [-1, 1]) { const ph = y - 0.80 * (r + 0.08) - 0.12, p = rbox(0.14, ph, 0.16, 0.035, iron, q, s * (r * 0.62), ph / 2 + 0.13, -0.32); p.rotation.z = -s * 0.08; } const gr = new THREE.Group(); gr.position.set(0, y, 0); q.add(gr); m.grain = new EndGrain(gr, this.fuel, core, { R: r, long: Math.max(0.60, m.web * r / RCM + 0.10), n: core === 'star' ? 180 : 96 });
      // The pole of the strong man: a board with coloured fields, a puck on a rail, a bell at the top
      const by = this.by = y + r + 0.24, bh = TALL + 0.20; rbox(0.50, bh, 0.07, 0.035, matte(CREAM), q, 0, by + bh / 2 - 0.10, -0.34); const cols = ['#8fcf8a', '#c4d873', '#f1cf4a', '#f2a03c', '#e5552f'], h = TALL * BELL / cols.length; cols.forEach((c, k) => rbox(0.30, h - 0.018, 0.03, 0.012, matte(c), q, 0, by + 0.02 + h * (k + 0.5), -0.300)); rbox(0.036, bh - 0.12, 0.035, 0.01, iron, q, 0, by + bh / 2 - 0.10, -0.272);
      const puck = m.puck = new THREE.Group(); q.add(puck); const d = cyl(0.135, 0.135, 0.105, paint('#2f3540', { roughness: 0.35 }), puck, 0, 0, -0.20, 30); d.rotation.x = PI / 2; const e = cyl(0.092, 0.092, 0.115, paint(COLOR[core], { roughness: 0.3, emissive: COLOR[core], emissiveIntensity: 0.25 }), puck, 0, 0, -0.195, 30); e.rotation.x = PI / 2;
      const mk = m.mark = new THREE.Group(); q.add(mk); mk.visible = false; const tri = mesh(new THREE.ConeGeometry(0.07, 0.15, 3), paint('#ffffff'), mk); tri.rotation.set(0, 0, PI / 2); tri.position.set(0.325, 0, -0.27); const brass = paint('#e8b23f', { metalness: 0.55, roughness: 0.25 }), bell = m.bell = new THREE.Group(); q.add(bell); bell.position.set(0, by + TALL * BELL + 0.30, -0.22); mesh(lathe([[0, 0.20], [0.03, 0.20], [0.075, 0.18], [0.115, 0.12], [0.135, 0.04], [0.175, -0.02], [0.185, -0.045], [0.165, -0.05], [0.12, 0.03], [0.09, 0.11], [0, 0.16]], 40), brass, bell); mesh(new THREE.SphereGeometry(0.035, 14, 10), iron, bell).position.y = -0.03; cyl(0.014, 0.014, 0.10, iron, bell, 0, 0.24, 0, 10); rbox(0.26, 0.05, 0.16, 0.018, wood, q, 0, by + TALL * BELL + 0.60, -0.26);
      return m;
    });
    this.air();
  }
  // All that burns is made only now, just before it is needed
  air() { const { L, r } = this; for (const m of this.m) { const n = m.n = m.core === 'none' ? 0 : m.core === 'star' ? 120 : 64; m.at = V3(); m.fur = L.fx.add(new Furnace(L.fx, m.at, r * 0.985, 1)); m.fire = n ? L.fx.add(new EdgeFire(L.fx, n, { loop: true, freq: m.core === 'star' ? 34 : 18, order: 3, speed: 3.0 })) : null; m.halo = L.fx.add(new Halo(L.fx, m.hot = V3(), { r: r * 1.75, a: 0.42, order: -1 })); m.halo.k = 0; } }
  light() { if (this.on) return; this.on = true; const L = this.L; L.play('ignition', 0.45, 1.05); L.play('whoomph', 0.6, 0.9); L.rig.shake = 0.6; }
  get over() { return this.m.every(m => m.out); }
  pushY(p) { return this.by + 0.085 + p * TALL; }
  // Where a tag above a motor's bell goes, and where its rim is
  above(i) { const m = this.m[i]; return () => V3(this.g.position.x + m.x, this.by + TALL * BELL + 0.68, this.at.z - 0.2); }
  inside(i) { const m = this.m[i]; return () => V3(this.g.position.x + m.x, this.y, this.at.z + 0.05); }
  update(dt) {
    this.t += dt; const { L, r, y } = this, X = this.g.position.x, Yf = this.g.position.y, Zf = this.g.position.z; if (this.on) this.b += dt * this.rate; let sum = 0;
    for (const m of this.m) {
      const lit = this.on && !m.out, b = Math.min(this.b, m.web); if (this.on && !m.out) { m.grain.set(b, Math.min(1, this.b * 7)); if (this.b >= m.web || m.grain.gone) { m.out = true; m.grain.mesh.visible = false; L.play('puff', 0.4, 0.75); this.onOut?.(m); } }
      const want = lit && !m.out ? surface(m.core, N, Math.max(0.02, b)) / BEST : 0; m.push += (want - m.push) * Math.min(1, dt * (want ? 11 : 6)); sum += m.push; m.v += ((m.push - m.y) * 260 - m.v * 19) * dt; m.y += m.v * dt; if (m.y < 0) { m.y = 0; m.v *= -0.25; } const top = BELL + 0.012; if (m.y > top) { m.y = top; m.v = -Math.abs(m.v) * 0.45; if (m.rung <= 0) { L.chime(1568); L.chime(2093); m.rung = 0.9; this.onBell?.(m); } } m.rung -= dt; m.bell.rotation.z = 0.32 * Math.max(0, m.rung) * Math.sin(m.rung * 34);
      m.puck.position.y = this.pushY(m.y) + (m.push > 0.02 ? 0.004 * Math.sin(this.t * 47 + m.x) : 0); if (m.push > m.best) m.best = m.push; m.mark.visible = m.best > 0.05; m.mark.position.y = this.pushY(Math.min(BELL, m.best));
      const F = m.fur, G = m.grain, deep = m.core === 'none' ? G.z + 0.02 : -0.24; m.at.set(X + m.x, Yf + y, Zf + deep); m.hot.set(X + m.x, Yf + y, Zf - 0.75); const k = m.k = mix(m.k || 0, lit && !m.out ? 1 : 0, Math.min(1, dt * (lit ? 9 : 3.2))); F.k = k * (m.core === 'none' ? 0.74 : 1.12); F.u.uThin.value = m.core === 'none' ? 1 : 0; m.halo.k = k * (0.45 + 1.1 * m.push);
      if (m.fire) { m.fire.on = k > 0.03 && lit; if (m.fire.on) { const n = m.n, step = G.n / n; for (let i = 0; i < n; i++) { const j = Math.round(i * step) % G.n, a = G.angle(j), q = G.r[j], j0 = (j + G.n - 2) % G.n, j1 = (j + 2) % G.n, x0 = Math.cos(G.angle(j0)) * G.r[j0], y0 = Math.sin(G.angle(j0)) * G.r[j0], x1 = Math.cos(G.angle(j1)) * G.r[j1], y1 = Math.sin(G.angle(j1)) * G.r[j1], l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l, live = q < r - 0.004 ? 1 : 0; m.fire.put(i, X + m.x + Math.cos(a) * q, Yf + y + Math.sin(a) * q, Zf + 0.012, nx, ny, 0.25, live * k * Math.min(0.105, 0.03 + q * 0.30), Math.abs(1 - 2 * i / n)); } m.fire.sync(); } }
    }
    L.loop('rocket', 0.42 * Math.min(1, sum), 0.75 + 0.35 * Math.min(1.4, sum), 0.1); if (sum > 0.1) L.rig.shake = Math.max(L.rig.shake, 0.05 + 0.05 * sum);
  }
  remove() { const { L } = this; for (const m of this.m) for (const i of [m.fur, m.fire, m.halo]) if (i) L.fx.remove(i); away(this.g); L.loop('rocket', 0, 1, 0.2); }
}
export { RHO, clamp, soft };
