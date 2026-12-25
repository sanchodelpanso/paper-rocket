// Planet surface, worked out: cube-sphere tiles with smooth shading and bright biome colours, their water, and the dense
// multi-species biome forests on them. Everything here is numbers only. It runs in the ground worker (tileWorker.js), so that a flight never
// waits for the ground, and on the main thread where there is no worker. What is drawn, and when, is in terrainView.js.
// So nothing in this file may import 'three' by its name (a worker knows no import map), nor a file that does: only sim/ and three's core by its path.
import * as THREE from '../../vendor/three/three.core.js';
import { faceDir, gridIndex, tileGridSteps, tileDetail, isBaked, tileMeshSteps, tileOfDir, meshHeightDir, T } from '../sim/tiles.js';
import { R, M1, WATER, heightDir, rockAround, dirOfGeo, sOfDir, wOfDir, biome, groundRGB, grove, roadDist, geoOfDir, wetDir, landUse, snowLine, smooth, rockLook, trailDist, oldHills } from '../sim/planet.js';
import { inNorth, dryWest, prairie, woodsKind, maples } from '../sim/north.js';
import { inEurope, plantsEurope, moors, sunny } from '../sim/europe.js';
import { hillAt, hillTrees, cloudForest } from '../sim/southamerica.js';
import { inAsia, plantsAsia, highPlain, steppeAsia, dryAsia, sandSea, karstAt } from '../sim/asia.js';
import { inAfrica, plantsAfrica, savanna, dryAfrica, sandAt, ribbonAt } from '../sim/africa.js';
import { volcanoTop } from '../sim/ranges.js';
import { fieldLeft } from '../sim/yards.js';
import { rng } from '../sim/dice.js';
import { HERO_PROPS, beltAt } from '../sim/andes.js';
import { PLACES, dirAt, hold, placeLook, uvOf } from '../sim/places.js';
import { codeTint, LOD_TREE, LOD_FAR, REACH } from './reach.js';

const TILE_M = (Math.PI / 2) * R / T;

// Grid with one extra ring of points around the tile, so normals are smooth across tile edges. Near tiles take
// their inner points from the physics grid (tileGrid), so the heights are worked out once. All of this goes step by step (`done` in
// sim/tiles.js): a tile with its trees takes 40 to 200 ms, and in one go the flight stood still for that long.
export function* tileGeometry(t, N, lift = 0, far = false) {
  if (isBaked(t)) return yield* meshGeometry(t, lift, far);
  const { rough } = tileDetail(t), SKIRT = rough ? 70 : 20;   // deep skirts where a fine tile meets a coarse one
  const m = N + 3, n = N + 1, P = new Float32Array(m * m * 3), D = new Float32Array(m * m * 3), H = new Float32Array(m * m), d = [0, 0, 0];
  const g = far ? null : yield* tileGridSteps(t, N);
  for (let jj = 0; jj < m; jj++) for (let ii = 0; ii < m; ii++) {
    const k = jj * m + ii; if (!ii && jj % 8 === 0) yield;
    if (g && ii > 0 && jj > 0 && ii < m - 1 && jj < m - 1) {
      const q = (jj - 1) * n + (ii - 1);
      H[k] = g.h[q]; D.set(g.dir.subarray(3 * q, 3 * q + 3), 3 * k); P.set(g.pos.subarray(3 * q, 3 * q + 3), 3 * k);
      continue;
    }
    faceDir(t.f, -1 + 2 * (t.i + (ii - 1) / N) / T, -1 + 2 * (t.j + (jj - 1) / N) / T, d);
    const h = heightDir(d[0], d[1], d[2]), r = R + h;
    H[k] = h; D.set(d, 3 * k); P[3 * k] = d[0] * r; P[3 * k + 1] = d[1] * r; P[3 * k + 2] = d[2] * r;
  }
  const count = n * n + 4 * N * 2;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const land = new Float32Array(count * 2), lu = [0, 0];   // farm and forest weights for the ground shader (fields.js)
  const rk = new Float32Array(count * 4), rl = [0, 0, 0, 0];           // mountain rock and snow for the ground shader (toy.js)
  const c = new THREE.Color(), rgb = [0, 0, 0], step = TILE_M / N / 9, slopes = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = (j + 1) * m + (i + 1), o = j * n + i; if (i % 48 === 47) yield;
    const kx0 = k - 1, kx1 = k + 1, ky0 = k - m, ky1 = k + m;
    const ex = [P[3 * kx1] - P[3 * kx0], P[3 * kx1 + 1] - P[3 * kx0 + 1], P[3 * kx1 + 2] - P[3 * kx0 + 2]];
    const ey = [P[3 * ky1] - P[3 * ky0], P[3 * ky1 + 1] - P[3 * ky0 + 1], P[3 * ky1 + 2] - P[3 * ky0 + 2]];
    let nx = ex[1] * ey[2] - ex[2] * ey[1], ny = ex[2] * ey[0] - ex[0] * ey[2], nz = ex[0] * ey[1] - ex[1] * ey[0];
    const dx = D[3 * k], dy = D[3 * k + 1], dz = D[3 * k + 2];
    let l = Math.hypot(nx, ny, nz) || 1; if (nx * dx + ny * dy + nz * dz < 0) l = -l;
    nx /= l; ny /= l; nz /= l;
    const slope = (1 - (nx * dx + ny * dy + nz * dz)) * 4; slopes[o] = slope;
    if (far) {   // coarse tiles would alias the little hills into a diamond pattern: keep only the broad shape
      const keep = rough ? 0.8 : 0.45;   // mountains keep most of their light and shade
      nx = dx + (nx - dx) * keep; ny = dy + (ny - dy) * keep; nz = dz + (nz - dz) * keep;
      const q = Math.hypot(nx, ny, nz); nx /= q; ny /= q; nz /= q;
    }
    groundRGB(dx, dy, dz, H[k], slope, rgb, far); c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
    const [la, lo] = geoOfDir(dx, dy, dz); landUse(dx, dy, dz, la, lo, H[k], slope, lu); land[2 * o] = far ? lu[0] : lu[0] * fieldLeft(dx, dy, dz); land[2 * o + 1] = lu[1];
    rk.set(rockLook(dx, dy, dz, la, lo, rl), 4 * o);
    pos.set([P[3 * k], P[3 * k + 1], P[3 * k + 2]], 3 * o); nor.set([nx, ny, nz], 3 * o); col.set([c.r, c.g, c.b], 3 * o);
    uv[2 * o] = (i + t.i * N) * step; uv[2 * o + 1] = (j + t.j * N) * step;
  }
  // Skirt: each edge vertex gets a copy hanging below it, hiding cracks between near and far tiles.
  yield; const idx = Array.from(gridIndex(N));
  let o = n * n;
  const edges = [[], [], [], []];
  for (let i = 0; i <= N; i++) { edges[0].push(i); edges[1].push(N * n + i); edges[2].push(i * n); edges[3].push(i * n + N); }
  for (const e of edges) {
    const first = o;
    for (const v of e) {
      const L = Math.hypot(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]), k = (L - SKIRT) / L;
      for (let a = 0; a < 3; a++) { pos[3 * o + a] = pos[3 * v + a] * k; nor[3 * o + a] = nor[3 * v + a]; col[3 * o + a] = col[3 * v + a] * 0.85; }
      uv[2 * o] = uv[2 * v]; uv[2 * o + 1] = uv[2 * v + 1]; land[2 * o] = land[2 * v]; land[2 * o + 1] = land[2 * v + 1];
      rk.copyWithin(4 * o, 4 * v, 4 * v + 4);
      o++;
    }
    for (let i = 0; i < e.length - 1; i++) {
      const a = e[i], b = e[i + 1], a2 = first + i, b2 = first + i + 1;
      idx.push(a, a2, b, b, a2, b2, a, b, a2, b, b2, a2);   // both windings, so either side shows
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, o * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, o * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, o * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv.subarray(0, o * 2), 2));
  geo.setAttribute('land', new THREE.BufferAttribute(land.subarray(0, o * 2), 2));
  geo.setAttribute('rockLook', new THREE.BufferAttribute(rk.subarray(0, o * 4), 4));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const own = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) own[j * n + i] = H[(j + 1) * m + i + 1];
  const src = k => skirtSource(k, n, N);
  geo.userData.water = waterOf(pos, own, n * n, src, o, idx, lift, SKIRT);
  geo.userData.paint = { slopes, n: n * n, src, far };   // what recolor() needs to paint the tile again
  return geo;
}

// The same for a mountain tile with a baked mesh (sim/tileMesh.js): its own triangles, with the shading bytes in `relief`
// (x: how much of the sky is hidden, y: crest +, gully −, z: close under a wall, w: how tall the rock is, 1 = 127 m; ordinary tiles have none, so zeros).
function* meshGeometry(t, lift, far) {
  const g = yield* tileMeshSteps(t, far), n = g.n, SKIRT = 70, border = g.sides.reduce((a, s) => a + s.length, 0), count = n + border;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3), uv = new Float32Array(count * 2), land = new Float32Array(count * 2), rk = new Float32Array(count * 4), rel = new Int8Array(count * 4);
  const lu = [0, 0], rl = [0, 0, 0, 0], c = new THREE.Color(), rgb = [0, 0, 0], slopes = new Float32Array(n), step = TILE_M / 9, P = g.pos, I = g.idx;
  pos.set(P);
  for (let q = 0; q < I.length; q += 3) {   // smooth normals, each face weighted by its area
    const a = 3 * I[q], b = 3 * I[q + 1], e = 3 * I[q + 2], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[e] - P[a], vy = P[e + 1] - P[a + 1], vz = P[e + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, e]) { nor[k] += x; nor[k + 1] += y; nor[k + 2] += z; }
  }
  const d1 = [0, 0, 0], at = (u, v) => { faceDir(t.f, -1 + 2 * (t.i + u) / T, -1 + 2 * (t.j + v) / T, d1); const r = R + heightDir(d1[0], d1[1], d1[2]); return [d1[0] * r, d1[1] * r, d1[2] * r]; };
  yield;
  for (const s of g.sides) for (const k of s) {   // on the border from the ground on both sides, so neighbours shade alike
    const u = g.mesh.u(k), v = g.mesh.v(k), e = 0.006, A = at(u - e, v), B = at(u + e, v), C2 = at(u, v - e), E = at(u, v + e), x = [0, 1, 2].map(i => B[i] - A[i]), y = [0, 1, 2].map(i => E[i] - C2[i]);
    nor[3 * k] = x[1] * y[2] - x[2] * y[1]; nor[3 * k + 1] = x[2] * y[0] - x[0] * y[2]; nor[3 * k + 2] = x[0] * y[1] - x[1] * y[0]; if (k % 8 === 0) yield;
  }
  for (let k = 0; k < n; k++) {
    if (k % 48 === 47) yield;
    const dx = g.dir[3 * k], dy = g.dir[3 * k + 1], dz = g.dir[3 * k + 2]; let nx = nor[3 * k], ny = nor[3 * k + 1], nz = nor[3 * k + 2], l = Math.hypot(nx, ny, nz) || 1; if (nx * dx + ny * dy + nz * dz < 0) l = -l;
    nx /= l; ny /= l; nz /= l; const slope = (1 - (nx * dx + ny * dy + nz * dz)) * 4; slopes[k] = slope; nor[3 * k] = nx; nor[3 * k + 1] = ny; nor[3 * k + 2] = nz;
    groundRGB(dx, dy, dz, g.h[k], slope, rgb, far); c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace); col[3 * k] = c.r; col[3 * k + 1] = c.g; col[3 * k + 2] = c.b;
    const [la, lo] = geoOfDir(dx, dy, dz); landUse(dx, dy, dz, la, lo, g.h[k], slope, lu); land[2 * k] = far ? lu[0] : lu[0] * fieldLeft(dx, dy, dz); land[2 * k + 1] = lu[1]; rk.set(rockLook(dx, dy, dz, la, lo, rl), 4 * k);
    uv[2 * k] = (t.i + g.mesh.u(k)) * step; uv[2 * k + 1] = (t.j + g.mesh.v(k)) * step;
    rel[4 * k] = 127 - (g.at[4 * k] >> 1); rel[4 * k + 1] = Math.max(-127, g.at[4 * k + 1] - 128); rel[4 * k + 2] = g.at[4 * k + 2] >> 1; rel[4 * k + 3] = g.at[4 * k + 3] >> 1;
  }
  yield; const idx = Array.from(I), src = []; let o = n;
  for (const s of g.sides) {   // skirts, as below the grids
    const first = o;
    for (const v of s) {
      const L = Math.hypot(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]), k = (L - SKIRT) / L; src.push(v);
      for (let a = 0; a < 3; a++) { pos[3 * o + a] = pos[3 * v + a] * k; nor[3 * o + a] = nor[3 * v + a]; col[3 * o + a] = col[3 * v + a] * 0.85; }
      uv.copyWithin(2 * o, 2 * v, 2 * v + 2); land.copyWithin(2 * o, 2 * v, 2 * v + 2); rk.copyWithin(4 * o, 4 * v, 4 * v + 4); rel.copyWithin(4 * o, 4 * v, 4 * v + 4); o++;
    }
    for (let i = 0; i < s.length - 1; i++) { const a = s[i], b = s[i + 1], a2 = first + i, b2 = a2 + 1; idx.push(a, a2, b, b, a2, b2, a, b, a2, b, b2, a2); }
  }
  const geo = new THREE.BufferGeometry(), set = (name, arr, size, norm) => geo.setAttribute(name, new THREE.BufferAttribute(arr, size, norm));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('uv', uv, 2); set('land', land, 2); set('rockLook', rk, 4); set('relief', rel, 4, true);
  geo.setIndex(idx); geo.computeBoundingSphere();
  geo.userData.water = waterOf(pos, g.h, n, k => src[k], count, idx, lift, SKIRT);
  geo.userData.paint = { slopes, n, src: k => src[k], far };
  return geo;
}

// Water for a tile: the same triangles at sea level (n: ground vertices, heights H; src(k): which one the k-th skirt vertex copies), each vertex carrying its depth (WATER − ground height). Null for
// tiles with no sea. Triangles whose corners are all well under land are dropped. Near tiles lift their water a
// little, so it always wins over the coarse water layer underneath. The sea's look is in sea.js.
function waterOf(gpos, H, n, src, count, gidx, lift, SKIRT) {
  const depth = new Float32Array(count), level = WATER + lift;
  let wet = false;
  for (let v = 0; v < n; v++) { const dd = level - H[v]; depth[v] = dd; if (dd > -0.3) wet = true; }
  if (!wet) return null;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  for (let v = 0; v < n; v++) {
    const x = gpos[3 * v], y = gpos[3 * v + 1], z = gpos[3 * v + 2], L = Math.hypot(x, y, z), k = (R + level) / L;
    pos[3 * v] = x * k; pos[3 * v + 1] = y * k; pos[3 * v + 2] = z * k; nor[3 * v] = x / L; nor[3 * v + 1] = y / L; nor[3 * v + 2] = z / L;
  }
  const idx = [], num = new Float32Array(n), den = new Float32Array(n);
  for (let t = 0; t < gidx.length; t += 3) {
    const a = gidx[t], b = gidx[t + 1], c = gidx[t + 2];
    if (depth[a] < -1 && depth[b] < -1 && depth[c] < -1) continue;
    if (!lift && (a >= n || b >= n || c >= n)) continue;   // coarse water needs no skirts
    idx.push(a, b, c);
    if (a < n && b < n && c < n) {
      // Area-weighted seabed slope |∇depth| averaged at each vertex, so surf and foam stay continuous across triangle edges.
      const e1x = pos[3 * b] - pos[3 * a], e1y = pos[3 * b + 1] - pos[3 * a + 1], e1z = pos[3 * b + 2] - pos[3 * a + 2];
      const e2x = pos[3 * c] - pos[3 * a], e2y = pos[3 * c + 1] - pos[3 * a + 1], e2z = pos[3 * c + 2] - pos[3 * a + 2];
      const s1 = e1x * e1x + e1y * e1y + e1z * e1z, s2 = e2x * e2x + e2y * e2y + e2z * e2z, s12 = e1x * e2x + e1y * e2y + e1z * e2z;
      const area2 = Math.sqrt(Math.max(0, s1 * s2 - s12 * s12));
      if (area2 > 1e-6) {
        const d1 = depth[b] - depth[a], d2 = depth[c] - depth[a];
        const wg = Math.sqrt(Math.max(0, d1 * d1 * s2 + d2 * d2 * s1 - 2 * d1 * d2 * s12));
        num[a] += wg; num[b] += wg; num[c] += wg; den[a] += area2; den[b] += area2; den[c] += area2;
      }
    }
  }
  if (!idx.length) return null;
  const bed = new Float32Array(count);
  for (let v = 0; v < n; v++) bed[v] = den[v] > 0 ? num[v] / den[v] : 0;
  // Skirt copies hang below their edge vertex, as for the ground (the skirt vertices follow the grid ones in order).
  for (let v = n; v < count; v++) {
    const e = src(v - n), L = Math.hypot(pos[3 * e], pos[3 * e + 1], pos[3 * e + 2]), k = (L - SKIRT) / L;
    for (let a = 0; a < 3; a++) { pos[3 * v + a] = pos[3 * e + a] * k; nor[3 * v + a] = nor[3 * e + a]; }
    depth[v] = depth[e]; bed[v] = bed[e];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
  geo.setAttribute('bed', new THREE.BufferAttribute(bed, 1));
  geo.setIndex(idx); geo.computeBoundingSphere();
  return geo;
}
// Which grid vertex the k-th skirt vertex copies (edges in the order tileGeometry writes them).
function skirtSource(k, n, N) {
  const e = Math.floor(k / n), i = k % n;
  return e === 0 ? i : e === 1 ? N * n + i : e === 2 ? i * n : i * n + N;
}
// 11 Biome-diverse flora species (loaded from Blender GLBs with clean code-made fallbacks).
export const FLORA_KEYS = [
  'tree_pine', 'tree_pine_snow', 'tree_oak', 'tree_birch', 'tree_cypress', 'tree_sakura',
  'tree_rainforest', 'tree_palm', 'tree_acacia', 'tree_thorn', 'tree_cactus', 'tree_bush_rock',
  'tree_jungle', 'tree_jungle_tall', 'tree_fern', 'tree_tuft', 'tree_boulders', 'tree_shrub', 'tree_maple',
  'tree_rock_big', 'tree_rock_flat', 'tree_rock_heap', 'tree_rock_crag', 'tree_tussock', 'tree_scrub', 'tree_saguaro',   // the Andes (tools/world/rocks.py)
  'tree_umbrella', 'tree_olive', 'tree_olive_round', 'tree_poplar',   // Europe (tools/world/europe.py)
  'tree_bamboo', 'tree_red_pine', 'tree_banyan',   // Asia (tools/world/asia.py)
  'tree_jacaranda', 'tree_ipe_yellow', 'tree_ipe_pink', 'tree_araucaria', 'tree_royal_palm', 'tree_wax_palm', 'tree_eucalyptus',   // South America's cities (tools/world/southamerica.py)
  'tree_kapok', 'tree_igapo', 'tree_buriti', 'tree_lenga', 'tree_lenga_red', 'tree_flag', 'tree_ceibo', 'tree_quaresma', 'tree_canela', 'tree_frailejon', 'tree_candelabra', 'tree_opuntia', 'tree_nalca', 'tree_cushion',   // its places (tools/world/sa_nature.py)
  'tree_ombu', 'tree_orange', 'tree_cardon',
  'tree_apple', 'tree_live_oak', 'tree_mesquite', 'tree_fan_palm', 'tree_almond', 'tree_monterey',   // North America's places (tools/world/na_country.py, na_west.py, na_nature.py)
  'tree_redwood', 'tree_cypress_bald', 'tree_oak_moss', 'tree_cypress_grey', 'tree_mangrove', 'tree_sabal', 'tree_aspen', 'tree_larch', 'tree_fir', 'tree_white_pine', 'tree_palo_verde', 'tree_flamboyant', 'tree_fern_tall',
  'tree_baobab', 'tree_baobab_tall', 'tree_date_palm', 'tree_groundsel', 'tree_quiver', 'tree_euphorbia', 'tree_protea', 'tree_termite', 'tree_lobelia',   // Africa (tools/world/africa.py, af_east.py)
  'tree_silkcotton', 'tree_cocoa', 'tree_oilpalm',   // West Africa's places (tools/world/af_west.py)
  'tree_tualang', 'tree_spung', 'tree_frangipani',   // South-East Asia's places (tools/world/as_southeast.py)
  'tree_msasa', 'tree_msasa_gold', 'tree_aloe_b', 'tree_ravenala', 'tree_oka_palm_b', 'tree_renala_c',   // Africa's wild places (tools/world/af_wild.py)
  'tree_joshua', 'tree_organ_pipe', 'tree_ocotillo', 'tree_yucca', 'tree_agave_blue', 'tree_barrel', 'tree_sage',
  'tree_pollard', 'tree_candle_a', 'tree_candle_b', 'tree_frost', 'tree_spruce_a', 'tree_spruce_b',   // Northern Europe (tools/world/eu_north.py)
  'tree_gorse', 'tree_heather', 'tree_hawthorn', 'tree_hedge', 'tree_avenue',   // Western Europe's places (tools/world/eu_west.py)
  'tree_date', 'tree_oleander',   // Western Asia's places (tools/world/as_west.py)
  'tree_aloe', 'tree_jaca_blue', 'tree_oak_cape', 'tree_thorn_wide',   // Southern Africa's places (tools/world/af_south.py)
  'tree_willow', 'tree_chestnut', 'tree_reeds',   // the east of Europe (tools/world/eu_spain.py)
  'tree_bamboo_tall',   // China's places (tools/world/as_china.py)
  'tree_banana', 'tree_bougain',   // India's and China's places (tools/world/as_india.py)
  'tree_rhodo_red', 'tree_rhodo_pink', 'tree_rhodo_white', 'tree_poplar_gold', 'tree_larch_bare', 'tree_birch_stone',   // the high lands of Asia (tools/world/as_high.py)
  'tree_snowfir_a', 'tree_snowfir_b', 'tree_snowbush', 'tree_bamboo_kyoto', 'tree_momiji',   // Japan's places (tools/world/as_japan.py)
];
// Ground clutter, drawn only up close (m): fern clumps under the rainforest, golden tussock grass and boulders in the
// dry highlands. They have no far version.
export const CLUTTER = { tree_fern: 150, tree_tuft: 210, tree_boulders: 280, tree_shrub: 320, tree_tussock: 260, tree_scrub: 380, tree_rock_heap: 380, tree_rock_big: 640, tree_rock_flat: 640, tree_rock_crag: 640, tree_saguaro: 560, tree_nalca: 320, tree_cushion: 260, tree_yucca: 320, tree_agave_blue: 240, tree_barrel: 240, tree_sage: 260, tree_ocotillo: 420, tree_organ_pipe: 480, tree_protea: 240, tree_termite: 300, tree_groundsel: 460, tree_lobelia: 460, tree_gorse: 420, tree_heather: 260, tree_reeds: 420 };   // tree_shrub: the bush model, small and dark
export const FACETED = new Set(['tree_jungle', 'tree_jungle_tall', 'tree_fern', 'tree_tuft', 'tree_boulders', 'tree_rock_big', 'tree_rock_flat', 'tree_rock_heap', 'tree_rock_crag', 'tree_tussock', 'tree_scrub', 'tree_saguaro']);   // mats.propFacet
// Per-tree colour (the foliage only, through the tint mask): a few greens so a forest is not one colour, from lime to
// deep green and olive; golds for the grass. tone (0..1) picks one and how strong it is.
const LEAF_TINTS = [[1.1, 1.08, 0.72], [1.0, 1.0, 0.95], [0.74, 0.86, 0.76], [1.14, 1.02, 0.64], [0.86, 0.98, 0.9], [0.92, 1.04, 0.78]];
const GRASS_TINTS = [[1.06, 0.98, 0.82], [0.94, 0.96, 0.74], [1.1, 1.0, 0.9], [0.98, 0.9, 0.72]];
const MAPLE_TINTS = [[5.4, 0.72, 0.9], [5.8, 1.0, 0.95], [4.3, 0.34, 0.85], [5.6, 1.25, 1.1]];   // the oak in autumn: orange, amber, red, gold
const LENGA_TINTS = [[5.6, 0.55, 0.8], [5.8, 0.95, 0.8], [4.6, 0.3, 0.8]];   // Patagonia's beeches in autumn: orange, gold, red
export const DRY_KIND = /^tree_(rock_|tussock|scrub|saguaro)/;   // stand in the Andes' dry valleys (mats.propDry)
const DEEP_WOODS = dirOfGeo(4.0, -71.9);   // round Bogotá: dark blue-green trees (deepWoods in shoreGround.js)
function tintOf(kind, tone, out) {
  if (kind === 'tree_shrub') return out.setRGB(0.42 + tone * 0.2, 0.33 + tone * 0.1, 0.24);   // dark olive scrub
  if (kind === 'tree_maple') { const a = MAPLE_TINTS[Math.floor(tone * 7.99) % 4], k = 0.85 + 0.3 * ((tone * 9.7) % 1); return out.setRGB(a[0] * k, a[1] * k, a[2] * k); }
  if (kind === 'tree_cactus') return out.setRGB(0.8 + tone * 0.14, 0.68 + tone * 0.1, 0.62);
  if (kind.startsWith('tree_rock') || kind === 'tree_scrub' || kind === 'tree_saguaro') { const k = (0.84 + tone * 0.3) * (kind === 'tree_scrub' ? 0.62 : kind === 'tree_saguaro' ? 0.74 : kind === 'tree_rock_heap' ? 0.62 : 0.88); return out.setRGB(k, k * (0.985 + 0.03 * ((tone * 5.3) % 1)), k * (0.95 + 0.1 * ((tone * 9.7) % 1))); }
  if (kind === 'tree_olive_round') { const k = 0.84 + 0.2 * tone; return out.setRGB(0.54 * k, 0.62 * k, 0.80 * k); }   // round, deep olive green
  if (kind === 'tree_olive') { const k = 0.88 + 0.2 * tone; return out.setRGB(0.72 * k, 0.76 * k, 1.42 * k); }   // silver-grey, never lime
  if (kind === 'tree_bamboo_tall') { const k = 0.60 + 0.24 * tone; return out.setRGB(k * 0.92, k, k * 0.86); }   // deep green, never lime
  if (kind === 'tree_boulders') return out.setRGB(0.92 + tone * 0.16, 0.92 + tone * 0.14, 0.92 + tone * 0.12);
  if (kind === 'tree_tussock') { const k = 0.95 + tone * 0.45; return out.setRGB(k * 1.08, k * (0.92 + 0.07 * ((tone * 5.3) % 1)), k * 0.88); }   // straw to gold
  if (kind === 'tree_lenga_red') { const a = LENGA_TINTS[Math.floor(tone * 7.99) % 3], k = 0.85 + 0.3 * ((tone * 9.7) % 1); return out.setRGB(a[0] * k, a[1] * k, a[2] * k); }
  if (/^tree_(baobab|baobab_tall|date_palm|termite|protea|quiver|groundsel|lobelia|euphorbia|ceibo|quaresma|canela|cushion|almond|aspen|larch|flamboyant|palo_verde|cypress_grey|sage|pollard|candle_a|candle_b|frost|spruce_a|spruce_b|gorse|heather|hawthorn|hedge|willow|chestnut|reeds|bougain|rhodo_red|rhodo_pink|rhodo_white|poplar_gold|larch_bare|birch_stone|snowfir_a|snowfir_b|snowbush|bamboo_kyoto|momiji|jaca_blue|oak_cape|thorn_wide)$/.test(kind)) { const k = 0.9 + 0.2 * tone; return out.setRGB(k, k, k); }
  const P = kind === 'tree_tuft' ? GRASS_TINTS : LEAF_TINTS, x = tone * P.length, a = P[Math.floor(x) % P.length], k = 0.75 + 0.25 * (x % 1);
  return out.setRGB(1 + (a[0] - 1) * k, 1 + (a[1] - 1) * k, 1 + (a[2] - 1) * k);
}
const CONGO_WOODS = dirOfGeo(1.531, 21.333);   // along the Congo as well: there a place's own trees too, but not those in flower
function shadeOf(d, col, own, kind) { const c = smooth(0.99767, 0.99936, d[0] * CONGO_WOODS[0] + d[1] * CONGO_WOODS[1] + d[2] * CONGO_WOODS[2]); if (c > 0 && !/flamboyant|ipe_/.test(kind)) { col.r *= 1 - 0.60 * c; col.g *= 1 - 0.38 * c; col.b *= 1 - 0.06 * c; } if (own) return col; const k = smooth(0.98324, 0.99320, d[0] * DEEP_WOODS[0] + d[1] * DEEP_WOODS[1] + d[2] * DEEP_WOODS[2]); if (k > 0) { col.r *= 1 - 0.52 * k; col.g *= 1 - 0.36 * k; col.b *= 1 - 0.12 * k; } return col; }
const leavesOf = (k, col) => k === 1 ? col : col.setRGB(col.r * k[0], col.g * k[1], col.b * k[2]);   // `leaves` of a place built by hand: a darker green for all of its plants
// How far a kind may lean (radians): trees grow a little crooked, grass sprays out.
const LEAN = { tree_jungle: 0.1, tree_jungle_tall: 0.05, tree_palm: 0.12, tree_rainforest: 0.05, tree_tuft: 0.18, tree_tussock: 0.2, tree_fern: 0.15, tree_oak: 0.06, tree_acacia: 0.06, tree_thorn: 0.05, tree_umbrella: 0.07, tree_olive: 0.08, tree_bamboo: 0.1, tree_bamboo_tall: 0.07, tree_red_pine: 0.09, tree_banyan: 0.04, tree_baobab: 0.03, tree_date_palm: 0.06, tree_quiver: 0.05 };

export const SMALL = new Set(['tree_fern', 'tree_tuft', 'tree_tussock', 'tree_shrub', 'tree_bush_rock', 'tree_nalca', 'tree_cushion', 'tree_yucca', 'tree_agave_blue', 'tree_barrel', 'tree_sage', 'tree_protea', 'tree_termite', 'tree_gorse', 'tree_heather', 'tree_reeds']);   // too small for the wide shadow map
function keepClear(s, w, h) {
  if (h < WATER + 0.9 || h > 95) return true;
  const st = M1.home; if (s > st.s0 - 80 && s < st.s1 + 80 && Math.abs(w) < 42) return true;
  const near = ([a, b], r) => Math.abs(s - a) < r && Math.abs(w - b) < r;
  if (near(M1.garage, 22) || near(M1.pump, 16) || M1.barns.some(b => near(b, 18))) return true;
  return Math.abs(s) < 1500 && Math.abs(w) < 1500 && roadDist(s, w) < 6;
}

const isEastAsia = (lat, lon) => lat > 23 && lat < 46 && lon > 106 && lon < 148;
const isSavanna = (lat, lon) => (lat > -30 && lat < -14 && lon > 116 && lon < 150);

// Pick which flora species grows at unit direction `d`, height `h`, returning species key or null.
const _rl = [0, 0, 0, 0], _nu = [0, 0];
// North America (sim/north.js): what grows there for a random number u, or null. b: biome, g: grove, stand: in one of the dense stands.
function floraNorth(d, h, lat, lon, b, g, u, stand) {
  if (b === 'beach') return lat < 29.5 && h > WATER + 0.25 && u < 0.3 ? 'tree_palm' : null;
  if (b === 'snow') return lat < 64 && h > 40 && h < 88 && u < (stand ? 0.4 : 0.14) ? 'tree_pine_snow' : null;
  if (b === 'rock') return u < 0.3 ? (u < 0.12 ? 'tree_pine_snow' : 'tree_pine') : null;
  if (b === 'desert' || (b === 'steppe' && lat < 35.5 && h < 26)) return u < (stand ? 0.42 : 0.24) ? (lat < 35.5 && h < 30 && u < 0.085 ? 'tree_saguaro' : b === 'steppe' && u < 0.13 ? 'tree_bush_rock' : 'tree_scrub') : null;
  const [farm, wood] = landUse(d[0], d[1], d[2], lat, lon, h, 0, _nu), kind = woodsKind(lat, lon);
  if (wood < 0.3) {
    if (b === 'steppe') return u < (h > 26 ? 0.07 : 0.02) ? 'tree_pine' : u < 0.12 + 0.1 * g ? 'tree_bush_rock' : u < (stand ? 0.5 : 0.26) ? 'tree_scrub' : null;   // sagebrush and juniper
    if (b === 'tundra') return lat < 66 && g > 0.05 && u < 0.14 ? 'tree_pine' : u > 0.8 ? 'tree_shrub' : null;
    if (farm > 0.35) return u < 0.1 ? 'tree_oak' : u < 0.16 ? 'tree_birch' : u < 0.2 ? 'tree_bush_rock' : null;   // a few trees along the fields
    const open = prairie(lat, lon); if (open > 0.4 && u > 0.34 - 0.24 * open) return null;
    if (g < -0.05 && !stand && u > 0.3) return null;
  }
  if (kind === 'jungle') return h < WATER + 3.2 && u < 0.32 ? 'tree_palm' : u < 0.44 ? 'tree_jungle' : u < 0.58 ? 'tree_jungle_tall' : u < 0.7 ? 'tree_palm' : u < 0.9 ? 'tree_fern' : 'tree_bush_rock';
  if (kind === 'west') return u < 0.74 ? (h > 48 && u < 0.24 ? 'tree_pine_snow' : 'tree_pine') : u < 0.84 ? 'tree_fern' : u < 0.92 ? 'tree_birch' : 'tree_bush_rock';
  if (kind === 'taiga') return u < 0.72 ? 'tree_pine' : u < 0.88 ? 'tree_birch' : 'tree_bush_rock';
  if (kind === 'south') return u < 0.42 ? 'tree_oak' : u < 0.62 ? 'tree_pine' : u < 0.8 ? 'tree_palm' : u < 0.9 ? 'tree_fern' : 'tree_bush_rock';
  const leaf = u < 0.42 ? 'tree_oak' : u < 0.6 ? 'tree_birch' : u < 0.82 ? 'tree_pine' : u < 0.9 ? 'tree_cypress' : 'tree_bush_rock';
  return leaf === 'tree_oak' && ((u * 97.31) % 1) < maples(lat, lon) * (0.45 + 0.5 * smooth(-0.3, 0.5, g)) ? 'tree_maple' : leaf;
}
// Europe (sim/europe.js), the same way: pines and birches in the north, oaks and beeches in the middle, umbrella pines, olives and cypresses in the south.
const _re = [0, 0, 0, 0];
function floraEurope(d, h, lat, lon, b, g, u, stand) {
  if (b === 'beach') return lat < 38 && h > WATER + 0.25 && u < 0.12 ? 'tree_palm' : null;
  const alpine = rockLook(d[0], d[1], d[2], lat, lon, _re)[0], kind = plantsEurope(lat, lon, alpine);
  if (kind === 'bare') return u < 0.05 ? 'tree_boulders' : u < 0.13 ? 'tree_tuft' : null;                        // Iceland, the Faroes: no trees, only stones and grass
  if (b === 'snow') return kind !== 'south' && h > 34 && h < 88 && u < (stand ? 0.4 : 0.14) ? 'tree_pine_snow' : null;
  if (b === 'rock') return u < 0.26 ? (h > 56 ? 'tree_pine_snow' : 'tree_pine') : null;
  if (b === 'tundra') return lat < 69 && g > 0 && u < 0.12 ? 'tree_birch' : u > 0.9 ? 'tree_boulders' : u > 0.8 ? 'tree_shrub' : null;
  const [farm, wood] = landUse(d[0], d[1], d[2], lat, lon, h, 0, _nu), dry = sunny(lat, lon);
  if (wood < 0.3) {
    if (kind === 'moor' && moors(lat, lon) > 0.4) return stand && g > 0.1 && u < 0.4 ? 'tree_pine' : u < 0.03 ? 'tree_birch' : u > 0.94 ? 'tree_boulders' : u > 0.86 ? 'tree_shrub' : null;
    if (farm > 0.35) return kind === 'south' ? (u < 0.05 ? 'tree_cypress' : u < 0.12 ? 'tree_olive' : u < 0.16 ? 'tree_umbrella' : u < 0.2 ? 'tree_bush_rock' : null) : u < 0.08 ? 'tree_oak' : u < 0.13 ? 'tree_poplar' : u < 0.16 ? 'tree_birch' : u < 0.2 ? 'tree_bush_rock' : null;
    if (b === 'steppe' || b === 'desert') return u < 0.03 ? (kind === 'south' ? 'tree_olive' : 'tree_oak') : u < 0.12 ? 'tree_bush_rock' : u > 0.86 ? 'tree_tuft' : null;
    if (dry > 0.4 && u > (stand ? 0.62 : 0.4)) return u > 0.9 ? 'tree_tuft' : null;
    if (g < -0.05 && !stand && u > 0.34) return null;
  }
  if (kind === 'taiga') return u < 0.66 ? 'tree_pine' : u < 0.88 ? 'tree_birch' : u < 0.94 ? 'tree_boulders' : 'tree_bush_rock';
  if (kind === 'alps') return u < 0.72 ? 'tree_pine' : u < 0.86 ? 'tree_birch' : 'tree_bush_rock';
  if (kind === 'south') return u < 0.3 ? 'tree_umbrella' : u < 0.5 ? 'tree_olive' : u < 0.66 ? 'tree_cypress' : u < 0.8 ? 'tree_oak' : 'tree_bush_rock';
  if (kind === 'moor') return u < 0.55 ? 'tree_pine' : u < 0.8 ? 'tree_birch' : 'tree_bush_rock';
  return u < 0.5 ? 'tree_oak' : u < 0.7 ? 'tree_birch' : u < 0.86 ? 'tree_pine' : u < 0.9 ? 'tree_poplar' : 'tree_bush_rock';
}
// Does a place built by hand keep the world's own plants out here? (`wild` in sim/places.js)
// `thin: [share, reach]`: round some places only a share of them may stay, back to all of them at `reach` metres from its middle. Places that lie there go by their own `wild`.
const THIN = PLACES.filter(p => p.thin), keeps = d => { let k = 1; for (const p of THIN) { const c = d[0] * p.c[0] + d[1] * p.c[1] + d[2] * p.c[2]; if (c < 0.99) continue; const t = Math.min(1, Math.max(0, (R * Math.acos(Math.min(1, c)) / p.thin[1] - 0.75) * 4)); k = Math.min(k, p.thin[0] + (1 - p.thin[0]) * t); } return k; };
const tame = (d, lat, lon, u) => { const q = placeLook(d[0], d[1], d[2], lat, lon), k = q && q.k > 0.35 ? q.wild : keeps(d); return k < 1 && (u * 53.17) % 1 >= k; };
// Asia (sim/asia.js), the same way.
const _ra = [0, 0, 0, 0];
function floraAsia(d, h, lat, lon, b, g, u, stand) {
  const alpine = rockLook(d[0], d[1], d[2], lat, lon, _ra)[0], kind = plantsAsia(lat, lon, alpine), warm = lat < 27, plain = highPlain(lat, lon);
  if (b === 'beach') return warm && h > WATER + 0.25 && u < 0.3 ? 'tree_palm' : null;
  if (b === 'snow') return h > 34 && h < 88 && kind !== 'south' && lat < 66 && u < (stand ? 0.36 : 0.1) ? 'tree_pine_snow' : null;
  if (plain > 0.35) return u < 0.012 && h < 40 ? 'tree_poplar' : u > 0.95 ? 'tree_boulders' : u > 0.88 ? 'tree_shrub' : u > 0.72 ? 'tree_tuft' : null;   // Tibet: no trees, wide grass
  if (b === 'rock') return u < 0.24 ? (h > 56 ? 'tree_pine_snow' : 'tree_pine') : null;
  if (b === 'tundra') return lat < 71 && g > 0 && u < 0.12 ? 'tree_pine' : u > 0.92 ? 'tree_boulders' : u > 0.8 ? 'tree_shrub' : null;
  if (b === 'desert') return sandSea(lat, lon) > 0.3 ? null : h < WATER + 3.4 && lat < 32 && u < 0.1 ? 'tree_palm' : lat < 34 && stand && g > 0.42 && u < 0.4 ? 'tree_palm' : u < 0.016 && lat < 30 ? 'tree_acacia' : u < 0.07 ? 'tree_scrub' : u > 0.975 ? 'tree_boulders' : null;   // here and there an oasis
  const [farm, wood] = landUse(d[0], d[1], d[2], lat, lon, h, 0, _nu), dry = steppeAsia(lat, lon);
  if (wood < 0.3) {
    if (farm > 0.35) return kind === 'taiga' || (lat > 32 && lon < 126) ? (u < 0.09 ? 'tree_poplar' : u < 0.12 ? 'tree_birch' : u < 0.15 ? 'tree_bush_rock' : null) : warm ? (u < 0.05 ? 'tree_palm' : u < 0.075 ? 'tree_banyan' : u < 0.12 ? 'tree_bamboo' : u < 0.16 ? 'tree_bush_rock' : null) : u < 0.04 ? 'tree_oak' : u < 0.08 ? 'tree_red_pine' : u < 0.11 ? 'tree_bamboo' : u < 0.14 ? 'tree_bush_rock' : null;
    if (dry > 0.3 || b === 'steppe') {
      if (lat > 41) return lat > 48.5 && stand && g > 0.3 && u < 0.5 ? 'tree_birch' : u < 0.012 ? 'tree_poplar' : u < 0.05 ? 'tree_bush_rock' : u > 0.86 ? 'tree_tuft' : null;
      if (lon > 66 && lat < 30) return u < 0.1 ? 'tree_acacia' : u < 0.125 ? 'tree_banyan' : u < 0.15 ? 'tree_palm' : u < 0.22 ? 'tree_bush_rock' : u > 0.88 ? 'tree_tuft' : null;
      return u < 0.03 ? (kind === 'south' ? 'tree_olive' : 'tree_poplar') : u < 0.05 && kind === 'south' ? 'tree_cypress' : u < 0.13 ? 'tree_scrub' : u > 0.88 ? 'tree_tuft' : null;
    }
    if (g < -0.05 && !stand && u > 0.36) return null;
  }
  if (kind === 'taiga') return u < 0.64 ? 'tree_pine' : u < 0.9 ? 'tree_birch' : u < 0.93 ? 'tree_boulders' : 'tree_bush_rock';
  if (kind === 'japan') return lat > 41.5 ? (u < 0.36 ? 'tree_pine' : u < 0.62 ? 'tree_birch' : u < 0.84 ? 'tree_oak' : u < 0.92 ? 'tree_maple' : 'tree_bush_rock')
    : u < 0.13 + 0.12 * smooth(0, 0.5, g) ? 'tree_sakura' : u < 0.46 ? 'tree_red_pine' : u < 0.66 ? 'tree_oak' : u < 0.76 ? 'tree_pine' : u < 0.84 ? 'tree_maple' : u < 0.94 ? 'tree_bamboo' : 'tree_bush_rock';
  if (kind === 'china') return lat > 34 ? (u < 0.4 ? 'tree_oak' : u < 0.6 ? 'tree_red_pine' : u < 0.76 ? 'tree_poplar' : u < 0.88 ? 'tree_birch' : 'tree_bush_rock')
    : u < 0.3 ? 'tree_oak' : u < 0.52 ? 'tree_red_pine' : u < 0.74 ? 'tree_bamboo' : u < 0.82 ? 'tree_cypress' : u < 0.85 ? 'tree_sakura' : u < 0.9 ? 'tree_fern' : 'tree_bush_rock';
  if (kind === 'himal') return u < 0.66 ? 'tree_pine' : u < 0.8 ? 'tree_red_pine' : u < 0.9 ? 'tree_birch' : 'tree_bush_rock';
  if (kind === 'jungle') return h < WATER + 3.2 && u < 0.32 ? 'tree_palm' : u < 0.4 ? 'tree_jungle' : u < 0.57 ? 'tree_jungle_tall' : u < 0.67 ? 'tree_palm' : u < 0.7 ? 'tree_banyan' : u < 0.75 ? 'tree_bamboo' : u < 0.92 ? 'tree_fern' : 'tree_bush_rock';
  if (kind === 'monsoon') return u < 0.12 ? 'tree_banyan' : u < 0.36 ? 'tree_jungle' : u < 0.46 ? 'tree_jungle_tall' : u < 0.62 ? 'tree_oak' : u < 0.72 ? 'tree_palm' : u < 0.84 ? 'tree_bamboo' : u < 0.93 ? 'tree_fern' : 'tree_bush_rock';
  if (kind === 'south') return u < 0.24 ? 'tree_cypress' : u < 0.46 ? 'tree_olive' : u < 0.58 ? 'tree_umbrella' : u < 0.7 ? 'tree_oak' : 'tree_bush_rock';
  return u < 0.3 ? 'tree_poplar' : u < 0.5 ? 'tree_acacia' : u < 0.8 ? 'tree_bush_rock' : 'tree_scrub';
}
// Africa (sim/africa.js): acacias and baobabs on the golden plains, jungle on the Congo, date palms along the rivers of the desert, cedars and olives in the Atlas.
const _rf = [0, 0, 0, 0];
function floraAfrica(d, h, lat, lon, b, g, u, stand) {
  const alpine = rockLook(d[0], d[1], d[2], lat, lon, _rf)[0], kind = plantsAfrica(lat, lon, alpine, h), rib = lat > 11 ? ribbonAt(lat, lon) : 0;
  if (b === 'beach') return h > WATER + 0.25 && lat > -31 ? (lat > 13 ? (u < 0.09 ? 'tree_date_palm' : null) : u < (lat < -14 && lon < 16 ? 0 : 0.3) ? 'tree_palm' : null) : null;
  if (kind === 'afroalp') return u < 0.16 ? 'tree_groundsel' : u < 0.3 ? 'tree_shrub' : u > 0.86 ? 'tree_tuft' : u > 0.8 ? 'tree_boulders' : null;   // giant groundsels over the clouds
  if (b === 'snow') return null;
  if (b === 'rock') return kind === 'maghreb' ? (u < 0.14 ? 'tree_pine' : null) : u < 0.1 ? 'tree_shrub' : null;
  if (rib > 0.3) return u < 0.15 ? 'tree_date_palm' : u < 0.17 ? 'tree_thorn' : u < 0.2 ? 'tree_bush_rock' : null;
  if (b === 'desert') {
    if (sandAt(lat, lon) > 0.3) return stand && g > 0.5 && u < 0.3 && lat > 18 ? 'tree_date_palm' : null;   // nothing but sand, and once in a while an oasis
    if (lat < -14) return u < 0.022 ? 'tree_quiver' : u < 0.05 ? 'tree_scrub' : u > 0.965 ? 'tree_boulders' : null;
    return stand && g > 0.4 && u < 0.42 ? 'tree_date_palm' : u < 0.014 ? 'tree_thorn' : u < 0.055 ? 'tree_scrub' : u > 0.97 ? 'tree_boulders' : null;
  }
  const [farm, wood] = landUse(d[0], d[1], d[2], lat, lon, h, 0, _nu), dry = savanna(lat, lon);
  if (wood < 0.3) {
    if (farm > 0.35) return kind === 'maghreb' ? (u < 0.07 ? 'tree_olive' : u < 0.1 ? 'tree_cypress' : u < 0.12 ? 'tree_date_palm' : u < 0.15 ? 'tree_bush_rock' : null) : kind === 'cape' ? (u < 0.05 ? 'tree_oak' : u < 0.09 ? 'tree_poplar' : u < 0.12 ? 'tree_umbrella' : null)
      : kind === 'high' ? (u < 0.07 ? 'tree_eucalyptus' : u < 0.1 ? 'tree_thorn' : u < 0.13 ? 'tree_bush_rock' : null) : kind === 'jungle' ? (u < 0.1 ? 'tree_palm' : u < 0.13 ? 'tree_jungle' : null) : u < 0.05 ? 'tree_thorn' : u < 0.062 ? 'tree_baobab' : u < 0.085 ? 'tree_palm' : u < 0.12 ? 'tree_bush_rock' : null;
    if (kind === 'cape') return u < 0.03 ? 'tree_umbrella' : u < 0.34 + 0.2 * g ? (u < 0.17 ? 'tree_protea' : 'tree_bush_rock') : u > 0.88 ? 'tree_boulders' : null;   // the fynbos: hardly a tree, but bushes everywhere
    if (kind === 'madagascar') return u < 0.05 + 0.05 * smooth(0, 0.5, g) ? 'tree_baobab_tall' : u < 0.13 ? 'tree_thorn' : u < 0.2 ? 'tree_bush_rock' : u > 0.88 ? 'tree_tuft' : null;
    if (dry > 0.3 || b === 'steppe') {
      if (kind === 'maghreb') return u < 0.05 ? 'tree_olive' : u < 0.08 ? 'tree_cypress' : u < 0.17 ? 'tree_bush_rock' : u > 0.9 ? 'tree_tuft' : null;
      const many = stand ? 0.34 : 0.1 + 0.12 * smooth(-0.1, 0.5, g), bao = lat < -20 && lon < 26 ? 0 : 0.014;   // single acacias, now and then a grove
      return u < many ? 'tree_thorn' : u < many + bao ? 'tree_baobab' : u < many + bao + (lat < 5 && lat > -12 && lon > 28 ? 0.02 : 0) ? 'tree_euphorbia' : u < many + 0.1 ? 'tree_bush_rock' : u > 0.985 ? 'tree_termite' : u > 0.9 ? 'tree_tuft' : null;
    }
    if (g < -0.05 && !stand && u > 0.36) return null;
  }
  if (kind === 'jungle') return h < WATER + 3.2 && u < 0.3 ? 'tree_palm' : u < 0.46 ? 'tree_jungle' : u < 0.61 ? 'tree_jungle_tall' : u < 0.66 ? 'tree_kapok' : u < 0.73 ? 'tree_palm' : u < 0.91 ? 'tree_fern' : 'tree_bush_rock';
  if (kind === 'maghreb') return h > 22 ? (u < 0.5 ? 'tree_red_pine' : u < 0.72 ? 'tree_pine' : u < 0.88 ? 'tree_oak' : 'tree_bush_rock') : u < 0.34 ? 'tree_olive' : u < 0.52 ? 'tree_umbrella' : u < 0.66 ? 'tree_cypress' : u < 0.8 ? 'tree_oak' : 'tree_bush_rock';   // flat-topped cedars higher up
  if (kind === 'cape') return u < 0.34 ? 'tree_oak' : u < 0.56 ? 'tree_umbrella' : u < 0.72 ? 'tree_pine' : u < 0.84 ? 'tree_fern' : 'tree_protea';
  if (kind === 'island') return u < 0.4 ? 'tree_pine' : u < 0.62 ? 'tree_umbrella' : u < 0.74 ? 'tree_date_palm' : 'tree_bush_rock';
  if (kind === 'high') return u < 0.3 ? 'tree_cypress' : u < 0.52 ? 'tree_thorn' : u < 0.64 ? 'tree_euphorbia' : u < 0.8 ? 'tree_oak' : 'tree_bush_rock';
  if (kind === 'madagascar') return u < 0.16 ? 'tree_baobab_tall' : u < 0.5 ? 'tree_thorn' : u < 0.7 ? 'tree_palm' : 'tree_bush_rock';
  return u < 0.3 ? 'tree_thorn' : u < 0.62 ? 'tree_oak' : u < 0.66 ? 'tree_baobab' : u < 0.72 ? 'tree_kapok' : u < 0.78 ? 'tree_palm' : u < 0.96 ? 'tree_bush_rock' : 'tree_termite';   // the miombo: light woods of broad trees
}
function pickFlora(d, h, rndVal, denseStand = false) {
  const [lat, lon] = geoOfDir(d[0], d[1], d[2]);
  if (tame(d, lat, lon, rndVal)) return null;
  const b = biome(d[0], d[1], d[2], h, 0), g = grove(d[0], d[1], d[2]);

  if (b === 'sea' || b === 'lake' || wetDir(d[0], d[1], d[2])) return null;   // nothing grows in lakes and rivers
  if (inNorth(lat, lon)) return floraNorth(d, h, lat, lon, b, g, rndVal, denseStand);
  if (inEurope(lat, lon)) return floraEurope(d, h, lat, lon, b, g, rndVal, denseStand);
  if (inAsia(lat, lon)) return floraAsia(d, h, lat, lon, b, g, rndVal, denseStand);
  if (inAfrica(lat, lon)) return floraAfrica(d, h, lat, lon, b, g, rndVal, denseStand);

  if (lat < 14 && lat > -6 && lon < -65 && lon > -75.5 && b === 'forest') return rndVal < 0.4 ? 'tree_oak' : rndVal < 0.62 ? 'tree_eucalyptus' : rndVal < 0.84 ? 'tree_pine' : rndVal < 0.9 ? 'tree_wax_palm' : 'tree_fern';   // the cloud forest over Bogotá
  // Sunny tropical & warm coastal beaches get curved low-poly palm groves!
  if (b === 'beach') {
    if (Math.abs(lat) < 34 && h > WATER + 0.25 && rndVal < 0.34) return 'tree_palm';
    return null;
  }

  // High alpine snowline & polar fringes get snowy pines near lower snow edge
  if (b === 'snow') {
    if (h > 42 && h < 86 && Math.abs(lat) < 62 && rndVal < (denseStand ? 0.45 : 0.16)) return 'tree_pine_snow';
    return null;
  }
  if (b === 'rock') {
    if (h < 76 && rndVal < 0.22) return h > 52 ? 'tree_pine_snow' : 'tree_pine';
    return null;
  }

  // Deserts: Saguaro cacti only in the Americas (lon < -30), coastal palms right by the shore, desert scrub/boulders elsewhere
  if (b === 'desert') {
    if (h < WATER + 1.8 && Math.abs(lat) < 32 && rndVal < 0.25) return 'tree_palm';
    if (g > 0.15 || denseStand) {
      if (lon < -30 && rndVal < 0.48) return 'tree_cactus';
      if (rndVal < 0.26) return 'tree_scrub';
      if (rndVal < 0.36) return 'tree_bush_rock';
    }
    return null;
  }

  // Sub-polar tundra: low bushes & occasional hardy snowy pines
  if (b === 'tundra') {
    if (g > 0.10 || denseStand) {
      if (rndVal < 0.32) return 'tree_pine_snow';
      if (rndVal < 0.52) return 'tree_bush_rock';
    }
    return null;
  }

  // Tropical rainforest (Amazon, Congo, SE Asia): lush dense multi-layered umbrella canopy!
  if (b === 'rain') {
    if (g < -0.58 && !denseStand) return null;
    if (h < WATER + 3.2 && rndVal < 0.32) return 'tree_palm';
    if (rndVal < 0.46) return 'tree_jungle';        // faceted canopy trees of many greens
    if (rndVal < 0.6) return 'tree_jungle_tall';    // emergents above the canopy
    if (rndVal < 0.71) return 'tree_palm';
    if (rndVal < 0.9) return 'tree_fern';           // understory clumps
    return 'tree_bush_rock';
  }

  // Australian savanna: iconic flat-topped acacias + scrub bushes
  if (isSavanna(lat, lon) && (b === 'meadow' || b === 'wheat' || b === 'steppe')) {
    if (g < -0.15 && !denseStand && rndVal > 0.35) return null;
    if (rndVal < 0.62) return 'tree_acacia';
    if (rndVal < 0.86) return 'tree_bush_rock';
    return 'tree_oak';
  }

  // Patagonian & dry steppes: hardy pines, cypresses & low shrubs
  if (b === 'steppe') {
    if (lat > -38 && lat < -8 && rockLook(d[0], d[1], d[2], lat, lon, _rl)[0] > 0.5)   // the Andes' dry valleys: no trees, a few cacti
      return rndVal < 0.07 && lat > -36 && h < 62 ? 'tree_cactus' : rndVal < 0.3 ? 'tree_shrub' : null;
    if (g < 0.08 && !denseStand && rndVal > 0.24) return null;
    if (rndVal < 0.44) return 'tree_pine';
    if (rndVal < 0.62) return 'tree_cypress';
    if (rndVal < 0.88) return 'tree_bush_rock';
    return 'tree_birch';
  }

  // Dense temperate forest (the Valdivian rainforest of southern Chile): no gaps, broadleaf with some conifers.
  if (b === 'forest') {
    if (rndVal < 0.1) return 'tree_fern';
    if (rndVal < 0.42) return 'tree_oak';
    if (rndVal < 0.70) return h > 30 ? 'tree_pine_snow' : 'tree_pine';
    if (rndVal < 0.86) return 'tree_birch';
    return 'tree_cypress';
  }

  // Boreal conifer taiga (Canada, Scandinavia, Siberia, Southern Andes)
  if (b === 'boreal') {
    if (g < -0.45 && !denseStand) return null;
    if (h > 36 || Math.abs(lat) > 58) {
      if (rndVal < 0.46) return 'tree_pine_snow';
      if (rndVal < 0.84) return 'tree_pine';
      return 'tree_bush_rock';
    }
    if (rndVal < 0.68) return 'tree_pine';
    if (rndVal < 0.80) return 'tree_birch';
    return 'tree_bush_rock';
  }

  // East Asia temperate (Japan, Korea, China): oak + pine + sakura cherry blossom groves!
  if (isEastAsia(lat, lon)) {
    if (g < -0.25 && !denseStand && rndVal > 0.32) return null;
    if (rndVal < 0.30) return 'tree_sakura';
    if (rndVal < 0.58) return 'tree_pine';
    if (rndVal < 0.78) return 'tree_oak';
    if (rndVal < 0.88) return 'tree_birch';
    return 'tree_bush_rock';
  }

  // Temperate meadows, Pampas, Europe, steep hills: rich dense storybook woodland!
  if (g < -0.18 && !denseStand) {
    // Open sunny pastures still have scattered lone trees & small copses
    if (rndVal > 0.34) return null;
    if (rndVal < 0.12) return 'tree_oak';
    if (rndVal < 0.21) return 'tree_pine';
    if (rndVal < 0.27) return 'tree_cypress';
    return 'tree_bush_rock';
  }
  // Dense woodland groves (matching our approved low-poly aerial diorama!)
  if (h > 44 && rndVal < 0.24) return 'tree_pine_snow';
  if (rndVal < 0.36) return 'tree_pine';
  if (rndVal < 0.64) return 'tree_oak';
  if (rndVal < 0.76) return 'tree_birch';
  if (rndVal < 0.85) return 'tree_cypress';
  return 'tree_bush_rock';
}

// Many of one kind on a tile, as numbers: a matrix, a tint, a place and a reach each (reach.js). terrainView.js makes the meshes: the full model, the light one and the
// farthest one; which instance is drawn by which, `relod` there decides.
//   near: where the light model takes over (or, without one, where the thing ends) · until: where the light model ends, 0: never · reach: per instance, or one for all
//   code: does its material know reach.js? If not, it is always drawn.
export class Bunch {
  constructor(name, n, code, near, until, reach) {
    this.name = name; this.n = n; this.code = code; this.near = near; this.until = until; this.how = reach;
    if (!code && near >= REACH) { this.near = 1e9; this.how = 1e9; }
    this.mats = new Float32Array(16 * n); this.cols = new Float32Array(3 * n); this.pos = new Float64Array(3 * n); this.reach = new Float32Array(n); this.big = 0;
  }
  set(i, m, x, y, z, c) {
    m.toArray(this.mats, 16 * i); c.toArray(this.cols, 3 * i); this.pos[3 * i] = x; this.pos[3 * i + 1] = y; this.pos[3 * i + 2] = z; this.reach[i] = typeof this.how === 'function' ? this.how(i) : this.how;
    if (this.code) codeTint(this.cols, i, this.reach[i]); this.big = Math.max(this.big, m.getMaxScaleOnAxis());
  }
  // A ball round all of their feet: [x, y, z, radius]. How far the models reach beyond it, the drawing adds.
  end() {
    const P = this.pos, a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < a[k]) a[k] = P[i]; if (P[i] > b[k]) b[k] = P[i]; }
    const c = a.map((v, k) => (v + b[k]) / 2); let r = 0; for (let i = 0; i < P.length; i += 3) r = Math.max(r, Math.hypot(P[i] - c[0], P[i + 1] - c[1], P[i + 2] - c[2]));
    const { name, n, code, near, until, mats, cols, pos, reach, big } = this; return { name, n, code, near, until, mats, cols, pos, reach, big, ball: [...c, r] };
  }
}

// What grows on a tile. flora: { kind: { lo, far, code: has it a light model, a farthest one, a material that knows reach.js; crown: [middle, half width, half height] or null } } ·
// clears.has([x, y, z]): is the place taken by a street, a house …
export class Planter {
  constructor(flora, clears) { this.flora = flora; this.clears = clears; }
  // Everything that grows on a tile, step by step (`done` in sim/tiles.js) → { bunches, crowns }.
  *plants(t) {
    const r = rng(t.id * 31 + 5), byKind = Object.fromEntries(FLORA_KEYS.map(k => [k, []])), d = [0, 0, 0];
    const taken = dd => this.clears.has(dd);
    // Each tree has its own reach (m), where it has shrunk to nothing (reach.js), so a wood ends softly and never in a line. Trees in a dense forest
    // thin out earlier: the canopy painted on the ground (fields.js) carries the look from afar.
    const lu = [0, 0];
    const dense = (dd, h) => { const [la, lo] = geoOfDir(dd[0], dd[1], dd[2]); return landUse(dd[0], dd[1], dd[2], la, lo, h, 0, lu)[1] > 0.45; };
    const fade = () => 800 + r() * (REACH - 800), FULL = REACH;
    // No trees on steep slopes or above the tree line (snow line − 26 m), thinning out over the last stretch before.
    // The slope comes from the tile's own grid (face coordinates a, b), as the ground is drawn: 0 flat, 0.36 ≈ 26°.
    const baked = isBaked(t), G = baked ? null : yield* tileGridSteps(t, tileDetail(t).near), gn = G?.n, GN = G?.N, P = G?.pos, D = G?.dir, q0 = [0, 0, 0], q1 = [0, 0, 0], q2 = [0, 0, 0];
    const slopeAt = (a, b) => {
      if (baked) {   // three points of the drawn ground, 3 m apart
        const e = 3 / TILE_M * 2 / T; faceDir(t.f, a, b, q0); faceDir(t.f, a + e, b, q1); faceDir(t.f, a, b + e, q2);
        const h = meshHeightDir(q0[0], q0[1], q0[2]), g = Math.hypot(meshHeightDir(q1[0], q1[1], q1[2]) - h, meshHeightDir(q2[0], q2[1], q2[2]) - h) / 3; return (1 - 1 / Math.hypot(1, g)) * 4;
      }
      const u = Math.min(GN - 1e-6, Math.max(0, ((a + 1) / 2 * T - t.i) * GN)), v = Math.min(GN - 1e-6, Math.max(0, ((b + 1) / 2 * T - t.j) * GN));
      const k = Math.floor(v) * gn + Math.floor(u), k1 = k + 1, k2 = k + gn, k3 = k + gn + 1;
      const ex = [0, 1, 2].map(c => (P[3 * k1 + c] + P[3 * k3 + c] - P[3 * k + c] - P[3 * k2 + c]) / 2);
      const ey = [0, 1, 2].map(c => (P[3 * k2 + c] + P[3 * k3 + c] - P[3 * k + c] - P[3 * k1 + c]) / 2);
      const nx = ex[1] * ey[2] - ex[2] * ey[1], ny = ex[2] * ey[0] - ex[0] * ey[2], nz = ex[0] * ey[1] - ex[1] * ey[0];
      return (1 - Math.abs(nx * D[3 * k] + ny * D[3 * k + 1] + nz * D[3 * k + 2]) / (Math.hypot(nx, ny, nz) || 1)) * 4;
    };
    const bare = (dd, h, a, b) => {
      const [la, lo] = geoOfDir(dd[0], dd[1], dd[2]), line = snowLine(la, lo), sl = slopeAt(a, b), hill = lo < -34 && lo > -80 && la < 13 && la > -27 ? hillAt(la, lo) : null;
      if (hill && Math.max(hill.rock, hill.wood) > 0.35) return true;   // the hills over Rio, Caracas and Bogotá have woods of their own (1b)
      const cloudy = lo < -34 && cloudForest(la, lo) > 0.5; if (cloudy) return sl > 1.1;   // the cloud forest covers the mountains round Bogotá
      const asia = inAsia(la, lo), africa = !asia && inAfrica(la, lo), old = ((lo > -96 && lo < -60 && la > 32) || asia || africa || inEurope(la, lo)) && oldHills(la, lo);   // the Appalachians and the low hills of Europe, Asia and Africa are wooded all over
      if (africa) { const top = volcanoTop(la, lo); if (top > 0.02) return r() < 4 * top; if (h > 44 && Math.abs(la) < 9 && lo > 28 && sl < 0.6) return h > line - 12; }   // giant groundsels climb higher than any tree
      if (asia) { const top = volcanoTop(la, lo); if (top > 0.02) return r() < 4 * top; if (karstAt(la, lo, 0, null).h > 5) return sl > 0.62; }   // no trees round a crater; some on the tops of the limestone towers
      if (sl > (old ? 0.7 : 0.36) || h > line - 26 || (baked && !old && rockAround(dd, 0))) return true;   // nor on the Andes' bare rock
      const k = Math.max(old ? smooth(0.5, 0.7, sl) : smooth(0.2, 0.36, sl), smooth(line - 38, line - 26, h));
      return k > 0 && r() < k;
    };

    // 1. Dense global biome tree scatter (~3.5x denser than original for lush wooded hills & thick rainforests!)
    for (let k = 0; k < 2450; k++) {
      if (k % 40 === 39) yield;
      const a = -1 + 2 * (t.i + r()) / T, b = -1 + 2 * (t.j + r()) / T;
      faceDir(t.f, a, b, d);
      const h = heightDir(d[0], d[1], d[2]), s = sOfDir(d[0], d[1], d[2]), w = wOfDir(d[0], d[1], d[2]);
      if (keepClear(s, w, h) || taken(d) || bare(d, h, a, b)) continue;
      const kind = pickFlora(d, h, r(), false); if (!kind) continue;
      const isRain = kind === 'tree_rainforest' || kind === 'tree_jungle' || kind === 'tree_jungle_tall';
      const sc = isRain ? (0.8 + r() * 0.75) : (grove(d[0], d[1], d[2]) < 0.0 ? 0.65 + r() * 0.42 : 0.85 + r() * 0.62);
      byKind[kind].push([d.slice(), h, sc, r() * 6.28, r(), dense(d, h) ? fade() : FULL]);
    }

    // 1b. The wooded hills over the big cities of South America: small trees close together, up to 60 degrees; on bare granite only where it is flat enough.
    { let a0 = 90, a1 = -90, o0 = 180, o1 = -180; for (const u of [0, 0.5, 1]) for (const v of [0, 0.5, 1]) { faceDir(t.f, -1 + 2 * (t.i + u) / T, -1 + 2 * (t.j + v) / T, d); const [la, lo] = geoOfDir(d[0], d[1], d[2]); a0 = Math.min(a0, la); a1 = Math.max(a1, la); o0 = Math.min(o0, lo); o1 = Math.max(o1, lo); }
      let k = 0; if (a0 < 13 && a1 > -27 && o0 < -34 && o1 > -80 && o1 - o0 < 60) for (const [la, lo, kind, sc, on, hh] of hillTrees(a0 - 0.5, a1 + 0.5, o0 - 0.5, o1 + 0.5, r)) {
        if (k++ % 40 === 39) yield; const e = dirOfGeo(la, lo); if (tileOfDir(e[0], e[1], e[2]).id !== t.id || taken(e)) continue;
        const h = meshHeightDir(e[0], e[1], e[2]); if (h < WATER + 1.6) continue;
        const E = dirOfGeo(la, lo + 0.03), W = dirOfGeo(la, lo - 0.03), N = dirOfGeo(la + 0.028, lo), S = dirOfGeo(la - 0.028, lo);
        const gx = Math.max(Math.abs(meshHeightDir(E[0], E[1], E[2]) - h), Math.abs(meshHeightDir(W[0], W[1], W[2]) - h));
        const gy = Math.max(Math.abs(meshHeightDir(N[0], N[1], N[2]) - h), Math.abs(meshHeightDir(S[0], S[1], S[2]) - h));
        const g = Math.hypot(gx, gy) / 2.9;
        if (g > (on === 'rock' ? 0.58 : 1.55) || (on === 'ribs' && r() > (h < 26 ? 0.8 : 0.2)) || (on === 'rock' && r() < 0.25)) continue;
        byKind[kind].push([e, h, sc, r() * 6.28, r(), 1100 + r() * (REACH - 1100)]);
      } }

    // 2. Thick multi-layered forest stands & groves (tightly packed interlocking pine woods, oak/birch groves, rainforest canopies, sakura stands!)
    // 42 stands anywhere, then up to 36 more where the forest is dense (landUse in planet.js), out of 240 tries.
    // The canopy painted on the ground (fields.js) does most of the work: more trees would cost phones too much.
    let extra = 0;
    for (let c = 0; c < 282 && extra < 36; c++) {
      yield;
      const ca = -1 + 2 * (t.i + r()) / T, cb = -1 + 2 * (t.j + r()) / T;
      faceDir(t.f, ca, cb, d);
      const ch = heightDir(d[0], d[1], d[2]);
      if (ch < WATER + 1.0) continue;
      const thick = dense(d, ch);
      if (c >= 42) { if (!thick) continue; extra++; }
      const [cla, clo] = geoOfDir(d[0], d[1], d[2]), north = inNorth(cla, clo);
      if (north && !thick && r() < 0.75 * Math.max(prairie(cla, clo), dryWest(cla, clo), landUse(d[0], d[1], d[2], cla, clo, ch, 0, lu)[0])) continue;   // open country has few woods
      if (!thick && inEurope(cla, clo) && r() < 0.8 * Math.max(landUse(d[0], d[1], d[2], cla, clo, ch, 0, lu)[0], sunny(cla, clo), moors(cla, clo))) continue;
      if (!thick && inAsia(cla, clo) && r() < 0.85 * Math.max(landUse(d[0], d[1], d[2], cla, clo, ch, 0, lu)[0], steppeAsia(cla, clo), dryAsia(cla, clo), highPlain(cla, clo))) continue;
      if (!thick && inAfrica(cla, clo) && r() < 0.9 * Math.max(landUse(d[0], d[1], d[2], cla, clo, ch, 0, lu)[0], savanna(cla, clo), dryAfrica(cla, clo))) continue;
      const standBiome = biome(d[0], d[1], d[2], ch, 0);
      if (standBiome === 'sea' || standBiome === 'beach' || standBiome === 'lake') continue;
      const lush = standBiome === 'rain' || standBiome === 'forest' || (north && thick);
      const count = standBiome === 'desert' ? 8 + Math.floor(r() * 8) : (lush ? 32 + Math.floor(r() * 24) : 22 + Math.floor(r() * 22));
      const spread = (lush ? 0.055 : 0.036) * 2 / T * 2;
      for (let k = 0; k < count; k++) {
        const a = ca + (r() - 0.5) * spread, b = cb + (r() - 0.5) * spread;
        faceDir(t.f, a, b, d);
        const h = heightDir(d[0], d[1], d[2]);
        if (keepClear(sOfDir(d[0], d[1], d[2]), wOfDir(d[0], d[1], d[2]), h) || taken(d) || bare(d, h, a, b)) continue;
        const kind = pickFlora(d, h, r(), true); if (!kind) continue;
        const sc = kind === 'tree_rainforest' || kind === 'tree_jungle' || kind === 'tree_jungle_tall' ? (0.8 + r() * 0.75) : (0.76 + r() * 0.68);
        byKind[kind].push([d.slice(), h, sc, r() * 6.28, r(), thick ? fade() : FULL]);
      }
    }

    // 2b. Dry highlands and steppes (the Andes, the Puna, Patagonia): golden tussock grass, boulders, and cacti in
    // the Andes' dry valleys. Not on snow or cliffs; up to a few metres under the snow line. A tile with no dry land
    // in a 4 × 4 sample is skipped.
    const DRY = new Set(['steppe', 'desert', 'rock', 'tundra']);
    let dryTile = false;
    yield; for (let u = 0; u < 4 && !dryTile; u++) for (let v = 0; v < 4 && !dryTile; v++) {
      faceDir(t.f, -1 + 2 * (t.i + (u + 0.5) / 4) / T, -1 + 2 * (t.j + (v + 0.5) / 4) / T, d);
      const h = heightDir(d[0], d[1], d[2]); dryTile = h > WATER + 2 && DRY.has(biome(d[0], d[1], d[2], h, 0));
    }
    // Patches: 260 centres a tile (620 in the mountains), each with 8–42 plants within ~20 m, mostly tussocks (a few boulder fields). The
    // biome is read once per patch (height lookups are most of the cost here: ~30 µs each in the mountains).
    const patch = 20 / 1180 * 2 / T, rl = [0, 0, 0, 0];
    const tries = tileDetail(t).rough ? 620 : 260;   // mountain tiles: most tries land on rock and are skipped
    for (let c = 0; dryTile && c < tries; c++) {
      yield;
      const ca = -1 + 2 * (t.i + r()) / T, cb = -1 + 2 * (t.j + r()) / T;
      faceDir(t.f, ca, cb, d);
      const ch = heightDir(d[0], d[1], d[2]);
      if (ch < WATER + 2 || slopeAt(ca, cb) > 0.5) continue;
      const bm = biome(d[0], d[1], d[2], ch, 0), h0 = ch;
      if (!DRY.has(bm)) continue;
      const [la, lo] = geoOfDir(d[0], d[1], d[2]), line = snowLine(la, lo) - 3, west = la > 21 && inNorth(la, lo);
      const high = rockLook(d[0], d[1], d[2], la, lo, rl)[0] > 0.4;   // a mountain valley: denser grass, dark shrubs, cacti
      const andes = (high && lo < -60 && lo > -84) || (west && (bm === 'desert' || (bm === 'steppe' && (high || la < 35.5)))), warm = west ? la < 35.5 && h0 < 26 : la > -37;
      const style = andes ? r() : 0;   // the Andes' valley floors: mostly grass, some stony spots, some nearly bare ones with scrub
      const rocky = r() < (high ? 0.32 : 0.25), n = andes ? (style < 0.6 ? 22 + Math.floor(r() * 34) : style < 0.8 ? 7 + Math.floor(r() * 10) : 4 + Math.floor(r() * 6)) : (high ? 16 : 8) + Math.floor(r() * (high ? 26 : 19));
      for (let k = 0; k < n; k++) {
        const a = ca + (r() - 0.5) * patch, b = cb + (r() - 0.5) * patch;
        faceDir(t.f, a, b, d);
        const h = heightDir(d[0], d[1], d[2]), sl = slopeAt(a, b);
        if (h < WATER + 2 || h > line || sl > 0.6 || wetDir(d[0], d[1], d[2]) || taken(d)) continue;
        if (high && trailDist(d[0], d[1], d[2]) < 2.6) continue;   // keep the footpaths clear
        if (tame(d, ...geoOfDir(d[0], d[1], d[2]), r())) continue;
        if (keepClear(sOfDir(d[0], d[1], d[2]), wOfDir(d[0], d[1], d[2]), Math.min(h, 90))) continue;
        const u = r(), lowDesert = bm === 'desert' && h < 16;
        let kind;
        if (andes) {
          const near = sl > 0.3;   // against a wall: fallen stones and crags
          kind = near ? (u < 0.45 ? 'tree_rock_heap' : u < 0.62 ? 'tree_rock_crag' : u < 0.8 ? 'tree_rock_big' : null)
            : style < 0.6 ? (u < 0.88 ? 'tree_tussock' : u < 0.94 ? 'tree_scrub' : u < 0.965 ? 'tree_rock_big' : u < 0.99 ? 'tree_rock_heap' : 'tree_saguaro')
              : style < 0.8 ? (u < 0.28 ? 'tree_rock_big' : u < 0.46 ? 'tree_rock_flat' : u < 0.7 ? 'tree_rock_heap' : u < 0.94 ? 'tree_tussock' : 'tree_scrub')
                : (u < 0.5 ? 'tree_scrub' : u < 0.62 ? 'tree_saguaro' : u < 0.86 ? 'tree_rock_big' : 'tree_tussock');
          if (kind === 'tree_saguaro' && !warm) kind = 'tree_scrub';
          if (!kind) continue;
          const s0 = { tree_tussock: [1.2, 2.7], tree_scrub: [0.9, 2.2], tree_rock_big: [0.25, 1.25], tree_rock_flat: [0.4, 1.3], tree_rock_heap: [0.7, 1.6], tree_rock_crag: [0.4, 1.1], tree_saguaro: [0.85, 1.5] }[kind], x = r();
          byKind[kind].push([d.slice(), h, s0[0] + (s0[1] - s0[0]) * (kind.startsWith('tree_rock') ? x * x : x), r() * 6.28, r(), FULL]);
          continue;
        }
        if (bm === 'desert' && lo > -18 && sandAt(la, lo) > 0.3) kind = null;   // nothing but sand on the dunes
        else if (lowDesert) kind = u < 0.15 ? 'tree_boulders' : null;   // low desert: bare sand and a few rocks
        else if (sl > 0.42 || rocky) kind = u < 0.45 ? 'tree_boulders' : sl < 0.45 ? 'tree_tuft' : null;
        else if (high && u > 0.84) kind = u < 0.93 ? 'tree_shrub' : lo < -60 && la > -36 && u > 0.975 ? 'tree_cactus' : 'tree_boulders';
        else kind = u < 0.9 ? 'tree_tuft' : 'tree_boulders';
        if (kind === 'tree_tuft' && bm === 'desert' && la > -33 && lo < -60 && r() < 0.06) kind = 'tree_cactus';
        if (!kind) continue;
        const scl = kind === 'tree_tuft' ? (high ? 1.1 : 0.8) + r() * 0.8 : kind === 'tree_boulders' ? 0.5 + r() * 1.1 : kind === 'tree_shrub' ? 0.45 + r() * 0.4 : 0.7 + r() * 0.5;
        byKind[kind].push([d.slice(), h, scl, r() * 6.28, r(), FULL]);
      }
    }

    // In the Andes the green desert plants of the other passes give way to the dry ones of the range.
    if (isBaked(t)) for (const [from, to] of [['tree_cactus', 'tree_saguaro'], ['tree_shrub', 'tree_scrub'], ['tree_bush_rock', 'tree_scrub'], ['tree_boulders', 'tree_rock_big'], ['tree_tuft', 'tree_tussock']]) {
      byKind[from] = byKind[from].filter(e => { const [la, lo] = geoOfDir(...e[0]); if (beltAt(la, lo) < 0.5) return true; if (from === 'tree_boulders') e[2] *= 0.5; byKind[to].push(e); return false; });
    }
    // 2c. The composed valley of the Andes: the big boulders, cacti and bushes stand where the picture has them.
    for (const o of HERO_PROPS) { const e = dirOfGeo(o.lat, o.lon); if (tileOfDir(e[0], e[1], e[2]).id === t.id && !(SMALL.has(o.kind) && rockAround(e, 1.5))) byKind[o.kind].push([e, heightDir(e[0], e[1], e[2]), o.s, o.yaw, (o.yaw * 0.37) % 1, FULL]); }

    // 3. The places built by hand (sim/places.js) bring their own plants: single trees where the picture has them, and sowings [tries over the whole place, (u, v, height, rise per metre, random) → kind | [kind, scale] | null].
    for (const pl of PLACES) {
      if (!pl.trees && !pl.plant) continue; const reach = Math.hypot(pl.mid[0], pl.mid[1]) + pl.half * 1.42; if (Math.acos(Math.min(1, pl.c[0] * t.c[0] + pl.c[1] * t.c[1] + pl.c[2] * t.c[2])) * R > reach + TILE_M * 0.72 + 5) continue;
      const own = rng(4001 + 29 * pl.n), mine = e => tileOfDir(e[0], e[1], e[2]).id === t.id;
      for (const [kind, u, v, s = 1, yaw = own() * 360] of pl.trees || []) { const e = dirAt(pl, u, v); if (byKind[kind] && mine(e)) byKind[kind].push([e, meshHeightDir(e[0], e[1], e[2]), s, yaw * Math.PI / 180, own(), FULL, pl.leaves || 1]); }
      const nextTo = PLACES.filter(q => q !== pl && q.c[0] * pl.c[0] + q.c[1] * pl.c[1] + q.c[2] * pl.c[2] > 0.99), held = (u, v, e) => { const k = hold(pl, u, v); return k > 0.3 && !nextTo.some(q => hold(q, ...uvOf(q, e)) > k); };   // a sowing ends at the rim, and where the next place holds more
      let n = 0; for (const [tries, sow] of pl.plant || []) for (let k = 0; k < tries; k++) {
        const u = pl.mid[0] + (own() * 2 - 1) * pl.half, v = pl.mid[1] + (own() * 2 - 1) * pl.half, w = own(), yaw = own() * 6.283, tone = own(), size = 0.8 + 0.5 * own(), e = dirAt(pl, u, v); if (!mine(e) || taken(e) || !held(u, v, e)) continue;
        if (++n % 24 === 0) yield; const h = meshHeightDir(e[0], e[1], e[2]); if (h < WATER + 0.9 || wetDir(e[0], e[1], e[2])) continue; const a = dirAt(pl, u + 2.5, v), b = dirAt(pl, u, v + 2.5), rise = Math.hypot(meshHeightDir(a[0], a[1], a[2]) - h, meshHeightDir(b[0], b[1], b[2]) - h) / 2.5;
        const got = sow(u, v, h, rise, w); if (!got) continue; const [kind, s] = Array.isArray(got) ? got : [got, 1]; if (!byKind[kind]) { console.warn('no plant called', kind); continue; }
        byKind[kind].push([e, h, s * size, yaw, tone, FULL, pl.leaves || 1]);
      }
    }

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    const X = new THREE.Vector3(1, 0, 0), ql = new THREE.Quaternion();
    const place = (m, dd, h, s, yaw, lean = 0) => {
      up.set(dd[0], dd[1], dd[2]); q.setFromUnitVectors(Y, up); qy.setFromAxisAngle(Y, yaw); q.multiply(qy);
      if (lean) q.multiply(ql.setFromAxisAngle(X, lean));
      p.copy(up).multiplyScalar(R + h - 0.35); sc.setScalar(s); return m.compose(p, q, sc);
    };

    const bunches = [], crowns = [], mc = new THREE.Matrix4(); let wide = 0;
    for (const kind of FLORA_KEYS) {
      const list = byKind[kind];
      if (!list.length) continue;
      yield;
      const f = this.flora[kind], lean = LEAN[kind] || 0, few = CLUTTER[kind], n = list.length, stone = DRY_KIND.test(kind);   // f: what the drawing knows of the kind (`facts` in terrainView.js)
      // Clutter ends at its own distance, each plant a little sooner or later.
      const V = new Bunch(kind, n, f.code, f.lo ? LOD_TREE : few || REACH, f.lo && f.far ? LOD_FAR : 0, i => (!f.lo && few ? few * (0.78 + 0.22 * ((list[i][4] * 5.17) % 1)) : list[i][5] * (1 - 0.18 * ((list[i][4] * 5.17) % 1))));
      const lump = f.crown && !stone && !SMALL.has(kind);
      for (let i = 0; i < n; i++) {
        const [dd, h, s, yaw, tone, , own] = list[i]; if (i % 400 === 399) yield;
        place(m4, dd, h, s, yaw, lean * (((tone * 7.31) % 1) - 0.5) * 2);
        V.set(i, m4, dd[0] * (R + h), dd[1] * (R + h), dd[2] * (R + h), shadeOf(dd, own ? leavesOf(own, tintOf(kind, tone, col)) : tintOf(kind, tone, col), own, kind));   // the plants of a place built by hand keep their colour near Bogotá; the tint reaches only the foliage: trunks keep their colour
        if (lump) { crowns.push(...m4.multiply(mc.makeScale(f.crown[1], f.crown[2], f.crown[1]).setPosition(0, f.crown[0], 0)).elements); wide = Math.max(wide, s * (Math.max(f.crown[1], f.crown[2]) + f.crown[0])); }
      }
      bunches.push(V.end());
    }
    return { bunches, crowns: crowns.length ? { m: Float32Array.from(crowns), wide } : null };
  }
}
