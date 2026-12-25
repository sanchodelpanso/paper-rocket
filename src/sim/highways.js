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
import { PER_DEG, GROWN } from './size.js';
import { nearLaunch } from './launchSite.js';
import { onLane } from './airstrips.js';
import { inPlace, placesNear, hold, uvOf } from './places.js';
import { R, WATER, heightDir, geoOfDir, dirOfGeo, snowLine, inlandDir, rockAround, sOfDir, wOfDir } from './planet.js';

const D2R = Math.PI / 180;
const MOVES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
  [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];

const KING = MOVES.slice(0, 8), BACK = MOVES.map(([r, c]) => MOVES.findIndex(m => m[0] === -r && m[1] === -c));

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
const deepIn = (d, la, lo) => { for (const p of placesNear(la, lo) || []) { if (p.open || p.through || p.city && !p.city.roads && !p.road || d[0] * p.c[0] + d[1] * p.c[1] + d[2] * p.c[2] < 0.99) continue; const [u, v] = uvOf(p, d); if (!p.city?.roads?.(u, v) && hold(p, u, v) > 0.4) return true; } return false; };   // well inside a place that lets no road in (see inPlace)
export class RouteGrid {
  // hard: for what would stay cut off otherwise (joinRest): along the rims of the places and over snowy passes, too, but only where nothing else goes.
  constructor(box, res = 0.25, hard = false) {
    this.b = box; this.res = res; this.hard = hard;
    this.cols = Math.ceil((box.lon1 - box.lon0) / res) + 1; this.rows = Math.ceil((box.lat1 - box.lat0) / res) + 1;
    const n = this.cols * this.rows;
    this.h = new Float32Array(n).fill(NaN);
    this.flag = new Uint8Array(n);        // 1 sea or snow (blocked), 2 river or lake (bridge), 3 mountain rock
    this.rg = new Float32Array(n).fill(NaN);
    // The search's own numbers, reused by every search: a cell counts only when its stamp is the search's number.
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.seen = new Uint16Array(n); this.done = new Uint16Array(n); this.run = 0;
    this.land = new Int32Array(n); this.lands = [null];
    this.mids = new Map(); this.kx = Float64Array.from({ length: this.rows * 2 }, (_, k) => Math.cos((this.b.lat0 + k * this.res / 2) * D2R)); this.used = null;       // used: cells with a road already (see buildNetwork), where the next one runs along with it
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
    const lo = this.lon(c), cold = h > snowLine(la) - 6, hard = this.hard;
    if (h < WATER + 0.6 || (hard ? h > snowLine(la) + 30 : cold) || (la > 65 && lo < -10)) this.flag[i] = 1;     // (no roads over the Canadian Arctic and Greenland)
    else if (Math.abs(w) < 70 && s > (hard ? -330 : -480) && s < (hard ? 560 : 1050) || nearLaunch(d, 14) || onLane(d, 14, 8) || (hard ? deepIn(d, la, lo) : inPlace(d, la, lo, 3, 'road'))) this.flag[i] = 1;     // the home strip, its approach and climb-out; the launch pad; places built by hand
    else { const iw = inlandDir(d[0], d[1], d[2]); if (iw && iw.d < 4) this.flag[i] = 2; else if (hard && cold || rockAround(d, 16, 16)) this.flag[i] = 3; }
  }
  H(i) { this.sample(i); return this.h[i]; }
  // The steepest half of the step from cell i to cell j, on rough ground: a ridge narrower than the grid would hide between two cells.
  steep(i, j, dist, move) {
    const hi = this.H(i), hj = this.H(j), g = Math.abs(hj - hi) / dist;
    if (this.rough(i) < 0.16 && this.rough(j) < 0.16) return g;
    const key = i < j ? i * 16 + move : j * 16 + BACK[move]; let m = this.mids.get(key);
    if (m === undefined) { const r = Math.floor(i / this.cols), c = i % this.cols, r2 = Math.floor(j / this.cols), c2 = j % this.cols, d = dirOfGeo((this.lat(r) + this.lat(r2)) / 2, (this.lon(c) + this.lon(c2)) / 2); this.mids.set(key, m = heightDir(d[0], d[1], d[2])); }
    return Math.max(g, Math.abs(m - hi) * 2 / dist, Math.abs(hj - m) * 2 / dist);
  }
  // Rough ground: the biggest height step to the four neighbours, per metre.
  rough(i) {
    if (this.rg[i] === this.rg[i]) return this.rg[i];
    const r = Math.floor(i / this.cols), c = i % this.cols, h = this.H(i), m = this.res * PER_DEG;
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
export function route(G, a, b, maxNodes = 900000) {
  const [r0, c0] = G.rc(a[0], a[1]), [r1, c1] = G.rc(b[0], b[1]);
  if (!G.inside(r0, c0) || !G.inside(r1, c1)) return null;
  const s = r0 * G.cols + c0, t = r1 * G.cols + c1, m = G.res * PER_DEG;
  if (!G.reach(s, t)) return null;
  const metres = (r, c, r2, c2) => { const y = (r2 - r) * m, x = (c2 - c) * m * G.kx[r + r2]; return Math.sqrt(x * x + y * y); };
  // Even flat ground costs a little over 1 per metre, so the straight distance is raised to match: fewer cells to try.
  const used = G.used, heur = i => (used ? 0.9 : 1.12) * metres(Math.floor(i / G.cols), i % G.cols, r1, c1);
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
    const r = Math.floor(i / G.cols), c = i % G.cols, gi = g[i];
    for (let v = 0; v < MOVES.length; v++) {
      const dr = MOVES[v][0], dc = MOVES[v][1];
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
      const dist = metres(r, c, r2, c2), hj = G.H(j), grade = G.steep(i, j, dist, v);
      let k = 1 + 60 * grade * grade + 4 * G.rough(j) + Math.max(0, hj - 12) / 30;
      if (grade > 0.25) k += 20;                         // a cliff: only if there is no other way
      if (G.flag[j] === 2) k += 6;                       // a bridge
      if (G.flag[j] === 3) k += 30;                      // against a rock wall: only if there is no pass
      if (used && used[i] && used[j]) k *= 0.55;         // along a road that is there already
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

// Straighten a grid path where the straight line stays on open, gentle ground and crosses no more water than the path did; then round the
// corners, as wide as the ground allows.
function tidy(G, path) {
  const cell = (la, lo) => { const [r, c] = G.rc(la, lo); if (!G.inside(r, c)) return -1; const i = r * G.cols + c; G.sample(i); return i; };
  const wetCells = []; path.forEach(([la, lo], i) => { const c = cell(la, lo); wetCells.push((wetCells[i - 1] || 0) + (c >= 0 && G.flag[c] === 2 ? 1 : 0)); });
  const ok = (i, k) => {
    const p = path[i], q = path[k], n = Math.max(2, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (G.res * 0.5)));
    let hp = null, wet = 0, last = -1;
    for (let j = 0; j <= n; j++) {
      const la = p[0] + (q[0] - p[0]) * j / n, lo = p[1] + (q[1] - p[1]) * j / n, c = cell(la, lo);
      if (c < 0 || (G.flag[c] === 1 || G.flag[c] === 3) && j > 0 && j < n) return false;
      if (c !== last && G.flag[c] === 2) wet++; last = c;
      const h = G.h[c];
      if (hp !== null && Math.abs(h - hp) / (Math.hypot(q[0] - p[0], q[1] - p[1]) * PER_DEG / n) > 0.12) return false;
      hp = h;
    }
    return wet <= wetCells[k] - (wetCells[i - 1] || 0) + 1;
  };
  const out = [path[0]];
  for (let i = 0; i < path.length - 1;) {
    let k = Math.min(path.length - 1, i + 40);
    while (k > i + 1 && !ok(i, k)) k--;
    out.push(path[k]); i = k;
  }
  // A corner becomes a curve that starts and ends t metres from it.
  const res = [out[0]];
  for (let i = 1; i < out.length - 1; i++) {
    const a = out[i - 1], b = out[i], c = out[i + 1], kx = Math.cos(b[0] * D2R), len = (p, q) => Math.hypot(q[0] - p[0], (q[1] - p[1]) * kx) * PER_DEG, l1 = len(a, b), l2 = len(b, c);
    const curve = t => { const u = t / l1, v = t / l2, p = [b[0] + (a[0] - b[0]) * u, b[1] + (a[1] - b[1]) * u], q = [b[0] + (c[0] - b[0]) * v, b[1] + (c[1] - b[1]) * v], n = Math.max(4, Math.min(12, Math.round(t / 9)));
      return Array.from({ length: n + 1 }, (_, j) => { const s = j / n, x = (1 - s) * (1 - s), y = 2 * s * (1 - s), z = s * s; return [p[0] * x + b[0] * y + q[0] * z, p[1] * x + b[1] * y + q[1] * z]; }); };
    const most = Math.min(l1, l2) * 0.48; let best = null;
    for (const t of [150, 90, 50]) if (t < most * 1.3) { const q = curve(Math.min(t, most)); if (q.every(p => { const c2 = cell(p[0], p[1]); return c2 >= 0 && !G.flag[c2] && G.rough(c2) < 0.14; })) { best = q; break; } }
    res.push(...(best || curve(Math.min(26, most))));
  }
  res.push(out[out.length - 1]); return res;
}

const arc = (a, b) => {
  const p = dirOfGeo(a[0], a[1]), q = dirOfGeo(b[0], b[1]);
  return Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * R;
};

// A polyline of unit directions with a point at least every `gap` metres.
export function densify(pts, gap) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(gone(a, b) / gap));
    for (let k = 1; k <= n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, l = Math.hypot(x, y, z); out.push([x / l, y / l, z / l]); }
  }
  return out;
}
const gone = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * R;

// The roads laid so far, as points in cells of 32 m.
const SIDE = 26, CLOSE = 15;           // m: a road that comes this close to another (CLOSE) runs along with it until it is SIDE away
class Laid {
  constructor() { this.cells = new Map(); }
  key(d, x = 0, y = 0, z = 0) { return ((Math.floor(d[0] * R / 32) + x + 1024) * 2048 + Math.floor(d[1] * R / 32) + y + 1024) * 2048 + Math.floor(d[2] * R / 32) + z + 1024; }
  add(pts) { for (const p of pts) { const k = this.key(p), c = this.cells.get(k); if (c) c.push(p); else this.cells.set(k, [p]); } }
  close(d) {      // [metres, point] of the nearest one within SIDE, or null
    let best = SIDE, at = null;
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const p of this.cells.get(this.key(d, x, y, z)) || []) { const m = gone(p, d); if (m < best) { best = m; at = p; } }
    return at && [best, at];
  }
  // A few places on the roads round a spot, one from each direction, nearest first.
  nearest(d, reach, most = 4, apart = 160, ok = null) {
    const by = []; for (const c of this.cells.values()) { const m = gone(c[0], d); if (m < reach) by.push([m, c[0]]); }
    const out = []; for (const [, p] of by.sort((a, b) => a[0] - b[0])) { if (out.every(q => gone(q, p) > apart) && (!ok || ok(p))) out.push(p); if (out.length >= most) break; }
    return out;
  }
  // The parts of a new road that do not run along with one that is there. Each ends on it.
  merge(pts) {
    const n = pts.length, by = pts.map(p => this.close(p)), along = new Uint8Array(n); let on = false;
    for (let i = 0; i < n; i++) { on = by[i] ? on || by[i][0] < CLOSE : false; along[i] = on ? 1 : 0; }
    for (let i = n - 1, back = false; i >= 0; i--) { back = by[i] ? back || by[i][0] < CLOSE : false; if (back) along[i] = 1; }
    for (let i = 0; i < n;) {         // only passing, or only leaving the town: no reason to cut it
      let j = i; while (j < n && along[j] === along[i]) j++;
      if (along[i] && (j - i) * 8 < (i === 0 || j === n ? 64 : 72)) along.fill(0, i, j);
      i = j;
    }
    const out = [];
    for (let i = 0; i < n;) {
      let j = i; while (j < n && along[j] === along[i]) j++;
      if (!along[i] && (j - i) * 8 > 40) {
        let part = pts.slice(i, j); if (i > 0) part = this.join(part, by[i - 1][1]); if (j < n) part = this.join(part.reverse(), by[j][1]).reverse(); out.push(part);
      }
      i = j;
    }
    return out;
  }
  // The same for a way that has to arrive: merge leaves out pieces under 40 m, and a road that ends so close to another would stay loose. Then it goes straight across.
  whole(d, pts) {
    const parts = this.merge(pts); if (parts.length) return parts;
    const by = this.close(d) || this.nearest(d, 90, 1).map(p => [gone(p, d), p])[0]; return by && by[0] > 1 ? [densify([d, by[1]], 8)] : [];
  }
  // Its first stretch becomes a curve that leaves the other road (at the point `on`) at an angle and swings round into its own way.
  join(part, on) {
    const k = Math.min(8, part.length - 2), P = part[Math.max(0, k)], Q = part[Math.max(0, k) + 1] || P, far = gone(P, on), way = P.map((v, x) => v - Q[x]), l = Math.hypot(...way) || 1, C = P.map((v, x) => v + way[x] / l * far * 0.5 / R), curve = [];
    for (let i = 0; i <= 10; i++) { const s = i / 10, q = P.map((v, x) => (1 - s) * (1 - s) * on[x] + 2 * s * (1 - s) * C[x] + s * s * v), m = Math.hypot(...q); curve.push(q.map(v => v / m)); }
    return [...densify(curve, 8), ...part.slice(Math.max(0, k) + 1)];
  }
}

// nodes: [{ lat, lon }]. Returns { edges: which towns are joined, roads: [{ a, b, dirs: unit directions every 8 m }], ms }.
// o.stops: places without a town that want a road, [{ id, lat, lon, kind, w, reach }].
export function buildNetwork(nodes, box, o = {}) {
  const t0 = Date.now(), maxEdge = o.maxEdge ?? 1500 * GROWN, res = o.res ?? 0.25 / GROWN;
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
  const t1 = Date.now();
  // Now that it is known which towns are joined, lay the roads one after the other, each along the ones that are there already where that
  // is no long way round, and let it end where it meets them: two roads leave a town as one and part at a junction.
  G.used = new Uint8Array(G.cols * G.rows);
  const laid = new Laid(), roads = [];
  for (const e of edges.sort((x, y) => x.cost - y.cost)) {
    const rt = route(G, [nodes[e.a].lat, nodes[e.a].lon], [nodes[e.b].lat, nodes[e.b].lon]), pts = rt ? tidy(G, rt.path) : e.pts;
    const D = densify(pts.map(([la, lo]) => dirOfGeo(la, lo)), 8);
    for (const part of laid.merge(D)) { laid.add(part); roads.push({ a: e.a, b: e.b, dirs: part }); }
    for (const d of D) { const [la, lo] = geoOfDir(d[0], d[1], d[2]), [r, c] = G.rc(la, lo); if (G.inside(r, c)) G.used[r * G.cols + c] = 1; }
  }
  // Places without a town (o.stops) get a road of their own to the nearest road they can reach.
  const alone = []; for (const q of o.stops || []) {
    const d = dirOfGeo(q.lat, q.lon), near = laid.nearest(d, q.reach || 600 * GROWN); let best = null;
    for (const p of near) { const [la, lo] = geoOfDir(p[0], p[1], p[2]), rt = route(G, [q.lat, q.lon], [la, lo], 60000); if (rt && (!best || rt.cost < best.cost)) best = rt; }
    if (!best) { alone.push({ q, d }); continue; }
    const by = laid.close(d); if (by) { const part = densify([d, by[1]], 8); laid.add(part); roads.push({ stop: q.id, dirs: part, kind: q.kind, w: q.w }); continue; }   // a road passes by just there
    for (const part of laid.whole(d, densify(tidy(G, best.path).map(([la, lo]) => dirOfGeo(la, lo)), 8))) { laid.add(part); roads.push({ stop: q.id, dirs: part, kind: q.kind, w: q.w }); }
  }
  // Two places so close that no road fits between them (places keep other roads out): their ends meet straight across, or reach the nearest road, over dry ground that is not steep.
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * R, dry = L => L.every((p, i) => { const h = heightDir(...p); return h > WATER + 0.6 && (!i || Math.abs(h - heightDir(...L[i - 1])) < 2.4); });
  const joined = new Set(); for (const { q, d } of alone) {
    let best = null, len = 260; for (const c of [...alone.filter(e => e.q !== q).map(e => e.d), ...laid.nearest(d, len)]) { const l = far(c, d); if (l < len && l > 1) { const L = densify([d, c], 8); if (dry(L)) { best = L; len = l; } } }
    if (best) { laid.add(best); roads.push({ stop: q.id, dirs: best, kind: q.kind, w: q.w }); joined.add(q); }
  }
  // Still alone: a longer way, along the rims of the places and over snowy passes if need be, to the nearest road or to another end that is alone.
  const left = alone.filter(e => !joined.has(e.q)); if (left.length) {
    const H = new RouteGrid(box, res, true);
    for (const e of left) {
      if (joined.has(e.q)) continue; const aims = [...left.filter(x => x !== e && x.q.id !== e.q.id && !joined.has(x.q) && far(x.d, e.d) < 1000 * GROWN).map(x => ({ d: x.d, x })), ...laid.nearest(e.d, 700 * GROWN, 5, 90).map(d => ({ d }))].sort((a, b) => far(a.d, e.d) - far(b.d, e.d)).slice(0, 6); let best = null, aim = null;
      for (const a of aims) { const rt = route(H, [e.q.lat, e.q.lon], geoOfDir(...a.d).slice(0, 2), 60000); if (rt && rt.cost < 16000 && (!best || rt.cost < best.cost)) { best = rt; aim = a; } }
      if (!best) continue; joined.add(e.q); if (aim.x) joined.add(aim.x.q);
      for (const part of laid.whole(e.d, densify(tidy(H, best.path).map(([la, lo]) => dirOfGeo(la, lo)), 8))) { laid.add(part); roads.push({ stop: e.q.id, dirs: part, kind: e.q.kind, w: e.q.w }); }
    }
  }
  return { edges, roads, ms: Date.now() - t0, ms1: t1 - t0, candidates: cand.length, routed: routed.length };
}

// What still hangs together with nothing else, once every road is laid (the places' own ones, too): the smaller piece gets a road to the nearest bigger one it can reach over land, if need be along the rim of a
// place or over a pass. roads: [{ pts, kind }], towns: [{ d, r }] (a town joins the roads that come within r metres), ends: [{ d, kind, w }] where a piece may go on. Gives back the new roads.
export function joinRest(roads, towns, ends, box, res = 0.25 / GROWN) {
  const C = 16, key = p => p.map(v => Math.floor(v * R / C)).join(), cells = new Map(), par = [...roads, ...towns].map((_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, one = (a, b) => { par[f(a)] = f(b); };
  const near = (p, r) => { const c = p.map(v => Math.floor(v * R / C)), n = Math.ceil(r / C), out = []; for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) for (const e of cells.get([c[0] + x, c[1] + y, c[2] + z].join()) || []) if (gone(e[1], p) < r) out.push(e); return out; };
  const put = (i, pts) => { for (const p of pts) { for (const [j] of near(p, 10)) one(i, j); const k = key(p); (cells.get(k) || cells.set(k, []).get(k)).push([i, p]); } };
  roads.forEach((l, i) => { if (l.kind !== 'rail' && l.kind !== 'foot') put(i, l.pts); });
  towns.forEach((t, k) => { for (const [j] of near(t.d, t.r)) one(roads.length + k, j); });
  const G = new RouteGrid(box, res, true), out = [], ll = d => geoOfDir(d[0], d[1], d[2]).slice(0, 2), cell = d => { const [r, c] = G.rc(...ll(d)); return r * G.cols + c; }, can = (a, b) => G.reach(cell(a), cell(b));
  const from = [...ends.map(e => ({ ...e, i: near(e.d, 14)[0]?.[0] })), ...towns.map((t, k) => ({ d: t.d, kind: 'road', w: 7, i: roads.length + k }))].filter(e => e.i !== undefined);
  for (let pass = 0; pass < 3; pass++) {
    const size = new Map(); par.forEach((_, i) => size.set(f(i), (size.get(f(i)) || 0) + 1)); let some = false;
    for (const c of [...size.keys()].sort((a, b) => size.get(a) - size.get(b))) {
      if (f(c) !== c || size.get(c) > 60) continue; let best = null, laid = null;
      for (const e of from) {
        if (f(e.i) !== c) continue; const others = new Laid(); for (const l of cells.values()) for (const [j, p] of l) if (f(j) !== c && gone(p, e.d) < 1000) others.add([p]);
        for (const p of others.nearest(e.d, e.kind === 'road' ? 900 : 420, 5, 90, p => can(e.d, p))) { const rt = route(G, ll(e.d), ll(p), 60000); if (rt && rt.cost < 14000 && (!best || rt.cost < best.cost)) { best = { ...rt, e }; laid = others; } }
      }
      if (!best) continue;
      for (const part of laid.whole(best.e.d, densify(tidy(G, best.path).map(([la, lo]) => dirOfGeo(la, lo)), 8))) { const i = par.length; par.push(i); put(i, part); out.push({ pts: part, kind: best.e.kind, w: best.e.w }); one(i, best.e.i); }
      some = true;
    }
    if (!some) break;
  }
  return out;
}

export const WORLD = { lat0: -56.5, lat1: 73, lon0: -180, lon1: 180 };
export const SOUTH_AMERICA = { lat0: -56.5, lat1: 13.5, lon0: -82.5, lon1: -33.5 };
export const inBox = (box, lat, lon) => lat >= box.lat0 && lat <= box.lat1 && lon >= box.lon0 && lon <= box.lon1;
export { geoOfDir };
