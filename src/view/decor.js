// What makes the planet feel lived in. Still things (the towns and highways of sim/settlements.js, farmsteads, the
// Antarctic base, lighthouses, icebergs, hay bales, turbine towers) are listed per ground tile
// and drawn by terrain.js with that tile. Moving things (balloons, ships, birds, turbine rotors) are animated here.
// All of it is scenery: none of it has physics.
import * as THREE from 'three';
import { R, WATER, ROADS, dirOf, dirOfGeo, heightDir, geoOfDir, inlandDir, setTownFlats } from '../sim/planet.js';
import { meshHeightDir, tileOfDir, clearTileGrids } from '../sim/tiles.js';
import { rng, prep, paint, merge, slab, mats, puffBall, shadeBottom } from './toy.js';
import { barn, fieldRoom } from './world3d.js';
import { planSettlements, blockedAt } from '../sim/settlements.js';
import { LAUNCH } from '../sim/launchSite.js';
import { laneCircles } from '../sim/airstrips.js';
import { Towns, catalogOf } from './towns.js';
import { FarTowns } from './farTowns.js';
import { addPlaces } from './places.js';
import { clearMap } from './parcel.js';
import { boxesOf, unload } from './lot.js';
import { addCitySets } from './citySets.js';
import { addPaving } from './placePaving.js';

const Y = new THREE.Vector3(0, 1, 0), V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
const hAt = d => heightDir(d.x, d.y, d.z), drawn = d => meshHeightDir(d.x, d.y, d.z);

// Step `east` and `north` metres over the surface from a unit direction.
function step(d, east, north) {
  const [lat, lon] = geoOfDir(d.x, d.y, d.z), deg = 180 / Math.PI / R;
  return V3(dirOfGeo(lat + north * deg, lon + east * deg / Math.max(0.2, Math.cos(lat * Math.PI / 180))));
}
const geo = (lat, lon) => V3(dirOfGeo(lat, lon));
const home = (s, w) => V3(dirOf(s, w));
// The nearest point to `d` that is land (or deep enough sea), searching outwards in rings.
function seek(d, land, min = 0.3) {
  for (let r = 0; r < 420; r += 12) for (let a = 0; a < 6.28; a += r ? 12 / r : 7) {
    const p = step(d, Math.cos(a) * r, Math.sin(a) * r), h = hAt(p);
    if (land ? h > WATER + min && h < 55 && !dryNot(p, 6) : h < WATER - 3) return p;
  }
  return null;
}
// In a lake or river, or closer than `gap` metres to its edge.
const dryNot = (d, gap) => { const iw = inlandDir(d.x, d.y, d.z); return !!iw && iw.d < gap; };
// Scenery must stay off the home strip, its approach and climb-out, the launch pad, and out of the hoops.
const blocked = (d, height, radius, own) => blockedAt([d.x, d.y, d.z], height, radius, own);

// Fallback block if any city GLB is missing.
function blockGeo() {
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const roof = n.getY(i) > 0.5, k = roof ? 0.42 : 1;
    col.set([k, k, k], 3 * i);
    if (roof) uv.setXY(i, 0.01, 0.01);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function windowsFallback() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#f1e7d6'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#6fb4dd';
  for (let x = 8; x < 128; x += 32) for (let y = 8; y < 128; y += 32) g.fillRect(x, y, 16, 18);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function turbineTower() {
  return merge([prep(new THREE.CylinderGeometry(0.45, 0.9, 20, 8).translate(0, 10, 0), '#f4f6f8'), prep(new THREE.BoxGeometry(2.4, 1.1, 1.1).translate(0.3, 20.3, 0), '#e3e8ec')]);
}
function turbineRotor() {
  const list = [prep(new THREE.SphereGeometry(0.65, 8, 6), '#e2412f')];
  for (let k = 0; k < 3; k++) list.push(slab([new THREE.Vector2(-0.35, 0.4), new THREE.Vector2(0.75, 2.2), new THREE.Vector2(0.12, 9.5), new THREE.Vector2(-0.2, 9.4)], 0.14, '#ffffff', 0.03).rotateZ(k * Math.PI * 2 / 3));
  return merge(list).rotateY(Math.PI / 2);
}
function millTower() {
  return merge([shadeBottom(paint(new THREE.CylinderGeometry(2.4, 3.8, 11, 8).translate(0, 5.5, 0), '#c99e6c', true), 0, 7, 0.7),
    prep(new THREE.ConeGeometry(3.3, 3.6, 8).translate(0, 12.8, 0), '#8a5236'), prep(new THREE.BoxGeometry(1.4, 2.6, 0.3).translate(0, 1.3, 3.55), '#6e4a30'),
    prep(new THREE.BoxGeometry(1.1, 1.1, 0.3).rotateY(Math.PI / 2).translate(3.05, 6, 0), '#6e4a30')]);
}
function millRotor() {
  const list = [prep(new THREE.CylinderGeometry(0.6, 0.6, 1, 8).rotateX(Math.PI / 2), '#6e4a30')];
  for (let k = 0; k < 4; k++) {
    const sail = [prep(new THREE.BoxGeometry(0.28, 8.6, 0.2).translate(0, 4.6, 0), '#7d5434'), prep(new THREE.BoxGeometry(0.14, 6, 0.12).translate(1.7, 5.6, 0), '#b98d5c')];
    for (let y = 2.8; y < 9; y += 1.2) sail.push(prep(new THREE.BoxGeometry(1.8, 0.14, 0.12).translate(0.85, y, 0), '#e8d5ac'));
    list.push(...sail.map(g => g.rotateZ(k * Math.PI / 2)));
  }
  return merge(list).rotateY(Math.PI / 2);
}
// One length of rail fence, 5 m along x.
function fenceGeo() {
  return merge([...[-2.5, 0].map(x => prep(new THREE.BoxGeometry(0.28, 1.5, 0.28).translate(x, 0.75, 0), '#9b7248')),
    ...[0.75, 1.25].map(y => prep(new THREE.BoxGeometry(5, 0.16, 0.12).translate(0, y, 0), '#b58a5a'))]);
}
function iceberg(r) {
  const g = paint(puffBall(5, 5, r, { detail: 0, squashY: 1.15, spread: 0.9 }), '#f2f9ff', true);
  return shadeBottom(g, -4, 4, 0.72);
}
function hayBale() {
  return merge([prep(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 10).rotateZ(Math.PI / 2).translate(0, 1.45, 0), '#e8c257'),
    ...[-1.21, 1.21].map(x => prep(new THREE.CircleGeometry(0.9, 10).rotateY(Math.sign(x) * Math.PI / 2).translate(x, 1.45, 0), '#c99c34'))]);
}

// Small street things: not drawn past the near-detail distance (terrain.js LOD_NEAR), like the crop rows.
const SMALL = new Set(['fence', 'lamp', 'bench', 'market_stall']);

// settled: the towns and highways from the worker (sim/settle.js), or null to plan them here (a second or two).
// crew: the workers (crew.js), or null. They work out where the models of the hand-built places stand while the towns go in here.
export async function buildDecor(scene, models, facade, settled = null, crew = null) {
  const r = rng(903);
  const toyMat = mats.toyFlat;
  const windows = facade || windowsFallback();
  const kinds = {
    block: { geo: blockGeo(), mat: new THREE.MeshLambertMaterial({ map: windows, vertexColors: true, emissive: '#ffffff', emissiveMap: windows, emissiveIntensity: 0.12 }) },
    turbine: { geo: turbineTower(), mat: toyMat },
    ice: { geo: iceberg(rng(12)), mat: toyMat },
    hay: { geo: hayBale(), mat: toyMat },
    mill: { geo: millTower(), mat: toyMat },
    barn: { geo: merge(barn()), mat: toyMat },
    fence: { geo: fenceGeo(), mat: toyMat },
  };
  for (const [name, m] of Object.entries(models)) {
    if (name === 'biplane' || name.endsWith('_rotor') || name.endsWith('_wheel')) continue;   // trees too: towns plant them in yards
    kinds[name] = { geo: m.geo, mat: m.mat, lo: m.lo, cull: name.startsWith('crop_') || SMALL.has(name) };
  }

  // The ground under the towns first (planet.js townFlat), so everything below stands on the levelled ground.
  const t0 = performance.now(), here = !settled;
  settled ||= planSettlements({ catalog: catalogOf(kinds) });
  setTownFlats(settled.flats); clearTileGrids(); crew?.flats(settled.flats); const placed = crew?.share('places', { boxes: boxesOf(kinds) });

  const byTile = new Map(), clears = clearMap(), rotors = [];
  const tileOf = d => tileOfDir(d.x, d.y, d.z).id, lay = (id, kind, thing) => { let on = byTile.get(id); if (!on) byTile.set(id, on = {}); (on[kind] ||= []).push(thing); };
  // Put one still thing on the ground (or at sea level with o.sea). Returns false when the spot is not allowed.
  function put(kind, d, o = {}) {
    const k = kinds[kind]; if (!k || !d) return false;
    const sc = o.scale || 1, scale = o.size ? new THREE.Vector3(...o.size) : new THREE.Vector3(sc, sc, sc);
    k.geo.boundingBox || k.geo.computeBoundingBox();
    const bb = k.geo.boundingBox, height = bb.max.y * scale.y, radius = Math.max(bb.max.x, bb.max.z) * scale.x;
    const h = o.sea ? WATER : (o.ground ?? hAt(d));      // o.ground: the caller knows the height (towns, on levelled ground)
    if (!o.sea && (h < WATER + 0.4 || h > 70)) return false;
    if (o.sea && hAt(d) > WATER - 2) return false;
    if (!o.sea && dryNot(d, radius + 2)) return false;   // not in a lake or river, nor on its bank
    if (blocked(d, height, radius, o.town && 'town') || (!o.town && !o.sea && onTown(d, radius))) return false;
    const id = tileOf(d);
    if (!byTile.has(id)) byTile.set(id, {});
    (byTile.get(id)[kind] ||= []).push({ d, h: (o.sea ? h : (o.ground ?? drawn(d))) - (o.sink ?? 0.35), scale, yaw: o.yaw ?? r() * 6.28, color: o.color });
    if (!o.sea) clears.add(d, radius + 3.5, o.town);
    return true;
  }
  // Is a thing of this radius on a town street or in a town building?
  function onTown(d, radius) {
    for (let k = 0; k < 9; k++) { const a = k * 0.785, p = k ? step(d, Math.cos(a) * radius, Math.sin(a) * radius) : d; if (clears.has([p.x, p.y, p.z], true)) return true; }
    return false;
  }
  const scatter = (c, radius) => step(c, (r() - 0.5) * 2 * radius, (r() - 0.5) * 2 * radius);

  // Towns, villages and highways, planned by sim/settlements.js (towns by townplan.js, on streets after ProbableTrain's
  // MapGenerator): streets, blocks, a square with its landmark slots, houses facing the streets, fences, yard trees and
  // lamps. They go in first; the scenery below keeps off their streets and buildings.
  const towns = new Towns(), keepOff = (d, rad) => clears.add(d, rad, true);
  towns.addHighways(settled.highways, tileOf);               // first: the towns ask it where the bridges are
  for (const plan of settled.plans) towns.add(plan, (kind, d, o) => put(kind, d, { ...o, town: true }), tileOf, keepOff);
  for (const h of settled.highways) for (const p of h.pts) keepOff(V3(p), h.w / 2 + 1.5);
  for (const l of ROADS) for (let i = 1; i < l.length; i++) {   // the farm tracks (drawn by world3d.js)
    const [s0, w0] = l[i - 1], [s1, w1] = l[i], n = Math.ceil(Math.hypot(s1 - s0, w1 - w0) / 6);
    for (let k = 0; k <= n; k++) keepOff(home(s0 + (s1 - s0) * k / n, w0 + (w1 - w0) * k / n), 4);
  }
  const WHEELS = { windpump: ['windpump_wheel', [1.0, 10.1, 0], 1.6], turbine: ['turbine_rotor', [1.8, 20.3, 0], 1.4], mill: ['mill_rotor', [3.9, 10.6, 0], 0.6], ferris: ['ferris_wheel', [0, 18.6, 0], 0.12], nl_mill: ['nl_mill_rotor', [5.4, 19.6, 0], 0.5], vie_giant: ['vie_giant_wheel', [0, 27, 0], 0.05], man_mill: ['man_mill_rotor', [4.6, 9.4, 0], 0.4], ukr_mill: ['ukr_mill_rotor', [2.9, 8.6, 0], 0.4] };
  const turning = (kind, t) => {
    const w = WHEELS[kind], m = w && models[w[0]]; if (!m) return; const holder = new THREE.Group(), rotor = new THREE.Mesh(m.geo, m.mat), k = Math.abs(Math.sin(t.d.x * 9871 + t.d.z * 5437));
    holder.position.copy(t.d).multiplyScalar(R + t.h); holder.quaternion.setFromUnitVectors(Y, t.d).multiply(new THREE.Quaternion().setFromAxisAngle(Y, t.yaw)); holder.scale.copy(t.scale);
    rotor.position.set(...w[1]); rotor.rotation.x = k * 6; rotor.castShadow = true; holder.add(rotor); scene.add(holder); rotors.push({ holder, rotor, rate: w[2] * (0.8 + 0.4 * k) });
  };
  const put1 = { lay: (id, kind, t) => { lay(id, kind, t); turning(kind, t); }, clears }, lots = await placed;   // the places built by hand
  if (lots) { const missing = new Set(lots.flatMap(l => l.missing)); lots.flatMap(l => l.lots).sort((a, b) => a[0] - b[0]).forEach(([, lot]) => unload(lot, put1)); if (missing.size) console.warn('Places: no model called', [...missing].join(', ')); } else addPlaces({ kinds, ...put1 });
  const movers = []; addCitySets({ kinds, byTile, clears, models, plans: settled.plans, addMover: (obj, at, run, range) => movers.push({ obj, at, run, range }) });   // before the scenery below, which keeps off it
  addPaving({ clears, addMover: (obj, at, run, range) => movers.push({ obj, at, run, range }) });   // quay walls, pavements and squares of the places
  for (let s = 316; s <= 480; s += 12) clears.add(home(s, 0), 23, true);   // the way out over the beach, where the poles of Match Day stand
  clears.add(V3(LAUNCH.dir), LAUNCH.clear);   // no trees round the launch pad
  for (const [d, r] of laneCircles()) clears.add(V3(d), r);   // … nor on the jet journey's landing strips and under the way down to them
  const net = { highways: settled.highways, parts: { ...settled.parts, here, began: Math.round(t0), place: Math.round(performance.now() - t0) } };

  const bergs = (c, n, spread) => { for (let i = 0; i < n; i++) put('ice', scatter(c, spread), { sea: true, scale: 0.6 + r() * r() * 2.4, sink: 1.5 }); };
  function turbines(c, n) {
    if (!c) return;
    for (let i = 0, made = 0; i < n * 4 && made < n; i++) {
      const p = scatter(c, 60);
      if (!put('turbine', p, { yaw: 0 })) continue;
      made++;
      const rotor = models.turbine_rotor ? new THREE.Mesh(models.turbine_rotor.geo, models.turbine_rotor.mat) : new THREE.Mesh(kinds.rotorGeo ||= turbineRotor(), mats.toy);
      const holder = new THREE.Group(); holder.position.copy(p).multiplyScalar(R + drawn(p) - 0.35);
      holder.quaternion.setFromUnitVectors(Y, p);
      rotor.position.set(1.8, 20.3, 0); rotor.rotation.x = r() * 6; rotor.castShadow = true; holder.add(rotor); scene.add(holder);
      rotors.push({ holder, rotor, rate: 1.1 + r() * 0.7 });
    }
  }

  // Around the home field: wooden windmills, red barns and fenced fields. The spots are only wishes: each goes to the
  // nearest place with room (`radius` metres clear of streets, houses, water and the strip).
  const taken = p => clears.has(p, true);
  const roomNear = (s, w, radius) => {
    for (let q = 0; q < 160; q += 12) for (let a = 0; a < 6.28; a += q ? 12 / q : 7) {
      const p = home(s + Math.cos(a) * q, w + Math.sin(a) * q), h = hAt(p);
      if (h < WATER + 1.2 || h > 60 || dryNot(p, radius + 2) || blocked(p, 12, radius) || onTown(p, radius) || onTown(p, radius / 2)) continue;
      if ([0, 1, 2, 3, 4, 5, 6, 7].every(k => hAt(step(p, Math.cos(k * 0.785) * radius, Math.sin(k * 0.785) * radius)) > WATER + 0.6)) return [s + Math.cos(a) * q, w + Math.sin(a) * q];
    }
    return null;
  };
  const mill = (c) => {
    if (!c || !put('mill', c, { yaw: 0 })) return;
    const holder = new THREE.Group(), rotor = models.mill_rotor ? new THREE.Mesh(models.mill_rotor.geo, models.mill_rotor.mat) : new THREE.Mesh(kinds.millRotorGeo ||= millRotor(), mats.toy);
    holder.position.copy(c).multiplyScalar(R + drawn(c) - 0.35); holder.quaternion.setFromUnitVectors(Y, c);
    rotor.position.set(3.9, 10.6, 0); rotor.castShadow = true; holder.add(rotor); scene.add(holder);
    rotors.push({ holder, rotor, rate: 0.5 + r() * 0.3 });
  };
  for (const [s, w] of [[190, 95], [-260, 70], [520, -70], [760, 150], [-520, 230], [40, 300]]) { const q = roomNear(s, w, 7); if (q) mill(home(...q)); }
  // Farmsteads: a barn with the farmhouse, a silo and a windpump around it (the old code barn alone if the models are missing).
  const pumpWheel = (d, yaw) => {
    if (!models.windpump_wheel) return;
    const holder = new THREE.Group(), wheel = new THREE.Mesh(models.windpump_wheel.geo, models.windpump_wheel.mat);
    holder.position.copy(d).multiplyScalar(R + drawn(d) - 0.35); holder.quaternion.setFromUnitVectors(Y, d).multiply(new THREE.Quaternion().setFromAxisAngle(Y, yaw));
    wheel.position.set(1.0, 10.1, 0); wheel.castShadow = true; holder.add(wheel); scene.add(holder);
    rotors.push({ holder, rotor: wheel, rate: 1.4 + r() * 0.6 });
  };
  const farmstead = (s, w, yaw) => {
    put('barn', home(s, w), { yaw, scale: 0.9 });
    const at = (a, b) => { const c = Math.cos(yaw), sn = Math.sin(yaw); return home(s + a * c - b * sn, w + a * sn + b * c); };
    put('farmhouse', at(-6, 22), { yaw: yaw + Math.PI, scale: 0.9 });
    put('silo', at(13, -4), { yaw, scale: 0.9 });
    const pp = at(-14, -12), py = r() * 6.28;
    if (put('windpump', pp, { yaw: py })) pumpWheel(pp, py);
  };
  for (const [s, w, yaw] of [[205, 118, 1.6], [350, -60, 0.2], [-200, 140, 2.1], [640, 90, 1.2], [-420, -110, 0.8], [110, -300, 2.6]]) { const q = roomNear(s, w, 24); if (q) farmstead(...q, yaw); }
  // A fence piece from (s0,w0) to (s1,w1), in 5 m lengths.
  const fence = (s0, w0, s1, w1) => {
    const len = Math.hypot(s1 - s0, w1 - w0), n = Math.max(1, Math.round(len / 5));
    for (let i = 0; i < n; i++) {
      const s = s0 + (s1 - s0) * (i + 0.5) / n, w = w0 + (w1 - w0) * (i + 0.5) / n, d = home(s, w), ahead = home(s + (s1 - s0) / len, w + (w1 - w0) / len).sub(d);
      const local = ahead.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d).invert());
      put('fence', d, { yaw: Math.atan2(-local.z, local.x), sink: 0.1 });
    }
  };
  for (const [s0, s1, w0, w1] of [[70, 165, 125, 262], [-130, -30, 115, 190], [340, 420, 150, 225], [430, 520, 34, 100], [-430, -330, -70, 10]]) {
    if (!fieldRoom(s0, s1, w0, w1, taken)) continue;
    fence(s0, w0, s1, w0); fence(s1, w0, s1, w1); fence(s1, w1, s0, w1); fence(s0, w1, s0, w0);
  }
  ROADS.forEach((road, k) => {
    for (let i = 0; i + 1 < road.length; i++) {
      if ((i + k * 3) % 9 > 4) continue;
      const [a1, b1] = road[i], [a2, b2] = road[i + 1], len = Math.hypot(a2 - a1, b2 - b1) || 1, ns = -(b2 - b1) / len * 5.5, nw = (a2 - a1) / len * 5.5;
      fence(a1 + ns, b1 + nw, a2 + ns, b2 + nw);
    }
  });
  // Crop rows in two of the painted fields by the strip (world3d.js fields()): corn and sunflowers, in 12 m patches.
  const cropField = (kind, s0, s1, w0, w1) => {
    if (!kinds[kind] || !fieldRoom(s0, s1, w0, w1, taken)) return;
    for (let s = s0 + 6; s <= s1 - 6; s += 12) for (let w = w0 + 6; w <= w1 - 6; w += 12) {
      const d = home(s, w), local = home(s + 1, w).sub(d).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d).invert());
      put(kind, d, { yaw: Math.atan2(-local.z, local.x), sink: 0.12 });
    }
  };
  cropField('crop_corn', 70, 165, 222, 262);
  cropField('crop_sunflower', 340, 420, 150, 225);
  turbines(home(-900, 320), 4);
  for (const [s, w, n] of [[105, 165, 14], [-80, 150, 10], [-380, -30, 12], [380, 185, 10]]) for (let i = 0; i < n; i++) put('hay', home(s + (r() - 0.5) * 80, w + (r() - 0.5) * 55), { scale: 0.9 + r() * 0.3 });

  // Along the Mission 1 route. Each spot is placed beside the hoop so it passes under a wing.
  const near = (lat, lon, east, north, land = true) => seek(step(geo(lat, lon), east, north), land);
  put('lighthouse', near(-42.6, -63.6, -70, 20));
  turbines(near(-47.6, -67.5, 0, 0), 6);
  turbines(near(-44.0, -65.6, -50, 0), 4);
  put('lighthouse', near(-55.0, -66.0, 45, 0));
  // Base Esperanza: red modules, ice all round.
  const base = near(-63.4, -57.0, -55, -30);
  if (base) for (const [e, n] of [[0, 0], [30, 8], [-6, -30], [34, -28]]) put('station', step(base, e, n), { yaw: 0.5, scale: e ? 0.7 : 1 });
  bergs(geo(-61.6, -55), 22, 230); bergs(geo(-61.0, -47), 26, 260); bergs(geo(-59.0, -59), 12, 200); bergs(geo(-63, -50), 16, 260);
  // The Falklands and the way home.
  put('lighthouse', near(-51.4, -57.9, 20, 0));

  towns.far = new FarTowns(kinds, byTile);
  const life = new Life(scene, models, r, rotors);
  for (const m of movers) { m.obj.visible = false; scene.add(m.obj); life.items.push(m); }
  return { kinds, byTile, lay, clears, life, towns, net, flats: settled.flats };
}

// Things that move. Each has a fixed spot or path; only those near the camera are updated and shown.
class Life {
  constructor(scene, models, r, rotors) {
    this.items = [];
    this.rotors = rotors;
    const add = (obj, at, run, range = 1500) => { scene.add(obj); this.items.push({ obj, at, run, range }); };
    const stand = (obj, d, alt, yaw = 0) => {
      obj.position.copy(d).multiplyScalar(R + alt); obj.quaternion.setFromUnitVectors(Y, d).multiply(new THREE.Quaternion().setFromAxisAngle(Y, yaw));
      return obj;
    };
    const model = name => { const m = models[name]; if (!m) return null; const mesh = new THREE.Mesh(m.geo, m.mat); mesh.castShadow = true; return mesh; };

    // Hot air balloons drift up and down well off the route.
    const balloons = [[home(120, -130), 34], [home(-250, 110), 55], [home(620, -150), 42], [home(900, 230), 60], [geo(-46, -68.5), 70], [geo(-53, -60), 55], [geo(-38, -61), 50], [geo(48, 2), 60], [geo(38, -100), 70], [geo(-25, 134), 60]];
    balloons.forEach(([d, alt], i) => {
      const o = model('balloon'); if (!o) return;
      const base = Math.max(0, hAt(d)) + alt, phase = i * 1.7;
      add(o, d, t => stand(o, d, base + Math.sin(t * 0.35 + phase) * 3, t * 0.05 + phase), 2200);
    });
    // Ships sail slow circles.
    const sail = (name, c, radius, speed, bob, range) => {
      const o = model(name), mid = seek(c, false); if (!o || !mid) return;
      const phase = r() * 6.28;
      add(o, mid, t => {
        const a = phase + t * speed / radius, d = step(mid, Math.cos(a) * radius, Math.sin(a) * radius);
        const up = Math.sin(t * 1.3 + phase) * bob;
        const north = step(d, 0, 20).sub(d).normalize(), east = step(d, 20, 0).sub(d).normalize();
        const fwd = east.multiplyScalar(-Math.sin(a)).addScaledVector(north, Math.cos(a)).addScaledVector(d, 0);
        fwd.addScaledVector(d, -fwd.dot(d)).normalize();
        o.position.copy(d).multiplyScalar(R + WATER - 1 + up);
        o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, d, new THREE.Vector3().crossVectors(fwd, d)));
        o.visible = hAt(d) < WATER - 0.5;
      }, range);
    };
    for (const [c, rad] of [[home(150, -560), 60], [geo(-37.5, -55), 90], [geo(-47, -62), 80], [geo(-57, -64), 90], [geo(-53, -55), 100], [geo(-42, -58), 110], [geo(-30, -45), 100], [geo(30, -40), 140], [geo(10, 70), 120], [geo(0, -150), 140], [geo(45, -20), 120]]) sail('ship', c, rad, 5, 0.25, 1800);
    // Junks with red sails: Ha Long, the Pearl River, Phang Nga, the Yangtze's mouth, Palawan, the Inland Sea and the Java Sea.
    for (const [c, rad] of [[geo(20.55, 107.7), 26], [geo(20.4, 107.2), 34], [geo(21.7, 113.9), 40], [geo(8.05, 98.45), 24], [geo(31, 122.9), 45], [geo(11.1, 118.9), 30], [geo(-5.6, 107.6), 50], [geo(1.2, 104.6), 30], [geo(33.3, 131.6), 20]]) sail('ship_junk', c, rad, 2.6, 0.2, 1500);

    // Flocks of white birds circling.
    const wing = s => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.5, 0, 0), new THREE.Vector3(-0.3, 0, s * 1.5), new THREE.Vector3(-0.4, 0, 0)]);
    const birdMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    for (const [c, alt] of [[home(90, -75), 16], [home(-200, 60), 24], [geo(-42.6, -63.9), 18], [geo(-54.6, -66.8), 22], [geo(-63.2, -57.8), 20], [geo(-51.5, -59.5), 26]]) {
      const flock = new THREE.Group(), birds = [];
      for (let i = 0; i < 9; i++) {
        const b = new THREE.Group(), l = new THREE.Mesh(wing(1), birdMat), rr = new THREE.Mesh(wing(-1), birdMat);
        b.add(l, rr); flock.add(b); birds.push({ b, l, rr, a: i * 0.35 + r() * 0.3, rad: 22 + r() * 10, y: r() * 5 });
      }
      stand(flock, c, Math.max(0, hAt(c)) + alt);
      add(flock, c, t => {
        for (const x of birds) {
          const a = t * 0.3 + x.a;
          x.b.position.set(Math.cos(a) * x.rad, x.y + Math.sin(t + x.a * 7) * 1.2, Math.sin(a) * x.rad);
          x.b.rotation.y = -a - Math.PI / 2;
          const flap = Math.sin(t * 9 + x.a * 11) * 0.6; x.l.rotation.x = -flap; x.rr.rotation.x = flap;
        }
      }, 900);
    }
  }
  update(t, cam) {
    const len = cam.length();
    for (const it of this.items) {
      const dist = it.at.distanceTo(cam.clone().divideScalar(len)) * R, on = dist < it.range && len - R < 1200;
      it.obj.visible = on;
      if (on) it.run(t);
    }
    for (const x of this.rotors) {
      x.holder.visible = x.holder.position.distanceTo(cam) < 1300;
      x.rotor.rotation.x = t * x.rate;
    }
  }
}
