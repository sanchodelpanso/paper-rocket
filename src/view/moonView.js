// The Moon as a place: real ground from sim/moon.js, finer the closer you are, with crater shadows, small pits and rocks.
//
// MoonView is the ground: a group in metres in the game world, to put in any scene (it takes that scene's sun shadows).
// MoonStage draws it for the free camera. From far away the sky draws the Moon as a small disc (evalMoon in skySpace.js);
// closer than 30 km the ground is drawn over the finished picture with its own near and far planes, so there is no fight
// for depth with the Earth 50 km away. Both read the same map (MoonMap) and use the same light, so the change does not show.
//
// Tiles: a cube blown up to a sphere, each face a quadtree. A tile splits when the camera is nearer than SPLIT × its size
// and its four children are ready; a few are built each frame.
import * as THREE from 'three';
import { R, clamp, smooth } from '../sim/planet.js';
import { moonPos, space, sunDir } from '../sim/celestial.js';
import { RM, moonHeight, moonInWorld, moonTone } from '../sim/moon.js';
import { MAP_H, MAP_W, moonDots } from './moonMap.js';

const N = 32, SPLIT = 1.8, DEEP = 5;              // quads along a tile's side; finest level: ~2.5 m quads
const NEAR = 24000, FAR = 30000;                  // fades in between these distances from the Moon's centre
const ROCKS = 9;

// ---------- The map: height and brightness of the whole Moon, made by the workers at the end of the start (crew.js), or in small slices after it ----------
class MoonMap {
  constructor() {
    this.data = new Uint16Array(MAP_W * MAP_H * 2); this.at = 0; this.on = 0;
    const t = this.tex = new THREE.DataTexture(this.data, MAP_W, MAP_H, THREE.RGFormat, THREE.HalfFloatType);
    t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  }
  get done() { return this.at >= MAP_W * MAP_H; }
  // From the workers: a promise of its parts in order, or of nothing (then the game makes it itself).
  wait(parts) { this.waits = true; parts.then(P => { this.waits = false; if (!P || this.done) return; let o = 0; for (const p of P) { this.data.set(p, o); o += p.length; } this.at = MAP_W * MAP_H; this.tex.needsUpdate = true; }); }
  step(ms) {
    if (this.done || this.waits) return; const end = performance.now() + ms;
    while (!this.done) {
      moonDots(this.at, this.at + 64, this.data.subarray(this.at * 2)); this.at += 64;
      if (performance.now() > end) break;
    }
    if (this.done) this.tex.needsUpdate = true;
  }
}

// ---------- Tiles ----------
const FACES = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
const WARP = Math.PI / 4;
function dirOn(f, a, b) {   // a, b: −1..1 across the face
  const [n, u, v] = FACES[f], s = Math.tan(a * WARP), t = Math.tan(b * WARP), x = n[0] + u[0] * s + v[0] * t, y = n[1] + u[1] * s + v[1] * t, z = n[2] + u[2] * s + v[2] * t, l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}
const V = N + 1, SKIRT = V * V, ROCK0 = SKIRT + 4 * V, ICO = new THREE.IcosahedronGeometry(1, 0);
const BALL = (() => { const p = ICO.getAttribute('position'), v = [], idx = [], seen = new Map(); for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)], k = q.map(x => x.toFixed(3)).join(); if (!seen.has(k)) { seen.set(k, v.length); v.push(q); } idx.push(seen.get(k)); } return { v, idx }; })();
const rim = k => { const s = (k / V) | 0, i = k % V; return s === 0 ? i : s === 1 ? i * V + N : s === 2 ? N * V + (N - i) : (N - i) * V; };   // the edge vertices, once round
function indexOf(rocks) {
  const a = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * V + i, q = p + 1, r = p + V, s = r + 1; (i + j) & 1 ? a.push(p, q, r, q, s, r) : a.push(p, q, s, p, s, r); }
  for (let s = 0; s < 4; s++) for (let i = 0; i < N; i++) { const k = s * V + i, p = rim(k), q = rim(k + 1), P = SKIRT + k, Q = P + 1; a.push(p, P, q, q, P, Q); }
  if (rocks) for (let r = 0; r < ROCKS; r++) for (const i of BALL.idx) a.push(ROCK0 + r * BALL.v.length + i);
  return new THREE.BufferAttribute(new Uint16Array(a), 1);
}
const INDEX = [indexOf(false), indexOf(true)];
const rnd = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

class Node {
  constructor(f, level, x, y) {
    this.f = f; this.level = level; this.x = x; this.y = y; this.w = 2 / (1 << level); this.size = RM * Math.PI / 2 / (1 << level); this.kids = null; this.mesh = null; this.used = 0;
    this.dir = dirOn(f, -1 + (x + 0.5) * this.w, -1 + (y + 0.5) * this.w); this.centre = this.dir.map(v => v * RM); this.half = this.size * 0.75 / RM;
  }
  split() { return this.kids ||= [0, 1, 2, 3].map(k => new Node(this.f, this.level + 1, this.x * 2 + (k & 1), this.y * 2 + (k >> 1))); }
  build(mat) {
    const rocky = this.level === DEEP, W = N + 3, P = new Float64Array(W * W * 3), n = ROCK0 + (rocky ? ROCKS * BALL.v.length : 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tone = new Float32Array(n);
    const least = this.size / N * 1.2, a0 = -1 + this.x * this.w, b0 = -1 + this.y * this.w, at = (i, j) => dirOn(this.f, a0 + i / N * this.w, b0 + j / N * this.w);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {   // one row more on each side, for the normals
      const d = at(i - 1, j - 1), h = RM + moonHeight(d), o = (j * W + i) * 3; P[o] = d[0] * h; P[o + 1] = d[1] * h; P[o + 2] = d[2] * h;
      if (i && j && i <= V && j <= V) tone[(j - 1) * V + i - 1] = moonTone(d, least);
    }
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const c = ((j + 1) * W + i + 1) * 3, l = c - 3, r = c + 3, u = c - W * 3, v = c + W * 3, o = (j * V + i) * 3;
      const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[v] - P[u], by = P[v + 1] - P[u + 1], bz = P[v + 2] - P[u + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, k = 1 / Math.hypot(nx, ny, nz);
      for (let e = 0; e < 3; e++) pos[o + e] = P[c + e]; nor[o] = nx * k; nor[o + 1] = ny * k; nor[o + 2] = nz * k;
    }
    const drop = 1 - (this.size * 0.035 + 1) / RM;   // a skirt hides the cracks between levels
    for (let k = 0; k < 4 * V; k++) { const s = rim(k), o = SKIRT + k; for (let e = 0; e < 3; e++) { pos[o * 3 + e] = pos[s * 3 + e] * drop; nor[o * 3 + e] = nor[s * 3 + e]; } tone[o] = tone[s]; }
    if (rocky) {
      const q = rnd(this.f * 7919 + this.x * 104729 + this.y * 1299709 + 5), m = BALL.v.length;
      for (let r = 0; r < ROCKS; r++) {
        const d = at(q() * N, q() * N), h = RM + moonHeight(d), s = 0.16 + 1.5 * Math.pow(q(), 5), sx = 0.8 + q() * 0.6, sy = 0.6 + q() * 0.5, sz = 0.8 + q() * 0.6, tn = moonTone(d, least) * (0.82 + q() * 0.3);
        BALL.v.forEach((v, i) => { const o = ROCK0 + r * m + i, z = 0.78 + q() * 0.4, up = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; pos[o * 3] = d[0] * h + v[0] * s * sx * z; pos[o * 3 + 1] = d[1] * h + v[1] * s * sy * z; pos[o * 3 + 2] = d[2] * h + v[2] * s * sz * z; nor[o * 3] = v[0]; nor[o * 3 + 1] = v[1]; nor[o * 3 + 2] = v[2]; tone[o] = tn * (up < -0.1 ? 0.6 : 1); });
      }
    }
    const g = new THREE.BufferGeometry(); g.setIndex(INDEX[+rocky]); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('tone', new THREE.BufferAttribute(tone, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...this.centre), this.size * 0.8 + 45); this.mesh = new THREE.Mesh(g, mat); this.mesh.visible = false; this.mesh.matrixAutoUpdate = false; return this.mesh;
  }
}

// ---------- Paint and light. Everything is worked out in the Moon's own axes ----------
const VERT = /* glsl */`
  #include <common>
  #include <shadowmap_pars_vertex>
  attribute float tone; varying vec3 vP, vN, vV; varying float vTone;
  void main() {
    vP = position; vN = normal; vTone = tone; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vV = mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
    vec3 transformedNormal = normalMatrix * normal; vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    #include <shadowmap_vertex>
  }`;
const FRAG = /* glsl */`
  #include <common>
  #include <packing>
  uniform bool receiveShadow;
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform sampler2D uMap; uniform float uMapOn, uFade, uNear, uPhase, uFacet, uPits; uniform vec3 uSun, uEarth; uniform mat3 uToMoon;
  varying vec3 vP, vN, vV; varying float vTone;
  const float RM = ${RM.toFixed(1)};
  vec3 hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  vec2 chart(vec3 d) { return texture2D(uMap, vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5)).rg; }   // height, brightness
  float ground(vec3 q) { return chart(normalize(q)).r; }
  // Does the land stand between this place (h: its height) and the sun? Steps along the ray over the map; soft: how blurred.
  float sunOver(vec3 p, float h, float soft) {
    float k = 1.0, t = 8.0; p = normalize(p) * (RM + h);
    for (int i = 0; i < 14; i++) { vec3 q = p + uSun * t; k = min(k, (length(q) - RM - ground(q) + 0.6) / (t * 0.05 + soft) + 0.35); t *= 1.32; }
    return smoothstep(0.0, 1.0, k);
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 a, b;
    a = vec4(hash3(i).x, hash3(i + vec3(1, 0, 0)).x, hash3(i + vec3(0, 1, 0)).x, hash3(i + vec3(1, 1, 0)).x); b = vec4(hash3(i + vec3(0, 0, 1)).x, hash3(i + vec3(1, 0, 1)).x, hash3(i + vec3(0, 1, 1)).x, hash3(i + vec3(1, 1, 1)).x);
    a = mix(a, b, f.z); a.xy = mix(a.xz, a.yw, f.x); return mix(a.x, a.y, f.y);
  }
  // Small craters that the ground's grid is too coarse for: the slope of round bowls with a raised rim, in cells.
  vec3 pits(vec3 p, float cell, inout float tone) {
    vec3 q = p / cell, b = floor(q - 0.5), g = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      vec3 c = b + vec3(float(i & 1), float((i >> 1) & 1), float(i >> 2)), h = hash3(c + 91.0); if (h.x > 0.62) continue;
      vec3 d = q - c - 0.5 - (h.yzx - 0.5) * 0.3; float r = 0.1 + 0.26 * h.z * h.z, l = length(d), x = l / r; if (x > 1.5) continue;
      float s = x < 0.95 ? 0.85 * x * smoothstep(1.0, 0.75, x) : -0.32 * (1.0 - smoothstep(1.0, 1.5, x)); g += d / max(l, 1e-4) * s; tone += 0.022 * (1.0 - smoothstep(1.0, 1.5, x)) - 0.045 * (1.0 - smoothstep(0.55, 0.98, x));
    }
    return g;
  }
  void main() {
    float dist = length(vV), tone = vTone; vec3 D = normalize(vP), Ns = normalize(vN), Nf = normalize(uToMoon * cross(dFdx(vV), dFdy(vV)));
    // Far off the tiles are coarser than the map (~10 m a texel): there the slopes and the brightness come from the map.
    float far = uMapOn * smoothstep(380.0, 680.0, dist), h = length(vP) - RM; vec2 m = chart(D);
    if (far > 0.0) {
      vec3 e = normalize(cross(vec3(0.0, 1.0, 0.0), D) + vec3(1e-5)), n = cross(D, e); float s = max(10.0, dist * 0.0012);
      vec3 Nm = normalize(D - (e * (ground(D * RM + e * s) - ground(D * RM - e * s)) + n * (ground(D * RM + n * s) - ground(D * RM - n * s))) * (0.5 / s) * 1.25);
      Ns = normalize(mix(Ns, Nm, far)); tone = mix(tone, m.g, far);
    }
    h = mix(max(h, m.r), m.r, far);
    vec3 N = normalize(mix(Ns, Nf, uFacet * (1.0 - far) * smoothstep(0.2, 0.5, dot(Ns, Nf))));   // not on the skirts
    float c0 = uPits * (1.0 - smoothstep(500.0, 1500.0, dist)), t0 = 0.0, c1 = uPits * (1.0 - smoothstep(120.0, 420.0, dist)), c2 = uPits * (1.0 - smoothstep(18.0, 80.0, dist)); vec3 g = vec3(0.0); float t1 = 0.0, t2 = 0.0;
    if (c0 > 0.0) g += pits(vP + 31.0, 47.0, t0) * c0 * 0.9;
    if (c1 > 0.0) g += pits(vP, 13.0, t1) * c1; if (c2 > 0.0) g += pits(vP + 7.0, 3.1, t2) * c2 * 0.8;
    N = normalize(N - (g - N * dot(g, N))); tone += t0 * c0 + t1 * c1 + t2 * c2;
    float q0 = 1.0 - smoothstep(900.0, 2600.0, dist); if (q0 > 0.0) tone *= 1.0 + q0 * ((noise(vP / 43.0) - 0.5) * 0.16 + (noise(vP / 11.0) - 0.5) * 0.12 * c1);
    if (c2 > 0.0) tone *= 1.0 + ((noise(vP * 0.7) - 0.5) * 0.14 + (noise(vP * 4.0) - 0.5) * 0.12 * (1.0 - smoothstep(4.0, 22.0, dist))) * c2;
    // The same light as the disc in the sky: sun, the Earth's shadow (a lunar eclipse turns it copper), Earthshine.
    float ndl = dot(N, uSun), high = dot(D, uSun), lit = smoothstep(-0.03, 0.08, ndl) * mix(0.35, 1.0, clamp(ndl, 0.0, 1.0)) * smoothstep(-0.10, 0.0, high);
    if (lit > 0.0 && uMapOn > 0.0) lit *= mix(1.0, sunOver(vP, h, 0.8 + dist * 0.0009), uMapOn);
    lit *= getShadowMask();   // of the scene's own things: a ship, a flag
    vec3 E = vP - uEarth; float along = dot(E, uSun), perp = length(E - uSun * along), shadow = along < 0.0 ? 1.0 - smoothstep(${(R * 0.8).toFixed(1)}, ${(R * 1.12).toFixed(1)}, perp) : 0.0;
    vec3 sunL = mix(vec3(1.0), vec3(0.16, 0.055, 0.03), shadow); float shine = max(dot(N, normalize(-E)), 0.0) * uPhase;
    // Close by the eye gets used to the dark: light bounced off the sunny ground fills the shadows, Earthshine shows more.
    float day = smoothstep(-0.12, 0.25, high) * (1.0 - 0.8 * shadow);
    vec3 fill = uNear * (vec3(0.125, 0.119, 0.120) * day * (0.75 + 0.25 * dot(N, D)) + vec3(0.30, 0.42, 0.62) * (shine * 0.20 + 0.022));
    vec3 col = tone * (vec3(1.05, 1.0, 0.94) * lit * sunL * 1.35 + vec3(0.30, 0.42, 0.62) * shine * 0.07 + fill) * (1.0 - 0.24 * uNear * day);
    gl_FragColor = vec4(col, uFade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export const moonLook = { uFacet: { value: 0.5 }, uPits: { value: 0.75 } };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class MoonView {
  constructor() {
    this.map = new MoonMap(); this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.group.matrixWorldAutoUpdate = false; this.roots = null; this.frame = 0; this.count = 0; this.eye = [0, 0, 0]; this.away = 1e9; this.M = null;
    this.u = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uMap: { value: this.map.tex }, uMapOn: { value: 0 }, uFade: { value: 1 }, uNear: { value: 0 }, uPhase: { value: 0 }, uSun: { value: new THREE.Vector3() }, uEarth: { value: new THREE.Vector3() }, uToMoon: { value: new THREE.Matrix3() }, ...moonLook };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, lights: true });
  }
  // The map is made a little every frame, ms at a time.
  prepare(dt, ms = 1.2) { const M = this.map; if (!M.done) M.step(ms); else if (M.on < 1) this.u.uMapOn.value = M.on = Math.min(1, M.on + dt); }
  // World point or direction → the Moon's own axes.
  own(v) { const W = this.M; return [dot(v, W.x), dot(v, W.y), dot(v, W.z)]; }
  // Place the Moon for space time t (s) and show the tiles this camera needs. sun: direction to the sun in the world.
  update(t, camera, sun, ms = 6) {
    const W = this.M = moonInWorld(t), p = camera.position, u = this.u; this.frame++;
    const eye = this.eye = this.own([p.x - W.p[0], p.y - W.p[1], p.z - W.p[2]]), away = this.away = Math.hypot(...eye), d = eye.map(v => v / away), e = this.own(W.p.map(v => -v)), s = this.own(sun);
    this.up = away - RM - moonHeight(d);
    const m = this.group.matrix.set(W.x[0], W.y[0], W.z[0], W.p[0], W.x[1], W.y[1], W.z[1], W.p[1], W.x[2], W.y[2], W.z[2], W.p[2], 0, 0, 0, 1); this.group.matrixWorld.copy(m);
    u.uSun.value.set(...s); u.uEarth.value.set(...e); u.uPhase.value = 0.5 - 0.5 * dot(s, e) / Math.hypot(...e); u.uNear.value = 1 - smooth(300, 5000, this.up);
    camera.updateMatrixWorld(); MV.multiplyMatrices(camera.matrixWorldInverse, m); u.uToMoon.value.setFromMatrix4(MV).transpose();

    if (!this.roots) { this.roots = FACES.map((_, f) => new Node(f, 0, 0, 0)); for (const r of this.roots) this.add(r); }
    for (const c of this.group.children) c.visible = false;
    const wait = [], horizon = Math.acos(clamp(RM / Math.max(away, RM), 0, 1)) + 0.2;
    const show = n => {
      n.used = this.frame; if (Math.acos(clamp(dot(n.dir, d), -1, 1)) > horizon + n.half) return;
      const far = Math.hypot(eye[0] - n.centre[0], eye[1] - n.centre[1], eye[2] - n.centre[2]);
      if (n.level < DEEP && far < n.size * SPLIT) { const k = n.split(); let ok = true; for (const x of k) if (!x.mesh) { ok = false; x.used = this.frame; wait.push([far / n.size + n.level * 0.4, x]); } if (ok) { for (const x of k) show(x); return; } }
      n.mesh.visible = true;
    };
    for (const r of this.roots) show(r);
    this.waiting = wait.length;
    if (wait.length) { wait.sort((a, b) => a[0] - b[0]); const end = performance.now() + ms; for (const [, n] of wait) { this.add(n); if (performance.now() > end) break; } }
    if (this.frame % 120 === 0) for (const r of this.roots) this.prune(r);
  }
  add(n) { if (n.mesh) return; const m = n.build(this.mat); m.matrixWorldAutoUpdate = false; m.matrixWorld = this.group.matrixWorld; m.receiveShadow = true; this.group.add(m); this.count++; }
  prune(n) {   // forget tiles not looked at for a while
    if (!n.kids) return; for (const k of n.kids) this.prune(k);
    if (n.kids.every(k => !k.kids && k.used < this.frame - 600)) { for (const k of n.kids) if (k.mesh) { this.group.remove(k.mesh); k.mesh.geometry.dispose(); this.count--; } n.kids = null; }
  }
  // Height of the drawn ground above RM, in metres, at a unit direction in the Moon's axes: the finest tiles' own triangle
  // there (they are drawn within ~140 m of the camera). Between grid points it is a little off moonHeight.
  ground(d) {
    const x = Math.abs(d[0]), y = Math.abs(d[1]), z = Math.abs(d[2]), f = x >= y && x >= z ? (d[0] > 0 ? 0 : 1) : y >= z ? (d[1] > 0 ? 2 : 3) : d[2] > 0 ? 4 : 5, [n, u, v] = FACES[f], k = dot(d, n), G = N << DEEP;
    const a = clamp((Math.atan(dot(d, u) / k) / WARP + 1) / 2 * G, 0, G - 1e-6), b = clamp((Math.atan(dot(d, v) / k) / WARP + 1) / 2 * G, 0, G - 1e-6), i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j;
    const at = (p, q) => { const c = dirOn(f, -1 + 2 * p / G, -1 + 2 * q / G), h = RM + moonHeight(c); return [c[0] * h, c[1] * h, c[2] * h]; }, A = at(i, j), B = at(i + 1, j), C = at(i, j + 1), D = at(i + 1, j + 1);
    const [P, Q, S] = (i + j) & 1 ? (s + t < 1 ? [A, B, C] : [B, D, C]) : (s > t ? [A, B, D] : [A, D, C]);   // as indexOf cuts them
    const e = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], g = [S[0] - P[0], S[1] - P[1], S[2] - P[2]], w = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    return dot(P, w) / dot(d, w) - RM;
  }
}
const MV = new THREE.Matrix4();

// The Moon for the free camera, over the sky's picture.
export class MoonStage {
  constructor(sky, view = new MoonView()) {
    this.view = view; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(); this.on = false; this.eager = false;   // eager: make the map faster (exploring)
    const s = sky.compMat.uniforms; this.disc = s.u_moonRadius; this.discMap = s.u_moonMapOn; s.u_moonMap.value = view.map.tex;
  }
  // Each frame after sky.update (the clock stands).
  update(camera, dt) {
    const v = this.view, p = camera.position, m = moonPos(space.t), away = Math.hypot(p.x - m[0], p.y - m[1], p.z - m[2]), fade = 1 - smooth(NEAR, FAR, away);
    v.prepare(dt, this.eager ? 5 : 1.2); this.discMap.value = v.map.on; this.on = fade > 0; this.disc.value = fade >= 1 ? RM - 60 : RM;   // once the ground covers it, the sky's disc hides under it
    if (!this.on) return;
    const c = this.cam; c.position.copy(p); c.quaternion.copy(camera.quaternion); c.updateMatrixWorld(true);
    v.update(space.t, c, sunDir(space.t)); v.u.uFade.value = fade;
    c.fov = camera.fov; c.aspect = camera.aspect; c.near = clamp(v.up * 0.12, 0.15, 400); c.far = away + RM * 1.2; c.updateProjectionMatrix();
    if (v.group.parent !== this.scene) this.scene.add(v.group);
  }
  // Nothing has to hide it: from within 30 km of the Moon the Earth cannot stand between.
  draw(renderer) {
    if (!this.on) return; const a = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(null); renderer.clearDepth(); renderer.render(this.scene, this.cam); renderer.autoClear = a;
  }
}
