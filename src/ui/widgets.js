// Sliders, buttons, choices, bars and gauges for the lessons, the "Why?" pages, the rocket yard and the rocket HUD. Each returns { el, set(v), value } and works
// with a mouse, a finger and the keyboard. Styles: widgets.css.
import { t as tongue } from '../story/lang.js';
export const el = (html, parent) => { const t = document.createElement('template'); t.innerHTML = tongue(html.trim()); const e = t.content.firstElementChild; parent?.append(e); return e; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const units = t => t.replace(/(\d) (?=(km\/h|m\/s|km|m|g|kg|s|°C)(?![\w]))/g, '$1\u00a0');   // a number and its unit stay on one line
const NS = 'http://www.w3.org/2000/svg';
const polar = (cx, cy, r, deg) => [cx + Math.cos(deg * Math.PI / 180) * r, cy - Math.sin(deg * Math.PI / 180) * r];
const arcPath = (cx, cy, r, a0, a1) => { const p = polar(cx, cy, r, a0), q = polar(cx, cy, r, a1); return `M${p[0].toFixed(2)} ${p[1].toFixed(2)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 < a0 ? 1 : 0} ${q[0].toFixed(2)} ${q[1].toFixed(2)}`; };

// A press on a button. While one finger holds something, browsers send no click for the next one, so listen to that finger too.
export function tap(b, fn) { let t = -1e9; b.addEventListener('click', e => { if (performance.now() - t > 500) fn(e); }); b.addEventListener('pointerup', e => { if (e.isPrimary || e.pointerType !== 'touch' || b.disabled) return; const r = b.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return; t = performance.now(); fn(e); }); }
// Follow a pointer from press to release; fn(event, 'down' | 'move' | 'up').
export function drag(target, fn) {
  let id = null;
  target.addEventListener('pointerdown', e => { if (id !== null || e.button > 0) return; id = e.pointerId; try { target.setPointerCapture(id); } catch {} fn(e, 'down'); e.preventDefault(); });
  target.addEventListener('pointermove', e => { if (e.pointerId === id) fn(e, 'move'); });
  const up = e => { if (e.pointerId === id) { id = null; fn(e, 'up'); } };
  target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up); target.addEventListener('lostpointercapture', up);
}
const noKeys = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, plain = s => noKeys ? s.replace(/\s*\([A-Z]\)\s*/, '') : s;   // no key letters on a touch screen
const step = (v, s, min) => s ? Math.round((v - min) / s) * s + min : v;

// A slider: a groove in cardboard with a red card knob. bands: [{ from, to, col }] painted along the groove.
export function slider(parent, { label = '', min = 0, max = 1, value = min, step: st = 0, unit = '', fmt = v => v.toFixed(0), bands = [], keys = null, vertical = false, onChange, wide = false, ends = null } = {}) {
  const box = el(`<div class="w w-slider ${vertical ? 'v' : ''} ${wide ? 'wide' : ''}"><div class="w-top"><span class="w-lab">${label}</span><b class="w-val"></b></div>
    <div class="w-track" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}"><i class="w-groove"></i><i class="w-knob"></i></div>${ends ? `<div class="w-ends"><span>${keyCap(keys?.[0])}${plain(ends[0])}</span><span>${plain(ends[1])}${keyCap(keys?.[1])}</span></div>` : ''}</div>`, parent);   // the words at its ends show the key that goes there
  const track = box.querySelector('.w-track'), knob = box.querySelector('.w-knob'), val = box.querySelector('.w-val'), groove = box.querySelector('.w-groove');
  const pc = v => (v - min) / (max - min) * 100;
  const setBands = b => { groove.style.backgroundImage = b.length ? b.map(x => `linear-gradient(${x.col},${x.col})`).join(',') : ''; groove.style.backgroundRepeat = 'no-repeat'; groove.style.backgroundSize = b.map(x => vertical ? `100% ${pc(x.to) - pc(x.from)}%` : `${pc(x.to) - pc(x.from)}% 100%`).join(','); groove.style.backgroundPosition = b.map(x => { const span = pc(x.to) - pc(x.from), at = pc(x.from) / Math.max(1e-6, 100 - span) * 100; return vertical ? `0 ${100 - at}%` : `${at}% 0`; }).join(','); };
  const w = { el: box, value, held: false, enabled: true, bands: setBands,
    set(v, fire = false) { v = clamp(step(v, st, min), min, max); const ch = v !== w.value; w.value = v; knob.style[vertical ? 'bottom' : 'left'] = `${pc(v)}%`; val.textContent = tongue(fmt(v) + unit); track.setAttribute('aria-valuenow', v); if (fire && ch) onChange?.(v); },
    range(a, b) { w.min = min = a; w.max = max = b; track.setAttribute('aria-valuemin', a); track.setAttribute('aria-valuemax', b); w.set(w.value); },   // from here on it reaches from a to b
    enable(on) { w.enabled = on; box.classList.toggle('off', !on); } };
  drag(track, (e, k) => { if (!w.enabled) return; w.held = k !== 'up'; box.classList.toggle('held', w.held); if (k === 'up') return; const r = track.getBoundingClientRect(); const t = vertical ? 1 - (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width; w.set(min + clamp(t, 0, 1) * (max - min), true); });
  const d = st || (max - min) / 40;
  track.addEventListener('keydown', e => { const s = keys?.includes(e.code) ? 0 : { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (s && w.enabled) { w.set(w.value + s * d, true); e.preventDefault(); e.stopPropagation(); } });
  if (keys) w.keys = keys;   // [down, up] key codes, driven every frame by the host
  setBands(bands); w.set(value); w.value = value; w.min = min; w.max = max;
  return w;
}

// A round knob to turn: drag around it. a0, a1: where min and max are (degrees, counter-clockwise from the right).
export function dial(parent, { label = '', min = 0, max = 1, value = min, step: st = 0, unit = '', fmt = v => v.toFixed(0), a0 = 220, a1 = -40, ticks = 9, keys = null, onChange, icon = '' } = {}) {
  const box = el(`<div class="w w-dial"><div class="w-top"><span class="w-lab">${label}</span><b class="w-val"></b></div><svg viewBox="0 0 100 100" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}"></svg></div>`, parent);
  const svg = box.querySelector('svg'), val = box.querySelector('.w-val'); let h = `<circle cx="50" cy="50" r="47" class="d-base"/>`;
  for (let i = 0; i < ticks; i++) { const a = a0 + (a1 - a0) * i / (ticks - 1), p = polar(50, 50, 45, a), q = polar(50, 50, i % 2 ? 41 : 38, a); h += `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" class="d-tick"/>`; }
  svg.innerHTML = h + `<g class="d-knob"><circle cx="50" cy="50" r="33"/><circle cx="50" cy="50" r="27" class="d-in"/><path d="M50 21l5 10h-10z" class="d-arrow"/>${icon}</g>`;
  const knob = svg.querySelector('.d-knob');
  const w = { el: box, value, held: false, enabled: true, min, max, keys,
    set(v, fire = false) { v = clamp(step(v, st, min), min, max); const ch = v !== w.value; w.value = v; knob.setAttribute('transform', `rotate(${90 - (a0 + (a1 - a0) * (v - min) / (max - min))} 50 50)`); val.textContent = tongue(fmt(v) + unit); svg.setAttribute('aria-valuenow', v); if (fire && ch) onChange?.(v); },
    enable(on) { w.enabled = on; box.classList.toggle('off', !on); } };
  let last = 0, grabbed = 0;
  const ang = e => { const r = svg.getBoundingClientRect(); return Math.atan2(r.top + r.height / 2 - e.clientY, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
  drag(svg, (e, k) => {
    if (!w.enabled) return; w.held = k !== 'up'; box.classList.toggle('held', w.held); if (k === 'up') return; const a = ang(e);
    if (k === 'down') { let t = a; while (t < Math.min(a0, a1) - 50) t += 360; while (t > Math.max(a0, a1) + 50) t -= 360; const v = min + (t - a0) / (a1 - a0) * (max - min); grabbed = w.value; if (Math.abs(v - w.value) > (max - min) * 0.12) { grabbed = clamp(v, min, max); w.set(grabbed, true); } last = a; return; }
    let d = a - last; while (d > 180) d -= 360; while (d < -180) d += 360; last = a; grabbed = clamp(grabbed + d / (a1 - a0) * (max - min), min, max); w.set(grabbed, true);
  });
  const d = st || (max - min) / 40;
  svg.addEventListener('keydown', e => { const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (s && w.enabled) { w.set(w.value + s * d, true); e.preventDefault(); e.stopPropagation(); } });
  w.set(value); w.value = value;
  return w;
}

export const keyName = k => ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' })[k] || k.replace('Key', '').replace('Digit', '');
const keyCap = k => k ? `<kbd>${keyName(k)}</kbd>` : '';
// A button; hold: true gives a press-and-hold one (w.down tells whether it is held).
export function button(parent, { label = '', key = null, kind = '', hold = false, icon = '', onClick, onDown, onUp } = {}) {
  const b = el(`<button class="w w-btn ${kind}" type="button">${icon ? `<span class="w-ico">${icon}</span>` : ''}<span class="w-lab">${label}</span>${keyCap(key)}</button>`, parent);
  const w = { el: b, down: false, enabled: true, key, hold,
    press() { if (!w.enabled) return; if (hold) { if (!w.down) { w.down = true; b.classList.add('on'); onDown?.(); } } else onClick?.(); },
    release() { if (hold && w.down) { w.down = false; b.classList.remove('on'); onUp?.(); } },
    label(t) { b.querySelector('.w-lab').innerHTML = tongue(t); }, enable(on) { w.enabled = on; b.disabled = !on; b.classList.toggle('off', !on); if (!on) w.release(); }, on(v) { b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); } };
  if (hold) { drag(b, (e, k) => k === 'down' ? w.press() : k === 'up' && w.release()); b.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.repeat) w.press(); }); b.addEventListener('keyup', e => { if (e.key === 'Enter') w.release(); }); b.addEventListener('blur', () => w.release()); }
  else tap(b, () => w.press());
  return w;
}
// Pick one of a few cards. options: [{ id, label, icon (svg markup), sub }]
export function choice(parent, { label = '', options, value, onChange, small = false } = {}) {
  const box = el(`<div class="w w-choice ${small ? 'small' : ''}">${label ? `<span class="w-lab">${label}</span>` : ''}<div class="w-row" role="radiogroup" aria-label="${label}"></div></div>`, parent), row = box.querySelector('.w-row'), bs = {};
  const w = { el: box, value, options: bs, set(v, fire = false) { const ch = v !== w.value; w.value = v; for (const k in bs) { bs[k].classList.toggle('on', k === String(v)); bs[k].setAttribute('aria-checked', k === String(v)); } if (fire && ch) onChange?.(v); }, enable(on) { box.classList.toggle('off', !on); for (const k in bs) bs[k].disabled = !on; }, mark(id, html) { let m = bs[id].querySelector('.w-mark'); m ||= el('<span class="w-mark"></span>', bs[id]); m.innerHTML = tongue(html); } };
  for (const o of options) { const b = bs[o.id] = el(`<button type="button" role="radio">${o.icon ? `<svg viewBox="0 0 60 30">${o.icon}</svg>` : ''}<span>${o.label}</span>${o.sub ? `<small>${o.sub}</small>` : ''}</button>`, row); tap(b, () => w.set(o.id, true)); }
  w.set(value); return w;
}
// Several switches in a row: layers to show. options: [{ id, label, on, col }]
export function toggles(parent, { label = '', options, onChange } = {}) {
  const box = el(`<div class="w w-toggles">${label ? `<span class="w-lab">${label}</span>` : ''}<div class="w-row"></div></div>`, parent), row = box.querySelector('.w-row'), w = { el: box, on: {}, set(id, v, fire = false) { w.on[id] = v; const b = bs[id]; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); if (fire) onChange?.(id, v); } }, bs = {};
  for (const o of options) { const b = bs[o.id] = el(`<button type="button" style="--c:${o.col || '#5a9fd8'}"><i></i>${o.label}</button>`, row); b.addEventListener('click', () => w.set(o.id, !w.on[o.id], true)); w.set(o.id, !!o.on); }
  return w;
}

// A pencil-drawn dial with a card needle. bands: [{ from, to, col }]
export function gauge(parent, { label = '', min = 0, max = 100, unit = '', fmt = v => v.toFixed(0), bands = [], a0 = 215, a1 = -35, marks = null } = {}) {
  const box = el(`<div class="w w-gauge"><span class="w-lab">${label}</span><svg viewBox="0 0 100 74"></svg><b class="w-val"></b></div>`, parent), svg = box.querySelector('svg'), val = box.querySelector('.w-val');
  const at = v => a0 + (a1 - a0) * clamp((v - min) / (max - min), 0, 1);
  const face = bs => { let h = `<path d="${arcPath(50, 50, 40, a0, a1)}" class="g-base"/>`; for (const b of bs) h += `<path d="${arcPath(50, 50, 40, at(b.from), at(b.to))}" stroke="${b.col}" class="g-band"/>`; for (let i = 0; i <= 10; i++) { const a = a0 + (a1 - a0) * i / 10, p = polar(50, 50, 34, a), q = polar(50, 50, i % 5 ? 31 : 28, a); h += `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" class="g-tick"/>`; } for (const m of marks || []) { const p = polar(50, 50, 22, at(m)); h += `<text x="${p[0]}" y="${p[1] + 2}">${m}</text>`; } return h; };
  svg.innerHTML = `<g class="g-face">${face(bands)}</g><g class="g-needle"><path d="M50 14l3 34h-6z"/></g><circle cx="50" cy="50" r="5" class="g-pin"/>`;
  const n = svg.querySelector('.g-needle'), f = svg.querySelector('.g-face'); let shown = min;
  const w = { el: box, value: min, bands(bs) { f.innerHTML = face(bs); }, set(v, text) { w.value = v; shown += (v - shown) * 0.35; n.setAttribute('transform', `rotate(${(90 - at(shown)).toFixed(2)} 50 50)`); const t = tongue(text ?? fmt(v) + unit); if (val.textContent !== t) val.textContent = t; }, warn(on) { box.classList.toggle('warn', on); } };
  w.set(min); return w;
}
// A level in a paper column. bands as above; vertical by default.
export function bar(parent, { label = '', min = 0, max = 1, unit = '', fmt = v => v.toFixed(0), col = '#62a94f', bands = [], horizontal = false } = {}) {
  const box = el(`<div class="w w-bar ${horizontal ? 'h' : ''}"><span class="w-lab">${label}</span><div class="b-tube"><i class="b-bands"></i><u></u></div><b class="w-val"></b></div>`, parent), u = box.querySelector('u'), val = box.querySelector('.w-val'), bd = box.querySelector('.b-bands');
  const pc = v => clamp((v - min) / (max - min), 0, 1) * 100;
  const w = { el: box, value: min, bands(bs) { bd.innerHTML = bs.map(b => `<s style="background:${b.col};${horizontal ? `left:${pc(b.from)}%;width:${pc(b.to) - pc(b.from)}%` : `bottom:${pc(b.from)}%;height:${pc(b.to) - pc(b.from)}%`}"></s>`).join(''); }, set(v, text, c) { w.value = v; u.style[horizontal ? 'width' : 'height'] = `${pc(v)}%`; u.style.background = c || col; const t = tongue(text ?? fmt(v) + unit); if (val.textContent !== t) val.textContent = t; }, warn(on) { box.classList.toggle('warn', on); } };
  w.bands(bands); w.set(min); return w;
}
// Graph paper with a pencil line drawn as it happens. xmax seconds wide; target: [[x, y], ...] drawn dashed.
export function chart(parent, { label = '', xmax = 10, ymax = 1, w: W = 260, h: H = 120, unit = '', xlab = 'time', ylab = '', target = null, tol = 0, col = '#2c2829', bands = [] } = {}) {
  const box = el(`<div class="w w-chart"><span class="w-lab">${label}</span><canvas width="${W * 2}" height="${H * 2}" style="width:${W}px;height:${H}px"></canvas></div>`, parent), c = box.querySelector('canvas'), g = c.getContext('2d'); g.scale(2, 2);
  const L = 26, B = 16, X = x => L + x / w.xmax * (W - L - 6), Y = y => H - B - y / w.ymax * (H - B - 8);
  const line = (pts, color, lw, dash = []) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); g.setLineDash([]); };
  const w = { el: box, xmax, ymax, pts: [], old: [], target, tol, bands,
    push(x, y) { w.pts.push([x, y]); w.draw(); }, clear(keep = false) { if (keep && w.pts.length > 3) w.old = [...w.old.slice(-2), w.pts]; w.pts = []; w.draw(); },
    draw() {
      g.clearRect(0, 0, W, H); g.fillStyle = '#fdfbf4'; g.fillRect(L, 4, W - L - 6, H - B - 4); g.lineWidth = 1;
      for (let i = 0; i <= 10; i++) { g.strokeStyle = i % 5 ? 'rgba(70,120,190,.16)' : 'rgba(70,120,190,.34)'; g.beginPath(); const x = L + (W - L - 6) * i / 10, y = 8 + (H - B - 8) * i / 10; g.moveTo(x, 4); g.lineTo(x, H - B); g.moveTo(L, y); g.lineTo(W - 6, y); g.stroke(); }
      for (const b of w.bands) { g.fillStyle = b.col; g.fillRect(L, Y(b.to), W - L - 6, Y(b.from) - Y(b.to)); }
      if (w.target) { if (w.tol) { g.beginPath(); w.target.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y + w.tol)) : g.moveTo(X(x), Y(y + w.tol))); [...w.target].reverse().forEach(([x, y]) => g.lineTo(X(x), Y(Math.max(0, y - w.tol)))); g.fillStyle = 'rgba(98,169,79,.2)'; g.fill(); } line(w.target, '#4f9a45', 2, [5, 4]); }
      for (const o of w.old) line(o, 'rgba(60,50,45,.25)', 1.5);
      if (w.pts.length > 1) { line(w.pts, col, 2.4); const p = w.pts[w.pts.length - 1]; g.fillStyle = '#d9483b'; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 3.2, 0, 7); g.fill(); }
      g.strokeStyle = '#4a4340'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L, 4); g.lineTo(L, H - B); g.lineTo(W - 4, H - B); g.stroke(); g.fillStyle = '#6e6355'; g.font = "12px 'Patrick Hand', sans-serif"; g.textAlign = 'right'; g.fillText(tongue(xlab), W - 6, H - 4); g.textAlign = 'left'; g.fillText(tongue(ylab), 0, 12);
    } };
  w.draw(); return w;
}
