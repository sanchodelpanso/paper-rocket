// Tools to shape a place with (sim/places.js): lines and outlines in its own metres. Every `…At` maker is given its points once and hands back a quick function (u, v).
import { smooth, clamp, noise, fbm, rng } from '../ridges.js';
export { smooth, clamp, noise, fbm, rng };

// A smooth curve through points [u, v, …more numbers], a point about every `step` metres (the same curve inland.js draws rivers with).
export function curve(P, step = 4.7, closed = false) {
  const out = [], n = P.length, at = i => (closed ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], m = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t; out.push(b.map((_, q) => (q < 2 ? 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3) : b[q] + (c[q] - b[q]) * t))); }
  }
  if (!closed) out.push(P[n - 1].slice()); return out;
}
// Lines and outlines have 50 to 300 pieces, and the ground asks for its distance to them millions of times. So the pieces are looked at in packs of eight, each with a box round it: a pack whose box is farther away
// than the nearest piece so far cannot matter. What comes out is the same to the last bit as from going through all of them (tools/shape.mjs checks that): baked heights and the plan of the towns depend on it.
const PACK = 8, HAIR = 1 - 1e-9, NARROW = 1e-6;   // a hair of room, so that rounding never throws a pack out wrongly
// Metres to an outline [[u, v]…]: negative inside.
export function ringAt(P) {
  const n = P.length, A = new Float64Array(n * 6); for (let i = 0, j = n - 1; i < n; j = i++) { const a = P[i], b = P[j], ex = a[0] - b[0], ey = a[1] - b[1]; A.set([a[1], b[0], b[1], ex, ey, ex * ex + ey * ey], i * 6); }   // side by side in memory: this is asked for every corner of the ground
  const m = Math.ceil(n / PACK), B = new Float64Array(m * 4); for (let k = 0; k < m; k++) { let x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18; for (let i = k * PACK; i < Math.min(n, k * PACK + PACK); i++) for (const q of [P[i], P[(i + n - 1) % n]]) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } B.set([x0, x1, y0, y1], k * 4); }
  let near = 0;   // the pack that was nearest last time: mostly it is again
  return (u, v) => {
    let best = 1e18, inside = false, at = near;
    for (let c = -1; c < m; c++) {
      const k = c < 0 ? near : c; if (c === near) continue; const b = k * 4, x0 = B[b], x1 = B[b + 1], y0 = B[b + 2], y1 = B[b + 3], gx = u < x0 ? x0 - u : u > x1 ? u - x1 : 0, gy = v < y0 ? y0 - v : v > y1 ? v - y1 : 0, far = (gx * gx + gy * gy) * HAIR > best, level = v >= y0 && v <= y1;
      if (far && (!level || u > x1 + NARROW)) continue;
      for (let o = k * PACK * 6, end = Math.min(A.length, o + PACK * 6); o < end; o += 6) {
        const ay = A[o], bx = A[o + 1], by = A[o + 2], ex = A[o + 3], ey = A[o + 4], l = A[o + 5], du = u - bx, dv = v - by; if ((ay > v) !== (by > v) && du < ex * dv / ey) inside = !inside; if (far) continue;
        let t = l > 0 ? (du * ex + dv * ey) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const x = du - t * ex, y = dv - t * ey, q = x * x + y * y; if (q < best) { best = q; at = k; }
      }
    }
    near = at; return inside ? -Math.sqrt(best) : Math.sqrt(best);
  };
}
// Metres to a line [[u, v, half width]…] that is as wide as it says (0 without): negative on it. The result also says where: at.t (0 … 1 along it), at.i (which point is nearest before it).
export function lineAt(P) {
  const n = P.length, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const A = new Float64Array((n - 1) * 7); for (let i = 0; i < n - 1; i++) { const a = P[i], b = P[i + 1], ex = b[0] - a[0], ey = b[1] - a[1]; A.set([a[0], a[1], ex, ey, ex * ex + ey * ey || 1e-9, a[2] || 0, (b[2] || 0) - (a[2] || 0)], i * 7); }
  const m = Math.ceil((n - 1) / PACK), B = new Float64Array(m * 5); for (let k = 0; k < m; k++) { let x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18, w = -1e18; for (let i = k * PACK; i <= Math.min(n - 1, k * PACK + PACK); i++) { const q = P[i]; x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); w = Math.max(w, q[2] || 0); } B.set([x0, x1, y0, y1, w], k * 5); }
  const f = (u, v) => {
    let best = 1e9, bi = f.i, bk = f.k; const near = Math.min(m - 1, Math.floor(bi / PACK));   // start where it was nearest last time
    for (let c = -1; c < m; c++) {
      const k = c < 0 ? near : c; if (c === near) continue; if (c >= 0) { const b = k * 5, x0 = B[b], x1 = B[b + 1], y0 = B[b + 2], y1 = B[b + 3], gx = u < x0 ? x0 - u : u > x1 ? u - x1 : 0, gy = v < y0 ? y0 - v : v > y1 ? v - y1 : 0, r = best + B[b + 4] + NARROW; if (r < 0 || (gx * gx + gy * gy) * HAIR > r * r) continue; }
      for (let i = k * PACK, end = Math.min(n - 1, i + PACK), o = i * 7; i < end; i++, o += 7) {
        const du = u - A[o], dv = v - A[o + 1], ex = A[o + 2], ey = A[o + 3]; let t = (du * ex + dv * ey) / A[o + 4]; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const x = du - t * ex, y = dv - t * ey, q = Math.sqrt(x * x + y * y) - (A[o + 5] + A[o + 6] * t); if (q < best || q === best && i < bi) { best = q; bi = i; bk = t; }   // two just as near: the first one, as if they had been asked in order
      }
    }
    f.i = bi; f.k = bk; f.t = (S[bi] + (S[bi + 1] - S[bi]) * bk) / S[n - 1]; return best;
  };
  f.t = 0; f.i = 0; f.k = 0; f.long = S[n - 1]; return f;
}
// Points every `gap` metres along a line, with the direction (degrees, anticlockwise from +u) it runs there: [[u, v, turn]…]. For rows of models: walkways, walls, trees along a road.
export function along(P, gap, from = gap / 2) {
  const out = []; let left = from; for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), turn = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; for (; left <= l; left += gap) out.push([a[0] + (b[0] - a[0]) * left / l, a[1] + (b[1] - a[1]) * left / l, turn]); left -= l; } return out;
}
// Tables and mesas: the height over the ground at `d` metres from the outline (negative inside): a level top, a wall, and a skirt of fallen rock.
export const table = (d, H, wall = 5, skirt = 0.35, wide = 22) => (d < -wall ? H : d < 0 ? H * (skirt + (1 - skirt) * smooth(0, -wall, d)) : H * skirt * (1 - smooth(0, wide, d)) ** 1.6);
export const mix = (a, b, t) => a + (b - a) * t;
