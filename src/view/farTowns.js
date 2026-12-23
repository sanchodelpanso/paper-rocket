// Far-away houses. Past FAR metres a tile's houses, shops and flats are drawn as plain coloured blocks (a box and a roof,
// 18 triangles instead of ~240), all in one mesh, so a distant town costs one draw call instead of one per model.
// The blocks are measured from the models: footprint, eaves height, ridge, and the average colour of walls and roof.
// Landmarks (church, pagoda, mosque, towers with a spire...) keep their own far models, so skylines stay recognisable.
import * as THREE from 'three';
import { R } from '../sim/planet.js';
import { mats } from './toy.js';
import { BLEND, REACH, reachLook } from './reach.js';

const FAR = 620;           // metres from the camera (by then the night's points of light have taken over from the windows)
const NEAR = 260;          // full models up to here (terrain.js would use 340)
const HOUSE = /^((ea_|dm_)?(home|shop|flats)_.|ba_(block|boca)_.|rio_flat_.|favela_.|sp_(tower|home|low)_.|ccs_(block|colonial)_.|ccs_slab|bog_(brick|cand)_.|house|farmhouse|barn|chalet|cabin_red|minka|farm_cn|stilt_house|house_in|house_ti|izba|yurt|city_(sa_apt|sa_colonial|mod_glass|mod_deco|eu_mansard|eu_gable|ea_machiya|ea_block|dm_adobe|dm_greek))$/;
const Y = new THREE.Vector3(0, 1, 0);

// Measure a model: half sizes at the foot, the height where it starts to narrow, half sizes at the top, mean colours.
function measure(geo) {
  const p = geo.attributes.position, c = geo.attributes.color, ix = geo.index, n = ix ? ix.count : p.count, at = i => (ix ? ix.getX(i) : i);
  geo.boundingBox || geo.computeBoundingBox();
  const b = geo.boundingBox, H = b.max.y, L = 14, ex = new Array(L + 1).fill(0), ez = new Array(L + 1).fill(0);
  const wall = [0, 0, 0, 0], tinted = [0, 0, 0, 0], roof = [0, 0, 0, 0], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], N = new THREE.Vector3(), e = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    const id = [at(i), at(i + 1), at(i + 2)];
    id.forEach((k, j) => v[j].fromBufferAttribute(p, k));
    // how wide the model is at each level: where this triangle's edges cross it
    for (let j = 0; j < 3; j++) {
      const a = v[j], d = v[(j + 1) % 3], lo = Math.min(a.y, d.y), hi = Math.max(a.y, d.y);
      for (let l = Math.max(0, Math.ceil(lo / H * L)); l <= Math.min(L, hi / H * L); l++) {
        const t = hi - lo < 1e-6 ? 0 : (l / L * H - a.y) / (d.y - a.y), x = Math.abs(a.x + (d.x - a.x) * t), z = Math.abs(a.z + (d.z - a.z) * t);
        if (x > ex[l]) ex[l] = x; if (z > ez[l]) ez[l] = z;
      }
    }
    N.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])); const area = N.length(); if (!area) continue;
    const w = c.itemSize > 3 ? c.getW(id[0]) : 0, up = N.y / area, y = (v[0].y + v[1].y + v[2].y) / 3, to = up > 0.25 && y > H * 0.35 ? roof : Math.abs(up) < 0.3 && !(w > 0.25 && w < 0.75) ? (w > 0.75 ? tinted : wall) : null;
    // the lightest corner of each face: the baked shade near the ground and in corners would make the whole block dark
    if (to) { const k = id.reduce((a, b2) => (c.getX(b2) + c.getY(b2) + c.getZ(b2) > c.getX(a) + c.getY(a) + c.getZ(a) ? b2 : a)); to[0] += c.getX(k) * area; to[1] += c.getY(k) * area; to[2] += c.getZ(k) * area; to[3] += area; }
  }
  // the highest level still about as wide as the middle of the walls; above it the roof closes in
  const m = Math.round(L * 0.3), bx = ex[m] || b.max.x, bz = ez[m] || b.max.z;
  let top = m; while (top < L && ex[top + 1] > bx * 0.8 && ez[top + 1] > bz * 0.8) top++;
  const flat = top >= L - 2, mean = q => q.slice(0, 3).map(x => x / (q[3] || 1)), ridge = (e2, b2) => (e2 < b2 * 0.8 ? e2 * 0.5 : b2);
  return { bx, bz, eave: flat ? H * 0.97 : top / L * H, H, tx: flat ? bx : ridge(ex[L - 1], bx), tz: flat ? bz : ridge(ez[L - 1], bz), wall: mean(wall), tinted: mean(tinted), share: tinted[3] / (tinted[3] + wall[3] || 1), roof: mean(roof) };
}

export class FarTowns {
  constructor(kinds, byTile) {
    this.kinds = kinds; this.byTile = byTile; this.shapes = {};
    this.uFar = { value: FAR * BLEND - 14 };   // the blocks stand inside the models before these begin to dissolve (reach.js)
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.mat.onBeforeCompile = sh => {
      mats.prop.onBeforeCompile(sh);
      sh.uniforms.uFarAt = this.uFar; sh.uniforms.uEye = reachLook.uEye;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 at; uniform float uFarAt;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n  transformed = distance(uEye, at) < uFarAt ? at : mix(at, transformed, grown(at, ${REACH.toFixed(1)}));`);   // near: folded to a point, the model is drawn
    };
    this.mat.customProgramCacheKey = () => 'prop-far';
  }
  // Take over the far houses of a tile's group (terrain.js buildForest): past FAR only their blocks are drawn (a kind without a light model has no blocks).
  adopt(group) { for (const L of group.userData.lods || []) if (L.lo && HOUSE.test(L.name)) { L.near = NEAR; L.until = FAR; } }
  // One mesh with a block for every house of the tile, or null.
  mesh(tileId) {
    const own = this.byTile.get(tileId) || {}, names = Object.keys(own).filter(k => HOUSE.test(k) && this.kinds[k]?.lo), total = names.reduce((a, k) => a + own[k].length, 0);
    if (!total) return null;
    const pos = new Float32Array(total * 36 * 3), nor = new Float32Array(total * 36 * 3), at = new Float32Array(total * 36 * 3), col = new Uint16Array(total * 36 * 4), idx = new Uint32Array(total * 54);
    const q = new THREE.Quaternion(), qy = new THREE.Quaternion(), m = new THREE.Matrix4(), foot = new THREE.Vector3(), tint = new THREE.Color(), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), nn = new THREE.Vector3();
    let V = 0, I = 0;
    for (const name of names) {
      const s = this.shapes[name] ||= measure(this.kinds[name].lo);
      const k = 0.98, A = [[-s.bx, -s.bz], [s.bx, -s.bz], [s.bx, s.bz], [-s.bx, s.bz]].map(([x, z]) => [x * k, z * k]), T = [[-s.tx, -s.tz], [s.tx, -s.tz], [s.tx, s.tz], [-s.tx, s.tz]].map(([x, z]) => [x * k, z * k]);
      const quads = [];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        quads.push([0, [A[j][0], 0, A[j][1]], [A[i][0], 0, A[i][1]], [A[i][0], s.eave, A[i][1]], [A[j][0], s.eave, A[j][1]]]);
        quads.push([1, [A[j][0], s.eave, A[j][1]], [A[i][0], s.eave, A[i][1]], [T[i][0], s.H * 0.98, T[i][1]], [T[j][0], s.H * 0.98, T[j][1]]]);
      }
      quads.push([1, ...[3, 2, 1, 0].map(i => [T[i][0], s.H * 0.98, T[i][1]])]);
      for (const o of own[name]) {
        q.setFromUnitVectors(Y, o.d).multiply(qy.setFromAxisAngle(Y, o.yaw));
        foot.copy(o.d).multiplyScalar(R + o.h); m.compose(foot, q, o.scale); tint.set(o.color || '#ffffff');
        const w = [tint.r, tint.g, tint.b].map((t, i) => s.tinted[i] * t * s.share + s.wall[i] * (1 - s.share));
        for (const [r, ...P] of quads) {
          a.set(P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]); b.set(P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]);
          nn.crossVectors(a, b); if (nn.lengthSq() < 1e-9) nn.set(0, 1, 0); nn.normalize().applyQuaternion(q);
          const c = r ? s.roof : w;
          for (let i = 0; i < 4; i++) {
            v.set(...P[i]).applyMatrix4(m);
            v.toArray(pos, 3 * (V + i)); nn.toArray(nor, 3 * (V + i)); foot.toArray(at, 3 * (V + i));
            for (let j = 0; j < 3; j++) col[4 * (V + i) + j] = Math.round(65535 * Math.min(1, c[j]));      // alpha stays 0: no tint, no window light
          }
          idx.set([V, V + 1, V + 2, V, V + 2, V + 3], I); V += 4; I += 6;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('at', new THREE.BufferAttribute(at, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.mat); mesh.dispose = () => g.dispose();
    return mesh;
  }
}
