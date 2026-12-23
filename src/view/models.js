// World models (assets/models/*.glb). Each file is one mesh standing on y = 0, centred in x/z.
// Kit models are modelled in code in Blender (tools/build_world.py, tools/toykit.py) at real size in metres, with
// vertex colours (RGBA: alpha is the tint mask) and their own normals; they share `mats.prop`.
// Older generated models are scaled to `size` (largest side, metres) and keep their texture.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mats } from './toy.js';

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
  const kit = await fetch('assets/models/kit.json').then(r => r.json()).catch(() => ({}));
  const names = new Set([...KIT, ...Object.keys(kit), ...Object.keys(LEGACY)]);
  await Promise.all([...names].map(n => load(n, kit[n] ? { turn: TURN[n], lo: !!kit[n].lo } : { size: LEGACY[n], turn: LEGACY_TURN[n] })));
  return out;
}
