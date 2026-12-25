// The rocket you see: parts of assets/models/rocket.glb stacked as the simulation says, swinging bells, flames, opening
// shells, legs, solar wings, parachutes, the glow of re-entry, and everything that has been dropped on the way.
// It lives in one of two scenes: low down in the world (shadows, clouds in front), high up in the scene drawn over it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { plainMaterial, PLAIN } from './chunks.js';
import { Flame } from './flame.js';
import { Cotton } from './cotton.js';
import { PARTS, finY, covered } from '../sim/parts.js';
import { D2R, R, WATER, clamp, smooth } from '../sim/planet.js';
import { AIR } from '../sim/size.js';

let LIB = null;
// Load the parts once: nodes by name, and two copies of every material (main: lit by the planet's light; over: plain).
export function loadRocketParts(renderer) {
  return LIB ||= (async () => {
    const L = new GLTFLoader(), [g, c] = await Promise.all([L.loadAsync('assets/models/rocket.glb'), L.loadAsync('assets/models/chutes.glb')]), env = envMaps(renderer), main = {}, over = {}, nodes = {};
    const take = (o, name) => { if (main[name]) return; const m = o.clone(); m.envMap = env.day; m.envMapIntensity = 0.5; if (name === 'glass') { m.depthWrite = false; m.opacity = 0.42; } main[name] = m; const p = o.clone(); p.envMap = env.space; p.envMapIntensity = 0.85; if (name === 'glass') { p.depthWrite = false; p.opacity = 0.42; } over[name] = plainMaterial(p); };
    for (const s of [g.scene, c.scene]) s.traverse(o => { if (o.isMesh) { take(o.material, o.material.name); o.userData.mat = o.material.name; o.material = main[o.material.name]; o.castShadow = o.userData.mat !== 'glass'; o.receiveShadow = true; o.frustumCulled = false; } });
    const top = g.scene.getObjectByName('parts') || g.scene; for (const n of top.children) nodes[n.userData.name || n.name] = n; for (const n of c.scene.children) nodes[n.userData.name || n.name] = n;
    for (const k in over) { over[k].name = main[k].name = k; } return { nodes, main, over, env };
  })();
}
// Two small painted skies to mirror in metal and paint: a bright day, and space with the blue Earth below.
function envMaps(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), make = (top, mid, low, sun) => { const sc = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(low) }, s: { value: sun } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 d; uniform vec3 a, b, c; uniform float s; void main(){ vec3 n = normalize(d); float h = n.y; vec3 k = h > 0.0 ? mix(b, a, pow(h, 0.55)) : mix(b, c, pow(-h, 0.4)); k += vec3(1.0, 0.96, 0.88) * s * pow(max(dot(n, normalize(vec3(-0.6, 0.55, 0.6))), 0.0), 60.0); k += vec3(1.0) * s * 0.12 * smoothstep(0.80, 0.86, dot(n, normalize(vec3(0.7, 0.5, 0.5)))); gl_FragColor = vec4(k, 1.0); }` }); sc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), m)); const t = pm.fromScene(sc, 0.02).texture; m.dispose(); return t; };
  const day = make('#3f8fe0', '#e9f3fb', '#7d9a55', 6), space = make('#05070d', '#1c3a66', '#4f86c9', 9); pm.dispose(); return { day, space };
}

const Bx = new THREE.Vector3(), Bz = new THREE.Vector3(), Mb = new THREE.Matrix4(), V = new THREE.Vector3(), W3 = new THREE.Vector3(), Qa = new THREE.Quaternion(), Ax = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const kids = o => { const m = {}; o.traverse(c => { const n = c.userData.name || c.name; if (!(n in m)) m[n] = c; }); return m; };
const turn = (o, deg) => { if (!o) return; if (!o.userData.q0) { o.userData.q0 = o.quaternion.clone(); o.userData.ax = o.userData.axis ? new THREE.Vector3(...o.userData.axis).normalize() : X.clone(); } o.quaternion.copy(o.userData.q0).multiply(Qa.setFromAxisAngle(o.userData.ax, deg * D2R)); };
// Flames of each engine: [child that carries it, kind, exit radius, how far below the child's origin the exit is]
const FIRE = { engine_l: [['bell'], 'liquid', 0.72, 1.33], engine_3: [['bell_a', 'bell_b', 'bell_c'], 'liquid', 0.36, 0.75], engine_v: [['bell'], 'vac', 0.95, 1.86], solid: [['nozzle'], 'solid', 0.6, 0.66], service: [['bell'], 'vac', 0.42, 0.76], lander: [['bell'], 'vac', 0.34, 0.37], probe: [['grid'], 'ion', 0.34, 0.03], booster: [[null], 'solid', 0.32, 0] };

export class RocketView {
  constructor(lib, world, over) {
    this.lib = lib; this.world = world; this.over = over; this.high = false; this.t = 0; this.group = new THREE.Group(); this.actors = new THREE.Group(); this.actors.add(this.group); world.add(this.actors); this.items = []; this.sig = ''; this.debris = new Map(); this.pieces = []; this.open = { sat: 0, wings: 0, ramp: 0 };
    this.puffsLow = new Cotton(world, 230, { shadow: true }); this.space = new THREE.Group(); over.add(this.space); this.puffsHigh = new Cotton(this.space, 90, { plain: true }); this.makeChutes(); this.makePlasma(); this.makeJets();
  }
  // The small steering jets: four pairs of thin white cones that flicker for a moment. jet(secs) starts them.
  makeJets() {
    const g = new THREE.ConeGeometry(0.2, 1.7, 10, 1, true); g.translate(0, -0.85, 0); this.jets = new THREE.Group(); this.jetT = 0; this.jetM = plainMaterial(new THREE.MeshBasicMaterial({ color: '#eaf4ff', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
    for (let i = 0; i < 8; i++) { const a = Math.floor(i / 2) * Math.PI / 2 + 0.785, m = new THREE.Mesh(g, this.jetM); m.position.set(Math.cos(a) * 1.04, i % 2 ? 0.9 : -0.5, Math.sin(a) * 1.04); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(Math.cos(a), (i % 2 ? 1 : -1) * 0.45, Math.sin(a)).normalize()); m.frustumCulled = false; this.jets.add(m); } this.jets.visible = false; this.actors.add(this.jets);
  }
  jet(secs) { this.jetT = Math.max(this.jetT, secs); }
  clone(name) { const n = this.lib.nodes[name]; if (!n) { console.warn('no rocket part', name); return new THREE.Group(); } const c = n.clone(true); c.position.set(0, 0, 0); c.traverse(o => { if (o.isMesh) { o.material = this.lib[this.high ? 'over' : 'main'][o.userData.mat]; o.userData.q0 = null; } }); return c; }
  // One part as an object with its moving pieces and flames.
  make(id, live = true) {
    const g = new THREE.Group(), it = { id, g, kids: null, flames: [] }; if (id === 'fairing') { g.add(this.clone('fairing_a'), this.clone('fairing_b')); } else g.add(this.clone(id)); it.kids = kids(g);
    if (id === 'booster') { const b = this.clone('booster'); g.children[0].position.x = 1.6; b.position.x = -1.6; b.rotation.y = Math.PI; g.add(b); }
    const F = FIRE[id]; if (F && live) for (const n of F[0]) { const holders = n ? [it.kids[n]] : g.children.slice(); for (const h of holders) { if (!h) continue; const f = new Flame(F[1], F[2], { plain: this.high }); f.group.position.y = -F[3]; h.add(f.group); it.flames.push(f); } }
    return it;
  }
  // Which scene it is drawn in. Above the thick air it moves to the scene that is drawn over the world.
  setHigh(on) {
    if (on === this.high) return; this.high = on; (on ? this.over : this.world).add(this.actors); const set = this.lib[on ? 'over' : 'main'];
    this.actors.traverse(o => { if (!o.isMesh) return; if (o.userData.flame) o.material = o.userData[on ? 'over' : 'main']; else if (o.userData.mat) o.material = set[o.userData.mat]; });
  }
  build(k) {
    const sig = k.s.parts.map(p => p.id).join(); if (sig === this.sig) return; this.sig = sig; for (const it of this.items) this.group.remove(it.g); this.items = k.s.parts.map((p, i) => { const it = this.make(p.id); this.group.add(it.g); if ((p.id === 'lander' || p.id === 'glasssat') && covered(k.s.parts, i)) it.g.visible = false; return it; });
  }
  reset() { this.sig = ''; for (const d of this.debris.values()) this.actors.remove(d.g); this.debris.clear(); for (const p of this.pieces) this.actors.remove(p.g); this.pieces = []; this.group.visible = true; this.open = { sat: 0, wings: 0, ramp: 0 }; this.puffsLow.clear(); this.puffsHigh.clear(); this.jetT = 0; for (const c of this.chutes) c.g.visible = false; }

  // f: the flight · fr: { pos (Vector3), quat, air (Vector3, world m/s), up } where to draw it
  update(k, fr, dt) {
    this.t += dt; const s = k.s, t = this.t; this.build(k); this.group.position.copy(fr.pos); this.group.quaternion.copy(fr.quat); this.space.position.copy(fr.pos); const cm = k.W.cm, air = clamp(k.pa / 101325, 0, 1);
    s.parts.forEach((p, i) => {
      const it = this.items[i]; if (!it) return; it.g.position.y = (p.id === 'fins' ? finY(s.parts, p) : p.y) - cm; const live = p === k.engine && s.on, pow = p.id === 'booster' ? (k.boostF ? 0.95 : 0) : live ? clamp(k.flame, 0.12, 1) : 0;
      for (const f of it.flames) f.set(pow, air, t + i); const gx = live ? (k.gimbalX || 0) * 6 : 0; for (const n of ['bell', 'nozzle', 'bell_a', 'bell_b', 'bell_c']) if (it.kids[n]) it.kids[n].rotation.z = -gx * D2R;
      if (p.id === 'lander') { const L = smooth(0, 1, s.legs); for (let j = 0; j < 4; j++) turn(it.kids['leg_' + j], (it.kids['leg_' + j]?.userData.open || 137) * L); turn(it.kids.ramp, (it.kids.ramp?.userData.open || 128) * this.open.ramp); }
      if (p.id === 'service' || p.id === 'glasssat') { const w = p.id === 'service' ? this.open.wings : this.open.sat; turn(it.kids.panel_l, 90 * smooth(0, 1, w)); turn(it.kids.panel_r, 90 * smooth(0, 1, w)); }
      if (p.id === 'fins') for (let j = 0; j < 4; j++) turn(it.kids['fin_' + j], clamp((k.gimbalX || 0) * 14, -14, 14) * (j < 2 ? 1 : -1) * (k.q > 60 ? 1 : 0));
    });
    const J = this.jets; J.visible = this.jetT > 0 && !s.dead && this.high; if (J.visible) { this.jetT -= dt; J.position.copy(fr.pos); J.quaternion.copy(fr.quat); J.scale.setScalar(k.has('probe') ? 0.5 : 1); J.children.forEach((m, i) => { const q = Math.sin(t * 9 + Math.floor(i / 2) * 1.9) > -0.1 && (i % 2 === Math.floor(t * 2.5) % 2); m.visible = q; m.scale.set(1, 0.95 + 0.2 * Math.sin(t * 34 + i * 2.4), 1); }); this.jetM.opacity = 0.52 + 0.1 * Math.sin(t * 27); }
    if (this.wingsOut) this.open.wings = Math.min(1, this.open.wings + dt / 2.5);
    this.dropped(k, fr, dt); this.showChutes(k, fr, dt); this.showPlasma(k, fr); for (const p of this.pieces) { p.t += dt; p.v.addScaledVector(p.down, dt); p.g.position.addScaledVector(p.v, dt); p.g.rotateOnAxis(p.ax, p.w * dt); const e = p.life - p.t; p.g.scale.setScalar(clamp(e * 1.5, 0.001, 1)); } this.pieces = this.pieces.filter(p => p.t < p.life || (this.actors.remove(p.g), false)); this.puffsLow.step(dt, fr.eye); this.puffsHigh.step(dt);
  }
  // Dropped stages, shells, boosters, the released satellite. fr.place(d) gives their place in the world.
  dropped(k, fr, dt) {
    for (const [d, o] of this.debris) if (!k.debris.includes(d)) { this.actors.remove(o.g); this.debris.delete(d); }
    for (const d of k.debris) {
      let o = this.debris.get(d); if (!o) { o = { g: new THREE.Group(), it: [] }; if (d.kind.startsWith('fairing')) { const c = this.clone(d.kind); c.position.y = -2.2; o.g.add(c); } else if (d.kind === 'booster') { const c = this.clone('booster'); c.position.y = d.ids[0].y; if (d.side < 0) c.rotation.y = Math.PI; o.g.add(c); } else { const list = d.ids.map(x => ({ ...x })), low = list.map(x => ({ id: x.id, y: x.y })); for (const x of low) { const it = this.make(x.id, false); it.g.position.y = x.id === 'fins' ? finY(low, x) : x.y; o.g.add(it.g); o.it.push(it); } } this.debris.set(d, o); this.actors.add(o.g); }
      fr.place(d, o.g); if (d.kind === 'payload') { const w = smooth(1, 3.4, d.t); for (const it of o.it) { turn(it.kids.panel_l, 90 * w); turn(it.kids.panel_r, 90 * w); } } if (d.stop && !d.hid) { d.hid = true; this.burst(o.g.position, fr.up, 10, '#e9ddc6', 1.4); o.g.visible = false; }
    }
  }

  // ---------- Parachutes ----------
  makeChutes() { this.chutes = [0, 1, 2, 3].map(i => { const g = new THREE.Group(), src = this.lib.nodes[i < 3 ? 'chute_main' : 'chute_small'], m = src.clone(true), mesh = m.isMesh ? m : m.getObjectByProperty('isMesh', true); m.position.set(0, 0, 0); g.add(m); g.visible = false; this.actors.add(g); return { g, mesh, dir: new THREE.Vector3(0, 1, 0), i }; }); }
  showChutes(k, fr, dt) {
    const s = k.s, c = s.chute, kind = c?.kind, n = !c ? 0 : kind === 'main' ? 3 : 1, top = k.W.top - k.W.cm, away = fr.air.lengthSq() > 4 ? V.copy(fr.air).normalize().negate() : V.copy(fr.up); if (fr.air.length() < 9) away.lerp(fr.up, 0.6).normalize();
    this.chutes.forEach((o, i) => {
      let open = 0, size = 1, on = false; if (i === 3) { on = s.drogue > 0 && !(c && c.open > 0.3) || kind === 'small'; open = kind === 'small' ? c.open : s.drogue; size = kind === 'small' ? 1 : 0.62; } else if (n && kind !== 'small' && i < n) { on = true; open = Math.sqrt(c.open); size = n === 1 ? 1.28 : 1; }
      if (c?.torn && on) { size *= 0.5; open = 0.25 + 0.1 * Math.sin(this.t * 40 + i); } o.g.visible = on; if (!on) { o.dir.copy(fr.up); return; }
      const down = s.landed || c?.flop, f1 = o.fall = down ? Math.min(1, (o.fall || 0) + dt / 2.8) : 0, lie = smooth(0, 1, f1);
      if (fr.air.lengthSq() > 4 && !down) W3.copy(fr.air).normalize().negate(); else W3.copy(fr.up);
      if (n > 1) W3.addScaledVector(fr.fwd, Math.cos(i * 2.094 + 0.5) * 0.34).addScaledVector(fr.side, Math.sin(i * 2.094 + 0.5) * 0.34).normalize();
      if (down) { V.copy(fr.air).negate().addScaledVector(fr.up, fr.air.dot(fr.up)); if (V.lengthSq() < 0.3) V.copy(fr.fwd); V.normalize().addScaledVector(fr.side, (i % 3 - 1) * (n > 1 ? 0.8 : 0.35)).addScaledVector(fr.up, 0.05).normalize(); W3.lerp(V, lie).normalize(); }
      o.dir.lerp(W3, Math.min(1, dt * 3)).normalize(); Bx.copy(fr.side).addScaledVector(o.dir, -fr.side.dot(o.dir)).normalize(); Bz.crossVectors(Bx, o.dir); o.g.quaternion.setFromRotationMatrix(Mb.makeBasis(Bx, o.dir, Bz)); o.g.position.copy(fr.pos).addScaledVector(fr.nose, top);
      const wet = down && k.sea && (o.wet = (o.wet || 0) + dt) > 0 ? smooth(3.2, 8, o.wet) : 0; if (!down) o.wet = 0; if (down) { const l = o.g.position.length(), g = R + Math.max(k.ground, WATER) + 0.4 - wet * 2.4; o.g.position.multiplyScalar((l + (Math.min(l, g) - l) * lie) / l); }   // on the ground, a flat crumpled cloth with its lines
      o.g.scale.set(size * (1 + 0.15 * lie) * (1 - 0.6 * wet), size * (1 - 0.25 * lie) * (1 - 0.6 * wet), size * (1 - 0.9 * lie)); if (wet >= 1) o.g.visible = false; const w = o.mesh.morphTargetInfluences, b = Math.sin(this.t * 2.3 + i * 2) * 0.5; if (w) { const f = down ? 1 - 0.42 * lie : open; w[0] = clamp(1 - f / 0.12, 0, 1); w[1] = clamp(Math.min(f / 0.12, 1 - (f - 0.12) / 0.3), 0, 1); w[2] = clamp(Math.min((f - 0.12) / 0.3, 1 - (f - 0.42) / 0.5), 0, 1); const free = clamp((f - 0.8) * 5, 0, 1); w[3] = Math.max(0, b) * free; w[4] = Math.max(0, -b) * free; }
    });
  }

  // ---------- Re-entry: a cap of glowing air in front of the shield, a long tail of flames behind, and sparks ----------
  makePlasma() {
    const prof = [[0.02, 1.52], [0.5, 1.46], [0.92, 1.24], [1.2, 0.86], [1.34, 0.36], [1.42, -0.5], [1.56, -1.9], [1.68, -4], [1.62, -6.6], [1.34, -10], [0.9, -14], [0.25, -19]].map(q => new THREE.Vector2(...q)), g = new THREE.LatheGeometry(prof, 40), V0 = 'attribute float seed; varying vec2 vU; varying vec3 vN, vE; varying float vY, vS; uniform float uT;', blend = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.pu = { uK: { value: 0 }, uT: { value: 0 } } };
    const cap = proj => new THREE.ShaderMaterial({ ...blend, vertexShader: `${V0}\nvoid main(){ vec3 transformed = position; vY = position.y; vU = uv; float w = smoothstep(0.0, -8.0, vY); transformed.xz *= 1.0 + w * 0.12 * sin(uT * 23.0 + vY * 0.9); vN = normalize(normalMatrix * normal);\n${proj}\nvE = -mvPosition.xyz; }`, fragmentShader: `uniform float uK, uT; varying vec2 vU; varying vec3 vN, vE; varying float vY;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p, float k){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float x0 = mod(i.x, k), x1 = mod(i.x + 1.0, k); return mix(mix(h(vec2(x0, i.y)), h(vec2(x1, i.y)), f.x), mix(h(vec2(x0, i.y + 1.0)), h(vec2(x1, i.y + 1.0)), f.x), f.y); }
      void main(){ float f = abs(dot(normalize(vN), normalize(vE))), front = smoothstep(0.1, 1.2, vY), q = n(vec2(vU.x * 14.0, vY * 0.32 + uT * 7.0), 14.0) * 0.6 + n(vec2(vU.x * 31.0, vY * 0.7 + uT * 15.0), 31.0) * 0.4, tail = smoothstep(-19.0, 0.4, vY); tail *= tail;
        float a = mix(tail * smoothstep(0.34, 0.78, q) * (0.3 + 0.7 * (1.0 - f)), 0.3 + 0.85 * pow(1.0 - f, 1.4), front) * uK; vec3 c = mix(mix(vec3(1.0, 0.13, 0.06), vec3(1.0, 0.48, 0.15), tail), vec3(1.0, 0.74, 0.42), front); gl_FragColor = vec4(c * a * 2.1, a * 0.42);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    const mote = proj => new THREE.ShaderMaterial({ ...blend, vertexShader: `${V0}\nvoid main(){ float k = fract(seed * 7.31 + uT * (0.9 + seed * 0.8)), a = seed * 97.0; vec3 transformed = vec3(cos(a), 0.0, sin(a)) * (1.05 + seed * 0.5 + k * 0.7) + vec3(0.0, 0.8 - k * 24.0, 0.0); vS = 1.0 - k;\n${proj}\ngl_PointSize = (0.05 + 0.09 * fract(seed * 31.7)) * 900.0 / max(1.0, -mvPosition.z); }`, fragmentShader: `uniform float uK; varying float vS; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0, a = smoothstep(1.0, 0.2, d) * vS * uK; gl_FragColor = vec4(vec3(1.0, 0.62, 0.25) * a * 1.5, a * 0.4); }` });
    const pg = new THREE.BufferGeometry(), N = 70; pg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); pg.setAttribute('seed', new THREE.Float32BufferAttribute(Array.from({ length: N }, (_, i) => (i + 0.5) / N), 1)); const both = (o, mk) => { o.userData = { flame: true, main: mk('#include <project_vertex>'), over: mk(PLAIN.project_vertex) }; o.material = o.userData.main; o.renderOrder = 7; o.frustumCulled = false; return o; };
    const m = this.plasma = both(new THREE.Mesh(g, null), cap); m.add(both(new THREE.Points(pg, null), mote)); m.visible = false; this.actors.add(m);
  }
  showPlasma(k, fr) { const m = this.plasma, g = k.s.fiery && !k.s.landed ? clamp(k.glow || 0, 0, 1.2) : 0; m.visible = g > 0.07; if (!m.visible) return; this.pu.uK.value = Math.min(1.1, smooth(0.05, 0.75, g) * 1.1); this.pu.uT.value = this.t; V.copy(fr.air).normalize(); m.position.copy(fr.pos); m.quaternion.setFromUnitVectors(Y, V); m.scale.set(1, 0.55 + 0.45 * Math.min(1, g * 1.4), 1); }

  // ---------- Bursts ----------
  // Cotton puffs at a world place. n puffs, size in metres.
  burst(p, up, n = 14, color = '#f3ece0', size = 1.6, speed = 6, life = 1.6, drift = null) { const c = this.high ? this.puffsHigh : this.puffsLow, o = this.high ? V.copy(p).sub(this.space.position) : V.copy(p); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z) * speed; c.spawn(o.x, o.y, o.z, Math.cos(a) * r, z * speed, Math.sin(a) * r, size * (0.5 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.7), color, { grow: 2.4, drag: drift ? 5 : 2.2, up: drift && [drift.x, drift.y, drift.z] }); } }
  // The toy comes apart: every part flies off on its own.
  explode(k, fr) {
    if (!this.group.visible) return; const down = V.copy(fr.up).multiplyScalar(-9.8 * (k.s.body === 'moon' ? 0.17 : k.alt > 900 * AIR ? 0.15 : 1)).clone(); this.group.updateMatrixWorld(true);
    for (const it of this.items) { const g = it.g; g.visible = true; for (const f of it.flames) f.set(0, 1, 0); const p = g.getWorldPosition(new THREE.Vector3()), q = g.getWorldQuaternion(new THREE.Quaternion()); this.group.remove(g); g.position.copy(p); g.quaternion.copy(q); this.actors.add(g); const v = new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16).addScaledVector(fr.up, 6); this.pieces.push({ g, v, w: (Math.random() - 0.5) * 7, ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), t: 0, life: 2.6 + Math.random(), down }); }
    this.items = []; this.sig = 'gone'; this.group.visible = false; for (const c of this.chutes) c.g.visible = false; const m = k.s.body === 'moon' ? 0.55 : 1; this.burst(fr.pos, fr.up, 26, '#fff1d8', 2.6 * m, 13 * m, 1.8); this.burst(fr.pos, fr.up, 12, '#6b6360', 2.2 * m, 8 * m, 2.4);
  }
}
