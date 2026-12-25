// Quay walls, pavements, lawns, squares and railings of the places built by hand (sim/places.js): flat ribbons and walls of one colour each, drawn on top of the ground.
//   paving: [… in a place, or a function () => […], in its own metres:
//     { line: [[u, v]…], from, to, color, h, lift, level }   a ribbon beside a line, from … to metres to its LEFT (a shore with the sea on its right: inland is positive, out to sea negative)
//     { line, wall: [foot, top], at, wide, color }           an upright wall `at` metres to the left of the line, from foot to top (metres over the sea's zero), its cap `wide` m broad
//     { line, rail: height, at, h, gap, color }              a railing with posts every `gap` metres
//     { ring: [[u, v]…], color, h, lift }                    a sheet with that outline (no bays in it: anything a line ahead cuts only once)
//     { waves: [u, v, wide, deep, turn], color, step, h }    bands of dark waves on a square
//   ] h: its height (else it lies on the drawn ground; `level`: on the higher of its two edges); lift: metres over that (0.24) · free: false: trees may stand on it
import * as THREE from 'three';
import { meshHeightCache } from '../sim/tiles.js';
import { PLACES, dirAt } from '../sim/places.js';
import { SetStrips } from './citySets.js';
import { mats } from './toy.js';

const near = (P, step) => { const out = [P[0]]; for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return out; };
// Points beside a line, every ~3 m, `o` metres to its left; mitred, so parallel ribbons stay together at a bend.
function beside(L) {
  const N = L.map((_, i) => { const a = L[Math.max(0, i - 1)], b = L[i], c = L[Math.min(L.length - 1, i + 1)], n = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; }, m = i ? n(a, b) : n(b, c), k = i < L.length - 1 ? n(b, c) : m, x = m[0] + k[0], y = m[1] + k[1], l = Math.hypot(x, y) || 1, s = 1 / Math.max(0.55, (x * m[0] + y * m[1]) / l); return [x / l * s, y / l * s]; });
  return (i, o) => [L[i][0] + N[i][0] * o, L[i][1] + N[i][1] * o];
}
export function addPaving({ clears, addMover }) {
  const ground = meshHeightCache(), tint = new Map(), col = c => tint.get(c) || tint.set(c, new THREE.Color(c)).get(c);
  for (const p of PLACES) {
    const list = typeof p.paving === 'function' ? p.paving() : p.paving; if (!list?.length) continue;
    const at = (u, v) => dirAt(p, u, v), up = (u, v) => ground(...at(u, v)), F = { dir: at }, keep = (u, v, r) => clears.add(new THREE.Vector3(...at(u, v)), r, true);
    for (const q of list) if (q.free !== false) {
      if (q.line && q.to !== undefined) { const L = near(q.line, 4), b = beside(L); for (let i = 0; i < L.length; i++) for (let o = q.from + 1.5; o < q.to; o += 4) keep(...b(i, o), 2.6); }
      const R = q.ring || q.waves && box(q.waves); if (R) for (const [u, v] of spots(R, 4)) keep(u, v, 2.6);
    }
    const g = new THREE.Group(); let mesh = null;
    addMover(g, new THREE.Vector3(...at(...p.mid)), () => {
      if (mesh) return; const B = new SetStrips();
      for (const q of list) {
        const c = col(q.color || '#dccbb0'), lift = q.h === undefined ? q.lift ?? 0.24 : q.lift ?? 0;
        if (q.line) {
          const L = near(q.line, q.rail ? 2.2 : 3), b = beside(L);
          if (q.wall) { const a = q.at || 0, w = q.wide ?? 0.7, [f, t] = q.wall; for (const [o, turn] of [[a, 0], [a + w, 1]]) B.strip(F, L.map((_, i) => { const e = b(i, o); return [e[0], e[1], f, e[0], e[1], t]; }), 0, c); B.strip(F, L.map((_, i) => [...b(i, a - 0.08), t, ...b(i, a + w + 0.08), t]), 0.02, col(q.cap || q.color)); }
          else if (q.rail) { const hs = L.map((_, i) => q.h ?? up(...b(i, q.at || 0))); for (const k of [0.55, 1]) B.strip(F, L.map((_, i) => { const e = b(i, q.at || 0); return [e[0], e[1], hs[i] + q.rail * k - 0.05, e[0], e[1], hs[i] + q.rail * k + 0.05]; }), 0, c); L.forEach((_, i) => { const e = b(i, q.at || 0); B.post(F, e[0], e[1], hs[i], q.rail + 0.1, 0.07, c); }); }
          else { const n = q.h === undefined && !q.level ? Math.max(1, Math.round((q.to - q.from) / 4)) : 1; for (let k = 0; k < n; k++) { const o0 = q.from + (q.to - q.from) * k / n, o1 = q.from + (q.to - q.from) * (k + 1) / n; B.strip(F, L.map((_, i) => { const x = b(i, o0), y = b(i, o1); let s = q.h ?? up(...x), t = q.h ?? up(...y); if (q.level) s = t = Math.max(s, t); return [x[0], x[1], s, y[0], y[1], t]; }), lift, c); } }
        } else if (q.ring) sheet(B, F, q.ring, q.h, up, lift, c);
        else if (q.waves) {
          const [u, v, w, d, t = 0] = q.waves, C = Math.cos(t * Math.PI / 180), S = Math.sin(t * Math.PI / 180), put = (x, y) => [u + x * C - y * S, v + x * S + y * C], step = q.step || 3.2;
          for (let y = -d / 2 + step / 2; y < d / 2 - 0.6; y += step) for (const half of [step * 0.25]) { const rows = []; for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.8) { const o = 0.55 * Math.sin(x * 0.95), a = put(x, y + o - half), e = put(x, y + o + half); rows.push([...a, q.h ?? up(...a), ...e, q.h ?? up(...e)]); } B.strip(F, rows, lift, c); }
        }
      }
      mesh = new THREE.Mesh(B.geometry(), mats.toy); mesh.receiveShadow = true; mesh.castShadow = false; g.add(mesh);
    }, 1500);
  }
}
const box = ([u, v, w, d, t = 0]) => { const C = Math.cos(t * Math.PI / 180), S = Math.sin(t * Math.PI / 180); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [u + a * w / 2 * C - b * d / 2 * S, v + a * w / 2 * S + b * d / 2 * C]); };
// Where a line v = const enters and leaves an outline.
const cut = (R, v) => { let a = 1e9, b = -1e9; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; if (Math.min(p[1], q[1]) > v || Math.max(p[1], q[1]) < v) continue; const us = p[1] === q[1] ? [p[0], q[0]] : [p[0] + (q[0] - p[0]) * (v - p[1]) / (q[1] - p[1])]; for (const u of us) { a = Math.min(a, u); b = Math.max(b, u); } } return [a, b]; };
function* spots(R, step) { const v0 = Math.min(...R.map(q => q[1])), v1 = Math.max(...R.map(q => q[1])); for (let v = v0 + step / 2; v < v1; v += step) { const [a, b] = cut(R, v); for (let u = a + step / 2; u < b; u += step) yield [u, v]; } }
function sheet(B, F, R, h, up, lift, c) {
  const vs = R.map(q => q[1]), v0 = Math.min(...vs), v1 = Math.max(...vs), V = [...new Set([...vs, ...Array.from({ length: Math.floor((v1 - v0) / 4) }, (_, i) => v0 + (i + 1) * 4)])].sort((a, b) => a - b), E = V.map((v, i) => { const e = i === 0 ? 1e-4 : i === V.length - 1 ? -1e-4 : 0; return [...cut(R, v + e), v]; }), n = h === undefined ? Math.max(1, Math.round(Math.max(...E.map(e => e[1] - e[0])) / 5)) : 1;
  for (let k = 0; k < n; k++) B.strip(F, E.map(([a, b, v]) => { const x = a + (b - a) * k / n, y = a + (b - a) * (k + 1) / n; return [x, v, h ?? up(x, v), y, v, h ?? up(y, v)]; }), lift, c);
}
