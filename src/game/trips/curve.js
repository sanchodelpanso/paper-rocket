// The shortest way from one place and heading to another for somebody who can only turn in wide curves (L. E. Dubins, 1957): a curve, a straight line, a curve.
// Flat metres [x, y], headings in radians. Gives points every `step` metres (0: only the length). Used by the flights whose marker has to lead a jet onto a line (usa.js).
const TAU = 2 * Math.PI, mod = a => ((a % TAU) + TAU) % TAU;
export function curve(x0, y0, h0, x1, y1, h1, r, { step = 20, more = 0 } = {}) {
  const dx = x1 - x0, dy = y1 - y0, D = Math.hypot(dx, dy) / r, th = Math.atan2(dy, dx), a = mod(h0 - th), b = mod(h1 - th), sa = Math.sin(a), sb = Math.sin(b), ca = Math.cos(a), cb = Math.cos(b), cab = Math.cos(a - b); let best = null;
  const put = (kinds, t, p, q) => { if ([t, p, q].some(Number.isNaN)) return; const L = t + p + q; if (!best || L < best.L) best = { kinds, parts: [t, p, q], L }; };
  { const p2 = 2 + D * D - 2 * cab + 2 * D * (sa - sb); if (p2 >= 0) { const k = Math.atan2(cb - ca, D + sa - sb); put([1, 0, 1], mod(-a + k), Math.sqrt(p2), mod(b - k)); } }
  { const p2 = 2 + D * D - 2 * cab + 2 * D * (sb - sa); if (p2 >= 0) { const k = Math.atan2(ca - cb, D - sa + sb); put([-1, 0, -1], mod(a - k), Math.sqrt(p2), mod(-b + k)); } }
  { const p2 = -2 + D * D + 2 * cab + 2 * D * (sa + sb); if (p2 >= 0) { const p = Math.sqrt(p2), k = Math.atan2(-ca - cb, D + sa + sb) - Math.atan2(-2, p); put([1, 0, -1], mod(-a + k), p, mod(-mod(b) + k)); } }
  { const p2 = D * D - 2 + 2 * cab - 2 * D * (sa + sb); if (p2 >= 0) { const p = Math.sqrt(p2), k = Math.atan2(ca + cb, D - sa - sb) - Math.atan2(2, p); put([-1, 0, 1], mod(a - k), p, mod(b - k)); } }
  if (!step) return { length: best ? best.L * r : Infinity };
  const pts = [[x0, y0]]; let x = x0, y = y0, h = h0, due = step;
  const run = (len, turn) => { while (len > 0) { const d = Math.min(len, due), dh = turn * d / r; x += Math.cos(h + dh / 2) * d; y += Math.sin(h + dh / 2) * d; h += dh; len -= d; due -= d; if (due <= 1e-6) { pts.push([x, y]); due = step; } } };
  if (best) best.parts.forEach((p, i) => run(p * r, best.kinds[i])); run(more, 0); pts.push([x, y]); return { pts, length: best ? best.L * r : Infinity };
}
// Onto a line (the x axis, flown toward +x) at `join`, and along it up to `end`. Where there is little room, the curve is tighter, or meets the line farther out. ways: [share of the radius, metres farther out, how unwelcome that is (m)]
export const WAYS = [1, 0.86].flatMap(k => [0, 250, 500, 800, 1200].map(e => [k, e, k < 1 ? 120 : 0])).concat([[0.86, -130, 250], [0.75, 0, 300], [0.75, -130, 400]]);
export function ontoLine(x, y, h, join, end, r, ways = WAYS) {
  let W = null; for (const [k, early, cost] of ways) { const way = curve(x, y, h, join - early, 0, 0, r * k, { step: 0 }).length + early + cost; if (!W || way < W.way) W = { way, k, early }; }
  return { ...W, ...curve(x, y, h, join - W.early, 0, 0, r * W.k, { more: end - join + W.early }) };
}
