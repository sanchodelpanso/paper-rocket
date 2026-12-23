// Where the camera stands in the yard. A view is fitted so that given points of the scene fill the part of the screen that cards leave free, whatever
// its shape: far away with a long lens, so that the train in front and the rocket behind it are of about the same scale.
const D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// pts: [x, y, z] in the yard's frame · d: metres from the rocket's axis · c: height of the camera · az: degrees round · free: [l, r, t, b] shares of the screen
// pan: the camera may move aside, so that the points lie in the middle, and not the rocket
export function fitView(pts, { d, c, az = 0, free, aspect, max = 70, pan = false }) {
  const [l, r, t, b] = free, vx = (l - r) / 2, vy = (b - t) / 2, X0 = -1 + 2 * l, X1 = 1 - 2 * r, Y0 = -1 + 2 * b, Y1 = 1 - 2 * t, ca = Math.cos(az * D), sa = Math.sin(az * D);
  let sx = 0; const look = (T, a) => { const s = clamp((c - a) / d, -0.6, 0.9), e = Math.asin(s), k = Math.cos(e); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of pts) { const y = p[1] - a, g = p[0] * sa + p[2] * ca, q = d - (g * k + y * s); if (q < 1) return null; const Y = (y * k - g * s + 2 * vy * T * d) / (q * T), X = ((p[0] * ca - p[2] * sa - sx) + 2 * vx * T * d * aspect) / (q * T * aspect); if (!p[3]) { y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } x0 = Math.min(x0, X); x1 = Math.max(x1, X); } return { x0, x1, y0, y1, el: e / D }; };
  let lo = 6, hi = max, best = null; for (let i = 0; i < 16; i++) { const f = (lo + hi) / 2, T = Math.tan(f * D / 2); let a0 = -10, a1 = 60, q = null, a = 0; for (let j = 0; j < 16; j++) { a = (a0 + a1) / 2; q = look(T, a); if (!q) break; if ((q.y0 + q.y1) / 2 > (Y0 + Y1) / 2) a0 = a; else a1 = a; } if (pan && q) for (let j = 0; j < 6; j++) { sx += ((q.x0 + q.x1) / 2 - (X0 + X1) / 2) * T * aspect * d * 0.8; q = look(T, a) || q; } if (q && q.y1 - q.y0 <= Y1 - Y0 && q.x0 >= X0 && q.x1 <= X1) { hi = f; best = { a, f, el: q.el, sx }; } else lo = f; }
  best ||= { a: 8, f: max, el: 5, sx: 0 }; return { at: [best.sx * ca, best.a, -best.sx * sa], w: 0, h: 0, min: d, az, el: best.el, fov: best.f };
}
