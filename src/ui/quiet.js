// The quiet flight screen: the world, and one thing at a time. Used by the flights whose mission knows its way (goalNow, asking): all the plane flights.
//   what to do now    a picture of the key or of the thumb's move with two or three words (mission.ask); gone as soon as it is done
//   what somebody says    a subtitle with the face, at the bottom, never while there is something to do
//   3 / 11    the hoops, small, beside Pause · a line at the top, where the question is how far the tank reaches (mission.line) · a big arrow at the edge when the way leads out of the picture · the country for a few seconds
//   how high, how fast, how much fuel    three small dials at the top left, in every way of flying (ui/dials.js)
// Everything else stands on the pause card (ui/pause.js). Styles: quiet.css; body.quiet, and body.easy, .pilot or .ace for the way of flying.
import { bendPoint } from '../view/bend.js';
import { R } from '../sim/planet.js';
import { face } from '../story/people.js';
import { LANG, tr } from '../story/lang.js';
import { placeEs } from '../story/placesEs.js';
import { Dials } from './dials.js';

const $ = id => document.getElementById(id), touch = matchMedia('(pointer: coarse)').matches;
const el = (tag, id, html, cls = '') => { const e = document.createElement(tag); e.id = id; e.className = cls; e.innerHTML = html; return e; };
const arrow = '<svg viewBox="0 0 24 24"><path d="M12 4 20 13h-5v7H9v-7H4z"/></svg>';
export const key = (t, cls = '') => `<kbd class="${cls}">${t}</kbd>`;
// The racer from the side, nose up or down: it stands beside every word that is about the nose, because ↓ lifts it.
export const plane = dir => `<svg class="q-nose ${dir}" viewBox="0 0 64 40" aria-hidden="true"><g><path d="M4 9l7-1 6 10 28-1c8 0 14 2 14 6s-7 6-15 6H20C10 29 6 20 4 9z"/><path class="c" d="M31 17c1-5 9-5 11 0z"/><path class="w" d="M24 24h18"/><path class="w" d="M61 14v18"/></g></svg>`;
// The four arrow keys, one of them pressed.
export const cross = on => `<span class="q-cross">${['up', 'left', 'down', 'right'].map(k => `<kbd class="${k} ${on === k || on === 'all' ? 'on' : ''}">${arrow}</kbd>`).join('')}</span>`;
const thumb = on => `<span class="q-stick ${on}"><i></i></span>`;
const way = '<span class="q-way"><i></i><i></i><i></i></span>', letGo = '<span class="q-free"><i></i><i></i><i></i><i></i></span>';
const WORDS = { space: { es: 'espacio', en: 'space' }, faster: { es: 'Rápido', en: 'Faster' }, stall: { es: '¡Muy lento! Nariz abajo', en: 'Too slow! Nose down' }, slow: { es: 'lento', en: 'slow' }, good: { es: 'bien', en: 'good' }, fast: { es: 'rápido', en: 'fast' } };
// What a pilot is warned of; in easy flying only what `EASY` names (the rest looks after itself there). At most eight words.
const EASY = ['empty', 'low', 'thin', 'seized'];
const WARN = { seized: { es: 'Motor fundido. Planeá y bajá suave', en: 'Engine seized. Glide down gently' }, empty: { es: 'Sin nafta. Nariz abajo y planeá', en: 'Out of fuel. Nose down and glide' }, negg: { es: 'El motor se ahoga: subí un poco', en: 'The engine cuts out: ease the nose up' }, hot: { es: '¡Motor caliente! Menos motor', en: 'Engine hot! Less throttle' }, low: { es: 'Queda poca nafta', en: 'Fuel is low' }, bend: { es: '¡Más suave, se doblan las alas!', en: 'Gently, the wings are bending!' }, thin: { es: 'Poco aire acá arriba. Bajá', en: 'Thin air up here. Go lower' } };
const BAR = { racer: { top: 200, good: [88, 135] }, jet: { top: 420, good: [145, 300] } };   // the speed bar: its end, and where "good" lies (km/h)

const KNOBS = { '#lever .lab': 'Motor', '#bGear .lab': 'Ruedas', '#bBoost .lab': 'Turbo', '#mFuel .lab': 'Nafta', '#mTemp .lab': 'Motor', '#mG .lab': 'Carga', '#pad .t i:last-child': 'adelante', '#pad .b i:last-child': 'atrás', '#bFlaps .lab': 'Flaps', '#bHelp .lab': 'Ayudas' };
const VALUES = { down: 'abajo', up: 'arriba', 'going down': 'bajan', 'going up': 'suben', half: 'medio', full: 'todo', hold: 'apretá', ON: '¡sí!', 'too hot': 'caliente', 'fire out': 'sin fuego', 'too fast!': '¡rápido!', seized: 'roto' };

export class Quiet {
  constructor(input, board) {
    this.input = input; this.hud = board; const hud = $('hud'), add = e => { hud.append(e); return e; }; this.on = false; this.last = {};
    this.count = add(el('div', 'qcount', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.500"/></svg><b></b>'));
    this.say_ = add(el('div', 'qsay', '<i></i><p></p>')); this.askE = add(el('div', 'qask', '<div class="pic"></div><p></p><div class="q-bar"><i></i><i></i><i></i><b><svg viewBox="0 0 24 24"><path d="M12 21 5 8h14z"/></svg></b></div>'));
    this.edge = add(el('div', 'qedge', '<svg viewBox="0 0 64 64"><path d="M32 5 58 41 44 41 44 58 20 58 20 41 6 41z"/></svg>')); this.dials = new Dials(hud);
    this.place = add(el('div', 'qplace', '')); this.fast = add(el('button', 'qfast', `${arrow}<b></b>`)); this.fast.tabIndex = -1; input.bindBoost(this.fast);
    this.reach = add(el('div', 'qreach', '<i></i><b><svg viewBox="0 0 24 24"><path d="M22 12c0-1.200-1.500-2-3.500-2H14L8.500 3H6l3 7H5L3 7.500H1.500L3 12l-1.500 4.500H3L5 14h4l-3 7h2.500l5.500-7h4.500c2 0 3.500-.8 3.500-2z"/></svg></b><u><svg viewBox="0 0 24 24"><path d="M5 22V3h2v1.500c4-2 7 2 12 0v9c-5 2-8-2-12 0V22z"/></svg></u>')); this.bar = BAR.racer; this.sayT = 0; this.hide();
  }
  // A warning, or null when it is over (main.js decides which).
  warn(id) { this.bad = id && (this.mode !== 'easy' || EASY.includes(id)) ? { act: 'warn', text: tr(WARN[id]) } : null; }
  hide() { this.bad = null; for (const e of [this.say_, this.askE, this.edge, this.reach]) e.classList.remove('on'); this.sayT = 0; this.last = {}; }
  // Switch it on for a mission, or off.
  set(m, mode = 'pilot') { this.on = !!m; const c = document.body.classList; c.toggle('quiet', !!m); c.remove('qstop'); for (const k of ['easy', 'pilot', 'ace']) c.toggle(k, !!m && mode === k); this.mode = mode; this.hide(); const B = this.bar = BAR[m?.vehicle === 'jet' ? 'jet' : 'racer'], z = this.askE.querySelectorAll('.q-bar i'); [B.good[0], B.good[1] - B.good[0], B.top - B.good[1]].forEach((w, i) => z[i].style.width = `${w / B.top * 100}%`); this.fast.querySelector('b').textContent = tr(WORDS.faster); this.where = null; if (m) this.dials.set(m.vehicle === 'jet' ? 'jet' : 'racer'); this.dress(!!m && LANG.now === 'es'); }
  // The pilot's lever, switches and stick, in Spanish (or as they were).
  dress(es) { for (const [q, w] of Object.entries(KNOBS)) for (const e of document.querySelectorAll(q)) if (es && e.textContent !== w) { e.dataset.en = e.textContent; e.textContent = w; } else if (!es && e.textContent === w && e.dataset.en) e.textContent = e.dataset.en; this.hud.words = es ? VALUES : null; this.hud.last = {}; this.stick(); }
  // What the stick's upper and lower end do: nose down in front, nose up at the back, or the other way round when it is flipped (input.js).
  stick() { const es = this.on && LANG.now === 'es', up = this.input.nose > 0, w = { up: es ? 'sube' : 'climb', down: es ? 'baja' : 'dive' }; document.body.classList.toggle('flipped', up); $('pad').querySelector('.t i').textContent = up ? w.up : w.down; $('pad').querySelector('.b i').textContent = up ? w.down : w.up; this.last.ask = undefined; }
  // The key or the end of the stick that does it: ↓ for "nose up".
  hand(act) { return this.input.nose > 0 ? act : { up: 'down', down: 'up' }[act] || act; }

  // who: the one who says it · secs: how long it stays, if nobody speaks it (else until the voice is done: `still`)
  say(text, who = 'beto', secs = 0) {
    this.say_.firstChild.innerHTML = face(who); this.say_.lastChild.textContent = text; this.sayT = secs || 0.6 + text.split(/\s+/).length * 0.42; this.spoken = !secs; this.say_.classList.remove('on'); this.wantSay = true; }
  // The picture for one thing to do (not on a touch screen: there the words stand beside the real button or stick, which shows the move itself, and a picture of it in the middle would only be tapped), by the way of flying and by what the hands have hold of.
  pic(act) {
    const easy = this.mode === 'easy', pad = this.input.gamepad && !touch;
    if (act === 'warn' || act === 'wait' || touch && act !== 'path' && act !== 'free') return ''; if (act === 'path') return way; if (act === 'free') return letGo;
    if (act === 'go') return pad ? key(easy ? 'A' : 'RT', 'hold round') : key(easy ? tr(WORDS.space) : '⇧ Shift', 'wide hold');
    if (act === 'slow') return pad ? key('LT', 'hold round') : key('X', 'hold'); if (act === 'brake') return pad ? key('B', 'hold round') : key('B', 'hold'); if (act === 'flaps') return pad ? key('X', 'hold round') : key('F', 'hold'); if (act === 'light' || act === 'shoot') return pad ? key('A', 'hold round') : key(tr(WORDS.space), 'wide hold');
    if (act === 'aim') return pad ? thumb('all') : cross('all');
    if (act === 'rock') return `<span class="q-rock">${pad ? thumb('left') : cross('left')}</span>`;
    return pad ? thumb(this.hand(act)) : cross(this.hand(act));
  }
  ask(a, k) {
    const E = this.askE, id = a ? `${a.act}|${a.text}` : ''; if (this.last.ask !== id) {
      this.last.ask = id; E.classList.toggle('on', !!a); document.body.dataset.ask = this.hand(a?.act) || ''; if (a) { E.querySelector('.pic').innerHTML = this.pic(a.act); const p = E.querySelector('p'); p.textContent = a.text; if (a.act === 'up' || a.act === 'down') p.insertAdjacentHTML('afterbegin', plane(a.act)); E.classList.toggle('speed', !!a.bar); E.dataset.by = !touch || ['path', 'warn', 'wait', 'aim', 'free', 'light', 'shoot'].includes(a.act) ? '' : ['go', 'slow', 'brake', 'flaps'].includes(a.act) ? 'left' : 'right'; }
    }
    if (a?.bar) { E.querySelector('.q-bar b').style.left = `${Math.min(1, k / this.bar.top) * 100}%`; const [a0, a1] = this.bar.good, z = k < a0 ? 0 : k < a1 ? 1 : 2; if (this.last.zone !== z) { this.last.zone = z; [...E.querySelectorAll('.q-bar i')].forEach((e, i) => e.classList.toggle('on', i === z)); } }
  }
  update(dt, P, m, camera, v, talking) {
    if (!this.on) return; const k = P.speed * 3.6, L = this.last; const stop = !!m.busy; if (L.stop !== stop) { L.stop = stop; document.body.classList.toggle('qstop', stop); } let a = !m.over && !stop ? m.ask : null;
    if (this.mode !== 'easy' && P.stalled && !m.over && m.phase === 'air' && P.agl > 1) a = { act: 'down', text: tr(WORDS.stall) }; if (this.bad && !a?.now && !m.over) a = this.bad; if (a && touch && a.act === 'brake') a = null; this.ask(a, k);
    // What is said: as long as the voice lasts, and at least long enough to read.
    this.sayT -= dt; if (this.wantSay && this.sayT <= 0 && !talking || a && !talking) this.wantSay = false; const s = !!this.wantSay && !a && !m.over; if (L.say !== s) { L.say = s; this.say_.classList.toggle('on', s); }
    const n = m.school || !m.rings.length || m.stage && !m.counts ? '' : `${m.rings.filter(r => r === 'hit').length}/${m.rings.length}`; if (L.n !== n) { L.n = n; this.count.hidden = !n; this.count.querySelector('b').textContent = n.replace('/', ' / '); if (n && L.had) { this.count.classList.remove('beat'); void this.count.offsetWidth; this.count.classList.add('beat'); } L.had = !!n; }
    this.dials.update(P, m);
    this.point(P, m, camera, v);
    const l = !!m.line && m.phase === 'air' && m.range > 0 && !m.over; if (L.line !== l) { L.line = l; this.reach.classList.toggle('on', l); }
    if (l) { const a = m.along || 0, e = Math.min(1, a + m.range / m.length), [bar, me] = this.reach.children, ok = e >= 0.995; bar.style.left = me.style.left = `${(a * 100).toFixed(1)}%`; bar.style.width = `${((e - a) * 100).toFixed(1)}%`; if (L.ok !== ok) { L.ok = ok; this.reach.classList.toggle('ok', ok); } }
  }
  // The arrow at the edge: when the next stretch of the way is not in the picture, it says which way to turn.
  point(P, m, camera, v) {
    const W = m.skyWay, q = W && !m.over && !m.busy && !m.auto && P.agl > 6 ? W.pts[Math.min(W.pts.length - 1, 15)] : null; let on = false;
    if (q) {
      v.set(q.u[0], q.u[1], q.u[2]).multiplyScalar(R + q.alt); bendPoint(v, camera).project(camera); const back = v.z > 1, turn = Math.abs(W.aim) > 38; let x = v.x, y = v.y; if (back) { x = -x; y = -y; }
      on = back || Math.abs(x) > 0.86 || Math.abs(y) > 0.86 || turn && (this.edgeOn || Math.abs(W.aim) > 48); if (on) { if (turn || back) { x = W.aim > 0 ? -1 : 1; y = 0.1; } const s = 0.8 / Math.max(Math.abs(x), Math.abs(y), 1e-3); x *= s; y *= s; if (this.mode !== 'easy' && (touch ? Math.abs(x) > 0.5 : x < -0.5)) { y = Math.max(y, 0.42); x = Math.min(x, 0.5); }   /* above the lever and the switches */ this.edge.style.left = `${(x + 1) * 50}%`; this.edge.classList.toggle('left', x < -0.4); this.edge.classList.toggle('up', y > 0.4 && Math.abs(x) < 0.45); this.edge.style.top = `${(1 - y) * 50}%`; this.edge.firstChild.style.transform = `rotate(${Math.atan2(x, y * 0.6)}rad)`; }
    }
    this.edgeOn = on; if (this.last.edge !== on) { this.last.edge = on; this.edge.classList.toggle('on', on); }
  }
  // A new country or sea below: its name for a few seconds.
  tip(t) { this.place.textContent = t; this.place.classList.remove('show'); void this.place.offsetWidth; this.place.classList.add('show'); }   // a few words that go by themselves
  over(name, m) { if (!this.on || !name || this.where === name) return; if (m?.nameless) return void (this.where = name);   /* nameless: a flight that stays in one place, where three countries lie side by side */ const first = !this.where; this.where = name; const t = tr({ en: name.replace(/^the /, 'The '), es: placeEs(name) }); if (!first && t) this.tip(t); }
}
