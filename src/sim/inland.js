// Lakes and rivers of the mini Earth: South America, North and Central America, Europe, Asia and Africa. Pure data and maths, no three.js (also runs in Node).
//
// The rivers and lakes are the real ones, from Natural Earth 1:50m (inlandData.js, inlandNorth.js, inlandEurope.js, inlandAsia.js, inlandSiberia.js and inlandAfrica.js, made by
// tools/inland.mjs, inlandnorth.mjs, inlandeurope.mjs, inlandasia.mjs and inlandafrica.mjs): each river piece runs from its source to its mouth with a width that grows downstream (6 m near a source, up to 34 m on
// the lower Amazon and Paraná; real rivers would be thin as a hair at this scale) and flows into the sea or into
// another piece. Lakes are their real shore rings at real size (small or thin ones grown a little so they show).
//
// At start (buildInland, called by planet.js once the coast map has loaded) they are drawn into a map over each continent
// (REGIONS), about 5 m a cell: for every cell the signed distance to the nearest water's edge (negative in the water),
// the height of that water's surface, and which water it is. planet.js carves the ground with it (a flat bed under
// the water, banks and valleys beside it), view/inlandWater.js paints the water from the same map in the ground
// shader, and the HUD names it ("Over the Amazon River").
//
// Water levels: a lake fills to its lowest shore; a river's level follows the ground down from its source (a little
// under its banks, never rising downstream) to the level of the river it joins, or the sea. Where a river of the north runs through
// a lake, both have the same level, and it is never lower upstream of it.
import SOUTH from './inlandData.js';
import NORTH from './inlandNorth.js';
import EUROPE from './inlandEurope.js';
import ASIA from './inlandAsia.js';
import SIBERIA from './inlandSiberia.js';
import AFRICA from './inlandAfrica.js';
import { bendRivers, ownRiver, placeDry, placeWaters } from './places.js';

export const FLOW = 96;   // the rivers' own mile is kept as an angle that comes round every FLOW metres
export const THIN = 24;   // rivers narrower than this also keep, near their middle, on which side of it a cell lies and how far off (128 ± 6 × metres, 0 = not kept): see inlandAt
export const MAXD = 84;   // distances are kept to ±84 m: 128 + 1.5 × metres in a byte
// The maps: one box of latitudes and longitudes per continent, each with its own names. dlon is wider in the north, where degrees of
// longitude are short. valleys: rivers may start on the level floors between the mountains (ranges.js keeps the walls clear of them).
const region = (wild, box) => { const own = placeWaters(box), data = { rivers: [...bendRivers(wild.rivers), ...own.rivers], lakes: [...wild.lakes, ...own.lakes], noLake: own.noLake }, W = Math.round((box.lon1 - box.lon0) / box.dlon), H = Math.round((box.lat1 - box.lat0) / box.dlat); return { ...box, data, W, H, names: [...new Set([...data.rivers.map(r => r.n), ...data.lakes.map(l => l.n)])], dist: null, level: null, who: null, flow: null }; };
export const REGIONS = [
  region(SOUTH, { lat0: -57.5, lat1: 13.5, lon0: -82.5, lon1: -33.5, dlat: 0.05, dlon: 0.05 }),
  region(NORTH, { lat0: 10, lat1: 72.5, lon0: -168, lon1: -52, dlat: 0.05, dlon: 0.08, valleys: true }),
  region(EUROPE, { lat0: 35.8, lat1: 70.8, lon0: -24.6, lon1: 62.2, dlat: 0.05, dlon: 0.08, valleys: true }),
  region(SIBERIA, { lat0: 36.3, lat1: 75.6, lon0: 56, lon1: 180, dlat: 0.05, dlon: 0.09, valleys: true }),
  region(ASIA, { lat0: -10.6, lat1: 44.1, lon0: 34.4, lon1: 146, dlat: 0.05, dlon: 0.062, valleys: true }),
  region(AFRICA, { lat0: -35.6, lat1: 37.4, lon0: -17.9, lon1: 51, dlat: 0.05, dlon: 0.05, valleys: true }),
];
let _base = 0; for (const G of REGIONS) { G.base = _base; _base += G.names.length; }
export const NAMES = REGIONS.flatMap(G => G.names);

const mark = (G, l) => { if (G.data === AFRICA) l.africa = true; return l; };   // the older mountain ranges grow without Africa (ranges.js)
export const lakeRings = () => REGIONS.flatMap(G => G.data.lakes.filter(L => !L.hand).map(L => mark(G, L.r)));   // [[lat, lon]…] each
export const riverLines = () => REGIONS.filter(G => G.valleys).flatMap(G => G.data.rivers.filter(r => !r.hand).map(r => mark(G, r.p)));   // [[lat, lon, width]…] each (without the places built by hand, places.js)
export const inland = { ready: false, regions: REGIONS, rivers: null, lakes: null, mouths: null };

const D2R = Math.PI / 180;
const DROP = 0.9;        // a river runs this far below its banks
const LAKE_MIN = 10;     // a lake smaller than this (radius of a circle of the same area, m) is grown to it
const LAKE_GROW = 2;     // and every shore moves out at least this far (m), so thin reservoirs show
const STEP = 0.08;       // the smoothed rivers get a point every STEP degrees (~8 m)

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Smooth value noise (0..1) in two octaves, for the sandbars.
const hash2 = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm2 = (x, y) => 0.65 * vnoise(x, y) + 0.35 * vnoise(2.1 * x + 5.3, 2.1 * y + 3.7);

// A river piece as a smooth curve (Catmull-Rom through the data's points), with its width; idx[i] is where data
// point i landed.
function smoothRiver(P, step = STEP) {
  const pts = [], idx = [];
  for (let i = 0; i < P.length - 1; i++) {
    idx.push(pts.length);
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], (p2[1] - p1[1]) * Math.cos(p1[0] * D2R)) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), p1[2] + (p2[2] - p1[2]) * t]);
    }
  }
  idx.push(pts.length); pts.push(P[P.length - 1].slice());
  return { pts, idx };
}

// Build the maps. natural(lat, lon) gives the ground height before any lake or river is carved, floor(lat, lon) the same without the
// mountains' rock; water is sea level.
export function buildInland(natural, water, R, floor = natural) { REGIONS.forEach((_, i) => drawRegion(i, natural, water, R, floor)); return openInland(water, R); }
// One region after the other, in any order and in any thread (land.js); `openInland` once they are all there.
const drawn = [];
export function drawRegion(i, natural, water, R, floor = natural) { inland.ready = false; drawn[i] = buildRegion(REGIONS[i], natural, water, R, floor); }
export function openInland(water, R) { for (const k of ['rivers', 'lakes', 'mouths']) inland[k] = drawn.flatMap(a => a[k]); inland.mpd = R * D2R; inland.water = water; inland.ready = true; return inland; }
const MAPS = ['dist', 'level', 'who', 'thin', 'flow'];
export function packRegion(i) { const G = REGIONS[i], o = { mouths: drawn[i].mouths.map(m => ({ ...m, box: i })) }; for (const k of MAPS) o[k] = G[k]; return o; }   // (the lines of the rivers and lakes stay behind: only tools ask for them)
export function takeRegion(i, d) { const G = REGIONS[i]; for (const k of MAPS) G[k] = d[k]; drawn[i] = { rivers: [], lakes: [], mouths: d.mouths.map(m => ({ ...m, box: G })) }; }
// The loops over whole maps stand in functions of their own: Safari's engine never speeds up a loop inside a function as long as buildRegion (it took five times as long there).
function toBytes(dist, level, water, D, L) {   // the distance as 128 + 1.5 × metres, the level as 2 × metres above the sea
  const most = MAXD + 1;
  for (let k = 0; k < D.length; k++) { D[k] = Math.max(0, Math.min(255, Math.round(128 + 1.5 * Math.min(dist[k], most)))); L[k] = Math.max(0, Math.min(255, Math.round((level[k] - water) * 2))); }
}
function flowMap(W, H, FW, FH, mile, dist, fast, side) {
  const flow = new Uint8Array(FW * FH * 4);
  for (let r = 0, o = 0; r < FH; r++) for (let c = 0; c < FW; c++, o += 4) {
    let x = 0, y = 0, f = 0, s = 0, n = 0;
    for (let a = 0; a < 4; a++) { const rr = 2 * r + (a >> 1), cc = 2 * c + (a & 1); if (rr >= H || cc >= W) continue; const k = rr * W + cc; if (mile[k] < 0 || dist[k] > MAXD) continue; const t = mile[k] * 2 * Math.PI / FLOW; x += Math.cos(t); y += Math.sin(t); f += fast[k]; s += side[k]; n++; }
    flow[o] = 128 + (n ? 127 * x / 4 : 0); flow[o + 1] = 128 + (n ? 127 * y / 4 : 0); flow[o + 2] = n ? f / n : 0; flow[o + 3] = 128 + (n ? s / n : 0);
  }
  return flow;
}
function toShore(X, Y, px, py) {   // metres to a lake's shore, negative inside it (even-odd rule)
  let best = Infinity, inside = false;
  for (let i = 0, n = X.length, j = n - 1; i < n; j = i++) {
    const xi = X[i], yi = Y[i], xj = X[j], yj = Y[j], ex = xi - xj, ey = yi - yj, l2 = ex * ex + ey * ey;
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - xj) * ex + (py - yj) * ey) / l2)) : 0, qx = px - xj - t * ex, qy = py - yj - t * ey, q = qx * qx + qy * qy;
    if (q < best) best = q;
  }
  return (inside ? -1 : 1) * Math.sqrt(best);
}
function buildRegion(BOX, natural, water, R, floor) {
  const MPD = R * D2R, { W, H, data: DATA, names: NAMES, dlat: DLAT, dlon: DLON } = BOX, north = !!BOX.valleys;
  const dist = new Float32Array(W * H).fill(MAXD + 1), level = new Float32Array(W * H), who = new Uint8Array(W * H).fill(255);
  const mile = new Float32Array(W * H).fill(-1), side = new Int8Array(W * H), fast = new Uint8Array(W * H), thin = new Uint8Array(W * H);   // how far it is to the sea along the river, metres left or right of its middle, how steeply it falls (see `flow` below)
  const col = lon => (lon - BOX.lon0) / DLON, row = lat => (BOX.lat1 - lat) / DLAT;

  // Which lake a place lies in (its index, or -1). Only the north asks.
  const boxes = DATA.lakes.map(L => [Math.min(...L.r.map(p => p[0])), Math.max(...L.r.map(p => p[0])), Math.min(...L.r.map(p => p[1])), Math.max(...L.r.map(p => p[1]))]);
  const lakeAt = (la, lo) => boxes.findIndex((b, i) => { if (la < b[0] || la > b[1] || lo < b[2] || lo > b[3]) return false; const r = DATA.lakes[i].r; let c = false; for (let k = 0, j = r.length - 1; k < r.length; j = k++) if ((r[k][0] > la) !== (r[j][0] > la) && lo < (r[j][1] - r[k][1]) * (la - r[k][0]) / (r[j][0] - r[k][0]) + r[k][1]) c = !c; return c; });

  // Rivers: smooth each piece. A tributary ends exactly on a point of the river it joins (toPt: its index there).
  const rivers = DATA.rivers.map(r => ({ n: r.n, to: r.to, toPt: -1, hand: r.hand, ...smoothRiver(r.p, r.hand ? 0.03 : STEP) }));
  // The rivers of the places built by hand run where they are put, at the levels they are given.
  rivers.forEach((rv, j) => {
    if (!rv.hand) return; const { level, rapid } = DATA.rivers[j], I = rv.idx; rv.start = 0; rv.ran = true;
    const spread = L => rv.pts.map((_, k) => { let i = 0; while (i < I.length - 2 && I[i + 1] <= k) i++; const t = Math.min(1, (k - I[i]) / Math.max(1, I[i + 1] - I[i])); return L[i] + (L[Math.min(i + 1, L.length - 1)] - L[i]) * t; }); rv.given = spread(level); rv.rapid = spread(rapid);
  });
  rivers.forEach((rv, j) => {
    if (rv.to < 0) return;
    const T = rivers[rv.to], k = T.idx[DATA.rivers[j].at], q = T.pts[k], end = rv.pts[rv.pts.length - 1];
    rv.toPt = k;
    if (Math.hypot(q[0] - end[0], q[1] - end[1]) > 1e-6) rv.pts.push([q[0], q[1], end[2]]);
    // two that run side by side before they join: the smaller one ends where it first touches the bigger one, or it would cross it
    const side = (a, b, c) => Math.sign((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])), P = rv.pts; let run = 0;
    let at = -1, on = -1; for (let i = P.length - 2; i >= 0 && run < 1.5; i--) { run += Math.hypot(P[i][0] - P[i + 1][0], P[i][1] - P[i + 1][1]); for (let m = Math.max(0, k - 90); m < Math.min(T.pts.length - 1, k + 90); m++) { const c = T.pts[m], d = T.pts[m + 1]; if (side(P[i], P[i + 1], c) * side(P[i], P[i + 1], d) < 0 && side(c, d, P[i]) * side(c, d, P[i + 1]) < 0) { at = i; on = m; } } }
    if (at >= 0) { rv.pts.length = at + 1; const c = T.pts[on]; rv.pts.push([c[0], c[1], end[2]]); rv.toPt = on; for (let i = 0; i < rv.idx.length; i++) rv.idx[i] = Math.min(rv.idx[i], at); }
  });
  // Rivers start where the land is low and fairly flat, not on mountain peaks: a river begins at its first point
  // from which the next ~100 m are neither high (over 26 m) nor steep (over ~12°); a hill further down only gets a
  // valley cut through it. A river left shorter than ~40 m is dropped, and so is one that would flow into a part
  // that was cut off. A cut river starts narrow and widens over its first ~80 m.
  const roughAt = (la, lo) => {
    const h = natural(la, lo);
    if (north) return h - floor(la, lo) > 4;   // in rock: the valley floors themselves are level
    if (h > 26) return true;
    if (h < 10) return false;
    const e = 0.12, cl = Math.cos(la * D2R);
    const gx = (natural(la, lo + e / cl) - natural(la, lo - e / cl)) / (2 * e * MPD), gy = (natural(la + e, lo) - natural(la - e, lo)) / (2 * e * MPD);
    return Math.hypot(gx, gy) > 0.22;
  };
  const degDist = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos(a[0] * D2R));
  for (const rv of rivers) {
    if (rv.hand) continue;
    const n = rv.idx[rv.idx.length - 1] + 1;   // the data's own points (not the join added after them)
    const rough = []; for (let k = 0; k < n; k += 2) rough.push(roughAt(rv.pts[k][0], rv.pts[k][1]));
    let first = rough.findIndex((_, i) => !rough.slice(i, i + 7).some(Boolean));
    rv.start = first < 0 ? Infinity : first === 0 ? 0 : Math.min(n - 1, first * 2 + 2);
    for (let k = rv.pts.length - 1; k >= rv.start; k--) if (ownRiver(rv.pts[k][0], rv.pts[k][1])) { rv.start = k + 1 < rv.pts.length ? k + 1 : Infinity; break; }   // a place with a river of its own: the world's begins behind it
    let len = 0; for (let k = rv.start + 1; k < rv.pts.length; k++) len += degDist(rv.pts[k - 1], rv.pts[k]);
    if (rv.start > 0 && rv.start !== Infinity && len < 0.4) rv.start = Infinity;
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const rv of rivers) if (rv.start !== Infinity && rv.to >= 0 && rv.toPt < rivers[rv.to].start) { rv.start = Infinity; changed = true; }
  }
  for (const rv of rivers) {
    if (!(rv.start > 0 && rv.start !== Infinity)) continue;
    let s = 0;
    for (let k = rv.start; k < rv.pts.length; k++) {
      if (k > rv.start) s += degDist(rv.pts[k - 1], rv.pts[k]);
      const p = rv.pts[k]; rv.pts[k] = [p[0], p[1], Math.max(5, p[2] * Math.min(1, 0.35 + 0.65 * s / 0.8))];
    }
  }
  // A river that stops short of our (coarser) coast runs on the way it was going until it reaches the sea, unless it
  // meets another river first: then it joins that one (never crossing it). Big rivers go first; a smaller one that
  // also ends near the coast and lies in a big one's way joins it.
  const CELL = 0.25, CLON = north ? 0.6 : CELL, grid = new Map(), key = (la, lo) => Math.floor(la / CELL) * 4096 + Math.floor(lo / CLON);
  const add = (j, k) => { const p = rivers[j].pts[k], g = key(p[0], p[1]); (grid.get(g) || grid.set(g, []).get(g)).push(j, k); };
  rivers.forEach((rv, j) => { for (let k = rv.start; k < rv.pts.length; k++) add(j, k); });
  const mDist = (a, b) => Math.hypot((a[0] - b[0]) * MPD, (a[1] - b[1]) * MPD * Math.cos(a[0] * D2R));
  const hitNear = (self, q) => {   // the nearest point of another river that q's water would touch
    let best = null, bd = Infinity;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = grid.get(key(q[0], q[1]) + a * 4096 + b); if (!list) continue;
      for (let i = 0; i < list.length; i += 2) {
        const j = list[i], k = list[i + 1]; if (j === self || rivers[j].to === self) continue;
        const p = rivers[j].pts[k], d = mDist(q, p);
        if (d < (q[2] + p[2]) / 2 + 3 && d < bd) { bd = d; best = [j, k]; }
      }
    }
    return best;
  };
  const endW = rv => rv.pts[rv.pts.length - 1][2];
  const seaBound = rivers.map((rv, j) => j).filter(j => rivers[j].to < 0 && rivers[j].start !== Infinity).sort((a, b) => endW(rivers[b]) - endW(rivers[a]));
  for (const j of seaBound) {
    const rv = rivers[j], P = rv.pts;
    if (rv.to >= 0 || rv.hand) continue;   // a bigger river's run to the sea already took it in
    const end = P[P.length - 1];
    if (natural(end[0], end[1]) < water || north && lakeAt(end[0], end[1]) >= 0) continue;
    const prev = P[Math.max(0, P.length - 4)], cl = Math.cos(end[0] * D2R);
    let dla = end[0] - prev[0], dlo = (end[1] - prev[1]) * cl; const L = Math.hypot(dla, dlo) || 1; dla /= L; dlo /= L;
    let cur = end;
    for (let s = STEP; s < 3; s += STEP) {
      // Follow the ground down: look a little ahead to either side and turn gently toward the lowest.
      let turn = 0, low = Infinity;
      for (const a of [-0.5, 0, 0.5]) {
        const x = dla * Math.cos(a) - dlo * Math.sin(a), y = dla * Math.sin(a) + dlo * Math.cos(a);
        const h = natural(cur[0] + x * 0.3, cur[1] + y * 0.3 / cl) + (a ? 0.15 : 0);   // straight on wins a tie
        if (h < low) { low = h; turn = a * 0.25; }
      }
      [dla, dlo] = [dla * Math.cos(turn) - dlo * Math.sin(turn), dla * Math.sin(turn) + dlo * Math.cos(turn)];
      const q = [cur[0] + dla * STEP, cur[1] + dlo * STEP / cl, end[2]], hit = hitNear(j, q);
      cur = q;
      if (hit) {
        const [h, k] = hit, o = rivers[h], oEnd = o.pts[o.pts.length - 1];
        if (o.to < 0 && !o.ran && endW(o) <= end[2] && mDist(oEnd, q) < 0.35 * MPD) {
          // A smaller river ending near the coast: it flows into this one here.
          P.push(q); add(j, P.length - 1);
          o.pts.push([q[0], q[1], endW(o)]); o.to = j; o.toPt = P.length - 1;
          continue;
        }
        rv.to = h; rv.toPt = k; P.push([o.pts[k][0], o.pts[k][1], end[2]]);   // joins the other river here
        break;
      }
      P.push(q); add(j, P.length - 1);
      if (natural(q[0], q[1]) < water - 0.5 || north && lakeAt(q[0], q[1]) >= 0) break;
    }
    rv.ran = true;
  }
  // Estuaries: where a river reaches the sea it opens into a funnel over its last stretch (width × (1 + 1.6 t²) over
  // ~4.5 widths, at most 70 m wider) and keeps opening a little past the coast. Sandbars go in later (below).
  const mouths = [];
  for (const rv of rivers) {
    if (rv.to >= 0 || rv.start === Infinity || rv.hand) continue;
    const P = rv.pts;
    let m = -1; for (let k = rv.start + 1; k < P.length; k++) if (natural(P[k][0], P[k][1]) < water) { m = k; break; }
    if (m < 0) continue;
    const w0 = P[m][2], Lx = Math.max(35, Math.min(140, 4.5 * w0)), wMax = w0 + 70, wm = Math.min(wMax, w0 * 2.6);
    let s = 0;
    for (let k = m; k >= rv.start && s < Lx; k--) {
      if (k < m) s += mDist(P[k], P[k + 1]);
      const t = Math.max(0, 1 - s / Lx);
      P[k] = [P[k][0], P[k][1], Math.min(wMax, P[k][2] * (1 + 1.6 * t * t))];
    }
    s = 0;
    for (let k = m + 1; k < P.length; k++) { s += mDist(P[k - 1], P[k]); P[k] = [P[k][0], P[k][1], wm * (1 + 0.5 * Math.min(1, s / Lx))]; }
    const a = P[Math.max(rv.start, m - 3)], b = P[Math.min(P.length - 1, m + 1)], cl = Math.cos(P[m][0] * D2R);
    let fy = (b[0] - a[0]) * MPD, fx = (b[1] - a[1]) * MPD * cl; const fl = Math.hypot(fx, fy) || 1; fx /= fl; fy /= fl;
    mouths.push({ rv, lat: P[m][0], lon: P[m][1], fx, fy, w: wm, Lx });
  }
  // Lakes: shore rings in metres around their middle; the level is their lowest shore, a little under it.
  const lakes = DATA.lakes.map(L => {
    const c = L.r.reduce((a, p) => [a[0] + p[0] / L.r.length, a[1] + p[1] / L.r.length], [0, 0]), cl = Math.cos(c[0] * D2R);
    const ring = L.r.map(p => [(p[1] - c[1]) * MPD * cl, (p[0] - c[0]) * MPD]);
    let area = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (L.hand) { let low = Infinity; for (const p of L.r) low = Math.min(low, natural(p[0], p[1])); return { n: L.n, c, cl, ring, hand: 1, grow: 0, isles: (L.isles || []).map(([la, lo, q]) => [(lo - c[1]) * MPD * cl, (la - c[0]) * MPD, q]), level: L.level ?? Math.max(water + 0.6, low - 0.6) }; }
    const grow = Math.max(LAKE_GROW, LAKE_MIN - Math.sqrt(Math.abs(area / 2) / Math.PI));
    let low = Infinity; for (const p of L.r) low = Math.min(low, natural(p[0], p[1]));
    return { n: L.n, c, cl, ring, grow, isles: DATA.noLake?.length ? DATA.noLake.map(([la, lo, q]) => [(lo - c[1]) * MPD * cl, (la - c[0]) * MPD, q]).filter(q => ring.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < q[2] + 200)) : null, level: Math.max(water + 0.6, low - 0.6) };
  });

  // Levels: a river's level is worked out after the one it flows into, so it can end at that river's level. Its
  // bed stays 30 cm above the sea's surface (near tiles draw the sea 12 cm high: it would show through).
  const levelOf = (j, seen) => {
    const rv = rivers[j];
    if (rv.lv) return rv.lv; if (rv.given) return rv.lv = rv.given;
    seen.add(j);
    let low = water + 0.6;
    if (rv.to >= 0 && !seen.has(rv.to)) low = levelOf(rv.to, seen)[rv.toPt] ?? low;
    let lv = Infinity;
    rv.lv = rv.pts.map(p => (lv = Math.max(low, Math.min(lv, natural(p[0], p[1]) - DROP))));
    return rv.lv;
  };
  if (north) levelsNorth(); else rivers.forEach((_, j) => levelOf(j, new Set()));
  // The north: water runs down through lakes and joints alike. Whatever a river brings sets the most the water below it may have, and no
  // river falls more steeply than 5% on its way down to the next water, so nothing ends in a step.
  function levelsNorth() {
    const low = water + 0.6, near = (p, i) => { const r = DATA.lakes[i].r, c = Math.cos(p[0] * D2R); return r.some((q, k) => { const o = r[(k + 1) % r.length], ax = (q[1] - p[1]) * c, ay = q[0] - p[0], bx = (o[1] - q[1]) * c, by = o[0] - q[0], t = Math.max(0, Math.min(1, -(ax * bx + ay * by) / (bx * bx + by * by || 1))); return Math.hypot(ax + bx * t, ay + by * t) * MPD < 18; }); }, touch = [];
    const lakeBy = p => { const i = lakeAt(p[0], p[1]); return i >= 0 ? i : boxes.findIndex((b, k) => p[0] > b[0] - 0.15 && p[0] < b[1] + 0.15 && p[1] > b[2] - 0.3 && p[1] < b[3] + 0.3 && near(p, k)); };
    for (const rv of rivers) {
      const n = rv.pts.length, P = rv.pts; rv.from = Math.min(rv.start, n - 1); rv.cap = new Float32Array(n).fill(Infinity); rv.nat = new Float32Array(n); rv.in = new Int16Array(n).fill(-1); rv.ds = new Float32Array(n);
      if (rv.start === Infinity || rv.hand) continue;
      for (let k = rv.from; k < n; k++) { rv.nat[k] = natural(P[k][0], P[k][1]); rv.in[k] = k === rv.from || k === n - 1 ? lakeBy(P[k]) : lakeAt(P[k][0], P[k][1]); if (k + 1 < n) rv.ds[k] = mDist(P[k], P[k + 1]); }
    }
    for (let a = 0; a < lakes.length; a++) for (let b = 0; b < a; b++) {   // lakes that touch (Michigan and Huron) are one water
      const A = boxes[a], B = boxes[b]; if (A[0] > B[1] + 0.1 || B[0] > A[1] + 0.1 || A[2] > B[3] + 0.15 || B[2] > A[3] + 0.15) continue;
      if (DATA.lakes[a].r.some(p => DATA.lakes[b].r.some(q => mDist(p, q) < 9))) touch.push([lakes[a], lakes[b]]);
    }
    const trib = rivers.map(() => []), order = [], seen = new Set(), visit = j => { if (seen.has(j)) return; seen.add(j); trib[j].forEach(visit); order.push(j); };
    rivers.forEach((rv, j) => { if (rv.to >= 0 && rv.start !== Infinity) trib[rv.to].push(j); }); rivers.forEach((_, j) => visit(j));
    for (let pass = 0, moved = true; moved && pass < 20; pass++) {
      moved = false; for (const [a, b] of touch) if (a.level !== b.level) { a.level = b.level = Math.min(a.level, b.level); moved = true; }
      for (const j of order) {
        const rv = rivers[j], n = rv.pts.length, T = rv.to >= 0 ? rivers[rv.to] : null, v = new Float32Array(n).fill(low); rv.lv = rv.given || v; if (rv.start === Infinity || rv.hand) continue;
        let lv = Infinity; for (let k = rv.from; k < n; k++) { const L = lakes[rv.in[k]]; v[k] = lv = Math.max(low, Math.min(lv, rv.cap[k], L ? L.level : rv.nat[k] - DROP)); }
        let top = T ? T.lv?.[rv.toPt] ?? Infinity : rv.in[n - 1] >= 0 ? Infinity : low;
        for (let k = n - 1; k >= rv.from; k--) { const L = lakes[rv.in[k]]; top += rv.ds[k] * 0.05; if (v[k] > top) v[k] = top; else top = v[k]; if (L && v[k] < L.level - 0.01) { L.level = v[k]; moved = true; } }
        if (T && v[n - 1] < T.cap[rv.toPt] - 0.01) { T.cap[rv.toPt] = v[n - 1]; moved = true; }
      }
    }
  }


  // The river's mile: metres to the sea along the water, so that it runs on without a jump from a tributary into its river. And its rapids.
  const mileOf = (j, seen) => {
    const rv = rivers[j]; if (rv.mile) return rv.mile; seen.add(j);
    const P = rv.pts, n = P.length, q = new Float32Array(n), f = new Uint8Array(n); q[n - 1] = rv.to >= 0 && !seen.has(rv.to) ? mileOf(rv.to, seen)[rv.toPt] ?? 0 : 0;
    for (let k = n - 2; k >= 0; k--) q[k] = q[k + 1] + mDist(P[k], P[k + 1]);
    for (let k = 0; k < n; k++) { const a = Math.max(rv.start === Infinity ? 0 : rv.start, k - 3), b = Math.min(n - 1, k + 3); f[k] = 255 * sstep(0.02, 0.09, (rv.lv[a] - rv.lv[b]) / Math.max(8, q[a] - q[b])) || 0; }
    if (rv.rapid) for (let k = 0; k < n; k++) f[k] = Math.max(f[k], 255 * rv.rapid[k]);
    rv.fast = f; return rv.mile = q;
  };
  rivers.forEach((_, j) => mileOf(j, new Set()));

  const off = placeDry(BOX, new Uint8Array(W * H));   // where a place built by hand has only its own water (`drain`, `dry`): the world's rivers and lakes stop at its rim. The map's cells are ~8 m, so the two meet there if the place's river comes in where the wild one left off (tools/places.mjs prints where)
  const put = (k, d, lv, id, own) => { if (d < dist[k] && (own || !off?.[k])) { dist[k] = d; level[k] = lv; who[k] = id; mile[k] = -1; thin[k] = 0; } };
  // Draw the rivers: each short piece updates the cells around it (a capsule that widens downstream). In the north the short pieces only
  // draw the cells close by, and pieces four times as long the ones further off: the same picture in a third of the time.
  const stroke = (A, B, lv0, lv1, id, out, from, q0, q1, quick, own) => {
    const la0 = A[0], lo0 = A[1], w0 = A[2], la1 = B[0], lo1 = B[1], w1 = B[2], cl = Math.cos((la0 + la1) / 2 * D2R);
    const ax = (lo1 - lo0) * MPD * cl, ay = (la1 - la0) * MPD, L2 = ax * ax + ay * ay || 1e-9, L1 = Math.sqrt(L2);
    const reach = Math.max(w0, w1) / 2 + out, dla = reach / MPD, dlo = reach / (MPD * cl);
    const r0 = Math.max(0, Math.floor(row(Math.max(la0, la1) + dla))), r1 = Math.min(H - 1, Math.ceil(row(Math.min(la0, la1) - dla)));
    const c0 = Math.max(0, Math.floor(col(Math.min(lo0, lo1) - dlo))), c1 = Math.min(W - 1, Math.ceil(col(Math.max(lo0, lo1) + dlo)));
    for (let r = r0; r <= r1; r++) {
      const py = (BOX.lat1 - (r + 0.5) * DLAT - la0) * MPD;
      for (let c = c0, k = r * W + c0; c <= c1; c++, k++) {
        const px = (BOX.lon0 + (c + 0.5) * DLON - lo0) * MPD * cl;
        const t = Math.max(0, Math.min(1, (px * ax + py * ay) / L2)), ex = px - t * ax, ey = py - t * ay, off0 = Math.sqrt(ex * ex + ey * ey), wide = w0 + (w1 - w0) * t, d = off0 - 0.5 * wide;
        if (d < dist[k] && d >= from && (own || !off?.[k])) { dist[k] = d; level[k] = lv0 + (lv1 - lv0) * t; who[k] = id; mile[k] = q0 + (q1 - q0) * t; const q = (px * ay - py * ax) / L1; side[k] = Math.max(-63, Math.min(63, q)) * 2; fast[k] = quick; thin[k] = wide < THIN && off0 < 20 ? 128 + Math.round(q < 0 ? -6 * off0 : 6 * off0) : 0; }
      }
    }
  };
  for (const rv of rivers) {
    const id = NAMES.indexOf(rv.n), P = rv.pts, n = P.length;
    for (let i = rv.start; i + 1 < n; i++) stroke(P[i], P[i + 1], rv.lv[i], rv.lv[i + 1], id, north ? 24 : MAXD, -1e9, rv.mile[i], rv.mile[i + 1], rv.fast[i], rv.hand);
    if (north) for (let i = rv.start; i + 1 < n; i += 4) { const e = Math.min(i + 4, n - 1); stroke(P[i], P[e], rv.lv[i], rv.lv[e], id, MAXD, 19, rv.mile[i], rv.mile[e], rv.fast[i]); }
  }
  // Sandbars in the estuaries: low islands of sand, long along the flow, in the lower half of the funnel and out into
  // the mouth, kept off the banks so the channels stay open. They only change the map (dist > 0 is land), so the
  // ground, the water, the HUD and the trees all agree.
  for (const M of mouths) {
    const id = NAMES.indexOf(M.rv.n), cl = Math.cos(M.lat * D2R), reach = M.Lx + M.w, seed = id * 17.3;
    const r0 = Math.max(0, Math.floor(row(M.lat + reach / MPD))), r1 = Math.min(H - 1, Math.ceil(row(M.lat - reach / MPD)));
    const c0 = Math.max(0, Math.floor(col(M.lon - reach / (MPD * cl)))), c1 = Math.min(W - 1, Math.ceil(col(M.lon + reach / (MPD * cl))));
    for (let r = r0; r <= r1; r++) {
      const py = (BOX.lat1 - (r + 0.5) * DLAT - M.lat) * MPD;
      for (let c = c0; c <= c1; c++) {
        const k = r * W + c, d0 = dist[k];
        if (who[k] !== id || d0 >= 0) continue;
        const px = (BOX.lon0 + (c + 0.5) * DLON - M.lon) * MPD * cl;
        const u = px * M.fx + py * M.fy, v = -px * M.fy + py * M.fx;   // metres along the flow (+ out to sea) and across
        if (u < -M.Lx || u > M.w) continue;
        const q = sstep(-M.Lx, -0.4 * M.Lx, u) * (1 - sstep(0.5 * M.w, M.w, u)) * sstep(-3, -9, d0);
        if (q <= 0) continue;
        let n = fbm2(u / 26 + seed, v / 9 - seed) - 0.6;
        if (n > 0) {   // none across the waterline: the ground would show half of it, and the sea cover the rest along a straight line
          const z = natural(BOX.lat1 - (r + 0.5) * DLAT, BOX.lon0 + (c + 0.5) * DLON) - water;
          n -= 0.4 * sstep(-0.9, -0.3, z) * (1 - sstep(0.08, 0.35, z));
        }
        dist[k] = Math.max(d0, Math.min(6, n * 60) - (1 - q) * 100);
      }
    }
  }
  // Draw the lakes: distance to the shore, negative inside (even-odd rule), less what the lake is grown by.
  for (const L of lakes) {
    const id = NAMES.indexOf(L.n), ring = L.ring, X = Float64Array.from(ring, p => p[0]), Y = Float64Array.from(ring, p => p[1]);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const m = MAXD + L.grow;
    const r0 = Math.max(0, Math.floor(row(L.c[0] + (y1 + m) / MPD))), r1 = Math.min(H - 1, Math.ceil(row(L.c[0] + (y0 - m) / MPD)));
    const c0 = Math.max(0, Math.floor(col(L.c[1] + (x0 - m) / (MPD * L.cl)))), c1 = Math.min(W - 1, Math.ceil(col(L.c[1] + (x1 + m) / (MPD * L.cl))));
    for (let r = r0; r <= r1; r++) {
      const py = (BOX.lat1 - (r + 0.5) * DLAT - L.c[0]) * MPD;
      for (let c = c0; c <= c1; c++) {
        const px = (BOX.lon0 + (c + 0.5) * DLON - L.c[1]) * MPD * L.cl;
        let d = toShore(X, Y, px, py) - L.grow; if (L.isles) for (const q of L.isles) d = Math.max(d, q[2] - Math.hypot(px - q[0], py - q[1]));
        put(r * W + c, d, L.level, id, L.hand);
      }
    }
  }
  BOX.dist = new Uint8Array(W * H); BOX.level = new Uint8Array(W * H); BOX.who = who; BOX.thin = thin; toBytes(dist, level, water, BOX.dist, BOX.level);
  // The flow, at half the size, for the shaders alone (view/inlandWater.js): the mile as cosine and sine, the rapids, metres beside the middle. Cosine and
  // sine are blended without a jump where the angle comes round; both are 0 (128) where nothing flows, in lakes and far from any river.
  const FW = Math.ceil(W / 2), FH = Math.ceil(H / 2); BOX.flow = flowMap(W, H, FW, FH, mile, dist, fast, side);
  return { rivers: rivers.filter(r => r.start !== Infinity).map(r => ({ n: r.n, hand: r.hand, pts: r.pts.slice(r.start), lv: r.lv.slice(r.start) })), lakes, mouths: mouths.map(M => ({ n: M.rv.n, lat: M.lat, lon: M.lon, w: M.w, box: BOX })) };
}

// The water near a place: { d: signed metres to the water's edge (negative in it), level: its surface height,
// who: index into NAMES }, or null when there is none within 84 m (or outside the maps). Bilinear, like the shader.
const _q = { d: 0, level: 0, who: 255 };
// A river narrower than the map's cells (10 m on the 12 km Earth) falls between them: blended in a straight line, both banks' distances are positive in the
// middle too, and the river breaks into puddles. The way across it (`s`, metres left or right of the middle) does run in a straight line, and so does half
// the river's width (|s| − d): from those two the distance comes out right at any width. Step by step along x, then y, so no seam shows from cell to cell.
// The shader does exactly the same (INLAND_GLSL in view/inlandWater.js): change both together.
const _a = { d: 0, s: 0, ok: false }, _b = { ..._a }, _c = { ..._a }, _e = { ..._a };
const corner = (o, d, s) => { o.d = (d - 128) / 1.5; o.s = (s - 128) / 6; o.ok = s > 0; return o; };
const between = (a, b, t, len) => {   // the result lands in a
  const s = a.s + (b.s - a.s) * t, ok = a.ok && b.ok && Math.abs(a.s - b.s) <= len + 0.5;   // farther apart than the cells are: two different rivers
  a.d = ok ? Math.abs(s) - ((Math.abs(a.s) - a.d) * (1 - t) + (Math.abs(b.s) - b.d) * t) : a.d + (b.d - a.d) * t; a.s = s; a.ok = ok; return a;
};
export function inlandAt(lat, lon) {
  if (!inland.ready) return null; let any = null;
  for (const G of REGIONS) {
    if (lat < G.lat0 || lat > G.lat1 || lon < G.lon0 || lon > G.lon1) continue;
    const { W, H, dist: D } = G, fx = (lon - G.lon0) / G.dlon - 0.5, fy = (G.lat1 - lat) / G.dlat - 0.5;
    const x0 = Math.max(0, Math.min(W - 2, Math.floor(fx))), y0 = Math.max(0, Math.min(H - 2, Math.floor(fy)));
    const tx = Math.max(0, Math.min(1, fx - x0)), ty = Math.max(0, Math.min(1, fy - y0)), k = y0 * W + x0;
    if (D[k] === 255 && D[k + 1] === 255 && D[k + W] === 255 && D[k + W + 1] === 255) continue;
    const bl = A => (A[k] * (1 - tx) + A[k + 1] * tx) * (1 - ty) + (A[k + W] * (1 - tx) + A[k + W + 1] * tx) * ty, S = G.thin; let d = (bl(D) - 128) / 1.5;
    if (S[k] || S[k + 1] || S[k + W] || S[k + W + 1]) {
      const lx = G.dlon * inland.mpd * Math.cos(lat * D2R), ly = G.dlat * inland.mpd, a = corner(_a, D[k], S[k]), b = corner(_b, D[k + 1], S[k + 1]), c = corner(_c, D[k + W], S[k + W]), e = corner(_e, D[k + W + 1], S[k + W + 1]);
      d = between(between(a, b, tx, lx), between(c, e, tx, lx), ty, ly).d;
    }
    if (any && any.d <= d) continue;
    _q.d = d; _q.level = inland.water + bl(G.level) / 2; const w = G.who[Math.round(fy) * W + Math.round(fx)] ?? 255; _q.who = w === 255 ? -1 : G.base + w; any = _q;
  }
  return any;
}
export const inlandName = who => NAMES[who] || '';
