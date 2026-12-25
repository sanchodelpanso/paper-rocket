// The plane's controls inside a lesson, the same as in flight (platform/input.js): W/S or ↑/↓ for the nose, A/D or ←/→ to roll, Q/E for the pedals, a gamepad,
// or a round pad to drag. One rule everywhere: up (W, the thumb forward) pushes the nose down, down pulls it up, unless the player has flipped it (platform/input.js).
//   const K = new Stick(L); K.allow({ nose, roll, pedals }); every frame K.update(real) → K.nose (+ up), K.roll (+ right), K.pedal (+ right), each −1 … 1 and eased
//   K.auto = { nose, roll, pedal }: the computer flies · K.pad = [x, y]: where the pad is held (screen: right, down)
import { INVERT_KEY } from '../platform/input.js';
import { t as tongue } from '../story/lang.js';
const CSS = `.gl-stick { position: relative; width: 148px; height: 148px; border-radius: 50%; background: var(--glass); touch-action: none; cursor: grab; user-select: none; -webkit-user-select: none; font: 600 12.5px/1.05 var(--round); color: #fff; transition: opacity .25s; }
.gl-stick.held { cursor: grabbing; } .gl-stick.gone { display: none; } .gl-stick::before { content: ''; position: absolute; inset: 30px; border-radius: 50%; border: 2px dashed rgba(255, 255, 255, .25); }
.gl-stick i { position: absolute; left: 50%; top: 50%; width: 58px; height: 58px; margin: -29px; border-radius: 50%; background: radial-gradient(circle at 38% 32%, #ff8d7c, #e8483a 58%, #b9301f); box-shadow: 0 5px 0 rgba(10, 18, 30, .4), inset 0 0 0 3px rgba(255, 255, 255, .25); }
.gl-stick span { position: absolute; text-align: center; opacity: .95; pointer-events: none; transition: opacity .2s; } .gl-stick span.off { opacity: .22; } .gl-stick kbd { display: inline-block; min-width: 20px; padding: 3px 4px; border-radius: 6px; background: rgba(255, 255, 255, .92); color: #2b3440; font: 700 13px/1 var(--round); }
.gl-stick .k-n { left: 0; right: 0; top: 7px; } .gl-stick .k-s { left: 0; right: 0; bottom: 8px; } .gl-stick .k-w { left: 9px; top: 50%; transform: translateY(-50%); } .gl-stick .k-e { right: 9px; top: 50%; transform: translateY(-50%); }
.gl-stick .want { color: var(--sun); } .gl-stick .want kbd { background: var(--sun); animation: glwant 1s ease-in-out infinite; } @keyframes glwant { 50% { transform: scale(1.18); } }
@media (max-width: 900px), (max-height: 560px) { .gl-stick { width: 132px; height: 132px; } .gl-stick i { width: 52px; height: 52px; margin: -26px; } }`;
export const touchy = () => matchMedia('(pointer: coarse)').matches;
const ease = (a, to, up, back, dt) => { const r = to === 0 ? back : up; return a + Math.max(-r * dt, Math.min(r * dt, to - a)); };

export class Stick {
  constructor(L, { where = 'right', pedals = true } = {}) {
    if (!document.getElementById('gl-css-stick')) { const s = document.createElement('style'); s.id = 'gl-css-stick'; s.textContent = CSS; document.head.append(s); }
    this.L = L; this.nose = this.roll = this.pedal = 0; this.pad = [0, 0]; this.auto = null; this.on = { nose: true, roll: true, pedals: true }; this.touch = touchy(); let inv = false; try { inv = localStorage.getItem(INVERT_KEY) === '1'; } catch {} this.sign = inv ? -1 : 1;   // which way the pad's lower half points the nose: 1 up
    const NU = tongue('nose up'), ND = tongue('nose down'), up = this.touch ? (inv ? NU : ND) : `<kbd>W</kbd><br>${inv ? NU : ND}`, down = this.touch ? (inv ? ND : NU) : `${inv ? ND : NU}<br><kbd>S</kbd>`, e = this.el = document.createElement('div'); e.className = 'gl-stick'; e.innerHTML = `<span class="k-n">${up}</span><span class="k-s">${down}</span><span class="k-w">${this.touch ? '◀' : '<kbd>A</kbd>'}</span><span class="k-e">${this.touch ? '▶' : '<kbd>D</kbd>'}</span><i></i>`; (L[where] || where).append(e);
    this.knob = e.querySelector('i'); this.lab = { n: e.querySelector('.k-n'), s: e.querySelector('.k-s'), w: e.querySelector('.k-w'), e: e.querySelector('.k-e') }; let id = null; const set = v => { const b = e.getBoundingClientRect(), r = b.width / 2; let x = (v.clientX - b.left - r) / (r * 0.62), y = (v.clientY - b.top - r) / (r * 0.62); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.pad = [x, y]; };
    e.addEventListener('pointerdown', v => { id = v.pointerId; try { e.setPointerCapture(id); } catch {} e.classList.add('held'); set(v); v.preventDefault(); v.stopPropagation(); }); e.addEventListener('pointermove', v => { if (v.pointerId === id) set(v); }); const end = () => { id = null; this.pad = [0, 0]; e.classList.remove('held'); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(k, end);
    this.foot = 0; this.feet = pedals ? [-1, 1].map(s => L.button(s < 0 ? 'left' : 'right', { label: s < 0 ? 'Left pedal' : 'Right pedal', key: s < 0 ? 'KeyQ' : 'KeyE', kind: 'pedal', hold: true, onDown: () => { this.foot = s; }, onUp: () => { if (this.foot === s) this.foot = 0; } })) : []; this.allow({ nose: false, roll: false, pedals: false });
  }
  // What the player calls it: the key, or the way the thumb goes.
  get up() { return this.touch ? (this.sign > 0 ? 'thumb down' : 'thumb up') : this.sign > 0 ? '<b>S</b>' : '<b>W</b>'; } get down() { return this.touch ? (this.sign > 0 ? 'thumb up' : 'thumb down') : this.sign > 0 ? '<b>W</b>' : '<b>S</b>'; }
  allow({ nose = this.on.nose, roll = this.on.roll, pedals = this.on.pedals } = {}) { this.on = { nose, roll, pedals }; const l = this.lab; for (const k of 'ns') l[k].classList.toggle('off', !nose); for (const k of 'we') l[k].classList.toggle('off', !roll); this.el.classList.toggle('gone', !nose && !roll); if (this.feet.length) this.L.show(this.feet, pedals); this.L.lay = 0; }
  want(...k) { for (const s in this.lab) this.lab[s].classList.toggle('want', k.includes(s)); }   // which side to press now: 'up', 'down' → use wantNose
  wantNose(s) { this.want(...(s ? [s * this.sign > 0 ? 's' : 'n'] : [])); }
  update(dt) {
    const k = this.L.ks, A = this.auto; let n = 0, r = 0, p = 0, raw = false;
    if (A) { n = A.nose || 0; r = A.roll || 0; p = A.pedal || 0; }
    else {
      const [x, y] = this.pad, W = k.has('KeyW') || k.has('ArrowUp'), S = k.has('KeyS') || k.has('ArrowDown'), l = k.has('KeyA') || k.has('ArrowLeft'), d = k.has('KeyD') || k.has('ArrowRight'); n = y * this.sign; r = x; raw = !!(x || y); if (W !== S) n = (S ? 1 : -1) * this.sign; if (l !== d) r = d ? 1 : -1; p = this.foot;
      const g = navigator.getGamepads && [...navigator.getGamepads()].find(q => q && q.connected); if (g) { const z = v => Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88, gx = z(g.axes[0] || 0), gy = z(g.axes[1] || 0), b = i => g.buttons[i]?.value || 0; if (gx || gy) { r = gx * Math.abs(gx); n = gy * Math.abs(gy) * this.sign; raw = true; } if (b(5) - b(4)) p = b(5) - b(4); }
      if (!this.on.nose) n = 0; if (!this.on.roll) r = 0; if (!this.on.pedals) p = 0;
    }
    this.idle = n || r || p ? 0 : (this.idle || 0) + dt; const q = raw ? 9 : 3.2; this.nose = ease(this.nose, n, q, 6, dt); this.roll = ease(this.roll, r, q, 8, dt); this.pedal = ease(this.pedal, p, 3.4, 6, dt);
    const R = this.el.offsetWidth * 0.31 || 44; this.knob.style.transform = `translate(${(this.roll * R).toFixed(1)}px, ${(this.nose * this.sign * R).toFixed(1)}px)`;
  }
}
