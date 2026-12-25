// One page of the "Why?" stage: a lesson (garage/lesson.js) with one question and no medals. Its script ends with the answer (def.take) and two
// ways on, back to the flight or to the next question; the thing goes on running behind it, and may be played with as long as one likes.
import { el } from '../ui/widgets.js';
import * as W from '../ui/widgets.js';
import { Lesson } from '../garage/lesson.js';
import { t as tongue } from '../story/lang.js';

export class Page extends Lesson {
  constructor(G, id, def, opts) {
    super(G, id, def, opts); this.root.classList.add('why', 'soon'); this.go2 = el('<button class="gl-ok gl-alt" hidden></button>', this.cap); W.tap(this.go2, () => { if (!this.dead && !G.leaving) { this.play('click', 0.4); G.next(); } }); this.ask1 = el(`<div class="gl-why"><b>${def.title}</b></div>`, this.root); setTimeout(() => this.ask1.remove(), 3500);
  }
  // The camera has arrived: now the words and the controls come.
  arrived() { this.root.classList.remove('soon'); this.lay = 0; }
  // After the answer one may go on playing as long as one likes, with the space bar too: back to the flight lead the yellow button, Enter and Esc.
  next() { const e = window.event; if (this.stepId === 'answer' && e?.type === 'keydown' && e.code === 'Space' && this.keys.some(w => w.key === 'Space' && !w.el.classList.contains('gone'))) return; super.next(); }
  // steps as in a lesson; the last one leads to the answer.
  script(steps) {
    super.script([...steps, { id: 'answer', say: () => (typeof this.def.take === 'function' ? this.def.take(this) : this.def.take), ok: 'Back to the flight', enter: () => { this.root.classList.add('end'); this.G.seen(this.id); this.play('checkpoint', 0.55); if (this.opts.more) { this.go2.hidden = false; this.go2.innerHTML = tongue(`<small>Next question</small>${this.opts.next.title}`); } this.machine?.free?.(); }, leave: () => this.G.exit() }]);
  }
  goto(i) { if (i === this.steps.length) return; super.goto(i); if (this.stepId !== 'answer') { this.go2.hidden = true; this.root.classList.remove('end'); } }
  // Sent back to the flight: no words, no signs, no sounds, only the things, until they are out of sight.
  finishUp() { this.untag(); this.letGo(); for (const l of this.loops) this.G.sound.loopTo(l, 0, 1, 0.4); this.root.classList.add('gone2'); }
}
