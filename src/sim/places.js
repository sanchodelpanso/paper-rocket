// Places built by hand after pictures: waterfalls, famous mountains, salt flats, lakes… Pure data and maths, no three.js (also runs in Node).
//
// Each place is one entry in a file of sim/places/ (see sim/places/README.md for every field). It is laid out in metres as it stands in its picture:
// u to the right, v ahead, seen along the bearing `look`; the viewer stands at about (0, −180), 90 m up. The place changes the ground (land, top), adds lakes
// and rivers (inland.js), says how the ground is painted (look), what grows there (plant, trees) and which models stand where (things).
// Everything fades into the land around over the last `fade` metres of its rim.
//
// The ground's own paint (rock in stripes, salt, lava…) and the tint of the water are drawn per pixel: tools/places.mjs asks look() for them on a fine grid and
// saves that as assets/terrain/places.bin (placeMap.js says how it is laid out), which view/placeGround.js reads. So after changing look(): `npm run places`; after
// changing land(), top(), lakes or rivers: bake the tiles as well.
import { R, PER_DEG } from './size.js';
import { noise, smooth } from './ridges.js';
import LIST from './places/index.js';
import ROLLS from './places/rolls.js';
import { curve, lineAt, ringAt } from './places/shape.js';

const RAD = Math.PI / 180;
export const PLACES = LIST;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rollOf = id => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973; return 1000 + h; };
PLACES.forEach((p, i) => {
  p.n = i; p.roll = ROLLS[p.id] ?? rollOf(p.id);   // its number in the list · the number everything left to chance in it hangs on
  p.rim ||= [[0, 0, p.r || 200]]; p.fade ||= 70; p.wob ??= 0.25 * p.fade; p.look3 = p.bearing * RAD;
  const a = p.at[0] * RAD, b = p.at[1] * RAD, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), E = [-sb, cb, 0], N = [-sa * cb, -sa * sb, ca], c = Math.cos(p.look3), s = Math.sin(p.look3);
  p.g = { c: [ca * cb, ca * sb, sa], X: E.map((e, k) => e * c - N[k] * s), Y: E.map((e, k) => e * s + N[k] * c) };   // in the Earth's axes: up, right, ahead
  // the box round all of it: middle and half width (m), for the map
  const u0 = Math.min(...p.rim.map(q => q[0] - q[2])), u1 = Math.max(...p.rim.map(q => q[0] + q[2])), v0 = Math.min(...p.rim.map(q => q[1] - q[2])), v1 = Math.max(...p.rim.map(q => q[1] + q[2]));
  p.mid = [(u0 + u1) / 2, (v0 + v1) / 2]; p.half = Math.max(u1 - u0, v1 - v0) / 2 + p.wob + 4;
});

// ---- The water of a place in its own metres: { d: metres to the edge (negative in it), level }. Lakes: { n, ring: [[u, v]…], level, isles: [[u, v, r]…], round } · rivers: { n, p: [[u, v, width, level, rapids 0 … 1]…] }.
for (const p of PLACES) {
  p.wet = [];
  for (const l of p.lakes || []) { if (l.round !== false) l.ring = curve(l.ring, 4, true).map(q => [q[0], q[1]]); const f = ringAt(l.ring), I = l.isles || []; p.wet.push({ f: I.length ? (u, v) => { let d = f(u, v); for (const q of I) d = Math.max(d, q[2] - Math.hypot(u - q[0], v - q[1])); return d; } : f, level: () => l.level }); }
  for (const r of p.rivers || []) { const P = curve(r.p), f = lineAt(P.map(q => [q[0], q[1], q[2] / 2])); p.wet.push({ f, level: () => P[f.i][3] + (P[f.i + 1][3] - P[f.i][3]) * f.k }); }
}
for (const p of PLACES) p.lips = (p.falls || []).filter(f => f.lip).map(f => ({ f: lineAt(f.lip), back: (f.back ?? 5) + 0.5 }));   // where a wide fall pours over, the bank is as low as the water
const W = { d: 1e9, level: 0 };
export function wetIn(p, u, v) { W.d = 1e9; for (const w of p.wet) { const d = w.f(u, v); if (d < W.d) { W.d = d; W.level = w.level(); } } return W; }

// ---- From a place's metres to the globe and back.
export function geoAt(p, u, v) {
  const { c, X, Y } = p.g, a = u / R, b = v / R, k = Math.sqrt(Math.max(0, 1 - a * a - b * b)), q = [0, 1, 2].map(i => c[i] * k + X[i] * a + Y[i] * b);
  return [Math.asin(Math.max(-1, Math.min(1, q[2]))) / RAD, Math.atan2(q[1], q[0]) / RAD];
}
// The frames in the game's own axes (planet.js calls this once): turn(q) takes a direction in the Earth's axes to the world's.
export function turnPlaces(turn) { for (const p of PLACES) { p.c = turn(p.g.c); p.X = turn(p.g.X); p.Y = turn(p.g.Y); } }
export const dirAt = (p, u, v) => { const a = u / R, b = v / R, k = Math.sqrt(Math.max(0, 1 - a * a - b * b)); return [0, 1, 2].map(i => p.c[i] * k + p.X[i] * a + p.Y[i] * b); };
export const byId = id => PLACES.find(p => p.id === id);

// ---- Which places touch a spot: a rough grid of 2° squares, so the many spots without any cost next to nothing.
const CELLS = new Array(90 * 180);
for (const p of PLACES) {
  const reach = Math.hypot(p.mid[0], p.mid[1]) + p.half * 1.42 + 8, la = reach / PER_DEG, lo = la / Math.max(0.05, Math.cos((Math.abs(p.at[0]) + la) * RAD));
  for (let j = Math.floor((p.at[0] - la + 90) / 2); j <= Math.floor((p.at[0] + la + 90) / 2); j++) for (let i = Math.floor((p.at[1] - lo + 180) / 2); i <= Math.floor((p.at[1] + lo + 180) / 2); i++) { if (j < 0 || j > 89) continue; const k = j * 180 + ((i % 180) + 180) % 180; (CELLS[k] ||= []).push(p); }
}
export const placesNear = (lat, lon) => CELLS[Math.max(0, Math.min(89, Math.floor((lat + 90) / 2))) * 180 + ((Math.floor((lon + 180) / 2) % 180) + 180) % 180];
// How much a place holds at (u, v): 1 inside … 0 outside its rim, whose line wanders.
export function hold(p, u, v) {
  let q = 1e9; for (const [a, b, r] of p.rim) { const d = Math.hypot(u - a, v - b) - r; if (d < q) q = d; }
  if (q > p.wob) return 0; if (q < -p.fade - p.wob) return 1;
  return 1 - smooth(-p.fade, 0, q + p.wob * noise(u / 60, v / 60, 7 + p.roll));
}
// The land of the places: h is what the rest of the world has there.
export function placeLand(x, y, z, lat, lon, h, fn = 'land') {
  const l = placesNear(lat, lon); if (!l) return h;
  for (const p of l) {
    if (!p[fn] || x * p.c[0] + y * p.c[1] + z * p.c[2] < 0.99) continue; const u = R * (x * p.X[0] + y * p.X[1] + z * p.X[2]), v = R * (x * p.Y[0] + y * p.Y[1] + z * p.Y[2]), k = hold(p, u, v);
    if (k <= 0) continue; let q = p[fn](u, v, h);
    if (fn === 'top' && p.wet.length) { const w = wetIn(p, u, v); q = w.d < 0 ? w.level - 0.3 : w.d < 1.5 ? Math.max(w.level + 0.12, Math.min(q, w.level + 0.35 + 6 * w.d)) : Math.min(q, w.level + 0.35 + 6 * w.d); if (w.d > 0 && w.d < 9 && q > w.level - 0.1) for (const l of p.lips) if (l.f(u, v) < l.back) { q = w.level - 0.1; break; } }   // beds just under the water, steep banks
    h += (q - h) * k;
  }
  return h;
}
// How much of a spot (0 … 1) belongs to places that shape their land themselves: the canyon country (canyon.js) keeps out of them, unless a place says `canyon: true`.
export function placeOwn(x, y, z, lat, lon) {
  const l = placesNear(lat, lon); let k = 0; if (!l) return 0;
  for (const p of l) if ((p.land || p.top) && !p.canyon && x * p.c[0] + y * p.c[1] + z * p.c[2] > 0.99) k = Math.max(k, hold(p, R * (x * p.X[0] + y * p.X[1] + z * p.X[2]), R * (x * p.Y[0] + y * p.Y[1] + z * p.Y[2])));
  return k;
}
// How the ground looks at a spot of a place, or null. k: how much of it holds here. Whatever look() leaves alone keeps its first value, and then the rest of the world decides:
//   rock 0..1 (painted as mountain: rock by its slope, snow over `snow`), tone (0 warm … 1 grey granite, < 0 plain, < −1 dark), snow (m; −90 all ice), floor (m, the valley's floor);
//   col [r, g, b] in 0..1 with its share c: colour of the living ground; farm, wood 0..1; wild 0..1: how many of the trees that grow here anyway may stay; biome;
//   style, s: a paint of view/placeGround.js and its share; water, w: tint of the water and its share.
const O = { p: null, k: 0, u: 0, v: 0, rock: -1, tone: 0.5, snow: 300, floor: 0, col: null, c: 0, farm: -1, wood: -1, wild: 1, biome: null, style: 0, s: 0, water: 0, w: 0 };
let lx = NaN, ly = NaN, lz = NaN, was = null;
const fresh = o => { o.rock = -1; o.tone = 0.5; o.snow = 300; o.floor = 0; o.col = null; o.c = 0; o.farm = o.wood = -1; o.wild = 1; o.biome = null; o.style = o.s = o.water = o.w = 0; return o; };
export function lookAt(p, u, v, k, o = O) { fresh(o); o.p = p; o.k = k; o.u = u; o.v = v; o.wild = p.wild ?? 1; if (p.water) { o.water = p.water; o.w = 1; } p.look?.(u, v, o); return o; }
export function placeLook(x, y, z, lat, lon) {
  const l = placesNear(lat, lon); if (!l) return null; if (x === lx && y === ly && z === lz) return was;
  let best = null, bk = 0, bu = 0, bv = 0;
  for (const p of l) { if (x * p.c[0] + y * p.c[1] + z * p.c[2] < 0.99) continue; const u = R * (x * p.X[0] + y * p.X[1] + z * p.X[2]), v = R * (x * p.Y[0] + y * p.Y[1] + z * p.Y[2]), k = hold(p, u, v); if (k > bk) { bk = k; best = p; bu = u; bv = v; } }
  lx = x; ly = y; lz = z; return (was = best && lookAt(best, bu, bv, bk));
}
// Inside a place (pad metres round it)? Towns, roads, farms and other scenery of the world keep out; `open` places let them in. own: a place that does not count, 'town': none does (what the town planner has
// placed), 'road': highways may run into places with a town (unless the place says with `road` where they end) and through those marked `through`.
export function inPlace(d, lat, lon, pad = 0, own = null) {
  const l = placesNear(lat, lon); if (!l) return null; const x = d.x ?? d[0], y = d.y ?? d[1], z = d.z ?? d[2];
  for (const p of l) { if (p.open || p === own || own === 'town' || own === 'road' && (p.city && !p.city.roads && !p.road || p.through) || x * p.c[0] + y * p.c[1] + z * p.c[2] < 0.99) continue; const u = R * (x * p.X[0] + y * p.X[1] + z * p.X[2]), v = R * (x * p.Y[0] + y * p.Y[1] + z * p.Y[2]); if (own === 'road' && p.city?.roads?.(u, v)) continue; if (p.rim.some(([a, b, r]) => Math.hypot(u - a, v - b) < r - 0.35 * p.fade + pad)) return p; }
  return null;
}
// Inside a place that says `ownRiver: true`: its river takes the place of the world's, which begins behind it (inland.js).
export function ownRiver(lat, lon) {
  for (const p of placesNear(lat, lon) || []) { if (!p.ownRiver) continue; const A = lat * RAD, B = lon * RAD, q = [Math.cos(A) * Math.cos(B), Math.cos(A) * Math.sin(B), Math.sin(A)], u = R * dot(q, p.g.X), v = R * dot(q, p.g.Y); if (dot(q, p.g.c) > 0.99 && p.rim.some(([a, b, r]) => Math.hypot(u - a, v - b) < r + 10)) return true; }
  return false;
}
// For the mountains that are grown (andes.js, ranges.js): they sink away inside these circles [lat, lon, radius].
export const placeClears = () => PLACES.flatMap(p => (p.clear || p.rim).map(([u, v, r]) => [...geoAt(p, u, v), r]));
// A river of the world that runs where a place wants something else: bend(u, v) → [u, v] moves its points (far from the place it has to give back what it got; rivers that join stay joined).
export function bendRivers(rivers) {
  const B = PLACES.filter(p => p.bend); if (!B.length) return meetRivers(rivers); const reach = Math.acos(0.998);
  return meetRivers(rivers.map(r => { if (!B.some(p => comesNear(r.p, p.g.c, reach))) return r; let some = false; const P = r.p.map(q => { const a = q[0] * RAD, b = q[1] * RAD, d = [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)]; for (const p of B) { if (dot(d, p.g.c) < 0.998) continue; const u = R * dot(d, p.g.X), v = R * dot(d, p.g.Y), [x, y] = p.bend(u, v, r.n); if (x !== u || y !== v) { some = true; return [...geoAt(p, x, y), ...q.slice(2)]; } } return q; }); return some ? { ...r, p: P } : r; }));
}
// A place that lays its waters itself (`drain`, `dry`) wipes the world's rivers out inside its rim. This leads them there: a river that comes through follows the place's own one from rim to rim (the same name within
// MEET metres of its ends, any other within NEXT), one that comes in alone joins it at the nearest end, and one that finds no river there goes round outside the rim. `node tools/terrain/meet.mjs` lists what still ends on dry land.
const MEET = 380, NEXT = 120, JOIN = 260, plain = n => n.replace(/^the /, '').replace(/ River$/, ''), ownRim = p => { const less = p.dry ? 0.35 * p.fade : 0; return (p.dry && p.dry !== true ? p.dry : p.rim).map(([u, v, m]) => [u, v, m - less]); }, offRim = (C, q) => Math.min(...C.map(([u, v, m]) => Math.hypot(q[0] - u, q[1] - v) - m));
const pushOut = (C, q, w) => { for (let k = 0; k < 8; k++) { const c = C.find(([u, v, m]) => Math.hypot(q[0] - u, q[1] - v) < m + w); if (!c) break; const x = q[0] - c[0], y = q[1] - c[1], s = (c[2] + w + 0.5) / Math.max(1, Math.hypot(x, y)); q = [c[0] + x * s, c[1] + y * s]; } return q; };
const cutting = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; }, nearSeg = (q, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(q[0] - a[0] - x * t, q[1] - a[1] - y * t); };
const byLake = (q, L) => { let inn = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { if (nearSeg(q, L[j], L[i]) < 10) return true; if (L[i][1] > q[1] !== L[j][1] > q[1] && q[0] < (L[j][0] - L[i][0]) * (q[1] - L[i][1]) / (L[j][1] - L[i][1]) + L[i][0]) inn = !inn; } return inn; };
// The place's own river, its ends drawn out to just over the rim where they stop a little short of it.
function ownLine(p, r) {
  if (!p.drain && !p.dry) return r.p; const C = ownRim(p), P = r.p.slice(), ext = (e, b, z) => { const o = offRim(C, e); if (o > 3 || o < -14 || o < offRim(C, z) && (p.lakes || []).some(l => Array.isArray(l.ring) && byLake(e, l.ring))) return null;   // (the end that lies in a lake of its own is complete: the other one leads out)
    const q = pushOut(C, [e[0] + (e[0] - b[0]) * 0.2, e[1] + (e[1] - b[1]) * 0.2], 5); return o < -10 && p.rivers.some(w => w.p.some((c, i) => i && (nearSeg(c, e, q) < 14 && Math.hypot(c[0] - e[0], c[1] - e[1]) > 30 || cutting(e, q, w.p[i - 1], c)))) ? null : [q[0], q[1], ...e.slice(2)]; };
  const z = P.length - 1, a = ext(P[0], P[1], P[z]), b = ext(P[z], P[z - 1], P[0]); if (a) P.unshift(a); if (b) P.push(b); return P;
}
// Does a river come within an angle of a direction? One comparison with the circle round the whole of it (kept with its points); yes may be wrong, no never is.
const rounds = new WeakMap();
function roundOf(P) {
  let k = rounds.get(P); if (k) return k; const D = P.map(q => { const a = q[0] * RAD, b = q[1] * RAD; return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)]; }), s = [0, 0, 0]; for (const d of D) for (let i = 0; i < 3; i++) s[i] += d[i];
  const l = Math.hypot(...s) || 1, c = s.map(v => v / l); let low = 1; for (const d of D) low = Math.min(low, dot(c, d)); rounds.set(P, k = { c, half: Math.acos(Math.max(-1, low)) }); return k;
}
const comesNear = (P, dir, angle) => { const k = roundOf(P), a = k.half + angle + 0.002; return a >= Math.PI || dot(k.c, dir) > Math.cos(a); };
export function meetRivers(rivers) {
  const D = PLACES.filter(p => (p.drain || p.dry) && !p.ownRiver && p.meet !== false); if (!D.length) return rivers;
  const L = rivers.map(r => ({ r, p: r.p, idx: null })), ease = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  D.forEach((p, turn) => {
    // near a place that has had its turn a river keeps its course: 0 at that rim … 1 from 90 m on
    const done = D.slice(0, turn).filter(o => dot(o.g.c, p.g.c) > Math.cos((1100 + 1.42 * (o.half + p.half)) / R)).map(o => ({ C: ownRim(o), O: [dot(p.g.c, o.g.X) * R, dot(p.g.c, o.g.Y) * R], M: [dot(p.g.X, o.g.X), dot(p.g.Y, o.g.X), dot(p.g.X, o.g.Y), dot(p.g.Y, o.g.Y)] })), loose = q => { let k = 1; for (const { C, O, M } of done) k = Math.min(k, ease((offRim(C, [O[0] + M[0] * q[0] + M[1] * q[1], O[1] + M[2] * q[0] + M[3] * q[1]]) - 8) / 90)); return k; };
    const C = ownRim(p), off = q => offRim(C, q), far = Math.hypot(...p.mid) + 1.42 * p.half + 900, wide = far < 0.9 * R ? Math.asin(far / (0.9 * R)) : Math.PI;   // wide: as an angle, with room for the middle between two points, which lies a little under the ground
    const uv = q => { const a = q[0] * RAD, b = q[1] * RAD, d = [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)]; return dot(d, p.g.c) > 0.98 ? [R * dot(d, p.g.X), R * dot(d, p.g.Y)] : [1e6, 1e6]; };
    const own = (p.rivers || []).map(r => { const P = ownLine(p, r), a = P[0], b = P[P.length - 1]; return { n: plain(r.n), P, a: off(a) > 0 ? a : null, b: off(b) > 0 ? b : null }; }), near = [];
    for (const l of L) {
      if (!comesNear(l.p, p.g.c, wide)) continue; const U = l.p.map(uv); if (!U.some((q, i) => Math.hypot(...q) < far || i && q[0] < 9e5 && U[i - 1][0] < 9e5 && Math.hypot((q[0] + U[i - 1][0]) / 2, (q[1] + U[i - 1][1]) / 2) < far)) continue;
      // finer points near the place, on the same curve the river is drawn with (inland.js, smoothRiver)
      const P = [], V = [], at = []; for (let i = 0; i < l.p.length; i++) {
        at.push(P.length); P.push(l.p[i]); V.push(U[i]); if (i + 1 === l.p.length) break; const a = U[i], b = U[i + 1]; if (a[0] > 9e5 || b[0] > 9e5 || Math.min(Math.hypot(...a), Math.hypot(...b)) > far) continue;
        const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 14), g = [l.p[Math.max(0, i - 1)], l.p[i], l.p[i + 1], l.p[Math.min(l.p.length - 1, i + 2)]];
        for (let k = 1; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, f = j => 0.5 * (2 * g[1][j] + (g[2][j] - g[0][j]) * t + (2 * g[0][j] - 5 * g[1][j] + 4 * g[2][j] - g[3][j]) * t2 + (3 * g[1][j] - g[0][j] - 3 * g[2][j] + g[3][j]) * t3), q = [f(0), f(1), g[1][2] + (g[2][2] - g[1][2]) * t]; P.push(q); V.push(uv(q)); }
      }
      const inn = V.map(q => q[0] < 9e5 && off(q) < 0); if (!inn.some(Boolean)) continue; near.push({ l, P, V, at, inn, Q: V.map(q => [...q]), some: false, done: false });
    }
    // i0: the last point before the first one inside, i1: the first after the last one inside (or none: it rises or ends in there)
    const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const lead = (N, i, e, step, f = 1) => {   // the stretch outside, from its point i on, is drawn over to e
      const { V, Q, P } = N, S = [e[0] - V[i][0], e[1] - V[i][1]], len = f * Math.max(170, 2.4 * Math.hypot(...S)); let s = 0; N.some = true; if (f === 1) (N.to ||= []).push(e), (N.led ||= []).push([i, e, step]);
      for (let k = i; k >= 0 && k < V.length && s < len && V[k][0] < 9e5; k += step) { if (k !== i) s += d2(V[k], V[k - step]); const w = (1 - ease(s / len)) * (k === i ? 1 : loose(V[k])), q = [V[k][0] + S[0] * w, V[k][1] + S[1] * w]; Q[k] = k === i ? [e[0], e[1]] : pushOut(C, q, 2 + 0.4 * P[k][2]); }
    };
    const through = near.flatMap(N => { const i0 = N.inn.indexOf(true) - 1, i1 = N.inn.lastIndexOf(true) + 1; N.i0 = i0; N.i1 = i1 < N.V.length ? i1 : -1; if (i0 < 0 || N.i1 < 0) return []; return own.filter(o => o.a && o.b).map(o => ({ N, o, d: Math.max(d2(o.a, N.V[i0]), d2(o.b, N.V[i1])) })).filter(x => x.d < (x.o.n === plain(N.l.r.n) ? MEET : NEXT)); }).sort((a, b) => a.d - b.d);
    for (const { N, o } of through) {
      if (N.done || o.used) continue; N.done = o.used = true; lead(N, N.i0, o.a, -1); lead(N, N.i1, o.b, 1);
      const S = [0]; for (let k = 1; k < o.P.length; k++) S.push(S[k - 1] + d2(o.P[k], o.P[k - 1])); const all = S[S.length - 1];   // between the rims it runs where the place's own river does
      for (let i = N.i0 + 1, k = 1; i < N.i1; i++) { const s = all * (i - N.i0) / (N.i1 - N.i0); while (k < S.length - 1 && S[k] < s) k++; const t = (s - S[k - 1]) / Math.max(0.01, S[k] - S[k - 1]); N.Q[i] = [o.P[k - 1][0] + (o.P[k][0] - o.P[k - 1][0]) * t, o.P[k - 1][1] + (o.P[k][1] - o.P[k - 1][1]) * t]; }
    }
    for (const N of near) {
      if (N.done) continue; const { V, Q, i0, i1, l } = N, best = (q, ends, same) => ends.map(e => ({ e, d: d2(e.q, q) + (e.n === plain(l.r.n) ? 0 : 60) })).filter(x => x.d < (x.e.n === plain(l.r.n) ? MEET : JOIN)).sort((a, b) => a.d - b.d)[0]?.e.q;
      const A = i0 >= 0 && best(V[i0], own.flatMap(o => [o.a && { n: o.n, q: o.a }, o.b && { n: o.n, q: o.b }].filter(Boolean))), B = i1 >= 0 && best(V[i1], own.flatMap(o => (o.b ? [{ n: o.n, q: o.b }] : [])));
      // comes in and goes on (or ends in there): straight through, unseen; rises in there: it begins just inside the rim
      if (A && B && d2(A, B) > 30 || A && i1 < 0 || B && i0 < 0) { if (A) lead(N, i0, A, -1); if (B) lead(N, i1, B, 1); const a = i0 < 0 ? 0 : i0, b = i1 < 0 ? V.length - 1 : i1; for (let i = i0 < 0 ? 0 : a + 1; i < b; i++) { const t = (i - a) / Math.max(1, b - a); if (!A) { const x = p.mid[0] - B[0], y = p.mid[1] - B[1], l = 24 * (1 - t) / Math.max(1, Math.hypot(x, y)); Q[i] = [B[0] + x * l, B[1] + y * l]; } else { const g = B || V[b]; Q[i] = [A[0] + (g[0] - A[0]) * t, A[1] + (g[1] - A[1]) * t]; } } continue; }
      if (i0 >= 0 && i1 >= 0) {   // round the rim, the shorter way
        N.some = true; const M = p.mid, an = q => Math.atan2(q[1] - M[1], q[0] - M[0]), a0 = an(V[i0]); let T = an(V[i1]) - a0; T -= 2 * Math.PI * Math.round(T / (2 * Math.PI)); const n = i1 - i0;
        for (let i = i0 + 1; i < i1; i++) { const t = a0 + T * (i - i0) / n, x = Math.cos(t), y = Math.sin(t); let rad = 0; for (const [u, v, m] of C) { const f = (u - M[0]) * x + (v - M[1]) * y, h = m * m - ((u - M[0]) ** 2 + (v - M[1]) ** 2 - f * f); if (h > 0) rad = Math.max(rad, f + Math.sqrt(h)); } rad += 6 + 0.6 * N.P[i][2]; Q[i] = [M[0] + x * rad, M[1] + y * rad]; }
      }
    }
    // whatever would now cross another river stays as it was
    const hit = (N, Z) => { const { Q, V } = N; for (let i = 0; i + 1 < Q.length; i++) { if (Q[i] === V[i] || Q[i][0] > 9e5 || Q[i + 1][0] > 9e5 || off(Q[i]) < 0 && off(Q[i + 1]) < 0 || Q[i][0] === V[i][0] && Q[i + 1][0] === V[i + 1][0]) continue; const x0 = Math.min(Q[i][0], Q[i + 1][0]), x1 = Math.max(Q[i][0], Q[i + 1][0]), y0 = Math.min(Q[i][1], Q[i + 1][1]), y1 = Math.max(Q[i][1], Q[i + 1][1]); for (let k = 0; k + 1 < Z.length; k++) { const a = Z[k], b = Z[k + 1]; if (a[0] < x0 && b[0] < x0 || a[0] > x1 && b[0] > x1 || a[1] < y0 && b[1] < y0 || a[1] > y1 && b[1] > y1) continue; if (a[0] < 9e5 && b[0] < 9e5 && cutting(Q[i], Q[i + 1], a, b)) return true; } } return false; };
    for (const N of near) if (N.some) {
      const me = L.indexOf(N.l), others = L.flatMap((l, j) => { if (j === me || l.r.to === me || N.l.r.to === j) return []; const M = near.find(x => x.l === l); if (!M && !comesNear(l.p, p.g.c, wide)) return []; const Z = M ? M.Q : l.p.map(uv); return Z.some(q => Math.hypot(...q) < far) ? [Z] : []; }), mine = own.filter(o => o.P.length > 1 && !(N.to || []).some(e => e === o.a || e === o.b)).map(o => o.P);
      const bad = () => others.some(Z => hit(N, Z)) || mine.some(Z => hit(N, Z)); if (!bad()) continue;
      let ok = false; for (const f of [0.6, 0.35]) { if (!N.led) break; N.V.forEach((q, i) => { if (!N.inn[i] && !(i > N.i0 && N.i1 >= 0 && i < N.i1)) N.Q[i] = [...q]; }); for (const [i, e, step] of N.led) lead(N, i, e, step, f); if (!bad()) { ok = true; break; } }   // a shorter way over
      if (!ok) { N.some = false; N.Q = N.V.map(q => [...q]); }
    }
    for (const N of near) if (N.some) { const { l } = N; l.p = N.P.map((q, i) => (N.Q[i][0] === N.V[i][0] && N.Q[i][1] === N.V[i][1] ? q : [...geoAt(p, N.Q[i][0], N.Q[i][1]), q[2]])); l.idx = l.idx ? l.idx.map(i => N.at[i]) : N.at; }
  });
  return L.map(l => { const T = l.r.to >= 0 ? L[l.r.to] : null; return !l.idx && !(T && T.idx) ? l.r : { ...l.r, p: l.p, at: T && T.idx ? T.idx[l.r.at] : l.r.at }; });
}
// Lakes and rivers for inland.js, for the map whose box holds them. A river's points are [u, v, width, level]; a lake's level may be left out (then its lowest shore says).
export function placeWaters(box) {
  const name = `${box.lat0} ${box.lon0}`, mine = PLACES.filter(p => p.at[0] > box.lat0 && p.at[0] < box.lat1 && p.at[1] > box.lon0 && p.at[1] < box.lon1 && (p.box ||= name) === name);   // where two maps overlap, the first has it
  return {
    lakes: mine.flatMap(p => (p.lakes || []).map(l => ({ n: l.n, r: l.ring.map(([u, v]) => geoAt(p, u, v)), level: l.level, isles: (l.isles || []).map(([u, v, r]) => [...geoAt(p, u, v), r]), hand: 1 }))),
    rivers: mine.flatMap(p => (p.rivers || []).map(r => { const P = ownLine(p, r); return { n: r.n, p: P.map(([u, v, w]) => [...geoAt(p, u, v), w]), level: P.map(q => q[3]), rapid: P.map(q => q[4] || 0), to: -1, at: 0, hand: 1 }; })),
    noLake: mine.flatMap(p => (!p.noLake ? [] : Array.isArray(p.noLake) ? p.noLake.map(([u, v, r]) => [...geoAt(p, u, v), r]) : p.rim.map(([u, v, r]) => [...geoAt(p, u, v), r - p.fade * 0.5]))),   // the world's own lakes stay out of these circles [lat, lon, radius]
  };
}

// Where the world's own rivers and lakes stop: marks the cells of an inland map (rows from the north, DLAT and DLON degrees a cell) inside the rims of the places with `drain: true` (up to the rim), `dry: true` (a little less) or `dry: [[u, v, radius]…]`: such a place lays its waters itself. A river of the world that has to go through is taken up at the rim and handed back there. Null if it holds none.
export function placeDry(box, mark) {
  let any = null; for (const p of PLACES) {
    if (!p.dry && !p.drain || p.at[0] < box.lat0 || p.at[0] > box.lat1 || p.at[1] < box.lon0 || p.at[1] > box.lon1) continue; any = mark; const reach = Math.hypot(...p.mid) + p.half * 1.42, la = reach / PER_DEG, lo = la / Math.cos(p.at[0] * RAD), at = p.dry && p.dry !== true ? p.dry : p.rim, less = p.dry ? 0.35 * p.fade : 0;
    for (let r = Math.max(0, Math.floor((box.lat1 - p.at[0] - la) / box.dlat)); r <= Math.min(box.H - 1, (box.lat1 - p.at[0] + la) / box.dlat); r++) for (let c = Math.max(0, Math.floor((p.at[1] - lo - box.lon0) / box.dlon)); c <= Math.min(box.W - 1, (p.at[1] + lo - box.lon0) / box.dlon); c++) {
      const a = (box.lat1 - (r + 0.5) * box.dlat) * RAD, b = (box.lon0 + (c + 0.5) * box.dlon) * RAD, q = [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)], u = R * dot(q, p.g.X), v = R * dot(q, p.g.Y);
      if (at.some(([x, y, m]) => Math.hypot(u - x, v - y) < m - less)) mark[r * box.W + c] = 1;
    }
  }
  return any;
}

// ---- Towns of the places: `city` laid out by the town planner on ground that land() or top() has made level (settlements.js), handed over in the form of CITIES_SA (southamerica.js): metres
// east and north of the town's middle. All of it is given in the place's own metres, right and ahead:
//   { at: [u, v] its middle, size (1: 60 m or so round … 2), pattern: 'city' | 'village', style, metro (towers in the middle), seed, turn: degrees the grid is turned from the picture's right,
//     square: [u, v], monument: [kind, size], areas: [{ at: [u, v], r, zone }], voids: [[u, v, width, depth, turn]…], slots: [{ at: 'head' | 'left' | 'right' | 'foot' | 'gate', kind, near: [u, v] }],
//     guide: [[u, v]…] a line along the shore with the sea on its right, avenue: a street that many metres inland of it, sets: quay, promenade, cable, funicular (view/citySets.js), keep(u, v): false where nothing may be built,
//     streets: [{ p: [[u, v]…], cls: 'main' | 'major' | 'minor', open }]: every street drawn by hand (the planner then only makes blocks and houses; streets that cross fewer than two others go, unless `open`),
//     exact: true: every street stays just as it was drawn; houses: false: the same, and the planner sets no houses either (the place does, in `build`),
//     zone(u, v, class): the name of the zone there (townstyles.js), or null for the usual,
//     door: [u, v]: highways end there and not in the middle (let an `open` street begin there), or false: none comes; roads(u, v): where highways may run in this place }
export function townOf(p) {
  const t = p.city; if (!t) return null; if (t.plan) return t.plan;
  const at = geoAt(p, ...t.at), C = Math.cos(p.look3), S = Math.sin(p.look3), xy = ([u, v]) => [(u - t.at[0]) * C + (v - t.at[1]) * S, -(u - t.at[0]) * S + (v - t.at[1]) * C], turn = d => (d || 0) * RAD - p.look3, line = L => L && L.map(xy);
  const s = t.sets || {}, sets = { ...s, cable: (s.cable || []).map(([a, b, look, o]) => [xy(a), xy(b), look, o && { ...o, via: line(o.via) }]), ...(s.funicular ? { funicular: line(s.funicular) } : {}) };
  return t.plan = { id: p.id, name: p.name, at, k: PER_DEG * Math.cos(at[0] * RAD), size: t.size || 1, pattern: t.pattern || 'city', seed: t.seed || 5000 + p.roll, style: t.style, metro: !!t.metro, yaw: turn(t.turn), square: t.square && xy(t.square), monument: t.monument, avenue: t.avenue, guide: line(t.guide), houses: t.houses, streets: t.streets && t.streets.map(q => ({ cls: q.cls, pts: line(q.p) })),
    areas: (t.areas || []).map(a => { const [x, y] = xy(a.at); return { x, y, r: a.r, zone: a.zone }; }), voids: (t.voids || []).map(([u, v, w, d, a]) => [...xy([u, v]), w, d, turn(a)]), slots: (t.slots || []).map(q => ({ ...q, near: q.near && xy(q.near) })), sets, place: p };
}
export const uvOf = (p, d) => [R * dot(d, p.X), R * dot(d, p.Y)];   // a direction on the globe in the place's metres
