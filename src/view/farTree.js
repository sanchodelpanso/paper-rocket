// A tree far away: a crown of 20 triangles round its real outline and a stem of 6, made from the light version of the model (name@lo.glb). At 360 m
// a tree is about 30 pixels high, so nobody sees the difference, and whole forests can stand to the horizon.
import * as THREE from 'three';
const SIDES = 5, L = 12;
const NOT = new Set(['tree_palm', 'tree_cactus', 'tree_bush_rock', 'tree_shrub']);   // no round crown, or light enough already

export function farTree(geo, name) {
  if (NOT.has(name) || !geo?.attributes.color || geo.attributes.color.itemSize < 4) return null;
  const P = geo.attributes.position, C = geo.attributes.color, X = geo.index, n = X ? X.count : P.count, at = i => (X ? X.getX(i) : i);
  const leaf = [], wood = []; for (let i = 0; i < n; i += 3) { const t = [at(i), at(i + 1), at(i + 2)]; (t.every(k => C.getW(k) > 0.75) ? leaf : wood).push(t); }
  if (!leaf.length) return null;
  const v = k => [P.getX(k), P.getY(k), P.getZ(k)]; let lo = 1e9, hi = -1e9, x = 0, z = 0, area = 0;
  for (const t of leaf) for (const k of t) { const p = v(k); lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
  const size = t => { const [a, b, c] = t.map(v), u = b.map((q, i) => q - a[i]), w = c.map((q, i) => q - a[i]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; };
  for (const t of leaf) { const s = size(t); area += s; for (const k of t) { x += P.getX(k) * s / 3; z += P.getZ(k) * s / 3; } } x /= area; z /= area;
  // How wide the crown is at each level, and its colour there.
  const wide = new Float32Array(L + 1), col = Array.from({ length: L + 1 }, () => [0, 0, 0, 0]), H = hi - lo || 1;
  for (const t of leaf) {
    const s = size(t); for (let j = 0; j < 3; j++) {
      const a = v(t[j]), b = v(t[(j + 1) % 3]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
      for (let l = Math.max(0, Math.ceil((y0 - lo) / H * L - 1e-6)); l <= Math.min(L, (y1 - lo) / H * L + 1e-6); l++) { const u = y1 - y0 < 1e-6 ? 0 : (l / L * H + lo - a[1]) / (b[1] - a[1]); wide[l] = Math.max(wide[l], Math.hypot(a[0] + (b[0] - a[0]) * u - x, a[2] + (b[2] - a[2]) * u - z)); }
      const c = col[Math.round((a[1] - lo) / H * L)], k = t[j]; c[0] += C.getX(k) * s; c[1] += C.getY(k) * s; c[2] += C.getZ(k) * s; c[3] += s;
    }
  }
  const tone = l => { const s = [0, 0, 0, 1e-9]; for (let r = 0; r <= L; r++) { const k = Math.exp(-((r - l) ** 2) / 3); for (let q = 0; q < 4; q++) s[q] += col[r][q] * k; } return s.slice(0, 3).map(q => q / s[3]); };
  // Two rings where they fit the outline best.
  let best = null; const rad = (l, a, b) => { const A = [0, a, b, L], W = [wide[0] * 0.5, wide[a], wide[b], 0]; for (let i = 0; i < 3; i++) if (l <= A[i + 1]) return W[i] + (W[i + 1] - W[i]) * (l - A[i]) / (A[i + 1] - A[i]); return 0; };
  for (let a = 1; a < L - 1; a++) for (let b = a + 1; b < L; b++) { let e = 0; for (let l = 0; l <= L; l++) e += (rad(l, a, b) - wide[l]) ** 2; if (!best || e < best[0]) best = [e, a, b]; }
  const pos = [], nor = [], out = [], idx = [], add = (p, m, c, w) => { pos.push(...p); const l = Math.hypot(...m) || 1; nor.push(m[0] / l, m[1] / l, m[2] / l); out.push(...c, w); return pos.length / 3 - 1; };
  const [, a, b] = best, rows = [a, b].map((l, j) => Array.from({ length: SIDES }, (_, i) => { const t = (i + j * 0.5) / SIDES * Math.PI * 2, r = wide[l] * 1.08, y = lo + l / L * H, c = Math.cos(t), s = Math.sin(t); return add([x + c * r, y, z + s * r], [c, (y - lo) / H * 1.6 - 0.55, s], tone(l), 1); }));
  const foot = add([x, lo + H * 0.02, z], [0, -1, 0], tone(0), 1), top = add([x, hi, z], [0, 1, 0], tone(L), 1);
  for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES, [A, B] = rows; idx.push(foot, A[i], A[j], A[i], B[i], A[j], A[j], B[i], B[j], top, B[j], B[i]); }
  // The stem, from the ground into the crown.
  const low = wood.flat().filter(k => P.getY(k) < Math.max(lo + H * 0.15, 0.6)); if (low.length && lo > 0.25) {
    const c = [0, 0, 0]; let r = 0; for (const k of low) { c[0] += C.getX(k) / low.length; c[1] += C.getY(k) / low.length; c[2] += C.getZ(k) / low.length; r += Math.hypot(P.getX(k), P.getZ(k)) / low.length; } r = Math.min(r, H * 0.12);
    const ring = (y, X0, Z0, q) => [0, 1, 2].map(i => { const t = i / 3 * Math.PI * 2; return add([X0 + Math.cos(t) * r * q, y, Z0 + Math.sin(t) * r * q], [Math.cos(t), 0, Math.sin(t)], c, 0); }), d = ring(0, 0, 0, 1.15), u = ring(lo + H * 0.3, x, z, 0.85);
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; idx.push(d[i], u[i], d[j], d[j], u[i], u[j]); }
  }
  const g = new THREE.BufferGeometry(), set = (n2, arr, s) => g.setAttribute(n2, new THREE.BufferAttribute(new Float32Array(arr), s));
  set('position', pos, 3); set('normal', nor, 3); set('color', out, 4); g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
