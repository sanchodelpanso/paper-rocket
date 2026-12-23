// Street network, blocks and lots from a tensor field: a JavaScript port of the core of ProbableTrain's MapGenerator
// (https://github.com/ProbableTrain/MapGenerator, src/ts/impl), which follows Chen et al., "Interactive Procedural
// Street Modeling" (SIGGRAPH 2008).
//
// Copyright (C) the MapGenerator authors; this port and its changes for Paper Rocket, 2026.
// This file is free software under the GNU Lesser General Public License, version 3 or later (COPYING.LESSER and
// COPYING in this folder). It is kept as a separate module so it can be replaced.
//
// What it does, as in the original: a tensor field (grid and radial basis fields, plus rotational noise) gives two
// directions at every point; streamlines are traced along them in three tiers (main, major, minor roads), each tier
// keeping its own spacing (dsep to seed, dtest to stop) and joining dangling ends to nearby roads (dlookahead,
// joinangle). The roads become a graph (nodes at every vertex and crossing); walking the graph always turning right
// finds the blocks; blocks are shrunk away from the roads and split along their longest side into lots.
//
// Changes from the original: plain JS with {x, y} points and no dependencies (isect, d3-quadtree, jsts, polyk,
// simplify-js, simplex-noise replaced by small local versions); a seeded random source instead of Math.random; an
// onLand(x, y) callback instead of sea and river polygons; basis fields summed with unit-length tensors (the original
// doubled earlier fields and let radial ones grow with distance); RK4 samples aligned to the first sample's sign;
// graph built from known segment crossings instead of a quadtree walk; shrinking by per-edge offsets (each block edge
// is pushed in by its own road's half width) instead of a jsts buffer; slicing by half-plane clipping instead of
// PolyK.Slice.

// ---- small vector helpers ---------------------------------------------------------------------------------------
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a, k) => ({ x: a.x * k, y: a.y * k });
const dot = (a, b) => a.x * b.x + a.y * b.y;
const len = a => Math.hypot(a.x, a.y);
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const angleBetween = (a, b) => { let t = Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x); if (t > Math.PI) t -= 2 * Math.PI; else if (t <= -Math.PI) t += 2 * Math.PI; return t; };

// Smooth 2D value noise in -1..1 (stands in for simplex noise in the rotational noise).
function valueNoise(rng) {
  const P = new Float32Array(512); for (let i = 0; i < 512; i++) P[i] = rng() * 2 - 1;
  const h = (i, j) => P[((i * 73856093) ^ (j * 19349663)) & 511];
  const s = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = s(x - i), fy = s(y - j);
    const a = h(i, j) + (h(i + 1, j) - h(i, j)) * fx, b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * fx;
    return a + (b - a) * fy;
  };
}

// ---- tensor field -----------------------------------------------------------------------------------------------
// A field of basis fields: { type: 'grid', x, y, size, decay, theta } or { type: 'radial', x, y, size, decay }.
// sample(p) returns the major direction angle, or null where the field is degenerate (off land, or no field).
export class TensorField {
  constructor(rng, onLand) { this.fields = []; this.onLand = onLand; this.noise = valueNoise(rng); this.noiseSize = 0; this.noiseAngle = 0; }
  addGrid(x, y, size, decay, theta) { this.fields.push({ type: 'grid', x, y, size, decay, theta }); }
  addRadial(x, y, size, decay) { this.fields.push({ type: 'radial', x, y, size, decay }); }
  globalNoise(size, angleDeg) { this.noiseSize = size; this.noiseAngle = angleDeg; }
  weight(f, p) { const n = Math.hypot(p.x - f.x, p.y - f.y) / f.size; return f.decay === 0 && n >= 1 ? 0 : Math.max(0, 1 - n) ** f.decay; }
  theta(p) {
    if (!this.onLand(p.x, p.y)) return null;
    let a = 0, b = 0;
    for (const f of this.fields) {
      const w = this.weight(f, p); if (!w) continue;
      if (f.type === 'grid') { a += Math.cos(2 * f.theta) * w; b += Math.sin(2 * f.theta) * w; }
      else { const tx = p.x - f.x, ty = p.y - f.y, m = tx * tx + ty * ty || 1; a += (ty * ty - tx * tx) / m * w; b += (-2 * tx * ty) / m * w; }
    }
    if (!this.fields.length) return 0;
    if (Math.abs(a) + Math.abs(b) < 1e-9) return null;
    let t = Math.atan2(b, a) / 2;
    if (this.noiseAngle) t += this.noise(p.x / this.noiseSize, p.y / this.noiseSize) * this.noiseAngle * Math.PI / 180;
    return t;
  }
  dir(p, major) { const t = this.theta(p); if (t === null) return null; const a = major ? t : t + Math.PI / 2; return { x: Math.cos(a), y: Math.sin(a) }; }
}

// RK4 along the field (major or minor), step dstep; null at a degenerate point.
function integrate(field, p, major, dstep) {
  const k1 = field.dir(p, major); if (!k1) return null;
  const al = k => (k && dot(k, k1) < 0 ? mul(k, -1) : k);
  const k23 = al(field.dir({ x: p.x + dstep / 2, y: p.y + dstep / 2 }, major)) || k1;
  const k4 = al(field.dir({ x: p.x + dstep, y: p.y + dstep }, major)) || k1;
  return mul(add(add(k1, mul(k23, 4)), k4), dstep / 6);
}

// ---- grid storage of road samples ------------------------------------------------------------------------------
class GridStorage {
  constructor(origin, size, dsep) { this.o = origin; this.dsep = dsep; this.n = Math.max(1, Math.ceil(size / dsep)); this.cells = new Map(); }
  key(v) { const i = Math.floor((v.x - this.o.x) / this.dsep), j = Math.floor((v.y - this.o.y) / this.dsep); return [i, j]; }
  addSample(v) { const [i, j] = this.key(v), k = i * 65536 + j, c = this.cells.get(k); if (c) c.push(v); else this.cells.set(k, [v]); }
  addPolyline(l) { for (const v of l) this.addSample(v); }
  addAll(g) { for (const c of g.cells.values()) for (const v of c) this.addSample(v); }
  isValidSample(v, dSq) {
    const [i, j] = this.key(v);
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) {
      const c = this.cells.get((i + x) * 65536 + j + y); if (!c) continue;
      for (const s of c) if (s !== v && d2(s, v) < dSq) return false;
    }
    return true;
  }
  nearby(v, dist) {
    const r = Math.ceil(dist / this.dsep - 0.5), [i, j] = this.key(v), out = [];
    for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) { const c = this.cells.get((i + x) * 65536 + j + y); if (c) out.push(...c); }
    return out;
  }
}

// Ramer–Douglas–Peucker simplification (keeps the ends).
function simplify(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]], t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop(); let best = -1, bd = t2;
    const A = pts[a], B = pts[b], ab = sub(B, A), l2 = dot(ab, ab) || 1e-9;
    for (let i = a + 1; i < b; i++) {
      const t = Math.max(0, Math.min(1, dot(sub(pts[i], A), ab) / l2)), q = add(A, mul(ab, t)), dd = d2(pts[i], q);
      if (dd > bd) { bd = dd; best = i; }
    }
    if (best >= 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// ---- streamlines (one road tier) --------------------------------------------------------------------------------
// params: dsep, dtest, dstep, dcirclejoin, dlookahead, joinangle (rad), pathIterations, seedTries, simplifyTolerance,
// collideEarly. origin/size: the square domain.
export class Streamlines {
  constructor(field, origin, size, params, rng) {
    this.field = field; this.o = origin; this.size = size; this.rng = rng;
    this.p = { ...params, dtest: Math.min(params.dtest, params.dsep) };
    this.sq = Object.fromEntries(Object.entries(this.p).map(([k, v]) => [k, v * v]));
    this.major = new GridStorage(origin, size, this.p.dsep); this.minor = new GridStorage(origin, size, this.p.dsep);
    this.lines = { true: [], false: [] }; this.all = []; this.simple = [];
  }
  grid(major) { return major ? this.major : this.minor; }
  addExisting(s) { this.major.addAll(s.major); this.minor.addAll(s.minor); }
  // Seed lines at given points first (e.g. a road coming into town), then fill the domain.
  seedAt(points, major) { for (const p of points) if (this.valid(major, p, this.sq.dsep)) this.make(major, p); }
  inBounds(v) { return v.x >= this.o.x && v.y >= this.o.y && v.x < this.o.x + this.size && v.y < this.o.y + this.size; }
  // The spacing test first: it is cheap, and onLand reads the ground.
  valid(major, p, dSq, both = false) { return this.grid(major).isValidSample(p, dSq) && (!both || this.grid(!major).isValidSample(p, dSq)) && this.field.onLand(p.x, p.y); }
  createAll() {
    let major = true;
    while (this.createOne(major)) major = !major;
    this.joinDangling();
  }
  seed(major) {
    for (let i = 0; i <= this.p.seedTries; i++) {
      // Inside the disc p.seedRadius round the domain's middle when given (the original drew from the whole square).
      const r0 = this.p.seedRadius, a = this.rng() * Math.PI * 2, q = Math.sqrt(this.rng()) * (r0 || 0);
      const s = r0 ? { x: this.o.x + this.size / 2 + Math.cos(a) * q, y: this.o.y + this.size / 2 + Math.sin(a) * q }
        : { x: this.o.x + this.rng() * this.size, y: this.o.y + this.rng() * this.size };
      if (this.valid(major, s, this.sq.dsep)) return s;
    }
    return null;
  }
  createOne(major) { const s = this.seed(major); if (!s) return false; this.make(major, s); return true; }
  make(major, seed) {
    const line = this.integrateLine(seed, major);
    if (line.length > 5) { this.grid(major).addPolyline(line); this.lines[major].push(line); this.all.push(line); }
  }
  turned(seed, dir0, p, dir) {
    if (dot(dir0, dir) < 0) { const perp = { x: dir0.y, y: -dir0.x }, left = dot(sub(p, seed), perp) < 0, up = dot(dir, perp) > 0; return left === up; }
    return false;
  }
  step(S, major, both) {
    if (!S.valid) return;
    S.line.push(S.prev);
    const nd = integrate(this.field, S.prev, major, this.p.dstep);
    if (!nd || dot(nd, nd) < 0.01 * this.p.dstep * this.p.dstep) { S.valid = false; return; }
    const dir = dot(nd, S.dir) < 0 ? mul(nd, -1) : nd, next = add(S.prev, dir);
    if (this.inBounds(next) && this.valid(major, next, this.sq.dtest, both) && !this.turned(S.seed, S.dir0, next, dir)) { S.prev = next; S.dir = dir; }
    else { S.line.push(next); S.valid = false; }
  }
  integrateLine(seed, major) {
    const both = this.rng() < this.p.collideEarly, d = integrate(this.field, seed, major, this.p.dstep);
    if (!d) return [];
    const F = { seed, dir0: d, line: [seed], dir: d, prev: add(seed, d), valid: true }, nd = mul(d, -1);
    const B = { seed, dir0: nd, line: [], dir: nd, prev: add(seed, nd), valid: true };
    F.valid = this.inBounds(F.prev); B.valid = this.inBounds(B.prev);
    let escaped = false;
    for (let count = 0; count < this.p.pathIterations && (F.valid || B.valid); count++) {
      this.step(F, major, both); this.step(B, major, both);
      const dd = d2(F.prev, B.prev);
      if (!escaped && dd > this.sq.dcirclejoin) escaped = true;
      if (escaped && dd <= this.sq.dcirclejoin) { F.line.push(F.prev, B.prev); B.line.push(B.prev); break; }   // a closed loop
    }
    return B.line.reverse().concat(F.line);
  }
  // Extend loose ends forward to the nearest road ahead (within dlookahead and joinangle).
  bestNext(point, prevPoint) {
    const near = this.major.nearby(point, this.p.dlookahead).concat(this.minor.nearby(point, this.p.dlookahead));
    const dir = sub(point, prevPoint);
    let best = null, bd = Infinity;
    for (const s of near) {
      if (s === point || s === prevPoint || (s.x === point.x && s.y === point.y)) continue;
      const diff = sub(s, point); if (dot(diff, dir) < 0) continue;
      const dist = d2(point, s);
      if (dist < 2 * this.sq.dstep) { best = s; break; }
      if (Math.abs(angleBetween(dir, diff)) < this.p.joinangle && dist < bd) { bd = dist; best = s; }
    }
    if (best) { const l = len(dir) || 1; best = add(best, mul(dir, this.p.simplifyTolerance * 4 / l)); }   // overshoot a little, so the joint is a real crossing
    return best;
  }
  between(a, b) {
    const n = Math.floor(Math.sqrt(d2(a, b)) / this.p.dstep), out = [];
    for (let i = 1; i <= n; i++) { const q = add(a, mul(sub(b, a), i / n)); if (!integrate(this.field, q, true, this.p.dstep)) break; out.push(q); }
    return out;
  }
  joinDangling() {
    for (const major of [true, false]) for (const l of this.lines[major]) {
      const a = l[0], z = l[l.length - 1];
      if (a.x === z.x && a.y === z.y) continue;
      const s = this.bestNext(l[0], l[Math.min(4, l.length - 1)]);
      if (s) for (const p of this.between(l[0], s)) { l.unshift(p); this.grid(major).addSample(p); }
      const e = this.bestNext(l[l.length - 1], l[Math.max(0, l.length - 5)]);
      if (e) for (const p of this.between(l[l.length - 1], e)) { l.push(p); this.grid(major).addSample(p); }
    }
    this.simple = this.all.map(l => simplify(l, this.p.simplifyTolerance));
  }
}

// ---- graph ------------------------------------------------------------------------------------------------------
// roads: [{ pts: [{x,y}], cls }]. Nodes at every vertex and every crossing; edges carry the road's class.
export function buildGraph(roads) {
  const segs = [];
  roads.forEach((r, ri) => { for (let i = 0; i < r.pts.length - 1; i++) segs.push({ a: r.pts[i], b: r.pts[i + 1], ri, i, cls: r.cls, cuts: [] }); });
  // Crossings, found with a coarse grid of segment boxes.
  const C = 20, cells = new Map();
  segs.forEach((s, k) => {
    const x0 = Math.floor(Math.min(s.a.x, s.b.x) / C), x1 = Math.floor(Math.max(s.a.x, s.b.x) / C), y0 = Math.floor(Math.min(s.a.y, s.b.y) / C), y1 = Math.floor(Math.max(s.a.y, s.b.y) / C);
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const key = i * 65536 + j, l = cells.get(key); if (l) l.push(k); else cells.set(key, [k]); }
  });
  const seen = new Set(), crossings = [], along = roads.map(() => []);
  for (const l of cells.values()) for (let p = 0; p < l.length; p++) for (let q = p + 1; q < l.length; q++) {
    const i = Math.min(l[p], l[q]), j = Math.max(l[p], l[q]), key = i * 1e6 + j;
    if (seen.has(key)) continue; seen.add(key);
    const s = segs[i], t = segs[j];
    if (s.ri === t.ri && Math.abs(s.i - t.i) < 2) continue;      // neighbours on one road share a vertex
    const r = sub(s.b, s.a), u = sub(t.b, t.a), den = r.x * u.y - r.y * u.x;
    if (Math.abs(den) < 1e-9) continue;
    const w = sub(t.a, s.a), ta = (w.x * u.y - w.y * u.x) / den, tb = (w.x * r.y - w.y * r.x) / den;
    if (ta < -1e-6 || ta > 1 + 1e-6 || tb < -1e-6 || tb > 1 + 1e-6) continue;
    const pt = add(s.a, mul(r, ta)); s.cuts.push([ta, pt]); t.cuts.push([tb, pt]); crossings.push(pt);
    along[s.ri].push(s.i + ta); along[t.ri].push(t.i + tb);
  }
  // Nodes, merged within 1 cm.
  const nodes = [], byKey = new Map();
  const node = p => {
    const key = Math.round(p.x * 100) + ',' + Math.round(p.y * 100);
    let n = byKey.get(key); if (!n) { n = { value: { x: p.x, y: p.y }, nb: new Map(), id: nodes.length }; nodes.push(n); byKey.set(key, n); }
    return n;
  };
  const rank = { main: 3, major: 2, minor: 1 };
  const link = (a, b, cls) => { if (a === b) return; const o = a.nb.get(b); if (!o || rank[cls] > rank[o]) { a.nb.set(b, cls); b.nb.set(a, cls); } };
  for (const s of segs) {
    const pts = [[0, s.a], ...s.cuts.sort((x, y) => x[0] - y[0]), [1, s.b]].map(([, p]) => node(p));
    for (let k = 0; k < pts.length - 1; k++) link(pts[k], pts[k + 1], s.cls);
  }
  return { nodes, crossings, along };
}

// Cut a road back to its first and last crossing (positions from buildGraph: segment index + fraction), so a
// street ends where it meets another street instead of running on into a field. null if it crosses fewer than two.
export function trimToCrossings(pts, cuts, keepStart = false, keepEnd = false) {
  if (pts.length < 2) return null;
  if (cuts.length < (keepStart || keepEnd ? 1 : 2)) return keepStart && keepEnd ? pts : null;
  const last = pts.length - 1, cl = u => Math.max(0, Math.min(last, u));
  const lo = keepStart ? 0 : cl(Math.min(...cuts)), hi = keepEnd ? last : cl(Math.max(...cuts));
  if (hi - lo < 1e-3) return null;
  const at = u => { const i = Math.min(pts.length - 2, Math.floor(u)), t = u - i; return add(pts[i], mul(sub(pts[i + 1], pts[i]), t)); };
  const out = [at(lo)];
  for (let i = Math.floor(lo) + 1; i <= Math.ceil(hi) - 1; i++) if (i > lo && i < hi) out.push(pts[i]);
  out.push(at(hi));
  return out;
}

// Remove dead-end chains (they cannot bound a block).
function pruneDangling(nodes) {
  const adj = new Map(nodes.map(n => [n, new Map(n.nb)]));
  const stack = nodes.filter(n => adj.get(n).size === 1);
  while (stack.length) {
    const n = stack.pop(), a = adj.get(n); if (a.size !== 1) continue;
    const [m] = a.keys(); a.clear(); adj.get(m).delete(n);
    if (adj.get(m).size === 1) stack.push(m);
  }
  return adj;
}

// ---- blocks: walk the graph turning right at every junction -------------------------------------------------------
// Returns polygons as [{ pts: [{x,y}], cls: [edge classes] }] (one class per edge, edge i from pts[i] to pts[i+1]).
export function findBlocks(graph, maxLength = 120) {
  const adj = pruneDangling(graph.nodes), out = [], used = new Set();
  const edgeKey = (a, b) => a.id * 1e6 + b.id;
  const rightmost = (from, to) => {
    const back = sub(from.value, to.value), ta = Math.atan2(back.y, back.x);
    let best = null, bt = Infinity;
    for (const n of adj.get(to).keys()) {
      if (n === from) continue;
      const v = sub(n.value, to.value); let a = Math.atan2(v.y, v.x) - ta; if (a < 0) a += Math.PI * 2;
      if (a < bt) { bt = a; best = n; }
    }
    return best;
  };
  for (const start of graph.nodes) {
    const nbs = adj.get(start); if (!nbs || nbs.size < 2) continue;
    for (const next of nbs.keys()) {
      if (used.has(edgeKey(start, next))) continue;
      const path = [start, next];
      let ok = false;
      while (path.length <= maxLength) {
        const n = rightmost(path[path.length - 2], path[path.length - 1]);
        if (!n) break;
        if (n === start && path.length > 2) { ok = true; break; }
        if (path.includes(n)) break;
        path.push(n);
      }
      if (!ok) continue;
      let fresh = true;
      for (let i = 0; i < path.length; i++) if (used.has(edgeKey(path[i], path[(i + 1) % path.length]))) fresh = false;
      if (!fresh) continue;
      for (let i = 0; i < path.length; i++) used.add(edgeKey(path[i], path[(i + 1) % path.length]));
      out.push({ pts: path.map(n => ({ ...n.value })), cls: path.map((n, i) => adj.get(n).get(path[(i + 1) % path.length]) || n.nb.get(path[(i + 1) % path.length])) });
    }
  }
  // Turning right traces the inner faces one way round and the outer face (one per connected piece) the other way:
  // keep the orientation most faces have.
  const signed = out.map(p => signedArea(p.pts)), pos = signed.filter(a => a > 0).length, neg = signed.filter(a => a < 0).length;
  const keepPositive = pos >= neg;
  return out.filter((p, i) => (signed[i] > 0) === keepPositive && Math.abs(signed[i]) > 1)
    .map(p => (signedArea(p.pts) < 0 ? { pts: p.pts.slice().reverse(), cls: p.cls.slice(0, -1).reverse().concat(p.cls.slice(-1)) } : p));
}

// ---- polygon tools -----------------------------------------------------------------------------------------------
export function signedArea(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; } return s / 2; }
export const area = p => Math.abs(signedArea(p));
export function inside(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
// Drop near-duplicate and near-collinear vertices (keeps edge classes aligned).
export function clean(poly, cls, tol = 0.4) {
  let P = poly.map((p, i) => ({ p, c: cls ? cls[i] : null }));
  for (let pass = 0; pass < 3; pass++) {
    const out = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[(i - 1 + P.length) % P.length].p, b = P[i].p, c = P[(i + 1) % P.length].p;
      const ab = sub(b, a), bc = sub(c, b), lab = len(ab), lbc = len(bc);
      if (lab < tol) continue;
      const cross = Math.abs(ab.x * bc.y - ab.y * bc.x) / (lab * lbc || 1);
      if (cross < 0.05 && dot(ab, bc) > 0) { if (out.length) out[out.length - 1].c = out[out.length - 1].c ?? P[i].c; continue; }
      out.push(P[i]);
    }
    P = out; if (P.length < 3) return null;
  }
  return { pts: P.map(q => q.p), cls: P.map(q => q.c) };
}
// Push each edge of a counter-clockwise polygon inwards by its own distance (dist[i] for edge i); null if it folds.
export function inset(poly, dist) {
  const n = poly.length, lines = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], e = sub(b, a), l = len(e) || 1, nIn = { x: -e.y / l, y: e.x / l }, d = typeof dist === 'number' ? dist : dist[i];
    lines.push({ p: add(a, mul(nIn, d)), e });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const L0 = lines[(i - 1 + n) % n], L1 = lines[i], den = L0.e.x * L1.e.y - L0.e.y * L1.e.x;
    if (Math.abs(den) < 1e-9) { out.push(L1.p); continue; }
    const w = sub(L1.p, L0.p), t = (w.x * L1.e.y - w.y * L1.e.x) / den;
    out.push(add(L0.p, mul(L0.e, t)));
  }
  // Valid only if it kept its orientation, every edge kept its direction, and it lies inside the original.
  if (signedArea(out) <= 0.5) return null;
  for (let i = 0; i < n; i++) { const e0 = sub(poly[(i + 1) % n], poly[i]), e1 = sub(out[(i + 1) % n], out[i]); if (dot(e0, e1) <= 0) return null; }
  for (const p of out) if (!inside(p, poly)) return null;
  return out;
}
// The part of a polygon on the left of the line a→b (Sutherland–Hodgman against one half-plane).
function clipHalf(poly, a, b) {
  const side = p => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x), out = [];
  for (let i = 0; i < poly.length; i++) {
    const P = poly[i], Q = poly[(i + 1) % poly.length], sp = side(P), sq = side(Q);
    if (sp >= 0) out.push(P);
    if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push(add(P, mul(sub(Q, P), t))); }
  }
  return out;
}
// Split a polygon along its longest side, at 40–60 % of it, until pieces are under 2 × minArea. Thin slivers
// (area / perimeter² < 0.04) are dropped, as in the original.
export function subdivide(p, minArea, rng) {
  const A = area(p); if (A < 0.5 * minArea) return [];
  let best = 0, ls = [p[0], p[1]], per = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.sqrt(d2(a, b)); per += l; if (l > best) { best = l; ls = [a, b]; } }
  if (A / (per * per) < 0.04) return [];
  if (A < 2 * minArea) return [p];
  const k = 0.4 + rng() * 0.2, mid = add(ls[0], mul(sub(ls[1], ls[0]), k)), e = sub(ls[1], ls[0]), perp = { x: -e.y, y: e.x };
  const a = mid, b = add(mid, perp);
  const L = clipHalf(p, a, b), R = clipHalf(p, b, a);
  if (L.length < 3 || R.length < 3) return [p];
  return [...subdivide(L, minArea, rng), ...subdivide(R, minArea, rng)];
}
