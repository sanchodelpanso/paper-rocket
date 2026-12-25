// The phone: somebody of the story calls. It rings, the player answers, and the two talk: the caller aloud, Tomi in short answers to choose from.
//   await phone.call('mum')                    in the middle of the screen, with the game waiting behind it
//   await phone.call('mum', { air: true })     in flight: a small card where the notes hang; nobody has to let go of the stick (it answers by itself after a while)
//   live: true in calls.js                    not a call at all: the person stands there and talks to him (nothing rings, no telephone voice). set: 'name' beside `say` remembers whether he took the first answer
//   phone.tick(dt)                             once a picture; phone.auto: the test pilot is on the phone, too
// Hanging up is always allowed. What is said and by whom: story/calls.js, lines.js, people.js.
import { CALLS } from '../story/calls.js';
import { LANG, t as tongue } from '../story/lang.js';
import { ES, TALK } from '../story/es.js';
import { PEOPLE, calledOf, faceOf } from '../story/people.js';
import { narrator } from '../story/narrator.js';
import { Sound } from '../platform/audio.js';
import { progress } from '../game/progress.js';
import { el } from './stickers.js';

const UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.600 3.200l3 4.600-2 2.300c1 2.500 3.800 5.300 6.300 6.300l2.300-2 4.600 3c.300 2-1.800 3.900-3.800 3.500C9.400 19.400 4.600 14.600 3.100 7c-.400-2 1.500-4.100 3.500-3.800z" fill="currentColor"/></svg>';
const linesOf = c => c.script.flatMap(s => typeof s === 'string' ? [s] : s.once ? [s.once] : Object.values(s.say).filter(Boolean));
export class Phone {
  constructor() { this.root = null; this.auto = false; this.key = e => this.onKey(e); }
  get busy() { return !!this.root; }
  call(id, { air = false } = {}) {
    const c = CALLS[id]; if (!c) return Promise.resolve(false); this.hang(false); const p = PEOPLE[c.who], own = this.own = LANG.now === 'es' && linesOf(c).every(l => ES[l]), who = calledOf(c.who, own), w = (es, en) => own ? es : en; Object.assign(this, { id, c, air, i: -1, t: 0, state: 'ring', beep: 0, told: new Set() });
    const root = this.root = el(`<section class="ph ${air ? 'air' : 'full'} ${c.live ? 'live' : 'ring'}" role="dialog" aria-label="${who.name} ${c.live ? w('te habla', 'talks to you') : w('te llama', 'calls')}" style="--c:${p.tint}"><div class="ph-card">
      <span class="ph-face"><i></i><i></i><img src="${faceOf(c.who)}" alt="" draggable="false"></span>
      <div class="ph-words"><h3>${who.name}<small>${who.place}</small></h3><p class="ph-line">${c.live ? '…' : w('te está llamando …', 'is calling …')}</p><div class="ph-say"></div></div>
      <div class="ph-keys"><button class="ph-yes" aria-label="${w('Atender', 'Answer')}">${UP}<span>${w('Atender', 'Answer')}</span></button><button class="ph-no" aria-label="${w('Cortar', 'Hang up')}" title="${w('Cortar', 'Hang up')}">${UP}</button></div></div></section>`, document.body);
    this.line = root.querySelector('.ph-line'); this.says = root.querySelector('.ph-say'); const tap = (q, f) => { const b = root.querySelector(q); b.tabIndex = air ? -1 : 0; b.addEventListener(air ? 'pointerdown' : 'click', e => { e.preventDefault(); e.stopPropagation(); f(); }); return b; };
    const yes = tap('.ph-yes', () => this.answer()); tap('.ph-no', () => this.hang()); addEventListener('keydown', this.key, true); if (!air && !c.live) yes.focus({ preventScroll: true }); if (c.live) { this.state = 'wait'; this.left = 0.5; }
    narrator.load(linesOf(c));
    return new Promise(done => { this.done = done; });
  }
  answer() { if (this.state !== 'ring') return; this.root.classList.remove('ring'); Sound.it?.play('click', 0.6); this.line.textContent = '…'; this.state = 'wait'; this.t = 0; this.left = 0.45; }
  next() {
    const s = this.c.script[++this.i]; this.says.innerHTML = ''; if (!s) return this.hang(true);
    if (typeof s === 'string') return this.speak(s); if (s.once) return this.told.has(s.once) ? this.next() : this.speak(s.once);
    this.state = 'choose'; this.t = 0; this.options = Object.entries(s.say).map(([text, line], i) => { const b = el(`<button><img src="${faceOf('tomi')}" alt="" draggable="false"><span>${this.own ? TALK[text] || tongue(text) : text}</span></button>`, this.says), go = e => { e?.preventDefault(); e?.stopPropagation(); if (this.state === 'choose') this.choose(i); }; b.tabIndex = this.air ? -1 : 0; b.addEventListener(this.air ? 'pointerdown' : 'click', go); return { b, line }; }); if (!this.air) this.options[0].b.focus({ preventScroll: true });
  }
  choose(i) { const o = this.options[i]; Sound.it?.play('pop', 0.5, 1.1); this.options.forEach((q, k) => q.b.classList.add(k === i ? 'mine' : 'gone')); this.state = 'wait'; this.t = 0; this.left = 0.85; this.then = o.line; const s = this.c.script[this.i]; if (s?.set) progress.set(s.set, i === 0); }
  speak(id) { this.told.add(id); this.state = 'talk'; this.line.textContent = narrator.say(id, 0.45, { phone: !this.c.live }); this.line.classList.remove('new'); void this.line.offsetWidth; this.line.classList.add('new'); this.root.classList.add('talk'); }
  hang(heard = false) { if (!this.root) return; removeEventListener('keydown', this.key, true); narrator.stop(); const r = this.root, d = this.done; this.root = this.done = null; r.classList.add('out'); setTimeout(() => r.remove(), 260); Sound.it?.play('click', 0.4, 0.8); d?.(heard); }
  tick(dt) {
    if (!this.root) return; this.t += dt;
    if (this.state === 'ring') { if ((this.beep -= dt) <= 0) { this.beep = 2.1; this.trill(); } if (this.t > (this.auto ? 0.9 : this.air ? 5.5 : 1e9)) this.answer(); }
    else if (this.state === 'wait') { if ((this.left -= dt) <= 0) { const id = this.then; this.then = null; if (id) this.speak(id); else this.next(); } }
    else if (this.state === 'talk') { if (narrator.over) { this.root.classList.remove('talk'); this.next(); } }
    else if (this.state === 'choose' && this.t > (this.auto ? 0.9 : this.air ? 9 : 1e9)) this.choose(0);
  }
  // Two little bells, twice.
  trill() { const s = Sound.it; if (!s?.ctx || s.muted) return; for (const d of [0, 0.42]) for (let i = 0; i < 6; i++) setTimeout(() => this.state === 'ring' && this.root && s.blip(i % 2 ? 1180 : 940, i % 2 ? 1180 : 940, 0.06, 'triangle', 0.1), (d + i * 0.055) * 1000); }
  onKey(e) {
    if (!this.root || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key, n = ['1', '2', '3'].indexOf(k), take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (n >= 0 && this.state === 'choose' && this.options[n]) { take(); return this.choose(n); } if (k === 'Enter' && this.state === 'ring') { take(); return this.answer(); }
    if (this.air) return;   // in flight every other key flies the plane
    e.stopImmediatePropagation(); if (k === 'Escape') { e.preventDefault(); return this.hang(); } if ((k === 'Enter' || k === ' ') && !e.repeat) { if (this.state === 'talk') { e.preventDefault(); narrator.stop(); } else if (this.state === 'ring') { e.preventDefault(); this.answer(); } }
    else if (k.startsWith('Arrow') && this.state === 'choose') { e.preventDefault(); const i = this.options.findIndex(o => o.b === document.activeElement), l = this.options.length; this.options[(i + (k === 'ArrowLeft' || k === 'ArrowUp' ? l - 1 : 1)) % l].b.focus(); }
  }
}
export const phone = new Phone();
