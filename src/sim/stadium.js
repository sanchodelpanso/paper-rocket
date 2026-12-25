// The Boca stadium (model: tools/world/matchday.py, boca_stadium) and what the banner mission has to know about it: where it stands, where its stands are, and
// where a seat is. Its long side lies along the runway's line, with the low flat stand toward it, so everyone who takes off or lands looks over into the bowl.
// Stadium frame, metres: x along the pitch (away from the sea, bearing `heading`), y across it, away from the flat stand (which looks along bearing `front`); z up. The middle of the pitch is at PITCH.
import { xyIn, cityOf } from './southamerica.js';

const HX = 30, Y0 = -18, Y1 = 21, RC = 17, MID = -6;                    // as in matchday.py: inside edge of the stands, and the shift that centres the model
export const SEATS = { low: [3, 4, 12, 9.8], high: [10.6, 13, 20, 22] };   // [out, up, out, up]: the yellow and the blue stand
export const STADIUM = {
  at: [-36.656, -61.028], heading: 22, front: 112, size: [104, 74], top: 24, PITCH: [0, 1.5 + MID, 0.3], HX: 26, HY: 16.6, level: 4,   // level: the height its foot stands on, set by view/citySets.js
  // The piece of ground no street may cross, for the planner: [x, y, width, depth, turn] in the frame of its city.
  ground(c) { const [x, y] = xyIn(c, ...this.at); return [x, y, this.size[0] + 14, this.size[1] + 14, (90 - this.heading) * Math.PI / 180]; },
};
// A point on the inside edge of the curved stands, t = 0 (left end) … 1 (right end), and the way out from the pitch there: [x, y, nx, ny].
export function rimAt(t) {
  const a = Y1 - RC - Y0, b = RC * Math.PI / 2, c = 2 * (HX - RC), all = 2 * a + 2 * b + c; let s = t * all;
  if (s < a) return [-HX, Y0 + s + MID, -1, 0]; s -= a;
  if (s < b) { const q = s / RC; return [-HX + RC - RC * Math.cos(q), Y1 - RC + RC * Math.sin(q) + MID, -Math.cos(q), Math.sin(q)]; } s -= b;
  if (s < c) return [-HX + RC + s, Y1 + MID, 0, 1]; s -= c;
  if (s < b) { const q = s / RC; return [HX - RC + RC * Math.sin(q), Y1 - RC + RC * Math.cos(q) + MID, Math.sin(q), Math.cos(q)]; } s -= b;
  return [HX, Y1 - RC - s + MID, 1, 0];
}
// The height of the building at a place of its frame: what one would bump into from above. 0 outside.
export function topAt(x, y) {
  const q = y - MID, ax = Math.abs(x);
  if (q < Y0 - 2.5) return ax < 35 && q > -30 ? (ax > 27.5 ? 28 : 22) : ax < 24 && q > -32 ? 38 : 0;   // the flat stand, its two towers and the masts behind it
  let r;                                                                                              // how far out from the inside edge of the curved stands
  if (q < Y1 - RC || ax < HX - RC) r = Math.max(ax - HX, q - Y1); else r = Math.hypot(ax - (HX - RC), q - (Y1 - RC)) - RC;
  if (r < 0) return 0.3; if (r > 22.5) return 0;
  return r < 10 ? 2.2 + r * 0.8 : r < 19 ? 12.5 + (r - 10) : 27.5;                                    // the yellow stand, the blue one, the rim with its floodlights
}
