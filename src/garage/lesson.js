// One lesson in the garage: a small script of steps round a real, working thing on the stage. The words are film captions, everything
// else is in the scene. A lesson file (lessons/<id>.js) exports { view, build(L) }; build puts its things into L.set (the garage's
// frame, metres) and L.fx (air, gas, sparks) and returns { update(dt, t, real), dispose() }.
import * as THREE from 'three';
import * as W from '../ui/widgets.js';
import { STEPS, stepOf } from '../game/steps.js';
import { progress } from '../game/progress.js';
import { Overlay } from './air.js';
import { narrator } from '../story/narrator.js';
import { lineOf, WHO } from '../story/lines.js';
import { t as tongue } from '../story/lang.js';
import { face } from '../story/people.js';

const { el } = W, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const ease = t => t * t * (3 - 2 * t);
const ICON = {
  slow: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 8.500v4.500l3 2M9.500 2.500h5" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" fill="none"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path class="snd-on" d="M16 8.500c1.800 2 1.800 5 0 7M18.500 6c3.300 3.300 3.300 8.700 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><path class="snd-off" d="M16.500 9l5.500 6M22 9l-5.500 6" stroke="#ff8a7a" stroke-width="2.400" fill="none" stroke-linecap="round"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M14 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const FLAG = '<svg viewBox="0 0 34 44"><path d="M5 2v40" stroke="#26323f" stroke-width="6" stroke-linecap="round"/><path d="M5 2v40" stroke="#fff8e6" stroke-width="3" stroke-linecap="round"/><path d="M7 4.500c8-3.500 13 3.500 24 0-3 5-3 9 0 14-11 3.500-16-3.500-24 0z" fill="var(--f, #ffd35c)" stroke="#26323f" stroke-width="2.200" stroke-linejoin="round"/></svg>';
const WORD = { done: 'You did it!', clean: 'Clean!', ace: 'Ace!' };

export class Lesson {
  constructor(G, id, def, opts = {}) {
    Object.assign(this, { G, id, def, opts, rig: G.rig, step: stepOf(id) || { title: def.title }, t: 0, slow: false, timeScale: 1, dead: false, got: {}, lost: {}, keys: [], ks: new Set(), tapables: [], dragables: [], anims: [], loops: new Set(), steps: [], si: -1, st: 0, tags: new Map(), ended: false });
    this.had = { ...progress.stamps(id) }; const s = this.step;
    this.set = new THREE.Group(); this.set.matrixAutoUpdate = false; this.set.matrix.copy(G.M); G.scene.add(this.set);
    this.fx = new Overlay(G.renderer, G.looks, G.scene, G.M, { own: !!G.space });   /* space: G.scene is a second scene, drawn over the world */
    const root = this.root = el(`<div class="gl">
      <div class="gl-tags"></div>
      <header class="gl-top"><button data-t="back" title="${G.way || 'Back to the garage'} (Esc)" aria-label="${G.way || 'Back to the garage'}">${ICON.back}</button><h2>${def.title || s.title}</h2>
        ${s.goals ? `<ul>${['done', 'clean', 'ace'].map(k => `<li data-g="${k}" class="${this.had[k] ? 'had' : ''}" tabindex="0"><i></i><span>${s.goals[k]}</span></li>`).join('')}</ul>` : ''}</header>
      <div class="gl-tools"><button data-t="slow" title="Slow motion (Z)" aria-label="Slow motion" aria-pressed="false">${ICON.slow}</button><button data-t="sound" title="Sound" aria-label="Sound">${ICON.sound}</button></div>
      <div class="gl-score" hidden></div><div class="gl-end" hidden></div><div class="gl-shout" hidden></div>
      <div class="gl-low"><div class="gl-left"></div><div class="gl-mid"><div class="gl-ask" hidden></div><div class="gl-cap" hidden>${G.speaker ? face(G.speaker) : ''}<p></p><i class="gl-ring" hidden></i><button class="gl-ok" hidden></button></div></div><div class="gl-right"></div></div>
    </div>`, document.body);
    const q = c => root.querySelector(c); this.left = q('.gl-left'); this.right = q('.gl-right'); this.cap = q('.gl-cap'); this.okB = q('.gl-ok'); this.ring = q('.gl-ring'); this.askEl = q('.gl-ask'); this.scoreEl = q('.gl-score'); this.shoutEl = q('.gl-shout'); this.tagBox = q('.gl-tags');
    q('[data-t=slow]').onclick = () => this.setSlow(!this.slow); q('[data-t=back]').onclick = () => G.exit(); const sb = q('[data-t=sound]'); sb.onclick = () => sb.setAttribute('aria-pressed', !G.toggleSound()); sb.setAttribute('aria-pressed', !G.sound.muted); this.okB.onclick = () => this.next();
  }
  next() { if (!this.okB.hidden) { this.okd = true; this.play('click', 0.4, 1.2); } }

  // ---------- Controls (ui/widgets.js), left or right of the caption ----------
  w(kind, where, o) { const w = W[kind](this[where] || where, o); if (o?.keys || o?.key) this.keys.push(w); return w; }
  slider(where, o) { return this.w('slider', where, o); } button(where, o) { return this.w('button', where, o); } choice(where, o) { return this.w('choice', where, o); } bar(where, o) { return this.w('bar', where, o); } chart(where, o) { return this.w('chart', where, o); }
  show(w, on = true) { for (const x of [].concat(w)) (x.el || x).classList.toggle('gone', !on); this.lay = 0; }
  setSlow(v) { const b = this.root.querySelector('[data-t=slow]'); if (!b) return; this.slow = v; b.setAttribute('aria-pressed', v); }   // the garage and the paper plane have no such button

  // ---------- Sound ----------
  play(id, vol = 0.5, rate = 1) { const s = this.G.sound; return s.play(id, vol, rate) || s.blip(420, 620, 0.08, 'triangle', vol * 0.2); }
  loop(id, vol, rate = 1, tau) { this.loops.add(id); this.G.sound.loopTo(id, vol, rate * (this.slow ? 0.65 : 1), tau); }
  chime(f, vol = 0.2, len = 1.4) { const s = this.G.sound, c = s.ctx; if (!c || s.muted) return; const t = c.currentTime; for (const [k, a, d] of [[1, 1, 1], [2.76, 0.4, 0.5], [5.4, 0.2, 0.25]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + len * d); o.connect(g).connect(s.master); o.start(t); o.stop(t + len * d + 0.05); } }

  // ---------- Words ----------
  // A caption whose very words stand in story/lines.js is spoken, too. The next one cuts it short; a step with `hear` waits for its end.
  say(html) { const p = this.cap.querySelector('p'), id = lineOf(html); if (id && narrator.id !== id) { narrator.say(id, 0.35, this.G.phone ? { phone: true } : null); this.spoke = id; } else if (!id && this.spoke && html && narrator.id === this.spoke) { narrator.stop(); this.spoke = null; } if (p.dataset.t === html) return; p.dataset.t = html; const who = WHO[id || (html && lineOf(html))] || this.G.speaker; if (html && who && who !== this.who) { const f = this.cap.querySelector('.face'); this.who = who; if (f) f.outerHTML = face(who); } this.cap.hidden = !html; p.innerHTML = W.units(tongue(html)); this.cap.classList.remove('new'); void this.cap.offsetWidth; this.cap.classList.add('new'); this.lay = 0; }
  hold(v) { this.ring.hidden = v < 0; if (v >= 0) this.ring.style.setProperty('--p', `${clamp(v, 0, 1) * 100}%`); }   // a ring that fills while something is held
  shout(text, kind = '', sec = 1.5) { const o = this.shoutEl; clearTimeout(this.oT); o.hidden = true; void o.offsetWidth; o.hidden = false; o.className = `gl-shout ${kind}`; o.innerHTML = `<b>${tongue(text)}</b>`; this.oT = setTimeout(() => { o.hidden = true; }, sec * 1000); }
  oops(text, why) { this.play('miss', 0.5); this.shout(text, 'bad'); if (why) this.say(why); }
  score(html) { html = tongue(html); if (this.scoreEl.hidden !== (html == null)) this.lay = 0; this.scoreEl.hidden = html == null; if (html != null && this.scoreEl.innerHTML !== html) this.scoreEl.innerHTML = html; }
  // A question on a card, for the few that no thing in the scene can answer: point() is what a lesson wants. options: [{ id, label, sub }], right: id or null. Resolves with what was picked; the card stays until reveal(right).
  ask(q, options) {
    const a = this.askEl; a.hidden = false; a.innerHTML = tongue(`<h3>${q}</h3><div>${options.map(o => `<button data-id="${o.id}">${o.label}${o.sub ? `<small>${o.sub}</small>` : ''}</button>`).join('')}</div>`); this.cap.hidden = true; this.lay = 0; this.picked = null;
    return new Promise(done => a.querySelectorAll('button').forEach(b => W.tap(b, () => { if (this.picked != null || this.dead) return; this.picked = b.dataset.id; b.classList.add('mine'); a.classList.add('set'); this.play('click', 0.6); done(b.dataset.id); })));
  }
  reveal(right) { const a = this.askEl; for (const b of a.querySelectorAll('button')) b.classList.add(b.dataset.id === String(right) ? 'yes' : b.classList.contains('mine') ? 'no' : 'dim'); const ok = this.picked === String(right); this.play(ok ? 'checkpoint' : 'tick', 0.6); return ok; }
  endAsk() { this.askEl.hidden = true; this.askEl.classList.remove('set'); this.cap.hidden = !this.cap.querySelector('p').innerHTML; this.lay = 0; }

  // A question asked by the scene itself, as in a lab: the answers are rings on the real things or places. What was tapped keeps a little flag, which may move along with it, until judge().
  // spots: [{ id, label, at, side }], at and side as for tag(). Resolves with the id, L.picked keeps it. The keys 1, 2, 3 work as well.
  point(q, spots) {
    this.unflag(); this.picked = null; this.say(q); this.play('tick', 0.5, 1.2);
    this.spots = spots.map((o, i) => { const g = this.tag(`spot-${i}`, o.label, o.at, { side: o.side || 't', tap: () => this.choose(o.id) }), e = g.e; Object.assign(g, { fit: true, spot: o }); e.classList.add('spot'); e.style.setProperty('--i', i); e.tabIndex = 0; e.setAttribute('role', 'button'); e.onkeydown = k => { if (k.code === 'Enter' || k.code === 'Space') { k.preventDefault(); k.stopPropagation(); this.choose(o.id); } }; return g; });
    return new Promise(done => { this.onChoice = done; });
  }
  choose(id) { const g = this.spots?.find(g => g.spot.id === id); if (!g || this.dead) return; this.noSpots(); this.picked = id; this.play('click', 0.6); this.play('pop', 0.35, 1.3); this.flag(g.spot.at); this.onChoice(id); }
  noSpots() { this.spots?.forEach((g, i) => this.untag(`spot-${i}`)); this.spots = null; }
  flag(at) { const g = this.tag('flag', FLAG, at, { gap: 0 }); g.e.className = 'gl-tag gl-flag'; return g; }
  unflag() { this.untag('flag'); }
  // The experiment is over: the flag cheers or falls over. True: it stood in the right place.
  judge(right, sec = 2.4) { const ok = this.picked === String(right), g = this.tags.get('flag'); g?.e.classList.add(ok ? 'yes' : 'no'); this.play(ok ? 'checkpoint' : 'tick', 0.6); if (g) this.wait(sec).then(() => { if (this.tags.get('flag') === g) this.unflag(); }); return ok; }
  // What can be answered now, by card or in the scene: [{ id, go() }]. For the test tools.
  get choices() { return this.spots ? this.spots.map(g => ({ id: g.spot.id, go: () => this.choose(g.spot.id) })) : this.askEl.hidden || this.picked != null ? [] : [...this.askEl.querySelectorAll('button')].map(b => ({ id: b.dataset.id, go: () => b.click() })); }

  // A label at a place in the scene. at: Vector3 or a function; side: where the words stand from it ('t', 'b', 'l', 'r')
  dim(k = 1) { this.dark = k; }   // the light goes down behind the stage (z < 3), so that air and smoke stand out: 0 … 1
  cloth(on = true, sec = 1.9) { this.dim(on ? 1 : 0); if (this.G.curtain.goal !== +on) this.play('chute', 0.22, on ? 1.25 : 1.5); this.G.curtain.draw(on, sec); }   // the dark cloth is drawn shut behind the stage (curtain.js), and the light goes down
  tag(id, html, at, { side = 't', col = '', gap = 26, tap = null } = {}) { html = tongue(html); let g = this.tags.get(id); if (!g) { g = { e: el('<div class="gl-tag"><b></b><i></i></div>', this.tagBox) }; this.tags.set(id, g); } g.at = at; g.side = side; g.gap = gap; g.e.dataset.side = side; g.e.style.setProperty('--c', col || '#fff8e6'); const b = g.e.firstChild; if (b.innerHTML !== html) b.innerHTML = html; if (tap) { g.e.classList.add('tap'); g.e.onclick = tap; } return g; }
  untag(...ids) { for (const id of ids.length ? ids : [...this.tags.keys()]) { this.tags.get(id)?.e.remove(); this.tags.delete(id); } }
  // A round grip on the picture that shows where to pull. h as in onDrag; arrows: 'v', 'h' or 'o'
  grip(id, at, h, arrows = 'v') { const g = this.tag(id, '', at, { side: 'c', gap: 0 }); g.e.className = `gl-grip ${arrows}`; let last = null; W.drag(g.e, (e, k) => { if (k === 'down') { last = [e.clientX, e.clientY]; h.start?.(); g.e.classList.add('held'); } else if (k === 'move') { h.move?.(e.clientX - last[0], e.clientY - last[1], e); last = [e.clientX, e.clientY]; } else { h.end?.(); g.e.classList.remove('held'); } }); return g; }
  // Which way to pull a grip just now: 'up', 'down' or nothing. Its arrow hops that way, and a sign beside it says so, with the key that does the same (no key on a touch screen).
  urge(id, dir, key) { const g = this.tags.get(id); if (!g || (g.urge || '') === (dir || '')) return; g.urge = dir; g.e.classList.toggle('up', dir === 'up'); g.e.classList.toggle('down', dir === 'down'); g.e.querySelector('.gl-pull')?.remove(); if (dir) el(`<span class="gl-pull"><strong>${dir === 'up' ? tongue('Pull me up!') : tongue('Push me down!')}</strong>${key ? `<small>${tongue('or hold')} <kbd>${W.keyName(key)}</kbd></small>` : ''}</span>`, g.e); }
  pop(text, at, kind = '') { const e = el(`<div class="gl-pop ${kind}">${text}</div>`, this.tagBox), p = this.G.screen(at); e.style.left = `${p.x}px`; e.style.top = `${p.y}px`; setTimeout(() => e.remove(), 1100); }

  // ---------- The script: [{ id, say, view, enter, update(dt), until, ok, hint, after, leave }] ----------
  script(steps) { this.steps = steps; this.goto(0); }
  goto(i) {
    if (typeof i === 'string') i = this.steps.findIndex(s => s.id === i); this.noSpots(); this.si = i; this.st = 0; this.hinted = false; this.okd = false; const s = this.steps[i]; if (!s) return; this.okB.hidden = !s.ok; this.okB.textContent = tongue(typeof s.ok === 'string' ? s.ok : 'Next'); this.hold(-1);
    if (s.view) this.rig.go(s.view, s.sec ?? 1.6); s.enter?.(); if (s.say != null && this.si === i) this.say(typeof s.say === 'function' ? s.say() : s.say); this.lay = 0;
  }
  get stepId() { return this.steps[this.si]?.id; }
  run(dt) {
    const s = this.steps[this.si]; if (!s) return; this.st += dt; s.update?.(dt); if (this.steps[this.si] !== s) return;
    this.quiet = this.G.hands ? 0 : (this.quiet || 0) + dt;   /* a hint waits while the child is busy, but not for ever */
    if (s.hint && !this.hinted && this.st > (s.after ?? 12) && (this.quiet > 3 || this.st > (s.after ?? 12) + 9)) { this.hinted = true; const h = typeof s.hint === 'function' ? s.hint() : s.hint; if (h) this.say(h); }
    const go = s.hear && this.spoke && narrator.id === this.spoke && this.st < 14 ? false : s.ok ? this.okd : s.until ? s.until() : false; if (go && this.steps[this.si] === s) { s.leave?.(); this.goto(typeof go === 'string' && this.steps.some(x => x.id === go) ? go : this.si + 1); }
  }

  // ---------- Goals ----------
  goal(k) { if (this.got[k] || this.lost[k]) return false; this.got[k] = true; this.root.querySelector(`[data-g=${k}]`).classList.add('got'); progress.award(this.id, { [k]: true }); this.shout(WORD[k], k, 1.8); this.play(k === 'done' ? 'win' : 'checkpoint', 0.55); return true; }
  lose(k) { if (this.got[k] || this.lost[k]) return; this.lost[k] = true; this.root.querySelector(`[data-g=${k}]`).classList.add('lost'); }
  regain(k) { delete this.lost[k]; this.root.querySelector(`[data-g=${k}]`).classList.remove('lost'); }   // a new try

  // ---------- Things in the scene ----------
  add(...m) { this.set.add(...m); return m[0]; }
  onTap(obj, fn) { obj.userData.tap = fn; this.tapables.push(obj); return obj; }
  onDrag(obj, h) { obj.userData.drag = h; this.dragables.push(obj); return obj; }   // h: { can, start(p), move(p, dx, dy), end(p, tap) }, p: Vector3 in the garage's frame on a plane that faces the camera
  tween(sec, fn) { return new Promise(done => { this.anims.push({ t: 0, sec, fn, done }); fn(0); }); }
  wait(sec) { return this.tween(sec, () => {}); }

  finish() {
    if (this.ended) return; this.ended = true; this.untag(); this.letGo(); for (const l of this.loops) this.G.sound.loopTo(l, 0, 1, 0.5); this.root.classList.add('over');
    this.G.lessonDone(this, () => this.G.reopen(this.id)); Object.assign(this.had, this.got);
  }
  // Medals over the scene, which goes on behind them.
  endCard({ next, again }) {
    const s = this.step, best = ['ace', 'clean', 'done'].find(k => this.got[k]), e = this.root.querySelector('.gl-end'), line = this.result?.() || ''; e.hidden = false;
    e.innerHTML = tongue(`<h3>${best ? WORD[best] : 'Nice try!'}</h3>${line ? `<p>${line}</p>` : ''}<ul>${['done', 'clean', 'ace'].map((k, i) => `<li data-g="${k}" class="${this.got[k] ? 'got' : this.had[k] ? 'had' : ''}" style="--i:${i}"><i></i><span>${s.goals[k]}</span></li>`).join('')}</ul><q>${s.take}</q><div><button class="gl-ok">${STEPS.some(q => q.ch === 1 && q.kind === 'lab' && s.ch === 1 && !progress.done(q.id) && q.id !== s.id) ? 'And now?' : 'Back to the garage'}</button><button class="gl-again">Play again</button></div>`);
    ['done', 'clean', 'ace'].forEach((k, i) => { if (this.got[k]) setTimeout(() => { if (!this.dead) this.play('stamp', 0.5, 0.9 + i * 0.14); }, 350 + i * 240); }); this.rig.sway = 2.4; const go = f => { if (this.gone) return; this.gone = true; this.rig.sway = 1; this.play('click', 0.5); f(); };
    const b = e.querySelector('.gl-ok'); W.tap(b, () => go(next)); W.tap(e.querySelector('.gl-again'), () => go(again)); b.focus({ preventScroll: true });
  }

  // ---------- Every frame ----------
  frame(dt) {
    if (this.dead) return; narrator.tick(dt); const d = dt * (this.slow ? 0.25 : 1) * this.timeScale; this.t += d; this.d = d;
    for (const w of this.keys) { if (!w.enabled || w.el.classList.contains('gone')) continue; if (w.keys && w.set) { const k = (this.ks.has(w.keys[1]) || this.ks.has(w.keys[3]) ? 1 : 0) - (this.ks.has(w.keys[0]) || this.ks.has(w.keys[2]) ? 1 : 0); if (k) { const v = w.value; w.slip = (w.slip || 0) + k * (w.max - w.min) * dt * (w.pace || 0.45); w.set(v + w.slip, true); if (w.value !== v) w.slip = 0; } else w.slip = 0; }   /* slip: on a slider with steps, what one frame moves is less than a step and would be rounded away */ }
    for (const a of this.anims) { a.t += dt; a.fn(Math.min(1, a.t / a.sec)); } const fin = this.anims.filter(a => a.t >= a.sec); this.anims = this.anims.filter(a => a.t < a.sec); for (const a of fin) a.done();
    if (!this.ended) this.run(dt); if (this.dead) return; this.machine?.update?.(d, this.t, dt); for (const x of this.fx.items) x.update(d);
  }
  // After the camera has moved: put the labels where they belong, and give the view the room that is free.
  place(dt) {
    for (const g of this.tags.values()) { const p = this.G.screen(typeof g.at === 'function' ? g.at() : g.at); g.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; g.e.classList.toggle('off', p.z > 1); g.p = p; if (g.fit ? !g.now : !g.bw) this.tagT = 0; }
    if ((this.tagT = (this.tagT || 0) - dt) <= 0) { this.tagT = 0.3; for (const g of this.tags.values()) if (!g.fit) g.bw = g.e.firstChild.offsetWidth; this.arrange(); }
    for (const g of this.tags.values()) if (!g.fit) this.nudge(g, innerWidth);
    if ((this.lay -= dt) < 0) { this.lay = 0.4; const H = innerHeight, Wd = innerWidth, low = this.root.querySelector('.gl-low').getBoundingClientRect(), side = [this.left, this.right].map(e => [...e.children].some(c => c.offsetParent) ? e.getBoundingClientRect() : null), tall = Wd < H, top = 58 / H, flat = !tall && H < 520, mid = flat && this.cap.parentElement.getBoundingClientRect(), over = r => r ? Math.min(0.2, r.width / Wd * (flat && r.height > H * 0.36 ? 0.75 : 0.4)) : 0;   /* flat: a phone on its side, where tall cards at the sides take the sides and not the whole bottom */
      this.rig.inset(tall ? 0 : over(side[0]), tall ? 0 : over(side[1]), top, clamp((H - (flat ? mid.height ? mid.top : H : low.top)) / H * (tall || this.rig.view?.whole ? 1 : 0.8), 0, 0.5)); this.moveScore(); }
  }
  // The score stands in the middle at the top. Where the title and the goals reach that far it moves over, and where it does not fit between them and the buttons at all it goes below them.
  moveScore() {
    const e = this.scoreEl; if (e.hidden || innerWidth < innerHeight) return; const had = this.scoreDx || 0, r = q => this.root.querySelector(q).getBoundingClientRect(), s = e.getBoundingClientRect(), t = r('.gl-top > :last-child').right + 10, fixed = getComputedStyle(e).transform === 'none', under = fixed ? s.left < t : t + s.width > r('.gl-tools').left - 10;
    e.classList.toggle('under', under); if (fixed) return; const dx = under ? 0 : Math.max(0, t - (s.left - had)); if (Math.abs(dx - had) > 3 || (!dx && had)) { this.scoreDx = dx; e.style.marginLeft = dx ? `${Math.ceil(dx)}px` : ''; }
  }
  // A sign stays on the screen as long as the thing it points at is there.
  nudge(g, W) { const x = g.p.x, w = g.bw || 0, s = g.side, a = s === 'l' ? x - 14 - w : s === 'r' ? x + 14 : x - w / 2, d = x < 0 || x > W || !w ? 0 : a < 6 ? 6 - a : a + w > W - 6 ? W - 6 - a - w : 0; if (Math.abs(d - (g.dx || 0)) > 0.5) { g.dx = d; g.e.firstChild.style.translate = d ? `${d.toFixed(0)}px 0` : ''; g.e.lastChild.style.opacity = Math.abs(d) > 6 && /l|r/.test(s) ? 0 : ''; } }
  // Signs on rings: which side of its ring each one stands on. They are placed together, so that none leaves the screen or lies on another: one sign's
  // best place can be the only one of its neighbour. The first wish is the side it was given; g.part() is what it should not hide; what stands already stays unless it gets much better.
  arrange() {
    const T = [...this.tags.values()].filter(g => g.fit && g.p && g.p.z <= 1).slice(0, 6); if (!T.length) return; const W0 = innerWidth, low = this.root.querySelector('.gl-mid').getBoundingClientRect(), H0 = low.height ? low.top : innerHeight;
    const hit = (a, b, m = 0) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) + m) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) + m), ring = g => [g.p.x - 19, g.p.y - 19, 38, 38];
    for (const g of T) {
      const b = g.e.querySelector('b'), w = g.w ||= b.offsetWidth, h = g.h ||= b.offsetHeight, { x, y } = g.p, part = g.part && this.G.screen(g.part()), P = part && [part.x - 50, part.y - 34, 100, 68]; g.at4 = [['t', x - w / 2, y - 26 - h], ['l', x - 28 - w, y - h / 2], ['r', x + 28, y - h / 2], ['b', x - w / 2, y + 26]].map(([s, bx, by]) => { const r = [bx, by, w, h], seen = hit(r, [6, 60, W0 - 12, H0 - 64]); return { s, r, c: (w * h - seen) * 5 + (s === g.side ? 0 : 500) - (s === g.now ? 700 : 0) + (P ? hit(r, P) * 1.6 : 0) + T.reduce((q, o) => q + (o === g ? 0 : hit(r, ring(o), 4) * 4), 0) }; });
    }
    let best = Infinity, pick = null; const now = [], go = (i, c) => { if (c >= best) return; if (i === T.length) { best = c; pick = [...now]; return; } for (const o of T[i].at4) { now[i] = o; let q = c + o.c + 1000; for (let j = 0; j < i; j++) q += hit(o.r, now[j].r, 5) * 3; go(i + 1, q); } }; go(0, 0);
    T.forEach((g, i) => { if (pick && pick[i].s !== g.now) { g.now = pick[i].s; g.e.dataset.side = g.now; } });
  }
  key(e, down) { if (!down) this.ks.delete(e.code); else this.ks.add(e.code); const nth = down && !e.repeat && this.spots && /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (nth && this.spots[nth[1] - 1]) { e.preventDefault(); return this.choose(this.spots[nth[1] - 1].spot.id); } this.machine?.key?.(e, down); for (const w of this.keys) if (w.key && w.key === e.code) { const gone = w.el.classList.contains('gone'); if (!down) w.release?.(); else if (!gone && !e.repeat) w.press(); if (!gone) e.preventDefault(); } }
  letGo() { this.ks.clear(); for (const w of this.keys) w.release?.(); }
  dispose() { this.dead = true; narrator.stop(); this.machine?.dispose?.(); for (const l of this.loops) this.G.sound.loopTo(l, 0, 1, 0.3); this.root.remove(); clearTimeout(this.oT); this.fx.dispose(); this.set.removeFromParent(); this.set.traverse(o => { if (o.isMesh && !o.userData.shared) { o.geometry.dispose(); for (const m of [].concat(o.material)) if (!m.userData.shared) m.dispose(); } }); }
}
