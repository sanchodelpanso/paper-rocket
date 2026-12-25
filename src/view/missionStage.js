// What Missions 2 and 3 put into the world, shown only while they are flown (game/planeMissions.js):
//   AroundStage: five weather kites on their strings, the floating lamp strip on the night side with its lantern keeper's
//     hut and light tower, the weather balloon over the Andes, a ship in the Pacific, lanterns on the home strip, and
//     the jet stream as blue ribbons that travel with the plane.
//   LeapStage: four big paper gates (the sheet tears when the jet flies through) and the ribbons of the jet streams.
// It only reads the rules (mission.rings, mission.stops) and draws them.
import * as THREE from 'three';
import { R, WATER, clamp, smooth, heightDir, geoOfDir } from '../sim/planet.js';
import { meshHeightDir } from '../sim/tiles.js';
import { space, sunElevation } from '../sim/celestial.js';
import { mats, paint, prep, merge, slab, INK, rng } from './toy.js';
import { frameAt } from './world3d.js';
import { onLang, t as tongue } from '../story/lang.js';
import { Ribbons, PUSH } from './ribbons.js';
import { STOPS, KITES, LAMPS, DECK_TOP, SHIP, POP, at, ahead, cross, unit, toward } from '../game/mission2.js';
import { GATES, GATE_R, STREAMS, on } from '../game/mission3.js';

const V = a => new THREE.Vector3(a[0], a[1], a[2]), TAU = Math.PI * 2;
const uT = { value: 0 };   // seconds, for everything that flutters and flickers
// A frame at a place: x along `way`, y up, z to the right, `alt` metres over the sea.
const frame = (dir, way, alt) => new THREE.Matrix4().makeBasis(V(way), V(dir), V(cross(way, dir))).setPosition(V(at(dir, alt)));
const fix = (o, m) => { o.matrixAutoUpdate = false; o.matrix.copy(m); o.matrixWorldNeedsUpdate = true; return o; };
// How dark it is at a place right now: 0 by day, 1 at night (with a soft dusk).
const nightAt = (lat, lon) => 1 - smooth(-7, 2.5, sunElevation(lat, lon, space.t));
const mesh = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; return m; };
const box = (w, h, d, x, y, z, color) => prep(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);

// ---------- Cloth and paper that flutters ----------
// aWave: how far along the cloth from where it is held (0..1), phase, how far it swings (m).
function flutterMat(lift = 0.3) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uT = uT; sh.vertexShader = 'uniform float uT; attribute vec3 aWave;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normal * sin(uT * 8.0 + aWave.y - aWave.x * 4.5) * aWave.x * aWave.z;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${lift.toFixed(2)} * planetSkyLevel(-vViewPosition);`);
  };
  m.customProgramCacheKey = () => 'stage-flutter' + lift; return m;
}
// A little three-cornered flag: held along its short side at the origin, blowing along +x.
function pennant(len, high, color, phase, swing = 0.32) {
  const n = 4, pos = [], wave = [], nor = [], c = new THREE.Color(color), col = [], up = k => high / 2 * (1 - k * 0.94);
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; for (const [k, s] of [[a, -1], [b, -1], [a, 1], [a, 1], [b, -1], [b, 1]]) { pos.push(k * len, s * up(k), 0); wave.push(k, phase, swing * high); nor.push(0, 0, 1); col.push(c.r, c.g, c.b); } }
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aWave', wave, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); return g;
}
function joinFlags(list) {   // like merge(), but keeps aWave
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color', 'aWave']) { const n = list.reduce((s, x) => s + x.attributes[k].array.length, 0), a = new Float32Array(n); let o = 0; for (const x of list) { a.set(x.attributes[k].array, o); o += x.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, 3)); } return g;
}

// A string: always at least about a pixel wide, so it doesn't break up far away.
const CORD_V = /* glsl */`
attribute vec3 aDir; attribute float aSide; uniform float uW; varying float vFar;
void main() {
  vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; float d = length(eye - position);
  vec3 side = normalize(cross(aDir, eye - position)), transformed = position + side * aSide * max(uW, d * 0.00075); vFar = smoothstep(260.0, 900.0, d);
  #include <project_vertex>
}`;
const CORD_F = 'uniform vec3 uCol; varying float vFar; void main() { gl_FragColor = vec4(uCol, 1.0 - 0.8 * vFar);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
function cord(pts, color = '#6b5a48', w = 0.05) {
  const pos = [], dir = [], side = [], idx = [];
  pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); for (const s of [-1, 1]) { pos.push(...p); dir.push(...d); side.push(s); } if (i) { const k = 2 * i; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uW: { value: w }, uCol: { value: new THREE.Color(color) } }, vertexShader: CORD_V, fragmentShader: CORD_F, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.frustumCulled = false; return m;
}

// ---------- Light ----------
// Lamps, the pools of light under them, and their reflections on the water: light that is added to what is there. It writes
// no alpha, because the sky pass reads that as "something stands here". list: { p: [x, y, z] world, size, color, kind,
// beat (runs in order, 0..1), from (0..1: how dark it must be) } · kind 0 a glow, 1 a pool on the ground, 2 a streak on the water.
const GLOW_V = /* glsl */`
attribute vec2 aC; attribute vec4 aS; attribute vec3 aCol; uniform float uOn, uT; varying vec2 vC; varying vec3 vCol; varying float vK;
void main() {
  vec3 up = normalize(position), transformed = position; vC = aC; vK = aS.w;
  float beat = aS.y < 0.0 ? 1.0 : 0.12 + 1.5 * pow(max(0.0, 1.0 - fract(uT * 0.9 - aS.y) * 3.0), 1.5);   // a light that runs along the row
  if (aS.w > 1.5) { vec3 to = cameraPosition - position; to = normalize(to - up * dot(to, up)); transformed += to * (aC.y * 0.5 + 0.5) * aS.x * 9.0 + cross(up, to) * aC.x * aS.x; }
  else if (aS.w > 0.5) { vec3 a = normalize(cross(up, vec3(0.31, 0.52, 0.79))); transformed += (a * aC.x + cross(up, a) * aC.y) * aS.x; }
  #include <project_vertex>
  if (aS.w < 0.5) {
    float d = length(mvPosition.xyz), s = max(aS.x, d * 0.0042); mvPosition.xyz *= 1.0 - min(0.4, s * 0.55 / d); mvPosition.xy += aC * s; gl_Position = projectionMatrix * mvPosition;
  }
  vCol = aCol * beat * smoothstep(aS.z, aS.z + 0.35, uOn);
}`;
const GLOW_F = /* glsl */`
uniform float uT; varying vec2 vC; varying vec3 vCol; varying float vK;
void main() {
  float r = length(vC), k = max(0.0, 1.0 - r), a;
  if (vK < 0.5) a = pow(k, 2.6) * 0.9 + 1.5 * exp(-r * r * 90.0);
  else if (vK < 1.5) a = pow(k, 1.5) * 0.42;
  else {   // broken into glints of different widths, that drift; far away they melt into one streak
    float y = vC.y * 0.5 + 0.5, n = y * 10.0 - uT * 0.5, i = floor(n), f = n - i, h = fract(sin(i * 12.9898 + 4.1) * 43758.5453), x = (vC.x + (h - 0.5) * 0.45) / (0.38 + 0.5 * h);
    float glint = pow(max(0.0, 1.0 - x * x), 1.4) * smoothstep(0.0, 0.42, f) * smoothstep(1.0, 0.5, f), all = pow(max(0.0, 1.0 - vC.x * vC.x), 2.0) * 0.4;
    a = mix(glint, all, smoothstep(0.35, 0.9, fwidth(y * 10.0))) * (1.0 - y) * smoothstep(0.0, 0.05, y) * 0.55;
  }
  if (a < 0.002) discard;
  gl_FragColor = vec4(vCol * a, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
function glows(list) {
  const pos = [], c = [], s = [], col = [], idx = [], C = new THREE.Color();
  list.forEach((o, i) => { C.set(o.color || '#ffb75e'); const k = o.gain ?? 1; for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { pos.push(...o.p); c.push(x, y); s.push(o.size, o.beat ?? -1, o.from ?? 0.1, o.kind || 0); col.push(C.r * k, C.g * k, C.b * k); } const j = 4 * i; idx.push(j, j + 1, j + 2, j + 2, j + 1, j + 3); });
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', pos, 3], ['aC', c, 2], ['aS', s, 4], ['aCol', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(idx);
  const u = { uOn: { value: 0 }, uT }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: GLOW_V, fragmentShader: GLOW_F, side: THREE.DoubleSide, ...ADD }));
  m.frustumCulled = false; m.renderOrder = 7; m.matrixAutoUpdate = false; m.set = v => { u.uOn.value = v; m.visible = v > 0.02; }; m.set(0); return m;
}

// Paper lanterns on posts: a warm paper ball with a red cap, lit from inside at night.
function lanternGeo(high = 3.4) {
  const V2 = (x, y) => new THREE.Vector2(x, y), ball = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return V2(Math.max(0.16, Math.sin(a) * 0.52) * (i % 2 ? 1 : 0.93), high - Math.cos(a) * 0.62); });
  const post = merge([prep(new THREE.CylinderGeometry(0.09, 0.13, high - 0.6, 6).translate(0, (high - 0.6) / 2, 0), INK.wood), prep(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 8).translate(0, high - 0.66, 0), INK.redDark), prep(new THREE.ConeGeometry(0.34, 0.3, 8).translate(0, high + 0.76, 0), INK.redDark)]);
  return { post, ball: paint(new THREE.LatheGeometry(ball, 12), '#fff0cf') };
}
const lampMat = () => new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffab4a', emissiveIntensity: 0 });
function lanterns(parent, frames, high) {
  const g = lanternGeo(high), glow = lampMat(), a = new THREE.InstancedMesh(g.post, mats.toy, frames.length), b = new THREE.InstancedMesh(g.ball, glow, frames.length);
  frames.forEach((m, i) => { a.setMatrixAt(i, m); b.setMatrixAt(i, m); }); a.castShadow = true; parent.add(a, b); return v => { glow.emissiveIntensity = 0.05 + 1.5 * v; };
}

// ---------- One stage: made when it is first needed, hidden the rest of the time ----------
class Stage {
  constructor(o) { Object.assign(this, o); this.group = null; this.items = []; this.t = 0; }
  show() { if (!this.group) { this.group = new THREE.Group(); this.make(this.group); this.scene.add(this.group); } this.group.visible = true; this.last = null; }
  hide() { if (this.group) this.group.visible = false; }
  // Called every frame: each thing gets the state the rules give it. A flight that starts over puts them all back.
  animate(m, tAll, dt, plane, camera) {
    if (!this.group?.visible) return;
    uT.value = tAll % 1000; const back = this.last == null || m.t < this.last - 1e-6; this.last = m.t;
    for (const it of this.items) {
      const st = it.state(m); if (back || it.st === undefined) { it.st = st; it.since = st === 'open' ? -1 : 99; it.reset?.(st); } else if (st !== it.st) { it.st = st; it.since = 0; it.change?.(st, plane, m); }
      if (it.since >= 0) it.since += dt;
      const d = it.at ? camera.position.distanceTo(it.at) : 0; const near = d < (it.far || 3500); if (it.group) it.group.visible = near; if (it.base) it.base.visible = near; if (near) it.step?.(dt, tAll, plane, camera, m, d);
    }
  }
}

// The smoke puffs and the propeller's disc (fx.js, plane.js) shine a little by themselves, which is right by day. On the night
// side they are turned down with the light; leaving the mission turns them up again.
class Dimmer {
  constructor(scene) {
    this.k = 1; this.list = [];
    for (const o of scene.children) { const m = o.material; if (o.isMesh && m.isMeshLambertMaterial && m.transparent && !m.depthWrite && m.emissiveIntensity > 0.3) this.list.push({ m, e: m.emissiveIntensity }); }
    scene.traverse(o => { const m = o.material; if (o.isMesh && m.isMeshBasicMaterial && m.transparent && !m.depthWrite && o.geometry.type === 'CircleGeometry') this.list.push({ m, c: m.color.clone() }); });
  }
  set(k) { if (Math.abs(k - this.k) < 0.01) return; this.k = k; for (const { m, e, c } of this.list) if (c) m.color.copy(c).multiplyScalar(k); else m.emissiveIntensity = e * k; }
}

// ---------- Mission 2 ----------
// The jet stream to be seen: blue ribbons that run past the plane with the tail wind (mission.breeze, mission.blow). They
// travel along: whoever is left behind is laid out again far ahead, where a ribbon is still too thin to be seen.
class TailWind {
  constructor(parent, n = 84) {
    const r = this.r = rng(520); this.list = Array.from({ length: n }, () => ({ p: [0, 0, 0], way: [1, 0, 0], phase: r(), pace: 0.75 + r() * 0.5, length: 22 + r() * 22, half: 1.0 + r() * 0.9 }));
    this.set = new Ribbons(this.list, PUSH.good, { uT }); this.set.mesh.visible = false; parent.add(this.set.mesh); this.flow = 0;
  }
  lay(i, u, way, alt, d) {   // ribbon i, d metres ahead of the plane
    const r = this.r, o = this.list[i], on = unit(ahead(u, way, d)), to = toward(on, unit(ahead(u, way, d + 300))), w = (r() * 2 - 1) * 115, side = Math.abs(w) < 15 ? Math.sign(w || 1) * (15 + r() * 22) : w, dir = unit(ahead(on, cross(to, on), side));
    o.p = at(dir, Math.max(alt + (r() - 0.5) * 80, Math.max(WATER, heightDir(...dir)) + 16)); o.way = to; this.set.move(i, o.p, to);
  }
  step(m, dt, plane) {
    const k = m.breeze || 0, S = this.set; S.mesh.visible = k > 1; if (k <= 1) { this.laid = false; return; }
    const u = [plane.up.x, plane.up.y, plane.up.z], me = at(u, plane.alt), way = m.blow; if (this.me && Math.hypot(me[0] - this.me[0], me[1] - this.me[1], me[2] - this.me[2]) > 250) this.laid = false; this.me = me; this.flow += k * dt;   // a jump (a new try): all of them afresh
    S.flow = this.flow; S.wide = clamp(k / 16, 0, 1);
    for (let i = 0; i < this.list.length; i++) { const p = this.list[i].p, d = (p[0] - me[0]) * way[0] + (p[1] - me[1]) * way[1] + (p[2] - me[2]) * way[2]; if (!this.laid) this.lay(i, u, way, plane.alt, -200 + 1300 * (i + this.r()) / this.list.length); else if (d < -240 || d > 1500) this.lay(i, u, way, plane.alt, 1020 + this.r() * 80); }
    this.laid = true; const [lat, lon] = geoOfDir(...u); S.day = 1 - 0.6 * nightAt(lat, lon);
  }
}
const BIG = 3.5;   // the kites, larger than life
const FLAGS = [INK.red, INK.cream, INK.gold, '#3d8fd6'];

export class AroundStage extends Stage {
  // whole: with the kites and the balloon; without them it is only the places to land at night, for free flight.
  make(G) {
    if (this.whole !== false) { for (const s of KITES) this.items.push(this.kite(G, s)); this.items.push(this.balloon(G, STOPS[6])); this.wind = new TailWind(G); }
    this.items.push(this.strip(G), this.ship(G), this.homeLamps(G));
  }
  hide() { super.hide(); this.dimmer?.set(1); }
  animate(m, tAll, dt, plane, camera) {
    super.animate(m, tAll, dt, plane, camera); if (!plane.up) return; this.wind?.step(m, dt, plane);
    const [lat, lon] = geoOfDir(plane.up.x, plane.up.y, plane.up.z); (this.dimmer ||= new Dimmer(this.scene)).set(1 - 0.88 * nightAt(lat, lon));
  }

  // A box kite with its instruments, high on a string with little flags. The string is tied to a buoy, or to a winch on land.
  kite(G, S) {
    const g = new THREE.Group(), right = cross(S.way, S.dir), h0 = S.alt; G.add(g);
    // The anchor: downwind, so the string slants away behind the kite.
    const foot = unit(ahead(ahead(S.dir, S.way, h0 * 0.34), right, h0 * 0.2)), land = heightDir(...foot) > WATER + 0.3, gy = land ? meshHeightDir(...foot) : WATER;
    const F = frame(S.dir, S.way, S.alt), A = V(at(foot, gy + (land ? 1.1 : 3.4))).applyMatrix4(F.clone().invert());   // the anchor in the kite's frame
    fix(g, F);
    const flyer = new THREE.Group(), M = this.models.kite; g.add(flyer);
    const body = mesh(M ? M.geo : prep(new THREE.BoxGeometry(2.6, 1.1, 1.1), INK.red), M ? M.mat : mats.toyFlat); body.scale.setScalar(BIG); body.rotation.y = -Math.PI / 2; flyer.add(body);   // its long side across the way in
    const line = new THREE.Group(); line.position.copy(A); g.add(line);
    const K = new THREE.Vector3(0, -0.9 * BIG, 0).sub(A), pts = [], P = k => [K.x * (1 - k), K.y * (1 - k) - h0 * 0.09 * 4 * k * (1 - k), K.z * (1 - k)], flags = [];
    for (let i = 0; i <= 24; i++) pts.push(P(i / 24)); line.add(cord(pts, '#8a6f52', 0.05));
    const n = Math.round(clamp(h0 / 8.5, 7, 17)); for (let i = 1; i <= n; i++) { const p = P(i / (n + 1.4) * 0.86); flags.push(pennant(2.5, 1.5, FLAGS[i % 4], i * 1.7).translate(...p)); }
    line.add(mesh(joinFlags(flags), flutterMat(), false));
    const base = new THREE.Group(); G.add(base); fix(base, frame(foot, unit(toward(foot, S.dir)), gy));
    if (land) base.add(mesh(merge([box(3, 0.5, 2.2, 0, 0.25, 0, INK.wood), prep(new THREE.CylinderGeometry(0.6, 0.6, 1.6, 12).rotateX(Math.PI / 2).translate(0, 1.1, 0), INK.red), box(0.25, 1.4, 0.25, 0, 0.9, 1, INK.trunk), box(0.25, 1.4, 0.25, 0, 0.9, -1, INK.trunk)]), mats.toy));
    else if (this.models.buoy) { const b = mesh(this.models.buoy.geo, this.models.buoy.mat); b.scale.setScalar(1.35); base.add(b); this.buoys = (this.buoys || []).concat(b); }
    const at1 = V(at(S.dir, S.alt)), glow = glows([{ p: at(S.dir, S.alt - 1.45 * BIG), size: 9, color: '#ffb45a', gain: 0.9 }, { p: at(S.dir, S.alt), size: 17, color: '#ff8a4a', gain: 0.22 }]); G.add(glow);
    const seed = S.i * 2.1;
    return { group: g, base, at: at1, far: 3200, state: m => m.stops[S.i],
      reset(st) { flyer.position.set(0, 0, 0); flyer.scale.setScalar(1); line.scale.set(1, 1, 1); g.visible = true; this.gone = st === 'hit'; },
      change() { this.gone = false; },
      step(dt, t, plane, camera, m, d) {
        const on = this.st === 'hit' ? 0 : nightAt(S.lat, S.lon);
        if (this.st !== 'hit') { flyer.position.set(Math.sin(t * 0.5 + seed) * 0.8, Math.sin(t * 0.83 + seed) * 0.7, Math.sin(t * 0.37 + seed) * 1.2); flyer.rotation.set(Math.sin(t * 0.7 + seed) * 0.08, Math.sin(t * 0.31 + seed) * 0.12, 0.12 + Math.sin(t * 0.9 + seed) * 0.05); }
        else {   // caught: it lets go of its string and whirls up and away
          const k = this.gone ? 9 : this.since; flyer.visible = line.visible = k < 4.5; flyer.position.set(k * 9, k * 5 + k * k * 3.2, Math.sin(k * 3) * 4); flyer.rotation.set(Math.sin(k * 4) * 0.5, k * 5.5, Math.cos(k * 3) * 0.4); flyer.scale.setScalar(clamp((4.4 - k) / 1.6, 0.001, 1)); line.scale.y = Math.max(0.02, 1 - k * k * 0.9);
        }
        if (this.st !== 'hit') flyer.visible = line.visible = true;
        glow.set(d < 3100 ? on * (0.92 + 0.08 * Math.sin(t * 9 + seed)) : 0);
      } };
  }

  // The floating strip: planks on floats, on the other side of the Earth from home. Lanterns along both sides, a
  // row of lit buoys leading in, the keepers' hut with its fuel drums, and a light tower that sweeps the sea.
  strip(G) {
    const L = LAMPS, g = new THREE.Group(), top = DECK_TOP, r = rng(77); G.add(g); fix(g, frame(L.at, L.along, top));
    const place = (geo, s, y = 0, w = 0, yaw = 0) => geo.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw)).applyMatrix4(new THREE.Matrix4().makeRotationZ(-s / R).setPosition(Math.sin(s / R) * (R + top + y), Math.cos(s / R) * (R + top + y) - (R + top), w));
    const world = (s, w, y) => { const d = unit(ahead(ahead(L.at, L.along, s), L.right, w)); return at(d, top + y); };
    const WOOD = ['#cfa06c', '#c39460', '#d8ad79', '#bb8b58'], deck = [], half = L.half;
    for (let s = L.s0, i = 0; s < L.s1 - 0.1; s += 2.5, i++) deck.push(place(prep(new THREE.BoxGeometry(2.42, 0.3, half * 2 - (i % 3) * 0.12).translate(0, -0.15, 0), WOOD[(r() * 4) | 0]), s + 1.25));
    for (let s = L.s0; s < L.s1 - 0.1; s += 10) for (const w of [-1, 1]) {
      deck.push(place(prep(new THREE.BoxGeometry(9.9, 0.42, 0.5).translate(0, 0.16, 0), (s / 10) & 1 ? '#f6efe0' : INK.red), s + 5, 0, w * (half + 0.1)));
      deck.push(place(prep(new THREE.CylinderGeometry(1.15, 1.15, 7.6, 10).rotateZ(Math.PI / 2).translate(0, -1.55, 0), (s / 10) & 1 ? '#3d8fd6' : '#f6efe0'), s + 5, 0, w * (half - 0.9)));
      deck.push(place(prep(new THREE.BoxGeometry(9.6, 0.05, 1.1).translate(0, WATER + 0.16 - top, 0), '#f4fbff'), s + 5, 0, w * (half + 0.9)));   // foam along the floats
    }
    // White paint: bars at both ends, dashes down the middle.
    const marks = [], quad = (len, wide, color) => prep(new THREE.PlaneGeometry(len, wide).rotateX(-Math.PI / 2), color);
    for (const e of [L.s0 + 8, L.s1 - 8]) for (let w = -half + 2; w < half - 1; w += 3.1) marks.push(place(quad(9, 1.5, '#ffffff'), e, 0.05, w));
    for (let s = L.s0 + 62; s < L.s1 - 20; s += 22) marks.push(place(quad(10, 0.7, '#ffffff'), s, 0.05));
    const flat = m => { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; return m; };
    const paintM = flat(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffd9a0', emissiveIntensity: 0 }));
    g.add(mesh(merge(deck), mats.toy), mesh(merge(marks), paintM, false));
    const sign = mesh(place(new THREE.PlaneGeometry(23, 15).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), L.s0 + 32, 0.06), flat(new THREE.MeshLambertMaterial({ map: signTexture(), transparent: true, depthWrite: false, emissive: '#ffd9a0', emissiveIntensity: 0 })), false); sign.receiveShadow = false; g.add(sign);

    // The keepers' float beside it.
    const side = -half - 11, hut = [], tin = [];
    for (let i = 0; i < 12; i++) hut.push(place(prep(new THREE.BoxGeometry(2.4, 0.3, 17).translate(0, -0.15, 0), WOOD[(r() * 4) | 0]), -14 + i * 2.5, 0, side)); for (const x of [-13, -4, 5, 14]) hut.push(place(prep(new THREE.CylinderGeometry(1.15, 1.15, 16, 10).rotateX(Math.PI / 2).translate(0, -1.55, 0), INK.red), x, 0, side));
    hut.push(place(box(7, 3.4, 5, 0, 1.7, 0, INK.cream), -8, 0, side - 4), place(slab([[-4.2, 0], [4.2, 0], [0, 2.6]].map(([x, y]) => new THREE.Vector2(x, y)), 6.4, INK.red, 0.12).rotateY(Math.PI / 2).translate(0, 3.3, 0).rotateY(Math.PI / 2), -8, 0, side - 4), place(box(1.3, 2.3, 0.2, 0, 1.15, 2.55, INK.trunk), -8, 0, side - 4));
    for (let i = 0; i < 9; i++) tin.push(place(prep(new THREE.CylinderGeometry(0.62, 0.62, 1.7, 12).translate(0, 0.85 + (i > 6 ? 1.72 : 0), 0), [INK.red, '#3d8fd6', INK.gold][i % 3]), 0.5 + (i % 7) * 1.4 + (i > 6 ? 0.7 : 0), 0, side + 5));
    // The light tower: three red and white drums, a railing, and a lamp room.
    const TX = 11, TZ = side - 3; for (let i = 0; i < 4; i++) hut.push(place(prep(new THREE.CylinderGeometry(1.75 - i * 0.22 - 0.2, 1.75 - i * 0.22, 3.2, 14).translate(0, 1.6 + i * 3.2, 0), i % 2 ? INK.cream : INK.red), TX, 0, TZ)); hut.push(place(prep(new THREE.CylinderGeometry(1.7, 1.5, 0.35, 14).translate(0, 12.9, 0), INK.ink), TX, 0, TZ), place(prep(new THREE.ConeGeometry(1.35, 1.3, 14).translate(0, 15.6, 0), INK.red), TX, 0, TZ));
    g.add(mesh(merge([...hut, ...tin]), mats.toy)); const room = lampMat(), win = lampMat(); g.add(mesh(place(paint(new THREE.CylinderGeometry(0.85, 0.85, 1.8, 14).translate(0, 14, 0), '#ffe9b8'), TX, 0, TZ), room, false));
    g.add(mesh(merge([[-2.3, 2.55], [2.3, 2.55]].map(([x, z]) => place(box(1.2, 1.1, 0.12, x, 1.9, z, '#ffe2a0'), -8, 0, side - 4)).concat([-1.2, 1.2].map(z => place(box(0.12, 1.1, 1.2, -3.55, 1.9, z, '#ffe2a0'), -8, 0, side - 4)))), win, false));
    // The gangway and a windsock.
    g.add(mesh(place(box(3, 0.2, 4, 0, -0.1, 0, WOOD[1]), 0, 0, -half - 1.6), mats.toy)); const pole = new THREE.Group(); pole.add(mesh(prep(new THREE.CylinderGeometry(0.08, 0.1, 7, 6).translate(0, 3.5, 0), INK.cream), mats.toy), mesh(sock(), flutterMat(0.25), false)); g.add(pole); pole.position.set(15.2, 0, side + 6.5);

    // Lanterns and their light.
    const fr = [], F = (s, w, y = 0) => new THREE.Matrix4().makeRotationZ(-s / R).setPosition(Math.sin(s / R) * (R + top + y), Math.cos(s / R) * (R + top + y) - (R + top), w), light = [], WARM = '#ffb45a';
    const lamp = (s, w, color = WARM) => { fr.push(F(s, w)); light.push({ p: world(s, w, 3.4), size: 5.2, color, gain: 1.05 }, { p: world(s, w * 0.72, 0.09), size: 8.5, color, kind: 1, gain: 0.95 }, { p: world(s, w + Math.sign(w) * 2.2, WATER + 0.3 - top), size: 1.7, color, kind: 2, gain: 1.1 }); };
    for (let s = L.s0 + 4; s <= L.s1 - 3; s += 332 / 18) for (const w of [-half - 0.1, half + 0.1]) lamp(s, w);
    // Green where the strip begins, red where it ends.
    for (let w = -10.4; w < 11; w += 2.6) { light.push({ p: world(L.s0 - 0.4, w, 0.5), size: 2.1, color: '#5dff8a', gain: 1.1 }, { p: world(L.s1 + 0.4, w, 0.5), size: 2.1, color: '#ff5a44', gain: 1.1 }); }
    const setBalls = lanterns(g, fr);
    // Lights that lead in, running toward the strip: buoys on the sea, lanterns on the shore before it.
    const B = this.models.buoy, buoy = [], shore = []; for (let i = 0; i < 9; i++) {
      const s = L.s0 - 45 - i * 42, h = meshHeightDir(...unit(ahead(L.at, L.along, s))), land = h > WATER - 0.4, y = (land ? h + 4.4 : WATER + 5) - top, c = { color: '#fff0c8', beat: i / 9 };
      if (land) shore.push(F(s, 0, h - top)); else buoy.push([s, 0]);
      light.push({ ...c, p: world(s, 0, y), size: 6, gain: 1.15 }, land ? { ...c, p: world(s, 0, h - top + 0.35), size: 4.6, kind: 1, gain: 0.8 } : { ...c, p: world(s, 0, WATER + 0.3 - top), size: 1.8, kind: 2 });
    }
    const setShore = lanterns(g, shore, 4.4);
    if (B) { const im = new THREE.InstancedMesh(B.geo, B.mat, buoy.length); buoy.forEach(([s], i) => im.setMatrixAt(i, F(s, 0, WATER - top + 0.05).multiply(new THREE.Matrix4().makeScale(1.3, 1.3, 1.3)))); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(buoy.length * 3).fill(1), 3); im.castShadow = true; g.add(im); }
    light.push({ p: world(TX, TZ, 14), size: 11, color: '#ffe2a0', gain: 1.1 }, { p: world(-8, side - 1, 2), size: 7, color: '#ffbf6a', gain: 0.6 }, { p: world(-8, side, 0.1), size: 9, color: '#ffbf6a', kind: 1, gain: 0.8 });
    const glow = glows(light), back = g.matrix.clone().invert(); G.add(glow);
    const beam = sweep(170), flash = glows([{ p: world(TX, TZ, 14), size: 30, color: '#ffe9b8', gain: 1.2, from: 0 }]), eye = new THREE.Vector3(); beam.position.set(Math.sin(TX / R) * (R + top), 14, TZ); g.add(beam); G.add(flash);
    const [lat, lon] = geoOfDir(...L.at);
    return { group: g, at: V(at(L.at, 10)), far: 5200, state: m => m.stops?.[3] || 'open',
      step(dt, t, plane, camera, m, d) { const n = nightAt(lat, lon); glow.set(d < 5100 ? n : 0); setBalls(n); setShore(n); room.emissiveIntensity = 0.1 + 2.2 * n; win.emissiveIntensity = 0.05 + 1.6 * n; paintM.emissiveIntensity = sign.material.emissiveIntensity = 0.3 * n; beam.visible = n > 0.05; beam.rotation.y = -t * 1.1; beam.material.uniforms.uOn.value = n;
        eye.copy(camera.position).applyMatrix4(back).sub(beam.position); flash.set(d < 5100 ? 0.35 * n * Math.max(0, Math.cos(Math.atan2(-eye.z, eye.x) - beam.rotation.y)) ** 60 : 0);   // it flashes when it sweeps over you
        pole.children[1].rotation.y = Math.sin(t * 0.3) * 0.2; } };
  }

  // The weather balloon over the Andes. Caught, it climbs away and swells, as the thinner air presses on it less, until it
  // pops; the box comes down on its little red parachute.
  balloon(G, S) {
    const g = new THREE.Group(); G.add(g); fix(g, frame(S.dir, S.way, S.alt)); const up = new THREE.Group(), ball = new THREE.Group(), box1 = new THREE.Group(), r0 = 6.6; g.add(up); up.add(ball, box1);
    const pts = Array.from({ length: 17 }, (_, i) => { const a = Math.PI * i / 16, k = Math.cos(a); return new THREE.Vector2(Math.sin(a) * (1 - 0.12 * smooth(0.2, 1, k)) * r0, -k * r0 * (k > 0 ? 1.16 : 1)); });
    const skin = paint(new THREE.LatheGeometry(pts, 28), '#fdf6e8'), p = skin.attributes.position, c = skin.attributes.color, red = new THREE.Color(INK.red), cr = new THREE.Color('#fdf6e8');
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / r0, k = Math.abs(y + 0.02) < 0.14 ? red : cr; c.setXYZ(i, k.r, k.g, k.b); }
    const skinM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, emissive: '#fff4e0', emissiveIntensity: 0.12 }); ball.add(mesh(skin, skinM), mesh(prep(new THREE.CylinderGeometry(0.3, 0.45, 0.8, 8).translate(0, -r0 * 1.2, 0), INK.redDark), mats.toy));
    box1.add(cord([[0, -r0 * 1.2, 0], [0, -20, 0]], '#8a6f52', 0.05), mesh(merge([box(1.7, 1.5, 1.7, 0, -20.8, 0, '#fdf6e8'), box(1.76, 0.4, 1.76, 0, -20.7, 0, INK.red), prep(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 5).rotateZ(1.2).translate(1.4, -20.5, 0), INK.ink)]), mats.toyFlat));
    // The parachute: a folded cone at first, an open dome when it is needed.
    const N = 12, dome = new THREE.SphereGeometry(2.6, N * 2, 6, 0, TAU, 0, Math.PI * 0.42).toNonIndexed(), dp = dome.attributes.position, dc = new Float32Array(dp.count * 3); for (let i = 0; i < dp.count; i += 3) { const a = Math.atan2(dp.getZ(i) + dp.getZ(i + 1) + dp.getZ(i + 2), dp.getX(i) + dp.getX(i + 1) + dp.getX(i + 2)), k = Math.floor((a / TAU + 1) * N) % 2 ? red : cr; for (let j = 0; j < 3; j++) { dc[3 * (i + j)] = k.r; dc[3 * (i + j) + 1] = k.g; dc[3 * (i + j) + 2] = k.b; } }
    dome.setAttribute('color', new THREE.BufferAttribute(dc, 3)); dome.computeVertexNormals(); const para = new THREE.Group(); para.position.y = -15.2; para.add(mesh(dome, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), false)); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; para.add(cord([[Math.cos(a) * 2.5, 0.6, Math.sin(a) * 2.5], [0, -4.8, 0]], '#8a6f52', 0.03)); } box1.add(para);
    const scraps = new Scraps(G, 26, [INK.cream, '#fdf6e8', INK.red]), self = this;
    return { group: g, at: V(at(S.dir, S.alt)), far: 3600, state: m => m.stops[S.i],
      reset(st) { up.position.set(0, 0, 0); ball.visible = st !== 'hit'; box1.visible = st !== 'hit'; ball.scale.setScalar(1); box1.position.set(0, 0, 0); this.popped = st === 'hit'; },
      step(dt, t) {
        scraps.step(dt); const k = this.since; para.scale.setScalar(this.popped ? 1 : 0.24); para.scale.y = this.popped ? 1 : 0.9;
        if (this.st !== 'hit' || k > 60) { up.position.set(Math.sin(t * 0.4) * 1.5, Math.sin(t * 0.6) * 1.2, Math.cos(t * 0.33) * 1.5); return; }
        if (k < POP) { up.position.y = k * 2 + k * k * 0.5; ball.scale.setScalar(1 + 0.7 * (k / POP) ** 1.6 + (k > POP - 0.7 ? Math.sin(k * 60) * 0.02 : 0)); skinM.emissiveIntensity = 0.12 + 0.12 * k; }
        else {
          if (!this.popped) { this.popped = true; ball.visible = false; const w = new THREE.Vector3(0, up.position.y, 0).applyMatrix4(g.matrix); scraps.burst(w, r0 * 1.5, new THREE.Vector3(), 13); self.sound?.()?.play('pop', 0.9); }
          box1.position.y -= dt * 3.4; box1.position.x = Math.sin(t * 1.1) * 1.2; box1.rotation.z = Math.sin(t * 1.1) * 0.12; box1.visible = k < 50;
        }
      } };
  }

  // A cargo ship, half-way across the Pacific.
  ship(G) {
    const g = new THREE.Group(), dir = SHIP, way = toward(dir, STOPS[5].dir), side = unit(ahead(dir, cross(way, dir), 60)); G.add(g); fix(g, frame(side, unit(toward(side, STOPS[5].dir)), WATER - 1.2)); const M = this.models.ship, hull = new THREE.Group(); g.add(hull); g.matrix.scale(new THREE.Vector3(1.7, 1.7, 1.7)); if (M) hull.add(mesh(M.geo, M.mat));
    // Its wake: a white V.
    const wake = []; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) wake.push(prep(new THREE.PlaneGeometry(6.5 - i * 0.3, 1.5 - i * 0.1).rotateX(-Math.PI / 2).rotateY(s * 0.24).translate(14 - i * 7.4, 1.45, s * (2.6 + i * 1.8)), '#f4fbff')); g.add(mesh(merge(wake), mats.toy, false));
    return { group: g, at: V(at(side, 5)), far: 3600, state: () => 'open', step(dt, t) { hull.rotation.set(Math.sin(t * 0.7) * 0.025, 0, Math.sin(t * 0.5) * 0.018); hull.position.y = Math.sin(t * 0.6) * 0.25; } };
  }

  // Lanterns along the home strip, for those who come home after sunset.
  homeLamps(G) {
    const fr = [], light = [], [lat, lon] = geoOfDir(0, 1, 0), g = new THREE.Group(); G.add(g);
    for (let s = -58; s <= 300; s += 25.5) for (const w of [-15.6, 15.6]) {
      const m = frameAt(s, w, null, -0.05); fr.push(m); const u = p => { const x = new THREE.Vector3(...p).applyMatrix4(m); return [x.x, x.y, x.z]; };
      light.push({ p: u([0, 2.2, 0]), size: 4.6, gain: 1 }, { p: u([0, 0.35, w > 0 ? -2.5 : 2.5]), size: 8, kind: 1, gain: 0.8 });
    }
    const set = lanterns(g, fr, 2.2), glow = glows(light); G.add(glow);
    return { group: g, at: V(at([0, 1, 0], 5)), far: 4000, state: () => 'open', step(dt, t, plane, camera, m, d) { const n = nightAt(lat, lon); set(n); glow.set(d < 3900 ? n : 0); } };
  }
}

// The word on the planks, to be read while flying in low.
function signTexture() {
  const c = document.createElement('canvas'), t = new THREE.CanvasTexture(c); c.width = 1024; c.height = 640; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => { const g = c.getContext('2d'); g.clearRect(0, 0, 1024, 640); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.save(); g.scale(1, 2.1); g.font = '700 205px Fredoka, sans-serif'; g.fillText(tongue('HALFWAY'), 512, 170, 1000); g.restore(); g.font = '700 118px Fredoka, sans-serif'; g.fillText(tongue(`HOME: ${Math.round(2 * R / 1000)} KM DOWN`), 512, 560, 1000); t.needsUpdate = true; };
  draw(); document.fonts?.load('700 100px Fredoka').then(draw).catch(() => {}); onLang(draw); return t;
}
// A striped windsock on its pole, blowing along +x.
function sock() {
  const list = []; for (let i = 0; i < 5; i++) { const a = 0.55 - i * 0.07, g = new THREE.CylinderGeometry(a - 0.07, a, 0.8, 10, 1, true).rotateZ(-Math.PI / 2).translate(0.5 + i * 0.8, 6.6, 0).toNonIndexed(); paint(g, i % 2 ? INK.cream : INK.red); const n = g.attributes.position.count, w = new Float32Array(n * 3); for (let k = 0; k < n; k++) { w[3 * k] = g.attributes.position.getX(k) / 4.2; w[3 * k + 1] = 0; w[3 * k + 2] = 0.12; } g.setAttribute('aWave', new THREE.BufferAttribute(w, 3)); list.push(g); }
  return joinFlags(list);
}
// The sweeping beam of the light tower: two crossed fans of light, one lying, one standing. Each shines as much as it
// faces the eye, so together they look like one round beam from every side.
function sweep(len) {
  const pos = [], nor = [], quad = (a, b) => { for (const [x, y] of [[0, -1], [1, -1], [0, 1], [0, 1], [1, -1], [1, 1]]) { const w = 0.5 + x * len * 0.055; pos.push(x * len, y * w * a, y * w * b); nor.push(0, b, a); } }; quad(1, 0); quad(0, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uOn: { value: 0 } }, side: THREE.DoubleSide, ...ADD,
    vertexShader: 'varying vec3 vP, vN, vE; void main() { vec3 transformed = position; vP = position; vN = normal; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position;\n#include <project_vertex>\n}',
    fragmentShader: `uniform float uOn; varying vec3 vP, vN, vE;
void main() {
  float x = vP.x / ${len.toFixed(1)}, y = (vP.y + vP.z) / (0.5 + vP.x * 0.055), f = dot(vE.yz, vN.yz) / max(1e-3, length(vE.yz));
  float a = pow(max(0.0, 1.0 - x), 1.7) * pow(max(0.0, 1.0 - y * y), 1.5) * f * f * 0.42 * uOn; gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * a, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })); m.renderOrder = 7; m.frustumCulled = false; return m;
}

// ---------- Scraps of paper ----------
class Scraps {
  constructor(parent, max, colors) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.32, 0, 0.42, -0.5, 0, 0.5, 0.3, 0.1, -0.5, -0.32, 0, 0.5, 0.3, 0.1, -0.34, 0.5, 0.06], 3)); g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.12 }), max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.castShadow = false; parent.add(this.mesh); this.max = max; this.list = [];
    const c = new THREE.Color(); for (let i = 0; i < max; i++) this.mesh.setColorAt(i, c.set(colors[i % colors.length]));
  }
  // From a ball of radius r around a place, thrown with `push` plus up to `burst` m/s any way.
  burst(p, r, push, burst, size = 1) {
    this.list.length = 0; const up = p.clone().normalize();
    for (let i = 0; i < this.max; i++) { const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), k = 0.35 + 0.65 * Math.random(); this.list.push({ p: p.clone().addScaledVector(d, r * k), v: push.clone().multiplyScalar(0.3 + Math.random() * 0.7).addScaledVector(d, burst * (0.3 + 0.7 * Math.random())), a: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 3 + Math.random() * 9, s: size * (0.5 + Math.random() * 1.3), up }); }
    this.t = 0; this.life = 6.5;
  }
  step(dt) {
    if (!this.list.length) { this.mesh.count = 0; return; } this.t += dt; if (this.t > this.life) { this.list.length = 0; this.mesh.count = 0; return; }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), keep = Math.exp(-1.5 * dt), fade = clamp((this.life - this.t) / 1.2, 0, 1);
    this.list.forEach((o, i) => { o.v.multiplyScalar(keep).addScaledVector(o.up, -3.2 * dt); o.p.addScaledVector(o.v, dt).addScaledVector(o.a, Math.sin(this.t * 4 + i) * dt * 1.6); this.mesh.setMatrixAt(i, M.compose(o.p, Q.setFromAxisAngle(o.a, this.t * o.w + i), S.setScalar(Math.max(o.s * fade, 1e-3)))); });
    this.mesh.count = this.list.length; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- Mission 3 ----------
export class LeapStage extends Stage {
  make(G) {
    this.scraps = new Scraps(G, 90, ['#fbf4e2', '#efe5cc', '#fbf4e2', '#9cc3e2', '#e2644f']);
    for (const g of GATES) this.items.push(this.gate(G, g));
    for (const s of STREAMS) this.items.push(this.stream(G, s));
    this.items.push({ state: () => 'open', step: dt => this.scraps.step(dt) });
  }

  // A hoop with a sheet of printed paper stretched over it. Flown through, the sheet tears into flaps and scraps.
  gate(G, S) {
    const g = new THREE.Group(); G.add(g); fix(g, frame(S.dir, S.way, S.alt)); const rad = GATE_R, tex = gateTexture(S);
    const tor = new THREE.TorusGeometry(rad + 0.9, 1.0, 12, 96), p = tor.attributes.position, odd = new Uint8Array(p.count); for (let i = 0; i < p.count; i++) odd[i] = Math.floor((Math.atan2(p.getY(i), p.getX(i)) + Math.PI) / TAU * 24 + 1e-4) % 2;
    const rim = mesh(paint(tor.rotateY(Math.PI / 2), INK.red), mats.glossy); g.add(rim);
    const color = st => { const c = rim.geometry.attributes.color, a = new THREE.Color(st === 'hit' ? INK.gold : st === 'miss' ? '#b7bcc2' : INK.red), b = new THREE.Color('#ffffff'); for (let i = 0; i < c.count; i++) { const k = odd[i] ? b : a; c.setXYZ(i, k.r, k.g, k.b); } c.needsUpdate = true; };
    // Four stay ropes with flags, up to nowhere: it hangs in the sky from its own little balloons.
    const top = [], flags = []; for (const s of [-1, 1]) { const a = 0.62 * s, y = Math.cos(a) * (rad + 1.6), z = Math.sin(a) * (rad + 1.6); g.add(cord([[0, y, z], [0, y + 9, z * 1.12]], '#8a6f52', 0.07)); top.push(paint(new THREE.SphereGeometry(4.6, 20, 14).scale(1, 1.12, 1).translate(0, y + 14, z * 1.12), s < 0 ? INK.gold : '#3d8fd6'), prep(new THREE.ConeGeometry(0.6, 0.9, 8).translate(0, y + 8.6, z * 1.12), INK.redDark)); for (let i = 0; i < 3; i++) flags.push(pennant(3.4, 1.7, FLAGS[(i + (s > 0 ? 2 : 0)) % 4], i * 2 + s).rotateY(-Math.PI / 2 * 0.2).translate(0, y + 1.6 + i * 2.5, z * (1.02 + i * 0.035))); }
    g.add(mesh(merge(top), mats.glossy), mesh(joinFlags(flags), flutterMat(), false));
    const paperM = () => new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.22 });
    const sheet = mesh(new THREE.CircleGeometry(rad + 0.3, 72).rotateY(-Math.PI / 2), paperM(), true); g.add(sheet);
    const open = { value: 0 }, torn = mesh(flapsGeo(rad + 0.3, S.i + 3), paperM(), false); g.add(torn);
    torn.material.onBeforeCompile = sh => { sh.uniforms.uT = uT; sh.uniforms.uOpen = open; sh.vertexShader = 'uniform float uT, uOpen; attribute vec3 aRim, aAxis; attribute vec2 aFold;\nvec3 turnBy(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', 'float fold = uOpen * (aFold.x * (0.55 + 0.6 * aFold.y) + sin(uT * 9.0 + aFold.x * 23.0) * 0.07 * aFold.y);\n#include <beginnormal_vertex>\n objectNormal = turnBy(objectNormal, aAxis, fold);').replace('#include <begin_vertex>', 'vec3 transformed = aRim + turnBy(position - aRim, aAxis, fold);'); };
    torn.material.customProgramCacheKey = () => 'stage-torn';
    const self = this;
    return { group: g, at: V(S.c), far: 6500, state: m => m.rings[S.i],
      reset(st) { color(st); sheet.visible = st !== 'hit'; torn.visible = st === 'hit'; open.value = 1; },
      change(st, plane) {
        color(st); if (st !== 'hit') return; sheet.visible = false; torn.visible = true; open.value = 0;
        self.scraps.burst(new THREE.Vector3(plane.p.x, plane.p.y, plane.p.z), 8, new THREE.Vector3(plane.v.x, plane.v.y, plane.v.z).multiplyScalar(0.75), 15, 1.5); self.sound?.()?.play('paper', 1, 0.7); self.sound?.()?.play('decouple', 0.5, 0.8);
      },
      step(dt, t) { if (open.value < 1) open.value = Math.min(1, open.value + dt * 5); g.matrix.copy(this.base ||= g.matrix.clone()).multiply(tilt.makeRotationZ(Math.sin(t * 0.9 + S.i) * 0.018)); g.matrixWorldNeedsUpdate = true; } };
  }

  // A jet stream: paper ribbons that stream the way the wind pushes, blue ones up, orange ones down.
  stream(G, S) {
    const r = rng(300 + S.i), n = 74, list = [], good = S.up > 0, sign = good ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const l = S.from + 70 + (S.to - S.from - 140) * ((k + r() * 0.9) / n), dir = on(l), way = toward(dir, on(l + 200)), right = cross(way, dir), w = (r() * 2 - 1) * 105, side = Math.abs(w) < 14 ? Math.sign(w || 1) * (14 + r() * 20) : w, d = unit(ahead(dir, right, side)), a = at(d, S.alt(l) + (r() - 0.5) * 60);
      list.push({ p: a, way: [d[0] * sign, d[1] * sign, d[2] * sign], phase: r(), pace: 0.75 + r() * 0.5, length: 20 + r() * 20, half: 1.0 + r() * 0.9 });
    }
    const R3 = new Ribbons(list, good ? PUSH.good : PUSH.bad, { uT }), speed = Math.abs(S.up) * 2.6; G.add(R3.mesh);
    const mid = on((S.from + S.to) / 2), [lat, lon] = geoOfDir(...mid);
    return { group: R3.mesh, at: V(at(mid, S.alt((S.from + S.to) / 2))), far: 2100, state: () => 'open', step() { R3.flow = uT.value * speed; R3.day = 1 - 0.6 * nightAt(lat, lon); } };
  }
}
const tilt = new THREE.Matrix4();

// The sheet torn into long flaps that stay on the rim and fold away along the flight.
function flapsGeo(rad, seed) {
  const r = rng(seed * 19), N = 26, pos = [], uv = [], rim = [], axis = [], fold = [], nor = [];
  const P = (a, q) => [0, Math.cos(a) * q, Math.sin(a) * q];
  for (let k = 0; k < N; k++) {
    const a0 = k / N * TAU, a1 = (k + 1) / N * TAU, am = (a0 + a1) / 2 + (r() - 0.5) * 0.12, len = rad * (0.32 + r() * 0.42), f = 0.75 + r() * 0.75, R0 = P((a0 + a1) / 2, rad), ax = [0, -Math.sin((a0 + a1) / 2), Math.cos((a0 + a1) / 2)];
    const rows = [[P(a0, rad), P(a1, rad)], [P(a0 + 0.03, rad - len * 0.42), P(a1 - 0.03, rad - len * 0.42)], [P(am - 0.05, rad - len * 0.75), P(am + 0.05, rad - len * 0.75)], [P(am, rad - len), P(am, rad - len)]], d = [0, 0.42, 0.75, 1];
    const put = (p, q) => { pos.push(...p); nor.push(-1, 0, 0); uv.push(0.5 + p[2] / rad / 2, 0.5 + p[1] / rad / 2); rim.push(...R0); axis.push(...ax); fold.push(f, q); };
    for (let i = 0; i < 3; i++) { const [A, B] = rows[i], [C, D] = rows[i + 1]; put(A, d[i]); put(B, d[i]); put(C, d[i + 1]); if (i < 2) { put(C, d[i + 1]); put(B, d[i]); put(D, d[i + 1]); } }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aRim', rim, 3], ['aAxis', axis, 3], ['aFold', fold, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); return g;
}
// What is printed on a gate: its number and how high it hangs, on cream paper with blueprint rings.
function gateTexture(S) {
  const c = document.createElement('canvas'), t = new THREE.CanvasTexture(c), N = 1024; c.width = c.height = N; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => {
    const g = c.getContext('2d'), r = rng(S.i + 5), m = N / 2; g.fillStyle = '#fbf3df'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(160,130,80,${0.02 + r() * 0.05})`; g.fillRect(r() * N, r() * N, 20 + r() * 90, 1 + r() * 2); }
    g.strokeStyle = 'rgba(61,143,214,.55)'; for (const [q, w] of [[490, 16], [440, 4], [300, 4]]) { g.lineWidth = w; g.beginPath(); g.arc(m, m, q, 0, TAU); g.stroke(); }
    g.setLineDash([18, 16]); g.lineWidth = 4; g.beginPath(); g.moveTo(m, 20); g.lineTo(m, 200); g.moveTo(m, N - 200); g.lineTo(m, N - 20); g.moveTo(20, m); g.lineTo(200, m); g.moveTo(N - 200, m); g.lineTo(N - 20, m); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, q = i % 9 ? 24 : 44; g.lineWidth = i % 9 ? 3 : 7; g.beginPath(); g.moveTo(m + Math.cos(a) * 440, m + Math.sin(a) * 440); g.lineTo(m + Math.cos(a) * (440 - q), m + Math.sin(a) * (440 - q)); g.stroke(); }
    g.textAlign = 'center'; g.fillStyle = '#d9483b'; g.font = '700 420px Fredoka, sans-serif'; g.fillText(String(S.i + 1), m, m + 100); g.fillStyle = '#2f6fae'; g.font = '700 118px Fredoka, sans-serif'; g.fillText(`${S.alt} m`, m, m + 236); t.needsUpdate = true;
  };
  draw(); document.fonts?.load('700 100px Fredoka').then(draw).catch(() => {}); return t;
}

export { Stage, Dimmer, cord, glows, sweep, pennant, joinFlags, flutterMat, nightAt, fix, mesh, box, lanterns, sock, frame };   // also for view/matchStage.js and view/airfield.js
