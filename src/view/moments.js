// Moments: what happens when the plane meets something. A splash, a touchdown, a crash, a hoop. Each is a short score of a few beats ("0 s the crown leaps, 0.12 s the bow wave,
// 0.42 s the jet"), played with a few kinds of toy pieces. Every piece's whole flight is worked out on the graphics chip from where it began, so a moment looks the same at 30 and
// at 144 pictures a second, costs three draw calls, and nothing is moved by hand. (How to stage them, many small layers, each with its own start and its own way to die, was learned
// from pixelfx, github.com/patch-gg/pixelfx; the code is our own.)
//   splash(at, v, k)  touchdown(at, v, descent, ground)  crash(at, v, ground, colours)  apart(at, v, colours)  hoop(at, along, radius, v, k)  dust(at, v, ground)
//   skim(dt, p, v, ground, agl)  low over water, sand or snow · drench(at, v)  through a waterfall's spray · fling(part, v)  a part that flies off, bounces and stays lying
//   settle(kind, v) / pose(group)  what becomes of the drawn plane: 'water' bobs, 'ground' slews round and smokes, 'slide' slides, 'fall' tumbles down and then hits
//   at: THREE.Vector3 in the world, v: the plane's speed (m/s), k: how big (1 = the racer), ground: what groundOf() says.
// Look at them one by one: node tools/moments.mjs (a strip of pictures of each, in both looks).
import * as THREE from 'three';
import { R, WATER, heightDir, biome, inlandDir } from '../sim/planet.js';
import { meshHeightDir } from '../sim/tiles.js';
import { rng, puffBall } from './toy.js';
import { dayLift } from './waterfalls.js';

const G = 9.8, clock = { value: 0 }, V = new THREE.Vector3(), UP = new THREE.Vector3(), E = new THREE.Vector3(), N = new THREE.Vector3(), C = new THREE.Color(), r = rng(411);
const rnd = (a, b) => a + (b - a) * r(), pick = l => l[Math.floor(r() * l.length)];

// What lies under a place: its kind and the colours that fly up from it (dust, clods).
const GROUND = {
  water: ['#eef8ff', '#cfeaf6'], snow: ['#ffffff', '#dbeaf6'], sand: ['#f0dfb4', '#d9bf86'], rock: ['#cbc5ba', '#8d8880'], earth: ['#d9c79c', '#8a6c43'], grass: ['#ebe2c4', '#6f8f3c'],
};
export function groundOf(p) {
  const d = V.copy(p).normalize(), h = heightDir(d.x, d.y, d.z); if (h < WATER) return 'water'; const b = biome(d.x, d.y, d.z, h, 0);
  return b === 'lake' ? 'water' : b === 'snow' || b === 'ice' ? 'snow' : b === 'beach' || b === 'desert' ? 'sand' : b === 'rock' ? 'rock' : b === 'steppe' ? 'earth' : 'grass';
}

// ---- The pieces: one instanced mesh per shape. A piece starts at aFrom with aVel, slows down in the air (drag), falls, spins, stretches along its way and changes colour.
const VARS = 'attribute vec3 aFrom, aVel; attribute vec4 aTime, aBody, aHot, aCool; varying vec4 vTone;';
const FLY = /* glsl */`
  { float T = uT - aTime.x, p = T / aTime.y; vTone = vec4(0.0);
    if (T < 0.0 || p >= 1.0) transformed = vec3(0.0);
    else {
      // aTime: start, life, drag, pull · aBody: size, growth, stretch, spin · aHot, aCool: colours; aHot.a glow, aCool.a when it has cooled (share of its life)
      vec3 up = normalize(aFrom); float k = max(aTime.z, 0.001), e = 1.0 - exp(-k * T); vec3 fall = -up * aTime.w / k;
      vec3 at = aFrom + fall * T + (aVel - fall) * e / k, v = fall + (aVel - fall) * (1.0 - e); float sp = length(v);
      float s = aBody.x * smoothstep(0.0, 0.05 + 0.05 * aTime.y, T + 0.02) * mix(1.0, aBody.y, 1.0 - exp(-3.0 * p)) * sqrt(max(0.0, 1.0 - smoothstep(0.55, 1.0, p)));
      float a = aBody.w * T + aBody.w * 3.7, c = cos(a), d = sin(a); vec3 l = position; l.xy = mat2(c, d, -d, c) * l.xy; l.yz = mat2(c, d, -d, c) * l.yz;
      vec3 n = v / max(sp, 0.01); l += n * dot(l, n) * min(sp * aBody.z, 5.0);
      transformed = at + l * s; vTone = vec4(mix(aHot.rgb, aCool.rgb, smoothstep(0.0, max(aCool.a, 0.01), p)), aHot.a * (1.0 - smoothstep(0.0, max(aCool.a, 0.01), p)));
    } }`;
class Pieces {
  constructor(scene, shape, max, ink, soft) {
    this.max = max; this.at = 0; this.end = 0; this.lo = max; this.hi = -1; const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = shape.index; for (const k of ['position', 'normal']) g.setAttribute(k, shape.attributes[k]);
    this.A = {}; for (const [k, n] of [['aFrom', 3], ['aVel', 3], ['aTime', 4], ['aBody', 4], ['aHot', 4], ['aCool', 4]]) { const a = this.A[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } this.A.aTime.array.fill(-1e3);
    const m = new THREE.MeshLambertMaterial(soft ? { transparent: true, depthWrite: false } : {}); m.userData.ink = ink; m.customProgramCacheKey = () => 'moments' + (soft ? '-soft' : '');
    m.onBeforeCompile = sh => {
      sh.uniforms.uT = clock; sh.uniforms.uDay = dayLift; sh.vertexShader = VARS + '\nuniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (soft ? FLY.replace('sqrt(max(0.0, 1.0 - smoothstep(0.55, 1.0, p)))', '1.0').replace('aHot.a * (1.0 - smoothstep(0.0, max(aCool.a, 0.01), p))', 'smoothstep(0.0, 0.10, p) * pow(1.0 - p, 1.4)') : FLY));
      sh.fragmentShader = 'uniform float uDay; varying vec4 vTone;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vTone.rgb;' + (soft ? 'diffuseColor.a = 0.42 * vTone.a * smoothstep(0.05, 0.95, dot(normalize(vNormal), normalize(vViewPosition)));' : ''))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vTone.rgb * (0.42 * uDay' + (soft ? '' : ' + 1.4 * vTone.a') + ');');
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.receiveShadow = !soft; this.mesh.renderOrder = soft ? 4 : 0; scene.add(this.mesh);
  }
  // o: { life, size, drag, pull (m/s²), grow, stretch (per m/s), spin, hot, cool, glow, turn (when the colour has changed), wait (s) }
  add(p, v, o) {
    const i = this.at, A = this.A, t = clock.value + (o.wait || 0); this.at = (i + 1) % this.max; this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); this.end = Math.max(this.end, t + o.life);
    A.aFrom.setXYZ(i, p.x, p.y, p.z); A.aVel.setXYZ(i, v.x, v.y, v.z); A.aTime.setXYZW(i, t, o.life, o.drag ?? 0.6, o.pull ?? G); A.aBody.setXYZW(i, o.size, o.grow ?? 1, o.stretch ?? 0, o.spin ?? 0);
    C.set(o.hot); A.aHot.setXYZW(i, C.r, C.g, C.b, o.glow ?? 0); C.set(o.cool ?? o.hot); A.aCool.setXYZW(i, C.r, C.g, C.b, o.turn ?? 1);
  }
  step() {
    this.mesh.visible = clock.value < this.end; if (this.hi < 0) return;
    for (const k in this.A) { const a = this.A[k]; a.clearUpdateRanges(); a.addUpdateRange(this.lo * a.itemSize, (this.hi - this.lo + 1) * a.itemSize); a.needsUpdate = true; } this.lo = this.max; this.hi = -1;
  }
}

// ---- Shells: a sheet of water that leaps up in a crown, foam that spreads, a hoop of light. One mesh each, drawn while it lives. aAt: angle, height (0 … 1).
const SHELL = {
  // The crown: leaps up, leans outward, tears into fingers from the top down and falls back.
  crown: { verts: /* glsl */`
      float up = uP * (1.0 - 0.0 * h), rise = sin(min(1.0, pow(up, 0.55) * 1.02) * 3.14159), fin = 0.30 + 0.50 * sNoise(vec2(ang * 9.0 / 6.28318, 3.0 + uSeed), 9.0) + 1.25 * h * pow(sNoise(vec2(ang * 23.0 / 6.28318, uSeed), 23.0), 2.2);
      float rad = mix(0.55, 1.0, pow(up, 0.5)) + h * h * (0.25 + 0.55 * up); vec3 l = vec3(cos(ang) * rad, h * rise * fin * 1.25, sin(ang) * rad); vA = ang; vH = h;`,
    frag: /* glsl */`
      float n = sNoise(vec2(vA * 17.0 / 6.28318, vH * 4.0 - uP * 2.0 + uSeed), 17.0), f = sNoise(vec2(vA * 41.0 / 6.28318, vH * 7.0 - uP * 5.0), 41.0), hole = 0.46 + 0.54 * smoothstep(0.05, 0.60, uP);
      if (n * 0.45 + f * 0.55 < hole * (0.20 + 0.85 * vH) - 0.02) discard; diffuseColor.rgb = mix(uTone, vec3(0.97, 0.99, 1.0), smoothstep(0.25, 0.62, vH * 0.55 + n * 0.5 + f * 0.2));` },
  // Rings and lace on the water.
  foam: { verts: 'vec3 l = vec3(cos(ang), 0.0, sin(ang)) * h * (0.35 + 0.65 * (1.0 - exp(-3.2 * uP))) * 1.05; vA = ang; vH = h;',
    frag: /* glsl */`
      vec2 q = vec2(cos(vA), sin(vA)) * vH * 7.0; float n = sNoise(q + uSeed, 997.0) * 0.6 + sNoise(q * 2.3 + 5.0, 997.0) * 0.4, ring = sin((vH * 3.6 - uP * 2.2) * 6.28318 + (n - 0.5) * 2.4);
      float lace = smoothstep(0.10, 0.03, abs(n - 0.5)) , solid = smoothstep(0.75 - 0.75 * uP, 0.2 - 0.5 * uP, vH + (n - 0.5) * 0.6), k = max(max(solid, lace * smoothstep(1.0, 0.75, vH)), smoothstep(0.72, 0.9, ring) * smoothstep(1.0, 0.8, vH) * step(0.2, vH));
      if (k < 0.15 + 0.85 * smoothstep(0.45, 1.0, uP + 0.25 * (n - 0.5)) || vH > 0.99) discard; diffuseColor.rgb = mix(uTone, vec3(0.97, 0.99, 1.0), 0.6 + 0.4 * n);` },
  // One thin ring that runs outward over the water and breaks up.
  ripple: { verts: 'vec3 l = vec3(cos(ang), 0.0, sin(ang)) * (0.12 + 0.88 * (1.0 - pow(1.0 - uP, 1.8)) + (h - 0.5) * 0.10 * (1.0 - uP)); vA = ang; vH = h;',
    frag: 'float n = sNoise(vec2(vA * 19.0 / 6.28318, uSeed), 19.0); if (n - 0.6 * uP * abs(vH * 2.0 - 1.0) < uP * 1.05 - 0.15) discard; diffuseColor.rgb = mix(uTone, vec3(0.97, 0.99, 1.0), 0.65);' },
  // A hoop of light that opens and frays.
  halo: { verts: 'float out1 = 1.0 - pow(1.0 - uP, 2.4), wide = (0.15 * (1.0 - uP) + 0.03) * (0.25 + 1.1 * sNoise(vec2(ang * 11.0 / 6.28318 + uP * 0.8, uSeed), 11.0)); vec3 l = vec3(cos(ang), 0.0, sin(ang)) * (1.0 + 0.62 * out1 + (h - 0.5) * wide); vA = ang; vH = h;',
    frag: 'float n = sNoise(vec2(vA * 23.0 / 6.28318 + uP * 1.5, uSeed), 23.0) * 0.75 + 0.25 * sNoise(vec2(vA * 71.0 / 6.28318, uSeed + 4.0), 71.0); if (n - 0.75 * uP * abs(vH * 2.0 - 1.0) < uP * 0.95) discard; diffuseColor.rgb = mix(uTone, vec3(1.0, 0.98, 0.90), smoothstep(0.35, 0.0, uP) * 0.8);' },
};
const HASH = /* glsl */`uniform float uP, uSeed; uniform vec3 uTone; varying float vA, vH;
  float sHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float sNoise(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = mod(i.x, per), b = mod(i.x + 1.0, per); return mix(mix(sHash(vec2(a, i.y)), sHash(vec2(b, i.y)), f.x), mix(sHash(vec2(a, i.y + 1.0)), sHash(vec2(b, i.y + 1.0)), f.x), f.y); }
`;
const ROUND = 72, HIGH = 9; let grid = null;
function shellGrid() {
  if (grid) return grid; const at = [], idx = [], pos = [], nor = []; for (let j = 0; j <= HIGH; j++) for (let i = 0; i <= ROUND; i++) { const a = i / ROUND * Math.PI * 2; at.push(a, j / HIGH); pos.push(Math.cos(a), j / HIGH, Math.sin(a)); nor.push(Math.cos(a) * 0.5, 0.87, Math.sin(a) * 0.5); if (i && j) { const b = j * (ROUND + 1) + i, c = b - ROUND - 1; idx.push(c - 1, b - 1, c, c, b - 1, b); } }
  grid = new THREE.BufferGeometry(); grid.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); grid.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); grid.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 2)); grid.setIndex(idx); return grid;
}
class Shell {
  constructor(scene, kind) {
    const u = this.u = { uP: { value: 0 }, uSeed: { value: 0 }, uTone: { value: new THREE.Color() }, uDay: dayLift }, S = SHELL[kind], m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.userData.ink = { crown: 0.4, foam: 0.35, ripple: 0, halo: 0 }[kind]; this.kind = kind; this.t = 1e9; this.life = 0;
    m.customProgramCacheKey = () => 'moment-' + kind;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u); sh.vertexShader = 'attribute vec2 aAt;\n' + HASH + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float ang = aAt.x, h = aAt.y; ${S.verts} transformed = l; }`);
      sh.fragmentShader = 'uniform float uDay;\n' + HASH + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{ ${S.frag} }`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${kind === 'halo' ? '1.2' : '0.45 * uDay'};`);
    };
    this.mesh = new THREE.Mesh(shellGrid(), m); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
  }
  play(at, up, size, life, tone, { wait = 0, v = null, long = null, stretch = 1, tall = 1 } = {}) {
    this.t = -wait; this.life = life; this.v = v; this.mesh.position.copy(at); this.u.uSeed.value = Math.floor(r() * 90); this.u.uTone.value.set(tone); const X = E.copy(long || V.set(0.31, 0.2, 0.93)); X.addScaledVector(up, -X.dot(up)).normalize(); N.crossVectors(X, up);
    this.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, up, N)); this.mesh.scale.set(size * stretch, size * tall, size);
  }
  step(dt) { if (this.t > this.life) { this.mesh.visible = false; return; } this.t += dt; const on = this.t >= 0 && this.t <= this.life; this.mesh.visible = on; if (!on) return; this.u.uP.value = this.t / this.life; if (this.v) this.mesh.position.addScaledVector(this.v, dt * Math.exp(-3 * this.t)); }
}

export class Moments {
  constructor(scene) {
    const ball = puffBall(1, 6, rng(12), { detail: 1, spread: 0.7 }), bit = new THREE.IcosahedronGeometry(1, 0), chip = new THREE.BoxGeometry(2, 0.35, 1.1);
    this.bits = new Pieces(scene, bit, 420, 0.12); this.chips = new Pieces(scene, chip, 220, 0.45); this.balls = new Pieces(scene, ball, 170, 0.22); this.soft = new Pieces(scene, ball, 110, 0, true); this.pieces = [this.bits, this.chips, this.balls, this.soft];
    this.shells = { crown: [0, 1, 2].map(() => new Shell(scene, 'crown')), foam: [0, 1, 2].map(() => new Shell(scene, 'foam')), halo: [0, 1, 2].map(() => new Shell(scene, 'halo')), ripple: [0, 1, 2, 3, 4, 5].map(() => new Shell(scene, 'ripple')) }; this.scene = scene; this.loose = []; this.scars = []; this.skims = 0; this.turn = 0; this.hold = 0; this.wreck = null; this.owed = 0;
  }
  shell(kind, ...a) { const l = this.shells[kind]; l.reduce((a, b) => b.life - b.t < a.life - a.t ? b : a).play(...a); }
  // up, and two level directions: along the flight, and to its side
  frame(at, v) { const up = at.clone().normalize(), on = v ? v.clone().addScaledVector(up, -v.dot(up)) : new THREE.Vector3(); let fast = on.length(); if (fast < 0.5) { on.set(0.31, 0.2, 0.93).cross(up); fast = 0; } on.normalize(); const side = new THREE.Vector3().crossVectors(on, up), F = (a, b, c) => new THREE.Vector3().addScaledVector(on, a).addScaledVector(side, b).addScaledVector(up, c); return { up, on, side, fast, F }; }

  // Into the water. at: on the surface.
  splash(at, v, k = 1) {
    const { up, on, fast, F } = this.frame(at, v), carry = Math.min(fast, 60) * 0.22, blue = '#8fd0e6', white = '#f7fcff', ahead = d => at.clone().addScaledVector(on, d);
    const pull = o => ({ pull: G, drag: 0.35, stretch: 0.14, hot: r() < 0.7 ? white : '#bfe6f2', ...o });
    // 0 s: the crown leaps, longer the faster it came in. 0.12 and 0.26 s: smaller ones further on, where it skips.
    this.shell('crown', at, up, 3.1 * k, 0.85, blue, { long: on, stretch: 1 + carry * 0.03, tall: 1.15, v: on.clone().multiplyScalar(carry * 0.5) });
    if (fast > 14) { this.shell('crown', ahead(carry * 0.45 * k), up, 2.2 * k, 0.75, blue, { wait: 0.12, long: on, stretch: 1.3, tall: 1.25 }); this.shell('crown', ahead(carry * 0.85 * k), up, 1.4 * k, 0.65, blue, { wait: 0.27, long: on, stretch: 1.2 }); }
    // The spray: out of the crown's rim in all directions, and a fan thrown forward and to both sides.
    for (let i = 0; i < 90; i++) { const a = rnd(0, 6.283), o = rnd(2.5, 7), u = rnd(6, 14) * Math.sqrt(k); this.bits.add(at.clone().add(F(Math.cos(a) * 1.8 * k, Math.sin(a) * 1.8 * k, 0.2)), F(Math.cos(a) * o + carry * rnd(0.2, 1), Math.sin(a) * o, u), pull({ life: 2 * u / G * 0.93, size: rnd(0.10, 0.34) * k, wait: rnd(0, 0.1) })); }
    for (let i = 0; i < 54; i++) { const s = r() < 0.5 ? -1 : 1, u = rnd(3, 9); this.bits.add(ahead(rnd(0, carry * 0.4)).add(F(0, s * k, 0.2)), F(carry * rnd(0.7, 1.9), s * rnd(4, 11), u), pull({ life: 2 * u / G * 0.95, size: rnd(0.10, 0.30) * k, stretch: 0.2, wait: rnd(0.02, 0.24) })); }
    for (let i = 0; i < 20; i++) { const a = rnd(0, 6.283), o = rnd(1.5, 4.5); this.balls.add(at.clone().add(F(Math.cos(a) * 1.5 * k, Math.sin(a) * 1.5 * k, 0)), F(Math.cos(a) * o + carry * 0.7, Math.sin(a) * o, rnd(2, 6.5)), { life: rnd(0.7, 1.3), size: rnd(0.5, 1.1) * k, grow: 1.6, drag: 1.6, pull: 6, hot: white, cool: '#d8eef6', wait: rnd(0, 0.12) }); }
    // 0.42 s: the hole closes and shoots up a thin jet, whose drops come down one after the other, each with a ring of its own.
    for (let i = 0; i < 26; i++) { const u = 5 + 9 * (i / 25) * Math.sqrt(k); this.bits.add(ahead(carry * 0.3).add(F(rnd(-0.25, 0.25), rnd(-0.25, 0.25), 0)), F(rnd(-0.5, 0.5), rnd(-0.5, 0.5), u), pull({ life: 2 * u / G, size: (0.42 - 0.24 * i / 25) * k, stretch: 0.10, wait: 0.42 + i * 0.006 })); }
    for (let i = 0; i < 3; i++) this.shell('ripple', ahead(carry * 0.3 + rnd(-1.6, 1.6)).addScaledVector(up, 0.34), up, rnd(1.6, 2.6) * k, 1.2, '#d9f1f7', { wait: 1.5 + i * 0.33 });
    this.shell('foam', at.clone().addScaledVector(up, 0.25), up, 8.5 * k, 6.5, '#bfe8f2', { long: on, stretch: 1 + carry * 0.045 }); this.shell('foam', ahead(carry * 0.3).addScaledVector(up, 0.3), up, 4.5 * k, 3.6, '#bfe8f2', { wait: 1.5 });
    for (let i = 0; i < 7; i++) { const a = rnd(0, 6.283); this.soft.add(at.clone().add(F(Math.cos(a) * 2 * k, Math.sin(a) * 2 * k, 1)), F(Math.cos(a) * 2.5 + carry * 0.4, Math.sin(a) * 2.5, rnd(1, 3)), { life: rnd(1.8, 3.4), size: rnd(1.2, 2.2) * k, grow: 2.2, drag: 1.3, pull: 0.5, hot: '#f3fbff', wait: rnd(0.05, 0.5) }); }
  }

  // Wheels on the ground: `wheels` are where they touch. A soft landing makes two small curls, a hard one throws up clods and a ring of dust.
  touchdown(wheels, v, descent, ground = 'grass') {
    const hard = Math.min(1, Math.max(0, (descent - 0.5) / 3)), [dust, clod] = GROUND[ground]; let mid = new THREE.Vector3();
    wheels.forEach((w, q) => {
      const { F, fast } = this.frame(w, v), s = q ? 1 : -1; mid.add(w);
      for (let i = 0; i < 7 + 9 * hard; i++) this.balls.add(w, F(fast * rnd(0.12, 0.5), s * rnd(1.2, 4.4 + 2.5 * hard), rnd(0.5, 1.7 + 2.2 * hard)), { life: rnd(0.55, 1.1 + 0.5 * hard), size: rnd(0.10, 0.26) * (1 + 0.6 * hard), grow: 2.0, drag: 2.2, pull: -0.5, hot: '#fffaf0', cool: dust, turn: 0.35, wait: i * 0.012 });
      for (let i = 0; i < 5 + 22 * hard; i++) { const u = rnd(1.5, 3.2 + 3.4 * hard); this.bits.add(w, F(fast * rnd(0.15, 0.6), s * rnd(0, 2.5) + rnd(-1, 1), u), { life: 2 * u / G, size: rnd(0.06, 0.15 + 0.08 * hard), stretch: 0.06, spin: rnd(2, 9), hot: r() < 0.65 ? clod : dust }); }
    });
    if (hard > 0.25) { const at = mid.multiplyScalar(1 / wheels.length), { F, fast } = this.frame(at, v); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, o = 4 + 5 * hard; this.balls.add(at, F(Math.cos(a) * o + fast * 0.35, Math.sin(a) * o, rnd(0.2, 0.9)), { life: rnd(0.6, 1), size: 0.3 + 0.35 * hard, grow: 2, drag: 3.4, pull: 0, hot: dust }); } }
  }

  // Into the ground: a held breath, a flash, clods in the direction of flight, splinters that spin, and dust that rolls on. Nobody is hurt: it is a toy.
  crash(at, v, ground = 'grass', paint = ['#e2412f', '#fff6e6', '#c8925a']) {
    const { up, on, fast, F } = this.frame(at, v), k = Math.min(1.25, 0.65 + fast / 90), carry = Math.min(fast, 70) * 0.3, [dust, clod] = GROUND[ground]; this.hold = 0.07; this.scar(at, v, ground);
    for (let i = 0; i < 9; i++) { const a = rnd(0, 6.283); this.balls.add(at.clone().add(F(rnd(-0.6, 0.6), rnd(-0.6, 0.6), 0.6)), F(Math.cos(a) * 5 + carry * 0.5, Math.sin(a) * 5, rnd(1, 6)), { life: rnd(0.28, 0.5), size: rnd(0.8, 1.4) * k, grow: 1.7, drag: 3, pull: -2, hot: '#fff6c8', cool: '#ffae45', turn: 0.6, glow: 1 }); }
    for (let i = 0; i < 46; i++) { const w = rnd(-0.9, 0.9), u = rnd(4, 13) * k, o = rnd(0.3, 1.5); this.bits.add(at, F(carry * o, Math.sin(w) * 9, u), { life: 2 * u / G * 0.96, size: rnd(0.14, 0.46), stretch: 0.05, spin: rnd(3, 11), hot: r() < 0.6 ? clod : dust, wait: rnd(0, 0.05) }); }
    for (let i = 0; i < 34; i++) { const u = rnd(4, 14) * k, a = rnd(0, 6.283), o = rnd(1, 7); this.chips.add(at.clone().add(F(0, 0, 0.6)), F(Math.cos(a) * o + carry * rnd(0.2, 1.2), Math.sin(a) * o, u), { life: 2 * u / G * 1.02, size: rnd(0.20, 0.52), drag: 0.3, spin: rnd(4, 15) * (r() < 0.5 ? -1 : 1), hot: pick(paint) }); }
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, o = rnd(8, 19) * k; this.balls.add(at.clone().add(F(0, 0, 0.2)), F(Math.cos(a) * o + carry * 0.6, Math.sin(a) * o, rnd(0.3, 2.6)), { life: rnd(0.8, 1.6), size: rnd(0.35, 0.95) * k, grow: 1.7, drag: 2.7, pull: -0.35, hot: '#fff3dc', cool: dust, turn: 0.25, wait: 0.03 }); }
    for (let i = 0; i < 14; i++) this.balls.add(at.clone().add(F(rnd(-1, 1), rnd(-1, 1), 0.8)), F(carry * rnd(0.2, 0.7) + rnd(-2, 2), rnd(-2.5, 2.5), rnd(4, 15) * k), { life: rnd(1.0, 2.2), size: rnd(0.45, 1.0) * k, grow: 1.7, drag: 1.7, pull: -0.8, hot: '#ffd9a0', cool: '#ddd6cc', turn: 0.3, glow: 0.5, wait: rnd(0.04, 0.2) });
    for (let i = 0; i < 9; i++) this.soft.add(at.clone().addScaledVector(on, rnd(0, carry * 0.4)).addScaledVector(up, 1), F(carry * 0.25, rnd(-2, 2), rnd(0.8, 2.2)), { life: rnd(2.4, 4), size: rnd(1.3, 2.2) * k, grow: 2.1, drag: 1, pull: -0.3, hot: dust, wait: rnd(0.2, 0.9) });
  }

  // Something gives way high up: splinters and a pop of cotton, falling on with the plane's speed.
  apart(at, v, paint = ['#e2412f', '#fff6e6', '#c8925a']) {
    this.hold = 0.05; this.settle('fall', v); this.wreck.paint = paint; const any = s => new THREE.Vector3(rnd(-s, s), rnd(-s, s), rnd(-s, s)).addScaledVector(v, 0.7);
    for (let i = 0; i < 40; i++) this.chips.add(at, any(11), { life: rnd(1.4, 2.6), size: rnd(0.2, 0.55), drag: 0.7, spin: rnd(4, 14), hot: pick(paint) });
    for (let i = 0; i < 16; i++) this.balls.add(at, any(6), { life: rnd(0.7, 1.4), size: rnd(0.5, 1), grow: 1.9, drag: 1.6, pull: 0, hot: '#fff8ea', cool: '#cfc6b3' });
  }

  // Through a hoop: its rim flashes and opens, streamers fly on with the plane. k: how near the middle (0 … 1).
  hoop(at, along, radius, v, k = 0) {
    const n = along.clone().normalize(), up = at.clone().normalize(), X = up.clone().addScaledVector(n, -up.dot(n)).normalize(), Y = new THREE.Vector3().crossVectors(n, X), fly = n.clone().multiplyScalar(v.dot(n));
    this.shell('halo', at, n, radius, 0.75, '#ffc93c', { long: X }); if (k > 0.6) this.shell('halo', at, n, radius * 0.55, 0.6, '#ffffff', { wait: 0.1, long: X });
    const tones = ['#f2b632', '#e2412f', '#fff6e6', '#3d8fd6'];
    for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283 + rnd(-0.05, 0.05), d = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)), t = Y.clone().multiplyScalar(Math.cos(a)).addScaledVector(X, -Math.sin(a)); this.chips.add(at.clone().addScaledVector(d, radius), fly.clone().multiplyScalar(rnd(0.35, 1.05)).addScaledVector(d, rnd(-5, 5)).addScaledVector(t, rnd(2, 9)), { life: rnd(0.9, 1.7), size: rnd(0.18, 0.40), drag: 0.5, pull: 3, spin: rnd(5, 14), stretch: 0.012, hot: tones[i % 4], glow: 0.25 }); }
    for (let i = 0; i < 18 + 30 * k; i++) { const a = rnd(0, 6.283), d = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)); this.bits.add(at.clone().addScaledVector(d, radius * rnd(0.85, 1.05)), fly.clone().multiplyScalar(rnd(0.7, 1.15)).addScaledVector(d, rnd(-3, 4)), { life: rnd(0.5, 1.0), size: rnd(0.09, 0.2), drag: 0.35, pull: 0.5, stretch: 0.10, hot: '#fff2b0', cool: '#f2b632', glow: 1 }); }
  }

  // Rolling: a little dust behind the wheels, as many puffs a second at any frame rate.
  roll(dt, wheels, v, ground) { this.owed += dt * Math.min(16, 3 + v.length() * 0.35); const { F, fast } = this.frame(wheels[0], v), [dust] = GROUND[ground]; for (; this.owed >= 1; this.owed--) this.soft.add(pick(wheels), F(-fast * 0.12 + rnd(-0.5, 0.5), rnd(-0.8, 0.8), rnd(0.8, 2)), { life: rnd(0.7, 1.3), size: rnd(0.24, 0.50), grow: 3.0, drag: 1.8, pull: -0.3, hot: dust });   // soft dust: the solid balls lay on the runway like stones
 }

  // What becomes of the plane as it is drawn after it has hit: it slides on and slews round, or bobs in the water with its nose down. (Its physics have stopped.)
  settle(kind, v) { const { on, side, fast } = this.frame(v.clone().setLength(R), v); this.wreck = { kind, on, side, fast, v: v.clone(), t: 0, s: r() < 0.5 ? -1 : 1, puff: 0, ring: 0.9 }; }
  pose(g) { this.place(g); if (this.wreck) (this.last ||= new THREE.Vector3()).copy(g.position); }
  place(g) {
    const W = this.wreck; if (!W) return; if (W.was) { g.position.add(W.was.p); g.quaternion.premultiply(W.was.q); } if (W.kind === 'fall') return this.fall(W, g); const t = W.t, up = UP.copy(g.position).normalize(), far = Math.min(9, W.fast * 0.16), e = 1 - Math.exp(-3.2 * t), q = this.q ||= new THREE.Quaternion();
    g.position.addScaledVector(W.on, far * e * (W.kind === 'water' ? 0.8 : 1));
    const d = V.copy(g.position).normalize(); if (W.kind === 'water') {
      g.position.setLength(R + WATER + 0.25 - 2.6 * Math.exp(-2.2 * t) * Math.sin(Math.min(1, t * 1.6) * Math.PI) + 0.16 * Math.sin(t * 2.1) * (1 - Math.exp(-t))); g.quaternion.premultiply(q.setFromAxisAngle(W.side, -0.30 * e - 0.05 * Math.sin(t * 1.7))); g.quaternion.premultiply(q.setFromAxisAngle(W.on, W.s * (0.13 * e + 0.05 * Math.sin(t * 1.3))));
    } else {
      const low = (W.low ??= g.position.length() - R - meshHeightDir(d.x, d.y, d.z)); const soft = W.kind === 'slide'; if (soft) { g.position.setLength(R + meshHeightDir(d.x, d.y, d.z) + low); return; } g.position.setLength(R + meshHeightDir(d.x, d.y, d.z) + Math.max(0.7, low * Math.exp(-6 * t)) + Math.abs(Math.sin(Math.min(t, 0.9) / 0.9 * Math.PI * 2)) * 0.9 * Math.exp(-3 * t)); g.quaternion.premultiply(q.setFromAxisAngle(up, W.s * 0.75 * e)); g.quaternion.premultiply(q.setFromAxisAngle(W.on, W.s * 0.16 * e));
    }
  }

  // Broken high in the air: it flies on, rolls over and drops, trailing smoke; then the sea or the ground has it.
  fall(W, g) {
    const t = W.t, q = this.q ||= new THREE.Quaternion(), up = UP.copy(g.position).normalize(), e = (1 - Math.exp(-0.5 * t)) / 0.5, to = g.position.clone().addScaledVector(W.v, e).addScaledVector(up, -G * 1.15 * t * t * 0.5), d = to.clone().normalize();
    const on = groundOf(to), wet = on === 'water', low = this.surface(d) + (wet ? 0 : 0.8), turn = q.setFromAxisAngle(W.on, W.s * 2.3 * t).clone().premultiply(q.setFromAxisAngle(W.side, -Math.min(0.9, 0.42 * t)));
    if (to.length() - R <= low) { const v = W.v.clone().multiplyScalar(Math.exp(-0.5 * t)).addScaledVector(d, -G * 1.15 * t), at = d.clone().multiplyScalar(R + low), was = { p: at.clone().sub(g.position), q: turn }; if (wet) this.splash(at, v); else this.crash(at, v, on, W.paint); this.settle(wet ? 'water' : 'ground', v); this.wreck.was = was; g.position.copy(at); g.quaternion.premultiply(turn); this.hit?.(wet); return; }
    g.position.copy(to); g.quaternion.premultiply(turn);
  }
  // How high the ground, the river or the sea lies under a direction, in metres over the globe.
  surface(d) { const w = inlandDir(d.x, d.y, d.z), h = Math.max(WATER, meshHeightDir(d.x, d.y, d.z)); return w && w.d < 0 ? Math.max(h, w.level) : h; }

  // A part comes off: a copy of it flies, bounces, rolls out and stays lying, while the one on the plane hides.
  fling(part, v) {
    if (!part?.visible) return; part.updateWorldMatrix(true, true); const m = part.clone(); m.matrixAutoUpdate = true; part.matrixWorld.decompose(m.position, m.quaternion, m.scale); part.visible = false; this.scene.add(m);
    const { F, fast } = this.frame(m.position, v), s = r() < 0.5 ? -1 : 1; this.loose.push({ m, part, v: F(Math.min(fast, 45) * 0.32, s * rnd(3, 5), rnd(8, 11)), w: new THREE.Vector3(1, 0, 0).applyQuaternion(m.quaternion), turn: 17, rest: false });
  }
  // The mark the plane ploughs into the ground, as long as it slides.
  scar(at, v, ground) {
    const { side, on, fast } = this.frame(at, v), far = Math.min(9, fast * 0.16) + 1.5, n = 16, pos = [], idx = [], nor = [], O = at.clone(); if (fast < 6) return;
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const p = at.clone().addScaledVector(on, far * i / n - 1).addScaledVector(side, s * (0.28 + 0.34 * Math.sin(Math.PI * Math.min(1, (i + 0.6) / n)) + rnd(-0.12, 0.12))).normalize(); nor.push(p.x, p.y, p.z); p.multiplyScalar(R + this.surface(p) + 0.27).sub(O); pos.push(p.x, p.y, p.z); if (i && s > 0) { const b = i * 2 + 1; idx.push(b - 3, b - 2, b - 1, b - 2, b, b - 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, color: { snow: '#a9c4d8', sand: '#b8955c', rock: '#6d6862' }[ground] || '#6b4f31' })); m.material.userData.ink = 0; m.receiveShadow = true; m.position.copy(O); g.setDrawRange(0, 0); this.scene.add(m); this.scars.push({ m, n });
  }

  // Low and fast over the water: the propeller's wind and the wings draw two fans of spray. Over sand, snow and dry earth it is dust.
  skim(dt, p, v, ground, agl) {
    const near = Math.min(1, Math.max(0, 1 - (agl - 0.5) / 7.5)), wet = ground === 'water', { up, F, fast } = this.frame(p, v); if (near <= 0 || fast < 16 || ground === 'grass' || ground === 'rock') return 0;
    const foot = p.clone().normalize(), base = R + this.surface(foot), k = near * Math.min(1, fast / 45), [dust, dark] = GROUND[ground]; foot.multiplyScalar(base);
    this.skims += dt * (wet ? 150 : 46) * k; for (; this.skims >= 1; this.skims--) {
      const s = r() < 0.5 ? -1 : 1, at = foot.clone().add(F(rnd(-3.5, 1) - fast * dt * r(), s * rnd(0.5, 2.6), 0.1)), u = rnd(1.5, 3 + 4 * near);
      if (wet && r() < 0.88) this.bits.add(at, F(fast * rnd(0.1, 0.35), s * rnd(2, 6), u), { life: 2 * u / G * 0.95, size: rnd(0.07, 0.10 + 0.13 * near), stretch: 0.16, drag: 0.5, hot: r() < 0.7 ? '#f7fcff' : '#bfe6f2' });
      else if (wet) this.soft.add(at, F(fast * 0.12, s * rnd(1, 3), rnd(0.6, 1.8)), { life: rnd(0.5, 0.9), size: rnd(0.22, 0.5), grow: 2.8, drag: 1.6, pull: 0.4, hot: '#f3fbff' });
      else this.soft.add(at, F(fast * 0.10, s * rnd(1, 3.4), rnd(0.8, 2.2)), { life: rnd(0.9, 1.7), size: rnd(0.4, 0.8), grow: 2.6, drag: 1.7, pull: -0.2, hot: r() < 0.8 ? dust : dark });
    }
    return wet ? k : 0;
  }
  // Through the spray of a waterfall: drops burst off the wings and stream away behind.
  drench(at, v) {
    const { F, fast } = this.frame(at, v); for (let i = 0; i < 70; i++) { const w = rnd(-4.2, 4.2); this.bits.add(at.clone().add(F(rnd(-0.5, 1.5), w, rnd(-0.4, 0.9))), F(fast * rnd(0.45, 0.95), w * rnd(0.3, 1.2), rnd(-1, 5)), { life: rnd(0.35, 0.95), size: rnd(0.06, 0.17), stretch: 0.09, drag: 0.9, hot: r() < 0.7 ? '#f7fcff' : '#bfe6f2', wait: rnd(0, 0.35) }); }
    for (let i = 0; i < 8; i++) this.soft.add(at.clone().add(F(-1, (i % 2 ? 1 : -1) * rnd(2, 4.6), 0)), F(fast * rnd(0.2, 0.5), rnd(-1, 1), rnd(-1, 2)), { life: rnd(0.6, 1.2), size: rnd(0.4, 0.8), grow: 1.9, drag: 1.4, pull: 0.3, hot: '#f3fbff', wait: rnd(0, 0.15) });
  }

  // What goes on after the hit: the wreck smokes, the floating plane makes rings, loose parts bounce.
  after(dt) {
    const W = this.wreck, G0 = this.last; if (W && G0) {
      const up = UP.copy(G0).normalize();
      if (W.kind === 'water') { if ((W.ring -= dt) < 0) { W.ring = 1.7; this.shell('ripple', G0.clone().setLength(R + this.surface(up) + 0.3), up.clone(), 5.2, 2.6, '#d9f1f7'); } }
      else if (W.kind === 'fall' || W.kind === 'ground' && W.t < 9) { W.puff += dt * (W.kind === 'fall' ? 26 : 7 * Math.exp(-W.t / 5)); for (; W.puff >= 1; W.puff--) { const f = W.kind === 'fall', a = rnd(0, 6.283); this.soft.add(G0.clone().addScaledVector(W.on, f ? 0 : 1.6).addScaledVector(up, 0.6), up.clone().multiplyScalar(f ? 0.6 : rnd(1.6, 2.8)).addScaledVector(W.on, 0.5 * Math.cos(a)).addScaledVector(W.side, 0.5 * Math.sin(a)), { life: rnd(1.6, 2.8), size: f ? rnd(0.7, 1.1) : rnd(0.4, 0.7), grow: 3, drag: 0.7, pull: -0.5, hot: r() < 0.5 ? '#8f8a86' : '#b9b3ac' }); } }
    }
    for (const s of this.scars) s.m.geometry.setDrawRange(0, 6 * Math.round(s.n * (W ? 1 - Math.exp(-3.2 * W.t) : 1)));
    for (const o of this.loose) if (!o.rest) for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120), p = o.m.position, up = UP.copy(p).normalize(), low = R + this.surface(up) + 0.25, q = this.q2 ||= new THREE.Quaternion(); o.v.addScaledVector(up, -G * h); p.addScaledVector(o.v, h); o.m.quaternion.premultiply(q.setFromAxisAngle(o.w, o.turn * h));
      if (p.length() < low) { p.setLength(low); const down = o.v.dot(up); o.v.addScaledVector(up, -down * 1.42).multiplyScalar(0.72); o.turn *= 0.6; if (down < -2) for (let i = 0; i < 5; i++) this.bits.add(p, E.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)).addScaledVector(up, 2.6), { life: 0.5, size: rnd(0.06, 0.14), hot: '#d9c79c' }); if (o.v.length() < 0.9) { o.rest = true; break; } }
    }
  }

  clear() { this.warm ??= 4; for (const o of this.loose) { this.scene.remove(o.m); o.part.visible = true; } for (const s of this.scars) { this.scene.remove(s.m); s.m.geometry.dispose(); s.m.material.dispose(); } this.loose = []; this.scars = []; this.last = null; this.skims = 0; for (const p of this.pieces) { p.A.aTime.array.fill(-1e3); p.lo = 0; p.hi = p.max - 1; p.end = 0; } for (const k in this.shells) for (const s of this.shells[k]) s.t = 1e9; this.wreck = null; this.hold = 0; }
  step(dt) {
    if (this.hold > 0) { this.hold -= dt; dt = Math.min(dt, 0.0015); }   // the held breath of a crash
    clock.value += dt; if (this.wreck) this.wreck.t += dt; this.after(dt); for (const p of this.pieces) p.step(); for (const k in this.shells) for (const s of this.shells[k]) s.step(dt);
    // The first pictures of the first flight draw every piece at no size at all: its shaders are ready then, and the first hoop does not stumble.
    if (this.warm > 0 && --this.warm) for (const m of [...this.pieces, ...Object.values(this.shells).map(l => l[0])].map(o => o.mesh)) if (!m.visible) { if (!m.geometry.isInstancedBufferGeometry) m.scale.setScalar(1e-6); m.visible = true; }
  }
}
