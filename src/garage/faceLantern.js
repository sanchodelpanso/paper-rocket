// A paper lantern with somebody's face on it, for the last evening (lessons/last.js): warm paper round a little flame, two hoops of bamboo, and a thread down to the meadow. The flame is a real one: over it the air rises, and so does the lantern, once somebody lets go of the thread.
import * as THREE from 'three';
import { lathe, matte, mesh, paint } from './things.js';
import { PEOPLE, faceOf } from '../story/people.js';

const BODY = lathe([[0.20, -0.46], [0.31, -0.36], [0.38, -0.18], [0.40, 0.04], [0.37, 0.24], [0.28, 0.40], [0.19, 0.47]], 26), HOOP = new THREE.TorusGeometry(1, 0.05, 7, 28).rotateX(Math.PI / 2), DISK = new THREE.CircleGeometry(0.30, 40), RIM = new THREE.TorusGeometry(0.305, 0.022, 8, 44), THREAD = new THREE.CylinderGeometry(0.005, 0.005, 1, 5).translate(0, -0.5, 0);
for (const g of [BODY, HOOP, DISK, RIM, THREAD]) g.userData.shared = true;
const load = new THREE.TextureLoader(), faces = {}, face = id => (faces[id] ||= (t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })(load.load(faceOf(id))));
const COLD = new THREE.Color('#e9dcc0'), LIT = new THREE.Color('#ffb55a');
export class FaceLantern {
  constructor(parent, id, { k = 1 } = {}) {
    this.id = id; this.who = PEOPLE[id]; const g = this.g = new THREE.Group(), b = this.b = new THREE.Group(); parent.add(g); g.add(b); g.scale.setScalar(k); this.k = k;
    this.paper = matte('#fff0d2', { emissive: '#ffb55a', emissiveIntensity: 0.05, side: THREE.DoubleSide }); mesh(BODY, this.paper, b).userData.shared = true; const wood = paint('#a8763f', { roughness: 0.7 }); for (const [y, r] of [[-0.46, 0.21], [0.47, 0.20], [0.03, 0.402]]) { const h = mesh(HOOP, wood, b, false); h.position.y = y; h.scale.set(r, r * (y === 0.03 ? 0.25 : 0.55), r); }
    this.front = new THREE.Group(); b.add(this.front); this.pic = matte('#ffffff', { map: face(id), emissive: '#ffffff', emissiveMap: face(id), emissiveIntensity: 0.12 }); const d = mesh(DISK, this.pic, this.front, false); d.position.z = 0.425; mesh(RIM, paint(this.who.tint, { roughness: 0.5 }), this.front, false).position.z = 0.42;
    this.thread = mesh(THREAD, matte('#efe3c8'), g, false); this.thread.position.y = -0.46; this.home = new THREE.Vector3(); this.t = Math.random() * 9; this.fire = this.to = 0; this.swing = 0; this.vs = 0; this.free = 0; g.traverse(o => { o.userData.shared = true; });
  }
  at(x, y, z) { this.home.set(x, y, z); return this; }
  light(on = true) { this.to = on ? 1 : 0; return this; }
  push(v = 1) { this.vs += v; }
  // eye: the camera in the parent's frame; the face turns to it, as people do
  update(dt, eye) {
    this.t += dt; this.fire += (this.to - this.fire) * Math.min(1, dt * 3.2); this.vs += (-this.swing * 22 - this.vs * 1.6) * dt; this.swing += this.vs * dt; if (this.free) { this.rise = Math.min(1.5, (this.rise || 0) + dt * 0.35); this.home.y += this.rise * dt; this.home.x += Math.sin(this.t * 0.4) * 0.12 * dt; }
    const t = this.t, g = this.g; g.position.set(this.home.x + Math.sin(t * 0.7) * 0.05, this.home.y + Math.sin(t * 0.9 + 1) * 0.06, this.home.z + Math.cos(t * 0.6) * 0.05); this.b.rotation.z = Math.sin(t * 0.8) * 0.05 + this.swing * 0.35; this.b.rotation.x = Math.cos(t * 0.63) * 0.04;
    if (eye) { const a = Math.atan2(eye.x - g.position.x, eye.z - g.position.z), d = a - this.front.rotation.y; this.front.rotation.y += (d - Math.round(d / 6.2832) * 6.2832) * Math.min(1, dt * 5); }
    const f = this.fire * (0.94 + 0.06 * Math.sin(t * 11) * Math.sin(t * 7.3)); this.paper.emissiveIntensity = 0.04 + 0.85 * f; this.paper.color.lerpColors(COLD, LIT, this.fire * 0.6); this.pic.emissiveIntensity = 0.10 + 0.55 * f; this.thread.visible = !this.free; this.thread.scale.y = Math.max(0.01, (g.position.y - 0.46 * this.k + 0.1) / this.k);
  }
  dispose() { this.g.removeFromParent(); this.g.traverse(o => { if (o.isMesh) o.material.dispose(); }); }
}
