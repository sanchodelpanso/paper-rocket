// Which way a thing looks. Only three's core by its path: the ground workers (tileWorker.js) read this too.
import * as THREE from '../../vendor/three/three.core.js';
const Y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
// The yaw (about the local up, as decor's put() uses it) that turns a model's front (+z) toward the world vector f.
export function yawFor(d, f) {
  _q.setFromUnitVectors(Y, d).invert();
  _v.set(f[0], f[1], f[2]).applyQuaternion(_q);
  return Math.atan2(_v.x, _v.z);
}
