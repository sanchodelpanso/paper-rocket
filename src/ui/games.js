// The title page: "Continue" (with where he is), "New game" with its settings, and the list of games. A new game never takes an old one's place: that is parked and can be gone on with (game/progress.js).
import { LANG, onLang, t as tongue, tr } from '../story/lang.js';
import { stepOf } from '../game/steps.js';
import { R } from '../sim/size.js';
import { known } from '../game/saves.js';
import { WAYS, simSwitches, waysHtml } from './pause.js';

const $ = id => document.getElementById(id), W = {
  go: { es: 'Seguir', en: 'Continue' }, start: { es: 'Empezar', en: 'Begin' }, fresh: { es: 'Partida nueva', en: 'New game' }, how: { es: 'Elegir cómo volar', en: 'Choose how to fly' }, mine: { es: 'Mis partidas', en: 'My games' },
  safe: { es: 'La partida que tenés queda guardada en «Mis partidas».', en: 'The game you have is kept under “My games”.' }, story: { es: 'Empezar la historia', en: 'Begin the story' }, runway: { es: 'Directo a la pista', en: 'Straight to the runway' }, back: { es: 'Volver', en: 'Back' },
  all: { es: 'Todas las misiones abiertas', en: 'All missions open' }, allSays: { es: 'Si no, cada una abre la siguiente', en: 'Otherwise each one opens the next' }, game: { es: 'Partida', en: 'Game' }, play: { es: 'Jugar', en: 'Play' }, now: { es: 'Ahora', en: 'Now' }, away: { es: 'Borrar', en: 'Delete' },
  sure: { es: '¿Borrar esta partida con sus sellos y fotos? No se puede deshacer.', en: 'Delete this game with its stamps and photos? This cannot be undone.' }, keep: { es: 'No, dejarla', en: 'No, keep it' }, yes: { es: 'Sí, borrar', en: 'Yes, delete' }, full: { es: 'No hay lugar para más partidas. Borrá una primero.', en: 'There is no room for more games. Delete one first.' },
  up: { es: 'a {} m de altura', en: '{} m up' }, first: { es: 'recién empezada', en: 'just begun' }, stamps: { es: 'sellos', en: 'stamps' },
};
const ELSEWHERE = { map: { es: 'El mapa del viaje', en: 'The journey map' }, garage: { es: 'El garaje', en: 'The garage' }, paper: { es: 'El avión de papel', en: 'The paper plane' }, prop: { es: 'La hélice', en: 'The propeller' }, globe: { es: 'El globo terráqueo', en: 'The globe' }, last: { es: 'La última noche', en: 'The last evening' }, free: { es: 'Vuelo libre', en: 'Free flight' } };
const num = n => Math.round(n).toLocaleString(LANG.now === 'es' ? 'es-AR' : 'en');
// Where a game stands, in a few words: "Mission 3 · The High Road, 1,060 m up".
export function whereIn(d) {
  const at = known(d.at) ? d.at : null; if (!at) return Object.keys(d.stamps).length || d.seen.opening ? tr(ELSEWHERE.garage) : tr(W.first); const s = stepOf(at.id), name = s ? (s.kind === 'lab' ? tongue(s.title) : tongue(`${s.extra ? 'Bonus' : 'Mission ' + s.n} · ${s.title}`)) : tr(ELSEWHERE[at.id] || ELSEWHERE.free), p = at.k === 'plane' && at.snap?.pos;
  return p ? `${name}, ${tr(W.up).replace('{}', num(Math.hypot(p.x, p.y, p.z) - R))}` : name;
}
const span = s => (s < 90 ? '' : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`), stampsOf = d => Object.values(d.stamps).reduce((n, s) => n + ['done', 'clean', 'ace'].filter(k => s[k]).length, 0);
const day = ms => { const a = new Date(ms), b = new Date(), l = LANG.now === 'es' ? 'es-AR' : 'en-GB', at = a.toLocaleTimeString(l, { hour: '2-digit', minute: '2-digit', hour12: false }); return a.toDateString() === b.toDateString() ? at : a.toLocaleDateString(l, { day: 'numeric', month: 'short' }); };

export class Games {
  // on: { resume(), begin({ runway }) (the new game is there already), change() (another game is being played now) }
  constructor(progress, on) {
    this.p = progress; this.on = on; this.el = $('games'); this.box = document.createElement('div'); this.box.className = 'sheet card tape qp gm'; this.el.append(this.box); this.box.onclick = e => this.click(e.target.closest('button'));
    $('bBegin').onclick = () => on.resume(); $('bNew').onclick = () => this.open('new'); $('bGames').onclick = () => this.open('list'); addEventListener('keydown', e => { if (e.code === 'Escape' && !this.el.hidden) { e.stopImmediatePropagation(); this.close(); } }, true);
    onLang(() => { this.title(); if (!this.el.hidden) this.draw(); }); this.title();
  }
  title() {
    const old = !this.p.empty, n = this.p.games().length; $('start').classList.toggle('again', old); $('bBegin').innerHTML = old ? `<b>${tr(W.go)}</b><small></small>` : tr(W.start); if (old) $('bBegin').lastChild.textContent = whereIn(this.p.d);
    $('bNew').textContent = tr(old ? W.fresh : W.how); $('bGames').hidden = n < 2; $('bGames').textContent = `${tr(W.mine)} · ${n}`; $('bSkipToFly').hidden = old;
  }
  open(page) { this.page = page; this.ask = null; this.full = false; if (page === 'new') this.want = { fly: 'easy', sim: {}, all: false }; $('start').hidden = true; this.el.hidden = false; this.draw(); this.box.querySelector(page === 'new' ? '.modes button' : '.go')?.focus({ preventScroll: true }); }
  close() { this.el.hidden = true; $('start').hidden = false; this.title(); }
  draw() {
    const w = this.want, foot = more => `<nav>${more}<button class="alt" data-a="back">${tr(W.back)}</button></nav>`;
    if (this.page === 'new') this.box.innerHTML = `<header><h1>${tr(this.p.empty ? W.how : W.fresh)}</h1>${this.p.empty ? '' : `<p>${tr(W.safe)}</p>`}</header>${waysHtml(w.fly)}${w.fly === 'sim' ? simSwitches(w.sim) : ''}
      <div class="simset one"><button data-a="all" role="switch" aria-checked="${w.all}"><i></i><span><b>${tr(W.all)}</b><small>${tr(W.allSays)}</small></span></button></div>${foot(`<button class="go" data-a="story">${tr(W.story)}</button><button class="alt" data-a="runway">${tr(W.runway)}</button>`)}`;
    else this.box.innerHTML = `<header><h1>${tr(W.mine)}</h1>${this.full ? `<p class="bad">${tr(W.full)}</p>` : ''}</header><ul>${this.p.games().map(({ id, now, d }) => `<li data-id="${id}">${this.ask === id ? `<p>${tr(W.sure)}</p><button class="alt" data-a="keep">${tr(W.keep)}</button><button class="alt bad" data-a="yes">${tr(W.yes)}</button>`
      : `<div><b>${tr(W.game)} ${id} · ${tr((WAYS.find(x => x.id === d.set.fly) || WAYS[0]).name)}</b><span>${whereIn(d)}</span><small>${[`${stampsOf(d)} ${tr(W.stamps)}`, span(d.game.time), day(d.game.used)].filter(Boolean).join(' · ')}</small></div><button class="go" data-a="play">${tr(now ? W.go : W.play)}</button>${now ? '' : `<button class="alt" data-a="ask">${tr(W.away)}</button>`}`}</li>`).join('')}</ul>${foot(`<button class="alt" data-a="new">${tr(W.fresh)}</button>`)}`;
  }
  click(b) {
    if (!b) return; const { a, mode, sim } = b.dataset, w = this.want, id = b.closest('li')?.dataset.id;
    if (mode) { w.fly = mode; this.draw(); return void this.box.querySelector(`[data-mode=${mode}]`).focus({ preventScroll: true }); } if (sim) { w.sim[sim] = !w.sim[sim]; this.draw(); return void this.box.querySelector(`[data-sim=${sim}]`).focus({ preventScroll: true }); }
    if (a === 'all') { w.all = !w.all; this.draw(); return void this.box.querySelector('[data-a=all]').focus({ preventScroll: true }); } if (a === 'back') return this.close(); if (a === 'new') return this.open('new');
    if (a === 'story' || a === 'runway') { if (!this.p.fresh({ fly: w.fly, ...(w.fly === 'sim' ? { sim: { ...w.sim } } : {}), ...(w.all ? { all: true } : {}) })) { this.open('list'); this.full = true; return this.draw(); } this.el.hidden = true; this.on.change(); return this.on.begin({ runway: a === 'runway' }); }
    if (a === 'play') { if (id !== this.p.d.game.id) { if (!this.p.play(id)) { this.full = true; return this.draw(); } this.on.change(); } this.el.hidden = true; return this.on.resume(); }
    if (a === 'ask') this.ask = id; if (a === 'keep') this.ask = null; if (a === 'yes') { this.p.forget(id); this.ask = null; } this.draw();
  }
}
