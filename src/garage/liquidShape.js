// The inside of every rocket nozzle in the lessons (docs/plan/9 Garage and lessons.md): a chamber, the throat at x = 0, a bell that ends at xe. Pure numbers, metres; the gas flows along +x.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), s3 = t => t * t * (3 - 2 * t);
export const SHORT = 0.35, MEDIUM = 1.0, WIDE = 2.2, BACK = -1.5, PC = 24.7;   // where the bells end, where the chamber begins; the chamber's pressure (atmospheres)
export const radiusAt = x => x < -0.62 ? 0.42 : x < 0 ? 0.18 + 0.24 * s3(clamp(-x / 0.62, 0, 1)) : 0.18 + 0.70 * x / (1 + 0.55 * x);
export const whereWide = r => (r - 0.18) / (0.70 - 0.55 * (r - 0.18));   // how long the bell is where it is r wide
export function contour(xe = SHORT) { const P = []; for (let i = 0; i < 9; i++) P.push([BACK + i * 0.1, 0, i ? 0.42 : 0.41]); for (let i = 0; i <= 14; i++) { const x = -0.62 + i * 0.62 / 14; P.push([x, 0, radiusAt(x)]); } for (let i = 1; i <= 24; i++) { const x = xe * i / 24; P.push([x, 0, radiusAt(x)]); } return P; }
