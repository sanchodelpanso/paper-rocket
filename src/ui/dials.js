// The three instruments of a plane flight, in every way of flying: how high, how fast, how much fuel (the user's wish, 25 Dec 2026). Round dials with a needle and one big number, top left.
// Height: the yellow mark on the rim is the height of the next goal; it turns green when she is there. The red end is air too thin for this machine. Speed: blue is too slow to fly well, green is good, orange is fast. Fuel: a ring that empties.
// The numbers behind the zones are the machines' own (physics3d.js). Styles: quiet.css (#qdials).
import { JET } from '../sim/physics3d.js';
import { LANG } from '../story/lang.js';

const A0 = -132, A1 = 132, D = Math.PI / 180, C = 50, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const at = (deg, r) => `${(C + Math.sin(deg * D) * r).toFixed(2)} ${(C - Math.cos(deg * D) * r).toFixed(2)}`;
const arc = (a, b, r = 41) => `M${at(a, r)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${at(b, r)}`;
const ICON = {
  alt: '<path d="M2 20 9 7l4 7 2.500-4L22 20z"/>', spd: '<path d="M3 7h11M1 12h15M3 17h11M17 7l5 5-5 5" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
  fuel: '<path d="M4 21V4.500A1.500 1.500 0 0 1 5.500 3h7A1.500 1.500 0 0 1 14 4.500V21z"/><path d="M14 10h2.500v6.500a1.700 1.700 0 0 0 3.400 0V8.500L17 5.500" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
};
const NAMES = { alt: { es: 'Altura', en: 'Height' }, spd: { es: 'Velocidad', en: 'Speed' }, fuel: { es: 'Nafta', en: 'Fuel' } };
// top: the end of the scale · thin: from here on the air is too thin · slow, fast: the ends of the green (m, km/h)
const SCALE = { racer: { alt: 400, thin: 250, spd: 320, slow: 85, fast: 235 }, jet: { alt: 1600, thin: JET.outAlt, spd: 700, slow: 140, fast: 600 } };

export class Dials {
  constructor(hud) {
    const e = this.root = document.createElement('div'); e.id = 'qdials'; hud.append(e); this.last = {}; this.kind = '';
  }
  set(kind) {
    this.kind = kind; const S = this.S = SCALE[kind]; this.last = {};
    const dial = (id, rings, unit) => `<div class="d q-${id}" role="img" aria-label="${NAMES[id][LANG.now] || NAMES[id].en}"><svg viewBox="0 0 100 100"><circle class="face" cx="50" cy="50" r="49"/>${rings}${id === 'fuel' ? '' : '<path class="hand" d="M50 7 54.500 24h-9z"/>'}<svg class="ic" x="39" y="19" width="22" height="22" viewBox="0 0 24 24">${ICON[id]}</svg></svg><b></b><small>${unit}</small></div>`;
    const deg = (v, top) => A0 + (A1 - A0) * clamp(v / top, 0, 1), ring = (a, b, cls) => `<path class="z ${cls}" d="${arc(a, b)}"/>`, thin = deg(S.thin, S.alt), slow = deg(S.slow, S.spd), fast = deg(S.fast, S.spd);
    this.root.innerHTML = dial('alt', ring(A0, thin, 'air') + ring(thin, A1, 'bad') + '<path class="goal" d="M50 14 43 1h14z"/>', 'm') + dial('spd', ring(A0, slow, 'slow') + ring(slow, fast, 'ok') + ring(fast, A1, 'fast'), 'km/h') + dial('fuel', `<path class="z back" d="${arc(A0, A1)}"/><path class="z tank" pathLength="100" d="${arc(A0, A1)}"/>`, '%');
    this.E = Object.fromEntries(['alt', 'spd', 'fuel'].map(id => { const d = this.root.querySelector('.q-' + id); return [id, { d, n: d.querySelector('b'), hand: d.querySelector('.hand') }]; })); this.goal = this.root.querySelector('.goal'); this.tank = this.root.querySelector('.tank');
  }
  // Only what has changed is written: this runs for each picture.
  put(k, v, fn) { if (this.last[k] !== v) { this.last[k] = v; fn(v); } }
  update(P, m) {
    if (!this.kind) return; const S = this.S, E = this.E, W = m.skyWay, g = m.goal2, jet = this.kind === 'jet', alt = Math.max(0, P.alt), k = P.speed * 3.6;
    const turn = (el, v, top) => el.setAttribute('transform', `rotate(${v} 50 50)`), ang = (v, top) => Math.round((A0 + (A1 - A0) * clamp(v / top, 0, 1)) * 2) / 2;
    this.put('a', ang(alt, S.alt), v => turn(E.alt.hand, v)); this.put('an', alt < 200 ? Math.round(alt) : Math.round(alt / 5) * 5, v => { E.alt.n.textContent = v; });
    this.put('s', ang(k, S.spd), v => turn(E.spd.hand, v)); this.put('sn', Math.round(k), v => { E.spd.n.textContent = v; });
    this.put('f', Math.round(P.fuel * 100), v => { E.fuel.n.textContent = v; this.tank.style.strokeDasharray = `${v} 200`; });
    // The height to fly at: the hoop's own, or the arrows' beside her.
    const to = m.over || m.busy || m.phase !== 'air' || !g || !W ? null : g.c && !jet && !g.path ? g.alt : W.want, near = to != null && Math.abs(to - P.alt) < (jet ? 25 : Math.max(4, (g.r || 11) * 0.5));
    this.put('g', to == null ? null : ang(to, S.alt), v => { this.goal.style.display = v == null ? 'none' : ''; if (v != null) turn(this.goal, v); }); this.put('gn', near, v => this.goal.classList.toggle('there', v));
    const air = m.phase === 'air';
    this.put('ac', alt > S.thin, v => E.alt.d.classList.toggle('bad', v)); this.put('sc', air && k < S.slow, v => E.spd.d.classList.toggle('bad', v));
    this.put('fc', P.fuel < 0.15 ? 2 : P.fuel < 0.3 ? 1 : 0, v => { E.fuel.d.classList.toggle('low', v === 1); E.fuel.d.classList.toggle('bad', v === 2); });
  }
}
