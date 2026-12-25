// Crystal mountains from a network of ridges. A mountain is drawn the way a painter blocks it in: summits, the crest
// lines that join them, wide buttresses running down the walls, and smaller slabs leaning between them. Every ridge segment is a wedge:
// a line in 3D with a plane falling away on each side. The ground is the highest wedge at each point, so every face is
// flat, every crest is a sharp line and every gully a sharp crease: the cut-crystal look of
// docs/reference/art-target-andes.webp, which noise on a grid cannot make.
// Pure functions in a flat local frame: x east, y north, z up, metres. andes.js lays the Andes out with it.

export const rng = seed => {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.in = (lo, hi) => lo + (hi - lo) * r();
  r.pick = a2 => a2[Math.floor(r() * a2.length)];
  return r;
};
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const h2 = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 2147483647 / 7 | 0); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Smooth value noise, −1..1.
export function noise(x, y, s = 0) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return ((h2(i, j, s) * (1 - u) + h2(i + 1, j, s) * u) * (1 - v) + (h2(i, j + 1, s) * (1 - u) + h2(i + 1, j + 1, s) * u) * v) * 2 - 1;
}
export const fbm = (x, y, s = 0, o = 3) => { let v = 0, a = 1, t = 0; for (let k = 0; k < o; k++) { v += a * noise(x * 2 ** k, y * 2 ** k, s + k * 17); t += a; a *= 0.5; } return v / t; };

// Broken rock: a lattice of triangles about `c` metres wide with shifted corners and a random height at each, flat in
// between (−1..1). Laid over the walls it chisels every big face into shards that catch the light differently.
const _q = new Float64Array(12);
export function shards(x, y, c = 12, s = 31) {
  const X = x / c, Y = y / c, i0 = Math.floor(X), j0 = Math.floor(Y);
  const corner = (o, i, j) => { _q[o] = i + (h2(i, j, s) - 0.5) * 0.62; _q[o + 1] = j + (h2(i, j, s + 1) - 0.5) * 0.62; _q[o + 2] = h2(i, j, s + 2) * 2 - 1; };
  const tri = (a, b, d) => {
    const ax = _q[a], ay = _q[a + 1], ux = _q[b] - ax, uy = _q[b + 1] - ay, vx = _q[d] - ax, vy = _q[d + 1] - ay, k = ux * vy - uy * vx, px = X - ax, py = Y - ay;
    const u = (px * vy - py * vx) / k, v = (ux * py - uy * px) / k; return u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9 ? 9 : _q[a + 2] + (_q[b + 2] - _q[a + 2]) * u + (_q[d + 2] - _q[a + 2]) * v;
  };
  for (let n = 0; n < 9; n++) {   // the cell itself first, then the ones around it: a shifted corner may reach over
    const i = i0 + (n ? NEAR9[2 * n] : 0), j = j0 + (n ? NEAR9[2 * n + 1] : 0); corner(0, i, j); corner(3, i + 1, j); corner(6, i + 1, j + 1); corner(9, i, j + 1);
    let z = (i + j) & 1 ? tri(0, 3, 6) : tri(0, 3, 9); if (z > 8) z = (i + j) & 1 ? tri(0, 6, 9) : tri(3, 6, 9); if (z < 8) return z;
  }
  return 0;
}
const NEAR9 = [0, 0, 1, 0, -1, 0, 0, 1, 0, -1, 1, 1, -1, 1, 1, -1, -1, -1];

// A network under construction: segments [ax, ay, az, bx, by, bz, mL, mR, cap] with side slopes (rise over run) to the
// left and right of the way a → b, and the slope past its ends (steep, so a rib on the gentle side of a crest does not
// spill over onto the other wall). All faces are planes: a summit is a pyramid, never a round cone.
export class Net {
  constructor(seed, floorAt) { this.r = rng(seed); this.floorAt = floorAt; this.segs = []; this.tris = []; this.crests = []; }
  seg(a, b, mL, mR = mL, cap = Math.max(mL, mR) * 1.2) { this.segs.push([a[0], a[1], a[2], b[0], b[1], b[2], mL, mR, cap]); }

  // A chain of summits along a line, joined by crests that dip to saddles. pts: [{ x, y, z }], z = summit height.
  // o: gap [lo, hi] between buttresses, face slope, lean (> 0: the right side is the gentle one), spur: slope of the edges below
  // the summits (of the face's), sway: how the buttresses lean along the wall (radians, > 0 toward the line's end), slabs: how many.
  chain(pts, o = {}) {
    const r = this.r, sad = o.saddle || [0.62, 0.84], out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]; out.push([p.x, p.y, p.z, 'peak']);
      const q = pts[i + 1]; if (!q) break;
      const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
      const f = this.floorAt((p.x + q.x) / 2, (p.y + q.y) / 2), k = r.in(...sad), zs = f + (Math.min(p.z, q.z) - f) * k, w = o.wander ?? 0.12;
      // a shoulder either side of the saddle: summits stand up as points, the crest between them runs lower and jagged
      const s1 = r.in(0.2, 0.32), s2 = r.in(0.68, 0.8), off = () => r.in(-w, w) * L;
      const z1 = zs + (p.z - zs) * r.in(0.24, 0.42), z2 = zs + (q.z - zs) * r.in(0.24, 0.42);
      let o1 = off(), o2 = off(), om = off();
      out.push([p.x + dx * s1 + nx * o1, p.y + dy * s1 + ny * o1, z1, 'crest']);
      out.push([p.x + dx * 0.5 + nx * om, p.y + dy * 0.5 + ny * om, zs, 'saddle']);
      out.push([p.x + dx * s2 + nx * o2, p.y + dy * s2 + ny * o2, z2, 'crest']);
    }
    this.ridge(out, o);
    return out;
  }

  // A crest line through nodes [x, y, z], with the buttresses and slabs of its walls.
  ridge(nodes, o = {}) {
    const r = this.r, face = o.face || 1.25, lean = o.lean || 0;
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i], b = nodes[i + 1];
      this.seg(a, b, face * (1 + lean) * r.in(0.94, 1.08), face * (1 - lean) * r.in(0.94, 1.08));
      if (o.flare !== 0) {   // the wall's foot spreads out: a lower, gentler wedge under the crest
        const k = o.flare ?? 0.4, fa = this.floorAt(a[0], a[1]), fb = this.floorAt(b[0], b[1]), m = face * 0.5;
        this.seg([a[0], a[1], fa + (a[2] - fa) * k * r.in(0.85, 1.15)], [b[0], b[1], fb + (b[2] - fb) * k * r.in(0.85, 1.15)], m * (1 + lean * 0.5), m * (1 - lean * 0.5));
      }
    }
    this.crests.push(nodes);
    const tops = [];
    for (let i = 0; i < nodes.length; i++) {   // an edge runs down both walls from every summit, so it stands as a pyramid
      const p = nodes[i], a = nodes[i - 1] || p, b = nodes[i + 1] || p; if (a[2] > p[2] || b[2] > p[2] || p[2] - this.floorAt(p[0], p[1]) < 24) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; tops.push(p); if (o.ribs === false || o.spur === false) continue;
      for (const side of [1, -1]) { const t = Math.atan2(dx * side, -dy * side) + r.in(-0.35, 0.35), f = face * (1 + (side > 0 ? lean : -lean)); this.rib([p[0], p[1], p[2] + r.in(1, 3)], Math.cos(t), Math.sin(t), f * r.in(...(o.spur || [0.74, 0.86])), true, 0.95); }
    }
    if (o.ribs !== false) this.walls(nodes, o, tops);
  }

  // Both walls of a crest line, in two sizes. Buttresses: wide ribs from the crest to the valley floor, one every `gap`
  // metres, with one broad side and one narrow one, so a wall reads as big lit faces with dark clefts between them.
  // Slabs: smaller pyramids leaning on the wall between the buttresses, their points anywhere up its height.
  walls(nodes, o = {}, tops = []) {
    const r = this.r, gap = o.gap || [26, 46], face = o.face || 1.25, lean = o.lean || 0;
    for (const side of [1, -1]) {
      const f = face * (1 + (side > 0 ? lean : -lean));
      let s = r.in(0, gap[0]), s2 = r.in(0, 14);
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = nodes[i], b = nodes[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, tx = dx / L, ty = dy / L, fall = (b[2] - a[2]) / L;
        const nx = -ty * side, ny = tx * side, dir = sw => [nx * Math.cos(sw) + tx * Math.sin(sw), ny * Math.cos(sw) + ty * Math.sin(sw)];
        const on = t => [a[0] + dx * t, a[1] + dy * t, a[2] + (b[2] - a[2]) * t];
        for (; s < L; s += r.in(...gap)) {
          const [x, y, z] = on(s / L); if (tops.some(p => (p[0] - x) ** 2 + (p[1] - y) ** 2 < 81)) continue;   // summits keep clean faces
          const [ux, uy] = dir(clamp(-fall * 0.6, -0.8, 0.8) + r.in(...(o.sway || [-0.3, 0.3])));
          this.rib([x + ux * 2, y + uy * 2, z + r.in(-2, o.tip ?? 6)], ux, uy, f * r.in(...(o.rib || [0.82, 0.96])), true, 0, [nx, ny]);
        }
        for (; s2 < L; s2 += r.in(...gap) * 0.55 / (o.slabs ?? 1)) {
          const [x, y, z] = on(s2 / L), fl = this.floorAt(x, y), hW = z - fl; if (hW < 14) continue;
          const [ux, uy] = dir(clamp(-fall * 0.6, -0.8, 0.8) + r.in(-0.45, 0.45)), down = r.in(0.12, 0.8) * hW / f;   // how far out from the crest its point sits
          const zt = Math.min(z - 2, z - f * down + r.in(5, 8 + 0.16 * hW));   // stands clear of the wall: a crystal with its own point
          this.rib([x + ux * down, y + uy * down, zt], ux, uy, f * r.in(0.8, 1.08), false);
        }
        s -= L; s2 -= L;
      }
    }
  }

  // One rib from p along (ux, uy) down to the valley floor, in a few straight pieces with turns and ledges.
  // Its sides are broad and gentle: neighbours meet in shallow clefts, so a wall is a row of big triangular faces, not a curtain.
  // A buttress (big) stops where this.bar(x, y) says no; the dice go on as if it had not, so nothing else changes.
  // out: the way straight down the wall. A rib that leans along the crest turns one side back over it: that side must be steep, or it
  // would spill over the crest and run on as a long ramp in the next valley.
  rib(p, ux, uy, g, big, even = 0, out = null) {   // even > 0: both its sides fall away at about this slope
    let on = true; const r = this.r; let [x, y, z] = p, ang = Math.atan2(uy, ux), prev = p;
    const broad = even ? even * r.in(0.9, 1.15) : g * r.in(0.42, 0.62), thin = even ? even * r.in(1.0, 1.4) : g * r.in(0.8, 1.25), flip = r() < 0.5, back = out ? ux * out[1] - uy * out[0] : 0, steep = 1.3 * g * Math.abs(back), mL = Math.max(flip ? broad : thin, back < 0 ? steep : 0), mR = Math.max(flip ? thin : broad, back > 0 ? steep : 0);
    for (let k = 0; k < 7; k++) {
      const fl = this.floorAt(x, y); if (z < fl - 5) break;
      const ledge = k > 0 && r() < 0.28, l = ledge ? r.in(4, 9) : r.in(18, 40) * (big ? 1.2 : 0.8), gg = ledge ? g * r.in(0.25, 0.5) : g * r.in(0.94, 1.25);
      ang += r.in(-0.24, 0.24); x += Math.cos(ang) * l; y += Math.sin(ang) * l; z -= gg * l;
      const q = [x, y, z], a = mL * r.in(0.92, 1.08), b = mR * r.in(0.92, 1.08); if (big && this.bar && this.bar(x, y)) on = false; if (on) this.seg(prev, q, a, b, k ? 1.8 : 3.2); prev = q;
    }
  }

  // A peak built face by face: sharp edges run from its top to the given feet [x, y, z], the faces between them are broad
  // and flat, broken into a few big facets; a wide face folds inward along its middle. slabs: ribs [x, y, z] leaning on it.
  // horn: steep at the point and flaring at the foot; strip: faces are cut into upright shards about so wide (m).
  peak(top, feet, { fold = 0.07, horn = 0.2, strip = 0, slabs = [] } = {}) {
    const r = this.r, [x, y, z] = top, E = feet.map(([a, b, c]) => ({ t: Math.atan2(b - y, a - x), l: Math.hypot(a - x, b - y), c, dip: 0 })).sort((a, b) => a.t - b.t), all = [];
    E.forEach((e, i) => {
      const o = E[(i + 1) % E.length], gap = ((o.t - e.t) % 6.2832 + 6.2832) % 6.2832; all.push(e); if (gap < 0.5) return;
      const m = strip ? Math.max(1, Math.min(6, Math.round(gap * (e.l + o.l) / 2 / strip) - 1)) : gap > 1.6 ? 2 : 1, s0 = r() < 0.5 ? 1 : -1;
      for (let k = 1; k <= m; k++) {   // where the fold meets the ground: on the line between the two feet, or a little inside it
        const q = (k + r.in(-0.2, 0.2)) / (m + 1), t = e.t + gap * q, chord = e.l * o.l * Math.sin(gap) / Math.max(1e-3, e.l * Math.sin(gap * q) + o.l * Math.sin(gap * (1 - q)));
        all.push({ t, l: (gap < 2.6 ? Math.max(chord, 0.55 * (e.l + o.l) / 2) : (e.l + o.l) / 2) * r.in(0.86, 1.0), c: e.c + (o.c - e.c) * q, dip: fold * r.in(0.6, 1.4) * (strip && ((k & 1) ? s0 : -s0) < 0 ? -0.8 : 1) });
      }
    });
    const T = [0, r.in(0.13, 0.19), r.in(0.34, 0.42), r.in(0.58, 0.67), r.in(0.82, 0.9), 1.1], n = all.length;
    const node = all.map(e => { const turn = r.in(-0.05, 0.05); return T.map((t, k) => { if (!k) return top; const wob = strip ? 0.06 : 0.03, d = e.l * (t + r.in(-wob, wob)), a = e.t + turn * Math.sin(3.1 * t) + r.in(-0.035, 0.035); return [x + Math.cos(a) * d, y + Math.sin(a) * d, z - (z - e.c) * (t + horn * t * (1 - t) + e.dip * Math.sin(3.14 * Math.min(1, t)) + (k < 5 ? r.in(-0.022, 0.022) : 0))]; }); });
    for (let i = 0; i < n; i++) for (let k = 1; k < T.length; k++) {
      const a = node[i][k - 1], b = node[i][k], c = node[(i + 1) % n][k], d = node[(i + 1) % n][k - 1]; if (k === 1) { this.tris.push([a, b, c]); continue; }
      if ((i + k) & 1) this.tris.push([a, b, c], [a, c, d]); else this.tris.push([a, b, d], [b, c, d]);
    }
    for (const [a, b, c] of slabs) { const l = Math.hypot(a - x, b - y) || 1; this.rib([a, b, c], (a - x) / l, (b - y) / l, 1.7 * r.in(0.95, 1.1), false, 1.9); }
    this.crests.push([top]);
  }

  // A free-standing peak with n edges, about as steep as g, and smaller crystals leaning on it.
  pyramid(x, y, z, o = {}) {
    const r = this.r, n = o.n || 4 + Math.floor(r() * 3), a0 = o.a0 ?? r() * 6.283, f = this.floorAt(x, y), hh = z - f, g = o.g || 1.5, feet = [];
    for (let k = 0; k < n; k++) { const a = a0 + (k + r.in(-0.24, 0.24)) * 6.283 / n, l = hh / (g * r.in(0.62, 0.98)); feet.push([x + Math.cos(a) * l, y + Math.sin(a) * l, f - 1]); }
    this.peak([x, y, z], feet, { fold: o.full ? 0 : 0.08 });
    if (hh > 34) for (let i = 0; i < n * (o.crystals ?? 1); i++) {   // their points at any height
      const b = a0 + (i + r()) * 6.283 / n, d = r.in(0.25, 0.7) * hh / (g * 0.85), zt = Math.min(z - hh * 0.2, z - g * 0.85 * d + r.in(1, 3 + hh * 0.08));
      this.rib([x + Math.cos(b) * d, y + Math.sin(b) * d, zt], Math.cos(b), Math.sin(b), g * r.in(0.85, 1.1), false, g * 1.15);
    }
  }
}

// The highest wedge at every point of a raster: out[j * w + i] for x = x0 + i * c, y = y0 + j * c. Cells no wedge reaches
// keep their value. floor(x, y) − slack bounds how far down a wedge is followed.
export function splat(segs, out, { x0, y0, c, w, h }, low) {
  for (const [ax, ay, az, bx, by, bz, mL, mR, cap] of segs) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, L = Math.sqrt(L2) || 1e-6, top = Math.max(az, bz), m = Math.min(mL, mR), rad = Math.max(0, top - low) / m;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - rad - x0) / c)), i1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + rad - x0) / c));
    const j0 = Math.max(0, Math.floor((Math.min(ay, by) - rad - y0) / c)), j1 = Math.min(h - 1, Math.ceil((Math.max(ay, by) + rad - y0) / c));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + i * c - ax, py = y0 + j * c - ay; let t = (px * dx + py * dy) / (L2 || 1e-9);
      const s = (dx * py - dy * px) / L, mm = s >= 0 ? mL : mR; let hh;   // s > 0: left of the line
      hh = (t <= 0 ? az + cap * t * L : t >= 1 ? bz - cap * (t - 1) * L : az + (bz - az) * t) - mm * Math.abs(s);
      const k = j * w + i; if (hh > out[k]) out[k] = hh;
    }
  }
}

// The finished network, indexed so that one height is quick to ask for: each cell keeps only the wedges that can be the
// highest somewhere in it. at(x, y): the highest wedge there, or -99 where none stands above `low`.
const BLOCK = 8, NONE = new Uint16Array(0);
const PACKED = ['cell', 'n', 'S', 'D', 'x0', 'y0', 'x1', 'y1', 'w', 'h', 'bw', 'first', 'list', 'grow', 'span', 'start2', 'list2'];
export class Relief {
  constructor(segs, low, cell = 20, tris = []) {
    const n = segs.length, S = this.S = new Float64Array(n * 11); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    this.cell = cell; this.n = n;
    const box = new Float64Array(n * 4);
    segs.forEach(([ax, ay, az, bx, by, bz, mL, mR, cap], k) => {
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-6, rad = Math.max(0, Math.max(az, bz) - low(ax, ay) + 34) / Math.min(mL, mR);   // 34: the plains beside the range lie lower
      S.set([ax, ay, az, dx, dy, bz - az, 1 / (L * L), 1 / L, mL, mR, cap], k * 11);
      box.set([Math.min(ax, bx) - rad, Math.min(ay, by) - rad, Math.max(ax, bx) + rad, Math.max(ay, by) + rad], k * 4);
      x0 = Math.min(x0, box[4 * k]); y0 = Math.min(y0, box[4 * k + 1]); x1 = Math.max(x1, box[4 * k + 2]); y1 = Math.max(y1, box[4 * k + 3]);
    });
    const m = tris.length, D = this.D = new Float64Array(m * 9), tb = new Float64Array(m * 4);   // flat triangles: a corner, the two edges from it (for the inside test) and the plane
    tris.forEach(([a, b, c], k) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - a[0], vy = c[1] - a[1], det = ux * vy - uy * vx, i = Math.abs(det) < 1e-9 ? 0 : 1 / det;
      D.set([a[0], a[1], a[2], vy * i, -vx * i, -uy * i, ux * i, b[2] - a[2], c[2] - a[2]], k * 9); if (!i) D[k * 9] = 1e12;
      tb.set([Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1])], k * 4);
      x0 = Math.min(x0, tb[4 * k]); y0 = Math.min(y0, tb[4 * k + 1]); x1 = Math.max(x1, tb[4 * k + 2]); y1 = Math.max(y1, tb[4 * k + 3]);
    });
    this.x0 = x0; this.y0 = y0; this.x1 = x1; this.y1 = y1; const w = this.w = n ? Math.ceil((x1 - x0) / cell) + 1 : 0, h = this.h = n ? Math.ceil((y1 - y0) / cell) + 1 : 0;
    // Which wedges a cell needs is worked out when somebody first asks for a height in it (`sift`): most of the world's cells are never asked for, since the baked mesh has their
    // heights (tileMesh.js). Until then the wedges wait in coarse squares of BLOCK × BLOCK cells.
    this.low = low; this.cells = new Array(w * h); const bw = this.bw = Math.ceil(w / BLOCK) || 0, bh = Math.ceil(h / BLOCK) || 0, first = this.first = new Uint32Array(bw * bh + 1);
    this.grow = Float64Array.from(segs, (s, k) => Math.hypot(Math.max(s[6], s[7], s[8] || 0), s[5] - s[2] ? (s[5] - s[2]) * S[11 * k + 7] : 0) * cell * Math.SQRT1_2);
    this.span = new Int32Array(n * 4);
    for (let k = 0; k < n; k++) {
      const i0 = Math.max(0, Math.floor((box[4 * k] - x0) / cell)), i1 = Math.min(w - 1, Math.floor((box[4 * k + 2] - x0) / cell)), j0 = Math.max(0, Math.floor((box[4 * k + 1] - y0) / cell)), j1 = Math.min(h - 1, Math.floor((box[4 * k + 3] - y0) / cell));
      this.span.set([i0, i1, j0, j1], k * 4); for (let j = Math.floor(j0 / BLOCK); j <= j1 / BLOCK; j++) for (let i = Math.floor(i0 / BLOCK); i <= i1 / BLOCK; i++) first[j * bw + i + 1]++;
    }
    for (let b = 0; b < bw * bh; b++) first[b + 1] += first[b]; const next = first.slice(), list = this.list = new Uint16Array(first[bw * bh]), P = this.span;   // a square's wedges: list[first[b]] … list[first[b + 1] - 1]
    for (let k = 0; k < n; k++) for (let j = Math.floor(P[4 * k + 2] / BLOCK); j <= P[4 * k + 3] / BLOCK; j++) for (let i = Math.floor(P[4 * k] / BLOCK); i <= P[4 * k + 1] / BLOCK; i++) list[next[j * bw + i]++] = k;
    const cnt = this.start2 = new Uint32Array(w * h + 1), over = (k, f) => { for (let j = Math.floor((tb[4 * k + 1] - y0) / cell); j <= (tb[4 * k + 3] - y0) / cell; j++) for (let i = Math.floor((tb[4 * k] - x0) / cell); i <= (tb[4 * k + 2] - x0) / cell; i++) f(j * w + i); };
    for (let k = 0; k < m; k++) over(k, c => cnt[c + 1]++); for (let c = 0; c < w * h; c++) cnt[c + 1] += cnt[c];
    const fill = cnt.slice(); this.list2 = new Uint16Array(cnt[w * h]); for (let k = 0; k < m; k++) over(k, c => { this.list2[fill[c]++] = k; });
  }
  // The wedges that can be the highest somewhere in a cell: each falls by at most its steepest slope over the half diagonal, so one that is lower at the middle than the best by more
  // than both can make up never shows there.
  sift(c, i, j) {
    const b = Math.floor(j / BLOCK) * this.bw + Math.floor(i / BLOCK), B = this.list, end = this.first[b + 1]; let q = this.first[b]; if (q === end) return (this.cells[c] = NONE);
    const x = this.x0 + (i + 0.5) * this.cell, y = this.y0 + (j + 0.5) * this.cell, P = this.span, l = []; let floor = NaN, best = -1e9;
    for (; q < end; q++) {
      const k = B[q], o = 4 * k; if (i < P[o] || i > P[o + 1] || j < P[o + 2] || j > P[o + 3]) continue; const z = this.wedge(k, x, y), g = this.grow[k]; if (z + g < 0) continue;
      if (floor !== floor) floor = this.low(x, y) - 1; if (z + g < floor) continue; l.push([k, z, g]); best = Math.max(best, z - g);
    }
    return (this.cells[c] = l.length ? Uint16Array.from(l.filter(e => e[1] + e[2] >= best).sort((a, b) => b[1] - a[1]), e => e[0]) : NONE);
  }
  // All there is to know of it, as plain numbers for another thread; `Relief.from` makes it again there. (The cells are sifted anew: the same wedges come out.)
  pack() { const o = {}; for (const k of PACKED) o[k] = this[k]; return o; }
  static from(o, low) { const r = Object.assign(Object.create(Relief.prototype), o); r.low = low; r.cells = new Array(r.w * r.h); return r; }
  wedge(k, x, y) {
    const S = this.S, o = k * 11, dx = S[o + 3], dy = S[o + 4], px = x - S[o], py = y - S[o + 1], t = (px * dx + py * dy) * S[o + 6];
    const s = (dx * py - dy * px) * S[o + 7], m = s >= 0 ? S[o + 8] : S[o + 9];
    return (t <= 0 ? S[o + 2] + S[o + 10] * t / S[o + 7] : t >= 1 ? S[o + 2] + S[o + 5] - S[o + 10] * (t - 1) / S[o + 7] : S[o + 2] + S[o + 5] * t) - m * (s < 0 ? -s : s);
  }
  at(x, y) {
    const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((y - this.y0) / this.cell); if (i < 0 || j < 0 || i >= this.w || j >= this.h) return -99;
    const c = j * this.w + i, l = this.cells[c] || this.sift(c, i, j); let h = -99;
    for (let q = 0; q < l.length; q++) { const z = this.wedge(l[q], x, y); if (z > h) h = z; }
    for (let q = this.start2[c], e2 = this.start2[c + 1], D = this.D; q < e2; q++) {
      const o = this.list2[q] * 9, px = x - D[o], py = y - D[o + 1], u = px * D[o + 3] + py * D[o + 4], v = px * D[o + 5] + py * D[o + 6]; if (u < -1e-7 || v < -1e-7 || u + v > 1.0000002) continue;
      const z = D[o + 2] + u * D[o + 7] + v * D[o + 8]; if (z > h) h = z;
    }
    return h;
  }
}
