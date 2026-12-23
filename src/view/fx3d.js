// Force arrows and the guide arrow. Arrows turn to face the camera.
import * as THREE from 'three';
import { INK, slab } from './toy.js';
const cutout = (pts, depth, color) => slab(pts, depth, color, 0);

const V2 = (x, y) => new THREE.Vector2(x, y);
const ARROW = [V2(0, -0.22), V2(0.72, -0.22), V2(0.72, -0.5), V2(1, 0), V2(0.72, 0.5), V2(0.72, 0.22), V2(0, 0.22)];

export class ForceArrows3d {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group); this.arrows = {};
    for (const [k, c] of Object.entries({ lift: '#3d8fd6', weight: '#8a5a3c', thrust: INK.red, drag: '#6f7681' })) {
      const m = new THREE.Mesh(cutout(ARROW, 0.05, c, 1), new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, fog: false, toneMapped: false }));
      m.renderOrder = 10; m.matrixAutoUpdate = false; this.group.add(m); this.arrows[k] = m;
    }
    this.x = new THREE.Vector3(); this.y = new THREE.Vector3(); this.z = new THREE.Vector3(); this.p = new THREE.Vector3(); this.s = new THREE.Matrix4();
  }
  update(P, cam) {
    if (!this.group.visible) return;
    const W = P.forces.weight, wmag = Math.hypot(...W) || 1;
    this.p.set(P.p.x, P.p.y, P.p.z);
    for (const [k, m] of Object.entries(this.arrows)) {
      const f = P.forces[k], mag = Math.hypot(...f), len = Math.min(12, 6 * mag / wmag);
      m.visible = len > 0.25; if (!m.visible) continue;
      this.x.set(f[0], f[1], f[2]).divideScalar(mag);
      this.z.subVectors(cam, this.p); this.z.addScaledVector(this.x, -this.z.dot(this.x)).normalize();
      this.y.crossVectors(this.z, this.x);
      m.matrix.makeBasis(this.x, this.y, this.z).multiply(this.s.makeScale(len, 1.3, 1)).setPosition(this.p);
    }
  }
}

// A flat red arrow floating ahead of the plane, pointing at the next thing to fly to.
export class GuideArrow {
  constructor(scene) {
    const g = cutout([V2(-1.4, -0.45), V2(0.4, -0.45), V2(0.4, -1.1), V2(1.8, 0), V2(0.4, 1.1), V2(0.4, 0.45), V2(-1.4, 0.45)], 0.3, INK.red, 1).rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; scene.add(this.mesh);
    this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.c = new THREE.Vector3(); this.p = new THREE.Vector3();
  }
  update(P, target) {
    this.mesh.visible = !!target; if (!target) return;
    const up = this.c.set(P.up.x, P.up.y, P.up.z), f = this.a.set(P.fwd.x, P.fwd.y, P.fwd.z);
    f.addScaledVector(up, -f.dot(up)).normalize();
    this.p.set(P.p.x, P.p.y, P.p.z).addScaledVector(f, 14).addScaledVector(up, 3.6);
    const to = this.b.set(target[0], target[1], target[2]).sub(this.p).normalize();
    // Tilt the card back toward the chase camera so it reads from behind.
    const top = up.clone().multiplyScalar(0.55).addScaledVector(f, -0.85);
    top.addScaledVector(to, -top.dot(to));
    if (top.lengthSq() < 1e-6) return;
    top.normalize(); const right = new THREE.Vector3().crossVectors(to, top);
    this.mesh.matrix.makeBasis(to, top, right).multiply(new THREE.Matrix4().makeScale(1.7, 1.7, 1.7)).setPosition(this.p);
  }
}
