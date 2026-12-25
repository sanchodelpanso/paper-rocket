// Planet surface, drawn: which tiles are shown, near or coarse, their water and their plants. The ground itself is worked out in terrain.js, by the ground workers (crew.js,
// tileWorker.js), or here on the main thread, step by step, where there are none.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tiles, tileAngle, tileDetail, knowDetail, putGrid, done, T } from '../sim/tiles.js';
import { R, groundRGB } from '../sim/planet.js';
import { yardList } from '../sim/yards.js';
import { Bunch, CLUTTER, DRY_KIND, FACETED, FLORA_KEYS, Planter, SMALL, tileGeometry } from './terrain.js';
import { BLOCKS } from './crew.js';
import { unwrap } from './parcel.js';
import { addFarmsteads } from './farmsteads.js';
import { mats, rng, paint, merge, shadeBottom, puffBall, INK } from './toy.js';
import { horizonRadius } from './bend.js';
import { seaMaterial } from './sea.js';
import { LAND_LAYER } from './farShadow.js';
import { farTree } from './farTree.js';
import { Still } from './still.js';
import { reachLook, codeTint, LOD_TREE, LOD_FAR, BLEND, REACH, GONE_UP } from './reach.js';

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
const SHOW = 1700, AHEAD = 2300, DROP = 2700, NOWHERE = 1e9, ALT = GONE_UP[1] + 50;

// Does a material know reach.js, the distances in an instance's tint?
const knows = mat => [mats.prop, mats.propFacet, mats.propDry, mats.propLeaf].includes(mat);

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

// In the wide shadow map (farShadow.js) a tree is only its crown, a lump of 20 triangles: [middle, half width, half height] in m.
const LUMP = new THREE.IcosahedronGeometry(1, 0);
function crownOf(geo) {
  geo.computeBoundingBox(); const p = geo.attributes.position, H = geo.boundingBox.max.y, rad = new Float32Array(24); let lo = 0;
  for (let i = 0; i < p.count; i++) { const b = Math.min(23, Math.max(0, Math.floor(p.getY(i) / H * 24))); rad[b] = Math.max(rad[b], Math.hypot(p.getX(i), p.getZ(i))); }
  const w = Math.max(...rad); while (lo < 23 && rad[lo] < w * 0.45) lo++;
  return [(lo / 24 + 1) * H / 2, w * 0.78, (1 - lo / 24) * H / 2 * 0.82];   // a little smaller than the crown, so its sunny side is not in its own shadow
}

export class Terrain {
  // crew: the ground workers (crew.js), or null; farms: what they have worked out for the farms (farmsteads.js), or null
  constructor(scene, decor, models = {}, crew = null, farms = null) {
    this.decor = decor; this.crew = crew; this.land = new Still(); scene.add(this.land);   // all tiles, their water and what stands on them
    this.farms = addFarmsteads(scene, decor, models, farms);   // before the trees: they keep off the yards
    const fb = fallbackTreeGeos();
    this.flora = {};
    for (const k of FLORA_KEYS) {
      if (k === 'tree_lenga_red') { this.flora[k] = this.flora.tree_lenga; continue; }
      if (k === 'tree_shrub' || k === 'tree_maple' && !models[k]) { this.flora[k] = this.flora[k === 'tree_shrub' ? 'tree_bush_rock' : 'tree_oak']; continue; }
      if (models[k]) {
        this.flora[k] = { geo: models[k].geo, mat: DRY_KIND.test(k) ? mats.propDry : FACETED.has(k) ? mats.propFacet : models[k].mat === mats.prop ? mats.propLeaf : models[k].mat, lo: models[k].lo, far: farTree(models[k].lo, k), crown: crownOf(models[k].geo) };
      } else {
        const g = k.includes('pine') ? fb.pine : k === 'tree_bush_rock' ? fb.bush : fb.round;
        this.flora[k] = { geo: g, mat: mats.toyFlat };
      }
      if (decor.kinds[k]) decor.kinds[k].far = this.flora[k].far;   // the trees of the towns
    }
    const facts = Object.fromEntries(FLORA_KEYS.map(k => { const f = this.flora[k]; return [k, { lo: !!f.lo, far: !!f.far, code: knows(f.mat), crown: f.crown || null }]; }));
    this.planter = new Planter(facts, decor.clears);
    // Every tile's coarse ground, seen from afar. Those on the other side of the Earth are made in the first seconds of the game, a little in every picture (`rest`), or at once when they come in sight.
    // Coarse water: merged in blocks of 4×4 tiles (at most 24 draw calls), hidden past the horizon like the tiles. Near tiles draw finer water just above it.
    this.items = tiles.map(t => ({ t, lo: null, sea: null, block: null, low: null, hi: null, hiW: null, forest: null, steps: null, asked: false, got: null, seen: false, off: NOWHERE }));
    this.middles = new Float64Array(tiles.length * 5); tiles.forEach((t, i) => this.middles.set([...t.c, Math.cos(t.half), Math.sin(t.half)], 5 * i)); this.close = [];
    this.seaBlocks = BLOCKS.map(b => { const its = b.ids.map(id => this.items[id]), B = { mesh: null, its, left: its.length, t: { c: b.c, half: b.half } }; its.forEach(it => { it.block = B; }); return B; });
    this.missing = this.items.slice();
    if (this.manned) { crew.know({ yards: yardList(), clears: decor.clears.list(), flora: facts }); } else this.start();
  }
  get manned() { return !!this.crew && !this.crew.off; }
  // Without workers: the coarse tiles in sight from home, at once.
  start() { for (const it of this.missing) if (tileAngle(it.t, 0, 1, 0) - it.t.half < 1.3) done(it.low || this.coarse(it)); this.missing = this.missing.filter(it => !it.lo); }
  // Is all the coarse ground there that can be seen from home? The game waits for this before its first picture.
  async ready() { if (!this.manned) return; const seen = BLOCKS.filter(b => tileAngle(b, 0, 1, 0) - b.half < 1.3); await this.crew.until(() => seen.every(b => !this.crew.left.has(b.n))); this.receive(1e9); if (this.crew.off) this.start(); }
  *coarse(it) {
    const g = yield* tileGeometry(it.t, tileDetail(it.t).far, 0, true), B = it.block; this.lay(it, g);
    if (g.userData.water) it.sea = this.sheet(g.userData.water); g.userData.water = null;   // a sheet of its own until its block is complete
    if (--B.left) return; const own = B.its.filter(o => o.sea); if (!own.length) return;
    B.mesh = this.sheet(mergeGeometries(own.map(o => o.sea.geometry))); for (const o of own) { this.land.remove(o.sea); o.sea.geometry.dispose(); o.sea = null; }
  }
  // What the workers have sent: coarse blocks go into the world as they are, near tiles wait for `build`. ms: how long this may take.
  receive(ms) {
    const box = this.crew.inbox; if (!box.length) return; const t0 = performance.now();
    while (box.length && performance.now() - t0 < ms) {
      const d = box.shift(); if (d.id !== undefined) { const it = this.items[d.id]; it.asked = false; knowDetail(d.id, d.rough); it.got = d; putGrid(it.t, { pos: d.ground.at[0][1], ...d.grid }); continue; }
      d.ids.forEach((id, i) => { const it = this.items[id]; knowDetail(id, d.rough[i]); if (!it.lo) this.lay(it, unwrap(d.made[i])); }); const B = this.seaBlocks[d.block]; B.left = 0; if (d.sea && !B.mesh) B.mesh = this.sheet(unwrap(d.sea));
      this.missing = this.missing.filter(it => !it.lo);
    }
  }
  lay(it, g) { const lo = it.lo = new THREE.Mesh(g, mats.ground); lo.receiveShadow = true; lo.visible = false; lo.layers.enable(LAND_LAYER); this.land.add(lo); it.low = null; }
  sheet(w) { const m = new THREE.Mesh(w, SEA ||= seaMaterial()); m.receiveShadow = true; m.visible = false; this.land.add(m); return m; }
  // The coarse tiles still missing: whatever is in sight now, and 3 ms of the others, the nearest first.
  rest(far, horizon, jumped) {
    if (this.manned) { if (jumped) { const e = reachLook.uEye.value, l = e.length(); this.crew.coarse([e.x / l, e.y / l, e.z / l]); } return; }   // the workers send them; after a jump, those in sight from there first
    let next = null, d = 1e9; for (const it of this.missing) { const a = far(it); if (a < horizon * R) done(it.low ||= this.coarse(it)); else if (a < d) { d = a; next = it; } }
    if (next) { const t0 = performance.now(); next.low ||= this.coarse(next); while (!next.low?.next().done && performance.now() - t0 < 3); }
    this.missing = this.missing.filter(it => !it.lo);
  }

  // Repaint every tile with the current palette (the look panel calls this after a colour change).
  recolor() {
    for (const it of this.items) { if (it.lo) recolor(it.lo.geometry); if (it.hi) recolor(it.hi.geometry); }
  }

  // Everything that stands on a tile, step by step: what grows there (`grown`, from the planter or a worker), the houses and all the rest of the decor, the streets.
  *dress(t, { bunches, crowns }) {
    const group = new THREE.Group(), own = this.decor.byTile.get(t.id) || {}; group.userData.lods = [];
    for (const B of bunches) {
      const kind = B.name, f = this.flora[kind], few = CLUTTER[kind], stone = DRY_KIND.test(kind); yield;
      this.meshes(group, B, [f.geo, f.lo, f.lo && f.far], f.mat, (im, k) => {
        im.castShadow = k === 'hi' && (few && !f.lo ? kind.startsWith('tree_rock') || ['tree_boulders', 'tree_scrub', 'tree_saguaro'].includes(kind) : kind !== 'tree_bush_rock' && kind !== 'tree_cactus');   // the light ones stand past the sun's ±80 m shadow box
        if (stone && !SMALL.has(kind)) im.layers.enable(LAND_LAYER);   // boulders and cacti cast in the wide shadow map as they are
      });
    }
    yield;
    if (crowns) {   // the crowns as lumps, seen by the wide shadow map only
      const m = crowns.m, n = m.length / 16, im = new THREE.InstancedMesh(LUMP, mats.toyFlat, 0), ball = new THREE.Sphere(), v = new THREE.Vector3(), box = new THREE.Box3(); im.instanceMatrix = new THREE.InstancedBufferAttribute(m, 16); im.count = n;
      for (let i = 0; i < n; i++) box.expandByPoint(v.fromArray(m, 16 * i + 12)); box.getCenter(ball.center); ball.radius = box.max.distanceTo(ball.center) + crowns.wide; im.boundingSphere = ball; im.layers.set(LAND_LAYER); group.add(im);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), col = new THREE.Color();
    for (const [name, list] of Object.entries(own)) {
      const k = this.decor.kinds[name]; if (!k) continue; yield;
      // Buildings and town trees have a light version; things marked `cull` (crop rows, lamps, fences) end at LOD_NEAR.
      const tree = name.startsWith('tree_'), casts = !['fence', 'hay'].includes(name) && !name.startsWith('crop_');
      const V = new Bunch(name, list.length, knows(k.mat), tree && k.lo ? LOD_TREE : k.lo || k.cull ? LOD_NEAR : REACH, k.lo && k.far ? LOD_FAR : 0, k.cull && !k.lo ? LOD_NEAR : REACH);
      for (let i = 0; i < list.length; i++) {
        const o = list[i]; if (i % 200 === 199) yield;
        q.setFromUnitVectors(Y, o.d); qy.setFromAxisAngle(Y, o.yaw); q.multiply(qy); p.copy(o.d).multiplyScalar(R + o.h);
        V.set(i, m4.compose(p, q, o.scale), p.x, p.y, p.z, col.set(o.color || '#ffffff'));
      }
      this.meshes(group, V.end(), [k.geo, k.lo, k.lo && k.far], k.mat, (im, w) => { im.castShadow = casts && w === 'hi'; if (casts && w !== 'far') im.layers.enable(LAND_LAYER); });
    }
    yield;
    const streets = this.decor.towns && (yield* this.decor.towns.mesh(t.id));   // town streets and squares (towns.js)
    if (streets) group.add(streets);
    return group;
  }
  // The meshes of one bunch (terrain.js): its full model, the light one and the farthest one.
  meshes(group, L, models, mat, tune) {
    const { n, big, ball: b } = L, ball = new THREE.Sphere(new THREE.Vector3(b[0], b[1], b[2]), b[3]); models[0].boundingSphere || models[0].computeBoundingSphere(); ball.radius += (models[0].boundingSphere.radius + models[0].boundingSphere.center.length()) * big * 1.3;
    ['hi', 'lo', 'far'].forEach((k, i) => { if (!models[i]) { L[k] = null; return; }
      const im = L[k] = new THREE.InstancedMesh(models[i], mat, 0); im.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(16 * n), 16); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * n), 3); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      im.visible = false; im.receiveShadow = true; im.boundingSphere = ball.clone(); tune(im, k); group.add(im); });
    group.userData.lods.push(L);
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
  // For most tiles one comparison is enough (does its middle lie inside the circle that can be seen?). How far off its edge is gets worked out only for the few close by: `off`, in metres (NOWHERE: farther than DROP), and the list `close`.
  update(cam) {
    const r = cam.length(), ux = cam.x / r, uy = cam.y / r, uz = cam.z / r, alt = Math.max(2, r - R), { land, items, close, middles: M } = this;
    const look = horizonRadius(alt), horizon = Math.acos(look / (look + alt)) + 0.14, ch = Math.cos(horizon), sh = Math.sin(horizon), cd = Math.cos(DROP / R), sd = Math.sin(DROP / R);
    reachLook.uEye.value.copy(cam);
    const far = it => (tileAngle(it.t, ux, uy, uz) - it.t.half) * R;   // metres to its edge
    const jumped = !(this.was?.distanceToSquared(cam) < 90000); if (this.manned) this.receive(3); if (this.missing.length) this.rest(far, horizon, jumped);
    for (const b of this.seaBlocks) if (b.mesh) land.show(b.mesh, tileAngle(b.t, ux, uy, uz) - b.t.half < horizon);
    close.length = 0;
    for (let i = 0, k = 0; i < items.length; i++, k += 5) {
      const it = items[i], dot = M[k] * ux + M[k + 1] * uy + M[k + 2] * uz, c = M[k + 3], s = M[k + 4]; it.seen = dot > ch * c - sh * s;
      if (dot > cd * c - sd * s) { it.off = far(it); close.push(it); } else it.off = NOWHERE;
    }
    this.build(alt, jumped); (this.was ||= new THREE.Vector3()).copy(cam);
    let sorts = 2;
    for (const it of items) {
      const a = it.off, visible = it.seen, useHi = !!it.hi && visible && a < SHOW && alt < ALT;
      if (it.lo) land.show(it.lo, visible && !useHi); if (it.sea) land.show(it.sea, visible); if (a === NOWHERE && it.got) it.got = it.steps = null;
      if (!it.hi) continue;
      if (a === NOWHERE) {    // free far detail
        land.remove(it.hi, it.forest); it.hi.geometry.dispose();
        if (it.hiW) { land.remove(it.hiW); it.hiW.geometry.dispose(); }
        it.forest.children.forEach(m => m.dispose?.()); it.hi = null; it.hiW = null; it.forest = null; continue;
      }
      land.show(it.hi, useHi); land.show(it.forest, useHi); if (it.hiW) land.show(it.hiW, useHi);
      if (useHi && it.forest.userData.lods.length) {
        // Sorted again when the camera has moved a good part of the room it was sorted for: two tiles a picture, unless it is high time.
        const U = it.forest.userData, moved = U.lodAt ? U.lodAt.distanceTo(cam) : 1e9, room = a > 900 ? 170 : 60;
        if (!(moved < U.room - 6) || room < U.room || (moved > U.room - 18 && sorts > 0)) { sorts--; this.relod(it.forest, cam, room); }
      }
    }
    land.sort();
  }

  // Works on the tiles that will be needed. How long in one picture depends on how soon the next one is needed: 2.5 ms for one that is still far off, all it
  // takes for the ground right below, and after a jump (a new flight, the free camera) a good part of each of the first pictures.
  build(alt, jumped) {
    if (jumped) this.rush = 12; else if (this.rush) this.rush--;
    const sink = this.high - alt; this.high = alt; if (alt > ALT + (jumped || !(sink > 0) ? 250 : Math.min(8000, 250 + sink * 500))) return;   // falling out of space: about 8 s ahead
    if (this.manned) return this.order();
    for (let t0 = performance.now(), spent = 0; ;) {
      let it = null, d = AHEAD; for (const o of this.close) if (!o.hi && o.off < d) { d = o.off; it = o; }
      if (!it) return;
      const ms = alt > ALT ? 7 : d < 150 ? Infinity : this.rush ? 45 : d < 700 ? 14 : d < SHOW ? 9 : d < SHOW + 250 ? 5 : 2.5; if (spent > ms) return;
      it.steps ||= this.tile(it.t); let s;
      do { s = it.steps.next(); spent = performance.now() - t0; } while (!s.done && spent < ms);
      if (!s.done) return;
      it.steps = null; this.raise(it, s.value.ground, s.value.forest);
    }
  }
  raise(it, ground, forest) {
    it.hi = new THREE.Mesh(ground, mats.ground); it.hi.receiveShadow = true; it.hi.layers.enable(LAND_LAYER); it.hiW = waterMesh(ground, this.land);
    it.forest = forest; it.hi.visible = it.forest.visible = false; this.land.add(it.hi, it.forest);
  }
  *tile(t) { const ground = yield* tileGeometry(t, tileDetail(t).near, 0.12); yield; return { ground, forest: yield* this.dress(t, yield* this.planter.plants(t)) }; }
  // With workers: ask for the tiles wanted most, and put up what has come, the nearest first, a little in every picture.
  order() {
    this.crew.watch();
    const near = this.close.filter(it => !it.hi && it.off < AHEAD).sort((a, b) => a.off - b.off);
    for (const it of near) { if (!this.crew.free) break; if (!it.asked && !it.got) { it.asked = true; this.crew.near(it.t.id); } }
    const t0 = performance.now(); let spent = 0;
    for (const it of near) {
      if (!it.got) continue; const d = it.off, ms = d < 150 ? 8 : this.rush ? 12 : d < SHOW ? 4 : 2; if (spent > ms) return;
      it.steps ||= this.dress(it.t, it.got.plants); let s; do { s = it.steps.next(); spent = performance.now() - t0; } while (!s.done && spent < ms); if (!s.done) return;
      const g = unwrap(it.got.ground); g.userData.water = unwrap(it.got.water); it.got = it.steps = null; this.raise(it, g, s.value);
    }
  }
  // Is the ground round the camera there, as it will be seen?
  settled(m = 700) { const c = this.was; if (!c) return false; const l = c.length(), x = c.x / l, y = c.y / l, z = c.z / l; return l - R > ALT || !this.items.some(it => !it.hi && (tileAngle(it.t, x, y, z) - it.t.half) * R < m); }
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
