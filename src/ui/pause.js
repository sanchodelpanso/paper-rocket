// The pause card of a quiet flight: how to fly (easy, pilot, ace), which keys do what as a picture, and everything the screen no longer shows: movie camera, forces, engine, explore, sound, the language.
import { LANG, tr } from '../story/lang.js';
import { cross, key, plane } from './quiet.js';

const T = o => tr(o), touch = matchMedia('(pointer: coarse)').matches;
// The ways of flying. All stamps can be won in each. `sim` is the whole aeroplane: every instrument, nothing that helps, and what is burnt or broken stays so (its switches: SIM).
export const WAYS = [
  { id: 'easy', name: { es: 'Fácil', en: 'Easy' }, says: { es: 'Vos volás, ella te cuida', en: 'You fly, she looks after you' }, pic: '<path d="M8 33C20 12 34 44 52 18" class="w"/><path d="M52 18l-11 1M52 18l-3 11" class="w"/><circle cx="14" cy="45" r="6"/>' },
  { id: 'pilot', name: { es: 'Piloto', en: 'Pilot' }, says: { es: 'Palanca, motor y ruedas', en: 'Stick, throttle and wheels' }, pic: '<path d="M30 46V22" class="w"/><circle cx="30" cy="16" r="9"/><path d="M16 48h28" class="w"/>' },
  { id: 'ace', name: { es: 'As', en: 'Ace' }, says: { es: 'Sin ninguna ayuda', en: 'No help at all' }, pic: '<path d="M30 6l7 16 17 1-13 11 4 17-15-9-15 9 4-17L6 23l17-1z"/>' },
  { id: 'sim', name: { es: 'Simulador', en: 'Simulator' }, says: { es: 'Todos los relojes, física completa', en: 'Every dial, the full physics' }, pic: '<circle cx="30" cy="27" r="21" fill="none" stroke="#46506a" stroke-width="5"/><path d="M12 30h11l7 7 7-7h11" class="w"/><path d="M30 13v5M16 19l4 3M44 19l-4 3" class="w"/>' },
];
// The switches of the simulation. All are off at first: the plane as it is. Kept in the progress as `sim`.
export const SIM = [
  { id: 'help', name: { es: 'Ayudas de vuelo (H)', en: 'Flight helpers (H)' }, says: { es: 'Nivelan las alas, frenan la pérdida y mueven las ruedas', en: 'Level the wings, guard against the stall, work the wheels' } },
  { id: 'arrows', name: { es: 'Flechas en el cielo', en: 'Arrows in the sky' }, says: { es: 'Muestran el camino hasta la próxima meta', en: 'Show the way to the next goal' } },
  { id: 'refill', name: { es: 'Nafta en cada control', en: 'Fuel at every checkpoint' }, says: { es: 'Después de un choque, al menos el 60% del tanque', en: 'After a crash, at least 60% of the tank' } },
  { id: 'strict', name: { es: 'Un solo intento', en: 'One try only' }, says: { es: 'Después de un choque, todo desde el principio', en: 'After a crash the whole flight starts over' } },
];
export const simSwitches = (sim, small = false) => `<div class="simset${small ? ' small' : ''}">${SIM.map(o => `<button data-sim="${o.id}" role="switch" aria-checked="${!!sim[o.id]}"><i></i><span><b>${T(o.name)}</b>${small ? '' : `<small>${T(o.says)}</small>`}</span></button>`).join('')}</div>`;
export const waysHtml = mode => `<div class="modes" role="group">${WAYS.map(w => `<button data-mode="${w.id}" aria-pressed="${w.id === mode}"><svg viewBox="0 0 60 54" fill="#f0ad1c" stroke="#46506a" stroke-width="0"><g style="--w:5">${w.pic.replaceAll('class="w"', 'fill="none" stroke="#46506a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"')}</g></svg><b>${T(w.name)}</b><small>${T(w.says)}</small></button>`).join('')}</div>`;
const ICONS = {
  movie: ['<rect x="2.500" y="8.500" width="13" height="11" rx="2" fill="#d9483b"/><path d="M15.500 13l6-3.500v9l-6-3.500z" fill="#6c6a72"/><circle cx="6" cy="5" r="2.600" fill="none" stroke="#6c6a72" stroke-width="2"/><circle cx="12.500" cy="5" r="2.600" fill="none" stroke="#6c6a72" stroke-width="2"/>', { es: 'Cámara de cine', en: 'Movie camera' }],
  forces: ['<path d="M12 2v8M12 22v-8M2 12h8M22 12h-8" stroke="#3d8fd6" stroke-width="2.6" stroke-linecap="round"/><path d="M12 1l-3 4h6zM12 23l-3-4h6zM1 12l4-3v6zM23 12l-4-3v6z" fill="#3d8fd6"/>', { es: 'Fuerzas', en: 'Forces' }],
  engine: ['<rect x="6" y="3" width="12" height="11" rx="1.5" fill="none" stroke="#6c6a72" stroke-width="2"/><rect x="8" y="8" width="8" height="4" fill="#d9483b"/><path d="M12 12v5" stroke="#8a6242" stroke-width="2.4"/><circle cx="12" cy="19" r="3.2" fill="none" stroke="#6c6a72" stroke-width="2"/>', { es: 'El motor', en: 'The engine' }],
  explore: ['<circle cx="12" cy="12" r="9" fill="#bfe3f2" stroke="#2f6fae" stroke-width="2"/><path d="M7 8c2 1 2 3 4 3s2 3 1 5M15 5c-1 2 1 3 3 3" stroke="#4f9a45" stroke-width="2.4" fill="none" stroke-linecap="round"/>', { es: 'Explorar la Tierra', en: 'Explore the Earth' }],
  sound: ['<path d="M4 9h4l5-4v14l-5-4H4z" fill="#6c6a72"/><path class="snd-on" d="M16 8c2 2 2 6 0 8M18.5 5.5c3.5 3.5 3.5 9.5 0 13" stroke="#6c6a72" stroke-width="2" fill="none" stroke-linecap="round"/><path class="snd-off" d="M16.500 9l5.500 6M22 9l-5.500 6" stroke="#d9483b" stroke-width="2.400" fill="none" stroke-linecap="round"/>', { es: 'Sonido', en: 'Sound' }],
};
const cap = (pic, o) => `<span>${pic}<em>${T(o)}</em></span>`, row = (...k) => `<span class="row">${k.join('')}</span>`, stick = '<span class="q-stick"><i></i></span>';
// Which end lifts the nose, as a picture; a tap on it swaps them (up: ↑ lifts it).
const flip = (up, sign) => `<button class="flip" data-a="flip" title="${T({ es: 'Cambiar arriba y abajo', en: 'Swap up and down' })}"><span>${sign('up')}${plane(up ? 'up' : 'down')}</span><span>${sign('down')}${plane(up ? 'down' : 'up')}</span><em>${T({ es: 'Cambiar', en: 'Swap' })}</em></button>`;
const arrowKey = k => `<kbd class="${k}"><svg viewBox="0 0 24 24"><path d="M12 4 20 13h-5v7H9v-7H4z"/></svg></kbd>`, thumbTo = k => `<span class="q-stick ${k}"><i></i></span>`;
function hands(mode, pad, up) {
  const fly = { es: 'Volar', en: 'Fly' }, fast = { es: 'Más rápido', en: 'Faster' }, nose = flip(up, touch || pad ? thumbTo : arrowKey);
  if (mode === 'easy') return nose + (touch ? cap(stick, fly) + cap('<span class="q-press"></span>', fast) : pad ? cap(stick, fly) + cap(row(key('A')), fast) : cap(cross('all'), fly) + cap(row(key(T({ es: 'espacio', en: 'space' }))), fast));
  const more_ = [['G', { es: 'Ruedas', en: 'Wheels' }], ['F', { es: 'Flaps', en: 'Flaps' }], ['B', { es: 'Frenos', en: 'Brakes' }]].map(([k, o]) => cap(row(key(k)), o));
  if (mode === 'sim') more_.push(cap(row(key('Q'), key('E')), { es: 'Timón', en: 'Rudder' }), cap(row(key('H')), { es: 'Ayudas', en: 'Helpers' })); const more = more_.join('');
  if (touch) return nose + cap(stick, { es: 'Palanca', en: 'Stick' }) + cap('<span class="q-lever up"><i></i></span>', { es: 'Motor', en: 'Throttle' });
  return nose + cap(cross('all'), { es: 'Palanca', en: 'Stick' }) + cap(row(key('⇧'), key('X')), { es: 'Motor: más, menos', en: 'Throttle: more, less' }) + more;
}

export class PauseCard {
  // on: { mode(id), sim(id), lang(id), movie, forces, engine, explore, sound, flip, resume, again, map } · is: () => ({ mode, sim, title, pad, up (does ↑ lift the nose?), sound, forces, engine })
  constructor(root, on, is) { this.root = root; this.on = on; this.is = is; this.box = document.createElement('div'); this.box.className = 'sheet card tape qp'; root.append(this.box); this.box.onclick = e => this.click(e.target.closest('button')); }
  open(quiet) { this.root.classList.toggle('quietly', quiet); if (quiet) { this.draw(); this.box.querySelector('.go').focus({ preventScroll: true }); } }
  draw() {
    const s = this.is(), icon = (k, on) => `<button data-a="${k}" ${on == null ? '' : `aria-pressed="${on}"`} title="${T(ICONS[k][1])}" aria-label="${T(ICONS[k][1])}"><svg viewBox="0 0 24 24">${ICONS[k][0]}</svg></button>`;
    this.box.innerHTML = `<header><h1>${s.title}</h1><span class="icons">${icon('movie')}${icon('forces', s.forces)}${icon('engine', s.engine)}${icon('explore')}${icon('sound', s.sound)}</span></header>
      ${waysHtml(s.mode)}${s.mode === 'sim' ? simSwitches(s.sim, true) : ''}
      <div class="hands">${hands(s.mode, s.pad, s.up)}</div>
      <nav><button class="go" data-a="resume">${T({ es: 'Seguir', en: 'Go on' })}</button><button class="alt" data-a="again">${T({ es: 'Empezar de nuevo', en: 'Start over' })}</button><button class="alt" data-a="map">${T({ es: 'Mapa', en: 'Map' })}</button><span class="lang" role="group">${Object.entries(LANG.all).map(([k, t]) => `<button data-lang="${k}" lang="${k}" aria-pressed="${k === LANG.now}">${t}</button>`).join('')}</span></nav>`;
  }
  click(b) { if (!b) return; const { mode, lang, a, sim } = b.dataset; if (sim) { this.on.sim(sim); this.draw(); this.box.querySelector(`[data-sim=${sim}]`).focus({ preventScroll: true }); } else if (mode) { this.on.mode(mode); this.draw(); this.box.querySelector(`[data-mode=${mode}]`).focus({ preventScroll: true }); } else if (lang) { this.on.lang(lang); this.draw(); } else { this.on[a]?.(); if (['forces', 'engine', 'sound', 'flip'].includes(a)) this.draw(); } }
}
