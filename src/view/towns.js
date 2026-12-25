// Draws the towns and highways planned by sim/settlements.js. Buildings, landmarks and props go through decor's put(), so they are listed per
// tile and drawn by terrain.js like all other decor. Streets and squares are ribbons on the drawn ground, built for
// a tile when it gets its near detail (Towns.mesh, called by terrain.js) and freed with it.
import * as THREE from 'three';
import { R, inlandDir } from '../sim/planet.js';
import { meshHeightCache } from '../sim/tiles.js';
import { frameAt } from '../sim/townplan.js';
import { RoadLine, RoadNet, bridgeSteps, onto } from './bridges.js';
import { mats } from './toy.js';
import { yawFor } from './facing.js';

export { yawFor };
const Y = new THREE.Vector3(0, 1, 0);
const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };

// Footprints of the loaded models, for the planner: width along x, depth along z (the kit's front is +z).
export function catalogOf(kinds) {
  const out = {};
  for (const [name, k] of Object.entries(kinds)) {
    if (!k?.geo) continue;
    k.geo.boundingBox || k.geo.computeBoundingBox();
    const b = k.geo.boundingBox;
    out[name] = { w: b.max.x - b.min.x, d: b.max.z - b.min.z, h: b.max.y };
  }
  return out;
}


// Colours: one grey asphalt for every street (so where streets overlap at a crossing nothing flickers), a dashed
// white line on the main roads, pale stone pavements round the blocks, warm stone squares.
// Dirt is the farm tracks' colour (world3d.js). Asphalt lies above the dirt tracks (0.16 m) so a street wins where
// they meet.
const C = Object.fromEntries(Object.entries({
  road: '#979ea5', dash: '#f7f3e7', walk: '#e4ddcf', plaza: '#eadcc0', dirt: '#dcc08e', dirtSide: '#c9ad72', bank: '#d3c19c', red: '#c4683c', redSide: '#a9532e', ballast: '#a89a88', sleeper: '#6b5040', rail: '#c3c8cc',
}).map(([k, v]) => [k, new THREE.Color(v)]));
const LIFT = { road: 0.2, walk: 0.22, plaza: 0.21, dash: 0.24, dirt: 0.16 };

// Side offsets along a 2D polyline with mitred bends: at a bend the offset is scaled by 1 / cos(half the turn), so
// the ribbon keeps its full width round a corner (and meets the block kerbs, which are offset the same way) instead
// of pinching; capped for very sharp turns.
function sides(P) {
  const n = P.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[Math.min(n - 1, i + 1)];
    let t1x = b[0] - a[0], t1y = b[1] - a[1], t2x = c[0] - b[0], t2y = c[1] - b[1];
    const l1 = Math.hypot(t1x, t1y), l2 = Math.hypot(t2x, t2y);
    if (l1 < 1e-6) { t1x = t2x; t1y = t2y; } else { t1x /= l1; t1y /= l1; }
    if (l2 < 1e-6) { t2x = t1x; t2y = t1y; } else { t2x /= l2; t2y /= l2; }
    let mx = -(t1y + t2y), my = t1x + t2x;
    const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
    const k = 1 / Math.max(0.35, mx * -t1y + my * t1x);
    out.push([mx * k, my * k]);
  }
  return out;
}
// Points every ~step metres; the third number says how far along P each lies (2.5: halfway from its third point to the fourth).
function resample2(P, step) {
  const out = [[...P[0], 0]];
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, i - 1 + k / n]);
  }
  return out;
}

export class Towns {
  constructor() {
    this.byTile = new Map();
    this.hwTile = new Map();       // tile id -> highway pieces { pts: [dirs], w, kind }
    this.plans = [];
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.stats = { towns: 0, buildings: 0, dropped: 0, steep: 0 };
  }

  // Put a plan in the world. put(kind, dir, opts) is decor's; tileOf(dir) its tile id; clear(dir, radius) keeps trees,
  // flowers and scenery off a spot.
  add(plan, put, tileOf, clear) {
    const F = plan.F = frameAt(plan.c), pos = (x, y) => V3(F.dir(x, y)), ground = meshHeightCache();
    const place = (kind, x, y, fx, fy, o = {}) => {
      const d = pos(x, y), ok = put(kind, d, { yaw: yawFor(d, F.vec(fx, fy)), ground: ground(d.x, d.y, d.z), ...o });
      if (!ok) this.stats.dropped++;
      return ok;
    };
    // A building stands on the lowest point of the drawn ground under it (corners, edge middles and centre), set
    // 10 cm in, so it never floats; the planner kept the fall under each one small.
    const hs = (x, y) => { const d = F.dir(x, y); return ground(d[0], d[1], d[2]); };
    // NaN if the ground falls too much under it (sunk more than about a metre on the high side): a house is then left
    // out; a landmark stays, set on its lowest point all the same.
    const base = (b, w, d, keep = false) => {
      const ux = -b.fy, uy = b.fx;
      let lo = Infinity, hi = -Infinity;
      for (const a of [-1, 0, 1]) for (const c of [-1, 0, 1]) {
        const h = hs(b.x + ux * a * w / 2 + b.fx * c * d / 2, b.y + uy * a * w / 2 + b.fy * c * d / 2);
        lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
      return hi - lo > (plan.whole ? 1.3 : 0.8) + 0.02 * Math.max(w, d) && !keep ? NaN : Math.max(0.1, hs(b.x, b.y) - lo + 0.1);
    };
    for (const b of plan.buildings) {
      const sink = base(b, b.w, b.d);
      if (Number.isNaN(sink)) { this.stats.steep++; continue; }
      if (place(b.kind, b.x, b.y, b.fx, b.fy, { scale: b.sc, color: b.tint, sink })) this.stats.buildings++;
    }
    for (const s of plan.slots) if (s.kind) place(s.kind, s.x, s.y, s.fx, s.fy, { scale: s.sc, color: '#ffffff', sink: base(s, s.w, s.d, true) });
    for (const p of plan.props) {
      const d = F.dir(p.x, p.y); if (inlandDir(d[0], d[1], d[2])?.d < 40 && this.net?.over(d, hs(p.x, p.y))) continue;      // no lamp under a bridge
      const o = Array.isArray(p.sc) ? { size: p.sc, sink: 0.1 } : { scale: p.sc, sink: p.kind === 'fountain' ? 0.25 : 0.12 };
      place(p.kind, p.x, p.y, p.fx, p.fy, o);
    }
    // Streets and squares: drawn with the tile of the town's centre; trees and flowers kept off them.
    for (const r of plan.roads) for (let i = 0; i < r.pts.length; i += 2) clear(pos(...r.pts[i]), r.w / 2 + 1);
    for (const p of plan.pads) {
      const xs = p.poly.map(q => q[0]), ys = p.poly.map(q => q[1]);
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 4) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 4) if (inPoly(x, y, p.poly)) clear(pos(x, y), 3.5);
    }
    const id = tileOf(V3(F.c));
    (this.byTile.get(id) || this.byTile.set(id, []).get(id)).push(plan);
    this.plans.push(plan);
    this.stats.towns++;
  }

  // Highways and tracks between towns ({ pts: [dirs], w, kind: 'road' | 'dirt' | 'red' (a track of red earth) | 'rail' }), cut into one piece per tile (each
  // piece runs one point into its neighbours, so they join). `line` is the whole road, which knows its bridges (bridges.js).
  addHighways(list, tileOf) {
    this.tileOf = tileOf; const ground = meshHeightCache(), net = this.net = new RoadNet();
    for (const h of list) {
      if (h.pts.length < 2) continue;
      const ids = h.pts.map(d => tileOf(V3(d))), line = net.add(new RoadLine(h.pts, h.w / 2, ground, h.prof)); line.dirt = h.kind !== 'road'; line.bridge = h.bridge;
      let s = 0;
      for (let i = 1; i <= ids.length; i++) {
        if (i < ids.length && ids[i] === ids[s]) continue;
        const pts = h.pts.slice(Math.max(0, s - 1), Math.min(h.pts.length, i + 1));
        const id = ids[s];
        (this.hwTile.get(id) || this.hwTile.set(id, []).get(id)).push({ pts, w: h.w, kind: h.kind, line, from: Math.max(0, s - 1) });
        s = i;
      }
    }
  }

  // What terrain.js adds to a tile's group when it gets near detail (null if there is nothing): the streets, and the
  // far-away houses as one mesh (farTowns.js), which takes them over from the tile's own instanced ones.
  *mesh(tileId) {   // step by step (sim/tiles.js, done)
    const parts = [yield* this.streets(tileId), yield* this.bridges(tileId)]; yield; if (this.far) parts.push(yield* this.far.mesh(tileId)); yield;
    for (let i = parts.length; i--;) if (!parts[i]) parts.splice(i, 1);
    if (!parts.length) return null;
    const g = new THREE.Group(); g.add(...parts);
    g.addEventListener('added', () => this.far?.adopt(g.parent));
    g.dispose = () => parts.forEach(m => m.dispose());       // terrain.js frees a tile's group children with dispose()
    return g;
  }
  // The bridges of one tile (those whose middle lies in it), or null.
  *bridges(tileId) {
    const list = [], seen = new Set();
    for (const { line } of this.hwTile.get(tileId) || []) {
      if (seen.has(line)) continue; seen.add(line);
      for (const b of line.spans) if (this.tileOf(V3(line.middle(b))) === tileId) list.push([line, b]);
      for (const q of line.tunnels) for (const end of [0, 1]) if (this.tileOf(V3(line.dir(end ? q.s1 : q.s0))) === tileId) list.push([line, q, end]);
    }
    yield; const geo = yield* bridgeSteps(list); if (!geo) return null;
    const m = new THREE.Mesh(geo, mats.toy); m.castShadow = m.receiveShadow = true; m.dispose = () => geo.dispose();
    return m;
  }
  // The street mesh of one tile, or null.
  // Everything is a strip: rows of points laid on the drawn ground every ~3 m, with the rows that add nothing (straight
  // and level with their neighbours, as on levelled town ground) left out.
  *streets(tileId) {
    const plans = this.byTile.get(tileId) || [], hws = this.hwTile.get(tileId) || [];
    if (!plans.length && !hws.length) return null;
    const ground = meshHeightCache(), S = new Strips();
    for (const plan of plans) {
      const F = plan.F, hs = (x, y) => { const d = F.dir(x, y); return ground(d[0], d[1], d[2]); };
      const row = (a, b) => [a[0], a[1], hs(a[0], a[1]), b[0], b[1], hs(b[0], b[1])];
      const reach = Math.max(0, ...plan.roads.flatMap(r => r.pts.map(p => Math.hypot(p[0], p[1])))), raised = this.net?.raised(F.c, reach + 45) || []; yield;
      for (const r of plan.roads) {
        const P = r.pts, h = r.w / 2, side = sides(P), rows = P.map((p, i) => row([p[0] - side[i][0] * h, p[1] - side[i][1] * h], [p[0] + side[i][0] * h, p[1] + side[i][1] * h]));
        // Near a bridge the street climbs onto its ramp, on a bank of its own.
        if (raised.length) {
          const up = P.map((p, i) => { const g = hs(p[0], p[1]), y = onto(raised, F.dir(p[0], p[1]), g, h), q = rows[i], over = y > g + 0.02 || g - Math.min(q[2], q[5]) > 0.25; q[2] = Math.max(q[2], y); q[5] = Math.max(q[5], y); return over; });
          S.banks(F, side, rows, up, hs);
        }
        S.strip(F, rows, LIFT.road, C.road);
        if (r.cls === 'main') S.dashes(F, P, side, rows, q => plan.crossings.some(c => Math.hypot(c[0] - q[0], c[1] - q[1]) < h + 4));
        yield;
      }
      // Pavements: the ring between a block's kerb and its lots.
      for (const s of plan.sidewalks) {
        const O = s.outer, I = s.inner, n = O.length;
        if (I.length !== n) continue;
        const rows = [];
        for (let i = 0; i <= n; i++) {
          const a = i % n, b = (i + 1) % n, k = i === n ? 1 : Math.max(1, Math.ceil(Math.hypot(O[b][0] - O[a][0], O[b][1] - O[a][1]) / 3));
          for (let m = 0; m < k; m++) rows.push(row(mix(O[a], O[b], m / k), mix(I[a], I[b], m / k)));
        }
        S.strip(F, rows, LIFT.walk, C.walk); yield;
      }
      // Squares: strips from the middle out to each edge.
      for (const p of plan.pads) {
        const Q = p.poly, n = Q.length, c = [Q.reduce((a, q) => a + q[0], 0) / n, Q.reduce((a, q) => a + q[1], 0) / n], color = C[p.cls] || C.plaza;
        for (let i = 0; i < n; i++) {
          const A = Q[i], B = Q[(i + 1) % n], k = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 6)), rings = Math.max(1, Math.ceil(Math.max(Math.hypot(A[0] - c[0], A[1] - c[1]), Math.hypot(B[0] - c[0], B[1] - c[1])) / 4));
          for (let m = 0; m < k; m++) {
            const a = mix(A, B, m / k), b = mix(A, B, (m + 1) / k), rows = [];
            for (let r = 0; r <= rings; r++) rows.push(row(mix(c, a, r / rings), mix(c, b, r / rings)));
            S.strip(F, rows, LIFT.plaza, color);
          }
        }
      }
    }
    // Highways and tracks: an asphalt ribbon with a dashed line, or a two-tone dirt track; over water it rises
    // onto its bridge.
    for (const hw of hws) {
      const F = frameAt(hw.pts[hw.pts.length >> 1]);
      const P = resample2(hw.pts.map(d => F.local(d)), 3), h = hw.w / 2, side = sides(P), dirt = hw.kind !== 'road';
      const L = hw.line, up = [], under = [], levels = [], level = (p, n) => {
        const i = Math.min(hw.pts.length - 2, Math.floor(p[2])) + hw.from, d = F.dir(p[0], p[1]), g = ground(d[0], d[1], d[2]), s = L.cum[i] + (L.cum[i + 1] - L.cum[i]) * (p[2] + hw.from - i);
        if (L.prof) {
          const y = L.deck(s, g), e = [-h, h].map(o => { const q = F.dir(p[0] + side[n][0] * o, p[1] + side[n][1] * o); return ground(q[0], q[1], q[2]); }), low = Math.min(...e), hole = L.tunnels.find(t => s > t.s0 - 12 && s < t.s1 + 12);
          under[n] = !!hole && s > hole.s0 + 3 && s < hole.s1 - 3; if (hole && y < Math.max(g, ...e)) return -1e6 - y;      // in the tunnel's mouth it lies under the ground
          up[n] = !L.spans.some(b => s > b.s0 - 1 && s < b.s1 + 1) && Math.max(y, g, ...e) > low + 0.25; const top = Math.max(y, g, ...e); return Math.max(y, y > g + 0.6 ? y : g + (top - g) * Math.max(0, Math.min(1, (top - low - 0.3) / 0.6)));   // on a slope it lies on a shelf
        }
        if (!L.spans.some(b => s > b.s0 - 60 && s < b.s1 + 60) && !L.joints.some(j => j.over && s > j.s0 && s < j.s1)) return -Infinity;   // far from any bridge it follows the ground
        // Near one it lies level across, or a steep bank would show through it; up: here it needs a bank of its own.
        const y = L.deck(s, g), e = [-h, h].map(o => { const q = F.dir(p[0] + side[n][0] * o, p[1] + side[n][1] * o); return ground(q[0], q[1], q[2]); });
        up[n] = L.own(s, g) <= g + 0.04 && (y > g + 0.02 || g - Math.min(...e) > 0.25); return y;
      };
      yield; for (let n = 0; n < P.length; n++) { levels.push(level(P[n], n)); if (n % 24 === 23) yield; }
      const at = (i, o) => { const x = P[i][0] + side[i][0] * o, y = P[i][1] + side[i][1] * o, d = F.dir(x, y); return [x, y, levels[i] < -9e5 && levels[i] > -9e6 ? -1e6 - levels[i] : Math.max(levels[i], ground(d[0], d[1], d[2]))]; };
      const ribbon = (o0, o1, lift, color) => { const rows = P.map((_, i) => [...at(i, o0), ...at(i, o1)]); let k = 0; for (let i = 0; i <= rows.length; i++) if (i === rows.length || under[i]) { if (i - k > 1) S.strip(F, rows.slice(k, i), lift, color); k = i + 1; } return rows; };
      if (hw.kind === 'rail') {   // a railway: gravel, sleepers, two rails
        const rows = ribbon(-h, h, 0.1, C.ballast); S.sleepers(F, P, side, rows, i => under[i], h * 0.6); for (const o of [-h * 0.325, h * 0.325]) ribbon(o - 0.12, o + 0.12, 0.34, C.rail);
        if (up.some(Boolean)) S.banks(F, side, rows, up, (x, y) => { const d = F.dir(x, y); return ground(d[0], d[1], d[2]); });
      } else if (dirt) { const [a, b] = hw.kind === 'red' ? [C.red, C.redSide] : [C.dirt, C.dirtSide]; ribbon(-h, -h * 0.55, LIFT.dirt, b); ribbon(-h * 0.55, h * 0.55, LIFT.dirt, a); ribbon(h * 0.55, h, LIFT.dirt, b); }
      else { const rows = ribbon(-h, h, LIFT.road, C.road); S.dashes(F, P, side, rows, (_, i) => under[i] || L.joints.length > 0 && L.taken(L.cum[Math.min(L.cum.length - 1, Math.round(P[i][2]) + hw.from)], 0, 3)); if (up.some(Boolean)) S.banks(F, side, rows, up, (x, y) => { const d = F.dir(x, y); return ground(d[0], d[1], d[2]); }); }
      yield;
    }
    yield; const m = new THREE.Mesh(S.geometry(), this.mat);
    m.receiveShadow = true;
    m.dispose = () => m.geometry.dispose();
    return m;
  }
}

const mix = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
// Collects strips into one indexed mesh. A row is [x, y, h, x, y, h]: its two ends in the frame F, with ground heights.
export class Strips {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  vert(F, x, y, h, color) {
    const d = F.dir(x, y), r = R + h;
    this.pos.push(d[0] * r, d[1] * r, d[2] * r); this.nor.push(d[0], d[1], d[2]); this.col.push(color.r, color.g, color.b);
    return this.pos.length / 3 - 1;
  }
  strip(F, rows, lift, color) {
    const keep = thin(rows); if (keep.length < 2) return;
    let a = -1, b = -1;
    for (const i of keep) {
      const q = rows[i], a1 = this.vert(F, q[0], q[1], q[2] + lift, color), b1 = this.vert(F, q[3], q[4], q[5] + lift, color);
      if (a >= 0) this.quad(a, b, b1, a1);
      a = a1; b = b1;
    }
  }
  // The earth banks under a stretch of road that lies above the ground (where up[i] says so), down from both its edges.
  banks(F, side, rows, up, hs) {
    for (const [k, j] of [[0, -1], [3, 1]]) {
      let part = [];
      const flush = () => { if (part.length > 1) this.strip(F, part, 0, C.bank); part = []; };
      rows.forEach((q, i) => {
        if (!up[i] && !up[i - 1] && !up[i + 1]) return flush();
        const w = 0.25 + 0.7 * Math.max(0, q[k + 2] - hs(q[k], q[k + 1])), x = q[k] + side[i][0] * j * w, y = q[k + 1] + side[i][1] * j * w;
        part.push([q[k], q[k + 1], q[k + 2] + LIFT.road - 0.03, x, y, hs(x, y) + 0.02]);
      });
      flush();
    }
  }
  // Two triangles, each wound to face away from the planet.
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  tri(a, b, c) {
    const p = this.pos, n = this.nor, A = a * 3, B = b * 3, D = c * 3;
    const x1 = p[B] - p[A], y1 = p[B + 1] - p[A + 1], z1 = p[B + 2] - p[A + 2], x2 = p[D] - p[A], y2 = p[D + 1] - p[A + 1], z2 = p[D + 2] - p[A + 2];
    const up = (y1 * z2 - z1 * y2) * n[A] + (z1 * x2 - x1 * z2) * n[A + 1] + (x1 * y2 - y1 * x2) * n[A + 2];
    if (up > 1e-9) this.idx.push(a, b, c); else if (up < -1e-9) this.idx.push(a, c, b);
  }
  // A dashed middle line, on the road's own surface: 3 m on, 3 m off (the points are ~3 m apart), none where skip(point).
  dashes(F, P, side, rows, skip) {
    const w = 0.14, mid = i => (rows[i][2] + rows[i][5]) / 2 + LIFT.dash;
    for (let i = 0; i + 1 < P.length; i += 2) {
      const a = P[i], b = P[i + 1], sa = side[i], sb = side[i + 1];
      if (skip && (skip(a, i) || skip(b, i + 1))) continue;
      this.quad(this.vert(F, a[0] - sa[0] * w, a[1] - sa[1] * w, mid(i), C.dash), this.vert(F, a[0] + sa[0] * w, a[1] + sa[1] * w, mid(i), C.dash),
        this.vert(F, b[0] + sb[0] * w, b[1] + sb[1] * w, mid(i + 1), C.dash), this.vert(F, b[0] - sb[0] * w, b[1] - sb[1] * w, mid(i + 1), C.dash));
    }
  }
  // Sleepers across a railway's bed, two to every step of the line; w: half their length.
  sleepers(F, P, side, rows, skip, w) {
    for (let i = 0; i + 1 < P.length; i++) for (const t of [0.25, 0.75]) {
      if (skip(i) || skip(i + 1)) continue; const a = P[i], b = P[i + 1], x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ex = (b[0] - a[0]) / l * 0.3, ey = (b[1] - a[1]) / l * 0.3, sx = side[i][0], sy = side[i][1];
      const h = k => rows[i][k] + (rows[i + 1][k] - rows[i][k]) * t + 0.24; this.quad(this.vert(F, x - sx * w - ex, y - sy * w - ey, h(2), C.sleeper), this.vert(F, x + sx * w - ex, y + sy * w - ey, h(5), C.sleeper), this.vert(F, x + sx * w + ex, y + sy * w + ey, h(5), C.sleeper), this.vert(F, x - sx * w + ex, y - sy * w + ey, h(2), C.sleeper));
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}
// Which rows of a strip to keep: the ends, and every row that a straight run over it would miss by more than 1.5 cm
// (in plan or in height); no run longer than 30 rows.
function thin(rows) {
  const n = rows.length, keep = [0];
  const fits = (i, j) => {
    const a = rows[i], b = rows[j], len = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(b[3] - a[3], b[4] - a[4]);
    if (len < 1e-6) return false;
    for (let k = i + 1; k < j; k++) {
      const c = rows[k], t = (Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(c[3] - a[3], c[4] - a[4])) / len;
      for (let m = 0; m < 6; m++) if (Math.abs(a[m] + (b[m] - a[m]) * t - c[m]) > 0.015) return false;
    }
    return true;
  };
  for (let i = 0; i < n - 1;) { let j = i + 1; while (j + 1 < n && j + 1 - i <= 30 && fits(i, j + 1)) j++; keep.push(j); i = j; }
  return keep;
}
