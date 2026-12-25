// The words and buttons over the yard: a lesson page (garage/lesson.js) without medals. A caption, two big buttons, the slim speed card at the left and
// a magnifying glass beside the part in the middle of the train.
import { el, tap } from '../ui/widgets.js';
import { Lesson } from '../garage/lesson.js';
import { t as tongue } from '../story/lang.js';
import { TITLE, TASK, TRIPS, GOAL, STAGE, NAME } from './words.js';

const LENS = '<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.2" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M14.800 14.800L20.500 20.500" stroke="currentColor" stroke-width="3.400" stroke-linecap="round"/></svg>';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class YardPage extends Lesson {
  constructor(yard, id) {
    super(yard, 'yard', { title: TITLE[id] || TITLE.own }); this.yard = yard; const r = this.root; r.classList.add('yd', 'soon'); r.querySelector('[data-t=slow]').remove(); const h = r.querySelector('h2'); h.innerHTML = `${tongue(TITLE[id] || TITLE.own)}<small>${tongue(TASK[id] || TASK.own)}</small>`; this.lensOn = false; this.speed = el('<button class="yd-speed" aria-label="How fast it can get"><b>0</b><small>m/s</small><i class="yd-tube"><u></u></i></button>', r); tap(this.speed, () => yard.explain('speed'));
    this.lens = el(`<button class="yd-lens gone" title="What is inside?" aria-label="What is inside?">${LENS}<span>What is inside?</span></button>`, r); this.under(this.lens, () => yard.lookIn()); this.arrows = [-1, 1].map(k => { const b = el(`<button class="yd-roll ${k < 0 ? 'l' : 'r'}" aria-label="${k < 0 ? 'Roll the train left' : 'Roll the train right'}"><svg viewBox="0 0 24 24"><path d="${k < 0 ? 'M14.500 5l-7 7 7 7' : 'M9.500 5l7 7-7 7'}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`, r); tap(b, () => yard.roll(k)); return b; });
    this.help = this.button('left', { label: 'Build it for me', kind: 'quiet', onClick: () => yard.buildAll() }); this.test = this.button('right', { label: 'Test it', key: 'KeyT', kind: 'blue', onClick: () => yard.test() }); this.go = this.button('right', { label: 'Launch', key: 'Space', kind: 'red', big: true, onClick: () => yard.launch() }); this.go.el.classList.add('big');
    this.strips = []; this.shown = null; this.marks();
  }
  // A button that floats over the train: a tap is a tap, but a finger that starts on it and moves on moves the train.
  under(b, fn) { let at = null, gone = false; b.addEventListener('pointerdown', e => { at = [e.clientX, e.clientY]; gone = false; }); b.addEventListener('pointermove', e => { if (!at || gone || !e.buttons || Math.hypot(e.clientX - at[0], e.clientY - at[1]) < 10) return; gone = true; this.yard.down(e); }); tap(b, () => { if (!gone) fn(); gone = false; }); }
  get said() { return this.cap.querySelector('p').dataset.t; }
  arrived() { this.root.classList.remove('soon'); this.lay = 0; }
  get flat() { return innerWidth > innerHeight && innerHeight < 520; }

  // ---------- The speed card ----------
  marks() { this.top = 1; this.tube = this.speed.querySelector('.yd-tube'); this.tube.querySelectorAll('s').forEach(e => e.remove()); }
  // One strip per stage, stacked like the rocket. need: what this trip takes.
  setSpeed(X, need) {
    const most = Math.max(need * 1.22, X.speed * 1.08, 260), key = X.stages.map(s => Math.round(s.dv)).join() + most.toFixed(0); if (key === this.shown) return; this.shown = key; const u = this.tube.firstElementChild, show = TRIPS.filter(([v]) => v <= most * 0.985);
    u.innerHTML = X.stages.map((s, i) => `<em style="height:${(Math.max(0, s.dv) / most * 100).toFixed(2)}%;background:${STAGE[i % STAGE.length]}"></em>`).join(''); this.tube.querySelectorAll('s').forEach(e => e.remove()); const gap = 21 / (this.tube.clientHeight || 220) * most; let last = -1; const mine = need ? [[need, GOAL[this.yard.id]], ...show.filter(([v]) => Math.abs(v - need) > gap)].sort((a, b) => a[0] - b[0]) : show; for (const [v, name] of mine) { const y = v / most * 100; if (y - last < gap / most * 99) continue; last = y; el(`<s class="${v === need ? 'need' : ''}${X.speed >= v ? ' got' : ''}" style="bottom:${y.toFixed(2)}%"><q>${name}</q></s>`, this.tube); }
    const n = Math.round(X.speed), b = this.speed.querySelector('b'); if (b.textContent !== String(n)) { b.textContent = n; this.speed.classList.remove('new'); void this.speed.offsetWidth; this.speed.classList.add('new'); } this.speed.classList.toggle('ok', !!need && X.speed >= need); this.speed.classList.toggle('none', !X.stages.length);
  }

  // ---------- Every frame ----------
  place(dt) {
    const Y = this.yard, T = Y.train, building = Y.mode === 'build' && !this.root.classList.contains('soon'); super.place(dt); if (this.lay > 0.39) { const H = innerHeight, up = innerWidth < H, low = this.root.querySelector('.gl-low').getBoundingClientRect(); if (this.flat) { const into = Y.mode === 'inside', wind = Y.mode === 'test' && Y.wind.phase !== 'down' && Y.wind.phase !== 'cough'; this.rig.inset(into || wind ? 0.34 : 0, into ? 0.16 : wind ? 0.02 : 0, 0.03, 0.02); } else this.rig.inset(0, 0, up ? 74 / H : 0.015, clamp((H - (low.height ? low.top : H) + (up ? 2 : 6)) / H, 0.02, 0.45)); }
    const w = T.wagons[T.mid], q = building && w && (T.next(w.id) || { size: { r: 0.6, foot: 0, top: 0.9 } }), show = !!(q && T.still && !Y.work.held && !Y.helping && !Y.moments.talks), l = this.lens; l.classList.toggle('gone', !show); if (show) { const s = T.x(w, w.n - 1), p = this.G.screen(T.at(s + Math.min(1.5, Math.max(1, q.size.r) + 0.2), 0.6, 0.95 + Math.min(2.6, (q.size.top - q.size.foot) * 0.72), this.tmp)); l.style.transform = `translate(${clamp(p.x, 30, innerWidth - 54).toFixed(1)}px,${p.y.toFixed(1)}px) translateY(-50%)`; l.dataset.id = w.id; }
    const y = building ? this.G.screen(T.at(0, 0, 0.5, this.tmp)).y : 0; for (const b of this.arrows) { b.classList.toggle('gone', !building); if (building) b.style.top = `${y.toFixed(0)}px`; }
  }
  // A sign that points at a part, in the colour of a warning.
  note(id, html, at, col = '#ff9d84', side = 'l') { const g = this.tag(id, html, at, { side, col }); g.fit = true; return g; }
  finishUp() { this.untag(); this.letGo(); for (const l of this.loops) this.G.sound.loopTo(l, 0, 1, 0.4); this.root.classList.add('yd-gone'); }
}
export { NAME, LENS };
