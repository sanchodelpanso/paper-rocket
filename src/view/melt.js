// From one scene to the next without a cut. The last picture stays in front, drifts on a little as if the camera kept going, and melts as soon as the
// new scene has been drawn behind it. Pictures can only be taken right after they are drawn (the browser throws them away once they are shown), so
// main.js calls tick() at the end of every frame.
//   ask(fn, { at, grow, sec })   fn changes the scene and may return a promise · at: where the picture grows towards, as shares of the screen
//   cover(el, gone)              the same with a page that lies over the scene (the map): it stays until there is something to see behind it
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Melt {
  constructor(canvas) { this.canvas = canvas; this.q = []; this.el = null; this.n = 0; this.wait = 0; this.last = -1e9; this.covers = []; this.busy = null; this.since = 0; }   // busy(): is the new place not fit to be seen yet (its ground, its shaders)? Then the old picture stays, 2.5 s at most
  get held() { const on = (this.el && !this.el.off && this.wait <= 1 && !this.q.length && this.n && this.done === this.n || this.covers.some(c => c.wait <= 1)) && this.busy?.(); if (!on) this.since = 0; else this.since ||= performance.now(); return !!on && performance.now() - this.since < 2500; }
  get live() { return performance.now() - this.last < 600; }   // is anything being drawn just now? Not under the map, and not in a sleeping tab
  ask(fn, o = {}) { if (!this.live) { this.drop(); return Promise.resolve(fn()); } return new Promise(ok => this.q.push({ fn, o, ok })); }
  cover(el, gone) { const c = { el, gone, wait: 3 }; el.style.pointerEvents = 'none'; this.covers.push(c); c.timer = setTimeout(() => this.lift(c), 5000); }

  tick() {
    this.last = performance.now(); const held = this.held; for (const c of [...this.covers]) if ((c.wait > 1 || !held) && --c.wait <= 0) this.lift(c);
    if (this.q.length) {
      const q = this.q, n = ++this.n; this.q = []; this.take(q.at(-1).o); this.wait = 0; setTimeout(() => this.n === n && this.fade(), 7000);
      Promise.all(q.map(async j => { let r; try { r = await j.fn(); } catch (e) { console.error(e); } j.ok(r); })).then(() => { if (this.n === n) { this.wait = 3; this.done = n; } }); return;
    }
    if (this.wait > 0 && (this.wait > 1 || !held) && --this.wait === 0) this.fade();
  }
  take({ at = [0.5, 0.46], grow = 0.07, sec = 0.65 } = {}) {
    const src = this.canvas, k = Math.min(1, 1920 / src.width), c = document.createElement('canvas'); c.width = Math.max(1, src.width * k | 0); c.height = Math.max(1, src.height * k | 0); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    this.drop(); c.className = 'melt'; c.style.transformOrigin = `${at[0] * 100}% ${at[1] * 100}%`; c.sec = sec; src.after(c); this.el = c; if (!calm()) c.animate([{ transform: 'none' }, { transform: `scale(${1 + grow})` }], { duration: 2400, easing: 'cubic-bezier(.15, .55, .45, 1)', fill: 'forwards' });
  }
  drop() { this.el?.remove(); this.el = null; }
  fade() { const c = this.el; if (!c || c.off) return; c.off = true; c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: c.sec * 1000, easing: 'ease-in-out', fill: 'forwards' }).onfinish = () => { c.remove(); if (this.el === c) this.el = null; }; }
  lift(c) {
    const i = this.covers.indexOf(c); if (i < 0) return; this.covers.splice(i, 1); clearTimeout(c.timer); const { el } = c, end = a => { a?.cancel(); el.style.pointerEvents = ''; c.gone(); };
    if (calm()) return end(); const a = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.05)' }], { duration: 420, easing: 'ease-in', fill: 'forwards' }); a.onfinish = () => end(a);
  }
  // The page is wanted again before it was gone.
  keep(el) { const i = this.covers.findIndex(c => c.el === el); if (i >= 0) { clearTimeout(this.covers[i].timer); this.covers.splice(i, 1); } el?.getAnimations?.().forEach(a => a.cancel()); if (el) el.style.pointerEvents = ''; }
}
