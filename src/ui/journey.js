// The journey map: a tall paper poster you scroll from the garage in the pampas up to asteroid Pebble. The picture is
// drawn by poster.js; this file puts the 20 stickers, the chapter tapes, the ruler and the buttons on it, scrolls it, flies
// the little machine to the next stop, and opens the step cards, the chapter cards and the passport.
import { STEPS, EXTRAS, CHAPTERS, stepOf, nameOf } from '../game/steps.js';
import { KINDS, ART, calm, el, ink, sticker, marks } from './stickers.js';
import { plan, along, Poster, RULER, SIZE } from './poster.js';
import { Cards, ring } from './cards.js';
import { Passport, newsOf } from './passport.js';
import { LANG, onLang, setLang, t as tongue } from '../story/lang.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * t * (t * (6 * t - 15) + 10), at = id => STEPS.findIndex(s => s.id === id);
const svg = (d, w = 2.4) => `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</g></svg>`;
const ICON = {
  games: svg('<rect x="3.5" y="8" width="13" height="12.5" rx="1.5"/><path d="M7.5 4.5H19A1.5 1.5 0 0 1 20.5 6v11"/>'),
  how: svg('<circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.9 2.9 0 1 1 4 2.7c-.9.4-1.2 1-1.2 2M12 17v.1"/>'), film: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.2l5 2.8-5 2.8z"/>'), earth: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.5 3 3.5 15 0 18M12 3c-3.5 3-3.5 15 0 18"/>'),
  free: svg('<path d="M3 13l18-8-6 15-3.5-6z"/>'), up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>', 3), lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/></svg>',
};
const BOOK = '<svg viewBox="0 0 48 58" aria-hidden="true"><path d="M7 4h31a5 5 0 0 1 5 5v41a5 5 0 0 1-5 5H7z" fill="#8d2a22"/><path d="M5 3h30a5 5 0 0 1 5 5v41a5 5 0 0 1-5 5H5z" fill="#c23b2e"/><path d="M5 3h5v51H5z" fill="#a8302a"/><circle cx="25" cy="24" r="11" fill="none" stroke="#ffd98a" stroke-width="1.6"/><path d="M25 15q5 6 3.6 13h-7.2Q20 21 25 15zM21 26l-3 4 3.6-.6M29 26l3 4-3.6-.6" fill="#ffd98a"/><path d="M16 42h18M19 47h12" stroke="#ffd98a" stroke-width="2.2" stroke-linecap="round"/></svg>';
// The little machine for a step: its picture, its width in units and whether it flies nose first (planes) or upright.
const RIDE = s => s.id === 'm13' || s.id === 'ion' ? ['t-probe', 118, 0] : s.ch === 1 ? ['t-racer', 92, 1] : s.ch === 2 ? ['t-jet', 98, 1] : at(s.id) <= at('m8') ? ['t-rocket', 40, 0, 1] : ['t-ship', 72, 0, 1];
const FREE = [['racer', 'racer', 'Racer', 100], ['jet', 'jet', 'Jet', 100], ['rocket', 'm5', 'Your rocket', 52], ['lander', 'm12', 'Lander', 84], ['probe', 'm13', 'Probe', 100]];
const time = s => s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s * 10) / 10} s`, m = v => Math.round(v).toLocaleString('en-US') + ' m';
const BEST = { paper: v => `${Math.round(v)}% of the paper on the pitch`, time: v => `fastest ${time(v)}`, height: v => `highest ${m(v)}`, top: v => `highest ${m(v)}`, land: v => `landed ${m(v)} from the pad`, dist: v => `landed ${m(v)} from the mark`, fuel: v => `${Math.round(v)}% fuel left`, xenon: v => `${Math.round(v)}% xenon left`, hull: v => `hull at ${Math.round(v)}%`, landing: v => `touchdown at ${(+v).toFixed(1)} m/s`, vs: v => `touchdown at ${(+v).toFixed(1)} m/s`, speed: v => `top speed ${Math.round(v)} km/h`, laps: v => `${Math.round(v * 10) / 10} laps` };

const TOOLS = [['games', 'Games'], ['free', 'Free flight'], ['how', 'How to fly'], ['film', 'Opening film'], ['last', 'The last evening'], ['earth', 'Explore the Earth']];
export class Journey {
  constructor({ progress, sound, onGo, onOpening, onExplore, onFree, onGames, howto }) {
    Object.assign(this, { progress, sound, onGo, onOpening, onExplore, onFree, onGames, howto }); this.isOpen = false; this.cards = new Cards({ sound }); this.cam = 0; this.to = 0; this.rate = 10; this.t = 0; this.ft = 16.7;
    this.passport = new Passport({ progress, sound, onChange: what => this.changed(what), onClose: () => this.root?.querySelector('.jy-pass').focus({ preventScroll: true }) });
    onLang(() => this.root && this.reword()); this.onSize = () => this.isOpen && this.layout(); this.key = e => this.onKey(e); this.loop = now => this.frame(now);
  }

  // focus: the step to look at (the one just played) · chapter: show this chapter's card
  open({ focus, chapter, shelf } = {}) {
    if (!this.root) this.make(); ink(); const P = this.progress, nx = P.next() || STEPS.at(-1), here = P.get('mapAt'), first = !here && !P.count; this.isOpen = true; this.root.hidden = false; this.moving = null; this.drag = null;
    let from = here && stepOf(here) ? here : nx.id; if (at(from) > at(nx.id)) from = nx.id; const fly = at(from) < at(nx.id);
    this.now = nx.id; this.ghost = fly ? nx.id : null; this.s = 0; this.layout(); this.refresh(); this.park(from); addEventListener('resize', this.onSize); addEventListener('keydown', this.key, true); this.last = performance.now(); this.hush = this.last + 1000; cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.loop);
    const L = this.L, card = n => this.passport.isOpen ? this.wait(400, () => card(n)) : this.chapter(n), spot = id => L.at[id][1] + 20, run = ++this.run; this.wait = (ms, fn) => setTimeout(() => { if (this.isOpen && this.run === run) fn(); }, ms);
    if (shelf && this.canFree) { P.set('mapAt', nx.id); this.ghost = null; this.refresh(); this.park(nx.id); return this.jump(L.shelf.y); }   // back from a free flight
    if (first || (chapter === 1 && !P.count)) { P.set('mapAt', nx.id); this.jump(L.TOP); const y = spot(nx.id); if (calm()) { this.jump(y); this.wait(200, () => card(1)); } else this.wait(700, () => this.glide(y, 6.4, () => card(1))); return; }
    if (fly) { this.jump(spot(from)); this.wait(calm() ? 100 : 650, () => this.flight(from, nx.id, () => { const c = nx.ch; if (!P.seen('ch' + c) || chapter) card(chapter || c); })); return; }
    P.set('mapAt', nx.id); const f = focus && L.at[focus] ? focus : nx.id; this.jump(spot(f)); if (chapter || !P.seen('ch' + nx.ch)) this.wait(350, () => card(chapter || nx.ch)); else if (f !== nx.id) this.wait(450, () => this.glide(spot(nx.id), 1));
  }
  // hide(page, end): how the page goes away; end() when it is out of sight (main.js lets it melt into the scene behind it).
  close(hide = (r, end) => end()) {
    if (!this.isOpen) return; this.isOpen = false; this.run++; cancelAnimationFrame(this.raf); this.cards.close(); this.passport.close(true); this.moving = null; if (this.ghost) this.progress.set('mapAt', this.now);
    hide(this.root, () => { if (this.isOpen) return; this.root.hidden = true; this.poster.rest(); }); removeEventListener('resize', this.onSize); removeEventListener('keydown', this.key, true);
  }

  // ---------- Building the page ----------
  make() {
    this.run = 0; const root = this.root = el(`<section class="pr jy" hidden aria-label="Journey map"><canvas class="jy-gl" aria-hidden="true"></canvas><div class="jy-world"></div>
      <div class="jy-tools"><button data-t="games">${ICON.games}<span></span></button><button data-t="lang"></button><button data-t="free" hidden>${ICON.free}<span></span></button><button data-t="how">${ICON.how}<span></span></button><button data-t="film">${ICON.film}<span></span></button><button data-t="last" hidden>${ICON.film}<span></span></button><button data-t="earth">${ICON.earth}<span></span></button></div>
      <button class="jy-pass">${BOOK}<span></span></button><button class="jy-next pr-go" hidden>${ICON.up}<span></span></button></section>`, document.body);
    this.world = root.querySelector('.jy-world'); this.poster = new Poster(root.querySelector('canvas')); const q = s => root.querySelector(s);
    q('[data-t=lang]').onclick = () => setLang(LANG.now === 'es' ? 'en' : 'es'); this.reword();
    q('[data-t=games]').onclick = () => this.onGames?.(); q('[data-t=how]').onclick = () => this.how(); q('[data-t=film]').onclick = () => this.onOpening?.(); q('[data-t=last]').onclick = () => this.onEvening?.(); q('[data-t=earth]').onclick = () => this.onExplore?.(); q('[data-t=free]').onclick = () => this.glide(this.L.shelf.y, 1.6);
    q('.jy-pass').onclick = () => this.passport.open(); q('.jy-next').onclick = () => { this.settle(); this.glide(this.L.at[this.now][1] + 20, 0.9, () => this.stop(this.now)?.focus({ preventScroll: true })); };
    root.addEventListener('scroll', () => { root.scrollTop = root.scrollLeft = 0; });
    root.addEventListener('wheel', e => { e.preventDefault(); const k = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1; this.grab(); this.to = this.fit(this.to - clamp(e.deltaY * k, -420, 420) * 1.05 / this.L.u); this.rate = 11; }, { passive: false });
    root.addEventListener('pointerdown', e => { if (e.button || e.target.closest('.jy-tools, .jy-pass, .jy-next')) return; this.drag = { id: e.pointerId, y: e.clientY, cam: this.cam, moved: false, v: 0, t: performance.now(), last: e.clientY }; this.grab(); this.to = this.cam; });
    addEventListener('pointermove', e => { const d = this.drag; if (!d || d.id !== e.pointerId || !this.isOpen) return; const dy = e.clientY - d.y; if (!d.moved) { if (Math.abs(dy) < 7) return; d.moved = true; d.y = e.clientY; root.classList.add('drag'); return; }
      const now = performance.now(), dt = Math.max(1, now - d.t); d.v += ((e.clientY - d.last) / dt * 1000 / this.L.u - d.v) * Math.min(1, dt / 60); d.t = now; d.last = e.clientY; const c = d.cam + (e.clientY - d.y) / this.L.u, [a, b] = this.span(); this.cam = this.to = c < a ? a - (a - c) * 0.3 : c > b ? b + (c - b) * 0.3 : c; });
    const up = e => { const d = this.drag; if (!d || d.id !== e.pointerId) return; this.drag = null; if (!d.moved) return; root.classList.remove('drag'); this.noClick = performance.now(); const v = performance.now() - d.t > 90 ? 0 : clamp(d.v, -5200, 5200); this.rate = 3.4; this.to = this.fit(this.cam + v / this.rate); if (Math.abs(this.to - this.cam) < 4) this.rate = 9; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    root.addEventListener('click', e => { if (performance.now() - (this.noClick || -1e9) < 60) { e.stopPropagation(); e.preventDefault(); } }, true);
    root.addEventListener('focusin', e => { const b = e.target.closest('.jy-world [data-y]'); if (b && b.matches(':focus-visible')) { const y = +b.dataset.y, v = this.L.H / this.L.u / 2 - 120; if (Math.abs(y - this.cam) > v) { this.grab(); this.rate = 7; this.to = this.fit(y); } } });
  }
  // The words that stand on the page for good, in the language of now. The language button shows the one that can be changed to.
  reword() {
    const q = s => this.root.querySelector(s), k = LANG.now === 'es' ? 'en' : 'es', b = q('[data-t=lang]'); for (const [t, w] of TOOLS) q(`[data-t=${t}] span`).textContent = tongue(w); q('.jy-pass span').innerHTML = `<b></b>${tongue('stamps')}`; b.lang = k; b.title = LANG.all[k]; b.innerHTML = `<b>${k.toUpperCase()}</b><span>${LANG.all[k]}</span>`; this.root.setAttribute('aria-label', tongue('Journey map'));
    if (this.isOpen) { this.cards.close(); this.passport.close(true); this.layout(); this.refresh(); }
  }
  layout() {
    const W = innerWidth, H = innerHeight, L = this.L = plan(W, H), u = L.u; if (this.poster.ok) this.poster.build(L); const px = (x, y) => `left:${(W / 2 + x * u).toFixed(1)}px;top:${((L.TOP - y) * u).toFixed(1)}px`; this.px = px;
    this.root.style.setProperty('--u', u); this.root.style.setProperty('--d', SIZE * u + 'px'); this.world.style.height = L.TOP * u + 'px'; this.root.classList.toggle('narrow', !L.wide); this.root.classList.toggle('plainbg', !this.poster.ok);
    this.world.innerHTML = tongue(`${this.ruler()}${L.marks.map(k => `<div class="jy-mark" style="left:${(RULER * u - 5).toFixed(1)}px;top:${((L.TOP - k.y) * u).toFixed(1)}px"><b>${k.b}</b><span>${k.t}</span></div>`).join('')}<div class="jy-dim" style="${px(L.dim.x, L.dim.y)}"><b>2,500 m</b><span>up</span></div>
      <div class="jy-title" style="${px(L.cx, L.titleY)}"><b>Cielito</b><span>From a field near Buenos Aires to asteroid Pebble</span></div>
      ${L.tapes.map(t => { const c = CHAPTERS[t.n - 1]; return `<button class="jy-tape c${t.n}" data-ch="${t.n}" data-y="${t.y}" style="${px(t.x, t.y)};--r:${t.rot}deg"><b>Chapter ${t.n}: ${c.title}</b><span>${c.place}</span></button>`; }).join('')}
      ${[...STEPS, ...EXTRAS].map(s => `<button class="jy-stop ${s.kind === 'lab' ? 'lab-s' : s.extra ? 'extra' : ''}" data-id="${s.id}" data-y="${L.at[s.id][1]}" style="${px(...L.at[s.id])}"></button>`).join('')}
      <div class="jy-shelf" style="${px(L.shelf.x, L.shelf.y)}"><h3></h3><div>${FREE.map(([k, , name]) => `<button data-free="${k}" data-y="${L.shelf.y}" aria-label="${name}"></button>`).join('')}</div></div><div class="jy-me"><img alt="" draggable="false">${'<svg viewBox="0 0 40 70" class="fire" aria-hidden="true"><path d="M8 0C2 24 12 44 20 68C28 44 38 24 32 0z" fill="#f08a2c"/><path d="M13 0C9 18 16 30 20 46C24 30 31 18 27 0z" fill="#ffd95a"/></svg>'}</div>`);
    this.me = this.world.querySelector('.jy-me'); this.world.querySelectorAll('.jy-stop').forEach(b => { b.onclick = () => { this.settle(); this.card(b.dataset.id); }; }); this.world.querySelectorAll('.jy-tape').forEach(b => { b.onclick = () => { if (!b.classList.contains('shut')) this.chapter(+b.dataset.ch, true); }; });
    this.world.querySelectorAll('[data-free]').forEach(b => { b.onclick = () => { if (this.canFree) this.onFree?.(b.dataset.free); else { ring(this.sound, 'miss', 0.35); this.shake(b); } }; });
    if (this.parked) { this.refresh(); this.moving ? this.settle() : this.park(this.parked); } this.cam = this.to = this.fit(this.cam);
  }
  // The paper ruler: metres over the field, metres again over the sea, then kilometres on the star paper.
  ruler() {
    const { u, TOP, yD, heights: h, M } = this.L, w = RULER, out = [], num = (y, t, big) => `<text x="${w - 11}" y="${y}" class="${big ? 'big' : ''}">${t}</text>`;
    const piece = (y0, y1, cls, body) => { const H = y1 - y0; out.push(`<svg class="jy-ruler ${cls}" viewBox="0 0 ${w} ${H}" style="left:0;top:${((TOP - y1) * u).toFixed(1)}px;width:${w * u}px;height:${(H * u).toFixed(1)}px" aria-hidden="true"><rect class="wood" width="${w}" height="${H}"/><path class="edge" d="M${w - 1.5} 0V${H}"/>${body(y => (y1 - y).toFixed(1))}</svg>`); };
    const metres = (y0, k, top) => f => { let p = '', t = ''; for (let q = 0; q <= top; q += 20) { const y = f(y0 + q * k), l = q % 200 === 0 ? 22 : q % 100 === 0 ? 15 : 8; p += `M${w} ${y}h-${l}`; if (q % 200 === 0) t += num(y - 5, q > 999 ? `<tspan class="k">${tongue(q.toLocaleString('en-US'))}</tspan>` : q, 1); } return `<path class="tick" d="${p}"/>${t}<text x="${w - 11}" y="${+f(y0) + 22}" class="unit">${tongue('metres')}</text>`; };
    piece(156, h.seamA - 6, 'day', metres(h.g0, h.kA, 1600)); piece(h.sea - 62, h.air + 27, 'day', metres(h.sea, h.kB, 2000));
    piece(h.air + 36, yD - 14, 'night', f => { let p = '', t = ''; for (const q of [2.5, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 40, 50]) { const y = f(h.hC(q)), big = [3, 5, 10, 20, 50].includes(q); p += `M${w} ${y}h-${big ? 22 : 12}`; if (big) t += num(y - 5, q, 1); } return `<path class="tick" d="${p}"/>${t}<text x="${w - 14}" y="${+f(h.hC(3)) + 22}" class="unit">km</text>`; });
    piece(yD + 24, h.hD(18.8), 'sun', f => { let p = '', t = ''; for (let q = 1.5; q <= 18; q += 0.5) { const y = f(h.hD(q)), big = q % 2 === 0; p += `M${w} ${y}h-${big ? 22 : q % 1 === 0 ? 14 : 8}`; if (big) t += num(y - 5, q, 1); } return `<path class="tick" d="${p}"/>${t}<text x="${w - 14}" y="${+f(h.hD(2)) + 22}" class="unit">km</text>`; }); return out.join('');
  }
  stop(id) { return this.world.querySelector(`.jy-stop[data-id="${id}"]`); }
  // Put the right state on every sticker, tape and button.
  refresh() {
    const P = this.progress, L = this.L; this.root.classList.toggle('dark', false);
    for (const s of [...STEPS, ...EXTRAS]) {
      const b = this.stop(s.id), got = P.stamps(s.id), done = !!got.done, open = P.open(s.id) && s.id !== this.ghost, now = s.id === this.now && !this.ghost && !P.finished; b.classList.toggle('locked', !open); b.classList.toggle('done', done); b.classList.toggle('open', open && !done); b.classList.toggle('now', now); b.classList.toggle('star', L.at[s.id][1] > L.heights.air + 20);
      b.innerHTML = tongue(`<span class="bob">${sticker(s, open ? '' : 'locked')}<b class="num">${s.kind === 'lab' ? 'Garage' : s.extra ? 'Bonus' : s.n}</b>${open ? '' : `<i class="shut">${ICON.lock}</i>`}${done ? marks(got) : ''}${now ? '<em class="play">Play</em>' : ''}</span><span class="tag">${s.title}</span>`);
      b.setAttribute('aria-label', tongue(`${nameOf(s)}: ${s.title}. ${done ? 'Done, ' + KINDS.filter(k => got[k]).length + ' of 3 stamps' : open ? 'Open' : 'Locked. First: ' + this.before(s).title}`)); const t = b.querySelector('.tag'), x = L.W / 2 + L.at[s.id][0] * L.u, w = t.offsetWidth / 2, lo = RULER * L.u + 6 + w, hi = L.W - 6 - w; t.style.setProperty('--dx', `${(clamp(x, lo, hi) - x).toFixed(1)}px`);
    }
    this.done = P.finished; const top = P.next()?.ch || 6; this.world.querySelectorAll('.jy-tape').forEach(b => b.classList.toggle('shut', !(P.all || P.get('all')) && +b.dataset.ch > top)); this.canFree = P.finished || P.all || !!P.get('all'); this.root.querySelector('[data-t=last]').hidden = !(P.done('m13') || P.all || P.get('all')); this.root.querySelector('[data-t=free]').hidden = !this.canFree;
    const shelf = this.world.querySelector('.jy-shelf'); shelf.classList.toggle('shut', !this.canFree); shelf.querySelector('h3').textContent = tongue(this.canFree ? 'Free flight: take anything out for a spin' : 'Free flight opens when you have met Pebble'); shelf.querySelectorAll('button').forEach((b, i) => { const [, img, name, w] = FREE[i]; b.innerHTML = this.canFree ? `<span><img src="${ART}${img}.webp" alt="" draggable="false" style="width:${w}%"></span>${tongue(name)}` : `<span><i class="pen" style="width:${w}%;--m:url(${new URL(ART + img + '-p.webp', document.baseURI).href})"><img src="${ART}${img}-p.webp" alt="" draggable="false"></i></span>${tongue(name)}`; });
    this.root.querySelector('.jy-pass b').textContent = tongue(`${P.count} of ${STEPS.length * 3}`); const news = newsOf(P), pass = this.root.querySelector('.jy-pass'); pass.classList.toggle('new', !!news); pass.dataset.new = tongue(news === 'photo' ? 'New photo!' : 'New paint!'); this.root.querySelector('.jy-next span').textContent = tongue(`Next: ${stepOf(this.now).title}`);
  }
  before(s) { if (s.after) return stepOf(s.after); for (let i = 0; i < at(s.id); i++) if (!this.progress.done(STEPS[i].id)) return STEPS[i]; return STEPS[Math.max(0, at(s.id) - 1)]; }
  changed(what) { if (!this.isOpen) return; if (what === 'reset') { this.run++; this.parked = null; this.close(); this.open({ focus: 'tunnel', chapter: 1 }); return; } this.refresh(); }

  // ---------- Scrolling ----------
  span() { const v = this.L.H / this.L.u / 2; return [v, this.L.TOP - v]; } fit(y) { const [a, b] = this.span(); return clamp(y, a, b); } jump(y) { this.move = null; this.cam = this.to = this.fit(y); }
  // A hand on the map stops a glide (and finishes a flight).
  grab() { if (this.move) { const f = this.move.done; this.move = null; this.to = this.cam; if (f && !this.moving) f(); } if (this.moving) this.settle(); }
  glide(y, sec = 1, done) { y = this.fit(y); if (calm() || Math.abs(y - this.cam) < 3) { this.jump(y); done?.(); return; } this.move = { a: this.cam, b: y, t: 0, sec, done }; }

  // ---------- The little machine ----------
  // Beside a sticker, waiting. The path is stitched up to there.
  spot(id) { const [x, y] = this.L.at[id], w = RIDE(stepOf(id))[1], side = !this.L.wide && x < this.L.cx ? 1 : -1; return [x + side * (SIZE * 0.44 + w / 2), y + 8]; }
  park(id) { this.parked = id; this.s = this.L.stop[id]; const [img, w, plane] = RIDE(stepOf(id)); this.dress(img, w); const [x, y] = this.spot(id); this.rest = { x, y, a: plane ? 7 : -7, plane }; }
  dress(img, w) { const i = this.me.querySelector('img'); if (this.wear !== img || !i.getAttribute('src')) { this.wear = img; i.src = ART + img + '.webp'; } this.me.style.width = w * this.L.u + 'px'; }
  flight(a, b, done) {
    if (calm()) { this.land(b); done?.(); return; } const L = this.L, s0 = L.stop[a], s1 = L.stop[b], ride = RIDE(stepOf(b)); this.dress(ride[0], ride[1]); this.me.classList.toggle('burn', !!ride[3]); this.me.classList.add('fly'); ring(this.sound, ride[2] ? 'paper' : 'whoomph', 0.4); this.moving = { a, b, s0, s1, t: 0, sec: clamp(1.6 + (s1 - s0) / 420, 2.1, 5), done, ride, p0: this.spot(a), p1: this.spot(b) };
  }
  land(id) { const m = this.moving; this.moving = null; this.ghost = null; this.me.classList.remove('fly', 'burn'); this.progress.set('mapAt', id); this.refresh(); this.park(id); const b = this.stop(id); if (!calm()) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } ring(this.sound, 'pop', 0.7); return m; }
  settle() { if (this.moving) { const m = this.land(this.moving.b); this.wait(420, () => m.done?.()); } }
  shake(b) { if (!calm()) b.animate([{ translate: '0' }, { translate: '-5px' }, { translate: '5px' }, { translate: '-2px' }, { translate: '0' }], { duration: 280 }); }

  frame(now) {
    if (!this.isOpen) return; this.raf = requestAnimationFrame(this.loop); const raw = now - this.last, dt = Math.min(0.05, Math.max(0, raw / 1000)); this.last = now; this.ft += (raw - this.ft) * 0.05; if (!calm()) this.t += dt; const L = this.L, u = L.u;
    if (this.moving) {   // along the path; the camera goes with it
      const m = this.moving; m.t += dt / m.sec; const k = ease(Math.min(1, m.t)), p = along(L, m.s0 + (m.s1 - m.s0) * k), i = clamp(m.t / 0.16, 0, 1), o = clamp((1 - m.t) / 0.2, 0, 1), w = Math.min(i, o), q = w * w * (3 - 2 * w), r = m.t < 0.5 ? m.p0 : m.p1, x = r[0] + (p.x - r[0]) * q, y = r[1] + (p.y - r[1]) * q; let a; this.s = m.s0 + (m.s1 - m.s0) * k;
      if (m.ride[2]) { const back = Math.cos(p.a) < -0.02; m.flip = back; a = -p.a * 180 / Math.PI; if (back) a += 180; a *= q; if (Math.abs(a) > 180) a -= 360 * Math.sign(a); this.me.style.transform = this.pin(x, y, a, back ? -1 : 1); } else { a = 90 - p.a * 180 / Math.PI; a = ((a + 540) % 360) - 180; this.me.style.transform = this.pin(x, y, a * q); }
      this.cam += (this.fit(y + 10) - this.cam) * (1 - Math.exp(-dt * 5)); this.to = this.cam; if (m.t >= 1) { this.land(m.b); this.wait(520, () => m.done?.()); }
    } else {
      if (this.move) { const m = this.move; m.t += dt / m.sec; this.cam = this.to = m.a + (m.b - m.a) * ease(Math.min(1, m.t)); if (m.t >= 1) { this.move = null; m.done?.(); } } else if (!this.drag?.moved) { this.cam += (this.to - this.cam) * (1 - Math.exp(-dt * this.rate)); if (Math.abs(this.to - this.cam) < 0.05) this.cam = this.to; }
      const r = this.rest; if (r) this.me.style.transform = this.pin(r.x, r.y + Math.sin(this.t * 2.1) * 3, r.a + Math.sin(this.t * 1.6) * 2.4);
    }
    if (this.poster.ok && (!(this.cards.isOpen || this.passport.isOpen) || this.cam !== this.seen || this.poster.fresh)) { this.poster.fresh = false; this.seen = this.cam; this.poster.draw(this.cam, this.t, this.s); } this.world.style.transform = `translate3d(0,${(L.H / 2 - (L.TOP - this.cam) * u).toFixed(2)}px,0)`;
    const y = L.at[this.now][1], v = L.H / u / 2, off = y - this.cam, far = Math.abs(off) > v + 30 && !this.moving && !this.move && now > this.hush && !this.done; if (far !== this.far) { this.far = far; this.root.querySelector('.jy-next').hidden = !far; } if (far) this.root.querySelector('.jy-next').classList.toggle('down', off < 0);
  }
  pin(x, y, a, flip = 1) { const L = this.L; return `translate(${(L.W / 2 + x * L.u).toFixed(1)}px,${((L.TOP - y) * L.u).toFixed(1)}px) translate(-50%,-50%) rotate(${a.toFixed(1)}deg) scaleX(${flip})`; }

  // ---------- Cards ----------
  card(id) {
    const s = stepOf(id), P = this.progress, got = P.stamps(id), done = !!got.done, open = P.open(id), b = this.stop(id), best = Object.entries(P.d?.best?.[id] || {}).filter(([k]) => BEST[k]).map(([k, v]) => BEST[k](v)), back = () => b?.focus({ preventScroll: true }), go = opts => () => this.onGo(id, opts);
    const body = `<header>${sticker(s, open ? '' : 'locked')}<div><p class="pr-kick">${nameOf(s)}</p><h1>${s.title}</h1><p class="pr-q">${s.q}</p></div></header>
      <div class="pr-cols">${s.brief ? `<ol class="pr-brief">${s.brief.map(t => `<li>${t}</li>`).join('')}</ol>` : `<p class="pr-brief one">${s.short}. Build it, try it, and see what happens.</p>`}<ul class="pr-goals">${KINDS.map(k => `<li class="${got[k] ? 'on' : ''}" data-k="${k}"><i>${k[0].toUpperCase()}</i><span>${s.goals[k]}</span></li>`).join('')}</ul></div>
      ${best.length ? `<p class="pr-nums">Your best: ${best.join(', ')}</p>` : ''}${done ? `<p class="pr-take">“${s.take}”</p>` : ''}${id === 'boca' ? `<label class="pr-words"><span>Your banner says</span><input maxlength="16" spellcheck="false" autocomplete="off" placeholder="DALE BOCA" value="${String(P.get('banner', '')).replace(/[&<>"]/g, '')}"></label>` : ''}`;
    if (!open) { const f = this.before(s); ring(this.sound, 'miss', 0.3); this.cards.show('pr-step shut', body.replace('</header>', `</header><p class="pr-first">${ICON.lock}First: ${f.title}</p>`), [{ label: `Show me ${f.kind === 'lab' ? 'the garage' : nameOf(f)}`, fn: () => this.glide(this.L.at[f.id][1] + 20, 1, () => { const e = this.stop(f.id); e.focus({ preventScroll: true }); this.shake(e); }) }], back, `${s.title}, locked`, true); return; }
    const list = [{ label: 'Start', fn: go(), arrow: 1 }]; if (s.kind === 'rocket' && P.build(id)) list.push({ label: 'Fly the last build', fn: go({ fly: true }) }); if (id === 'm12' && done) list.push({ label: 'Start from Moon orbit', fn: go({ from: 'moon' }) });
    const root = this.cards.show('pr-step', body, list, back, s.title, true), words = root?.querySelector('.pr-words input'); if (words) words.oninput = () => P.set('banner', words.value.trim());   // a name, a greeting: whatever should fly over the stadium
  }
  chapter(n, again = false) { const c = CHAPTERS[n - 1], s = STEPS.find(x => x.ch === n && !this.progress.done(x.id)); this.progress.seen('ch' + n); this.cards.card({ tape: `Chapter ${n}`, title: c.title, place: c.place, text: c.text, button: again ? 'Back to the map' : 'Let’s go', onGo: () => { if (!again && s && this.progress.open(s.id)) this.glide(this.L.at[s.id][1] + 20, 0.5, () => this.card(s.id)); }, onEsc: () => {} }); }
  // main.js gives one line of text ("Q / E: rudder · G: gear. Let go..."): keys become key caps, the rest short tips.
  how() {
    const keys = [], tips = []; for (const r of tongue(String(this.howto?.() || '').trim()).split(/ · |(?<=[.!?])\s+/).filter(Boolean)) { const q = /^([^:.]{1,26}): (.+?)\.?$/.exec(r); if (q) keys.push(q); else tips.push(r); }
    const caps = k => k.split(/ (?:or|o) /).map(g => g.split(' / ').map(x => `<kbd>${x}</kbd>`).join('')).join(`<em>${tongue('or')}</em>`), what = t => t.replace(/^(.*?) ?\((.+)\)$/, '$1<small>$2</small>');
    this.cards.show('pr-how', `<h1>How to fly</h1>${keys.length ? `<dl class="pr-keys">${keys.map(([, k, t]) => `<div class="${t.length > 22 ? 'long' : ''}"><dt>${caps(k)}</dt><dd>${what(t)}</dd></div>`).join('')}</dl>` : ''}<ul>${tips.map(p => `<li>${p}</li>`).join('')}</ul>`, [{ label: 'Got it', fn: () => {} }], () => {}, 'How to fly', true);
  }

  onKey(e) {
    if (!this.isOpen || this.cards.isOpen || this.passport.isOpen || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); const k = e.key, page = this.L.H / this.L.u, go = d => { e.preventDefault(); this.grab(); this.rate = 9; this.to = this.fit(this.to + d); }, busy = this.move || this.moving;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') go(150); else if (k === 'ArrowDown' || k === 's' || k === 'S') go(-150); else if (k === 'PageUp') go(page * 0.8); else if (k === 'PageDown') go(-page * 0.8); else if (k === 'Home') { e.preventDefault(); this.grab(); this.glide(this.L.TOP, 1.8); } else if (k === 'End') { e.preventDefault(); this.grab(); this.glide(0, 1.8); }
    else if (k === 'Enter' || k === ' ' || k === 'Escape') { if (busy) { e.preventDefault(); if (!e.repeat) this.skip(); } else if (k !== 'Escape' && !this.root.contains(document.activeElement)) { e.preventDefault(); if (!e.repeat) this.card(this.now); } }
  }
  // Enter during a glide or a flight: be there now.
  skip() { if (this.moving) this.settle(); else if (this.move) { const m = this.move; this.move = null; this.cam = this.to = m.b; m.done?.(); } }
}
