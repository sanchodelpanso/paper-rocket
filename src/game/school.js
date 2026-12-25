// The first flight (the start of Mission 1 in easy flying): a round over the home field, one new thing at a time. Hold the button; up; a wide hoop to the left, one to the right, one higher, one lower; and
// the arrows lead down to the strip. Each hoop appears ahead of the plane, wherever that is, so nobody has to turn round for it: who misses one finds it waiting a little farther on, and a little easier.
import { R, WATER, heightDir } from '../sim/planet.js';
import { HOME, ahead, cross, dot, list } from './planeFlight.js';
import { courseOf, level } from './way.js';
import { ASK } from './guide.js';
import { homeLane } from './mission1.js';

// turn: how far to the left (−: right) the hoop stands · wide: which way it faces · far: metres ahead · rise: metres higher
const STEPS = [
  { act: 'left', text: { es: '¡Izquierda!', en: 'Left!' }, turn: 26, wide: 26, far: 390 }, { act: 'right', text: { es: '¡Derecha!', en: 'Right!' }, turn: -26, wide: -26, far: 390 },
  { act: 'up', text: { es: 'Más alto', en: 'Higher' }, turn: 0, wide: 0, far: 300, rise: 24 }, { act: 'down', text: { es: 'Más bajo', en: 'Lower' }, turn: 0, wide: 0, far: 300, rise: -22 },
];
const HOMEWARD = { es: 'Seguí las flechas a casa', en: 'Follow the arrows home' }, WIDE = 15;
const turned = (f, u, deg) => { const a = deg * Math.PI / 180, l = cross(u, f); return level([0, 1, 2].map(i => f[i] * Math.cos(a) + l[i] * Math.sin(a)), u); };   // + = to the left

export class School {
  constructor(m) { this.m = m; this.i = 0; this.goal = null; this.tries = 0; this.air = 0; this.shown = 0; this.does = 0; this.homeT = 0; this.passed = 0; }
  get count() { return STEPS.length; }
  put(P) {
    const S = STEPS[this.i], u = list(P.up), f = courseOf(P), k = 0.72 ** this.tries; let c = null, top = 1e9;
    for (const more of S.turn ? [0, 12, 24, -12] : [0, 20, -20, 40, -40]) {   // never toward a hill: then a little more to the side
      const p = ahead(u, turned(f, u, S.turn * k + more * (Math.sign(S.turn) || 1)), S.far), way = level(f, p); let high = WATER; for (const d of [-200, -130, -60, -30, 0, 30, 60, 130, 200]) high = Math.max(high, heightDir(...ahead(p, way, d)));
      if (high < top - 6) { top = high; c = p; } if (top < 22) break;
    }
    const alt = Math.max(top + 21, S.rise ? P.alt + S.rise * k : Math.min(Math.max(P.alt, 30), 55));
    this.goal = { c, n: level(turned(level(f, c), c, S.wide * k), c), alt, r: WIDE + Math.min(this.tries, 3) * 3, i: this.i, line: 0.25, easier: 1 + Math.min(this.tries, 3), school: true }; this.prev = null; this.f0 = f; this.alt0 = P.alt; this.does = 0; this.shown = 0; this.lost = 0; this.m.emit('gate', this.goal);
  }
  fly(h, P) {
    const g = this.goal; this.air += h; if (!g) { if (this.air > 0.4 && !this.m.said.has('fly1')) { this.m.said.add('fly1'); this.m.tell('fly1'); } if (this.air > 2.4 && P.agl > 14) this.put(P); return; }
    if (g.lane) { this.homeT += h; return; }
    const r = R + g.alt, p = P.p, dx = p.x - g.c[0] * r, dy = p.y - g.c[1] * r, dz = p.z - g.c[2] * r, side = dx * g.n[0] + dy * g.n[1] + dz * g.n[2], D = Math.hypot(dx, dy, dz);
    if (this.prev != null && this.prev < 0 && side >= 0 && D < 60) { const off = Math.sqrt(Math.max(0, D * D - side * side)); return this.done(off < g.r - 0.8, P, off); }
    if (side > 15 || D > STEPS[this.i].far * 1.45) return this.done(false, P);
    this.prev = side;
  }
  done(ok, P, off) {
    this.m.emit('ring', { i: this.i, ok, school: true, goal: this.goal, off: Math.round(off || 0) }); if (!ok) { this.tries++; return this.put(P); }
    this.tries = 0; this.passed++; if (++this.i < STEPS.length) return this.put(P);
    this.goal = homeLane(); this.shown = this.does = 0; this.m.emit('gate', this.goal); this.m.tell('back1');
  }
  // Has the player begun to do it? Then the picture of the key goes away. It comes back for one who flies the wrong way for a while.
  watch(P, d) {
    const g = this.goal; if (!g || this.m.phase !== 'air') return; this.shown += d;
    if (g.lane) return; const S = STEPS[this.i], f = courseOf(P), u = list(P.up), H = this.m.wish;
    if (S.rise ? (P.alt - this.alt0) * Math.sign(S.rise) > 6 : Math.sign(S.turn) * Math.asin(dot(cross(level(this.f0, u), f), u)) * 57.3 > 11) this.does = 9; else if (H && (S.act === 'left' && H.x < -0.3 || S.act === 'right' && H.x > 0.3 || S.act === 'up' && H.y > 0.3 || S.act === 'down' && H.y < -0.3)) this.does += d;
  }
  asking(P, W) {
    const g = this.goal, m = this.m; if (!g) return null; if (g.lane) return this.homeT < 6 ? { act: 'path', text: HOMEWARD } : W?.on && W.total < 700 && W.total > 420 ? { act: 'path', text: ASK.land } : m.astray(W);
    const S = STEPS[this.i]; if (this.does < 0.7) return { act: S.act, text: S.text }; return m.astray(W, 2.2);
  }
  // Down again, at home. Beto says two things, the plane stands ready for the south, and nothing of all this counts for the stamps.
  over(P) {
    const m = this.m; m.visit([{ wait: 0.4 }, { tell: 'land1' }, { tell: 'box1' }, { jump: () => m.stand(P, HOME, 1) }], () => { m.school = null; m.flown = false; m.phase = 'ground'; m.saidAt = -99; m.told = null; m.rested = m.t; m.stalls = 0; m.mark(P, { on: 'home' }); m.emit('schooled'); });
  }
  target() { return this.goal && !this.goal.lane ? this.goal.c.map(v => v * (R + this.goal.alt)) : [0, R + 2, 0]; }
}
