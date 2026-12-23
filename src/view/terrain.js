// Planet surface: cube-sphere tiles with smooth shading and bright biome colours. Near tiles get fine
// detail, dense multi-species low-poly biome forests, regional cities & meadow flowers; far tiles a coarse
// version; tiles over the horizon are hidden.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tiles, tileAngle, faceDir, gridIndex, tileGrid, tileGridSteps, tileDetail, isBaked, tileMeshSteps, tileOfDir, meshHeightDir, done, T } from '../sim/tiles.js';
import { R, M1, WATER, heightDir, rockAround, dirOfGeo, sOfDir, wOfDir, biome, groundRGB, grove, roadDist, geoOfDir, wetDir, landUse, snowLine, smooth, rockLook, trailDist, oldHills } from '../sim/planet.js';
import { inNorth, dryWest, prairie, woodsKind, maples } from '../sim/north.js';
import { inEurope, plantsEurope, moors, sunny } from '../sim/europe.js';
import { hillAt, hillTrees, cloudForest } from '../sim/southamerica.js';
import { inAsia, plantsAsia, highPlain, steppeAsia, dryAsia, sandSea, karstAt } from '../sim/asia.js';
import { volcanoTop } from '../sim/ranges.js';
import { addFarmsteads, fieldLeft } from './farmsteads.js';
import { HERO_PROPS, beltAt } from '../sim/andes.js';
import { mats, rng, paint, merge, shadeBottom, puffBall, INK } from './toy.js';
import { horizonRadius } from './bend.js';
import { seaMaterial } from './sea.js';
import { LAND_LAYER } from './farShadow.js';
import { farTree } from './farTree.js';
import { reachLook, codeTint, LOD_TREE, LOD_FAR, BLEND, REACH, GONE_UP } from './reach.js';

const TILE_M = (Math.PI / 2) * R / T;

// Grid with one extra ring of points around the tile, so normals are smooth across tile edges. Near tiles take
// their inner points from the physics grid (tileGrid), so the heights are worked out once. All of this goes step by step (`done` in
// sim/tiles.js): a tile with its trees takes 40 to 200 ms, and in one go the flight stood still for that long.
function* tileGeometry(t, N, lift = 0, far = false) {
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

// Paint a tile's colours again from the current palette (COL, LOOK in planet.js): for the look panel.
function recolor(geo) {
  const { slopes, n, src, far } = geo.userData.paint, pos = geo.attributes.position, col = geo.attributes.color;
  const c = new THREE.Color(), rgb = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v), L = Math.hypot(x, y, z);
    groundRGB(x / L, y / L, z / L, L - R, slopes[v], rgb, far); c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
    col.setXYZ(v, c.r, c.g, c.b);
  }
  for (let v = n; v < pos.count; v++) { const e = src(v - n); col.setXYZ(v, col.getX(e) * 0.85, col.getY(e) * 0.85, col.getZ(e) * 0.85); }
  col.needsUpdate = true;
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
  // Skirt copies hang below their edge vertex, as for the ground (the skirt vertices follow the grid ones in order).
  for (let v = n; v < count; v++) {
    const e = src(v - n), L = Math.hypot(pos[3 * e], pos[3 * e + 1], pos[3 * e + 2]), k = (L - SKIRT) / L;
    for (let a = 0; a < 3; a++) { pos[3 * v + a] = pos[3 * e + a] * k; nor[3 * v + a] = nor[3 * e + a]; }
    depth[v] = depth[e];
  }
  const idx = [];
  for (let t = 0; t < gidx.length; t += 3) {
    const a = gidx[t], b = gidx[t + 1], c = gidx[t + 2];
    if (depth[a] < -1 && depth[b] < -1 && depth[c] < -1) continue;
    if (!lift && (a >= n || b >= n || c >= n)) continue;   // coarse water needs no skirts
    idx.push(a, b, c);
  }
  if (!idx.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
  geo.setIndex(idx); geo.computeBoundingSphere();
  return geo;
}
// Which grid vertex the k-th skirt vertex copies (edges in the order tileGeometry writes them).
function skirtSource(k, n, N) {
  const e = Math.floor(k / n), i = k % n;
  return e === 0 ? i : e === 1 ? N * n + i : e === 2 ? i * n : i * n + N;
}
let SEA = null;
function waterMesh(geo, scene) {
  if (!geo.userData.water) return null;
  SEA ||= seaMaterial();
  const w = new THREE.Mesh(geo.userData.water, SEA); w.receiveShadow = true; w.visible = false; scene.add(w);
  return w;
}

function compact(g) { g.deleteAttribute('uv'); return mergeVertices(g); }

// Buildings closer than this (m) use their full model; further ones the light version (name@lo.glb). Trees: reach.js.
const LOD_NEAR = 340;
// Tiles closer than SHOW (m, along the ground, from their edge) are drawn with near detail and their trees; they are built from AHEAD on, so that they are
// ready in time, and given back past DROP. SHOW lies past the reach of the trees (reach.js), so nothing stands tall yet when its tile comes.
const SHOW = 1700, AHEAD = 2300, DROP = 2700, ALT = GONE_UP[1] + 50;

// Fallback code-made trees if any GLB is missing.
function fallbackTreeGeos() {
  const r = rng(5);
  const trunk = (h, rad) => shadeBottom(paint(new THREE.CylinderGeometry(rad * 0.75, rad, h, 5, 1, true).translate(0, h / 2, 0), INK.trunk), 0, h, 0.65);
  const canopy = (rad, y) => shadeBottom(paint(puffBall(rad, 3, r, { spread: 0.65 }), INK.leaf).translate(0, y, 0), y - rad, y + rad * 0.9, 0.48);
  const cones = [[2.3, 3.2, 2.9], [1.8, 2.8, 4.6], [1.2, 2.4, 6.2]].map(([rad, h, y]) => shadeBottom(paint(new THREE.ConeGeometry(rad, h, 7, 1, true).translate(0, y, 0), INK.pine), y - h / 2, y + h / 2, 0.55));
  const pine = compact(merge([trunk(1.9, 0.36), ...cones]));
  const round = compact(merge([trunk(3.0, 0.42), canopy(2.6, 5.0)]));
  const bush = compact(shadeBottom(paint(puffBall(1.6, 3, r, { squashY: 0.72, flatBottom: -0.4 }), INK.bush).translate(0, 0.95, 0), -0.2, 2.2, 0.5));
  return { pine, round, bush };
}

function flowerGeo() {
  const petals = paint(new THREE.OctahedronGeometry(0.42, 0).scale(1, 0.45, 1).translate(0, 0.3, 0), '#ffffff', true);
  const centre = paint(new THREE.OctahedronGeometry(0.13, 0).translate(0, 0.45, 0), '#ffe26a', true);
  return merge([petals, centre]);
}
const FLOWERS = ['#ff4d4d', '#ff8fd8', '#7b6cff', '#4da6ff', '#ffffff', '#ffd93b', '#ff6a3d'].map(h => new THREE.Color(h));

// 11 Biome-diverse flora species (loaded from Blender GLBs with clean code-made fallbacks).
const FLORA_KEYS = [
  'tree_pine', 'tree_pine_snow', 'tree_oak', 'tree_birch', 'tree_cypress', 'tree_sakura',
  'tree_rainforest', 'tree_palm', 'tree_acacia', 'tree_cactus', 'tree_bush_rock',
  'tree_jungle', 'tree_jungle_tall', 'tree_fern', 'tree_tuft', 'tree_boulders', 'tree_shrub', 'tree_maple',
  'tree_rock_big', 'tree_rock_flat', 'tree_rock_heap', 'tree_rock_crag', 'tree_tussock', 'tree_scrub', 'tree_saguaro',   // the Andes (tools/world/rocks.py)
  'tree_umbrella', 'tree_olive', 'tree_poplar',   // Europe (tools/world/europe.py)
  'tree_bamboo', 'tree_red_pine', 'tree_banyan',   // Asia (tools/world/asia.py)
  'tree_jacaranda', 'tree_ipe_yellow', 'tree_ipe_pink', 'tree_araucaria', 'tree_royal_palm', 'tree_wax_palm', 'tree_eucalyptus',   // South America's cities (tools/world/southamerica.py)
];
// Ground clutter, drawn only up close (m): fern clumps under the rainforest, golden tussock grass and boulders in the
// dry highlands. They have no far version.
const CLUTTER = { tree_fern: 150, tree_tuft: 210, tree_boulders: 280, tree_shrub: 320, tree_tussock: 260, tree_scrub: 380, tree_rock_heap: 380, tree_rock_big: 640, tree_rock_flat: 640, tree_rock_crag: 640, tree_saguaro: 560 };   // tree_shrub: the bush model, small and dark
const FACETED = new Set(['tree_jungle', 'tree_jungle_tall', 'tree_fern', 'tree_tuft', 'tree_boulders', 'tree_rock_big', 'tree_rock_flat', 'tree_rock_heap', 'tree_rock_crag', 'tree_tussock', 'tree_scrub', 'tree_saguaro']);   // mats.propFacet
// Per-tree colour (the foliage only, through the tint mask): a few greens so a forest is not one colour, from lime to
// deep green and olive; golds for the grass. tone (0..1) picks one and how strong it is.
const LEAF_TINTS = [[1.1, 1.08, 0.72], [1.0, 1.0, 0.95], [0.74, 0.86, 0.76], [1.14, 1.02, 0.64], [0.86, 0.98, 0.9], [0.92, 1.04, 0.78]];
const GRASS_TINTS = [[1.06, 0.98, 0.82], [0.94, 0.96, 0.74], [1.1, 1.0, 0.9], [0.98, 0.9, 0.72]];
const MAPLE_TINTS = [[5.4, 0.72, 0.9], [5.8, 1.0, 0.95], [4.3, 0.34, 0.85], [5.6, 1.25, 1.1]];   // the oak in autumn: orange, amber, red, gold
const DRY_KIND = /^tree_(rock_|tussock|scrub|saguaro)/;   // stand in the Andes' dry valleys (mats.propDry)
const DEEP_WOODS = dirOfGeo(4.0, -71.9);   // round Bogotá: dark blue-green trees (deepWoods in shoreGround.js)
function tintOf(kind, tone, out) {
  if (kind === 'tree_shrub') return out.setRGB(0.42 + tone * 0.2, 0.33 + tone * 0.1, 0.24);   // dark olive scrub
  if (kind === 'tree_maple') { const a = MAPLE_TINTS[Math.floor(tone * 7.99) % 4], k = 0.85 + 0.3 * ((tone * 9.7) % 1); return out.setRGB(a[0] * k, a[1] * k, a[2] * k); }
  if (kind === 'tree_cactus') return out.setRGB(0.8 + tone * 0.14, 0.68 + tone * 0.1, 0.62);
  if (kind.startsWith('tree_rock') || kind === 'tree_scrub' || kind === 'tree_saguaro') { const k = (0.84 + tone * 0.3) * (kind === 'tree_scrub' ? 0.62 : kind === 'tree_saguaro' ? 0.74 : kind === 'tree_rock_heap' ? 0.62 : 0.88); return out.setRGB(k, k * (0.985 + 0.03 * ((tone * 5.3) % 1)), k * (0.95 + 0.1 * ((tone * 9.7) % 1))); }
  if (kind === 'tree_boulders') return out.setRGB(0.92 + tone * 0.16, 0.92 + tone * 0.14, 0.92 + tone * 0.12);
  if (kind === 'tree_tussock') { const k = 0.95 + tone * 0.45; return out.setRGB(k * 1.08, k * (0.92 + 0.07 * ((tone * 5.3) % 1)), k * 0.88); }   // straw to gold
  const P = kind === 'tree_tuft' ? GRASS_TINTS : LEAF_TINTS, x = tone * P.length, a = P[Math.floor(x) % P.length], k = 0.75 + 0.25 * (x % 1);
  return out.setRGB(1 + (a[0] - 1) * k, 1 + (a[1] - 1) * k, 1 + (a[2] - 1) * k);
}
function shadeOf(d, col) { const k = smooth(0.98324, 0.99320, d[0] * DEEP_WOODS[0] + d[1] * DEEP_WOODS[1] + d[2] * DEEP_WOODS[2]); if (k > 0) { col.r *= 1 - 0.52 * k; col.g *= 1 - 0.36 * k; col.b *= 1 - 0.12 * k; } return col; }
// How far a kind may lean (radians): trees grow a little crooked, grass sprays out.
const LEAN = { tree_jungle: 0.1, tree_jungle_tall: 0.05, tree_palm: 0.12, tree_rainforest: 0.05, tree_tuft: 0.18, tree_tussock: 0.2, tree_fern: 0.15, tree_oak: 0.06, tree_acacia: 0.06, tree_umbrella: 0.07, tree_olive: 0.08, tree_bamboo: 0.1, tree_red_pine: 0.09, tree_banyan: 0.04 };

const SMALL = new Set(['tree_fern', 'tree_tuft', 'tree_tussock', 'tree_shrub', 'tree_bush_rock']);   // too small for the wide shadow map
// In the wide shadow map (farShadow.js) a tree is only its crown, a lump of 20 triangles: [middle, half width, half height] in m.
const LUMP = new THREE.IcosahedronGeometry(1, 0);
function crownOf(geo) {
  geo.computeBoundingBox(); const p = geo.attributes.position, H = geo.boundingBox.max.y, rad = new Float32Array(24); let lo = 0;
  for (let i = 0; i < p.count; i++) { const b = Math.min(23, Math.max(0, Math.floor(p.getY(i) / H * 24))); rad[b] = Math.max(rad[b], Math.hypot(p.getX(i), p.getZ(i))); }
  const w = Math.max(...rad); while (lo < 23 && rad[lo] < w * 0.45) lo++;
  return [(lo / 24 + 1) * H / 2, w * 0.78, (1 - lo / 24) * H / 2 * 0.82];   // a little smaller than the crown, so its sunny side is not in its own shadow
}
function keepClear(s, w, h) {
  if (h < WATER + 0.9 || h > 95) return true;
  const st = M1.home; if (s > st.s0 - 80 && s < st.s1 + 80 && Math.abs(w) < 42) return true;
  const near = ([a, b], r) => Math.abs(s - a) < r && Math.abs(w - b) < r;
  if (near(M1.garage, 22) || near(M1.pump, 16) || M1.barns.some(b => near(b, 18))) return true;
  return Math.abs(s) < 1500 && Math.abs(w) < 1500 && roadDist(s, w) < 6;
}

const isEastAsia = (lat, lon) => lat > 23 && lat < 46 && lon > 106 && lon < 148;
const isSavanna = (lat, lon) => (lat > -26 && lat < 15 && lon > -17 && lon < 48) || (lat > -30 && lat < -14 && lon > 116 && lon < 150);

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
function pickFlora(d, h, rndVal, denseStand = false) {
  const [lat, lon] = geoOfDir(d[0], d[1], d[2]);
  const b = biome(d[0], d[1], d[2], h, 0), g = grove(d[0], d[1], d[2]);

  if (b === 'sea' || b === 'lake' || wetDir(d[0], d[1], d[2])) return null;   // nothing grows in lakes and rivers
  if (inNorth(lat, lon)) return floraNorth(d, h, lat, lon, b, g, rndVal, denseStand);
  if (inEurope(lat, lon)) return floraEurope(d, h, lat, lon, b, g, rndVal, denseStand);
  if (inAsia(lat, lon)) return floraAsia(d, h, lat, lon, b, g, rndVal, denseStand);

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

  // Deserts: Saguaro cacti in Americas/arid basins, occasional coastal palms, desert boulders
  if (b === 'desert') {
    if (h < WATER + 3.5 && Math.abs(lat) < 32 && rndVal < 0.28) return 'tree_palm';
    if (g > 0.15 || denseStand) {
      if (lon < -30 && rndVal < 0.48) return 'tree_cactus';
      if (rndVal < 0.18) return 'tree_cactus';
      if (rndVal < 0.30) return 'tree_bush_rock';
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

  // African & Australian Savanna: iconic flat-topped acacias + scrub bushes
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

export class Terrain {
  constructor(scene, decor, models = {}) {
    this.decor = decor; this.scene = scene; this.flower = flowerGeo();
    this.farms = addFarmsteads(scene, decor, models);   // before the trees: they keep off the yards
    const fb = fallbackTreeGeos();
    this.flora = {};
    for (const k of FLORA_KEYS) {
      if (k === 'tree_shrub' || k === 'tree_maple') { this.flora[k] = this.flora[k === 'tree_shrub' ? 'tree_bush_rock' : 'tree_oak']; continue; }
      if (models[k]) {
        this.flora[k] = { geo: models[k].geo, mat: DRY_KIND.test(k) ? mats.propDry : FACETED.has(k) ? mats.propFacet : models[k].mat === mats.prop ? mats.propLeaf : models[k].mat, lo: models[k].lo, far: farTree(models[k].lo, k), crown: crownOf(models[k].geo) };
      } else {
        const g = k.includes('pine') ? fb.pine : k === 'tree_bush_rock' ? fb.bush : fb.round;
        this.flora[k] = { geo: g, mat: mats.toyFlat };
      }
      if (decor.kinds[k]) decor.kinds[k].far = this.flora[k].far;   // the trees of the towns
    }
    // Every tile's coarse ground, seen from afar. Those on the other side of the Earth are made in the first seconds of the game, a little in every picture (`rest`), or at once when they come in sight.
    // Coarse water: merged in blocks of 4×4 tiles (at most 24 draw calls), hidden past the horizon like the tiles. Near tiles draw finer water just above it.
    this.items = tiles.map(t => ({ t, lo: null, sea: null, block: null, low: null, hi: null, hiW: null, forest: null, steps: null })); this.seaBlocks = [];
    for (let f = 0; f < 6; f++) for (let bi = 0; bi < T; bi += 4) for (let bj = 0; bj < T; bj += 4) {
      const its = this.items.filter(it => it.t.f === f && it.t.i >= bi && it.t.i < bi + 4 && it.t.j >= bj && it.t.j < bj + 4);
      const c = its.reduce((a, it) => a.map((v, k) => v + it.t.c[k]), [0, 0, 0]), l = Math.hypot(...c), cd = c.map(v => v / l);
      const half = Math.max(...its.map(it => Math.acos(Math.min(1, cd[0] * it.t.c[0] + cd[1] * it.t.c[1] + cd[2] * it.t.c[2])) + it.t.half)), block = { mesh: null, its, left: its.length, t: { c: cd, half } };
      its.forEach(it => { it.block = block; }); this.seaBlocks.push(block);
    }
    this.missing = this.items.slice(); for (const it of this.items) if (tileAngle(it.t, 0, 1, 0) - it.t.half < 1.3) done(this.coarse(it)); this.missing = this.missing.filter(it => !it.lo);
  }
  *coarse(it) {
    const g = yield* tileGeometry(it.t, tileDetail(it.t).far, 0, true), lo = it.lo = new THREE.Mesh(g, mats.ground), B = it.block, sheet = w => { const m = new THREE.Mesh(w, SEA ||= seaMaterial()); m.receiveShadow = true; m.visible = false; this.scene.add(m); return m; };
    lo.receiveShadow = true; lo.visible = false; lo.layers.enable(LAND_LAYER); this.scene.add(lo); it.low = null;
    if (g.userData.water) it.sea = sheet(g.userData.water); g.userData.water = null;   // a sheet of its own until its block is complete
    if (--B.left) return; const own = B.its.filter(o => o.sea); if (!own.length) return;
    B.mesh = sheet(mergeGeometries(own.map(o => o.sea.geometry))); for (const o of own) { this.scene.remove(o.sea); o.sea.geometry.dispose(); o.sea = null; }
  }
  // The coarse tiles still missing: whatever is in sight now, and 3 ms of the others, the nearest first.
  rest(far, horizon) {
    let next = null, d = 1e9; for (const it of this.missing) { const a = far(it); if (a < horizon * R) done(it.low ||= this.coarse(it)); else if (a < d) { d = a; next = it; } }
    if (next) { const t0 = performance.now(); next.low ||= this.coarse(next); while (!next.low?.next().done && performance.now() - t0 < 3); }
    this.missing = this.missing.filter(it => !it.lo);
  }

  // Repaint every tile with the current palette (the look panel calls this after a colour change).
  recolor() {
    for (const it of this.items) { if (it.lo) recolor(it.lo.geometry); if (it.hi) recolor(it.hi.geometry); }
  }

  // Everything that stands on a tile, step by step.
  *buildForest(t) {
    const r = rng(t.id * 31 + 5), group = new THREE.Group(), byKind = Object.fromEntries(FLORA_KEYS.map(k => [k, []])), flowers = [], d = [0, 0, 0];
    const homeTile = tileAngle(t, 0, 1, 0) < 0.25;
    const own = this.decor.byTile.get(t.id) || {};
    const taken = dd => this.decor.clears.has(dd);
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
      const asia = inAsia(la, lo), old = ((lo > -96 && lo < -60 && la > 32) || asia || inEurope(la, lo)) && oldHills(la, lo);   // the Appalachians and the low hills of Europe and Asia are wooded all over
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
        const h = meshHeightDir(e[0], e[1], e[2]); if (h < WATER + 1.6) continue; const E = dirOfGeo(la, lo + 0.03), N = dirOfGeo(la + 0.028, lo), g = Math.hypot(meshHeightDir(E[0], E[1], E[2]) - h, meshHeightDir(N[0], N[1], N[2]) - h) / 2.9;
        if (g > (on === 'rock' ? 0.95 : 2.3) || (on === 'ribs' && r() > (h < 26 ? 0.8 : 0.2)) || (on === 'rock' && r() < 0.25)) continue;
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
        if (bm === 'desert' && lo > 36 && sandSea(la, lo) > 0.3) kind = null;   // nothing but sand on the dunes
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

    // 3. Meadow flowers, thickest around the home field.
    for (let k = 0; k < (homeTile ? 1800 : 500); k++) {
      if (k % 40 === 39) yield;
      const a = -1 + 2 * (t.i + r()) / T, b = -1 + 2 * (t.j + r()) / T;
      faceDir(t.f, a, b, d);
      const h = heightDir(d[0], d[1], d[2]);
      if (biome(d[0], d[1], d[2], h, 0) !== 'meadow' || wetDir(d[0], d[1], d[2]) || slopeAt(a, b) > 0.3) continue;
      const s = sOfDir(d[0], d[1], d[2]), w = wOfDir(d[0], d[1], d[2]);
      if (keepClear(s, w, h) || taken(d)) continue;
      flowers.push([d.slice(), h, 0.9 + r() * 0.8, r() * 6.28, FLOWERS[Math.floor(r() * FLOWERS.length)]]);
    }

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    const X = new THREE.Vector3(1, 0, 0), ql = new THREE.Quaternion();
    const place = (m, dd, h, s, yaw, lean = 0) => {
      up.set(dd[0], dd[1], dd[2]); q.setFromUnitVectors(Y, up); qy.setFromAxisAngle(Y, yaw); q.multiply(qy);
      if (lean) q.multiply(ql.setFromAxisAngle(X, lean));
      p.copy(up).multiplyScalar(R + h - 0.35); sc.setScalar(s); return m.compose(p, q, sc);
    };

    group.userData.lods = [];
    const crowns = [], mc = new THREE.Matrix4();
    // The meshes of one kind: its full model, the light one and the farthest one. Which instance is drawn by which, relod decides.
    //   near: where the light model takes over (or, without one, where the thing ends) · until: where the light model ends, 0: never · reach: per instance, or one for all
    const versions = (name, models, mat, n, near, until, reach, tune) => {
      const L = { name, near, until, n, mats: new Float32Array(16 * n), cols: new Float32Array(3 * n), pos: new Float64Array(3 * n), reach: new Float32Array(n) }, code = [mats.prop, mats.propFacet, mats.propDry, mats.propLeaf].includes(mat);
      L.code = code; let big = 0; if (!code && near >= REACH) { L.near = 1e9; reach = 1e9; }   // its material knows nothing of this: always drawn
      return { L, set: (i, m, x, y, z, c) => { m.toArray(L.mats, 16 * i); c.toArray(L.cols, 3 * i); L.pos[3 * i] = x; L.pos[3 * i + 1] = y; L.pos[3 * i + 2] = z; L.reach[i] = typeof reach === 'function' ? reach(i) : reach; if (code) codeTint(L.cols, i, L.reach[i]); big = Math.max(big, m.getMaxScaleOnAxis()); },
        end: () => {
          const ball = new THREE.Sphere(), v = new THREE.Vector3(), box = new THREE.Box3(); for (let i = 0; i < n; i++) box.expandByPoint(v.fromArray(L.pos, 3 * i));
          box.getCenter(ball.center); for (let i = 0; i < n; i++) ball.radius = Math.max(ball.radius, v.fromArray(L.pos, 3 * i).distanceTo(ball.center)); models[0].boundingSphere || models[0].computeBoundingSphere(); ball.radius += (models[0].boundingSphere.radius + models[0].boundingSphere.center.length()) * big * 1.3;
          ['hi', 'lo', 'far'].forEach((k, i) => { if (!models[i]) { L[k] = null; return; }
            const im = L[k] = new THREE.InstancedMesh(models[i], mat, n); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * n), 3); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
            im.count = 0; im.visible = false; im.receiveShadow = true; im.boundingSphere = ball.clone(); tune(im, k); group.add(im); });
          group.userData.lods.push(L);
        } };
    };
    for (const kind of FLORA_KEYS) {
      const list = byKind[kind];
      if (!list.length) continue;
      yield;
      const f = this.flora[kind], lean = LEAN[kind] || 0, few = CLUTTER[kind], n = list.length, stone = DRY_KIND.test(kind);
      // Clutter ends at its own distance, each plant a little sooner or later.
      const V = versions(kind, [f.geo, f.lo, f.lo && f.far], f.mat, n, f.lo ? LOD_TREE : few || REACH, f.lo && f.far ? LOD_FAR : 0, i => (!f.lo && few ? few * (0.78 + 0.22 * ((list[i][4] * 5.17) % 1)) : list[i][5] * (1 - 0.18 * ((list[i][4] * 5.17) % 1))), (im, k) => {
        im.castShadow = k === 'hi' && (few && !f.lo ? kind.startsWith('tree_rock') || ['tree_boulders', 'tree_scrub', 'tree_saguaro'].includes(kind) : kind !== 'tree_bush_rock' && kind !== 'tree_cactus');   // the light ones stand past the sun's ±80 m shadow box
        if (stone && !SMALL.has(kind)) im.layers.enable(LAND_LAYER);   // boulders and cacti cast in the wide shadow map as they are
      });
      const lump = f.crown && !stone && !SMALL.has(kind);
      for (let i = 0; i < n; i++) {
        const [dd, h, s, yaw, tone] = list[i]; if (i % 400 === 399) yield;
        place(m4, dd, h, s, yaw, lean * (((tone * 7.31) % 1) - 0.5) * 2);
        V.set(i, m4, dd[0] * (R + h), dd[1] * (R + h), dd[2] * (R + h), shadeOf(dd, tintOf(kind, tone, col)));   // the tint reaches only the foliage: trunks keep their colour
        if (lump) crowns.push(m4.clone().multiply(mc.makeScale(f.crown[1], f.crown[2], f.crown[1]).setPosition(0, f.crown[0], 0)));
      }
      V.end();
    }
    yield;
    if (crowns.length) {
      const im = new THREE.InstancedMesh(LUMP, mats.toyFlat, crowns.length); crowns.forEach((m, i) => im.setMatrixAt(i, m));
      im.layers.set(LAND_LAYER); im.computeBoundingSphere(); group.add(im);   // seen by the wide shadow map only
    }
    if (flowers.length) {
      const im = new THREE.InstancedMesh(this.flower, mats.toyFlat, flowers.length);
      flowers.forEach(([dd, h, s, yaw, c], i) => { im.setMatrixAt(i, place(m4, dd, h + 0.2, s, yaw)); im.setColorAt(i, c); });
      im.computeBoundingSphere(); group.add(im);
    }
    for (const [name, list] of Object.entries(own)) {
      const k = this.decor.kinds[name]; if (!k) continue; yield;
      // Buildings and town trees have a light version; things marked `cull` (crop rows, lamps, fences) end at LOD_NEAR.
      const tree = name.startsWith('tree_'), casts = !['fence', 'hay'].includes(name) && !name.startsWith('crop_');
      const V = versions(name, [k.geo, k.lo, k.lo && k.far], k.mat, list.length, tree && k.lo ? LOD_TREE : k.lo || k.cull ? LOD_NEAR : REACH, k.lo && k.far ? LOD_FAR : 0, k.cull && !k.lo ? LOD_NEAR : REACH, (im, w) => {
        im.castShadow = casts && w === 'hi'; if (casts && w !== 'far') im.layers.enable(LAND_LAYER);
      });
      list.forEach((o, i) => {
        q.setFromUnitVectors(Y, o.d); qy.setFromAxisAngle(Y, o.yaw); q.multiply(qy); p.copy(o.d).multiplyScalar(R + o.h);
        V.set(i, m4.compose(p, q, o.scale), p.x, p.y, p.z, col.set(o.color || '#ffffff'));
      });
      V.end();
    }
    yield;
    const streets = this.decor.towns && (yield* this.decor.towns.mesh(t.id));   // town streets and squares (towns.js)
    if (streets) group.add(streets);
    return group;
  }

  // Sort what stands on a tile into its meshes, by distance from the camera. This holds until the camera has moved `room` metres; the exact
  // distances, and how things grow, shrink and blend there, are the shader's work (reach.js), so near a border an instance is in both lists.
  relod(forest, cam, room) {
    const cx = cam.x, cy = cam.y, cz = cam.z, cr = Math.hypot(cx, cy, cz), ux = cx / cr, uy = cy / cr, uz = cz / cr;
    for (const L of forest.userData.lods) {
      const { hi, lo, far, near, until, pos, reach, n } = L, M = L.code ? room : 0, n1 = (near + M) ** 2, n0 = Math.max(0, near * (M ? BLEND : 1) - M) ** 2, u1 = until ? (until + M) ** 2 : Infinity, u0 = Math.max(0, until * (M ? BLEND : 1) - M) ** 2;
      let a = 0, b = 0, c = 0;
      for (let i = 0; i < n; i++) {
        const x = pos[3 * i] - cx, y = pos[3 * i + 1] - cy, z = pos[3 * i + 2] - cz, d2 = x * x + y * y + z * z, r = reach[i], h = r > 700 ? x * ux + y * uy + z * uz : 0;
        if (d2 - h * h > (r + M) * (r + M)) continue;
        if (d2 < n1) copy(L, i, hi, a++, lo ? near : 0, 0);
        if (lo && d2 >= n0 && d2 < u1) copy(L, i, lo, b++, until, near);
        if (far && d2 >= u0) copy(L, i, far, c++, 0, until);
      }
      ready(hi, a); ready(lo, b); ready(far, c);
    }
    (forest.userData.lodAt ||= new THREE.Vector3()).copy(cam); forest.userData.room = room;
  }

  // Show what the camera can see; build near detail a little in every picture, the nearest tile first.
  update(cam) {
    const r = cam.length(), ux = cam.x / r, uy = cam.y / r, uz = cam.z / r, alt = Math.max(2, r - R);
    const look = horizonRadius(alt), horizon = Math.acos(look / (look + alt)) + 0.14;
    reachLook.uEye.value.copy(cam);
    const far = it => (tileAngle(it.t, ux, uy, uz) - it.t.half) * R;   // metres to its edge
    if (this.missing.length) this.rest(far, horizon);
    for (const b of this.seaBlocks) if (b.mesh) b.mesh.visible = tileAngle(b.t, ux, uy, uz) - b.t.half < horizon;
    this.build(far, alt, !(this.was?.distanceToSquared(cam) < 90000)); (this.was ||= new THREE.Vector3()).copy(cam);
    let sorts = 2;
    for (const it of this.items) {
      const a = far(it), visible = a < horizon * R, near = a < SHOW && alt < ALT, useHi = near && it.hi;
      if (it.lo) it.lo.visible = visible && !useHi; if (it.sea) it.sea.visible = visible;
      if (!it.hi) continue;
      it.hi.visible = it.forest.visible = visible && !!useHi; if (it.hiW) it.hiW.visible = it.hi.visible;
      if (it.hi.visible && it.forest.userData.lods.length) {
        // Sorted again when the camera has moved a good part of the room it was sorted for: two tiles a picture, unless it is high time.
        const U = it.forest.userData, moved = U.lodAt ? U.lodAt.distanceTo(cam) : 1e9, room = a > 900 ? 170 : 60;
        if (!(moved < U.room - 6) || room < U.room || (moved > U.room - 18 && sorts > 0)) { sorts--; this.relod(it.forest, cam, room); }
      }
      if (a > DROP) {    // free far detail
        this.scene.remove(it.hi, it.forest); it.hi.geometry.dispose();
        if (it.hiW) { this.scene.remove(it.hiW); it.hiW.geometry.dispose(); }
        it.forest.children.forEach(m => m.dispose?.()); it.hi = null; it.hiW = null; it.forest = null;
      }
    }
  }

  // Works on the tiles that will be needed. How long in one picture depends on how soon the next one is needed: 2.5 ms for one that is still far off, all it
  // takes for the ground right below, and after a jump (a new flight, the free camera) a good part of each of the first pictures.
  build(far, alt, jumped) {
    if (jumped) this.rush = 12; else if (this.rush) this.rush--;
    const sink = this.high - alt; this.high = alt; if (alt > ALT + (jumped || !(sink > 0) ? 250 : Math.min(8000, 250 + sink * 500))) return;   // falling out of space: about 8 s ahead
    for (let t0 = performance.now(), spent = 0; ;) {
      let it = null, d = AHEAD; for (const o of this.items) if (!o.hi) { const a = far(o); if (a < d) { d = a; it = o; } }
      if (!it) return;
      const ms = alt > ALT ? 7 : d < 150 ? Infinity : this.rush ? 45 : d < 700 ? 14 : d < SHOW ? 9 : d < SHOW + 250 ? 5 : 2.5; if (spent > ms) return;
      it.steps ||= this.tile(it.t); let s;
      do { s = it.steps.next(); spent = performance.now() - t0; } while (!s.done && spent < ms);
      if (!s.done) return;
      const { ground, forest } = s.value; it.steps = null;
      it.hi = new THREE.Mesh(ground, mats.ground); it.hi.receiveShadow = true; it.hi.layers.enable(LAND_LAYER); it.hiW = waterMesh(ground, this.scene);
      it.forest = forest; it.hi.visible = it.forest.visible = false; this.scene.add(it.hi, it.forest);
    }
  }
  *tile(t) { const ground = yield* tileGeometry(t, tileDetail(t).near, 0.12); yield; return { ground, forest: yield* this.buildForest(t) }; }
}

// One instance into one of its meshes; until, from: where this version ends and begins (reach.js).
function copy(L, i, im, j, until, from) {
  const A = im.instanceMatrix.array, C = im.instanceColor.array, m = L.mats, c = L.cols; let p = 16 * i, q = 16 * j;
  for (let k = 0; k < 16; k++) A[q + k] = m[p + k];
  p = 3 * i; q = 3 * j; C[q] = c[p]; C[q + 1] = c[p + 1]; C[q + 2] = c[p + 2]; if (L.code) codeTint(C, j, 0, until, from);
}
function ready(im, n) {
  if (!im) return; im.count = n; im.visible = n > 0; if (!n) return;
  for (const [a, k] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; }   // only what is used goes to the graphics chip
}
