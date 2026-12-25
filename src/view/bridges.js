// Bridges: wherever a road runs over a river, a lake or an arm of the sea, it climbs a short ramp and crosses on a bridge.
// Highways (towns.js) get pale stone arches with parapets, the farm tracks round the home field (world3d.js) timber trestles.
// A RoadLine is one whole road: it finds the water under it once (lazily) and then tells how high the road lies anywhere along
// it, so the ribbon and the bridge agree, also where a road is cut into one piece per tile. Scenery only, without colliders.
import * as THREE from 'three';
import { R, WATER } from '../sim/planet.js';
import { frameAt } from '../sim/townplan.js';
import { done } from '../sim/tiles.js';
import { RoadLine, RoadNet, onto, LIFT, clamp } from '../sim/roadline.js';
export { RoadLine, RoadNet, onto };

const C0 = Object.fromEntries(Object.entries({
  wall: '#dccdb0', ring: '#c3ad88', cap: '#f1e7d2', pier: '#d0bf9f', under: '#9c8c72', post: '#e8dcc2',
  beam: '#a8774a', rail: '#c08d59', leg: '#8f6640', dirt: '#c9ad72',
}).map(([k, v]) => [k, new THREE.Color(v)]));
const PLANKS = ['#cfa06c', '#c39460', '#d8ad79', '#bb8b58'].map(c => new THREE.Color(c)), C = C0;
const cols = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new THREE.Color(v)]));
const PAINT = cols({ rust: '#b5533c', sage: '#7fa08a', silver: '#aeb8bd', sky: '#7fa9c6', golden: '#d4552f', white: '#f2f1ea', cream: '#e9dfc8', sun: '#f0bf55', red: '#c9402f', vermilion: '#dd4a2c', barn: '#b23a2c', grey: '#9a938a' });
const CONCRETE = new THREE.Color('#d3cdbf'), SHADE = new THREE.Color('#a59f92'), DARK = new THREE.Color('#2a2a33'), RAIL = new THREE.Color('#eef0ea');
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

// The bridges and tunnel mouths of a list of [RoadLine, span] and [RoadLine, tunnel, end (0 or 1)] as one geometry, or null.
const DRAW = { stone, timber, trestle: timber, truss, girder, arch, stayed, suspension, covered, red };
export function* bridgeSteps(list) {   // one after the other (sim/tiles.js, done)
  if (!list.length) return null;
  const M = new Faces(); for (const [line, span, end] of list) { end === undefined ? (DRAW[span.look?.kind] || stone)(M, line, span, span.look || {}) : portal(M, line, span, end); yield; }
  return M.pos.length ? M.geometry() : null;
}
export const bridgeGeometry = list => done(bridgeSteps(list));

// What both kinds need: points beside the road at a height, boxes standing on it, the road's surface, and where its ramps end.
function site(M, L, b) {
  const F = frameAt(L.middle(b)), up = F.c, cache = new Map();
  // d: up, n: to the left, t: forward along the road, y: the road's surface.
  const at = s => { let q = cache.get(s); if (!q) { const d = L.dir(s), g = L.ground(d), n = L.side(s), t = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]]; cache.set(s, q = { d, n, t, y: L.deck(s, g) + LIFT }); } return q; };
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
  // A straight bar between two places [s, o, h], `w` thick (and `d` high).
  const bar = (A, B, w, color, d = w) => {
    const p = pt(...A), q = pt(...B), t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...t); if (l < 1e-3) return;
    let u = up, x = cross(t, u); if (Math.hypot(...x) < 0.05 * l) { u = at(A[0]).t; x = cross(t, u); } x = scale(x, 0.5 * w / Math.hypot(...x)); let y = cross(x, t); y = scale(y, 0.5 * d / Math.hypot(...y));
    const c = (P, i, j) => [P[0] + x[0] * i + y[0] * j, P[1] + x[1] * i + y[1] * j, P[2] + x[2] * i + y[2] * j];
    for (const [i, j, k, m, out] of [[-1, 1, 1, 1, y], [-1, -1, 1, -1, scale(y, -1)], [1, -1, 1, 1, x], [-1, -1, -1, 1, scale(x, -1)]]) M.quad(c(p, i, j), c(q, i, j), c(q, k, m), c(p, k, m), out, color);
  };
  // A beam that follows the road from s0 to s1, between o0 and o1 beside its middle and z0 and z1 over its surface.
  const beam = (s0, s1, o0, o1, z0, z1, color, gap = 3, skip = false) => {
    if (s1 - s0 < 0.02) return; const S = steps(s0, s1, gap);
    for (let i = 1; i < S.length; i++) {
      const s = S[i - 1], e = S[i], q = at(s), ys = q.y, ye = at(e).y; if (skip && L.joints.length && L.taken((s + e) / 2, (o0 + o1) / 2)) continue;
      M.quad(pt(s, o0, ys + z1), pt(e, o0, ye + z1), pt(e, o1, ye + z1), pt(s, o1, ys + z1), q.d, color);
      M.quad(pt(s, o0, ys + z0), pt(e, o0, ye + z0), pt(e, o1, ye + z0), pt(s, o1, ys + z0), scale(q.d, -1), color);
      M.quad(pt(s, o1, ys + z0), pt(e, o1, ye + z0), pt(e, o1, ye + z1), pt(s, o1, ys + z1), q.n, color);
      M.quad(pt(s, o0, ys + z0), pt(e, o0, ye + z0), pt(e, o0, ye + z1), pt(s, o0, ys + z1), scale(q.n, -1), color);
    }
  };
  // Walls under a ramp, from the ground up to the road, and the road's edge.
  const ramp = (x, y, color, cap) => { if (y - x > 0.02) steps(x, y, 2).forEach((s, i, S) => { if (!i) return; const e = S[i - 1], q = at(e); for (const j of [-1, 1]) { const o = j * (L.half + 0.25), out = j > 0 ? q.n : scale(q.n, -1);
    M.quad(pt(e, o, Math.min(low(e, o) - 0.5, q.y - 0.3)), pt(s, o, Math.min(low(s, o) - 0.5, at(s).y - 0.3)), pt(s, o, at(s).y - 0.05), pt(e, o, q.y - 0.05), out, color);
    M.quad(pt(e, j * (L.half - 0.1), q.y - 0.05), pt(s, j * (L.half - 0.1), at(s).y - 0.05), pt(s, o, at(s).y - 0.05), pt(e, o, q.y - 0.05), q.d, cap || color); } }); };
  // A road with a profile lies on banks of its own (towns.js), so there the bridge is only the bridge.
  return { F, up, at, pt, low, box, bar, beam, ramp, a: L.prof ? Math.max(0, b.s0 - 3) : foot(b.s0, -1), z: L.prof ? Math.min(L.length, b.s1 + 3) : foot(b.s1, 1) };
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const steps = (a, b, gap) => { const n = Math.max(1, Math.ceil((b - a) / gap)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };

// Masonry by region: [wall, ring of the arch, cap, buttress].
const TONES = Object.fromEntries(Object.entries({
  sand: ['#dccdb0', '#c3ad88', '#f1e7d2', '#d0bf9f'], grey: ['#b9b8b2', '#94948f', '#dedcd3', '#a9a8a2'], white: ['#ece8de', '#cfc8ba', '#fbf8f0', '#ddd7ca'], rose: ['#dcb5a0', '#b98873', '#f0d8c8', '#cfa48e'],
  ochre: ['#d9b476', '#b68c50', '#f0d9a8', '#c9a262'], red: ['#c8806a', '#9f5b48', '#e8c0a8', '#b86f5a'],
}).map(([k, v]) => [k, v.map(c => new THREE.Color(c))]));
function stone(M, L, b, look = {}) {
  const [wall, ring, cap, pierC] = TONES[look.tone] || TONES.sand, C = { ...C0, wall, ring, cap, pier: pierC, post: cap };
  const { at, pt, low, box, a, z } = site(M, L, b), h = L.half, o1 = h + 0.55, len = b.s1 - b.s0, n = Math.max(1, Math.round(len / (b.high > 9 ? 12 : 10.5))), pier = b.high > 9 ? 2.2 : 1.5, W = (len - pier * (n + 1)) / n;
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
  // Knobs along the parapet (China), a whitewashed gate house with a tiled roof at one end (the Andes).
  if (look.balusters) for (let s = P0 + 2; s < P1 - 1; s += 2.4) for (const j of [-1, 1]) if (!L.taken(s, j * (h + 0.3), 0.2)) box(s, j * (h + 0.3), 0.2, 0.3, at(s).y + 0.8, at(s).y + 1.35, C.cap);
  if (look.gate && !L.taken(P0 - 1, 0, 3)) {
    const s = P0 - 0.4, y = at(s).y, wide = h + 1.5, W0 = TONES.white[0], T = new THREE.Color('#c8623e');
    for (const j of [-1, 1]) box(s, j * (h + 0.75), 1.5, 0.75, low(s, j * h) - 0.5, y + 4.6, W0);
    box(s, 0, 1.5, wide, y + 4.6, y + 6.4, W0); box(s, 0, 1.75, wide + 0.25, y + 4.5, y + 4.75, C.cap);
    for (const i of [-1, 1]) { const q = at(s); M.quad(pt(s, -wide - 0.5, y + 6.2, i * 2.2), pt(s, wide + 0.5, y + 6.2, i * 2.2), pt(s, wide + 0.5, y + 7.9), pt(s, -wide - 0.5, y + 7.9), scale(q.t, i), T); box(s, 0, 0.1, 0.55, y + 5, y + 6, DARK); }
    for (const j of [-1, 1]) { const q = at(s); M.quad(pt(s, j * wide, y + 6.3, -1.5), pt(s, j * wide, y + 6.3, 1.5), pt(s, j * wide, y + 7.7, 0.05), pt(s, j * wide, y + 7.7, -0.05), scale(q.n, j), W0); }
  }
}

const WOODS = { hardwood: { planks: ['#9c6b45', '#8d5f3c', '#a97650', '#835536'], beam: '#7a4e32', rail: '#8f6040', leg: '#6b452d' }, bamboo: { planks: ['#dcc07a', '#cfb069', '#e4cc8a', '#c5a45d'], beam: '#b8944c', rail: '#d9bb6e', leg: '#a98743' }, grey: { planks: ['#b9ab97', '#ab9d89', '#c4b7a4', '#a19380'], beam: '#8f8271', rail: '#e9e4d8', leg: '#85796a' } };
for (const w of Object.values(WOODS)) { w.planks = w.planks.map(c => new THREE.Color(c)); for (const k of ['beam', 'rail', 'leg']) w[k] = new THREE.Color(w[k]); }
function timber(M, L, b, look = {}) {
  const wood = WOODS[look.paint], PL = wood?.planks || PLANKS, C = wood ? { ...C0, ...wood } : C0;
  const { at, pt, low, box, a, z } = site(M, L, b), h = L.half, o1 = h + 0.2, neg = v => v.map(x => -x), P0 = Math.max(a, b.s0 - 2), P1 = Math.min(z, b.s1 + 2), len = P1 - P0;
  // Earth banks under the ramps, then the planks on two long beams.
  for (const [x, y] of [[a, P0], [P1, z]]) if (y - x > 0.02) steps(x, y, 2).forEach((s, i, S) => { if (i) for (const j of [-1, 1]) { const e = S[i - 1]; M.quad(pt(e, j * (h + 1.2), low(e, j * (h + 1.2)) - 0.1), pt(s, j * (h + 1.2), low(s, j * (h + 1.2)) - 0.1), pt(s, j * (h - 0.05), at(s).y - 0.06), pt(e, j * (h - 0.05), at(e).y - 0.06), at(s).d, C.dirt); } });
  const planks = Math.max(4, Math.round(len / 0.9)), S = steps(P0, P1, len / planks);
  for (let i = 1; i < S.length; i++) {
    const s = S[i - 1], e = S[i] - 0.05, q = at(s), qe = at(S[i]), w = o1 + 0.06 * (i * 7 % 3), col = PL[i * 5 % 4 ^ (i % 3 === 0 ? 1 : 0)];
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

// ---- the other kinds: a concrete or steel deck, and what carries it --------------------------------------------------------------------
// The deck from end to end with its edge and rails, walls under the ramps. Returns the site.
function deck(M, L, b, edge, rail, thick = 0.7, posts = true) {
  const T = site(M, L, b), h = L.half, { at, box, beam, ramp, a, z } = T, P0 = Math.max(a, b.s0 - 2), P1 = Math.min(z, b.s1 + 2);
  ramp(a, P0, CONCRETE, RAIL); ramp(P1, z, CONCRETE, RAIL);
  for (const j of [-1, 1]) beam(P0, P1, j > 0 ? h - 0.05 : -h - 0.6, j > 0 ? h + 0.6 : -h + 0.05, -thick, 0.12, edge, 3);
  beam(P0, P1, -h - 0.1, h + 0.1, -thick, -0.05, SHADE, 4);
  if (posts) for (const j of [-1, 1]) {
    beam(P0, P1, j * (h + 0.35) - 0.07, j * (h + 0.35) + 0.07, 0.95, 1.1, rail, 3, true); beam(P0, P1, j * (h + 0.35) - 0.05, j * (h + 0.35) + 0.05, 0.5, 0.6, rail, 3, true);
    for (const s of steps(P0, P1, 3)) if (!L.taken(s, j * (h + 0.35), 0.2)) box(s, j * (h + 0.35), 0.09, 0.09, at(s).y, at(s).y + 1.05, rail);
  }
  return { ...T, P0, P1, h };
}
// Round heads and square feet: a pier under the deck at s, down into the ground or the water.
const pier = (T, s, half, color, under = 0.7, thick = 0.9) => { const { at, box, low } = T, y = at(s).y - under; box(s, 0, thick * 0.5, half, low(s, 0) - 1, y - 0.5, color); box(s, 0, thick * 0.75, half + 0.5, y - 0.6, y + 0.02, color); };

function girder(M, L, b, look) {
  const T = deck(M, L, b, PAINT[look.paint] || PAINT.cream, RAIL, 0.9), { P0, P1, h, beam } = T, len = P1 - P0, n = Math.max(1, Math.round(len / 13));
  for (const o of [-h * 0.6, h * 0.6]) beam(P0, P1, o - 0.35, o + 0.35, -1.5, -0.8, CONCRETE, 4);
  for (let i = 1; i < n; i++) pier(T, P0 + len * i / n, h * 0.55, CONCRETE, 1.4);
}

function truss(M, L, b, look) {
  const col = PAINT[look.paint] || PAINT.rust, T = deck(M, L, b, col, col, 0.8, false), { P0, P1, h, at, bar, box, beam } = T, len = P1 - P0, n = Math.max(3, Math.round(len / 4.2)), o = h + 0.3, S = steps(P0, P1, len / n), N = S.length - 1;
  const arched = len > 30, top = i => { const t = i / N; return i === 0 || i === N ? 0.1 : 4.9 + (arched ? 2.4 * 4 * t * (1 - t) - 0.8 : 0); }, Y = (i, z) => at(S[i]).y + z;
  for (const j of [-1, 1]) {
    for (let i = 1; i <= N; i++) {
      bar([S[i - 1], j * o, Y(i - 1, top(i - 1))], [S[i], j * o, Y(i, top(i))], 0.42, col);                                           // upper edge
      if (i > 1 && i < N) i <= N / 2 ? bar([S[i - 1], j * o, Y(i - 1, top(i - 1))], [S[i], j * o, Y(i, 0)], 0.2, col, 0.3) : bar([S[i - 1], j * o, Y(i - 1, 0)], [S[i], j * o, Y(i, top(i))], 0.2, col, 0.3);
      if (i < N) bar([S[i], j * o, Y(i, 0)], [S[i], j * o, Y(i, top(i))], 0.28, col);
    }
    beam(P0, P1, j * o - 0.06, j * o + 0.06, 0.95, 1.12, RAIL, 4);
  }
  for (let i = 1; i < N; i++) { bar([S[i], -o, Y(i, top(i))], [S[i], o, Y(i, top(i))], 0.26, col); if (i > 1 && i % 2 === 0) { bar([S[i - 1], -o, Y(i - 1, top(i - 1))], [S[i], o, Y(i, top(i))], 0.14, col); bar([S[i - 1], o, Y(i - 1, top(i - 1))], [S[i], -o, Y(i, top(i))], 0.14, col); } }
  const m = Math.max(1, Math.round(len / 26)); for (let i = 0; i <= m; i++) pier(T, P0 + 1 + (len - 2) * i / m, h * 0.8, CONCRETE, 0.75, 1.3);
}

// One wide arch under the road with slim columns on it (a valley), or low arches in a row (a river).
function arch(M, L, b, look) {
  const col = PAINT[look.paint] || PAINT.cream, T = deck(M, L, b, col, col, 0.7), { P0, P1, h, at, bar, low } = T, len = P1 - P0, n = b.high > 8 ? Math.max(1, Math.round(len / 60)) : Math.max(1, Math.round(len / 20)), W = len / n;
  for (let k = 0; k < n; k++) {
    const u = P0 + k * W, m = 14, E = Array.from({ length: m + 1 }, (_, i) => { const x = i / m, s = u + 0.8 + (W - 1.6) * x, foot = Math.max(WATER + 0.4, Math.min(low(u + 1.5, 0), low(u + W - 1.5, 0), at(u + W / 2).y - Math.min(W * 0.42, b.high))), crown = at(s).y - 1.1; return [s, foot + (crown - foot) * 4 * x * (1 - x)]; });
    for (const o of [-h * 0.62, h * 0.62]) {
      for (let i = 1; i <= m; i++) bar([E[i - 1][0], o, E[i - 1][1]], [E[i][0], o, E[i][1]], 1.1, col, 0.8);
      for (let i = 1; i < m; i++) if (i % 2 === 0 || b.high > 8) { const y = at(E[i][0]).y - 0.7; if (y - E[i][1] > 0.7) bar([E[i][0], o, E[i][1]], [E[i][0], o, y], 0.42, col); }
    }
    if (k) pier(T, u, h * 0.8, col, 0.7, 1.3);
  }
}

// A tall frame of two legs that lean together (A) or stand upright (H), with bars across.
function tower(T, s, o, high, lean, col) {
  const { at, bar, low, box } = T, y = at(s).y, top = y + high, g = Math.min(low(s, -o), low(s, o)) - 1, at2 = h => o * (1 - lean * Math.max(0, (h - y) / high));
  for (const j of [-1, 1]) { bar([s, j * o * 1.06, g], [s, j * o, y], 1.15, col, 1.15); bar([s, j * o, y], [s, j * at2(top), top], 1, col, 1); box(s, j * o * 1.05, 1.3, 1.1, g, Math.max(low(s, 0), WATER) + 1.2, CONCRETE); }
  bar([s, -o, y - 1.1], [s, o, y - 1.1], 0.9, col, 0.9);
  for (const f of lean > 0.5 ? [0.72] : [0.55, 0.97]) bar([s, -at2(y + high * f), y + high * f], [s, at2(y + high * f), y + high * f], 0.7, col, 0.9);
  return top;
}
function stayed(M, L, b, look) {
  const col = PAINT[look.paint] || PAINT.white, wire = PAINT.white, T = deck(M, L, b, PAINT.white, RAIL, 1), { P0, P1, h, at, bar } = T, len = P1 - P0, o = h + 1.3, one = len < 46, high = Math.max(12, len * (one ? 0.42 : 0.3));
  const eMin = Math.max(P0 + 0.8, b.s0 + 0.4), eMax = Math.min(P1 - 0.8, b.s1 - 0.4);
  for (const c of one ? [0.5] : [0.24, 0.76]) {
    const s = P0 + len * c, top = tower(T, s, o, high, 0.86, col), reach = one ? len * 0.47 : len * 0.235;
    for (const j of [-1, 1]) for (const i of [-1, 1]) for (let k = 1; k <= 5; k++) { const e = s + i * reach * k / 5; if (e > eMin && e < eMax && !L.taken(e, j * (h + 0.45), 0.5)) bar([s, j * 0.35, top - 0.6 - (5 - k) * high * 0.055], [e, j * (h + 0.45), at(e).y], 0.13, wire); }
  }
  const m = Math.round(len / 24); for (let i = 1; i < m; i++) { const s = P0 + len * i / m; if (one ? Math.abs(s - P0 - len / 2) > 5 : Math.min(Math.abs(s - P0 - len * 0.24), Math.abs(s - P0 - len * 0.76)) > 5) pier(T, s, h * 0.5, CONCRETE, 1); }
}
function suspension(M, L, b, look) {
  const col = PAINT[look.paint] || PAINT.golden, T = deck(M, L, b, col, col, 0.9), { P0, P1, h, at, bar } = T, len = P1 - P0, o = h + 1, high = Math.max(10, len * 0.24), s0 = P0 + len * 0.17, s1 = P1 - len * 0.17;
  const top = [tower(T, s0, o, high, 0.06, col), tower(T, s1, o, high, 0.06, col)], n = Math.max(8, Math.round((s1 - s0) / 3.4)), up = o * 0.95;
  for (const j of [-1, 1]) {
    const line = i => { const t = i / n, s = s0 + (s1 - s0) * t, dip = 4 * t * (1 - t), y = top[0] + (top[1] - top[0]) * t; return [s, y - dip * (y - at(s).y - 1.7)]; };
    for (let i = 1; i <= n; i++) { const A = line(i - 1), B = line(i); bar([A[0], j * up, A[1]], [B[0], j * up, B[1]], 0.34, col); if (i < n && !L.taken(B[0], j * (h + 0.4), 0.4)) bar([B[0], j * up, B[1]], [B[0], j * (h + 0.4), at(B[0]).y], 0.11, col); }
    for (const [s, e, y] of [[s0, P0, top[0]], [s1, P1, top[1]]]) for (let i = 1; i <= 4; i++) { const f = t => [s + (e - s) * t, j * (up + (h + 0.4 - up) * t), y + (at(e).y + 0.3 - y) * (t * 1.25 - t * t * 0.25)]; bar(f((i - 1) / 4), f(i / 4), 0.34, col); if (i < 4) { const q = f(i / 4); if (!L.taken(q[0], j * (h + 0.4), 0.4)) bar(q, [q[0], j * (h + 0.4), at(q[0]).y], 0.11, col); } }
  }
}

// New England: a wooden house over the river, on stone feet.
function covered(M, L, b, look) {
  const col = PAINT[look.paint] || PAINT.barn, white = PAINT.white, roof = new THREE.Color(look.paint === 'white' ? '#6f8a78' : '#6e6a72'), T = deck(M, L, b, C0.beam, C0.rail, 0.8, false), { P0, P1, h, at, pt, box, beam } = T, o = h + 0.35, H = 4.7, R0 = 7.1, len = P1 - P0;
  for (const j of [-1, 1]) {
    const x = j * o; beam(P0, P1, x - 0.13, x + 0.13, -0.5, 1.7, col, 3); beam(P0, P1, x - 0.13, x + 0.13, 3.1, H, col, 3); beam(P0, P1, x - 0.2, x + 0.2, 1.62, 1.82, white, 3);
    for (const s of steps(P0 + 0.3, P1 - 0.3, 3.2)) box(s, x, 0.24, 0.17, at(s).y - 0.4, at(s).y + H, white);
  }
  steps(P0 - 0.7, P1 + 0.7, 3).forEach((s, i, S) => { if (!i) return; const e = S[i - 1], q = at(s), ys = at(clamp(s, P0, P1)).y, ye = at(clamp(e, P0, P1)).y;
    for (const j of [-1, 1]) for (const [z, n, c] of [[0, 1, roof], [-0.25, -1, C0.leg]]) M.quad(pt(e, j * (o + 0.75), ye + H - 0.45 + z), pt(s, j * (o + 0.75), ys + H - 0.45 + z), pt(s, 0, ys + R0 + z), pt(e, 0, ye + R0 + z), scale(q.d.map((v, k) => v + q.n[k] * j * 0.7), n), c); });
  for (const [s, i] of [[P0 - 0.05, -1], [P1 + 0.05, 1]]) {      // the ends: gable and a white frame
    const y = at(clamp(s, P0, P1)).y, q = at(s), out = scale(q.t, i), g = (x, z) => pt(s, x, y + z);
    M.quad(g(-o - 0.1, H - 0.5), g(o + 0.1, H - 0.5), g(0.06, R0 - 0.1), g(-0.06, R0 - 0.1), out, col); M.quad(g(-o - 0.1, H - 0.5), g(o + 0.1, H - 0.5), g(0.06, R0 - 0.1), g(-0.06, R0 - 0.1), scale(out, -1), col);
    box(s, 0, 0.16, o + 0.15, y + H - 0.75, y + H - 0.4, white); for (const j of [-1, 1]) box(s, j * o, 0.2, 0.3, y - 0.3, y + H - 0.4, white);
  }
  const m = Math.max(1, Math.round(len / 15)); for (let i = 0; i <= m; i++) { const s = P0 + 1 + (len - 2) * i / m; box(s, 0, 0.8, h + 0.6, T.low(s, 0) - 1, at(s).y - 0.75, TONES.grey[0]); }
}

// Japan: a red bridge with a high back, posts with dark caps.
function red(M, L, b) {
  const col = PAINT.vermilion, T = deck(M, L, b, col, col, 0.75, false), { P0, P1, h, at, box, beam } = T, len = P1 - P0, S = steps(P0, P1, 2.6), cap = new THREE.Color('#3d4450');
  for (const j of [-1, 1]) {
    const o = j * (h + 0.35); for (const [z0, z1, w] of [[1.12, 1.32, 0.12], [0.66, 0.78, 0.07], [0.3, 0.4, 0.07]]) beam(P0, P1, o - w, o + w, z0, z1, col, 2.6, true);
    S.forEach((s, i) => { if (L.taken(s, o, 0.2)) return; const big = i === 0 || i === S.length - 1 || i % 3 === 0; box(s, o, big ? 0.2 : 0.11, big ? 0.2 : 0.11, at(s).y - 0.5, at(s).y + (big ? 1.7 : 1.15), col); if (big) { box(s, o, 0.26, 0.26, at(s).y + 1.7, at(s).y + 1.95, cap); } });
  }
  const n = Math.max(2, Math.round(len / 7)); for (let i = 1; i < n; i++) { const s = P0 + len * i / n; for (const j of [-1, 0, 1]) box(s, j * h * 0.75, 0.28, 0.28, T.low(s, 0) - 1, at(s).y - 0.7, col); box(s, 0, 0.24, h * 0.95, at(s).y - 1.7, at(s).y - 1.35, col); }
}

// ---- a tunnel mouth: a stone front with an arch, set where the road goes under the ground ------------------------------------------------
function portal(M, L, t, end) {
  const dir = end ? -1 : 1, start = end ? t.s1 : t.s0, high = (s, o) => L.ground(L.dir(s, o)), level = s => L.own(s, high(s, 0));
  // The front stands as far in as the ground across the road is still below it; the vault behind it goes on until the hill covers it.
  let s0 = clamp(start - dir * 12, 0, L.length); for (let k = -12; k <= 10; k += 0.5) { const s = clamp(start + dir * k, 0, L.length), y = level(s); if (Math.max(high(s, -4.4), high(s, 0), high(s, 4.4)) > y + 0.35) break; s0 = s; }
  let s1 = s0; for (let k = 1; k < 34; k++) { s1 = clamp(s0 + dir * k, t.s0, t.s1); if (Math.min(high(s1, -5), high(s1, 5), high(s1, 0)) > level(s1) + 7.2) break; }
  const { at, pt, low, box } = site(M, L, { s0: Math.min(s0, s1), s1: Math.max(s0, s1) }), C = { ...C0, wall: TONES.grey[0], ring: TONES.grey[2], cap: TONES.grey[2] }, y = level(s0) + LIFT, q = at(s0), out = scale(q.t, -dir), W = 6, H = 7.4, w = 4.2, up = 2.5, r = 3.3;
  const face = (o, h, a = 0) => pt(s0, o, y + h, a * dir), n = 14, A = Array.from({ length: n + 1 }, (_, i) => { const f = Math.PI * i / n; return [-Math.cos(f) * w, up + Math.sin(f) * r]; });
  const O = A.map(([x, z], i) => { const f = i / n; return f < 0.25 ? [-W, H * f / 0.25] : f > 0.75 ? [W, H * (1 - f) / 0.25] : [-W + 2 * W * (f - 0.25) / 0.5, H]; });
  const P = [[-w, 0], ...A, [w, 0]], Q = [[-W, 0], ...O.map(([x, z], i) => i === 0 ? [-W, 1.2] : i === n ? [W, 1.2] : [x, z]), [W, 0]];
  for (let i = 1; i < P.length; i++) {
    M.quad(face(...P[i - 1]), face(...P[i]), face(...Q[i]), face(...Q[i - 1]), out, C.wall);
    const c = [0, up], k = 1.14, big = ([x, z]) => [x * k, z > up ? up + (z - up) * k : z]; M.quad(face(...P[i - 1], -0.12), face(...P[i], -0.12), face(...big(P[i]), -0.12), face(...big(P[i - 1]), -0.12), out, C.ring);
    M.quad(face(...P[i - 1], -0.12), face(...P[i], -0.12), face(...P[i], 0.8), face(...P[i - 1], 0.8), pt(s0, 0, 0).map((v, x) => face(...c)[x] - face(...P[i])[x]), C.wall);
    M.quad(face(...P[i - 1], 0.6), face(...P[i], 0.6), face(0, up, 0.6), face(0, up, 0.6), out, DARK);
  }
  M.quad(face(-w, 0, 0.6), face(w, 0, 0.6), face(0, up, 0.6), face(0, up, 0.6), out, DARK);
  box(s0, 0, 0.55, W + 0.4, y + H - 0.1, y + H + 0.55, C.cap); for (const j of [-1, 1]) box(s0, j * W, 0.7, 0.8, Math.min(low(s0, j * W), y) - 1.5, y + H + 1, C.wall);
  box(s0, 0, 0.12, 0.85, y + up + r + 0.15, y + up + r + 1.3, C.cap);                                                       // keystone
  M.quad(face(-W, 0), face(W, 0), pt(s0, W, Math.min(low(s0, W), y) - 1.5), pt(s0, -W, Math.min(low(s0, -W), y) - 1.5), out, C.wall);
  const len = Math.abs(s1 - s0), S = steps(0, len, 3).map(k => s0 + dir * k);
  for (let i = 1; i < S.length; i++) for (const j of [-1, 1]) {       // the vault's outside, until the hill hides it
    const s = S[i - 1], e = S[i], ys = level(s) + LIFT, ye = level(e) + LIFT; M.quad(pt(s, j * W, Math.min(low(s, j * W), ys) - 1), pt(e, j * W, Math.min(low(e, j * W), ye) - 1), pt(e, j * W, ye + H - 0.6), pt(s, j * W, ys + H - 0.6), scale(at(s).n, j), C.wall);
    M.quad(pt(s, j * W, ys + H - 0.6), pt(e, j * W, ye + H - 0.6), pt(e, 0, ye + H + 0.2), pt(s, 0, ys + H + 0.2), at(s).d, C.pier);
  }
}
