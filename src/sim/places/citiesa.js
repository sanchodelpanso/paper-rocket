// Eight cities of South America: Salvador, Santiago, Lima, Brasília, Cartagena, Montevideo, Córdoba, Manaus. (u: metres to the right, v: ahead, as the viewer sees it; heights in metres; see README.md)
// Their streets are drawn by hand (city.streets), the town planner fills the blocks between them; what makes each city itself (cathedrals, lifts, walls, bridges) stands at an exact place.
import { along, curve, fbm, lineAt, mix, noise, ringAt, smooth } from './shape.js';

const SEA = -1.6, D = Math.PI / 180, min = Math.min, max = Math.max;
// The ground along a shore: d is metres to the waterline, positive on land. flat: the land behind, reached over `rise` metres after a beach of `beach`. Under water a gentle strip where a wave runs out, then a step down to
// `deep` metres and level from there: the sea paints breakers where its bed rises slowly, and none belong in a harbour.
const bed = (x, deep) => min(deep, min(x, 10) * 0.07 + max(0, x - 10) * 0.6) + min(x, 400) * 0.003;
const coast = (d, flat, beach = 9, rise = 10, deep = 5.5) => (d < 0 ? SEA - 0.15 - bed(-d, deep) : d < beach ? SEA + 0.05 + d / beach * 1.5 : mix(SEA + 1.55, flat, smooth(beach, beach + rise, d)));
const quay = (d, flat, deep = 5.5) => (d < -1 ? SEA - 2.2 - min(deep - 2, -d * 0.6) : mix(SEA - 2.2, flat, smooth(-1, 0.8, d)));   // a wall right at the water
// The turn for a model whose front should look along (fu, fv).
const face = (fu, fv) => Math.atan2(fu, -fv) / D;
// The same line `o` metres to its right (to its left if negative).
const beside = (L, o) => L.map((q, i) => { const a = L[max(0, i - 1)], b = L[min(L.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [q[0] + y / l * o, q[1] - x / l * o]; });
const xy = L => L.map(q => [q[0], q[1]]);
// Houses in a row, side by side; the line is where their fronts stand, and they look to its right. kinds: [[name, width, depth]…]; skip: [[from u, to u]…]
function row(set, P, kinds, { gap = 0.15, r, sizes = [0.95, 1.05], tints, skip = [], h, sink = 0.3, room = 0.5 } = {}) {
  let n = 0, last = ''; for (let i = 1; i < P.length; i++) {
    const [a, b] = [P[i - 1], P[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l;
    for (let t = i > 1 ? 0.8 : 0; ;) {
      let k = Math.floor(r() * kinds.length); if (kinds[k][0] === last) k = (k + 1) % kinds.length; const [kind, w, d] = kinds[k], s = sizes[0] + (sizes[1] - sizes[0]) * r(); if (t + w * s > l + 1.2) break;
      const m = t + w * s / 2, u = a[0] + x * m - y * d * s / 2, v = a[1] + y * m + x * d * s / 2; t += w * s + gap; last = kind;
      if (!skip.some(q => u > q[0] && u < q[1])) set(kind, u, v, face(y, -x), { size: s, tint: tints && tints[(n++ * 3 + Math.floor(r() * 3)) % tints.length], h, sink, room });
    }
  }
}
// An outline moved `o` metres inward (counterclockwise from above: its inside lies to the left).
const shrink = (P, o) => P.map((q, i) => { const n = P.length, a = P[(i + n - 1) % n], c = P[(i + 1) % n], N = (s, t) => { const l = Math.hypot(t[0] - s[0], t[1] - s[1]) || 1; return [-(t[1] - s[1]) / l, (t[0] - s[0]) / l]; }, [x0, y0] = N(a, q), [x1, y1] = N(q, c), k = o / max(0.35, 1 + x0 * x1 + y0 * y1); return [q[0] + (x0 + x1) * k, q[1] + (y0 + y1) * k]; });
const clash = (P, Q, pad = 0.12) => ![[P, Q], [Q, P]].some(([S, T]) => S.some((p, i) => { const q = S[(i + 1) % S.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), x = (q[1] - p[1]) / l, y = -(q[0] - p[0]) / l; return T.every(t => (t[0] - p[0]) * x + (t[1] - p[1]) * y > -pad); }));
const slab = (u, v, w, d, turn = 0) => { const c = Math.cos(turn * D), s = Math.sin(turn * D); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [u + x * w / 2 * c - y * d / 2 * s, v + x * w / 2 * s + y * d / 2 * c]); };
// Fills a block (its outline, counterclockwise) with houses wall to wall along its edges, fronts outward. kinds: [[name, half its width, front, back]…] in metres; taken: outlines nothing may stand on, over: how far a corner may stick out.
function pack(set, P, kinds, { r, tints, sizes = [0.95, 1.05], taken = [], room = 0.3, over = 0.5 }) {
  const inside = ringAt(P), T = [...taken]; let last = '', n = Math.floor(r() * 8); P.forEach((p, i) => {
    const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 6) return; const x = (q[0] - p[0]) / l, y = (q[1] - p[1]) / l;
    for (let t = 0; t < l - 5;) { let ok = false; const first = Math.floor(r() * kinds.length); for (let k = 0; k < kinds.length && !ok; k++) {
      const [name, w, f, g] = kinds[(first + k) % kinds.length], s = sizes[0] + (sizes[1] - sizes[0]) * r(), m = t + w * s; if (name === last && k < 1 || m + w * s > l + 0.6) continue;
      const at = (a, c) => [p[0] + x * a - y * c, p[1] + y * a + x * c], H = [at(t, 0), at(t + 2 * w * s, 0), at(t + 2 * w * s, (f + g) * s), at(t, (f + g) * s)]; if (H.some(h => inside(...h) > over) || T.some(h => clash(H, h))) continue;
      T.push(H); set(name, ...at(m, f * s), face(y, -x), { size: s, tint: tints[(n += 3) % tints.length], sink: 0.25, room }); t += 2 * w * s + 0.06; last = name; ok = true; } if (!ok) t += 1.2; } });
}
// Houses up a hillside, each looking down its slope. on(u, v): may one stand here? Tries every `step` metres; the next one stands `wide` metres off to the side or `deep` up the hill.
function slopes(set, up, r, [u0, u1, v0, v1], step, kinds, on, { low = 0.1, high = 0.75, wide = 8, deep = 8, tints, size = [0.85, 1], sink = 0.3, room = 1, box } = {}) {
  const at = [], T = []; for (let v = v0; v < v1; v += step) for (let u = u0; u < u1; u += step) {
    const x = u + (r() - 0.5) * step * 0.5, y = v + (r() - 0.5) * step * 0.35; if (!on(x, y)) continue; const gu = (up(x + 4, y) - up(x - 4, y)) / 8, gv = (up(x, y + 4) - up(x, y - 4)) / 8, g = Math.hypot(gu, gv); if (g < low || g > high || at.some(q => { const a = q[0] - x, b = q[1] - y; return Math.abs(a * gu + b * gv) / g < deep && Math.abs(b * gu - a * gv) / g < wide; })) continue;
    const t = face(-gu, -gv) + (r() - 0.5) * 12, s = size[0] + (size[1] - size[0]) * r(); if (box) { const H = slab(x, y, box[0] * s, box[1] * s, t); if (T.some(q => clash(H, q))) continue; T.push(H); }
    at.push([x, y]); set(kinds[Math.floor(r() * kinds.length)], x, y, t, { size: s, h: up(x, y), sink, tint: tints && tints[Math.floor(r() * tints.length)], room }); }
}
// What is left of an outline to the right of the line a → b, at least `o` metres off it.
const cut = (P, a, b, o) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y), f = q => ((q[0] - a[0]) * y - (q[1] - a[1]) * x) / l - o, Q = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], s = f(p), t = f(q); if (s >= 0) Q.push(p); if (s * t < 0) Q.push([p[0] + (q[0] - p[0]) * s / (s - t), p[1] + (q[1] - p[1]) * s / (s - t)]); }); return Q; };
const area = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0);
// A value between the points [[u, value]…] of a list.
const between = (L, u) => { for (let i = 1; i < L.length; i++) if (u <= L[i][0] || i === L.length - 1) { const [a, b] = [L[i - 1], L[i]]; return a[1] + (b[1] - a[1]) * min(1, max(0, (u - a[0]) / (b[0] - a[0]))); } };
const lines = (cls, ...L) => L.map(p => ({ p, cls })), door = p => ({ p, cls: 'major', open: true });   // door: the street a highway comes in by
const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], oval = (u, v, a, b, n = 28) => Array.from({ length: n }, (_, i) => [u + a * Math.cos(i / n * 2 * Math.PI), v + b * Math.sin(i / n * 2 * Math.PI)]);

// ==================== Salvador da Bahia: a harbour town, a cliff, the old town on top, a lift between them ====================
const SSA_SHORE = [[-420, -150], [-330, -112], [-250, -90], [-190, -74], [-147, -56], [-118, -39], [-84, -30], [-50, -29], [-24, -36], [4, -46], [42, -57], [84, -69], [104, -73], [130, -76], [170, -82], [230, -88], [330, -96], [460, -110], [460, 460], [-420, 460]], ssaShore = ringAt(SSA_SHORE);
const SSA_RIM = [[-330, 110], [-250, 74], [-210, 58], [-168, 42], [-138, 32], [-104, 23], [-66, 15], [-34, 10], [-5, 8], [28, 9], [66, 12], [108, 16], [150, 22], [204, 34], [262, 54], [330, 90]], ssaTop = ringAt([...SSA_RIM, [330, 400], [-330, 400]]);
const SSA_RAMP = [[-96, -15, 1.9], [-116, -3, 4], [-140, 6, 7], [-166, 14, 10.5], [-192, 24, 14.5], [-214, 40, 18.4], [-221, 60, 21.4], [-208, 76, 22.5], [-186, 77, 22.5]], ssaRampC = curve(SSA_RAMP), ssaRamp = lineAt(ssaRampC.map(q => [q[0], q[1], 3.6])), SSA_UP = 22.5;
// The slope under the old town: how far it reaches out, a steep green hillside with rock in it; only beside the lift it is a wall.
const SSA_WIDE = [[-160, 30], [-104, 22], [-86, 16], [-52, 11], [-39, 9.5], [-31, 2], [12, 2], [20, 12], [44, 15], [74, 21], [124, 26], [170, 30]], SSA_EDGE = 0.8, ssaRimV = u => between(SSA_RIM, u);
function ssaLand(u, v, h) {
  const s = -ssaShore(u, v), wall = smooth(-28, -20, u) * smooth(108, 100, u), low = 1.5 + 0.9 * smooth(20, 60, s) + 0.5 * noise(u / 40, v / 40, 3) * smooth(40, 70, s), row = smooth(-150, -128, u) * smooth(168, 146, u);
  let q = mix(coast(s, low, 9, 9), quay(s, 1.5), wall); const d = ssaTop(u, v) + 1.6 * noise(u / 13, v / 13, 5) * smooth(9, 26, Math.abs(u + 5)) * smooth(-1, 3, ssaTop(u, v));
  if (d < 32) { const back = smooth(130, 220, v), high = mix(SSA_UP, h * 0.7 + 6 + 3 * fbm(u / 50, v / 50, 9, 2), back), old = d < -0.5 ? 1 : d < 8 ? mix(1, 0.3, smooth(-0.5, 8, d)) : 0.3 * (1 - smooth(8, 24, d)) ** 1.5, t = max(0, min(1, (ssaTop(u, v) - SSA_EDGE) / between(SSA_WIDE, u))), k = (1 - t) ** 1.3 + (0.16 * noise(u / 8, v / 8, 7) + 0.10 * noise(u / 21, v / 12, 8)) * Math.sin(Math.PI * t); q = mix(q, high, mix(old, k, row)); }
  const e = ssaRamp(u, v); if (e < 16) { const i = ssaRamp.i, l = ssaRampC[i][2] + (ssaRampC[i + 1][2] - ssaRampC[i][2]) * ssaRamp.k; q = mix(l, q, smooth(0.5, 14, e)); }
  return q;
}
const SSA_S1 = [[-170, -49], [-147, -39], [-118, -21], [-88, -13], [-52, -12], [-24, -17], [0, -20], [40, -22], [75, -30], [112, -41], [150, -52], [190, -60]], SSA_S2 = [[-24, -17], [4, -36], [42, -47.5], [84, -59], [112, -64], [132, -60], [150, -52]];
const SSA_LOOP = [[-118, -21], [-134, -12], [-156, -16], [-172, -32], [-170, -49]], ssaLoop = lineAt(SSA_LOOP), ssaS1 = lineAt(SSA_S1);
const SSA_HOUSES = [['ssa_house_a', 7, 9.18], ['ssa_house_b', 6.4, 8.95], ['ssa_house_c', 8, 8.95], ['ssa_house_d', 6, 9.18], ['ssa_house_e', 7.6, 9.5]], SSA_TINTS = ['#ff9f90', '#93d8b4', '#ffd45e', '#94c0f4', '#ffffff', '#f79068', '#c8a2ea', '#f6be45'];
export const SALVADOR = {
  id: 'salvador', pic: 'sa-salvador', name: 'Salvador', at: [-13.22, -38.72], bearing: 300, rim: [[0, 20, 240], [-130, 50, 175], [140, 50, 190]], fade: 60,
  top: ssaLand,
  fly: [{ name: 'Between the lift and the fort', kind: 'between', way: [[-240, -110, 24], [-160, -82, 20], [-80, -62, 18], [-10, -66, 18], [60, -66, 22], [130, -96, 22], [220, -120, 24]], room: 9 }],
  look(u, v, o) { const d = ssaTop(u, v), s = -ssaShore(u, v); o.rock = 0; o.farm = 0; o.wood = 0.25; o.biome = 'rain'; o.col = [0.42, 0.61, 0.26]; o.c = 0.9; const w = between(SSA_WIDE, u); if (d > 0 && d < 0.72 * w && noise(u / 13, v / 9, 6) > (u < -120 || u > 130 ? 0.1 : -0.12)) { o.col = [0.50, 0.37, 0.25]; o.c = 1; o.style = 'cliff'; o.s = 0.45; } else if (d > max(6, w) && s < 66 && u > -104 && u < 124) { o.col = [0.80, 0.73, 0.60]; o.c = 0.9; } o.wild = s < 60 || d < 0 && d > -110 && Math.abs(u) < 230 ? 0 : 0.5; },
  city: {
    at: [20, 30], size: 2, style: 'ssa', square: [10, -28], monument: ['fountain', 0.8], door: [160, 146], roads: (u, v) => v > 128,
    streets: [
      ...lines('major', [[-186, 77], [-162, 60], [-132, 49], [-98, 40.5], [-60, 32.5], [-30, 27.5], [-5, 25.5], [30, 26.5], [68, 29.5], [110, 34], [152, 40], [203, 52]]),
      ...lines('minor', [[-186, 77], [-150, 92], [-96, 74], [-56, 66], [-26, 62], [18, 61], [62, 64], [108, 69], [152, 76], [203, 88]], [[-99, 110], [-54, 101], [-24, 97], [18, 96], [62, 99], [108, 104], [155, 112]]),
      ...lines('minor', [[-98, 38], [-96, 74], [-96, 112]], [[-60, 30], [-56, 66], [-54, 104]], [[-29, 25], [-26, 62], [-24, 100]], [[17, 24], [18, 61], [18, 99]], [[62, 27], [62, 64], [62, 102]], [[108, 31], [108, 69], [108, 107]], [[152, 38], [152, 76]], [[200, 49], [200, 90]]), door([[152, 74], [152, 111], [160, 146]]),
    ],
    voids: [[-5, 2, 18, 42], [-43.5, 47, 19, 26], [40, 43, 36, 19], [85, 51, 21, 27], [-124, 66, 16, 20], [71, -45, 82, 15, -15], [-20, 15, 320, 16, 0], [-55, -2, 72, 15, -3], [57, -17, 104, 15, -12], [140, 27, 100, 22, 14], [-116, 37, 66, 26, -19]],
    keep: (u, v) => { const d = ssaTop(u, v), s = -ssaShore(u, v); return s > 13 && (d < -4 || d > 9 || ssaRamp(u, v) < 9) && ssaRamp(u, v) > -1.5 && !(s < 26 && u < -28); },
    zone: (u, v) => (ssaTop(u, v) < 0 ? 'row' : u < -90 || u > 112 ? 'garden' : 'high'),
  },
  paths: [SSA_S1, SSA_S2, [[-100, -16.2], ...xy(SSA_RAMP).slice(1)], [[28, -21], [29, -45]], [[112, -41], [112, -64]], [[112, -41], [116, -20], [146, -14], [178, -20], [190, -60]], SSA_LOOP].map((p, i) => ({ p, w: i === 0 || i === 2 ? 6.5 : 5, kind: 'road' })),   // the harbour town and the road up the cliff
  things: [
    ['ssa_lift', -5, -11, 0, { h: 1.6, sink: 0.1, room: 1 }], ['ssa_church', -44, 47.4, 4, { room: 1, size: 1.02 }], ['ssa_church', 85, 49.4, -5, { room: 1, size: 1.05 }], ['ssa_church', -124, 65, 18, { size: 0.8, room: 1 }], ['scl_moneda', 40, 42.5, 0, { size: 0.95, room: 1 }],
    ['ssa_fort', 32, -96, 8, { h: 'water', sink: 0 }], ['pier', -12, -57, 24, { h: 'water', sink: 0 }], ['ship_schooner', -46, -97, 14, { h: 'water', sink: 0 }], ['ship_schooner', -88, -84, 160, { h: 'water', sink: 0, size: 0.7 }], ['ship_schooner', -76, -60, 30, { h: 'water', sink: 0, size: 0.55 }], ['ship_schooner', 78, -100, 176, { h: 'water', sink: 0, size: 0.8 }], ['ship_schooner', 12, -68, 12, { h: 'water', sink: 0, size: 0.5 }],
    ['city_sa_colonial', 48, -38.6, -15, { size: [1.5, 1.4, 1.3], tint: '#ffd05e', room: 1 }], ['rio_flat_d', 66, -43.6, -15, { size: [1.02, 0.8, 0.95], tint: '#f2975f', room: 1 }], ['rio_flat_d', 80.5, -47.6, -15, { size: [1.02, 0.72, 0.95], tint: '#ffcf6a', room: 1 }], ['city_sa_colonial', 98, -51.6, -12, { size: [1.45, 1.35, 1.25], tint: '#d9defa', room: 1 }],
  ],
  build({ set, up, r }) {
    const o = { r, tints: SSA_TINTS }; row(set, beside(SSA_RIM.slice(4, 13), -3), SSA_HOUSES, { ...o, sizes: [1.12, 1.26], h: SSA_UP - 0.1, sink: 0.1, skip: [[-58, 60]] });
    const Q = [[-141, -24, 0, 'home_e'], [-153, -27, -15, 'home_a'], [-162, -6, -12, 'home_d'], [-180, -20, -35, 'home_c'], [-184, -46, -30, 'home_a']]; Q.forEach(([u, v, t, k], i) => set(k, u, v, t, { size: 0.95, room: 1, tint: SSA_TINTS[(i * 3) % 8] }));
    const T = Q.map(([u, v, t]) => slab(u, v, 14, 12, t)); let n = 0; T.push(slab(-126.5, -7.6, 9, 9, -25)); set('rio_flat_d', -126.5, -7.6, -25, { size: [0.7, 0.74, 0.68], room: 1, tint: '#f7b0b6' });   // the village at the left: small houses under the trees, wherever there is room between the roads
    for (let k = 0; k < 1500 && n < 20; k++) { const u = -200 + 106 * r(), v = -56 + 84 * r(); const s = -ssaShore(u, v), t = -14 - 16 * r(), H = slab(u, v, 11, 10.5, t); if (s < 13 || ssaRamp(u, v) < 7 || ssaS1(u, v) < 9 || ssaLoop(u, v) < 8 || ssaTop(u, v) < 15 || T.some(q => clash(H, q))) continue; const g = H.map(q => up(...q)); if (max(...g) - min(...g) > 2) continue; T.push(H); set(['ccs_colonial_d', 'sp_home_b', 'home_d', 'sp_home_a', 'ccs_colonial_d', 'home_a'][n % 6], u, v, t, { size: 0.88 + 0.1 * r(), room: 1, tint: SSA_TINTS[(n++ * 3 + 1) % 8] }); }
    row(set, [[-86, -7.4], [-52, -6.4], [-20, -10.6]], SSA_HOUSES, { ...o, sizes: [1.05, 1.18] }); row(set, [[7, -14.6], [40, -16.4], [74, -24.2], [104, -33.6]], SSA_HOUSES, { ...o, sizes: [1.05, 1.18] });
  },
  paving: () => {
    const Q = SSA_SHORE.slice(8, 13), B = [[-150, -52], [-118, -34.5], [-88, -24], [-52, -23], [-27, -28]], T = beside(SSA_RIM.slice(4, 13), 1.2), T0 = T.slice(0, 4), T1 = T.slice(4), W0 = [[-36.5, 9.1], [-31, 8.3], [-12, 7.3]], W1 = [[2, 6.9], [16, 7.4]];
    return [{ line: Q, wall: [-5, 1.95], at: -1.7, wide: 0.9, color: '#b9a98c', cap: '#d9cbae' }, { line: Q, from: -0.9, to: 6.6, h: 1.78, color: '#dcccae' }, { line: Q, rail: 1, at: -1.2, h: 1.95, color: '#7d7466' }, { line: B, from: 0, to: 5.6, color: '#d9c9ab', lift: 0.3 }, { line: B, wall: [-1, 2.5], at: -0.4, wide: 0.7, color: '#a99a80', cap: '#cbbd9f' },
      ...[T0, T1].flatMap(t => [{ line: t, wall: [21, 23.3], at: -0.4, wide: 0.5, color: '#cdb994', cap: '#e9dec4' }, { line: t, from: 0, to: 4.2, h: 22.62, color: '#d9ccb0' }]), ...[W0, W1].map(line => ({ line, wall: [1, 23.3], at: -0.9, wide: 1.4, color: '#cdb994', cap: '#e9dec4' })), { ring: [[-56, 17], [-32, 13], [-14, 11.5], [-14, 21], [-31, 23], [-57, 27.5]], color: '#e0d3b6', lift: 0.3 }, { ring: [[5, 11.5], [22, 12], [22, 22], [5, 21.5]], color: '#e0d3b6', lift: 0.3 }, { ring: [[24, 12.4], [58, 14.4], [58, 24], [24, 22]], color: '#7fb84a', lift: 0.3 }];
  },
  trees: [...Array.from({ length: 34 }, (_, i) => { const u = -126 + 7.6 * i, w = between(SSA_WIDE, u), t = 0.15 + 0.6 * ((i * 0.618) % 1), v = ssaRimV(u) - SSA_EDGE - t * w; return w < 6 || ssaRamp(u, v) < 6 ? null : [i % 3 ? 'tree_rock_crag' : 'tree_rock_big', u, v, 0.6 + 0.5 * ((i * 0.377) % 1)]; }).filter(Boolean), ...Array.from({ length: 168 }, (_, i) => { const u = -132 + 1.62 * i, w = between(SSA_WIDE, u), t = 0.12 + 0.86 * ((i * 0.618) % 1), v = ssaRimV(u) - SSA_EDGE - t * w, x = (i * 0.377) % 1; return w < 6 || ssaRamp(u, v) < 5 ? null : t > 0.8 && x < 0.3 ? ['tree_oak', u, v, 0.8 + 0.5 * x] : [x < 0.36 ? 'tree_oak' : x < 0.62 ? 'tree_rainforest' : x < 0.86 ? 'tree_fern' : 'tree_palm', u, v, x < 0.36 ? 0.4 + 0.7 * x : x < 0.62 ? 0.42 : x < 0.86 ? 1.5 : 0.5]; }).filter(Boolean), ...along([[-150, -47], [-118, -30], [-88, -20], [-52, -19.5], [-30, -24]], 15).map(([u, v], i) => ['tree_palm', u, v, 0.85 + 0.2 * ((i * 0.37) % 1)]), ...along([[4, -43], [42, -54], [84, -65.5]], 17).map(([u, v], i) => ['tree_palm', u, v, 0.8 + 0.25 * ((i * 0.61) % 1)]), ['tree_oak', 34, 17, 0.6], ['tree_palm', 46, 18, 0.7], ['tree_oak', 53, 19, 0.5], ['tree_palm', -52, 21, 0.6], ['tree_oak', 34, -33, 0.8], ['tree_oak', 24, -30, 0.7]],
  plant: [[2600, (u, v, h, rise, w) => { const d = ssaTop(u, v), s = -ssaShore(u, v); if (s < 24 || ssaRamp(u, v) < 6 || Math.abs(u + 5) < 13) return null; const mid = u > -130 && u < 140, a = between(SSA_WIDE, u);
    if (d > 1.5 && d < (mid ? a : 34)) return mid ? (w < 0.5 ? ['tree_fern', 1.4] : w < 0.75 ? ['tree_oak', 0.4] : null) : w < 0.42 ? ['tree_oak', 0.8] : w < 0.6 ? ['tree_rainforest', 0.6] : w < 0.72 ? ['tree_palm', 0.8] : null; return (u < -195 || u > 208 || v > 122) && w < 0.55 ? (w < 0.35 ? ['tree_rainforest', 0.75] : ['tree_oak', 0.8]) : null; }]],
};

// ==================== Santiago: a chessboard of courtyards, a river, a glass city, a green cone, and the snowy wall of the Andes ====================
const SCL_RIVER = [[-150, 124, 6, 5.4], [-124, 104, 7, 5.3], [-98, 78, 8, 5.2], [-70, 56, 9, 5.0], [-40, 38, 9, 4.9], [-4, 20, 9, 4.7], [36, 0, 9, 4.5], [78, -26, 10, 4.2], [122, -52, 10, 3.9], [160, -82, 11, 3.4], [190, -122, 12, 2.4], [202, -164, 14, 0.4], [198, -214, 18, -1.4], [186, -262, 24, -1.6]], sclRiver = lineAt(SCL_RIVER);
const SCL_SEA = ringAt([[-420, 0], [-300, -30], [-215, -56], [-160, -80], [-126, -96], [-102, -108], [-92, -128], [-92, -152], [-64, -186], [0, -200], [90, -208], [160, -224], [240, -250], [420, -300], [420, -500], [-420, -500]]);
const sclDome = (u, v, a, b, r, H) => { const e = Math.hypot(u - a, v - b) / r; return e > 1 ? 0 : H * (1 - e * e) ** 1.5 * (1 + 0.18 * noise(u / 24, v / 24, 17) - 0.16 * Math.abs(noise(u / 13, v / 13, 18))); }, SCL_HILL = [2, 98];
const SCL_GOLD = [[-203, 62, 74, 46], [-186, 114, 48, 26], [-50, 158, 50, 30], [206, 24, 68, 42], [178, 94, 58, 30], [120, 134, 50, 24], [250, -30, 60, 28]], sclGold = (u, v) => SCL_GOLD.reduce((q, [a, b, r, H]) => max(q, sclDome(u, v, a, b, r, H)) + 0.25 * min(q, sclDome(u, v, a, b, r, H)), 0);   // the dry golden hills on both sides
function sclLand(u, v, h) {
  const s = SCL_SEA(u, v), base = 6.4 + 0.7 * smooth(-100, 60, v) + 0.4 * noise(u / 50, v / 50, 21), far = smooth(134, 204, v + 0.12 * Math.abs(u));
  let q = coast(s, base, 9, 8); q = mix(q, h < 6 ? 6 : h * 1.08, far);
  q += sclGold(u, v) * smooth(-10, 10, s) * (1 - 0.7 * far);
  const e = Math.hypot(u - SCL_HILL[0], (v - SCL_HILL[1]) * 1.05) / 54 + 0.05 * noise(u / 14, v / 14, 23); if (e < 1.15) q = max(q, 6.8 + 36 * max(0, 1 - e * e) ** 1.2);
  return q;
}
// The chessboard, turned 36° to the left: its corners point at the viewer. Cells of 46 m; the front of the town runs across them in steps.
const SCL_T = 36 * D, scl = (x, y) => [-4 + x * Math.cos(SCL_T) - y * Math.sin(SCL_T), -104 + x * Math.sin(SCL_T) + y * Math.cos(SCL_T)], sclGrid = (u, v) => [(u + 4) * Math.cos(SCL_T) + (v + 104) * Math.sin(SCL_T), (v + 104) * Math.cos(SCL_T) - (u + 4) * Math.sin(SCL_T)], sclTown = (u, v) => { const [x, y] = sclGrid(u, v); return x < -46 ? -99 : y + 46 * Math.floor(x / 46); };
const SCL_BANK = beside(SCL_RIVER.slice(2, 10), 15), sclSide = (u, v) => { for (let i = 1; i < SCL_BANK.length; i++) { const [a, b] = [SCL_BANK[i - 1], SCL_BANK[i]]; if (u <= b[0] || i === SCL_BANK.length - 1) return v - (a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0])); } };
const sclLine = (x0, y0, x1, y1) => { const L = []; for (let t = 0; t <= 1; t += 1 / 92) { const p = scl(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); L.push(p); if (sclSide(...p) > 1.5) break; } return L.length > 6 ? [L[0], ...L.slice(1, -1).filter((_, i) => i % 6 === 5), L[L.length - 1]] : null; };
const SCL_STREETS = [...[-1, 0, 1, 2, 3].map(i => [i === 0 || i === 1 ? 'main' : 'major', sclLine(46 * i, -46 * i, 46 * i, 260)]), ...[-2, -1, 0, 1, 2, 3, 4].map(j => ['major', sclLine(max(-46, -46 * j), 46 * j, 260, 46 * j)])].filter(q => q[1]).map(([cls, p]) => ({ p, cls }));
const SCL_CASONAS = [[0, 0], [1, -1], [2, -2]], SCL_LOW = [[-1, 1], [-1, 2], [1, 0], [2, -1], [1, 1], [-1, 3], [0, 3]];   // the blocks of big courtyard houses, and those with many small houses
const sclCell = (i, j) => { let P = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => scl(46 * i + 5.6 + 34.8 * x, 46 * j + 5.6 + 34.8 * y)); const u0 = min(...P.map(q => q[0])), u1 = max(...P.map(q => q[0])); for (let k = 1; k < SCL_BANK.length; k++) if (SCL_BANK[k][0] > u0 && SCL_BANK[k - 1][0] < u1) P = cut(P, SCL_BANK[k - 1], SCL_BANK[k], 5.6); return P; };
const SCL_RED = [['ccs_colonial_d', 4.75, 4.55, 4.55], ['bog_cand_b', 5.05, 5.3, 5.3], ['ccs_colonial_b', 6.95, 4.85, 4.85], ['bog_cand_d', 5.35, 5.25, 5.25], ['bog_cand_e', 6.05, 4.85, 4.85], ['ccs_colonial_c', 7.05, 4.85, 4.85], ['bog_cand_f', 5.65, 5.3, 5.3], ['ccs_colonial_d', 4.75, 4.55, 4.55]], SCL_MID = [['sp_low_a', 4.45, 5.15, 4.25], ['ccs_colonial_c', 7.05, 4.85, 4.85], ['rio_flat_d', 5.8, 5.9, 5.4], ['bog_cand_d', 5.35, 5.25, 5.25]];
const SCL_WALLS = ['#ffd2a8', '#f7bfa6', '#ffe6bd', '#f3c8c8', '#fff0d8', '#cfe2e4', '#ffdf9a', '#f4a98a'], SCL_PALE = ['#ffffff', '#fff1dc', '#eef3f7', '#f3cdb8', '#efe2cc', '#d3dee8'];
const SCL_ROAD = [[-95, -57], [-130, -44], [-168, -34], [-184, -26]], sclAbove = (u, v) => v - between(SCL_ROAD, u);   // the road out to the left
const SCL_LOOP = [[-40, 38], [4, 12], [22, 34], [52, 45], [88, 41], [114, 20], [122, -8], [112, -36], [78, -26]], sclLoop = lineAt(SCL_LOOP);
const SCL_GLASS = [['c', 40, 18, 10, 0.8], ['a', 52, 30, 20, 0.8], ['c', 103, -14, -30, 0.85], ['a', 96, 20, 14, 0.8], ['b', 8, 42, -14, 0.72], ['a', 60, 62, 20, 0.85], ['c', 90, 58, 8, 0.8], ['b', 47, 55, 30, 0.66], ['b', 116, 42, 40, 0.7], ['a', 131, 12, -30, 0.7], ['a', 142, -14, -34, 0.62]], SCL_BLOCKS = [[54, 9, 14, 'ccs_podium', 0.8], [92, 6, 10, 'ccs_podium', 0.72], [74, 30.5, 14, 'ccs_podium', 0.74], [62, 80, 0, 'sp_low_b', 0.8], [80, 74, 20, 'ccs_block_b', 0.75], [98, 80, -8, 'scl_tower_a', 0.6], [74, 96, 0, 'scl_tower_b', 0.52]];
export const SANTIAGO = {
  id: 'santiago', pic: 'sa-santiago', name: 'Santiago', at: [-34.39, -71.412], bearing: 80, rim: [[0, -15, 205], [-130, 12, 125], [130, 0, 150], [0, 65, 135]], fade: 45, clear: [[0, 0, 200], [0, 90, 110]],
  top: sclLand, water: 'brown',
  rivers: [{ n: 'the Mapocho', p: SCL_RIVER }],
  fly: [{ name: 'Round the hill of San Cristóbal', kind: 'round', way: [[-130, 20, 40], [-92, 70, 34], [-78, 120, 32], [-40, 168, 30], [20, 178, 30], [76, 140, 34], [98, 90, 50], [130, 40, 60]], room: 12 }],
  look(u, v, o) {
    const e = Math.hypot(u - SCL_HILL[0], v - SCL_HILL[1]), town = sclTown(u, v) > -4 && u > -140 && Math.hypot(u, v) < 170; o.farm = 0; o.biome = 'meadow'; o.wild = 0;
    if (v < 196 && SCL_SEA(u, v) > 14 && sclGold(u, v) > 1.4 && e > 54) { o.rock = 0; o.wood = 0; o.col = [0.87, 0.67, 0.32]; o.c = 1; o.style = 'gold'; o.s = 0.7; return; }
    if (v > 150 + 0.1 * Math.abs(u)) { o.rock = 1; o.tone = 0.35; o.snow = 66; o.floor = 14; o.col = [0.78, 0.66, 0.37]; o.c = 0.9; o.wild = 0.05; return; }
    o.rock = 0; o.wood = 0; if (e < 58) { o.col = [0.36, 0.55, 0.22]; o.c = 1; o.wood = 0.4; } else if (town) { o.col = [0.62, 0.66, 0.36]; o.c = 0.8; } else { o.col = [0.84, 0.69, 0.38]; o.c = 1; if (Math.hypot(u, v) > 170) { o.style = 'gold'; o.s = 0.6; } }
  },
  city: {
    at: [0, -20], size: 2, style: 'scl', square: scl(23, 69), monument: ['fountain', 0.8], door: [-184, -26], roads: (u, v) => u < -120 && v > -56 && v < 10,
    streets: [...SCL_STREETS, ...lines('main', SCL_BANK), door([scl(-43, 92), scl(-46, 92), [-130, -44], [-168, -34], [-184, -26]])],
    voids: [...[...SCL_CASONAS, ...SCL_LOW].map(([i, j]) => [...scl(46 * i + 23, 46 * j + 23), 35, 35, 36]), [...scl(23, 113), 24, 32, 36], [...scl(-57, 150), 13, 78, 36], [-146, -22, 60, 34, -15], [-118, 50, 40, 24, 36], [...scl(60, 62), 18, 32, 36]], keep: (u, v) => sclRiver(u, v) > 5 && sclSide(u, v) < 2 && (sclTown(u, v) > -1 || u < -84 && sclAbove(u, v) > -5) && sclGold(u, v) < 2,
    zone: (u, v) => (u < -76 || v > 6 ? 'flats' : 'high'),
  },
  things: [['scl_torre', 74, 10, 12, { size: 1.3, room: 1 }], ['cor_cathedral', ...scl(26, 112), 36, { size: 0.9, room: 1 }], ['scl_moneda', ...scl(61.4, 62), face(-Math.cos(SCL_T), -Math.sin(SCL_T)), { size: 0.64, room: 1 }], ['scl_virgin', SCL_HILL[0], SCL_HILL[1], 0, { size: 1.1, room: 0 }],
    ...SCL_GLASS.map(([k, u, v, a, s]) => [`scl_tower_${k}`, u, v, a, { size: s, room: 1 }])],
  build({ set, up, r }) {
    SCL_BLOCKS.forEach(([u, v, a, k, s], i) => set(k, u, v, a, { size: s, room: 1, tint: SCL_PALE[i % 3] }));
    const T = SCL_WALLS;   // four courtyards to a block, their fronts to the streets
    for (const [i, j] of SCL_CASONAS) for (const [a, b, t] of [[0, 0, 0], [1, 0, 0], [0, 1, 180], [1, 1, 180]]) { const [u, v] = scl(46 * i + 14.4 + 17.3 * a, 46 * j + 14.4 + 17.3 * b); if (sclSide(u, v) < -13) set('scl_casona', u, v, 36 + t, { size: [0.782, 0.9 + 0.12 * r(), 0.782], tint: T[Math.floor(r() * 6)], room: 0.5 }); }
    const taken = [slab(...scl(61.4, 62), 13, 25, 36)]; for (const [i, j] of SCL_LOW) { const P = sclCell(i, j), A = P.length > 2 ? area(P) : 0, mid = j > 2; if (A < 130) continue;   // small red roofs, wall to wall round the block, more of them in its yard
      pack(set, P, mid ? SCL_MID : SCL_RED, { r, tints: mid ? SCL_PALE : T, sizes: [0.76, 0.84], taken, room: 0.4, over: 0.4 }); if (A > 1150 && i < 1 || A > 1150 && !j) pack(set, shrink(P, 9.4), SCL_RED, { r, tints: T, sizes: [0.6, 0.68], room: 0.4, over: 0.3 }); }
    const R = [['ccs_colonial_d', 9.5, 9.1], ['bog_cand_b', 10.1, 10.6], ['ccs_colonial_b', 13.9, 9.7], ['bog_cand_d', 10.7, 10.5], ['bog_cand_e', 12.1, 9.7]], o = { r, tints: T, sizes: [0.76, 0.86], gap: 0.4 }, L = [[-176, -31], [-168, -34], [-130, -44], [-127, -45]];
    row(set, [scl(-51.9, 119), scl(-51.9, 183)], R, o); row(set, beside(L, -6.6), R, o); row(set, beside([[-174, -32], [-168, -34], [-147, -39.5]], -18.5), R, { ...o, gap: 1.6 });
    // Between the glass towers and behind them: middling blocks, wherever there is room.
    const G = [...SCL_GLASS.map(([k, u, v, t, s]) => slab(u, v, ...({ a: [11.5, 11.5], b: [11.3, 12.6], c: [16.2, 12.2] })[k].map(q => q * s), t)), ...SCL_BLOCKS.map(([u, v, t, k, s]) => slab(u, v, ...(k === 'ccs_podium' ? [22.7, 14.7] : [11.5, 11.5]).map(q => q * s), t)), slab(74, 10, 19, 19, 12)], K = [['ccs_block_b', 0.62], ['rio_flat_d', 0.72], ['ccs_block_d', 0.6], ['sp_low_c', 0.86], ['rio_flat_d', 0.68]]; let n = 0;
    for (let y = -75; y < 125; y += 7) for (let x = -175; x < 185; x += 7.7) { const u = x + 3 * (r() - 0.5) + 0.2 * y, v = y + 3 * (r() - 0.5) - 0.2 * x, t = 12 + 26 * Math.round(r()) - 13, H = slab(u, v, 9.6, 8.8, t), [gx, gy] = sclGrid(u, v), far = sclRiver(u, v) > 12 && (sclSide(u, v) > 0 || sclSide(u, v) < -9 && gy > 192 && gx > -70), g = H.map(q => up(...q)); if (!far || sclLoop(u, v) < 8 || max(...g) - min(...g) > 1.4 || Math.hypot(u - SCL_HILL[0], (v - SCL_HILL[1]) * 1.05) < 57 || v > 128 || u > 176 || r() < 0.35 || G.some(q => clash(H, q, -1.1))) continue; G.push(H); const [k, s] = K[Math.floor(r() * 5)]; set(k, u, v, t, { size: [s, s * (0.8 + 0.5 * r()), s], room: 1, tint: SCL_PALE[(n += 5) % 6] }); }
    // Vineyards in fields of three by four pieces, dirt lanes between them.
    for (let i = -4; i < 5; i++) for (let j = -5; j < 4; j++) for (let k = 0; k < 12; k++) { const x = 46 * i + 8.05 + 12.9 * (k % 3), y = 46 * j + 6.35 + 9.7 * Math.floor(k / 3), [u, v] = scl(x, y), left = x < -46; if (SCL_SEA(u, v) < 15 || sclRiver(u, v) < 13 || u > 188 || u < -172 || v < -186 || (left ? sclAbove(u, v) > -11 || v < -120 && u < -60 : y + 4.9 + 46 * Math.floor(x / 46) > -5.2)) continue; const g = [[-5, -4], [5, -4], [5, 4], [-5, 4]].map(q => up(u + q[0], v + q[1])); if (max(...g) - min(...g) > 0.9) continue; set('crop_vineyard', u, v, 36, { size: [1.06, 1, 0.94], room: 0, sink: 0.05 }); }
  },
  paths: [{ p: [xy([SCL_BANK[3]])[0], [4, 12], [22, 34], [52, 45], [88, 41], [114, 20], [122, -8], [112, -36], xy([SCL_BANK[5]])[0]], w: 6.5, kind: 'road' }],
  paving: () => { const L = xy(curve(SCL_RIVER.slice(1, 11))); return [-1, 1].map(s => ({ line: L, wall: [1.5, 7.3], at: s * 6.6 - 0.4, wide: 0.8, color: '#b9a688', cap: '#d6c6a6' })); },
  trees: [...[-46, 0, 46, 92, 138].flatMap((x, i) => Array.from({ length: 20 }, (_, k) => { const y = -46 * Math.floor((x + 1) / 46) - 8 - 5.2 * k, [u, v] = scl(x - 2.1, y); return SCL_SEA(u, v) > 13 && sclRiver(u, v) > 11 ? [k % 3 ? 'tree_poplar' : 'tree_cypress', u, v, 0.64 + 0.2 * ((k * 0.37) % 1)] : null; }).filter(Boolean)),   // poplars along the lanes between the vineyards
    ...[-1, 0, 1, 2].flatMap(i => [...Array.from({ length: 6 }, (_, k) => [46 * i + 5 + 7.2 * k, -46 * i - 5.7]), ...Array.from({ length: 6 }, (_, k) => [46 * i + 40.7, -46 * i - 12 - 6.4 * k]), ...Array.from({ length: 5 }, (_, k) => [46 * i + 14.5 + (i % 2 ? 0 : 12.9), -46 * i - 13 - 6.6 * k])].map(([x, y], k) => { const [u, v] = scl(x, y); return SCL_SEA(u, v) > 14 && sclRiver(u, v) > 11 ? [k % 4 === 1 ? 'tree_cypress' : 'tree_poplar', u, v, 0.6 + 0.2 * ((k * 0.61) % 1)] : null; }).filter(Boolean)),   // and along the streets at the edge of the town
    ...[-3, -2, -1, 0, 1].flatMap(j => Array.from({ length: 34 }, (_, k) => { const x = -44 + 6.6 * k, y = 46 * j - 1.9, [u, v] = scl(x, y); return y + 46 * Math.floor(x / 46) < -20 && Math.abs(((x + 460) % 46) - 21) < 17 && SCL_SEA(u, v) > 13 && sclRiver(u, v) > 11 && u < 190 ? ['tree_poplar', u, v, 0.56 + 0.16 * ((k * 0.61) % 1)] : null; }).filter(Boolean)),
    ...[[9.6, 9], [-9.8, 10]].flatMap(([o, gap], i) => along(beside(xy(SCL_RIVER).slice(1, 11), o), gap).map(([u, v], k) => (sclLoop(u, v) < 6 ? null : ['tree_oak', u, v, 0.36 + 0.1 * ((k * 0.61 + i * 0.3) % 1)])).filter(Boolean)), ...along(beside(SCL_ROAD, -4.6), 11).map(([u, v]) => ['tree_palm', u, v, 0.62]), ...along(beside(SCL_ROAD, 5), 9).map(([u, v], k) => ['tree_poplar', u, v, 0.56 + 0.1 * (k % 2)]),
    ...[[9, 56], [16, 53], [30, 53], [37, 57], [9, 82], [16, 86], [31, 85], [38, 80], [12, 69], [35, 69]].map(([x, y]) => ['tree_palm', ...scl(x, y), 0.85])],
  plant: [[3600, (u, v, h, rise, w) => { const e = Math.hypot(u - SCL_HILL[0], v - SCL_HILL[1]); if (sclRiver(u, v) < 5) return null; if (e > 58 && sclGold(u, v) > 2 && v < 180) return w < 0.10 ? ['tree_oak', 0.34 + 2.4 * w] : w < 0.2 ? ['tree_scrub', 0.8] : w > 0.985 ? 'tree_boulders' : null; if (e > 58 && sclSide(u, v) > 6 && sclRiver(u, v) > 12 && sclLoop(u, v) > 5 && v < 140 && u < 180) return w < 0.16 ? ['tree_oak', 0.36 + w] : null; if (e < 56 && e > 7) return w < 0.5 ? ['tree_oak', 0.4 + 0.3 * w] : w < 0.6 ? ['tree_scrub', 0.7] : null; const r = Math.hypot(u, v + 10); if (r > 158 && SCL_SEA(u, v) > 14 && v < 170) return w < 0.05 ? ['tree_oak', 0.6] : w < 0.09 ? ['tree_scrub', 0.7] : w > 0.86 ? 'tree_tuft' : null; return null; }]],
};

// ==================== Lima: a desert plateau that ends in a sandy cliff over the Pacific, a road and a beach below it, houses up the sand hills ====================
const LIM_RIM = [[-420, 238], [-300, 160], [-240, 92], [-196, 46], [-160, 8], [-122, -34], [-92, -56], [-62, -70], [-28, -83], [12, -92], [46, -100], [90, -108], [140, -111], [190, -104], [240, -88], [300, -60], [420, -2]], limTop = ringAt([...LIM_RIM, [420, 460], [-420, 460]]), LIM_UP = 23;
const limSand = (u, v) => 27 + 4 * noise(u / 46, v / 46, 31) + 2.5 * noise(u / 17, v / 17, 32), LIM_ROAD = beside(LIM_RIM, 14.6).slice(1, -1);
const LIM_MOLES = [[[-142, -52], [-164, -70]], [[-32, -106], [-46, -128]], [[102, -132], [98, -156]]], limMole = LIM_MOLES.map(m => lineAt(m.map(q => [q[0], q[1], 1.6])));
const LIM_HILLS = [[84, 178, 128, 88], [192, 112, 96, 50], [-22, 218, 112, 60], [-152, 192, 120, 52], [-240, 190, 90, 44], [254, 200, 120, 66], [160, 240, 120, 72]];
const limHill = (u, v) => { let q = 0; for (const [a, b, r, H] of LIM_HILLS) { const x = u - a, y = v - b, d = Math.hypot(x, y) / r; if (d > 1.1) continue; const t = Math.atan2(y, x), g = Math.abs(noise(t * 1.7 + a, d * 1.2, 41)), k = max(0, 1 - d - 0.10 * (1 - g) * smooth(0, 0.35, d) + 0.03 * noise(u / 20, v / 20, 42)); q = max(q, H * k ** 1.12) + 0.12 * min(q, H * k); } return q; };
// The cliff stands in ribs, pointed and of uneven width, with gullies between them that bite into the edge: 0 on a rib … 1 in a gully.
const limEdge = lineAt(LIM_RIM), limGully = (u, v) => { limEdge(u, v); const s = limEdge.t * limEdge.long, p = s / 15.5 + 0.75 * noise(s / 22, 7.3, 33), f = Math.abs(p - Math.floor(p) - 0.5) * 2, deep = 0.92 + 0.4 * noise(Math.floor(p + 0.5) * 1.7, 3.1, 34), q = s / 8.3 + 0.7 * noise(s / 12, 2.9, 38), e = Math.abs(q - Math.floor(q) - 0.5) * 2; return max(0, min(1.15, deep * f ** 1.1 + 0.26 * (e - 0.4))); };
function limLand(u, v, h) {
  const d = limTop(u, v), g = d > -3 && d < 13 ? limGully(u, v) : 0, up = LIM_UP + 0.5 * noise(u / 60, v / 60, 35) * smooth(90, 160, -d) + limHill(u, v) * smooth(6, 60, -d);
  if (d <= -1.8 * g) return mix(up, max(h, 20), smooth(240, 320, v));
  const w = limSand(u, v), x = min(1, max(0, (d + 1.8 * g) / (10.6 + 1.8 * g))), wall = mix(2.4, up, mix(1 - x ** 2, (1 - x) ** 1.85, min(1, g)) + 0.05 * noise(u / 6, v / 6, 35) * Math.sin(Math.PI * x)), sand = d < 20 ? 2.2 : d < w ? mix(2.2, SEA, (d - 20) / (w - 20)) : SEA - 0.1 - min(8, (d - w) * 0.075);
  let q = d < 10.6 ? wall : sand; for (const m of limMole) { const e = m(u, v); if (e < 4 && d > 20) q = max(q, 0.6 - max(0, e) * 1.2); } return q;
}
const LIM_M = beside(LIM_RIM.slice(3, 15), -14.6);   // the street along the cliff
export const LIMA = {
  id: 'lima', pic: 'sa-lima', name: 'Lima', at: [-12.366, -76.877], bearing: 50, rim: [[0, 0, 240], [-140, 60, 170], [120, 40, 190], [40, 170, 180]], fade: 60,
  top: limLand,
  fly: [{ name: 'Along the cliff', kind: 'between', way: [[-236, 26, 16], [-196, 2, 15], [-150, -48, 15], [-92, -90, 15], [-20, -118, 15], [60, -136, 15], [140, -144, 15], [220, -128, 16]], room: 10 }],
  look(u, v, o) {
    const d = limTop(u, v); o.farm = 0; o.wood = 0; o.biome = 'desert'; o.wild = 0; o.rock = 0; o.col = [0.80, 0.63, 0.41]; o.c = 1; o.snow = 400; if (v > 226) { o.rock = 0.8; o.tone = 0; o.floor = 16; }
    if (d > -1.2 && d < 12) { const g = smooth(0.42, 0.95, limGully(u, v) + 0.2 * noise(u / 7, v / 7, 37)); o.col = [mix(0.80, 0.40, g), mix(0.56, 0.24, g), mix(0.33, 0.13, g)]; o.style = 'cliff'; o.s = mix(0.66, 0.22, g); } else if (d <= 0 && d > -14 - 3 * noise(u / 14, v / 14, 36)) { o.col = [0.45, 0.62, 0.26]; o.biome = 'meadow'; }
  },
  city: {
    at: [15, 0], size: 2, style: 'lim', square: [0, -31], monument: ['fountain', 1.1], door: [-196, 92], roads: (u, v) => u < -120 && limTop(u, v) < -18,
    streets: [
      ...lines('main', LIM_M), ...lines('major', [[-66, -36], [-22, -48], [20, -51], [64, -62], [106, -66], [150, -68], [192, -64]], [[-107, -8], [-63, -10], [-22, -13], [20, -14], [62, -15], [106, -16], [150, -17], [192, -12]], [[-150, 42], [-104, 38], [-62, 34], [-22, 31], [20, 30], [62, 30], [106, 30], [153, 30]], [[-105, 82], [-62, 78], [-22, 74], [20, 72], [62, 72], [109, 66]]),
      ...lines('major', [[-20, -76], [-22, -48], [-22, -13], [-22, 31], [-22, 77]], [[22, -84], [20, -51], [20, -14], [20, 30], [20, 75]], [[62, -13], [62, 30], [62, 75]], [[107, -99], [106, -66], [106, -16], [106, 30], [106, 69]], [[150, -102], [150, -68], [150, -17], [150, 33]], [[188, -95], [190, -64], [190, -9]], [[-64, -60], [-63, -38], [-63, -10], [-62, 34], [-62, 81]], [[-106, -44], [-104, -8], [-104, 38], [-102, 85]]),
      ...lines('minor', [[-64, 12], [-20, 9]], [[60, 8], [152, 7]], [[-104, 60], [-62, 56], [-22, 52], [20, 51], [62, 51], [108, 48]]), door([[-104, 38], [-150, 42], [-178, 66], [-196, 92]]),
    ],
    voids: [[41, 8.5, 30, 35], [76, -39, 50, 39, -4], [-1, -62, 34, 14, -4], [38, 32, 8, 3]], keep: (u, v) => limTop(u, v) < -18,
    zone: (u, v) => (u < -64 || u < -22 && v > 34 || u > 112 && v < -66 ? 'tower' : u < 52 && v < 31 ? 'old' : 'mixed'),
  },
  things: [['lim_cathedral', 41, 8.5, 0, { room: 1, size: 1.3 }], ['lim_huaca', 76, -39, -4, { room: 1, size: 1.08 }], ['lim_house_b', -9.6, -61, -5, { size: [1.62, 1.25, 1.22], tint: '#ffd24a', room: 1 }], ['lim_house_d', 7.2, -62.6, -5, { size: [1.42, 1.15, 1.22], tint: '#ffcb40', room: 1 }]],
  build({ set, up, r }) {
    slopes(set, up, r, [-70, 250, 48, 200], 4.6, ['lim_row_a', 'lim_row_b', 'lim_row_c'], (u, v) => { const h = limHill(u, v); return h > 2 && h < 54 && (u > -30 || h < 20) && !(u > -112 && u < 118 && v < 86) && (u > 118 || noise(u / 34, v / 34, 45) > -0.7); }, { low: 0.06, high: 1.05, wide: 14.9, deep: 5.7, size: [0.6, 0.68], sink: 0.2, box: [22.3, 6.4] });
    for (const m of LIM_MOLES) for (const [u, v, a] of along(m, 4)) set('tree_rock_heap', u, v, a, { size: 0.9, h: 0, sink: 0.4, room: 0 });
  },
  paving: () => [{ line: LIM_ROAD, from: -3.6, to: 3.6, color: '#8f969c', level: true, lift: 0.32 }, { line: LIM_ROAD, from: -0.14, to: 0.14, color: '#f7f3e7', level: true, lift: 0.36 }, { line: LIM_ROAD, wall: [0.8, 3.1], at: -4.6, wide: 0.6, color: '#c9b592', cap: '#dccdae' }, { line: beside(LIM_RIM.slice(4, 14), -6), from: -1, to: 1, color: '#e2d2ae', lift: 0.28 }],
  trees: [...along(beside(LIM_RIM.slice(4, 14), -3.6), 12).map(([u, v], i) => ['tree_palm', u, v, 0.55 + 0.2 * ((i * 0.37) % 1)]), ...along(beside(LIM_RIM.slice(4, 14), -9), 15).map(([u, v], i) => [i % 3 ? 'tree_palm' : 'tree_oak', u, v, i % 3 ? 0.72 : 0.42]), ...[[-14, -44], [-8, -45], [8, -46], [14, -45], [-14, -22], [13, -23], [-15, -33], [14, -34]].map(([u, v]) => ['tree_palm', u, v, 0.8])],
  plant: [[700, (u, v, h, rise, w) => { const d = limTop(u, v); return d < -2.5 && d > -10 && w < 0.3 && rise < 0.3 ? (w < 0.16 ? ['tree_scrub', 0.8] : w < 0.2 ? ['tree_oak', 0.36] : null) : null; }]],
};

// ==================== Brasília: a lawn a street wide and half a town long, white palaces, slabs between trees, red earth and a lake with three leaping arches ====================
const BSB = 14, BSB_LAKE = 9.4, BSB_W = [[-330, 104], [-262, 126], [-190, 134], [-130, 140], [-60, 150], [0, 152], [62, 146], [104, 128], [128, 102], [147, 66], [176, 34], [216, 16], [262, 4], [318, -6], [326, 40], [286, 62], [262, 102], [246, 150], [236, 180], [180, 204], [100, 216], [0, 220], [-100, 214], [-190, 196], [-260, 180], [-330, 166]], bsbLake = ringAt(curve(BSB_W, 6, true));
function bsbLand(u, v, h) {
  const d = bsbLake(u, v), core = smooth(230, 165, Math.hypot(u * 0.9, v - 4)), far = smooth(190, 260, v) * 10 + 4 * smooth(200, 280, Math.abs(u)); let q = mix(12 + 2.2 * fbm(u / 60, v / 60, 51, 2) + far, BSB, core); q = mix(BSB_LAKE + 1.1, q, smooth(1, 24, d)); return q;
}
const BSB_BLOCKS = [[83, -84, 64], [106, -89, 10], [130, -76, 64], [90, -58, 10], [114, -58, 64], [84, -34, 64], [108, -34, 10], [128, -38, 64], [94, 2, 10], [120, 5, 64], [84, 26, 64], [104, 26, 10], [124, 35, 64], [90, 54, 10], [112, 54, 64]].flatMap(([u, v, a]) => [[u, v, a], [-u, v, -a]]);
export const BRASILIA = {
  id: 'brasilia', pic: 'sa-brasilia', name: 'Brasília', at: [-15.8, -47.9], bearing: 20, rim: [[0, 0, 250], [130, 40, 200], [-110, 40, 180]], fade: 60,
  top: bsbLand, water: 'deep',
  lakes: [{ n: 'Lake Paranoá', level: BSB_LAKE, ring: BSB_W }],
  bend: (u, v) => (u < 0 && u > -300 && v > -130 && v < 340 ? [u - 150 * smooth(-130, -70, v) * smooth(340, 250, v), v] : [u, v]),   // the young Tocantins stays outside
  fly: [{ name: 'Over the crown and down the lawn', kind: 'between', way: [[0, -230, 56], [0, -150, 54], [0, -82, 48], [0, -20, 26], [0, 20, 22], [12, 62, 28], [34, 108, 38], [60, 170, 46]], room: 12 }, { name: 'Over the bridge between two arches', kind: 'between', way: [[266, -28, 34], [248, 24, 28], [235, 63, 25], [223, 97.5, 24], [211, 132, 25], [198, 168, 30], [184, 208, 38]], room: 9 }],
  look(u, v, o) {
    const n = noise(u / 26, v / 26, 52) + 0.5 * noise(u / 11, v / 11, 53), town = Math.abs(u) < 152 && v > -108 && v < 110; o.farm = 0; o.wood = 0; o.rock = 0; o.biome = 'meadow'; o.wild = 0; o.col = [0.45, 0.62, 0.27]; o.c = 0.85;
    if (Math.abs(u) > 70 || v < -106) { o.style = 'redearth'; o.s = town ? 0.8 * smooth(0, 0.3, n) : 0.3 + 0.7 * smooth(-0.4, 0.2, n); }
  },
  city: {
    at: [0, -5], size: 2, style: 'bsb', square: [900, 900], door: [-176, -128], roads: (u, v) => v < -80 && Math.abs(u) > 110,
    streets: [
      ...lines('main', [[-26, -105], [-26, 72]], [[26, -106], [26, 72]], [[-150, -84], [-118, -100], [-70, -106], [-26, -102], [26, -103], [70, -108], [118, -104], [150, -88]], [[-66, -109], [-66, 72]], [[66, -110], [66, 72]], [[-126, 74], [-66, 69], [-26, 69], [26, 69], [66, 69], [120, 72]]),
      ...lines('major', [[-69, -62], [-23, -62]], [[23, -62], [69, -62]], [[-140, -14], [-104, -12], [-63, -14]], [[63, -14], [104, -14], [140, -16]], [[-150, -84], [-146, -40], [-138, -14], [-138, 40], [-126, 74]], [[150, -88], [150, -44], [138, -16], [140, 40], [120, 72]], [[-52, 66], [-54, 112], [-30, 129], [30, 129], [54, 112], [52, 66]]), door([[-118, -100], [-146, -116], [-176, -128]]), door([[120, 72], [134, 74], [146, 71]]),
    ],
    voids: [[0, -82, 44, 40]], zone: () => 'none',
  },
  things: [
    ['bsb_congress', 0, 98, 0, { room: 2, h: BSB, sink: 0.15 }], ['bsb_cathedral', 0, -82, 0, { h: BSB, sink: 0.1, room: 3, size: 1.12 }], ['bsb_palace', -84, 92, 0, { room: 2 }], ['bsb_palace', 84, 92, 0, { room: 2 }], ['bsb_bridge', 207, 92, 19, { h: 'water', sink: 0, room: 0 }],
    ...[-1, 1].flatMap(s => [-48, -30, 6, 24, 42, 60].map(v => ['bsb_ministry', s * 46, v - 2, 0, { room: 1, size: [0.88, 0.6, 1] }])),
    ...BSB_BLOCKS.map(([u, v, a]) => ['bsb_block', u, v, a, { size: [0.76, 0.72, 0.85], room: 1 }]), ['bsb_block', -47, -84, 90, { size: [0.6, 0.5, 0.9], room: 1 }], ['sp_pavilion', 47, -84, 90, { size: 0.5, room: 1 }],
  ],
  paving: () => {
    const pool = (ring, back = '#f2efe6') => [{ ring, h: BSB, lift: 0.3, color: '#62b4d2' }], L = [];
    L.push({ ring: rect(-22.6, -58, 22.6, 65), h: BSB, lift: 0.2, color: '#8cc24a' }, { ring: rect(-22.6, -1.5, 22.6, 1.2), h: BSB, lift: 0.26, color: '#b9bcb8' }, { ring: rect(-22.6, 34, 22.6, 36), h: BSB, lift: 0.26, color: '#b9bcb8' }, { ring: oval(0, -82, 21, 18.6), h: BSB, lift: 0.22, color: '#e6e0d2' }, { ring: rect(-13, -99.4, 13, -88), h: BSB, lift: 0.2, color: '#e6e0d2' }, ...pool(oval(0, -82, 17.4, 16.6)), { ring: oval(18, -97, 4.6, 3.6, 20), h: BSB, lift: 0.25, color: '#f2efe6' }, ...pool(oval(18, -97, 3.9, 2.9, 20)));
    for (const s of [-1, 1]) L.push(...pool(rect(min(s * 10, s * 25), 73.6, max(s * 10, s * 25), 80)), ...pool(rect(min(s * 70, s * 100), 74.2, max(s * 70, s * 100), 80)), { ring: rect(min(s * 30, s * 62), -58, max(s * 30, s * 62), 65), h: BSB, lift: 0.14, color: '#86bb48', free: false }, { ring: rect(min(s * 30, s * 62), -98, max(s * 30, s * 62), -66), h: BSB, lift: 0.14, color: '#86bb48', free: false });
    return L;
  },
  paths: [{ p: [[270, 114], [292, 122], [326, 134]], w: 6, kind: 'road' }],
  trees: [
    ...[[-19, -56], [19, -44], [34, -70], [-35, -94], [-19, 14], [-73, -70], [-100, -72], [-74, -38], [-128, -46], [74, -66], [99, -40], [73, -40], [128, -88], [126, 10], [-126, 10], [-73, 8], [73, 8], [-34, -114], [72, -121], [-84, -122], [54, -114], [-56, -117], [98, -114], [-112, -112], [-108, -116], [120, -120]].map(([u, v], i) => ['tree_ipe_yellow', u, v, 0.55 + 0.25 * ((i * 0.37) % 1)]),
    ...[[-60, -70], [58, -70], [-60, -96], [59, -98], [38, -99], [-60, -40], [60, -39], [-60, 14], [60, 15], [-32, -38], [32, 15], [73, -92], [-73, -92], [100, -104], [-96, -104], [-124, -86], [124, -34], [-122, -28], [104, 12], [-104, 12], [73, 44], [-73, 44], [108, 66], [-108, 64], [-40, 116], [42, 116],  [66, -120]].map(([u, v], i) => [i % 5 === 3 ? 'tree_palm' : 'tree_oak', u, v, 0.55 + 0.35 * ((i * 0.61) % 1)]),
  ],
  plant: [[1200, (u, v, h, rise, w) => { const d = bsbLake(u, v); if (d < 3 || Math.hypot(u - 2, v - 104) < 62) return null; if (d < 22 && v > 60) return w < (v > 170 ? 0.12 : 0.3) ? ['tree_oak', 0.55 + w] : null; const n = noise(u / 30, v / 30, 55); if (Math.abs(u) < 70 && v < 128) return null; return n > 0.1 ? (w < 0.5 ? ['tree_oak', 0.55 + 0.6 * w] : w < 0.55 ? ['tree_ipe_yellow', 0.65] : w < 0.6 ? ['tree_palm', 0.75] : null) : w < 0.02 ? ['tree_ipe_yellow', 0.7] : w < 0.05 ? ['tree_acacia', 0.7] : null; }]],
};

// ==================== Cartagena: a walled town on the Caribbean, a clock gate, a fortress on its hill, high-rises on a spit of sand ====================
const CTG_SHORE = [[-62, -106], [-52, -120], [-53, -142], [-66, -178], [-84, -232], [-60, -300], [40, -300], [84, -232], [82, -172], [74, -126], [72, -102], [92, -88], [120, -82], [146, -77], [141, -62], [128, -46], [127, -14], [113, 14], [104, 34], [118, 54], [150, 60], [200, 60], [250, 56], [300, 64], [322, 84], [300, 100], [240, 98], [190, 106], [172, 128], [204, 184], [300, 214], [460, 232], [460, 460], [-420, 460], [-420, 62], [-300, 66], [-220, 72], [-172, 66], [-152, 42], [-147, 12], [-151, -28], [-134, -42], [-110, -46], [-110, -76], [-86, -96]], ctgShore = ringAt(CTG_SHORE);
const CTG_WALL = [[-37, -98], [94, -56], [112, -14], [84, 24], [20, 36], [-60, 34], [-126, 12], [-137, -26], [-98, -36], [-96, -70]], ctgWall = ringAt(CTG_WALL), CTG_TIPS = [0, 1, 2, 6, 7, 9], CTG_GATE = [11, -82.6, 17.8], CTG_FORT = [-62, 92], CTG_IN = 2.0;
// The lanes run round inside the wall and cross between the blocks.
const CTG_RING = shrink(CTG_WALL, 7.2), ctgOn = (u, top) => { let v = top ? -1e9 : 1e9; CTG_RING.forEach((p, i) => { const q = CTG_RING[(i + 1) % CTG_RING.length]; if ((p[0] - u) * (q[0] - u) <= 0 && p[0] !== q[0]) v = (top ? max : min)(v, p[1] + (q[1] - p[1]) * (u - p[0]) / (q[0] - p[0])); }); return [u, v]; }, CTG_LOW = u => ctgOn(u, false), CTG_TOP = u => ctgOn(u, true);
const CTG_X = [[-84, -29], [-40, -28], [8, -27], [55, -20]], CTG_LANES = [[...CTG_RING, CTG_RING[0]], [CTG_RING[8], ...CTG_X, CTG_RING[2]], [CTG_X[0], CTG_TOP(-84)], [CTG_LOW(-40), CTG_X[1], CTG_TOP(-40)], [CTG_LOW(11), CTG_X[2], CTG_TOP(9)], [CTG_LOW(55), CTG_X[3], CTG_TOP(55)]];
const CTG_BLOCKS = [[CTG_RING[7], CTG_RING[8], CTG_X[0], CTG_TOP(-84), CTG_RING[6]], [CTG_RING[8], CTG_RING[9], CTG_LOW(-40), CTG_X[1], CTG_X[0]], [CTG_X[0], CTG_X[1], CTG_TOP(-40), CTG_RING[5], CTG_TOP(-84)], [CTG_LOW(-40), CTG_RING[0], CTG_LOW(11), CTG_X[2], CTG_X[1]], [CTG_X[1], CTG_X[2], CTG_TOP(9), CTG_TOP(-40)], [CTG_LOW(11), CTG_LOW(55), CTG_X[3], CTG_X[2]], [CTG_X[2], CTG_X[3], CTG_TOP(55), CTG_RING[4], CTG_TOP(9)], [CTG_LOW(55), CTG_RING[1], CTG_RING[2], CTG_X[3]], [CTG_X[3], CTG_RING[2], CTG_RING[3], CTG_TOP(55)]].map(P => shrink(P, 2.7));
const CTG_KINDS = [['ctg_house_a', 4.1, 4.4, 4.6], ['ctg_house_b', 5.1, 4.4, 4.6], ['ctg_house_c', 3.7, 4.4, 4.6], ['ctg_house_d', 4.6, 4.4, 4.6], ['ctg_house_e', 3.9, 4.4, 4.6]], CTG_TINTS = ['#f2b03c', '#4f9fc6', '#d96a4c', '#f6d27a', '#5fb09c', '#fff0d8', '#e58a5a', '#e9a0a0', '#3f86b5', '#f0c05a'];
function ctgLand(u, v, h) {
  const d = -ctgShore(u, v), w = ctgWall(u, v), hard = smooth(24, 8, w) * max(smooth(-30, -50, u), smooth(90, 104, u) * smooth(-50, -40, v)) * smooth(60, 40, v), far = smooth(170, 230, v);
  let q = mix(coast(d, 1.2 + 0.4 * noise(u / 30, v / 30, 61), 16, 14, 3.8), quay(d, 0.6, 3.8), hard); q = mix(q, max(1.2, h * (1 + 0.35 * smooth(210, 280, v))), far * smooth(0, 20, d)); if (w < 3) q = mix(CTG_IN, q, smooth(-1.5, 3, w));
  const e = max(0, Math.hypot((u - CTG_FORT[0]) / 82, (v - CTG_FORT[1]) / 62) - 0.62); if (d > 4 && w > 2) q = max(q, 12 * smooth(0.5, 0, e + 0.03 * noise(u / 12, v / 12, 62))); return q;
}
export const CARTAGENA = {
  id: 'cartagena', pic: 'sa-cartagena', name: 'Cartagena', at: [10.658, -74.96], bearing: 140, rim: [[0, 0, 220], [-120, 80, 150], [150, 80, 190], [0, -130, 130]], fade: 60, clear: [[0, 0, 170], [150, 60, 150]],
  top: ctgLand, bend: (u, v) => (Math.abs(u) < 190 && v < 340 && v > -60 ? [u - 240 * smooth(340, 230, v), v] : [u, v]),   // the Magdalena reaches the sea farther to the left
  fly: [{ name: 'Between the fortress and the walls', kind: 'between', way: [[-230, 30, 22], [-160, 50, 20], [-110, 47, 20], [-50, 45, 20], [10, 48, 18], [70, 52, 18], [130, 52, 16], [200, 58, 16], [280, 56, 18]], room: 9 }],
  look(u, v, o) {
    const w = ctgWall(u, v), d = -ctgShore(u, v); o.farm = 0; o.rock = 0; o.biome = 'meadow'; o.wild = 0; o.wood = 0; if (v > 184) { o.wood = 0.6; o.wild = 0.7; o.biome = 'forest'; o.col = [0.38, 0.56, 0.28]; o.c = 0.8; return; }
    if (w < 6) { o.col = [0.84, 0.75, 0.56]; o.c = 1; } else if (v < 26 || u > 98 || d < 26) { o.col = [0.97, 0.87, 0.60]; o.c = 1; o.biome = 'desert'; o.style = 'sand'; o.s = 1; } else { o.col = [0.45, 0.63, 0.27]; o.c = 1; }
  },
  instead: 330,
  things: [
    ['ctg_gate', ...CTG_GATE, { h: 0.7, sink: 0, room: 1, size: 1.35 }], ['ctg_cathedral', 30.5, 0.5, 6, { room: 1, size: 1.46 }], ['ctg_fort', ...CTG_FORT, 6, { h: 11.4, sink: 0.2, room: 1, size: 1.75 }],
    ...[[132, 80, 'ctg_tower_a'], [148, 76, 'ctg_tower_c'], [166, 84, 'ctg_tower_b'], [184, 78, 'ctg_tower_a'], [200, 84, 'ctg_tower_c'], [218, 78, 'ctg_tower_b'], [236, 80, 'ctg_tower_a'], [252, 76, 'ctg_tower_c'], [270, 80, 'ctg_tower_a']].map(([u, v, k], i) => [k, u, v, 12 * (i % 3) - 10, { size: 0.8, room: 1 }]),
  ],
  build({ set, r }) {
    const taken = [slab(30.5, -1.5, 27, 42, 6), slab(11, -72, 30, 26, 17.8)]; CTG_BLOCKS.forEach(P => pack(set, P, CTG_KINDS, { r, tints: CTG_TINTS, sizes: [1.12, 1.26], taken }));
    const n = CTG_WALL.length; for (let i = 0; i < n; i++) {
      const A = CTG_WALL[i], B = CTG_WALL[(i + 1) % n], l = Math.hypot(B[0] - A[0], B[1] - A[1]), x = (B[0] - A[0]) / l, y = (B[1] - A[1]) / l, turn = Math.atan2(y, x) / D, cut = k => (CTG_TIPS.includes(k % n) ? 8.4 : 0), parts = [];
      if (i === 0) { const g = (CTG_GATE[0] - A[0]) * x + (CTG_GATE[1] - A[1]) * y; parts.push([cut(0), g - 16.4], [g + 16.4, l - cut(1)]); } else parts.push([cut(i), l - cut(i + 1)]);
      for (const [a, b] of parts) { const m = max(1, Math.round((b - a) / 14)), w = (b - a) / m; for (let k = 0; k < m; k++) { const t = a + (k + 0.5) * w; set('ctg_wall', A[0] + x * t, A[1] + y * t, turn, { size: [w / 12 + 0.015, 1.55, 1.5], h: 0.7, sink: 0, room: 0.5 }); } }
      if (CTG_TIPS.includes(i)) { const Z = CTG_WALL[(i + n - 1) % n], p = Math.hypot(A[0] - Z[0], A[1] - Z[1]), nx = y + (A[1] - Z[1]) / p, ny = -x - (A[0] - Z[0]) / p, q = Math.hypot(nx, ny); set('ctg_bastion', A[0] + nx / q * 2, A[1] + ny / q * 2, face(nx, ny), { h: 0.7, sink: 0, size: [1.35, 1.5, 1.35], room: 0.5 }); }
    }
  },
  paving: () => [{ line: [[-4.8, -87.67], [26.8, -77.53]], wall: [9.3, 11.32], at: -3.95, wide: 7.9, color: '#e3ae4c', cap: '#cdb083' },   // the gate's roof: stone, over a yellow edge
    ...CTG_LANES.map((line, i) => ({ line, from: -2.3, to: 2.3, lift: 0.2 + 0.02 * i, color: '#c2ab84' })), { line: [[10, -88], [16, -104], [18, -124], [34, -148], [50, -176], [60, -214]], from: -8, to: 8, color: '#d8b78a', lift: 0.3 }, { ring: [[-18, -80], [8, -71.5], [36, -62.5], [39, -70], [14, -78.5], [-15, -87.5]], color: '#e2cfa6', lift: 0.3 }],
  trees: [[-20, -112], [-8, -116], [-30, -126], [-12, -136], [36, -100], [48, -108], [40, -118], [62, -92], [80, -80], [104, -72], [122, -74], [132, -72], [54, -130], [-38, -146], [116, -40], [118, -8], [110, 12], [102, 40], [66, -146], [4, -150], [-164, 78], [-180, 82], [-196, 84], [-214, 80], [-232, 82], [-250, 78], [140, 68], [158, 66], [176, 68], [194, 67], [210, 67], [228, 66], [246, 66], [262, 68], [282, 72], [300, 80]].map(([u, v], i) => ['tree_palm', u, v, 0.95 + 0.35 * ((i * 0.37) % 1)]),
  plant: [[2200, (u, v, h, rise, w) => { const d = -ctgShore(u, v), w0 = ctgWall(u, v); if (d < 16 || w0 < 9 || v < 28 || u > 104 && v < 200) return null; const e = Math.hypot((u - CTG_FORT[0]) / 82, (v - CTG_FORT[1]) / 62); if (e < 0.78) return null; return w < (v < 60 ? 0.4 : 0.55) ? (w < 0.3 ? ['tree_rainforest', 0.62] : ['tree_oak', 0.8]) : w > 0.94 ? ['tree_palm', 0.95] : null; }]],
};

// ==================== Montevideo: a granite promenade that curves along the water, the Palacio Salvo on its square, a harbour, a white fort on a hill over the bay ====================
const MVD_V = -26, mv = L => L.map(q => [q[0], q[1] + MVD_V, ...q.slice(2)]);   // drawn a little farther off than it stands
const MVD_SHORE = mv([[-98, 92], [-97, 40], [-95, 0], [-92, -16], [-132, -30], [-129, -40], [-88, -28], [-72, -42], [-48, -57], [-20, -66], [8, -62], [32, -54], [54, -58], [76, -67], [98, -82], [118, -98], [146, -113], [184, -128], [230, -138], [300, -148], [460, -170], [460, 460], [-70, 460], [-60, 330], [-70, 250], [-84, 190], [-96, 140]]), mvdShore = ringAt(MVD_SHORE), MVD_CERRO = [-172, 150], mvdLeft = ringAt([[-420, -200], [-262, -190], [-240, -120], [-226, -40], [-214, 20], [-218, 80], [-240, 140], [-250, 220], [-270, 300], [-420, 340]]);
function mvdLand(u, v, h) {
  const d = -mvdShore(u, v), hard = 1 - smooth(20, 30, u) * smooth(112, 102, u) * smooth(0, -40, v), flat = 1.9 + 0.8 * smooth(30, 120, d); let q = mix(coast(d, flat + 0.5 * noise(u / 50, v / 50, 71) * smooth(30, 60, d), 9, 7, 4.6), quay(d, flat, 4.6), hard);
  q = mix(q, max(q, h), smooth(40, 90, d) * smooth(130, 210, v)); const l = -mvdLeft(u, v); q = max(q, coast(l, max(1.5, h), 10, 14)); const e = Math.hypot((u - MVD_CERRO[0]) / 1.2, v - MVD_CERRO[1]) + 5 * noise(u / 22, v / 22, 72); if (e < 60) q = max(q, coast(56 - e, 1.5, 6, 8) + 19 * smooth(48, 10, e)); return q;
}
const MVD_R = mv([[-79, 64], [-79, 20], [-77, 2], [-69, -20], [-56, -36], [-38, -47], [-18, -53], [8, -49.5], [32, -40], [56, -44], [80, -53], [104, -69], [124, -84], [148, -99], [186, -114], [222, -122]]);   // the Rambla
// The low quarter in front: its blocks and, for the planner, the boxes it leaves to them.
const MVD_LOW = [[[[-54, -8], [-17, -12], [-14, 31], [-50, 32]], [-33.5, 11, 28, 34, -2]], [[[-57.5, -22], [-17.5, -32], [-17, -12], [-54, -8]], [-36, -18.5, 30, 8, -12]], [[[-17.5, -32], [32, -26], [30, -13], [-17, -12]], [7, -20.8, 38, 6, 4]], [[[-66, -25], [-56, -36], [-38, -47], [-18, -53], [-17.5, -32], [-57.5, -22]], [-38, -36, 30, 10, -20]], [[[-18, -53], [8, -49.5], [31, -40.5], [32, -26], [-17.5, -32]], [7, -39.5, 38, 10, 10]]].map(([P, h]) => [shrink(mv(P), 4.7), [h[0], h[1] + MVD_V, ...h.slice(2)]]);
const MVD_KINDS = [['sp_low_a', 4.4, 4.2, 5.1], ['city_sa_colonial', 6, 4.1, 4.3], ['lim_house_c', 4.3, 5.3, 5], ['sp_low_a', 4.4, 4.2, 5.1]], MVD_TINTS = ['#f0a07c', '#ffd98c', '#fff3dc', '#e88b6e', '#f5c79a', '#dfe6e2', '#f7b48a'];
export const MONTEVIDEO = {
  id: 'montevideo', pic: 'sa-montevideo', name: 'Montevideo', at: [-34.652, -55.009], bearing: 340, rim: [[20, 10, 220], [-130, 130, 130], [130, 0, 190]], fade: 60,
  top: mvdLand, bend: (u, v) => (u < -200 && u > -460 && v > 0 && v < 290 ? [u - 80 * smooth(-460, -380, u) * smooth(290, 190, v), v] : [u, v]),   // the Paraná's wide mouth stays off the hill
  fly: [{ name: 'Along the Rambla', kind: 'over', way: [[-170, -128, 22], [-95, -118, 16], [-20, -119, 15], [50, -124, 15], [110, -146, 15], [170, -172, 16], [240, -198, 18]], room: 12 }, { name: 'Round the Palacio Salvo', kind: 'round', way: Array.from({ length: 13 }, (_, i) => [8 + 78 * Math.cos((i * 20 - 60) * D), 24 + 78 * Math.sin((i * 20 - 60) * D), 46]), room: 12 }],
  look(u, v, o) { const d = -mvdShore(u, v); o.farm = 0; o.rock = 0; o.wood = 0; o.biome = 'meadow'; o.wild = d > 0 && u < 150 && v < 130 ? 0 : 0.5; o.col = d > 0 && u < 106 && u > -100 && v < 72 ? [0.76, 0.72, 0.64] : [0.45, 0.64, 0.28]; o.c = 0.9; },
  city: {
    at: [34, -4], size: 2, style: 'mvd', square: [8, 8 + MVD_V], monument: ['fountain', 0.8], door: [196, 66], roads: (u, v) => u > 160 && v > 40,
    streets: [
      ...lines('main', MVD_R), ...lines('major', ...[[[-82, 0], [-54, -8], [-17, -12], [30, -13], [68, -12], [108, -14], [150, -22], [195, -35]], [[-85, 32], [-50, 32], [-14, 31], [30, 31], [69, 31], [110, 30], [152, 26], [196, 18]], [[-87, 62], [-47, 74], [-12, 75], [30, 75], [70, 75], [110, 74], [155, 70]], [[-47, 114], [-10, 118], [30, 118], [70, 118], [112, 116]]].map(mv)),
      ...lines('major', ...[[[-18, -57], [-17, -12], [-14, 31], [-12, 75], [-10, 121]], [[31, -44], [30, -13], [30, 31], [30, 75], [30, 121]], [[67, -52], [68, -12], [69, 31], [70, 75], [70, 121]], [[106, -74], [108, -14], [110, 30], [110, 74], [110, 119]], [[148, -103], [150, -22], [152, 26], [152, 73]], [[190, -119], [192, -34], [194, 21]], [[-57, -39], [-54, -8], [-50, 32], [-47, 74], [-45, 117]]].map(mv)),
      ...lines('minor', ...[[[104, -42], [149, -58], [194, -72]], [[-58, -22], [-17.5, -32], [33, -26]]].map(mv)), door(mv([[110, 74], [152, 70], [176, 78], [196, 92]])),
    ],
    voids: [[8, 50 + MVD_V, 27, 25], [128, 6 + MVD_V, 13, 24], ...MVD_LOW.map(([, h]) => h)], keep: (u, v) => -mvdShore(u, v) > 13 && u > -58,
    zone: (u, v) => { v -= MVD_V; return u < 30 && v < 31 ? 'low' : u < 70 && v > 30 && v < 76 ? 'tower' : u > 28 && v < 20 && u < 112 ? 'deco' : u > 100 ? 'garden' : 'mix'; },
  },
  things: [
    ['mvd_salvo', 8, 48 + MVD_V, 0, { room: 1 }], ['church', 128, 6 + MVD_V, 0, { room: 1, size: 1.15 }], ['mvd_fort', ...MVD_CERRO, 10, { room: 2, size: 1.5 }], ['ship', -118, 10, 96, { h: 'water', sink: 0 }], ['ship', -112, -80, 14, { h: 'water', sink: 0, size: 0.8 }], ['boat_river', -150, 40, 60, { h: 'water', sink: 0, size: 0.6 }],
    ['crane_port', -93, -24, -90, { room: 0 }], ['crane_port', -93, 4, -90, { room: 0 }], ['crane_port', -93, 48, -90, { room: 0 }],
  ],
  build({ set, r }) { for (const [P] of MVD_LOW) pack(set, P, MVD_KINDS, { r, tints: MVD_TINTS, sizes: [0.78, 0.9], over: 1.4 }); for (const [u, v, a] of [[-114, -59.6, 14]]) set('containers', u, v, a, { room: 0, size: 0.8 }); for (const [u, v, a] of [[-66, 14, 0], [-66, 22.5, 0], [-66, 51, 0], [-66, 59.5, 0], [-88, 74, 90], [-89, 24, 90], [-89, -44, 90]]) set('containers', u, v, a, { room: 0, size: 0.9 }); },
  paving: () => {
    const all = MVD_SHORE.slice(6, 20), Q = all.slice(0, 6), Z = all.slice(9), w = [-5, 2.5], c = { color: '#a79f94', cap: '#d6cdbf' };
    return [{ line: Q, wall: w, at: -1.7, wide: 0.9, ...c }, { line: Z, wall: w, at: -1.7, wide: 0.9, ...c }, { line: Q, from: -0.9, to: 12.4, h: 2.2, color: '#dfc3ae' }, { line: Z, from: -0.9, to: 11, h: 2.2, color: '#dfc3ae' }, { line: MVD_R.slice(8, 13), from: -10, to: -3.6, color: '#dfc3ae', level: true, lift: 0.3 }, { line: MVD_R.slice(8, 12), wall: [-1.6, 2.6], at: -10, wide: 0.7, ...c },
      { line: Q, rail: 1, at: -1.2, h: 2.5, color: '#8b8378' }, { line: MVD_SHORE.slice(0, 7), wall: [-6, 2.15], at: -1.6, wide: 1, color: '#9d968c', cap: '#c9c2b6' }];
  },
  trees: [...along(MVD_R.slice(3), 13).map(([u, v, a], i) => ['tree_palm', u + Math.sin(a * D) * 5.2, v - Math.cos(a * D) * 5.2, 0.7 + 0.2 * ((i * 0.37) % 1)]), ...mv([[-6, -4], [4, -6], [16, -5], [23, 2], [-9, 8], [22, 14], [-8, 20], [2, 23], [14, 23], [24, 23]]).map(([u, v], i) => ['tree_palm', u, v, 0.85 + 0.2 * ((i * 0.61) % 1)])],
  plant: [[2600, (u, v, h, rise, w) => { const d = -mvdShore(u, v), e = Math.hypot(u - MVD_CERRO[0], v - MVD_CERRO[1]); if (e < 62) return e > 34 && w < 0.04 ? ['tree_oak', 0.5] : null; if (d > 16 && (u > 200 || v > 102) || -mvdLeft(u, v) > 14) return w < 0.6 ? ['tree_oak', 0.7 + 0.6 * w] : null; return null; }]],
};

// ==================== Córdoba: a strict chessboard in golden grassland, the domed cathedral by the arcaded cabildo, a stream between stone walls, the sierras behind ====================
const COR_T = 16 * D, cor = (x, y) => [-3 + x * Math.cos(COR_T) + y * Math.sin(COR_T), -46 + y * Math.cos(COR_T) - x * Math.sin(COR_T)], corXY = (u, v) => [(u + 3) * Math.cos(COR_T) - (v + 46) * Math.sin(COR_T), (u + 3) * Math.sin(COR_T) + (v + 46) * Math.cos(COR_T)];
const COR_STREAM = [[...cor(1, -25), 6, 4.5], [...cor(4, -44), 6.5, 4.45], [...cor(6, -62), 6.5, 4.4], [...cor(7, -84), 7, 4.35], [...cor(9, -104), 7.5, 4.2], [8, -160, 8, 3.8], [36, -176, 9, 3.2], [70, -184, 10, 2.6], [104, -198, 11, 2.0]], corStream = lineAt(COR_STREAM);
const COR_HILLS = [[-70, 222, 96, 34], [40, 228, 116, 46], [130, 210, 96, 38], [-150, 196, 84, 28], [196, 150, 84, 30], [-10, 184, 70, 18], [90, 172, 60, 18]];
function corLand(u, v, h) { const r = Math.hypot(u, v + 40), g = 6 + 0.5 * noise(u / 60, v / 60, 81), out = smooth(128, 190, r); let q = mix(g, max(min(h, 10), 4.5) + 2 * noise(u / 50, v / 50, 82) * smooth(120, 200, v), out), s = 0; for (const [a, b, w, H] of COR_HILLS) { const e = Math.hypot(u - a, v - b) / w; if (e < 1) s = max(s, H * (1 - e * e) ** 1.2 * (1.12 - 0.62 * Math.abs(noise(u / 30 + v / 90, v / 46, 83)) + 0.10 * noise(u / 13, v / 13, 84))); } return max(q, 6 + s) + 0.2 * min(q - 5, s); }
export const CORDOBA = {
  id: 'cordoba', pic: 'sa-cordoba', name: 'Córdoba', at: [-31.187, -63.497], bearing: 270, rim: [[0, 0, 215], [120, 40, 130], [30, 100, 200]], fade: 60, clear: [[0, 0, 225], [30, 100, 200]],
  top: corLand, water: 'black',
  lakes: [{ n: 'La Cañada', level: 4.4, ring: [...beside(COR_STREAM.slice(0, 7), 4.8), ...beside(COR_STREAM.slice(0, 7), -4.8).reverse()] }],
  fly: [{ name: 'Between the dome and the spire', kind: 'between', way: [[20, -210, 34], [18, -150, 28], [16, -90, 27], [18, -40, 27], [28, 10, 27], [44, 60, 27], [62, 120, 30]], room: 10 }],
  look(u, v, o) { const [x, y] = corXY(u, v), r = max(Math.abs(x), Math.abs(y)); o.farm = 0; o.wood = 0; o.biome = 'steppe'; o.wild = 0.12; o.rock = v > 160 ? 0.45 : 0; o.tone = 0; o.snow = 400; o.floor = 10; if (r > 96) { o.style = 'gold'; o.s = 0.9; o.col = [0.86, 0.70, 0.36]; o.c = 1; } else { o.col = [0.70, 0.68, 0.36]; o.c = 0.9; } },
  city: {
    at: [0, -44], size: 1.9, style: 'cor', square: cor(0, 0), monument: ['fountain', 0.6], door: cor(148, 20), roads: (u, v) => corXY(u, v)[0] > 100 && v > -70,
    streets: [...[-100, -60, -20, 20, 60, 100].map(x => ({ cls: x === 60 ? 'main' : 'major', p: [-103, -60, -20, 20, 60, 103].map(y => cor(x, y)) })), ...[-20, 20, 60, 100].map(y => ({ cls: y === -20 ? 'main' : 'major', p: [-103, -60, -20, 20, 60, 103].map(x => cor(x, y)) })), ...[-100, -60].flatMap(y => [{ cls: 'major', p: [-103, -60, -17].map(x => cor(x, y)) }, { cls: 'major', p: [17, 60, 103].map(x => cor(x, y)) }]), door([cor(60, 20), cor(100, 20), cor(148, 20)])],
    voids: [[...cor(-40, 0), 33, 33, -16], [...cor(0, 32.4), 38, 17, -16], [...cor(81, -3), 24, 33, -16]], keep: (u, v) => corStream(u, v) > 5.5,
    zone: (u, v) => { const [x, y] = corXY(u, v), a = max(Math.abs(x), Math.abs(y)); return a > 98 ? 'edge' : y > -20 && a < 62 ? (y > 20 && x > 20 ? 'mix' : 'old') : y < -60 && x < -20 || x > 60 && y < -60 ? 'old' : a > 60 && y < 20 ? 'edge' : 'mix'; },
  },
  things: [['cor_cathedral', ...cor(-38.6, 0), face(Math.cos(COR_T), -Math.sin(COR_T)), { room: 1, size: 1.08 }], ['cor_cabildo', ...cor(0, 31.6), -16, { room: 1, size: 0.98 }], ['cor_capuchin', ...cor(82, -1), -16, { room: 1, size: 1.12 }]],
  paths: [{ p: [cor(-20, -60), cor(-6, -60), cor(12, -60), cor(20, -60)], w: 6.5, kind: 'road' }, { p: [cor(-20, -100), cor(-6, -100), cor(14, -100), cor(20, -100)], w: 6.5, kind: 'road' }, { p: [cor(100, -60), [118, -112], [142, -96], cor(148, 20)], w: 4.5, kind: 'dirt' }, { p: [cor(-100, 20), [-124, 10], [-132, 50], cor(-60, 100)], w: 4.5, kind: 'dirt' }],
  paving: () => { const L = xy(curve(COR_STREAM.slice(0, 6))); return [...[[-3.7, 3.7, '#2f626e'], [-2.4, -1.5, '#3f7c86'], [0.5, 1.7, '#468790']].map(([from, to, color], i) => ({ line: L, from, to, h: 4.5 + 0.03 * i, color, free: false })), ...[-1, 1].flatMap(s => [{ line: L, wall: [3.4, 6.7], at: s * 3.9 - 0.35, wide: 0.7, color: '#a89a80', cap: '#cbbd9f' }, { line: L, from: s < 0 ? -9.8 : 4, to: s < 0 ? -4 : 9.8, h: 6.62, color: '#cfc6b4', free: false }])]; },   // the canal's water is a ribbon, too: between walls this narrow, the lake's pale rim would fill it
  trees: [...[-1, 1].flatMap(s => along(xy(COR_STREAM.slice(0, 6)), 10).map(([u, v, t], i) => ['tree_oak', u + s * 6.8 * Math.cos((t + 90) * D), v + s * 6.8 * Math.sin((t + 90) * D), 0.42 + 0.12 * ((i * 0.61) % 1)])), ...[[-11, -12], [-3, -13], [8, -12], [13, -9], [-13, -3], [13, 1], [-12, 8], [12, 9], [-5, 12], [5, 12], [-6, -4], [7, 4]].map(([x, y], i) => ['tree_oak', ...cor(x, y), 0.55 + 0.2 * ((i * 0.61) % 1)])],
  plant: [[650, (u, v, h, rise, w) => { const [x, y] = corXY(u, v), r = max(Math.abs(x), Math.abs(y)); if (r < 106 || corStream(u, v) < 6 || rise > 0.5) return null; const n = noise(u / 34, v / 34, 85); return n > 0.3 ? (w < 0.3 ? ['tree_oak', 0.6 + w] : null) : w < 0.08 ? ['tree_acacia', 0.6] : w < 0.11 ? ['tree_cypress', 0.6] : w > 0.7 ? 'tree_tuft' : null; }]],
};

// ==================== Manaus: a pink opera house in the forest, a harbour with white river boats, houses on stilts, a long bridge over black water ====================
const MAO_WATER = 0.9, MAO_RING = [[-340, -44], [-260, -40], [-200, -54], [-150, -52], [-122, -50], [-107, -30], [-101, 0], [-112, 28], [-134, 58], [-162, 92], [-152, 104], [-128, 82], [-104, 50], [-85, 20], [-68, -4], [-54, -26], [-42, -46], [-26, -64], [-10, -76], [6, -82], [22, -85], [52, -90], [84, -90], [110, -96], [140, -104], [200, -110], [250, -104], [286, -92], [302, -106], [290, -134], [260, -164], [200, -186], [120, -190], [60, -172], [10, -150], [-50, -146], [-100, -160], [-150, -168], [-220, -164], [-340, -150]], maoRing = ringAt(curve(MAO_RING, 5, true));
const MAO_B = [-82, -76, 50], maoEnd = s => [MAO_B[0] + s * Math.cos(MAO_B[2] * D), MAO_B[1] + s * Math.sin(MAO_B[2] * D)], MAO_RAMP = [[...maoEnd(84), 11.9], [...maoEnd(94), 11.5], [-10, 4, 9.6], [6, 14, 7.2], [26, 20, 5]], maoRampC = curve(MAO_RAMP), maoRamp = lineAt(maoRampC.map(q => [q[0], q[1], 3.8]));
function maoLand(u, v, h) {
  const d = maoRing(u, v), r = Math.hypot(u - 60, v + 10), out = smooth(160, 235, r); let q = mix(5 + 0.6 * noise(u / 50, v / 50, 91) * smooth(20, 50, d), max(3, h), out); q = mix(MAO_WATER + 1, q, smooth(2, 16, d)); if (u > -20 && u < 100 && v > -100 && d < 14) q = mix(q, 3.4, smooth(0, 1, d) * smooth(-20, -10, u) * smooth(100, 90, u) * smooth(14, 6, d));
  const [a, b] = maoEnd(-92), e = Math.hypot(u - a, v - b); if (d > 0) q = max(q, 12 * smooth(38, 5, e)); const f = maoRamp(u, v); if (f < 14 && d > 0) { const i = maoRamp.i, l = maoRampC[i][2] + (maoRampC[i + 1][2] - maoRampC[i][2]) * maoRamp.k; q = mix(l, q, smooth(0, 12, f)); } return q;
}
// The Amazon passes in front of the town; the Madeira ends on it from the south, the Rio Negro where the two meet at the bridge.
const MAO_LINE = curve([[-201, -112], [-165, -116], [-120, -122], [-60, -128], [0, -129], [60, -131], [120, -134], [180, -137], [225, -132], [262, -112], [293, -70], [333, -20], [375, 40]], 6), maoAt = u => { const i = MAO_LINE.findIndex(q => q[0] >= u), a = MAO_LINE[i - 1], c = MAO_LINE[i]; return a[1] + (c[1] - a[1]) * (u - a[0]) / (c[0] - a[0]); };
function maoBend(u, v, n) {
  if (n === 'the Amazon River') { if (u < -201 || u > 374 || v < -120 || v > 80) return [u, v]; const x = u - 86 * (u < 16 ? (u + 201) / 217 : max(0, 262 - u) / 246); return [x, maoAt(max(-200.9, x))]; }   // its point at 16, where the Negro joins, moves to the bridge
  if (n === 'the Madeira River') return u > 80 && u < 230 && v > -240 && v < -60 ? [u - 20 * smooth(118, 205, u), min(v, maoAt(u - 20 * smooth(118, 205, u)) - 60 * smooth(205, 100, u))] : [u, v];
  if (n === 'the Rio Negro' && u > -240 && u < 30 && v < 200) return v > -10 ? [u + 20 * smooth(160, 100, v) * smooth(0, 40, v), v] : [mix(-89, -70, smooth(-89, 10, u)), mix(-3, maoAt(-70), smooth(-89, 10, u))];
  return [u, v];
}
export const MANAUS = {
  id: 'manaus', pic: 'sa-manaus', name: 'Manaus', at: [-2.9, -60.0], bearing: 0, rim: [[0, -20, 220], [-120, -40, 150], [150, -40, 170]], fade: 60,
  top: maoLand, water: 'coffee',
  lakes: [{ n: 'the Rio Negro', level: MAO_WATER, ring: MAO_RING }],
  bend: maoBend,
  fly: [{ name: 'Along the harbour and up the creek', kind: 'over', way: [[230, -140, 18], [140, -128, 17], [60, -120, 18], [0, -96, 24], [-44, -44, 36], [-84, 12, 28], [-122, 58, 24], [-160, 104, 24]], room: 10 }],
  look(u, v, o) { const r = Math.hypot(u - 60, v + 5), left = maoRing(u, v) > 0 && u < -44 - 0.5 * v; o.farm = 0; o.rock = 0; o.biome = 'rain'; o.wood = r < 135 && !left ? 0 : 0.95; o.wild = r < 134 && v > -110 && !left ? 0 : 0.6; o.col = [0.40, 0.57, 0.24]; o.c = 0.8; if (maoRing(u, v) < 9 && left) { o.style = 'redearth'; o.s = 0.6; } },
  city: {
    at: [72, -8], size: 2, style: 'mao', square: [78, -64], monument: ['lamp', 1], door: [128, 122], roads: (u, v) => v > 96 && u > 30,
    streets: [
      { p: [[-27, -11], [-18, -2], [-4, 9], [10, 16], [26, 20]], cls: 'main', open: true }, ...lines('main', [[-10, -14], [-14, -45], [12, -56], [44, -59], [52, -83], [104, -84], [142, -90], [188, -98]]), ...lines('major', [[44, -59], [48, -45], [104, -45], [148, -46], [188, -51]], [[-13, -15], [27, -12]], [[23, 20], [60, 20], [100, 16], [146, 12], [188, 6]], [[-31, 54], [0, 57], [26, 58], [60, 60], [98, 58], [142, 52], [186, 46]], [[23, 94], [60, 96], [99, 94], [140, 88]]),
      ...lines('major', [[-10, -14], [-4, 9], [-2, 26], [0, 60]], [[26, -60], [24, -12], [26, 20], [26, 58], [26, 97]], [[60, 17], [60, 60], [60, 99]], [[104, -87], [104, -45], [100, 16], [98, 58], [96, 97]], [[148, -94], [148, -46], [146, 12], [142, 52], [137, 91]], [[184, -100], [184, -51], [184, 3], [183, 49]], [[1, 27], [-28, 32], [-28, 57]]), door([[96, 92], [100, 104], [128, 122]]),
    ],
    voids: [[54, -13, 38, 50, 0], [18, -71, 33, 19], [13, 38, 14, 20]], keep: (u, v) => maoRing(u, v) > 8 && maoRamp(u, v) > 3.4 && !(v < -61 && u > -10 && u < 48), zone: (u, v) => (u < 45 && v < 22 && u > -20 ? 'high' : v > 60 || u > 186 ? 'edge' : 'res'),
  },
  things: [
    ['mao_opera', 54, -13, 0, { room: 1, h: 5.4, sink: 0.4, size: 1.38 }], ['mao_market', 18, -71.5, -4, { room: 1, size: 1.06 }], ['mao_bridge', ...MAO_B, { h: MAO_WATER, sink: 0, room: 0 }], ['pier', 26, -106, 0, { h: 'water', sink: 0.4, room: 0 }], ['boat_river', 8, -100, 8, { h: 'water', sink: 0 }], ['boat_river', -2, -110, 184, { h: 'water', sink: 0 }], ['boat_river', 48, -103, 172, { h: 'water', sink: 0 }], ['church', 13, 38, 0, { room: 1 }],
  ],
  build({ set, r }) {
    const T = ['#7fc4b4', '#e0b45a', '#c9705a', '#8fb6cf', '#a9bf74', '#d99a7a', '#efe3c8'], K = ['palafito_a', 'palafito_b', 'palafito_c', 'palafito_d'], put = (u, v, a, k) => set(K[k % 4], u, v, a, { h: MAO_WATER + 0.3, sink: 0, size: 0.95, room: 1, tint: T[(k * 3) % 7] }); let k = 0;
    for (const [u, v, a] of along([[-40, -56], [-27, -68], [-12, -79]], 8.4)) put(u, v, a, k++); for (const [u, v, a] of along([[92, -95], [112, -100], [142, -108], [196, -115]], 8.6)) put(u, v, a, k++); for (const [u, v, a] of along([[-72, 4], [-88, 26], [-106, 50]].reverse(), 9)) put(u, v, a, k++); for (const [u, v, a] of along([[-44, -70], [-26, -86]], 8.6)) put(u, v, a, k++);
    for (const [u, v, a] of [[-52, -62, 20], [-34, -84, 60], [-66, -40, 120], [100, -108, 80], [118, -114, 20], [150, -120, 160], [-84, 0, 70]]) set('canoe', u, v, a, { h: 'water', sink: 0, room: 0, size: 1.2 });
  },
  paving: () => { const A = xy(MAO_RING.slice(18, 23)); return [{ line: A, wall: [-1, 3.8], at: -1.4, wide: 0.8, color: '#b5ab98', cap: '#d8cfbc' }, { line: A, from: -0.7, to: 6.5, h: 3.62, color: '#ddd2bd' }, { ring: rect(56, -79.6, 100, -49), color: '#f0ebdf', lift: 0.5 }, { waves: [78, -64, 42, 29, 0], color: '#55565c', step: 3.4, lift: 0.62 }]; },
  paths: [{ p: [maoEnd(-84), maoEnd(-98), [-160, -176], [-172, -222]], w: 6.5, kind: 'road' }],
  trees: [...along([[58, -78], [58, -51]], 6).map(([u, v]) => ['tree_oak', u, v, 0.55]), ...along([[98.4, -78], [98.4, -51]], 6).map(([u, v]) => ['tree_oak', u, v, 0.55]), ...along([[58, -49.6], [98, -49.6]], 7).map(([u, v]) => ['tree_palm', u, v, 0.7]), ['tree_kapok', -150, 0, 0.8], ['tree_kapok', -60, 90, 0.7], ['tree_kapok', 170, 90, 0.7], ['tree_kapok', 60, 140, 0.75]],
  plant: [[1200, (u, v, h, rise, w) => { const d = maoRing(u, v), r = Math.hypot(u - 60, v + 5), left = u < -44 - 0.5 * v; if (d < 4 || maoRamp(u, v) < 7) return null; const [a, b] = maoEnd(-96), e = Math.hypot(u - a, v - b); if (e < 9) return null; if (v < -130 && Math.abs(u) < 60) return w < 0.4 ? ['tree_oak', 0.55] : w < 0.5 ? ['tree_palm', 0.75] : null; if (left && r < 230) return w < 0.42 ? ['tree_rainforest', 0.7 + 0.4 * w] : w < 0.62 ? ['tree_jungle', 0.8] : w < 0.7 ? ['tree_palm', 0.9] : null; return null; }]],
};

export default [SALVADOR, SANTIAGO, LIMA, BRASILIA, CARTAGENA, MONTEVIDEO, CORDOBA, MANAUS];
