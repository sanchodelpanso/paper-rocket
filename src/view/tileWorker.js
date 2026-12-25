// Worker: at the start it does its share of making the Earth, then it works out the ground, its water and its plants (terrain.js) off the main thread, so that no flight waits for a tile
// (40 to 200 ms each). It loads the same maps as the game. crew.js talks to it: first its share of the land, then the ground under the towns, then what stands where.
import { openEarth, coastsOf, growPart, packPart, takePart, closeEarth, GROWN_PARTS, WATER_PARTS, setTownFlats } from '../sim/planet.js';
import { PLACES } from '../sim/places.js';
import { inland } from '../sim/inland.js';
import { tiles, tileDetail, setTileMeshes, clearTileGrids, takeGrid, meshHeightCache, forgetMeshes, lendMesh, done } from '../sim/tiles.js';
import { loadTileMeshes, forgetful, Wanted } from '../sim/tileMesh.js';
import { setYards, yardList } from '../sim/yards.js';
import { Planter, tileGeometry } from './terrain.js';
import { Clears, join, wrap } from './parcel.js';
import { Lot, kindsOf } from './lot.js';
import { addPlaces } from './places.js';
import { FARMING, yardTools } from './farmsteads.js';
import { shareOut, PLACE_MS } from './crew.js';
import { MAP_H, MAP_W, moonDots } from './moonMap.js';

const file = p => new URL('../../assets/' + p, import.meta.url), near = [], shares = [], clears = new Clears();
let blocks = [], block = null, planter = null, kinds = null, busy = false;

function fail(e) { postMessage({ error: String(e?.stack || e?.message || e) }); }
// The mountains and the waters need only the coasts. Whatever comes after them stands on the baked meshes, too, which take longer to unpack.
const up = fetch(file('earth.json')).then(r => r.json()).then(j => openEarth(coastsOf(j)));
const baked = loadTileMeshes(file('terrain/andes.bin')); baked.catch(fail);   // without it this worker would make another ground than the game: then the game works everything out itself
let ready = false; const meshes = async () => { if (ready) return; ready = true; const m = await baked; if (m) setTileMeshes(m); };
up.catch(fail);

// One message after the other, each only when the one before is done with.
let turnOf = up; onmessage = e => { turnOf = turnOf.then(() => hear(e.data)).catch(fail); };
async function hear(m) {
  if (m.land) return makeLand(m.land, m.lines);
  await meshes();
  if (m.flats) { setTownFlats(m.flats); clearTileGrids(); }
  if (m.share) shares.push(m);
  if (m.flora) { setYards(m.yards); clears.forget(); clears.learn(m.clears); planter = new Planter(m.flora, clears); }
  if (m.blocks) blocks = m.blocks;   // [[number, [tile ids]]], the most urgent first; a new list takes the place of what is left of the old one
  if (m.near !== undefined) near.push(m.near);
  if (m.rest) { blocks = []; block = null; forgetful(); forgetMeshes(); clearTileGrids(); }   // the whole Earth is there (a block still in hand here has come from another worker), only near tiles are left to do: what took the most room goes back
  if (m.mesh !== undefined) { if (!m.bytes) throw new Error('no mesh for tile ' + m.mesh); lendMesh(m.mesh, m.bytes); wanted = null; }
  run();
}

// This worker's share of the land, and what the others send of theirs. First all the mountains, then the waters, which take their levels from the ground.
async function makeLand({ grow, draw }, lines) {
  const got = new Set(); let look = () => {};
  for (const l of lines) l.onmessage = ({ data: { n, d } }) => { takePart(n, d); got.add(n); look(); };
  // (its own parts, too, are kept in the compact form that is handed over: the generator's own notes take three times the room)
  const make = async list => { for (const n of list) { growPart(n); got.add(n); const d = packPart(n); takePart(n, d); postMessage({ part: n, d }); for (const l of lines) l.postMessage({ n, d }); await turn(); } };
  const all = list => new Promise(r => { look = () => { if (list.every(n => got.has(n))) r(); }; look(); });
  await make(grow); await all(GROWN_PARTS); await make(draw); await all(WATER_PARTS); closeEarth(); for (const l of lines) l.close(); for (const G of inland.regions) G.flow = null;   // how the rivers flow is only for the graphics
}

// What is shared among all workers (crew.share). k of n: which one this is.
const SHARES = {
  // Where the models of the places built by hand stand.
  places({ boxes, k, n }, out) { kinds = kindsOf(boxes); const ground = meshHeightCache(), missing = new Set(), lots = []; for (const i of shareOut(PLACES.keys(), n, i => PLACE_MS[PLACES[i].id] ?? 8)[k]) { const lot = new Lot(); addPlaces({ kinds, lay: lot.lay, clears: lot.clears }, [PLACES[i]], ground, missing); lots.push([i, lot.pack(out)]); } return { lots, missing: [...missing] }; },
  // The Moon's map: a band of it.
  moon({ k, n }, out) { const row = i => Math.floor(MAP_H * i / n) * MAP_W, a = row(k), b = row(k + 1), d = moonDots(a, b, new Uint16Array((b - a) * 2)); out.push(d.buffer); return d; },
  // The farms: a continent or two.
  farms({ wheels, taken, k, n }, out) {
    clears.learn(taken); const models = Object.fromEntries(wheels.map(w => [w, true]));
    return shareOut(FARMING.keys(), n, i => FARMING[i].ms)[k].map(i => {
      const lot = new Lot(wheels), own = { has: (p, town) => clears.has(p, town), add: (d, r, town) => { clears.add(d, r, town); lot.clears.add(d, r, town); } }, y0 = yardList().length;
      const sites = FARMING[i].add({ ...yardTools({ kinds, clears: own, lay: lot.lay, turn: lot.turn }), models }).map(S => [S.la, S.lo]); return [i, { lot: lot.pack(out), yards: yardList().slice(y0), sites }];
    });
  },
};
function share(m) { const out = []; postMessage({ share: m.share, k: m.k, out: SHARES[m.share](m, out) }, out); }

// One piece of work after the other; in between, messages get in. The ground close by goes first, the coarse tiles of the whole Earth take what time is left.
const chan = new MessageChannel(), turn = () => new Promise(r => { chan.port1.onmessage = r; chan.port2.postMessage(0); });
let wanted = null;   // the tile whose mesh the game has been asked for
async function run() {
  if (busy) return; busy = true;
  try { for (;;) { await turn(); if (shares.length) share(shares.shift()); else if (near.length && planter && wanted === null) hi(tiles[near.shift()]); else if (block || blocks.length) lo(); else break; } } catch (err) { fail(err); }
  busy = false;
}
function hi(t) {
  const t0 = performance.now(); let g, plants;
  try { g = done(tileGeometry(t, tileDetail(t).near, 0.12)); plants = done(planter.plants(t)); } catch (e) { if (!(e instanceof Wanted)) throw e; near.unshift(t.id); postMessage({ wanted: wanted = e.id }); return; }   // from the start once it is here
  const grid = takeGrid(t), out = [grid.dir.buffer, grid.h.buffer];
  for (const b of plants.bunches) out.push(b.mats.buffer, b.cols.buffer, b.pos.buffer, b.reach.buffer); if (plants.crowns) out.push(plants.crowns.m.buffer);
  postMessage({ id: t.id, rough: tileDetail(t).rough, ground: wrap(g, out), water: wrap(g.userData.water, out), grid: { dir: grid.dir, h: grid.h, n: grid.h.length }, plants, ms: performance.now() - t0 }, out);
}
// The coarse ground of a block of 16 tiles and the water of all of them in one sheet, a tile at a time.
function lo() {
  if (!block) { const [n, ids] = blocks.shift(); block = { n, ids, made: [], out: [], sea: [] }; }
  const B = block, t = tiles[B.ids[B.made.length]], g = done(tileGeometry(t, tileDetail(t).far, 0, true)); if (g.userData.water) B.sea.push(g.userData.water); B.made.push(wrap(g, B.out));
  if (B.made.length < B.ids.length) return; const sea = wrap(join(B.sea), B.out); block = null; postMessage({ block: B.n, ids: B.ids, rough: B.ids.map(id => tileDetail(tiles[id]).rough), made: B.made, sea }, B.out);
}
