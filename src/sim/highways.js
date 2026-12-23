// Highways between towns: a road network over the whole Earth, each road routed by A* over the ground.
//
// The idea follows the terrain-aware router in the Gemini road plan (south_america_roads_cities_plan.md): a cost
// surface on a lat/lon grid that forbids the sea and the snow, makes climbing, high ground, steep rough cells and
// river crossings expensive, 16 move directions (king and knight moves) so roads are not stuck to 45°, then the
// path is straightened where the straight line is as good and rounded off. Written fresh for this game; pure data,
// runs in Node too.
//
// Topology: towns are joined along a Gabriel graph (two towns are neighbours when no other town lies in the circle
// over them), which is connected, planar and has no long skinny detours. Every candidate road is routed; the
// cheapest roads that join separate groups are always kept (a minimum spanning tree, so every reachable town is on
// the network), and the others only when they are not a detour and the network does not already offer a way that is
// almost as short. Towns that no road can reach (islands) get their own small network, or none: reach() finds out
// first, by growing both towns' land outwards together, so a search never floods a continent looking for an island.
import { nearLaunch } from './launchSite.js';
import { R, WATER, heightDir, geoOfDir, dirOfGeo, snowLine, inlandDir, rockAround, sOfDir, wOfDir } from './planet.js';

const D2R = Math.PI / 180;
const MOVES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
  [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];

const KING = MOVES.slice(0, 8);

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(item, f) {
    const k = this.k, v = this.v; let i = k.length; k.push(item); v.push(f);
    while (i > 0) { const p = (i - 1) >> 1; if (v[p] <= f) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = item; v[i] = f;
  }
  pop() {
    const k = this.k, v = this.v, top = k[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i, mv = lv;
        if (l < n && v[l] < mv) { m = l; mv = v[l]; }
        if (r < n && v[r] < mv) { m = r; mv = v[r]; }
        if (m === i) break;
        k[i] = k[m]; v[i] = v[m]; i = m;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

// The ground as a routing grid over a lat/lon box, sampled on demand. res in degrees (0.25° ≈ 26 m).
export class RouteGrid {
  constructor(box, res = 0.25) {
    this.b = box; this.res = res;
    this.cols = Math.ceil((box.lon1 - box.lon0) / res) + 1; this.rows = Math.ceil((box.lat1 - box.lat0) / res) + 1;
    const n = this.cols * this.rows;
    this.h = new Float32Array(n).fill(NaN);
    this.flag = new Uint8Array(n);        // 1 sea or snow (blocked), 2 river or lake (bridge), 3 mountain rock
    this.rg = new Float32Array(n).fill(NaN);
    // The search's own numbers, reused by every search: a cell counts only when its stamp is the search's number.
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.seen = new Uint16Array(n); this.done = new Uint16Array(n); this.run = 0;
    this.land = new Int32Array(n); this.lands = [null];
  }
  // Can a road get from cell a to cell b at all? Each town's land is grown outwards in turns (and remembered) until
  // the two meet or one of them is closed off by the sea or the snow.
  reach(a, b) {
    const L = this.lands, find = i => { while (L[i].up) i = L[i].up; return i; };
    const start = c => { if (!this.land[c]) { this.land[c] = L.length; L.push({ up: 0, edge: [c], at: 0 }); } return find(this.land[c]); };
    let i = start(a), j = start(b);
    const grow = k => {
      for (let n = 0; n < 300 && L[k].at < L[k].edge.length; n++) {
        const c = L[k].edge[L[k].at++], r = Math.floor(c / this.cols), q = c % this.cols;
        for (const [dr, dc] of KING) {
          if (!this.inside(r + dr, q + dc)) continue;
          const c2 = c + dr * this.cols + dc, o = this.land[c2];
          if (o) { const m = find(o); if (m !== k) { L[k].up = m; L[m].edge = L[m].edge.slice(L[m].at).concat(L[k].edge.slice(L[k].at - 1)); L[m].at = 0; L[k].edge = null; return; } continue; }
          this.sample(c2); if (this.flag[c2] === 1) continue;
          this.land[c2] = k; L[k].edge.push(c2);
        }
      }
    };
    for (;;) {
      i = find(i); j = find(j); if (i === j) return true;
      if (L[i].at >= L[i].edge.length || L[j].at >= L[j].edge.length) return false;
      grow(L[i].edge.length - L[i].at < L[j].edge.length - L[j].at ? i : j);
    }
  }
  lat(r) { return this.b.lat0 + r * this.res; }
  lon(c) { return this.b.lon0 + c * this.res; }
  rc(lat, lon) { return [Math.round((lat - this.b.lat0) / this.res), Math.round((lon - this.b.lon0) / this.res)]; }
  inside(r, c) { return r >= 0 && c >= 0 && r < this.rows && c < this.cols; }
  sample(i) {
    if (!Number.isNaN(this.h[i])) return;
    const r = Math.floor(i / this.cols), c = i % this.cols, la = this.lat(r), d = dirOfGeo(la, this.lon(c));
    const h = heightDir(d[0], d[1], d[2]);
    this.h[i] = h;
    const s = sOfDir(d[0], d[1], d[2]), w = wOfDir(d[0], d[1], d[2]);
    if (h < WATER + 0.6 || h > snowLine(la) - 6 || (la > 65 && this.lon(c) < -10)) this.flag[i] = 1;     // (no roads over the Canadian Arctic and Greenland)
    else if (Math.abs(w) < 70 && s > -480 && s < 1050 || nearLaunch(d, 14)) this.flag[i] = 1;     // the home strip, its approach and climb-out; the launch pad
    else { const iw = inlandDir(d[0], d[1], d[2]); if (iw && iw.d < 4) this.flag[i] = 2; else if (rockAround(d, 16, 16)) this.flag[i] = 3; }
  }
  H(i) { this.sample(i); return this.h[i]; }
  // Rough ground: the biggest height step to the four neighbours, per metre.
  rough(i) {
    if (this.rg[i] === this.rg[i]) return this.rg[i];
    const r = Math.floor(i / this.cols), c = i % this.cols, h = this.H(i), m = this.res * 105;
    let g = 0;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!this.inside(r + dr, c + dc)) continue;
      const j = (r + dr) * this.cols + c + dc;
      g = Math.max(g, Math.abs(this.H(j) - h) / (dc ? m * Math.cos(this.lat(r) * D2R) : m));
    }
    return (this.rg[i] = g);
  }
}

// A* from (lat, lon) to (lat, lon). Returns [[lat, lon], ...] or null.
export function route(G, a, b, maxNodes = 400000) {
  const [r0, c0] = G.rc(a[0], a[1]), [r1, c1] = G.rc(b[0], b[1]);
  if (!G.inside(r0, c0) || !G.inside(r1, c1)) return null;
  const s = r0 * G.cols + c0, t = r1 * G.cols + c1, m = G.res * 105;
  if (!G.reach(s, t)) return null;
  const metres = (r, c, r2, c2) => { const k = Math.cos(G.lat((r + r2) / 2) * D2R), y = (r2 - r) * m, x = (c2 - c) * m * k; return Math.sqrt(x * x + y * y); };
  // Even flat ground costs a little over 1 per metre, so the straight distance is raised to match: fewer cells to try.
  const heur = i => 1.12 * metres(Math.floor(i / G.cols), i % G.cols, r1, c1);
  const { g, from, seen, done } = G, heap = new Heap(), run = ++G.run; let tried = 0;
  if (run === 1 || run % 65536 === 0) { seen.fill(0); done.fill(0); }
  g[s] = 0; seen[s] = run; from[s] = -1;
  heap.push(s, heur(s));
  // Start and goal are towns: allowed even when their cell reads as shore.
  const open = i => i === s || i === t || (G.sample(i), G.flag[i] !== 1);
  while (heap.size) {
    const i = heap.pop();
    if (i === t) break;
    if (done[i] === run) continue;
    done[i] = run;
    if (++tried > maxNodes) return null;
    const r = Math.floor(i / G.cols), c = i % G.cols, hi = G.H(i), gi = g[i];
    for (const [dr, dc] of MOVES) {
      const r2 = r + dr, c2 = c + dc;
      if (!G.inside(r2, c2)) continue;
      const j = r2 * G.cols + c2;
      if (done[j] === run || !open(j)) continue;
      // Knight moves pass between two cells: both must be open.
      if (Math.abs(dr) + Math.abs(dc) === 3) {
        const [a1, a2] = Math.abs(dc) === 2
          ? [[r, c + Math.sign(dc)], [r + dr, c + Math.sign(dc)]] : [[r + Math.sign(dr), c], [r + Math.sign(dr), c + dc]];
        if (!open(a1[0] * G.cols + a1[1]) || !open(a2[0] * G.cols + a2[1])) continue;
      }
      const dist = metres(r, c, r2, c2), hj = G.H(j), grade = Math.abs(hj - hi) / dist;
      let k = 1 + 60 * grade * grade + 4 * G.rough(j) + Math.max(0, hj - 12) / 30;
      if (grade > 0.25) k += 20;                         // a cliff: only if there is no other way
      if (G.flag[j] === 2) k += 6;                       // a bridge
      if (G.flag[j] === 3) k += 30;                      // against a rock wall: only if there is no pass
      const ng = gi + dist * k;
      if (seen[j] !== run || ng < g[j]) { seen[j] = run; g[j] = ng; from[j] = i; heap.push(j, ng + heur(j)); }
    }
  }
  if (seen[t] !== run) return null;
  const path = [];
  for (let i = t; i !== -1; i = from[i]) path.push([G.lat(Math.floor(i / G.cols)), G.lon(i % G.cols)]);
  path.reverse();
  path[0] = [a[0], a[1]]; path[path.length - 1] = [b[0], b[1]];
  return { path, cost: g[t] };
}

// Straighten a grid path where the straight line stays on open, gentle ground; then round the corners (Chaikin).
function tidy(G, path) {
  const ok = (p, q) => {
    const n = Math.max(2, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (G.res * 0.5)));
    let hp = null;
    for (let k = 0; k <= n; k++) {
      const la = p[0] + (q[0] - p[0]) * k / n, lo = p[1] + (q[1] - p[1]) * k / n, [r, c] = G.rc(la, lo);
      if (!G.inside(r, c)) return false;
      const i = r * G.cols + c; G.sample(i);
      if ((G.flag[i] === 1 || G.flag[i] === 3) && k > 0 && k < n) return false;
      const h = G.h[i];
      if (hp !== null && Math.abs(h - hp) / (Math.hypot(q[0] - p[0], q[1] - p[1]) * 105 / n) > 0.12) return false;
      hp = h;
    }
    return true;
  };
  const out = [path[0]];
  for (let i = 0; i < path.length - 1;) {
    let k = Math.min(path.length - 1, i + 40);
    while (k > i + 1 && !ok(path[i], path[k])) k--;
    out.push(path[k]); i = k;
  }
  let p = out;
  for (let it = 0; it < 3; it++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    q.push(p[p.length - 1]); p = q;
  }
  return p;
}

const arc = (a, b) => {
  const p = dirOfGeo(a[0], a[1]), q = dirOfGeo(b[0], b[1]);
  return Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * R;
};

// nodes: [{ lat, lon }]. Returns { edges: [{ a, b, pts: [[lat, lon]...], len }], ms }.
export function buildNetwork(nodes, box, o = {}) {
  const t0 = Date.now(), maxEdge = o.maxEdge ?? 1500, res = o.res ?? 0.25;
  const G = new RouteGrid(box, res), n = nodes.length;
  const D = nodes.map(q => dirOfGeo(q.lat, q.lon)), cosTo = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  // Gabriel graph by straight distance.
  const cand = [], cosMax = Math.cos(maxEdge / R);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = D[i], b = D[j], c = cosTo(a, b); if (c < cosMax) continue;
    const dij = Math.acos(Math.min(1, c)) * R; if (dij < 1) continue;
    let m = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; const l = Math.hypot(m[0], m[1], m[2]); m = m.map(v => v / l);
    const lim = Math.cos(dij / 2 / R) + 1e-12;
    let gab = true;
    for (let k = 0; k < n && gab; k++) if (k !== i && k !== j && cosTo(m, D[k]) > lim) gab = false;
    if (gab) cand.push({ a: i, b: j, d: dij });
  }
  // Route them all, cheapest first.
  const routed = [];
  for (const e of cand.sort((x, y) => x.d - y.d)) {
    const rt = route(G, [nodes[e.a].lat, nodes[e.a].lon], [nodes[e.b].lat, nodes[e.b].lon]);
    if (!rt) continue;
    const pts = tidy(G, rt.path);
    let len = 0; for (let k = 1; k < pts.length; k++) len += arc(pts[k - 1], pts[k]);
    routed.push({ ...e, pts, len, cost: rt.cost });
  }
  // Keep: the spanning tree by cost, then the rest when they are not detours or near-duplicates of a way we have.
  const parent = nodes.map((_, i) => i), find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const adj = nodes.map(() => []), edges = [], extra = [];
  for (const e of routed.sort((x, y) => x.cost - y.cost)) {
    const ra = find(e.a), rb = find(e.b);
    if (ra !== rb) { parent[ra] = rb; edges.push(e); adj[e.a].push([e.b, e.len]); adj[e.b].push([e.a, e.len]); } else extra.push(e);
  }
  const shortest = (s, t) => {        // Dijkstra over the kept roads
    const dist = new Map([[s, 0]]), h = new Heap(); h.push(s, 0);
    while (h.size) {
      const i = h.pop(), di = dist.get(i); if (i === t) return di;
      for (const [j, l] of adj[i]) if (di + l < (dist.get(j) ?? Infinity)) { dist.set(j, di + l); h.push(j, di + l); }
    }
    return Infinity;
  };
  for (const e of extra.sort((x, y) => x.len - y.len)) {
    if (e.len > e.d * 1.6) continue;
    if (shortest(e.a, e.b) < e.len * 1.35) continue;
    edges.push(e); adj[e.a].push([e.b, e.len]); adj[e.b].push([e.a, e.len]);
  }
  // Groups still apart (a Gabriel neighbour that no road reaches can cut others off): join them through their
  // nearest pairs of towns, until nothing more can be joined.
  for (let pass = 0; pass < 8; pass++) {
    const comp = nodes.map((_, i) => find(i)), pairs = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (comp[i] !== comp[j]) {
      const dij = Math.acos(Math.min(1, cosTo(D[i], D[j]))) * R;
      if (dij < maxEdge * 1.8) pairs.push({ a: i, b: j, d: dij });
    }
    if (!pairs.length) break;
    pairs.sort((x, y) => x.d - y.d);
    let joined = false;
    const tried = new Set();
    for (const e of pairs) {
      const key = Math.min(comp[e.a], comp[e.b]) + ':' + Math.max(comp[e.a], comp[e.b]);
      if (find(e.a) === find(e.b)) continue;
      const c = [...tried].filter(k => k.startsWith(key + '#')).length; if (c >= 3) continue;
      tried.add(key + '#' + c);
      const rt = route(G, [nodes[e.a].lat, nodes[e.a].lon], [nodes[e.b].lat, nodes[e.b].lon]);
      if (!rt) continue;
      const pts = tidy(G, rt.path);
      let len = 0; for (let k = 1; k < pts.length; k++) len += arc(pts[k - 1], pts[k]);
      parent[find(e.a)] = find(e.b); edges.push({ ...e, pts, len, cost: rt.cost });
      adj[e.a].push([e.b, len]); adj[e.b].push([e.a, len]); joined = true;
    }
    if (!joined) break;
  }
  return { edges, ms: Date.now() - t0, candidates: cand.length, routed: routed.length };
}

export const WORLD = { lat0: -56.5, lat1: 73, lon0: -180, lon1: 180 };
export const SOUTH_AMERICA = { lat0: -56.5, lat1: 13.5, lon0: -82.5, lon1: -33.5 };
export const inBox = (box, lat, lon) => lat >= box.lat0 && lat <= box.lat1 && lon >= box.lon0 && lon <= box.lon1;
export { geoOfDir };
