// World models (assets/models/*.glb). Each file is one mesh standing on y = 0, centred in x/z.
// Kit models are modelled in code in Blender (tools/build_world.py, tools/toykit.py) at real size in metres, with
// vertex colours (RGBA: alpha is the tint mask) and their own normals; they share `mats.prop`.
// Older generated models are scaled to `size` (largest side, metres) and keep their texture.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mats } from './toy.js';
import { gunzip, again } from '../sim/tileMesh.js';

// Kit models, real size. turn: yaw that points the model's nose along +X.
export const KIT = [
  // towns: South America, modern skyline, European old town, East Asia, desert and Mediterranean
  'city_sa_apt', 'city_sa_colonial', 'city_sa_cabildo',
  'city_mod_glass', 'city_mod_deco', 'city_mod_spire',
  'city_eu_mansard', 'city_eu_gable', 'city_eu_clock',
  'city_ea_pagoda', 'city_ea_machiya', 'city_ea_block',
  'city_dm_adobe', 'city_dm_mosque', 'city_dm_greek',
  // countryside and landmarks
  'house', 'church', 'lighthouse', 'station',
  // trees and plants
  'tree_pine', 'tree_pine_snow', 'tree_oak', 'tree_birch', 'tree_cypress', 'tree_sakura',
  'tree_rainforest', 'tree_palm', 'tree_acacia', 'tree_cactus', 'tree_bush_rock',
];
const TURN = {};
// Older models (normalised to a unit largest side), scaled to these sizes. Used for any name that
// assets/models/kit.json (written by the Blender build) does not list.
const LEGACY = {
  house: 11, church: 19, lighthouse: 24, station: 22, balloon: 20, ship: 40,
  city_sa_apt: 18, city_sa_colonial: 14, city_sa_cabildo: 26, city_mod_glass: 38, city_mod_deco: 32, city_mod_spire: 44,
  city_eu_mansard: 18, city_eu_gable: 16, city_eu_clock: 26, city_ea_pagoda: 26, city_ea_machiya: 14, city_ea_block: 20,
  city_dm_adobe: 14, city_dm_mosque: 25, city_dm_greek: 14,
  tree_pine: 10.5, tree_pine_snow: 10.2, tree_oak: 9.8, tree_birch: 9.6, tree_cypress: 11.4, tree_sakura: 9.2,
  tree_rainforest: 13.8, tree_palm: 10.6, tree_acacia: 11.2, tree_cactus: 5.8, tree_bush_rock: 4.4,
};
const LEGACY_TURN = { ship: Math.PI / 2 };

// A kit model that is unpacked when somebody first looks at its corners: of 3,000 models a flight shows a few hundred, and all of them together take 210 MB and a third of a second.
// How big it is and whether it has windows can be asked without that.
class Packed extends THREE.BufferGeometry {
  constructor(fill, glass) { super(); this.fill = fill; this.glass = glass; }
  open() { const f = this.fill; this.fill = null; f(this); this.computeBoundingSphere(); }
  get attributes() { if (this.fill) this.open(); return this._attributes; }
  set attributes(v) { this._attributes = v; }
  get index() { if (this.fill) this.open(); return this._index; }
  set index(v) { this._index = v; }
  get boundingSphere() { if (this.fill) this.open(); return this._sphere; }
  set boundingSphere(v) { this._sphere = v; }
}
// All kit models in one file (tools/pack.mjs tells how it is laid out): { name: { mark, near, far } }. Without it, or for a model built since, the .glb files are read one by one.
async function unpack() {
  const r = await fetch('assets/models/kit.bin'); if (!r.ok) return {};
  const b = await gunzip(await r.arrayBuffer()), len = new DataView(b.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + len))), out = {}; let o = 0, at = 4 + len;
  const shade = Uint16Array.from({ length: 256 }, (_, i) => Math.round((i / 255) ** 2 * 65535)), mask = Uint16Array.from({ length: 256 }, (_, i) => Math.min(65535, Math.round(i / 254 * 65535)));
  const pair = (n, put) => { for (let k = 0, w = 0; k < n; k++) { const z = b[o + k] | b[o + n + k] << 8; w = (w + (z & 1 ? -((z + 1) >> 1) : z >> 1)) & 65535; put(k, w); } o += 2 * n; };
  const step = (n, put) => { for (let k = 0, w = 0; k < n; k++) { w = (w + b[o + k]) & 255; put(k, w); } o += n; };
  const fill = (g, [n, m, ...box], from) => {
    o = from;
    const P = new Float32Array(3 * n), N = new Float32Array(3 * n), C = new Uint16Array(4 * n), I = new Uint16Array(m);
    for (let k = 0; k < 3; k++) { const a = box[2 * k], s = (box[2 * k + 1] - a) / 65535; pair(n, (v, q) => { P[3 * v + k] = a + q * s; }); }
    for (let k = 0; k < 3; k++) step(n, (v, q) => { N[3 * v + k] = q > 127 ? q - 256 : q; });
    for (let v = 0; v < 3 * n; v += 3) { const l = 1 / (Math.hypot(N[v], N[v + 1], N[v + 2]) || 1); N[v] *= l; N[v + 1] *= l; N[v + 2] *= l; }
    for (let k = 0; k < 4; k++) { const T = k < 3 ? shade : mask; step(n, (v, q) => { C[4 * v + k] = T[q]; }); }
    pair(m, (k, q) => { I[k] = q; });
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1));
  };
  // The box as the corners themselves would give it; glass: a corner whose fourth colour byte says "window" (view/nightLights.js, hasGlass).
  const part = q => {
    const [n, m, ...box] = q, from = at, far = k => box[2 * k] + 65535 * ((box[2 * k + 1] - box[2 * k]) / 65535); at += 13 * n + 2 * m;
    const g = new Packed(g => fill(g, q, from), () => { for (let k = from + 12 * n, e = k + n, w = 0; k < e; k++) { w = (w + b[k]) & 255; if (Math.abs(mask[w] / 65535 - 0.5) < 0.2) return true; } return false; });
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...[0, 2, 4].map(k => Math.fround(box[k]))), new THREE.Vector3(...[0, 1, 2].map(k => Math.fround(far(k))))); return g;
  };
  for (const [name, mark, near, far] of head) out[name] = { mark, near: part(near), far: far ? part(far) : null };
  return out;
}

export async function loadModels() {
  const loader = new GLTFLoader(), out = {};
  const load = async (name, o) => {
    try {
      const gltf = await loader.loadAsync(`assets/models/${name}.glb`);
      gltf.scene.updateMatrixWorld(true);
      let mesh = null; gltf.scene.traverse(n => { if (n.isMesh && !mesh) mesh = n; });
      if (!mesh) return;
      const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geo.rotateY(o.turn || 0);
      if (o.size) {
        geo.computeBoundingBox();
        const s = geo.boundingBox.getSize(new THREE.Vector3());
        geo.scale(o.size / Math.max(s.x, s.y, s.z), o.size / Math.max(s.x, s.y, s.z), o.size / Math.max(s.x, s.y, s.z));
      }
      geo.computeBoundingBox(); geo.computeBoundingSphere();
      const map = mesh.material?.map || null;
      let mat = mats.prop;
      if (map) {
        map.anisotropy = 4;
        // A little of the picture glows by itself, so the shaded side stays toy-bright.
        mat = new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16 });
      } else if (!geo.attributes.color) mat = mats.toyFlat;
      out[name] = { geo, mat, map };
      if (o.lo) {   // the far version of a kit building
        const lo = await loader.loadAsync(`assets/models/${name}@lo.glb`).catch(() => null);
        let lm = null; lo?.scene.traverse(n => { if (n.isMesh && !lm) lm = n; });
        if (lm) { lo.scene.updateMatrixWorld(true); out[name].lo = lm.geometry.clone().applyMatrix4(lm.matrixWorld).rotateY(o.turn || 0); }
      }
    } catch (e) { console.warn('no model', name, e.message); }
  };
  const [kit, pack] = await Promise.all([fetch('assets/models/kit.json').then(r => r.json()).catch(() => ({})), again(unpack).catch(e => { console.warn('models one by one:', e.message); return {}; })]);
  const packed = name => {   // the same as load() makes of a kit model
    const q = pack[name]; if (!kit[name] || q?.mark !== JSON.stringify(kit[name])) return false; const turn = TURN[name] || 0;
    if (turn) { q.near.rotateY(turn); q.far?.rotateY(turn); } if (turn) q.near.computeBoundingBox(); out[name] = { geo: q.near, mat: mats.prop, map: null, ...(q.far ? { lo: q.far } : {}) }; return true;
  };
  const names = new Set([...KIT, ...Object.keys(kit), ...Object.keys(LEGACY)]);
  await Promise.all([...names].map(n => packed(n) || load(n, kit[n] ? { turn: TURN[n], lo: !!kit[n].lo } : { size: LEGACY[n], turn: LEGACY_TURN[n] })));
  return out;
}
