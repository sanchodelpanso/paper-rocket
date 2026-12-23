// An arrow of light from a wagon to the place on the rocket where the part belongs: small golden darts that fly along an arc.
import * as THREE from 'three';
import { PARTS } from '../sim/parts.js';
import { DECK } from './stack.js';

const N = 7, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), P = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4(), X = new THREE.Vector3(), F = new THREE.Vector3(0, 0.2, 1).normalize(), F2 = new THREE.Vector3(), R = new THREE.Matrix4(), smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export class Beam {
  constructor(yard) { this.yard = yard; const h = new THREE.Shape([[0, 0.62], [0.52, 0.02], [0.2, 0.02], [0.2, -0.5], [-0.2, -0.5], [-0.2, 0.02], [-0.52, 0.02]].map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(h, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06); this.m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#ffd84a' }), N); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = false; this.m.visible = false; yard.root.add(this.m); this.k = 0; this.t = 0; }
  // from: the part on its wagon, top: how high it is; c: the cell it belongs to
  aim(from, top, c) { A.copy(from); A.y += top + 0.5; const h = PARTS[c.want].h; B.set(0, DECK + c.ty + h / 2, PARTS[c.want].side ? 1.8 : 1.5); C.copy(A).add(B).multiplyScalar(0.5); C.y = Math.max(A.y, B.y) + 3.2; C.x += 1.5; }
  update(dt, on) {
    this.t += dt; this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 6); const m = this.m; m.visible = this.k > 0.03; if (!m.visible) return; for (let i = 0; i < N; i++) { const u = (i / N + this.t * 0.34) % 1, v = 1 - u; P.set(0, 0, 0).addScaledVector(A, v * v).addScaledVector(C, 2 * u * v).addScaledVector(B, u * u); D.set(0, 0, 0).addScaledVector(A, -2 * v).addScaledVector(C, 2 * (v - u)).addScaledVector(B, 2 * u).normalize(); X.crossVectors(D, F).normalize(); F2.crossVectors(X, D); Q.setFromRotationMatrix(R.makeBasis(X, D, F2)); const s = this.k * smooth(0, 0.14, u) * smooth(1, 0.88, u) * (0.8 + 0.3 * u); M.compose(P, Q, S.set(s, s, s)); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true;
  }
}
