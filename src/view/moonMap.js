// The map of the whole Moon, height and brightness, a dot at a time: made by the ground workers (tileWorker.js), or in small slices by the game (MoonMap in moonView.js). Only three's core by its path here.
import { DataUtils } from '../../vendor/three/three.core.js';
import { moonHeight, moonTone } from '../sim/moon.js';

export const MAP_W = 1024, MAP_H = 512;
// Dots from … to − 1 of the map, two half floats each, into out from its start on.
export function moonDots(from, to, out) {
  const H = DataUtils.toHalfFloat;
  for (let n = from, o = 0; n < to; n++) {
    const i = n % MAP_W, j = (n / MAP_W) | 0, p = ((i + 0.5) / MAP_W - 0.5) * 2 * Math.PI, q = ((j + 0.5) / MAP_H - 0.5) * Math.PI, c = Math.cos(q), d = [Math.cos(p) * c, Math.sin(q), Math.sin(p) * c];
    out[o++] = H(moonHeight(d, 1)); out[o++] = H(moonTone(d, 14));
  }
  return out;
}
