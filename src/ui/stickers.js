// Stickers, rubber stamps, ink and confetti: the small paper things shared by the journey map, the passport and the
// cards. Pictures come from assets/map (our own models, photographed by tools/map_art.py: name.webp is the sticker,
// name-p.webp the same as a pencil drawing); the lab stickers and the little scenes behind the machines are drawn here.
import { STEPS, nameOf } from '../game/steps.js';

export const ART = 'assets/map/';
export const STAMPS = { done: ['DONE', '#cf3f33'], clean: ['CLEAN', '#2f6fb4'], ace: ['ACE', '#b57a10'] };
export const KINDS = ['done', 'clean', 'ace'];
export const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const el = (html, parent) => { const t = document.createElement('template'); t.innerHTML = html.trim(); const e = t.content.firstChild; parent?.append(e); return e; };
export const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const INK = '#2c2829';

// ---------- Scenes behind the machines (200 × 200, inside a circle) ----------
const stars = (seed, n = 26, y1 = 200) => { const r = rng(seed); return Array.from({ length: n }, () => `<circle cx="${(r() * 200).toFixed(0)}" cy="${(r() * y1).toFixed(0)}" r="${(0.7 + r() * 1.5).toFixed(1)}" fill="#fff6dc" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`).join(''); };
const puff = (x, y, s, col, a = 1) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${col}" opacity="${a}" d="M-34 12a13 13 0 0 1 4-24a18 18 0 0 1 31-9a15 15 0 0 1 24 10a12 12 0 0 1 5 23z"/>`;
const flame = (x, y, s, deg = 0) => `<g class="fl" transform="translate(${x} ${y}) rotate(${deg}) scale(${s})"><path d="M-13 0C-20 20-6 30 0 54C6 30 20 20 13 0z" fill="#f08a2c"/><path d="M-7 0C-10 14-3 20 0 34C3 20 10 14 7 0z" fill="#ffd95a"/></g>`;
const bg = (...c) => c.map((x, i) => `<rect y="${i * 200 / c.length}" width="200" height="${200 / c.length + 1}" fill="${x}"/>`).join('');
const SCENE = {
  boca: bg('#5b86c9', '#8fa6d8', '#f0b98c', '#ffd79a') + '<circle cx="150" cy="112" r="17" fill="#fff0bd"/><path d="M-4 128l60-20v24l-60 20z" fill="#1f57b4"/><path d="M-4 133l60-20v14l-60 20z" fill="#ffc21a"/><path d="M56 118L84 92" stroke="#5b4a3a" stroke-width="1.6"/>' +
    '<path d="M8 200L16 146Q100 118 184 146L192 200z" fill="#1f57b4"/><path d="M20 200L28 158Q100 134 172 158L180 200z" fill="#ffc21a"/><path d="M36 200L42 170Q100 152 158 170L164 200z" fill="#4f9f43"/><path d="M100 160v40M66 176q34-10 68 0" stroke="#f7f3e8" stroke-width="2" fill="none"/><g fill="#1f57b4">' + Array.from({ length: 22 }, (_, i) => `<circle cx="${30 + i * 6.7}" cy="${(158 - 15 * Math.sin((i + 0.5) / 22 * Math.PI)).toFixed(1)}" r="2.3"/>`).join('') + '</g>' + Array.from({ length: 24 }, (_, i) => `<rect x="${(24 + (i * 61) % 150)}" y="${(98 + (i * 37) % 62)}" width="5" height="3.4" transform="rotate(${i * 47} ${24 + (i * 61) % 150} ${98 + (i * 37) % 62})" fill="${['#ffc21a', '#fffdf4', '#2f6fd0'][i % 3]}"/>`).join(''),
  m1: bg('#7cc4e4', '#98d3ea', '#b9e2ef', '#d6eef4') + puff(48, 52, 0.7, '#fff', 0.9) + '<path d="M0 146l26-30l18 16l22-34l26 40l20-18l30 26l24-32l34 34v60H0z" fill="#fdfeff"/><path d="M66 98l26 40l-14 30l-22-6zM166 114l34 34v30l-24-8z" fill="#cfe3f0"/><path d="M0 162q25-9 50 0t50 0t50 0t50 0v40H0z" fill="#3b93bf"/><path d="M0 176q25-9 50 0t50 0t50 0t50 0v40H0z" fill="#2c7aa8"/>',
  m2: '<rect width="200" height="200" fill="#8fd0ea"/><path d="M118 0H200V200H70z" fill="#27345f"/>' + '<circle cx="96" cy="112" r="55" fill="#3f93c9" stroke="#fffdf4" stroke-width="4"/><path d="M62 78q18-12 34 0t18 18q-6 14-18 16t-10 20t-16 18q-12-22-18-34t10-38z" fill="#79b856"/><path d="M126 72a55 55 0 0 1-4 88q-22-40 4-88z" fill="#1d2a52" opacity=".55"/><ellipse cx="96" cy="112" rx="78" ry="30" transform="rotate(-18 96 112)" fill="none" stroke="#fff" stroke-width="3.4" stroke-dasharray="9 7"/>',
  m3: bg('#1f3a78', '#2b5499', '#3d78ba', '#5a9fd4', '#83c0e4') + stars(5, 14, 60) + '<path d="M10 190C60 150 66 34 118 34S170 110 190 160" fill="none" stroke="#fff" stroke-width="3.6" stroke-dasharray="10 8"/><path d="M0 78H200" stroke="#ffd36a" stroke-width="2.6" stroke-dasharray="4 6"/>',
  m4: bg('#8d6aa8', '#c77f8f', '#f0a271', '#f9c98a') + puff(34, 62, 1.15, '#4c4a66') + puff(170, 96, 1.2, '#5b5876') + '<path d="M36 80l-9 18h10l-7 18l20-24h-11l7-12z" fill="#ffd95a"/>' + flame(80, 168, 0.75, 14) + puff(80, 194, 1.5, '#fff5e6'),
  m5: bg('#2a4f97', '#3f7cc0', '#68acd9', '#a3d5ea') + '<g fill="none" stroke="#fff" stroke-linecap="round"><path d="M52 66Q100-34 148 66" stroke-width="5" opacity=".95"/><path d="M38 88Q100-56 162 88" stroke-width="4" opacity=".6"/><path d="M24 112Q100-78 176 112" stroke-width="3" opacity=".35"/></g>' + flame(100, 176, 0.8),
  m6: bg('#1d2450', '#263a75', '#35609f') + stars(8, 20, 130) + puff(92, 116, 0.8, '#e9f1f8', 0.9) + '<path d="M62 150Q50 176 52 200" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="7 6" opacity=".8"/>',
  m7: bg('#1b2350', '#2d4584', '#4c7fba') + stars(3, 16, 90) + puff(40, 176, 1.3, '#e3eef6') + puff(158, 182, 1.5, '#fff'),
  m8: '<rect width="200" height="200" fill="#171a35"/>' + stars(4, 24, 120) + '<circle cx="78" cy="296" r="176" fill="#7cc4ef" opacity=".35"/><circle cx="78" cy="296" r="164" fill="#3d92cc"/><path d="M10 152q30-20 62-14t30 26t-30 40H0z" fill="#79b856"/><path d="M-10 104Q92 40 214 118" fill="none" stroke="#ffd36a" stroke-width="3.4" stroke-dasharray="10 8"/>',
  m9: '<rect width="200" height="200" fill="#181b38"/>' + stars(6, 30) + '<circle cx="176" cy="196" r="66" fill="#3d92cc" opacity=".9"/><path d="M8 176Q40 130 84 118" fill="none" stroke="#fff" stroke-width="3.2" stroke-dasharray="7 7"/>',
  m10: bg('#2a1a3d', '#6d2a45', '#c4452f', '#ef7d2e') + '<g fill="none" stroke-linecap="round"><path d="M36 178Q20 96 70 20M172 150Q188 90 150 12" stroke="#ffb648" stroke-width="9" opacity=".85"/><path d="M52 190Q30 104 88 14M150 172Q170 100 130 8" stroke="#ffe28a" stroke-width="5"/></g><path d="M40 168Q104 214 172 136L180 200H30z" fill="#ffd95a"/>',
  m11: '<rect width="200" height="200" fill="#171a35"/>' + stars(9, 26) + '<circle cx="118" cy="104" r="70" fill="#d9d4c6"/><path d="M118 34a70 70 0 0 1 0 140a92 92 0 0 0 0-140z" fill="#a9a497"/><g fill="#bdb7a8"><circle cx="92" cy="70" r="12"/><circle cx="74" cy="112" r="8"/><circle cx="102" cy="142" r="14"/><circle cx="140" cy="66" r="7"/></g>',
  m12: '<rect width="200" height="200" fill="#171a35"/>' + stars(2, 26, 130) + '<circle cx="160" cy="46" r="17" fill="#3d92cc"/><path d="M150 40q8-9 17-3t2 12t-10 8t-9-17z" fill="#79b856"/><path d="M0 142Q60 122 110 134T200 128V200H0z" fill="#cfcabc"/><g fill="#aaa496"><ellipse cx="34" cy="164" rx="17" ry="6"/><ellipse cx="150" cy="178" rx="22" ry="7"/><ellipse cx="164" cy="146" rx="9" ry="3.4"/></g><ellipse cx="92" cy="170" rx="62" ry="13" fill="none" stroke="#e2ad2f" stroke-width="4.5"/>',
  m13: '<rect width="200" height="200" fill="#191633"/>' + stars(12, 30) + '<path d="M28 188Q-6 96 76 60T176 116" fill="none" stroke="#8fd3ff" stroke-width="3" stroke-dasharray="3 8" stroke-linecap="round"/><path d="M96 112L52 196L92 198z" fill="#7fd0ff" opacity=".6"/><path d="M96 112L60 190L78 194z" fill="#e8fbff" opacity=".8"/>',
};
// Which picture goes on top, where its middle is and how wide it is.
const PIC = { boca: ['racer-boca', 98, 74, 168], m1: ['racer', 101, 92, 206], m2: ['racer2', 104, 84, 176], m3: ['jet', 100, 96, 208], m4: ['m4', 106, 92, 98], m5: ['m5', 100, 98, 98], m6: ['m6', 100, 96, 106], m7: ['m7', 100, 92, 172], m8: ['m8', 98, 92, 172],
  m9: ['m9', 98, 94, 190], m10: ['m10', 100, 92, 146], m11: ['m11', 92, 98, 152], m12: ['m12', 98, 100, 182], m13: ['m13', 100, 92, 204] };

// A step's sticker. state: '' (open or done) or 'locked' (a pencil drawing).
let uid = 0;
export function sticker(step, state = '') {
  const id = step.id, k = 'sk' + (++uid), lock = state === 'locked';
  // A lesson: a photo from the garage (made by tools/lesson_photos.mjs).
  if (step.kind === 'lab') return `<span class="stk lab-stk ${state}"><svg viewBox="0 0 200 200" aria-hidden="true"><path class="s-edge" d="M10 4H190V196H10z" fill="#fffdf6"/></svg><img class="ph" src="${ART}l-${id}.webp" alt="" draggable="false"></span>`;
  const [img, x, y, w] = PIC[id], box = `left:${x / 2}%;top:${y / 2}%;width:${w / 2}%`;
  return `<span class="stk ${state}"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="s-edge" cx="100" cy="100" r="98" fill="#fffdf6"/><clipPath id="${k}"><circle cx="100" cy="100" r="89"/></clipPath><g class="s-scene" clip-path="url(#${k})">${lock ? '' : SCENE[id]}</g></svg>${lock ? `<i class="pen" style="${box};--m:url(${new URL(ART + img + '-p.webp', document.baseURI).href})"><img src="${ART}${img}-p.webp" alt="" draggable="false"></i>` : `<img src="${ART}${img}.webp" alt="" draggable="false" style="${box}">`}</span>`;
}
export const picture = step => ART + (step.kind === 'lab' ? 'l-' + step.id : PIC[step.id][0]) + '.webp';

// ---------- Rubber stamps ----------
const MARK = {
  done: '<path d="M45 35l9 9l19-20" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  clean: '<path d="M60 18q3 13 17 16q-14 3-17 16q-3-13-17-16q14-3 17-16z" fill="currentColor"/><path d="M82 17q1 5 6 6q-5 1-6 6q-1-5-6-6q5-1 6-6zM39 40q1 4 5 5q-4 1-5 5q-1-4-5-5q4-1 5-5z" fill="currentColor"/>',
  ace: '<path d="M60 15l6 12.6l13.8 1.8l-10.1 9.6l2.5 13.7L60 46l-12.2 6.7l2.5-13.7L40.2 29.4L54 27.6z" fill="currentColor"/>',
};
// One round stamp: two rings, the step's name around the edge and DONE, CLEAN or ACE in the middle.
export function stamp(kind, step, { turn = null } = {}) {
  const id = 'st' + (++uid), [word, col] = STAMPS[kind], r = rng(hash((step?.id || '') + kind)), a = turn ?? (r() * 26 - 13);
  return `<span class="ink" style="color:${col};--a:${a.toFixed(1)}deg;--mx:${Math.round(r() * 200)}px;--my:${Math.round(r() * 200)}px"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="4.4"/><circle cx="60" cy="60" r="50.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="60" cy="60" r="36.5" fill="none" stroke="currentColor" stroke-width="1.6"/>
    <path id="${id}" d="M20 60a40 40 0 0 1 80 0" fill="none"/><path id="${id}b" d="M13.2 60a46.8 46.8 0 0 0 93.6 0" fill="none"/><g font-size="9.6" font-weight="700" fill="currentColor" text-anchor="middle"><text letter-spacing="1"><textPath href="#${id}" startOffset="50%">PAPER ROCKET</textPath></text><text letter-spacing="1.4"><textPath href="#${id}b" startOffset="50%">${step ? (step.kind === 'lab' ? 'GARAGE' : step.extra ? 'BONUS' : `MISSION ${step.n}`) : 'JOURNEY'}</textPath></text></g>
    <g transform="translate(18.5 15) scale(.69)">${MARK[kind]}</g><g transform="translate(60 88)" fill="currentColor"><circle r="2"/><circle cx="-8" r="1.4"/><circle cx="8" r="1.4"/></g><rect x="13" y="54" width="94" height="24" rx="3" fill="#fff" class="s-band"/><path d="M12 54.5h96M12 77.5h96" stroke="currentColor" stroke-width="2.6"/><text x="60" y="73" text-anchor="middle" font-size="${kind === 'clean' ? 21 : 23}" font-weight="700" fill="currentColor" letter-spacing="1.5">${word}</text></svg></span>`;
}
// The three small marks next to a sticker: D, C and A.
export const marks = got => `<span class="marks">${KINDS.map(k => `<i class="${got[k] ? 'on' : ''}" data-k="${k}">${k[0].toUpperCase()}</i>`).join('')}</span>`;

// Uneven ink (a cloudy mask with a few bare specks) and paper grain, made once and set on the page as --ink and --grain.
let inked = false;
export function ink() {
  if (inked || typeof document === 'undefined') return; inked = true;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), r = rng(77), im = g.createImageData(N, N);
  const lat = n => { const a = Array.from({ length: n * n }, r); return (x, y) => { x *= n / N; y *= n / N; const i = x | 0, j = y | 0, u = x - i, v = y - j, s = t => t * t * (3 - 2 * t), at = (p, q) => a[(q % n) * n + p % n]; const p = s(u), q = s(v); return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q; }; }, a = lat(6), b = lat(24), d = lat(96);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = a(x, y) * 0.5 + b(x, y) * 0.3 + d(x, y) * 0.2, bare = d(x, y) > 0.8 && b(x, y) < 0.42; im.data[(y * N + x) * 4 + 3] = 255 * (bare ? 0.18 : Math.min(1, 0.66 + (0.62 - v) * 1.5)); }
  g.putImageData(im, 0, 0); const css = document.documentElement.style; css.setProperty('--ink', `url(${c.toDataURL()})`);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = (r() - 0.5) * 1.1 + (d(x, y) - 0.5) * 0.7 + (a(x, y) - 0.5) * 0.4, i = (y * N + x) * 4; im.data[i] = v > 0 ? 255 : 112; im.data[i + 1] = v > 0 ? 255 : 84; im.data[i + 2] = v > 0 ? 255 : 48; im.data[i + 3] = Math.min(34, Math.abs(v) * 21); }
  g.putImageData(im, 0, 0); g.lineWidth = 0.7; for (let i = 0; i < 60; i++) { g.strokeStyle = i % 3 ? 'rgba(120,90,50,.1)' : 'rgba(255,255,255,.4)'; const x = 10 + r() * 236, y = 10 + r() * 236, a = r() * 6.3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5, x + Math.cos(a + 0.7) * 9, y + Math.sin(a + 0.7) * 9); g.stroke(); }
  css.setProperty('--grain', `url(${c.toDataURL()})`);
}

// The badge for finishing everything.
export const master = () => { const id = 'mr' + (++uid), rays = Array.from({ length: 32 }, (_, i) => { const a = i / 32 * Math.PI * 2, b = (i + 0.5) / 32 * Math.PI * 2; return `${(150 + Math.cos(a) * 128).toFixed(1)} ${(150 + Math.sin(a) * 128).toFixed(1)}L${(150 + Math.cos(b) * 114).toFixed(1)} ${(150 + Math.sin(b) * 114).toFixed(1)}`; }).join('L');
  return `<span class="master"><svg viewBox="0 0 300 300" role="img" aria-label="Master Rocketeer"><defs><radialGradient id="${id}" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#ffe9a0"/><stop offset=".5" stop-color="#eebb3d"/><stop offset="1" stop-color="#c78b1b"/></radialGradient></defs><path d="M${rays}z" fill="#fffdf6" stroke="#fffdf6" stroke-width="16" stroke-linejoin="round"/><path d="M${rays}z" fill="url(#${id})"/><circle cx="150" cy="150" r="96" fill="#20264c"/><circle cx="150" cy="150" r="96" fill="none" stroke="#fffdf6" stroke-width="5"/><circle cx="150" cy="150" r="86" fill="none" stroke="#ffd36a" stroke-width="2.4" stroke-dasharray="6 6"/>
    <g fill="#fff6dc"><circle cx="92" cy="110" r="3"/><circle cx="204" cy="98" r="2.4"/><circle cx="214" cy="140" r="3"/><circle cx="84" cy="146" r="2.2"/><circle cx="118" cy="84" r="2.2"/></g><g transform="translate(150 118) rotate(24)"><path d="M-14 38Q-20 58 0 78Q20 58 14 38z" fill="#f08a2c"/><path d="M-8 38Q-10 52 0 62Q10 52 8 38z" fill="#ffd95a"/><path d="M-16 14l-20 20v14l20-9zM16 14l20 20v14l-20-9z" fill="#a8352d"/><path d="M0-56Q24-28 18 38H-18Q-24-28 0-56z" fill="#d9483b"/><path d="M0-56Q24-28 18 38H4Q12-20 0-56z" fill="#b83a30"/><circle cy="-8" r="9" fill="#bfe3f2" stroke="#fffdf6" stroke-width="4"/></g>
    <path d="M20 190l26-8v44l-26 10l12-23zM280 190l-26-8v44l26 10l-12-23z" fill="#a8352d"/><path d="M40 184Q150 214 260 184V228Q150 258 40 228z" fill="#d9483b" stroke="#fffdf6" stroke-width="4" stroke-linejoin="round"/><path id="${id}t" d="M46 219Q150 248 254 219" fill="none"/><text font-size="20.5" font-weight="700" fill="#fffdf6" letter-spacing=".3"><textPath href="#${id}t" startOffset="50%" text-anchor="middle">MASTER ROCKETEER</textPath></text></svg></span>`; };

// ---------- Paper confetti ----------
// Bits of coloured paper that tumble down over the page. at: [x, y] in pixels for a small burst, else a big one from both sides.
export function confetti(parent, { n = 130, at = null, cols = ['#d9483b', '#efbf3f', '#3f7fbf', '#62a94f', '#fffdf6', '#ef9234', '#8d6fc0'] } = {}) {
  if (calm()) return () => {};
  const c = el('<canvas class="confetti" aria-hidden="true"></canvas>', parent), W = innerWidth, H = innerHeight, k = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d'), r = rng(Math.floor(Math.random() * 1e9)); c.width = W * k; c.height = H * k;
  const bits = Array.from({ length: n }, (_, i) => { const side = i % 2 ? 1 : -1, a = at ? r() * Math.PI * 2 : -Math.PI / 2 - side * (0.25 + r() * 0.5), v = at ? 90 + r() * 260 : (0.75 + r() * 0.65) * H * 1.15; return { x: at ? at[0] : W / 2 + side * W * 0.42, y: at ? at[1] : H * 0.92, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (at ? 120 : 0), w: 6 + r() * 7, h: 9 + r() * 9, a: r() * 6, s: (r() - 0.5) * 9, f: 3 + r() * 6, p: r() * 6, col: cols[Math.floor(r() * cols.length)], d: at ? 0 : r() * 0.35 }; });
  let last = performance.now(), t = 0, raf = 0, dead = false; const stop = () => { dead = true; cancelAnimationFrame(raf); c.remove(); };
  const step = now => {
    if (dead) return; const dt = Math.min(0.04, (now - last) / 1000); last = now; t += dt; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); let alive = false;
    for (const b of bits) { if (t < b.d) { alive = true; continue; } b.vy += 620 * dt; const drag = Math.exp(-dt * 1.9); b.vx *= drag; b.vy *= drag; b.x += (b.vx + Math.sin(t * b.f + b.p) * 34) * dt; b.y += b.vy * dt; b.a += b.s * dt; if (b.y > H + 20) continue; alive = true; const fold = Math.cos(t * b.f * 1.6 + b.p);
      g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, 0.25 + 0.75 * Math.abs(fold)); g.fillStyle = b.col; g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); if (fold < 0) { g.fillStyle = 'rgba(40,25,15,.2)'; g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); } g.restore(); }
    if (alive && t < 9) raf = requestAnimationFrame(step); else stop();
  };
  raf = requestAnimationFrame(step); return stop;
}
export { STEPS, nameOf };
