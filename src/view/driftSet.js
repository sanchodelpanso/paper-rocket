// The things of Mission 9, drawn in the scene over the world: the stray satellite with its lamp, two walls of old junk with a ring of lamps in the
// gap of each, the lit parking frame, and what the player steers by: the dashed line the ship glides along (red: it ends at a piece of junk, green: it leads
// through the lamps) and the ghost ship that floats where it would stand still if it braked now. Flakes of paint and ice hang in space all around. They
// stand still beside the satellite, so when they stream past you can see how fast you glide.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { plainMaterial, PLAIN } from './chunks.js';
import { axes, spot } from '../sim/drift.js';
import { junkAt, outlook, BAY, FREE, GAPS } from '../game/legs/drift.js';
import { bay } from '../garage/parking.js';
import { Lamps } from '../garage/fair.js';
import { makeStack, weigh } from '../sim/parts.js';
import { worldOfSpace } from '../sim/celestial.js';
import { cross } from '../sim/vec.js';

const V = (a, o = new THREE.Vector3()) => o.set(a[0], a[1], a[2]), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
let LIB = null;
const load = env => (LIB ||= (async () => { const L = new GLTFLoader(), out = {}; await Promise.all(['stray_sat', 'junk_panel', 'junk_tank', 'junk_frame'].map(async n => { const g = (await L.loadAsync(`assets/models/${n}.glb`)).scene; g.traverse(o => { if (!o.isMesh) return; o.material = plainMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25, envMap: env, envMapIntensity: 0.7 })); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }); out[n] = g; })); return out; })());

// Small things that hang still in space, so that gliding can be seen. box: metres across.
export class Flakes {
  constructor(parent, { n = 320, box = 70, color = [1, 0.97, 0.88], size = 0.085 } = {}) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n); let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { p[i * 3] = rnd(); p[i * 3 + 1] = rnd(); p[i * 3 + 2] = rnd(); s[i] = rnd(); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
    this.u = { uAt: { value: new THREE.Vector3() }, uX: { value: new THREE.Vector3() }, uY: { value: new THREE.Vector3() }, uZ: { value: new THREE.Vector3() }, uBox: { value: box }, uT: { value: 0 }, uC: { value: new THREE.Color(...color) }, uLit: { value: 1 }, uH: { value: 800 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `attribute float seed; uniform vec3 uAt, uX, uY, uZ; uniform float uBox, uT, uH; varying float vA; void main(){ vec3 q = (fract(position - uAt / uBox) - 0.5) * uBox; float r = length(q) / (uBox * 0.5); vec3 transformed = uX * q.x + uY * q.y + uZ * q.z; ${PLAIN.project_vertex}
      vA = smoothstep(1.0, 0.7, r) * smoothstep(3.0, 7.0, -mvPosition.z) * (0.55 + 0.45 * sin(uT * (1.0 + seed * 3.0) + seed * 40.0)); gl_PointSize = max(1.2, ${size.toFixed(3)} * (0.5 + seed) * uH / max(0.5, -mvPosition.z)); }`, fragmentShader: `uniform vec3 uC; uniform float uLit; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uC * (0.25 + 0.75 * uLit), smoothstep(1.0, 0.35, d) * vA * 0.85);
#include <colorspace_fragment>
}` });
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; parent.add(this.mesh);
  }
  // at: place of the ship among the flakes (m) · pos: the ship in the world · fwd, up, side: the axes `at` is measured along
  update(at, pos, fwd, up, side, t, lit = 1) { const u = this.u; u.uAt.value.set(...at); u.uX.value.copy(fwd); u.uY.value.copy(up); u.uZ.value.copy(side); u.uT.value = t; u.uLit.value = lit; u.uH.value = innerHeight * Math.min(2, devicePixelRatio || 1); this.mesh.position.copy(pos); }
}

// A ship of blue light: its edges glow, and one looks right through it.
const ghostMaterial = () => new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color('#9fdcff') }, uA: { value: 1 } }, transparent: true, depthWrite: false, vertexShader: `varying vec3 vN, vE; void main(){ vec3 transformed = position; ${PLAIN.project_vertex}
  vN = normalize(normalMatrix * normal); vE = -mvPosition.xyz; }`, fragmentShader: `uniform vec3 uC; uniform float uA; varying vec3 vN, vE; void main(){ float k = 1.0 - abs(dot(normalize(vN), normalize(vE))); gl_FragColor = vec4(mix(uC, vec3(1.0), 0.75 * k * k * k), uA * (0.24 + 0.76 * k * k)); }` });
const DASH = 2.4, GREEN = new THREE.Color('#8bea6a'), RED = new THREE.Color('#ff5a45'), WHITE = new THREE.Color('#fff6e0'), BLUE = new THREE.Color('#9fdcff'), DEEP = new THREE.Color('#1c5fc4') /* on the bright sky of the classic look */, Y1 = new THREE.Vector3(0, 1, 0), O3 = new THREE.Object3D(), T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), T3 = new THREE.Vector3();

// The Kettle's tune: when (s), from one height of tone to another, how long. It whistles, so each tone slides up into its place.
const KETTLE = [[0, 880, 1319, 0.3], [0.32, 1175, 1319, 0.16], [0.5, 1319, 1568, 0.3], [0.86, 1175, 1319, 0.16], [1.04, 1047, 1175, 0.3], [1.4, 1175, 1760, 0.7]];
export class DriftSet {
  constructor(game) { this.game = game; this.group = new THREE.Group(); this.junk = []; this.t = 0; }
  async load(lib) {
    const L = this.lib = await load(lib.env.space); if (this.sat) return; this.sat = new THREE.Group(); this.satIn = L.stray_sat; this.sat.add(this.satIn); const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), plainMaterial(new THREE.MeshBasicMaterial({ color: '#39ff7a' }))); lamp.position.set(0.55, 1.35, 0.62); this.lamp = lamp; this.satIn.add(lamp);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: '#6cffa0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.halo.scale.setScalar(3.4); lamp.add(this.halo);
    this.waves = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48), plainMaterial(new THREE.MeshBasicMaterial({ color: '#9fe4ff', transparent: true, depthWrite: false }))); m.frustumCulled = false; this.group.add(m); return m; }); this.group.add(this.sat); this.flakes = new Flakes(this.group, { n: 460, size: 0.15, box: 80 });
    // The rings in the gaps and the parking frame, all of lamps.
    const plain = g => g.traverse(o => { if (o.isMesh) { plainMaterial(o.material); o.frustumCulled = false; } }), R = FREE + 0.9; this.rings = GAPS.map(() => { const l = new Lamps(Array.from({ length: 24 }, (_, i) => new THREE.Vector3(0, Math.sin(i / 24 * 6.2832) * R, Math.cos(i / 24 * 6.2832) * R)), { every: 2, wire: 0.13, bulb: 0.36, color: '#e8e2d2' }); plain(l.g); this.group.add(l.g); return l; });
    this.bay = bay({ half: 6.4, h: 5.4, w: 4.2, every: 1.5, wire: 0.11, bulb: 0.27, plate: 1.7 }); plain(this.bay.g); this.group.add(this.bay.g);
    // The line, the ghost, and a ring round the piece of junk in the way.
    this.line = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1, 1, 3, 8), plainMaterial(new THREE.MeshBasicMaterial({ color: '#ffffff' })), 40); this.line.frustumCulled = false; this.group.add(this.line);
    this.warn = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.13, 8, 44), plainMaterial(new THREE.MeshBasicMaterial({ color: '#ff5a45' }))); this.warn.frustumCulled = false; this.group.add(this.warn);
    this.ghost = new THREE.Group(); this.ghostM = ghostMaterial(); const S = makeStack(['service', 'capsule']), cm = weigh(S.parts).cm; for (const p of S.parts) { const g = this.game.view.make(p.id, false).g; g.position.y = p.y - cm; g.traverse(o => { if (o.isMesh) { o.material = this.ghostM; o.castShadow = o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = 6; } }); this.ghost.add(g); } this.group.add(this.ghost); this.solid = 0;
  }
  open(f) { this.game.over.add(this.group); for (const j of this.junk) this.group.remove(j); this.junk = f.m.junk.map(j => { const o = new THREE.Group(); o.add(this.lib[j.kind].clone(true)); o.scale.setScalar(1.3); this.group.add(o); return o; }); this.group.visible = true; this.solid = 0; this.missed = []; }
  close() { this.group.removeFromParent(); }
  update(f, fr, dt) {
    const D = f.drift; if (!D || !this.sat) return; this.t += dt; const t = f.k.s.t, W = v => V(worldOfSpace(v, t)), A = axes(D, t), side = cross(A.ahead, A.up), X = W(A.ahead), Y = W(A.up), Z = W(side); Q.setFromRotationMatrix(M.makeBasis(X, Y, Z)); const woke = f.m.woke, q = this.t; this.lit = this.game.lit ?? 1;
    this.sat.position.copy(W(spot(D, t, 0, 0))); this.sat.quaternion.copy(Q); this.tumble = (this.tumble ?? 1) + ((woke ? 0 : 1) - (this.tumble ?? 1)) * Math.min(1, dt * 0.9); this.spin = (this.spin || 0) + dt * 0.16 * this.tumble; this.satIn.rotation.set(Math.sin(this.spin * 0.8) * 0.3 * this.tumble, this.spin, 0.24 * this.tumble); const on = woke ? 0.55 + 0.45 * Math.sin(q * 9) : 0; this.lamp.material.color.set(woke ? '#b8ffd0' : '#5a3330'); this.halo.material.opacity = on; this.halo.visible = !!woke;
    f.m.junk.forEach((j, i) => { const o = this.junk[i], p = junkAt(j, t - D.t0); if (!o) return; o.position.copy(W(spot(D, t, p.x, p.y))); o.quaternion.copy(Q); o.children[0].rotation.set(q * j.w, q * j.w * 0.7 + i, i); });
    const call = f.m.hold > 0.3 && !woke; this.waves.forEach((w, i) => { w.visible = call; if (!call) return; const k = (q * 0.75 + i / 3) % 1; w.position.lerpVectors(fr.pos, this.sat.position, 0.12 + k * 0.8); w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.sat.position.clone().sub(fr.pos).normalize()); w.scale.setScalar(0.6 + k * 1.7); w.material.opacity = Math.sin(k * Math.PI) * 0.8; });
    this.flakes.update([D.x, D.y, 0], fr.pos, X, Y, Z, q, this.lit); this.guides(f, fr, dt, (x, y, o) => o.copy(W(spot(D, t, x, y))), X, Y, Z);
  }
  // Lamps, line and ghost: all of them show what outlook() in game/legs/drift.js says. at(x, y, o): a place beside the satellite in the world.
  guides(f, fr, dt, at, X, Y, Z) {
    const D = f.drift, m = f.m, w = outlook(f), q = this.t, cam = this.game.camera.position, over = m.woke || f.over; this.rings.forEach((l, i) => { at(GAPS[i].x, GAPS[i].y, l.g.position); l.g.quaternion.copy(Q); l.light(i < m.passed ? this.missed?.[i] ? 'miss' : 'hit' : i > m.passed ? 'off' : w.ok ? 'hit' : 'next'); l.update(dt); });
    at(BAY.x, BAY.y, this.bay.g.position); this.bay.g.quaternion.copy(Q); this.bay.light(m.woke || w.on || m.hold > 0 ? 'hit' : w.past ? 'bad' : w.last ? 'next' : 'off'); this.bay.update(dt, q);
    // The dashes hang still in space, and the ship glides along them.
    let n = 0; if (w.v > 0.25 && !over) { const ux = D.vx / w.v, uy = D.vy / w.v, from = 3.6, far = Math.min(w.far, 80), s0 = D.x * ux + D.y * uy, c = w.hit ? RED : w.ok ? GREEN : WHITE; T1.copy(X).multiplyScalar(ux).addScaledVector(Y, uy); O3.quaternion.setFromUnitVectors(Y1, T1); this.line.material.color.copy(c); for (let k = Math.ceil((s0 + from) / DASH); n < 40; k++) { const s = k * DASH - s0; if (s > far) break; at(D.x + ux * s, D.y + uy * s, O3.position); const r = Math.max(0.05, O3.position.distanceTo(cam) * 0.0021) * Math.min(1, (s - from) / 1.5 + 0.2); O3.scale.set(r, DASH * 0.3, r); O3.updateMatrix(); this.line.setMatrixAt(n++, O3.matrix); } } this.line.count = n; this.line.visible = n > 0; this.line.instanceMatrix.needsUpdate = true;
    const j = w.hit && w.v > 0.5 && !over ? this.junk[m.junk.indexOf(w.hit.j)] : null; this.warn.visible = !!j; if (j) { this.warn.position.copy(j.position); this.warn.quaternion.copy(this.game.camera.quaternion); this.warn.scale.setScalar(1 + 0.08 * Math.sin(q * 9)); }
    // The ghost has its engine in front, as the ship would have.
    const s = !over && w.stop && w.v > 0.45 ? w.stop : null; this.solid += ((s ? 1 : 0) - this.solid) * Math.min(1, dt * 6); this.ghost.visible = !!s && this.solid > 0.02; if (!s) return; at(s.x, s.y, this.ghost.position); T2.copy(X).multiplyScalar(Math.cos(s.a)).addScaledVector(Y, Math.sin(s.a)); T3.crossVectors(T2, Z); this.ghost.quaternion.setFromRotationMatrix(M.makeBasis(T3, T2, Z));
    this.ghostM.uniforms.uC.value.copy(w.on ? GREEN : w.past ? RED : this.game.looks?.name === 'classic' ? DEEP : BLUE); this.ghostM.uniforms.uA.value = this.solid * (w.last ? 1 : 0.7) * (w.on ? 0.85 + 0.15 * Math.sin(q * 8) : 1);
  }
  event(type, d) { const S = this.game.sound; if (type === 'gap') { (this.missed ||= [])[d.i] = !d.good; if (d.good) { S.play('hoop', 0.6); this.game.dash.shout('Through!', 'good'); } } if (type === 'retry') this.missed = []; if (type === 'green') S.play('beep', 0.35, 1.5); if (type === 'ghost') { S.play('beep', 0.4, 1.2); } if (type === 'woke') this.bay.twirl(); if (type === 'bump') { S.play('touchdown', Math.min(1, 0.35 + d * 0.2), 1.25); this.game.jolt = Math.min(1, d * 0.4); } if (type === 'woke') { S.play('beep', 0.6, 1); KETTLE.forEach(([at, from, to, long], i) => this.game.later(() => S.blip(from, to, long, 'sine', 0.1), 0.35 + at)); this.game.dash.shout('It answers!', 'good'); } }
}
