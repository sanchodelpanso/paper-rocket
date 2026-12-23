// Fire, smoke, bubbles and glow for the solid-rocket lesson: brushes on top of garage/air.js, all of them items for L.fx.
//
//   Motes      a pool of puffs that grow, drift and fade: smoke and flames that flow together into painted bodies, sparks and drops beside them
//   Flame      a candle's flame in flat tones
//   Halo       the light round something that burns
//   Bubbles    gas under water: wobbling silver bubbles
//   EdgeFire   little flames that stand on a burning edge, all along a line that moves
//
// Places in metres in the garage's frame. Colours are display colours.
import * as THREE from 'three';
import { Grains, Wash } from './air.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
const NOISE = `float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;

// A wash whose blots are as big as their puffs (air.js draws all blots in one size).
class PuffWash extends Wash {
  constructor(fx, grains, o) { super(fx, grains, o); const m = this.blots.material; m.vertexShader = m.vertexShader.replace('position.xy * uBlot', 'position.xy * (aP.w * uBlot)'); }
  update(dt) { super.update(dt); this.mesh.visible = this.fx.u.uOver.value > 0 && this.grains.count > 0; }
  before(...a) { if (this.grains.count > 0) super.before(...a); }
}
// Smoke with a sunny side: where the smoke gets thicker toward the light, it lies in its own shade.
const SMOKE_TONE = `float w = s.a * (1.0 + 0.22 * wob(uv * vec2(46.0, 34.0))), a = smoothstep(uEdge.x, uEdge.y, w); float up = texture(tSum, uv + uTexel * uSunny).a; float lit = smoothstep(-0.10, 0.30, (s.a - up) / max(s.a, 0.6) + 0.10 * wob(uv * 60.0 + 3.0));
  float rim = 1.0 - smoothstep(uEdge.y, uEdge.y * 2.6, w); vec3 c = mix(s.rgb * vec3(0.70, 0.745, 0.86), s.rgb, lit); c = mix(c, min(vec3(1.0), s.rgb * 1.10 + 0.03), lit * rim * 0.6); return vec4(c, a * uDense);`;
const BLAZE_TONE = `float w = s.a * (1.0 + 0.34 * wob(uv * vec2(70.0, 52.0))); vec3 red = vec3(0.90, 0.27, 0.12), orange = vec3(1.0, 0.55, 0.13), gold = vec3(1.0, 0.83, 0.32), white = vec3(1.0, 0.98, 0.86);
  vec3 c = mix(red, orange, smoothstep(0.62, 0.72, w)); c = mix(c, gold, smoothstep(1.15, 1.30, w)); c = mix(c, white, smoothstep(2.0, 2.25, w)); return vec4(c, smoothstep(0.26, 0.36, w) * 0.95);`;

export class Motes {
  // max: puffs at once · hard: sparks and drops at once · dense: how much the smoke hides · order: drawn before or after other airy things
  constructor(fx, { max = 420, hard = 260, dense = 0.88, order = 0, edge = [0.42, 0.62], sunny = [9, 11], blot = 1.35 } = {}) {
    this.fx = fx; this.max = max; this.p = []; this.s = []; this.maxS = hard; this.t = 0; this.wind = [0, 0, 0];
    this.soft = fx.add(new Grains(fx, { max, stretch: 0, px: 1, order: order + 1, shine: 0, soft: 0.6 })); this.hard = fx.add(new Grains(fx, { max: hard, stretch: 0.02, px: 1.2, order: order + 4, shine: 0.6, soft: 0.35 }));
    this.u = { uDense: { value: dense }, uEdge: { value: new THREE.Vector2(...edge) }, uSunny: { value: new THREE.Vector2(...sunny) } };
    const pars = m => { m.fragmentShader = m.fragmentShader.replace('uniform float uT;', 'uniform float uT, uDense; uniform vec2 uEdge, uSunny;'); };
    this.smoke = fx.add(new PuffWash(fx, this.soft, { blot, order, weight: 'vC.a * step(vG, 0.5)', tone: SMOKE_TONE, uniforms: this.u })); pars(this.smoke.mesh.material);
    this.blaze = fx.add(new PuffWash(fx, this.soft, { blot, order: order + 2, weight: 'max(0.0, vG - 0.5) * 2.0 * vC.a', tone: BLAZE_TONE })); this.items = [this.soft, this.hard, this.smoke, this.blaze];
  }
  // A puff. r0 → r1: how it grows · life: seconds · c: its colour as smoke · heat: 1 = starts as a flame, cools with `cool` seconds · lift: rises (m/s²) · drag: 1/s
  // keep(p): may move the puff back (a glass, the ground)
  puff(x, y, z, vx, vy, vz, o = {}) { if (this.p.length >= this.max) this.p.shift(); const s = Math.random(); this.p.push({ x, y, z, vx, vy, vz, t: 0, s, life: (o.life ?? 1.6) * (0.75 + 0.5 * Math.random()), r0: o.r0 ?? 0.04, r1: o.r1 ?? 0.2, c: o.c || GREY, a: o.a ?? 1, heat: o.heat ?? 0, cool: o.cool ?? 0.3, lift: o.lift ?? 0, drag: o.drag ?? 1.4, turb: o.turb ?? 0.3, keep: o.keep || null, shade: 0.93 + 0.14 * Math.random(), in: o.in ?? 0.08 }); }
  // A hard little thing: spark, drop, chip. g: how it falls (m/s²)
  bit(x, y, z, vx, vy, vz, o = {}) { if (this.s.length >= this.maxS) this.s.shift(); this.s.push({ x, y, z, vx, vy, vz, t: 0, life: (o.life ?? 0.6) * (0.7 + 0.6 * Math.random()), r: (o.r ?? 0.012) * (0.7 + 0.6 * Math.random()), c: o.c || SPARK, glow: o.glow ?? 0.7, g: o.g ?? 6, drag: o.drag ?? 0.6, floor: o.floor ?? -1e9, bounce: o.bounce ?? 0.3 }); }
  // n sparks from a place, in a cone round (dx, dy, dz)
  sparks(x, y, z, n, { v = 3, wide = 0.6, dx = 0, dy = 1, dz = 0, ...o } = {}) { for (let i = 0; i < n; i++) { const q = v * (0.35 + 0.9 * Math.random()), k = () => (Math.random() + Math.random() - 1) * wide; this.bit(x, y, z, (dx + k()) * q, (dy + k()) * q, (dz + k()) * q, o); } }
  update(dt) {
    const t = this.t += dt, { soft, hard, wind } = this; let n = 0, m = 0, gone = false;
    for (const p of this.p) {
      p.t += dt; if (p.t >= p.life) { gone = true; continue; } if (dt > 0) { const k = Math.exp(-dt * p.drag), q = p.turb, a = p.s * 90; p.vx = wind[0] + (p.vx - wind[0]) * k + (Math.sin(t * 2.1 + a + p.y * 3) + Math.sin(t * 3.7 + a * 1.7 + p.x * 2.3)) * q * dt; p.vy = (p.vy - wind[1]) * k + wind[1] + p.lift * dt + Math.sin(t * 2.9 + a * 2.3 + p.x * 3) * q * dt; p.vz = wind[2] + (p.vz - wind[2]) * k + Math.sin(t * 2.4 + a * 0.7 + p.y * 2.6) * q * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.heat *= Math.exp(-dt / p.cool); }
      const u = p.t / p.life, e = 1 - (1 - u) ** 2.2, r = p.r0 + (p.r1 - p.r0) * e; if (p.keep) p.keep(p, r); const al = p.a * Math.min(1, p.t / p.in) * (1 - clamp((u - 0.55) / 0.45, 0, 1) ** 1.5), h = p.heat, glow = h > 0.12 ? 0.5 + 0.5 * Math.min(1, h) : 0, c = p.c, k = p.shade;
      soft.set(n++, p.x, p.y, p.z, r, 0, 0, 0, glow ? 1 : c[0] * k, glow ? 0.55 + 0.4 * h : c[1] * k, glow ? 0.15 + 0.6 * h : c[2] * k, al, glow);
    }
    if (gone) this.p = this.p.filter(p => p.t < p.life); gone = false;
    for (const p of this.s) { p.t += dt; if (p.t >= p.life) { gone = true; continue; } if (dt > 0) { const k = Math.exp(-dt * p.drag); p.vx *= k; p.vy = p.vy * k - p.g * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor) { p.y = p.floor; p.vy = -p.vy * p.bounce; p.vx *= 0.6; p.vz *= 0.6; } } const u = p.t / p.life, c = p.c; hard.set(m++, p.x, p.y, p.z, p.r * (1 - 0.5 * u), p.vx, p.vy, p.vz, c[0], c[1], c[2], 1 - u * u, p.glow); }
    if (gone) this.s = this.s.filter(p => p.t < p.life); soft.count = n; hard.count = m; soft.sync(); hard.sync(); soft.mesh.visible = this.fx.u.uOver.value < 0.5; hard.mesh.visible = m > 0;
  }
  clear() { this.p.length = this.s.length = 0; this.update(0); }
  remove() { for (const i of this.items) this.fx.remove(i); }
}
export const GREY = [0.80, 0.80, 0.83], WHITE = [0.97, 0.97, 0.98], SPARK = [1, 0.93, 0.62];

// ---------- A candle's flame ----------
export class Flame {
  // at: Vector3 of the wick · h: how tall it is · s: strength 0 … 1 (set it)
  constructor(fx, at, h = 0.30, order = 4) {
    this.at = at; this.s = 1; this.lean = 0; this.t = Math.random() * 9; const g = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0);
    this.u = { uAt: { value: at }, uH: { value: h }, uS: { value: 1 }, uLean: { value: 0 }, uTm: { value: 0 } };
    this.mesh = new THREE.Mesh(g, fx.material(`uniform vec3 uAt; uniform float uH; out vec2 vS;
      void main() { vec3 transformed = uAt;
        #include <project_vertex>
        vec3 up = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), right = normalize(cross(up, vec3(0.0, 0.0, 1.0))); mvPosition.xyz += (right * position.x * 0.5 + up * (position.y * 1.25 - 0.10)) * uH; mvPosition.z += 0.02; gl_Position = projectionMatrix * mvPosition; vS = vec2(position.x * 0.5, position.y * 1.25 - 0.10); }`,
      `in vec2 vS; uniform float uS, uLean, uTm; ${NOISE}
      void main() {
        float s = clamp(uS, 0.0, 1.0); if (s < 0.02) discard; float tall = mix(0.20, 1.0, smoothstep(0.0, 0.85, s)), wide = mix(0.45, 1.0, smoothstep(0.0, 0.6, s)); float y = vS.y / tall; if (y < -0.1 || y > 1.0) discard;
        float sway = (uLean + 0.10 * sin(uTm * 5.1) + 0.06 * sin(uTm * 11.7 + 1.0)) * y * y * tall + (vnoise(vec2(y * 3.0 - uTm * 3.2, 1.0)) - 0.5) * 0.09 * y;
        float x = (vS.x - sway) / wide, body = 0.205 * pow(clamp((y + 0.10) / 0.36, 0.0, 1.0), 0.55) * pow(clamp((1.0 - y) / 0.78, 0.0, 1.0), 0.85) + 0.001, d = abs(x) / body, aa = fwidth(d) + 0.02;
        float a = 1.0 - smoothstep(1.0 - aa, 1.0, d); vec3 orange = vec3(0.99, 0.52, 0.13), gold = vec3(1.0, 0.82, 0.30), white = vec3(1.0, 0.98, 0.84), blue = vec3(0.30, 0.55, 0.98);
        float inner = d + 0.55 * smoothstep(0.42, 0.95, y); vec3 c = mix(gold, orange, smoothstep(0.74, 0.80, inner)); c = mix(white, c, smoothstep(0.44, 0.50, d + smoothstep(0.30, 0.62, y) * 0.7 + (1.0 - smoothstep(0.02, 0.14, y)) * 0.6));
        c = mix(blue, c, smoothstep(-0.02, 0.10 + 0.5 * (1.0 - s) * (1.0 - s), y + 0.05 * (1.0 - d))); a *= seen() * smoothstep(0.02, 0.10, s); if (a < 0.004) discard; col = shown(c, a);
      }`, this.u)); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.fx = fx;
  }
  update(dt) { this.t += dt; const u = this.u; u.uTm.value = this.t; u.uS.value = this.s * (this.s < 0.4 ? 0.82 + 0.18 * Math.sin(this.t * 23) : 1); u.uLean.value = this.lean; this.mesh.visible = this.s > 0.02; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ---------- The light round a fire ----------
export class Halo {
  constructor(fx, at, { r = 0.6, c = [1, 0.72, 0.28], a = 0.35, order = -1 } = {}) {
    this.at = at; this.a = a; this.r = r; this.k = 1; this.t = 0; this.u = { uAt: { value: at }, uR: { value: r }, uC: { value: new THREE.Vector4(...c, a) } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fx.material(`uniform vec3 uAt; uniform float uR; out vec2 vS; void main() { vec3 transformed = uAt;
        #include <project_vertex>
        mvPosition.xy += position.xy * uR; gl_Position = projectionMatrix * mvPosition; vS = position.xy; }`, `in vec2 vS; uniform vec4 uC; float solid() { if (uOver < 0.5) return 1.0; float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r; return step(eyeZ(gl_FragCoord.z) - 0.35, eyeZ(d)); }
      void main() { float d = length(vS), a = (0.45 * (1.0 - smoothstep(0.30, 0.42, d)) + 0.35 * (1.0 - smoothstep(0.52, 0.70, d)) + 0.20 * (1.0 - smoothstep(0.75, 1.0, d))) * uC.a * solid(); if (a < 0.004) discard; col = shown(uC.rgb, a); }`, this.u)); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  update(dt) { this.t += dt; this.u.uC.value.w = this.a * this.k * (0.92 + 0.08 * Math.sin(this.t * 17) * Math.sin(this.t * 7.3)); this.mesh.visible = this.k > 0.01; this.u.uR.value = this.r * (0.96 + 0.04 * Math.sin(this.t * 13)); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ---------- Bubbles ----------
// set(i, x, y, z, r, amber, alpha, seed), count, sync()
export class Bubbles extends Grains {
  constructor(fx, max = 260, order = 3) {
    super(fx, { max, order }); this.mesh.material.dispose(); this.tm = { value: 0 };
    this.mesh.material = fx.material(`in vec4 aP, aV, aC; uniform float uTm; out vec2 vS; out vec4 vC; void main() { vec3 transformed = aP.xyz;
        #include <project_vertex>
        float w = 0.16 * sin(uTm * (9.0 + 4.0 * fract(aC.b * 7.0)) + aC.b * 40.0), r = aP.w; mvPosition.xy += position.xy * r * vec2(1.0 + w, 1.0 - w * 0.8); mvPosition.z += r; gl_Position = projectionMatrix * mvPosition; vS = position.xy; vC = aC; if (aC.a <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      `in vec2 vS; in vec4 vC; void main() { float d = length(vS), aa = fwidth(d) * 1.2, edge = 1.0 - smoothstep(1.0 - aa, 1.0, d); if (edge <= 0.0) discard;
        float ring = smoothstep(0.66 - aa, 0.66 + aa, d), spot = 1.0 - smoothstep(0.17, 0.17 + aa, length(vS - vec2(-0.34, 0.36))), moon = smoothstep(0.42, 0.50, d) * smoothstep(0.35, 0.60, dot(normalize(vS + 1e-4), vec2(0.62, -0.78)));
        vec3 pale = mix(vec3(0.86, 0.97, 1.0), vec3(1.0, 0.86, 0.48), vC.r), body = mix(vec3(0.62, 0.86, 0.95), vec3(1.0, 0.68, 0.26), vC.r); vec3 c = mix(body, pale, max(ring, moon * 0.8)); c = mix(c, vec3(1.0), spot); float a = edge * mix(0.30 + 0.45 * vC.r, 0.92, max(max(ring, spot), moon * 0.7)) * vC.a * seen(); if (a < 0.004) discard; col = shown(c, a); }`, { uTm: this.tm });
  }
  update(dt) { this.tm.value += dt; this.mesh.visible = this.count > 0; }
}

// ---------- Flames along an edge ----------
// n points along the line. put(i, x, y, z, dx, dy, dz, h, s): the place, which way the flames lean, how tall they are there (0: not burning), and how far along the line it is.
export class EdgeFire {
  constructor(fx, n, { loop = false, freq = 9, order = 2, speed = 3.4, alpha = 0.96 } = {}) {
    this.n = n; const m = n * 2, g = this.g = new THREE.BufferGeometry(), ix = []; this.P = new Float32Array(m * 3); this.D = new Float32Array(m * 4); this.S = new Float32Array(m * 2);
    for (let i = 0; i < n; i++) { this.S[i * 4 + 1] = 0; this.S[i * 4 + 3] = 1; } for (let i = 0; i < n - 1 + (loop ? 1 : 0); i++) { const a = i * 2, b = ((i + 1) % n) * 2; ix.push(a, a + 1, b, a + 1, b + 1, b); } g.setIndex(ix);
    this.at = [['position', this.P, 3], ['aD', this.D, 4], ['aS', this.S, 2]].map(([k, a, w]) => { const q = new THREE.BufferAttribute(a, w).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); return q; }); this.u = { uTm: { value: Math.random() * 20 }, uFreq: { value: freq }, uA: { value: alpha } }; this.speed = speed;
    this.mesh = new THREE.Mesh(g, fx.material(`in vec4 aD; in vec2 aS; out vec2 vS; out float vH; void main() { vec3 transformed = position + aD.xyz * aS.y * aD.w;
        #include <project_vertex>
        mvPosition.z += 0.012; gl_Position = projectionMatrix * mvPosition; vS = aS; vH = aD.w; }`, `in vec2 vS; in float vH; uniform float uTm, uFreq, uA; ${NOISE}
      void main() { if (vH < 0.004) discard; float n = 0.62 * vnoise(vec2(vS.x * uFreq, uTm * 1.25 - vS.y * 1.1)) + 0.38 * vnoise(vec2(vS.x * uFreq * 2.3 + 7.0, uTm * 2.2 - vS.y * 1.6)), h = 0.30 + 0.95 * n, v = vS.y / h, aa = fwidth(v) + 0.03; float a = (1.0 - smoothstep(1.0 - aa, 1.0, v)) * uA * seen(); if (a < 0.004) discard;
        vec3 c = mix(vec3(1.0, 0.98, 0.86), vec3(1.0, 0.83, 0.32), smoothstep(0.24, 0.30, v)); c = mix(c, vec3(1.0, 0.56, 0.14), smoothstep(0.54, 0.60, v)); c = mix(c, vec3(0.93, 0.30, 0.12), smoothstep(0.80, 0.86, v)); col = shown(c, a); }`, this.u)); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.on = true;
  }
  put(i, x, y, z, dx, dy, dz, h, s) { const { P, D, S } = this; for (let k = 0; k < 2; k++) { const a = (i * 2 + k) * 3, b = (i * 2 + k) * 4; P[a] = x; P[a + 1] = y; P[a + 2] = z; D[b] = dx; D[b + 1] = dy; D[b + 2] = dz; D[b + 3] = h; S[(i * 2 + k) * 2] = s; } }
  sync() { for (const a of this.at) a.needsUpdate = true; }
  update(dt) { this.u.uTm.value += dt * this.speed; this.mesh.visible = this.on; }
  dispose() { this.g.dispose(); this.mesh.material.dispose(); }
}
export { TAU };
