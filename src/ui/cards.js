// The cards that lie over the game: the result of a flight (stamps slam down one after the other), a flight that went
// wrong (a joke stamp across crumpled paper) and the chapter card. Enter presses the main button, Escape goes to the map,
// the arrow keys move between the buttons. Styles: journey.css (.pr-*).
import { CHAPTERS, nameOf } from '../game/steps.js';
import { units } from './widgets.js';
import { face } from '../story/people.js';
import { LANG, t as tongue, tr } from '../story/lang.js';
import { KINDS, ART, calm, el, ink, stamp, sticker, master, confetti, rng } from './stickers.js';

const FALL = { stamp: [170, 60, 0.12, 'square', 0.3], paper: [700, 500, 0.05, 'triangle', 0.08], chapter: [392, 784, 0.4, 'triangle', 0.2], win: [520, 1040, 0.35, 'triangle', 0.25], pop: [500, 900, 0.07, 'sine', 0.2], checkpoint: [660, 990, 0.18, 'triangle', 0.2], tick: [1200, 1100, 0.03, 'square', 0.06], miss: [300, 200, 0.15, 'triangle', 0.15] };
// Play a sample, or its little blip when the file is missing.
export const ring = (sound, id, vol = 0.6, rate = 1) => { try { if (!sound?.play(id, vol, rate) && FALL[id]) { const [a, b, d, t, v] = FALL[id]; sound?.blip?.(a * rate, b * rate, d, t, v); } } catch {} };

// ---------- Paper scenes for the chapters: torn layers with our own machines on them ----------
const noise = seed => { const r = rng(seed), a = Array.from({ length: 512 }, r); return x => { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f); return a[i & 511] * (1 - t) + a[(i + 1) & 511] * t - 0.5; }; };
// A sheet torn along the top: white torn edge, then the colour. shape(x) → y; W × H is the picture.
export function torn(seed, shape, col, { W = 640, H = 260, edge = 4.4, rough = 4 } = {}) {
  const n = noise(seed), m = noise(seed + 9), top = [], in_ = [];
  for (let x = -10; x <= W + 10; x += 4) { const y = shape(x) + n(x / 26) * rough + n(x / 7 + 90) * rough * 0.5; top.push(`${x} ${y.toFixed(1)}`); in_.push(`${x} ${(y + edge * (0.75 + m(x / 13) * 1.2) + m(x / 4 + 50) * 1.6).toFixed(1)}`); }
  return `<g class="sheet-t"><path fill="#fffdf6" d="M${top.join('L')}V${H + 20}H-10z"/><path fill="${col}" d="M${in_.join('L')}V${H + 20}H-10z"/></g>`;
}
const star4 = (x, y, r, c = '#fff3cf') => `<path fill="${c}" transform="translate(${x} ${y}) rotate(8)" d="M0-${r}Q${r * 0.16}-${r * 0.16} ${r} 0Q${r * 0.16} ${r * 0.16} 0 ${r}Q-${r * 0.16} ${r * 0.16}-${r} 0Q-${r * 0.16}-${r * 0.16} 0-${r}z"/>`;
const dots = (seed, n, W = 640, H = 260) => { const r = rng(seed); return Array.from({ length: n }, () => `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * H).toFixed(0)}" r="${(0.8 + r() * 1.4).toFixed(1)}" fill="#fff6dc" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`).join(''); };
const cloud = (x, y, s, c = '#fffdf8') => `<g class="sheet-t" transform="translate(${x} ${y}) scale(${s})"><path fill="${c}" d="M-60 16a19 19 0 0 1 3-37a30 30 0 0 1 53-15a25 25 0 0 1 43 12a20 20 0 0 1 14 39q-4 2-10 1z"/></g>`;
const pic = (name, x, y, w, a = 0, cls = '') => `<img class="${cls}" src="${ART}${name}.webp" alt="" draggable="false" style="left:${x / 6.4}%;top:${y / 2.6}%;width:${w / 6.4}%;--a:${a}deg">`;
const rect = c => `<rect width="640" height="260" fill="${c}"/>`;
const SCENES = {
  1: () => [rect('#8ccbe6') + torn(1, x => 86 + Math.sin(x / 90) * 6, '#a9dcee') + torn(2, x => 128 + Math.sin(x / 120 + 2) * 6, '#cdebf2') + cloud(150, 62, 0.9) + cloud(520, 46, 0.7) + torn(3, x => 178 - 30 * Math.exp(-(((x - 440) / 120) ** 2)) - 14 * Math.sin(x / 70), '#a8cf8a') + torn(4, x => 206 + 8 * Math.sin(x / 100 + 1), '#7db45c') + torn(5, x => 232 + 5 * Math.sin(x / 60), '#5f9c48'), pic('garage', 122, 166, 212) + pic('pump', 578, 146, 82) + pic('racer', 394, 168, 296, -3, 'fly')],
  2: () => [rect('#23417f') + torn(6, x => 70 + Math.sin(x / 80) * 7, '#2f5a9f') + torn(7, x => 124 + Math.sin(x / 110 + 1) * 7, '#4a86c4') + torn(8, x => 178 + Math.sin(x / 90 + 3) * 7, '#7dbbe0') + dots(4, 14, 640, 60) + '<path d="M-10 236C150 230 250 190 340 120" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="12 9" stroke-linecap="round"/>' + cloud(90, 150, 0.9) + cloud(560, 190, 1.15) + cloud(300, 248, 1.4), pic('jet', 372, 112, 300, -14, 'fly')],
  3: () => [rect('#35508c') + torn(11, x => 62 + Math.sin(x / 80) * 6, '#7a6da6') + torn(12, x => 104 + Math.sin(x / 100 + 1) * 6, '#d4868c') + torn(13, x => 146 + Math.sin(x / 90 + 2) * 5, '#f6b27c') + dots(8, 12, 640, 56) + cloud(110, 78, 0.8, '#5b5876') + torn(14, x => 196 + 4 * Math.sin(x / 40), '#4b9cc4') + torn(15, x => 214 + 4 * Math.sin(x / 34 + 2), '#2f7fae') + torn(16, x => x < 250 ? 262 : 262 - 48 * Math.min(1, (x - 250) / 50) + 4 * Math.sin(x / 50), '#c9c29c'), pic('light', 588, 132, 88) + pic('boat', 116, 190, 150, -2) + pic('pad', 412, 118, 214)],
  4: () => [rect('#171a35') + dots(3, 70) + star4(90, 60, 14) + star4(540, 44, 10) + star4(250, 34, 8, '#ffd36a') + '<g class="sheet-t"><circle cx="320" cy="640" r="506" fill="#7cc4ef" opacity=".3"/></g><g class="sheet-t"><circle cx="320" cy="640" r="476" fill="#fffdf6"/><circle cx="320" cy="640" r="471" fill="#3d92cc"/></g><path fill="#79b856" stroke="#fffdf6" stroke-width="3" d="M190 196q50-26 104-14t70 40t-20 60h-150q-40-40-4-86z"/><path fill="#79b856" stroke="#fffdf6" stroke-width="3" d="M470 214q46-16 90 6t60 50h-140q-32-30-10-56z"/><path d="M-20 172Q320 34 660 172" fill="none" stroke="#ffd36a" stroke-width="3.5" stroke-dasharray="12 9" stroke-linecap="round"/>', pic('m9', 330, 96, 230, 0, 'fly')],
  5: () => [rect('#171a35') + dots(5, 70) + star4(70, 80, 11) + star4(260, 40, 9, '#ffd36a') + '<g class="sheet-t"><circle cx="116" cy="74" r="41" fill="#fffdf6"/><circle cx="116" cy="74" r="38" fill="#3d92cc"/><path fill="#79b856" d="M92 58q18-20 40-10t2 26t-20 24t-22-40z"/></g>' + torn(21, x => 178 - 26 * Math.sin(x / 210), '#aaa596') + torn(22, x => 206 - 12 * Math.sin(x / 130 + 1), '#cfcabc') + '<g fill="#a7a192"><ellipse cx="120" cy="240" rx="42" ry="9"/><ellipse cx="556" cy="226" rx="54" ry="10"/><ellipse cx="250" cy="226" rx="18" ry="4"/></g><ellipse cx="392" cy="234" rx="128" ry="16" fill="none" stroke="#e2ad2f" stroke-width="5"/>', pic('rover', 176, 206, 92) + pic('m12', 392, 140, 236)],
  6: () => { const r = Array.from({ length: 18 }, (_, i) => { const a = i / 18 * Math.PI * 2, b = 0.09; return `M${(70 + Math.cos(a - b) * 66).toFixed(0)} ${(46 + Math.sin(a - b) * 66).toFixed(0)}L${(70 + Math.cos(a) * (i % 2 ? 128 : 104)).toFixed(0)} ${(46 + Math.sin(a) * (i % 2 ? 128 : 104)).toFixed(0)}L${(70 + Math.cos(a + b) * 66).toFixed(0)} ${(46 + Math.sin(a + b) * 66).toFixed(0)}z`; }).join('');
    return [rect('#2a2250') + torn(31, x => 120 + Math.sin(x / 90) * 8, '#21193f') + torn(32, x => 206 + Math.sin(x / 120 + 1) * 8, '#181233') + dots(9, 60) + star4(330, 40, 10) + star4(470, 214, 9, '#ffd36a') + `<g class="sheet-t"><path d="${r}" fill="#f7b73c"/><circle cx="70" cy="46" r="58" fill="#fffdf6"/><circle cx="70" cy="46" r="53" fill="#ffd24f"/></g><path d="M118 262Q60 150 210 170T470 150" fill="none" stroke="#8fd3ff" stroke-width="3.5" stroke-dasharray="3 10" stroke-linecap="round"/>`, pic('pebble', 556, 104, 160) + pic('m13', 318, 144, 268, 0, 'fly')]; },
};
const FOCUS = [0, 372, 372, 420, 330, 384, 356];   // what stays in the middle when the picture is cropped
export const scene = n => { const [svg, pics] = (SCENES[n] || SCENES[1])(); return `<div class="pr-scene"><div style="--f:${-(FOCUS[n] || 320) / 6.4}%"><svg viewBox="0 0 640 260" aria-hidden="true">${svg}</svg>${pics}</div></div>`; };

// ---------- Crumpled paper, for a flight that went wrong ----------
let crumple = '';
function crumpled() {
  if (crumple) return crumple; const W = 320, H = 240, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), r = rng(41);
  const f = Array.from({ length: 34 }, () => { const a = r() * Math.PI * 2, x = r() * W, y = r() * H; return [Math.cos(a), Math.sin(a), x, y, 6 + r() * 30, (r() - 0.35) * 26, 30 + r() * 90, r() * 6.3]; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (const [nx, ny, px, py, w, s, len, ph] of f) { const d = (x - px) * nx + (y - py) * ny + Math.sin((x * ny - y * nx) / 40 + ph) * 3, l = (y - py) * nx - (x - px) * ny, k = Math.exp(-((l / len) ** 2)); v += k * s * (d > 0 ? Math.exp(-d / w) : -0.8 * Math.exp(d / (w * 0.7))); if (Math.abs(d) < 0.8) v -= k * 7; }
    const i = (y * W + x) * 4, o = v < 0 ? [96, 70, 40] : [255, 255, 255]; im.data[i] = o[0]; im.data[i + 1] = o[1]; im.data[i + 2] = o[2]; im.data[i + 3] = Math.min(150, Math.abs(v) * (v < 0 ? 4.6 : 7)); }
  g.putImageData(im, 0, 0); return crumple = `url(${c.toDataURL()})`;
}

export const CROSS = '<button class="pr-x" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg></button>';
const numbers = s => (Array.isArray(s) ? s.map(p => Array.isArray(p) ? p.map(x => tongue(String(x))).join(' ') : String(p)) : String(s).split(' · ')).map(p => `<span>${p}</span>`).join('');
const speak = () => (es, en) => tr({ es, en }), inTongue = s => s?.es && LANG.now === 'es' ? { ...s, ...s.es, own: true } : s;
export class Cards {
  constructor({ sound }) { this.sound = sound; this.root = null; this.timers = []; this.stops = []; this.key = e => this.onKey(e); }
  get isOpen() { return !!this.root; }

  // ---------- The result of a flight ----------
  result({ step, got = {}, had = {}, stats = '', line = '', again = 'Fly again', next = null, pics = [], onNext, onAgain, onMap, onWorkshop }) {
    const w = speak(step.es); step = inTongue(step); const fresh = KINDS.filter(k => got[k] && !had[k]), all = KINDS.every(k => got[k] || had[k]), last = step.id === 'm13' && !!got.done && !had.done, turn = next && next.ch !== step.ch && !had.done, ch = turn && CHAPTERS[next.ch - 1];
    const word = last ? 'You did it all!' : KINDS.every(k => got[k]) ? w('¡Perfecto!', 'Perfect!') : got.ace ? w('¡Un as!', 'An ace!') : got.clean ? step.kind === 'lab' ? 'Clean work!' : w('¡Vuelo limpio!', 'Clean flight!') : w('¡Lo lograste!', 'You did it!');
    const tiny = r => Array.from({ length: 11 }, (_, i) => { const a = 2.6 + i / 11 * 4.2 + r() * 0.3, d = 54 + r() * r() * 26; return `<i style="--x:${(Math.cos(a) * d).toFixed(0)}%;--y:${(Math.sin(a) * d).toFixed(0)}%;--s:${(2 + r() * r() * 7).toFixed(1)}px"></i>`; }).join('');
    const body = `<header>${sticker(step)}<div><h1>${word}</h1><h2>${nameOf(step)} · ${step.title}</h2>${line ? `<p class="pr-nums line">${line}</p>` : stats?.length ? `<p class="pr-nums"><span class="in">${numbers(stats)}</span></p>` : ''}</div></header>
      <div class="pr-stamps">${KINDS.map((k, i) => `<figure data-k="${k}" class="${had[k] ? 'had' : got[k] ? 'new' : 'miss'}"><div class="slot">${had[k] || got[k] ? stamp(k, step) + (got[k] && !had[k] ? `<b class="drops">${tiny(rng(i * 7 + 3))}</b>` : '') : `<span class="ghost">${tongue(k[0].toUpperCase() + k.slice(1))}</span>`}</div><figcaption>${units(step.goals[k])}</figcaption></figure>`).join('')}</div>
      <p class="pr-take">“${step.take}”</p>`;
    const main = next ? { label: turn ? w(`Capítulo ${ch.n}: ${ch.es}`, `Chapter ${ch.n}: ${ch.title}`) : w('Siguiente', `Next: ${next.title}`), fn: turn ? onMap || onNext : onNext, arrow: 1 } : { label: 'See the whole journey', fn: onMap, arrow: 1 };
    const card = this.show('pr-result', body, [main, onAgain && { label: again === 'Fly again' ? w('Otra vez', again) : again, fn: onAgain }, onWorkshop && { label: 'Build another', fn: onWorkshop }, { label: w('Mapa', 'Map'), fn: onMap }], onMap, `${word} ${step.title}`);
    if (last) card.classList.add('last');   // room for the big sticker
    this.prints(pics, step.own);
    // The stamps come down one by one. Owned ones are there from the start.
    const quiet = calm(); let t = quiet ? 60 : 520;
    fresh.forEach((k, i) => { const f = card.querySelector(`figure[data-k=${k}]`); this.after(t, () => {
      f.classList.add('down'); ring(this.sound, 'stamp', 0.85, 1 - i * 0.07); if (!quiet) card.animate([{ translate: '0 0' }, { translate: `${i % 2 ? 3 : -3}px 5px` }, { translate: '0 -2px' }, { translate: '0 0' }], { duration: 190, delay: 70 });
      if (k === 'ace') this.after(110, () => { const b = f.querySelector('.slot').getBoundingClientRect(); this.stops.push(confetti(this.root, { n: 34, at: [b.x + b.width / 2, b.y + b.height / 2], cols: ['#efbf3f', '#ffd95a', '#fffdf6', '#d99a22'] })); ring(this.sound, 'checkpoint', 0.5); });
    }); t += quiet ? 0 : 470; });
    if (last) this.after(t + 260, () => { const m = el(master(), card); m.classList.add('slap'); card.classList.add('crowned'); ring(this.sound, 'stamp', 1, 0.7); ring(this.sound, 'win', 0.9); this.stops.push(confetti(this.root, { n: 170 })); this.after(1500, () => this.root && this.stops.push(confetti(this.root, { n: 110 }))); });
    else if (all && fresh.length === 3) this.after(t + 100, () => this.stops.push(confetti(this.root, { n: 70 })));
    return card;
  }

  // ---------- The end of a free flight ----------
  // No stamps here: the numbers of this flight, and how they stand beside your records. stats: [{ label, text, best, beaten }]
  free({ title, own = false, word = speak(own)('¡Qué vuelo!', 'What a flight!'), line = '', art = 'm8', stats = [], pics = [], onAgain, onWorkshop, onMap }) {
    const w = speak(own);
    const body = `<header><img class="pr-ship" src="${ART}${art}.webp" alt="" draggable="false"><div><h1>${word}</h1><h2>${w('Vuelo libre', 'Free flight')} · ${title}</h2>${line ? `<p class="pr-line">${line}</p>` : ''}</div></header>
      <ul class="pr-log">${stats.map((s, i) => `<li class="${s.beaten ? 'new' : ''}" style="--i:${i};--a:${[-0.8, 0.6, -0.4, 0.9][i % 4]}deg"><span>${s.label}</span><b>${s.text}</b><small>${s.beaten ? `${w('antes', 'before')}: ${s.best}` : s.best ? `${w('tu récord', 'your record')}: ${s.best}` : '&nbsp;'}</small>${s.beaten ? `<em>${w('¡Récord!', 'Record!')}</em>` : ''}</li>`).join('')}</ul>`;
    const card = this.show('pr-free', body, [{ label: w('Otra vez', 'Fly again'), fn: onAgain }, onWorkshop && { label: 'Build another', fn: onWorkshop }, { label: w('Mapa', 'Map'), fn: onMap }], onMap, `${word} ${title}`); this.prints(pics);
    const hit = stats.filter(s => s.beaten).length; if (hit) this.after(calm() ? 60 : 640, () => { card.classList.add('down'); ring(this.sound, 'stamp', 0.85, 1.06); this.stops.push(confetti(this.root, { n: 40 + hit * 20 })); }); return card;
  }

  // Photographs from the flight lie on both sides of the card, where there is room for them.
  prints(pics, own = false) {
    if (!pics.length) return; const box = el(`<div class="pr-pics ${pics.length === 1 ? 'one' : ''}" aria-hidden="true"></div>`); pics.slice(0, 4).forEach((p, i) => { const f = el(`<figure style="--i:${i >> 1};--a:${[-7, 5, 4, -5][i]}deg" class="${i % 2 || pics.length === 1 ? 'right' : 'left'}"><figcaption>${LANG.now === 'es' && p.es || p.name}</figcaption></figure>`), c = document.createElement('canvas'); c.width = p.canvas.width; c.height = p.canvas.height; c.getContext('2d').drawImage(p.canvas, 0, 0); f.prepend(c); box.append(f); }); this.root.prepend(box);
  }

  // ---------- A flight that went wrong ----------
  fail({ step, title, stamp: word = 'CRUMPLED', why = '', who = null, onRetry = null, onRestart, onMap, onWorkshop, label, own = false }) {
    word = tongue(word); const w = speak(own), n = word.length, body = `<p class="pr-kick">${step ? nameOf(step) + ' · ' : ''}${title || step?.title || ''}</p><div class="pr-bad"><b style="--n:${Math.max(7, n)};--r:${n > 11 ? -3.5 : -7}deg">${word}</b></div><p class="pr-why ${who ? 'said' : ''}">${who ? face(who) : ''}<span>${why}</span></p>`;
    const main = onRetry ? { label: label || w('Seguir desde ahí', 'Back to the checkpoint'), fn: onRetry } : { label: label || w('Otra vez', 'Try again'), fn: onRestart };
    const card = this.show('pr-fail', body, [main, onRetry && onRestart && { label: w('Empezar de nuevo', 'Start over'), fn: onRestart }, onWorkshop && { label: 'Build another', fn: onWorkshop }, { label: w('Mapa', 'Map'), fn: onMap }], onMap, `${word}. ${why}`);
    card.style.setProperty('--crumple', crumpled());
    this.after(calm() ? 40 : 330, () => { card.classList.add('down'); ring(this.sound, 'stamp', 0.95, 0.78); if (!calm()) card.animate([{ translate: '0 0', rotate: '0deg' }, { translate: '4px 8px', rotate: '.7deg' }, { translate: '-2px -2px', rotate: '-.3deg' }, { translate: '0 0', rotate: '0deg' }], { duration: 260, delay: 80 }); });
    return card;
  }

  // ---------- The chapter card ----------
  card({ tape = '', title = '', place = '', text = '', button = 'Let’s go', onGo, onEsc }) {
    const ch = CHAPTERS.find(c => c.title === title)?.n || +String(tape).match(/\d/)?.[0] || 1;
    const card = this.show('pr-chapter', `${scene(ch)}<p class="pr-label">${tape}</p><h1>${title}</h1><p class="pr-place">${place}</p><p class="pr-text">${text}</p>`, [{ label: button, fn: onGo, arrow: 1 }], onEsc || onGo, `${tape}: ${title}`);
    this.after(60, () => ring(this.sound, 'chapter', 0.8)); return card;
  }

  // ---------- Common to all ----------
  // buttons: [{ label, fn, arrow }], the first is the main one. soft: a cross in the corner, and a tap beside the card closes it too.
  show(cls, body, buttons, onEsc, label, soft = false) {
    this.close(); ink(); const list = buttons.filter(b => b && b.fn), root = this.root = el(`<section class="pr pr-over" role="dialog" aria-modal="true"><div class="pr-card ${cls}"><i class="pr-tape"></i>${soft ? CROSS : ''}${body}<nav>${list.map((b, i) => `<button class="${i ? 'pr-alt' : 'pr-go'}">${b.label}${b.arrow ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}</button>`).join('')}</nav></div></section>`, document.body);
    root.setAttribute('aria-label', tongue(label)); this.t0 = performance.now(); this.esc = onEsc; this.buttons = [...root.querySelectorAll('nav button')];
    this.buttons.forEach((b, i) => { b.onclick = () => { if (this.root !== root) return; this.close(); list[i].fn(); }; });
    if (soft) { const out = () => { const f = this.esc; this.close(); f?.(); }, x = root.querySelector('.pr-x'); x.onclick = out; this.buttons.push(x); root.onclick = e => { if (e.target === root && performance.now() - this.t0 > 350) out(); }; }
    addEventListener('keydown', this.key, true); this.buttons[0]?.focus({ preventScroll: true }); ring(this.sound, 'paper', 0.5); return root.firstElementChild;
  }
  after(ms, fn) { const root = this.root; this.timers.push(setTimeout(() => { if (this.root === root && root) fn(); }, ms)); }
  onKey(e) {
    if (!this.root || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); if (e.target.matches?.('input') && !['Enter', 'Escape', 'Tab'].includes(e.key)) return; const k = e.key, B = this.buttons, at = B.indexOf(document.activeElement);
    if (k === 'Enter' || k === ' ' || k === 'Escape') { e.preventDefault(); if (e.repeat || performance.now() - this.t0 < 350) return; if (k === 'Escape') { const f = this.esc; this.close(); f?.(); } else (B[at] || B[0])?.click(); }
    else if (k === 'Tab' || k.startsWith('Arrow')) { e.preventDefault(); const d = (k === 'Tab' ? e.shiftKey : k === 'ArrowLeft' || k === 'ArrowUp') ? -1 : 1; B[(Math.max(0, at) + d + B.length) % B.length]?.focus(); }
  }
  close() {
    for (const t of this.timers) clearTimeout(t); for (const s of this.stops) s(); this.timers = []; this.stops = []; removeEventListener('keydown', this.key, true);
    this.root?.remove(); this.root = null; this.buttons = [];
  }
}
