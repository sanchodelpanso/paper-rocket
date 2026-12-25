// Things in the air: storm clouds with toy lightning bolts (Mission 4), streamers that show a light wind (Missions 4 and 5), the band of
// crosswind (Mission 7), which live in the world near the launch site, and the lumps of thick air that knock a ship coming home (Missions 10 and 11).
import * as THREE from 'three';
import { puffBall, rng, paint, shadeBottom, slab } from './toy.js';
import { clamp, smooth } from '../sim/planet.js';
import { AIR } from '../sim/size.js';
import { Ribbons, PUSH } from './ribbons.js';
import { plainMaterial } from './chunks.js';

const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0);
let cloudGeo = null, boltGeo = null;
export class StormClouds {
  constructor(scene) { this.group = new THREE.Group(); scene.add(this.group); this.list = []; }
  // place(x, z, h) → [x, y, z] in the world; up, fwd: axes at the pad
  set(clouds, place, up, fwd) {
    for (const c of this.list) this.group.remove(c.g); this.list = []; if (!clouds) return; cloudGeo ||= [4, 11, 27].map(s => shadeBottom(paint(puffBall(0.62, 13, rng(s), { detail: 2, spread: 0.95, squashY: 0.78 }), '#8d97aa'), -0.7, 0.45, 0.55)); const V2 = (x, y) => new THREE.Vector2(x, y); boltGeo ||= slab([V2(0.12, 1), V2(-0.42, 0.02), V2(-0.02, 0.06), V2(-0.2, -1), V2(0.46, 0.2), V2(0.06, 0.16), V2(0.5, 1)], 0.18, '#ffd34a', 0.02);
    const side = new THREE.Vector3().crossVectors(fwd, up);
    clouds.forEach((c, i) => { const g = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#59647c', emissiveIntensity: 0.35 }), m = new THREE.Mesh(cloudGeo[i % 3], mat); m.scale.set(c.r * 0.98, c.r * 0.86, c.r * 0.86); m.castShadow = true; const bolts = [-0.45, 0.1, 0.52].map((x, j) => { const b = new THREE.Mesh(boltGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); b.position.set(x * c.r, -c.r * (0.74 + (j % 2) * 0.12), c.r * 0.34); b.scale.setScalar(c.r * (0.24 + (j % 2) * 0.07)); g.add(b); return b; }); g.add(m); g.position.set(...place(c.x, 0, c.h)); g.quaternion.setFromRotationMatrix(M.makeBasis(fwd, up, side)); this.group.add(g); this.list.push({ g, m, mat, bolts, c, hot: 0, t: i * 1.7 }); });
  }
  zap(c) { const o = this.list.find(x => x.c === c); if (o) o.hot = 1; }
  // away: the storm has moved on (the rocket is coming down, and nobody can steer it any more): the clouds shrink out of the picture.
  update(dt, away = false) { for (const o of this.list) { o.k = clamp((o.k ?? 1) + (away ? -dt : dt) / 1.4, 0, 1); o.g.scale.setScalar(Math.max(1e-3, o.k)); o.g.visible = o.k > 0; o.t += dt; o.hot = Math.max(0, o.hot - dt * 1.4); const f = Math.max(o.hot, (o.t % 3.1) < 0.16 ? 0.55 : 0); o.mat.emissiveIntensity = 0.35 + f * 2.2; o.mat.emissive.set(f > 0.05 ? '#d9e2ff' : '#59647c'); o.bolts.forEach((b, j) => { b.visible = f > 0.05 || (o.t * 1.3 + j * 0.9) % 2.4 < 1.5; b.rotation.z = Math.sin(o.t * 1.4 + j) * 0.07; }); o.m.position.y = Math.sin(o.t * 0.8) * 0.8; } }
  get visible() { return this.group.visible; } set visible(v) { this.group.visible = v; }
}

// Paper streamers riding on the wind, in a box that moves along with the rocket. wind(h) in m/s along fwd.
export class WindStreaks {
  constructor(scene, n = 46) { this.n = n; const g = new THREE.BoxGeometry(1, 0.05, 0.05), m = this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.82, depthWrite: false }), n); m.frustumCulled = false; m.visible = false; scene.add(m); const r = rng(9); this.p = Array.from({ length: n }, () => ({ x: r() * 150 - 75, y: r() * 120 - 60, z: r() * 70 - 45, l: 3 + r() * 6, k: 0.8 + r() * 0.5, w: r() * 6 })); this.t = 0; }
  // pos: the rocket in the world; h: its height; axes at the rocket
  update(dt, pos, h, up, fwd, side, wind) {
    const m = this.mesh; m.visible = !!wind && h < 1000 * AIR; if (!m.visible) return; this.t += dt; Q.setFromUnitVectors(X, fwd); let any = false;
    this.p.forEach((q, i) => { const y = ((q.y - h * 1 + 1e5) % 120) - 60, alt = h + y, w = alt > 3 ? wind(alt) : 0; q.x += w * q.k * 1.5 * dt; if (q.x > 75) q.x -= 150; if (q.x < -75) q.x += 150; const a = clamp(Math.abs(w) / 6, 0, 1.4) * clamp((75 - Math.abs(q.x)) / 20, 0, 1); any ||= a > 0; P.copy(pos).addScaledVector(fwd, q.x).addScaledVector(up, y + Math.sin(this.t * 2 + q.w) * 0.6).addScaledVector(side, q.z); M.compose(P, Q, S.set(Math.max(1e-3, q.l * a), a > 0 ? 1 : 1e-3, 1)); m.setMatrixAt(i, M); }); m.visible = any; m.instanceMatrix.needsUpdate = true;
  }
}

// A layer of crosswind over the pad: orange ribbons stream through it, to be seen from far below. band: { from, to } heights in metres.
export class WindBand {
  constructor(scene) { this.scene = scene; this.r = null; this.uT = { value: 0 }; }
  // place(x, z, h) → [x, y, z] in the world; way: where the wind blows (Vector3)
  set(band, place, way) {
    this.r?.dispose(); this.r = null; this.band = band || null; if (!band) return; const q = rng(77), n = 120 * AIR, w = [way.x, way.y, way.z], list = [];
    for (let k = 0; k < n; k++) { const h = band.from - 8 + (band.to - band.from + 16) * ((k + q() * 0.9) / n), near = k % 9 === 4; list.push({ p: place((q() * 2 - 1) * 62, near ? 9 + q() * 9 : -9 - q() * 74, h), way: w, phase: q(), pace: 0.8 + q() * 0.45, length: 11 + q() * 12, half: near ? 0.34 : 0.5 + q() * 0.45 }); }   // most of them behind the rocket, a few in front of it
    for (let k = 0; k < 90 * AIR; k++) { const h = band.from + (band.to - band.from) * ((k * 0.618 + q() * 0.2) % 1), z = -95 - 260 * ((k + q()) / (90 * AIR)); list.push({ p: place((q() * 2 - 1) * (90 - z * 0.45), z, h), way: w, phase: q(), pace: 0.8 + q() * 0.45, length: 20 + q() * 16, half: 0.9 + q() * 0.7 }); }   // big ones far behind: they show the band from below, long before the rocket is in it
    this.r = new Ribbons(list, PUSH.bad, { range: 120, sway: 0.42, uT: this.uT }); this.r.mesh.visible = false; this.scene.add(this.r.mesh);
  }
  // dt: seconds of the flight · speed: how fast the wind blows there (m/s) · h: how high the rocket is
  update(dt, speed, h) { if (!this.r) return; this.uT.value += dt; this.r.flow += speed * 1.7 * dt; this.r.mesh.visible = h < this.band.to + 420; }
}

// Lumps of thicker air: little clouds that come flying toward the shield from above or below, and burst on it. They live in the scene over the world.
const LUMP = 6.5, V = new THREE.Vector3(), U = new THREE.Vector3(), D = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), TINT = new THREE.Color();   // LUMP: how fast one comes closer (m per second of the flight)
export class AirLumps {
  constructor(parent) { this.group = new THREE.Group(); parent.add(this.group); this.group.visible = false; this.t = 0; this.pool = []; this.at = new Map(); }
  make() {
    lumpGeo ||= shadeBottom(paint(puffBall(0.62, 9, rng(31), { detail: 2, spread: 0.95, squashY: 0.82 }), '#ffffff'), -0.7, 0.5, 0.66);
    const g = new THREE.Group(), mat = plainMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, color: '#dbe7f6', emissive: '#6f86a8', emissiveIntensity: 0.5 })); g.balls = [[0, 1, 0], [-1.15, 0.72, 0.18], [-2.05, 0.47, -0.16], [-2.75, 0.27, 0.1]].map(([y, s, x], i) => { const m = new THREE.Mesh(lumpGeo, mat); m.position.set(x, y, 0); m.scale.setScalar(s); m.userData.s = s; m.rotation.set(i, i * 2, 0); g.add(m); return m; }); g.mat = mat; this.group.add(g); return g;
  }
  // list: [{ i, left: seconds until it hits, k: + from below, − from above, big: 0 … 1 }] · fr: the ship's frame (pos, up, air)
  update(dt, fr, list) {
    this.at.clear(); this.group.visible = list.length > 0; if (!list.length) return; this.t += dt; V.copy(fr.air).normalize(); U.copy(fr.up).addScaledVector(V, -fr.up.dot(V)).normalize();
    while (this.pool.length < list.length) this.pool.push(this.make());
    this.pool.forEach((g, j) => {
      const l = list[j]; g.visible = !!l; if (!l) return; const s = -Math.sign(l.k), x = Math.max(l.left, 0) * LUMP + 1.55, gone = l.left < 0 ? clamp(-l.left / 0.16, 0, 1) : 0, size = (0.5 + 0.24 * l.big) * (1 - gone);
      g.position.copy(fr.pos).addScaledVector(V, x).addScaledVector(U, s * (1.12 + 0.3 * gone)); g.quaternion.setFromUnitVectors(Y, D.copy(V).negate()); g.scale.setScalar(Math.max(1e-3, size)); g.scale.y *= 1.15; g.balls.forEach((b, i) => { b.rotation.y = this.t * (1.6 - i * 0.3) + i; }); g.mat.color.copy(TINT.set('#dbe7f6')).lerp(HOT, smooth(4.5, 1.6, x) * 0.75); this.at.set(l.i, g.position);
    });
  }
  hide() { this.group.visible = false; this.at.clear(); }
}
const HOT = new THREE.Color('#ffc58a'); let lumpGeo = null;
