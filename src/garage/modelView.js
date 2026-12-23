// ?model=name: one model of assets/models/ alone in the game's own light and look, for checking it (a tool, not part of the game).
//   az, el, d, fov   where the camera stands: degrees round (0 looks at the model from its +z side, 90 from +x), degrees up, metres
//   x, y, z          what it looks at, in the model's own frame (default: its middle)
//   s                scale · turn: degrees about y · at=hall: stand in the garage's place instead of on the grass before it
//   show, hide       node names, comma separated (hide wins) · pull=0..1: each node moves by its extras.pull (metres) times this
//   rot=node:deg,…   turns nodes about their extras.axis (default x) · move=node:x:y:z,…
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mats } from '../view/toy.js';
import { garageMatrix } from './place.js';

export function dress(root) {   // kit-style meshes (vertex colours with a tint mask) share the world's prop material
  root.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (o.geometry.attributes.color?.itemSize === 4 && !/^jet_/.test(o.material.name)) o.material = mats.prop;   /* the jet has paints of its own under its baked shade */ if (o.material.transparent) { o.castShadow = false; o.material.depthWrite = false; } });
  return root;
}
export class ModelView {
  constructor({ scene, camera, params }) {
    this.camera = camera; this.p = params; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.ready = false; scene.add(this.root);
    this.focus = new THREE.Vector3(); this.near = 0.05; this.load();
  }
  num(k, d) { return this.p.has(k) ? parseFloat(this.p.get(k)) : d; }
  async load() {
    const p = this.p, g = this.root, hall = p.get('at') === 'hall', M = garageMatrix().clone(); if (!hall) M.multiply(new THREE.Matrix4().makeTranslation(0, 0, 22));
    g.matrix.copy(M); g.updateMatrixWorld(true);
    for (const name of p.get('model').split(',')) {
      const gltf = await new GLTFLoader().loadAsync(`assets/models/${name}.glb`), o = dress(gltf.scene), s = this.num('s', 1); o.scale.setScalar(s); o.rotation.y = this.num('turn', 0) * Math.PI / 180; g.add(o); this.nodes = {}; o.traverse(n => { if (n.name) this.nodes[n.name] = n; });
      const list = k => (p.get(k) || '').split(',').filter(Boolean), only = list('show');
      if (only.length) o.traverse(n => { if (n.isMesh) { let v = false; for (let q = n; q; q = q.parent) v ||= only.includes(q.name); n.visible = v; } });
      for (const n of list('hide')) if (this.nodes[n]) this.nodes[n].visible = false;
      const k = this.num('pull', 0); if (k) for (const n of Object.values(this.nodes)) { const v = n.userData.pull; if (v) n.position.add(new THREE.Vector3(...v).multiplyScalar(k)); }
      for (const r of list('rot')) { const [n, deg] = r.split(':'), o2 = this.nodes[n]; if (o2) o2.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...(o2.userData.axis || [1, 0, 0])).normalize(), deg * Math.PI / 180)); }
      for (const r of list('move')) { const [n, x, y, z] = r.split(':'), o2 = this.nodes[n]; if (o2) o2.position.add(new THREE.Vector3(+x, +y, +z)); }
    }
    g.updateMatrixWorld(true);
    const inv = g.matrixWorld.clone().invert(), box = new THREE.Box3(); g.traverse(n => { if (n.isMesh && n.visible) { n.geometry.computeBoundingBox(); box.union(n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld.clone().premultiply(inv))); } });
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()); console.log('MODEL', p.get('model'), 'size', size.toArray().map(v => v.toFixed(2)).join(' × '), 'min', box.min.toArray().map(v => v.toFixed(2)).join(' '));
    this.at = new THREE.Vector3(this.num('x', c.x), this.num('y', c.y), this.num('z', c.z)); this.d = this.num('d', size.length() * 1.25); this.ready = true;
  }
  frame() {
    const cam = this.camera, az = this.num('az', 30) * Math.PI / 180, el = this.num('el', 12) * Math.PI / 180, M = this.root.matrix, at = this.at || new THREE.Vector3(0, 1, 0), d = this.d || 8;
    const p = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(at);
    cam.position.copy(p.applyMatrix4(M)); this.focus.copy(at).applyMatrix4(M); cam.up.set(0, 1, 0).transformDirection(M); cam.lookAt(this.focus); const f = this.num('fov', 35); if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
}
