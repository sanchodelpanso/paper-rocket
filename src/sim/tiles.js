// Cube-sphere tiling of the planet. Each of 6 cube faces is cut into T×T tiles; each tile is a
// grid of N×N quads on the sphere. Shared by the physics (colliders) and the view (ground meshes).
import { R, heightDir, earthLoaded, geoOfDir } from './planet.js';
import { sandAt } from './africa.js';

export const T = 16;         // tiles per face edge (~1180 m each)
export const NH = 48;        // quads per tile edge, near detail (~25 m)
export const NL = 12;        // quads per tile edge, far detail (~98 m); enough to read the continents from space
// Rough tiles (mountains, mesas, ice cliffs) get finer grids, so peaks and cliffs are built from many small facets
// instead of a few big flat ones: ~12 m near, ~33 m far. Physics and drawing use the same grid for each tile.
export const NHR = 96, NLR = 36;

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const FACES = [[[1, 0, 0], [0, 0, -1]], [[-1, 0, 0], [0, 0, 1]], [[0, 1, 0], [1, 0, 0]], [[0, -1, 0], [1, 0, 0]], [[0, 0, 1], [1, 0, 0]], [[0, 0, -1], [-1, 0, 0]]]
  .map(([n, u]) => ({ n, u, v: cross(n, u) }));

// Unit direction for face coordinates a, b in [-1, 1] (equal-angle mapping for even spacing).
export function faceDir(f, a, b, out = [0, 0, 0]) {
  const F = FACES[f], ta = Math.tan(a * Math.PI / 4), tb = Math.tan(b * Math.PI / 4);
  const x = F.n[0] + ta * F.u[0] + tb * F.v[0], y = F.n[1] + ta * F.u[1] + tb * F.v[1], z = F.n[2] + ta * F.u[2] + tb * F.v[2];
  const l = Math.hypot(x, y, z); out[0] = x / l; out[1] = y / l; out[2] = z / l; return out;
}

// Long work in small steps: a generator that yields now and then, so the drawing (view/terrain.js) can spread a tile over many pictures.
// done(steps) does it all at once.
export function done(steps) { let r; do r = steps.next(); while (!r.done); return r.value; }

export const tiles = [];
for (let f = 0; f < 6; f++) for (let i = 0; i < T; i++) for (let j = 0; j < T; j++) {
  const c = faceDir(f, -1 + (2 * i + 1) / T, -1 + (2 * j + 1) / T), k = faceDir(f, -1 + 2 * i / T, -1 + 2 * j / T);
  tiles.push({ id: tiles.length, f, i, j, c, half: Math.acos(Math.min(1, c[0] * k[0] + c[1] * k[1] + c[2] * k[2])) });
}

// How finely a tile is built: rough tiles (high or steep ground) get NHR/NLR, the rest NH/NL. Decided from a
// coarse look at the tile's heights; only kept once the Earth map has loaded (before that every tile looks flat).
const detail = new Map();
export function tileDetail(t) {
  let d = detail.get(t.id);
  if (d) return d;
  // Steep somewhere: two neighbouring samples (~75 m apart) differ by more than 28 m (mountain flanks, ~57 tiles).
  // Broad domes (the ice caps), coasts and rolling hills stay on the plain grid.
  const S = 16, H = new Float32Array((S + 1) * (S + 1)), p = [0, 0, 0];
  let steep = 0;
  for (let jj = 0; jj <= S; jj++) for (let ii = 0; ii <= S; ii++) {
    faceDir(t.f, -1 + 2 * (t.i + ii / S) / T, -1 + 2 * (t.j + jj / S) / T, p);
    const h = Math.max(-2, heightDir(p[0], p[1], p[2])), k = jj * (S + 1) + ii; H[k] = h;
    if (ii) steep = Math.max(steep, Math.abs(h - H[k - 1]));
    if (jj) steep = Math.max(steep, Math.abs(h - H[k - S - 1]));
  }
  const rough = steep > 28 || sandAt(...geoOfDir(...faceDir(t.f, -1 + 2 * (t.i + 0.5) / T, -1 + 2 * (t.j + 0.5) / T))) > 0.25;   // dunes, too, need the finer grid
  d = rough ? { near: NHR, far: NLR, rough } : { near: NH, far: NL, rough };
  if (earthLoaded()) detail.set(t.id, d);
  return d;
}
export const tileAt = (f, i, j) => tiles[(f * T + i) * T + j];
// The ground worker has looked already (it takes 1 to 3 ms): remember its answer.
export function knowDetail(id, rough) { if (!detail.has(id)) detail.set(id, rough ? { near: NHR, far: NLR, rough } : { near: NH, far: NL, rough }); }

// Mountain tiles with a baked irregular mesh (tileMesh.js) use it instead of a grid, for physics and drawing alike.
let MESHES = new Map();
export const setTileMeshes = m => { MESHES = m; cache.clear(); };
export const isBaked = t => MESHES.has(t.id);
export const packedMesh = id => MESHES.get(id)?.bytes || null, lendMesh = (id, b) => MESHES.get(id)?.lend(b), forgetMeshes = () => { for (const m of MESHES.values()) m.forget(); cache.clear(); };   // (tileMesh.js, Baked)
// The ground of a baked tile, as tileGrid gives it for a grid: positions, directions, heights, plus triangles (idx),
// the border vertices (sides) and the shading bytes (at).
export const tileMesh = (t, far = false) => done(tileMeshSteps(t, far));
export function* tileMeshSteps(t, far = false) {
  const key = t.id * 1000 + (far ? 1 : 2);
  if (cache.has(key)) { const g = cache.get(key); cache.delete(key); cache.set(key, g); return g; }
  const m = MESHES.get(t.id)[far ? 'far' : 'near'], n = m.n, pos = new Float32Array(n * 3), dir = new Float32Array(n * 3), h = new Float32Array(n), d = [0, 0, 0];
  for (let k = 0; k < n; k++) {
    if (k % 48 === 47) yield;
    faceDir(t.f, -1 + 2 * (t.i + m.u(k)) / T, -1 + 2 * (t.j + m.v(k)) / T, d);
    const hh = heightDir(d[0], d[1], d[2]), r = R + hh; h[k] = hh; dir.set(d, 3 * k); pos[3 * k] = d[0] * r; pos[3 * k + 1] = d[1] * r; pos[3 * k + 2] = d[2] * r;
  }
  const g = { mesh: m, n, pos, dir, h, idx: m.idx, sides: m.sides, at: m.at };
  if (!far) known.set(t.id, h);
  cache.set(key, g); if (cache.size > 48) cache.delete(cache.keys().next().value);
  return g;
}
// Height of a baked tile's near mesh at (u, v) in 0..1 of the tile. Corner heights are remembered until the ground changes.
const known = new Map(), _f = [0, 0, 0, 0, 0, 0], _d = [0, 0, 0];
function bakedHeight(t, u, v) {
  const m = MESHES.get(t.id).near; let H = known.get(t.id); if (!H) known.set(t.id, H = new Float32Array(m.n).fill(NaN));
  m.find(u, v, _f); let h = 0;
  for (let k = 0; k < 3; k++) {
    const q = _f[k]; if (H[q] !== H[q]) { faceDir(t.f, -1 + 2 * (t.i + m.u(q)) / T, -1 + 2 * (t.j + m.v(q)) / T, _d); H[q] = heightDir(_d[0], _d[1], _d[2]); }
    h += H[q] * _f[3 + k];
  }
  return h;
}

// Grid of (N+1)² surface points for a tile: world positions, unit directions, heights. The physics and the near
// ground mesh share it; the most recently used grids are kept.
const cache = new Map();
export const clearTileGrids = () => { cache.clear(); known.clear(); };     // after the heights change (decor.js levels town ground)
export const tileGrid = (t, N) => done(tileGridSteps(t, N));
// The near ground of a tile (tileGrid's or tileMesh's), where it is kept, or null: whoever is in no hurry asks here first (physics3d.js).
const nearKey = t => t.id * 1000 + (isBaked(t) ? 2 : tileDetail(t).near);
export const nearGrid = t => (isBaked(t) || detail.has(t.id) ? cache.get(nearKey(t)) : null) || null;
// It changes hands between the ground worker and the game (view/tileWorker.js, terrainView.js): taken out there, put in here. pos may be longer than needed.
export function takeGrid(t) { const k = nearKey(t), g = cache.get(k); cache.delete(k); known.delete(t.id); return g; }
export function putGrid(t, { pos, dir, h, n }) {
  pos = pos.subarray(0, 3 * n); const m = MESHES.get(t.id)?.near; if (m) known.set(t.id, h); const N = m ? 0 : tileDetail(t).near;
  cache.set(nearKey(t), m ? { mesh: m, n, pos, dir, h, idx: m.idx, sides: m.sides, at: m.at } : { N, n: N + 1, pos, dir, h }); if (cache.size > 48) cache.delete(cache.keys().next().value);
}
export function* tileGridSteps(t, N) {
  const key = t.id * 1000 + N;
  if (cache.has(key)) { const g = cache.get(key); cache.delete(key); cache.set(key, g); return g; }
  const n = N + 1, pos = new Float32Array(n * n * 3), dir = new Float32Array(n * n * 3), h = new Float32Array(n * n), d = [0, 0, 0];
  for (let jj = 0; jj < n; jj++) for (let ii = 0; ii < n; ii++) {
    const a = -1 + 2 * (t.i + ii / N) / T, b = -1 + 2 * (t.j + jj / N) / T, k = jj * n + ii;
    faceDir(t.f, a, b, d);
    const hh = heightDir(d[0], d[1], d[2]), r = R + hh;
    h[k] = hh; dir.set(d, 3 * k); pos[3 * k] = d[0] * r; pos[3 * k + 1] = d[1] * r; pos[3 * k + 2] = d[2] * r;
    if (ii === N) yield;
  }
  const g = { N, n, pos, dir, h };
  cache.set(key, g);
  if (cache.size > 48) cache.delete(cache.keys().next().value);
  return g;
}

// Triangle indices, counter-clockwise seen from outside (u × v = outward normal).
export function gridIndex(N) {
  const n = N + 1, idx = new Uint32Array(N * N * 6);
  let o = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * n + i, b = a + 1, c = a + n + 1, d = a + n;   // alternate diagonals, same as the drawn tiles
    if ((i + j) % 2) { idx[o++] = a; idx[o++] = b; idx[o++] = c; idx[o++] = a; idx[o++] = c; idx[o++] = d; }
    else { idx[o++] = a; idx[o++] = b; idx[o++] = d; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
  }
  return idx;
}

// Angle between a unit direction and a tile's centre.
export const tileAngle = (t, x, y, z) => Math.acos(Math.max(-1, Math.min(1, t.c[0] * x + t.c[1] * y + t.c[2] * z)));

// Height of the ground as it is drawn and collided with: the near-detail triangle under a direction.
// heightDir is the smooth truth; between grid points the flat triangles sit up to ~0.5 m above or below it,
// so anything that must lie on the surface (roads, fields, props, trees) uses this instead.
const _g = [0, 0, 0];
// The tile a direction falls in (its cube face and grid cell), without testing every tile.
export function tileOfDir(x, y, z) {
  let f = 0, best = -2;
  for (let k = 0; k < 6; k++) { const n = FACES[k].n, v = n[0] * x + n[1] * y + n[2] * z; if (v > best) { best = v; f = k; } }
  const F = FACES[f], a = Math.atan((F.u[0] * x + F.u[1] * y + F.u[2] * z) / best) * 4 / Math.PI, b = Math.atan((F.v[0] * x + F.v[1] * y + F.v[2] * z) / best) * 4 / Math.PI;
  return tileAt(f, Math.min(T - 1, Math.max(0, Math.floor((a + 1) / 2 * T))), Math.min(T - 1, Math.max(0, Math.floor((b + 1) / 2 * T))));
}
// The same, with the grid's corner heights remembered: for many lookups close together (a town's buildings).
export function meshHeightCache() {
  const memo = new Map(), g = [0, 0, 0];
  return (x, y, z) => {
    let f = 0, best = -2;
    for (let k = 0; k < 6; k++) { const n = FACES[k].n, v = n[0] * x + n[1] * y + n[2] * z; if (v > best) { best = v; f = k; } }
    const F = FACES[f], dot = u => u[0] * x + u[1] * y + u[2] * z;
    const a = Math.atan(dot(F.u) / best) * 4 / Math.PI, b = Math.atan(dot(F.v) / best) * 4 / Math.PI;
    const ti = Math.min(T - 1, Math.max(0, Math.floor((a + 1) / 2 * T))), tj = Math.min(T - 1, Math.max(0, Math.floor((b + 1) / 2 * T)));
    const tl = tileAt(f, ti, tj); if (MESHES.has(tl.id)) return bakedHeight(tl, (a + 1) / 2 * T - ti, (b + 1) / 2 * T - tj);
    const N = tileDetail(tl).near;
    const ga = Math.min(T * N - 1e-6, Math.max(0, (a + 1) / 2 * T * N)), gb = Math.min(T * N - 1e-6, Math.max(0, (b + 1) / 2 * T * N));
    const ia = Math.floor(ga), ib = Math.floor(gb), fx = ga - ia, fy = gb - ib;
    const H = (i, j) => {
      const key = ((N * 6 + f) * 1000 + i) * 1000 + j;
      let h = memo.get(key);
      if (h === undefined) { faceDir(f, -1 + 2 * i / (T * N), -1 + 2 * j / (T * N), g); h = heightDir(g[0], g[1], g[2]); memo.set(key, h); }
      return h;
    };
    const ha = H(ia, ib), hb = H(ia + 1, ib), hc = H(ia + 1, ib + 1), hd = H(ia, ib + 1);
    if (((ia % N) + (ib % N)) % 2) return fx >= fy ? ha + fx * (hb - ha) + fy * (hc - hb) : ha + fx * (hc - hd) + fy * (hd - ha);
    return fx + fy <= 1 ? ha + fx * (hb - ha) + fy * (hd - ha) : hc + (1 - fx) * (hd - hc) + (1 - fy) * (hb - hc);
  };
}
export function meshHeightDir(x, y, z, N) {
  let f = 0, best = -2;
  for (let k = 0; k < 6; k++) { const n = FACES[k].n, v = n[0] * x + n[1] * y + n[2] * z; if (v > best) { best = v; f = k; } }
  const F = FACES[f], dot = u => u[0] * x + u[1] * y + u[2] * z;
  const a = Math.atan(dot(F.u) / best) * 4 / Math.PI, b = Math.atan(dot(F.v) / best) * 4 / Math.PI;
  if (N === undefined) {   // the near grid of the tile it falls in
    const ti = Math.min(T - 1, Math.max(0, Math.floor((a + 1) / 2 * T))), tj = Math.min(T - 1, Math.max(0, Math.floor((b + 1) / 2 * T)));
    const tl = tileAt(f, ti, tj); if (MESHES.has(tl.id)) return bakedHeight(tl, (a + 1) / 2 * T - ti, (b + 1) / 2 * T - tj);
    N = tileDetail(tl).near;
  }
  const ga = Math.min(T * N - 1e-6, Math.max(0, (a + 1) / 2 * T * N)), gb = Math.min(T * N - 1e-6, Math.max(0, (b + 1) / 2 * T * N));
  const ia = Math.floor(ga), ib = Math.floor(gb), fx = ga - ia, fy = gb - ib;
  const H = (i, j) => { faceDir(f, -1 + 2 * i / (T * N), -1 + 2 * j / (T * N), _g); return heightDir(_g[0], _g[1], _g[2]); };
  const ha = H(ia, ib), hb = H(ia + 1, ib), hc = H(ia + 1, ib + 1), hd = H(ia, ib + 1);
  if (((ia % N) + (ib % N)) % 2) return fx >= fy ? ha + fx * (hb - ha) + fy * (hc - hb) : ha + fx * (hc - hd) + fy * (hd - ha);
  return fx + fy <= 1 ? ha + fx * (hb - ha) + fy * (hd - ha) : hc + (1 - fx) * (hd - hc) + (1 - fy) * (hb - hc);
}
