// Roads as lines in space: where a road runs over water or over a gap it is raised onto a bridge, and where it runs through a ridge
// it goes into a tunnel. A RoadLine is one whole road and tells how high the road lies anywhere along it, so the ribbon (view/towns.js),
// the bridges and the tunnels (view/bridges.js) agree, also where a road is cut into one piece per tile. No three.js: the planner
// (settlements.js) uses it, too.
import { R, WATER, inlandDir, geoOfDir } from './planet.js';
import { bridgeKind } from './bridgeKinds.js';

export const LIFT = 0.2;          // how far a road's surface lies over the height given by at() (towns.js, LIFT.road)
const SLOPE = 0.2;         // how steeply a road climbs onto the deck of another one that it joins
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const unit = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };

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
    const out = [], near = (r / R) ** 2, far = line => { const b = line.ball; return Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]) > b[3] + r / R + 1e-9; }, by = p => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2 < near;
    for (const line of this.lines) if (!far(line) && line.pts.some(by)) for (const b of line.spans) {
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
  // prof: how the road runs through rough land, from profileOf() below (or null: it lies on the ground and only bridges water).
  constructor(pts, half, ground, prof = null) {
    this.pts = pts; this.half = half; this.prof = prof; this.ground = (d) => ground(d[0], d[1], d[2]); this.cum = new Float64Array(pts.length);
    for (let i = 1; i < pts.length; i++) this.cum[i] = this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]) * R;
    this.length = this.cum[pts.length - 1];
  }
  // A ball round the whole road, [x, y, z, radius]: whoever looks for roads near a place passes by the others at once.
  get ball() {
    if (this._ball) return this._ball; const { pts } = this, b = [0, 0, 0, 0];
    for (let k = 0; k < 3; k++) { let lo = Infinity, hi = -Infinity; for (const p of pts) { if (p[k] < lo) lo = p[k]; if (p[k] > hi) hi = p[k]; } b[k] = (lo + hi) / 2; }
    for (const p of pts) b[3] = Math.max(b[3], Math.hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2]));
    return this._ball = b;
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
    if (this.prof) return this._spans = this.prof.runs.filter(r => r[0] === 'bridge').map(([, s0, s1]) => this.named({ s0, s1 }));
    const { half, length, ground, cum, pts } = this, runs = [], wet = d => this.wet(d);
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
      const look = this.named({ s0, s1 }).look;
      let y0 = bank(top(s0)), y1 = bank(top(s1)), rise = Math.min(look.rise ? 3.6 : 3, (look.rise || 0.035) * len);
      // Out of a deep valley the bridge starts higher, so that the road reaches the top of the bank without a cliff.
      const banks = [-1, 1].map(j => { const out = []; const end = j < 0 ? s0 : length - s1; for (let k = 2; k <= Math.min(26, end); k += 2) out.push([k, ground(this.dir(j < 0 ? s0 - k : s1 + k))]); if (end > 0.5 && end < 26) out.push([end, ground(this.dir(j < 0 ? 0 : length))]); return out; });
      for (const [k, g] of banks[0]) y0 = Math.max(y0, g - k * SLOPE);
      for (const [k, g] of banks[1]) y1 = Math.max(y1, g - k * SLOPE);
      // Room for the water under the middle: a higher arch first, then the whole bridge higher.
      let more = 0; for (let t = 0.2; t < 0.81; t += 0.1) { const lack = top(s0 + len * t) + 1.9 - (y0 + (y1 - y0) * t); more = Math.max(more, lack / (4 * t * (1 - t))); }
      if (more > rise) { const r = Math.min(more, 0.05 * len); y0 += (more - r) * 0.7; y1 += (more - r) * 0.7; rise = r; }
      const ramp = clamp(4 * rise / len, 0.08, 0.15), climb = (y, list) => list.reduce((a, [k, g]) => (g - y) / k > a[0] ? [(g - y) / k, k] : a, [-ramp, 0]);
      return { s0, s1, look, high: (y0 + y1) / 2 + rise - low, y0, y1, rise, ramp, up0: climb(y0, banks[0]), up1: climb(y1, banks[1]) };
    });
    return this._spans;
  }
  // What it looks like (bridgeKinds.js). `dirt`: a farm track, set by whoever makes the line.
  named(b) {
    const m = this.middle(b), [lat, lon] = geoOfDir(m[0], m[1], m[2]), g = this.ground(m), low = Math.max(WATER, g), y = this.prof ? this.own((b.s0 + b.s1) / 2, g) : g + 3, x = Math.sin(m[0] * 9173.1 + m[1] * 5387.7 + m[2] * 7211.3) * 43758.5;
    b.high = y - low; b.look = this.bridge || bridgeKind(lat, lon, b.s1 - b.s0, b.high, !!this.dirt, x - Math.floor(x)); return b;
  }
  wet(d) { const w = inlandDir(d[0], d[1], d[2]); return !!w && w.d < 0.3 || this.ground(d) < WATER + 0.15; }
  // Its tunnels: { s0, s1 }, from where the road goes under the ground to where it comes out.
  get tunnels() { return this._tunnels ||= (this.prof?.runs || []).filter(r => r[0] === 'tunnel').map(([, s0, s1]) => ({ s0, s1 })); }
  // The road's height (without its lift) s metres along, where the ground is g high: the ground itself, but for bridges and their ramps.
  // Other roads that meet it there take the same height (onto).
  deck(s, g) {
    const y = this.own(s, g); if (y < g - 0.3) return y;      // in a tunnel
    const near = this.joints.filter(j => j.over && s > j.s0 && s < j.s1);
    return near.length ? Math.max(y, onto(near, this.dir(s), g, this.half)) : y;
  }
  get joints() { return this._joints ||= this.net ? this.net.joints(this) : []; }
  // Is a spot s metres along and o to the side in the lane of another road?
  taken(s, o, room = 0.4) { return this.joints.some(j => s > j.s0 && s < j.s1 && j.line.nearest(this.dir(s, o), j.i0, j.i1).off < j.line.half + room); }
  own(s, g) {   // its own bridges and tunnels alone
    let y = g;
    if (this.prof) {
      const { y: Y } = this.prof, x = clamp(s / this.length * (Y.length - 1), 0, Y.length - 1), i = Math.min(Y.length - 2, Math.floor(x)), a = Y[i], b = Y[i + 1];
      return a === null && b === null ? g : (a ?? g) + ((b ?? g) - (a ?? g)) * (x - i);
    }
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

// How a road runs through rough land. Along the road, every GAP metres, a height is chosen so that the road never climbs too steeply and
// stays on the ground where it can: over a dip it runs on a bank or a bridge, through a ridge in a tunnel. The cheapest way through all
// of it is found at once (dynamic programming over heights UP metres apart). Water is always bridged, with room for boats.
// pins: stretches [from, to] that have to stay on the ground, because another road meets it there. Returns null for a road that needs
// none of this, else { y: heights (null: on the ground), runs: [['bridge' | 'tunnel', from, to], ...] }.
export const GAP = 4;
const UP = 0.5, ROOF = 6;                 // ROOF: this deep under the ground a road is a proper tunnel
export function profileOf(line, pins = [], limit = 0.24) {
  const { length, half, ground } = line, n = Math.max(2, Math.round(length / GAP) + 1), step = length / (n - 1);
  const G = new Float32Array(n), H = new Float32Array(n), W = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const s = i * step, a = ground(line.dir(s, -half)), b = ground(line.dir(s, half)), c = line.dir(s), g = ground(c); G[i] = g; H[i] = Math.max(a, b, g);
    if (line.wet(c) || line.wet(line.dir(s, half)) || line.wet(line.dir(s, -half))) { W[i] = 1; const w = inlandDir(c[0], c[1], c[2]); G[i] = Math.max(WATER, w && w.d < half + 2 ? w.level : WATER); }
  }
  // Only a road that is too steep somewhere needs it (its simple bridges counted in).
  let run = 0, bad = false, was = line.own(0, G[0]);
  for (let i = 1; i < n; i++) { const y = line.own(i * step, G[i]); if (Math.abs(y - was) / step > limit) { if (++run >= 2 || Math.abs(y - was) / step > 2 * limit) bad = true; } else run = 0; was = y; }
  if (!bad) return null;
  const free = new Uint8Array(n).fill(1); free[0] = free[1] = free[n - 1] = free[n - 2] = 0;
  for (const [a, b] of pins) for (let i = Math.max(0, Math.floor(a / step)); i <= Math.min(n - 1, Math.ceil(b / step)); i++) free[i] = 0;
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { lo = Math.min(lo, G[i]); hi = Math.max(hi, G[i]); } lo -= 1;
  const K = Math.ceil((hi + 9 - lo) / UP), from = new Int8Array(n * K); let cost = new Float32Array(K).fill(1e9), next = new Float32Array(K);
  const price = (i, y) => {
    const d = y - G[i];
    if (W[i]) return d < 2.4 ? 60 : 0.5 + 0.04 * (d - 2.4);                // over water: high enough
    if (d > -0.5 && d < 0.6) return 0;                                    // on the ground
    if (!free[i]) return 50;
    if (d > 0) return 0.25 + 0.05 * d + 0.012 * d * d;                    // a bank, then a bridge
    return d < -ROOF ? 1.1 : 5;                                          // a tunnel; the cutting before it is the dear part
  };
  for (let k = 0; k < K; k++) cost[k] = price(0, lo + k * UP);
  for (let i = 1; i < n; i++) {
    for (let k = 0; k < K; k++) {
      let best = 1e9, b = 0;
      for (let m = -2; m <= 2; m++) { const q = k - m; if (q < 0 || q >= K) continue; const c = cost[q] + (m === 0 ? 0 : Math.abs(m) === 1 ? 0.04 : 0.9); if (c < best) { best = c; b = m; } }
      next[k] = best + price(i, lo + k * UP); from[i * K + k] = b;
    }
    [cost, next] = [next, cost];
  }
  let k = 0; for (let q = 1; q < K; q++) if (cost[q] < cost[k]) k = q;
  let y = new Float32Array(n); for (let i = n - 1; i >= 0; i--) { y[i] = lo + k * UP; k -= from[i * K + k]; }
  for (let pass = 0; pass < 3; pass++) { const q = y.slice(); for (let i = 1; i < n - 1; i++) q[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4; y = q; }
  // What is only a little off the ground lies on it; a cutting that never gets deep enough for a roof goes over the top instead.
  const off = i => y[i] - G[i], runs = [], out = Array.from(y);
  for (let i = 0; i < n; i++) {
    if (W[i] || off(i) > -0.5) continue; let j = i, deep = 0; while (j < n && !W[j] && off(j) <= -0.5) deep = Math.min(deep, off(j++));
    if (deep < -ROOF * 0.8 && j - i >= 3) runs.push(['tunnel', i, j - 1]); else for (let q = i; q < j; q++) y[q] = out[q] = G[q];
    i = j;
  }
  const inTunnel = i => runs.some(r => r[0] === 'tunnel' && i >= r[1] - 1 && i <= r[2] + 1);
  let last = null; for (let i = 0; i < n; i++) if (W[i] || !inTunnel(i) && y[i] - H[i] > 1.7) { if (last && i - last[2] <= 3) last[2] = i; else runs.push(last = ['bridge', i, i]); }
  for (let i = 0; i < n; i++) if (!W[i] && !inTunnel(i) && Math.abs(off(i)) < 0.45) out[i] = null;
  return { y: out.map(v => v === null ? null : Math.round(v * 20) / 20), runs: runs.sort((a, b) => a[1] - b[1]).map(([kind, a, b]) => [kind, +Math.max(0, (a - (kind === 'bridge' ? 0.7 : 0.5)) * step).toFixed(1), +Math.min(length, (b + (kind === 'bridge' ? 0.7 : 0.5)) * step).toFixed(1)]) };
}
