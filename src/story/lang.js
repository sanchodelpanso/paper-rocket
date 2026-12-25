// The language of the game: English or Spanish (as spoken in Buenos Aires). English stands in the code; its Spanish stands in story/es/*.js, spoken lines in story/es.js.
//   t('Back to the garage')                the words in the language of now. Whatever puts words on the screen sends them through here once: el() of widgets.js and stickers.js, say(), tag() … of lesson.js,
//                                          setText and setHtml of rocketHud.js, the charts. It takes whole pieces of HTML, too: every text between two tags, and title="…", aria-label="…".
//   tr({ en: 'Pause', es: 'Pausa' })       where both stand side by side (the plane flights)
// A text with something put in is found by its fixed words: 'The top was {} m' in the dictionary fits 'The top was 1,630 m'. What is put in goes through t() as well; numbers are written the Spanish way.
// What has no Spanish stays English and is noted in LANG.miss (tools/spanish.mjs lists what the code has without Spanish; both languages: ?lang=en, ?lang=es).
import { UI } from './es/index.js';
export const LANG = { now: 'es', all: { es: 'Español', en: 'English' }, miss: new Set() };
export const windOf = p => (LANG.now === 'es' ? p.replace(/W/g, 'O') : p);   // a point of the compass: west is "oeste"
export const tr = o => (o && typeof o === 'object' ? o[LANG.now] ?? o.en : o);

const INLINE = /^<\/?(?:b|i|em|small|strong|q|kbd|br|sup|sub|u|s)\s*\/?>$/i, TAGS = /<(svg|style)[\s\S]*?<\/\1>|<[^<>]*>/g, HOLE = '{}';
const squash = s => s.replace(/&nbsp;|[\s\u00a0]+/g, ' ').trim(), memo = new Map(), made = new Set(); let shapes = null;
// 'The top was {} m' → a pattern that finds what was put in. Those with the most fixed words come first.
function patterns() {
  for (const en in UI) { const k = squash(en); if (k !== en && UI[k] === undefined) UI[k] = UI[en]; }
  for (const en in UI) if (en.includes(' · ') && UI[en] && !/\{\d\}/.test(UI[en])) { const a = en.split(' · '), b = UI[en].split(' · '); if (a.length === b.length) a.forEach((k, i) => { if (UI[k] === undefined) UI[k] = b[i]; }); }   // a row of numbers is shown piece by piece
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); shapes = [];
  for (const en in UI) if (en.includes(HOLE)) { const parts = en.split(HOLE), fixed = parts.join('').replace(/<[^>]*>|[^A-Za-z]/g, '').length; if (fixed && UI[en]) shapes.push({ fixed, key: parts.reduce((a, b) => (b.length > a.length ? b : a)), re: new RegExp(`^${parts.map(esc).join(fixed < 3 && !en.includes('<') ? '([^A-Za-z<>]*?)' : '([\\s\\S]*?)')}$`), es: UI[en] }); }   // '{} of {}' is for numbers only, or it takes 'all of them' apart
  shapes.sort((a, b) => b.fixed - a.fixed);
}
// 1,630 → 1.630 and 2.5 → 2,5
export const numEs = s => s.replace(/\d{1,3}(?:,\d{3})+(?!\d)|\d+\.\d+/g, n => (n.includes(',') ? n.replace(/,/g, '.') : n.replace('.', ',')));
const isNumber = s => /^[+−-]?[\d.,]+(?:\s*(?:%|°|°C|[a-zA-Z]{1,3}(?:\/[a-z]{1,2})?|×|x))?$/.test(s), wordy = s => /[A-Za-z]{2}/.test(s.replace(/<[^>]*>|&\w+;|\{\w*\}/g, ''));
function piece(raw) {
  if (!shapes) patterns(); const s = squash(raw); if (!s) return raw; let r = UI[s];
  if (r === undefined) {
    if (isNumber(s)) r = numEs(s);
    else if (wordy(s)) {
      for (const p of shapes) { if (!s.includes(p.key)) continue; const m = p.re.exec(s); if (!m) continue; let i = 0; r = p.es.replace(/\{(\d?)\}/g, (_, n) => piece(m[n ? +n : ++i] ?? '')); break; }
      if (r === undefined && !made.has(s) && !/[¡¿áéíóúñ]/.test(s) && !quiet && LANG.miss.size < 900) LANG.miss.add(s);
    }
  }
  if (r === undefined && /^“.*”$/s.test(s)) { const q = s.slice(1, -1), e = piece(q); if (e !== q) { LANG.miss.delete(s); r = `«${e}»`; } }
  if (r === undefined && s.includes(' · ') && !/<(\w+)[^>]*>[^<]* · /.test(s)) { const all = s.split(' · '), es = all.map(piece); if (es.some((e, i) => e !== all[i])) { LANG.miss.delete(s); r = es.join(' · '); } }   // Mission 10 · Ignition
  if (r === undefined) { const m = /^<(b|i|em|small|strong|q|u)>([\s\S]*)<\/\1>$/i.exec(s); if (m && !m[2].includes(`</${m[1]}>`)) { quiet++; const e = piece(m[2]); quiet--; if (e !== m[2]) { LANG.miss.delete(s); r = `<${m[1]}>${e}</${m[1]}>`; } } }   // all of it in bold, or in quotes
  if (r === undefined && !quiet) { const e = sentences(s); if (e) { LANG.miss.delete(s); r = e; } }   // two sentences the game has put side by side: 'Big push, no off-switch. Now the parachute!'
  if (r === undefined && s.includes('<')) { let all = true, some = false; const q = s.split(/(<[^>]*>)/).map(p => { if (p[0] === '<' || !wordy(p)) return p; some = true; const e = piece(p); if (e === p && UI[p.trim()] !== null) all = false; return e; }).join(''); if (some && all) { LANG.miss.delete(s); r = q; } }   // put together from pieces that each have their Spanish: 'Fly!<small>The High Road</small>'
  if (r === undefined || r === null) return raw; if (made.size < 6000) made.add(squash(r)); return raw.match(/^[\s\u00a0]*/)[0] + r + raw.match(/[\s\u00a0]*$/)[0];
}
// A text of several sentences, each part of which has its Spanish. The longest known part wins; null if one is missing.
let quiet = 0;
function sentences(s) {
  const cut = [...s.matchAll(/[.!?…][”’]?(?:<\/(?:b|i|em|q|u)>)?\s+(?=(?:<\w+>)?[A-Z0-9“])/g)].map(m => m.index + m[0].length); if (!cut.length || cut.length > 7) return null; const at = [0, ...cut, s.length], out = [];
  const know = p => { if (UI[p] === null || !wordy(p)) return p; quiet++; const e = piece(p); quiet--; return e === p ? null : e; };
  for (let a = 0; a < at.length - 1;) { let b = a ? at.length - 1 : at.length - 2, e = null; for (; b > a; b--) { e = know(s.slice(at[a], at[b]).trim()); if (e !== null) break; } if (e === null) return null; out.push(e); a = b; }
  return out.join(' ');
}
function whole(html) {
  if (!html.includes('<')) return piece(html); let out = '', run = '', at = 0; const flush = () => { out += piece(run); run = ''; };
  for (const m of html.matchAll(TAGS)) { run += html.slice(at, m.index); at = m.index + m[0].length; if (INLINE.test(m[0])) run += m[0]; else { flush(); out += m[1] ? m[0] : m[0].replace(/\b(title|aria-label|alt|placeholder)="([^"]+)"/g, (_, k, v) => `${k}="${piece(v)}"`); } }
  run += html.slice(at); flush(); return out;
}
export function t(s) {
  if (LANG.now !== 'es' || typeof s !== 'string' || !s) return s; let r = memo.get(s); if (r !== undefined) return r;
  r = whole(s); if (s.length < 600) { if (memo.size > 3000) memo.clear(); memo.set(s, r); } return r;
}
if (typeof window !== 'undefined') window.__lang = { LANG, t };   // for the test tools

// ---------- The page itself (index.html) ----------
// Its fixed words are put into the language of now, and back: each place remembers both. What the game has changed there since is left alone (main.js sends it through t()). not: a selector of what has its own way (ui/quiet.js: KNOBS).
const STILL = [], ATTR = ['title', 'aria-label'];
export function dressPage(root = document.body, not = null) {
  const put = (node, a) => { const en = a ? node.getAttribute(a) : node.nodeValue, es = whole(en); if (es !== en) STILL.push({ node, a, en, es }); };
  const walk = e => { if (/^(?:SCRIPT|STYLE|CANVAS)$/i.test(e.tagName) || (not && e.matches(not))) return; for (const a of ATTR) if (e.hasAttribute(a)) put(e, a); for (const n of e.childNodes) if (n.nodeType === 3) { if (n.nodeValue.trim()) put(n); } else if (n.nodeType === 1) walk(n); };
  walk(root); wear();
}
function wear() { document.documentElement.lang = LANG.now; for (const { node, a, en, es } of STILL) { const now = a ? node.getAttribute(a) : node.nodeValue, w = LANG.now === 'es' ? es : en; if (now !== w && (now === en || now === es)) a ? node.setAttribute(a, w) : (node.nodeValue = w); } }
// Choose a language: what stands on the screen for long (the page, the map) follows at once, all else with its next words.
const LISTEN = new Set();
export const onLang = fn => { LISTEN.add(fn); return () => LISTEN.delete(fn); };
export function setLang(k) { if (!LANG.all[k] || k === LANG.now) return; LANG.now = k; memo.clear(); if (typeof document !== 'undefined') wear(); for (const fn of LISTEN) fn(k); }
// Two buttons, one for each language, for a card. on(k) is called when one is pressed.
export const langRow = () => `<span class="lang" role="group" aria-label="Español / English">${Object.entries(LANG.all).map(([k, n]) => `<button type="button" data-lang="${k}" lang="${k}" aria-pressed="${k === LANG.now}">${n}</button>`).join('')}</span>`;
export const wireLang = (box, on = setLang) => { const all = [...box.querySelectorAll('[data-lang]')], show = () => all.forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === LANG.now)); all.forEach(b => { b.onclick = e => { e.stopPropagation(); on(b.dataset.lang); show(); }; }); show(); };
