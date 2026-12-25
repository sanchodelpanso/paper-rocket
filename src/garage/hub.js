// The hub: the garage itself. The machine of the chapter stands there (machines.js: racer, jet, rocket, probe); its parts float apart, and the ones
// that glow are doors into lessons. Every other part tells one thing when it is tapped. When its lessons are done it closes up, and out it goes.
// Every machine tells a story: Beto leads from one lesson to the next, in the order of the journey, and nobody has to choose. Once all are done, any of them can be played again.
import * as THREE from 'three';
import * as W from '../ui/widgets.js';
import { Lesson } from './lesson.js';
import { BAYS, bayOf } from './machines.js';
import { STEPS, stepOf } from '../game/steps.js';
import { progress } from '../game/progress.js';
import { narrator } from '../story/narrator.js';
import { LINES } from '../story/lines.js';
import { t as tongue } from '../story/lang.js';
import { BEFORE } from '../story/calls.js';
import { phone } from '../ui/phone.js';

const { el } = W, firstOf = b => STEPS.find(s => bayOf(s) === b);   // the step that opens a machine's chapter
export const unlocked = b => b === 'racer' || progress.open(firstOf(b).id) || progress.done(firstOf(b).id);
// The step a machine is made ready for: the first of its own that is not done, or its first flight again.
export const stepIn = b => STEPS.find(s => bayOf(s) === b && !progress.done(s.id)) || STEPS.find(s => bayOf(s) === b && s.kind !== 'lab');
const OFF = { piston: 'm1', jet: 'jtgo', solid: 'sogo', liquid: 'lqgo', vacuum: 'vago', ion: 'iogo' };   // what Beto says when the last lesson before a flight is done
const PART = { piston: 'prop', jet: 'globe' };   // parts of the story without stamps, and the lesson they lead to
export const partBefore = id => PART[id] && !progress.d.seen[PART[id]] && !progress.done(id) ? PART[id] : null;
export const callsFor = id => !!BEFORE[id] && !progress.d.seen[`call:${id}`] && !progress.done(id) && STEPS.slice(0, STEPS.findIndex(s => s.id === id || PART[s.id] === id)).every(s => progress.done(s.id));   // only on the story's own way, not when every step has been opened by hand
const keyOf = (R, f) => `part:${R.id === 'racer' ? '' : `${R.id}:`}${f[0][0]}`;
const MAP = '<svg viewBox="0 0 24 24"><path d="M3.500 6l5.500-2 6 2 5.500-2v14l-5.500 2-6-2-5.500 2z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/><path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="1.800"/></svg>';
export class Hub extends Lesson {
  constructor(G, { from = null, first = false, wait = 0, step = null } = {}) {
    super(G, 'garage', { title: 'The garage' }); this.root.classList.add('hub'); this.machine = { update: dt => this.tick(dt) }; const R = this.R = G.machine; this.doors = {}; this.from = from; this.goal = step; this.FACTS = R ? R.facts : []; this.found = new Set(this.FACTS.filter(f => progress.d.seen[keyOf(R, f)]).map(f => f[1]));
    const map = el(`<button data-t="map" title="Map (M)" aria-label="Map">${MAP}</button>`); map.onclick = () => G.exit('map'); this.root.querySelector('.gl-tools').prepend(map); this.root.querySelector('[data-t=slow]').remove();
    this.fly = this.button('right', { label: 'Fly!', kind: 'gold big', key: 'Enter', onClick: () => this.leaveFor(this.nextFlight()) }); this.show(this.fly, false);
    const all = Object.keys(BAYS).filter(unlocked); if (R && all.length > 1) { this.pick = this.choice('left', { options: all.map(b => ({ id: b, label: BAYS[b].label, icon: BAYS[b].icon })), value: R.id, onChange: b => this.swap(b) }); this.pick.el.classList.add('bays'); }
    if (R) { R.sound = (p, on) => this.play('tick', on ? 0.16 : 0.24, on ? 0.75 + (p.i * 0.37) % 0.7 : 0.6 + (p.i * 0.29) % 0.3); for (const p of R.parts) this.onTap(p.o, () => this.tapPart(p)); }
    this.wake = wait; this.first = first; this.state = 'rest';
  }
  view() { const V = BAYS[this.R?.id || 'racer'].view; return innerWidth < innerHeight ? V.tall : innerWidth < innerHeight * 1.5 ? V.square : V.wide; }
  ready(id) { return progress.open(id) || id === this.tale || (!stepOf(id) && !!progress.d.seen[id]); }
  undone() { const l = this.R ? STEPS.map(s => s.id).filter(id => this.R.doors[id] && !progress.done(id)) : []; const p = l[0] && partBefore(l[0]); if (p && this.R.doors[p]) l.unshift(p); return l; }   // in the order of the journey; before the racer's engine comes the propeller, before the jet's the globe
  // The flight this machine is ready for: the step itself, or the first flight after that lesson.
  nextFlight() { const b = this.R?.id || 'racer', i = Math.max(0, STEPS.findIndex(s => s.id === this.goal)), f = STEPS.slice(i).find(s => s.kind !== 'lab' && bayOf(s) === b); return f ? f.id : 'm1'; }

  // ---------- Apart and together ----------
  begin() {
    const R = this.R, left = this.undone(), off = LINES[OFF[this.from]] ? OFF[this.from] : null; if (R && LINES[left[0]]) return callsFor(left[0]) ? this.calls(left[0], () => this.story(left[0])) : this.story(left[0]); if (R && !left.length && callsFor(this.nextFlight())) return this.calls(this.nextFlight()); const ready = off && progress.done(this.from) && !progress.done(this.nextFlight()); const done = this.from && progress.done(this.from) ? R?.doors[this.from] : null; this.state = 'open'; if (!R) return this.say('The racer is not here. Look at the map instead.');
    R.open(true, this.first ? 4.2 : 2.6); this.play('servo', 0.35, 0.8); const plane = R.id === 'racer' || R.id === 'jet', left1 = left.length === 1, go = plane ? 'fly' : 'go';
    this.say(ready ? narrator.say(off) : this.first ? BAYS[R.id].hello : done ? (left.length ? `<b>The ${done.done}</b> is clear now. ${left1 ? 'One more' : `${['', '', 'Two', 'Three'][left.length]} more`}, and it can ${go}!` : `You know how it ${plane ? 'flies' : 'works'}. <b>Time to go!</b>`) : left.length ? (left1 ? 'One part is still a riddle. <b>Tap the one that glows.</b>' : 'Which part shall we look into? <b>Tap one that glows.</b>') : 'Ready when you are. <b>Fly,</b> or look at a part again.');
    this.wait(this.first ? 4.6 : 2.4).then(() => { if (this.dead) return; for (const id in R.doors) if (stepOf(id) || progress.d.seen[id]) this.door(id); if (this.first && left.length) this.say('Everything here has a job. <b>Tap a part that glows!</b>'); if (!left.length) { this.show(this.fly, true); const lab = this.fly.el.querySelector('.w-lab'); if (lab) lab.innerHTML = tongue(`${plane ? 'Fly!' : 'Go!'}<small>${stepOf(this.nextFlight()).title}</small>`); } this.count(); if (done && this.doors[this.from]) this.medals(this.from); });
  }
  // The next part of the story: she floats apart, one part glows, the narrator says why, and into it we go. A tap on that part is quicker. Who has just walked out of a lesson is not pulled back in: then it waits for that tap.
  story(id) {
    const R = this.R, last = this.from && (progress.done(this.from) || (!stepOf(this.from) && progress.d.seen[this.from])) && R.doors[this.from]; this.tale = id; this.auto = !this.from || !!last || !R.doors[this.from]; this.state = 'open'; R.open(true, this.first ? 4.0 : 2.6); this.play('servo', 0.35, 0.8); this.wait(this.first ? 0.9 : 0.5).then(() => { if (!this.dead && this.state === 'open') { this.say(narrator.say(id, 0.6)); this.told = true; } });
    this.wait(this.first ? 3.4 : 2.2).then(() => { if (this.dead || this.state !== 'open') return; this.door(id); this.doors[id].e.classList.add('story'); if (last) { this.door(this.from); this.medals(this.from); } this.count(); });
  }
  // Before some flights the phone rings: people of the story, one after the other. Then the machine rolls out by itself, or the story goes on (then).
  async calls(id, then = () => this.leaveFor(id)) { this.state = 'call'; this.say(''); await this.wait(0.7); for (const c of BEFORE[id]) { if (this.dead) return; await phone.call(c); await this.wait(0.8); } if (this.dead) return; progress.seen(`call:${id}`); this.state = 'open'; then(); }
  // Another machine: the old one melts into it.
  swap(b) { if (this.state === 'out' || this.state === 'dive') return; this.state = 'out'; this.untag(); this.show(this.fly, false); this.score(null); this.play('puff', 0.5, 0.75); this.R.open(false, 0.8); this.wait(0.8).then(() => { if (!this.dead) this.G.wipe(() => !this.dead && this.G.openHub({ bay: b, wait: 0.35 })); }); }
  count() { this.score(this.found.size ? `<em>${this.found.size}<small> of ${this.FACTS.length} parts found</small></em>` : null); }
  door(id) {
    const d = this.R.doors[id], s = progress.stamps(id), open = this.ready(id), e = el(`<button class="gl-door ${s.done || (!stepOf(id) && progress.d.seen[id]) ? 'done' : ''} ${open ? '' : 'shut'}" data-id="${id}" data-side="${d.side}"><i></i><b>${d.name}<small>${d.ask}</small>${stepOf(id) ? `<u>${['done', 'clean', 'ace'].map(k => `<s data-g="${k}" class="${s[k] ? 'on' : ''}"></s>`).join('')}</u>` : ''}</b></button>`, this.tagBox);
    this.doors[id] = { e, d }; W.tap(e, () => this.dive(id)); e.onpointerenter = () => { this.R.boost = d.nodes; }; e.onpointerleave = () => { this.R.boost = null; };
    this.tags.set(`door:${id}`, { e, at: () => this.R.place(d.sign, innerWidth < innerHeight && d.tall || d.at), side: d.side, fit: true, part: d.body && (() => this.R.place(d.sign, d.body)) });
  }
  medals(id) { const s = this.doors[id].e.querySelectorAll('s.on'); s.forEach((m, i) => { m.classList.add('new'); setTimeout(() => { if (!this.dead) this.play('stamp', 0.4, 1 + i * 0.15); }, 250 + i * 260); m.style.animationDelay = `${0.2 + i * 0.26}s`; }); const d = this.R.doors[id]; this.pop('✓', this.R.place(d.sign, d.at)); }
  tapPart(p) {
    if (this.state !== 'open' || !this.R.apart) return; const D = this.R.doors; for (const id in D) if (D[id].nodes.includes(p.n) && (stepOf(id) || (this.doors[id] && id === this.tale))) return this.dive(id);
    if (this.tale) this.idle = 6; p.bump = 1; this.say(`<b>${p.name}.</b> ${p.fact}`); this.play('tick', 0.5, 1.2); if (!this.found.has(p.name)) { this.found.add(p.name); progress.seen(keyOf(this.R, this.FACTS.find(r => r[1] === p.name))); this.play('pop', 0.35, 1.1); this.pop(`${this.found.size}`, this.R.place(p.n)); this.count(); if (this.found.size === this.FACTS.length) { this.shout('Every part found!', 'ace', 2.2); this.play('win', 0.5); } }
  }
  hover(o) { const p = o && this.R?.parts.find(p => p.o === o); if (p === this.hov) return; this.hov = p; if (!p) { this.R.boost = null; return; } const d = Object.values(this.R.doors).find(d => d.nodes.includes(p.n)); this.R.boost = d ? d.nodes : [p.n]; }
  // Into a part: the camera dives to it while the others go home, and the lesson takes over from there.
  dive(id) {
    if (this.state !== 'open') return; if (!this.ready(id)) { this.play('miss', 0.4); return; } this.state = 'dive'; this.play('click', 0.6); this.play('servo', 0.3, 1.2); const d = this.R.doors[id], at = this.R.place(d.sign, d.into || d.at); this.untag(); if (this.pick) this.show(this.pick, false); this.say(''); this.show(this.fly, false); this.score(null); this.R.boost = null;
    const to = d.dive; this.G.rig.go(to ? { at: to, w: 5.2, h: 2.6, az: 32, el: 12, fov: 44 } : { at: at.toArray(), w: 2.6, h: 1.7, az: 30, el: 8, fov: 44 }, to ? 1.1 : 0.95); const racer = this.R.id === 'racer'; if (racer) this.R.open(false, 1.7); this.wait(racer ? 0.75 : 0.85).then(() => { if (this.dead) return; if (racer) this.G.open(id, { sec: 1.7 }); else this.G.wipe(() => !this.dead && this.G.open(id, { sec: 0.01 }), { at, grow: 0.35 }); });   /* the others make room for their lesson: right through the part, into it */
  }
  // Out through the doors.
  async leaveFor(id) {
    if (this.state !== 'open') return; this.state = 'out'; const { R, G } = this, racer = R.id === 'racer', jet = R.id === 'jet'; this.untag(); this.show([this.fly, this.pick].filter(Boolean), false); this.score(null); this.say(''); this.play('servo', 0.4, 0.9); R.open(false, 1.9); G.rig.go({ at: [0, racer ? 1.7 : 1.9, racer ? 0.5 : 1.0], w: racer ? 9.5 : 12, h: racer ? 4.4 : 5, az: 28, el: 5, fov: 46 }, 2.2); G.doors(1, 2);
    await this.wait(2.1); if (this.dead) return;
    if (racer) { this.play('starter', 0.5); await this.tween(1.5, k => { R.spin = 26 * k * k; }); if (this.dead) return; this.play('backfire', 0.25); this.loop('engine', 0.4, 0.8, 0.3); }
    else if (jet) { this.play('starter', 0.4, 0.7); await this.tween(1.8, k => { R.spin = 30 * k * k; this.loop('jet', 0.42 * k, 0.5 + 0.5 * k, 0.05); }); } else this.play('servo', 0.35, 0.6); if (this.dead) return;
    const far = racer ? 15.5 : 17; G.rig.go({ at: [0.5, 1.8, racer ? 13 : 15], w: racer ? 11 : 13, h: 5, az: -34, el: 5, fov: 46 }, 3.4); await this.tween(racer || jet ? 3.0 : 3.4, k => { R.out = far * k * k; }); if (this.dead) return; G.wipe(() => G.onExit(id, 'garage'));
  }
  key(e, down) { super.key(e, down); if (down && !e.repeat) { if (e.code === 'KeyM') this.G.exit('map'); const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code), id = Object.keys(this.R?.doors || {})[i]; if (id && this.doors[id]) this.dive(id); } }

  tick(dt) {
    const R = this.R; if (this.state === 'rest' && !this.G.rig.path && (this.wake -= dt) <= 0) this.begin(); if (!R) return; if (this.idle > 0) this.idle -= dt; if (this.tale && this.told && this.auto && this.state === 'open' && this.doors[this.tale] && narrator.over && !(this.idle > 0)) { this.dive(this.tale); return; } const t = this.t, left = this.undone();
    for (const id in R.doors) { const on = this.state === 'open' && R.k > 0.6 && (stepOf(id) ? !progress.done(id) : left[0] === id), hot = left[0] === id; R.shine(id, on ? (hot ? 0.20 + 0.16 * Math.sin(t * 3.4) : 0.09 + 0.05 * Math.sin(t * 2.2 + 1)) * (R.doors[id].glow ?? 1) : 0); this.doors[id]?.e.classList.toggle('next', hot); }
  }
  dispose() { phone.hang(); if (this.R) { this.R.sound = null; this.R.boost = null; this.R.spin = 0; this.R.out = 0; for (const id in this.R.doors) this.R.shine(id, 0); } super.dispose(); }
}
