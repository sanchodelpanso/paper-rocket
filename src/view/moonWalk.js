// Tomi on the Moon (Mission 12): down the ramp in long slow hops, and then a hammer and a paper plane let go at the same moment, as David Scott did it with a
// hammer and a feather in 1971. Everything falls at the Moon's own 1.62 m/s². The blue ghosts beside it do the same thing at home: there the hammer
// drops six times as hard, and the air carries the paper away. LandingSite (landingSite.js) opens it; all places are in the ship's axes: x out along the ramp, y up.
import * as THREE from 'three';
import { merge, prep, INK } from './toy.js';
import { plainMaterial } from './chunks.js';
import { flatPaint } from './moonSet.js';
import { paperPlane } from '../garage/paperPlane.js';
import { clamp, smooth } from '../sim/planet.js';

const G = 1.62, HOME = 9.81, HAND = 1.34, SPOT = [5.3, 2.3], cyl = (a, b, h, x, y, z, c, n = 12) => prep(new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), c), ball = (r, x, y, z, c) => prep(new THREE.SphereGeometry(r, 16, 12).translate(x, y, z), c);
const cap = (r, l, x, y, z, c) => prep(new THREE.CapsuleGeometry(r, l, 4, 10).translate(x, y, z), c), mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o; };
export const FALL = Math.sqrt(2 * (HAND - 0.12) / G);   // how long the hammer takes on the Moon (s)

function tomi(m) {   // a small spacesuit: he looks along +z
  const g = new THREE.Group(), W = '#f4efe4', S = '#d9d2c4'; g.add(mesh(merge([cap(0.27, 0.34, 0, 0.78, 0, W), cyl(0.285, 0.285, 0.07, 0, 0.62, 0, INK.blue || '#2b57a8', 18), cyl(0.28, 0.28, 0.05, 0, 0.56, 0, INK.gold, 18), prep(new THREE.BoxGeometry(0.46, 0.56, 0.22).translate(0, 0.86, -0.3), S), prep(new THREE.BoxGeometry(0.2, 0.13, 0.08).translate(0, 0.86, 0.27), S), cyl(0.2, 0.22, 0.08, 0, 1.1, 0, INK.gold, 18)]), m));
  const head = new THREE.Group(); head.position.y = 1.32; head.add(mesh(merge([ball(0.29, 0, 0, 0, W), ball(0.235, 0, -0.005, 0.095, '#f0b23f'), prep(new THREE.SphereGeometry(0.075, 10, 8).scale(1, 0.6, 0.35).translate(-0.09, 0.09, 0.305), '#fff1c4')]), m)); g.add(head); g.head = head;
  const limb = (x, y, geo) => { const o = new THREE.Group(); o.position.set(x, y, 0); o.add(mesh(geo, m)); g.add(o); return o; }; g.legs = [-1, 1].map(e => limb(e * 0.13, 0.5, merge([cap(0.115, 0.22, 0, -0.2, 0, W), prep(new THREE.SphereGeometry(0.15, 12, 8).scale(0.9, 0.62, 1.25).translate(0, -0.42, 0.04), '#8d8a86')])));
  g.arms = [-1, 1].map(e => limb(e * 0.29, 1.0, merge([cap(0.09, 0.3, 0, -0.22, 0, W), cyl(0.1, 0.1, 0.05, 0, -0.36, 0, INK.gold), ball(0.105, 0, -0.46, 0, '#8d8a86')]))); return g;
}
const hammer = m => mesh(merge([cyl(0.028, 0.034, 0.42, 0, -0.02, 0, '#b9793f'), prep(new THREE.BoxGeometry(0.27, 0.1, 0.1).translate(0.01, 0.2, 0), '#5c6670'), cyl(0.062, 0.062, 0.05, 0.15, 0.2, 0, '#7b8791').rotateZ(0)]), m);

// Dust without air: no cloud, every grain flies its own little arc and lies still again.
class Grains {
  constructor(n = 90) { this.m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.028, 0), flatPaint('#e4ded2', 0.95), n); this.m.frustumCulled = false; this.m.renderOrder = 4; this.p = Array.from({ length: n }, () => ({ t: 9, x: 0, y: 0, z: 0, vx: 0, vy: 1, vz: 0 })); this.i = 0; this.o = new THREE.Object3D(); }
  kick(x, y, z, n) { for (let j = 0; j < n; j++) { const a = Math.random() * 6.283, v = 0.35 + Math.random() * 0.75; Object.assign(this.p[this.i++ % this.p.length], { t: 0, x: x + Math.cos(a) * 0.1, y, z: z + Math.sin(a) * 0.1, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 0.35 + Math.random() * 0.6 }); } }
  update(dt) { this.p.forEach((q, i) => { q.t += dt; const h = q.vy * q.t - G / 2 * q.t * q.t; this.o.position.set(q.x + q.vx * q.t, q.y + h, q.z + q.vz * q.t); this.o.scale.setScalar(h > 0 ? 1 : 0); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); }); this.m.instanceMatrix.needsUpdate = true; }
}

export class MoonWalk {
  constructor(feet) {
    this.feet = feet; this.group = new THREE.Group(); const m = plainMaterial(new THREE.MeshLambertMaterial({ vertexColors: true })), blue = flatPaint('#9ad8ff', 0.55), sheet = new THREE.Group(); this.man = tomi(m); this.hammer = hammer(m); sheet.add(paperPlane()); sheet.scale.setScalar(1.5); this.paper = sheet; sheet.traverse(o => { if (o.isMesh) { const w = o.material; o.material = plainMaterial(new THREE.MeshLambertMaterial({ map: w.map, side: THREE.DoubleSide, emissive: '#fff6e0', emissiveIntensity: 0.22 })); o.castShadow = true; o.frustumCulled = false; } });
    this.g1 = hammer(blue); this.g2 = sheet.clone(true); this.g2.traverse(o => { if (o.isMesh) o.material = blue; }); for (const o of [this.g1, this.g2]) o.traverse(x => { x.castShadow = x.receiveShadow = false; x.renderOrder = 5; }); this.blue = blue; this.dust = new Grains(); this.group.add(this.dust.m); this.man.traverse(o => { o.receiveShadow = false; }); this.group.add(this.man, this.hammer, this.paper, this.g1, this.g2); this.reset();
  }
  reset() { this.t = this.dropT = this.homeT = null; this.group.visible = false; this.hits = 0; this.g1.visible = this.g2.visible = false; }
  start() { this.t = 0; this.group.visible = true; } drop() { this.dropT = 0; this.hits = 0; } home() { this.homeT = 0; }
  update(dt) {
    if (this.t === null) return; this.t += dt; this.dust.update(dt); const puff = (p, n) => this.dust.kick(...p, n),  F = this.feet, m = this.man, T = 1.05, N = 4, u = this.t / T, i = Math.min(N, Math.floor(u)), k = i >= N ? 0 : u - i, from = [1.1, 0], way = clamp((i + smooth(0, 1, k)) / N, 0, 1), x = from[0] + (SPOT[0] - from[0]) * way, z = from[1] + (SPOT[1] - from[1]) * smooth(0.3, 1, way);
    const at = q => { const X = from[0] + (SPOT[0] - from[0]) * q; return X < 2.82 ? 0.08 - (X - 1) / 1.82 * (0.08 - F) : F; }, a = at(i / N), b = at(Math.min(1, (i + 1) / N)), hop = i < N ? G / 2 * T * T * k * (1 - k) : 0, y = i < N ? a + (b - a) * k + hop : F; if (i > (this.step || 0) && i <= N) puff([x, F, z], 14); this.step = i;
    const here = i >= N ? smooth(0, 0.8, this.t - N * T) : 0, held = this.dropT === null, up = here * (held || this.dropT < 2.4 ? 1 : 1 - 0.75 * smooth(2.4, 3.2, this.dropT)); m.position.set(x, y, z); m.rotation.y = (1 - here) * 1.2 + here * 0.62; m.legs.forEach((l, j) => { l.rotation.x = i < N ? (j ? 1 : -1) * 0.5 * Math.sin(k * Math.PI) : 0; }); m.arms.forEach((r, j) => { r.rotation.z = (j ? 1 : -1) * (0.35 + 1.1 * up + (i < N ? 0.35 * Math.sin(k * Math.PI) : 0)); }); m.head.rotation.x = held ? 0 : 0.3 * smooth(0, 0.4, this.dropT) * (1 - smooth(1.9, 2.6, this.dropT));
    // what he holds hangs in his gloves until he opens them
    m.updateMatrix(); const palm = (j, o) => { const r = m.arms[j]; r.updateMatrix(); o.position.set(0, -0.5, 0).applyMatrix4(r.matrix).applyMatrix4(m.matrix); }; palm(0, this.hammer); palm(1, this.paper); this.hammer.rotation.set(0, 0, 0.1); this.paper.rotation.set(0, -0.5, 0);
    if (!held) { const g = this.dropT += dt, h0 = this.top ||= this.hammer.position.y - F - 0.12, land = Math.sqrt(2 * h0 / G), d = Math.min(h0, G / 2 * g * g); const px = this.place ||= [this.hammer.position.clone(), this.paper.position.clone()]; this.hammer.position.copy(px[0]).setY(px[0].y - d); this.paper.position.copy(px[1]).setY(px[1].y - d); if (g > land) { this.hammer.rotation.z = 0.1 + 1.35 * smooth(0, 0.35, g - land); this.hammer.position.y -= 0.06 * smooth(0, 0.35, g - land); if (!this.hits) { this.hits = 1; puff(px[0].clone().setY(F).toArray(), 16); puff(px[1].clone().setY(F).toArray(), 10); } } } else { this.top = 0; this.place = null; }
    // the same at home, as blue ghosts: the hammer falls hard, the paper sails off in a curve and comes down slowly
    const on = this.homeT !== null; this.g1.visible = this.g2.visible = on; if (on && this.place) { const g = this.homeT += dt, p = this.place, d = Math.min(p[0].y - F - 0.12, HOME / 2 * g * g), w = 2.1 * g / 1.7, sink = Math.min(p[1].y - F - 0.08, 0.42 * g), stop = (p[1].y - F - 0.08) / 0.42, s = Math.min(w, 2.1 * stop / 1.7); this.g1.position.copy(p[0]).setY(p[0].y - d); this.g1.position.x -= 0.02; this.g2.position.set(p[1].x + 1.7 * Math.sin(s), p[1].y - sink, p[1].z + 1.7 * (1 - Math.cos(s))); this.g2.rotation.set(0.35, -s, 0, 'YXZ'); this.blue.opacity = 0.6 * (1 - smooth(stop + 0.6, stop + 1.6, g)); if (g > stop + 1.6) this.homeT = null; }
  }
}
