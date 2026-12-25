// Whom the Lantern can hear. Radio goes straight on, so the curve of the Earth hides everybody beyond the horizon: the higher it hangs, the more of the world lies in front of it.
import { R } from '../../sim/size.js';
export const SHIPS = 200;   // ships and planes under way, spread over the whole world
// At this moment, h metres up: the share of the globe inside its horizon.
export const heardAt = h => Math.round(SHIPS * (1 - R / (R + Math.max(0, h))) / 2);
// Everybody it has passed after this many laps: a belt round the world, as wide as it can see.
export const heardOn = (h, laps) => { const c = R / (R + Math.max(0, h)), s = Math.sqrt(1 - c * c); return Math.round(SHIPS * Math.min(s, (1 - c) / 2 + s * laps)); };
