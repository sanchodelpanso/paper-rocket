// Bridges: wherever a road runs over a river, a lake or an arm of the sea, it climbs a short ramp and crosses on a bridge.
// Highways (towns.js) get pale stone arches with parapets, the farm tracks round the home field (world3d.js) timber trestles.
// A RoadLine is one whole road: it finds the water under it once (lazily) and then tells how high the road lies anywhere along
// it, so the ribbon and the bridge agree, also where a road is cut into one piece per tile. Scenery only, without colliders.
import * as THREE from 'three';
import { R, WATER, inlandDir } from '../sim/planet.js';
import { frameAt } from '../sim/townplan.js';

const C = Object.fromEntries(Object.entries({
  wall: '#dccdb0', ring: '#c3ad88', cap: '#f1e7d2', pier: '#d0bf9f', under: '#9c8c72', post: '#e8dcc2',
  beam: '#a8774a', rail: '#c08d59', leg: '#8f6640', dirt: '#c9ad72',
}).map(([k, v]) => [k, new THREE.Color(v)]));
const PLANKS = ['#cfa06c', '#c39460', '#d8ad79', '#bb8b58'].map(c => new THREE.Color(c));
const LIFT = 0.2;          // how far a road's surface lies over the height given by at() (towns.js, LIFT.road)
const SLOPE = 0.2;         // how steeply a road climbs onto the deck of another one that it joins
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const unit = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };

// Roads that meet, cross or run side by side over water: each looks up the others near it (joints), takes the height of the highest
// deck there, and builds no wall across another's lane. Fill `lines` with all the roads that can meet.
export class RoadNet {
  constructor() { this.lines = []; this.cells = null; }
  add(line) { line.net = this; this.lines.push(line); return line; }
  key(d, x = 0, y = 0, z = 0) { return ((Math.floor(d[0] * R / 32) + x + 1024) * 2048 + Math.floor(d[1] * R / 32) + y + 1024) * 2048 + Math.floor(d[2] * R / 32) + z + 1024; }
  // fn(road, point) for the points of all roads in the cells round a place.
  near(d, fn) {
    if (!this.cells) { this.cells = new Map(); this.lines.forEach((l, k) => l.pts.forEach((p, i) => { const q = this.key(p), c = this.cells.get(q); if (c) c.push(k, i); else this.cells.set(q, [k, i]); })); }
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) { const c = this.cells.get(this.key(d, x, y, z)); if (c) for (let k = 0; k < c.length; k += 2) fn(c[k], c[k + 1]); }
  }
  // Stretches where another road lies within ~26 m of this one: { line, s0, s1 (along this road), i0, i1 (the other's points) }.
  joints(L) {
    const out = [], open = new Map(), near = (26 / R) ** 2;
    L.pts.forEach((p, n) => {
      this.near(p, (k, i) => {
        const o = this.lines[k]; if (o === L) return; const q = o.pts[i]; if ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2 > near) return;
        let j = open.get(o); if (!j || n - j.n > 2) { j = { line: o, s0: L.cum[n] - 12, i0: i, i1: i }; open.set(o, j); out.push(j); }
        j.n = n; j.s1 = L.cum[n] + 12; j.i0 = Math.min(j.i0, i - 1); j.i1 = Math.max(j.i1, i + 1);
      });
    });
    for (const j of out) { j.i0 = Math.max(0, j.i0); j.i1 = Math.min(j.line.pts.length - 1, j.i1); j.over = j.line.spans.some(b => b.s0 - 40 < j.line.cum[j.i1] && b.s1 + 40 > j.line.cum[j.i0]); }
    return out;
  }
  // Does a road pass over this spot (its ground g high) on a bridge or a ramp? Then nothing may stand there.
  over(d, g) {
    const seen = new Set(); this.near(d, k => seen.add(k));
    for (const k of seen) { const l = this.lines[k]; if (!l.spans.length) continue; const n = l.nearest(d); if (n.off < l.half + 1 && l.own(n.s, g) > g + 0.3) return true; }
    return false;
  }
  // The raised stretches (bridges with their ramps) within r metres of a place, for the streets of a town: see onto().
  raised(c, r) {
    const out = [], near = (r / R) ** 2, by = p => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2 < near;
    for (const line of this.lines) if (line.pts.some(by)) for (const b of line.spans) {
      const { cum } = line, n = cum.length - 1; let i0 = 0, i1 = n; while (i0 < n && cum[i0 + 1] < b.s0 - 40) i0++; while (i1 > 0 && cum[i1 - 1] > b.s1 + 40) i1--;
      if (line.pts.slice(i0, i1 + 1).some(by)) out.push({ line, i0, i1 });
    }
    return out;
  }
}
// How high a road `half` metres wide to each side lies at a place d with its ground at g, when raised roads (`list`) run near: as high as
// their decks where the two overlap, and down a ramp from there.
export function onto(list, d, g, half) {
  let y = g;
  for (const j of list) { const n = j.line.nearest(d, j.i0, j.i1), off = n.off - j.line.half - half; if (off < 26) y = Math.max(y, j.line.own(n.s, g) - Math.max(0, off) * SLOPE); }
  return y;
}
export class RoadLine {
  // pts: unit directions along the road; half: half its width (m); ground(x, y, z): the height of the drawn ground.
  constructor(pts, half, ground) {
    this.pts = pts; this.half = half; this.ground = (d) => ground(d[0], d[1], d[2]); this.cum = new Float64Array(pts.length);
    for (let i = 1; i < pts.length; i++) this.cum[i] = this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]) * R;
    this.length = this.cum[pts.length - 1];
  }
  // The place s metres along, moved o metres to the side.
  dir(s, o = 0) {
    const { pts, cum } = this; let a = 0, b = pts.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= s) a = m; else b = m; }
    const t = clamp((s - cum[a]) / (cum[b] - cum[a] || 1), 0, 1), p = pts[a], q = pts[b], d = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    if (o) { const n = this.side(s), k = o / R; d[0] += n[0] * k; d[1] += n[1] * k; d[2] += n[2] * k; }
    return unit(d);
  }
  // Unit vector to the road's left, from the way it runs over a few metres (so it turns smoothly through a bend).
  side(s) { const a = this.dir(clamp(s - 3, 0, this.length)), b = this.dir(clamp(s + 3, 0, this.length)); return unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]); }

  // The bridges: { s0, s1 (its ends), y0, y1 (the road's height there), rise (of the arch in between), ramp (slope of its ramps),
  // up0, up1: [slope, metres] from each end to the top of the bank, before the ramp goes down (see own) }.
  get spans() {
    if (this._spans) return this._spans;
    const { half, length, ground, cum, pts } = this, runs = [];
    const wet = d => { const w = inlandDir(d[0], d[1], d[2]); return !!w && w.d < 0.3 || ground(d) < WATER + 0.15; };
    const far = (d, gap) => { const w = inlandDir(d[0], d[1], d[2]); return (!w || w.d > gap + half + 2) && ground(d) > WATER + 0.8; };   // no water near: nothing to look at closely
    for (let i = 1; i < pts.length; i++) {
      const gap = cum[i] - cum[i - 1]; if (far(pts[i - 1], gap) && far(pts[i], gap)) continue;
      for (let s = cum[i - 1]; s < cum[i]; s += 1.5) {
        if (![0, -half, half].some(o => wet(this.dir(s, o)))) continue;
        const last = runs[runs.length - 1]; if (last && s - last[1] < 16) last[1] = s; else runs.push([s, s]);   // over a sandbar or a small island it is one bridge
      }
    }
    this._spans = runs.map(([a, b]) => {
      const s0 = Math.max(0, a - 2.5), s1 = Math.min(length, b + 3.5), len = s1 - s0, top = s => Math.max(WATER, ...[0, -half, half].map(o => ground(this.dir(s, o))));
      const low = Math.max(WATER, Math.min(...[0.3, 0.5, 0.7].map(t => ground(this.dir(s0 + len * t))))), bank = g => g + clamp(1.5 - (g - low), 0.2, 1.3);
      let y0 = bank(top(s0)), y1 = bank(top(s1)), rise = Math.min(3, 0.035 * len);
      // Out of a deep valley the bridge starts higher, so that the road reaches the top of the bank without a cliff.
      const banks = [-1, 1].map(j => { const out = []; const end = j < 0 ? s0 : length - s1; for (let k = 2; k <= Math.min(26, end); k += 2) out.push([k, ground(this.dir(j < 0 ? s0 - k : s1 + k))]); if (end > 0.5 && end < 26) out.push([end, ground(this.dir(j < 0 ? 0 : length))]); return out; });
      for (const [k, g] of banks[0]) y0 = Math.max(y0, g - k * SLOPE);
      for (const [k, g] of banks[1]) y1 = Math.max(y1, g - k * SLOPE);
      // Room for the water under the middle: a higher arch first, then the whole bridge higher.
      let more = 0; for (let t = 0.2; t < 0.81; t += 0.1) { const lack = top(s0 + len * t) + 1.9 - (y0 + (y1 - y0) * t); more = Math.max(more, lack / (4 * t * (1 - t))); }
      if (more > rise) { const r = Math.min(more, 0.05 * len); y0 += (more - r) * 0.7; y1 += (more - r) * 0.7; rise = r; }
      const ramp = clamp(4 * rise / len, 0.08, 0.15), climb = (y, list) => list.reduce((a, [k, g]) => (g - y) / k > a[0] ? [(g - y) / k, k] : a, [-ramp, 0]);
      return { s0, s1, y0, y1, rise, ramp, up0: climb(y0, banks[0]), up1: climb(y1, banks[1]) };
    });
    return this._spans;
  }
  // The road's height (without its lift) s metres along, where the ground is g high: the ground itself, but for bridges and their ramps.
  // Other roads that meet it there take the same height (onto).
  deck(s, g) {
    const y = this.own(s, g), near = this.joints.filter(j => j.over && s > j.s0 && s < j.s1);
    return near.length ? Math.max(y, onto(near, this.dir(s), g, this.half)) : y;
  }
  get joints() { return this._joints ||= this.net ? this.net.joints(this) : []; }
  // Is a spot s metres along and o to the side in the lane of another road?
  taken(s, o, room = 0.4) { return this.joints.some(j => s > j.s0 && s < j.s1 && j.line.nearest(this.dir(s, o), j.i0, j.i1).off < j.line.half + room); }
  own(s, g) {   // its own bridges alone
    let y = g;
    for (const b of this.spans) {
      if (s < b.s0 - 40 || s > b.s1 + 40) continue;
      const t = (s - b.s0) / (b.s1 - b.s0);
      if (t >= 0 && t <= 1) y = Math.max(y, b.y0 + (b.y1 - b.y0) * t + b.rise * 4 * t * (1 - t));
      else { const far = t < 0 ? b.s0 - s : s - b.s1, [slope, k] = t < 0 ? b.up0 : b.up1; y = Math.max(y, (t < 0 ? b.y0 : b.y1) + Math.min(far, k) * slope - Math.max(0, far - k) * b.ramp); }
    }
    return y;
  }
  // How far a place (unit direction) lies from this road's middle line, and how far along that is. Only looks between the points i0 and i1.
  nearest(d, i0 = 0, i1 = this.pts.length - 1) {
    let best = 1e9, s = 0; const { pts, cum } = this;
    for (let i = i0; i < i1; i++) {
      const a = pts[i], b = pts[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2], t = clamp((wx * ux + wy * uy + wz * uz) / (ux * ux + uy * uy + uz * uz || 1e-12), 0, 1);
      const q = Math.hypot(wx - t * ux, wy - t * uy, wz - t * uz) * R; if (q < best) { best = q; s = cum[i] + (cum[i + 1] - cum[i]) * t; }
    }
    return { off: best, s };
  }
  middle(b) { return this.dir((b.s0 + b.s1) / 2); }
}

// Collects flat faces into one mesh; every face is turned to look along its hint `out` (a world vector).
class Faces {
  constructor() { this.pos = []; this.nor = []; this.col = []; }
  quad(a, b, c, d, out, color) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z); if (l < 1e-6) return;
    const f = x * out[0] + y * out[1] + z * out[2] < 0 ? -1 : 1; x *= f / l; y *= f / l; z *= f / l;
    for (const p of f > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) { this.pos.push(p[0], p[1], p[2]); this.nor.push(x, y, z); this.col.push(color.r, color.g, color.b); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of [['position', this.pos], ['normal', this.nor], ['color', this.col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
    g.computeBoundingSphere(); return g;
  }
}

// The bridges of a list of [RoadLine, span, 'stone' | 'timber'] as one geometry, or null.
export function bridgeGeometry(list) {
  if (!list.length) return null;
  const M = new Faces(); for (const [line, span, kind] of list) (kind === 'timber' ? timber : stone)(M, line, span);
  return M.pos.length ? M.geometry() : null;
}

// What both kinds need: points beside the road at a height, boxes standing on it, the road's surface, and where its ramps end.
function site(M, L, b) {
  const F = frameAt(L.middle(b)), up = F.c, cache = new Map();
  const at = s => { let q = cache.get(s); if (!q) { const d = L.dir(s), g = L.ground(d), n = L.side(s), t = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]]; cache.set(s, q = { d, n, t, y: L.deck(s, g) + LIFT }); } return q; };
  const pt = (s, o, h, a = 0) => { const q = at(s), r = R + h; const x = q.d[0] * r + q.n[0] * o + q.t[0] * a, y = q.d[1] * r + q.n[1] * o + q.t[1] * a, z = q.d[2] * r + q.n[2] * o + q.t[2] * a; return [x, y, z]; };
  const low = (s, o) => Math.max(WATER - 1.5, L.ground(L.dir(s, o)));
  const box = (s, o, hs, ho, z0, z1, color) => {   // hs, ho: half its size along and across the road
    const q = at(s), p = (i, j, h) => pt(s, o + j * ho, h, i * hs), neg = v => v.map(x => -x);
    M.quad(p(-1, -1, z1), p(1, -1, z1), p(1, 1, z1), p(-1, 1, z1), q.d, color);
    for (const j of [-1, 1]) M.quad(p(-1, j, z0), p(1, j, z0), p(1, j, z1), p(-1, j, z1), j > 0 ? q.n : neg(q.n), color);
    for (const i of [-1, 1]) M.quad(p(i, -1, z0), p(i, 1, z0), p(i, 1, z1), p(i, -1, z1), i > 0 ? q.t : neg(q.t), color);
  };
  // A ramp ends where the road is back on the ground.
  const foot = (s, dir) => { let k = 0; while (k < 40 && s + dir * k > 0 && s + dir * k < L.length && at(s + dir * k).y - LIFT > L.ground(at(s + dir * k).d) + 0.04) k += 2; return clamp(s + dir * k, 0, L.length); };
  return { F, up, at, pt, low, box, a: foot(b.s0, -1), z: foot(b.s1, 1) };
}
const steps = (a, b, gap) => { const n = Math.max(1, Math.ceil((b - a) / gap)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };

function stone(M, L, b) {
  const { at, pt, low, box, a, z } = site(M, L, b), h = L.half, o1 = h + 0.55, len = b.s1 - b.s0, n = Math.max(1, Math.round(len / 10.5)), pier = 1.5, W = (len - pier * (n + 1)) / n;
  const neg = v => v.map(x => -x), P0 = Math.max(a, b.s0 - 3.5), P1 = Math.min(z, b.s1 + 3.5);          // the parapets run a little past the water
  // Pieces along the road: [from, to, height of the masonry's lower edge at both ends (null: down into the ground)].
  const cut = [], solid = (x, y) => { if (y - x > 0.02) steps(x, y, 2).forEach((s, i, S) => i && cut.push([S[i - 1], s, null, null])); };
  solid(a, P0); solid(P0, b.s0);
  for (let i = 0; i < n; i++) {
    const u0 = b.s0 + pier + i * (W + pier), mid = u0 + W / 2, foot = Math.max(WATER, L.ground(at(mid).d)) - 0.35, crown = at(mid).y - 0.75;
    solid(u0 - pier, u0);
    const E = Array.from({ length: 11 }, (_, k) => { const x = -Math.cos(k / 10 * Math.PI), s = mid + x * W / 2; return [s, Math.min(foot + Math.max(0.3, crown - foot) * Math.sqrt(Math.max(0, 1 - x * x)), at(s).y - 0.55)]; });
    for (let k = 1; k < E.length; k++) cut.push([E[k - 1][0], E[k][0], E[k - 1][1], E[k][1]]);
  }
  solid(b.s1 - pier, b.s1); solid(b.s1, P1); solid(P1, z);
  const post = (s, j) => { if (L.taken(s, j * (h + 0.3), 0.2)) return; box(s, j * (h + 0.3), 0.55, 0.55, low(s, j * h) - 0.5, at(s).y + 1.3, C.post); box(s, j * (h + 0.3), 0.7, 0.7, at(s).y + 1.3, at(s).y + 1.5, C.cap); };
  const was = { };
  for (const [s, e, y0, y1] of cut) {
    const q = at(s), qe = at(e), along = s >= P0 - 0.01 && e <= P1 + 0.01;
    for (const j of [-1, 1]) {
      const lane = L.joints.length > 0 && L.taken((s + e) / 2, j * (h + 0.3)), wall = along && !lane, H = wall ? 0.85 : lane ? -0.4 : -0.06;   // lane: another road joins here and lies on top
      if (along && was[j] !== undefined && was[j] !== wall) post(s, j); was[j] = along ? wall : undefined;
      const out = j > 0 ? q.n : neg(q.n), top0 = q.y + H, top1 = qe.y + H, bot0 = y0 ?? Math.min(low(s, j * o1) - 0.5, q.y - 0.3), bot1 = y1 ?? Math.min(low(e, j * o1) - 0.5, qe.y - 0.3);
      M.quad(pt(s, j * o1, bot0), pt(e, j * o1, bot1), pt(e, j * o1, top1), pt(s, j * o1, top0), out, C.wall);
      if (!lane) M.quad(pt(s, j * (h - 0.05), top0), pt(e, j * (h - 0.05), top1), pt(e, j * o1, top1), pt(s, j * o1, top0), q.d, C.cap);
      if (wall) {
        M.quad(pt(s, j * (h - 0.05), q.y - 0.1), pt(e, j * (h - 0.05), qe.y - 0.1), pt(e, j * (h - 0.05), top1), pt(s, j * (h - 0.05), top0), neg(out), C.wall);
        M.quad(pt(s, j * (o1 + 0.09), q.y - 0.16), pt(e, j * (o1 + 0.09), qe.y - 0.16), pt(e, j * (o1 + 0.09), qe.y + 0.1), pt(s, j * (o1 + 0.09), q.y + 0.1), out, C.cap);   // a pale band at the road's height
      }
      if (y0 != null) M.quad(pt(s, j * (o1 + 0.06), y0), pt(e, j * (o1 + 0.06), y1), pt(e, j * (o1 + 0.06), Math.min(y1 + 0.42, qe.y - 0.17)), pt(s, j * (o1 + 0.06), Math.min(y0 + 0.42, q.y - 0.17)), out, C.ring);   // the ring of the arch
    }
    if (y0 != null) M.quad(pt(s, -o1, y0), pt(e, -o1, y1), pt(e, o1, y1), pt(s, o1, y0), neg(q.d), C.under);
  }
  // A buttress at every pier, stout posts at the four corners.
  for (let i = 0; i <= n; i++) { const s = b.s0 + pier / 2 + i * (W + pier); for (const j of [-1, 1]) { if (L.taken(s, j * (o1 + 0.12), 0.9)) continue; box(s, j * (o1 + 0.12), pier * 0.36, 0.34, low(s, j * o1) - 0.6, at(s).y + 1.02, C.pier); box(s, j * (o1 - 0.1), pier * 0.44, 0.58, at(s).y + 1.02, at(s).y + 1.18, C.cap); } }
  for (const s of [P0, P1]) for (const j of [-1, 1]) post(s, j);
}

function timber(M, L, b) {
  const { at, pt, low, box, a, z } = site(M, L, b), h = L.half, o1 = h + 0.2, neg = v => v.map(x => -x), P0 = Math.max(a, b.s0 - 2), P1 = Math.min(z, b.s1 + 2), len = P1 - P0;
  // Earth banks under the ramps, then the planks on two long beams.
  for (const [x, y] of [[a, P0], [P1, z]]) if (y - x > 0.02) steps(x, y, 2).forEach((s, i, S) => { if (i) for (const j of [-1, 1]) { const e = S[i - 1]; M.quad(pt(e, j * (h + 1.2), low(e, j * (h + 1.2)) - 0.1), pt(s, j * (h + 1.2), low(s, j * (h + 1.2)) - 0.1), pt(s, j * (h - 0.05), at(s).y - 0.06), pt(e, j * (h - 0.05), at(e).y - 0.06), at(s).d, C.dirt); } });
  const planks = Math.max(4, Math.round(len / 0.9)), S = steps(P0, P1, len / planks);
  for (let i = 1; i < S.length; i++) {
    const s = S[i - 1], e = S[i] - 0.05, q = at(s), qe = at(S[i]), w = o1 + 0.06 * (i * 7 % 3), col = PLANKS[i * 5 % 4 ^ (i % 3 === 0 ? 1 : 0)];
    M.quad(pt(s, -w, q.y + 0.07), pt(e, -w, qe.y + 0.07), pt(e, w, qe.y + 0.07), pt(s, w, q.y + 0.07), q.d, col);
    for (const j of [-1, 1]) {
      const out = j > 0 ? q.n : neg(q.n); M.quad(pt(s, j * w, q.y - 0.12), pt(e, j * w, qe.y - 0.12), pt(e, j * w, qe.y + 0.07), pt(s, j * w, q.y + 0.07), out, col);
      M.quad(pt(s, j * (h - 0.1), q.y - 0.62), pt(S[i], j * (h - 0.1), qe.y - 0.62), pt(S[i], j * (h - 0.1), qe.y - 0.1), pt(s, j * (h - 0.1), q.y - 0.1), out, C.beam);
      for (const [r0, r1] of [[0.92, 1.1], [0.48, 0.62]]) {   // two rails
        for (const [x, dir] of [[h + 0.12, neg(out)], [h + 0.24, out]]) M.quad(pt(s, j * x, q.y + r0), pt(S[i], j * x, qe.y + r0), pt(S[i], j * x, qe.y + r1), pt(s, j * x, q.y + r1), dir, C.rail);
        M.quad(pt(s, j * (h + 0.12), q.y + r1), pt(S[i], j * (h + 0.12), qe.y + r1), pt(S[i], j * (h + 0.24), qe.y + r1), pt(s, j * (h + 0.24), q.y + r1), q.d, C.rail);
      }
    }
    M.quad(pt(s, -w, q.y - 0.12), pt(S[i], -w, qe.y - 0.12), pt(S[i], w, qe.y - 0.12), pt(s, w, q.y - 0.12), neg(q.d), C.leg);
  }
  const posts = Math.max(2, Math.round(len / 3));
  for (let i = 0; i <= posts; i++) {
    const s = P0 + len * i / posts; for (const j of [-1, 1]) box(s, j * (h + 0.18), 0.15, 0.15, at(s).y - 0.5, at(s).y + 1.22, C.beam);
    if (i % 2 && i < posts || i === 0 || i === posts) { for (const j of [-1, 1]) box(s, j * (h - 0.45), 0.2, 0.2, low(s, j * h) - 0.6, at(s).y - 0.1, C.leg); box(s, 0, 0.16, h, at(s).y - 0.85, at(s).y - 0.6, C.leg); }   // trestles
  }
}
