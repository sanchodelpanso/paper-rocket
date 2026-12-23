// The fire of the engines in the yard, in the painter's shader (view/paintedFire.js) in both looks. It takes the place of the flames of the flight
// (view/flame.js) and is used in the same way: set(power, air, t).
import * as THREE from 'three';
import { paintedFire } from '../view/paintedFire.js';

const KINDS = { liquid: { len: 10 }, solid: { len: 11 }, vac: { len: 8 }, ion: { len: 13, slim: 0.72 } };   // len: length per radius of the bell, in air · slim: stays a narrow beam in space
const shell = new THREE.CylinderGeometry(1, 1, 1, 28, 30, true).translate(0, -0.5, 0); shell.userData.keep = true;

export class Fire {
  constructor(kind, r) {
    const K = this.K = KINDS[kind] || KINDS.liquid; this.r = r; this.group = new THREE.Group(); this.group.visible = false; const u = this.u = { uLen: { value: 1 }, uR: { value: r }, uAir: { value: 1 }, uT: { value: 0 }, uPow: { value: 0 } };
    const m = new THREE.Mesh(shell, paintedFire(kind, u)); m.frustumCulled = false; m.renderOrder = 6; m.castShadow = m.receiveShadow = false; m.userData.flame = m.userData.shared = true; this.group.add(m); this.seed = Math.random() * 40;
  }
  // power 0..1, air 0..1 (the pressure outside), t seconds
  set(power, air, t) { this.group.visible = power > 0.02; if (power <= 0.02) return; const K = this.K, u = this.u, a = K.slim ?? Math.sqrt(Math.min(1, air)), s = t + this.seed; u.uT.value = s % 100; u.uAir.value = a; u.uPow.value = Math.min(1, power * 1.15); u.uLen.value = this.r * K.len * (0.25 + 0.75 * power) * (a + (1 - a) * 1.2) * (1 + 0.04 * Math.sin(s * 47) + 0.03 * Math.sin(s * 71)); }
}
