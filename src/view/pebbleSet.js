// The things of Mission 13, drawn in the scene over the world. From far away: the whole path round the Earth, gold where the
// engine pushed and blue where it slept, sunbeams that end in the Earth's shadow, and the green ring of asteroid Pebble. Close
// up: Pebble with its stones, dust that hangs in space, and the arm that takes the sample. The lines are in space axes (they
// do not turn with the Earth), the rock is in world axes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { plainMaterial } from './chunks.js';
import { Flakes } from './driftSet.js';
import { Cotton } from './cotton.js';
import { sunSpace, worldOfSpace, GM_EARTH } from '../sim/celestial.js';
import { axes, dist, spot } from '../sim/drift.js';
import { pointAt } from '../sim/orbit.js';
import { cross, dot, len, unit, flat } from '../sim/vec.js';
import { R, clamp, smooth } from '../sim/planet.js';
import { BODY, RING } from '../game/legs/spiral.js';

const V = (a, o = new THREE.Vector3()) => o.set(a[0], a[1], a[2]), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3(), E = new THREE.Euler();
const SHIP = 0.0112, ROCK = 0.00036, LOOK = 50;   // from far away the probe and Pebble are drawn this big (share of the distance) · how steeply the far camera looks down on the path

// A line that is equally wide on the screen, however far away. set(i, point, kind) writes a point; kinds pick the colour.
class Ribbon {
  constructor(parent, max, { wide = 1.6, dash = 0, colors = ['#fff', '#fff', '#fff'], order = 3, old = 0 } = {}) {
    this.max = max; this.n = 0; const g = this.g = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < max - 1; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); this.p = new Float32Array(max * 6); this.a = new Float32Array(max * 6); this.i = new Float32Array(max * 6);
    for (const [n, a] of [['position', this.p], ['along', this.a], ['info', this.i]]) g.setAttribute(n, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix); g.setDrawRange(0, 0);
    this.u = { uView: { value: new THREE.Vector2(640, 360) }, uWide: { value: wide }, uDash: { value: dash }, uMove: { value: 0 }, uFade: { value: 0 }, uNow: { value: 0 }, uOld: { value: old }, uC: { value: colors.map(c => new THREE.Color(c)) } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec3 along, info; uniform vec2 uView; uniform float uWide; varying vec3 vI;
void main(){ vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0), b = projectionMatrix * modelViewMatrix * vec4(position + along * 60.0, 1.0); vec2 d = (b.xy / max(b.w, 0.001) - a.xy / max(a.w, 0.001)) * uView; float l = length(d); d = l > 1e-6 ? d / l : vec2(1.0, 0.0);
  a.xy += vec2(-d.y, d.x) * info.x * (uWide + 1.6) / uView * a.w; gl_Position = a; vI = info; }`, fragmentShader: `uniform float uWide, uDash, uMove, uFade, uNow, uOld; uniform vec3 uC[3]; varying vec3 vI;
void main(){ float e = abs(vI.x) * (uWide + 1.6), core = smoothstep(uWide + 0.5, uWide - 0.5, e), a = max(core, smoothstep(uWide + 1.6, uWide, e) * 0.4); if (uDash > 0.0) { float q = fract((vI.y + uMove) / uDash); a *= smoothstep(0.0, 0.05, q) * smoothstep(0.62, 0.57, q); }
  if (uOld > 0.0) a *= mix(0.42, 1.0, smoothstep(uOld * 1.5, uOld * 0.9, uNow - vI.y)); vec3 c = vI.z < 0.5 ? uC[0] : vI.z < 1.5 ? uC[1] : uC[2]; gl_FragColor = vec4(mix(vec3(0.02, 0.03, 0.07), c, core), a * uFade);
#include <colorspace_fragment>
}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; parent.add(this.mesh);
  }
  put(n, p, k = 0) {
    const { p: P, a: T, i: I } = this; if (n >= this.max) return; let l = 0; if (n) { const o = (n - 1) * 6, d = [p[0] - P[o], p[1] - P[o + 1], p[2] - P[o + 2]], s = Math.hypot(...d) || 1; l = I[o + 1] + s; for (const q of n === 1 ? [o, o + 3] : []) for (let j = 0; j < 3; j++) T[q + j] = d[j] / s; for (const q of [n * 6, n * 6 + 3]) for (let j = 0; j < 3; j++) T[q + j] = d[j] / s; }
    for (const [q, side] of [[n * 6, -1], [n * 6 + 3, 1]]) { P[q] = p[0]; P[q + 1] = p[1]; P[q + 2] = p[2]; I[q] = side; I[q + 1] = l; I[q + 2] = k; } this.now = l;
  }
  // points: [[x, y, z, kind]…]; from: only what changed since that point
  set(points, from = 0) { for (let i = from; i < points.length; i++) this.put(i, points[i], points[i][3] || 0); this.n = Math.min(this.max, points.length); this.done(from); }
  done(from = 0) { const g = this.g, a = [g.attributes.position, g.attributes.along, g.attributes.info]; for (const x of a) { x.clearUpdateRanges(); x.addUpdateRange(from * 6, (this.n - from) * 6); x.needsUpdate = true; } g.setDrawRange(0, Math.max(0, this.n - 1) * 6); this.u.uNow.value = this.now || 0; }
}

// Sunlight in the plane of the path: thin beams that come from the Sun, and nothing where the Earth stands in their way. In
// the plane's own axes: x toward the Sun, y along the flight there. uC: how much of the Sun's direction lies in the plane.
const SHEET = `uniform float uT, uFade, uC, uOut; varying vec2 vP; float hash(float n){ return fract(sin(n * 91.7) * 4375.85); }
void main(){ float r = length(vP), d = sqrt(max(0.0, r * r - vP.x * vP.x * uC * uC)), night = vP.x < 0.0 ? smoothstep(${(R + 40).toFixed(1)}, ${(R - 40).toFixed(1)}, d) : 0.0, rim = smoothstep(${(R - 50).toFixed(1)}, ${(R + 300).toFixed(1)}, r) * smoothstep(uOut, uOut * 0.72, r);
  float gap = 760.0, y = vP.y / gap, id = floor(y), h = hash(id), w = fwidth(y), q = fract(vP.x / 5200.0 + uT * (0.22 + 0.10 * h) + h * 7.0), beam = smoothstep(0.0, 0.05, q) * smoothstep(0.55, 0.12, q) * smoothstep(1.4 * w, 0.3 * w, abs(fract(y) - 0.5));
  float a = mix(0.055 + 0.42 * beam, 0.34, night); vec3 c = mix(vec3(1.0, 0.80, 0.36), vec3(0.055, 0.045, 0.16), night); gl_FragColor = vec4(c, a * rim * uFade);
#include <colorspace_fragment>
}`;

// Grain on Pebble's ground: patches of light and dark stone, and speckles close up.
const GRAIN = sh => {
  sh.vertexShader = 'varying vec3 vOP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position * 74.0;');
  sh.fragmentShader = `varying vec3 vOP; float gh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float gn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(gh(i), gh(i + vec3(1, 0, 0)), f.x), mix(gh(i + vec3(0, 1, 0)), gh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(gh(i + vec3(0, 0, 1)), gh(i + vec3(1, 0, 1)), f.x), mix(gh(i + vec3(0, 1, 1)), gh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }\n` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  { float px = length(fwidth(vOP)), big = gn(vOP * 0.13) * 0.6 + gn(vOP * 0.37 + 5.0) * 0.4, fine = gn(vOP * 2.3) * 0.5 + gn(vOP * 6.1) * 0.5, sp = smoothstep(0.72, 0.8, gn(vOP * 3.7 + 9.0)); fine = mix(0.5, fine, smoothstep(0.35, 0.08, px)); sp *= smoothstep(0.2, 0.05, px);
    diffuseColor.rgb *= vec3(1.75, 1.56, 1.36) * (0.72 + 0.46 * big + 0.30 * (fine - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3, sp * 0.28); }`);
}; GRAIN.key = 'pebble';

let LIB = null;
const load = () => (LIB ||= (async () => {
  const L = new GLTFLoader(), out = {}; await Promise.all(['pebble', 'moon_rock'].map(async n => { let mesh = null; (await L.loadAsync(`assets/models/${n}.glb`)).scene.traverse(o => { if (o.isMesh) mesh = o; }); const map = mesh.material.map; if (map) map.anisotropy = 8; out[n] = { g: mesh.geometry, map }; })); return out;
})());

export class PebbleSet {
  constructor(game) { this.game = game; this.group = new THREE.Group(); this.own = new THREE.Group(); this.own.matrixAutoUpdate = false; this.t = 0; this.far = 0; this.out = 0; this.globe = { at: new THREE.Vector3(), up: new THREE.Vector3(), side: new THREE.Vector3(), fwd: new THREE.Vector3(), el: LOOK, d: 20000 }; }
  async load() {
    if (this.rock) return; const L = await load(), stone = plainMaterial(new THREE.MeshStandardMaterial({ map: L.pebble.map, roughness: 0.96, color: '#fff0dc', flatShading: true }), GRAIN), small = plainMaterial(new THREE.MeshStandardMaterial({ map: L.moon_rock.map, roughness: 0.96, color: '#f1dcc0', flatShading: true })), chip = plainMaterial(new THREE.MeshStandardMaterial({ roughness: 0.96, color: '#ffffff', flatShading: true }));
    this.rock = new THREE.Group(); this.turn = new THREE.Group(); this.rock.add(this.turn); this.body = new THREE.Mesh(L.pebble.g, stone); this.body.scale.setScalar(BODY * 2.06); this.body.receiveShadow = true; this.turn.add(this.body); this.group.add(this.rock); this.measure(-1); this.back = this.shift; this.measure(); this.stones(L.moon_rock.g, small, chip); this.makeArm();
    this.trail = new Ribbon(this.own, 2600, { wide: 2, colors: ['#6f9ce8', '#cfd6e6', '#ffc22e'], order: 4, old: 1 }); this.way = new Ribbon(this.own, 190, { wide: 1.2, dash: 1, order: 3 }); this.ring = new Ribbon(this.own, 260, { wide: 1.7, dash: 1, colors: ['#86e36e', '#86e36e', '#86e36e'], order: 3 });
    this.sheetU = { uT: { value: 0 }, uFade: { value: 0 }, uC: { value: 0.87 }, uOut: { value: RING } }; this.sheet = new THREE.Mesh(new THREE.RingGeometry(R * 0.97, RING, 160, 1), new THREE.ShaderMaterial({ uniforms: this.sheetU, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SHEET })); this.sheet.matrixAutoUpdate = false; this.sheet.frustumCulled = false; this.sheet.renderOrder = 2; this.own.add(this.sheet);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); this.dotMap = new THREE.CanvasTexture(c); const halo = col => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotMap, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.renderOrder = 6; this.group.add(s); return s; }; this.glow = halo('#6aa8ff'); this.ping = halo('#9dff86');
    this.flakes = new Flakes(this.group, { n: 420, size: 0.13, box: 110, color: [0.95, 0.88, 0.75] }); this.dust = new Cotton(this.rock, 80, { plain: true }); this.chips = new THREE.InstancedMesh(this.chipG, chip, 34); this.chips.count = 0; this.chips.frustumCulled = false; this.rock.add(this.chips); this.fly = []; this.light = new THREE.Vector3(0, 1, 0);
    this.game.over.add(this.group, this.own); this.game.renderer.compile(this.game.over, this.game.camera); this.group.removeFromParent(); this.own.removeFromParent();
  }
  // Loose stones on Pebble's ground: a few big ones, many small ones, most of them round the place where the arm comes down.
  stones(g, big, mat) {
    let q = 11; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, G0 = new THREE.IcosahedronGeometry(0.5, 1), PP = G0.attributes.position, seen = new Map(); for (let i = 0; i < PP.count; i++) { A.fromBufferAttribute(PP, i); const key = A.toArray().map(x => x.toFixed(3)).join(); if (!seen.has(key)) seen.set(key, 0.78 + rnd() * 0.4); A.multiplyScalar(seen.get(key)); PP.setXYZ(i, A.x, A.y * 0.8, A.z); } this.chipG = G0;
    const P = this.body.geometry.attributes.position, N = this.body.geometry.attributes.normal, k = BODY * 2.06, up = new THREE.Vector3(0, 1, 0), tint = ['#c9b092', '#b59b7e', '#dcc7a8', '#9d8a76'].map(c => new THREE.Color(c)), near = []; for (let i = 0; i < P.count; i++) { A.fromBufferAttribute(P, i).multiplyScalar(k); if (A.x > 0 && Math.hypot(A.y, A.z) < 17) near.push(i); }
    const lay = (n, geo, mat, size, pick, bare, tinted) => { const m = new THREE.InstancedMesh(geo, mat, n); let i = 0, guard = 0; while (i < n && guard++ < 5000) { const v = pick(); A.fromBufferAttribute(P, v).multiplyScalar(k); B.fromBufferAttribute(N, v).normalize(); A.x += (rnd() - 0.5) * 1.6; A.y += (rnd() - 0.5) * 1.6; A.z += (rnd() - 0.5) * 1.6; const s = size(); if (A.x > 0 && Math.hypot(A.y, A.z) < bare + s * 0.6) continue; Q.setFromUnitVectors(up, B).multiply(new THREE.Quaternion().setFromAxisAngle(up, rnd() * 6.283)); M.compose(A.addScaledVector(B, s * 0.1), Q, new THREE.Vector3(s, s * (0.7 + rnd() * 0.5), s * (0.8 + rnd() * 0.4))); m.setMatrixAt(i, M); if (tinted) m.setColorAt(i, tint[Math.floor(rnd() * 4)]); i++; } m.count = i; m.receiveShadow = true; m.frustumCulled = false; m.position.x = this.shift * 0; this.turn.add(m); return m; };
    const any = () => Math.floor(rnd() * P.count), here = () => near[Math.floor(rnd() * near.length)]; lay(16, g, big, () => 3 + rnd() * 5.5, any, 9, false); lay(300, G0, mat, () => 0.6 + rnd() * rnd() * 2.8, any, 3.4, true); lay(320, G0, mat, () => 0.12 + rnd() * rnd() * 1.1, here, 0.9, true);
  }
  // The arm that takes the sample: a tube that slides out beside the dish, with a round head.
  makeArm() {
    const m = (c, r = 0.5, n = 0.3) => plainMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: n })), a = this.armG = new THREE.Group(), add = (g, mat, y = 0) => { const o = new THREE.Mesh(g, mat); o.position.y = y; o.castShadow = true; o.frustumCulled = false; a.add(o); return o; }, cream = m('#f2e8d4', 0.6, 0.05), red = m('#d9483b', 0.55, 0.05), dark = m('#4a4e5c');
    add(new THREE.CylinderGeometry(0.085, 0.085, 0.5, 14), dark, -0.12); this.tube1 = add(new THREE.CylinderGeometry(0.056, 0.056, 1, 14).translate(0, 0.5, 0), cream); this.tube2 = add(new THREE.CylinderGeometry(0.036, 0.036, 1, 12).translate(0, 0.5, 0), m('#c9ced8', 0.35, 0.6)); this.head = add(new THREE.CylinderGeometry(0.2, 0.23, 0.13, 26), red); this.head.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 22).translate(0, -0.085, 0), dark)); const lip = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.03, 8, 30).rotateX(Math.PI / 2).translate(0, 0.055, 0), cream); this.head.add(lip); a.visible = false;
  }
  // Shift the rock so that its ground is exactly BODY metres from the middle where the arm touches it.
  measure(side = 1) { this.turn.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0); this.turn.position.set(0, 0, 0); this.rock.position.set(0, 0, 0); this.rock.scale.setScalar(1); this.rock.quaternion.identity(); this.rock.updateMatrixWorld(true); const ray = new THREE.Raycaster(new THREE.Vector3(side * 200, 0, 0), new THREE.Vector3(-side, 0, 0)), hit = ray.intersectObject(this.body, false)[0]; this.shift = hit ? side * BODY - hit.point.x : 0; this.turn.position.x = this.shift; }
  open(f) { this.f = f; const G = this.game; G.over.add(this.group, this.own); this.far = 0; this.trailN = 0; this.trail.n = 0; this.trail.now = 0; this.wayT = 0; this.out = 0; this.found = 0; this.side = 1; this.dust.clear(); this.fly = []; this.chips.count = 0; this.lit = 1; this.ringed = false; }
  close() { this.group.removeFromParent(); this.own.removeFromParent(); this.game.fr.globe = null; if (this.game.view) this.game.view.group.scale.setScalar(1); this.box(1); this.armOff(); this.f = null; }
  // A place in space axes, in the world.
  at(v) { return V(worldOfSpace(v, this.f.k.s.t)); }
  // A place on Pebble's ring for its label: somewhere at the left of the picture, clear of the cards.
  onRing(P) { const c = this.game.camera; for (const [x0, x1, y0, y1] of [[0.05, 0.3, 0.3, 0.7], [0.05, 0.62, 0.24, 0.8]]) for (let i = 0; i < 36; i++) { const a = (200 - i * 10) * Math.PI / 180, p = this.at([0, 1, 2].map(j => (P.e1[j] * Math.cos(a) + P.e2[j] * Math.sin(a)) * RING)); A.copy(p).project(c); const x = (A.x + 1) / 2, y = (1 - A.y) / 2; if (A.z < 1 && x > x0 && x < x1 && y > y0 && y < y1) return p; } return null; }
  // Where Pebble is now (space axes): in the last leg where the drift puts it, before that on its ring, timed for the meeting.
  pebble() { const f = this.f, m = f.m, k = f.k, t = k.s.t; if (f.drift) return spot(f.drift, t, 0, 0); if (!m.meet) return null; if (this.found !== m.meet.at) { this.found = m.meet.at; const el = k.orbitNow, w = Math.sqrt(GM_EARTH / RING ** 3), T = el.T, n = 2 * Math.PI / T, M0 = nu => { const e = 2 * Math.atan2(Math.sqrt(1 - el.e) * Math.sin(nu / 2), Math.sqrt(1 + el.e) * Math.cos(nu / 2)); return e - el.e * Math.sin(e); }; let ma = M0(el.nu) + n * (m.meet.at - t), e = ma; for (let i = 0; i < 12; i++) e -= (e - el.e * Math.sin(e) - ma) / (1 - el.e * Math.cos(e)); const nu = 2 * Math.atan2(Math.sqrt(1 + el.e) * Math.sin(e / 2), Math.sqrt(1 - el.e) * Math.cos(e / 2)); this.plan = { nu, w, px: el.px, py: el.py }; } const p = this.plan, a = p.nu - 1750 / RING - p.w * (m.meet.at - t); return [0, 1, 2].map(i => (p.px[i] * Math.cos(a) + p.py[i] * Math.sin(a)) * RING); }
  pebbleAt() { return this.at(this.pebble() || [0, 0, RING]); }

  update(f, fr, dt) {
    if (!this.rock) return; this.t += dt; const k = f.k, s = k.s, t = s.t, m = f.m, W = v => V(worldOfSpace(v, t)), n = this.n = unit(cross(s.r, s.v)), sun = sunSpace(t), e1 = unit(flat(sun, n)), e2 = cross(n, e1), zoom = this.game.fcam.now.globe || 0; this.far = zoom > 0.75 ? 1 : 0;
    M.makeBasis(W([1, 0, 0]), W([0, 1, 0]), W([0, 0, 1])); this.own.matrix.copy(M); this.own.matrixWorldNeedsUpdate = true;
    // the far camera: over the path from the Sun's side, with the Sun to the left
    const el = k.orbitNow, tall = innerWidth / innerHeight, want = clamp(Math.max(len(s.r), Math.min(el.ra, RING)), R * 1.3, RING); this.out += (want - this.out) * (this.out ? 1 - Math.exp(-dt * 0.9) : 1); const G = this.globe; W([-n[0], -n[1], -n[2]]).normalize(); V(worldOfSpace(n, t), G.up).negate(); V(worldOfSpace(e2, t), G.side).negate(); V(worldOfSpace(e1, t), G.fwd); G.d = this.out * Math.max(2.32, 1.42 / 0.4245 / tall * 0.86); G.at.set(0, 0, 0).addScaledVector(G.side, this.out * 0.04); G.fov = 46; fr.globe = G;
    this.lines(f, el, zoom, e1, e2, n, sun, dt);
    // Pebble
    const p = this.pebble(); this.rock.visible = !!p; this.turnA = (this.turnA || 0) + dt * 0.075; if (p) { const D = f.drift, up = D ? axes(D, t).up : unit(p), ah = D ? axes(D, t).ahead : cross(n, up), X = W(ah), Y = W(up); this.rock.position.copy(W(p)); this.rock.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, W(cross(ah, up)))); this.turn.rotation.x = this.turnA; if (D) this.turn.position.x = this.back + (this.shift - this.back) * smooth(-36, 36, D.x); }
    if (f.drift) { const D = f.drift, a = axes(D, t); this.flakes.mesh.visible = true; this.flakes.update([D.x, D.y, 0], fr.pos, W(a.ahead), W(a.up), W(cross(a.ahead, a.up)), this.t, 1); } else this.flakes.mesh.visible = false;
    // beside Pebble the light comes over the probe's shoulder, so that the ground it goes to is bright and gets its shadow
    const want2 = this.game.world.sunDir; if (f.drift) { const D = f.drift, a = axes(D, t); A.copy(W(a.ahead)).multiplyScalar(clamp(D.x / 40, -1, 1) * 0.72).addScaledVector(W(a.up), 0.42).addScaledVector(W(cross(a.ahead, a.up)), 0.56).normalize(); this.lean = Math.min(1, (this.lean || 0) + dt / 2.5); this.light.copy(want2).lerp(A, smooth(0, 1, this.lean)).normalize(); } else { this.lean = 0; this.light.copy(want2); }
    this.probe(f, fr, dt); this.splash(f, dt);
  }
  lines(f, el, zoom, e1, e2, n, sun, dt) {
    const u = smooth(0.35, 0.85, zoom), T = f.trail || [], s = f.k.s, vw = [this.trail, this.way, this.ring]; this.own.visible = u > 0.002; if (!this.own.visible) { this.trailN = 0; return; } for (const r of vw) r.u.uView.value.set(innerWidth / 2, innerHeight / 2);
    if (T.length < this.trailN) this.trailN = 0; const from = Math.max(0, this.trailN - 1), last = T[T.length - 1]; for (let i = from; i < T.length; i++) this.trail.put(i, T[i], T[i][3]); this.trailN = T.length; this.trail.n = T.length; if (last) { this.trail.put(T.length, s.r, last[3]); this.trail.n++; } this.trail.done(from); this.trail.u.uFade.value = u; this.trail.u.uOld.value = 2 * Math.PI * len(s.r);
    const near = 1 - clamp((this.found ? 1 : 0), 0, 1) * 0; this.wayT -= dt; if (this.wayT <= 0) { this.wayT = 0.08; const P = []; for (let i = 0; i <= 180; i++) P.push(pointAt(el, i / 180 * 2 * Math.PI)); this.way.set(P); } this.way.u.uFade.value = u * 0.9 * near; this.way.u.uDash.value = this.out * 0.05;
    if (!this.ringed || this.ringed !== f) { this.ringed = f; const P = []; for (let i = 0; i <= 240; i++) { const a = i / 240 * 2 * Math.PI; P.push([0, 1, 2].map(j => (e1[j] * Math.cos(a) + e2[j] * Math.sin(a)) * RING)); } this.ring.set(P); } this.ring.u.uFade.value = u; this.ring.u.uDash.value = this.out * 0.062; this.ring.u.uMove.value = -this.t * this.out * 0.004;
    M.makeBasis(V(e1), V(e2), V(n)); this.sheet.matrix.copy(M); this.sheet.matrixWorldNeedsUpdate = true; this.sheetU.uFade.value = u; this.sheetU.uT.value = this.t; this.sheetU.uC.value = Math.abs(dot(sun, e1)); this.sheetU.uOut.value = Math.min(21000, this.out * 1.36);
  }
  // The probe turns its wings to the Sun. For the sample it puts out its arm.
  probe(f, fr, dt) {
    const it = this.game.view?.items.find(x => x.id === 'probe'); if (!it) return; A.copy(this.light).applyQuaternion(Q.copy(fr.quat).invert()); const a = Math.atan2(-A.y, A.z); this.wing ??= a; let e = a - this.wing; e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI; this.wing += e * Math.min(1, dt * 3); for (const w of ['wing_l', 'wing_r']) if (it.kids[w]) it.kids[w].rotation.x = this.wing;
    const g = this.armG, o = f.m.arm || 0, on = f.leg === undefined || f.leg.name === 'the sample'; if (on && g.parent !== it.g) { it.g.add(g); g.position.set(0, 1.12, 0.5); } g.visible = on; if (on) { const L = 0.42 + o * (f.k.W.cm + 3.35 - 1.12 - 0.42 - 0.09), a = Math.min(L, 0.5 + L * 0.45); this.tube1.scale.y = a; this.tube2.position.y = a - 0.05; this.tube2.scale.y = Math.max(0.02, L - a + 0.05); this.head.position.y = L; }
  }
  armOff() { this.armG?.removeFromParent(); }
  // Where the arm touches, dust and stones jump up and sail away: hardly any weight pulls them back.
  splash(f, dt) {
    if (f.m.got && !this.splashed) { this.splashed = true; const r = (a, b) => a + Math.random() * (b - a), sd = f.drift?.x < 0 ? -1 : 1; for (let i = 0; i < 46; i++) { const a = r(0, 6.283), w = r(0.25, 1.9), o = r(0, 0.35); this.dust.spawn(sd * (BODY + r(0, 0.2)), Math.cos(a) * o, 0.5 + Math.sin(a) * o, sd * r(0.35, 1.7), Math.cos(a) * w, Math.sin(a) * w, r(0.07, 0.2), r(2.6, 6), Math.random() < 0.5 ? '#d8c4a6' : '#bda68a', { grow: 3, drag: 0.3 }); } this.fly = Array.from({ length: 34 }, () => { const a = r(0, 6.283), w = r(0.2, 1.5); return { p: [sd * BODY, Math.cos(a) * 0.3, 0.5 + Math.sin(a) * 0.3], v: [sd * r(0.5, 2.6), Math.cos(a) * w, Math.sin(a) * w], s: r(0.05, 0.24), a, w: r(-3, 3) }; }); for (let i = 0; i < 34; i++) this.chips.setColorAt(i, new THREE.Color(['#c9b092', '#b59b7e', '#dcc7a8', '#9d8a76'][i % 4])); this.chips.instanceColor.needsUpdate = true; }
    if (!f.m.got) this.splashed = false; this.dust.step(dt); let n = 0; if (f.m.got) for (const c of this.fly) { for (let i = 0; i < 3; i++) c.p[i] += c.v[i] * dt; c.a += c.w * dt; M.compose(V(c.p, A), Q.setFromEuler(E.set(c.a, c.a * 0.7, c.a * 0.4)), B.setScalar(c.s)); this.chips.setMatrixAt(n++, M); } this.chips.count = n; if (n) this.chips.instanceMatrix.needsUpdate = true;
  }
  // The shadow box of the ship's sun grows with the ship.
  box(k) { if (this.boxK === k) return; this.boxK = k; const s = this.game.sun2.shadow, c = s.camera; c.left = c.bottom = -17 * k; c.right = c.top = 17 * k; c.near = 5 * k; c.far = 140 * k; s.normalBias = 0.03 * k; c.updateProjectionMatrix(); }
  // Right before the scene over the world is drawn: how big the probe and Pebble are from here.
  before(c) {
    const f = this.f, G = this.game; if (!f || !this.rock) return; const pos = G.fr.pos, away = c.position.distanceTo(pos), S = Math.max(1, away * SHIP); G.view.group.scale.setScalar(S); this.box(S); G.sun2.position.copy(pos).addScaledVector(this.light, 70 * S); if (f.drift) { G.sun2.intensity = 3; G.hemi2.color.set('#59607a'); G.hemi2.groundColor.set('#6e655a'); G.hemi2.intensity = 0.5; G.fill2.intensity = 0.7; } else if (S > 1.5) { G.fill2.intensity = 1.5; G.hemi2.intensity = Math.max(G.hemi2.intensity, 0.9); }
    if (this.rock.visible) { const d = c.position.distanceTo(this.rock.position), k = Math.max(1, d * ROCK); this.rock.scale.setScalar(k); this.ping.visible = f.leg.name === 'the long day' && this.far > 0; if (this.ping.visible) { this.ping.position.copy(this.rock.position); this.ping.scale.setScalar(d * (0.03 + 0.03 * (this.t % 1))); this.ping.material.opacity = 0.8 * (1 - this.t % 1); } } else this.ping.visible = false;
    this.glow.visible = f.k.s.on && S > 1.5; if (this.glow.visible) { this.glow.position.copy(pos).addScaledVector(G.fr.nose, -1.2 * S); this.glow.scale.setScalar(away * (0.034 + 0.004 * Math.sin(this.t * 9))); }
  }
  event(type, d) {
    const S = this.game.sound, G = this.game, f = this.f; if (type === 'sunrise' && f.m.nights) { S.blip(620, 930, 0.3, 'sine', 0.12); } if (type === 'sunset') S.blip(520, 250, 0.45, 'sine', 0.09); if (type === 'awake' && d < 1.2) G.dash.shout(['Good morning!', 'Quick as light!', 'Wide awake!'][f.m.nights % 3], 'good'); if (type === 'globe') S.play('puff', 0.4, 0.6); if (type === 'found') { S.play('beep', 0.5, 1.4); G.dash.shout('Pebble in sight!', 'good'); } if (type === 'bump') { S.play('touchdown', Math.min(1, 0.35 + d * 0.2), 1.1); G.jolt = Math.min(1, d * 0.4); }
  }
}
export { dist, smooth };
