// The ice at both ends of the Earth. Pure maths, no three.js (also runs in Node).
// South: Antarctica's ice sheet, thin at its edge and rising like a flattened drop of honey toward the middle, and the ice
// shelves, flat tongues of it that float on the sea (the coast map counts them as land: tools/earth.mjs fills SHELVES in).
// North: the sea ice that closes the Arctic Ocean round the pole, a white plate a metre above the water with a ragged edge.
import { PER_DEG } from './size.js';
import { smooth, clamp, noise } from './ridges.js';

const D2R = Math.PI / 180, M = PER_DEG;

// The coast maps round the poles in assets/earth.json: squares of n cells, cell metres each, with the pole in the middle.
export const POLAR = { n: 560, cell: 24 };
// Signed metres to the coast in one of them (+ land). A: its bytes, up: +1 for the north, -1 for the south.
export function polarCoast(A, up, lat, lon) {
  const r = (90 - up * lat) * M, a = lon * D2R, { n, cell } = POLAR, fx = clamp(r * Math.sin(a) / cell + n / 2 - 0.5, 0, n - 1.001), fy = clamp(r * Math.cos(a) / cell + n / 2 - 0.5, 0, n - 1.001);
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * n + i;
  return ((A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + n] * (1 - u) + A[k + n + 1] * u) * v - 128) * 4;
}

// The floating ice shelves, as rings of [lat, lon] (longitudes may run past 180).
export const SHELVES = {
  'the Ross Ice Shelf': [[-77.9, 166], [-77.5, 169.5], [-77.7, 173], [-78.1, 178], [-78.4, 184], [-78.6, 190], [-78.5, 196], [-78, 201], [-79, 207], [-80.6, 210], [-82.6, 206], [-84, 201], [-85, 190], [-85, 175], [-83.8, 165], [-81.2, 160], [-79, 160], [-78.3, 163]],
  'the Ronne Ice Shelf': [[-74.8, -62.5], [-75.4, -59.5], [-76.3, -55.5], [-77.1, -50.5], [-77.8, -46], [-78.3, -42], [-78.2, -38], [-77.8, -35], [-79, -32.5], [-80.6, -32], [-82, -38], [-83, -48], [-83.5, -60], [-83, -72], [-81, -81], [-79, -79], [-77, -77], [-75.6, -70]],
  'the Larsen Ice Shelf': [[-66, -62], [-67, -60.6], [-68.2, -60.6], [-69.4, -61.4], [-69.4, -64.6], [-67.6, -66], [-66, -64.4]],
  'the Amery Ice Shelf': [[-68.8, 69.4], [-68.5, 72], [-69.3, 74.4], [-71, 73.4], [-72.6, 70.6], [-73.5, 68], [-73, 66], [-71, 67.6]],
  'the Shackleton Ice Shelf': [[-66.4, 95], [-65.3, 97], [-65.1, 101], [-65.8, 104], [-66.8, 101]],
  'George VI Sound': [[-69.6, -69.6], [-70.5, -67.4], [-72.2, -66.8], [-73.5, -70], [-73.7, -74], [-72.8, -72.4], [-71.8, -69.6], [-70.6, -69.8]],
};
const inside = (ring, lat, lon) => {   // even-odd rule on the polar map
  let odd = false; const q = ring._xy ||= ring.map(([a, b]) => polar(a, b)), [x, y] = polar(lat, lon);
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) odd = !odd;
  return odd;
};
const polar = (lat, lon) => { const r = (90 + lat) * M, a = lon * D2R; return [r * Math.sin(a), r * Math.cos(a)]; };   // metres from the South Pole, y toward Greenwich

// A map round the South Pole, 36 m a cell: how far inland the ice stands on ground (m from where it starts to float or meets
// the sea), and how much a place is shelf.
const N = 376, CELL = 36, HALF = N * CELL / 2; let inland = null, shelf = null;
export function buildIce(coast) {
  const on = new Uint8Array(N * N), sh = new Float32Array(N * N), D = new Float32Array(N * N), rings = Object.values(SHELVES);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * CELL - HALF, y = (j + 0.5) * CELL - HALF, lat = Math.hypot(x, y) / M - 90, lon = Math.atan2(x, y) / D2R, k = j * N + i;
    const land = lat < -60 && coast(lat, lon) > 0; sh[k] = lat < -62 && rings.some(R => inside(R, lat, lon)) ? 1 : 0; on[k] = land && !sh[k] ? 1 : 0;
  }
  // Distance by sweeping back and forth (steps to the 8 neighbours and the knight's moves: true within 3%).
  const NB = [[-1, 0, 1], [0, -1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-2, -1, Math.sqrt(5)], [-1, -2, Math.sqrt(5)], [1, -2, Math.sqrt(5)], [2, -1, Math.sqrt(5)]];
  for (let k = 0; k < N * N; k++) D[k] = on[k] ? 1e6 : 0;
  const A = NB.map(n => n[0]), B = NB.map(n => n[1]), L = NB.map(n => n[2]);
  const relax = (i, j, s) => { const k = j * N + i; let v = D[k]; if (!v) return; for (let e = 0; e < 8; e++) { const p = i + A[e] * s, q = j + B[e] * s; if (p >= 0 && q >= 0 && p < N && q < N) v = Math.min(v, D[q * N + p] + L[e]); } D[k] = v; };
  for (let pass = 0; pass < 2; pass++) { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) relax(i, j, 1); for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) relax(i, j, -1); }
  const soft = A => { const B = new Float32Array(N * N); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; B[k] = (4 * A[k] + 2 * (A[k - 1] + A[k + 1] + A[k - N] + A[k + N]) + A[k - N - 1] + A[k - N + 1] + A[k + N - 1] + A[k + N + 1]) / 16; } return B; };
  inland = soft(soft(soft(D))).map(v => v * CELL); shelf = soft(soft(sh));
}
const look = (A, lat, lon) => {
  const [x, y] = polar(lat, lon), fx = (x + HALF) / CELL - 0.5, fy = (y + HALF) / CELL - 0.5, i = Math.floor(fx), j = Math.floor(fy); if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return 0;
  const u = fx - i, v = fy - j, k = j * N + i; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + N] * (1 - u) + A[k + N + 1] * u) * v;
};
// How much of a place south of 62° S is floating shelf (0..1), and how far the ice sheet stands above it (m).
export const shelfAt = (lat, lon) => (shelf && lat < -62 ? look(shelf, lat, lon) : 0);
export const sheetAt = (lat, lon) => { if (!inland || lat > -60) return 0; const d = look(inland, lat, lon); return d <= 0 ? 0 : 60 * Math.pow(Math.min(1, d / 1500), 0.62); };

// The ice sheet is never quite flat: long swells of it, and low drifts of snow all lying the way the wind blows (m).
export function sheetWaves(lat, lon) {
  const [x, y] = polar(lat, lon), u = x * 0.8 + y * 0.6, v = y * 0.8 - x * 0.6;
  return 2.6 * noise(x / 330, y / 330, 51) + 1.5 * noise(x / 140, y / 140, 52) + 0.55 * noise(u / 95, v / 26, 53);
}

// The edge of the closed sea ice round the North Pole: a latitude for every 20 degrees of longitude from 180° W. In winter it
// reaches the shores of Siberia, Alaska and Canada; the warm water of the Gulf Stream keeps it back north of Norway.
const EDGE = [69.3, 70.2, 69.4, 69.0, 68.8, 70.6, 75.6, 82.6, 80.2, 80.8, 80.6, 79.6, 77.6, 75.6, 74.4, 73.0, 71.6, 70.0];
// The same edge for the shaders: how many degrees a place lies north of it (under 0: open sea). g: Earth axes, unit length.
export const EDGE_GLSL = `
  const float ICE_EDGE[18] = float[18](${EDGE.map(v => v.toFixed(1)).join(', ')});
  float iceNorth(vec3 g) {
    float f = mod((atan(g.y, g.x) * 57.29578 + 180.0) / 20.0, 18.0), t = fract(f); int i = int(f); t = t * t * (3.0 - 2.0 * t);
    return asin(clamp(g.z, -1.0, 1.0)) * 57.29578 - mix(ICE_EDGE[i], ICE_EDGE[(i + 1) % 18], t);
  }
  // How much of the sea is covered by drifting floes: thick beside the closed ice of the north, thinning out over some 300 m;
  // round Antarctica and along the cold coasts of the north only where the water is not deep (d, m). n: soft noise, 0..1.
  float iceCover(vec3 g, float d, float n) {
    float shallow = 1.0 - smoothstep(3.0, 15.0 + 8.0 * n, d), e = iceNorth(g), lat = asin(clamp(g.z, -1.0, 1.0)) * 57.29578;
    float drift = smoothstep(-3.4, -0.1, e + (n - 0.5) * 2.4) * step(60.0, lat);
    return 0.9 * max(max(smoothstep(-60.0, -64.8, lat), 0.7 * smoothstep(57.0, 66.0, lat) * smoothstep(-13.0, -7.0, e)) * shallow, drift * drift);
  }`;
const edgeAt = lon => { const f = ((lon + 180) / 20 + 18) % 18, i = Math.floor(f), t = f - i, u = t * t * (3 - 2 * t); return EDGE[i] * (1 - u) + EDGE[(i + 1) % 18] * u; };
const north = (lat, lon) => { const r = (90 - lat) * M, a = lon * D2R; return [r * Math.sin(a), r * Math.cos(a)]; };
// How much a place is closed sea ice (0 open water … 1). The edge is ragged: it runs along big broken plates.
export function capAt(lat, lon) {
  if (lat < 66) return 0; const [x, y] = north(lat, lon);
  const wob = 0.95 * noise(x / 210, y / 210, 61) + 0.55 * noise(x / 74, y / 74, 62) + 0.35 * noise(x / 31, y / 31, 63), e = edgeAt(lon);
  return smooth(e - 0.18, e + 0.18, lat + wob);
}
// The top of that ice over the water (m): big plates, each at its own height, some pushed up into crumpled ridges where they meet.
export function capTop(lat, lon) {
  const [x, y] = north(lat, lon), C = 135, i0 = Math.floor(x / C), j0 = Math.floor(y / C); let a = 1e9, b = 1e9, id = 0, id2 = 0;
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    const h = hash(i, j), px = (i + 0.12 + 0.76 * h) * C, py = (j + 0.12 + 0.76 * hash(j + 57, i - 31)) * C, d = Math.hypot(px - x, py - y);
    if (d < a) { b = a; id2 = id; a = d; id = h; } else if (d < b) { b = d; id2 = h; }
  }
  return 0.85 + 0.8 * id + 2.3 * smooth(17, 3, (b - a) / 2) * smooth(0.35, 0.7, (id * 7.3 + id2 * 7.3) % 1) + 0.3 * noise(x / 40, y / 40, 73);
}
const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
