// How do you come down from orbit? A ship circles 2.5 km up at 1,120 km/h. While "Brake" is held, the far side of its path sinks: over the air it goes round
// again, in the air it is braked for nothing and lands in the ring, in the ground it dives in too steeply, and braked to a stop it drops straight down, far from the ring. Frame: orbit (km). The whole way down is worked
// out at once with the capsule's own drag and parachutes (sim/entry.js) and then shown like a film, so the line, the landing and the rewinding always
// agree. One lap of 292 s takes ~10 s, the ride through the air ~7 s; time stands still while the engine burns. True numbers: −6.3 m/s (23 km/h, 2 %) leads into
// the ring 114° further on; under −3.4 m/s it misses the air; from −10 m/s the path runs into the ground: 2.6 g and hotter instead of 2.2 g, which the
// picture shows larger than it is. Ships, ring and parachutes are drawn some hundred times too big.
import * as THREE from 'three';
import { Confetti } from '../../garage/fair.js';
import { Halo } from '../../garage/solidAir.js';
import { matte, mesh } from '../../garage/things.js';
import { density, SPACE } from '../../sim/rocket.js';
import { Cotton } from '../../view/cotton.js';
import { circle } from '../lines.js';
import { Ship } from '../ship.js';
import { Chutes } from './_chutes.js';
import { AIR, Bits, Comet, Craft, Eye, GM, Line, RE, SKY, TAU, Trail, V, Way, clamp, ease, flat, fly, isSea, onCircle, pathOf, pill, smooth, speedAt, tall, wrap } from './_orbit.js';

const PI = Math.PI, D = PI / 180, RC = RE + 2.5, V0 = speedAt(RC), TURN = V0 / RC / 1000, FUEL = V0 - 0.4, RING = 74 * D, START = RING + 106 * D, NEAR = 4.6 * D, CORAL = '#ff8267', AMBER = '#ffc94d', GREEN = '#8bea6a', PALE = '#8cc4ff', CREAM = '#fff1c4', AZ = -14, EL = 12;
const mixN = (a, b, k) => a + (b - a) * k, five = v => Math.round(v * 3.6 / 5) * 5;

// The way from a place, worked out at once: down to the ground with all its parachutes, or once round the Earth.
const COL = 9, MAX = 2600;   /* a picture of the film: time, x, y, vx, vy, glow, g, small and big parachute */
class Film {
  constructor() { this.d = new Float32Array(COL * MAX); this.n = 0; this.i = 0; this.q = {}; }
  run(o) {
    const d = this.d, q = Object.assign(this.q, o); let t = 0, n = 0, turn = 0, a0 = Math.atan2(o.y, o.x), small = 0, main = 0, pull = 0; this.hit = false; this.air = 1e9; this.low = 1e9; this.peak = this.peakT = this.g = 0;
    while (n < MAX) {
      const alt = (Math.hypot(q.x, q.y) - RE) * 1000, v = Math.hypot(q.vx, q.vy), inside = alt < SPACE, k = n * COL, glow = inside ? Math.sqrt(density(alt) / 1.225) * (v / 200) ** 2.2 : 0; this.low = Math.min(this.low, alt); d[k] = t; d[k + 1] = q.x; d[k + 2] = q.y; d[k + 3] = q.vx; d[k + 4] = q.vy; d[k + 5] = glow; d[k + 6] = pull / 9.81; d[k + 7] = small; d[k + 8] = main; n++;
      if (inside && this.air > t) this.air = t; if (glow > this.peak) { this.peak = glow; this.peakT = t; } if (!small) this.g = Math.max(this.g, pull / 9.81); if (alt <= 0) { this.hit = true; break; } if (turn >= TAU) break;
      const h = !inside ? 1 : small ? 0.05 : 0.1; if (alt < 250 && v < 95) small = Math.min(1, small + h / 0.9); if (alt < 85 && v < 40) main = Math.min(1, main + h / 2.2); pull = fly(q, h, inside ? (4.67 + 34 * small * small + 260 * main * main) / 840 : 0); t += h; const a = Math.atan2(q.y, q.x); turn += Math.abs(wrap(a - a0)); a0 = a;
    } this.n = n; this.T = t; this.i = 0; this.th = a0; return this;
  }
  at(t, o) { const d = this.d; let i = Math.min(this.i, this.n - 2); while (i < this.n - 2 && d[(i + 1) * COL] <= t) i++; while (i > 0 && d[i * COL] > t) i--; this.i = i; const a = i * COL, b = a + COL, k = clamp((t - d[a]) / (d[b] - d[a]), 0, 1), m = j => d[a + j] + (d[b + j] - d[a + j]) * k; o.x = m(1); o.y = m(2); o.vx = m(3); o.vy = m(4); o.glow = m(5); o.g = m(6); o.small = m(7); o.main = m(8); return o; }
}
// The air round the globe in the plane of the flight: thick at the ground, gone where space begins. dir, hit: a side of it that lights up.
class Haze {
  constructor(L) {
    this.u = { uK: { value: 1 }, uDir: { value: new THREE.Vector2(1, 0) }, uHit: { value: 0 }, uHot: { value: 0 } }; this.k = 1; this.goal = 1; this.hit = 0; this.hot = 0;
    this.mesh = new THREE.Mesh(new THREE.RingGeometry(RE - 0.03, AIR + 0.03, 220, 1), L.fx.material(`out vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, `in vec2 vP; uniform vec2 uDir; uniform float uK, uHit, uHot;
      void main() { float r = length(vP), h = max(r - ${RE.toFixed(1)}, 0.0), d = exp(-h / ${(0.42 * SKY).toFixed(3)}), s = smoothstep(0.55, 1.0, dot(vP / r, uDir)), a = (0.44 * d + 0.13) * (1.0 + 0.9 * uHit * s) * (1.0 - smoothstep(${(0.985 * SKY).toFixed(3)}, ${SKY.toFixed(3)}, h)) * uK * seen(); if (a < 0.006) discard; col = shown(mix(mix(vec3(0.42, 0.70, 0.98), vec3(0.80, 0.94, 1.0), d), vec3(1.0, 0.78, 0.45), 0.75 * uHot * s * d), min(a, 0.8)); }`, this.u, { side: THREE.DoubleSide })); this.mesh.renderOrder = -2; L.fx.add(this);
  }
  update(dt) { const e = ease(5, dt), u = this.u; this.k += (this.goal - this.k) * e; u.uK.value = this.k; u.uHit.value += (this.hit - u.uHit.value) * e; u.uHot.value += (this.hot - u.uHot.value) * e; this.mesh.visible = this.k > 0.01; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
// The fire round the capsule: a glowing cushion of squeezed air that stands off the shield, streams round its edge and burns out far behind. One ribbon along
// the path, painted in flat tones. Its measure is the capsule's height: s runs from the shield backwards, y across.
const ROWS = 34;
class Blaze {
  constructor(L, order = 2) {
    this.P = new Float32Array(ROWS * 6); this.K = new Float32Array(ROWS * 4); const ix = []; for (let i = 0; i < ROWS - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aK', new THREE.BufferAttribute(this.K, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix); this.u = { uT: { value: 0 }, uHeat: { value: 0 }, uWhite: { value: 0 } }; this.t = 0;
    this.mesh = new THREE.Mesh(g, L.fx.material(`in vec2 aK; out vec2 vK; void main() { vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, `in vec2 vK; uniform float uT, uHeat, uWhite;
      float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float s = vK.x, y = abs(vK.y), side = vK.y > 0.0 ? 7.3 : 0.0, back = max(s, 0.0), n = n2(vec2(y * 5.0 + side, s * 1.5 - uT * 8.0)) * 0.6 + n2(vec2(y * 11.0 + side * 2.0, s * 3.4 - uT * 17.0)) * 0.4;
        float edge = s < 0.0 ? sqrt(max(0.0, (0.30 + s) / 0.62)) : 0.695 + 0.40 * (1.0 - exp(-s * 1.5)) - 0.085 * s;   // the bow wave ahead of the shield, the stream behind it
        edge *= 1.0 + (n - 0.5) * (0.10 + 0.34 * smoothstep(0.2, 3.0, s)); float d = (edge - y) / max(edge, 0.05); if (d <= 0.0 || s < -0.30) discard;
        float cold = smoothstep(0.75, 0.25, abs(s - 1.35)) * smoothstep(0.42, 0.1, y) * 0.45;   // the lee right behind the capsule
        float e = uHeat * (1.12 * exp(-back / 3.3) + 0.10) * (0.42 + 0.62 * smoothstep(0.0, 0.42, d)) + (n - 0.5) * (0.22 + 0.42 * smoothstep(0.3, 3.0, s)) - cold - 0.02 * back + uWhite * smoothstep(3.0, 0.0, s) * 0.3; if (e < 0.15) discard;
        vec3 c = e > 0.80 ? vec3(1.0, 0.985, 0.90) : e > 0.58 ? vec3(1.0, 0.88, 0.47) : e > 0.36 ? vec3(1.0, 0.64, 0.25) : vec3(0.95, 0.38, 0.22); float a = smoothstep(0.15, 0.22, e) * mix(0.66, 0.97, smoothstep(0.25, 0.6, e)), v = max(seen(), 0.42 * smoothstep(0.42, 0.0, s) * uHeat); a *= v; if (a < 0.01) discard; col = shown(c, a);
      }`, this.u, { side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; L.fx.add(this);
  }
  // x, y: the capsule's balance point (km), a: the way it flies, size: its height, shield: how far ahead its shield is (sizes), way(k): the path k km behind, [x, y, and which way is across it]
  set(x, y, a, size, shield, heat, white, way) {
    this.u.uHeat.value = heat; this.u.uWhite.value = white; this.mesh.visible = heat > 0.04; if (!this.mesh.visible) return; const c = Math.cos(a), q = Math.sin(a), W = 1.75; let nx = -q, ny = c;
    for (let i = 0; i < ROWS; i++) { const s = i < 8 ? -0.42 + i * 0.12 : 0.42 + ((i - 7) / (ROWS - 8)) ** 1.25 * 7.6, k = shield - s; let X = x + c * k * size, Y = y + q * k * size; if (k < 0) { const w = way(-k * size), m = smooth(0, 1.2, -k); X += (w[0] - X) * smooth(0, 0.5, -k); Y += (w[1] - Y) * smooth(0, 0.5, -k); nx = -q + (w[2] + q) * m; ny = c + (w[3] - c) * m; } const j = i * 6, o = i * 4, r = size * W; this.P[j] = X + nx * r; this.P[j + 1] = Y + ny * r; this.P[j + 3] = X - nx * r; this.P[j + 4] = Y - ny * r; this.K[o] = this.K[o + 2] = s; this.K[o + 1] = W; this.K[o + 3] = -W; }
    this.g.attributes.position.needsUpdate = this.g.attributes.aK.needsUpdate = true;
  }
  update(dt) { this.t += dt; this.u.uT.value = this.t; }
  dispose() { this.g.dispose(); this.mesh.material.dispose(); }
}
// The place to splash down: a red and white life ring on the sea, with a flag.
class Target {
  constructor(L) {
    this.L = L; const g = this.g = L.add(new THREE.Group()), t = new THREE.TorusGeometry(1, 0.17, 14, 96).rotateX(PI / 2), p = t.attributes.position, c = [], red = new THREE.Color('#e23b2b'), white = new THREE.Color('#fff6e6'); for (let i = 0; i < p.count; i++) { const q = Math.floor((Math.atan2(p.getZ(i), p.getX(i)) / TAU + 1) * 12 - 1e-4) % 2 ? red : white; c.push(q.r, q.g, q.b); } t.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const skin = this.skin = matte('#ffffff', { vertexColors: true }), foam = this.foam = new THREE.MeshBasicMaterial({ color: '#f2fbff', transparent: true, opacity: 0.55, depthWrite: false }); mesh(t, skin, g); mesh(new THREE.RingGeometry(1.1, 1.34, 64).rotateX(-PI / 2), foam, g, false).position.y = 0.012; const wood = matte('#f4ead6'), flag = matte('#ffc93c', { side: THREE.DoubleSide, emissive: '#ffc93c', emissiveIntensity: 0.3 }); this.mast = new THREE.Group(); this.mast.position.set(0.72, 0, -0.72); g.add(this.mast);
    mesh(new THREE.CylinderGeometry(0.05, 0.065, 2.3, 10).translate(0, 1.15, 0), wood, this.mast); mesh(new THREE.SphereGeometry(0.11, 14, 10).translate(0, 2.34, 0), wood, this.mast); this.cloth = mesh(new THREE.PlaneGeometry(1.25, 0.74, 14, 1).translate(0.66, 1.86, 0), flag, this.mast); this.p0 = this.cloth.geometry.attributes.position.array.slice(); this.th = 0; this.k = 0; this.goal = 0; g.visible = false;
  }
  put(th) { this.th = th; this.goal = 1; this.k = 0; this.t = 0; this.L.play('pop', 0.5, 1.1); }
  update(dt, t, glow, grow = 1) {
    this.k += (this.goal - this.k) * ease(9, dt); this.t = (this.t || 0) + dt; const g = this.g, r = this.r = (0.17 + 0.017 * this.L.rig.dist) * grow, q = this.k * (1 + 0.5 * Math.exp(-this.t * 5) * Math.sin(this.t * 14)); g.visible = this.k > 0.02; if (!g.visible) return; g.scale.setScalar(r * q); g.position.set(Math.cos(this.th) * (RE + 0.01 * r), Math.sin(this.th) * (RE + 0.01 * r), 0); g.rotation.z = this.th - PI / 2 + Math.sin(t * 1.7) * 0.02; this.skin.emissive.set('#ffffff').multiplyScalar(0); this.skin.emissive.setRGB(0.10 + glow * 0.18, 0.09 + glow * 0.26, 0.08 + glow * 0.1); this.mast.rotation.z = Math.sin(t * 1.9 + 1) * 0.05;
    const p = this.cloth.geometry.attributes.position, a = p.array, b = this.p0; for (let i = 0; i < a.length; i += 3) { const x = b[i]; a[i + 2] = Math.sin(x * 5.2 - t * 6.5) * 0.12 * x; a[i + 1] = b[i + 1] + Math.sin(x * 4 - t * 6.5) * 0.04 * x; } p.needsUpdate = true;
  }
}
// A parachute with a capsule under it, drawn in one stroke, 1 high: the mark of the place where it will come down.
const MARK = (() => { const l = []; for (let i = 0; i <= 14; i++) { const a = PI - PI * i / 14; l.push([Math.cos(a) * 0.36, 0.62 + Math.sin(a) * 0.36]); } l.push([0.05, 0.27], [0.13, 0], [-0.13, 0], [-0.05, 0.27], [0.05, 0.27], [-0.05, 0.27], [-0.36, 0.62], [0.36, 0.62]); return l; })();

export default {
  frame: 'orbit', hour: 6.6, title: 'How do you come down from orbit?', limit: [50, 14, 40],
  view: { at: [0, 0, 0], w: 29, h: 29.5, az: AZ, el: EL, fov: 34 },
  take: '<b>Brake only a little!</b> The far side of your path dips into the air, and the air does the rest. It costs no fuel.',
  build(L) {
    const S = { state: 'cruise', th: START + 48 * D, pace: 20, dv: 0, flip: 0, face: 0, tau: 0, heat: 0, zone: 0, close: 0, zoom: 1, squash: 0, tries: 0, rings: 0, idle: 0, t: 0, junk: 9, o: null, away: 0 }, eye = new Eye(L, { az: AZ, el: EL }), film = new Film(), test = new Film(), p = {}, u = V(), w = V();
    const view = L.G.game.view, full = new Ship(view, ['service', 'capsule'], { space: true }), pod = new Ship(view, ['capsule'], { space: true }), old = new Ship(view, ['service'], { space: true }), craft = new Craft(L, full, { len: 1.5, big: 0.05, roll: -0.35 }), bell = new Craft(L, pod, { len: 0, big: 0.03, roll: -0.35 }), scrap = new Craft(L, old, { len: 0, big: 0.03, roll: 0.6 });
    { const Q = new THREE.Quaternion(), k = full.items[0].kids; for (const o of [k.panel_l, k.panel_r]) if (o) o.quaternion.multiply(Q.setFromAxisAngle(V(...o.userData.axis).normalize(), PI / 2)); } const cloth = new Chutes(view, pod.h - pod.W.cm - 0.1); pod.body.add(cloth.g); pod.g.visible = old.g.visible = false;
    // Whatever lies under the ground is hidden, so the capsule can float in the sea.
    const ground = new THREE.Mesh(new THREE.SphereGeometry(RE - 0.0015, 180, 90), new THREE.ShaderMaterial({ colorWrite: false, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }' })); ground.renderOrder = -20; L.add(ground);
    const haze = new Haze(L), edge = L.fx.add(new Trail(L.fx, { color: '#bfe6ff', w: 9, px: 1.3, dash: 0.5, alpha: 0.6 })), ring = new Line(L, { color: PALE, px: 2.4, ink: 0.45, max: 260, order: 1 }), way = new Way(L, { order: 3 }), mark = new Line(L, { color: CREAM, px: 2.6, max: 30, order: 5, alpha: 0, deep: true }), goal = new Target(L); edge.set(circle(AIR, 240)); ring.set(circle(RC, 250)); way.goal = way.k = 0; eye.lean();
    const puffs = new Cotton(L.set, 90, { plain: true }), bits = new Bits(L, { max: 1100 }), fire = new Comet(L, { order: 1 }), blaze = new Blaze(L), shine = L.fx.add(new Halo(L.fx, V(), { r: 100, c: [1, 0.78, 0.42], a: 0.5, order: 2 })), paper = new Confetti(L.fx, 160);
    const slow = L.button('right', { label: 'Brake', key: 'Space', kind: 'red big', hold: true, onDown: () => { S.cut = false; } }); L.show(slow, false);
    // The speed, and who took it away: a bar with a sliver for the engine and all the rest for the air.
    let num, pa, pe, pv, shown = -1; const gauge = () => { shown = -1; L.scoreEl.style.width = ''; pill(L, `<span data-n style="min-width:5.1em;text-align:right">${five(V0)} km/h</span><span style="position:relative;display:block;flex:none;width:${flat() ? '118px' : 'clamp(112px,15vw,210px)'};height:15px;border-radius:8px;overflow:hidden;background:rgba(255,255,255,.13);font:600 11px/15px var(--round);color:#0d2340;text-align:center;letter-spacing:.02em"><span data-a style="position:absolute;top:0;bottom:0;background:#6cc0ff;overflow:hidden;white-space:nowrap">the air</span><span data-e style="position:absolute;top:0;bottom:0;right:0;background:#ff7a3c"></span><span data-v style="position:absolute;top:0;bottom:0;left:0;background:#fff1c4"></span></span>`); [num, pa, pe, pv] = ['n', 'a', 'e', 'v'].map(k => L.scoreEl.querySelector(`[data-${k}]`)); }; gauge();
    // At the end the two stand side by side: what the engine did, and what the air did.
    const bars = () => { const w = flat() ? 150 : Math.min(innerWidth * 0.3, 300), row = (name, col, v) => `<span style="text-align:right">${name}</span><span style="display:block;width:${w}px;height:14px;border-radius:7px;background:rgba(255,255,255,.12)"><span data-w="${v / five(V0)}" style="display:block;height:100%;width:0;min-width:5px;border-radius:7px;background:${col}"></span></span><span style="white-space:nowrap">${v} km/h</span>`; num = null; L.scoreEl.style.width = 'max-content'; pill(L, `<span style="display:grid;grid-template-columns:auto auto auto;gap:4px 10px;align-items:center;font-size:15px;line-height:1.15">${row('engine', '#ff7a3c', five(S.dv))}${row('air', '#6cc0ff', five(V0) - five(S.dv))}</span>`); const l = [...L.scoreEl.querySelectorAll('[data-w]')]; L.tween(1.5, k => { for (const e of l) e.style.width = `${e.dataset.w * smooth(0, 1, k) * 100}%`; }); };
    function speed(v) { if (!num) return; const e = S.dv / V0 * 100, a = Math.min(100 - e, v / V0 * 100), n = Math.round(v * 3.6 / 5) * 5; if (n !== shown) { shown = n; num.textContent = `${n} km/h`; } pv.style.width = `${a}%`; pe.style.width = `${e}%`; pa.style.left = `${a}%`; pa.style.right = `${e}%`; }

    // Things are drawn too big, so near the ground they are drawn a little higher: at the end the capsule stands on the sea, not in it.
    const rise = (h, size) => RE + Math.max(0, h) + size * 0.42 * smooth(0.95, 0, h), B0 = [0, 0, 0, 1]; let bi = 0, bl = 0, bx = 0, by = 0;
    // The path k km behind the capsule, as it is drawn (asked for ever larger k).
    function behind(k) { const d = film.d; while (bi > 0) { const o = bi * COL, r0 = Math.hypot(d[o + 1], d[o + 2]), f = rise(r0 - RE, S.size) / r0, X = d[o + 1] * f, Y = d[o + 2] * f, l = Math.hypot(bx - X, by - Y); const v = Math.hypot(d[o + 3], d[o + 4]) || 1; B0[2] = -d[o + 4] / v; B0[3] = d[o + 3] / v; if (bl + l >= k) { const q = l > 1e-9 ? (k - bl) / l : 0; B0[0] = bx + (X - bx) * q; B0[1] = by + (Y - by) * q; return B0; } bl += l; bx = X; by = Y; bi--; } B0[0] = bx; B0[1] = by; return B0; }
    // ---------- Braking ----------
    const miss = () => (film.hit ? wrap(film.th - goal.th) : 9);
    // What becomes of the path from here: 0 it stays above the air, 1 it dips into it, 2 too deep, 3 it nearly stands still and drops straight down.
    function look() { const P = S.path = pathOf(S.o, GM); film.run(S.o); S.zone = !film.hit ? 0 : P.lo < RE + 0.15 ? S.dv > V0 * 0.55 ? 3 : 2 : 1; draw(); }
    function draw() {
      const d = film.d, a = way.pts, b = way.deep, put = (l, n, x, y) => { const q = l[n] ||= [0, 0, 0]; q[0] = x; q[1] = y; }; let n = 0, m = 0; for (let i = 0; i < film.n; i += d[i * COL + 7] ? 12 : d[i * COL] >= film.air ? 4 : 1) put(a, n++, d[i * COL + 1], d[i * COL + 2]); const e = (film.n - 1) * COL; put(a, n++, d[e + 1], d[e + 2]); a.length = n;
      if (film.hit) { const P = S.path, f = film.at(film.air + 2, w), a0 = Math.atan2(f.y, f.x), a1 = Math.atan2(S.o.y, S.o.x), all = TAU - Math.abs(((a1 - a0) % TAU + TAU) % TAU), N = 150; for (let i = 0; i <= N; i++) { const th = a0 - P.way * i / N * all, r = P.r(th); put(b, m++, Math.cos(th) * r, Math.sin(th) * r); } } b.length = m; way.a.set(a); way.b.set(b); film.i = 0;
    }
    function burn(dv) { const o = S.o, v = Math.hypot(o.vx, o.vy), k = (v - dv) / v; o.vx *= k; o.vy *= k; S.dv += dv; L.hinted = true; S.gave = true; look(); if (S.dv >= FUEL - 1e-6) { S.cut = true; L.play('tick', 0.6, 0.7); L.shout('You stand still!', 'small', 1); } }
    // Nearly in the ring counts as in the ring: the push that leads to its middle.
    function exact() { const o = S.o, v = Math.hypot(o.vx, o.vy), at = k => { test.run({ x: o.x, y: o.y, vx: o.vx * k, vy: o.vy * k }); return test.hit ? wrap(test.th - goal.th) : -9; }; let a = 1 - 2.2 / v, b = 1 + 2.2 / v; if (at(a) < 0 || at(b) > 0) return; for (let i = 0; i < 16; i++) { const k = (a + b) / 2; if (at(k) > 0) a = k; else b = k; } const k = (a + b) / 2; o.vx *= k; o.vy *= k; look(); }
    function away() { if (S.zone === 1 && Math.abs(miss()) < NEAR) { exact(); S.in = true; } else S.in = false; S.state = 'fly'; S.tau = 0; S.gave = false; S.shed = S.told = false; S.junk = 9; S.t = 0; L.play('puff', 0.3); if (!S.free) L.say(S.zone === 3 ? 'No speed, no circle: you drop <b>straight down</b>, like a stone.' : S.zone === 1 ? 'Engine off. From here on, only the <b>air</b> brakes.' : S.zone === 2 ? 'That path runs into the ground. Oh dear…' : 'Lower, but still <b>above the air</b>. Nothing slows you down up there!'); }
    function down() {
      S.state = 'sea'; S.t = 0; const s = S.size, sea = S.wet = isSea(L, p.x, p.y); crown(sea); L.play(sea ? 'splash' : 'touchdown', 0.6); L.rig.shake = 0.25; if (S.in) { S.rings++; L.shout(S.rings > 1 ? `In the ring! ×${S.rings}` : 'In the ring!', 'good', 1.7); L.play('win', 0.5); const Q = L.rig.dist; paper.burst(u.set(Math.cos(goal.th) * (RE + 0.1), Math.sin(goal.th) * (RE + 0.1), 0), 90, { up: Q * 0.08, wide: Q * 0.08, size: Q * 2.6, floor: -99 }); } else { L.shout(sea ? 'Splash!' : 'Bump!', 'good', 1.5); L.play('checkpoint', 0.5); } if (S.zone === 3 && !S.free) L.say(`Down, but <b>far from the ring</b>. And your engine had to do all ${five(S.dv)} km/h by itself: a whole tank!`);
    }
    // Where it comes down: a crown of foam and drops round the capsule, on land a ring of dust.
    function crown(sea) {
      const s = S.size, a = Math.atan2(p.y, p.x), c = Math.cos(a), q = Math.sin(a), at = (r, z, h) => [c * (RE + h) + q * r, q * (RE + h) - c * r, z]; for (let i = 0; i < 18; i++) { const b = i / 18 * TAU + Math.random() * 0.2, r = s * 0.62, [x, y, z] = at(Math.cos(b) * r, Math.sin(b) * r, s * 0.03), o = s * (1.1 + Math.random() * 0.9), up = s * (0.5 + Math.random() * 0.5); puffs.spawn(x, y, z, q * Math.cos(b) * o + c * up, -c * Math.cos(b) * o + q * up, Math.sin(b) * o, s * (0.055 + Math.random() * 0.055), 0.5 + Math.random() * 0.4, sea ? i % 3 ? '#f6fcff' : '#bfe4f4' : i % 3 ? '#efe2c6' : '#cdbf9f', { grow: 2.1, drag: 2.6 }); }
      for (let i = 0; i < (sea ? 90 : 26); i++) { const b = Math.random() * TAU, r = s * (0.5 + Math.random() * 0.2), [x, y, z] = at(Math.cos(b) * r, Math.sin(b) * r, s * 0.05), o = s * (0.4 + Math.random() * 1.5), up = s * (1.6 + Math.random() * 2.4); bits.put(x, y, z, q * Math.cos(b) * o + c * up, -c * Math.cos(b) * o + q * up, Math.sin(b) * o, s * (14 + Math.random() * 20), 0.7 + Math.random() * 0.6, sea ? [0.94, 0.985, 1] : [0.85, 0.77, 0.62], sea ? [0.62, 0.86, 0.97] : [0.7, 0.6, 0.46], { g: s * 6.5, grow: 0.7 }); }
    }
    // Before the next try: on the circle again, with a full tank.
    function fresh(th) { S.o = onCircle(RC, th); S.th = th; S.dv = 0; S.cut = S.gave = false; S.zone = 0; S.shed = false; S.junk = 9; S.squash = 0; fire.clear(); }
    function seaPlace() { let th; do th = Math.random() * TAU; while (!isSea(L, Math.cos(th) * RE, Math.sin(th) * RE) || !isSea(L, Math.cos(th + 0.06) * RE, Math.sin(th + 0.06) * RE) || !isSea(L, Math.cos(th - 0.06) * RE, Math.sin(th - 0.06) * RE) || Math.abs(wrap(th - goal.th)) < 0.7); return th; }

    L.script([
      { id: 'see', sec: 0, view: L.def.view, say: `Time to go home! But you race round the Earth at <b>${five(V0)} km/h</b>, high above the air.`, until: () => L.st > 4.6 },
      { id: 'brake', enter: () => { fresh(S.th); look(); S.state = 'aim'; S.face = 1; S.idle = 0; way.goal = 1; L.play('servo', 0.25, 1.3); goal.put(RING); S.can = true; }, say: 'Land in the <b>ring</b>! Hold <b>Brake</b> as long as you like, and watch what your path does.', until: () => S.state === 'sea' && S.zone !== 3 && S.t > 2.4, hint: 'Hold down the red button, or the space bar. Let go when your path ends in the <b>ring</b>.', after: 10, leave: () => { S.can = false; } },
      { id: 'home', enter: () => { bars(); L.play('servo', 0.3, 1.2); }, say: 'Look who did the braking! A <b>tiny push</b> from the engine, and the air did all the rest. For free!', until: () => L.st > 6.4 },
    ]);
    return {
      S, film, slow, eye, goal, craft, bell,
      free() { S.free = true; S.can = true; gauge(); if (S.state !== 'sea') { S.state = 'sea'; S.t = 1; } },
      update(dt, t) {
        S.t += dt; { const use = !!S.can && (S.state === 'aim' || !!S.free); if (use !== S.use) { S.use = use; L.show(slow, use); } } const may = S.can && !S.cut && !L.G.leaving && slow.down, F = S.free;
        // ---------- Where it is ----------
        if (S.state === 'cruise') {
          const left = S.th - START, goalP = F ? 15 : clamp(left / TURN / 1.15, 0, 20); S.pace += (goalP - S.pace) * ease(goalP < S.pace ? 9 : 2, dt); S.th -= TURN * S.pace * dt; Object.assign(p, onCircle(RC, S.th)); p.glow = p.g = p.small = p.main = 0; if (F && may) { fresh(S.th); look(); S.state = 'aim'; S.idle = 0; way.goal = 1; }
        } else if (S.state === 'aim') {
          Object.assign(p, S.o); p.glow = p.g = p.small = p.main = 0; S.idle += dt; const on = may && S.flip > 0.86 && S.dv < FUEL - 1e-6; if (on) { S.idle = 0; const m = Math.abs(miss()), fine = S.zone === 1 && m < 9 * D ? 0.4 : S.zone === 0 && film.low < SPACE + 120 ? 0.75 : 1; burn(Math.min(FUEL - S.dv, (2.7 + S.dv * 0.3 + Math.max(0, S.dv - 25) * 0.5) * fine * dt)); }
          if (S.gave && (!may || S.cut) && S.idle > (S.zone === 3 ? 1 : 0.32)) { if (S.dv > 0.25) away(); else S.gave = false; } else if (!S.gave && S.idle > 17 && !F) { S.idle = 0; S.zone = 0; away(); L.say('Without braking you go round, and round, and <b>round</b>…'); } else if (F && !S.dv && !slow.down && S.idle > 0.5) S.state = 'cruise';
        } else if (S.state === 'fly') {
          const hit = film.hit, a = film.air, toAir = a - S.tau, steep = S.zone === 2, stop = steep ? Math.min(film.T, film.peakT + 1.6) : film.T; let g;
          if (!hit) g = S.tau < film.T * 0.52 ? 25 : 62; else if (toAir > 0) g = clamp(a / 2.7, 13, 42) * (F ? 1.4 : 1) * smooth(-2, 26, toAir) + 4; else g = p.small ? p.main ? 5.6 : 4 : steep ? 4.2 : F ? 11 : 6.6;
          S.pace += (g - S.pace) * ease(g < S.pace ? 7 : 2.4, dt); S.tau = Math.min(stop, S.tau + dt * S.pace); film.at(S.tau, p); if (F && may && !hit) { S.o = { x: p.x, y: p.y, vx: p.vx, vy: p.vy }; look(); S.state = 'aim'; S.idle = 0; }
          else if (!hit) { if (!S.told && S.tau > film.T * 0.5) { S.told = true; L.pop(film.low > SPACE ? `${Math.round(film.low / 50) * 50} m up: no air here` : 'It only skims the air', u.set(p.x, p.y + 0.8, 0)); L.play('hoop', 0.35, 0.8); } if (S.tau >= film.T) { if (F) { S.tau = 0; S.told = false; } else { S.state = 'aim'; S.idle = 0; S.tries++; if (film.low < SPACE) { S.o = { x: p.x, y: p.y, vx: p.vx, vy: p.vy }; } look(); L.say(S.dv ? 'Round once more, and nothing has changed. Brake a <b>little more</b>!' : 'See? Up here you never fall down. Hold <b>Brake</b>!'); } } }
          else if (steep && S.tau >= stop) { S.state = 'ouch'; S.t = 0; S.tries++; L.shout('Ouch, too steep!', 'bad', 1.6); L.play('miss', 0.5); if (!F) L.say('Too steep! You dive straight into the <b>thick</b> air: hard and hot.'); }
          else if (!steep && S.tau >= stop) down();
        } else if (S.state === 'ouch') { film.at(film.peakT + 1.6 + S.t * 0.4, p); if (S.t > (F ? 1.4 : 2.6)) { if (F) { fresh(S.th = Math.atan2(S.o.y, S.o.x)); S.state = 'cruise'; S.pace = 0; way.goal = 0; craft.pop = 0; L.play('pop', 0.5); } else { S.state = 'back'; S.t = 0; S.from = S.tau; L.play('servo', 0.3, 1.7); } } }
        else if (S.state === 'back') { S.tau = S.from * (1 - smooth(0, 1, S.t / 1.25)); film.at(S.tau, p); if (S.t > 1.25) { fresh(Math.atan2(S.o.y, S.o.x)); look(); S.state = 'aim'; S.idle = 0; S.can = true; L.say('So brake only a <b>little</b>: the far side should dip into the air, not into the ground.'); } }
        else { if (S.t < 0.05) p.vx = p.vy = 0; if (!F && S.zone === 3 && S.t > 5) { S.state = 'back'; S.t = 0; S.from = S.tau; L.play('servo', 0.3, 1.7); } if (F && S.t > 2.4) { goal.put(seaPlace()); fresh(Math.atan2(p.y, p.x) + PI * (0.6 + Math.random())); S.state = 'cruise'; S.pace = 0; way.goal = 0; craft.pop = 0; L.play('pop', 0.5, 1.2); } }
        const st = S.state, flying = st === 'fly' || st === 'ouch' || st === 'back', alt = (Math.hypot(p.x, p.y) - RE), th = Math.atan2(p.y, p.x), on = st === 'aim' && may && S.flip > 0.86 && S.dv < FUEL, v = Math.hypot(p.vx, p.vy), hot = S.zone === 2; speed(st === 'sea' ? 0 : v || 0);

        // ---------- The ship ----------
        const dist = L.rig.dist, near = smooth(24, 6, dist); S.face = st === 'cruise' ? (F ? 0 : S.face) : 1; S.flip += (S.face - S.flip) * ease(7, dt); if (flying && film.hit && !S.shed && S.tau > film.air - 3 && st !== 'back') { S.shed = true; S.junk = 0; L.play('decouple', 0.5); L.rig.shake = 0.12; } if (st === 'back' && S.tau < film.air - 3) S.shed = false; const one = S.shed || st === 'sea', head = Math.atan2(p.vy, p.vx);
        craft.pop += ((one ? 0 : 1) - craft.pop) * ease(one ? 60 : 9, dt); full.g.visible = !one; if (!one) craft.set(p.x, p.y, head, S.flip); pod.g.visible = one;
        if (one) {
          S.big = (S.big || 1) + ((st === 'sea' && !F ? 1.38 : 1) - (S.big || 1)) * ease(1.6, dt); bell.big = mixN(0.0268, tall() ? 0.086 : 0.1, near) * S.big; const size = S.size = dist * bell.big; S.squash += ((st === 'ouch' ? 1 : hot && S.shed ? smooth(1.2, 2, p.g) * 0.7 : 0) - S.squash) * ease(9, dt); let r = rise(alt, size), a = head + PI, roll = 0;
          if (st === 'sea') { const k = Math.min(1, S.t / 0.5), dip = Math.exp(-S.t * 1.6) * Math.cos(S.t * 5.2); r = RE + size * (S.wet ? 0.17 - 0.2 * dip * smooth(0, 0.12, S.t) : 0.42) + (S.wet ? Math.sin(t * 1.8) * size * 0.012 : 0); a = th; roll = S.wet ? Math.sin(t * 1.5) * 0.06 * k + 0.13 * k * Math.exp(-S.t * 0.8) * Math.sin(S.t * 4) : 0.05; S.hd = a; } else { S.hd = a; if (p.small) roll = Math.sin(t * 2.1) * 0.05; }
          bell.set(Math.cos(th) * r, Math.sin(th) * r, a + roll); const q = S.squash, g = pod.g.scale; g.y *= 1 - 0.36 * q; g.x *= 1 + 0.2 * q; g.z *= 1 + 0.2 * q; if (st === 'ouch' || S.heat > 0.4) { const j = size * 0.02 * S.heat * (1 + q); pod.g.position.x += Math.sin(t * 61) * j; pod.g.position.y += Math.sin(t * 73 + 1) * j; } cloth.set(p.small || 0, p.main || 0, st === 'sea' ? smooth(0.15, 1.7, S.t) : 0, t); if (F && st === 'sea') pod.g.scale.multiplyScalar(smooth(2.4, 2, S.t) || 1e-4);
        }
        if (p.small > 0.02 && !S.c1 && one) { S.c1 = 1; L.play('chute', 0.4, 1.2); } if (p.main > 0.02 && !S.c2 && one) { S.c2 = 1; L.play('chute', 0.6, 0.9); } if (!one || st === 'back') S.c1 = S.c2 = 0;
        // The engine is thrown away before the fire. It burns up behind the capsule, like a shooting star.
        S.junk += dt; old.g.visible = S.junk < 2.1 && flying && st !== 'back'; if (old.g.visible) { const k = S.junk, q = film.at(Math.max(0, S.tau - (0.4 + k * 1.5)), w), rr = Math.hypot(q.x, q.y), a = Math.atan2(q.y, q.x), s = S.size * (0.25 + 0.42 * k); film.at(S.tau, p); scrap.big = bell.big * 1.1 * smooth(2.1, 1.2, k); scrap.set(Math.cos(a) * (rr + s), Math.sin(a) * (rr + s), head + PI + k * 3.1); fire.add(old.g.position.x, old.g.position.y, smooth(0.35, 1.1, k) * smooth(2.1, 1.7, k), S.size * 0.9); if (dt && k > 0.5) for (let i = 0; i < (k > 1.2 ? 4 : 2); i++) bits.put(old.g.position.x, old.g.position.y, 0, Math.cos(head + PI) * S.size * (1.5 + Math.random() * 3) + (Math.random() - 0.5) * S.size * 2, Math.sin(head + PI) * S.size * (1.5 + Math.random() * 3) + (Math.random() - 0.5) * S.size * 2, (Math.random() - 0.5) * S.size, S.size * (24 + Math.random() * 30), 0.5 + Math.random() * 0.5, [1, 0.93, 0.6], [1, 0.42, 0.16], { glow: 1, grow: 0.4 }); if (k > 1.9 && !S.gone) { S.gone = 1; L.play('pop', 0.3, 0.7); } } else { S.gone = 0; if (st !== 'fly') fire.clear(); }

        // ---------- Fire, gas and noise ----------
        full.fire(on ? 1 : 0, 0, t); if (on && dt) { bits.jet(craft.at(-full.W.cm - 0.4, u), craft.a + PI, Math.random() < dt * 90 ? 2 : 1, { speed: dist * 0.075, r: dist * 1.15, life: 0.55 }); L.rig.shake = Math.max(L.rig.shake, 0.1); } if (on !== !!S.roar) { S.roar = on; L.loop('rocket', on ? 0.32 : 0, 1.1); if (on) L.play('ignition', 0.22, 1.4); }
        const want = st === 'back' || st === 'sea' ? 0 : clamp((p.glow || 0) * (hot ? 5.6 : 3.7), 0, 1.35); S.heat += (want - S.heat) * ease(want > S.heat ? 12 : 5, dt); const at = one ? pod.g.position : full.g.position, size = one ? S.size : craft.size; bi = film.i; bl = 0; bx = at.x; by = at.y; blaze.set(at.x, at.y, head, S.size || 0.1, pod.W.cm / pod.h, one && flying ? Math.min(1.1, S.heat) : 0, hot ? smooth(0.7, 1.2, S.heat) : 0, behind); shine.k = clamp(S.heat, 0, 1); shine.r = size * (hot ? 1450 : 1200) * (0.94 + 0.06 * Math.sin(t * 31)); if (one) bell.at(-pod.W.cm, shine.at); else shine.at.set(p.x, p.y, 0);
        if (S.heat > 0.35 && dt && one) for (let i = 0; i < 2; i++) { const a = head + PI + (Math.random() - 0.5) * 0.7, q = size * (2.4 + Math.random() * 3), s = (Math.random() - 0.5) * size; bits.put(at.x - Math.sin(head) * s, at.y + Math.cos(head) * s, (Math.random() - 0.5) * size * 0.6, Math.cos(a) * q, Math.sin(a) * q, (Math.random() - 0.5) * q * 0.4, size * (12 + Math.random() * 22), 0.3 + Math.random() * 0.4, [1, 0.95, 0.66], [1, 0.5, 0.2], { glow: 1, grow: 0.3 }); }
        if (S.heat > 0.03 || S.hiss) { S.hiss = S.heat > 0.03; L.loop('plasma', S.hiss ? 0.36 * Math.min(1, S.heat) : 0, hot ? 1.2 : 1); L.rig.shake = Math.max(L.rig.shake, S.heat * (hot ? 0.055 : 0.016) * dist * 0.25); } const blow = one && st === 'fly' && alt < 0.6 ? 0.22 * (1 - Math.min(1, S.heat)) : 0; if (blow || S.blow) { S.blow = blow > 0; L.loop('wind', blow, 0.9); }
        if (st === 'sea' && S.wet && S.t < 1.8 && dt && S.t > 0.35 && Math.random() < dt * 15) { const s = S.size, q = Math.random() * TAU; if (!S.tss) { S.tss = 1; L.play('puff', 0.5, 0.8); } puffs.spawn(at.x + Math.cos(q) * s * 0.62, at.y - s * 0.1 - Math.cos(q) * s * 0.18, Math.sin(q) * s * 0.62, Math.cos(q) * s * 0.4, s * (0.55 + Math.random() * 0.5), Math.sin(q) * s * 0.3, s * 0.06, 0.7 + Math.random() * 0.5, '#ffffff', { grow: 2.4, drag: 1.0 }); } if (st !== 'sea') S.tss = 0;

        // ---------- Lines and signs ----------
        if (st === 'aim') { const z = S.zone, m = z === 1 && Math.abs(miss()) < NEAR; if (z !== S.was) { if (on) { if (z === 1) { L.chime(880, 0.16, 1.4); L.play('hoop', 0.35); } else if (z > 1) L.play('tick', 0.7, 0.7); } S.was = z; } if (m !== S.wasIn) { if (m && on) L.chime(1320, 0.18, 1.6); S.wasIn = m; } way.color([AMBER, GREEN, CORAL, CORAL][z]); S.lit = m ? 1 : 0; } else S.lit = 0; S.glow = (S.glow || 0) + (S.lit - (S.glow || 0)) * ease(8, dt);
        way.goal = st === 'aim' || (st === 'fly' && !S.shed) ? 1 : st === 'fly' ? 0.55 : 0; way.update(dt); way.veil.goal = st === 'aim' && S.zone > 1 ? 1 : 0; way.b.alpha *= smooth(8, 22, dist) * 0.85; ring.alpha = (st === 'aim' && S.dv > 0.2) || flying ? 0.45 : 0.95; ring.alpha *= smooth(6, 20, dist); edge.alpha = 0.6 * smooth(4, 16, dist); haze.goal = 0.25 + 0.75 * smooth(5, 18, dist); const P = S.path, low = P && P.e > 0.0008 ? P.w : S.th - PI; haze.u.uDir.value.set(Math.cos(low), Math.sin(low)); haze.hit = st === 'aim' ? 1 : 0; haze.hot = st === 'aim' && S.zone === 1 ? 1 : 0;
        const plan = st === 'aim' && film.hit && S.zone === 1; mark.alpha += ((plan ? 1 : 0) - mark.alpha) * ease(10, dt); if (plan) { const s = dist * 0.027, a = film.th, c = Math.cos(a), q = Math.sin(a); mark.clear(); for (const [x, y] of MARK) mark.add(c * (RE + 0.03 + y * s) + q * x * s, q * (RE + 0.03 + y * s) - c * x * s, 0); mark.color(S.lit ? GREEN : CREAM); } goal.update(dt, t, S.glow, S.big); const cards = eye.aside && eye.s > 0.02;
        if (st === 'aim' && !cards && !(F && tall())) { const r = P.r(low), h = (r - RE) * 1000; L.tag('far', h > SPACE ? `${Math.round(h / 20) * 20} m up <small>above the air</small>` : h > 150 ? `${Math.round(h / 20) * 20} m up <small>in the air</small>` : S.zone === 3 ? 'Straight down!' : 'Too deep!', () => u.set(Math.cos(low) * r, Math.sin(low) * r, 0), { side: tall() ? 'l' : 'r', col: h > SPACE ? '#ffe0a8' : h > 150 ? '#a8f08e' : '#ffb3a1' }); } else L.untag('far');
        if (L.stepId === 'see' && L.st > 0.7) L.tag('air', 'the air', () => u.set(Math.cos(0.72) * (RE + 0.55 * SKY), Math.sin(0.72) * (RE + 0.55 * SKY), 0), { side: tall() ? 'b' : 'r', col: '#c4e8ff' }); else L.untag('air'); if (L.stepId === 'brake' && st === 'aim' && !S.dv && S.tries === 0 && goal.k > 0.8) L.tag('goal', 'Land here', () => u.set(Math.cos(goal.th) * (RE + goal.r * 2.6), Math.sin(goal.th) * (RE + goal.r * 2.6), 0), { side: 't', col: CREAM }); else L.untag('goal');

        // ---------- The camera: the whole Earth, then close to the capsule ----------
        S.close = !F && ((flying && film.hit && S.tau > film.air - 16 && st !== 'back') || (st === 'sea' && L.stepId !== 'answer')); eye.aside = F; const e = ease(1.7, dt); eye.az += ((S.close ? -5 : AZ) - eye.az) * e; /* never lower than ~1 km: below that the world is drawn with a tighter curve (bend.js) and the sea would sink away under the capsule */ eye.el += ((S.close ? Math.max(14, Math.asin(clamp((1.02 - dist * dist / 12) / dist, 0, 0.62)) / D) : EL) - eye.el) * e;
        eye.roll += ((S.close ? wrap(film.th - PI / 2) : 0) - eye.roll) * ease(1.9, dt); if (S.close) { S.zoom += ((p.small || st === 'sea' ? 0.54 : 1) - S.zoom) * ease(1.3, dt); const k = S.zoom, W = (tall() ? 1.15 : 1.8) * k, H = (tall() ? 1.35 : 0.95) * k, c = pod.g.visible ? pod.g.position : full.g.position, up = p.small || (st === 'sea' && S.t < 1.6) ? 0.72 : hot && one ? 0.66 : 0; const ox = W * 0.1, oy = H * (up * 0.8 - 0.05), cr = Math.cos(eye.roll), sr = Math.sin(eye.roll), X = c.x + ox * cr - oy * sr, Y = c.y + ox * sr + oy * cr, w2 = W * 0.95, h2 = H * (0.97 + up * 0.2); eye.show(X - w2, X + w2, Y - h2, Y + h2, dt, 2.6); } else { S.zoom = 1; const q = RC + 0.75, m = tall() ? 0.95 : 0; eye.show(-q - m, q + (F ? m : 0), -q, q + 0.35, dt, F ? 2.2 : 3); }
        if (!S.eye && L.G.g?.done) { S.eye = 1; eye.go(1.2); } puffs.step(dt); bits.update(dt); paper.update(dt);
      },
      dispose() { eye.free(); full.dispose(); pod.dispose(); old.dispose(); puffs.end(); },
    };
  },
};
