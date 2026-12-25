// What the pages with the whole Earth share (top, catch, burn): flying with a little air, the way ahead as a dashed line that also shines through the
// ground, ships drawn much larger than life, gas, splashes. Frame: orbit (km from the middle of the Earth, m/s, seconds of the flight's own time).
import * as THREE from 'three';
import { Grains } from '../../garage/air.js';
import { Trail, pathOf } from '../lines.js';
import { G0, R, WATER, clamp, heightDir, smooth } from '../../sim/planet.js';
import { density, SPACE } from '../../sim/rocket.js';

export const GM = G0 * R * R, RE = R / 1000, SKY = SPACE / 1000 /* how high the air reaches, km */, AIR = RE + SKY, TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const ease = (k, dt) => 1 - Math.exp(-dt * k), wrap = a => a - TAU * Math.round(a / TAU);
// Speed (m/s) at r km on a path that is 2a km long, and the time of one lap (s).
export const speedAt = (r, a = r) => Math.sqrt(GM * (2 / r - 1 / a) / 1000), lapOf = a => TAU * Math.sqrt((a * 1000) ** 3 / GM);
export const kmh = v => Math.round(v * 3.6 / 10) * 10;

// One step of h seconds (kick, drift, kick). c: how much the air holds it, half of its area × drag / mass (m²/kg). Returns the air's pull (m/s²).
export function fly(o, h, c = 0) {
  let x = o.x * 1000, y = o.y * 1000, r2 = x * x + y * y, r = Math.sqrt(r2), g = -GM / (r2 * r), pull = 0; if (c && r < R + SPACE) { const v = Math.hypot(o.vx, o.vy), k = Math.min(density(r - R) * c * v, 0.8 / h); o.vx -= o.vx * k * h; o.vy -= o.vy * k * h; pull = k * v; }
  o.vx += x * g * h / 2; o.vy += y * g * h / 2; x += o.vx * h; y += o.vy * h; r2 = x * x + y * y; g = -GM / (r2 * Math.sqrt(r2)); o.vx += x * g * h / 2; o.vy += y * g * h / 2; o.x = x / 1000; o.y = y / 1000; return pull;
}
// Something that flies without air, worked out exactly (Kepler): where it is t seconds later, or earlier. T: one lap in seconds, P: its path.
export class Lap {
  constructor(o) { this.o = {}; this.from(o); }
  from(o) { const P = this.P = pathOf(o, GM), nu = P.way * (P.w - Math.atan2(o.y, o.x)), E = 2 * Math.atan2(Math.sqrt(1 - P.e) * Math.sin(nu / 2), Math.sqrt(1 + P.e) * Math.cos(nu / 2)); this.T = lapOf(P.a); this.M = E - P.e * Math.sin(E); return this; }
  // → { x, y (km), th: its angle round the Earth, r, a: the way it flies (radians), v, vx, vy (m/s) }
  at(t, o = this.o) {
    const { P } = this, e = P.e, M = wrap(this.M + TAU * t / this.T); let E = M + e * Math.sin(M); for (let i = 0; i < 5; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
    o.th = P.w - P.way * nu; o.r = P.a * (1 - e * Math.cos(E)); o.x = Math.cos(o.th) * o.r; o.y = Math.sin(o.th) * o.r; o.a = o.th - P.way * (Math.PI / 2 - Math.atan2(e * Math.sin(nu), 1 + e * Math.cos(nu))); o.v = speedAt(o.r, P.a); o.vx = Math.cos(o.a) * o.v; o.vy = Math.sin(o.a) * o.v; return o;
  }
}
// A place on a circle r km from the middle, at the angle th, flying clockwise (to the right at the top).
export const onCircle = (r, th, v = speedAt(r)) => ({ x: Math.cos(th) * r, y: Math.sin(th) * r, vx: Math.sin(th) * v, vy: -Math.cos(th) * v });
// How long a step may be there: fine near the ground and in the air, coarse far out.
export const stepAt = o => { const r = Math.hypot(o.x, o.y); return r < AIR ? 0.4 : lapOf(r) / 160; };
// The way ahead, once round or down to the ground. → { pts, hit: [x, y] | null, low: how near it comes (km), turn: how far round it gets (radians) }
export function ahead(o, c = 0, max = 640, out = null) {
  const q = { x: o.x, y: o.y, vx: o.vx, vy: o.vy }, pts = out || []; let n = 0, a0 = Math.atan2(q.x, q.y), turn = 0, low = Math.hypot(q.x, q.y), hit = null; const put = (x, y) => { const p = pts[n] ||= [0, 0, 0]; p[0] = x; p[1] = y; n++; }; put(q.x, q.y);
  for (let i = 0; i < max && turn < TAU; i++) { fly(q, stepAt(q) * 1.3, c); const r = Math.hypot(q.x, q.y), a = Math.atan2(q.x, q.y); turn += Math.abs(wrap(a - a0)); a0 = a; low = Math.min(low, r); if (r < RE) { const k = RE / r; hit = [q.x * k, q.y * k]; put(hit[0], hit[1]); break; } if (turn < TAU) put(q.x, q.y); }
  if (!hit && turn >= TAU) put(o.x, o.y); pts.length = n; return { pts, hit, low, turn };
}

// A thing of the overlay that also shows through solid things.
export const through = t => { const m = t.mesh.material, up = t.update.bind(t); m.fragmentShader = m.fragmentShader.replace(' * seen()', ''); t.update = dt => { up(dt); m.depthTest = false; }; return t; };
// The line look of these pages: a thick bright stroke on a soft dark edge, so a path reads on white clouds and on dark sea alike. Its width is the same all along
// the way: px points on a screen 800 points high, a good half of that on a phone. dash: 0 = a solid line, else one dash and its gap in km (with round ends) ·
// ink: how dark the edge is · deep: shows through solid things.
export class Line extends Trail {
  constructor(L, { px = 4.6, ink = 0.6, deep = false, unit = 1000, ...o } = {}) {
    super(L.fx, { ...o, w: 0.01 }); this.fx = L.fx; this.wide = px; Object.assign(this.u, { uInk: { value: ink }, uUnit: { value: unit } }); this.mesh.material.dispose(); this.deep = deep;
    this.mesh.material = L.fx.material(`in vec3 aT; in float aS, aL; uniform float uW; out float vS, vL, vW;
      /*ribbon*/
      void main() { ribbon(position, aT, aS, uW); vS = aS; vL = aL; vW = uW / thin; }`, `in float vS, vL, vW; uniform vec3 uCol; uniform float uA, uDash, uFade, uEnd, uRun, uInk, uUnit;
      void main() { const float C = 0.5; float x = 0.0; if (uDash > 0.0) x = max(0.0, abs(fract((vL - uRun) / uDash) - 0.5) - 0.27) * uDash * uUnit / vW; float d = length(vec2(x, vS)), f = 0.75 * fwidth(vS), core = 1.0 - smoothstep(C - f, C + f, d), rim = (1.0 - smoothstep(C * 0.7, 1.0, d)) * uInk, k = core + (1.0 - core) * rim;
        float a = uA * k${deep ? '' : ' * seen()'}; if (uFade > 0.0) a *= clamp(1.0 - (uEnd - vL) / uFade, 0.0, 1.0); if (a < 0.01) discard; vec3 c = mix(uCol, vec3(1.0), 0.4 * smoothstep(C * 0.8, 0.0, d)); col = shown(mix(vec3(0.03, 0.07, 0.20), c, core / max(k, 1e-3)), a); }`, this.u); L.fx.add(this); this.fit();
  }
  fit() { const m = Math.min(innerWidth, innerHeight); this.u.uPx.value = this.wide * clamp(0.24 + m * 0.00095, 0.6, 1.25) * Math.max(1, this.fx.u.uRes.value.y / innerHeight); }   /* half its width with the edge = the width of the bright core */
  update(dt) { super.update(dt); this.fit(); if (this.deep) this.mesh.material.depthTest = false; }
}
// The Earth steps back while something is to be seen inside it: a veil of navy over the globe, clouds and all, with its bright rim left free.
export class Veil {
  constructor(L, { k = 0.36, order = 0 } = {}) {
    this.k = 0; this.goal = 0; this.most = k; this.u = { uK: { value: 0 }, uR: { value: R } };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(RE + 0.4, 64, 40), L.fx.material(`out vec3 vP, vO; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; vO = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; gl_Position = projectionMatrix * p; }`, `in vec3 vP, vO; uniform float uK, uR;
      void main() { float b = length(cross(normalize(vP), vO)) / uR, a = uK * (1.0 - smoothstep(0.93, 1.0, b)) * (1.0 - 0.25 * smoothstep(0.75, 0.0, b)) * seen(); if (a < 0.004) discard; col = shown(vec3(0.045, 0.10, 0.27), a); }`, this.u, { side: THREE.FrontSide })); this.mesh.renderOrder = order; this.mesh.visible = false; L.fx.add(this);
  }
  update(dt) { this.k += (this.goal - this.k) * ease(3.2, dt); this.u.uK.value = this.k * this.most; this.mesh.visible = this.k > 0.01; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
// The way ahead: a solid line as far as it can be flown, dashes for what would lie in the ground; while there are any, the Earth steps back.
export class Way {
  constructor(L, { px = 4.6, dash = 0.78, order = 2, deep = 1 } = {}) { this.veil = new Veil(L); this.b = new Line(L, { px, dash, max: 170, order: order - 1, alpha: 0, deep: true }); this.a = new Line(L, { px, max: 700, order }); this.run = 0; this.pts = []; this.deep = []; this.col = new THREE.Color('#ffffff'); this.to = new THREE.Color('#ffffff'); this.k = 1; this.goal = 1; this.faint = deep; }
  // o: where the ship is. Without air (c = 0) it is the exact path, once round, and what lies in the ground goes on as dashes. With air: as far as it gets.
  set(o, c = 0) {
    const P = this.path = pathOf(o, GM); if (c || P.e >= 1) { this.deep.length = 0; this.now = ahead(o, c, 640, this.pts); } else {
      const N = 260, a0 = Math.atan2(o.y, o.x), put = (l, n, th, r) => { const p = l[n] ||= [0, 0, 0]; p[0] = Math.cos(th) * r; p[1] = Math.sin(th) * r; }; let n = 0, m = 0, s = 0, r0 = 0, t0 = a0, hit = null;
      for (let i = 0; i <= N && s < 2; i++) { const th = a0 - P.way * i / N * TAU, r = P.r(th); if (i && (r < RE) !== (r0 < RE)) { const k = (r0 - RE) / (r0 - r), q = t0 + (th - t0) * k; if (!s) { put(this.pts, n++, q, RE); hit = [Math.cos(q) * RE, Math.sin(q) * RE]; } put(this.deep, m++, q, RE); s++; } if (!s) put(this.pts, n++, th, r); else if (s === 1) put(this.deep, m++, th, r); r0 = r; t0 = th; }
      this.pts.length = n; this.deep.length = m; this.now = { pts: this.pts, hit, low: P.lo, turn: TAU };
    } this.a.set(this.pts); this.b.set(this.deep); return this.now;
  }
  color(c, now = false) { this.to.set(c); if (now) this.col.copy(this.to); return this; }
  update(dt) { this.k += (this.goal - this.k) * ease(9, dt); this.col.lerp(this.to, ease(10, dt)); for (const t of [this.a, this.b]) t.u.uCol.value.copy(this.col).convertLinearToSRGB(); this.a.alpha = this.k; this.b.alpha = this.faint * this.k; this.veil.goal = this.goal && this.deep.length > 3 ? 1 : 0; }
}

// A ship on the globe: `len` km long at least, larger when the camera is far away (big: share of its distance).
export class Craft {
  constructor(L, ship, { len = 1.2, big = 0.05, roll = -0.5 } = {}) { this.L = L; this.s = ship; this.len = len; this.big = big; this.pop = 1; ship.body.rotation.y = roll; L.add(ship.g); }
  // a: the way its nose points (radians from x), flip: 0 nose first … 1 turned round
  set(x, y, a, flip = 0) { const s = this.s; this.size = Math.max(this.len, this.L.rig.dist * this.big) * this.pop; const k = this.k = this.size / s.h; s.g.visible = this.pop > 0.01; s.g.position.set(x, y, 0); this.a = a + flip * Math.PI; s.g.rotation.z = this.a - Math.PI / 2; s.g.scale.setScalar(Math.max(k, 1e-5)); }
  // A point on its axis, m metres from its balance point toward the nose.
  at(m, out = V()) { const q = m * this.k; return out.set(this.s.g.position.x + Math.cos(this.a) * q, this.s.g.position.y + Math.sin(this.a) * q, 0); }
}

// Loose bits of one kind: gas from a bell, drops from a splash, sparks in the air. Places in km, speeds in km a second of the page, sizes in metres.
export class Bits {
  constructor(L, { max = 900, stretch = 0.05, shine = 0.2, soft = 0.4, order = 3, px = 1.2 } = {}) { this.g = L.fx.add(new Grains(L.fx, { max, stretch, px, order, shine, soft })); this.max = max; this.l = []; }
  // c0 → c1: its colour from the first moment to the last · g: pulled to the middle of the Earth (km/s²) · grow: how much bigger it gets · glow: 0 … 1
  put(x, y, z, vx, vy, vz, r, life, c0, c1 = c0, o = {}) { if (this.l.length < this.max) this.l.push({ x, y, z, vx, vy, vz, r, life, t: 0, c0, c1, g: o.g || 0, grow: o.grow ?? 1, drag: o.drag || 0, glow: o.glow || 0, a: o.a ?? 1 }); }
  // Gas thrown out at p toward angle a; vx, vy: the ship's own speed there.
  jet(p, a, n, { speed = 3, wide = 0.42, r = 45, life = 0.55, vx = 0, vy = 0, c0 = [0.86, 0.93, 1], c1 = [0.45, 0.55, 1], glow = 0.8, alpha = 0.8 } = {}) { for (let i = 0; i < n; i++) { const q = a + (Math.random() + Math.random() - 1) * wide, u = speed * (0.55 + 0.6 * Math.random()), e = (Math.random() - 0.5) * wide * u; this.put(p.x, p.y, p.z, vx + Math.cos(q) * u, vy + Math.sin(q) * u, e, r * (0.6 + 0.8 * Math.random()), life * (0.6 + 0.6 * Math.random()), c0, c1, { grow: 2.6, glow, a: alpha }); } }
  update(dt) {
    let n = 0; const g = this.g; for (const b of this.l) { b.t += dt; if (b.t >= b.life) continue; const k = b.t / b.life; if (b.g) { const r = Math.hypot(b.x, b.y) || 1; b.vx -= b.x / r * b.g * dt; b.vy -= b.y / r * b.g * dt; } if (b.drag) { const d = Math.exp(-b.drag * dt); b.vx *= d; b.vy *= d; b.vz *= d; } b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const u = b.c0, w = b.c1; g.set(n, b.x, b.y, b.z, b.r * (1 + (b.grow - 1) * k), b.vx, b.vy, b.vz, u[0] + (w[0] - u[0]) * k, u[1] + (w[1] - u[1]) * k, u[2] + (w[2] - u[2]) * k, b.a * (1 - k * k), b.glow * (1 - k)); this.l[n++] = b; } this.l.length = n; g.count = n; g.sync();
  }
}
// The fire round something that falls into the air: a hot cap ahead of it and a tail of flame along the way it came, painted in a few flat tones.
// add(x, y, heat, size): the newest place (km), heat 0 … 1, size of the thing (km).
export class Comet {
  constructor(L, { max = 70, order = 3 } = {}) {
    this.max = max; this.q = []; this.t = 0; const n = max + 3; this.n = n; this.P = new Float32Array(n * 6); this.T = new Float32Array(n * 6); this.I = new Float32Array(n * 6); const S = new Float32Array(n * 2), ix = []; for (let i = 0; i < n; i++) { S[i * 2] = -1; S[i * 2 + 1] = 1; if (i < n - 1) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = this.g = new THREE.BufferGeometry(), dyn = a => new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', dyn(this.P)); g.setAttribute('aT', dyn(this.T)); g.setAttribute('aI', dyn(this.I)); g.setAttribute('aS', new THREE.BufferAttribute(S, 1)); g.setIndex(ix); this.u = { uPx: { value: 0.5 }, uT: { value: 0 } };
    this.mesh = new THREE.Mesh(g, L.fx.material(`in vec3 aT, aI; in float aS; out vec3 vI; out float vS; /*ribbon*/
      void main() { ribbon(position, aT, aS, aI.z); vI = aI; vS = aS; }`, `in vec3 vI; in float vS; uniform float uT;
      float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      void main() {   // vI: how far behind the head (1 = one length of the ship), heat, half width
        float k = vI.x, s = abs(vS), n = n2(vec2(vS * 2.6 + 3.0, k * 2.3 - uT * 9.0)) * 0.62 + n2(vec2(vS * 6.0, k * 5.0 - uT * 17.0)) * 0.38, e = vI.y * (1.25 - 1.05 * s * s) + (n - 0.5) * (0.35 + 0.5 * smoothstep(0.0, 3.0, k)) - 0.13 * k; if (e < 0.16) discard;
        vec3 c = e > 0.82 ? vec3(1.0, 0.985, 0.90) : e > 0.6 ? vec3(1.0, 0.88, 0.47) : e > 0.38 ? vec3(1.0, 0.64, 0.25) : vec3(0.95, 0.38, 0.22); float a = smoothstep(0.16, 0.24, e) * mix(0.62, 0.96, smoothstep(0.3, 0.7, e)) * seen(); if (a < 0.01) discard; col = shown(c, a);
      }`, this.u)); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; L.fx.add(this);
  }
  add(x, y, heat, size) { const q = this.q, l = q[0], f = q[1]; if (f && Math.hypot(f[0] - x, f[1] - y) < size * 0.1) { l[0] = x; l[1] = y; l[2] = heat; } else { q.unshift([x, y, heat]); if (q.length > this.max) q.pop(); } this.size = size; }   /* q[0] moves with the thing, the others stay where they were left */
  clear() { this.q.length = 0; }
  update(dt) {
    this.t += dt; this.u.uT.value = this.t; const q = this.q, sz = this.size || 1; if (dt) for (const p of q) p[2] *= Math.exp(-dt * 0.8); this.mesh.visible = q.length > 2 && q.some(p => p[2] > 0.12); if (!this.mesh.visible) { this.g.setDrawRange(0, 0); return; }
    /* two places ahead of the head make the round cap */ const hx = q[0][0] - q[1][0], hy = q[0][1] - q[1][1], hl = Math.hypot(hx, hy) || 1, ux = hx / hl, uy = hy / hl, put = (i, x, y, tx, ty, k, h, w) => { const j = i * 6; for (const o of [0, 3]) { this.P[j + o] = x; this.P[j + o + 1] = y; this.T[j + o] = tx; this.T[j + o + 1] = ty; this.I[j + o] = k; this.I[j + o + 1] = h; this.I[j + o + 2] = w; } }; let n = 0, len = 0; const h0 = q[0][2], W = sz * 1000 * 0.42;
    for (const [d, w] of [[0.62, 0.05], [0.56, 0.5], [0.4, 0.86]]) put(n++, q[0][0] + ux * sz * d, q[0][1] + uy * sz * d, ux, uy, 0, h0 * 1.05, W * w * (0.5 + 0.5 * h0)); for (let i = 0; i < q.length; i++) { const p = q[i], a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)]; if (i) len += Math.hypot(p[0] - a[0], p[1] - a[1]); const k = len / sz; put(n++, p[0], p[1], a[0] - b[0], a[1] - b[1], k, p[2], W * (0.5 + 0.5 * p[2]) * (1 - 0.6 * smooth(0, 7, k))); }
    for (const a of ['position', 'aT', 'aI']) this.g.attributes[a].needsUpdate = true; this.g.setDrawRange(0, (n - 1) * 6);
  }
  dispose() { this.g.dispose(); this.mesh.material.dispose(); }
}

// The camera for pictures of the whole Earth: show() says what must be seen (km), and it goes into the part of the screen that words and buttons leave free.
// On a phone held sideways a large card can fill the lower half: with `aside` the picture then stands to the right of it.
export const flat = () => innerWidth > innerHeight && innerHeight < 520, tall = () => innerWidth < innerHeight;
export class Eye {
  constructor(L, { az = -10, el = 9, fov = 34 } = {}) { this.L = L; this.v = { at: [0, 0.9, 0], w: 0.01, h: 0.01, min: 40, az, el, fov }; this.az = az; this.el = el; this.b = null; this.s = 0; this.aside = false; this.roll = 0; this.wait = 0; this.mid = [0, 0, 0.08, 0.15]; this.by = [0.7, 0.02, 0.17, 0.05]; }
  // The free rooms: [left, right, top, bottom] as shares of the screen that are taken.
  look() {
    const L = this.L, W = innerWidth, H = innerHeight, r = e => e.getBoundingClientRect(), low = r(L.root.querySelector('.gl-low')), mid = r(L.cap.parentElement), F = L.rig.free, F0 = flat(), top = (tall() && !L.scoreEl.hidden ? 108 : 60) / H; this.mid = [F[0], F[1], top, clamp((H - (F0 ? mid.height ? mid.top : H : low.top)) / H + 0.012, 0.02, 0.6)];
    this.tight = F0 && mid.height > 0 && mid.top < H * 0.62; if (F0) { const b = [...L.right.children].some(c => c.offsetParent) ? r(L.right).top : H; this.by = [mid.right / W + 0.012, 0.014, top + 0.01, (H - b) / H + 0.02]; }
  }
  // Where the camera stands when the picture leans: az and el are meant for the place whose up is up on the screen.
  aim() { const D = Math.PI / 180, a = this.az * D, e = this.el * D, c = Math.cos(this.roll), s = Math.sin(this.roll), x = Math.sin(a) * Math.cos(e), y = Math.sin(e); this.v.el = Math.asin(clamp(x * s + y * c, -1, 1)) / D; this.v.az = Math.atan2(x * c - y * s, Math.cos(a) * Math.cos(e)) / D; }
  place([l, r, t, b], x, y, w, h) {
    const { az, el, fov } = this.v, R0 = this.L.rig, D = Math.PI / 180, T = Math.tan(fov * D / 2), A = R0.aspect, f = R0.free, d = Math.max(h / 2 / (T * Math.max(0.2, 1 - t - b)), w / 2 / (T * A * Math.max(0.15, 1 - l - r))), ca = Math.cos(az * D), sa = Math.sin(az * D), se = Math.sin(el * D), ce = Math.cos(el * D), ux = Math.sin(this.roll) * ca, uy = Math.sin(this.roll) * sa * se + Math.cos(this.roll) * ce, ul = Math.hypot(ux, uy) || 1, cr = uy / ul, sr = ux / ul, gx = (l - r) * T * A * d, gy = (b - t) * T * d, sx = (f[0] - f[1]) * T * A * d - gx * cr + gy * sr, sy = (f[3] - f[2]) * T * d - gx * sr - gy * cr; return [x + ca * sx - sa * se * sy, y + ce * sy, -sa * sx - ca * se * sy, d];
  }
  // x0 … y1: the box to be seen · dt 0: at once · k: how quickly it follows
  show(x0, x1, y0, y1, dt, k = 2.4) {
    if (!this.L.root.isConnected) return; this.aim(); if ((this.wait -= dt) <= 0) { this.wait = 0.25; this.look(); } const g = [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0], e = dt && this.b ? ease(k, dt) : 1; this.b ||= g.slice(); for (let i = 0; i < 4; i++) this.b[i] += (g[i] - this.b[i]) * e; this.s += ((this.aside && this.tight ? 1 : 0) - this.s) * (dt ? ease(3, dt) : 1);
    const p = this.place(this.mid, ...this.b), v = this.v; if (this.s > 0.003) { const q = this.place(this.by, ...this.b), s = this.s; for (let i = 0; i < 3; i++) p[i] += (q[i] - p[i]) * s; p[3] = Math.exp(Math.log(p[3]) * (1 - s) + Math.log(q[3]) * s); } v.at[0] = p[0]; v.at[1] = p[1]; v.at[2] = p[2]; v.min = p[3];
  }
  go(sec = 2) { this.L.rig.go(this.v, sec); }
  // Lean the camera over by `roll` (radians, counter-clockwise), so that down on the screen is down at another place of the globe. Call it once, and free() at the end.
  lean() { const r = this.L.rig; r.update = dt => { Object.getPrototypeOf(r).update.call(r, dt); if (Math.abs(this.roll) < 1e-4) return; const c = r.cam; c.up.set(-Math.sin(this.roll), Math.cos(this.roll), 0).transformDirection(r.M); c.lookAt(r.look3); c.updateMatrixWorld(); }; }
  free() { delete this.L.rig.update; }
}
// Is there sea at (x, y) of the page's plane? M: the stage's frame.
const P0 = V(); export const isSea = (L, x, y) => { P0.set(x, y, 0).applyMatrix4(L.G.M).normalize(); return heightDir(P0.x, P0.y, P0.z) <= WATER; };
// Something falls down at (x, y) on the globe: foam and drops on the sea, dust on land.
export function splash(L, puffs, bits, x, y, k = 1) {
  const l = Math.hypot(x, y), ux = x / l, uy = y / l, sea = isSea(L, x, y); for (let i = 0; i < 15; i++) { const q = Math.random() * TAU, s = (0.25 + Math.random() * 0.45) * k; puffs.spawn(ux * RE, uy * RE, 0, ux * 0.75 * k + Math.cos(q) * s * uy, uy * 0.75 * k - Math.cos(q) * s * ux, Math.sin(q) * s, (0.08 + Math.random() * 0.07) * k, 0.9 + Math.random() * 0.6, sea ? (i % 3 ? '#f4fbff' : '#a9d8ee') : i % 3 ? '#f3ece0' : '#cdbf9f', { grow: 2.3, drag: 2.4 }); }
  for (let i = 0; i < (sea ? 46 : 16); i++) { const q = (Math.random() + Math.random() - 1) * 0.75, u = (1.0 + Math.random() * 1.7) * k, c = Math.cos(q), s = Math.sin(q); bits.put(ux * RE, uy * RE, (Math.random() - 0.5) * 0.2, (ux * c - uy * s) * u, (uy * c + ux * s) * u, (Math.random() - 0.5) * u * 0.7, 34 * k, 0.75 + Math.random() * 0.5, sea ? [0.93, 0.98, 1] : [0.85, 0.77, 0.62], sea ? [0.6, 0.85, 0.97] : [0.7, 0.6, 0.46], { g: 4.2 * k }); }
  return sea;
}
export const pill = (L, html) => L.score(html);
export { Trail, clamp, smooth, pathOf };
