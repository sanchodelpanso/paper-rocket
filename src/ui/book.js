// The pilot's book: what is drawn on its two pages (the passport shows them as its first pair, ui/passport.js), and the moment a new stamp goes in:
//   await book.stamp('ice')     the book opens, the player holds the stamp down (longer: more ink) and it stays there for good. book.auto: the test pilot stamps by itself
// What it holds is kept in progress ('book': id → how much ink, 0.4 … 1).
import { SEALS, PLACES, SPACE, stampOf } from '../story/travel.js';
import { PEOPLE, faceOf } from '../story/people.js';
import { t as tongue, tr } from '../story/lang.js';
import { narrator } from '../story/narrator.js';
import { progress } from '../game/progress.js';
import { Sound } from '../platform/audio.js';
import { calm, confetti, el, ink as paper, rng } from './stickers.js';

const has = id => progress.get('book', {})[id], INK = 'fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
// The little pictures in the stamps, 100 × 70, cut like a rubber stamp: lines and flat shapes in one ink.
const PIC = {
  prop: `<g ${INK}><circle cx="50" cy="35" r="6" fill="currentColor"/><path d="M50 29C40 20 42 6 50 3c8 3 10 17 0 26zM50 41c10 9 8 23 0 26c-8-3-10-17 0-26z" fill="currentColor"/><path d="M28 35a22 22 0 0 1 6-15M72 35a22 22 0 0 1-6 15"/></g>`,
  jet: '<path d="M12 40l46-9l14-20h7l-4 21l13 3l6-7h4l-2 12l2 12h-4l-6-7l-13 3l4 21h-7l-14-20z" transform="translate(0 -4)" fill="currentColor"/>',
  rocket: `<path d="M50 2c12 10 15 24 12 42H38C35 26 38 12 50 2zM36 34l-10 14v10l12-8zM64 34l10 14v10l-12-8zM43 48h14l-7 18z" fill="currentColor"/><circle cx="50" cy="24" r="5" fill="#fdf8ec"/>`,
  berg: `<g ${INK}><path d="M20 40L36 12l10 9l10-15l24 34z"/><path d="M36 12l4 14l-6 14M56 6l2 18l8 16M8 46q6-5 12 0t12 0t12 0t12 0t12 0t12 0t12 0"/><path d="M28 54q6-5 12 0t12 0t12 0t12 0"/></g>`,
  drum: `<g ${INK}><ellipse cx="50" cy="24" rx="28" ry="9"/><path d="M22 24v26c0 5 13 9 28 9s28-4 28-9V24M22 28l10 28l11-24l10 27l11-27l9 24l5-28"/><path d="M36 17L20 3M64 17L82 4" stroke-width="4"/></g>`,
  bridge: `<g ${INK}><path d="M4 48h92M26 60V8M74 60V8M22 60h8M70 60h8M26 20h0M4 40Q18 34 26 12Q50 58 74 12Q82 34 96 40"/><path d="M36 48V28M44 48V36M56 48V36M64 48V28M14 48V34M86 48V34" stroke-width="2"/></g>`,
  liberty: `<g ${INK}><path d="M42 62h22l-4-30q-1-8-7-8t-8 7zM50 24a6 6 0 1 0 .1 0M44 13l-4-6M50 11V3M57 13l4-6M59 30L70 10M66 10h8M70 10V4"/><path d="M34 66h38"/></g>`,
  clock: `<g ${INK}><path d="M38 66V22h24v44M36 22h28L50 3zM38 38h24"/><circle cx="50" cy="30" r="5.500"/><path d="M50 27v3l2 1M44 66V46M50 66V46M56 66V46"/></g>`,
  heart: `<path d="M50 34C34 24 40 10 50 18C60 10 66 24 50 34z" fill="currentColor"/><g ${INK}><path d="M28 64V34l6-8l6 8v30M60 64V34l6-8l6 8v30M40 42h20M6 58L28 40M94 58L72 40M10 64h80"/><path d="M40 58l9-6M60 58l-9-6"/></g>`,
  aurora: `<g ${INK}><path d="M10 26Q26 6 42 20T74 14T94 18M14 36Q30 16 46 30T78 24M18 18v14M28 13v16M40 19v14M52 22v14M64 17v14M78 14v12"/><path d="M8 62L30 42l12 10l18-16l32 26z" fill="currentColor"/></g>`,
  kili: `<g ${INK}><path d="M6 60L36 20h26l32 40z"/><path d="M36 20l-7 12l8-3l5 7l7-8l6 7l6-7l8 5l-7-13M20 66h60"/></g>`,
  moai: `<g ${INK}><path d="M32 64V22q0-12 16-12t15 11v14l5 9h-6v8H50v12M32 24h26l8 4M44 32h8"/><path d="M12 66h70"/></g>`,
  opera: `<g ${INK}><path d="M10 54h80M16 54q2-26 22-34q-2 18 6 34M36 54q4-30 26-38q-2 20 6 38M62 54q2-16 18-22q-2 12 4 22"/><path d="M10 62q6-5 12 0t12 0t12 0t12 0t12 0t12 0"/></g>`,
  lantern: `<g ${INK}><path d="M38 24h24v26H38zM38 24l12-12l12 12M50 12V4M4 28h24v18H4zM72 28h24v18H72zM28 37h10M62 37h10M12 28v18M20 28v18M80 28v18M88 28v18"/><circle cx="50" cy="37" r="6" fill="currentColor"/><path d="M40 58q10 8 20 0M34 63q16 12 32 0" stroke-width="2.500"/></g>`,
  kettle: `<g ${INK}><path d="M30 60h40q8-22-8-32H38q-16 10-8 32zM40 28q10-10 20 0M50 21v-4M36 30Q50 2 64 30M70 44l16-14l4 4"/><path d="M88 22q-5-5 0-9t0-9M96 26q-4-4 0-8t0-8" stroke-width="2.500"/></g>`,
  craters: `<g ${INK}><path d="M34 8a28 28 0 1 0 28 40A30 30 0 0 1 34 8z" fill="currentColor"/><circle cx="50" cy="35" r="28"/><circle cx="58" cy="22" r="6"/><circle cx="66" cy="38" r="4"/><circle cx="88" cy="12" r="6" fill="currentColor"/></g>`,
  flag: `<g ${INK}><path d="M4 62Q50 34 96 62M40 48V6M40 8h34l-6 9l6 9H40" /><path d="M40 8h34l-6 9l6 9H40z" fill="currentColor"/><path d="M60 58a6 3 0 1 0 .1 0M20 62a5 2 0 1 0 .1 0"/></g>`,
  stone: `<g ${INK}><path d="M22 40L30 18l18-8l20 6l12 18l-8 20l-20 10l-20-6z"/><path d="M44 28a6 5 0 1 0 .1 0M62 42a5 4 0 1 0 .1 0M38 48a3 2 0 1 0 .1 0"/><path d="M10 10v8M6 14h8M90 8v8M86 12h8M92 54v6M89 57h6" stroke-width="2.500"/></g>`,
  globe: `<g ${INK}><circle cx="50" cy="35" r="27"/><path d="M23 35h54M50 8c14 14 14 40 0 54c-14-14-14-40 0-54M28 20q22 10 44 0M28 50q22-10 44 0"/></g>`,
};
let uid = 0;
const B = (es, en) => tr({ es, en }), called = p => p.es ? B(p.es, p.name) : tongue(p.name);
// One stamp as it comes off the rubber: words round the rim, the picture in the middle, a little uneven.
export function print(id, ink = 1) {
  const p = stampOf(id), n = 'st' + (++uid), r = rng([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0), tilt = ((r() - 0.5) * 22).toFixed(1), top = called(p).toUpperCase(), low = (p.land ? B(p.tierra || tongue(p.land), p.land) : B('Licencia de piloto', 'Pilot’s licence')).toUpperCase(), fit = (t, m) => Math.min(17, m / t.length * 1.62).toFixed(1);
  const S = { round: ['M80 6a74 74 0 1 0 .01 0z', 'M80 13a67 67 0 1 0 .01 0z', 'M80 40a40 40 0 1 0 .01 0z'], shield: ['M80 4L148 18V84q0 50-68 72Q12 134 12 84V18z', 'M80 12L141 25V84q0 44-61 64Q19 128 19 84V25z', ''], box: ['M8 30h144v100H8z', 'M15 37h130v86H15z', ''], oval: ['M80 28c44 0 74 22 74 52s-30 52-74 52S6 110 6 80s30-52 74-52z', 'M80 35c40 0 67 19 67 45s-27 45-67 45S13 106 13 80s27-45 67-45z', ''], hex: ['M44 10h72l38 70l-38 70H44L6 80z', 'M48 17h64l34 63l-34 63H48L14 80z', ''], tri: ['M80 6l76 136H4z', 'M80 20l64 115H16z', ''] }[p.shape || 'round'];
  const circle = (p.shape || 'round') === 'round', holes = Array.from({ length: 26 }, () => `<circle cx="${(r() * 160).toFixed(0)}" cy="${(r() * 160).toFixed(0)}" r="${(0.6 + r() * (2.6 - ink * 1.4)).toFixed(1)}"/>`).join('');
  const words = circle ? `<path id="${n}a" d="M80 80m-51 0a51 51 0 0 1 102 0" fill="none"/><path id="${n}b" d="M80 80m-62 0a62 62 0 0 0 124 0" fill="none"/><text font-size="${fit(top, 158)}"><textPath href="#${n}a" startOffset="50%" text-anchor="middle">${top}</textPath></text><text font-size="${fit(low, 158)}"><textPath href="#${n}b" startOffset="50%" text-anchor="middle">${low}</textPath></text><g transform="translate(41 50) scale(.78)">${PIC[p.pic]}</g>`
    : p.shape === 'tri' ? `<g transform="translate(47 54) scale(.66)">${PIC[p.pic]}</g><text x="80" y="118" font-size="${fit(top, 92)}" text-anchor="middle">${top}</text><text x="80" y="131" font-size="${Math.min(10.5, fit(low, 100))}" text-anchor="middle">${low}</text>`
    : `<text x="80" y="${p.shape === 'shield' ? 44 : p.shape === 'hex' ? 42 : p.shape === 'oval' ? 56 : 54}" font-size="${fit(top, p.shape === 'box' ? 118 : p.shape === 'oval' ? 92 : 94)}" text-anchor="middle">${top}</text><g transform="translate(${p.shape === 'shield' || p.shape === 'hex' ? '38 50) scale(.84)' : '47 59) scale(.64)'}">${PIC[p.pic]}</g><text x="80" y="${p.shape === 'shield' ? 124 : p.shape === 'hex' ? 126 : 117}" font-size="${Math.min(12.5, fit(low, p.shape === 'box' ? 118 : 76))}" text-anchor="middle">${low}</text>`;
  return `<svg class="stp" viewBox="0 0 160 160" role="img" aria-label="${p.name}${p.land ? ', ' + p.land : ''}" style="color:${p.ink};--a:${tilt}deg;opacity:${(0.5 + 0.46 * ink).toFixed(2)}"><mask id="${n}m"><rect width="160" height="160" fill="#fff"/><g fill="#000">${holes}</g></mask><g mask="url(#${n}m)"><path d="${S[0]}" fill="none" stroke="currentColor" stroke-width="4.5"/><path d="${S[1]}" fill="none" stroke="currentColor" stroke-width="1.6"/><g fill="currentColor" font-family="Fredoka, sans-serif" font-weight="700" letter-spacing=".6">${words}</g></g></svg>`;
}
const slot = (p, cls = '') => { const v = has(p.id); return `<div class="bk-slot ${v ? 'on' : ''} ${cls}" data-id="${p.id}">${v ? print(p.id, v) : `<i></i>`}</div>`; };
// The left page: the licence. Seals that are not earned yet show only their outline.
export const licence = () => `<div class="ps-page bk-lic"><header><div><p>República Argentina · Escuela del Aire</p><h2>${B('Licencia de piloto', 'Pilot’s licence')}</h2></div></header><div class="bk-body"><figure class="bk-photo ${has('prop') ? 'ok' : ''}"><img src="${faceOf('tomi')}" alt="Tomi" draggable="false"></figure>
  <dl><dt>${B('Nombre', 'Name')}</dt><dd>${PEOPLE.tomi.full} <em>“Tomi”</em></dd><dt>${B('Su campo', 'Home field')}</dt><dd>${PEOPLE.tomi.place}</dd><dt>${B('Le enseñó', 'Taught by')}</dt><dd>${PEOPLE.beto.name}</dd><dt>${B('Firma', 'Signed')}</dt><dd class="sig">Tomi</dd></dl>
  <div class="bk-seals">${SEALS.map(p => `<div>${slot(p)}<b>${called(p)}</b></div>`).join('')}</div></div><footer>${B('Puede volar solo', 'May fly alone')}</footer></div>`;
// The right page: places. Once Tomi has a stamp from space (or is getting one: beyond), there is a row for those, too.
export const places = (beyond = SPACE.some(p => has(p.id))) => { if (beyond) { const n = [...PLACES, ...SPACE].filter(p => has(p.id)).length; return `<div class="ps-page bk-places two"><header><div><h2>${B('Aterrizó en', 'Landed at')}</h2></div></header><div class="bk-grid">${PLACES.map(p => slot(p)).join('')}</div><h3>${B('Y más allá del cielo', 'And beyond the sky')}</h3><div class="bk-grid sky">${SPACE.map(p => slot(p)).join('')}</div><footer>${n} ${B('de', 'of')} ${PLACES.length + SPACE.length}</footer></div>`; } const got = PLACES.filter(p => has(p.id)).length; return `<div class="ps-page bk-places"><header><div><h2>${B('Aterrizó en', 'Landed at')}</h2><p>${got ? got === 1 ? B('Un sello de muy lejos', 'One stamp from far away') : B(`${got} sellos de toda la Tierra`, `${got} stamps from all over the Earth`) : B('El primer sello espera en el sur', 'The first stamp waits far in the south')}</p></div></header><div class="bk-grid" style="--n:${PLACES.length}">${PLACES.map(p => slot(p)).join('')}</div><footer>${got} ${B('de', 'of')} ${PLACES.length}</footer></div>`; };

class Book {
  constructor() { this.root = null; this.auto = false; this.key = e => this.onKey(e); }
  get busy() { return !!this.root; }
  has(id) { return !!has(id); }
  // tell: a line of the story to go with it
  stamp(id, { tell = null, spanish = false } = {}) {
    const p = stampOf(id); if (!p || this.root) return Promise.resolve(); this.id = id; this.ink = 0; this.held = false; this.t = 0; this.state = 'ready'; const seal = SEALS.includes(p), who = p.by || 'beto';
    paper(); const root = this.root = el(`<section class="pr pr-over bk" role="dialog" aria-modal="true" aria-label="${B('Tu libro de piloto', 'Your pilot’s book')}"><div class="ps-book"><div class="ps-pages"><div class="ps-side l">${licence()}</div><div class="ps-side r">${places(SPACE.includes(p) || undefined)}</div></div></div>
      <div class="bk-tool" style="--c:${p.ink}"><svg viewBox="0 0 120 170" aria-hidden="true"><ellipse cx="60" cy="24" rx="25" ry="21" fill="#b8763f"/><ellipse cx="52" cy="17" rx="10" ry="7" fill="#d59a62"/><path d="M46 38q14 8 28 0l5 62H41z" fill="#a4652f"/><path d="M24 100h72l8 26H16z" fill="#8a5226"/><path d="M13 126h94v14H13z" fill="${p.ink}"/></svg></div>
      <div class="bk-low"><p></p><button class="bk-press" style="--c:${p.ink}"><i></i><b>${B('Mantené apretado', 'Hold to stamp')}</b></button></div></section>`, document.body);
    root.classList.add(seal ? 'left' : 'right'); this.at = root.querySelector(`.bk-slot[data-id="${id}"]`); this.at.classList.add('next'); this.tool = root.querySelector('.bk-tool'); this.btn = root.querySelector('.bk-press'); const words = root.querySelector('.bk-low p'); if (tell) { words.innerHTML = `<img src="${faceOf(who)}" alt="" draggable="false"><span>${narrator.say(tell)}</span>`; } else words.remove();
    const down = e => { e.preventDefault(); this.press(true); }, up = () => this.press(false); for (const b of [this.btn, this.tool, this.at]) b.addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('pointercancel', up); this.off = () => { removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('keydown', this.key, true); addEventListener('keyup', this.key, true); Sound.it?.play('paper', 0.6, 0.85); return new Promise(done => { this.done = done; });
  }
  press(on) { if (this.state !== 'ready' || this.t < 0.35) return; if (on) { if (!this.held) { this.held = true; Sound.it?.play('tick', 0.5, 0.7); } } else if (this.held) this.down(); }
  down() {
    this.held = false; this.state = 'down'; this.t = 0; const v = +Math.max(0.35, Math.min(1, this.ink)).toFixed(2), all = { ...progress.get('book', {}), [this.id]: v }; progress.set('book', all); this.at.innerHTML = print(this.id, v); this.at.classList.add('on', 'new'); this.tool.classList.add('hit'); { const now = el(places(SPACE.some(s => s.id === this.id) || undefined)); for (const q of ['header p', 'footer']) { const a = this.root.querySelector(`.ps-side.r ${q}`), b = now.querySelector(q); if (a && b) a.textContent = b.textContent; } } Sound.it?.play('stamp', 0.9, SEALS.some(s => s.id === this.id) ? 0.85 : 1);
    const b = this.root.querySelector('.ps-book'); if (!calm()) b.animate([{ translate: '0 0' }, { translate: '2px 6px' }, { translate: '0 -2px' }, { translate: '0 0' }], { duration: 220, delay: 60 }); const r = this.at.getBoundingClientRect(); this.stop = confetti(this.root, { n: 34, at: [r.x + r.width / 2, r.y + r.height / 2], cols: [stampOf(this.id).ink, '#efbf3f', '#fffdf6'] });
    this.btn.innerHTML = `<b>${B('Cerrá el libro', 'Close the book')}</b>`; this.btn.classList.add('ok'); this.btn.onclick = () => { if (this.t > 0.5) this.close(); };
  }
  tick(dt) {
    if (!this.root) return; this.t += dt;
    if (this.state === 'ready') {
      if (this.held) this.ink = Math.min(1, this.ink + dt / 0.9); if (this.auto && this.t > 0.8) { this.held = true; if (this.ink > 0.8) this.down(); }
      const r = this.at.getBoundingClientRect(), k = this.held ? 1 : 0, s = r.width / 104; this.sq = (this.sq || 0) + (k - (this.sq || 0)) * Math.min(1, dt * 16); this.tool.style.transform = `translate(${(r.x + r.width / 2).toFixed(1)}px, ${(r.y + r.height * 0.62 - (1 - this.sq) * (r.height * 0.42 + Math.sin(this.t * 3) * 5)).toFixed(1)}px) translate(-50%, -100%) scale(${s.toFixed(3)}, ${(s * (1 - 0.06 * this.sq * (0.4 + this.ink))).toFixed(3)})`; this.btn.style.setProperty('--p', `${this.ink * 100}%`);
      if (this.held && this.ink >= 1 && !this.full) { this.full = true; Sound.it?.play('checkpoint', 0.4, 1.2); this.btn.querySelector('b').textContent = B('¡Ahora soltá!', 'Now let go!'); }
    } else if (this.t > (this.auto ? 1.4 : 9) && (this.auto || narrator.over)) this.close();
  }
  close() { if (!this.root || this.state !== 'down') return; removeEventListener('keydown', this.key, true); removeEventListener('keyup', this.key, true); this.off(); this.stop?.(); const r = this.root, d = this.done; this.root = this.done = null; this.full = false; this.sq = 0; r.classList.add('out'); setTimeout(() => r.remove(), 280); Sound.it?.play('paper', 0.5); d?.(); }
  onKey(e) { if (!this.root || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); if ([' ', 'Enter'].includes(e.key) || (e.key === 'Escape' && this.state === 'down')) { e.preventDefault(); if (e.repeat) return; if (this.state === 'down') { if (e.type === 'keydown' && this.t > 0.5) this.close(); } else this.press(e.type === 'keydown'); } }
}
export const book = new Book();
