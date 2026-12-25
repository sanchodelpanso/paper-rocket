// Is there room for a house? For the places that fill streets and old towns with houses (`fill`, `pack` in their files): hundreds of houses, and ten tries or more for each of them, at every start of the game.
// So what stands already is kept by squares of ground, and a try looks only at what stands close by. The answers are the same as from asking all of them, and no chance is drawn here: every house stays where it was.
const CELL = 16, RAD = Math.PI / 180, { min, max, abs, hypot, floor } = Math;

// Things that stand, in a list that only grows (whoever has the list may add to it): some(u0, v0, u1, v1, test) asks those whose box may touch that box. boxOf(thing) → [u0, v0, u1, v1].
class Standing {
  constructor(list, boxOf) { this.list = list; this.boxOf = boxOf; this.n = 0; this.cells = new Map(); }
  some(u0, v0, u1, v1, test) {
    if (this.list.length < this.n) { this.n = 0; this.cells.clear(); }
    for (; this.n < this.list.length; this.n++) { const t = this.list[this.n], b = this.boxOf(t); for (let i = floor(b[0] / CELL); i <= floor(b[2] / CELL); i++) for (let j = floor(b[1] / CELL); j <= floor(b[3] / CELL); j++) { const k = i * 4096 + j, c = this.cells.get(k); if (c) c.push(t); else this.cells.set(k, [t]); } }
    for (let i = floor(u0 / CELL); i <= floor(u1 / CELL); i++) for (let j = floor(v0 / CELL); j <= floor(v1 / CELL); j++) { const c = this.cells.get(i * 4096 + j); if (c) for (const t of c) if (test(t)) return true; }
    return false;
  }
}
const known = new WeakMap(), standing = (list, boxOf) => { let s = known.get(list); if (!s) known.set(list, s = new Standing(list, boxOf)); return s; };   // one list goes through several fills

// Houses turned any way along streets. streets: [{ p: line, h: half its width, f: lineAt }]; keep(u, v): may something be built; up(u, v): the ground; voids: [[u, v, wide, deep, turn]…]; B: the houses that stand
// ({ u, v, R, P, c, s } each); fall: how much the ground may drop under one. → fits(u, v, turn, width, depth): the house as B wants it, or null.
export function houseFits({ streets, keep, up, voids, B, fall }) {
  const S = streets.map(k => { const U = k.p.map(q => q[0]), V = k.p.map(q => q[1]); return { f: k.f, h: k.h - 0.05, u0: min(...U) - k.h, u1: max(...U) + k.h, v0: min(...V) - k.h, v1: max(...V) + k.h }; });
  const holes = voids.map(([a, b, w, d, turn = 0]) => ({ a, b, w: w / 2, d: d / 2, c: Math.cos(turn * RAD), s: Math.sin(turn * RAD) })), stand = standing(B, b => [b.u - b.R, b.v - b.R, b.u + b.R, b.v + b.R]);
  const inHole = (u, v) => { for (const o of holes) { const x = u - o.a, y = v - o.b; if (max(abs(x * o.c + y * o.s) - o.w, abs(-x * o.s + y * o.c) - o.d) < 0) return true; } return false; };
  const onStreet = (u, v) => { for (const k of S) if (u > k.u0 && u < k.u1 && v > k.v0 && v < k.v1 && k.f(u, v) < k.h) return true; return false; };
  const apart = (P, Q, c, s) => { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of P) { const q = p[0] * c + p[1] * s; if (q < a0) a0 = q; if (q > a1) a1 = q; } for (const p of Q) { const q = p[0] * c + p[1] * s; if (q < b0) b0 = q; if (q > b1) b1 = q; } return a1 < b0 + 0.15 || b1 < a0 + 0.15; };
  return (u, v, t, w, d) => {
    if (inHole(u, v)) return null;   // the quick questions first: most tries fail
    const c = Math.cos(t * RAD), s = Math.sin(t * RAD), R = hypot(w, d) / 2, P = CORNERS.map(([a, b]) => [u + a * w / 2 * c - b * d / 2 * s, v + a * w / 2 * s + b * d / 2 * c]);
    for (const q of P) if (inHole(q[0], q[1]) || onStreet(q[0], q[1])) return null;
    if (stand.some(u - R, v - R, u + R, v + R, b => hypot(u - b.u, v - b.v) < R + b.R && !(apart(P, b.P, c, s) || apart(P, b.P, -s, c) || apart(P, b.P, b.c, b.s) || apart(P, b.P, -b.s, b.c)))) return null;
    if (!keep(u, v)) return null; for (const q of P) if (!keep(q[0], q[1])) return null;
    let low = up(u, v), high = low; for (const q of P) { const h = up(q[0], q[1]); if (h < low) low = h; if (h > high) high = h; if (high - low > fall) return null; }
    return { u, v, c, s, P, R };
  };
}
const CORNERS = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];

// Blocks that all stand square in one frame: B holds [x, y, width, depth] each. → taken(x, y, width, depth): does one of them come nearer than `gap` to the side or `lane` in front and behind?
export function blockTaken(B, gap, lane) {
  const stand = standing(B, o => [o[0] - o[2] / 2, o[1] - o[3] / 2, o[0] + o[2] / 2, o[1] + o[3] / 2]);
  return (x, y, w, d) => stand.some(x - w / 2 - gap - 0.01, y - d / 2 - lane - 0.01, x + w / 2 + gap + 0.01, y + d / 2 + lane + 0.01, o => abs(o[0] - x) < (o[2] + w) / 2 + gap && abs(o[1] - y) < (o[3] + d) / 2 + lane);
}

// Plots [u, v, width, depth, turn] in a list that only grows. pts(plot) → points round its edge. → clash(plot, its points): does a point of one lie in another (more than 5 cm)?
export function plotTaken(put, pts) {
  const kept = new Map(), more = q => { let k = kept.get(q); if (!k) kept.set(q, k = { P: pts(q), F: frame(q) }); return k; }, reach = q => hypot(q[2], q[3]) / 2, stand = standing(put, q => { const R = reach(q); return [q[0] - R, q[1] - R, q[0] + R, q[1] + R]; });
  const frame = ([a, b, w, d, turn = 0]) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD); return (u, v) => { const x = u - a, y = v - b; return max(abs(x * c + y * s) - w / 2, abs(-x * s + y * c) - d / 2) <= -0.05; }; };
  return (q, P) => { const own = frame(q), R = reach(q); return stand.some(q[0] - R, q[1] - R, q[0] + R, q[1] + R, o => { const k = more(o); for (const e of P) if (k.F(e[0], e[1])) return true; for (const e of k.P) if (own(e[0], e[1])) return true; return false; }); };
}
