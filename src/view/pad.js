// The launch site on the coast (sim/launchSite.js): pad, tower with swing arms, assembly hall, bunker, propellant farm, a dish
// that follows the rocket, lamp masts, and the rescue ship out at sea. Scenery, seen from planes too. Places in metres from the
// pad: x east, z south, y up from the pad's ground level.
import * as THREE from 'three';
import { mats, paint } from './toy.js';
import { LAUNCH } from '../sim/launchSite.js';
import { R, WATER, heightDir, dirOfGeo } from '../sim/planet.js';
import { meshHeightDir } from '../sim/tiles.js';
import { D2R, clamp, smooth } from '../sim/planet.js';

const U = new THREE.Vector3(...LAUNCH.dir), a = dirOfGeo(LAUNCH.lat, LAUNCH.lon + 0.05), b = dirOfGeo(LAUNCH.lat, LAUNCH.lon - 0.05);
export const EAST = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize(), SOUTH = new THREE.Vector3().crossVectors(EAST, U).normalize();
const SITE = [   // name, x, z, yaw (degrees, 0 = front to the south), mirrored
  ['pad_hall', -43, -28, 57], ['pad_bunker', -38, 37, 134], ['pad_tanks', 24, -27.2, 180, true], ['pad_truck', 41, -20, 200], ['pad_light', -23, 17, 128], ['pad_light', 27, 15, -120], ['pad_light', -14, -25, 30], ['pad_light', 40, -8, -80], ['pad_dish', -55, 6, 0], ['pad_dish', -58, -4, 0],
  ['ship_rescue', 252, 46, 24], ['buoy', 150, 26, 0], ['buoy', 176, -40, 70], ['buoy', 205, 92, 20],
];
const DECKS = [5, 10, 15, 20], BASE = 3;   // tower decks where an arm can hang, and the height of the pad's deck
const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4();

export class Pad {
  constructor(scene, models) {
    this.models = models; this.group = new THREE.Group(); this.group.name = 'launch site'; this.items = []; this.dishes = []; this.arms = []; this.swing = 0; this.want = 0; this.h = heightDir(U.x, U.y, U.z); this.origin = U.clone().multiplyScalar(R + this.h);
    this.quat = new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(EAST, U, SOUTH)); scene.add(this.group); this.bob = [];
    this.put('pad', 0, 0, 0, false, 0); const T = this.put('pad_tower', -7.5, 0, 0, false, BASE); if (!T) return;
    for (const [n, x, z, yaw, mirror] of SITE) { const o = this.put(n, x, z, yaw, mirror); if (o && (n === 'ship_rescue' || n === 'buoy')) this.bob.push({ o, p: o.position.clone(), q: o.quaternion.clone(), t: x }); if (n === 'pad_dish' && o) { const top = this.put('pad_dish_top', x, z, 0, false, o.userData.y + 4.2); this.dishes.push(top); } }
    this.apron(); this.pipes(); this.setRocket(['x'], 8.6);
  }
  // World place of a point of the site.
  at(x, y, z, out = new THREE.Vector3()) { out.copy(U).addScaledVector(EAST, x / R).addScaledVector(SOUTH, z / R).normalize(); return out.multiplyScalar(R + this.h + y); }
  ground(x, z) { this.at(x, 0, z, W).normalize(); return meshHeightDir(W.x, W.y, W.z) - this.h; }
  put(name, x, z, yaw = 0, mirror = false, y = null) {
    const m = this.models[name]; if (!m) return null; const o = new THREE.Mesh(m.geo, m.mat); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; const sea = name === 'ship_rescue' || name === 'buoy';
    const s = m.geo.boundingBox, r = Math.min(8, Math.max(s.max.x, s.max.z) * 0.6); y ??= sea ? WATER - this.h : Math.min(...[[0, 0], [r, r], [-r, r], [r, -r], [-r, -r]].map(p => this.ground(x + p[0], z + p[1]))) + 0.02; o.userData.y = y;
    this.at(x, y, z, o.position); V.copy(o.position).normalize(); o.quaternion.setFromUnitVectors(U, V).multiply(this.quat).multiply(Q.setFromAxisAngle(W.set(0, 1, 0), yaw * D2R)); if (mirror) o.scale.z = -1; this.group.add(o); this.items.push({ o, hi: m.geo, lo: m.lo || m.geo }); return o;
  }
  // Which arms hold this rocket. ids: its parts, H: its height.
  setRocket(ids, H) {
    for (const x of this.arms) this.group.remove(x.o); this.items = this.items.filter(i => !this.arms.some(x => x.o === i.o)); this.arms = []; const low = ids.includes('booster') ? 6.8 : 0, fit = DECKS.filter(d => { const y = d + BASE - LAUNCH.deck; return y > low && y + 2.2 < H - 1.6; }).slice(-3).filter((d, i, l) => l.length < 3 || i !== 1); if (!fit.length) fit.push(5);
    for (const d of fit) { const o = this.put('pad_arm', -5.5, 0, 0, false, BASE + d); if (!o) return; o.userData.q = o.quaternion.clone(); this.arms.push({ o }); } this.swing = this.want = 0; this.turnArms();
  }
  turnArms() { this.arms.forEach((x, i) => x.o.quaternion.copy(x.o.userData.q).multiply(Q.setFromAxisAngle(W.set(0, 1, 0), -72 * D2R * smooth(0, 1, clamp(this.swing * 1.25 - i * 0.12, 0, 1))))); }
  // Bare ground round the mound, blended into the grass, and the track from the hall.
  apron() {
    const pos = [], col = [], idx = [], N = 64, rings = [[13.6, 0.1], [16.2, 0.03], [19.5, 0], [22, 0]], c = [new THREE.Color('#b9b0a0'), new THREE.Color('#c9bd9f'), new THREE.Color('#bcb887'), new THREE.Color('#8fae62')];
    rings.forEach(([r, y], j) => { for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2, w = r + (j > 1 ? Math.sin(t * 7) * 0.8 + Math.sin(t * 13 + 1) * 0.5 : 0), x = Math.cos(t) * w, z = Math.sin(t) * w, g = this.ground(x, z), k = j === 0 ? 1 : j === 1 ? 0.45 : 0; this.at(x, (g + 0.09) * (1 - k) + (y + 0.02) * k + (j === 3 ? -0.12 : 0.03), z, V).sub(this.origin); pos.push(V.x, V.y, V.z); col.push(c[j].r, c[j].g, c[j].b); } });
    for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const p = j * (N + 1) + i, q = p + N + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
    const track = (pts, w, colr) => { const C = new THREE.Color(colr), n0 = pos.length / 3; pts.forEach(([x, z], i) => { const A = pts[Math.max(0, i - 1)], B = pts[Math.min(pts.length - 1, i + 1)], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz); for (const s of [-1, 1]) { const X = x - dz / l * w * s, Z = z + dx / l * w * s; this.at(X, this.ground(X, Z) + 0.16, Z, V).sub(this.origin); pos.push(V.x, V.y, V.z); col.push(C.r, C.g, C.b); } }); for (let i = 0; i < pts.length - 1; i++) { const p = n0 + i * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); } };
    const bend = (A, B, C, n = 22) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return [s * s * A[0] + 2 * s * t * B[0] + t * t * C[0], s * s * A[1] + 2 * s * t * B[1] + t * t * C[1]]; });
    track(bend([-34, -22], [-22, -14], [-14, -6]), 3.6, '#c3b592'); track(bend([-34, -22], [-22, -14], [-14, -6]), 1.1, '#a99a7c'); track(bend([-31, 30], [-20, 24], [-10, 14]), 1.5, '#c9bd9f');
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (V.fromBufferAttribute(n, i).dot(U) < 0) n.setXYZ(i, -V.x, -V.y, -V.z);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.position.copy(this.origin); m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); this.ground0 = m;
  }
  // Propellant pipes from the farm to the pad: blue oxygen, orange fuel.
  pipes() {
    const add = (pts, colr) => { const p = pts.map(([x, z]) => this.at(x, this.ground(x, z) + 0.5, z).sub(this.origin)), g = paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, false, 'catmullrom', 0.12), 40, 0.2, 8), colr), m = new THREE.Mesh(g, mats.toy); m.position.copy(this.origin); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); };
    add([[15.9, -24.15], [8, -24.15], [2.6, -24.15], [0.95, -22.6], [0.75, -20], [0.75, -15.6]], '#3f8fd0'); add([[15.9, -25], [8, -25], [1.2, -25], [-0.55, -23.4], [-0.75, -20], [-0.75, -15.6]], '#f08a2c');
  }
  update(camera, dt, t, look) {
    const d = camera.position.distanceTo(this.origin), show = d < 5200; this.group.visible = show; if (!show) return; for (const i of this.items) { const far = camera.position.distanceTo(i.o.position) > 380, g = far ? i.lo : i.hi; if (i.o.geometry !== g) i.o.geometry = g; }
    if (this.swing !== this.want) { this.swing = clamp(this.swing + Math.sign(this.want - this.swing) * dt / 1.7, 0, 1); this.turnArms(); }
    for (const b of this.bob) { V.copy(b.p).normalize(); b.o.position.copy(b.p).addScaledVector(V, Math.sin(t * 1.1 + b.t) * 0.14); b.o.quaternion.copy(b.q).multiply(Q.setFromAxisAngle(W.set(1, 0, 0.4).normalize(), Math.sin(t * 0.9 + b.t) * 0.03)); }
    for (const m of this.dishes) { if (!m) continue; V.copy(m.position).normalize(); if (look) W.copy(look).sub(m.position).normalize(); else W.copy(V).addScaledVector(EAST, 0.6).normalize(); const c = W.dot(V), lim = Math.cos(76 * D2R); if (c < lim) { W.addScaledVector(V, -c).normalize().multiplyScalar(Math.sqrt(1 - lim * lim)).addScaledVector(V, lim); } Q.setFromUnitVectors(U, V).multiply(this.quat); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(Q), q = new THREE.Quaternion().setFromUnitVectors(up, W).multiply(Q); m.quaternion.slerp(q, Math.min(1, dt * 1.6)); }
  }
  // Does something of the launch site stand between a camera and what it looks at?
  hides(cam, target) {
    const D = this._d ||= new THREE.Vector3(), C = this._c ||= new THREE.Vector3(); D.copy(target).sub(cam); const l = D.length(); D.divideScalar(l);
    for (const i of this.items) { const g = i.o.geometry; if (!g || !i.o.visible) continue; if (!g.boundingSphere) g.computeBoundingSphere(); const b = g.boundingSphere, r = Math.min(b.radius * i.o.scale.x * 0.75, 14); C.copy(b.center).applyMatrix4(i.o.matrixWorld).sub(cam); const t = C.dot(D); if (t < -r || t > l - 2) continue; if (C.addScaledVector(D, -clamp(t, 0, l)).length() < r) return true; }
    return false;
  }
}
