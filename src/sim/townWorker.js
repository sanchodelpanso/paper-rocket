// Worker: plans every town and highway (settlements.js) off the main thread. It loads the same map data the game does,
// so its ground is the game's ground.
import { setEarth, coastsOf } from './planet.js';
import { setTileMeshes } from './tiles.js';
import { loadTileMeshes } from './tileMesh.js';
import { planSettlements } from './settlements.js';
import { catalogOfKit } from './settle.js';

const at = p => new URL('../../assets/' + p, import.meta.url);
try {
  const [earth, meshes, kit] = await Promise.all([
    fetch(at('earth.json')).then(r => r.json()),
    loadTileMeshes(at('terrain/andes.bin')),
    fetch(at('models/kit.json')).then(r => r.json())]);
  if (meshes) setTileMeshes(meshes);
  setEarth(coastsOf(earth));
  postMessage({ began: true });
  postMessage(planSettlements({ catalog: catalogOfKit(kit) }));
} catch (e) { postMessage({ error: String(e?.message || e) }); }
