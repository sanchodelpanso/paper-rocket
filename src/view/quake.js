// The shaking of a camera (a launch, a crash): a movement, not a new random place in every picture. Random places are noise, and at 120 pictures a second everything on the screen only looks blurred and broken.
// Three slow waves for each direction, none faster than about 9 a second: at 60 pictures a second each swing is still drawn as one.
const WAVES = [[31, 0, 47, 1.7, 13, 4], [37, 2.1, 53, 0.4, 17, 1], [29, 4.4, 43, 3.1, 11, 5.2]];
// t: seconds, k: how far it goes (metres, each way, about as far as `(Math.random() - 0.5) * 2 * k` did) → v: [x, y, z]
export const quake = (t, k, v = [0, 0, 0]) => { for (let i = 0; i < 3; i++) { const [a, b, c, d, e, f] = WAVES[i]; v[i] = k * (0.45 * Math.sin(t * a + b) + 0.3 * Math.sin(t * c + d) + 0.35 * Math.sin(t * e + f)); } return v; };
