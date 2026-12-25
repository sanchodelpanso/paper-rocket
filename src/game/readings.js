// What the instruments of a rocket flight show: three readings on the pinned card, and the gauges beside the big button.
import { R, smooth } from '../sim/planet.js';
import { len } from '../sim/vec.js';
import { SPACE } from '../sim/orbit.js';
import { m0, clampN } from './flight.js';

const GREEN = '#7cbf63', YELLOW = '#f0c24a', RED = '#d9483b';
const crewed = k => k.has('capsule') || k.has('lander');   // is anybody inside?
const kmh = v => m0(v * 3.6) + ' km/h', dist = h => (Math.abs(h) >= 9950 ? (h / 1000).toFixed(1) + ' km' : m0(h) + ' m');
export function readings(f, show) {
  if (show.inst) return show.inst; const k = f.k, s = k.s, moon = s.body === 'moon', v = moon || k.alt > SPACE ? len(moon && k.mVi ? k.mVi : s.v) : k.speed, up = moon ? -k.vDown : k.vUp;
  f.alt0 ??= s.clamp ? k.alt : 0; const h = k.alt - (f.alt0 && f.local.d < 1500 ? f.alt0 * (1 - smooth(20, 400, k.alt)) : 0);   // on the pad it reads 0; a flight that starts in orbit has no pad to count from
  return [['Altitude', dist(s.landed ? Math.max(0, k.agl) : moon ? k.moonAlt - (k.mGround || 0) : Math.max(0, h)), s.landed || s.clamp ? '' : Math.abs(up) < 1 ? 'level' : up > 0 ? `climbing ${m0(up)} m/s` : `falling ${m0(-up)} m/s`],
    ['Speed', kmh(s.clamp || s.landed ? 0 : v), k.alt > SPACE && !moon ? 'round the Earth' : ''], [crewed(k) ? 'You feel' : 'It feels', (s.clamp || s.landed ? (moon ? 0.2 : 1) : k.gE).toFixed(1) + ' g', k.gE < 0.12 && !s.clamp && !s.landed ? (crewed(k) ? 'you float!' : 'it floats!') : k.gE > 3 && crewed(k) ? 'pressed into the seat' : k.gE > 1.4 ? 'heavy' : '']];
}
export function gaugesOf(f, show) {
  const k = f.k, s = k.s, out = [...(show.gauges || [])];
  if (show.push) { const x = k.q / s.qMax; out.push({ label: 'Air push', v: x / 1.3, zones: [[0, 0.54, GREEN], [0.54, 0.769, YELLOW], [0.769, 1, RED]], mark: 0.769, text: `${Math.round(x * 100)}%`, sub: s.hull < 0.995 ? `hull ${Math.round(s.hull * 100)}%` : x > 0.7 ? 'Max Q!' : 'hull 100%', warn: x > 1 }); }
  if (show.g && !show.chute) { const x = k.gE / (show.g * 1.5); out.push({ label: 'Push on the glass', v: x, zones: [[0, 0.52, GREEN], [0.52, 0.667, YELLOW], [0.667, 1, RED]], mark: 0.667, text: k.gE.toFixed(1) + ' g', sub: `keep under ${show.g} g`, warn: k.gE > show.g }); }
  if (show.chute) { const c = show.chute, x = c.v / (c.max * 2.2), ok = c.v <= c.max; out.push({ label: 'Fall speed', v: c.open ? clampN(k.speed / (c.max * 2.2), 0, 1) : x, zones: [[0, 0.4545, GREEN], [0.4545, 0.6, YELLOW], [0.6, 1, RED]], mark: 0.4545, text: kmh(k.speed), sub: c.open ? 'the cloth holds you' : !ok ? 'too fast to open!' : c.early ? 'slow, but still too high' : 'safe to open' }); }
  return out;
}
export { GREEN, YELLOW, RED, kmh, dist, R };
