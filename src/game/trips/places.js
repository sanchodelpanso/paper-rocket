// Where the jet lands on its way round the Earth: one strip at every stop, all in one place, because one flight ends where the next one begins.
// [lat, lon] is the strip's middle, `to` the bearing on which one lands (and takes off again); the apron with the hut lies on the right of it. Drawn by view/airfield.js (look: colours, hut, what stands about).
import { dirOfGeo } from '../../sim/planet.js';
import { cross, dot, field, toward, unit } from '../planeFlight.js';

const D2R = Math.PI / 180;
// The level direction at a place that points to a bearing (0 north, 90 east).
export function heading(dir, deg) { const n = toward(dir, [...dirOfGeo(89.99, 0)]), e = cross(n, dir), c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return unit(n.map((x, i) => x * c + e[i] * s)); }
// The bearing of a level direction.
export function bearing(dir, way) { const n = toward(dir, [...dirOfGeo(89.99, 0)]), e = cross(n, dir); return (Math.atan2(dot(way, e), dot(way, n)) / D2R + 360) % 360; }
const strip = (id, name, lat, lon, to, o = {}) => { const dir = dirOfGeo(lat, lon); return field({ id, name, dir, way: heading(dir, to), length: 420, width: 34, lat, lon, to, ...o }); };

export const SF = strip('sf', 'SAN FRANCISCO', 36.43, -123.8, 330, { look: { a: '#c8452f', b: '#fff6e6', wall: '#f6efe0', roof: '#c8452f', hut: 'gable', awning: true, coat: '#4f9a63', hair: '#e8e4da', word: ['SAN', 'FRANCISCO'], more: ['table', 'crates'] } });
export const NY = strip('ny', 'NEW YORK', 40.2, -69.87, 80, { look: { a: '#f0b92a', b: '#2b2f3a', wall: '#a8523c', roof: '#3a3f4c', hut: 'flat', coat: '#2f5f9e', hair: '#2b211c', word: ['NEW', 'YORK'], more: ['drums'] } });
export const LONDON = strip('lon', 'LONDON', 50.07, -2, 100, { look: { a: '#b3282d', b: '#f6efe0', wall: '#8f4a38', roof: '#4b5563', hut: 'gable', awning: true, coat: '#8a9a4a', hair: '#e8e4da', word: ['LONDON'], more: ['table'] } });
export const BARCELONA = strip('bcn', 'BARCELONA', 41, 3.4, 240, { length: 340, width: 30, look: { a: '#e0a22b', b: '#c0392b', wall: '#f3dfb8', roof: '#c96a3c', hut: 'flat', awning: true, coat: '#e0a22b', hair: '#3a2a20', word: ['HOLA'], wordAt: 68, more: ['table'] } });
export const TROMSO = strip('tos', 'TROMSØ', 70.55, 19.66, 60, { look: { a: '#c0453c', b: '#f4f7fb', wall: '#b23a30', roof: '#e8eef5', hut: 'gable', coat: '#c0453c', hair: '#e9cf8a', word: ['TROMSØ'], more: ['crates', 'drums'] } });
export const KILI = strip('kili', 'KILIMANJARO', -5.2, 36.6, 60, { kind: 'earth', length: 440, width: 30, look: { a: '#3f8f4f', b: '#f2c230', wall: '#e6c79a', roof: '#a9803f', hut: 'thatch', coat: '#e07b2a', hair: '#1f1713', skin: '#8a5a3a', more: ['sacks', 'crates'] } });
export const SYDNEY = strip('syd', 'SYDNEY', -33.9, 152.9, 207, { look: { a: '#1f7fa8', b: '#fff6e6', wall: '#f7f3e6', roof: '#ffffff', hut: 'round', coat: '#e0c040', hair: '#6b4630', word: ['SYDNEY'], more: ['drums'] } });
export const EASTER = strip('ei', 'RAPA NUI', -25.6, -110.3, 60, { look: { a: '#8a4a2c', b: '#f4e6c4', wall: '#e9d5a8', roof: '#8f7a45', hut: 'thatch', coat: '#c0452f', hair: '#241a15', skin: '#b87f55', word: ['RAPA', 'NUI'], more: ['drums'] } });
export const STOPS = { sf: SF, ny: NY, lon: LONDON, bcn: BARCELONA, tos: TROMSO, kili: KILI, syd: SYDNEY, ei: EASTER };
