// Worker: plans every town and highway (settlements.js) off the main thread. It loads the same map data the game does,
// so its ground is the game's ground.
import { setEarth } from './planet.js';
import { setTileMeshes } from './tiles.js';
import { readTileMeshes } from './tileMesh.js';
import { planSettlements } from './settlements.js';
import { catalogOfKit } from './settle.js';

const at = p => new URL('../../assets/' + p, import.meta.url);
try {
  const [earth, meshes, kit] = await Promise.all([
    fetch(at('earth.json')).then(r => r.json()),
    fetch(at('terrain/andes.bin')).then(r => (r.ok ? r.arrayBuffer() : null)).then(b => b && readTileMeshes(b)).catch(() => null),
    fetch(at('models/kit.json')).then(r => r.json())]);
  if (meshes) setTileMeshes(meshes);
  setEarth(Uint8Array.from(atob(earth.data), c => c.charCodeAt(0)));
  postMessage(planSettlements({ catalog: catalogOfKit(kit) }));
} catch (e) { postMessage({ error: String(e?.message || e) }); }
