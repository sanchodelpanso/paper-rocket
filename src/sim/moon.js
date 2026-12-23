// The Moon's ground: plains, highlands and craters, as one height field in the Moon's own axes (x toward the Earth,
// y north, z = x × y). Physics and drawing both read moonHeight, like heightDir for the Earth.
import { MOON, moonFrame, moonPos, moonSpace } from './celestial.js';
import { cross, dot, len, mul, sub, unit } from './vec.js';

export const RM = MOON.radius, D2R = Math.PI / 180;
export const moonDir = (lat, lon) => { const a = lat * D2R, b = lon * D2R; return [Math.cos(a) * Math.cos(b), Math.sin(a), -Math.cos(a) * Math.sin(b)]; };   // longitude 0 faces the Earth, east positive
export const moonLatLon = d => [Math.asin(Math.max(-1, Math.min(1, d[1]))) / D2R, Math.atan2(-d[2], d[0]) / D2R];
// The Moon's axes in the space frame at time t, its place and how it moves. It always shows the Earth the same face.
export function moonState(t) {
  const p = [0, 0, 0], v = [0, 0, 0]; moonSpace(t, p, v); const h = cross(p, v), n = unit(h), x = unit(mul(p, -1)), z = cross(x, n);
  return { p, v, x, y: n, z, w: mul(n, len(h) / dot(p, p)) };
}
export const toMoon = (M, q) => [dot(q, M.x), dot(q, M.y), dot(q, M.z)];   // space vector → Moon axes
export const ofMoon = (M, d) => [M.x[0] * d[0] + M.y[0] * d[1] + M.z[0] * d[2], M.x[1] * d[0] + M.y[1] * d[1] + M.z[1] * d[2], M.x[2] * d[0] + M.y[2] * d[1] + M.z[2] * d[2]];

// Real craters with a story. The first three are on the far side; people first saw them in pictures from a probe in 1959.
export const PLACES = [
  { id: 'tsiolkovsky', name: 'Tsiolkovsky', lat: -20, lon: 129, r: 150, dark: 0.75, peak: 0.5, text: 'A schoolteacher who worked out, in 1903, that rockets could leave the Earth.' },
  { id: 'verne', name: 'Jules Verne', lat: -35, lon: 147, r: 120, dark: 0.45, peak: 0.35, text: 'He sent people to the Moon in a novel, a hundred years before it happened.' },
  { id: 'korolev', name: 'Korolev', lat: -4, lon: -157, r: 190, dark: 0, peak: 0, text: 'The engineer whose rockets carried the first satellite and the first person into space.' },
  { id: 'tycho', name: 'Tycho', lat: -43, lon: -11, r: 95, dark: 0, peak: 0.55, rays: 1, text: 'One of the youngest big craters: its bright rays cross half the Moon.' },
  { id: 'copernicus', name: 'Copernicus', lat: 10, lon: -20, r: 100, dark: 0, peak: 0.4, rays: 0.6, text: 'Terraced walls and a mountain in the middle.' },
];
export const SITE = { name: 'Sea of Tranquility', lat: 4, lon: 23, r: 52, ring: 26, inner: 9 };   // the landing ring, on a dark plain
// The dark plains ("seas") of the near side: old lava. [lat, lon, radius in degrees]
export const MARIA = [[33, -16, 19], [28, 17, 13], [8, 31, 15], [17, 59, 8], [-3, 51, 12], [-15, 34, 8], [-21, -15, 13], [-24, -39, 8], [8, -45, 20], [22, -52, 18], [-10, -28, 11], [55, 0, 12], [14, 4, 6], [27, 148, 6]];

const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const r = rng(77), WAVES = [[2.1, 5], [4.3, 4], [9, 2.4], [19, 1.2], [41, 0.55], [90, 0.22]].flatMap(([k, a], o) => Array.from({ length: 5 }, () => { const z = r() * 2 - 1, p = r() * 6.283, s = Math.sqrt(1 - z * z), f = k * (0.75 + r() * 0.5); return [Math.cos(p) * s * f, z * f, Math.sin(p) * s * f, r() * 6.283, a / 2.2, o]; }));
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const maria = MARIA.map(([la, lo, w]) => ({ d: moonDir(la, lo), w: w * D2R }));
const site = moonDir(SITE.lat, SITE.lon);
// How much of a dark plain: 1 inside, 0 in the bright highlands.
export function mare(d) {
  const wob = 0.028 * Math.sin(d[0] * 17 + d[1] * 11 + 1) + 0.022 * Math.sin(d[2] * 23 - d[0] * 13 + 4) + 0.012 * Math.sin(d[1] * 47 + d[2] * 31); let m = 0;
  for (const s of maria) { const c = dot(d, s.d); if (c > 0.85) m = Math.max(m, 1 - smooth(s.w - 0.05, s.w + 0.035, Math.acos(Math.min(1, c)) + wob)); } return m;
}
// Craters, in cells so that only the near ones are looked at.
const CELL = 0.16, cells = new Map(), key = (i, j, k) => (i + 20) * 1600 + (j + 20) * 40 + k + 20;
const CRATERS = (() => {
  const list = PLACES.map(p => ({ d: moonDir(p.lat, p.lon), r: p.r, deep: 0.13, peak: p.peak, named: true })), q = rng(4242);
  for (let i = 0; i < 900; i++) {
    const z = q() * 2 - 1, a = q() * 6.283, s = Math.sqrt(1 - z * z), d = [Math.cos(a) * s, z, Math.sin(a) * s], R = 7 * Math.pow(q(), -0.62); if (R > 130) continue;
    if (mare(d) > 0.5 && R > 26 && q() < 0.75) continue; if (Math.acos(Math.min(1, dot(d, site))) * RM < R * 1.5 + SITE.r + 14) continue;
    if (list.some(c => c.named && Math.acos(Math.min(1, dot(d, c.d))) * RM < c.r * 1.1 && R > 20)) continue; list.push({ d, r: R, deep: 0.2 - 0.05 * Math.min(1, R / 90), peak: R > 55 ? 0.35 : 0 });
  }
  for (const c of list) { c.cos = Math.cos(Math.min(1.5, c.r * 1.7 / RM)); const w = c.r * 1.7 / RM; for (let i = Math.floor((c.d[0] - w) / CELL); i <= Math.floor((c.d[0] + w) / CELL); i++) for (let j = Math.floor((c.d[1] - w) / CELL); j <= Math.floor((c.d[1] + w) / CELL); j++) for (let k = Math.floor((c.d[2] - w) / CELL); k <= Math.floor((c.d[2] + w) / CELL); k++) { const h = key(i, j, k); if (!cells.has(h)) cells.set(h, []); cells.get(h).push(c); } }
  return list;
})();
export const craterCount = CRATERS.length;
// Height above the 1600 m sphere, in metres, at a unit direction in the Moon's axes. coarse: skip what a far view can't show.
export function moonHeight(d, coarse = 0) {
  const m = mare(d), flat = 1 - 0.8 * m; let h = 0; for (const w of WAVES) if (!(coarse && w[5] > 5 - coarse)) h += Math.sin(d[0] * w[0] + d[1] * w[1] + d[2] * w[2] + w[3]) * w[4];
  h = h * flat + 6 * (1 - m); const near = cells.get(key(Math.floor(d[0] / CELL), Math.floor(d[1] / CELL), Math.floor(d[2] / CELL)));
  if (near) for (const c of near) {
    const cs = d[0] * c.d[0] + d[1] * c.d[1] + d[2] * c.d[2]; if (cs < c.cos || (coarse && c.r < 12 * coarse)) continue;
    const x = Math.acos(Math.min(1, cs)) * RM / c.r, D = c.r * c.deep; let y;   // a bowl with a flat floor, a raised rim and a blanket of thrown-out rock
    if (x < 1) { const b = x * x; y = -D * (1 - smooth(0.42, 1.02, x)) + D * 0.3 * b * b; if (c.peak && x < 0.24) y += D * c.peak * (1 - smooth(0, 0.24, x)); } else y = D * 0.3 * Math.pow(Math.max(0, 1 - (x - 1) / 0.7), 2.4);
    h += y;
  }
  const s = Math.acos(Math.min(1, dot(d, site))) * RM; if (s < SITE.r * 2) h += (-2 - h) * (1 - smooth(SITE.r * 0.8, SITE.r * 2, s));   // the landing plain is level
  return h;
}
// Height and slope under a place given in Moon axes (metres from the Moon's centre).
export function moonGround(q) { const d = unit(q); return { d, h: moonHeight(d), alt: len(q) - RM - moonHeight(d) }; }

// ---------- For drawing and exploring ----------
// The Moon in the game world (which turns with the Earth) at time t: its centre and its axes.
export function moonInWorld(t) { const f = moonFrame(t); return { p: moonPos(t), x: f.toEarth, y: f.north, z: f.side.map(v => -v) }; }

// What people call the dark plains, in the order of MARIA.
const SEAS = ['the Sea of Rains', 'the Sea of Serenity', 'the Sea of Tranquility', 'the Sea of Crises', 'the Sea of Fertility', 'the Sea of Nectar', 'the Sea of Clouds', 'the Sea of Moisture', 'the Ocean of Storms', 'the Ocean of Storms', 'the Sea of Islands', 'the Sea of Cold', 'the Sea of Vapours', 'the Moscow Sea'];
// Where you are on the Moon: a named crater, a sea, or the highlands.
export function moonPlace(d) {
  for (const p of PLACES) if (Math.acos(Math.min(1, dot(d, moonDir(p.lat, p.lon)))) * RM < p.r * 1.15) return { name: `the crater ${p.name}`, kind: 'crater' };
  if (mare(d) > 0.5) { let best = 0, by = 9; maria.forEach((s, i) => { const a = Math.acos(Math.min(1, dot(d, s.d))) / s.w; if (a < by) { by = a; best = i; } }); return { name: SEAS[best], kind: 'old lava plain' }; }
  return { name: 'the highlands', kind: 'old, bright rock' };
}

// How bright the ground is (0..1): dark plains, bright highlands, pale crater rims, dark bowls, and the rays of the young craters.
const RAYS = PLACES.filter(p => p.rays).map((p, i) => { const n = moonDir(p.lat, p.lon), e = unit(cross([0, 1, 0], n)); return { ...p, n, e, f: cross(n, e), s: i * 2.3 }; });
const DARK = PLACES.filter(p => p.dark).map(p => ({ ...p, n: moonDir(p.lat, p.lon) }));
export function moonTone(d, least = 0) {   // least: leave out craters smaller than this (m), which a coarse map can't hold
  const m = mare(d); let a = 0.66 - 0.25 * m + 0.022 * Math.sin(d[0] * 31 + d[1] * 19 + 2) * Math.sin(d[2] * 27 - d[1] * 23) + 0.014 * Math.sin(d[0] * 83 + 1) * Math.sin(d[1] * 71 + d[2] * 67);
  const near = cells.get(key(Math.floor(d[0] / CELL), Math.floor(d[1] / CELL), Math.floor(d[2] / CELL)));
  if (near) for (const c of near) { const cs = dot(d, c.d); if (cs < c.cos || c.r < least) continue; const x = Math.acos(Math.min(1, cs)) * RM / c.r; a += x < 0.8 ? -0.05 : x < 1.02 ? -0.05 + 0.13 * smooth(0.8, 1.02, x) : 0.08 * (1 - smooth(1.02, 1.55, x)); }
  for (const c of DARK) { const x = Math.acos(Math.min(1, dot(d, c.n))) * RM / c.r; if (x < 0.8) a -= 0.26 * c.dark * (1 - smooth(0.45, 0.75, x)); }
  for (const c of RAYS) { const x = Math.acos(Math.min(1, dot(d, c.n))) * RM / c.r; if (x > 13) continue; const z = Math.atan2(dot(d, c.f), dot(d, c.e)), s = Math.pow(Math.abs(Math.sin(z * 4.5 + c.s) * Math.sin(z * 7 + c.s * 2.1 + 0.6)), 2.2); a += c.rays * (0.17 * s * (1 - smooth(2, 13, x)) * smooth(0.9, 1.5, x) + 0.12 * (1 - smooth(0.9, 2.1, x))); }
  return Math.max(0.16, Math.min(0.92, a));
}
