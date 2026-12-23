// A small rocket engine with three bells to choose from, burning in air of any thickness: from the ground to space.
// Pure numbers in SI units, no three.js: garage/lessons/vacuum.js shows them, Node can run them.
//
// The gas flows as an ideal one (isentropic, gamma 1.2): at the throat it goes at the speed of sound, and every place in
// the bell has its own speed and pressure, set only by how much wider than the throat it is. The push on the engine is
//   F = mdot · Ve + (pe - pa) · Ae        (e: at the mouth of the bell, a: the air outside)
// which is the same number as the push on the throat plus (gas inside - air outside) summed along the wall of the bell:
// so the arrows on the wall and the needle of the scale tell the same story (sum() adds them up: 0.01% apart at most).
// Too wide a bell in thick air: the gas gets thinner than the air outside, and where it falls to about 0.36 of it the air
// creeps up along the wall and peels the flame off. From there on the wall feels only that air, a little thinner than outside.
//
// Push in kg          narrow  medium  wide    the winner is ahead by
//   ground, air 1       89.4    84.1   77.4    6%
//   half-way, 0.3       95.5   100.4   95.3    5%
//   space, 0            98.2   109.4  117.4    7%
const g = 1.2, k1 = (g - 1) / 2, ex = (g + 1) / (2 * (g - 1)), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const ATM = 101325, G0 = 9.81;
export const ENGINE = { pc: 25e5, rt: 0.0088, sep: 0.36, back: 0.92 };              // chamber pressure (Pa), throat radius (m), when the flame lets go, the air behind it
export const BELLS = { narrow: { id: 'narrow', eps: 3.5 }, medium: { id: 'medium', eps: 12 }, wide: { id: 'wide', eps: 45 } };   // mouth area / throat area
export const ORDER = ['narrow', 'medium', 'wide'];
const AT = Math.PI * ENGINE.rt ** 2;

// Flow at a Mach number M: area over throat area, pressure over chamber pressure, and the push (momentum + pressure) over pc·At.
export const areaAt = M => (1 / M) * (2 / (g + 1) * (1 + k1 * M * M)) ** ex;
export const pressAt = M => (1 + k1 * M * M) ** (-g / (g - 1));
export const machOfPress = p => Math.sqrt((p ** (-(g - 1) / g) - 1) / k1);
export function machOfArea(eps) { let a = 1, b = 14; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (areaAt(m) < eps) a = m; else b = m; } return (a + b) / 2; }
const CG = Math.sqrt(2 * g * g / (g - 1) * (2 / (g + 1)) ** ((g + 1) / (g - 1)));
const cfVac = eps => { const p = pressAt(machOfArea(eps)); return CG * Math.sqrt(1 - p ** ((g - 1) / g)) + p * eps; };   // push in a vacuum, over pc·At
// Exhaust speed (m/s) at the mouth, for kerosene-like gas at about 3300 K.
export const speedAt = M => M * Math.sqrt(g * 378 * 3300 / (1 + k1 * M * M));

// Everything about one bell in air of pressure pa (in atmospheres): push in newtons and kilograms, the pressure at the
// mouth (atm), whether and where the flame lets go of the wall (eps there), and how it leaves: < 1 squeezed, > 1 swells.
export function thrust(eps, pa) {
  const pc = ENGINE.pc / ATM, M = machOfArea(eps), pe = pressAt(M) * pc, off = pa > 0 && pe < ENGINE.sep * pa;
  const es = off ? Math.min(eps, areaAt(machOfPress(ENGINE.sep * pa / pc))) : eps;
  const c = cfVac(es) - pa / pc * es - (off ? (1 - ENGINE.back) * pa / pc * (eps - es) : 0), F = c * ENGINE.pc * AT;
  return { F, kg: F / G0, pe, M, off, es, match: (off ? ENGINE.sep * pa : pe) / Math.max(pa, 1e-4), speed: speedAt(off ? machOfArea(es) : M) };
}
// The pressure on the inside of the wall (atm) where the bell is eps throats wide.
export function wallPress(at, eps, pa) { const t = thrust(eps, pa); return t.off && at > t.es ? ENGINE.back * pa : pressAt(machOfArea(Math.max(1.0001, at))) * ENGINE.pc / ATM; }
// The same push, added up along the wall: throat first, then ring by ring. For the test.
export function sum(eps, pa, n = 4000) { const pc = ENGINE.pc / ATM, t = thrust(eps, pa); let F = cfVac(1.0001) - pa / pc; for (let i = 0; i < n; i++) { const a = 1 + (eps - 1) * (i + 0.5) / n, p = t.off && a > t.es ? ENGINE.back * pa : pressAt(machOfArea(a)) * pc; F += (p - pa) / pc * (eps - 1) / n; } return F * ENGINE.pc * AT / G0; }
export const best = pa => ORDER.map(id => [id, thrust(BELLS[id].eps, pa).kg]).sort((a, b) => b[1] - a[1]);

// ---------- The jar: an air pump that takes out a share of what is left at every turn, and a valve that lets air in ----------
export class Jar {
  constructor() { this.pa = 1; this.stop = 0; this.goal = null; }
  // The needle rests a moment at each mark on its way past, so that "half-way" is easy to hit.
  move(to, dt, marks) { const a = this.pa; if (this.stop > 0) { this.stop -= dt; return false; } for (const m of marks) if ((a > m + 1e-6 && to <= m) || (a < m - 1e-6 && to >= m)) { this.pa = m; this.stop = 1.1; return m; } this.pa = to; return false; }
  pump(turns, dt, marks = [0.3]) { if (turns <= 0) return false; const to = this.pa * Math.exp(-0.5 * turns); return this.move(to < 0.012 ? 0 : to, dt, marks); }
  leak(open, dt, marks = [0.3]) { return open > 0 && this.pa < 1 ? this.move(Math.min(1, this.pa + open * dt * 0.5 * Math.sqrt(clamp(1.1 - this.pa, 0.02, 1))), dt, marks) : false; }
}
