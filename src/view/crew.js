// The game's side of the workers (tileWorker.js). At the start they share the heavy work: they grow the mountains and draw the waters (sim/planet.js, a part each, handed on to all the others), set the
// models of the places built by hand, lay out the farms, and make the coarse ground of the whole Earth. Then most of them go home; the rest make the near tiles while one flies
// (terrainView.js asks for them and takes what has arrived). Where workers do not run, or one fails, the game does all of it itself: what comes out is the same.
import { tiles, tileAngle, T, packedMesh } from '../sim/tiles.js';
import { GROWN_PARTS, WATER_PARTS, takePart, closeEarth } from '../sim/planet.js';

// The Earth's tiles in blocks of 4 × 4, whose coarse water is one sheet: [{ ids, c: middle, half: how far it reaches }].
export const BLOCKS = [];
for (let f = 0; f < 6; f++) for (let bi = 0; bi < T; bi += 4) for (let bj = 0; bj < T; bj += 4) {
  const own = tiles.filter(t => t.f === f && t.i >= bi && t.i < bi + 4 && t.j >= bj && t.j < bj + 4), s = own.reduce((a, t) => a.map((v, k) => v + t.c[k]), [0, 0, 0]), l = Math.hypot(...s), c = s.map(v => v / l);
  BLOCKS.push({ n: BLOCKS.length, ids: own.map(t => t.id), c, half: Math.max(...own.map(t => Math.acos(Math.min(1, c[0] * t.c[0] + c[1] * t.c[1] + c[2] * t.c[2])) + t.half)) });
}

// About how long each part of the land takes (ms, measured once in Chrome on the M4 Max), so that all workers finish together: it only has to be about right. Unknown ones count as 20.
const MS = { andes: 60, west: 180, canada: 170, alaska: 140, mexico: 45, arctic: 20, antarctica: 55, alps: 80, iberia: 20, balkans: 75, scandes: 70, caucasus: 75, himalaya: 230, tienshan: 75, siberia: 75, china: 60, persia: 140, maghreb: 20, sahara: 30, italy: 15, 0: 185, 1: 200, 2: 155, 3: 130, 4: 225, 5: 75 };
// The same for the places built by hand (what stands there); the others take about 8.
export const PLACE_MS = { algiers: 170, capetown: 135, lagos: 105, johannesburg: 100, dakar: 100, casablanca: 95, ronda: 85, losangeles: 70, athens: 70, dades: 35, istanbul: 30, venice: 25, marrakech: 25, nairobi: 25, maputo: 25, yazd: 22, lapaz: 20, chefchaouen: 20 };
export function shareOut(list, hands, cost) {   // the longest first, always to whoever has the least to do
  const out = Array.from({ length: hands }, () => ({ ms: 0, list: [] })); for (const n of [...list].sort((a, b) => cost(b) - cost(a))) { const h = out.reduce((a, b) => (b.ms < a.ms ? b : a)); h.ms += cost(n); h.list.push(n); } return out.map(h => h.list);
}
const PATIENCE = 20000;   // the game gives up on its workers when it has waited so long (ms) without hearing of any

export class Crew {
  // hands: how many workers at the start, or those the page has already started (index.html); stay: how many of them once the whole Earth is there
  constructor(hands = 2, stay = hands) {
    this.inbox = []; this.off = false; this.asked = 0; this.hands = []; this.stay = stay; this.told = false; this.left = new Set(BLOCKS.map(b => b.n)); this.waiting = []; this.early = []; this.ms = 0; this.count = 0; this.shares = new Map(); this.parts = new Set([...GROWN_PARTS, ...WATER_PARTS]); this.log = []; this.t0 = performance.now(); this.moon = new Promise(r => { this.moonDone = r; });   // moon: the Moon's map in parts (moonMap.js), or null
    try { for (const h of Array.isArray(hands) ? hands : Array(hands).fill(null)) this.hire(h); this.landWork(); } catch (e) { this.quit(e.message); }
  }
  hire(old) {
    const w = old?.w || new Worker(new URL('./tileWorker.js', import.meta.url), { type: 'module' }), h = { w, jobs: 0, still: 0 }; this.hands.push(h);
    w.onerror = e => this.quit(e.message || 'not allowed here');
    w.onmessage = ({ data: d }) => {
      if (d.error) return this.quit(d.error); this.heard = performance.now(); h.still = 0;
      if (d.wanted !== undefined) this.lend(h, d.wanted);
      else if (d.part !== undefined) { if (this.early) this.early.push(d); else this.take(d); }
      else if (d.share !== undefined) { const s = this.shares.get(d.share); s.out[d.k] = d.out; if (!--s.left) { this.shares.delete(d.share); this.log.push([d.share, Math.round(performance.now() - s.t0)]); s.done(s.out); if (d.share === 'farms' && this.stay === 1) this.slim(); } }
      else { if (d.id !== undefined) { h.jobs--; this.asked--; this.ms += d.ms; this.count++; } else this.left.delete(d.block); this.inbox.push(d); if (!this.left.size) this.last(); }
      this.waiting = this.waiting.filter(f => !f());
    };
    if (old?.wrong) throw new Error(old.wrong.message || 'not allowed here'); old?.heard.forEach(e => w.onmessage(e));
  }
  quit(why) { if (this.off) return; this.off = true; console.warn('ground worker:', why, '– the game works the ground out itself'); this.hands.forEach(h => h.w.terminate()); for (const s of this.shares.values()) s.done(null); this.shares.clear(); this.moonDone(null); this.waiting.forEach(f => f()); this.waiting = []; }
  tell(m) { for (const h of this.hands) h.w.postMessage(m); }

  // The land: each worker grows some of the mountains and draws some of the waters, and hands them to the game and, by a line of their own, to all the others.
  landWork() {
    const n = this.hands.length, cost = k => MS[k] ?? 20, grow = shareOut(GROWN_PARTS, n, cost), draw = shareOut(WATER_PARTS, n, cost), lines = this.hands.map(() => []);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const c = new MessageChannel(); lines[i].push(c.port1); lines[j].push(c.port2); }
    this.hands.forEach((h, i) => h.w.postMessage({ land: { grow: grow[i], draw: draw[i] }, lines: lines[i] }, lines[i]));
  }
  take({ part, d }) { takePart(part, d); this.parts.delete(part); if (!this.parts.size) { closeEarth(); this.log.push(['land', Math.round(performance.now() - this.t0)]); } }
  // Resolves when all of the land is there: true, or false if the game has to make it itself. To be asked for once the coasts are in (openEarth): what came before that has waited.
  async land() { this.early?.forEach(d => this.take(d)); this.early = null; await this.until(() => !this.parts.size); return !this.parts.size; }

  // Something all of them do a share of (SHARES in tileWorker.js). Resolves to what each has worked out, or null.
  share(name, data) { return new Promise(done => { if (this.off) return done(null); this.shares.set(name, { left: this.hands.length, out: [], done, t0: performance.now() }); this.hands.forEach((h, k) => h.w.postMessage({ share: name, k, n: this.hands.length, ...data })); this.until(() => !this.shares.has(name)); }); }

  // The ground under the towns: from here on the coarse tiles can be made, those round `up` first.
  flats(list, up = [0, 1, 0]) { if (this.off || this.told) return; this.told = true; this.tell({ flats: list }); this.coarse(up); }
  // What stands where, and what the drawing knows of the plants: from here on near tiles can be asked for.
  know({ yards, clears, flora }) { if (!this.off) this.tell({ yards, clears, flora }); }
  coarse(up) {
    this.up = up;
    const list = BLOCKS.filter(b => this.left.has(b.n)).map(b => [tileAngle(b, ...up) - b.half, b]).sort((a, b) => a[0] - b[0]).map(([, b]) => [b.n, b.ids]);
    this.hands.forEach((h, i) => h.w.postMessage({ blocks: list.filter((_, k) => k % this.hands.length === i) }));
  }
  // On phones all but one go as soon as the farms are laid out: each holds ~350 MB, and from here on the game itself grows to its full size. The one that stays gets the whole list.
  slim() { if (this.off || this.hands.length <= this.stay) return; for (const h of this.hands.splice(this.stay)) h.w.terminate(); if (this.told) this.coarse(this.up); }
  // The last thing they all do together is the Moon's map.
  last() { if (this.wentOn) { if (!this.shares.size) this.goHome(); return; } this.wentOn = true; this.share('moon').then(parts => { this.moonDone(parts); this.goHome(); }); }
  // The whole Earth is there: near tiles are little work, so most of the workers can go (each holds maps of its own).
  goHome() { for (let i = this.hands.length - 1; i >= 0 && this.hands.length > this.stay; i--) if (!this.hands[i].jobs) { this.hands[i].w.terminate(); this.hands.splice(i, 1); } if (this.hands.length <= this.stay) for (const h of this.hands) if (!h.rests) { h.rests = true; h.w.postMessage({ rest: true }); } }
  // Two jobs for each worker at most: whatever is wanted most by then goes next.
  get free() { return !this.off && this.asked < 2 * this.hands.length; }
  // Called once in every picture: a worker that owes a tile and says nothing for 1500 pictures is gone (counted in pictures, because nothing moves on in a hidden tab).
  watch() { for (const h of this.hands) if (h.jobs && ++h.still > 1500) return this.quit('not a word for too long'); }
  near(id) { const h = this.hands.reduce((a, b) => (b.jobs < a.jobs ? b : a)); h.jobs++; this.asked++; h.w.postMessage({ near: id }); }
  // To a worker that has given its packed meshes back (tileMesh.js, Baked): the one it needs.
  lend(h, id) { const b = packedMesh(id); h.w.postMessage({ mesh: id, bytes: b }, b ? [b.buffer] : []); }
  // Resolves when ok() is true (looked at whenever something arrives) or when the workers are gone. They are sent away if nothing at all is heard of them for too long.
  until(ok) {
    return new Promise(r => {
      if (this.off || ok()) return r(); this.heard = performance.now(); const f = () => { if (!this.off && !ok()) return false; clearInterval(t); r(); return true; };
      const t = setInterval(() => { if (performance.now() - this.heard > PATIENCE) this.quit('not a word for too long'); }, 1000); this.waiting.push(f);
    });
  }
}
