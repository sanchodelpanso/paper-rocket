import { bendPoint } from '../view/bend.js';
// HUD and screens: cards over the 3D view. Reads game state, never changes physics.
import { M1, R, HOME } from '../sim/planet.js';
import { SCALE_H, SPACE } from '../sim/physics3d.js';
import { placeOfDir, bearingOf, wayTo, pointOf } from '../sim/countries.js';
import { sunElevation, clockText } from '../sim/celestial.js';
import { units } from './widgets.js';
import { face } from '../story/people.js';
import { LANG, onLang, t as tongue, tr, windOf } from '../story/lang.js';
import { placeEs } from '../story/placesEs.js';

const $ = id => document.getElementById(id);
const low = e => { let y = e.offsetHeight; if (y) for (let x = e; x; x = x.offsetParent) y += x.offsetTop; return y; };   // its lower edge, also while it is flipping in
const S0 = -120, S1 = 2460, pct = s => ((s - S0) / (S1 - S0) * 100).toFixed(2) + '%';
const polar = (deg, r = 40) => { const a = (180 - deg) * Math.PI / 180; return [50 + Math.cos(a) * r, 56 - Math.sin(a) * r]; };
// The speed dial, per plane: its full scale and the green arc (from lift-off speed to a good fast cruise), in km/h.
const DIALS = { racer: { max: 240, green: [88, 216] }, jet: { max: 750, green: [145, 690] } };
const mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const BIG_SIGNS = {
  spark: '<path d="M24 2 8 23h9l-3 15 18-22H22z"/>',
  paper: '<path d="M13 20h14v18H13z"/><path d="M5 13l5 4M13 4l3 8M27 4l-3 8M35 13l-5 4M20 2v9" style="fill:none;stroke-width:3.4;stroke-linecap:round"/>',
  box: '<path d="M4 13 20 5l16 8v17l-16 7-16-7z"/><path d="M4 13l16 7 16-7M20 20v17M12 9l16 7.500v6" style="fill:none;stroke:#fff6;stroke-width:2.200"/>',
  heart: '<path d="M20 35C8 26 3 20 3 13a8.500 8.500 0 0 1 17-2 8.500 8.500 0 0 1 17 2c0 7-5 13-17 22z"/>',
  camera: '<path d="M3 12h8l3-5h12l3 5h8v21H3z"/><circle cx="20" cy="22" r="6.500" style="fill:#fff"/>',
  flag: '<path d="M7 3v35" style="stroke-width:3.4;stroke-linecap:round"/><path d="M8 5h26l-6 8 6 8H8z"/>',
  drum: '<path d="M7 6h26v29H7z"/><path d="M4.500 6h31M4.500 35h31M7 15.500h26M7 25.500h26" style="fill:none;stroke-width:3;stroke-linecap:round"/>',
};
const AIR_Y = (a, h) => 12 + 268 * (1 - h / a.max);   // height → place on the air gauge
// The little signs on the route ribbon (class f: filled by state, l: lines).
const SIGNS = {
  kite: '<path class="f" d="M9 1.2 15.6 8 9 16.8 2.4 8Z"/><path class="l" d="M9 1.2V16.8M2.4 8H15.6"/>',
  lamps: '<path class="l" d="M9 .8V4M6 14.4h6M9 14.4v3"/><path class="f" d="M5.8 4.2h6.4c2.6 3 2.6 6.8 0 9.8H5.8c-2.6-3-2.6-6.8 0-9.8z"/><path class="l" d="M4.2 7.4h9.6M4.2 10.8h9.6"/>',
  balloon: '<path class="f" d="M9 1c3.5 0 5.8 2.5 5.8 5.4 0 2.9-2.7 4.7-4.7 6.1H7.9c-2-1.4-4.7-3.2-4.7-6.1C3.2 3.5 5.5 1 9 1z"/><path class="l" d="M9 12.6v1.8M7.5 14.4h3v2.6h-3z"/>',
  cloud: '<path class="f" d="M4.600 10.400a3.200 3.200 0 0 1 .6-6.300A4.400 4.400 0 0 1 13.400 4a3.300 3.300 0 0 1 .4 6.400z"/><path class="l" d="M9.800 10.400 7.400 13.600H10L8.200 17" style="stroke:#e2a21f;stroke-width:1.800"/>',
  camera: '<path class="f" d="M2 5.400h3.200L6.600 3.200h4.800l1.400 2.200H16v9.400H2z"/><circle class="l" cx="9" cy="10" r="2.800"/>',
  coffee: '<path class="f" d="M3 7h10v5.500a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z"/><path class="l" d="M13 8.500h1.500a1.800 1.800 0 0 1 0 4H13M6 1.500q-1.200 1.600 0 3.200M10 1.500q-1.200 1.600 0 3.200"/>',
  leap: '<path class="l" d="M1.5 16C4.5 16 5.2 5 9 5s4.5 11 7.5 11" style="stroke-width:2"/><path class="f" d="M9 .8 12.4 6H5.6z"/>',
  flag: '<path class="l" d="M4 1.5v15"/><path class="f" d="M4 2.5h11.5l-3 3.7 3 3.7H4z"/>',
  box: '<path class="f" d="M2 6.2 9 2.6l7 3.6v7.400L9 17l-7-3.400z"/><path class="l" d="M2 6.2l7 3.200 7-3.200M9 9.400V17"/>',
  stand: '<path class="f" d="M1.5 15.5V9l4-1.6V4.6L16.5 1v14.5z"/><path class="l" d="M5.5 7.4V15.5M1.5 12.2h15"/>',
  paper: '<path class="f" d="M5.5 9h7v8h-7z"/><path class="l" d="M3 5.6l2 1.6M9 1.2v4.6M15 5.6l-2 1.6"/>',
  spark: '<path class="f" d="M10.9 1 3.6 10.2h4.2L6.5 17l7.9-9.6H9.9z"/>',
};
// Mission 2's ribbon is painted like the sky over the lap: day, dusk, night, dawn, day.
const SKIES = [[-14, [38, 48, 92]], [-7, [86, 78, 142]], [-2, [206, 130, 134]], [1.5, [248, 194, 142]], [7, [248, 232, 204]], [16, [248, 242, 228]]];
const skyOf = e => { for (let i = 1; i < SKIES.length; i++) { const [a, A] = SKIES[i - 1], [b, B] = SKIES[i]; if (e < b || i === SKIES.length - 1) { const k = Math.min(1, Math.max(0, (e - a) / (b - a))); return `rgb(${A.map((c, j) => Math.round(mix(c, B[j], k))).join()})`; } } };
const dayAndNight = m => `linear-gradient(90deg, ${Array.from({ length: 61 }, (_, i) => `${skyOf(m.sunAlong(Math.min(1, Math.max(0, (i / 60 - 0.027) / 0.946))))} ${(i / 0.6).toFixed(1)}%`).join(', ')})`;

export class Hud {
  constructor() {
    this.el = $('hud'); this.last = {};
    this.setDial('racer');
    this.buildRoute();
    $('varioticks').innerHTML = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 - i / 12), c = Math.cos(a), s = Math.sin(a), r0 = i % 3 ? 36 : 31;
      return `<line x1="${(50 + c * r0).toFixed(1)}" y1="${(50 - s * r0).toFixed(1)}" x2="${(50 + c * 41).toFixed(1)}" y2="${(50 - s * 41).toFixed(1)}" stroke="${i > 6 ? '#2f6fae' : '#9a8f7c'}" stroke-width="${i % 3 ? 2 : 3}"/>`; }).join('');
    this.vs = 0; this.prevAlt = null; this.prevT = 0;
    this.buildCompass();
    this.keysHtml = $('keys').innerHTML; this.countLab = $('ringdots').previousElementSibling; this.mission = null; this.jet = false;
  }
  setDial(kind) {
    const d = DIALS[kind] || DIALS.racer; this.ang = k => Math.min(1, k / d.max) * 180;
    const [x0, y0] = polar(this.ang(d.green[0])), [x1, y1] = polar(this.ang(d.green[1]));
    $('greenarc').setAttribute('d', `M${x0.toFixed(1)} ${y0.toFixed(1)} A40 40 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`);
  }

  // Compass card: ticks every 10°, N E S W and the in-between directions, letters kept upright as the card turns.
  buildCompass() {
    const h = ['<circle cx="50" cy="50" r="41" fill="none" stroke="#e9e0cb" stroke-width="10"/>'];
    for (let d = 0; d < 360; d += 10) {
      const a = d * Math.PI / 180, big = d % 90 === 0, mid = d % 30 === 0, r0 = big ? 35 : mid ? 37 : 39.5;
      h.push(`<line x1="${(50 + Math.sin(a) * r0).toFixed(1)}" y1="${(50 - Math.cos(a) * r0).toFixed(1)}" x2="${(50 + Math.sin(a) * 45).toFixed(1)}" y2="${(50 - Math.cos(a) * 45).toFixed(1)}" stroke="${d === 0 ? '#d9483b' : '#9a8f7c'}" stroke-width="${big ? 2.6 : mid ? 1.8 : 1.1}"/>`);
    }
    this.cLetters = [];
    [['N', 0, 26], ['NE', 45, 27.5], ['E', 90, 26], ['SE', 135, 27.5], ['S', 180, 26], ['SW', 225, 27.5], ['W', 270, 26], ['NW', 315, 27.5]].forEach(([t, d, r], i) => {
      const a = d * Math.PI / 180, x = (50 + Math.sin(a) * r).toFixed(1), y = (50 - Math.cos(a) * r).toFixed(1);
      h.push(`<text id="cl${i}" x="${x}" y="${y}" class="${t === 'N' ? 'n' : ''}"${t.length > 1 ? ' style="font-size:8px;fill:#8a8070"' : ''}>${windOf(t)}</text>`);
      this.cLetters.push([x, y]);
    });
    $('crose').innerHTML = h.join('');
    this.cLetters = this.cLetters.map(([x, y], i) => ({ el: $('cl' + i), x, y })); onLang(() => this.cLetters.forEach(({ el }, i) => { el.textContent = windOf(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i]); }));
    this.place = ''; this.placeT = 0;
  }

  // Heading, the way to the next hoop, and the country below. P.up and P.fwd are unit vectors (Earth-fixed frame).
  nav(P, mission) {
    const hd = bearingOf(P.up, P.fwd), key = Math.round(hd * 2);
    if (this.last.hd !== key) {
      this.last.hd = key;
      $('crose').style.transform = `rotate(${(-hd).toFixed(1)}deg)`;
      for (const l of this.cLetters) l.el.setAttribute('transform', `rotate(${hd.toFixed(1)} ${l.x} ${l.y})`);
      $('hdg').textContent = `${Math.round(hd) % 360}° ${windOf(pointOf(hd))}`;
    }
    const tg = mission.target(), ct = $('ctarget');
    if (tg) {
      const r = Math.hypot(tg[0], tg[1], tg[2]), way = wayTo(P.up, { x: tg[0] / r, y: tg[1] / r, z: tg[2] / r });
      ct.style.transform = `rotate(${(bearingOf(P.up, way) - hd).toFixed(1)}deg)`;
    }
    if (this.last.ct !== !!tg) { this.last.ct = !!tg; ct.style.display = tg ? '' : 'none'; }
    // The country (or sea) below, checked a few times a second; a new one flips in.
    const now = performance.now();
    if (now - this.placeT > 250) {
      this.placeT = now;
      const place = placeOfDir(P.up.x, P.up.y, P.up.z);
      if (place !== this.place) {
        const first = !this.place; this.place = place;
        $('clabel').hidden = !place; $('country').textContent = LANG.now === 'es' ? placeEs(place) : place; this.lowT = 0;
        if (!first && place) { const c = $('clabel'); c.classList.remove('flip'); void c.offsetWidth; c.classList.add('flip'); }
      }
    }
  }

  // Route ribbon: home, each hoop in order, home again. The plane marker sits on the next one.
  // A mission with its own `route` ([{ name, kind, x: 0..1, ring?, state? }]) puts its own signs on it, and the marker shows
  // how much of the way is flown (`along`). ring: its number in mission.rings; state(m): 'open', 'hit' or 'miss' for the rest.
  buildRoute(m = null) {
    const r = $('route'), n = M1.hoops.length, x = i => `${(i / (n + 1) * 100).toFixed(2)}%`, h = [], own = m?.route, at = o => `${(o.x * 100).toFixed(2)}%`;
    for (const e of [...r.children]) if (!e.classList.contains('line')) e.remove();
    r.style.background = own && m.clocks ? dayAndNight(m) : ''; r.hidden = !!m && m.route === null;
    h.push(`<svg class="mk" style="left:${x(0)};width:18px" viewBox="0 0 18 18"><path d="M2 17V8l7-5 7 5v9z" fill="#b58a5a"/><path d="M9 3v-3" stroke="#74acdf" stroke-width="2"/></svg>`);
    if (own) for (const o of own) { if (o.kind !== 'home') h.push(o.kind === 'gate' ? `<div class="mk ring sign" title="${o.name}" style="left:${at(o)}"></div>` : `<svg class="mk sign ic ${o.kind}" style="left:${at(o)}" viewBox="0 0 18 18"><title>${o.name}</title>${SIGNS[o.kind]}</svg>`); }
    else M1.hoops.forEach((g, i) => h.push(`<div class="mk ring${i === M1.turn ? ' turn' : ''}" title="${g.name}" style="left:${x(i + 1)}"></div>`));
    h.push(`<svg class="mk" style="left:${x(n + 1)};width:18px" viewBox="0 0 18 18"><path d="M2 17V8l7-5 7 5v9z" fill="#b58a5a"/></svg>`);
    h.push(m?.vehicle === 'jet' ? `<svg class="me" id="routeme" viewBox="0 0 24 16"><path d="M1 8 L17 5.6 Q22 6.6 23 8 Q22 9.4 17 10.4 Z" fill="#f4ead4" stroke="#a8352d" stroke-width=".8"/><path d="M13 7 L5 .8 L3.4 .8 L7.6 8 L3.4 15.2 L5 15.2 L13 9Z" fill="#d9483b"/><path d="M3.4 8 L.6 4.6 L.6 11.4Z" fill="#a8352d"/></svg>`
      : `<svg class="me" id="routeme" viewBox="0 0 24 16"><path d="M2 8 L18 6 L22 8 L18 10 Z" fill="#d9483b"/><path d="M9 2 L12 2 L12 14 L9 14 Z" fill="#a8352d"/><path d="M2 5 L5 5 L5 11 L2 11Z" fill="#a8352d"/></svg>`);
    r.insertAdjacentHTML('beforeend', h.join(''));
    this.routeMe = $('routeme'); this.routeRings = own ? [...r.querySelectorAll('.sign')] : [...r.querySelectorAll('.ring')]; this.routeX = x;
    this.signs = own ? own.filter(o => o.kind !== 'home') : null; this.last.rings = null;
    $('ringdots').innerHTML = (m ? m.rings || [] : M1.hoops).map(() => '<i></i>').join('');
  }

  // ---------- What the later plane missions ask for: two clocks, an air gauge, the button that lights the jet ----------
  buildMore() {
    const add = (tag, id, cls, html) => { const e = document.createElement(tag); e.id = id; e.className = cls; e.innerHTML = html; e.hidden = true; $('hud').append(e); return e; };
    const ticks = Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, r = i % 3 ? 25 : 22.5; return `<line class="t" x1="${(32 + Math.sin(a) * r).toFixed(1)}" y1="${(32 - Math.cos(a) * r).toFixed(1)}" x2="${(32 + Math.sin(a) * 27.5).toFixed(1)}" y2="${(32 - Math.cos(a) * 27.5).toFixed(1)}"/>`; }).join('');
    const face = t => `<figure><svg viewBox="0 0 64 64"><circle class="face" cx="32" cy="32" r="29.5"/><g class="sun"><circle cx="32" cy="43" r="4.2"/><path d="M32 35.6v-2M32 52.4v-2M24.6 43h-2M41.4 43h-2M26.8 37.8l-1.4-1.4M38.6 49.6l-1.4-1.4M26.8 48.2l-1.4 1.4M38.6 36.4l-1.4 1.4"/></g><path class="moon" d="M34.5 37a6.2 6.2 0 1 0 3.8 9.2 5 5 0 0 1-3.8-9.2z"/>${ticks}<line class="h" x1="32" y1="34" x2="32" y2="18.5"/><line class="m" x1="32" y1="35" x2="32" y2="10"/><circle class="hub" cx="32" cy="32" r="2.8"/></svg><figcaption><span>${t}</span><b></b></figcaption></figure>`;
    const clocks = add('div', 'clocks', 'card tape', face('Here') + face('At home')), air = add('div', 'airgauge', 'card pin', '<span class="lab">Air<em> out there</em></span><b id="airv">100%</b><svg viewBox="0 0 156 292"></svg>');
    const relight = add('button', 'bRelight', 'card', '<svg viewBox="0 0 40 40"><path d="M24 2 8 23h9l-3 15 18-22H22z"/></svg><b></b><small></small><span><i></i><i></i><i></i></span>');
    relight.tabIndex = -1; relight.addEventListener('pointerdown', e => { e.preventDefault(); this.spark(); });
    this.extra = { clocks, air, relight, faces: [...clocks.children].map(f => ({ el: f, h: f.querySelector('.h'), m: f.querySelector('.m'), b: f.querySelector('b') })), airOf: null };
  }
  // One spark for the jet: Space (input.js asks here) or the big button. True when the fire was out and the press was for it.
  spark() { const P = this.P; if (this.mission?.press) return $('paused').hidden && !document.body.classList.contains('exploring') && this.mission.press(); if (!P || P.kind !== 'jet' || P.lit || P.starter || !$('paused').hidden || document.body.classList.contains('exploring')) return false; P.askRelight(); return true; }

  more(P, m, input) {
    const X = this.extra; if (!X) return; this.input = input; this.P = P;
    input.takesSpace = !!(m.button || m.relight) && !m.over && m.mode === 'easy';
    input.spark = (m.busy || (P.kind === 'jet' || m.press && m.stage !== 'hook') && m.phase === 'air') && !m.over ? (this.sparkNow ||= () => this.spark()) : null;
    // The clocks: the time on the ground below, and at home.
    if (m.clocks) {
      if (X.clocks.hidden) X.clocks.hidden = false; const now = performance.now();
      if (now - (this.clockT || 0) > 80) {
        this.clockT = now; const sun = [m.sun ?? 20, sunElevation(HOME.lat, HOME.lon, m.clock)];
        [m.here ?? m.hour, m.hour].forEach((h, i) => { const f = X.faces[i], t = clockText(h); f.h.setAttribute('transform', `rotate(${(h * 30).toFixed(1)} 32 32)`); f.m.setAttribute('transform', `rotate(${(h * 360 % 360).toFixed(1)} 32 32)`); if (f.t !== t) f.b.textContent = f.t = t; const n = sun[i] < -1.5; if (f.night !== n) { f.night = n; f.el.classList.toggle('night', n); } });
      }
    }
    // The air gauge: a slice of the sky with its dots of air, the lines that matter for this engine, and where the plane is.
    const a = m.air || null;
    const say = this.words ? LANG.now : 'en'; if (a !== X.airOf || a && say !== X.airSay) {
      X.airOf = a; X.airSay = say; X.air.firstElementChild.innerHTML = say === 'es' ? 'Aire' : 'Air<em> out there</em>'; X.air.hidden = !a; if (a) this.drawAir(a);
      if (!this.jet && innerHeight > 460) { const book = $('engwin'); if (a && book.hidden) { this.opened = true; book.hidden = false; } else if (!a && this.opened) { this.opened = false; book.hidden = true; } $('bEngine').setAttribute('aria-pressed', !book.hidden); }
    }
    if (a) {
      const y = AIR_Y(a, Math.min(a.max * 1.01, Math.max(0, P.alt))).toFixed(1); if (this.last.airY !== y) { this.last.airY = y; X.me.setAttribute('transform', `translate(59 ${y})`); }
      const v = `${Math.round(P.rho / 1.225 * 100)}%`; if (this.last.airv !== v) { this.last.airv = v; $('airv').textContent = v; }
    }
    // The big button, while the fire is out.
    const r = m.relight || null, c = m.button || null, b = X.relight, on = !!(r || c); if (b.hidden === on) b.hidden = !on;
    if (c) {   // a mission's own button (Match Day: paper, and letting the banner go)
      const key = `${c.text}|${c.small}|${c.ready}`; if (this.last.relight !== key) {
        const was = b.querySelector('b').textContent; this.last.relight = key; b.className = 'card own ' + (c.ready ? 'ready' : 'wait') + (c.beat ? ' count' : ''); b.querySelector('b').textContent = c.text; b.querySelector('small').textContent = c.small; b.querySelector('span').hidden = true;
        if (this.icon !== c.icon) { this.icon = c.icon; b.querySelector('svg').innerHTML = BIG_SIGNS[c.icon]; } if (c.beat && was !== c.text) this.onBeat?.(false); if (c.ready && was !== c.text) this.onBeat?.(true);
      }
    } else if (r && this.icon) { this.icon = null; b.querySelector('svg').innerHTML = BIG_SIGNS.spark; }
    if (r) {
      const key = `${r.ready}${r.slow}${r.sparks}${!!this.words}`; if (this.last.relight !== key) {
        this.last.relight = key; b.className = 'card ' + (r.ready ? 'ready' : 'wait'); const touch = matchMedia('(pointer: coarse)').matches;
        const slow = r.slow && P.rho > 0.35, es = !!this.words; b.querySelector('b').textContent = r.ready ? (es ? '¡Encendela!' : 'Light it!') : slow ? (es ? 'Muy lento' : 'Too slow') : es ? 'Muy alto' : 'Too high'; b.querySelector('small').textContent = units(r.ready ? (es ? (touch ? 'tocá ahora' : 'apretá espacio') : touch ? 'tap now' : 'press Space') : slow ? (es ? 'nariz abajo' : 'over 220 km/h') : es ? 'esperá: bajo 1000 m' : 'wait: under 1000 m');
        const s = b.querySelector('span'); s.hidden = r.sparks == null; [...s.children].forEach((d, i) => d.classList.toggle('used', i >= (r.sparks ?? 3)));
      }
    }
  }
  drawAir(a) {
    const svg = this.extra.air.querySelector('svg'), y = h => AIR_Y(a, h), top = y(a.max), bot = y(0); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, groups = ['', '', ''];
    // As many dots at each height as there is air: half at 580 m, a quarter at 1,160 m, nearly none at 2,000 m.
    const n = a.max > 600 ? 190 : 120, whole = 1 - Math.exp(-a.max / SCALE_H); for (let i = 0; i < n; i++) { const h = -SCALE_H * Math.log(1 - rnd() * whole); if (a.space && h > SPACE * 0.8 && rnd() < h / SPACE * 5 - 4) continue; groups[i % 3] += `<circle cx="${(37 + rnd() * 44).toFixed(1)}" cy="${(y(h) - 1.5).toFixed(1)}" r="1.9"/>`; }
    const step = a.max > 1200 ? 400 : a.max > 600 ? 200 : 100, scale = []; for (let h = 0; h <= a.max; h += step) scale.push(`<path d="M28 ${y(h).toFixed(1)}h6" class="tick"/><text x="25" y="${(y(h) + 3.5).toFixed(1)}" class="num">${h}</text>`);
    const marks = a.marks.map(k => { const Y = y(k.alt), text = k[this.extra.airSay] || k.en, L = text.split(' '), rows = L.length > 2 ? [L.slice(0, Math.ceil(L.length / 2)).join(' '), L.slice(Math.ceil(L.length / 2)).join(' ')] : [text]; return `<g class="mark ${k.cls}"><path d="M34 ${Y.toFixed(1)}H84" class="ln"/><path d="M84 ${Y.toFixed(1)}l6 -4v8z"/><text x="93" y="${(Y + 3.8 - (rows.length - 1) * 6).toFixed(1)}">${rows.map((t, i) => `<tspan x="93" dy="${i ? 12 : 0}">${t}</tspan>`).join('')}</text></g>`; }).join('');
    svg.innerHTML = `<defs><linearGradient id="airsky" x1="0" y1="0" x2="0" y2="1">${(a.space ? [[0, '#141a3c'], [0.08, '#1f2a5e'], [0.3, '#3f6fb0'], [0.62, '#6fb2e4'], [1, '#8fcbf0']] : [[0, '#4d86c4'], [1, '#8fcbf0']]).map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient></defs>
      <rect x="34" y="${top.toFixed(1)}" width="50" height="${(bot - top).toFixed(1)}" rx="5" fill="url(#airsky)"/>${groups.map((g, i) => `<g class="jig j${i}">${g}</g>`).join('')}
      <rect x="34" y="${top.toFixed(1)}" width="50" height="${(bot - top).toFixed(1)}" rx="5" fill="none" stroke="#8a7a5c" stroke-width="1.5"/>${scale.join('')}${marks}
      ${a.space ? `<text x="93" y="${(top + 9).toFixed(1)}" class="space">${this.extra.airSay === 'es' ? 'espacio' : 'space'}</text><path d="M44 ${top + 8}l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.5.8.3-1.7-1.2-1.2 1.7-.2zM72 ${top + 15}l.7 1.4 1.5.2-1.1 1.1.3 1.5-1.4-.7-1.4.7.3-1.5-1.1-1.1 1.5-.2z" fill="#fff"/>` : ''}
      <g class="me">${this.jet ? '<path d="M-17 1.5C-10 4.5 8 4.5 17 .8 13-2.6 6-3.6 1-3.4L-9-2.6-15-9.5h-3.5l2.5 9z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M-17 1.5C-10 4.5 8 4.5 17 .8 13-2.6 6-3.6 1-3.4L-9-2.6-15-9.5h-3.5l2.5 9z" fill="#d9483b"/><path d="M3-3.2c2-2 5-1.8 7 .8z" fill="#9fd3ea"/><path d="M-8 1.4H5L-2 3.4z" fill="#a8352d"/>' : '<path d="M-14 0C-8 3.6 8 4 14 1.5V-2.5C6-4-6-3-12-2L-15-6h-3z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M-14 0C-8 3.6 8 4 14 1.5V-2.5C6-4-6-3-12-2L-15-6h-3z" fill="#d9483b"/><path d="M15.5-8V7" stroke="#6c6a72" stroke-width="1.6"/>'}</g>`;
    this.extra.me = svg.querySelector('.me'); this.last.airY = null; this.extra.air.classList.toggle('space', !!a.space);
  }

  // who: the one who says it (story/people.js); over the radio that is Beto, if nobody else.
  note(text, who = 'beto') { const n = $('note'); if (this.last.who !== who) { this.last.who = who; $('noteface').innerHTML = who ? face(who) : ''; } $('notetext').textContent = units(tongue(text)); n.classList.remove('flip'); void n.offsetWidth; n.classList.add('flip'); this.tallT = this.lowT = 0; }

  update(P, mission, input) {
    // Held upright, clocks and air gauge hang under the note, whatever its height.
    if (innerHeight > innerWidth && performance.now() > (this.tallT || 0)) { this.tallT = performance.now() + 250; this.topE ||= document.querySelector('#hud .top'); const h = Math.round(this.topE.getBoundingClientRect().bottom), st = $('hud').style; st.setProperty('--hdown', `${h}px`); st.setProperty('--ndown', `${low($('note')) || h}px`); }
    // In wide windows too: how far down the note and the labels reach depends on the words, the window and the typeface.
    else if (innerWidth >= innerHeight && performance.now() > (this.lowT || 0)) { this.lowT = performance.now() + 250; const st = $('hud').style, b = low($('labels')); st.setProperty('--ndown', `${(low($('note')) || 7) + 3}px`); if (b) st.setProperty('--bdown', `${b}px`); }
    const k = (P.wind && P.airV || P.speed) * 3.6, set = (id, v) => { v = this.words?.[v] ?? v; if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; } };
    set('spd', `${Math.round(k)} km/h`); const tail = Math.round((mission.tail || 0) * 3.6 / 5) * 5; set('spdlab', tail > 15 ? `+${tail} ${tr({ es: 'viento', en: 'wind' })}` : tongue('Speed')); $('spdlab').classList.toggle('wind', tail > 15);   // the wind that carries him comes on top of what the dial shows
    // Mission 1 shows the height over the ground. The later ones speak of heights over the sea; near the ground both say how far down it is.
    set('alt', `${Math.max(0, Math.round(mission.vehicle ? mix(P.over, P.alt, soft(20, 70, P.over)) : P.agl))} m`);
    set('thr', `${Math.round(input.throttle * 100)}%`);
    const now = performance.now() / 1000;
    if (this.prevAlt != null && now > this.prevT) this.vs += ((P.alt - this.prevAlt) / (now - this.prevT) - this.vs) * Math.min(1, (now - this.prevT) * 3);
    this.prevAlt = P.alt; this.prevT = now;
    const va = Math.PI * (0.5 - Math.max(-1, Math.min(1, this.vs / 15)) * 0.5), vn = $('vneedle');
    vn.setAttribute('x2', (50 + Math.cos(va) * 34).toFixed(1)); vn.setAttribute('y2', (50 - Math.sin(va) * 34).toFixed(1));
    set('vs', `${this.vs > 0.5 ? '+' : ''}${Math.round(this.vs)} m/s`);
    const [x, y] = polar(this.ang(k), 34); const nd = $('needle'); nd.setAttribute('x2', x.toFixed(1)); nd.setAttribute('y2', y.toFixed(1));
    $('knob').style.top = `${14 + (1 - input.throttle) * ($('track').clientHeight - 28)}px`;
    // Gear, flaps and helpers card.
    const gm = P.gear !== P.gearCmd;
    set('gearv', gm ? (P.gearCmd ? 'going down' : 'going up') : P.gear ? 'down' : 'up');
    const gearWarn = !P.gear && !gm && P.agl < 25 && P.vRad < -0.5;   // low, coming down, wheels tucked away
    if (this.last.gearCls !== `${gm}${gearWarn}`) { this.last.gearCls = `${gm}${gearWarn}`; $('bGear').classList.toggle('moving', gm); $('bGear').classList.toggle('warn', gearWarn); }
    set('flapv', P.flapsBlown ? 'too fast!' : P.flapCmd === 0 ? 'up' : P.flapCmd < 0.9 ? 'half' : 'full');
    if (this.last.flapWarn !== P.flapsBlown) { this.last.flapWarn = P.flapsBlown; $('bFlaps').classList.toggle('warn', P.flapsBlown); }
    set('helpv', P.assist ? tr({ es: 'sí', en: 'on' }) : tr({ es: 'no', en: 'off' }));
    // Fuel, engine temperature, wing load and boost.
    const fuel = P.fuel ?? 1, temp = P.temp ?? 90, gl = P.wingG ?? P.gLoad ?? 1;
    const jet = P.kind === 'jet', out = jet && !P.lit && !P.starter;
    set('fuelv', `${Math.ceil(fuel * 100)}%`);
    set('tempv', jet ? (out ? 'fire out' : `${Math.round((P.egt || 15) / 10) * 10}°C`) : P.seized ? 'seized' : `${Math.round(temp)}°C`);
    set('gv', `${(gl > -0.2 && gl < 0.05 ? 0 : gl).toFixed(1)} g`);
    set('boostv', jet ? `${Math.round((P.n || 0) * 100)}%` : P.boosting ? 'ON' : P.seized ? '–' : P.boostLock ? 'too hot' : 'hold');
    const fw = (fuel * 100).toFixed(0), tw = Math.max(0, Math.min(100, jet ? (P.egt || 15) / 9.5 : (temp - 15) / (300 - 15) * 100)).toFixed(0);
    if (this.last.fuelW !== fw) { this.last.fuelW = fw; $('fuelbar').style.transform = `scaleX(${fuel})`; }
    if (this.last.tempW !== tw) { this.last.tempW = tw; $('tempbar').style.transform = `scaleX(${tw / 100})`; }
    const cls = `${fuel < 0.15}|${temp > 260 || P.seized || out}|${temp > 240}|${Math.abs(gl) > 6}|${P.boosting}`;
    if (this.last.meterCls !== cls) {
      this.last.meterCls = cls;
      $('mFuel').classList.toggle('warn', fuel < 0.15);
      $('mTemp').classList.toggle('warn', temp > 260 || !!P.seized || out); $('mTemp').classList.toggle('hot', temp > 240 && temp <= 260);
      $('mG').classList.toggle('warn', Math.abs(gl) > 6);
      $('bBoost').classList.toggle('on', !!P.boosting);
    }
    set('keypitch', tongue(input.invert ? 'pull / push' : 'push / pull'));
    this.nav(P, mission);
    const stall = P.stalled && mission.phase === 'air' && P.agl > 1 && P.rho > 0.2;   // not above ~760 m, where only the jet gets: with so little air, nose down would not help
    if (this.last.stall !== stall) { this.last.stall = stall; $('stall').hidden = !stall; }
    const later = !!mission.flown && mission.t > 45; if (this.last.later !== later) { this.last.later = later; $('keys').classList.toggle('later', later); }   // the key hints make room for the view
    if (mission.vehicle) this.more(P, mission, input);
    if (this.signs) this.routeMe.style.left = `${((mission.along || 0) * 100).toFixed(2)}%`;
    else this.routeMe.style.left = this.routeX(mission.phase === 'ground' && !mission.flown ? 0 : Math.min(M1.hoops.length + 1, mission.next + 0.5));
    // How far the tank reaches (mission.range, metres; mission.line: it is shown): a green line ahead of the little plane, amber while it ends before the goal.
    const line = !!mission.line && mission.phase === 'air' && mission.range > 0 && !mission.over; if (this.last.line !== line) { this.last.line = line; $('route').classList.toggle('tank', line); }
    if (line) { const a = mission.along || 0, e = Math.min(1, a + mission.range / mission.length), R = $('route'), b = R.querySelector('.reach') || (R.insertAdjacentHTML('afterbegin', '<i class="reach"></i>'), R.firstChild); b.style.left = `${(a * 100).toFixed(2)}%`; b.style.width = `${((e - a) * 100).toFixed(2)}%`; b.classList.toggle('ok', e >= 0.995); }
    const state = o => o.ring >= 0 ? mission.rings[o.ring] : o.state ? o.state(mission) : 'open', rs = mission.rings.join() + (this.signs ? this.signs.map(state).join() : '');
    if (this.last.rings !== rs) {
      this.last.rings = rs;
      [...$('ringdots').children].forEach((d, i) => d.className = mission.rings[i] === 'open' ? '' : mission.rings[i]);
      if (this.signs) return this.routeRings.forEach((d, i) => { const s = state(this.signs[i]); d.classList.toggle('hit', s === 'hit'); d.classList.toggle('miss', s === 'miss'); });
      this.routeRings.forEach((d, i) => d.className = 'mk ring ' + (mission.rings[i] === 'open' ? '' : mission.rings[i]) + (i === M1.turn ? ' turn' : ''));
    }
  }

  // Marker on the next thing to fly to: a dashed ring when it is on screen, an edge arrow when not.
  aim(P, target, camera, v) {
    const el = $('aim');
    if (!target) { if (!el.hidden) el.hidden = true; return; }
    v.set(target[0], target[1], target[2]);
    const dist = target.dist ?? Math.round(v.distanceTo(P.p));   // a far target carries its real distance; the marker then only leads the way
    bendPoint(v, camera).project(camera);
    const behind = v.z > 1, on = !behind && Math.abs(v.x) < 0.88 && Math.abs(v.y) < 0.8;
    let x = v.x, y = v.y;
    if (behind) { x = -x; y = -y; }
    if (!on) { const k = 0.85 / Math.max(Math.abs(x), Math.abs(y), 1e-3); x *= k; y *= k; }
    el.hidden = false; el.classList.toggle('off', !on);
    el.style.left = `${(x + 1) * 50}%`; el.style.top = `${(1 - y) * 50}%`;
    el.firstChild.style.transform = on ? '' : `rotate(${Math.atan2(x, y)}rad)`;
    el.lastChild.textContent = target.text ?? (target.dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`);
  }

  show(id, on = true) { $(id).hidden = !on; if (id === 'hud' && !on && this.input) this.input.spark = null; }

  // The line of numbers under Mission 1's stamps.
  stats1(res) {
    const box = (M1.ace.s0 + M1.ace.s1) / 2, off = Math.round(res.stopS - box);
    return `Hoops ${res.hits} of ${res.total} · touchdown ${res.descent.toFixed(1)} m/s down · stopped ${Math.abs(off)} m from the middle of the gold box · ${Math.floor(res.time / 60)} min ${Math.round(res.time % 60)} s`;
  }
  // A mission takes over the labels: its name under the board.
  setMission(m, step) {
    const t = step ? `${step.extra ? 'Bonus' : 'Mission ' + step.n} · ${step.title}` : m.title || 'Free flight'; $('mlabel').textContent = tongue(typeof t === 'string' ? t : tr(t));
    this.mission = m; const jet = this.jet = m.vehicle === 'jet', b = $('bBoost'); if (this.input) this.input.spark = null;
    this.setDial(m.vehicle || 'racer'); this.buildRoute(m.vehicle ? m : null);
    this.countLab.textContent = tongue(m.things || 'Hoops'); this.countLab.parentElement.hidden = !!m.vehicle && !m.things; $('ringdots').className = (m.things || '').toLowerCase();
    $('keys').innerHTML = (jet ? '[W/S] Stick <span id="keypitch">push / pull</span> · [A/D] Roll · [Q/E] Rudder · [Shift/X] Throttle · [G] Gear · [F] Flaps · [B] Brake · [Space] Relight · [H] Helpers' : this.keysHtml).replaceAll('] ', ']&nbsp;'); this.last.keypitch = null;
    $('keys').classList.remove('later'); this.last.later = false; b.disabled = jet; b.querySelector('.lab').textContent = jet ? 'Fan' : 'Boost'; b.title = jet ? tongue('How fast the fan inside turns. It needs a few seconds to follow the throttle.') : (this.boostTitle ||= b.title);
    if (m.vehicle && !this.extra) this.buildMore(); if (this.extra) { for (const e of [this.extra.air, this.extra.clocks, this.extra.relight]) e.hidden = true; this.extra.airOf = null; if (this.opened) { this.opened = false; $('engwin').hidden = true; $('bEngine').setAttribute('aria-pressed', false); } }
  }
}
