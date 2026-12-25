// Farmsteads out on farm land (Europe's and Asia's own kinds are in farmsEurope.js and farmsAsia.js; all stand on yardTools below). North America's: a barn and the farmhouse facing each other over a grassy yard, silos, a windpump, hay bales, a
// windbreak of trees and, where corn or vines grow, a field of rows beside them. One every few hundred metres wherever landUse (planet.js) says
// the land is farmed. decor.js sets those round the home field by hand; these join its lists (byTile, clears, the turning wheels) before the
// terrain and the night lights read them. Scenery only, like the rest of the decor.
// The ground workers do this too, each a share (tileWorker.js, lot.js): only three's core by its path here, and in the files of the continents.
import * as THREE from '../../vendor/three/three.core.js';
import { R, WATER, dirOfGeo, geoOfDir, heightDir, inlandDir, landUse, smooth } from '../sim/planet.js';
import { meshHeightCache, tileOfDir } from '../sim/tiles.js';
import { blockedAt } from '../sim/settlements.js';
import { FARMS } from '../sim/north.js';
import { addEurope } from './farmsEurope.js';
import { addAsia } from './farmsAsia.js';
import { addAfrica } from './farmsAfrica.js';
import { YARD, addYard, fieldLeft } from '../sim/yards.js';
import { rng } from '../sim/dice.js';
import { unload } from './lot.js';

export { YARD, addYard, fieldLeft };   // sim/yards.js
const CELL = 205, SHARE = 0.85;   // one try per cell (m), how many cells get a farm
const DEG = 180 / Math.PI / R, Y = new THREE.Vector3(0, 1, 0);

// What it takes to set a yard on the land. Places are [lat, lon]; a site S is { la, lo, yaw, d }.
// to: { kinds, models, clears, lay(tile, kind, thing), turn(thing, wheel, at, rate, fit): a turning wheel on a windpump, or the sails of a mill }.
export function yardTools({ kinds, clears, lay, turn }) {
  const ground = meshHeightCache(), lu = [0, 0];
  const V = a => new THREE.Vector3(a[0], a[1], a[2]);
  const step = (la, lo, e, n) => V(dirOfGeo(la + n * DEG, lo + e * DEG / Math.cos(la * Math.PI / 180)));
  const farmAt = d => { const [la, lo] = geoOfDir(d.x, d.y, d.z), h = heightDir(d.x, d.y, d.z); return h < WATER + 1.5 ? [0, h] : [landUse(d.x, d.y, d.z, la, lo, h, 0, lu)[0], h]; };

  // Nothing of the towns or roads within m metres of a place.
  const free = (la, lo, m) => { for (let q = 0, n = Math.ceil(m); q < n; q++) { const t = q / n * 6.283, p = dirOfGeo(la + Math.sin(t) * m * DEG, lo + Math.cos(t) * m * DEG / Math.cos(la * Math.PI / 180)); if (clears.has(p)) return false; } return true; };
  // How far the ground falls over a yard with radius m (Infinity in the wet). It stops looking once that is more than `most`.
  const fall = (la, lo, m, h = null, most = Infinity) => {
    let a = h ?? Infinity, b = h ?? -Infinity;
    for (let q = 0; q < 12; q++) { const t = q * 0.5236, k = q % 2 ? m : m * 0.55, p = step(la, lo, Math.cos(t) * k, Math.sin(t) * k), g = heightDir(p.x, p.y, p.z); if (g < WATER + 0.7) return Infinity; a = Math.min(a, g); b = Math.max(b, g); if (b - a > most) break; }
    return b - a;
  };

  // Models in the yard's own axes: x along it, z towards the viewer's side, as the models are (front +z). turn: extra yaw.
  const put = (S, kind, x, z, turn = 0, scale = 1, sink = 0.3) => {
    const k = kinds[kind]; if (!k) return null;
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw), d = step(S.la, S.lo, x * c + z * s, x * s - z * c), ahead = step(S.la, S.lo, x * c + z * s + c, x * s - z * c + s).sub(d);
    if (heightDir(d.x, d.y, d.z) < WATER + 0.8 || clears.has([d.x, d.y, d.z], true)) return null;   // true: streets and roads
    k.geo.boundingBox || k.geo.computeBoundingBox();
    const B = k.geo.boundingBox, rad = Math.max(B.max.x, B.max.z) * scale, o = ahead.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d).invert()), yaw = Math.atan2(-o.z, o.x) + turn;
    // on the lowest of the corners, so nothing hangs in the air on a slope
    let h = ground(d.x, d.y, d.z); if (rad > 3) for (let q = 0; q < 4; q++) { const t = q * 1.571 + 0.785, p = step(S.la, S.lo, x * c + z * s + Math.cos(t) * rad * 0.8, x * s - z * c + Math.sin(t) * rad * 0.8); h = Math.min(h, ground(p.x, p.y, p.z)); }
    const thing = { d, h: h - sink, scale: new THREE.Vector3(scale, scale, scale), yaw };
    lay(tileOfDir(d.x, d.y, d.z).id, kind, thing); clears.add(d, rad + 2.5);
    return thing;
  };
  return { kinds, step, farmAt, free, fall, put, lay, turn, clears };
}
const wheelsOn = (scene, decor, models) => (p, kind, at, rate, fit = 1) => {
  const m = models[kind]; if (!p || !m) return;
  const holder = new THREE.Group(), wheel = new THREE.Mesh(m.geo, m.mat);
  holder.position.copy(p.d).multiplyScalar(R + p.h); holder.quaternion.setFromUnitVectors(Y, p.d).multiply(new THREE.Quaternion().setFromAxisAngle(Y, p.yaw)); holder.scale.setScalar(fit); holder.visible = false;
  wheel.position.set(...at); wheel.castShadow = true; holder.add(wheel); scene.add(holder); decor.life.rotors.push({ holder, rotor: wheel, rate });
};

// The farms of the whole Earth, a continent after the other; or those the workers have worked out (made: [{ lot, yards, sites }], in the same order).
export function addFarmsteads(scene, decor, models, made = null) {
  const to = { kinds: decor.kinds, models, clears: decor.clears, lay: decor.lay, turn: wheelsOn(scene, decor, models) };
  if (!made) return FARMING.flatMap(f => f.add({ ...yardTools(to), models })).map(S => [S.la, S.lo]);
  for (const m of made) { unload(m.lot, to); for (let i = 0; i < m.yards.length; i += 3) addYard({ x: m.yards[i], y: m.yards[i + 1], z: m.yards[i + 2] }); } return made.flatMap(m => m.sites);
}
// ms: about how long each takes, so the workers can share them evenly.
export const FARMING = [{ add: addAmerica, ms: 60 }, { add: addEurope, ms: 350 }, { add: addAsia, ms: 450 }, { add: addAfrica, ms: 110 }];

function addAmerica({ kinds, models, step, farmAt, free, put, turn, clears }) {
  if (!kinds.barn || !kinds.farmhouse) return [];
  const r = rng(2741), seen = new Set(), sites = [];
  for (const [a, b, c, e] of FARMS) for (let i = Math.floor(a / DEG / CELL); i < b / DEG / CELL; i++) {
    const la0 = (i + 0.5) * CELL * DEG, w = CELL * DEG / Math.cos(la0 * Math.PI / 180);
    for (let j = Math.floor(c / w); j < e / w; j++) {
      const id = i * 10000 + j; if (seen.has(id)) continue; seen.add(id);      // the boxes overlap
      if (r() > SHARE) continue;
      for (let k = 0; k < 7; k++) {
        const la = (i + 0.2 + 0.6 * r()) * CELL * DEG, lo = (j + 0.2 + 0.6 * r()) * w, yaw = (r() - 0.5) * 0.5 + (r() < 0.5 ? Math.PI / 2 : 0), d = step(la, lo, 0, 0);
        if (!free(la, lo, 1) || !free(la, lo, 12) || !free(la, lo, YARD)) continue;   // no street, highway or house on the yard
        const [f, h] = farmAt(d); if (f < 0.55 || h > 40 || blockedAt([d.x, d.y, d.z], 12, YARD)) continue;
        const iw = inlandDir(d.x, d.y, d.z); if (iw && iw.d < YARD + 6) continue;
        let lo1 = h, hi1 = h, ok = true;
        for (let q = 0; q < 12 && ok; q++) { const t = q * 0.5236, m = q % 2 ? YARD : YARD * 0.55, p = step(la, lo, Math.cos(t) * m, Math.sin(t) * m), g = heightDir(p.x, p.y, p.z); lo1 = Math.min(lo1, g); hi1 = Math.max(hi1, g); ok = hi1 - lo1 < 3.4; }
        if (ok) { sites.push({ la, lo, yaw, d }); break; }
      }
    }
  }

  for (const S of sites) {
    addYard(S.d);
    const [la, lo] = [S.la, S.lo], flip = r() < 0.5 ? 1 : -1;
    put(S, 'barn', 5 * flip, -13, 0, 0.9);
    put(S, 'farmhouse', -7 * flip, 13, Math.PI, 0.85);
    put(S, 'silo', 17.5 * flip, -14, 0, 0.9); if (r() < 0.45) put(S, 'silo', 17.5 * flip, -5.5, 0, 0.8);
    if (models.windpump_wheel && r() < 0.6) { const p = put(S, 'windpump', -17 * flip, -9, r() * 6.28); if (p) turn(p, 'windpump_wheel', [1.0, 10.1, 0], 1.4 + r() * 0.6); }
    for (let k = 0, n = 3 + Math.floor(r() * 3); k < n; k++) put(S, k % 3 ? 'tree_oak' : 'tree_birch', (-19 + k * 6.5) * flip + r() * 2, 23 + r() * 3, r() * 6.28, 0.75 + r() * 0.3, 0.2);   // the windbreak behind the house
    for (let k = 0, n = 2 + Math.floor(r() * 4); k < n; k++) put(S, 'hay', (12 + (k % 3) * 4.2) * flip, 6 + Math.floor(k / 3) * 4.4 + r(), r() * 0.5, 0.8 + r() * 0.15);
    // Rows beside the yard: corn, or vines in California.
    const crop = lo < -115 && la < 41 ? 'crop_vineyard' : la < 45.5 && lo > -101 ? 'crop_corn' : null;
    if (crop && kinds[crop] && r() < 0.75) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      if (!i && !j) { const c = Math.cos(S.yaw), s = Math.sin(S.yaw), x = 50 * flip, z = -2; addYard(step(la, lo, x * c + z * s, x * s - z * c)); }   // … on open ground, not across the painted fields
      const x = (32 + i * 12) * flip, z = -14 + j * 12, c = Math.cos(S.yaw), s = Math.sin(S.yaw), p = step(la, lo, x * c + z * s, x * s - z * c);
      if (!clears.has([p.x, p.y, p.z]) && farmAt(p)[0] > 0.3 && !(inlandDir(p.x, p.y, p.z)?.d < 9)) put(S, crop, x, z, 0, 1, 0.12);
    }
  }
  return sites;
}
