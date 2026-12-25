// The landing ring of Mission 12 and what happens on it: gold rings and lamps on the dark plain, the sheet of dust under the
// engine, the ramp, the rover with its tracks, the flag, and what is left when it goes wrong. MoonSet (moonSet.js) opens it.
// Things that stay on the Moon live in `own` (the Moon's axes), things that belong to the ship in `base` (the ship's axes).
import * as THREE from 'three';
import { band, flatPaint } from './moonSet.js';
import { plainMaterial } from './chunks.js';
import { MoonWalk } from './moonWalk.js';
import { RM, SITE, moonDir, moonHeight } from '../sim/moon.js';
import { clamp, smooth } from '../sim/planet.js';

const S = moonDir(SITE.lat, SITE.lon), UP = new THREE.Vector3(...S), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), Q = new THREE.Quaternion(), FEET = -1.4;   // height of the ground under the lander's own zero
const back = (t, k = 1.7) => { const x = t - 1; return 1 + (k + 1) * x * x * x + k * x * x; };   // springs a little past the end
// Height of what the rover rolls on, x metres out from the middle of the ship: the deck, the ramp, the ground.
const track = x => x < 1 ? 0.08 : x < 2.82 ? 0.08 - (x - 1) / 1.82 * (0.08 - FEET) : FEET;

export class LandingSite {
  constructor(set) { this.set = set; this.game = set.game; this.own = new THREE.Group(); this.base = new THREE.Group(); this.ground = new THREE.Group(); this.t = 0; this.build(); }
  build() {
    const ring = new THREE.Mesh(band(S, SITE.ring - 1.3, SITE.ring + 1.3, 0.12, 120, 0), flatPaint('#ffcf4a', 0.95)), inner = new THREE.Mesh(band(S, SITE.inner - 0.45, SITE.inner + 0.45, 0.12, 72, 0), flatPaint('#fff1c4', 0.95)); this.ringM = ring.material; this.innerM = inner.material; for (const m of [ring, inner]) { m.frustumCulled = false; m.renderOrder = 1; this.own.add(m); }
    // four lamps on posts round the ring: something of a known size to judge the height by
    const post = new THREE.CylinderGeometry(0.16, 0.26, 2.6, 8), foot = new THREE.CylinderGeometry(0.62, 0.72, 0.24, 10), lamp = new THREE.SphereGeometry(0.36, 12, 8), cream = plainMaterial(new THREE.MeshLambertMaterial({ color: '#efe3c8' })), red = plainMaterial(new THREE.MeshLambertMaterial({ color: '#d9483b' })); this.lampM = plainMaterial(new THREE.MeshBasicMaterial({ color: '#ff7a55' })); const F = new THREE.Group(); F.quaternion.setFromUnitVectors(Y, UP); F.position.copy(UP).multiplyScalar(RM + moonHeight(S)); this.own.add(F); this.flat = F;
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, g = new THREE.Group(), p = new THREE.Mesh(post, cream), b = new THREE.Mesh(foot, red), l = new THREE.Mesh(lamp, this.lampM), r = SITE.ring + 3.2; p.position.y = 1.4; b.position.y = 0.12; l.position.y = 2.9; g.add(p, b, l); g.position.set(Math.cos(a) * r, -r * r / 2 / RM, Math.sin(a) * r); g.traverse(o => { o.castShadow = o !== l; o.receiveShadow = true; }); F.add(g); }
    this.dust = this.makeDust(); this.ground.add(this.dust); this.makeRover(); this.makeCrater();
  }
  // Dust on the Moon does not billow: without air every grain flies straight out, in a flat fast sheet.
  makeDust() {
    const g = new THREE.Group(), geo = new THREE.RingGeometry(0.02, 1, 72, 5); geo.rotateX(-Math.PI / 2); this.dU = { uK: { value: 0 }, uT: { value: 0 }, uSun: { value: 1 } };
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.dU, uI: { value: i } }, vertexShader: 'varying vec2 vP; varying float vD; uniform float uI; void main(){ vP = position.xz; vec3 p = position; float r = length(p.xz); p.y += r * r * (0.006 + 0.012 * uI); vec4 m = modelViewMatrix * vec4(p, 1.0); vD = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vP; varying float vD; uniform float uK, uT, uI, uSun; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = mod(i.x, w), b = mod(i.x + 1.0, w); return mix(mix(h(vec2(a, i.y)), h(vec2(b, i.y)), f.x), mix(h(vec2(a, i.y + 1.0)), h(vec2(b, i.y + 1.0)), f.x), f.y); }
      void main(){ float r = length(vP), a = atan(vP.y, vP.x) / 6.28318 + 0.5, s = 7.0 + uI * 1.7; float q = n(vec2(a * 30.0 + uI * 13.0, r * 3.4 - uT * s * 0.42), 30.0) * 0.62 + n(vec2(a * 84.0, r * 6.0 - uT * s * 0.8), 84.0) * 0.38; float e = smoothstep(0.03, 0.14, r) * (1.0 - smoothstep(0.35, 1.0, r)); float al = smoothstep(0.22, 0.95, q) * e * uK * (0.6 - uI * 0.09) * smoothstep(6.0, 15.0, vD); vec3 c = mix(vec3(0.42, 0.41, 0.41), vec3(0.93, 0.90, 0.85), 0.25 + 0.75 * uSun); c = mix(c, vec3(1.0, 0.86, 0.62), exp(-r * 9.0) * 0.55); gl_FragColor = vec4(c, al);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); m.position.y = 0.08 + i * 0.16; m.frustumCulled = false; m.renderOrder = 4; g.add(m); }
    const N = 90, pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); pg.setAttribute('seed', new THREE.BufferAttribute(Float32Array.from({ length: N }, (_, i) => (i + 0.5) / N), 1));
    const p = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.dU, vertexShader: 'attribute float seed; uniform float uT, uK; varying float vA; float f(float x){ return fract(sin(x * 91.7) * 4375.3); } void main(){ float T = 1.3 + f(seed) * 1.6, k = fract(uT / T + seed * 7.3), t = k * T, a = f(seed + floor(uT / T + seed * 7.3)) * 6.283, v = 7.0 + 9.0 * f(seed * 3.1); vec3 q = vec3(cos(a), 0.0, sin(a)) * (0.7 + v * t); q.y = max(0.05, 0.81 * t * (T - t)); q /= 22.0; vA = uK * smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.8, k); vec4 m = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = clamp(95.0 / max(1.0, -m.z) * (0.5 + f(seed * 5.0)), 1.5, 9.0); }', fragmentShader: 'varying float vA; uniform float uSun; void main(){ if (length(gl_PointCoord - 0.5) > 0.5) discard; gl_FragColor = vec4(vec3(0.86, 0.83, 0.78) * (0.4 + 0.6 * uSun), vA); }' })); p.frustumCulled = false; p.renderOrder = 4; g.add(p); g.scale.setScalar(22); return g;
  }
  makeRover() {
    this.rover = new THREE.Group(); this.flag = new THREE.Group(); this.marks = []; const m = flatPaint('#4d4a48', 0.6); for (const z of [-0.34, 0.34]) { const n = 60, p = [], ix = []; for (let i = 0; i <= n; i++) { const x = 2.9 + i / n * 8.4; p.push(x, FEET + 0.03, z - 0.075, x, FEET + 0.03, z + 0.075); if (i < n && i % 3 < 2) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const e = new THREE.Mesh(g, m); e.frustumCulled = false; e.renderOrder = 1; this.marks.push(e); this.base.add(e); } this.walk = new MoonWalk(FEET); this.base.add(this.rover, this.flag, this.walk.group);
  }
  // A fresh crater, for whoever comes down too fast.
  makeCrater() { const p = [[0, -0.5], [1.6, -0.42], [2.7, 0.1], [3.3, 0.72], [3.9, 0.6], [5.2, 0.18], [7.4, 0]].map(q => new THREE.Vector2(...q)), g = new THREE.LatheGeometry(p, 26).toNonIndexed(), a = g.attributes.position; for (let i = 0; i < a.count; i++) { V.fromBufferAttribute(a, i); const w = 1 + 0.1 * Math.sin(Math.atan2(V.z, V.x) * 5 + V.x) + 0.05 * Math.sin(Math.atan2(V.z, V.x) * 11); a.setXYZ(i, V.x * w, V.y, V.z * w); } g.computeVertexNormals(); this.hole = new THREE.Mesh(g, plainMaterial(new THREE.MeshLambertMaterial({ color: '#8d8984' }))); this.hole.receiveShadow = true; this.hole.visible = false; this.hole.position.y = -0.05; this.ground.add(this.hole); }

  open(f) {
    const lib = this.game.view.lib, take = name => { const n = lib.nodes[name]; if (!n) return new THREE.Group(); const c = n.clone(true); c.position.set(0, 0, 0); c.traverse(o => { if (o.isMesh) { o.material = lib.over[o.userData.mat] || o.material; o.castShadow = o.receiveShadow = true; } }); return c; };
    this.rover.clear(); this.flag.clear(); this.rover.add(take('rover')); this.flag.add(take('flag')); this.wheels = []; this.mast = null; this.rover.traverse(o => { const n = o.userData.name || o.name; if (/^wheel_/.test(n)) this.wheels.push(o); if (n === 'mast') this.mast = o; }); this.flag.position.set(11.9, FEET, 1.5); this.reset(); void f;
  }
  reset() { this.walk.reset(); this.rampT = this.rollT = this.flagT = null; this.tip = null; this.rover.visible = this.flag.visible = false; for (const m of this.marks) m.visible = false; this.hole.visible = false; this.lastX = 0.2; this.puffed = false; }
  update(f, fr, dt) {
    this.t += dt; const k = f.k, s = k.s, G = this.game, near = s.body === 'moon' && k.moonAlt < 6000; this.base.visible = this.ground.visible = near; if (!near) return; const h = k.agl, up = fr.up, pulse = 0.5 + 0.5 * Math.sin(this.t * 4), goal = f.leg?.name === 'the last 200 metres', off = f.m.at ? Math.hypot(f.m.at.x, f.m.at.z) : 99;
    const well = s.touch && f.over !== 'fail'; this.lampM.color.set(pulse > 0.6 ? '#ff8a5c' : '#8a3b2c'); this.ringM.color.set(well && off < SITE.ring ? '#8fe07c' : '#ffcf4a'); this.innerM.color.set(well && off < SITE.inner ? '#8fe07c' : '#fff1c4'); this.ringM.opacity = goal && !s.touch && off > SITE.ring ? 0.7 + 0.3 * pulse : 0.95;
    // dust: from 28 m down, more with every metre and with the engine
    const K = s.on ? smooth(28, 3, h) * clamp((k.flame || 0) * 3.4, 0, 1) : 0; this.kD = (this.kD || 0) + (K - (this.kD || 0)) * (1 - Math.exp(-dt * (K > (this.kD || 0) ? 3 : 1.6))); const cm = k.W.cm; this.ground.position.copy(fr.pos).addScaledVector(up, -(h + cm)); this.ground.quaternion.setFromUnitVectors(Y, up); this.dust.visible = this.kD > 0.01; this.dU.uK.value = this.kD; this.dU.uT.value = this.t; this.dU.uSun.value = clamp(fr.up.dot(G.world.sunDir) * 1.6, 0, 1); this.dust.scale.setScalar(13 + 11 * smooth(26, 4, h));
    // everything the ship has brought along stands in the ship's own axes
    const y0 = (s.parts.find(p => p.id === 'lander')?.y || 0) - cm; this.base.position.copy(fr.pos).addScaledVector(fr.nose, y0); this.base.quaternion.copy(fr.quat);
    if (this.rampT !== null) { this.rampT += dt; const a = clamp(this.rampT / 1.7, 0, 1); G.view.open.ramp = a < 1 ? a * a * (3 - 2 * a) : 1 - 0.02 * Math.exp(-(this.rampT - 1.7) * 6) * Math.sin((this.rampT - 1.7) * 26); }
    if (this.rollT !== null) {
      this.rollT += dt; const u = clamp(this.rollT / 4.9, 0, 1), x = 0.25 + (10.2 - 0.25) * (u * u * (3 - 2 * u)), a = track(x + 0.57), b = track(x - 0.57), p = Math.atan2(a - b, 1.14); this.rover.visible = true; this.rover.position.set(x, (a + b) / 2, 0); this.rover.rotation.set(0, 0, p); const w = (x - this.lastX) / 0.17; this.lastX = x; for (const o of this.wheels) o.rotateZ(-w); if (this.mast) this.mast.rotation.y = Math.sin(this.rollT * 0.9) * 0.7 * smooth(3, 5, this.rollT);
      for (const m of this.marks) { m.visible = x > 3.2; m.geometry.setDrawRange(0, Math.max(0, Math.floor((x - 0.6 - 2.9) / 8.4 * 40)) * 6); }
    }
    this.walk.update(dt);
    if (this.flagT !== null) { this.flagT += dt; const a = clamp(this.flagT / 0.7, 0, 1); this.flag.visible = true; this.flag.scale.set(1.35, 1.35 * Math.max(0.02, back(a, 2.4)), 1.35); this.flag.rotation.y = 0.35 + Math.sin(this.flagT * 7) * 0.12 * Math.exp(-this.flagT * 0.9); }
    // when it goes wrong: over it falls, slowly, as everything does here
    if (this.tip) { const T = this.tip; T.t += dt; const a = Math.min(T.to, T.w * (Math.cosh(Math.min(3.2, T.t * 1.25)) - 1)), g = G.view.group, r = 1.84; if (a >= T.to && !this.puffed) { this.puffed = true; G.view.burst(V.copy(g.position), up, 14, '#b9b4ab', 1.3, 5, 1.6); G.sound.play('touchdown', 0.6, 0.7); } V.copy(fr.fwd).multiplyScalar(T.dir * r).addScaledVector(up, FEET + y0); const p = V.clone().add(fr.pos); Q.setFromAxisAngle(fr.side, -T.dir * a * Math.PI / 180); g.position.sub(p).applyQuaternion(Q).add(p); g.quaternion.premultiply(Q); }
  }
  // The sun's shadow has to reach from the ship down to the ground.
  shadow(sun2, k, up, sun) {
    const c = sun2.shadow.camera, e = Math.max(0.2, up.dot(sun)), far = k.s.body === 'moon' && k.agl < 420 ? Math.round((100 + Math.max(0, k.agl) / e) / 40 + 1) * 40 : 140; if (c.far === far) return; c.far = far; c.updateProjectionMatrix(); sun2.shadow.bias = -0.0006 * 135 / (far - c.near);
  }
  event(type, d) {
    const G = this.game, S0 = G.sound, D = G.dash, f = G.f, fr = G.fr; if (!f) return;
    if (type === 'contact') { S0.play('touchdown', 0.6, 0.85); S0.play('stamp', 0.25, 0.7); G.jolt = 0.35; D.shout('Contact!', 'good'); G.view.burst(V.copy(fr.pos).addScaledVector(fr.up, -f.k.W.cm + FEET + 0.3), fr.up, 10, '#cfc9be', 0.7, 6, 1.1); }
    if (type === 'ramp') { this.rampT = 0; S0.play('servo', 0.6, 0.9); } if (type === 'walk') this.walk.start(); if (type === 'letgo') { this.walk.drop(); S0.play('tick', 0.4); G.later(() => { if (G.f === f) { S0.play('touchdown', 0.3, 1.5); D.shout('Together!', 'good'); } }, 1.25); } if (type === 'athome') this.walk.home(); if (type === 'rover') { this.rollT = 0; this.lastX = 0.25; S0.play('servo', 0.4, 0.7); G.later(() => { if (G.f === f) S0.play('servo', 0.3, 0.75); }, 2); } if (type === 'flag') { this.flagT = 0; S0.play('pop', 0.6); G.view.burst(this.flag.getWorldPosition(new THREE.Vector3()), fr.up, 6, '#cfc9be', 0.35, 2.4, 0.9); }
    if (type === 'fail' && f.k.s.body === 'moon') { if (d.stamp === 'NEW CRATER') { this.hole.visible = f.k.agl < 12; if (!f.k.s.dead) { G.view.explode(f.k, fr); S0.play('crash', 0.8) || S0.crunch(); G.jolt = 1.4; } } if (d.stamp === 'TIPPED OVER') this.tip = { t: 0, to: 96, w: 14, dir: Math.sign(f.m.at?.vx || 1) || 1 }; if (d.stamp === 'BELLY FLOP') this.tip = { t: 0, to: 26, w: 9, dir: 1 }; }
    if (type === 'retry') this.reset();
  }
}
