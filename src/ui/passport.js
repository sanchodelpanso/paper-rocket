// The passport: a little booklet with a page of ink stamps for every chapter, the photo album, the paint shop, the Master
// Rocketeer sticker and two settings. Arrow keys, tabs or a swipe turn the pages; Escape closes it.
import { STEPS, EXTRAS, CHAPTERS, stepOf, nameOf } from '../game/steps.js';
import { PAINTS, paintOf, paintOpen } from '../game/paints.js';
import { album, MOMENTS } from '../game/album.js';
import { KINDS, ART, calm, el, ink, stamp, master } from './stickers.js';
import { ring, CROSS } from './cards.js';
import { licence, places } from './book.js';
import { t as tongue } from '../story/lang.js';

const SPREADS = ['Pilot', 'Chapters 1, 2', 'Chapters 3, 4', 'Chapters 5, 6', 'Album', 'Paint shop'], ALBUM = 4, SHOP = 5;
const page = (html, n) => html.replace('</footer>', `<em>${n}</em></footer>`);
export const acesOf = progress => STEPS.filter(s => progress.stamps(s.id).ace).length;
// What is waiting in there: 'paint' (a new colour), 'photo' (a picture not looked at yet) or null.
export const newsOf = progress => PAINTS.filter(p => paintOpen(p, acesOf(progress), progress)).length > progress.get('paintSeen', 1) ? 'paint' : album.count() > progress.get('photoSeen', 0) ? 'photo' : null;

// The racer's picture in another paint: red becomes hex, cream becomes trim, light and shade stay.
let photo = null;
export async function painted(canvas, paint) {
  photo ||= (async () => { const im = new Image(); im.src = ART + 'racer.webp'; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height); })();
  const src = await photo, W = src.width, H = src.height, g = canvas.getContext('2d'), hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = hex(paint.hex), T = hex(paint.trim), out = new ImageData(W, H), s = src.data, o = out.data, plain = paint.id === 'red', st = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }; canvas.width = W; canvas.height = H;
  for (let i = 0; i < s.length; i += 4) {
    const r = s[i], gr = s[i + 1], b = s[i + 2]; let q = [r, gr, b];
    if (!plain) {   // x: how red; between red and cream the two paints mix, so no old red is left along the seams
      const x = (r - Math.max(gr, b)) / (r + 1), red = Math.min(1, Math.max(0, (x - 0.12) / 0.44)), m = Math.max(st(0.12, 0.2, x) * st(26, 56, r), st(0.05, 0.12, (r - b) / (r + 1)) * st(0.68, 0.8, gr / (r + 1)) * st(46, 90, r)), v = r / 214, k = r / 240;
      q = q.map((c, j) => { const p = v < 1 ? A[j] * v : A[j] + (255 - A[j]) * (v - 1) * 1.6; return c * (1 - m) + (p * red + T[j] * k * (1 - red)) * m; });
    }
    o[i] = q[0]; o[i + 1] = q[1]; o[i + 2] = q[2]; o[i + 3] = s[i + 3];
  }
  g.putImageData(out, 0, 0);
}

export class Passport {
  // onChange('all' | 'reset' | 'paint') tells the map that something changed; onClose: the booklet was closed.
  constructor({ progress, sound, onChange, onClose }) { Object.assign(this, { progress, sound, onChange, onClose }); this.root = null; this.key = e => this.onKey(e); }
  get isOpen() { return !!this.root; }
  open(at = null) {
    this.close(true); ink(); const nx = this.progress.next(), news = newsOf(this.progress); this.at = at ?? (news === 'paint' ? SHOP : news === 'photo' ? ALBUM : 1 + Math.floor(((nx ? nx.ch : 6) - 1) / 2));
    const root = this.root = el(`<section class="pr pr-over ps" role="dialog" aria-modal="true" aria-label="Passport"><div class="ps-book"><div class="ps-tabs" role="tablist">${SPREADS.map((t, i) => `<button role="tab" data-i="${i}">${t}</button>`).join('')}</div>${CROSS}<div class="ps-pages"><div class="ps-side l"></div><div class="ps-side r"></div></div><button class="ps-turn back" aria-label="Page back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button class="ps-turn next" aria-label="Next page"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div></section>`, document.body);
    this.L = root.querySelector('.l'); this.R = root.querySelector('.r'); this.t0 = performance.now(); root.querySelector('.pr-x').onclick = () => this.close(); root.onclick = e => { if (e.target === root && performance.now() - this.t0 > 350) this.close(); };
    root.querySelectorAll('.ps-tabs button').forEach(b => { b.onclick = () => this.turn(+b.dataset.i); }); root.querySelector('.ps-turn.back').onclick = () => this.turn(this.at - 1); root.querySelector('.ps-turn.next').onclick = () => this.turn(this.at + 1);
    let x0 = null; root.addEventListener('pointerdown', e => { x0 = [e.clientX, e.clientY]; }); root.addEventListener('pointerup', e => { if (x0 && Math.abs(e.clientX - x0[0]) > 55 && Math.abs(e.clientY - x0[1]) < 60) { const d = e.clientX < x0[0] ? 1 : -1; this.big ? this.other(d) : this.turn(this.at + d); } x0 = null; });
    this.fill(this.L, this.at, 0); this.fill(this.R, this.at, 1); this.tabs(); addEventListener('keydown', this.key, true); ring(this.sound, 'paper', 0.6, 0.85); root.querySelector(`.ps-tabs [data-i="${this.at}"]`).focus({ preventScroll: true });
  }
  close(quiet = false) { if (!this.root) return; removeEventListener('keydown', this.key, true); this.root.remove(); this.root = this.big = null; if (!quiet) { ring(this.sound, 'paper', 0.4); this.onClose?.(); } }
  tabs() { this.root.querySelectorAll('.ps-tabs button').forEach((b, i) => b.setAttribute('aria-selected', i === this.at)); this.root.querySelector('.ps-turn.back').disabled = this.at === 0; this.root.querySelector('.ps-turn.next').disabled = this.at === SPREADS.length - 1; }
  // Turn to another pair of pages: the leaf swings over the fold.
  turn(i) {
    i = Math.max(0, Math.min(SPREADS.length - 1, i)); if (i === this.at || this.busy) return; const on = i > this.at; this.at = i; this.tabs(); ring(this.sound, 'paper', 0.55, 0.9 + Math.random() * 0.2);
    if (calm()) { this.fill(this.L, i, 0); this.fill(this.R, i, 1); return; }
    const first = on ? this.R : this.L, last = on ? this.L : this.R, leaf = first.cloneNode(true), root = this.root, tall = getComputedStyle(first.parentElement).flexDirection === 'column', ax = tall ? 'rotateX' : 'rotateY', d = tall ? (on ? 90 : -90) : (on ? -90 : 90); leaf.querySelectorAll('canvas').forEach(c => c.remove()); leaf.classList.add('leaf'); first.after(leaf); this.fill(first, i, on ? 1 : 0); this.busy = true;
    leaf.animate([{ transform: `perspective(1600px) ${ax}(0deg)`, filter: 'brightness(1)' }, { transform: `perspective(1600px) ${ax}(${d}deg)`, filter: 'brightness(.72)' }], { duration: 190, easing: 'ease-in', fill: 'forwards' }).onfinish = () => {
      leaf.remove(); if (this.root !== root) { this.busy = false; return; } const old = last.cloneNode(true); old.classList.add('under'); last.before(old); this.fill(last, i, on ? 0 : 1);
      last.animate([{ transform: `perspective(1600px) ${ax}(${-d}deg)`, filter: 'brightness(.8)' }, { transform: `perspective(1600px) ${ax}(0deg)`, filter: 'brightness(1)' }], { duration: 230, easing: 'ease-out' }).onfinish = () => { old.remove(); this.busy = false; };
    };
  }
  fill(side, spread, half) {
    side.innerHTML = tongue(!spread ? page(half ? places() : licence(), half + 1) : spread < ALBUM ? this.chapter(spread * 2 + half - 1) : spread === ALBUM ? this.photos(half) : half ? this.more() : this.paint());
    if (spread === ALBUM) { this.progress.set('photoSeen', album.count()); this.onChange?.('photo'); side.querySelectorAll('button.ps-pic').forEach(b => { b.onclick = () => this.show(b.dataset.id); }); } else if (spread === SHOP) half ? this.wireMore(side) : this.wirePaint(side);
  }
  // The album: a photograph from every mission, or its empty place. A tap makes it big and says what is going on there.
  photos(half) {
    const every = [...STEPS.filter(s => s.n), ...EXTRAS], half1 = Math.ceil(every.length / 2) - 1, list = half ? every.slice(half1) : every.slice(0, half1), n = album.count();
    return `<div class="ps-page ps-album ${half ? 'r' : ''}" style="--n:${list.length}">${half ? '' : `<header><div><h2>Album</h2><p>${n ? 'Tap a photo to look closer' : 'A photo from every mission will hang here'}</p></div></header>`}<div class="ps-pics">${list.map((s, i) => { const src = album.src(s.id), a = [-1.6, 1.3, 0.9, -1.2, -0.7, 1.7, -1.1][i % 7]; return src ? `<button class="ps-pic" data-id="${s.id}" style="--a:${a}deg"><img src="${src}" alt=""><span>${MOMENTS[s.id].name}</span></button>` : `<div class="ps-pic none"><i>${s.n || '★'}</i><span>${s.title}</span></div>`; }).join('')}</div><footer>${half ? '' : `${n} of ${Object.keys(MOMENTS).length} photos`}<em>${half ? 10 : 9}</em></footer></div>`;
  }
  show(id) {
    const step = stepOf(id), m = MOMENTS[id], more = id === 'm11' ? Object.entries(this.progress.get('photos', {})).filter(([k]) => k !== 'earth').map(([, p]) => p) : [], had = this.big; this.shown = id;
    const e = this.big = el(`<div class="ps-big" role="dialog" aria-label="${m.name}"><figure><img src="${album.src(id)}" alt=""><figcaption><small>${nameOf(step)} · ${step.title}</small><b>${m.name}</b><p>${m.text}</p>${more.length ? `<div class="ps-extra">${more.map(p => `<span><img src="${p.src}" alt="">${p.name}</span>`).join('')}</div>` : ''}</figcaption></figure></div>`, this.root);
    had?.remove(); e.onclick = v => { v.stopPropagation(); this.hide(); }; ring(this.sound, 'paper', 0.45, 1.1); if (had) e.style.animation = e.firstElementChild.style.animation = 'none';
  }
  hide() { if (!this.big) return; this.big.remove(); this.big = null; ring(this.sound, 'paper', 0.3, 1.2); this.root.querySelector(`.ps-pic[data-id="${this.shown}"]`)?.focus({ preventScroll: true }); }
  other(d) { const ids = Object.keys(MOMENTS).filter(id => album.src(id)), i = ids.indexOf(this.shown) + d; if (ids[i]) this.show(ids[i]); }
  chapter(n) {
    const c = CHAPTERS[n - 1], P = this.progress, list = STEPS.filter(s => s.ch === n), got = list.reduce((a, s) => a + KINDS.filter(k => P.stamps(s.id)[k]).length, 0);
    return `<div class="ps-page" style="--rows:${list.length}"><header><b>${n}</b><div><h2>${c.title}</h2><p>${c.place}</p></div></header><div class="ps-rows${list.length > 6 ? ' many' : ''}">${list.map(s => `<div class="ps-row ${P.open(s.id) ? '' : 'shut'}"><span><small>${s.kind === 'lab' ? 'Garage' : 'Mission ' + s.n}</small>${s.title}</span>${KINDS.map(k => `<i class="${P.stamps(s.id)[k] ? 'on' : ''}" data-k="${k}" title="${s.goals[k]}">${P.stamps(s.id)[k] ? stamp(k, s) : ''}</i>`).join('')}</div>`).join('')}</div><footer>${got} of ${list.length * 3} stamps<em>${n + 2}</em></footer></div>`;
  }
  paint() {
    const P = this.progress, aces = acesOf(P), all = P.all || P.get('all'), now = P.get('paint', 'red');
    return `<div class="ps-page ps-shop"><header><div><h2>Paint shop</h2><p>${aces === 1 ? 'You have 1 Ace stamp' : `You have ${aces} Ace stamps`}</p></div></header><div class="ps-plane"><canvas width="381" height="224"></canvas><b>${paintOf(now).name}</b></div><div class="ps-pots" role="radiogroup" aria-label="Paint">${PAINTS.map(p => { const open = all || paintOpen(p, aces, P); return `<button role="radio" data-id="${p.id}" aria-checked="${p.id === now}" ${open ? '' : 'aria-disabled="true"'} class="${open ? '' : 'shut'}" style="--c:${p.hex};--t:${p.trim}"><svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 4c14-2 26 9 25 24c0 9-5 12-3 19c1 7-7 10-11 5c-3-4-8-3-13-3C13 49 4 40 5 27C6 14 16 6 30 4z" fill="var(--c)"/><path d="M14 24c2-7 8-11 15-12" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" opacity=".55"/><circle cx="37" cy="33" r="7.5" fill="var(--t)"/></svg><span>${open ? p.name : p.after ? p.what : `${p.aces} ${p.aces === 1 ? 'Ace' : 'Aces'}`}</span></button>`; }).join('')}</div><footer>Aces open new colours<em>11</em></footer></div>`;
  }
  wirePaint(side) {
    const cv = side.querySelector('canvas'), P = this.progress; painted(cv, paintOf(P.get('paint', 'red'))); P.set('paintSeen', PAINTS.filter(p => paintOpen(p, acesOf(P), P)).length); this.onChange?.('paint');
    side.querySelectorAll('.ps-pots button').forEach(b => { b.onclick = () => { if (b.classList.contains('shut')) { ring(this.sound, 'miss', 0.35); b.animate?.([{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '0' }], { duration: 220 }); return; }
      P.set('paint', b.dataset.id); const p = paintOf(b.dataset.id); side.querySelectorAll('.ps-pots button').forEach(x => x.setAttribute('aria-checked', x === b)); side.querySelector('.ps-plane b').textContent = tongue(p.name); painted(cv, p); ring(this.sound, 'pop', 0.6); if (!calm()) cv.animate([{ scale: 1 }, { scale: 1.07 }, { scale: 1 }], { duration: 260 }); this.onChange?.('paint'); }; });
  }
  more() {
    const P = this.progress, won = P.done('m13'), on = !!P.get('all');
    return `<div class="ps-page ps-more"><div class="ps-master ${won ? 'won' : ''}">${won ? master() : '<span class="ghost"><b>Master Rocketeer</b>This sticker waits for you at asteroid Pebble.</span>'}</div><button class="ps-switch" role="switch" aria-checked="${on}"><i></i><span><b>Let me try everything</b>Opens every lesson and mission right now.</span></button><div class="ps-over"><button class="pr-alt ps-reset">Start over</button><p>Clears all stamps, photos, paints and rockets.</p></div><footer><em>12</em></footer></div>`;
  }
  wireMore(side) {
    const P = this.progress, sw = side.querySelector('.ps-switch'); sw.onclick = () => { const v = !P.get('all'); P.set('all', v); sw.setAttribute('aria-checked', v); ring(this.sound, v ? 'pop' : 'tick', 0.6); this.fill(this.L, this.at, 0); this.onChange?.('all'); };
    const box = side.querySelector('.ps-over'); box.querySelector('button').onclick = () => { box.innerHTML = tongue('<p class="ask">All your stamps, photos, paints and rockets will be gone. Really?</p><button class="pr-alt keep">Keep them</button><button class="pr-alt yes">Yes, start over</button>'); box.classList.add('sure'); box.querySelector('.keep').focus(); box.querySelector('.keep').onclick = () => { this.fill(side, this.at, 1); side.querySelector('.ps-reset').focus(); }; box.querySelector('.yes').onclick = () => { P.reset(); album.clear(); this.close(true); this.onChange?.('reset'); }; };
  }
  onKey(e) {
    if (!this.root || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); const k = e.key;
    if (this.big) { e.preventDefault(); if (k === 'ArrowLeft') this.other(-1); else if (k === 'ArrowRight') this.other(1); else if (k === 'Escape' || k === 'Enter' || k === ' ') this.hide(); return; }
    if (k === 'Escape') { e.preventDefault(); if (performance.now() - this.t0 > 200) this.close(); } else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); this.turn(this.at - 1); } else if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); this.turn(this.at + 1); }
    else if (k === 'Tab') { const f = [...this.root.querySelectorAll('button:not([disabled])')].filter(b => b.offsetWidth), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
    else if (k === 'Enter' && !this.root.contains(document.activeElement)) e.preventDefault();
  }
}
