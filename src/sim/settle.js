// Gets the towns and highways (settlements.js) for the game without holding up the start.
// They are planned ahead by `npm run settle` into assets/settlements.bin (gzipped JSON, metres to the centimetre), with
// the ground heights and model sizes they were planned for. If those still fit, that file is used. If not (the land or
// the buildings changed since), they are planned here again, in a worker (townWorker.js), which takes a few seconds; where
// workers are not allowed it returns null and decor.js plans on the main thread. ?replan skips the file.
import { R, heightDir } from './planet.js';
import { gunzip, again } from './tileMesh.js';

// Model footprints come from kit.json, which the Blender build writes: { size: [width, height, depth] }.
export const catalogOfKit = kit => Object.fromEntries(Object.entries(kit).filter(([, k]) => k.size).map(([n, k]) => [n, { w: k.size[0], h: k.size[1], d: k.size[2] }]));

const TOWNISH = /^(ea_|dm_)?(home|shop|flats)_|^city_|^(house|farmhouse|church|fence|lamp|bench|fountain|market_stall)$/;
const kitMark = kit => Object.entries(kit).filter(([n, k]) => k.size && TOWNISH.test(n)).map(([n, k]) => n + k.size.join()).sort().join(' ');
// Where the plan depends on the ground: the middle and four sides of each town, and the highways every ~100 m.
function spots(data) {
  const out = [];
  for (const f of data.flats) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const c = f.c, q = Math.abs(c[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], k = 90 / R;
    const e = [q[1] * c[2] - q[2] * c[1], q[2] * c[0] - q[0] * c[2], q[0] * c[1] - q[1] * c[0]], n = [c[1] * e[2] - c[2] * e[1], c[2] * e[0] - c[0] * e[2], c[0] * e[1] - c[1] * e[0]];
    const v = c.map((x, i) => x + (e[i] * a + n[i] * b) * k), l = Math.hypot(...v); out.push(v.map(x => x / l));
  }
  for (const h of data.highways) for (let i = 6; i < h.pts.length; i += 12) out.push(h.pts[i]);
  return out;
}
// Heights at those spots, without the towns' levelling (call before setTownFlats).
const heightsAt = data => spots(data).map(d => Math.round(heightDir(d[0], d[1], d[2]) * 100) / 100);
export const markOf = (data, kit) => ({ kit: kitMark(kit), heights: heightsAt(data) });
function fits(data, kit) {
  const m = data.mark; if (!m || m.kit !== kitMark(kit)) return false;
  const h = heightsAt(data);
  return h.length === m.heights.length && h.every((v, i) => Math.abs(v - m.heights[i]) < 0.3);
}

const plan = async b => JSON.parse(new TextDecoder().decode(await gunzip(b)));

// Resolves to planSettlements' data, or null. ground: a promise; the files are fetched meanwhile, but whether the plan still fits can only be seen once the ground is ready (setEarth).
export async function settlements(ground = null) {
  if (!new URLSearchParams(location.search).has('replan')) {
    try {
      const get = p => fetch(new URL('../../assets/' + p, import.meta.url)).then(r => { if (!r.ok) throw new Error('no ' + p); return r; });
      const [data, kit] = await Promise.all([again(() => get('settlements.bin').then(r => r.arrayBuffer()).then(plan)), get('models/kit.json').then(r => r.json())]);
      await ground; if (fits(data, kit)) return data;
      console.info('The land or the buildings changed since the towns were planned: planning them again. Run `npm run settle` to save the new plan.');
    } catch (e) { console.warn('settlements.bin:', e.message); }
  }
  await ground; return settleInWorker();
}

// limit: how long to wait for a first sign of life (ms); a worker that has begun may take its time (~25 s on the M4 Max): planning on the main thread instead would only stand still for longer.
export function settleInWorker(limit = 30000, most = 300000) {
  return new Promise(done => {
    let w = null;
    const end = v => { clearTimeout(timer); w?.terminate(); done(v); };
    const wait = ms => setTimeout(() => { console.warn('town worker: no answer, planning here instead'); end(null); }, ms); let timer = wait(limit);
    try {
      w = new Worker(new URL('./townWorker.js', import.meta.url), { type: 'module' });
      w.onmessage = e => { if (e.data.began) { clearTimeout(timer); timer = wait(most); return; } if (e.data.error) console.warn('town worker:', e.data.error); end(e.data.error ? null : e.data); };
      w.onerror = e => { console.warn('town worker:', e.message || 'not allowed here'); end(null); };
    } catch (e) { console.warn('town worker:', e.message); end(null); }
  });
}
