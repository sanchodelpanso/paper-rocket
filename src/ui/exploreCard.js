// The card of the free camera: how high, over what, which way you face; above the Earth, in space and on the Moon.
import * as THREE from 'three';
import { R, WATER, biome, clamp, geoOfDir, heightDir, seaIce } from '../sim/planet.js';
import { space, sunDir } from '../sim/celestial.js';
import { RM, moonLatLon, moonPlace } from '../sim/moon.js';
import { bearingOf, placeOfDir, pointOf } from '../sim/countries.js';
import { LANG, t as tongue, windOf } from '../story/lang.js';
import { placeEs } from '../story/placesEs.js';

const $ = id => document.getElementById(id);
const OVER = { sea: 'the sea', beach: 'a beach', snow: 'snow and ice', rock: 'mountains', desert: 'desert', steppe: 'dry grassland',
  tundra: 'tundra', boreal: 'pine forest', rain: 'rainforest', steep: 'hills', wheat: 'fields', meadow: 'meadows', lake: 'fresh water', forest: 'forest' };
const SPACE = 27000, SPACE_MOON = 5000;   // above these heights the card says "space" (the title screen looks from 26 km)
const metres = m => `${Math.round(m).toLocaleString('en')} m`, km = m => `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`, deg = (v, p, n) => `${Math.abs(v).toFixed(1)}°\u00a0${v < 0 ? n : p}`;
const set = (id, text) => { const e = $(id), t = tongue(text); if (e.textContent !== t) e.textContent = t; };

export class ExploreCard {
  constructor(free, touch) { this.free = free; this.touch = touch; this.t = 0; }
  // The button: fly to the other one, or stop on the way.
  get goal() { return this.free.distMoon < 12000 ? 'earth' : 'moon'; }
  press() { const f = this.free; if (f.trip) f.trip = null; else f.go(this.goal); this.t = 0; }
  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = 0.2;
    const f = this.free, b = f.body(), moon = b.name === 'moon', open = b.alt > (moon ? SPACE_MOON : SPACE);
    set('bMoon', tongue(f.trip ? 'Stop here' : this.goal === 'earth' ? 'Fly to the Earth' : 'Fly to the Moon') + (this.touch ? '' : ' (M)')); $('xaim').hidden = !!f.trip;
    const look = f.locked ? '[Mouse] Point the way' : f.lockable ? '[Click] Steer with the mouse' : '[Drag] Point the way';
    set('xkeys', this.touch ? 'Drag to look · stick to fly where you look · pinch: closer, farther'
      : `${look} · [W/S] Fly there, or back · [A/D] Sideways · [Q/E] Down / up · [Shift] Faster · [M] Moon or Earth · [C] Back${f.locked ? ' · [Esc] Free the mouse' : ''}`);
    if (open) return this.space(f, b, moon);
    if (moon) {
      const [la, lo] = moonLatLon(b.d), p = moonPlace(b.d), v = a => new THREE.Vector3(...a).applyQuaternion(f.moon.q), flat = f.dir.addScaledVector(b.up, -f.dir.dot(b.up));
      const n = v([0, 1, 0]), e = n.clone().cross(b.up), hd = (Math.atan2(flat.dot(e), flat.dot(n)) * 180 / Math.PI + 360) % 360;
      set('xalt', metres(b.agl)); set('xwhere', p.name); set('xgeo', `${p.kind} · ${Math.abs(lo) < 90 ? 'near side' : 'far side'} · ${deg(la, 'N', 'S')}, ${deg(lo, 'E', windOf('W'))}`);
      set('xface', windOf(pointOf(hd))); set('xdeg', `${Math.round(hd) % 360}°`); return;
    }
    const u = f.up, [la, lo] = geoOfDir(u.x, u.y, u.z), h = heightDir(u.x, u.y, u.z), land = seaIce(la, lo) ? 'sea ice' : OVER[biome(u.x, u.y, u.z, h, 0)] || '–', place = placeOfDir(u.x, u.y, u.z), hd = bearingOf(u, f.fwd);
    set('xalt', metres(f.alt)); set('xwhere', place ? (LANG.now === 'es' ? placeEs(place) : place) : land); set('xgeo', `${place && h >= WATER ? land + ' · ' : ''}${deg(la, 'N', 'S')}, ${deg(lo, 'E', windOf('W'))}`);
    set('xface', windOf(pointOf(hd))); set('xdeg', `${Math.round(hd) % 360}°`);
  }
  // Between the two: how far each one is, and what is in the middle of the view.
  space(f, b, moon) {
    const d = f.dir, near = (to, r) => { const l = to.length(); return Math.acos(clamp(to.dot(d) / l, -1, 1)) - Math.asin(clamp(r / l, 0, 1)); };
    const seen = [['the Moon', near(f.moon.p.clone().sub(f.pos), RM)], ['the Earth', near(f.pos.clone().negate(), R)], ['the Sun', near(new THREE.Vector3(...sunDir(space.t)).multiplyScalar(1e9), 1e7)]].sort((a, c) => a[1] - c[1])[0];
    set('xalt', km(b.alt)); set('xwhere', 'open space'); set('xgeo', moon ? `above the Moon · ${km(f.alt)} to the Earth` : `above the Earth · ${km(f.distMoon)} to the Moon`);
    set('xface', seen[1] < 0.14 ? seen[0] : 'the stars'); set('xdeg', '');
  }
}
